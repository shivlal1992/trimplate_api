<?php
namespace App\Http\Controllers\Api;
use App\Http\Controllers\Controller;
use App\Models\Order;
use App\Services\DeliveryPartnerNotificationService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
class AdminOrderController extends Controller {
 private const TRANSITIONS=['pending'=>['confirmed','cancelled'],'confirmed'=>['preparing','cancelled'],'preparing'=>['out_for_delivery','cancelled'],'out_for_delivery'=>[],'delivered'=>[],'cancelled'=>[]];
 public function index(Request $request) {
  $data=$request->validate(['status'=>['nullable',Rule::in(array_keys(self::TRANSITIONS))],'search'=>'nullable|string|max:100','per_page'=>'nullable|integer|min:1|max:100']);
  $query=Order::with(['items','deliveryPartner'])->latest();
  if (!empty($data['status'])) $query->where('status',$data['status']);
  if (!empty($data['search'])) { $search=$data['search']; $query->where(function($q) use($search){$q->where('order_number','like',"%{$search}%")->orWhere('customer_name','like',"%{$search}%")->orWhere('phone','like',"%{$search}%");}); }
  return response()->json(['success'=>true,'data'=>$query->paginate($data['per_page']??20)]);
 }
 public function show(Order $order) {return response()->json(['success'=>true,'data'=>$order->load(['items','deliveryPartner'])]);}
 public function updateStatus(Request $request, Order $order) {
  $data=$request->validate(['status'=>['required',Rule::in(array_keys(self::TRANSITIONS))]]);
  $updatedOrder=DB::transaction(function() use($order,$data){
   $lockedOrder=Order::whereKey($order->id)->lockForUpdate()->firstOrFail();
   $current=$lockedOrder->status; $next=$data['status'];
   if ($current===$next) return $lockedOrder->load(['items','deliveryPartner']);
   if (!in_array($next,self::TRANSITIONS[$current]??[],true)) throw ValidationException::withMessages(['status'=>["Cannot change status from {$current} to {$next}."]]);
   $lockedOrder->status=$next; $lockedOrder->save();
   $partner=$lockedOrder->delivery_partner_id===null?null:(int)$lockedOrder->delivery_partner_id;
   DeliveryPartnerNotificationService::deliveryChanged('order',$lockedOrder->id,$partner,$partner,$current,$next);
   return $lockedOrder->load(['items','deliveryPartner']);
  },3);
  return response()->json(['success'=>true,'message'=>'Order status updated successfully','data'=>$updatedOrder]);
 }
 public function statistics() {
  $stats=Order::query()->selectRaw('COUNT(*) as total_orders');
  foreach(array_keys(self::TRANSITIONS) as $status) $stats->selectRaw("SUM(CASE WHEN status = ? THEN 1 ELSE 0 END) as {$status}_orders",[$status]);
  $stats->selectRaw("COALESCE(SUM(CASE WHEN status = 'delivered' THEN total_amount ELSE 0 END), 0) as total_revenue");
  return response()->json(['success'=>true,'data'=>$stats->first()]);
 }
}
