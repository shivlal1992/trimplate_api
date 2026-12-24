<?php
namespace App\Http\Controllers\Api;
use App\Http\Controllers\Controller;
use App\Models\DeliveryPartner;
use App\Models\DeliveryPartnerNotification;
use App\Services\DeliveryPartnerNotificationService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
class DeliveryPartnerNotificationController extends Controller {
 private function query(Request $request) {
  $user = $request->user();
  abort_unless($user && $user->currentAccessToken() && $user->tokenCan('delivery-partner'),403);
  $partner = DeliveryPartner::where('user_id',$user->id)->where('phone',$user->phone)->where('is_active',true)->first();
  abort_unless($partner,403);
  return DeliveryPartnerNotification::where('delivery_partner_id',$partner->id);
 }
 public function index(Request $request) {
  $data=$request->validate(['per_page'=>'nullable|integer|min:1|max:100','unread_only'=>'nullable|boolean']);
  $query=$this->query($request);
  $count=(clone $query)->whereNull('read_at')->count();
  if ($request->boolean('unread_only')) $query->whereNull('read_at');
  return response()->json(['success'=>true,'unread_count'=>$count,'data'=>$query->orderByDesc('id')->paginate($data['per_page']??30)->withQueryString()]);
 }
 public function unreadCount(Request $request) {
  return response()->json(['success'=>true,'data'=>['unread_count'=>$this->query($request)->whereNull('read_at')->count()]]);
 }
 public function markRead(Request $request,int $notification) {
  $query=$this->query($request)->whereKey($notification);
  $query->firstOrFail();
  (clone $query)->whereNull('read_at')->update(['read_at'=>now()]);
  return response()->json(['success'=>true,'data'=>$query->firstOrFail()]);
 }
 public function markAllRead(Request $request) {
  $count=$this->query($request)->whereNull('read_at')->update(['read_at'=>now()]);
  return response()->json(['success'=>true,'data'=>['updated_count'=>$count]]);
 }
 public function adminIndex(Request $request) {
  $data=$request->validate(['delivery_partner_id'=>'nullable|integer|exists:delivery_partners,id','per_page'=>'nullable|integer|min:1|max:100']);
  $query=DeliveryPartnerNotification::with('deliveryPartner:id,name,phone');
  if (!empty($data['delivery_partner_id'])) $query->where('delivery_partner_id',$data['delivery_partner_id']);
  return response()->json(['success'=>true,'data'=>$query->orderByDesc('id')->paginate($data['per_page']??30)->withQueryString()]);
 }
 public function adminStore(Request $request) {
  $data=$request->validate(['delivery_partner_id'=>'required|integer|exists:delivery_partners,id','title'=>'required|string|max:150','message'=>'required|string|max:2000']);
  $record=DB::transaction(function() use ($data,$request) {
   $partner=DeliveryPartner::whereKey($data['delivery_partner_id'])->where('is_active',true)->lockForUpdate()->firstOrFail();
   return DeliveryPartnerNotificationService::send($partner->id,'announcement',$data['title'],$data['message'],['admin_id'=>$request->user()->id]);
  });
  return response()->json(['success'=>true,'data'=>$record],201);
 }
}
