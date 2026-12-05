<?php

declare(strict_types=1);

namespace Tests\Integration;

use App\Http\ApiException;
use App\Http\JsonResponse;
use App\Http\Request;
use App\Support\Db;
use PDO;
use PHPUnit\Framework\TestCase;

final class ListingSearchTest extends TestCase
{
    private static PDO $pdo;
    private static $router;

    public static function setUpBeforeClass(): void
    {
        $cmd = escapeshellarg(PHP_BINARY) . ' ' . escapeshellarg(dirname(__DIR__, 3) . '/database/migrate.php')
            . ' --fresh --seed --db=swapit_test 2>&1';
        exec($cmd, $out, $code);
        self::assertSame(0, $code, implode("\n", $out));
        Db::reset();
        self::$pdo = Db::connection();
        self::$router = require dirname(__DIR__, 3) . '/src/Http/routes.php';
    }

    private function get(string $uri): array
    {
        try {
            $res = self::$router->dispatch(new Request('GET', $uri));
        } catch (ApiException $e) {
            $res = JsonResponse::error($e->errorCode(), $e->getMessage(), $e->status(), $e->fields());
        }

        return ['status' => $res->status(), 'body' => json_decode(json_encode($res->body()), true)];
    }

    private function ok(string $uri): array
    {
        $r = $this->get($uri);
        $this->assertSame(200, $r['status'], json_encode($r['body']));

        return $r['body'];
    }

    private function cityId(string $name): int
    {
        $st = self::$pdo->prepare('SELECT id FROM cities WHERE name = ?');
        $st->execute([$name]);

        return (int) $st->fetchColumn();
    }

    public function testDefaultReturnsOnlyActiveSortedByScore(): void
    {
        $b = $this->ok('/api/listings?per_page=50');
        $this->assertSame(52, $b['total']);
        $this->assertCount(50, $b['items']);
        $this->assertSame('popular', $b['sort_applied']);
        $scores = array_column($b['items'], 'score');
        $sorted = $scores;
        rsort($sorted);
        $this->assertSame($sorted, $scores);
        $ids = array_column($b['items'], 'id');
        $statuses = self::$pdo->query('SELECT id FROM listings WHERE status <> "active"')->fetchAll(PDO::FETCH_COLUMN);
        $this->assertSame([], array_intersect($ids, $statuses));
        $item = $b['items'][0];
        foreach (['id', 'type', 'title', 'description_excerpt', 'category', 'city', 'price_type', 'price_amount',
            'available_from', 'available_to', 'upvotes', 'downvotes', 'score', 'my_vote', 'created_at', 'author'] as $k) {
            $this->assertArrayHasKey($k, $item);
        }
        $this->assertArrayNotHasKey('distance_km', $item);
        $this->assertSame(0, $item['my_vote']);
        $this->assertLessThanOrEqual(160, mb_strlen($item['description_excerpt']));
    }

    public function testPagination(): void
    {
        $p1 = $this->ok('/api/listings?per_page=10&page=1');
        $p2 = $this->ok('/api/listings?per_page=10&page=2');
        $this->assertSame(1, $p1['page']);
        $this->assertSame(10, $p2['per_page']);
        $this->assertSame([], array_intersect(array_column($p1['items'], 'id'), array_column($p2['items'], 'id')));
    }

    /** Walks every page of a listing query; returns all ids in page order and the reported total. */
    private function collectAllPages(string $query, int $perPage): array
    {
        $ids = [];
        $total = null;
        for ($page = 1; $page <= 100; $page++) {
            $b = $this->ok("/api/listings?$query&per_page=$perPage&page=$page");
            $total ??= $b['total'];
            if ($b['items'] === []) {
                break;
            }
            array_push($ids, ...array_column($b['items'], 'id'));
        }

        return [$ids, $total];
    }

    public function testPaginationIsStableWhenSortKeysTie(): void
    {
        $krk = $this->cityId('Kraków');
        foreach (["city_id=$krk&sort=distance", 'sort=price_asc'] as $query) {
            [$ids, $total] = $this->collectAllPages($query, 3);
            $this->assertGreaterThan(3, $total, $query);
            $this->assertSame(count($ids), count(array_unique($ids)), "duplicate ids across pages for $query");
            $this->assertCount($total, $ids, "union of pages must equal total for $query");
        }
    }

    public function testTypeFilter(): void
    {
        $b = $this->ok('/api/listings?type=need&per_page=50');
        $this->assertGreaterThan(0, $b['total']);
        foreach ($b['items'] as $i) {
            $this->assertSame('need', $i['type']);
        }
    }

    public function testCategoryFilter(): void
    {
        $b = $this->ok('/api/listings?category=1,2&per_page=50');
        $this->assertGreaterThan(0, $b['total']);
        foreach ($b['items'] as $i) {
            $this->assertContains($i['category']['id'], [1, 2]);
        }
    }

    public function testRadiusAroundKrakowExcludesWarsaw(): void
    {
        $krk = $this->cityId('Kraków');
        $waw = $this->cityId('Warszawa');
        $b = $this->ok("/api/listings?city_id=$krk&radius_km=20&per_page=50");
        $this->assertGreaterThan(0, $b['total']);
        foreach ($b['items'] as $i) {
            $this->assertNotSame($waw, $i['city']['id']);
            $this->assertLessThanOrEqual(20, $i['distance_km']);
        }
    }

