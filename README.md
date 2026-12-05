<div align="center">
  <a href="https://evenzza.in">
    <img src="./public/evenza-readme-hero.svg" alt="Evenza — AI-Powered Event Discovery & Management Platform" width="100%" />
  </a>

  <br />

  <p>
    <a href="https://evenzza.in"><img src="https://img.shields.io/badge/LIVE_PLATFORM-evenzza.in-9333ea?style=for-the-badge&logo=vercel&logoColor=white&labelColor=09090b" alt="Live Site" /></a>
    <img src="https://img.shields.io/badge/Next.js-16.5-18181b?style=for-the-badge&logo=next.js&logoColor=white&labelColor=09090b" alt="Next.js 16" />
    <img src="https://img.shields.io/badge/React-19-18181b?style=for-the-badge&logo=react&logoColor=38bdf8&labelColor=09090b" alt="React 19" />
    <img src="https://img.shields.io/badge/Convex-Realtime_DB-18181b?style=for-the-badge&logo=convex&logoColor=f97316&labelColor=09090b" alt="Convex" />
    <img src="https://img.shields.io/badge/Clerk-Auth-18181b?style=for-the-badge&logo=clerk&logoColor=a855f7&labelColor=09090b" alt="Clerk" />
    <img src="https://img.shields.io/badge/Razorpay-Pro_Billing-18181b?style=for-the-badge&logo=razorpay&logoColor=38bdf8&labelColor=09090b" alt="Razorpay" />
    <img src="https://img.shields.io/badge/Upstash-Redis_Cache-18181b?style=for-the-badge&logo=redis&logoColor=ec4899&labelColor=09090b" alt="Upstash Redis" />
  </p>

  <p>
    <a href="#-what-evenza-does"><img src="https://img.shields.io/badge/Features-09090b?style=flat-square&logo=sparkles&logoColor=a855f7" alt="Features" /></a>
    <a href="#-interactive-user-journeys"><img src="https://img.shields.io/badge/Interactive_Journeys-09090b?style=flat-square&logo=compass&logoColor=ec4899" alt="Journeys" /></a>
    <a href="#-system-architecture"><img src="https://img.shields.io/badge/Architecture-09090b?style=flat-square&logo=diagramsdotnet&logoColor=6366f1" alt="Architecture" /></a>
    <a href="#-plans--payment-separation"><img src="https://img.shields.io/badge/Plans_%26_Payments-09090b?style=flat-square&logo=cashapp&logoColor=10b981" alt="Plans & Payments" /></a>
    <a href="#-getting-started"><img src="https://img.shields.io/badge/Quick_Start-09090b?style=flat-square&logo=terminal&logoColor=38bdf8" alt="Quick Start" /></a>
    <a href="./docs/USER_GUIDE.md"><img src="https://img.shields.io/badge/User_Guide-09090b?style=flat-square&logo=bookstack&logoColor=a855f7" alt="User Guide" /></a>
    <a href="#-compliance--legal"><img src="https://img.shields.io/badge/Legal_%26_DPDP-09090b?style=flat-square&logo=shield&logoColor=f59e0b" alt="Legal" /></a>
  </p>
</div>

<img src="./public/evenza-readme-divider.svg" width="100%" alt="" />

## ✨ What Evenza Does

**Evenza** (`https://evenzza.in`) is a dark-first, AI-powered event discovery, ticketing, and venue operations platform built with **Next.js 16**, **Convex**, **Clerk**, and **Razorpay**.

| Role | What You Can Do | Key Modules |
| :--- | :--- | :--- |
| 🎟️ **Attendees** | • Discover featured, trending, category, city/state, and archived events.<br>• Reserve single or multi-tier tickets with zero online ticket fees (**Pay-at-Venue**).<br>• View instant `EVT-...` digital QR passes in **My Tickets**, join waitlists, and follow organizers. | `explore`, `events/[slug]`, `my-tickets`, `RegisterModal` |
| 🚀 **Organizers** | • Generate full event listings from one sentence via **Generate with AI**.<br>• Upload compressed cover photos to **Convex File Storage** or pick from **Unsplash**.<br>• Scan attendee QR passes via **live device camera**, QR screenshot upload, or Ticket ID lookup — with duplicate alerts and 1-click offline Cash/UPI collection.<br>• Unlock **AI Event Copilot**, **10-format Marketing AI**, **Certificates**, **Team Access**, and **Executive Analytics** with **Evenza Pro**. | `create-event`, `my-events/[eventId]`, `QRScannerModel`, `billing` |

