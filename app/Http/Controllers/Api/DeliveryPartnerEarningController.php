<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\DeliveryPartner;
use App\Models\DeliveryPartnerEarning;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class DeliveryPartnerEarningController extends Controller
{
    private function partner(Request $request): ?DeliveryPartner
    {
        $user = $request->user();

        if (
            !$user ||
            !$user->currentAccessToken() ||
            !$user->tokenCan('delivery-partner')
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

    // ==========================================
    // EARNINGS SUMMARY
    // ==========================================

    public function summary(Request $request): JsonResponse
    {
        $partner = $this->partner($request);

        if (!$partner) {
            return $this->denied();
        }

        $today = now()->toDateString();

        $base = DeliveryPartnerEarning::query()
            ->where('delivery_partner_id', $partner->id);

        $todayQuery = (clone $base)
            ->whereDate('earned_at', $today);

        $weekQuery = (clone $base)
            ->whereBetween('earned_at', [
                now()->startOfWeek(),
                now()->endOfWeek(),
            ]);

        $monthQuery = (clone $base)
            ->whereBetween('earned_at', [
                now()->startOfMonth(),
                now()->endOfMonth(),
            ]);

        $pendingQuery = (clone $base)
            ->where('payment_status', 'pending');

        $paidQuery = (clone $base)
            ->where('payment_status', 'paid');

        $orderQuery = (clone $base)
            ->where('delivery_type', 'order');

        $subscriptionQuery = (clone $base)
            ->where('delivery_type', 'subscription');

        $money = fn ($amount) => number_format(
            (float) $amount,
            2,
            '.',
            ''
        );

        return response()->json([
            'success' => true,

            'data' => [
                'date' => $today,

                'today_earnings' => $money(
                    $todayQuery->sum('total_amount')
                ),

                'weekly_earnings' => $money(
                    $weekQuery->sum('total_amount')
                ),

                'monthly_earnings' => $money(
                    $monthQuery->sum('total_amount')
                ),

                'total_earnings' => $money(
                    (clone $base)->sum('total_amount')
                ),

                'pending_earnings' => $money(
                    $pendingQuery->sum('total_amount')
                ),

                'paid_earnings' => $money(
                    $paidQuery->sum('total_amount')
                ),

                'total_incentives' => $money(
                    (clone $base)->sum('incentive_amount')
                ),

                'regular_order_earnings' => $money(
                    $orderQuery->sum('total_amount')
                ),

                'subscription_earnings' => $money(
                    $subscriptionQuery->sum('total_amount')
                ),

                'today_deliveries' => $todayQuery->count(),

                'total_deliveries' => (clone $base)->count(),

                'regular_deliveries' => $orderQuery->count(),

                'subscription_deliveries' =>
                    $subscriptionQuery->count(),

                'pending_count' => $pendingQuery->count(),

                'paid_count' => $paidQuery->count(),
            ],
        ]);
    }

    // ==========================================
    // EARNINGS HISTORY
    // ==========================================

    public function index(Request $request): JsonResponse
    {
        $partner = $this->partner($request);

        if (!$partner) {
            return $this->denied();
        }

        $filters = $request->validate([
            'date' => [
                'nullable',
                'date_format:Y-m-d',
            ],

            'from_date' => [
                'nullable',
                'date_format:Y-m-d',
            ],

            'to_date' => [
                'nullable',
                'date_format:Y-m-d',
                'after_or_equal:from_date',
            ],

            'delivery_type' => [
                'nullable',
                Rule::in([
                    'all',
                    'order',
                    'subscription',
                ]),
            ],

            'payment_status' => [
                'nullable',
                Rule::in([
                    'all',
                    'pending',
                    'paid',
                ]),
            ],

            'per_page' => [
                'nullable',
                'integer',
                'min:1',
                'max:100',
            ],
        ]);

        $query = DeliveryPartnerEarning::query()
            ->where('delivery_partner_id', $partner->id);

        if (!empty($filters['date'])) {
            $query->whereDate(
                'earned_at',
                $filters['date']
            );
        }

        if (!empty($filters['from_date'])) {
            $query->whereDate(
                'earned_at',
                '>=',
                $filters['from_date']
            );
        }

        if (!empty($filters['to_date'])) {
            $query->whereDate(
                'earned_at',
                '<=',
                $filters['to_date']
            );
        }

        if (
            !empty($filters['delivery_type']) &&
            $filters['delivery_type'] !== 'all'
        ) {
            $query->where(
                'delivery_type',
                $filters['delivery_type']
            );
        }

        if (
            !empty($filters['payment_status']) &&
            $filters['payment_status'] !== 'all'
        ) {
            $query->where(
                'payment_status',
                $filters['payment_status']
            );
        }

        return response()->json([
            'success' => true,

            'data' => $query
                ->orderByDesc('earned_at')
                ->orderByDesc('id')
                ->paginate($filters['per_page'] ?? 30)
                ->withQueryString(),
        ]);
    }

    // ==========================================
    // INDIVIDUAL EARNING DETAILS
    // ==========================================

    public function show(
        Request $request,
        int $earning
    ): JsonResponse {
        $partner = $this->partner($request);

        if (!$partner) {
            return $this->denied();
        }

        $record = DeliveryPartnerEarning::query()
            ->where('delivery_partner_id', $partner->id)
            ->whereKey($earning)
            ->firstOrFail();

        return response()->json([
            'success' => true,
            'data' => $record,
        ]);
    }
}
