<?php

use App\Http\Controllers\Api\CustomerSavedDeliveryDetailsController;
use Illuminate\Support\Facades\Route;

Route::middleware(['auth:sanctum', 'throttle:60,1'])
    ->get('/saved-delivery-details', [CustomerSavedDeliveryDetailsController::class, 'index']);
