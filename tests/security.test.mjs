import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { getFunctionName } from "convex/server";

import * as users from "../convex/users.js";
import * as events from "../convex/events.js";
import * as registrations from "../convex/registrations.js";
import * as intelligence from "../convex/intelligence.js";
import * as dashboard from "../convex/dashboard.js";
import * as payments from "../convex/payments.js";
import * as paymentMutations from "../convex/payments/mutations.js";
import * as paymentSubscriptions from "../convex/payments/subscriptions.js";
import * as paymentVerification from "../convex/payments/verification.js";
import * as paymentWebhooks from "../convex/payments/webhooks.js";
import * as paymentEventOrders from "../convex/payments/eventOrders.js";

import { POST as generateEventPost } from "../app/api/generate-event/route.js";
import { POST as aiCopilotPost } from "../app/api/ai-copilot/route.js";
import { POST as marketingAiPost } from "../app/api/marketing-ai/route.js";
import { GET as dashboardGet } from "../app/api/dashboard/route.js";
import { POST as cacheInvalidatePost } from "../app/api/cache/invalidate/route.js";
import { GET as sentryExampleGet } from "../app/api/sentry-example-api/route.ts";
import { GET as developerPhotoGet } from "../app/api/developer-photo/route.js";
import { checkRateLimit } from "../lib/rate-limit.js";
import * as entitlements from "../lib/entitlements.js";
import { SITE_CONFIG } from "../lib/site-config.js";
import fs from "node:fs";

// ---------------------------------------------------------------------------
// Minimal In-Memory Convex Context Simulator (non-destructive local testing)
// ---------------------------------------------------------------------------
function createMemoryConvexEnv(seed = {}) {
  const tables = {
    users: [...(seed.users || [])],
    events: [...(seed.events || [])],
    registrations: [...(seed.registrations || [])],
    organizerFollowers: [...(seed.organizerFollowers || [])],
    payments: [...(seed.payments || [])],
    subscriptions: [...(seed.subscriptions || [])],
    processedWebhooks: [...(seed.processedWebhooks || [])],
    scanLogs: [...(seed.scanLogs || [])],
    eventAlerts: [...(seed.eventAlerts || [])],
    eventPasses: [...(seed.eventPasses || [])],
  };
  let seq = 1000;
  const nextId = (table) => `${table}_${++seq}`;

  function matchesFilter(doc, expr) {
    if (!expr) return true;
    return expr(doc);
  }

  function makeDb() {
    return {
      async get(id) {
        for (const list of Object.values(tables)) {
          const found = list.find((d) => d._id === id);
          if (found) return { ...found };
        }
        return null;
      },
      async insert(table, doc) {
        const _id = nextId(table);
        const created = { _id, ...doc };
        tables[table].push(created);
        return _id;
      },
      async patch(id, patch) {
        for (const list of Object.values(tables)) {
          const idx = list.findIndex((d) => d._id === id);
          if (idx !== -1) {
            list[idx] = { ...list[idx], ...patch };
            return;
          }
        }
      },
      async delete(id) {
        for (const list of Object.values(tables)) {
          const idx = list.findIndex((d) => d._id === id);
          if (idx !== -1) {
            list.splice(idx, 1);
            return;
          }
        }
      },
      query(table) {
        let rows = [...(tables[table] || [])];
        let filters = [];
        let desc = false;

        const builder = {
          withIndex(_name, fn) {
            const eqs = [];
            const q = {
              eq(field, value) {
                eqs.push([field, value]);
                return q;
              },
            };
            fn(q);
            rows = rows.filter((r) => eqs.every(([f, v]) => r[f] === v));
            return builder;
          },
          withSearchIndex(_name, fn) {
            let needle = "";
            const q = {
              search(_field, val) {
                needle = String(val).toLowerCase();
                return q;
              },
            };
            fn(q);
            rows = rows.filter((r) => (r.title || "").toLowerCase().includes(needle));
            return builder;
          },
          filter(fn) {
            const q = {
              field: (f) => f,
              eq: (f, v) => (doc) => doc[f] === v,
              or: (...preds) => (doc) => preds.some((p) => p(doc)),
            };
            filters.push(fn(q));
            return builder;
          },
          order(dir) {
            desc = dir === "desc";
            return builder;
          },
          async collect() {
            const matched = rows
              .filter((r) => filters.every((f) => matchesFilter(r, f)))
              .map((r) => ({ ...r }));
            return desc ? matched.reverse() : matched;
          },
          async take(n) {
            const all = await builder.collect();
            return all.slice(0, n);
          },
          async first() {
            const all = await builder.collect();
            return all[0] || null;
          },
          async unique() {
            const all = await builder.collect();
            if (all.length > 1) throw new Error("Non-unique result");
            return all[0] || null;
          },
        };
        return builder;
      },
    };
  }

  function resolveConvexInternal(fnRef) {
    const name = getFunctionName(fnRef);
    const map = {
      "users:provisionFromVerifiedIdentity": users.provisionFromVerifiedIdentity,
      "users:downgradeToFreePlan": users.downgradeToFreePlan,
      "payments/mutations:getUserByToken": paymentMutations.getUserByToken,
      "payments/mutations:getUserById": paymentMutations.getUserById,
      "payments/mutations:saveNewSubscription": paymentMutations.saveNewSubscription,
      "payments/mutations:updateSubscriptionStatus": paymentMutations.updateSubscriptionStatus,
      "payments/mutations:recordVerifiedPayment": paymentMutations.recordVerifiedPayment,
      "payments/mutations:getSubscriptionByRazorpayId": paymentMutations.getSubscriptionByRazorpayId,
      "payments/mutations:getActiveSubscriptionByUserIdInternal": paymentMutations.getActiveSubscriptionByUserIdInternal,
      "payments/mutations:getPaymentByProviderPaymentId": paymentMutations.getPaymentByProviderPaymentId,
      "payments/mutations:acquireWebhookLock": paymentMutations.acquireWebhookLock,
      "payments/mutations:updateProcessedWebhookStatus": paymentMutations.updateProcessedWebhookStatus,
      "payments/mutations:getProcessedWebhook": paymentMutations.getProcessedWebhook,
      "payments/mutations:recordProcessedWebhook": paymentMutations.recordProcessedWebhook,
      "payments/mutations:getEventPassByOrderIdInternal": paymentMutations.getEventPassByOrderIdInternal,
      "payments/mutations:saveNewEventPassOrder": paymentMutations.saveNewEventPassOrder,
      "payments/mutations:markEventPassPaid": paymentMutations.markEventPassPaid,
      "payments/mutations:revokeEventPassByOrderIdInternal": paymentMutations.revokeEventPassByOrderIdInternal,
    };
    return map[name] || null;
  }

  function makeCtx(identity = null) {
    const db = makeDb();
    const ctx = {
      db,
      auth: {
        async getUserIdentity() {
          return identity;
        },
      },
      storage: {
        async generateUploadUrl() {
          return "https://storage.example/upload";
        },
        async getUrl(storageId) {
          return `https://storage.example/${storageId}`;
        },
      },
      async runQuery(fnRef, args) {
        const fn = resolveConvexInternal(fnRef);
        if (!fn) throw new Error("Unmapped internal query");
        return await fn._handler(ctx, args);
      },
      async runMutation(fnRef, args) {
        const fn = resolveConvexInternal(fnRef);
        if (!fn) throw new Error("Unmapped internal mutation");
        return await fn._handler(ctx, args);
      },
    };
    return ctx;
  }

  return { tables, makeCtx };
}

function baseFixture() {
  const now = Date.now();
  return {
    users: [
      {
        _id: "users_alice",
        name: "Alice Organizer",
        tokenIdentifier: "https://issuer.test|alice_sub",
        email: "alice@example.com",
        hasCompletedOnboarding: true,
        freeEventsCreated: 1,
        plan: "free",
        subscriptionStatus: "active",
        teamMembers: [{ email: "helper@example.com", name: "Helper", addedAt: now }],
        createdAt: now,
        updatedAt: now,
      },
      {
        _id: "users_bob",
        name: "Bob Attacker",
        tokenIdentifier: "https://issuer.test|bob_sub",
        email: "bob@example.com",
        hasCompletedOnboarding: true,
        freeEventsCreated: 0,
        plan: "free",
        subscriptionStatus: "active",
        createdAt: now,
        updatedAt: now,
      },
      {
        _id: "users_helper",
        name: "Helper Team",
        tokenIdentifier: "https://issuer.test|helper_sub",
        email: "helper@example.com",
        hasCompletedOnboarding: true,
        freeEventsCreated: 0,
        plan: "free",
        subscriptionStatus: "active",
        createdAt: now,
        updatedAt: now,
      },
    ],
    events: [
      {
        _id: "events_1",
        title: "Alice Tech Meetup",
        description: "A long enough description for Alice tech meetup.",
        slug: "alice-tech-meetup-1",
        organizerId: "users_alice",
        organizerName: "Alice Organizer",
        category: "tech",
        tags: ["tech"],
        startDate: now + 86400000,
        endDate: now + 90000000,
        timezone: "Asia/Kolkata",
        locationtype: "physical",
        city: "Noida",
        capacity: 50,
        ticketType: "paid",
        ticketPrice: 500,
        registrationCount: 1,
        waitlist: [{ name: "Secret Waitlister", email: "wait@example.com", joinedAt: now }],
        createdAt: now,
        updatedAt: now,
      },
    ],
    registrations: [
      {
        _id: "registrations_1",
        eventId: "events_1",
        userId: "users_bob",
        attendeeName: "Bob Attacker",
        attendeeEmail: "bob@example.com",
        qrCode: "EVT-1000-ABCDEF",
        checkedIn: false,
        status: "registered",
        registeredAt: now,
        paymentStatus: "pay_at_venue",
        amountDue: 500,
        amountPaid: 0,
      },
    ],
    subscriptions: [
      {
        _id: "subscriptions_1",
        userId: "users_alice",
        clerkUserId: "alice_sub",
        razorpaySubscriptionId: "sub_alice_1",
        razorpayPlanId: "plan_pro",
        billingCycle: "monthly",
        status: "created",
        cancelAtCycleEnd: false,
        createdAt: now,
        updatedAt: now,
      },
    ],
    payments: [
      {
        _id: "payments_alice_1",
        userId: "users_alice",
        plan: "pro",
        billingCycle: "monthly",
        amount: 1999,
        currency: "INR",
        status: "succeeded",
        providerPaymentId: "pay_alice_hist",
        providerSubscriptionId: "sub_alice_old",
        createdAt: now,
        updatedAt: now,
      },
    ],
  };
}

// ===========================================================================
// 1. Unauthenticated Requests
// ===========================================================================
test("1. Unauthenticated requests are rejected across Convex & Next.js APIs", async () => {
  const { makeCtx } = createMemoryConvexEnv(baseFixture());
  const anonCtx = makeCtx(null);

  await assert.rejects(
    () => users.store._handler(anonCtx, { name: "Anon" }),
    /Authentication required/
  );
  await assert.rejects(
    () => events.generateUploadUrl._handler(anonCtx, {}),
    /Authentication required/
  );
  await assert.rejects(
    () => registrations.joinWaitlist._handler(anonCtx, { eventId: "events_1", name: "X", email: "x@y.com" }),
    /Authentication required/
  );
  await assert.rejects(
    () => registrations.getTicketDetailsByQR._handler(anonCtx, { qrCode: "EVT-1000-ABCDEF" }),
    /Authentication required/
  );
  await assert.rejects(
    () => paymentSubscriptions.createProSubscription._handler(anonCtx, {}),
    /Authentication required/
  );

  assert.equal(await users.getCurrentUser._handler(anonCtx, {}), null);
  assert.deepEqual(await paymentMutations.getUserBillingHistory._handler(anonCtx, {}), []);

  globalThis.__TEST_MOCKS__ = {
    clerkAuth: async () => ({ userId: null, getToken: async () => null }),
  };

  for (const [label, fn, req] of [
    ["generate-event", generateEventPost, new Request("http://localhost/api/generate-event", { method: "POST", body: JSON.stringify({ prompt: "Tech fest" }) })],
    ["ai-copilot", aiCopilotPost, new Request("http://localhost/api/ai-copilot", { method: "POST", body: JSON.stringify({ prompt: "Hi", eventContext: {} }) })],
    ["marketing-ai", marketingAiPost, new Request("http://localhost/api/marketing-ai", { method: "POST", body: JSON.stringify({ formatType: "instagram_post", eventContext: {} }) })],
    ["dashboard", dashboardGet, new Request("http://localhost/api/dashboard?eventId=events_12345")],
    ["cache-invalidate", cacheInvalidatePost, new Request("http://localhost/api/cache/invalidate", { method: "POST", body: "{}" })],
  ]) {
    const res = await fn(req);
    assert.equal(res.status, 401, `${label} must return 401 when unauthenticated`);
  }
});

