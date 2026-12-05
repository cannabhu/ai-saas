import "server-only";
import { getChatModel, getOpenAI } from "../openai";
import { MAX_REPLY_TOKENS, type ChatPromptMessage } from "./prompt";

export class AnswerError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "AnswerError";
  }
}

export type Answer = {
  reply: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
};

/** One chat completion with the configured small model. */
export async function answer(messages: ChatPromptMessage[]): Promise<Answer> {
  const model = getChatModel();
  const completion = await getOpenAI().chat.completions.create({
    model,
    messages,
    max_completion_tokens: MAX_REPLY_TOKENS,
  });
  const reply = completion.choices[0]?.message?.content?.trim();
  if (!reply) throw new AnswerError("The model returned no reply.");
  return {
    reply,
    model: completion.model || model,
    inputTokens: completion.usage?.prompt_tokens ?? 0,
    outputTokens: completion.usage?.completion_tokens ?? 0,
  };
}
