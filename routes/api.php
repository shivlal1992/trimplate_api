<?php

use Illuminate\Support\Facades\Route;
use App\Http\Controllers\Api\DeliveryPartnerLocationController;
use App\Http\Controllers\Api\DeliverySupportController;
use App\Http\Controllers\Api\DeliveryPartnerNotificationController;
use App\Http\Controllers\Api\DeliveryPayoutHistoryController;

use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\FoodItemController;
use App\Http\Controllers\Api\OrderController;
use App\Http\Controllers\Api\CustomerTrackingController;
use App\Http\Controllers\Api\SubscriptionPlanController;
use App\Http\Controllers\Api\SubscriptionController;

use App\Http\Controllers\Api\AdminAuthController;
use App\Http\Controllers\Api\AdminOrderController;
use App\Http\Controllers\Api\AdminCustomerController;
use App\Http\Controllers\Api\AdminFoodItemController;
use App\Http\Controllers\Api\AdminFoodCategoryController;
use App\Http\Controllers\Api\AdminDeliveryPartnerController;
use App\Http\Controllers\Api\AdminSubscriptionController;
use App\Http\Controllers\Api\AdminSubscriptionDeliveryController;

use App\Http\Controllers\Api\SpecialMenuController;
use App\Http\Controllers\Api\AdminSpecialMenuController;
use App\Http\Controllers\Api\AdminSpecialMenuMealController;

use App\Http\Controllers\Api\DeliveryPartnerAuthController;
use App\Http\Controllers\Api\DeliveryPartnerSubscriptionController;
use App\Http\Controllers\Api\DeliveryPartnerOrderController;
use App\Http\Controllers\Api\DeliveryPartnerPaymentController;
use App\Http\Controllers\Api\DeliveryPartnerProfileController;
use App\Http\Controllers\Api\AdminDeliveryPaymentController;
use App\Http\Controllers\Api\DeliveryPartnerEarningController;
use App\Http\Controllers\Api\AdminDeliveryPartnerEarningController;
use App\Http\Controllers\Api\DeliveryPartnerPerformanceController;
use App\Http\Controllers\Api\AdminDeliveryPartnerPerformanceController;
use App\Http\Middleware\EnsureAdmin;


// =====================================
// TEST
// =====================================

Route::get('/test', function () {
    return response()->json([
        'success' => true,
        'message' => 'TrimPlate API is working',
    ]);
});


// =====================================
// USER AUTHENTICATION
// =====================================

Route::prefix('auth')->group(function () {

    // Send OTP
    Route::post('/send-otp', [
        AuthController::class,
        'sendOtp',
    ]);

    // Verify OTP
    Route::post('/verify-otp', [
        AuthController::class,
        'verifyOtp',
    ]);

    // Authenticated user routes
    Route::middleware('auth:sanctum')->group(function () {

        // Get user profile
        Route::get('/profile', [
            AuthController::class,
            'profile',
        ]);

        // Update user profile
        Route::put('/profile', [
            AuthController::class,
            'updateProfile',
        ]);

        // Logout
        Route::post('/logout', [
            AuthController::class,
            'logout',
        ]);

    });
});


// =====================================
// PUBLIC FOOD ITEMS
// =====================================

Route::get('/food-items', [
    FoodItemController::class,
    'index',
]);

Route::get('/food-items/{foodItem}', [
    FoodItemController::class,
    'show',
]);


// =====================================
// SUBSCRIPTION PLANS
// =====================================

Route::get('/subscription-plans', [
    SubscriptionPlanController::class,
    'index',
]);


// =====================================
// PUBLIC SPECIAL MENUS
// =====================================

Route::get('/special-menus', [
    SpecialMenuController::class,
    'index',
]);

Route::get('/special-menus/{slug}', [
    SpecialMenuController::class,
    'show',
]);


// =====================================
// AUTHENTICATED USER ROUTES
// =====================================

