<?php
/**
 * Product identity, permissions, roles and default settings — Hotel / Guest House edition.
 */
class AppMeta
{
    public const PRODUCT_KEY = 'hotel_pms';
    public const PRODUCT_NAME = 'Hotel PMS';
    public const VERSION = '1.0.0';
    public const DEFAULT_DB_NAME = 'hotel_pms';
    public const DEFAULT_DB_USER = 'hotel_user';
    public const DEFAULT_ADMIN_PASSWORD = 'Hotel@123';

    public const PERMISSIONS = [
        'dashboard'    => 'Dashboard',
        'frontdesk'    => 'Front desk — check-in / check-out',
        'bookings'     => 'Bookings & reservations',
        'guests'       => 'Guest records',
        'guest_flag'   => 'Flag / blacklist guests',
        'rooms'        => 'Rooms & room types',
        'housekeeping' => 'Housekeeping & maintenance',
        'billing'      => 'Billing, payments & invoices',
        'services'     => 'Services catalogue',
        'refunds'      => 'Refunds & invoice cancellation',
        'reports'      => 'Reports & analytics',
        'finance'      => 'Expenses, vendors & cash',
        'staff'        => 'Staff & payroll',
        'attendance'   => 'Attendance',
        'settings'     => 'Settings',
    ];

    public const ROLES = [
        'admin'        => ['label' => 'Administrator', 'permissions' => []],
        'manager'      => ['label' => 'Manager', 'permissions' => ['dashboard', 'frontdesk', 'bookings', 'guests', 'guest_flag', 'rooms', 'housekeeping', 'billing', 'services', 'refunds', 'reports', 'finance', 'attendance']],
        'receptionist' => ['label' => 'Receptionist', 'permissions' => ['dashboard', 'frontdesk', 'bookings', 'guests', 'billing', 'housekeeping']],
        'housekeeping' => ['label' => 'Housekeeping', 'permissions' => ['housekeeping']],
        'accountant'   => ['label' => 'Accountant', 'permissions' => ['billing', 'reports', 'finance']],
    ];

    public const SETTING_KEYS = [
        'check_in_time', 'check_out_time', 'room_gst_slabs', 'service_gst_default', 'gst_enabled', 'round_off',
        'early_checkin_charge_pct', 'late_checkout_charge_pct', 'cancellation_policy', 'cancellation_charge_pct',
        'invoice_prefix', 'booking_prefix', 'advance_required_pct', 'invoice_terms', 'upi_id',
        'auto_dirty_on_checkout', 'property_type', 'total_floors', 'sac_code', 'id_required',
    ];

    public const DEFAULT_SETTINGS = [
        'business_name' => 'Kesar Residency',
        'business_tagline' => 'Bookings, front desk, housekeeping and billing for your property — in one place.',
        'brand_color' => '#1F5F5B',
        'currency_symbol' => '₹',
        'address' => 'Near Clock Tower, Mall Road, Dehradun, Uttarakhand 248001',
        'phone' => '+91 98370 45678',
        'email' => 'stay@kesarresidency.in',
        'gstin' => '05ABCDE1234F1Z2',
        'website' => '',
        'footer_note' => 'Thank you for staying with us. Have a safe journey!',
        'demo_mode' => '0',
        'property_type' => 'Guest House',
        'check_in_time' => '12:00', 'check_out_time' => '11:00',
        'gst_enabled' => '1',
        'room_gst_slabs' => '[{"upto":7500,"rate":5},{"upto":null,"rate":18}]',
        'service_gst_default' => '5', 'round_off' => '1',
        'early_checkin_charge_pct' => '50', 'late_checkout_charge_pct' => '50',
        'cancellation_policy' => 'Free cancellation up to 24 hours before check-in. Later cancellations are charged one night.',
        'cancellation_charge_pct' => '100',
        'invoice_prefix' => 'INV', 'booking_prefix' => 'BK', 'advance_required_pct' => '30',
        'invoice_terms' => 'Check-in 12:00 PM · Check-out 11:00 AM. Valid photo ID required for all guests.',
        'upi_id' => '', 'auto_dirty_on_checkout' => '1', 'total_floors' => '3', 'sac_code' => '996311', 'id_required' => '1',
    ];

    public const DEFAULT_EXPENSE_CATEGORIES = [
        'Staff Salaries', 'Electricity', 'Water', 'Maintenance & Repairs', 'Laundry', 'Housekeeping Supplies',
        'Guest Amenities', 'Kitchen & Food', 'Rent / Lease', 'Internet & Cable', 'Marketing & OTA Commission', 'Miscellaneous',
    ];

    public const UPLOAD_FOLDERS = ['rooms', 'guests', 'branding', 'misc'];

    /** Cash received between two datetimes (cash register). */
    public static function cashCollected(string $from, string $to): float
    {
        return (float) DB::val(
            "SELECT COALESCE(SUM(CASE WHEN kind = 'refund' THEN -amount ELSE amount END), 0)
             FROM payments WHERE mode = 'cash' AND paid_at >= ? AND paid_at <= ?",
            [$from, $to]
        );
    }
}
