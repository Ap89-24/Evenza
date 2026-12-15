import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import {
  checkEventAccess,
  getAuthenticatedUser,
  requireAuthenticatedUser,
  requireEventAccess,
} from "./lib/auth";

const DAY_MS = 24 * 60 * 60 * 1000;
const TEN_MIN_MS = 10 * 60 * 1000;
const FIFTEEN_MIN_MS = 15 * 60 * 1000;
const FIVE_MIN_MS = 5 * 60 * 1000;

export function sanitizeGateName(gateName) {
  if (!gateName || typeof gateName !== "string") return "Gate 1";
  const cleaned = gateName
    .trim()
    .replace(/[^a-zA-Z0-9 _-]/g, "")
    .slice(0, 40);
  return cleaned || "Gate 1";
}

function maskQrCode(qrCode) {
  if (!qrCode || typeof qrCode !== "string") return "****";
  const clean = qrCode.trim();
  if (clean.length <= 6) return "***" + clean.slice(-2);
  return `${clean.slice(0, 4)}...${clean.slice(-4)}`;
}

async function upsertEventAlert(ctx, {
  eventId,
  category,
  severity,
  title,
  message,
  recommendation,
  dedupKey,
  gateName,
  metrics,
  now,
}) {
  const existing = await ctx.db
    .query("eventAlerts")
    .withIndex("by_event_dedup", (q) =>
      q.eq("eventId", eventId).eq("dedupKey", dedupKey)
    )
    .collect();

  // Do not re-open an alert that the organizer acknowledged within the last 30 minutes
  const latest = existing.sort((a, b) => b.updatedAt - a.updatedAt)[0];
  if (latest) {
    if (
      latest.status === "acknowledged" &&
      now - (latest.acknowledgedAt || latest.updatedAt) < 30 * 60 * 1000
    ) {
      return latest._id;
    }

    await ctx.db.patch(latest._id, {
      severity,
      title,
      message,
      recommendation,
      gateName,
      metrics,
      status: latest.status === "resolved" ? "active" : latest.status,
      updatedAt: now,
    });
    return latest._id;
  }

  return await ctx.db.insert("eventAlerts", {
    eventId,
    category,
    severity,
    title,
    message,
    recommendation,
    dedupKey,
    gateName,
    metrics,
    status: "active",
    createdAt: now,
    updatedAt: now,
  });
}

