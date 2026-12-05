<?php

declare(strict_types=1);

namespace Tests\Integration;

final class QuestTest extends HttpServerTestCase
{
    private string $csrf = '';
    private int $uid = 0;

    protected function setUp(): void
    {
        parent::setUp();
        $this->clean();
        [, $b] = $this->call('POST', '/api/auth/register', ['email' => 'q1@quest.test', 'password' => 'tajnehaslo1', 'display_name' => 'Questowy']);
        $this->csrf = $b['csrf_token'];
        $this->uid = $b['user']['id'];
    }

    protected function tearDown(): void
    {
        $this->clean();
        parent::tearDown();
    }

    private function clean(): void
    {
        self::$pdo->exec("DELETE FROM listings WHERE title LIKE 'QT %'");
        self::$pdo->exec("DELETE FROM users WHERE email LIKE '%@quest.test'");
    }

    private function items(): array
    {
        [$s, $b] = $this->call('GET', '/api/me/quests');
        $this->assertSame(200, $s);

        return array_column($b['items'], null, 'key');
    }

    private function claim(string $key): array
    {
        return $this->call('POST', "/api/me/quests/$key/claim", [], ['X-CSRF-Token' => $this->csrf]);
    }

    private function addListing(): int
    {
        [$s, $b] = $this->call('POST', '/api/listings', [
            'type' => 'offer', 'category_id' => 1, 'title' => 'QT Ogłoszenie zadaniowe',
            'description' => 'Opis ogłoszenia na potrzeby testów zadań.', 'price_type' => 'free', 'city_id' => 1,
        ], ['X-CSRF-Token' => $this->csrf]);
        $this->assertSame(201, $s, json_encode($b));

        return $b['id'];
    }

    public function testNewUserSeesFourQuestsWithZeroProgress(): void
    {
        [, $b] = $this->call('GET', '/api/me/quests');
        $this->assertSame(['weekly_purchase', 'weekly_completion', 'weekly_votes', 'profile_complete'], array_column($b['items'], 'key'));
        $this->assertMatchesRegularExpression('/^\d{4}-W\d{2}$/', $b['period']['key']);
        $this->assertSame('Monday', (new \DateTimeImmutable($b['period']['starts_on']))->format('l'));
        $this->assertSame('Sunday', (new \DateTimeImmutable($b['period']['ends_on']))->format('l'));
        $first = $b['items'][0];
        $this->assertSame('Skorzystaj z 1 oferty', $first['title']);
        $this->assertSame('Zamów pomoc lub skorzystaj z oferty. Liczy się, gdy potwierdzisz realizację.', $first['description']);
        $this->assertSame([1, 0, 20, 'weekly', false, false], [$first['target'], $first['progress'], $first['reward'], $first['period'], $first['claimed'], $first['claimable']]);
        foreach ($b['items'] as $i) {
            $this->assertSame(0, $i['progress']);
            $this->assertFalse($i['claimable']);
            $this->assertFalse($i['claimed']);
        }
        $this->assertSame(['weekly', 'weekly', 'weekly', 'once'], array_column($b['items'], 'period'));
        $this->assertSame([20, 30, 10, 15], array_column($b['items'], 'reward'));
        $this->assertSame([1, 1, 3, 1], array_column($b['items'], 'target'));
    }

    private function otherUser(): int
    {
        self::$pdo->prepare("INSERT INTO users (email, password_hash, display_name) VALUES ('o@quest.test', 'x', 'Inny')")->execute();

        return (int) self::$pdo->lastInsertId();
    }

    /** Completed takeover this week where $payer pays $provider (offer taken by payer). */
    private function completedPurchase(int $payer, int $provider): int
    {
        $ins = self::$pdo->prepare("INSERT INTO listings (user_id, type, category_id, title, description, price_type, city_id, lat, lng) VALUES (?, 'offer', 1, 'QT zakup', 'Opis oferty do testu.', 'free', 1, 52.0, 21.0)");
        $ins->execute([$provider]);
        $lid = (int) self::$pdo->lastInsertId();
        self::$pdo->exec("INSERT INTO takeovers (listing_id, user_id, message, completed_at) VALUES ($lid, $payer, 'm', NOW())");

        return $lid;
    }