// ===========================================================================
// 2. Cross-User Access Attempts & Unauthorized Event Modifications
// ===========================================================================
test("2. Cross-user access & unauthorized event modifications are blocked", async () => {
  const { makeCtx } = createMemoryConvexEnv(baseFixture());
  const bobCtx = makeCtx({ tokenIdentifier: "https://issuer.test|bob_sub", subject: "bob_sub" });
  const helperCtx = makeCtx({ tokenIdentifier: "https://issuer.test|helper_sub", subject: "helper_sub" });

  // Bob (non-owner, non-team) cannot delete Alice's event or read her dashboard
  await assert.rejects(
    () => events.deleteEvent._handler(bobCtx, { eventId: "events_1" }),
    /Unauthorized/
  );
  assert.equal(await dashboard.getEventDashboard._handler(bobCtx, { eventId: "events_1" }), null);

  // Team member Helper can view dashboard, but cannot delete owner's event
  const helperDash = await dashboard.getEventDashboard._handler(helperCtx, { eventId: "events_1" });
  assert.ok(helperDash && helperDash.event._id === "events_1");
  await assert.rejects(
    () => events.deleteEvent._handler(helperCtx, { eventId: "events_1" }),
    /Only the event owner/
  );

  // Verify tokenIdentifier and waitlist PII are stripped
  const aliceCtx = makeCtx({ tokenIdentifier: "https://issuer.test|alice_sub", subject: "alice_sub" });
  const safeUser = await users.getCurrentUser._handler(aliceCtx, {});
  assert.equal("tokenIdentifier" in safeUser, false);

  const bobRegs = await registrations.getMyRegistrations._handler(bobCtx, {});
  assert.equal(bobRegs.length, 1);
  assert.equal("waitlist" in bobRegs[0].event, false);
  assert.equal(bobRegs[0].event.waitlistCount, 1);
});

// ===========================================================================
// 3. Unauthorized Registration Access & Check-In
// ===========================================================================
test("3. Unauthorized registration access & venue check-in/payment actions fail", async () => {
  const { makeCtx } = createMemoryConvexEnv(baseFixture());
  const bobCtx = makeCtx({ tokenIdentifier: "https://issuer.test|bob_sub", subject: "bob_sub" });
  const outsiderCtx = makeCtx({
    tokenIdentifier: "https://issuer.test|outsider_sub",
    subject: "outsider_sub",
  });

  // Bob cannot check in or mark his own ticket as paid at venue
  await assert.rejects(
    () => registrations.checkInAttendee._handler(bobCtx, { qrCode: "EVT-1000-ABCDEF" }),
    /not authorized/
  );
  await assert.rejects(
    () =>
      registrations.markTicketAsPaidAtVenue._handler(bobCtx, {
        registrationId: "registrations_1",
        amountPaid: 500,
        paymentMethod: "cash",
      }),
    /Unauthorized/
  );
  assert.deepEqual(
    await registrations.getEventRegistrations._handler(bobCtx, { eventId: "events_1" }),
    []
  );

  // Alice cannot cancel Bob's registration
  const aliceCtx = makeCtx({ tokenIdentifier: "https://issuer.test|alice_sub", subject: "alice_sub" });
  await assert.rejects(
    () => registrations.deleteRegistration._handler(aliceCtx, { registrationId: "registrations_1" }),
    /only cancel your own registration/
  );

  // Provisioned third-party outsider cannot look up Bob's QR ticket
  const { tables, makeCtx: mk2 } = createMemoryConvexEnv({
    ...baseFixture(),
    users: [
      ...baseFixture().users,
      {
        _id: "users_eve",
        name: "Eve",
        tokenIdentifier: "https://issuer.test|eve_sub",
        email: "eve@example.com",
        hasCompletedOnboarding: true,
        freeEventsCreated: 0,
        plan: "free",
        subscriptionStatus: "active",
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
    ],
  });
  assert.ok(tables.users.length === 4);
  const eveCtx = mk2({ tokenIdentifier: "https://issuer.test|eve_sub", subject: "eve_sub" });
  await assert.rejects(
    () => registrations.getTicketDetailsByQR._handler(eveCtx, { qrCode: "EVT-1000-ABCDEF" }),
    /Unauthorized/
  );
  void outsiderCtx;
});

// ===========================================================================
// 4. Unauthorized Billing History Access & Internal Function Isolation
// ===========================================================================
test("4. Billing history is strictly user-scoped and internal functions are isolated", async () => {
  const { makeCtx } = createMemoryConvexEnv(baseFixture());
  const bobCtx = makeCtx({ tokenIdentifier: "https://issuer.test|bob_sub", subject: "bob_sub" });
  const aliceCtx = makeCtx({ tokenIdentifier: "https://issuer.test|alice_sub", subject: "alice_sub" });

  // Bob sees 0 billing payments even though Alice has payments_alice_1
  const bobBilling = await paymentMutations.getUserBillingHistory._handler(bobCtx, {});
  assert.equal(bobBilling.length, 0);
  const aliceBilling = await paymentMutations.getUserBillingHistory._handler(aliceCtx, {});
  assert.equal(aliceBilling.length, 1);

  // Internal-only privilege escalation mutations are NOT public Convex functions
  assert.equal(users.updateSubscription.isInternal, true);
  assert.equal(users.getUserByClerkId.isInternal, true);
  assert.equal(payments.recordPlanPayment.isInternal, true);
  assert.equal(paymentMutations.cancelStuckSubscription.isInternal, true);
  assert.equal(paymentMutations.insertManualPayment.isInternal, true);
  assert.equal(paymentWebhooks.processWebhookEvent.isInternal, true);
});

// ===========================================================================
// 5. Pro Upgrade Without Payment, Invalid Signatures & Razorpay API Failures
// ===========================================================================
test("5. Rejects Pro upgrade without confirmed Razorpay payment, bad signatures, wrong amounts, and API failures", async () => {
  process.env.RAZORPAY_KEY_ID = "rzp_test_key";
  process.env.RAZORPAY_KEY_SECRET = "rzp_test_secret_123";

  const subId = "sub_alice_1";
  const payId = "pay_test_99";
  const validSig = crypto
    .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
    .update(`${payId}|${subId}`)
    .digest("hex");

  // Case A: Invalid signature (including mismatched length)
  {
    const { tables, makeCtx } = createMemoryConvexEnv(baseFixture());
    const aliceCtx = makeCtx({ tokenIdentifier: "https://issuer.test|alice_sub", subject: "alice_sub" });

    await assert.rejects(
      () =>
        paymentVerification.verifySubscriptionPayment._handler(aliceCtx, {
          razorpayPaymentId: payId,
          razorpaySubscriptionId: subId,
          razorpaySignature: "short_bad_sig",
        }),
      /Invalid Razorpay payment signature/
    );
    assert.equal(tables.users.find((u) => u._id === "users_alice").plan, "free");
  }

  // Case B: Valid signature, but Razorpay payment status is "failed"
  {
    const { tables, makeCtx } = createMemoryConvexEnv(baseFixture());
    const aliceCtx = makeCtx({ tokenIdentifier: "https://issuer.test|alice_sub", subject: "alice_sub" });
    globalThis.__TEST_MOCKS__ = {
      razorpay: {
        subscriptions: {
          fetch: async () => ({ id: subId, status: "active", plan_id: "plan_pro", notes: { userId: "users_alice" } }),
        },
        payments: {
          fetch: async () => ({ id: payId, status: "failed", amount: 199900, currency: "INR" }),
        },
      },
    };

    await assert.rejects(
      () =>
        paymentVerification.verifySubscriptionPayment._handler(aliceCtx, {
          razorpayPaymentId: payId,
          razorpaySubscriptionId: subId,
          razorpaySignature: validSig,
        }),
      /Payment is not confirmed/
    );
    assert.equal(tables.users.find((u) => u._id === "users_alice").plan, "free");
  }

  // Case C: Valid signature, captured payment, but tampered underpaid amount (₹1 instead of ₹1,999)
  {
    const { tables, makeCtx } = createMemoryConvexEnv(baseFixture());
    const aliceCtx = makeCtx({ tokenIdentifier: "https://issuer.test|alice_sub", subject: "alice_sub" });
    globalThis.__TEST_MOCKS__ = {
      razorpay: {
        subscriptions: {
          fetch: async () => ({ id: subId, status: "active", plan_id: "plan_pro", notes: { userId: "users_alice" } }),
        },
        payments: {
          fetch: async () => ({ id: payId, status: "captured", amount: 100, currency: "INR" }),
        },
      },
    };

    await assert.rejects(
      () =>
        paymentVerification.verifySubscriptionPayment._handler(aliceCtx, {
          razorpayPaymentId: payId,
          razorpaySubscriptionId: subId,
          razorpaySignature: validSig,
        }),
      /does not match Evenza Pro/
    );
    assert.equal(tables.users.find((u) => u._id === "users_alice").plan, "free");
  }

  // Case D: Razorpay API failure (network timeout) must fail closed, never upgrade to Pro
  {
    const { tables, makeCtx } = createMemoryConvexEnv(baseFixture());
    const aliceCtx = makeCtx({ tokenIdentifier: "https://issuer.test|alice_sub", subject: "alice_sub" });
    globalThis.__TEST_MOCKS__ = {
      razorpay: {
        subscriptions: {
          fetch: async () => {
            throw new Error("Razorpay upstream 503");
          },
        },
      },
    };

    await assert.rejects(
      () =>
        paymentVerification.verifySubscriptionPayment._handler(aliceCtx, {
          razorpayPaymentId: payId,
          razorpaySubscriptionId: subId,
          razorpaySignature: validSig,
        }),
      /Razorpay upstream 503/
    );
    assert.equal(tables.users.find((u) => u._id === "users_alice").plan, "free");
  }

  // Case E: Subscription ownership violation (Bob tries to verify Alice's subscription)
  {
    const { makeCtx } = createMemoryConvexEnv(baseFixture());
    const bobCtx = makeCtx({ tokenIdentifier: "https://issuer.test|bob_sub", subject: "bob_sub" });
    await assert.rejects(
      () =>
        paymentVerification.verifySubscriptionPayment._handler(bobCtx, {
          razorpayPaymentId: payId,
          razorpaySubscriptionId: subId,
          razorpaySignature: validSig,
        }),
      /Unauthorized: Subscription does not belong/
    );
  }
});

// ===========================================================================
// 6. Duplicate Webhook Events, Webhook Replay & Subscription Ownership
// ===========================================================================
test("6. Duplicate webhook events are skipped idempotently and ownership violations are rejected", async () => {
  process.env.RAZORPAY_WEBHOOK_SECRET = "whsec_test_123";
  const { tables, makeCtx } = createMemoryConvexEnv(baseFixture());
  const ctx = makeCtx(null);

  const payloadObj = {
    id: "evt_unique_1",
    event: "subscription.charged",
    payload: {
      subscription: {
        entity: { id: "sub_alice_1", status: "active", current_start: 1700000000, current_end: 1702592000 },
      },
      payment: {
        entity: { id: "pay_wh_1", status: "captured", amount: 199900, currency: "INR", method: "upi" },
      },
    },
  };
  const rawBody = JSON.stringify(payloadObj);
  const sig = crypto.createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET).update(rawBody).digest("hex");

  // Invalid webhook signature is rejected
  await assert.rejects(
    () => paymentWebhooks.processWebhookEvent._handler(ctx, { rawBody, signature: "bad" }),
    /Invalid Razorpay webhook signature/
  );

  // First valid delivery succeeds and upgrades Alice to Pro
  const first = await paymentWebhooks.processWebhookEvent._handler(ctx, { rawBody, signature: sig });
  assert.equal(first.status, "processed_successfully");
  assert.equal(tables.users.find((u) => u._id === "users_alice").plan, "pro");

  // Duplicate delivery is safely skipped
  const second = await paymentWebhooks.processWebhookEvent._handler(ctx, { rawBody, signature: sig });
  assert.equal(second.status, "duplicate_skipped");

  // Bob cannot cancel or sync Alice's subscription
  const bobCtx = makeCtx({ tokenIdentifier: "https://issuer.test|bob_sub", subject: "bob_sub" });
  await assert.rejects(
    () => paymentSubscriptions.cancelProSubscription._handler(bobCtx, { razorpaySubscriptionId: "sub_alice_1" }),
    /Unauthorized: You do not own/
  );
  await assert.rejects(
    () => paymentSubscriptions.syncSubscriptionStatus._handler(bobCtx, { razorpaySubscriptionId: "sub_alice_1" }),
    /Unauthorized: Subscription does not belong/
  );
});

