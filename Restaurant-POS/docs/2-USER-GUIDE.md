# Restaurant POS — User Guide

This guide is for owners, managers, cashiers, waiters and kitchen staff. Every screen is in the left sidebar. Each person only sees the screens their role allows (see *Roles and permissions* at the end).

**Shortcuts:** the **New order** button in the top bar opens the POS from anywhere. Search boxes filter as you type. Every list with an **Export** button can be downloaded as Excel or PDF.

---

## 1. Dashboard

A summary of the business for today:

- **Today's sales**, change vs yesterday, **total / pending / completed orders**, cancelled orders
- **Today's expenses** and the **profit estimate** (sales excluding GST minus expenses)
- **GST collected**, discounts given, **tables occupied**
- **Sales vs expenses** chart with *Daily / Weekly / Monthly* views
- **Best-selling items** for today, 7 days or the month
- Payment-mode split, and alerts for QR orders waiting for approval and low stock

## 2. POS / New order (billing)

1. Choose the order type: **Dine-in**, **Takeaway** or **Delivery**. For dine-in, pick the table.
2. Tap items to add them. Use the category tabs, the *Veg / Non-veg* filter or the search box (type and press **Enter** to add the first match).
3. Items with **sizes/variants** or **add-ons** open a small window to choose them.
4. Change quantity with **+ / −**. Add a note per item (e.g. "less spicy").
5. Optional: enter the customer's mobile number. Existing customers are found automatically; new ones are saved with the bill.
6. Then either:
   - **Send KOT** — sends the items to the kitchen and keeps the order open (dine-in). Add more items later and send another KOT.
   - **Pay & close** — opens the payment window straight away (typical for takeaway).

### Payment window (settle bill)

- **Discount:** a percentage, a fixed amount, or a **coupon code**. Only users with the *discount* permission can give discounts.
- **Loyalty points:** if the customer has points, **Use max** redeems them.
- **Payment modes:** Cash, UPI, Card or others. **Add payment mode** splits one bill across several modes (e.g. ₹500 cash + rest UPI). **Exact amount** fills the balance. For cash, the change to return is shown.
- **Split equally** divides the bill between a number of people.
- A bill can be saved as **partly paid**. The due amount appears in *Bills* and on the customer's profile.
- After settling, **Print bill** prints a GST invoice on a 58 mm / 80 mm thermal printer or A4 (set in *Settings → Printing*). If a UPI ID is set, the bill carries a UPI QR code.

## 3. Tables

- **Floor view** shows every table by area, colour-coded: Free, Occupied, Reserved, Cleaning, Blocked. Occupied tables show the running amount and time.
- Click a table to: start a **new order**, **add items / view the order**, **Bill & settle**, **Move to another table** (transfer), **Merge with another table**, **Reprint last KOT**, **Mark for cleaning / Mark free**, or **Block** it.
- **Reservations** tab: create a reservation (guest, phone, party size, time, table or *assign later*). Then *Seat guests & open order*, *Mark no-show* or *Cancel*.
- **Manage tables**: add and edit tables with their name, area/section and number of seats. Each table gets its own QR code automatically.

## 4. Running orders and KOT

- **Live board** — columns for *QR — to accept*, *New*, *Preparing*, *Ready to serve* and *Served · awaiting bill*.
- Click an order to see its KOTs and items. From there you can **add items**, **cancel an item or the whole order** (a reason is required and recorded), **split the bill** (move selected items to a separate bill) or open **Bill**.
- **Order history** lists every order with filters for date, type and status.

## 5. Kitchen display (KDS)

A dark, large-text screen for a kitchen tablet or TV. It is the only screen the *Chef* role sees.

- Every KOT appears as a ticket with the table, order type, items, notes and time since it was sent. Tickets older than the alert time (default 15 minutes, in *Settings → Kitchen & stock*) turn red.
- Tap **Start cooking** → **Ready** → **Served**. Waiters see each change on the Tables and Orders screens.
- **Out of stock** lets the kitchen mark a dish as unavailable. It disappears from the POS and the QR menu immediately.
- The screen refreshes automatically.

## 6. Bills

- Every bill with its type, customer, amount, GST, payment mode and status (*Paid*, *Partly paid*, *Unpaid*, *Cancelled*, *Refunded*).
- Filter by date, payment mode, type or status, and search by bill number or customer.
- Click a bill to **reprint** it, send it on **WhatsApp**, **receive a pending payment**, **refund** (full or partial) or **cancel (void)** it with a reason. Cancelling and refunding need the *bill_cancel* permission.

## 7. Menu

- **Categories** — create, sort and hide categories.
- **Menu items** — name, category, price, photo, description, **Veg / Non-veg / Egg**, *special* tag and availability.
  - **Variants / sizes** (e.g. Half / Full, Regular / Large), each with its own price.
  - **Add-ons** (e.g. extra cheese) with prices.
  - **Recipe**: link the stock ingredients and quantities used per portion. Each sale then deducts stock automatically, and the screen shows the estimated food cost per portion.
- Turning an item **Out of stock** or changing a price updates the POS and the QR menu **immediately**.

