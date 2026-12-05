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

    public function test_creating_listing_grants_no_sc(): void
    {
        [$uid, $csrf] = $this->signUp();
        foreach (['LR Pierwsze', 'LR Drugie', 'LR Trzecie', 'LR Czwarte'] as $title) {
            [$s] = $this->create($csrf, $title);
            $this->assertSame(201, $s);
        }
        $this->assertSame(100, (int) self::$pdo->query("SELECT sc_balance FROM users WHERE id = $uid")->fetchColumn());
        $kinds = self::$pdo->query("SELECT kind FROM sc_transactions WHERE user_id = $uid")->fetchAll(\PDO::FETCH_COLUMN);
        $this->assertSame(['signup_bonus'], $kinds);
    }
}
