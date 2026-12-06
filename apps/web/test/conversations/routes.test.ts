// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeQuery, params, ROW, PROJECT_ID, type Call, type Result } from "../api/projects/fakes";

/** An owner client fake that answers each `from()` with the next queued result. */
function queuedClient() {
  const state = { queue: [] as Result[], calls: [] as Call[] };
  const client = {
    from: vi.fn((table: string) => {
      state.calls.push(["from", table]);
      return fakeQuery(state.queue.shift() ?? { data: null, error: null }, state.calls);
    }),
    rpc: vi.fn(),
  };
  return { client, state };
}

const owner = queuedClient();
const service = queuedClient();

vi.mock("server-only", () => ({}));
vi.mock("@clerk/nextjs/server", () => ({ auth: vi.fn() }));
vi.mock("../../lib/supabase", async () => {
  const errors = await vi.importActual<typeof import("../../lib/supabase/errors")>(
    "../../lib/supabase/errors",
  );
  return {
    ...errors,
    createOwnerClient: vi.fn(async () => owner.client),
    createServiceClient: vi.fn(() => service.client),
  };
});

const list = await import("../../app/api/projects/[id]/conversations/route");
const thread = await import("../../app/api/conversations/[id]/route");
const { NotSignedInError } = await import("../../lib/supabase/errors");
const { createOwnerClient } = await import("../../lib/supabase");
const { routeAccess } = await import("../../lib/auth/routes");

const CONV_NEW = "11111111-1111-4111-8111-111111111111";
const CONV_OLD = "22222222-2222-4222-8222-222222222222";
const REQ = new Request("http://localhost/api");

async function json(response: Response) {
  return (await response.json()) as Record<string, unknown>;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  owner.state.queue = [];
  owner.state.calls = [];
  service.state.queue = [];
  service.state.calls = [];
});

describe("owner-only routes", () => {
  it("are owner API routes (signed-out callers get a 401 from the proxy)", () => {
    expect(routeAccess(`/api/projects/${PROJECT_ID}/conversations`)).toBe("owner-api");
    expect(routeAccess(`/api/conversations/${CONV_NEW}`)).toBe("owner-api");
  });
});

describe("GET /api/projects/:id/conversations", () => {
  const rows = [
    {
      id: CONV_NEW,
      visitor_id: "visitor_b",
      created_at: "2026-12-06T10:00:00+00:00",
      messages: [{ count: 4 }],
      first: [{ body: `  Do you ship\n to Canada? ${"x ".repeat(100)}`, created_at: "x" }],
    },
    {
      id: CONV_OLD,
      visitor_id: "visitor_a",
      created_at: "2026-12-05T09:00:00+00:00",
      messages: [{ count: 2 }],
      first: [{ body: "What are your hours?", created_at: "x" }],
    },
  ];

  it("returns the project's conversations newest first with preview and count", async () => {
    owner.state.queue = [
      { data: ROW, error: null },
      { data: rows, error: null },
    ];
    const response = await list.GET(REQ, params(PROJECT_ID));
    expect(response.status).toBe(200);
    const body = (await json(response)) as {
      conversations: { id: string; preview: string; messageCount: number; visitorId: string }[];
    };
    expect(body.conversations.map((c) => c.id)).toEqual([CONV_NEW, CONV_OLD]);
    expect(body.conversations[1]).toEqual({
      id: CONV_OLD,
      visitorId: "visitor_a",
      preview: "What are your hours?",
      messageCount: 2,
      createdAt: "2026-12-05T09:00:00+00:00",
    });
    const first = body.conversations[0];
    expect(first?.messageCount).toBe(4);
    expect(first?.preview.startsWith("Do you ship to Canada? x x")).toBe(true);
    expect(first?.preview.endsWith("…")).toBe(true);
    expect(Array.from(first?.preview ?? "").length).toBeLessThanOrEqual(121);
  });

  it("reads through the owner client in one list query: newest first, capped at 100", async () => {
    owner.state.queue = [
      { data: ROW, error: null },
      { data: [], error: null },
    ];
    await list.GET(REQ, params(PROJECT_ID));
    const calls = owner.state.calls;
    expect(calls.filter((c) => c[0] === "from")).toEqual([
      ["from", "projects"],
      ["from", "conversations"],
    ]);
    const select = calls.find((c) => c[0] === "select" && String(c[1]).includes("visitor_id"));
    expect(String(select?.[1])).toContain("messages(count)");
    expect(String(select?.[1])).toContain("first:messages(body, created_at)");
    expect(calls).toContainEqual(["eq", "project_id", PROJECT_ID]);
    expect(calls).toContainEqual(["order", "created_at", { ascending: false }]);
    expect(calls).toContainEqual(["limit", 100]);
    expect(calls).toContainEqual(["limit", 1, { referencedTable: "first" }]);
    expect(service.client.from).not.toHaveBeenCalled();
  });

  it("returns an empty list for a project with no conversations", async () => {
    owner.state.queue = [
      { data: ROW, error: null },
      { data: [], error: null },
    ];
    const response = await list.GET(REQ, params(PROJECT_ID));
    expect(await json(response)).toEqual({ conversations: [] });
  });

  it("returns 404 for another owner's (or a missing) project", async () => {
    owner.state.queue = [{ data: null, error: null }];
    const response = await list.GET(REQ, params(PROJECT_ID));
    expect(response.status).toBe(404);
    expect(await json(response)).toEqual({
      error: { code: "not_found", message: "Project not found." },
    });
    expect(owner.state.calls.filter((c) => c[0] === "from")).toEqual([["from", "projects"]]);
  });

  it("returns 400 for a malformed id without reading", async () => {
    const response = await list.GET(REQ, params("not-a-uuid"));
    expect(response.status).toBe(400);
    expect(owner.client.from).not.toHaveBeenCalled();
  });

  it("returns 401 when signed out", async () => {
    vi.mocked(createOwnerClient).mockRejectedValueOnce(new NotSignedInError());
    const response = await list.GET(REQ, params(PROJECT_ID));
    expect(response.status).toBe(401);
    expect(await json(response)).toEqual({
      error: { code: "unauthorized", message: "Sign in to use this route." },
    });
  });

  it("returns a generic 500 when the list read fails", async () => {
    owner.state.queue = [
      { data: ROW, error: null },
      { data: null, error: { message: "db detail" } },
    ];
    const response = await list.GET(REQ, params(PROJECT_ID));
    expect(response.status).toBe(500);
    expect(JSON.stringify(await json(response))).not.toContain("db detail");
  });
});

