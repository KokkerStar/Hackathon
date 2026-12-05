<?php

declare(strict_types=1);

namespace App\Rewards;

use App\Wallet\WalletService;
use PDO;

/** Platform-funded Swapcoin rewards; every method runs inside the caller's open transaction. */
final class RewardService
{
    public const LISTING_REWARD = 5;
    public const LISTING_REWARD_DAILY_CAP = 3;

    public function __construct(private readonly PDO $pdo, private readonly WalletService $wallet)
    {
    }

    public function onListingCreated(int $userId, int $listingId, string $title): void
    {
        // Lock the user row first so concurrent creates cannot both slip under the daily cap.
        $this->pdo->prepare('SELECT id FROM users WHERE id = ? FOR UPDATE')->execute([$userId]);
        $st = $this->pdo->prepare(
            "SELECT COUNT(*) FROM sc_transactions WHERE user_id = ? AND kind = 'listing_reward' AND DATE(created_at) = CURDATE()"
        );
        $st->execute([$userId]);
        if ((int) $st->fetchColumn() >= self::LISTING_REWARD_DAILY_CAP) {
            return;
        }
        $this->wallet->credit($userId, self::LISTING_REWARD, 'listing_reward', "Za wystawienie ogłoszenia „{$title}”", $listingId);
    }
}
