<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
class DeliveryPartnerLocation extends Model {
 protected $fillable=['delivery_partner_id','token_id','session_id','latitude','longitude','accuracy','speed','heading','received_at','share_with_customer','customer_delivery_type','customer_delivery_id'];
 protected $casts=['latitude'=>'float','longitude'=>'float','accuracy'=>'float','speed'=>'float','heading'=>'float','received_at'=>'datetime','share_with_customer'=>'boolean','customer_delivery_id'=>'integer'];
 protected $hidden=['token_id','session_id'];
}
