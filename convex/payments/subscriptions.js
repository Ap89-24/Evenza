"use node";

import { v } from "convex/values";
import { action } from "../_generated/server";
import { internal } from "../_generated/api";
import Razorpay from "razorpay";

// Initialize Razorpay client securely with environment variables
const getRazorpayInstance = () => {
  const keyId = process.env.RAZORPAY_KEY_ID || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;

  if (!keyId || !keySecret) {
    throw new Error(
      "Razorpay credentials missing. Please set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in your environment."
    );
  }

  return new Razorpay({
    key_id: keyId,
    key_secret: keySecret,
  });
};

// -------------------------------------------------------------
// Action: Get Public Key ID for Frontend Checkout initialization
// -------------------------------------------------------------
export const getPublicRazorpayKey = action({
  args: {},
  handler: async () => {
    return (
      process.env.RAZORPAY_KEY_ID ||
      process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID ||
      ""
    );
  },
});

// -------------------------------------------------------------
// Action: Create Evenza Pro Monthly Subscription (Production Razorpay)
// -------------------------------------------------------------
export const createProSubscription = action({
  args: {
    userEmail: v.optional(v.string()),
    userName: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    // 1. Authenticate user strictly from verified Clerk JWT identity
    const identity = await ctx.auth.getUserIdentity();
    if (!identity || !identity.tokenIdentifier) {
      throw new Error("Authentication required. Please sign in to upgrade to Evenza Pro.");
    }

    let user = await ctx.runQuery(internal.payments.mutations.getUserByToken, {
      tokenIdentifier: identity.tokenIdentifier,
    });

    // Auto-provision user record using verified identity claims if not yet synced to Convex
    if (!user) {
      const newUserId = await ctx.runMutation(internal.users.provisionFromVerifiedIdentity, {
        tokenIdentifier: identity.tokenIdentifier,
        email: identity.email || args.userEmail || "",
        name: identity.name || args.userName || "Evenza User",
        profileImageUrl: identity.pictureUrl || undefined,
      });
      user = await ctx.runQuery(internal.payments.mutations.getUserById, { userId: newUserId });
    }

    if (!user) {
      throw new Error("Authentication required. Please sign in to upgrade to Evenza Pro.");
    }

    const clerkUserId = identity.subject || identity.tokenIdentifier;

    // 2. Prevent duplicate active subscriptions
    if (user.plan === "pro" && user.subscriptionStatus === "active") {
      throw new Error("You already have an active Evenza Pro subscription.");
    }

    // 3. Verify Razorpay credentials & Plan ID
    const keyId = process.env.RAZORPAY_KEY_ID || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    const planId = process.env.RAZORPAY_MONTHLY_PLAN_ID;

    if (!keyId || !keySecret) {
      throw new Error("Razorpay credentials are not configured on the server.");
    }

    if (!planId) {
      throw new Error("Razorpay Monthly Plan ID is not configured. Please set RAZORPAY_MONTHLY_PLAN_ID.");
    }

    // 4. Create real Razorpay Subscription (Strictly MONTHLY, 60 billing cycles max)
    const razorpay = new Razorpay({
      key_id: keyId,
      key_secret: keySecret,
    });

    const subscription = await razorpay.subscriptions.create({
      plan_id: planId,
      total_count: 60, // 5 years of monthly billing cycles
      quantity: 1,
      customer_notify: 1,
      notes: {
        userId: user._id,
        clerkUserId: clerkUserId || identity?.subject,
        appName: "Evenza",
        planType: "pro_monthly",
      },
    });

    if (!subscription || !subscription.id) {
      throw new Error("Failed to create subscription with Razorpay.");
    }

    // 5. Store pending subscription in Convex database
    await ctx.runMutation(internal.payments.mutations.saveNewSubscription, {
      userId: user._id,
      clerkUserId: clerkUserId || identity?.subject || "",
      razorpaySubscriptionId: subscription.id,
      razorpayPlanId: planId,
      status: "created",
      cancelAtCycleEnd: false,
    });

    return {
      subscriptionId: subscription.id,
      keyId: keyId,
      planId: planId,
      amount: 199900, // ₹1999 in paise
      currency: "INR",
      userName: user.name || args.userName || "Evenza User",
      userEmail: user.email || args.userEmail || "",
    };
  },
});

