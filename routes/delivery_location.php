<?php

use App\Http\Controllers\Api\CustomerDeliveryLocationController;
use Illuminate\Support\Facades\Route;

Route::middleware(['auth:sanctum', 'throttle:10,1'])
    ->post('/delivery-location/reverse', [CustomerDeliveryLocationController::class, 'reverse']);
