# InvestIQ — AI Investment Research Agent

## Overview

InvestIQ is a full-stack AI research agent that accepts any public company name and delivers a structured **INVEST** or **PASS** verdict with full, auditable reasoning. It runs a 10-node LangGraph pipeline that fetches fundamentals from Financial Modeling Prep, searches recent news via Tavily, runs three classic deterministic financial screens (Piotroski F-Score, Altman Z-Score, Greenblatt Magic Formula), and then orchestrates three Gemini LLM calls — a Bull Case synthesis, a Devil's Advocate red-team, and a final CIO-style reconciliation. Results are streamed live to the browser via Server-Sent Events so each pipeline step lights up as it completes.

The debate protocol design is modeled on BlackRock's published **AlphaAgents** research (arXiv:2508.11152), which uses role-specialized agents feeding into a structured adversarial debate to reduce hallucination and overconfidence versus a single LLM call.

---

## How to Run

### Prerequisites
- Node.js 18+
- npm 9+

### 1. Clone and install
```bash
git clone <repo-url>
cd investiq
npm install
```

### 2. Set up environment variables
```bash
cp .env.example .env.local
```

Edit `.env.local` with your keys:

| Variable | Required | Where to get it (free) |
|----------|----------|------------------------|
| `GEMINI_API_KEY` | Yes (for real runs) | https://aistudio.google.com/apikey |
| `GEMINI_MODEL` | No | Default: `gemini-2.5-flash` |
| `FMP_API_KEY` | Yes (for real runs) | https://financialmodelingprep.com/developer/docs/ |
| `TAVILY_API_KEY` | Yes (for real runs) | https://tavily.com |
| `USE_MOCK_DATA` | No | Set `true` for zero-key demo |
| `NEXT_PUBLIC_USE_MOCK_DATA` | No | Must match `USE_MOCK_DATA` |

### 3. Zero-key demo (no API keys needed)
```bash
# .env.local:
USE_MOCK_DATA=true
NEXT_PUBLIC_USE_MOCK_DATA=true

npm run dev
# → open http://localhost:3000
# → submit "AcmeCorp Technologies" — full pipeline runs with fictional fixture data
```

### 4. Full run with real API keys
```bash
npm run dev
# → open http://localhost:3000
# → type any company name (e.g. "Nvidia", "Tata Consultancy Services", "TSLA")
```

### 5. Deploy to Vercel
```bash
npx vercel --prod
# Set all env vars in Vercel dashboard or via vercel env pull
```

---

## How It Works

### LangGraph Pipeline

The research pipeline is a `StateGraph` with 10 nodes and genuine parallel fan-out/fan-in:

```mermaid
graph TD
    START([START]) --> resolveCompany["1. resolveCompany\n(FMP search + profile)"]

    resolveCompany --> fetchFundamentals["2. fetchFundamentals\n(FMP 5yr annual data)"]
    resolveCompany --> fetchNewsSentiment["3. fetchNewsSentiment\n(Tavily + Gemini)"]
    resolveCompany --> fetchQualitative["4. fetchQualitative\n(Tavily + Gemini)"]

    fetchFundamentals --> quantAnalysis["5. quantAnalysis\n(Piotroski + Altman +\nGreenblatt — NO LLM)"]
    fetchFundamentals --> valuation["6. valuation\n(PEG + Graham — NO LLM)"]

    quantAnalysis --> riskAssessment["7. riskAssessment\n(Deterministic flags)"]
    valuation --> riskAssessment
    fetchNewsSentiment --> riskAssessment
    fetchQualitative --> riskAssessment

    riskAssessment --> synthesize["8. synthesize\n(Gemini — Bull Case)"]
    synthesize --> devilsAdvocate["9. devilsAdvocate\n(Gemini — Bear Case /\nAdversarial Red-team)"]
    devilsAdvocate --> finalDecision["10. finalDecision\n(Gemini — CIO Verdict)"]
    finalDecision --> END([END])

    style resolveCompany fill:#151A21,stroke:#C9A227,color:#E8E6E0
    style quantAnalysis fill:#151A21,stroke:#3E8E7E,color:#E8E6E0
    style valuation fill:#151A21,stroke:#3E8E7E,color:#E8E6E0
    style riskAssessment fill:#151A21,stroke:#3E8E7E,color:#E8E6E0
    style synthesize fill:#151A21,stroke:#C9A227,color:#E8E6E0
    style devilsAdvocate fill:#201611,stroke:#B85C38,color:#E8E6E0
    style finalDecision fill:#13201D,stroke:#3E8E7E,color:#E8E6E0
```

**Parallel fan-out**: `resolveCompany` fans out to 3 nodes simultaneously (fetchFundamentals, fetchNewsSentiment, fetchQualitative). `fetchFundamentals` fans out to 2 (quantAnalysis, valuation). LangGraph's StateGraph handles the scheduling — edges to multiple targets are executed in parallel, and the fan-in node (riskAssessment) waits for all 4 predecessors.

**SSE Streaming**: The API route uses `graph.stream(input, { streamMode: "updates" })` which emits one event per node completion. The frontend reads this as a `ReadableStream` and lights up each step in the UI timeline.

### Why Quant/Valuation are Deterministic Code (No LLM)

The Piotroski F-Score, Altman Z-Score, Greenblatt Magic Formula, PEG ratio, and Graham Number are implemented as pure TypeScript functions with no LLM calls. This is intentional for three reasons:

