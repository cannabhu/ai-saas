// Use the service client ONLY after the route has checked ownership
// (getOwnedProject) and the plan. It bypasses RLS: it can read and write
// every owner's rows. Server only; never import it from client code.
import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@askwell/db/types";
import { requireValue } from "./errors";
import { uncachedFetch } from "./fetch";

/**
 * Supabase client with the secret key (service_role). For visitor routes, the
 * Clerk webhook, knowledge processing, Storage and the limit functions.
 *
 * Throws `MissingEnvError` if the URL or `SUPABASE_SECRET_KEY` is missing.
 */
export function createServiceClient() {
  const url = requireValue("NEXT_PUBLIC_SUPABASE_URL", process.env.NEXT_PUBLIC_SUPABASE_URL);
  const secretKey = requireValue("SUPABASE_SECRET_KEY", process.env.SUPABASE_SECRET_KEY);

  return createClient<Database>(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    // Never share a read within a render (see fetch.ts).
    global: { fetch: uncachedFetch },
  });
}

export type ServiceClient = ReturnType<typeof createServiceClient>;
