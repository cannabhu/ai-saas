import "server-only";
import { PUBLIC_KEY_PREFIX } from "@askwell/shared";

/** A public key as the app issues them: `pk_` then letters and digits. */
const KEY_PATTERN = new RegExp(`^${PUBLIC_KEY_PREFIX}[A-Za-z0-9]+$`);

/**
 * The public key of the Askwell project the landing page runs its own widget with
 * (docs/project.md §6.1, §11). Server only, read at request time: it's per-environment
 * config, never a `NEXT_PUBLIC_*` variable baked into the bundle. Null when it's unset
 * or not a public key, so the landing falls back to the static preview.
 */
export function landingWidgetKey(
  env: Readonly<Record<string, string | undefined>> = process.env,
): string | null {
  const key = env.LANDING_WIDGET_KEY?.trim();
  return key && KEY_PATTERN.test(key) ? key : null;
}