<img src="./public/evenza-readme-divider.svg" width="100%" alt="" />

## 🧭 Interactive User Journeys

> Expand any journey below to trace the exact end-to-end product & backend flow.

<details>
<summary><strong>🎟️ 1. Attendee Journey — Discover → Reserve → Pay-at-Venue → Gate Entry</strong></summary>

1. **Discover Events (`/explore`, `/explore/[slug]`, `/past-events`):** Filter by location (`country-state-city`), category, or keyword search.
2. **Reserve Seat (`/events/[slug]` → `RegisterModal`):**
   - Pick ticket tier and quantity (`1–5`), check the consent box (*Terms &amp; Conditions* and *Refund &amp; Cancellation Policy*), and confirm.
   - **Zero Razorpay for tickets:** Paid reservations receive `bookingStatus: "confirmed"` and `paymentStatus: "pay_at_venue"` with transparent offline amount due.
3. **Digital QR Pass (`/my-tickets`):** Displays the unique `EVT-...` QR code (`react-qr-code`), schedule, and venue location.
4. **Venue Entry:** Attendee shows QR at the entrance and pays the organizer directly via Cash or UPI; organizer scans the QR to update status to **Checked In &amp; Attended** (`paid_at_venue`).

</details>

<details>
<summary><strong>🤖 2. Organizer Journey — AI Event Creation → Live QR Gate Check-In</strong></summary>

1. **One-Prompt Creation (`/create-event` → `AiEventGenerator`):**
   - Enter a natural prompt (e.g., *"Paid UI/UX workshop in Bengaluru next Saturday for 40 people at ₹499"*).
   - `/api/generate-event` queries **Groq** (`openai/gpt-oss-120b` / `qwen/qwen3.8-27b`, with Mistral / Gemini / OpenAI fallbacks), caches in **Upstash Redis**, and auto-fills title, description, category, dates, times, state/city, venue address, capacity, and ticket price.
2. **Cover Media (`UnsplashImagePicker`):**
   - Local uploads are compressed client-side via Canvas and uploaded to **Convex File Storage** (`generateUploadUrl` → `getStorageUrl`) so event records stay lightweight (`< 1 MiB`).
3. **Venue Gate Scanner (`/my-events/[eventId]` → `QRScannerModel`):**
   - Uses `html5-qrcode` with automatic front/back camera switching, laptop/USB webcam `getCameras()` fallback, audio/haptic cues, QR image upload decoding, and manual Ticket ID lookup.
   - Flags already-scanned tickets (`⚠️ ALREADY CHECKED IN`) and supports instant Cash/UPI collection for `pay_at_venue` tickets.

</details>

<details>
<summary><strong>👑 3. Evenza Pro Subscription Journey — Razorpay Monthly Billing</strong></summary>

1. **Upgrade Trigger (`/billing` or `UpgradeModal`):**
   - Requires checking the unchecked-by-default policy agreement checkbox before opening Razorpay Checkout.
2. **Subscription Creation (`convex/payments/subscriptions.js`):**
   - Server-side Convex Node action calls `razorpay.subscriptions.create(...)` using `RAZORPAY_MONTHLY_PLAN_ID` (`₹1,999/month`).
3. **Cryptographic Verification (`convex/payments/verification.js`):**
   - Timing-safe **HMAC SHA-256** verification (`razorpay_payment_id|razorpay_subscription_id`) unlocks Pro entitlements and records transactions in `subscriptions` and `payments`.
4. **Idempotent Webhooks (`convex/http.js` → `/razorpay-webhook`):**
   - Verifies raw request body HMAC signatures and tracks `processedWebhooks` to sync `subscription.activated`, `subscription.charged`, `subscription.pending`, `subscription.halted`, `subscription.cancelled`, and `subscription.completed`.
