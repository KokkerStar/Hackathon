<?php

// Usage: php complete_worker.php <userId> <listingId> <startFile>
// Prints "ready", waits until <startFile> exists, then calls CompletionService::complete and prints a JSON result line.
declare(strict_types=1);

require dirname(__DIR__, 4) . '/vendor/autoload.php';

[, $userId, $listingId, $startFile] = $argv;
$service = new App\Takeovers\CompletionService();
echo "ready\n";
fflush(STDOUT);
$deadline = microtime(true) + 20;
while (!file_exists($startFile)) {
    if (microtime(true) > $deadline) {
        fwrite(STDERR, "start timeout\n");
        exit(2);
    }
    usleep(200);
}
try {
    $r = $service->complete((int) $userId, (int) $listingId);
    echo json_encode(['ok' => true] + $r), "\n";
} catch (App\Http\ApiException $e) {
    echo json_encode(['ok' => false, 'status' => $e->status(), 'code' => $e->errorCode()]), "\n";
}
