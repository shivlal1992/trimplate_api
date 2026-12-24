<?php
namespace App\Services;
use App\Models\Admin;
use App\Models\DeliveryPartnerEarning;
use App\Models\DeliveryPartnerPayout;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
class DeliveryPayoutService {
 public function record(array $ids, array $data, Admin $admin): DeliveryPartnerPayout {
  return DB::transaction(function () use ($ids,$data,$admin) {
   $rows = DeliveryPartnerEarning::query()->whereIn('id',$ids)->orderBy('id')->lockForUpdate()->get();
   if ($rows->count() !== count($ids) || $rows->pluck('delivery_partner_id')->unique()->count() !== 1) {
    throw ValidationException::withMessages(['earning_ids'=>'Select existing earnings for one partner.']);
   }
   $paise = 0;
   foreach ($rows as $row) {
    if ($row->payment_status !== 'pending' || $row->payout_id !== null) {
     throw ValidationException::withMessages(['earning_ids'=>'All earnings must be pending and not already linked to a payout.']);
    }
    $paise += (int) round((float)$row->total_amount * 100);
   }
   $payout = DeliveryPartnerPayout::create([
    'payout_number'=>'TP-'.Str::ulid(), 'delivery_partner_id'=>$rows->first()->delivery_partner_id,
    'recorded_by'=>$admin->id, 'total_amount'=>number_format($paise/100,2,'.',''), 'earning_count'=>$rows->count(),
    'payment_method'=>$data['payment_method'] ?? 'unspecified', 'payment_reference'=>$data['payment_reference'], 'paid_at'=>now(),
   ]);
   foreach ($rows as $row) {
    $row->update(['payout_id'=>$payout->id,'payment_status'=>'paid','paid_at'=>$payout->paid_at,'payment_reference'=>$payout->payment_reference]);
   }
   DeliveryPartnerNotificationService::send((int) $payout->delivery_partner_id, 'payout_recorded', 'Payout Recorded', 'Your payout of INR '.$payout->total_amount.' has been recorded.', ['payout_id'=>$payout->id,'payout_number'=>$payout->payout_number]);
   return $payout;
  }, 3);
 }
}
