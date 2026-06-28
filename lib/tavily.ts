// lib/tavily.ts
// Tavily Search API client
// Returns search results with URL sources.

const TAVILY_API_KEY = process.env.TAVILY_API_KEY ?? "";
const TAVILY_BASE = "https://api.tavily.com";

export interface TavilyResult {
  title: string;
  url: string;
  content: string;       // ~200-word snippet
  score: number;         // relevance score from Tavily
}

export interface TavilyResponse {
  query: string;
  results: TavilyResult[];
  answer?: string;       // AI-synthesized answer (optional)
}

export async function tavilySearch(
  query: string,
  options: {
    maxResults?: number;
    searchDepth?: "basic" | "advanced";
    daysBack?: number;   // Tavily: days=N for recency filter
  } = {}
): Promise<TavilyResponse> {
  const { maxResults = 6, searchDepth = "advanced", daysBack = 120 } = options;

  const body: Record<string, unknown> = {
    query,
    api_key: TAVILY_API_KEY,
    search_depth: searchDepth,
    max_results: maxResults,
    include_raw_content: false,
    include_answer: false,
  };

  // Tavily supports a `days` parameter for recency (undocumented but working)
  if (daysBack) {
    body.days = daysBack;
  }

  const res = await fetch(`${TAVILY_BASE}/search`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Tavily search failed: HTTP ${res.status} — ${text.slice(0, 200)}`);
  }

  return res.json() as Promise<TavilyResponse>;
}
