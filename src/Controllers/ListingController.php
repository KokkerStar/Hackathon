<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Auth\SessionGuard;
use App\Http\ApiException;
use App\Http\JsonResponse;
use App\Http\Request;
use App\Listings\ListingFilters;
use App\Listings\ListingRepository;
use App\Listings\ListingService;

final class ListingController
{
    public function __construct(private readonly ListingRepository $repository = new ListingRepository(), private readonly ListingService $service = new ListingService())
    {
    }

    public function index(Request $request, array $params = []): JsonResponse
    {
        $filters = ListingFilters::fromQuery($request->allQuery());
        $result = $this->repository->search($filters, $this->viewerId());

        return JsonResponse::ok([
            'items' => $result['items'],
            'total' => $result['total'],
            'page' => $filters->page,
            'per_page' => $filters->perPage,
            'sort_applied' => $filters->sort,
        ]);
    }

    public function show(Request $request, array $params = []): JsonResponse
    {
        $listing = $this->repository->findById((int) $params['id'], $this->viewerId());
        if ($listing === null) {
            throw new ApiException(404, 'not_found', 'Nie znaleziono ogłoszenia.');
        }

        return JsonResponse::ok($listing);
    }

    public function store(Request $request, array $params = []): JsonResponse
    {
        $userId = SessionGuard::requireUser();
        $id = $this->service->create($userId, $request->json());

        return JsonResponse::ok(['id' => $id], 201);
    }

    public function update(Request $request, array $params = []): JsonResponse
    {
        $userId = SessionGuard::requireUser();
        $id = (int) $params['id'];
        $this->service->update($userId, $id, $request->json());

        return JsonResponse::ok($this->repository->findById($id, $userId));
    }

    public function close(Request $request, array $params = []): JsonResponse
    {
        $this->service->close(SessionGuard::requireUser(), (int) $params['id']);

        return JsonResponse::ok(null, 204);
    }

    private function viewerId(): ?int
    {
        return SessionGuard::currentUserId();
    }
}
