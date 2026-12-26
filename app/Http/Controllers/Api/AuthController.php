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
            'phone' => ['required', 'string', 'regex:/^[6-9][0-9]{9}$/D'],
        ]);
        return \App\Services\LoginSmsOtpService::issue($data['phone'], 'customer', (string) $request->ip());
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
            $error = \App\Services\LoginSmsOtpService::consume($data['phone'], 'customer', (string) $data['otp']);
            if ($error) return $error;

            $user = User::firstOrCreate(['phone' => $data['phone']], [
                'name' => 'TrimPlate User',
                'password' => Str::random(40),
            ]);
            $token = $user->createToken('flutter-user', ['customer'], now()->addYear())->plainTextToken;
            return response()->json([
                'success' => true, 'message' => 'Login successful',
                'token' => $token, 'user' => $user,
            ])->header('Cache-Control', 'no-store');
        });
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
