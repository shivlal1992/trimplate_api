<?php
namespace App\Http\Controllers\Api;
use App\Http\Controllers\Controller;
use App\Models\DeliveryPartner;
use App\Models\Order;
use App\Services\DeliveryPartnerNotificationService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
class AdminDeliveryPartnerController extends Controller {
 public function index(Request $request) {
  $filters=$request->validate(['availability'=>['nullable',Rule::in(['all','online','offline','inactive'])]]);
  $query=DeliveryPartner::withCount('orders');
  $availability=$filters['availability']??'all';
  if ($availability==='online') $query->where('is_active',true)->where('is_available',true);
  if ($availability==='offline') $query->where('is_active',true)->where('is_available',false);
  if ($availability==='inactive') $query->where('is_active',false);
  return response()->json(['success'=>true,'data'=>$query->latest()->get(),'summary'=>['total'=>DeliveryPartner::count(),'online'=>DeliveryPartner::where('is_active',true)->where('is_available',true)->count(),'offline'=>DeliveryPartner::where('is_active',true)->where('is_available',false)->count(),'inactive'=>DeliveryPartner::where('is_active',false)->count()]]);
 }
 public function store(Request $request) {
  $data=$request->validate(['name'=>'required|string|max:255','phone'=>['required','regex:/^[6-9][0-9]{9}$/','unique:delivery_partners,phone'],'email'=>'nullable|email|max:255','vehicle_type'=>'nullable|string|max:100','vehicle_number'=>'nullable|string|max:100','is_active'=>'sometimes|boolean']);
  $data['is_available']=false;
  $partner=DeliveryPartner::create($data);
  return response()->json(['success'=>true,'message'=>'Delivery partner created successfully.','data'=>$partner->fresh()],201);
 }
 public function show(DeliveryPartner $deliveryPartner) {return response()->json(['success'=>true,'data'=>$deliveryPartner->load('orders')]);}
 public function update(Request $request, DeliveryPartner $deliveryPartner) {
  $data=$request->validate(['name'=>'sometimes|required|string|max:255','phone'=>['sometimes','required','regex:/^[6-9][0-9]{9}$/',Rule::unique('delivery_partners','phone')->ignore($deliveryPartner->id)],'email'=>'sometimes|nullable|email|max:255','vehicle_type'=>'sometimes|nullable|string|max:100','vehicle_number'=>'sometimes|nullable|string|max:100','is_active'=>'sometimes|boolean']);
  $partner=DB::transaction(function() use($deliveryPartner,$data){
   $partner=DeliveryPartner::whereKey($deliveryPartner->id)->lockForUpdate()->firstOrFail();
   if ($partner->user_id!==null && isset($data['phone']) && $data['phone']!==$partner->phone) throw ValidationException::withMessages(['phone'=>['Linked mobile numbers require a separate account update process.']]);
   if (array_key_exists('is_active',$data) && !(bool)$data['is_active']) $data['is_available']=false;
   $partner->update($data); return $partner->fresh();
  });
  return response()->json(['success'=>true,'message'=>'Delivery partner updated successfully.','data'=>$partner]);
 }
 public function destroy(DeliveryPartner $deliveryPartner) {
  DB::transaction(function() use($deliveryPartner){
   $partner=DeliveryPartner::whereKey($deliveryPartner->id)->lockForUpdate()->firstOrFail();
   if ($partner->orders()->exists() || $partner->subscriptionDeliveries()->exists() || $partner->deliveryPayments()->exists() || $partner->earnings()->exists()) throw ValidationException::withMessages(['delivery_partner'=>['Cannot delete a partner with delivery history. Deactivate the partner instead.']]);
   $partner->delete();
  });
  return response()->json(['success'=>true,'message'=>'Delivery partner deleted successfully.']);
 }
 public function assign(Request $request, Order $order) {
  $data=$request->validate(['delivery_partner_id'=>['required','integer','exists:delivery_partners,id']]);
  $updatedOrder=DB::transaction(function() use($order,$data){
   $partner=DeliveryPartner::whereKey($data['delivery_partner_id'])->lockForUpdate()->first();
   if (!$partner || !$partner->is_active) throw ValidationException::withMessages(['delivery_partner_id'=>['This delivery partner is inactive.']]);
   $lockedOrder=Order::whereKey($order->id)->lockForUpdate()->firstOrFail();
   if (!in_array($lockedOrder->status,['confirmed','preparing','out_for_delivery'],true)) throw ValidationException::withMessages(['status'=>['Delivery partner cannot be assigned at this order status.']]);
   $old=$lockedOrder->delivery_partner_id;
   if ((int)$old!==(int)$partner->id && !$partner->is_available) throw ValidationException::withMessages(['delivery_partner_id'=>['This delivery partner is currently offline. Please select an online partner.']]);
   $lockedOrder->delivery_partner_id=$partner->id; $lockedOrder->save();
   DeliveryPartnerNotificationService::deliveryChanged('order',$lockedOrder->id,$old===null?null:(int)$old,(int)$partner->id,$lockedOrder->status,$lockedOrder->status);
   return $lockedOrder->load(['items','deliveryPartner']);
  },3);
  return response()->json(['success'=>true,'message'=>'Delivery partner assigned successfully.','data'=>$updatedOrder]);
 }
}
