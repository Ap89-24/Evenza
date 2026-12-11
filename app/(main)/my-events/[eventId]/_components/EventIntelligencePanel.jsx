"use client";

import React, { useState } from "react";
import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { toast } from "sonner";
import { formatDistanceToNow } from "date-fns";
import {
  Activity,
  AlertTriangle,
  Bot,
  CheckCircle2,
  Clock,
  DoorOpen,
  Info,
  Loader2,
  QrCode,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  Users,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

const SEVERITY_CONFIG = {
  critical: {
    badge: "bg-red-500/15 text-red-300 border-red-500/40",
    border: "border-red-500/40 bg-red-950/20",
    label: "Critical",
  },
  warning: {
    badge: "bg-amber-500/15 text-amber-300 border-amber-500/40",
    border: "border-amber-500/40 bg-amber-950/15",
    label: "Warning",
  },
  info: {
    badge: "bg-blue-500/15 text-blue-300 border-blue-500/40",
    border: "border-blue-500/35 bg-blue-950/15",
    label: "Insight",
  },
};

const CATEGORY_LABELS = {
  attendance_anomaly: "Attendance Pattern",
  entry_bottleneck: "Entry Bottleneck",
  registration_trend: "Registration Trend",
  suspicious_qr: "Suspicious QR Activity",
};

const HEALTH_BADGES = {
  healthy: {
    text: "All Systems Nominal",
    className: "bg-emerald-500/15 text-emerald-300 border-emerald-500/40",
  },
  attention: {
    text: "Attention Needed",
    className: "bg-amber-500/15 text-amber-300 border-amber-500/40",
  },
  critical: {
    text: "Critical Alerts Active",
    className: "bg-red-500/15 text-red-300 border-red-500/40",
  },
};

export default function EventIntelligencePanel({
  eventId,
  intelligence,
  isPro,
  onAskCopilot,
  onOpenScanner,
}) {
  const [alertFilter, setAlertFilter] = useState("active");
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [updatingAlertId, setUpdatingAlertId] = useState(null);

  const refreshIntelligence = useMutation(api.intelligence.refreshEventIntelligence);
  const updateAlertStatus = useMutation(api.intelligence.updateAlertStatus);

  const handleRefresh = async () => {
    try {
      setIsRefreshing(true);
      const res = await refreshIntelligence({ eventId });
      toast.success(
        `Monitoring scan complete (${res?.activeAlerts ?? 0} active alert${res?.activeAlerts === 1 ? "" : "s"}).`
      );
    } catch (err) {
      toast.error(err?.message || "Failed to refresh event monitoring engine.");
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleStatusChange = async (alertId, nextStatus) => {
    try {
      setUpdatingAlertId(alertId);
      await updateAlertStatus({ alertId, status: nextStatus });
      toast.success(
        nextStatus === "acknowledged"
          ? "Alert acknowledged."
          : nextStatus === "resolved"
            ? "Alert marked as resolved."
            : "Alert reopened."
      );
    } catch (err) {
      toast.error(err?.message || "Could not update alert status.");
    } finally {
      setUpdatingAlertId(null);
    }
  };

  if (!intelligence) {
    return (
      <Card className="bg-zinc-900/60 border-zinc-800">
        <CardContent className="p-8 flex flex-col items-center justify-center gap-3 text-center">
          <Loader2 className="w-6 h-6 animate-spin text-purple-400" />
          <p className="text-sm text-zinc-400">Loading real-time Event Intelligence...</p>
        </CardContent>
      </Card>
    );
  }

  const {
    summary = {},
    gateMetrics = [],
    registrationTrends = {},
    recentSecurityEvents = [],
    alerts = [],
    queueNote,
  } = intelligence;

  const activeAlertsCount = summary.activeAlertsCount ?? 0;
  const criticalCount = summary.criticalAlertsCount ?? 0;
  const warningCount = alerts.filter(
    (a) => a.status === "active" && a.severity === "warning"
  ).length;
  const healthStatus =
    criticalCount > 0
      ? "critical"
      : activeAlertsCount > 0
        ? "attention"
        : "healthy";

  const healthInfo = HEALTH_BADGES[healthStatus] || HEALTH_BADGES.healthy;
  const filteredAlerts = alerts.filter((alert) =>
    alertFilter === "all" ? true : alert.status === alertFilter
  );

  const suspiciousTotal =
    (summary.duplicateScans ?? 0) + (summary.failedScans ?? 0);
  const deltaPct = registrationTrends.deltaPct ?? 0;
  const tierBreakdown = registrationTrends.tierBreakdown || [];

  return (
    <div className="space-y-6">
      {/* Top Engine Status Header */}
      <Card className="bg-gradient-to-br from-zinc-900 via-zinc-900 to-purple-950/30 border-zinc-800">
        <CardHeader className="pb-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="p-2 rounded-lg bg-purple-500/15 border border-purple-500/30 text-purple-300">
                  <Activity className="w-4 h-4" />
                </span>
                <CardTitle className="text-lg sm:text-xl text-white">
                  Evenza AI — Event Intelligence & Proactive Alerts
                </CardTitle>
                <Badge variant="outline" className={`text-xs ${healthInfo.className}`}>
                  {healthInfo.text}
                </Badge>
              </div>
              <CardDescription className="text-xs sm:text-sm text-zinc-400">
                Real-time rule-based monitoring for attendance anomalies, gate bottlenecks,
                registration trends, and suspicious QR activity.
              </CardDescription>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {onOpenScanner && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => onOpenScanner("Gate 1")}
                  className="gap-1.5 border-zinc-700 bg-zinc-950 text-zinc-200 hover:bg-zinc-800"
                >
                  <QrCode className="w-3.5 h-3.5 text-purple-400" />
                  Open Gate Scanner
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                onClick={handleRefresh}
                disabled={isRefreshing}
                className="gap-1.5 bg-purple-600 hover:bg-purple-500 text-white"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? "animate-spin" : ""}`} />
                {isRefreshing ? "Scanning..." : "Run Live Scan"}
              </Button>
            </div>
          </div>
        </CardHeader>

        {/* Architecture & Cost Efficiency Strip */}
        <CardContent className="pt-0">
          <div className="rounded-lg bg-zinc-950/70 border border-zinc-800/80 px-3 py-2 flex items-start gap-2 text-xs text-zinc-400">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <span>
              Architecture Note: Every QR scan is persisted in Convex and checked by a
              deterministic rule engine first—LLMs run only when you ask AI Copilot to explain alerts.
            </span>
          </div>
        </CardContent>
      </Card>

      {/* 4 Telemetry KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="bg-zinc-900/60 border-zinc-800">
          <CardContent className="p-4 space-y-1.5">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>Active Alerts</span>
              <AlertTriangle
                className={`w-4 h-4 ${
                  criticalCount > 0
                    ? "text-red-400"
                    : activeAlertsCount > 0
                      ? "text-amber-400"
                      : "text-emerald-400"
                }`}
              />
            </div>
            <p className="text-2xl font-bold text-white">{activeAlertsCount}</p>
            <p className="text-xs text-zinc-400">
              {criticalCount} critical · {warningCount} warning
            </p>
          </CardContent>
        </Card>

        <Card className="bg-zinc-900/60 border-zinc-800">
          <CardContent className="p-4 space-y-1.5">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>Live Check-In Pace</span>
              <Users className="w-4 h-4 text-blue-400" />
            </div>
            <p className="text-2xl font-bold text-white">
              {summary.recent10mScans ?? 0}
              <span className="text-xs font-normal text-zinc-400 ml-1">/ 10m</span>
            </p>
            <p className="text-xs text-zinc-400">
              Next-hr est: ~{summary.nextHourPredictedArrivals ?? 0} arrivals
            </p>
          </CardContent>
        </Card>

        <Card className="bg-zinc-900/60 border-zinc-800">
          <CardContent className="p-4 space-y-1.5">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>Gates Monitored</span>
              <DoorOpen className="w-4 h-4 text-purple-400" />
            </div>
            <p className="text-2xl font-bold text-white">{gateMetrics.length}</p>
            <p className="text-xs text-zinc-400">
              {summary.totalScans ?? 0} total QR scan
              {(summary.totalScans ?? 0) === 1 ? "" : "s"} logged
            </p>
          </CardContent>
        </Card>

        <Card className="bg-zinc-900/60 border-zinc-800">
          <CardContent className="p-4 space-y-1.5">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>Suspicious QR Events</span>
              <ShieldAlert
                className={`w-4 h-4 ${
                  suspiciousTotal > 0 ? "text-red-400" : "text-emerald-400"
                }`}
              />
            </div>
            <p className="text-2xl font-bold text-white">{suspiciousTotal}</p>
            <p className="text-xs text-zinc-400">
              {summary.duplicateScans ?? 0} duplicate · {summary.failedScans ?? 0} invalid/blocked
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Proactive Alerts Center */}
      <Card className="bg-zinc-900/60 border-zinc-800">
        <CardHeader className="pb-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <CardTitle className="text-base sm:text-lg text-white flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-400" />
                Proactive Alerts Feed
              </CardTitle>
              <CardDescription className="text-xs text-zinc-400">
                Inspect anomaly explanations, follow recommended actions, or ask AI Copilot.
              </CardDescription>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {["active", "acknowledged", "resolved", "all"].map((statusKey) => (
                <button
                  key={statusKey}
                  type="button"
                  onClick={() => setAlertFilter(statusKey)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium capitalize border transition-colors ${
                    alertFilter === statusKey
                      ? "bg-purple-600 text-white border-purple-500"
                      : "bg-zinc-950 text-zinc-400 border-zinc-800 hover:text-zinc-200"
                  }`}
                >
                  {statusKey}
                </button>
              ))}
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-3">
          {filteredAlerts.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-800 bg-zinc-950/50 p-6 text-center space-y-2">
              <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto" />
              <p className="text-sm font-medium text-zinc-200">
                No {alertFilter === "all" ? "" : `${alertFilter} `}alerts at this moment
              </p>
              <p className="text-xs text-zinc-400 max-w-md mx-auto">
                The rule engine automatically monitors incoming QR scans and registration patterns.
                Click &ldquo;Run Live Scan&rdquo; anytime to force a fresh rule check.
              </p>
            </div>
          ) : (
            filteredAlerts.map((alert) => {
              const sev = SEVERITY_CONFIG[alert.severity] || SEVERITY_CONFIG.info;
              const isBusy = updatingAlertId === alert._id;
              return (
                <div
                  key={alert._id}
                  className={`rounded-xl border p-4 space-y-3 ${sev.border}`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="outline" className={`text-[11px] ${sev.badge}`}>
                          {sev.label}
                        </Badge>
                        <Badge
                          variant="outline"
                          className="text-[11px] border-zinc-700 text-zinc-300 bg-zinc-900/70"
                        >
                          {CATEGORY_LABELS[alert.category] || alert.category}
                        </Badge>
                        {alert.gateName && (
                          <Badge
                            variant="outline"
                            className="text-[11px] border-purple-500/30 text-purple-300 bg-purple-500/10"
                          >
                            {alert.gateName}
                          </Badge>
                        )}
                      </div>
                      <h4 className="text-sm sm:text-base font-semibold text-white">
                        {alert.title}
                      </h4>
                    </div>

                    <span className="text-[11px] text-zinc-400 flex items-center gap-1 shrink-0">
                      <Clock className="w-3 h-3" />
                      {formatDistanceToNow(new Date(alert.updatedAt || alert.createdAt), {
                        addSuffix: true,
                      })}
                    </span>
                  </div>

                  <p className="text-xs sm:text-sm text-zinc-200 leading-relaxed">
                    {alert.message}
                  </p>

                  <div className="rounded-lg bg-zinc-950/75 border border-zinc-800/80 px-3 py-2 text-xs text-zinc-300">
                    <span className="font-semibold text-purple-300">Recommendation: </span>
                    {alert.recommendation}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex flex-wrap gap-2">
                      {alert.status === "active" && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={isBusy}
                          onClick={() => handleStatusChange(alert._id, "acknowledged")}
                          className="h-7 text-xs border-zinc-700 bg-zinc-900 text-zinc-200 hover:bg-zinc-800"
                        >
                          Acknowledge
                        </Button>
                      )}
                      {alert.status !== "resolved" ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={isBusy}
                          onClick={() => handleStatusChange(alert._id, "resolved")}
                          className="h-7 text-xs border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20"
                        >
                          Mark Resolved
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={isBusy}
                          onClick={() => handleStatusChange(alert._id, "active")}
                          className="h-7 text-xs text-zinc-400 hover:text-zinc-200"
                        >
                          Reopen
                        </Button>
                      )}
                    </div>

                    {onAskCopilot && (
                      <Button
                        type="button"
                        size="sm"
                        onClick={() =>
                          onAskCopilot(
                            `Explain the "${alert.title}" alert (${alert.message}) and give me step-by-step actions to resolve it.`
                          )
                        }
                        className="h-7 text-xs gap-1.5 bg-purple-600/20 border border-purple-500/40 text-purple-200 hover:bg-purple-600/35"
                      >
                        <Bot className="w-3.5 h-3.5" />
                        Explain with AI Copilot {!isPro && "🔒"}
                      </Button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      {/* Gate Bottleneck Telemetry & Registration Trends Split Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Per-Gate Entry Bottleneck Monitor */}
        <Card className="bg-zinc-900/60 border-zinc-800">
          <CardHeader className="pb-3">
            <CardTitle className="text-base text-white flex items-center gap-2">
              <DoorOpen className="w-4 h-4 text-purple-400" />
              Per-Gate QR Throughput & Bottlenecks
            </CardTitle>
            <CardDescription className="text-xs text-zinc-400">
              Tracks scan rate, failed attempts, duplicate scans, and traffic distribution across entry gates.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {gateMetrics.length === 0 ? (
              <div className="rounded-lg border border-dashed border-zinc-800 p-5 text-center text-xs text-zinc-400 space-y-2">
                <p>No QR scans logged yet across any entry gate.</p>
                {onOpenScanner && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => onOpenScanner("Gate 1")}
                    className="text-xs border-zinc-700"
                  >
                    Start Scanning at Gate 1
                  </Button>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {gateMetrics.map((gate) => (
                  <div
                    key={gate.gateName}
                    className="rounded-lg bg-zinc-950/70 border border-zinc-800 p-3 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm text-white">{gate.gateName}</span>
                        <Badge
                          variant="outline"
                          className={`text-[11px] ${
                            gate.status === "bottleneck"
                              ? "border-amber-500/40 text-amber-300 bg-amber-500/10"
                              : "border-zinc-700 text-zinc-300"
                          }`}
                        >
                          {gate.trafficSharePct}% share
                        </Badge>
                      </div>
                      {onOpenScanner && (
                        <button
                          type="button"
                          onClick={() => onOpenScanner(gate.gateName)}
                          className="text-[11px] text-purple-400 hover:text-purple-300 font-medium"
                        >
                          Scan at {gate.gateName}
                        </button>
                      )}
                    </div>

                    <div className="w-full h-2 rounded-full bg-zinc-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          gate.trafficSharePct >= 60
                            ? "bg-amber-500"
                            : "bg-gradient-to-r from-purple-500 to-blue-500"
                        }`}
                        style={{ width: `${Math.min(100, Math.max(4, gate.trafficSharePct))}%` }}
                      />
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] text-zinc-400 pt-1">
                      <div>
                        <span className="text-zinc-500 block">Pace (5m)</span>
                        <span className="text-zinc-200 font-medium">
                          {gate.scansPerMin}/min
                        </span>
                      </div>
                      <div>
                        <span className="text-zinc-500 block">Admitted</span>
                        <span className="text-emerald-300 font-medium">{gate.successCount}</span>
                      </div>
                      <div>
                        <span className="text-zinc-500 block">Duplicates</span>
                        <span className="text-amber-300 font-medium">{gate.duplicateCount}</span>
                      </div>
                      <div>
                        <span className="text-zinc-500 block">Avg Gap / Failed</span>
                        <span className="text-zinc-200 font-medium">
                          {gate.avgGapSec || "-"}s /{" "}
                          <span className={gate.failedCount > 0 ? "text-red-400" : ""}>
                            {gate.failedCount}
                          </span>
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {queueNote && (
              <div className="rounded-lg bg-zinc-950/60 border border-zinc-800/80 p-2.5 flex items-start gap-2 text-[11px] text-zinc-400">
                <Info className="w-3.5 h-3.5 text-blue-400 shrink-0 mt-0.5" />
                <span>{queueNote}</span>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Registration Velocity & Suspicious QR Security Feed */}
        <div className="space-y-6">
          <Card className="bg-zinc-900/60 border-zinc-800">
            <CardHeader className="pb-3">
              <CardTitle className="text-base text-white flex items-center gap-2">
                {deltaPct < 0 ? (
                  <TrendingDown className="w-4 h-4 text-amber-400" />
                ) : (
                  <TrendingUp className="w-4 h-4 text-emerald-400" />
                )}
                Registration Trend Analysis
              </CardTitle>
              <CardDescription className="text-xs text-zinc-400">
                24-hour booking velocity, tier demand balance, and check-in conversion.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-lg bg-zinc-950/70 border border-zinc-800 p-2.5">
                  <p className="text-[11px] text-zinc-400">Last 24h</p>
                  <p className="text-lg font-bold text-white">{registrationTrends.last24h ?? 0}</p>
                </div>
                <div className="rounded-lg bg-zinc-950/70 border border-zinc-800 p-2.5">
                  <p className="text-[11px] text-zinc-400">Prev 24h</p>
                  <p className="text-lg font-bold text-zinc-300">{registrationTrends.prev24h ?? 0}</p>
                </div>
                <div className="rounded-lg bg-zinc-950/70 border border-zinc-800 p-2.5">
                  <p className="text-[11px] text-zinc-400">24h Change</p>
                  <p
                    className={`text-lg font-bold ${
                      deltaPct >= 0 ? "text-emerald-400" : "text-amber-400"
                    }`}
                  >
                    {`${deltaPct > 0 ? "+" : ""}${deltaPct}%`}
                  </p>
                </div>
              </div>

              {tierBreakdown.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <p className="text-xs font-medium text-zinc-400">Ticket Tier Velocity</p>
                  <div className="flex flex-wrap gap-2">
                    {tierBreakdown.map((tier) => (
                      <Badge
                        key={tier.id || tier.name}
                        variant="outline"
                        className="text-xs border-zinc-700 bg-zinc-950 text-zinc-200 py-1"
                      >
                        {tier.name}: {tier.sold}/{tier.capacity} ({tier.fillPct}%)
                      </Badge>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="bg-zinc-900/60 border-zinc-800">
            <CardHeader className="pb-3">
              <CardTitle className="text-base text-white flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-red-400" />
                Recent Security & Invalid Scan Events
              </CardTitle>
              <CardDescription className="text-xs text-zinc-400">
                Tracks duplicate scans, forged QR codes, cancelled tickets, and cross-event attempts.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {recentSecurityEvents.length === 0 ? (
                <p className="text-xs text-zinc-400 text-center py-4">
                  No suspicious QR or invalid scan attempts recorded.
                </p>
              ) : (
                <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                  {recentSecurityEvents.map((ev, index) => (
                    <div
                      key={`${ev.scannedAt}-${index}`}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-zinc-950/75 border border-zinc-800 px-3 py-2 text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <Badge
                          variant="outline"
                          className={`text-[10px] uppercase ${
                            ev.outcome === "duplicate"
                              ? "border-amber-500/40 text-amber-300 bg-amber-500/10"
                              : "border-red-500/40 text-red-300 bg-red-500/10"
                          }`}
                        >
                          {ev.outcome.replace("_", " ")}
                        </Badge>
                        <span className="text-zinc-200 font-medium">{ev.gateName}</span>
                        <span className="text-zinc-500 font-mono">{ev.qrHint}</span>
                      </div>
                      <span className="text-[11px] text-zinc-500">
                        {formatDistanceToNow(new Date(ev.scannedAt), { addSuffix: true })}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
