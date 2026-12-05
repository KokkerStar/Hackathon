<?php

declare(strict_types=1);

namespace App\Listings;

use App\Http\ApiException;
use App\Support\Db;
use PDO;

final class ListingRepository
{
    public function __construct(private readonly ?PDO $pdo = null)
    {
    }

    /** @return array{items: array, total: int} */
    public function search(ListingFilters $f, ?int $viewerId): array
    {
        $pdo = $this->pdo ?? Db::connection();

        $origin = null;
        if ($f->cityId !== null && $f->hasOrigin()) {
            $st = $pdo->prepare('SELECT lat, lng FROM cities WHERE id = ?');
            $st->execute([$f->cityId]);
            $origin = $st->fetch();
            if (!$origin) {
                throw new ApiException(422, 'validation_failed', 'Dane są nieprawidłowe.', ['city_id' => 'Nieznane miasto']);
            }
        }

        $q = (new ListingQueryBuilder())->build($f, $viewerId, $origin ?: null);
        // An exact-city filter (no radius, no coordinates) puts every result at distance 0: don't report a distance then.
        $withDistance = $f->hasOrigin() && ($f->radiusKm !== null || $f->lat !== null);

        $st = $pdo->prepare($q['sql']);
        $st->execute($q['params']);
        $items = array_map(fn (array $r) => $this->shape($r, $viewerId, $withDistance), $st->fetchAll());

        $st = $pdo->prepare($q['countSql']);
        $st->execute($q['countParams']);

        return ['items' => $items, 'total' => (int) $st->fetchColumn()];
    }

    public function findById(int $id, ?int $viewerId): ?array
    {
        $pdo = $this->pdo ?? Db::connection();
        $st = $pdo->prepare(
            'SELECT l.id, l.user_id, l.type, l.title, l.description, l.price_type, l.price_amount, l.available_from, '
            . 'l.available_to, l.upvotes, l.downvotes, l.score, l.created_at, l.updated_at, l.status, l.lat, l.lng, '
            . 'c.id AS category_id, c.name AS category_name, c.icon AS category_icon, '
            . 'ci.id AS city_id, ci.name AS city_name, u.display_name AS author_name, '
            . 'COALESCE(v.value, 0) AS my_vote, (sv.listing_id IS NOT NULL AND (l.available_to IS NULL OR l.available_to >= CURDATE())) AS is_saved, t.user_id AS taker_id, t.message AS take_message, t.created_at AS taken_at, '
            . 'tu.display_name AS taker_name, tu.email AS taker_email, u.email AS author_email '
            . 'FROM listings l '
            . 'JOIN categories c ON c.id = l.category_id '
            . 'JOIN cities ci ON ci.id = l.city_id '
            . 'JOIN users u ON u.id = l.user_id '
            . 'LEFT JOIN votes v ON v.listing_id = l.id AND v.user_id = :viewer '
            . 'LEFT JOIN saved_listings sv ON sv.listing_id = l.id AND sv.user_id = :viewer_saved '
            . 'LEFT JOIN takeovers t ON t.listing_id = l.id '
            . 'LEFT JOIN users tu ON tu.id = t.user_id '
            . 'WHERE l.id = :id'
        );
        $st->execute(['viewer' => $viewerId, 'viewer_saved' => $viewerId, 'id' => $id]);
        $row = $st->fetch();
        if (!$row) {
            return null;
        }
        if ($row['status'] !== 'active') {
            $visible = $viewerId !== null
                && ((int) $row['user_id'] === $viewerId || ($row['taker_id'] !== null && (int) $row['taker_id'] === $viewerId));
            if (!$visible) {
                return null;
            }
        }

        $out = $this->shape($row, $viewerId, false);
        $out['description'] = $row['description'];
        unset($out['description_excerpt']);
        $out['status'] = $row['status'];
        $out['lat'] = (float) $row['lat'];
        $out['lng'] = (float) $row['lng'];
        $out['updated_at'] = $row['updated_at'];

        // Counterpart contact is revealed only to the two parties of a takeover.
        if ($row['taker_id'] !== null && $viewerId !== null) {
            if ((int) $row['user_id'] === $viewerId) {
                $out['taken_by'] = ['display_name' => $row['taker_name'], 'email' => $row['taker_email']];
                $out['message'] = $row['take_message'];
                $out['taken_at'] = $row['taken_at'];
            } elseif ((int) $row['taker_id'] === $viewerId) {
                $out['author']['email'] = $row['author_email'];
                $out['message'] = $row['take_message'];
                $out['taken_at'] = $row['taken_at'];
            }
        }

        return $out;
    }

    public function shape(array $r, ?int $viewerId, bool $withDistance): array
    {
        $out = [
            'id' => (int) $r['id'],
            'type' => $r['type'],
            'title' => $r['title'],
            'description_excerpt' => $this->excerpt($r['description']),
            'category' => ['id' => (int) $r['category_id'], 'name' => $r['category_name'], 'icon' => $r['category_icon']],
            'city' => ['id' => (int) $r['city_id'], 'name' => $r['city_name']],
            'price_type' => $r['price_type'],
            'price_amount' => $r['price_amount'] === null ? null : (int) $r['price_amount'],
            'available_from' => $r['available_from'],
            'available_to' => $r['available_to'],
            'upvotes' => (int) $r['upvotes'],
            'downvotes' => (int) $r['downvotes'],
            'score' => (int) $r['score'],
            'my_vote' => (int) $r['my_vote'],
            'is_saved' => (bool) ($r['is_saved'] ?? false),
            'is_mine' => $viewerId !== null && (int) $r['user_id'] === $viewerId,
            'created_at' => $r['created_at'],
            'author' => ['id' => (int) $r['user_id'], 'display_name' => $r['author_name']],
        ];
        if ($withDistance && isset($r['distance_km'])) {
            $out['distance_km'] = round((float) $r['distance_km'], 1);
        }

        return $out;
    }

    private function excerpt(string $text): string
    {
        $text = trim((string) preg_replace('/\s+/u', ' ', $text));
        if (mb_strlen($text) <= 160) {
            return $text;
        }

        return rtrim(mb_substr($text, 0, 159)) . '…';
    }
}
