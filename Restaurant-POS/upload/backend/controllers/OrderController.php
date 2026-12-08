<?php
class OrderController
{
    public function index(Request $req): void
    {
        $where = ['1=1'];
        $p = [];
        $status = $req->query('status', 'open');
        if ($status === 'open') { $where[] = 'o.status IN ' . DB::in(OrderService::OPEN); array_push($p, ...OrderService::OPEN); }
        elseif ($status && $status !== 'all') { $where[] = 'o.status = ?'; $p[] = $status; }
        if ($t = $req->query('type')) { $where[] = 'o.order_type = ?'; $p[] = $t; }
        if ($src = $req->query('source')) { $where[] = 'o.source = ?'; $p[] = $src; }
        if ($q = $req->query('q')) { $where[] = '(o.order_no LIKE ? OR o.customer_name LIKE ? OR o.customer_phone LIKE ? OR t.name LIKE ?)'; array_push($p, "%$q%", "%$q%", "%$q%", "%$q%"); }
        if ($req->query('from') || $req->query('to')) {
            [$from, $to] = $req->range();
            $where[] = 'o.created_at >= ? AND o.created_at <= ?';
            array_push($p, "$from 00:00:00", "$to 23:59:59");
        }
        $w = implode(' AND ', $where);
        [$page, $per, $off] = $req->page();
        $total = (int) DB::val("SELECT COUNT(*) FROM orders o LEFT JOIN dining_tables t ON t.id = o.table_id WHERE $w", $p);
        $rows = DB::all(
            "SELECT o.*, t.name AS table_name, u.name AS waiter_name, b.bill_no, b.grand_total, b.payment_status,
                    (SELECT COUNT(*) FROM order_items oi WHERE oi.order_id = o.id AND oi.status = 'active') AS item_count
             FROM orders o LEFT JOIN dining_tables t ON t.id = o.table_id LEFT JOIN users u ON u.id = o.waiter_id
             LEFT JOIN bills b ON b.order_id = o.id AND b.status = 'active'
             WHERE $w ORDER BY o.id DESC LIMIT $per OFFSET $off",
            $p
        );
        $counts = [];
        foreach (DB::all('SELECT status, COUNT(*) AS c FROM orders WHERE created_at >= ? GROUP BY status', [Helper::today() . ' 00:00:00']) as $r) $counts[$r['status']] = (int) $r['c'];
        $counts['open'] = (int) DB::val('SELECT COUNT(*) FROM orders WHERE status IN ' . DB::in(OrderService::OPEN), OrderService::OPEN);
        Response::ok($rows, 'OK', ['total' => $total, 'page' => $page, 'per_page' => $per, 'counts' => $counts]);
    }

    /** Live board of open orders with their items. */
    public function board(Request $req): void
    {
        $orders = DB::all(
            'SELECT o.*, t.name AS table_name, u.name AS waiter_name FROM orders o
             LEFT JOIN dining_tables t ON t.id = o.table_id LEFT JOIN users u ON u.id = o.waiter_id
             WHERE o.status IN ' . DB::in(OrderService::OPEN) . ' ORDER BY o.id',
            OrderService::OPEN
        );
        if ($orders) {
            $ids = array_column($orders, 'id');
            $items = DB::all("SELECT order_id, name, variant_name, qty, status FROM order_items WHERE status = 'active' AND order_id IN " . DB::in($ids) . ' ORDER BY id', $ids);
            $pk = DB::all("SELECT order_id, COUNT(*) AS c FROM kots WHERE status = 'pending' AND order_id IN " . DB::in($ids) . ' GROUP BY order_id', $ids);
            $I = $P = [];
            foreach ($items as $it) $I[$it['order_id']][] = $it;
            foreach ($pk as $x) $P[$x['order_id']] = (int) $x['c'];
            foreach ($orders as &$o) { $o['items'] = $I[$o['id']] ?? []; $o['pending_kots'] = $P[$o['id']] ?? 0; }
            unset($o);
        }
        Response::ok($orders);
    }

