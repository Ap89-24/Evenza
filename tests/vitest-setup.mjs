import { vi } from "vitest";

vi.mock("@clerk/nextjs/server", () => ({
  auth: async () => {
    const fn = globalThis.__TEST_MOCKS__?.clerkAuth;
    return fn ? await fn() : { userId: null, getToken: async () => null };
  },
}));

vi.mock("razorpay", () => ({
  default: class Razorpay {
    constructor() {
      const impl = globalThis.__TEST_MOCKS__?.razorpay || {};
      this.subscriptions = impl.subscriptions || {
        create: async () => ({ id: "sub_test" }),
        cancel: async () => ({ status: "cancelled" }),
        fetch: async () => ({ id: "sub_test", status: "active", plan_id: "plan_pro" }),
      };
      this.payments = impl.payments || {
        fetch: async () => ({
          status: "captured",
          amount: 199900,
          currency: "INR",
          method: "upi",
        }),
      };
      this.orders = impl.orders || {
        create: async ({ amount, currency }) => ({
          id: "order_test",
          amount: amount || 79900,
          currency: currency || "INR",
        }),
        fetch: async () => ({
          id: "order_test",
          amount: 79900,
          currency: "INR",
          status: "paid",
        }),
      };
      this.invoices = impl.invoices || {
        fetch: async () => ({ subscription_id: "sub_test" }),
      };
    }
  },
}));

vi.mock("@/lib/ai-provider", () => ({
  generateTextWithAI: async (args) => {
    const fn = globalThis.__TEST_MOCKS__?.generateTextWithAI;
    if (fn) return await fn(args);
    return {
      text: JSON.stringify({
        title: "Test Event",
        description: "A test event description with enough words to pass checks.",
        category: "tech",
      }),
      provider: "mock",
    };
  },
}));

vi.mock("@/lib/user-subscription", () => ({
  getUserPlanServer: async (userId) => {
    const fn = globalThis.__TEST_MOCKS__?.getUserPlanServer;
    return fn ? await fn(userId) : "free";
  },
}));

vi.mock("@/lib/redis", () => ({
  redis: null,
}));

vi.mock("convex/browser", () => ({
  ConvexHttpClient: class ConvexHttpClient {
    constructor() {
      this.token = null;
    }
    setAuth(token) {
      this.token = token;
    }
    async query(fnRef, args) {
      const handler = globalThis.__TEST_MOCKS__?.convexHttpQuery;
      return handler ? await handler(fnRef, args, this.token) : null;
    }
  },
}));

vi.mock("next/server", () => ({
  NextResponse: class NextResponse extends Response {
    static json(data, init = {}) {
      const headers = new Headers(init.headers || {});
      if (!headers.has("Content-Type")) {
        headers.set("Content-Type", "application/json");
      }
      return new NextResponse(JSON.stringify(data), { ...init, headers });
    }
  },
  connection: async () => {},
}));

vi.mock("@sentry/nextjs", () => ({
  logger: {
    info: () => {},
  },
}));
