<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('home_promotions', function (Blueprint $table) {
            $table->json('food_offers')->nullable();
        });
        // Existing subscription promotion is intentionally replaced, not converted
        // into a discount without the admin's approval.
        DB::table('home_promotions')->where('id', 1)->update([
            'offer_title' => 'Special Offers',
            'offer_description' => 'Save on selected food items.',
            'offer_food_item_id' => null,
            'food_offers' => json_encode([]),
            'updated_at' => now(),
        ]);
    }

    public function down(): void
    {
        Schema::table('home_promotions', function (Blueprint $table) {
            $table->dropColumn('food_offers');
        });
    }
};
