<?php
/**
 * Demo data for the Restaurant edition — realistic menu, staff, 45 days of sales,
 * purchases, expenses, attendance, customers and a few live orders.
 * All dates are relative to "today", so the dashboard always looks alive.
 */
class DemoSeeder
{
    private static array $users = [];
    private static array $items = [];
    private static array $tables = [];
    private static array $customers = [];
    private static array $ing = [];

    /** Minimal data for a clean (non-demo) install. */
    public static function essentials(): void
    {
        $now = Helper::now();
        foreach (['T1', 'T2', 'T3', 'T4', 'T5', 'T6'] as $i => $n) {
            DB::insert('dining_tables', ['name' => $n, 'area' => 'Main Hall', 'capacity' => 4, 'status' => 'available', 'qr_token' => bin2hex(random_bytes(8)), 'sort_order' => $i, 'is_active' => 1, 'created_at' => $now, 'updated_at' => $now]);
        }
        DB::insert('shifts', ['name' => 'General', 'start_time' => '10:00:00', 'end_time' => '19:00:00', 'is_active' => 1, 'created_at' => $now, 'updated_at' => $now]);
    }

    public static function run(): void
    {
        mt_srand(20261207);
        DB::tx(function () {
            Helper::saveSetting('demo_mode', '1');
            self::staff();
            self::tables();
            self::menu();
            self::inventory();
            self::customers();
            self::coupons();
            self::history();
            self::expenses();
            self::attendanceAndPayroll();
            self::liveState();
        });
    }

    private static function d(int $daysAgo, string $time = '12:00:00'): string
    {
        return date('Y-m-d', strtotime("-$daysAgo days")) . ' ' . $time;
    }

    private static function staff(): void
    {
        $now = Helper::now();
        $shifts = [];
        foreach ([['Morning', '08:00:00', '16:00:00'], ['Evening', '15:00:00', '23:30:00'], ['General', '10:00:00', '19:00:00']] as $s) {
            $shifts[$s[0]] = DB::insert('shifts', ['name' => $s[0], 'start_time' => $s[1], 'end_time' => $s[2], 'is_active' => 1, 'created_at' => $now, 'updated_at' => $now]);
        }
        DB::update('users', ['shift_id' => $shifts['General'], 'phone' => '9845012345', 'name' => 'Arjun Mehta', 'designation' => 'Owner'], "role = 'admin'");
        self::$users['admin'] = (int) DB::val("SELECT id FROM users WHERE role = 'admin' LIMIT 1");
        $staff = [
            ['manager', 'Rahul Verma', 'manager', 'Manager@123', 'Restaurant Manager', 'General', 32000],
            ['cashier', 'Priya Nair', 'cashier', 'Cashier@123', 'Cashier', 'Morning', 18000],
            ['waiter', 'Amit Kumar', 'waiter', 'Waiter@123', 'Senior Captain', 'Evening', 15000],
            ['suresh', 'Suresh Yadav', 'waiter', 'Waiter@123', 'Waiter', 'Morning', 13000],
            ['neha', 'Neha Sharma', 'waiter', 'Waiter@123', 'Waiter', 'Evening', 13000],
            ['chef', 'Ramesh Iyer', 'chef', 'Chef@123', 'Head Chef', 'Morning', 35000],
            ['kitchen2', 'Mohan Das', 'chef', 'Chef@123', 'Tandoor Chef', 'Evening', 22000],
            ['helper', 'Raju Pal', 'chef', 'Chef@123', 'Kitchen Helper', 'Morning', 650],
        ];
        foreach ($staff as [$u, $name, $role, $pw, $desig, $shift, $sal]) {
            self::$users[$u] = DB::insert('users', [
                'name' => $name, 'username' => $u, 'password_hash' => password_hash($pw, PASSWORD_DEFAULT), 'role' => $role,
                'phone' => '98' . mt_rand(10000000, 99999999), 'designation' => $desig, 'shift_id' => $shifts[$shift],
                'salary_type' => $sal < 1000 ? 'daily' : 'monthly', 'base_salary' => $sal,
                'joining_date' => date('Y-m-d', strtotime('-' . mt_rand(90, 900) . ' days')),
                'is_active' => 1, 'created_at' => $now, 'updated_at' => $now,
            ]);
        }
    }

    private static function tables(): void
    {
        $now = Helper::now();
        $defs = [['Main Hall', ['T1' => 2, 'T2' => 2, 'T3' => 4, 'T4' => 4, 'T5' => 4, 'T6' => 6, 'T7' => 4, 'T8' => 8]], ['Terrace', ['R1' => 4, 'R2' => 4, 'R3' => 2, 'R4' => 6]], ['Private Room', ['P1' => 12]]];
        $i = 0;
        foreach ($defs as [$area, $tables]) {
            foreach ($tables as $n => $cap) {
                self::$tables[$n] = DB::insert('dining_tables', ['name' => $n, 'area' => $area, 'capacity' => $cap, 'status' => 'available', 'qr_token' => bin2hex(random_bytes(8)), 'sort_order' => $i++, 'is_active' => 1, 'created_at' => $now, 'updated_at' => $now]);
            }
        }
    }

