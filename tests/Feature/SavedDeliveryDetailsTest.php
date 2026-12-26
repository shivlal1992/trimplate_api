<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Laravel\Sanctum\PersonalAccessToken;
use Tests\TestCase;

class SavedDeliveryDetailsTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        // Isolate every test from the actual MySQL/PostgreSQL database.
        config([
            'database.default' => 'saved_address_test',
            'database.connections.saved_address_test' => ['driver' => 'sqlite', 'database' => ':memory:', 'prefix' => ''],
            'cache.default' => 'array',
            'cache.limiter' => 'array',
        ]);
        DB::purge('saved_address_test');
        foreach (['orders', 'subscriptions'] as $name) {
            Schema::create($name, function (Blueprint $table) use ($name) {
                $table->id();
                $table->unsignedBigInteger('user_id');
                $table->string('customer_name')->nullable();
                $table->string('phone')->nullable();
                $table->text('delivery_address')->nullable();
                if ($name === 'orders') {
                    $table->string('pincode')->nullable();
                } else {
                    $table->string('delivery_phone')->nullable();
                    $table->string('delivery_pincode')->nullable();
                }
                $table->timestamps();
            });
        }
    }

    private function loginAs(string $tokenName, array $abilities): void
    {
        $user = new User(['name' => 'Example User', 'phone' => '9999999999']);
        $user->id = 1;
        $token = new PersonalAccessToken(['name' => $tokenName, 'abilities' => $abilities]);
        $user->withAccessToken($token);
        $this->actingAs($user, 'sanctum');
    }

    private function order(int $owner, string $address, string $date, string $pin = '700001'): void
    {
        DB::table('orders')->insert([
            'user_id' => $owner, 'customer_name' => 'Example User', 'phone' => '9999999999',
            'delivery_address' => $address, 'pincode' => $pin, 'created_at' => $date,
        ]);
    }

    public function test_guest_and_partner_cannot_read_addresses(): void
    {
        $this->getJson('/api/saved-delivery-details')->assertUnauthorized();
        $this->loginAs('flutter-delivery-partner', ['delivery-partner']);
        $this->getJson('/api/saved-delivery-details')->assertForbidden();
    }

    public function test_empty_history_returns_empty_array(): void
    {
        $this->loginAs('flutter-user', ['customer']);
        $this->getJson('/api/saved-delivery-details')->assertOk()->assertJsonPath('data', []);
    }

    public function test_merge_recency_dedup_and_account_isolation(): void
    {
        $this->loginAs('flutter-user', ['customer']);
        $this->order(1, 'Example Lane', '2026-12-24 08:00:00');
        $this->order(1, 'example   lane', '2026-12-23 08:00:00');
        $this->order(1, 'Bad pin', '2026-12-27 08:00:00', '123');
        $this->order(2, 'Other account private address', '2026-12-28 08:00:00');
        DB::table('subscriptions')->insert([
            'user_id' => 1, 'customer_name' => 'Example User', 'phone' => '8888888888',
            'delivery_phone' => '9999999999', 'delivery_address' => 'Recent subscription address',
            'delivery_pincode' => '700002', 'created_at' => '2026-12-25 08:00:00',
        ]);
        $response = $this->getJson('/api/saved-delivery-details?user_id=2')
            ->assertOk()->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.delivery_address', 'Recent subscription address')
            ->assertJsonPath('data.0.phone', '9999999999')
            ->assertJsonPath('data.1.delivery_address', 'Example Lane')
            ->assertDontSee('Other account private address');
        $this->assertStringContainsString('no-store', $response->headers->get('Cache-Control'));
    }
}
