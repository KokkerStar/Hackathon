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
        ini_set('session.use_strict_mode', '1');
        session_name(self::cookieName());
        session_set_cookie_params([
            'lifetime' => 0,
            'path' => '/',
            'secure' => self::useSecureCookie(),
            'httponly' => true,
            'samesite' => 'Lax',
        ]);
        session_start();
    }

    /**
     * Secure flag follows the real request scheme, so plain-http LAN access keeps its session.
     * SESSION_SECURE=0/1 overrides; X-Forwarded-Proto is honoured only with TRUST_PROXY=1.
     */
    public static function useSecureCookie(): bool
    {
        $override = self::env('SESSION_SECURE');
        if ($override === '0' || $override === '1') {
            return $override === '1';
        }
        $https = strtolower((string) ($_SERVER['HTTPS'] ?? ''));
        if ($https === 'on' || $https === '1') {
            return true;
        }
        if (strtolower((string) ($_SERVER['REQUEST_SCHEME'] ?? '')) === 'https' || (string) ($_SERVER['SERVER_PORT'] ?? '') === '443') {
            return true;
        }
        if (self::env('TRUST_PROXY') === '1') {
            $proto = strtolower(trim(explode(',', (string) ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? ''))[0]));

            return $proto === 'https';
        }

        return false;
    }

    private static function env(string $name): ?string
    {
        $v = getenv($name);

        return $v === false ? null : (string) $v;
    }

    public static function cookieName(): string
    {
        return 'swapit_sid';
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
