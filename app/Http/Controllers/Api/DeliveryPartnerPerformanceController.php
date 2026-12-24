<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\DeliveryPartner;
use App\Services\DeliveryPerformanceService;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;

class DeliveryPartnerPerformanceController extends Controller
{
    public function index(Request $request, DeliveryPerformanceService $service): JsonResponse
    {
        $user = $request->user();
        $partner = $user && $user->currentAccessToken() && $user->tokenCan('delivery-partner')
            ? DeliveryPartner::query()->where('user_id', $user->id)->where('phone', $user->phone)->where('is_active', true)->first() : null;
        if (!$partner) {
            return response()->json(['success'=>false, 'message'=>'Delivery partner access denied.'], 403);
        }
        [$from, $to] = $service->filters($request);
        return response()->json(['success'=>true, 'data'=>$service->report($from, $to, (int) $partner->id)]);
    }
}
