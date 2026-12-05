import "server-only";
import OpenAI from "openai";
import { MissingOpenAIConfigError } from "./errors";

let cached: { apiKey: string; client: OpenAI } | undefined;

/**
 * The server's OpenAI client. The only place that reads OPENAI_API_KEY.
 * Throws MissingOpenAIConfigError at once if the key is missing, before any request.
 */
export function getOpenAI(): OpenAI {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) throw new MissingOpenAIConfigError("OPENAI_API_KEY");
  if (cached?.apiKey !== apiKey) cached = { apiKey, client: new OpenAI({ apiKey }) };
  return cached.client;
}

/**
 * The chat model (product owner decision: a small, cheap model, switchable by env).
 * Throws MissingOpenAIConfigError at once if OPENAI_CHAT_MODEL is missing.
 */
export function getChatModel(): string {
  const model = process.env.OPENAI_CHAT_MODEL?.trim();
  if (!model) throw new MissingOpenAIConfigError("OPENAI_CHAT_MODEL");
  return model;
}
