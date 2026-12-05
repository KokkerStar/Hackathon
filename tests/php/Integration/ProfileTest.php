<?php

declare(strict_types=1);

namespace Tests\Integration;

final class ProfileTest extends HttpServerTestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        self::$pdo->exec("DELETE FROM users WHERE email LIKE '%@profile.test'");
    }

    protected function tearDown(): void
    {
        self::$pdo->exec("DELETE FROM users WHERE email LIKE '%@profile.test'");
        parent::tearDown();
    }

    private function signUp(): string
    {
        [, $b] = $this->call('POST', '/api/auth/register', ['email' => 'p1@profile.test', 'password' => 'tajnehaslo1', 'display_name' => 'Profilowy']);

        return $b['csrf_token'];
    }

    public function testRequiresLogin(): void
    {
        [$s] = $this->call('GET', '/api/me/profile');
        $this->assertSame(401, $s);
    }

    public function testGetShape(): void
    {
        $this->signUp();
        [$s, $b] = $this->call('GET', '/api/me/profile');
        $this->assertSame(200, $s);
        $this->assertSame(['display_name', 'email', 'city_id', 'bio', 'referral_code', 'created_at'], array_keys($b));
        $this->assertSame('p1@profile.test', $b['email']);
        $this->assertNull($b['bio']);
        $this->assertNotEmpty($b['referral_code']);
    }

    public function testPatchRoundTrip(): void
    {
        $csrf = $this->signUp();
        [$s, $b] = $this->call('PATCH', '/api/me/profile', ['display_name' => '  Nowe Imię ', 'city_id' => 1, 'bio' => ' Kilka zdań o mnie. '], ['X-CSRF-Token' => $csrf]);
        $this->assertSame(200, $s, json_encode($b));
        $this->assertSame('Nowe Imię', $b['display_name']);
        $this->assertSame(1, $b['city_id']);
        $this->assertSame('Kilka zdań o mnie.', $b['bio']);
        [, $g] = $this->call('GET', '/api/me/profile');
        $this->assertSame($b, $g);
        [, $c] = $this->call('PATCH', '/api/me/profile', ['bio' => '', 'city_id' => null], ['X-CSRF-Token' => $csrf]);
        $this->assertNull($c['bio']);
        $this->assertNull($c['city_id']);
        $this->assertSame('Nowe Imię', $c['display_name']);
    }

    public function testValidation(): void
    {
        $csrf = $this->signUp();
        $h = ['X-CSRF-Token' => $csrf];
        [$s, $b] = $this->call('PATCH', '/api/me/profile', ['display_name' => 'A'], $h);
        $this->assertSame(422, $s);
        $this->assertArrayHasKey('display_name', $b['error']['fields']);
        [$s, $b] = $this->call('PATCH', '/api/me/profile', ['bio' => str_repeat('x', 301)], $h);
        $this->assertSame(422, $s);
        $this->assertArrayHasKey('bio', $b['error']['fields']);
        [$s, $b] = $this->call('PATCH', '/api/me/profile', ['city_id' => 999999], $h);
        $this->assertSame(422, $s);
        $this->assertArrayHasKey('city_id', $b['error']['fields']);
    }
}
