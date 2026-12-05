import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { z } from "zod";
import { getCached, setCached } from "@/lib/cache";
import { checkRateLimit, getRateLimitHeaders } from "@/lib/rate-limit";
import { ConvexHttpClient } from "convex/browser";
import { api } from "@/convex/_generated/api";

const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;
const eventIdSchema = z
  .string()
  .trim()
  .regex(/^[a-zA-Z0-9_-]{8,64}$/, "Invalid eventId format");

export async function GET(req) {
  try {
    const { userId, getToken } = await auth();
    if (!userId) {
      return NextResponse.json(
        { error: "Authentication required" },
        { status: 401 }
      );
    }

    const rateLimit = await checkRateLimit(userId, false, "dashboard");
    if (!rateLimit.allowed) {
      return NextResponse.json(
        { error: "Rate limit exceeded. Please try again later." },
        { status: 429, headers: getRateLimitHeaders(rateLimit) }
      );
    }

    const { searchParams } = new URL(req.url);
    const parsedEventId = eventIdSchema.safeParse(searchParams.get("eventId"));

    if (!parsedEventId.success) {
      return NextResponse.json(
        { error: "Valid eventId search parameter is required" },
        { status: 400 }
      );
    }

    const eventId = parsedEventId.data;

    // Redis Cache Key format (User & Event isolated for privacy)
    const analyticsCacheKey = `event:${userId}:${eventId}:analytics`;
    const dashboardCacheKey = `dashboard:${userId}:${eventId}`;

    // 1. Check Redis cache first (60-second TTL)
    const cachedData = await getCached(analyticsCacheKey) || await getCached(dashboardCacheKey);
    if (cachedData) {
      return NextResponse.json(cachedData);
    }

    if (!convexUrl) {
      return NextResponse.json(
        { error: "Convex client not initialized" },
        { status: 500 }
      );
    }

    const token = await getToken({ template: "convex" });
    if (!token) {
      return NextResponse.json(
        { error: "Convex auth token unavailable" },
        { status: 401 }
      );
    }

    const client = new ConvexHttpClient(convexUrl);
    client.setAuth(token);

    // 2. Fallback / Source of truth query to Convex DB
    const dashboardData = await client.query(api.dashboard.getEventDashboard, {
      eventId,
    });

    if (!dashboardData) {
      return NextResponse.json(
        { error: "Event not found or unauthorized access" },
        { status: 404 }
      );
    }

    // 3. Store in Redis with 60s TTL
    await setCached(analyticsCacheKey, dashboardData, 60);
    await setCached(dashboardCacheKey, dashboardData, 60);

    return NextResponse.json(dashboardData);
  } catch (error) {
    console.error("Dashboard API Error:", error?.message || error);
    return NextResponse.json(
      { error: "Failed to fetch dashboard analytics." },
      { status: 500 }
    );
  }
}
