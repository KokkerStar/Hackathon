<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Http\JsonResponse;
use App\Http\Request;
use App\Support\Db;

final class CategoryController
{
    public function index(Request $request, array $params = []): JsonResponse
    {
        $rows = Db::connection()
            ->query('SELECT id, slug, name, icon FROM categories ORDER BY sort_order, id')
            ->fetchAll();
        foreach ($rows as &$r) {
            $r['id'] = (int) $r['id'];
        }

        return JsonResponse::ok($rows);
    }
}
