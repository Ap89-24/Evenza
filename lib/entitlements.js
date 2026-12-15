// Centralized Entitlement & 4-Tier Per-Event Feature Gating Layer

export const FREE_EVENT_LIMIT = 2;

export const EVENT_PLAN_TIERS = {
  free_launch: {
    id: "free_launch",
    name: "Free Launch",
    price: "₹0",
    period: "First 2 events",
    priceAmount: 0,
    pricePaise: 0,
    billingType: "free",
    summary: "First 2 events with every feature unlocked",
    eventLimit: FREE_EVENT_LIMIT,
    attendeeLimit: 50,
    teamMemberLimit: 5,
    features: [
      "First 2 events free",
      "Every Evenza feature unlocked for your first 2 events",
      "AI Event Copilot, Proactive Intelligence & All 10 Marketing AI templates",
      "All 6 Analytics, Custom Branding Colors, Certificates & Executive Reporting",
      "Multiple Ticket Types & up to 5 Organizers (max 50 attendees/event)",
    ],
  },
  starter: {
    id: "starter",
    name: "Starter",
    price: "₹299",
    period: "/event",
    priceAmount: 299,
    pricePaise: 29900,
    billingType: "per_event",
    summary: "Basic event management",
    attendeeLimit: 250,
    teamMemberLimit: 1,
    features: [
      "Basic event management per event",
      "Up to 250 attendees/event",
      "Multiple ticket types & pricing tiers",
      "Core Marketing AI templates & CSV export",
      "Company logo & QR gate check-in",
    ],
  },
  professional: {
    id: "professional",
    name: "Professional",
    price: "₹799",
    period: "/event",
    priceAmount: 799,
    pricePaise: 79900,
    billingType: "per_event",
    badge: "POPULAR",
    summary: "Advanced analytics + AI Copilot",
    attendeeLimit: 500,
    teamMemberLimit: 1,
    features: [
      "Advanced analytics (All 6 insights + Health score)",
      "AI Event Copilot (grounded live telemetry)",
      "Proactive Event Intelligence & Gate Alerts",
      "Full Marketing AI toolkit (10 templates) & Certificates",
      "Custom branding colors & up to 500 attendees/event",
    ],
  },
  business: {
    id: "business",
    name: "Business",
    price: "₹1,999",
    period: "/event",
    priceAmount: 1999,
    pricePaise: 199900,
    billingType: "per_event",
    badge: "FULL SUITE",
    summary: "Advanced AI + multiple organizers + advanced reporting",
    attendeeLimit: 1000,
    teamMemberLimit: 5,
    features: [
      "Advanced AI (Copilot, Intelligence & Full Marketing)",
      "Multiple organizers (up to 5 team members)",
      "Advanced reporting & Executive Report export",
      "Custom domain & platform branding removal",
      "Up to 1,000 attendees/event",
    ],
  },
};

export const PAID_EVENT_TIERS = ["starter", "professional", "business"];

export const PLAN_PRICING = {
  FREE: EVENT_PLAN_TIERS.free_launch,
  STARTER: EVENT_PLAN_TIERS.starter,
  PROFESSIONAL: EVENT_PLAN_TIERS.professional,
  BUSINESS: EVENT_PLAN_TIERS.business,
  PRO: {
    id: "pro",
    name: "PRO / BUSINESS",
    price: "₹1999",
    priceAmount: 1999,
    period: "/month",
    eventLimit: Infinity,
    attendeeLimit: 1000,
    teamMemberLimit: 5,
  },
};

export function getTierConfig(tier) {
  return EVENT_PLAN_TIERS[tier] || EVENT_PLAN_TIERS.free_launch;
}

export function getUserPlan(user) {
  if (!user) return "free";
  return user.plan === "pro" ? "pro" : "free";
}

export function isProUser(user) {
  return getUserPlan(user) === "pro";
}

export function getEffectiveEventTier(event, organizerUser) {
  if (organizerUser?.plan === "pro") {
    return "business";
  }
  if (event?.eventTier && EVENT_PLAN_TIERS[event.eventTier]) {
    return event.eventTier;
  }
  return "free_launch";
}

