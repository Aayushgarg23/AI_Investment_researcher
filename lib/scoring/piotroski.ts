// lib/scoring/piotroski.ts
// Piotroski F-Score — 9 binary checks on financial health
// Each check returns +1 (pass) or 0 (fail/unavailable)
// Reference: Piotroski (2000), "Value Investing: The Use of Historical Financial Statement
// Information to Separate Winners from Losers"

import type { YearlyFundamentals } from "../agent/state";
import type { PiotroskiResult } from "../agent/state";

function safe(n: number | null | undefined): number | null {
  return n == null || !isFinite(n) ? null : n;
}

export function computePiotroski(
  current: YearlyFundamentals,
  prior: YearlyFundamentals | null
): PiotroskiResult {
  const checks: { name: string; passed: boolean; detail: string }[] = [];

  // Helper: adds a check, returns 1 if passed
  function check(
    name: string,
    passed: boolean | null, // null = data unavailable
    detail: string
  ): number {
    if (passed === null) {
      checks.push({ name, passed: false, detail: `${detail} — data unavailable, check counted as 0` });
      return 0;
    }
    checks.push({ name, passed, detail });
    return passed ? 1 : 0;
  }

  // ── Profitability signals ──

  // F1: ROA > 0
  const roa = safe(current.netIncome) !== null && safe(current.totalAssets)
    ? current.netIncome! / current.totalAssets!
    : null;
  const score1 = check(
    "ROA > 0",
    roa === null ? null : roa > 0,
    roa === null
      ? "ROA could not be computed"
      : `ROA = ${(roa * 100).toFixed(2)}% (netIncome ${current.netIncome?.toFixed(0)} / totalAssets ${current.totalAssets?.toFixed(0)})`
  );

  // F2: Operating cash flow > 0
  const ocf = safe(current.operatingCashFlow);
  const score2 = check(
    "Operating Cash Flow > 0",
    ocf === null ? null : ocf > 0,
    ocf === null ? "OCF data unavailable" : `OCF = ${ocf.toFixed(0)}`
  );

  // F3: ROA improved YoY
  const priorRoa =
    prior && safe(prior.netIncome) !== null && safe(prior.totalAssets)
      ? prior.netIncome! / prior.totalAssets!
      : null;
  const score3 = check(
    "ROA improved YoY",
    roa === null || priorRoa === null ? null : roa > priorRoa,
    roa === null || priorRoa === null
      ? "Prior-year data unavailable — check skipped"
      : `Current ROA ${(roa * 100).toFixed(2)}% vs Prior ${(priorRoa * 100).toFixed(2)}%`
  );

  // F4: Accruals — OCF > Net Income (earnings quality)
  const ni = safe(current.netIncome);
  const score4 = check(
    "Cash Earnings Quality (OCF > Net Income)",
    ocf === null || ni === null ? null : ocf > ni,
    ocf === null || ni === null
      ? "Insufficient data"
      : `OCF ${ocf.toFixed(0)} vs NetIncome ${ni.toFixed(0)}`
  );

  // ── Leverage / Liquidity signals ──

  // F5: Long-term debt decreased YoY
  const ltd = safe(current.longTermDebt);
  const priorLtd = prior ? safe(prior.longTermDebt) : null;
  const score5 = check(
    "Long-term Debt Decreased YoY",
    ltd === null || priorLtd === null ? null : ltd < priorLtd,
    ltd === null || priorLtd === null
      ? "Prior-year LTD data unavailable"
      : `Current LTD ${ltd.toFixed(0)} vs Prior ${priorLtd.toFixed(0)}`
  );

  // F6: Current ratio improved YoY
  const cr =
    safe(current.currentAssets) !== null && safe(current.currentLiabilities) && current.currentLiabilities! > 0
      ? current.currentAssets! / current.currentLiabilities!
      : null;
  const priorCr =
    prior && safe(prior.currentAssets) !== null && safe(prior.currentLiabilities) && prior.currentLiabilities! > 0
      ? prior.currentAssets! / prior.currentLiabilities!
      : null;
  const score6 = check(
    "Current Ratio Improved YoY",
    cr === null || priorCr === null ? null : cr > priorCr,
    cr === null || priorCr === null
      ? "Prior-year current ratio data unavailable"
      : `Current ratio ${cr.toFixed(2)} vs Prior ${priorCr.toFixed(2)}`
  );

  // F7: No significant share dilution (shares did not grow > 1% YoY)
  const shares = safe(current.sharesOutstanding);
  const priorShares = prior ? safe(prior.sharesOutstanding) : null;
  let score7: number;
  if (shares === null || priorShares === null || priorShares === 0) {
    score7 = check("No Dilutive Share Issuance", null, "Prior-year shares data unavailable");
  } else {
    const growth = (shares - priorShares) / priorShares;
    score7 = check(
      "No Dilutive Share Issuance",
      growth <= 0.01,
      `Shares YoY change: ${(growth * 100).toFixed(2)}% (≤1% = pass)`
    );
  }

  // ── Operating efficiency signals ──

  // F8: Gross margin improved YoY
  const gm = safe(current.grossMargin);
  const priorGm = prior ? safe(prior.grossMargin) : null;
  const score8 = check(
    "Gross Margin Improved YoY",
    gm === null || priorGm === null ? null : gm > priorGm,
    gm === null || priorGm === null
      ? "Prior-year gross margin unavailable"
      : `Current GM ${(gm * 100).toFixed(2)}% vs Prior ${(priorGm * 100).toFixed(2)}%`
  );

  // F9: Asset turnover improved YoY
  const at_ =
    safe(current.revenue) !== null && safe(current.totalAssets) && current.totalAssets! > 0
      ? current.revenue! / current.totalAssets!
      : null;
  const priorAt =
    prior && safe(prior.revenue) !== null && safe(prior.totalAssets) && prior.totalAssets! > 0
      ? prior.revenue! / prior.totalAssets!
      : null;
  const score9 = check(
    "Asset Turnover Improved YoY",
    at_ === null || priorAt === null ? null : at_ > priorAt,
    at_ === null || priorAt === null
      ? "Prior-year asset turnover unavailable"
      : `Current AT ${at_.toFixed(3)} vs Prior ${priorAt.toFixed(3)}`
  );

  const total = score1 + score2 + score3 + score4 + score5 + score6 + score7 + score8 + score9;

  let band: PiotroskiResult["band"];
  if (total >= 8) band = "Strong";
  else if (total >= 6) band = "Healthy";
  else if (total >= 4) band = "Mixed";
  else band = "Weak";

  return { score: total, band, checks };
}
