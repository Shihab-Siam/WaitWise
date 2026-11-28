// mobile/src/services/routing.ts

const ORS_API_KEY = "eyJvcmciOiI1YjNjZTM1OTc4NTExMTAwMDFjZjYyNDgiLCJpZCI6IjAzZWFjYWNhM2MxYTQyN2E5NGY4YTEwNDI4NzA5NWQ1IiwiaCI6Im11cm11cjY0In0=";

export type RouteResult = {
  distanceKm: number;
  durationMin: number;
  polyline: { latitude: number; longitude: number }[];
};

async function fetchRoute(
  fromLat: number,
  fromLng: number,
  toLat: number,
  toLng: number,
  profile: "driving-car" | "foot-walking"
): Promise<RouteResult | null> {
  try {
    // CORRECTED URL: Includes '/openrouteservice/'
    const url = `https://api.heigit.org/openrouteservice/v2/directions/${profile}/geojson`;
    
    const res = await fetch(url, {
      method: "POST",
      headers: {
        // API key is sent directly, without 'Bearer '
        Authorization: ORS_API_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        coordinates: [
          [fromLng, fromLat], // Must be [longitude, latitude]
          [toLng, toLat],
        ],
      }),
    });

    const text = await res.text();
    
    // Catch HTML error pages (like the '410 Gone' you saw)
    if (text.startsWith("<")) {
      console.log("[route] Server returned HTML. The API URL might still be incorrect.");
      return null;
    }

    const json = JSON.parse(text);

    if (!json.features || json.features.length === 0) {
      console.log("[route] no features", json.error?.message || "Unknown error");
      return null;
    }

    const feature = json.features[0];
    const summary = feature.properties.summary;

    const polyline = feature.geometry.coordinates.map(
      ([lng, lat]: [number, number]) => ({ latitude: lat, longitude: lng })
    );

    const TRAFFIC_FACTOR = profile === "driving-car" ? 3.5 : 1;
    const rawMinutes = summary.duration / 60;
    const adjustedMinutes = Math.round(rawMinutes * TRAFFIC_FACTOR);

    return {
      distanceKm: summary.distance / 1000,
      durationMin: adjustedMinutes,
      polyline,
    };
  } catch (err) {
    console.log("[route] err", err);
    return null;
  }
}

export async function getRoute(
  fromLat: number,
  fromLng: number,
  toLat: number,
  toLng: number,
  mode: "driving" | "foot" = "driving"
): Promise<RouteResult | null> {
  const profile = mode === "foot" ? "foot-walking" : "driving-car";
  return fetchRoute(fromLat, fromLng, toLat, toLng, profile);
}
