import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { PLAN_LIMITS } from "@askwell/shared";
import { Pricing, pricingRows } from "../../components/landing";

afterEach(cleanup);

const fmt = (n: number) => n.toLocaleString("en-US");

function renderedRows() {
  render(<Pricing />);
  const table = screen.getByRole("table");
  return within(table)
    .getAllByRole("row")
    .slice(1)
    .map((tr) => {
      const label = within(tr).getByRole("rowheader").textContent;
      const [free, pro] = within(tr)
        .getAllByRole("cell")
        .map((td) => td.textContent);
      return { label, free, pro };
    });
}

describe("pricing", () => {
  it("lists every row of project.md §5, in order", () => {
    expect(renderedRows().map((r) => r.label)).toEqual([
      "Projects",
      "Messages / month (per project)",
      "Knowledge sources (per project, files + pasted text)",
      "Button color",
      "Button position",
      "Button label",
      "Open animation",
      "Header text",
      '"Powered by" badge',
    ]);
  });

  it("renders the limits from PLAN_LIMITS", () => {
    const rows = renderedRows();
    const byLabel = Object.fromEntries(rows.map((r) => [r.label, r]));
    expect(byLabel["Projects"]).toMatchObject({
      free: fmt(PLAN_LIMITS.free.projects),
      pro: fmt(PLAN_LIMITS.pro.projects),
    });
    expect(byLabel["Messages / month (per project)"]).toMatchObject({
      free: fmt(PLAN_LIMITS.free.messagesPerMonth),
      pro: fmt(PLAN_LIMITS.pro.messagesPerMonth),
    });
    expect(byLabel["Knowledge sources (per project, files + pasted text)"]).toMatchObject({
      free: fmt(PLAN_LIMITS.free.knowledgeSources),
      pro: fmt(PLAN_LIMITS.pro.knowledgeSources),
    });
  });

  it("widget rows follow the PLAN_LIMITS flags", () => {
    const byLabel = Object.fromEntries(renderedRows().map((r) => [r.label, r]));
    expect(byLabel['"Powered by" badge']).toEqual({
      label: '"Powered by" badge',
      free: PLAN_LIMITS.free.widget.hideBadge ? "Hidden" : "Shown",
      pro: PLAN_LIMITS.pro.widget.hideBadge ? "Hidden" : "Shown",
    });
    expect(byLabel["Button position"]?.free).toBe(
      PLAN_LIMITS.free.widget.anyPosition ? "Any corner" : "Bottom right",
    );
  });

  it("matches project.md §5 today", () => {
    expect(pricingRows()).toEqual([
      { label: "Projects", free: "1", pro: "5" },
      { label: "Messages / month (per project)", free: "100", pro: "2,000" },
      {
        label: "Knowledge sources (per project, files + pasted text)",
        free: "3",
        pro: "25",
      },
      { label: "Button color", free: "Default", pro: "Any" },
      { label: "Button position", free: "Bottom right", pro: "Any corner" },
      { label: "Button label", free: "Default", pro: "Custom" },
      { label: "Open animation", free: "Fade", pro: "Fade / slide / scale" },
      { label: "Header text", free: "Default", pro: "Custom" },
      { label: '"Powered by" badge', free: "Shown", pro: "Hidden" },
    ]);
  });
});
