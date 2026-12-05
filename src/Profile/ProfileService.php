<?php

declare(strict_types=1);

namespace App\Profile;

use App\Rewards\ReferralService;
use App\Support\Db;
use App\Support\Validator;
use App\Wallet\WalletService;
use PDO;

final class ProfileService
{
    public function __construct(private readonly PDO $pdo)
    {
    }

    public static function make(): self
    {
        return new self(Db::connection());
    }

    /** @return array{display_name:string,email:string,city_id:?int,bio:?string,referral_code:string,created_at:string} */
    public function get(int $userId): array
    {
        $st = $this->pdo->prepare('SELECT display_name, email, city_id, bio, created_at FROM users WHERE id = ?');
        $st->execute([$userId]);
        $u = $st->fetch();
        $code = (new ReferralService($this->pdo, new WalletService($this->pdo)))->codeFor($userId);

        return [
            'display_name' => $u['display_name'],
            'email' => $u['email'],
            'city_id' => $u['city_id'] === null ? null : (int) $u['city_id'],
            'bio' => $u['bio'],
            'referral_code' => $code,
            'created_at' => $u['created_at'],
        ];
    }

    public function update(int $userId, array $input): array
    {
        $v = new Validator();
        $set = [];
        if (array_key_exists('display_name', $input)) {
            $name = $v->string('display_name', $input['display_name'], 2, 60);
            $set['display_name'] = $name;
        }
        if (array_key_exists('city_id', $input)) {
            $city = null;
            if ($input['city_id'] !== null) {
                $city = $v->int('city_id', $input['city_id'], 1, 65535);
                if ($city !== null) {
                    $st = $this->pdo->prepare('SELECT COUNT(*) FROM cities WHERE id = ?');
                    $st->execute([$city]);
                    if ((int) $st->fetchColumn() === 0) {
                        $v->add('city_id', 'Nieprawidłowe miasto');
                    }
                }
            }
            $set['city_id'] = $city;
        }
        if (array_key_exists('bio', $input)) {
            $bio = null;
            if ($input['bio'] !== null) {
                $bio = $v->string('bio', $input['bio'], 0, 300);
                if ($bio === '') {
                    $bio = null;
                }
            }
            $set['bio'] = $bio;
        }
        $v->assertValid();

        if ($set) {
            $cols = implode(', ', array_map(static fn (string $c): string => "$c = ?", array_keys($set)));
            $this->pdo->prepare("UPDATE users SET $cols WHERE id = ?")->execute([...array_values($set), $userId]);
        }

        return $this->get($userId);
    }
}
