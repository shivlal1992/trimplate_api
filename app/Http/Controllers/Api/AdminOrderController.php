<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Order;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class AdminOrderController extends Controller
{
    private const TRANSITIONS = [
        'pending' => ['confirmed', 'cancelled'],
        'confirmed' => ['preparing', 'cancelled'],
        'preparing' => ['out_for_delivery', 'cancelled'],
        'out_for_delivery' => ['delivered'],
        'delivered' => [],
        'cancelled' => [],
    ];

    public function index(Request $request)
    {
        $data = $request->validate([
            'status' => [
                'nullable',
                Rule::in(array_keys(self::TRANSITIONS)),
            ],
            'search' => 'nullable|string|max:100',
            'per_page' => 'nullable|integer|min:1|max:100',
        ]);

        $query = Order::with(['items', 'deliveryPartner'])->latest();

        if (!empty($data['status'])) {
            $query->where('status', $data['status']);
        }

        if (!empty($data['search'])) {
            $search = $data['search'];

            $query->where(function ($q) use ($search) {
                $q->where('order_number', 'like', "%{$search}%")
                  ->orWhere('customer_name', 'like', "%{$search}%")
                  ->orWhere('phone', 'like', "%{$search}%");
            });
        }

        return response()->json([
            'success' => true,
            'data' => $query->paginate($data['per_page'] ?? 20),
        ]);
    }

   
public function show(Order $order)
{
    return response()->json([
        'success' => true,
        'data' => $order->load([
            'items',
            'deliveryPartner',
        ]),
    ]);
}


    public function updateStatus(Request $request, Order $order)
    {
        $data = $request->validate([
            'status' => [
                'required',
                Rule::in(array_keys(self::TRANSITIONS)),
            ],
        ]);

        $updatedOrder = DB::transaction(function () use ($order, $data) {
            $lockedOrder = Order::whereKey($order->id)
                ->lockForUpdate()
                ->firstOrFail();

            $current = $lockedOrder->status;
            $next = $data['status'];

            if ($current === $next) {
                return $lockedOrder->load([
    'items',
    'deliveryPartner',
]);
            }

            if (!in_array(
                $next,
                self::TRANSITIONS[$current] ?? [],
                true
            )) {
                throw ValidationException::withMessages([
                    'status' => [
                        "Cannot change status from {$current} to {$next}.",
                    ],
                ]);
            }

            $lockedOrder->status = $next;
            $lockedOrder->save();

           return $lockedOrder->load([
    'items',
    'deliveryPartner',
]);
        });

        return response()->json([
            'success' => true,
            'message' => 'Order status updated successfully',
            'data' => $updatedOrder,
        ]);
    }

    public function statistics()
{
    $stats = \App\Models\Order::query()
        ->selectRaw('COUNT(*) as total_orders')
        ->selectRaw("SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending_orders")
        ->selectRaw("SUM(CASE WHEN status = 'confirmed' THEN 1 ELSE 0 END) as confirmed_orders")
        ->selectRaw("SUM(CASE WHEN status = 'preparing' THEN 1 ELSE 0 END) as preparing_orders")
        ->selectRaw("SUM(CASE WHEN status = 'out_for_delivery' THEN 1 ELSE 0 END) as out_for_delivery_orders")
        ->selectRaw("SUM(CASE WHEN status = 'delivered' THEN 1 ELSE 0 END) as delivered_orders")
        ->selectRaw("SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) as cancelled_orders")
        ->selectRaw("COALESCE(SUM(CASE WHEN status = 'delivered' THEN total_amount ELSE 0 END), 0) as total_revenue")
        ->first();

    return response()->json([
        'success' => true,
        'data' => $stats,
    ]);
}
}
