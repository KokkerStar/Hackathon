<?php

declare(strict_types=1);

namespace App\Support;

use App\Http\ApiException;
use DateTimeImmutable;

final class Validator
{
    /** @var array<string,string> */
    private array $errors = [];

    public function errors(): array
    {
        return $this->errors;
    }

    public function string(string $field, mixed $value, int $min, int $max): ?string
    {
        if (!is_string($value)) {
            return $this->fail($field, $min > 0 ? 'Pole jest wymagane' : 'Nieprawidłowa wartość');
        }
        $value = trim($value);
        $len = mb_strlen($value);
        if ($len === 0 && $min > 0) {
            return $this->fail($field, 'Pole jest wymagane');
        }
        if ($len < $min) {
            return $this->fail($field, "Minimum $min " . self::plural($min));
        }
        if ($len > $max) {
            return $this->fail($field, "Maksimum $max " . self::plural($max));
        }

        return $value;
    }

    public function int(string $field, mixed $value, int $min, int $max): ?int
    {
        if (is_string($value) && preg_match('/^-?\d+$/', trim($value))) {
            $value = (int) trim($value);
        }
        if (!is_int($value)) {
            return $this->fail($field, 'Nieprawidłowa wartość');
        }
        if ($value < $min || $value > $max) {
            return $this->fail($field, "Wartość musi być w zakresie {$min}–{$max}");
        }

        return $value;
    }

    public function decimal(string $field, mixed $value, float $min, float $max): ?float
    {
        if (is_string($value)) {
            $value = str_replace(',', '.', trim($value));
        }
        if (!is_numeric($value)) {
            return $this->fail($field, 'Nieprawidłowa wartość');
        }
        $value = (float) $value;
        if ($value < $min || $value > $max) {
            return $this->fail($field, "Wartość musi być w zakresie {$min}–{$max}");
        }

        return $value;
    }

    public function enum(string $field, mixed $value, array $allowed): mixed
    {
        if (!in_array($value, $allowed, true)) {
            return $this->fail($field, 'Nieprawidłowa wartość');
        }

        return $value;
    }

    public function date(string $field, mixed $value): ?string
    {
        if (is_string($value)) {
            $d = DateTimeImmutable::createFromFormat('!Y-m-d', $value);
            if ($d && $d->format('Y-m-d') === $value) {
                return $value;
            }
        }

        return $this->fail($field, 'Nieprawidłowa data');
    }

    /** Records a custom error for a field (first error per field wins). */
    public function add(string $field, string $message): void
    {
        $this->fail($field, $message);
    }

    public function assertValid(): void
    {
        if ($this->errors) {
            throw new ApiException(422, 'validation_failed', 'Dane są nieprawidłowe.', $this->errors);
        }
    }

    /** Polish plural of "znak" for N: 1 znak; 2-4, 22-24, ... znaki; otherwise znaków. */
    private static function plural(int $n): string
    {
        if ($n === 1) {
            return 'znak';
        }
        $last = $n % 10;
        $tens = $n % 100;

        return ($last >= 2 && $last <= 4 && ($tens < 12 || $tens > 14)) ? 'znaki' : 'znaków';
    }

    private function fail(string $field, string $message): null
    {
        $this->errors[$field] ??= $message;

        return null;
    }
}
