// lib/fmp.ts
// Financial Modeling Prep API client
// All functions return typed data or throw with a descriptive message.
// Callers are responsible for try/catch.

const BASE = "https://financialmodelingprep.com/stable";
const KEY = process.env.FMP_API_KEY ?? "";

async function fmpGet<T>(path: string): Promise<T> {
  const sep = path.includes("?") ? "&" : "?";
  const url = `${BASE}${path}${sep}apikey=${KEY}`;
  const res = await fetch(url, { next: { revalidate: 0 } });
  if (!res.ok) {
    throw new Error(`FMP ${path} → HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

// ---- Search ----
export interface FMPSearchResult {
  symbol: string;
  name: string;
  currency: string;
  stockExchange: string;
  exchangeShortName: string;
}

export async function searchCompany(query: string): Promise<FMPSearchResult[]> {
  return fmpGet<FMPSearchResult[]>(`/search-name?query=${encodeURIComponent(query)}&limit=5`);
}

// ---- Profile ----
export interface FMPProfile {
  symbol: string;
  companyName: string;
  currency: string;
  exchangeShortName: string;
  exchange: string;
  industry: string;
  sector: string;
  description: string;
  mktCap: number;
  ceo: string;
  fullTimeEmployees: string;
  price: number;
  pe: number;
  enterpriseValue: number | null;
  priceToBookRatio: number | null;
}

export async function getProfile(ticker: string): Promise<FMPProfile[]> {
  return fmpGet<FMPProfile[]>(`/profile?symbol=${encodeURIComponent(ticker)}`);
}

// ---- Income Statement ----
export interface FMPIncomeStatement {
  date: string;
  calendarYear: string;
  revenue: number;
  grossProfit: number;
  operatingIncome: number;
  netIncome: number;
  eps: number;
  weightedAverageShsOut: number;
}

export async function getIncomeStatements(ticker: string): Promise<FMPIncomeStatement[]> {
  return fmpGet<FMPIncomeStatement[]>(`/income-statement?symbol=${encodeURIComponent(ticker)}&period=annual&limit=5`);
}

// ---- Balance Sheet ----
export interface FMPBalanceSheet {
  date: string;
  calendarYear: string;
  totalAssets: number;
  totalLiabilities: number;
  totalCurrentAssets: number;
  totalCurrentLiabilities: number;
  longTermDebt: number;
  totalStockholdersEquity: number;
  retainedEarnings: number;
  commonStock: number;
}

export async function getBalanceSheets(ticker: string): Promise<FMPBalanceSheet[]> {
  return fmpGet<FMPBalanceSheet[]>(`/balance-sheet-statement?symbol=${encodeURIComponent(ticker)}&period=annual&limit=5`);
}

// ---- Cash Flow ----
export interface FMPCashFlow {
  date: string;
  calendarYear: string;
  operatingCashFlow: number;
  freeCashFlow: number;
}

export async function getCashFlows(ticker: string): Promise<FMPCashFlow[]> {
  return fmpGet<FMPCashFlow[]>(`/cash-flow-statement?symbol=${encodeURIComponent(ticker)}&period=annual&limit=5`);
}

// ---- Quote ----
export interface FMPQuote {
  symbol: string;
  price: number;
  pe: number | null;
  marketCap: number | null;
  eps: number | null;
}

export async function getQuote(ticker: string): Promise<FMPQuote[]> {
  return fmpGet<FMPQuote[]>(`/quote?symbol=${encodeURIComponent(ticker)}`);
}

// ---- Key Metrics ----
export interface FMPKeyMetrics {
  date: string;
  calendarYear: string;
  enterpriseValue: number | null;
  pbRatio: number | null;
  peRatio: number | null;
}

export async function getKeyMetrics(ticker: string): Promise<FMPKeyMetrics[]> {
  return fmpGet<FMPKeyMetrics[]>(`/key-metrics?symbol=${encodeURIComponent(ticker)}&period=annual&limit=5`);
}
