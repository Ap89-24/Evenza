import Link from "next/link";
import { RotateCcw } from "lucide-react";
import LegalPageShell from "@/components/LegalPageShell";
import { SITE_CONFIG } from "@/lib/site-config";

export const metadata = {
  title: "Refund & Cancellation Policy",
  description:
    "Clear refund, cancellation, postponement, duplicate payment, and reconciliation policies for Evenza Pro subscriptions and Pay-at-Venue event tickets.",
  alternates: {
    canonical: "/refund-policy",
  },
};

const POLICY_MATRIX = [
  {
    situation: "Customer cancels ticket",
    appliesTo: "Event Tickets (Pay-at-Venue)",
    policy:
      "Permitted anytime before check-in from My Tickets at ₹0 fee on Evenza (since Evenza collects no online ticket money). If you already paid the organizer offline, refunds follow the organizer's event terms and applicable Indian consumer law.",
  },
  {
    situation: "Event cancelled",
    appliesTo: "Event Tickets",
    policy:
      "Unpaid Pay-at-Venue bookings are voided with ₹0 owed. For any ticket amount already paid offline to the organizer, the Event Organizer must refund 100% of the paid amount within 5–7 business days.",
  },
  {
    situation: "Event postponed",
    appliesTo: "Event Tickets",
    policy:
      "Attendees may choose to keep their existing confirmed QR ticket for the rescheduled date OR cancel their attendance and claim a full refund from the organizer for any offline amount already paid (5–7 business days).",
  },
  {
    situation: "Payment deducted but booking / activation failed",
    appliesTo: "Evenza Pro (Razorpay)",
    policy:
      "Our Razorpay webhook (/razorpay-webhook) automatically reconciles pending charges. If ₹1,999 is deducted without Pro activation within 24 hours, email us with your Payment ID for immediate Pro activation or a full refund within 5–7 business days.",
  },
  {
    situation: "Duplicate payment",
    appliesTo: "Evenza Pro (Razorpay) / Offline Tickets",
    policy:
      "Verified duplicate Razorpay charges for the same billing period are 100% refunded to the original payment source within 5–7 business days. Duplicate offline venue collections are refunded directly by the organizer and marked accordingly.",
  },
  {
    situation: "Event organiser cancels",
    appliesTo: "Event Tickets",
    policy:
      "The Event Organizer bears primary legal and financial responsibility for notifying attendees and refunding any offline payments collected. Evenza assists by logging refund status and suspending non-compliant organizers.",
  },
];

