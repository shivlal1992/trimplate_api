<?php
namespace App\Services;
use App\Models\DeliveryPartnerNotification;
class DeliveryPartnerNotificationService {
 public static function send(int $partner, string $type, string $title, string $message, array $data = []): DeliveryPartnerNotification {
  return DeliveryPartnerNotification::create(['delivery_partner_id'=>$partner,'type'=>$type,'title'=>$title,'message'=>$message,'data'=>$data]);
 }
 public static function deliveryChanged(string $kind, int $id, ?int $old, ?int $new, string $before, string $after): void {
  $data = ['delivery_type'=>$kind,'delivery_id'=>$id];
  $label = $kind === 'order' ? 'Order' : 'Subscription delivery';
  if (in_array($after,['cancelled','skipped'],true)) {
   if ($before !== $after && $old) self::send($old,'delivery_'.$after,'Delivery '.ucfirst($after),"$label #$id was $after.",$data);
   return;
  }
  if ($old !== $new) {
   if ($old) self::send($old,'assignment_removed','Assignment Removed',"$label #$id is no longer assigned to you.",$data);
   if ($new) self::send($new,$kind.'_assigned',$kind === 'order' ? 'New Order Assigned' : 'New Subscription Delivery',"$label #$id has been assigned to you.",$data);
  }
 }
}
