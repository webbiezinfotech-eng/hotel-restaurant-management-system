# Hotel PMS — User Guide

This guide is for owners, managers, receptionists, housekeeping staff and accountants. Every screen is in the left sidebar. Each person only sees the screens their role allows (see *Roles and permissions* at the end).

**Top bar:** today's *arriving / leaving* counts (click to open the front desk), **New booking** from anywhere, and **Clock in / Clock out** for attendance. Every list with an **Export** or **Excel** button can be downloaded.

---

## 1. Dashboard

- **Total rooms** (with rooms under maintenance or blocked), **available / occupied**, **today's check-ins and check-outs** (done / expected)
- **Today's revenue** (collected, vs yesterday), **pending payments** (bookings with a balance), **upcoming bookings** for the next 7 days, open **housekeeping** tasks and maintenance issues
- **Room occupancy** gauge for tonight and the last 14 days
- **Monthly revenue vs expenses** chart for the last 12 months
- Alerts for guests due to check out and rooms that need cleaning before they can be sold

## 2. Front desk

The receptionist's main screen.

- **Room board** — every room by floor, colour-coded: *Available*, *Arriving today*, *Occupied*, *Maintenance*, *Blocked*, plus the cleaning state (*Clean / Dirty / Cleaning / Inspected*). Occupied rooms show the guest, the check-out date and the number of guests; *Due out* and *Late* tags stand out.
- Click a room to open the booking, **Walk-in check-in**, **Book this room**, or **Mark clean / Mark dirty**.
- Tabs: **Arrivals**, **Departures**, **In house** and **Checked out today**, each with a count.
- **Walk-in** — one form for the guest, ID and room; **Check in now** creates the booking and checks the guest in.

## 3. Bookings

### New booking

1. Choose **check-in and check-out dates**, adults and children. Nights are calculated.
2. Pick a **room** from the free rooms shown for those dates, or choose a **room type** and *Assign later*. Rooms that are booked, blocked or under maintenance are never offered, so double bookings are not possible.
3. The **rate** fills from the room type's tariff. Change it if needed, and add extra adults/children (charged per night) or a discount.
4. **Booking source** (Walk-in, Phone, Website, OTA, Agent, Corporate) with a reference such as the OTA booking ID, **meal plan** (EP / CP / MAP / AP), expected arrival time and special requests.
5. **Guest:** search a returning guest by mobile or name, or type the details: name, mobile, email, city, nationality, ID type and number, company and GSTIN. Add **other guests in the room** (name, age, relation).
6. **Advance:** enter the amount and mode. The suggested advance follows *Settings → Stay policy*.
7. **Confirm booking**, or **Check in now** if the guest is here today.

The estimated total including GST is shown at the bottom before you save.

### Calendar and list

- **Calendar** (tape chart) — rooms down the side, dates across the top. Bookings are coloured by status (*In house*, *Confirmed*, *Tentative*, *Checked out*). Click a booking to open it, or an empty future date to book that room.
- **List** — search and filter by status, source and dates; export to Excel.

### The booking window

Opening any booking shows the guest, room, dates, guest count and the live **room bill (folio)**: room nights, extra persons, every service charge, GST, total, paid and balance. Tabs show the other guests and the booking details.

