// lib/agent/graph.ts
// LangGraph StateGraph — 10-node investment research pipeline
//
// IMPORTANT: LangGraph prohibits node names from matching state field names.
// Conflicts resolved:
//   - "valuation" → "valuationAnalysis" (state has field: valuation)
//   - "finalDecision" → "finalVerdict" (state has field: finalDecision)
//   - "news" is a state field but no node is named "news" ✓
//   - "risk" is a state field; "riskAssessment" is fine ✓
//   - "quant" is a state field; "quantAnalysis" is fine ✓
//   - "qualitative" is a state field; "fetchQualitative" is fine ✓

import { StateGraph, START, END } from "@langchain/langgraph";
import { AgentAnnotation } from "./state";

import { resolveCompany } from "./nodes/resolveCompany";
import { fetchFundamentals } from "./nodes/fetchFundamentals";
import { fetchNewsSentiment } from "./nodes/fetchNewsSentiment";
import { fetchQualitative } from "./nodes/fetchQualitative";
import { quantAnalysis } from "./nodes/quantAnalysis";
import { valuation } from "./nodes/valuation";
import { riskAssessment } from "./nodes/riskAssessment";
import { synthesize } from "./nodes/synthesize";
import { devilsAdvocate } from "./nodes/devilsAdvocate";
import { finalDecision } from "./nodes/finalDecision";

const builder = new StateGraph(AgentAnnotation)
  .addNode("resolveCompany", resolveCompany)
  .addNode("fetchFundamentals", fetchFundamentals)
  .addNode("fetchNewsSentiment", fetchNewsSentiment)
  .addNode("fetchQualitative", fetchQualitative)
  .addNode("quantAnalysis", quantAnalysis)
  // "valuationAnalysis" (not "valuation") — avoids conflict with state field "valuation"
  .addNode("valuationAnalysis", valuation)
  .addNode("riskAssessment", riskAssessment)
  .addNode("synthesize", synthesize)
  .addNode("devilsAdvocate", devilsAdvocate)
  // "finalVerdict" (not "finalDecision") — avoids conflict with state field "finalDecision"
  .addNode("finalVerdict", finalDecision)
  // ── Edges ──
  .addEdge(START, "resolveCompany")
  .addEdge("resolveCompany", "fetchFundamentals")
  .addEdge("resolveCompany", "fetchNewsSentiment")
  .addEdge("resolveCompany", "fetchQualitative")
  .addEdge("fetchFundamentals", "quantAnalysis")
  .addEdge("fetchFundamentals", "valuationAnalysis")
  .addEdge("quantAnalysis", "riskAssessment")
  .addEdge("valuationAnalysis", "riskAssessment")
  .addEdge("fetchNewsSentiment", "riskAssessment")
  .addEdge("fetchQualitative", "riskAssessment")
  .addEdge("riskAssessment", "synthesize")
  .addEdge("synthesize", "devilsAdvocate")
  .addEdge("devilsAdvocate", "finalVerdict")
  .addEdge("finalVerdict", END);

export const investiqGraph = builder.compile();
