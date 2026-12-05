// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PROJECT, PROJECT_ID, ROW, fakeClient } from "./fakes";

const owner = fakeClient();

vi.mock("server-only", () => ({}));
vi.mock("../../../lib/supabase", () => ({ createOwnerClient: vi.fn(async () => owner.client) }));

const { getOwnedProject, ProjectReadError } =
  await import("../../../lib/projects/get-owned-project");

beforeEach(() => {
  owner.state.calls = [];
});

describe("getOwnedProject", () => {
  it("returns the project read through the owner client", async () => {
    owner.state.next = { data: ROW, error: null };
    await expect(getOwnedProject(PROJECT_ID)).resolves.toEqual(PROJECT);
    expect(owner.state.calls).toContainEqual(["from", "projects"]);
    expect(owner.state.calls).toContainEqual(["eq", "id", PROJECT_ID]);
  });

  it("returns null when RLS hides the row or it doesn't exist", async () => {
    owner.state.next = { data: null, error: null };
    await expect(getOwnedProject(PROJECT_ID)).resolves.toBeNull();
  });

  it("throws ProjectReadError when the read fails", async () => {
    owner.state.next = { data: null, error: { message: "timeout" } };
    await expect(getOwnedProject(PROJECT_ID)).rejects.toBeInstanceOf(ProjectReadError);
  });
});
