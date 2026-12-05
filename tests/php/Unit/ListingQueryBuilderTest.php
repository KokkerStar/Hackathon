<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Listings\ListingFilters;
use App\Listings\ListingQueryBuilder;
use PHPUnit\Framework\TestCase;

final class ListingQueryBuilderTest extends TestCase
{
    private function build(array $query, ?int $viewer = null, ?array $origin = null): array
    {
        return (new ListingQueryBuilder())->build(ListingFilters::fromQuery($query), $viewer, $origin);
    }

    public function testUserTextNeverInSql(): void
    {
        $r = $this->build(['q' => "100% 'test"]);
        $this->assertStringNotContainsString("'test", $r['sql']);
        $this->assertStringNotContainsString('100%', $r['sql']);
        $this->assertContains("100%* 'test*", $r['params']);
    }

    public function testAlwaysActiveOnly(): void
    {
        $r = $this->build([]);
        $this->assertStringContainsString("l.status = 'active'", $r['sql']);
        $this->assertStringContainsString("l.status = 'active'", $r['countSql']);
    }

    public function testFulltextOperatorsStripped(): void
    {
        $r = $this->build(['q' => '+hydraulik -kran "x"']);
        $this->assertStringContainsString('MATCH(l.title, l.description) AGAINST', $r['sql']);
        $this->assertContains('hydraulik* kran* x*', $r['params']);
    }

    public function testShortQueryUsesEscapedLike(): void
    {
        $r = $this->build(['q' => 'a_']);
        $this->assertStringNotContainsString('MATCH', $r['sql']);
        $this->assertStringContainsString('l.title LIKE', $r['sql']);
        $this->assertContains('%a\\_%', $r['params']);
    }

    public function testDistanceUsesBoundingBoxAndHaving(): void
    {
        $r = $this->build(['lat' => '50.06', 'lng' => '19.93', 'radius_km' => '20']);
        $this->assertStringContainsString('l.lat BETWEEN', $r['sql']);
        $this->assertStringContainsString('HAVING distance_km <=', $r['sql']);
        $this->assertStringContainsString('distance_km', $r['countSql']);
    }

    public function testCityOriginComesFromArgument(): void
    {
        $r = $this->build(['city_id' => '2', 'radius_km' => '10', 'sort' => 'distance'], null, ['lat' => 50.06, 'lng' => 19.94]);
        $this->assertStringContainsString('ORDER BY distance_km ASC, l.score DESC, l.id DESC', $r['sql']);
    }

    public function testSortWhitelist(): void
    {
        $this->assertStringContainsString('ORDER BY l.created_at DESC, l.id DESC', $this->build(['sort' => 'newest'])['sql']);
        $this->assertStringContainsString('ORDER BY COALESCE(l.price_amount, 0) ASC, l.score DESC, l.id DESC', $this->build(['sort' => 'price_asc'])['sql']);
        $this->assertStringContainsString('ORDER BY COALESCE(l.price_amount, 0) DESC, l.score DESC, l.id DESC', $this->build(['sort' => 'price_desc'])['sql']);
        $this->assertStringContainsString('ORDER BY l.score DESC, l.created_at DESC, l.id DESC', $this->build([])['sql']);
    }

    public function testPriceAndDateFilters(): void
    {
        $r = $this->build(['price_max' => '0', 'price_type' => 'free,exchange', 'available_from' => '2026-12-10', 'available_to' => '2026-12-12']);
        $this->assertStringContainsString('COALESCE(l.price_amount, 0) <=', $r['sql']);
        $this->assertStringContainsString('l.price_type IN (', $r['sql']);
        $this->assertStringContainsString('l.available_from IS NULL OR l.available_from <=', $r['sql']);
        $this->assertStringContainsString('l.available_to IS NULL OR l.available_to >=', $r['sql']);
    }

    public function testPaginationInParams(): void
    {
        $r = $this->build(['page' => '3', 'per_page' => '10']);
        $this->assertStringContainsString('LIMIT 10 OFFSET 20', $r['sql']);
    }
}
