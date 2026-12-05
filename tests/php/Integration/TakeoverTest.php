<?php

declare(strict_types=1);

namespace Tests\Integration;

final class TakeoverTest extends HttpServerTestCase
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
        self::$pdo->exec("DELETE FROM listings WHERE title LIKE 'TK %'");
        self::$pdo->exec("DELETE FROM users WHERE email LIKE '%@take.test'");
    }

    private function signUp(string $email, string $name = 'Użytkownik'): string
    {
        file_put_contents($this->jar, '');
        [, $body] = $this->call('POST', '/api/auth/register', ['email' => $email, 'password' => 'tajnehaslo1', 'display_name' => $name]);

        return $body['csrf_token'];
    }

    private function createListing(string $csrf, string $title = 'TK Ogłoszenie do przyjęcia'): int
    {
        [$s, $b] = $this->call('POST', '/api/listings', [
            'type' => 'offer', 'category_id' => 1, 'title' => $title,
            'description' => 'Opis ogłoszenia na potrzeby testów przyjmowania.', 'price_type' => 'free', 'city_id' => 1,
        ], ['X-CSRF-Token' => $csrf]);
        $this->assertSame(201, $s, json_encode($b));

        return $b['id'];
    }

    private function take(int $id, string $csrf, mixed $message = null, bool $withMessage = false): array
    {
        $body = ($withMessage || $message !== null) ? ['message' => $message] : [];

        return $this->call('POST', "/api/listings/$id/take", $body, ['X-CSRF-Token' => $csrf]);
    }

    /** @return array{int,string} listing id, taker csrf (taker signed in) */
    private function listingAndTaker(): array
    {
        $id = $this->createListing($this->signUp('owner@take.test', 'Właściciel'));

        return [$id, $this->signUp('taker@take.test', 'Przyjmujący')];
    }

    public function testTakeoverReturns201AndListingLeavesBoard(): void
    {
        [$id, $csrf] = $this->listingAndTaker();
        [$s, $b] = $this->take($id, $csrf, '  Chętnie pomogę  ');
        $this->assertSame(201, $s, json_encode($b));
        $this->assertSame($id, $b['listing_id']);
        $this->assertGreaterThan(0, $b['takeover_id']);
        $this->assertSame('Chętnie pomogę', self::$pdo->query("SELECT message FROM takeovers WHERE listing_id = $id")->fetchColumn());

        [, $list] = $this->call('GET', '/api/listings?per_page=50');
        $this->assertNotContains($id, array_column($list['items'], 'id'));
    }

    public function testSecondTakeoverIs409AlreadyTaken(): void
    {
        [$id, $csrf] = $this->listingAndTaker();
        $this->take($id, $csrf);
        $csrf2 = $this->signUp('second@take.test');
        [$s, $b] = $this->take($id, $csrf2);
        $this->assertSame(409, $s);
        $this->assertSame('already_taken', $b['error']['code']);
        $this->assertSame(1, (int) self::$pdo->query("SELECT COUNT(*) FROM takeovers WHERE listing_id = $id")->fetchColumn());
    }

    public function testRetakeBySameUserIs409(): void
    {
        [$id, $csrf] = $this->listingAndTaker();
        $this->take($id, $csrf);
        [$s, $b] = $this->take($id, $csrf);
        $this->assertSame(409, $s);
        $this->assertSame('already_taken', $b['error']['code']);
    }

    public function testOwnListingIs403AndStaysActive(): void
    {
        $csrf = $this->signUp('owner@take.test');
        $id = $this->createListing($csrf);
        [$s, $b] = $this->take($id, $csrf);
        $this->assertSame(403, $s);
        $this->assertSame('own_listing', $b['error']['code']);
        $this->assertSame('active', self::$pdo->query("SELECT status FROM listings WHERE id = $id")->fetchColumn());
    }

    public function testMissingListingIs404(): void
    {
        [, $csrf] = $this->listingAndTaker();
        [$s] = $this->take(99999999, $csrf);
        $this->assertSame(404, $s);
    }

    public function testClosedListingIs409(): void
    {
        [$id, $csrf] = $this->listingAndTaker();
        self::$pdo->exec("UPDATE listings SET status = 'closed' WHERE id = $id");
        [$s, $b] = $this->take($id, $csrf);
        $this->assertSame(409, $s);
        $this->assertSame('already_taken', $b['error']['code']);
    }

    public function testLoggedOutIsRejectedByCsrfCheck(): void
    {
        [$id, $csrf] = $this->listingAndTaker();
        $this->call('POST', '/api/auth/logout', null, ['X-CSRF-Token' => $csrf]);
        [$s, $b] = $this->take($id, $csrf);
        $this->assertSame(403, $s);
        $this->assertSame('csrf_failed', $b['error']['code']);
    }

    public function testMessageValidation(): void
    {
        [$id, $csrf] = $this->listingAndTaker();
        foreach ([123, true, [], ['a'], str_repeat('a', 501)] as $bad) {
            [$s, $b] = $this->take($id, $csrf, $bad);
            $this->assertSame(422, $s, json_encode($bad));
            $this->assertArrayHasKey('message', $b['error']['fields']);
        }
        $this->assertSame('active', self::$pdo->query("SELECT status FROM listings WHERE id = $id")->fetchColumn());

        [$s] = $this->take($id, $csrf, '   ', true); // blank => NULL
        $this->assertSame(201, $s);
        $this->assertNull(self::$pdo->query("SELECT message FROM takeovers WHERE listing_id = $id")->fetchColumn());
    }

    public function testMessageOf500CharsIsAccepted(): void
    {
        [$id, $csrf] = $this->listingAndTaker();
        [$s] = $this->take($id, $csrf, str_repeat('ż', 500));
        $this->assertSame(201, $s);
    }

    public function testAuthorSeesTakerEmailInMyListings(): void
    {
        [$id, $csrf] = $this->listingAndTaker();
        $this->take($id, $csrf, 'Zadzwonię jutro');
        $this->signUp('owner2@take.test'); // unrelated user sees nothing of it
        [, $none] = $this->call('GET', '/api/me/listings?status=taken');
        $this->assertSame([], $none['items']);

        file_put_contents($this->jar, '');
        [, $login] = $this->call('POST', '/api/auth/login', ['email' => 'owner@take.test', 'password' => 'tajnehaslo1']);
        [$s, $b] = $this->call('GET', '/api/me/listings?status=taken');
        $this->assertSame(200, $s);
        $this->assertCount(1, $b['items']);
        $item = $b['items'][0];
        $this->assertSame($id, $item['id']);
        $this->assertSame('taken', $item['status']);
        $this->assertSame(['display_name' => 'Przyjmujący', 'email' => 'taker@take.test'], $item['taken_by']);
        $this->assertSame('Zadzwonię jutro', $item['message']);
        $this->assertNotEmpty($item['taken_at']);
        foreach (['title', 'category', 'city', 'price_type', 'price_amount', 'upvotes', 'downvotes', 'score', 'created_at', 'type'] as $k) {
            $this->assertArrayHasKey($k, $item);
        }

        [, $active] = $this->call('GET', '/api/me/listings');
        $this->assertSame([], $active['items']);
        [$s] = $this->call('GET', '/api/me/listings?status=bogus');
        $this->assertSame(422, $s);
    }

    public function testMyListingsActiveHasNoTakerDataAndIsNewestFirst(): void
    {
        $csrf = $this->signUp('owner@take.test');
        $a = $this->createListing($csrf, 'TK Pierwsze');
        $b = $this->createListing($csrf, 'TK Drugie');
        [, $r] = $this->call('GET', '/api/me/listings');
        $this->assertSame([$b, $a], array_column($r['items'], 'id'));
        $this->assertArrayNotHasKey('taken_by', $r['items'][0]);
    }

    public function testMyTakeoversShowsAuthorContact(): void
    {
        [$id, $csrf] = $this->listingAndTaker();
        $this->take($id, $csrf, 'Biorę');
        [$s, $b] = $this->call('GET', '/api/me/takeovers');
        $this->assertSame(200, $s);
        $this->assertCount(1, $b['items']);
        $this->assertSame($id, $b['items'][0]['id']);
        $this->assertSame(['display_name' => 'Właściciel', 'email' => 'owner@take.test'], $b['items'][0]['author']);
        $this->assertSame('Biorę', $b['items'][0]['message']);
        $this->assertNotEmpty($b['items'][0]['taken_at']);
    }

    public function testMeEndpointsRequireLogin(): void
    {
        file_put_contents($this->jar, '');
        foreach (['/api/me/listings', '/api/me/takeovers'] as $p) {
            [$s] = $this->call('GET', $p);
            $this->assertSame(401, $s, $p);
        }
    }

    public function testDetailOfTakenListingVisibilityAndContacts(): void
    {
        [$id, $csrf] = $this->listingAndTaker();
        $this->take($id, $csrf);

        [$s, $b] = $this->call('GET', "/api/listings/$id"); // taker
        $this->assertSame(200, $s);
        $this->assertSame('owner@take.test', $b['author']['email']);
        $this->assertArrayNotHasKey('taken_by', $b);

        $this->signUp('third@take.test');
        [$s] = $this->call('GET', "/api/listings/$id");
        $this->assertSame(404, $s);

        file_put_contents($this->jar, '');
        [$s] = $this->call('GET', "/api/listings/$id"); // anonymous
        $this->assertSame(404, $s);

        $this->call('POST', '/api/auth/login', ['email' => 'owner@take.test', 'password' => 'tajnehaslo1']);
        [$s, $b] = $this->call('GET', "/api/listings/$id"); // author
        $this->assertSame(200, $s);
        $this->assertSame('taker@take.test', $b['taken_by']['email']);
    }

    public function testActiveDetailNeverLeaksEmails(): void
    {
        [$id] = $this->listingAndTaker();
        [, $b] = $this->call('GET', "/api/listings/$id");
        $this->assertStringNotContainsString('@take.test', json_encode($b));
    }

    /** Spawns one worker per user; each reports "ready", then all race on a shared start file. @return array<int,array> */
    private function raceTake(int $listingId, array $userIds): array
    {
        $root = dirname(__DIR__, 3);
        $start = sys_get_temp_dir() . '/tkstart_' . bin2hex(random_bytes(6));
        $procs = [];
        $results = [];
        try {
            foreach ($userIds as $uid) {
                $p = proc_open(
                    [PHP_BINARY, __DIR__ . '/fixtures/takeover_worker.php', (string) $uid, (string) $listingId, $start],
                    [0 => ['file', '/dev/null', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']],
                    $pipes,
                    $root,
                    array_merge(getenv(), ['DB_NAME' => 'swapit_test'])
                );
                $this->assertIsResource($p, 'proc_open failed');
                $procs[$uid] = [$p, $pipes];
            }
            foreach ($procs as $uid => [, $pipes]) {
                $line = fgets($pipes[1]);
                if ($line !== "ready\n") { // read stderr only on failure: it would block until the worker exits
                    $this->fail("worker $uid did not become ready");
                }
            }
            touch($start);
            foreach ($procs as $uid => [$p, $pipes]) {
                $out = stream_get_contents($pipes[1]);
                $err = stream_get_contents($pipes[2]);
                fclose($pipes[1]);
                fclose($pipes[2]);
                $procs[$uid] = null;
                $code = proc_close($p);
                $this->assertSame(0, $code, "worker $uid failed ($code): $err | $out");
                $results[$uid] = json_decode(trim($out), true);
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

        return $results;
    }

    public function testConcurrentTakeoversYieldExactlyOneWinner(): void
    {
        $id = $this->createListing($this->signUp('owner@take.test'));
        $users = [];
        $st = self::$pdo->prepare('INSERT INTO users (email, password_hash, display_name, city_id) VALUES (?, ?, ?, 1)');
        for ($i = 1; $i <= 5; $i++) {
            $st->execute(["c$i@take.test", 'x', "Konkurent $i"]);
            $users[] = (int) self::$pdo->lastInsertId();
        }

        $results = $this->raceTake($id, $users);

        $wins = array_filter($results, fn ($r) => $r['ok'] === true);
        $this->assertCount(1, $wins, json_encode($results));
        foreach ($results as $r) {
            if ($r['ok'] === false) {
                $this->assertSame(409, $r['status']);
                $this->assertSame('already_taken', $r['code']);
            }
        }
        $this->assertSame(1, (int) self::$pdo->query("SELECT COUNT(*) FROM takeovers WHERE listing_id = $id")->fetchColumn());
        $this->assertSame('taken', self::$pdo->query("SELECT status FROM listings WHERE id = $id")->fetchColumn());
        $winner = array_key_first($wins);
        $this->assertSame($winner, (int) self::$pdo->query("SELECT user_id FROM takeovers WHERE listing_id = $id")->fetchColumn());
    }
}
