import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Allow LangChain's server-side packages to be bundled correctly
  // These use Node.js APIs and should not be included in the client bundle
  serverExternalPackages: [
    "@langchain/google-genai",
    "@langchain/langgraph",
    "@langchain/core",
  ],
};

export default nextConfig;
