import { act, cleanup, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PLAN_LIMITS } from "@askwell/shared";

const ensureAccount = vi.hoisted(() => vi.fn());
const router = vi.hoisted(() => ({ refresh: vi.fn(), replace: vi.fn() }));
const pricingTable = vi.hoisted(() => vi.fn());
const subscriptionDetails = vi.hoisted(() => vi.fn());

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ useRouter: () => router, unstable_rethrow: vi.fn() }));
vi.mock("../../lib/accounts/ensure-account", () => ({ ensureAccount }));
vi.mock("@clerk/nextjs", () => ({
  Show: ({ children }: { children: ReactNode }) => <>{children}</>,
  PricingTable: (props: Record<string, unknown>) => {
    pricingTable(props);
    return <div data-testid="pricing-table">Free · Pro</div>;
  },
}));
vi.mock("@clerk/nextjs/experimental", () => ({
  SubscriptionDetailsButton: (props: { children: ReactNode }) => {
    subscriptionDetails(props);
    return <div data-testid="subscription-details">{props.children}</div>;
  },
}));

const { default: BillingPage } = await import("../../app/dashboard/billing/page");
const { default: BillingLoading } = await import("../../app/dashboard/billing/loading");
const { planSummary } = await import("../../components/billing/plan-copy");
const { REFRESH_INTERVAL_MS, REFRESH_TIMEOUT_MS } =
  await import("../../components/billing/use-plan-refresh");

const account = (plan: "free" | "pro") => ({ clerkUserId: "user_a", plan, createdAt: "x" });

async function renderPage(search: { upgrade?: string } = {}) {
  return render(await BillingPage({ searchParams: Promise.resolve(search) }));
}

beforeEach(() => {
  vi.clearAllMocks();
  ensureAccount.mockResolvedValue(account("free"));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("billing page", () => {
  it("reads the plan on the server and shows Free with what Pro adds", async () => {
    await renderPage();
    expect(ensureAccount).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("heading", { name: "Free" })).toBeTruthy();
    const proLine = screen.getByText(/Pro adds:/).parentElement?.textContent ?? "";
    expect(proLine).toContain(`${PLAN_LIMITS.pro.projects} projects`);
    expect(proLine).toContain(
      `${PLAN_LIMITS.pro.messagesPerMonth.toLocaleString("en-US")} messages per project`,
    );
    expect(proLine).toContain(`${PLAN_LIMITS.pro.knowledgeSources} knowledge sources`);
  });

  it("shows Pro without the upsell line", async () => {
    ensureAccount.mockResolvedValue(account("pro"));
    await renderPage();
    expect(screen.getByRole("heading", { name: "Pro" })).toBeTruthy();
    expect(screen.queryByText(/Pro adds:/)).toBeNull();
    expect(screen.getByText(planSummary("pro"))).toBeTruthy();
  });

  it("renders Clerk's pricing table for users, returning to the billing page after checkout", async () => {
    await renderPage();
    expect(screen.getByTestId("pricing-table")).toBeTruthy();
    expect(pricingTable).toHaveBeenCalledWith(
      expect.objectContaining({
        for: "user",
        newSubscriptionRedirectUrl: "/dashboard/billing?upgrade=pending",
      }),
    );
  });

  it("has a Manage subscription button inside Clerk's subscription details button", async () => {
    await renderPage();
    const wrapper = screen.getByTestId("subscription-details");
    expect(wrapper.contains(screen.getByRole("button", { name: "Manage subscription" }))).toBe(
      true,
    );
  });

  it("after checkout on Free: shows Updating your plan… and refreshes until the timeout", async () => {
    vi.useFakeTimers();
    await renderPage({ upgrade: "pending" });
    expect(screen.getByRole("status").textContent).toContain("Updating your plan…");

    act(() => vi.advanceTimersByTime(REFRESH_INTERVAL_MS * 2));
    expect(router.refresh).toHaveBeenCalledTimes(2);

    act(() => vi.advanceTimersByTime(REFRESH_TIMEOUT_MS));
    expect(screen.getByText(/hasn.t updated yet\. Reload the page/)).toBeTruthy();
    const calls = router.refresh.mock.calls.length;
    act(() => vi.advanceTimersByTime(REFRESH_INTERVAL_MS * 3));
    expect(router.refresh).toHaveBeenCalledTimes(calls); // stopped
  });

  it("after checkout once the webhook has landed (Pro): no waiting, and the query is dropped", async () => {
    ensureAccount.mockResolvedValue(account("pro"));
    await renderPage({ upgrade: "pending" });
    expect(screen.queryByText(/Updating your plan/)).toBeNull();
    expect(router.replace).toHaveBeenCalledWith("/dashboard/billing");
  });

  it("doesn't refresh without a pending upgrade", async () => {
    vi.useFakeTimers();
    await renderPage();
    act(() => vi.advanceTimersByTime(REFRESH_TIMEOUT_MS));
    expect(router.refresh).not.toHaveBeenCalled();
    expect(screen.queryByText(/Updating your plan/)).toBeNull();
  });

  it("shows an error state without details when the plan can't be read", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    ensureAccount.mockRejectedValue(new Error("secret db detail"));
    await renderPage();
    expect(screen.getByText("We couldn't load your plan")).toBeTruthy();
    expect(screen.queryByText(/secret db detail/)).toBeNull();
    expect(screen.queryByTestId("pricing-table")).toBeNull();
  });

  it("has a loading state", () => {
    render(<BillingLoading />);
    expect(screen.getByRole("status").textContent).toContain("Loading billing");
  });
});

describe("planSummary", () => {
  it("builds both plans' lines from PLAN_LIMITS", () => {
    expect(planSummary("free")).toBe(
      `${PLAN_LIMITS.free.projects} project, ${PLAN_LIMITS.free.messagesPerMonth} messages per project each month, ${PLAN_LIMITS.free.knowledgeSources} knowledge sources per project, and the default widget.`,
    );
    expect(planSummary("pro")).toContain("fully customizable widget with no badge");
  });
});

describe("billing look", () => {
  it("frames the pricing table in a panel section titled Plans", async () => {
    await renderPage();
    const plans = screen.getByRole("region", { name: "Plans" });
    expect(plans.contains(screen.getByTestId("pricing-table"))).toBe(true);
  });

  it("themes Clerk only with our design tokens, never a hardcoded colour", async () => {
    const { CLERK_APPEARANCE } = await import("../../components/billing/billing-view");
    for (const [name, value] of Object.entries(CLERK_APPEARANCE.variables)) {
      if (!name.startsWith("color")) continue;
      expect(value === "transparent" || /^var\(--aw-[a-z-]+\)$/.test(value)).toBe(true);
    }
  });

  it("gives Clerk's primary button (Subscribe) the accent with near-black text", async () => {
    const { CLERK_APPEARANCE } = await import("../../components/billing/billing-view");
    expect(CLERK_APPEARANCE.variables.colorPrimary).toBe("var(--aw-accent)");
    expect(CLERK_APPEARANCE.variables.colorPrimaryForeground).toBe("var(--aw-accent-foreground)");
  });
});
