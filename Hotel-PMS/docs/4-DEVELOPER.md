# Hotel PMS — Developer Guide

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
      *Service.php          ← business logic (BookingService: availability, double-booking protection, folio and GST calculation, guests)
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
  'db' => ['driver' => 'mysql', 'host' => 'localhost', 'port' => '3306', 'name' => 'hotel_pms', 'user' => 'hotel_user', 'pass' => '…'],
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
| reports | `GET /reports/revenue`, `GET /reports/occupancy`, `GET /reports/bookings`, `GET /reports/movements`, `GET /reports/cancellations`, `GET /reports/payments`, `GET /reports/guests`, `GET /reports/gst`, `GET /reports/expenses`, `GET /reports/pnl`, `GET /reports/staff` |
| rooms | `GET /rooms/board`, `GET /rooms/availability`, `GET /rooms/calendar`, `GET /rooms`, `POST /rooms`, `GET /rooms/{id}`, `PUT /rooms/{id}`, `DELETE /rooms/{id}`, `POST /rooms/{id}/delete`, `POST /rooms/{id}/status` |
| room-types | `RESOURCE /room-types` |
| frontdesk | `GET /frontdesk/today` |
| bookings | `GET /bookings`, `GET /bookings/quote`, `POST /bookings`, `GET /bookings/{id}`, `PUT /bookings/{id}`, `POST /bookings/{id}/cancel`, `POST /bookings/{id}/check-in`, `POST /bookings/{id}/check-out`, `POST /bookings/{id}/change-room`, `POST /bookings/{id}/charges`, `POST /bookings/{id}/charges/{charge}/void`, `POST /bookings/{id}/payments` |
| invoices | `GET /invoices` |
| payments | `GET /payments` |
| guests | `GET /guests`, `GET /guests/lookup`, `POST /guests`, `GET /guests/{id}`, `PUT /guests/{id}`, `POST /guests/{id}/flag` |
| housekeeping | `GET /housekeeping/board`, `POST /housekeeping/rooms/{id}`, `GET /housekeeping/tasks`, `POST /housekeeping/tasks`, `POST /housekeeping/tasks/{id}/status`, `DELETE /housekeeping/tasks/{id}` |
| linen | `GET /linen/summary`, `RESOURCE /linen` |
| maintenance | `POST /maintenance/{id}/status`, `RESOURCE /maintenance` |
| services | `RESOURCE /services` |
| vendors | `RESOURCE /vendors` |
| vendor-bills | `GET /vendor-bills`, `POST /vendor-bills`, `POST /vendor-bills/{id}/pay` |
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
| `room_types / rooms` | tariffs, occupancy rules; rooms with floor, AC, status, cleaning state, photos |
| `guests` | guest records, ID proof, VIP and flag (blacklist) fields |
| `bookings / booking_guests` | reservations and stays, plus the other guests in the room |
| `services / folio_charges` | extras catalogue and charges posted to a stay |
| `payments` | advances, payments and refunds |
| `invoices` | GST invoices issued at check-out (snapshot of the folio) |
| `housekeeping_tasks / maintenance_requests / linen_logs` | housekeeping |
| `vendors / vendor_bills / vendor_payments` | payables |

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
- Guest flag reasons are removed from API responses for users without the `guest_flag` permission. Overriding a flag is checked on the server and written to the activity log.
