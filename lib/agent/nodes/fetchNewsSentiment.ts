// lib/agent/nodes/fetchNewsSentiment.ts
// Node 3: Tavily search for recent news → Gemini structured output

import { tavilySearch } from "../../tavily";
import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { invokeLLMWithRetry } from "../../llmRetry";
import { z } from "zod";
import type { AgentState } from "../state";

const sentimentSchema = z.object({
  sentiment: z.enum(["Positive", "Neutral", "Negative"]),
  summary: z.string().describe("2-3 sentence summary of the news landscape"),
  keyEvents: z.array(z.string()).describe("3-5 key recent events or developments"),
});

export async function fetchNewsSentiment(
  state: AgentState
): Promise<Partial<AgentState>> {
  if (state.resolutionFailed || !state.profile) {
    return { news: null };
  }

  const { name, ticker } = state.profile;

  try {
    const query = `"${name}" OR "${ticker}" stock news recent earnings`;
    const tavilyResult = await tavilySearch(query, {
      maxResults: 6,
      searchDepth: "advanced",
      daysBack: 120,
    });

    const urls = tavilyResult.results.map((r) => r.url).filter(Boolean);
    const snippets = tavilyResult.results
      .map((r, i) => `[${i + 1}] ${r.title}\n${r.content}`)
      .join("\n\n");

    const llm = new ChatGoogleGenerativeAI({
      model: process.env.GEMINI_MODEL || "gemini-2.5-flash",
      apiKey: process.env.GEMINI_API_KEY,
      temperature: 0.1,
      maxRetries: 0, // We handle retries manually in invokeLLMWithRetry
    }).withStructuredOutput(sentimentSchema);

    const prompt = `You are a financial news analyst. Based ONLY on the search results below, assess the news sentiment for ${name} (${ticker}).

RULES:
- Base your answer ONLY on the provided search results. Do not use prior knowledge.
- If results are thin, say so plainly rather than guessing.
- Do not fabricate events.

SEARCH RESULTS:
${snippets || "No search results available."}

Provide: overall sentiment (Positive/Neutral/Negative), a 2-3 sentence summary, and 3-5 key recent events.`;

    const news = await invokeLLMWithRetry(llm, prompt);
    return { news: { ...(news as any), keyEvents: (news as any).keyEvents ?? [] }, sources: urls };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[fetchNewsSentiment]", msg);
    return {
      news: {
        sentiment: "Neutral",
        summary: `News analysis failed: ${msg.slice(0, 200)}`,
        keyEvents: [],
      },
      errors: [`fetchNewsSentiment: ${msg}`],
    };
  }
}
