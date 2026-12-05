import { v } from "convex/values";
import { query } from "./_generated/server";
import { checkEventAccess, getAuthenticatedUser, sanitizePublicEvent } from "./lib/auth";

export const getEventDashboard = query({
  args: {
    eventId: v.id("events"),
  },
  handler: async (ctx, args) => {
    const user = await getAuthenticatedUser(ctx);
    if (!user) {
      return null;
    }

    const event = await ctx.db.get(args.eventId);
    if (!event) {
      return null;
    }

    const { isOwner, isTeamMember } = await checkEventAccess(ctx, event, user);
    if (!isOwner && !isTeamMember) {
      return null;
    }

    const registrations = await ctx.db
      .query("registrations")
      .withIndex("by_event", (q) => q.eq("eventId", args.eventId))
      .collect();

    const totalRegistrations = registrations.filter(
      (reg) => reg.status === "registered"
    ).length;

    const checkedInCount = registrations.filter(
      (reg) => reg.checkedIn && reg.status === "registered"
    ).length;

    const pendingCount = totalRegistrations - checkedInCount;

    let totalRevenue = 0;
    let paidAtVenueCount = 0;
    let unpaidCount = 0;

    registrations.forEach((reg) => {
      if (reg.status === "registered") {
        if (reg.paymentStatus === "paid_at_venue") {
          paidAtVenueCount++;
          totalRevenue += reg.amountPaid || reg.amountDue || event.ticketPrice || 0;
        } else if (
          reg.paymentStatus === "pay_at_venue" ||
          reg.paymentStatus === "unpaid"
        ) {
          unpaidCount++;
        }
      }
    });

    if (totalRevenue === 0 && event.ticketType === "paid" && event.ticketPrice) {
      totalRevenue = checkedInCount * event.ticketPrice;
    }

    const checkedInRate =
      totalRegistrations > 0
        ? Math.round((checkedInCount / totalRegistrations) * 100)
        : 0;

    const now = Date.now();
    const timeUntilEvent = event.startDate - now;
    const hoursUntilEvent = Math.max(
      0,
      Math.floor(timeUntilEvent / (1000 * 60 * 60))
    );

    const today = new Date().setHours(0, 0, 0, 0);
    const startDay = new Date(event.startDate).setHours(0, 0, 0, 0);
    const endDay = new Date(event.endDate).setHours(0, 0, 0, 0);
    const isEventToday = today >= startDay && today <= endDay;
    const isEventPast = event.endDate < now;

    return {
      event: sanitizePublicEvent(event),
      stats: {
        totalRegistrations,
        checkedInCount,
        pendingCount,
        paidAtVenueCount,
        unpaidCount,
        capacity: event.capacity,
        checkedInRate,
        totalRevenue,
        hoursUntilEvent,
        isEventToday,
        isEventPast,
      },
    };
  },
});
