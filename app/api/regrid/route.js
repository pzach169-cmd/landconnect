/**
 * FILE: /app/api/regrid/route.js
 * Regrid Parcel Data — Server Side
 * REGRID_API_TOKEN never touches the browser.
 */

export async function POST(req) {
  try {
    const { lat, lng } = await req.json();

    if (lat == null || lng == null) {
      return Response.json(
        { error: "Missing latitude or longitude" },
        { status: 400 }
      );
    }

    const token = process.env.REGRID_API_TOKEN;

    if (!token) {
      return Response.json({
        parcelId: "Regrid token missing",
        ownerName: "Regrid token missing",
        address: "N/A",
        landUse: "N/A",
        landValue: "N/A",
        totalValue: "N/A",
        acreage: "N/A",
        buildingCount: 0,
        isVacant: true,
        yearBuilt: "N/A",
        zoning: "N/A",
        source: "Missing REGRID_API_TOKEN",
      });
    }

    const url = new URL("https://app.regrid.com/api/v1/parcel.json");
    url.searchParams.set("lat", String(lat));
    url.searchParams.set("lon", String(lng));
    url.searchParams.set("token", token);
    url.searchParams.set("return_custom", "true");

    const res = await fetch(url.toString());

    if (!res.ok) {
      throw new Error(`Regrid request failed with status ${res.status}`);
    }

    const data = await res.json();

    if (!data?.results?.length) {
      return Response.json({
        parcelId: "No parcel found",
        ownerName: "N/A",
        address: "N/A",
        landUse: "N/A",
        landValue: "N/A",
        totalValue: "N/A",
        acreage: "N/A",
        buildingCount: 0,
        isVacant: true,
        yearBuilt: "N/A",
        zoning: "N/A",
        source: "Regrid live — no parcel result",
      });
    }

    const p = data.results[0].properties || {};
    const buildingCount = Number(p.bldgnum || 0);

    return Response.json({
      parcelId: p.parcelnumb || "N/A",
      ownerName: p.owner || "N/A",
      address: p.mailadd || "N/A",
      landUse: p.usedesc || "N/A",
      landValue: p.landval ? `$${Number(p.landval).toLocaleString()}` : "N/A",
      totalValue: p.parval ? `$${Number(p.parval).toLocaleString()}` : "N/A",
      acreage: p.gisacre ? `${parseFloat(p.gisacre).toFixed(2)} acres` : "N/A",
      buildingCount,
      isVacant: buildingCount === 0,
      yearBuilt: p.yrbuilt || "N/A",
      zoning: p.zoning || "N/A",
      source: "Regrid live",
    });
  } catch (error) {
    return Response.json(
      {
        error: "Failed to fetch Regrid parcel data",
        details: error.message,
      },
      { status: 500 }
    );
  }
}
