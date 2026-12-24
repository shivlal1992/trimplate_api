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
        $offers = [];
        foreach (json_decode($row->food_offers ?? '[]', true) ?: [] as $offer) {
            $offers[(int) $offer['food_item_id']] = self::cents($offer['offer_price']);
        }
        return $offers;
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
