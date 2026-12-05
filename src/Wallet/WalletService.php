<?php

declare(strict_types=1);

namespace App\Wallet;

use App\Http\ApiException;
use App\Support\Db;
use LogicException;
use PDO;

/** Swapcoin wallet: every balance change is one ledger row written in the caller's open transaction. */
final class WalletService
{
    public const SIGNUP_BONUS = 100;

    public function __construct(private readonly PDO $pdo)
    {
    }

    public static function make(): self
    {
        return new self(Db::connection());
    }

    /** @return array{id:int,amount:int,balance_after:int,kind:string,description:string,listing_id:?int,created_at:string} */
    public function credit(int $userId, int $amount, string $kind, string $description, ?int $listingId = null): array
    {
        self::assertPositive($amount);

        return $this->apply($userId, $amount, $kind, $description, $listingId);
    }

    /** @return array{id:int,amount:int,balance_after:int,kind:string,description:string,listing_id:?int,created_at:string} */
    public function debit(int $userId, int $amount, string $kind, string $description, ?int $listingId = null): array
    {
        self::assertPositive($amount);

        return $this->apply($userId, -$amount, $kind, $description, $listingId);
    }

    public function balance(int $userId): int
    {
        $st = $this->pdo->prepare('SELECT sc_balance FROM users WHERE id = ?');
        $st->execute([$userId]);

        return (int) $st->fetchColumn();
    }

    /** @return list<array{id:int,amount:int,balance_after:int,kind:string,description:string,listing_id:?int,created_at:string}> */
    public function history(int $userId, int $limit = 30): array
    {
        $st = $this->pdo->prepare(
            'SELECT id, amount, balance_after, kind, description, listing_id, created_at
             FROM sc_transactions WHERE user_id = ? ORDER BY id DESC LIMIT ' . max(1, $limit)
        );
        $st->execute([$userId]);

        return array_map(self::shape(...), $st->fetchAll());
    }

    private function apply(int $userId, int $delta, string $kind, string $description, ?int $listingId): array
    {
        if (!$this->pdo->inTransaction()) {
            throw new LogicException('WalletService requires an open transaction.');
        }
        if ($delta === 0) {
            throw new LogicException('Amount must be non-zero.');
        }
        $st = $this->pdo->prepare('SELECT sc_balance FROM users WHERE id = ? FOR UPDATE');
        $st->execute([$userId]);
        $current = $st->fetchColumn();
        if ($current === false) {
            throw new LogicException("Unknown user $userId.");
        }
        $after = (int) $current + $delta;
        if ($after < 0) {
            throw new ApiException(402, 'insufficient_funds', 'Masz za mało Swapcoinów.');
        }
        $this->pdo->prepare('UPDATE users SET sc_balance = ? WHERE id = ?')->execute([$after, $userId]);
        $this->pdo->prepare(
            'INSERT INTO sc_transactions (user_id, amount, balance_after, kind, description, listing_id) VALUES (?, ?, ?, ?, ?, ?)'
        )->execute([$userId, $delta, $after, $kind, $description, $listingId]);
        $id = (int) $this->pdo->lastInsertId();
        $row = $this->pdo->query("SELECT id, amount, balance_after, kind, description, listing_id, created_at FROM sc_transactions WHERE id = $id")->fetch();

        return self::shape($row);
    }

    private static function assertPositive(int $amount): void
    {
        if ($amount <= 0) {
            throw new LogicException('Amount must be greater than zero.');
        }
    }

    private static function shape(array $row): array
    {
        return [
            'id' => (int) $row['id'],
            'amount' => (int) $row['amount'],
            'balance_after' => (int) $row['balance_after'],
            'kind' => (string) $row['kind'],
            'description' => (string) $row['description'],
            'listing_id' => $row['listing_id'] === null ? null : (int) $row['listing_id'],
            'created_at' => (string) $row['created_at'],
        ];
    }
}
