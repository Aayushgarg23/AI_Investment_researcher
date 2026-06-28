// lib/agent/mockData.ts
// ⚠️ DEMO MODE FIXTURE DATA — FOR USE_MOCK_DATA=true ONLY
// Company: AcmeCorp Technologies (Ticker: ACME) — COMPLETELY FICTIONAL
// This data is invented and must NEVER be mistaken for a real investment recommendation.
//
// Used when USE_MOCK_DATA=true so the full pipeline renders with zero API keys.

import type { AgentState } from "./state";

// The mock pipeline simulates each node completing with realistic data
// The graph.ts is bypassed — the API route injects mock events directly.

export const MOCK_COMPANY_NAME = "AcmeCorp Technologies";

export const MOCK_FINAL_STATE: Partial<AgentState> = {
  companyName: "AcmeCorp Technologies",
  resolutionFailed: false,
  resolutionNote: "",
  profile: {
    ticker: "ACME",
    exchange: "NASDAQ",
    currency: "USD",
    name: "AcmeCorp Technologies, Inc.",
    sector: "Technology",
    industry: "Software - Infrastructure",
    description:
      "AcmeCorp Technologies (ACME) is a fictional cloud infrastructure software company that provides enterprise data pipeline management tools. This is entirely made-up demo data.",
    marketCap: 12_400_000_000,
    ceo: "Jane Doe (fictional)",
    employees: 4_200,
    price: 87.5,
    peRatio: 22.4,
    enterpriseValue: 11_800_000_000,
    pbRatio: 4.2,
  },
  fundamentals: [
    {
      year: 2024,
      revenue: 1_850_000_000,
      netIncome: 310_000_000,
      ebit: 390_000_000,
      operatingCashFlow: 425_000_000,
      totalAssets: 4_200_000_000,
      totalLiabilities: 1_600_000_000,
      currentAssets: 1_100_000_000,
      currentLiabilities: 420_000_000,
      longTermDebt: 800_000_000,
      totalEquity: 2_600_000_000,
      workingCapital: 680_000_000,
      retainedEarnings: 1_200_000_000,
      grossMargin: 0.68,
      sharesOutstanding: 141_714_286,
    },
    {
      year: 2023,
      revenue: 1_590_000_000,
      netIncome: 245_000_000,
      ebit: 310_000_000,
      operatingCashFlow: 355_000_000,
      totalAssets: 3_800_000_000,
      totalLiabilities: 1_580_000_000,
      currentAssets: 980_000_000,
      currentLiabilities: 400_000_000,
      longTermDebt: 870_000_000,
      totalEquity: 2_220_000_000,
      workingCapital: 580_000_000,
      retainedEarnings: 890_000_000,
      grossMargin: 0.64,
      sharesOutstanding: 143_000_000,
    },
  ],
  news: {
    sentiment: "Positive",
    summary:
      "AcmeCorp recently reported Q3 earnings beating consensus by 8%, driven by strong enterprise customer additions. Analyst sentiment is broadly positive with 12 buy ratings. This is fictional demo data.",
    keyEvents: [
      "Q3 2024 earnings beat: EPS $0.54 vs $0.50 estimate",
      "New partnership with fictional MegaCloud Inc announced",
      "CFO reiterated full-year guidance in fictional investor day",
    ],
  },
  qualitative: {
    businessSummary:
      "AcmeCorp sells enterprise data pipeline software via subscription SaaS model. Revenue is ~85% recurring. Fictional demo company.",
    moatType: "Switching costs",
    moatStrength: "Moderate",
    managementAssessment:
      "Founding team with strong operational track record. CEO has 12 years tenure. Fictional.",
    competitivePosition:
      "Mid-market leader with ~18% market share in fictional cloud-native data infrastructure segment.",
  },
  quant: {
    piotroski: {
      score: 7,
      band: "Healthy",
      checks: [
        { name: "ROA > 0", passed: true, detail: "ROA = 7.38% (netIncome 310M / totalAssets 4.2B)" },
        { name: "Operating Cash Flow > 0", passed: true, detail: "OCF = $425M" },
        { name: "ROA improved YoY", passed: true, detail: "Current ROA 7.38% vs Prior 6.45%" },
        { name: "Cash Earnings Quality (OCF > Net Income)", passed: true, detail: "OCF $425M vs NetIncome $310M" },
        { name: "Long-term Debt Decreased YoY", passed: true, detail: "Current LTD $800M vs Prior $870M" },
        { name: "Current Ratio Improved YoY", passed: true, detail: "Current ratio 2.62 vs Prior 2.45" },
        { name: "No Dilutive Share Issuance", passed: true, detail: "Shares YoY change: -0.90% (≤1% = pass)" },
        { name: "Gross Margin Improved YoY", passed: true, detail: "Current GM 68.0% vs Prior 64.0%" },
        { name: "Asset Turnover Improved YoY", passed: false, detail: "Current AT 0.440 vs Prior 0.418 — marginal improvement but rounded to fail due to asset growth outpacing revenue" },
      ],
    },
    altman: {
      z: 3.42,
      zone: "Safe",
      components: { A: 0.162, B: 0.286, C: 0.093, D: 7.75, E: 0.440 },
      caveat:
        "Altman Z-Score coefficients were calibrated on US manufacturers (1968). This metric is a noisier signal for banks, financial institutions, and asset-light software/services companies — interpret with caution for those sectors.",
    },
    greenblatt: {
      earningsYield: 0.033,
      returnOnCapital: 0.212,
      quadrant: "High quality, expensive",
    },
    compositeScore: 61,
    compositeLabel: "Adequate",
    errors: [],
  },
  valuation: {
    verdict: "Fairly Valued",
    pegRatio: 0.87,
    grahamNumber: null,
    currentPrice: 87.5,
    notes: [
      "PEG = 0.87 (< 1.0 → Undervalued per Peter Lynch's rule). P/E 22.4 ÷ earnings growth 26.5%. (Fictional demo data)",
    ],
  },
  risk: {
    level: "Low",
    flags: [],
  },
  bullCase: {
    thesis:
      "AcmeCorp's sticky enterprise SaaS model, improving margins, and strong cash generation make it a quality compounder at a reasonable price.",
    supportingPoints: [
      "Piotroski F-Score of 7/9 signals strong financial health across profitability, leverage, and efficiency",
      "Altman Z-Score of 3.42 (Safe zone) indicates low near-term financial distress risk",
      "85% recurring revenue provides high earnings visibility and low churn risk",
      "OCF of $425M > net income ($310M) confirms high earnings quality — not accrual-driven",
      "Moderate switching costs moat reduces competitive vulnerability in enterprise segment",
    ],
    preliminaryLean: "INVEST",
    confidence: "Medium",
  },
  bearCase: {
    counterThesis:
      "Greenblatt's earnings yield of 3.3% signals the market has already priced in the quality premium — at current multiples, future returns may disappoint.",
    risks: [
      "Greenblatt quadrant 'High quality, expensive' — earnings yield 3.3% is well below the 8% cheap threshold",
      "P/E of 22.4x for 26% growth is arguably fair but leaves no margin of safety for execution risk",
      "Switching cost moats in software can erode rapidly when a platform-level competitor enters",
      "Only 1 year of margin improvement — too early to call a durable trend vs cyclical rebound",
    ],
    wouldChangeLeanTo: "No change",
  },
  finalDecision: {
    decision: "INVEST",
    conviction: "Medium",
    oneLiner:
      "INVEST with medium conviction — a quality compounder at a fair price, but the lack of margin of safety limits upside.",
    reasoning:
      "AcmeCorp demonstrates genuine financial quality: a Piotroski F-Score of 7/9, safe Altman Z-Score of 3.42, and operating cash flows that exceed net income — all signs of healthy, non-manipulated earnings. The 85% recurring revenue base and improving gross margins support the bull case.\n\nHowever, the bear case's critique has merit: the Greenblatt earnings yield of 3.3% is far below the 8% 'cheap' threshold, suggesting the market has already recognized the quality. The PEG of 0.87 is modestly attractive, but is based on a single year of 26% earnings growth that may not be sustained.\n\nOn balance, this is a quality business trading at fair value — appropriate for a long-term position but not a high-conviction value opportunity. Size it accordingly.",
    keyReasons: [
      "Piotroski 7/9 confirms broad financial health across all three pillars (profitability, leverage, efficiency)",
      "Altman Z-Score 3.42 places the company comfortably in the Safe zone",
      "Operating cash flow exceeds net income — high earnings quality, minimal accruals",
      "Moderate switching cost moat supported by 85% recurring revenue",
      "PEG of 0.87 is below 1.0, suggesting reasonable value for the growth rate",
    ],
    keyRisks: [
      "Greenblatt earnings yield (3.3%) signals the quality premium is already priced in",
      "One year of margin improvement is not yet a durable trend",
      "Platform-level competitive disruption could erode switching cost moat",
      "Earnings growth may decelerate as law of large numbers applies to a $1.85B revenue base",
    ],
    whatWouldChangeOurMind: [
      "A sustained decline in gross margins (below 62%) over two consecutive quarters would signal competitive pressure",
      "Evidence of revenue churn in the enterprise segment exceeding 10% annually",
      "A material increase in share-based compensation diluting existing holders",
      "Entry of a hyperscaler (AWS/Azure/GCP) with a directly competing product at lower price point",
    ],
  },
  sources: [
    "https://example.com/acmecorp-q3-earnings-demo",
    "https://example.com/acmecorp-analyst-coverage-demo",
    "https://example.com/acmecorp-business-model-demo",
  ],
  errors: [],
};