    public function testPurchaseCountsPayerOnlyAndClaimPays20(): void
    {
        $oid = $this->otherUser();
        $this->completedPurchase($oid, $this->uid); // I am the provider
        $this->assertSame(0, $this->items()['weekly_purchase']['progress']);
        $this->completedPurchase($this->uid, $oid); // I am the payer
        $q = $this->items()['weekly_purchase'];
        $this->assertSame(1, $q['progress']);
        $this->assertTrue($q['claimable']);
        [$s, $b] = $this->claim('weekly_purchase');
        $this->assertSame(200, $s, json_encode($b));
        $this->assertSame('quest_reward', $b['transaction']['kind']);
        $this->assertSame('Zadanie: Skorzystaj z 1 oferty', $b['transaction']['description']);
        $this->assertSame(20, $b['transaction']['amount']);
        $this->assertSame(120, $b['balance']);
        $q = $this->items()['weekly_purchase'];
        $this->assertTrue($q['claimed']);
        $this->assertFalse($q['claimable']);
    }

    public function testPurchaseCountsPayerOfNeed(): void
    {
        $oid = $this->otherUser();
        $ins = self::$pdo->prepare("INSERT INTO listings (user_id, type, category_id, title, description, price_type, city_id, lat, lng) VALUES (?, 'need', 1, 'QT potrzeba', 'Opis potrzeby do testu.', 'free', 1, 52.0, 21.0)");
        $ins->execute([$this->uid]);
        $lid = (int) self::$pdo->lastInsertId();
        self::$pdo->exec("INSERT INTO takeovers (listing_id, user_id, message, completed_at) VALUES ($lid, $oid, 'm', NOW())");
        $this->assertSame(1, $this->items()['weekly_purchase']['progress']);
    }

    public function testCreatingListingAdvancesNoQuest(): void
    {
        $this->addListing();
        foreach (['weekly_purchase', 'weekly_completion', 'weekly_votes'] as $k) {
            $this->assertSame(0, $this->items()[$k]['progress'], $k);
        }
        $this->assertArrayNotHasKey('weekly_listing', $this->items());
    }

    public function testPurchaseFromPreviousWeekDoesNotCount(): void
    {
        $lid = $this->completedPurchase($this->uid, $this->otherUser());
        self::$pdo->exec("UPDATE takeovers SET completed_at = NOW() - INTERVAL 8 DAY WHERE listing_id = $lid");
        $this->assertSame(0, $this->items()['weekly_purchase']['progress']);
    }

    public function testClaimIncomplete409(): void
    {
        [$s, $b] = $this->claim('weekly_purchase');
        $this->assertSame(409, $s);
        $this->assertSame('quest_incomplete', $b['error']['code']);
    }

    public function testClaimTwiceRewardsOnce(): void
    {
        $this->completedPurchase($this->uid, $this->otherUser());
        [$s1] = $this->claim('weekly_purchase');
        [$s2, $b2] = $this->claim('weekly_purchase');
        $this->assertSame(200, $s1);
        $this->assertSame(409, $s2);
        $this->assertSame('quest_claimed', $b2['error']['code']);
        $n = self::$pdo->query("SELECT COUNT(*) FROM sc_transactions WHERE user_id = {$this->uid} AND kind = 'quest_reward'")->fetchColumn();
        $this->assertSame(1, (int) $n);
        $n = self::$pdo->query("SELECT COUNT(*) FROM quest_claims WHERE user_id = {$this->uid}")->fetchColumn();
        $this->assertSame(1, (int) $n);
    }

    public function testProfileQuestOnce(): void
    {
        $this->assertSame(0, $this->items()['profile_complete']['progress']);
        $this->call('PATCH', '/api/me/profile', ['city_id' => 1, 'bio' => 'Za krótko'], ['X-CSRF-Token' => $this->csrf]);
        $this->assertFalse($this->items()['profile_complete']['claimable']);
        $this->call('PATCH', '/api/me/profile', ['bio' => 'Lubię pomagać sąsiadom w naprawach.'], ['X-CSRF-Token' => $this->csrf]);
        $q = $this->items()['profile_complete'];
        $this->assertTrue($q['claimable']);
        $this->assertSame('once', $q['period']);
        [$s, $b] = $this->claim('profile_complete');
        $this->assertSame(200, $s);
        $this->assertSame(115, $b['balance']);
        $this->assertSame('once', self::$pdo->query("SELECT period_key FROM quest_claims WHERE user_id = {$this->uid}")->fetchColumn());
        [$s, $b] = $this->claim('profile_complete');
        $this->assertSame(409, $s);
        $this->assertSame('quest_claimed', $b['error']['code']);
        $this->assertTrue($this->items()['profile_complete']['claimed']);
    }

