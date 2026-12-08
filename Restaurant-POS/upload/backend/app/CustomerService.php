<?php
class CustomerService
{
    public static function normalizePhone(?string $phone): ?string
    {
        $p = preg_replace('/[^\d+]/', '', (string) $phone);
        if ($p === '') return null;
        if (preg_match('/^(\+?91)?(\d{10})$/', $p, $m)) return $m[2];
        return $p;
    }

    /** Return the customer id for a phone, creating the customer when new. */
    public static function findOrCreate(string $name, ?string $phone): ?int
    {
        $phone = self::normalizePhone($phone);
        if (!$phone) return null;
        $id = DB::val('SELECT id FROM customers WHERE phone = ?', [$phone]);
        if ($id) {
            if ($name !== '' && DB::val('SELECT name FROM customers WHERE id = ?', [$id]) === 'Guest') {
                DB::update('customers', ['name' => $name], 'id = ?', [$id]);
            }
            return (int) $id;
        }
        return DB::insert('customers', [
            'name' => $name !== '' ? $name : 'Guest', 'phone' => $phone,
            'created_at' => Helper::now(), 'updated_at' => Helper::now(),
        ]);
    }

    public static function addPoints(int $customerId, int $points, string $kind, ?int $billId, string $note = ''): void
    {
        if ($points === 0) return;
        DB::insert('loyalty_transactions', [
            'customer_id' => $customerId, 'bill_id' => $billId, 'points' => $points, 'kind' => $kind,
            'note' => $note, 'created_by' => Auth::tryId(), 'created_at' => Helper::now(),
        ]);
        DB::run('UPDATE customers SET loyalty_points = loyalty_points + ? WHERE id = ?', [$points, $customerId]);
    }
}
