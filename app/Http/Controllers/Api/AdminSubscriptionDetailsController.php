<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Subscription;
use App\Models\SubscriptionDelivery;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Read-only, admin-only subscription details. Mutations continue through the
 * existing subscription status and subscription delivery controllers.
 */
class AdminSubscriptionDetailsController extends Controller
{
    public function show(Request $request, Subscription $subscription): JsonResponse
    {
        $validated = $request->validate([
            'page' => 'sometimes|integer|min:1',
        ]);

        $subscription->load([
            'user:id,name,phone,email',
            'plan:id,name,duration_days',
        ]);

        $attributes = $subscription->getAttributes();

        $query = SubscriptionDelivery::query()
            ->where('subscription_id', $subscription->id);

        $counts = (clone $query)
            ->selectRaw('status, COUNT(*) as total')
            ->groupBy('status')
            ->pluck('total', 'status');

        $deliveries = (clone $query)
            ->with('deliveryPartner:id,name,phone,is_active,is_available')
            ->orderBy('delivery_date')
            ->orderBy('id')
            ->paginate(30, ['id', 'subscription_id', 'delivery_date', 'delivery_partner_id', 'status'], 'page', $validated['page'] ?? 1)
            ->through(function (SubscriptionDelivery $delivery) {
                $partner = $delivery->deliveryPartner;

                return [
                    'id' => $delivery->id,
                    'delivery_date' => $delivery->delivery_date?->format('Y-m-d'),
                    'status' => $delivery->status,
                    'delivery_partner_id' => $delivery->delivery_partner_id,
                    'delivery_partner' => $partner ? [
                        'id' => $partner->id,
                        'name' => $partner->name,
                        'phone' => $partner->phone,
                        'is_active' => (bool) $partner->is_active,
                        'is_available' => (bool) $partner->is_available,
                    ] : null,
                ];
            });

        return response()->json([
            'success' => true,
            'data' => [
                'subscription' => [
                    'id' => $subscription->id,
                    'customer_name' => ($attributes['customer_name'] ?? null) ?: $subscription->user?->name,
                    'customer_phone' => ($attributes['delivery_phone'] ?? null) ?: (($attributes['phone'] ?? null) ?: $subscription->user?->phone),
                    'customer_email' => $subscription->user?->email,
                    'delivery_address' => $attributes['delivery_address'] ?? null,
                    'delivery_pincode' => $attributes['delivery_pincode'] ?? null,
                    'plan_name' => $subscription->plan?->name,
                    'plan_duration' => $subscription->plan?->duration_days,
                    'menu_type' => $subscription->menu_type,
                    'meal_preferences' => $subscription->meal_preferences ?? [],
                    'persons' => $attributes['persons'] ?? $attributes['quantity'] ?? 1,
                    'start_date' => $subscription->start_date?->format('Y-m-d'),
                    'end_date' => $subscription->end_date?->format('Y-m-d'),
                    'total_amount' => $subscription->total_amount,
                    'delivery_charge' => $subscription->delivery_charge ?? '0.00',
                    'status' => $subscription->status,
                    'payment_status' => $subscription->payment_status,
                ],
                'summary' => [
                    'scheduled' => $deliveries->total(),
                    'unassigned' => (clone $query)
                        ->whereNull('delivery_partner_id')
                        ->whereIn('status', ['pending', 'assigned', 'preparing'])
                        ->count(),
                    'out_for_delivery' => (int) ($counts['out_for_delivery'] ?? 0),
                    'delivered' => (int) ($counts['delivered'] ?? 0),
                ],
                'deliveries' => $deliveries,
            ],
        ])->header('Cache-Control', 'no-store');
    }
}
