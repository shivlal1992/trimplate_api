<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\DeliveryPartner;
use App\Models\DeliveryPartnerLocation;
use App\Models\Order;
use App\Models\SubscriptionDelivery;
use App\Models\User;
use App\Services\CustomerDeliveryTrackingService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Laravel\Sanctum\PersonalAccessToken;

class DeliveryPartnerLocationController extends Controller
{
    private function partner(Request $request): DeliveryPartner
    {
        $user = $request->user();
        $token = $user?->currentAccessToken();

        abort_unless(
            $user instanceof User &&
            $token instanceof PersonalAccessToken &&
            $token->name === 'flutter-delivery-partner' &&
            in_array(
                'delivery-partner',
                $token->abilities ?? [],
                true
            ),
            403
        );

        return DeliveryPartner::where('user_id', $user->id)
            ->where('phone', $user->phone)
            ->where('is_active', true)
            ->firstOrFail();
    }

    private function active(DeliveryPartner $partner): bool
    {
        return $partner->is_active &&
            $partner->is_available &&
            (
                Order::where('delivery_partner_id', $partner->id)
                    ->where('status', 'out_for_delivery')
                    ->exists()
                ||
                SubscriptionDelivery::where(
                    'delivery_partner_id',
                    $partner->id
                )
                    ->where('status', 'out_for_delivery')
                    ->exists()
            );
    }

    private function tokenValid(
        DeliveryPartner $partner,
        DeliveryPartnerLocation $location
    ): bool {
        $token = PersonalAccessToken::find($location->token_id);
        $expiration = config('sanctum.expiration');

        return $token &&
            $partner->user_id &&
            (int) $token->tokenable_id === (int) $partner->user_id &&
            $token->tokenable_type === (new User())->getMorphClass() &&
            $token->name === 'flutter-delivery-partner' &&
            in_array('delivery-partner', $token->abilities ?? [], true) &&
            (!$token->expires_at || $token->expires_at->isFuture()) &&
            (!$expiration ||
                $token->created_at->gt(now()->subMinutes($expiration)));
    }

    private function state(DeliveryPartner $partner): array
    {
        $location = DeliveryPartnerLocation::where(
            'delivery_partner_id',
            $partner->id
        )->first();

        $enabled = $location &&
            $this->active($partner) &&
            $this->tokenValid($partner, $location);

        $live = $enabled &&
            $location->received_at &&
            $location->received_at->gte(now()->subSeconds(90)) &&
            $location->latitude !== null &&
            $location->longitude !== null;

        $customerSharing = $enabled &&
            $location->share_with_customer &&
            CustomerDeliveryTrackingService::eligible(
                $partner->id,
                $location->customer_delivery_type,
                $location->customer_delivery_id
            );

        return [
            'delivery_partner_id' => $partner->id,
            'name' => $partner->name,
            'is_available' => $partner->is_available,

            'tracking_status' => $live
                ? 'live'
                : ($enabled ? 'waiting_or_stale' : 'stopped'),

            'share_with_customer' => (bool) $customerSharing,

            'customer_delivery_type' => $customerSharing
                ? $location->customer_delivery_type
                : null,

            'customer_delivery_id' => $customerSharing
                ? $location->customer_delivery_id
                : null,

            'location' => $live ? [
                'latitude' => $location->latitude,
                'longitude' => $location->longitude,
                'accuracy' => $location->accuracy,
                'speed' => $location->speed,
                'heading' => $location->heading,
                'received_at' => $location->received_at,
            ] : null,
        ];
    }

    public function status(Request $request)
    {
        $partner = $this->partner($request);

        return response()->json([
            'success' => true,
            'data' => $this->state($partner),
        ])->header('Cache-Control', 'no-store');
    }

    public function start(Request $request)
    {
        $partner = $this->partner($request);

        $data = $request->validate([
            'share_with_customer' => 'sometimes|boolean',

            'customer_delivery_type' =>
                'required_if:share_with_customer,true|nullable|in:order,subscription',

            'customer_delivery_id' =>
                'required_if:share_with_customer,true|nullable|integer|min:1',
        ]);

        return DB::transaction(function () use (
            $partner,
            $request,
            $data
        ) {
            $partner = DeliveryPartner::whereKey($partner->id)
                ->lockForUpdate()
                ->firstOrFail();

            abort_unless(
                $this->active($partner),
                422,
                'Go online and start an assigned delivery first.'
            );

            $share = $request->boolean('share_with_customer');

            $type = $share
                ? ($data['customer_delivery_type'] ?? null)
                : null;

            $id = $share
                ? ($data['customer_delivery_id'] ?? null)
                : null;

            if ($share) {
                abort_unless(
                    CustomerDeliveryTrackingService::eligible(
                        $partner->id,
                        $type,
                        $id
                    ),
                    422,
                    'Customer sharing requires exactly one active out-for-delivery assignment.'
                );
            }

            $session = (string) Str::uuid();

            $location = DeliveryPartnerLocation::updateOrCreate(
                ['delivery_partner_id' => $partner->id],
                [
                    'token_id' => $request->user()
                        ->currentAccessToken()->id,

                    'session_id' => $session,
                    'latitude' => null,
                    'longitude' => null,
                    'accuracy' => null,
                    'speed' => null,
                    'heading' => null,
                    'received_at' => null,
                    'share_with_customer' => $share,
                    'customer_delivery_type' => $type,
                    'customer_delivery_id' => $id,
                ]
            );

            return response()->json([
                'success' => true,
                'message' => $share
                    ? 'Customer location sharing started.'
                    : 'Admin location sharing started.',

                'data' => [
                    'session_id' => $session,
                    'update_interval_seconds' => 15,
                    'share_with_customer' =>
                        (bool) $location->share_with_customer,
                    'customer_delivery_type' =>
                        $location->customer_delivery_type,
                    'customer_delivery_id' =>
                        $location->customer_delivery_id,
                ],
            ])->header('Cache-Control', 'no-store');

        }, 3);
    }

