# Restaurant POS — Developer Guide

## 1. Stack

| Layer | Technology |
|---|---|
| Backend | Plain PHP 8.1+ (no framework, no Composer), PDO, JSON REST API, JWT (HS256) auth |
| Database | MySQL 5.7+ / MariaDB 10.3+ (SQLite supported for local demos) |
| Frontend | React 18, React Router 6, Vite 5, Tailwind CSS 3, axios, react-hot-toast |
| Exports | SheetJS (Excel) and jsPDF + autotable (PDF), loaded only when the user exports |

There is no build step on the server: the built frontend is static files and the backend is plain PHP.

## 2. Folder layout

```
upload/                     ← what goes on the server (web root)
  index.html, assets/       ← built React app
  config.js                 ← runtime config: API_BASE (no rebuild needed)
  .htaccess                 ← SPA routing (everything except /backend → index.html)
  backend/
    index.php               ← API entry point (all /backend/* requests)
    .htaccess               ← routes to index.php, blocks private folders
    core/                   ← framework: DB, Router, Request, Response, Auth, Validator, Helper,
                              ResourceController (generic CRUD), CommonRoutes, Installer
    controllers/            ← shared controllers (auth, settings, staff, attendance, payroll,
                              expenses, cash register, backup) + product controllers
    app/
      AppMeta.php           ← product identity: name, default DB, permissions, roles, settings keys
      routes.php            ← product routes
      resources.php         ← CRUD definitions used by ResourceController
      *Service.php          ← business logic (OrderService: pricing, KOT, totals, coupons, stock consumption; CustomerService: loyalty and visits)
    install/                ← web installer, CLI installer, schema.sql, DemoSeeder.php
    config/config.php       ← created by the installer (DB credentials, JWT secret, time zone)
    uploads/                ← logos and images (PHP execution blocked)
    storage/                ← SQLite file (demo only)

source/frontend/
  src/
    core/                   ← api client, auth, branding, hooks, formatting, printing, exports, QR encoder
    ui/                     ← component library (buttons, tables, modals, charts, CrudPage…)
    layout/AppLayout.jsx    ← sidebar + top bar
    pages/                  ← one file per screen
    app/                    ← product-specific: meta.js, product.jsx (NAV, routes, settings tabs), print templates
  public/config.js          ← copied to dist; edit API_BASE here for split-domain deployments
```

## 3. Running locally for development

```bash
# 1) API on :8000 (SQLite demo database)
cd upload/backend
php install/cli.php --driver=sqlite --demo
php -S localhost:8000 index.php

# 2) Frontend on :5173 with hot reload (proxies /backend → :8000)
cd source/frontend
npm install
npm run dev
```

Build for production:

```bash
cd source/frontend
npm run build          # → dist/
```

Copy everything in `dist/` over `index.html`, `assets/`, `config.js` and `favicon.svg` in the web root. Do **not** overwrite the `backend/` folder or `.htaccess`.

## 4. Configuration

`backend/config/config.php` is written by the installer:

```php
return [
  'db' => ['driver' => 'mysql', 'host' => 'localhost', 'port' => '3306', 'name' => 'restaurant_pos', 'user' => 'restaurant_user', 'pass' => '…'],
  'jwt_secret' => '…random 64 hex chars…',
  'jwt_ttl_hours' => 12,
  'timezone' => 'Asia/Kolkata',
  'allowed_origins' => ['http://localhost:5173'],   // dev server; add your frontend's origin if it is on another domain
];
```

To move the API to another domain, set `API_BASE` in the web root's `config.js` and add the frontend's origin to `allowed_origins`.

## 5. API conventions

