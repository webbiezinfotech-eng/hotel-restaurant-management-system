/**
 * Restaurant edition — product identity, navigation, routes and settings sections.
 * White-label: business name / logo / colour come from Settings; change product wording here.
 */
import Dashboard from '../pages/Dashboard'
import POS from '../pages/POS'
import Tables from '../pages/Tables'
import Orders from '../pages/Orders'
import Kitchen from '../pages/Kitchen'
import Bills from '../pages/Bills'
import MenuItems from '../pages/MenuItems'
import Categories from '../pages/Categories'
import QrMenuAdmin from '../pages/QrMenuAdmin'
import PublicMenu from '../pages/PublicMenu'
import Stock from '../pages/Stock'
import Purchases from '../pages/Purchases'
import Suppliers from '../pages/Suppliers'
import Customers from '../pages/Customers'
import Feedback from '../pages/Feedback'
import Coupons from '../pages/Coupons'
import Reports from '../pages/Reports'
import Staff from '../pages/Staff'
import Attendance from '../pages/Attendance'
import Payroll from '../pages/Payroll'
import ActivityLog from '../pages/ActivityLog'
import Expenses from '../pages/Expenses'
import CashRegister from '../pages/CashRegister'
import Settings from '../pages/Settings'
import Backup from '../pages/Backup'

import { APP } from './meta'
export { APP }

export const NAV = [
  { to: '/dashboard', label: 'Dashboard', icon: 'dashboard', perm: 'dashboard' },
  { to: '/pos', label: 'POS / New order', icon: 'pos', perm: 'pos' },
  { to: '/tables', label: 'Tables', icon: 'table', perm: 'tables' },
  { to: '/orders', label: 'Running orders', icon: 'orders', perm: 'orders' },
  { to: '/kitchen', label: 'Kitchen display', icon: 'chef', perm: 'kitchen' },
  { to: '/bills', label: 'Bills', icon: 'receipt', perm: 'billing' },
  { group: 'Menu', items: [
    { to: '/menu/items', label: 'Menu items', icon: 'book', perm: 'menu' },
    { to: '/menu/categories', label: 'Categories', icon: 'layers', perm: 'menu' },
    { to: '/menu/qr', label: 'QR menu & ordering', icon: 'qr', perm: 'menu' },
  ] },
  { group: 'Inventory', items: [
    { to: '/inventory/stock', label: 'Stock', icon: 'box', perm: 'inventory' },
    { to: '/inventory/purchases', label: 'Purchases', icon: 'truck', perm: 'inventory' },
    { to: '/inventory/suppliers', label: 'Suppliers', icon: 'building', perm: 'inventory' },
  ] },
  { group: 'Customers', items: [
    { to: '/customers', label: 'Customers & loyalty', icon: 'users', perm: 'customers' },
    { to: '/feedback', label: 'Feedback', icon: 'star', perm: 'customers' },
    { to: '/coupons', label: 'Coupons', icon: 'tag', perm: 'customers' },
  ] },
  { to: '/reports', label: 'Reports', icon: 'chart', perm: 'reports' },
  { group: 'Staff', items: [
    { to: '/staff', label: 'Staff', icon: 'user', perm: 'staff' },
    { to: '/attendance', label: 'Attendance & shifts', icon: 'userCheck', perm: 'attendance' },
    { to: '/payroll', label: 'Payroll', icon: 'wallet', perm: 'staff' },
    { to: '/activity', label: 'Activity log', icon: 'history', perm: 'staff' },
  ] },
  { group: 'Finance', items: [
    { to: '/expenses', label: 'Expenses', icon: 'cash', perm: 'finance' },
    { to: '/cash-register', label: 'Cash register', icon: 'key', perm: 'finance' },
  ] },
  { group: 'System', items: [
    { to: '/settings', label: 'Settings', icon: 'settings', perm: 'settings' },
    { to: '/backup', label: 'Backup & restore', icon: 'database', perm: 'admin' },
  ] },
]

export const ROUTES = [
  { path: 'dashboard', element: <Dashboard />, perm: 'dashboard' },
  { path: 'pos', element: <POS />, perm: 'pos' },
  { path: 'tables', element: <Tables />, perm: 'tables' },
  { path: 'orders', element: <Orders />, perm: 'orders' },
  { path: 'kitchen', element: <Kitchen />, perm: 'kitchen' },
  { path: 'bills', element: <Bills />, perm: 'billing' },
  { path: 'menu/items', element: <MenuItems />, perm: 'menu' },
  { path: 'menu/categories', element: <Categories />, perm: 'menu' },
  { path: 'menu/qr', element: <QrMenuAdmin />, perm: 'menu' },
  { path: 'inventory/stock', element: <Stock />, perm: 'inventory' },
  { path: 'inventory/purchases', element: <Purchases />, perm: 'inventory' },
  { path: 'inventory/suppliers', element: <Suppliers />, perm: 'inventory' },
  { path: 'customers', element: <Customers />, perm: 'customers' },
  { path: 'feedback', element: <Feedback />, perm: 'customers' },
  { path: 'coupons', element: <Coupons />, perm: 'customers' },
  { path: 'reports', element: <Reports />, perm: 'reports' },
  { path: 'staff', element: <Staff />, perm: 'staff' },
  { path: 'attendance', element: <Attendance />, perm: 'attendance' },
  { path: 'payroll', element: <Payroll />, perm: 'staff' },
  { path: 'activity', element: <ActivityLog />, perm: 'staff' },
  { path: 'expenses', element: <Expenses />, perm: 'finance' },
  { path: 'cash-register', element: <CashRegister />, perm: 'finance' },
  { path: 'settings', element: <Settings />, perm: 'settings' },
  { path: 'backup', element: <Backup />, perm: 'admin' },
]

