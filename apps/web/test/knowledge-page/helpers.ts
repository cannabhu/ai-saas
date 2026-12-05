import type { KnowledgeSource } from "@askwell/shared";

export const PROJECT_ID = "3f1c2b6e-8a4d-4c1e-9b7a-2d5e6f708192";
export const SOURCE_ID = "8b0d2e4a-1c3f-4a5b-9d7e-0f1a2b3c4d5e";

let n = 0;
export function source(overrides: Partial<KnowledgeSource> = {}): KnowledgeSource {
  n += 1;
  return {
    id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
    projectId: PROJECT_ID,
    title: `Source ${n}`,
    type: "text",
    status: "ready",
    createdAt: "2026-12-05T11:00:00+00:00",
    ...overrides,
  };
}

export const json = (body: unknown, status = 200) => Response.json(body, { status });
export const apiError = (code: string, message: string, status: number) =>
  json({ error: { code, message } }, status);

/** A stand-in for XMLHttpRequest: records PUTs and answers with `FakeXhr.status`. */
export class FakeXhr {
  static status = 200;
  static fail = false;
  static sent: { method: string; url: string; headers: Record<string, string>; body: unknown }[] =
    [];
  static onSend: (() => void) | null = null;

  upload: { onprogress: ((event: ProgressEvent) => void) | null } = { onprogress: null };
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onabort: (() => void) | null = null;
  status = 0;
  private method = "";
  private url = "";
  private headers: Record<string, string> = {};

  open(method: string, url: string) {
    this.method = method;
    this.url = url;
  }
  setRequestHeader(name: string, value: string) {
    this.headers[name] = value;
  }
  send(body: unknown) {
    FakeXhr.sent.push({ method: this.method, url: this.url, headers: this.headers, body });
    FakeXhr.onSend?.();
    queueMicrotask(() => {
      if (FakeXhr.fail) return this.onerror?.();
      this.upload.onprogress?.({ lengthComputable: true, loaded: 5, total: 10 } as ProgressEvent);
      this.status = FakeXhr.status;
      this.onload?.();
    });
  }

  static reset() {
    FakeXhr.status = 200;
    FakeXhr.fail = false;
    FakeXhr.sent = [];
    FakeXhr.onSend = null;
  }
}
