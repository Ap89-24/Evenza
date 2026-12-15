import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import {
  getAuthenticatedUser,
  isValidHttpUrl,
  requireAuthenticatedUser,
  requireEventAccess,
  requireOrProvisionUser,
  requireVerifiedIdentity,
  sanitizePublicEvent,
} from "./lib/auth";

// Generate upload URL for Convex File Storage (authenticated users only)
export const generateUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    await requireVerifiedIdentity(ctx);
    return await ctx.storage.generateUploadUrl();
  },
});

export const getStorageUrl = mutation({
  args: { storageId: v.id("_storage") },
  handler: async (ctx, args) => {
    await requireVerifiedIdentity(ctx);
    return await ctx.storage.getUrl(args.storageId);
  },
});

// Create events (strictly authenticated via verified Clerk JWT)
export const createEvent = mutation({
  args: {
    title: v.string(),
    description: v.string(),
    category: v.string(),
    tags: v.array(v.string()),

    startDate: v.number(),
    endDate: v.number(),
    timezone: v.string(),

    locationtype: v.union(v.literal("physical"), v.literal("online")),
    venue: v.optional(v.string()),
    address: v.optional(v.string()),
    city: v.string(),
    state: v.optional(v.string()),
    country: v.string(),

    capacity: v.number(),
    ticketType: v.union(v.literal("free"), v.literal("paid")),
    ticketPrice: v.optional(v.number()),
    coverImage: v.optional(v.string()),
    companyLogo: v.optional(v.string()),
    themeColor: v.optional(v.string()),

    // Pro Features
    tickets: v.optional(
      v.array(
        v.object({
          id: v.string(),
          name: v.string(),
          price: v.number(),
          capacity: v.number(),
          description: v.optional(v.string()),
        })
      )
    ),
    customBranding: v.optional(
      v.object({
        logoUrl: v.optional(v.string()),
        brandColor: v.optional(v.string()),
        removePlatformBranding: v.optional(v.boolean()),
      })
    ),
    customDomain: v.optional(v.string()),
    eventTier: v.optional(
      v.union(
        v.literal("free_launch"),
        v.literal("starter"),
        v.literal("professional"),
        v.literal("business")
      )
    ),
    eventPassId: v.optional(v.id("eventPasses")),
  },

  handler: async (ctx, args) => {
    const { user } = await requireOrProvisionUser(ctx);

    const title = args.title.trim();
    const description = args.description.trim();
    if (!title || title.length < 5 || title.length > 200) {
      throw new Error("Event title must be between 5 and 200 characters long.");
    }
    if (!description || description.length < 20 || description.length > 10000) {
      throw new Error("Event description must be between 20 and 10,000 characters long.");
    }
    if (args.tags.length > 15) {
      throw new Error("You can attach at most 15 tags to an event.");
    }
    if (args.endDate <= args.startDate) {
      throw new Error("Event end date/time must be later than start date/time.");
    }
    if (!Number.isFinite(args.capacity) || args.capacity < 1) {
      throw new Error("Event capacity must be at least 1.");
    }
    if (args.ticketPrice !== undefined && (!Number.isFinite(args.ticketPrice) || args.ticketPrice < 0)) {
      throw new Error("Ticket price cannot be negative.");
    }
    if (args.venue && args.venue.trim() && !isValidHttpUrl(args.venue)) {
      throw new Error("Venue link must be a valid http:// or https:// URL.");
    }
    if (
      args.companyLogo &&
      args.companyLogo.trim() &&
      (!isValidHttpUrl(args.companyLogo) || args.companyLogo.trim().length > 2048)
    ) {
      throw new Error("Company logo URL must be a valid http:// or https:// URL.");
    }
    if (
      args.customBranding?.logoUrl &&
      args.customBranding.logoUrl.trim() &&
      !isValidHttpUrl(args.customBranding.logoUrl)
    ) {
      throw new Error("Custom branding logo URL must use http:// or https://.");
    }
    if (args.customDomain && args.customDomain.trim()) {
      const domain = args.customDomain.trim().toLowerCase();
      if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain) || domain.length > 253) {
        throw new Error("Custom domain must be a valid hostname.");
      }
    }
    if (args.coverImage) {
      if (args.coverImage.length > 750_000) {
        throw new Error(
          "Cover image payload is too large for database storage. Please re-upload the image using the image picker."
        );
      }
      const trimmedCover = args.coverImage.trim();
      const isSafeDataImage = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(
        trimmedCover
      );
      if (!isValidHttpUrl(trimmedCover) && !isSafeDataImage) {
        throw new Error("Cover image must be a valid http(s) URL or raster image upload.");
      }
    }

    const isLegacyPro = user.plan === "pro";
    const FREE_EVENT_LIMIT = 2;
    const TIER_ATTENDEE_LIMITS = {
      free_launch: 50,
      starter: 250,
      professional: 500,
      business: 1000,
    };

    let verifiedPass = null;
    let resolvedTier = "free_launch";

    if (args.eventPassId) {
      const pass = await ctx.db.get(args.eventPassId);
      if (!pass || pass.userId.toString() !== user._id.toString()) {
        throw new Error("Unauthorized: Event pass does not belong to your account.");
      }
      if (pass.status !== "paid" || pass.consumedByEventId) {
        throw new Error("This event pass has already been consumed or is unpaid.");
      }
      if (args.eventTier && args.eventTier !== pass.tier) {
        throw new Error("Requested tier does not match the purchased event pass tier.");
      }
      verifiedPass = pass;
      resolvedTier = pass.tier;
    } else if (isLegacyPro) {
      resolvedTier = "business";
    } else {
      if (args.eventTier && args.eventTier !== "free_launch") {
        throw new Error(
          "A verified event pass is required for Starter, Professional, or Business plans."
        );
      }

      const userEvents = await ctx.db
        .query("events")
        .withIndex("by_organizer", (q) => q.eq("organizerId", user._id))
        .collect();

      const freeLaunchEvents = userEvents.filter(
        (e) => !e.eventTier || e.eventTier === "free_launch"
      );

      if (
        freeLaunchEvents.length >= FREE_EVENT_LIMIT ||
        (user.freeEventsCreated || 0) >= FREE_EVENT_LIMIT
      ) {
        throw new Error(
          "Free Launch allows your first 2 events. Purchase Starter (₹299/event), Professional (₹799/event), or Business (₹1,999/event) to create more events."
        );
      }
      resolvedTier = "free_launch";
    }

    const maxAttendeeLimit = TIER_ATTENDEE_LIMITS[resolvedTier] || 50;
    const allowsMultipleTickets =
      resolvedTier === "free_launch" ||
      resolvedTier === "starter" ||
      resolvedTier === "professional" ||
      resolvedTier === "business";
    const allowsCustomBranding =
      resolvedTier === "free_launch" ||
      resolvedTier === "professional" ||
      resolvedTier === "business";
    const allowsCustomDomain =
      resolvedTier === "free_launch" || resolvedTier === "business";

    if (args.capacity > maxAttendeeLimit) {
      throw new Error(
        `Your selected plan supports up to ${maxAttendeeLimit} attendees per event.`
      );
    }

    if (!allowsMultipleTickets && args.tickets && args.tickets.length > 1) {
      throw new Error(
        "Multiple ticket types require Starter, Professional, or Business plan."
      );
    }

    const defaultColor = "#1e3a8a";
    if (!allowsCustomBranding && args.themeColor && args.themeColor !== defaultColor) {
      throw new Error(
        "Custom theme colors are available with Professional and Business plans."
      );
    }

    if (!allowsCustomDomain && args.customDomain && args.customDomain.trim()) {
      throw new Error(
        "Custom domain configuration is exclusive to the Business plan."
      );
    }

    if (args.tickets) {
      for (const tier of args.tickets) {
        if (tier.price < 0 || tier.capacity < 1) {
          throw new Error("Ticket tier price must be >= 0 and capacity >= 1.");
        }
      }
    }

    const slug = title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "");

    const eventId = await ctx.db.insert("events", {
      title,
      description,
      category: args.category.trim(),
      tags: args.tags.map((t) => t.trim()).filter(Boolean),
      startDate: args.startDate,
      endDate: args.endDate,
      timezone: args.timezone.trim(),
      locationtype: args.locationtype,
      venue: args.venue?.trim() || undefined,
      address: args.address?.trim() || undefined,
      city: args.city.trim(),
      state: args.state?.trim() || undefined,
      country: args.country.trim(),
      capacity: Math.min(args.capacity, maxAttendeeLimit),
      ticketType: args.ticketType,
      ticketPrice: args.ticketPrice,
      tickets: args.tickets,
      coverImage: args.coverImage?.trim() || undefined,
      companyLogo: args.companyLogo?.trim() || undefined,
      themeColor: !allowsCustomBranding ? "#1e3a8a" : args.themeColor || "#1e3a8a",
      customBranding: !allowsCustomBranding ? undefined : args.customBranding,
      customDomain: !allowsCustomDomain ? undefined : args.customDomain?.trim().toLowerCase() || undefined,
      eventTier: resolvedTier,
      eventPassId: verifiedPass ? verifiedPass._id : undefined,
      slug: `${slug || "event"}-${Date.now()}`,
      organizerId: user._id,
      organizerName: user.name,
      registrationCount: 0,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });

    const now = Date.now();
    if (verifiedPass) {
      await ctx.db.patch(verifiedPass._id, {
        status: "consumed",
        consumedByEventId: eventId,
        consumedAt: now,
        updatedAt: now,
      });
    } else if (resolvedTier === "free_launch") {
      await ctx.db.patch(user._id, {
        freeEventsCreated: (user.freeEventsCreated || 0) + 1,
      });
    }

    return eventId;
  },
});

