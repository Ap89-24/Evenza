"use client";

import { useUser } from "@clerk/clerk-react";
import { useEffect } from "react";
import { useMutation } from "convex/react";
import { api } from "../convex/_generated/api";

export function useStoreUserEffect() {
  const { user, isLoaded } = useUser();
  const storeUser = useMutation(api.users.store);

  const userId = user?.id;
  const userName = user?.fullName || user?.firstName || "Evenza User";
  const userEmail = user?.primaryEmailAddress?.emailAddress || "";
  const userImage = user?.imageUrl || undefined;

  useEffect(() => {
    if (!isLoaded || !userId) {
      return;
    }

    async function syncUser() {
      try {
        await storeUser({
          clerkUserId: userId,
          name: userName,
          email: userEmail,
          profileImageUrl: userImage,
        });
      } catch (err) {
        console.warn("Could not sync user to Convex:", err);
      }
    }

    syncUser();
  }, [isLoaded, userId, userName, userEmail, userImage, storeUser]);

  return {
    isLoading: !isLoaded,
    isAuthenticated: !!userId,
  };
}
