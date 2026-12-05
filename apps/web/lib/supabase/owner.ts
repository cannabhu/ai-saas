import "server-only";
import { auth } from "@clerk/nextjs/server";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@askwell/db/types";
import { NotSignedInError, requireValue } from "./errors";
import { uncachedFetch } from "./fetch";

/**
 * Supabase client for the signed-in owner. Every request carries the owner's
 * Clerk session token (Supabase third-party auth), so RLS scopes every read to
 * their own rows (`auth.jwt()->>'sub'`). Use it for all owner reads.
 *
 * Throws `NotSignedInError` when nobody is signed in.
 */
export async function createOwnerClient() {
  const url = requireValue("NEXT_PUBLIC_SUPABASE_URL", process.env.NEXT_PUBLIC_SUPABASE_URL);
  const publishableKey = requireValue(
    "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );

  const session = await auth();
  if (!session.userId) throw new NotSignedInError();

  return createClient<Database>(url, publishableKey, {
    // Never share a read within a render (see fetch.ts).
    global: { fetch: uncachedFetch },
    // Called before every request, so a refreshed Clerk token is always used.
    async accessToken() {
      const token = await session.getToken();
      if (!token) throw new NotSignedInError();
      return token;
    },
  });
}

export type OwnerClient = Awaited<ReturnType<typeof createOwnerClient>>;
