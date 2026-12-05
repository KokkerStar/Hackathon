<?php

declare(strict_types=1);

use App\Auth\Csrf;
use App\Auth\SessionGuard;
use App\Http\ApiException;
use App\Http\JsonResponse;
use App\Http\Request;

require dirname(__DIR__, 2) . '/vendor/autoload.php';

try {
    /** @var \App\Http\Router $router */
    $router = require dirname(__DIR__, 2) . '/src/Http/routes.php';
    $request = Request::fromGlobals();
    SessionGuard::resume();
    Csrf::verify($request); // before routing: a bad token is 403 even for unknown routes
    $request->assertJsonContentType();
    $response = $router->dispatch($request);
} catch (ApiException $e) {
    $response = JsonResponse::error($e->errorCode(), $e->getMessage(), $e->status(), $e->fields());
} catch (Throwable $e) {
    error_log((string) $e);
    $response = JsonResponse::error('internal_error', 'Wystąpił błąd serwera.', 500);
}

$response->send();
