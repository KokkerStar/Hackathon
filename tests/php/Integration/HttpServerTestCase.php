<?php

declare(strict_types=1);

namespace Tests\Integration;

use App\Support\Db;
use PDO;
use PHPUnit\Framework\TestCase;

/** Boots the real front controller on PHP's built-in server (random port, swapit_test DB) and talks to it with cookies. */
abstract class HttpServerTestCase extends TestCase
{
    protected static PDO $pdo;
    /** @var resource */
    private static $proc;
    private static int $port;
    protected string $jar;

    public static function setUpBeforeClass(): void
    {
        $root = dirname(__DIR__, 3);
        exec(escapeshellarg(PHP_BINARY) . ' ' . escapeshellarg($root . '/database/migrate.php') . ' --fresh --seed --db=swapit_test 2>&1', $out, $code);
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
            array_merge(getenv(), ['DB_NAME' => 'swapit_test'])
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
        $this->jar = tempnam(sys_get_temp_dir(), 'jar');
    }

    protected function tearDown(): void
    {
        @unlink($this->jar);
    }

    /** @return array{int,array,array<string,string>} status, decoded body, headers */
    protected function call(string $method, string $path, ?array $body = null, array $headers = []): array
    {
        return $this->callRaw($method, $path, $body === null ? null : json_encode($body), $headers);
    }

    /** @return array{int,array,array<string,string>} like call(), but with a raw body string and overridable headers (e.g. Content-Type) */
    protected function callRaw(string $method, string $path, ?string $rawBody, array $headers = []): array
    {
        $ch = curl_init('http://127.0.0.1:' . self::$port . $path);
        $merged = ['Accept' => 'application/json', 'Content-Type' => 'application/json'];
        foreach ($headers as $k => $v) {
            $merged[$k] = $v;
        }
        $hdr = [];
        foreach ($merged as $k => $v) {
            $hdr[] = "$k: $v";
        }
        curl_setopt_array($ch, [
            CURLOPT_CUSTOMREQUEST => $method,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HEADER => true,
            CURLOPT_HTTPHEADER => $hdr,
            CURLOPT_COOKIEJAR => $this->jar,
            CURLOPT_COOKIEFILE => $this->jar,
            CURLOPT_POSTFIELDS => $rawBody,
        ]);
        $raw = (string) curl_exec($ch);
        $status = curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
        $size = curl_getinfo($ch, CURLINFO_HEADER_SIZE);
        curl_close($ch);

        return [$status, json_decode(substr($raw, $size), true) ?? [], []];
    }
}