    private static function menu(): void
    {
        $now = Helper::now();
        // [name, type, price, variants[[name,price,factor]], addons[[name,price]], featured, description]
        $menu = [
            'Soups & Starters' => [
                ['Tomato Basil Soup', 'veg', 160, [], [], 0, 'Slow-cooked tomatoes, fresh basil, cream'],
                ['Paneer Tikka', 'veg', 280, [['Half', 180, 0.5], ['Full', 280, 1]], [['Extra mint chutney', 20]], 1, 'Char-grilled cottage cheese, hung-curd marinade'],
                ['Hara Bhara Kebab', 'veg', 220, [], [], 0, 'Spinach, peas and potato patties'],
                ['Chicken Tikka', 'nonveg', 320, [['Half', 210, 0.5], ['Full', 320, 1]], [], 1, 'Boneless chicken, tandoori spices'],
                ['Tandoori Chicken', 'nonveg', 380, [['Half', 240, 0.5], ['Full', 380, 1]], [], 0, 'Bone-in, clay-oven roasted'],
                ['Fish Amritsari', 'nonveg', 340, [], [], 0, 'Gram-flour battered river sole'],
                ['Crispy Corn', 'veg', 210, [], [], 0, 'Golden corn, pepper, spring onion'],
            ],
            'Main Course — Veg' => [
                ['Paneer Butter Masala', 'veg', 290, [['Half', 190, 0.5], ['Full', 290, 1]], [['Extra paneer', 60], ['Extra butter', 30]], 1, 'Rich tomato-cashew gravy'],
                ['Dal Makhani', 'veg', 240, [['Half', 160, 0.5], ['Full', 240, 1]], [['Extra butter', 30]], 1, 'Black lentils simmered overnight'],
                ['Kadai Vegetable', 'veg', 250, [], [], 0, 'Seasonal vegetables, bell peppers'],
                ['Palak Paneer', 'veg', 270, [], [], 0, 'Cottage cheese in spinach purée'],
                ['Chana Masala', 'veg', 210, [], [], 0, 'Punjabi-style chickpeas'],
                ['Malai Kofta', 'veg', 280, [], [], 0, 'Cottage cheese dumplings, white gravy'],
                ['Jeera Aloo', 'veg', 180, [], [], 0, 'Cumin-tempered potatoes'],
            ],
            'Main Course — Non-Veg' => [
                ['Butter Chicken', 'nonveg', 360, [['Half', 230, 0.5], ['Full', 360, 1]], [['Extra butter', 30]], 1, 'Tandoori chicken in makhani gravy'],
                ['Chicken Curry', 'nonveg', 320, [['Half', 210, 0.5], ['Full', 320, 1]], [], 0, 'Home-style onion-tomato curry'],
                ['Mutton Rogan Josh', 'nonveg', 440, [], [], 1, 'Kashmiri chillies, slow-braised lamb'],
                ['Egg Curry', 'egg', 220, [], [], 0, 'Boiled eggs, spiced gravy'],
                ['Fish Curry', 'nonveg', 380, [], [], 0, 'Coastal coconut-kokum curry'],
            ],
            'Breads' => [
                ['Tandoori Roti', 'veg', 30, [], [['Butter', 10]], 0, ''],
                ['Butter Naan', 'veg', 60, [], [], 1, ''],
                ['Garlic Naan', 'veg', 75, [], [], 0, ''],
                ['Lachha Paratha', 'veg', 65, [], [], 0, ''],
                ['Missi Roti', 'veg', 50, [], [], 0, ''],
            ],
            'Rice & Biryani' => [
                ['Steamed Rice', 'veg', 140, [], [], 0, ''],
                ['Jeera Rice', 'veg', 170, [], [], 0, ''],
                ['Veg Biryani', 'veg', 260, [], [['Raita', 50]], 0, 'Dum-cooked with saffron'],
                ['Chicken Dum Biryani', 'nonveg', 340, [['Regular', 340, 1], ['Family pack', 640, 2]], [['Raita', 50], ['Extra salan', 40]], 1, 'Hyderabadi style'],
                ['Mutton Biryani', 'nonveg', 420, [], [['Raita', 50]], 0, ''],
            ],
            'Chinese' => [
                ['Veg Hakka Noodles', 'veg', 210, [], [], 0, ''],
                ['Chicken Fried Rice', 'nonveg', 240, [], [], 0, ''],
                ['Chilli Paneer', 'veg', 260, [['Dry', 260, 1], ['Gravy', 270, 1]], [], 0, ''],
                ['Veg Manchurian', 'veg', 230, [['Dry', 230, 1], ['Gravy', 240, 1]], [], 0, ''],
                ['Chilli Chicken', 'nonveg', 290, [], [], 0, ''],
            ],
            'Pizza & Pasta' => [
                ['Margherita Pizza', 'veg', 299, [['Regular 8"', 299, 1], ['Medium 10"', 449, 1.5], ['Large 12"', 599, 2]], [['Extra cheese', 60], ['Jalapeños', 40], ['Olives', 40]], 1, 'San Marzano tomato, fresh mozzarella'],
                ['Farmhouse Pizza', 'veg', 349, [['Regular 8"', 349, 1], ['Medium 10"', 499, 1.5]], [['Extra cheese', 60]], 0, ''],
                ['Chicken Tikka Pizza', 'nonveg', 399, [['Regular 8"', 399, 1], ['Medium 10"', 549, 1.5]], [['Extra cheese', 60]], 0, ''],
                ['Penne Arrabbiata', 'veg', 280, [], [['Parmesan', 40]], 0, 'Spicy tomato sauce'],
                ['Alfredo Pasta', 'veg', 300, [], [['Add chicken', 80], ['Mushrooms', 40]], 0, ''],
            ],
            'Desserts' => [
                ['Gulab Jamun', 'veg', 110, [], [['Vanilla scoop', 50]], 0, '2 pieces, served warm'],
                ['Rasmalai', 'veg', 140, [], [], 0, ''],
                ['Chocolate Brownie', 'egg', 180, [], [['Vanilla scoop', 50]], 1, 'Sizzling with hot fudge'],
                ['Kulfi Falooda', 'veg', 160, [], [], 0, ''],
            ],
            'Beverages' => [
                ['Masala Chai', 'veg', 50, [], [], 0, ''],
                ['Cold Coffee', 'veg', 150, [], [['Ice cream', 40]], 1, ''],
                ['Fresh Lime Soda', 'veg', 90, [['Sweet', 90, 1], ['Salted', 90, 1], ['Mixed', 90, 1]], [], 0, ''],
                ['Sweet Lassi', 'veg', 110, [], [], 0, ''],
                ['Mango Shake', 'veg', 160, [], [], 0, ''],
                ['Mineral Water', 'veg', 30, [], [], 0, '1 litre'],
                ['Virgin Mojito', 'veg', 170, [], [], 0, ''],
            ],
        ];
        $ci = 0;
        $code = 100;
        foreach ($menu as $cat => $items) {
            $cid = DB::insert('menu_categories', ['name' => $cat, 'sort_order' => $ci++, 'is_active' => 1, 'created_at' => $now, 'updated_at' => $now]);
            foreach ($items as $si => [$name, $type, $price, $vars, $adds, $feat, $desc]) {
                $id = DB::insert('menu_items', [
                    'category_id' => $cid, 'name' => $name, 'short_code' => (string) $code++, 'description' => $desc ?: null,
                    'price' => $price, 'cost_price' => round($price * 0.32), 'food_type' => $type, 'is_available' => 1,
                    'is_featured' => $feat, 'spice_level' => mt_rand(0, 2), 'prep_minutes' => mt_rand(8, 25), 'sort_order' => $si,
                    'is_active' => 1, 'created_at' => $now, 'updated_at' => $now,
                ]);
                $vids = [];
                foreach ($vars as $vi => [$vn, $vp, $vf]) $vids[] = ['id' => DB::insert('item_variants', ['item_id' => $id, 'name' => $vn, 'price' => $vp, 'recipe_factor' => $vf, 'sort_order' => $vi]), 'name' => $vn, 'price' => $vp];
                $aids = [];
                foreach ($adds as $ai => [$an, $ap]) $aids[] = ['id' => DB::insert('item_addons', ['item_id' => $id, 'name' => $an, 'price' => $ap, 'sort_order' => $ai]), 'name' => $an, 'price' => $ap];
                // popularity weight
                $w = $feat ? 6 : (str_contains($cat, 'Breads') ? 9 : (str_contains($cat, 'Beverages') ? 5 : 3));
                self::$items[] = ['id' => $id, 'name' => $name, 'cat' => $cat, 'type' => $type, 'price' => $price, 'variants' => $vids, 'addons' => $aids, 'w' => $w];
            }
        }
        // A couple of items out of stock right now
        DB::run("UPDATE menu_items SET is_available = 0 WHERE name IN ('Fish Amritsari', 'Mango Shake')");
    }

