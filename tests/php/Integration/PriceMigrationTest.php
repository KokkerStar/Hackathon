<?php

declare(strict_types=1);

namespace Tests\Integration;

use App\Support\Db;
use PDO;
use PHPUnit\Framework\TestCase;

final class PriceMigrationTest extends TestCase
{
    private const DB = 'swapit_test_mig';
    private PDO $pdo;

    protected function setUp(): void
    {
        $admin = Db::connect(null);
        $admin->exec('DROP DATABASE IF EXISTS ' . self::DB);
        $admin->exec('CREATE DATABASE ' . self::DB . ' CHARACTER SET utf8mb4 COLLATE utf8mb4_polish_ci');
        $this->pdo = Db::connect(self::DB);
    }

    protected function tearDown(): void
    {
        Db::connect(null)->exec('DROP DATABASE IF EXISTS ' . self::DB);
    }

    private function apply(string $file): void
    {
        $this->pdo->exec(file_get_contents(dirname(__DIR__, 3) . "/database/migrations/$file"));
    }

    public function testMigrationConvertsExistingPrices(): void
    {
        foreach (['001_schema.sql', '002_login_attempts.sql', '003_swapcoins.sql'] as $f) {
            $this->apply($f);
        }
        $this->pdo->exec('SET FOREIGN_KEY_CHECKS = 0');
        $ins = $this->pdo->prepare(
            "INSERT INTO listings (user_id, type, category_id, title, description, price_type, price_amount, city_id, lat, lng)
             VALUES (1, 'offer', 1, ?, 'Opis', ?, ?, 1, 52.2, 21.0)"
        );
        foreach ([['a', 'fixed', '40.00'], ['b', 'fixed', '12.50'], ['c', 'exchange', null], ['d', 'negotiable', null]] as $row) {
            $ins->execute($row);
        }

        $this->apply('004_prices_sc.sql');

        $rows = $this->pdo->query('SELECT price_amount FROM listings ORDER BY id')->fetchAll(PDO::FETCH_COLUMN);
        $this->assertSame([520, 163, null, null], array_map(static fn ($v) => $v === null ? null : (int) $v, $rows));
        $type = $this->pdo->query(
            "SELECT COLUMN_TYPE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = '" . self::DB . "' AND TABLE_NAME = 'listings' AND COLUMN_NAME = 'price_amount'"
        )->fetchColumn();
        $this->assertSame('int unsigned', strtolower($type));
    }

    public function testMigration007KeepsOnlyFixedOrFreeAndIsIdempotent(): void
    {
        foreach (['001_schema.sql', '002_login_attempts.sql', '003_swapcoins.sql', '004_prices_sc.sql'] as $f) {
            $this->apply($f);
        }
        $this->pdo->exec('SET FOREIGN_KEY_CHECKS = 0');
        $ins = $this->pdo->prepare(
            "INSERT INTO listings (user_id, type, category_id, title, description, price_type, price_amount, city_id, lat, lng, status)
             VALUES (1, 'offer', 1, ?, 'Opis', ?, ?, 1, 52.2, 21.0, ?)"
        );
        foreach ([
            ['neg-amount', 'negotiable', 65, 'active'],
            ['neg-taken', 'negotiable', 130, 'taken'],
            ['neg-null', 'negotiable', null, 'active'],
            ['exch', 'exchange', null, 'active'],
            ['exch-taken', 'exchange', null, 'taken'],
            ['fixed', 'fixed', 520, 'active'],
            ['free', 'free', null, 'active'],
        ] as $row) {
            $ins->execute($row);
        }

        $read = fn (): array => $this->pdo->query('SELECT title, price_type, price_amount, status FROM listings ORDER BY id')->fetchAll(PDO::FETCH_NUM);
        $expected = [
            ['neg-amount', 'fixed', '65', 'active'],
            ['neg-taken', 'fixed', '130', 'taken'],
            ['neg-null', 'negotiable', null, 'closed'],
            ['exch', 'exchange', null, 'closed'],
            ['exch-taken', 'exchange', null, 'closed'],
            ['fixed', 'fixed', '520', 'active'],
            ['free', 'free', null, 'active'],
        ];

        $this->apply('007_only_fixed_or_free.sql');
        $this->assertEquals($expected, $read());

        $this->apply('007_only_fixed_or_free.sql');
        $this->assertEquals($expected, $read(), 'running 007 twice changes nothing');
    }
}