| Stage | Actions |
|---|---|
| Confirmed / tentative | **Check in**, *Modify booking* (dates, guests, rate), *Assign / Change room*, *Take advance*, *Mark no-show*, *Cancel booking* (with a cancellation charge) |
| In house | **Charge** (add a service to the bill), **Payment**, *Extend / shorten stay*, *Change room* (optionally at the new room's rate), **Check out** |
| Checked out | **Invoice** (reprint), collect a remaining balance or **refund** an overpayment |

**Print** offers the **tax invoice** (or a proforma bill before check-out), a **booking confirmation**, and the **guest registration card (GRC)** for the guest to sign. **Send on WhatsApp** shares the booking with the guest.

## 4. Check-in and check-out

**Check-in**
- Assign or confirm the room, and record the ID type and number (mandatory if *Settings → Stay policy → ID proof mandatory* is on), vehicle number and where the guest is arriving from.
- **Early check-in charge:** if the guest arrives before the standard check-in time, a charge is suggested (a percentage of one night, from settings). You can change or clear it.

**Check-out**
- The final bill shows all nights, services and GST. **Late check-out** past the standard time suggests a charge.
- Early departure or overstay: the stay is adjusted to the actual date automatically.
- Take the final payment in any mode. If the guest settles later (e.g. a company account), allow the balance; it then appears under *Billing → Pending balances*.
- **Check out & print invoice** issues a GST invoice with a running invoice number, marks the room **dirty** and creates a cleaning task for housekeeping.

## 5. Guests

- Every guest with contact details, city, state, nationality, gender, date of birth, **ID proof (type, number and a photo)**, company and GSTIN, preferences and notes, and a **VIP** tag.
- **Stay history** — every past and upcoming stay with nights and amount; total stays, nights and spend.
- Filters: *In house*, *Repeat*, *VIP*, *Foreign nationals* and *Flagged*. Export to Excel.
- **Flag guest (blacklist):** a manager can flag a guest with a reason.
  - When anyone tries to book a flagged guest, the system stops with a warning.
  - Only users with the **guest_flag** permission (Administrator and Manager by default) can continue anyway, and every override is written to the activity log.
  - Other staff only see that the guest is flagged; the **reason is hidden** from them.

## 6. Billing and payments

- **Invoices** — every invoice with the guest, room, stay, GST, total and balance. Click one to open its booking. Export to Excel or PDF.
- **Payments received** — every advance, payment and refund with mode (Cash, UPI, Card, Bank, Other), reference and the staff member who took it. Totals for received, refunded and net.
- **Pending balances** — invoices that still have money due.

**How the bill is calculated**
- Room rent = rate per night × nights, plus extra adults/children per night, minus any discount.
- **GST on rooms** follows the slabs in *Settings → GST & invoices*. The default is **5% for a room tariff up to ₹7,500 per night, 18% above that** (GST rules effective 22 September 2025). The slabs are editable; please confirm the current rates with your CA.
- Services carry their own GST rate. CGST and SGST are split equally.
- Advances and part payments are deducted, and the invoice shows the balance. If a UPI ID is set, a pay-QR prints on invoices that have a balance.
- Refunds need the **refunds** permission.

## 7. Rooms and room types

- **Room types & tariffs** — e.g. Standard, Deluxe, Suite: tariff per night, adults and children included, extra adult and child charges, maximum occupancy, amenities, description.
- **Rooms** — number, floor, type, AC / Non-AC, an optional own tariff, **photos**, notes and active/inactive. Each room shows its recent guests, upcoming bookings, cleaning log and maintenance issues.
- **Status:** *Put under maintenance* or *Block room* (with a reason) to stop a room being sold, then *Make available* again.

## 8. Housekeeping

- **Room status** — the cleaning state of every room (*Clean, Dirty, Cleaning, Inspected*) with occupancy and arrival/departure markers. Tap a room to change it.
- **Tasks** — cleaning, turndown, deep clean, linen change and more, with priority (*Low / Normal / Urgent*) and the staff member assigned. Staff tap **Start** → **Done**; a supervisor **inspects** it. *My tasks* shows only your own. Check-out creates a cleaning task automatically.
- **Maintenance** — log an issue (e.g. "AC not cooling") with a priority, assign it, and optionally **put the room out of service** until it is fixed. **Mark resolved** with the resolution and cost; the cost can go to expenses.
- **Linen & laundry** — record linen sent to and received from the laundry, damaged items and stock in hand. The summary shows what is at the laundry right now.

The *Housekeeping* role sees only this screen.

## 9. Services

The catalogue of extras that can be added to a guest's bill: room service, food and beverages, laundry, extra bed, pickup/drop and cabs, minibar, spa and others. Each has a price, a unit (each / plate / piece / trip / night) and a GST rate. On a booking, use **Charge** to add a service, or a custom item with your own description and rate.

## 10. Staff

- **Staff** — profiles with role, phone, salary, joining date and login. Permissions can be adjusted per person. Deactivate a person to block their login.
- **Attendance & shifts** — staff clock in and out from the top bar. Managers can correct attendance and define shifts.
- **Payroll** — monthly salary from the days present, with deductions and advances. Paying a salary adds it to expenses.
- **Activity log** — every important action: bookings, check-ins and check-outs, charges, payments, refunds, guest flags and overrides, settings changes, logins.

## 11. Finance

- **Expenses** — electricity, water, laundry, groceries, maintenance, salaries and more, by category and payment mode.
- **Vendors & bills** — vendors you pay regularly, their bills with due dates, and full or partial payments. Unpaid and overdue totals are shown. Vendor payments are added to expenses automatically.
- **Cash register** — opening balance, cash in and out, and closing count with the difference.

## 12. Reports

Choose a date range (presets: Today, Yesterday, 7 days, 30 days, This month, Last month), then a report. Each one exports to **Excel** or **PDF**.

| Report | Shows |
|---|---|
| Revenue | room vs services revenue, daily or monthly, GST, services by category |
| Occupancy | daily occupancy %, **ADR** (average daily rate), **RevPAR**, occupancy by room type |
| Bookings & cancellations | bookings by source and status, average stay, booking lead time, cancellations and no-shows with lost revenue |
| Check-in / out | guest register of arrivals and departures with ID details (for police / Form-C records) |
| Payments | collections by mode, advances vs payments vs refunds, outstanding |
| Guests | new vs repeat guests, top cities, nationality, top guests |
| GST | room GST by slab, service GST, CGST/SGST, invoice-wise register |
| Expenses | by category and the full register |
| P&L & cash flow | revenue, expenses, net profit and margin, cash in and out, month by month, receivables and payables |
| Staff | bookings, check-ins, check-outs, rooms cleaned and days present per person |

## 13. Settings (administrator)

- **Business & branding** — property name, logo, brand colour, address, GSTIN, footer note, currency. Also *Show demo login buttons* — turn it **off** on a live system.
- **Stay policy** — property type, floors, standard check-in and check-out times, early check-in and late check-out charges, suggested advance, cancellation charge and policy text, whether ID proof is mandatory, and whether check-out marks the room dirty.
- **GST & invoices** — GST on/off, room GST slabs, default service GST, SAC code, round-off.
- **Numbering & payments** — booking and invoice prefixes, UPI ID, terms printed on invoices.
- **Backup & restore** — download or restore the full database.

## Roles and permissions

| Role | Default access |
|---|---|
| Administrator | everything, including settings and backup |
| Manager | everything except staff management and settings; can flag guests, approve overrides and give refunds |
| Receptionist | dashboard, front desk, bookings, guests, billing, housekeeping |
| Housekeeping | housekeeping only |
| Accountant | billing, reports, expenses, vendors and cash register |

An administrator can switch any individual permission on or off for any user from *Staff → Edit → Permissions*.