Route::middleware('auth:sanctum')->group(function () {

    // =================================
    // ORDERS
    // =================================

    Route::get('/orders', [
        OrderController::class,
        'index',
    ]);

    Route::post('/orders', [
        OrderController::class,
        'store',
    ]);

    Route::get('/orders/{order}', [
        OrderController::class,
        'show',
    ]);

    Route::get('/orders/{order}/track', [
        CustomerTrackingController::class,
        'order',
    ]);


    // =================================
    // SUBSCRIPTIONS
    // =================================

    Route::get('/subscriptions', [
        SubscriptionController::class,
        'index',
    ]);

    Route::post('/subscriptions', [
        SubscriptionController::class,
        'store',
    ]);


    Route::get('/subscriptions/{subscription}/deliveries', [CustomerTrackingController::class, 'deliveries'])->whereNumber('subscription');
    Route::get('/subscription-deliveries/{delivery}/track', [CustomerTrackingController::class, 'subscription'])->whereNumber('delivery');

    // =================================
    // USER PROFILE
    // =================================

    Route::get('/profile', [
        AuthController::class,
        'profile',
    ]);

    Route::put('/profile', [
        AuthController::class,
        'updateProfile',
    ]);

    Route::post('/logout', [
        AuthController::class,
        'logout',
    ]);

});


// =====================================
// DELIVERY PARTNER APP
// =====================================

Route::prefix('delivery-partner')->group(function () {

    // =================================
    // DELIVERY PARTNER AUTHENTICATION
    // =================================

    Route::post('/send-otp', [
        DeliveryPartnerAuthController::class,
        'sendOtp',
    ]);

    Route::post('/verify-otp', [
        DeliveryPartnerAuthController::class,
        'verifyOtp',
    ]);


    // =================================
    // AUTHENTICATED DELIVERY PARTNER
    // =================================

    Route::middleware([
        'auth:sanctum',
        'ability:delivery-partner',
    ])->group(function () {

        Route::get('/location/status', [DeliveryPartnerLocationController::class, 'status']);
        Route::post('/location/start', [DeliveryPartnerLocationController::class, 'start'])->middleware('throttle:10,1');
        Route::post('/location/update', [DeliveryPartnerLocationController::class, 'update'])->middleware('throttle:30,1');
        Route::post('/location/stop', [DeliveryPartnerLocationController::class, 'stop']);

        Route::get('/support-tickets', [DeliverySupportController::class, 'index']);
        Route::post('/support-tickets', [DeliverySupportController::class, 'store']);
        Route::get('/support-tickets/{ticket}', [DeliverySupportController::class, 'show'])->whereNumber('ticket');
        Route::post('/support-tickets/{ticket}/reply', [DeliverySupportController::class, 'reply'])->whereNumber('ticket');
        Route::patch('/support-tickets/{ticket}/close', [DeliverySupportController::class, 'close'])->whereNumber('ticket');

        Route::get('/notifications', [DeliveryPartnerNotificationController::class, 'index']);
        Route::get('/notifications/unread-count', [DeliveryPartnerNotificationController::class, 'unreadCount']);
        Route::patch('/notifications/read-all', [DeliveryPartnerNotificationController::class, 'markAllRead']);
        Route::patch('/notifications/{notification}/read', [DeliveryPartnerNotificationController::class, 'markRead'])->whereNumber('notification');
        Route::get('/payouts', [DeliveryPayoutHistoryController::class, 'partnerIndex']);
        Route::get('/payouts/{payout}', [DeliveryPayoutHistoryController::class, 'partnerShow'])->whereNumber('payout');
        Route::get('/performance', [DeliveryPartnerPerformanceController::class, 'index']);

        // Delivery Partner Dashboard
        Route::get('/dashboard', [
            DeliveryPartnerSubscriptionController::class,
            'dashboard',
        ]);

        // Delivery Partner Profile
        // Route::get('/profile', [
        //     DeliveryPartnerAuthController::class,
        //     'profile',
        // ]);

        // Delivery Partner Profile
Route::get('/profile', [
    DeliveryPartnerProfileController::class,
    'show',
]);

// Update Personal and Vehicle Information
Route::patch('/profile', [
    DeliveryPartnerProfileController::class,
    'update',
]);

// Online / Offline Availability
Route::patch('/availability', [
    DeliveryPartnerProfileController::class,
    'updateAvailability',
]);

        // Delivery Partner Logout
        Route::post('/logout', [
            DeliveryPartnerAuthController::class,
            'logout',
        ]);


        // =================================
        // SUBSCRIPTION DELIVERIES
        // =================================

        // Get assigned subscription deliveries
        Route::get('/subscription-deliveries', [
            DeliveryPartnerSubscriptionController::class,
            'index',
        ]);

        // Get specific delivery details
        Route::get('/subscription-deliveries/{delivery}', [
            DeliveryPartnerSubscriptionController::class,
            'show',
        ]);

        // Update delivery status
        Route::patch('/subscription-deliveries/{delivery}/status', [
            DeliveryPartnerSubscriptionController::class,
            'updateStatus',
        ]);

        // Regular customer orders assigned to delivery partner
Route::get('/orders', [
    DeliveryPartnerOrderController::class,
    'index',
]);

Route::get('/orders/{order}', [
    DeliveryPartnerOrderController::class,
    'show',
]);

Route::patch('/orders/{order}/status', [
    DeliveryPartnerOrderController::class,
    'updateStatus',
]);


// =====================================
// CASH COLLECTION AND SETTLEMENT
// =====================================

Route::get('/payments/summary', [
    DeliveryPartnerPaymentController::class,
    'summary',
]);

Route::get('/payments', [
    DeliveryPartnerPaymentController::class,
    'index',
]);

        // =================================
        // DELIVERY PARTNER EARNINGS
        // =================================

        Route::get('/earnings/summary', [
            DeliveryPartnerEarningController::class,
            'summary',
        ]);

        Route::get('/earnings', [
            DeliveryPartnerEarningController::class,
            'index',
        ]);

        Route::get('/earnings/{earning}', [
            DeliveryPartnerEarningController::class,
            'show',
        ])->whereNumber('earning');

Route::post('orders/{order}/request-delivery-otp', [DeliveryPartnerOrderController::class, 'requestDeliveryOtp']);
Route::post('orders/{order}/verify-delivery-otp', [DeliveryPartnerOrderController::class, 'verifyDeliveryOtp']);
Route::post('subscription-deliveries/{delivery}/request-delivery-otp', [DeliveryPartnerSubscriptionController::class, 'requestDeliveryOtp']);
Route::post('subscription-deliveries/{delivery}/verify-delivery-otp', [DeliveryPartnerSubscriptionController::class, 'verifyDeliveryOtp']);

    });

});


