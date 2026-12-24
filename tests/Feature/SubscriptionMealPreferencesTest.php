<?php

namespace Tests\Feature;

use App\Models\SpecialMenu;
use App\Services\SubscriptionMealPreferences;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Tests\TestCase;

class SubscriptionMealPreferencesTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        config(['database.default' => 'meal_test_memory', 'database.connections.meal_test_memory' => [
            'driver' => 'sqlite', 'database' => ':memory:', 'prefix' => '', 'foreign_key_constraints' => true,
        ]]);
        DB::purge('meal_test_memory');
        (require database_path('migrations/2026_11_21_000001_create_special_menus_tables.php'))->up();
    }

    private function menu(string $slug, bool $active = true): SpecialMenu
    {
        return SpecialMenu::create(['slug' => $slug, 'name' => $slug, 'is_active' => $active]);
    }

    public function test_saves_server_verified_choices(): void
    {
        $menu = $this->menu('diet');
        $breakfast = $menu->meals()->create(['category' => 'Breakfast', 'name' => 'Oats']);
        $lunch = $menu->meals()->create(['category' => 'Lunch', 'name' => 'Rice']);
        $result = SubscriptionMealPreferences::resolve('diet', [$breakfast->id, $lunch->id]);
        $this->assertSame(['meal_id' => $breakfast->id, 'category' => 'Breakfast', 'name' => 'Oats'], $result[0]);
        $this->assertSame('Rice', $result[1]['name']);
    }

    public function test_empty_preferences_remain_compatible(): void
    {
        $this->assertSame([], SubscriptionMealPreferences::resolve('diet', []));
    }

    public function test_cross_menu_choice_is_rejected(): void
    {
        $this->menu('diet');
        $foreign = $this->menu('gym')->meals()->create(['category' => 'Breakfast', 'name' => 'Other']);
        $this->expectException(ValidationException::class);
        SubscriptionMealPreferences::resolve('diet', [$foreign->id]);
    }

    public function test_duplicate_category_is_rejected(): void
    {
        $menu = $this->menu('diet');
        $first = $menu->meals()->create(['category' => 'Breakfast', 'name' => 'First']);
        $second = $menu->meals()->create(['category' => ' breakfast ', 'name' => 'Second']);
        $this->expectException(ValidationException::class);
        SubscriptionMealPreferences::resolve('diet', [$first->id, $second->id]);
    }

    public function test_inactive_menu_is_rejected(): void
    {
        $meal = $this->menu('diet', false)->meals()->create(['category' => 'Lunch', 'name' => 'Rice']);
        $this->expectException(ValidationException::class);
        SubscriptionMealPreferences::resolve('diet', [$meal->id]);
    }
}
