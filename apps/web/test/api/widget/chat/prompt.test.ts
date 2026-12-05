import { describe, expect, it } from "vitest";
import { buildPrompt, I_DONT_KNOW } from "../../../../lib/chat/prompt";
import { estimateCostUsd } from "../../../../lib/chat/cost";

describe("buildPrompt", () => {
  it("rules, documents, at most 6 history messages, then the question", () => {
    const history = Array.from({ length: 9 }, (_, i) => ({
      role: (i % 2 ? "bot" : "visitor") as "bot" | "visitor",
      body: `m${i}`,
    }));
    const p = buildPrompt(["chunk"], history, "q?");
    expect(p).toHaveLength(2 + 6 + 1);
    expect(p[1]?.content).toContain("chunk");
    expect(p.slice(2, -1).map((m) => m.content)).toEqual(["m3", "m4", "m5", "m6", "m7", "m8"]);
    expect(p.at(-1)).toEqual({ role: "user", content: "q?" });
  });

  it("says so when there are no documents", () => {
    expect(buildPrompt([], [], "q")[1]?.content).toContain("(no documents)");
    expect(I_DONT_KNOW).toMatch(/^I don't know/);
  });
});

describe("estimateCostUsd", () => {
  it("prices known models and their snapshots; unknown → null", () => {
    expect(
      estimateCostUsd("gpt-4o-mini", { inputTokens: 1_000_000, outputTokens: 1_000_000 }),
    ).toBeCloseTo(0.75);
    expect(
      estimateCostUsd("gpt-4o-mini-2024-07-18", { inputTokens: 1000, outputTokens: 0 }),
    ).toBeCloseTo(0.00015);
    expect(estimateCostUsd("some-new-model", { inputTokens: 1, outputTokens: 1 })).toBeNull();
  });
});
