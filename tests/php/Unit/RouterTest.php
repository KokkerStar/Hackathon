<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Http\JsonResponse;
use App\Http\Request;
use App\Http\Router;
use PHPUnit\Framework\TestCase;

final class RouterTest extends TestCase
{
    private function router(): Router
    {
        $router = new Router();
        $router->add('GET', '/api/listings/{id}', fn (Request $r, array $p) => JsonResponse::ok(['id' => (int) $p['id']]));

        return $router;
    }

    private function request(string $method, string $uri): Request
    {
        return new Request($method, $uri);
    }

    public function testMatchesNumericParameter(): void
    {
        $res = $this->router()->dispatch($this->request('GET', '/api/listings/12?x=1'));
        $this->assertSame(200, $res->status());
        $this->assertSame(12, $res->body()['data']['id']);
    }

    public function testNonNumericParameterIs404(): void
    {
        $res = $this->router()->dispatch($this->request('GET', '/api/listings/abc'));
        $this->assertSame(404, $res->status());
        $this->assertSame('not_found', $res->body()['error']['code']);
    }

    public function testWrongMethodIs405(): void
    {
        $res = $this->router()->dispatch($this->request('POST', '/api/listings/12'));
        $this->assertSame(405, $res->status());
        $this->assertSame('method_not_allowed', $res->body()['error']['code']);
    }
}
