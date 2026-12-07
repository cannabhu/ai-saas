import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { Project } from "@askwell/shared";
import {
  PROJECT_CARD_TILT_DEG,
  ProjectCard,
  formatCreatedDate,
} from "../../components/projects/project-card";
import { ProjectsManager, revealDelay } from "../../components/projects/projects-manager";
import {
  giveBox,
  mockMedia,
  pointerMove,
  syncAnimationFrames,
} from "../../components/motion/test-utils";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

const PROJECT: Project = {
  id: "3f1c2b6e-8a4d-4c1e-9b7a-2d5e6f708192",
  name: "Acme docs",
  publicKey: "pk_x",
  messagesUsed: 12,
  periodStart: "2026-12-01T00:00:00Z",
  createdAt: "2026-12-05T10:00:00Z",
};
const NOW = "2026-12-07T12:00:00Z";

beforeEach(syncAnimationFrames);
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderCard(project: Project = PROJECT, now = NOW) {
  const onRename = vi.fn();
  const onDelete = vi.fn();
  const view = render(
    <ProjectCard project={project} now={now} onRename={onRename} onDelete={onDelete} />,
  );
  return { ...view, onRename, onDelete, card: screen.getByRole("article", { name: project.name }) };
}

describe("formatCreatedDate", () => {
  it("formats in UTC and skips a bad date", () => {
    expect(formatCreatedDate("2026-12-05T23:30:00-05:00")).toBe("6 Dec 2026");
    expect(formatCreatedDate("nope")).toBe("");
  });
});

describe("ProjectCard", () => {
  it("shows the name, this month's messages and the created date", () => {
    const { card } = renderCard();
    expect(within(card).getByRole("heading", { name: "Acme docs" })).toBeTruthy();
    expect(card.textContent).toContain("12 messages this month");
    expect(card.textContent).toContain("Created5 Dec 2026");
  });

  it("counts 0 this month when the stored count is from an earlier month", () => {
    const { card } = renderCard({ ...PROJECT, periodStart: "2026-11-01T00:00:00Z" });
    expect(card.textContent).toContain("0 messages this month");
  });

  it("opens the project hub from a link stretched over the whole card", () => {
    const { card } = renderCard();
    const open = within(card).getByRole("link", { name: "Open Acme docs" });
    expect(open.getAttribute("href")).toBe(`/dashboard/projects/${PROJECT.id}`);
    expect(open.className).toContain("after:absolute");
    expect(open.className).toContain("after:inset-0");
    expect(card.className).toContain("relative"); // the stretched link's box
  });

  it("keeps Rename and Delete clickable above the stretched link", () => {
    const { card, onRename, onDelete } = renderCard();
    const rename = within(card).getByRole("button", { name: "Rename Acme docs" });
    const remove = within(card).getByRole("button", { name: "Delete Acme docs" });
    expect(rename.className).toContain("z-10");
    expect(remove.className).toContain("z-10");
    fireEvent.click(rename);
    fireEvent.click(remove);
    expect(onRename).toHaveBeenCalledOnce();
    expect(onDelete).toHaveBeenCalledOnce();
  });

  it("tilts slightly (at most 3°) with a subtle spotlight under a mouse", () => {
    mockMedia({ fine: true });
    const { container } = renderCard();
    expect(PROJECT_CARD_TILT_DEG).toBeLessThanOrEqual(4);
    const tilt = container.querySelector<HTMLElement>("[data-tilt]");
    const spotlight = container.querySelector<HTMLElement>("[data-spotlight]");
    if (!tilt || !spotlight) throw new Error("missing effect layers");
    expect(container.querySelector('[data-intensity="subtle"]')).not.toBeNull();

    giveBox(tilt);
    pointerMove(tilt, 200, 0); // top-right corner: the strongest tilt
    expect(tilt.style.transform).toBe(
      `perspective(900px) rotateX(${PROJECT_CARD_TILT_DEG}deg) rotateY(${PROJECT_CARD_TILT_DEG}deg)`,
    );
  });

  it("doesn't move with reduced motion, or on touch", () => {
    for (const media of [
      { reduced: true, fine: true },
      { reduced: false, fine: false },
    ]) {
      mockMedia(media);
      const { container, unmount } = renderCard();
      const tilt = container.querySelector<HTMLElement>("[data-tilt]");
      if (!tilt) throw new Error("no tilt wrapper");
      giveBox(tilt);
      pointerMove(tilt, 200, 0);
      expect(tilt.style.transform).toBe("");
      expect(container.querySelector('[data-intensity="subtle"]')).toBeNull(); // no glow layer
      unmount();
    }
  });
});

describe("ProjectsManager motion", () => {
  it("staggers the grid's reveal briefly, capped for long lists", () => {
    expect([0, 1, 2, 3].map(revealDelay)).toEqual([0, 60, 120, 180]);
    expect(revealDelay(50)).toBe(300);
    const projects = [0, 1, 2].map((i) => ({ ...PROJECT, id: `${PROJECT.id.slice(0, -1)}${i}` }));
    const { container } = render(<ProjectsManager projects={projects} plan="free" now={NOW} />);
    const delays = [...container.querySelectorAll<HTMLElement>("ul > li > [data-visible]")].map(
      (el) => el.style.transitionDelay,
    );
    expect(delays).toEqual(["", "60ms", "120ms"]);
  });

  it("makes New project subtly magnetic, and only it in the header", () => {
    render(<ProjectsManager projects={[PROJECT]} plan="free" now={NOW} />);
    const button = screen.getByRole("button", { name: "New project" });
    expect(button.closest("[data-magnetic]")?.getAttribute("data-magnetic")).toBe("subtle");
    expect(
      screen.getByRole("button", { name: "Rename Acme docs" }).closest("[data-magnetic]"),
    ).toBeNull();
  });

  it("shows a strong empty state with a subtly magnetic Create project", () => {
    render(<ProjectsManager projects={[]} plan="free" now={NOW} />);
    const empty = screen.getByRole("region", { name: "Create your first project" });
    const cta = within(empty).getByRole("button", { name: "Create project" });
    expect(cta.closest("[data-magnetic]")?.getAttribute("data-magnetic")).toBe("subtle");
    fireEvent.click(cta);
    expect(screen.getByRole("dialog", { name: "Create project" })).toBeTruthy();
  });
});
