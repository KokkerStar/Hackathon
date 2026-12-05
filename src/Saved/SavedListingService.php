<?php

declare(strict_types=1);

namespace App\Saved;

use App\Http\ApiException;
use App\Listings\ListingRepository;
use App\Support\Db;
use PDO;

final class SavedListingService
{
    private const VISIBLE = "l.status = 'active' AND (l.available_to IS NULL OR l.available_to >= CURDATE())";

    public function __construct(private readonly ?PDO $pdo = null)
    {
    }

    public function save(int $userId, int $listingId): void
    {
        $pdo = $this->db();
        $pdo->beginTransaction();
        try {
            $st = $pdo->prepare(
                'SELECT user_id, status, (available_to IS NOT NULL AND available_to < CURDATE()) AS expired FROM listings WHERE id = ? FOR UPDATE'
            );
            $st->execute([$listingId]);
            $listing = $st->fetch();
            if ($listing === false) {
                throw new ApiException(404, 'not_found', 'Nie znaleziono ogłoszenia.');
            }
            if ((int) $listing['user_id'] === $userId) {
                throw new ApiException(403, 'own_listing', 'Nie możesz zapisać własnego ogłoszenia.');
            }
            if ($listing['status'] !== 'active' || (int) $listing['expired'] === 1) {
                throw new ApiException(409, 'not_active', 'To ogłoszenie nie jest już aktywne.');
            }
            $pdo->prepare('INSERT IGNORE INTO saved_listings (user_id, listing_id) VALUES (?, ?)')->execute([$userId, $listingId]);
            $pdo->commit();
        } catch (\Throwable $e) {
            $pdo->rollBack();
            throw $e;
        }
    }

    public function unsave(int $userId, int $listingId): void
    {
        $this->db()->prepare('DELETE FROM saved_listings WHERE user_id = ? AND listing_id = ?')->execute([$userId, $listingId]);
    }

    /** @return array<int,array> card-shaped items plus saved_at / is_saved, newest saved first */
    public function listFor(int $userId): array
    {
        $pdo = $this->db();
        $pdo->prepare(
            'DELETE s FROM saved_listings s JOIN listings l ON l.id = s.listing_id WHERE s.user_id = ? AND NOT (' . self::VISIBLE . ')'
        )->execute([$userId]);

        $st = $pdo->prepare(
            'SELECT l.id, l.user_id, l.type, l.title, l.description, l.price_type, l.price_amount, l.available_from, '
            . 'l.available_to, l.upvotes, l.downvotes, l.score, l.created_at, l.status, '
            . 'c.id AS category_id, c.name AS category_name, c.icon AS category_icon, '
            . 'ci.id AS city_id, ci.name AS city_name, u.display_name AS author_name, '
            . 'COALESCE(v.value, 0) AS my_vote, s.created_at AS saved_at '
            . 'FROM saved_listings s '
            . 'JOIN listings l ON l.id = s.listing_id '
            . 'JOIN categories c ON c.id = l.category_id '
            . 'JOIN cities ci ON ci.id = l.city_id '
            . 'JOIN users u ON u.id = l.user_id '
            . 'LEFT JOIN votes v ON v.listing_id = l.id AND v.user_id = :viewer '
            . 'WHERE s.user_id = :uid AND ' . self::VISIBLE . ' '
            . 'ORDER BY s.created_at DESC, s.listing_id DESC'
        );
        $st->execute(['viewer' => $userId, 'uid' => $userId]);

        $repo = new ListingRepository($pdo);

        return array_map(static function (array $r) use ($repo, $userId): array {
            $item = $repo->shape($r, $userId, false);
            $item['saved_at'] = (string) $r['saved_at'];
            $item['is_saved'] = true;

            return $item;
        }, $st->fetchAll());
    }

    private function db(): PDO
    {
        return $this->pdo ?? Db::connection();
    }
}
