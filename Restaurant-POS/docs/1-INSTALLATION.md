# Restaurant POS — Installation Guide

This guide covers shared hosting (Hostinger, cPanel, Plesk), a VPS, and a quick local demo on your own computer.

---

## 1. Before you start

You need:

- A domain or sub-domain, for example `pos.yourrestaurant.com`. **The app must be installed at the root of a domain or sub-domain**, not in a sub-folder like `example.com/app/`. A sub-domain is free on almost every host and is the recommended way.
- PHP **8.1 or newer** with `pdo_mysql`, `mbstring`, `json` and `zlib` enabled.
- A MySQL 5.7+ / MariaDB 10.3+ database.
- An SSL certificate (free "Let's Encrypt" SSL on every major host). Use `https://` so logins are encrypted.

## 2. Create the database

In your hosting panel open **Databases → MySQL Databases** (Hostinger: *Databases → Management*; cPanel: *MySQL® Databases*).

1. Create a database. Suggested name: `restaurant_pos`.
2. Create a database user. Suggested name: `restaurant_user`. Use a strong password and note it down.
3. Add the user to the database with **All privileges**.

> Many hosts add a prefix, e.g. `u123456789_restaurant_pos`. Use the full name exactly as the panel shows it.

> Each product and each client gets its **own** database. Never point two installations at the same database.

## 3. Upload the files

1. Open **File Manager** (or connect with FTP/SFTP).
2. Go to the web root of your domain or sub-domain — usually `public_html`, or `domains/pos.yourrestaurant.com/public_html` for a sub-domain.
3. Upload **the contents of the `upload/` folder** (not the folder itself). After uploading, the web root should contain:

```
.htaccess
index.html
config.js
favicon.svg
assets/
backend/
```

Tip: it is faster to upload the zip, then use File Manager's **Extract**, then move the contents of `upload/` up one level.

4. Make sure these folders are writable by PHP (permission `755`, which is the default on most hosts):
   - `backend/config/` — the installer writes `config.php` here
   - `backend/uploads/` — logos and images
   - `backend/storage/`

> **Hidden files:** `.htaccess` files start with a dot. In File Manager enable *Show hidden files* to check they uploaded. There is one in the web root and several inside `backend/`. The app will not work without them.

## 4. Run the web installer

Open `https://pos.yourrestaurant.com/backend/install/` in your browser and fill in:

| Field | What to enter |
|---|---|
| Database type | **MySQL** (SQLite is only for a quick trial) |
| Host / Port | Usually `localhost` and `3306` (Hostinger also uses `localhost`) |
| Database name / user / password | From step 2 |
| Business name | The client's business name. It can be changed later in Settings. |
| Time zone | e.g. `Asia/Kolkata` |
| Admin full name / username / password | The owner's login. Minimum 6 characters for the password. |
| Load demo data | Tick for a demo or sales presentation. **Untick for a real client.** |

Click **Install**. When it says the installation is complete, open `https://pos.yourrestaurant.com/` and sign in.

The installer **locks itself** after a successful install. It cannot be run again while `backend/config/config.php` exists, so nobody can reset your data from the browser.

## 5. First-time setup checklist (for a real client)

1. **Settings → Business & branding:** logo, brand colour, name, address, phone, GSTIN, invoice footer. Switch off *Show demo login buttons*.
2. **Settings → Tax & billing:** GST rate, prices inclusive or exclusive of tax, service, packaging and delivery charges, bill numbering.
3. **Settings → Printing:** paper size (58 / 80 mm / A4), UPI ID for the pay-QR, FSSAI number. **Settings → QR ordering:** set *Public URL* to the live address (e.g. `https://pos.yourrestaurant.com`).
4. **Menu:** categories and items (photos, variants, add-ons, recipes). **Tables → Manage tables**, then **QR menu & ordering → Print QR cards**.
5. **Staff:** create a login for each employee with the right role. Every role's permissions can be adjusted per person.
6. **Backup & restore:** download a first backup and keep it safe.

## 6. Going live with a demo installation

If you installed with demo data for a presentation and the client now wants to go live, do a clean install:

1. Delete `backend/config/config.php` in File Manager.
2. In phpMyAdmin, drop all tables of the database (or create a fresh empty database).
3. Open `/backend/install/` again and install **without** demo data.

## 7. Backups

- **In the app:** *System → Backup & restore* (administrator only) downloads the entire database as a compressed `.json.gz` file. The same screen restores it. Restoring **replaces all current data**.
- **On the server:** most hosts take automatic daily backups. You can also export the database from phpMyAdmin.
- Back up `backend/uploads/` too. It holds the logo and images.

