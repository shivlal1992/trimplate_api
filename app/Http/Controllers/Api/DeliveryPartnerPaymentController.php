<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\DeliveryPartner;
use App\Models\DeliveryPayment;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class DeliveryPartnerPaymentController extends Controller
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

    public function index(Request $request): JsonResponse
    {
        $partner = $this->partner($request);

        if (!$partner) {
            return $this->denied();
        }

        $filters = $request->validate([
            'date' => ['nullable', 'date_format:Y-m-d'],
            'settlement_status' => [
                'nullable',
                Rule::in(['all', 'pending', 'settled']),
            ],
            'per_page' => [
                'nullable',
                'integer',
                'min:1',
                'max:100',
            ],
        ]);

        $base = DeliveryPayment::query()
            ->where('delivery_partner_id', $partner->id)
            ->where('payment_method', 'cod')
            ->where('payment_status', 'collected');

        $query = (clone $base)->with([
            'order:id,order_number',
        ]);

        if (!empty($filters['date'])) {
            $query->whereDate(
                'collected_at',
                $filters['date']
            );
        }

        $status = $filters['settlement_status'] ?? 'all';

        if ($status !== 'all') {
            $query->where('settlement_status', $status);
        }

        $payments = $query
            ->orderByDesc('collected_at')
            ->orderByDesc('id')
            ->paginate($filters['per_page'] ?? 30)
            ->withQueryString();

        return response()->json([
            'success' => true,
            'data' => $payments,
        ]);
    }

    public function summary(Request $request): JsonResponse
    {
        $partner = $this->partner($request);

        if (!$partner) {
            return $this->denied();
        }

        $filters = $request->validate([
            'date' => ['nullable', 'date_format:Y-m-d'],
        ]);

        $today = now()->toDateString();
        $date = $filters['date'] ?? $today;

        $base = DeliveryPayment::query()
            ->where('delivery_partner_id', $partner->id)
            ->where('payment_method', 'cod')
            ->where('payment_status', 'collected');

        $todayQuery = (clone $base)
            ->whereDate('collected_at', $today);

        $selectedQuery = (clone $base)
            ->whereDate('collected_at', $date);

        $pendingQuery = (clone $base)
            ->where('settlement_status', 'pending');

        $settledQuery = (clone $base)
            ->where('settlement_status', 'settled');

        return response()->json([
            'success' => true,
            'data' => [
                'date' => $date,

                'today_collected' => number_format(
                    (float) $todayQuery->sum('amount'),
                    2, '.', ''
                ),

                'today_collections' => $todayQuery->count(),

                'selected_date_collected' => number_format(
                    (float) $selectedQuery->sum('amount'),
                    2, '.', ''
                ),

                'selected_date_collections' =>
                    $selectedQuery->count(),

                'total_collected' => number_format(
                    (float) (clone $base)->sum('amount'),
                    2, '.', ''
                ),

                'total_collections' => (clone $base)->count(),

                'pending_settlement' => number_format(
                    (float) $pendingQuery->sum('amount'),
                    2, '.', ''
                ),

                'pending_collections' => $pendingQuery->count(),

                'settled_amount' => number_format(
                    (float) $settledQuery->sum('amount'),
                    2, '.', ''
                ),

                'settled_collections' => $settledQuery->count(),
            ],
        ]);
    }
}