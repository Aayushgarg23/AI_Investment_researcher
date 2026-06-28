// lib/agent/nodes/finalDecision.ts
// Node 10: Gemini structured call — Final INVEST/PASS verdict
// Reconciles bull case + bear case + quant score + risk level.
// SHORT-CIRCUITS to a clean PASS if resolutionFailed was set in node 1.

import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { invokeLLMWithRetry } from "../../llmRetry";
import { z } from "zod";
import type { AgentState } from "../state";

const finalDecisionSchema = z.object({
  decision: z.enum(["INVEST", "PASS"]),
  conviction: z.enum(["High", "Medium", "Low"]),
  oneLiner: z.string().describe("One punchy sentence summarizing the verdict and why"),
  reasoning: z.string().describe("2-3 paragraph analytical reasoning for the verdict"),
  keyReasons: z.array(z.string()).describe("3-5 bullet reasons supporting the decision"),
  keyRisks: z.array(z.string()).describe("3-5 key risks to this thesis"),
  whatWouldChangeOurMind: z.array(z.string()).describe("2-4 specific conditions that would reverse this verdict"),
});

export async function finalDecision(
  state: AgentState
): Promise<Partial<AgentState>> {
  // SHORT-CIRCUIT: if resolution failed, return clean PASS — no debate on empty inputs
  if (state.resolutionFailed) {
    const name = state.companyName;
    return {
      finalDecision: {
        decision: "PASS",
        conviction: "High",
        oneLiner: `PASS — couldn't verify a public listing for "${name}".`,
        reasoning:
          `InvestIQ could not resolve "${name}" to a publicly traded company. ` +
          `This may mean the company is private, recently delisted, or the name was entered differently ` +
          `than it appears on exchanges. Without verified public financial data, no investment recommendation can be made. ` +
          `Try entering the ticker symbol directly (e.g. "NVDA" instead of "Nvidia Corporation Ltd").`,
        keyReasons: [
          `"${name}" could not be matched to a public ticker`,
          "No financial statements or market data available",
          "Investment analysis requires verifiable public filing data",
        ],
        keyRisks: [
          "If this company is real and public, try the ticker symbol directly",
          "If recently IPO'd, data may not yet be indexed by FMP",
        ],
        whatWouldChangeOurMind: [
          "Provide the exact ticker symbol (e.g. 'TSLA', 'RELIANCE.NS')",
          "Confirm the company is publicly listed on a major exchange",
        ],
      },
    };
  }

  try {
    const llm = new ChatGoogleGenerativeAI({
      model: process.env.GEMINI_MODEL || "gemini-2.5-flash",
      apiKey: process.env.GEMINI_API_KEY,
      temperature: 0.1,
      maxRetries: 0,
    }).withStructuredOutput(finalDecisionSchema);

    const { profile, quant, valuation, risk, bullCase, bearCase, news } = state;

    const prompt = `You are a Chief Investment Officer and Portfolio Manager at an elite hedge fund, making a final INVEST or PASS recommendation on ${profile?.name} (${profile?.ticker}).

You have received a structured bull case and a structured bear case from two analyst teams. Your job is to weigh both arguments against the quantitative data, valuation, and macroeconomic context, and make a definitive, highly analytical decision.

== QUANTITATIVE EVIDENCE ==
Composite Score: ${quant?.compositeScore ?? "N/A"}/100 (${quant?.compositeLabel ?? "N/A"})
• Piotroski F-Score: ${quant?.piotroski?.score ?? "N/A"}/9 — ${quant?.piotroski?.band ?? "N/A"}
• Altman Z-Score: ${quant?.altman?.z?.toFixed(2) ?? "N/A"} — ${quant?.altman?.zone ?? "N/A"} zone
• Greenblatt: ${quant?.greenblatt?.quadrant ?? "N/A"}

== VALUATION ==
${valuation?.verdict ?? "Unclear"}: ${valuation?.notes?.join(" ") ?? "No valuation data"}

== RISK ASSESSMENT ==
Level: ${risk?.level ?? "Unknown"}
${risk?.flags?.map((f) => `• ${f}`).join("\n") ?? "No flags"}

== NEWS SENTIMENT ==
${news?.sentiment ?? "Unknown"} — ${news?.summary ?? "No data"}

== BULL CASE ==
Thesis: "${bullCase?.thesis ?? "N/A"}"
Supporting Points:
${bullCase?.supportingPoints?.map((p) => `• ${p}`).join("\n") ?? "None"}
Lean: ${bullCase?.preliminaryLean} | Confidence: ${bullCase?.confidence}

== BEAR CASE (Devil's Advocate) ==
Counter-Thesis: "${bearCase?.counterThesis ?? "N/A"}"
Counter-Arguments:
${bearCase?.risks?.map((r) => `• ${r}`).join("\n") ?? "None"}
Would Change Lean To: ${bearCase?.wouldChangeLeanTo ?? "Unknown"}

Weigh all evidence. Make a definitive INVEST or PASS call with full, institutional-grade reasoning.
Be highly specific — cite the quant scores, valuation data, TAM, competitive dynamics, and specific debate points.
Your reasoning must read like a polished investment committee memo.
State what would change your mind (be concrete, e.g. "Gross margins stabilizing at 45%" rather than "margins improve").`;

    const decision = await invokeLLMWithRetry(llm, prompt);
    return { finalDecision: decision as any };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[finalDecision]", msg);
    return {
      finalDecision: {
        decision: "PASS",
        conviction: "Low",
        oneLiner: "Final analysis unavailable due to a technical error — defaulting to PASS.",
        reasoning: `An error occurred during the final decision synthesis: ${msg}. All prior analysis is available above.`,
        keyReasons: ["Technical error in final synthesis"],
        keyRisks: ["Results may be incomplete"],
        whatWouldChangeOurMind: ["Re-run the analysis"],
      },
      errors: [`finalDecision: ${msg}`],
    };
  }
}
