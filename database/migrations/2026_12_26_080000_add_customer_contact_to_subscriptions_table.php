<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasColumn('subscriptions', 'customer_name')) {
            Schema::table('subscriptions', function (Blueprint $table) {
                $table->string('customer_name', 150)->nullable();
            });
        }

        if (!Schema::hasColumn('subscriptions', 'phone')) {
            Schema::table('subscriptions', function (Blueprint $table) {
                $table->string('phone', 20)->nullable();
            });
        }

        if (!Schema::hasColumn('subscriptions', 'created_at')) {
            Schema::table('subscriptions', function (Blueprint $table) {
                $table->timestamp('created_at')->nullable();
            });
        }

        if (!Schema::hasColumn('subscriptions', 'updated_at')) {
            Schema::table('subscriptions', function (Blueprint $table) {
                $table->timestamp('updated_at')->nullable();
            });
        }
    }

    public function down(): void
    {
        throw new \RuntimeException(
            'Rollback disabled to preserve existing subscription data.'
        );
    }
};