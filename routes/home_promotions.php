<?php

use App\Http\Controllers\Api\HomePromotionController;
use App\Http\Middleware\EnsureAdmin;
use Illuminate\Support\Facades\Route;

Route::get('/home-promotions', [HomePromotionController::class, 'index']);
Route::prefix('admin')->middleware(['auth:sanctum', EnsureAdmin::class])->group(function () {
    Route::get('/home-promotions', [HomePromotionController::class, 'adminShow']);
    Route::put('/home-promotions', [HomePromotionController::class, 'update']);
});
