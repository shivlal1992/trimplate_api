<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\DeliveryPricing;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class DeliveryPricingController extends Controller
{
    public function show(): JsonResponse
    {
        return response()->json(['success' => true, 'data' => DeliveryPricing::settings()])
            ->header('Cache-Control', 'no-store');
    }

    public function update(Request $request): JsonResponse
    {
        $data = $request->validate([
            'fee_paise' => ['required', 'integer', 'min:0', 'max:10000000'],
            'free_minimum_paise' => ['required', 'integer', 'min:0', 'max:100000000'],
        ]);

        DB::transaction(function () use ($data) {
            abort_unless(DB::table('delivery_pricing_settings')->where('id', 1)->lockForUpdate()->first(),
                503, 'Delivery pricing is temporarily unavailable.');
            DB::table('delivery_pricing_settings')->where('id', 1)->update([
                'fee_paise' => (int) $data['fee_paise'],
                'free_minimum_paise' => (int) $data['free_minimum_paise'],
            ]);
        });

        return $this->show();
    }
}
