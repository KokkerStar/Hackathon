<?php

declare(strict_types=1);

namespace Tests\Integration;

final class CompletionTest extends HttpServerTestCase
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
        self::$pdo->exec("DELETE FROM listings WHERE title LIKE 'CP %'");
        self::$pdo->exec("DELETE FROM users WHERE email LIKE '%@comp.test'");
    }

    /** @return array{int,string} user id, csrf (signed in) */
    private function signUp(string $email): array
    {
        file_put_contents($this->jar, '');
        [, $b] = $this->call('POST', '/api/auth/register', ['email' => $email, 'password' => 'tajnehaslo1', 'display_name' => 'U ' . $email]);

        return [$b['user']['id'], $b['csrf_token']];
    }

    private function login(string $email): string
    {
        file_put_contents($this->jar, '');
        [, $b] = $this->call('POST', '/api/auth/login', ['email' => $email, 'password' => 'tajnehaslo1']);

        return $b['csrf_token'];
    }

    /** Direct top-up keeping the ledger consistent. */
    private function topUp(int $uid, int $amount): void
    {
        if ($amount === 0) {
            return;
        }
        self::$pdo->exec("UPDATE users SET sc_balance = sc_balance + $amount WHERE id = $uid");
        $bal = (int) self::$pdo->query("SELECT sc_balance FROM users WHERE id = $uid")->fetchColumn();
        self::$pdo->exec("INSERT INTO sc_transactions (user_id, amount, balance_after, kind, description) VALUES ($uid, $amount, $bal, 'quest_reward', 'test top-up')");
    }

    private function balance(int $uid): int
    {
        return (int) self::$pdo->query("SELECT sc_balance FROM users WHERE id = $uid")->fetchColumn();
    }

    private function create(string $csrf, string $type, ?int $price, string $title = 'CP Zlecenie'): int
    {
        [$s, $b] = $this->call('POST', '/api/listings', [
            'type' => $type, 'category_id' => 1, 'title' => $title,
            'description' => 'Opis ogłoszenia na potrzeby testów realizacji.',
            'price_type' => $price === null ? 'free' : 'fixed', 'price_amount' => $price, 'city_id' => 1,
        ], ['X-CSRF-Token' => $csrf]);
        $this->assertSame(201, $s, json_encode($b));

        return $b['id'];
    }

    private function take(int $id, string $csrf): array
    {
        return $this->call('POST', "/api/listings/$id/take", [], ['X-CSRF-Token' => $csrf]);
    }

    private function complete(int $id, string $csrf): array
    {
        return $this->call('POST', "/api/listings/$id/complete", [], ['X-CSRF-Token' => $csrf]);
    }

    /** @return array{int,int,int} listing id, author id, taker id; session = taker; author/taker have emails author@/taker@comp.test */
    private function scenario(string $type, ?int $price, int $topUpAuthor = 0, int $topUpTaker = 0): array
    {
        [$aid, $acsrf] = $this->signUp('author@comp.test');
        $lid = $this->create($acsrf, $type, $price);
        [$tid, $tcsrf] = $this->signUp('taker@comp.test');
        $this->topUp($aid, $topUpAuthor);
        $this->topUp($tid, $topUpTaker);
        [$s, $b] = $this->take($lid, $tcsrf);
        $this->assertSame(201, $s, json_encode($b));

        return [$lid, $aid, $tid];
    }

    public function testTakerCompletesPricedOfferTransfersAmountOnly(): void
    {
        [$lid, $aid, $tid] = $this->scenario('offer', 520, 0, 1000);
        $authorBefore = $this->balance($aid);
        $takerBefore = $this->balance($tid);
        $csrf = $this->login('taker@comp.test');
        [$s, $b] = $this->complete($lid, $csrf);
        $this->assertSame(200, $s, json_encode($b));
        $this->assertSame(['listing_id' => $lid, 'amount' => 520, 'balance' => $takerBefore - 520], $b);
        $this->assertSame($takerBefore - 520, $this->balance($tid));
        $this->assertSame($authorBefore + 520, $this->balance($aid));
        $kinds = self::$pdo->query("SELECT kind, amount FROM sc_transactions WHERE listing_id = $lid ORDER BY id")->fetchAll(\PDO::FETCH_KEY_PAIR);
        $this->assertSame(['order_payment' => -520, 'order_earning' => 520], array_map('intval', $kinds));
        $desc = self::$pdo->query("SELECT description FROM sc_transactions WHERE listing_id = $lid AND kind = 'order_payment'")->fetchColumn();
        $this->assertSame('Opłata za „CP Zlecenie”', $desc);
        $this->assertNotNull(self::$pdo->query("SELECT completed_at FROM takeovers WHERE listing_id = $lid")->fetchColumn());
    }

    public function testAuthorCompletesPricedNeed(): void
    {
        [$lid, $aid, $tid] = $this->scenario('need', 300, 500, 0);
        $a0 = $this->balance($aid);
        $t0 = $this->balance($tid);
        $csrf = $this->login('author@comp.test');
        [$s, $b] = $this->complete($lid, $csrf);
        $this->assertSame(200, $s, json_encode($b));
        $this->assertSame($a0 - 300, $b['balance']);
        $this->assertSame($a0 - 300, $this->balance($aid));
        $this->assertSame($t0 + 300, $this->balance($tid));
    }

    public function testFreeListingCompletionMovesNothing(): void
    {
        [$lid, $aid, $tid] = $this->scenario('offer', null);
        $a0 = $this->balance($aid);
        $t0 = $this->balance($tid);
        $csrf = $this->login('taker@comp.test');
        [$s, $b] = $this->complete($lid, $csrf);
        $this->assertSame(200, $s, json_encode($b));
        $this->assertSame(0, $b['amount']);
        $this->assertSame($t0, $this->balance($tid));
        $this->assertSame($a0, $this->balance($aid));
        $this->assertSame(0, (int) self::$pdo->query("SELECT COUNT(*) FROM sc_transactions WHERE listing_id = $lid")->fetchColumn());
        $this->assertNotNull(self::$pdo->query("SELECT completed_at FROM takeovers WHERE listing_id = $lid")->fetchColumn());
    }

    public function testFreeCompletionDoesNotPayReferral(): void
    {
        [$rid] = $this->signUp('referrer@comp.test');
        [$lid, , $tid] = $this->scenario('offer', null);
        self::$pdo->exec("UPDATE users SET referred_by = $rid WHERE id = $tid");
        $r0 = $this->balance($rid);
        [$s] = $this->complete($lid, $this->login('taker@comp.test'));
        $this->assertSame(200, $s);
        $this->assertSame($r0, $this->balance($rid));
        $this->assertNull(self::$pdo->query("SELECT referral_rewarded_at FROM users WHERE id = $tid")->fetchColumn());
    }

    public function testPricedCompletionPaysReferralOnce(): void
    {
        [$rid] = $this->signUp('referrer@comp.test');
        [$lid, , $tid] = $this->scenario('offer', 80);
        self::$pdo->exec("UPDATE users SET referred_by = $rid WHERE id = $tid");
        $r0 = $this->balance($rid);
        [$s] = $this->complete($lid, $this->login('taker@comp.test'));
        $this->assertSame(200, $s);
        $this->assertSame($r0 + 150, $this->balance($rid));
        $this->assertNotNull(self::$pdo->query("SELECT referral_rewarded_at FROM users WHERE id = $tid")->fetchColumn());
    }

    public function testPricedCompletionBetweenSameReferrerUsersDoesNotPay(): void
    {
        [$rid] = $this->signUp('referrer@comp.test');
        [$lid, $aid, $tid] = $this->scenario('offer', 80);
        self::$pdo->exec("UPDATE users SET referred_by = $rid WHERE id IN ($aid, $tid)");
        $r0 = $this->balance($rid);
        [$s] = $this->complete($lid, $this->login('taker@comp.test'));
        $this->assertSame(200, $s);
        $this->assertSame($r0, $this->balance($rid));
        $this->assertSame(0, (int) self::$pdo->query("SELECT COUNT(*) FROM users WHERE id IN ($aid, $tid) AND referral_rewarded_at IS NOT NULL")->fetchColumn());
    }

    public function testNonPayerGets403(): void
    {
        [$lid, $aid] = $this->scenario('offer', 100, 0, 500);
        $csrf = $this->login('author@comp.test');
        [$s, $b] = $this->complete($lid, $csrf);
        $this->assertSame(403, $s);
        $this->assertSame('not_payer', $b['error']['code']);
        $this->assertNull(self::$pdo->query("SELECT completed_at FROM takeovers WHERE listing_id = $lid")->fetchColumn());
        [$s] = $this->complete(99999999, $csrf);
        $this->assertSame(404, $s);
    }

    public function testSecondCompleteGets409(): void
    {
        [$lid, , $tid] = $this->scenario('offer', 100, 0, 500);
        $csrf = $this->login('taker@comp.test');
        $this->complete($lid, $csrf);
        $after = $this->balance($tid);
        [$s, $b] = $this->complete($lid, $csrf);
        $this->assertSame(409, $s);
        $this->assertSame('not_completable', $b['error']['code']);
        $this->assertSame($after, $this->balance($tid));
    }

    public function testNotTakenListingGets409(): void
    {
        [, $acsrf] = $this->signUp('author@comp.test');
        $lid = $this->create($acsrf, 'need', 100);
        [$s, $b] = $this->complete($lid, $acsrf);
        $this->assertSame(409, $s);
        $this->assertSame('not_completable', $b['error']['code']);
    }

    public function testPayerWithoutFundsGets402AndNothingChanges(): void
    {
        [$lid, $aid, $tid] = $this->scenario('offer', 300, 0, 400);
        self::$pdo->exec("UPDATE users SET sc_balance = 10 WHERE id = $tid"); // spent meanwhile
        $a0 = $this->balance($aid);
        $tx0 = (int) self::$pdo->query('SELECT COUNT(*) FROM sc_transactions')->fetchColumn();
        $csrf = $this->login('taker@comp.test');
        [$s, $b] = $this->complete($lid, $csrf);
        $this->assertSame(402, $s);
        $this->assertSame('insufficient_funds', $b['error']['code']);
        $this->assertSame(10, $this->balance($tid));
        $this->assertSame($a0, $this->balance($aid));
        $this->assertSame($tx0, (int) self::$pdo->query('SELECT COUNT(*) FROM sc_transactions')->fetchColumn());
        $this->assertNull(self::$pdo->query("SELECT completed_at FROM takeovers WHERE listing_id = $lid")->fetchColumn());
    }

    public function testTakePricedOfferWithoutFunds402(): void
    {
        [, $acsrf] = $this->signUp('author@comp.test');
        $lid = $this->create($acsrf, 'offer', 5000);
        [, $tcsrf] = $this->signUp('taker@comp.test'); // 100 SC only
        [$s, $b] = $this->take($lid, $tcsrf);
        $this->assertSame(402, $s);
        $this->assertSame('insufficient_funds', $b['error']['code']);
        $this->assertSame('Masz za mało Swapcoinów, by skorzystać z tej oferty.', $b['error']['message']);
        $this->assertSame('active', self::$pdo->query("SELECT status FROM listings WHERE id = $lid")->fetchColumn());
        $this->assertSame(0, (int) self::$pdo->query("SELECT COUNT(*) FROM takeovers WHERE listing_id = $lid")->fetchColumn());
    }

    public function testTakePricedNeedWhenAuthorCannotPay402(): void
    {
        [, $acsrf] = $this->signUp('author@comp.test');
        $lid = $this->create($acsrf, 'need', 5000); // author has 100 SC
        [$tid, $tcsrf] = $this->signUp('taker@comp.test');
        $this->topUp($tid, 10000); // the taker's own money does not matter for a need
        [$s, $b] = $this->take($lid, $tcsrf);
        $this->assertSame(402, $s);
        $this->assertSame('insufficient_funds', $b['error']['code']);
        $this->assertSame('Autor tego ogłoszenia nie ma teraz wystarczająco Swapcoinów, żeby zapłacić za pomoc.', $b['error']['message']);
        $this->assertSame('active', self::$pdo->query("SELECT status FROM listings WHERE id = $lid")->fetchColumn());
        $this->assertSame(0, (int) self::$pdo->query("SELECT COUNT(*) FROM takeovers WHERE listing_id = $lid")->fetchColumn());
    }

    public function testTakePricedNeedWhenAuthorCanPay201(): void
    {
        [$aid, $acsrf] = $this->signUp('author@comp.test');
        $lid = $this->create($acsrf, 'need', 100); // exactly the author's balance (signup bonus)
        $this->assertSame(100, $this->balance($aid));
        [, $tcsrf] = $this->signUp('taker@comp.test');
        [$s, $b] = $this->take($lid, $tcsrf);
        $this->assertSame(201, $s, json_encode($b));
    }

    public function testMeTakeoversExposesCanComplete(): void
    {
        [$lid] = $this->scenario('offer', 100, 0, 500);
        $csrf = $this->login('taker@comp.test');
        [, $b] = $this->call('GET', '/api/me/takeovers');
        $this->assertTrue($b['items'][0]['can_complete']);
        $this->assertNull($b['items'][0]['completed_at']);
        $this->complete($lid, $csrf);
        [, $b] = $this->call('GET', '/api/me/takeovers');
        $this->assertFalse($b['items'][0]['can_complete']);
        $this->assertNotNull($b['items'][0]['completed_at']);

        $this->login('author@comp.test');
        [, $l] = $this->call('GET', '/api/me/listings?status=taken');
        $this->assertFalse($l['items'][0]['can_complete']);
        $this->assertNotNull($l['items'][0]['completed_at']);
    }

    public function testAuthorSeesCanCompleteForNeed(): void
    {
        $this->scenario('need', 100, 500, 0);
        $this->login('author@comp.test');
        [, $l] = $this->call('GET', '/api/me/listings?status=taken');
        $this->assertTrue($l['items'][0]['can_complete']);
        $this->login('taker@comp.test');
        [, $b] = $this->call('GET', '/api/me/takeovers');
        $this->assertFalse($b['items'][0]['can_complete']);
    }

    public function testConcurrentCompletePaysOnce(): void
    {
        [$lid, $aid, $tid] = $this->scenario('offer', 200, 0, 1000);
        $a0 = $this->balance($aid);
        $t0 = $this->balance($tid);
        $root = dirname(__DIR__, 3);
        $start = sys_get_temp_dir() . '/cpstart_' . bin2hex(random_bytes(6));
        $procs = [];
        $results = [];
        try {
            for ($i = 0; $i < 3; $i++) {
                $p = proc_open(
                    [PHP_BINARY, __DIR__ . '/fixtures/complete_worker.php', (string) $tid, (string) $lid, $start],
                    [0 => ['file', '/dev/null', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']],
                    $pipes,
                    $root,
                    array_merge(getenv(), ['DB_NAME' => 'swapit_test'])
                );
                $this->assertIsResource($p, 'proc_open failed');
                $procs[$i] = [$p, $pipes];
            }
            foreach ($procs as $i => [, $pipes]) {
                if (fgets($pipes[1]) !== "ready\n") {
                    $this->fail("worker $i did not become ready");
                }
            }
            touch($start);
            foreach ($procs as $i => [$p, $pipes]) {
                $out = stream_get_contents($pipes[1]);
                $err = stream_get_contents($pipes[2]);
                fclose($pipes[1]);
                fclose($pipes[2]);
                $procs[$i] = null;
                $this->assertSame(0, proc_close($p), "worker $i failed: $err | $out");
                $results[$i] = json_decode(trim($out), true);
            }
        } finally {
            foreach ($procs as $entry) {
                if ($entry !== null) {
                    foreach ($entry[1] as $pipe) {
                        if (is_resource($pipe)) {
                            fclose($pipe);
                        }
                    }
                    @proc_terminate($entry[0]);
                    @proc_close($entry[0]);
                }
            }
            @unlink($start);
        }
        $wins = array_filter($results, fn ($r) => $r['ok'] === true);
        $this->assertCount(1, $wins, json_encode($results));
        foreach ($results as $r) {
            if ($r['ok'] === false) {
                $this->assertSame(409, $r['status']);
                $this->assertSame('not_completable', $r['code']);
            }
        }
        $this->assertSame($t0 - 200, $this->balance($tid));
        $this->assertSame($a0 + 200, $this->balance($aid));
        $this->assertSame(2, (int) self::$pdo->query("SELECT COUNT(*) FROM sc_transactions WHERE listing_id = $lid")->fetchColumn());
    }

    public function testConcurrentCompletionsOfSameReferredUserPayReferrerOnce(): void
    {
        [, $c1] = $this->signUp('author@comp.test');
        $l1 = $this->create($c1, 'offer', 50, 'CP Zlecenie 1');
        [, $c2] = $this->signUp('author2@comp.test');
        $l2 = $this->create($c2, 'offer', 50, 'CP Zlecenie 2');
        [$rid] = $this->signUp('referrer@comp.test');
        [$tid, $tcsrf] = $this->signUp('taker@comp.test');
        $this->topUp($tid, 1000);
        $this->assertSame(201, $this->take($l1, $tcsrf)[0]);
        $this->assertSame(201, $this->take($l2, $tcsrf)[0]);
        self::$pdo->exec("UPDATE users SET referred_by = $rid WHERE id = $tid");
        $r0 = $this->balance($rid);

        $root = dirname(__DIR__, 3);
        $start = sys_get_temp_dir() . '/cpstart_' . bin2hex(random_bytes(6));
        $procs = [];
        try {
            foreach ([$l1, $l2] as $i => $lid) {
                $p = proc_open(
                    [PHP_BINARY, __DIR__ . '/fixtures/complete_worker.php', (string) $tid, (string) $lid, $start],
                    [0 => ['file', '/dev/null', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']],
                    $pipes,
                    $root,
                    array_merge(getenv(), ['DB_NAME' => 'swapit_test'])
                );
                $this->assertIsResource($p, 'proc_open failed');
                $procs[$i] = [$p, $pipes];
            }
            foreach ($procs as $i => [, $pipes]) {
                if (fgets($pipes[1]) !== "ready\n") {
                    $this->fail("worker $i did not become ready");
                }
            }
            // Hold the referrer row so both workers take their snapshot and then queue on the lock: the loser must
            // re-read the referred user's state as current, not from its stale snapshot.
            self::$pdo->beginTransaction();
            self::$pdo->query("SELECT id FROM users WHERE id = $rid FOR UPDATE")->fetchAll();
            touch($start);
            usleep(1_000_000);
            self::$pdo->commit();
            foreach ($procs as $i => [$p, $pipes]) {
                $out = stream_get_contents($pipes[1]);
                $err = stream_get_contents($pipes[2]);
                fclose($pipes[1]);
                fclose($pipes[2]);
                $procs[$i] = null;
                $this->assertSame(0, proc_close($p), "worker $i failed: $err | $out");
                $this->assertTrue(json_decode(trim($out), true)['ok'] ?? false, "worker $i: $out");
            }
        } finally {
            foreach ($procs as $entry) {
                if ($entry !== null) {
                    foreach ($entry[1] as $pipe) {
                        if (is_resource($pipe)) {
                            fclose($pipe);
                        }
                    }
                    @proc_terminate($entry[0]);
                    @proc_close($entry[0]);
                }
            }
            @unlink($start);
        }
        $this->assertSame(1, (int) self::$pdo->query("SELECT COUNT(*) FROM sc_transactions WHERE user_id = $rid AND kind = 'referral_bonus'")->fetchColumn());
        $this->assertSame($r0 + 150, $this->balance($rid));
    }
}
