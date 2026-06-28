// lib/scoring/altman.ts
// Altman Z-Score — public company form (1968, revised coefficients)
// ⚠️ IMPORTANT CAVEAT: This formula's coefficients were calibrated on US manufacturing firms.
//    It is a noisier signal for banks, financial companies, and asset-light software businesses.
//    Always surface this caveat in the UI — do not hide it.
// Reference: Altman (1968), "Financial Ratios, Discriminant Analysis and the Prediction of
// Corporate Bankruptcy"

import type { YearlyFundamentals } from "../agent/state";
import type { AltmanResult } from "../agent/state";

export function computeAltman(
  data: YearlyFundamentals,
  marketCap: number | null
): AltmanResult | null {
  const {
    workingCapital,
    totalAssets,
    retainedEarnings,
    ebit,
    totalLiabilities,
    totalEquity,
    revenue,
  } = data;

  // Need totalAssets > 0 to compute ratios
  if (!totalAssets || totalAssets <= 0) return null;

  // A = Working Capital / Total Assets
  const A = workingCapital != null ? workingCapital / totalAssets : 0;

  // B = Retained Earnings / Total Assets
  const B = retainedEarnings != null ? retainedEarnings / totalAssets : 0;

  // C = EBIT / Total Assets
  const C = ebit != null ? ebit / totalAssets : 0;

  // D = Market Cap / Total Liabilities (fallback: totalEquity if marketCap is null)
  let D = 0;
  if (marketCap && marketCap > 0 && totalLiabilities && totalLiabilities > 0) {
    D = marketCap / totalLiabilities;
  } else if (totalEquity && totalEquity > 0 && totalLiabilities && totalLiabilities > 0) {
    D = totalEquity / totalLiabilities;
  }

  // E = Revenue / Total Assets
  const E = revenue != null ? revenue / totalAssets : 0;

  // Z = 1.2A + 1.4B + 3.3C + 0.6D + 1.0E
  const z = 1.2 * A + 1.4 * B + 3.3 * C + 0.6 * D + 1.0 * E;

  let zone: AltmanResult["zone"];
  if (z > 2.99) zone = "Safe";
  else if (z > 1.81) zone = "Grey";
  else zone = "Distress";

  const caveat =
    "Altman Z-Score coefficients were calibrated on US manufacturers (1968). " +
    "This metric is a noisier signal for banks, financial institutions, and " +
    "asset-light software/services companies — interpret with caution for those sectors.";

  return {
    z: parseFloat(z.toFixed(4)),
    zone,
    components: {
      A: parseFloat(A.toFixed(4)),
      B: parseFloat(B.toFixed(4)),
      C: parseFloat(C.toFixed(4)),
      D: parseFloat(D.toFixed(4)),
      E: parseFloat(E.toFixed(4)),
    },
    caveat,
  };
}
