<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Auth\SessionGuard;
use PHPUnit\Framework\TestCase;

final class SessionGuardTest extends TestCase
{
    private array $server;

    protected function setUp(): void
    {
        $this->server = $_SERVER;
        foreach (['SESSION_SECURE', 'TRUST_PROXY'] as $k) {
            putenv($k);
        }
        foreach (['HTTPS', 'REQUEST_SCHEME', 'SERVER_PORT', 'HTTP_X_FORWARDED_PROTO'] as $k) {
            unset($_SERVER[$k]);
        }
    }

    protected function tearDown(): void
    {
        $_SERVER = $this->server;
        putenv('SESSION_SECURE');
        putenv('TRUST_PROXY');
    }

    public function testPlainHttpOnLanHostIsNotSecure(): void
    {
        $_SERVER['HTTP_HOST'] = '192.168.1.20:8080';
        $_SERVER['SERVER_PORT'] = '8080';
        $this->assertFalse(SessionGuard::useSecureCookie());
    }

    public function testHttpsSignalsAreSecure(): void
    {
        $_SERVER['HTTPS'] = 'on';
        $this->assertTrue(SessionGuard::useSecureCookie());
        unset($_SERVER['HTTPS']);
        $_SERVER['SERVER_PORT'] = '443';
        $this->assertTrue(SessionGuard::useSecureCookie());
    }

    public function testForwardedProtoNeedsTrustProxy(): void
    {
        $_SERVER['HTTP_X_FORWARDED_PROTO'] = 'https';
        $this->assertFalse(SessionGuard::useSecureCookie());
        putenv('TRUST_PROXY=1');
        $this->assertTrue(SessionGuard::useSecureCookie());
    }

    public function testEnvOverrideWins(): void
    {
        $_SERVER['HTTPS'] = 'on';
        putenv('SESSION_SECURE=0');
        $this->assertFalse(SessionGuard::useSecureCookie());
        unset($_SERVER['HTTPS']);
        putenv('SESSION_SECURE=1');
        $this->assertTrue(SessionGuard::useSecureCookie());
    }
}
