<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        // New table deliberately excludes all outstanding development codes.
        Schema::create('sms_login_otps', function (Blueprint $table) {
            $table->id();
            $table->string('phone', 10);
            $table->string('purpose', 24);
            $table->string('otp_hash');
            $table->unsignedTinyInteger('attempts')->default(0);
            $table->timestamp('last_requested_at');
            $table->timestamp('expires_at');
            $table->timestamp('sent_at')->nullable();
            $table->timestamps();
            $table->unique(['phone', 'purpose']);
            $table->index('expires_at');
        });
        // Preserve historic delivery audit rows, but never accept old development
        // OTPs (no SMS marker). Bind new codes to the booked recipient.
        Schema::table('delivery_otps', function (Blueprint $table) {
            $table->timestamp('sms_sent_at')->nullable();
            $table->string('sms_recipient', 10)->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('delivery_otps', function (Blueprint $table) {
            $table->dropColumn(['sms_sent_at', 'sms_recipient']);
        });
        Schema::dropIfExists('sms_login_otps');
    }
};
