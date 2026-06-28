// lib/agent/nodes/valuation.ts
// Node 6: PURE DETERMINISTIC CODE — NO LLM CALL
// Computes PEG ratio and Graham Number for a rule-based valuation verdict.
// Peter Lynch's PEG rule + Benjamin Graham's formula.
// If neither can be computed: verdict = "Unclear" (never silently defaults to "Fairly Valued")

import type { AgentState, ValuationResult } from "../state";

export async function valuation(
  state: AgentState
): Promise<Partial<AgentState>> {
  if (state.resolutionFailed || !state.profile || state.fundamentals.length === 0) {
    return {
      valuation: {
        verdict: "Unclear",
        pegRatio: null,
        grahamNumber: null,
        currentPrice: state.profile?.price ?? null,
        notes: ["Insufficient data for valuation analysis"],
      },
    };
  }

  const current = state.fundamentals[0];
  const prior = state.fundamentals[1] ?? null;
  const { price, peRatio } = state.profile;

  const notes: string[] = [];
  let verdict: ValuationResult["verdict"] = "Unclear";
  let pegRatio: number | null = null;
  let grahamNumber: number | null = null;

  // ── Method 1: PEG Ratio (Peter Lynch) ──
  // PEG = P/E ÷ Earnings Growth %
  // Only valid when: PE exists, earnings growth > 0
  let pegComputed = false;

  if (peRatio && peRatio > 0 && prior && current.netIncome && prior.netIncome) {
    const netIncomeGrowth =
      (current.netIncome - prior.netIncome) / Math.abs(prior.netIncome) * 100;

    if (netIncomeGrowth > 0) {
      pegRatio = parseFloat((peRatio / netIncomeGrowth).toFixed(3));
      pegComputed = true;

      if (pegRatio < 1.0) {
        verdict = "Undervalued";
        notes.push(
          `PEG = ${pegRatio.toFixed(2)} (< 1.0 → Undervalued per Peter Lynch's rule). ` +
          `P/E ${peRatio.toFixed(1)} ÷ earnings growth ${netIncomeGrowth.toFixed(1)}%.`
        );
      } else if (pegRatio <= 1.5) {
        verdict = "Fairly Valued";
        notes.push(
          `PEG = ${pegRatio.toFixed(2)} (1.0–1.5 → Fairly Valued per Peter Lynch's rule). ` +
          `P/E ${peRatio.toFixed(1)} ÷ earnings growth ${netIncomeGrowth.toFixed(1)}%.`
        );
      } else {
        verdict = "Overvalued";
        notes.push(
          `PEG = ${pegRatio.toFixed(2)} (> 1.5 → Overvalued per Peter Lynch's rule). ` +
          `P/E ${peRatio.toFixed(1)} ÷ earnings growth ${netIncomeGrowth.toFixed(1)}%.`
        );
      }
    } else if (prior.netIncome <= 0) {
      notes.push(
        `PEG unavailable — prior-year net income was negative (${prior.netIncome?.toFixed(0)}), so growth % is undefined.`
      );
    } else {
      notes.push(
        `PEG unavailable — earnings growth is ${netIncomeGrowth.toFixed(1)}% (non-positive). PEG only meaningful with positive growth.`
      );
    }
  } else if (!peRatio || peRatio <= 0) {
    notes.push("PEG unavailable — no positive P/E ratio found in data.");
  } else if (!prior) {
    notes.push("PEG unavailable — no prior-year data for earnings growth calculation.");
  }

  // ── Method 2: Graham Number (fallback if PEG not computed) ──
  // Graham Number = sqrt(22.5 × EPS × BVPS)
  // Only valid when EPS > 0 AND BVPS > 0
  if (!pegComputed) {
    const eps =
      current.netIncome && current.sharesOutstanding && current.sharesOutstanding > 0
        ? current.netIncome / current.sharesOutstanding
        : null;

    const bvps =
      current.totalEquity && current.sharesOutstanding && current.sharesOutstanding > 0
        ? current.totalEquity / current.sharesOutstanding
        : null;

    if (eps !== null && bvps !== null && eps > 0 && bvps > 0) {
      grahamNumber = parseFloat(Math.sqrt(22.5 * eps * bvps).toFixed(2));

      if (price !== null && price > 0) {
        const fairBandLow = grahamNumber * 0.85;  // -15%
        const fairBandHigh = grahamNumber * 1.15; // +15%

        if (price < fairBandLow) {
          verdict = "Undervalued";
          notes.push(
            `Graham Number = $${grahamNumber.toFixed(2)}. Current price $${price.toFixed(2)} is >15% below Graham Number → Undervalued. ` +
            `(EPS ${eps.toFixed(2)}, BVPS ${bvps.toFixed(2)})`
          );
        } else if (price > fairBandHigh) {
          verdict = "Overvalued";
          notes.push(
            `Graham Number = $${grahamNumber.toFixed(2)}. Current price $${price.toFixed(2)} is >15% above Graham Number → Overvalued. ` +
            `(EPS ${eps.toFixed(2)}, BVPS ${bvps.toFixed(2)})`
          );
        } else {
          verdict = "Fairly Valued";
          notes.push(
            `Graham Number = $${grahamNumber.toFixed(2)}. Current price $${price.toFixed(2)} is within ±15% fair band → Fairly Valued. ` +
            `(EPS ${eps.toFixed(2)}, BVPS ${bvps.toFixed(2)})`
          );
        }
      } else {
        verdict = "Unclear";
        notes.push(
          `Graham Number computed ($${grahamNumber.toFixed(2)}) but no current price available for comparison.`
        );
      }
    } else {
      const reasons: string[] = [];
      if (eps === null || eps <= 0) reasons.push(`EPS is ${eps === null ? "unavailable" : eps.toFixed(2) + " (≤ 0)"}`);
      if (bvps === null || bvps <= 0) reasons.push(`BVPS is ${bvps === null ? "unavailable" : bvps.toFixed(2) + " (≤ 0)"}`);
      verdict = "Unclear";
      notes.push(`Graham Number unavailable — ${reasons.join("; ")}. Both must be > 0.`);
    }
  }

  return {
    valuation: {
      verdict,
      pegRatio,
      grahamNumber,
      currentPrice: price,
      notes,
    },
  };
}
