<?php

namespace Tests\Feature;

use App\Services\LoginSmsOtpService;
use App\Services\DeliveryOtpService;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class CustomerOtpResendCooldownTest extends TestCase
{
    private const PHONE = '9999999999';

    protected function setUp(): void
    {
        parent::setUp();
        config([
            'database.default' => 'resend_test',
            'database.connections.resend_test' => [
                'driver' => 'sqlite', 'database' => ':memory:', 'prefix' => '',
            ],
            'cache.default' => 'array',
            'cache.limiter' => 'array',
            'twofactor.api_key' => 'fake-test-key',
            'twofactor.login_template' => 'LOGIN_TEST',
            'twofactor.delivery_template' => 'DELIVERY_TEST',
            'hashing.bcrypt.rounds' => 4,
        ]);
        DB::purge('resend_test');
        (require database_path('migrations/2026_11_23_000001_create_delivery_otps_table.php'))->up();
        (require database_path('migrations/2026_12_20_190000_create_sms_login_otps_table.php'))->up();
        Schema::create('orders', function (Blueprint $table) {
            $table->id();
            $table->string('phone');
        });
        Schema::create('subscriptions', function (Blueprint $table) {
            $table->id();
            $table->string('phone');
            $table->string('delivery_phone')->nullable();
        });
        Schema::create('subscription_deliveries', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('subscription_id');
        });
        Http::preventStrayRequests();
        Http::fake(['https://2factor.in/*' => Http::response([
            'Status' => 'Success', 'Details' => 'fake-session-id',
        ], 200)]);
        $this->travelTo(now()->startOfSecond());
    }

    private function issue(string $purpose)
    {
        return LoginSmsOtpService::issue(self::PHONE, $purpose, '127.0.0.1');
    }

    public function test_customer_resend_at_thirty_seconds_and_not_before(): void
    {
        $start = now();
        $first = $this->issue('customer');
        $this->assertSame(200, $first->getStatusCode());
        $this->assertSame(30, $first->getData(true)['resend_after_seconds']);

        $this->travelTo($start->copy()->addSeconds(29));
        $early = $this->issue('customer');
        $this->assertSame(429, $early->getStatusCode());
        $this->assertSame(1, $early->getData(true)['retry_after_seconds']);
        Http::assertSentCount(1);

        $this->travelTo($start->copy()->addSeconds(30));
        $resent = $this->issue('customer');
        $this->assertSame(200, $resent->getStatusCode());
        $this->assertSame(30, $resent->getData(true)['resend_after_seconds']);
        $this->assertSame(429, $this->issue('customer')->getStatusCode());
        Http::assertSentCount(2);
    }

    public function test_partner_resend_at_thirty_seconds_and_not_before(): void
    {
        $start = now();
        $first = $this->issue('delivery-partner');
        $this->assertSame(200, $first->getStatusCode());
        $this->assertSame(30, $first->getData(true)['resend_after_seconds']);

        $this->travelTo($start->copy()->addSeconds(29));
        $early = $this->issue('delivery-partner');
        $this->assertSame(429, $early->getStatusCode());
        $this->assertSame(1, $early->getData(true)['retry_after_seconds']);
        Http::assertSentCount(1);

        $this->travelTo($start->copy()->addSeconds(30));
        $this->assertSame(200, $this->issue('delivery-partner')->getStatusCode());
        Http::assertSentCount(2);
    }

    public function test_order_delivery_resend_at_thirty_seconds(): void
    {
        DB::table('orders')->insert(['id' => 1, 'phone' => self::PHONE]);
        $this->assertDeliveryCooldown('order');
    }

    public function test_subscription_delivery_resend_at_thirty_seconds(): void
    {
        DB::table('subscriptions')->insert([
            'id' => 1, 'phone' => '8888888888', 'delivery_phone' => self::PHONE,
        ]);
        DB::table('subscription_deliveries')->insert(['id' => 1, 'subscription_id' => 1]);
        $this->assertDeliveryCooldown('subscription');
    }

    private function assertDeliveryCooldown(string $type): void
    {
        $start = now();
        $send = fn () => DB::transaction(fn () => DeliveryOtpService::issue($type, 1));
        $first = $send();
        $this->assertSame(200, $first->getStatusCode());
        $this->assertSame(30, $first->getData(true)['resend_after_seconds']);
        $this->travelTo($start->copy()->addSeconds(29));
        $early = $send();
        $this->assertSame(429, $early->getStatusCode());
        $this->assertSame(1, $early->getData(true)['retry_after_seconds']);
        Http::assertSentCount(1);
        $this->travelTo($start->copy()->addSeconds(30));
        $this->assertSame(200, $send()->getStatusCode());
        Http::assertSentCount(2);
    }

    public function test_customer_sms_budget_is_preserved(): void
    {
        $start = now();
        for ($i = 0; $i < 3; $i++) {
            $this->travelTo($start->copy()->addSeconds(30 * $i));
            $this->assertSame(200, $this->issue('customer')->getStatusCode());
        }
        $this->travelTo($start->copy()->addSeconds(90));
        $this->assertSame(429, $this->issue('customer')->getStatusCode());
        Http::assertSentCount(3);
    }
}
