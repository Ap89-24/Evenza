import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import {
  getAuthenticatedUser,
  requireAuthenticatedUser,
  requireOrProvisionUser,
  checkEventAccess,
  requireEventAccess,
  sanitizePublicEvent,
} from "./lib/auth";
import {
  sanitizeGateName,
  evaluateEventIntelligenceInternal,
} from "./intelligence";

const generateQRCode = () => {
  const bytes = new Uint8Array(6);
  globalThis.crypto.getRandomValues(bytes);
  const randomToken = Array.from(bytes, (b) => b.toString(36).padStart(2, "0"))
    .join("")
    .slice(0, 10)
    .toUpperCase();
  return `EVT-${Date.now()}-${randomToken}`;
};

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const registerForEvent = mutation({
  args: {
    eventId: v.id("events"),
    attendeeName: v.string(),
    attendeeEmail: v.string(),
    ticketTypeId: v.optional(v.string()),
    ticketTypeName: v.optional(v.string()),
    ticketQuantity: v.optional(v.number()),
  },

  handler: async (ctx, args) => {
    const { user } = await requireOrProvisionUser(ctx);

    const attendeeName = args.attendeeName.trim();
    const attendeeEmail = args.attendeeEmail.trim().toLowerCase();
    if (!attendeeName) {
      throw new Error("Attendee name is required.");
    }
    if (!EMAIL_REGEX.test(attendeeEmail)) {
      throw new Error("Please provide a valid email address.");
    }

    const quantity = args.ticketQuantity ?? 1;
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 5) {
      throw new Error("Ticket quantity must be a whole number between 1 and 5.");
    }

    const event = await ctx.db.get(args.eventId);
    if (!event) {
      throw new Error("Event not found...");
    }

    // Fetch organizer and event tier to enforce server-side attendee capacity
    const organizer = await ctx.db.get(event.organizerId);
    const organizerPlan = organizer?.plan || "free";
    const TIER_ATTENDEE_LIMITS = {
      free_launch: 50,
      starter: 250,
      professional: 500,
      business: 1000,
    };
    const effectiveTier =
      organizerPlan === "pro" ? "business" : event.eventTier || "free_launch";
    const maxAttendeeLimit = TIER_ATTENDEE_LIMITS[effectiveTier] || 50;

    // Check if event capacity or plan attendee limit is reached
    if (event.registrationCount >= event.capacity || event.registrationCount >= maxAttendeeLimit) {
      throw new Error(
        `This event has reached its attendee limit (${Math.min(event.capacity, maxAttendeeLimit)} attendees).`
      );
    }

    // Check for existing user registration in the event
    const existingRegistrations = await ctx.db
      .query("registrations")
      .withIndex("by_event_user", (q) =>
        q.eq("eventId", args.eventId).eq("userId", user._id)
      )
      .collect();

    const activeExisting = existingRegistrations.find((r) => r.status === "registered");
    if (activeExisting) {
      throw new Error("You are already registered for this event...");
    }

    // Determine price & offline payment expectations (Zero Razorpay for Tickets)
    let unitPrice = 0;
    let resolvedTicketTypeName = args.ticketTypeName;
    if (event.ticketType === "paid") {
      if (args.ticketTypeId && event.tickets) {
        const foundTier = event.tickets.find((t) => t.id === args.ticketTypeId);
        unitPrice = foundTier ? foundTier.price : event.ticketPrice || 0;
        if (foundTier?.name) {
          resolvedTicketTypeName = foundTier.name;
        }
      } else {
        unitPrice = event.ticketPrice || 0;
      }
    }

    const amountDue = unitPrice * quantity;
    const initialPaymentStatus = event.ticketType === "paid" ? "pay_at_venue" : "paid_at_venue";
    const now = Date.now();
    const initialHistoryEntry = {
      status: initialPaymentStatus,
      timestamp: now,
      recordedBy: "Evenza Booking System (Pay-At-Venue Policy)",
      amount: 0,
      note:
        event.ticketType === "paid"
          ? `Booking confirmed for ${quantity} ticket(s). ₹${amountDue} due offline directly to organizer at venue.`
          : "Free event ticket confirmed.",
    };

    const qrCode = generateQRCode();
    let registrationId;

    // Reuse previously cancelled registration row if present to preserve unique (eventId, userId)
    const cancelledExisting = existingRegistrations[0];
    if (cancelledExisting) {
      await ctx.db.patch(cancelledExisting._id, {
        attendeeName,
        attendeeEmail,
        qrCode,
        checkedIn: false,
        checkedInAt: undefined,
        status: "registered",
        registeredAt: now,
        ticketTypeId: args.ticketTypeId,
        ticketTypeName: resolvedTicketTypeName,
        ticketQuantity: quantity,
        bookingStatus: "confirmed",
        paymentStatus: initialPaymentStatus,
        amountDue,
        amountPaid: 0,
        paymentHistory: [
          ...(cancelledExisting.paymentHistory || []),
          initialHistoryEntry,
        ],
      });
      registrationId = cancelledExisting._id;
    } else {
      registrationId = await ctx.db.insert("registrations", {
        eventId: args.eventId,
        userId: user._id,
        attendeeName,
        attendeeEmail,
        qrCode,
        checkedIn: false,
        status: "registered",
        registeredAt: now,
        ticketTypeId: args.ticketTypeId,
        ticketTypeName: resolvedTicketTypeName,
        ticketQuantity: quantity,
        bookingStatus: "confirmed",
        paymentStatus: initialPaymentStatus,
        amountDue,
        amountPaid: 0,
        paymentHistory: [initialHistoryEntry],
      });
    }

    // Update the event registration count
    await ctx.db.patch(args.eventId, {
      registrationCount: event.registrationCount + 1,
    });

    // Update rule-based registration trend monitoring without blocking registration
    await evaluateEventIntelligenceInternal(ctx, args.eventId);

    return registrationId;
  },
});

