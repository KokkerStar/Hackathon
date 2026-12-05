<?php

declare(strict_types=1);

namespace App\Takeovers;

use App\Support\Db;
use PDO;

final class MyActivityRepository
{
    public function __construct(private readonly ?PDO $pdo = null)
    {
    }

    /** @return array<int,array> */
    public function listings(int $userId, string $status): array
    {
        $st = ($this->pdo ?? Db::connection())->prepare(
            'SELECT l.id, l.type, l.title, l.price_type, l.price_amount, l.status, l.upvotes, l.downvotes, l.score, l.created_at, '
            . 'c.id AS category_id, c.name AS category_name, c.icon AS category_icon, ci.id AS city_id, ci.name AS city_name, '
            . 't.message, t.created_at AS taken_at, t.completed_at, tu.display_name AS taker_name, tu.email AS taker_email '
            . 'FROM listings l JOIN categories c ON c.id = l.category_id JOIN cities ci ON ci.id = l.city_id '
            . 'LEFT JOIN takeovers t ON t.listing_id = l.id LEFT JOIN users tu ON tu.id = t.user_id '
            . 'WHERE l.user_id = ? AND l.status = ? ORDER BY l.created_at DESC, l.id DESC'
        );
        $st->execute([$userId, $status]);

        return array_map(function (array $r) use ($status): array {
            $out = $this->base($r);
            if ($status === 'taken') {
                $out['taken_by'] = ['display_name' => $r['taker_name'], 'email' => $r['taker_email']];
                $out['message'] = $r['message'];
                $out['taken_at'] = $r['taken_at'];
                $out['completed_at'] = $r['completed_at'];
                // author is the payer only for needs
                $out['can_complete'] = $r['type'] === 'need' && $r['completed_at'] === null;
            }

            return $out;
        }, $st->fetchAll());
    }

    /** @return array<int,array> */
    public function takeovers(int $userId): array
    {
        $st = ($this->pdo ?? Db::connection())->prepare(
            'SELECT l.id, l.type, l.title, l.price_type, l.price_amount, l.status, l.upvotes, l.downvotes, l.score, l.created_at, '
            . 'c.id AS category_id, c.name AS category_name, c.icon AS category_icon, ci.id AS city_id, ci.name AS city_name, '
            . 't.message, t.created_at AS taken_at, t.completed_at, au.display_name AS author_name, au.email AS author_email '
            . 'FROM takeovers t JOIN listings l ON l.id = t.listing_id JOIN categories c ON c.id = l.category_id '
            . 'JOIN cities ci ON ci.id = l.city_id JOIN users au ON au.id = l.user_id '
            . 'WHERE t.user_id = ? ORDER BY t.created_at DESC, t.id DESC'
        );
        $st->execute([$userId]);

        return array_map(function (array $r): array {
            $out = $this->base($r);
            $out['author'] = ['display_name' => $r['author_name'], 'email' => $r['author_email']];
            $out['message'] = $r['message'];
            $out['taken_at'] = $r['taken_at'];
            $out['completed_at'] = $r['completed_at'];
            // taker is the payer only for offers
            $out['can_complete'] = $r['type'] === 'offer' && $r['status'] === 'taken' && $r['completed_at'] === null;

            return $out;
        }, $st->fetchAll());
    }

    private function base(array $r): array
    {
        return [
            'id' => (int) $r['id'],
            'type' => $r['type'],
            'title' => $r['title'],
            'category' => ['id' => (int) $r['category_id'], 'name' => $r['category_name'], 'icon' => $r['category_icon']],
            'city' => ['id' => (int) $r['city_id'], 'name' => $r['city_name']],
            'price_type' => $r['price_type'],
            'price_amount' => $r['price_amount'] === null ? null : (int) $r['price_amount'],
            'status' => $r['status'],
            'upvotes' => (int) $r['upvotes'],
            'downvotes' => (int) $r['downvotes'],
            'score' => (int) $r['score'],
            'created_at' => $r['created_at'],
        ];
    }
}