function computeIntelligenceSnapshot(event, registrations, scanLogs, now = Date.now()) {
  const activeRegs = registrations.filter((r) => r.status === "registered");
  const totalRegistrations = activeRegs.length;
  const checkedInRegs = activeRegs.filter((r) => r.checkedIn);
  const checkedInCount = checkedInRegs.length;

  // Check-in windows (combine explicit scanLogs + checkedInAt from registrations without scanLogs)
  const tenMinAgo = now - TEN_MIN_MS;
  const fiveMinAgo = now - FIVE_MIN_MS;
  const fifteenMinAgo = now - FIFTEEN_MIN_MS;

  const successLogs = scanLogs.filter((s) => s.outcome === "success");
  const recent10mScans =
    successLogs.length > 0
      ? successLogs.filter((s) => s.scannedAt >= tenMinAgo).length
      : checkedInRegs.filter((r) => (r.checkedInAt || 0) >= tenMinAgo).length;

  const recent5mAllScans = scanLogs.filter((s) => s.scannedAt >= fiveMinAgo).length;
  const scansPerMinute5m = Number((recent5mAllScans / 5).toFixed(2));

  // Average time between consecutive scans
  let avgSecondsBetweenScans = 0;
  if (scanLogs.length >= 2) {
    const sorted = [...scanLogs].sort((a, b) => a.scannedAt - b.scannedAt);
    const totalSpanSec = Math.max(
      1,
      (sorted[sorted.length - 1].scannedAt - sorted[0].scannedAt) / 1000
    );
    avgSecondsBetweenScans = Math.round(totalSpanSec / (sorted.length - 1));
  }

  // Expected arrival baseline based on event duration & registered count (or capacity)
  const durationHours = Math.max(
    1,
    ((event.endDate || event.startDate + 2 * 3600000) - event.startDate) / 3600000
  );
  const expectedBase = Math.max(totalRegistrations, Math.min(event.capacity || 50, 50));
  const expectedHourlyCheckInRate = Math.max(1, Math.round(expectedBase / durationHours));
  const expected10mBaseline = Math.max(4, expectedHourlyCheckInRate / 6);

  // Predicted arrivals next hour: blend recent 15m check-in run rate with remaining pending attendees
  const pendingCount = Math.max(0, totalRegistrations - checkedInCount);
  const recent15mCheckIns =
    successLogs.length > 0
      ? successLogs.filter((s) => s.scannedAt >= fifteenMinAgo).length
      : checkedInRegs.filter((r) => (r.checkedInAt || 0) >= fifteenMinAgo).length;
  const currentHourlyPace = recent15mCheckIns * 4;
  const isBeforeStart = now < event.startDate;
  const nextHourPredictedArrivals =
    now > event.endDate
      ? 0
      : Math.min(
          pendingCount,
          currentHourlyPace > 0
            ? Math.round(currentHourlyPace * 0.7 + expectedHourlyCheckInRate * 0.3)
            : isBeforeStart && event.startDate - now <= 2 * 3600000
            ? Math.min(pendingCount, expectedHourlyCheckInRate)
            : Math.min(pendingCount, Math.round(expectedHourlyCheckInRate * 0.5))
        );

  // Per-gate aggregation
  const gateMap = new Map();
  for (const log of scanLogs) {
    const gate = log.gateName || "Gate 1";
    if (!gateMap.has(gate)) {
      gateMap.set(gate, {
        gateName: gate,
        totalScans: 0,
        successCount: 0,
        failedCount: 0,
        duplicateCount: 0,
        recent5mCount: 0,
        timestamps: [],
      });
    }
    const g = gateMap.get(gate);
    g.totalScans += 1;
    if (log.outcome === "success") g.successCount += 1;
    else if (log.outcome === "duplicate") g.duplicateCount += 1;
    else g.failedCount += 1;

    if (log.scannedAt >= fiveMinAgo) g.recent5mCount += 1;
    g.timestamps.push(log.scannedAt);
  }

  const totalGateScans = scanLogs.length;
  const gateMetrics = Array.from(gateMap.values())
    .map((g) => {
      g.timestamps.sort((a, b) => a - b);
      let avgGapSec = 0;
      if (g.timestamps.length >= 2) {
        const spanSec = Math.max(
          1,
          (g.timestamps[g.timestamps.length - 1] - g.timestamps[0]) / 1000
        );
        avgGapSec = Math.round(spanSec / (g.timestamps.length - 1));
      }
      const trafficSharePct =
        totalGateScans > 0 ? Math.round((g.totalScans / totalGateScans) * 100) : 0;
      const scansPerMin = Number((g.recent5mCount / 5).toFixed(2));
      return {
        gateName: g.gateName,
        totalScans: g.totalScans,
        successCount: g.successCount,
        failedCount: g.failedCount,
        duplicateCount: g.duplicateCount,
        scansPerMin,
        avgGapSec,
        trafficSharePct,
        status: "normal",
      };
    })
    .sort((a, b) => b.totalScans - a.totalScans);

  // Mark bottleneck/busy gates when >= 2 active gates and skewed load
  let bottleneckGate = null;
  if (gateMetrics.length >= 2 && totalGateScans >= 8) {
    const top = gateMetrics[0];
    const min = gateMetrics[gateMetrics.length - 1];
    const ratio = min.totalScans > 0 ? top.totalScans / min.totalScans : top.totalScans;
    if (top.trafficSharePct >= 60 && ratio >= 2.2) {
      top.status = "bottleneck";
      bottleneckGate = {
        ...top,
        ratio: Number(ratio.toFixed(1)),
        alternativeGates: gateMetrics
          .slice(1)
          .filter((g) => g.trafficSharePct < 35)
          .map((g) => g.gateName),
      };
    } else if (top.trafficSharePct >= 50) {
      top.status = "busy";
    }
  }

  // Registration trends (last 24h vs previous 24h)
  const last24h = activeRegs.filter((r) => r.registeredAt >= now - DAY_MS).length;
  const prev24h = activeRegs.filter(
    (r) => r.registeredAt >= now - 2 * DAY_MS && r.registeredAt < now - DAY_MS
  ).length;
  const deltaPct =
    prev24h > 0
      ? Math.round(((last24h - prev24h) / prev24h) * 100)
      : last24h > 0
      ? 100
      : 0;

  // Ticket tier velocity breakdown
  const tierBreakdown = (event.tickets || []).map((tier) => {
    const soldRegs = activeRegs.filter((r) => r.ticketTypeId === tier.id);
    const sold = soldRegs.reduce((sum, r) => sum + (r.ticketQuantity || 1), 0);
    const tierCap = Math.max(1, tier.capacity || 1);
    return {
      id: tier.id,
      name: tier.name,
      price: tier.price,
      sold,
      capacity: tierCap,
      fillPct: Math.min(100, Math.round((sold / tierCap) * 100)),
    };
  });

  // Suspicious QR detection summary
  const suspiciousOutcomes = new Set(["duplicate", "invalid_qr", "wrong_event", "cancelled"]);
  const recentSuspicious = scanLogs.filter(
    (s) => s.scannedAt >= fifteenMinAgo && suspiciousOutcomes.has(s.outcome)
  );
  const suspiciousByGate = new Map();
  const duplicateByQr = new Map();

  for (const s of recentSuspicious) {
    const gate = s.gateName || "Gate 1";
    suspiciousByGate.set(gate, (suspiciousByGate.get(gate) || 0) + 1);
    if (s.outcome === "duplicate" && s.qrCode) {
      duplicateByQr.set(s.qrCode, (duplicateByQr.get(s.qrCode) || 0) + 1);
    }
  }

  const recentSecurityEvents = scanLogs
    .filter((s) => suspiciousOutcomes.has(s.outcome))
    .sort((a, b) => b.scannedAt - a.scannedAt)
    .slice(0, 12)
    .map((s) => ({
      _id: s._id,
      gateName: s.gateName,
      outcome: s.outcome,
      qrHint: maskQrCode(s.qrCode),
      scannedAt: s.scannedAt,
    }));

  return {
    summary: {
      totalRegistrations,
      checkedInCount,
      pendingCount,
      capacity: event.capacity,
      totalScans: scanLogs.length,
      successfulScans: successLogs.length,
      failedScans: scanLogs.filter(
        (s) => s.outcome === "invalid_qr" || s.outcome === "wrong_event" || s.outcome === "cancelled"
      ).length,
      duplicateScans: scanLogs.filter((s) => s.outcome === "duplicate").length,
      recent10mScans,
      scansPerMinute5m,
      avgSecondsBetweenScans,
      expectedHourlyCheckInRate,
      expected10mBaseline: Number(expected10mBaseline.toFixed(1)),
      nextHourPredictedArrivals,
    },
    gateMetrics,
    bottleneckGate,
    registrationTrends: {
      last24h,
      prev24h,
      deltaPct,
      capacityFillPct:
        event.capacity > 0 ? Math.min(100, Math.round((totalRegistrations / event.capacity) * 100)) : 0,
      tierBreakdown,
    },
    suspiciousByGate,
    duplicateByQr,
    recentSecurityEvents,
  };
}

