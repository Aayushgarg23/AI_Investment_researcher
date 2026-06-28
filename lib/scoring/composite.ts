// lib/scoring/composite.ts
// Composite Quant Score (0–100)
// Weighting (a judgment call — see README.md and DECISIONS.md D-07):
//   Piotroski: 40% (most auditable — 9 checks directly from 2 years of filings)
//   Altman:    30% (financial health signal)
//   Greenblatt: 30% (quality + cheapness combined)

import type { PiotroskiResult, AltmanResult, GreenblattResult } from "../agent/state";

export function computeComposite(
  piotroski: PiotroskiResult | null,
  altman: AltmanResult | null,
  greenblatt: GreenblattResult | null
): { score: number; label: "Strong" | "Adequate" | "Weak" } | null {
  // Need at least one score to compute
  if (!piotroski && !altman && !greenblatt) return null;

  // Piotroski: 0-9 scaled to 0-40 points
  const piotroskiPoints = piotroski ? (piotroski.score / 9) * 40 : 0;

  // Altman: Safe=30, Grey=15, Distress=0
  let altmanPoints = 0;
  if (altman) {
    if (altman.zone === "Safe") altmanPoints = 30;
    else if (altman.zone === "Grey") altmanPoints = 15;
    else altmanPoints = 0;
  }

  // Greenblatt: quadrant → points
  // "High quality, cheap" = 30, "High quality, expensive" = 20,
  // "Low quality, cheap" = 10, "Low quality, expensive" = 0
  let greenblattPoints = 0;
  if (greenblatt) {
    if (greenblatt.quadrant === "High quality, cheap") greenblattPoints = 30;
    else if (greenblatt.quadrant === "High quality, expensive") greenblattPoints = 20;
    else if (greenblatt.quadrant === "Low quality, cheap") greenblattPoints = 10;
    else greenblattPoints = 0; // "Low quality, expensive" or "Unclear"
  }

  const score = Math.round(piotroskiPoints + altmanPoints + greenblattPoints);

  let label: "Strong" | "Adequate" | "Weak";
  if (score >= 70) label = "Strong";
  else if (score >= 40) label = "Adequate";
  else label = "Weak";

  return { score, label };
}
