<?php

declare(strict_types=1);

namespace App\Support;

final class Geo
{
    private const EARTH_RADIUS_KM = 6371.0;
    private const KM_PER_DEGREE = 110.5 /* below the true minimum, so the box is never too small */;

    /** @return array{minLat: float, maxLat: float, minLng: float, maxLng: float} */
    public static function boundingBox(float $lat, float $lng, float $km): array
    {
        $dLat = $km / self::KM_PER_DEGREE;
        $cos = max(cos(deg2rad($lat)), 0.01);
        $dLng = $km / (self::KM_PER_DEGREE * $cos);

        return [
            'minLat' => $lat - $dLat,
            'maxLat' => $lat + $dLat,
            'minLng' => $lng - $dLng,
            'maxLng' => $lng + $dLng,
        ];
    }

    public static function haversineKm(float $lat1, float $lng1, float $lat2, float $lng2): float
    {
        $dLat = deg2rad($lat2 - $lat1);
        $dLng = deg2rad($lng2 - $lng1);
        $a = sin($dLat / 2) ** 2 + cos(deg2rad($lat1)) * cos(deg2rad($lat2)) * sin($dLng / 2) ** 2;

        return 2 * self::EARTH_RADIUS_KM * asin(min(1.0, sqrt($a)));
    }
}
