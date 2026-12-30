# spotaya — E-Commerce Storefront & Admin

Bilingual (English LTR default + Casual Egyptian Arabic RTL) D2C e-commerce web app for **spotaya**, built with Next.js 16 App Router, TypeScript, Tailwind CSS v4, Drizzle ORM, and PostgreSQL (with automatic local PGlite fallback for development).

## Quick Start (Local Development)

```bash
npm install
npm run assets      # Builds web logo & app icon from "Spotaya nbg Logo.png"
npm run db:setup    # Runs migrations & seeds the local PGlite DB (.data/pglite)
npm run dev         # Starts http://localhost:3000 (redirects to /en)
```

- **Storefront (EN default):** `http://localhost:3000/en`
- **Storefront (Arabic RTL):** `http://localhost:3000/ar`
- **Admin Dashboard:** `http://localhost:3000/admin` (local dev password: `spotaya-admin`, or set `ADMIN_PASSWORD`)

## Production Deployment (Vercel + Supabase)

Connect this repo to Vercel + Supabase and configure the environment variables (see `.env.example`):

- `DATABASE_URL` (or auto-injected `POSTGRES_PRISMA_URL` / `POSTGRES_URL`) — Supabase transaction pooler (port `6543`) for runtime queries
- `DIRECT_DATABASE_URL` (or auto-injected `POSTGRES_URL_NON_POOLING`) — Supabase direct Postgres URL (port `5432`) for Drizzle migrations
- `NEXT_PUBLIC_SUPABASE_URL` — your Supabase project URL (`https://<ref>.supabase.co`)
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` — Supabase publishable key (`sb_publishable_*`)
- `SUPABASE_SECRET_KEY` (or legacy `SUPABASE_SERVICE_ROLE_KEY`) — Supabase secret key (`sb_secret_*`) for durable product photo uploads via Supabase Storage
- `ADMIN_PASSWORD` — strong admin password
- `ADMIN_SESSION_SECRET` — random 32+ character secret for HMAC cookie signing
- `NEXT_PUBLIC_SITE_URL` — canonical production URL (auto-falls back to `VERCEL_PROJECT_PRODUCTION_URL`)
- Optional: `TELEGRAM_BOT_TOKEN` + `TELEGRAM_CHAT_ID` (comma-separated; setup steps at `/admin/telegram`) and/or `RESEND_API_KEY` + `ORDER_ALERT_EMAIL` for instant new-order alerts, `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` for distributed rate limiting, and `NEXT_PUBLIC_META_PIXEL_ID` / `NEXT_PUBLIC_TIKTOK_PIXEL_ID` / `NEXT_PUBLIC_GA_MEASUREMENT_ID`

Run migrations and initial seed once against your Supabase Postgres database:

```bash
npm run db:setup
npm run build
npm run start
```

## Key Features Implemented

- **Mobile-First Phone UX + Dark/Light Theme:** Built for Instagram & TikTok mobile traffic (44px+ tap targets, sticky mobile Add-to-Cart & Bundle CTA bars coordinated with the minimal WhatsApp float and `safe-area-inset-bottom`, swipeable multi-photo galleries + zoom lightbox, React Bits–inspired Glue Dots / SpotlightCard / Magnetic / ClickSpark motion, and Dark default + Light theme toggle).
- **Bilingual Storefront (EN LTR default / AR RTL):** Product & bundle names stay in English; UI copy, specs, descriptions, governorates, and policy localize into casual Egyptian Arabic.
- **Hero Chair Comparison, Shop Filters & Swatches:** Side-by-side `Everyday Trunk Chair` vs `Pro Trunk Chair` comparison (`/en/compare`), search/sort/colorway filtering on `/en/shop`, and solid + multi-color leaf-print swatch selectors.
- **Mix-and-Match Bundle Builder:** Live colorway preview, 1-click presets (`Mix one of each` / `All same color`), bundle quantity selector, and slot-by-slot stock enforcement (`/en/bundles/[slug]`).
- **Automatic Discount & Promo Codes:** Automatic **10% off orders strictly over EGP 700**, plus non-stacking promo codes (whichever saves more applies) and 1-tap in-cart upsells.
- **Bundle-Gated Free Gifts:** Any bundle unlocks a **free individual party game** (shopper-selectable in cart/checkout); the 4-chair + table **Squad Trunk Kit / Pro** also unlocks the gift-only **Trunk Organizer Box**.
- **Egypt Checkout (COD + InstaPay):** North Egypt governorates active by default (all 27 seeded and toggleable in Admin). COD orders **≤ EGP 850** subtotal confirm directly; COD orders **> EGP 850** route to **WhatsApp confirmation** so admins can confirm and decide on a deposit. Checkout supports idempotency keys and session-persisted inputs across EN ↔ AR switches.
- **Guest Order Tracking, Receipts & Returns Policy:** Visual order status stepper + breakdown by order number + Egyptian mobile (`/en/track`), privacy-protected receipt links (`noindex`, `no-referrer`), and returns policy (`/en/returns`, chairs & tables only).
- **SEO & Attribution:** Dynamic Open Graph images, `Product`/`Offer`/`Organization` JSON-LD, `sitemap.xml`, `robots.txt`, UTM capture on orders, and configurable Meta Pixel / TikTok Pixel / GA4 hooks.
- **Tailored Client Admin Dashboard (`/admin`):** Orders + 1-click status transitions + Standard/Bosta/Mylerz CSV export + printable packing slips + manual Instagram/WhatsApp DM order creation (`/admin/orders/new`), Products/Variants/Specs/Stock + Supabase Storage multi-photo upload, Bundles + Slot Builder, Promo Codes (Cairo timezone), Shipping Zones, and Store Settings (1-click seasonal switching: Winter / Summer / Core).

## Scripts

- `npm test` — Vitest unit + in-memory Postgres integration suite
- `npm run typecheck` — TypeScript check
- `npm run lint` — ESLint
- `npm run build` — Production Next.js build
- `npm run db:setup -- --reset` — Wipe and re-seed local PGlite DB
