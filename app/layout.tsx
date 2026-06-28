// app/layout.tsx
// Root layout — Server Component
// Sets up HTML skeleton, metadata, and global styles

import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "InvestIQ — AI Investment Research Agent",
  description:
    "AI-powered investment research agent. Enter any public company name and receive a structured INVEST or PASS decision backed by deterministic financial analysis and a multi-step LLM debate protocol.",
  keywords: ["investment research", "AI", "stock analysis", "Piotroski", "fundamental analysis"],
  openGraph: {
    title: "InvestIQ",
    description: "AI Investment Research Agent — INVEST or PASS in seconds",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
      </head>
      <body>
        {children}
      </body>
    </html>
  );
}