// ===========================================================================
// 7. Rate-Limit Enforcement & Invalid API Request Payloads
// ===========================================================================
test("7. Rate limits enforce bounds and invalid API request payloads return 400 / 404", async () => {
  // Verify fallback in-memory rate limiter enforces Free limit (20) on unique user
  const testUser = `user_ratelimit_${Date.now()}`;
  for (let i = 1; i <= 20; i++) {
    const r = await checkRateLimit(testUser, false, "ai");
    assert.equal(r.allowed, true);
  }
  const blocked = await checkRateLimit(testUser, false, "ai");
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.limit, 20);

  // Verify API routes reject invalid payloads with 400 and return 429 when rate-limited
  globalThis.__TEST_MOCKS__ = {
    clerkAuth: async () => ({ userId: testUser, getToken: async () => "tok" }),
    getUserPlanServer: async () => "free",
  };

  // Too short prompt -> 400
  const shortRes = await generateEventPost(
    new Request("http://localhost/api/generate-event", {
      method: "POST",
      body: JSON.stringify({ prompt: "ab" }),
    })
  );
  assert.equal(shortRes.status, 400);

  // Valid prompt for already rate-limited testUser -> 429 with Retry-After header
  const rateRes = await generateEventPost(
    new Request("http://localhost/api/generate-event", {
      method: "POST",
      body: JSON.stringify({ prompt: "Organize a full stack conference in Noida" }),
    })
  );
  assert.equal(rateRes.status, 429);
  assert.ok(rateRes.headers.get("Retry-After"));

  // Glob wildcard injection in /api/cache/invalidate -> 400
  globalThis.__TEST_MOCKS__.clerkAuth = async () => ({
    userId: `user_clean_${Date.now()}`,
    getToken: async () => "tok",
  });
  const badCacheRes = await cacheInvalidatePost(
    new Request("http://localhost/api/cache/invalidate", {
      method: "POST",
      body: JSON.stringify({ eventId: "*:admin:*" }),
    })
  );
  assert.equal(badCacheRes.status, 400);

  // Invalid eventId in /api/dashboard -> 400
  const badDashRes = await dashboardGet(
    new Request("http://localhost/api/dashboard?eventId=../../etc/passwd")
  );
  assert.equal(badDashRes.status, 400);

  // Free user blocked with 403 on AI Copilot
  const copilotFreeRes = await aiCopilotPost(
    new Request("http://localhost/api/ai-copilot", {
      method: "POST",
      body: JSON.stringify({
        prompt: "How many tickets sold?",
        eventContext: { title: "Demo Event" },
      }),
    })
  );
  assert.equal(copilotFreeRes.status, 403);

  // Sentry example API disabled in production
  const prevEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  const sentryProdRes = await sentryExampleGet();
  assert.equal(sentryProdRes.status, 404);
  process.env.NODE_ENV = prevEnv;

  // Developer photo handler works safely without touching C:/Users paths
  const photoRes = await developerPhotoGet();
  assert.ok([200, 404].includes(photoRes.status));
});

// ===========================================================================
// 8. Security Headers & Configuration Hygiene
// ===========================================================================
test("8. Security headers and configuration hygiene are properly enforced", () => {
  const nextCfgRaw = fs.readFileSync("next.config.mjs", "utf8");
  assert.match(nextCfgRaw, /poweredByHeader:\s*false/);
  assert.match(nextCfgRaw, /Content-Security-Policy/);
  assert.match(nextCfgRaw, /frame-ancestors 'self'/);
  assert.match(nextCfgRaw, /Strict-Transport-Security/);
  assert.match(nextCfgRaw, /X-Content-Type-Options/);
  assert.match(nextCfgRaw, /Referrer-Policy/);
  assert.match(nextCfgRaw, /Permissions-Policy/);
  assert.match(nextCfgRaw, /X-Frame-Options/);
  assert.match(nextCfgRaw, /checkout\.razorpay\.com/);
  assert.match(nextCfgRaw, /clerk\.evenzza\.in/);

  const gitignore = fs.readFileSync(".gitignore", "utf8");
  assert.match(gitignore, /\.env\*/);
  assert.match(gitignore, /\.env\.local/);
});

// ===========================================================================
// 9. Event Intelligence, Proactive Alerts & Grounded Copilot Security
// ===========================================================================
test("9. Event Intelligence & Proactive Alerts enforce auth, scale cleanly, and verify Copilot access", async () => {
  const seed = baseFixture();
  const now = Date.now();
  // Ongoing event with skewed gates + invalid scans to exercise anomaly rules
  seed.events[0].startDate = now - 30 * 60 * 1000;
  seed.events[0].endDate = now + 3 * 60 * 60 * 1000;

  for (let i = 1; i <= 10; i++) {
    seed.registrations.push({
      _id: `registrations_extra_${i}`,
      eventId: "events_1",
      userId: "users_alice",
      attendeeName: `Attendee ${i}`,
      attendeeEmail: `att${i}@example.com`,
      qrCode: `EVT-QR-${i}`,
      checkedIn: false,
      status: "registered",
      registeredAt: now - i * 60000,
    });
  }

  const env = createMemoryConvexEnv(seed);
  const anonCtx = env.makeCtx(null);
  const bobCtx = env.makeCtx({ tokenIdentifier: "https://issuer.test|bob_sub" });
  const aliceCtx = env.makeCtx({ tokenIdentifier: "https://issuer.test|alice_sub" });

  // Unauthenticated & non-owner cannot read event intelligence
  assert.equal(
    await intelligence.getEventIntelligence._handler(anonCtx, { eventId: "events_1" }),
    null
  );
  assert.equal(
    await intelligence.getEventIntelligence._handler(bobCtx, { eventId: "events_1" }),
    null
  );

  // Non-owner cannot inject failed scan telemetry or trigger intelligence refresh
  await assert.rejects(
    intelligence.recordFailedScanAttempt._handler(bobCtx, {
      eventId: "events_1",
      qrCode: "FAKE-QR-CODE",
      gateName: "Gate 2",
      reason: "invalid_qr",
    }),
    /authorized/i
  );
  await assert.rejects(
    intelligence.refreshEventIntelligence._handler(bobCtx, { eventId: "events_1" }),
    /authorized/i
  );

  // Track AI invocations to verify scanning NEVER triggers LLM calls
  let aiCallCount = 0;
  globalThis.__TEST_MOCKS__.generateTextWithAI = async () => {
    aiCallCount++;
    return { text: "Grounded Copilot Answer", provider: "mock" };
  };

  // Alice checks in 8 attendees at Gate 2 and 1 attendee at Gate 1 (severe skew bottleneck)
  await registrations.checkInAttendee._handler(aliceCtx, {
    qrCode: "EVT-QR-1",
    eventId: "events_1",
    gateName: "Gate 1",
  });
  for (let i = 2; i <= 9; i++) {
    await registrations.checkInAttendee._handler(aliceCtx, {
      qrCode: `EVT-QR-${i}`,
      eventId: "events_1",
      gateName: "Gate 2",
    });
  }

  // Record 3 invalid QR attempts at Gate 2 -> should raise suspicious_qr alert
  for (let k = 1; k <= 3; k++) {
    await intelligence.recordFailedScanAttempt._handler(aliceCtx, {
      eventId: "events_1",
      qrCode: `FORGED-${k}-TOKEN`,
      gateName: "Gate 2",
      reason: "invalid_qr",
    });
  }

  assert.equal(aiCallCount, 0, "Rule-based scan monitoring must never invoke an LLM per scan");
  assert.equal(env.tables.scanLogs.length, 12);

  // Free Launch (first 2 events) unlocks Event Intelligence automatically; Starter events lock it
  const freeLaunchIntel = await intelligence.getEventIntelligence._handler(aliceCtx, {
    eventId: "events_1",
  });
  assert.ok(freeLaunchIntel && !freeLaunchIntel.locked);

  // Set eventTier to "starter" -> locks Intelligence & Alerts cleanly
  env.tables.events[0].eventTier = "starter";
  const starterIntel = await intelligence.getEventIntelligence._handler(aliceCtx, {
    eventId: "events_1",
  });
  assert.deepEqual(starterIntel, { locked: true, requiredPlan: "pro" });
  assert.equal(starterIntel.alerts, undefined);
  assert.equal(starterIntel.gateMetrics, undefined);

  await assert.rejects(
    intelligence.refreshEventIntelligence._handler(aliceCtx, { eventId: "events_1" }),
    /Pro subscription required/i
  );

  // Upgrading organizer to Pro immediately unlocks Intelligence & Alerts telemetry
  env.tables.users[0].plan = "pro";

  const aliceIntel = await intelligence.getEventIntelligence._handler(aliceCtx, {
    eventId: "events_1",
  });
  assert.ok(aliceIntel && !aliceIntel.locked);
  assert.equal(aliceIntel.gateMetrics.length, 2);
  assert.ok(
    aliceIntel.alerts.some((a) => a.category === "entry_bottleneck" && a.gateName === "Gate 2"),
    "Should detect Gate 2 bottleneck"
  );
  assert.ok(
    aliceIntel.alerts.some((a) => a.category === "suspicious_qr" && a.gateName === "Gate 2"),
    "Should detect suspicious QR activity at Gate 2"
  );
  assert.ok(
    aliceIntel.recentSecurityEvents.every((ev) => !ev.qrHint.includes("FORGED-1-TOKEN")),
    "Security feed must mask raw QR secrets"
  );

  // Non-owner Bob cannot acknowledge or resolve Alice's alert (IDOR protection)
  const targetAlert = aliceIntel.alerts[0];
  await assert.rejects(
    intelligence.updateAlertStatus._handler(bobCtx, {
      alertId: targetAlert._id,
      status: "resolved",
    }),
    /authorized/i
  );

  // Alice can acknowledge her own alert
  await intelligence.updateAlertStatus._handler(aliceCtx, {
    alertId: targetAlert._id,
    status: "acknowledged",
  });
  const afterAck = await env.makeCtx().db.get(targetAlert._id);
  assert.equal(afterAck.status, "acknowledged");

  // AI Copilot: Pro user Bob must receive 403 when querying an event he does not own
  const prevConvexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;
  process.env.NEXT_PUBLIC_CONVEX_URL = "https://mock-convex.local";

  globalThis.__TEST_MOCKS__.clerkAuth = async () => ({
    userId: `user_pro_${Date.now()}`,
    getToken: async () => "convex_jwt",
  });
  globalThis.__TEST_MOCKS__.getUserPlanServer = async () => "pro";
  globalThis.__TEST_MOCKS__.convexHttpQuery = async () => null;

  const unauthorizedCopilotRes = await aiCopilotPost(
    new Request("http://localhost/api/ai-copilot", {
      method: "POST",
      body: JSON.stringify({
        prompt: "Why is Gate 2 experiencing delays?",
        eventId: "events_1",
        eventContext: { _id: "events_1", title: "Spoofed Title", totalRegistrations: 99999 },
      }),
    })
  );
  assert.equal(unauthorizedCopilotRes.status, 403);

  // Authorized organizer gets grounded response using verified DB metrics instead of spoofed client numbers
  let capturedSystemPrompt = "";
  globalThis.__TEST_MOCKS__.generateTextWithAI = async ({ systemPrompt }) => {
    capturedSystemPrompt = systemPrompt;
    return { text: "Gate 2 handles most traffic.", provider: "mock" };
  };
  globalThis.__TEST_MOCKS__.convexHttpQuery = async (fnRef) => {
    const name = getFunctionName(fnRef);
    if (name === "dashboard:getEventDashboard") {
      return {
        event: {
          title: "Verified Tech Meetup",
          category: "tech",
          startDate: now,
          endDate: now + 3600000,
          city: "Noida",
          venue: "Hall A",
          capacity: 50,
          ticketType: "paid",
          ticketPrice: 500,
        },
        stats: {
          totalRegistrations: 11,
          checkedInCount: 9,
          pendingCount: 2,
          totalRevenue: 4500,
          checkedInRate: 82,
          capacity: 50,
          hoursUntilEvent: 0,
          isEventToday: true,
          isEventPast: false,
        },
      };
    }
    if (name === "intelligence:getEventIntelligence") {
      return aliceIntel;
    }
    return null;
  };

  const authorizedCopilotRes = await aiCopilotPost(
    new Request("http://localhost/api/ai-copilot", {
      method: "POST",
      body: JSON.stringify({
        prompt: "Why is Gate 2 experiencing delays?",
        eventId: "events_1",
        eventContext: { _id: "events_1", title: "Spoofed Title", totalRegistrations: 99999 },
      }),
    })
  );
  assert.equal(authorizedCopilotRes.status, 200);
  assert.match(capturedSystemPrompt, /Verified Tech Meetup/);
  assert.doesNotMatch(capturedSystemPrompt, /99999/);
  assert.match(capturedSystemPrompt, /Gate 2/);

  process.env.NEXT_PUBLIC_CONVEX_URL = prevConvexUrl;
});

