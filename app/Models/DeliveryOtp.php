<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class DeliveryOtp extends Model
{
    protected $table = 'delivery_otps';

    protected $fillable = [
        'delivery_type',
        'delivery_id',
        'code_hash',
        'attempts',
        'expires_at',
        'last_requested_at',
        'verified_at',
        'consumed_at',
    ];

    protected $hidden = [
        'code_hash',
    ];

    protected $casts = [
        'delivery_id' => 'integer',
        'attempts' => 'integer',
        'expires_at' => 'datetime',
        'last_requested_at' => 'datetime',
        'verified_at' => 'datetime',
        'consumed_at' => 'datetime',
    ];

    public function isExpired(): bool
    {
        return $this->expires_at->isPast();
    }

    public function isConsumed(): bool
    {
        return $this->consumed_at !== null;
    }

    public function hasExceededAttempts(): bool
    {
        return $this->attempts >= 5;
    }
}
