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
    private function settings($row = null): array
    {
        $row ??= DB::table('home_promotions')->where('id', 1)->first();
        abort_unless($row, 503, "Home promotion settings are unavailable.");

        return [
            'offer_enabled' => (bool) $row->offer_enabled,
            'offer_title' => $row->offer_title,
            'offer_description' => $row->offer_description,
            'food_offers' => FoodOfferPricing::configuredOffers($row->food_offers),
            'popular_enabled' => (bool) $row->popular_enabled,
            'featured_food_ids' => array_map('intval', json_decode($row->featured_food_ids ?? '[]', true) ?: []),
        ];
    }

    public function index()
    {
        $settings = $this->settings();
        $available = FoodItem::query()->where('is_available', true);
        $offers = $settings['offer_enabled'] ? FoodOfferPricing::enabledPrices($settings['food_offers']) : [];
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
            'offer_enabled' => $settings['offer_enabled'] && $offerItems->isNotEmpty(),
            'offer_items' => $offerItems,
            'popular_enabled' => $settings['popular_enabled'],
            'popular_mode' => $mode,
            'popular_items' => $meals->map(fn (FoodItem $food) => FoodOfferPricing::customerData($food, $offers))->values(),
        ]])->header('Cache-Control', 'no-store');
    }

    private function revision(array $settings): string
    {
        return hash('sha256', json_encode($settings, JSON_THROW_ON_ERROR));
    }

    private function adminData(): array
    {
        $settings = $this->settings();
        // Read the regular catalogue, including unavailable items, from
        // the same database as the saved offers. Never use discounted public prices.
        $catalogue = FoodItem::query()->orderBy('name')->orderBy('id')
            ->get(['id', 'name', 'category', 'price', 'is_available'])
            ->map(fn (FoodItem $food) => [
                'id' => (int) $food->id,
                'name' => $food->name,
                'category' => $food->category,
                'price' => $food->price,
                'is_available' => (bool) $food->is_available,
            ])->values();

        return $settings + [
            'catalogue' => $catalogue,
            'revision' => $this->revision($settings),
        ];
    }

    public function adminShow()
    {
        return response()->json(['success' => true, 'data' => $this->adminData()])
            ->header('Cache-Control', 'no-store');
    }

    public function update(Request $request)
    {
        $data = $request->validate([
            'offer_enabled' => 'required|boolean',
            'food_offers' => 'present|array|max:8',
            'food_offers.*' => 'required|array:food_item_id,offer_price,is_active',
            'food_offers.*.food_item_id' => 'required|integer|min:1|distinct',
            'food_offers.*.offer_price' => 'required|numeric|decimal:0,2|min:0.01|max:99999999.99',
            'food_offers.*.is_active' => 'sometimes|required|boolean',
            'popular_enabled' => 'required|boolean',
            'featured_food_ids' => 'present|array|max:8',
            'featured_food_ids.*' => 'required|integer|min:1|distinct',
            'expected_revision' => 'sometimes|required|string|size:64',
        ]);

        DB::transaction(function () use ($data) {
            $row = DB::table('home_promotions')->where('id', 1)->lockForUpdate()->first();
            abort_unless($row, 503, 'Home promotion settings are unavailable.');
            $current = $this->settings($row);
            if (isset($data['expected_revision']) &&
                !hash_equals($this->revision($current), $data['expected_revision'])) {
                abort(409, 'Promotion settings changed. Refresh before saving.');
            }
            $previous = collect($current['food_offers'])->keyBy('food_item_id');
            $ids = array_unique(array_merge(array_column($data['food_offers'], 'food_item_id'), $data['featured_food_ids']));
            $foods = FoodItem::whereIn('id', $ids)->orderBy('id')->lockForUpdate()->get()->keyBy('id');
            $offers = [];

            foreach ($data['food_offers'] as $index => $offer) {
                $id = (int) $offer['food_item_id'];
                $food = $foods->get($id);
                $old = $previous->get($id);
                $price = FoodOfferPricing::cents($offer['offer_price']);
                // Old admin builds omit the status: preserve the stored value.
                $active = (bool) ($offer['is_active'] ?? $old['is_active'] ?? true);
                $unchanged = $old && $active === $old['is_active']
                    && $price === FoodOfferPricing::cents($old['offer_price']);
                $validPrice = $food && $food->is_available && $price > 0
                    && $price < FoodOfferPricing::cents($food->price);

                if ((!$food && !$old) || ($active && !$validPrice && !$unchanged)) {
                    throw ValidationException::withMessages([
                        "food_offers.$index.offer_price" => 'Choose an available food item and an offer price below its regular price before activating.',
                    ]);
                }
                // An unavailable or deleted previously configured item can
                // still be deactivated or removed without blocking other settings.
                $offers[] = [
                    'food_item_id' => $id,
                    'offer_price' => number_format($price / 100, 2, '.', ''),
                    'is_active' => $active,
                ];
            }

            $featured = array_map('intval', $data['featured_food_ids']);
            foreach ($featured as $id) {
                if (!$foods->has($id) && !in_array($id, $current['featured_food_ids'], true)) {
                    throw ValidationException::withMessages(['featured_food_ids' => 'A selected food item no longer exists.']);
                }
            }

            DB::table('home_promotions')->where('id', 1)->update([
                'offer_enabled' => (bool) $data['offer_enabled'],
                'food_offers' => json_encode($offers, JSON_THROW_ON_ERROR),
                'popular_enabled' => (bool) $data['popular_enabled'],
                'featured_food_ids' => json_encode($featured, JSON_THROW_ON_ERROR),
                'updated_at' => now(),
            ]);
        }, 3);

        return $this->adminShow();
    }
}
