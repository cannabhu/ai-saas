import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { KnowledgeManager, POLL_INTERVAL_MS } from "../../components/knowledge/knowledge-manager";
import { FakeXhr, PROJECT_ID, apiError, json, source } from "./helpers";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

const fetchMock = vi.fn();

beforeEach(() => {
  refresh.mockReset();
  fetchMock.mockReset();
  FakeXhr.reset();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("XMLHttpRequest", FakeXhr);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const rowOf = (title: string) =>
  within(screen.getByRole("list", { name: "Knowledge sources" }))
    .getByText(title)
    .closest("li") as HTMLElement;

describe("KnowledgeManager: list", () => {
  it("shows each source's title, type and status; uploading reads as Processing", () => {
    render(
      <KnowledgeManager
        projectId={PROJECT_ID}
        plan="free"
        sources={[
          source({ title: "Returns", type: "text", status: "ready" }),
          source({ title: "Handbook.pdf", type: "pdf", status: "uploading" }),
          source({ title: "notes.md", type: "md", status: "processing" }),
        ]}
      />,
    );
    expect(rowOf("Returns").textContent).toContain("Pasted text");
    expect(rowOf("Returns").textContent).toContain("Ready");
    expect(rowOf("Handbook.pdf").textContent).toContain("PDF");
    expect(rowOf("Handbook.pdf").textContent).toContain("Processing");
    expect(rowOf("notes.md").textContent).toContain("Markdown");
    expect(rowOf("notes.md").textContent).toContain("Processing");
  });

  it("shows the generic hint for a failed source", () => {
    render(
      <KnowledgeManager
        projectId={PROJECT_ID}
        plan="free"
        sources={[source({ title: "scan.pdf", type: "pdf", status: "failed" })]}
      />,
    );
    expect(rowOf("scan.pdf").textContent).toContain("Failed");
    expect(rowOf("scan.pdf").textContent).toContain(
      "Couldn't read this file. Try a text-based PDF, Markdown or TXT.",
    );
  });

  it("shows sources used against the plan's limit", () => {
    const { rerender } = render(
      <KnowledgeManager projectId={PROJECT_ID} plan="free" sources={[source(), source()]} />,
    );
    expect(screen.getByText("2 of 3 sources used")).toBeTruthy();
    rerender(<KnowledgeManager projectId={PROJECT_ID} plan="pro" sources={[source()]} />);
    expect(screen.getByText("1 of 25 sources used")).toBeTruthy();
  });

  it("shows an empty state with both ways to add knowledge", () => {
    render(<KnowledgeManager projectId={PROJECT_ID} plan="free" sources={[]} />);
    const empty = screen.getByRole("region", { name: "No knowledge yet" });
    expect(within(empty).getByRole("button", { name: "Paste text" })).toBeTruthy();
    expect(within(empty).getByRole("button", { name: "Upload file" })).toBeTruthy();
    expect(screen.getByText("0 of 3 sources used")).toBeTruthy();
  });
});

describe("KnowledgeManager: polling", () => {
  it("reloads the list while anything is processing, and stops once nothing is", () => {
    vi.useFakeTimers();
    const pending = source({ status: "processing" });
    const { rerender } = render(
      <KnowledgeManager projectId={PROJECT_ID} plan="free" sources={[pending, source()]} />,
    );
    expect(refresh).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(POLL_INTERVAL_MS));
    expect(refresh).toHaveBeenCalledTimes(1);
    act(() => vi.advanceTimersByTime(POLL_INTERVAL_MS));
    expect(refresh).toHaveBeenCalledTimes(2);

    // The refresh brings the source back ready: polling stops.
    rerender(
      <KnowledgeManager
        projectId={PROJECT_ID}
        plan="free"
        sources={[{ ...pending, status: "ready" }, source()]}
      />,
    );
    act(() => vi.advanceTimersByTime(POLL_INTERVAL_MS * 5));
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it("stops when the last processing source ends failed", () => {
    vi.useFakeTimers();
    const pending = source({ status: "uploading" });
    const { rerender } = render(
      <KnowledgeManager projectId={PROJECT_ID} plan="free" sources={[pending]} />,
    );
    act(() => vi.advanceTimersByTime(POLL_INTERVAL_MS));
    expect(refresh).toHaveBeenCalledTimes(1);
    rerender(
      <KnowledgeManager
        projectId={PROJECT_ID}
        plan="free"
        sources={[{ ...pending, status: "failed" }]}
      />,
    );
    act(() => vi.advanceTimersByTime(POLL_INTERVAL_MS * 5));
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("doesn't poll when everything is ready or failed", () => {
    vi.useFakeTimers();
    render(
      <KnowledgeManager
        projectId={PROJECT_ID}
        plan="free"
        sources={[source(), source({ status: "failed" })]}
      />,
    );
    act(() => vi.advanceTimersByTime(POLL_INTERVAL_MS * 5));
    expect(refresh).not.toHaveBeenCalled();
  });
});

describe("KnowledgeManager: paste text", () => {
  async function pasteText(title: string, text: string) {
    fireEvent.click(screen.getByRole("button", { name: "Paste text" }));
    const dialog = screen.getByRole("dialog", { name: "Paste text" });
    fireEvent.change(within(dialog).getByLabelText("Title"), { target: { value: title } });
    fireEvent.change(within(dialog).getByLabelText("Text"), { target: { value: text } });
    await act(async () => {
      fireEvent.click(within(dialog).getByRole("button", { name: "Add text" }));
    });
  }

  it("posts the title and text, then closes and reloads the list", async () => {
    fetchMock.mockResolvedValue(json({ source: source({ status: "processing" }) }, 201));
    render(<KnowledgeManager projectId={PROJECT_ID} plan="free" sources={[]} />);
    await pasteText("  FAQ ", " We ship worldwide. ");

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`/api/projects/${PROJECT_ID}/knowledge`);
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body as string)).toEqual({
      title: "FAQ",
      content: "We ship worldwide.",
    });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("counts characters as you type", () => {
    render(<KnowledgeManager projectId={PROJECT_ID} plan="free" sources={[]} />);
    fireEvent.click(screen.getByRole("button", { name: "Paste text" }));
    fireEvent.change(screen.getByLabelText("Text"), { target: { value: "hello" } });
    expect(screen.getByText("5 / 100,000 characters")).toBeTruthy();
  });

  it("shows the upgrade message at Free's limit, keeping the dialog open", async () => {
    fetchMock.mockResolvedValue(apiError("plan_limit", "server words", 403));
    render(
      <KnowledgeManager
        projectId={PROJECT_ID}
        plan="free"
        sources={[source(), source(), source()]}
      />,
    );
    await pasteText("Fourth", "More text");
    expect(within(screen.getByRole("dialog")).getByRole("alert").textContent).toBe(
      "Free includes 3 sources. Upgrade to Pro for 25.",
    );
    expect(refresh).not.toHaveBeenCalled();
  });

  it("shows a network error clearly", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    render(<KnowledgeManager projectId={PROJECT_ID} plan="free" sources={[]} />);
    await pasteText("FAQ", "Text");
    expect(screen.getByRole("alert").textContent).toBe(
      "We couldn't reach the server. Check your connection and try again.",
    );
  });
});

describe("KnowledgeManager: upload file", () => {
  function chooseFile(file: File) {
    fireEvent.click(screen.getByRole("button", { name: "Upload file" }));
    const dialog = screen.getByRole("dialog", { name: "Upload file" });
    fireEvent.change(within(dialog).getByLabelText("File"), { target: { files: [file] } });
    return dialog;
  }

  it("refuses a wrong type or a file over 10 MB before uploading anything", () => {
    render(<KnowledgeManager projectId={PROJECT_ID} plan="free" sources={[]} />);
    const dialog = chooseFile(new File(["x"], "photo.png"));
    expect(within(dialog).getByRole("alert").textContent).toBe(
      "Choose a PDF, Markdown (.md) or TXT file.",
    );
    expect(
      (within(dialog).getByRole("button", { name: "Upload" }) as HTMLButtonElement).disabled,
    ).toBe(true);

    const big = new File(["x"], "big.pdf");
    Object.defineProperty(big, "size", { value: 10 * 1024 * 1024 + 1 });
    fireEvent.change(within(dialog).getByLabelText("File"), { target: { files: [big] } });
    expect(within(dialog).getByRole("alert").textContent).toBe("This file is larger than 10 MB.");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("uploads in three steps, then closes and reloads the list", async () => {
    fetchMock.mockImplementation(async (url: string) =>
      url.endsWith("/upload-url")
        ? json(
            {
              source: source({ status: "uploading" }),
              upload: { signedUrl: "https://storage.test/u", path: "p", token: "t" },
            },
            201,
          )
        : json({ source: source({ status: "processing" }) }),
    );
    render(<KnowledgeManager projectId={PROJECT_ID} plan="free" sources={[]} />);
    const dialog = chooseFile(new File(["%PDF-1.4"], "Handbook.pdf"));
    await act(async () => {
      fireEvent.click(within(dialog).getByRole("button", { name: "Upload" }));
    });
    expect(fetchMock.mock.calls.map(([url]) => String(url).split("/").pop())).toEqual([
      "upload-url",
      "finalize",
    ]);
    expect(FakeXhr.sent).toHaveLength(1);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("shows why the server refused the file", async () => {
    fetchMock.mockImplementation(async (url: string) =>
      url.endsWith("/upload-url")
        ? json(
            {
              source: source({ status: "uploading" }),
              upload: { signedUrl: "https://storage.test/u", path: "p", token: "t" },
            },
            201,
          )
        : apiError("file_rejected", "This file isn't a valid PDF.", 422),
    );
    render(<KnowledgeManager projectId={PROJECT_ID} plan="free" sources={[]} />);
    const dialog = chooseFile(new File(["<html>"], "fake.pdf"));
    await act(async () => {
      fireEvent.click(within(dialog).getByRole("button", { name: "Upload" }));
    });
    expect(within(dialog).getByRole("alert").textContent).toBe("This file isn't a valid PDF.");
  });
});

describe("KnowledgeManager: delete", () => {
  it("asks first; Cancel deletes nothing", () => {
    render(
      <KnowledgeManager projectId={PROJECT_ID} plan="free" sources={[source({ title: "FAQ" })]} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Delete FAQ" }));
    const dialog = screen.getByRole("dialog", { name: "Delete source" });
    expect(dialog.textContent).toContain("FAQ");
    expect(dialog.textContent).toContain("The rest of your knowledge stays.");
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("deletes the source on confirm, then reloads the list", async () => {
    const faq = source({ title: "FAQ" });
    fetchMock.mockResolvedValue(json({ id: faq.id }));
    render(<KnowledgeManager projectId={PROJECT_ID} plan="free" sources={[faq]} />);
    fireEvent.click(screen.getByRole("button", { name: "Delete FAQ" }));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Delete source" }));
    });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`/api/knowledge/${faq.id}`);
    expect(init.method).toBe("DELETE");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("keeps the dialog open with the error when the delete fails", async () => {
    fetchMock.mockResolvedValue(
      apiError("internal", "Something went wrong. Please try again.", 500),
    );
    render(
      <KnowledgeManager projectId={PROJECT_ID} plan="free" sources={[source({ title: "FAQ" })]} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Delete FAQ" }));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Delete source" }));
    });
    expect(screen.getByRole("alert").textContent).toBe("Something went wrong. Please try again.");
    expect(refresh).not.toHaveBeenCalled();
  });
});
