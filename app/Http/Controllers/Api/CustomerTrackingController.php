<?php
namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Order;
use App\Models\Subscription;
use App\Models\SubscriptionDelivery;
use App\Models\User;
use App\Services\CustomerDeliveryTrackingService;
use Illuminate\Http\Request;
use Laravel\Sanctum\PersonalAccessToken;

class CustomerTrackingController extends Controller
{
    private function customer(Request $request): User
    {
        $user = $request->user();
        abort_unless($user instanceof User && $user->currentAccessToken() instanceof PersonalAccessToken && $user->currentAccessToken()->name === 'flutter-user' && !in_array('delivery-partner',$user->currentAccessToken()->abilities ?? [],true),403);
        return $user;
    }

    private function result(array $data)
    {
        return response()->json(['success'=>true,'data'=>$data])->header('Cache-Control','private, no-store');
    }

    public function order(Request $request, Order $order)
    {
        $user = $this->customer($request);
        abort_unless((int)$order->user_id === (int)$user->id,404);
        $steps=['pending'=>0,'confirmed'=>1,'preparing'=>2,'out_for_delivery'=>3,'delivered'=>4];
        return $this->result(array_merge([
            'order_id'=>$order->id,'order_number'=>$order->order_number,'status'=>$order->status,
            'current_step'=>$steps[$order->status]??-1,'payment_status'=>$order->payment_status,
            'created_at'=>$order->created_at,'updated_at'=>$order->updated_at,
        ],CustomerDeliveryTrackingService::location($order->delivery_partner_id,$order->status,'order',$order->id)));
    }

    public function deliveries(Request $request, Subscription $subscription)
    {
        $user=$this->customer($request);
        abort_unless((int)$subscription->user_id === (int)$user->id,404);
        return $this->result(SubscriptionDelivery::where('subscription_id',$subscription->id)->orderBy('delivery_date','desc')->get(['id','subscription_id','delivery_date','status'])->toArray());
    }

    public function subscription(Request $request, SubscriptionDelivery $delivery)
    {
        $user=$this->customer($request);
        $subscription=$delivery->subscription;
        abort_unless($subscription && (int)$subscription->user_id === (int)$user->id,404);
        $tracking=CustomerDeliveryTrackingService::location($delivery->delivery_partner_id,$subscription->status === 'active' ? $delivery->status : 'unavailable','subscription',$delivery->id);
        return $this->result(array_merge(['delivery_id'=>$delivery->id,'subscription_id'=>$subscription->id,'delivery_date'=>$delivery->delivery_date,'status'=>$delivery->status],$tracking));
    }
}
