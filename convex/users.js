import { v } from "convex/values";
import { mutation, query, internalMutation, internalQuery } from "./_generated/server";
import {
  getAuthenticatedUser,
  requireAuthenticatedUser,
  requireOrProvisionUser,
  requireVerifiedIdentity,
} from "./lib/auth";

export const store = mutation({
  args: {
    name: v.optional(v.string()),
    email: v.optional(v.string()),
    profileImageUrl: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const identity = await requireVerifiedIdentity(ctx);
    const tokenIdentifier = identity.tokenIdentifier;

    const user = await ctx.db
      .query("users")
      .withIndex("by_token", (q) => q.eq("tokenIdentifier", tokenIdentifier))
      .unique();

    const name = identity.name ?? args.name ?? "Evenza User";
    const email = identity.email ?? args.email ?? "";
    const profileImageUrl = identity.pictureUrl ?? args.profileImageUrl;

    if (user !== null) {
      const updates = {};
      if (user.name !== name && name && name !== "Anonymous") {
        updates.name = name;
      }
      if (user.email !== email && email) {
        updates.email = email;
      }
      if (user.profileImageUrl !== profileImageUrl && profileImageUrl) {
        updates.profileImageUrl = profileImageUrl;
      }

      if (Object.keys(updates).length > 0) {
        updates.updatedAt = Date.now();
        await ctx.db.patch(user._id, updates);
      }

      return user._id;
    }

    return await ctx.db.insert("users", {
      name,
      tokenIdentifier,
      email,
      profileImageUrl,
      hasCompletedOnboarding: false,
      freeEventsCreated: 0,
      plan: "free",
      subscriptionStatus: "active",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
  },
});

// Return currently authenticated user strictly from verified Clerk JWT identity
export const getCurrentUser = query({
  args: {},
  handler: async (ctx) => {
    const user = await getAuthenticatedUser(ctx);
    if (!user) return null;
    const { tokenIdentifier: _tokenIdentifier, ...safeUser } = user;
    return safeUser;
  },
});

// Internal query for Convex actions/mutations
export const getCurrentUserInternal = internalQuery({
  args: {},
  handler: async (ctx) => {
    return await getAuthenticatedUser(ctx);
  },
});

// Internal mutation to provision a user solely from verified Clerk JWT identity claims
export const provisionFromVerifiedIdentity = internalMutation({
  args: {
    tokenIdentifier: v.string(),
    name: v.optional(v.string()),
    email: v.optional(v.string()),
    profileImageUrl: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("users")
      .withIndex("by_token", (q) => q.eq("tokenIdentifier", args.tokenIdentifier))
      .unique();

    if (existing) return existing._id;

    const now = Date.now();
    return await ctx.db.insert("users", {
      name: args.name || "Evenza User",
      tokenIdentifier: args.tokenIdentifier,
      email: args.email || "",
      profileImageUrl: args.profileImageUrl,
      hasCompletedOnboarding: false,
      freeEventsCreated: 0,
      plan: "free",
      subscriptionStatus: "active",
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const completeOnboarding = mutation({
  args: {
    location: v.object({
      city: v.string(),
      state: v.optional(v.string()),
      country: v.string(),
    }),
    interests: v.array(v.string()), // Min 3 interests
  },
  handler: async (ctx, args) => {
    const { user } = await requireOrProvisionUser(ctx);

    if (!args.interests || args.interests.length < 3) {
      throw new Error("Please select at least 3 interests to complete onboarding.");
    }

    await ctx.db.patch(user._id, {
      location: {
        city: args.location.city.trim(),
        state: args.location.state?.trim(),
        country: args.location.country.trim(),
      },
      interests: args.interests,
      hasCompletedOnboarding: true,
      updatedAt: Date.now(),
    });

    return user._id;
  },
});

// Internal only: plan upgrades must strictly flow through verified Razorpay actions/webhooks
export const updateSubscription = internalMutation({
  args: {
    userId: v.id("users"),
    plan: v.union(v.literal("free"), v.literal("pro")),
    subscriptionStatus: v.optional(
      v.union(
        v.literal("active"),
        v.literal("inactive"),
        v.literal("cancelled"),
        v.literal("past_due")
      )
    ),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.userId, {
      plan: args.plan,
      subscriptionStatus: args.subscriptionStatus || "active",
      updatedAt: Date.now(),
    });

    return { success: true, plan: args.plan };
  },
});

// Immediately downgrade user to Free plan upon cancellation
export const downgradeToFreePlan = internalMutation({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.userId, {
      plan: "free",
      subscriptionStatus: "cancelled",
      updatedAt: Date.now(),
    });
  },
});

// Manage Team Members (Free: 1 member max, Pro: 3 members max)
export const addTeamMember = mutation({
  args: {
    email: v.string(),
    name: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { user } = await requireAuthenticatedUser(ctx);

    const normalizedEmail = args.email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      throw new Error("Please enter a valid email address.");
    }

    if (user.email && normalizedEmail === user.email.trim().toLowerCase()) {
      throw new Error("You cannot add yourself as a team member.");
    }

    const currentMembers = user.teamMembers || [];
    const userEvents = await ctx.db
      .query("events")
      .withIndex("by_organizer", (q) => q.eq("organizerId", user._id))
      .collect();
    const userPasses = await ctx.db
      .query("eventPasses")
      .withIndex("by_user", (q) => q.eq("userId", user._id))
      .collect();
    const hasBusinessOrganizers =
      user.plan === "pro" ||
      (user.freeEventsCreated || 0) < 2 ||
      userEvents.some(
        (e) => !e.eventTier || e.eventTier === "free_launch" || e.eventTier === "business"
      ) ||
      userPasses.some(
        (p) => p.tier === "business" && (p.status === "paid" || p.status === "consumed")
      );
    const maxAllowed = hasBusinessOrganizers ? 5 : 1;

    if (currentMembers.length >= maxAllowed) {
      throw new Error(
        hasBusinessOrganizers
          ? "Business plan limit reached (maximum 5 organizer team members)."
          : "Starter/Professional limit reached (maximum 1 team member). Purchase a Business pass for multiple organizers."
      );
    }

    if (currentMembers.some((m) => m.email.toLowerCase() === normalizedEmail)) {
      throw new Error("Member with this email is already added.");
    }

    const updated = [
      ...currentMembers,
      {
        email: normalizedEmail,
        name: args.name?.trim() || undefined,
        addedAt: Date.now(),
      },
    ];

    await ctx.db.patch(user._id, {
      teamMembers: updated,
      updatedAt: Date.now(),
    });

    return { success: true, teamMembers: updated };
  },
});

export const removeTeamMember = mutation({
  args: { email: v.string() },
  handler: async (ctx, args) => {
    const { user } = await requireAuthenticatedUser(ctx);

    const normalizedEmail = args.email.trim().toLowerCase();
    const currentMembers = user.teamMembers || [];
    const updated = currentMembers.filter(
      (m) => m.email.toLowerCase() !== normalizedEmail
    );

    await ctx.db.patch(user._id, {
      teamMembers: updated,
      updatedAt: Date.now(),
    });

    return { success: true, teamMembers: updated };
  },
});

// Follow / Unfollow Organizer
export const followOrganizer = mutation({
  args: { organizerId: v.id("users") },
  handler: async (ctx, args) => {
    const { user } = await requireOrProvisionUser(ctx);

    if (user._id.toString() === args.organizerId.toString()) {
      throw new Error("You cannot follow yourself");
    }

    const targetOrganizer = await ctx.db.get(args.organizerId);
    if (!targetOrganizer) {
      throw new Error("Organizer not found.");
    }

    const existing = await ctx.db
      .query("organizerFollowers")
      .withIndex("by_organizer_follower", (q) =>
        q.eq("organizerId", args.organizerId).eq("followerUserId", user._id)
      )
      .unique();

    if (existing) {
      return { success: true, message: "Already following" };
    }

    await ctx.db.insert("organizerFollowers", {
      organizerId: args.organizerId,
      followerUserId: user._id,
      createdAt: Date.now(),
    });

    return { success: true, message: "Followed organizer successfully" };
  },
});

export const unfollowOrganizer = mutation({
  args: { organizerId: v.id("users") },
  handler: async (ctx, args) => {
    const { user } = await requireAuthenticatedUser(ctx);

    const existing = await ctx.db
      .query("organizerFollowers")
      .withIndex("by_organizer_follower", (q) =>
        q.eq("organizerId", args.organizerId).eq("followerUserId", user._id)
      )
      .unique();

    if (existing) {
      await ctx.db.delete(existing._id);
    }

    return { success: true, message: "Unfollowed organizer successfully" };
  },
});

export const isFollowingOrganizer = query({
  args: { organizerId: v.id("users") },
  handler: async (ctx, args) => {
    const user = await getAuthenticatedUser(ctx);
    if (!user) return false;

    const existing = await ctx.db
      .query("organizerFollowers")
      .withIndex("by_organizer_follower", (q) =>
        q.eq("organizerId", args.organizerId).eq("followerUserId", user._id)
      )
      .unique();

    return !!existing;
  },
});

export const getOrganizerFollowersCount = query({
  args: { organizerId: v.id("users") },
  handler: async (ctx, args) => {
    const followers = await ctx.db
      .query("organizerFollowers")
      .withIndex("by_organizer", (q) => q.eq("organizerId", args.organizerId))
      .collect();

    return followers.length;
  },
});

// List organizers followed by the authenticated user (zero organizer PII leaked)
export const getMyFollowedOrganizers = query({
  args: {},
  handler: async (ctx) => {
    const user = await getAuthenticatedUser(ctx);
    if (!user) return [];

    const followRows = await ctx.db
      .query("organizerFollowers")
      .withIndex("by_follower", (q) => q.eq("followerUserId", user._id))
      .collect();

    const now = Date.now();
    const followedHosts = [];

    for (const row of followRows) {
      const organizer = await ctx.db.get(row.organizerId);
      if (!organizer) continue;

      const [followerRows, hostEvents] = await Promise.all([
        ctx.db
          .query("organizerFollowers")
          .withIndex("by_organizer", (q) => q.eq("organizerId", organizer._id))
          .collect(),
        ctx.db
          .query("events")
          .withIndex("by_organizer", (q) => q.eq("organizerId", organizer._id))
          .collect(),
      ]);

      const activeUpcoming = hostEvents
        .filter((ev) => (ev.endDate || ev.startDate || 0) >= now)
        .sort((a, b) => a.startDate - b.startDate);

      followedHosts.push({
        organizerId: organizer._id,
        name: organizer.name || "Evenza Host",
        profileImageUrl: organizer.profileImageUrl || null,
        followedAt: row.createdAt,
        followersCount: followerRows.length,
        upcomingEventsCount: activeUpcoming.length,
        upcomingEvents: activeUpcoming.slice(0, 3).map((ev) => ({
          _id: ev._id,
          title: ev.title,
          slug: ev.slug,
          startDate: ev.startDate,
          city: ev.city,
        })),
      });
    }

    return followedHosts.sort((a, b) => b.followedAt - a.followedAt);
  },
});

// Internal query only (never expose arbitrary user lookup by Clerk ID publicly)
export const getUserByClerkId = internalQuery({
  args: { clerkUserId: v.string() },
  handler: async (ctx, args) => {
    if (!args.clerkUserId) return null;
    const users = await ctx.db.query("users").collect();
    const user = users.find(
      (u) =>
        u.tokenIdentifier.endsWith(`|${args.clerkUserId}`) ||
        u.tokenIdentifier === args.clerkUserId
    );
    return user || null;
  },
});
