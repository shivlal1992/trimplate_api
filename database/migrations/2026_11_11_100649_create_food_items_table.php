<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
   
public function up(): void
{
    Schema::create('food_items', function (Blueprint $table) {
        $table->id();
        $table->string('name');
        $table->enum('category', [
            'Breakfast', 'Lunch', 'Snacks', 'Dinner', 'Beverage'
        ]);
        $table->enum('menu_type', [
            'all', 'diet', 'gym', 'sugar_control', 'tiffin'
        ])->default('all');
        $table->text('description')->nullable();
        $table->decimal('price', 10, 2);
        $table->integer('calories')->nullable();
        $table->string('image_url')->nullable();
        $table->boolean('is_available')->default(true);
        $table->timestamps();
    });
}


    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('food_items');
    }
};
