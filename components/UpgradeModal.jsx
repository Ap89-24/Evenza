"use client";

import React, { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "./ui/dialog";
import { Button } from "./ui/button";
import { Badge } from "./ui/badge";
import {
  Check,
  Crown,
  Loader2,
  Sparkles,
  Zap,
  Building2,
  Rocket,
  TicketCheck,
} from "lucide-react";
import { useConvexQuery } from "@/hooks/use-convex-query";
import { useAction, useMutation } from "convex/react";
import { useUser } from "@clerk/nextjs";
import { api } from "@/convex/_generated/api";
import { loadRazorpayCheckoutScript } from "@/lib/razorpay";
import {
  EVENT_PLAN_TIERS,
  PAID_EVENT_TIERS,
  FREE_EVENT_LIMIT,
} from "@/lib/entitlements";
import CheckoutConsentCheckbox from "./CheckoutConsentCheckbox";
import { toast } from "sonner";

function resolveDefaultTier(trigger, defaultTier) {
  if (defaultTier && EVENT_PLAN_TIERS[defaultTier]?.priceAmount > 0) {
    return defaultTier;
  }
  switch (trigger) {
    case "team":
    case "domain":
    case "reporting":
      return "business";
    case "limit":
    case "tickets":
    case "attendee":
      return "starter";
    case "copilot":
    case "marketing":
    case "color":
    case "branding":
    case "analytics":
    case "certificate":
    case "intelligence":
    default:
      return "professional";
  }
}

const TIER_ICONS = {
  starter: Zap,
  professional: Sparkles,
  business: Building2,
};

const UpgradeModal = ({
  isOpen,
  onClose,
  trigger = "limit",
  eventId = null,
  defaultTier = null,
  onPassPurchased = null,
}) => {
  const [selectedTier, setSelectedTier] = useState(() =>
    resolveDefaultTier(trigger, defaultTier)
  );
  const [upgrading, setUpgrading] = useState(false);
  const [applyingPassId, setApplyingPassId] = useState("");
  const [acceptedPolicies, setAcceptedPolicies] = useState(false);
  const { user } = useUser();
  const { data: currentUser } = useConvexQuery(api.users.getCurrentUser);
  const { data: availablePasses = [] } = useConvexQuery(
    api.payments.mutations.getAvailableEventPasses,
    isOpen ? {} : "skip"
  );

  const createEventPassOrder = useAction(
    api.payments.eventOrders.createEventPassOrder
  );
  const verifyEventPassPayment = useAction(
    api.payments.eventOrders.verifyEventPassPayment
  );
  const upgradeEventWithPass = useMutation(api.events.upgradeEventWithPass);

  const isPro = currentUser?.plan === "pro";
  const activeTierConfig =
    EVENT_PLAN_TIERS[selectedTier] || EVENT_PLAN_TIERS.professional;

  const handleApplyExistingPass = async (pass) => {
    if (!eventId || !pass?._id) return;
    try {
      setApplyingPassId(String(pass._id));
      await upgradeEventWithPass({
        eventId,
        eventPassId: pass._id,
      });
      const tierName = EVENT_PLAN_TIERS[pass.tier]?.name || pass.tier;
      toast.success(`Event upgraded using your ${tierName} pass!`);
      onPassPurchased?.({ passId: pass._id, tier: pass.tier });
      onClose?.();
    } catch (error) {
      toast.error(error?.message || "Failed to apply event pass.");
    } finally {
      setApplyingPassId("");
    }
  };

  const handleCheckout = async () => {
    if (!acceptedPolicies) {
      toast.error(
        "Please read and agree to the Terms & Conditions and Refund & Cancellation Policy."
      );
      return;
    }

    try {
      setUpgrading(true);

      const scriptLoaded = await loadRazorpayCheckoutScript();
      if (!scriptLoaded) {
        toast.error(
          "Unable to load Razorpay Checkout SDK. Please check your internet connection."
        );
        setUpgrading(false);
        return;
      }

      toast.loading(`Preparing ${activeTierConfig.name} Event Pass...`, {
        id: "razorpay-init",
      });
      const checkoutData = await createEventPassOrder({
        tier: selectedTier,
        userEmail: user?.primaryEmailAddress?.emailAddress,
        userName: user?.fullName || user?.firstName || "Evenza User",
      });
      toast.dismiss("razorpay-init");

      if (!checkoutData || !checkoutData.orderId) {
        throw new Error("Unable to initialize Razorpay order.");
      }

      const options = {
        key: checkoutData.keyId,
        amount: checkoutData.amount,
        currency: checkoutData.currency,
        order_id: checkoutData.orderId,
        name: `Evenza ${checkoutData.planName}`,
        description: `Evenza ${checkoutData.planName} Event Pass (₹${checkoutData.amountInr}/event)`,
        image: "/evenza-icon.png",
        prefill: {
          name:
            checkoutData.userName ||
            currentUser?.name ||
            user?.fullName ||
            "",
          email:
            checkoutData.userEmail ||
            currentUser?.email ||
            user?.primaryEmailAddress?.emailAddress ||
            "",
        },
        theme: {
          color: "#9333ea",
        },
        handler: async function (response) {
          try {
            toast.loading("Verifying payment with Razorpay...", {
              id: "razorpay-verify",
            });

            const verifyResult = await verifyEventPassPayment({
              razorpayOrderId: response.razorpay_order_id,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpaySignature: response.razorpay_signature,
            });

            toast.dismiss("razorpay-verify");

            if (!verifyResult?.success) {
              toast.error(
                "Payment verification could not be confirmed. Our webhooks will reconcile shortly."
              );
              return;
            }

            if (eventId && verifyResult.passId) {
              await upgradeEventWithPass({
                eventId,
                eventPassId: verifyResult.passId,
              });
              toast.success(
                `Event upgraded to ${verifyResult.planName}! All features are unlocked.`
              );
            } else {
              toast.success(
                `${verifyResult.planName} Event Pass verified! Ready to use on any event.`
              );
            }

            onPassPurchased?.(verifyResult);
            onClose?.();
          } catch (verifyErr) {
            toast.dismiss("razorpay-verify");
            toast.error(verifyErr?.message || "Payment verification failed.");
          } finally {
            setUpgrading(false);
          }
        },
        modal: {
          ondismiss: function () {
            setUpgrading(false);
            toast.info("Checkout was cancelled.");
          },
        },
      };

      const razorpayInstance = new window.Razorpay(options);
      razorpayInstance.on("payment.failed", function (failResponse) {
        setUpgrading(false);
        toast.error(
          failResponse?.error?.description ||
            "Payment failed. Please try another payment method."
        );
      });

      razorpayInstance.open();
    } catch (error) {
      toast.dismiss("razorpay-init");
      toast.error(error?.message || "Could not start checkout. Please try again.");
      setUpgrading(false);
    }
  };

  const getTriggerText = () => {
    switch (trigger) {
      case "limit":
        return `You've experienced all features on your ${FREE_EVENT_LIMIT} Free Launch events. Pick a per-event plan to host more events.`;
      case "attendee":
        return "Upgrade this event to unlock higher attendee capacity (up to 1,000 attendees).";
      case "copilot":
      case "intelligence":
        return "AI Event Copilot & Proactive Intelligence are included in Professional (₹799) & Business (₹1,999).";
      case "marketing":
        return "Unlock all 10 Marketing AI formats with Professional (₹799) or Business (₹1,999).";
      case "color":
      case "branding":
        return "Custom theme branding is included in Professional (₹799/event) and Business (₹1,999/event).";
      case "analytics":
        return "Advanced Analytics & Health Score are included in Professional (₹799) and Business (₹1,999).";
      case "tickets":
        return "Multiple ticket tiers unlock starting with Starter (₹299/event).";
      case "certificate":
        return "Certificate generation is included in Professional (₹799) and Business (₹1,999).";
      case "team":
      case "domain":
      case "reporting":
        return "Multi-organizer team access & Executive Reporting require the Business plan (₹1,999/event).";
      case "header":
      default:
        return "Try every Evenza feature free for your first 2 events, then pay per event as you grow.";
    }
  };

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) {
          setAcceptedPolicies(false);
          onClose?.();
        }
      }}
    >
      <DialogContent className="sm:max-w-5xl bg-zinc-950 border-purple-500/30 text-white max-h-[92vh] overflow-y-auto p-5 md:p-8">
        <DialogHeader className="text-center space-y-2.5">
          <div className="mx-auto w-12 h-12 rounded-2xl bg-gradient-to-tr from-purple-600 to-pink-500 flex items-center justify-center shadow-lg shadow-purple-500/30">
            <Crown className="w-6 h-6 text-white" />
          </div>
          <DialogTitle className="text-2xl md:text-3xl font-extrabold text-white tracking-tight">
            {eventId ? "Upgrade This Event" : "Choose Your Event Plan"}
          </DialogTitle>
          <DialogDescription className="text-gray-300 text-sm md:text-base max-w-2xl mx-auto">
            {getTriggerText()}
          </DialogDescription>
        </DialogHeader>

        {/* Free Launch Banner */}
        <div className="mt-4 rounded-xl border border-zinc-800 bg-zinc-900/70 px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Rocket className="w-4 h-4 text-emerald-400 shrink-0" />
            <div className="text-xs sm:text-sm">
              <span className="font-semibold text-white">Free Launch — ₹0</span>
              <span className="text-gray-400">
                {" "}
                • First {FREE_EVENT_LIMIT} events with EVERY feature unlocked (AI Copilot, Event Intelligence, all 10 AI templates, custom branding, multi-tickets, certificates &amp; 50 attendees/event)
              </span>
            </div>
          </div>
          <Badge variant="outline" className="border-emerald-500/40 text-emerald-300 w-fit shrink-0 text-[11px]">
            All Features • First {FREE_EVENT_LIMIT} Events
          </Badge>
        </div>

        {/* Apply existing available pass if upgrading an existing event */}
        {eventId && availablePasses.length > 0 && (
          <div className="mt-3 rounded-xl border border-emerald-500/30 bg-emerald-950/20 p-3.5 space-y-2">
            <p className="text-xs font-semibold text-emerald-300 flex items-center gap-1.5">
              <TicketCheck className="w-4 h-4" />
              You have {availablePasses.length} unused Event Pass{availablePasses.length > 1 ? "es" : ""} — apply instantly:
            </p>
            <div className="flex flex-wrap gap-2">
              {availablePasses.map((pass) => {
                const tierLabel = EVENT_PLAN_TIERS[pass.tier]?.name || pass.tier;
                const isBusy = applyingPassId === String(pass._id);
                return (
                  <Button
                    key={pass._id}
                    type="button"
                    size="sm"
                    disabled={Boolean(applyingPassId) || upgrading}
                    onClick={() => void handleApplyExistingPass(pass)}
                    className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs"
                  >
                    {isBusy ? (
                      <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                    ) : (
                      <Check className="w-3.5 h-3.5 mr-1.5" />
                    )}
                    Apply {tierLabel} Pass
                  </Button>
                );
              })}
            </div>
          </div>
        )}

        {/* 3 Paid Per-Event Tiers */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 my-5">
          {PAID_EVENT_TIERS.map((tierId) => {
            const tier = EVENT_PLAN_TIERS[tierId];
            if (!tier) return null;
            const Icon = TIER_ICONS[tier.id] || Sparkles;
            const isSelected = selectedTier === tier.id;
            const isPopular = tier.id === "professional";

            return (
              <button
                key={tier.id}
                type="button"
                onClick={() => setSelectedTier(tier.id)}
                className={`text-left rounded-2xl border p-5 flex flex-col justify-between space-y-4 transition-all cursor-pointer ${
                  isSelected
                    ? "border-purple-400 bg-gradient-to-b from-purple-950/60 via-zinc-900 to-zinc-950 ring-2 ring-purple-500/40 shadow-xl shadow-purple-500/15"
                    : "border-zinc-800 bg-zinc-900/50 hover:border-purple-500/40"
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Icon className="w-4 h-4 text-purple-400 shrink-0" />
                      <h3 className="text-lg font-bold text-white">{tier.name}</h3>
                    </div>
                    {isPopular && (
                      <Badge className="bg-gradient-to-r from-purple-500 to-pink-500 text-white border-0 text-[10px] px-2">
                        POPULAR
                      </Badge>
                    )}
                    {isSelected && !isPopular && (
                      <Badge className="bg-purple-500/20 text-purple-300 border-purple-500/40 text-[10px]">
                        Selected
                      </Badge>
                    )}
                  </div>

                  <div>
                    <span className="text-3xl font-extrabold text-white">
                      {tier.price}
                    </span>
                    <span className="text-gray-400 text-xs"> {tier.period}</span>
                    <p className="text-xs text-purple-300 mt-1">{tier.summary}</p>
                  </div>

                  <ul className="space-y-2 text-xs text-gray-200 pt-1">
                    {tier.features.map((feature) => (
                      <li key={feature} className="flex items-start gap-2">
                        <Check className="w-3.5 h-3.5 text-purple-400 shrink-0 mt-0.5" />
                        <span>{feature}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </button>
            );
          })}
        </div>

        {isPro ? (
          <div className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-950/20 text-center space-y-2">
            <p className="text-sm font-semibold text-emerald-300">
              ✓ You&apos;re on Legacy Pro — unlimited events and all Business features are already unlocked on your account.
            </p>
          </div>
        ) : (
          <div className="max-w-xl mx-auto w-full space-y-3">
            <div className="p-2.5 rounded-xl border border-purple-500/20 bg-purple-950/20 text-center">
              <p className="text-[11px] text-purple-300 font-medium">
                ⚡ One-time per-event pass powered by Razorpay (No recurring lock-in)
              </p>
              <p className="text-[10px] text-gray-400 mt-0.5">
                Supports UPI, Cards, NetBanking &amp; Wallets • Server-verified activation
              </p>
            </div>

            <CheckoutConsentCheckbox
              id="pro-checkout-consent"
              checked={acceptedPolicies}
              onChange={setAcceptedPolicies}
              disabled={upgrading}
            />

            <Button
              type="button"
              onClick={() => void handleCheckout()}
              disabled={upgrading || !acceptedPolicies}
              className="w-full py-6 bg-gradient-to-r from-purple-600 via-pink-600 to-orange-500 hover:from-purple-500 hover:to-orange-400 disabled:opacity-50 text-white font-bold rounded-xl shadow-lg shadow-purple-500/25 transition-all duration-300 cursor-pointer"
            >
              {upgrading ? (
                <>
                  <Loader2 className="w-5 h-5 mr-2 animate-spin" /> Setting up Razorpay...
                </>
              ) : (
                <>
                  <Sparkles className="w-5 h-5 mr-2" />
                  {eventId
                    ? `Upgrade Event to ${activeTierConfig.name} — ${activeTierConfig.price}`
                    : `Buy ${activeTierConfig.name} Pass — ${activeTierConfig.price}/event`}
                </>
              )}
            </Button>
          </div>
        )}

        <div className="text-center mt-2">
          <Button
            type="button"
            variant="ghost"
            onClick={onClose}
            className="text-gray-400 hover:text-white text-xs"
          >
            Maybe Later
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default UpgradeModal;