    public function show(Request $req, string $id): void
    {
        Response::ok(OrderService::full((int) $id));
    }

    public function store(Request $req): void
    {
        $type = $req->str('order_type') ?: 'dine_in';
        if (!in_array($type, ['dine_in', 'takeaway', 'delivery'], true)) Response::error('Invalid order type.', 422);
        $tableId = Helper::intOrNull($req->input('table_id'));
        if ($type === 'dine_in' && !$tableId) Response::error('Select a table for a dine-in order.', 422);
        if ($type !== 'dine_in') $tableId = null;
        if ($tableId && !DB::val('SELECT COUNT(*) FROM dining_tables WHERE id = ? AND is_active = 1', [$tableId])) Response::notFound('Table');
        if ($type === 'delivery' && $req->str('delivery_address') === '') Response::error('Delivery address is required.', 422);

        $priced = OrderService::priceLines((array) $req->input('items', []));
        if (!$priced) Response::error('Add at least one item.', 422);
        $kotStatus = $req->input('send_kot', true) ? 'new' : 'new';

        $result = DB::tx(function () use ($req, $type, $tableId, $priced, $kotStatus) {
            $existing = $tableId ? OrderService::openOrderForTable($tableId) : null;
            if ($existing) {
                $kot = OrderService::addKot((int) $existing['id'], $priced, $kotStatus, $req->str('kot_note') ?: null);
                return [(int) $existing['id'], $kot, false];
            }
            $name = $req->str('customer_name');
            $phone = CustomerService::normalizePhone($req->str('customer_phone'));
            $id = DB::insert('orders', [
                'order_no' => Helper::nextNumber('order', Helper::setting('order_prefix', 'ORD')),
                'order_type' => $type, 'source' => 'pos', 'table_id' => $tableId,
                'customer_id' => $phone ? CustomerService::findOrCreate($name, $phone) : null,
                'customer_name' => $name ?: null, 'customer_phone' => $phone,
                'delivery_address' => $req->str('delivery_address') ?: null,
                'guests' => max(1, $req->int('guests', 1)), 'status' => 'new',
                'waiter_id' => Helper::intOrNull($req->input('waiter_id')) ?? Auth::id(),
                'note' => $req->str('note') ?: null, 'created_by' => Auth::id(),
                'created_at' => Helper::now(), 'updated_at' => Helper::now(),
            ]);
            $kot = OrderService::addKot($id, $priced, $kotStatus, $req->str('kot_note') ?: null);
            OrderService::refreshTable($tableId);
            return [$id, $kot, true];
        });
        [$orderId, $kotId, $isNew] = $result;
        Helper::log($isNew ? 'order_created' : 'kot_added', 'Order', $orderId, count($priced) . ' items');
        $order = OrderService::full($orderId);
        $order['last_kot_id'] = $kotId;
        Response::created($order, $isNew ? 'Order placed & KOT sent to kitchen.' : 'Items added to the running order.');
    }

    public function update(Request $req, string $id): void
    {
        $o = OrderService::find((int) $id);
        OrderService::assertOpen($o);
        $d = [];
        if ($req->has('customer_name')) $d['customer_name'] = $req->str('customer_name') ?: null;
        if ($req->has('customer_phone')) {
            $phone = CustomerService::normalizePhone($req->str('customer_phone'));
            $d['customer_phone'] = $phone;
            $d['customer_id'] = $phone ? CustomerService::findOrCreate($req->str('customer_name', (string) $o['customer_name']), $phone) : null;
        }
        if ($req->has('guests')) $d['guests'] = max(1, $req->int('guests'));
        if ($req->has('waiter_id')) $d['waiter_id'] = Helper::intOrNull($req->input('waiter_id'));
        if ($req->has('note')) $d['note'] = $req->str('note') ?: null;
        if ($req->has('delivery_address')) $d['delivery_address'] = $req->str('delivery_address') ?: null;
        $d['updated_at'] = Helper::now();
        DB::update('orders', $d, 'id = ?', [$o['id']]);
        Response::ok(OrderService::full((int) $o['id']), 'Order updated.');
    }

