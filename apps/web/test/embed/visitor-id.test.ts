import { beforeEach, describe, expect, it } from "vitest";
import { visitorIdSchema } from "@askwell/shared";
import { getVisitorId, newVisitorId, VISITOR_ID_STORAGE_KEY } from "../../components/embed";
import { resetMemoryVisitorId } from "../../components/embed/visitor-id";

beforeEach(() => {
  window.localStorage.clear();
  resetMemoryVisitorId();
});

describe("visitor ID", () => {
  it("is random and passes visitorIdSchema", () => {
    const a = newVisitorId();
    expect(visitorIdSchema.safeParse(a).success).toBe(true);
    expect(newVisitorId()).not.toBe(a);
  });

  it("is stored in localStorage and reused (as after a reload)", () => {
    const first = getVisitorId();
    expect(window.localStorage.getItem(VISITOR_ID_STORAGE_KEY)).toBe(first);
    expect(getVisitorId()).toBe(first);
  });

  it("replaces a stored value that isn't a valid ID", () => {
    window.localStorage.setItem(VISITOR_ID_STORAGE_KEY, "bad id!");
    const id = getVisitorId();
    expect(id).not.toBe("bad id!");
    expect(visitorIdSchema.safeParse(id).success).toBe(true);
  });

  it("falls back to an in-memory ID when localStorage throws", () => {
    const throwing = () => {
      throw new DOMException("blocked", "SecurityError");
    };
    const a = getVisitorId(throwing);
    expect(visitorIdSchema.safeParse(a).success).toBe(true);
    expect(getVisitorId(throwing)).toBe(a);

    const broken = {
      getItem: () => null,
      setItem: () => {
        throw new DOMException("quota", "QuotaExceededError");
      },
    } as unknown as Storage;
    expect(getVisitorId(() => broken)).toBe(a);
  });
});
