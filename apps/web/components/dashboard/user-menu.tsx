"use client";

import { UserButton } from "@clerk/nextjs";

/** Clerk's user button. Signing out goes to /sign-in (ClerkProvider's afterSignOutUrl). */
export function UserMenu() {
  return <UserButton />;
}
