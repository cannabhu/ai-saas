import { PLAN_LIMITS, type Plan, type WidgetFeatures } from "@askwell/shared";

export interface PricingRow {
  label: string;
  free: string;
  pro: string;
}

const formatCount = (n: number) => n.toLocaleString("en-US");

/** Number rows: the value is read from PLAN_LIMITS. */
const COUNT_ROWS: ReadonlyArray<{
  label: string;
  key: "projects" | "messagesPerMonth" | "knowledgeSources";
}> = [
  { label: "Projects", key: "projects" },
  { label: "Messages / month (per project)", key: "messagesPerMonth" },
  { label: "Knowledge sources (per project, files + pasted text)", key: "knowledgeSources" },
];

/** Widget rows: PLAN_LIMITS says whether the plan unlocks the setting; the text says what that means. */
const WIDGET_ROWS: ReadonlyArray<{
  label: string;
  feature: keyof WidgetFeatures;
  locked: string;
  unlocked: string;
}> = [
  { label: "Button color", feature: "customButtonColor", locked: "Default", unlocked: "Any" },
  {
    label: "Button position",
    feature: "anyPosition",
    locked: "Bottom right",
    unlocked: "Any corner",
  },
  { label: "Button label", feature: "customLabel", locked: "Default", unlocked: "Custom" },
  {
    label: "Open animation",
    feature: "anyAnimation",
    locked: "Fade",
    unlocked: "Fade / slide / scale",
  },
  { label: "Header text", feature: "customHeaderText", locked: "Default", unlocked: "Custom" },
  { label: '"Powered by" badge', feature: "hideBadge", locked: "Shown", unlocked: "Hidden" },
];

function valueFor(plan: Plan, row: (typeof WIDGET_ROWS)[number]): string {
  return PLAN_LIMITS[plan].widget[row.feature] ? row.unlocked : row.locked;
}

/** Every row of project.md §5, in order, with Free and Pro values. */
export function pricingRows(): PricingRow[] {
  return [
    ...COUNT_ROWS.map(({ label, key }) => ({
      label,
      free: formatCount(PLAN_LIMITS.free[key]),
      pro: formatCount(PLAN_LIMITS.pro[key]),
    })),
    ...WIDGET_ROWS.map((row) => ({
      label: row.label,
      free: valueFor("free", row),
      pro: valueFor("pro", row),
    })),
  ];
}
