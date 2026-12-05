<?php

declare(strict_types=1);

namespace Tests\Integration;

use App\Support\Db;
use PDO;
use PHPUnit\Framework\TestCase;

/** 005_sc_backfill.sql on a database that already had users and takeovers before Swapcoins. */
final class BackfillMigrationTest extends TestCase
{
    private const DB = 'swapit_test_mig2';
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

    /** @return array<int, array<string, mixed>> */
    private function rows(string $sql): array
    {
        return $this->pdo->query($sql)->fetchAll(PDO::FETCH_ASSOC);
    }

    public function testBackfillCreditsOldUsersAndClosesOldTakeovers(): void
    {
        // An "old" database: users and takeovers exist before the Swapcoins migrations.
        foreach (['001_schema.sql', '002_login_attempts.sql'] as $f) {
            $this->apply($f);
        }
        $this->pdo->exec('SET FOREIGN_KEY_CHECKS = 0');
        $this->pdo->exec("INSERT INTO users (id, email, password_hash, display_name) VALUES
            (1, 'old1@x.test', 'x', 'Stary 1'), (2, 'old2@x.test', 'x', 'Stary 2'), (3, 'new@x.test', 'x', 'Nowy')");
        $this->pdo->exec("INSERT INTO listings (id, user_id, type, category_id, title, description, price_type, price_amount, city_id, lat, lng, status)
            VALUES (1, 1, 'offer', 1, 'Stara oferta', 'Opis', 'fixed', 40.00, 1, 52.2, 21.0, 'taken'),
                   (2, 2, 'need', 1, 'Stara potrzeba', 'Opis', 'free', NULL, 1, 52.2, 21.0, 'taken')");
        $this->pdo->exec("INSERT INTO takeovers (listing_id, user_id, created_at) VALUES
            (1, 2, '2026-11-01 10:00:00'), (2, 1, '2026-11-02 11:00:00')");
        foreach (['003_swapcoins.sql', '004_prices_sc.sql'] as $f) {
            $this->apply($f);
        }
        // User 3 registered after 003 went live: already has the bonus and one listing reward.
        $this->pdo->exec("UPDATE users SET sc_balance = 105 WHERE id = 3");
        $this->pdo->exec("INSERT INTO sc_transactions (user_id, amount, balance_after, kind, description) VALUES
            (3, 100, 100, 'signup_bonus', 'Bonus powitalny za założenie konta'),
            (3, 5, 105, 'listing_reward', 'Za wystawienie ogłoszenia „x”')");

        $this->apply('005_sc_backfill.sql');

        $balances = array_map('intval', $this->pdo->query('SELECT sc_balance FROM users ORDER BY id')->fetchAll(PDO::FETCH_COLUMN));
        $this->assertSame([100, 100, 105], $balances);
        $this->assertSame(
            [
                ['user_id' => 1, 'amount' => 100, 'balance_after' => 100, 'kind' => 'signup_bonus', 'description' => 'Bonus powitalny za założenie konta'],
                ['user_id' => 2, 'amount' => 100, 'balance_after' => 100, 'kind' => 'signup_bonus', 'description' => 'Bonus powitalny za założenie konta'],
            ],
            array_map(
                static fn ($r) => ['user_id' => (int) $r['user_id'], 'amount' => (int) $r['amount'], 'balance_after' => (int) $r['balance_after'], 'kind' => $r['kind'], 'description' => $r['description']],
                $this->rows('SELECT user_id, amount, balance_after, kind, description FROM sc_transactions WHERE user_id IN (1, 2) ORDER BY user_id')
            )
        );
        // Old takeovers are closed at their own creation time; no money moves for them.
        $this->assertSame(
            [['listing_id' => 1, 'completed_at' => '2026-11-01 10:00:00'], ['listing_id' => 2, 'completed_at' => '2026-11-02 11:00:00']],
            array_map(static fn ($r) => ['listing_id' => (int) $r['listing_id'], 'completed_at' => $r['completed_at']], $this->rows('SELECT listing_id, completed_at FROM takeovers ORDER BY listing_id'))
        );
        $this->assertSame(0, (int) $this->pdo->query("SELECT COUNT(*) FROM sc_transactions WHERE kind IN ('order_payment', 'order_earning', 'completion_bonus')")->fetchColumn());
        $this->assertLedgerConsistent();

        // Running it again changes nothing.
        $before = $this->rows('SELECT user_id, SUM(amount) s, COUNT(*) c FROM sc_transactions GROUP BY user_id ORDER BY user_id');
        $this->apply('005_sc_backfill.sql');
        $this->assertSame($before, $this->rows('SELECT user_id, SUM(amount) s, COUNT(*) c FROM sc_transactions GROUP BY user_id ORDER BY user_id'));
        $this->assertSame([100, 100, 105], array_map('intval', $this->pdo->query('SELECT sc_balance FROM users ORDER BY id')->fetchAll(PDO::FETCH_COLUMN)));
        $this->assertLedgerConsistent();
    }

    public function testNoOpOnFreshDatabase(): void
    {
        foreach (['001_schema.sql', '002_login_attempts.sql', '003_swapcoins.sql', '004_prices_sc.sql', '005_sc_backfill.sql'] as $f) {
            $this->apply($f);
        }
        $this->assertSame(0, (int) $this->pdo->query('SELECT COUNT(*) FROM sc_transactions')->fetchColumn());
        $this->assertSame(0, (int) $this->pdo->query('SELECT COUNT(*) FROM takeovers')->fetchColumn());
    }

    private function assertLedgerConsistent(): void
    {
        $this->assertSame([], $this->rows(
            'SELECT u.id FROM users u WHERE u.sc_balance <> (SELECT COALESCE(SUM(amount), 0) FROM sc_transactions t WHERE t.user_id = u.id)'
        ));
        $this->assertSame([], $this->rows(
            'SELECT id FROM (SELECT id, balance_after, SUM(amount) OVER (PARTITION BY user_id ORDER BY id) AS running FROM sc_transactions) x WHERE balance_after <> running'
        ));
    }
}