// ===========================================================================
// 10. Follow Host Persistence & PII Sanitization
// ===========================================================================
test("10. Follow Host persists to DB, blocks self-follow/unauth, and leaks zero organizer PII", async () => {
  const env = createMemoryConvexEnv(baseFixture());
  const anonCtx = env.makeCtx(null);
  const aliceCtx = env.makeCtx({ tokenIdentifier: "https://issuer.test|alice_sub" });
  const bobCtx = env.makeCtx({ tokenIdentifier: "https://issuer.test|bob_sub" });

  // Unauthenticated caller cannot follow and gets empty followed list
  assert.deepEqual(await users.getMyFollowedOrganizers._handler(anonCtx, {}), []);
  await assert.rejects(
    users.followOrganizer._handler(anonCtx, { organizerId: "users_alice" }),
    /Authentication required/i
  );

  // Organizer cannot follow themselves
  await assert.rejects(
    users.followOrganizer._handler(aliceCtx, { organizerId: "users_alice" }),
    /cannot follow yourself/i
  );

  // Bob follows Alice -> persisted in organizerFollowers
  await users.followOrganizer._handler(bobCtx, { organizerId: "users_alice" });
  assert.equal(env.tables.organizerFollowers.length, 1);
  assert.equal(
    await users.isFollowingOrganizer._handler(bobCtx, { organizerId: "users_alice" }),
    true
  );
  assert.equal(
    await users.getOrganizerFollowersCount._handler(anonCtx, { organizerId: "users_alice" }),
    1
  );

  // Followed host list returns public details & upcoming events with ZERO private organizer fields
  const followed = await users.getMyFollowedOrganizers._handler(bobCtx, {});
  assert.equal(followed.length, 1);
  assert.equal(followed[0].name, "Alice Organizer");
  assert.equal(followed[0].followersCount, 1);
  assert.equal(followed[0].upcomingEvents.length, 1);
  assert.equal(followed[0].email, undefined);
  assert.equal(followed[0].tokenIdentifier, undefined);
  assert.equal(followed[0].teamMembers, undefined);
  assert.equal(followed[0].plan, undefined);

  // Bob unfollows Alice -> persisted deletion
  await users.unfollowOrganizer._handler(bobCtx, { organizerId: "users_alice" });
  assert.equal(env.tables.organizerFollowers.length, 0);
  assert.equal(
    await users.isFollowingOrganizer._handler(bobCtx, { organizerId: "users_alice" }),
    false
  );
  assert.deepEqual(await users.getMyFollowedOrganizers._handler(bobCtx, {}), []);

  // Orphaned follow row when organizer record no longer exists is skipped gracefully
  env.tables.organizerFollowers.push({
    _id: "organizerFollowers_orphan",
    organizerId: "users_deleted",
    followerUserId: "users_bob",
    createdAt: Date.now(),
  });
  assert.deepEqual(await users.getMyFollowedOrganizers._handler(bobCtx, {}), []);
});

// ===========================================================================
// 11. Optional Company Logo URL Security & Persistence
// ===========================================================================
test("11. createEvent validates companyLogo URL and persists optional logo safely", async () => {
  const env = createMemoryConvexEnv(baseFixture());
  const aliceCtx = env.makeCtx({ tokenIdentifier: "https://issuer.test|alice_sub" });
  const now = Date.now();
  const baseArgs = {
    title: "Evenza Launch Summit",
    description: "An exciting launch summit with verified company logo branding.",
    category: "tech",
    tags: ["tech"],
    startDate: now + 86400000,
    endDate: now + 90000000,
    timezone: "Asia/Kolkata",
    locationtype: "physical",
    city: "Noida",
    country: "India",
    capacity: 50,
    ticketType: "free",
  };

  await assert.rejects(
    events.createEvent._handler(aliceCtx, {
      ...baseArgs,
      companyLogo: "javascript:alert(1)",
    }),
    /valid http/i
  );

  const validLogo = "https://example.convex.cloud/api/storage/logo_123";
  const createdId = await events.createEvent._handler(aliceCtx, {
    ...baseArgs,
    companyLogo: validLogo,
  });
  const savedEvent = await env.makeCtx().db.get(createdId);
  assert.equal(savedEvent.companyLogo, validLogo);

  // registerForEvent triggers registration intelligence monitoring safely
  const bobCtx = env.makeCtx({ tokenIdentifier: "https://issuer.test|bob_sub" });
  const regId = await registrations.registerForEvent._handler(bobCtx, {
    eventId: createdId,
    attendeeName: "Bob Attendee",
    attendeeEmail: "bob@example.com",
    ticketQuantity: 1,
  });
  assert.ok(regId);
  const updatedEvent = await env.makeCtx().db.get(createdId);
  assert.equal(updatedEvent.registrationCount, 1);
});

// ===========================================================================
// 12. Intelligence Rules Coverage: Spikes, Low Turnout, Trends, Duplicates
// ===========================================================================
test("12. Event Intelligence covers spike, low turnout, duplicate/cancelled scans, and trend rules", async () => {
  const now = Date.now();
  const base = baseFixture();
  base.users[0].plan = "pro";
  base.events[0].startDate = now - 60 * 60 * 1000;
  base.events[0].endDate = now + 2 * 60 * 60 * 1000;
  base.events[0].tickets = [
    { id: "vip", name: "VIP Pass", price: 1500, capacity: 10 },
    { id: "reg", name: "Regular", price: 500, capacity: 40 },
  ];

  // Add registrations: 8 VIP sold (80% fill), plus 14 Regular in prior/last 24h to trigger drop/tier rules
  for (let i = 1; i <= 8; i++) {
    base.registrations.push({
      _id: `registrations_vip_${i}`,
      eventId: "events_1",
      userId: "users_alice",
      attendeeName: `VIP ${i}`,
      attendeeEmail: `vip${i}@example.com`,
      ticketTypeId: "vip",
      ticketQuantity: 1,
      qrCode: `VIP-QR-${i}`,
      checkedIn: false,
      status: "registered",
      registeredAt: now - 30 * 3600000, // prev 24h
    });
  }
  for (let i = 1; i <= 6; i++) {
    base.registrations.push({
      _id: `registrations_reg_${i}`,
      eventId: "events_1",
      userId: "users_alice",
      attendeeName: `Reg ${i}`,
      attendeeEmail: `reg${i}@example.com`,
      ticketTypeId: "reg",
      ticketQuantity: 1,
      qrCode: `REG-QR-${i}`,
      checkedIn: false,
      status: "registered",
      registeredAt: now - 2 * 3600000,
    });
  }
  base.registrations.push({
    _id: "registrations_cancelled",
    eventId: "events_1",
    userId: "users_alice",
    attendeeName: "Cancelled User",
    attendeeEmail: "cancel@example.com",
    qrCode: "CANCEL-QR-1",
    checkedIn: false,
    status: "cancelled",
    registeredAt: now - 4 * 3600000,
  });

  const env = createMemoryConvexEnv(base);
  const aliceCtx = env.makeCtx({ tokenIdentifier: "https://issuer.test|alice_sub" });

  // First refresh triggers low turnout (<25% checked in after 30m) + tier imbalance (VIP 80% vs Reg 15%)
  const firstRun = await intelligence.refreshEventIntelligence._handler(aliceCtx, {
    eventId: "events_1",
  });
  assert.ok(firstRun.evaluated);

  // Cancelled ticket scan logged to scanLogs cleanly
  const cancelRes = await registrations.checkInAttendee._handler(aliceCtx, {
    qrCode: "CANCEL-QR-1",
    eventId: "events_1",
    gateName: "VIP Gate",
  });
  assert.equal(cancelRes.success, false);
  assert.equal(cancelRes.isCancelled, true);

  // Duplicate QR check-in attempts (1 success + 2 duplicate replays -> triggers dup_qr alert)
  await registrations.checkInAttendee._handler(aliceCtx, {
    qrCode: "VIP-QR-1",
    eventId: "events_1",
    gateName: "VIP Gate",
  });
  await registrations.checkInAttendee._handler(aliceCtx, {
    qrCode: "VIP-QR-1",
    eventId: "events_1",
    gateName: "VIP Gate",
  });
  const dupRes = await registrations.checkInAttendee._handler(aliceCtx, {
    qrCode: "VIP-QR-1",
    eventId: "events_1",
    gateName: "VIP Gate",
  });
  assert.equal(dupRes.alreadyCheckedIn, true);

  // Rapid burst check-ins (>= 12 within 10m -> triggers attendance spike)
  for (let i = 2; i <= 8; i++) {
    await registrations.checkInAttendee._handler(aliceCtx, {
      qrCode: `VIP-QR-${i}`,
      eventId: "events_1",
      gateName: "Gate 1",
    });
  }
  for (let i = 1; i <= 6; i++) {
    await registrations.checkInAttendee._handler(aliceCtx, {
      qrCode: `REG-QR-${i}`,
      eventId: "events_1",
      gateName: "Gate 1",
    });
  }

  const snap = await intelligence.getEventIntelligence._handler(aliceCtx, {
    eventId: "events_1",
  });
  assert.ok(snap.alerts.some((a) => a.category === "attendance_anomaly"));
  assert.ok(snap.alerts.some((a) => a.category === "suspicious_qr"));
  assert.ok(snap.alerts.some((a) => a.category === "registration_trend"));

  // Alert status transitions: acknowledged -> suppressed cooldown -> resolved -> not found error
  const target = snap.alerts[0];
  await intelligence.updateAlertStatus._handler(aliceCtx, {
    alertId: target._id,
    status: "acknowledged",
  });
  await intelligence.refreshEventIntelligence._handler(aliceCtx, { eventId: "events_1" });
  const ackedDoc = await env.makeCtx().db.get(target._id);
  assert.equal(ackedDoc.status, "acknowledged");

  await intelligence.updateAlertStatus._handler(aliceCtx, {
    alertId: target._id,
    status: "resolved",
  });
  await assert.rejects(
    intelligence.updateAlertStatus._handler(aliceCtx, {
      alertId: "eventAlerts_missing",
      status: "resolved",
    }),
    /Alert not found/i
  );

  // Pre-event surge & low fill threshold (<48h ahead, <30% full, surge >= 2x)
  const surgeSeed = baseFixture();
  surgeSeed.users[0].plan = "pro";
  surgeSeed.events[0].startDate = now + 12 * 3600000;
  surgeSeed.events[0].endDate = now + 16 * 3600000;
  surgeSeed.events[0].capacity = 100;
  for (let i = 1; i <= 11; i++) {
    surgeSeed.registrations.push({
      _id: `registrations_surge_${i}`,
      eventId: "events_1",
      userId: "users_alice",
      attendeeName: `Surge ${i}`,
      attendeeEmail: `surge${i}@example.com`,
      qrCode: `SURGE-${i}`,
      checkedIn: false,
      status: "registered",
      registeredAt: now - 3600000,
    });
  }
  surgeSeed.registrations.push({
    _id: "registrations_prev_1",
    eventId: "events_1",
    userId: "users_alice",
    attendeeName: "Prev",
    attendeeEmail: "prev@example.com",
    qrCode: "PREV-1",
    checkedIn: false,
    status: "registered",
    registeredAt: now - 30 * 3600000,
  });
  const surgeEnv = createMemoryConvexEnv(surgeSeed);
  const surgeAlice = surgeEnv.makeCtx({ tokenIdentifier: "https://issuer.test|alice_sub" });
  await intelligence.refreshEventIntelligence._handler(surgeAlice, { eventId: "events_1" });
  const surgeIntel = await intelligence.getEventIntelligence._handler(surgeAlice, {
    eventId: "events_1",
  });
  assert.ok(surgeIntel.alerts.some((a) => a.title === "Registration Surge Detected"));
  assert.ok(surgeIntel.alerts.some((a) => a.title === "Low Pre-Event Registration Target"));
});