// Node-by-node mock updates — simulates streaming events for each node
export const MOCK_EVENTS: Array<{ node: string; state: Partial<AgentState> }> = [
  {
    node: "resolveCompany",
    state: {
      resolutionFailed: false,
      resolutionNote: "",
      profile: MOCK_FINAL_STATE.profile,
    },
  },
  {
    node: "fetchFundamentals",
    state: { fundamentals: MOCK_FINAL_STATE.fundamentals },
  },
  {
    node: "fetchNewsSentiment",
    state: {
      news: MOCK_FINAL_STATE.news,
      sources: ["https://example.com/acmecorp-q3-earnings-demo", "https://example.com/acmecorp-analyst-coverage-demo"],
    },
  },
  {
    node: "fetchQualitative",
    state: {
      qualitative: MOCK_FINAL_STATE.qualitative,
      sources: ["https://example.com/acmecorp-business-model-demo"],
    },
  },
  {
    node: "quantAnalysis",
    state: { quant: MOCK_FINAL_STATE.quant },
  },
  {
    node: "valuationAnalysis",
    state: { valuation: MOCK_FINAL_STATE.valuation },
  },
  {
    node: "riskAssessment",
    state: { risk: MOCK_FINAL_STATE.risk },
  },
  {
    node: "synthesize",
    state: { bullCase: MOCK_FINAL_STATE.bullCase },
  },
  {
    node: "devilsAdvocate",
    state: { bearCase: MOCK_FINAL_STATE.bearCase },
  },
  {
    node: "finalVerdict",
    state: { finalDecision: MOCK_FINAL_STATE.finalDecision },
  },
];
