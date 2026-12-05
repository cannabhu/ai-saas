import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { checkFileInBrowser } from "../../components/knowledge/messages";
import { uploadKnowledgeFile, type UploadProgress } from "../../components/knowledge/upload";
import { FakeXhr, PROJECT_ID, SOURCE_ID, apiError, json, source } from "./helpers";

const fetchMock = vi.fn();
const SIGNED = "https://storage.test/upload/sign/knowledge/x.pdf?token=t";
const reserved = () =>
  json(
    {
      source: source({ id: SOURCE_ID, type: "pdf", status: "uploading" }),
      upload: { signedUrl: SIGNED, path: "x.pdf", token: "t" },
    },
    201,
  );
const finalized = () =>
  json({ source: source({ id: SOURCE_ID, type: "pdf", status: "processing" }) });
const pdf = () => new File(["%PDF-1.4 hello"], "Handbook.pdf", { type: "application/pdf" });

/** Every call in order: "POST /api/…", "PUT <signed url>", "DELETE /api/…". */
function calls(): string[] {
  const log: string[] = [];
  fetchMock.mock.calls.forEach(([url, init]) => log.push(`${(init as RequestInit).method} ${url}`));
  return log;
}

beforeEach(() => {
  fetchMock.mockReset();
  FakeXhr.reset();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("XMLHttpRequest", FakeXhr);
});
afterEach(() => vi.unstubAllGlobals());

describe("uploadKnowledgeFile", () => {
  it("runs upload-url → PUT to the signed URL → finalize, in that order", async () => {
    const order: string[] = [];
    fetchMock.mockImplementation(async (url: string) => {
      order.push(url);
      return url.endsWith("/upload-url") ? reserved() : finalized();
    });
    FakeXhr.onSend = () => order.push("PUT");
    const progress: UploadProgress[] = [];

    const file = pdf();
    const result = await uploadKnowledgeFile(PROJECT_ID, file, "pdf", (p) => progress.push(p));

    expect(result).toMatchObject({ ok: true, data: { status: "processing" } });
    expect(order).toEqual([
      `/api/projects/${PROJECT_ID}/knowledge/upload-url`,
      "PUT",
      `/api/projects/${PROJECT_ID}/knowledge/finalize`,
    ]);
    const [, first] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(first.body as string)).toEqual({
      fileName: "Handbook.pdf",
      fileSize: file.size,
    });
    expect(FakeXhr.sent[0]).toMatchObject({
      method: "PUT",
      url: SIGNED,
      headers: { "Content-Type": "application/pdf" },
      body: file,
    });
    const [, last] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(JSON.parse(last.body as string)).toEqual({ sourceId: SOURCE_ID });
    expect(progress.map((p) => p.step)).toEqual([
      "preparing",
      "uploading",
      "uploading",
      "checking",
    ]);
    expect(progress[2]).toEqual({ step: "uploading", fraction: 0.5 });
  });

  it("sends Markdown as text/markdown even when the browser gives no type", async () => {
    fetchMock.mockImplementation(async (url: string) =>
      url.endsWith("/upload-url") ? reserved() : finalized(),
    );
    await uploadKnowledgeFile(PROJECT_ID, new File(["# FAQ"], "faq.md"), "md", () => {});
    expect(FakeXhr.sent[0]?.headers["Content-Type"]).toBe("text/markdown");
  });

  it("stops at the limit without uploading", async () => {
    fetchMock.mockResolvedValue(apiError("plan_limit", "limit", 403));
    const result = await uploadKnowledgeFile(PROJECT_ID, pdf(), "pdf", () => {});
    expect(result).toMatchObject({ ok: false, code: "plan_limit" });
    expect(FakeXhr.sent).toEqual([]);
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("gives the slot back when the PUT fails, without finalizing", async () => {
    fetchMock.mockImplementation(async (url: string) =>
      url.endsWith("/upload-url") ? reserved() : json({ id: SOURCE_ID }),
    );
    FakeXhr.fail = true;
    const result = await uploadKnowledgeFile(PROJECT_ID, pdf(), "pdf", () => {});
    expect(result).toMatchObject({ ok: false });
    expect(calls()).toEqual([
      `POST /api/projects/${PROJECT_ID}/knowledge/upload-url`,
      `DELETE /api/knowledge/${SOURCE_ID}`,
    ]);
  });

  it("treats a Storage refusal (non-2xx) like a failed PUT", async () => {
    fetchMock.mockImplementation(async (url: string) =>
      url.endsWith("/upload-url") ? reserved() : json({ id: SOURCE_ID }),
    );
    FakeXhr.status = 400;
    await uploadKnowledgeFile(PROJECT_ID, pdf(), "pdf", () => {});
    expect(calls().at(-1)).toBe(`DELETE /api/knowledge/${SOURCE_ID}`);
  });

  it("returns file_rejected without a second delete (the server already deleted it)", async () => {
    fetchMock.mockImplementation(async (url: string) =>
      url.endsWith("/upload-url")
        ? reserved()
        : apiError("file_rejected", "This file isn't a valid PDF.", 422),
    );
    const result = await uploadKnowledgeFile(PROJECT_ID, pdf(), "pdf", () => {});
    expect(result).toEqual({
      ok: false,
      code: "file_rejected",
      message: "This file isn't a valid PDF.",
    });
    expect(calls().some((c) => c.startsWith("DELETE"))).toBe(false);
  });

  it("gives the slot back when finalize fails for another reason", async () => {
    fetchMock.mockImplementation(async (url: string, init: RequestInit) => {
      if (url.endsWith("/upload-url")) return reserved();
      if (init.method === "DELETE") return json({ id: SOURCE_ID });
      throw new TypeError("network down");
    });
    const result = await uploadKnowledgeFile(PROJECT_ID, pdf(), "pdf", () => {});
    expect(result).toMatchObject({ ok: false, code: "internal" });
    expect(calls().at(-1)).toBe(`DELETE /api/knowledge/${SOURCE_ID}`);
  });
});

describe("checkFileInBrowser", () => {
  it.each([
    [
      { name: "a.pdf", size: 10 },
      { ok: true, type: "pdf" },
    ],
    [
      { name: "A.MD", size: 10 },
      { ok: true, type: "md" },
    ],
    [
      { name: "a.txt", size: 10 * 1024 * 1024 },
      { ok: true, type: "txt" },
    ],
    [
      { name: "a.png", size: 10 },
      { ok: false, message: "Choose a PDF, Markdown (.md) or TXT file." },
    ],
    [
      { name: "a.pdf", size: 0 },
      { ok: false, message: "This file is empty." },
    ],
    [
      { name: "a.pdf", size: 10 * 1024 * 1024 + 1 },
      { ok: false, message: "This file is larger than 10 MB." },
    ],
  ])("%o → %o", (file, expected) => {
    expect(checkFileInBrowser(file)).toEqual(expected);
  });
});
