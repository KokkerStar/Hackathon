<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Auth\SessionGuard;
use App\Http\JsonResponse;
use App\Http\Request;
use App\Profile\ProfileService;

final class ProfileController
{
    public function show(Request $request, array $params = []): JsonResponse
    {
        return JsonResponse::ok(ProfileService::make()->get(SessionGuard::requireUser()));
    }

    public function update(Request $request, array $params = []): JsonResponse
    {
        $userId = SessionGuard::requireUser();

        return JsonResponse::ok(ProfileService::make()->update($userId, $request->json()));
    }
}
