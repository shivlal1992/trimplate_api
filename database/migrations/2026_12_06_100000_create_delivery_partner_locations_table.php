<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
return new class extends Migration {
 public function up(): void {
  Schema::create('delivery_partner_locations', function(Blueprint $table){
   $table->id();
   $table->foreignId('delivery_partner_id')->unique()->constrained()->cascadeOnDelete();
   $table->unsignedBigInteger('token_id');
   $table->uuid('session_id');
   $table->decimal('latitude',10,7)->nullable();
   $table->decimal('longitude',10,7)->nullable();
   $table->double('accuracy')->nullable();
   $table->double('speed')->nullable();
   $table->double('heading')->nullable();
   $table->timestamp('received_at')->nullable();
   $table->timestamps();
  });
 }
 public function down(): void { Schema::dropIfExists('delivery_partner_locations'); }
};
