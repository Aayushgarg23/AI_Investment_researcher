// lib/agent/nodes/synthesize.ts
// Node 8: Gemini structured call — BULL CASE
// Given everything gathered so far, produce a thesis for INVESTING.
// This is not a restatement of facts — it is a synthesized argument.

import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { invokeLLMWithRetry } from "../../llmRetry";
import { z } from "zod";
import type { AgentState } from "../state";

const bullCaseSchema = z.object({
  thesis: z.string().describe("One-sentence investment thesis"),
  supportingPoints: z.array(z.string()).describe("3-5 concrete reasons supporting the INVEST lean"),
  preliminaryLean: z.enum(["INVEST", "PASS"]),
  confidence: z.enum(["High", "Medium", "Low"]),
});

export async function synthesize(
  state: AgentState
): Promise<Partial<AgentState>> {
  // Short-circuit if resolution failed
  if (state.resolutionFailed) {
    return {
      bullCase: {
        thesis: "Company could not be verified as a public entity.",
        supportingPoints: [],
        preliminaryLean: "PASS",
        confidence: "High",
      },
    };
  }

  try {
    const llm = new ChatGoogleGenerativeAI({
      model: process.env.GEMINI_MODEL || "gemini-2.5-flash",
      apiKey: process.env.GEMINI_API_KEY,
      temperature: 0.2,
      maxRetries: 0,
    }).withStructuredOutput(bullCaseSchema);

    const { profile, quant, valuation, risk, news, qualitative } = state;

    const prompt = `You are a Senior Equity Research Analyst at a top-tier institutional asset management firm. Your task is to build the BULL CASE for ${profile?.name} (${profile?.ticker}).

Your job is to construct the strongest honest argument FOR investing in this company, based on the data below. You are playing the BULL role in a structured debate. You must be deeply analytical, forward-looking, and constructive.

When constructing your thesis and supporting points, you MUST implicitly or explicitly analyze:
- Total Addressable Market (TAM) or industry tailwinds.
- Specific growth catalysts (e.g. product launches, regulatory shifts, macro trends).
- The company's competitive moat against specific rivals (e.g. if assessing NVIDIA, mention AMD, Intel, or custom silicon).

== COMPANY PROFILE ==
Sector: ${profile?.sector} | Industry: ${profile?.industry}
Market Cap: ${profile?.marketCap ? `$${(profile.marketCap / 1e9).toFixed(1)}B` : "N/A"}
Description: ${profile?.description?.slice(0, 300) ?? "N/A"}

== QUANTITATIVE SCORES ==
Composite Score: ${quant?.compositeScore ?? "N/A"}/100 (${quant?.compositeLabel ?? "N/A"})
Piotroski F-Score: ${quant?.piotroski?.score ?? "N/A"}/9 (${quant?.piotroski?.band ?? "N/A"})
Altman Z-Score: ${quant?.altman?.z?.toFixed(2) ?? "N/A"} (Zone: ${quant?.altman?.zone ?? "N/A"})
Greenblatt: ${quant?.greenblatt?.quadrant ?? "N/A"}

== VALUATION ==
Verdict: ${valuation?.verdict ?? "Unclear"}
${valuation?.notes?.join(" ") ?? ""}

== RISK ASSESSMENT ==
Risk Level: ${risk?.level ?? "Unknown"}
Flags: ${risk?.flags?.join("; ") ?? "None"}

== NEWS SENTIMENT ==
${news?.sentiment ?? "Unknown"} — ${news?.summary ?? "No data"}
Key Events: ${news?.keyEvents?.join("; ") ?? "None"}

== QUALITATIVE ==
Moat: ${qualitative?.moatType ?? "Unknown"} (${qualitative?.moatStrength ?? "Unknown"})
Business: ${qualitative?.businessSummary ?? "N/A"}
Management: ${qualitative?.managementAssessment ?? "N/A"}
Competitive Position: ${qualitative?.competitivePosition ?? "N/A"}

Based on this data, produce:
1. A highly convincing, professional one-sentence investment thesis.
2. 3-5 concrete supporting points (cite specific metrics, TAM, and catalysts).
3. A preliminary lean (INVEST or PASS).
4. Your confidence level (High / Medium / Low).`;

    const bullCase = await invokeLLMWithRetry(llm, prompt);
    return { bullCase: bullCase as any };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[synthesize]", msg);
    return {
      bullCase: {
        thesis: "Bull case synthesis unavailable due to a technical error.",
        supportingPoints: [],
        preliminaryLean: "PASS",
        confidence: "Low",
      },
      errors: [`synthesize: ${msg}`],
    };
  }
}
