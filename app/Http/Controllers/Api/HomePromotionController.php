<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\FoodItem;
use App\Services\FoodOfferPricing;
use Illuminate\Validation\ValidationException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class HomePromotionController extends Controller
{
    private function settings(): array
    {
        $row = DB::table('home_promotions')->where('id', 1)->first();
        abort_unless($row, 503, "Home promotion settings are unavailable.");

        return [
            'offer_enabled' => (bool) $row->offer_enabled,
            'offer_title' => $row->offer_title,
            'offer_description' => $row->offer_description,
            'food_offers' => json_decode($row->food_offers ?? '[]', true) ?: [],
            'popular_enabled' => (bool) $row->popular_enabled,
            'featured_food_ids' => array_map('intval', json_decode($row->featured_food_ids ?? '[]', true) ?: []),
        ];
    }

    public function index()
    {
        $settings = $this->settings();
        $available = FoodItem::query()->where('is_available', true);
        $offers = FoodOfferPricing::activeOffers();
        $offerItems = (clone $available)->whereIn('id', array_keys($offers))->get()
            ->map(fn (FoodItem $food) => FoodOfferPricing::customerData($food, $offers))
            ->filter(fn (array $food) => $food['has_offer'])
            ->values();

        $mode = 'empty';
        $meals = collect();
        if ($settings['popular_enabled']) {
            $ids = $settings['featured_food_ids'];
            if ($ids) {
                $byId = (clone $available)->whereIn('id', $ids)->get()->keyBy('id');
                $meals = collect($ids)->map(fn ($id) => $byId->get($id))->filter()->values();
                if ($meals->isNotEmpty()) {
                    $mode = 'featured';
                }
            }
            if ($meals->isEmpty()) {
                $rank = DB::table('order_items')
                    ->join('orders', 'orders.id', '=', 'order_items.order_id')
                    ->join('food_items', 'food_items.id', '=', 'order_items.food_item_id')
                    ->where('food_items.is_available', true)
                    ->whereNotIn('orders.status', ['cancelled', 'canceled'])
                    ->whereBetween('orders.created_at', [now()->subDays(7), now()])
                    ->groupBy('order_items.food_item_id')
                    ->selectRaw('order_items.food_item_id, SUM(order_items.quantity) AS units')
                    ->orderByDesc('units')
                    ->orderBy('order_items.food_item_id')
                    ->limit(8)
                    ->pluck('food_item_id');
                $byId = (clone $available)->whereIn('id', $rank)->get()->keyBy('id');
                $meals = $rank->map(fn ($id) => $byId->get($id))->filter()->values();
                if ($meals->isNotEmpty()) {
                    $mode = 'weekly';
                } else {
                    $meals = (clone $available)->orderBy('id')->limit(8)->get();
                    $mode = $meals->isEmpty() ? 'empty' : 'discovery';
                }
            }
        }

        return response()->json(['success' => true, 'data' => [
            'offer_enabled' => $settings['offer_enabled'],
            'offer_items' => $offerItems,
            'popular_enabled' => $settings['popular_enabled'],
            'popular_mode' => $mode,
            'popular_items' => $meals->map(fn (FoodItem $food) => FoodOfferPricing::customerData($food, $offers))->values(),
        ]]);
    }

    public function adminShow()
    {
        return response()->json(['success' => true, 'data' => $this->settings()]);
    }

    public function update(Request $request)
    {
        $data = $request->validate([
            'offer_enabled' => 'required|boolean',
            'food_offers' => 'present|array|max:8',
            'food_offers.*' => 'required|array:food_item_id,offer_price',
            'food_offers.*.food_item_id' => 'required|integer|distinct|exists:food_items,id',
            'food_offers.*.offer_price' => 'required|numeric|decimal:0,2|min:0.01|max:99999999.99',
            'popular_enabled' => 'required|boolean',
            'featured_food_ids' => 'present|array|max:8',
            'featured_food_ids.*' => 'required|integer|distinct|exists:food_items,id',
        ]);
        DB::transaction(function () use ($data) {
            DB::table('home_promotions')->where('id', 1)->lockForUpdate()->first();
            $ids = array_column($data['food_offers'], 'food_item_id');
            $foods = FoodItem::whereIn('id', $ids)->orderBy('id')->lockForUpdate()->get()->keyBy('id');
            $offers = [];
            foreach ($data['food_offers'] as $index => $offer) {
                $food = $foods->get($offer['food_item_id']);
                $price = FoodOfferPricing::cents($offer['offer_price']);
                if (!$food || !$food->is_available || $price <= 0 || $price >= FoodOfferPricing::cents($food->price)) {
                    throw ValidationException::withMessages([
                        "food_offers.$index.offer_price" => 'Offer price must be positive and below the regular price of an available food item.',
                    ]);
                }
                $offers[] = [
                    'food_item_id' => (int) $food->id,
                    'offer_price' => number_format($price / 100, 2, '.', ''),
                ];
            }
            DB::table('home_promotions')->where('id', 1)->update([
                'offer_enabled' => $data['offer_enabled'],
                'food_offers' => json_encode($offers),
                'popular_enabled' => $data['popular_enabled'],
                'featured_food_ids' => json_encode(array_map('intval', $data['featured_food_ids'])),
                'updated_at' => now(),
            ]);
        }, 3);

        return response()->json(['success' => true, 'data' => $this->settings()]);
    }
}
