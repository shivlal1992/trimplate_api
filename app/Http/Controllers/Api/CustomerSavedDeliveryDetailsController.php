<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\PersonalAccessToken;

class CustomerSavedDeliveryDetailsController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $token = $user instanceof User ? $user->currentAccessToken() : null;

        // The same customer-token boundary used by customer tracking.
        // Never accept a user id supplied by the client.
        abort_unless(
            $user instanceof User
            && $token instanceof PersonalAccessToken
            && $token->name === 'flutter-user'
            && !in_array('delivery-partner', $token->abilities ?? [], true),
            403
        );

        $recent = [];
        foreach (['orders' => 'order', 'subscriptions' => 'subscription'] as $table => $source) {
            $rows = DB::table($table)
                ->where('user_id', $user->id)
                ->whereNotNull('delivery_address')
                ->where('delivery_address', '<>', '')
                ->orderByDesc('created_at')
                ->orderByDesc('id')
                ->limit(50)
                ->get();

            foreach ($rows as $row) {
                // Older subscription records may have only delivery_phone or
                // lack a recipient name. Use the owner's profile as a fallback.
                $name = trim((string) ($row->customer_name ?? $user->name ?? ''));
                $phone = $source === 'subscription'
                    ? trim((string) (($row->delivery_phone ?? '') ?: ($row->phone ?? '') ?: ($user->phone ?? '')))
                    : trim((string) ($row->phone ?? ''));
                $address = trim((string) ($row->delivery_address ?? ''));
                $pin = trim((string) ($source === 'subscription' ? ($row->delivery_pincode ?? '') : ($row->pincode ?? '')));

                if ($name === '' || mb_strlen($name) > 150 || $address === '' || mb_strlen($address) > 1000
                    || !preg_match('/^[6-9][0-9]{9}$/D', $phone) || !preg_match('/^[0-9]{6}$/D', $pin)) {
                    continue;
                }

                $recent[] = [
                    'customer_name' => $name,
                    'phone' => $phone,
                    'delivery_address' => $address,
                    'pincode' => $pin,
                    'source' => $source,
                    'last_used_at' => (string) $row->created_at,
                    '_id' => (int) $row->id,
                ];
            }
        }

        usort($recent, static fn (array $a, array $b): int =>
            strcmp($b['last_used_at'], $a['last_used_at'])
            ?: strcmp($a['source'], $b['source'])
            ?: ($b['_id'] <=> $a['_id'])
        );

        $seen = [];
        $addresses = [];
        foreach ($recent as $item) {
            // Deduplicate identical recipient/address pairs independently of
            // casing and extra whitespace. Keep the most recent spelling.
            $normalized = array_map(static fn (string $value): string =>
                mb_strtolower(preg_replace('/\s+/u', ' ', $value) ?? $value),
                [$item['customer_name'], $item['phone'], $item['delivery_address'], $item['pincode']]
            );
            $key = hash('sha256', json_encode($normalized, JSON_INVALID_UTF8_SUBSTITUTE));
            if (isset($seen[$key])) {
                continue;
            }
            $seen[$key] = true;
            unset($item['_id']);
            $addresses[] = $item;
            if (count($addresses) === 5) {
                break;
            }
        }

        return response()->json(['success' => true, 'data' => $addresses])
            ->header('Cache-Control', 'private, no-store');
    }
}
