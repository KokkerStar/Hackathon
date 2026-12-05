<?php

declare(strict_types=1);

namespace Tests\Integration;

final class ListingRewardTest extends HttpServerTestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        $this->clean();
    }

    protected function tearDown(): void
    {
        $this->clean();
        parent::tearDown();
    }

    private function clean(): void
    {
        self::$pdo->exec("DELETE FROM listings WHERE title LIKE 'LR %'");
        self::$pdo->exec("DELETE FROM users WHERE email LIKE '%@reward.test'");
    }

    private function create(string $csrf, string $title): array
    {
        return $this->call('POST', '/api/listings', [
            'type' => 'offer', 'category_id' => 1, 'title' => $title,
            'description' => 'Opis ogłoszenia na potrzeby testów nagród.', 'price_type' => 'free', 'city_id' => 1,
        ], ['X-CSRF-Token' => $csrf]);
    }

    private function signUp(): array
    {
        [, $b] = $this->call('POST', '/api/auth/register', ['email' => 'a@reward.test', 'password' => 'tajnehaslo1', 'display_name' => 'Autor']);

        return [$b['user']['id'], $b['csrf_token']];
    }

    public function testCreatingListingRewards5Sc(): void
    {
        [$uid, $csrf] = $this->signUp();
        [$s, $b] = $this->create($csrf, 'LR Pierwsze');
        $this->assertSame(201, $s);
        $this->assertSame(105, (int) self::$pdo->query("SELECT sc_balance FROM users WHERE id = $uid")->fetchColumn());
        $row = self::$pdo->query("SELECT * FROM sc_transactions WHERE user_id = $uid AND kind = 'listing_reward'")->fetch();
        $this->assertSame(5, (int) $row['amount']);
        $this->assertSame($b['id'], (int) $row['listing_id']);
        $this->assertSame('Za wystawienie ogłoszenia „LR Pierwsze”', $row['description']);
    }

    public function testFourthListingSameDayNotRewarded(): void
    {
        [$uid, $csrf] = $this->signUp();
        for ($i = 1; $i <= 4; $i++) {
            [$s] = $this->create($csrf, "LR Ogłoszenie $i");
            $this->assertSame(201, $s);
        }
        $this->assertSame(115, (int) self::$pdo->query("SELECT sc_balance FROM users WHERE id = $uid")->fetchColumn());
        $this->assertSame(3, (int) self::$pdo->query("SELECT COUNT(*) FROM sc_transactions WHERE user_id = $uid AND kind = 'listing_reward'")->fetchColumn());
    }
}
