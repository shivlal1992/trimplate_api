<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\DeliveryPartner;
use App\Models\PhoneOtp;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;

class DeliveryPartnerAuthController extends Controller
{
    public function sendOtp(Request $request)
    {
        $data = $request->validate([
            'phone' => ['required', 'regex:/^[6-9][0-9]{9}$/'],
        ]);

        $partner = DeliveryPartner::where('phone', $data['phone'])
            ->where('is_active', true)
            ->first();

        if (!$partner) {
            return response()->json([
                'success' => false,
                'message' => 'No active delivery partner found.',
            ], 403);
        }

        $key = 'otp-send:' . $data['phone'];

        if (RateLimiter::tooManyAttempts($key, 3)) {
            return response()->json([
                'success' => false,
                'message' => 'Too many requests. Try later.',
            ], 429);
        }

        RateLimiter::hit($key, 600);

        $otp = (string) random_int(100000, 999999);

        DB::transaction(function () use ($data, $otp) {
            PhoneOtp::where('phone', $data['phone'])->delete();

            PhoneOtp::create([
                'phone' => $data['phone'],
                'otp_hash' => Hash::make($otp),
                'expires_at' => now()->addMinutes(5),
                'attempts' => 0,
            ]);
        });

        // Development only: no SMS provider is configured yet.
        return response()->json([
            'success' => true,
            'message' => 'OTP generated successfully.',
            'expires_in' => 300,
            'dev_otp' => app()->environment('local')
                ? $otp
                : null,
        ]);
    }

    public function verifyOtp(Request $request)
    {
        $data = $request->validate([
            'phone' => ['required', 'regex:/^[6-9][0-9]{9}$/'],
            'otp' => ['required', 'digits:6'],
        ]);

        $key = 'otp-verify:' . $data['phone'];

        if (RateLimiter::tooManyAttempts($key, 10)) {
            return response()->json([
                'success' => false,
                'message' => 'Too many verification attempts.',
            ], 429);
        }

        RateLimiter::hit($key, 600);

        $partner = DeliveryPartner::where('phone', $data['phone'])
            ->where('is_active', true)
            ->first();

        if (!$partner) {
            return response()->json([
                'success' => false,
                'message' => 'Delivery partner is not active.',
            ], 403);
        }

        $record = PhoneOtp::where('phone', $data['phone'])->first();

        if (!$record || $record->expires_at->isPast()) {
            return response()->json([
                'success' => false,
                'message' => 'OTP expired or not found.',
            ], 422);
        }

        if ($record->attempts >= 5) {
            $record->delete();

            return response()->json([
                'success' => false,
                'message' => 'Maximum OTP attempts exceeded.',
            ], 422);
        }

        if (!Hash::check($data['otp'], $record->otp_hash)) {
            $record->increment('attempts');

            return response()->json([
                'success' => false,
                'message' => 'Invalid OTP.',
            ], 422);
        }

        $user = DB::transaction(function () use ($data, $partner) {
            $lockedPartner = DeliveryPartner::whereKey($partner->id)
                ->lockForUpdate()
                ->firstOrFail();

            if (!$lockedPartner->is_active) {
                abort(403, 'Delivery partner is not active.');
            }

            $user = User::firstOrCreate(
                ['phone' => $data['phone']],
                [
                    'name' => $lockedPartner->name,
                    'password' => Str::random(40),
                ]
            );

            if (
                $lockedPartner->user_id !== null &&
                (int) $lockedPartner->user_id !== (int) $user->id
            ) {
                abort(403, 'Partner is linked to another account.');
            }

            $linkedElsewhere = DeliveryPartner::where('user_id', $user->id)
                ->where('id', '!=', $lockedPartner->id)
                ->exists();

            if ($linkedElsewhere) {
                abort(403, 'Account is linked to another partner.');
            }

            $lockedPartner->user_id = $user->id;
            $lockedPartner->save();

            PhoneOtp::where('phone', $data['phone'])->delete();

            return $user;
        });

        RateLimiter::clear($key);

        $token = $user->createToken(
            'flutter-delivery-partner',
            ['delivery-partner']
        )->plainTextToken;

        return response()->json([
            'success' => true,
            'message' => 'Delivery partner login successful.',
            'token' => $token,
            'user' => $user,
            'delivery_partner' => $user->deliveryPartner,
        ]);
    }

    public function profile(Request $request)
    {
        $partner = $request->user()->deliveryPartner;

        if (!$partner || !$partner->is_active) {
            return response()->json([
                'success' => false,
                'message' => 'Active delivery partner not found.',
            ], 403);
        }

        return response()->json([
            'success' => true,
            'data' => $partner,
        ]);
    }

    public function logout(Request $request)
    {
        $request->user()->currentAccessToken()->delete();

        return response()->json([
            'success' => true,
            'message' => 'Logged out successfully.',
        ]);
    }
}