1. **Correctness**: Financial arithmetic has exactly one right answer. An LLM can silently get arithmetic wrong, or hallucinate a ratio, with no visible signal of error.
2. **Auditability**: Every intermediate value is preserved and surfaced in the UI. A reviewer can verify the exact inputs and outputs against the company's 10-K.
3. **Determinism**: Re-running the same pipeline on the same data always produces the same scores. LLM-based scoring would be non-deterministic.

---

## Key Decisions & Trade-offs

### Why Gemini over other providers?
Gemini 2.5 Flash has a generous free tier (which matters for a graded assignment), native structured output support via `.withStructuredOutput(zod)`, and is the specified provider in the brief. The `GEMINI_MODEL` env var allows swapping to Gemini 2.5 Pro for higher quality at higher cost with zero code changes.

### Why FMP + Tavily?
FMP's free tier provides 250 requests/day of structured financial statement data via REST — no scraping, no parsing HTML. Tavily's free tier (1000 searches/month) provides clean AI-ready web search snippets. Both are well-documented and reliable enough for a research prototype. At scale, a paid Bloomberg or Refinitiv data feed would replace FMP.

### Altman Z-Score Manufacturing Caveat
The Altman Z-Score coefficients (1.2, 1.4, 3.3, 0.6, 1.0) were calibrated on US manufacturing firms in 1968. Applied to banks (high leverage by design), financial institutions, and asset-light software companies, the Z-Score produces misleading results. This caveat is shown inline in the UI score card and cannot be missed. This is not a bug — it's an honest limitation of the model.

### Composite Score Weighting (a judgment call)
The composite score weights are:
- **Piotroski: 40%** — receives the most weight because all 9 checks are directly auditable from 2 years of public filings. There is no estimation involved.
- **Altman: 30%** — useful solvency signal, but noisy for non-manufacturers (see caveat).
- **Greenblatt: 30%** — quality + cheapness combined, but requires enterprise value data that is sometimes unavailable.

This 40/30/30 split is a judgment call, not a statistically derived optimal weighting. It is documented here and in `DECISIONS.md` rather than presented as a universal truth.

### LangChain Package Choice
Used `@langchain/google-genai` (`ChatGoogleGenerativeAI`) instead of `@langchain/google` (`ChatGoogle`). Both target the same Gemini models via the same API key. See `DECISIONS.md` D-01.

### Full log of assumptions
See [DECISIONS.md](./DECISIONS.md) for all 12 engineering decisions logged during the build.

---

## Example Runs

The agent was run against **Nvidia (NVDA)** using real FMP and Tavily data. Despite strong growth and AI dominance, the deterministic valuation flags correctly bounded the LLM's enthusiasm, leading to a disciplined **PASS** verdict due to stretched valuation multiples.

### Result: Nvidia (NVDA)
**Verdict**: `PASS`  
**Conviction**: `High`

**One-Liner**:  
> NVIDIA's undeniable leadership in AI is overshadowed by an unsustainable valuation, declining margins, and increasing competitive threats, making it a high-risk investment at its current price.

**Key Reasons**:
1. **Extreme overvaluation**: PEG unavailable (no positive P/E from standard metrics), current price $192.53 vastly exceeds Graham Number of $26.76, indicating an unsustainable premium for future growth.
2. **Declining gross margin**: A drop from 75.0% to 71.1% year-over-year suggests potential pricing pressure, increased costs, or a shift to lower-margin products, undermining profitability despite high demand.
3. **Intensifying competition**: Hyperscalers developing custom AI silicon and rivals like AMD and Intel investing heavily in AI hardware/software threaten NVIDIA's perceived technological moat and market share.
4. **High investor expectations**: Despite record revenues, the stock experienced a post-earnings losing streak, indicating that even exceptional growth is insufficient to justify the current valuation.

**What Would Change Our Mind**:
- A significant correction in share price, bringing the valuation closer to intrinsic value (e.g., within 15% of the Graham Number).
- Clear evidence of stabilizing or improving gross margins, indicating sustained pricing power and cost control amidst growth.
- Demonstrable proof that NVIDIA's competitive moat (e.g., CUDA) remains unassailable despite rival efforts, perhaps through new, disruptive innovations.

---

## What You'd Improve With More Time

1. **Sector-adjusted scoring**: The current Altman Z-Score formula is used for all companies with a caveat. A proper implementation would swap to Altman's original 4-variable model for private companies and the financial-sector-specific model for banks, automatically detected from the FMP sector field.

2. **Historical score trending**: Instead of a single snapshot, compute Piotroski/Altman/composite scores for each of the 5 historical years and plot the trend. A company with a Piotroski score rising from 3→7 over 3 years tells a very different story than one dropping from 8→6.

3. **Peer comparison**: Run the same quant screens against 3-5 industry peers (from FMP's `/peer` endpoint) and show a relative ranking. "This company's Greenblatt ROC is 15% vs sector median of 9%" is far more actionable than an absolute number.

4. **Confidence-calibrated conviction**: Currently, conviction (High/Medium/Low) is assigned by the LLM. A better approach would derive it deterministically from: agreement between bull/bear cases, width of valuation range, and Piotroski score band — then cross-check the LLM's self-reported confidence against this computed signal.

5. **Earnings call transcript analysis**: Run Tavily search specifically for the most recent earnings call Q&A and extract forward guidance language, management tone on headwinds, and analyst questions that went unanswered — these are often the highest-signal inputs for near-term thesis changes.

---

## Ambiguity Log

See [DECISIONS.md](./DECISIONS.md) — 12 decisions logged during the build covering: package choice, framework inference, mock company naming, FMP endpoint selection, fallback strategies, score weighting, and Vercel timeout configuration.
