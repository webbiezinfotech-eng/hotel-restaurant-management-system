<?php
/**
 * Menu items with variants (Half/Full, S/M/L), add-ons and recipe.
 */
class MenuController
{
    private function attach(array $items): array
    {
        if (!$items) return [];
        $ids = array_column($items, 'id');
        $vars = DB::all('SELECT * FROM item_variants WHERE item_id IN ' . DB::in($ids) . ' ORDER BY sort_order, id', $ids);
        $adds = DB::all('SELECT * FROM item_addons WHERE item_id IN ' . DB::in($ids) . ' ORDER BY sort_order, id', $ids);
        $V = $A = [];
        foreach ($vars as $v) $V[$v['item_id']][] = $v;
        foreach ($adds as $a) $A[$a['item_id']][] = $a;
        foreach ($items as &$i) {
            $i['variants'] = $V[$i['id']] ?? [];
            $i['addons'] = $A[$i['id']] ?? [];
        }
        return $items;
    }

    public function index(Request $req): void
    {
        $where = ['i.is_active = 1'];
        $p = [];
        if ($c = $req->query('category_id')) { $where[] = 'i.category_id = ?'; $p[] = (int) $c; }
        if ($q = $req->query('q')) { $where[] = '(i.name LIKE ? OR i.short_code LIKE ?)'; array_push($p, "%$q%", "%$q%"); }
        if ($t = $req->query('food_type')) { $where[] = 'i.food_type = ?'; $p[] = $t; }
        if ($req->query('available') === '1') $where[] = 'i.is_available = 1';
        if ($req->query('available') === '0') $where[] = 'i.is_available = 0';
        $rows = DB::all(
            'SELECT i.*, c.name AS category_name,
                    (SELECT COUNT(*) FROM recipes r WHERE r.item_id = i.id) AS recipe_count
             FROM menu_items i JOIN menu_categories c ON c.id = i.category_id
             WHERE ' . implode(' AND ', $where) . ' ORDER BY c.sort_order, c.name, i.sort_order, i.name',
            $p
        );
        Response::ok($this->attach($rows));
    }

    /** Everything the POS screen needs in one call. */
    public function posMenu(Request $req): void
    {
        $cats = DB::all('SELECT id, name FROM menu_categories WHERE is_active = 1 ORDER BY sort_order, name');
        $items = DB::all(
            'SELECT i.id, i.category_id, i.name, i.short_code, i.price, i.food_type, i.image, i.is_available, i.is_featured
             FROM menu_items i JOIN menu_categories c ON c.id = i.category_id
             WHERE i.is_active = 1 AND c.is_active = 1 ORDER BY i.sort_order, i.name'
        );
        Response::ok(['categories' => $cats, 'items' => $this->attach($items)]);
    }

    public function show(Request $req, string $id): void
    {
        $i = DB::row('SELECT i.*, c.name AS category_name FROM menu_items i JOIN menu_categories c ON c.id = i.category_id WHERE i.id = ?', [(int) $id]);
        if (!$i) Response::notFound('Menu item');
        $i = $this->attach([$i])[0];
        $i['recipe'] = DB::all('SELECT r.*, g.name AS ingredient_name, g.unit, g.cost_per_unit FROM recipes r JOIN ingredients g ON g.id = r.ingredient_id WHERE r.item_id = ? ORDER BY g.name', [(int) $id]);
        $i['food_cost'] = round(array_sum(array_map(fn($r) => (float) $r['qty'] * (float) $r['cost_per_unit'], $i['recipe'])), 2);
        Response::ok($i);
    }

    private function rules(): array
    {
        return [
            'category_id' => 'int|required', 'name' => 'string|required|max:120', 'short_code' => 'string|max:20',
            'description' => 'text|max:500', 'price' => 'money|required|min:0', 'cost_price' => 'money|min:0',
            'food_type' => 'enum:veg,nonveg,egg', 'image' => 'string|max:255', 'is_available' => 'bool',
            'is_featured' => 'bool', 'spice_level' => 'int|zero|min:0|max:3', 'prep_minutes' => 'int|zero|min:0|max:240',
            'sort_order' => 'int|zero',
        ];
    }