// =====================================
// ADMIN ROUTES
// =====================================

Route::prefix('admin')->group(function () {

    // =================================
    // ADMIN LOGIN
    // =================================

    Route::post('/login', [
        AdminAuthController::class,
        'login',
    ])->middleware('throttle:5,1');


    // =================================
    // PROTECTED ADMIN ROUTES
    // =================================

    Route::middleware([
        'auth:sanctum',
        EnsureAdmin::class,
    ])->group(function () {

        // =================================
        // ADMIN AUTHENTICATION
        // =================================

        Route::get('/profile', [
            AdminAuthController::class,
            'profile',
        ]);

        Route::post('/logout', [
            AdminAuthController::class,
            'logout',
        ]);


        // =================================
        // DASHBOARD
        // =================================

        Route::get('/delivery-locations', [DeliveryPartnerLocationController::class, 'adminIndex']);
        Route::get('/delivery-locations/{deliveryPartner}', [DeliveryPartnerLocationController::class, 'adminShow'])->whereNumber('deliveryPartner');

        Route::get('/delivery-support-tickets', [DeliverySupportController::class, 'adminIndex']);
        Route::get('/delivery-support-tickets/{ticket}', [DeliverySupportController::class, 'adminShow'])->whereNumber('ticket');
        Route::post('/delivery-support-tickets/{ticket}/reply', [DeliverySupportController::class, 'adminReply'])->whereNumber('ticket');
        Route::patch('/delivery-support-tickets/{ticket}/status', [DeliverySupportController::class, 'adminStatus'])->whereNumber('ticket');

        Route::get('/delivery-notifications', [DeliveryPartnerNotificationController::class, 'adminIndex']);
        Route::post('/delivery-notifications', [DeliveryPartnerNotificationController::class, 'adminStore']);
        Route::get('/delivery-payouts', [DeliveryPayoutHistoryController::class, 'adminIndex']);
        Route::get('/delivery-payouts/{payout}', [DeliveryPayoutHistoryController::class, 'adminShow'])->whereNumber('payout');
        Route::get('/delivery-performance', [AdminDeliveryPartnerPerformanceController::class, 'index']);

        Route::get('/dashboard/statistics', [
            AdminOrderController::class,
            'statistics',
        ]);


        // =================================
        // ORDERS
        // =================================

        Route::get('/orders', [
            AdminOrderController::class,
            'index',
        ]);

        Route::get('/orders/{order}', [
            AdminOrderController::class,
            'show',
        ]);

        Route::patch('/orders/{order}/status', [
            AdminOrderController::class,
            'updateStatus',
        ]);

        // =====================================
// ADMIN CASH SETTLEMENT MANAGEMENT
// =====================================

Route::get('/delivery-payments/summary', [
    AdminDeliveryPaymentController::class,
    'summary',
]);

Route::get('/delivery-payments/partners', [
    AdminDeliveryPaymentController::class,
    'partners',
]);

Route::post('/delivery-payments/bulk-settle', [
    AdminDeliveryPaymentController::class,
    'bulkSettle',
]);

Route::get('/delivery-payments', [
    AdminDeliveryPaymentController::class,
    'index',
]);

Route::get('/delivery-payments/{payment}', [
    AdminDeliveryPaymentController::class,
    'show',
]);

Route::patch('/delivery-payments/{payment}/settle', [
    AdminDeliveryPaymentController::class,
    'settle',
]);


        // =================================
        // ADMIN DELIVERY PARTNER EARNINGS
        // =================================

        Route::get('/delivery-earnings/summary', [
            AdminDeliveryPartnerEarningController::class,
            'summary',
        ]);

        Route::get('/delivery-earnings/settings', [
            AdminDeliveryPartnerEarningController::class,
            'settings',
        ]);

        Route::put('/delivery-earnings/settings/{setting}', [
            AdminDeliveryPartnerEarningController::class,
            'updateSetting',
        ]);

        Route::post('/delivery-earnings/bulk-pay', [
            AdminDeliveryPartnerEarningController::class,
            'bulkPay',
        ]);

        Route::get('/delivery-earnings', [
            AdminDeliveryPartnerEarningController::class,
            'index',
        ]);

        Route::get('/delivery-earnings/{earning}', [
            AdminDeliveryPartnerEarningController::class,
            'show',
        ])->whereNumber('earning');

        Route::patch('/delivery-earnings/{earning}/incentive', [
            AdminDeliveryPartnerEarningController::class,
            'updateIncentive',
        ])->whereNumber('earning');

        Route::patch('/delivery-earnings/{earning}/pay', [
            AdminDeliveryPartnerEarningController::class,
            'pay',
        ])->whereNumber('earning');

        // =================================
        // CUSTOMERS
        // =================================

        Route::get('/customers', [
            AdminCustomerController::class,
            'index',
        ]);

        Route::get('/customers/{id}', [
            AdminCustomerController::class,
            'show',
        ]);


        // =================================
        // FOOD CATEGORIES
        // =================================

        Route::get('/food-categories', [
            AdminFoodItemController::class,
            'categories',
        ]);


        // =================================
        // FOOD ITEMS
        // =================================

        Route::get('/food-items', [
            AdminFoodItemController::class,
            'index',
        ]);

        Route::post('/food-items', [
            AdminFoodItemController::class,
            'store',
        ]);

        Route::post('/food-items/upload-image', [
            AdminFoodItemController::class,
            'uploadImage',
        ]);

        Route::get('/food-items/{foodItem}', [
            AdminFoodItemController::class,
            'show',
        ]);

        Route::put('/food-items/{foodItem}', [
            AdminFoodItemController::class,
            'update',
        ]);

        Route::patch('/food-items/{foodItem}/availability', [
            AdminFoodItemController::class,
            'updateAvailability',
        ]);

        Route::delete('/food-items/{foodItem}', [
            AdminFoodItemController::class,
            'destroy',
        ]);


        // =================================
        // CATEGORY MANAGEMENT
        // =================================

        Route::get('/categories', [
            AdminFoodCategoryController::class,
            'index',
        ]);

        Route::post('/categories', [
            AdminFoodCategoryController::class,
            'store',
        ]);

        Route::put('/categories/{category}', [
            AdminFoodCategoryController::class,
            'update',
        ]);

        Route::delete('/categories/{category}', [
            AdminFoodCategoryController::class,
            'destroy',
        ]);


        // =================================
        // DELIVERY PARTNERS MANAGEMENT
        // =================================

        Route::get('/delivery-partners', [
            AdminDeliveryPartnerController::class,
            'index',
        ]);

        Route::post('/delivery-partners', [
            AdminDeliveryPartnerController::class,
            'store',
        ]);

        Route::get('/delivery-partners/{deliveryPartner}', [
            AdminDeliveryPartnerController::class,
            'show',
        ]);

        Route::put('/delivery-partners/{deliveryPartner}', [
            AdminDeliveryPartnerController::class,
            'update',
        ]);

        Route::delete('/delivery-partners/{deliveryPartner}', [
            AdminDeliveryPartnerController::class,
            'destroy',
        ]);

        Route::patch('/orders/{order}/assign-delivery', [
            AdminDeliveryPartnerController::class,
            'assign',
        ]);


        // =================================
        // SUBSCRIPTION MANAGEMENT
        // =================================

        Route::get('/subscriptions', [
            AdminSubscriptionController::class,
            'index',
        ]);

        Route::get('/subscriptions/statistics', [
            AdminSubscriptionController::class,
            'statistics',
        ]);

        Route::patch('/subscriptions/{subscription}/status', [
            AdminSubscriptionController::class,
            'updateStatus',
        ]);
        Route::get('/subscriptions/{subscription}/details', [\App\Http\Controllers\Api\AdminSubscriptionDetailsController::class, 'show'])->whereNumber('subscription')->middleware(['auth:sanctum', \App\Http\Middleware\EnsureAdmin::class]);


        // =================================
        // SUBSCRIPTION PLANS MANAGEMENT
        // =================================

        Route::get('/subscription-plans', [
            SubscriptionPlanController::class,
            'adminIndex',
        ]);

        Route::post('/subscription-plans', [
            SubscriptionPlanController::class,
            'store',
        ]);

        Route::put('/subscription-plans/{subscriptionPlan}', [
            SubscriptionPlanController::class,
            'update',
        ]);

        Route::patch('/subscription-plans/{subscriptionPlan}/status', [
            SubscriptionPlanController::class,
            'updateStatus',
        ]);

        Route::delete('/subscription-plans/{subscriptionPlan}', [
            SubscriptionPlanController::class,
            'destroy',
        ]);


        // =================================
        // SUBSCRIPTION DELIVERIES
        // =================================

        Route::get('/subscription-deliveries', [
            AdminSubscriptionDeliveryController::class,
            'index',
        ]);

        Route::post(
            '/subscriptions/{subscription}/generate-deliveries',
            [
                AdminSubscriptionDeliveryController::class,
                'generate',
            ]
        );

        Route::patch('/subscription-deliveries/{delivery}', [
            AdminSubscriptionDeliveryController::class,
            'update',
        ]);


        // =================================
        // SPECIAL MENUS MANAGEMENT
        // =================================

        Route::post('/special-menus/upload-image', [
            AdminSpecialMenuController::class,
            'uploadImage',
        ]);

        Route::apiResource(
            'special-menus',
            AdminSpecialMenuController::class
        );

        Route::apiResource(
            'special-menus.meals',
            AdminSpecialMenuMealController::class
        )->shallow();

    });

});

require __DIR__ . '/home_promotions.php';

require __DIR__ . '/delivery_location.php';

require __DIR__ . '/saved_delivery_details.php';

require __DIR__ . '/delivery_pricing.php';