export const joinWaitlist = mutation({
  args: {
    eventId: v.id("events"),
    name: v.string(),
    email: v.string(),
  },
  handler: async (ctx, args) => {
    await requireOrProvisionUser(ctx);

    const name = args.name.trim();
    const email = args.email.trim().toLowerCase();
    if (!name) {
      throw new Error("Name is required to join the waitlist.");
    }
    if (!EMAIL_REGEX.test(email)) {
      throw new Error("Please provide a valid email address.");
    }

    const event = await ctx.db.get(args.eventId);
    if (!event) throw new Error("Event not found");

    const currentWaitlist = event.waitlist || [];
    if (currentWaitlist.some((w) => w.email.toLowerCase() === email)) {
      return { success: true, message: "You are already on the waitlist for this event." };
    }

    const updatedWaitlist = [
      ...currentWaitlist,
      { name, email, joinedAt: Date.now() },
    ];

    await ctx.db.patch(args.eventId, { waitlist: updatedWaitlist });
    return {
      success: true,
      message: "Successfully joined waitlist! We will notify you if a slot opens.",
    };
  },
});

// Check if current authenticated user is registered for an event
export const checkRegistration = query({
  args: {
    eventId: v.id("events"),
  },
  handler: async (ctx, args) => {
    const user = await getAuthenticatedUser(ctx);
    if (!user) return null;

    const registrations = await ctx.db
      .query("registrations")
      .withIndex("by_event_user", (q) =>
        q.eq("eventId", args.eventId).eq("userId", user._id)
      )
      .collect();

    const active = registrations.find((r) => r.status === "registered");
    return active || null;
  },
});

export const getMyRegistrations = query({
  handler: async (ctx) => {
    const user = await getAuthenticatedUser(ctx);
    if (!user) {
      return [];
    }

    const registrations = await ctx.db
      .query("registrations")
      .withIndex("by_user", (q) => q.eq("userId", user._id))
      .order("desc")
      .collect();

    const activeRegistrations = registrations.filter((reg) => reg.status === "registered");

    const registrationWithEvent = await Promise.all(
      activeRegistrations.map(async (reg) => {
        const event = await ctx.db.get(reg.eventId);
        return { ...reg, event: event ? sanitizePublicEvent(event) : null };
      })
    );

    return registrationWithEvent.filter((item) => item.event !== null);
  },
});

export const deleteRegistration = mutation({
  args: {
    registrationId: v.id("registrations"),
  },

  handler: async (ctx, args) => {
    const { user } = await requireAuthenticatedUser(ctx);

    const registration = await ctx.db.get(args.registrationId);
    if (!registration) {
      throw new Error("Registration not found");
    }

    if (registration.userId.toString() !== user._id.toString()) {
      throw new Error("You can only cancel your own registration");
    }

    if (registration.status === "cancelled") {
      return { success: true, alreadyCancelled: true };
    }

    const event = await ctx.db.get(registration.eventId);
    if (!event) {
      throw new Error("Event not found");
    }

    // Update registration status
    await ctx.db.patch(args.registrationId, {
      status: "cancelled",
      bookingStatus: "cancelled",
    });

    // Decrement registration count safely
    if (event.registrationCount > 0) {
      await ctx.db.patch(registration.eventId, {
        registrationCount: event.registrationCount - 1,
      });
    }

    return { success: true };
  },
});

