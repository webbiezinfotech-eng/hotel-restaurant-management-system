<?php
/**
 * ResourceController — generic list/create/update/delete for simple tables.
 * Resources are declared in app/resources.php (see docs/DEVELOPER.md).
 */
class ResourceController
{
    private static ?array $defs = null;

    public static function def(string $name): array
    {
        if (self::$defs === null) self::$defs = require dirname(__DIR__) . '/app/resources.php';
        if (!isset(self::$defs[$name])) Response::error("Unknown resource $name", 500);
        return self::$defs[$name] + [
            'alias' => null, 'search' => [], 'filters' => [], 'date_filter' => null,
            'order' => 'id DESC', 'paginate' => true, 'timestamps' => true,
            'unique' => [], 'label' => ucfirst($name), 'soft_delete' => false,
        ];
    }

    private function baseSelect(array $d): string
    {
        return $d['select'] ?? "SELECT * FROM {$d['table']}" . ($d['alias'] ? " {$d['alias']}" : '');
    }

    private function col(array $d, string $c): string
    {
        return $d['alias'] && !str_contains($c, '.') ? "{$d['alias']}.$c" : $c;
    }

    public function index(Request $req, string $name): void
    {
        $d = self::def($name);
        $where = [];
        $params = [];

        if ($d['soft_delete'] && $req->query('include_inactive') !== '1' && $req->query('active') !== 'all') {
            $where[] = $this->col($d, 'is_active') . ' = 1';
        }
        $q = $req->query('q', '');
        if ($q !== '' && $d['search']) {
            $where[] = '(' . implode(' OR ', array_map(fn($c) => "$c LIKE ?", $d['search'])) . ')';
            foreach ($d['search'] as $_) $params[] = "%$q%";
        }
        foreach ($d['filters'] as $key => $col) {
            $v = $req->query($key);
            if ($v !== null && $v !== '') { $where[] = "$col = ?"; $params[] = $v; }
        }
        if ($d['date_filter'] && ($req->query('from') || $req->query('to'))) {
            [$from, $to] = $req->range();
            $where[] = "{$d['date_filter']} >= ? AND {$d['date_filter']} <= ?";
            $params[] = $from;
            $params[] = strlen($d['date_filter_type'] ?? '') ? $to : $to . ' 23:59:59';
        }
        if (isset($d['where'])) $where[] = $d['where'];

        $sql = $this->baseSelect($d) . ($where ? ' WHERE ' . implode(' AND ', $where) : '');
        $meta = null;

        if ($d['paginate'] && $req->query('all') !== '1') {
            [$page, $per, $offset] = $req->page();
            $total = (int) DB::val("SELECT COUNT(*) FROM ($sql) t", $params);
            $meta = ['total' => $total, 'page' => $page, 'per_page' => $per];
            if (isset($d['summary'])) {
                $meta['summary'] = DB::row("SELECT {$d['summary']} FROM ($sql) t", $params);
            }
            $sql .= " ORDER BY {$d['order']} LIMIT $per OFFSET $offset";
        } else {
            $sql .= " ORDER BY {$d['order']}";
        }
        $rows = DB::all($sql, $params);
        if (isset($d['map'])) $rows = array_map($d['map'], $rows);
        Response::ok($rows, 'OK', $meta);
    }

    public function show(Request $req, string $name, string $id): void
    {
        $d = self::def($name);
        $row = DB::row($this->baseSelect($d) . ' WHERE ' . $this->col($d, 'id') . ' = ?', [(int) $id]);
        if (!$row) Response::notFound($d['label']);
        if (isset($d['map'])) $row = ($d['map'])($row);
        if (isset($d['with'])) $row = ($d['with'])($row);
        Response::ok($row);
    }

    public function store(Request $req, string $name): void
    {
        $d = self::def($name);
        $data = Validator::clean($req->all(), $d['fields']);
        $this->checkUnique($d, $data);
        if (isset($d['before_save'])) $data = ($d['before_save'])($data, null, $req);
        if ($d['timestamps']) {
            $data['created_at'] = Helper::now();
            $data['updated_at'] = Helper::now();
        }
        foreach ($d['defaults'] ?? [] as $k => $fn) {
            if (!array_key_exists($k, $data) || $data[$k] === null) $data[$k] = is_callable($fn) ? $fn() : $fn;
        }
        $id = DB::tx(function () use ($d, $data, $req) {
            $id = DB::insert($d['table'], $data);
            if (isset($d['after_save'])) ($d['after_save'])($id, $data, true, $req);
            return $id;
        });
        Helper::log('created', $d['label'], $id, (string) ($data['name'] ?? $data['title'] ?? ''));
        $row = DB::row($this->baseSelect($d) . ' WHERE ' . $this->col($d, 'id') . ' = ?', [$id]);
        if (isset($d['map'])) $row = ($d['map'])($row);
        Response::created($row, "{$d['label']} saved.");
    }

    public function update(Request $req, string $name, string $id): void
    {
        $d = self::def($name);
        $id = (int) $id;
        $existing = DB::row("SELECT * FROM {$d['table']} WHERE id = ?", [$id]);
        if (!$existing) Response::notFound($d['label']);
        $data = Validator::clean($req->all(), $d['fields'], true);
        $this->checkUnique($d, $data, $id);
        if (isset($d['before_save'])) $data = ($d['before_save'])($data, $existing, $req);
        // a NOT NULL column sent empty falls back to its default instead of failing
        foreach ($d['defaults'] ?? [] as $k => $fn) {
            if (array_key_exists($k, $data) && $data[$k] === null && !is_callable($fn)) $data[$k] = $fn;
        }
        if ($d['timestamps']) $data['updated_at'] = Helper::now();
        DB::tx(function () use ($d, $data, $id, $req) {
            DB::update($d['table'], $data, 'id = ?', [$id]);
            if (isset($d['after_save'])) ($d['after_save'])($id, $data, false, $req);
        });
        Helper::log('updated', $d['label'], $id);
        $row = DB::row($this->baseSelect($d) . ' WHERE ' . $this->col($d, 'id') . ' = ?', [$id]);
        if (isset($d['map'])) $row = ($d['map'])($row);
        Response::ok($row, "{$d['label']} updated.");
    }

    public function destroy(Request $req, string $name, string $id): void
    {
        $d = self::def($name);
        $id = (int) $id;
        $existing = DB::row("SELECT * FROM {$d['table']} WHERE id = ?", [$id]);
        if (!$existing) Response::notFound($d['label']);
        if (isset($d['before_delete'])) ($d['before_delete'])($existing);
        if ($d['soft_delete']) {
            DB::update($d['table'], ['is_active' => 0], 'id = ?', [$id]);
        } else {
            DB::delete($d['table'], 'id = ?', [$id]);
        }
        Helper::log('deleted', $d['label'], $id, (string) ($existing['name'] ?? $existing['title'] ?? ''));
        Response::ok(null, "{$d['label']} deleted.");
    }

    private function checkUnique(array $d, array $data, ?int $exceptId = null): void
    {
        foreach ($d['unique'] as $col) {
            if (!isset($data[$col]) || $data[$col] === '' || $data[$col] === null) continue;
            $sql = "SELECT COUNT(*) FROM {$d['table']} WHERE $col = ?" . ($exceptId ? ' AND id <> ?' : '');
            $p = [$data[$col]];
            if ($exceptId) $p[] = $exceptId;
            if ((int) DB::val($sql, $p) > 0) {
                Response::error(ucwords(str_replace('_', ' ', $col)) . ' "' . $data[$col] . '" already exists.', 422);
            }
        }
    }
}
