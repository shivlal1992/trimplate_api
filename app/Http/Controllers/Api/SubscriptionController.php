<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Subscription;
use App\Models\SubscriptionPlan;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Validation\Rule;

class SubscriptionController extends Controller
{
    public function index(Request $request)
    {
        $subscriptions = Subscription::with('plan')
            ->where('user_id', $request->user()->id)
            ->latest()
            ->get();

        return response()->json([
            'success' => true,
            'data' => $subscriptions,
        ]);
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'subscription_plan_id' => [
                'required',
                'integer',
                Rule::exists('subscription_plans', 'id')->where('is_active', true),
            ],
            'menu_type' => ['required', 'string', 'max:80', 'regex:/^[a-z0-9-]+$/'],
            'meal_ids' => ['sometimes', 'array', 'max:20'],
            'meal_ids.*' => ['required', 'integer', 'min:1', 'distinct'],
            'start_date' => ['required', 'date_format:Y-m-d', 'after_or_equal:today'],
            'customer_name' => ['required', 'string', 'max:150'],
            'phone' => ['required', 'regex:/^[6-9][0-9]{9}$/'],
            'delivery_address' => ['required', 'string', 'max:1000'],
            'pincode' => ['required', 'regex:/^[0-9]{6}$/'],
            'expected_total_paise' => ['sometimes', 'integer', 'min:0', 'max:9999999999'],
            'expected_delivery_charge_paise' => ['sometimes', 'integer', 'min:0', 'max:10000000'],
        ]);

        $mealPreferences = \App\Services\SubscriptionMealPreferences::resolve($data['menu_type'], $data['meal_ids'] ?? []);
        $plan = SubscriptionPlan::findOrFail($data['subscription_plan_id']);
        $pricing = \App\Services\DeliveryPricing::quote(
                (string) $plan->price,
                isset($data['expected_total_paise']) ? (int) $data['expected_total_paise'] : null,
                isset($data['expected_delivery_charge_paise']) ? (int) $data['expected_delivery_charge_paise'] : null,
            );
        $startDate = Carbon::parse($data['start_date']);
        $endDate = $startDate->copy()->addDays($plan->duration_days - 1);

       
$subscription = Subscription::create([
    'user_id' => $request->user()->id,
    'subscription_plan_id' => $plan->id,
    'menu_type' => $data['menu_type'],
    'meal_preferences' => $mealPreferences ?: null,
    'start_date' => $startDate->toDateString(),
    'end_date' => $endDate->toDateString(),
    'delivery_charge' => $pricing['delivery_charge'],
    'total_amount' => $pricing['total_amount'],
    'status' => 'pending',
    'payment_status' => 'pending',

    'customer_name' => $data['customer_name'],
    'phone' => $data['phone'],
    'delivery_phone' => $data['phone'],
    'delivery_address' => $data['delivery_address'],
    'delivery_pincode' => $data['pincode'],
]);


        return response()->json([
            'success' => true,
            'message' => 'Subscription created successfully',
            'data' => $subscription->load('plan'),
        ], 201);
    }
}
