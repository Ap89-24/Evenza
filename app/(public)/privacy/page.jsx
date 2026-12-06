import Link from "next/link";
import { Lock } from "lucide-react";
import LegalPageShell from "@/components/LegalPageShell";
import { SITE_CONFIG } from "@/lib/site-config";

export const metadata = {
  title: "Privacy Policy",
  description:
    "How Evenza collects, uses, stores, and protects personal data across Clerk authentication, Convex database, Razorpay Pro billing, and Upstash Redis.",
  alternates: {
    canonical: "/privacy",
  },
};

export default function PrivacyPage() {
  return (
    <LegalPageShell
      title="Privacy Policy"
      subtitle="Transparent disclosure of how Evenza collects, processes, stores, and protects personal and transaction data in accordance with the Digital Personal Data Protection Act, 2023 and the Information Technology Act, 2000."
      activePath="/privacy"
      icon={Lock}
    >
      <section className="rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-5 sm:p-6 space-y-3">
        <h2 className="text-lg font-bold text-white">1. Scope &amp; Regulatory Alignment</h2>
        <p>
          This Privacy Policy describes how <strong>{SITE_CONFIG.platformName}</strong> (
          <span className="text-purple-300">{SITE_CONFIG.websiteUrl}</span>), operated by{" "}
          {SITE_CONFIG.operatorName} ({SITE_CONFIG.businessAddress}), collects, stores, uses, and
          safeguards your personal data. We design our practices in alignment with the{" "}
          <strong>Information Technology Act, 2000</strong>, the{" "}
          <strong>IT (Reasonable Security Practices and Procedures and Sensitive Personal Data or Information) Rules, 2011</strong>
          , and the <strong>Digital Personal Data Protection Act, 2023 (DPDP Act)</strong> and
          applicable rules/commencement provisions.
        </p>
      </section>

      <section className="rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-5 sm:p-6 space-y-3">
        <h2 className="text-lg font-bold text-white">
          2. Clerk Authentication &amp; Account Identity Data
        </h2>
        <p>
          Evenza uses <strong>Clerk</strong> as our authentication and identity provider. When you
          sign up or sign in, Clerk collects and verifies your authentication credentials and shares
          your identity profile with Evenza, including:
        </p>
        <ul className="list-disc pl-5 space-y-1.5 text-zinc-300">
          <li>Full name / first name</li>
          <li>Primary email address</li>
          <li>Profile image URL (if provided or linked via OAuth)</li>
          <li>Unique Clerk User Identifier and session JWT token identifier</li>
        </ul>
      </section>

      <section className="rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-5 sm:p-6 space-y-3">
        <h2 className="text-lg font-bold text-white">
          3. Information Stored in Convex Database &amp; File Storage
        </h2>
        <p>
          Application data is stored securely in our real-time cloud database and file storage
          powered by <strong>Convex</strong> across the following collections:
        </p>
        <ul className="list-disc pl-5 space-y-2 text-zinc-300">
          <li>
            <strong>Users Table:</strong> Name, email, profile photo URL, onboarding status, city,
            state, country, selected event interests, plan tier (<code>free</code> or{" "}
            <code>pro</code>), subscription status, custom domain settings, and authorized
            organizer team member names/emails.
          </li>
          <li>
            <strong>Events &amp; File Storage:</strong> Event details, schedules, venue addresses,
            ticket tiers, waitlist entries (name and email), and event cover images uploaded via
            Convex File Storage.
          </li>
          <li>
            <strong>Event Bookings &amp; Offline Ticket Transaction Records (Registrations):</strong>{" "}
            Attendee name, attendee email, selected ticket category and quantity, unique QR ticket
            code, gate check-in timestamp, booking status (<code>confirmed</code>,{" "}
            <code>attended</code>, <code>cancelled</code>), and offline Pay-at-Venue payment logs (
            <code>amountDue</code>, <code>amountPaid</code>, <code>paymentStatus</code>, offline
            payment method such as <code>cash</code>/<code>upi</code>/<code>other</code>,
            collection timestamp, organizer collector name, and notes).
          </li>
          <li>
            <strong>Evenza Pro Subscription &amp; Payment Records:</strong> Razorpay subscription
            IDs, plan IDs, billing period start/end dates, cancellation flags, payment transaction
            IDs, payment method metadata (such as UPI/card/netbanking type), currency (INR),
            payment amount, payment status, and processed webhook event IDs.
          </li>
        </ul>
      </section>

      <section className="rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-5 sm:p-6 space-y-3">
        <h2 className="text-lg font-bold text-white">
          4. Razorpay Payment Processing &amp; Financial Data
        </h2>
        <p>
          Evenza uses <strong>Razorpay</strong> exclusively for processing{" "}
          <strong>Evenza Pro monthly subscriptions</strong> (₹{SITE_CONFIG.proPlanPriceInr}/month).
        </p>
        <ul className="list-disc pl-5 space-y-2 text-zinc-300">
          <li>
            When you upgrade to Evenza Pro, payment instrument details (card numbers, CVV, UPI
            handles/PINs, bank credentials) are entered directly inside Razorpay&apos;s encrypted,
            PCI-DSS compliant checkout interface. Evenza never receives or stores your raw card
            numbers, CVV, or banking passwords.
          </li>
          <li>
            Evenza <strong>does collect and retain payment transaction metadata</strong> returned by
            Razorpay&apos;s APIs and webhooks—specifically your Razorpay Subscription ID, Razorpay
            Payment ID, payment amount, currency, billing cycle dates, payment status, and payment
            method category (e.g., UPI, card, netbanking)—in our Convex <code>subscriptions</code>{" "}
            and <code>payments</code> tables for billing verification, invoices/receipts, support,
            and fraud prevention.
          </li>
          <li>
            <strong>Event Ticket Payments:</strong> Evenza does not process online card/UPI
            payments for event tickets. Organizers collect ticket payments offline at the venue and
            may record the payment amount, method, and timestamp inside Evenza for registration
            reconciliation.
          </li>
        </ul>
      </section>

      <section className="rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-5 sm:p-6 space-y-3">
        <h2 className="text-lg font-bold text-white">
          5. AI Features, Cookies &amp; Caching Infrastructure
        </h2>
        <ul className="list-disc pl-5 space-y-2 text-zinc-300">
          <li>
            <strong>Cookies &amp; Local Storage:</strong> Evenza uses essential authentication and
            session cookies managed by Clerk to keep you signed in securely, as well as browser
            local storage for UI preferences (such as dark/light theme selection). We do not sell
            personal data to third-party ad networks.
          </li>
          <li>
            <strong>Upstash Redis Caching &amp; Rate Limiting:</strong> To protect platform
            availability and optimize AI responses, AI request counters (<code>rate:ai:*</code>)
            and temporary AI prompt/response caches (<code>ai:*</code>) are stored in{" "}
            <strong>Upstash Redis</strong> with short automatic Time-To-Live (TTL) expiration.
          </li>
          <li>
            <strong>AI Providers:</strong> Prompts entered into AI Event Creator, AI Copilot, or
            Marketing AI (along with non-sensitive event context) are transmitted to configured AI
            inference providers (such as Groq, Mistral, Google Gemini, or OpenAI) strictly to
            generate your requested content.
          </li>
        </ul>
      </section>

      <section className="rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-5 sm:p-6 space-y-3">
        <h2 className="text-lg font-bold text-white">
          6. Data Sharing &amp; Third-Party Processors
        </h2>
        <p>We share data only as necessary to operate the platform:</p>
        <ul className="list-disc pl-5 space-y-1.5 text-zinc-300">
          <li>
            <strong>Event Organizers:</strong> When you register for an event, your attendee name,
            email, ticket category, quantity, QR code, and check-in/payment status are visible to
            that event&apos;s organizer and their authorized team members for event entry and
            management.
          </li>
          <li>
            <strong>Infrastructure &amp; Payment Partners:</strong> Clerk (authentication), Convex
            (database &amp; file storage), Razorpay (Pro subscription payments), Vercel (web
            hosting), and Upstash (caching/rate limiting).
          </li>
          <li>
            <strong>Legal Disclosures:</strong> Where required by Indian law, court order, or lawful
            government/regulatory request.
          </li>
        </ul>
      </section>

      <section className="rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-5 sm:p-6 space-y-3">
        <h2 className="text-lg font-bold text-white">
          7. Data Retention, Rights &amp; Deletion Requests
        </h2>
        <p>
          We retain account, event, and registration data for as long as your account remains active
          or as required to provide services, resolve disputes, prevent fraud, and fulfill
          statutory accounting/tax obligations (such as Pro subscription payment records).
        </p>
        <p>
          Subject to the Digital Personal Data Protection Act, 2023, you have the right to request:
          (a) access to a summary of your personal data processed by Evenza, (b) correction or
          updating of inaccurate information, (c) withdrawal of consent where processing is
          consent-based, and (d) erasure/deletion of your account and personal data (except records
          we are legally required to retain).
        </p>
        <p>
          To submit a data access or account deletion request, email{" "}
          <a href={`mailto:${SITE_CONFIG.supportEmail}`} className="text-purple-400 underline">
            {SITE_CONFIG.supportEmail}
          </a>{" "}
          from your registered email address with the subject &ldquo;DPDP Data Request&rdquo;. We
          verify identity and process valid requests within statutory timelines.
        </p>
      </section>

      <section className="rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-5 sm:p-6 space-y-3">
        <h2 className="text-lg font-bold text-white">
          8. Data Protection &amp; Security Practices
        </h2>
        <ul className="list-disc pl-5 space-y-1.5 text-zinc-300">
          <li>HTTPS/TLS encryption for all data in transit between browser, Vercel, Clerk, Convex, and Razorpay.</li>
          <li>Server-side authentication and organizer ownership verification on every mutation and query.</li>
          <li>
            Cryptographic HMAC SHA-256 timing-safe signature verification and idempotent replay
            protection on all Razorpay subscription payments and webhook notifications.
          </li>
          <li>Redis-backed API rate limiting to mitigate abuse and automated attacks.</li>
        </ul>
      </section>

      <section className="rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-5 sm:p-6 space-y-2">
        <h2 className="text-lg font-bold text-white">9. Grievance Officer &amp; Contact</h2>
        <p>
          In accordance with the Information Technology Act, 2000 and the Digital Personal Data
          Protection Act, 2023, the designated Grievance Officer for Evenza is:
        </p>
        <div className="text-zinc-200 space-y-1 pt-1">
          <p>
            <strong>Name:</strong> {SITE_CONFIG.operatorName}
          </p>
          <p>
            <strong>Email:</strong>{" "}
            <a href={`mailto:${SITE_CONFIG.supportEmail}`} className="text-purple-400 underline">
              {SITE_CONFIG.supportEmail}
            </a>
          </p>
          <p>
            <strong>Phone:</strong>{" "}
            <a href={`tel:${SITE_CONFIG.contactTel}`} className="text-purple-400 underline">
              {SITE_CONFIG.contactNumber}
            </a>
          </p>
          <p>
            <strong>Address:</strong> {SITE_CONFIG.businessAddress}
          </p>
        </div>
        <p className="text-xs text-zinc-400 pt-2">
          More contact options are listed on our{" "}
          <Link href="/contact" className="text-purple-400 underline">
            Contact Us
          </Link>{" "}
          page.
        </p>
      </section>
    </LegalPageShell>
  );
}
