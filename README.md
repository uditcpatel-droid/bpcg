# BPCG – Bhadaj Patidar Cricket Ground · Booking PWA

Mobile-first booking app for a cricket ground business: customers book slots and pay online without
creating an account, the owner manages everything from `/admin`.

Built with **Next.js 16 (App Router) + Tailwind CSS 4** on the front end and **MongoDB (Mongoose)** as
the database, with **Razorpay** for UPI / card / netbanking payments. Deployed on **Vercel**.

> The original brief asked for Supabase (Postgres). This build uses **MongoDB** instead, exactly as
> requested. See [Going from Supabase to MongoDB](#going-from-supabase-to-mongodb) for the mapping.

---

## Table of contents

1. [What is included](#what-is-included)
2. [Quick start (5 minutes)](#quick-start-5-minutes)
3. [Environment variables](#environment-variables)
4. [Folder structure](#folder-structure)
5. [Database: collections and schema](#database-collections-and-schema)
6. [Set up MongoDB (local or Atlas)](#set-up-mongodb-local-or-atlas)
7. [Set up Razorpay (test, then live)](#set-up-razorpay-test-then-live)
8. [Set up notifications (free and paid)](#set-up-notifications-free-and-paid)
9. [Cron jobs: reminders and daily summary](#cron-jobs-reminders-and-daily-summary)
10. [Deploy on Vercel + custom domain](#deploy-on-vercel--custom-domain)
11. [Excel export](#excel-export)
12. [Security notes](#security-notes)
13. [API reference](#api-reference)
14. [Admin guide (short version)](#admin-guide-short-version)
15. [Things you must fill in](#things-you-must-fill-in)
16. [Troubleshooting](#troubleshooting)

---

## What is included

**Customer side (no login)**

- Home page: hero, photo gallery slider, ground details, facilities, **live pricing table pulled from
  the database**, Google Maps button, Book Now, floating WhatsApp + Call buttons, Instagram link.
- 4-step booking: date → ground → slot (morning = fixed 3-hour blocks, night = choose 1/2/3… hours) →
  name, phone, optional email/notes + price summary. Already-booked and blocked slots are greyed out.
- Prices are calculated **only on the server** from the admin's current rates
  (weekday/weekend × morning/night × ground × hours, plus special-date rates).
- Payment through Razorpay, full amount or advance (fixed ₹ or %) depending on the admin's setting.
  The booking is confirmed only after the payment is verified server-side (signature check + webhook).
- A slot is **locked for 10 minutes** while the customer is paying and released automatically if the
  payment fails or the browser is closed.
- Confirmation page: Booking ID, PDF receipt download, Add-to-Calendar (.ics), WhatsApp share.
- **Check my booking** page (`/my-booking`) using phone number + Booking ID, plus a cancellation
  request that the owner approves.
- PWA: installable ("Add to Home Screen"), offline shell, works on mobile/tablet/desktop.
- Language toggle: **English / हिन्दी / ગુજરાતી**.

**Admin side (`/admin`, password + optional OTP)**

- Dashboard: today's and upcoming bookings, revenue today / this week / this month, 14-day chart,
  ground split.
- Calendar view of both grounds with booked / free / blocked slots per day.
- Bookings list with search and filters (date range, ground, status, paid/unpaid).
- Add manual / walk-in / phone bookings, block slots (rain, maintenance, tournament), edit or cancel a
  booking, mark cash payments, approve cancellation requests.
- Pricing manager (all rates, morning/night windows, special festival dates).
- Payment settings (full vs advance, ₹ or %, turn online payment off).
- Content manager (photos, phone numbers, WhatsApp, Instagram, facilities, announcement banner,
  cancellation policy, ground names and sizes).
- Notification settings (owner WhatsApp / email / Telegram, customer channels, reminder hours).
- Excel export with filters + monthly revenue sheet; optional daily auto-email to the owner.
- Browser notification bell: new bookings, payment failures and cancellation requests appear live.

---

## Quick start (5 minutes)

Requires **Node.js 18.18+** (20 or 22 recommended).

```bash
npm install
cp .env.example .env.local       # Windows PowerShell: Copy-Item .env.example .env.local
npm run seed                     # default pricing, settings and gallery photos
npm run dev                      # http://localhost:3005
```

Open:

| Page | URL |
| --- | --- |
| Home | `http://localhost:3005/` |
| Booking flow | `http://localhost:3005/book` |
| Check my booking | `http://localhost:3005/my-booking` |
| Admin panel | `http://localhost:3005/admin` (needs `ADMIN_PASSWORD` in `.env.local`) |

**You can run the whole app with no MongoDB and no Razorpay keys.** With no `MONGODB_URI` the data is
stored in `./.data/db.json`; with no Razorpay keys the payment step runs in a clearly-labelled
*simulated* mode so you can test a booking end to end. Add the real values before going live.

Production build:

```bash
npm run build
npm run start
```

### Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Turbopack dev server on `http://localhost:3005` |
| `npm run build` / `npm run start` | Production build and server |
| `npm run seed` | Write default pricing, settings and gallery photos (`-- --reset` to rewrite, `-- --samples` for demo bookings) |
| `npm run check` | Parse every server-side file (lib + API routes, JSX pages excluded) and report syntax errors in under a second |
| `npm run smoke` | End-to-end test against a running dev server: availability → quote → captcha → book → pay → receipt → status → cancel, then the whole admin API set, the Excel export, cron and the webhook. Creates test bookings, so run it on a development database only |

---

## Environment variables

Copy `.env.example` → `.env.local`. Full annotated list lives in that file.

| Variable | Required | Purpose |
| --- | --- | --- |
| `MONGODB_URI` | for real data | Mongo connection string (Atlas or local). Empty = file store in `.data/` |
| `APP_SECRET` | **yes** in production | Signs the admin session cookie and the captcha. 32+ random bytes |
| `ADMIN_PASSWORD` | **yes** to use `/admin` | Admin login password |
| `ADMIN_PASSWORD_HASH` | optional | bcrypt hash instead of a plain password (takes priority) |
| `ADMIN_OTP_REQUIRED` | optional | `true` = ask for a 6-digit code after the password (sent over Telegram/email/WhatsApp) |
| `ADMIN_SESSION_HOURS` | optional | Admin session lifetime, default `8` |
| `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` | for real payments | Razorpay API keys |
| `RAZORPAY_WEBHOOK_SECRET` | for real payments | Secret of the webhook you register in the Razorpay dashboard |
| `NEXT_PUBLIC_SITE_URL` | **yes** in production | `https://yourdomain.com` — used in receipts, share links, OG tags |
| `CRON_SECRET` | for cron jobs | Protects `/api/cron/*` |
| `TELEGRAM_BOT_TOKEN` | optional (free) | Owner alerts via Telegram bot |
| `RESEND_API_KEY`, `EMAIL_FROM` | optional (free tier) | Owner + customer emails |
| `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID` | optional (paid) | Automated WhatsApp messages (Meta Cloud API) |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_MESSAGES_SERVICE_SID` | optional (paid) | Customer SMS |
| `OWNER_WEBHOOK_URL` | optional | Any extra alert target (Slack / Zapier / Make) |

Generate the secrets:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

---

## Folder structure

```
app/
  layout.jsx                     metadata, SEO, OG tags, fonts, AppShell
  page.jsx                       home: hero, gallery, facilities, live pricing, map, CTA
  globals.css                    Tailwind v4 theme (green/white sporty palette)
  book/page.jsx                  4-step booking wizard
  confirmation/page.jsx          booking id, receipt, add-to-calendar, share
  my-booking/page.jsx            phone + Booking ID lookup, cancellation request
  admin/
    layout.jsx  page.jsx         shell + dashboard
    bookings/ calendar/ pricing/ blocked/ content/ settings/ export/
  api/
    public/config                site content, facilities, live pricing, languages, today
    public/availability          slots for a date + ground with booked/held/blocked reasons
    public/quote                 server price for ground+date+slot+hours
    captcha                    simple maths captcha for the booking form
    booking/create               lock slot + create pending booking + Razorpay order
    booking/verify               signature verification → confirm booking → notify
    booking/status               lookup by phone + booking id
    booking/cancel               cancellation request / cancel
    receipt/[code]               PDF receipt
    calendar/[code]              .ics file
    webhooks/razorpay            payment.captured / payment.failed handler
    admin/login|stats|calendar|bookings|pricing|settings|photos|blocked|upload|export|notifications
    cron/reminders               frees stale holds + sends 3-hour reminders
    cron/daily-summary           emails the day's Excel sheet to the owner
    og-cover.png                 Open Graph preview image
components/                       React UI (wizard, gallery, pricing table, admin shell, PWA tools)
lib/
  models.js                      Mongoose schemas (the database schema)
  store.js                       driver switch: MongoDB  ⇄  local JSON file
  localStore.js                  file store used when MONGODB_URI is empty
  repo.js                        all reads/writes (bookings, pricing, settings, locks, photos…)
  pricing.js                     server-side price, availability, advance-due calculation
  booking.js                     booking lifecycle, conflict checks, stale-payment sweep
  razorpay.js  pay.js            orders, signature verification, checkout loader
  excel.js  pdf.js  ics.js       dependency-free .xlsx / PDF / .ics generators
  notify.js                      Telegram, email, WhatsApp Cloud, Twilio SMS, webhook
  security.js                    admin session, captcha, rate limit, input validation
  i18n.js                        English / Hindi / Gujarati dictionaries
  time.js                        IST-safe date & time helpers
  view.js  http.js  defaults.js  presentation helpers, API helpers, first-run defaults
public/
  manifest.webmanifest  sw.js  icon.svg  icons/*.png  photos/*.svg  og placeholder
scripts/
  seed.mjs                       first-run data (pricing, settings, gallery, optional samples)
  make-icons.mjs                 regenerates the PWA icons (no image library needed)
  check-syntax.mjs               npm run check  – parses every server file, reports syntax errors
  smoke.mjs                      npm run smoke  – end-to-end customer + admin API test
vercel.json                      cron + headers for Vercel
```

---

## Database: collections and schema

Defined in [`lib/models.js`](lib/models.js). Database name: whatever `MONGODB_URI` points at
(commonly `bpcg`). Collections:

### `bookings`

| Field | Type | Notes |
| --- | --- | --- |
| `bookingCode` | String | unique Booking ID shown to the customer, e.g. `BPCG261103K7QP` |
| `date` | String | `YYYY-MM-DD` in **IST** (the ground's local date) |
| `ground` | String | `big` \| `small` |
| `session` | String | `morning` \| `night` |
| `startTime` / `endTime` | String | `HH:MM` 24 h IST |
| `hours` / `blockHours` | Number | 3 for a morning block, 1..n for night hours |
| `customer` | Object | `{ name, phone, email, notes }` |
| `pricingSnapshot` | Object | the rates used at booking time (audit trail) |
| `totalAmount` / `amountDueNow` / `amountPaid` | Number | rupees |
| `paymentMode` | String | `online` \| `cash` \| `offline` |
| `paymentStatus` | String | `pending` \| `paid` \| `failed` \| `refunded` |
| `razorpay` | Object | `{ orderId, paymentId, signatureId }` |
| `status` | String | `pending` \| `confirmed` \| `cancelled` \| `cancel_requested` \| `completed` |
| `source` | String | `online` \| `admin` \| `walk_in` \| `phone` |
| `cancelReason`, `remarks` | String | |
| `slotToken`, `expiresAt` | String / Date | payment hold reference |
| `notifiedAt`, `reminderSent` | Date / Boolean | notification bookkeeping |

Indexes: `bookingCode` (unique), `date`, `customer.phone`, `paymentStatus`, `status`,
`slotToken`, and a compound `{ date, ground, status }` for the calendar/availability queries.

### `slotLocks` — 10-minute payment holds

`{ key (unique, "ground|date|start|end"), ground, date, startTime, endTime, slotToken, expiresAt }`
with a **TTL index** on `expiresAt` (`expireAfterSeconds: 0`), so MongoDB deletes the lock itself.

### `pricing` — one document per ground, all editable

`{ ground (unique), weekdayMorning, weekendMorning, nightPerHour, blockHours, updatedAt }`

Defaults: big `4000 / 4500 / 2700`, small `3000 / 3500 / 2000` (₹, morning = per 3-hour block).

### `specialRates` — festival / tournament overrides

`{ date, ground ('big'|'small'|'both'), label, morning, nightPerHour }` — a `null` field means
"keep the normal rate".

### `settings` — single document `{ key: 'site', value: {...} }`

Business name, tagline, phone numbers, `whatsappNumber`, `instagramHandle`, Maps URL + embed query,
facilities, ground labels/sizes, `morningWindow`, `nightWindow`, `morningBlockHours`,
`maxAdvanceDays`, `slotLockMinutes`, `payment { onlineEnabled, mode, advanceType, advanceValue,
allowCashBooking }`, `cancellationPolicy`, `announcement`, `owner { whatsappNumber, email,
telegramChatId, notifyOn }`, `customerNotify { whatsapp, email, sms }`, `reminderHoursBefore`,
`languages`.

### `photos`

`{ url, caption, ground, order, createdAt }` — gallery images, managed from Admin → Content.

### `blockedSlots`

`{ date, ground, session, startTime, endTime, reason }` — rain, maintenance, tournaments.

### `customers`

`{ phone (unique), name, email, bookingCount, lastBookingAt }` — kept up to date on every booking.

### `notifications`

`{ kind, title, body, bookingCode, read, channels, createdAt }` — powers the admin bell and the
live "what happened" log (`channels` records which alerts were sent / skipped / failed).

---

## Set up MongoDB (local or Atlas)

**A. Local (fastest for development)**

```bash
# Windows: install MongoDB Community, or run a container
docker run -d --name bpcg-mongo -p 27017:27017 mongo:7
```

```
MONGODB_URI=mongodb://127.0.0.1:27017/bpcg
```

**B. MongoDB Atlas (free M0 cluster — what production should use)**

1. Create a free account at <https://cloud.mongodb.com> → **Build a Database → M0 (Free)**.
2. **Security → Database Access**: add a user (read/write) with a strong password. Atlas never uses
   a default password, so note it down.
3. **Security → Network Access**: add `0.0.0.0/0` (simplest for Vercel, whose outbound IPs rotate) or
   Vercel's IP ranges if you prefer to restrict it.
4. **Database → Connect → Drivers**: copy the string and put the password in it:

   ```
   MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>.mongodb.net/bpcg?retryWrites=true&w=majority
   ```

5. Run `npm run seed` once with that URI to write the default pricing and settings.
6. Vercel → Settings → Environment Variables: add `MONGODB_URI` (Production **and** Preview).

Collections and indexes are created automatically on first write (`autoIndex: true` in
[`lib/store.js`](lib/store.js)). Nothing else to do.

**Note for Vercel:** the connection is opened lazily per serverless function. The free M0 cluster is
fine for a single ground business; if you see connection timeouts under load, keep an Atlas *Serverless*
instance and append `?...&directConnection=false`.

### Going from Supabase to MongoDB

The brief's Supabase/Postgres tables map one-to-one onto the collections above:

| Supabase table | MongoDB collection |
| --- | --- |
| `bookings` | `bookings` |
| `customers` | `customers` |
| `payments` | embedded in `bookings.razorpay` + `paymentStatus` |
| `pricing` | `pricing` |
| `settings` | `settings` (single doc) |
| `photos` | `photos` |
| `blocked_slots` | `blockedSlots` |
| Postgres `slot_locks` + TTL | `slotLocks` + Mongo TTL index |
| Row Level Security | admin cookie auth in `lib/http.js` (`requireAdmin`) |

Money is stored as **rupee numbers** (`Number`) instead of Postgres `numeric`; dates are `YYYY-MM-DD`
IST strings plus real `Date` timestamps, so slot maths stays timezone-safe.

---

## Set up Razorpay (test, then live)

1. **Sign up** at <https://dashboard.razorpay.com> and complete KYC (PAN, bank account, GST if any).
   UPI / cards / netbanking become available after activation.
2. **Developer → API Keys → Generate Test Key Series.** Copy the Key ID (`rzp_test_…`) and Key Secret.
3. `.env.local`:

   ```
   RAZORPAY_KEY_ID=rzp_test_xxxxxxxxxxxx
   RAZORPAY_KEY_SECRET=xxxxxxxxxxxxxxxxxxxxxxxx
   ```

4. **Simulate a payment**: in test mode the checkout has a "Mock Success" / "Mock Failure" option —
   use it to test both paths, including the 10-minute slot lock and the release.
5. **Webhook** (this is what actually confirms bookings):
   - Developer → **Webhooks → Add New Webhook to test mode**
   - URL: `https://<your-domain>/api/webhooks/razorpay`
   - Secret: any strong string → put the same value in `RAZORPAY_WEBHOOK_SECRET`
   - Select events: **`payment.captured`**, **`payment.failed`**, **`refund.processed`**
     (`order.paid` / `order.created` are optional; the app also verifies the browser callback
     signature directly).
   - Save, then click **Test** on the webhook and confirm the request returns `200`.
6. **Go live**: Developer → API Keys → *Activate Live Mode* → generate live keys, replace the env vars,
   add a live webhook with the same endpoint and a new secret, and change
   `NEXT_PUBLIC_SITE_URL` to the production domain.

Payments are verified twice: the client callback is checked server-side with
`HMAC_SHA256(order_id|payment_id, key_secret)` in [`lib/razorpay.js`](lib/razorpay.js), and the
webhook body with `HMAC_SHA256(body, webhook_secret)` in
[`app/api/webhooks/razorpay/route.js`](app/api/webhooks/razorpay/route.js). The booking is only
marked `confirmed` + `paid` after a successful check, and the ground is re-checked for a clash before
confirmation.

---

## Set up notifications (free and paid)

Every event tries all configured channels and never blocks a booking if one fails. Results are stored
in `notifications.channels` so you can see what was delivered in the admin bell.

| Event | Owner gets | Customer gets |
| --- | --- | --- |
| Booking confirmed | WhatsApp Cloud (if set) + Telegram + email + admin browser notification | WhatsApp / SMS / email with full details |
| Payment failed | same channels | — |
| Cancellation requested | same channels | — |
| Slot starting in 3 h (cron) | — | WhatsApp / SMS / email reminder |

**Free option — Telegram (recommended for owner alerts)**

1. Talk to [@BotFather](https://t.me/BotFather) → `/newbot` → copy the token → `TELEGRAM_BOT_TOKEN`.
2. Open your bot and press **Start**. Get your numeric chat id from [@userinfobot](https://t.me/userinfobot).
3. Admin → **Payment & alerts** → paste the chat id into *Owner Telegram ID* → Save. Send a test booking.

**Free option — email (Resend)**

1. <https://resend.com> → create an API key → `RESEND_API_KEY`, verify a domain (or use the sandbox
   `onboarding@resend.dev` for testing), set `EMAIL_FROM`.
2. Admin → **Payment & alerts** → *Owner email*. Customer emails are sent when the booker provides one.

**Paid option — automated WhatsApp (Meta WhatsApp Cloud API)**

Automatic WhatsApp messages need the **WhatsApp Business Platform Cloud API**, a Meta Business account
and per-message conversation pricing (the first 1,000 service conversations each month are free;
customer-initiated ones are free within the 24 h window). Set up at
<https://developers.facebook.com/docs/whatsapp/cloud-api/get-started>, then add
`WHATSAPP_ACCESS_TOKEN` + `WHATSAPP_PHONE_NUMBER_ID` and the owner's number in Admin → Payment & alerts.
Twilio WhatsApp works too — point a template-free message at the same numbers if you already use Twilio.

**Paid option — SMS (Twilio)**: `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`,
`TWILIO_MESSAGES_SERVICE_SID`, then tick *SMS* in Admin → Payment & alerts. India SMS needs a
registered DLT template, so most owners keep WhatsApp/email.

**Browser push on the admin dashboard**: the bell in `components/AdminShell.jsx` asks for
notification permission and polls `/api/admin/notifications?since=…` every 20 seconds, raising a native
desktop/mobile notification for new events. No service subscription needed.

**Click-to-chat WhatsApp for customers** (always free): the floating button on the site uses a normal
`https://wa.me/<number>` link built from the number in Admin → Content.

---

## Cron jobs: reminders and daily summary

Both endpoints are guarded by `CRON_SECRET` (`Authorization: Bearer <CRON_SECRET>` or `?secret=<CRON_SECRET>`).

| Endpoint | What it does |
| --- | --- |
| `GET /api/cron/reminders` | Releases abandoned 10-minute holds and sends the "3 hours before your slot" reminder (once per booking) |
| `GET /api/cron/daily-summary` | Builds yesterday's booking sheet as `.xlsx` and emails it to the owner |

`vercel.json` ships the daily summary once a day (`0 5 * * *` = 10:30 IST). Vercel's **Hobby** plan only
allows daily cron runs, so the reminders job is left out. To run it every 15–30 minutes either:

- **Vercel Pro** — add it to `vercel.json`:

  ```json
  { "path": "/api/cron/reminders", "schedule": "*/15 * * * *" }
  ```

- **Any plan (free)** — use [cron-job.org](https://cron-job.org) or GitHub Actions:
  URL `https://yourdomain.com/api/cron/reminders?secret=YOUR_CRON_SECRET`, every 15 minutes.

Test manually:

```powershell
curl.exe -H "Authorization: Bearer $env:CRON_SECRET" https://yourdomain.com/api/cron/reminders
```

---

## Deploy on Vercel + custom domain

1. Push the repo to GitHub/GitLab.
2. <https://vercel.com> → **Add New → Project** → import the repo.
   Framework is detected as **Next.js**; build `npm run build`, start `npm run start` (leave defaults).
3. Settings → Environment Variables → add everything from `.env.example` for **Production** *and*
   **Preview**: `MONGODB_URI`, `APP_SECRET`, `ADMIN_PASSWORD`, `RAZORPAY_KEY_ID`,
   `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `NEXT_PUBLIC_SITE_URL`, `CRON_SECRET`,
   plus the notification keys you use.
4. Deploy. Then **again**: create the Razorpay *live* webhook on `https://<domain>/api/webhooks/razorpay`
   and redeploy if you changed any key.
5. Seed production data once from your machine:

   ```bash
   MONGODB_URI="mongodb+srv://..." npm run seed
   # PowerShell:
   $env:MONGODB_URI="mongodb+srv://..."; npm run seed
   ```

6. Custom domain: Project → **Settings → Domains → Add** → `bpcgcricket.com` (or a subdomain).
   At your registrar (GoDaddy/BigRock) set:
   - `A record` for `@` → `76.76.21.21`, or the `CNAME` Vercel shows for `www` → `cname.vercel-dns.com`
   - Delete conflicting parking records. DNS takes 5 minutes–24 h; Vercel issues the SSL certificate
     automatically.
7. Set `NEXT_PUBLIC_SITE_URL=https://www.yourdomain.com` and redeploy so receipts, OG previews and
   WhatsApp share links use the real domain.
8. PWA check on the live site: Chrome → address bar → *Install app*, or iOS Safari → Share →
   **Add to Home Screen**.

---

## Excel export

Admin → **Excel export**: choose date range, ground, booking status, payment status → *Download .xlsx*.
The sheet contains Booking ID, Date, Day, Ground, Session, Slot, Hours, Customer Name, Phone, Email,
Amount, Paid, Balance, Payment Status, Booking Status, Payment ID, Created At — plus a second
**Monthly revenue** sheet. `?type=monthly` exports only the revenue summary, and the daily cron emails
the same workbook to the owner. The generator is in [`lib/excel.js`](lib/excel.js) (no external Excel
dependency).

---

## Security notes

- **Server-side pricing**: the browser only sends ground/date/slot/hours. `POST /api/booking/quote` and
  the create route recompute everything from the database; the amount sent to Razorpay comes from the
  server's own quote. `lib/pricing.js` is the only place rates are applied.
- **Double-booking prevention**: `slotLocks` (10 min, Mongo TTL) + an overlap check on
  `pending/confirmed/cancel_requested` bookings + a final `assertRangeStillFree` re-check before a
  booking is confirmed. Admin manual bookings also clash-check, with an explicit "override" the owner
  must tick.
- **Payment integrity**: HMAC signature verification of the checkout callback, plus webhook signature
  verification. Bookings never flip to `paid` from a client request alone.
- **Admin auth**: password (or bcrypt hash) → signed, `HttpOnly`, `SameSite=Lax`, `Secure`-in-production
  cookie; optional OTP second factor; login rate-limited to 6 tries / 5 minutes; every `/api/admin/*`
  route calls `requireAdmin` and rejects cross-origin writes (CSRF guard).
- **Spam & validation**: maths captcha on the booking form, hidden honeypot field, per-IP rate limits on
  booking/cancel/status endpoints, strict phone/date/time/length validation in `lib/security.js`, and
  only `jpg/png/webp/avif` ≤ 5 MB on photo upload.
- **Cookies/secrets**: no API key is ever exposed to the browser except the public
  `RAZORPAY_KEY_ID`. `NEXT_PUBLIC_SITE_URL` is only a URL.

---

## API reference

Public (no auth):

| Method & path | Purpose |
| --- | --- |
| `GET /api/public/config` | content, facilities, live pricing, payment mode, languages, `today`, `maxDate`, `slotLockMinutes` |
| `GET /api/public/availability?date&ground` | every slot with price, due-now amount and `available / booked / blocked / held` reason |
| `POST /api/public/quote` | authoritative price for `{date, ground, session, startTime, hours}` |
| `GET /api/captcha` | challenge for the booking form |
| `POST /api/booking/create` | lock slot, create pending booking, create Razorpay order |
| `POST /api/booking/verify` | verify signature → confirm → notify (also `PATCH` to report a failure) |
| `POST /api/booking/status` | `{phone, code}` → booking status (no login) |
| `POST /api/booking/cancel` | request cancellation / cancel an unpaid booking |
| `GET /api/receipt/<code>?phone=` | PDF receipt |
| `GET /api/calendar/<code>?phone=` | `.ics` add-to-calendar file |
| `POST /api/webhooks/razorpay` | Razorpay webhook receiver |

Admin (cookie auth):

`GET/POST/DELETE /api/admin/login` · `GET /api/admin/stats` · `GET /api/admin/calendar?month&ground` ·
`GET/PATCH/POST /api/admin/bookings` · `GET/POST/PATCH /api/admin/pricing` ·
`GET/PATCH /api/admin/settings` · `GET/POST/DELETE /api/admin/photos` ·
`GET/POST/DELETE /api/admin/blocked` · `POST /api/admin/upload` · `GET /api/admin/export` ·
`GET /api/admin/notifications?since=`

---

## Admin guide (short version)

Full walkthrough, in plain language, is in **[ADMIN-GUIDE.md](ADMIN-GUIDE.md)**. The daily loop:

1. `/admin` → password (and the OTP code if you enabled it) → **Dashboard**.
2. New booking arrives → bell rings, row appears in *Today's bookings*, and you get Telegram/WhatsApp/email.
3. Walk-in paying cash? **Bookings → Add manual booking** → choose ground/date/time → `cash` → Save.
4. Raining or a tournament? **Blocked slots → add the date, ground and time** — those hours disappear
   from the public booking page instantly.
5. Prices change? **Pricing** → edit the four rates or the morning/night windows → Save. Festival day?
   **Special dates → add the date and the override price.**
6. Money setup? **Payment & alerts** → full or advance, ₹ or %, and whether online payment is on.
7. Month close? **Excel export** → pick the range → download, or check the *Monthly revenue* sheet.
8. Content changes (photos, WhatsApp number, announcement)? **Content & photos**.

---

## Things you must fill in

Placeholders from the brief that only you know — all of them live in **Admin → Content & photos**:

- [ ] **WhatsApp number** for the floating click-to-chat button.
- [ ] **Instagram handle** (without `@`).
- [ ] **6–10 real photos** of both grounds (Admin → Content → Photos → *Upload* on a self-hosted
  server, or *Add by URL* with links from Cloudinary / ImgBB / your S3 / Google Drive direct link —
  Vercel's filesystem is read-only, so URLs are the easiest there).
- [ ] Owner alert targets: Telegram chat id and/or email and/or WhatsApp number
  (Admin → Payment & alerts).
- [ ] Confirm the Google Maps link and the map search query
  (currently `https://share.google/G9Wi5AUWegHrgX3Zb` / "Bhadaj Patidar Cricket Ground, Ahmedabad").
- [ ] Cancellation policy text and the announcement banner.
- [ ] Morning/night time windows and whether the 3-hour block should change.

---

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `/admin` says "Set ADMIN_PASSWORD …" | Add `ADMIN_PASSWORD` (or `ADMIN_PASSWORD_HASH`) to `.env.local`, restart `npm run dev` |
| Booking says "Razorpay not configured" / shows *simulated payment* | `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` are empty. Expected before you add keys |
| Payment succeeds but booking stays `pending` | The webhook is missing or the secret differs. Add the webhook, restart, or just let `/api/booking/verify` confirm it |
| `MongooseServerSelectionError` | Atlas Network Access doesn't allow your IP → add `0.0.0.0/0` (or your IP) |
| Prices look wrong on the site | Check Admin → Pricing (morning rates are **per 3-hour block**, night is **per hour**) and the special-date list |
| Gallery is empty | Add photos in Admin → Content → Photos (until then the slider shows colour tiles) |
| No owner alert arrives | Admin → Payment & alerts → check the channel fields; the notification log shows `sent / skipped / failed` per channel |
| Old bookings hold a slot forever | Run `/api/cron/reminders` (or just wait — the Mongo TTL deletes locks at `expiresAt`) |
| Port 3005 already in use | `npx next dev -p 3006` |
| "Too many requests" while testing | Rate limits are per IP per route: wait 60 s or restart the dev server (counters are in memory) |

---

### License

Provided for the business that commissioned it. Replace the placeholder contact details before launch.