    private static function inventory(): void
    {
        $now = Helper::now();
        $sup = [];
        foreach ([
            ['Fresh Farms Vegetables', 'Mahesh', 'Vegetables & greens'], ['Nandini Dairy Agency', 'Lokesh', 'Milk, paneer, butter, curd'],
            ['Royal Meat Suppliers', 'Imran', 'Chicken, mutton, fish'], ['Metro Wholesale', 'Accounts desk', 'Grocery, oil, spices, rice'],
            ['Bharat Gas Agency', 'Office', 'LPG cylinders'],
        ] as [$n, $c, $s]) {
            $sup[$s] = DB::insert('suppliers', ['name' => $n, 'contact_person' => $c, 'phone' => '98' . mt_rand(10000000, 99999999), 'supplies' => $s, 'address' => 'Bengaluru', 'is_active' => 1, 'created_at' => $now, 'updated_at' => $now]);
        }
        $S = array_values($sup);
        // name, category, unit, stock, min, cost, supplierIndex, shelf
        $ings = [
            ['Paneer', 'Dairy', 'kg', 6.5, 5, 320, 1, 5], ['Butter', 'Dairy', 'kg', 4.2, 3, 480, 1, 30], ['Fresh Cream', 'Dairy', 'l', 3, 2, 220, 1, 7],
            ['Curd', 'Dairy', 'kg', 8, 4, 60, 1, 4], ['Milk', 'Dairy', 'l', 12, 10, 54, 1, 2], ['Mozzarella Cheese', 'Dairy', 'kg', 1.4, 2, 520, 3, 30],
            ['Chicken (boneless)', 'Meat', 'kg', 9, 6, 290, 2, 3], ['Chicken (curry cut)', 'Meat', 'kg', 7, 5, 230, 2, 3], ['Mutton', 'Meat', 'kg', 3.5, 3, 720, 2, 3], ['Fish', 'Meat', 'kg', 0.8, 2, 480, 2, 2],
            ['Onion', 'Vegetables', 'kg', 32, 15, 38, 0, 20], ['Tomato', 'Vegetables', 'kg', 18, 12, 32, 0, 7], ['Potato', 'Vegetables', 'kg', 22, 10, 28, 0, 30], ['Capsicum', 'Vegetables', 'kg', 4, 3, 70, 0, 7], ['Spinach', 'Vegetables', 'kg', 2, 3, 40, 0, 2],
            ['Basmati Rice', 'Grocery', 'kg', 45, 20, 110, 3, 365], ['Wheat Flour (Atta)', 'Grocery', 'kg', 40, 15, 42, 3, 120], ['Refined Flour (Maida)', 'Grocery', 'kg', 25, 10, 40, 3, 120],
            ['Black Urad Dal', 'Grocery', 'kg', 9, 5, 140, 3, 180], ['Chickpeas', 'Grocery', 'kg', 6, 4, 95, 3, 180], ['Cooking Oil', 'Grocery', 'l', 28, 15, 145, 3, 180],
            ['Garam Masala', 'Spices', 'kg', 1.2, 0.5, 900, 3, 180], ['Cashew', 'Grocery', 'kg', 1.5, 1, 820, 3, 120], ['Noodles', 'Grocery', 'kg', 5, 3, 120, 3, 180],
            ['Pasta (Penne)', 'Grocery', 'kg', 3, 2, 180, 3, 180], ['Sugar', 'Grocery', 'kg', 14, 5, 44, 3, 365], ['Tea Leaves', 'Grocery', 'kg', 1.8, 1, 420, 3, 180],
            ['Coffee Powder', 'Grocery', 'kg', 0.6, 0.5, 900, 3, 180], ['LPG Cylinder', 'Fuel', 'pcs', 3, 2, 1800, 4, 0], ['Eggs', 'Dairy', 'pcs', 60, 30, 7, 3, 15],
        ];
        foreach ($ings as [$n, $cat, $u, $stock, $min, $cost, $si, $shelf]) {
            self::$ing[$n] = ['id' => DB::insert('ingredients', ['name' => $n, 'category' => $cat, 'unit' => $u, 'current_stock' => $stock, 'min_stock' => $min, 'cost_per_unit' => $cost, 'supplier_id' => $S[$si], 'shelf_life_days' => $shelf, 'is_active' => 1, 'created_at' => $now, 'updated_at' => $now]), 'cost' => $cost, 'sup' => $S[$si], 'unit' => $u];
        }
        // Recipes (per full portion)
        $rec = [
            'Paneer Tikka' => ['Paneer' => 0.2, 'Curd' => 0.05, 'Capsicum' => 0.05, 'Onion' => 0.05, 'Cooking Oil' => 0.02],
            'Paneer Butter Masala' => ['Paneer' => 0.18, 'Butter' => 0.03, 'Fresh Cream' => 0.04, 'Tomato' => 0.15, 'Cashew' => 0.02, 'Onion' => 0.08],
            'Palak Paneer' => ['Paneer' => 0.15, 'Spinach' => 0.25, 'Onion' => 0.05, 'Fresh Cream' => 0.02],
            'Dal Makhani' => ['Black Urad Dal' => 0.1, 'Butter' => 0.03, 'Fresh Cream' => 0.03, 'Tomato' => 0.08],
            'Chana Masala' => ['Chickpeas' => 0.12, 'Onion' => 0.08, 'Tomato' => 0.08, 'Cooking Oil' => 0.02],
            'Chicken Tikka' => ['Chicken (boneless)' => 0.25, 'Curd' => 0.05, 'Cooking Oil' => 0.02],
            'Tandoori Chicken' => ['Chicken (curry cut)' => 0.45, 'Curd' => 0.06],
            'Butter Chicken' => ['Chicken (boneless)' => 0.25, 'Butter' => 0.04, 'Fresh Cream' => 0.04, 'Tomato' => 0.15, 'Cashew' => 0.02],
            'Chicken Curry' => ['Chicken (curry cut)' => 0.3, 'Onion' => 0.1, 'Tomato' => 0.1, 'Cooking Oil' => 0.03],
            'Mutton Rogan Josh' => ['Mutton' => 0.28, 'Onion' => 0.1, 'Curd' => 0.05, 'Cooking Oil' => 0.03],
            'Fish Curry' => ['Fish' => 0.25, 'Onion' => 0.05, 'Tomato' => 0.05],
            'Chicken Dum Biryani' => ['Basmati Rice' => 0.15, 'Chicken (curry cut)' => 0.22, 'Onion' => 0.08, 'Curd' => 0.04, 'Cooking Oil' => 0.03],
            'Mutton Biryani' => ['Basmati Rice' => 0.15, 'Mutton' => 0.2, 'Onion' => 0.08],
            'Veg Biryani' => ['Basmati Rice' => 0.15, 'Potato' => 0.05, 'Onion' => 0.05],
            'Steamed Rice' => ['Basmati Rice' => 0.12], 'Jeera Rice' => ['Basmati Rice' => 0.12, 'Cooking Oil' => 0.01],
            'Tandoori Roti' => ['Wheat Flour (Atta)' => 0.06], 'Butter Naan' => ['Refined Flour (Maida)' => 0.08, 'Butter' => 0.01],
            'Garlic Naan' => ['Refined Flour (Maida)' => 0.08, 'Butter' => 0.01], 'Lachha Paratha' => ['Wheat Flour (Atta)' => 0.08, 'Butter' => 0.01],
            'Margherita Pizza' => ['Refined Flour (Maida)' => 0.15, 'Mozzarella Cheese' => 0.1, 'Tomato' => 0.06],
            'Veg Hakka Noodles' => ['Noodles' => 0.15, 'Capsicum' => 0.03, 'Onion' => 0.03], 'Penne Arrabbiata' => ['Pasta (Penne)' => 0.14, 'Tomato' => 0.1],
            'Masala Chai' => ['Milk' => 0.12, 'Tea Leaves' => 0.005, 'Sugar' => 0.015], 'Cold Coffee' => ['Milk' => 0.25, 'Coffee Powder' => 0.01, 'Sugar' => 0.02],
            'Sweet Lassi' => ['Curd' => 0.25, 'Sugar' => 0.03], 'Egg Curry' => ['Eggs' => 2, 'Onion' => 0.08, 'Tomato' => 0.08],
        ];
        foreach ($rec as $item => $parts) {
            $iid = DB::val('SELECT id FROM menu_items WHERE name = ?', [$item]);
            if (!$iid) continue;
            foreach ($parts as $g => $q) DB::insert('recipes', ['item_id' => $iid, 'ingredient_id' => self::$ing[$g]['id'], 'qty' => $q]);
        }
        // Purchases over the last 45 days (paid via supplier payments → expenses)
        $catId = SalaryController::categoryId('Raw Material Purchase');
        $groups = ['Vegetables & greens' => ['Onion', 'Tomato', 'Potato', 'Capsicum', 'Spinach'], 'Milk, paneer, butter, curd' => ['Paneer', 'Butter', 'Fresh Cream', 'Curd', 'Milk'], 'Chicken, mutton, fish' => ['Chicken (boneless)', 'Chicken (curry cut)', 'Mutton', 'Fish'], 'Grocery, oil, spices, rice' => ['Basmati Rice', 'Wheat Flour (Atta)', 'Refined Flour (Maida)', 'Cooking Oil', 'Sugar', 'Cashew', 'Black Urad Dal', 'Mozzarella Cheese', 'Eggs']];
        $n = 0;
        for ($day = 44; $day >= 0; $day -= 3) {
            foreach ($groups as $supKey => $list) {
                if ($supKey === 'Grocery, oil, spices, rice' && $day % 9 !== 2) continue;
                $date = date('Y-m-d', strtotime("-$day days"));
                $lines = [];
                foreach ($list as $g) {
                    if (mt_rand(0, 10) < 3) continue;
                    $q = in_array(self::$ing[$g]['unit'], ['pcs'], true) ? mt_rand(30, 90) : round(mt_rand(20, 150) / 10, 1);
                    $rate = round(self::$ing[$g]['cost'] * (mt_rand(92, 108) / 100), 2);
                    $shelf = (int) DB::val('SELECT shelf_life_days FROM ingredients WHERE id = ?', [self::$ing[$g]['id']]);
                    $lines[] = ['ingredient_id' => self::$ing[$g]['id'], 'qty' => $q, 'rate' => $rate, 'amount' => round($q * $rate, 2), 'expiry_date' => $shelf ? date('Y-m-d', strtotime("$date +$shelf days")) : null];
                }
                if (!$lines) continue;
                $total = round(array_sum(array_column($lines, 'amount')), 2);
                $paid = $day < 6 && mt_rand(0, 2) === 0 ? round($total * 0.5, 2) : ($day < 3 ? 0 : $total);
                $pid = DB::insert('purchases', [
                    'purchase_no' => Helper::nextNumber('purchase', 'PUR'), 'supplier_id' => $sup[$supKey], 'purchase_date' => $date,
                    'invoice_no' => 'B-' . mt_rand(1000, 9999), 'subtotal' => $total, 'tax_amount' => 0, 'total' => $total,
                    'paid_amount' => $paid, 'due_amount' => round($total - $paid, 2), 'payment_status' => $paid >= $total ? 'paid' : ($paid > 0 ? 'partial' : 'unpaid'),
                    'created_by' => self::$users['manager'], 'created_at' => "$date 10:30:00", 'updated_at' => "$date 10:30:00",
                ]);
                foreach ($lines as $l) {
                    DB::insert('purchase_items', $l + ['purchase_id' => $pid]);
                    DB::insert('stock_movements', ['ingredient_id' => $l['ingredient_id'], 'type' => 'purchase', 'qty' => $l['qty'], 'balance_after' => 0, 'unit_cost' => $l['rate'], 'ref_type' => 'purchase', 'ref_id' => $pid, 'reason' => 'Purchase', 'created_by' => self::$users['manager'], 'created_at' => "$date 10:30:00"]);
                }
                if ($paid > 0) {
                    $supName = DB::val('SELECT name FROM suppliers WHERE id = ?', [$sup[$supKey]]);
                    $eid = DB::insert('expenses', ['category_id' => $catId, 'title' => "Purchase · $supName", 'amount' => $paid, 'expense_date' => $date, 'payment_mode' => mt_rand(0, 1) ? 'upi' : 'cash', 'paid_to' => $supName, 'source' => 'purchase', 'source_id' => $pid, 'created_by' => self::$users['manager'], 'created_at' => "$date 10:35:00", 'updated_at' => "$date 10:35:00"]);
                    DB::insert('supplier_payments', ['supplier_id' => $sup[$supKey], 'purchase_id' => $pid, 'amount' => $paid, 'payment_mode' => 'upi', 'paid_on' => $date, 'expense_id' => $eid, 'created_by' => self::$users['manager'], 'created_at' => "$date 10:35:00"]);
                }
                $n++;
            }
        }
        // Wastage entries
        foreach ([['Tomato', 1.5, 'Over-ripe, discarded', 3], ['Milk', 2, 'Spoiled — fridge issue', 8], ['Paneer', 0.4, 'Expired batch', 12], ['Spinach', 0.8, 'Wilted', 1], ['Fish', 0.5, 'Not fresh on delivery', 5]] as [$g, $q, $why, $ago]) {
            DB::insert('stock_movements', ['ingredient_id' => self::$ing[$g]['id'], 'type' => 'wastage', 'qty' => -$q, 'balance_after' => 0, 'unit_cost' => self::$ing[$g]['cost'], 'ref_type' => 'manual', 'reason' => $why, 'created_by' => self::$users['chef'], 'created_at' => self::d($ago, '22:15:00')]);
        }
        // Daily consumption summaries (so the stock ledger looks real)
        foreach (['Onion', 'Tomato', 'Paneer', 'Chicken (boneless)', 'Basmati Rice', 'Refined Flour (Maida)', 'Butter', 'Milk'] as $g) {
            for ($day = 14; $day >= 1; $day--) {
                DB::insert('stock_movements', ['ingredient_id' => self::$ing[$g]['id'], 'type' => 'consumption', 'qty' => -round(mt_rand(10, 60) / 10, 1), 'balance_after' => 0, 'unit_cost' => self::$ing[$g]['cost'], 'ref_type' => 'bill', 'reason' => 'Used in billed orders', 'created_at' => self::d($day, '23:50:00')]);
            }
        }
        DB::run('UPDATE stock_movements SET balance_after = (SELECT current_stock FROM ingredients WHERE ingredients.id = stock_movements.ingredient_id)');
    }

