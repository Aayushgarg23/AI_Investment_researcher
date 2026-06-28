"use client";
// app/page.tsx
// InvestIQ — Main page (Client Component)
// Two-column layout: Left = input + live pipeline timeline, Right = results
//
// Why "use client": This file uses React state (useState, useEffect),
// browser APIs (fetch + ReadableStream for SSE), and event handlers.
// All of these are client-side-only features — they cannot run on the server.

import { useState, useRef, useCallback, useEffect } from "react";
import type { AgentState } from "@/lib/agent/state";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

interface MarketData {
  indices: Array<{ symbol: string; name: string; price: number; changesPercentage: number }>;
  gainers: Array<{ symbol: string; name: string; price: number; changesPercentage: number }>;
  losers: Array<{ symbol: string; name: string; price: number; changesPercentage: number }>;
}

// ── Node metadata ──
// Node IDs must match LangGraph node names (renamed to avoid state-field conflicts)
const NODES = [
  { id: "resolveCompany",    label: "Resolve Company",    step: 1,  group: "single" },
  { id: "fetchFundamentals", label: "Fetch Fundamentals",  step: 2,  group: "parallel-a" },
  { id: "fetchNewsSentiment",label: "News Sentiment",      step: 3,  group: "parallel-a" },
  { id: "fetchQualitative",  label: "Qualitative Analysis",step: 4,  group: "parallel-a" },
  { id: "quantAnalysis",     label: "Quant Analysis",      step: 5,  group: "parallel-b" },
  { id: "valuationAnalysis", label: "Valuation",           step: 6,  group: "parallel-b" },
  { id: "riskAssessment",    label: "Risk Assessment",     step: 7,  group: "single" },
  { id: "synthesize",        label: "Bull Case Synthesis", step: 8,  group: "single" },
  { id: "devilsAdvocate",    label: "Devil's Advocate",    step: 9,  group: "single" },
  { id: "finalVerdict",      label: "Final Decision",      step: 10, group: "single" },
];

type NodeStatus = "pending" | "running" | "done";

interface PipelineState {
  nodes: Record<string, NodeStatus>;
  accumulated: Partial<AgentState>;
  done: boolean;
  error: string | null;
}

const initialPipeline: PipelineState = {
  nodes: Object.fromEntries(NODES.map((n) => [n.id, "pending"])),
  accumulated: {},
  done: false,
  error: null,
};

// ── Sub-components ──

function StatusDot({ status }: { status: NodeStatus }) {
  if (status === "done")
    return <span style={{ color: "var(--amber)", fontSize: "0.75rem" }}>●</span>;
  if (status === "running")
    return (
      <span className="pulse" style={{ color: "var(--amber-dim)", fontSize: "0.75rem" }}>
        ◉
      </span>
    );
  return <span style={{ color: "var(--ledger-line)", fontSize: "0.75rem" }}>○</span>;
}

function Sparkline({ data, max, color }: { data: (number | null)[]; max: number; color: string }) {
  const validData = data.filter((d): d is number => d !== null);
  if (validData.length < 2) return null;

  const min = 0; // Baseline is always 0 for these scores, or use min if negative
  const range = max - min || 1;
  
  const width = 48;
  const height = 14;
  const step = width / (data.length - 1);
  
  let pathStr = "";
  let first = true;
  data.forEach((val, i) => {
    if (val === null) return;
    const x = i * step;
    // For negative values in Altman, clamp to 0 or adjust min. 
    // Since Altman max=5, min=-2 typically, let's just use actual min.
    const actualMin = Math.min(...validData, 0);
    const actualRange = max - actualMin || 1;
    const y = height - ((val - actualMin) / actualRange) * height;
    if (first) {
      pathStr += `M ${x},${y}`;
      first = false;
    } else {
      pathStr += ` L ${x},${y}`;
    }
  });

  return (
    <div style={{ display: "flex", alignItems: "center", gap: "0.375rem" }}>
      <svg width={width} height={height} style={{ overflow: "visible", strokeLinecap: "round", strokeLinejoin: "round" }}>
        <path d={pathStr} fill="none" stroke={color} strokeWidth="1.5" />
        {data.map((val, i) => {
          if (val === null) return null;
          const x = i * step;
          const actualMin = Math.min(...validData, 0);
          const actualRange = max - actualMin || 1;
          const y = height - ((val - actualMin) / actualRange) * height;
          return <circle key={i} cx={x} cy={y} r="2" fill="var(--ledger-raised)" stroke={color} strokeWidth="1" />;
        })}
      </svg>
      <span style={{ fontSize: "0.65rem", color: "var(--muted)" }}>5y Trend</span>
    </div>
  );
}

