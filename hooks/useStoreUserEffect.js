"use client";

import { useUser } from "@clerk/nextjs";
import { useEffect } from "react";
import { useConvexAuth, useMutation } from "convex/react";
import { api } from "../convex/_generated/api";

export function useStoreUserEffect() {
  const { user, isLoaded } = useUser();
  const { isAuthenticated, isLoading: isConvexLoading } = useConvexAuth();
  const storeUser = useMutation(api.users.store);

  const userName = user?.fullName || user?.firstName || "Evenza User";
  const userEmail = user?.primaryEmailAddress?.emailAddress || "";
  const userImage = user?.imageUrl || undefined;

  useEffect(() => {
    if (!isLoaded || !isAuthenticated || !user) {
      return;
    }

    async function syncUser() {
      try {
        await storeUser({
          name: userName,
          email: userEmail,
          profileImageUrl: userImage,
        });
      } catch (err) {
        console.warn("Could not sync user to Convex:", err);
      }
    }

    syncUser();
  }, [isLoaded, isAuthenticated, user, userName, userEmail, userImage, storeUser]);

  return {
    isLoading: !isLoaded || isConvexLoading,
    isAuthenticated,
  };
}
