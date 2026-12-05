import { v } from "convex/values";
import { query } from "./_generated/server";
import { sanitizePublicEvent } from "./lib/auth";

const isUpcoming = (e, now) => (e.endDate || e.startDate) >= now;
const isPast = (e, now) => (e.endDate || e.startDate) < now;
const clampLimit = (limit, fallback, max = 50) =>
  Math.max(1, Math.min(limit ?? fallback, max));

const paginateList = (items, page = 1, pageSize = 9) => {
  const safePageSize = clampLimit(pageSize, 9, 50);
  const totalCount = items.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / safePageSize));
  const safePage = Math.max(1, Math.min(page, totalPages));
  const startIndex = (safePage - 1) * safePageSize;

  return {
    events: items.slice(startIndex, startIndex + safePageSize).map(sanitizePublicEvent),
    totalCount,
    page: safePage,
    pageSize: safePageSize,
    totalPages,
    hasNextPage: safePage < totalPages,
    hasPrevPage: safePage > 1,
  };
};

// Get featured events (upcoming only, sanitized)
export const getFeaturedEvents = query({
  args: {
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const events = await ctx.db.query("events").order("desc").collect();
    const upcomingEvents = events.filter((e) => isUpcoming(e, now));

    return upcomingEvents
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
      .slice(0, clampLimit(args.limit, 6))
      .map(sanitizePublicEvent);
  },
});

// Get recent events (upcoming only, sanitized)
export const getRecentEvents = query({
  args: {
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const events = await ctx.db.query("events").order("desc").collect();
    return events
      .filter((e) => isUpcoming(e, now))
      .slice(0, clampLimit(args.limit, 12))
      .map(sanitizePublicEvent);
  },
});

// Get all upcoming events (sanitized)
export const getAllEvents = query({
  args: {
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const events = await ctx.db.query("events").order("desc").collect();
    return events
      .filter((e) => isUpcoming(e, now))
      .slice(0, clampLimit(args.limit, 24))
      .map(sanitizePublicEvent);
  },
});

// Get events by location (city/state, upcoming only, sanitized)
export const getEventsByLocation = query({
  args: {
    city: v.optional(v.string()),
    state: v.optional(v.string()),
    country: v.optional(v.string()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const limit = clampLimit(args.limit, 4);
    const events = await ctx.db.query("events").order("desc").collect();
    const upcomingEvents = events.filter((e) => isUpcoming(e, now));

    if (args.city) {
      const cityEvents = upcomingEvents.filter(
        (e) => e.city.toLowerCase() === args.city.toLowerCase()
      );
      if (cityEvents.length > 0) {
        return cityEvents.slice(0, limit).map(sanitizePublicEvent);
      }
    }

    if (args.state) {
      const stateEvents = upcomingEvents.filter(
        (e) => e.state?.toLowerCase() === args.state.toLowerCase()
      );
      if (stateEvents.length > 0) {
        return stateEvents.slice(0, limit).map(sanitizePublicEvent);
      }
    }

    return upcomingEvents.slice(0, limit).map(sanitizePublicEvent);
  },
});

// Get popular events (upcoming only, sanitized)
export const getPopularEvents = query({
  args: {
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const events = await ctx.db.query("events").order("desc").collect();
    return events
      .filter((e) => isUpcoming(e, now))
      .slice(0, clampLimit(args.limit, 8))
      .map(sanitizePublicEvent);
  },
});

// Get all events by Category (upcoming only, sanitized)
export const getEventsByCategory = query({
  args: {
    category: v.string(),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const events = await ctx.db
      .query("events")
      .withIndex("by_category", (q) => q.eq("category", args.category))
      .order("desc")
      .collect();

    return events
      .filter((e) => isUpcoming(e, now))
      .slice(0, clampLimit(args.limit, 12))
      .map(sanitizePublicEvent);
  },
});

// Get category count for upcoming events
export const getCategoryCount = query({
  handler: async (ctx) => {
    const now = Date.now();
    const events = await ctx.db.query("events").order("desc").collect();

    const counts = {};
    events.forEach((event) => {
      if (isUpcoming(event, now)) {
        counts[event.category] = (counts[event.category] || 0) + 1;
      }
    });
    return counts;
  },
});

// Get finished / past events only (sanitized)
export const getPastEvents = query({
  args: {
    category: v.optional(v.string()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const events = await ctx.db.query("events").order("desc").collect();
    let pastEventsList = events.filter((e) => isPast(e, now));

    if (args.category && args.category !== "all") {
      pastEventsList = pastEventsList.filter((e) => e.category === args.category);
    }

    return pastEventsList.slice(0, clampLimit(args.limit, 50)).map(sanitizePublicEvent);
  },
});

// Paginated recent upcoming events
export const getPaginatedRecentEvents = query({
  args: {
    page: v.optional(v.number()),
    pageSize: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const events = await ctx.db.query("events").order("desc").collect();
    const upcomingEvents = events.filter((e) => isUpcoming(e, now));
    return paginateList(upcomingEvents, args.page ?? 1, args.pageSize ?? 6);
  },
});

// Paginated upcoming events by category
export const getPaginatedEventsByCategory = query({
  args: {
    category: v.string(),
    page: v.optional(v.number()),
    pageSize: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const events = await ctx.db
      .query("events")
      .withIndex("by_category", (q) => q.eq("category", args.category))
      .order("desc")
      .collect();

    const upcomingEvents = events.filter((e) => isUpcoming(e, now));
    return paginateList(upcomingEvents, args.page ?? 1, args.pageSize ?? 9);
  },
});

// Paginated upcoming events by location (city/state)
export const getPaginatedEventsByLocation = query({
  args: {
    city: v.optional(v.string()),
    state: v.optional(v.string()),
    country: v.optional(v.string()),
    page: v.optional(v.number()),
    pageSize: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const events = await ctx.db.query("events").order("desc").collect();
    const upcomingEvents = events.filter((e) => isUpcoming(e, now));

    if (args.city) {
      const cityEvents = upcomingEvents.filter(
        (e) => e.city.toLowerCase() === args.city.toLowerCase()
      );
      if (cityEvents.length > 0) {
        return paginateList(cityEvents, args.page ?? 1, args.pageSize ?? 9);
      }
    }

    if (args.state) {
      const stateEvents = upcomingEvents.filter(
        (e) => e.state?.toLowerCase() === args.state.toLowerCase()
      );
      if (stateEvents.length > 0) {
        return paginateList(stateEvents, args.page ?? 1, args.pageSize ?? 9);
      }
    }

    return paginateList(upcomingEvents, args.page ?? 1, args.pageSize ?? 9);
  },
});

// Paginated past / finished events
export const getPaginatedPastEvents = query({
  args: {
    category: v.optional(v.string()),
    page: v.optional(v.number()),
    pageSize: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const events = await ctx.db.query("events").order("desc").collect();
    let pastEventsList = events.filter((e) => isPast(e, now));

    if (args.category && args.category !== "all") {
      pastEventsList = pastEventsList.filter((e) => e.category === args.category);
    }

    return paginateList(pastEventsList, args.page ?? 1, args.pageSize ?? 9);
  },
});
