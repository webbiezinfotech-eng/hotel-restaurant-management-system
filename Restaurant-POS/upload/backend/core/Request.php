<?php
/**
 * Request — merged JSON body + form fields + query string.
 */
class Request
{
    private array $body = [];
    public array $params = [];

    public function __construct()
    {
        $ct = $_SERVER['CONTENT_TYPE'] ?? '';
        if (str_contains($ct, 'application/json')) {
            $raw = file_get_contents('php://input');
            $decoded = json_decode($raw ?: '[]', true);
            $this->body = is_array($decoded) ? $decoded : [];
        } else {
            $this->body = $_POST;
        }
    }

    public function all(): array
    {
        return $this->body;
    }

    public function input(string $key, mixed $default = null): mixed
    {
        return array_key_exists($key, $this->body) ? $this->body[$key] : $default;
    }

    public function has(string $key): bool
    {
        return array_key_exists($key, $this->body);
    }

    public function query(string $key, mixed $default = null): mixed
    {
        $v = $_GET[$key] ?? $default;
        return is_string($v) ? trim($v) : $v;
    }

    public function int(string $key, int $default = 0): int
    {
        $v = $this->input($key, $this->query($key, $default));
        return is_numeric($v) ? (int) $v : $default;
    }

    public function num(string $key, float $default = 0): float
    {
        $v = $this->input($key, $default);
        return is_numeric($v) ? round((float) $v, 2) : $default;
    }

    public function str(string $key, string $default = ''): string
    {
        $v = $this->input($key, $default);
        return is_scalar($v) ? trim((string) $v) : $default;
    }

    public function file(string $key): ?array
    {
        return isset($_FILES[$key]) && $_FILES[$key]['error'] === UPLOAD_ERR_OK ? $_FILES[$key] : null;
    }

    /** Date range from ?from=YYYY-MM-DD&to=YYYY-MM-DD (defaults: this month). */
    public function range(?string $defaultFrom = null, ?string $defaultTo = null): array
    {
        $from = $this->query('from') ?: ($defaultFrom ?? date('Y-m-01'));
        $to   = $this->query('to') ?: ($defaultTo ?? date('Y-m-d'));
        if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $from)) $from = date('Y-m-01');
        if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $to)) $to = date('Y-m-d');
        if ($from > $to) [$from, $to] = [$to, $from];
        return [$from, $to];
    }

    public function page(): array
    {
        $page = max(1, (int) $this->query('page', 1));
        $per  = min(500, max(1, (int) $this->query('per_page', 25)));
        return [$page, $per, ($page - 1) * $per];
    }
}
