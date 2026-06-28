// lib/agent/nodes/quantAnalysis.ts
// Node 5: PURE DETERMINISTIC CODE — NO LLM CALL
// Computes Piotroski F-Score, Altman Z-Score, Greenblatt Magic Formula,
// and the composite 0-100 score.
// Determinism is intentional: financial arithmetic has one right answer;
// an LLM can silently get arithmetic wrong.

import { computePiotroski } from "../../scoring/piotroski";
import { computeAltman } from "../../scoring/altman";
import { computeGreenblatt } from "../../scoring/greenblatt";
import { computeComposite } from "../../scoring/composite";
import type { AgentState } from "../state";

export async function quantAnalysis(
  state: AgentState
): Promise<Partial<AgentState>> {
  if (state.resolutionFailed || !state.profile || state.fundamentals.length === 0) {
    return {
      quant: {
        piotroski: null,
        altman: null,
        greenblatt: null,
        compositeScore: null,
        compositeLabel: null,
        errors: ["No fundamentals data available for quantitative analysis"],
      },
    };
  }

  const errors: string[] = [];
  const current = state.fundamentals[0];    // Most recent year
  const prior = state.fundamentals[1] ?? null;  // Prior year (may be null)
  const { marketCap, enterpriseValue } = state.profile;

  // ── Piotroski F-Score ──
  let piotroski = null;
  try {
    piotroski = computePiotroski(current, prior);
  } catch (err) {
    errors.push(`Piotroski: ${err instanceof Error ? err.message : String(err)}`);
  }

  // ── Altman Z-Score ──
  let altman = null;
  try {
    altman = computeAltman(current, marketCap);
  } catch (err) {
    errors.push(`Altman: ${err instanceof Error ? err.message : String(err)}`);
  }

  // ── Greenblatt Magic Formula ──
  let greenblatt = null;
  try {
    greenblatt = computeGreenblatt(current, enterpriseValue);
  } catch (err) {
    errors.push(`Greenblatt: ${err instanceof Error ? err.message : String(err)}`);
  }

  // ── History (Up to 5 years) ──
  const history: { year: number; piotroski: number | null; altman: number | null }[] = [];
  
  for (let i = 0; i < state.fundamentals.length; i++) {
    const curr = state.fundamentals[i];
    const prev = state.fundamentals[i + 1] ?? null;
    
    let histPiotroski = null;
    try {
      histPiotroski = computePiotroski(curr, prev).score;
    } catch {}

    let histAltman = null;
    try {
      histAltman = computeAltman(curr, marketCap).z;
    } catch {}

    history.push({
      year: curr.year,
      piotroski: histPiotroski,
      altman: histAltman,
    });
  }

  // Reverse so it's chronological (oldest to newest) for charting
  history.reverse();

  // ── Composite Score ──
  const compositeResult = computeComposite(piotroski, altman, greenblatt);

  return {
    quant: {
      piotroski,
      altman,
      greenblatt,
      compositeScore: compositeResult?.score ?? null,
      compositeLabel: compositeResult?.label ?? null,
      history,
      errors,
    },
    ...(errors.length > 0 ? { errors } : {}),
  };
}
