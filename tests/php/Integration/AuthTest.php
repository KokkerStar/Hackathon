<?php

declare(strict_types=1);

namespace Tests\Integration;

use App\Support\Db;
use PDO;
use PHPUnit\Framework\TestCase;

/** Exercises the real front controller through PHP's built-in server (sessions + cookies). */
final class AuthTest extends TestCase
{
    private static PDO $pdo;
    /** @var resource */
    private static $proc;
    private static int $port;
    private string $jar;

    public static function setUpBeforeClass(): void
    {
        $root = dirname(__DIR__, 3);
        exec(escapeshellarg(PHP_BINARY) . ' ' . escapeshellarg($root . '/database/migrate.php') . ' --fresh --seed --db=podaj_test 2>&1', $out, $code);
        self::assertSame(0, $code, implode("\n", $out));
        Db::reset();
        self::$pdo = Db::connection();

        $sock = stream_socket_server('tcp://127.0.0.1:0');
        self::$port = (int) substr(strrchr((string) stream_socket_get_name($sock, false), ':'), 1);
        fclose($sock);

        self::$proc = proc_open(
            [PHP_BINARY, '-S', '127.0.0.1:' . self::$port, '-t', $root . '/public', $root . '/public/router.php'],
            [0 => ['pipe', 'r'], 1 => ['file', '/dev/null', 'w'], 2 => ['file', '/dev/null', 'w']],
            $pipes,
            $root,
            array_merge(getenv(), ['DB_NAME' => 'podaj_test'])
        );
        for ($i = 0; $i < 50; $i++) {
            if (@fsockopen('127.0.0.1', self::$port)) {
                return;
            }
            usleep(100000);
        }
        self::fail('PHP server did not start');
    }

    public static function tearDownAfterClass(): void
    {
        if (is_resource(self::$proc)) {
            proc_terminate(self::$proc);
            proc_close(self::$proc);
        }
    }

    protected function setUp(): void
    {
        self::$pdo->exec('DELETE FROM login_attempts');
        self::$pdo->exec("DELETE FROM users WHERE email IN ('ala@example.com', 'brak@example.com')");
        $this->jar = tempnam(sys_get_temp_dir(), 'jar');
    }

    protected function tearDown(): void
    {
        @unlink($this->jar);
    }

    /** @return array{int,array,array<string,string>} status, decoded body, headers */
    private function call(string $method, string $path, ?array $body = null, array $headers = []): array
    {
        $ch = curl_init('http://127.0.0.1:' . self::$port . $path);
        $hdr = ['Accept: application/json', 'Content-Type: application/json'];
        foreach ($headers as $k => $v) {
            $hdr[] = "$k: $v";
        }
        curl_setopt_array($ch, [
            CURLOPT_CUSTOMREQUEST => $method,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HEADER => true,
            CURLOPT_HTTPHEADER => $hdr,
            CURLOPT_COOKIEJAR => $this->jar,
            CURLOPT_COOKIEFILE => $this->jar,
            CURLOPT_POSTFIELDS => $body === null ? null : json_encode($body),
        ]);
        $raw = (string) curl_exec($ch);
        $status = curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
        $size = curl_getinfo($ch, CURLINFO_HEADER_SIZE);
        curl_close($ch);

        return [$status, json_decode(substr($raw, $size), true) ?? [], []];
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

    public function testValidCsrfTokenPassesTheGuard(): void
    {
        [, $body] = $this->register();
        [$s] = $this->call('POST', '/api/listings', ['title' => 'x'], ['X-CSRF-Token' => $body['csrf_token']]);
        $this->assertNotSame(403, $s); // route arrives with Task 6; 404/405 until then
    }
}
