<?php
/**
 * Routes shared by every product built on this core.
 * Permission keys used here must exist in AppMeta::PERMISSIONS:
 *   staff, attendance, finance, settings
 */
class CommonRoutes
{
    public static function register(Router $r): void
    {
        // Public
        $r->get('/health', 'SystemController@health', 'public');
        $r->post('/auth/login', 'AuthController@login', 'public');
        $r->get('/settings/public', 'SettingsController@publicSettings', 'public');

        // Session
        $r->get('/auth/me', 'AuthController@me');
        $r->post('/auth/logout', 'AuthController@logout');
        $r->post('/auth/change-password', 'AuthController@changePassword');
        $r->put('/auth/profile', 'AuthController@updateProfile');
        $r->get('/auth/meta', 'AuthController@meta');
        $r->post('/uploads', 'SettingsController@upload');

        // Settings & system
        $r->get('/settings', 'SettingsController@index', 'settings');
        $r->get('/settings/app', 'SettingsController@index');
        $r->put('/settings', 'SettingsController@update', 'settings');
        $r->post('/settings/logo', 'SettingsController@uploadLogo', 'settings');
        $r->get('/activity-logs', 'SystemController@activity', 'staff');
        $r->get('/backup/stats', 'SystemController@backupStats', 'admin');
        $r->get('/backup/export', 'SystemController@export', 'admin');
        $r->post('/backup/import', 'SystemController@import', 'admin');

        // Staff
        $r->get('/staff/lookup', 'UsersController@lookup');
        $r->get('/staff', 'UsersController@index', 'staff');
        $r->post('/staff', 'UsersController@store', 'staff');
        $r->get('/staff/{id}', 'UsersController@show', 'staff');
        $r->put('/staff/{id}', 'UsersController@update', 'staff');
        $r->resource('/shifts', 'shifts', ['staff', 'attendance'], 'staff');

        // Attendance
        $r->get('/attendance', 'AttendanceController@day', 'attendance');
        $r->post('/attendance', 'AttendanceController@save', 'attendance');
        $r->get('/attendance/month', 'AttendanceController@month', 'attendance');
        $r->get('/attendance/me', 'AttendanceController@myToday');
        $r->post('/attendance/clock', 'AttendanceController@clock');

        // Payroll
        $r->get('/salaries', 'SalaryController@index', 'staff');
        $r->post('/salaries/generate', 'SalaryController@generate', 'staff');
        $r->put('/salaries/{id}', 'SalaryController@update', 'staff');
        $r->post('/salaries/{id}/pay', 'SalaryController@pay', 'staff');
        $r->delete('/salaries/{id}', 'SalaryController@destroy', 'staff');

        // Finance
        $r->resource('/expense-categories', 'expense_categories', 'finance');
        $r->resource('/expenses', 'expenses', 'finance');
        $r->get('/cash-register/current', 'CashRegisterController@current', 'finance');
        $r->post('/cash-register/open', 'CashRegisterController@open', 'finance');
        $r->post('/cash-register/movement', 'CashRegisterController@movement', 'finance');
        $r->post('/cash-register/close', 'CashRegisterController@close', 'finance');
        $r->get('/cash-register/history', 'CashRegisterController@history', 'finance');
    }

    /** Resource definitions shared by every product (merged into app/resources.php). */
    public static function resources(): array
    {
        return [
            'shifts' => [
                'table' => 'shifts', 'label' => 'Shift', 'paginate' => false, 'order' => 'start_time',
                'fields' => [
                    'name' => 'string|required|max:60', 'start_time' => 'time|required',
                    'end_time' => 'time|required', 'is_active' => 'bool',
                ],
                'defaults' => ['is_active' => 1],
                'map' => function ($r) {
                    $r['staff_count'] = (int) DB::val('SELECT COUNT(*) FROM users WHERE shift_id = ? AND is_active = 1', [$r['id']]);
                    return $r;
                },
                'before_delete' => function ($row) {
                    DB::update('users', ['shift_id' => null], 'shift_id = ?', [$row['id']]);
                },
            ],
            'expense_categories' => [
                'table' => 'expense_categories', 'label' => 'Expense category', 'paginate' => false,
                'order' => 'name', 'unique' => ['name'], 'search' => ['name'],
                'fields' => ['name' => 'string|required|max:80', 'is_active' => 'bool'],
                'defaults' => ['is_active' => 1],
                'before_delete' => function ($row) {
                    if (DB::val('SELECT COUNT(*) FROM expenses WHERE category_id = ?', [$row['id']])) {
                        Response::error('This category has expenses. Deactivate it instead of deleting.', 422);
                    }
                },
            ],
            'expenses' => [
                'table' => 'expenses', 'alias' => 'e', 'label' => 'Expense',
                'select' => 'SELECT e.*, c.name AS category_name, u.name AS created_by_name FROM expenses e
                             LEFT JOIN expense_categories c ON c.id = e.category_id
                             LEFT JOIN users u ON u.id = e.created_by',
                'fields' => [
                    'category_id' => 'int|required', 'title' => 'string|required|max:150',
                    'amount' => 'money|required|min:0.01', 'expense_date' => 'date|required',
                    'payment_mode' => 'enum:cash,upi,card,bank,other', 'paid_to' => 'string|max:120',
                    'reference' => 'string|max:80', 'note' => 'text|max:500',
                ],
                'search' => ['e.title', 'e.paid_to', 'c.name', 'e.reference'],
                'filters' => ['category_id' => 'e.category_id', 'payment_mode' => 'e.payment_mode', 'source' => 'e.source'],
                'date_filter' => 'e.expense_date',
                'order' => 'e.expense_date DESC, e.id DESC',
                'summary' => 'COALESCE(SUM(amount),0) AS total_amount, COUNT(*) AS count',
                'defaults' => ['created_by' => fn() => Auth::id(), 'source' => 'manual'],
                'before_save' => function ($data, $existing) {
                    if ($existing && $existing['source'] !== 'manual') {
                        Response::error('This expense was created automatically (salary / purchase). Edit it from its source.', 422);
                    }
                    return $data;
                },
                'before_delete' => function ($row) {
                    if ($row['source'] !== 'manual') Response::error('This expense was created automatically and cannot be deleted here.', 422);
                },
            ],
        ];
    }
}
