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
        Schema::create('delivery_payments', function (Blueprint $table) {
            $table->id();

            $table->foreignId('order_id')
                ->constrained('orders')
                ->restrictOnDelete();

            $table->foreignId('delivery_partner_id')
                ->constrained('delivery_partners')
                ->restrictOnDelete();

            $table->decimal('amount', 10, 2);

            $table->string('payment_method')
                ->default('cod');

            $table->string('payment_status')
                ->default('collected');

            $table->timestamp('collected_at');

            $table->string('settlement_status')
                ->default('pending');

            $table->timestamp('settled_at')
                ->nullable();

            $table->text('notes')->nullable();

            $table->timestamps();

            // Prevent duplicate payment collection.
            $table->unique('order_id');

            $table->index([
                'delivery_partner_id',
                'collected_at',
            ]);

            $table->index('settlement_status');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('delivery_payments');
    }
};
