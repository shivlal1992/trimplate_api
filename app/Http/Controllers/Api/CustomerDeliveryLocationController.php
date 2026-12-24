<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;

class CustomerDeliveryLocationController extends Controller
{
    public function reverse(Request $request): JsonResponse
    {
        $point = $request->validate([
            'latitude' => ['required', 'numeric', 'between:-90,90'],
            'longitude' => ['required', 'numeric', 'between:-180,180'],
        ]);
        $key = config('delivery_location.geoapify_key');
        if (!is_string($key) || trim($key) === '') {
            return $this->failure('Automatic address lookup is not configured. Please enter your address and PIN code manually.', 503);
        }

        try {
            $response = Http::acceptJson()->connectTimeout(5)->timeout(12)
                ->get('https://api.geoapify.com/v1/geocode/reverse', [
                    'lat' => (float) $point['latitude'],
                    'lon' => (float) $point['longitude'],
                    'format' => 'json',
                    'lang' => 'en',
                    'limit' => 1,
                    'apiKey' => $key,
                ]);
        } catch (\Exception $exception) {
            // Never include the provider URL, API key or coordinates in an error response.
            return $this->failure('Address lookup is temporarily unavailable. Please retry or enter your address manually.', 503);
        }

        if (!$response->successful()) {
            return $this->failure('Address lookup is temporarily unavailable. Please retry or enter your address manually.', 503);
        }
        $result = $response->json('results.0');
        if (!is_array($result) || !is_string($result['formatted'] ?? null) || trim($result['formatted']) === '') {
            return $this->failure('No address found near this location. Please enter your address manually.', 422);
        }
        $pin = (string) ($result['postcode'] ?? '');
        return response()->json([
            'success' => true,
            'data' => [
                'address' => mb_substr(trim($result['formatted']), 0, 1000),
                'pincode' => preg_match('/^[0-9]{6}$/D', $pin) === 1 ? $pin : '',
                'attribution' => mb_substr((string) ($result['datasource']['attribution'] ?? ''), 0, 200),
            ],
        ])->header('Cache-Control', 'no-store');
    }

    private function failure(string $message, int $status): JsonResponse
    {
        return response()->json(['success' => false, 'message' => $message], $status)
            ->header('Cache-Control', 'no-store');
    }
}
