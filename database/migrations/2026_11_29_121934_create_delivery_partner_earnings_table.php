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
        Schema::create('delivery_partner_earnings', function (Blueprint $table) {
             $table->id();

            $table->foreignId('delivery_partner_id')
                ->constrained('delivery_partners')
                ->restrictOnDelete();

            $table->string('delivery_type', 30);

            $table->unsignedBigInteger('delivery_id');

            $table->decimal('base_amount', 10, 2)
                ->default(0);

            $table->decimal('incentive_amount', 10, 2)
                ->default(0);

            $table->decimal('total_amount', 10, 2)
                ->default(0);

            $table->string('payment_status', 20)
                ->default('pending');

            $table->timestamp('earned_at');

            $table->timestamp('paid_at')
                ->nullable();

            $table->string('payment_reference')
                ->nullable();

            $table->text('notes')->nullable();

            $table->timestamps();

            // Prevent duplicate earnings.
            $table->unique([
                'delivery_type',
                'delivery_id',
            ]);

            $table->index([
                'delivery_partner_id',
                'earned_at',
            ]);

            $table->index('payment_status');
        
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('delivery_partner_earnings');
    }
};
