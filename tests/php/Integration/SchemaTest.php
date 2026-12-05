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

    private function insertListing(string $priceType, string $amount, int $up = 0, int $down = 0): void
    {
        self::$pdo->exec(
            "INSERT INTO listings (user_id, type, category_id, title, description, price_type, price_amount,
                city_id, lat, lng, upvotes, downvotes)
             VALUES (1, 'offer', 1, 'Test', 'Opis', $priceType, $amount, 1, 52.2, 21.0, $up, $down)"
        );
    }
}
