import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { z } from "zod";
import { invalidateEventCache } from "@/lib/cache-invalidation";
import { checkRateLimit, getRateLimitHeaders } from "@/lib/rate-limit";

const invalidateRequestSchema = z.object({
  eventId: z
    .string()
    .trim()
    .regex(/^[a-zA-Z0-9_-]{1,64}$/, "Invalid eventId format")
    .optional(),
});

export async function POST(req) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json(
        { error: "Authentication required" },
        { status: 401 }
      );
    }

    const rateLimit = await checkRateLimit(userId, false, "cache");
    if (!rateLimit.allowed) {
      return NextResponse.json(
        { error: "Too many cache invalidation requests. Please try again later." },
        { status: 429, headers: getRateLimitHeaders(rateLimit) }
      );
    }

    const rawBody = await req.json().catch(() => ({}));
    const parsedBody = invalidateRequestSchema.safeParse(rawBody || {});
    if (!parsedBody.success) {
      return NextResponse.json(
        { error: parsedBody.error.issues[0]?.message || "Invalid request payload" },
        { status: 400 }
      );
    }

    await invalidateEventCache(userId, parsedBody.data.eventId);

    return NextResponse.json({
      success: true,
      message: "Cache invalidated successfully",
    });
  } catch (error) {
    console.error("Cache Invalidation API Error:", error?.message || error);
    return NextResponse.json(
      { error: "Failed to invalidate cache." },
      { status: 500 }
    );
  }
}
