<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('delivery_earning_settings', function (Blueprint $table) {
            $table->id();

            $table->string('delivery_type', 30)
                ->unique();

            $table->decimal('amount', 10, 2)
                ->default(0);

            $table->boolean('is_active')
                ->default(true);

            $table->timestamps();
        });

        DB::table('delivery_earning_settings')->insert([
            [
                'delivery_type' => 'order',
                'amount' => 30.00,
                'is_active' => true,
                'created_at' => now(),
                'updated_at' => now(),
            ],
            [
                'delivery_type' => 'subscription',
                'amount' => 20.00,
                'is_active' => true,
                'created_at' => now(),
                'updated_at' => now(),
            ],
        ]);
    }

    public function down(): void
    {
        Schema::dropIfExists('delivery_earning_settings');
    }
};