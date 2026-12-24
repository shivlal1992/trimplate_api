<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
return new class extends Migration {
 public function up(): void {
  Schema::create('delivery_support_tickets', function(Blueprint $table) {
   $table->id(); $table->string('ticket_number')->unique();
   $table->foreignId('delivery_partner_id')->constrained()->restrictOnDelete();
   $table->string('subject',150); $table->string('category',30); $table->string('priority',20)->default('medium');
   $table->string('status',20)->default('open'); $table->timestamps();
   $table->index(['delivery_partner_id','status']);
  });
  Schema::create('delivery_support_messages', function(Blueprint $table) {
   $table->id(); $table->foreignId('delivery_support_ticket_id')->constrained()->restrictOnDelete();
   $table->string('sender_type',20); $table->foreignId('admin_id')->nullable()->constrained('admins')->restrictOnDelete();
   $table->text('message'); $table->string('event_type',20)->default('reply'); $table->timestamps();
  });
 }
 public function down(): void { Schema::dropIfExists('delivery_support_messages'); Schema::dropIfExists('delivery_support_tickets'); }
};
