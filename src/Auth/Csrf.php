<?php

declare(strict_types=1);

namespace App\Auth;

use App\Http\ApiException;
use App\Http\Request;

final class Csrf
{
    private const EXEMPT = ['/api/auth/login', '/api/auth/register'];

    /** Per-session token; creates the session when needed. */
    public static function token(): string
    {
        SessionGuard::open();

        return $_SESSION['csrf'] ??= bin2hex(random_bytes(32));
    }

    public static function requiresCheck(Request $r): bool
    {
        return in_array($r->method(), ['POST', 'PUT', 'PATCH', 'DELETE'], true)
            && !in_array($r->path(), self::EXEMPT, true);
    }

    /** @throws ApiException 403 csrf_failed when the X-CSRF-Token header is missing or wrong */
    public static function verify(Request $r): void
    {
        if (!self::requiresCheck($r)) {
            return;
        }
        $expected = session_status() === PHP_SESSION_ACTIVE ? ($_SESSION['csrf'] ?? null) : null;
        $given = $r->header('X-CSRF-Token');
        if (!is_string($expected) || $given === null || !hash_equals($expected, $given)) {
            throw new ApiException(403, 'csrf_failed', 'Sesja wygasła lub żądanie jest nieprawidłowe. Odśwież stronę.');
        }
    }
}
