"use node";

import { v } from "convex/values";
import { action } from "../_generated/server";
import { internal } from "../_generated/api";
import crypto from "crypto";
import Razorpay from "razorpay";

const SERVER_EVENT_PASS_PRICING = {
  starter: {
    tier: "starter",
    name: "Starter",
    amountInr: 299,
    amountPaise: 29900,
    currency: "INR",
  },
  professional: {
    tier: "professional",
    name: "Professional",
    amountInr: 799,
    amountPaise: 79900,
    currency: "INR",
  },
  business: {
    tier: "business",
    name: "Business",
    amountInr: 1999,
    amountPaise: 199900,
    currency: "INR",
  },
};

function getRazorpayCredentials() {
  const keyId = process.env.RAZORPAY_KEY_ID || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) {
    throw new Error("Razorpay credentials are not configured on the server.");
  }
  return { keyId, keySecret };
}

// ---------------------------------------------------------------------------
// Action: Create Server-Priced Razorpay Order for Single-Event Pass
// ---------------------------------------------------------------------------
export const createEventPassOrder = action({
  args: {
    tier: v.union(
      v.literal("starter"),
      v.literal("professional"),
      v.literal("business")
    ),
    userEmail: v.optional(v.string()),
    userName: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity || !identity.tokenIdentifier) {
      throw new Error("Authentication required to purchase an event pass.");
    }

    let user = await ctx.runQuery(internal.payments.mutations.getUserByToken, {
      tokenIdentifier: identity.tokenIdentifier,
    });

    if (!user) {
      const newUserId = await ctx.runMutation(
        internal.users.provisionFromVerifiedIdentity,
        {
          tokenIdentifier: identity.tokenIdentifier,
          email: identity.email || args.userEmail || "",
          name: identity.name || args.userName || "Evenza User",
          profileImageUrl: identity.pictureUrl || undefined,
        }
      );
      user = await ctx.runQuery(internal.payments.mutations.getUserById, {
        userId: newUserId,
      });
    }

    if (!user) {
      throw new Error("Authentication required to purchase an event pass.");
    }

    const tierConfig = SERVER_EVENT_PASS_PRICING[args.tier];
    if (!tierConfig) {
      throw new Error("Unsupported event plan tier requested.");
    }

    const { keyId, keySecret } = getRazorpayCredentials();
    const razorpay = new Razorpay({ key_id: keyId, key_secret: keySecret });

    const receipt = `evtpass_${String(user._id).slice(-8)}_${Date.now()}`.slice(0, 40);
    const order = await razorpay.orders.create({
      amount: tierConfig.amountPaise,
      currency: tierConfig.currency,
      receipt,
      notes: {
        userId: String(user._id),
        clerkUserId: String(identity.subject || identity.tokenIdentifier),
        tier: tierConfig.tier,
        appName: "Evenza",
        paymentType: "per_event",
      },
    });

    if (!order || !order.id) {
      throw new Error("Failed to create payment order with Razorpay.");
    }

    const passId = await ctx.runMutation(
      internal.payments.mutations.saveNewEventPassOrder,
      {
        userId: user._id,
        tier: tierConfig.tier,
        amount: tierConfig.amountInr,
        currency: tierConfig.currency,
        razorpayOrderId: order.id,
      }
    );

    return {
      passId,
      orderId: order.id,
      keyId,
      tier: tierConfig.tier,
      planName: tierConfig.name,
      amount: tierConfig.amountPaise,
      amountInr: tierConfig.amountInr,
      currency: tierConfig.currency,
      userName: user.name || args.userName || "Evenza User",
      userEmail: user.email || args.userEmail || "",
    };
  },
});

