<?php

declare(strict_types=1);

namespace App\Listings;

use App\Http\ApiException;
use App\Support\Validator;

final class ListingFilters
{
    public const SORTS = ['popular', 'newest', 'distance', 'price_asc', 'price_desc'];
    public const PRICE_TYPES = ['free', 'exchange', 'fixed', 'negotiable'];

    /**
     * @param int[] $categoryIds
     * @param string[] $priceTypes
     */
    private function __construct(
        public readonly ?string $q,
        public readonly ?string $type,
        public readonly array $categoryIds,
        public readonly ?int $cityId,
        public readonly ?float $lat,
        public readonly ?float $lng,
        public readonly ?int $radiusKm,
        public readonly array $priceTypes,
        public readonly ?float $priceMin,
        public readonly ?float $priceMax,
        public readonly ?string $availableFrom,
        public readonly ?string $availableTo,
        public readonly string $sort,
        public readonly int $page,
        public readonly int $perPage,
        public readonly bool $sortFallback,
    ) {
    }

    public static function fromQuery(array $query): self
    {
        $v = new Validator();
        $extra = [];
        $has = static fn (string $k): bool => isset($query[$k]) && $query[$k] !== '';

        $q = null;
        if ($has('q')) {
            $q = $v->string('q', $query['q'], 0, 100);
            $q = $q === '' ? null : $q;
        }
        $type = $has('type') ? $v->enum('type', $query['type'], ['offer', 'need']) : null;

        $categoryIds = [];
        foreach (self::csv($v, 'category', $query) as $part) {
            $id = $v->int('category', $part, 1, 65535);
            if ($id !== null) {
                $categoryIds[] = $id;
            }
        }
        $priceTypes = [];
        foreach (self::csv($v, 'price_type', $query) as $part) {
            $pt = $v->enum('price_type', $part, self::PRICE_TYPES);
            if ($pt !== null) {
                $priceTypes[] = $pt;
            }
        }

        $cityId = $has('city_id') ? $v->int('city_id', $query['city_id'], 1, 65535) : null;
        $lat = $has('lat') ? $v->decimal('lat', $query['lat'], -90, 90) : null;
        $lng = $has('lng') ? $v->decimal('lng', $query['lng'], -180, 180) : null;
        if ($has('lat') xor $has('lng')) {
            $extra[$has('lat') ? 'lng' : 'lat'] = 'Podaj obie współrzędne (lat i lng)';
        }
        $radius = $has('radius_km') ? $v->int('radius_km', $query['radius_km'], 1, 200) : null;

        $priceMin = $has('price_min') ? $v->decimal('price_min', $query['price_min'], 0, 100000) : null;
        $priceMax = $has('price_max') ? $v->decimal('price_max', $query['price_max'], 0, 100000) : null;
        if ($priceMin !== null && $priceMax !== null && $priceMin > $priceMax) {
            $extra['price_min'] = 'Cena minimalna nie może być większa niż maksymalna';
        }

        $from = $has('available_from') ? $v->date('available_from', $query['available_from']) : null;
        $to = $has('available_to') ? $v->date('available_to', $query['available_to']) : null;

        $sort = 'popular';
        if ($has('sort')) {
            $sort = $v->enum('sort', $query['sort'], self::SORTS) ?? 'popular';
        }

        $page = self::intParam($v, 'page', $query, 1);
        $perPage = max(1, min(50, self::intParam($v, 'per_page', $query, 20)));

        $hasPoint = $cityId !== null || ($lat !== null && $lng !== null);
        if ($radius !== null && !$hasPoint && !$extra && !$v->errors()) {
            $extra['radius_km'] = 'Podaj miasto lub współrzędne, aby użyć promienia';
        }
        $fallback = false;
        if ($sort === 'distance' && !$hasPoint) {
            $sort = 'popular';
            $fallback = true;
        }

        if ($extra) {
            throw new ApiException(422, 'validation_failed', 'Dane są nieprawidłowe.', $v->errors() + $extra);
        }
        $v->assertValid();

        return new self($q, $type, array_values(array_unique($categoryIds)), $cityId, $lat, $lng, $radius,
            array_values(array_unique($priceTypes)), $priceMin, $priceMax, $from, $to, $sort, $page, $perPage, $fallback);
    }

    /** True when a reference point (city or coordinates) was supplied. */
    public function hasOrigin(): bool
    {
        return $this->cityId !== null || ($this->lat !== null && $this->lng !== null);
    }

    /** @return string[] */
    private static function csv(Validator $v, string $field, array $query): array
    {
        if (!isset($query[$field]) || $query[$field] === '') {
            return [];
        }
        if (!is_string($query[$field])) {
            $v->enum($field, null, []);

            return [];
        }
        $raw = str_ireplace('%2C', ',', $query[$field]);

        return array_values(array_filter(array_map('trim', explode(',', $raw)), static fn ($p) => $p !== ''));
    }

    private static function intParam(Validator $v, string $field, array $query, int $default): int
    {
        if (!isset($query[$field]) || $query[$field] === '') {
            return $default;
        }
        $raw = $query[$field];
        if (!is_string($raw) || !preg_match('/^-?\d+$/', trim($raw))) {
            $v->enum($field, null, []);

            return $default;
        }

        return max(1, (int) trim($raw));
    }
}
