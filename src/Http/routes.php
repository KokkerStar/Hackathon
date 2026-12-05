<?php

declare(strict_types=1);

use App\Controllers\AuthController;
use App\Controllers\CategoryController;
use App\Controllers\CityController;
use App\Controllers\ListingController;
use App\Controllers\MeController;
use App\Controllers\ProfileController;
use App\Controllers\QuestController;
use App\Controllers\SavedController;
use App\Controllers\TakeoverController;
use App\Controllers\VoteController;
use App\Controllers\WalletController;
use App\Http\Router;

$router = new Router();

$router->add('GET', '/api/categories', [new CategoryController(), 'index']);
$router->add('GET', '/api/cities', [new CityController(), 'index']);
$router->add('GET', '/api/listings', [new ListingController(), 'index']);
$router->add('GET', '/api/listings/{id}', [new ListingController(), 'show']);
$router->add('POST', '/api/listings', [new ListingController(), 'store']);
$router->add('PATCH', '/api/listings/{id}', [new ListingController(), 'update']);
$router->add('DELETE', '/api/listings/{id}', [new ListingController(), 'close']);

$router->add('PUT', '/api/listings/{id}/vote', [new VoteController(), 'vote']);
$router->add('PUT', '/api/listings/{id}/save', [new SavedController(), 'save']);
$router->add('DELETE', '/api/listings/{id}/save', [new SavedController(), 'unsave']);
$router->add('POST', '/api/listings/{id}/take', [new TakeoverController(), 'take']);
$router->add('POST', '/api/listings/{id}/complete', [new TakeoverController(), 'complete']);

$router->add('GET', '/api/me/listings', [new MeController(), 'listings']);
$router->add('GET', '/api/me/takeovers', [new MeController(), 'takeovers']);
$router->add('GET', '/api/me/saved', [new SavedController(), 'index']);
$router->add('GET', '/api/me/wallet', [new WalletController(), 'show']);
$router->add('GET', '/api/me/profile', [new ProfileController(), 'show']);
$router->add('PATCH', '/api/me/profile', [new ProfileController(), 'update']);
$router->add('GET', '/api/me/quests', [new QuestController(), 'index']);
$router->add('POST', '/api/me/quests/{key}/claim', [new QuestController(), 'claim']);

$router->add('POST', '/api/auth/register', [new AuthController(), 'register']);
$router->add('POST', '/api/auth/login', [new AuthController(), 'login']);
$router->add('POST', '/api/auth/logout', [new AuthController(), 'logout']);
$router->add('GET', '/api/auth/me', [new AuthController(), 'me']);

return $router;
