import { describe, expect, it } from "vitest";
import { unauthorizedResponse } from "../../lib/auth/unauthorized";

describe("unauthorizedResponse", () => {
  it("is a 401 with the API error shape", async () => {
    const res = unauthorizedResponse();
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({
      error: { code: "unauthorized", message: expect.any(String) },
    });
  });
});
