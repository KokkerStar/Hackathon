<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Http\ApiException;
use App\Http\JsonResponse;
use App\Http\Request;
use App\Listings\ListingFilters;
use App\Listings\ListingRepository;

final class ListingController
{
    public function __construct(private readonly ListingRepository $repository = new ListingRepository())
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

    /** Task 5 wires SessionGuard here; until then every request is anonymous. */
    private function viewerId(): ?int
    {
        return null;
    }
}