    private static function customers(): void
    {
        $first = ['Aarav', 'Vivaan', 'Aditya', 'Ananya', 'Diya', 'Ishaan', 'Kavya', 'Rohan', 'Sneha', 'Karthik', 'Meera', 'Nikhil', 'Pooja', 'Rahul', 'Sanjana', 'Varun', 'Zoya', 'Harsh', 'Tanvi', 'Manish', 'Divya', 'Siddharth', 'Riya', 'Akash', 'Lakshmi', 'Farhan', 'Nisha', 'Gaurav', 'Swati', 'Deepak'];
        $last = ['Sharma', 'Reddy', 'Iyer', 'Gupta', 'Nair', 'Khan', 'Patel', 'Rao', 'Menon', 'Singh', 'Joshi', 'Das', 'Kulkarni', 'Shetty', 'Bose'];
        $prefs = ['Prefers window seat', 'Less spicy', 'Jain food — no onion/garlic', 'Regular for Sunday lunch', 'Allergic to nuts', 'Likes extra butter naan', '', '', '', ''];
        for ($i = 0; $i < 64; $i++) {
            $name = $first[$i % count($first)] . ' ' . $last[mt_rand(0, count($last) - 1)];
            $created = self::d(mt_rand(50, 400), '13:00:00');
            $bday = mt_rand(0, 3) ? date('Y', strtotime('-' . mt_rand(22, 55) . ' years')) . '-' . date('m-d', strtotime('+' . mt_rand(-20, 300) . ' days')) : null;
            $anniv = mt_rand(0, 4) === 0 ? date('Y', strtotime('-' . mt_rand(1, 20) . ' years')) . '-' . date('m-d', strtotime('+' . mt_rand(0, 200) . ' days')) : null;
            self::$customers[] = DB::insert('customers', [
                'name' => $name, 'phone' => '9' . mt_rand(100000000, 999999999), 'email' => mt_rand(0, 2) ? strtolower(str_replace(' ', '.', $name)) . '@gmail.com' : null,
                'birthday' => $bday, 'anniversary' => $anniv, 'preferences' => $prefs[mt_rand(0, count($prefs) - 1)] ?: null,
                'tags' => mt_rand(0, 5) === 0 ? 'VIP' : null, 'created_at' => $created, 'updated_at' => $created,
            ]);
        }
    }

