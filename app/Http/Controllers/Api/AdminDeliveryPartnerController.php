<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\DeliveryPartner;
use App\Models\Order;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class AdminDeliveryPartnerController extends Controller
{
    public function index(Request $request)
    {
        $partners = DeliveryPartner::withCount('orders')
            ->latest()
            ->get();

        return response()->json([
            'success' => true,
            'data' => $partners,
        ]);
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'name' => 'required|string|max:255',
            'phone' => 'required|string|max:20|unique:delivery_partners,phone',
            'email' => 'nullable|email|max:255',
            'vehicle_type' => 'nullable|string|max:100',
            'vehicle_number' => 'nullable|string|max:100',
            'is_active' => 'sometimes|boolean',
        ]);

        $partner = DeliveryPartner::create($data);

        return response()->json([
            'success' => true,
            'message' => 'Delivery partner created successfully',
            'data' => $partner,
        ], 201);
    }

    public function show(DeliveryPartner $deliveryPartner)
    {
        return response()->json([
            'success' => true,
            'data' => $deliveryPartner->load('orders'),
        ]);
    }

    public function update(
        Request $request,
        DeliveryPartner $deliveryPartner
    ) {
        $data = $request->validate([
            'name' => 'sometimes|required|string|max:255',
            'phone' => [
                'sometimes',
                'required',
                'string',
                'max:20',
                Rule::unique('delivery_partners', 'phone')
                    ->ignore($deliveryPartner->id),
            ],
            'email' => 'nullable|email|max:255',
            'vehicle_type' => 'nullable|string|max:100',
            'vehicle_number' => 'nullable|string|max:100',
            'is_active' => 'sometimes|boolean',
        ]);

        $deliveryPartner->update($data);

        return response()->json([
            'success' => true,
            'message' => 'Delivery partner updated successfully',
            'data' => $deliveryPartner->fresh(),
        ]);
    }

    public function destroy(DeliveryPartner $deliveryPartner)
    {
        if ($deliveryPartner->orders()->whereNotIn(
            'status',
            ['delivered', 'cancelled']
        )->exists()) {
            throw ValidationException::withMessages([
                'delivery_partner' => [
                    'Cannot delete a partner with active orders.',
                ],
            ]);
        }

        $deliveryPartner->delete();

        return response()->json([
            'success' => true,
            'message' => 'Delivery partner deleted successfully',
        ]);
    }

    public function assign(Request $request, Order $order)
    {
        $data = $request->validate([
            'delivery_partner_id' => [
                'required',
                'integer',
                Rule::exists('delivery_partners', 'id')
                    ->where('is_active', true),
            ],
        ]);

        $updatedOrder = DB::transaction(function () use ($order, $data) {
            $lockedOrder = Order::whereKey($order->id)
                ->lockForUpdate()
                ->firstOrFail();

            if (!in_array(
                $lockedOrder->status,
                ['confirmed', 'preparing', 'out_for_delivery'],
                true
            )) {
                throw ValidationException::withMessages([
                    'status' => [
                        'Delivery partner cannot be assigned at this order status.',
                    ],
                ]);
            }

            $lockedOrder->delivery_partner_id =
                $data['delivery_partner_id'];

            $lockedOrder->save();

            return $lockedOrder->load([
                'items',
                'deliveryPartner',
            ]);
        });

        return response()->json([
            'success' => true,
            'message' => 'Delivery partner assigned successfully',
            'data' => $updatedOrder,
        ]);
    }
}
