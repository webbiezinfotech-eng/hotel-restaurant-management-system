/**
 * Hotel / Guest House edition — navigation, routes and settings sections.
 */
import Dashboard from '../pages/Dashboard'
import FrontDesk from '../pages/FrontDesk'
import Bookings from '../pages/Bookings'
import Guests from '../pages/Guests'
import Rooms from '../pages/Rooms'
import Housekeeping from '../pages/Housekeeping'
import Services from '../pages/Services'
import Billing from '../pages/Billing'
import Reports from '../pages/Reports'
import Vendors from '../pages/Vendors'
import Staff from '../pages/Staff'
import Attendance from '../pages/Attendance'
import Payroll from '../pages/Payroll'
import ActivityLog from '../pages/ActivityLog'
import Expenses from '../pages/Expenses'
import CashRegister from '../pages/CashRegister'
import Settings from '../pages/Settings'
import Backup from '../pages/Backup'
import { APP } from './meta'
import GstSlabs from './GstSlabs'
export { APP }

export const NAV = [
  { to: '/dashboard', label: 'Dashboard', icon: 'dashboard', perm: 'dashboard' },
  { to: '/front-desk', label: 'Front desk', icon: 'concierge', perm: 'frontdesk' },
  { to: '/bookings', label: 'Bookings', icon: 'calendar', perm: 'bookings' },
  { to: '/guests', label: 'Guests', icon: 'users', perm: 'guests' },
  { to: '/billing', label: 'Billing & payments', icon: 'receipt', perm: 'billing' },
  { group: 'Property', items: [
    { to: '/rooms', label: 'Rooms & types', icon: 'bed', perm: 'rooms' },
    { to: '/housekeeping', label: 'Housekeeping', icon: 'broom', perm: 'housekeeping' },
    { to: '/services', label: 'Services', icon: 'coffee', perm: 'services' },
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
    { to: '/vendors', label: 'Vendors & bills', icon: 'truck', perm: 'finance' },
    { to: '/cash-register', label: 'Cash register', icon: 'key', perm: 'finance' },
  ] },
  { group: 'System', items: [
    { to: '/settings', label: 'Settings', icon: 'settings', perm: 'settings' },
    { to: '/backup', label: 'Backup & restore', icon: 'database', perm: 'admin' },
  ] },
]

export const ROUTES = [
  { path: 'dashboard', element: <Dashboard />, perm: 'dashboard' },
  { path: 'front-desk', element: <FrontDesk />, perm: 'frontdesk' },
  { path: 'bookings', element: <Bookings />, perm: 'bookings' },
  { path: 'guests', element: <Guests />, perm: 'guests' },
  { path: 'billing', element: <Billing />, perm: 'billing' },
  { path: 'rooms', element: <Rooms />, perm: 'rooms' },
  { path: 'housekeeping', element: <Housekeeping />, perm: 'housekeeping' },
  { path: 'services', element: <Services />, perm: 'services' },
  { path: 'reports', element: <Reports />, perm: 'reports' },
  { path: 'staff', element: <Staff />, perm: 'staff' },
  { path: 'attendance', element: <Attendance />, perm: 'attendance' },
  { path: 'payroll', element: <Payroll />, perm: 'staff' },
  { path: 'activity', element: <ActivityLog />, perm: 'staff' },
  { path: 'expenses', element: <Expenses />, perm: 'finance' },
  { path: 'vendors', element: <Vendors />, perm: 'finance' },
  { path: 'cash-register', element: <CashRegister />, perm: 'finance' },
  { path: 'settings', element: <Settings />, perm: 'settings' },
  { path: 'backup', element: <Backup />, perm: 'admin' },
]

export const PUBLIC_ROUTES = []

export function homeFor(user) {
  if (!user) return '/login'
  const p = user.role === 'admin' ? null : user.permissions || []
  const has = k => !p || p.includes(k)
  if (has('dashboard')) return '/dashboard'
  if (has('frontdesk')) return '/front-desk'
  if (user.role === 'housekeeping' || has('housekeeping')) return '/housekeeping'
  if (has('bookings')) return '/bookings'
  if (has('billing')) return '/billing'
  if (has('reports')) return '/reports'
  return '/profile'
}

const yesNo = [{ value: '1', label: 'Yes' }, { value: '0', label: 'No' }]

export const SETTINGS_SECTIONS = [
  {
    key: 'stay', label: 'Stay policy', icon: 'clock', description: 'Standard timings and charges used at check-in and check-out.',
    fields: [
      { name: 'property_type', label: 'Property type', placeholder: 'Hotel / Guest House / Homestay' },
      { name: 'total_floors', label: 'Number of floors', type: 'number' },
      { name: 'check_in_time', label: 'Standard check-in time', type: 'time' },
      { name: 'check_out_time', label: 'Standard check-out time', type: 'time' },
      { name: 'early_checkin_charge_pct', label: 'Early check-in charge (% of one night)', type: 'number' },
      { name: 'late_checkout_charge_pct', label: 'Late check-out charge (% of one night)', type: 'number' },
      { name: 'advance_required_pct', label: 'Suggested advance at booking (%)', type: 'number' },
      { name: 'cancellation_charge_pct', label: 'Default cancellation charge (% of one night)', type: 'number' },
      { name: 'id_required', label: 'ID proof mandatory at check-in', type: 'select', options: yesNo, noEmpty: true },
      { name: 'auto_dirty_on_checkout', label: 'Mark room dirty & create cleaning task on check-out', type: 'select', options: yesNo, noEmpty: true },
      { name: 'cancellation_policy', label: 'Cancellation policy (printed on confirmation)', type: 'textarea', span: 2 },
    ],
  },
  {
    key: 'tax', label: 'GST & invoices', icon: 'percent', description: 'Room GST is chosen by the per-night tariff. Defaults follow the slabs in force from 22 Sep 2025 — confirm with your CA.',
    render: (v, set) => <GstSlabs values={v} onChange={set} />,
  },
  {
    key: 'numbering', label: 'Numbering & payments', icon: 'receipt',
    fields: [
      { name: 'booking_prefix', label: 'Booking number prefix', placeholder: 'BK' },
      { name: 'invoice_prefix', label: 'Invoice number prefix', placeholder: 'INV' },
      { name: 'upi_id', label: 'UPI ID (prints a pay-QR on invoices with a balance)', placeholder: 'hotel@okbank', span: 2 },
      { name: 'invoice_terms', label: 'Terms printed on invoice / confirmation', type: 'textarea', span: 2 },
    ],
  },
]
