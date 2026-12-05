<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Support\Geo;
use PHPUnit\Framework\TestCase;

final class GeoTest extends TestCase
{
    public function testKrakowWarsawDistance(): void
    {
        $this->assertEqualsWithDelta(252, Geo::haversineKm(50.0614, 19.9366, 52.2297, 21.0122), 2);
    }

    public function testSamePointIsZero(): void
    {
        $this->assertEqualsWithDelta(0, Geo::haversineKm(50.0, 19.0, 50.0, 19.0), 0.0001);
    }

    public function testBoundingBoxContainsPointsWithinRadius(): void
    {
        $box = Geo::boundingBox(50.0614, 19.9366, 20);
        $this->assertLessThan(50.0614, $box['minLat']);
        $this->assertGreaterThan(50.0614, $box['maxLat']);
        $this->assertLessThan(19.9366, $box['minLng']);
        $this->assertGreaterThan(19.9366, $box['maxLng']);
        // A point 20 km due north must be inside the box.
        $this->assertLessThanOrEqual($box['maxLat'], 50.0614 + 20 / 111.19);
    }
}
