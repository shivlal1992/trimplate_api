<?php

namespace Tests\Feature;

use App\Models\Admin;
use App\Models\User;
use App\Services\DeliveryPricing;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Laravel\Sanctum\PersonalAccessToken;
use Tests\TestCase;

class DeliveryPricingTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        // Never write to the production or XAMPP database in these tests.
        config([
            'database.default' => 'delivery_pricing_test',
            'database.connections.delivery_pricing_test' => ['driver'=>'sqlite', 'database'=>':memory:', 'prefix'=>''],
            'cache.default' => 'array', 'cache.limiter' => 'array',
        ]);
        DB::purge('delivery_pricing_test');
        Schema::create('orders', function (Blueprint $t) {
            $t->id(); $t->unsignedBigInteger('user_id');
            foreach (['order_number','customer_name','phone','delivery_address','pincode',
                'payment_method','payment_status','status'] as $column) $t->string($column);
            foreach (['subtotal','delivery_charge','total_amount'] as $column) $t->decimal($column,10,2);
            $t->timestamps();
        });
        Schema::create('order_items', function (Blueprint $t) {
            $t->id(); $t->unsignedBigInteger('order_id'); $t->unsignedBigInteger('food_item_id');
            $t->string('food_name'); $t->integer('quantity');
            $t->decimal('price',10,2); $t->decimal('total',10,2); $t->timestamps();
        });
        Schema::create('food_items', function (Blueprint $t) {
            $t->id(); $t->string('name'); $t->decimal('price',10,2); $t->boolean('is_available');
            $t->timestamps();
        });
        Schema::create('subscriptions', function (Blueprint $t) {
            $t->id(); $t->unsignedBigInteger('user_id'); $t->unsignedBigInteger('subscription_plan_id');
            foreach (['menu_type','customer_name','phone','delivery_address','delivery_phone',
                'delivery_pincode','status','payment_status'] as $column) $t->string($column)->nullable();
            $t->date('start_date'); $t->date('end_date'); $t->decimal('total_amount',10,2);
            $t->json('meal_preferences')->nullable(); $t->timestamps();
        });
        Schema::create('subscription_plans', function (Blueprint $t) {
            $t->id(); $t->string('name'); $t->integer('duration_days');
            $t->decimal('price',10,2); $t->boolean('is_active'); $t->timestamps();
        });
        // Include the real promotions schema used by FoodOfferPricing.
        (require database_path('migrations/2026_12_20_000001_create_home_promotions_table.php'))->up();
        (require database_path('migrations/2026_12_20_000002_add_food_offers_to_home_promotions_table.php'))->up();
        (require database_path('migrations/2026_12_27_080000_create_delivery_pricing_settings.php'))->up();
        DB::table('food_items')->insert(['id'=>1,'name'=>'Sample','price'=>'80.00','is_available'=>true]);
        DB::table('subscription_plans')->insert(['id'=>1,'name'=>'Sample plan','duration_days'=>3,'price'=>'299.00','is_active'=>true]);
    }

    private function loginCustomer(): void
    {
        $user = new User(['name'=>'Example Customer']); $user->id=1;
        $user->withAccessToken(new PersonalAccessToken(['name'=>'flutter-user','abilities'=>['customer']]));
        $this->actingAs($user,'sanctum');
    }

    private function setRule(): void
    {
        DB::table('delivery_pricing_settings')->where('id',1)->update(['fee_paise'=>3000,'free_minimum_paise'=>30000]);
    }

    private function address(): array
    {
        return ['customer_name'=>'Example Customer','phone'=>'9999999999','delivery_address'=>'Example Lane','pincode'=>'700001'];
    }

    public function test_default_free_and_public_settings(): void
    {
        $this->getJson('/api/delivery-settings')->assertOk()->assertJsonPath('data.fee_paise',0);
        $this->assertSame('80.00',DeliveryPricing::quote('80.00',null,null)['total_amount']);
    }

    public function test_only_admin_can_change_settings(): void
    {
        $payload=['fee_paise'=>3000,'free_minimum_paise'=>30000];
        $this->putJson('/api/admin/delivery-settings',$payload)->assertUnauthorized();
        $this->loginCustomer();
        $this->putJson('/api/admin/delivery-settings',$payload)->assertForbidden();
        $admin=new Admin(['name'=>'Example Administrator']); $admin->id=1;
        $admin->withAccessToken(new PersonalAccessToken(['name'=>'admin','abilities'=>['admin']]));
        $this->actingAs($admin,'sanctum');
        $this->putJson('/api/admin/delivery-settings',['fee_paise'=>-1,'free_minimum_paise'=>30000])->assertUnprocessable();
        $this->putJson('/api/admin/delivery-settings',$payload)->assertOk()->assertJsonPath('data.fee_paise',3000);
        $this->getJson('/api/delivery-settings')->assertJsonPath('data.free_minimum_paise',30000);
    }

    public function test_threshold_is_inclusive_and_rounded_to_paise(): void
    {
        $this->setRule();
        $this->assertSame('329.99',DeliveryPricing::quote('299.99',32999,3000)['total_amount']);
        $this->assertSame('0.00',DeliveryPricing::quote('300.00',30000,0)['delivery_charge']);
        $this->assertSame('300.01',DeliveryPricing::quote('300.01',30001,0)['total_amount']);
    }

    public function test_food_order_stores_server_calculated_fee_and_total(): void
    {
        $this->setRule(); $this->loginCustomer();
        $payload=$this->address()+['payment_method'=>'cod','items'=>[['food_item_id'=>1,'quantity'=>1]],
            'delivery_charge'=>0,'total_amount'=>1,'expected_total_paise'=>11000,'expected_delivery_charge_paise'=>3000];
        $this->postJson('/api/orders',$payload)->assertCreated()
            ->assertJsonPath('data.delivery_charge','30.00')->assertJsonPath('data.total_amount','110.00');
        $payload['items'][0]['quantity']=4;
        $payload['expected_total_paise']=32000; $payload['expected_delivery_charge_paise']=0;
        $this->postJson('/api/orders',$payload)->assertCreated()
            ->assertJsonPath('data.delivery_charge','0.00')->assertJsonPath('data.total_amount','320.00');
    }

    public function test_stale_quote_and_legacy_nonzero_fee_are_rejected_without_order(): void
    {
        $this->setRule(); $this->loginCustomer();
        $payload=$this->address()+['payment_method'=>'cod','items'=>[['food_item_id'=>1,'quantity'=>1]]];
        $this->postJson('/api/orders',$payload)->assertUnprocessable();
        $this->postJson('/api/orders',$payload+['expected_total_paise'=>8000,'expected_delivery_charge_paise'=>0])->assertUnprocessable();
        $this->assertDatabaseCount('orders',0);
    }

    public function test_discounted_subtotal_determines_delivery_fee(): void
    {
        $this->setRule();
        $this->loginCustomer();
        DB::table('home_promotions')->where('id', 1)->update([
            'offer_enabled' => true,
            'food_offers' => json_encode([['food_item_id' => 1, 'offer_price' => 70]]),
        ]);

        // Four Rs 80 items would qualify for free delivery without the offer.
        // Their discounted Rs 280 subtotal is below the Rs 300 threshold.
        $payload = $this->address() + [
            'payment_method' => 'cod',
            'items' => [['food_item_id' => 1, 'quantity' => 4, 'expected_unit_price' => 70]],
            'expected_total_paise' => 31000,
            'expected_delivery_charge_paise' => 3000,
        ];

        $this->postJson('/api/orders', $payload)->assertCreated()
            ->assertJsonPath('data.subtotal', '280.00')
            ->assertJsonPath('data.delivery_charge', '30.00')
            ->assertJsonPath('data.total_amount', '310.00');
        $this->assertDatabaseHas('orders', [
            'subtotal' => 280, 'delivery_charge' => 30, 'total_amount' => 310,
        ]);
    }

    public function test_subscription_fee_applies_once_and_previous_totals_remain_unchanged(): void
    {
        $this->setRule(); $this->loginCustomer();
        $payload=$this->address()+['subscription_plan_id'=>1,'menu_type'=>'diet','start_date'=>now()->addDay()->toDateString(),
            'expected_total_paise'=>32900,'expected_delivery_charge_paise'=>3000];
        $this->postJson('/api/subscriptions',$payload)->assertCreated()
            ->assertJsonPath('data.delivery_charge','30.00')->assertJsonPath('data.total_amount','329.00');
        DB::table('delivery_pricing_settings')->where('id',1)->update(['fee_paise'=>0]);
        $this->assertDatabaseHas('subscriptions',['total_amount'=>329,'delivery_charge'=>30]);
        $this->postJson('/api/subscriptions',$payload)->assertUnprocessable();
        $this->assertDatabaseCount('subscriptions',1);
    }
}