// ===========================================================================
// 13. AI Copilot Grounding, Fallback Answers, and Token/URL Error Branches
// ===========================================================================
test("13. AI Copilot fallback covers intelligence intents and enforces token/URL failure paths", async () => {
  const prevConvexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;
  delete process.env.NEXT_PUBLIC_CONVEX_URL;

  globalThis.__TEST_MOCKS__.clerkAuth = async () => ({
    userId: `user_copilot_cov_${Date.now()}`,
    getToken: async () => "tok",
  });
  globalThis.__TEST_MOCKS__.getUserPlanServer = async () => "pro";

  // Missing NEXT_PUBLIC_CONVEX_URL with eventId -> 503
  const missingEnvRes = await aiCopilotPost(
    new Request("http://localhost/api/ai-copilot", {
      method: "POST",
      body: JSON.stringify({ prompt: "Check Gate 2", eventId: "events_1" }),
    })
  );
  assert.equal(missingEnvRes.status, 503);

  // Missing Convex JWT token -> 401
  process.env.NEXT_PUBLIC_CONVEX_URL = "https://mock-convex.local";
  globalThis.__TEST_MOCKS__.clerkAuth = async () => ({
    userId: `user_no_tok_${Date.now()}`,
    getToken: async () => null,
  });
  const noTokRes = await aiCopilotPost(
    new Request("http://localhost/api/ai-copilot", {
      method: "POST",
      body: JSON.stringify({ prompt: "Check Gate 2", eventId: "events_1" }),
    })
  );
  assert.equal(noTokRes.status, 401);

  // ConvexHttpClient query throw -> 403
  globalThis.__TEST_MOCKS__.clerkAuth = async () => ({
    userId: `user_fb_${Date.now()}`,
    getToken: async () => "convex_jwt",
  });
  globalThis.__TEST_MOCKS__.convexHttpQuery = async () => {
    throw new Error("Convex failure");
  };
  const errQueryRes = await aiCopilotPost(
    new Request("http://localhost/api/ai-copilot", {
      method: "POST",
      body: JSON.stringify({ prompt: "Check Gate 2", eventId: "events_1" }),
    })
  );
  assert.equal(errQueryRes.status, 403);

  // Force empty AI text to exercise all fallback paths with verified intelligence data
  globalThis.__TEST_MOCKS__.generateTextWithAI = async () => ({ text: "", provider: "mock" });
  const now = Date.now();
  globalThis.__TEST_MOCKS__.convexHttpQuery = async (fnRef) => {
    const name = getFunctionName(fnRef);
    if (name === "dashboard:getEventDashboard") {
      return {
        event: {
          title: "Fallback Summit",
          category: "tech",
          startDate: now,
          endDate: now + 3600000,
          city: "Noida",
          capacity: 50,
          ticketType: "paid",
          ticketPrice: 500,
        },
        stats: {
          totalRegistrations: 20,
          checkedInCount: 10,
          pendingCount: 10,
          totalRevenue: 5000,
          checkedInRate: 50,
          capacity: 50,
          hoursUntilEvent: 12,
          isEventToday: true,
          isEventPast: false,
        },
      };
    }
    return {
      summary: {
        recent10mScans: 4,
        scansPerMinute5m: 0.8,
        expected10mBaseline: 4,
        nextHourPredictedArrivals: 10,
        duplicateScans: 2,
        failedScans: 3,
      },
      gateMetrics: [
        { gateName: "Gate 2", successCount: 8, scansPerMin: 0.6, trafficSharePct: 80, avgGapSec: 5 },
        { gateName: "Gate 1", successCount: 2, scansPerMin: 0.2, trafficSharePct: 20, avgGapSec: 12 },
      ],
      registrationTrends: {
        last24h: 12,
        prev24h: 6,
        deltaPct: 100,
        tierBreakdown: [{ name: "VIP", sold: 8, capacity: 10, fillPct: 80 }],
      },
      alerts: [
        {
          category: "entry_bottleneck",
          severity: "critical",
          status: "active",
          title: "Entry Bottleneck Detected",
          message: "Gate 2 overloaded",
          recommendation: "Redirect to Gate 1",
        },
        {
          category: "suspicious_qr",
          severity: "critical",
          status: "active",
          title: "Security Alert",
          message: "Invalid QR burst",
          recommendation: "Verify IDs",
        },
      ],
    };
  };

  const prompts = [
    "Why is Gate 2 experiencing delays?",
    "Are there suspicious ticket activities?",
    "Predict expected attendance next hour",
    "What is my registration trend?",
    "How many registered?",
    "What is my revenue from tickets?",
    "How many seats remaining?",
    "What is my check-in conversion rate?",
    "Write an Instagram post",
    "Write a WhatsApp invite",
    "Give me an overall summary",
  ];

  for (const promptText of prompts) {
    const res = await aiCopilotPost(
      new Request("http://localhost/api/ai-copilot", {
        method: "POST",
        body: JSON.stringify({ prompt: promptText, eventId: "events_1" }),
      })
    );
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.ok(typeof body.answer === "string" && body.answer.length > 20);
  }

  process.env.NEXT_PUBLIC_CONVEX_URL = prevConvexUrl;
});

