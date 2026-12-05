<?php

// Usage: php vote_worker.php <userId> <listingId> <startFile> <values,comma,separated>
// Waits until <startFile> exists, then casts the votes through VoteService against DB_NAME.
declare(strict_types=1);

require dirname(__DIR__, 4) . '/vendor/autoload.php';

[, $userId, $listingId, $startFile, $values] = $argv;
while (!file_exists($startFile)) {
    usleep(500);
}
$service = new App\Votes\VoteService();
foreach (explode(',', $values) as $v) {
    $service->vote((int) $userId, (int) $listingId, (int) $v);
}
echo "ok\n";
