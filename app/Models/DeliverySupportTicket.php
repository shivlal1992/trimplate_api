<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
class DeliverySupportTicket extends Model {
 protected $fillable=['ticket_number','delivery_partner_id','subject','category','priority','status'];
 public function deliveryPartner() { return $this->belongsTo(DeliveryPartner::class); }
 public function messages() { return $this->hasMany(DeliverySupportMessage::class)->orderBy('id'); }
}
