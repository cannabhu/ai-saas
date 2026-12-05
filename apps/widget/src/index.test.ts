import { describe, expect, it } from "vitest";
import { WIDGET_VERSION, init } from "./index";

describe("widget stub", () => {
  it("exports a version and an init that does not throw", () => {
    expect(WIDGET_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
    expect(() => init()).not.toThrow();
  });
});
