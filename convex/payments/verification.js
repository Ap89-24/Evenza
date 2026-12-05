"use node";

import { v } from "convex/values";
import { action } from "../_generated/server";
import { internal } from "../_generated/api";
import crypto from "crypto";
import Razorpay from "razorpay";

// -------------------------------------------------------------
// Action: Secure Server-Side Subscription Payment Verification
// -------------------------------------------------------------
export const verifySubscriptionPayment = action({
  args: {
    razorpayPaymentId: v.string(),
    razorpaySubscriptionId: v.string(),
    razorpaySignature: v.string(),
  },
  handler: async (ctx, args) => {
    // 1. Authenticate user strictly from verified Clerk JWT identity
    const identity = await ctx.auth.getUserIdentity();
    if (!identity || !identity.tokenIdentifier) {
      throw new Error("Authentication required to verify payment.");
    }

    const user = await ctx.runQuery(internal.payments.mutations.getUserByToken, {
      tokenIdentifier: identity.tokenIdentifier,
    });

    if (!user) {
      throw new Error("Authentication required to verify payment.");
    }

    // 2. Verify subscription exists in database and belongs to user
    const subscription = await ctx.runQuery(
      internal.payments.mutations.getSubscriptionByRazorpayId,
      { razorpaySubscriptionId: args.razorpaySubscriptionId }
    );

    if (!subscription || subscription.userId.toString() !== user._id.toString()) {
      throw new Error("Unauthorized: Subscription does not belong to the authenticated user.");
    }

    if (["cancelled", "completed", "expired", "halted"].includes(subscription.status)) {
      throw new Error("This subscription is no longer active and cannot be verified.");
    }

    // Check for payment replay / cross-user reuse / prior refund
    const existingPayment = await ctx.runQuery(
      internal.payments.mutations.getPaymentByProviderPaymentId,
      { providerPaymentId: args.razorpayPaymentId }
    );

    if (existingPayment) {
      if (existingPayment.userId.toString() !== user._id.toString()) {
        throw new Error("Unauthorized: Payment ID belongs to another account.");
      }
      if (
        existingPayment.providerSubscriptionId &&
        existingPayment.providerSubscriptionId !== args.razorpaySubscriptionId
      ) {
        throw new Error("Payment ID is already bound to a different subscription.");
      }
      if (["refunded", "failed", "cancelled"].includes(existingPayment.status)) {
        throw new Error(`Payment cannot be used (status: ${existingPayment.status}).`);
      }
      if (existingPayment.status === "succeeded") {
        if (subscription.status === "active") {
          return {
            success: true,
            alreadyVerified: true,
            plan: "pro",
            subscriptionId: args.razorpaySubscriptionId,
            message: "Evenza Pro monthly subscription is already verified and active.",
          };
        }
        throw new Error("This payment has already been processed.");
      }
    }

    // 3. HMAC SHA256 Signature Verification
    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    if (!keySecret) {
      throw new Error("Razorpay Key Secret is not configured on the server.");
    }

    const payload = `${args.razorpayPaymentId}|${args.razorpaySubscriptionId}`;
    const expectedSignature = crypto
      .createHmac("sha256", keySecret)
      .update(payload)
      .digest("hex");

    const expectedBuf = Buffer.from(expectedSignature, "utf-8");
    const receivedBuf = Buffer.from(args.razorpaySignature, "utf-8");
    const isSignatureValid =
      expectedBuf.length === receivedBuf.length &&
      crypto.timingSafeEqual(expectedBuf, receivedBuf);

    if (!isSignatureValid) {
      throw new Error("Invalid Razorpay payment signature. Transaction rejected.");
    }

    // 4. Fetch subscription & payment directly from Razorpay API and verify all invariants
    const EXPECTED_PRO_AMOUNT_PAISE = 199900; // ₹1,999 in paise
    const EXPECTED_CURRENCY = "INR";

    const keyId = process.env.RAZORPAY_KEY_ID || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;
    if (!keyId) {
      throw new Error("Razorpay Key ID is not configured on the server.");
    }
    const razorpay = new Razorpay({ key_id: keyId, key_secret: keySecret });

    const subData = await razorpay.subscriptions.fetch(args.razorpaySubscriptionId);
    if (!subData || subData.id !== args.razorpaySubscriptionId) {
      throw new Error("Unable to verify subscription with Razorpay.");
    }
    if (["cancelled", "completed", "expired", "halted"].includes(subData.status)) {
      throw new Error(`Subscription is not active on Razorpay (status: ${subData.status}).`);
    }
    if (subData.plan_id && subscription.razorpayPlanId && subData.plan_id !== subscription.razorpayPlanId) {
      throw new Error("Subscription plan mismatch detected.");
    }
    if (subData.notes?.userId && String(subData.notes.userId) !== String(user._id)) {
      throw new Error("Unauthorized: Subscription ownership mismatch.");
    }

    const paymentData = await razorpay.payments.fetch(args.razorpayPaymentId);
    if (!paymentData || !["captured", "authorized"].includes(paymentData.status)) {
      throw new Error(
        `Payment is not confirmed (status: ${paymentData?.status || "unknown"}).`
      );
    }
    if (paymentData.refund_status || Number(paymentData.amount_refunded || 0) > 0) {
      throw new Error("Refunded payments cannot be used to activate a subscription.");
    }
    if (paymentData.currency !== EXPECTED_CURRENCY) {
      throw new Error(`Invalid payment currency (${paymentData.currency || "unknown"}).`);
    }
    if (Number(paymentData.amount) !== EXPECTED_PRO_AMOUNT_PAISE) {
      throw new Error("Payment amount does not match Evenza Pro subscription price.");
    }
    if (
      paymentData.subscription_id &&
      paymentData.subscription_id !== args.razorpaySubscriptionId
    ) {
      throw new Error("Payment does not belong to the expected subscription.");
    }
    if (paymentData.invoice_id) {
      try {
        const invoiceData = await razorpay.invoices.fetch(paymentData.invoice_id);
        if (
          invoiceData?.subscription_id &&
          invoiceData.subscription_id !== args.razorpaySubscriptionId
        ) {
          throw new Error("Payment invoice does not belong to the expected subscription.");
        }
      } catch (invErr) {
        if (invErr?.message?.includes("does not belong")) {
          throw invErr;
        }
        console.warn("Could not verify Razorpay invoice binding:", invErr.message);
      }
    }

    const currentPeriodStart = subData.current_start
      ? subData.current_start * 1000
      : Date.now();
    const currentPeriodEnd = subData.current_end
      ? subData.current_end * 1000
      : Date.now() + 30 * 24 * 60 * 60 * 1000;
    const paymentAmount = Number(paymentData.amount) / 100;
    const paymentCurrency = paymentData.currency;
    const paymentMethod = paymentData.method || "upi";
    const providerOrderId = paymentData.order_id || undefined;
    const invoiceNumber = paymentData.invoice_id || subData.invoice_id || undefined;
    const receiptUrl = paymentData.receipt || undefined;
    const paidAt = paymentData.created_at ? paymentData.created_at * 1000 : Date.now();

    // 5. Update subscription to active and upgrade user to Pro in Convex database
    await ctx.runMutation(internal.payments.mutations.updateSubscriptionStatus, {
      razorpaySubscriptionId: args.razorpaySubscriptionId,
      status: "active",
      currentPeriodStart,
      currentPeriodEnd,
      cancelAtCycleEnd: false,
    });

    // 6. Record payment in payments table
    await ctx.runMutation(internal.payments.mutations.recordVerifiedPayment, {
      userId: user._id,
      amount: paymentAmount,
      currency: paymentCurrency,
      status: "succeeded",
      providerPaymentId: args.razorpayPaymentId,
      providerSubscriptionId: args.razorpaySubscriptionId,
      providerOrderId,
      paymentProvider: "razorpay",
      paymentType: "subscription_monthly",
      paymentMethod,
      plan: "pro",
      billingCycle: "monthly",
      invoiceNumber,
      receiptUrl,
      billingPeriodStart: currentPeriodStart,
      billingPeriodEnd: currentPeriodEnd,
      paidAt,
    });

    return {
      success: true,
      plan: "pro",
      subscriptionId: args.razorpaySubscriptionId,
      message: "Evenza Pro monthly subscription activated successfully! All Pro benefits are unlocked.",
    };
  },
});