    private static function coupons(): void
    {
        $now = Helper::now();
        foreach ([
            ['WELCOME10', 'New guests — 10% off', 'percent', 10, 500, 200, 120],
            ['FLAT100', '₹100 off above ₹1,000', 'flat', 100, 1000, 0, 0],
            ['BDAY20', 'Birthday treat — 20% off', 'percent', 20, 800, 500, 50],
        ] as [$c, $d, $t, $v, $min, $max, $lim]) {
            DB::insert('coupons', ['code' => $c, 'description' => $d, 'discount_type' => $t, 'value' => $v, 'min_order' => $min, 'max_discount' => $max, 'valid_from' => date('Y-m-d', strtotime('-60 days')), 'valid_to' => date('Y-m-d', strtotime('+90 days')), 'usage_limit' => $lim, 'used_count' => 0, 'is_active' => 1, 'created_at' => $now, 'updated_at' => $now]);
        }
    }

    private static function pickItem(): array
    {
        $total = array_sum(array_column(self::$items, 'w'));
        $r = mt_rand(1, $total);
        foreach (self::$items as $it) { $r -= $it['w']; if ($r <= 0) return $it; }
        return self::$items[0];
    }

    /** Build order lines for a party. */
    private static function lines(int $guests): array
    {
        $lines = [];
        $count = mt_rand(max(2, $guests), $guests + 3);
        for ($i = 0; $i < $count; $i++) {
            $it = self::pickItem();
            if (in_array($it['name'], ['Fish Amritsari', 'Mango Shake'], true)) continue;
            $price = $it['price'];
            $vid = null; $vname = null;
            if ($it['variants']) { $v = $it['variants'][mt_rand(0, count($it['variants']) - 1)]; $vid = $v['id']; $vname = $v['name']; $price = $v['price']; }
            $addons = [];
            if ($it['addons'] && mt_rand(0, 4) === 0) { $a = $it['addons'][0]; $addons[] = ['id' => $a['id'], 'name' => $a['name'], 'price' => (float) $a['price']]; $price += $a['price']; }
            $qty = str_contains($it['cat'], 'Breads') ? mt_rand(2, 6) : (mt_rand(0, 5) === 0 ? 2 : 1);
            $lines[] = ['item_id' => $it['id'], 'name' => $it['name'], 'variant_id' => $vid, 'variant_name' => $vname, 'addons' => $addons ? json_encode($addons) : null, 'category_name' => $it['cat'], 'food_type' => $it['type'], 'unit_price' => $price, 'qty' => $qty, 'line_total' => round($price * $qty, 2)];
        }
        return $lines ?: [['item_id' => self::$items[0]['id'], 'name' => self::$items[0]['name'], 'variant_id' => null, 'variant_name' => null, 'addons' => null, 'category_name' => self::$items[0]['cat'], 'food_type' => 'veg', 'unit_price' => self::$items[0]['price'], 'qty' => 1, 'line_total' => self::$items[0]['price']]];
    }

    private static function createOrder(array $o, array $lines, string $kotStatus): int
    {
        $id = DB::insert('orders', $o + ['subtotal' => round(array_sum(array_column($lines, 'line_total')), 2)]);
        $kot = DB::insert('kots', ['order_id' => $id, 'kot_no' => 1, 'status' => $kotStatus, 'created_by' => $o['created_by'], 'created_at' => $o['created_at'],
            'started_at' => in_array($kotStatus, ['preparing', 'ready', 'served'], true) ? date('Y-m-d H:i:s', strtotime($o['created_at']) + 120) : null,
            'ready_at' => in_array($kotStatus, ['ready', 'served'], true) ? date('Y-m-d H:i:s', strtotime($o['created_at']) + mt_rand(600, 1300)) : null,
            'served_at' => $kotStatus === 'served' ? date('Y-m-d H:i:s', strtotime($o['created_at']) + 1500) : null]);
        foreach ($lines as $l) DB::insert('order_items', $l + ['order_id' => $id, 'kot_id' => $kot, 'status' => 'active', 'created_at' => $o['created_at']]);
        return $id;
    }

