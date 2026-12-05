<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Http\JsonResponse;
use App\Http\Request;
use App\Support\Db;

final class CityController
{
    public function index(Request $request, array $params = []): JsonResponse
    {
        $rows = Db::connection()
            ->query('SELECT id, name, voivodeship, lat, lng FROM cities ORDER BY name, id')
            ->fetchAll();
        foreach ($rows as &$r) {
            $r['id'] = (int) $r['id'];
            $r['lat'] = (float) $r['lat'];
            $r['lng'] = (float) $r['lng'];
        }

        return JsonResponse::ok($rows);
    }
}
