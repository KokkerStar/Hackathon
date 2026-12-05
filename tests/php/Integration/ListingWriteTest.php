<?php

declare(strict_types=1);

namespace Tests\Integration;

final class ListingWriteTest extends HttpServerTestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        self::$pdo->exec("DELETE FROM listings WHERE title LIKE 'WT %' OR title LIKE '<script>%'");
        self::$pdo->exec("DELETE FROM users WHERE email LIKE '%@write.test'");
    }

    /** Registers a user in this test's cookie jar; returns the CSRF token. */
    private function signUp(string $email = 'ola@write.test'): string
    {
        [, $body] = $this->call('POST', '/api/auth/register', ['email' => $email, 'password' => 'tajnehaslo1', 'display_name' => 'Ola Test']);

        return $body['csrf_token'];
    }

    private function valid(array $over = []): array
    {
        return array_merge([
            'type' => 'offer',
            'category_id' => 1,
            'title' => 'WT Korepetycje z matematyki',
            'description' => 'Pomagam w nauce matematyki, poziom liceum i podstawówka.',
            'price_type' => 'fixed',
            'price_amount' => 520,
            'city_id' => 1,
        ], $over);
    }

    private function create(string $csrf, array $over = []): int
    {
        [$s, $b] = $this->call('POST', '/api/listings', $this->valid($over), ['X-CSRF-Token' => $csrf]);
        $this->assertSame(201, $s, json_encode($b));

        return $b['id'];
    }

    /** Switches this test's session to another user, returns the new CSRF token. */
    private function switchUser(string $email): string
    {
        file_put_contents($this->jar, '');

        return $this->signUp($email);
    }

    public function testCreatedListingAppearsOnBoard(): void
    {
        $csrf = $this->signUp();
        $id = $this->create($csrf);
        [$s, $list] = $this->call('GET', '/api/listings?q=Korepetycje&per_page=50');
        $this->assertSame(200, $s);
        $this->assertContains($id, array_column($list['items'], 'id'));
        [, $one] = $this->call('GET', "/api/listings/$id");
        $this->assertTrue($one['is_mine']);
        $this->assertSame('active', $one['status']);
        $cityLat = self::$pdo->query('SELECT lat FROM cities WHERE id = 1')->fetchColumn();
        $this->assertEqualsWithDelta((float) $cityLat, $one['lat'], 0.0001);
    }

    public function testAnonymousCreateIs401(): void
    {
        [$s] = $this->call('POST', '/api/listings', $this->valid());
        $this->assertContains($s, [401, 403]); // no session: CSRF or auth guard
        $csrf = $this->signUp();
        $this->call('POST', '/api/auth/logout', null, ['X-CSRF-Token' => $csrf]);
        [$s] = $this->call('POST', '/api/listings', $this->valid(), ['X-CSRF-Token' => $csrf]);
        $this->assertContains($s, [401, 403]);
    }

    public function testFixedWithoutAmountIs422OnPriceAmount(): void
    {
        $csrf = $this->signUp();
        [$s, $b] = $this->call('POST', '/api/listings', $this->valid(['price_amount' => null]), ['X-CSRF-Token' => $csrf]);
        $this->assertSame(422, $s);
        $this->assertArrayHasKey('price_amount', $b['error']['fields']);
    }

    public function testValidationLimitsAndUnknownRefs(): void
    {
        $csrf = $this->signUp();
        [$s, $b] = $this->call('POST', '/api/listings', $this->valid([
            'title' => 'abc', 'description' => 'krótki', 'type' => 'x', 'category_id' => 99999, 'city_id' => 99999,
            'price_type' => 'fixed', 'price_amount' => 1300001,
        ]), ['X-CSRF-Token' => $csrf]);
        $this->assertSame(422, $s);
        foreach (['title', 'description', 'type', 'category_id', 'city_id', 'price_amount'] as $f) {
            $this->assertArrayHasKey($f, $b['error']['fields'], $f);
        }
    }

    public function testAmountRoundTripsAsInteger(): void
    {
        $csrf = $this->signUp();
        $id = $this->create($csrf);
        [, $one] = $this->call('GET', "/api/listings/$id");
        $this->assertSame(520, $one['price_amount']);
    }

    public function testNonIntegerAmountIs422(): void
    {
        $csrf = $this->signUp();
        foreach (['12.5', 12.5, 1300001] as $bad) {
            [$s, $b] = $this->call('POST', '/api/listings', $this->valid(['price_amount' => $bad]), ['X-CSRF-Token' => $csrf]);
            $this->assertSame(422, $s);
            $this->assertArrayHasKey('price_amount', $b['error']['fields']);
        }
    }

    public function testAvailableToBeforeFromIs422(): void
    {
        $csrf = $this->signUp();
        [$s, $b] = $this->call('POST', '/api/listings', $this->valid(['available_from' => '2026-12-20', 'available_to' => '2026-12-10']), ['X-CSRF-Token' => $csrf]);
        $this->assertSame(422, $s);
        $this->assertArrayHasKey('available_to', $b['error']['fields']);
    }

    public function testFreeStoresNullAmount(): void
    {
        $csrf = $this->signUp();
        $id = $this->create($csrf, ['price_type' => 'free', 'price_amount' => 40]);
        $this->assertNull(self::$pdo->query("SELECT price_amount FROM listings WHERE id = $id")->fetchColumn());
    }

    public function testRetiredPriceTypesRejectedOnCreate(): void
    {
        $csrf = $this->signUp();
        foreach (['negotiable', 'exchange'] as $pt) {
            foreach ([null, 40] as $amount) {
                [$s, $b] = $this->call('POST', '/api/listings', $this->valid(['price_type' => $pt, 'price_amount' => $amount]), ['X-CSRF-Token' => $csrf]);
                $this->assertSame(422, $s, "$pt/" . var_export($amount, true));
                $this->assertSame('Nieprawidłowa wartość', $b['error']['fields']['price_type']);
            }
        }
    }

    public function testRetiredPriceTypesRejectedOnPatch(): void
    {
        $csrf = $this->signUp();
        $id = $this->create($csrf, ['price_type' => 'fixed', 'price_amount' => 40]);
        foreach (['negotiable', 'exchange'] as $pt) {
            [$s, $b] = $this->call('PATCH', "/api/listings/$id", ['price_type' => $pt], ['X-CSRF-Token' => $csrf]);
            $this->assertSame(422, $s, $pt);
            $this->assertArrayHasKey('price_type', $b['error']['fields']);
        }
        $this->assertSame('fixed', self::$pdo->query("SELECT price_type FROM listings WHERE id = $id")->fetchColumn());
    }

    public function testScriptTitleStoredAndReturnedLiterally(): void
    {
        $csrf = $this->signUp();
        $id = $this->create($csrf, ['title' => '<script>alert(1)</script>']);
        [, $one] = $this->call('GET', "/api/listings/$id");
        $this->assertSame('<script>alert(1)</script>', $one['title']);
    }

    public function testPatchByAuthorUpdatesMergedFields(): void
    {
        $csrf = $this->signUp();
        $id = $this->create($csrf);
        [$s] = $this->call('PATCH', "/api/listings/$id", ['title' => 'WT Nowy tytuł', 'price_type' => 'free', 'city_id' => 2], ['X-CSRF-Token' => $csrf]);
        $this->assertSame(200, $s);
        [, $one] = $this->call('GET', "/api/listings/$id");
        $this->assertSame('WT Nowy tytuł', $one['title']);
        $this->assertNull($one['price_amount']);
        $this->assertSame(2, $one['city']['id']);
        $lat = self::$pdo->query('SELECT lat FROM cities WHERE id = 2')->fetchColumn();
        $this->assertEqualsWithDelta((float) $lat, $one['lat'], 0.0001);
    }

    public function testPatchValidatesMergedResult(): void
    {
        $csrf = $this->signUp();
        $id = $this->create($csrf, ['price_type' => 'free', 'price_amount' => null, 'available_from' => '2026-12-10']);
        [$s, $b] = $this->call('PATCH', "/api/listings/$id", ['price_type' => 'fixed'], ['X-CSRF-Token' => $csrf]);
        $this->assertSame(422, $s);
        $this->assertArrayHasKey('price_amount', $b['error']['fields']);
        [$s, $b] = $this->call('PATCH', "/api/listings/$id", ['available_to' => '2026-12-01'], ['X-CSRF-Token' => $csrf]);
        $this->assertSame(422, $s);
        $this->assertArrayHasKey('available_to', $b['error']['fields']);
        [$s] = $this->call('PATCH', "/api/listings/$id", ['available_to' => null], ['X-CSRF-Token' => $csrf]);
        $this->assertSame(200, $s);
    }

    public function testPatchForeignListingIs403AndMissingIs404(): void
    {
        $csrf = $this->signUp();
        $id = $this->create($csrf);
        $other = $this->switchUser('ewa@write.test');
        [$s, $b] = $this->call('PATCH', "/api/listings/$id", ['title' => 'WT Przyjęte'], ['X-CSRF-Token' => $other]);
        $this->assertSame(403, $s);
        $this->assertSame('forbidden', $b['error']['code']);
        [$s] = $this->call('DELETE', "/api/listings/$id", null, ['X-CSRF-Token' => $other]);
        $this->assertSame(403, $s);
        [$s] = $this->call('PATCH', '/api/listings/99999999', ['title' => 'WT x y z'], ['X-CSRF-Token' => $other]);
        $this->assertSame(404, $s);
    }

    public function testPatchTakenListingIs409(): void
    {
        $csrf = $this->signUp();
        $id = $this->create($csrf);
        self::$pdo->exec("UPDATE listings SET status = 'taken' WHERE id = $id");
        [$s, $b] = $this->call('PATCH', "/api/listings/$id", ['title' => 'WT Zmiana'], ['X-CSRF-Token' => $csrf]);
        $this->assertSame(409, $s);
        $this->assertSame('not_active', $b['error']['code']);
        [$s] = $this->call('DELETE', "/api/listings/$id", null, ['X-CSRF-Token' => $csrf]);
        $this->assertSame(409, $s);
    }

    public function testDeleteClosesAndRemovesFromBoard(): void
    {
        $csrf = $this->signUp();
        $id = $this->create($csrf, ['title' => 'WT Do zamknięcia unikalne']);
        [$s] = $this->call('DELETE', "/api/listings/$id", null, ['X-CSRF-Token' => $csrf]);
        $this->assertSame(204, $s);
        $this->assertSame('closed', self::$pdo->query("SELECT status FROM listings WHERE id = $id")->fetchColumn());
        [, $list] = $this->call('GET', '/api/listings?q=unikalne&per_page=50');
        $this->assertNotContains($id, array_column($list['items'], 'id'));
    }
}
