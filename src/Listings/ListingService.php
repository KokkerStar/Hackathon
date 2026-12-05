<?php

declare(strict_types=1);

namespace App\Listings;

use App\Http\ApiException;
use App\Rewards\RewardService;
use App\Support\Db;
use App\Support\Validator;
use App\Wallet\WalletService;
use PDO;

/** Creates, edits and closes listings; all rules live here so controllers stay thin. */
final class ListingService
{
    private const FIELDS = ['type', 'category_id', 'title', 'description', 'price_type', 'price_amount', 'city_id', 'available_from', 'available_to'];

    public function __construct(private readonly ?PDO $pdo = null, private readonly ?RewardService $rewards = null)
    {
    }

    /**
     * Locks every users row this create may credit, in ascending id order, before anything else in the
     * transaction (the listing INSERT already takes a shared FK lock on the author's row).
     * A referred user always registered after the referrer, so referred -> referrer would be a DESCENDING
     * lock order and could deadlock with CompletionService, which locks payer and provider ascending.
     * The referrer row is only needed while the referral bonus is still unpaid.
     */
    private function lockWallets(PDO $pdo, int $userId): void
    {
        $st = $pdo->prepare('SELECT referred_by FROM users WHERE id = ? AND referral_rewarded_at IS NULL');
        $st->execute([$userId]);
        $referrer = $st->fetchColumn();
        $ids = $referrer === false || $referrer === null ? [$userId] : [$userId, (int) $referrer];
        $in = implode(', ', array_fill(0, count($ids), '?'));
        $pdo->prepare("SELECT id FROM users WHERE id IN ($in) ORDER BY id FOR UPDATE")->execute($ids);
    }