Recommended: download a backup at least once a week and before every update.

## 8. Updating to a new version

1. Take a backup (section 7).
2. Upload the new files over the old ones, **except**:
   - `backend/config/config.php` — your database connection
   - `backend/uploads/` — your images
3. If the new version includes a database change, its release notes will say which SQL to run.

## 9. Local demo on your own computer (no MySQL needed)

Use this to show the software to a client on a laptop. You need PHP 8.1+ installed.

```bash
cd upload/backend
php install/cli.php --driver=sqlite --demo
cd ..
php -S localhost:8080 backend/index.php
```

Open `http://localhost:8080` and sign in with the demo logins in `README.md`. The built-in PHP server serves both the app and the API through `backend/index.php`.

Command-line install on a server with MySQL:

```bash
php backend/install/cli.php --driver=mysql --host=localhost --name=restaurant_pos --user=restaurant_user --pass='DB_PASSWORD' \
  --admin-user=admin --admin-pass='StrongPass@1' --business="Client Name"
```

Add `--demo` to load demo data.

## 10. Nginx (VPS only)

Apache and LiteSpeed use the bundled `.htaccess` files. On Nginx, use this server block (adjust paths and the PHP-FPM socket):

```nginx
server {
    server_name pos.yourrestaurant.com;
    root /var/www/restaurant-pos;          # the contents of upload/
    index index.html;

    # never serve private folders or PHP source as files
    location ~ ^/backend/(config|storage|core|controllers|app)/ { deny all; }
    location ~ \.(sql|sqlite|log)$ { deny all; }
    location ~ ^/backend/.*\.php$ { return 404; }

    # one-time web installer
    location = /backend/install/ { rewrite ^ /backend/install/index.php last; }
    location = /backend/install/index.php {
        include fastcgi_params;
        fastcgi_param SCRIPT_FILENAME $document_root/backend/install/index.php;
        fastcgi_pass unix:/run/php/php8.2-fpm.sock;
    }

    # API: real files (uploaded images) are served, everything else goes to backend/index.php
    location /backend/ { try_files $uri @api; }
    location @api {
        include fastcgi_params;
        fastcgi_param SCRIPT_FILENAME $document_root/backend/index.php;
        fastcgi_param HTTP_AUTHORIZATION $http_authorization;
        fastcgi_pass unix:/run/php/php8.2-fpm.sock;
    }

    # the app itself (single-page app)
    location / { try_files $uri /index.html; }
}
```

## 11. Security checklist

- Use HTTPS. The free SSL in the hosting panel is enough.
- Use strong passwords for the admin and the database user.
- Turn off *Show demo login buttons* on a live installation.
- Give staff only the permissions they need (*Staff → edit → Permissions*).
- Repeated wrong passwords are blocked for 15 minutes automatically.
- `backend/config`, `backend/storage` and the PHP source folders are blocked from the web by `.htaccess`. Do not remove those files.

## 12. Troubleshooting

| Problem | Fix |
|---|---|
| Blank page or "404" after refreshing a page | The root `.htaccess` is missing, or `mod_rewrite` is off. Re-upload `.htaccess` (enable *show hidden files*). |
| Login says "Network error" or "Cannot reach server" | Open `https://pos.yourrestaurant.com/backend/health`. It should show `"success":true`. If it shows 404, `backend/.htaccess` is missing. If it shows a PHP error, check the PHP version (8.1+). |
| "Please log in again" on every click | Your host strips the `Authorization` header. The bundled `backend/.htaccess` already fixes this on Apache. On Nginx add `fastcgi_param HTTP_AUTHORIZATION $http_authorization;`. |
| Installer: "Access denied for user" | Check the database user is **added to the database** with all privileges, and use the full prefixed names. |
| Logo or image upload fails | Make `backend/uploads/` writable (755). Images must be JPG/PNG/WEBP/GIF under 4 MB. |
| Backup restore fails with a size error | Raise `upload_max_filesize` and `post_max_size` in *PHP Configuration* (e.g. 64M). |
| Wrong date or time on bills | Check the time zone in `backend/config/config.php` (`'timezone' => 'Asia/Kolkata'`). |
| App is at `example.com/folder/` and shows a blank page | Install on a sub-domain instead (see section 1). |
| Want the API on another domain | Edit `config.js` in the web root: `API_BASE: 'https://api.example.com/backend'`. No rebuild is needed. |
