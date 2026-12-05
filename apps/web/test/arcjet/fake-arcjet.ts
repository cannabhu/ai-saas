import { vi } from "vitest";

/** Just enough of an ArcjetDecision for lib/arcjet. */
export type FakeDecision = {
  isDenied: () => boolean;
  isErrored: () => boolean;
  reason: { isRateLimit: () => boolean; isPromptInjection: () => boolean; message?: string };
};

function decision(kind: "allow" | "rate_limit" | "injection" | "error"): FakeDecision {
  return {
    isDenied: () => kind === "rate_limit" || kind === "injection",
    isErrored: () => kind === "error",
    reason: {
      isRateLimit: () => kind === "rate_limit",
      isPromptInjection: () => kind === "injection",
      message: kind === "error" ? "Decide API timed out" : undefined,
    },
  };
}

export const decisions = {
  allow: () => decision("allow"),
  rateLimit: () => decision("rate_limit"),
  injection: () => decision("injection"),
  error: () => decision("error"),
};

export const arcjetFake = {
  protect: vi.fn<(req: Request, props: Record<string, unknown>) => Promise<FakeDecision>>(),
  options: [] as Array<{ key: string; characteristics: readonly string[]; rules: unknown[] }>,
};

/** vi.mock("@arcjet/next", () => arcjetModule) */
export const arcjetModule = {
  default: (options: { key: string; characteristics: readonly string[]; rules: unknown[] }) => {
    arcjetFake.options.push(options);
    return { protect: arcjetFake.protect };
  },
  fixedWindow: (o: Record<string, unknown>) => [{ type: "RATE_LIMIT", ...o }],
  detectPromptInjection: (o: Record<string, unknown>) => [
    { type: "PROMPT_INJECTION_DETECTION", ...o },
  ],
};
