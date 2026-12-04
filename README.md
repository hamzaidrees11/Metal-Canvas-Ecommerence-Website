# Metal Canvas — Decorative Metal Shelves, Art Pieces & Custom Metalwork (`metalcanvas.me`)

Full-stack e-commerce platform & bespoke custom-design studio for handcrafted decorative metal shelves, sculptures, tabletop art pieces, planter & console stands, jali room partitions, Islamic calligraphy, HD metal prints, clocks, and house/office signage — built in Lahore, Pakistan with PKR (`Rs`) pricing and local payment methods.

## Features

- **Ready-Made Storefront & Catalog (8 Categories):** Decorative Shelves, Art Pieces & Sculptures, Stands & Tabletop Decor, Screens & Partitions, Islamic Art, Metal Prints, Clocks, and Name Plates & Signage — with search, category/price/in-stock filters, sorting, pagination, wishlist, image galleries, size/finish variants, and verified customer reviews.
- **Custom Design Studio (`/custom-design`):** Dedicated bespoke order builder where customers choose the item type, enter custom dimensions (W × H × D), select finish/wood combo, upload up to 3 reference photos/sketches, and receive a tracked Request Number (`CR-...`), email confirmation, and WhatsApp fast-track.
- **Per-Product Personalisation:** Custom text & photo/logo uploader directly on customisable products (shelves, console stands, room partitions, metal prints, and house name plates).
- **Cart & Pakistan Checkout:** Persistent cart with live server price/stock sync, free-delivery meter, promo/coupon codes (`WELCOME10`, `METAL500`), Pakistani province & mobile validation, saved customer addresses, and **Cash on Delivery (COD)**, **JazzCash**, **Easypaisa**, and **Bank Transfer**.
- **Order Tracking & Email Notifications:** Guest order tracking (`/track`) with visual progress timeline & courier tracking numbers, privacy-protected order receipts, and SMTP email notifications (`nodemailer`) for orders, status updates, custom quotes, password resets, and inquiries.
- **Customer Accounts:** Registration, `httpOnly` JWT sessions, forgot/reset password flow, editable profile & saved delivery address, order history, and custom design request quotes.
- **Complete Admin Panel (`/admin`):**
  - Revenue & KPI overview dashboard
  - **Orders:** Search/filters, courier & tracking # updates, safe stock restocking on cancel/un-cancel, printable invoices (`/admin/orders/[id]/invoice`), and CSV export
  - **Custom Designs (`/admin/custom-orders`):** View reference photos, set PKR quotes, update workflow status (`NEW → QUOTED → APPROVED → IN PRODUCTION → COMPLETED`), email updates, and send pre-filled WhatsApp quotes
  - **Products:** Full CRUD with multi-image galleries, dynamic size/finish variant editor, and customisation toggle
  - **Categories, Coupons, Customers, Reviews Moderation, Inquiries Inbox & Live Store Settings** (`/admin/settings`) to update phone, WhatsApp, email, shipping rules, and JazzCash/Easypaisa/Bank details without touching code.
- **Policies & Trust Pages:** `/about`, `/contact`, `/faq`, `/policies/shipping`, `/policies/returns`, `/policies/privacy`, `/policies/terms`.

## Tech Stack

- **Framework:** Next.js 16 (App Router) + React 19
- **Database:** SQLite via Prisma 7 (`@prisma/adapter-better-sqlite3`)
- **Auth & Security:** `bcryptjs`, `jose` JWT cookies, sliding-window rate limiting
- **Email:** `nodemailer` (SMTP optional; logs dev previews when unconfigured)
- **Styling:** Custom Vanilla CSS design system (`app/globals.css`)

## Local Setup

```bash
cp .env.example .env
npm install
npx prisma migrate dev
npx prisma generate
npm run db:seed
npm run dev
```

Open `http://localhost:3000` in your browser.
Default seeded admin login (set in `.env`): `admin@metalcanvas.pk` / `admin123` — update in `.env` before deploying and update your real WhatsApp/Phone/Bank/JazzCash details inside **Admin → Store Settings** (`/admin/settings`).

## Deploy on Microsoft Azure (App Service — Linux)

1. Connect this GitHub repository in **Azure Portal → Web App → Deployment Center** (Node 22 LTS, Linux).
2. Configure environment variables:
   - `DATABASE_URL` = `file:/home/data/dev.db`
   - `UPLOAD_DIR` = `/home/data/uploads`
   - `AUTH_SECRET` = a long random secret string (required in production)
   - `NEXT_PUBLIC_SITE_URL` = `https://your-domain.pk`
   - `ADMIN_EMAIL` & `ADMIN_PASSWORD`
   - Optional `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`
3. Set Startup Command to `npm run start:azure`.
