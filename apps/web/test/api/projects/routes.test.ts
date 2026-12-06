// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PLAN_LIMITS } from "@askwell/shared";
import { PROJECT, PROJECT_ID, ROW, fakeClient, jsonRequest, params } from "./fakes";

const owner = fakeClient();
const service = fakeClient();
const ensureAccount = vi.fn();
const trackServerEvent = vi.fn();

vi.mock("server-only", () => ({}));
vi.mock("../../../lib/posthog/track", () => ({ trackServerEvent }));
vi.mock("@clerk/nextjs/server", () => ({ auth: vi.fn() }));
vi.mock("../../../lib/supabase", async () => {
  const errors = await vi.importActual<typeof import("../../../lib/supabase/errors")>(
    "../../../lib/supabase/errors",
  );
  return {
    ...errors,
    createOwnerClient: vi.fn(async () => owner.client),
    createServiceClient: vi.fn(() => service.client),
  };
});
vi.mock("../../../lib/accounts/ensure-account", async () => {
  const actual = await vi.importActual<typeof import("../../../lib/accounts/ensure-account")>(
    "../../../lib/accounts/ensure-account",
  );
  return { ...actual, ensureAccount };
});

const collection = await import("../../../app/api/projects/route");
const single = await import("../../../app/api/projects/[id]/route");
const { NotSignedInError } = await import("../../../lib/supabase/errors");
const { AccountError } = await import("../../../lib/accounts/ensure-account");
const { routeAccess } = await import("../../../lib/auth/routes");

const OTHER_ID = "b7d1f0aa-2c3e-4f50-8a61-7b8c9d0e1f23";

async function body(response: Response) {
  return (await response.json()) as Record<string, unknown>;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  owner.state.calls = [];
  service.state.calls = [];
  owner.state.next = { data: null, error: null };
  service.state.next = { data: null, error: null };
  ensureAccount.mockResolvedValue({ clerkUserId: "user_a", plan: "free", createdAt: "x" });
});

describe("GET /api/projects", () => {
  it("lists the owner's projects through the owner client", async () => {
    owner.state.next = { data: [ROW], error: null };
    const response = await collection.GET();
    expect(response.status).toBe(200);
    expect(await body(response)).toEqual({ projects: [PROJECT] });
    expect(owner.state.calls[0]).toEqual(["from", "projects"]);
    expect(service.client.from).not.toHaveBeenCalled();
    expect(service.client.rpc).not.toHaveBeenCalled();
  });

  it("returns 401 when signed out", async () => {
    const { createOwnerClient } = await import("../../../lib/supabase");
    vi.mocked(createOwnerClient).mockRejectedValueOnce(new NotSignedInError());
    const response = await collection.GET();
    expect(response.status).toBe(401);
    expect(await body(response)).toEqual({
      error: { code: "unauthorized", message: "Sign in to use this route." },
    });
  });

  it("hides database errors behind a 500", async () => {
    owner.state.next = { data: null, error: { message: "relation secret_table does not exist" } };
    const response = await collection.GET();
    expect(response.status).toBe(500);
    expect(JSON.stringify(await body(response))).not.toContain("secret_table");
  });
});

