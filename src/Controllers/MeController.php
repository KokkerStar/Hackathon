<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Auth\SessionGuard;
use App\Http\JsonResponse;
use App\Http\Request;
use App\Support\Validator;
use App\Takeovers\MyActivityRepository;

final class MeController
{
    public function __construct(private readonly MyActivityRepository $repository = new MyActivityRepository())
    {
    }

    public function listings(Request $request, array $params = []): JsonResponse
    {
        $userId = SessionGuard::requireUser();
        $status = $request->allQuery()['status'] ?? 'active';
        $v = new Validator();
        $v->enum('status', $status, ['active', 'taken', 'closed']);
        $v->assertValid();

        return JsonResponse::ok(['items' => $this->repository->listings($userId, $status)]);
    }

    public function takeovers(Request $request, array $params = []): JsonResponse
    {
        return JsonResponse::ok(['items' => $this->repository->takeovers(SessionGuard::requireUser())]);
    }
}
