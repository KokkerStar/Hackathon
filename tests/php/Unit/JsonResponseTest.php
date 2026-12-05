<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Http\JsonResponse;
use PHPUnit\Framework\Attributes\RunInSeparateProcess;
use PHPUnit\Framework\TestCase;

final class JsonResponseTest extends TestCase
{
    #[RunInSeparateProcess]
    public function testNoContentSendsEmptyBody(): void
    {
        ob_start();
        JsonResponse::ok(null, 204)->send();
        $this->assertSame('', ob_get_clean());
    }

    #[RunInSeparateProcess]
    public function testUnencodableBodyThrows(): void
    {
        $this->expectException(\JsonException::class);
        ob_start();
        try {
            JsonResponse::ok(["bad" => "\xB1\x31"])->send();
        } finally {
            ob_end_clean();
        }
    }

    #[RunInSeparateProcess]
    public function testOkSendsJsonBody(): void
    {
        ob_start();
        JsonResponse::ok(['a' => 1])->send();
        $this->assertSame('{"a":1}', ob_get_clean());
    }
}
