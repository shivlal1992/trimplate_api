<?php

namespace App\Services;

use App\Models\FoodItem;
use Illuminate\Support\Facades\DB;

final class FoodOfferPricing
{
    public static function cents($amount): int
    {
        return (int) round((float) $amount * 100);
    }

    // Legacy food_offers entries have no is_active flag; keep them active.
    public static function configuredOffers($stored): array
    {
        $rows = is_array($stored) ? $stored : json_decode($stored ?? '[]', true);
        if (!is_array($rows)) {
            abort(503, 'Saved food offers could not be read.');
        }

        $offers = [];
        foreach ($rows as $offer) {
            abort_unless(is_array($offer) && isset($offer['food_item_id'], $offer['offer_price'])
                && filter_var($offer['food_item_id'], FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]) !== false
                && is_numeric($offer['offer_price']) && is_finite((float) $offer['offer_price'])
                && self::cents($offer['offer_price']) > 0 && self::cents($offer['offer_price']) <= 9999999999,
                503, 'Saved food offers could not be read.');
            $id = (int) $offer['food_item_id'];
            abort_if(isset($offers[$id]), 503, 'Saved food offers contain duplicate items.');
            $active = $offer['is_active'] ?? true;
            abort_unless(in_array($active, [true, false, 1, 0, '1', '0'], true), 503, 'Saved food offer status is invalid.');
            $offers[$id] = [
                'food_item_id' => $id,
                'offer_price' => number_format(self::cents($offer['offer_price']) / 100, 2, '.', ''),
                'is_active' => (bool) $active,
            ];
        }
        return array_values($offers);
    }

    public static function enabledPrices(array $configured): array
    {
        $offers = [];
        foreach ($configured as $offer) {
            if ($offer['is_active']) {
                $offers[(int) $offer['food_item_id']] = self::cents($offer['offer_price']);
            }
        }
        return $offers;
    }

    public static function activeOffers(bool $lock = false): array
    {
        $query = DB::table('home_promotions')->where('id', 1);
        if ($lock) {
            $query->lockForUpdate();
        }
        $row = $query->first();
        if (!$row || !$row->offer_enabled) {
            return [];
        }
        return self::enabledPrices(self::configuredOffers($row->food_offers));
    }

    public static function unitPrice(FoodItem $food, array $offers): float
    {
        $regular = self::cents($food->price);
        $offer = $offers[(int) $food->id] ?? null;
        return ($food->is_available && $offer !== null && $offer > 0 && $offer < $regular
            ? $offer : $regular) / 100;
    }

    public static function customerList($foods)
    {
        $offers = self::activeOffers();
        return $foods->map(fn (FoodItem $food) => self::customerData($food, $offers))->values();
    }

    public static function customerData(FoodItem $food, array $offers): array
    {
        $data = $food->toArray();
        $regular = self::cents($food->price);
        $effective = self::cents(self::unitPrice($food, $offers));
        $data['original_price'] = number_format($regular / 100, 2, '.', '');
        $data['price'] = number_format($effective / 100, 2, '.', '');
        $data['offer_price'] = $effective < $regular ? $data['price'] : null;
        $data['discount_amount'] = number_format(($regular - $effective) / 100, 2, '.', '');
        $data['has_offer'] = $effective < $regular;
        return $data;
    }
}
