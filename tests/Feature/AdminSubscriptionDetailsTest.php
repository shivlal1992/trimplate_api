<?php

namespace Tests\Feature;

use App\Models\Admin;
use App\Models\User;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AdminSubscriptionDetailsTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        // Never use the user's application database for these fixtures.
        config([
            'database.default' => 'subscription_detail_test',
            'database.connections.subscription_detail_test' => [
                'driver' => 'sqlite',
                'database' => ':memory:',
                'prefix' => '',
                'foreign_key_constraints' => true,
            ],
            'cache.default' => 'array',
            'cache.limiter' => 'array',
        ]);
        DB::purge('subscription_detail_test');

        Schema::create('users', function (Blueprint $t) {
            $t->id();
            $t->string('name');
            $t->string('phone');
            $t->string('email')->nullable();
            $t->string('password')->nullable();
        });
        Schema::create('subscription_plans', function (Blueprint $t) {
            $t->id();
            $t->string('name');
            $t->integer('duration_days');
        });
        Schema::create('subscriptions', function (Blueprint $t) {
            $t->id();
            $t->unsignedBigInteger('user_id');
            $t->unsignedBigInteger('subscription_plan_id');
            $t->string('customer_name')->nullable();
            $t->string('delivery_phone')->nullable();
            $t->string('delivery_address')->nullable();
            $t->string('delivery_pincode')->nullable();
            $t->string('menu_type');
            $t->date('start_date');
            $t->date('end_date');
            $t->decimal('total_amount', 10, 2);
            $t->string('status');
            $t->string('payment_status');
        });
        Schema::create('delivery_partners', function (Blueprint $t) {
            $t->id();
            $t->string('name');
            $t->string('phone');
            $t->boolean('is_active');
            $t->boolean('is_available');
            $t->string('internal_note')->nullable();
        });
        Schema::create('subscription_deliveries', function (Blueprint $t) {
            $t->id();
            $t->unsignedBigInteger('subscription_id');
            $t->date('delivery_date');
            $t->unsignedBigInteger('delivery_partner_id')->nullable();
            $t->string('status');
            $t->string('notes')->nullable();
        });

        DB::table('users')->insert(['id'=>1,'name'=>'Account holder','phone'=>'9000000001','email'=>'fixture@example.test','password'=>'hidden-fixture']);
        DB::table('subscription_plans')->insert(['id'=>1,'name'=>'Trial','duration_days'=>3]);
        DB::table('delivery_partners')->insert(['id'=>1,'name'=>'Test Partner','phone'=>'9000000002','is_active'=>true,'is_available'=>true,'internal_note'=>'private fixture']);
        $subscription = [
            'user_id'=>1,'subscription_plan_id'=>1,'customer_name'=>'Booked Recipient',
            'delivery_phone'=>'9000000003','delivery_address'=>'Test address','delivery_pincode'=>'700001',
            'menu_type'=>'diet','start_date'=>'2026-12-24','end_date'=>'2026-12-26',
            'total_amount'=>299,'status'=>'active','payment_status'=>'pending',
        ];
        DB::table('subscriptions')->insert([
            ['id'=>1] + $subscription,
            ['id'=>2] + $subscription,
        ]);
        DB::table('subscription_deliveries')->insert([
            ['id'=>1,'subscription_id'=>1,'delivery_date'=>'2026-12-24','delivery_partner_id'=>null,'status'=>'pending','notes'=>'private'],
            ['id'=>2,'subscription_id'=>1,'delivery_date'=>'2026-12-25','delivery_partner_id'=>1,'status'=>'delivered','notes'=>null],
            ['id'=>3,'subscription_id'=>2,'delivery_date'=>'2026-12-24','delivery_partner_id'=>1,'status'=>'assigned','notes'=>null],
        ]);
    }

    private function signInAdmin(): void
    {
        Sanctum::actingAs((new Admin())->forceFill(['id'=>1]), ['admin']);
    }

    public function test_admin_can_view_only_the_selected_subscription_schedule(): void
    {
        $this->signInAdmin();
        $response = $this->getJson('/api/admin/subscriptions/1/details')
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.subscription.id', 1)
            ->assertJsonPath('data.subscription.customer_name', 'Booked Recipient')
            ->assertJsonPath('data.subscription.customer_phone', '9000000003')
            ->assertJsonPath('data.subscription.plan_name', 'Trial')
            ->assertJsonPath('data.summary.scheduled', 2)
            ->assertJsonPath('data.summary.unassigned', 1)
            ->assertJsonPath('data.summary.delivered', 1)
            ->assertJsonCount(2, 'data.deliveries.data')
            ->assertJsonPath('data.deliveries.data.1.delivery_partner.name', 'Test Partner');
        $response->assertJsonMissingPath('data.subscription.password')
            ->assertJsonMissingPath('data.deliveries.data.0.notes')
            ->assertJsonMissingPath('data.deliveries.data.1.delivery_partner.internal_note');
        $this->assertSame(3, DB::table('subscription_deliveries')->count());
        $this->assertStringContainsString('no-store', $response->headers->get('Cache-Control') ?? '');
    }

    public function test_missing_subscription_and_invalid_page(): void
    {
        $this->signInAdmin();
        $this->getJson('/api/admin/subscriptions/999/details')->assertNotFound();
        $this->getJson('/api/admin/subscriptions/1/details?page=0')->assertUnprocessable();
    }

    public function test_customer_cannot_access_admin_subscription_details(): void
    {
        Sanctum::actingAs((new User())->forceFill(['id'=>1]), ['customer']);
        $this->getJson('/api/admin/subscriptions/1/details')->assertForbidden();
    }

    public function test_unauthenticated_request_is_rejected(): void
    {
        $this->getJson('/api/admin/subscriptions/1/details')->assertUnauthorized();
    }
}
