<?php

declare(strict_types=1);

namespace App\Http;

final class Request
{
    private readonly string $path;
    private readonly array $query;

    /**
     * @param array<string,string> $headers keys case-insensitive
     */
    public function __construct(
        private readonly string $method,
        string $uri,
        private readonly array $headers = [],
        private readonly string $rawBody = ''
    ) {
        $this->path = rtrim((string) parse_url($uri, PHP_URL_PATH), '/') ?: '/';
        parse_str((string) parse_url($uri, PHP_URL_QUERY), $query);
        $this->query = $query;
    }

    public static function fromGlobals(): self
    {
        $headers = function_exists('getallheaders') ? (getallheaders() ?: []) : [];
        if (!$headers) {
            foreach ($_SERVER as $k => $v) {
                if (str_starts_with($k, 'HTTP_')) {
                    $headers[str_replace('_', '-', substr($k, 5))] = $v;
                }
            }
        }

        return new self(
            strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET'),
            $_SERVER['REQUEST_URI'] ?? '/',
            $headers,
            (string) file_get_contents('php://input')
        );
    }

    public function method(): string
    {
        return strtoupper($this->method);
    }

    public function path(): string
    {
        return $this->path;
    }

    public function query(string $k): ?string
    {
        $v = $this->query[$k] ?? null;

        return is_string($v) ? $v : null;
    }

    public function allQuery(): array
    {
        return $this->query;
    }

    /** Writes with a body must be JSON: blocks cross-site form posts (text/plain, urlencoded) from reaching the API. */
    public function assertJsonContentType(): void
    {
        if (!in_array($this->method(), ['POST', 'PUT', 'PATCH', 'DELETE'], true) || $this->rawBody === '') {
            return;
        }
        $type = strtolower(trim(explode(';', (string) $this->header('Content-Type'))[0]));
        if ($type !== 'application/json') {
            throw new ApiException(415, 'unsupported_media_type', 'Treść żądania musi mieć typ application/json.');
        }
    }

    public function json(): array
    {
        $data = json_decode($this->rawBody, true);
        if (!is_array($data)) {
            throw new ApiException(400, 'invalid_json', 'Nieprawidłowe dane JSON.');
        }

        return $data;
    }

    public function header(string $k): ?string
    {
        foreach ($this->headers as $name => $value) {
            if (strcasecmp((string) $name, $k) === 0) {
                return (string) $value;
            }
        }

        return null;
    }
}
