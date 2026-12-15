import fs from "node:fs";
import path from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";

const root = process.cwd();

const MOCKED_SPECIFIERS = new Map([
  ["@clerk/nextjs/server", "mock://clerk-server"],
  ["razorpay", "mock://razorpay"],
  ["@/lib/ai-provider", "mock://ai-provider"],
  ["@/lib/user-subscription", "mock://user-subscription"],
  ["@/lib/redis", "mock://redis"],
  ["next/server", "mock://next-server"],
  ["convex/browser", "mock://convex-browser"],
]);

export async function resolve(specifier, context, nextResolve) {
  if (MOCKED_SPECIFIERS.has(specifier)) {
    return { url: MOCKED_SPECIFIERS.get(specifier), shortCircuit: true };
  }

  if (specifier.startsWith("@/")) {
    const abs = path.join(root, specifier.slice(2));
    for (const ext of ["", ".js", ".mjs", ".ts", ".jsx"]) {
      if (fs.existsSync(abs + ext) && fs.statSync(abs + ext).isFile()) {
        if (abs + ext === path.join(root, "lib", "redis.js")) {
          return { url: "mock://redis", shortCircuit: true };
        }
        return { url: pathToFileURL(abs + ext).href, shortCircuit: true };
      }
    }
  }

  if (
    (specifier.startsWith("./") || specifier.startsWith("../")) &&
    context.parentURL?.startsWith("file:")
  ) {
    const dir = path.dirname(fileURLToPath(context.parentURL));
    const abs = path.resolve(dir, specifier);
    for (const ext of ["", ".js", ".mjs", ".ts", ".jsx"]) {
      if (fs.existsSync(abs + ext) && fs.statSync(abs + ext).isFile()) {
        if (abs + ext === path.join(root, "lib", "redis.js")) {
          return { url: "mock://redis", shortCircuit: true };
        }
        return { url: pathToFileURL(abs + ext).href, shortCircuit: true };
      }
    }
  }

  return nextResolve(specifier, context);
}

export async function load(url, context, nextLoad) {
  if (url === "mock://clerk-server") {
    return {
      format: "module",
      shortCircuit: true,
      source: `
        export async function auth() {
          const fn = globalThis.__TEST_MOCKS__?.clerkAuth;
          return fn ? await fn() : { userId: null, getToken: async () => null };
        }
      `,
    };
  }

  if (url === "mock://razorpay") {
    return {
      format: "module",
      shortCircuit: true,
      source: `
        export default class Razorpay {
          constructor() {
            const impl = globalThis.__TEST_MOCKS__?.razorpay || {};
            this.subscriptions = impl.subscriptions || {
              create: async () => ({ id: "sub_test" }),
              cancel: async () => ({ status: "cancelled" }),
              fetch: async () => ({ id: "sub_test", status: "active", plan_id: "plan_pro" }),
            };
            this.payments = impl.payments || {
              fetch: async () => ({ status: "captured", amount: 199900, currency: "INR", method: "upi" }),
            };
            this.orders = impl.orders || {
              create: async ({ amount, currency }) => ({ id: "order_test", amount: amount || 79900, currency: currency || "INR" }),
              fetch: async () => ({ id: "order_test", amount: 79900, currency: "INR", status: "paid" }),
            };
            this.invoices = impl.invoices || {
              fetch: async () => ({ subscription_id: "sub_test" }),
            };
          }
        }
      `,
    };
  }

  if (url === "mock://ai-provider") {
    return {
      format: "module",
      shortCircuit: true,
      source: `
        export async function generateTextWithAI(args) {
          const fn = globalThis.__TEST_MOCKS__?.generateTextWithAI;
          if (fn) return await fn(args);
          return { text: JSON.stringify({ title: "Test Event", description: "A test event description with enough words to pass checks.", category: "tech" }), provider: "mock" };
        }
      `,
    };
  }

  if (url === "mock://user-subscription") {
    return {
      format: "module",
      shortCircuit: true,
      source: `
        export async function getUserPlanServer(userId) {
          const fn = globalThis.__TEST_MOCKS__?.getUserPlanServer;
          return fn ? await fn(userId) : "free";
        }
      `,
    };
  }

  if (url === "mock://redis") {
    return {
      format: "module",
      shortCircuit: true,
      source: `
        export const redis = null;
      `,
    };
  }

  if (url === "mock://convex-browser") {
    return {
      format: "module",
      shortCircuit: true,
      source: `
        export class ConvexHttpClient {
          constructor() { this.token = null; }
          setAuth(token) { this.token = token; }
          async query(fnRef, args) {
            const handler = globalThis.__TEST_MOCKS__?.convexHttpQuery;
            return handler ? await handler(fnRef, args, this.token) : null;
          }
        }
      `,
    };
  }

  if (url === "mock://next-server") {
    return {
      format: "module",
      shortCircuit: true,
      source: `
        export class NextResponse extends Response {
          static json(data, init = {}) {
            const headers = new Headers(init.headers || {});
            if (!headers.has("Content-Type")) headers.set("Content-Type", "application/json");
            return new NextResponse(JSON.stringify(data), { ...init, headers });
          }
        }
        export async function connection() {}
      `,
    };
  }

  if (url.endsWith(".ts")) {
    const raw = fs.readFileSync(fileURLToPath(url), "utf8");
    const stripped = raw
      .replace(/import \* as Sentry from "@sentry\/nextjs";\r?\n/, "")
      .replace(/Sentry\.logger\.info\([^)]*\);\r?\n/, "")
      .replace(/constructor\(message:\s*string\s*\|\s*undefined\)/, "constructor(message)");
    return { format: "module", shortCircuit: true, source: stripped };
  }

  return nextLoad(url, context);
}
