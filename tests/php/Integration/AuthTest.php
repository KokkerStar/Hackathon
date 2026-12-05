<?php

declare(strict_types=1);

namespace Tests\Integration;

/** Exercises the real front controller through PHP's built-in server (sessions + cookies). */
final class AuthTest extends HttpServerTestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        self::$pdo->exec('DELETE FROM login_attempts');
        self::$pdo->exec("DELETE FROM users WHERE email IN ('ala@example.com', 'brak@example.com')");
    }

    private function register(string $email = 'Ala@Example.com', string $pass = 'tajnehaslo1'): array
    {
        return $this->call('POST', '/api/auth/register', ['email' => $email, 'password' => $pass, 'display_name' => 'Ala Test']);
    }

    public function testRegisterCreatesHashedUserAndSession(): void
    {
        [$status, $body] = $this->register();
        $this->assertSame(201, $status);
        $this->assertSame('ala@example.com', $body['user']['email']);
        $this->assertNotEmpty($body['csrf_token']);
        $this->assertArrayNotHasKey('password_hash', $body['user']);
        $this->assertSame(100, $body['user']['sc_balance']);

        $hash = self::$pdo->query("SELECT password_hash FROM users WHERE email='ala@example.com'")->fetchColumn();
        $this->assertNotSame('tajnehaslo1', $hash);
        $this->assertTrue(password_verify('tajnehaslo1', $hash));

        [$s, $me] = $this->call('GET', '/api/auth/me');
        $this->assertSame(200, $s);
        $this->assertSame($body['user']['id'], $me['user']['id']);
        $this->assertSame($body['csrf_token'], $me['csrf_token']);
    }

    public function testRegisterValidatesFields(): void
    {
        [$status, $body] = $this->call('POST', '/api/auth/register', ['email' => 'nope', 'password' => 'short', 'display_name' => 'A']);
        $this->assertSame(422, $status);
        $this->assertArrayHasKey('email', $body['error']['fields']);
        $this->assertArrayHasKey('password', $body['error']['fields']);
        $this->assertArrayHasKey('display_name', $body['error']['fields']);
    }

    public function testDuplicateEmailCaseInsensitiveIs409(): void
    {
        $this->register('ala@example.com');
        [$status, $body] = $this->register('ALA@EXAMPLE.COM');
        $this->assertSame(409, $status);
        $this->assertSame('email_taken', $body['error']['code']);
    }

    public function testLoginSuccessAndMeAndLogout(): void
    {
        $this->register();
        $this->call('POST', '/api/auth/logout', null, ['X-CSRF-Token' => 'x']); // no session yet is fine
        [$status, $body] = $this->call('POST', '/api/auth/login', ['email' => 'ALA@example.com', 'password' => 'tajnehaslo1']);
        $this->assertSame(200, $status);
        $csrf = $body['csrf_token'];

        [$s] = $this->call('POST', '/api/auth/logout', null, ['X-CSRF-Token' => $csrf]);
        $this->assertSame(204, $s);
        [$s] = $this->call('GET', '/api/auth/me');
        $this->assertSame(401, $s);
    }

    public function testWrongPasswordAndUnknownEmailShareMessage(): void
    {
        $this->register();
        [$s1, $b1] = $this->call('POST', '/api/auth/login', ['email' => 'ala@example.com', 'password' => 'zlehaslo123']);
        [$s2, $b2] = $this->call('POST', '/api/auth/login', ['email' => 'brak@example.com', 'password' => 'zlehaslo123']);
        $this->assertSame(401, $s1);
        $this->assertSame(401, $s2);
        $this->assertSame('invalid_credentials', $b1['error']['code']);
        $this->assertSame($b1['error']['message'], $b2['error']['message']);
    }

    public function testSixthFailedAttemptIsRateLimitedEvenWithCorrectPassword(): void
    {
        $this->register();
        for ($i = 0; $i < 5; $i++) {
            [$s] = $this->call('POST', '/api/auth/login', ['email' => 'ala@example.com', 'password' => 'zlehaslo123']);
            $this->assertSame(401, $s);
        }
        [$s, $b] = $this->call('POST', '/api/auth/login', ['email' => 'ala@example.com', 'password' => 'tajnehaslo1']);
        $this->assertSame(429, $s);
        $this->assertSame('too_many_attempts', $b['error']['code']);
    }

    public function testStateChangingRequestWithoutCsrfTokenIs403(): void
    {
        $this->register();
        [$s, $b] = $this->call('POST', '/api/listings', ['title' => 'x']);
        $this->assertSame(403, $s);
        $this->assertSame('csrf_failed', $b['error']['code']);

        [$s] = $this->call('POST', '/api/listings', ['title' => 'x'], ['X-CSRF-Token' => 'wrong']);
        $this->assertSame(403, $s);
    }

    public function testLoginWithNonJsonContentTypeIs415(): void
    {
        $this->register();
        foreach (['text/plain', 'application/x-www-form-urlencoded', ''] as $type) {
            [$s, $b] = $this->callRaw('POST', '/api/auth/login', '{"email":"a@b.pl","password":"x"}', ['Content-Type' => $type]);
            $this->assertSame(415, $s, "type '$type'");
            $this->assertSame('unsupported_media_type', $b['error']['code']);
        }
    }

    public function testJsonContentTypeWithCharsetAndEmptyBodiesAreAccepted(): void
    {
        [$s] = $this->callRaw('POST', '/api/auth/login', '{"email":"nobody@example.pl","password":"x"}', ['Content-Type' => 'application/json; charset=utf-8']);
        $this->assertSame(401, $s);
        [$s] = $this->callRaw('POST', '/api/auth/logout', null, ['Content-Type' => 'text/plain']);
        $this->assertNotSame(415, $s); // empty-body writes need no content type
    }

    public function testValidCsrfTokenPassesTheGuard(): void
    {
        [, $body] = $this->register();
        [$s] = $this->call('POST', '/api/listings', ['title' => 'x'], ['X-CSRF-Token' => $body['csrf_token']]);
        $this->assertNotSame(403, $s); // route arrives with Task 6; 404/405 until then
    }
}
