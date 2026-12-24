<?php

namespace Tests\Feature;

use App\Services\DeliveryOtpService;
use App\Services\LoginSmsOtpService;
use App\Services\TwoFactorSms;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class TwoFactorOtpIntegrationTest extends TestCase
{
    private const PHONE = '9999999999';
    private string $sentCode = '';

    protected function setUp(): void
    {
        parent::setUp();
        // Deliberately isolated: NEVER migrate or modify the developer's MySQL DB.
        config([
            'database.default' => 'otp_test',
            'database.connections.otp_test' => [
                'driver' => 'sqlite', 'database' => ':memory:', 'prefix' => '',
                'foreign_key_constraints' => true,
            ],
            'cache.default' => 'array',
            'cache.limiter' => 'array',
            'twofactor.api_key' => 'fake-test-key',
            'twofactor.login_template' => 'LOGIN_TEST',
            'twofactor.delivery_template' => 'DELIVERY_TEST',
            'hashing.bcrypt.rounds' => 4,
        ]);
        DB::purge('otp_test');
        Http::preventStrayRequests();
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
    }

    private function fakeAccepted(string $template = 'LOGIN_TEST', string $phone = self::PHONE): void
    {
        Http::fake(function ($request) use ($template, $phone) {
            $this->assertSame('POST', $request->method());
            $this->assertMatchesRegularExpression(
                '/^https:\/\/2factor\.in\/API\/V1\/fake-test-key\/SMS\/' . $phone . '\/[0-9]{6}\/' . $template . '$/D',
                $request->url()
            );
            $parts = explode('/', $request->url());
            $this->sentCode = $parts[count($parts) - 2];
            return Http::response(['Status' => 'Success', 'Details' => 'fake-accepted-id'], 200);
        });
    }

    private function verify(string $purpose, string $code): mixed
    {
        return DB::transaction(fn () => LoginSmsOtpService::consume(self::PHONE, $purpose, $code));
    }

    public function test_real_sms_success_is_not_disclosed_and_consumed_once(): void
    {
        $this->fakeAccepted();
        $response = LoginSmsOtpService::issue(self::PHONE, 'customer', '127.0.0.1');
        $this->assertSame(200, $response->getStatusCode());
        $data = $response->getData(true);
        $this->assertTrue($data['success']);
        $this->assertArrayNotHasKey('dev_otp', $data);
        $this->assertStringNotContainsString($this->sentCode, $response->getContent());
        $row = DB::table('sms_login_otps')->first();
        $this->assertNotSame($this->sentCode, $row->otp_hash);
        $this->assertTrue(Hash::check($this->sentCode, $row->otp_hash));
        $this->assertSame(422, $this->verify('delivery-partner', $this->sentCode)->getStatusCode());
        $this->assertNull($this->verify('customer', $this->sentCode));
        $this->assertSame(422, $this->verify('customer', $this->sentCode)->getStatusCode());
        Http::assertSentCount(1);
    }

    public function test_provider_rejection_fail_closed_and_cooldown(): void
    {
        Http::fake(['https://2factor.in/*' => Http::response(['Status' => 'Error', 'Details' => 'fake-key-or-provider-error'], 200)]);
        $response = LoginSmsOtpService::issue(self::PHONE, 'customer', '127.0.0.1');
        $this->assertSame(503, $response->getStatusCode());
        $this->assertStringNotContainsString('fake-key-or-provider-error', $response->getContent());
        $this->assertNull(DB::table('sms_login_otps')->first()->sent_at);
        $this->assertSame(422, $this->verify('customer', '123456')->getStatusCode());
        $this->assertSame(429, LoginSmsOtpService::issue(self::PHONE, 'customer', '127.0.0.1')->getStatusCode());
        Http::assertSentCount(1);
    }

    public function test_login_otp_expires_or_locks_after_five_wrong_attempts(): void
    {
        $this->fakeAccepted();
        $this->assertSame(200, LoginSmsOtpService::issue(self::PHONE, 'customer', '127.0.0.1')->getStatusCode());
        $wrong = $this->sentCode === '100000' ? '100001' : '100000';
        for ($i = 0; $i < 5; $i++) {
            $this->assertSame($i === 4 ? 429 : 422, $this->verify('customer', $wrong)->getStatusCode());
        }
        $this->assertSame(429, $this->verify('customer', $this->sentCode)->getStatusCode());
        DB::table('sms_login_otps')->update(['attempts' => 0, 'expires_at' => now()->subSecond()]);
        $this->assertSame(422, $this->verify('customer', $this->sentCode)->getStatusCode());
    }

    public function test_missing_credentials_or_delivery_template_never_send(): void
    {
        Http::fake();
        config(['twofactor.api_key' => '']);
        $this->assertSame(503, LoginSmsOtpService::issue(self::PHONE, 'customer', '127.0.0.1')->getStatusCode());
        config(['twofactor.api_key' => 'fake-test-key', 'twofactor.delivery_template' => 'LOGIN_TEST']);
        $this->assertFalse(TwoFactorSms::configured('delivery'));
        $this->assertSame(503, DB::transaction(fn () => DeliveryOtpService::issue('order', 1))->getStatusCode());
        Http::assertNothingSent();
    }

    public function test_order_delivery_code_is_sent_to_booked_phone_and_old_dev_code_denied(): void
    {
        DB::table('orders')->insert(['id' => 1, 'phone' => self::PHONE]);
        DB::table('delivery_otps')->insert([
            'delivery_type' => 'order', 'delivery_id' => 1,
            'code_hash' => Hash::make('123456'), 'attempts' => 0,
            'expires_at' => now()->addMinutes(5),
            'last_requested_at' => now()->subMinutes(2),
        ]);
        $verify = fn ($code) => DB::transaction(fn () => DeliveryOtpService::verify('order', 1, $code));
        $this->assertSame(422, $verify('123456')->getStatusCode());
        $this->fakeAccepted('DELIVERY_TEST');
        $this->assertSame(200, DB::transaction(fn () => DeliveryOtpService::issue('order', 1))->getStatusCode());
        DB::table('orders')->where('id', 1)->update(['phone' => '8888888888']);
        $this->assertSame(422, $verify($this->sentCode)->getStatusCode());
        DB::table('orders')->where('id', 1)->update(['phone' => self::PHONE]);
        $this->assertNull($verify($this->sentCode));
        $this->assertSame(422, $verify($this->sentCode)->getStatusCode());
        Http::assertSentCount(1);
    }

    public function test_subscription_delivery_uses_delivery_phone_not_default_phone(): void
    {
        DB::table('subscriptions')->insert(['id' => 1, 'phone' => '8888888888', 'delivery_phone' => self::PHONE]);
        DB::table('subscription_deliveries')->insert(['id' => 1, 'subscription_id' => 1]);
        $this->fakeAccepted('DELIVERY_TEST');
        $this->assertSame(200, DB::transaction(fn () => DeliveryOtpService::issue('subscription', 1))->getStatusCode());
        $this->assertNull(DB::transaction(fn () => DeliveryOtpService::verify('subscription', 1, $this->sentCode)));
        Http::assertSentCount(1);
    }
}
