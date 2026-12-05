<?php

declare(strict_types=1);

use App\Controllers\AuthController;
use App\Controllers\CategoryController;
use App\Controllers\CityController;
use App\Controllers\ListingController;
use App\Http\Router;

$router = new Router();

$router->add('GET', '/api/categories', [new CategoryController(), 'index']);
$router->add('GET', '/api/cities', [new CityController(), 'index']);
$router->add('GET', '/api/listings', [new ListingController(), 'index']);
$router->add('GET', '/api/listings/{id}', [new ListingController(), 'show']);
$router->add('POST', '/api/listings', [new ListingController(), 'store']);
$router->add('PATCH', '/api/listings/{id}', [new ListingController(), 'update']);
$router->add('DELETE', '/api/listings/{id}', [new ListingController(), 'close']);

$router->add('POST', '/api/auth/register', [new AuthController(), 'register']);
$router->add('POST', '/api/auth/login', [new AuthController(), 'login']);
$router->add('POST', '/api/auth/logout', [new AuthController(), 'logout']);
$router->add('GET', '/api/auth/me', [new AuthController(), 'me']);

return $router;