export const checkInAttendee = mutation({
  args: {
    qrCode: v.string(),
    eventId: v.optional(v.id("events")),
    gateName: v.optional(v.string()),
    markAsPaid: v.optional(v.boolean()),
    amountPaid: v.optional(v.number()),
    paymentMethod: v.optional(v.union(v.literal("cash"), v.literal("upi"), v.literal("other"))),
    paymentNotes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { user } = await requireAuthenticatedUser(ctx);

    const qrCode = args.qrCode.trim();
    if (!qrCode) {
      throw new Error("QR code is required.");
    }
    const gateName = sanitizeGateName(args.gateName);

    const registration = await ctx.db
      .query("registrations")
      .withIndex("by_qrCode", (q) => q.eq("qrCode", qrCode))
      .unique();

    if (!registration) {
      throw new Error(`Invalid QR code / Ticket ID: "${qrCode}". No registration found.`);
    }

    const event = await ctx.db.get(registration.eventId);
    if (!event) {
      throw new Error("Event not found for this ticket.");
    }

    if (args.eventId && registration.eventId.toString() !== args.eventId.toString()) {
      throw new Error(
        `This ticket is for a different event ("${event.title}"). Cannot check in here.`
      );
    }

    // Verify organizer or authorized team member
    const { isOwner, isTeamMember } = await checkEventAccess(ctx, event, user);
    if (!isOwner && !isTeamMember) {
      throw new Error("You are not authorized to check in attendees for this event.");
    }

    if (registration.status === "cancelled" || registration.bookingStatus === "cancelled") {
      await ctx.db.insert("scanLogs", {
        eventId: event._id,
        registrationId: registration._id,
        scannedByUserId: user._id,
        gateName,
        qrCode,
        outcome: "cancelled",
        scannedAt: Date.now(),
      });
      await evaluateEventIntelligenceInternal(ctx, event._id);

      return {
        success: false,
        isCancelled: true,
        message: "This registration was cancelled and cannot be admitted.",
        registration,
        event: { title: event.title },
      };
    }

    const isPendingPayment =
      registration.paymentStatus === "pay_at_venue" ||
      registration.paymentStatus === "unpaid";

    // Prevent duplicate check-ins unless completing a pending offline payment for an active scan
    if (registration.checkedIn && !(args.markAsPaid && isPendingPayment)) {
      await ctx.db.insert("scanLogs", {
        eventId: event._id,
        registrationId: registration._id,
        scannedByUserId: user._id,
        gateName,
        qrCode,
        outcome: "duplicate",
        scannedAt: Date.now(),
      });
      await evaluateEventIntelligenceInternal(ctx, event._id);

      return {
        success: false,
        alreadyCheckedIn: true,
        checkedInAt: registration.checkedInAt,
        message: `Attendee ${registration.attendeeName} was ALREADY checked in!`,
        registration,
        event: { title: event.title, startDate: event.startDate },
      };
    }

    if (
      args.amountPaid !== undefined &&
      (!Number.isFinite(args.amountPaid) || args.amountPaid < 0)
    ) {
      throw new Error("Amount paid cannot be negative.");
    }

    const patchData = {
      checkedIn: true,
      checkedInAt: registration.checkedInAt || Date.now(),
      bookingStatus: "attended",
    };

    let paymentRecorded = false;
    if (args.markAsPaid) {
      const amount =
        typeof args.amountPaid === "number" ? args.amountPaid : registration.amountDue || 0;
      const method = args.paymentMethod || "cash";
      const currentHistory = registration.paymentHistory || [];

      patchData.paymentStatus = "paid_at_venue";
      patchData.amountPaid = amount;
      patchData.paidAtVenueTime = Date.now();
      patchData.paymentMethodOffline = method;
      patchData.collectedByUserId = user._id;
      patchData.collectedByName = user.name || "Organizer";
      patchData.paymentNotes =
        args.paymentNotes || "Offline payment received at venue gate during check-in.";
      patchData.paymentHistory = [
        ...currentHistory,
        {
          status: "paid_at_venue",
          timestamp: Date.now(),
          recordedBy: user.name || "Organizer",
          amount,
          method,
          note:
            args.paymentNotes || "Offline payment collected at venue gate via QR check-in.",
        },
      ];
      paymentRecorded = true;
    }

    await ctx.db.patch(registration._id, patchData);

    await ctx.db.insert("scanLogs", {
      eventId: event._id,
      registrationId: registration._id,
      scannedByUserId: user._id,
      gateName,
      qrCode,
      outcome: "success",
      scannedAt: Date.now(),
    });
    await evaluateEventIntelligenceInternal(ctx, event._id);

    return {
      success: true,
      message: `${registration.attendeeName} checked in successfully!`,
      paymentRecorded,
      registration: { ...registration, ...patchData },
      event: { title: event.title, startDate: event.startDate },
    };
  },
});

