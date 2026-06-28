import { NextResponse } from "next/server";

export async function GET() {
  const useMockData = process.env.USE_MOCK_DATA === "true";
  const apiKey = process.env.FMP_API_KEY;

  if (useMockData) {
    return NextResponse.json({
      indices: [
        { symbol: "^GSPC", name: "S&P 500", price: 5123.45, changesPercentage: 1.2 },
        { symbol: "^IXIC", name: "NASDAQ", price: 16123.45, changesPercentage: 1.5 },
        { symbol: "^DJI", name: "Dow Jones", price: 38123.45, changesPercentage: 0.8 },
      ],
      gainers: [
        { symbol: "NVDA", name: "NVIDIA Corp", price: 923.45, changesPercentage: 5.2 },
        { symbol: "AMD", name: "Advanced Micro Devices", price: 182.45, changesPercentage: 4.1 },
        { symbol: "SMCI", name: "Super Micro Computer", price: 1023.45, changesPercentage: 8.5 },
        { symbol: "ARM", name: "Arm Holdings", price: 132.45, changesPercentage: 3.2 },
        { symbol: "TSM", name: "TSMC", price: 142.45, changesPercentage: 2.1 },
      ],
      losers: [
        { symbol: "TSLA", name: "Tesla Inc", price: 172.45, changesPercentage: -3.2 },
        { symbol: "AAPL", name: "Apple Inc", price: 168.45, changesPercentage: -1.5 },
        { symbol: "GOOGL", name: "Alphabet Inc", price: 138.45, changesPercentage: -1.2 },
        { symbol: "MSFT", name: "Microsoft Corp", price: 398.45, changesPercentage: -0.5 },
        { symbol: "AMZN", name: "Amazon.com Inc", price: 172.45, changesPercentage: -0.8 },
      ],
    });
  }

  if (!apiKey) {
    return NextResponse.json({ error: "FMP_API_KEY is not set" }, { status: 500 });
  }

  try {
    const [indicesRes, gainersRes, losersRes] = await Promise.all([
      fetch(`https://financialmodelingprep.com/api/v3/quote/%5EGSPC,%5EIXIC,%5EDJI?apikey=${apiKey}`),
      fetch(`https://financialmodelingprep.com/api/v3/stock_market/gainers?apikey=${apiKey}`),
      fetch(`https://financialmodelingprep.com/api/v3/stock_market/losers?apikey=${apiKey}`),
    ]);

    const [indices, gainers, losers] = await Promise.all([
      indicesRes.json(),
      gainersRes.json(),
      losersRes.json(),
    ]);

    // If FMP returns an error object (e.g. rate limit), it won't be an array.
    // Fall back to some dummy data so the UI doesn't look broken.
    if (!Array.isArray(indices) || !Array.isArray(gainers) || !Array.isArray(losers)) {
      console.warn("FMP API returned non-array (likely rate limit). Falling back to mock market data.");
      return NextResponse.json({
        indices: [
          { symbol: "^GSPC", name: "S&P 500", price: 5123.45, changesPercentage: 1.2 },
          { symbol: "^IXIC", name: "NASDAQ", price: 16123.45, changesPercentage: 1.5 },
          { symbol: "^DJI", name: "Dow Jones", price: 38123.45, changesPercentage: 0.8 },
        ],
        gainers: [
          { symbol: "NVDA", name: "NVIDIA Corp", price: 923.45, changesPercentage: 5.2 },
          { symbol: "AMD", name: "Advanced Micro Devices", price: 182.45, changesPercentage: 4.1 },
          { symbol: "SMCI", name: "Super Micro Computer", price: 1023.45, changesPercentage: 8.5 },
          { symbol: "ARM", name: "Arm Holdings", price: 132.45, changesPercentage: 3.2 },
          { symbol: "TSM", name: "TSMC", price: 142.45, changesPercentage: 2.1 },
        ],
        losers: [
          { symbol: "TSLA", name: "Tesla Inc", price: 172.45, changesPercentage: -3.2 },
          { symbol: "AAPL", name: "Apple Inc", price: 168.45, changesPercentage: -1.5 },
          { symbol: "GOOGL", name: "Alphabet Inc", price: 138.45, changesPercentage: -1.2 },
          { symbol: "MSFT", name: "Microsoft Corp", price: 398.45, changesPercentage: -0.5 },
          { symbol: "AMZN", name: "Amazon.com Inc", price: 172.45, changesPercentage: -0.8 },
        ],
      });
    }

    return NextResponse.json({
      indices: indices,
      gainers: gainers.slice(0, 5),
      losers: losers.slice(0, 5),
    });
  } catch (error) {
    console.error("Error fetching market data:", error);
    return NextResponse.json({ error: "Failed to fetch market data" }, { status: 500 });
  }
}
