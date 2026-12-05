import { describe, expect, it } from "vitest";
import { apiErrorSchema } from "@askwell/shared";
import { unauthorizedResponse } from "../../lib/auth/unauthorized";

describe("unauthorizedResponse", () => {
  it("is a 401 with the shared ApiError shape and the unauthorized code", async () => {
    const res = unauthorizedResponse();
    expect(res.status).toBe(401);
    const body = apiErrorSchema.parse(await res.json());
    expect(body.error.code).toBe("unauthorized");
  });
});
