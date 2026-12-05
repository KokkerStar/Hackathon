<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Http\ApiException;
use App\Listings\ListingFilters;
use PHPUnit\Framework\TestCase;

final class ListingFiltersTest extends TestCase
{
    private function fields(array $query): array
    {
        try {
            ListingFilters::fromQuery($query);
        } catch (ApiException $e) {
            $this->assertSame(422, $e->status());

            return $e->fields();
        }
        $this->fail('Expected ApiException');
    }

    public function testDefaults(): void
    {
        $f = ListingFilters::fromQuery([]);
        $this->assertSame('popular', $f->sort);
        $this->assertSame(1, $f->page);
        $this->assertSame(20, $f->perPage);
        $this->assertFalse($f->sortFallback);
    }

    public function testUnknownSortRejected(): void
    {
        $this->assertArrayHasKey('sort', $this->fields(['sort' => 'password']));
    }

    public function testNonNumericPriceRejected(): void
    {
        $this->assertArrayHasKey('price_min', $this->fields(['price_min' => 'abc']));
    }

    public function testFractionalOrHugePriceRejected(): void
    {
        $this->assertArrayHasKey('price_min', $this->fields(['price_min' => '12.5']));
        $this->assertArrayHasKey('price_max', $this->fields(['price_max' => '1300001']));
    }

    public function testPriceMinGreaterThanMaxRejected(): void
    {
        $this->fields(['price_min' => '50', 'price_max' => '10']);
        $this->addToAssertionCount(1);
    }

    public function testPerPageClipped(): void
    {
        $this->assertSame(50, ListingFilters::fromQuery(['per_page' => '10000'])->perPage);
        $this->assertSame(1, ListingFilters::fromQuery(['per_page' => '0'])->perPage);
        $this->assertSame(1, ListingFilters::fromQuery(['per_page' => '-5'])->perPage);
    }

    public function testNonNumericPagingRejected(): void
    {
        $this->assertArrayHasKey('per_page', $this->fields(['per_page' => 'x']));
        $this->assertArrayHasKey('page', $this->fields(['page' => 'abc']));
    }

    public function testDistanceSortWithoutOriginFallsBack(): void
    {
        $f = ListingFilters::fromQuery(['sort' => 'distance']);
        $this->assertSame('popular', $f->sort);
        $this->assertTrue($f->sortFallback);
    }

    public function testDistanceSortWithCityKept(): void
    {
        $f = ListingFilters::fromQuery(['sort' => 'distance', 'city_id' => '1']);
        $this->assertSame('distance', $f->sort);
        $this->assertFalse($f->sortFallback);
    }

    public function testRadiusWithoutOriginRejected(): void
    {
        $this->assertArrayHasKey('radius_km', $this->fields(['radius_km' => '10']));
    }

    public function testRadiusRange(): void
    {
        $this->assertArrayHasKey('radius_km', $this->fields(['radius_km' => '500', 'city_id' => '1']));
    }

    public function testLatWithoutLngRejected(): void
    {
        $this->assertArrayHasKey('lng', $this->fields(['lat' => '50.1']));
    }

    public function testCommaSeparatedLists(): void
    {
        $f = ListingFilters::fromQuery(['category' => '1,4', 'price_type' => 'free%2Cfixed']);
        $this->assertSame([1, 4], $f->categoryIds);
        $this->assertSame(['free', 'fixed'], $f->priceTypes);
    }

    public function testInvalidListValuesRejected(): void
    {
        $this->assertArrayHasKey('price_type', $this->fields(['price_type' => 'free,gold']));
        $this->assertArrayHasKey('category', $this->fields(['category' => '1,x']));
    }

    public function testRetiredPriceTypesRejected(): void
    {
        foreach (['exchange', 'negotiable', 'free,exchange', 'fixed,negotiable'] as $value) {
            $this->assertArrayHasKey('price_type', $this->fields(['price_type' => $value]), $value);
        }
    }

    public function testInvalidDateRejected(): void
    {
        $this->assertArrayHasKey('available_from', $this->fields(['available_from' => '2026-13-40']));
    }

    public function testQTooLongRejected(): void
    {
        $this->assertArrayHasKey('q', $this->fields(['q' => str_repeat('a', 101)]));
    }
}