// ---------------------------------------------------------------------------
// 14. 4-Tier Per-Event Pricing & Entitlement Enforcement Security
// ---------------------------------------------------------------------------
test("4-tier event limits, pass consumption anti-replay, Intelligence gating, and Business teams", async () => {
  const seed = baseFixture();
  seed.users[0].freeEventsCreated = 2; // Alice already used 2 Free Launch events
  seed.users[0].teamMembers = []; // Start fresh for Business multi-organizer test
  seed.eventPasses = [
    {
      _id: "eventPasses_starter_1",
      userId: "users_alice",
      tier: "starter",
      amount: 29900,
      currency: "INR",
      razorpayOrderId: "order_starter_1",
      razorpayPaymentId: "pay_starter_1",
      status: "paid",
      paidAt: Date.now(),
      createdAt: Date.now(),
      updatedAt: Date.now(),
    },
    {
      _id: "eventPasses_pro_1",
      userId: "users_alice",
      tier: "professional",
      amount: 79900,
      currency: "INR",
      razorpayOrderId: "order_pro_1",
      razorpayPaymentId: "pay_pro_1",
      status: "paid",
      paidAt: Date.now(),
      createdAt: Date.now(),
      updatedAt: Date.now(),
    },
    {
      _id: "eventPasses_biz_1",
      userId: "users_alice",
      tier: "business",
      amount: 199900,
      currency: "INR",
      razorpayOrderId: "order_biz_1",
      razorpayPaymentId: "pay_biz_1",
      status: "paid",
      paidAt: Date.now(),
      createdAt: Date.now(),
      updatedAt: Date.now(),
    },
  ];
  const env = createMemoryConvexEnv(seed);
  const aliceCtx = env.makeCtx({ tokenIdentifier: "https://issuer.test|alice_sub" });
  const bobCtx = env.makeCtx({ tokenIdentifier: "https://issuer.test|bob_sub" });

  // After 2 Free Launch events are exhausted on an account with only a Starter event,
  // multiple organizers (team > 1) are strictly locked unless Business or Pro.
  const lockedTeamSeed = baseFixture();
  lockedTeamSeed.users[1].freeEventsCreated = 2;
  lockedTeamSeed.events.push({
    _id: "events_bob_starter",
    title: "Bob Starter Event",
    organizerId: "users_bob",
    eventTier: "starter",
    capacity: 250,
    startDate: Date.now() + 86400000,
    endDate: Date.now() + 90000000,
  });
  const lockedTeamEnv = createMemoryConvexEnv(lockedTeamSeed);
  const lockedBobCtx = lockedTeamEnv.makeCtx({ tokenIdentifier: "https://issuer.test|bob_sub" });
  await users.addTeamMember._handler(lockedBobCtx, { email: "b1@example.com", name: "B1" });
  await assert.rejects(
    () =>
      users.addTeamMember._handler(lockedBobCtx, { email: "b2@example.com", name: "B2" }),
    /Purchase a Business pass/
  );

  // Free Launch (0/2 used by Bob) unlocks up to 5 team members + all features!
  await users.addTeamMember._handler(bobCtx, { email: "bteam1@example.com", name: "BT1" });
  await users.addTeamMember._handler(bobCtx, { email: "bteam2@example.com", name: "BT2" });

  // Alice hit 2 Free Launch events -> creating another Free Launch event without a pass is rejected
  await assert.rejects(
    () =>
      events.createEvent._handler(aliceCtx, {
        title: "Third Free Event",
        description: "Should fail because Free Launch allows first 2 events only.",
        category: "tech",
        tags: ["tech"],
        startDate: Date.now() + 86400000,
        endDate: Date.now() + 90000000,
        timezone: "Asia/Kolkata",
        locationtype: "physical",
        city: "Noida",
        country: "India",
        capacity: 50,
        ticketType: "free",
        themeColor: "#1e3a8a",
      }),
    /Free Launch allows your first 2 events/
  );

  // Client cannot spoof eventTier="business" without a pass (strictly rejected)
  await assert.rejects(
    () =>
      events.createEvent._handler(bobCtx, {
        title: "Bob Spoof Attempt",
        description: "Testing server enforcement rejecting paid tier without verified pass.",
        category: "tech",
        tags: ["tech"],
        startDate: Date.now() + 86400000,
        endDate: Date.now() + 90000000,
        timezone: "Asia/Kolkata",
        locationtype: "physical",
        city: "Noida",
        country: "India",
        capacity: 500,
        ticketType: "free",
        themeColor: "#4c1d95",
        eventTier: "business",
      }),
    /verified event pass is required/
  );

  // Free Launch still caps attendee capacity at 50, while unlocking every feature (custom colors, multi-tickets, custom domain)!
  await assert.rejects(
    () =>
      events.createEvent._handler(bobCtx, {
        title: "Bob Over-Capacity Attempt",
        description: "Testing server enforcement rejecting capacity > 50 on Free Launch.",
        category: "tech",
        tags: ["tech"],
        startDate: Date.now() + 86400000,
        endDate: Date.now() + 90000000,
        timezone: "Asia/Kolkata",
        locationtype: "physical",
        city: "Noida",
        country: "India",
        capacity: 500,
        ticketType: "free",
        themeColor: "#1e3a8a",
      }),
    /supports up to 50 attendees/
  );

  const bobEventId = await events.createEvent._handler(bobCtx, {
    title: "Bob Full-Feature Free Launch Event",
    description: "Valid Free Launch event with custom branding, multiple ticket types, and custom domain unlocked.",
    category: "tech",
    tags: ["tech"],
    startDate: Date.now() + 86400000,
    endDate: Date.now() + 90000000,
    timezone: "Asia/Kolkata",
    locationtype: "physical",
    city: "Noida",
    country: "India",
    capacity: 50,
    ticketType: "paid",
    ticketPrice: 299,
    tickets: [
      { id: "f1", name: "Early Bird", price: 199, capacity: 25 },
      { id: "f2", name: "Regular", price: 299, capacity: 25 },
    ],
    customDomain: "events.bob.example",
    themeColor: "#4c1d95",
  });
  const createdBobEvent = env.tables.events.find((e) => e._id === bobEventId);
  assert.equal(createdBobEvent.eventTier, "free_launch");
  assert.equal(createdBobEvent.capacity, 50);
  assert.equal(createdBobEvent.themeColor, "#4c1d95");
  assert.equal(createdBobEvent.tickets.length, 2);

  // Free Launch event unlocks Event Intelligence & Proactive Alerts for engagement!
  const freeLaunchIntel = await intelligence.getEventIntelligence._handler(bobCtx, {
    eventId: bobEventId,
  });
  assert.ok(!freeLaunchIntel.locked && Boolean(freeLaunchIntel.summary));

  // Bob cannot consume Alice's paid Starter pass
  await assert.rejects(
    () =>
      events.createEvent._handler(bobCtx, {
        title: "Cross-user Pass Theft",
        description: "Trying to consume another user's paid pass.",
        category: "tech",
        tags: ["tech"],
        startDate: Date.now() + 86400000,
        endDate: Date.now() + 90000000,
        timezone: "Asia/Kolkata",
        locationtype: "physical",
        city: "Noida",
        country: "India",
        capacity: 150,
        ticketType: "free",
        themeColor: "#1e3a8a",
        eventPassId: "eventPasses_starter_1",
      }),
    /Unauthorized/
  );

  // Starter event rejects custom theme colors & capacity > 250, allows 250 capacity + multiple ticket tiers
  await assert.rejects(
    () =>
      events.createEvent._handler(aliceCtx, {
        title: "Starter Color Bypass Attempt",
        description: "Starter does not unlock custom branding colors.",
        category: "tech",
        tags: ["tech"],
        startDate: Date.now() + 86400000,
        endDate: Date.now() + 90000000,
        timezone: "Asia/Kolkata",
        locationtype: "physical",
        city: "Noida",
        country: "India",
        capacity: 250,
        ticketType: "paid",
        ticketPrice: 299,
        themeColor: "#4c1d95",
        eventPassId: "eventPasses_starter_1",
      }),
    /Custom theme colors/
  );

  const starterEventId = await events.createEvent._handler(aliceCtx, {
    title: "Starter Conference",
    description: "A starter event testing 250 capacity and multi-ticket tier support.",
    category: "tech",
    tags: ["tech"],
    startDate: Date.now() + 86400000,
    endDate: Date.now() + 90000000,
    timezone: "Asia/Kolkata",
    locationtype: "physical",
    city: "Noida",
    country: "India",
    capacity: 250,
    ticketType: "paid",
    ticketPrice: 299,
    tickets: [
      { id: "t1", name: "Regular", price: 299, capacity: 200 },
      { id: "t2", name: "VIP", price: 599, capacity: 50 },
    ],
    themeColor: "#1e3a8a",
    eventPassId: "eventPasses_starter_1",
  });
  const starterEvent = env.tables.events.find((e) => e._id === starterEventId);
  assert.equal(starterEvent.eventTier, "starter");
  assert.equal(starterEvent.capacity, 250);
  assert.equal(starterEvent.themeColor, "#1e3a8a");
  assert.equal(starterEvent.tickets.length, 2);

  // Starter pass replay fails (already consumed)
  await assert.rejects(
    () =>
      events.createEvent._handler(aliceCtx, {
        title: "Pass Replay Attempt",
        description: "Should fail because starter pass was already consumed.",
        category: "tech",
        tags: ["tech"],
        startDate: Date.now() + 86400000,
        endDate: Date.now() + 90000000,
        timezone: "Asia/Kolkata",
        locationtype: "physical",
        city: "Noida",
        country: "India",
        capacity: 100,
        ticketType: "free",
        themeColor: "#1e3a8a",
        eventPassId: "eventPasses_starter_1",
      }),
    /already been consumed/
  );

  // Starter event keeps Intelligence & Alerts locked
  const starterIntel = await intelligence.getEventIntelligence._handler(aliceCtx, {
    eventId: starterEventId,
  });
  assert.equal(starterIntel.locked, true);

  // Non-owner Bob cannot upgrade Alice's Starter event
  await assert.rejects(
    () =>
      events.upgradeEventWithPass._handler(bobCtx, {
        eventId: starterEventId,
        eventPassId: "eventPasses_pro_1",
      }),
    /Only the event owner/
  );

  // Alice upgrades Starter event -> Professional (unlocks 500 capacity limit & Intelligence!)
  const upgRes = await events.upgradeEventWithPass._handler(aliceCtx, {
    eventId: starterEventId,
    eventPassId: "eventPasses_pro_1",
  });
  assert.equal(upgRes.eventTier, "professional");
  const proIntel = await intelligence.getEventIntelligence._handler(aliceCtx, {
    eventId: starterEventId,
  });
  assert.ok(!proIntel.locked && Boolean(proIntel.summary));

  // Business event + 5 organizer team members unlocked for Alice
  const bizEventId = await events.createEvent._handler(aliceCtx, {
    title: "Business Enterprise Expo",
    description: "Enterprise event using Business ₹1,999 pass with 1000 capacity.",
    category: "business",
    tags: ["business"],
    startDate: Date.now() + 86400000,
    endDate: Date.now() + 90000000,
    timezone: "Asia/Kolkata",
    locationtype: "physical",
    city: "Bengaluru",
    country: "India",
    capacity: 1000,
    ticketType: "paid",
    ticketPrice: 999,
    themeColor: "#4c1d95",
    eventPassId: "eventPasses_biz_1",
  });
  assert.equal(env.tables.events.find((e) => e._id === bizEventId).eventTier, "business");
  assert.equal(env.tables.events.find((e) => e._id === bizEventId).capacity, 1000);

  for (let i = 1; i <= 5; i += 1) {
    await users.addTeamMember._handler(aliceCtx, {
      email: `org${i}@example.com`,
      name: `Organizer ${i}`,
    });
  }
  await assert.rejects(
    () =>
      users.addTeamMember._handler(aliceCtx, {
        email: "org6@example.com",
        name: "Organizer 6",
      }),
    /maximum 5 organizer team members/
  );

  // Deleting events never resets freeEventsCreated (prevents delete-and-recreate free-tier abuse!)
  const freeBeforeDel = env.tables.users.find((u) => u._id === "users_alice").freeEventsCreated;
  await events.deleteEvent._handler(aliceCtx, { eventId: bizEventId });
  assert.equal(
    env.tables.users.find((u) => u._id === "users_alice").freeEventsCreated,
    freeBeforeDel
  );
  await events.deleteEvent._handler(bobCtx, { eventId: bobEventId });
  assert.equal(env.tables.users.find((u) => u._id === "users_bob").freeEventsCreated, 1);
});

// ---------------------------------------------------------------------------
// 15. Razorpay Event Pass Orders, Timing-Safe Verification & Refund Webhooks
// ---------------------------------------------------------------------------
test("Razorpay Event Pass order creation, HMAC verification, and full-refund revocation", async () => {
  process.env.RAZORPAY_KEY_ID = "rzp_test_key";
  process.env.RAZORPAY_KEY_SECRET = "rzp_test_secret_12345";
  process.env.RAZORPAY_WEBHOOK_SECRET = "whsec_test_12345";

  const seed = baseFixture();
  const env = createMemoryConvexEnv(seed);
  const aliceCtx = env.makeCtx({ tokenIdentifier: "https://issuer.test|alice_sub" });
  const bobCtx = env.makeCtx({ tokenIdentifier: "https://issuer.test|bob_sub" });

  let createdOrderArgs = null;
  globalThis.__TEST_MOCKS__.razorpay = {
    orders: {
      create: async (args) => {
        createdOrderArgs = args;
        return {
          id: "order_srv_799",
          amount: args.amount,
          currency: args.currency,
          status: "created",
        };
      },
      fetch: async (orderId) => ({
        id: orderId,
        amount: 79900,
        currency: "INR",
        status: "paid",
      }),
    },
    payments: {
      fetch: async (payId) => ({
        id: payId,
        order_id: "order_srv_799",
        amount: 79900,
        currency: "INR",
        status: "captured",
        method: "upi",
      }),
    },
  };

  // Server-enforced order amount for Professional tier (79900 paise = ₹799)
  const orderRes = await paymentEventOrders.createEventPassOrder._handler(aliceCtx, {
    tier: "professional",
    userEmail: "alice@example.com",
    userName: "Alice Organizer",
  });
  assert.equal(createdOrderArgs.amount, 79900);
  assert.equal(orderRes.amount, 79900);
  assert.equal(orderRes.orderId, "order_srv_799");

  const validSig = crypto
    .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
    .update("order_srv_799|pay_srv_799")
    .digest("hex");

  // Bad signature rejected
  await assert.rejects(
    () =>
      paymentEventOrders.verifyEventPassPayment._handler(aliceCtx, {
        razorpayOrderId: "order_srv_799",
        razorpayPaymentId: "pay_srv_799",
        razorpaySignature: "0".repeat(64),
      }),
    /Invalid Razorpay payment signature/
  );

  // Cross-user verification rejected
  await assert.rejects(
    () =>
      paymentEventOrders.verifyEventPassPayment._handler(bobCtx, {
        razorpayOrderId: "order_srv_799",
        razorpayPaymentId: "pay_srv_799",
        razorpaySignature: validSig,
      }),
    /Unauthorized/
  );

  // Valid signature activates pass and inserts per-event payment record
  const verified = await paymentEventOrders.verifyEventPassPayment._handler(aliceCtx, {
    razorpayOrderId: "order_srv_799",
    razorpayPaymentId: "pay_srv_799",
    razorpaySignature: validSig,
  });
  assert.equal(verified.success, true);
  assert.equal(verified.tier, "professional");

  const available = await paymentMutations.getAvailableEventPasses._handler(aliceCtx, {});
  assert.equal(available.length, 1);
  assert.equal(available[0].status, "paid");

  // Webhook full refund revokes the pass cleanly
  const refundPayload = JSON.stringify({
    id: "evt_refund_pass_1",
    event: "refund.processed",
    payload: {
      refund: {
        entity: {
          id: "rfnd_1",
          payment_id: "pay_srv_799",
          amount: 79900,
          created_at: Math.floor(Date.now() / 1000),
        },
      },
    },
  });
  const whSig = crypto
    .createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET)
    .update(refundPayload)
    .digest("hex");

  const whRes = await paymentWebhooks.processWebhookEvent._handler(aliceCtx, {
    rawBody: refundPayload,
    signature: whSig,
  });
  assert.equal(whRes.status, "processed_successfully");

  const afterRefundPasses = await paymentMutations.getAvailableEventPasses._handler(aliceCtx, {});
  assert.equal(afterRefundPasses.length, 0);
  const refundedPass = env.tables.eventPasses.find((p) => p.razorpayOrderId === "order_srv_799");
  assert.equal(refundedPass.status, "refunded");
});

