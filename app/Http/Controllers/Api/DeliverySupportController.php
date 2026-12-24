<?php
namespace App\Http\Controllers\Api;
use App\Http\Controllers\Controller;
use App\Models\Admin;
use App\Models\DeliveryPartner;
use App\Models\DeliverySupportTicket;
use App\Services\DeliveryPartnerNotificationService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
class DeliverySupportController extends Controller {
 private const STATUSES=['open','in_progress','resolved','closed'];
 private const CATEGORIES=['delivery','payment','payout','account','technical','other'];
 private const PRIORITIES=['low','medium','high','urgent'];
 private function partner(Request $request): DeliveryPartner {
  $user=$request->user();
  abort_unless($user && !($user instanceof Admin) && $user->currentAccessToken() && $user->tokenCan('delivery-partner'),403);
  $partner=DeliveryPartner::where('user_id',$user->id)->where('phone',$user->phone)->where('is_active',true)->first();
  abort_unless($partner,403); return $partner;
 }
 private function admin(Request $request): Admin {
  $admin=$request->user(); abort_unless($admin instanceof Admin && $admin->tokenCan('admin'),403); return $admin;
 }
 private function query(Request $request,bool $admin) {
  if ($admin) { $this->admin($request); return DeliverySupportTicket::query()->with('deliveryPartner:id,name,phone'); }
  return DeliverySupportTicket::where('delivery_partner_id',$this->partner($request)->id);
 }
 private function listing(Request $request,bool $admin) {
  $data=$request->validate(['status'=>['nullable',Rule::in(self::STATUSES)],'category'=>['nullable',Rule::in(self::CATEGORIES)],'priority'=>['nullable',Rule::in(self::PRIORITIES)],'per_page'=>'nullable|integer|min:1|max:100','search'=>'nullable|string|max:150','delivery_partner_id'=>'nullable|integer']);
  $query=$this->query($request,$admin);
  foreach (['status','category','priority'] as $key) if (!empty($data[$key])) $query->where($key,$data[$key]);
  if ($admin && !empty($data['delivery_partner_id'])) $query->where('delivery_partner_id',$data['delivery_partner_id']);
  if (!empty($data['search'])) { $s=$data['search']; $query->where(fn($q)=>$q->where('ticket_number','like',"%$s%")->orWhere('subject','like',"%$s%")); }
  return response()->json(['success'=>true,'data'=>$query->withCount('messages')->orderByDesc('updated_at')->orderByDesc('id')->paginate($data['per_page']??30)->withQueryString()]);
 }
 public function index(Request $request) {return $this->listing($request,false);}
 public function adminIndex(Request $request) {return $this->listing($request,true);}
 public function store(Request $request) {
  $partner=$this->partner($request);
  $data=$request->validate(['subject'=>'required|string|max:150','category'=>['required',Rule::in(self::CATEGORIES)],'priority'=>['nullable',Rule::in(self::PRIORITIES)],'message'=>'required|string|max:2000']);
  $ticket=DB::transaction(function() use($partner,$data){
   $ticket=DeliverySupportTicket::create(['ticket_number'=>'TS-'.Str::ulid(),'delivery_partner_id'=>$partner->id,'subject'=>$data['subject'],'category'=>$data['category'],'priority'=>$data['priority']??'medium','status'=>'open']);
   $ticket->messages()->create(['sender_type'=>'partner','message'=>$data['message'],'event_type'=>'reply']); return $ticket->load('messages');
  }); return response()->json(['success'=>true,'data'=>$ticket],201);
 }
 public function show(Request $request,int $ticket) {return response()->json(['success'=>true,'data'=>$this->query($request,false)->findOrFail($ticket)->load('messages')]);}
 public function adminShow(Request $request,int $ticket) {return response()->json(['success'=>true,'data'=>$this->query($request,true)->findOrFail($ticket)->load('messages')]);}
 private function replyTo(Request $request,int $id,bool $admin) {
  $data=$request->validate(['message'=>'required|string|max:2000']);
  $actor=$admin?$this->admin($request)->id:null;
  $ticket=DB::transaction(function() use($request,$id,$admin,$actor,$data){
   $ticket=$this->query($request,$admin)->whereKey($id)->lockForUpdate()->firstOrFail();
   if (!in_array($ticket->status,['open','in_progress'],true)) throw ValidationException::withMessages(['status'=>'Only open or in-progress tickets accept replies.']);
   $ticket->messages()->create(['sender_type'=>$admin?'admin':'partner','admin_id'=>$actor,'message'=>$data['message'],'event_type'=>'reply']);
   $ticket->touch();
   if ($admin) DeliveryPartnerNotificationService::send($ticket->delivery_partner_id,'support_reply','Support Ticket Reply',"A reply was added to {$ticket->ticket_number}.",['ticket_id'=>$ticket->id]);
   return $ticket->load('messages');
  },3); return response()->json(['success'=>true,'data'=>$ticket]);
 }
 public function reply(Request $request,int $ticket) {return $this->replyTo($request,$ticket,false);}
 public function adminReply(Request $request,int $ticket) {return $this->replyTo($request,$ticket,true);}
 private function change(Request $request,int $id,bool $admin,string $next) {
  $actor=$admin?$this->admin($request)->id:null;
  $ticket=DB::transaction(function() use($request,$id,$admin,$actor,$next){
   $ticket=$this->query($request,$admin)->whereKey($id)->lockForUpdate()->firstOrFail();
   $old=$ticket->status;
   if ($old===$next) return $ticket->load('messages');
   $allowed=$admin?['open'=>['in_progress','resolved'],'in_progress'=>['resolved'],'resolved'=>['in_progress','closed'],'closed'=>[]]:['resolved'=>['closed']];
   if (!in_array($next,$allowed[$old]??[],true)) throw ValidationException::withMessages(['status'=>'This status change is not allowed.']);
   $ticket->update(['status'=>$next]);
   $ticket->messages()->create(['sender_type'=>$admin?'admin':'partner','admin_id'=>$actor,'event_type'=>'status','message'=>"Status changed from $old to $next."]);
   if ($admin) DeliveryPartnerNotificationService::send($ticket->delivery_partner_id,'support_status','Support Ticket Updated',"{$ticket->ticket_number}: ".str_replace('_',' ',$next),['ticket_id'=>$ticket->id]);
   return $ticket->load('messages');
  },3); return response()->json(['success'=>true,'data'=>$ticket]);
 }
 public function close(Request $request,int $ticket) {return $this->change($request,$ticket,false,'closed');}
 public function adminStatus(Request $request,int $ticket) { $data=$request->validate(['status'=>['required',Rule::in(self::STATUSES)]]); return $this->change($request,$ticket,true,$data['status']); }
}