describe("POST /api/projects", () => {
  it("creates the project with the plan's limit, read on the server", async () => {
    service.state.next = { data: ROW, error: null };
    const response = await collection.POST(jsonRequest("POST", { name: "  Acme docs  " }));
    expect(response.status).toBe(201);
    expect(await body(response)).toEqual({ project: PROJECT });
    expect(service.client.rpc).toHaveBeenCalledWith("create_project", {
      p_owner_id: "user_a",
      p_name: "Acme docs",
      p_max_projects: PLAN_LIMITS.free.projects,
    });
  });

  it("sends project_created once, as the owner, with the new project's id", async () => {
    service.state.next = { data: ROW, error: null };
    await collection.POST(jsonRequest("POST", { name: "Acme docs" }));
    expect(trackServerEvent).toHaveBeenCalledTimes(1);
    const [event, resolve] = trackServerEvent.mock.calls[0] as [string, () => unknown];
    expect(event).toBe("project_created");
    expect(resolve()).toEqual({ distinctId: "user_a", properties: { projectId: PROJECT.id } });
  });

  it("passes Pro's limit of 5 for a Pro account", async () => {
    ensureAccount.mockResolvedValue({ clerkUserId: "user_p", plan: "pro", createdAt: "x" });
    service.state.next = { data: ROW, error: null };
    await collection.POST(jsonRequest("POST", { name: "Second" }));
    expect(service.client.rpc).toHaveBeenCalledWith(
      "create_project",
      expect.objectContaining({ p_owner_id: "user_p", p_max_projects: 5 }),
    );
  });

  it("refuses the second project on Free with 403 plan_limit", async () => {
    service.state.next = { data: null, error: { message: "plan_limit", code: "P0001" } };
    const response = await collection.POST(jsonRequest("POST", { name: "Second" }));
    expect(response.status).toBe(403);
    expect(await body(response)).toEqual({
      error: { code: "plan_limit", message: "Your Free plan allows 1 project." },
    });
    expect(trackServerEvent).not.toHaveBeenCalled();
  });

  it("ignores an owner or limit sent in the body", async () => {
    const response = await collection.POST(
      jsonRequest("POST", { name: "X", ownerId: "user_b", maxProjects: 99 }),
    );
    expect(response.status).toBe(400);
    expect(service.client.rpc).not.toHaveBeenCalled();
  });

  it.each([
    ["empty name", { name: "   " }],
    ["missing name", {}],
    ["too long", { name: "x".repeat(101) }],
    ["not JSON", "name=Acme"],
  ])("returns 400 validation_failed for %s", async (_case, payload) => {
    const response = await collection.POST(jsonRequest("POST", payload));
    expect(response.status).toBe(400);
    expect((await body(response)).error).toMatchObject({ code: "validation_failed" });
    expect(ensureAccount).not.toHaveBeenCalled();
    expect(service.client.rpc).not.toHaveBeenCalled();
  });

  it("returns 401 when signed out, before touching the database", async () => {
    ensureAccount.mockRejectedValue(new NotSignedInError());
    const response = await collection.POST(jsonRequest("POST", { name: "Acme" }));
    expect(response.status).toBe(401);
    expect(service.client.rpc).not.toHaveBeenCalled();
  });

  it("returns 500 when the account can't be read", async () => {
    ensureAccount.mockRejectedValue(new AccountError("boom"));
    const response = await collection.POST(jsonRequest("POST", { name: "Acme" }));
    expect(response.status).toBe(500);
    expect(service.client.rpc).not.toHaveBeenCalled();
  });
});

describe("PATCH /api/projects/:id", () => {
  it("renames through the owner client, changing only the name", async () => {
    owner.state.next = { data: { ...ROW, name: "Renamed" }, error: null };
    const response = await single.PATCH(
      jsonRequest("PATCH", { name: "Renamed" }),
      params(PROJECT_ID),
    );
    expect(response.status).toBe(200);
    expect(await body(response)).toEqual({ project: { ...PROJECT, name: "Renamed" } });
    expect(owner.state.calls).toContainEqual(["update", { name: "Renamed" }]);
    expect(owner.state.calls).toContainEqual(["eq", "id", PROJECT_ID]);
    expect(service.client.from).not.toHaveBeenCalled();
  });

  it("returns 404 for another owner's project (RLS matches no row)", async () => {
    owner.state.next = { data: null, error: null };
    const response = await single.PATCH(jsonRequest("PATCH", { name: "Mine" }), params(OTHER_ID));
    expect(response.status).toBe(404);
    expect(await body(response)).toEqual({
      error: { code: "not_found", message: "Project not found." },
    });
  });

  it.each([
    ["a bad id", "not-a-uuid", { name: "X" }],
    ["an empty name", PROJECT_ID, { name: "" }],
    ["another column", PROJECT_ID, { publicKey: "pk_stolen12345678" }],
  ])("returns 400 for %s", async (_case, id, payload) => {
    const response = await single.PATCH(jsonRequest("PATCH", payload), params(id));
    expect(response.status).toBe(400);
    expect(owner.client.from).not.toHaveBeenCalled();
  });
});

describe("DELETE /api/projects/:id", () => {
  it("deletes through the owner client", async () => {
    owner.state.next = { data: { id: PROJECT_ID }, error: null };
    const response = await single.DELETE(jsonRequest("DELETE", ""), params(PROJECT_ID));
    expect(response.status).toBe(200);
    expect(await body(response)).toEqual({ id: PROJECT_ID });
    expect(owner.state.calls).toContainEqual(["delete"]);
    expect(owner.state.calls).toContainEqual(["eq", "id", PROJECT_ID]);
    expect(service.client.from).not.toHaveBeenCalled();
  });

  it("returns 404 for another owner's project", async () => {
    owner.state.next = { data: null, error: null };
    const response = await single.DELETE(jsonRequest("DELETE", ""), params(OTHER_ID));
    expect(response.status).toBe(404);
  });

  it("returns 400 for a bad id", async () => {
    const response = await single.DELETE(jsonRequest("DELETE", ""), params("1; drop table"));
    expect(response.status).toBe(400);
    expect(owner.client.from).not.toHaveBeenCalled();
  });
});

describe("signed out", () => {
  it("the proxy treats every projects route as an owner API (401 JSON)", () => {
    for (const path of ["/api/projects", `/api/projects/${PROJECT_ID}`]) {
      expect(routeAccess(path), path).toBe("owner-api");
    }
  });
});
