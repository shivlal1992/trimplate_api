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
        Schema::create('subscription_deliveries', function (Blueprint $table) {
            $table->id();

            $table->foreignId('subscription_id')
                ->constrained('subscriptions')
                ->cascadeOnDelete();

            $table->date('delivery_date');

            $table->foreignId('delivery_partner_id')
                ->nullable()
                ->constrained('delivery_partners')
                ->nullOnDelete();

            $table->string('status')->default('pending');
            $table->text('notes')->nullable();

            $table->timestamps();

            $table->unique([
                'subscription_id',
                'delivery_date',
            ]);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('subscription_deliveries');
    }
};