/**
 * Deterministic rule-based monitoring engine.
 * Evaluates event metrics and creates/updates alerts only on significant anomalies.
 * Does NOT call any LLM inside scan hot-paths.
 */
export async function evaluateEventIntelligenceInternal(ctx, eventId) {
  const event = await ctx.db.get(eventId);
  if (!event) return { evaluated: false, alertsTriggered: 0 };

  const now = Date.now();
  const [registrations, scanLogs] = await Promise.all([
    ctx.db
      .query("registrations")
      .withIndex("by_event", (q) => q.eq("eventId", eventId))
      .collect(),
    ctx.db
      .query("scanLogs")
      .withIndex("by_event", (q) => q.eq("eventId", eventId))
      .collect(),
  ]);

  const snap = computeIntelligenceSnapshot(event, registrations, scanLogs, now);
  let alertsTriggered = 0;

  // Rule A1: Attendance Arrival Spike
  const spikeRatio =
    snap.summary.expected10mBaseline > 0
      ? snap.summary.recent10mScans / snap.summary.expected10mBaseline
      : 0;
  if (snap.summary.recent10mScans >= 12 && spikeRatio >= 2.5) {
    const roundedRatio = Number(spikeRatio.toFixed(1));
    await upsertEventAlert(ctx, {
      eventId,
      category: "attendance_anomaly",
      severity: roundedRatio >= 3 ? "critical" : "warning",
      title: "Attendance Anomaly Detected",
      message: `${snap.summary.recent10mScans} attendees checked in within the last 10 minutes (${roundedRatio}x higher than expected rate).`,
      recommendation: "Open additional entry gates and deploy overflow check-in staff.",
      dedupKey: `attendance_spike:${eventId}`,
      metrics: {
        currentValue: snap.summary.recent10mScans,
        baselineValue: snap.summary.expected10mBaseline,
        ratio: roundedRatio,
      },
      now,
    });
    alertsTriggered++;
  }

  // Rule A2: Low Attendance After Start
  const thirtyMinAfterStart = event.startDate + 30 * 60 * 1000;
  if (
    now > thirtyMinAfterStart &&
    now < event.endDate &&
    snap.summary.totalRegistrations >= 10 &&
    snap.summary.checkedInCount / snap.summary.totalRegistrations < 0.25
  ) {
    const arrivalPct = Math.round(
      (snap.summary.checkedInCount / snap.summary.totalRegistrations) * 100
    );
    await upsertEventAlert(ctx, {
      eventId,
      category: "attendance_anomaly",
      severity: "warning",
      title: "Low Attendance Turnout Alert",
      message: `Only ${snap.summary.checkedInCount} of ${snap.summary.totalRegistrations} registered attendees (${arrivalPct}%) have checked in 30+ minutes after start.`,
      recommendation: "Send an arrival reminder with gate directions to pending ticket holders.",
      dedupKey: `low_attendance:${eventId}`,
      metrics: {
        currentValue: snap.summary.checkedInCount,
        baselineValue: snap.summary.totalRegistrations,
      },
      now,
    });
    alertsTriggered++;
  }

  // Rule B: Entry Bottleneck Across Gates
  if (snap.bottleneckGate) {
    const b = snap.bottleneckGate;
    const altText =
      b.alternativeGates.length > 0 ? b.alternativeGates.join(" and ") : "secondary gates";
    await upsertEventAlert(ctx, {
      eventId,
      category: "entry_bottleneck",
      severity: "critical",
      title: "Entry Bottleneck Detected",
      message: `${b.gateName} is handling ${b.trafficSharePct}% of entry traffic (${b.totalScans} scans, ${b.ratio}x load vs quietest gate). Scan-rate monitoring indicates congestion; confirm physical queue length with gate staff.`,
      recommendation: `Redirect incoming attendees towards ${altText}.`,
      dedupKey: `bottleneck:${eventId}:${b.gateName}`,
      gateName: b.gateName,
      metrics: {
        currentValue: b.totalScans,
        gateSharePct: b.trafficSharePct,
        ratio: b.ratio,
      },
      now,
    });
    alertsTriggered++;
  }

  // Rule C1: Registration Rate Drop or Surge
  const { last24h, prev24h, deltaPct, capacityFillPct, tierBreakdown } =
    snap.registrationTrends;
  if (prev24h >= 5 && deltaPct <= -40) {
    await upsertEventAlert(ctx, {
      eventId,
      category: "registration_trend",
      severity: "warning",
      title: "Registration Insight",
      message: `Event registration rate decreased by ${Math.abs(deltaPct)}% over the last 24 hours (${last24h} vs ${prev24h} prior 24h).`,
      recommendation: "Launch a targeted promotional campaign using Marketing AI to boost registrations.",
      dedupKey: `reg_drop:${eventId}`,
      metrics: { currentValue: last24h, baselineValue: prev24h, ratio: deltaPct },
      now,
    });
    alertsTriggered++;
  } else if (last24h >= 10 && prev24h > 0 && last24h >= prev24h * 2) {
    await upsertEventAlert(ctx, {
      eventId,
      category: "registration_trend",
      severity: "info",
      title: "Registration Surge Detected",
      message: `Registrations surged +${deltaPct}% in the last 24 hours (${last24h} new registrations vs ${prev24h} prior 24h).`,
      recommendation: "Review entry gate staffing and monitor remaining seat capacity.",
      dedupKey: `reg_surge:${eventId}`,
      metrics: { currentValue: last24h, baselineValue: prev24h, ratio: deltaPct },
      now,
    });
    alertsTriggered++;
  }

  // Rule C2: Fast-Selling Ticket Tier
  if (tierBreakdown.length > 1) {
    const sortedTiers = [...tierBreakdown].sort((a, b) => b.fillPct - a.fillPct);
    const hottest = sortedTiers[0];
    const slowest = sortedTiers[sortedTiers.length - 1];
    if (hottest.fillPct >= 75 && hottest.fillPct - slowest.fillPct >= 30) {
      await upsertEventAlert(ctx, {
        eventId,
        category: "registration_trend",
        severity: "info",
        title: "Ticket Tier Demand Insight",
        message: `"${hottest.name}" tickets are ${hottest.fillPct}% claimed (${hottest.sold}/${hottest.capacity}), significantly outpacing "${slowest.name}" (${slowest.fillPct}%).`,
        recommendation: "Consider reallocating capacity or highlighting remaining tier availability.",
        dedupKey: `tier_demand:${eventId}:${hottest.id}`,
        metrics: { currentValue: hottest.fillPct, baselineValue: slowest.fillPct },
        now,
      });
      alertsTriggered++;
    }
  }

  // Rule C3: Low Fill Ahead of Event
  const hoursToStart = (event.startDate - now) / (1000 * 60 * 60);
  if (hoursToStart > 0 && hoursToStart <= 48 && event.capacity >= 10 && capacityFillPct < 30) {
    await upsertEventAlert(ctx, {
      eventId,
      category: "registration_trend",
      severity: "warning",
      title: "Low Pre-Event Registration Target",
      message: `Event starts in ${Math.max(1, Math.round(hoursToStart))} hours with ${capacityFillPct}% capacity filled (${snap.summary.totalRegistrations}/${event.capacity}).`,
      recommendation: "Share WhatsApp & LinkedIn last-seats promotions immediately.",
      dedupKey: `reg_below_target:${eventId}`,
      metrics: { currentValue: snap.summary.totalRegistrations, baselineValue: event.capacity },
      now,
    });
    alertsTriggered++;
  }

  // Rule D1: Suspicious Failed / Invalid Scans by Gate
  for (const [gateName, count] of snap.suspiciousByGate.entries()) {
    if (count >= 3) {
      await upsertEventAlert(ctx, {
        eventId,
        category: "suspicious_qr",
        severity: "critical",
        title: "Security Alert",
        message: `${count} suspicious or invalid ticket scan attempts detected at ${gateName} within the last 15 minutes.`,
        recommendation: "Ask entry staff at that gate to verify affected tickets and attendee IDs manually.",
        dedupKey: `suspicious_gate:${eventId}:${gateName}`,
        gateName,
        metrics: { currentValue: count, baselineValue: 3 },
        now,
      });
      alertsTriggered++;
    }
  }

  // Rule D2: Repeated Duplicate Scans of Same QR
  for (const [qrCode, dupCount] of snap.duplicateByQr.entries()) {
    if (dupCount >= 2) {
      const hint = maskQrCode(qrCode);
      await upsertEventAlert(ctx, {
        eventId,
        category: "suspicious_qr",
        severity: "critical",
        title: "Security Alert — Duplicate QR Sharing",
        message: `Ticket ${hint} recorded ${dupCount + 1} scan attempts in 15 minutes (possible ticket sharing or replay).`,
        recommendation: "Verify the holder's identity and registration email before permitting entry.",
        dedupKey: `dup_qr:${eventId}:${hint}`,
        metrics: { currentValue: dupCount + 1, baselineValue: 2 },
        now,
      });
      alertsTriggered++;
    }
  }

  return { evaluated: true, alertsTriggered };
}

