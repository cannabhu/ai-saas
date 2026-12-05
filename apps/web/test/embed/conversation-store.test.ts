import { beforeEach, describe, expect, it } from "vitest";
import {
  loadConversationId,
  resetConversationMemory,
  saveConversationId,
} from "../../components/embed/conversation-store";

beforeEach(() => {
  window.localStorage.clear();
  resetConversationMemory();
});

describe("conversation store", () => {
  it("keeps one conversation per key and visitor in localStorage", () => {
    saveConversationId("pk_a1234567", "v1", "c-a");
    saveConversationId("pk_b1234567", "v1", "c-b");
    resetConversationMemory(); // as after a reload
    expect(loadConversationId("pk_a1234567", "v1")).toBe("c-a");
    expect(loadConversationId("pk_b1234567", "v1")).toBe("c-b");
    expect(loadConversationId("pk_a1234567", "v2")).toBeUndefined();
  });

  it("falls back to memory when localStorage throws", () => {
    const throwing = () => {
      throw new DOMException("blocked", "SecurityError");
    };
    saveConversationId("pk_a1234567", "v1", "c-mem", throwing);
    expect(loadConversationId("pk_a1234567", "v1", throwing)).toBe("c-mem");
  });
});
