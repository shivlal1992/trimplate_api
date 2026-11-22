<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\DeliveryPartner;
use App\Models\Order;
use App\Models\SubscriptionDelivery;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class DeliveryPartnerSubscriptionController extends Controller
{
    private function partner(Request $request): ?DeliveryPartner
    {
        $user = $request->user();

        if (!$user) {
            return null;
        }

        $token = $user->currentAccessToken();

        if (!$token || !$token->can('delivery-partner')) {
            return null;
        }

        return DeliveryPartner::query()
            ->where('user_id', $user->id)
            ->where('phone', $user->phone)
            ->where('is_active', true)
            ->first();
    }

    // GET /api/delivery-partner/dashboard
    // Optional: ?date=2026-11-22
    public function dashboard(Request $request): JsonResponse
    {
        $partner = $this->partner($request);

        if (!$partner) {
            return $this->accessDenied();
        }

        $filters = $request->validate([
            'date' => ['nullable', 'date_format:Y-m-d'],
        ]);

        $date = $filters['date'] ?? now()->toDateString();

        // Regular orders are grouped by creation date.
        // A scheduled delivery date can be used here
        // when that column is added to the orders table.
        $regularCounts = Order::query()
            ->where('delivery_partner_id', $partner->id)
            ->whereDate('created_at', $date)
            ->select('status')
            ->selectRaw('COUNT(*) as total')
            ->groupBy('status')
            ->pluck('total', 'status');

        // Subscription deliveries use their scheduled date.
        $subscriptionCounts = SubscriptionDelivery::query()
            ->where('delivery_partner_id', $partner->id)
            ->whereDate('delivery_date', $date)
            ->select('status')
            ->selectRaw('COUNT(*) as total')
            ->groupBy('status')
            ->pluck('total', 'status');

        $regular = fn (string $status): int =>
            (int) ($regularCounts[$status] ?? 0);

        $subscription = fn (string $status): int =>
            (int) ($subscriptionCounts[$status] ?? 0);

        $regularTotal = (int) $regularCounts->sum();
        $subscriptionTotal = (int) $subscriptionCounts->sum();

        $pending = $regular('pending')
            + $subscription('pending');

        $assigned = $regular('confirmed')
            + $subscription('assigned');

        $preparing = $regular('preparing')
            + $subscription('preparing');

        $outForDelivery = $regular('out_for_delivery')
            + $subscription('out_for_delivery');

        $delivered = $regular('delivered')
            + $subscription('delivered');

        $cancelled = $regular('cancelled')
            + $subscription('cancelled');

        $skipped = $subscription('skipped');

        $totalDeliveries = $regularTotal + $subscriptionTotal;

        $remaining = $pending
            + $assigned
            + $preparing
            + $outForDelivery;

        return response()->json([
            'success' => true,
            'data' => [
                'date' => $date,

                'partner' => [
                    'id' => $partner->id,
                    'name' => $partner->name,
                    'phone' => $partner->phone,
                ],

                'total_deliveries' => $totalDeliveries,

                'regular_orders' => $regularTotal,
                'subscription_deliveries' => $subscriptionTotal,

                'pending' => $pending,
                'assigned' => $assigned,
                'preparing' => $preparing,
                'out_for_delivery' => $outForDelivery,
                'delivered' => $delivered,
                'cancelled' => $cancelled,
                'skipped' => $skipped,

                'remaining' => $remaining,
            ],
        ]);
    }

    // GET /api/delivery-partner/subscription-deliveries
    public function index(Request $request): JsonResponse
    {
        $partner = $this->partner($request);

        if (!$partner) {
            return $this->accessDenied();
        }

        $filters = $request->validate([
            'date' => ['nullable', 'date_format:Y-m-d'],
            'status' => [
                'nullable',
                Rule::in([
                    'pending',
                    'assigned',
                    'preparing',
                    'out_for_delivery',
                    'delivered',
                    'skipped',
                    'cancelled',
                ]),
            ],
            'per_page' => [
                'nullable',
                'integer',
                'min:1',
                'max:100',
            ],
        ]);

        $query = SubscriptionDelivery::query()
            ->where('delivery_partner_id', $partner->id)
            ->with([
                'subscription.plan',
                'subscription.user',
                'deliveryPartner',
            ]);

        if (!empty($filters['date'])) {
            $query->whereDate(
                'delivery_date',
                $filters['date']
            );
        }

        if (!empty($filters['status'])) {
            $query->where('status', $filters['status']);
        }

        $perPage = $filters['per_page'] ?? 30;

        return response()->json([
            'success' => true,
            'data' => $query
                ->orderBy('delivery_date')
                ->orderBy('id')
                ->paginate($perPage),
        ]);
    }

    // GET /api/delivery-partner/subscription-deliveries/{delivery}
    public function show(
        Request $request,
        SubscriptionDelivery $delivery
    ): JsonResponse {
        $partner = $this->partner($request);

        if (!$partner) {
            return $this->accessDenied();
        }

        if (
            (int) $delivery->delivery_partner_id !==
            (int) $partner->id
        ) {
            return $this->deliveryNotFound();
        }

        return response()->json([
            'success' => true,
            'data' => $delivery->load([
                'subscription.plan',
                'subscription.user',
                'deliveryPartner',
            ]),
        ]);
    }

    // PATCH /api/delivery-partner/subscription-deliveries/{delivery}/status
    public function updateStatus(
        Request $request,
        SubscriptionDelivery $delivery
    ): JsonResponse {
        $partner = $this->partner($request);

        if (!$partner) {
            return $this->accessDenied();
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
            $delivery,
            $data
        ) {
            $lockedDelivery = SubscriptionDelivery::query()
                ->whereKey($delivery->id)
                ->where('delivery_partner_id', $partner->id)
                ->lockForUpdate()
                ->first();

            if (!$lockedDelivery) {
                return $this->deliveryNotFound();
            }

            $currentStatus = $lockedDelivery->status;
            $newStatus = $data['status'];

            if (in_array(
                $currentStatus,
                ['delivered', 'skipped', 'cancelled'],
                true
            )) {
                return response()->json([
                    'success' => false,
                    'message' => 'This delivery is already closed.',
                ], 422);
            }

            $allowedTransitions = [
                'assigned' => [
                    'preparing',
                    'out_for_delivery',
                ],
                'preparing' => [
                    'out_for_delivery',
                ],
                'out_for_delivery' => [
                    'delivered',
                ],
            ];

            if (!in_array(
                $newStatus,
                $allowedTransitions[$currentStatus] ?? [],
                true
            )) {
                return response()->json([
                    'success' => false,
                    'message' => 'Invalid delivery status transition.',
                    'current_status' => $currentStatus,
                    'requested_status' => $newStatus,
                ], 422);
            }

            $lockedDelivery->update([
                'status' => $newStatus,
            ]);

            return response()->json([
                'success' => true,
                'message' => 'Delivery status updated successfully.',
                'data' => $lockedDelivery->fresh([
                    'subscription.plan',
                    'subscription.user',
                    'deliveryPartner',
                ]),
            ]);
        });
    }

    private function accessDenied(): JsonResponse
    {
        return response()->json([
            'success' => false,
            'message' => 'Delivery partner access denied.',
        ], 403);
    }

    private function deliveryNotFound(): JsonResponse
    {
        return response()->json([
            'success' => false,
            'message' => 'Delivery not found or not assigned to you.',
        ], 404);
    }
}
