<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\DeliveryPartner;
use App\Models\Order;
use App\Models\SubscriptionDelivery;
use App\Services\DeliveryOtpService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use App\Services\DeliveryEarningService;

class DeliveryPartnerSubscriptionController extends Controller
{
    private function partner(Request $request): ?DeliveryPartner
    {
        $user = $request->user();
        if (!$user || !$user->currentAccessToken() || !in_array('delivery-partner', $user->currentAccessToken()->abilities ?? [], true)) return null;
        return DeliveryPartner::query()->where('user_id', $user->id)
            ->where('phone', $user->phone)->where('is_active', true)->first();
    }

    private function accessDenied(): JsonResponse
    {
        return response()->json(['success' => false, 'message' => 'Delivery partner access denied.'], 403);
    }

    private function deliveryNotFound(): JsonResponse
    {
        return response()->json(['success' => false, 'message' => 'Delivery not found or not assigned to you.'], 404);
    }

    public function dashboard(Request $request): JsonResponse
    {
        $partner = $this->partner($request);
        if (!$partner) return $this->accessDenied();
        $filters = $request->validate(['date' => ['nullable', 'date_format:Y-m-d']]);
        $date = $filters['date'] ?? now()->toDateString();
        $regularCounts = Order::query()->where('delivery_partner_id', $partner->id)
            ->whereDate('created_at', $date)->select('status')->selectRaw('COUNT(*) as total')
            ->groupBy('status')->pluck('total', 'status');
        $subscriptionCounts = SubscriptionDelivery::query()->where('delivery_partner_id', $partner->id)
            ->whereDate('delivery_date', $date)->select('status')->selectRaw('COUNT(*) as total')
            ->groupBy('status')->pluck('total', 'status');
        $regular = fn (string $status): int => (int) ($regularCounts[$status] ?? 0);
        $subscription = fn (string $status): int => (int) ($subscriptionCounts[$status] ?? 0);
        $regularTotal = (int) $regularCounts->sum();
        $subscriptionTotal = (int) $subscriptionCounts->sum();
        $pending = $regular('pending') + $subscription('pending');
        $assigned = $regular('confirmed') + $subscription('assigned');
        $preparing = $regular('preparing') + $subscription('preparing');
        $outForDelivery = $regular('out_for_delivery') + $subscription('out_for_delivery');
        $delivered = $regular('delivered') + $subscription('delivered');
        $cancelled = $regular('cancelled') + $subscription('cancelled');
        $skipped = $subscription('skipped');
        return response()->json(['success' => true, 'data' => [
            'date' => $date,
            'partner' => ['id' => $partner->id, 'name' => $partner->name, 'phone' => $partner->phone],
            'total_deliveries' => $regularTotal + $subscriptionTotal,
            'regular_orders' => $regularTotal,
            'subscription_deliveries' => $subscriptionTotal,
            'pending' => $pending, 'assigned' => $assigned, 'preparing' => $preparing,
            'out_for_delivery' => $outForDelivery, 'delivered' => $delivered,
            'cancelled' => $cancelled, 'skipped' => $skipped,
            'remaining' => $pending + $assigned + $preparing + $outForDelivery,
        ]]);
    }