5. **Immediate Cancellation (`/billing`):**
   - Cancels immediately with Razorpay (`cancel_at_cycle_end: false`) and returns the account to the Free plan.

</details>

<img src="./public/evenza-readme-divider.svg" width="100%" alt="" />

## 🏗 System Architecture

```mermaid
%%{init: {'theme': 'base', 'themeVariables': { 'darkMode': true, 'background': '#09090b', 'primaryColor': '#18181b', 'primaryBorderColor': '#9333ea', 'primaryTextColor': '#f4f4f5', 'lineColor': '#a855f7', 'secondaryColor': '#2e1065', 'secondaryBorderColor': '#ec4899', 'secondaryTextColor': '#fdf4ff', 'tertiaryColor': '#1e1b4b', 'tertiaryBorderColor': '#6366f1', 'tertiaryTextColor': '#e0e7ff' }}}%%
flowchart TB
  subgraph Client["Dark UI — Next.js 16 App Router + React 19 + Tailwind v4"]
    Pages["Pages & Modals\n(/explore, /create-event, /my-events, /my-tickets, /billing)"]
    Scanner["Gate QR Scanner\n(html5-qrcode + Camera + Image Upload)"]
  end

  subgraph Identity["Auth"]
    Clerk["Clerk Auth\n(JWT + User Sync)"]
  end

  subgraph ServerAPI["Next.js API Layer"]
    AIRoutes["/api/generate-event\n/api/ai-copilot\n/api/marketing-ai"]
    Redis["Upstash Redis\n(Rate Limits & Caching)"]
  end

  subgraph ConvexCloud["Convex Cloud Backend"]
    DB["Real-Time Queries & Mutations\n(events, registrations, users, dashboard)"]
    Storage["Convex File Storage\n(Cover Images)"]
    Actions["Razorpay Node Actions\n(subscriptions, verification, webhooks)"]
    Webhook["HTTP Action\nPOST /razorpay-webhook"]
  end

  subgraph External["External Gateways"]
    Razorpay["Razorpay Subscriptions\n(Evenza Pro ₹1,999/mo ONLY)"]
    LLM["AI Inference\n(Groq / Mistral / Gemini / OpenAI)"]
  end

  Pages --> Clerk
  Pages --> DB
  Pages --> Storage
  Scanner --> DB
  Pages --> AIRoutes
  AIRoutes --> Redis
  AIRoutes --> LLM
  Pages --> Actions
  Actions --> Razorpay
  Razorpay -- "Signed Webhook Events" --> Webhook
  Webhook --> Actions
```

### Dual Payment Separation

```mermaid
%%{init: {'theme': 'base', 'themeVariables': { 'darkMode': true, 'background': '#09090b', 'primaryColor': '#18181b', 'primaryBorderColor': '#6366f1', 'primaryTextColor': '#f4f4f5', 'lineColor': '#ec4899', 'secondaryColor': '#2e1065', 'tertiaryColor': '#064e3b' }}}%%
flowchart LR
  A["Organizer Pro Upgrade\n(₹1,999 / month)"] --> B["Razorpay Checkout\n(UPI Autopay / Card / NetBanking)"]
  B --> C["HMAC SHA-256 Verification\n+ /razorpay-webhook"]
  C --> D["Unlock Unlimited Events,\nAI Copilot & Pro Tools"]

  E["Attendee Ticket Booking\n(Free or Paid Event)"] --> F["Convex Reservation\n(Zero Razorpay Checkout)"]
  F --> G["Digital QR Code Issued\n(paymentStatus: pay_at_venue)"]
  G --> H["Organizer QR Scan at Gate\n(Collect Cash/UPI → paid_at_venue)"]
```

<img src="./public/evenza-readme-divider.svg" width="100%" alt="" />

## 💳 Plans &amp; Payment Separation

