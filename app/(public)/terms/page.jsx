import Link from "next/link";
import { FileText } from "lucide-react";
import LegalPageShell from "@/components/LegalPageShell";
import { SITE_CONFIG } from "@/lib/site-config";

export const metadata = {
  title: "Terms & Conditions",
  description:
    "Terms and Conditions governing attendee bookings, event organisers, accounts, QR-code tickets, and Evenza Pro monthly subscriptions.",
  alternates: {
    canonical: "/terms",
  },
};

export default function TermsPage() {
  return (
    <LegalPageShell
      title="Terms & Conditions"
      subtitle="Rules and binding terms governing user accounts, event publishing, attendee ticket reservations, QR-code usage, and Evenza Pro subscriptions on Evenza."
      activePath="/terms"
      icon={FileText}
    >
      <section className="rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-5 sm:p-6 space-y-3">
        <h2 className="text-lg font-bold text-white">1. Acceptance &amp; Platform Role</h2>
        <p>
          Welcome to <strong>{SITE_CONFIG.platformName}</strong> (accessible at{" "}
          <span className="text-purple-300">{SITE_CONFIG.websiteUrl}</span>), operated by{" "}
          {SITE_CONFIG.operatorName} from {SITE_CONFIG.businessAddress}. By accessing, browsing,
          creating an account, publishing an event, reserving tickets, or subscribing to Evenza Pro,
          you agree to be bound by these Terms &amp; Conditions, our{" "}
          <Link href="/privacy" className="text-purple-400 underline">
            Privacy Policy
          </Link>
          , our{" "}
          <Link href="/refund-policy" className="text-purple-400 underline">
            Refund &amp; Cancellation Policy
          </Link>
          , and our{" "}
          <Link href="/disclaimer" className="text-purple-400 underline">
            Disclaimer
          </Link>
          .
        </p>
        <p>
          Evenza operates as a technology platform and marketplace intermediary enabling independent
          Event Organizers to create, promote, and manage events, and enabling Attendees to discover
          events and reserve digital QR tickets. Evenza is not the physical organizer, host, or
          venue operator of third-party events listed on the platform.
        </p>
      </section>

      <section className="rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-5 sm:p-6 space-y-3">
        <h2 className="text-lg font-bold text-white">
          2. User Registration &amp; Account Responsibilities
        </h2>
        <ul className="list-disc pl-5 space-y-2 text-zinc-300">
          <li>
            <strong>Authentication:</strong> User registration and sign-in are powered by{" "}
            <strong>Clerk</strong>. You must provide accurate, current, and complete information
            (including your full name and valid email address) during registration and onboarding.
          </li>
          <li>
            <strong>Eligibility:</strong> You must be at least 18 years of age (or have verifiable
            parent/legal guardian consent under the Indian Contract Act, 1872) to create an
            account, publish events, or authorize paid Evenza Pro subscriptions.
          </li>
          <li>
            <strong>Account Security:</strong> You are solely responsible for maintaining the
            confidentiality of your login sessions and all activities carried out under your
            account, including team members invited under your organizer workspace.
          </li>
        </ul>
      </section>

      <section className="rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-5 sm:p-6 space-y-3">
        <h2 className="text-lg font-bold text-white">
          3. Event Creation &amp; Publishing Rules
        </h2>
        <ul className="list-disc pl-5 space-y-2 text-zinc-300">
          <li>
            <strong>Plan Limits:</strong> Organizers on the <strong>Evenza Free Plan</strong> may
            create up to <strong>{SITE_CONFIG.freeEventLimit} events</strong> with up to{" "}
            <strong>{SITE_CONFIG.freeAttendeeLimit} attendees per event</strong>. Organizers on{" "}
            <strong>Evenza Pro</strong> (₹{SITE_CONFIG.proPlanPriceInr}/month) receive unlimited
            events, up to <strong>{SITE_CONFIG.proAttendeeLimit} attendees per event</strong>, AI
            Event Copilot, Full Marketing AI, multiple ticket tiers, certificates, custom branding,
            and up to 3 team members.
          </li>
          <li>
            <strong>Content Accuracy &amp; Lawfulness:</strong> Event titles, descriptions, dates,
            venues, ticket categories, and pricing must be truthful and non-misleading. Events
            involving illegal goods/services, hate speech, fraud, unauthorized gambling, unsafe
            activities, or infringement of intellectual property are strictly prohibited.
          </li>
          <li>
            <strong>AI-Assisted Content:</strong> When using Evenza&apos;s AI Event Creator, AI
            Copilot, or Marketing AI, the organizer remains fully responsible for reviewing and
            verifying all published event details, pricing, dates, and claims before publishing.
          </li>
        </ul>
      </section>

      <section className="rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-5 sm:p-6 space-y-3">
        <h2 className="text-lg font-bold text-white">
          4. Ticket Booking &amp; Payment Conditions
        </h2>
        <div className="p-4 rounded-xl border border-amber-500/30 bg-amber-950/20 text-amber-200/90 space-y-2">
          <p className="font-semibold text-amber-300">
            Important Distinction: Event Tickets vs. Evenza Pro Subscriptions
          </p>
          <p>
            <strong>Event Tickets (Pay-at-Venue Offline Collection):</strong> Evenza{" "}
            <strong>does NOT collect or process online payments for event tickets</strong> via
            Razorpay or any online payment gateway. Event bookings made on Evenza confirm your seat
            reservation; for paid events, the ticket amount shown on the event page and booking
            confirmation is payable <strong>directly to the Event Organizer at the physical venue</strong>{" "}
            (in Cash, UPI, or other offline methods accepted by the organizer).
          </p>
        </div>
        <ul className="list-disc pl-5 space-y-2 text-zinc-300 pt-1">
          <li>
            <strong>Booking Status &amp; Payment Status:</strong> A confirmed ticket reservation does
            not mark a paid ticket as paid. Organizers record offline collection status (
            <code>pay_at_venue</code>, <code>paid_at_venue</code>, <code>unpaid</code>, or{" "}
            <code>refunded</code>) separately upon receiving payment at the venue.
          </li>
          <li>
            <strong>Evenza Pro Monthly Subscription (Razorpay):</strong> Razorpay is used{" "}
            <strong>exclusively</strong> for organizers purchasing the optional{" "}
            <strong>Evenza Pro monthly recurring subscription</strong> (₹
            {SITE_CONFIG.proPlanPriceInr}/month in INR). Subscription billing, signature
            verification, and renewals are processed securely via Razorpay.
          </li>
        </ul>
      </section>

      <section className="rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-5 sm:p-6 space-y-3">
        <h2 className="text-lg font-bold text-white">
          5. Ticket Validity &amp; QR-Code Usage
        </h2>
        <ul className="list-disc pl-5 space-y-2 text-zinc-300">
          <li>
            Each confirmed registration generates a unique alphanumeric ticket identifier and QR code
            accessible under <strong>My Tickets</strong>.
          </li>
          <li>
            Attendees must present a valid QR code at the event entrance for verification via the
            organizer&apos;s QR scanner.
          </li>
          <li>
            <strong>Single-Use Admission:</strong> Once scanned and marked as{" "}
            <code>Checked In / Attended</code>, the QR code cannot be reused for duplicate entry.
            Attendees must not share, duplicate, alter, or commercially resell QR tickets without
            the organizer&apos;s authorization.
          </li>
          <li>
            For paid Pay-at-Venue events, admission at the gate may remain subject to completing
            the offline ticket payment directly with the organizer.
          </li>
        </ul>
      </section>

      <section className="rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-5 sm:p-6 space-y-3">
        <h2 className="text-lg font-bold text-white">
          6. Prohibited Activities &amp; Fraudulent Bookings
        </h2>
        <p>Users and organizers strictly agree NOT to:</p>
        <ul className="list-disc pl-5 space-y-1.5 text-zinc-300">
          <li>
            Create automated, bot-driven, or bulk fake ticket reservations intended to exhaust
            event capacity or disrupt genuine attendees.
          </li>
          <li>
            Forge, tamper with, screenshot-share, or attempt to replay already-checked-in QR codes.
          </li>
          <li>
            Circumvent Evenza Free/Pro plan limits, rate limits, authentication checks, or Razorpay
            webhook/signature verification controls.
          </li>
          <li>
            Scrape user/attendee data, transmit malware, or impersonate another organizer or Evenza
            staff.
          </li>
        </ul>
        <p>
          Evenza reserves the right to cancel fraudulent bookings, remove violating events, and
          suspend or terminate offending accounts without prior notice.
        </p>
      </section>

      <section className="rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-5 sm:p-6 space-y-3">
        <h2 className="text-lg font-bold text-white">7. Event Organiser Responsibilities</h2>
        <p>By publishing an event on Evenza, the Event Organizer agrees that they are solely responsible for:</p>
        <ul className="list-disc pl-5 space-y-1.5 text-zinc-300">
          <li>
            Venue booking, physical safety, security, local municipal/police permits, and crowd
            management.
          </li>
          <li>
            Honoring confirmed reservations within stated capacity and accurately collecting and
            recording offline ticket fees at the venue.
          </li>
          <li>
            Complying with all applicable Indian tax laws (including GST, where applicable),
            entertainment regulations, and issuing timely notices and refunds to attendees if an
            event is postponed or cancelled.
          </li>
          <li>
            Using attendee names, emails, and check-in data obtained through Evenza strictly for
            managing that event and in compliance with the Digital Personal Data Protection Act,
            2023.
          </li>
        </ul>
      </section>

      <section className="rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-5 sm:p-6 space-y-3">
        <h2 className="text-lg font-bold text-white">8. Limitation of Liability</h2>
        <p>
          To the maximum extent permitted under Indian law (including the Consumer Protection Act,
          2019 and the Information Technology Act, 2000), Evenza provides its software and
          intermediary platform on an &ldquo;as is&rdquo; and &ldquo;as available&rdquo; basis.
          Evenza shall not be liable for indirect, incidental, or consequential damages, or for the
          acts, omissions, cancellations, safety, or offline payment disputes between Event
          Organizers and Attendees. For Evenza Pro subscriptions, Evenza&apos;s aggregate liability
          for any claim arising out of platform services shall not exceed the subscription amount
          actually paid by you to Evenza during the one (1) month preceding the event giving rise to
          the claim.
        </p>
      </section>

      <section className="rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-5 sm:p-6 space-y-3">
        <h2 className="text-lg font-bold text-white">
          9. Governing Law &amp; Dispute Resolution
        </h2>
        <p>
          These Terms &amp; Conditions are governed by and construed in accordance with the laws of{" "}
          <strong>India</strong>, including the Indian Contract Act, 1872, Information Technology
          Act, 2000, Digital Personal Data Protection Act, 2023, and Consumer Protection Act, 2019.
          Subject to statutory consumer forum rights available to consumers under the Consumer
          Protection Act, 2019, all disputes arising out of or relating to Evenza shall be subject
          to the exclusive jurisdiction of the competent courts in{" "}
          <strong>{SITE_CONFIG.jurisdiction}</strong>.
        </p>
        <p className="text-xs text-zinc-400 pt-1">
          For support or legal notices, contact{" "}
          <a href={`mailto:${SITE_CONFIG.supportEmail}`} className="text-purple-400 underline">
            {SITE_CONFIG.supportEmail}
          </a>{" "}
          or visit our{" "}
          <Link href="/contact" className="text-purple-400 underline">
            Contact Us
          </Link>{" "}
          page.
        </p>
      </section>
    </LegalPageShell>
  );
}
