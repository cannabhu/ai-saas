/** A required OpenAI setting is missing. The message names the variable, never a value. */
export class MissingOpenAIConfigError extends Error {
  constructor(variable: string) {
    super(`${variable} is not set. Add it to the app's environment variables.`);
    this.name = "MissingOpenAIConfigError";
  }
}

/** OpenAI returned embeddings we can't store (wrong count or dimensions). */
export class EmbeddingError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "EmbeddingError";
  }
}
