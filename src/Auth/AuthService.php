<?php

declare(strict_types=1);

namespace App\Auth;

use App\Http\ApiException;
use App\Rewards\ReferralService;
use App\Support\Db;
use App\Support\Validator;
use App\Wallet\WalletService;
use PDO;
use PDOException;

final class AuthService
{
    public const MAX_FAILED_ATTEMPTS = 5;
    public const WINDOW_MINUTES = 15;

    public function __construct(private readonly PDO $pdo)
    {
    }

    public static function make(): self
    {
        return new self(Db::connection());
    }

    public static function normalizeEmail(string $email): string
    {
        return mb_strtolower(trim($email));
    }

    /** @return array{id:int,email:string,display_name:string,city_id:?int,sc_balance:int} */
    public function register(array $input): array
    {
        $v = new Validator();
        $email = $v->string('email', $input['email'] ?? null, 3, 190);
        if ($email !== null) {
            $email = self::normalizeEmail($email);
            if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
                $email = null;
                $v->add('email', 'Podaj poprawny adres e-mail');
            }
        }
        $password = $input['password'] ?? null;
        if (!is_string($password) || mb_strlen($password) < 8) {
            $v->add('password', 'Hasło musi mieć co najmniej 8 znaków');
        } elseif (strlen($password) > 72) {
            $v->add('password', 'Hasło może mieć maksymalnie 72 bajty');
        }
        $name = $v->string('display_name', $input['display_name'] ?? null, 2, 60);
        $cityId = null;
        if (isset($input['city_id']) && $input['city_id'] !== '') {
            $cityId = $v->int('city_id', $input['city_id'], 1, 65535);
            if ($cityId !== null) {
                $st = $this->pdo->prepare('SELECT 1 FROM cities WHERE id = ?');
                $st->execute([$cityId]);
                if (!$st->fetchColumn()) {
                    $v->add('city_id', 'Nieprawidłowe miasto');
                }
            }
        }
        $referrerId = null;
        $rawCode = $input['referral_code'] ?? null;
        if ($rawCode !== null && $rawCode !== '') {
            $referrerId = is_string($rawCode) ? (new ReferralService($this->pdo, new WalletService($this->pdo)))->findReferrer($rawCode) : null;
            if ($referrerId === null && (!is_string($rawCode) || trim($rawCode) !== '')) {
                $v->add('referral_code', 'Nieznany kod polecający');
            }
        }
        $v->assertValid();

        $this->pdo->beginTransaction();
        try {
            $st = $this->pdo->prepare('INSERT INTO users (email, password_hash, display_name, city_id, referred_by) VALUES (?, ?, ?, ?, ?)');
            $st->execute([$email, password_hash($password, PASSWORD_DEFAULT), $name, $cityId, $referrerId]);
            $id = (int) $this->pdo->lastInsertId();
            $tx = (new WalletService($this->pdo))->credit($id, WalletService::SIGNUP_BONUS, 'signup_bonus', 'Bonus powitalny za założenie konta');
            $this->pdo->commit();
        } catch (PDOException $e) {
            $this->pdo->rollBack();
            if (($e->errorInfo[1] ?? null) === 1062) {
                throw new ApiException(409, 'email_taken', 'Ten adres e-mail jest już zarejestrowany.', ['email' => 'Ten adres e-mail jest już zajęty']);
            }
            throw $e;
        } catch (\Throwable $e) {
            $this->pdo->rollBack();
            throw $e;
        }

        return ['id' => $id, 'email' => $email, 'display_name' => $name, 'city_id' => $cityId, 'sc_balance' => $tx['balance_after']];
    }

    /** @return array{id:int,email:string,display_name:string,city_id:?int,sc_balance:int} */
    public function login(string $email, string $password, string $ip): array
    {
        $email = self::normalizeEmail($email);
        if ($this->failedAttempts($email, $ip) >= self::MAX_FAILED_ATTEMPTS) {
            throw new ApiException(429, 'too_many_attempts', 'Zbyt wiele nieudanych prób. Spróbuj ponownie za kilkanaście minut.');
        }
        $st = $this->pdo->prepare('SELECT id, email, password_hash, display_name, city_id, sc_balance FROM users WHERE email = ?');
        $st->execute([$email]);
        $row = $st->fetch();

        // Always run one hash verification so unknown e-mails are not distinguishable by timing.
        $hash = $row['password_hash'] ?? '$2y$10$HMtaKix08XNbAwMgA8rwLeTi2pOPyTv3U0EniHUyqDQ1FmR5IQrde';
        $ok = password_verify($password, $hash) && $row;
        if (!$ok) {
            $this->pdo->prepare('INSERT INTO login_attempts (email, ip) VALUES (?, ?)')->execute([$email, $ip]);
            throw new ApiException(401, 'invalid_credentials', 'Nieprawidłowy e-mail lub hasło.');
        }
        // A successful login clears this pair's failed attempts (fewer than 5 by construction).
        $this->pdo->prepare('DELETE FROM login_attempts WHERE email = ? AND ip = ?')->execute([$email, $ip]);

        return $this->publicUser($row);
    }

    /** @return ?array{id:int,email:string,display_name:string,city_id:?int,sc_balance:int} */
    public function findUser(int $id): ?array
    {
        $st = $this->pdo->prepare('SELECT id, email, display_name, city_id, sc_balance FROM users WHERE id = ?');
        $st->execute([$id]);
        $row = $st->fetch();

        return $row ? $this->publicUser($row) : null;
    }

    private function failedAttempts(string $email, string $ip): int
    {
        $st = $this->pdo->prepare(
            'SELECT COUNT(*) FROM login_attempts WHERE email = ? AND ip = ? AND attempted_at > (NOW() - INTERVAL ' . self::WINDOW_MINUTES . ' MINUTE)'
        );
        $st->execute([$email, $ip]);

        return (int) $st->fetchColumn();
    }

    private function publicUser(array $row): array
    {
        return [
            'id' => (int) $row['id'],
            'email' => (string) $row['email'],
            'display_name' => (string) $row['display_name'],
            'city_id' => $row['city_id'] === null ? null : (int) $row['city_id'],
            'sc_balance' => (int) $row['sc_balance'],
        ];
    }
}
