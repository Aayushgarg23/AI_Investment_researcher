# InvestIQ — Code Walkthrough for Technical Interview

**Who this is for**: You know React and FastAPI (Python), you've never touched Next.js or Node.js,
and you need to walk an interviewer through every layer of this project with confidence.
This document is written as a narration — read it like a script you'd say out loud.

---

## Part 1: What is Next.js App Router?

### The 10-second mental model

Imagine Django or FastAPI, but instead of having a separate backend server and a separate React
frontend, **Next.js is both at once**. It's a framework that runs on Node.js and lets you:

- Serve React pages (the frontend)
- Write backend API endpoints (like FastAPI route handlers)
- All in one codebase, deployed to one server (or serverless functions)

**App Router** is the modern way Next.js organizes your code — it uses a folder-based routing
system where the folder structure determines URL paths.

### How folder structure maps to URLs

```
app/
├── page.tsx              → renders at  http://localhost:3000/
├── layout.tsx            → wraps ALL pages (like Django's base template)
├── api/
│   └── research/
│       └── route.ts      → handles  POST http://localhost:3000/api/research
```

**`app/page.tsx` renders at `/` because**: the App Router convention is that any file named
`page.tsx` inside `app/` is a "page" — it responds to GET requests on that path. There's no
configuration file, no `urls.py`, no router registration. The file location IS the route.

Think of it like Flask's blueprint auto-discovery, except it uses the filesystem.

### How the dev server works

When you run `npm run dev`, Next.js starts a Node.js server (not Python, not Django).
This server:
1. Serves `app/page.tsx` as HTML when a browser visits `/`
2. Handles `POST /api/research` by running the code in `app/api/research/route.ts`
3. Hot-reloads when you save files

The Node.js runtime is used for EVERYTHING here — the frontend bundling AND the backend logic.
There is no Python process involved. FastAPI is just listed in the brief's header — the actual
spec is entirely Next.js. (See DECISIONS.md D-02.)

---

## Part 2: Server Component vs Client Component

This is the most confusing thing about Next.js if you're coming from React. Here's the clean mental model:

### The core distinction

| | Server Component | Client Component |
|---|---|---|
| **Runs on** | The server (Node.js process) | The user's browser |
| **Can use** | Node.js APIs, env vars, database calls, API keys | `useState`, `useEffect`, event handlers, browser APIs |
| **Cannot use** | `useState`, `useEffect`, event handlers | `process.env` (server-only vars), Node.js modules |
| **How to declare** | Nothing — **default in App Router** | `"use client"` at the top of the file |
| **Why it matters** | Your secret API keys NEVER get sent to the browser | Interactive UI state lives here |

**The critical security rule**: In App Router, components are Server Components by default.
Only files with `"use client"` at the top run in the browser. This means your `GEMINI_API_KEY`,
`FMP_API_KEY`, and `TAVILY_API_KEY` are ONLY read in server-side code — they literally never
get bundled into the JavaScript that's sent to the user's browser.

### Every file in this project — what it is and why

#### Server Components (no "use client" — run on server only)

**`app/layout.tsx`** — Server Component
- Why: It just renders static HTML structure (the `<html>`, `<head>`, `<body>` tags) and wraps
  pages. No interactivity, no state. Next.js renders this once on the server and sends the HTML.
- What it does: Sets `<title>`, meta tags, loads Google Fonts link tags, wraps children.

**`app/api/research/route.ts`** — NOT a React component at all (explained in Part 3)
- This is a **backend HTTP handler**, not a component. It runs on the server and never goes to the browser.

#### Client Components ("use client" — run in the browser)

**`app/page.tsx`** — Client Component (has `"use client"` at top)
- Why: The page has `useState` (to track pipeline progress), `useCallback` (for the research
  function), event handlers (`onClick`, `onKeyDown`), and browser fetch calls for SSE streaming.
  All of these are browser-only APIs that cannot run on the server.
