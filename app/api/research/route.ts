// app/api/research/route.ts
// Backend SSE streaming endpoint — runs the LangGraph pipeline and streams each
// node completion as a Server-Sent Event.
//
// FIX 1: export const dynamic + maxDuration — prevents Vercel from caching the
//         response and sets a 60s function timeout (pipeline can take 30–60s)
// FIX 2: Explicit SSE headers — text/event-stream, no-cache, keep-alive
// FIX 3: Every chunk is JSON.stringified — never a raw object in template string
// FIX 4: Uses @langchain/google-genai (ChatGoogleGenerativeAI) per DECISIONS.md D-01

export const dynamic = "force-dynamic";
export const maxDuration = 60;

import { NextRequest } from "next/server";
import { investiqGraph } from "@/lib/agent/graph";
import { MOCK_EVENTS } from "@/lib/agent/mockData";
import type { AgentState } from "@/lib/agent/state";

const USE_MOCK = process.env.USE_MOCK_DATA === "true";

export async function POST(req: NextRequest) {
  let companyName = "";

  try {
    const body = await req.json();
    companyName = (body.companyName ?? "").trim();
  } catch {
    return new Response(
      JSON.stringify({ error: "Invalid JSON body — expected { companyName: string }" }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  if (!companyName) {
    return new Response(
      JSON.stringify({ error: "companyName is required" }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  // FIX 2: Explicit SSE headers
  const headers = {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no", // Disable nginx buffering if behind a proxy
  };

  const stream = new ReadableStream({
    async start(controller) {
      // Helper: FIX 3 — always JSON.stringify the payload
      function emit(node: string, state: Partial<AgentState>) {
        const payload = JSON.stringify({ node, state });
        controller.enqueue(
          new TextEncoder().encode(`data: ${payload}\n\n`)
        );
      }

      function emitError(message: string) {
        const payload = JSON.stringify({ error: message });
        controller.enqueue(
          new TextEncoder().encode(`data: ${payload}\n\n`)
        );
      }

      try {
        if (USE_MOCK) {
          // ── MOCK MODE: stream pre-canned fixture events with delays ──
          for (const event of MOCK_EVENTS) {
            emit(event.node, event.state);
            // Simulate processing time so the UI visibly streams step by step
            await new Promise((r) => setTimeout(r, 600));
          }
        } else {
          // ── LIVE MODE: run the real LangGraph pipeline ──
          const initialState: Partial<AgentState> = { companyName };

          // stream() with streamMode:"updates" emits one event per node completion
          const graphStream = await investiqGraph.stream(initialState, {
            streamMode: "updates",
          });

          for await (const update of graphStream) {
            // LangGraph "updates" mode: update = { [nodeName]: Partial<AgentState> }
            for (const [nodeName, nodeState] of Object.entries(update)) {
              emit(nodeName, nodeState as Partial<AgentState>);
            }
          }
        }

        // Signal stream completion
        controller.enqueue(
          new TextEncoder().encode(`data: ${JSON.stringify({ done: true })}\n\n`)
        );
      } catch (err) {
        // Server-side error: log full trace, send sanitized message to client
        const msg = err instanceof Error ? err.message : String(err);
        console.error("[research/route] Pipeline error:", err);
        emitError(`Pipeline error: ${msg}`);
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, { headers });
}
