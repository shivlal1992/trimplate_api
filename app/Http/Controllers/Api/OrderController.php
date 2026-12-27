<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\FoodItem;
use App\Models\Order;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class OrderController extends Controller
{
    // GET: Customer orders
    public function index(Request $request)
    {
        $orders = Order::with('items')
            ->where('user_id', $request->user()->id)
            ->latest()
            ->get();

        return response()->json([
            'success' => true,
            'data' => $orders,
        ]);
    }

    // POST: Place order
    public function store(Request $request)
    {
        $data = $request->validate([
            'customer_name' => 'required|string|max:150',
            'phone' => 'required|digits:10',
            'delivery_address' => 'required|string|max:1000',
            'pincode' => 'required|digits:6',
            'expected_total_paise' => ['sometimes', 'integer', 'min:0', 'max:9999999999'],
            'expected_delivery_charge_paise' => ['sometimes', 'integer', 'min:0', 'max:10000000'],
            'payment_method' => 'required|in:cod',
            'items' => 'required|array|min:1',
            'items.*.food_item_id' =>
                'required|integer|distinct|exists:food_items,id',
            'items.*.expected_unit_price' => 'sometimes|required|numeric|decimal:0,2|min:0|max:99999999.99',
            'items.*.quantity' =>
                'required|integer|min:1|max:100',
        ]);

        $order = DB::transaction(function () use ($request, $data) {
            $subtotal = 0;
            $orderItems = [];
            $foodOffers = \App\Services\FoodOfferPricing::activeOffers(true);

            foreach ($data['items'] as $item) {
                $food = FoodItem::whereKey($item['food_item_id'])->lockForUpdate()->firstOrFail();

                if (!$food->is_available) {
                    throw ValidationException::withMessages([
                        'items' => "{$food->name} is unavailable.",
                    ]);
                }

                $price = \App\Services\FoodOfferPricing::unitPrice($food, $foodOffers);
                if (array_key_exists('expected_unit_price', $item) &&
                    \App\Services\FoodOfferPricing::cents($item['expected_unit_price']) !==
                    \App\Services\FoodOfferPricing::cents($price)) {
                    throw ValidationException::withMessages([
                        'items' => 'Food prices changed. Review your updated cart and confirm again.',
                    ]);
                }
                $quantity = $item['quantity'];
                $total = round($price * $quantity, 2);

                $subtotal += $total;

                $orderItems[] = [
                    'food_item_id' => $food->id,
                    'food_name' => $food->name,
                    'quantity' => $quantity,
                    'price' => $price,
                    'total' => $total,
                ];
            }

            $pricing = \App\Services\DeliveryPricing::quote(
                $subtotal,
                isset($data['expected_total_paise']) ? (int) $data['expected_total_paise'] : null,
                isset($data['expected_delivery_charge_paise']) ? (int) $data['expected_delivery_charge_paise'] : null,
            );
            $deliveryCharge = $pricing['delivery_charge'];

            $order = Order::create([
                'user_id' => $request->user()->id,
                'order_number' => 'TP-' . strtoupper(Str::random(12)),
                'customer_name' => $data['customer_name'],
                'phone' => $data['phone'],
                'delivery_address' => $data['delivery_address'],
                'pincode' => $data['pincode'],
                'subtotal' => round($subtotal, 2),
                'delivery_charge' => $deliveryCharge,
                'total_amount' => $pricing['total_amount'],
                'payment_method' => 'cod',
                'payment_status' => 'pending',
                'status' => 'pending',
            ]);

            $order->items()->createMany($orderItems);

            return $order->load('items');
        });

        return response()->json([
            'success' => true,
            'message' => 'Order placed successfully',
            'data' => $order,
        ], 201);
    }

    // GET: Single order
    public function show(Request $request, Order $order)
    {
        abort_unless(
            (int) $order->user_id === (int) $request->user()->id,
            404
        );

        return response()->json([
            'success' => true,
            'data' => $order->load('items'),
        ]);
    }

    // GET: Track customer order
    public function track(Request $request, Order $order)
    {
        abort_unless(
            (int) $order->user_id === (int) $request->user()->id,
            404
        );

        $steps = [
            'pending' => 0,
            'confirmed' => 1,
            'preparing' => 2,
            'out_for_delivery' => 3,
            'delivered' => 4,
        ];

        $status = $order->status;

        return response()->json([
            'success' => true,
            'data' => [
                'order_id' => $order->id,
                'order_number' => $order->order_number,
                'status' => $status,
                'current_step' => $steps[$status] ?? -1,
                'payment_status' => $order->payment_status,
                'created_at' => $order->created_at,
                'updated_at' => $order->updated_at,
            ],
        ]);
    }
}
