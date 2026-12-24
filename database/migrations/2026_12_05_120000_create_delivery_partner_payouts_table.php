<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
return new class extends Migration {
 public function up(): void {
  Schema::create('delivery_partner_payouts', function (Blueprint $table) {
   $table->id();
   $table->string('payout_number', 50)->unique();
   $table->foreignId('delivery_partner_id')->constrained()->restrictOnDelete();
   $table->foreignId('recorded_by')->constrained('admins')->restrictOnDelete();
   $table->decimal('total_amount', 15, 2);
   $table->unsignedInteger('earning_count');
   $table->string('payment_method', 30);
   $table->string('payment_reference');
   $table->timestamp('paid_at');
   $table->timestamps();
   $table->index(['delivery_partner_id', 'paid_at']);
  });
 }
 public function down(): void { Schema::dropIfExists('delivery_partner_payouts'); }
};
