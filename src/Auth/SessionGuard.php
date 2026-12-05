<?php

declare(strict_types=1);

namespace App\Auth;

use App\Http\ApiException;

final class SessionGuard
{
    /**
     * Resumes an existing session when the browser sent a session cookie; anonymous
     * visitors get no session (and no Set-Cookie) until they log in or register.
     */
    public static function resume(): void
    {
        if (isset($_COOKIE[self::cookieName()])) {
            self::open();
        }
    }

    /** Starts (or continues) the session with hardened cookie parameters. Idempotent. */
    public static function open(): void
    {
        if (session_status() === PHP_SESSION_ACTIVE) {
            return;
        }
        $host = strtolower((string) preg_replace('/:\d+$/', '', $_SERVER['HTTP_HOST'] ?? 'localhost'));
        $local = in_array($host, ['localhost', '127.0.0.1'], true);
        session_name(self::cookieName());
        session_set_cookie_params([
            'lifetime' => 0,
            'path' => '/',
            'secure' => !$local,
            'httponly' => true,
            'samesite' => 'Lax',
        ]);
        session_start();
    }

    public static function cookieName(): string
    {
        return 'podaj_sid';
    }

    public static function login(int $userId): void
    {
        self::open();
        session_regenerate_id(true);
        $_SESSION['user_id'] = $userId;
        unset($_SESSION['csrf']); // fresh token per login
    }

    public static function logout(): void
    {
        if (session_status() === PHP_SESSION_ACTIVE) {
            $_SESSION = [];
            session_destroy();
        }
        if (!headers_sent()) {
            setcookie(self::cookieName(), '', ['expires' => 1, 'path' => '/', 'httponly' => true, 'samesite' => 'Lax']);
        }
    }

    public static function currentUserId(): ?int
    {
        if (session_status() !== PHP_SESSION_ACTIVE) {
            return null;
        }
        $id = $_SESSION['user_id'] ?? null;

        return is_int($id) ? $id : null;
    }

    public static function requireUser(): int
    {
        return self::currentUserId()
            ?? throw new ApiException(401, 'unauthenticated', 'Zaloguj się, aby kontynuować.');
    }
}
