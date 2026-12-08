<?php
/**
 * Table floor: live status, transfer, merge, QR tokens.
 */
class FloorController
{
    public function index(Request $req): void
    {
        $tables = DB::all('SELECT * FROM dining_tables WHERE is_active = 1 ORDER BY sort_order, id');
        $open = DB::all(
            'SELECT o.id, o.order_no, o.table_id, o.status, o.subtotal, o.guests, o.created_at, o.source, u.name AS waiter_name,
                    (SELECT COUNT(*) FROM order_items oi WHERE oi.order_id = o.id AND oi.status = \'active\') AS item_count,
                    (SELECT COUNT(*) FROM kots k WHERE k.order_id = o.id AND k.status = \'pending\') AS pending_kots
             FROM orders o LEFT JOIN users u ON u.id = o.waiter_id
             WHERE o.table_id IS NOT NULL AND o.status IN ' . DB::in(OrderService::OPEN),
            OrderService::OPEN
        );
        $byTable = [];
        foreach ($open as $o) $byTable[$o['table_id']] = $o;
        $now = Helper::now();
        $soon = date('Y-m-d H:i:s', time() + 3 * 3600);
        $res = DB::all("SELECT * FROM reservations WHERE status = 'booked' AND table_id IS NOT NULL AND reserved_for >= ? AND reserved_for <= ? ORDER BY reserved_for", [date('Y-m-d H:i:s', time() - 3600), $soon]);
        $resBy = [];
        foreach ($res as $r) $resBy[$r['table_id']] ??= $r;

        foreach ($tables as &$t) {
            $t['order'] = $byTable[$t['id']] ?? null;
            $t['reservation'] = $resBy[$t['id']] ?? null;
            if ($t['order']) $t['status'] = 'occupied';
            elseif ($t['status'] === 'occupied') $t['status'] = 'available';
            elseif ($t['reservation'] && $t['status'] === 'available') $t['status'] = 'reserved';
        }
        unset($t);
        $areas = array_values(array_unique(array_column($tables, 'area')));
        Response::ok(['tables' => $tables, 'areas' => $areas, 'now' => $now]);
    }

    public function setStatus(Request $req, string $id): void
    {
        $status = $req->str('status');
        if (!in_array($status, ['available', 'cleaning', 'blocked'], true)) Response::error('Invalid status.', 422);
        if (OrderService::openOrderForTable((int) $id)) Response::error('Table has a running order.', 422);
        DB::update('dining_tables', ['status' => $status, 'updated_at' => Helper::now()], 'id = ?', [(int) $id]);
        Response::ok(null, 'Table marked ' . $status . '.');
    }

    /** Move a running order to another (free) table. */
    public function transfer(Request $req): void
    {
        $orderId = $req->int('order_id');
        $to = $req->int('to_table_id');
        $o = OrderService::find($orderId);
        OrderService::assertOpen($o);
        if (!DB::val('SELECT COUNT(*) FROM dining_tables WHERE id = ? AND is_active = 1', [$to])) Response::notFound('Table');
        if (OrderService::openOrderForTable($to)) Response::error('Target table already has a running order — use Merge instead.', 422);
        DB::tx(function () use ($o, $to) {
            DB::update('orders', ['table_id' => $to, 'order_type' => 'dine_in', 'updated_at' => Helper::now()], 'id = ?', [$o['id']]);
            OrderService::refreshTable((int) $o['table_id']);
            OrderService::refreshTable($to);
        });
        $toName = DB::val('SELECT name FROM dining_tables WHERE id = ?', [$to]);
        Helper::log('order_transferred', 'Order', (int) $o['id'], "{$o['table_name']} → $toName");
        Response::ok(null, "Order moved to table $toName.");
    }

    /** Merge the running order of one table into another table's order. */
    public function merge(Request $req): void
    {
        $from = $req->int('from_table_id');
        $into = $req->int('into_table_id');
        if ($from === $into) Response::error('Choose two different tables.', 422);
        $a = OrderService::openOrderForTable($from);
        $b = OrderService::openOrderForTable($into);
        if (!$a) Response::error('The source table has no running order.', 422);
        if (!$b) Response::error('The target table has no running order. Use Transfer instead.', 422);
        DB::tx(function () use ($a, $b, $from, $into) {
            $offset = (int) DB::val('SELECT COALESCE(MAX(kot_no),0) FROM kots WHERE order_id = ?', [$b['id']]);
            DB::run('UPDATE kots SET order_id = ?, kot_no = kot_no + ? WHERE order_id = ?', [$b['id'], $offset, $a['id']]);
            DB::run('UPDATE order_items SET order_id = ? WHERE order_id = ?', [$b['id'], $a['id']]);
            DB::update('orders', [
                'guests' => (int) $a['guests'] + (int) $b['guests'],
                'note' => trim(($b['note'] ?? '') . ' (merged from ' . $a['order_no'] . ')'),
            ], 'id = ?', [$b['id']]);
            DB::update('orders', ['status' => 'cancelled', 'cancel_reason' => 'Merged into ' . $b['order_no'], 'subtotal' => 0, 'updated_at' => Helper::now()], 'id = ?', [$a['id']]);
            OrderService::recalc((int) $b['id']);
            OrderService::syncStatus((int) $b['id']);
            OrderService::refreshTable($from);
            OrderService::refreshTable($into);
        });
        Helper::log('tables_merged', 'Order', (int) $b['id'], "{$a['order_no']} merged into {$b['order_no']}");
        Response::ok(['order_id' => (int) $b['id']], 'Tables merged into one order.');
    }

    public function regenerateQr(Request $req, string $id): void
    {
        DB::update('dining_tables', ['qr_token' => bin2hex(random_bytes(8)), 'updated_at' => Helper::now()], 'id = ?', [(int) $id]);
        Response::ok(null, 'New QR code generated. Print and replace the old one.');
    }
}
