"use client";

import React, { useState } from "react";
import { useConvexMutation, useConvexQuery } from "@/hooks/use-convex-query";
import { useAction } from "convex/react";
import { useUser } from "@clerk/nextjs";
import { api } from "@/convex/_generated/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Check, Crown, Globe, Loader2, Plus, Receipt, RefreshCw, Sparkles, Trash2, Users, Zap } from "lucide-react";
import { format } from "date-fns";
import { toast } from "sonner";
import UpgradeModal from "@/components/UpgradeModal";
import ProFeatureLock from "@/components/ProFeatureLock";
import { EVENT_PLAN_TIERS, FREE_EVENT_LIMIT } from "@/lib/entitlements";

export default function BillingPage() {
  const { user } = useUser();
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [upgradeTrigger, setUpgradeTrigger] = useState("header");
  const [newMemberEmail, setNewMemberEmail] = useState("");
  const [newMemberName, setNewMemberName] = useState("");
  const [addingMember, setAddingMember] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [customDomainInput, setCustomDomainInput] = useState("");

  const { data: currentUser, isLoading } = useConvexQuery(
    api.users.getCurrentUser
  );
  const { data: activeSubscription } = useConvexQuery(
    api.payments.mutations.getUserActiveSubscription
  );
  const { data: billingHistory } = useConvexQuery(
    api.payments.mutations.getUserBillingHistory
  );
  const { data: availablePasses = [] } = useConvexQuery(
    api.payments.mutations.getAvailableEventPasses
  );
  const { data: myEvents = [] } = useConvexQuery(api.events.getEventsByOrg);
  const { mutate: addTeamMember } = useConvexMutation(api.users.addTeamMember);
  const { mutate: removeTeamMember } = useConvexMutation(api.users.removeTeamMember);
  const cancelSubscriptionAction = useAction(api.payments.subscriptions.cancelProSubscription);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-10 h-10 animate-spin text-purple-500" />
      </div>
    );
  }

  const isPro = currentUser?.plan === "pro";
  const teamMembers = currentUser?.teamMembers || [];
  const hasBusinessAccess =
    isPro ||
    (currentUser?.freeEventsCreated || 0) < FREE_EVENT_LIMIT ||
    availablePasses.some((p) => p.tier === "business") ||
    myEvents.some(
      (e) =>
        !e.isTeamEvent &&
        (!e.eventTier || e.eventTier === "free_launch" || e.eventTier === "business")
    );
  const teamLimit = hasBusinessAccess ? 5 : 1;

  const handleAddMember = async (e) => {
    e.preventDefault();
    if (!newMemberEmail) {
      toast.error("Please enter an email address");
      return;
    }
    try {
      setAddingMember(true);
      await addTeamMember({
        email: newMemberEmail,
        name: newMemberName || undefined,
      });
      toast.success("Team member added successfully!");
      setNewMemberEmail("");
      setNewMemberName("");
    } catch (error) {
      toast.error(error.message || "Failed to add team member");
    } finally {
      setAddingMember(false);
    }
  };

  const handleRemoveMember = async (email) => {
    try {
      await removeTeamMember({ email });
      toast.success("Team member removed");
    } catch (error) {
      toast.error(error.message || "Failed to remove team member");
    }
  };

  const handleCancelSubscription = async () => {
    if (
      !window.confirm(
        "Are you sure you want to cancel your Evenza Pro subscription? Your subscription will be cancelled immediately and your account will return to the Free plan."
      )
    ) {
      return;
    }
    try {
      setCancelling(true);
      const result = await cancelSubscriptionAction({
        razorpaySubscriptionId: activeSubscription?.razorpaySubscriptionId,
        cancelImmediately: true,
      });
      toast.success(result.message || "Your subscription has been cancelled immediately.");
    } catch (error) {
      toast.error(error.message || "Failed to cancel subscription");
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="min-h-screen pb-20 px-4">
      <div className="max-w-6xl mx-auto space-y-10">
        <div>
          <h1 className="text-4xl md:text-5xl font-bold mb-2">Billing &amp; Event Plans</h1>
          <p className="text-muted-foreground">
            Start with {FREE_EVENT_LIMIT} Free Launch events, then pay per event as you scale.
          </p>
        </div>

        {/* Current Plan Overview Card */}
        <Card className="border-purple-500/30 bg-gradient-to-r from-zinc-900 via-zinc-950 to-purple-950/20">
          <CardContent className="p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-3">
                <Badge
                  className={
                    isPro
                      ? "bg-gradient-to-r from-purple-500 to-pink-500 text-white text-sm px-3 py-1 gap-1"
                      : "bg-zinc-800 text-gray-300 text-sm px-3 py-1"
                  }
                >
                  {isPro && <Crown className="w-4 h-4" />}
                  {isPro ? "LEGACY PRO PLAN" : "FREE LAUNCH + PER-EVENT PASSES"}
                </Badge>
                <span className="text-xs text-muted-foreground">
                  Status:{" "}
                  <strong
                    className={
                      isPro && currentUser?.subscriptionStatus === "active"
                        ? "text-emerald-400"
                        : "text-zinc-300"
                    }
                  >
                    {isPro && currentUser?.subscriptionStatus === "active"
                      ? "Active"
                      : `${availablePasses.length} Unused Paid Pass${availablePasses.length === 1 ? "" : "es"}`}
                  </strong>
                </span>
              </div>
              <h2 className="text-3xl font-extrabold text-white">
                {isPro ? "₹1,999 / month" : "₹0 Base • From ₹299 / event"}
              </h2>
              <p className="text-sm text-gray-400">
                {isPro
                  ? "Unlimited events, 1,000 attendees/event, AI Event Copilot & Business tools enabled."
                  : `Every Evenza feature unlocked for your first ${FREE_EVENT_LIMIT} Free Launch events (${Math.min(currentUser?.freeEventsCreated || 0, FREE_EVENT_LIMIT)}/${FREE_EVENT_LIMIT} used). Buy Starter (₹299), Professional (₹799), or Business (₹1,999) per event afterward.`}
              </p>

              {!isPro && availablePasses.length > 0 && (
                <div className="pt-1 flex flex-wrap gap-2">
                  {availablePasses.map((pass) => {
                    const tierMeta = EVENT_PLAN_TIERS[pass.tier];
                    return (
                      <Badge
                        key={pass._id}
                        variant="outline"
                        className="border-emerald-500/40 bg-emerald-950/30 text-emerald-300 text-xs"
                      >
                        ✓ Ready: {tierMeta?.name || pass.tier} Pass
                      </Badge>
                    );
                  })}
                </div>
              )}

              {isPro && activeSubscription && (
                <div className="pt-2 text-xs text-zinc-400 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono">
                  <span>Subscription ID: <span className="text-zinc-300">{activeSubscription.razorpaySubscriptionId}</span></span>
                  {activeSubscription.currentPeriodEnd && (
                    <span>Renews: <span className="text-zinc-300">{format(activeSubscription.currentPeriodEnd, "PP")}</span></span>
                  )}
                </div>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-3 w-full md:w-auto">
              {!isPro ? (
                <Button
                  onClick={() => {
                    setUpgradeTrigger("header");
                    setShowUpgradeModal(true);
                  }}
                  className="bg-gradient-to-r from-purple-600 via-pink-600 to-orange-500 hover:from-purple-500 hover:to-orange-400 text-white font-bold py-6 px-8 rounded-xl shadow-lg shadow-purple-500/25 cursor-pointer"
                >
                  <Sparkles className="w-5 h-5 mr-2" /> Buy Event Pass — from ₹299
                </Button>
              ) : (
                <Button
                  variant="outline"
                  onClick={handleCancelSubscription}
                  disabled={cancelling}
                  className="border-red-900/40 text-red-400 hover:bg-red-950/30 hover:text-red-300 cursor-pointer"
                >
                  {cancelling ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" /> Cancelling...
                    </>
                  ) : (
                    "Cancel Subscription"
                  )}
                </Button>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Feature Comparison Table */}
        <Card className="border-zinc-800">
          <CardHeader>
            <CardTitle>Evenza Pricing &amp; Plan Entitlements</CardTitle>
            <CardDescription>
              Transparent 4-tier pricing: Free Launch, Starter, Professional, and Business.
            </CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-left text-sm min-w-[640px]">
              <thead>
                <tr className="border-b border-zinc-800 text-gray-400">
                  <th className="pb-3 font-semibold">Feature</th>
                  <th className="pb-3 font-semibold">Free Launch (₹0)</th>
                  <th className="pb-3 font-semibold text-blue-300">Starter (₹299/event)</th>
                  <th className="pb-3 font-semibold text-purple-400">Professional (₹799/event)</th>
                  <th className="pb-3 font-semibold text-amber-300">Business (₹1,999/event)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/50">
                <tr>
                  <td className="py-3 font-medium">Event Allocation</td>
                  <td className="py-3 text-gray-300">First 2 events</td>
                  <td className="py-3 text-gray-200">Per-event pass</td>
                  <td className="py-3 text-gray-200">Per-event pass</td>
                  <td className="py-3 text-emerald-400 font-semibold">Priority / Per-event</td>
                </tr>
                <tr>
                  <td className="py-3 font-medium">Attendees Limit</td>
                  <td className="py-3 text-gray-300">50 / event</td>
                  <td className="py-3 text-blue-300 font-medium">250 / event</td>
                  <td className="py-3 text-purple-300 font-medium">500 / event</td>
                  <td className="py-3 text-emerald-400 font-bold">1,000 / event</td>
                </tr>
                <tr>
                  <td className="py-3 font-medium">AI Event Creator</td>
                  <td className="py-3 text-emerald-400">✓ Core Included</td>
                  <td className="py-3 text-emerald-400">✓ Core Included</td>
                  <td className="py-3 text-emerald-400">✓ Included</td>
                  <td className="py-3 text-emerald-400">✓ Included</td>
                </tr>
                <tr>
                  <td className="py-3 font-medium">Event Analytics</td>
                  <td className="py-3 text-emerald-400 font-semibold">✓ All 6 Insights + Health Score</td>
                  <td className="py-3 text-gray-300">3 Basic + CSV Export</td>
                  <td className="py-3 text-purple-300 font-bold">✓ All 6 Insights + Health Score</td>
                  <td className="py-3 text-amber-300 font-bold">✓ Advanced Reporting</td>
                </tr>
                <tr>
                  <td className="py-3 font-medium">AI Event Copilot &amp; Alerts</td>
                  <td className="py-3 text-emerald-400 font-semibold">✓ Full Access</td>
                  <td className="py-3 text-gray-500">✕ Locked</td>
                  <td className="py-3 text-purple-300 font-bold">✓ Copilot + Intelligence</td>
                  <td className="py-3 text-amber-300 font-bold">✓ Advanced AI Copilot</td>
                </tr>
                <tr>
                  <td className="py-3 font-medium">Marketing AI Templates</td>
                  <td className="py-3 text-emerald-400 font-semibold">✓ Full Toolkit (10)</td>
                  <td className="py-3 text-gray-300">3 Templates</td>
                  <td className="py-3 text-purple-300 font-bold">✓ Full Toolkit (10)</td>
                  <td className="py-3 text-amber-300 font-bold">✓ Full Toolkit (10)</td>
                </tr>
                <tr>
                  <td className="py-3 font-medium">Custom Branding &amp; Certificates</td>
                  <td className="py-3 text-emerald-400 font-semibold">✓ Full Branding + Certificates</td>
                  <td className="py-3 text-blue-300">Multi-Ticket Tiers</td>
                  <td className="py-3 text-emerald-400">✓ Custom Colors + Certificates</td>
                  <td className="py-3 text-emerald-400">✓ Custom Domain + White-Label</td>
                </tr>
                <tr>
                  <td className="py-3 font-medium">Organizers / Team</td>
                  <td className="py-3 text-emerald-400 font-semibold">✓ Up to 5 Organizers</td>
                  <td className="py-3 text-gray-400">1 Organizer</td>
                  <td className="py-3 text-gray-400">1 Organizer</td>
                  <td className="py-3 text-emerald-400 font-bold">Up to 5 Organizers</td>
                </tr>
              </tbody>
            </table>
          </CardContent>
        </Card>

        {/* Team Members Section */}
        <Card className="border-zinc-800">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Users className="w-5 h-5 text-purple-400" /> Team Members
                </CardTitle>
                <CardDescription>
                  {hasBusinessAccess
                    ? "Add up to 5 organizer team members to co-manage your events."
                    : "Starter & Professional include 1 team member. Business (₹1,999/event) & Free Launch (first 2 events) unlock up to 5."}
                </CardDescription>
              </div>
              <Badge variant="outline" className="border-zinc-700">
                {teamMembers.length} / {teamLimit} Members
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-6">
            {teamMembers.length < teamLimit && (
              <form onSubmit={handleAddMember} className="flex flex-col sm:flex-row gap-3">
                <Input
                  placeholder="Team member email"
                  type="email"
                  value={newMemberEmail}
                  onChange={(e) => setNewMemberEmail(e.target.value)}
                  className="flex-1"
                />
                <Input
                  placeholder="Name (optional)"
                  value={newMemberName}
                  onChange={(e) => setNewMemberName(e.target.value)}
                  className="sm:w-48"
                />
                <Button type="submit" disabled={addingMember} className="gap-2">
                  {addingMember ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                  Add Member
                </Button>
              </form>
            )}

            {teamMembers.length === 0 ? (
              <div className="text-center py-6 text-muted-foreground text-sm border border-dashed border-zinc-800 rounded-xl">
                No team members added yet.
              </div>
            ) : (
              <div className="space-y-3">
                {teamMembers.map((member) => (
                  <div
                    key={member.email}
                    className="flex items-center justify-between p-3 rounded-lg bg-zinc-900 border border-zinc-800"
                  >
                    <div>
                      <p className="font-semibold text-sm">{member.name || "Team Member"}</p>
                      <p className="text-xs text-muted-foreground">{member.email}</p>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleRemoveMember(member.email)}
                      className="text-red-400 hover:text-red-300 hover:bg-red-950/30"
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Payment History Section */}
        <Card className="border-zinc-800">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Receipt className="w-5 h-5 text-purple-400" /> Payment History
            </CardTitle>
            <CardDescription>
              Records of your billing plan payments and invoices.
            </CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            {!billingHistory || billingHistory.length === 0 ? (
              <div className="text-center py-6 text-muted-foreground text-sm border border-dashed border-zinc-800 rounded-xl">
                No billing payments recorded yet.
              </div>
            ) : (
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-zinc-800 text-gray-400">
                    <th className="pb-3 font-semibold">Payment / Ref ID</th>
                    <th className="pb-3 font-semibold">Plan</th>
                    <th className="pb-3 font-semibold">Method</th>
                    <th className="pb-3 font-semibold">Date</th>
                    <th className="pb-3 font-semibold">Amount</th>
                    <th className="pb-3 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/50">
                  {billingHistory.map((payment) => (
                    <tr key={payment._id}>
                      <td className="py-3 font-mono text-xs text-gray-300">
                        {payment.providerPaymentId || payment.invoiceNumber || payment._id}
                      </td>
                      <td className="py-3 capitalize font-medium">
                        {payment.plan} ({payment.billingCycle})
                      </td>
                      <td className="py-3 uppercase text-xs text-gray-400">
                        {payment.paymentMethod || payment.paymentProvider || "—"}
                      </td>
                      <td className="py-3 text-gray-400">
                        {format(payment.paidAt || payment.createdAt, "PPP")}
                      </td>
                      <td className="py-3 font-semibold">
                        {payment.currency === "INR" ? "₹" : `${payment.currency} `}
                        {payment.amount}
                      </td>
                      <td className="py-3">
                        <Badge
                          variant="outline"
                          className={
                            payment.status === "succeeded"
                              ? "border-emerald-500/40 text-emerald-400 bg-emerald-950/30 capitalize"
                              : payment.status === "pending"
                                ? "border-amber-500/40 text-amber-400 bg-amber-950/30 capitalize"
                                : payment.status === "refunded"
                                  ? "border-zinc-600 text-zinc-300 bg-zinc-900 capitalize"
                                  : "border-red-500/40 text-red-400 bg-red-950/30 capitalize"
                          }
                        >
                          {payment.status}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>

      </div>

      <UpgradeModal
        isOpen={showUpgradeModal}
        onClose={() => setShowUpgradeModal(false)}
        trigger={upgradeTrigger}
      />
    </div>
  );
}
