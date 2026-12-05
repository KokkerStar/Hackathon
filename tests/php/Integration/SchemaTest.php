<?php

declare(strict_types=1);

namespace Tests\Integration;

use App\Support\Db;
use PDO;
use PDOException;
use PHPUnit\Framework\TestCase;

final class SchemaTest extends TestCase
{
    private static PDO $pdo;

    public static function setUpBeforeClass(): void
    {
        $cmd = escapeshellarg(PHP_BINARY) . ' ' . escapeshellarg(dirname(__DIR__, 3) . '/database/migrate.php')
            . ' --fresh --seed --db=swapit_test 2>&1';
        exec($cmd, $out, $code);
        self::assertSame(0, $code, implode("\n", $out));
        Db::reset();
        self::$pdo = Db::connection();
    }

    protected function setUp(): void
    {
        self::$pdo->beginTransaction();
    }

    protected function tearDown(): void
    {
        self::$pdo->rollBack();
    }

    public function testTablesExist(): void
    {
        $tables = self::$pdo->query('SHOW TABLES')->fetchAll(PDO::FETCH_COLUMN);
        foreach (['users', 'categories', 'cities', 'listings', 'votes', 'takeovers'] as $t) {
            $this->assertContains($t, $tables);
        }
    }

    public function testVoteValueMustBePlusMinusOne(): void
    {
        $this->expectException(PDOException::class);
        self::$pdo->exec('INSERT INTO votes (user_id, listing_id, value) VALUES (1, 1, 2)');
    }

    public function testFixedPriceRequiresAmount(): void
    {
        $this->expectException(PDOException::class);
        $this->insertListing("'fixed'", 'NULL');
    }

    public function testScoreIsUpvotesMinusDownvotes(): void
    {
        $this->insertListing("'free'", 'NULL', 5, 7);
        $id = (int) self::$pdo->lastInsertId();
        $score = self::$pdo->query("SELECT score FROM listings WHERE id = $id")->fetch()['score'];
        $this->assertSame(-2, (int) $score);
    }

    public function testListingCanBeTakenOverOnlyOnce(): void
    {
        $this->insertListing("'free'", 'NULL');
        $id = (int) self::$pdo->lastInsertId();
        self::$pdo->exec("INSERT INTO takeovers (listing_id, user_id) VALUES ($id, 1)");
        $this->expectException(PDOException::class);
        self::$pdo->exec("INSERT INTO takeovers (listing_id, user_id) VALUES ($id, 2)");
    }

    public function testSwapcoinSchema(): void
    {
        $col = fn (string $t, string $c) => self::$pdo->query(
            "SELECT * FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = '$t' AND COLUMN_NAME = '$c'"
        )->fetch();
        $this->assertSame('0', $col('users', 'sc_balance')['COLUMN_DEFAULT']);
        $this->assertSame('YES', $col('users', 'referral_code')['IS_NULLABLE']);
        $this->assertSame('UNI', $col('users', 'referral_code')['COLUMN_KEY']);
        foreach (['referred_by', 'referral_rewarded_at', 'bio'] as $c) {
            $this->assertNotFalse($col('users', $c), $c);
        }
        $this->assertNotFalse($col('takeovers', 'completed_at'));
        $tables = self::$pdo->query('SHOW TABLES')->fetchAll(PDO::FETCH_COLUMN);
        $this->assertContains('sc_transactions', $tables);
        $this->assertContains('quest_claims', $tables);

        $this->expectException(PDOException::class);
        self::$pdo->exec("INSERT INTO users (email, password_hash, display_name, sc_balance) VALUES ('neg@example.com', 'x', 'Neg', -1)");
    }

    public function testDemoDataIsSeeded(): void
    {
        $count = fn (string $t) => (int) self::$pdo->query("SELECT COUNT(*) c FROM $t")->fetch()['c'];
        $this->assertSame(12, $count('categories'));
        $this->assertSame(10, $count('users'));
        $this->assertSame(60, $count('listings'));
        $this->assertSame(5, $count('takeovers'));
        $this->assertSame(1, (int) self::$pdo->query("SELECT COUNT(*) c FROM listings WHERE title LIKE '%Źdźbło%'")->fetch()['c']);
    }

