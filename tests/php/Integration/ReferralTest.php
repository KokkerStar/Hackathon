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

    private function login(string $name): string
    {
        file_put_contents($this->jar, '');
        [$s, $b] = $this->call('POST', '/api/auth/login', ['email' => "$name@referral.test", 'password' => 'tajnehaslo1']);
        $this->assertSame(200, $s);

        return $b['csrf_token'];
    }

    /** $seller offers (priced by default, free when $price is null), $buyer takes and confirms: buyer pays, seller provides. */
    private function deal(string $seller, string $buyer, string $title = 'RF Zlecenie', ?int $price = 10): void
    {
        $csrf = $this->login($seller);
        [$s, $b] = $this->call('POST', '/api/listings', [
            'type' => 'offer', 'category_id' => 1, 'title' => $title,
            'description' => 'Opis ogłoszenia na potrzeby testów poleceń.',
            'price_type' => $price === null ? 'free' : 'fixed', 'price_amount' => $price, 'city_id' => 1,
        ], ['X-CSRF-Token' => $csrf]);
        $this->assertSame(201, $s, json_encode($b));
        $lid = $b['id'];
        $csrf = $this->login($buyer);
        [$s] = $this->call('POST', "/api/listings/$lid/take", [], ['X-CSRF-Token' => $csrf]);
        $this->assertSame(201, $s);
        [$s] = $this->call('POST', "/api/listings/$lid/complete", [], ['X-CSRF-Token' => $csrf]);
        $this->assertSame(200, $s);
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

    private function referredPair(): array
    {
        [$rid] = $this->signUp('ref');
        $code = $this->code();
        $this->logout();
        [$bid] = $this->signUp('friend', ['referral_code' => $code]);
        $this->logout();
        [$oid] = $this->signUp('other');
        $this->logout();

        return [$rid, $bid, $oid];
    }

    private function rewardedAt(int $uid): mixed
    {
        return self::$pdo->query("SELECT referral_rewarded_at FROM users WHERE id = $uid")->fetchColumn();
    }

    public function testFirstListingPaysNothing(): void
    {
        [$rid] = $this->signUp('ref');
        $code = $this->code();
        $this->logout();
        [$bid, $csrf] = $this->signUp('friend', ['referral_code' => $code]);
        $this->create($csrf, 'RF Pierwsze');
        $this->assertSame(100, $this->balance($rid));
        $this->assertSame(100, $this->balance($bid));
        $this->assertSame(0, $this->bonusCount($rid));
        $this->assertNull($this->rewardedAt($bid));
    }

    public function testFirstCompletionAsPayerPays150Once(): void
    {
        [$rid, $bid, $oid] = $this->referredPair();
        $this->deal('other', 'friend', 'RF Pierwsze');
        $this->assertSame(250, $this->balance($rid));
        $row = self::$pdo->query("SELECT * FROM sc_transactions WHERE user_id = $rid AND kind = 'referral_bonus'")->fetch();
        $this->assertSame(150, (int) $row['amount']);
        $this->assertSame('Polecenie: Friend dołącza do Swap it', $row['description']);
        $this->assertNotNull($this->rewardedAt($bid));
        $this->assertSame(90, $this->balance($bid));
        $this->deal('other', 'friend', 'RF Drugie');
        $this->assertSame(250, $this->balance($rid));
        $this->assertSame(1, $this->bonusCount($rid));
        $this->login('ref');
        [, $w] = $this->call('GET', '/api/me/wallet');
        $this->assertSame(1, $w['referral']['rewarded']);
        $this->assertSame(150, $w['referral']['earned']);
        $this->assertSame('referral_bonus', $w['transactions'][0]['kind']);
    }

    public function testWalletEarnedSumsReferralBonusRows(): void
    {
        [$rid] = $this->referredPair();
        $this->login('ref');
        [, $w] = $this->call('GET', '/api/me/wallet');
        $this->assertSame(0, $w['referral']['earned']);
        self::$pdo->exec("INSERT INTO sc_transactions (user_id, amount, balance_after, kind, description) VALUES ($rid, 150, 250, 'referral_bonus', 'seed'), ($rid, 120, 370, 'referral_bonus', 'seed')");
        [, $w] = $this->call('GET', '/api/me/wallet');
        $this->assertSame(270, $w['referral']['earned']);
        $this->assertSame(2, $w['referral']['rewarded']);
    }

    public function testFreeCompletionPaysNothingAndKeepsPending(): void
    {
        [$rid, $bid] = $this->referredPair();
        $this->deal('other', 'friend', 'RF Darmowe', null);
        $this->assertSame(100, $this->balance($rid));
        $this->assertSame(0, $this->bonusCount($rid));
        $this->assertNull($this->rewardedAt($bid));
        $this->deal('friend', 'other', 'RF Darmowe 2', null); // free as provider: nothing either
        $this->assertSame(0, $this->bonusCount($rid));
        $this->assertNull($this->rewardedAt($bid));
        $this->deal('other', 'friend', 'RF Płatne');
        $this->assertSame(250, $this->balance($rid));
        $this->assertSame(1, $this->bonusCount($rid));
        $this->assertNotNull($this->rewardedAt($bid));
    }

    public function testPricedCompletionBetweenSameReferrerUsersPaysNothing(): void
    {
        [$rid, $bid] = $this->referredPair();
        $this->login('ref');
        $code = $this->code();
        $this->logout();
        [$b2] = $this->signUp('friendb', ['referral_code' => $code]);
        $this->logout();
        $this->deal('friend', 'friendb', 'RF Między poleconymi', 50);
        $this->deal('friendb', 'friend', 'RF Między poleconymi 2', 50);
        $this->assertSame(100, $this->balance($rid));
        $this->assertSame(0, $this->bonusCount($rid));
        $this->assertNull($this->rewardedAt($bid));
        $this->assertNull($this->rewardedAt($b2));
        // a priced deal with a third party pays once, only for that referred user
        $this->deal('other', 'friend', 'RF Z osobą trzecią', 80);
        $this->assertSame(250, $this->balance($rid));
        $this->assertSame(1, $this->bonusCount($rid));
        $this->assertNotNull($this->rewardedAt($bid));
        $this->assertNull($this->rewardedAt($b2));
        $this->deal('other', 'friend', 'RF Z osobą trzecią 2', 10);
        $this->assertSame(1, $this->bonusCount($rid));
    }

    public function testFirstCompletionAsProviderPays150(): void
    {
        [$rid, $bid] = $this->referredPair();
        $this->deal('friend', 'other');
        $this->assertSame(250, $this->balance($rid));
        $this->assertSame(1, $this->bonusCount($rid));
        $this->assertNotNull($this->rewardedAt($bid));
    }

    public function testBothSidesReferredPayBothReferrers(): void
    {
        [$r1] = $this->signUp('ref');
        $c1 = $this->code();
        $this->logout();
        [$r2] = $this->signUp('refb');
        $c2 = $this->code();
        $this->logout();
        [$f1] = $this->signUp('friend', ['referral_code' => $c1]);
        $this->logout();
        [$f2] = $this->signUp('friendb', ['referral_code' => $c2]);
        $this->logout();
        $this->deal('friend', 'friendb');
        $this->assertSame(250, $this->balance($r1));
        $this->assertSame(250, $this->balance($r2));
        $this->assertNotNull($this->rewardedAt($f1));
        $this->assertNotNull($this->rewardedAt($f2));
    }

    public function testCompletionWithReferrerPaysNothingAndKeepsPending(): void
    {
        [$rid, $bid] = $this->referredPair();
        $this->deal('ref', 'friend', 'RF Z polecającym');
        $this->assertSame(110, $this->balance($rid)); // only the 10 SC price, no bonus
        $this->assertSame(0, $this->bonusCount($rid));
        $this->assertNull($this->rewardedAt($bid));
        // a later deal with someone else still pays
        $this->deal('other', 'friend', 'RF Z kimś innym');
        $this->assertSame(260, $this->balance($rid));
        $this->assertNotNull($this->rewardedAt($bid));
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
        [$rid, $bid] = $this->referredPair();
        for ($i = 0; $i < 10; $i++) {
            self::$pdo->exec("INSERT INTO sc_transactions (user_id, amount, balance_after, kind, description) VALUES ($rid, 150, " . (250 + 150 * $i) . ", 'referral_bonus', 'seed')");
        }
        self::$pdo->exec('UPDATE users SET sc_balance = 1600 WHERE id = ' . $rid);
        $this->deal('other', 'friend', 'RF Pierwsze');
        $this->assertSame(1600, $this->balance($rid));
        $this->assertSame(10, $this->bonusCount($rid));
        $this->assertNotNull($this->rewardedAt($bid));
    }

    public function testWalletRequiresLogin401(): void
    {
        [$s] = $this->call('GET', '/api/me/wallet');
        $this->assertSame(401, $s);
    }
}
