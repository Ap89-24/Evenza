/**
 * Reusable Convex Authentication & Authorization Helpers
 *
 * Security Invariants:
 * - User identity MUST always come from ctx.auth.getUserIdentity() (verified Clerk JWT).
 * - Never accept or trust client-supplied clerkUserId or userId as proof of authentication.
 * - Perform exact tokenIdentifier matching via the users.by_token index.
 */

export async function requireVerifiedIdentity(ctx) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity || !identity.tokenIdentifier) {
    throw new Error("Authentication required. Please sign in.");
  }
  return identity;
}

export async function getAuthenticatedUser(ctx) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity || !identity.tokenIdentifier) {
    return null;
  }

  const user = await ctx.db
    .query("users")
    .withIndex("by_token", (q) => q.eq("tokenIdentifier", identity.tokenIdentifier))
    .unique();

  return user || null;
}

export async function requireAuthenticatedUser(ctx) {
  const identity = await requireVerifiedIdentity(ctx);
  const user = await ctx.db
    .query("users")
    .withIndex("by_token", (q) => q.eq("tokenIdentifier", identity.tokenIdentifier))
    .unique();

  if (!user) {
    throw new Error("Authentication required. User profile not found.");
  }

  return { identity, user };
}

export async function requireOrProvisionUser(ctx) {
  const identity = await requireVerifiedIdentity(ctx);
  let user = await ctx.db
    .query("users")
    .withIndex("by_token", (q) => q.eq("tokenIdentifier", identity.tokenIdentifier))
    .unique();

  if (!user) {
    const now = Date.now();
    const userId = await ctx.db.insert("users", {
      name: identity.name || "Evenza User",
      tokenIdentifier: identity.tokenIdentifier,
      email: identity.email || "",
      profileImageUrl: identity.pictureUrl || undefined,
      hasCompletedOnboarding: false,
      freeEventsCreated: 0,
      plan: "free",
      subscriptionStatus: "active",
      createdAt: now,
      updatedAt: now,
    });
    user = await ctx.db.get(userId);
  }

  return { identity, user };
}

export async function checkEventAccess(ctx, event, user) {
  if (!event || !user) {
    return { isOwner: false, isTeamMember: false, organizer: null };
  }

  const isOwner = event.organizerId.toString() === user._id.toString();
  const organizer = await ctx.db.get(event.organizerId);

  const normalizedUserEmail = (user.email || "").trim().toLowerCase();
  const isTeamMember = Boolean(
    normalizedUserEmail &&
      organizer?.teamMembers?.some(
        (m) => (m.email || "").trim().toLowerCase() === normalizedUserEmail
      )
  );

  return { isOwner, isTeamMember, organizer };
}

export async function requireEventAccess(ctx, eventId, user, { ownerOnly = false } = {}) {
  const event = await ctx.db.get(eventId);
  if (!event) {
    throw new Error("Event not found.");
  }

  const { isOwner, isTeamMember, organizer } = await checkEventAccess(ctx, event, user);

  if (ownerOnly && !isOwner) {
    throw new Error("Unauthorized: Only the event owner can perform this action.");
  }

  if (!isOwner && !isTeamMember) {
    throw new Error("Unauthorized: You do not have organizer access to this event.");
  }

  return { event, organizer, isOwner, isTeamMember };
}

export function sanitizePublicEvent(event) {
  if (!event) return event;
  const { waitlist, ...safeEvent } = event;
  return {
    ...safeEvent,
    waitlistCount: Array.isArray(waitlist) ? waitlist.length : 0,
  };
}

export function isValidHttpUrl(value) {
  if (!value || typeof value !== "string") return false;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}