    public function testExactCityFilterOmitsDistance(): void
    {
        $krk = $this->cityId('Kraków');
        $b = $this->ok("/api/listings?city_id=$krk&per_page=50");
        $this->assertGreaterThan(0, $b['total']);
        foreach ($b['items'] as $i) {
            $this->assertSame($krk, $i['city']['id']);
            $this->assertArrayNotHasKey('distance_km', $i);
        }
        $b = $this->ok("/api/listings?city_id=$krk&radius_km=20&per_page=50");
        $this->assertArrayHasKey('distance_km', $b['items'][0]);
    }

    public function testDistanceSortAscending(): void
    {
        $krk = $this->cityId('Kraków');
        $b = $this->ok("/api/listings?city_id=$krk&radius_km=200&sort=distance&per_page=50");
        $this->assertSame('distance', $b['sort_applied']);
        $d = array_column($b['items'], 'distance_km');
        $s = $d;
        sort($s);
        $this->assertSame($s, $d);
    }

    public function testDistanceSortFallbackReported(): void
    {
        $b = $this->ok('/api/listings?sort=distance');
        $this->assertSame('popular', $b['sort_applied']);
    }

    public function testFulltextFindsDemoListing(): void
    {
        $b = $this->ok('/api/listings?q=' . urlencode('źdźbło'));
        $titles = array_column($b['items'], 'title');
        $this->assertNotEmpty(array_filter($titles, fn ($t) => mb_stripos($t, 'źdźbło') !== false), json_encode($titles));
    }

    public function testShortQueryLike(): void
    {
        $b = $this->ok('/api/listings?q=ab&per_page=50');
        foreach ($b['items'] as $i) {
            $this->assertStringContainsStringIgnoringCase('ab', $i['title']);
        }
    }

    public function testDateOverlapSkipsListingAvailableUntilDec9(): void
    {
        $id = (int) self::$pdo->query("SELECT id FROM listings WHERE available_to = '2026-12-09' AND status = 'active'")->fetchColumn();
        $this->assertGreaterThan(0, $id);
        $all = $this->ok('/api/listings?per_page=50&available_from=2026-12-01&available_to=2026-12-08');
        $this->assertContains($id, array_column($all['items'], 'id'));
        $b = $this->ok('/api/listings?per_page=50&available_from=2026-12-10&available_to=2026-12-12');
        $this->assertNotContains($id, array_column($b['items'], 'id'));
    }

    public function testPriceMaxZeroOnlyFree(): void
    {
        $b = $this->ok('/api/listings?price_max=0&per_page=50');
        $this->assertGreaterThan(0, $b['total']);
        foreach ($b['items'] as $i) {
            $this->assertSame('free', $i['price_type']);
        }
    }

    public function testRetiredPriceTypeFilterRejected(): void
    {
        foreach (['exchange', 'negotiable', 'free,exchange'] as $value) {
            $r = $this->get('/api/listings?price_type=' . rawurlencode($value));
            $this->assertSame(422, $r['status'], $value);
            $this->assertArrayHasKey('price_type', $r['body']['error']['fields']);
        }
    }

    public function testPriceRangeInSwapcoins(): void
    {
        $b = $this->ok('/api/listings?price_min=500&price_max=600&per_page=50');
        $this->assertContains(520, array_column($b['items'], 'price_amount'));
        foreach ($b['items'] as $i) {
            $this->assertGreaterThanOrEqual(500, $i['price_amount']);
            $this->assertLessThanOrEqual(600, $i['price_amount']);
            $this->assertIsInt($i['price_amount']);
        }
    }

    public function testPriceTypeFilterAndSort(): void
    {
        $b = $this->ok('/api/listings?price_type=fixed&sort=price_asc&per_page=50');
        $prices = array_column($b['items'], 'price_amount');
        $s = $prices;
        sort($s);
        $this->assertSame($s, $prices);
    }

    public function testInvalidParamsGive422(): void
    {
        $r = $this->get('/api/listings?sort=password');
        $this->assertSame(422, $r['status']);
        $this->assertArrayHasKey('sort', $r['body']['error']['fields']);
        $this->assertSame(422, $this->get('/api/listings?page=abc')['status']);
    }

    public function testUnknownCityIs422(): void
    {
        $this->assertSame(422, $this->get('/api/listings?city_id=99999&radius_km=5')['status']);
    }

    public function testSqlInjectionAttemptIsHarmless(): void
    {
        $r = $this->get('/api/listings?q=' . urlencode("' OR 1=1 --"));
        $this->assertSame(200, $r['status']);
    }

    public function testShowActiveListing(): void
    {
        $id = (int) self::$pdo->query("SELECT id FROM listings WHERE status = 'active' LIMIT 1")->fetchColumn();
        $b = $this->ok("/api/listings/$id");
        $this->assertSame($id, $b['id']);
        $this->assertSame('active', $b['status']);
        $this->assertFalse($b['is_mine']);
        $this->assertSame(0, $b['my_vote']);
        $this->assertArrayHasKey('description', $b);
        $this->assertArrayHasKey('author', $b);
        $this->assertArrayHasKey('name', $b['category']);
    }

    public function testShowInactiveIs404ForAnonymous(): void
    {
        $id = (int) self::$pdo->query("SELECT id FROM listings WHERE status = 'closed' LIMIT 1")->fetchColumn();
        $r = $this->get("/api/listings/$id");
        $this->assertSame(404, $r['status']);
        $this->assertSame(404, $this->get('/api/listings/99999999')['status']);
    }
}
