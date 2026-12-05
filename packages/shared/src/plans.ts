// Plan limits (project.md §5). This is the only place limits live.

export const PLANS = ["free", "pro"] as const;
export type Plan = (typeof PLANS)[number];

/** Which widget settings a plan may change from the defaults. */
export interface WidgetFeatures {
  /** Any button color (Free: default). */
  customButtonColor: boolean;
  /** Any corner (Free: bottom right). */
  anyPosition: boolean;
  /** Custom button label (Free: default). */
  customLabel: boolean;
  /** Fade, slide or scale (Free: fade). */
  anyAnimation: boolean;
  /** Custom header text (Free: default). */
  customHeaderText: boolean;
  /** Hide the "Powered by" badge (Free: shown). */
  hideBadge: boolean;
}

export interface PlanLimits {
  /** Projects per account. */
  projects: number;
  /** Visitor messages per project per month. */
  messagesPerMonth: number;
  /** Knowledge sources per project (files and pasted texts together). */
  knowledgeSources: number;
  widget: WidgetFeatures;
}

export const PLAN_LIMITS = {
  free: {
    projects: 1,
    messagesPerMonth: 100,
    knowledgeSources: 3,
    widget: {
      customButtonColor: false,
      anyPosition: false,
      customLabel: false,
      anyAnimation: false,
      customHeaderText: false,
      hideBadge: false,
    },
  },
  pro: {
    projects: 5,
    messagesPerMonth: 2_000,
    knowledgeSources: 25,
    widget: {
      customButtonColor: true,
      anyPosition: true,
      customLabel: true,
      anyAnimation: true,
      customHeaderText: true,
      hideBadge: true,
    },
  },
} as const satisfies Record<Plan, PlanLimits>;

/** True if the plan may change any widget setting, i.e. use the Customize page. */
export function canCustomizeWidget(plan: Plan): boolean {
  return Object.values(PLAN_LIMITS[plan].widget).some(Boolean);
}