function ScoreBar({
  label,
  value,
  max,
  sublabel,
  history,
}: {
  label: string;
  value: number | null;
  max: number;
  sublabel?: string;
  history?: (number | null)[];
}) {
  const pct = value !== null ? Math.min(100, (Math.max(0, value) / max) * 100) : 0;
  const filled = value !== null;

  return (
    <div style={{ marginBottom: "1rem" }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          marginBottom: "0.3rem",
          alignItems: "baseline",
        }}
      >
        <span style={{ fontSize: "0.8rem", color: "var(--muted)" }}>{label}</span>
        <span
          className="mono"
          style={{
            fontSize: "0.875rem",
            color: filled ? "var(--parchment)" : "var(--muted)",
            display: "flex",
            alignItems: "center",
            gap: "0.75rem",
          }}
        >
          {history && history.length > 1 && (
            <Sparkline data={history} max={max} color="var(--amber-dim)" />
          )}
          {value !== null ? `${value.toFixed(value % 1 === 0 ? 0 : 2)}/${max}` : "—"}
        </span>
      </div>
      <div
        style={{
          height: "4px",
          background: "var(--ledger-line)",
          borderRadius: "2px",
          overflow: "hidden",
        }}
      >
        {filled && (
          <div
            className="score-bar-fill"
            style={{
              height: "100%",
              width: `${pct}%`,
              background: `linear-gradient(90deg, var(--amber-dim), var(--amber-bright))`,
              borderRadius: "2px",
              "--bar-width": `${pct}%`,
            } as React.CSSProperties}
          />
        )}
      </div>
      {sublabel && (
        <div style={{ fontSize: "0.72rem", color: "var(--muted)", marginTop: "0.2rem" }}>
          {sublabel}
        </div>
      )}
    </div>
  );
}

