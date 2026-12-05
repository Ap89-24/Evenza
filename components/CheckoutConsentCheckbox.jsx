"use client";

import React from "react";
import Link from "next/link";

export default function CheckoutConsentCheckbox({
  id = "checkout-policy-consent",
  checked,
  onChange,
  disabled = false,
}) {
  return (
    <label
      htmlFor={id}
      className="flex items-start gap-2.5 p-3 rounded-xl border border-zinc-800 bg-zinc-900/70 cursor-pointer hover:border-zinc-700 transition-colors select-none"
    >
      <input
        id={id}
        type="checkbox"
        checked={Boolean(checked)}
        onChange={(e) => onChange(e.target.checked)}
        disabled={disabled}
        className="mt-0.5 h-4 w-4 shrink-0 rounded border-zinc-600 bg-zinc-950 accent-purple-600 cursor-pointer"
      />
      <span className="text-xs text-zinc-300 leading-relaxed">
        I have read and agree to the{" "}
        <Link
          href="/terms"
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          className="text-purple-400 hover:text-purple-300 underline underline-offset-2 font-medium"
        >
          Terms &amp; Conditions
        </Link>{" "}
        and{" "}
        <Link
          href="/refund-policy"
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          className="text-purple-400 hover:text-purple-300 underline underline-offset-2 font-medium"
        >
          Refund &amp; Cancellation Policy
        </Link>
        .
      </span>
    </label>
  );
}
