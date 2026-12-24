<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class DeliveryEarningSetting extends Model
{
    protected $fillable = [
        'delivery_type',
        'amount',
        'is_active',
    ];

    protected $casts = [
        'amount' => 'decimal:2',
        'is_active' => 'boolean',
    ];
}