<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\DeliveryPerformanceService;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;

class AdminDeliveryPartnerPerformanceController extends Controller
{
    public function index(Request $request, DeliveryPerformanceService $service): JsonResponse
    {
        [$from, $to, $partnerId] = $service->filters($request, true);
        return response()->json(['success'=>true, 'data'=>$service->report($from, $to, $partnerId, true)]);
    }
}