    public function index(Request $request): JsonResponse
    {
        $partner = $this->partner($request);
        if (!$partner) return $this->accessDenied();
        $filters = $request->validate([
            'date' => ['nullable', 'date_format:Y-m-d'],
            'status' => ['nullable', Rule::in(['pending', 'assigned', 'preparing', 'out_for_delivery', 'delivered', 'skipped', 'cancelled'])],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);
        $query = SubscriptionDelivery::query()->where('delivery_partner_id', $partner->id)
            ->with(['subscription.plan', 'subscription.user', 'deliveryPartner']);
        if (!empty($filters['date'])) $query->whereDate('delivery_date', $filters['date']);
        if (!empty($filters['status'])) $query->where('status', $filters['status']);
        return response()->json(['success' => true, 'data' => $query
            ->orderBy('delivery_date')->orderBy('id')->paginate($filters['per_page'] ?? 30)]);
    }

    public function show(Request $request, SubscriptionDelivery $delivery): JsonResponse
    {
        $partner = $this->partner($request);
        if (!$partner) return $this->accessDenied();
        if ((int) $delivery->delivery_partner_id !== (int) $partner->id) return $this->deliveryNotFound();
        return response()->json(['success' => true, 'data' => $delivery->load([
            'subscription.plan', 'subscription.user', 'deliveryPartner',
        ])]);
    }

    public function updateStatus(Request $request, SubscriptionDelivery $delivery): JsonResponse
    {
        $partner = $this->partner($request);
        if (!$partner) return $this->accessDenied();
        $data = $request->validate(['status' => ['required', Rule::in(['preparing', 'out_for_delivery', 'delivered'])]]);
        return DB::transaction(function () use ($partner, $delivery, $data) {
            $locked = SubscriptionDelivery::query()->whereKey($delivery->id)
                ->where('delivery_partner_id', $partner->id)->lockForUpdate()->first();
            if (!$locked) return $this->deliveryNotFound();
            if ($data['status'] === 'delivered') {
                return response()->json(['success' => false,
                    'message' => 'Delivery OTP verification is required. Use the verify-delivery-otp endpoint.'], 422);
            }
            if (in_array($locked->status, ['delivered', 'skipped', 'cancelled'], true)) {
                return response()->json(['success' => false, 'message' => 'This delivery is already closed.'], 422);
            }
            $transitions = ['assigned' => ['preparing', 'out_for_delivery'],
                'preparing' => ['out_for_delivery']];
            if (!in_array($data['status'], $transitions[$locked->status] ?? [], true)) {
                return response()->json(['success' => false, 'message' => 'Invalid delivery status transition.',
                    'current_status' => $locked->status, 'requested_status' => $data['status']], 422);
            }
            $locked->status = $data['status'];
            $locked->save();
            return response()->json(['success' => true, 'message' => 'Delivery status updated successfully.',
                'data' => $locked->fresh(['subscription.plan', 'subscription.user', 'deliveryPartner'])]);
        });
    }

    public function requestDeliveryOtp(Request $request, SubscriptionDelivery $delivery): JsonResponse
    {
        $partner = $this->partner($request);
        if (!$partner) return $this->accessDenied();
        return DB::transaction(function () use ($partner, $delivery) {
            $locked = SubscriptionDelivery::query()->whereKey($delivery->id)
                ->where('delivery_partner_id', $partner->id)->lockForUpdate()->first();
            if (!$locked) return $this->deliveryNotFound();
            if ($locked->status !== 'out_for_delivery') {
                return response()->json(['success' => false, 'message' => 'Delivery must be out for delivery.'], 422);
            }
            return DeliveryOtpService::issue('subscription', $locked->id);
        });
    }

    public function verifyDeliveryOtp(Request $request, SubscriptionDelivery $delivery): JsonResponse
    {
        $partner = $this->partner($request);
        if (!$partner) return $this->accessDenied();
        $data = $request->validate(['otp' => ['required', 'digits:6']]);
        return DB::transaction(function () use ($partner, $delivery, $data) {
            $locked = SubscriptionDelivery::query()->whereKey($delivery->id)
                ->where('delivery_partner_id', $partner->id)->lockForUpdate()->first();
            if (!$locked) return $this->deliveryNotFound();
            if ($locked->status !== 'out_for_delivery') {
                return response()->json(['success' => false, 'message' => 'Delivery must be out for delivery.'], 422);
            }
            $error = DeliveryOtpService::verify('subscription', $locked->id, $data['otp']);
            if ($error) return $error;
            $locked->status = 'delivered';
$locked->save();

// Automatically generate subscription delivery earnings.
DeliveryEarningService::createForSubscription($locked);
            return response()->json(['success' => true, 'message' => 'OTP verified. Subscription delivery completed.',
                'data' => $locked->fresh(['subscription.plan', 'subscription.user', 'deliveryPartner'])]);
        });
    }
}
