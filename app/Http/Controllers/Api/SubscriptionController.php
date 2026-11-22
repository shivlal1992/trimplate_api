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
                Rule::exists('subscription_plans', 'id')
                    ->where('is_active', true),
            ],
            'menu_type' => [
                'required',
                Rule::in([
                    'diet',
                    'gym',
                    'sugar',
                    'tiffin',
                ]),
            ],
            'start_date' => 'required|date|after_or_equal:today',
        ]);

        $plan = SubscriptionPlan::findOrFail(
            $data['subscription_plan_id']
        );

        $startDate = Carbon::parse($data['start_date']);

        $endDate = $startDate->copy()
            ->addDays($plan->duration_days - 1);

        $subscription = Subscription::create([
            'user_id' => $request->user()->id,
            'subscription_plan_id' => $plan->id,
            'menu_type' => $data['menu_type'],
            'start_date' => $startDate->toDateString(),
            'end_date' => $endDate->toDateString(),
            'total_amount' => $plan->price,
            'status' => 'pending',
            'payment_status' => 'pending',
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Subscription created successfully',
            'data' => $subscription->load('plan'),
        ], 201);
    }
}
