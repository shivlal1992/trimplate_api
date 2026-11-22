<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\PhoneOtp;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class AuthController extends Controller
{
    public function sendOtp(Request $request)
    {
        $data = $request->validate([
            'phone' => [
                'required',
                'regex:/^[6-9][0-9]{9}$/',
            ],
        ]);

        $phone = $data['phone'];
        $key = 'otp-send:' . $phone;

        if (RateLimiter::tooManyAttempts($key, 3)) {
            return response()->json([
                'success' => false,
                'message' => 'Too many requests. Try later.',
            ], 429);
        }

        RateLimiter::hit($key, 600);

        $otp = (string) random_int(100000, 999999);

        DB::transaction(function () use ($phone, $otp) {
            PhoneOtp::where('phone', $phone)->delete();

            PhoneOtp::create([
                'phone' => $phone,
                'otp_hash' => Hash::make($otp),
                'expires_at' => now()->addMinutes(5),
                'attempts' => 0,
            ]);
        });

        if (app()->environment('local')) {
            Log::debug('TrimPlate development OTP', [
                'phone' => $phone,
                'otp' => $otp,
            ]);
        }

        return response()->json([
            'success' => true,
            'message' => 'OTP generated successfully',
            'expires_in' => 300,
            'dev_otp' => app()->environment('local')
                ? $otp
                : null,
        ]);
    }

    public function verifyOtp(Request $request)
    {
        $data = $request->validate([
            'phone' => [
                'required',
                'regex:/^[6-9][0-9]{9}$/',
            ],
            'otp' => 'required|digits:6',
        ]);

        $key = 'otp-verify:' . $data['phone'];

        if (RateLimiter::tooManyAttempts($key, 10)) {
            return response()->json([
                'success' => false,
                'message' => 'Too many verification attempts.',
            ], 429);
        }

        RateLimiter::hit($key, 600);

        $record = PhoneOtp::where(
            'phone',
            $data['phone']
        )->first();

        if (!$record || $record->expires_at->isPast()) {
            return response()->json([
                'success' => false,
                'message' => 'OTP expired or not found',
            ], 422);
        }

        if ($record->attempts >= 5) {
            $record->delete();

            return response()->json([
                'success' => false,
                'message' => 'Maximum OTP attempts exceeded',
            ], 422);
        }

        if (!Hash::check($data['otp'], $record->otp_hash)) {
            $record->increment('attempts');

            return response()->json([
                'success' => false,
                'message' => 'Invalid OTP',
            ], 422);
        }

        $user = DB::transaction(function () use ($data, $record) {
            $record->delete();

            return User::firstOrCreate(
                ['phone' => $data['phone']],
                [
                    'name' => 'TrimPlate User',
                    'password' => Str::random(40),
                ]
            );
        });

        RateLimiter::clear($key);

        $token = $user
            ->createToken('flutter-user')
            ->plainTextToken;

        return response()->json([
            'success' => true,
            'message' => 'Login successful',
            'token' => $token,
            'user' => $user,
        ]);
    }

    // GET /api/auth/profile
    public function profile(Request $request)
    {
        return response()->json([
            'success' => true,
            'user' => $request->user(),
        ]);
    }

    // PUT /api/auth/profile
    public function updateProfile(Request $request)
    {
        $user = $request->user();

        $data = $request->validate([
            'name' => [
                'required',
                'string',
                'min:2',
                'max:255',
            ],
            'email' => [
                'nullable',
                'email',
                'max:255',
                Rule::unique('users', 'email')
                    ->ignore($user->id),
            ],
        ]);

        $user->name = trim($data['name']);
        $user->email = $data['email'] ?? null;
        $user->save();

        return response()->json([
            'success' => true,
            'message' => 'Profile updated successfully',
            'user' => $user->fresh(),
        ]);
    }

    // POST /api/auth/logout
    public function logout(Request $request)
    {
        $request->user()
            ->currentAccessToken()
            ->delete();

        return response()->json([
            'success' => true,
            'message' => 'Logged out successfully',
        ]);
    }
}
