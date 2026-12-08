# Restaurant POS — White-label & Reselling Guide

The software carries **no fixed brand**. Everything a client sees (name, logo, colour, address, GSTIN, invoice text) comes from the database and can be changed from the app. You can sell it to any number of clients from the same package.

---

## 1. Rebrand from the app (no code, no rebuild)

Sign in as the administrator, then open **Settings → Business & branding**:

| Setting | Where it appears |
|---|---|
| **Logo** (square PNG works best) | sidebar, login screen, printed bills and KOTs and the QR menu |
| **Brand colour** (10 presets or any hex colour) | buttons, highlights, active menu, charts and the QR menu |
| **Business name** and **tagline** | sidebar, login screen, browser tab, printed documents |
| **Address, phone, email, GSTIN, website** | header of every printed bill |
| **Footer note** | bottom of every printed bill |
| **Currency symbol** | all amounts (default ₹) |

Changes apply to every logged-in user straight away. The rest of the client-specific setup (taxes, numbering, printing and so on) is in the other Settings tabs; see the User Guide.

## 2. Product name in the browser tab and the favicon

While the page loads, the browser tab shows the generic title "Restaurant POS". Once the app is running it shows "*Business name* · Restaurant POS". To change these for a client:

- **Loading title:** edit `<title>` in `index.html` in the web root (no rebuild).
- **The "· Restaurant POS" suffix:** `productName` in `src/app/meta.js` (needs a rebuild, section 6).
- **Favicon:** replace `favicon.svg` in the web root (keep the name, or update the `<link rel="icon">` line in `index.html`).


## 3. One installation per client

Give every client their **own copy**:

- their own sub-domain or domain (e.g. `pos.saffrontable.in`)
- their own **database and database user**
- their own admin login, set in the installer

Clients never share data or logins. Updating one client never affects another.

Suggested naming on your own hosting account:

| Client | Domain | Database | DB user |
|---|---|---|---|
| Client A | `pos.client-a.com` | `restaurant_pos_clienta` | `restaurant_user_a` |
| Client B | `pos.client-b.in` | `restaurant_pos_clientb` | `restaurant_user_b` |

## 4. Demo and sales presentations

- Install once with **Load demo data** on a demo sub-domain (e.g. `demo-pos.yourcompany.com`). The demo data is generated around the install date, so dashboards and reports always look current. Reinstall every few weeks to refresh the dates.
- The login page shows one-click demo buttons for every role while *Show demo login buttons* is on, so prospects can try each role.
- To show it offline on a laptop, see *Local demo* in `1-INSTALLATION.md`.

## 5. Handing over to a client

1. Clean install **without** demo data.
2. Set the business details, logo and colour (section 1), plus taxes, numbering and the other settings.
3. Create staff logins with the right roles.
4. Download the first backup and give it to the client.
5. Give the client `2-USER-GUIDE.md` (a document with no product or vendor name in it).

## 6. Deeper changes (needs a rebuild)

These need the source code in `source/frontend` and Node.js (see `4-DEVELOPER.md`):

- Fonts: `index.html` (Google Fonts link) and `tailwind.config.js` (`fontFamily`)
- The grey palette and the shape of buttons and cards: `tailwind.config.js` and `src/index.css`
- Sidebar items and their order: `src/app/product.jsx` (`NAV`)
- The demo accounts listed on the login page: `src/app/meta.js` (`demoLogins`)

After changing anything, run `npm run build` and upload the new `dist/` contents in place of the old `index.html` and `assets/` in the web root.
