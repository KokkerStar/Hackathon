<?php

declare(strict_types=1);

namespace App\Votes;

use App\Http\ApiException;
use App\Support\Db;
use PDO;
use Throwable;

final class VoteService
{
    public function __construct(private readonly ?PDO $pdo = null)
    {
    }

    /**
     * Pure vote state machine; requesting the current value again withdraws the vote.
     *
     * @return array{new: int, upDelta: int, downDelta: int}
     */
    public static function transition(int $current, int $requested): array
    {
        $new = $requested === $current ? 0 : $requested;

        return [
            'new' => $new,
            'upDelta' => ($new === 1 ? 1 : 0) - ($current === 1 ? 1 : 0),
            'downDelta' => ($new === -1 ? 1 : 0) - ($current === -1 ? 1 : 0),
        ];
    }

    /** Throws 404 / 403 / 409 without locking anything; used to keep error order when the value is invalid. */
    public function assertVotable(int $userId, int $listingId): void
    {
        $st = $this->db()->prepare('SELECT user_id, status FROM listings WHERE id = ?');
        $st->execute([$listingId]);
        self::check($st->fetch(), $userId);
    }

    /** @return array{upvotes: int, downvotes: int, score: int, my_vote: int} */
    public function vote(int $userId, int $listingId, int $requested): array
    {
        $pdo = $this->db();
        $pdo->beginTransaction();
        try {
            $st = $pdo->prepare('SELECT user_id, status FROM listings WHERE id = ? FOR UPDATE');
            $st->execute([$listingId]);
            self::check($st->fetch(), $userId);

            $st = $pdo->prepare('SELECT value FROM votes WHERE user_id = ? AND listing_id = ?');
            $st->execute([$userId, $listingId]);
            $current = (int) ($st->fetchColumn() ?: 0);

            $t = self::transition($current, $requested);
            if ($t['new'] === 0) {
                $pdo->prepare('DELETE FROM votes WHERE user_id = ? AND listing_id = ?')->execute([$userId, $listingId]);
            } else {
                $pdo->prepare('INSERT INTO votes (user_id, listing_id, value) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE value = VALUES(value)')
                    ->execute([$userId, $listingId, $t['new']]);
            }
            $pdo->prepare('UPDATE listings SET upvotes = upvotes + ?, downvotes = downvotes + ? WHERE id = ?')
                ->execute([$t['upDelta'], $t['downDelta'], $listingId]);

            $st = $pdo->prepare('SELECT upvotes, downvotes, score FROM listings WHERE id = ?');
            $st->execute([$listingId]);
            $row = $st->fetch();
            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        return [
            'upvotes' => (int) $row['upvotes'],
            'downvotes' => (int) $row['downvotes'],
            'score' => (int) $row['score'],
            'my_vote' => $t['new'],
        ];
    }

    private static function check(array|false $listing, int $userId): void
    {
        if ($listing === false) {
            throw new ApiException(404, 'not_found', 'Nie znaleziono ogłoszenia.');
        }
        if ((int) $listing['user_id'] === $userId) {
            throw new ApiException(403, 'own_listing', 'Nie możesz głosować na własne ogłoszenie.');
        }
        if ($listing['status'] !== 'active') {
            throw new ApiException(409, 'not_active', 'Na to ogłoszenie nie można już głosować.');
        }
    }

    private function db(): PDO
    {
        return $this->pdo ?? Db::connection();
    }
}