// Upgrade an existing event with a verified paid per-event pass
export const upgradeEventWithPass = mutation({
  args: {
    eventId: v.id("events"),
    eventPassId: v.id("eventPasses"),
  },
  handler: async (ctx, args) => {
    const { user } = await requireAuthenticatedUser(ctx);
    const { event } = await requireEventAccess(ctx, args.eventId, user, {
      ownerOnly: true,
    });

    const pass = await ctx.db.get(args.eventPassId);
    if (!pass || pass.userId.toString() !== user._id.toString()) {
      throw new Error("Unauthorized: Event pass does not belong to your account.");
    }
    if (pass.status !== "paid" || pass.consumedByEventId) {
      throw new Error("This event pass has already been consumed or is not paid.");
    }

    const now = Date.now();
    await ctx.db.patch(pass._id, {
      status: "consumed",
      consumedByEventId: event._id,
      consumedAt: now,
      updatedAt: now,
    });

    await ctx.db.patch(event._id, {
      eventTier: pass.tier,
      eventPassId: pass._id,
      updatedAt: now,
    });

    return {
      success: true,
      eventId: event._id,
      eventTier: pass.tier,
    };
  },
});

// Get public event by slug (strips private waitlist PII)
export const getEventBySlug = query({
  args: { slug: v.string() },
  handler: async (ctx, args) => {
    const event = await ctx.db
      .query("events")
      .withIndex("by_slug", (q) => q.eq("slug", args.slug))
      .unique();

    return sanitizePublicEvent(event);
  },
});

