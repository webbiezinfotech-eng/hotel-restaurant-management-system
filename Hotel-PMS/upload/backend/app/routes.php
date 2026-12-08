<?php
/** @var Router $router */
$r = $router;

// Dashboard & reports
$r->get('/dashboard', 'ReportController@dashboard', 'dashboard');
$r->get('/reports/revenue', 'ReportController@revenue', 'reports');
$r->get('/reports/occupancy', 'ReportController@occupancy', 'reports');
$r->get('/reports/bookings', 'ReportController@bookings', 'reports');
$r->get('/reports/movements', 'ReportController@movements', 'reports');
$r->get('/reports/cancellations', 'ReportController@cancellations', 'reports');
$r->get('/reports/payments', 'ReportController@payments', 'reports');
$r->get('/reports/guests', 'ReportController@guests', 'reports');
$r->get('/reports/gst', 'ReportController@gst', 'reports');
$r->get('/reports/expenses', 'ReportController@expenses', 'reports');
$r->get('/reports/pnl', 'ReportController@pnl', 'reports');
$r->get('/reports/staff', 'ReportController@staff', 'reports');

// Rooms
$r->get('/rooms/board', 'RoomController@board', ['frontdesk', 'rooms', 'bookings', 'housekeeping']);
$r->get('/rooms/availability', 'RoomController@availability', ['frontdesk', 'bookings']);
$r->get('/rooms/calendar', 'RoomController@calendar', ['frontdesk', 'bookings']);
$r->get('/rooms', 'RoomController@index', ['rooms', 'frontdesk', 'bookings', 'housekeeping']);
$r->post('/rooms', 'RoomController@store', 'rooms');
$r->get('/rooms/{id}', 'RoomController@show', ['rooms', 'frontdesk', 'housekeeping']);
$r->put('/rooms/{id}', 'RoomController@update', 'rooms');
$r->delete('/rooms/{id}', 'RoomController@destroy', 'rooms');
$r->post('/rooms/{id}/delete', 'RoomController@destroy', 'rooms');
$r->post('/rooms/{id}/status', 'RoomController@setStatus', ['rooms', 'housekeeping']);
$r->resource('/room-types', 'room_types', ['rooms', 'frontdesk', 'bookings'], 'rooms');

// Bookings & front desk
$r->get('/frontdesk/today', 'BookingController@today', ['frontdesk', 'bookings']);
$r->get('/bookings', 'BookingController@index', ['bookings', 'frontdesk', 'billing']);
$r->get('/bookings/quote', 'BookingController@quote', ['bookings', 'frontdesk']);
$r->post('/bookings', 'BookingController@store', ['bookings', 'frontdesk']);
$r->get('/bookings/{id}', 'BookingController@show', ['bookings', 'frontdesk', 'billing']);
$r->put('/bookings/{id}', 'BookingController@update', ['bookings', 'frontdesk']);
$r->post('/bookings/{id}/cancel', 'BookingController@cancel', ['bookings', 'frontdesk']);
$r->post('/bookings/{id}/check-in', 'BookingController@checkIn', 'frontdesk');
$r->post('/bookings/{id}/check-out', 'BookingController@checkOut', 'frontdesk');
$r->post('/bookings/{id}/change-room', 'BookingController@changeRoom', 'frontdesk');
$r->post('/bookings/{id}/charges', 'BookingController@addCharge', ['frontdesk', 'billing']);
$r->post('/bookings/{id}/charges/{charge}/void', 'BookingController@voidCharge', ['billing', 'refunds']);
$r->post('/bookings/{id}/payments', 'BookingController@addPayment', ['frontdesk', 'billing', 'bookings']);
$r->get('/invoices', 'BookingController@invoices', ['billing', 'reports']);
$r->get('/payments', 'BookingController@payments', ['billing', 'reports', 'finance']);

// Guests
$r->get('/guests', 'GuestController@index', ['guests', 'frontdesk', 'bookings']);
$r->get('/guests/lookup', 'GuestController@lookup', ['guests', 'frontdesk', 'bookings']);
$r->post('/guests', 'GuestController@store', ['guests', 'frontdesk', 'bookings']);
$r->get('/guests/{id}', 'GuestController@show', ['guests', 'frontdesk', 'bookings']);
$r->put('/guests/{id}', 'GuestController@update', ['guests', 'frontdesk']);
$r->post('/guests/{id}/flag', 'GuestController@flag', 'guest_flag');

// Housekeeping & maintenance
$r->get('/housekeeping/board', 'HousekeepingController@board', 'housekeeping');
$r->post('/housekeeping/rooms/{id}', 'HousekeepingController@setRoomStatus', ['housekeeping', 'frontdesk']);
$r->get('/housekeeping/tasks', 'HousekeepingController@tasks', 'housekeeping');
$r->post('/housekeeping/tasks', 'HousekeepingController@createTask', ['housekeeping', 'frontdesk']);
$r->post('/housekeeping/tasks/{id}/status', 'HousekeepingController@taskStatus', 'housekeeping');
$r->delete('/housekeeping/tasks/{id}', 'HousekeepingController@deleteTask', 'housekeeping');
$r->get('/linen/summary', 'HousekeepingController@linenSummary', 'housekeeping');
$r->resource('/linen', 'linen', 'housekeeping');
$r->post('/maintenance/{id}/status', 'HousekeepingController@resolveMaintenance', ['housekeeping', 'rooms']);
$r->resource('/maintenance', 'maintenance', ['housekeeping', 'rooms', 'frontdesk'], ['housekeeping', 'rooms', 'frontdesk']);

// Services
$r->resource('/services', 'services', ['services', 'frontdesk', 'billing'], 'services');

// Vendors (finance)
$r->resource('/vendors', 'vendors', 'finance');
$r->get('/vendor-bills', 'VendorController@bills', 'finance');
$r->post('/vendor-bills', 'VendorController@createBill', 'finance');
$r->post('/vendor-bills/{id}/pay', 'VendorController@payBill', 'finance');
