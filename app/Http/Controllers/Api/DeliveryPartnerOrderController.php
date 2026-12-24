<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\DeliveryPartner;
use App\Models\DeliveryPayment;
use App\Models\Order;
use App\Services\DeliveryOtpService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use App\Services\DeliveryEarningService;

class DeliveryPartnerOrderController extends Controller
{
    private function partner(Request $request): ?DeliveryPartner
    {
        $user = $request->user();

        if (
            !$user ||
            !$user->currentAccessToken() ||
            !in_array('delivery-partner', $user->currentAccessToken()->abilities ?? [], true)
        ) {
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

    // Check whether COD payment collection is required.
    private function requiresCodCollection(Order $order): bool
    {
        return strtolower((string) $order->payment_method) === 'cod'
            && strtolower((string) $order->payment_status) === 'pending'
            && (float) $order->total_amount > 0;
    }

    // Prepare order response with payment information.
    private function orderData(Order $order): array
    {
        $data = $order->load([
            'items',
            'deliveryPartner',
        ])->toArray();

        $requiresCollection = $this->requiresCodCollection($order);

        $payment = DeliveryPayment::query()
            ->where('order_id', $order->id)
            ->first();

        $data['requires_cod_collection'] = $requiresCollection;

        $data['cod_amount_to_collect'] = $requiresCollection
            ? $order->total_amount
            : '0.00';

        $data['delivery_payment'] = $payment
            ? $payment->toArray()
            : null;

        return $data;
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

        if (
            (int) $order->delivery_partner_id !==
            (int) $partner->id
        ) {
            return $this->notFound();
        }

        return response()->json([
            'success' => true,
            'data' => $this->orderData($order),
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
            $locked = Order::query()
                ->whereKey($order->id)
                ->where('delivery_partner_id', $partner->id)
                ->lockForUpdate()
                ->first();

            if (!$locked) {
                return $this->notFound();
            }

            // Prevent direct delivery without OTP verification.
            if ($data['status'] === 'delivered') {
                return response()->json([
                    'success' => false,
                    'message' =>
                        'Delivery OTP verification is required.',
                ], 422);
            }

            $transitions = [
                'confirmed' => ['preparing'],
                'preparing' => ['out_for_delivery'],
            ];

            if (!in_array(
                $data['status'],
                $transitions[$locked->status] ?? [],
                true
            )) {
                return response()->json([
                    'success' => false,
                    'message' =>
                        "Cannot change order status from "
                        . "{$locked->status} to {$data['status']}.",
                ], 422);
            }

            $locked->status = $data['status'];
            $locked->save();

            return response()->json([
                'success' => true,
                'message' => 'Order status updated successfully.',
                'data' => $this->orderData($locked),
            ]);
        });
    }

    // POST /api/delivery-partner/orders/{order}/request-delivery-otp
    public function requestDeliveryOtp(
        Request $request,
        Order $order
    ): JsonResponse {
        $partner = $this->partner($request);

        if (!$partner) {
            return $this->denied();
        }

        return DB::transaction(function () use (
            $partner,
            $order
        ) {
            $locked = Order::query()
                ->whereKey($order->id)
                ->where('delivery_partner_id', $partner->id)
                ->lockForUpdate()
                ->first();

            if (!$locked) {
                return $this->notFound();
            }

            if ($locked->status !== 'out_for_delivery') {
                return response()->json([
                    'success' => false,
                    'message' => 'Order must be out for delivery.',
                ], 422);
            }

            return DeliveryOtpService::issue(
                'order',
                $locked->id
            );
        });
    }

    // POST /api/delivery-partner/orders/{order}/verify-delivery-otp
    public function verifyDeliveryOtp(
        Request $request,
        Order $order
    ): JsonResponse {
        $partner = $this->partner($request);

        if (!$partner) {
            return $this->denied();
        }

        $data = $request->validate([
            'otp' => ['required', 'digits:6'],
            'cash_collected' => ['nullable', 'boolean'],
        ]);

        return DB::transaction(function () use (
            $partner,
            $order,
            $data
        ) {
            $locked = Order::query()
                ->whereKey($order->id)
                ->where('delivery_partner_id', $partner->id)
                ->lockForUpdate()
                ->first();

            if (!$locked) {
                return $this->notFound();
            }

            if ($locked->status !== 'out_for_delivery') {
                return response()->json([
                    'success' => false,
                    'message' => 'Order must be out for delivery.',
                ], 422);
            }

            $isCod = strtolower(
                (string) $locked->payment_method
            ) === 'cod';

            $paymentStatus = strtolower(
                (string) $locked->payment_status
            );

            $requiresCollection =
                $this->requiresCodCollection($locked);

            $cashCollected = (bool) (
                $data['cash_collected'] ?? false
            );

            // Reject unsupported COD payment states.
            if (
                $isCod &&
                !in_array(
                    $paymentStatus,
                    ['pending', 'paid'],
                    true
                )
            ) {
                return response()->json([
                    'success' => false,
                    'message' =>
                        'Invalid COD payment status. Contact support.',
                ], 422);
            }

            // Do not complete unpaid online orders.
            if (!$isCod && $paymentStatus !== 'paid') {
                return response()->json([
                    'success' => false,
                    'message' =>
                        'Order payment has not been completed.',
                ], 422);
            }

            // Validate cash confirmation before consuming OTP.
            if ($requiresCollection && !$cashCollected) {
                return response()->json([
                    'success' => false,
                    'message' =>
                        'Confirm cash collection before completing delivery.',
                    'requires_cod_collection' => true,
                    'cod_amount_to_collect' => $locked->total_amount,
                ], 422);
            }

            // Prevent duplicate or inconsistent payment records.
            if (
                $requiresCollection &&
                DeliveryPayment::query()
                    ->where('order_id', $locked->id)
                    ->exists()
            ) {
                return response()->json([
                    'success' => false,
                    'message' =>
                        'A payment record already exists. Contact support.',
                ], 409);
            }

            // Verify and consume the delivery OTP.
            $error = DeliveryOtpService::verify(
                'order',
                $locked->id,
                (string) $data['otp']
            );

            if ($error) {
                return $error;
            }

            // Record cash payment only after successful OTP verification.
            if ($requiresCollection) {
                DeliveryPayment::create([
                    'order_id' => $locked->id,
                    'delivery_partner_id' => $partner->id,

                    // Always use the server-side order amount.
                    'amount' => $locked->total_amount,

                    'payment_method' => 'cod',
                    'payment_status' => 'collected',
                    'collected_at' => now(),
                    'settlement_status' => 'pending',
                    'settled_at' => null,
                    'notes' => 'COD payment collected during delivery.',
                ]);

                $locked->payment_status = 'paid';
            }

            // Handle zero-value COD orders without a cash record.
            if (
                $isCod &&
                $paymentStatus === 'pending' &&
                (float) $locked->total_amount === 0.0
            ) {
                $locked->payment_status = 'paid';
            }

            // Complete the delivery.
           $locked->status = 'delivered';
$locked->save();

// Automatically generate delivery partner earnings.
DeliveryEarningService::createForOrder($locked);

            return response()->json([
                'success' => true,
                'message' => $requiresCollection
                    ? 'OTP verified. COD payment collected and order delivered successfully.'
                    : 'OTP verified. Order delivered successfully.',

                'data' => $this->orderData($locked),
            ]);
        });
    }
}