    public function store(Request $req): void
    {
        $d = Validator::clean($req->all(), $this->rules());
        if (!DB::val('SELECT COUNT(*) FROM menu_categories WHERE id = ?', [$d['category_id']])) Response::error('Choose a valid category.', 422);
        $d['is_available'] = $req->has('is_available') ? $d['is_available'] : 1;
        $d['is_active'] = 1;
        $d['created_at'] = $d['updated_at'] = Helper::now();
        $id = DB::tx(function () use ($d, $req) {
            $id = DB::insert('menu_items', $d);
            $this->saveChildren($id, $req);
            return $id;
        });
        Helper::log('created', 'Menu item', $id, $d['name']);
        $this->show($req, (string) $id);
    }

    public function update(Request $req, string $id): void
    {
        $id = (int) $id;
        if (!DB::val('SELECT COUNT(*) FROM menu_items WHERE id = ? AND is_active = 1', [$id])) Response::notFound('Menu item');
        $d = Validator::clean($req->all(), $this->rules(), true);
        $d['updated_at'] = Helper::now();
        DB::tx(function () use ($id, $d, $req) {
            DB::update('menu_items', $d, 'id = ?', [$id]);
            $this->saveChildren($id, $req);
        });
        Helper::log('updated', 'Menu item', $id, $d['name'] ?? '');
        $this->show($req, (string) $id);
    }

    private function saveChildren(int $id, Request $req): void
    {
        if ($req->has('variants')) {
            DB::delete('item_variants', 'item_id = ?', [$id]);
            foreach ((array) $req->input('variants') as $i => $v) {
                $name = trim((string) ($v['name'] ?? ''));
                if ($name === '') continue;
                DB::insert('item_variants', [
                    'item_id' => $id, 'name' => mb_substr($name, 0, 60), 'price' => round(max(0, (float) ($v['price'] ?? 0)), 2),
                    'recipe_factor' => max(0.01, (float) ($v['recipe_factor'] ?? 1) ?: 1), 'sort_order' => $i,
                ]);
            }
        }
        if ($req->has('addons')) {
            DB::delete('item_addons', 'item_id = ?', [$id]);
            foreach ((array) $req->input('addons') as $i => $a) {
                $name = trim((string) ($a['name'] ?? ''));
                if ($name === '') continue;
                DB::insert('item_addons', ['item_id' => $id, 'name' => mb_substr($name, 0, 60), 'price' => round(max(0, (float) ($a['price'] ?? 0)), 2), 'sort_order' => $i]);
            }
        }
        if ($req->has('recipe')) {
            DB::delete('recipes', 'item_id = ?', [$id]);
            $seen = [];
            foreach ((array) $req->input('recipe') as $r) {
                $ing = (int) ($r['ingredient_id'] ?? 0);
                $qty = round((float) ($r['qty'] ?? 0), 3);
                if (!$ing || $qty <= 0 || isset($seen[$ing])) continue;
                $seen[$ing] = true;
                DB::insert('recipes', ['item_id' => $id, 'ingredient_id' => $ing, 'qty' => $qty]);
            }
        }
    }

    public function toggle(Request $req, string $id): void
    {
        $i = DB::row('SELECT id, name, is_available FROM menu_items WHERE id = ?', [(int) $id]);
        if (!$i) Response::notFound('Menu item');
        $new = $req->has('is_available') ? ((int) $req->input('is_available') ? 1 : 0) : ((int) $i['is_available'] ? 0 : 1);
        DB::update('menu_items', ['is_available' => $new, 'updated_at' => Helper::now()], 'id = ?', [(int) $id]);
        Helper::log($new ? 'marked_available' : 'marked_out_of_stock', 'Menu item', (int) $id, $i['name']);
        Response::ok(['is_available' => $new], $new ? "{$i['name']} is available again." : "{$i['name']} marked out of stock.");
    }

    public function destroy(Request $req, string $id): void
    {
        $i = DB::row('SELECT id, name FROM menu_items WHERE id = ?', [(int) $id]);
        if (!$i) Response::notFound('Menu item');
        DB::update('menu_items', ['is_active' => 0, 'updated_at' => Helper::now()], 'id = ?', [(int) $id]);
        Helper::log('deleted', 'Menu item', (int) $id, $i['name']);
        Response::ok(null, 'Item removed from menu.');
    }
}