- The tradeoff: Because it's a Client Component, Next.js sends its JavaScript to the browser
  and it runs as a normal React app there. None of your API keys are in this file (they'd be
  visible to anyone who opened DevTools).

#### Pure library files (run wherever they're imported from)

**`lib/fmp.ts`** — runs on the server (imported only by `route.ts` which is server-side)
- Why it's safe: It uses `process.env.FMP_API_KEY`. Since it's only imported by `route.ts`
  (a server-only file), Node.js's bundler never includes it in client-side code.

**`lib/tavily.ts`** — same as above, server-side only

**`lib/agent/state.ts`** — pure type definitions, runs anywhere it's imported

**`lib/agent/graph.ts`** — server-side only (imports from `lib/agent/nodes/*.ts` which import
`fmp.ts` and `tavily.ts` which import `process.env.*` — the bundler keeps this server-only)

**`lib/agent/nodes/*.ts`** (all 10 nodes) — server-side only
- All make external HTTP calls, read `process.env`, and import LangChain/Gemini packages.
- They're never imported by any Client Component, so they stay on the server.

**`lib/scoring/piotroski.ts`**, **`altman.ts`**, **`greenblatt.ts`**, **`composite.ts`**
— pure math, run on server (imported by `quantAnalysis.ts` and `valuation.ts` which are server-side)

**`__tests__/scoring.test.ts`** — runs in the Jest test environment (Node.js), not in any browser

**`lib/agent/mockData.ts`** — server-side only (imported only by `route.ts`)

---

## Part 3: What is `app/api/research/route.ts`?

### The FastAPI comparison

In FastAPI you write:
```python
@app.post("/api/research")
async def research(body: ResearchRequest):
    # ... do stuff
    return StreamingResponse(stream_generator())
```

In Next.js App Router, you write:
```typescript
// app/api/research/route.ts
export async function POST(req: NextRequest) {
  // ... do stuff
  return new Response(stream, { headers: { "Content-Type": "text/event-stream" } });
}
```

**Key differences from FastAPI:**

1. **Export name = HTTP method**: `export async function POST` handles POST requests.
   `export async function GET` would handle GET. This is the convention — not a decorator.

