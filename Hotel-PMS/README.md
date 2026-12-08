# Hotel PMS — White-label Hotel & Guest House Management System

A complete property management system for hotels, guest houses, homestays, lodges and service apartments: front desk, room board, bookings calendar, check-in / check-out with GST invoices, guest records with ID proof and a flag list, housekeeping and maintenance, services, billing, staff, finance and reports.

It is **white-label**: the property name, logo, brand colour, address, GSTIN, invoice terms and GST slabs all come from **Settings**, so you can set it up for any property without touching code.

---

## What is in this package

| Folder | What it is |
|---|---|
| `upload/` | **Ready to deploy.** Upload the *contents* of this folder to your domain's web root (e.g. `public_html`). It holds the built app, the `backend/` API and the `.htaccess` files. |
| `database/schema.sql` | The full MySQL schema. The web installer runs this for you, so you only need it for a manual install. |
| `source/frontend/` | React source code. You only need this to change the UI (see `docs/4-DEVELOPER.md`). |
| `docs/` | Installation, user guide, white-label guide and developer guide. |

## Quick start (5 minutes)

1. Create a MySQL database and user in your hosting panel (suggested names: database `hotel_pms`, user `hotel_user`).
2. Upload everything inside `upload/` to `public_html` (or the folder of a sub-domain such as `pms.yourhotel.com`).
3. Open `https://your-domain/backend/install/` and fill in the database details, property name and admin login.
4. Open `https://your-domain/` and sign in.

Full steps: **`docs/1-INSTALLATION.md`**.

## Default logins (only when "Load demo data" is ticked)

| Role | Username | Password | Lands on |
|---|---|---|---|
| Administrator | `admin` | the password you typed in the installer (`Hotel@123` with the command-line installer) | Dashboard |
| Manager | `manager` | `Manager@123` | Dashboard |
| Receptionist | `reception` (also `reception2`, `nightdesk`) | `Reception@123` | Dashboard |
| Housekeeping | `housekeeping` (also `hk2`, `hk3`) | `House@123` | Housekeeping |
| Accountant | `accounts` | `Accounts@123` | Billing & payments |

> **Before going live:** reinstall *without* demo data, or at least change every password and switch off **Settings → Business & branding → Show demo login buttons**.

## Requirements

- PHP **8.1 or newer** with `pdo_mysql`, `mbstring`, `json` and `zlib` (all standard on Hostinger, cPanel and most shared hosting)
- MySQL 5.7+ or MariaDB 10.3+
- Apache with `mod_rewrite` (LiteSpeed works too). For Nginx see `docs/1-INSTALLATION.md`.
- Any modern browser on a desktop, laptop or tablet

## Documentation

1. `docs/1-INSTALLATION.md` — hosting setup, installer, going live, backups, updates, troubleshooting
2. `docs/2-USER-GUIDE.md` — how to use every screen, written for front-desk staff and owners
3. `docs/3-WHITE-LABEL.md` — how to rebrand and resell to multiple properties
4. `docs/4-DEVELOPER.md` — architecture, API, database and how to customise the code

Separate product: the Restaurant POS has its own package, its own database and its own logins. The two do not share anything.
