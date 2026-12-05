<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Http\ApiException;
use App\Support\Validator;
use PHPUnit\Framework\TestCase;

final class ValidatorTest extends TestCase
{
    public function testStringTrimsAndChecksMinLength(): void
    {
        $v = new Validator();
        $v->string('title', '  ab ', 3, 100);
        $this->assertSame(['title' => 'Minimum 3 znaki'], $v->errors());
    }

    public function testStringReturnsTrimmedValue(): void
    {
        $v = new Validator();
        $this->assertSame('abc', $v->string('title', '  abc ', 3, 100));
        $this->assertSame([], $v->errors());
    }

    public function testEnumRejectsUnknown(): void
    {
        $v = new Validator();
        $v->enum('sort', 'x', ['a', 'b']);
        $this->assertArrayHasKey('sort', $v->errors());
    }

    public function testDateRejectsImpossibleDate(): void
    {
        $v = new Validator();
        $v->date('from', '2026-02-30');
        $this->assertArrayHasKey('from', $v->errors());
        $v2 = new Validator();
        $this->assertSame('2026-02-28', $v2->date('from', '2026-02-28'));
    }

    public function testIntAndDecimal(): void
    {
        $v = new Validator();
        $this->assertSame(5, $v->int('n', '5', 1, 10));
        $v->int('m', '50', 1, 10);
        $v->decimal('p', 'abc', 0, 100);
        $this->assertSame(['m', 'p'], array_keys($v->errors()));
    }

    public function testAssertValidThrows422(): void
    {
        $v = new Validator();
        $v->string('title', '', 3, 10);
        try {
            $v->assertValid();
            $this->fail('expected exception');
        } catch (ApiException $e) {
            $this->assertSame(422, $e->status());
            $this->assertSame('validation_failed', $e->errorCode());
            $this->assertArrayHasKey('title', $e->fields());
        }
    }
}