    public function update(Request $request)
    {
        $partner = $this->partner($request);

        $data = $request->validate([
            'session_id' => 'required|uuid',
            'latitude' => 'required|numeric|between:-90,90',
            'longitude' => 'required|numeric|between:-180,180',
            'accuracy' => 'nullable|numeric|between:0,10000',
            'speed' => 'nullable|numeric|between:0,150',
            'heading' => 'nullable|numeric|between:0,360',
        ]);

        return DB::transaction(function () use (
            $partner,
            $request,
            $data
        ) {
            $partner = DeliveryPartner::whereKey($partner->id)
                ->lockForUpdate()
                ->firstOrFail();

            $location = DeliveryPartnerLocation::where(
                'delivery_partner_id',
                $partner->id
            )->first();

            abort_unless(
                $location &&
                $location->session_id === $data['session_id'] &&
                (int) $location->token_id ===
                    (int) $request->user()->currentAccessToken()->id,
                409,
                'Start a new tracking session.'
            );

            if (
                !$this->active($partner) ||
                !$this->tokenValid($partner, $location)
            ) {
                $location->delete();

                return response()->json([
                    'success' => false,
                    'message' =>
                        'Tracking stopped. No active delivery or session.',
                ], 409);
            }

            $lastActivity = $location->received_at
                ?? $location->updated_at;

            if (
                !$lastActivity ||
                $lastActivity->lt(now()->subSeconds(90))
            ) {
                $location->delete();

                return response()->json([
                    'success' => false,
                    'message' =>
                        'Tracking session expired. Start again.',
                ], 409);
            }

            if (
                $location->share_with_customer &&
                !CustomerDeliveryTrackingService::eligible(
                    $partner->id,
                    $location->customer_delivery_type,
                    $location->customer_delivery_id
                )
            ) {
                $location->delete();

                return response()->json([
                    'success' => false,
                    'message' =>
                        'Selected delivery changed. Start a new tracking session.',
                ], 409);
            }

            // Remove session ID from the GPS update payload.
            unset($data['session_id']);

            // Save actual GPS coordinates and last update time.
            $location->update([
                'latitude' => $data['latitude'],
                'longitude' => $data['longitude'],
                'accuracy' => $data['accuracy'] ?? null,
                'speed' => $data['speed'] ?? null,
                'heading' => $data['heading'] ?? null,
                'received_at' => now(),
            ]);

            return response()->json([
                'success' => true,
                'data' => $this->state($partner),
            ])->header('Cache-Control', 'no-store');

        }, 3);
    }

    public function stop(Request $request)
    {
        $partner = $this->partner($request);

        $data = $request->validate([
            'session_id' => 'required|uuid',
        ]);

        DB::transaction(function () use (
            $partner,
            $request,
            $data
        ) {
            DeliveryPartner::whereKey($partner->id)
                ->lockForUpdate()
                ->firstOrFail();

            DeliveryPartnerLocation::where(
                'delivery_partner_id',
                $partner->id
            )
                ->where(
                    'token_id',
                    $request->user()->currentAccessToken()->id
                )
                ->where('session_id', $data['session_id'])
                ->delete();

        }, 3);

        return response()->json([
            'success' => true,
            'message' => 'Tracking stopped.',
        ]);
    }

    public function adminIndex(Request $request)
    {
        $partners = DeliveryPartner::where('is_active', true)
            ->orderBy('id')
            ->paginate(100);

        $partners->through(
            fn ($partner) => $this->state($partner)
        );

        return response()->json([
            'success' => true,
            'data' => $partners,
        ])->header('Cache-Control', 'no-store');
    }

    public function adminShow(DeliveryPartner $deliveryPartner)
    {
        return response()->json([
            'success' => true,
            'data' => $this->state($deliveryPartner),
        ])->header('Cache-Control', 'no-store');
    }
}