    public function addItems(Request $req, string $id): void
    {
        $o = OrderService::find((int) $id);
        OrderService::assertOpen($o);
        $priced = OrderService::priceLines((array) $req->input('items', []));
        $kot = DB::tx(fn() => OrderService::addKot((int) $o['id'], $priced, 'new', $req->str('kot_note') ?: null));
        Helper::log('kot_added', 'Order', (int) $o['id'], count($priced) . ' items');
        $order = OrderService::full((int) $o['id']);
        $order['last_kot_id'] = $kot;
        Response::ok($order, 'New KOT sent to kitchen.');
    }

    public function updateItem(Request $req, string $id, string $itemId): void
    {
        $o = OrderService::find((int) $id);
        OrderService::assertOpen($o);
        $it = DB::row('SELECT oi.*, k.status AS kot_status FROM order_items oi LEFT JOIN kots k ON k.id = oi.kot_id WHERE oi.id = ? AND oi.order_id = ?', [(int) $itemId, $o['id']]);
        if (!$it || $it['status'] !== 'active') Response::notFound('Item');
        $qty = round((float) $req->input('qty', 0), 2);
        if ($qty <= 0) Response::error('Quantity must be more than zero. Use cancel to remove the item.', 422);
        if ($qty > (float) $it['qty'] && !in_array($it['kot_status'], ['pending', 'new'], true)) {
            Response::error('Kitchen has started this item. Add a new item instead of increasing quantity.', 422);
        }
        DB::update('order_items', ['qty' => $qty, 'line_total' => round($qty * (float) $it['unit_price'], 2)], 'id = ?', [$it['id']]);
        OrderService::recalc((int) $o['id']);
        if ($qty < (float) $it['qty']) Helper::log('item_qty_reduced', 'Order', (int) $o['id'], "{$it['name']} {$it['qty']} → $qty");
        Response::ok(OrderService::full((int) $o['id']), 'Quantity updated.');
    }

    public function cancelItem(Request $req, string $id, string $itemId): void
    {
        $o = OrderService::find((int) $id);
        OrderService::assertOpen($o);
        $it = DB::row('SELECT * FROM order_items WHERE id = ? AND order_id = ?', [(int) $itemId, $o['id']]);
        if (!$it || $it['status'] !== 'active') Response::notFound('Item');
        $reason = $req->str('reason') ?: 'Removed';
        DB::tx(function () use ($it, $o, $reason) {
            DB::update('order_items', ['status' => 'cancelled', 'cancel_reason' => mb_substr($reason, 0, 200)], 'id = ?', [$it['id']]);
            // Cancel the KOT if nothing active is left on it
            if ($it['kot_id'] && !DB::val("SELECT COUNT(*) FROM order_items WHERE kot_id = ? AND status = 'active'", [$it['kot_id']])) {
                DB::update('kots', ['status' => 'cancelled'], 'id = ?', [$it['kot_id']]);
            }
            OrderService::recalc((int) $o['id']);
            OrderService::syncStatus((int) $o['id']);
        });
        Helper::log('item_cancelled', 'Order', (int) $o['id'], "{$it['name']} × {$it['qty']} — $reason");
        Response::ok(OrderService::full((int) $o['id']), 'Item cancelled.');
    }

    public function cancel(Request $req, string $id): void
    {
        $o = OrderService::find((int) $id);
        OrderService::assertOpen($o);
        $reason = $req->str('reason');
        if ($reason === '') Response::error('Please give a reason for cancelling.', 422);
        DB::tx(function () use ($o, $reason) {
            DB::update('orders', ['status' => 'cancelled', 'cancel_reason' => mb_substr($reason, 0, 200), 'updated_at' => Helper::now()], 'id = ?', [$o['id']]);
            DB::run("UPDATE kots SET status = 'cancelled' WHERE order_id = ? AND status <> 'served'", [$o['id']]);
            OrderService::refreshTable($o['table_id'] ? (int) $o['table_id'] : null);
        });
        Helper::log('order_cancelled', 'Order', (int) $o['id'], "{$o['order_no']} — $reason");
        Response::ok(null, 'Order cancelled.');
    }

