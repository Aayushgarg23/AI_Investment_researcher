// lib/llmRetry.ts
// Retry wrapper for Gemini API 429 rate-limit errors.
// Reads the exact retry delay from the error message and waits that long.
// This works because LangChain calls our llm.invoke, and the error propagates.

export async function invokeLLMWithRetry<T>(llm: any, prompt: string, maxRetries = 3): Promise<T> {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await llm.invoke(prompt) as T;
    } catch (error: any) {
      const msg: string = error?.message || String(error);
      const isRateLimit =
        msg.includes('429') ||
        msg.includes('Too Many Requests') ||
        msg.includes('Quota exceeded') ||
        msg.includes('RESOURCE_EXHAUSTED');

      if (!isRateLimit || attempt === maxRetries) {
        throw error;
      }

      // Parse the exact delay from "Please retry in 38.79s"
      let delayMs = 10000; // default 10s
      const match = msg.match(/retry in ([\d.]+)s/i);
      if (match?.[1]) {
        delayMs = Math.ceil(parseFloat(match[1]) * 1000) + 2000; // +2s buffer
      }

      // Fail fast if the required wait is too long for a UI request (e.g. > 15s)
      if (delayMs > 15000) {
        console.warn(`[LLM Retry] Rate limit delay is ${delayMs}ms. Failing fast to avoid timeout.`);
        throw new Error(`Rate limit exceeded and retry delay (${Math.ceil(delayMs/1000)}s) is too long to wait. ${msg}`);
      }

      console.warn(`[LLM Retry] Attempt ${attempt}/${maxRetries} — Rate limited. Waiting ${Math.ceil(delayMs / 1000)}s...`);
      await new Promise<void>((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw new Error(`LLM failed after ${maxRetries} retries.`);
}
