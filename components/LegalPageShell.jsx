import Link from "next/link";
import { ArrowLeft, Calendar, ShieldCheck } from "lucide-react";
import { LEGAL_NAV_LINKS, SITE_CONFIG } from "@/lib/site-config";

export default function LegalPageShell({
  title,
  subtitle,
  activePath,
  icon: Icon = ShieldCheck,
  children,
}) {
  return (
    <div className="min-h-screen pb-20 px-2 sm:px-6 text-zinc-100">
      <div className="max-w-4xl mx-auto space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-xs sm:text-sm text-zinc-400 hover:text-white transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Evenza
          </Link>

          <div className="inline-flex items-center gap-1.5 text-xs text-zinc-400 bg-zinc-900/80 border border-zinc-800 px-3 py-1.5 rounded-full">
            <Calendar className="w-3.5 h-3.5 text-purple-400" />
            <span>Last Updated: {SITE_CONFIG.effectiveDate}</span>
          </div>
        </div>

        {/* Legal Navigation Pills */}
        <nav
          aria-label="Legal & Compliance Pages"
          className="flex flex-wrap gap-2 p-1.5 rounded-2xl bg-zinc-900/70 border border-zinc-800/80"
        >
          {LEGAL_NAV_LINKS.map((item) => {
            const isActive = item.href === activePath;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-all ${
                  isActive
                    ? "bg-purple-600 text-white shadow-sm"
                    : "text-zinc-400 hover:text-white hover:bg-zinc-800/70"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Page Header */}
        <header className="space-y-3 border-b border-zinc-800/80 pb-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-purple-950/50 border border-purple-500/30 text-purple-300 text-xs font-medium">
            <Icon className="w-3.5 h-3.5" />
            <span>
              {SITE_CONFIG.platformName} • {SITE_CONFIG.websiteUrl}
            </span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
            {title}
          </h1>
          {subtitle && (
            <p className="text-sm sm:text-base text-zinc-400 leading-relaxed max-w-3xl">
              {subtitle}
            </p>
          )}
        </header>

        {/* Content */}
        <div className="space-y-6 text-sm text-zinc-300 leading-relaxed">
          {children}
        </div>
      </div>
    </div>
  );
}
