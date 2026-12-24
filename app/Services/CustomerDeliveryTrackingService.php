<?php
namespace App\Services;

use App\Models\DeliveryPartner;
use App\Models\DeliveryPartnerLocation;
use App\Models\Order;
use App\Models\SubscriptionDelivery;
use App\Models\User;
use Laravel\Sanctum\PersonalAccessToken;

class CustomerDeliveryTrackingService
{
    public static function eligible(int $partnerId, ?string $type, ?int $id): bool
    {
        if (!$id || !in_array($type, ['order','subscription'], true)) return false;
        $orders = Order::where('delivery_partner_id', $partnerId)->where('status','out_for_delivery')->pluck('id');
        $deliveries = SubscriptionDelivery::where('delivery_partner_id', $partnerId)->where('status','out_for_delivery')->pluck('id');
        if ($orders->count() + $deliveries->count() !== 1) return false;
        return ($type === 'order' ? $orders : $deliveries)->contains($id);
    }

    public static function location(?int $partnerId, string $status, string $type, int $id): array
    {
        $unavailable = ['tracking_status'=>'unavailable','location'=>null];
        if (!$partnerId || $status !== 'out_for_delivery') return $unavailable;
        $partner = DeliveryPartner::whereKey($partnerId)->where('is_active',true)->where('is_available',true)->first();
        if (!$partner || !$partner->user_id || !self::eligible($partnerId,$type,$id)) return $unavailable;
        $location = DeliveryPartnerLocation::where('delivery_partner_id',$partnerId)->where('share_with_customer',true)->where('customer_delivery_type',$type)->where('customer_delivery_id',$id)->first();
        if (!$location) return $unavailable;
        $token = PersonalAccessToken::find($location->token_id);
        $expiration = config('sanctum.expiration');
        if (!$token || (int)$token->tokenable_id !== (int)$partner->user_id || $token->tokenable_type !== (new User)->getMorphClass() || !in_array('delivery-partner',$token->abilities ?? [],true) || ($token->expires_at && $token->expires_at->isPast()) || ($expiration && $token->created_at->lte(now()->subMinutes($expiration)))) return $unavailable;
        if (!$location->received_at || $location->received_at->lt(now()->subSeconds(90)) || $location->latitude === null || $location->longitude === null) return ['tracking_status'=>'waiting_or_stale','location'=>null];
        return ['tracking_status'=>'live','delivery_partner_name'=>$partner->name,'location'=>['latitude'=>$location->latitude,'longitude'=>$location->longitude,'accuracy'=>$location->accuracy,'received_at'=>$location->received_at]];
    }
}
