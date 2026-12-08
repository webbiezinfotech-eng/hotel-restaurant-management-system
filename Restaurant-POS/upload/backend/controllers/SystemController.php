<?php
/**
 * Activity log, backup / restore, health.
 */
class SystemController
{
    public function health(Request $req): void
    {
        DB::val('SELECT 1');
        Response::ok(['product' => AppMeta::PRODUCT_KEY, 'version' => AppMeta::VERSION, 'driver' => DB::$driver, 'time' => Helper::now()]);
    }

    public function activity(Request $req): void
    {
        $where = ['1=1'];
        $p = [];
        if ($uid = $req->query('user_id')) { $where[] = 'l.user_id = ?'; $p[] = (int) $uid; }
        if ($q = $req->query('q')) { $where[] = '(l.action LIKE ? OR l.entity LIKE ? OR l.details LIKE ?)'; array_push($p, "%$q%", "%$q%", "%$q%"); }
        if ($req->query('from') || $req->query('to')) {
            [$from, $to] = $req->range();
            $where[] = 'l.created_at >= ? AND l.created_at <= ?';
            array_push($p, "$from 00:00:00", "$to 23:59:59");
        }
        $w = implode(' AND ', $where);
        [$page, $per, $off] = $req->page();
        $total = (int) DB::val("SELECT COUNT(*) FROM activity_logs l WHERE $w", $p);
        $rows = DB::all("SELECT l.*, u.name AS user_name, u.role AS user_role FROM activity_logs l LEFT JOIN users u ON u.id = l.user_id WHERE $w ORDER BY l.id DESC LIMIT $per OFFSET $off", $p);
        Response::ok($rows, 'OK', ['total' => $total, 'page' => $page, 'per_page' => $per]);
    }

    private function backupTables(): array
    {
        return array_values(array_filter(DB::tables(), fn($t) => !in_array($t, ['login_attempts'], true)));
    }

    public function backupStats(Request $req): void
    {
        $out = [];
        foreach ($this->backupTables() as $t) $out[] = ['table' => $t, 'rows' => (int) DB::val("SELECT COUNT(*) FROM $t")];
        Response::ok($out);
    }

    public function export(Request $req): void
    {
        $data = ['product' => AppMeta::PRODUCT_KEY, 'version' => AppMeta::VERSION, 'exported_at' => Helper::now(), 'tables' => []];
        foreach ($this->backupTables() as $t) $data['tables'][$t] = DB::all("SELECT * FROM $t");
        Helper::log('backup_exported', 'Backup');
        $json = json_encode($data, JSON_UNESCAPED_UNICODE);
        // Compressed (≈10× smaller) so restoring stays under typical upload limits
        $gz = function_exists('gzencode') ? gzencode($json, 6) : false;
        $name = AppMeta::PRODUCT_KEY . '-backup-' . date('Ymd-His') . ($gz !== false ? '.json.gz' : '.json');
        header('Content-Type: ' . ($gz !== false ? 'application/gzip' : 'application/json; charset=utf-8'));
        header('Content-Disposition: attachment; filename="' . $name . '"');
        echo $gz !== false ? $gz : $json;
        exit;
    }

    public function import(Request $req): void
    {
        $err = $_FILES['file']['error'] ?? UPLOAD_ERR_NO_FILE;
        if (in_array($err, [UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE], true)) {
            Response::error('The backup file is larger than this server allows (upload_max_filesize = ' . ini_get('upload_max_filesize') . '). Increase the limit in PHP settings, or restore using phpMyAdmin.', 422);
        }
        $f = $req->file('file');
        if (!$f) Response::error('Choose a backup file (.json.gz or .json).', 422);
        $raw = (string) file_get_contents($f['tmp_name']);
        if (str_starts_with($raw, "\x1f\x8b")) {
            $raw = function_exists('gzdecode') ? (string) @gzdecode($raw) : '';
        }
        $json = json_decode($raw, true);
        if (!is_array($json) || ($json['product'] ?? '') !== AppMeta::PRODUCT_KEY || !is_array($json['tables'] ?? null)) {
            Response::error('This file is not a valid backup of this software.', 422);
        }
        $existing = $this->backupTables();
        $restored = DB::tx(function () use ($json, $existing) {
            $n = 0;
            foreach ($json['tables'] as $table => $rows) {
                if (!in_array($table, $existing, true) || !is_array($rows)) continue;
                DB::run("DELETE FROM $table");
                foreach ($rows as $row) {
                    if (is_array($row) && $row) DB::insert($table, $row);
                }
                $n++;
            }
            return $n;
        });
        Response::ok(['tables' => $restored], "Backup restored ($restored tables). Please log in again.");
    }
}
