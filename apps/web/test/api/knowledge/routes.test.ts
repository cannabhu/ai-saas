// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  PROJECT,
  PROJECT_ID,
  SOURCE_ID,
  fakeClient,
  jsonRequest,
  params,
  sourceRow,
  type Query,
  type Result,
} from "./fakes";

// --- mocks -----------------------------------------------------------------
const afterTasks = vi.hoisted(() => [] as (() => unknown)[]);
const getOwnedProject = vi.hoisted(() => vi.fn());
const ensureAccount = vi.hoisted(() => vi.fn());
const processSource = vi.hoisted(() => vi.fn());
const trackServerEvent = vi.hoisted(() => vi.fn());
const clerkAuth = vi.hoisted(() => vi.fn(async () => ({ userId: "user_a" as string | null })));
const clients = vi.hoisted(() => ({
  service: null as unknown,
  owner: null as unknown,
  ownerError: null as unknown,
}));

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ after: (task: () => unknown) => afterTasks.push(task) }));
vi.mock("../../../lib/posthog/track", () => ({ trackServerEvent }));
vi.mock("@clerk/nextjs/server", () => ({ auth: clerkAuth }));
vi.mock("../../../lib/projects/get-owned-project", () => ({
  getOwnedProject,
  ProjectReadError: class extends Error {},
}));
vi.mock("../../../lib/accounts/ensure-account", () => ({
  ensureAccount,
  AccountError: class extends Error {},
}));
vi.mock("../../../lib/knowledge/process-source", () => ({
  KNOWLEDGE_BUCKET: "knowledge",
  processSource,
}));
vi.mock("../../../lib/supabase", async () => {
  const errors = await import("../../../lib/supabase/errors");
  return {
    ...errors,
    createServiceClient: () => clients.service,
    createOwnerClient: async () => {
      if (clients.ownerError) throw clients.ownerError;
      return clients.owner;
    },
  };
});

const { NotSignedInError } = await import("../../../lib/supabase/errors");
const paste = await import("../../../app/api/projects/[id]/knowledge/route");
const uploadUrl = await import("../../../app/api/projects/[id]/knowledge/upload-url/route");
const finalize = await import("../../../app/api/projects/[id]/knowledge/finalize/route");
const remove = await import("../../../app/api/knowledge/[id]/route");

const ok = (data: unknown): Result => ({ data, error: null });
const fail = (message: string): Result => ({ data: null, error: { message } });
const reserved =
  (accepted: boolean, reclaimed: string[] = []) =>
  () =>
    ok([{ accepted, source_id: accepted ? SOURCE_ID : null, reclaimed_storage_keys: reclaimed }]);
const pdfBytes = new TextEncoder().encode("%PDF-1.4\n...rest of a pdf");

async function errorOf(response: Response) {
  return ((await response.json()) as { error: { code: string; message: string } }).error;
}

