<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

final class DeliveryPricing
{
    public static function settings(): array
    {
        // Fail closed if the migration has not been run; never silently
        // substitute a free-delivery rule for a failed database read.
        $row = DB::table('delivery_pricing_settings')->where('id', 1)->first();
        abort_unless($row, 503, 'Delivery pricing is temporarily unavailable.');

        return [
            'fee_paise' => (int) $row->fee_paise,
            'free_minimum_paise' => (int) $row->free_minimum_paise,
        ];
    }

    public static function quote(float|string|int $subtotal, ?int $expectedTotal, ?int $expectedFee): array
    {
        $settings = self::settings();
        $subtotalPaise = (int) round((float) $subtotal * 100);
        $feePaise = $subtotalPaise < $settings['free_minimum_paise']
            ? $settings['fee_paise'] : 0;
        $totalPaise = $subtotalPaise + $feePaise;
        if ($subtotalPaise < 0 || $totalPaise > 9999999999) {
            throw ValidationException::withMessages([
                'expected_total_paise' => 'Order amount is outside the supported range.',
            ]);
        }

        // Legacy apps may still order with zero fee. Never silently charge
        // a legacy app that could only display free delivery.
        if ($feePaise > 0 && ($expectedTotal === null || $expectedFee === null)) {
            throw ValidationException::withMessages([
                'expected_total_paise' => 'Please update the app or use the website to review delivery charges before ordering.',
            ]);
        }
        if (($expectedTotal !== null && $expectedTotal !== $totalPaise)
            || ($expectedFee !== null && $expectedFee !== $feePaise)) {
            throw ValidationException::withMessages([
                'expected_total_paise' => 'Prices or delivery charges have changed. Review the updated checkout or refresh your cart before ordering.',
            ]);
        }

        return [
            'delivery_charge' => number_format($feePaise / 100, 2, '.', ''),
            'total_amount' => number_format($totalPaise / 100, 2, '.', ''),
        ];
    }
}
