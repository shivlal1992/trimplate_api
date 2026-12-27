<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Subscription extends Model
{
    protected $fillable = [
        'user_id',
        'subscription_plan_id',
        'menu_type',
        'meal_preferences',
        'start_date',
        'end_date',
        'total_amount',
        'delivery_charge',
        'status',
        'payment_status',
        'customer_name',
        'phone',
        'delivery_phone',
'delivery_address',
'delivery_pincode',
    ];

    protected $casts = [
        'meal_preferences' => 'array',
        'start_date' => 'date:Y-m-d',
        'end_date' => 'date:Y-m-d',
        'total_amount' => 'decimal:2',
        'delivery_charge' => 'decimal:2',
    ];

    public function plan(): BelongsTo
    {
        return $this->belongsTo(SubscriptionPlan::class, 'subscription_plan_id');
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
