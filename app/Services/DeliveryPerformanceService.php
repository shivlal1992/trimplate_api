<?php

namespace App\Services;

use App\Models\Order;
use App\Models\SubscriptionDelivery;
use App\Models\DeliveryPartner;
use App\Models\DeliveryPartnerEarning;
use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class DeliveryPerformanceService
{
    public function filters(Request $request, bool $admin = false): array
    {
        $rules = [
            'from_date' => ['required_with:to_date', 'nullable', 'date_format:Y-m-d'],
            'to_date' => ['required_with:from_date', 'nullable', 'date_format:Y-m-d', 'after_or_equal:from_date'],
        ];
        if ($admin) {
            $rules['delivery_partner_id'] = ['nullable', 'integer', 'exists:delivery_partners,id'];
        }
        $data = $request->validate($rules);
        $today = CarbonImmutable::today();
        $from = CarbonImmutable::parse($data['from_date'] ?? $today->startOfMonth()->toDateString())->startOfDay();
        $to = CarbonImmutable::parse($data['to_date'] ?? $today->toDateString())->startOfDay();
        if ($from->diffInDays($to) > 365) {
            throw ValidationException::withMessages(['to_date' => 'Select a maximum of 366 calendar days.']);
        }
        return [$from, $to, isset($data['delivery_partner_id']) ? (int) $data['delivery_partner_id'] : null];
    }

    private function emptyCounts(): array
    {
        return ['total_assigned'=>0, 'completed'=>0, 'pending'=>0, 'cancelled'=>0, 'skipped'=>0, 'other'=>0, 'regular_orders'=>0, 'subscription_deliveries'=>0];
    }

    private function add(array &$counts, string $type, string $status, int $number): void
    {
        $counts['total_assigned'] += $number;
        $counts[$type === 'order' ? 'regular_orders' : 'subscription_deliveries'] += $number;
        $key = match ($status) {
            'delivered' => 'completed',
            'cancelled' => 'cancelled',
            'skipped' => 'skipped',
            'pending', 'confirmed', 'assigned', 'preparing', 'out_for_delivery' => 'pending',
            default => 'other',
        };
        $counts[$key] += $number;
    }

    private function finish(array $counts): array
    {
        $counts['completion_rate'] = $counts['total_assigned'] > 0
            ? round(100 * $counts['completed'] / $counts['total_assigned'], 2) : 0;
        return $counts;
    }

    public function report(CarbonImmutable $from, CarbonImmutable $to, ?int $partnerId, bool $includePartners = false): array
    {
        $end = $to->addDay();
        $orders = Order::query()->whereNotNull('delivery_partner_id')
            ->where('created_at', '>=', $from)->where('created_at', '<', $end)
            ->selectRaw("delivery_partner_id, DATE(created_at) as report_date, status, 'order' as delivery_type, COUNT(*) as quantity")
            ->groupBy('delivery_partner_id', DB::raw('DATE(created_at)'), 'status');
        $subscriptions = SubscriptionDelivery::query()->whereNotNull('delivery_partner_id')
            ->where('delivery_date', '>=', $from->toDateString())->where('delivery_date', '<', $end->toDateString())
            ->selectRaw("delivery_partner_id, DATE(delivery_date) as report_date, status, 'subscription' as delivery_type, COUNT(*) as quantity")
            ->groupBy('delivery_partner_id', DB::raw('DATE(delivery_date)'), 'status');
        $earnings = DeliveryPartnerEarning::query()->where('earned_at', '>=', $from)->where('earned_at', '<', $end);
        if ($partnerId !== null) {
            $orders->where('delivery_partner_id', $partnerId);
            $subscriptions->where('delivery_partner_id', $partnerId);
            $earnings->where('delivery_partner_id', $partnerId);
        }
        $summary = $this->emptyCounts();
        $daily = [];
        $partners = [];
        $types = ['order'=>$this->emptyCounts(), 'subscription'=>$this->emptyCounts()];
        for ($day = $from; $day->lte($to); $day = $day->addDay()) {
            $daily[$day->toDateString()] = $this->emptyCounts();
        }
        foreach ($orders->toBase()->unionAll($subscriptions->toBase())->get() as $row) {
            $id = (int) $row->delivery_partner_id;
            $type = $row->delivery_type;
            $date = $row->report_date;
            $n = (int) $row->quantity;
            $partners[$id] ??= $this->emptyCounts();
            $this->add($summary, $type, $row->status, $n);
            $this->add($daily[$date], $type, $row->status, $n);
            $this->add($partners[$id], $type, $row->status, $n);
            $this->add($types[$type], $type, $row->status, $n);
        }
        $moneyRows = $earnings->selectRaw('delivery_partner_id, DATE(earned_at) as report_date, SUM(total_amount) as amount, SUM(incentive_amount) as incentives, SUM(CASE WHEN payment_status = ? THEN total_amount ELSE 0 END) as paid, SUM(CASE WHEN payment_status = ? THEN total_amount ELSE 0 END) as pending_amount', ['paid','pending'])
            ->groupBy('delivery_partner_id', DB::raw('DATE(earned_at)'))->get();
        $totals = ['total_earnings'=>0, 'paid_earnings'=>0, 'pending_earnings'=>0, 'total_incentives'=>0];
        $dailyMoney = []; $partnerMoney = [];
        foreach ($moneyRows as $row) {
            $id = (int) $row->delivery_partner_id;
            $date = $row->report_date;
            $partners[$id] ??= $this->emptyCounts();
            $dailyMoney[$date] ??= array_fill_keys(array_keys($totals), 0);
            $partnerMoney[$id] ??= array_fill_keys(array_keys($totals), 0);
            foreach (['total_earnings'=>'amount','paid_earnings'=>'paid','pending_earnings'=>'pending_amount', 'total_incentives'=>'incentives'] as $key=>$column) {
                $paise = (int) round((float) $row->$column * 100);
                $totals[$key] += $paise;
                $dailyMoney[$date][$key] += $paise;
                $partnerMoney[$id][$key] += $paise;
            }
        }
        $format = fn(array $values) => array_map(fn($v) => number_format($v / 100, 2, '.', ''), $values);
        $zero = array_fill_keys(array_keys($totals), 0);
        $series = [];
        foreach ($daily as $date=>$counts) {
            $series[] = ['date'=>$date] + $this->finish($counts) + $format($dailyMoney[$date] ?? $zero);
        }
        $result = ['from_date'=>$from->toDateString(), 'to_date'=>$to->toDateString(), 'summary'=>$this->finish($summary) + $format($totals), 'by_type'=>array_map(fn($v)=>$this->finish($v), $types), 'daily'=>$series];
        if ($includePartners) {
            $query = DeliveryPartner::query()->select('id','name','phone','is_active');
            if ($partnerId !== null) $query->whereKey($partnerId);
            $result['partners'] = $query->orderBy('name')->get()->map(fn($p)=>[
                'delivery_partner_id'=>$p->id, 'name'=>$p->name, 'phone'=>$p->phone, 'is_active'=>(bool)$p->is_active,
            ] + $this->finish($partners[$p->id] ?? $this->emptyCounts()) + $format($partnerMoney[$p->id] ?? $zero))->values();
        }
        return $result;
    }
}
