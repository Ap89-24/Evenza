"use node";

import { v } from "convex/values";
import { internalAction } from "../_generated/server";
import { internal } from "../_generated/api";
import crypto from "crypto";

// -------------------------------------------------------------
// Action: Process Incoming Razorpay Webhook Event Idempotently
// -------------------------------------------------------------
export const processWebhookEvent = internalAction({
  args: {
    rawBody: v.string(),
    signature: v.string(),
  },
  handler: async (ctx, args) => {
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
    if (!webhookSecret) {
      throw new Error("RAZORPAY_WEBHOOK_SECRET is not configured on the Convex server.");
    }

    // 1. Verify HMAC SHA256 Webhook Signature
    const expectedSignature = crypto
      .createHmac("sha256", webhookSecret)
      .update(args.rawBody)
      .digest("hex");

    const expectedBuf = Buffer.from(expectedSignature, "utf-8");
    const receivedBuf = Buffer.from(args.signature, "utf-8");
    const isValid =
      expectedBuf.length === receivedBuf.length &&
      crypto.timingSafeEqual(expectedBuf, receivedBuf);

    if (!isValid) {
      throw new Error("Invalid Razorpay webhook signature. Request rejected.");
    }

    // 2. Parse Event JSON
    let event;
    try {
      event = JSON.parse(args.rawBody);
    } catch {
      throw new Error("Invalid JSON webhook payload.");
    }

    const eventId = event.id;
    const eventType = event.event;

    if (!eventId || !eventType) {
      throw new Error("Missing event ID or event type in webhook payload.");
    }

    // 3. Atomic Idempotency Lock: Prevent duplicate/concurrent webhook processing
    const lock = await ctx.runMutation(
      internal.payments.mutations.acquireWebhookLock,
      {
        eventId,
        eventType,
        summary: `Received ${eventType} at ${new Date().toISOString()}`,
      }
    );

    if (!lock?.acquired) {
      return { status: "duplicate_skipped", eventId };
    }

    const recordId = lock.recordId;

    try {
      // 4. Extract Razorpay Entities
      const subEntity = event?.payload?.subscription?.entity;
      const paymentEntity = event?.payload?.payment?.entity;
      const orderEntity = event?.payload?.order?.entity;
      const invoiceEntity = event?.payload?.invoice?.entity;
      const refundEntity = event?.payload?.refund?.entity;

      const razorpaySubId =
        subEntity?.id ||
        paymentEntity?.subscription_id ||
        invoiceEntity?.subscription_id ||
        paymentEntity?.notes?.subscription_id;

      const currentPeriodStart = subEntity?.current_start
        ? subEntity.current_start * 1000
        : undefined;
      const currentPeriodEnd = subEntity?.current_end
        ? subEntity.current_end * 1000
        : undefined;
      const endedAt = subEntity?.ended_at ? subEntity.ended_at * 1000 : undefined;

      let outcomeStatus = "processed_successfully";

      switch (eventType) {
        case "subscription.authenticated":
          if (!razorpaySubId) {
            outcomeStatus = "ignored_missing_subscription";
            break;
          }
          await ctx.runMutation(internal.payments.mutations.updateSubscriptionStatus, {
            razorpaySubscriptionId: razorpaySubId,
            status: "authenticated",
            currentPeriodStart,
            currentPeriodEnd,
          });
          break;

        case "subscription.activated":
          if (!razorpaySubId) {
            outcomeStatus = "ignored_missing_subscription";
            break;
          }
          if (subEntity?.status && subEntity.status !== "active") {
            outcomeStatus = "ignored_inactive_subscription";
            break;
          }
          await ctx.runMutation(internal.payments.mutations.updateSubscriptionStatus, {
            razorpaySubscriptionId: razorpaySubId,
            status: "active",
            currentPeriodStart,
            currentPeriodEnd,
            cancelAtCycleEnd: false,
          });
          break;

        case "subscription.charged": {
          if (!razorpaySubId) {
            outcomeStatus = "ignored_missing_subscription";
            break;
          }
          if (
            subEntity?.status &&
            ["cancelled", "completed", "expired", "halted"].includes(subEntity.status)
          ) {
            outcomeStatus = "ignored_terminated_subscription";
            break;
          }

          await ctx.runMutation(internal.payments.mutations.updateSubscriptionStatus, {
            razorpaySubscriptionId: razorpaySubId,
            status: "active",
            currentPeriodStart,
            currentPeriodEnd,
            cancelAtCycleEnd: false,
          });

          if (paymentEntity && paymentEntity.id) {
            const subscription = await ctx.runQuery(
              internal.payments.mutations.getSubscriptionByRazorpayId,
              { razorpaySubscriptionId: razorpaySubId }
            );

            if (subscription) {
              const isConfirmedCharge =
                !paymentEntity.status ||
                ["captured", "authorized"].includes(paymentEntity.status);
              const paymentAmountInr = paymentEntity.amount
                ? Number(paymentEntity.amount) / 100
                : 1999;

              await ctx.runMutation(internal.payments.mutations.recordVerifiedPayment, {
                userId: subscription.userId,
                amount: paymentAmountInr,
                currency: paymentEntity.currency || "INR",
                status: isConfirmedCharge ? "succeeded" : "failed",
                providerPaymentId: paymentEntity.id,
                providerSubscriptionId: razorpaySubId,
                providerOrderId: paymentEntity.order_id || undefined,
                paymentProvider: "razorpay",
                paymentType: "subscription_monthly",
                paymentMethod: paymentEntity.method || "card",
                invoiceNumber: paymentEntity.invoice_id || invoiceEntity?.id || undefined,
                receiptUrl: paymentEntity.receipt || undefined,
                billingPeriodStart: currentPeriodStart,
                billingPeriodEnd: currentPeriodEnd,
                failureReason: isConfirmedCharge
                  ? undefined
                  : paymentEntity.error_description || paymentEntity.error_reason || "Payment not captured",
                paidAt: paymentEntity.created_at ? paymentEntity.created_at * 1000 : undefined,
              });
            }
          }
          break;
        }

        case "payment.captured": {
          if (!paymentEntity?.id) {
            outcomeStatus = "ignored_missing_payment";
            break;
          }

          if (!razorpaySubId && paymentEntity?.order_id) {
            const eventPass = await ctx.runQuery(
              internal.payments.mutations.getEventPassByOrderIdInternal,
              { razorpayOrderId: paymentEntity.order_id }
            );
            if (!eventPass) {
              outcomeStatus = "ignored_unknown_order";
              break;
            }
            if (
              paymentEntity.currency === "INR" &&
              Number(paymentEntity.amount) === Number(eventPass.amount)
            ) {
              if (eventPass.status === "created") {
                await ctx.runMutation(internal.payments.mutations.markEventPassPaid, {
                  passId: eventPass._id,
                  razorpayPaymentId: paymentEntity.id,
                  paidAt: paymentEntity.created_at ? paymentEntity.created_at * 1000 : undefined,
                });
              }
              await ctx.runMutation(internal.payments.mutations.recordVerifiedPayment, {
                userId: eventPass.userId,
                amount: Number(paymentEntity.amount) / 100,
                currency: paymentEntity.currency,
                status: "succeeded",
                providerPaymentId: paymentEntity.id,
                providerOrderId: paymentEntity.order_id,
                paymentProvider: "razorpay",
                paymentType: "event_pass",
                plan: eventPass.tier,
                billingCycle: "per_event",
                paymentMethod: paymentEntity.method || "card",
                invoiceNumber: paymentEntity.invoice_id || undefined,
                receiptUrl: paymentEntity.receipt || undefined,
                paidAt: paymentEntity.created_at ? paymentEntity.created_at * 1000 : undefined,
              });
            }
            break;
          }

          if (!razorpaySubId) {
            outcomeStatus = "ignored_non_subscription";
            break;
          }
          const subscription = await ctx.runQuery(
            internal.payments.mutations.getSubscriptionByRazorpayId,
            { razorpaySubscriptionId: razorpaySubId }
          );
          if (!subscription) {
            outcomeStatus = "ignored_unknown_subscription";
            break;
          }
          if (
            paymentEntity.currency === "INR" &&
            Number(paymentEntity.amount) === 199900
          ) {
            await ctx.runMutation(internal.payments.mutations.recordVerifiedPayment, {
              userId: subscription.userId,
              amount: Number(paymentEntity.amount) / 100,
              currency: paymentEntity.currency,
              status: "succeeded",
              providerPaymentId: paymentEntity.id,
              providerSubscriptionId: razorpaySubId,
              providerOrderId: paymentEntity.order_id || undefined,
              paymentProvider: "razorpay",
              paymentType: "subscription_monthly",
              paymentMethod: paymentEntity.method || "card",
              invoiceNumber: paymentEntity.invoice_id || undefined,
              receiptUrl: paymentEntity.receipt || undefined,
              paidAt: paymentEntity.created_at ? paymentEntity.created_at * 1000 : undefined,
            });
          }
          break;
        }

        case "order.paid": {
          const orderId = orderEntity?.id || paymentEntity?.order_id;
          if (!orderId) {
            outcomeStatus = "ignored_missing_order";
            break;
          }
          const eventPass = await ctx.runQuery(
            internal.payments.mutations.getEventPassByOrderIdInternal,
            { razorpayOrderId: orderId }
          );
          if (!eventPass) {
            outcomeStatus = "ignored_unknown_order";
            break;
          }
          const verifiedAmount = Number(orderEntity?.amount_paid ?? orderEntity?.amount ?? paymentEntity?.amount ?? 0);
          const verifiedCurrency = orderEntity?.currency || paymentEntity?.currency || "INR";
          if (
            verifiedCurrency === "INR" &&
            verifiedAmount === Number(eventPass.amount) &&
            paymentEntity?.id
          ) {
            if (eventPass.status === "created") {
              await ctx.runMutation(internal.payments.mutations.markEventPassPaid, {
                passId: eventPass._id,
                razorpayPaymentId: paymentEntity.id,
                paidAt: paymentEntity.created_at ? paymentEntity.created_at * 1000 : undefined,
              });
            }
            await ctx.runMutation(internal.payments.mutations.recordVerifiedPayment, {
              userId: eventPass.userId,
              amount: Number(eventPass.amount) / 100,
              currency: verifiedCurrency,
              status: "succeeded",
              providerPaymentId: paymentEntity.id,
              providerOrderId: orderId,
              paymentProvider: "razorpay",
              paymentType: "event_pass",
              plan: eventPass.tier,
              billingCycle: "per_event",
              paymentMethod: paymentEntity.method || "card",
              paidAt: paymentEntity.created_at ? paymentEntity.created_at * 1000 : undefined,
            });
          }
          break;
        }

        case "payment.failed":
        case "invoice.payment_failed": {
          if (!paymentEntity?.id) {
            outcomeStatus = "ignored_missing_payment";
            break;
          }
          const existingPayment = await ctx.runQuery(
            internal.payments.mutations.getPaymentByProviderPaymentId,
            { providerPaymentId: paymentEntity.id }
          );
          const subscription = razorpaySubId
            ? await ctx.runQuery(
                internal.payments.mutations.getSubscriptionByRazorpayId,
                { razorpaySubscriptionId: razorpaySubId }
              )
            : null;
          const targetUserId = subscription?.userId || existingPayment?.userId;
          const targetSubId =
            razorpaySubId || existingPayment?.providerSubscriptionId || "";

          if (!targetUserId) {
            outcomeStatus = "ignored_non_subscription";
            break;
          }

          await ctx.runMutation(internal.payments.mutations.recordVerifiedPayment, {
            userId: targetUserId,
            amount: paymentEntity.amount ? Number(paymentEntity.amount) / 100 : 1999,
            currency: paymentEntity.currency || "INR",
            status: "failed",
            providerPaymentId: paymentEntity.id,
            providerSubscriptionId: targetSubId,
            providerOrderId: paymentEntity.order_id || undefined,
            paymentProvider: "razorpay",
            paymentType: "subscription_monthly",
            paymentMethod: paymentEntity.method || "card",
            invoiceNumber: paymentEntity.invoice_id || invoiceEntity?.id || undefined,
            failureReason:
              paymentEntity.error_description ||
              paymentEntity.error_reason ||
              "Payment authorization or capture failed.",
          });
          break;
        }

        case "refund.processed":
        case "refund.created":
        case "payment.refunded": {
          const refundedPaymentId = refundEntity?.payment_id || paymentEntity?.id;
          if (!refundedPaymentId) {
            outcomeStatus = "ignored_missing_payment";
            break;
          }
          const existingPayment = await ctx.runQuery(
            internal.payments.mutations.getPaymentByProviderPaymentId,
            { providerPaymentId: refundedPaymentId }
          );
          if (!existingPayment) {
            outcomeStatus = "ignored_unknown_payment";
            break;
          }

          const refundTimestamp = refundEntity?.created_at
            ? refundEntity.created_at * 1000
            : Date.now();

          await ctx.runMutation(internal.payments.mutations.recordVerifiedPayment, {
            userId: existingPayment.userId,
            amount: existingPayment.amount,
            currency: existingPayment.currency,
            status: "refunded",
            providerPaymentId: existingPayment.providerPaymentId,
            providerSubscriptionId: existingPayment.providerSubscriptionId || razorpaySubId || undefined,
            providerOrderId: existingPayment.providerOrderId || undefined,
            paymentProvider: "razorpay",
            paymentType: existingPayment.paymentType || "subscription_monthly",
            plan: existingPayment.plan,
            billingCycle: existingPayment.billingCycle,
            paymentMethod: existingPayment.paymentMethod,
            refundedAt: refundTimestamp,
          });

          const refundAmountPaise = Number(refundEntity?.amount || 0);
          const isFullRefund =
            !refundAmountPaise || refundAmountPaise >= existingPayment.amount * 100;
          const subIdToDowngrade =
            existingPayment.providerSubscriptionId || razorpaySubId;
          if (isFullRefund && subIdToDowngrade) {
            await ctx.runMutation(internal.payments.mutations.updateSubscriptionStatus, {
              razorpaySubscriptionId: subIdToDowngrade,
              status: "cancelled",
              cancelAtCycleEnd: false,
              endedAt: refundTimestamp,
            });
          }
          if (isFullRefund && existingPayment.providerOrderId) {
            await ctx.runMutation(internal.payments.mutations.revokeEventPassByOrderIdInternal, {
              razorpayOrderId: existingPayment.providerOrderId,
            });
          }
          break;
        }

        case "subscription.pending":
          if (!razorpaySubId) {
            outcomeStatus = "ignored_missing_subscription";
            break;
          }
          await ctx.runMutation(internal.payments.mutations.updateSubscriptionStatus, {
            razorpaySubscriptionId: razorpaySubId,
            status: "pending",
          });
          break;

        case "subscription.halted":
          if (!razorpaySubId) {
            outcomeStatus = "ignored_missing_subscription";
            break;
          }
          await ctx.runMutation(internal.payments.mutations.updateSubscriptionStatus, {
            razorpaySubscriptionId: razorpaySubId,
            status: "halted",
            endedAt: Date.now(),
          });
          break;

        case "subscription.cancelled":
          if (!razorpaySubId) {
            outcomeStatus = "ignored_missing_subscription";
            break;
          }
          await ctx.runMutation(internal.payments.mutations.updateSubscriptionStatus, {
            razorpaySubscriptionId: razorpaySubId,
            status: "cancelled",
            cancelAtCycleEnd: Boolean(subEntity?.cancel_at_cycle_end),
            endedAt: endedAt || Date.now(),
          });
          break;

        case "subscription.completed":
          if (!razorpaySubId) {
            outcomeStatus = "ignored_missing_subscription";
            break;
          }
          await ctx.runMutation(internal.payments.mutations.updateSubscriptionStatus, {
            razorpaySubscriptionId: razorpaySubId,
            status: "completed",
            endedAt: endedAt || Date.now(),
          });
          break;

        default:
          outcomeStatus = "ignored_unhandled_event";
          console.log(`Unhandled Razorpay webhook event: ${eventType}`);
          break;
      }

      await ctx.runMutation(internal.payments.mutations.updateProcessedWebhookStatus, {
        recordId,
        status: "processed",
        summary: `${eventType}: ${outcomeStatus}`,
      });

      return { status: outcomeStatus, eventId, eventType };
    } catch (procErr) {
      await ctx.runMutation(internal.payments.mutations.updateProcessedWebhookStatus, {
        recordId,
        status: "failed",
        summary: `${eventType} failed: ${procErr.message}`,
      });
      throw procErr;
    }
  },
});
