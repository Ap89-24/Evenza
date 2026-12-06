import Link from "next/link";
import { Clock, Globe, Mail, MapPin, Phone, ShieldCheck } from "lucide-react";
import LegalPageShell from "@/components/LegalPageShell";
import { SITE_CONFIG } from "@/lib/site-config";

export const metadata = {
  title: "Contact Us",
  description:
    "Official support contact details, phone number, registered address, and grievance redressal for Evenza.",
  alternates: {
    canonical: "/contact",
  },
};

export default function ContactPage() {
  return (
    <LegalPageShell
      title="Contact Us"
      subtitle="Reach Evenza directly for subscription billing support, ticket escalation, privacy/DPDP requests, or organizer inquiries."
      activePath="/contact"
      icon={Mail}
    >
      <section className="grid sm:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5 space-y-3">
          <div className="flex items-center gap-2.5 text-purple-300 font-bold text-base">
            <Globe className="w-5 h-5" />
            <span>Platform Details</span>
          </div>
          <div className="space-y-2 text-sm text-zinc-300">
            <p>
              <span className="text-zinc-400">Platform:</span>{" "}
              <strong className="text-white">{SITE_CONFIG.platformName}</strong>
            </p>
            <p>
              <span className="text-zinc-400">Website:</span>{" "}
              <a
                href={SITE_CONFIG.websiteUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-purple-400 hover:underline font-medium"
              >
                {SITE_CONFIG.websiteUrl}
              </a>
            </p>
            <p>
              <span className="text-zinc-400">Operated By / Grievance Officer:</span>{" "}
              <strong className="text-white">{SITE_CONFIG.operatorName}</strong>
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5 space-y-3">
          <div className="flex items-center gap-2.5 text-emerald-300 font-bold text-base">
            <Mail className="w-5 h-5" />
            <span>Support Email &amp; Phone</span>
          </div>
          <div className="space-y-2.5 text-sm text-zinc-300">
            <p className="flex items-center gap-2">
              <Mail className="w-4 h-4 text-zinc-400 shrink-0" />
              <a
                href={`mailto:${SITE_CONFIG.supportEmail}`}
                className="text-purple-400 hover:underline font-medium break-all"
              >
                {SITE_CONFIG.supportEmail}
              </a>
            </p>
            <p className="flex items-center gap-2">
              <Phone className="w-4 h-4 text-zinc-400 shrink-0" />
              <a
                href={`tel:${SITE_CONFIG.contactTel}`}
                className="text-purple-400 hover:underline font-medium"
              >
                {SITE_CONFIG.contactNumber}
              </a>
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5 space-y-3">
          <div className="flex items-center gap-2.5 text-amber-300 font-bold text-base">
            <MapPin className="w-5 h-5" />
            <span>Registered Business Address</span>
          </div>
          <p className="text-sm text-zinc-200 leading-relaxed">{SITE_CONFIG.businessAddress}</p>
        </div>

        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5 space-y-3">
          <div className="flex items-center gap-2.5 text-blue-300 font-bold text-base">
            <Clock className="w-5 h-5" />
            <span>Support Availability</span>
          </div>
          <p className="text-sm text-zinc-300 leading-relaxed">{SITE_CONFIG.supportHours}</p>
        </div>
      </section>

      <section className="rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-5 sm:p-6 space-y-3">
        <div className="flex items-center gap-2 text-white font-bold text-lg">
          <ShieldCheck className="w-5 h-5 text-purple-400" />
          <h2>Billing, Ticket &amp; Grievance Redressal</h2>
        </div>
        <p className="text-zinc-300">
          In accordance with the Consumer Protection (E-Commerce) Rules, 2020, the Information
          Technology Act, 2000, and the Digital Personal Data Protection Act, 2023, you can reach
          our Grievance Officer (<strong>{SITE_CONFIG.operatorName}</strong>) at{" "}
          <a href={`mailto:${SITE_CONFIG.supportEmail}`} className="text-purple-400 underline">
            {SITE_CONFIG.supportEmail}
          </a>{" "}
          or{" "}
          <a href={`tel:${SITE_CONFIG.contactTel}`} className="text-purple-400 underline">
            {SITE_CONFIG.contactNumber}
          </a>
          .
        </p>
        <ul className="list-disc pl-5 space-y-1.5 text-zinc-300">
          <li>
            <strong>Pro Subscription Billing Issues:</strong> Include your registered email and
            Razorpay Payment ID (<code>pay_...</code>) or Subscription ID (<code>sub_...</code>).
          </li>
          <li>
            <strong>Event Ticket / Organizer Escalations:</strong> Include the event title, your
            Ticket QR Code (<code>EVT-...</code>), and details of your concern.
          </li>
          <li>
            <strong>DPDP Data Access / Deletion Requests:</strong> Email from your registered
            account address with subject <code>DPDP Data Request</code>.
          </li>
        </ul>
        <div className="pt-2 flex flex-wrap gap-3 text-xs">
          <Link href="/terms" className="text-purple-400 hover:underline">
            Terms &amp; Conditions
          </Link>
          <span className="text-zinc-700">•</span>
          <Link href="/privacy" className="text-purple-400 hover:underline">
            Privacy Policy
          </Link>
          <span className="text-zinc-700">•</span>
          <Link href="/refund-policy" className="text-purple-400 hover:underline">
            Refund &amp; Cancellation Policy
          </Link>
          <span className="text-zinc-700">•</span>
          <Link href="/disclaimer" className="text-purple-400 hover:underline">
            Disclaimer
          </Link>
        </div>
      </section>
    </LegalPageShell>
  );
}
