// lib/agent/nodes/fetchQualitative.ts
// Node 4: Tavily search for business model / moat / management → Gemini structured output

import { tavilySearch } from "../../tavily";
import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { invokeLLMWithRetry } from "../../llmRetry";
import { z } from "zod";
import type { AgentState } from "../state";

const qualitativeSchema = z.object({
  businessSummary: z.string().describe("What the company does and how it makes money"),
  moatType: z.string().describe("Category of competitive advantage (e.g. network effects, switching costs, brand, IP, cost advantage, none)"),
  moatStrength: z
    .enum(["Strong", "Moderate", "Weak", "None evident"])
    .describe("Honest assessment of moat durability"),
  managementAssessment: z.string().describe("Quality and track record of leadership"),
  competitivePosition: z.string().describe("Standing vs industry peers"),
});

export async function fetchQualitative(
  state: AgentState
): Promise<Partial<AgentState>> {
  if (state.resolutionFailed || !state.profile) {
    return { qualitative: null };
  }

  const { name, ticker, sector } = state.profile;

  try {
    const query = `"${name}" business model competitive moat management leadership strategy ${sector}`;
    const tavilyResult = await tavilySearch(query, {
      maxResults: 6,
      searchDepth: "advanced",
      daysBack: 180,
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
    }).withStructuredOutput(qualitativeSchema);

    const prompt = `You are a rigorous equity research analyst assessing ${name} (${ticker}, sector: ${sector}).

Based ONLY on the search results below, provide a qualitative assessment.

HONESTY RULES:
- Do NOT default to positive assessments.
- "None evident" and "Weak" for moatStrength are valid, honest answers.
- If a company is in a commoditized industry with no obvious differentiation, say "None evident".
- If evidence is thin, say what you can observe and note the limitation.

SEARCH RESULTS:
${snippets || "No search results available."}

Provide a rigorous assessment of the business model, competitive moat (type and strength), management quality, and competitive position.`;

    const qualitative = await invokeLLMWithRetry(llm, prompt);
    return { qualitative: qualitative as any, sources: urls };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[fetchQualitative]", msg);
    return {
      qualitative: {
        businessSummary: `Qualitative analysis failed: ${msg.slice(0, 200)}`,
        moatType: "Unknown",
        moatStrength: "None evident",
        managementAssessment: "Data unavailable",
        competitivePosition: "Data unavailable",
      },
      errors: [`fetchQualitative: ${msg}`],
    };
  }
}
