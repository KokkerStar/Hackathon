<?php

declare(strict_types=1);

namespace App\Http;

final class JsonResponse
{
    private function __construct(private readonly int $status, private readonly array $body)
    {
    }

    public static function ok(mixed $data, int $status = 200): self
    {
        return new self($status, ['data' => $data]);
    }

    public static function error(string $code, string $message, int $status, array $fields = []): self
    {
        return new self($status, ['error' => [
            'code' => $code,
            'message' => $message,
            'fields' => (object) $fields,
        ]]);
    }

    public function status(): int
    {
        return $this->status;
    }

    public function body(): array
    {
        return $this->body;
    }

    public function send(): void
    {
        http_response_code($this->status);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode($this->body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRESERVE_ZERO_FRACTION);
    }
}
