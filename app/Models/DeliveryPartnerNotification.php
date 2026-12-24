<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
class DeliveryPartnerNotification extends Model {
 protected $fillable = ['delivery_partner_id','type','title','message','data','read_at'];
 protected $casts = ['data'=>'array','read_at'=>'datetime'];
 public function deliveryPartner(): \Illuminate\Database\Eloquent\Relations\BelongsTo { return $this->belongsTo(DeliveryPartner::class); }
}
