<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
return new class extends Migration {
 public function up(): void {
  Schema::create('delivery_partner_notifications', function (Blueprint $table) {
   $table->id();
   $table->foreignId('delivery_partner_id')->constrained('delivery_partners')->cascadeOnDelete();
   $table->string('type', 50);
   $table->string('title');
   $table->text('message');
   $table->json('data')->nullable();
   $table->timestamp('read_at')->nullable();
   $table->timestamps();
   $table->index(['delivery_partner_id','read_at']);
  });
 }
 public function down(): void { Schema::dropIfExists('delivery_partner_notifications'); }
};
