// lib/agent/nodes/riskAssessment.ts
// Node 7: Deterministic risk flags from fundamentals + qualitative/news signals
// Produces { level: Low/Medium/High, flags: string[] }

import type { AgentState, RiskResult } from "../state";

export async function riskAssessment(
  state: AgentState
): Promise<Partial<AgentState>> {
  if (state.resolutionFailed) {
    return {
      risk: {
        level: "High",
        flags: ["Company could not be resolved to a public listing — all data unavailable"],
      },
    };
  }

  const flags: string[] = [];
  const current = state.fundamentals[0] ?? null;
  const prior = state.fundamentals[1] ?? null;

  // ── Fundamental risk flags ──

  if (current) {
    // High leverage: debt/equity > 2
    if (current.longTermDebt != null && current.totalEquity != null && current.totalEquity > 0) {
      const debtEquity = current.longTermDebt / current.totalEquity;
      if (debtEquity > 2) {
        flags.push(`High leverage: Debt/Equity = ${debtEquity.toFixed(1)}x (> 2.0)`);
      }
    } else if (current.totalLiabilities != null && current.totalAssets != null && current.totalAssets > 0) {
      const liabRatio = current.totalLiabilities / current.totalAssets;
      if (liabRatio > 0.8) {
        flags.push(`High leverage: Liabilities/Assets = ${(liabRatio * 100).toFixed(0)}% (> 80%)`);
      }
    }

    // Negative free cash flow (OCF as proxy)
    if (current.operatingCashFlow != null && current.operatingCashFlow < 0) {
      flags.push(`Negative operating cash flow: ${current.operatingCashFlow.toFixed(0)}`);
    }

    // Thin liquidity: current ratio < 1
    if (current.currentAssets != null && current.currentLiabilities != null && current.currentLiabilities > 0) {
      const cr = current.currentAssets / current.currentLiabilities;
      if (cr < 1.0) {
        flags.push(`Liquidity risk: Current ratio = ${cr.toFixed(2)} (< 1.0 — current liabilities exceed current assets)`);
      }
    }

    // Declining gross margins (YoY)
    if (prior && current.grossMargin != null && prior.grossMargin != null) {
      const decline = prior.grossMargin - current.grossMargin;
      if (decline > 0.03) {  // > 3 percentage point decline
        flags.push(
          `Declining gross margin: ${(current.grossMargin * 100).toFixed(1)}% vs ${(prior.grossMargin * 100).toFixed(1)}% prior year (−${(decline * 100).toFixed(1)}pp)`
        );
      }
    }

    // Negative net income
    if (current.netIncome != null && current.netIncome < 0) {
      flags.push(`Company is loss-making: Net income = ${current.netIncome.toFixed(0)}`);
    }
  } else {
    flags.push("No financial data available — fundamental risk assessment skipped");
  }

  // ── Qualitative red flags ──
  if (state.qualitative) {
    const { moatStrength, moatType } = state.qualitative;
    if (moatStrength === "None evident") {
      flags.push(`No identifiable competitive moat (moat type: "${moatType}") — vulnerable to competition`);
    } else if (moatStrength === "Weak") {
      flags.push(`Weak competitive moat — limited pricing power and switching costs`);
    }
  }

  // ── News/sentiment red flags ──
  if (state.news) {
    if (state.news.sentiment === "Negative") {
      flags.push(`Negative news sentiment: ${state.news.summary}`);
    }
    // Scan key events for red-flag keywords
    const redFlagKeywords = ["lawsuit", "fraud", "investigation", "recall", "layoff", "loss", "downgrade", "miss", "warning", "delisted", "bankruptcy"];
    for (const event of state.news.keyEvents) {
      const lower = event.toLowerCase();
      if (redFlagKeywords.some((kw) => lower.includes(kw))) {
        flags.push(`News alert: ${event}`);
      }
    }
  }

  // ── Valuation risk flag ──
  if (state.valuation?.verdict === "Overvalued") {
    flags.push("Valuation appears stretched — overpaying risk is elevated");
  }

  // ── Risk level: Low/Medium/High based on flag count + severity ──
  let level: RiskResult["level"];
  // High-severity flags (immediate financial distress signals)
  const highSeverityPhrases = ["Negative operating cash flow", "loss-making", "Liquidity risk", "No financial data"];
  const hasHighSeverity = flags.some((f) =>
    highSeverityPhrases.some((p) => f.includes(p))
  );

  if (hasHighSeverity || flags.length >= 4) {
    level = "High";
  } else if (flags.length >= 2) {
    level = "Medium";
  } else {
    level = "Low";
  }

  return {
    risk: { level, flags },
  };
}