beforeEach(() => {
  afterTasks.length = 0;
  processSource.mockReset();
  trackServerEvent.mockReset();
  getOwnedProject.mockReset();
  getOwnedProject.mockResolvedValue(PROJECT);
  ensureAccount.mockReset();
  ensureAccount.mockResolvedValue({ clerkUserId: "user_a", plan: "free", createdAt: "x" });
  clients.ownerError = null;
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

// --- POST /api/projects/:id/knowledge (paste) --------------------------------
describe("POST /api/projects/:id/knowledge", () => {
  const body = { title: "FAQ", content: "We ship worldwide." };

  it("reserves a text source, answers 201 processing, and processes it after the response", async () => {
    const service = fakeClient(() => ok(sourceRow()), reserved(true));
    clients.service = service.client;

    const response = await paste.POST(jsonRequest(body), params(PROJECT_ID));
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({
      source: {
        id: SOURCE_ID,
        projectId: PROJECT_ID,
        title: "FAQ",
        type: "text",
        status: "processing",
        createdAt: "2026-12-05T11:00:00+00:00",
      },
    });
    expect(service.rpcCalls).toEqual([
      [
        "reserve_knowledge_source",
        {
          p_project_id: PROJECT_ID,
          p_title: "FAQ",
          p_type: "text",
          p_storage_key: null,
          p_max_sources: 3,
        },
      ],
    ]);
    expect(processSource).not.toHaveBeenCalled(); // not before the response
    expect(afterTasks).toHaveLength(1);
    await afterTasks[0]?.();
    expect(processSource).toHaveBeenCalledWith(SOURCE_ID, { text: "We ship worldwide." });
  });

  it("sends knowledge_added once, as the owner, with the type and project only (no text)", async () => {
    clients.service = fakeClient(() => ok(sourceRow()), reserved(true)).client;
    await paste.POST(jsonRequest(body), params(PROJECT_ID));
    expect(trackServerEvent).toHaveBeenCalledTimes(1);
    const [event, resolve] = trackServerEvent.mock.calls[0] as [string, () => unknown];
    expect(event).toBe("knowledge_added");
    const payload = resolve();
    expect(payload).toEqual({
      distinctId: "user_a",
      properties: { projectId: PROJECT_ID, type: "text" },
    });
    expect(JSON.stringify(payload)).not.toContain("We ship worldwide.");
  });

  it("sends no knowledge_added when the plan limit refuses the paste", async () => {
    clients.service = fakeClient(() => ok(null), reserved(false)).client;
    await paste.POST(jsonRequest(body), params(PROJECT_ID));
    expect(trackServerEvent).not.toHaveBeenCalled();
  });

  it("uses Pro's limit when the server says the plan is Pro", async () => {
    ensureAccount.mockResolvedValue({ clerkUserId: "user_a", plan: "pro", createdAt: "x" });
    const service = fakeClient(() => ok(sourceRow()), reserved(true));
    clients.service = service.client;
    await paste.POST(jsonRequest(body), params(PROJECT_ID));
    expect(service.rpcCalls[0]?.[1].p_max_sources).toBe(25);
  });

  it("answers 403 plan_limit at the limit, without processing", async () => {
    clients.service = fakeClient(() => ok(null), reserved(false)).client;
    const response = await paste.POST(jsonRequest(body), params(PROJECT_ID));
    expect(response.status).toBe(403);
    expect(await errorOf(response)).toEqual({
      code: "plan_limit",
      message: "Free includes 3 knowledge sources per project. Upgrade to Pro for up to 25.",
    });
    expect(afterTasks).toHaveLength(0);
  });

  it("deletes the files of reclaimed reservations", async () => {
    const service = fakeClient(() => ok(sourceRow()), reserved(true, [`${PROJECT_ID}/old.pdf`]));
    clients.service = service.client;
    await paste.POST(jsonRequest(body), params(PROJECT_ID));
    expect(service.storage.removed).toEqual([`${PROJECT_ID}/old.pdf`]);
  });

  it("queues reclaimed files Storage can't delete in storage_cleanup, and still answers 201", async () => {
    const service = fakeClient(
      (q) => (q.table === "storage_cleanup" ? ok(null) : ok(sourceRow())),
      reserved(true, [`${PROJECT_ID}/old.pdf`]),
    );
    service.storage.failRemove = true;
    clients.service = service.client;
    expect((await paste.POST(jsonRequest(body), params(PROJECT_ID))).status).toBe(201);
    const upsert = service.queries.find(
      (q) => q.table === "storage_cleanup" && q.kind === "upsert",
    );
    expect(upsert?.ops[0]).toEqual([
      "upsert",
      [
        expect.objectContaining({
          bucket: "knowledge",
          key: `${PROJECT_ID}/old.pdf`,
          last_error: "Error (503)",
        }),
      ],
      { onConflict: "key" },
    ]);
  });

  it("retries an earlier queued delete and removes its row once Storage deletes the file", async () => {
    const queued = { id: "c1", bucket: "knowledge", key: `${PROJECT_ID}/orphan.pdf`, attempts: 2 };
    const service = fakeClient(
      (q) => (q.table === "storage_cleanup" ? ok(null) : ok(sourceRow())),
      reserved(true),
      () => ok([queued]),
    );
    clients.service = service.client;
    expect((await paste.POST(jsonRequest(body), params(PROJECT_ID))).status).toBe(201);
    expect(service.storage.removed).toEqual([queued.key]);
    const cleanupDelete = service.queries.find(
      (q) => q.table === "storage_cleanup" && q.kind === "delete",
    );
    expect(cleanupDelete?.eq).toEqual({ id: "c1" });
  });

  it("answers the same when the cleanup retry itself fails", async () => {
    const service = fakeClient(
      (q) => (q.table === "storage_cleanup" ? fail("cleanup table down") : ok(sourceRow())),
      reserved(true),
      () => fail("cleanup table down"),
    );
    clients.service = service.client;
    const response = await paste.POST(jsonRequest(body), params(PROJECT_ID));
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({ source: { id: SOURCE_ID } });
  });

  it("gives the slot back when the source can't be read after reserving", async () => {
    const service = fakeClient(
      (q) => (q.kind === "select" ? fail("db down") : ok(null)),
      reserved(true),
    );
    clients.service = service.client;
    const response = await paste.POST(jsonRequest(body), params(PROJECT_ID));
    expect(response.status).toBe(500);
    expect(service.queries.find((q) => q.kind === "delete")?.eq).toEqual({ id: SOURCE_ID });
    expect(afterTasks).toHaveLength(0);
  });

  it("still processes the text if giving the slot back fails, so it never stays processing", async () => {
    const service = fakeClient(() => fail("db down"), reserved(true));
    clients.service = service.client;
    const response = await paste.POST(jsonRequest(body), params(PROJECT_ID));
    expect(response.status).toBe(500);
    expect(afterTasks).toHaveLength(1);
    await afterTasks[0]?.();
    expect(processSource).toHaveBeenCalledWith(SOURCE_ID, { text: "We ship worldwide." });
  });

  it("is a 404 for another owner's project, before any service-client call", async () => {
    getOwnedProject.mockResolvedValue(null);
    const service = fakeClient(() => ok(null), reserved(true));
    clients.service = service.client;
    const response = await paste.POST(jsonRequest(body), params(PROJECT_ID));
    expect(response.status).toBe(404);
    expect(service.rpcCalls).toEqual([]);
  });

  it("validates the title and text length", async () => {
    clients.service = fakeClient(() => ok(null), reserved(true)).client;
    for (const bad of [
      { title: "", content: "x" },
      { title: "FAQ", content: "   " },
      { title: "FAQ", content: "x".repeat(100_001) },
      { title: "FAQ", content: "x", extra: 1 },
    ]) {
      const response = await paste.POST(jsonRequest(bad), params(PROJECT_ID));
      expect(response.status, JSON.stringify(bad).slice(0, 60)).toBe(400);
    }
    expect((await paste.POST(jsonRequest("{not json"), params(PROJECT_ID))).status).toBe(400);
    expect((await paste.POST(jsonRequest(body), params("nope"))).status).toBe(400);
  });

  it("answers 401 when signed out", async () => {
    getOwnedProject.mockRejectedValue(new NotSignedInError());
    const response = await paste.POST(jsonRequest(body), params(PROJECT_ID));
    expect(response.status).toBe(401);
  });
});

// --- POST /api/projects/:id/knowledge/upload-url ------------------------------
describe("POST /api/projects/:id/knowledge/upload-url", () => {
  const body = { fileName: "Handbook.PDF", fileSize: 1_234 };

  it("reserves an uploading source and returns a signed upload URL for its key", async () => {
    const service = fakeClient(
      () => ok(sourceRow({ type: "pdf", status: "uploading", title: "Handbook.PDF" })),
      reserved(true),
    );
    clients.service = service.client;

    const response = await uploadUrl.POST(jsonRequest(body), params(PROJECT_ID));
    expect(response.status).toBe(201);
    const json = (await response.json()) as {
      source: { status: string; type: string };
      upload: { signedUrl: string; path: string; token: string };
    };
    const args = service.rpcCalls[0]?.[1] as Record<string, unknown>;
    expect(args).toMatchObject({ p_type: "pdf", p_title: "Handbook.PDF", p_max_sources: 3 });
    expect(args.p_storage_key).toMatch(new RegExp(`^${PROJECT_ID}/[0-9a-f-]{36}\\.pdf$`));
    expect(json.upload.path).toBe(args.p_storage_key);
    expect(service.storage.signed).toEqual([`knowledge/${String(args.p_storage_key)}`]);
    expect(json.source).toMatchObject({ status: "uploading", type: "pdf" });
    expect(afterTasks).toHaveLength(0); // nothing is processed until finalize
  });

  it("refuses other extensions and sizes over 10 MB with 400, reserving nothing", async () => {
    const service = fakeClient(() => ok(null), reserved(true));
    clients.service = service.client;
    for (const bad of [
      { fileName: "photo.png", fileSize: 10 },
      { fileName: "notes", fileSize: 10 },
      { fileName: "big.pdf", fileSize: 10 * 1024 * 1024 + 1 },
      { fileName: "empty.txt", fileSize: 0 },
    ]) {
      const response = await uploadUrl.POST(jsonRequest(bad), params(PROJECT_ID));
      expect(response.status, bad.fileName).toBe(400);
    }
    expect(service.rpcCalls).toEqual([]);
  });

  it("answers 403 plan_limit at the limit, without a signed URL", async () => {
    const service = fakeClient(() => ok(null), reserved(false));
    clients.service = service.client;
    const response = await uploadUrl.POST(jsonRequest(body), params(PROJECT_ID));
    expect(response.status).toBe(403);
    expect((await errorOf(response)).code).toBe("plan_limit");
    expect(service.storage.signed).toEqual([]);
  });

  it("gives the slot back when the signed URL can't be created", async () => {
    const service = fakeClient(() => ok(null), reserved(true));
    service.storage.failSignedUrl = true;
    clients.service = service.client;
    const response = await uploadUrl.POST(jsonRequest(body), params(PROJECT_ID));
    expect(response.status).toBe(500);
    const deleted = service.queries.find((q) => q.kind === "delete");
    expect(deleted?.eq).toEqual({ id: SOURCE_ID });
  });

  it("gives the slot back when the source can't be read after signing", async () => {
    const service = fakeClient(
      (q) => (q.kind === "select" ? fail("db down") : ok(null)),
      reserved(true),
    );
    clients.service = service.client;
    const response = await uploadUrl.POST(jsonRequest(body), params(PROJECT_ID));
    expect(response.status).toBe(500);
    expect(service.queries.find((q) => q.kind === "delete")?.eq).toEqual({ id: SOURCE_ID });
  });

  it("logs the source id when giving the slot back fails (the 2-hour reclaim takes it)", async () => {
    const service = fakeClient(() => fail("db down"), reserved(true));
    service.storage.failSignedUrl = true;
    clients.service = service.client;
    const response = await uploadUrl.POST(jsonRequest(body), params(PROJECT_ID));
    expect(response.status).toBe(500);
    expect(console.error).toHaveBeenCalledWith(
      "Knowledge reservation not released",
      expect.objectContaining({ sourceId: SOURCE_ID }),
    );
  });

  it("is a 404 for another owner's project", async () => {
    getOwnedProject.mockResolvedValue(null);
    const service = fakeClient(() => ok(null), reserved(true));
    clients.service = service.client;
    expect((await uploadUrl.POST(jsonRequest(body), params(PROJECT_ID))).status).toBe(404);
    expect(service.rpcCalls).toEqual([]);
  });

  it("answers 401 when signed out", async () => {
    getOwnedProject.mockRejectedValue(new NotSignedInError());
    expect((await uploadUrl.POST(jsonRequest(body), params(PROJECT_ID))).status).toBe(401);
  });
});

// --- POST /api/projects/:id/knowledge/finalize --------------------------------
describe("POST /api/projects/:id/knowledge/finalize", () => {
  const KEY = `${PROJECT_ID}/0d9b1f9e-5c1a-4b7e-8f2d-3a4b5c6d7e8f.pdf`;
  const body = { sourceId: SOURCE_ID };

  /** Service: the claim update returns `claimed`; other queries succeed. Owner: `existing`. */
  function setup(claimed: unknown, existing: unknown = null) {
    const service = fakeClient((q: Query) =>
      q.table === "knowledge_sources" && q.kind === "update" ? ok(claimed) : ok(null),
    );
    const owner = fakeClient(() => ok(existing));
    clients.service = service.client;
    clients.owner = owner.client;
    return { service, owner };
  }

  it("claims the source once with a conditional update, checks the PDF, and processes it", async () => {
    const { service } = setup(sourceRow({ type: "pdf", storage_key: KEY }));
    service.storage.files.set(KEY, pdfBytes);

    const response = await finalize.POST(jsonRequest(body), params(PROJECT_ID));
    expect(response.status).toBe(200);
    expect(((await response.json()) as { source: { status: string } }).source.status).toBe(
      "processing",
    );
    const claim = service.queries.find((q) => q.kind === "update");
    expect(claim?.ops[0]).toEqual(["update", { status: "processing" }]);
    expect(claim?.eq).toEqual({ id: SOURCE_ID, project_id: PROJECT_ID, status: "uploading" });
    expect(afterTasks).toHaveLength(1);
    await afterTasks[0]?.();
    expect(processSource).toHaveBeenCalledWith(SOURCE_ID);
  });

  it("sends knowledge_added once with the file type when the upload is finalized", async () => {
    const { service } = setup(sourceRow({ type: "pdf", storage_key: KEY }));
    service.storage.files.set(KEY, pdfBytes);
    await finalize.POST(jsonRequest(body), params(PROJECT_ID));
    expect(trackServerEvent).toHaveBeenCalledTimes(1);
    const [event, resolve] = trackServerEvent.mock.calls[0] as [string, () => unknown];
    expect(event).toBe("knowledge_added");
    expect(resolve()).toEqual({
      distinctId: "user_a",
      properties: { projectId: PROJECT_ID, type: "pdf" },
    });
  });

  it("answers 409 when finalized twice", async () => {
    setup(null, { id: SOURCE_ID });
    const response = await finalize.POST(jsonRequest(body), params(PROJECT_ID));
    expect(response.status).toBe(409);
    expect((await errorOf(response)).code).toBe("conflict");
    expect(afterTasks).toHaveLength(0);
    expect(trackServerEvent).not.toHaveBeenCalled();
  });

  it("is a 404 for a source that isn't in this owner's project", async () => {
    setup(null, null);
    expect((await finalize.POST(jsonRequest(body), params(PROJECT_ID))).status).toBe(404);
  });

  it("is a 404 for another owner's project, before any service-client call", async () => {
    getOwnedProject.mockResolvedValue(null);
    const { service } = setup(sourceRow());
    expect((await finalize.POST(jsonRequest(body), params(PROJECT_ID))).status).toBe(404);
    expect(service.queries).toEqual([]);
  });

  it("rejects a fake PDF (422 file_rejected), deleting the file and the source", async () => {
    const { service } = setup(sourceRow({ type: "pdf", storage_key: KEY }));
    service.storage.files.set(KEY, new TextEncoder().encode("<html>not a pdf</html>"));

    const response = await finalize.POST(jsonRequest(body), params(PROJECT_ID));
    expect(response.status).toBe(422);
    expect(await errorOf(response)).toEqual({
      code: "file_rejected",
      message: "This file isn't a valid PDF.",
    });
    expect(service.storage.removed).toEqual([KEY]);
    expect(service.storage.files.has(KEY)).toBe(false);
    const deleted = service.queries.find((q) => q.kind === "delete");
    expect(deleted?.eq).toEqual({ id: SOURCE_ID });
    expect(afterTasks).toHaveLength(0);
  });

  it("rejects a file over 10 MB by its real size", async () => {
    const { service } = setup(sourceRow({ type: "txt", storage_key: KEY }));
    service.storage.files.set(KEY, new Uint8Array(10 * 1024 * 1024 + 1));
    const response = await finalize.POST(jsonRequest(body), params(PROJECT_ID));
    expect(response.status).toBe(422);
    expect((await errorOf(response)).message).toBe("The file is larger than 10 MB.");
    expect(service.storage.removed).toEqual([KEY]);
  });

  it("rejects when the file was never uploaded", async () => {
    const { service } = setup(sourceRow({ type: "md", storage_key: KEY }));
    const response = await finalize.POST(jsonRequest(body), params(PROJECT_ID));
    expect(response.status).toBe(422);
    expect((await errorOf(response)).message).toBe("We didn't receive the file. Upload it again.");
    expect(service.queries.some((q) => q.kind === "delete")).toBe(true);
  });

  /** The query that puts the claim back to `uploading`, if any. */
  const release = (queries: Query[]) =>
    queries.find((q) => q.kind === "update" && q.eq.status === "processing");

  it.each([
    ["info", "md"],
    ["download", "pdf"],
  ] as const)(
    "a Storage outage on %s is a retryable 500: nothing deleted, source back to uploading",
    async (call, type) => {
      const { service } = setup(sourceRow({ type, storage_key: KEY }));
      service.storage.files.set(KEY, pdfBytes);
      if (call === "info") service.storage.failInfo = true;
      else service.storage.failDownload = true;

      const response = await finalize.POST(jsonRequest(body), params(PROJECT_ID));
      expect(response.status).toBe(500);
      expect(service.storage.removed).toEqual([]);
      expect(service.queries.some((q) => q.kind === "delete")).toBe(false);
      const released = release(service.queries);
      expect(released?.ops[0]).toEqual(["update", { status: "uploading" }]);
      expect(released?.eq).toEqual({ id: SOURCE_ID, status: "processing" });
      expect(afterTasks).toHaveLength(0);
    },
  );

  it("keeps a refused file's source (back to uploading) if Storage can't delete the file", async () => {
    const { service } = setup(sourceRow({ type: "pdf", storage_key: KEY }));
    service.storage.files.set(KEY, new TextEncoder().encode("<html>"));
    service.storage.failRemove = true;
    const response = await finalize.POST(jsonRequest(body), params(PROJECT_ID));
    expect(response.status).toBe(500);
    expect(service.queries.some((q) => q.kind === "delete")).toBe(false);
    expect(release(service.queries)).toBeDefined();
  });

  it("puts the source back to uploading if deleting a refused source fails, and a retry refuses it", async () => {
    const claimed = sourceRow({ type: "pdf", storage_key: KEY });
    let deleteFails = true;
    const service = fakeClient((q) => {
      if (q.kind === "update" && q.eq.status === "uploading") return ok(claimed);
      if (q.kind === "delete" && deleteFails) return fail("db down");
      return ok(null);
    });
    clients.service = service.client;
    clients.owner = fakeClient(() => ok(null)).client;
    service.storage.files.set(KEY, new TextEncoder().encode("<html>"));

    const first = await finalize.POST(jsonRequest(body), params(PROJECT_ID));
    expect(first.status).toBe(500);
    expect(service.storage.files.has(KEY)).toBe(false);
    expect(release(service.queries)).toBeDefined();

    // The retry finds no file: refused again, and the source goes this time.
    deleteFails = false;
    const retry = await finalize.POST(jsonRequest(body), params(PROJECT_ID));
    expect(retry.status).toBe(422);
    expect(afterTasks).toHaveLength(0);
  });

  it("accepts md and txt without a byte check", async () => {
    const { service } = setup(sourceRow({ type: "md", storage_key: KEY }));
    service.storage.files.set(KEY, new TextEncoder().encode("# FAQ"));
    expect((await finalize.POST(jsonRequest(body), params(PROJECT_ID))).status).toBe(200);
  });

  it("validates the body", async () => {
    setup(null);
    expect((await finalize.POST(jsonRequest({ sourceId: "x" }), params(PROJECT_ID))).status).toBe(
      400,
    );
  });

  it("answers 401 when signed out", async () => {
    getOwnedProject.mockRejectedValue(new NotSignedInError());
    expect((await finalize.POST(jsonRequest(body), params(PROJECT_ID))).status).toBe(401);
  });
});

// --- DELETE /api/knowledge/:id ------------------------------------------------
describe("DELETE /api/knowledge/:id", () => {
  const KEY = `${PROJECT_ID}/f.pdf`;
  const del = () => new Request("http://localhost/api/knowledge/x", { method: "DELETE" });

  it("deletes the owner's source and its file (chunks cascade)", async () => {
    const owner = fakeClient(() => ok({ id: SOURCE_ID, storage_key: KEY }));
    const service = fakeClient(() => ok(null));
    clients.owner = owner.client;
    clients.service = service.client;

    const response = await remove.DELETE(del(), params(SOURCE_ID));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ id: SOURCE_ID });
    expect(owner.queries[0]).toMatchObject({ table: "knowledge_sources", kind: "select" });
    expect(service.storage.removed).toEqual([KEY]);
    expect(service.queries.find((q) => q.kind === "delete")?.eq).toEqual({ id: SOURCE_ID });
  });

  it("deletes the source anyway and queues its file when Storage can't delete it", async () => {
    clients.owner = fakeClient(() => ok({ id: SOURCE_ID, storage_key: KEY })).client;
    const service = fakeClient(() => ok(null));
    service.storage.failRemove = true;
    clients.service = service.client;
    const response = await remove.DELETE(del(), params(SOURCE_ID));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ id: SOURCE_ID });
    const upsert = service.queries.find(
      (q) => q.table === "storage_cleanup" && q.kind === "upsert",
    );
    expect(upsert?.ops[0]?.[1]).toEqual([
      expect.objectContaining({ bucket: "knowledge", key: KEY }),
    ]);
    const sourceDelete = service.queries.find(
      (q) => q.table === "knowledge_sources" && q.kind === "delete",
    );
    expect(sourceDelete?.eq).toEqual({ id: SOURCE_ID });
  });

  it("keeps the source (500) when Storage fails and the key can't be queued either", async () => {
    clients.owner = fakeClient(() => ok({ id: SOURCE_ID, storage_key: KEY })).client;
    const service = fakeClient((q) =>
      q.table === "storage_cleanup" ? fail("cleanup table down") : ok(null),
    );
    service.storage.failRemove = true;
    clients.service = service.client;
    expect((await remove.DELETE(del(), params(SOURCE_ID))).status).toBe(500);
    expect(
      service.queries.some((q) => q.table === "knowledge_sources" && q.kind === "delete"),
    ).toBe(false);
  });

  it("retries earlier queued deletes after the ownership check", async () => {
    const queued = { id: "c9", bucket: "knowledge", key: `${PROJECT_ID}/orphan.txt`, attempts: 0 };
    clients.owner = fakeClient(() => ok({ id: SOURCE_ID, storage_key: KEY })).client;
    const service = fakeClient(
      () => ok(null),
      () => ok(null),
      () => ok([queued]),
    );
    clients.service = service.client;
    expect((await remove.DELETE(del(), params(SOURCE_ID))).status).toBe(200);
    expect(service.storage.removed.sort()).toEqual([KEY, queued.key].sort());
    expect(service.claimCalls).toEqual([{ p_limit: 10, p_max_attempts: 10, p_lease_seconds: 60 }]);
    expect(
      service.queries.find((q) => q.table === "storage_cleanup" && q.kind === "delete")?.eq,
    ).toEqual({ id: "c9" });
  });

  it("answers the same when the cleanup retry itself fails", async () => {
    clients.owner = fakeClient(() => ok({ id: SOURCE_ID, storage_key: KEY })).client;
    const service = fakeClient(
      (q) => (q.table === "storage_cleanup" ? fail("cleanup table down") : ok(null)),
      () => ok(null),
      () => fail("cleanup table down"),
    );
    clients.service = service.client;
    const response = await remove.DELETE(del(), params(SOURCE_ID));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ id: SOURCE_ID });
    expect(service.storage.removed).toEqual([KEY]);
  });

  it("deletes pasted text without touching Storage", async () => {
    clients.owner = fakeClient(() => ok({ id: SOURCE_ID, storage_key: null })).client;
    const service = fakeClient(() => ok(null));
    clients.service = service.client;
    expect((await remove.DELETE(del(), params(SOURCE_ID))).status).toBe(200);
    expect(service.storage.removed).toEqual([]);
  });

  it("is a 404 for another owner's source, with no service-client call", async () => {
    clients.owner = fakeClient(() => ok(null)).client; // RLS hides it
    const service = fakeClient(() => ok(null));
    clients.service = service.client;
    const response = await remove.DELETE(del(), params(SOURCE_ID));
    expect(response.status).toBe(404);
    expect(service.queries).toEqual([]);
    expect(service.claimCalls).toEqual([]);
    expect(service.storage.removed).toEqual([]);
  });

  it("validates the id and answers 401 when signed out", async () => {
    expect((await remove.DELETE(del(), params("nope"))).status).toBe(400);
    clients.ownerError = new NotSignedInError();
    expect((await remove.DELETE(del(), params(SOURCE_ID))).status).toBe(401);
  });
});
