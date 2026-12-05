<?php

declare(strict_types=1);

namespace App\Http;

final class Router
{
    /** @var list<array{string,string,callable}> method, regex, handler */
    private array $routes = [];

    /** Handlers receive (Request $request, array $params) and return JsonResponse. */
    public function add(string $method, string $pattern, callable $handler): void
    {
        // {key} matches a slug (e.g. a quest key); every other placeholder is numeric.
        $regex = preg_replace('#\{key\}#', '(?P<key>[a-z_]+)', $pattern);
        $regex = preg_replace('#\{(\w+)\}#', '(?P<$1>\d+)', $regex);
        $this->routes[] = [strtoupper($method), '#^' . $regex . '$#', $handler];
    }

    public function dispatch(Request $request): JsonResponse
    {
        $pathMatched = false;
        foreach ($this->routes as [$method, $regex, $handler]) {
            if (!preg_match($regex, $request->path(), $m)) {
                continue;
            }
            $pathMatched = true;
            if ($method !== $request->method()) {
                continue;
            }
            $params = array_filter($m, 'is_string', ARRAY_FILTER_USE_KEY);

            return $handler($request, $params);
        }

        return $pathMatched
            ? JsonResponse::error('method_not_allowed', 'Metoda niedozwolona.', 405)
            : JsonResponse::error('not_found', 'Nie znaleziono zasobu.', 404);
    }
}