// ---------------------------------------------------------------------------
// Action: Verify Razorpay Per-Event Order Payment (Signature + Server API Fetch)
// ---------------------------------------------------------------------------
export const verifyEventPassPayment = action({
  args: {
    razorpayOrderId: v.string(),
    razorpayPaymentId: v.string(),
    razorpaySignature: v.string(),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity || !identity.tokenIdentifier) {
      throw new Error("Authentication required to verify event pass payment.");
    }

    const user = await ctx.runQuery(internal.payments.mutations.getUserByToken, {
      tokenIdentifier: identity.tokenIdentifier,
    });
    if (!user) {
      throw new Error("Authentication required to verify event pass payment.");
    }

    const passRecord = await ctx.runQuery(
      internal.payments.mutations.getEventPassByOrderIdInternal,
      { razorpayOrderId: args.razorpayOrderId }
    );

    if (!passRecord || passRecord.userId.toString() !== user._id.toString()) {
      throw new Error("Unauthorized: Event pass order does not belong to the authenticated user.");
    }

    if (passRecord.status === "consumed" || passRecord.consumedByEventId) {
      throw new Error("This event pass has already been used for an event.");
    }
    if (passRecord.status === "refunded" || passRecord.status === "failed") {
      throw new Error(`Event pass order cannot be activated (status: ${passRecord.status}).`);
    }

    // Anti-replay check across payment IDs
    const existingPayment = await ctx.runQuery(
      internal.payments.mutations.getPaymentByProviderPaymentId,
      { providerPaymentId: args.razorpayPaymentId }
    );
    if (existingPayment) {
      if (existingPayment.userId.toString() !== user._id.toString()) {
        throw new Error("Unauthorized: Payment ID belongs to another account.");
      }
      if (
        existingPayment.providerOrderId &&
        existingPayment.providerOrderId !== args.razorpayOrderId
      ) {
        throw new Error("Payment ID is already bound to a different order.");
      }
      if (["refunded", "failed", "cancelled"].includes(existingPayment.status)) {
        throw new Error(`Payment cannot be used (status: ${existingPayment.status}).`);
      }
      if (existingPayment.status === "succeeded" && passRecord.status === "paid") {
        return {
          success: true,
          alreadyVerified: true,
          passId: passRecord._id,
          tier: passRecord.tier,
          message: "Event pass is already verified and ready to use.",
        };
      }
    }

    const { keyId, keySecret } = getRazorpayCredentials();

    // 1. Constant-time HMAC SHA256 signature verification
    const payload = `${args.razorpayOrderId}|${args.razorpayPaymentId}`;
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

    // 2. Fetch authoritative Order & Payment details directly from Razorpay API
    const tierConfig = SERVER_EVENT_PASS_PRICING[passRecord.tier];
    if (!tierConfig) {
      throw new Error("Invalid tier configured on order record.");
    }

    const razorpay = new Razorpay({ key_id: keyId, key_secret: keySecret });

    const orderData = await razorpay.orders.fetch(args.razorpayOrderId);
    if (!orderData || orderData.id !== args.razorpayOrderId) {
      throw new Error("Unable to verify order with Razorpay.");
    }
    if (Number(orderData.amount) !== tierConfig.amountPaise || orderData.currency !== "INR") {
      throw new Error("Order amount or currency does not match expected plan pricing.");
    }
    if (orderData.notes?.userId && String(orderData.notes.userId) !== String(user._id)) {
      throw new Error("Unauthorized: Order ownership mismatch.");
    }

    const paymentData = await razorpay.payments.fetch(args.razorpayPaymentId);
    if (!paymentData || !["captured", "authorized"].includes(paymentData.status)) {
      throw new Error(
        `Payment is not confirmed (status: ${paymentData?.status || "unknown"}).`
      );
    }
    if (paymentData.refund_status || Number(paymentData.amount_refunded || 0) > 0) {
      throw new Error("Refunded payments cannot activate an event pass.");
    }
    if (paymentData.currency !== "INR") {
      throw new Error(`Invalid payment currency (${paymentData.currency || "unknown"}).`);
    }
    if (Number(paymentData.amount) !== tierConfig.amountPaise) {
      throw new Error(
        `Payment amount does not match ${tierConfig.name} pass price (₹${tierConfig.amountInr}).`
      );
    }
    if (paymentData.order_id && paymentData.order_id !== args.razorpayOrderId) {
      throw new Error("Payment does not belong to the expected Razorpay order.");
    }

    const paidAt = paymentData.created_at ? paymentData.created_at * 1000 : Date.now();

    await ctx.runMutation(internal.payments.mutations.markEventPassPaid, {
      passId: passRecord._id,
      razorpayPaymentId: args.razorpayPaymentId,
      paidAt,
    });

    await ctx.runMutation(internal.payments.mutations.recordVerifiedPayment, {
      userId: user._id,
      amount: tierConfig.amountInr,
      currency: "INR",
      status: "succeeded",
      providerPaymentId: args.razorpayPaymentId,
      providerOrderId: args.razorpayOrderId,
      paymentProvider: "razorpay",
      paymentType: "per_event",
      paymentMethod: paymentData.method || "upi",
      plan: tierConfig.tier,
      billingCycle: "per_event",
      invoiceNumber: paymentData.invoice_id || undefined,
      receiptUrl: paymentData.receipt || undefined,
      paidAt,
    });

    return {
      success: true,
      passId: passRecord._id,
      tier: passRecord.tier,
      planName: tierConfig.name,
      message: `${tierConfig.name} event pass unlocked cleanly!`,
    };
  },
});
