<?php

namespace Tests\Feature;

use App\Models\Admin;
use App\Models\FoodItem;
use App\Models\User;
use App\Services\FoodOfferPricing;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Laravel\Sanctum\PersonalAccessToken;
use Tests\TestCase;

class HomePromotionOffersTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        // Isolate all writes from the XAMPP and production databases.
        config([
            'database.default' => 'home_promotion_offers_test',
            'database.connections.home_promotion_offers_test' => ['driver'=>'sqlite', 'database'=>':memory:', 'prefix'=>''],
            'cache.default' => 'array', 'cache.limiter' => 'array',
        ]);
        DB::purge('home_promotion_offers_test');
        Schema::create('food_items', function (Blueprint $t) {
            $t->id(); $t->string('name'); $t->string('category');
            $t->decimal('price',10,2); $t->boolean('is_available'); $t->timestamps();
        });
        (require database_path('migrations/2026_12_20_000001_create_home_promotions_table.php'))->up();
        (require database_path('migrations/2026_12_20_000002_add_food_offers_to_home_promotions_table.php'))->up();
        DB::table('food_items')->insert([
            ['id'=>1,'name'=>'Oats with Fruits','category'=>'Breakfast','price'=>'120.00','is_available'=>true],
            ['id'=>2,'name'=>'Juice','category'=>'Beverages','price'=>'80.00','is_available'=>true],
            ['id'=>3,'name'=>'Soup','category'=>'Dinner','price'=>'90.00','is_available'=>false],
        ]);
        DB::table('home_promotions')->where('id',1)->update([
            'offer_enabled'=>true,
            'food_offers'=>json_encode([['food_item_id'=>1,'offer_price'=>'100.00']]),
            'popular_enabled'=>true,'featured_food_ids'=>json_encode([2]),
        ]);
    }

    private function admin(): void
    {
        $admin=new Admin(['name'=>'Example Administrator']); $admin->id=1;
        $admin->withAccessToken(new PersonalAccessToken(['name'=>'admin','abilities'=>['admin']]));
        $this->actingAs($admin,'sanctum');
    }

    private function settings(): array
    {
        return $this->getJson('/api/admin/home-promotions')->assertOk()->json('data');
    }

    private function save(array $settings, array $changes = [])
    {
        $payload = array_intersect_key($settings,array_flip(['offer_enabled','food_offers','popular_enabled','featured_food_ids']));
        return $this->putJson('/api/admin/home-promotions',array_replace($payload,
            ['expected_revision'=>$settings['revision']],$changes));
    }

    private function assertPrice(string $price): void
    {
        $this->assertSame($price, FoodOfferPricing::customerData(FoodItem::findOrFail(1), FoodOfferPricing::activeOffers())['price']);
        $this->assertEquals(120, FoodItem::findOrFail(1)->price);
    }

    public function test_legacy_offers_are_visible_to_admin_and_customer(): void
    {
        $this->admin();
        $settings=$this->settings();
        $this->assertSame([['food_item_id'=>1,'offer_price'=>'100.00','is_active'=>true]],$settings['food_offers']);
        $this->assertCount(3,$settings['catalogue']);
        $regular=collect($settings['catalogue'])->firstWhere('id',1);
        $this->assertEquals(120,$regular['price']);
        $this->getJson('/api/home-promotions')->assertOk()->assertJsonPath('data.offer_enabled',true)
            ->assertJsonPath('data.offer_items.0.price','100.00')
            ->assertJsonPath('data.popular_items.0.id',2);
        $this->assertPrice('100.00');
    }

    public function test_only_admin_can_manage_offers(): void
    {
        $this->getJson('/api/admin/home-promotions')->assertUnauthorized();
        $this->putJson('/api/admin/home-promotions',[])->assertUnauthorized();
        $user=new User(['name'=>'Example Customer']); $user->id=1;
        $user->withAccessToken(new PersonalAccessToken(['name'=>'flutter-user','abilities'=>['customer']]));
        $this->actingAs($user,'sanctum');
        $this->getJson('/api/admin/home-promotions')->assertForbidden();
        $this->putJson('/api/admin/home-promotions',[])->assertForbidden();
    }

    public function test_deactivate_then_reactivate_retains_offer_and_regular_price(): void
    {
        $this->admin();
        $s=$this->settings();
        $offers=$s['food_offers']; $offers[0]['is_active']=false;
        $this->save($s,['food_offers'=>$offers])->assertOk()->assertJsonPath('data.food_offers.0.is_active',false);
        $this->getJson('/api/home-promotions')->assertJsonPath('data.offer_enabled',false)->assertJsonCount(0,'data.offer_items');
        $this->assertPrice('120.00');
        $s=$this->settings();
        $this->assertSame('100.00',$s['food_offers'][0]['offer_price']);
        $offers[0]['is_active']=true;
        $this->save($s,['food_offers'=>$offers])->assertOk();
        $this->assertPrice('100.00');
        $this->getJson('/api/home-promotions')->assertJsonPath('data.offer_enabled',true);
    }

    public function test_global_pause_reenable_and_remove_preserve_popular_settings(): void
    {
        $this->admin();
        $s=$this->settings();
        $this->save($s,['offer_enabled'=>false])->assertOk()->assertJsonCount(1,'data.food_offers');
        $this->assertPrice('120.00');
        $this->getJson('/api/home-promotions')->assertJsonPath('data.offer_enabled',false);
        $this->save($this->settings(),['offer_enabled'=>true])->assertOk();
        $this->assertPrice('100.00');
        $this->save($this->settings(),['food_offers'=>[]])->assertOk()->assertJsonPath('data.featured_food_ids',[2]);
        $this->assertPrice('120.00');
        $this->getJson('/api/home-promotions')->assertJsonPath('data.offer_enabled',false)
            ->assertJsonPath('data.popular_items.0.id',2)->assertJsonCount(0,'data.offer_items');
    }

    public function test_invalid_price_and_stale_revision_are_rejected(): void
    {
        $this->admin();
        $s=$this->settings();
        $offers=$s['food_offers']; $offers[0]['offer_price']='120.00';
        $this->save($s,['food_offers'=>$offers])->assertUnprocessable();
        $this->save($s,['offer_enabled'=>false])->assertOk();
        $this->save($s,['food_offers'=>[]])->assertStatus(409);
        $this->assertCount(1,$this->settings()['food_offers']);
    }

    public function test_unavailable_offer_can_be_deactivated_and_removed(): void
    {
        $this->admin();
        DB::table('food_items')->where('id',1)->update(['is_available'=>false]);
        $s=$this->settings();
        $this->assertCount(1,$s['food_offers']);
        $this->getJson('/api/home-promotions')->assertJsonPath('data.offer_enabled',false);
        $offers=$s['food_offers']; $offers[0]['is_active']=false;
        $this->save($s,['food_offers'=>$offers])->assertOk();
        $offers[0]['is_active']=true;
        $this->save($this->settings(),['food_offers'=>$offers])->assertUnprocessable();
        unset($offers[0]['is_active']);
        $this->save($this->settings(),['food_offers'=>$offers])->assertOk()->assertJsonPath('data.food_offers.0.is_active',false);
        $this->save($this->settings(),['food_offers'=>[]])->assertOk()->assertJsonCount(0,'data.food_offers');
    }
}