export default function RefundPolicyPage() {
  return (
    <LegalPageShell
      title="Refund & Cancellation Policy"
      subtitle="Clear, consumer-friendly rules covering Evenza Pro monthly subscriptions (processed via Razorpay) and event ticket reservations (handled offline at the venue), in compliance with the Consumer Protection Act, 2019."
      activePath="/refund-policy"
      icon={RotateCcw}
    >
      <section className="rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-5 sm:p-6 space-y-3">
        <h2 className="text-lg font-bold text-white">
          1. Overview of Payment Flows on Evenza
        </h2>
        <p>
          Evenza operates two completely separate billing workflows so attendees and organizers
          always know where funds are held:
        </p>
        <ul className="list-disc pl-5 space-y-2 text-zinc-300">
          <li>
            <strong>Event Tickets (Offline Pay-at-Venue):</strong> Evenza{" "}
            <strong>does not collect online ticket payments</strong>. Attendees reserve spots online
            and pay the Event Organizer directly at the physical venue (Cash/UPI) unless the event
            is Free.
          </li>
          <li>
            <strong>Evenza Pro Monthly Subscription (Razorpay):</strong> Organizers upgrading to
            Evenza Pro pay <strong>₹{SITE_CONFIG.proPlanPriceInr}/month</strong> online through{" "}
            <strong>Razorpay</strong>.
          </li>
        </ul>
      </section>

      <section className="rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-5 sm:p-6 space-y-4">
        <h2 className="text-lg font-bold text-white">2. Situation-by-Situation Policy Summary</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-zinc-800 text-zinc-400">
                <th className="py-3 pr-4 font-semibold">Situation</th>
                <th className="py-3 pr-4 font-semibold">Scope</th>
                <th className="py-3 font-semibold">Policy &amp; Timeline</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/70">
              {POLICY_MATRIX.map((row) => (
                <tr key={row.situation} className="align-top">
                  <td className="py-3.5 pr-4 font-semibold text-white whitespace-nowrap">
                    {row.situation}
                  </td>
                  <td className="py-3.5 pr-4 text-purple-300 whitespace-nowrap">{row.appliesTo}</td>
                  <td className="py-3.5 text-zinc-300 leading-relaxed">{row.policy}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-5 sm:p-6 space-y-3">
        <h2 className="text-lg font-bold text-white">
          3. Evenza Pro Monthly Subscription Cancellations &amp; Refunds (Razorpay)
        </h2>
        <ul className="list-disc pl-5 space-y-2 text-zinc-300">
          <li>
            <strong>Immediate Cancellation:</strong> Pro subscribers may cancel their monthly
            subscription at any time from{" "}
            <Link href="/billing" className="text-purple-400 underline">
              Billing &amp; Plan
            </Link>
            . Cancellation stops future recurring Razorpay charges immediately and returns the
            account to the Free plan.
          </li>
          <li>
            <strong>Billing Cycle Charges:</strong> Because Evenza Pro grants immediate access to
            unlimited events, AI Copilot, Marketing AI, custom branding, and expanded attendee
            limits, charges already successfully billed for the current monthly cycle are generally
            non-refundable for partial unused days—<em>except</em> in the cases below, where full
            refunds are guaranteed in line with Indian consumer protection law:
          </li>
          <li>
            <strong>Failed Activation After Payment Deduction:</strong> If Razorpay deducts ₹
            {SITE_CONFIG.proPlanPriceInr} from your UPI/card/bank account but Pro features fail to
            unlock due to network interruption or webhook delay, our system reconciles automatically
            via Razorpay webhooks. If unresolved after 24 hours, contact{" "}
            <a href={`mailto:${SITE_CONFIG.supportEmail}`} className="text-purple-400 underline">
              {SITE_CONFIG.supportEmail}
            </a>{" "}
            with your Razorpay Payment ID (<code>pay_...</code>) for immediate Pro activation or a{" "}
            <strong>100% refund within 5–7 business days</strong> to your original payment source.
          </li>
          <li>
            <strong>Duplicate Charges or Unauthorized Billing:</strong> Any verified duplicate
            charge or erroneous billing caused by technical fault will be refunded in full (100%)
            via Razorpay within <strong>5–7 business days</strong>. Bank/UPI credit reflection
            depends on your issuing bank (typically 3–7 working days).
          </li>
        </ul>
      </section>

      <section className="rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-5 sm:p-6 space-y-3">
        <h2 className="text-lg font-bold text-white">
          4. Event Ticket Cancellations, Postponements &amp; Organizer Responsibility
        </h2>
        <ul className="list-disc pl-5 space-y-2 text-zinc-300">
          <li>
            <strong>Attendee Ticket Cancellations:</strong> Attendees can cancel any active ticket
            reservation from{" "}
            <Link href="/my-tickets" className="text-purple-400 underline">
              My Tickets
            </Link>{" "}
            prior to gate check-in. Because Evenza does not collect ticket funds online, there is
            no online platform cancellation fee.
          </li>
          <li>
            <strong>Cancelled or Postponed Events:</strong> Under the Consumer Protection Act, 2019
            and Consumer Protection (E-Commerce) Rules, 2020 principles against unfair trade
            practices, when an Event Organizer cancels an event—or postpones it to a date the
            attendee cannot attend—the attendee is entitled to a full refund of any ticket price
            already paid offline at the venue (or directly to the organizer), OR a free transfer to
            the rescheduled event.
          </li>
          <li>
            <strong>Responsibility for Ticket Refunds:</strong> Since offline Pay-at-Venue funds are
            collected directly by the Event Organizer, the <strong>Event Organizer</strong> is
            responsible for issuing those refunds within <strong>5–7 business days</strong> (via
            Cash, UPI, or bank transfer) and updating the registration status to{" "}
            <code>refunded</code> in Evenza.
          </li>
          <li>
            <strong>Escalation to Evenza:</strong> If an organizer cancels an event and fails to
            refund verified offline payments within 7 business days, attendees may escalate the
            ticket ID and payment proof to{" "}
            <a href={`mailto:${SITE_CONFIG.supportEmail}`} className="text-purple-400 underline">
              {SITE_CONFIG.supportEmail}
            </a>
            . Evenza will investigate, mediate with the organizer, and restrict or ban non-compliant
            organizer accounts.
          </li>
        </ul>
      </section>

      <section className="rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-5 sm:p-6 space-y-2">
        <h2 className="text-lg font-bold text-white">5. How to Request a Refund or Escalation</h2>
        <p>Please include your registered email address, Razorpay Payment ID or Ticket QR Code, and reason:</p>
        <div className="text-zinc-200 space-y-1 pt-1">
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
      </section>
    </LegalPageShell>
  );
}
