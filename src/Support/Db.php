<?php

declare(strict_types=1);

namespace App\Support;

use PDO;

final class Db
{
    private static ?PDO $connection = null;

    public static function connection(): PDO
    {
        return self::$connection ??= self::connect();
    }

    /** Opens a new connection; $database = null connects without selecting a database. */
    public static function connect(?string $database = ''): PDO
    {
        $cfg = self::config();
        $name = $database === '' ? $cfg['DB_NAME'] : $database;
        $dsn = sprintf(
            'mysql:host=%s;port=%s;%scharset=utf8mb4',
            $cfg['DB_HOST'],
            $cfg['DB_PORT'],
            $name !== null ? "dbname=$name;" : ''
        );

        return new PDO($dsn, $cfg['DB_USER'], $cfg['DB_PASS'], [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
            PDO::MYSQL_ATTR_INIT_COMMAND => "SET NAMES utf8mb4, time_zone = '+00:00'",
        ]);
    }

    public static function reset(): void
    {
        self::$connection = null;
    }

    /** Environment variables win over the .env file. */
    private static function config(): array
    {
        $cfg = [
            'DB_HOST' => '127.0.0.1',
            'DB_PORT' => '3306',
            'DB_NAME' => 'swapit',
            'DB_USER' => 'swapit',
            'DB_PASS' => '',
        ];
        $file = dirname(__DIR__, 2) . '/.env';
        if (is_readable($file)) {
            foreach (file($file, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) as $line) {
                if ($line[0] !== '#' && str_contains($line, '=')) {
                    [$k, $v] = explode('=', $line, 2);
                    if (isset($cfg[trim($k)])) {
                        $cfg[trim($k)] = trim($v);
                    }
                }
            }
        }
        foreach ($cfg as $k => $_) {
            $env = getenv($k);
            if ($env !== false) {
                $cfg[$k] = $env;
            }
        }

        return $cfg;
    }
}