describe("GET /api/conversations/:id", () => {
  const row = {
    id: CONV_NEW,
    project_id: PROJECT_ID,
    visitor_id: "visitor_b",
    created_at: "2026-12-06T10:00:00+00:00",
    messages: [
      { id: "m1", role: "visitor", body: "<b>hi</b>", created_at: "2026-12-06T10:00:00+00:00" },
      { id: "m2", role: "bot", body: "Hello!", created_at: "2026-12-06T10:00:00.000001+00:00" },
    ],
  };

  it("returns the conversation with its messages oldest first", async () => {
    owner.state.queue = [{ data: row, error: null }];
    const response = await thread.GET(REQ, params(CONV_NEW));
    expect(response.status).toBe(200);
    expect(await json(response)).toEqual({
      conversation: {
        id: CONV_NEW,
        projectId: PROJECT_ID,
        visitorId: "visitor_b",
        createdAt: "2026-12-06T10:00:00+00:00",
      },
      messages: [
        { id: "m1", role: "visitor", body: "<b>hi</b>", createdAt: "2026-12-06T10:00:00+00:00" },
        { id: "m2", role: "bot", body: "Hello!", createdAt: "2026-12-06T10:00:00.000001+00:00" },
      ],
    });
    const calls = owner.state.calls;
    expect(calls).toContainEqual(["eq", "id", CONV_NEW]);
    expect(calls).toContainEqual([
      "order",
      "created_at",
      { referencedTable: "messages", ascending: true },
    ]);
    expect(service.client.from).not.toHaveBeenCalled();
  });

  it("returns 404 for another owner's (or a missing) conversation", async () => {
    owner.state.queue = [{ data: null, error: null }];
    const response = await thread.GET(REQ, params(CONV_NEW));
    expect(response.status).toBe(404);
    expect(await json(response)).toEqual({
      error: { code: "not_found", message: "Conversation not found." },
    });
  });

  it("returns 400 for a malformed id without reading", async () => {
    const response = await thread.GET(REQ, params("123"));
    expect(response.status).toBe(400);
    expect(owner.client.from).not.toHaveBeenCalled();
  });

  it("returns 401 when signed out", async () => {
    vi.mocked(createOwnerClient).mockRejectedValueOnce(new NotSignedInError());
    const response = await thread.GET(REQ, params(CONV_NEW));
    expect(response.status).toBe(401);
  });

  it("returns a generic 500 on an unknown message role", async () => {
    owner.state.queue = [
      { data: { ...row, messages: [{ ...row.messages[0], role: "admin" }] }, error: null },
    ];
    const response = await thread.GET(REQ, params(CONV_NEW));
    expect(response.status).toBe(500);
  });
});
