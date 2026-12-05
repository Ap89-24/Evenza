import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { z } from "zod";
import { generateTextWithAI } from "@/lib/ai-provider";
import { checkRateLimit, getRateLimitHeaders } from "@/lib/rate-limit";
import { getCached, setCached, generateHash } from "@/lib/cache";
import { getUserPlanServer } from "@/lib/user-subscription";

const generateEventRequestSchema = z.object({
  prompt: z
    .string()
    .trim()
    .min(3, "Prompt must be at least 3 characters")
    .max(2000, "Prompt must be 2,000 characters or fewer"),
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

    const rawBody = await req.json().catch(() => null);
    const parsedBody = generateEventRequestSchema.safeParse(rawBody);
    if (!parsedBody.success) {
      return NextResponse.json(
        { error: parsedBody.error.issues[0]?.message || "Invalid request payload" },
        { status: 400 }
      );
    }

    const { prompt } = parsedBody.data;

    // 1. Determine user subscription plan from Convex backend
    const userPlan = await getUserPlanServer(userId);
    const isPro = userPlan === "pro";

    // 2. Enforce Redis Rate Limiting
    const rateLimit = await checkRateLimit(userId, isPro, "ai");
    if (!rateLimit.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: "AI usage limit reached. Please try again later.",
        },
        { status: 429, headers: getRateLimitHeaders(rateLimit) }
      );
    }

    // 3. Normalize input & generate Redis Cache Key (isolated by userId for privacy)
    const normalizedPrompt = prompt.trim().toLowerCase();
    const promptHash = generateHash(normalizedPrompt);
    const cacheKey = `ai:event:v2:user:${userId}:${promptHash}`;

    // 4. Check Redis cache
    const cachedResponse = await getCached(cacheKey);
    if (cachedResponse && cachedResponse.title) {
      return NextResponse.json(cachedResponse);
    }

    const todayStr = new Date().toISOString().split("T")[0];
    const validCategories = [
      "tech",
      "music",
      "sports",
      "art",
      "food",
      "business",
      "health",
      "education",
      "gaming",
      "networking",
      "outdoor",
      "community",
    ];

    const systemPrompt = `You are an event planning assistant for an Indian event platform (Evenza). Generate complete, realistic event details based on the user's description.
Today's date is ${todayStr}.

CRITICAL: Return ONLY valid JSON with properly escaped strings. No newlines in string values - use spaces instead.

Return this exact JSON structure:
{
  "title": "Event title (catchy and professional, single line, 5-80 chars)",
  "description": "Detailed event description in a single paragraph (at least 30 words). Use spaces instead of line breaks. Describe what attendees will learn, experience, and who should attend.",
  "category": "One of: tech, music, sports, art, food, business, health, education, gaming, networking, outdoor, community",
  "suggestedCapacity": 50,
  "suggestedTicketType": "free",
  "suggestedTicketPrice": 0,
  "locationType": "physical",
  "state": "Indian state name (e.g., Karnataka, Maharashtra, Delhi, Tamil Nadu, Telangana, Gujarat)",
  "city": "Indian city name matching that state (e.g., Bengaluru, Mumbai, New Delhi, Chennai, Hyderabad, Ahmedabad)",
  "address": "Specific realistic venue name or area (e.g., Indiranagar Innovation Hub, 100 Feet Road)",
  "suggestedStartDate": "YYYY-MM-DD (upcoming date >= ${todayStr})",
  "suggestedEndDate": "YYYY-MM-DD (>= suggestedStartDate)",
  "suggestedStartTime": "HH:MM (24-hour format, e.g. 10:00 or 18:00)",
  "suggestedEndTime": "HH:MM (24-hour format, later than suggestedStartTime if same day)"
}

User's event idea: ${prompt}

Rules:
- Return ONLY the JSON object, no markdown, no explanation
- All string values must be on a single line with no line breaks
- Choose the most relevant category strictly from: ${validCategories.join(", ")}
- If the prompt mentions a price/paid/ticket fee, set suggestedTicketType to "paid" and suggestedTicketPrice to that INR number; otherwise "free" and 0
- If the prompt mentions online/virtual/zoom/webinar, set locationType to "online"; otherwise "physical"
- If the prompt mentions a city (e.g. Bangalore -> state "Karnataka", city "Bengaluru"; Mumbai -> state "Maharashtra", city "Mumbai"; Delhi -> state "Delhi", city "New Delhi"), use that exact Indian state and city. Otherwise pick a major relevant Indian tech/cultural hub.
- Ensure suggestedStartDate and suggestedEndDate are valid upcoming dates (>= ${todayStr}) in YYYY-MM-DD format
- Ensure suggestedStartTime and suggestedEndTime are valid 24-hour HH:MM strings
- Set realistic capacity (integer between 10 and 500)`;

    const { text } = await generateTextWithAI({ systemPrompt, userPrompt: prompt, temperature: 0.7 });
    console.log("🧠 AI RAW RESPONSE:", text);
    if (!text) {
      throw new Error("Empty response from AI engine");
    }

    let cleanedText = text.trim();

    cleanedText = cleanedText
      .replace(/```json/g, "")
      .replace(/```/g, "")
      .trim();

    const firstBrace = cleanedText.indexOf("{");
    const lastBrace = cleanedText.lastIndexOf("}");

    if (firstBrace === -1 || lastBrace === -1) {
      throw new Error("No JSON found in response");
    }

    const jsonString = cleanedText.slice(firstBrace, lastBrace + 1);
    const parsed = JSON.parse(jsonString);

    const safeCategory = validCategories.includes(String(parsed.category || "").toLowerCase().trim())
      ? String(parsed.category).toLowerCase().trim()
      : "tech";

    const safeTicketType = String(parsed.suggestedTicketType || "").toLowerCase() === "paid" ? "paid" : "free";
    const safeCapacity = Math.max(10, Math.min(1000, Number(parsed.suggestedCapacity) || 50));
    const safePrice = safeTicketType === "paid" ? Math.max(1, Number(parsed.suggestedTicketPrice) || 299) : 0;

    const eventData = {
      title: String(parsed.title || "Untitled Event").trim(),
      description: String(parsed.description || "").trim(),
      category: safeCategory,
      suggestedCapacity: safeCapacity,
      suggestedTicketType: safeTicketType,
      suggestedTicketPrice: safePrice,
      locationType: String(parsed.locationType || "").toLowerCase() === "online" ? "online" : "physical",
      state: parsed.state ? String(parsed.state).trim() : "",
      city: parsed.city ? String(parsed.city).trim() : "",
      address: parsed.address ? String(parsed.address).trim() : "",
      suggestedStartDate: parsed.suggestedStartDate ? String(parsed.suggestedStartDate).trim() : "",
      suggestedEndDate: parsed.suggestedEndDate ? String(parsed.suggestedEndDate).trim() : "",
      suggestedStartTime: parsed.suggestedStartTime ? String(parsed.suggestedStartTime).trim() : "10:00",
      suggestedEndTime: parsed.suggestedEndTime ? String(parsed.suggestedEndTime).trim() : "13:00",
    };

    // 5. Store generated response in Redis cache (TTL: 10 minutes = 600s)
    await setCached(cacheKey, eventData, 600);

    return NextResponse.json(eventData);
  } catch (error) {
    console.error("Error in generating event:", error?.message || error);
    return NextResponse.json(
      { error: "Failed to generate event details. Please try again." },
      { status: 500 }
    );
  }
}
