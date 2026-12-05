import { v } from "convex/values";
import { query } from "./_generated/server";
import { sanitizePublicEvent } from "./lib/auth";

export const searchEvents = query({
  args: {
    query: v.string(),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    if (!args.query || args.query.trim().length < 2) {
      return [];
    }

    const now = Date.now();
    const safeLimit = Math.max(1, Math.min(args.limit ?? 5, 20));
    const searchResult = await ctx.db
      .query("events")
      .withSearchIndex("search_tittle", (q) => q.search("title", args.query.trim()))
      .collect();

    return searchResult
      .filter((e) => (e.endDate || e.startDate) >= now)
      .slice(0, safeLimit)
      .map(sanitizePublicEvent);
  },
});
