<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
class DeliveryPartnerEarning extends Model {
 protected $fillable = ['delivery_partner_id','delivery_type','delivery_id','base_amount','incentive_amount','total_amount','payment_status','earned_at','paid_at','payment_reference','notes','payout_id'];
 protected $casts = ['base_amount'=>'decimal:2','incentive_amount'=>'decimal:2','total_amount'=>'decimal:2','earned_at'=>'datetime','paid_at'=>'datetime'];
 public function deliveryPartner(): BelongsTo { return $this->belongsTo(DeliveryPartner::class,'delivery_partner_id'); }
 public function payout(): BelongsTo { return $this->belongsTo(DeliveryPartnerPayout::class,'payout_id'); }
}
