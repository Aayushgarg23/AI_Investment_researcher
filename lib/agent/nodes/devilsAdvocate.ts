// lib/agent/nodes/devilsAdvocate.ts
// Node 9: Gemini structured call — BEAR CASE (adversarial red-teaming)
// This is the "structured debate protocol" step — it must be a genuinely SEPARATE,
// ADVERSARIAL LLM call that challenges the bull case, not a restatement of risks.
// Modeled on BlackRock's AlphaAgents debate protocol (arXiv:2508.11152).

import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { invokeLLMWithRetry } from "../../llmRetry";
import { z } from "zod";
import type { AgentState } from "../state";

const bearCaseSchema = z.object({
  counterThesis: z.string().describe("One-sentence counter-argument to the bull case"),
  risks: z.array(z.string()).describe("3-5 strongest counter-arguments a skeptical analyst would raise"),
  wouldChangeLeanTo: z.enum(["INVEST", "PASS", "No change"]),
});

export async function devilsAdvocate(
  state: AgentState
): Promise<Partial<AgentState>> {
  // Short-circuit if resolution failed
  if (state.resolutionFailed) {
    return {
      bearCase: {
        counterThesis: "No public company data exists to evaluate.",
        risks: ["Cannot assess a company with no verifiable public listing"],
        wouldChangeLeanTo: "PASS",
      },
    };
  }

  try {
    const llm = new ChatGoogleGenerativeAI({
      model: process.env.GEMINI_MODEL || "gemini-2.5-flash",
      apiKey: process.env.GEMINI_API_KEY,
      temperature: 0.3,
      maxRetries: 0,
    }).withStructuredOutput(bearCaseSchema);

    const { profile, bullCase, quant, valuation, risk, news, qualitative } = state;

    const prompt = `You are a ruthless, skeptical short-seller and devil's advocate analyst at a top-tier hedge fund. Your job is to RED-TEAM the following bull case for ${profile?.name} (${profile?.ticker}).

⚠️ YOUR ROLE:
- You are NOT trying to be balanced. You are specifically tasked with finding the STRONGEST POSSIBLE counter-arguments.
- Attack the bull case directly — find its weakest assumptions, most optimistic projections, and what it glosses over.
- Do not be polite. A real short-seller would exploit every weakness.
- You MUST explicitly analyze macroeconomic headwinds, risks of margin compression, and specific competitive threats.

== BULL CASE TO RED-TEAM ==
Thesis: "${bullCase?.thesis ?? "No thesis"}"
Supporting Points:
${bullCase?.supportingPoints?.map((p, i) => `  ${i + 1}. ${p}`).join("\n") ?? "None"}
Preliminary Lean: ${bullCase?.preliminaryLean ?? "Unknown"} (Confidence: ${bullCase?.confidence ?? "Unknown"})

== UNDERLYING DATA (for context) ==
Quant Score: ${quant?.compositeScore ?? "N/A"}/100
Risk Level: ${risk?.level ?? "Unknown"} | Risk Flags: ${risk?.flags?.join("; ") ?? "None"}
Valuation: ${valuation?.verdict ?? "Unclear"} | ${valuation?.notes?.[0] ?? ""}
News: ${news?.sentiment ?? "Unknown"} — ${news?.summary ?? ""}
Moat: ${qualitative?.moatStrength ?? "Unknown"} | ${qualitative?.moatType ?? ""}

Now produce:
1. A highly convincing, professional one-sentence counter-thesis that directly undermines the bull case.
2. 3-5 specific, concrete risks (e.g. macro headwinds, margin erosion, specific rival actions). Use the data!
3. Whether your bear case would change the lean to INVEST, PASS, or "No change"`;

    const bearCase = await invokeLLMWithRetry(llm, prompt);
    return { bearCase: bearCase as any };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[devilsAdvocate]", msg);
    return {
      bearCase: {
        counterThesis: "Bear case analysis unavailable due to a technical error.",
        risks: [],
        wouldChangeLeanTo: "No change",
      },
      errors: [`devilsAdvocate: ${msg}`],
    };
  }
}
