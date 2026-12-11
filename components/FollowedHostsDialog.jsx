"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { format } from "date-fns";
import { toast } from "sonner";
import {
  Calendar,
  ExternalLink,
  Loader2,
  MapPin,
  UserCheck,
  UserMinus,
  Users,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

function toSafeImageUrl(value) {
  if (!value || typeof value !== "string") return "";
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === "https:" || parsed.protocol === "http:"
      ? parsed.toString()
      : "";
  } catch {
    return "";
  }
}

export default function FollowedHostsDialog({ isOpen, onClose }) {
  const { isAuthenticated } = useConvexAuth();
  const [unfollowingId, setUnfollowingId] = useState(null);

  const followedHosts = useQuery(
    api.users.getMyFollowedOrganizers,
    isAuthenticated ? {} : "skip"
  );
  const unfollowOrganizer = useMutation(api.users.unfollowOrganizer);

  const handleUnfollow = async (organizerId, name) => {
    try {
      setUnfollowingId(organizerId);
      await unfollowOrganizer({ organizerId });
      toast.info(`Unfollowed ${name}`);
    } catch (err) {
      toast.error(err?.message || "Failed to unfollow organizer.");
    } finally {
      setUnfollowingId(null);
    }
  };

  const count = followedHosts?.length ?? 0;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose?.()}>
      <DialogContent className="w-[95vw] sm:max-w-lg max-h-[85vh] overflow-y-auto bg-zinc-950 border border-zinc-800 text-zinc-100 p-4 sm:p-6 rounded-2xl">
        <DialogHeader className="pb-3 border-b border-zinc-800/80 text-left">
          <DialogTitle className="flex items-center gap-2 text-base sm:text-lg text-white">
            <span className="p-1.5 rounded-lg bg-purple-600/20 border border-purple-500/30 text-purple-400">
              <UserCheck className="w-4 h-4" />
            </span>
            Following Hosts
            {isAuthenticated && followedHosts !== undefined && (
              <Badge
                variant="outline"
                className="ml-1 text-[11px] border-purple-500/40 text-purple-300 bg-purple-500/10"
              >
                {count}
              </Badge>
            )}
          </DialogTitle>
          <DialogDescription className="text-xs text-zinc-400">
            Organizers and hosts you follow on Evenza, along with their upcoming events.
          </DialogDescription>
        </DialogHeader>

        {!isAuthenticated ? (
          <div className="py-8 text-center space-y-2">
            <Users className="w-8 h-8 text-zinc-500 mx-auto" />
            <p className="text-sm text-zinc-300 font-medium">Sign in to view hosts you follow</p>
            <p className="text-xs text-zinc-500">
              Follow organizers on any event page to track their upcoming events.
            </p>
          </div>
        ) : followedHosts === undefined ? (
          <div className="py-10 flex flex-col items-center justify-center gap-2 text-zinc-400">
            <Loader2 className="w-6 h-6 animate-spin text-purple-400" />
            <span className="text-xs">Loading followed hosts...</span>
          </div>
        ) : followedHosts.length === 0 ? (
          <div className="py-8 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-zinc-900 border border-zinc-800 flex items-center justify-center mx-auto text-zinc-500">
              <Users className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-semibold text-zinc-200">
                You aren&apos;t following any hosts yet
              </p>
              <p className="text-xs text-zinc-400 max-w-xs mx-auto">
                Tap &ldquo;+ Follow Host&rdquo; on any event page to keep track of your favorite organizers.
              </p>
            </div>
            <Button
              size="sm"
              asChild
              onClick={() => onClose?.()}
              className="bg-purple-600 hover:bg-purple-500 text-white text-xs"
            >
              <Link href="/explore">Explore Events</Link>
            </Button>
          </div>
        ) : (
          <div className="space-y-3 pt-1">
            {followedHosts.map((host) => {
              const safeImg = toSafeImageUrl(host.profileImageUrl);
              const isBusy = unfollowingId === host.organizerId;
              return (
                <div
                  key={host.organizerId}
                  className="rounded-xl bg-zinc-900/70 border border-zinc-800 p-3.5 space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar className="w-10 h-10 border border-purple-500/30 shrink-0">
                        {safeImg && <AvatarImage src={safeImg} alt={host.name} />}
                        <AvatarFallback className="bg-purple-900 text-white font-bold text-sm">
                          {host.name.charAt(0).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <p className="font-semibold text-sm text-white truncate">{host.name}</p>
                        <p className="text-[11px] text-zinc-400">
                          {host.followersCount} follower{host.followersCount === 1 ? "" : "s"} ·{" "}
                          {host.upcomingEventsCount} upcoming event
                          {host.upcomingEventsCount === 1 ? "" : "s"}
                        </p>
                      </div>
                    </div>

                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={isBusy}
                      onClick={() => handleUnfollow(host.organizerId, host.name)}
                      className="h-7 text-[11px] gap-1 border-zinc-700 bg-zinc-950 text-zinc-300 hover:text-red-300 hover:border-red-500/40 shrink-0 self-start sm:self-center"
                    >
                      {isBusy ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <UserMinus className="w-3 h-3" />
                      )}
                      Unfollow
                    </Button>
                  </div>

                  {host.upcomingEvents?.length > 0 && (
                    <div className="space-y-1.5 pt-2 border-t border-zinc-800/80">
                      <span className="text-[10px] uppercase tracking-wider font-semibold text-zinc-500 block">
                        Upcoming Events
                      </span>
                      {host.upcomingEvents.map((ev) => (
                        <Link
                          key={ev._id}
                          href={`/events/${ev.slug}`}
                          onClick={() => onClose?.()}
                          className="flex items-center justify-between gap-2 rounded-lg bg-zinc-950/75 hover:bg-zinc-800/80 border border-zinc-800/70 px-2.5 py-2 transition-colors"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-zinc-200 truncate">
                              {ev.title}
                            </p>
                            <div className="flex items-center gap-2 text-[10px] text-zinc-400 mt-0.5">
                              <span className="flex items-center gap-1">
                                <Calendar className="w-3 h-3 text-purple-400" />
                                {format(new Date(ev.startDate), "MMM d")}
                              </span>
                              {ev.city && (
                                <span className="flex items-center gap-1 truncate">
                                  <MapPin className="w-3 h-3 text-zinc-500" />
                                  {ev.city}
                                </span>
                              )}
                            </div>
                          </div>
                          <ExternalLink className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