## 8. QR menu and ordering

- Each table has a QR code. **Print QR cards** prints them all, ready to stick on the tables.
- When guests scan the code they see the **live menu** with photos, prices, Veg/Non-veg marks, variants and add-ons. Price changes, new items and out-of-stock items show up right away; the open menu refreshes itself every 30 seconds, and guests can follow their order's status.
- Guests add items to their cart and place the order. With **Require staff approval** on (recommended, in *Settings → QR ordering*), the order waits in *Running orders → QR — to accept* and an alert appears in the top bar. Staff **Accept** it (the KOT goes to the kitchen) or **Reject** it.
- Guests can leave **feedback** (rating and comments) from the same page.
- **QR links point to:** set *Settings → QR ordering → Public URL* to your live address (e.g. `https://pos.yourrestaurant.com`) so the printed codes always open the right site.

## 9. Inventory

- **Stock** — raw materials (e.g. paneer, oil, flour) with unit, cost, current quantity, minimum level, shelf life and usual supplier.
  - **Low stock only** shows items at or below their minimum. The dashboard alerts too.
  - **Adjust** records *Stock in*, *Stock out*, *Wastage* (with a reason) or a *Physical count*.
  - **Stock ledger** shows every movement: purchases, sales consumption (from recipes), wastage and adjustments.
  - **Expiry alerts** for batches about to expire.
- **Purchases** — record a supplier bill with items, quantities, rates and expiry dates. Stock is added automatically. Record full or partial payment; unpaid amounts show as supplier dues.
- **Suppliers** — contact details, GSTIN, total purchases and outstanding balance. Paying a supplier also creates an expense entry.

## 10. Customers (CRM)

- Customer profiles are created automatically from the mobile number on bills, or added by hand.
- Each profile has visits, total spent, **order history**, **favourite dishes**, preferences and notes, tags, **birthday and anniversary**, **loyalty points** with their history, feedback and pending dues.
- **Birthdays & anniversaries** lists upcoming dates, with a **Send offer** WhatsApp button.
- **Loyalty:** points are earned per ₹100 spent and redeemed at billing. The rates are set in *Settings → Loyalty*. Managers can adjust points by hand.
- **Feedback** — ratings and comments from the QR menu and staff entries.
- **Coupons** — percentage or flat discount codes with a minimum bill, maximum discount, validity dates and a usage limit.

## 11. Staff

- **Staff** — profiles with role, phone, salary, joining date and login. Each person's permissions can be adjusted beyond the role defaults. Deactivate a person to block their login.
- **Attendance & shifts** — staff **Clock in / Clock out** from the top bar. Managers can mark or correct attendance. Define shifts (e.g. Morning 9–5).
- **Payroll** — monthly salary calculated from the days present. Pay it with deductions or advances; the payment is added to expenses.
- **Activity log** — who did what and when: bills, cancellations, refunds, discounts, price changes, logins.

## 12. Finance

- **Expenses** — rent, electricity, gas, salaries and so on, by category and payment mode. Purchases, supplier payments and salaries are added automatically.
- **Cash register** — open the drawer with an opening balance, record cash *in / out* during the day, and close it with a counted amount. The system shows the expected cash and any difference.
- **Profit & loss** and **outstanding payments** are under *Reports*.

## 13. Reports

Pick a date range, then a report. Every report exports to **Excel** or **PDF**.

| Report | Shows |
|---|---|
| Sales | daily sales, orders, average bill, discounts, GST |
| Items | quantity and revenue per dish (best and worst sellers) |
| Categories | revenue by menu category |
| Payments | cash / UPI / card split, refunds |
| GST | taxable value, CGST, SGST per day — for GST returns |
| Expenses | by category, plus the full expense register |
| Profit & loss | revenue, food cost (from recipes), wastage, gross profit, expenses, net profit, receivables and payables, month by month |
| Staff | bills, sales and guests served per staff member |
| Hourly | busiest hours of the day |
| Cancellations | cancelled orders, items and bills with reasons |

## 14. Settings (administrator)

- **Business & branding** — name, logo, brand colour, address, GSTIN, footer note, currency. Also *Show demo login buttons* — turn it **off** on a live system.
- **Tax & billing** — GST on/off and rate, prices inclusive or exclusive of tax, service charge, packaging and delivery charges, round-off.
- **Printing** — paper size (58 mm / 80 mm / A4), logo on bills, automatic KOT and bill printing, FSSAI number, UPI ID for the payment QR.
- **Loyalty** — points per ₹100, value of a point, minimum points to redeem.
- **QR ordering** — on/off, staff approval, welcome text, public URL.
- **Kitchen & stock** — KDS alert time, low-stock alerts.
- **Backup & restore** — download or restore the full database.

## Roles and permissions

| Role | Default access |
|---|---|
| Administrator | everything, including settings and backup |
| Manager | everything except staff management and settings |
| Cashier | POS, billing, orders, tables, customers, discounts |
| Waiter / Captain | POS, orders, tables |
| Chef / Kitchen | Kitchen display only |

An administrator can switch any individual permission on or off for any user from *Staff → Edit → Permissions*.
