<?php

declare(strict_types=1);

use App\Controllers\CategoryController;
use App\Controllers\CityController;
use App\Controllers\ListingController;
use App\Http\Router;

$router = new Router();

$router->add('GET', '/api/categories', [new CategoryController(), 'index']);
$router->add('GET', '/api/cities', [new CityController(), 'index']);
$router->add('GET', '/api/listings', [new ListingController(), 'index']);
$router->add('GET', '/api/listings/{id}', [new ListingController(), 'show']);

return $router;
