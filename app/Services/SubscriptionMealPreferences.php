<?php

namespace App\Services;

use App\Models\SpecialMenu;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class SubscriptionMealPreferences
{
    /** Store a server-verified snapshot; prices and subscriptions are unaffected. */
    public static function resolve(string $slug, array $ids): array
    {
        if (!$ids) {
            return [];
        }
        $ids = array_map('intval', $ids);
        $menu = SpecialMenu::where('slug', $slug)->where('is_active', true)->first();
        if (!$menu) {
            throw ValidationException::withMessages(['meal_ids' => ['This menu is no longer available.']]);
        }
        $meals = $menu->meals()->whereIn('special_menu_meals.id', $ids)->get()->keyBy('id');
        if ($meals->count() !== count($ids)) {
            throw ValidationException::withMessages(['meal_ids' => ['A selected meal is no longer available for this menu. Please choose again.']]);
        }
        $categories = [];
        $preferences = [];
        foreach ($ids as $id) {
            $meal = $meals->get($id);
            $category = Str::lower(trim($meal->category));
            if ($category === '' || isset($categories[$category])) {
                throw ValidationException::withMessages(['meal_ids' => ['Choose only one meal in each category.']]);
            }
            $categories[$category] = true;
            $preferences[] = [
                'meal_id' => $meal->id,
                'category' => trim($meal->category),
                'name' => $meal->name,
            ];
        }
        return $preferences;
    }
}