    public function testDemoLedgerIsConsistent(): void
    {
        $q = fn (string $sql) => self::$pdo->query($sql)->fetchAll(PDO::FETCH_ASSOC);
        $this->assertSame([], $q(
            'SELECT u.id FROM users u WHERE u.sc_balance <> (SELECT COALESCE(SUM(amount), 0) FROM sc_transactions t WHERE t.user_id = u.id)'
        ), 'sc_balance must equal the sum of the ledger');
        $this->assertSame([], $q(
            "SELECT u.id FROM users u WHERE NOT EXISTS (SELECT 1 FROM sc_transactions t WHERE t.user_id = u.id AND t.kind = 'signup_bonus')"
        ), 'every user has a signup bonus');
        // balance_after is a correct running balance (and never negative).
        $this->assertSame([], $q(
            'SELECT id FROM (SELECT id, balance_after, SUM(amount) OVER (PARTITION BY user_id ORDER BY id) AS running FROM sc_transactions) x
             WHERE balance_after <> running'
        ));
        foreach (['order_payment', 'order_earning', 'quest_reward', 'referral_bonus'] as $kind) {
            $this->assertGreaterThan(0, (int) $q("SELECT COUNT(*) c FROM sc_transactions WHERE kind = '$kind'")[0]['c'], $kind);
        }
        // v2: no SC for listings and no completion bonus; every referral bonus is 150 SC.
        foreach (['listing_reward', 'completion_bonus'] as $kind) {
            $this->assertSame(0, (int) $q("SELECT COUNT(*) c FROM sc_transactions WHERE kind = '$kind'")[0]['c'], $kind);
        }
        $this->assertSame([], $q("SELECT id FROM sc_transactions WHERE kind = 'referral_bonus' AND amount <> 150"));
        // A referral bonus exists exactly for referred users marked as rewarded.
        $this->assertSame(
            (int) $q('SELECT COUNT(*) c FROM users WHERE referred_by IS NOT NULL AND referral_rewarded_at IS NOT NULL')[0]['c'],
            (int) $q("SELECT COUNT(*) c FROM sc_transactions WHERE kind = 'referral_bonus'")[0]['c']
        );
        // ...and only for those who completed a transaction (as payer or provider) with someone other than the referrer.
        $this->assertSame([], $q(
            'SELECT u.id FROM users u WHERE u.referral_rewarded_at IS NOT NULL AND NOT EXISTS (
                SELECT 1 FROM takeovers t JOIN listings l ON l.id = t.listing_id
                WHERE t.completed_at IS NOT NULL AND (t.user_id = u.id OR l.user_id = u.id)
                  AND IF(t.user_id = u.id, l.user_id, t.user_id) <> u.referred_by)'
        ), 'rewarded referrals need a completed transaction with someone else than the referrer');
        $this->assertSame([], $q("SELECT user_id FROM quest_claims WHERE quest_key = 'weekly_listing'"));
        $this->assertSame([], $q(
            "SELECT id FROM users WHERE referral_code IS NULL OR referral_code NOT REGEXP '^[ABCDEFGHJKLMNPQRSTUVWXYZ2-9]{8}$'"
        ), 'every demo user has a valid referral code');
        $this->assertGreaterThan(0, (int) $q('SELECT COUNT(*) c FROM users WHERE referred_by = 1 AND referral_rewarded_at IS NOT NULL')[0]['c']);
        $this->assertGreaterThan(0, (int) $q('SELECT COUNT(*) c FROM takeovers WHERE completed_at IS NOT NULL')[0]['c']);
        $this->assertSame(1, (int) $q('SELECT COUNT(*) c FROM quest_claims')[0]['c']);
        // Every open (not completed) priced takeover has a payer who can afford it: for an offer the taker pays,
        // for a need the author pays. Otherwise "Potwierdź realizację" would always fail with 402.
        $this->assertSame([], $q(
            "SELECT l.id FROM takeovers t JOIN listings l ON l.id = t.listing_id
             JOIN users p ON p.id = IF(l.type = 'offer', t.user_id, l.user_id)
             WHERE t.completed_at IS NULL AND l.price_amount IS NOT NULL AND l.price_type IN ('fixed', 'negotiable')
               AND p.sc_balance < l.price_amount"
        ), 'open priced takeovers must be affordable for the payer');
        // The live demo takes need 51 („reinstalacja Windowsa”): its author must be able to pay.
        $this->assertSame([], $q(
            "SELECT l.id FROM listings l JOIN users u ON u.id = l.user_id
             WHERE l.id = 51 AND l.price_amount IS NOT NULL AND u.sc_balance < l.price_amount"
        ), 'demo need 51 must be affordable for its author');
        $anna = (int) $q("SELECT sc_balance FROM users WHERE display_name = 'Anna Kowalska'")[0]['sc_balance'];
        $this->assertGreaterThanOrEqual(150, $anna);
        $this->assertLessThanOrEqual(600, $anna);
    }

    private function insertListing(string $priceType, string $amount, int $up = 0, int $down = 0): void
    {
        self::$pdo->exec(
            "INSERT INTO listings (user_id, type, category_id, title, description, price_type, price_amount,
                city_id, lat, lng, upvotes, downvotes)
             VALUES (1, 'offer', 1, 'Test', 'Opis', $priceType, $amount, 1, 52.2, 21.0, $up, $down)"
        );
    }
}
