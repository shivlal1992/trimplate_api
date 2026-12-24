<?php

namespace App\Services;

use App\Models\DeliveryEarningSetting;
use App\Models\DeliveryPartnerEarning;
use App\Models\Order;
use App\Models\SubscriptionDelivery;
use Illuminate\Support\Facades\DB;
use RuntimeException;

class DeliveryEarningService
{
    public static function createForOrder(
        Order $order
    ): ?DeliveryPartnerEarning {
        return self::createEarning(
            'order',
            $order->id
        );
    }

    public static function createForSubscription(
        SubscriptionDelivery $delivery
    ): ?DeliveryPartnerEarning {
        return self::createEarning(
            'subscription',
            $delivery->id
        );
    }

    private static function createEarning(
        string $deliveryType,
        int $deliveryId
    ): ?DeliveryPartnerEarning {

        return DB::transaction(function () use (
            $deliveryType,
            $deliveryId
        ) {
            $delivery = match ($deliveryType) {
                'order' => Order::query()
                    ->whereKey($deliveryId)
                    ->lockForUpdate()
                    ->firstOrFail(),

                'subscription' => SubscriptionDelivery::query()
                    ->whereKey($deliveryId)
                    ->lockForUpdate()
                    ->firstOrFail(),

                default => throw new RuntimeException(
                    'Invalid delivery type.'
                ),
            };

            if ($delivery->status !== 'delivered') {
                return null;
            }

            if (!$delivery->delivery_partner_id) {
                throw new RuntimeException(
                    'Delivery partner is missing.'
                );
            }

            // Return existing earning without duplication.
            $existing = DeliveryPartnerEarning::query()
                ->where('delivery_type', $deliveryType)
                ->where('delivery_id', $deliveryId)
                ->first();

            if ($existing) {
                return $existing;
            }

            // Read the configured earning rate.
            $setting = DeliveryEarningSetting::query()
                ->where('delivery_type', $deliveryType)
                ->sharedLock()
                ->firstOrFail();

            if (!$setting->is_active) {
                return null;
            }

            return DeliveryPartnerEarning::create([
                'delivery_partner_id' =>
                    $delivery->delivery_partner_id,

                'delivery_type' => $deliveryType,

                'delivery_id' => $deliveryId,

                'base_amount' => $setting->amount,

                'incentive_amount' => '0.00',

                'total_amount' => $setting->amount,

                'payment_status' => 'pending',

                'earned_at' => now(),

                'paid_at' => null,

                'notes' => 'Earning generated after delivery completion.',
            ]);
        });
    }
}