<div align="center">
  <img src="../public/evenza-readme-hero.svg" alt="Evenza User Documentation" width="100%" />
  <h1>Evenza — Complete User &amp; Organizer Guide</h1>
  <p>Step-by-step documentation on how to discover events, book Pay-at-Venue QR tickets, create events with AI, run gate check-ins, and manage Evenza Pro billing.</p>

  <p>
    <a href="#1-getting-started"><img src="https://img.shields.io/badge/1._Getting_Started-09090b?style=flat-square&logo=clerk&logoColor=a855f7" alt="Getting Started" /></a>
    <a href="#2-attendee-guide"><img src="https://img.shields.io/badge/2._Attendee_Guide-09090b?style=flat-square&logo=ticket&logoColor=38bdf8" alt="Attendee Guide" /></a>
    <a href="#3-organizer-guide"><img src="https://img.shields.io/badge/3._Organizer_Guide-09090b?style=flat-square&logo=sparkles&logoColor=ec4899" alt="Organizer Guide" /></a>
    <a href="#4-qr-check-in--offline-venue-payments"><img src="https://img.shields.io/badge/4._QR_Check--In-09090b?style=flat-square&logo=qrcode&logoColor=10b981" alt="QR Check-In" /></a>
    <a href="#5-billing-evenza-pro--team-management"><img src="https://img.shields.io/badge/5._Pro_%26_Teams-09090b?style=flat-square&logo=razorpay&logoColor=f59e0b" alt="Pro & Teams" /></a>
  </p>
</div>

<img src="../public/evenza-readme-divider.svg" width="100%" alt="" />

## 1. Getting Started