    /** @return int id of the new listing */
    public function create(int $userId, array $input): int
    {
        $pdo = $this->db();
        $data = $this->validate($input);
        $coords = $this->coords($data['city_id']);

        $pdo->beginTransaction();
        try {
            $this->lockWallets($pdo, $userId);
            $st = $pdo->prepare(
                'INSERT INTO listings (user_id, type, category_id, title, description, price_type, price_amount, city_id, lat, lng, available_from, available_to) '
                . 'VALUES (:user_id, :type, :category_id, :title, :description, :price_type, :price_amount, :city_id, :lat, :lng, :available_from, :available_to)'
            );
            $st->execute(['user_id' => $userId, ...$data, 'lat' => $coords['lat'], 'lng' => $coords['lng']]);
            $id = (int) $pdo->lastInsertId();
            ($this->rewards ?? new RewardService($pdo, new WalletService($pdo)))->onListingCreated($userId, $id, $data['title']);
            $pdo->commit();
        } catch (\Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        return $id;
    }

    public function update(int $userId, int $id, array $input): void
    {
        $pdo = $this->db();
        $pdo->beginTransaction();
        try {
            $row = $this->lockOwned($userId, $id);
            $merged = [];
            foreach (self::FIELDS as $f) {
                $merged[$f] = array_key_exists($f, $input) ? $input[$f] : $row[$f];
            }
            $data = $this->validate($merged);
            $set = 'type = :type, category_id = :category_id, title = :title, description = :description, price_type = :price_type, '
                . 'price_amount = :price_amount, city_id = :city_id, available_from = :available_from, available_to = :available_to';
            $params = $data;
            if ($data['city_id'] !== (int) $row['city_id']) {
                $coords = $this->coords($data['city_id']);
                $set .= ', lat = :lat, lng = :lng';
                $params += ['lat' => $coords['lat'], 'lng' => $coords['lng']];
            }
            $st = $pdo->prepare("UPDATE listings SET $set WHERE id = :id");
            $st->execute($params + ['id' => $id]);
            $pdo->commit();
        } catch (\Throwable $e) {
            $pdo->rollBack();
            throw $e;
        }
    }

    public function close(int $userId, int $id): void
    {
        $pdo = $this->db();
        $pdo->beginTransaction();
        try {
            $this->lockOwned($userId, $id);
            $pdo->prepare("UPDATE listings SET status = 'closed' WHERE id = ?")->execute([$id]);
            $pdo->commit();
        } catch (\Throwable $e) {
            $pdo->rollBack();
            throw $e;
        }
    }

    /** Row-locks the listing; 404 unknown, 403 foreign, 409 not active (checked in that order). */
    private function lockOwned(int $userId, int $id): array
    {
        $st = $this->db()->prepare('SELECT * FROM listings WHERE id = ? FOR UPDATE');
        $st->execute([$id]);
        $row = $st->fetch();
        if (!$row) {
            throw new ApiException(404, 'not_found', 'Nie znaleziono ogłoszenia.');
        }
        if ((int) $row['user_id'] !== $userId) {
            throw new ApiException(403, 'forbidden', 'To nie jest Twoje ogłoszenie.');
        }
        if ($row['status'] !== 'active') {
            throw new ApiException(409, 'not_active', 'To ogłoszenie nie jest już aktywne.');
        }

        return $row;
    }

    /**
     * Validates a complete listing payload (create body, or existing row merged with a PATCH).
     * @return array<string,mixed> normalized values keyed like the SQL columns
     */
    private function validate(array $in): array
    {
        $v = new Validator();
        $get = static fn (string $k) => $in[$k] ?? null;

        $type = $v->enum('type', $get('type'), ['offer', 'need']);
        $title = $v->string('title', $get('title'), 5, 100);
        $description = $v->string('description', $get('description'), 20, 2000);
        $priceType = $v->enum('price_type', $get('price_type'), ['free', 'exchange', 'fixed', 'negotiable']);
        $categoryId = $v->int('category_id', $get('category_id'), 1, 65535);
        $cityId = $v->int('city_id', $get('city_id'), 1, 65535);
        if ($categoryId !== null && !$this->exists('categories', $categoryId)) {
            $v->add('category_id', 'Nieznana kategoria');
        }
        if ($cityId !== null && !$this->exists('cities', $cityId)) {
            $v->add('city_id', 'Nieznane miasto');
        }

        $amount = $this->emptyToNull($get('price_amount'));
        if ($priceType === 'fixed') {
            if ($amount === null) {
                $v->add('price_amount', 'Podaj kwotę');
            } else {
                $amount = $v->int('price_amount', $amount, 0, 1300000);
            }
        } elseif ($priceType === 'negotiable' && $amount !== null) {
            $amount = $v->int('price_amount', $amount, 0, 1300000);
        } else {
            $amount = null; // free / exchange never carry an amount
        }

        $from = $this->emptyToNull($get('available_from'));
        $to = $this->emptyToNull($get('available_to'));
        $from = $from === null ? null : $v->date('available_from', $from);
        $to = $to === null ? null : $v->date('available_to', $to);
        if ($from !== null && $to !== null && $to < $from) {
            $v->add('available_to', 'Data „do” nie może być wcześniejsza niż „od”');
        }

        $v->assertValid();

        return [
            'type' => $type,
            'category_id' => $categoryId,
            'title' => $title,
            'description' => $description,
            'price_type' => $priceType,
            'price_amount' => $amount,
            'city_id' => $cityId,
            'available_from' => $from,
            'available_to' => $to,
        ];
    }

    private function emptyToNull(mixed $value): mixed
    {
        return $value === '' ? null : $value;
    }

    private function exists(string $table, int $id): bool
    {
        $st = $this->db()->prepare("SELECT 1 FROM $table WHERE id = ?"); // $table is a literal from this class
        $st->execute([$id]);

        return (bool) $st->fetchColumn();
    }

    /** @return array{lat:string,lng:string} */
    private function coords(int $cityId): array
    {
        $st = $this->db()->prepare('SELECT lat, lng FROM cities WHERE id = ?');
        $st->execute([$cityId]);

        return $st->fetch();
    }

    private function db(): PDO
    {
        return $this->pdo ?? Db::connection();
    }
}