| Capability | ![Free](https://img.shields.io/badge/FREE-₹0%2Fmo-27272a?style=flat-square&labelColor=09090b) | ![Pro](https://img.shields.io/badge/PRO-₹1999%2Fmo-9333ea?style=flat-square&labelColor=09090b) |
| :--- | :--- | :--- |
| **Events Created** | Up to **4 Events** | **Unlimited** Events |
| **Attendees / Event** | Up to **50** | Up to **1,000** |
| **AI Event Generator** | ✓ Included | ✓ Included |
| **QR Check-In &amp; Pay-at-Venue Ledger** | ✓ Included | ✓ Included |
| **AI Event Copilot &amp; Insights** | ✕ Pro Only | ✓ Full Access |
| **Marketing AI Toolkit** | 3 Templates | ✓ All **10** Templates |
| **Multiple Ticket Tiers** | 1 Tier | ✓ Unlimited Custom Tiers |
| **Certificates &amp; Custom Branding** | ✕ Pro Only | ✓ Printable Certificates, Colors &amp; Custom Domain |
| **Team Members** | 1 Member | Up to **3** Members |

<img src="./public/evenza-readme-divider.svg" width="100%" alt="" />

## 🗂 Project Structure

<details>
<summary><strong>Click to explore repository layout</strong></summary>

```text
├── app/
│   ├── (auth)/                   # Clerk sign-in & sign-up pages
│   ├── (main)/                   # Authenticated workspaces
│   │   ├── billing/              # Pro subscription status, Razorpay cancellation, payment history & team
│   │   ├── create-event/         # Event creation form + AiEventGenerator modal
│   │   ├── my-events/            # Organizer events + [eventId] dashboard & QRScannerModel
│   │   └── my-tickets/           # Attendee digital QR passes & cancellation
│   ├── (public)/                 # Public discovery & compliance routes
│   │   ├── contact/              # Support & Grievance Officer page
│   │   ├── developer/            # Developer spotlight
│   │   ├── disclaimer/           # Platform vs organizer liability notice
│   │   ├── events/[slug]/        # Event page + RegisterModal (Pay-at-Venue)
│   │   ├── explore/              # Location & category discovery
│   │   ├── past-events/          # Completed events archive
│   │   ├── privacy/              # DPDP Act 2023 & IT Act Privacy Policy
│   │   ├── refund-policy/        # Refund & Cancellation matrix
│   │   └── terms/                # Terms & Conditions
│   ├── api/                      # Next.js API routes (generate-event, ai-copilot, marketing-ai, cache, dashboard)
│   └── layout.js                 # ThemeProvider, Clerk, Convex, Header & legal footer
├── components/                   # UpgradeModal, CheckoutConsentCheckbox, LegalPageShell, UnsplashImagePicker, CertificateModal, ui/*
├── convex/
│   ├── payments/                 # subscriptions.js, verification.js, webhooks.js, mutations.js
│   ├── http.js                   # POST /razorpay-webhook router
│   ├── schema.js                 # Convex database schema & indexes
│   ├── events.js                 # Event CRUD, 4-event Free limit & Convex File Storage URLs
│   ├── registrations.js          # Ticket reservations, QR check-in & offline payment mutations
│   ├── dashboard.js              # Live organizer metrics
│   └── users.js                  # Clerk user sync, plans, team & organizer followers
├── lib/                          # ai-provider.js, entitlements.js, cache.js, rate-limit.js, razorpay.js, site-config.js
└── public/                       # Brand SVGs, icons & dark-mode README banners
```

</details>

<img src="./public/evenza-readme-divider.svg" width="100%" alt="" />

## 🚀 Getting Started

### 1. Install Dependencies
```bash
git clone <your-repo-url>
cd AI-Event-Organizer-main
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env.local`:

<details>
<summary><strong>Environment variables reference (.env.example)</strong></summary>

| Variable | Scope | Purpose |
| :--- | :--- | :--- |
| `CONVEX_DEPLOYMENT` | CLI | Active Convex deployment (`dev:...` or `prod:...`) |
| `NEXT_PUBLIC_CONVEX_URL` | Client &amp; Server | Convex deployment Cloud URL |
| `NEXT_PUBLIC_CONVEX_SITE_URL` | Webhooks | Convex `.convex.site` URL |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` / `CLERK_SECRET_KEY` | Clerk | User authentication &amp; session tokens |
| `CLERK_JWT_ISSUER_DOMAIN` | Convex Env | Clerk JWT issuer domain |
| `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` | Convex Env Only | Razorpay server-side API credentials |
| `RAZORPAY_MONTHLY_PLAN_ID` | Convex Env Only | Razorpay monthly Pro plan (`plan_...`) |
| `RAZORPAY_WEBHOOK_SECRET` | Convex Env Only | Webhook HMAC SHA-256 secret |
| `NEXT_PUBLIC_RAZORPAY_KEY_ID` | Client Checkout | Public Razorpay Key ID |
| `GROQ_API_KEY` / `MISTRAL_API_KEY` / `GEMINI_API_KEY` / `OPENAI_API_KEY` | Next.js API | AI providers for Event Generator, Copilot &amp; Marketing AI |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | Next.js API | Rate limiting &amp; AI response caching |

</details>

### 3. Push Convex Secrets &amp; Start App
```bash
# Configure Convex server secrets (add --prod when targeting production)
npx convex env set RAZORPAY_KEY_ID "<your_key_id>"
npx convex env set RAZORPAY_KEY_SECRET "<your_key_secret>"
npx convex env set RAZORPAY_MONTHLY_PLAN_ID "<your_plan_id>"
npx convex env set RAZORPAY_WEBHOOK_SECRET "<your_webhook_secret>"
npx convex env set CLERK_JWT_ISSUER_DOMAIN "<your_clerk_issuer_url>"

# Sync backend & launch Next.js
npx convex dev --once
npm run dev
```

### 4. Available Commands
```bash
npm run dev            # Start Next.js dev server (http://localhost:3000)
npm run build          # Build production Next.js bundle
npm run lint           # Run ESLint across project
npm run convex:deploy  # Deploy Convex functions & schema to production
```

<img src="./public/evenza-readme-divider.svg" width="100%" alt="" />

## ⚖️ Compliance &amp; Legal

Evenza publishes transparent legal policies aligned with Indian frameworks (**Consumer Protection Act, 2019**, **E-Commerce Rules, 2020**, **DPDP Act, 2023**, and **IT Act, 2000**) and enforces an unchecked-by-default agreement checkbox at checkout:

| Page | Route | Summary |
| :--- | :--- | :--- |
| ![Terms](https://img.shields.io/badge/Terms_%26_Conditions-9333ea?style=flat-square&labelColor=09090b) | [`/terms`](https://evenzza.in/terms) | Accounts, 4-event Free vs Pro limits, Pay-at-Venue tickets, QR rules &amp; Noida jurisdiction |
| ![Privacy](https://img.shields.io/badge/Privacy_Policy-6366f1?style=flat-square&labelColor=09090b) | [`/privacy`](https://evenzza.in/privacy) | Clerk, Convex storage, Razorpay billing metadata, Upstash Redis &amp; DPDP data rights |
| ![Refund](https://img.shields.io/badge/Refund_%26_Cancellation-ec4899?style=flat-square&labelColor=09090b) | [`/refund-policy`](https://evenzza.in/refund-policy) | Pro cancellations, failed/duplicate payment refunds, and organizer event cancellation matrix |
| ![Disclaimer](https://img.shields.io/badge/Disclaimer-f59e0b?style=flat-square&labelColor=09090b) | [`/disclaimer`](https://evenzza.in/disclaimer) | Evenza intermediary platform role vs Event Organizer &amp; AI content responsibilities |
| ![Contact](https://img.shields.io/badge/Contact_Us-10b981?style=flat-square&labelColor=09090b) | [`/contact`](https://evenzza.in/contact) | Official support email, phone, Noida business address &amp; Grievance Officer details |

<div align="center">
  <br />
  <img src="./public/evenza-logo.svg" alt="Evenza" width="220" />
  <p><sub>Built with Next.js 16, Convex, Clerk &amp; Razorpay • <a href="https://evenzza.in">https://evenzza.in</a></sub></p>
</div>
