<?php

namespace Database\Seeders;

use App\Models\Admin;
use Illuminate\Database\Seeder;
use RuntimeException;

class AdminSeeder extends Seeder
{
    public function run(): void
    {
        $email = config('trimplate.admin_email');
        $password = config('trimplate.admin_password');

        if (!$email || !$password) {
            throw new RuntimeException(
                'Configure the admin email and password in .env.'
            );
        }

        Admin::updateOrCreate(
            ['email' => $email],
            [
                'name' => 'TrimPlate Admin',
                'password' => $password,
            ]
        );
    }
}
