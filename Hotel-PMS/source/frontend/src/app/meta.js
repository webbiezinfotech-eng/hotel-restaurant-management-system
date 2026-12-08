/** Product identity (kept free of page imports so core modules can use it without import cycles). */
const ROLES = { admin: 'Administrator', manager: 'Manager', receptionist: 'Receptionist', housekeeping: 'Housekeeping', accountant: 'Accountant' }

export const APP = {
  productName: 'Hotel PMS',
  defaultName: 'Kesar Residency',
  defaultColor: '#1F5F5B',
  displayFont: 'Playfair Display',
  storageKey: 'hpms',
  roles: ROLES,
  roleLabel: r => ROLES[r] || r,
  loginHeadline: 'A quieter front desk for every stay.',
  loginTagline: 'Reservations, check-in, housekeeping, billing and reports for hotels and guest houses.',
  loginPoints: ['Live room board & booking calendar', 'Fast check-in with ID records', 'Room bill with services, GST & split payments', 'Housekeeping, occupancy & P&L reports'],
  demoLogins: [
    { role: 'Admin', u: 'admin', p: 'Hotel@123' }, { role: 'Manager', u: 'manager', p: 'Manager@123' },
    { role: 'Receptionist', u: 'reception', p: 'Reception@123' }, { role: 'Housekeeping', u: 'housekeeping', p: 'House@123' },
    { role: 'Accountant', u: 'accounts', p: 'Accounts@123' },
  ],
}
