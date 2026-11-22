<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\SubscriptionPlan;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class SubscriptionPlanController extends Controller
{
    // Public: active plans for Flutter app
    public function index()
    {
        $plans = SubscriptionPlan::where('is_active', true)
            ->orderBy('duration_days')
            ->get();

        return response()->json([
            'success' => true,
            'data' => $plans,
        ]);
    }

    // Admin: all plans
    public function adminIndex()
    {
        return response()->json([
            'success' => true,
            'data' => SubscriptionPlan::orderBy('duration_days')->get(),
        ]);
    }

    // Admin: create plan
    public function store(Request $request)
    {
        $data = $request->validate([
            'name' => 'required|string|max:255',
            'duration_days' => 'required|integer|min:1',
            'price' => 'required|numeric|min:0',
            'is_active' => 'sometimes|boolean',
        ]);

        $data['is_active'] = $data['is_active'] ?? true;

        $plan = SubscriptionPlan::create($data);

        return response()->json([
            'success' => true,
            'message' => 'Subscription plan created successfully',
            'data' => $plan,
        ], 201);
    }

    // Admin: update plan
    public function update(
        Request $request,
        SubscriptionPlan $subscriptionPlan
    ) {
        $data = $request->validate([
            'name' => 'sometimes|required|string|max:255',
            'duration_days' => 'sometimes|required|integer|min:1',
            'price' => 'sometimes|required|numeric|min:0',
            'is_active' => 'sometimes|boolean',
        ]);

        $subscriptionPlan->update($data);

        return response()->json([
            'success' => true,
            'message' => 'Subscription plan updated successfully',
            'data' => $subscriptionPlan->fresh(),
        ]);
    }

    // Admin: activate or deactivate
    public function updateStatus(
        Request $request,
        SubscriptionPlan $subscriptionPlan
    ) {
        $data = $request->validate([
            'is_active' => 'required|boolean',
        ]);

        $subscriptionPlan->update($data);

        return response()->json([
            'success' => true,
            'message' => 'Plan status updated successfully',
            'data' => $subscriptionPlan->fresh(),
        ]);
    }

    // Admin: delete plan
    public function destroy(SubscriptionPlan $subscriptionPlan)
    {
        if ($subscriptionPlan->subscriptions()->exists()) {
            return response()->json([
                'success' => false,
                'message' => 'This plan has subscriptions. Deactivate it instead.',
            ], 409);
        }

        $subscriptionPlan->delete();

        return response()->json([
            'success' => true,
            'message' => 'Subscription plan deleted successfully',
        ]);
    }
}
