# Metal Canvas — Decorative Metal Shelves, Art Pieces & Custom Metalwork (`metalcanvas.me`)

Full-stack e-commerce platform & bespoke custom-design studio for handcrafted decorative metal shelves, sculptures, tabletop art pieces, planter & console stands, jali room partitions, Islamic calligraphy, HD metal prints, clocks, and house/office signage — built for Pakistan with PKR (`Rs`) pricing and local payment methods.

## Features

- **2 Main Categories (`Ready Made` & `Custom`) + Dynamic Sub-Categories:** Decorative Shelves, Stands & Tabletop Decor, Art Pieces & Sculptures, Screens & Partitions, Islamic Art, Metal Prints, Clocks, Name Plates & Signage, Custom Shelves & Stands, Custom Partitions & Art — all managed hierarchically in `/admin/categories`.
- **Visual Page Customizer (`/admin/customize`):** Edit website color theme (5 presets), top announcement bar, hero headings/photos/stats, Ready Made & Custom cards, trust bar, workshop section, section visibility toggles, About story, and footer directly from the Admin Panel.
- **Custom Design Studio (`/custom-design`):** Customers select item type, enter dimensions & finish, upload up to 3 reference photos/sketches, and receive a tracked Request # (`CR-...`), email alert, and WhatsApp fast-track.
- **Storefront & Pakistan Checkout:** Multi-image galleries, size/finish variants, per-product customisation uploads, reviews, wishlist, live cart sync, promo codes (`WELCOME10`, `METAL500`), guest order tracking (`/track`), and COD / JazzCash / Easypaisa / Bank Transfer.
- **Complete Admin Panel (`/admin`):** Dashboard KPIs, Orders (search/filter, courier & tracking #, printable invoices, CSV export, safe cancel restocking), Custom Design Orders (PKR quotes + WhatsApp quote button), Products, Categories, Coupons, Customers, Reviews moderation, Inquiries inbox, and live Store Settings (`/admin/settings`).

## Tech Stack

- **Framework:** Next.js 16 (App Router) + React 19
- **Database:** PostgreSQL via Prisma 7 (`@prisma/adapter-pg` + `pg`) — Heroku Postgres ready
- **Image Storage:** Cloudinary (`cloudinary`) with local disk fallback for dev
- **Auth & Security:** `bcryptjs`, `jose` JWT `httpOnly` cookies, rate limiting
- **Email:** `nodemailer` (optional SMTP)

## Deploy on Heroku (`metalcanvas.me`)

This repository is pre-configured with `Procfile`, PostgreSQL Prisma migrations, automatic first-boot seeding (`scripts/heroku-release.mjs`), and Cloudinary uploads.

1. **Create a free Cloudinary account** at https://cloudinary.com and copy your `Cloud Name`, `API Key`, and `API Secret`.
2. **Create a Heroku App** at https://dashboard.heroku.com (Region: **Europe** recommended for Pakistan).
3. **Add Heroku Postgres:** Go to **Resources → Add-ons** and add **Heroku Postgres** (`DATABASE_URL` is configured automatically).
4. **Connect GitHub:** Go to **Deploy → Deployment method → GitHub**, connect `Metal-Canvas-Ecommerence-Website` (`main` branch), and enable automatic deploys.
5. **Set Config Vars (`Settings → Reveal Config Vars`):**
   - `AUTH_SECRET` = a long random secret (48+ chars)
   - `NEXT_PUBLIC_SITE_URL` = `https://www.metalcanvas.me`
   - `ADMIN_EMAIL` = your admin email
   - `ADMIN_PASSWORD` = a strong admin password
   - `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
   - *(Optional for live emails)* `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`
6. **Click Deploy Branch (`main`).** During release phase, Heroku automatically runs `npx prisma migrate deploy` and seeds the starter catalog & admin once on an empty database.
7. **Connect Custom Domain `metalcanvas.me`:**
   - In Heroku **Settings → Domains**, add `www.metalcanvas.me` and `metalcanvas.me`.
   - Add the provided CNAME DNS Target for `www` (and ALIAS / Cloudflare flattened CNAME for `@`) at your domain registrar.
   - Enable **Automated Certificate Management (ACM)** under **Settings → SSL Certificates** for free HTTPS.
8. **First Login:** Visit `https://www.metalcanvas.me/login`, log in with your `ADMIN_EMAIL` / `ADMIN_PASSWORD`, and update your real WhatsApp, phone, email, JazzCash, Easypaisa & Bank IBAN inside **Admin → Store Settings** (`/admin/settings`).

## Local Setup (PostgreSQL)

```bash
cp .env.example .env
# Set DATABASE_URL to your local Postgres (or Neon/Supabase free Postgres URL)
npm install
npx prisma migrate deploy
npm run db:seed
npm run dev
```
