<?php

declare(strict_types=1);

// Usage: php database/migrate.php [--fresh] [--seed] [--db=NAME]

require dirname(__DIR__) . '/vendor/autoload.php';

use App\Support\Db;

$opts = getopt('', ['fresh', 'seed', 'db::']);
$fresh = isset($opts['fresh']);
$seed = isset($opts['seed']);
$dbName = $opts['db'] ?? getenv('DB_NAME') ?: null;

$admin = Db::connect(null);
if ($dbName === null) {
    $dbName = Db::connect('')->query('SELECT DATABASE() AS d')->fetch()['d'];
}
$quoted = '`' . str_replace('`', '``', $dbName) . '`';

if ($fresh) {
    $admin->exec("DROP DATABASE IF EXISTS $quoted");
}
$admin->exec("CREATE DATABASE IF NOT EXISTS $quoted CHARACTER SET utf8mb4 COLLATE utf8mb4_polish_ci");

$pdo = Db::connect($dbName);
$pdo->exec('CREATE TABLE IF NOT EXISTS schema_migrations (name VARCHAR(100) PRIMARY KEY)');
$applied = $pdo->query('SELECT name FROM schema_migrations')->fetchAll(PDO::FETCH_COLUMN);

$files = glob(__DIR__ . '/migrations/*.sql');
sort($files);
foreach ($files as $file) {
    $name = basename($file);
    if (in_array($name, $applied, true)) {
        continue;
    }
    $pdo->exec(file_get_contents($file));
    $pdo->prepare('INSERT INTO schema_migrations (name) VALUES (?)')->execute([$name]);
    echo "migrated $name\n";
}

if ($seed) {
    foreach (['categories', 'cities', 'demo'] as $name) {
        $pdo->exec(file_get_contents(__DIR__ . "/seed/$name.sql"));
        echo "seeded $name\n";
    }
}
