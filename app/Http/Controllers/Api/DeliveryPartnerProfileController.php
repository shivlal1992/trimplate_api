<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\DeliveryPartner;
use Illuminate\Http\Request;

class DeliveryPartnerProfileController extends Controller
{
    private function partner(Request $request): DeliveryPartner
    {
        $user = $request->user();

        abort_unless(
            $user &&
            $user->currentAccessToken() &&
            $user->tokenCan('delivery-partner'),
            403,
            'Delivery partner access denied.'
        );

        $partner = DeliveryPartner::where('user_id', $user->id)
            ->where('phone', $user->phone)
            ->where('is_active', true)
            ->first();

        abort_unless(
            $partner,
            403,
            'Active delivery partner not found.'
        );

        return $partner;
    }

    public function show(Request $request)
    {
        return response()->json([
            'success' => true,
            'data' => $this->partner($request),
        ]);
    }

    public function update(Request $request)
    {
        $partner = $this->partner($request);

        $data = $request->validate([
            'name' => [
                'sometimes', 'required', 'string', 'max:255'
            ],
            'email' => [
                'sometimes', 'nullable', 'email', 'max:255'
            ],
            'vehicle_type' => [
                'sometimes', 'nullable', 'string', 'max:100'
            ],
            'vehicle_number' => [
                'sometimes', 'nullable', 'string', 'max:100'
            ],
        ]);

        $partner->update($data);

        return response()->json([
            'success' => true,
            'message' => 'Profile updated successfully.',
            'data' => $partner->fresh(),
        ]);
    }

    public function updateAvailability(Request $request)
    {
        $partner = $this->partner($request);

        $data = $request->validate([
            'is_available' => ['required', 'boolean'],
        ]);

        $partner->update([
            'is_available' => $data['is_available'],
        ]);

        return response()->json([
            'success' => true,
            'message' => $partner->is_available
                ? 'You are now online.'
                : 'You are now offline.',
            'data' => $partner->fresh(),
        ]);
    }
}