// ---------------------------------------------------------------------------
// 16. API Routes: Per-Event Tier Entitlements on AI Copilot & Marketing AI
// ---------------------------------------------------------------------------
test("API routes unlock AI Copilot & full Marketing AI for Professional/Business events only", async () => {
  const prevConvexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;
  process.env.NEXT_PUBLIC_CONVEX_URL = "https://mock-convex.local";
  globalThis.__TEST_MOCKS__.clerkAuth = async () => ({
    userId: `user_tier_api_${Date.now()}`,
    getToken: async () => "convex_jwt",
  });
  globalThis.__TEST_MOCKS__.getUserPlanServer = async () => "free";
  globalThis.__TEST_MOCKS__.generateTextWithAI = async () => ({
    text: "Mock AI marketing/copilot response.",
    provider: "mock",
  });

  // Starter event -> 403 on AI Copilot and 403 on locked Marketing AI formats
  globalThis.__TEST_MOCKS__.convexHttpQuery = async (fnRef) => {
    const name = getFunctionName(fnRef);
    if (name === "dashboard:getEventDashboard") {
      return {
        event: {
          _id: "events_starter",
          title: "Starter Event",
          category: "tech",
          eventTier: "starter",
          capacity: 250,
          ticketType: "free",
          ticketPrice: 0,
        },
        stats: { totalRegistrations: 20, checkedInCount: 5, pendingCount: 15, capacity: 250 },
      };
    }
    return { locked: true };
  };

  const copilotStarterRes = await aiCopilotPost(
    new Request("http://localhost/api/ai-copilot", {
      method: "POST",
      body: JSON.stringify({ prompt: "Analyze arrivals", eventId: "events_starter" }),
    })
  );
  assert.equal(copilotStarterRes.status, 403);

  const mktStarterRes = await marketingAiPost(
    new Request("http://localhost/api/marketing-ai", {
      method: "POST",
      body: JSON.stringify({
        formatType: "email_announcement",
        eventContext: { _id: "events_starter", title: "Starter Event" },
      }),
    })
  );
  assert.equal(mktStarterRes.status, 403);

  // Professional event -> 200 on both AI Copilot and full Marketing AI formats
  globalThis.__TEST_MOCKS__.convexHttpQuery = async (fnRef) => {
    const name = getFunctionName(fnRef);
    if (name === "dashboard:getEventDashboard") {
      return {
        event: {
          _id: "events_pro",
          title: "Professional Event",
          category: "tech",
          eventTier: "professional",
          capacity: 500,
          ticketType: "paid",
          ticketPrice: 499,
        },
        stats: { totalRegistrations: 120, checkedInCount: 80, pendingCount: 40, capacity: 500 },
      };
    }
    return { locked: false, gateMetrics: [], alerts: [], summary: {}, registrationTrends: {} };
  };

  const copilotProRes = await aiCopilotPost(
    new Request("http://localhost/api/ai-copilot", {
      method: "POST",
      body: JSON.stringify({ prompt: "How is attendance looking?", eventId: "events_pro" }),
    })
  );
  assert.equal(copilotProRes.status, 200);

  const mktProRes = await marketingAiPost(
    new Request("http://localhost/api/marketing-ai", {
      method: "POST",
      body: JSON.stringify({
        formatType: "email_announcement",
        eventContext: { _id: "events_pro", title: "Professional Event" },
      }),
    })
  );
  assert.equal(mktProRes.status, 200);

  process.env.NEXT_PUBLIC_CONVEX_URL = prevConvexUrl;
});

// ---------------------------------------------------------------------------
// 17. Entitlements Helpers, Site Config, Event Order Edge Cases & Webhooks
// ---------------------------------------------------------------------------
test("Entitlements helpers, Event Order error checks, and per-event order webhooks behave safely", async () => {
  // 1. Verify SITE_CONFIG & all lib/entitlements.js helpers
  assert.equal(SITE_CONFIG.freeEventLimit, 2);
  assert.equal(SITE_CONFIG.starterPriceInr, 299);
  assert.equal(SITE_CONFIG.professionalPriceInr, 799);
  assert.equal(SITE_CONFIG.businessPriceInr, 1999);

  assert.equal(entitlements.getTierConfig("unknown").id, "free_launch");
  assert.equal(entitlements.getPlanLimits({ plan: "pro" }).attendeeLimit, 1000);
  assert.equal(entitlements.getPlanLimits({ plan: "free" }).attendeeLimit, 50);
  assert.equal(entitlements.canCreateEvent({ plan: "free", freeEventsCreated: 2 }).allowed, false);
  assert.equal(entitlements.canCreateEvent({ plan: "free", freeEventsCreated: 1 }).allowed, true);
  assert.equal(entitlements.canCreateEvent({ plan: "pro" }).allowed, true);
  assert.equal(entitlements.canRegisterAttendee("pro", 999, 1000).allowed, true);
  assert.equal(entitlements.canRegisterAttendee({ plan: "free" }, 250, 250, "starter").allowed, false);
  assert.equal(entitlements.canRegisterAttendee("free", 5, 50, "free_launch").allowed, true);
  assert.equal(entitlements.tierHasMultipleOrganizers("free_launch"), true);
  assert.equal(entitlements.tierHasMultipleOrganizers("business"), true);
  assert.equal(entitlements.tierHasMultipleOrganizers("professional"), false);
  assert.equal(entitlements.canUseAICopilot({ plan: "free" }, { eventTier: "free_launch" }), true);
  assert.equal(entitlements.canUseAICopilot({ plan: "free" }, { eventTier: "starter" }), false);
  assert.equal(entitlements.canUseAICopilot({ plan: "free" }, { eventTier: "professional" }), true);
  assert.equal(entitlements.canUseFullMarketingAI({ plan: "free" }, { eventTier: "starter" }), false);
  assert.equal(entitlements.canUseAdvancedAnalytics({ plan: "free" }, { eventTier: "business" }), true);
  assert.equal(entitlements.canUseCustomBranding({ plan: "free" }, { eventTier: "professional" }), true);
  assert.equal(entitlements.canCreateMultipleTicketTypes({ plan: "free" }, { eventTier: "starter" }), true);
  assert.equal(entitlements.canGenerateCertificates({ plan: "free" }, { eventTier: "professional" }), true);
  assert.equal(entitlements.canUseCustomDomain({ plan: "free" }, { eventTier: "business" }), true);
  assert.equal(entitlements.canRemovePlatformBranding({ plan: "free" }, { eventTier: "starter" }), false);
  assert.equal(entitlements.getTeamMemberLimit({ plan: "free" }, true), 5);
  assert.equal(entitlements.getTeamMemberLimit({ plan: "free" }, false), 1);

  // 2. Event Orders failure guards (missing credentials, unauthenticated, bad amount, failed status)
  process.env.RAZORPAY_KEY_ID = "rzp_test_key";
  process.env.RAZORPAY_KEY_SECRET = "rzp_test_secret_12345";
  process.env.RAZORPAY_WEBHOOK_SECRET = "whsec_test_12345";

  const seed = baseFixture();
  seed.eventPasses = [
    {
      _id: "eventPasses_created_299",
      userId: "users_alice",
      tier: "starter",
      amount: 29900,
      currency: "INR",
      razorpayOrderId: "order_webhook_299",
      status: "created",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    },
    {
      _id: "eventPasses_consumed_799",
      userId: "users_alice",
      tier: "professional",
      amount: 79900,
      currency: "INR",
      razorpayOrderId: "order_consumed_799",
      razorpayPaymentId: "pay_consumed_799",
      consumedByEventId: "events_1",
      status: "consumed",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    },
  ];
  seed.events[0].eventTier = "professional";
  seed.events[0].eventPassId = "eventPasses_consumed_799";
  seed.payments = [
    {
      _id: "payments_consumed_799",
      userId: "users_alice",
      plan: "professional",
      billingCycle: "per_event",
      amount: 799,
      currency: "INR",
      status: "succeeded",
      paymentProvider: "razorpay",
      paymentType: "event_pass",
      providerPaymentId: "pay_consumed_799",
      providerOrderId: "order_consumed_799",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    },
  ];

  const env = createMemoryConvexEnv(seed);
  const aliceCtx = env.makeCtx({ tokenIdentifier: "https://issuer.test|alice_sub" });
  const unauthCtx = env.makeCtx(null);

  await assert.rejects(
    () => paymentEventOrders.createEventPassOrder._handler(unauthCtx, { tier: "starter" }),
    /Authentication required/
  );
  await assert.rejects(
    () => paymentEventOrders.createEventPassOrder._handler(aliceCtx, { tier: "invalid" }),
    /Unsupported event plan tier requested/
  );

  // Payment mismatch in Razorpay orders/payments API
  globalThis.__TEST_MOCKS__.razorpay = {
    orders: {
      create: async ({ amount, currency }) => ({ id: "order_mismatch", amount, currency }),
      fetch: async () => ({ id: "order_webhook_299", amount: 100, currency: "INR", status: "paid" }),
    },
    payments: {
      fetch: async () => ({ id: "pay_bad", status: "captured", amount: 29900, currency: "INR" }),
    },
  };

  const mismatchSig = crypto
    .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
    .update("order_webhook_299|pay_bad")
    .digest("hex");

  await assert.rejects(
    () =>
      paymentEventOrders.verifyEventPassPayment._handler(aliceCtx, {
        razorpayOrderId: "order_webhook_299",
        razorpayPaymentId: "pay_bad",
        razorpaySignature: mismatchSig,
      }),
    /Order amount or currency/
  );

  // Payment failed status rejected
  globalThis.__TEST_MOCKS__.razorpay = {
    orders: {
      fetch: async () => ({ id: "order_webhook_299", amount: 29900, currency: "INR", status: "attempted" }),
    },
    payments: {
      fetch: async () => ({
        id: "pay_bad",
        order_id: "order_webhook_299",
        status: "failed",
        amount: 29900,
        currency: "INR",
      }),
    },
  };
  await assert.rejects(
    () =>
      paymentEventOrders.verifyEventPassPayment._handler(aliceCtx, {
        razorpayOrderId: "order_webhook_299",
        razorpayPaymentId: "pay_bad",
        razorpaySignature: mismatchSig,
      }),
    /Payment is not confirmed/
  );

  // 3. Webhooks: payment.captured & order.paid reconcile per-event passes; refund downgrades consumed event
  const capPayload = JSON.stringify({
    id: "evt_cap_order_299",
    event: "payment.captured",
    payload: {
      payment: {
        entity: {
          id: "pay_wh_299",
          order_id: "order_webhook_299",
          amount: 29900,
          currency: "INR",
          method: "upi",
          created_at: Math.floor(Date.now() / 1000),
        },
      },
    },
  });
  const capSig = crypto
    .createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET)
    .update(capPayload)
    .digest("hex");
  const capRes = await paymentWebhooks.processWebhookEvent._handler(aliceCtx, {
    rawBody: capPayload,
    signature: capSig,
  });
  assert.equal(capRes.status, "processed_successfully");
  assert.equal(env.tables.eventPasses.find((p) => p.razorpayOrderId === "order_webhook_299").status, "paid");

  const orderPaidPayload = JSON.stringify({
    id: "evt_order_paid_299",
    event: "order.paid",
    payload: {
      order: { entity: { id: "order_webhook_299", amount_paid: 29900, currency: "INR" } },
      payment: { entity: { id: "pay_wh_299", order_id: "order_webhook_299", method: "upi" } },
    },
  });
  const orderPaidSig = crypto
    .createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET)
    .update(orderPaidPayload)
    .digest("hex");
  const orderPaidRes = await paymentWebhooks.processWebhookEvent._handler(aliceCtx, {
    rawBody: orderPaidPayload,
    signature: orderPaidSig,
  });
  assert.equal(orderPaidRes.status, "processed_successfully");

  // Refund webhook for consumed pass downgrades events_1 back to free_launch!
  const consumedRefundPayload = JSON.stringify({
    id: "evt_refund_consumed_799",
    event: "refund.processed",
    payload: {
      refund: {
        entity: { id: "rfnd_c1", payment_id: "pay_consumed_799", amount: 79900 },
      },
    },
  });
  const consumedRefundSig = crypto
    .createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET)
    .update(consumedRefundPayload)
    .digest("hex");
  await paymentWebhooks.processWebhookEvent._handler(aliceCtx, {
    rawBody: consumedRefundPayload,
    signature: consumedRefundSig,
  });
  assert.equal(env.tables.eventPasses.find((p) => p._id === "eventPasses_consumed_799").status, "refunded");
  assert.equal(env.tables.events.find((e) => e._id === "events_1").eventTier, "free_launch");
});

