<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
class DeliveryPartner extends Model {
 protected $fillable=['user_id','name','phone','email','vehicle_type','vehicle_number','is_active','is_available'];
 protected $casts=['is_active'=>'boolean','is_available'=>'boolean'];
 public function user(): BelongsTo {return $this->belongsTo(User::class);}
 public function orders(): HasMany {return $this->hasMany(Order::class);}
 public function subscriptionDeliveries(): HasMany {return $this->hasMany(SubscriptionDelivery::class,'delivery_partner_id');}
 public function deliveryPayments(): HasMany {return $this->hasMany(DeliveryPayment::class,'delivery_partner_id');}
 public function earnings(): HasMany {return $this->hasMany(DeliveryPartnerEarning::class,'delivery_partner_id');}
 public function notifications(): HasMany {return $this->hasMany(DeliveryPartnerNotification::class,'delivery_partner_id');}
 public function supportTickets(): HasMany {return $this->hasMany(DeliverySupportTicket::class,'delivery_partner_id');}
}
