// lib/agent/nodes/resolveCompany.ts
// Node 1: Resolve a free-text company name to a ticker + profile via FMP
// If no match is found, sets resolutionFailed=true and a human-readable resolutionNote.
// NEVER throws — all errors are surfaced through state.

import { searchCompany, getProfile } from "../../fmp";
import type { AgentState } from "../state";

export async function resolveCompany(
  state: AgentState
): Promise<Partial<AgentState>> {
  const { companyName } = state;

  try {
    let bestSymbol = "";
    let bestExchange = "";
    let bestCurrency = "";
    let bestName = "";

    // Step 1: Try direct profile fetch first (to catch tickers like "TSLA" or "NVDA")
    // If the input is short (<= 6 chars) without spaces, it might be a ticker.
    const isLikelyTicker = companyName.length <= 6 && !companyName.includes(" ");
    
    if (isLikelyTicker) {
      try {
        const directProfile = await getProfile(companyName.toUpperCase());
        if (directProfile && directProfile.length > 0 && !directProfile[0].symbol.includes(".")) {
          bestSymbol = directProfile[0].symbol;
          bestName = directProfile[0].companyName;
          bestExchange = directProfile[0].exchangeShortName;
          bestCurrency = directProfile[0].currency;
        }
      } catch (e) {
        // Ignore direct fetch failure, fallback to search
      }
    }

    // Step 2: Fallback to text search if direct fetch failed
    if (!bestSymbol) {
      const results = await searchCompany(companyName);

      if (!results || results.length === 0) {
        return {
          resolutionFailed: true,
          resolutionNote: `No public listing found for "${companyName}". It may be private, delisted, or spelled differently — try the ticker directly (e.g. "NVDA" instead of "Nvidia").`,
        };
      }

      // Filter out common non-operating company types (SPACs, Warrants, ETFs, Trusts)
      const ignoredKeywords = ["spac", "warrant", "etf", "fund", "trust", "acquisition", "blank check", "portfolio"];
      
      const cleanResults = results.filter((r) => {
        const lowerName = r.name.toLowerCase();
        if (r.symbol.includes("-") || r.symbol.includes("=") || r.symbol.includes("+")) return false;
        if (ignoredKeywords.some(kw => lowerName.includes(kw))) return false;
        return true;
      });

      const candidates = cleanResults.length > 0 ? cleanResults : results;

      // RANKING STRATEGY:
      // 1. US ticker with exact name match (best)
      // 2. Any US ticker (no dot) — strongly prefer NASDAQ/NYSE over foreign listings
      // 3. Exact name match on any exchange (international fallback)
      // 4. First result (last resort)
      const usResults = candidates.filter(r => !r.symbol.includes("."));
      const exactNameMatch = candidates.filter(r => r.name.toLowerCase() === companyName.toLowerCase());
      const usExactMatch = usResults.filter(r => r.name.toLowerCase() === companyName.toLowerCase());

      let bestMatch;
      if (usExactMatch.length > 0) {
        bestMatch = usExactMatch[0]; // US + exact name
      } else if (usResults.length > 0) {
        bestMatch = usResults[0]; // US listing (no dot), first result
      } else if (exactNameMatch.length > 0) {
        bestMatch = exactNameMatch[0]; // international but exact name
      } else {
        bestMatch = candidates[0]; // last resort
      }
      
      bestSymbol = bestMatch.symbol;
      bestName = bestMatch.name;
      bestExchange = bestMatch.exchangeShortName;
      bestCurrency = bestMatch.currency;
    }

    // Step 3: get full profile
    const profiles = await getProfile(bestSymbol);

    if (!profiles || profiles.length === 0) {
      return {
        resolutionFailed: true,
        resolutionNote: `Found ticker "${bestSymbol}" for "${companyName}" but couldn't retrieve a company profile. The security may be delisted or data is unavailable.`,
      };
    }

    const p = profiles[0];

    return {
      resolutionFailed: false,
      resolutionNote: "",
      profile: {
        ticker: bestSymbol,
        exchange: p.exchangeShortName ?? p.exchange ?? bestExchange,
        currency: p.currency ?? bestCurrency,
        name: p.companyName ?? bestName,
        sector: p.sector ?? "",
        industry: p.industry ?? "",
        description: p.description ?? "",
        marketCap: p.mktCap ?? null,
        ceo: p.ceo ?? "",
        employees: p.fullTimeEmployees ? parseInt(p.fullTimeEmployees, 10) : null,
        price: p.price ?? null,
        peRatio: p.pe ?? null,
        enterpriseValue: p.enterpriseValue ?? null,
        pbRatio: p.priceToBookRatio ?? null,
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[resolveCompany]", msg);
    return {
      resolutionFailed: true,
      resolutionNote: `Could not resolve "${companyName}": ${msg}`,
      errors: [`resolveCompany: ${msg}`],
    };
  }
}
