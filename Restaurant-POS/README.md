# Restaurant POS — White-label Restaurant Management System

A complete restaurant management system: billing (POS), KOT and kitchen display, tables and reservations, QR-code table ordering, menu, inventory, staff, finance, CRM and reports.

It is **white-label**: the business name, logo, brand colour, address, GSTIN and invoice footer all come from **Settings**, so you can set it up for any restaurant, café, cloud kitchen or dhaba without touching code.

---

## What is in this package

| Folder | What it is |
|---|---|
| `upload/` | **Ready to deploy.** Upload the *contents* of this folder to your domain's web root (e.g. `public_html`). It holds the built app, the `backend/` API and the `.htaccess` files. |
| `database/schema.sql` | The full MySQL schema. The web installer runs this for you, so you only need it for a manual install. |
| `source/frontend/` | React source code. You only need this to change the UI (see `docs/4-DEVELOPER.md`). |
| `docs/` | Installation, user guide, white-label guide and developer guide. |

## Quick start (5 minutes)

1. Create a MySQL database and user in your hosting panel (suggested names: database `restaurant_pos`, user `restaurant_user`).
2. Upload everything inside `upload/` to `public_html` (or the folder of a sub-domain such as `pos.yourrestaurant.com`).
3. Open `https://your-domain/backend/install/` and fill in the database details, business name and admin login.
4. Open `https://your-domain/` and sign in.

Full steps: **`docs/1-INSTALLATION.md`**.

## Default logins (only when "Load demo data" is ticked)

| Role | Username | Password | Lands on |
|---|---|---|---|
| Administrator | `admin` | the password you typed in the installer (`Resto@123` with the command-line installer) | Dashboard |
| Manager | `manager` | `Manager@123` | Dashboard |
| Cashier | `cashier` | `Cashier@123` | Tables |
| Waiter / Captain | `waiter` (also `suresh`, `neha`) | `Waiter@123` | Tables |
| Chef / Kitchen | `chef` | `Chef@123` | Kitchen display |

> **Before going live:** reinstall *without* demo data, or at least change every password and switch off **Settings → Business & branding → Show demo login buttons**.

## Requirements

- PHP **8.1 or newer** with `pdo_mysql`, `mbstring`, `json` and `zlib` (all standard on Hostinger, cPanel and most shared hosting)
- MySQL 5.7+ or MariaDB 10.3+
- Apache with `mod_rewrite` (LiteSpeed works too). For Nginx see `docs/1-INSTALLATION.md`.
- Any modern browser. The QR menu works on any phone browser.

## Documentation

1. `docs/1-INSTALLATION.md` — hosting setup, installer, going live, backups, updates, troubleshooting
2. `docs/2-USER-GUIDE.md` — how to use every screen, written for restaurant staff and owners
3. `docs/3-WHITE-LABEL.md` — how to rebrand and resell to multiple clients
4. `docs/4-DEVELOPER.md` — architecture, API, database and how to customise the code

Separate product: the Hotel / Guest House system has its own package, its own database and its own logins. The two do not share anything.
