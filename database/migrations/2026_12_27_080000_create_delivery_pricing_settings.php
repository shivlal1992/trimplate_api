<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('delivery_pricing_settings', function (Blueprint $table) {
            $table->unsignedTinyInteger('id')->primary();
            $table->unsignedInteger('fee_paise')->default(0);
            $table->unsignedInteger('free_minimum_paise')->default(0);
        });
        DB::table('delivery_pricing_settings')->insert([
            'id' => 1, 'fee_paise' => 0, 'free_minimum_paise' => 0,
        ]);
        Schema::table('subscriptions', function (Blueprint $table) {
            $table->decimal('delivery_charge', 10, 2)->default(0);
        });
    }

    public function down(): void
    {
        Schema::table('subscriptions', function (Blueprint $table) {
            $table->dropColumn('delivery_charge');
        });
        Schema::dropIfExists('delivery_pricing_settings');
    }
};
