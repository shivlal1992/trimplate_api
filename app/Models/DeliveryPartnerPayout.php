<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
class DeliveryPartnerPayout extends Model {
 protected $fillable = ['payout_number','delivery_partner_id','recorded_by','total_amount','earning_count','payment_method','payment_reference','paid_at'];
 protected $casts = ['total_amount'=>'decimal:2','paid_at'=>'datetime'];
 public function deliveryPartner(): BelongsTo { return $this->belongsTo(DeliveryPartner::class); }
 public function recordedBy(): BelongsTo { return $this->belongsTo(Admin::class,'recorded_by'); }
 public function earnings(): HasMany { return $this->hasMany(DeliveryPartnerEarning::class,'payout_id'); }
}
