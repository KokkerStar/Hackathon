<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Auth\SessionGuard;
use App\Http\JsonResponse;
use App\Http\Request;
use App\Quests\QuestService;

final class QuestController
{
    public function index(Request $request, array $params = []): JsonResponse
    {
        return JsonResponse::ok(QuestService::make()->list(SessionGuard::requireUser()));
    }

    public function claim(Request $request, array $params = []): JsonResponse
    {
        $userId = SessionGuard::requireUser();

        return JsonResponse::ok(QuestService::make()->claim($userId, (string) $params['key']));
    }
}