2. **It returns a `Response` object**: Next.js uses the standard Web API `Response` object
   (same interface as the browser's `fetch` response), not a Pydantic model.

3. **It runs on the server**: This file is never sent to the browser. Node.js executes it
   when a request comes in. It has full access to `process.env.*` vars.

4. **No class, no router registration**: In FastAPI you'd register routes on an `app` or `router`
   object. In Next.js, the file location IS the registration — `app/api/research/route.ts`
   automatically handles `/api/research`.

### The two special exports at the top

```typescript
export const dynamic = "force-dynamic";
export const maxDuration = 60;
```

**`dynamic = "force-dynamic"`**: Next.js by default tries to cache API responses at build time.
For an SSE streaming endpoint that's different every time, this would be catastrophic — you'd
send every user the same cached stream. `force-dynamic` disables caching.

**`maxDuration = 60`**: Vercel (the deploy target) kills serverless functions after a timeout.
The default for Hobby plan is 10 seconds. Our pipeline can take 30-60 seconds (5 LLM calls +
FMP + Tavily). Setting this to 60 gives us a safe window. Without this, Vercel would kill the
request mid-stream and the UI would hang or fail.

---

## Part 4: Step-by-Step Trace — From Click to Verdict

Here is exactly what happens, function by function and file by file, when the user types
"Nvidia" and clicks "Research":

### Step 1: User clicks the button (browser, `app/page.tsx`)

```typescript
// app/page.tsx — Client Component in the browser
const runResearch = useCallback(async () => {
  setIsRunning(true);
  setPipeline(initialPipeline); // reset UI state

  const res = await fetch("/api/research", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ companyName: "Nvidia" }),
  });
```

`useCallback` memoizes the function so it doesn't recreate on every render.
`fetch("/api/research", ...)` makes a POST request to the server.
This is a **normal browser fetch** — it goes to the Next.js server's route handler.

**Why not `EventSource`?** `EventSource` only supports GET requests. We need POST to send the
company name in the request body. Instead, we use `fetch` and then read the response as a
`ReadableStream` — this is the modern pattern for POST-based Server-Sent Events.

### Step 2: Request arrives at the server (`app/api/research/route.ts`)

```typescript
export async function POST(req: NextRequest) {
  const body = await req.json();        // Parse { companyName: "Nvidia" }
  const companyName = body.companyName; // "Nvidia"

  // Set SSE headers
  const headers = {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
  };

  const stream = new ReadableStream({
    async start(controller) {
      // Run the LangGraph pipeline here...
    }
  });

  return new Response(stream, { headers });
}
```

The route handler immediately returns a `Response` with SSE headers and a `ReadableStream`.
The connection stays open — the client's `fetch` call doesn't resolve "done" yet.
The browser will receive chunks of data as they're written to `controller`.

**`ReadableStream` + controller**: This is the Web Streams API. The `start(controller)` function
runs asynchronously. Whenever we call `controller.enqueue(data)`, the bytes are sent immediately
to the browser over the open HTTP connection. When we call `controller.close()`, the connection ends.

### Step 3: The LangGraph pipeline starts (server, `lib/agent/graph.ts`)

```typescript
// Still inside route.ts, inside start(controller):
const graphStream = await investiqGraph.stream(
  { companyName: "Nvidia" },
  { streamMode: "updates" }
);
```

`investiqGraph` is the compiled `StateGraph` from `lib/agent/graph.ts`. It was built at
module load time — the graph structure is defined once and reused for every request.

`graph.stream()` returns an async iterator. With `streamMode: "updates"`, each iteration
yields `{ [nodeName]: Partial<AgentState> }` — the state changes from ONE node that just finished.

LangGraph handles all the parallel execution internally:
- It sees that `resolveCompany` → `fetchFundamentals`, `fetchNewsSentiment`, `fetchQualitative`
- It spawns all three as concurrent JavaScript Promises
- It waits for all 4 predecessors of `riskAssessment` before running it
- Each time a node completes, `graphStream` yields one update

### Step 4: Each node runs (server, `lib/agent/nodes/*.ts`)

**`resolveCompany.ts`** runs first:
```typescript
// lib/agent/nodes/resolveCompany.ts
export async function resolveCompany(state: AgentState): Promise<Partial<AgentState>> {
  const results = await searchCompany(state.companyName); // calls FMP
  const profiles = await getProfile(results[0].symbol);   // calls FMP
  return { profile: { ticker: "NVDA", name: "NVIDIA Corp", ... } };
}
```

This is a plain `async function` — no class, no decorators, no DI container.
It receives the current `AgentState`, does its work, and returns only the fields it changed.
LangGraph takes that return value and merges it into the global state using the reducers.

**Why plain functions?** LangGraph's node contract is simple: `(state) => Partial<state>`.
A class would add unnecessary boilerplate with no benefit. The state management is handled
entirely by LangGraph's reducer system — nodes don't need to know about each other.

**After `resolveCompany` completes:**
LangGraph sees three outgoing edges (`fetchFundamentals`, `fetchNewsSentiment`, `fetchQualitative`)
and runs all three concurrently as parallel Promises. They all receive the same state object
(which now has `profile` populated).

**`fetchFundamentals.ts`** runs (in parallel with nodes 3 and 4):
```typescript
// lib/agent/nodes/fetchFundamentals.ts
const [incomes, balances, cashflows, quotes, metrics] = await Promise.allSettled([
  getIncomeStatements(ticker),   // FMP call
  getBalanceSheets(ticker),       // FMP call
  getCashFlows(ticker),           // FMP call
  getQuote(ticker),               // FMP call
  getKeyMetrics(ticker),          // FMP call
]);
```

`Promise.allSettled` is used instead of `Promise.all` so that if one FMP endpoint fails, the
others still succeed. The node normalizes all the data into a `YearlyFundamentals[]` array.

### Step 5: Each completed node is written to the SSE stream (server, `route.ts`)

```typescript
for await (const update of graphStream) {
  // update = { "resolveCompany": { profile: {...} } }
  for (const [nodeName, nodeState] of Object.entries(update)) {
    const payload = JSON.stringify({ node: nodeName, state: nodeState });
    controller.enqueue(encoder.encode(`data: ${payload}\n\n`));
  }
}
```

**FIX 3 in action**: `JSON.stringify({ node, state })` — the entire payload is converted to
a string before being dropped into the template literal. Without this, you'd get
`data: [object Object]` in the stream, which is completely unparseable.

**SSE format**: Each event is `data: <json>\n\n`. The double newline `\n\n` is the SSE
protocol's event delimiter — the browser's SSE parser uses it to know where one event ends
and the next begins.

### Step 6: The browser reads the stream (browser, `app/page.tsx`)

```typescript
const reader = res.body.getReader();  // ReadableStream reader
const decoder = new TextDecoder();
let buffer = "";

while (true) {
  const { done, value } = await reader.read(); // waits for next chunk
  if (done) break;

  buffer += decoder.decode(value, { stream: true }); // decode bytes to text

  // Split on the SSE delimiter
  const lines = buffer.split("\n\n");
  buffer = lines.pop() ?? ""; // keep the incomplete last chunk

  for (const chunk of lines) {
    const line = chunk.replace(/^data: /, "").trim();
    const event = JSON.parse(line);

    if (event.node && event.state) {
      setPipeline((prev) => ({
        ...prev,
        nodes: { ...prev.nodes, [event.node]: "done" }, // light up that step
        accumulated: merge(prev.accumulated, event.state), // merge state
      }));
    }
  }
}
```

**Why `buffer` and `split("\n\n")`?** TCP doesn't guarantee that each network packet contains
exactly one SSE event. The browser might receive half an event in one chunk and half in the
next. The `buffer` string accumulates bytes, and we only parse complete events (those followed
by `\n\n`). Incomplete chunks stay in the buffer until the next read completes them.

**`setPipeline` with a function**: React's `setState` with a function argument is used when the
new state depends on the previous state. This is important here because multiple SSE events
might arrive in rapid succession — using `(prev) => ...` ensures we never apply an update to
stale state.

### Step 7: State merging with reducers (browser, `app/page.tsx`)

The state accumulated in the browser mirrors the LangGraph state on the server.
Two fields need special treatment:

```typescript
// sources[] and errors[] are CONCATENATING
if (event.state.sources) {
  next.sources = [...(prev.accumulated.sources ?? []), ...event.state.sources];
}
// All other fields: last-write-wins
(next as Record<string, unknown>)[k] = v;
```

This mirrors exactly what `lib/agent/state.ts` declares in the LangGraph `Annotation.Root`:

```typescript
// lib/agent/state.ts
sources: Annotation<string[]>({
  reducer: (x, y) => [...x, ...y], // concatenating
}),
errors: Annotation<string[]>({
  reducer: (x, y) => [...x, ...y], // concatenating
}),
profile: Annotation<CompanyProfile | null>({
  reducer: (_, y) => y, // last-write-wins
}),
```

**Why concatenating for `sources` and `errors`?** Nodes 3 and 4 run in parallel and both push
URLs to `sources[]`. If both used last-write-wins, one would overwrite the other and we'd lose
half the sources. Concatenation means both parallel nodes contribute their URLs.

### Step 8: The verdict renders with the stamp animation (browser, `app/page.tsx`)

When `finalVerdict` arrives in a node update event, `state.finalVerdict` becomes non-null.
React re-renders the `VerdictCard` component:

```typescript
function VerdictCard({ decision }) {
  return (
    <div className="verdict-stamp" style={{ ... }}>
      {decision.decision}  {/* "INVEST" or "PASS" */}
    </div>
  );
}
```

The `verdict-stamp` CSS class triggers the animation defined in `app/globals.css`:

```css
@keyframes stampIn {
  0% { opacity: 0; transform: scale(1.4) rotate(-3deg); }
  60% { opacity: 1; transform: scale(0.95) rotate(-0.5deg); }
  100% { opacity: 1; transform: scale(1) rotate(0deg); }
}
.verdict-stamp {
  animation: stampIn 0.45s cubic-bezier(0.22, 1, 0.36, 1) forwards;
}
```

The animation starts when the element first mounts in the DOM (which happens when
`finalVerdict` becomes available). This is the "rubber stamp" effect — scale from 1.4× down
to 1.0× with a slight rotation, like a physical stamp impact.

**`prefers-reduced-motion` handling**:
```css
@media (prefers-reduced-motion: reduce) {
  .verdict-stamp {
    animation: none;  /* Skip stamp effect */
    opacity: 1;
    transition: opacity 0.3s ease; /* Just fade in */
  }
}
```

### Step 9: The SSE stream closes

After `finalVerdict` completes, the server's for-loop ends, `controller.close()` is called,
and the HTTP response body ends. On the browser side, `reader.read()` returns `{ done: true }`,
the while loop exits, and `setIsRunning(false)` is called.

The connection is completely closed. No polling, no WebSocket, no keepalive pings.

---

## Part 5: LangGraph State — Why Plain Functions and How Reducers Work

### Why each node is a plain async function

LangGraph's contract for a node is:

```typescript
type NodeFunction = (state: AgentState) => Promise<Partial<AgentState>>;
```

That's it. Receive the current state, return only the fields you changed.

**Why not a class?** Classes add constructor setup, `this` binding, and DI complexity with no
benefit here. Each node is stateless between calls — it doesn't need to remember anything
between invocations. The entire pipeline state lives in the LangGraph `AgentState` object.

**Why `async`?** Because nodes do I/O — they call FMP, Tavily, and Gemini APIs which all
require network requests. In JavaScript, all network requests are Promise-based. `async/await`
is how you write Promise-based code that reads synchronously.

### How LangGraph merges return values into state

When `resolveCompany` returns `{ profile: {...} }`:

1. LangGraph calls the `profile` reducer: `(oldValue, newValue) => newValue` (last-write-wins)
2. It calls the `sources` reducer: `(x, y) => [...x, ...y]` (concat) — but `resolveCompany`
   didn't return `sources`, so this reducer is not called
3. It produces a new `AgentState` object that is the result of all reducers applied
4. This new state is passed to the next nodes in the graph

**The concatenating reducer is the key insight for parallel nodes**:

```
fetchNewsSentiment returns { sources: ["url-A", "url-B"] }
fetchQualitative   returns { sources: ["url-C", "url-D"] }
```

Because `sources` uses `(x, y) => [...x, ...y]`:
- After fetchNewsSentiment: `sources = ["url-A", "url-B"]`
- After fetchQualitative:   `sources = ["url-A", "url-B", "url-C", "url-D"]`

If it used last-write-wins, one parallel node would silently overwrite the other.

### The `Annotation.Root` declaration in `lib/agent/state.ts`

```typescript
// lib/agent/state.ts
export const AgentAnnotation = Annotation.Root({
  companyName: Annotation<string>({
    reducer: (_, y) => y,   // last-write-wins
    default: () => "",
  }),
  sources: Annotation<string[]>({
    reducer: (x, y) => [...x, ...y],  // concatenate
    default: () => [],
  }),
  // ... 13 more fields
});

export type AgentState = typeof AgentAnnotation.State;
```

`Annotation.Root` is LangGraph's way of declaring the state schema. Each field gets:
- A `reducer` function that determines how parallel writes are merged
- A `default` factory that produces the initial value when the pipeline starts

`AgentState` is the TypeScript type derived from the annotation — TypeScript can infer all
15 fields and their types from this single declaration.

---

## Part 6: Technologies Used and Why — The Full List

| Technology | What it is | Why used here |
|---|---|---|
| **Next.js 15** | Full-stack React framework on Node.js | App Router gives us both frontend and backend in one codebase, deploys to Vercel |
| **React 18** | UI component library | Standard for interactive SPAs; hooks (useState/useCallback) for SSE state management |
| **TypeScript (strict)** | Typed JavaScript | Strict mode catches null/undefined bugs before runtime; all 15 state fields are fully typed |
| **LangGraph (`@langchain/langgraph`)** | Stateful AI agent orchestration | Implements the 10-node StateGraph with genuine parallel fan-out/fan-in — mandatory per brief |
| **`@langchain/google-genai`** | LangChain wrapper for Gemini API | `ChatGoogleGenerativeAI` + `.withStructuredOutput(zod)` = structured JSON output from LLM |
| **Google Gemini 2.5 Flash** | LLM | Generous free tier, fast, native structured output, specified in brief |
| **Zod** | TypeScript-first schema validation | Passed to `.withStructuredOutput()` — enforces exact JSON shape on LLM responses |
| **Financial Modeling Prep (FMP)** | Financial data REST API | 5 years of structured financial statements via REST, 250 req/day free |
| **Tavily Search API** | AI-optimized web search | Returns clean text snippets (not raw HTML) ready for LLM context, 1000 req/month free |
| **Tailwind CSS v4** | Utility-first CSS framework | Used minimally here; main styling is done via CSS custom properties and inline styles for the design system |
| **Server-Sent Events (SSE)** | One-way server→browser push protocol | Simpler than WebSockets for this use case (we only need server→client), compatible with Vercel serverless |
| **Jest + ts-jest** | Unit test runner | Verifies Piotroski/Altman/Greenblatt/Composite math against hand-computed expected values |
| **Node.js** | JavaScript runtime | Runs the Next.js server, LangGraph orchestration, and all external API calls server-side |

---

## Part 7: Frequently Asked Interview Questions

**Q: Why is `app/page.tsx` a Client Component if Next.js defaults to Server Components?**

A: Because the page needs React hooks (`useState` for pipeline state, `useCallback` for the
research function) and browser APIs (`fetch` for SSE streaming, `EventSource`-style reading).
These only exist in the browser — you can't call `useState` on a server where there's no
browser DOM. The `"use client"` directive is the instruction to Next.js's bundler: "include
this file in the JavaScript bundle sent to the browser."

**Q: Why not use `EventSource` for SSE instead of `fetch` + `ReadableStream`?**

A: `EventSource` is the browser's built-in SSE client, but it only supports GET requests.
We need POST to send the company name in the request body. `fetch` + `ReadableStream` reader
achieves the same result: the response body is a readable byte stream we consume incrementally,
and we parse the SSE protocol (splitting on `\n\n`) manually.

**Q: If two parallel nodes both update `sources[]`, how does LangGraph avoid a race condition?**

A: LangGraph's state mutations are not truly concurrent in memory. The graph runs in a single
Node.js async event loop. Parallel nodes run as concurrent Promises (interleaved, not truly
parallel due to JavaScript's single-thread model), and LangGraph applies their state updates
sequentially using the reducer functions. The concatenating reducer `(x, y) => [...x, ...y]`
ensures both updates are preserved regardless of which Promise resolves first.

**Q: Why is the scoring math in TypeScript functions instead of asking Gemini?**

A: Three reasons: (1) **Correctness** — `310_000_000 / 4_200_000_000 = 0.07381` is exact;
an LLM might say `0.075` or `0.07` without warning. (2) **Auditability** — we surface every
intermediate value (the 9 Piotroski checks, the 5 Altman components) so a reviewer can verify
against the actual 10-K filings. (3) **Determinism** — re-running the same company twice
produces the same scores. LLM-computed scores would vary with temperature.

**Q: What happens if Gemini returns a response that doesn't match the Zod schema?**

A: `.withStructuredOutput(zodSchema)` instructs Gemini to return structured JSON that matches
the schema. If it doesn't, LangChain throws a validation error. All nodes wrap their LLM calls
in `try/catch`. A failed node pushes a message to `state.errors[]` and returns safe defaults
(e.g., `bullCase.preliminaryLean = "PASS"`, `confidence = "Low"`) so the pipeline can continue
to the final verdict with degraded (but not crashed) data.

**Q: What does `force-dynamic` do, and why does it matter for SSE?**

A: Next.js's App Router aggressively caches route responses at build time (called "static
generation") to make deployments fast. For a route that streams live AI pipeline results,
caching would be catastrophic — every user would get the same response that was cached at
deploy time. `export const dynamic = "force-dynamic"` tells Next.js: "this route always runs
fresh for every request, never cache it."

**Q: How does the mock data mode work?**

A: When `USE_MOCK_DATA=true`, the API route's `start(controller)` function skips the real
`investiqGraph.stream()` call and instead iterates over `MOCK_EVENTS` from `lib/agent/mockData.ts`.
Each mock event is emitted with a 600ms delay (`setTimeout`) so the UI visibly streams
step-by-step rather than appearing all at once. The fictional "AcmeCorp Technologies (ACME)"
company is used — clearly labelled with a demo banner so it cannot be mistaken for real data.

---

## Part 8: Architecture Diagram

```
BROWSER (client-side JS bundle)          SERVER (Node.js)
─────────────────────────────────        ────────────────────────────────────────────────
app/page.tsx                             app/api/research/route.ts
  │                                        │
  │ 1. User clicks "Research"             │
  │ 2. fetch POST /api/research ──────────►│ 3. Parse { companyName }
  │                                        │ 4. Create ReadableStream
  │ ◄── Response(stream, SSE headers) ─────│ 5. Start LangGraph pipeline
  │                                        │       │
  │ 6. reader.read() ◄─── SSE chunks ──────│       ▼
  │                                        │   lib/agent/graph.ts
  │ 7. Parse data: {...}\n\n               │   (StateGraph compiled)
  │                                        │       │
  │ 8. setPipeline(prev => {              │       ▼ node 1
  │      nodes: { resolveCompany: done } │   resolveCompany.ts
  │      accumulated: merge(prev, event)  │   → lib/fmp.ts → FMP API
  │    })                                 │       │
  │                                        │       ▼ parallel fan-out
  │ 9. UI re-renders:                     │   ┌──────────────────────┐
  │    - Step 1 lights up amber           │   │ fetchFundamentals.ts │
  │    - Profile card appears             │   │ fetchNewsSentiment.ts│ (concurrent)
  │                                        │   │ fetchQualitative.ts │
  │ 10. Repeat for each node...           │   └──────────────────────┘
  │                                        │       │ fan-in
  │ 11. finalVerdict arrives              │       ▼
  │ 12. VerdictCard renders               │   riskAssessment.ts
  │ 13. Stamp animation plays             │       │
  │                                        │   synthesize.ts → Gemini
  │                                        │   devilsAdvocate.ts → Gemini
  │                                        │   finalDecision.ts → Gemini
  │                                        │       │
  │ ◄── data: {"done": true}\n\n ──────────│   controller.close()
  │ 14. reader.read() → done: true        │
  │ 15. setIsRunning(false)               │
```

---

*This walkthrough is current as of the InvestIQ v0.1.0 build. All file paths are relative to
the project root (`investiq/`).*
