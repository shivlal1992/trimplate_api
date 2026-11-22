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
        Schema::table('orders', function (Blueprint $table) {
            if (!Schema::hasColumn('orders', 'delivery_partner_id')) {
                $table->foreignId('delivery_partner_id')
                    ->nullable()
                    ->constrained('delivery_partners')
                    ->nullOnDelete();
            }
        });
    }

    public function down(): void
    {
        if (Schema::hasColumn('orders', 'delivery_partner_id')) {
            Schema::table('orders', function (Blueprint $table) {
                $table->dropConstrainedForeignId(
                    'delivery_partner_id'
                );
            });
        }
    }
};
