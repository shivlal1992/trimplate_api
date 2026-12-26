<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        $driver = DB::connection()->getDriverName();

        if ($driver === 'pgsql') {
            // Laravel's PostgreSQL enum columns are varchar columns with CHECK constraints.
            // Drop only the two original enum checks; preserve all rows and other constraints.
            DB::statement(<<<'SQL'
                ALTER TABLE "food_items"
                    DROP CONSTRAINT IF EXISTS "food_items_category_check",
                    DROP CONSTRAINT IF EXISTS "food_items_menu_type_check",
                    ALTER COLUMN "menu_type" DROP NOT NULL,
                    ALTER COLUMN "menu_type" SET DEFAULT 'all'
                SQL);
            return;
        }

        if (in_array($driver, ['mysql', 'mariadb'], true)) {
            // XAMPP can use native MySQL/MariaDB ENUM columns.
            // Widen them to strings without deleting or recoding existing values.
            DB::statement(<<<'SQL'
                ALTER TABLE `food_items`
                    MODIFY COLUMN `category` VARCHAR(255) NOT NULL,
                    MODIFY COLUMN `menu_type` VARCHAR(255) NULL DEFAULT 'all'
                SQL);
            return;
        }

        throw new \RuntimeException(
            'Dynamic food categories migration supports PostgreSQL and MySQL/MariaDB. ' .
            'Review the schema before running it with another database driver.'
        );
    }

    public function down(): void
    {
        // Reintroducing the original enums could reject or truncate newly created values.
        // Roll back the application code if necessary, but keep the widened columns.
        throw new \RuntimeException(
            'This migration is intentionally irreversible to protect custom food categories and menu types.'
        );
    }
};