    /** Move all active KOTs to a status (e.g. mark whole order served). */
    public function setStatus(Request $req, string $id): void
    {
        $o = OrderService::find((int) $id);
        OrderService::assertOpen($o);
        $status = $req->str('status');
        if (!in_array($status, ['preparing', 'ready', 'served'], true)) Response::error('Invalid status.', 422);
        $col = ['preparing' => 'started_at', 'ready' => 'ready_at', 'served' => 'served_at'][$status];
        $rank = ['pending' => 0, 'new' => 1, 'preparing' => 2, 'ready' => 3, 'served' => 4];
        foreach (DB::all("SELECT id, status FROM kots WHERE order_id = ? AND status NOT IN ('cancelled','pending')", [$o['id']]) as $k) {
            if ($rank[$k['status']] < $rank[$status]) DB::update('kots', ['status' => $status, $col => Helper::now()], 'id = ?', [$k['id']]);
        }
        OrderService::syncStatus((int) $o['id']);
        Response::ok(OrderService::full((int) $o['id']), 'Order marked ' . $status . '.');
    }

    /** Approve (or reject) QR-ordered tickets waiting for staff confirmation. */
    public function accept(Request $req, string $id): void
    {
        $o = OrderService::find((int) $id);
        OrderService::assertOpen($o);
        $reject = $req->str('action') === 'reject';
        DB::tx(function () use ($o, $reject) {
            foreach (DB::all("SELECT id FROM kots WHERE order_id = ? AND status = 'pending'", [$o['id']]) as $k) {
                if ($reject) {
                    DB::update('kots', ['status' => 'cancelled'], 'id = ?', [$k['id']]);
                    DB::run("UPDATE order_items SET status = 'cancelled', cancel_reason = 'Rejected by staff' WHERE kot_id = ?", [$k['id']]);
                } else {
                    DB::update('kots', ['status' => 'new', 'created_at' => Helper::now()], 'id = ?', [$k['id']]);
                }
            }
            OrderService::recalc((int) $o['id']);
            if ($reject && !DB::val("SELECT COUNT(*) FROM order_items WHERE order_id = ? AND status = 'active'", [$o['id']])) {
                DB::update('orders', ['status' => 'cancelled', 'cancel_reason' => 'QR order rejected'], 'id = ?', [$o['id']]);
                OrderService::refreshTable($o['table_id'] ? (int) $o['table_id'] : null);
            } else {
                if ($o['status'] === 'pending' && !$reject) DB::update('orders', ['status' => 'new', 'waiter_id' => $o['waiter_id'] ?: Auth::id()], 'id = ?', [$o['id']]);
                OrderService::syncStatus((int) $o['id']);
            }
        });
        Helper::log($reject ? 'qr_order_rejected' : 'qr_order_accepted', 'Order', (int) $o['id']);
        Response::ok(OrderService::full((int) $o['id']), $reject ? 'QR order rejected.' : 'QR order accepted — KOT sent to kitchen.');
    }

