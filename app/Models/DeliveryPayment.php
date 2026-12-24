<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class DeliveryPayment extends Model
{
    protected $fillable = [
        'order_id',
        'delivery_partner_id',
        'amount',
        'payment_method',
        'payment_status',
        'collected_at',
        'settlement_status',
        'settled_at',
        'settled_by',
        'settlement_notes',
        'notes',
    ];

    protected $casts = [
        'amount' => 'decimal:2',
        'collected_at' => 'datetime',
        'settled_at' => 'datetime',
    ];

    public function order(): BelongsTo
    {
        return $this->belongsTo(Order::class);
    }

    public function deliveryPartner(): BelongsTo
    {
        return $this->belongsTo(DeliveryPartner::class);
    }

    public function settledBy(): BelongsTo
    {
        return $this->belongsTo(
            Admin::class,
            'settled_by'
        );
    }
}