export function getTierAttendeeLimit(tierOrPlan) {
  if (tierOrPlan === "pro") return 1000;
  return getTierConfig(tierOrPlan).attendeeLimit;
}

export function tierHasMultipleTicketTypes(tier) {
  return (
    tier === "free_launch" ||
    tier === "starter" ||
    tier === "professional" ||
    tier === "business"
  );
}

export function tierHasAdvancedAnalytics(tier) {
  return tier === "free_launch" || tier === "professional" || tier === "business";
}

export function tierHasAiCopilot(tier) {
  return tier === "free_launch" || tier === "professional" || tier === "business";
}

export function tierHasFullMarketingAI(tier) {
  return tier === "free_launch" || tier === "professional" || tier === "business";
}

export function tierHasCustomBranding(tier) {
  return tier === "free_launch" || tier === "professional" || tier === "business";
}

export function tierHasCertificates(tier) {
  return tier === "free_launch" || tier === "professional" || tier === "business";
}

export function tierHasAdvancedReporting(tier) {
  return tier === "free_launch" || tier === "business";
}

export function tierHasMultipleOrganizers(tier) {
  return tier === "free_launch" || tier === "business";
}

export function getPlanLimits(user) {
  const plan = getUserPlan(user);
  return plan === "pro" ? PLAN_PRICING.PRO : PLAN_PRICING.FREE;
}

export function canCreateEvent(user, existingEventsCount = 0) {
  if (isProUser(user)) return { allowed: true };
  const currentCount = user?.freeEventsCreated ?? existingEventsCount;
  if (currentCount >= FREE_EVENT_LIMIT) {
    return {
      allowed: false,
      reason: "limit_reached",
      message: `You've reached your Free Launch limit (${FREE_EVENT_LIMIT} events). Choose Starter (₹299/event), Professional (₹799/event), or Business (₹1,999/event) to continue.`,
    };
  }
  return { allowed: true };
}

export function canRegisterAttendee(organizerUserOrPlan, currentRegistrationCount, eventCapacity, eventTier = null) {
  const effectiveTier =
    typeof organizerUserOrPlan === "string"
      ? organizerUserOrPlan === "pro"
        ? "business"
        : eventTier || "free_launch"
      : getEffectiveEventTier({ eventTier }, organizerUserOrPlan);
  const limit = getTierAttendeeLimit(effectiveTier);
  const effectiveCapacity = Math.min(eventCapacity || limit, limit);
  if (currentRegistrationCount >= effectiveCapacity) {
    return {
      allowed: false,
      isFull: true,
      message: `This event has reached its capacity limit (${effectiveCapacity} attendees).`,
    };
  }
  return { allowed: true };
}

export function canUseAICopilot(user, event = null) {
  return tierHasAiCopilot(getEffectiveEventTier(event, user));
}

export function canUseFullMarketingAI(user, event = null) {
  return tierHasFullMarketingAI(getEffectiveEventTier(event, user));
}

export function canUseAdvancedAnalytics(user, event = null) {
  return tierHasAdvancedAnalytics(getEffectiveEventTier(event, user));
}

export function canUseCustomBranding(user, event = null) {
  return tierHasCustomBranding(getEffectiveEventTier(event, user));
}

export function canCreateMultipleTicketTypes(user, event = null) {
  return tierHasMultipleTicketTypes(getEffectiveEventTier(event, user));
}

export function canGenerateCertificates(user, event = null) {
  return tierHasCertificates(getEffectiveEventTier(event, user));
}

export function canUseCustomDomain(user, event = null) {
  return tierHasAdvancedReporting(getEffectiveEventTier(event, user));
}

export function canRemovePlatformBranding(user, event = null) {
  return tierHasAdvancedReporting(getEffectiveEventTier(event, user));
}

export function getTeamMemberLimit(user, hasBusinessPass = false) {
  return isProUser(user) || hasBusinessPass ? 5 : 1;
}
