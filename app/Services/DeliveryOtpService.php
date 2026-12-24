<?php

namespace App\Services;

use App\Models\Order;
use App\Models\SubscriptionDelivery;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

class DeliveryOtpService
{
    private const OTP_EXPIRY_MINUTES = 5;
    private const RESEND_COOLDOWN_SECONDS = 30;
    private const MAX_ATTEMPTS = 5;

    private static function recipient(string $type, int $id): ?string
    {
        // The calling controllers must lock the assigned, out-for-delivery row
        // before invoking the service. Never use a phone supplied by the partner.
        if ($type === 'order') {
            return TwoFactorSms::normalize(Order::find($id)?->phone);
        }
        if ($type === 'subscription') {
            $subscription = SubscriptionDelivery::with('subscription')->find($id)?->subscription;
            if (!$subscription) return null;
            $phone = trim((string) $subscription->delivery_phone);
            return TwoFactorSms::normalize($phone !== '' ? $phone : $subscription->phone);
        }
        return null;
    }

    private static function failure(string $message, int $status, array $data = []): JsonResponse
    {
        return response()->json(array_merge(['success' => false, 'message' => $message], $data), $status)
            ->header('Cache-Control', 'no-store');
    }

    public static function issue(string $type, int $id): JsonResponse
    {
        if (!in_array($type, ['order', 'subscription'], true) || $id < 1) {
            return self::failure('Invalid delivery reference.', 422);
        }
        if (DB::transactionLevel() < 1) {
            throw new \LogicException('Delivery OTP must be issued in the delivery transaction.');
        }
        if (!TwoFactorSms::configured('delivery')) {
            return self::failure('Delivery SMS is not configured. Contact support.', 503);
        }

        $phone = self::recipient($type, $id);
        if (!$phone) {
            return self::failure('No valid customer delivery mobile number. Contact support.', 422);
        }
        $query = DB::table('delivery_otps')->where('delivery_type', $type)->where('delivery_id', $id);
        $existing = $query->lockForUpdate()->first();
        $now = now();
        if ($existing) {
            $next = Carbon::parse($existing->last_requested_at)->addSeconds(self::RESEND_COOLDOWN_SECONDS);
            if ($now->lt($next)) {
                return self::failure('Please wait before requesting another OTP.', 429, [
                    'retry_after_seconds' => (int) ceil($now->diffInSeconds($next)),
                ]);
            }
        }
        if (!TwoFactorSms::take('delivery-phone:' . $phone, 5, 600)
            || !TwoFactorSms::take('all-sms-phone:' . $phone, 6, 600)
            || !TwoFactorSms::take('all-sms-global', 30, 60)) {
            return self::failure('Too many OTP requests. Try again later or contact support.', 429);
        }

        $code = (string) random_int(100000, 999999);
        $values = [
            'code_hash' => Hash::make($code),
            'attempts' => 0,
            'expires_at' => $now,
            'last_requested_at' => $now,
            'verified_at' => null,
            'consumed_at' => null,
            'sms_sent_at' => null,
            'sms_recipient' => $phone,
            'updated_at' => $now,
        ];
        if ($existing) {
            $query->update($values);
        } else {
            DB::table('delivery_otps')->insert(array_merge($values, [
                'delivery_type' => $type, 'delivery_id' => $id, 'created_at' => $now,
            ]));
        }

        if (!TwoFactorSms::send($phone, $code, 'delivery')) {
            return self::failure('Unable to send delivery OTP. Please wait before retrying or contact support.', 503, [
                'retry_after_seconds' => self::RESEND_COOLDOWN_SECONDS,
            ]);
        }
        $sent = now();
        $query->update([
            'sms_sent_at' => $sent,
            'expires_at' => $sent->copy()->addMinutes(self::OTP_EXPIRY_MINUTES),
            'updated_at' => $sent,
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Delivery OTP sent to the customer’s delivery mobile number.',
            'expires_in_seconds' => self::OTP_EXPIRY_MINUTES * 60,
            'resend_after_seconds' => self::RESEND_COOLDOWN_SECONDS,
            'retry_after_seconds' => self::RESEND_COOLDOWN_SECONDS,
        ])->header('Cache-Control', 'no-store');
    }

    // Existing order/subscription controllers retain authorization, status,
    // assignment, COD collection, settlement and earnings checks/transactions.
    // Returns null only on success.
    public static function verify(string $type, int $id, string $code): ?JsonResponse
    {
        if (!in_array($type, ['order', 'subscription'], true)
            || $id < 1 || !preg_match('/^[0-9]{6}$/D', $code)) {
            return self::failure('Invalid OTP request.', 422);
        }
        if (DB::transactionLevel() < 1) {
            throw new \LogicException('Delivery OTP verification requires a transaction.');
        }

        $otp = DB::table('delivery_otps')->where('delivery_type', $type)
            ->where('delivery_id', $id)->lockForUpdate()->first();

        // A previously generated development OTP has no SMS marker.
        if (!$otp || !$otp->sms_sent_at || $otp->consumed_at !== null
            || now()->gte(Carbon::parse($otp->expires_at))) {
            return self::failure('OTP missing, expired, or already used. Request a new OTP.', 422);
        }
        if (!$otp->sms_recipient || self::recipient($type, $id) !== $otp->sms_recipient) {
            return self::failure('Delivery phone changed. Request a new OTP.', 422);
        }
        if ((int) $otp->attempts >= self::MAX_ATTEMPTS) {
            return self::failure('Too many incorrect attempts. Request a new OTP.', 429);
        }
        if (!Hash::check($code, $otp->code_hash)) {
            $attempts = (int) $otp->attempts + 1;
            DB::table('delivery_otps')->where('id', $otp->id)->update([
                'attempts' => $attempts, 'updated_at' => now(),
            ]);
            return self::failure(
                $attempts >= self::MAX_ATTEMPTS
                    ? 'Maximum attempts reached. Request a new OTP.' : 'Incorrect OTP.',
                $attempts >= self::MAX_ATTEMPTS ? 429 : 422,
                ['attempts_remaining' => max(0, self::MAX_ATTEMPTS - $attempts)]
            );
        }
        DB::table('delivery_otps')->where('id', $otp->id)->update([
            'verified_at' => now(), 'consumed_at' => now(), 'updated_at' => now(),
        ]);
        return null;
    }
}
