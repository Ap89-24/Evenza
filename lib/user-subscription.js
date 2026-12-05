import { ConvexHttpClient } from "convex/browser";
import { auth } from "@clerk/nextjs/server";
import { api } from "@/convex/_generated/api";

const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;

/**
 * Fetch the user's actual subscription plan from Convex DB on the server.
 * Never trust client-supplied plan parameters.
 *
 * @param {string} userId - Authenticated Clerk userId
 * @returns {Promise<"free" | "pro">}
 */
export async function getUserPlanServer(userId) {
  if (!convexUrl) {
    return "free";
  }

  try {
    const { userId: authUserId, getToken } = await auth();
    if (!authUserId || (userId && userId !== authUserId)) {
      return "free";
    }

    const token = await getToken({ template: "convex" });
    if (!token) {
      return "free";
    }

    const client = new ConvexHttpClient(convexUrl);
    client.setAuth(token);

    const user = await client.query(api.users.getCurrentUser, {});

    return user?.plan === "pro" ? "pro" : "free";
  } catch (err) {
    console.warn("⚠️ Failed to fetch user plan from Convex on server:", err.message);
    return "free"; // Default to free on failure
  }
}
