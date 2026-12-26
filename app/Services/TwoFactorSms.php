<?php

namespace App\Services;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\RateLimiter;

final class TwoFactorSms
{
    public static function normalize(mixed $number): ?string
    {
        if (!is_string($number) && !is_int($number)) {
            return null;
        }
        $number = trim((string) $number);
        if (preg_match('/^(?:\+91|91|0)?([6-9][0-9]{9})$/D', $number, $match)) {
            return $match[1];
        }
        return null;
    }

   public static function configured(string $purpose): bool
{
    $key = trim((string) config('twofactor.api_key'));

    if ($key === '' || $key === 'YOUR_ACTUAL_API_KEY') {
        return false;
    }

    if ($purpose === 'delivery') {
        $delivery = trim((string) config('twofactor.delivery_template'));
        $login = trim((string) config('twofactor.login_template'));

        if ($delivery === '') {
            return config(
                'twofactor.allow_default_delivery_template',
                false
            ) === true;
        }

        return strcasecmp($delivery, $login) !== 0
            && $delivery !== 'YOUR_APPROVED_DELIVERY_TEMPLATE';
    }

    return $purpose === 'login';
}
    // Serialize each rate-limit bucket to avoid parallel check/increment races.
    // Requires a shared lock-capable Laravel cache in production.
    public static function take(string $scope, int $maximum, int $seconds): bool
    {
        $key = 'trimplate:sms:' . hash('sha256', $scope);
        try {
            return Cache::lock($key . ':lock', 10)->get(function () use ($key, $maximum, $seconds) {
                if (RateLimiter::tooManyAttempts($key, $maximum)) {
                    return false;
                }
                RateLimiter::hit($key, $seconds);
                return true;
            }) === true;
        } catch (\Throwable $error) {
            // Fail closed if the rate limiter cannot be used.
            return false;
        }
    }

    public static function send(string $number, string $code, string $purpose): bool
    {
        $phone = self::normalize($number);
        if (!$phone || !preg_match('/^[0-9]{6}$/D', $code) || !self::configured($purpose)) {
            return false;
        }

        // 2Factor's documented V1 manual OTP SMS endpoint.
        // The provider transports the Laravel-generated code only.
        $key = trim((string) config('twofactor.api_key'));
        $template = trim((string) config(
            $purpose === 'delivery' ? 'twofactor.delivery_template' : 'twofactor.login_template'
        ));
        $parts = [rawurlencode($key), 'SMS', $phone, $code];
        if ($template !== '') {
            $parts[] = rawurlencode($template);
        }
        try {
            $response = Http::acceptJson()
                ->connectTimeout(4)
                ->timeout(10)
                ->withOptions(['allow_redirects' => false])
                ->post('https://2factor.in/API/V1/' . implode('/', $parts));

            // HTTP success alone is insufficient: 2Factor returns a Status field.
            return $response->successful()
                && strcasecmp((string) $response->json('Status'), 'Success') === 0
                && is_string($response->json('Details'))
                && trim($response->json('Details')) !== '';
        } catch (\Throwable $error) {
            // Never report the raw transport error, request URL, key, phone or OTP.
            // No automatic retry: an ambiguous timeout could have sent an SMS.
            return false;
        }
    }
}
