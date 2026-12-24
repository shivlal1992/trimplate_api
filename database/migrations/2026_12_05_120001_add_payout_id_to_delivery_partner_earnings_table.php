<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
return new class extends Migration {
 public function up(): void {
  Schema::table('delivery_partner_earnings', function (Blueprint $table) {
   $table->foreignId('payout_id')->nullable()->constrained('delivery_partner_payouts')->restrictOnDelete();
  });
 }
 public function down(): void {
  Schema::table('delivery_partner_earnings', function (Blueprint $table) { $table->dropConstrainedForeignId('payout_id'); });
 }
};
