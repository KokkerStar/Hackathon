<?php

declare(strict_types=1);

namespace App\Takeovers;

use App\Http\ApiException;
use App\Rewards\ReferralService;
use App\Support\Db;
use App\Wallet\WalletService;
use PDO;
use Throwable;

/** Payer confirms the order is done: transfers the price to the provider; may trigger the referral bonus (priced deals only). */
final class CompletionService
{
    public function __construct(private readonly ?PDO $pdo = null)
    {
    }

    /** @return array{listing_id:int,amount:int,payer_id:int,provider_id:int,balance:int} */
    public function complete(int $userId, int $listingId): array
    {
        $pdo = $this->pdo ?? Db::connection();
        $wallet = new WalletService($pdo);
        $pdo->beginTransaction();
        try {
            $st = $pdo->prepare(
                'SELECT l.user_id AS author_id, l.type, l.title, l.status, l.price_type, l.price_amount, t.user_id AS taker_id '
                . 'FROM listings l LEFT JOIN takeovers t ON t.listing_id = l.id WHERE l.id = ?'
            );
            $st->execute([$listingId]);
            $row = $st->fetch();
            if ($row === false) {
                throw new ApiException(404, 'not_found', 'Nie znaleziono ogłoszenia.');
            }
            if ($row['status'] !== 'taken' || $row['taker_id'] === null) {
                throw new ApiException(409, 'not_completable', 'Tego zlecenia nie można teraz potwierdzić.');
            }
            $author = (int) $row['author_id'];
            $taker = (int) $row['taker_id'];
            $payer = $row['type'] === 'offer' ? $taker : $author;
            $provider = $row['type'] === 'offer' ? $author : $taker;
            if ($userId !== $payer) {
                if ($userId !== $author && $userId !== $taker) {
                    throw new ApiException(404, 'not_found', 'Nie znaleziono ogłoszenia.');
                }
                throw new ApiException(403, 'not_payer', 'Tylko płacący może potwierdzić realizację.');
            }

            // Guard first (takeover row lock), wallet rows afterwards in ascending user id order.
            $st = $pdo->prepare('UPDATE takeovers SET completed_at = NOW() WHERE listing_id = ? AND completed_at IS NULL');
            $st->execute([$listingId]);
            if ($st->rowCount() === 0) {
                throw new ApiException(409, 'not_completable', 'Tego zlecenia nie można teraz potwierdzić.');
            }

            $paid = in_array($row['price_type'], ['fixed', 'negotiable'], true) && $row['price_amount'] !== null;
            $amount = $paid ? (int) $row['price_amount'] : 0;
            $title = (string) $row['title'];

            // Lock payer, provider and any referrer still owed a bonus in one ascending-id statement.
            $st = $pdo->prepare('SELECT id, referred_by FROM users WHERE id IN (?, ?) AND referred_by IS NOT NULL AND referral_rewarded_at IS NULL');
            $st->execute([$payer, $provider]);
            $ids = [$payer, $provider];
            foreach ($st->fetchAll() as $u) {
                $ids[] = (int) $u['referred_by'];
            }
            $ids = array_values(array_unique($ids));
            sort($ids);
            $in = implode(', ', array_fill(0, count($ids), '?'));
            $pdo->prepare("SELECT id FROM users WHERE id IN ($in) ORDER BY id FOR UPDATE")->execute($ids);

            if ($amount > 0) {
                $wallet->debit($payer, $amount, 'order_payment', "Opłata za „{$title}”", $listingId);
                $wallet->credit($provider, $amount, 'order_earning', "Zapłata za realizację „{$title}”", $listingId);
            }
            (new ReferralService($pdo, $wallet))->onFirstCompletion($payer, $provider, $amount);
            $balance = $wallet->balance($userId);
            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        return ['listing_id' => $listingId, 'amount' => $amount, 'payer_id' => $payer, 'provider_id' => $provider, 'balance' => $balance];
    }
}
