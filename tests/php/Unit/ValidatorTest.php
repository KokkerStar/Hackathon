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

    public static function lengthMessages(): array
    {
        return [
            [2, 'Minimum 2 znaki'], [5, 'Minimum 5 znaków'], [12, 'Minimum 12 znaków'],
            [20, 'Minimum 20 znaków'], [22, 'Minimum 22 znaki'], [24, 'Minimum 24 znaki'], [25, 'Minimum 25 znaków'],
        ];
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('lengthMessages')]
    public function testPolishPluralInMinimumMessage(int $min, string $expected): void
    {
        $v = new Validator();
        $v->string('f', str_repeat('a', $min - 1), $min, 100);
        $this->assertSame(['f' => $expected], $v->errors());
    }

    public function testPolishPluralInMaximumMessage(): void
    {
        $v = new Validator();
        $v->string('f', 'abcd', 0, 1);
        $v->string('g', 'abcdefghij', 0, 3);
        $v->string('h', str_repeat('a', 30), 0, 22);
        $v->string('i', str_repeat('a', 300), 0, 100);
        $this->assertSame(['f' => 'Maksimum 1 znak', 'g' => 'Maksimum 3 znaki', 'h' => 'Maksimum 22 znaki', 'i' => 'Maksimum 100 znaków'], $v->errors());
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
