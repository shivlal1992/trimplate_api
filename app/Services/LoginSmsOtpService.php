<?php

namespace App\Services;

use Illuminate\Http\JsonResponse;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

final class LoginSmsOtpService
{
    private const EXPIRES = 300;
    private const COOLDOWN = 30;
    private const ATTEMPTS = 5;

    public static function issue(string $phone, string $purpose, string $ip): JsonResponse
    {
        if (!in_array($purpose, ['customer', 'delivery-partner'], true)
            || TwoFactorSms::normalize($phone) !== $phone) {
            return self::failure('Invalid OTP request.', 422);
        }
        if (!TwoFactorSms::configured('login')) {
            return self::failure('SMS login is not configured. Contact support.', 503);
        }
        // Early IP budget also limits attempts that never reach the SMS provider.
        if (!TwoFactorSms::take('login-requests-ip:' . $ip, 15, 600)) {
            return self::failure('Too many requests. Please try again later.', 429);
        }
        return DB::transaction(function () use ($phone, $purpose) {
            $now = now();
            // Create a row if one is missing, then take the unique row lock.
            // This also serializes concurrent first requests for the same purpose.
            $query = DB::table('sms_login_otps')->where('phone', $phone)->where('purpose', $purpose);
            DB::table('sms_login_otps')->insertOrIgnore([
                'phone' => $phone, 'purpose' => $purpose, 'otp_hash' => '',
                'attempts' => 0, 'last_requested_at' => $now->copy()->subSeconds(self::COOLDOWN),
                'expires_at' => $now, 'created_at' => $now, 'updated_at' => $now,
            ]);
            $row = $query->lockForUpdate()->first();
            $next = Carbon::parse($row->last_requested_at)->addSeconds(self::COOLDOWN);
            if ($now->lt($next)) {
                return self::failure('Please wait before requesting another OTP.', 429, [
                    'retry_after_seconds' => (int) ceil($now->diffInSeconds($next)),
                ]);
            }
            // Shared across both login purposes; also cap global provider usage.
            if (!TwoFactorSms::take('login-phone:' . $phone, 3, 600)
                || !TwoFactorSms::take('all-sms-phone:' . $phone, 6, 600)
                || !TwoFactorSms::take('all-sms-global', 30, 60)) {
                return self::failure('Too many requests. Please try again later.', 429);
            }

            $code = (string) random_int(100000, 999999);
            // Invalidate a previous code before sending a replacement.
            $query->update([
                'otp_hash' => Hash::make($code), 'attempts' => 0,
                'last_requested_at' => $now, 'expires_at' => $now,
                'sent_at' => null, 'updated_at' => $now,
            ]);
            if (!TwoFactorSms::send($phone, $code, 'login')) {
                return self::failure('Unable to send OTP right now. Please wait before trying again.', 503, [
                    'retry_after_seconds' => self::COOLDOWN,
                ]);
            }
            $sent = now();
            $query->update([
                'sent_at' => $sent,
                'expires_at' => $sent->copy()->addSeconds(self::EXPIRES),
                'updated_at' => $sent,
            ]);
            return response()->json([
                'success' => true,
                'message' => 'OTP sent to your mobile number.',
                'expires_in' => self::EXPIRES,
                'resend_after_seconds' => self::COOLDOWN,
            ])->header('Cache-Control', 'no-store');
        }); // No DB transaction retry around the SMS network call.
    }

    public static function allowVerify(string $phone, string $ip): ?JsonResponse
    {
        if (!TwoFactorSms::take('verify-ip:' . $ip, 60, 600)
            || !TwoFactorSms::take('verify-phone:' . $phone, 10, 600)) {
            return self::failure('Too many verification attempts. Try again later.', 429);
        }
        return null;
    }

    // Caller MUST run this inside the same DB transaction as login/account
    // linking. A rejected code returns a response, not an exception, so the
    // failed attempt counter is committed. Successful codes are consumed once.
    public static function consume(string $phone, string $purpose, string $code): ?JsonResponse
    {
        if (!in_array($purpose, ['customer', 'delivery-partner'], true)
            || TwoFactorSms::normalize($phone) !== $phone
            || !preg_match('/^[0-9]{6}$/D', $code)) {
            return self::failure('Invalid OTP request.', 422);
        }
        if (DB::transactionLevel() < 1) {
            throw new \LogicException('OTP verification requires a database transaction.');
        }

        $record = DB::table('sms_login_otps')->where('phone', $phone)
            ->where('purpose', $purpose)->lockForUpdate()->first();
        if (!$record || !$record->sent_at || now()->gte(Carbon::parse($record->expires_at))) {
            return self::failure('OTP expired or not found. Request a new code.', 422);
        }
        if ((int) $record->attempts >= self::ATTEMPTS) {
            return self::failure('Maximum OTP attempts exceeded. Request a new code.', 429);
        }
        if (!Hash::check($code, $record->otp_hash)) {
            $attempts = (int) $record->attempts + 1;
            DB::table('sms_login_otps')->where('id', $record->id)->update([
                'attempts' => $attempts, 'updated_at' => now(),
            ]);
            return self::failure($attempts >= self::ATTEMPTS
                ? 'Maximum OTP attempts exceeded. Request a new code.' : 'Invalid OTP.',
                $attempts >= self::ATTEMPTS ? 429 : 422);
        }
        // Keep cooldown and audit timestamps; clear the hash and marker.
        DB::table('sms_login_otps')->where('id', $record->id)->update([
            'otp_hash' => '', 'sent_at' => null, 'expires_at' => now(), 'updated_at' => now(),
        ]);
        return null;
    }

    private static function failure(string $message, int $status, array $extra = []): JsonResponse
    {
        return response()->json(array_merge([
            'success' => false, 'message' => $message,
        ], $extra), $status)->header('Cache-Control', 'no-store');
    }
}