    private static function history(): void
    {
        $waiters = [self::$users['waiter'], self::$users['suresh'], self::$users['neha']];
        $tableIds = array_values(self::$tables);
        $nowTs = time();
        $rate = 5.0;
        for ($day = 45; $day >= 0; $day--) {
            $date = date('Y-m-d', strtotime("-$day days"));
            $dow = (int) date('N', strtotime($date));
            $n = ($dow >= 5 ? mt_rand(30, 44) : mt_rand(20, 32)) + (int) ((45 - $day) / 6);
            for ($k = 0; $k < $n; $k++) {
                $hour = mt_rand(0, 9) < 4 ? mt_rand(12, 15) : (mt_rand(0, 9) < 8 ? mt_rand(19, 22) : mt_rand(16, 18));
                $ts = strtotime("$date " . sprintf('%02d:%02d:%02d', $hour, mt_rand(0, 59), mt_rand(0, 59)));
                if ($ts > $nowTs - 1800) continue;
                $created = date('Y-m-d H:i:s', $ts);
                $roll = mt_rand(1, 100);
                $type = $roll <= 68 ? 'dine_in' : ($roll <= 86 ? 'takeaway' : 'delivery');
                $guests = $type === 'dine_in' ? mt_rand(1, 6) : 1;
                $cust = mt_rand(0, 9) < 5 ? self::$customers[mt_rand(0, count(self::$customers) - 1)] : null;
                $c = $cust ? DB::row('SELECT name, phone FROM customers WHERE id = ?', [$cust]) : null;
                $lines = self::lines($guests);
                $waiter = $waiters[mt_rand(0, 2)];
                $completed = date('Y-m-d H:i:s', $ts + mt_rand(1800, 4200));
                if (strtotime($completed) > $nowTs) $completed = date('Y-m-d H:i:s', $nowTs - 60);
                $cancelled = mt_rand(1, 100) <= 2;
                $oid = self::createOrder([
                    'order_no' => Helper::nextNumber('order', 'ORD'), 'order_type' => $type, 'source' => $type === 'dine_in' && mt_rand(0, 6) === 0 ? 'qr' : 'pos',
                    'table_id' => $type === 'dine_in' ? $tableIds[mt_rand(0, count($tableIds) - 1)] : null,
                    'customer_id' => $cust, 'customer_name' => $c['name'] ?? null, 'customer_phone' => $c['phone'] ?? null,
                    'delivery_address' => $type === 'delivery' ? mt_rand(1, 400) . ', ' . ['HAL 2nd Stage', 'Domlur', 'Koramangala 4th Block', 'CMH Road'][mt_rand(0, 3)] . ', Bengaluru' : null,
                    'guests' => $guests, 'status' => $cancelled ? 'cancelled' : 'completed', 'waiter_id' => $waiter,
                    'created_by' => $type === 'dine_in' ? $waiter : self::$users['cashier'], 'created_at' => $created, 'updated_at' => $completed,
                    'completed_at' => $cancelled ? null : $completed, 'cancel_reason' => $cancelled ? ['Customer left', 'Ordered by mistake', 'Long wait time'][mt_rand(0, 2)] : null,
                ], $lines, 'served');
                if ($cancelled) { DB::run("UPDATE kots SET status = 'cancelled' WHERE order_id = ?", [$oid]); continue; }

                // ---- bill ----
                $sub = round(array_sum(array_column($lines, 'line_total')), 2);
                $disc = 0; $dtype = null; $dval = 0; $coupon = null;
                $r = mt_rand(1, 100);
                if ($r <= 8) { $dtype = 'percent'; $dval = [5, 10, 15][mt_rand(0, 2)]; $disc = round($sub * $dval / 100, 2); }
                elseif ($r <= 11 && $sub >= 1000) { $dtype = 'coupon'; $coupon = 'FLAT100'; $disc = 100; }
                $pack = $type === 'dine_in' ? 0 : 20;
                $deliv = $type === 'delivery' ? 40 : 0;
                $taxable = round($sub - $disc + $pack + $deliv, 2);
                $tax = round($taxable * $rate / 100, 2);
                [$cg, $sg] = Helper::splitTax($tax);
                $gross = $taxable + $tax;
                $grand = round($gross);
                $mode = ['cash', 'upi', 'upi', 'upi', 'card', 'card'][mt_rand(0, 5)];
                $due = $cust && mt_rand(1, 100) <= 3 && $day > 0 ? $grand : 0;
                $refund = mt_rand(1, 300) === 1 ? round($grand * 0.2) : 0;
                $billCancelled = mt_rand(1, 250) === 1;
                $points = $cust ? (int) floor($grand / 100 * 5) : 0;
                $bid = DB::insert('bills', [
                    'bill_no' => Helper::nextNumber('bill', 'INV'), 'order_id' => $oid, 'customer_id' => $cust, 'order_type' => $type,
                    'subtotal' => $sub, 'discount_type' => $dtype, 'discount_value' => $dval, 'discount_amount' => $disc, 'coupon_code' => $coupon,
                    'service_charge' => 0, 'packaging_charge' => $pack, 'delivery_charge' => $deliv, 'taxable_amount' => $taxable, 'tax_rate' => $rate,
                    'cgst' => $cg, 'sgst' => $sg, 'tax_total' => $tax, 'round_off' => round($grand - $gross, 2), 'grand_total' => $grand,
                    'paid_amount' => $grand - $due, 'refund_amount' => $refund, 'due_amount' => $due,
                    'payment_status' => $billCancelled ? 'cancelled' : ($due ? 'unpaid' : ($refund ? 'paid' : 'paid')), 'status' => $billCancelled ? 'cancelled' : 'active',
                    'points_earned' => $billCancelled ? 0 : $points, 'points_redeemed' => 0,
                    'cancel_reason' => $billCancelled ? 'Wrong items billed — re-billed' : null, 'cancelled_by' => $billCancelled ? self::$users['manager'] : null, 'cancelled_at' => $billCancelled ? $completed : null,
                    'created_by' => self::$users['cashier'], 'created_at' => $completed, 'updated_at' => $completed,
                ]);
                if ($coupon) DB::run('UPDATE coupons SET used_count = used_count + 1 WHERE code = ?', [$coupon]);
                if ($grand - $due > 0) {
                    if ($mode === 'cash' && mt_rand(0, 6) === 0) {
                        $half = round($grand / 2);
                        DB::insert('bill_payments', ['bill_id' => $bid, 'mode' => 'cash', 'amount' => $half, 'kind' => 'payment', 'created_by' => self::$users['cashier'], 'created_at' => $completed]);
                        DB::insert('bill_payments', ['bill_id' => $bid, 'mode' => 'upi', 'amount' => $grand - $half, 'kind' => 'payment', 'created_by' => self::$users['cashier'], 'created_at' => $completed]);
                    } else {
                        DB::insert('bill_payments', ['bill_id' => $bid, 'mode' => $mode, 'amount' => $grand - $due, 'kind' => 'payment', 'created_by' => self::$users['cashier'], 'created_at' => $completed]);
                    }
                }
                if ($refund) DB::insert('bill_payments', ['bill_id' => $bid, 'mode' => 'cash', 'amount' => $refund, 'kind' => 'refund', 'reference' => 'Item was cold — partial refund', 'created_by' => self::$users['manager'], 'created_at' => $completed]);
                if ($billCancelled) DB::run("UPDATE orders SET status = 'cancelled', cancel_reason = 'Bill cancelled' WHERE id = ?", [$oid]);
                if ($cust && !$billCancelled) {
                    if ($points) DB::insert('loyalty_transactions', ['customer_id' => $cust, 'bill_id' => $bid, 'points' => $points, 'kind' => 'earn', 'note' => 'Earned on bill', 'created_at' => $completed]);
                    DB::run('UPDATE customers SET loyalty_points = loyalty_points + ?, total_spent = total_spent + ?, visits = visits + 1, last_visit_at = ? WHERE id = ?', [$points, $grand - $refund, $completed, $cust]);
                }
                // Feedback on some dine-in bills
                if ($type === 'dine_in' && mt_rand(1, 100) <= 6) {
                    $rt = [5, 5, 5, 4, 4, 4, 3, 5, 2][mt_rand(0, 8)];
                    $comments = [5 => ['Loved the butter chicken!', 'Great service by Amit', 'Perfect family dinner', 'Best dal makhani in town'], 4 => ['Good food, slightly slow service', 'Nice ambience', 'Naan could be softer'], 3 => ['Average experience', 'Food was okay, too spicy'], 2 => ['Waited 40 minutes for mains', 'Biryani was cold']];
                    $cm = $comments[$rt] ?? $comments[4];
                    DB::insert('feedback', ['customer_id' => $cust, 'order_id' => $oid, 'name' => $c['name'] ?? 'Guest', 'phone' => $c['phone'] ?? null, 'rating' => $rt, 'food_rating' => max(1, min(5, $rt + mt_rand(-1, 1))), 'service_rating' => max(1, min(5, $rt + mt_rand(-1, 0))), 'ambience_rating' => max(1, min(5, $rt + mt_rand(0, 1))), 'comment' => $cm[mt_rand(0, count($cm) - 1)], 'source' => mt_rand(0, 1) ? 'qr' : 'staff', 'created_at' => $completed]);
                }
            }
        }
        // A couple of redemptions to show loyalty use
        foreach (array_slice(self::$customers, 0, 3) as $cid) {
            $pts = (int) DB::val('SELECT loyalty_points FROM customers WHERE id = ?', [$cid]);
            if ($pts >= 60) {
                DB::insert('loyalty_transactions', ['customer_id' => $cid, 'points' => -50, 'kind' => 'redeem', 'note' => 'Redeemed on bill', 'created_at' => self::d(2, '20:30:00')]);
                DB::run('UPDATE customers SET loyalty_points = loyalty_points - 50 WHERE id = ?', [$cid]);
            }
        }
    }

