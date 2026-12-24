<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Support\Facades\Http;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class CustomerDeliveryLocationTest extends TestCase
{
    private function signIn(): void
    {
        $user = new User();
        $user->id = 123;
        Sanctum::actingAs($user);
    }

    public function test_guest_cannot_request_address_lookup(): void
    {
        Http::fake();
        $this->postJson('/api/delivery-location/reverse', [
            'latitude' => 22.5, 'longitude' => 88.3,
        ])->assertUnauthorized();
        Http::assertNothingSent();
    }

    public function test_invalid_coordinates_are_rejected(): void
    {
        $this->signIn();
        Http::fake();
        $this->postJson('/api/delivery-location/reverse', [
            'latitude' => 91, 'longitude' => 88.3,
        ])->assertUnprocessable()->assertJsonValidationErrors('latitude');
        Http::assertNothingSent();
    }

    public function test_missing_key_has_manual_fallback(): void
    {
        $this->signIn();
        config(['delivery_location.geoapify_key' => null]);
        Http::fake();
        $this->postJson('/api/delivery-location/reverse', [
            'latitude' => 22.5, 'longitude' => 88.3,
        ])->assertStatus(503)->assertJsonPath('success', false);
        Http::assertNothingSent();
    }

    public function test_address_and_pin_are_returned_from_mock_provider(): void
    {
        $this->signIn();
        config(['delivery_location.geoapify_key' => 'test-key']);
        Http::fake(['https://api.geoapify.com/v1/geocode/reverse*' => Http::response([
            'results' => [[
                'formatted' => 'Sample Street, Kolkata, India',
                'postcode' => '700001',
                'datasource' => ['attribution' => 'Sample data'],
            ]],
        ], 200)]);
        $this->postJson('/api/delivery-location/reverse', [
            'latitude' => 22.5, 'longitude' => 88.3,
        ])->assertOk()->assertJsonPath('data.address', 'Sample Street, Kolkata, India')
            ->assertJsonPath('data.pincode', '700001');
        Http::assertSentCount(1);
    }

    public function test_missing_postcode_is_not_invented(): void
    {
        $this->signIn();
        config(['delivery_location.geoapify_key' => 'test-key']);
        Http::fake(['https://api.geoapify.com/v1/geocode/reverse*' => Http::response([
            'results' => [['formatted' => 'Sample Street', 'postcode' => '123']],
        ])]);
        $this->postJson('/api/delivery-location/reverse', [
            'latitude' => 22.5, 'longitude' => 88.3,
        ])->assertOk()->assertJsonPath('data.pincode', '');
    }

    public function test_provider_error_does_not_expose_key_or_response(): void
    {
        $this->signIn();
        config(['delivery_location.geoapify_key' => 'fake-private-key']);
        Http::fake(['https://api.geoapify.com/v1/geocode/reverse*' =>
            Http::response(['message' => 'fake-private-key'], 403)]);
        $this->postJson('/api/delivery-location/reverse', [
            'latitude' => 22.5, 'longitude' => 88.3,
        ])->assertStatus(503)->assertDontSee('fake-private-key');
    }
}
