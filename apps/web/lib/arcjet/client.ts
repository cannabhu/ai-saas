import "server-only";
import arcjet, { detectPromptInjection, fixedWindow } from "@arcjet/next";

/** Chat: 20 messages per minute per public key + IP (docs/project.md §6.6 step 1). */
export const CHAT_LIMIT = { max: 20, window: "1m" } as const;
/** Config: looser, since every page view of a customer site loads it once. */
export const CONFIG_LIMIT = { max: 120, window: "1m" } as const;

/** Rate limits count per public key and client IP. */
const CHARACTERISTICS = ["publicKey", "ip.src"] as const;

export class MissingArcjetKeyError extends Error {
  constructor() {
    super("ARCJET_KEY is not set");
    this.name = "MissingArcjetKeyError";
  }
}

/** The only reader of ARCJET_KEY. Throws MissingArcjetKeyError when it's missing. */
function arcjetKey(): string {
  const key = process.env.ARCJET_KEY?.trim();
  if (!key) throw new MissingArcjetKeyError();
  return key;
}

function createChatClient(key: string) {
  return arcjet({
    key,
    characteristics: CHARACTERISTICS,
    rules: [fixedWindow({ mode: "LIVE", ...CHAT_LIMIT }), detectPromptInjection({ mode: "LIVE" })],
  });
}

function createConfigClient(key: string) {
  return arcjet({
    key,
    characteristics: CHARACTERISTICS,
    rules: [fixedWindow({ mode: "LIVE", ...CONFIG_LIMIT })],
  });
}

let chat: { key: string; client: ReturnType<typeof createChatClient> } | undefined;
let config: { key: string; client: ReturnType<typeof createConfigClient> } | undefined;

export function getChatClient() {
  const key = arcjetKey();
  if (chat?.key !== key) chat = { key, client: createChatClient(key) };
  return chat.client;
}

export function getConfigClient() {
  const key = arcjetKey();
  if (config?.key !== key) config = { key, client: createConfigClient(key) };
  return config.client;
}
