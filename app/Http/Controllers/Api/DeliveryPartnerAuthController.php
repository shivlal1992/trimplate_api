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
            'phone' => ['required', 'string', 'regex:/^[6-9][0-9]{9}$/D'],
        ]);
        $partner = DeliveryPartner::where('phone', $data['phone'])->where('is_active', true)->first();
        if (!$partner) {
            return response()->json(['success' => false, 'message' => 'No active delivery partner found.'], 403);
        }
        return \App\Services\LoginSmsOtpService::issue($data['phone'], 'delivery-partner', (string) $request->ip());
    }

    public function verifyOtp(Request $request)
    {
        $data = $request->validate([
            'phone' => ['required', 'string', 'regex:/^[6-9][0-9]{9}$/D'],
            'otp' => ['required', 'digits:6'],
        ]);
        $error = \App\Services\LoginSmsOtpService::allowVerify($data['phone'], (string) $request->ip());
        if ($error) return $error;

        return DB::transaction(function () use ($data) {
            $lockedPartner = DeliveryPartner::where('phone', $data['phone'])
                ->where('is_active', true)->lockForUpdate()->first();
            if (!$lockedPartner) {
                return response()->json(['success' => false, 'message' => 'Delivery partner is not active.'], 403);
            }
            $error = \App\Services\LoginSmsOtpService::consume(
                $data['phone'], 'delivery-partner', (string) $data['otp']
            );
            if ($error) return $error;

            $user = User::firstOrCreate(['phone' => $data['phone']], [
                'name' => $lockedPartner->name, 'password' => Str::random(40),
            ]);
            if ($lockedPartner->user_id !== null && (int) $lockedPartner->user_id !== (int) $user->id) {
                abort(403, 'Partner is linked to another account.');
            }
            if (DeliveryPartner::where('user_id', $user->id)->where('id', '!=', $lockedPartner->id)->exists()) {
                abort(403, 'Account is linked to another partner.');
            }
            $lockedPartner->user_id = $user->id;
            $lockedPartner->save();
            $token = $user->createToken('flutter-delivery-partner', ['delivery-partner'], now()->addYear())->plainTextToken;
            return response()->json([
                'success' => true, 'message' => 'Delivery partner login successful.',
                'token' => $token, 'user' => $user, 'delivery_partner' => $user->deliveryPartner,
            ])->header('Cache-Control', 'no-store');
        });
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