- Base URL: `/backend`. All requests and responses are JSON.
- Auth: `POST /backend/auth/login` with `{ "username": "…", "password": "…" }` returns `{ token, user }`. Send `Authorization: Bearer <token>` on every other call. Tokens expire after `jwt_ttl_hours`, and the user is re-checked on every request, so deactivating a user locks them out at once.
- Response shape: `{ "success": true, "message": "OK", "data": …, "meta": { page, per_page, total, summary } }`. Errors: `{ "success": false, "message": "…", "errors": { field: message } }` with status 401, 403, 404, 409 or 422.
- Lists accept `q` (search), `page`, `per_page`, `from` / `to` (dates, YYYY-MM-DD) and per-endpoint filters. `?all=1` returns a short unpaginated list for dropdowns.
- Every endpoint checks a **permission key** (see `AppMeta::PERMISSIONS`); the administrator has all of them.
- Five failed logins for a username lock it for 15 minutes.

### Endpoints

| Area | Endpoints |
|---|---|
| dashboard | `GET /dashboard` |
| reports | `GET /reports/sales`, `GET /reports/items`, `GET /reports/categories`, `GET /reports/payments`, `GET /reports/gst`, `GET /reports/expenses`, `GET /reports/pnl`, `GET /reports/staff`, `GET /reports/hourly`, `GET /reports/cancellations` |
| floor | `GET /floor`, `POST /floor/transfer`, `POST /floor/merge` |
| tables | `POST /tables/{id}/status`, `POST /tables/{id}/regenerate-qr`, `RESOURCE /tables` |
| reservations | `RESOURCE /reservations` |
| pos | `GET /pos/menu` |
| menu-categories | `RESOURCE /menu-categories` |
| menu-items | `GET /menu-items`, `POST /menu-items`, `GET /menu-items/{id}`, `PUT /menu-items/{id}`, `DELETE /menu-items/{id}`, `POST /menu-items/{id}/delete`, `POST /menu-items/{id}/toggle` |
| orders | `GET /orders`, `GET /orders/board`, `POST /orders`, `GET /orders/{id}`, `PUT /orders/{id}`, `POST /orders/{id}/items`, `PUT /orders/{id}/items/{item}`, `POST /orders/{id}/items/{item}/cancel`, `POST /orders/{id}/cancel`, `POST /orders/{id}/status`, `POST /orders/{id}/accept`, `POST /orders/{id}/split`, `POST /orders/{id}/bill-preview`, `POST /orders/{id}/settle` |
| kitchen | `GET /kitchen` |
| kots | `POST /kots/{id}/status` |
| coupons | `POST /coupons/check`, `RESOURCE /coupons` |
| bills | `GET /bills`, `GET /bills/{id}`, `POST /bills/{id}/payment`, `POST /bills/{id}/cancel`, `POST /bills/{id}/refund` |
| customers | `GET /customers`, `GET /customers/lookup`, `GET /customers/events`, `POST /customers`, `GET /customers/{id}`, `PUT /customers/{id}`, `POST /customers/{id}/points` |
| feedback | `GET /feedback`, `POST /feedback` |
| inventory | `GET /inventory/summary`, `GET /inventory/alerts` |
| stock-movements | `GET /stock-movements` |
| ingredients | `POST /ingredients/{id}/adjust`, `RESOURCE /ingredients` |
| suppliers | `RESOURCE /suppliers` |
| purchases | `GET /purchases`, `POST /purchases`, `GET /purchases/{id}`, `POST /purchases/{id}/pay` |
| public | `GET /public/menu/{token}`, `GET /public/order/{token}`, `POST /public/order/{token}`, `POST /public/feedback/{token}` |
| health | `GET /health` |
| auth | `POST /auth/login`, `GET /auth/me`, `POST /auth/logout`, `POST /auth/change-password`, `PUT /auth/profile`, `GET /auth/meta` |
| settings | `GET /settings/public`, `GET /settings`, `GET /settings/app`, `PUT /settings`, `POST /settings/logo` |
| uploads | `POST /uploads` |
| activity-logs | `GET /activity-logs` |
| backup | `GET /backup/stats`, `GET /backup/export`, `POST /backup/import` |
| staff | `GET /staff/lookup`, `GET /staff`, `POST /staff`, `GET /staff/{id}`, `PUT /staff/{id}` |
| shifts | `RESOURCE /shifts` |
| attendance | `GET /attendance`, `POST /attendance`, `GET /attendance/month`, `GET /attendance/me`, `POST /attendance/clock` |
| salaries | `GET /salaries`, `POST /salaries/generate`, `PUT /salaries/{id}`, `POST /salaries/{id}/pay`, `DELETE /salaries/{id}` |
| expense-categories | `RESOURCE /expense-categories` |
| expenses | `RESOURCE /expenses` |
| cash-register | `GET /cash-register/current`, `POST /cash-register/open`, `POST /cash-register/movement`, `POST /cash-register/close`, `GET /cash-register/history` |