    /** Split selected items into a new order (separate bill, same table). */
    public function split(Request $req, string $id): void
    {
        $o = OrderService::find((int) $id);
        OrderService::assertOpen($o);
        $ids = array_values(array_filter(array_map('intval', (array) $req->input('item_ids', []))));
        if (!$ids) Response::error('Select the items to move to the new bill.', 422);
        $active = array_map('intval', array_column(DB::all("SELECT id FROM order_items WHERE order_id = ? AND status = 'active'", [$o['id']]), 'id'));
        if (array_diff($ids, $active)) Response::error('Some selected items are not part of this order.', 422);
        if (count($ids) >= count($active)) Response::error('Leave at least one item on the original bill.', 422);
        $newId = DB::tx(function () use ($o, $ids) {
            $newId = DB::insert('orders', [
                'order_no' => Helper::nextNumber('order', Helper::setting('order_prefix', 'ORD')),
                'order_type' => $o['order_type'], 'source' => 'pos', 'table_id' => $o['table_id'],
                'customer_name' => $o['customer_name'], 'customer_phone' => $o['customer_phone'], 'customer_id' => $o['customer_id'],
                'guests' => 1, 'status' => $o['status'], 'waiter_id' => $o['waiter_id'],
                'note' => 'Split from ' . $o['order_no'], 'created_by' => Auth::id(),
                'created_at' => Helper::now(), 'updated_at' => Helper::now(),
            ]);
            $kot = DB::insert('kots', ['order_id' => $newId, 'kot_no' => 1, 'status' => 'served', 'note' => 'Split bill', 'created_by' => Auth::id(), 'created_at' => Helper::now(), 'served_at' => Helper::now()]);
            DB::run('UPDATE order_items SET order_id = ?, kot_id = ? WHERE id IN ' . DB::in($ids), array_merge([$newId, $kot], $ids));
            OrderService::recalc((int) $o['id']);
            OrderService::recalc($newId);
            OrderService::syncStatus($newId);
            return $newId;
        });
        Helper::log('order_split', 'Order', (int) $o['id'], count($ids) . ' items moved');
        Response::ok(['order_id' => $newId], 'Bill split. The selected items are now a separate order.');
    }

    // ---------------- Kitchen display ----------------

    public function kitchen(Request $req): void
    {
        $kots = DB::all(
            "SELECT k.*, o.order_no, o.order_type, o.source, o.note AS order_note, o.customer_name, t.name AS table_name, u.name AS waiter_name
             FROM kots k JOIN orders o ON o.id = k.order_id
             LEFT JOIN dining_tables t ON t.id = o.table_id LEFT JOIN users u ON u.id = o.waiter_id
             WHERE k.status IN ('new','preparing','ready') AND o.status NOT IN ('cancelled','completed')
             ORDER BY k.created_at"
        );
        if ($kots) {
            $ids = array_column($kots, 'id');
            $items = DB::all('SELECT id, kot_id, name, variant_name, addons, qty, note, food_type, status FROM order_items WHERE kot_id IN ' . DB::in($ids) . ' ORDER BY id', $ids);
            $I = [];
            foreach ($items as $it) { $it['addons'] = $it['addons'] ? json_decode($it['addons'], true) : []; $I[$it['kot_id']][] = $it; }
            foreach ($kots as &$k) $k['items'] = $I[$k['id']] ?? [];
            unset($k);
        }
        $doneToday = (int) DB::val("SELECT COUNT(*) FROM kots WHERE status IN ('served') AND created_at >= ?", [Helper::today() . ' 00:00:00']);
        $avg = DB::all("SELECT started_at, ready_at FROM kots WHERE ready_at IS NOT NULL AND started_at IS NOT NULL AND created_at >= ?", [Helper::today() . ' 00:00:00']);
        $mins = $avg ? round(array_sum(array_map(fn($r) => (strtotime($r['ready_at']) - strtotime($r['started_at'])) / 60, $avg)) / count($avg), 1) : null;
        Response::ok(['kots' => $kots, 'served_today' => $doneToday, 'avg_prep_minutes' => $mins, 'alert_minutes' => (int) Helper::setting('kds_alert_minutes', 15), 'now' => Helper::now()]);
    }

    public function kotStatus(Request $req, string $id): void
    {
        $k = DB::row('SELECT * FROM kots WHERE id = ?', [(int) $id]);
        if (!$k) Response::notFound('KOT');
        $status = $req->str('status');
        $map = ['preparing' => 'started_at', 'ready' => 'ready_at', 'served' => 'served_at', 'new' => null];
        if (!array_key_exists($status, $map)) Response::error('Invalid status.', 422);
        $d = ['status' => $status];
        if ($map[$status]) $d[$map[$status]] = Helper::now();
        if ($status === 'ready' && !$k['started_at']) $d['started_at'] = $k['created_at'];
        DB::update('kots', $d, 'id = ?', [$k['id']]);
        OrderService::syncStatus((int) $k['order_id']);
        Response::ok(null, 'KOT #' . $k['kot_no'] . ' marked ' . $status . '.');
    }
}
