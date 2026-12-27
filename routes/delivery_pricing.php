<?php

use App\Http\Controllers\Api\DeliveryPricingController;
use App\Http\Middleware\EnsureAdmin;
use Illuminate\Support\Facades\Route;

Route::get('/delivery-settings', [DeliveryPricingController::class, 'show'])
    ->middleware('throttle:120,1');

Route::prefix('admin')->middleware(['auth:sanctum', EnsureAdmin::class])->group(function () {
    Route::get('/delivery-settings', [DeliveryPricingController::class, 'show']);
    Route::put('/delivery-settings', [DeliveryPricingController::class, 'update']);
});
