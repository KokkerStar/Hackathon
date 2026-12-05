<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Auth\SessionGuard;
use App\Http\ApiException;
use App\Http\JsonResponse;
use App\Http\Request;
use App\Votes\VoteService;

final class VoteController
{
    public function __construct(private readonly VoteService $service = new VoteService())
    {
    }

    public function vote(Request $request, array $params = []): JsonResponse
    {
        $userId = SessionGuard::requireUser();
        $listingId = (int) $params['id'];
        $value = $request->json()['value'] ?? null;

        if (!is_int($value) || $value < -1 || $value > 1) {
            $this->service->assertVotable($userId, $listingId); // 404/403/409 take precedence over 422
            throw new ApiException(422, 'validation_failed', 'Nieprawidłowe dane.', ['value' => 'Dozwolone wartości: -1, 0, 1']);
        }

        return JsonResponse::ok($this->service->vote($userId, $listingId, $value));
    }
}
