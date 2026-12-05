<?php

declare(strict_types=1);

namespace App\Listings;

use App\Support\Geo;

final class ListingQueryBuilder
{
    private const ORDER = [
        'popular' => 'l.score DESC, l.created_at DESC, l.id DESC',
        'newest' => 'l.created_at DESC, l.id DESC',
        'distance' => 'distance_km ASC, l.score DESC, l.id DESC',
        'price_asc' => 'COALESCE(l.price_amount, 0) ASC, l.score DESC, l.id DESC',
        'price_desc' => 'COALESCE(l.price_amount, 0) DESC, l.score DESC, l.id DESC',
    ];

    /** @var array<string,mixed> */
    private array $params;
    private int $n;

    /**
     * @param array{lat: float, lng: float}|null $origin reference point resolved from city_id by the caller;
     *        lat/lng from the filters take precedence.
     * @return array{sql: string, params: array, countSql: string, countParams: array}
     */
    public function build(ListingFilters $f, ?int $viewerId, ?array $origin = null): array
    {
        $this->params = [];
        $this->n = 0;

        $point = null;
        if ($f->lat !== null && $f->lng !== null) {
            $point = ['lat' => $f->lat, 'lng' => $f->lng];
        } elseif ($origin !== null) {
            $point = ['lat' => (float) $origin['lat'], 'lng' => (float) $origin['lng']];
        }

        $where = ["l.status = 'active'"];
        $having = '';

        if ($f->q !== null) {
            if (mb_strlen($f->q) >= 3) {
                $boolean = $this->booleanQuery($f->q);
                if ($boolean !== '') {
                    $where[] = 'MATCH(l.title, l.description) AGAINST (' . $this->bind($boolean) . ' IN BOOLEAN MODE)';
                }
            } else {
                $where[] = 'l.title LIKE ' . $this->bind('%' . addcslashes($f->q, '%_\\') . '%');
            }
        }
        if ($f->type !== null) {
            $where[] = 'l.type = ' . $this->bind($f->type);
        }
        if ($f->categoryIds) {
            $where[] = 'l.category_id IN (' . $this->bindList($f->categoryIds) . ')';
        }
        if ($f->priceTypes) {
            $where[] = 'l.price_type IN (' . $this->bindList($f->priceTypes) . ')';
        }
        if ($f->priceMin !== null || $f->priceMax !== null) {
            // Negotiable listings without an amount have no price to compare, so a price range excludes them.
            $where[] = "(l.price_amount IS NOT NULL OR l.price_type IN ('free', 'exchange'))";
        }
        if ($f->priceMin !== null) {
            $where[] = 'COALESCE(l.price_amount, 0) >= ' . $this->bind($f->priceMin);
        }
        if ($f->priceMax !== null) {
            $where[] = 'COALESCE(l.price_amount, 0) <= ' . $this->bind($f->priceMax);
        }
        if ($f->availableFrom !== null) {
            $where[] = '(l.available_to IS NULL OR l.available_to >= ' . $this->bind($f->availableFrom) . ')';
        }
        if ($f->availableTo !== null) {
            $where[] = '(l.available_from IS NULL OR l.available_from <= ' . $this->bind($f->availableTo) . ')';
        }

        $select = 'l.id, l.user_id, l.type, l.title, l.description, l.price_type, l.price_amount, l.available_from, '
            . 'l.available_to, l.upvotes, l.downvotes, l.score, l.created_at, l.status, '
            . 'c.id AS category_id, c.name AS category_name, c.icon AS category_icon, '
            . 'ci.id AS city_id, ci.name AS city_name, u.display_name AS author_name, '
            . 'COALESCE(v.value, 0) AS my_vote, (sv.listing_id IS NOT NULL AND (l.available_to IS NULL OR l.available_to >= CURDATE())) AS is_saved';

        if ($point !== null) {
            $select .= ', ' . $this->distanceExpr($point) . ' AS distance_km';
            if ($f->radiusKm !== null) {
                $box = Geo::boundingBox($point['lat'], $point['lng'], (float) $f->radiusKm);
                $where[] = 'l.lat BETWEEN ' . $this->bind($box['minLat']) . ' AND ' . $this->bind($box['maxLat']);
                $where[] = 'l.lng BETWEEN ' . $this->bind($box['minLng']) . ' AND ' . $this->bind($box['maxLng']);
                $having = ' HAVING distance_km <= ' . $this->bind((float) $f->radiusKm);
            } elseif ($f->cityId !== null && $f->lat === null) {
                $where[] = 'l.city_id = ' . $this->bind($f->cityId);
            }
        }

        $from = ' FROM listings l'
            . ' JOIN categories c ON c.id = l.category_id'
            . ' JOIN cities ci ON ci.id = l.city_id'
            . ' JOIN users u ON u.id = l.user_id'
            . ' LEFT JOIN votes v ON v.listing_id = l.id AND v.user_id = ' . $this->bind($viewerId)
            . ' LEFT JOIN saved_listings sv ON sv.listing_id = l.id AND sv.user_id = ' . $this->bind($viewerId);
        $whereSql = ' WHERE ' . implode(' AND ', $where);

        $order = self::ORDER[$f->sort] ?? self::ORDER['popular'];
        $offset = ($f->page - 1) * $f->perPage;
        $core = 'SELECT ' . $select . $from . $whereSql . $having;
        $sql = $core . ' ORDER BY ' . $order . ' LIMIT ' . (int) $f->perPage . ' OFFSET ' . (int) $offset;

        // With a reference point the select binds distance parameters, so the count wraps the same query so the bound parameters stay identical.
        $countSql = $point !== null
            ? 'SELECT COUNT(*) FROM (' . $core . ') t'
            : 'SELECT COUNT(*)' . $from . $whereSql;

        return ['sql' => $sql, 'params' => $this->params, 'countSql' => $countSql, 'countParams' => $this->params];
    }

    private function booleanQuery(string $q): string
    {
        $clean = preg_replace('/[+\-<>()~*"@]/u', ' ', $q);
        $words = preg_split('/\s+/u', trim((string) $clean), -1, PREG_SPLIT_NO_EMPTY);

        return implode(' ', array_map(static fn (string $w): string => $w . '*', $words));
    }

    /** Haversine in SQL; parameters are bound anew (native prepares cannot reuse names). */
    private function distanceExpr(array $p): string
    {
        $lat = $this->bind($p['lat']);
        $lat2 = $this->bind($p['lat']);
        $lng = $this->bind($p['lng']);

        return '(6371 * 2 * ASIN(LEAST(1, SQRT('
            . "POW(SIN(RADIANS(l.lat - $lat) / 2), 2) + COS(RADIANS($lat2)) * COS(RADIANS(l.lat)) * POW(SIN(RADIANS(l.lng - $lng) / 2), 2)"
            . '))))';
    }

    private function bind(mixed $value): string
    {
        $name = ':p' . $this->n++;
        $this->params[$name] = $value;

        return $name;
    }

    private function bindList(array $values): string
    {
        return implode(', ', array_map(fn ($v) => $this->bind($v), $values));
    }
}
