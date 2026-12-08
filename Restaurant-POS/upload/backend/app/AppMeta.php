<?php
/**
 * Product identity, permissions, roles and default settings — Restaurant edition.
 * White-label: change PRODUCT_NAME / defaults here, branding is changed from Settings.
 */
class AppMeta
{
    public const PRODUCT_KEY = 'restaurant_pos';
    public const PRODUCT_NAME = 'Restaurant POS';
    public const VERSION = '1.0.0';
    public const DEFAULT_DB_NAME = 'restaurant_pos';
    public const DEFAULT_DB_USER = 'restaurant_user';
    public const DEFAULT_ADMIN_PASSWORD = 'Resto@123';

    public const PERMISSIONS = [
        'dashboard'   => 'Dashboard',
        'pos'         => 'POS — take orders',
        'billing'     => 'Billing & payments',
        'orders'      => 'Orders & KOT',
        'kitchen'     => 'Kitchen display',
        'tables'      => 'Tables & reservations',
        'menu'        => 'Menu management',
        'inventory'   => 'Inventory & purchases',
        'customers'   => 'Customers, loyalty & feedback',
        'reports'     => 'Reports & analytics',
        'finance'     => 'Expenses & cash register',
        'staff'       => 'Staff & payroll',
        'attendance'  => 'Attendance',
        'discount'    => 'Give discounts / coupons',
        'bill_cancel' => 'Cancel & refund bills',
        'settings'    => 'Settings',
    ];

    public const ROLES = [
        'admin'   => ['label' => 'Administrator', 'permissions' => []],
        'manager' => ['label' => 'Manager', 'permissions' => ['dashboard', 'pos', 'billing', 'orders', 'kitchen', 'tables', 'menu', 'inventory', 'customers', 'reports', 'finance', 'attendance', 'discount', 'bill_cancel']],
        'cashier' => ['label' => 'Cashier', 'permissions' => ['pos', 'billing', 'orders', 'tables', 'customers', 'discount']],
        'waiter'  => ['label' => 'Waiter / Captain', 'permissions' => ['pos', 'orders', 'tables']],
        'chef'    => ['label' => 'Chef / Kitchen', 'permissions' => ['kitchen']],
    ];

    public const SETTING_KEYS = [
        'gst_enabled', 'gst_rate', 'prices_include_tax', 'service_charge_rate', 'packaging_charge',
        'delivery_charge', 'round_off', 'bill_prefix', 'order_prefix', 'purchase_prefix',
        'paper_size', 'print_logo', 'auto_print_kot', 'auto_print_bill', 'bill_header_note', 'fssai_no',
        'loyalty_enabled', 'loyalty_points_per_100', 'loyalty_point_value', 'loyalty_min_redeem',
        'qr_ordering_enabled', 'qr_require_approval', 'qr_welcome_text', 'public_url',
        'kds_alert_minutes', 'low_stock_alert', 'upi_id',
    ];

    public const DEFAULT_SETTINGS = [
        'business_name' => 'The Saffron Table',
        'business_tagline' => 'Run billing, kitchen, tables, stock and staff from one screen.',
        'brand_color' => '#B5452A',
        'currency_symbol' => '₹',
        'address' => '12, MG Road, Indiranagar, Bengaluru 560038',
        'phone' => '+91 98450 12345',
        'email' => 'hello@saffrontable.in',
        'gstin' => '29ABCDE1234F1Z5',
        'website' => '',
        'footer_note' => 'Thank you for dining with us!',
        'demo_mode' => '0',
        'gst_enabled' => '1', 'gst_rate' => '5', 'prices_include_tax' => '0',
        'service_charge_rate' => '0', 'packaging_charge' => '20', 'delivery_charge' => '40', 'round_off' => '1',
        'bill_prefix' => 'INV', 'order_prefix' => 'ORD', 'purchase_prefix' => 'PUR',
        'paper_size' => '80mm', 'print_logo' => '1', 'auto_print_kot' => '0', 'auto_print_bill' => '0',
        'bill_header_note' => '', 'fssai_no' => '',
        'loyalty_enabled' => '1', 'loyalty_points_per_100' => '5', 'loyalty_point_value' => '1', 'loyalty_min_redeem' => '50',
        'qr_ordering_enabled' => '1', 'qr_require_approval' => '1',
        'qr_welcome_text' => 'Browse the menu and order right from your table.', 'public_url' => '',
        'kds_alert_minutes' => '15', 'low_stock_alert' => '1', 'upi_id' => '',
    ];

    public const DEFAULT_EXPENSE_CATEGORIES = [
        'Raw Material Purchase', 'Staff Salaries', 'Rent', 'Electricity', 'Water', 'Gas / LPG',
        'Maintenance & Repairs', 'Marketing', 'Packaging', 'Miscellaneous',
    ];

    public const UPLOAD_FOLDERS = ['menu', 'branding', 'misc'];

    /** Cash collected between two datetimes (used by the cash register). */
    public static function cashCollected(string $from, string $to): float
    {
        return (float) DB::val(
            "SELECT COALESCE(SUM(CASE WHEN p.kind = 'refund' THEN -p.amount ELSE p.amount END), 0)
             FROM bill_payments p JOIN bills b ON b.id = p.bill_id
             WHERE p.mode = 'cash' AND b.status = 'active' AND p.created_at >= ? AND p.created_at <= ?",
            [$from, $to]
        );
    }
}
