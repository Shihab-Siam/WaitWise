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
    const url = `https://api.openrouteservice.org/v2/directions/${profile}/geojson`;
    const res = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: ORS_API_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        coordinates: [
          [fromLng, fromLat],
          [toLng, toLat],
        ],
      }),
    });

    const json = await res.json();

    if (!json.features || json.features.length === 0) {
      console.log("[route] no features", json.error?.message || JSON.stringify(json));
      return null;
    }

    const feature = json.features[0];
    const summary = feature.properties.summary;

    const polyline = feature.geometry.coordinates.map(
      ([lng, lat]: [number, number]) => ({ latitude: lat, longitude: lng })
    );

	// Bangladesh city traffic factor (Chittagong/Dhaka)
	// ORS gives free-flow time; real traffic is ~3.5x slower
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
