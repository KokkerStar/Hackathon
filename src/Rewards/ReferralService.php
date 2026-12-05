<?php

declare(strict_types=1);

namespace App\Rewards;

use App\Wallet\WalletService;
use PDO;
use PDOException;

/** Referral codes and the one-off referral bonus; payout runs inside the caller's open transaction. */
final class ReferralService
{
    public const REFERRAL_BONUS = 150;
    public const REFERRAL_MONTHLY_CAP = 10;
    private const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    private const CODE_LENGTH = 8;

    public function __construct(private readonly PDO $pdo, private readonly WalletService $wallet)
    {
    }

    public function codeFor(int $userId): string
    {
        $st = $this->pdo->prepare('SELECT referral_code FROM users WHERE id = ?');
        $st->execute([$userId]);
        $code = $st->fetchColumn();
        if (is_string($code) && $code !== '') {
            return $code;
        }
        while (true) {
            $candidate = '';
            for ($i = 0; $i < self::CODE_LENGTH; $i++) {
                $candidate .= self::ALPHABET[random_int(0, strlen(self::ALPHABET) - 1)];
            }
            try {
                $up = $this->pdo->prepare('UPDATE users SET referral_code = ? WHERE id = ? AND referral_code IS NULL');
                $up->execute([$candidate, $userId]);
            } catch (PDOException $e) {
                if (($e->errorInfo[1] ?? null) === 1062) {
                    continue; // code already taken by another user, draw again
                }
                throw $e;
            }
            if ($up->rowCount() === 1) {
                return $candidate;
            }
            // Lost a race with a concurrent request that assigned the code first.
            $st->execute([$userId]);

            return (string) $st->fetchColumn();
        }
    }

    public function findReferrer(string $code): ?int
    {
        $code = strtoupper(trim($code));
        if ($code === '') {
            return null;
        }
        $st = $this->pdo->prepare('SELECT id FROM users WHERE referral_code = ?');
        $st->execute([$code]);
        $id = $st->fetchColumn();

        return $id === false ? null : (int) $id;
    }

    /**
     * Pays each referred party's referrer on that party's first qualifying completion: the deal must be priced
     * (amount > 0) and the counterparty must be neither the referrer nor another user referred by the same
     * referrer (anti-farming). A non-qualifying completion changes nothing, so the bonus stays pending.
     * Caller (CompletionService) has already locked payer, provider and pending referrers in ascending id order
     * inside its transaction.
     */
    public function onFirstCompletion(int $payerId, int $providerId, int $amount): void
    {
        if ($amount <= 0) {
            return;
        }
        $pairs = [[$payerId, $providerId], [$providerId, $payerId]];
        usort($pairs, fn (array $x, array $y): int => $x[0] <=> $y[0]);
        // Locking (current) reads of both parties (already locked by the caller): under REPEATABLE READ a plain
        // SELECT would still show the snapshot taken before we waited for a concurrent completion of the same
        // user, and pay the bonus twice.
        $st = $this->pdo->prepare('SELECT display_name, referred_by, referral_rewarded_at FROM users WHERE id = ? FOR UPDATE');
        $users = [];
        foreach ($pairs as [$userId]) {
            $st->execute([$userId]);
            $users[$userId] = $st->fetch();
        }
        foreach ($pairs as [$userId, $counterpartyId]) {
            $user = $users[$userId];
            if (!$user || $user['referred_by'] === null || $user['referral_rewarded_at'] !== null) {
                continue;
            }
            $referrerId = (int) $user['referred_by'];
            // Anti-farming: no bonus for a deal with the referrer or with another account the same referrer invited.
            $counterparty = $users[$counterpartyId];
            $counterpartyReferrer = $counterparty && $counterparty['referred_by'] !== null ? (int) $counterparty['referred_by'] : null;
            if ($referrerId === $counterpartyId || $referrerId === $counterpartyReferrer) {
                continue;
            }
            $this->pdo->prepare('UPDATE users SET referral_rewarded_at = NOW() WHERE id = ?')->execute([$userId]);
            // Current read as well (referrer row is already locked), so the monthly cap cannot be overshot.
            $count = $this->pdo->prepare(
                "SELECT COUNT(*) FROM sc_transactions WHERE user_id = ? AND kind = 'referral_bonus' AND created_at >= DATE_FORMAT(CURDATE(), '%Y-%m-01') FOR UPDATE"
            );
            $count->execute([$referrerId]);
            if ((int) $count->fetchColumn() >= self::REFERRAL_MONTHLY_CAP) {
                continue;
            }
            $this->wallet->credit($referrerId, self::REFERRAL_BONUS, 'referral_bonus', "Polecenie: {$user['display_name']} dołącza do Swap it");
        }
    }
}
