<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('delivery_partner_locations', function (Blueprint $table) {
            $table->string('customer_delivery_type', 20)
                ->nullable();

            $table->unsignedBigInteger('customer_delivery_id')
                ->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('delivery_partner_locations', function (Blueprint $table) {
            $table->dropColumn([
                'customer_delivery_type',
                'customer_delivery_id',
            ]);
        });
    }
};