// -------------------------------------------------------------
// Action: Cancel Evenza Pro Monthly Subscription (Immediate Cancellation)
// -------------------------------------------------------------
export const cancelProSubscription = action({
  args: {
    razorpaySubscriptionId: v.optional(v.string()),
    cancelImmediately: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity || !identity.tokenIdentifier) {
      throw new Error("Authentication required.");
    }

    const user = await ctx.runQuery(internal.payments.mutations.getUserByToken, {
      tokenIdentifier: identity.tokenIdentifier,
    });

    if (!user) {
      throw new Error("Authentication required.");
    }

    // Find the subscription to cancel
    let subscription = null;
    if (args.razorpaySubscriptionId) {
      subscription = await ctx.runQuery(
        internal.payments.mutations.getSubscriptionByRazorpayId,
        { razorpaySubscriptionId: args.razorpaySubscriptionId }
      );
      if (!subscription) {
        throw new Error("Subscription not found.");
      }
    } else {
      subscription = await ctx.runQuery(
        internal.payments.mutations.getActiveSubscriptionByUserIdInternal,
        { userId: user._id }
      );
    }

    if (subscription && subscription.userId.toString() !== user._id.toString()) {
      throw new Error("Unauthorized: You do not own this subscription.");
    }

    // Cancel in Razorpay immediately (cancel_at_cycle_end = false)
    if (subscription && subscription.razorpaySubscriptionId) {
      const subId = subscription.razorpaySubscriptionId;
      if (!subId.startsWith("sub_dev_test_")) {
        const razorpay = getRazorpayInstance();
        try {
          // Passing false as 2nd parameter cancels immediately in Razorpay
          await razorpay.subscriptions.cancel(subId, false);
        } catch (err) {
          // Verify whether subscription is still active on Razorpay before continuing
          let remoteSub = null;
          try {
            remoteSub = await razorpay.subscriptions.fetch(subId);
          } catch {
            remoteSub = null;
          }
          const alreadyInactiveRemotely =
            remoteSub &&
            ["cancelled", "completed", "expired", "created", "halted"].includes(remoteSub.status);
          if (!alreadyInactiveRemotely) {
            throw new Error(
              `Unable to cancel subscription with Razorpay right now: ${err.message}`
            );
          }
          console.warn("Razorpay API cancel note (already inactive):", err.message);
        }
      }

      // Update Convex subscription status to 'cancelled' immediately
      await ctx.runMutation(internal.payments.mutations.updateSubscriptionStatus, {
        razorpaySubscriptionId: subId,
        status: "cancelled",
        cancelAtCycleEnd: false,
        endedAt: Date.now(),
      });
    }

    // Downgrade user's plan to Free immediately
    await ctx.runMutation(internal.users.downgradeToFreePlan, {
      userId: user._id,
    });

    return {
      success: true,
      message: "Your Evenza Pro subscription has been cancelled immediately.",
      cancelAtCycleEnd: false,
      status: "cancelled",
    };
  },
});

// -------------------------------------------------------------
// Action: Sync Subscription status directly from Razorpay API
// -------------------------------------------------------------
export const syncSubscriptionStatus = action({
  args: {
    razorpaySubscriptionId: v.string(),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity || !identity.tokenIdentifier) {
      throw new Error("Authentication required.");
    }

    const user = await ctx.runQuery(internal.payments.mutations.getUserByToken, {
      tokenIdentifier: identity.tokenIdentifier,
    });

    if (!user) {
      throw new Error("Authentication required.");
    }

    const subscription = await ctx.runQuery(
      internal.payments.mutations.getSubscriptionByRazorpayId,
      { razorpaySubscriptionId: args.razorpaySubscriptionId }
    );

    if (!subscription || subscription.userId.toString() !== user._id.toString()) {
      throw new Error("Unauthorized: Subscription does not belong to the authenticated user.");
    }

    const razorpay = getRazorpayInstance();
    const subData = await razorpay.subscriptions.fetch(args.razorpaySubscriptionId);

    if (!subData) {
      throw new Error("Subscription not found on Razorpay.");
    }

    if (subData.plan_id && subscription.razorpayPlanId && subData.plan_id !== subscription.razorpayPlanId) {
      throw new Error("Subscription plan mismatch detected.");
    }
    if (subData.notes?.userId && String(subData.notes.userId) !== String(user._id)) {
      throw new Error("Unauthorized: Subscription ownership mismatch.");
    }

    const statusMap = {
      created: "created",
      authenticated: "authenticated",
      active: "active",
      pending: "pending",
      halted: "halted",
      cancelled: "cancelled",
      completed: "completed",
      expired: "expired",
    };

    const mappedStatus = statusMap[subData.status] || "pending";

    await ctx.runMutation(internal.payments.mutations.updateSubscriptionStatus, {
      razorpaySubscriptionId: args.razorpaySubscriptionId,
      status: mappedStatus,
      currentPeriodStart: subData.current_start ? subData.current_start * 1000 : undefined,
      currentPeriodEnd: subData.current_end ? subData.current_end * 1000 : undefined,
      cancelAtCycleEnd: subData.ended_at ? true : false,
      endedAt: subData.ended_at ? subData.ended_at * 1000 : undefined,
    });

    return {
      status: mappedStatus,
      subData: {
        id: subData.id,
        status: subData.status,
        current_start: subData.current_start,
        current_end: subData.current_end,
        ended_at: subData.ended_at,
      },
    };
  },
});
