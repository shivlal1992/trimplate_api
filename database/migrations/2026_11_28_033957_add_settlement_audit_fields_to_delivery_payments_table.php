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
        Schema::table('delivery_payments', function (Blueprint $table) {
              $table->foreignId('settled_by')
                ->nullable()
                ->constrained('admins')
                ->restrictOnDelete();

            $table->text('settlement_notes')
                ->nullable();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('delivery_payments', function (Blueprint $table) {
             $table->dropConstrainedForeignId('settled_by');
            $table->dropColumn('settlement_notes');
        });
    }
};
