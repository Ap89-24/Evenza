import Link from "next/link";
import { AlertCircle } from "lucide-react";
import LegalPageShell from "@/components/LegalPageShell";
import { SITE_CONFIG } from "@/lib/site-config";

export const metadata = {
  title: "Disclaimer",
  description:
    "Platform disclaimer clarifying the responsibilities of Evenza versus independent Event Organizers, AI-generated content, and offline venue payments.",
  alternates: {
    canonical: "/disclaimer",
  },
};

export default function DisclaimerPage() {
  return (
    <LegalPageShell
      title="Disclaimer"
      subtitle="Clarification of responsibilities between Evenza as a software & discovery intermediary and independent Event Organizers."
      activePath="/disclaimer"
      icon={AlertCircle}
    >
      <section className="rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-5 sm:p-6 space-y-3">
        <h2 className="text-lg font-bold text-white">
          1. Responsibilities of Evenza vs. Event Organizers
        </h2>
        <div className="grid sm:grid-cols-2 gap-4 pt-1">
          <div className="p-4 rounded-xl border border-purple-500/30 bg-purple-950/20 space-y-2">
            <h3 className="font-bold text-purple-300">What Evenza Provides &amp; Owns</h3>
            <ul className="list-disc pl-4 space-y-1.5 text-xs sm:text-sm text-zinc-300">
              <li>Cloud event publishing, discovery, and attendee registration software.</li>
              <li>Unique QR-code ticket generation and gate check-in scanning tools.</li>
              <li>AI Event Creator, AI Event Copilot, and Marketing AI SaaS utilities.</li>
              <li>
                Secure online billing exclusively for <strong>Evenza Pro</strong> monthly
                subscriptions via Razorpay.
              </li>
              <li>Platform security, uptime efforts, and grievance escalation handling.</li>
            </ul>
          </div>

          <div className="p-4 rounded-xl border border-amber-500/30 bg-amber-950/20 space-y-2">
            <h3 className="font-bold text-amber-300">What Event Organizers Own</h3>
            <ul className="list-disc pl-4 space-y-1.5 text-xs sm:text-sm text-zinc-300">
              <li>Accuracy of event dates, descriptions, ticket pricing, and capacities.</li>
              <li>Venue arrangements, safety, security, permits, and legal compliance.</li>
              <li>Direct offline ticket payment collection at the venue (Cash/UPI).</li>
              <li>Actual event delivery, speaker/artist fulfillment, and quality.</li>
              <li>
                Refunding offline-collected ticket money if the event is cancelled or postponed.
              </li>
            </ul>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-5 sm:p-6 space-y-3">
        <h2 className="text-lg font-bold text-white">
          2. Intermediary Status &amp; No Event Endorsement
        </h2>
        <p>
          <strong>{SITE_CONFIG.platformName}</strong> ({SITE_CONFIG.websiteUrl}) acts strictly as an
          online technology platform and intermediary under the Information Technology Act, 2000.
          Listing of an event on Evenza does not constitute an endorsement, warranty, or guarantee by
          Evenza regarding the organizer&apos;s identity, venue safety, event quality, or compliance
          with local laws. Attendees are advised to exercise standard prudence before attending
          in-person events or making offline payments at a venue.
        </p>
      </section>

      <section className="rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-5 sm:p-6 space-y-3">
        <h2 className="text-lg font-bold text-white">3. Offline Venue Payment Disclaimer</h2>
        <p>
          Because Evenza does <strong>not</strong> process online payments for event tickets,
          Evenza never holds attendee ticket funds in escrow. All paid event ticket settlements
          occur directly between the attendee and the Event Organizer at the physical venue. Evenza
          provides ledger tracking (<code>pay_at_venue</code> / <code>paid_at_venue</code>) as a
          bookkeeping tool for organizers and attendees, but is not a party to cash or direct UPI
          transfers at the venue.
        </p>
      </section>

      <section className="rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-5 sm:p-6 space-y-3">
        <h2 className="text-lg font-bold text-white">4. AI-Generated Content Disclaimer</h2>
        <p>
          Evenza&apos;s AI Event Creator, AI Event Copilot, and Marketing AI generate suggestions
          and drafts using third-party large language models. AI outputs may contain inaccuracies
          or assumptions. Event Organizers are solely responsible for reviewing, editing, and
          verifying all dates, locations, pricing, legal claims, and promotional statements before
          publishing or distributing them.
        </p>
      </section>

      <section className="rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-5 sm:p-6 space-y-3">
        <h2 className="text-lg font-bold text-white">5. External Links &amp; Questions</h2>
        <p>
          Event listings may contain external venue map links or third-party resources outside our
          control. If you spot a suspicious, fraudulent, or unsafe event listing, please report it
          immediately via{" "}
          <a href={`mailto:${SITE_CONFIG.supportEmail}`} className="text-purple-400 underline">
            {SITE_CONFIG.supportEmail}
          </a>{" "}
          or our{" "}
          <Link href="/contact" className="text-purple-400 underline">
            Contact Us
          </Link>{" "}
          page.
        </p>
      </section>
    </LegalPageShell>
  );
}
