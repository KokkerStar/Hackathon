<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Auth\SessionGuard;
use App\Http\JsonResponse;
use App\Http\Request;
use App\Support\Validator;
use App\Takeovers\CompletionService;
use App\Takeovers\TakeoverService;

final class TakeoverController
{
    public function __construct(private readonly TakeoverService $service = new TakeoverService(), private readonly CompletionService $completion = new CompletionService())
    {
    }

    public function take(Request $request, array $params = []): JsonResponse
    {
        $userId = SessionGuard::requireUser();
        $message = $request->json()['message'] ?? null;

        if ($message !== null) {
            $v = new Validator();
            $message = $v->string('message', $message, 0, 500);
            $v->assertValid();
            if ($message === '') {
                $message = null;
            }
        }

        return JsonResponse::ok($this->service->take($userId, (int) $params['id'], $message), 201);
    }

    public function complete(Request $request, array $params = []): JsonResponse
    {
        $userId = SessionGuard::requireUser();
        $r = $this->completion->complete($userId, (int) $params['id']);

        return JsonResponse::ok(['listing_id' => $r['listing_id'], 'amount' => $r['amount'], 'balance' => $r['balance']]);
    }
}