export const PUBLIC_ROUTES = [{ path: '/m/:token', element: <PublicMenu /> }]

/** Where each role lands after login. */
export function homeFor(user) {
  if (!user) return '/login'
  const p = user.role === 'admin' ? null : user.permissions || []
  const has = k => !p || p.includes(k)
  if (has('dashboard')) return '/dashboard'
  if (user.role === 'chef' || (has('kitchen') && !has('pos'))) return '/kitchen'
  if (has('tables')) return '/tables'
  if (has('pos')) return '/pos'
  if (has('orders')) return '/orders'
  if (has('billing')) return '/bills'
  return '/profile'
}

const yesNo = [{ value: '1', label: 'Yes' }, { value: '0', label: 'No' }]

export const SETTINGS_SECTIONS = [
  {
    key: 'tax', label: 'Tax & billing', icon: 'percent', description: 'GST, service charge, packaging and bill numbering. Changes apply to new bills only.',
    fields: [
      { name: 'gst_enabled', label: 'Charge GST', type: 'select', options: yesNo, noEmpty: true },
      { name: 'gst_rate', label: 'GST rate (%)', type: 'number', hint: 'Restaurants usually charge 5% (2.5% CGST + 2.5% SGST)' },
      { name: 'prices_include_tax', label: 'Menu prices include GST?', type: 'select', options: yesNo, noEmpty: true },
      { name: 'round_off', label: 'Round off bill total', type: 'select', options: yesNo, noEmpty: true },
      { name: 'service_charge_rate', label: 'Service charge on dine-in (%)', type: 'number', hint: 'Optional. Set 0 to disable.' },
      { name: 'packaging_charge', label: 'Packaging charge — takeaway / delivery (₹)', type: 'number' },
      { name: 'delivery_charge', label: 'Default delivery charge (₹)', type: 'number' },
      { name: 'upi_id', label: 'UPI ID for QR on bill', placeholder: 'yourname@okbank', hint: 'Prints a scan-to-pay QR on the bill' },
      { name: 'bill_prefix', label: 'Bill number prefix', placeholder: 'INV' },
      { name: 'order_prefix', label: 'Order number prefix', placeholder: 'ORD' },
      { name: 'fssai_no', label: 'FSSAI licence no.' },
    ],
  },
  {
    key: 'print', label: 'Printing', icon: 'printer', description: 'Thermal printer paper size and what prints automatically.',
    fields: [
      { name: 'paper_size', label: 'Bill / KOT paper', type: 'select', noEmpty: true, options: [{ value: '80mm', label: '80 mm thermal' }, { value: '58mm', label: '58 mm thermal' }, { value: 'A4', label: 'A4 / Letter' }] },
      { name: 'print_logo', label: 'Print logo on bill', type: 'select', options: yesNo, noEmpty: true },
      { name: 'auto_print_kot', label: 'Auto-print KOT when sending to kitchen', type: 'select', options: yesNo, noEmpty: true },
      { name: 'auto_print_bill', label: 'Auto-print bill after payment', type: 'select', options: yesNo, noEmpty: true },
      { name: 'bill_header_note', label: 'Extra line at top of bill', placeholder: 'e.g. Pure veg kitchen', span: 2 },
    ],
  },
  {
    key: 'loyalty', label: 'Loyalty', icon: 'gift', description: 'Reward repeat customers with points they can redeem on future bills.',
    fields: [
      { name: 'loyalty_enabled', label: 'Loyalty programme', type: 'select', options: [{ value: '1', label: 'On' }, { value: '0', label: 'Off' }], noEmpty: true },
      { name: 'loyalty_points_per_100', label: 'Points earned per ₹100 spent', type: 'number' },
      { name: 'loyalty_point_value', label: 'Value of 1 point (₹)', type: 'number', step: '0.01' },
      { name: 'loyalty_min_redeem', label: 'Minimum points to redeem', type: 'number' },
    ],
  },
  {
    key: 'qr', label: 'QR ordering', icon: 'qr', description: 'Guests scan the table QR to see the live menu and order. Prices and availability update instantly.',
    fields: [
      { name: 'qr_ordering_enabled', label: 'Allow ordering from QR menu', type: 'select', options: [{ value: '1', label: 'Yes — menu + ordering' }, { value: '0', label: 'Menu only (no ordering)' }], noEmpty: true },
      { name: 'qr_require_approval', label: 'Staff must accept QR orders', type: 'select', options: [{ value: '1', label: 'Yes — accept before kitchen' }, { value: '0', label: 'No — send straight to kitchen' }], noEmpty: true },
      { name: 'public_url', label: 'Public website address', placeholder: 'https://pos.yourrestaurant.com', hint: 'Used inside the printed QR codes. Leave blank to use the current address.', span: 2 },
      { name: 'qr_welcome_text', label: 'Welcome message on the QR menu', type: 'textarea', span: 2 },
    ],
  },
  {
    key: 'kitchen', label: 'Kitchen & stock', icon: 'chef',
    fields: [
      { name: 'kds_alert_minutes', label: 'Highlight tickets older than (minutes)', type: 'number' },
      { name: 'low_stock_alert', label: 'Show low-stock alerts on dashboard', type: 'select', options: yesNo, noEmpty: true },
      { name: 'purchase_prefix', label: 'Purchase number prefix', placeholder: 'PUR' },
    ],
  },
]
