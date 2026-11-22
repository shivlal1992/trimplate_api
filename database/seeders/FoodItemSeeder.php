<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use App\Models\FoodItem;

class FoodItemSeeder extends Seeder
{
    public function run(): void
    {
        $items = [
            [
                'name' => 'Oats with Fruits',
                'category' => 'Breakfast',
                'description' => 'Oats, Milk, Banana, Chia Seeds',
                'price' => 120,
                'calories' => 120,
                'image_url' => null,
            ],
            [
                'name' => 'Boiled Egg & Brown Bread',
                'category' => 'Breakfast',
                'description' => '2 Boiled Eggs, Brown Bread, Salad',
                'price' => 100,
                'calories' => 180,
                'image_url' => null,
            ],
            [
                'name' => 'Vegetable Upma',
                'category' => 'Breakfast',
                'description' => 'Suji, Mixed Vegetables, Peanuts',
                'price' => 90,
                'calories' => 150,
                'image_url' => null,
            ],
            [
                'name' => 'Sprouts Salad',
                'category' => 'Snacks',
                'description' => 'Sprouts, Cucumber, Tomato, Lemon',
                'price' => 80,
                'calories' => 110,
                'image_url' => null,
            ],
            [
                'name' => 'Grilled Chicken with Rice',
                'category' => 'Lunch',
                'description' => 'Brown Rice, Chicken Breast, Vegetables',
                'price' => 220,
                'calories' => 350,
                'image_url' => null,
            ],
            [
                'name' => 'Vegetable Soup & Roti',
                'category' => 'Dinner',
                'description' => 'Fresh Vegetable Soup and 2 Roti',
                'price' => 150,
                'calories' => 200,
                'image_url' => null,
            ],
        ];

        foreach ($items as $item) {
            FoodItem::updateOrCreate(
                ['name' => $item['name']],
                array_merge($item, ['menu_type' => 'all'])
            );
        }
    }
}