function Card({
  children,
  className = "",
  style,
}: {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <div className={`research-card ${className}`} style={style}>
      {children}
    </div>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <div className="research-card-header">{children}</div>;
}

function FinancialsChart({ fundamentals }: { fundamentals: AgentState["fundamentals"] }) {
  if (!fundamentals || fundamentals.length < 2) return null;

  // Data comes in sorted newest to oldest. Reverse for charting.
  const data = [...fundamentals].reverse().map((f) => ({
    year: f.year.toString(),
    Revenue: f.revenue ? f.revenue / 1e9 : 0,
    NetIncome: f.netIncome ? f.netIncome / 1e9 : 0,
  }));

  return (
    <Card className="dashboard-full fade-in delay-2">
      <SectionTitle>Financial Performance (Billions USD)</SectionTitle>
      <div style={{ height: "250px", width: "100%", marginTop: "1rem" }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 5, right: 20, left: -20, bottom: 5 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--ledger-line)" vertical={false} />
            <XAxis dataKey="year" stroke="var(--muted)" fontSize={12} tickLine={false} axisLine={false} />
            <YAxis stroke="var(--muted)" fontSize={12} tickLine={false} axisLine={false} tickFormatter={(val) => `$${val}B`} />
            <Tooltip 
              contentStyle={{ background: "var(--ledger-raised)", border: "1px solid var(--ledger-line)", borderRadius: "4px" }}
              itemStyle={{ fontFamily: "var(--font-mono)", fontSize: "0.8rem" }}
              labelStyle={{ color: "var(--muted)", marginBottom: "0.25rem" }}
            />
            <Line type="monotone" dataKey="Revenue" stroke="var(--amber)" strokeWidth={2} dot={{ r: 4, fill: "var(--ledger-raised)" }} activeDot={{ r: 6 }} />
            <Line type="monotone" dataKey="NetIncome" stroke="var(--invest)" strokeWidth={2} dot={{ r: 4, fill: "var(--ledger-raised)" }} activeDot={{ r: 6 }} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}

// ── Main Component ──

export default function Home() {
  const [companyName, setCompanyName] = useState("");
  const [isRunning, setIsRunning] = useState(false);
  const [pipeline, setPipeline] = useState<PipelineState>(initialPipeline);
  const [hasRun, setHasRun] = useState(false);
  const [marketData, setMarketData] = useState<MarketData | null>(null);
  const [marketLoading, setMarketLoading] = useState(true);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    fetch("/api/market")
      .then((res) => res.json())
      .then((data) => {
        setMarketData(data);
        setMarketLoading(false);
      })
      .catch((err) => {
        console.error("Failed to fetch market data:", err);
        setMarketLoading(false);
      });
  }, []);

  const runResearch = useCallback(async () => {
    if (!companyName.trim() || isRunning) return;

    // Reset
    setIsRunning(true);
    setHasRun(true);
    setPipeline({
      ...initialPipeline,
      nodes: Object.fromEntries(NODES.map((n) => [n.id, "pending"])),
    });

    // Cancel any in-flight request
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch("/api/research", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ companyName: companyName.trim() }),
        signal: controller.signal,
      });

      if (!res.ok || !res.body) {
        throw new Error(`Server returned ${res.status}`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });

        // Process complete SSE lines
        const lines = buffer.split("\n\n");
        buffer = lines.pop() ?? "";

        for (const chunk of lines) {
          const line = chunk.replace(/^data: /, "").trim();
          if (!line) continue;

          try {
            const event = JSON.parse(line);

            if (event.done) {
              setPipeline((prev) => ({ ...prev, done: true }));
              break;
            }

            if (event.error) {
              setPipeline((prev) => ({ ...prev, error: event.error }));
              break;
            }

            if (event.node && event.state) {
              setPipeline((prev) => {
                // Merge incoming state into accumulated state
                const next: Partial<AgentState> = { ...prev.accumulated };

                // Handle concatenating fields
                if (event.state.sources) {
                  next.sources = [...(prev.accumulated.sources ?? []), ...event.state.sources];
                }
                if (event.state.errors) {
                  console.error(`[Agent Error in ${event.node}]:`, event.state.errors);
                  next.errors = [...(prev.accumulated.errors ?? []), ...event.state.errors];
                }

                // Merge all other fields (last-write-wins)
                for (const [k, v] of Object.entries(event.state)) {
                  if (k !== "sources" && k !== "errors") {
                    (next as Record<string, unknown>)[k] = v;
                  }
                }

                return {
                  ...prev,
                  nodes: { ...prev.nodes, [event.node]: "done" },
                  accumulated: next,
                };
              });
            }
          } catch {
            // Malformed SSE line — skip
          }
        }
      }
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        setPipeline((prev) => ({
          ...prev,
          error: err instanceof Error ? err.message : "Unknown error",
        }));
      }
    } finally {
      setIsRunning(false);
    }
  }, [companyName, isRunning]);

  const state = pipeline.accumulated;
  const finalDecision = state.finalDecision;
  const quant = state.quant;
  const isDemoMode = process.env.NEXT_PUBLIC_USE_MOCK_DATA === "true";

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "var(--ledger)",
        padding: "0",
      }}
    >
      {/* Demo mode banner */}
      {isDemoMode && (
        <div
          style={{
            background: "var(--pass-bg)",
            borderBottom: "1px solid var(--pass)",
            padding: "0.5rem 1.5rem",
            textAlign: "center",
            fontSize: "0.8rem",
            color: "var(--pass)",
            fontFamily: "var(--font-mono)",
          }}
        >
          ⚠ DEMO MODE — AcmeCorp Technologies (ACME) is a fictional company. This is not financial advice.
        </div>
      )}

      {/* Header */}
      <header
        style={{
          borderBottom: "1px solid var(--ledger-line)",
          padding: "1rem 2rem",
          display: "flex",
          alignItems: "center",
          gap: "0.75rem",
        }}
      >
        <div
          style={{
            width: "8px",
            height: "8px",
            borderRadius: "50%",
            background: "var(--amber)",
          }}
        />
        <h1
          style={{
            fontFamily: "var(--font-sans)",
            fontSize: "1.2rem",
            fontWeight: 700,
            letterSpacing: "-0.01em",
            color: "var(--parchment)"
          }}
        >
          InvestIQ
        </h1>
        <span
          style={{
            fontSize: "0.72rem",
            color: "var(--muted)",
            marginLeft: "0.25rem",
          }}
        >
          AI Investment Research Agent
        </span>
      </header>

      {/* Two-column layout */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "minmax(280px, 380px) 1fr",
          gap: "0",
          minHeight: "calc(100vh - 57px)",
        }}
        className="layout-grid"
      >
        {/* ── LEFT COLUMN: Input + Pipeline Timeline ── */}
        <aside
          style={{
            borderRight: "1px solid var(--ledger-line)",
            padding: "1.5rem",
            display: "flex",
            flexDirection: "column",
            gap: "1.5rem",
            overflowY: "auto",
          }}
        >
          {/* Search input */}
          <div>
            <label
              htmlFor="company-input"
              style={{
                display: "block",
                fontSize: "0.72rem",
                textTransform: "uppercase",
                letterSpacing: "0.1em",
                color: "var(--amber)",
                marginBottom: "0.5rem",
                fontFamily: "var(--font-mono)",
              }}
            >
              Company Name or Ticker
            </label>
            <input
              id="company-input"
              type="text"
              className="fin-input"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && runResearch()}
              placeholder="e.g. Nvidia, TSLA, Infosys…"
              disabled={isRunning}
            />
            <button
              id="research-btn"
              className="fin-button"
              onClick={runResearch}
              disabled={isRunning || !companyName.trim()}
            >
              {isRunning ? "Researching…" : "Research"}
            </button>
          </div>

          {/* Pipeline Timeline */}
          {hasRun && (
            <div>
              <div
                style={{
                  fontSize: "0.72rem",
                  textTransform: "uppercase",
                  letterSpacing: "0.1em",
                  color: "var(--amber)",
                  marginBottom: "0.875rem",
                  fontFamily: "var(--font-mono)",
                }}
              >
                Pipeline Progress
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: "0.25rem" }}>
                {/* Single nodes */}
                {NODES.filter((n) => n.group === "single").slice(0, 1).map((node) => (
                  <NodeRow key={node.id} node={node} status={pipeline.nodes[node.id]} />
                ))}

                {/* Parallel fan-out group A: fetchFundamentals, fetchNewsSentiment, fetchQualitative */}
                <ParallelGroup
                  label="Parallel"
                  nodes={NODES.filter((n) => n.group === "parallel-a")}
                  statuses={pipeline.nodes}
                />

                {/* Parallel fan-out group B: quantAnalysis, valuation */}
                <ParallelGroup
                  label="Parallel"
                  nodes={NODES.filter((n) => n.group === "parallel-b")}
                  statuses={pipeline.nodes}
                />

                {/* Sequential tail */}
                {NODES.filter((n) => n.group === "single").slice(1).map((node) => (
                  <NodeRow key={node.id} node={node} status={pipeline.nodes[node.id]} />
                ))}
              </div>
            </div>
          )}

          {/* Error display */}
          {pipeline.error && (
            <div
              style={{
                background: "var(--pass-bg)",
                border: "1px solid var(--pass)",
                borderRadius: "6px",
                padding: "0.875rem",
                fontSize: "0.8rem",
                color: "var(--pass)",
              }}
            >
              {pipeline.error}
            </div>
          )}
        </aside>

        {/* ── RIGHT COLUMN: Results ── */}
        <main style={{ padding: "1.5rem", overflowY: "auto" }}>
          {!hasRun && (
            <div className="dashboard-grid fade-in">
              <Card className="dashboard-full">
                <SectionTitle>Market Overview</SectionTitle>
                {marketLoading ? (
                  <div style={{ color: "var(--muted)", fontSize: "0.875rem" }}>Loading market data...</div>
                ) : marketData ? (
                  <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
                    {/* Indices */}
                    <div style={{ display: "flex", gap: "1rem", flexWrap: "wrap" }}>
                      {(marketData.indices || []).map((idx) => (
                        <div key={idx.symbol} style={{ flex: 1, minWidth: "120px", padding: "1rem", background: "var(--ledger)", border: "1px solid var(--ledger-line)", borderRadius: "4px" }}>
                          <div style={{ fontSize: "0.75rem", color: "var(--muted)" }}>{idx.name}</div>
                          <div className="mono" style={{ fontSize: "1.25rem", color: "var(--parchment)", marginTop: "0.25rem" }}>{idx.price.toFixed(2)}</div>
                          <div className="mono" style={{ fontSize: "0.75rem", color: idx.changesPercentage >= 0 ? "var(--invest)" : "var(--pass)", marginTop: "0.125rem" }}>
                            {idx.changesPercentage >= 0 ? "+" : ""}{idx.changesPercentage.toFixed(2)}%
                          </div>
                        </div>
                      ))}
                    </div>
                        {/* Gainers / Losers */}
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1.5rem" }}>
                      <div>
                        <div style={{ fontSize: "0.75rem", textTransform: "uppercase", color: "var(--muted)", marginBottom: "0.5rem", letterSpacing: "0.05em", fontWeight: 600 }}>Top Gainers</div>
                        {(marketData.gainers || []).map((g) => (
                          <div 
                            key={g.symbol} 
                            onClick={() => { setCompanyName(g.symbol); runResearch(); }} 
                            style={{ display: "flex", justifyContent: "space-between", padding: "0.625rem", borderBottom: "1px solid var(--ledger-line)", cursor: "pointer", transition: "background 0.15s ease" }}
                            onMouseEnter={(e) => e.currentTarget.style.background = "var(--ledger-hover)"}
                            onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}
                          >
                            <span className="mono" style={{ color: "var(--parchment)" }}>{g.symbol}</span>
                            <span className="mono" style={{ color: "var(--invest)" }}>+{g.changesPercentage?.toFixed(2)}%</span>
                          </div>
                        ))}
                      </div>
                      <div>
                        <div style={{ fontSize: "0.75rem", textTransform: "uppercase", color: "var(--muted)", marginBottom: "0.5rem", letterSpacing: "0.05em", fontWeight: 600 }}>Top Losers</div>
                        {(marketData.losers || []).map((l) => (
                          <div 
                            key={l.symbol} 
                            onClick={() => { setCompanyName(l.symbol); runResearch(); }} 
                            style={{ display: "flex", justifyContent: "space-between", padding: "0.625rem", borderBottom: "1px solid var(--ledger-line)", cursor: "pointer", transition: "background 0.15s ease" }}
                            onMouseEnter={(e) => e.currentTarget.style.background = "var(--ledger-hover)"}
                            onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}
                          >
                            <span className="mono" style={{ color: "var(--parchment)" }}>{l.symbol}</span>
                            <span className="mono" style={{ color: "var(--pass)" }}>{l.changesPercentage?.toFixed(2)}%</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div style={{ color: "var(--pass)" }}>Failed to load market data.</div>
                )}
              </Card>
            </div>
          )}

          {hasRun && (
            <div className="dashboard-grid">
              {/* Loading Skeleton */}
              {isRunning && !state.profile && !pipeline.error && !state.resolutionFailed && (
                <>
                  <Card className="dashboard-full fade-in">
                    <div className="skeleton-box" style={{ height: "60px", width: "40%", marginBottom: "1rem" }} />
                    <div className="skeleton-box" style={{ height: "20px", width: "20%" }} />
                  </Card>
                  <Card className="dashboard-full fade-in delay-1">
                    <div className="skeleton-box" style={{ height: "250px", width: "100%" }} />
                  </Card>
                  <Card className="fade-in delay-2">
                    <div className="skeleton-box" style={{ height: "300px", width: "100%" }} />
                  </Card>
                  <Card className="fade-in delay-3">
                    <div className="skeleton-box" style={{ height: "300px", width: "100%" }} />
                  </Card>
                </>
              )}

              {/* Resolution failure message */}
              {state.resolutionFailed && (
                <Card
                  className="dashboard-full fade-in"
                  style={{
                    background: "var(--pass-bg)",
                    borderColor: "var(--pass)",
                  }}
                >
                  <div style={{ fontFamily: "var(--font-serif)", fontSize: "1.125rem", color: "var(--pass)", marginBottom: "0.5rem" }}>
                    Couldn&apos;t Verify Listing
                  </div>
                  <div style={{ fontSize: "0.875rem", color: "var(--parchment)" }}>
                    {state.resolutionNote}
                  </div>
                </Card>
              )}

              {/* Company profile */}
              {state.profile && (
                <div className="dashboard-full fade-in" style={{ display: "flex", gap: "0.75rem", alignItems: "flex-start", flexWrap: "wrap", marginBottom: "1rem" }}>
                  <div>
                    <div
                      className="mono"
                      style={{ color: "var(--amber)", fontSize: "1.5rem", fontWeight: 600 }}
                    >
                      {state.profile.ticker}
                    </div>
                    <div
                      style={{
                        fontFamily: "var(--font-serif)",
                        fontSize: "1rem",
                        color: "var(--parchment)",
                      }}
                    >
                      {state.profile.name}
                    </div>
                    <div style={{ fontSize: "0.78rem", color: "var(--muted)", marginTop: "0.25rem" }}>
                      {state.profile.exchange} · {state.profile.sector} · {state.profile.industry}
                    </div>
                  </div>
                  {state.profile.price && (
                    <div
                      style={{
                        marginLeft: "auto",
                        textAlign: "right",
                      }}
                    >
                      <div
                        className="mono"
                        style={{ fontSize: "1.25rem", color: "var(--parchment)" }}
                      >
                        {state.profile.currency} {state.profile.price.toFixed(2)}
                      </div>
                      <div style={{ fontSize: "0.72rem", color: "var(--muted)" }}>
                        {state.profile.marketCap
                          ? `Mkt Cap $${(state.profile.marketCap / 1e9).toFixed(1)}B`
                          : ""}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* ── Verdict Card ── */}
              {finalDecision && (
                <VerdictCard className="dashboard-full fade-in delay-1" decision={finalDecision} />
              )}

              {/* ── Financials Chart ── */}
              {state.fundamentals && state.fundamentals.length > 0 && (
                <FinancialsChart fundamentals={state.fundamentals} />
              )}

              {/* ── Score Breakdown ── */}
              {quant && (
                <Card className="fade-in delay-3">
                  <SectionTitle>Quantitative Scores</SectionTitle>
                  <ScoreBar
                    label="Piotroski F-Score"
                    value={quant.piotroski?.score ?? null}
                    max={9}
                    history={quant.history?.map((h) => h.piotroski) ?? []}
                    sublabel={quant.piotroski ? `${quant.piotroski.band} — ${quant.piotroski.checks.filter((c) => c.passed).length}/9 checks passed` : undefined}
                  />
                  <ScoreBar
                    label={`Altman Z-Score${quant.altman ? ` (${quant.altman.zone})` : ""}`}
                    value={quant.altman ? Math.min(quant.altman.z, 5) : null}
                    max={5}
                    history={quant.history?.map((h) => h.altman ? Math.min(h.altman, 5) : null) ?? []}
                    sublabel={quant.altman ? `Z = ${quant.altman.z.toFixed(2)} · Safe > 2.99, Grey 1.81–2.99, Distress ≤ 1.81` : undefined}
                  />
                  {quant.altman && (
                    <div style={{ fontSize: "0.72rem", color: "var(--amber-dim)", marginTop: "-0.5rem", marginBottom: "0.875rem", fontStyle: "italic" }}>
                      ⚠ {quant.altman.caveat}
                    </div>
                  )}
                  <ScoreBar
                    label="Composite Score"
                    value={quant.compositeScore}
                    max={100}
                    sublabel={quant.compositeLabel ? `${quant.compositeLabel} · Piotroski 40% + Altman 30% + Greenblatt 30%` : undefined}
                  />
                  {quant.greenblatt && (
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        padding: "0.5rem 0.75rem",
                        background: "var(--ledger)",
                        borderRadius: "4px",
                        marginTop: "0.5rem",
                        fontSize: "0.8rem",
                      }}
                    >
                      <span style={{ color: "var(--muted)" }}>Greenblatt</span>
                      <span className="mono" style={{ color: "var(--parchment)" }}>
                        {quant.greenblatt.quadrant}
                      </span>
                    </div>
                  )}
                  {quant.greenblatt && (
                    <div style={{ marginTop: "0.5rem", display: "flex", gap: "1.5rem" }}>
                      <div style={{ fontSize: "0.78rem" }}>
                        <span style={{ color: "var(--muted)" }}>Earnings Yield: </span>
                        <span className="mono" style={{ color: "var(--parchment)" }}>
                          {quant.greenblatt.earningsYield !== null
                            ? `${(quant.greenblatt.earningsYield * 100).toFixed(1)}%`
                            : "—"}
                        </span>
                      </div>
                      <div style={{ fontSize: "0.78rem" }}>
                        <span style={{ color: "var(--muted)" }}>Return on Capital: </span>
                        <span className="mono" style={{ color: "var(--parchment)" }}>
                          {quant.greenblatt.returnOnCapital !== null
                            ? `${(quant.greenblatt.returnOnCapital * 100).toFixed(1)}%`
                            : "—"}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Piotroski checks detail */}
                  {quant.piotroski && (
                    <details style={{ marginTop: "1rem" }}>
                      <summary
                        style={{
                          cursor: "pointer",
                          fontSize: "0.78rem",
                          color: "var(--amber)",
                          fontFamily: "var(--font-mono)",
                        }}
                      >
                        Piotroski check detail ▸
                      </summary>
                      <div style={{ marginTop: "0.5rem", display: "flex", flexDirection: "column", gap: "0.25rem" }}>
                        {quant.piotroski.checks.map((c, i) => (
                          <div key={i} style={{ fontSize: "0.75rem", display: "flex", gap: "0.5rem" }}>
                            <span style={{ color: c.passed ? "var(--invest)" : "var(--pass)", flexShrink: 0 }}>
                              {c.passed ? "✓" : "✗"}
                            </span>
                            <span>
                              <strong style={{ color: "var(--parchment)" }}>{c.name}</strong>
                              <span style={{ color: "var(--muted)", marginLeft: "0.35rem" }}>
                                {c.detail}
                              </span>
                            </span>
                          </div>
                        ))}
                      </div>
                    </details>
                  )}
                </Card>
              )}

              {/* ── Valuation ── */}
              {state.valuation && (
                <Card className="fade-in delay-4">
                  <SectionTitle>Valuation</SectionTitle>
                  <div style={{ display: "flex", gap: "1rem", flexWrap: "wrap", marginBottom: "0.875rem" }}>
                    <VerdictBadge
                      text={state.valuation.verdict}
                      color={
                        state.valuation.verdict === "Undervalued"
                          ? "var(--invest)"
                          : state.valuation.verdict === "Overvalued"
                          ? "var(--pass)"
                          : "var(--amber)"
                      }
                    />
                    {state.valuation.pegRatio !== null && (
                      <div style={{ fontSize: "0.8rem" }}>
                        <span style={{ color: "var(--muted)" }}>PEG: </span>
                        <span className="mono" style={{ color: "var(--parchment)" }}>
                          {state.valuation.pegRatio.toFixed(2)}
                        </span>
                      </div>
                    )}
                    {state.valuation.grahamNumber !== null && (
                      <div style={{ fontSize: "0.8rem" }}>
                        <span style={{ color: "var(--muted)" }}>Graham #: </span>
                        <span className="mono" style={{ color: "var(--parchment)" }}>
                          ${state.valuation.grahamNumber.toFixed(2)}
                        </span>
                      </div>
                    )}
                    {state.valuation.currentPrice !== null && (
                      <div style={{ fontSize: "0.8rem" }}>
                        <span style={{ color: "var(--muted)" }}>Price: </span>
                        <span className="mono" style={{ color: "var(--parchment)" }}>
                          ${state.valuation.currentPrice.toFixed(2)}
                        </span>
                      </div>
                    )}
                  </div>
                  {state.valuation.notes.map((note, i) => (
                    <div key={i} style={{ fontSize: "0.8rem", color: "var(--muted)", marginBottom: "0.25rem" }}>
                      {note}
                    </div>
                  ))}
                </Card>
              )}

              {/* ── Bull/Bear Debate ── */}
              {(state.bullCase || state.bearCase) && (
                <div className="dashboard-full" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
                  {state.bullCase && (
                    <Card style={{ borderColor: "var(--invest-bg)", background: "var(--invest-bg)" }}>
                      <SectionTitle>Bull Case</SectionTitle>
                      <div
                        style={{
                          fontFamily: "var(--font-serif)",
                          fontSize: "0.875rem",
                          color: "var(--parchment)",
                          marginBottom: "0.875rem",
                          fontStyle: "italic",
                        }}
                      >
                        &ldquo;{state.bullCase.thesis}&rdquo;
                      </div>
                      <ul style={{ margin: 0, paddingLeft: "1rem", display: "flex", flexDirection: "column", gap: "0.375rem" }}>
                        {state.bullCase.supportingPoints.map((p, i) => (
                          <li key={i} style={{ fontSize: "0.8rem", color: "var(--muted)" }}>
                            {p}
                          </li>
                        ))}
                      </ul>
                      <div style={{ marginTop: "0.875rem", fontSize: "0.75rem", color: "var(--invest)" }}>
                        Lean: {state.bullCase.preliminaryLean} · {state.bullCase.confidence} confidence
                      </div>
                    </Card>
                  )}

                  {state.bearCase && (
                    <Card style={{ borderColor: "var(--pass-bg)", background: "var(--pass-bg)" }}>
                      <SectionTitle>Bear Case</SectionTitle>
                      <div
                        style={{
                          fontFamily: "var(--font-serif)",
                          fontSize: "0.875rem",
                          color: "var(--parchment)",
                          marginBottom: "0.875rem",
                          fontStyle: "italic",
                        }}
                      >
                        &ldquo;{state.bearCase.counterThesis}&rdquo;
                      </div>
                      <ul style={{ margin: 0, paddingLeft: "1rem", display: "flex", flexDirection: "column", gap: "0.375rem" }}>
                        {state.bearCase.risks.map((r, i) => (
                          <li key={i} style={{ fontSize: "0.8rem", color: "var(--muted)" }}>
                            {r}
                          </li>
                        ))}
                      </ul>
                      <div style={{ marginTop: "0.875rem", fontSize: "0.75rem", color: "var(--pass)" }}>
                        Would change lean to: {state.bearCase.wouldChangeLeanTo}
                      </div>
                    </Card>
                  )}
                </div>
              )}

              {/* ── Risk Assessment ── */}
              {state.risk && (
                <Card className="dashboard-full">
                  <SectionTitle>Risk Assessment</SectionTitle>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", marginBottom: "0.875rem" }}>
                    <div
                      className="mono"
                      style={{
                        fontSize: "0.8rem",
                        padding: "0.25rem 0.625rem",
                        borderRadius: "4px",
                        background:
                          state.risk.level === "High"
                            ? "var(--pass-bg)"
                            : state.risk.level === "Medium"
                            ? "rgba(201,162,39,0.1)"
                            : "var(--invest-bg)",
                        color:
                          state.risk.level === "High"
                            ? "var(--pass)"
                            : state.risk.level === "Medium"
                            ? "var(--amber)"
                            : "var(--invest)",
                        border: `1px solid ${
                          state.risk.level === "High"
                            ? "var(--pass)"
                            : state.risk.level === "Medium"
                            ? "var(--amber-dim)"
                            : "var(--invest)"
                        }`,
                      }}
                    >
                      {state.risk.level} Risk
                    </div>
                  </div>
                  {state.risk.flags.length === 0 ? (
                    <div style={{ fontSize: "0.8rem", color: "var(--muted)" }}>
                      No significant risk flags identified.
                    </div>
                  ) : (
                    <ul style={{ margin: 0, paddingLeft: "1rem", display: "flex", flexDirection: "column", gap: "0.4rem" }}>
                      {state.risk.flags.map((f, i) => (
                        <li key={i} style={{ fontSize: "0.8rem", color: "var(--muted)" }}>
                          {f}
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
              )}

              {/* ── News Sentiment ── */}
              {state.news && (
                <Card>
                  <SectionTitle>News Sentiment</SectionTitle>
                  <div style={{ display: "flex", gap: "0.75rem", alignItems: "center", marginBottom: "0.75rem" }}>
                    <span
                      className="mono"
                      style={{
                        fontSize: "0.78rem",
                        padding: "0.2rem 0.5rem",
                        borderRadius: "4px",
                        background:
                          state.news.sentiment === "Positive"
                            ? "var(--invest-bg)"
                            : state.news.sentiment === "Negative"
                            ? "var(--pass-bg)"
                            : "var(--ledger-line)",
                        color:
                          state.news.sentiment === "Positive"
                            ? "var(--invest)"
                            : state.news.sentiment === "Negative"
                            ? "var(--pass)"
                            : "var(--muted)",
                      }}
                    >
                      {state.news.sentiment}
                    </span>
                    <span style={{ fontSize: "0.8rem", color: "var(--muted)" }}>
                      {state.news.summary}
                    </span>
                  </div>
                  {state.news.keyEvents.length > 0 && (
                    <ul style={{ margin: 0, paddingLeft: "1rem", display: "flex", flexDirection: "column", gap: "0.3rem" }}>
                      {state.news.keyEvents.map((e, i) => (
                        <li key={i} style={{ fontSize: "0.78rem", color: "var(--muted)" }}>
                          {e}
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
              )}

              {/* ── Sources ── */}
              {state.sources && state.sources.length > 0 && (
                <Card>
                  <SectionTitle>Sources & Citations</SectionTitle>
                  <div style={{ display: "flex", flexDirection: "column", gap: "0.375rem" }}>
                    {[...new Set(state.sources)].map((url, i) => (
                      <a
                        key={i}
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                          fontSize: "0.78rem",
                          color: "var(--amber)",
                          display: "block",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        [{i + 1}] {url}
                      </a>
                    ))}
                  </div>
                </Card>
              )}

              {/* Technical errors are hidden from the UI and logged to the console */}

              {/* Disclaimer */}
              <div
                style={{
                  fontSize: "0.72rem",
                  color: "var(--muted)",
                  textAlign: "center",
                  padding: "0.5rem",
                  borderTop: "1px solid var(--ledger-line)",
                  marginTop: "0.5rem",
                }}
              >
                InvestIQ is for research and educational purposes only. Nothing here constitutes financial advice.
                Always conduct your own due diligence.
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Mobile responsive styles */}
      <style>{`
        @media (max-width: 768px) {
          .layout-grid {
            grid-template-columns: 1fr !important;
          }
          aside {
            border-right: none !important;
            border-bottom: 1px solid var(--ledger-line);
          }
        }
      `}</style>
    </div>
  );
}

// ── Verdict Card Component ──
function VerdictCard({ decision, className = "" }: { decision: NonNullable<AgentState["finalDecision"]>; className?: string }) {
  const isInvest = decision.decision === "INVEST";
  const color = isInvest ? "var(--invest)" : "var(--pass)";
  const bg = isInvest ? "var(--invest-bg)" : "var(--pass-bg)";

  const isRateLimited = decision.reasoning.includes("429 Too Many Requests");
  const displayReasoning = isRateLimited
    ? "⚠️ API Rate Limit Exceeded: Please wait a minute before running another search. The LLM nodes failed due to quota restrictions."
    : decision.reasoning.includes("GoogleGenerativeAI Error") 
      ? "⚠️ API Error: " + decision.reasoning.split("[GoogleGenerativeAI Error]:")[1]?.substring(0, 150) + "..."
      : decision.reasoning;

  return (
    <Card
      className={className}
      style={{
        background: bg,
        border: `1px solid ${color}`,
        position: "relative",
        overflow: "hidden",
      }}
    >
      {/* Stamp */}
      <div
        className="verdict-stamp"
        style={{
          position: "absolute",
          top: "1rem",
          right: "1.25rem",
          fontFamily: "var(--font-serif)",
          fontSize: "2.5rem",
          fontWeight: 700,
          color,
          opacity: 0.9,
          border: `3px solid ${color}`,
          padding: "0.1rem 0.5rem",
          borderRadius: "4px",
          letterSpacing: "0.08em",
          lineHeight: 1.1,
          transform: "rotate(-2deg)",
          userSelect: "none",
        }}
      >
        {decision.decision}
      </div>

      <div style={{ paddingRight: "8rem" }}>
        <SectionTitle>Investment Verdict</SectionTitle>
        <div
          style={{
            fontFamily: "var(--font-serif)",
            fontSize: "1.05rem",
            color: "var(--parchment)",
            marginBottom: "0.875rem",
            fontStyle: "italic",
          }}
        >
          &ldquo;{decision.oneLiner}&rdquo;
        </div>

        <div
          style={{
            fontSize: "0.8rem",
            color: isRateLimited ? "var(--pass)" : "var(--muted)",
            marginBottom: "1rem",
            lineHeight: 1.7,
            background: isRateLimited ? "var(--ledger-raised)" : "transparent",
            padding: isRateLimited ? "0.5rem" : "0",
            borderRadius: "4px",
            borderLeft: isRateLimited ? `2px solid var(--pass)` : "none"
          }}
        >
          {displayReasoning}
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
          <div>
            <div style={{ fontSize: "0.72rem", color: color, marginBottom: "0.4rem", textTransform: "uppercase", letterSpacing: "0.08em" }}>
              Key Reasons
            </div>
            <ul style={{ margin: 0, paddingLeft: "1rem", display: "flex", flexDirection: "column", gap: "0.3rem" }}>
              {decision.keyReasons.map((r, i) => (
                <li key={i} style={{ fontSize: "0.78rem", color: "var(--muted)" }}>
                  {r}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <div style={{ fontSize: "0.72rem", color: "var(--pass)", marginBottom: "0.4rem", textTransform: "uppercase", letterSpacing: "0.08em" }}>
              Key Risks
            </div>
            <ul style={{ margin: 0, paddingLeft: "1rem", display: "flex", flexDirection: "column", gap: "0.3rem" }}>
              {decision.keyRisks.map((r, i) => (
                <li key={i} style={{ fontSize: "0.78rem", color: "var(--muted)" }}>
                  {r}
                </li>
              ))}
            </ul>
          </div>
        </div>

        {decision.whatWouldChangeOurMind.length > 0 && (
          <div style={{ marginTop: "1rem" }}>
            <div style={{ fontSize: "0.72rem", color: "var(--amber)", marginBottom: "0.4rem", textTransform: "uppercase", letterSpacing: "0.08em" }}>
              What Would Change Our Mind
            </div>
            <ul style={{ margin: 0, paddingLeft: "1rem", display: "flex", flexDirection: "column", gap: "0.3rem" }}>
              {decision.whatWouldChangeOurMind.map((w, i) => (
                <li key={i} style={{ fontSize: "0.78rem", color: "var(--muted)" }}>
                  {w}
                </li>
              ))}
            </ul>
          </div>
        )}

        <div style={{ marginTop: "0.875rem", fontSize: "0.75rem", color: "var(--muted)" }}>
          Conviction: <span className="mono" style={{ color: color }}>{decision.conviction}</span>
        </div>
      </div>
    </Card>
  );
}

// ── Node Row for timeline ──
function NodeRow({
  node,
  status,
}: {
  node: (typeof NODES)[0];
  status: NodeStatus;
}) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: "0.625rem",
        padding: "0.375rem 0",
        opacity: status === "pending" ? 0.5 : 1,
        transition: "opacity 0.2s ease",
      }}
    >
      <StatusDot status={status} />
      <span
        className="mono"
        style={{
          fontSize: "0.72rem",
          color: "var(--amber-dim)",
          minWidth: "1.5rem",
        }}
      >
        {node.step.toString().padStart(2, "0")}
      </span>
      <span
        style={{
          fontSize: "0.8rem",
          color: status === "done" ? "var(--parchment)" : "var(--muted)",
        }}
      >
        {node.label}
      </span>
    </div>
  );
}

// ── Parallel Group for timeline ──
function ParallelGroup({
  label,
  nodes,
  statuses,
}: {
  label: string;
  nodes: (typeof NODES);
  statuses: Record<string, NodeStatus>;
}) {
  return (
    <div
      style={{
        borderLeft: "2px solid var(--amber-dim)",
        marginLeft: "0.375rem",
        paddingLeft: "0.625rem",
        paddingTop: "0.125rem",
        paddingBottom: "0.125rem",
        marginTop: "0.125rem",
        marginBottom: "0.125rem",
      }}
    >
      <div
        style={{
          fontSize: "0.65rem",
          color: "var(--amber-dim)",
          fontFamily: "var(--font-mono)",
          textTransform: "uppercase",
          letterSpacing: "0.08em",
          marginBottom: "0.125rem",
        }}
      >
        ⟨ {label} ⟩
      </div>
      {nodes.map((node) => (
        <NodeRow key={node.id} node={node} status={statuses[node.id]} />
      ))}
    </div>
  );
}

// ── Verdict Badge ──
function VerdictBadge({ text, color }: { text: string; color: string }) {
  return (
    <div
      className="mono"
      style={{
        fontSize: "0.78rem",
        padding: "0.25rem 0.625rem",
        borderRadius: "4px",
        border: `1px solid ${color}`,
        color,
      }}
    >
      {text}
    </div>
  );
}
