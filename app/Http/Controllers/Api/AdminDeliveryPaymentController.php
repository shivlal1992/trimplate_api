<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Admin;
use App\Models\DeliveryPartner;
use App\Models\DeliveryPayment;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class AdminDeliveryPaymentController extends Controller
{
    private function authorizeAdmin(Request $request): void
    {
        $admin = $request->user();

        abort_unless(
            $admin instanceof Admin
            && $admin->currentAccessToken()
            && $admin->tokenCan('admin'),
            403,
            'Admin access required.'
        );
    }

    private function baseQuery(): Builder
    {
        return DeliveryPayment::query()
            ->where('payment_method', 'cod')
            ->where('payment_status', 'collected');
    }

    private function filters(Request $request): array
    {
        return $request->validate([
            'delivery_partner_id' => [
                'nullable',
                'integer',
                'exists:delivery_partners,id',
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

            'settlement_status' => [
                'nullable',
                Rule::in(['all', 'pending', 'settled']),
            ],

            'search' => [
                'nullable',
                'string',
                'max:100',
            ],

            'per_page' => [
                'nullable',
                'integer',
                'min:1',
                'max:100',
            ],
        ]);
    }

    private function applyFilters(
        Builder $query,
        array $filters
    ): Builder {
        if (!empty($filters['delivery_partner_id'])) {
            $query->where(
                'delivery_partner_id',
                $filters['delivery_partner_id']
            );
        }

        if (!empty($filters['from_date'])) {
            $query->whereDate(
                'collected_at',
                '>=',
                $filters['from_date']
            );
        }

        if (!empty($filters['to_date'])) {
            $query->whereDate(
                'collected_at',
                '<=',
                $filters['to_date']
            );
        }

        if (!empty($filters['search'])) {
            $search = $filters['search'];

            $query->where(function ($q) use ($search) {
                $q->whereHas('order', function ($order) use ($search) {
                    $order->where(
                        'order_number',
                        'like',
                        "%{$search}%"
                    )->orWhere(
                        'customer_name',
                        'like',
                        "%{$search}%"
                    );
                })->orWhereHas(
                    'deliveryPartner',
                    function ($partner) use ($search) {
                        $partner->where(
                            'name',
                            'like',
                            "%{$search}%"
                        )->orWhere(
                            'phone',
                            'like',
                            "%{$search}%"
                        );
                    }
                );
            });
        }

        return $query;
    }

    private function relations(): array
    {
        return [
            'order:id,order_number,customer_name,total_amount',
            'deliveryPartner:id,name,phone',
        ];
    }

    // =====================================
    // COLLECTION HISTORY
    // =====================================

    public function index(Request $request): JsonResponse
    {
        $this->authorizeAdmin($request);

        $filters = $this->filters($request);

        $query = $this->applyFilters(
            $this->baseQuery(),
            $filters
        )->with($this->relations());

        $status = $filters['settlement_status'] ?? 'all';

        if ($status !== 'all') {
            $query->where('settlement_status', $status);
        }

        $payments = $query
            ->orderByDesc('collected_at')
            ->orderByDesc('id')
            ->paginate($filters['per_page'] ?? 20)
            ->withQueryString();

        return response()->json([
            'success' => true,
            'data' => $payments,
        ]);
    }

    // =====================================
    // COLLECTION SUMMARY
    // =====================================

    public function summary(Request $request): JsonResponse
    {
        $this->authorizeAdmin($request);

        $filters = $this->filters($request);

        $base = $this->applyFilters(
            $this->baseQuery(),
            $filters
        );

        $stats = (clone $base)
            ->selectRaw('COUNT(*) as total_collections')
            ->selectRaw('COALESCE(SUM(amount), 0) as total_collected')
            ->selectRaw("
                COALESCE(SUM(
                    CASE WHEN settlement_status = 'pending'
                    THEN amount ELSE 0 END
                ), 0) as pending_settlement
            ")
            ->selectRaw("
                COALESCE(SUM(
                    CASE WHEN settlement_status = 'settled'
                    THEN amount ELSE 0 END
                ), 0) as settled_amount
            ")
            ->selectRaw("
                COUNT(
                    CASE WHEN settlement_status = 'pending'
                    THEN 1 END
                ) as pending_collections
            ")
            ->selectRaw("
                COUNT(
                    CASE WHEN settlement_status = 'settled'
                    THEN 1 END
                ) as settled_collections
            ")
            ->first();

        $today = (clone $base)
            ->whereDate('collected_at', now()->toDateString())
            ->sum('amount');

        return response()->json([
            'success' => true,
            'data' => [
                'today_collected' => (string) $today,
                'total_collected' => (string) $stats->total_collected,
                'pending_settlement' => (string) $stats->pending_settlement,
                'settled_amount' => (string) $stats->settled_amount,
                'total_collections' => (int) $stats->total_collections,
                'pending_collections' => (int) $stats->pending_collections,
                'settled_collections' => (int) $stats->settled_collections,
            ],
        ]);
    }

    // =====================================
    // DELIVERY PARTNER-WISE SUMMARY
    // =====================================

    public function partners(Request $request): JsonResponse
    {
        $this->authorizeAdmin($request);

        $partners = DeliveryPartner::query()
            ->select(['id', 'name', 'phone', 'is_active'])
            ->withSum([
                'deliveryPayments as total_collected' => fn ($q) =>
                    $q->where('payment_method', 'cod')
                      ->where('payment_status', 'collected'),
            ], 'amount')
            ->withSum([
                'deliveryPayments as pending_settlement' => fn ($q) =>
                    $q->where('payment_method', 'cod')
                      ->where('payment_status', 'collected')
                      ->where('settlement_status', 'pending'),
            ], 'amount')
            ->withSum([
                'deliveryPayments as settled_amount' => fn ($q) =>
                    $q->where('payment_method', 'cod')
                      ->where('payment_status', 'collected')
                      ->where('settlement_status', 'settled'),
            ], 'amount')
            ->orderBy('name')
            ->get();

        return response()->json([
            'success' => true,
            'data' => $partners,
        ]);
    }

    // =====================================
    // INDIVIDUAL PAYMENT DETAILS
    // =====================================

    public function show(
        Request $request,
        DeliveryPayment $payment
    ): JsonResponse {
        $this->authorizeAdmin($request);

        $payment = $this->baseQuery()
            ->whereKey($payment->id)
            ->with($this->relations())
            ->firstOrFail();

        return response()->json([
            'success' => true,
            'data' => $payment,
        ]);
    }

    // =====================================
    // INDIVIDUAL SETTLEMENT
    // =====================================

    public function settle(
        Request $request,
        DeliveryPayment $payment
    ): JsonResponse {
        $this->authorizeAdmin($request);

        $data = $request->validate([
            'cash_received' => ['required', 'accepted'],
            'settlement_notes' => [
                'nullable',
                'string',
                'max:1000',
            ],
        ]);

        $adminId = $request->user()->id;

        return DB::transaction(function () use (
            $payment,
            $data,
            $adminId
        ) {
            $locked = $this->baseQuery()
                ->whereKey($payment->id)
                ->lockForUpdate()
                ->firstOrFail();

            if ($locked->settlement_status !== 'pending') {
                return response()->json([
                    'success' => false,
                    'message' => 'Payment is already settled or cannot be settled.',
                ], 409);
            }

            $locked->update([
                'settlement_status' => 'settled',
                'settled_at' => now(),
                'settled_by' => $adminId,
                'settlement_notes' =>
                    $data['settlement_notes'] ?? null,
            ]);

            return response()->json([
                'success' => true,
                'message' => 'Cash settlement completed successfully.',
                'data' => $locked->load($this->relations()),
            ]);
        });
    }

    // =====================================
    // BULK SETTLEMENT
    // =====================================

    public function bulkSettle(
        Request $request
    ): JsonResponse {
        $this->authorizeAdmin($request);

        $data = $request->validate([
            'delivery_partner_id' => [
                'required',
                'integer',
                'exists:delivery_partners,id',
            ],

            'payment_ids' => [
                'required',
                'array',
                'min:1',
                'max:100',
            ],

            'payment_ids.*' => [
                'required',
                'integer',
                'distinct',
                'exists:delivery_payments,id',
            ],

            'cash_received' => [
                'required',
                'accepted',
            ],

            'settlement_notes' => [
                'nullable',
                'string',
                'max:1000',
            ],
        ]);

        $adminId = $request->user()->id;

        return DB::transaction(function () use (
            $data,
            $adminId
        ) {
            $payments = $this->baseQuery()
                ->where('delivery_partner_id', $data['delivery_partner_id'])
                ->whereIn('id', $data['payment_ids'])
                ->orderBy('id')
                ->lockForUpdate()
                ->get();

            if ($payments->count() !== count($data['payment_ids'])) {
                throw ValidationException::withMessages([
                    'payment_ids' => [
                        'One or more payments are invalid or belong to another delivery partner.',
                    ],
                ]);
            }

            foreach ($payments as $payment) {
                if ($payment->settlement_status !== 'pending') {
                    throw ValidationException::withMessages([
                        'payment_ids' => [
                            'One or more payments are already settled or cannot be settled.',
                        ],
                    ]);
                }
            }

            $settledAt = now();

            $totalAmount = $this->baseQuery()
                ->whereIn('id', $payments->modelKeys())
                ->sum('amount');

            foreach ($payments as $payment) {
                $payment->update([
                    'settlement_status' => 'settled',
                    'settled_at' => $settledAt,
                    'settled_by' => $adminId,
                    'settlement_notes' =>
                        $data['settlement_notes'] ?? null,
                ]);
            }

            return response()->json([
                'success' => true,
                'message' => 'Bulk cash settlement completed successfully.',
                'data' => [
                    'settled_count' => $payments->count(),
                    'settled_amount' => (string) $totalAmount,
                    'settled_at' => $settledAt,
                    'payment_ids' => $payments->modelKeys(),
                ],
            ]);
        });
    }
}