    private static function expenses(): void
    {
        $cat = fn($n) => SalaryController::categoryId($n);
        $by = self::$users['manager'];
        for ($m = 1; $m >= 0; $m--) {
            $first = date('Y-m-01', strtotime("-$m months", strtotime(date('Y-m-01'))));
            $entries = [
                [$cat('Rent'), 'Shop rent', 85000, 1, 'bank', 'Prestige Properties'],
                [$cat('Electricity'), 'BESCOM electricity bill', mt_rand(21000, 26000), 6, 'upi', 'BESCOM'],
                [$cat('Water'), 'Water tanker & BWSSB', mt_rand(3500, 5000), 8, 'cash', 'BWSSB'],
                [$cat('Marketing'), 'Instagram ads', 6000, 10, 'card', 'Meta'],
                [$cat('Maintenance & Repairs'), 'Chimney cleaning & AC service', 4800, 15, 'cash', 'CoolCare Services'],
                [$cat('Packaging'), 'Takeaway containers & bags', mt_rand(5000, 7000), 12, 'upi', 'PackWell'],
            ];
            foreach ($entries as [$c, $t, $a, $d, $mode, $to]) {
                $date = date('Y-m-d', strtotime($first . ' +' . ($d - 1) . ' days'));
                if ($date > Helper::today()) continue;
                DB::insert('expenses', ['category_id' => $c, 'title' => $t . ' — ' . date('M Y', strtotime($first)), 'amount' => $a, 'expense_date' => $date, 'payment_mode' => $mode, 'paid_to' => $to, 'source' => 'manual', 'created_by' => $by, 'created_at' => "$date 11:00:00", 'updated_at' => "$date 11:00:00"]);
            }
        }
        for ($day = 44; $day >= 0; $day -= mt_rand(4, 7)) {
            $date = date('Y-m-d', strtotime("-$day days"));
            DB::insert('expenses', ['category_id' => $cat('Gas / LPG'), 'title' => 'Commercial LPG cylinder × 2', 'amount' => 3600, 'expense_date' => $date, 'payment_mode' => 'cash', 'paid_to' => 'Bharat Gas Agency', 'source' => 'manual', 'created_by' => $by, 'created_at' => "$date 09:30:00", 'updated_at' => "$date 09:30:00"]);
        }
        for ($day = 40; $day >= 0; $day -= mt_rand(2, 5)) {
            $date = date('Y-m-d', strtotime("-$day days"));
            DB::insert('expenses', ['category_id' => $cat('Miscellaneous'), 'title' => ['Cleaning supplies', 'Staff tea & snacks', 'Printer paper rolls', 'Pest control', 'Flowers for décor'][mt_rand(0, 4)], 'amount' => mt_rand(200, 1800), 'expense_date' => $date, 'payment_mode' => 'cash', 'source' => 'manual', 'created_by' => $by, 'created_at' => "$date 17:00:00", 'updated_at' => "$date 17:00:00"]);
        }
    }

    private static function attendanceAndPayroll(): void
    {
        $users = DB::all("SELECT id, base_salary, salary_type, name FROM users WHERE role <> 'admin'");
        for ($day = 45; $day >= 0; $day--) {
            $date = date('Y-m-d', strtotime("-$day days"));
            foreach ($users as $u) {
                if ($day === 0 && mt_rand(0, 3) === 0) continue;
                $r = mt_rand(1, 100);
                $st = $r <= 86 ? 'present' : ($r <= 91 ? 'off' : ($r <= 95 ? 'half_day' : ($r <= 98 ? 'leave' : 'absent')));
                DB::insert('attendance', ['user_id' => $u['id'], 'att_date' => $date, 'status' => $st, 'check_in' => $st === 'present' || $st === 'half_day' ? sprintf('%02d:%02d:00', mt_rand(8, 15), mt_rand(0, 59)) : null, 'check_out' => $day > 0 && $st === 'present' ? sprintf('%02d:%02d:00', mt_rand(17, 23), mt_rand(0, 59)) : null, 'marked_by' => self::$users['manager'], 'created_at' => "$date 09:00:00", 'updated_at' => "$date 09:00:00"]);
            }
        }
        // Last month payroll — paid
        $month = date('Y-m', strtotime('first day of last month'));
        $days = (int) date('t', strtotime("$month-01"));
        $catId = SalaryController::categoryId('Staff Salaries');
        $payDate = date('Y-m-05');
        if ($payDate > Helper::today()) $payDate = Helper::today();
        foreach ($users as $u) {
            $absent = (float) DB::val("SELECT COALESCE(SUM(CASE WHEN status = 'absent' THEN 1 WHEN status = 'half_day' THEN 0.5 ELSE 0 END),0) FROM attendance WHERE user_id = ? AND att_date LIKE ?", [$u['id'], "$month%"]);
            $present = $days - $absent;
            $base = $u['salary_type'] === 'daily' ? round($u['base_salary'] * $present, 2) : (float) $u['base_salary'];
            $ded = $u['salary_type'] === 'daily' ? 0 : round($u['base_salary'] / $days * $absent, 2);
            $net = round($base - $ded, 2);
            $eid = DB::insert('expenses', ['category_id' => $catId, 'title' => 'Salary · ' . $u['name'] . ' · ' . date('M Y', strtotime("$month-01")), 'amount' => $net, 'expense_date' => $payDate, 'payment_mode' => 'bank', 'paid_to' => $u['name'], 'source' => 'salary', 'created_by' => self::$users['admin'], 'created_at' => "$payDate 12:00:00", 'updated_at' => "$payDate 12:00:00"]);
            $sid = DB::insert('salary_payments', ['user_id' => $u['id'], 'month' => $month, 'working_days' => $days, 'present_days' => $present, 'absent_days' => $absent, 'base_amount' => $base, 'bonus' => 0, 'deductions' => $ded, 'advance' => 0, 'net_amount' => $net, 'status' => 'paid', 'paid_on' => $payDate, 'payment_mode' => 'bank', 'expense_id' => $eid, 'created_at' => "$payDate 12:00:00", 'updated_at' => "$payDate 12:00:00"]);
            DB::update('expenses', ['source_id' => $sid], 'id = ?', [$eid]);
        }
    }

