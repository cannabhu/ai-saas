import { describe, expect, it } from "vitest";
import { USAGE_WARNING_RATIO, usageLevel } from "../../components/usage/usage-list";

describe("usageLevel", () => {
  it("is ok under the warning line, warning from it, reached at the limit", () => {
    expect(USAGE_WARNING_RATIO).toBe(0.8);
    expect(usageLevel(0, 100)).toBe("ok");
    expect(usageLevel(79, 100)).toBe("ok");
    expect(usageLevel(80, 100)).toBe("warning");
    expect(usageLevel(99, 100)).toBe("warning");
    expect(usageLevel(100, 100)).toBe("reached");
    expect(usageLevel(150, 100)).toBe("reached");
  });

  it("trusts the server's limitReached flag, and treats a zero limit as reached", () => {
    expect(usageLevel(10, 100, true)).toBe("reached");
    expect(usageLevel(0, 0)).toBe("reached");
  });
});
