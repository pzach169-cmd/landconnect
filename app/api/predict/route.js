/**
 * FILE: /app/api/predict/route.js
 * Claude AI Prediction Engine — Server Side
 * ANTHROPIC_API_KEY never touches the browser.
 */

function fallbackPrediction(signals = {}) {
  const floodScore = Number(signals.floodScore || 50);
  const wetlandsScore = Number(signals.wetlandsScore || 50);
  const roadScore = Number(signals.roadScore || 40);
  const censusScore = Number(signals.censusScore || 45);
  const permitScore = Number(signals.permitScore || 42);

  const score = Math.round(
    floodScore * 0.22 +
    wetlandsScore * 0.22 +
    roadScore * 0.18 +
    censusScore * 0.20 +
    permitScore * 0.18
  );

  return {
    score,
    confidence: "Medium",
    summary: `Parcel in ${signals.state || "the selected market"}: flood zone ${signals.floodZone || "unknown"}, ${signals.hasWetlands ? "wetlands present" : "no wetlands detected"}, and ${signals.roadCount || 0} nearby road projects. This is a fallback score because Claude did not return a usable response.`,
    recommendation: score >= 75
      ? "Strong development signal — recommend pursuing this parcel after manual due diligence."
      : score >= 55
      ? "Moderate signal — monitor and verify zoning, access, utilities, flood, and wetlands."
      : "Low signal — consider alternative parcels unless the buyer specifically wants this area.",
    keySignals: [
      `Flood Zone: ${signals.floodZone || "Unknown"}`,
      `Wetlands: ${signals.hasWetlands ? "Detected" : "None detected"}`,
      `Road Projects: ${signals.roadCount || 0}`,
    ],
    riskFactors: [
      signals.hasWetlands ? "Wetlands may restrict development" : "No wetland risk detected by the API",
      signals.inSFHA ? "Inside Special Flood Hazard Area" : "Outside mapped Special Flood Hazard Area",
    ],
    marketContext: `${signals.city || signals.county || "Local"}, ${signals.state || "US"} land market signal based on available public data.`,
  };
}

function extractJson(text = "") {
  const cleaned = text.replace(/```json|```/g, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");

  if (start === -1 || end === -1 || end <= start) {
    throw new Error("Claude did not return JSON");
  }

  return JSON.parse(cleaned.slice(start, end + 1));
}

export async function POST(req) {
  try {
    const { signals } = await req.json();

    if (!process.env.ANTHROPIC_API_KEY) {
      return Response.json(fallbackPrediction(signals));
    }

    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": process.env.ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-sonnet-4-20250514",
        max_tokens: 700,
        messages: [
          {
            role: "user",
            content: `You are LANDCONNECT, a national land development prediction AI.

Analyze this parcel and predict development likelihood in the next 24 months.

REAL PARCEL DATA:
Address: ${signals.address}
State: ${signals.state} (${signals.stateCode})
County: ${signals.county}
City: ${signals.city}

SIGNALS:
- FEMA Flood Zone: ${signals.floodZone}
- In SFHA: ${signals.inSFHA}
- Wetlands: ${signals.hasWetlands ? signals.wetlandType + " detected" : "None detected"}
- Parcel Vacant: ${signals.isVacant}
- Land Use: ${signals.landUse}
- Acreage: ${signals.acreage}
- Land Value: ${signals.landValue}
- Zoning: ${signals.zoning}
- Nearby Road Projects (2mi): ${signals.roadCount}
- Permit Activity: ${signals.permitCount}
- Census Population (zip): ${Number(signals.population || 0).toLocaleString()}
- Housing Units (zip): ${Number(signals.housingUnits || 0).toLocaleString()}
- Census Score: ${signals.censusScore}/100

Return ONLY valid JSON. No markdown. No commentary.
{
  "score": <0-100>,
  "confidence": "<Low|Medium|High>",
  "summary": "<2 specific sentences about this parcel>",
  "recommendation": "<1 clear action sentence>",
  "keySignals": ["<signal 1>", "<signal 2>", "<signal 3>"],
  "riskFactors": ["<risk 1>", "<risk 2>"],
  "marketContext": "<1 sentence about this state/region land market>"
}`,
          },
        ],
      }),
    });

    if (!response.ok) {
      return Response.json(fallbackPrediction(signals));
    }

    const data = await response.json();
    const text = data?.content?.[0]?.text || "";
    const parsed = extractJson(text);

    return Response.json(parsed);
  } catch (error) {
    return Response.json(
      {
        error: "Prediction failed",
        details: error.message,
      },
      { status: 500 }
    );
  }
}
