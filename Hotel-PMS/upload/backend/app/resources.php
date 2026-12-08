<?php
return CommonRoutes::resources() + [

    'room_types' => [
        'table' => 'room_types', 'label' => 'Room type', 'paginate' => false, 'order' => 'sort_order, base_rate',
        'unique' => ['name'], 'search' => ['name'],
        'fields' => [
            'name' => 'string|required|max:60', 'description' => 'text|max:500', 'base_rate' => 'money|required|min:0',
            'max_adults' => 'int|min:1|max:20', 'max_children' => 'int|zero|min:0|max:20',
            'extra_adult_rate' => 'money|min:0', 'extra_child_rate' => 'money|min:0', 'amenities' => 'string|max:500',
            'sort_order' => 'int|zero', 'is_active' => 'bool',
        ],
        'defaults' => ['is_active' => 1, 'max_adults' => 2, 'max_children' => 0, 'sort_order' => 0],
        'map' => function ($r) {
            $r['room_count'] = (int) DB::val('SELECT COUNT(*) FROM rooms WHERE room_type_id = ? AND is_active = 1', [$r['id']]);
            return $r;
        },
        'before_delete' => function ($row) {
            if (DB::val('SELECT COUNT(*) FROM rooms WHERE room_type_id = ? AND is_active = 1', [$row['id']])) Response::error('Rooms use this type. Change their type first.', 422);
            if (DB::val('SELECT COUNT(*) FROM bookings WHERE room_type_id = ?', [$row['id']])) Response::error('Bookings use this room type — deactivate it instead.', 422);
        },
    ],

    'services' => [
        'table' => 'services', 'label' => 'Service', 'paginate' => false, 'order' => 'category, name', 'soft_delete' => true,
        'search' => ['name', 'category'], 'filters' => ['category' => 'category'],
        'fields' => [
            'name' => 'string|required|max:100', 'category' => 'enum:room_service,food,laundry,extra_bed,transport,minibar,spa,other',
            'price' => 'money|required|min:0', 'unit' => 'string|max:20', 'tax_rate' => 'number|min:0|max:28', 'is_active' => 'bool',
        ],
        'defaults' => ['is_active' => 1, 'unit' => 'each', 'category' => 'other', 'tax_rate' => 0],
        'map' => function ($r) {
            $r['used'] = (int) DB::val('SELECT COUNT(*) FROM folio_charges WHERE service_id = ? AND is_void = 0', [$r['id']]);
            return $r;
        },
    ],

    'maintenance' => [
        'table' => 'maintenance_requests', 'alias' => 'm', 'label' => 'Maintenance request',
        'select' => 'SELECT m.*, r.room_no, a.name AS assigned_name, rp.name AS reported_by_name FROM maintenance_requests m
                     LEFT JOIN rooms r ON r.id = m.room_id LEFT JOIN users a ON a.id = m.assigned_to LEFT JOIN users rp ON rp.id = m.reported_by',
        'fields' => [
            'room_id' => 'int|nullable', 'title' => 'string|required|max:150', 'description' => 'text|max:500',
            'priority' => 'enum:normal,high,low', 'assigned_to' => 'int|nullable', 'block_room' => 'bool',
        ],
        'search' => ['m.title', 'm.description', 'r.room_no'], 'filters' => ['status' => 'm.status', 'room_id' => 'm.room_id'],
        'order' => "CASE m.status WHEN 'open' THEN 0 WHEN 'in_progress' THEN 1 ELSE 2 END, CASE m.priority WHEN 'high' THEN 0 WHEN 'normal' THEN 1 ELSE 2 END, m.id DESC",
        'defaults' => ['status' => 'open', 'reported_by' => fn() => Auth::id(), 'priority' => 'normal'],
        'after_save' => function ($id, $data, $isNew) {
            if (!empty($data['block_room']) && !empty($data['room_id'])) {
                if (!DB::val("SELECT COUNT(*) FROM bookings WHERE room_id = ? AND status = 'checked_in'", [$data['room_id']])) {
                    DB::update('rooms', ['status' => 'maintenance', 'updated_at' => Helper::now()], "id = ? AND status = 'available'", [$data['room_id']]);
                }
            }
        },
    ],

    'linen' => [
        'table' => 'linen_logs', 'alias' => 'l', 'label' => 'Linen entry',
        'select' => 'SELECT l.*, r.room_no, u.name AS created_by_name FROM linen_logs l LEFT JOIN rooms r ON r.id = l.room_id LEFT JOIN users u ON u.id = l.created_by',
        'fields' => [
            'item' => 'string|required|max:40', 'qty' => 'int|required|min:1', 'direction' => 'enum:sent,received,damaged,purchased',
            'vendor' => 'string|max:100', 'room_id' => 'int|nullable', 'log_date' => 'date|required', 'note' => 'string|max:200',
        ],
        'search' => ['l.item', 'l.vendor', 'l.note'], 'filters' => ['direction' => 'l.direction'], 'date_filter' => 'l.log_date',
        'order' => 'l.log_date DESC, l.id DESC',
        'defaults' => ['created_by' => fn() => Auth::id(), 'direction' => 'sent'],
    ],

    'vendors' => [
        'table' => 'vendors', 'label' => 'Vendor', 'soft_delete' => true, 'order' => 'name',
        'search' => ['name', 'category', 'contact_person', 'phone'],
        'fields' => [
            'name' => 'string|required|max:120', 'category' => 'string|max:60', 'contact_person' => 'string|max:100',
            'phone' => 'string|max:20', 'email' => 'string|max:120', 'gstin' => 'string|max:20', 'address' => 'text|max:300', 'is_active' => 'bool',
        ],
        'defaults' => ['is_active' => 1],
        'map' => function ($r) {
            $r['billed'] = (float) DB::val('SELECT COALESCE(SUM(amount),0) FROM vendor_bills WHERE vendor_id = ?', [$r['id']]);
            $r['outstanding'] = (float) DB::val('SELECT COALESCE(SUM(due_amount),0) FROM vendor_bills WHERE vendor_id = ?', [$r['id']]);
            return $r;
        },
    ],
];
