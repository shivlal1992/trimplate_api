<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\FoodItem;
use Illuminate\Http\Request;

class FoodItemController extends Controller
{
    public function index(Request $request)
    {
        $data = $request->validate([
            'category' => 'nullable|in:Breakfast,Lunch,Snacks,Dinner,Beverage',
            'menu_type' => 'nullable|in:all,diet,gym,sugar_control,tiffin',
            'search' => 'nullable|string|max:100',
        ]);

        $query = FoodItem::query()
            ->where('is_available', true);

        if (!empty($data['category'])) {
            $query->where('category', $data['category']);
        }

        if (!empty($data['menu_type'])) {
            $query->where('menu_type', $data['menu_type']);
        }

        if (!empty($data['search'])) {
            $query->where(function ($q) use ($data) {
                $q->where('name', 'like', '%' . $data['search'] . '%')
                  ->orWhere('description', 'like', '%' . $data['search'] . '%');
            });
        }

        return response()->json([
            'success' => true,
            'data' => \App\Services\FoodOfferPricing::customerList($query->orderBy('id')->get()),
        ]);
    }

    public function show(FoodItem $foodItem)
    {
        return response()->json([
            'success' => true,
            'data' => \App\Services\FoodOfferPricing::customerData($foodItem, \App\Services\FoodOfferPricing::activeOffers()),
        ]);
    }
}
