<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class OrderItem extends Model
{
    protected $fillable = [
        'order_id',
        'food_item_id',
        'food_name',
        'quantity',
        'price',
        'total',
    ];
}
