<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\DeliveryPartner;
use App\Models\Order;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class DeliveryPartnerOrderController extends Controller
{
    private function partner(Request $request): ?DeliveryPartner
    {
        $user = $request->user();

        if (!$user || !$user->tokenCan('delivery-partner')) {
            return null;
        }

        return DeliveryPartner::query()
            ->where('user_id', $user->id)
            ->where('phone', $user->phone)
            ->where('is_active', true)
            ->first();
    }

    private function denied(): JsonResponse
    {
        return response()->json([
            'success' => false,
            'message' => 'Delivery partner access denied.',
        ], 403);
    }

    private function notFound(): JsonResponse
    {
        return response()->json([
            'success' => false,
            'message' => 'Order not found or not assigned to you.',
        ], 404);
    }

    // GET /api/delivery-partner/orders
    public function index(Request $request): JsonResponse
    {
        $partner = $this->partner($request);

        if (!$partner) {
            return $this->denied();
        }

        $filters = $request->validate([
            'status' => [
                'nullable',
                Rule::in([
                    'confirmed',
                    'preparing',
                    'out_for_delivery',
                    'delivered',
                    'cancelled',
                ]),
            ],
            'per_page' => 'nullable|integer|min:1|max:100',
        ]);

        $query = Order::query()
            ->where('delivery_partner_id', $partner->id)
            ->with(['items', 'deliveryPartner'])
            ->latest();

        if (!empty($filters['status'])) {
            $query->where('status', $filters['status']);
        }

        return response()->json([
            'success' => true,
            'data' => $query->paginate(
                $filters['per_page'] ?? 100
            ),
        ]);
    }

    // GET /api/delivery-partner/orders/{order}
    public function show(
        Request $request,
        Order $order
    ): JsonResponse {
        $partner = $this->partner($request);

        if (!$partner) {
            return $this->denied();
        }

        if ((int) $order->delivery_partner_id !==
            (int) $partner->id) {
            return $this->notFound();
        }

        return response()->json([
            'success' => true,
            'data' => $order->load([
                'items',
                'deliveryPartner',
            ]),
        ]);
    }

    // PATCH /api/delivery-partner/orders/{order}/status
    public function updateStatus(
        Request $request,
        Order $order
    ): JsonResponse {
        $partner = $this->partner($request);

        if (!$partner) {
            return $this->denied();
        }

        $data = $request->validate([
            'status' => [
                'required',
                Rule::in([
                    'preparing',
                    'out_for_delivery',
                    'delivered',
                ]),
            ],
        ]);

        return DB::transaction(function () use (
            $partner,
            $order,
            $data
        ) {
            $lockedOrder = Order::query()
                ->whereKey($order->id)
                ->where('delivery_partner_id', $partner->id)
                ->lockForUpdate()
                ->first();

            if (!$lockedOrder) {
                return $this->notFound();
            }

            $transitions = [
                'confirmed' => ['preparing'],
                'preparing' => ['out_for_delivery'],
                'out_for_delivery' => ['delivered'],
            ];

            $current = $lockedOrder->status;
            $next = $data['status'];

            if (!in_array(
                $next,
                $transitions[$current] ?? [],
                true
            )) {
                return response()->json([
                    'success' => false,
                    'message' =>
                        "Cannot change order status from {$current} to {$next}.",
                ], 422);
            }

            $lockedOrder->status = $next;
            $lockedOrder->save();

            return response()->json([
                'success' => true,
                'message' => 'Order status updated successfully.',
                'data' => $lockedOrder->load([
                    'items',
                    'deliveryPartner',
                ]),
            ]);
        });
    }
}
