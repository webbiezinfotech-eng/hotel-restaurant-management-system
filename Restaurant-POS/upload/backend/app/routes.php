<?php
/** @var Router $router */
$r = $router;

// Dashboard & reports
$r->get('/dashboard', 'ReportController@dashboard', 'dashboard');
$r->get('/reports/sales', 'ReportController@sales', 'reports');
$r->get('/reports/items', 'ReportController@items', 'reports');
$r->get('/reports/categories', 'ReportController@categories', 'reports');
$r->get('/reports/payments', 'ReportController@payments', 'reports');
$r->get('/reports/gst', 'ReportController@gst', 'reports');
$r->get('/reports/expenses', 'ReportController@expenses', 'reports');
$r->get('/reports/pnl', 'ReportController@pnl', 'reports');
$r->get('/reports/staff', 'ReportController@staff', 'reports');
$r->get('/reports/hourly', 'ReportController@hourly', 'reports');
$r->get('/reports/cancellations', 'ReportController@cancellations', 'reports');

// Tables & reservations
$r->get('/floor', 'FloorController@index', ['tables', 'pos', 'orders']);
$r->post('/floor/transfer', 'FloorController@transfer', ['tables', 'pos']);
$r->post('/floor/merge', 'FloorController@merge', ['tables', 'pos']);
$r->post('/tables/{id}/status', 'FloorController@setStatus', ['tables', 'pos']);
$r->post('/tables/{id}/regenerate-qr', 'FloorController@regenerateQr', 'settings');
$r->resource('/tables', 'tables', ['tables', 'pos', 'orders'], 'tables');
$r->resource('/reservations', 'reservations', 'tables');

// Menu
$r->get('/pos/menu', 'MenuController@posMenu', ['pos', 'menu']);
$r->resource('/menu-categories', 'menu_categories', ['menu', 'pos'], 'menu');
$r->get('/menu-items', 'MenuController@index', ['menu', 'pos', 'kitchen']);
$r->post('/menu-items', 'MenuController@store', 'menu');
$r->get('/menu-items/{id}', 'MenuController@show', ['menu', 'pos']);
$r->put('/menu-items/{id}', 'MenuController@update', 'menu');
$r->delete('/menu-items/{id}', 'MenuController@destroy', 'menu');
$r->post('/menu-items/{id}/delete', 'MenuController@destroy', 'menu');
$r->post('/menu-items/{id}/toggle', 'MenuController@toggle', ['menu', 'kitchen', 'pos']);

// Orders & kitchen
$r->get('/orders', 'OrderController@index', ['orders', 'pos', 'billing']);
$r->get('/orders/board', 'OrderController@board', ['orders', 'pos']);
$r->post('/orders', 'OrderController@store', 'pos');
$r->get('/orders/{id}', 'OrderController@show', ['orders', 'pos', 'billing']);
$r->put('/orders/{id}', 'OrderController@update', ['pos', 'orders']);
$r->post('/orders/{id}/items', 'OrderController@addItems', 'pos');
$r->put('/orders/{id}/items/{item}', 'OrderController@updateItem', 'pos');
$r->post('/orders/{id}/items/{item}/cancel', 'OrderController@cancelItem', ['pos', 'orders']);
$r->post('/orders/{id}/cancel', 'OrderController@cancel', ['orders', 'bill_cancel']);
$r->post('/orders/{id}/status', 'OrderController@setStatus', ['orders', 'pos', 'kitchen']);
$r->post('/orders/{id}/accept', 'OrderController@accept', ['orders', 'pos']);
$r->post('/orders/{id}/split', 'OrderController@split', ['pos', 'billing']);
$r->get('/kitchen', 'OrderController@kitchen', 'kitchen');
$r->post('/kots/{id}/status', 'OrderController@kotStatus', ['kitchen', 'orders']);

// Billing
$r->post('/orders/{id}/bill-preview', 'BillingController@preview', ['billing', 'pos']);
$r->post('/orders/{id}/settle', 'BillingController@settle', 'billing');
$r->post('/coupons/check', 'BillingController@checkCoupon', ['billing', 'discount']);
$r->get('/bills', 'BillingController@index', ['billing', 'reports']);
$r->get('/bills/{id}', 'BillingController@show', ['billing', 'reports', 'pos']);
$r->post('/bills/{id}/payment', 'BillingController@addPayment', 'billing');
$r->post('/bills/{id}/cancel', 'BillingController@cancel', 'bill_cancel');
$r->post('/bills/{id}/refund', 'BillingController@refund', 'bill_cancel');
$r->resource('/coupons', 'coupons', ['customers', 'discount', 'billing'], 'customers');

// Customers & feedback
$r->get('/customers', 'CustomerController@index', ['customers', 'billing', 'pos']);
$r->get('/customers/lookup', 'CustomerController@lookup', ['customers', 'billing', 'pos']);
$r->get('/customers/events', 'CustomerController@events', 'customers');
$r->post('/customers', 'CustomerController@store', ['customers', 'billing']);
$r->get('/customers/{id}', 'CustomerController@show', 'customers');
$r->put('/customers/{id}', 'CustomerController@update', 'customers');
$r->post('/customers/{id}/points', 'CustomerController@adjustPoints', 'customers');
$r->get('/feedback', 'CustomerController@feedback', 'customers');
$r->post('/feedback', 'CustomerController@addFeedback', ['customers', 'billing']);

// Inventory
$r->get('/inventory/summary', 'InventoryController@summary', 'inventory');
$r->get('/inventory/alerts', 'InventoryController@alerts', ['inventory', 'dashboard']);
$r->get('/stock-movements', 'InventoryController@movements', 'inventory');
$r->post('/ingredients/{id}/adjust', 'InventoryController@adjust', 'inventory');
$r->resource('/ingredients', 'ingredients', ['inventory', 'menu'], 'inventory');
$r->resource('/suppliers', 'suppliers', 'inventory');
$r->get('/purchases', 'InventoryController@purchases', 'inventory');
$r->post('/purchases', 'InventoryController@createPurchase', 'inventory');
$r->get('/purchases/{id}', 'InventoryController@purchase', 'inventory');
$r->post('/purchases/{id}/pay', 'InventoryController@payPurchase', 'inventory');

// Public QR ordering (no login)
$r->get('/public/menu/{token}', 'PublicController@menu', 'public');
$r->get('/public/order/{token}', 'PublicController@currentOrder', 'public');
$r->post('/public/order/{token}', 'PublicController@placeOrder', 'public');
$r->post('/public/feedback/{token}', 'PublicController@feedback', 'public');
