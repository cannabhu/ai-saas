import { describe, expect, it } from "vitest";
import { buttonClasses } from "./button";

describe("Button motion", () => {
  it.each(["primary", "secondary", "ghost"] as const)(
    "%s has a hover lift and press feedback, motion-safe only",
    (variant) => {
      const classes = buttonClasses(variant).split(" ");
      expect(classes).toContain("motion-safe:not-disabled:hover:-translate-y-px");
      expect(classes).toContain("motion-safe:not-disabled:active:scale-[0.97]");
      // No unguarded transform: reduced motion keeps buttons still.
      expect(
        classes.filter((c) => /(translate|scale)-/.test(c) && !c.startsWith("motion-safe:")),
      ).toEqual([]);
    },
  );

  it("transitions translate and scale only when motion is allowed", () => {
    const classes = buttonClasses().split(" ");
    const always = classes.filter((c) => c.startsWith("transition-["));
    expect(always).toHaveLength(1);
    expect(always[0]).not.toMatch(/translate|scale/);
    expect(
      classes.some((c) => c.startsWith("motion-safe:transition-[") && c.includes("translate")),
    ).toBe(true);
  });

  it("keeps the focus ring", () => {
    expect(buttonClasses()).toContain("focus-visible:outline-ring");
  });
});
