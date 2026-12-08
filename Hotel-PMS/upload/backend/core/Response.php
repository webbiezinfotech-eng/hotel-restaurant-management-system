<?php
/**
 * Response — every API reply is JSON: { success, message, data, meta? }
 */
class Response
{
    public static function json(array $body, int $code = 200): never
    {
        http_response_code($code);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRESERVE_ZERO_FRACTION);
        exit;
    }

    public static function ok(mixed $data = null, string $message = 'OK', ?array $meta = null): never
    {
        $body = ['success' => true, 'message' => $message, 'data' => $data];
        if ($meta !== null) $body['meta'] = $meta;
        self::json($body);
    }

    public static function created(mixed $data = null, string $message = 'Created'): never
    {
        self::json(['success' => true, 'message' => $message, 'data' => $data], 201);
    }

    public static function error(string $message, int $code = 400, ?array $errors = null): never
    {
        $body = ['success' => false, 'message' => $message];
        if ($errors) $body['errors'] = $errors;
        self::json($body, $code);
    }

    public static function notFound(string $what = 'Record'): never
    {
        self::error("$what not found.", 404);
    }

    public static function forbidden(string $message = 'You do not have permission for this action.'): never
    {
        self::error($message, 403);
    }

    public static function unauthorized(string $message = 'Please log in again.'): never
    {
        self::error($message, 401);
    }
}
