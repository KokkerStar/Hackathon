<?php

declare(strict_types=1);

namespace Tests\Integration;

final class ReferralTest extends HttpServerTestCase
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
        self::$pdo->exec("DELETE FROM listings WHERE title LIKE 'RF %'");
        self::$pdo->exec("DELETE FROM users WHERE email LIKE '%@referral.test'");
    }

    /** @return array{int,string} user id, csrf */
    private function signUp(string $name, array $extra = []): array
    {
        [$s, $b] = $this->call('POST', '/api/auth/register', array_merge(
            ['email' => "$name@referral.test", 'password' => 'tajnehaslo1', 'display_name' => ucfirst($name)],
            $extra
        ));
        $this->assertSame(201, $s, json_encode($b));

        return [$b['user']['id'], $b['csrf_token']];
    }

    private function logout(): void
    {
        $this->call('POST', '/api/auth/logout', null);
        file_put_contents($this->jar, '');
    }

    private function code(): string
    {
        [$s, $w] = $this->call('GET', '/api/me/wallet');
        $this->assertSame(200, $s);

        return $w['referral']['code'];
    }

    private function create(string $csrf, string $title): void
    {
        [$s] = $this->call('POST', '/api/listings', [
            'type' => 'offer', 'category_id' => 1, 'title' => $title,
            'description' => 'Opis ogłoszenia na potrzeby testów poleceń.', 'price_type' => 'free', 'city_id' => 1,
        ], ['X-CSRF-Token' => $csrf]);
        $this->assertSame(201, $s);
    }

    private function bonusCount(int $uid): int
    {
        return (int) self::$pdo->query("SELECT COUNT(*) FROM sc_transactions WHERE user_id = $uid AND kind = 'referral_bonus'")->fetchColumn();
    }

    private function balance(int $uid): int
    {
        return (int) self::$pdo->query("SELECT sc_balance FROM users WHERE id = $uid")->fetchColumn();
    }

    public function testWalletExposesStableReferralCode(): void
    {
        [$uid] = $this->signUp('ref');
        [$s, $w] = $this->call('GET', '/api/me/wallet');
        $this->assertSame(200, $s);
        $this->assertSame(100, $w['balance']);
        $code = $w['referral']['code'];
        $this->assertMatchesRegularExpression('/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/', $code);
        $this->assertSame('/register.html?ref=' . $code, $w['referral']['link_path']);
        $this->assertSame(0, $w['referral']['invited']);
        $this->assertSame(0, $w['referral']['rewarded']);
        $this->assertSame('signup_bonus', $w['transactions'][0]['kind']);
        $this->assertSame($code, $this->code());
        $this->assertSame($code, self::$pdo->query("SELECT referral_code FROM users WHERE id = $uid")->fetchColumn());
    }

    public function testRegisterWithUnknownCode422(): void
    {
        [$s, $b] = $this->call('POST', '/api/auth/register', [
            'email' => 'x@referral.test', 'password' => 'tajnehaslo1', 'display_name' => 'X', 'referral_code' => 'ZZZZZZZZ',
        ]);
        $this->assertSame(422, $s);
        $this->assertSame('Nieznany kod polecający', $b['error']['fields']['referral_code']);
        $this->assertSame(0, (int) self::$pdo->query("SELECT COUNT(*) FROM users WHERE email = 'x@referral.test'")->fetchColumn());
    }

    public function testUnknownCodeCombinesWithOtherFieldErrors(): void
    {
        [$s, $b] = $this->call('POST', '/api/auth/register', [
            'email' => 'zly', 'password' => 'tajnehaslo1', 'display_name' => 'X', 'referral_code' => 'ZZZZZZZZ',
        ]);
        $this->assertSame(422, $s);
        $this->assertArrayHasKey('email', $b['error']['fields']);
        $this->assertArrayHasKey('referral_code', $b['error']['fields']);
    }

    public function testRegisterWithCodeLinksReferrerWithoutPaying(): void
    {
        [$rid] = $this->signUp('ref');
        $code = $this->code();
        $this->logout();
        [$bid] = $this->signUp('friend', ['referral_code' => $code]);
        $this->assertSame($rid, (int) self::$pdo->query("SELECT referred_by FROM users WHERE id = $bid")->fetchColumn());
        $this->assertSame(100, $this->balance($rid));
        $this->assertSame(100, $this->balance($bid));
        $this->logout();
        $this->call('POST', '/api/auth/login', ['email' => 'ref@referral.test', 'password' => 'tajnehaslo1']);
        [, $w] = $this->call('GET', '/api/me/wallet');
        $this->assertSame(1, $w['referral']['invited']);
        $this->assertSame(0, $w['referral']['rewarded']);
    }

    public function testFirstListingPaysReferrerOnce(): void
    {
        [$rid] = $this->signUp('ref');
        $code = $this->code();
        $this->logout();
        [$bid, $csrf] = $this->signUp('friend', ['referral_code' => $code]);
        $this->create($csrf, 'RF Pierwsze');
        $this->assertSame(150, $this->balance($rid));
        $row = self::$pdo->query("SELECT * FROM sc_transactions WHERE user_id = $rid AND kind = 'referral_bonus'")->fetch();
        $this->assertSame(50, (int) $row['amount']);
        $this->assertSame('Polecenie: Friend dołącza do Swap it', $row['description']);
        $this->assertNotNull(self::$pdo->query("SELECT referral_rewarded_at FROM users WHERE id = $bid")->fetchColumn());
        $this->assertSame(105, $this->balance($bid));
        $this->create($csrf, 'RF Drugie');
        $this->assertSame(150, $this->balance($rid));
        $this->assertSame(1, $this->bonusCount($rid));
        $this->logout();
        $this->call('POST', '/api/auth/login', ['email' => 'ref@referral.test', 'password' => 'tajnehaslo1']);
        [, $w] = $this->call('GET', '/api/me/wallet');
        $this->assertSame(1, $w['referral']['rewarded']);
        $this->assertSame('referral_bonus', $w['transactions'][0]['kind']);
    }

    public function testCodeIsCaseInsensitive(): void
    {
        [$rid] = $this->signUp('ref');
        $code = $this->code();
        $this->logout();
        [$bid] = $this->signUp('friend', ['referral_code' => '  ' . strtolower($code) . ' ']);
        $this->assertSame($rid, (int) self::$pdo->query("SELECT referred_by FROM users WHERE id = $bid")->fetchColumn());
        $this->logout();
        [$cid] = $this->signUp('other', ['referral_code' => '']);
        $this->assertNull(self::$pdo->query("SELECT referred_by FROM users WHERE id = $cid")->fetchColumn() ?: null);
    }

    public function testMonthlyCap(): void
    {
        [$rid] = $this->signUp('ref');
        $code = $this->code();
        for ($i = 0; $i < 10; $i++) {
            self::$pdo->exec("INSERT INTO sc_transactions (user_id, amount, balance_after, kind, description) VALUES ($rid, 50, " . (150 + 50 * $i) . ", 'referral_bonus', 'seed')");
        }
        self::$pdo->exec('UPDATE users SET sc_balance = 600 WHERE id = ' . $rid);
        $this->logout();
        [$bid, $csrf] = $this->signUp('friend', ['referral_code' => $code]);
        $this->create($csrf, 'RF Pierwsze');
        $this->assertSame(600, $this->balance($rid));
        $this->assertSame(10, $this->bonusCount($rid));
        $this->assertNotNull(self::$pdo->query("SELECT referral_rewarded_at FROM users WHERE id = $bid")->fetchColumn());
    }

    public function testWalletRequiresLogin401(): void
    {
        [$s] = $this->call('GET', '/api/me/wallet');
        $this->assertSame(401, $s);
    }
}
