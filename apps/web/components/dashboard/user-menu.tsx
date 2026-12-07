"use client";

import { UserButton, useUser } from "@clerk/nextjs";

/**
 * The account: Clerk's user button, with the owner's name and email beside it.
 * Signing out goes to /sign-in (ClerkProvider's afterSignOutUrl).
 */
export function UserMenu() {
  const { user } = useUser();
  const email = user?.primaryEmailAddress?.emailAddress ?? "";
  const name = user?.fullName || email;

  return (
    <div data-slot="user-menu" className="flex min-w-0 items-center gap-3 px-2 py-1">
      <div className="flex size-8 shrink-0 items-center justify-center">
        <UserButton />
      </div>
      {user ? (
        <div className="min-w-0 flex-1 leading-tight">
          <p className="truncate text-sm font-medium" title={name}>
            {name}
          </p>
          {email && email !== name ? (
            <p className="truncate text-xs text-muted" title={email}>
              {email}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
