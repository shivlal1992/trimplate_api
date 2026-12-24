<?php
namespace App\Http\Controllers\Api;
use App\Http\Controllers\Controller;
use App\Models\Admin;
use App\Models\DeliveryPartner;
use App\Models\DeliveryPartnerPayout;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;
class DeliveryPayoutHistoryController extends Controller {
 private function partner(Request $request): DeliveryPartner {
  $user = $request->user();
  abort_unless($user && $user->currentAccessToken() && $user->tokenCan('delivery-partner'),403);
  $partner = DeliveryPartner::query()->where('user_id',$user->id)->where('phone',$user->phone)->where('is_active',true)->first();
  abort_unless($partner,403);
  return $partner;
 }
 private function listing(Request $request, $query, bool $admin): JsonResponse {
  $rules = ['from_date'=>'nullable|date_format:Y-m-d','to_date'=>'nullable|date_format:Y-m-d|after_or_equal:from_date','per_page'=>'nullable|integer|min:1|max:100'];
  if ($admin) $rules['delivery_partner_id']='nullable|integer|exists:delivery_partners,id';
  $data = $request->validate($rules);
  if (!empty($data['from_date'])) $query->whereDate('paid_at','>=',$data['from_date']);
  if (!empty($data['to_date'])) $query->whereDate('paid_at','<=',$data['to_date']);
  if ($admin && !empty($data['delivery_partner_id'])) $query->where('delivery_partner_id',$data['delivery_partner_id']);
  return response()->json(['success'=>true,'data'=>$query->orderByDesc('paid_at')->orderByDesc('id')->paginate($data['per_page'] ?? 30)->withQueryString()]);
 }
 public function adminIndex(Request $request): JsonResponse {
  abort_unless($request->user() instanceof Admin,403);
  return $this->listing($request,DeliveryPartnerPayout::query()->with(['deliveryPartner:id,name,phone','recordedBy:id,name']),true);
 }
 public function adminShow(Request $request,int $payout): JsonResponse {
  abort_unless($request->user() instanceof Admin,403);
  return response()->json(['success'=>true,'data'=>DeliveryPartnerPayout::with(['deliveryPartner:id,name,phone','recordedBy:id,name','earnings'])->findOrFail($payout)]);
 }
 public function partnerIndex(Request $request): JsonResponse {
  return $this->listing($request,DeliveryPartnerPayout::query()->where('delivery_partner_id',$this->partner($request)->id)->select(['id','payout_number','delivery_partner_id','total_amount','earning_count','payment_method','payment_reference','paid_at']),false);
 }
 public function partnerShow(Request $request,int $payout): JsonResponse {
  $record = DeliveryPartnerPayout::query()->where('delivery_partner_id',$this->partner($request)->id)->with('earnings')->findOrFail($payout);
  return response()->json(['success'=>true,'data'=>$record->makeHidden(['recorded_by'])]);
 }
}
