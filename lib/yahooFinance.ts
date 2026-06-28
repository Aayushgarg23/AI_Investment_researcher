// lib/yahooFinance.ts
// Yahoo Finance fallback for international stocks not supported by FMP free tier.
// 
// yahoo-finance2 v3 is a CLASS-based API — you must call `new YahooFinance()`.
// In CommonJS (Node.js): require('yahoo-finance2').default is the class.
// In ESM/Webpack: `import yf from 'yahoo-finance2'` gives the class directly.
// We use createRequire to be 100% safe in Next.js server context.

import { createRequire } from 'module';
import type { YearlyFundamentals } from './agent/state';

function getYahooClient() {
  // Use require() to get the CJS export reliably in Next.js server runtime
  const req = createRequire(import.meta.url);
  const yfModule = req('yahoo-finance2');
  // In v3, yfModule.default is the YahooFinance CLASS
  const YahooFinance = yfModule.default;
  return new YahooFinance({ suppressNotices: ['yahooSurvey'] });
}

export async function getYahooFundamentals(ticker: string): Promise<YearlyFundamentals[]> {
  const yf = getYahooClient();

  let incomeStatements: any[] = [];
  let balanceSheets: any[] = [];
  let cashFlows: any[] = [];

  // Primary: quoteSummary (annual historical statements)
  try {
    const result = await yf.quoteSummary(ticker, {
      modules: ['incomeStatementHistory', 'balanceSheetHistory', 'cashflowStatementHistory']
    });
    incomeStatements = result.incomeStatementHistory?.incomeStatementHistory ?? [];
    balanceSheets   = result.balanceSheetHistory?.balanceSheetStatements ?? [];
    cashFlows       = result.cashflowStatementHistory?.cashflowStatements ?? [];
  } catch {
    // Yahoo deprecated these modules — fall through to timeSeries
  }

  // If quoteSummary returned nothing, use fundamentalsTimeSeries
  if (incomeStatements.length === 0) {
    try {
      const period1 = new Date();
      period1.setFullYear(period1.getFullYear() - 5);
      const ts: any[] = await yf.fundamentalsTimeSeries(ticker, {
        period1: period1.toISOString().split('T')[0],
        module: 'all',
      }) ?? [];

      // Map timeSeries rows into the same shape quoteSummary uses
      for (const row of ts) {
        const d = row.date;
        incomeStatements.push({
          endDate: d,
          totalRevenue: row.totalRevenue ?? null,
          grossProfit: row.grossProfit ?? null,
          netIncome: row.netIncome ?? row.netIncomeCommonStockholders ?? null,
          ebit: row.ebit ?? null,
          operatingIncome: row.operatingIncome ?? null,
        });
        balanceSheets.push({
          endDate: d,
          totalCurrentAssets: row.currentAssets ?? null,
          totalCurrentLiabilities: row.currentLiabilities ?? null,
          totalAssets: row.totalAssets ?? null,
          totalLiab: row.totalLiabilitiesNetMinorityInterest ?? null,
          longTermDebt: row.longTermDebt ?? null,
          totalStockholderEquity: row.stockholdersEquity ?? row.commonStockEquity ?? null,
          retainedEarnings: row.retainedEarnings ?? null,
        });
        cashFlows.push({
          endDate: d,
          totalCashFromOperatingActivities: row.operatingCashFlow ?? null,
        });
      }
    } catch (tsErr: any) {
      throw new Error(`Yahoo Finance: both quoteSummary and fundamentalsTimeSeries failed for ${ticker}: ${tsErr?.message}`);
    }
  }

  const fundamentalsByYear = new Map<string, YearlyFundamentals>();

  for (const inc of incomeStatements) {
    if (!inc.endDate) continue;
    const year = new Date(inc.endDate).getFullYear().toString();

    const bal = balanceSheets.find(b => b.endDate && new Date(b.endDate).getFullYear().toString() === year);
    const cf  = cashFlows.find(c => c.endDate && new Date(c.endDate).getFullYear().toString() === year);

    const revenue     = inc.totalRevenue ?? null;
    const grossProfit = inc.grossProfit ?? null;
    const grossMargin = revenue && revenue > 0 && grossProfit != null ? grossProfit / revenue : null;
    const netIncome   = inc.netIncome ?? null;
    const ebit        = inc.ebit ?? inc.operatingIncome ?? null;

    const currentAssets      = bal?.totalCurrentAssets ?? null;
    const currentLiabilities = bal?.totalCurrentLiabilities ?? null;
    const workingCapital     = currentAssets != null && currentLiabilities != null ? currentAssets - currentLiabilities : null;

    const totalEquity      = bal?.totalStockholderEquity ?? null;
    const totalAssets      = bal?.totalAssets ?? null;
    const totalLiabilities = bal?.totalLiab ?? null;
    const longTermDebt     = bal?.longTermDebt ?? null;
    const retainedEarnings = bal?.retainedEarnings ?? null;
    const operatingCashFlow = cf?.totalCashFromOperatingActivities ?? null;

    // Only add years that have at least some data
    if (revenue !== null || netIncome !== null || totalAssets !== null) {
      fundamentalsByYear.set(year, {
        year: parseInt(year, 10),
        revenue, netIncome, ebit, operatingCashFlow,
        totalAssets, totalLiabilities,
        currentAssets, currentLiabilities,
        longTermDebt, totalEquity, workingCapital,
        retainedEarnings, grossMargin,
        sharesOutstanding: null,
      });
    }
  }

  const result = Array.from(fundamentalsByYear.values()).sort((a, b) => b.year - a.year);
  if (result.length === 0) {
    throw new Error(`Yahoo Finance returned no usable financial data for ${ticker}`);
  }
  return result;
}
