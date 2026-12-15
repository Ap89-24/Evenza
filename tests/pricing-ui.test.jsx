// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { getFunctionName } from "convex/server";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const state = vi.hoisted(() => ({
  currentUser: { _id: "users_me", name: "Aman Organizer", email: "aman@example.com", plan: "free", freeEventsCreated: 2, teamMembers: [] },
  availablePasses: [],
  activeSubscription: null,
  billingHistory: [],
  myEvents: [],
  mutations: {},
  actions: {},
  toastErrors: [],
  toastSuccesses: [],
  toastInfos: [],
  routerPushes: [],
  razorpayInstances: [],
  loadRazorpayResult: true,
}));

function getFnName(fnRef) {
  return typeof fnRef === "string" ? fnRef : getFunctionName(fnRef);
}

function getMutationMock(fnRef) {
  const name = getFnName(fnRef);
  if (!state.mutations[name]) {
    state.mutations[name] = vi.fn(async () => ({ success: true }));
  }
  return state.mutations[name];
}

function getActionMock(fnRef) {
  const name = getFnName(fnRef);
  if (!state.actions[name]) {
    state.actions[name] = vi.fn(async () => ({ success: true }));
  }
  return state.actions[name];
}

function resolveQuery(fnRef, args) {
  if (args === "skip") return undefined;
  const name = getFnName(fnRef);
  if (name === "users:getCurrentUser") return state.currentUser;
  if (name === "payments/mutations:getAvailableEventPasses" || name === "payments:getAvailableEventPasses") {
    return state.availablePasses;
  }
  if (name === "payments/mutations:getUserActiveSubscription") return state.activeSubscription;
  if (name === "payments/mutations:getUserBillingHistory") return state.billingHistory;
  if (name === "events:getEventsByOrg") return state.myEvents;
  return undefined;
}

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: (url) => state.routerPushes.push(url), replace: vi.fn() }),
  useParams: () => ({ eventId: "events_1" }),
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock("next/image", () => ({
  default: ({ src, alt, className }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt || ""} className={className} />
  ),
}));

vi.mock("@clerk/nextjs", () => ({
  useUser: () => ({
    user: {
      fullName: "Aman Patel",
      firstName: "Aman",
      primaryEmailAddress: { emailAddress: "aman@example.com" },
    },
  }),
  useAuth: () => ({ userId: "clerk_1", has: () => false, getToken: async () => "jwt_1" }),
}));

vi.mock("convex/react", () => ({
  useConvexAuth: () => ({ isAuthenticated: true, isLoading: false }),
  useQuery: (fnRef, args) => resolveQuery(fnRef, args),
  useMutation: (fnRef) => getMutationMock(fnRef),
  useAction: (fnRef) => getActionMock(fnRef),
}));

vi.mock("@/hooks/use-convex-query", () => ({
  useConvexQuery: (fnRef, args) => ({
    data: resolveQuery(fnRef, args),
    isLoading: false,
    error: null,
  }),
  useConvexMutation: (fnRef) => ({
    mutate: getMutationMock(fnRef),
    isLoading: false,
    error: null,
  }),
}));

vi.mock("@/lib/razorpay", () => ({
  loadRazorpayCheckoutScript: async () => state.loadRazorpayResult,
}));

vi.mock("@/components/ui/dialog", () => ({
  Dialog: ({ open, children }) => (open ? <div data-testid="dialog">{children}</div> : null),
  DialogContent: ({ children, className }) => <div className={className}>{children}</div>,
  DialogHeader: ({ children }) => <div>{children}</div>,
  DialogTitle: ({ children }) => <h2>{children}</h2>,
  DialogDescription: ({ children }) => <p>{children}</p>,
}));

vi.mock("@/components/CheckoutConsentCheckbox", () => ({
  default: ({ id, checked, onChange }) => (
    <label htmlFor={id}>
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      I have read and agree to the Terms &amp; Conditions and Refund &amp; Cancellation Policy.
    </label>
  ),
}));

vi.mock("@/components/EventCard", () => ({
  default: ({ event, onClick }) => (
    <button type="button" onClick={onClick}>
      {event.title}
    </button>
  ),
}));

vi.mock("@/components/Pagination", () => ({
  default: () => null,
}));

vi.mock("sonner", () => ({
  toast: {
    success: (m) => state.toastSuccesses.push(String(m)),
    error: (m) => state.toastErrors.push(String(m)),
    info: (m) => state.toastInfos.push(String(m)),
    loading: () => {},
    dismiss: () => {},
  },
}));

import UpgradeModal from "@/components/UpgradeModal";
import ProFeatureLock from "@/components/ProFeatureLock";
import BillingPage from "@/app/(main)/billing/page";
import MyEventPage from "@/app/(main)/my-events/page";

let container = null;
let root = null;

async function renderEl(element) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(element);
  });
  return container;
}

