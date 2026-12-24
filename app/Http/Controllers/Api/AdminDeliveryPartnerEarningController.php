<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\DeliveryPartnerEarning;
use App\Models\DeliveryEarningSetting;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class AdminDeliveryPartnerEarningController extends Controller
{
    private function filteredQuery(Request $request)
    {
        $filters = $request->validate([
            'delivery_partner_id' =>
                'nullable|integer|exists:delivery_partners,id',

            'date' => 'nullable|date_format:Y-m-d',

            'from_date' => 'nullable|date_format:Y-m-d',

            'to_date' =>
                'nullable|date_format:Y-m-d|after_or_equal:from_date',

            'delivery_type' => [
                'nullable',
                Rule::in(['all', 'order', 'subscription']),
            ],

            'payment_status' => [
                'nullable',
                Rule::in(['all', 'pending', 'paid']),
            ],

            'per_page' => 'nullable|integer|min:1|max:100',
        ]);

        $query = DeliveryPartnerEarning::query();

        if (!empty($filters['delivery_partner_id'])) {
            $query->where(
                'delivery_partner_id',
                $filters['delivery_partner_id']
            );
        }

        if (!empty($filters['date'])) {
            $query->whereDate('earned_at', $filters['date']);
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

        foreach (['delivery_type', 'payment_status'] as $field) {
            if (
                !empty($filters[$field]) &&
                $filters[$field] !== 'all'
            ) {
                $query->where($field, $filters[$field]);
            }
        }

        return $query;
    }

    // ==========================================
    // ADMIN EARNINGS HISTORY
    // ==========================================

    public function index(Request $request): JsonResponse
    {
        $query = $this->filteredQuery($request);

        return response()->json([
            'success' => true,

            'data' => $query
                ->with('deliveryPartner')
                ->orderByDesc('earned_at')
                ->orderByDesc('id')
                ->paginate($request->input('per_page', 30))
                ->withQueryString(),
        ]);
    }

    // ==========================================
    // ADMIN EARNINGS SUMMARY
    // ==========================================

    public function summary(Request $request): JsonResponse
    {
        $base = $this->filteredQuery($request);

        $pending = (clone $base)
            ->where('payment_status', 'pending');

        $paid = (clone $base)
            ->where('payment_status', 'paid');

        $money = fn ($amount) => number_format(
            (float) $amount,
            2,
            '.',
            ''
        );

        return response()->json([
            'success' => true,

            'data' => [
                'total_earnings' => $money(
                    (clone $base)->sum('total_amount')
                ),

                'pending_earnings' => $money(
                    $pending->sum('total_amount')
                ),

                'paid_earnings' => $money(
                    $paid->sum('total_amount')
                ),

                'total_incentives' => $money(
                    (clone $base)->sum('incentive_amount')
                ),

                'total_deliveries' => (clone $base)->count(),

                'pending_count' => $pending->count(),

                'paid_count' => $paid->count(),

                'total_partners' => (clone $base)
                    ->distinct()
                    ->count('delivery_partner_id'),
            ],
        ]);
    }

    // ==========================================
    // EARNING RATE SETTINGS
    // ==========================================

    public function settings(): JsonResponse
    {
        return response()->json([
            'success' => true,

            'data' => DeliveryEarningSetting::query()
                ->orderBy('id')
                ->get(),
        ]);
    }

    public function updateSetting(
        Request $request,
        DeliveryEarningSetting $setting
    ): JsonResponse {
        $data = $request->validate([
            'amount' => [
                'required',
                'numeric',
                'min:0',
                'max:100000',
                'decimal:0,2',
            ],

            'is_active' => 'sometimes|boolean',
        ]);

        $setting->update($data);

        return response()->json([
            'success' => true,
            'message' => 'Earning rate updated successfully.',
            'data' => $setting->fresh(),
        ]);
    }

    // ==========================================
    // INDIVIDUAL EARNING DETAILS
    // ==========================================

    public function show(
        DeliveryPartnerEarning $earning
    ): JsonResponse {
        return response()->json([
            'success' => true,
            'data' => $earning->load('deliveryPartner'),
        ]);
    }

    // ==========================================
    // UPDATE INCENTIVE
    // ==========================================

    public function updateIncentive(
        Request $request,
        DeliveryPartnerEarning $earning
    ): JsonResponse {
        $data = $request->validate([
            'incentive_amount' => [
                'required',
                'numeric',
                'min:0',
                'max:100000',
                'decimal:0,2',
            ],
        ]);

        return DB::transaction(function () use ($earning, $data) {

            $locked = DeliveryPartnerEarning::query()
                ->whereKey($earning->id)
                ->lockForUpdate()
                ->firstOrFail();

            if ($locked->payment_status !== 'pending') {
                throw ValidationException::withMessages([
                    'earning' => [
                        'Only pending earnings can be modified.',
                    ],
                ]);
            }

            $basePaise = (int) round(
                (float) $locked->base_amount * 100
            );

            $incentivePaise = (int) round(
                (float) $data['incentive_amount'] * 100
            );

            $locked->incentive_amount = number_format(
                $incentivePaise / 100,
                2,
                '.',
                ''
            );

            $locked->total_amount = number_format(
                ($basePaise + $incentivePaise) / 100,
                2,
                '.',
                ''
            );

            $locked->save();

            return response()->json([
                'success' => true,
                'message' => 'Incentive updated successfully.',
                'data' => $locked->fresh(),
            ]);
        });
    }

    // ==========================================
    // RECORD INDIVIDUAL PAYOUT
    // ==========================================

    public function pay(Request $request, DeliveryPartnerEarning $earning): JsonResponse
    {
        $data = $request->validate($this->payoutRules());
        $payout = app(\App\Services\DeliveryPayoutService::class)->record([$earning->id], $data, $this->admin($request));
        return response()->json(['success'=>true,'message'=>'Earning marked as paid.','data'=>$earning->fresh(),'payout'=>$payout]);
    }

    private function admin(Request $request): \App\Models\Admin
    {
        $admin = $request->user();
        abort_unless($admin instanceof \App\Models\Admin, 403);
        return $admin;
    }

    private function payoutRules(): array
    {
        return ['payment_reference'=>'required|string|max:255','payment_method'=>['nullable',Rule::in(['upi','bank_transfer','cash','other','unspecified'])]];
    }

    public function bulkPay(Request $request): JsonResponse
    {
        $data = $request->validate($this->payoutRules() + ['earning_ids'=>'required|array|min:1|max:500','earning_ids.*'=>'required|integer|distinct|exists:delivery_partner_earnings,id']);
        $payout = app(\App\Services\DeliveryPayoutService::class)->record($data['earning_ids'], $data, $this->admin($request));
        return response()->json(['success'=>true,'message'=>'Selected earnings marked as paid.','data'=>['paid_count'=>$payout->earning_count,'paid_amount'=>$payout->total_amount,'payment_reference'=>$payout->payment_reference],'payout'=>$payout]);
    }
}