// ---------------------------------------------------------------------------
// 18. Deep Branch Coverage: eventOrders, mutations, webhooks & registrations
// ---------------------------------------------------------------------------
test("Deep security & branch checks across eventOrders, mutations, webhooks, and tier registrations", async () => {
  const prevId = process.env.RAZORPAY_KEY_ID;
  const prevPubId = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;
  const prevSecret = process.env.RAZORPAY_KEY_SECRET;
  process.env.RAZORPAY_WEBHOOK_SECRET = "whsec_test_deep";

  const seed = baseFixture();
  seed.events.push({
    _id: "events_starter_reg",
    title: "Starter Registration Cap",
    organizerId: "users_alice",
    eventTier: "starter",
    capacity: 300,
    registrationCount: 250, // At Starter 250 cap despite capacity: 300
    ticketType: "free",
    startDate: Date.now() + 86400000,
    endDate: Date.now() + 90000000,
  });
  seed.eventPasses = [
    {
      _id: "pass_paid_1",
      userId: "users_alice",
      tier: "starter",
      amount: 299,
      currency: "INR",
      razorpayOrderId: "order_paid_1",
      razorpayPaymentId: "pay_paid_1",
      status: "paid",
      paidAt: Date.now() - 1000,
      createdAt: Date.now() - 2000,
      updatedAt: Date.now(),
    },
    {
      _id: "pass_consumed_x",
      userId: "users_alice",
      tier: "professional",
      amount: 799,
      currency: "INR",
      razorpayOrderId: "order_cons_x",
      consumedByEventId: "events_1",
      status: "consumed",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    },
    {
      _id: "pass_refunded_x",
      userId: "users_alice",
      tier: "starter",
      amount: 299,
      currency: "INR",
      razorpayOrderId: "order_ref_x",
      status: "refunded",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    },
    {
      _id: "pass_created_299",
      userId: "users_alice",
      tier: "starter",
      amount: 299,
      currency: "INR",
      razorpayOrderId: "order_cr_299",
      status: "created",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    },
  ];
  seed.payments = [
    {
      _id: "pay_rec_1",
      userId: "users_alice",
      plan: "starter",
      billingCycle: "per_event",
      amount: 299,
      currency: "INR",
      status: "succeeded",
      paymentProvider: "razorpay",
      paymentType: "per_event",
      providerPaymentId: "pay_paid_1",
      providerOrderId: "order_paid_1",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    },
    {
      _id: "pay_rec_bob",
      userId: "users_bob",
      plan: "starter",
      billingCycle: "per_event",
      amount: 299,
      currency: "INR",
      status: "refunded",
      paymentProvider: "razorpay",
      paymentType: "per_event",
      providerPaymentId: "pay_bob_x",
      providerOrderId: "order_other_bob",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    },
  ];

  const env = createMemoryConvexEnv(seed);
  const aliceCtx = env.makeCtx({ tokenIdentifier: "https://issuer.test|alice_sub" });
  const unauthCtx = env.makeCtx(null);
  const newUserCtx = env.makeCtx({
    tokenIdentifier: "https://issuer.test|brand_new_sub",
    email: "newbie@example.com",
    name: "Newbie User",
  });

  // Missing Razorpay env fails cleanly
  delete process.env.RAZORPAY_KEY_ID;
  delete process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;
  delete process.env.RAZORPAY_KEY_SECRET;
  await assert.rejects(
    () => paymentEventOrders.createEventPassOrder._handler(aliceCtx, { tier: "starter" }),
    /credentials are not configured/
  );

  process.env.RAZORPAY_KEY_ID = "rzp_test_deep";
  process.env.RAZORPAY_KEY_SECRET = "rzp_secret_deep";

  // Auto-provision user in createEventPassOrder when user does not exist yet
  globalThis.__TEST_MOCKS__.razorpay = {
    orders: {
      create: async () => ({ id: "order_newbie_1", amount: 29900, currency: "INR" }),
      fetch: async () => ({ id: "order_cr_299", amount: 29900, currency: "INR", status: "paid" }),
    },
    payments: {
      fetch: async () => ({ id: "pay_ok", status: "captured", amount: 29900, currency: "INR" }),
    },
  };
  const newbieOrder = await paymentEventOrders.createEventPassOrder._handler(newUserCtx, {
    tier: "starter",
  });
  assert.equal(newbieOrder.orderId, "order_newbie_1");

  // Razorpay orders.create missing .id rejects
  globalThis.__TEST_MOCKS__.razorpay.orders.create = async () => ({});
  await assert.rejects(
    () => paymentEventOrders.createEventPassOrder._handler(aliceCtx, { tier: "starter" }),
    /Failed to create payment order/
  );

  // verifyEventPassPayment guards: unauth, consumed, refunded, idempotent alreadyVerified, replay conflicts
  await assert.rejects(
    () =>
      paymentEventOrders.verifyEventPassPayment._handler(unauthCtx, {
        razorpayOrderId: "order_paid_1",
        razorpayPaymentId: "pay_1",
        razorpaySignature: "abc",
      }),
    /Authentication required/
  );
  await assert.rejects(
    () =>
      paymentEventOrders.verifyEventPassPayment._handler(aliceCtx, {
        razorpayOrderId: "order_cons_x",
        razorpayPaymentId: "pay_1",
        razorpaySignature: "abc",
      }),
    /already been used/
  );
  await assert.rejects(
    () =>
      paymentEventOrders.verifyEventPassPayment._handler(aliceCtx, {
        razorpayOrderId: "order_ref_x",
        razorpayPaymentId: "pay_1",
        razorpaySignature: "abc",
      }),
    /cannot be activated/
  );

  // Already verified idempotent replay returns early without external API calls
  const replay = await paymentEventOrders.verifyEventPassPayment._handler(aliceCtx, {
    razorpayOrderId: "order_paid_1",
    razorpayPaymentId: "pay_paid_1",
    razorpaySignature: "ignored_for_idempotent_replay",
  });
  assert.equal(replay.alreadyVerified, true);

  // Cross-user existingPayment ID rejected
  await assert.rejects(
    () =>
      paymentEventOrders.verifyEventPassPayment._handler(aliceCtx, {
        razorpayOrderId: "order_cr_299",
        razorpayPaymentId: "pay_bob_x",
        razorpaySignature: "sig",
      }),
    /belongs to another account/
  );

  // Order ownership note mismatch + refund_status + payment currency/amount/order_id mismatches
  const validSig = crypto
    .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
    .update("order_cr_299|pay_mismatch_x")
    .digest("hex");

  globalThis.__TEST_MOCKS__.razorpay = {
    orders: {
      fetch: async () => ({
        id: "order_cr_299",
        amount: 29900,
        currency: "INR",
        notes: { userId: "users_bob" },
      }),
    },
    payments: { fetch: async () => ({}) },
  };
  await assert.rejects(
    () =>
      paymentEventOrders.verifyEventPassPayment._handler(aliceCtx, {
        razorpayOrderId: "order_cr_299",
        razorpayPaymentId: "pay_mismatch_x",
        razorpaySignature: validSig,
      }),
    /Order ownership mismatch/
  );

  globalThis.__TEST_MOCKS__.razorpay = {
    orders: { fetch: async () => ({ id: "order_cr_299", amount: 29900, currency: "INR" }) },
    payments: {
      fetch: async () => ({
        id: "pay_mismatch_x",
        status: "captured",
        amount: 29900,
        currency: "INR",
        refund_status: "full",
      }),
    },
  };
  await assert.rejects(
    () =>
      paymentEventOrders.verifyEventPassPayment._handler(aliceCtx, {
        razorpayOrderId: "order_cr_299",
        razorpayPaymentId: "pay_mismatch_x",
        razorpaySignature: validSig,
      }),
    /Refunded payments cannot activate/
  );

  globalThis.__TEST_MOCKS__.razorpay.payments.fetch = async () => ({
    id: "pay_mismatch_x",
    status: "captured",
    amount: 29900,
    currency: "USD",
  });
  await assert.rejects(
    () =>
      paymentEventOrders.verifyEventPassPayment._handler(aliceCtx, {
        razorpayOrderId: "order_cr_299",
        razorpayPaymentId: "pay_mismatch_x",
        razorpaySignature: validSig,
      }),
    /Invalid payment currency/
  );

  globalThis.__TEST_MOCKS__.razorpay.payments.fetch = async () => ({
    id: "pay_mismatch_x",
    status: "captured",
    amount: 100,
    currency: "INR",
  });
  await assert.rejects(
    () =>
      paymentEventOrders.verifyEventPassPayment._handler(aliceCtx, {
        razorpayOrderId: "order_cr_299",
        razorpayPaymentId: "pay_mismatch_x",
        razorpaySignature: validSig,
      }),
    /Payment amount does not match/
  );

  globalThis.__TEST_MOCKS__.razorpay.payments.fetch = async () => ({
    id: "pay_mismatch_x",
    status: "captured",
    amount: 29900,
    currency: "INR",
    order_id: "order_different",
  });
  await assert.rejects(
    () =>
      paymentEventOrders.verifyEventPassPayment._handler(aliceCtx, {
        razorpayOrderId: "order_cr_299",
        razorpayPaymentId: "pay_mismatch_x",
        razorpaySignature: validSig,
      }),
    /does not belong to the expected Razorpay order/
  );

  // Mutations coverage: unauthenticated passes, duplicate save, markEventPassPaid guards, revoke missing
  assert.deepEqual(await paymentMutations.getAvailableEventPasses._handler(unauthCtx, {}), []);
  const dupId = await paymentMutations.saveNewEventPassOrder._handler(aliceCtx, {
    userId: "users_alice",
    tier: "starter",
    amount: 299,
    currency: "INR",
    razorpayOrderId: "order_cr_299",
  });
  assert.equal(dupId, "pass_created_299");
  await assert.rejects(
    () => paymentMutations.markEventPassPaid._handler(aliceCtx, { passId: "pass_consumed_x", razorpayPaymentId: "p" }),
    /already been consumed/
  );
  await assert.rejects(
    () => paymentMutations.markEventPassPaid._handler(aliceCtx, { passId: "pass_refunded_x", razorpayPaymentId: "p" }),
    /Refunded event pass/
  );
  const notFoundRevoke = await paymentMutations.revokeEventPassByOrderIdInternal._handler(aliceCtx, {
    razorpayOrderId: "order_nonexistent",
  });
  assert.equal(notFoundRevoke.success, false);

  // Webhook ignore branches: payment.captured missing id / unknown order; order.paid missing / unknown order
  for (const [eid, evt, payload] of [
    ["evt_ign_1", "payment.captured", { payment: { entity: {} } }],
    ["evt_ign_2", "payment.captured", { payment: { entity: { id: "px1", order_id: "ord_unknown" } } }],
    ["evt_ign_3", "payment.captured", { payment: { entity: { id: "px2" } } }],
    ["evt_ign_4", "order.paid", {}],
    ["evt_ign_5", "order.paid", { order: { entity: { id: "ord_unknown" } } }],
  ]) {
    const raw = JSON.stringify({ id: eid, event: evt, payload });
    const sig = crypto.createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET).update(raw).digest("hex");
    const r = await paymentWebhooks.processWebhookEvent._handler(aliceCtx, { rawBody: raw, signature: sig });
    assert.ok(r.status.startsWith("ignored_"));
  }

  // Registrations tier cap enforced cleanly on Starter (max 250 despite event.capacity 300)
  await assert.rejects(
    () =>
      registrations.registerForEvent._handler(aliceCtx, {
        eventId: "events_starter_reg",
        attendeeName: "Late Guest",
        attendeeEmail: "late@example.com",
      }),
    /250 attendees/
  );

  process.env.RAZORPAY_KEY_ID = prevId;
  process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID = prevPubId;
  process.env.RAZORPAY_KEY_SECRET = prevSecret;
});
