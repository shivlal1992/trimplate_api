<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Subscription;
use App\Services\SubscriptionDeliveryScheduler;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\Rule;

class AdminSubscriptionController extends Controller
{
    // ==========================================
    // SUBSCRIPTIONS QUERY
    // ==========================================

    private function subscriptionsQuery()
    {
        return DB::table('subscriptions as s')
            ->leftJoin(
                'users as u',
                'u.id',
                '=',
                's.user_id'
            )
            ->leftJoin(
                'subscription_plans as p',
                'p.id',
                '=',
                's.subscription_plan_id'
            )
            ->select(
                's.*',
                'u.name as customer_name',
                'u.phone as customer_phone',
                'u.email as customer_email',
                'p.name as plan_name',
                'p.duration_days as plan_duration',
                'p.price as plan_price'
            );
    }

    // ==========================================
    // GET ALL SUBSCRIPTIONS
    // GET /api/admin/subscriptions
    // ==========================================

    public function index(Request $request)
    {
        $validated = $request->validate([
            'status' => 'nullable|string|max:30',
            'search' => 'nullable|string|max:255',
        ]);

        $query = $this->subscriptionsQuery();

        if (!empty($validated['status'])) {
            $query->where(
                's.status',
                $validated['status']
            );
        }

        if (!empty($validated['search'])) {
            $search = trim($validated['search']);

            $query->where(function ($q) use ($search) {
                $q->where(
                    'u.name',
                    'like',
                    "%{$search}%"
                )
                ->orWhere(
                    'u.phone',
                    'like',
                    "%{$search}%"
                )
                ->orWhere(
                    'p.name',
                    'like',
                    "%{$search}%"
                );
            });
        }

        $subscriptions = $query
            ->orderByDesc('s.id')
            ->get();

        return response()->json([
            'success' => true,
            'data' => $subscriptions,
        ]);
    }

    // ==========================================
    // SUBSCRIPTION STATISTICS
    // GET /api/admin/subscriptions/statistics
    // ==========================================

    public function statistics()
    {
        $counts = DB::table('subscriptions')
            ->select(
                'status',
                DB::raw('COUNT(*) as total')
            )
            ->groupBy('status')
            ->pluck('total', 'status');

        return response()->json([
            'success' => true,
            'data' => [
                'total' => array_sum($counts->all()),

                'pending' => (int) (
                    $counts['pending'] ?? 0
                ),

                'active' => (int) (
                    $counts['active'] ?? 0
                ),

                'completed' => (int) (
                    $counts['completed'] ?? 0
                ),

                'expired' => (int) (
                    $counts['expired'] ?? 0
                ),

                'cancelled' =>
                    (int) ($counts['cancelled'] ?? 0) +
                    (int) ($counts['canceled'] ?? 0),
            ],
        ]);
    }

    // ==========================================
    // UPDATE SUBSCRIPTION STATUS
    // PATCH /api/admin/subscriptions/{subscription}/status
    // ==========================================

    public function updateStatus(
        Request $request,
        int $subscription,
        SubscriptionDeliveryScheduler $scheduler
    ) {
        $validated = $request->validate([
            'status' => [
                'required',
                Rule::in([
                    'pending',
                    'active',
                    'completed',
                    'cancelled',
                ]),
            ],
        ]);

        $newStatus = $validated['status'];

        $result = DB::transaction(function () use (
            $subscription,
            $newStatus,
            $scheduler
        ) {
            // Lock the subscription to prevent
            // concurrent status changes.

            $record = DB::table('subscriptions')
                ->where('id', $subscription)
                ->lockForUpdate()
                ->first();

            if (!$record) {
                return [
                    'success' => false,
                    'code' => 404,
                    'message' => 'Subscription not found',
                ];
            }

            $oldStatus = strtolower(
                (string) $record->status
            );

            // Closed subscriptions cannot
            // be activated or modified again.

            if (in_array($oldStatus, [
                'completed',
                'expired',
                'cancelled',
                'canceled',
            ], true)) {
                return [
                    'success' => false,
                    'code' => 422,
                    'message' =>
                        'This subscription is already closed',
                ];
            }

            $changes = [
                'status' => $newStatus,
            ];

            if (Schema::hasColumn(
                'subscriptions',
                'updated_at'
            )) {
                $changes['updated_at'] = now();
            }

            DB::table('subscriptions')
                ->where('id', $subscription)
                ->update($changes);

            $createdDeliveries = 0;

            // Automatically generate daily deliveries
            // only when subscription becomes ACTIVE.

            if (
                $newStatus === 'active' &&
                $oldStatus !== 'active'
            ) {
                $subscriptionModel = Subscription::with(
                    'plan'
                )->findOrFail($subscription);

                $createdDeliveries = $scheduler->generate(
                    $subscriptionModel
                );
            }

            // Cancel only pending future deliveries
            // when subscription is cancelled.

            if ($newStatus === 'cancelled') {
                DB::table('subscription_deliveries')
                    ->where(
                        'subscription_id',
                        $subscription
                    )
                    ->whereDate(
                        'delivery_date',
                        '>=',
                        now()->toDateString()
                    )
                    ->whereIn('status', [
                        'pending',
                        'assigned',
                        'preparing',
                    ])
                    ->update([
                        'status' => 'cancelled',
                        'updated_at' => now(),
                    ]);
            }

            return [
                'success' => true,
                'code' => 200,
                'created_deliveries' => $createdDeliveries,
            ];
        });

        if (!$result['success']) {
            return response()->json([
                'success' => false,
                'message' => $result['message'],
            ], $result['code']);
        }

        return response()->json([
            'success' => true,
            'message' =>
                'Subscription status updated successfully',
            'created_deliveries' =>
                $result['created_deliveries'],
            'data' => $this->subscriptionsQuery()
                ->where('s.id', $subscription)
                ->first(),
        ]);
    }
}
