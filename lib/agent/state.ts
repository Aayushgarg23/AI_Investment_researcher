// lib/agent/state.ts
// LangGraph state definition using Annotation.Root
// Each field has a reducer — sources and errors CONCATENATE (so parallel nodes both contribute);
// all other fields use last-write-wins (most recent node update wins).

import { Annotation } from "@langchain/langgraph";

// ---------- Sub-shapes (typed data carried in the state) ----------

export interface CompanyProfile {
  ticker: string;
  exchange: string;
  currency: string;
  name: string;
  sector: string;
  industry: string;
  description: string;
  marketCap: number | null;
  ceo: string;
  employees: number | null;
  price: number | null;
  peRatio: number | null;
  enterpriseValue: number | null;
  pbRatio: number | null;
}

export interface YearlyFundamentals {
  year: number;
  revenue: number | null;
  netIncome: number | null;
  ebit: number | null;              // operatingIncome
  operatingCashFlow: number | null;
  totalAssets: number | null;
  totalLiabilities: number | null;
  currentAssets: number | null;
  currentLiabilities: number | null;
  longTermDebt: number | null;
  totalEquity: number | null;
  workingCapital: number | null;    // currentAssets - currentLiabilities
  retainedEarnings: number | null;
  grossMargin: number | null;       // (revenue - cogs) / revenue
  sharesOutstanding: number | null;
}

export interface NewsSentiment {
  sentiment: "Positive" | "Neutral" | "Negative";
  summary: string;
  keyEvents: string[];
}

export interface QualitativeAnalysis {
  businessSummary: string;
  moatType: string;
  moatStrength: "Strong" | "Moderate" | "Weak" | "None evident";
  managementAssessment: string;
  competitivePosition: string;
}

export interface PiotroskiResult {
  score: number;           // 0-9
  band: "Strong" | "Healthy" | "Mixed" | "Weak";
  checks: { name: string; passed: boolean; detail: string }[];
}

export interface AltmanResult {
  z: number;
  zone: "Safe" | "Grey" | "Distress";
  components: { A: number; B: number; C: number; D: number; E: number };
  caveat: string;
}

export interface GreenblattResult {
  earningsYield: number | null;
  returnOnCapital: number | null;
  quadrant: "High quality, cheap" | "High quality, expensive" | "Low quality, cheap" | "Low quality, expensive" | "Unclear";
}

export interface QuantResult {
  piotroski: PiotroskiResult | null;
  altman: AltmanResult | null;
  greenblatt: GreenblattResult | null;
  compositeScore: number | null;
  compositeLabel: "Strong" | "Adequate" | "Weak" | null;
  history: { year: number; piotroski: number | null; altman: number | null }[];
  errors: string[];
}

export interface ValuationResult {
  verdict: "Undervalued" | "Fairly Valued" | "Overvalued" | "Unclear";
  pegRatio: number | null;
  grahamNumber: number | null;
  currentPrice: number | null;
  notes: string[];
}

export interface RiskResult {
  level: "Low" | "Medium" | "High";
  flags: string[];
}

export interface BullCase {
  thesis: string;
  supportingPoints: string[];
  preliminaryLean: "INVEST" | "PASS";
  confidence: "High" | "Medium" | "Low";
}

export interface BearCase {
  counterThesis: string;
  risks: string[];
  wouldChangeLeanTo: "INVEST" | "PASS" | "No change";
}

export interface FinalDecision {
  decision: "INVEST" | "PASS";
  conviction: "High" | "Medium" | "Low";
  oneLiner: string;
  reasoning: string;
  keyReasons: string[];
  keyRisks: string[];
  whatWouldChangeOurMind: string[];
}

// ---------- The LangGraph Annotation.Root ----------
// sources[] and errors[] use a CONCATENATING reducer so parallel nodes both push to them.
// All other fields use last-write-wins so each node just returns the fields it updated.

export const AgentAnnotation = Annotation.Root({
  companyName: Annotation<string>({
    reducer: (_, y) => y,
    default: () => "",
  }),
  resolutionFailed: Annotation<boolean>({
    reducer: (_, y) => y,
    default: () => false,
  }),
  resolutionNote: Annotation<string>({
    reducer: (_, y) => y,
    default: () => "",
  }),
  profile: Annotation<CompanyProfile | null>({
    reducer: (_, y) => y,
    default: () => null,
  }),
  fundamentals: Annotation<YearlyFundamentals[]>({
    reducer: (_, y) => y,
    default: () => [],
  }),
  news: Annotation<NewsSentiment | null>({
    reducer: (_, y) => y,
    default: () => null,
  }),
  qualitative: Annotation<QualitativeAnalysis | null>({
    reducer: (_, y) => y,
    default: () => null,
  }),
  quant: Annotation<QuantResult | null>({
    reducer: (_, y) => y,
    default: () => null,
  }),
  valuation: Annotation<ValuationResult | null>({
    reducer: (_, y) => y,
    default: () => null,
  }),
  risk: Annotation<RiskResult | null>({
    reducer: (_, y) => y,
    default: () => null,
  }),
  bullCase: Annotation<BullCase | null>({
    reducer: (_, y) => y,
    default: () => null,
  }),
  bearCase: Annotation<BearCase | null>({
    reducer: (_, y) => y,
    default: () => null,
  }),
  finalDecision: Annotation<FinalDecision | null>({
    reducer: (_, y) => y,
    default: () => null,
  }),
  // Concatenating reducers — parallel nodes both contribute
  sources: Annotation<string[]>({
    reducer: (x, y) => [...x, ...y],
    default: () => [],
  }),
  errors: Annotation<string[]>({
    reducer: (x, y) => [...x, ...y],
    default: () => [],
  }),
});

export type AgentState = typeof AgentAnnotation.State;
