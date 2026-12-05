<?php

// Router for the PHP built-in server: php -S localhost:8080 -t public public/router.php
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);

if (str_starts_with($path, '/api/') || $path === '/api') {
    require __DIR__ . '/api/index.php';

    return true;
}

return false; // serve static files as-is