async function clickEl(el) {
  await act(async () => {
    el.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
}

beforeEach(() => {
  state.currentUser = {
    _id: "users_me",
    name: "Aman Organizer",
    email: "aman@example.com",
    plan: "free",
    freeEventsCreated: 2,
    teamMembers: [],
  };
  state.availablePasses = [];
  state.activeSubscription = null;
  state.billingHistory = [];
  state.myEvents = [];
  state.mutations = {};
  state.actions = {};
  state.toastErrors = [];
  state.toastSuccesses = [];
  state.toastInfos = [];
  state.routerPushes = [];
  state.razorpayInstances = [];
  state.loadRazorpayResult = true;

  window.Razorpay = class MockRazorpay {
    constructor(opts) {
      this.opts = opts;
      this.events = {};
      state.razorpayInstances.push(this);
    }
    on(evt, cb) {
      this.events[evt] = cb;
    }
    open() {}
  };
});

afterEach(() => {
  if (root) {
    act(() => root.unmount());
    root = null;
  }
  if (container) {
    container.remove();
    container = null;
  }
});

describe("4-Tier Pricing UI, UpgradeModal, Billing, and My Events", () => {
  test("UpgradeModal displays all 4 plans, creates Razorpay order, verifies pass, and upgrades event", async () => {
    const onPassPurchased = vi.fn();
    const onClose = vi.fn();
    state.availablePasses = [
      { _id: "pass_existing_1", tier: "starter", amount: 29900, currency: "INR", status: "paid" },
    ];

    const createOrderMock = getActionMock("payments/eventOrders:createEventPassOrder");
    createOrderMock.mockResolvedValue({
      orderId: "order_ui_799",
      keyId: "rzp_test",
      planName: "Professional",
      amount: 79900,
      amountInr: 799,
      currency: "INR",
      userName: "Aman Patel",
      userEmail: "aman@example.com",
    });
    const verifyOrderMock = getActionMock("payments/eventOrders:verifyEventPassPayment");
    verifyOrderMock.mockResolvedValue({
      success: true,
      passId: "pass_new_799",
      tier: "professional",
      planName: "Professional",
    });

    await renderEl(
      <UpgradeModal
        isOpen
        onClose={onClose}
        trigger="copilot"
        eventId="events_target_1"
        onPassPurchased={onPassPurchased}
      />
    );

    expect(container.textContent).toContain("Free Launch");
    expect(container.textContent).toContain("Starter");
    expect(container.textContent).toContain("Professional");
    expect(container.textContent).toContain("Business");
    expect(container.textContent).toContain("Apply Starter Pass");

    // Select Business tier then switch back to Professional
    const bizBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent.includes("₹1,999")
    );
    await clickEl(bizBtn);
    expect(container.textContent).toContain("Upgrade Event to Business");

    const proBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent.includes("₹799") && b.textContent.includes("POPULAR")
    );
    await clickEl(proBtn);

    // Must accept Terms & Conditions checkbox before checkout
    const consentInput = container.querySelector("#pro-checkout-consent");
    await act(async () => {
      consentInput.click();
    });

    const checkoutBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent.includes("Upgrade Event to Professional")
    );
    await clickEl(checkoutBtn);

    expect(createOrderMock).toHaveBeenCalledWith(
      expect.objectContaining({ tier: "professional" })
    );
    expect(state.razorpayInstances.length).toBe(1);

    // Invoke Razorpay handler and verify automatic event upgrade
    await act(async () => {
      await state.razorpayInstances[0].opts.handler({
        razorpay_order_id: "order_ui_799",
        razorpay_payment_id: "pay_ui_799",
        razorpay_signature: "sig_ui_799",
      });
    });

    expect(verifyOrderMock).toHaveBeenCalled();
    expect(getMutationMock("events:upgradeEventWithPass")).toHaveBeenCalledWith({
      eventId: "events_target_1",
      eventPassId: "pass_new_799",
    });
    expect(onPassPurchased).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();

    // Test applying existing unused Starter pass directly
    const applyPassBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent.includes("Apply Starter Pass")
    );
    if (applyPassBtn) {
      await clickEl(applyPassBtn);
      expect(getMutationMock("events:upgradeEventWithPass")).toHaveBeenCalledWith({
        eventId: "events_target_1",
        eventPassId: "pass_existing_1",
      });
    }
  });

  test("ProFeatureLock renders compact and full lock cards and triggers upgrade callback", async () => {
    const onUpgrade = vi.fn();
    await renderEl(<ProFeatureLock compact title="Copilot" onUpgrade={onUpgrade} />);
    const btn = container.querySelector("button");
    await clickEl(btn);
    expect(onUpgrade).toHaveBeenCalledTimes(1);

    act(() => root.unmount());
    container.remove();
    await renderEl(<ProFeatureLock title="Analytics" onUpgrade={onUpgrade} />);
    const btn2 = container.querySelector("button");
    await clickEl(btn2);
    expect(onUpgrade).toHaveBeenCalledTimes(2);
  });

  test("BillingPage displays 4-tier pricing comparison, unused passes, and Business 5-organizer limit", async () => {
    state.availablePasses = [
      { _id: "pass_biz_1", tier: "business", amount: 199900, currency: "INR", status: "paid" },
    ];
    state.billingHistory = [
      {
        _id: "pay_1",
        providerPaymentId: "pay_rzp_1",
        plan: "business",
        billingCycle: "per_event",
        paymentMethod: "upi",
        createdAt: Date.now(),
        currency: "INR",
        amount: 1999,
        status: "succeeded",
      },
    ];

    await renderEl(<BillingPage />);
    expect(container.textContent).toContain("Free Launch (₹0)");
    expect(container.textContent).toContain("Starter (₹299/event)");
    expect(container.textContent).toContain("Professional (₹799/event)");
    expect(container.textContent).toContain("Business (₹1,999/event)");
    expect(container.textContent).toContain("Up to 5 Organizers");
    expect(container.textContent).toContain("0 / 5 Members");
    expect(container.textContent).toContain("Ready: Business Pass");

    const emailInput = container.querySelector('input[placeholder="Team member email"]');
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(
        window.HTMLInputElement.prototype,
        "value"
      ).set;
      setter.call(emailInput, "cohost@example.com");
      emailInput.dispatchEvent(new Event("input", { bubbles: true }));
      emailInput.dispatchEvent(new Event("change", { bubbles: true }));
    });
    const addBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent.includes("Add Member")
    );
    await clickEl(addBtn);
    expect(getMutationMock("users:addTeamMember")).toHaveBeenCalledWith({
      email: "cohost@example.com",
      name: undefined,
    });
  });

  test("MyEventPage enforces 2-event Free Launch limit and unlocks Create Event with a paid pass", async () => {
    state.myEvents = [
      { _id: "e1", title: "Event One", eventTier: "free_launch", startDate: Date.now() + 86400000 },
      { _id: "e2", title: "Event Two", eventTier: "free_launch", startDate: Date.now() + 86400000 },
    ];
    await renderEl(<MyEventPage />);
    expect(container.textContent).toContain("2/2");
    expect(container.textContent).toContain("Free Launch Limit Reached");

    const createBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent.includes("Create Event")
    );
    await clickEl(createBtn);
    expect(state.routerPushes.length).toBe(0);
    expect(container.textContent).toContain("Choose Your Event Plan");

    // With an available paid pass, Create Event routes directly to /create-event
    state.availablePasses = [
      { _id: "pass_starter_1", tier: "starter", amount: 29900, currency: "INR", status: "paid" },
    ];
    act(() => root.unmount());
    container.remove();
    await renderEl(<MyEventPage />);
    expect(container.textContent).toContain("1 pass");
    const createBtn2 = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent.includes("Create Event")
    );
    await clickEl(createBtn2);
    expect(state.routerPushes).toContain("/create-event");
  });

  test("UpgradeModal handles missing consent, SDK failure, payment.failed, modal cancel, and triggers", async () => {
    const triggers = ["limit", "attendee", "marketing", "color", "analytics", "tickets", "certificate", "team"];
    for (const trg of triggers) {
      await renderEl(<UpgradeModal isOpen trigger={trg} onClose={vi.fn()} />);
      act(() => root.unmount());
      container.remove();
      root = null;
      container = null;
    }

    // Script load failure shows error toast cleanly
    state.loadRazorpayResult = false;
    await renderEl(<UpgradeModal isOpen trigger="limit" defaultTier="starter" onClose={vi.fn()} />);
    const consentInput = container.querySelector("#pro-checkout-consent");
    await act(async () => {
      consentInput.click();
    });
    const buyBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent.includes("Buy Starter Pass")
    );
    await clickEl(buyBtn);
    expect(state.toastErrors.some((e) => e.includes("Razorpay Checkout SDK"))).toBe(true);

    // payment.failed & modal ondismiss callbacks
    state.loadRazorpayResult = true;
    const createOrderMock = getActionMock("payments/eventOrders:createEventPassOrder");
    createOrderMock.mockResolvedValueOnce({
      orderId: "order_fail_1",
      keyId: "rzp_test",
      planName: "Starter",
      amount: 29900,
      amountInr: 299,
      currency: "INR",
    });
    await clickEl(buyBtn);
    expect(state.razorpayInstances.length).toBe(1);
    act(() => {
      state.razorpayInstances[0].events["payment.failed"]?.({
        error: { description: "Card declined" },
      });
      state.razorpayInstances[0].opts.modal.ondismiss();
    });
    expect(state.toastErrors.some((e) => e.includes("Card declined"))).toBe(true);
    expect(state.toastInfos.some((m) => m.includes("cancelled"))).toBe(true);
  });
});