    private static function liveState(): void
    {
        $now = time();
        $w = self::$users;
        $mk = function (string $table, int $minsAgo, string $kot, int $guests, ?int $cust = null, string $source = 'pos') use ($now, $w) {
            $created = date('Y-m-d H:i:s', $now - $minsAgo * 60);
            $c = $cust ? DB::row('SELECT name, phone FROM customers WHERE id = ?', [$cust]) : null;
            $status = ['pending' => 'pending', 'new' => 'new', 'preparing' => 'preparing', 'ready' => 'ready', 'served' => 'served'][$kot];
            $id = self::createOrder([
                'order_no' => Helper::nextNumber('order', 'ORD'), 'order_type' => 'dine_in', 'source' => $source, 'table_id' => self::$tables[$table],
                'customer_id' => $cust, 'customer_name' => $c['name'] ?? null, 'customer_phone' => $c['phone'] ?? null,
                'guests' => $guests, 'status' => $status, 'waiter_id' => $source === 'qr' ? null : $w['waiter'], 'created_by' => $source === 'qr' ? null : $w['waiter'],
                'created_at' => $created, 'updated_at' => $created,
            ], self::lines($guests), $kot);
            if ($source === 'qr') DB::run('UPDATE kots SET created_by = NULL WHERE order_id = ?', [$id]);
            DB::update('dining_tables', ['status' => 'occupied'], 'id = ?', [self::$tables[$table]]);
            return $id;
        };
        $mk('T3', 48, 'served', 4, self::$customers[4]);
        $o = $mk('T6', 26, 'ready', 5);
        // second KOT still cooking on T6
        $lines = self::lines(2);
        $k = DB::insert('kots', ['order_id' => $o, 'kot_no' => 2, 'status' => 'preparing', 'created_by' => $w['waiter'], 'created_at' => date('Y-m-d H:i:s', $now - 9 * 60), 'started_at' => date('Y-m-d H:i:s', $now - 7 * 60)]);
        foreach ($lines as $l) DB::insert('order_items', $l + ['order_id' => $o, 'kot_id' => $k, 'status' => 'active', 'created_at' => date('Y-m-d H:i:s', $now - 9 * 60)]);
        DB::update('orders', ['status' => 'preparing', 'subtotal' => (float) DB::val("SELECT SUM(line_total) FROM order_items WHERE order_id = ? AND status = 'active'", [$o])], 'id = ?', [$o]);
        $mk('R1', 14, 'preparing', 2, self::$customers[9]);
        $mk('T1', 4, 'new', 2);
        $mk('R3', 2, 'pending', 2, null, 'qr');
        // A takeaway being prepared
        $created = date('Y-m-d H:i:s', $now - 11 * 60);
        self::createOrder(['order_no' => Helper::nextNumber('order', 'ORD'), 'order_type' => 'takeaway', 'source' => 'pos', 'table_id' => null, 'customer_name' => 'Walk-in', 'customer_phone' => null, 'guests' => 1, 'status' => 'preparing', 'waiter_id' => $w['cashier'], 'created_by' => $w['cashier'], 'created_at' => $created, 'updated_at' => $created], self::lines(2), 'preparing');
        DB::update('dining_tables', ['status' => 'cleaning'], 'id = ?', [self::$tables['T4']]);

        // Reservations
        $now2 = Helper::now();
        foreach ([['P1', 'Kavya Iyer', 10, '+2 hours', 'Birthday dinner — cake at 9pm'], ['T8', 'Rohan Gupta', 7, '+3 hours', 'Office team'], ['R4', 'Sneha Reddy', 5, '+1 day 13:00', ''], ['T5', 'Varun Rao', 4, '+1 day 20:30', 'Anniversary — corner table']] as [$t, $n, $p, $when, $note]) {
            DB::insert('reservations', ['table_id' => self::$tables[$t], 'name' => $n, 'phone' => '98' . mt_rand(10000000, 99999999), 'party_size' => $p, 'reserved_for' => date('Y-m-d H:i:00', strtotime($when)), 'status' => 'booked', 'note' => $note ?: null, 'created_by' => self::$users['manager'], 'created_at' => $now2, 'updated_at' => $now2]);
        }
        // Cash register open since morning
        $open = date('Y-m-d') . ' 09:00:00';
        if (strtotime($open) > $now) $open = date('Y-m-d H:i:s', $now - 600);
        $rid = DB::insert('cash_registers', ['opened_by' => self::$users['cashier'], 'opened_at' => $open, 'opening_cash' => 3000, 'status' => 'open']);
        DB::insert('cash_movements', ['register_id' => $rid, 'type' => 'out', 'amount' => 500, 'reason' => 'Vegetable top-up purchase', 'created_by' => self::$users['cashier'], 'created_at' => $open]);
        // Previous day closed session
        $y = date('Y-m-d', strtotime('-1 day'));
        $cs = AppMeta::cashCollected("$y 09:00:00", "$y 23:30:00");
        DB::insert('cash_registers', ['opened_by' => self::$users['cashier'], 'opened_at' => "$y 09:00:00", 'opening_cash' => 3000, 'closed_by' => self::$users['manager'], 'closed_at' => "$y 23:30:00", 'cash_sales' => $cs, 'expected_cash' => 3000 + $cs, 'counted_cash' => 3000 + $cs - 40, 'difference' => -40, 'status' => 'closed']);
        // Some activity
        foreach ([['login', 'Auth', 'Signed in', 'cashier'], ['bill_created', 'Bill', '₹1,240.00', 'cashier'], ['stock_wastage', 'Stock', 'Tomato −1.5 kg', 'chef'], ['marked_out_of_stock', 'Menu item', 'Fish Amritsari', 'chef'], ['updated', 'Settings', '', 'admin']] as $i => [$a, $e, $d, $u]) {
            DB::insert('activity_logs', ['user_id' => self::$users[$u], 'action' => $a, 'entity' => $e, 'details' => $d, 'ip' => '192.168.1.' . (20 + $i), 'created_at' => date('Y-m-d H:i:s', $now - (60 - $i * 10) * 60)]);
        }
    }
}
