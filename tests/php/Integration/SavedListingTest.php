<?php

declare(strict_types=1);

namespace Tests\Integration;

final class SavedListingTest extends HttpServerTestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        $this->cleanup();
    }

    protected function tearDown(): void
    {
        $this->cleanup();
        parent::tearDown();
    }

    private function cleanup(): void
    {
        self::$pdo->exec("DELETE FROM listings WHERE title LIKE 'SV %'");
        self::$pdo->exec("DELETE FROM users WHERE email LIKE '%@saved.test'");
    }

    private function signUp(string $email): string
    {
        file_put_contents($this->jar, '');
        [, $body] = $this->call('POST', '/api/auth/register', ['email' => $email, 'password' => 'tajnehaslo1', 'display_name' => 'Zapisujący']);

        return $body['csrf_token'];
    }

    private function createListing(string $csrf, string $title = 'SV Ogłoszenie do zapisu'): int
    {
        [$s, $b] = $this->call('POST', '/api/listings', [
            'type' => 'offer', 'category_id' => 1, 'title' => $title,
            'description' => 'Opis ogłoszenia na potrzeby testów zapisanych.', 'price_type' => 'free', 'city_id' => 1,
        ], ['X-CSRF-Token' => $csrf]);
        $this->assertSame(201, $s, json_encode($b));

        return $b['id'];
    }

    private function save(int $id, string $csrf): array
    {
        return $this->call('PUT', "/api/listings/$id/save", null, ['X-CSRF-Token' => $csrf]);
    }

    private function unsave(int $id, string $csrf): array
    {
        return $this->call('DELETE', "/api/listings/$id/save", null, ['X-CSRF-Token' => $csrf]);
    }

    /** @return array{int,string} listing id, saver csrf (saver is signed in) */
    private function listingAndSaver(string $title = 'SV Ogłoszenie do zapisu'): array
    {
        $id = $this->createListing($this->signUp('owner@saved.test'), $title);

        return [$id, $this->signUp('saver@saved.test')];
    }

    private function rows(int $id): int
    {
        return (int) self::$pdo->query("SELECT COUNT(*) FROM saved_listings WHERE listing_id = $id")->fetchColumn();
    }

    public function testSaveReturnsExactBodyAndListsItem(): void
    {
        [$id, $csrf] = $this->listingAndSaver();
        [$s, $b] = $this->save($id, $csrf);
        $this->assertSame(200, $s);
        $this->assertSame(['listing_id' => $id, 'saved' => true], $b);

        [$s, $b] = $this->call('GET', '/api/me/saved');
        $this->assertSame(200, $s);
        $this->assertCount(1, $b['items']);
        $item = $b['items'][0];
        $this->assertSame($id, $item['id']);
        $this->assertTrue($item['is_saved']);
        $this->assertIsString($item['saved_at']);
        $this->assertArrayHasKey('my_vote', $item);
        $this->assertArrayHasKey('title', $item);
    }

    public function testSaveTwiceIsIdempotent(): void
    {
        [$id, $csrf] = $this->listingAndSaver();
        $this->save($id, $csrf);
        [$s, $b] = $this->save($id, $csrf);
        $this->assertSame(200, $s);
        $this->assertSame(['listing_id' => $id, 'saved' => true], $b);
        $this->assertSame(1, $this->rows($id));
    }

    public function testResaveKeepsOriginalCreatedAt(): void
    {
        [$id, $csrf] = $this->listingAndSaver();
        $this->save($id, $csrf);
        self::$pdo->exec("UPDATE saved_listings SET created_at = '2026-01-01 10:00:00' WHERE listing_id = $id");
        $before = self::$pdo->query("SELECT created_at FROM saved_listings WHERE listing_id = $id")->fetchColumn();

        [$s, $b] = $this->save($id, $csrf);
        $this->assertSame(200, $s);
        $this->assertSame(['listing_id' => $id, 'saved' => true], $b);
        $after = self::$pdo->query("SELECT created_at FROM saved_listings WHERE listing_id = $id")->fetchColumn();
        $this->assertSame('2026-01-01 10:00:00', $before);
        $this->assertSame($before, $after);
        $this->assertSame(1, $this->rows($id));
    }

    public function testUnsaveRemovesAndIsIdempotent(): void
    {
        [$id, $csrf] = $this->listingAndSaver();
        $this->save($id, $csrf);
        [$s, $b] = $this->unsave($id, $csrf);
        $this->assertSame(200, $s);
        $this->assertSame(['listing_id' => $id, 'saved' => false], $b);
        [, $b] = $this->call('GET', '/api/me/saved');
        $this->assertSame([], $b['items']);

        [$s] = $this->unsave($id, $csrf);
        $this->assertSame(200, $s);
        [$s, $b] = $this->unsave(99999999, $csrf);
        $this->assertSame(200, $s);
        $this->assertSame(['listing_id' => 99999999, 'saved' => false], $b);
    }

    public function testGuestListIs401(): void
    {
        file_put_contents($this->jar, '');
        [$s, $b] = $this->call('GET', '/api/me/saved');
        $this->assertSame(401, $s);
        $this->assertSame('unauthenticated', $b['error']['code']);
    }

    public function testGuestMutationsAreRejectedByCentralCsrf(): void
    {
        [$id] = $this->listingAndSaver();
        // The central CSRF check in public/api/index.php runs before routing. Logging out drops the session's
        // CSRF token, so the token sent here no longer matches and both PUT and DELETE get 403 csrf_failed
        // (same convention as VoteTest::testLoggedOutVoteIsRejectedByCentralCsrfCheckWith403).
        $csrf = $this->signUp('guest@saved.test');
        $this->call('POST', '/api/auth/logout', null, ['X-CSRF-Token' => $csrf]);
        foreach (['PUT', 'DELETE'] as $m) {
            [$s, $b] = $this->call($m, "/api/listings/$id/save", null, ['X-CSRF-Token' => $csrf]);
            $this->assertSame(403, $s, $m . json_encode($b));
            $this->assertSame('csrf_failed', $b['error']['code'], $m . json_encode($b));
        }
    }

    public function testMissingCsrfIs403(): void
    {
        [$id] = $this->listingAndSaver();
        [$s, $b] = $this->save($id, '');
        $this->assertSame(403, $s);
        $this->assertSame('csrf_failed', $b['error']['code']);
    }

    public function testNonexistentIs404(): void
    {
        [, $csrf] = $this->listingAndSaver();
        [$s, $b] = $this->save(99999999, $csrf);
        $this->assertSame(404, $s);
        $this->assertSame('not_found', $b['error']['code']);
    }

    public function testOwnListingIs403(): void
    {
        $csrf = $this->signUp('owner@saved.test');
        $id = $this->createListing($csrf);
        [$s, $b] = $this->save($id, $csrf);
        $this->assertSame(403, $s);
        $this->assertSame('own_listing', $b['error']['code']);
    }

    public function testClosedAndExpiredAre409(): void
    {
        [$id, $csrf] = $this->listingAndSaver();
        self::$pdo->exec("UPDATE listings SET status = 'closed' WHERE id = $id");
        [$s, $b] = $this->save($id, $csrf);
        $this->assertSame(409, $s);
        $this->assertSame('not_active', $b['error']['code']);

        self::$pdo->exec("UPDATE listings SET status = 'active', available_to = CURDATE() - INTERVAL 1 DAY WHERE id = $id");
        [$s, $b] = $this->save($id, $csrf);
        $this->assertSame(409, $s);
        $this->assertSame('not_active', $b['error']['code']);
        $this->assertSame(0, $this->rows($id));
    }

    public function testExpiredSaveIsPrunedOnListing(): void
    {
        [$id, $csrf] = $this->listingAndSaver();
        $this->save($id, $csrf);
        self::$pdo->exec("UPDATE listings SET available_to = CURDATE() - INTERVAL 1 DAY WHERE id = $id");
        [, $b] = $this->call('GET', '/api/me/saved');
        $this->assertSame([], $b['items']);
        $this->assertSame(0, $this->rows($id));
    }

    public function testAvailableToTodayStillListed(): void
    {
        [$id, $csrf] = $this->listingAndSaver();
        $this->save($id, $csrf);
        self::$pdo->exec("UPDATE listings SET available_to = CURDATE() WHERE id = $id");
        [, $b] = $this->call('GET', '/api/me/saved');
        $this->assertCount(1, $b['items']);
        $this->assertSame(1, $this->rows($id));
    }

    public function testHardDeleteCascades(): void
    {
        [$id, $csrf] = $this->listingAndSaver();
        $this->save($id, $csrf);
        self::$pdo->exec("DELETE FROM listings WHERE id = $id");
        $this->assertSame(0, $this->rows($id));
    }

    public function testNewestSavedFirst(): void
    {
        $ownerCsrf = $this->signUp('owner@saved.test');
        $a = $this->createListing($ownerCsrf, 'SV Pierwsze');
        $b = $this->createListing($ownerCsrf, 'SV Drugie');
        $csrf = $this->signUp('saver@saved.test');
        $this->save($a, $csrf);
        $this->save($b, $csrf);
        self::$pdo->exec("UPDATE saved_listings SET created_at = created_at - INTERVAL 1 HOUR WHERE listing_id = $a");
        [, $body] = $this->call('GET', '/api/me/saved');
        $this->assertSame([$b, $a], array_column($body['items'], 'id'));
    }

    private function take(int $id, string $csrf): array
    {
        return $this->call('POST', "/api/listings/$id/take", [], ['X-CSRF-Token' => $csrf]);
    }

    private function findItem(array $items, int $id): ?array
    {
        foreach ($items as $it) {
            if ($it['id'] === $id) {
                return $it;
            }
        }

        return null;
    }

    public function testTakeoverRemovesAllSavesAndEmptiesLists(): void
    {
        $id = $this->createListing($this->signUp('owner@saved.test'));
        $a = $this->signUp('a@saved.test');
        $this->save($id, $a);
        $b = $this->signUp('b@saved.test');
        $this->save($id, $b);
        $this->assertSame(2, $this->rows($id));
        $taker = $this->signUp('taker@saved.test');
        [$s] = $this->take($id, $taker);
        $this->assertSame(201, $s);
        $this->assertSame(0, $this->rows($id));
        foreach (['a@saved.test', 'b@saved.test'] as $email) {
            file_put_contents($this->jar, '');
            $this->call('POST', '/api/auth/login', ['email' => $email, 'password' => 'tajnehaslo1']);
            [, $body] = $this->call('GET', '/api/me/saved');
            $this->assertSame([], $body['items']);
        }
    }

    public function testCloseRemovesSaves(): void
    {
        $ownerCsrf = $this->signUp('owner@saved.test');
        $id = $this->createListing($ownerCsrf);
        $this->signUp('saver@saved.test');
        $this->assertSame(0, $this->rows($id));
        self::$pdo->exec("INSERT INTO saved_listings (user_id, listing_id) SELECT id, $id FROM users WHERE email = 'saver@saved.test'");
        $this->assertSame(1, $this->rows($id));
        file_put_contents($this->jar, '');
        [, $login] = $this->call('POST', '/api/auth/login', ['email' => 'owner@saved.test', 'password' => 'tajnehaslo1']);
        [$s] = $this->call('DELETE', "/api/listings/$id", null, ['X-CSRF-Token' => $login['csrf_token']]);
        $this->assertSame(204, $s);
        $this->assertSame(0, $this->rows($id));
    }

    public function testFailedTakeDeletesNothing(): void
    {
        $ownerCsrf = $this->signUp('owner@saved.test');
        $id = $this->createListing($ownerCsrf);
        $this->signUp('saver@saved.test');
        self::$pdo->exec("INSERT INTO saved_listings (user_id, listing_id) SELECT id, $id FROM users WHERE email = 'saver@saved.test'");
        // own listing
        file_put_contents($this->jar, '');
        [, $login] = $this->call('POST', '/api/auth/login', ['email' => 'owner@saved.test', 'password' => 'tajnehaslo1']);
        [$s] = $this->take($id, $login['csrf_token']);
        $this->assertSame(403, $s);
        $this->assertSame(1, $this->rows($id));
        // already taken: re-insert the row after a successful take, a second take must not delete it
        $this->take($id, $this->signUp('taker@saved.test'));
        self::$pdo->exec("INSERT INTO saved_listings (user_id, listing_id) SELECT id, $id FROM users WHERE email = 'saver@saved.test'");
        [$s] = $this->take($id, $this->signUp('second@saved.test'));
        $this->assertSame(409, $s);
        $this->assertSame(1, $this->rows($id));
    }

    public function testIsSavedFlagInListAndDetail(): void
    {
        $id = $this->createListing($this->signUp('owner@saved.test'), 'SV Flaga is_saved');
        $saver = $this->signUp('saver@saved.test');
        $this->save($id, $saver);
        $check = function (bool $expected) use ($id): void {
            [, $list] = $this->call('GET', '/api/listings?sort=newest&q=' . rawurlencode('SV Flaga is_saved'));
            $item = $this->findItem($list['items'], $id);
            $this->assertNotNull($item);
            $this->assertSame($expected, $item['is_saved']);
            [$s, $detail] = $this->call('GET', "/api/listings/$id");
            $this->assertSame(200, $s);
            $this->assertSame($expected, $detail['is_saved']);
        };
        $check(true);
        $this->signUp('other@saved.test');
        $check(false);
        file_put_contents($this->jar, '');
        $check(false);
    }

    public function testIsSavedFalseForExpiredListing(): void
    {
        [$id, $saver] = $this->listingAndSaver();
        $this->save($id, $saver);
        [, $before] = $this->call('GET', "/api/listings/$id");
        $this->assertTrue($before['is_saved']);
        self::$pdo->exec("UPDATE listings SET available_to = CURDATE() - INTERVAL 1 DAY WHERE id = $id");
        [$s, $detail] = $this->call('GET', "/api/listings/$id");
        $this->assertSame(200, $s);
        $this->assertFalse($detail['is_saved']);
    }
}
