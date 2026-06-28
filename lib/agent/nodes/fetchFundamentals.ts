// lib/agent/nodes/fetchFundamentals.ts
// Node 2: Fetch 5 years of annual financial data from FMP
// Normalizes into a clean per-year YearlyFundamentals shape.
// No-ops (returns empty array) if resolutionFailed is true.

import {
  getIncomeStatements,
  getBalanceSheets,
  getCashFlows,
  getQuote,
  getKeyMetrics,
} from "../../fmp";
import type { AgentState, YearlyFundamentals } from "../state";

export async function fetchFundamentals(
  state: AgentState
): Promise<Partial<AgentState>> {
  if (state.resolutionFailed || !state.profile) {
    return { fundamentals: [] };
  }

  const { ticker } = state.profile;

  try {
    // Fetch all 5 endpoints in parallel
    const [incomes, balances, cashflows, quotes, metrics] = await Promise.allSettled([
      getIncomeStatements(ticker),
      getBalanceSheets(ticker),
      getCashFlows(ticker),
      getQuote(ticker),
      getKeyMetrics(ticker),
    ]);

    const incomeData = incomes.status === "fulfilled" ? incomes.value : [];
    const balanceData = balances.status === "fulfilled" ? balances.value : [];
    const cashData = cashflows.status === "fulfilled" ? cashflows.value : [];
    const quoteData = quotes.status === "fulfilled" ? quotes.value : [];
    const metricsData = metrics.status === "fulfilled" ? metrics.value : [];

    // Track any fetch errors but don't crash
    const fetchErrors: string[] = [];
    if (incomes.status === "rejected") fetchErrors.push(`income-statement: ${incomes.reason}`);
    if (balances.status === "rejected") fetchErrors.push(`balance-sheet: ${balances.reason}`);
    if (cashflows.status === "rejected") fetchErrors.push(`cash-flow: ${cashflows.reason}`);

    // Update profile with quote data (live price, PE)
    let updatedProfile = state.profile;
    if (quoteData.length > 0) {
      const q = quoteData[0];
      updatedProfile = {
        ...updatedProfile,
        price: q.price ?? updatedProfile.price,
        peRatio: q.pe ?? updatedProfile.peRatio,
        marketCap: q.marketCap ?? updatedProfile.marketCap,
      };
    }

    // Update enterpriseValue from key metrics (most recent)
    if (metricsData.length > 0 && metricsData[0].enterpriseValue) {
      updatedProfile = {
        ...updatedProfile,
        enterpriseValue: metricsData[0].enterpriseValue,
      };
    }

    // Build a year-keyed map from all income statements
    const fundamentalsByYear = new Map<string, YearlyFundamentals>();

    for (const inc of incomeData) {
      const year = inc.calendarYear ?? inc.date?.slice(0, 4) ?? "unknown";

      // Find matching balance sheet
      const bal = balanceData.find(
        (b) => (b.calendarYear ?? b.date?.slice(0, 4)) === year
      );
      // Find matching cash flow
      const cf = cashData.find(
        (c) => (c.calendarYear ?? c.date?.slice(0, 4)) === year
      );

      const revenue = inc.revenue ?? null;
      const grossProfit = inc.grossProfit ?? null;
      const grossMargin =
        revenue && revenue > 0 && grossProfit != null
          ? grossProfit / revenue
          : null;

      const currentAssets = bal?.totalCurrentAssets ?? null;
      const currentLiabilities = bal?.totalCurrentLiabilities ?? null;
      const workingCapital =
        currentAssets != null && currentLiabilities != null
          ? currentAssets - currentLiabilities
          : null;

      fundamentalsByYear.set(year, {
        year: parseInt(year, 10) || 0,
        revenue,
        netIncome: inc.netIncome ?? null,
        ebit: inc.operatingIncome ?? null,
        operatingCashFlow: cf?.operatingCashFlow ?? null,
        totalAssets: bal?.totalAssets ?? null,
        totalLiabilities: bal?.totalLiabilities ?? null,
        currentAssets,
        currentLiabilities,
        longTermDebt: bal?.longTermDebt ?? null,
        totalEquity: bal?.totalStockholdersEquity ?? null,
        workingCapital,
        retainedEarnings: bal?.retainedEarnings ?? null,
        grossMargin,
        sharesOutstanding: inc.weightedAverageShsOut ?? null,
      });
    }

    // Sort by year descending (most recent first)
    let fundamentals = Array.from(fundamentalsByYear.values()).sort(
      (a, b) => b.year - a.year
    );

    // FALLBACK: If FMP returned no fundamental data (e.g. for international tickers on free tier)
    if (fundamentals.length === 0) {
      console.log(`[fetchFundamentals] FMP returned empty for ${ticker}, falling back to Yahoo Finance`);
      const { getYahooFundamentals } = await import("../../yahooFinance");
      try {
        fundamentals = await getYahooFundamentals(ticker);
        // If Yahoo finance succeeds, clear the fetchErrors since we recovered
        fetchErrors.length = 0;
      } catch (yErr) {
        const msg = yErr instanceof Error ? yErr.message : String(yErr);
        fetchErrors.push(`yahoo-finance fallback: ${msg}`);
      }
    }

    return {
      fundamentals,
      profile: updatedProfile,
      ...(fetchErrors.length > 0 ? { errors: fetchErrors } : {}),
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[fetchFundamentals]", msg);
    return {
      fundamentals: [],
      errors: [`fetchFundamentals: ${msg}`],
    };
  }
}
