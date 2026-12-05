<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Votes\VoteService;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class VoteTransitionTest extends TestCase
{
    public static function table(): array
    {
        return [
            '0 -> 1' => [0, 1, 1, 1, 0],
            '0 -> -1' => [0, -1, -1, 0, 1],
            '1 -> 1 toggles off' => [1, 1, 0, -1, 0],
            '-1 -> -1 toggles off' => [-1, -1, 0, 0, -1],
            '1 -> -1' => [1, -1, -1, -1, 1],
            '-1 -> 1' => [-1, 1, 1, 1, -1],
            '1 -> 0' => [1, 0, 0, -1, 0],
            '-1 -> 0' => [-1, 0, 0, 0, -1],
            '0 -> 0' => [0, 0, 0, 0, 0],
        ];
    }

    #[DataProvider('table')]
    public function testTransition(int $current, int $requested, int $new, int $up, int $down): void
    {
        $this->assertSame(['new' => $new, 'upDelta' => $up, 'downDelta' => $down], VoteService::transition($current, $requested));
    }
}
