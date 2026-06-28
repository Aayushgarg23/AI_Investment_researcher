// lib/scoring/greenblatt.ts
// Greenblatt "Magic Formula" — Joel Greenblatt (2005), "The Little Book That Beats The Market"
// Two metrics: Earnings Yield (cheap?) + Return on Capital (quality?)
// Combined into one of 4 quadrants.
//
// NOTE: netFixedAssets ≈ totalAssets - currentAssets is a simplification per the brief.
// A more precise version would use PP&E from the balance sheet.

import type { YearlyFundamentals } from "../agent/state";
import type { GreenblattResult } from "../agent/state";

export function computeGreenblatt(
  data: YearlyFundamentals,
  enterpriseValue: number | null
): GreenblattResult {
  const { ebit, totalAssets, currentAssets, workingCapital } = data;

  // netFixedAssets ≈ totalAssets - currentAssets (brief-specified simplification)
  const netFixedAssets =
    totalAssets != null && currentAssets != null
      ? totalAssets - currentAssets
      : null;

  // investedCapital = workingCapital + netFixedAssets
  const investedCapital =
    workingCapital != null && netFixedAssets != null
      ? workingCapital + netFixedAssets
      : null;

  // Earnings Yield = EBIT / Enterprise Value  (cheap if > 8%)
  let earningsYield: number | null = null;
  if (ebit != null && enterpriseValue != null && enterpriseValue > 0) {
    earningsYield = ebit / enterpriseValue;
  }

  // Return on Capital = EBIT / Invested Capital  (high quality if > 15%)
  let returnOnCapital: number | null = null;
  if (ebit != null && investedCapital != null && investedCapital > 0) {
    returnOnCapital = ebit / investedCapital;
  }

  // Need at least one metric to classify
  if (earningsYield === null && returnOnCapital === null) {
    return { earningsYield: null, returnOnCapital: null, quadrant: "Unclear" };
  }

  const isCheap = earningsYield !== null ? earningsYield > 0.08 : false;
  const isHighQuality = returnOnCapital !== null ? returnOnCapital > 0.15 : false;

  let quadrant: GreenblattResult["quadrant"];
  if (isHighQuality && isCheap) quadrant = "High quality, cheap";
  else if (isHighQuality && !isCheap) quadrant = "High quality, expensive";
  else if (!isHighQuality && isCheap) quadrant = "Low quality, cheap";
  else quadrant = "Low quality, expensive";

  return {
    earningsYield: earningsYield !== null ? parseFloat(earningsYield.toFixed(4)) : null,
    returnOnCapital: returnOnCapital !== null ? parseFloat(returnOnCapital.toFixed(4)) : null,
    quadrant,
  };
}
