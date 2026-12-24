<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\DeliveryPartner;
use App\Models\Subscription;
use App\Models\SubscriptionDelivery;
use App\Services\SubscriptionDeliveryScheduler;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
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

            'delivery_partner_id' => [
                'nullable',
                'integer',
                'exists:delivery_partners,id',
            ],
        ]);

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
        ])->orderBy('delivery_date')
          ->orderBy('id');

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

        if (!empty($filters['delivery_partner_id'])) {
            $query->where(
                'delivery_partner_id',
                $filters['delivery_partner_id']
            );
        }

        return response()->json([
            'success' => true,
            'data' => $query->paginate(30)
                ->withQueryString(),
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
                'integer',
                'exists:delivery_partners,id',
            ],

            'notes' => [
                'sometimes',
                'nullable',
                'string',
                'max:2000',
            ],
        ]);

        $updatedDelivery = DB::transaction(function () use (
            $delivery,
            $data
        ) {
            $partner = null;

            if (
                array_key_exists('delivery_partner_id', $data) &&
                $data['delivery_partner_id'] !== null
            ) {
                $partner = DeliveryPartner::whereKey(
                    $data['delivery_partner_id']
                )->lockForUpdate()->first();
            }

            $lockedDelivery = SubscriptionDelivery::whereKey(
                $delivery->id
            )->lockForUpdate()->firstOrFail();

            // Prevent changes to closed deliveries.
            if (in_array(
                $lockedDelivery->status,
                ['delivered', 'cancelled'],
                true
            )) {
                throw ValidationException::withMessages([
                    'status' => [
                        'This delivery is already closed.',
                    ],
                ]);
            }

            // Delivery completion must use the existing OTP flow.
            if (($data['status'] ?? null) === 'delivered') {
                throw ValidationException::withMessages([
                    'status' => [
                        'Complete this delivery using delivery OTP verification.',
                    ],
                ]);
            }

            // Validate new delivery partner assignment.
            if (array_key_exists('delivery_partner_id', $data)) {
                if ($data['delivery_partner_id'] !== null) {
                    $isNewAssignment =
                        (int) $lockedDelivery->delivery_partner_id !==
                        (int) $data['delivery_partner_id'];

                    if (!$partner) {
                        throw ValidationException::withMessages([
                            'delivery_partner_id' => [
                                'Delivery partner not found.',
                            ],
                        ]);
                    }

                    if ($isNewAssignment) {
                        if (!$partner->is_active) {
                            throw ValidationException::withMessages([
                                'delivery_partner_id' => [
                                    'This delivery partner is inactive.',
                                ],
                            ]);
                        }

                        if (!$partner->is_available) {
                            throw ValidationException::withMessages([
                                'delivery_partner_id' => [
                                    'This delivery partner is currently offline. Please select an online partner.',
                                ],
                            ]);
                        }

                        if (
                            !isset($data['status']) &&
                            $lockedDelivery->status === 'pending'
                        ) {
                            $data['status'] = 'assigned';
                        }
                    }
                } else {
                    // Return unassigned active deliveries to pending.
                    if (
                        !isset($data['status']) &&
                        in_array(
                            $lockedDelivery->status,
                            [
                                'assigned',
                                'preparing',
                                'out_for_delivery',
                            ],
                            true
                        )
                    ) {
                        $data['status'] = 'pending';
                    }
                }
            }

            $finalPartnerId = array_key_exists(
                'delivery_partner_id',
                $data
            )
                ? $data['delivery_partner_id']
                : $lockedDelivery->delivery_partner_id;

            $finalStatus = $data['status']
                ?? $lockedDelivery->status;

            if (
                $finalPartnerId === null &&
                in_array(
                    $finalStatus,
                    [
                        'assigned',
                        'preparing',
                        'out_for_delivery',
                    ],
                    true
                )
            ) {
                throw ValidationException::withMessages([
                    'delivery_partner_id' => [
                        'Please assign a delivery partner first.',
                    ],
                ]);
            }

            $oldPartner = $lockedDelivery->delivery_partner_id;
            $oldStatus = $lockedDelivery->status;
            $lockedDelivery->update($data);
            \App\Services\DeliveryPartnerNotificationService::deliveryChanged('subscription', $lockedDelivery->id, $oldPartner === null ? null : (int) $oldPartner, $lockedDelivery->delivery_partner_id === null ? null : (int) $lockedDelivery->delivery_partner_id, $oldStatus, $lockedDelivery->status);

            return $lockedDelivery->fresh([
                'subscription.plan',
                'subscription.user',
                'deliveryPartner',
            ]);
        }, 3);

        return response()->json([
            'success' => true,
            'message' => 'Delivery updated successfully.',
            'data' => $updatedDelivery,
        ]);
    }
}