    public function testVotesProgressCapsAtTarget(): void
    {
        $ids = [];
        for ($i = 0; $i < 4; $i++) {
            $ids[] = $this->addListing();
        }
        // own listings may not be votable; insert votes directly
        $others = [];
        foreach ($ids as $id) {
            self::$pdo->exec("INSERT INTO votes (user_id, listing_id, value) VALUES ({$this->uid}, $id, 1)");
        }
        $q = $this->items()['weekly_votes'];
        $this->assertSame(3, $q['progress']);
        $this->assertTrue($q['claimable']);
        [$s, $b] = $this->claim('weekly_votes');
        $this->assertSame(200, $s);
        $this->assertSame(10, $b['transaction']['amount']);
    }

    public function testCompletionCountsProviderThisWeekOnly(): void
    {
        $other = self::$pdo->prepare("INSERT INTO users (email, password_hash, display_name) VALUES ('o@quest.test', 'x', 'Inny')");
        $other->execute();
        $oid = (int) self::$pdo->lastInsertId();
        // an offer authored by me (provider), taken by other (payer) and completed this week
        $ins = self::$pdo->prepare("INSERT INTO listings (user_id, type, category_id, title, description, price_type, city_id, lat, lng) VALUES (?, 'offer', 1, 'QT oferta', 'Opis oferty do testu.', 'free', 1, 52.0, 21.0)");
        $ins->execute([$this->uid]);
        $lid = (int) self::$pdo->lastInsertId();
        self::$pdo->exec("INSERT INTO takeovers (listing_id, user_id, message, completed_at) VALUES ($lid, $oid, 'm', NOW())");
        $q = $this->items()['weekly_completion'];
        $this->assertSame(1, $q['progress']);
        $this->assertTrue($q['claimable']);
        self::$pdo->exec("UPDATE takeovers SET completed_at = NOW() - INTERVAL 8 DAY WHERE listing_id = $lid");
        $this->assertSame(0, $this->items()['weekly_completion']['progress']);
    }

    public function testCompletionCountsTakerOfNeedAsProvider(): void
    {
        $other = self::$pdo->prepare("INSERT INTO users (email, password_hash, display_name) VALUES ('o@quest.test', 'x', 'Inny')");
        $other->execute();
        $oid = (int) self::$pdo->lastInsertId();
        // a need authored by other (payer), taken by me (provider)
        $ins = self::$pdo->prepare("INSERT INTO listings (user_id, type, category_id, title, description, price_type, city_id, lat, lng) VALUES (?, 'need', 1, 'QT potrzeba', 'Opis potrzeby do testu.', 'free', 1, 52.0, 21.0)");
        $ins->execute([$oid]);
        $lid = (int) self::$pdo->lastInsertId();
        self::$pdo->exec("INSERT INTO takeovers (listing_id, user_id, message, completed_at) VALUES ($lid, {$this->uid}, 'm', NOW())");
        $this->assertSame(1, $this->items()['weekly_completion']['progress']);
    }

    public function testCompletionDoesNotCountPayer(): void
    {
        $other = self::$pdo->prepare("INSERT INTO users (email, password_hash, display_name) VALUES ('o@quest.test', 'x', 'Inny')");
        $other->execute();
        $oid = (int) self::$pdo->lastInsertId();
        // my need taken by other -> I am payer
        $ins = self::$pdo->prepare("INSERT INTO listings (user_id, type, category_id, title, description, price_type, city_id, lat, lng) VALUES (?, ?, 1, 'QT płatnik', 'Opis ogłoszenia do testu.', 'free', 1, 52.0, 21.0)");
        $ins->execute([$this->uid, 'need']);
        $lid = (int) self::$pdo->lastInsertId();
        self::$pdo->exec("INSERT INTO takeovers (listing_id, user_id, message, completed_at) VALUES ($lid, $oid, 'm', NOW())");
        // other's offer taken by me -> I am payer
        $ins->execute([$oid, 'offer']);
        $lid2 = (int) self::$pdo->lastInsertId();
        self::$pdo->exec("INSERT INTO takeovers (listing_id, user_id, message, completed_at) VALUES ($lid2, {$this->uid}, 'm', NOW())");
        $q = $this->items()['weekly_completion'];
        $this->assertSame(0, $q['progress']);
        $this->assertFalse($q['claimable']);
    }

    public function testUnknownQuest404(): void
    {
        [$s, $b] = $this->claim('nope');
        $this->assertSame(404, $s);
        $this->assertSame('unknown_quest', $b['error']['code']);
    }

    public function testRequiresLogin(): void
    {
        file_put_contents($this->jar, '');
        [$s] = $this->call('GET', '/api/me/quests');
        $this->assertSame(401, $s);
    }
}
