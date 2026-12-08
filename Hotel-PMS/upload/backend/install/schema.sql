-- ============================================================
--  Core tables (staff, settings, attendance, payroll, finance)
-- ============================================================

CREATE TABLE IF NOT EXISTS users (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(100) NOT NULL,
  username VARCHAR(50) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role VARCHAR(30) NOT NULL DEFAULT 'staff',
  permissions TEXT NULL,
  phone VARCHAR(20) NULL,
  email VARCHAR(120) NULL,
  address VARCHAR(500) NULL,
  designation VARCHAR(80) NULL,
  shift_id INT UNSIGNED NULL,
  salary_type VARCHAR(10) NOT NULL DEFAULT 'monthly',
  base_salary DECIMAL(12,2) NOT NULL DEFAULT 0,
  joining_date DATE NULL,
  emergency_contact VARCHAR(120) NULL,
  id_proof VARCHAR(120) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  last_login_at DATETIME NULL,
  created_at DATETIME NULL,
  updated_at DATETIME NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_username (username)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS settings (
  skey VARCHAR(80) NOT NULL,
  svalue TEXT NULL,
  PRIMARY KEY (skey)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS login_attempts (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  username VARCHAR(50) NOT NULL,
  ip VARCHAR(45) NULL,
  created_at DATETIME NOT NULL,
  PRIMARY KEY (id),
  KEY idx_login_attempts_user (username, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS activity_logs (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id INT UNSIGNED NULL,
  action VARCHAR(60) NOT NULL,
  entity VARCHAR(60) NULL,
  entity_id INT UNSIGNED NULL,
  details VARCHAR(500) NULL,
  ip VARCHAR(45) NULL,
  created_at DATETIME NOT NULL,
  PRIMARY KEY (id),
  KEY idx_activity_user (user_id),
  KEY idx_activity_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS shifts (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(60) NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NULL,
  updated_at DATETIME NULL,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS attendance (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id INT UNSIGNED NOT NULL,
  att_date DATE NOT NULL,
  status VARCHAR(12) NOT NULL DEFAULT 'present',
  check_in TIME NULL,
  check_out TIME NULL,
  note VARCHAR(200) NULL,
  marked_by INT UNSIGNED NULL,
  created_at DATETIME NULL,
  updated_at DATETIME NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_attendance_user_date (user_id, att_date),
  KEY idx_attendance_date (att_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS salary_payments (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id INT UNSIGNED NOT NULL,
  month CHAR(7) NOT NULL,
  working_days DECIMAL(5,1) NOT NULL DEFAULT 0,
  present_days DECIMAL(5,1) NOT NULL DEFAULT 0,
  absent_days DECIMAL(5,1) NOT NULL DEFAULT 0,
  base_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
  bonus DECIMAL(12,2) NOT NULL DEFAULT 0,
  deductions DECIMAL(12,2) NOT NULL DEFAULT 0,
  advance DECIMAL(12,2) NOT NULL DEFAULT 0,
  net_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
  status VARCHAR(10) NOT NULL DEFAULT 'pending',
  paid_on DATE NULL,
  payment_mode VARCHAR(10) NULL,
  expense_id INT UNSIGNED NULL,
  note VARCHAR(300) NULL,
  created_at DATETIME NULL,
  updated_at DATETIME NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_salary_user_month (user_id, month)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS expense_categories (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(80) NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NULL,
  updated_at DATETIME NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_expense_categories_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS expenses (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  category_id INT UNSIGNED NOT NULL,
  title VARCHAR(150) NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  expense_date DATE NOT NULL,
  payment_mode VARCHAR(10) NOT NULL DEFAULT 'cash',
  paid_to VARCHAR(120) NULL,
  reference VARCHAR(80) NULL,
  note VARCHAR(500) NULL,
  source VARCHAR(20) NOT NULL DEFAULT 'manual',
  source_id INT UNSIGNED NULL,
  created_by INT UNSIGNED NULL,
  created_at DATETIME NULL,
  updated_at DATETIME NULL,
  PRIMARY KEY (id),
  KEY idx_expenses_date (expense_date),
  KEY idx_expenses_category (category_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS cash_registers (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  opened_by INT UNSIGNED NULL,
  opened_at DATETIME NOT NULL,
  opening_cash DECIMAL(12,2) NOT NULL DEFAULT 0,
  closed_by INT UNSIGNED NULL,
  closed_at DATETIME NULL,
  cash_sales DECIMAL(12,2) NOT NULL DEFAULT 0,
  pay_in DECIMAL(12,2) NOT NULL DEFAULT 0,
  pay_out DECIMAL(12,2) NOT NULL DEFAULT 0,
  cash_expenses DECIMAL(12,2) NOT NULL DEFAULT 0,
  expected_cash DECIMAL(12,2) NOT NULL DEFAULT 0,
  counted_cash DECIMAL(12,2) NULL,
  difference DECIMAL(12,2) NULL,
  status VARCHAR(10) NOT NULL DEFAULT 'open',
  note VARCHAR(500) NULL,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS cash_movements (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  register_id INT UNSIGNED NOT NULL,
  type VARCHAR(5) NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  reason VARCHAR(200) NULL,
  created_by INT UNSIGNED NULL,
  created_at DATETIME NOT NULL,
  PRIMARY KEY (id),
  KEY idx_cash_movements_register (register_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
-- ============================================================
--  Hotel / Guest House tables
-- ============================================================

CREATE TABLE IF NOT EXISTS room_types (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(60) NOT NULL,
  description VARCHAR(500) NULL,
  base_rate DECIMAL(10,2) NOT NULL DEFAULT 0,
  max_adults INT NOT NULL DEFAULT 2,
  max_children INT NOT NULL DEFAULT 1,
  extra_adult_rate DECIMAL(10,2) NOT NULL DEFAULT 0,
  extra_child_rate DECIMAL(10,2) NOT NULL DEFAULT 0,
  amenities VARCHAR(500) NULL,
  sort_order INT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NULL,
  updated_at DATETIME NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_room_types_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS rooms (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  room_no VARCHAR(20) NOT NULL,
  floor VARCHAR(20) NOT NULL DEFAULT 'Ground',
  room_type_id INT UNSIGNED NOT NULL,
  rate DECIMAL(10,2) NULL,
  max_occupancy INT NOT NULL DEFAULT 2,
  is_ac TINYINT(1) NOT NULL DEFAULT 1,
  status VARCHAR(12) NOT NULL DEFAULT 'available',
  hk_status VARCHAR(12) NOT NULL DEFAULT 'clean',
  amenities VARCHAR(500) NULL,
  images TEXT NULL,
  notes VARCHAR(300) NULL,
  sort_order INT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NULL,
  updated_at DATETIME NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_rooms_no (room_no),
  KEY idx_rooms_type (room_type_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS guests (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(100) NOT NULL,
  phone VARCHAR(20) NULL,
  email VARCHAR(120) NULL,
  gender VARCHAR(10) NULL,
  dob DATE NULL,
  address VARCHAR(300) NULL,
  city VARCHAR(60) NULL,
  state VARCHAR(60) NULL,
  country VARCHAR(60) NULL DEFAULT 'India',
  nationality VARCHAR(60) NULL DEFAULT 'Indian',
  id_type VARCHAR(30) NULL,
  id_number VARCHAR(60) NULL,
  id_image VARCHAR(255) NULL,
  company VARCHAR(120) NULL,
  gstin VARCHAR(20) NULL,
  is_vip TINYINT(1) NOT NULL DEFAULT 0,
  is_blacklisted TINYINT(1) NOT NULL DEFAULT 0,
  blacklist_reason VARCHAR(300) NULL,
  notes VARCHAR(500) NULL,
  total_stays INT NOT NULL DEFAULT 0,
  total_nights INT NOT NULL DEFAULT 0,
  total_spent DECIMAL(12,2) NOT NULL DEFAULT 0,
  last_stay_at DATETIME NULL,
  created_at DATETIME NULL,
  updated_at DATETIME NULL,
  PRIMARY KEY (id),
  KEY idx_guests_phone (phone)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS bookings (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  booking_no VARCHAR(30) NOT NULL,
  guest_id INT UNSIGNED NOT NULL,
  room_id INT UNSIGNED NULL,
  room_type_id INT UNSIGNED NULL,
  source VARCHAR(15) NOT NULL DEFAULT 'walk_in',
  source_ref VARCHAR(80) NULL,
  status VARCHAR(12) NOT NULL DEFAULT 'confirmed',
  check_in_date DATE NOT NULL,
  check_out_date DATE NOT NULL,
  expected_arrival VARCHAR(10) NULL,
  actual_check_in DATETIME NULL,
  actual_check_out DATETIME NULL,
  adults INT NOT NULL DEFAULT 1,
  children INT NOT NULL DEFAULT 0,
  rate_per_night DECIMAL(10,2) NOT NULL DEFAULT 0,
  extra_adults INT NOT NULL DEFAULT 0,
  extra_adult_rate DECIMAL(10,2) NOT NULL DEFAULT 0,
  extra_children INT NOT NULL DEFAULT 0,
  extra_child_rate DECIMAL(10,2) NOT NULL DEFAULT 0,
  discount_amount DECIMAL(10,2) NOT NULL DEFAULT 0,
  meal_plan VARCHAR(10) NULL,
  special_requests VARCHAR(500) NULL,
  purpose VARCHAR(60) NULL,
  arriving_from VARCHAR(100) NULL,
  vehicle_no VARCHAR(30) NULL,
  cancel_reason VARCHAR(200) NULL,
  cancellation_charge DECIMAL(10,2) NOT NULL DEFAULT 0,
  cancelled_at DATETIME NULL,
  created_by INT UNSIGNED NULL,
  checked_in_by INT UNSIGNED NULL,
  checked_out_by INT UNSIGNED NULL,
  created_at DATETIME NOT NULL,
  updated_at DATETIME NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_bookings_no (booking_no),
  KEY idx_bookings_dates (check_in_date, check_out_date),
  KEY idx_bookings_status (status),
  KEY idx_bookings_room (room_id),
  KEY idx_bookings_guest (guest_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS booking_guests (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  booking_id INT UNSIGNED NOT NULL,
  name VARCHAR(100) NOT NULL,
  age INT NULL,
  gender VARCHAR(10) NULL,
  relation VARCHAR(40) NULL,
  id_type VARCHAR(30) NULL,
  id_number VARCHAR(60) NULL,
  PRIMARY KEY (id),
  KEY idx_booking_guests_booking (booking_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS services (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(100) NOT NULL,
  category VARCHAR(20) NOT NULL DEFAULT 'other',
  price DECIMAL(10,2) NOT NULL DEFAULT 0,
  unit VARCHAR(20) NOT NULL DEFAULT 'each',
  tax_rate DECIMAL(5,2) NOT NULL DEFAULT 5,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NULL,
  updated_at DATETIME NULL,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS folio_charges (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  booking_id INT UNSIGNED NOT NULL,
  service_id INT UNSIGNED NULL,
  category VARCHAR(20) NOT NULL DEFAULT 'other',
  description VARCHAR(200) NOT NULL,
  qty DECIMAL(8,2) NOT NULL DEFAULT 1,
  rate DECIMAL(10,2) NOT NULL DEFAULT 0,
  amount DECIMAL(12,2) NOT NULL DEFAULT 0,
  tax_rate DECIMAL(5,2) NOT NULL DEFAULT 0,
  tax_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
  charge_date DATE NOT NULL,
  is_void TINYINT(1) NOT NULL DEFAULT 0,
  void_reason VARCHAR(200) NULL,
  created_by INT UNSIGNED NULL,
  created_at DATETIME NOT NULL,
  PRIMARY KEY (id),
  KEY idx_folio_booking (booking_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS payments (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  booking_id INT UNSIGNED NOT NULL,
  kind VARCHAR(10) NOT NULL DEFAULT 'payment',
  mode VARCHAR(10) NOT NULL DEFAULT 'cash',
  amount DECIMAL(12,2) NOT NULL DEFAULT 0,
  reference VARCHAR(80) NULL,
  note VARCHAR(200) NULL,
  paid_at DATETIME NOT NULL,
  created_by INT UNSIGNED NULL,
  created_at DATETIME NOT NULL,
  PRIMARY KEY (id),
  KEY idx_payments_booking (booking_id),
  KEY idx_payments_paid (paid_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS invoices (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  invoice_no VARCHAR(30) NOT NULL,
  booking_id INT UNSIGNED NOT NULL,
  guest_id INT UNSIGNED NULL,
  nights INT NOT NULL DEFAULT 1,
  room_charges DECIMAL(12,2) NOT NULL DEFAULT 0,
  extra_person_charges DECIMAL(12,2) NOT NULL DEFAULT 0,
  service_charges DECIMAL(12,2) NOT NULL DEFAULT 0,
  discount DECIMAL(12,2) NOT NULL DEFAULT 0,
  room_tax_rate DECIMAL(5,2) NOT NULL DEFAULT 0,
  room_tax DECIMAL(12,2) NOT NULL DEFAULT 0,
  service_tax DECIMAL(12,2) NOT NULL DEFAULT 0,
  cgst DECIMAL(12,2) NOT NULL DEFAULT 0,
  sgst DECIMAL(12,2) NOT NULL DEFAULT 0,
  total_tax DECIMAL(12,2) NOT NULL DEFAULT 0,
  round_off DECIMAL(6,2) NOT NULL DEFAULT 0,
  grand_total DECIMAL(12,2) NOT NULL DEFAULT 0,
  paid DECIMAL(12,2) NOT NULL DEFAULT 0,
  balance DECIMAL(12,2) NOT NULL DEFAULT 0,
  status VARCHAR(10) NOT NULL DEFAULT 'final',
  created_by INT UNSIGNED NULL,
  created_at DATETIME NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_invoices_no (invoice_no),
  KEY idx_invoices_booking (booking_id),
  KEY idx_invoices_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS housekeeping_tasks (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  room_id INT UNSIGNED NOT NULL,
  task_type VARCHAR(20) NOT NULL DEFAULT 'cleaning',
  priority VARCHAR(10) NOT NULL DEFAULT 'normal',
  status VARCHAR(12) NOT NULL DEFAULT 'pending',
  assigned_to INT UNSIGNED NULL,
  notes VARCHAR(300) NULL,
  created_by INT UNSIGNED NULL,
  created_at DATETIME NOT NULL,
  started_at DATETIME NULL,
  completed_at DATETIME NULL,
  verified_by INT UNSIGNED NULL,
  verified_at DATETIME NULL,
  PRIMARY KEY (id),
  KEY idx_hk_room (room_id),
  KEY idx_hk_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS maintenance_requests (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  room_id INT UNSIGNED NULL,
  title VARCHAR(150) NOT NULL,
  description VARCHAR(500) NULL,
  priority VARCHAR(10) NOT NULL DEFAULT 'normal',
  status VARCHAR(12) NOT NULL DEFAULT 'open',
  assigned_to INT UNSIGNED NULL,
  reported_by INT UNSIGNED NULL,
  block_room TINYINT(1) NOT NULL DEFAULT 0,
  cost DECIMAL(10,2) NOT NULL DEFAULT 0,
  resolution VARCHAR(300) NULL,
  created_at DATETIME NOT NULL,
  updated_at DATETIME NULL,
  resolved_at DATETIME NULL,
  PRIMARY KEY (id),
  KEY idx_maint_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS linen_logs (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  item VARCHAR(40) NOT NULL,
  qty INT NOT NULL DEFAULT 0,
  direction VARCHAR(10) NOT NULL DEFAULT 'sent',
  vendor VARCHAR(100) NULL,
  room_id INT UNSIGNED NULL,
  log_date DATE NOT NULL,
  note VARCHAR(200) NULL,
  created_by INT UNSIGNED NULL,
  created_at DATETIME NULL,
  updated_at DATETIME NULL,
  PRIMARY KEY (id),
  KEY idx_linen_date (log_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS vendors (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(120) NOT NULL,
  category VARCHAR(60) NULL,
  contact_person VARCHAR(100) NULL,
  phone VARCHAR(20) NULL,
  email VARCHAR(120) NULL,
  gstin VARCHAR(20) NULL,
  address VARCHAR(300) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NULL,
  updated_at DATETIME NULL,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS vendor_bills (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  vendor_id INT UNSIGNED NOT NULL,
  bill_no VARCHAR(60) NULL,
  bill_date DATE NOT NULL,
  due_date DATE NULL,
  category_id INT UNSIGNED NULL,
  description VARCHAR(300) NULL,
  amount DECIMAL(12,2) NOT NULL DEFAULT 0,
  paid_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
  due_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
  status VARCHAR(10) NOT NULL DEFAULT 'unpaid',
  created_by INT UNSIGNED NULL,
  created_at DATETIME NULL,
  updated_at DATETIME NULL,
  PRIMARY KEY (id),
  KEY idx_vendor_bills_vendor (vendor_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS vendor_payments (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  vendor_id INT UNSIGNED NOT NULL,
  bill_id INT UNSIGNED NULL,
  amount DECIMAL(12,2) NOT NULL,
  mode VARCHAR(10) NOT NULL DEFAULT 'bank',
  paid_on DATE NOT NULL,
  reference VARCHAR(80) NULL,
  expense_id INT UNSIGNED NULL,
  created_by INT UNSIGNED NULL,
  created_at DATETIME NULL,
  PRIMARY KEY (id),
  KEY idx_vendor_payments_vendor (vendor_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
