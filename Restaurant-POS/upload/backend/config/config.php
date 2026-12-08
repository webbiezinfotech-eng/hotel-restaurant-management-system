<?php
/*
 |--------------------------------------------------------------------------
 | Restaurant POS — server configuration
 |--------------------------------------------------------------------------
 | Is file ko yahan rakhna hai:   public_html/backend/config/config.php
 | Sirf "CHANGE" likhi lines badlo. Ye file private hai — kisi ko share mat karna.
 */
return array (
  'app_name' => 'Restaurant POS',

  // ---------------- DATABASE (apne server ki details yahan) ----------------
  'db' => array (
    'driver' => 'mysql',                 // MySQL / MariaDB — isse mat badlo
    'host'   => 'localhost',             // CHANGE agar host alag ho (Hostinger/cPanel par localhost hi hota hai)
    'port'   => '3306',                  // CHANGE sirf agar host ne alag port diya ho
    'name'   => 'u723435472_restaurant_pos',            // CHANGE: database ka poora naam, e.g. u123456789_restaurant_pos
    'user'   => 'u723435472_restaurant_pos',          // CHANGE: database user ka poora naam, e.g. u123456789_restaurant_user
    'pass'   => 'restaurant_pos@1R',      // CHANGE: database user ka password
  ),

  // ---------------- LOGIN SECURITY ----------------
  // Lambi random string. Badalne par sab users ko dobara login karna padega.
//   'jwt_secret'    => 'f1c4b9a9202c924085677ca4d67df6a04daf8c4270d9d2a7346871d105dac9ec',
  'jwt_ttl_hours' => 12,                 // kitne ghante tak login bana rahe

  // ---------------- OTHER ----------------
  'timezone' => 'Asia/Kolkata',          // bills aur reports ka time
  'debug'    => false,                   // live server par hamesha false

  // Sirf tab chahiye jab frontend kisi doosre domain par ho. Warna aise hi chhod do.
  'allowed_origins' => array (
    0 => 'http://localhost:5173',
  ),
);
