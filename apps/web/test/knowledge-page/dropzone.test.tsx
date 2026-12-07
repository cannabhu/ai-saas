import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { KnowledgeManager } from "../../components/knowledge/knowledge-manager";
import { StatusChip } from "../../components/knowledge/status-chip";
import { PROJECT_ID, source } from "./helpers";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

beforeEach(() => vi.stubGlobal("fetch", vi.fn()));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/** A drag event's dataTransfer carrying files (or only text). */
const transfer = (files: File[], types = files.length ? ["Files"] : ["text/plain"]) => ({
  dataTransfer: { files, types, dropEffect: "none" },
});

const pdf = () => new File(["%PDF-1.4"], "Handbook.pdf", { type: "application/pdf" });

describe("StatusChip", () => {
  it.each([
    ["uploading", "Processing"],
    ["processing", "Processing"],
    ["ready", "Ready"],
    ["failed", "Failed"],
  ] as const)("%s reads as %s, with its own marker", (status, label) => {
    const { container } = render(<StatusChip status={status} />);
    const chip = container.firstElementChild as HTMLElement;
    expect(chip.textContent).toBe(label);
    expect(chip.dataset.status).toBe(label.toLowerCase());
    // Meaning never by colour alone: a spinner, a check or an alert icon.
    expect(chip.querySelector("[aria-hidden='true']")).not.toBeNull();
  });

  it("the processing spinner only spins when motion is allowed", () => {
    const { container } = render(<StatusChip status="processing" />);
    const spinner = container.querySelector("span[aria-hidden='true']") as HTMLElement;
    expect(spinner.className).toContain("motion-safe:animate-spin");
    expect(spinner.className.split(" ")).not.toContain("animate-spin");
  });
});

describe("Knowledge: drag and drop", () => {
  it("dropping a file on the page opens the upload dialog with it chosen", () => {
    render(<KnowledgeManager projectId={PROJECT_ID} plan="free" sources={[source()]} />);
    const section = screen.getByRole("region", { name: "Knowledge" });
    fireEvent.dragEnter(section, transfer([pdf()]));
    expect(screen.getByText("Drop to upload")).toBeTruthy();
    fireEvent.drop(section, transfer([pdf()]));

    const dialog = screen.getByRole("dialog", { name: "Upload file" });
    expect(within(dialog).getByText(/Handbook\.pdf/)).toBeTruthy();
    expect(
      (within(dialog).getByRole("button", { name: "Upload" }) as HTMLButtonElement).disabled,
    ).toBe(false);
  });

  it("works on the empty page too", () => {
    render(<KnowledgeManager projectId={PROJECT_ID} plan="free" sources={[]} />);
    fireEvent.drop(screen.getByRole("region", { name: "Knowledge" }), transfer([pdf()]));
    expect(screen.getByRole("dialog", { name: "Upload file" })).toBeTruthy();
  });

  it("checks a dropped file right away: a wrong type shows the reason and can't upload", () => {
    render(<KnowledgeManager projectId={PROJECT_ID} plan="free" sources={[]} />);
    fireEvent.drop(
      screen.getByRole("region", { name: "Knowledge" }),
      transfer([new File(["x"], "photo.png")]),
    );
    const dialog = screen.getByRole("dialog", { name: "Upload file" });
    expect(within(dialog).getByText("Choose a PDF, Markdown (.md) or TXT file.")).toBeTruthy();
    expect(
      (within(dialog).getByRole("button", { name: "Upload" }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it("ignores drags without files (text, links)", () => {
    render(<KnowledgeManager projectId={PROJECT_ID} plan="free" sources={[]} />);
    const section = screen.getByRole("region", { name: "Knowledge" });
    fireEvent.dragEnter(section, transfer([]));
    fireEvent.drop(section, transfer([]));
    expect(screen.queryByText("Drop to upload")).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("doesn't take drops at the plan's source limit", () => {
    const full = Array.from({ length: 3 }, () => source());
    render(<KnowledgeManager projectId={PROJECT_ID} plan="free" sources={full} />);
    fireEvent.drop(screen.getByRole("region", { name: "Knowledge" }), transfer([pdf()]));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("the dialog's drop zone takes a file too", () => {
    render(<KnowledgeManager projectId={PROJECT_ID} plan="free" sources={[]} />);
    fireEvent.click(screen.getByRole("button", { name: "Upload file" }));
    const dialog = screen.getByRole("dialog", { name: "Upload file" });
    const zone = within(dialog)
      .getByText("Drop a file here, or click to browse")
      .closest("label") as HTMLElement;
    fireEvent.dragEnter(zone, transfer([pdf()]));
    expect(within(dialog).getByText("Drop to choose this file")).toBeTruthy();
    fireEvent.drop(zone, transfer([pdf()]));
    expect(within(dialog).getByText(/Handbook\.pdf/)).toBeTruthy();
  });
});
