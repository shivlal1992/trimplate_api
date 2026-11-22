<?php

namespace App\Services;

use App\Models\Subscription;
use App\Models\SubscriptionDelivery;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use RuntimeException;

class SubscriptionDeliveryScheduler
{
    // ==========================================
    // GENERATE DAILY DELIVERIES
    // ==========================================

    public function generate(
        Subscription $subscription
    ): int {
        $subscription->loadMissing('plan');

        if ($subscription->status !== 'active') {
            throw new RuntimeException(
                'Only active subscriptions can generate deliveries.'
            );
        }

        $startDate = $subscription->start_date;
        $endDate = $subscription->end_date;

        if (!$startDate) {
            throw new RuntimeException(
                'Subscription start date is missing.'
            );
        }

        $start = Carbon::parse($startDate)
            ->startOfDay();

        if ($endDate) {
            $end = Carbon::parse($endDate)
                ->startOfDay();
        } else {
            $duration = (int) (
                $subscription->plan?->duration_days ?? 0
            );

            if ($duration < 1) {
                throw new RuntimeException(
                    'Invalid subscription duration.'
                );
            }

            $end = $start->copy()
                ->addDays($duration - 1);
        }

        if ($end->lt($start)) {
            throw new RuntimeException(
                'Subscription end date cannot be before start date.'
            );
        }

        // ==========================================
        // CREATE MISSING DELIVERY RECORDS
        // ==========================================

        return DB::transaction(function () use (
            $subscription,
            $start,
            $end
        ) {
            $created = 0;

            $currentDate = $start->copy();

            while ($currentDate->lte($end)) {
                $deliveryDate = $currentDate
                    ->toDateString();

                $record = SubscriptionDelivery::firstOrCreate(
                    [
                        'subscription_id' => $subscription->id,
                        'delivery_date' => $deliveryDate,
                    ],
                    [
                        'status' => 'pending',
                    ]
                );

                if ($record->wasRecentlyCreated) {
                    $created++;
                }

                $currentDate->addDay();
            }

            return $created;
        });
    }
}
