/** Product identity (kept free of page imports so core modules can use it without import cycles). */
const ROLES = { admin: 'Administrator', manager: 'Manager', cashier: 'Cashier', waiter: 'Waiter / Captain', chef: 'Chef / Kitchen' }

export const APP = {
  productName: 'Restaurant POS',
  defaultName: 'The Saffron Table',
  defaultColor: '#B5452A',
  displayFont: 'Fraunces',
  storageKey: 'rpos',
  roles: ROLES,
  roleLabel: r => ROLES[r] || r,
  loginHeadline: 'Every table, ticket and rupee — in one calm place.',
  loginTagline: 'Billing, kitchen display, tables, stock, staff and reports for your restaurant.',
  loginPoints: ['Fast GST billing with split payments', 'Live kitchen display & KOT printing', 'QR table ordering with a live menu', 'Stock, purchases, staff and P&L reports'],
  demoLogins: [
    { role: 'Admin', u: 'admin', p: 'Resto@123' }, { role: 'Manager', u: 'manager', p: 'Manager@123' },
    { role: 'Cashier', u: 'cashier', p: 'Cashier@123' }, { role: 'Waiter', u: 'waiter', p: 'Waiter@123' },
    { role: 'Chef (KDS)', u: 'chef', p: 'Chef@123' },
  ],
}
