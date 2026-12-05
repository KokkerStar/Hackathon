<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Auth\SessionGuard;
use App\Http\JsonResponse;
use App\Http\Request;
use App\Saved\SavedListingService;

final class SavedController
{
    public function __construct(private readonly SavedListingService $service = new SavedListingService())
    {
    }

    public function save(Request $request, array $params = []): JsonResponse
    {
        $userId = SessionGuard::requireUser();
        $listingId = (int) $params['id'];
        $this->service->save($userId, $listingId);

        return JsonResponse::ok(['listing_id' => $listingId, 'saved' => true]);
    }

    public function unsave(Request $request, array $params = []): JsonResponse
    {
        $userId = SessionGuard::requireUser();
        $listingId = (int) $params['id'];
        $this->service->unsave($userId, $listingId);

        return JsonResponse::ok(['listing_id' => $listingId, 'saved' => false]);
    }

    public function index(Request $request, array $params = []): JsonResponse
    {
        return JsonResponse::ok(['items' => $this->service->listFor(SessionGuard::requireUser())]);
    }
}