// Authenticated lookup for ticket details by QR code (restricted to ticket owner or event staff)
export const getTicketDetailsByQR = query({
  args: {
    qrCode: v.string(),
    eventId: v.optional(v.id("events")),
  },
  handler: async (ctx, args) => {
    const { user } = await requireAuthenticatedUser(ctx);

    if (!args.qrCode || !args.qrCode.trim()) return null;

    const qrCode = args.qrCode.trim();
    const registration = await ctx.db
      .query("registrations")
      .withIndex("by_qrCode", (q) => q.eq("qrCode", qrCode))
      .unique();

    if (!registration) {
      return { found: false, message: `Ticket "${qrCode}" not found.` };
    }

    const event = await ctx.db.get(registration.eventId);
    if (!event) {
      return { found: false, message: "Associated event not found." };
    }

    const { isOwner, isTeamMember } = await checkEventAccess(ctx, event, user);
    const isTicketOwner = registration.userId.toString() === user._id.toString();

    if (!isTicketOwner && !isOwner && !isTeamMember) {
      throw new Error("Unauthorized: You do not have permission to view this ticket.");
    }

    const isEventMatch =
      !args.eventId || registration.eventId.toString() === args.eventId.toString();

    return {
      found: true,
      isEventMatch,
      registration,
      event: {
        _id: event._id,
        title: event.title,
        startDate: event.startDate,
        city: event.city,
      },
    };
  },
});

export const getEventRegistrations = query({
  args: {
    eventId: v.id("events"),
  },
  handler: async (ctx, args) => {
    const user = await getAuthenticatedUser(ctx);
    if (!user) {
      return [];
    }

    const event = await ctx.db.get(args.eventId);
    if (!event) {
      return [];
    }

    // Verify organizer or authorized team member
    const { isOwner, isTeamMember } = await checkEventAccess(ctx, event, user);
    if (!isOwner && !isTeamMember) {
      return [];
    }

    const registrations = await ctx.db
      .query("registrations")
      .withIndex("by_event", (q) => q.eq("eventId", args.eventId))
      .collect();

    return registrations;
  },
});

// -------------------------------------------------------------
// Offline Ticket Payment Collection Mutations (Zero Razorpay for Tickets)
// -------------------------------------------------------------

export const markTicketAsPaidAtVenue = mutation({
  args: {
    registrationId: v.id("registrations"),
    amountPaid: v.number(),
    paymentMethod: v.union(v.literal("cash"), v.literal("upi"), v.literal("other")),
    paymentNotes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { user } = await requireAuthenticatedUser(ctx);

    if (!Number.isFinite(args.amountPaid) || args.amountPaid < 0) {
      throw new Error("Amount paid must be a valid non-negative number.");
    }

    const registration = await ctx.db.get(args.registrationId);
    if (!registration) throw new Error("Registration not found.");

    await requireEventAccess(ctx, registration.eventId, user);

    const currentHistory = registration.paymentHistory || [];
    const updatedHistory = [
      ...currentHistory,
      {
        status: "paid_at_venue",
        timestamp: Date.now(),
        recordedBy: user.name || "Organizer",
        amount: args.amountPaid,
        method: args.paymentMethod,
        note: args.paymentNotes || "Offline ticket payment received at venue.",
      },
    ];

    await ctx.db.patch(registration._id, {
      paymentStatus: "paid_at_venue",
      amountPaid: args.amountPaid,
      paidAtVenueTime: Date.now(),
      paymentMethodOffline: args.paymentMethod,
      collectedByUserId: user._id,
      collectedByName: user.name || "Organizer",
      paymentNotes: args.paymentNotes,
      paymentHistory: updatedHistory,
    });

    return { success: true, message: "Offline ticket payment recorded successfully!" };
  },
});

export const correctTicketPaymentStatus = mutation({
  args: {
    registrationId: v.id("registrations"),
    newStatus: v.union(v.literal("unpaid"), v.literal("pay_at_venue"), v.literal("refunded")),
    reason: v.string(),
  },
  handler: async (ctx, args) => {
    const { user } = await requireAuthenticatedUser(ctx);

    const registration = await ctx.db.get(args.registrationId);
    if (!registration) throw new Error("Registration not found.");

    await requireEventAccess(ctx, registration.eventId, user);

    const currentHistory = registration.paymentHistory || [];
    const updatedHistory = [
      ...currentHistory,
      {
        status: args.newStatus,
        timestamp: Date.now(),
        recordedBy: user.name || "Organizer",
        amount: args.newStatus === "refunded" ? registration.amountPaid : 0,
        note: `Payment Status Correction: ${args.reason}`,
      },
    ];

    await ctx.db.patch(registration._id, {
      paymentStatus: args.newStatus,
      amountPaid: args.newStatus === "paid_at_venue" ? registration.amountPaid : 0,
      paymentHistory: updatedHistory,
    });

    return { success: true, message: `Ticket payment status corrected to ${args.newStatus}.` };
  },
});
