<?php

declare(strict_types=1);

namespace Tests\Integration;

final class VoteTest extends HttpServerTestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        self::$pdo->exec("DELETE FROM listings WHERE title LIKE 'VT %'");
        self::$pdo->exec("DELETE FROM users WHERE email LIKE '%@vote.test'");
    }

    protected function tearDown(): void
    {
        self::$pdo->exec("DELETE FROM listings WHERE title LIKE 'VT %'");
        self::$pdo->exec("DELETE FROM users WHERE email LIKE '%@vote.test'");
        parent::tearDown();
    }

    private function signUp(string $email): string
    {
        file_put_contents($this->jar, '');
        [, $body] = $this->call('POST', '/api/auth/register', ['email' => $email, 'password' => 'tajnehaslo1', 'display_name' => 'Głosujący']);

        return $body['csrf_token'];
    }

    private function createListing(string $csrf): int
    {
        [$s, $b] = $this->call('POST', '/api/listings', [
            'type' => 'offer', 'category_id' => 1, 'title' => 'VT Ogłoszenie do głosowania',
            'description' => 'Opis ogłoszenia na potrzeby testów głosowania.', 'price_type' => 'free', 'city_id' => 1,
        ], ['X-CSRF-Token' => $csrf]);
        $this->assertSame(201, $s, json_encode($b));

        return $b['id'];
    }

    private function vote(int $id, mixed $value, string $csrf): array
    {
        return $this->call('PUT', "/api/listings/$id/vote", ['value' => $value], ['X-CSRF-Token' => $csrf]);
    }

    /** @return array{int,string} listing id, voter csrf (voter is signed in) */
    private function listingAndVoter(): array
    {
        $id = $this->createListing($this->signUp('owner@vote.test'));

        return [$id, $this->signUp('voter@vote.test')];
    }

    public function testSequenceUpUpDownEndsAsDownvote(): void
    {
        [$id, $csrf] = $this->listingAndVoter();
        [$s, $b] = $this->vote($id, 1, $csrf);
        $this->assertSame(200, $s);
        $this->assertSame(['upvotes' => 1, 'downvotes' => 0, 'score' => 1, 'my_vote' => 1], $b);
        [, $b] = $this->vote($id, 1, $csrf);
        $this->assertSame(['upvotes' => 0, 'downvotes' => 0, 'score' => 0, 'my_vote' => 0], $b);
        [, $b] = $this->vote($id, -1, $csrf);
        $this->assertSame(['upvotes' => 0, 'downvotes' => 1, 'score' => -1, 'my_vote' => -1], $b);
        [, $one] = $this->call('GET', "/api/listings/$id");
        $this->assertSame(-1, $one['score'] ?? -1);
    }

    public function testZeroRemovesVote(): void
    {
        [$id, $csrf] = $this->listingAndVoter();
        $this->vote($id, -1, $csrf);
        [$s, $b] = $this->vote($id, 0, $csrf);
        $this->assertSame(200, $s);
        $this->assertSame(['upvotes' => 0, 'downvotes' => 0, 'score' => 0, 'my_vote' => 0], $b);
        $this->assertSame(0, (int) self::$pdo->query("SELECT COUNT(*) FROM votes WHERE listing_id = $id")->fetchColumn());
    }

    public function testOwnListingIs403(): void
    {
        $csrf = $this->signUp('owner@vote.test');
        $id = $this->createListing($csrf);
        [$s, $b] = $this->vote($id, 1, $csrf);
        $this->assertSame(403, $s);
        $this->assertSame('own_listing', $b['error']['code']);
    }

    public function testInactiveIs409(): void
    {
        [$id, $csrf] = $this->listingAndVoter();
        self::$pdo->exec("UPDATE listings SET status = 'closed' WHERE id = $id");
        [$s, $b] = $this->vote($id, 1, $csrf);
        $this->assertSame(409, $s);
        $this->assertSame('not_active', $b['error']['code']);
    }

    public function testMissingListingIs404(): void
    {
        [, $csrf] = $this->listingAndVoter();
        [$s] = $this->vote(99999999, 1, $csrf);
        $this->assertSame(404, $s);
    }

    public function testLoggedOutVoteIsRejectedByCentralCsrfCheckWith403(): void
    {
        [$id, $csrf] = $this->listingAndVoter();
        $this->call('POST', '/api/auth/logout', null, ['X-CSRF-Token' => $csrf]);
        [$s, $b] = $this->vote($id, 1, $csrf);
        // No session => the central CSRF check (runs before routing) answers, never the handler.
        $this->assertSame(403, $s);
        $this->assertSame('csrf_failed', $b['error']['code']);
        // Also without any token header at all.
        [$s, $b] = $this->vote($id, 1, '');
        $this->assertSame(403, $s);
        $this->assertSame('csrf_failed', $b['error']['code']);
    }

    public function testErrorOrderOwnBeforeInvalidValueIs403AndNotActiveBeforeValue(): void
    {
        $csrf = $this->signUp('owner@vote.test');
        $id = $this->createListing($csrf);
        [$s] = $this->vote($id, 'abc', $csrf);
        $this->assertSame(403, $s);
        $csrf = $this->signUp('voter@vote.test');
        self::$pdo->exec("UPDATE listings SET status = 'taken' WHERE id = $id");
        [$s] = $this->vote($id, 'abc', $csrf);
        $this->assertSame(409, $s);
    }

    public function testInvalidValuesAre422(): void
    {
        [$id, $csrf] = $this->listingAndVoter();
        foreach ([2, -2, '1', 1.5, true, false, null, [], 'up'] as $bad) {
            [$s, $b] = $this->vote($id, $bad, $csrf);
            $this->assertSame(422, $s, 'value ' . json_encode($bad));
            $this->assertArrayHasKey('value', $b['error']['fields']);
        }
        [$s, $b] = $this->call('PUT', "/api/listings/$id/vote", [], ['X-CSRF-Token' => $csrf]);
        $this->assertSame(422, $s);
        $this->assertSame(0, (int) self::$pdo->query("SELECT upvotes + downvotes FROM listings WHERE id = $id")->fetchColumn());
    }

    /** @return array{int,int,int} listing id, owner id, voter id */
    private function listingWithUserIds(): array
    {
        [$id] = $this->listingAndVoter();
        $ids = [];
        foreach (['owner', 'voter'] as $who) {
            $ids[$who] = (int) self::$pdo->query("SELECT id FROM users WHERE email = '$who@vote.test'")->fetchColumn();
        }

        return [$id, $ids['owner'], $ids['voter']];
    }

    private function assertListingNotLocked(int $id): void
    {
        $other = \App\Support\Db::connect();
        $other->exec('SET SESSION innodb_lock_wait_timeout = 1');
        $other->beginTransaction();
        try {
            $row = $other->query("SELECT id FROM listings WHERE id = $id FOR UPDATE")->fetch();
            $this->assertNotFalse($row);
        } finally {
            $other->rollBack();
        }
    }

    public function testVoteRollsBackAndReleasesLockWhenItThrowsInsideTransaction(): void
    {
        [$id, $ownerId, $voterId] = $this->listingWithUserIds();
        // Dedicated connection kept alive: without rollback its transaction (and row lock) would survive.
        $conn = \App\Support\Db::connect();
        $service = new \App\Votes\VoteService($conn);

        try {
            $service->vote($ownerId, $id, 1); // 403 thrown after SELECT ... FOR UPDATE
            $this->fail('expected own_listing');
        } catch (\App\Http\ApiException $e) {
            $this->assertSame(403, $e->status());
        }
        $this->assertFalse($conn->inTransaction());
        $this->assertListingNotLocked($id);

        self::$pdo->exec("UPDATE listings SET status = 'closed' WHERE id = $id");
        try {
            $service->vote($voterId, $id, 1); // 409 thrown inside the transaction
            $this->fail('expected not_active');
        } catch (\App\Http\ApiException $e) {
            $this->assertSame(409, $e->status());
        }
        $this->assertFalse($conn->inTransaction());
        $this->assertListingNotLocked($id);
    }

    /** Spawns one PHP CLI worker per user; all spin on a shared start file. @param array<int,string> $plans userId => "1,-1,.." */
    private function runWorkers(int $listingId, array $plans): void
    {
        $root = dirname(__DIR__, 3);
        $start = tempnam(sys_get_temp_dir(), 'vstart');
        unlink($start);
        $procs = [];
        foreach ($plans as $userId => $values) {
            $p = proc_open(
                [PHP_BINARY, __DIR__ . '/fixtures/vote_worker.php', (string) $userId, (string) $listingId, $start, $values],
                [0 => ['file', '/dev/null', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']],
                $pipes,
                $root,
                array_merge(getenv(), ['DB_NAME' => 'swapit_test'])
            );
            $procs[] = [$p, $pipes];
        }
        usleep(700000); // let every worker boot and reach the wait loop
        touch($start);
        foreach ($procs as [$p, $pipes]) {
            $out = stream_get_contents($pipes[1]);
            $err = stream_get_contents($pipes[2]);
            fclose($pipes[1]);
            fclose($pipes[2]);
            $this->assertSame(0, proc_close($p), "worker failed: $err");
            $this->assertSame("ok\n", $out, $err);
        }
        @unlink($start);
    }

    /** @return array<int,int> */
    private function makeUsers(int $n): array
    {
        $ids = [];
        $st = self::$pdo->prepare('INSERT INTO users (email, password_hash, display_name, city_id) VALUES (?, ?, ?, 1)');
        for ($i = 1; $i <= $n; $i++) {
            $st->execute(["u$i@vote.test", 'x', "Wyborca $i"]);
            $ids[] = (int) self::$pdo->lastInsertId();
        }

        return $ids;
    }

    private function assertCountersConsistent(int $id): array
    {
        $row = self::$pdo->query("SELECT upvotes, downvotes, score FROM listings WHERE id = $id")->fetch(\PDO::FETCH_ASSOC);
        $up = (int) self::$pdo->query("SELECT COUNT(*) FROM votes WHERE listing_id = $id AND value = 1")->fetchColumn();
        $down = (int) self::$pdo->query("SELECT COUNT(*) FROM votes WHERE listing_id = $id AND value = -1")->fetchColumn();
        $this->assertSame($up, (int) $row['upvotes']);
        $this->assertSame($down, (int) $row['downvotes']);
        $this->assertSame($up - $down, (int) $row['score']);

        return [$up, $down];
    }

    public function testTwentyParallelVotersKeepCountersConsistent(): void
    {
        $id = $this->createListing($this->signUp('owner@vote.test'));
        $plans = [];
        foreach ($this->makeUsers(20) as $i => $uid) {
            $plans[$uid] = $i % 3 === 0 ? '-1' : '1';
        }
        $this->runWorkers($id, $plans);
        [$up, $down] = $this->assertCountersConsistent($id);
        $this->assertSame([13, 7], [$up, $down]);
    }

    public function testParallelTogglingStressKeepsCountersConsistent(): void
    {
        $id = $this->createListing($this->signUp('owner@vote.test'));
        $plans = [];
        foreach ($this->makeUsers(8) as $i => $uid) {
            $plans[$uid] = implode(',', array_map(fn ($k) => [1, 1, -1, -1, 0, 1, -1][($i + $k) % 7], range(0, 14)));
        }
        $this->runWorkers($id, $plans);
        $this->assertCountersConsistent($id);
    }
}