// ---------------------------------------------------------------------------
// Authenticated Organizer/Staff Queries & Mutations (Pro-Gated Intelligence)
// ---------------------------------------------------------------------------

async function hasProIntelligenceAccess(ctx, event, user) {
  if (
    !event?.eventTier ||
    event?.eventTier === "free_launch" ||
    event?.eventTier === "professional" ||
    event?.eventTier === "business"
  ) {
    return true;
  }
  if (user?.plan === "pro") return true;
  if (!event?.organizerId) return false;
  const organizer =
    event.organizerId.toString() === user._id.toString()
      ? user
      : await ctx.db.get(event.organizerId);
  return organizer?.plan === "pro";
}

export const getEventIntelligence = query({
  args: { eventId: v.id("events") },
  handler: async (ctx, args) => {
    const user = await getAuthenticatedUser(ctx);
    if (!user) return null;

    const event = await ctx.db.get(args.eventId);
    if (!event) return null;

    const { isOwner, isTeamMember } = await checkEventAccess(ctx, event, user);
    if (!isOwner && !isTeamMember) return null;

    const isPro = await hasProIntelligenceAccess(ctx, event, user);
    if (!isPro) {
      return {
        locked: true,
        requiredPlan: "pro",
      };
    }

    const [registrations, scanLogs, alerts] = await Promise.all([
      ctx.db
        .query("registrations")
        .withIndex("by_event", (q) => q.eq("eventId", args.eventId))
        .collect(),
      ctx.db
        .query("scanLogs")
        .withIndex("by_event", (q) => q.eq("eventId", args.eventId))
        .collect(),
      ctx.db
        .query("eventAlerts")
        .withIndex("by_event", (q) => q.eq("eventId", args.eventId))
        .collect(),
    ]);

    const snapshot = computeIntelligenceSnapshot(event, registrations, scanLogs, Date.now());
    const sortedAlerts = alerts
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, 30);

    const activeAlerts = sortedAlerts.filter((a) => a.status === "active");

    return {
      summary: {
        ...snapshot.summary,
        activeAlertsCount: activeAlerts.length,
        criticalAlertsCount: activeAlerts.filter((a) => a.severity === "critical").length,
      },
      gateMetrics: snapshot.gateMetrics,
      bottleneckGate: snapshot.bottleneckGate,
      registrationTrends: snapshot.registrationTrends,
      alerts: sortedAlerts,
      recentSecurityEvents: snapshot.recentSecurityEvents,
      queueNote:
        "Scan-rate monitoring detects entry bottlenecks from gate throughput; actual queue length requires staff input or dedicated queue sensors.",
    };
  },
});

