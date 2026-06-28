# DECISIONS.md — InvestIQ Engineering Decisions Log

Every ambiguity encountered during the build is logged here so that assumptions are traceable.
This file is referenced in README.md.

---

## D-01: LangChain Gemini Package

**Decision**: Use `@langchain/google-genai` with `ChatGoogleGenerativeAI` class.

**Reason**: `@langchain/google` (ChatGoogle) had npm install/type-resolution friction in the current
environment. `@langchain/google-genai` installs cleanly, supports `.withStructuredOutput(zod)`,
and targets the same Gemini models via the same `GEMINI_API_KEY`. Functionally identical for
this use-case. The env var `GEMINI_MODEL` still controls the model name so no code change needed
to swap models later.

---

## D-02: Next.js as Full-Stack Framework

**Decision**: Used Next.js 14 App Router as the full-stack framework.

**Reason**: The brief mentioned "App Router" explicitly. Next.js App Router covers both the React
frontend and backend API routes (the SSE streaming endpoint) in one codebase, which matches
the single-deploy Vercel target. Django/FastAPI were listed in the brief's tech stack header
but the actual spec describes a Next.js + LangGraph architecture. This is treated as a
listing error in the brief — the entire implementation spec (App Router, API routes, Vercel)
points unambiguously to Next.js. Decision: follow the spec body, not the header.

---

## D-03: Mock Company Identity

**Decision**: Mock company is "AcmeCorp Technologies (Ticker: ACME)" — clearly fictional.

**Reason**: The brief requires that mock data "can never be mistaken for a real result." A
universally recognizable fictional name is safer than a real-sounding one. The UI renders a
banner saying "DEMO MODE — fictional data, not financial advice" whenever USE_MOCK_DATA=true.

---

## D-04: FMP peRatio Source

**Decision**: P/E ratio is read from the `/quote/<ticker>` endpoint's `pe` field.

**Reason**: The FMP key-metrics endpoint has `peRatioTTM` but uses trailing-twelve-months
aggregation. The `/quote` endpoint's `pe` is the standard displayed P/E. Since both can be
used for PEG, we use `/quote` for consistency with what the company's stock page shows.

---

## D-05: Altman D-Ratio Fallback

**Decision**: When `marketCap` is null/zero from FMP, fall back to `totalEquity` for Altman D.

**Reason**: Brief specifies this fallback explicitly. FMP sometimes returns null marketCap for
thinly-traded or non-US-listed companies.

---

## D-06: Piotroski "Not Enough Data" Handling

**Decision**: Each Piotroski check that needs prior-year data and doesn't have it is marked
as 0 (not passed) with an explicit detail string like "Prior-year data unavailable — check skipped".

**Reason**: The brief says "never silently skip" — marking as 0 + surfacing the reason in the UI
is the safest approach (conservative, auditable).

---

## D-07: Composite Score Weighting

**Decision**: Piotroski 40%, Altman 30%, Greenblatt 30%.

**Reason**: Per the brief — Piotroski gets the most weight because all 9 checks are directly
auditable from 2 years of filings. This is a judgment call, not a universal truth.
Documented in README.md as such.

---

## D-08: Tavily `topic` and `search_depth`

**Decision**: Set `search_depth: "advanced"` and `include_raw_content: false`, max_results: 6.

**Reason**: Brief says "advanced depth, ~6 results". `include_raw_content: false` avoids
bloating the LLM context window with full HTML pages — the `content` snippet is sufficient.

---

## D-09: SSE Client Strategy

**Decision**: Used `fetch` + `ReadableStream` reader instead of `EventSource`.

**Reason**: `EventSource` only supports GET requests. Our research endpoint needs POST
(to send the company name in the request body). The `fetch` + stream reader approach is
the correct modern pattern for POST-based SSE.

---

## D-10: Unit Test Runner

**Decision**: Jest + ts-jest for the scoring unit tests.

**Reason**: Standard for Next.js TypeScript projects. The test file shows hand-computed
numbers explicitly, not just `toBeTruthy()` assertions.

---

## D-11: Vercel Timeout Settings

**Decision**: `export const maxDuration = 60` added to the API route.

**Reason**: The full pipeline (5 LLM calls + FMP + Tavily) can take 30–60s. Vercel's default
function timeout (10s on Hobby) would kill it. 60s is a safe setting within Hobby plan limits.
`export const dynamic = 'force-dynamic'` is required to prevent Next.js from caching the
SSE response.

---

## D-12: Graham Number Sign Guards

**Decision**: Graham Number only computed when both EPS > 0 AND BVPS > 0.

**Reason**: sqrt() of a negative number is NaN. The brief specifies this guard explicitly.
When either is ≤ 0, verdict = "Unclear" with a stated reason.

---
## D-13: FMP API Stable Endpoints

**Decision**: Upgraded FMP API calls from /api/v3/ legacy endpoints to the /stable/ endpoint family.

**Reason**: The FMP v3 /search endpoint now returns a 403 Legacy Endpoint error for newer accounts. Switching all calls (profile, income statement, balance sheet, cash flow, etc.) to their /stable/ equivalents ensures reliable access to the API without affecting the data structure.

---

## D-14: FMP Search Result Prioritization

**Decision**: Prioritize search results whose symbols do not contain a dot (e.g., preferring NVDA over NVD.DE).

**Reason**: The /stable/search-name endpoint returns exact name matches that include international listings (like the German exchange .DE). Tickers without a dot generally correspond to the primary US listing, which has the most complete financial fundamental data available on FMP.

---
## D-15: FMP Free Tier International Restrictions

**Decision**: Strictly filter search-name results to only allow US tickers (those without a . in the symbol string). If only international listings are found, gracefully halt the pipeline at Step 1.

**Reason**: The FMP free tier throws an HTTP 402 (Payment Required) when requesting financial statements for international exchanges (like .KQ or .L). Catching this at the search phase and returning a clean esolutionFailed message prevents the backend from throwing cascading API errors during the parallel fetch phase.

---
