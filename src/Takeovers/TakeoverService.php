<?php

declare(strict_types=1);

namespace App\Takeovers;

use App\Http\ApiException;
use App\Support\Db;
use App\Wallet\WalletService;
use PDO;
use Throwable;

final class TakeoverService
{
    public function __construct(private readonly ?PDO $pdo = null)
    {
    }

    /** @return array{takeover_id: int, listing_id: int} */
    public function take(int $userId, int $listingId, ?string $message): array
    {
        $pdo = $this->pdo ?? Db::connection();
        $pdo->beginTransaction();
        try {
            // Atomic claim: the row lock makes concurrent takers queue; the loser sees rowCount 0.
            $st = $pdo->prepare("UPDATE listings SET status = 'taken' WHERE id = ? AND status = 'active' AND user_id <> ?");
            $st->execute([$listingId, $userId]);
            if ($st->rowCount() === 0) {
                $st = $pdo->prepare('SELECT user_id, status FROM listings WHERE id = ?');
                $st->execute([$listingId]);
                $row = $st->fetch();
                if ($row === false) {
                    throw new ApiException(404, 'not_found', 'Nie znaleziono ogłoszenia.');
                }
                if ((int) $row['user_id'] === $userId) {
                    throw new ApiException(403, 'own_listing', 'Nie możesz przejąć własnego ogłoszenia.');
                }
                throw new ApiException(409, 'already_taken', 'To ogłoszenie nie jest już dostępne.');
            }
            $st = $pdo->prepare('SELECT user_id, type, price_type, price_amount FROM listings WHERE id = ?');
            $st->execute([$listingId]);
            $l = $st->fetch();
            if ($l['price_amount'] !== null && in_array($l['price_type'], ['fixed', 'negotiable'], true)) {
                // The payer must be able to cover the price now: the taker for an offer, the author for a need.
                // CompletionService re-checks (and debits) at confirmation time.
                $wallet = new WalletService($pdo);
                $amount = (int) $l['price_amount'];
                if ($l['type'] === 'offer' && $wallet->balance($userId) < $amount) {
                    throw new ApiException(402, 'insufficient_funds', 'Masz za mało Swapcoinów, by skorzystać z tej oferty.');
                }
                if ($l['type'] === 'need' && $wallet->balance((int) $l['user_id']) < $amount) {
                    throw new ApiException(402, 'insufficient_funds', 'Autor tego ogłoszenia nie ma teraz wystarczająco Swapcoinów, żeby zapłacić za pomoc.');
                }
            }
            $pdo->prepare('INSERT INTO takeovers (listing_id, user_id, message) VALUES (?, ?, ?)')
                ->execute([$listingId, $userId, $message]);
            $takeoverId = (int) $pdo->lastInsertId();
            $pdo->prepare('DELETE FROM saved_listings WHERE listing_id = ?')->execute([$listingId]);
            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        return ['takeover_id' => $takeoverId, 'listing_id' => $listingId];
    }
}