export const recordFailedScanAttempt = mutation({
  args: {
    eventId: v.id("events"),
    qrCode: v.string(),
    gateName: v.optional(v.string()),
    reason: v.union(
      v.literal("invalid_qr"),
      v.literal("wrong_event"),
      v.literal("cancelled")
    ),
  },
  handler: async (ctx, args) => {
    const { user } = await requireAuthenticatedUser(ctx);
    await requireEventAccess(ctx, args.eventId, user);

    const gateName = sanitizeGateName(args.gateName);
    const boundedQr = (args.qrCode || "").trim().slice(0, 64) || "UNKNOWN";

    await ctx.db.insert("scanLogs", {
      eventId: args.eventId,
      scannedByUserId: user._id,
      gateName,
      qrCode: boundedQr,
      outcome: args.reason,
      scannedAt: Date.now(),
    });

    await evaluateEventIntelligenceInternal(ctx, args.eventId);
    return { recorded: true, gateName };
  },
});

export const refreshEventIntelligence = mutation({
  args: { eventId: v.id("events") },
  handler: async (ctx, args) => {
    const { user } = await requireAuthenticatedUser(ctx);
    const { event } = await requireEventAccess(ctx, args.eventId, user);

    const isPro = await hasProIntelligenceAccess(ctx, event, user);
    if (!isPro) {
      throw new Error("Pro subscription required for Event Intelligence & Alerts.");
    }

    const result = await evaluateEventIntelligenceInternal(ctx, args.eventId);
    return result;
  },
});

export const updateAlertStatus = mutation({
  args: {
    alertId: v.id("eventAlerts"),
    status: v.union(
      v.literal("active"),
      v.literal("acknowledged"),
      v.literal("resolved")
    ),
  },
  handler: async (ctx, args) => {
    const { user } = await requireAuthenticatedUser(ctx);
    const alert = await ctx.db.get(args.alertId);
    if (!alert) {
      throw new Error("Alert not found.");
    }

    const { event } = await requireEventAccess(ctx, alert.eventId, user);

    const isPro = await hasProIntelligenceAccess(ctx, event, user);
    if (!isPro) {
      throw new Error("Pro subscription required for Event Intelligence & Alerts.");
    }

    const now = Date.now();
    await ctx.db.patch(alert._id, {
      status: args.status,
      updatedAt: now,
      ...(args.status === "acknowledged"
        ? { acknowledgedBy: user._id, acknowledgedAt: now }
        : {}),
    });

    return { success: true, status: args.status };
  },
});
