<?php
/**
 * Router — tiny pattern router.
 *   $r->get('/rooms/{id}', 'RoomController@show', 'rooms');
 * Third argument is the permission key:
 *   'public' → no login, null → any logged-in user, 'admin' → admin only,
 *   string → that permission, array → any of those permissions.
 */
class Router
{
    private array $routes = [];

    public function add(string $method, string $path, string $handler, string|array|null $perm = null): void
    {
        $regex = '#^' . preg_replace('#\{(\w+)\}#', '(?P<$1>[^/]+)', rtrim($path, '/') ?: '/') . '$#';
        $this->routes[] = [$method, $regex, $handler, $perm];
    }

    public function get(string $p, string $h, string|array|null $perm = null): void    { $this->add('GET', $p, $h, $perm); }
    public function post(string $p, string $h, string|array|null $perm = null): void   { $this->add('POST', $p, $h, $perm); }
    public function put(string $p, string $h, string|array|null $perm = null): void    { $this->add('PUT', $p, $h, $perm); }
    public function delete(string $p, string $h, string|array|null $perm = null): void { $this->add('DELETE', $p, $h, $perm); }

    /** Standard REST set for a Resource. */
    public function resource(string $base, string $resourceName, string|array|null $readPerm, string|array|null $writePerm = null): void
    {
        $writePerm = $writePerm ?? $readPerm;
        $h = "ResourceController@";
        $this->add('GET', $base, $h . "index:$resourceName", $readPerm);
        $this->add('POST', $base, $h . "store:$resourceName", $writePerm);
        $this->add('GET', "$base/{id}", $h . "show:$resourceName", $readPerm);
        $this->add('PUT', "$base/{id}", $h . "update:$resourceName", $writePerm);
        $this->add('DELETE', "$base/{id}", $h . "destroy:$resourceName", $writePerm);
        $this->add('POST', "$base/{id}/delete", $h . "destroy:$resourceName", $writePerm);
    }

    public function dispatch(string $method, string $uri, Request $req): void
    {
        $uri = rtrim($uri, '/') ?: '/';
        $pathMatched = false;
        foreach ($this->routes as [$m, $regex, $handler, $perm]) {
            if (!preg_match($regex, $uri, $match)) continue;
            $pathMatched = true;
            if ($m !== $method) continue;

            $params = array_filter($match, 'is_string', ARRAY_FILTER_USE_KEY);
            $req->params = $params;

            if ($perm !== 'public') {
                if ($perm === null) Auth::user();
                elseif (is_array($perm)) Auth::requireAny($perm);
                else Auth::require($perm);
            }

            [$class, $action] = explode('@', $handler);
            $extra = null;
            if (str_contains($action, ':')) [$action, $extra] = explode(':', $action, 2);
            $ctrl = new $class();
            $args = array_values($params);
            if ($extra !== null) array_unshift($args, $extra);
            $ctrl->$action($req, ...$args);
            Response::ok(null);
        }
        if ($pathMatched) Response::error("Method $method not allowed.", 405);
        Response::error("Endpoint not found: $method $uri", 404);
    }
}