`RESOURCE /x` means the standard CRUD set: `GET /x`, `POST /x`, `GET /x/{id}`, `PUT /x/{id}`, `DELETE /x/{id}`.

## 6. Database

The full schema is in `database/schema.sql` (InnoDB, utf8mb4). Main tables:

| Table(s) | Purpose |
|---|---|
| `dining_tables` | tables with area, seats, status and QR token |
| `reservations` | table reservations |
| `menu_categories / menu_items` | menu |
| `item_variants / item_addons` | sizes and add-ons per item |
| `recipes` | ingredients used per menu item (or variant) |
| `customers / loyalty_transactions / feedback` | CRM |
| `orders / kots / order_items` | orders, kitchen tickets and their lines |
| `bills / bill_payments` | GST invoices and their payments / refunds (split payments supported) |
| `coupons` | discount codes |
| `suppliers / purchases / purchase_items / supplier_payments` | purchasing |
| `ingredients / stock_movements` | stock items and every stock in/out (ledger) |

Shared tables in both products: `users`, `settings` (key/value, including the yearly bill and booking counters), `login_attempts`, `activity_logs`, `shifts`, `attendance`, `salary_payments`, `expense_categories`, `expenses`, `cash_registers`, `cash_movements`.

Money is stored as `DECIMAL`. Times are stored in the configured time zone. The SQL is kept portable between MySQL and SQLite (no MySQL-only functions), so the demo mode keeps working.

## 7. Common customisations

**Add a permission**
1. Add the key and label to `AppMeta::PERMISSIONS`, and to the roles that should have it by default in `AppMeta::ROLES`.
2. Protect routes with it in `app/routes.php`: `$r->get('/thing', [ThingController::class, 'index'], 'my_perm');`
3. In React: `const { can } = useAuth(); can('my_perm')`, and/or add `perm: 'my_perm'` to the item in `NAV` (`src/app/product.jsx`).

**Add a simple CRUD screen**
1. Add the table to `schema.sql` (and to your live database).
2. Describe it in `app/resources.php` (table, fields with validation rules, search columns, filters, defaults).
3. Register it in `app/routes.php`: `$r->resource('/things', 'things', 'read_perm', 'write_perm');`
4. Create a page with the generic `CrudPage` component (see `pages/Services.jsx` or `pages/Coupons.jsx` for a one-file example), then add it to `ROUTES` and `NAV` in `src/app/product.jsx`.

**Add a setting**
Add the key to `AppMeta::SETTING_KEYS` (and a default in `DEFAULT_SETTINGS`), then add a field to a section in `SETTINGS_SECTIONS` in `src/app/product.jsx`. Read it in PHP with `Helper::setting('key')` and in React with `useAppSettings()`.

**Change a print layout**
The invoice, KOT and other print templates are plain HTML strings in `src/app/printing.js`. Printing goes through a hidden iframe at 58 mm, 80 mm or A4 width.

## 8. Security notes

- Passwords are hashed with `password_hash()` (bcrypt).
- All SQL uses prepared statements. Column names in dynamic queries come only from server-side whitelists.
- Uploads are checked by their real image type, renamed to random names, limited to 4 MB, and stored where PHP cannot run.
- `config/`, `storage/`, `core/`, `controllers/`, `app/` and `*.sql` files are blocked from the web.
- The installer refuses to run again once `config/config.php` exists.
- The public QR-menu endpoints (`/public/*`) need no login. They only expose the menu and the scanning table's own order, and they are rate-limited per IP.