### Creating Your Account &amp; Onboarding
1. Visit **[https://evenzza.in](https://evenzza.in)** (or `http://localhost:3000` locally) and click **Sign In** in the top navigation bar.
2. Register or sign in securely via **Clerk** (`/sign-in` or `/sign-up`).
3. On your first login, complete the quick **Onboarding Modal** by choosing:
   - Your **City, State, and Country** (used to show nearby local events on `/explore`).
   - At least **3 event interest categories** (Tech, Music, Sports, Art, Food, Business, etc.).

### Platform Navigation
- **Top Header Bar:** Quick access to **Pricing** (`/billing`), **Explore** (`/explore`), **Past Events** (`/past-events`), **Search by keyword/location**, and **Create Event** (`/create-event`).
- **Profile Menu (Top-Right Avatar):** Open **My Tickets** (`/my-tickets`), **My Events** (`/my-events`), **Past Events Archive** (`/past-events`), and **Billing &amp; Plan** (`/billing`).
- **Footer:** Links to **Terms &amp; Conditions**, **Privacy Policy**, **Refund &amp; Cancellation Policy**, **Disclaimer**, **Contact Us**, and the **Developer** page.

<img src="../public/evenza-readme-divider.svg" width="100%" alt="" />

## 2. Attendee Guide

### Step 1: Discover Events
- Open **[Explore](/explore)** to browse:
  - **Featured Events** carousel
  - **Events Near You** (matched to your city/state)
  - **Popular Events** &amp; **Browse by Category** (`/explore/[slug]`)
  - **Recent Events** (paginated)
- Use the **Search Bar** in the header to filter by event title, city, or state, or visit **Past Events** (`/past-events`) to view completed events.

### Step 2: View Event Details &amp; Join Waitlist
- Click any event card to open `/events/[slug]`.
- Review event date/time, venue address/map link, remaining seats, ticket pricing, and organizer profile.
- Click **Follow Organizer** to stay connected with hosts, or **Join Waitlist** if an event has reached capacity.

### Step 3: Reserve Tickets (Pay-at-Venue Policy)
> **Important:** Evenza **never charges online payments for event tickets**. All paid event tickets are settled **directly with the organizer at the event venue**.

1. Click **Register / Book Spot** on the event page to open the reservation modal.
2. Choose your **Ticket Tier** (e.g., General, VIP — if the organizer offers multiple tiers) and **Ticket Quantity** (`1` to `5`).
3. Confirm your **Full Name** and **Email Address**.
4. Review the **Pay-at-Venue Policy** notice showing the total payable offline at the venue.
5. Check the required consent box:
   > *"I have read and agree to the Terms &amp; Conditions and Refund &amp; Cancellation Policy."*
6. Click **Reserve Free Ticket** or **Reserve (₹X at venue)**.

### Step 4: Access Your Digital QR Ticket &amp; Cancel Bookings
- Go to **Profile Avatar → My Tickets** (`/my-tickets`).
- Click an upcoming event card to open your **Digital Ticket Modal**, displaying:
  - Your scannable **QR Code**
  - Your unique **Ticket ID** (`EVT-...`)
  - Date, time, and venue city/state
- Need to cancel? Click the cancel/delete action on your ticket card in **My Tickets** before check-in. Since Evenza holds no online ticket payment, cancellation on Evenza is free (`₹0`).

<img src="../public/evenza-readme-divider.svg" width="100%" alt="" />

## 3. Organizer Guide

### Free Plan vs. Evenza Pro Limits

| Plan | Event Limit | Attendee Limit | AI &amp; Branding Tools | Team Members |
| :--- | :--- | :--- | :--- | :--- |
| **Free (`₹0/mo`)** | Up to **4 Events** | Up to **50 / event** | AI Event Generator + 3 Marketing AI templates + QR Check-In | **1** Member |
| **Evenza Pro (`₹1,999/mo`)** | **Unlimited** Events | Up to **1,000 / event** | Full AI Copilot + 10 Marketing AI templates + Custom Colors/Domain + Multi-Tier Tickets + Certificates | Up to **3** Members |

### Step 1: Create an Event (`/create-event`)
You can fill out the form manually or let AI build the entire event in seconds:

#### Option A — Generate with AI (Recommended)
1. Click **✨ Generate with AI ✨** at the top right of `/create-event`.
2. Type a simple prompt describing your event — for example:
   > *"A hands-on React 19 workshop in Bangalore next Saturday from 10 AM to 4 PM for 40 developers, ₹499 ticket"*
3. Click **Generate**. Evenza automatically fills:
   - Event Name &amp; Detailed Description
   - Category (`tech`, `music`, `business`, etc.)
   - Start &amp; End Dates and Times
   - Location Type (`physical` or `online`), Indian State, City, and Venue Address
   - Capacity &amp; Ticket Type (`free` or `paid` + INR price)
4. Review and tweak any details as needed.

#### Option B — Cover Image &amp; Branding
- Click the **Cover Image** box on the left to either:
  - **Search Unsplash** for high-resolution photos, or
  - **Upload from Device** (images up to 5 MB are automatically compressed and uploaded cleanly to Convex File Storage).
- *(Pro)* Customize **Theme Color** presets and add **Multiple Ticket Tiers** (e.g., Early Bird, Regular, VIP).
- Click **Create Event** to publish immediately.

### Step 2: Manage Your Event Dashboard (`/my-events/[eventId]`)
Open **My Events** (`/my-events`) and click any event (including **Team Shared** events where you are added as a team member) to view its live dashboard:

- **Top KPI Cards:** Live registration count &amp; capacity %, Checked-In attendees, Total Offline Revenue (or Check-in Rate), and Time Remaining.
- **Attendees Tab:**
  - Filter by **All**, **Checked In**, **Pending**, **Paid at Venue**, or **Unpaid / Due**.
  - Search instantaneously by attendee name, email, or `EVT-...` Ticket ID.
  - Click **Export CSV** to download the full registration &amp; offline payment report.
- **AI Copilot Tab *(Pro)*:** Ask natural-language questions about your live registrations, conversion rate, remaining seats, or growth ideas.
- **Marketing AI Tab:** Generate copy in 10 tailored formats (3 free: Instagram Post, LinkedIn Post, WhatsApp Invite; 7 Pro: Reel Script, Email Announcement, Event Reminder, Last Seats Alert, Early Bird Campaign, Thank You Note, Instagram Caption) and copy with one click.
- **Analytics &amp; Insights Tab:** Inspect Capacity Utilization, Check-In Conversion, Gross Realized Value, Event Health Rating, Ticket Tier Inventory, AI Strategic Insights, and export/print an **Executive Analysis Report**.
- **Certificates *(Pro)*:** Generate and print customized completion/attendance certificates directly from any attendee card.

<img src="../public/evenza-readme-divider.svg" width="100%" alt="" />

## 4. QR Check-In &amp; Offline Venue Payments

On event day (or anytime before the event finishes), organizers and authorized team members can manage gate entry right from `/my-events/[eventId]`:

```mermaid
%%{init: {'theme': 'base', 'themeVariables': { 'darkMode': true, 'background': '#09090b', 'primaryColor': '#18181b', 'primaryBorderColor': '#9333ea', 'primaryTextColor': '#f4f4f5', 'lineColor': '#10b981' }}}%%
flowchart LR
  Scan["Scan QR via Camera\n(or Image / Ticket ID)"] --> Check{"Valid &amp; Not\nChecked In?"}
  Check -- "Already Scanned" --> Warn["⚠️ Duplicate Entry Alert\n(Shows prior check-in time)"]
  Check -- "Cancelled" --> Block["✕ Invalid / Cancelled"]
  Check -- "Valid Ticket" --> Admit["✓ Status -> Checked In &amp; Attended"]
  Admit --> Due{"Offline Payment\nDue > ₹0?"}
  Due -- "No (Free / Paid)" --> Done["✓ Green Confirmation\n→ Scan Next Attendee"]
  Due -- "Yes (Pay-at-Venue)" --> Collect["Select CASH / UPI / OTHER\n&amp; Confirm ₹ Amount"]
  Collect --> Done
```

### Three Ways to Check In Attendees at the Gate
Click **Scan QR Code to Check-In Attendee** (or **Scan QR** in the Attendees toolbar) to open the scanner modal:
1. **Device Camera Scanner (Default):**
   - Allow browser camera access when prompted.
   - Use the **Flip Camera** button (`⇄`) in the bottom-right corner to toggle between rear and front cameras on phones/tablets, or use your laptop/USB webcam.
   - Toggle audio confirmation (`🔊`/`🔇`) in the modal header.
2. **Upload QR Code Image:**
   - If your device camera is unavailable or blocked, click **Scan QR Image** to decode a QR code directly from a photo or screenshot.
3. **Manual Ticket ID Lookup:**
   - Switch to the **Manual Ticket ID** tab and enter the `EVT-...` code displayed beneath the attendee&apos;s QR pass.

### Collecting &amp; Correcting Offline Venue Payments
- **During QR Check-In:** If a scanned ticket is `pay_at_venue` or `unpaid`, the scanner prompts you with the **Amount Due (₹)**. Collect Cash or UPI at the gate, pick the payment method (`CASH`, `UPI`, or `OTHER`), add optional notes, and click **Collect ₹X &amp; Confirm Payment**. Then click **Scan Next Attendee** to keep the queue moving.
- **From Attendee Cards:** On any attendee card in `/my-events/[eventId]`, you can also:
  - Manually **Check In** an attendee.
  - Record an offline payment (**Mark Paid at Venue**).
  - **Correct Payment Status** (`unpaid`, `pay_at_venue`, or `refunded`) with an audit reason.
  - View the full timestamped **Payment History** trail.

<img src="../public/evenza-readme-divider.svg" width="100%" alt="" />

## 5. Billing, Evenza Pro &amp; Team Management

### Upgrading to Evenza Pro (`₹1,999/month`)
1. Go to **Billing &amp; Plan** (`/billing`) or click **Upgrade to Pro** anywhere a Pro feature is locked.
2. Review the Free vs. Pro feature comparison.
3. Check the consent checkbox (*Terms &amp; Conditions* and *Refund &amp; Cancellation Policy*).
4. Click **Upgrade to Pro — ₹1999/mo** and complete authorization in **Razorpay Checkout** (supports **UPI Autopay**, **Cards**, and **NetBanking**).
5. Evenza verifies the Razorpay HMAC SHA-256 signature on the server and unlocks all Pro benefits immediately.

### Viewing Invoices &amp; Cancelling Your Subscription
- In `/billing`, view your **Active Subscription ID**, **Renewal Date**, and **Payment History** table.
- Click **Cancel Subscription** to cancel immediately with Razorpay and return your account to the Free plan.

### Managing Your Organizer Team (`/billing`)
- Add co-organizers/gate staff by email under **Team Members** (`1` member on Free, up to `3` members on Pro).
- Team members automatically see your events in their **My Events** dashboard (marked with a **Team Shared** badge) and can view attendees, collect offline venue payments, and scan QR codes at the gate.

<img src="../public/evenza-readme-divider.svg" width="100%" alt="" />

## 6. Support, Safety &amp; Policies

For subscription reconciliation, event organizer escalations, or DPDP data requests:

- **Website:** [https://evenzza.in](https://evenzza.in)
- **Support &amp; Grievance Email:** `aman082199@gmail.com`
- **Contact Number:** `+91 8924052624`
- **Registered Address:** Noida, Uttar Pradesh – 201301, India

Quick links: [Terms &amp; Conditions](https://evenzza.in/terms) • [Privacy Policy](https://evenzza.in/privacy) • [Refund &amp; Cancellation Policy](https://evenzza.in/refund-policy) • [Disclaimer](https://evenzza.in/disclaimer) • [Contact Us](https://evenzza.in/contact)