// Get events owned by or shared with the authenticated organizer
export const getEventsByOrg = query({
  args: {},
  handler: async (ctx) => {
    const user = await getAuthenticatedUser(ctx);
    if (!user) return [];

    const ownedEvents = await ctx.db
      .query("events")
      .withIndex("by_organizer", (q) => q.eq("organizerId", user._id))
      .order("desc")
      .collect();

    const ownedWithRole = ownedEvents.map((e) => ({
      ...sanitizePublicEvent(e),
      role: "owner",
      isTeamEvent: false,
    }));

    const userEmail = (user.email || "").trim().toLowerCase();
    const teamEvents = [];

    if (userEmail) {
      const allEvents = await ctx.db.query("events").order("desc").collect();
      for (const e of allEvents) {
        if (e.organizerId.toString() !== user._id.toString()) {
          const organizer = await ctx.db.get(e.organizerId);
          const isMember = organizer?.teamMembers?.some(
            (m) => (m.email || "").trim().toLowerCase() === userEmail
          );
          if (isMember) {
            teamEvents.push({
              ...sanitizePublicEvent(e),
              role: "team_member",
              isTeamEvent: true,
            });
          }
        }
      }
    }

    return [...ownedWithRole, ...teamEvents];
  },
});

// Delete event (strictly owner only)
export const deleteEvent = mutation({
  args: {
    eventId: v.id("events"),
  },
  handler: async (ctx, args) => {
    const { user } = await requireAuthenticatedUser(ctx);
    const { event } = await requireEventAccess(ctx, args.eventId, user, { ownerOnly: true });

    const registrations = await ctx.db
      .query("registrations")
      .withIndex("by_event", (q) => q.eq("eventId", args.eventId))
      .collect();

    for (const registration of registrations) {
      await ctx.db.delete(registration._id);
    }

    await ctx.db.delete(args.eventId);

    // Note: Do not decrement `freeEventsCreated` on delete so Free Launch
    // full-feature access remains strictly capped to an account's first 2 events.
    return { success: true };
  },
});
