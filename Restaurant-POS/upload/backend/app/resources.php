<?php
/**
 * Simple table resources served by ResourceController (list / create / update / delete).
 */
return CommonRoutes::resources() + [

    'tables' => [
        'table' => 'dining_tables', 'label' => 'Table', 'paginate' => false,
        'order' => 'sort_order, id', 'unique' => ['name'], 'search' => ['name', 'area'],
        'filters' => ['area' => 'area'],
        'soft_delete' => true,
        'fields' => [
            'name' => 'string|required|max:30', 'area' => 'string|max:60', 'capacity' => 'int|min:1|max:50',
            'sort_order' => 'int|zero', 'is_active' => 'bool',
        ],
        'defaults' => ['status' => 'available', 'is_active' => 1, 'qr_token' => fn() => bin2hex(random_bytes(8)), 'area' => 'Main Hall', 'capacity' => 4, 'sort_order' => 0],
        'before_save' => function ($d) {
            if (array_key_exists('area', $d) && !$d['area']) $d['area'] = 'Main Hall';
            if (array_key_exists('capacity', $d) && !$d['capacity']) $d['capacity'] = 4;
            return $d;
        },
        'before_delete' => function ($row) {
            if (DB::val("SELECT COUNT(*) FROM orders WHERE table_id = ? AND status NOT IN ('completed','cancelled')", [$row['id']])) {
                Response::error('This table has a running order. Settle it first.', 422);
            }
        },
    ],

    'reservations' => [
        'table' => 'reservations', 'alias' => 'r', 'label' => 'Reservation',
        'select' => 'SELECT r.*, t.name AS table_name FROM reservations r LEFT JOIN dining_tables t ON t.id = r.table_id',
        'fields' => [
            'name' => 'string|required|max:100', 'phone' => 'string|max:20', 'party_size' => 'int|min:1|max:100',
            'reserved_for' => 'datetime|required', 'table_id' => 'int|nullable',
            'status' => 'enum:booked,seated,completed,cancelled,no_show', 'advance_amount' => 'money|min:0',
            'note' => 'text|max:300',
        ],
        'search' => ['r.name', 'r.phone'],
        'filters' => ['status' => 'r.status', 'table_id' => 'r.table_id'],
        'date_filter' => 'r.reserved_for',
        'order' => 'r.reserved_for ASC',
        'defaults' => ['created_by' => fn() => Auth::id(), 'party_size' => 2, 'status' => 'booked', 'advance_amount' => 0],
        'before_save' => function ($d) {
            if (!empty($d['phone'])) $d['customer_id'] = CustomerService::findOrCreate($d['name'] ?? '', $d['phone']);
            return $d;
        },
    ],

    'menu_categories' => [
        'table' => 'menu_categories', 'label' => 'Category', 'paginate' => false,
        'order' => 'sort_order, name', 'unique' => ['name'], 'search' => ['name'],
        'fields' => ['name' => 'string|required|max:80', 'description' => 'string|max:255', 'sort_order' => 'int|zero', 'is_active' => 'bool'],
        'defaults' => ['is_active' => 1],
        'map' => function ($r) {
            $r['item_count'] = (int) DB::val('SELECT COUNT(*) FROM menu_items WHERE category_id = ? AND is_active = 1', [$r['id']]);
            return $r;
        },
        'before_delete' => function ($row) {
            if (DB::val('SELECT COUNT(*) FROM menu_items WHERE category_id = ? AND is_active = 1', [$row['id']])) {
                Response::error('Move or delete the items in this category first.', 422);
            }
        },
    ],

    'coupons' => [
        'table' => 'coupons', 'label' => 'Coupon', 'paginate' => false, 'order' => 'is_active DESC, id DESC',
        'unique' => ['code'], 'search' => ['code', 'description'],
        'fields' => [
            'code' => 'string|required|max:30', 'description' => 'string|max:200',
            'discount_type' => 'enum:percent,flat', 'value' => 'money|required|min:0.01',
            'min_order' => 'money|min:0', 'max_discount' => 'money|min:0',
            'valid_from' => 'date', 'valid_to' => 'date', 'usage_limit' => 'int|zero|min:0', 'is_active' => 'bool',
        ],
        'defaults' => ['is_active' => 1, 'used_count' => 0],
        'before_save' => function ($d) {
            if (isset($d['code'])) $d['code'] = strtoupper(preg_replace('/\s+/', '', $d['code']));
            if (($d['discount_type'] ?? '') === 'percent' && ($d['value'] ?? 0) > 100) Response::error('Percentage cannot be more than 100.', 422);
            return $d;
        },
    ],

    'suppliers' => [
        'table' => 'suppliers', 'label' => 'Supplier', 'soft_delete' => true,
        'order' => 'name', 'search' => ['name', 'contact_person', 'phone', 'supplies'],
        'fields' => [
            'name' => 'string|required|max:120', 'contact_person' => 'string|max:100', 'phone' => 'string|max:20',
            'email' => 'string|max:120', 'gstin' => 'string|max:20', 'address' => 'text|max:300',
            'supplies' => 'string|max:200', 'is_active' => 'bool',
        ],
        'defaults' => ['is_active' => 1],
        'map' => function ($r) {
            $r['total_purchases'] = (float) DB::val('SELECT COALESCE(SUM(total),0) FROM purchases WHERE supplier_id = ?', [$r['id']]);
            $r['outstanding'] = (float) DB::val('SELECT COALESCE(SUM(due_amount),0) FROM purchases WHERE supplier_id = ?', [$r['id']]);
            return $r;
        },
    ],

    'ingredients' => [
        'table' => 'ingredients', 'alias' => 'i', 'label' => 'Stock item', 'soft_delete' => true, 'paginate' => false,
        'select' => 'SELECT i.*, s.name AS supplier_name FROM ingredients i LEFT JOIN suppliers s ON s.id = i.supplier_id',
        'order' => 'i.name', 'unique' => ['name'], 'search' => ['i.name', 'i.category'],
        'filters' => ['category' => 'i.category'],
        'fields' => [
            'name' => 'string|required|max:100', 'category' => 'string|max:60',
            'unit' => 'enum:kg,g,l,ml,pcs,dozen,pack,box', 'min_stock' => 'number|min:0',
            'cost_per_unit' => 'money|min:0', 'supplier_id' => 'int|nullable', 'shelf_life_days' => 'int|zero|min:0',
            'is_active' => 'bool',
        ],
        'defaults' => ['is_active' => 1, 'current_stock' => 0],
        'map' => function ($r) {
            $r['is_low'] = (float) $r['current_stock'] <= (float) $r['min_stock'];
            $r['stock_value'] = round((float) $r['current_stock'] * (float) $r['cost_per_unit'], 2);
            return $r;
        },
    ],
];
