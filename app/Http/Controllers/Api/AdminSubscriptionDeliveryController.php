<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Subscription;
use App\Models\SubscriptionDelivery;
use App\Services\SubscriptionDeliveryScheduler;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Throwable;

class AdminSubscriptionDeliveryController extends Controller
{
    // ==========================================
    // GET SUBSCRIPTION DELIVERIES
    // ==========================================

    public function index(
        Request $request,
        SubscriptionDeliveryScheduler $scheduler
    ) {
        $filters = $request->validate([
            'date' => 'nullable|date_format:Y-m-d',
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
        ]);

        // Generate any missing deliveries for
        // subscriptions that are already active.
        // Existing delivery records are preserved.

        try {
            Subscription::where('status', 'active')
                ->with('plan')
                ->chunkById(100, function ($subscriptions) use (
                    $scheduler
                ) {
                    foreach ($subscriptions as $subscription) {
                        $scheduler->generate($subscription);
                    }
                });
        } catch (Throwable $e) {
            report($e);

            return response()->json([
                'success' => false,
                'message' =>
                    'Unable to synchronize subscription deliveries.',
            ], 500);
        }

        $query = SubscriptionDelivery::with([
            'subscription.plan',
            'subscription.user',
            'deliveryPartner',
        ])->orderBy('delivery_date');

        if (!empty($filters['date'])) {
            $query->whereDate(
                'delivery_date',
                $filters['date']
            );
        }

        if (!empty($filters['status'])) {
            $query->where(
                'status',
                $filters['status']
            );
        }

        return response()->json([
            'success' => true,
            'data' => $query->paginate(30),
        ]);
    }

    // ==========================================
    // GENERATE SUBSCRIPTION DELIVERIES
    // ==========================================

    public function generate(
        Subscription $subscription,
        SubscriptionDeliveryScheduler $scheduler
    ) {
        if ($subscription->status !== 'active') {
            return response()->json([
                'success' => false,
                'message' =>
                    'Only active subscriptions can be scheduled.',
            ], 422);
        }

        try {
            $created = $scheduler->generate($subscription);

            return response()->json([
                'success' => true,
                'message' =>
                    "$created delivery records created.",
                'created_deliveries' => $created,
                'subscription_id' => $subscription->id,
            ]);
        } catch (Throwable $e) {
            report($e);

            return response()->json([
                'success' => false,
                'message' =>
                    'Unable to generate subscription deliveries.',
            ], 500);
        }
    }

    // ==========================================
    // UPDATE DELIVERY STATUS / PARTNER
    // ==========================================

    public function update(
        Request $request,
        SubscriptionDelivery $delivery
    ) {
        $data = $request->validate([
            'status' => [
                'sometimes',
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

            'delivery_partner_id' => [
                'sometimes',
                'nullable',
                'exists:delivery_partners,id',
            ],

            'notes' => [
                'sometimes',
                'nullable',
                'string',
                'max:2000',
            ],
        ]);

        // Prevent modification of completed
        // or cancelled delivery records.

        if (in_array($delivery->status, [
            'delivered',
            'cancelled',
        ], true)) {
            return response()->json([
                'success' => false,
                'message' =>
                    'This delivery is already closed.',
            ], 422);
        }

        $delivery->update($data);

        return response()->json([
            'success' => true,
            'message' => 'Delivery updated successfully',
            'data' => $delivery->fresh([
                'subscription.plan',
                'subscription.user',
                'deliveryPartner',
            ]),
        ]);
    }
}
