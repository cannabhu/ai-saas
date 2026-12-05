import { describe, expect, it } from "vitest";
import { ERROR_CODES, ERROR_STATUS, apiError, apiErrorSchema } from "./index";

describe("errors", () => {
  it("maps codes to the statuses routes rely on", () => {
    expect(ERROR_STATUS.validation_failed).toBe(400);
    expect(ERROR_STATUS.unauthorized).toBe(401);
    expect(ERROR_STATUS.payment_required).toBe(402);
    expect(ERROR_STATUS.forbidden).toBe(403);
    expect(ERROR_STATUS.not_found).toBe(404);
    expect(ERROR_STATUS.rate_limited).toBe(429);
    expect(ERROR_STATUS.internal).toBe(500);
  });

  it("gives every code an error status", () => {
    for (const code of ERROR_CODES) {
      expect(ERROR_STATUS[code]).toBeGreaterThanOrEqual(400);
    }
  });

  it("builds a body that matches apiErrorSchema", () => {
    const { status, body } = apiError("payment_required", "Upgrade to Pro to customize");
    expect(status).toBe(402);
    expect(body).toEqual({
      error: { code: "payment_required", message: "Upgrade to Pro to customize" },
    });
    expect(apiErrorSchema.safeParse(body).success).toBe(true);
    expect(apiErrorSchema.safeParse({ error: { code: "nope", message: "x" } }).success).toBe(false);
  });
});
