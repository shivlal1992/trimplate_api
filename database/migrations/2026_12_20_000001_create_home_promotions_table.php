<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('home_promotions', function (Blueprint $table) {
            $table->unsignedTinyInteger('id')->primary();
            $table->boolean('offer_enabled')->default(true);
            $table->string('offer_title', 100);
            $table->string('offer_description', 250);
            $table->unsignedBigInteger('offer_food_item_id')->nullable();
            $table->boolean('popular_enabled')->default(true);
            $table->json('featured_food_ids')->nullable();
            $table->timestamps();
        });
        DB::table('home_promotions')->insert([
            'id' => 1,
            'offer_title' => 'Healthy food delivered daily',
            'offer_description' => 'Find a meal subscription that fits your routine.',
            'featured_food_ids' => json_encode([]),
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }

    public function down(): void
    {
        Schema::dropIfExists('home_promotions');
    }
};
