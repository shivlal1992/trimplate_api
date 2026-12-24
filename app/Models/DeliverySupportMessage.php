<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
class DeliverySupportMessage extends Model {
 protected $fillable=['sender_type','admin_id','message','event_type'];
 public function ticket() { return $this->belongsTo(DeliverySupportTicket::class,'delivery_support_ticket_id'); }
}
