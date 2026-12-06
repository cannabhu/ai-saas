// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_WIDGET_CONFIG, MAX_WIDGET_LABEL_LENGTH } from "@askwell/shared";
import { PROJECT_ID, ROW, fakeClient, jsonRequest, params } from "../fakes";

const owner = fakeClient();
const service = fakeClient();
const ensureAccount = vi.fn();

vi.mock("server-only", () => ({}));
vi.mock("@clerk/nextjs/server", () => ({ auth: vi.fn() }));
vi.mock("../../../../lib/posthog/track", () => ({ trackServerEvent: vi.fn() }));
vi.mock("../../../../lib/supabase", async () => {
  const errors = await vi.importActual<typeof import("../../../../lib/supabase/errors")>(
    "../../../../lib/supabase/errors",
  );
  return {
    ...errors,
    createOwnerClient: vi.fn(async () => owner.client),
    createServiceClient: vi.fn(() => service.client),
  };
});
vi.mock("../../../../lib/accounts/ensure-account", async () => {
  const actual = await vi.importActual<typeof import("../../../../lib/accounts/ensure-account")>(
    "../../../../lib/accounts/ensure-account",
  );
  return { ...actual, ensureAccount };
});

const { PATCH } = await import("../../../../app/api/projects/[id]/config/route");
const { NotSignedInError } = await import("../../../../lib/supabase/errors");
const { routeAccess } = await import("../../../../lib/auth/routes");

const OTHER_ID = "b7d1f0aa-2c3e-4f50-8a61-7b8c9d0e1f23";

const SAVED_ROW = {
  button_color: "#1a2b3c",
  position: "top-left",
  label: "Ask us",
  animation: "slide",
  header_text: "Hi there",
  show_badge: false,
};
const SAVED_CONFIG = {
  buttonColor: "#1a2b3c",
  position: "top-left",
  label: "Ask us",
  animation: "slide",
  headerText: "Hi there",
  showBadge: false,
};

function patch(body: unknown, id = PROJECT_ID) {
  return PATCH(jsonRequest("PATCH", body), params(id));
}

async function body(response: Response) {
  return (await response.json()) as Record<string, unknown>;
}

function asPlan(plan: "free" | "pro") {
  ensureAccount.mockResolvedValue({ clerkUserId: "user_a", plan, createdAt: "x" });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  owner.state.calls = [];
  service.state.calls = [];
  // The owner client finds the project (owned) unless a test says otherwise.
  owner.state.next = { data: ROW, error: null };
  service.state.next = { data: SAVED_ROW, error: null };
  asPlan("pro");
});

describe("PATCH /api/projects/:id/config", () => {
  it("is an owner API route (signed-out callers get 401 from the proxy)", () => {
    expect(routeAccess(`/api/projects/${PROJECT_ID}/config`)).toBe("owner-api");
  });

  it("saves a Pro owner's config with the service client and returns it", async () => {
    const response = await patch(SAVED_CONFIG);
    expect(response.status).toBe(200);
    expect(await body(response)).toEqual({ config: SAVED_CONFIG });

    // Ownership through the owner client (RLS), then the write through the service client.
    expect(owner.state.calls).toContainEqual(["eq", "id", PROJECT_ID]);
    expect(service.state.calls[0]).toEqual(["from", "widget_configs"]);
    expect(service.state.calls[1]).toEqual([
      "upsert",
      { project_id: PROJECT_ID, ...SAVED_ROW },
      { onConflict: "project_id" },
    ]);
  });

  it("writes only the settings sent, so the rest keep their stored values", async () => {
    const response = await patch({ buttonColor: "#ABCDEF" });
    expect(response.status).toBe(200);
    expect(service.state.calls[1]).toEqual([
      "upsert",
      { project_id: PROJECT_ID, button_color: "#abcdef" },
      { onConflict: "project_id" },
    ]);
  });

  it("refuses a Free owner's change with 402 and writes nothing", async () => {
    asPlan("free");
    const response = await patch({ buttonColor: "#ff0000" });
    expect(response.status).toBe(402);
    expect(await body(response)).toEqual({
      error: { code: "payment_required", message: "Upgrade to Pro to customize your widget." },
    });
    expect(service.client.from).not.toHaveBeenCalled();
  });

  it.each([
    ["position", { position: "top-left" }],
    ["label", { label: "Ask us" }],
    ["animation", { animation: "scale" }],
    ["header text", { headerText: "Hi" }],
    ["badge", { showBadge: false }],
  ])("refuses a Free owner's %s change with 402", async (_name, change) => {
    asPlan("free");
    const response = await patch({ ...change });
    expect(response.status).toBe(402);
    expect(service.client.from).not.toHaveBeenCalled();
  });

  it("refuses a Free owner's change even when the other settings are defaults", async () => {
    asPlan("free");
    const response = await patch({ ...DEFAULT_WIDGET_CONFIG, showBadge: false });
    expect(response.status).toBe(402);
    expect(service.client.from).not.toHaveBeenCalled();
  });

  it("returns 404 for another owner's project, before reading the plan or writing", async () => {
    owner.state.next = { data: null, error: null };
    const response = await patch({ buttonColor: "#ff0000" }, OTHER_ID);
    expect(response.status).toBe(404);
    expect(await body(response)).toEqual({
      error: { code: "not_found", message: "Project not found." },
    });
    expect(ensureAccount).not.toHaveBeenCalled();
    expect(service.client.from).not.toHaveBeenCalled();
  });

  it("returns 401 when signed out", async () => {
    const { createOwnerClient } = await import("../../../../lib/supabase");
    vi.mocked(createOwnerClient).mockRejectedValueOnce(new NotSignedInError());
    const response = await patch({ buttonColor: "#ff0000" });
    expect(response.status).toBe(401);
    expect(await body(response)).toEqual({
      error: { code: "unauthorized", message: "Sign in to use this route." },
    });
    expect(service.client.from).not.toHaveBeenCalled();
  });

  it.each([
    ["a bad color", { buttonColor: "red" }],
    ["a short hex color", { buttonColor: "#fff" }],
    ["an unknown field", { buttonColor: "#ff0000", fontSize: 14 }],
    ["a label that is too long", { label: "x".repeat(MAX_WIDGET_LABEL_LENGTH + 1) }],
    ["an empty label", { label: "   " }],
    ["an unknown position", { position: "middle" }],
    ["a badge that isn't a boolean", { showBadge: "no" }],
    ["no settings", {}],
    ["an array", [{ buttonColor: "#ff0000" }]],
  ])("returns 400 for %s, before any database call", async (_name, input) => {
    const response = await patch(input);
    expect(response.status).toBe(400);
    expect((await body(response)).error).toMatchObject({ code: "validation_failed" });
    expect(owner.client.from).not.toHaveBeenCalled();
    expect(service.client.from).not.toHaveBeenCalled();
  });

  it("returns 400 for a body that isn't JSON", async () => {
    const response = await patch("{not json");
    expect(response.status).toBe(400);
  });

  it("returns 400 for a project id that isn't a UUID", async () => {
    const response = await patch({ buttonColor: "#ff0000" }, "not-a-uuid");
    expect(response.status).toBe(400);
    expect(owner.client.from).not.toHaveBeenCalled();
  });

  it("hides a failed write behind a 500", async () => {
    service.state.next = { data: null, error: { message: "relation secret_table does not exist" } };
    const response = await patch({ buttonColor: "#ff0000" });
    expect(response.status).toBe(500);
    expect(JSON.stringify(await body(response))).not.toContain("secret_table");
  });
});
