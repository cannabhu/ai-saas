import { afterEach, describe, expect, it, vi } from "vitest";
import { idSchema } from "@askwell/shared";
import { uuid } from "../../components/embed/uuid";

afterEach(() => vi.restoreAllMocks());

describe("uuid", () => {
  it("falls back to getRandomValues when randomUUID is unavailable (insecure context)", () => {
    vi.spyOn(crypto, "randomUUID").mockImplementation(() => {
      throw new TypeError("not a secure context");
    });
    const a = uuid();
    expect(idSchema.safeParse(a).success).toBe(true);
    expect(uuid()).not.toBe(a);
  });
});
