/**
 * OpenStreetMap-based route lookup using the public OSRM demo endpoint.
 * The demo endpoint is best-effort and does not provide live traffic data.
 * No API key is embedded in the mobile application.
 */
export type RouteResult = {
  distanceKm: number;
  durationMin: number;
  polyline: { latitude: number; longitude: number }[];
};

const OSRM_ROUTE_URL = "https://router.project-osrm.org/route/v1/driving";
const ROUTE_TIMEOUT_MS = 12_000;

function validCoordinate(value: number, min: number, max: number): boolean {
  return Number.isFinite(value) && value >= min && value <= max;
}

export async function getRoute(
  fromLat: number,
  fromLng: number,
  toLat: number,
  toLng: number
): Promise<RouteResult | null> {
  if (
    !validCoordinate(fromLat, -90, 90) ||
    !validCoordinate(toLat, -90, 90) ||
    !validCoordinate(fromLng, -180, 180) ||
    !validCoordinate(toLng, -180, 180)
  ) return null;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), ROUTE_TIMEOUT_MS);

  try {
    const coordinates = `${fromLng},${fromLat};${toLng},${toLat}`;
    const url = `${OSRM_ROUTE_URL}/${coordinates}?overview=full&geometries=geojson&steps=false`;
    const response = await fetch(url, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });

    if (!response.ok) return null;
    const json: any = await response.json();
    const route = json?.routes?.[0];
    const points = route?.geometry?.coordinates;
    if (json?.code !== "Ok" || !Array.isArray(points) || points.length < 2) return null;

    const polyline = points
      .filter((point: unknown) => Array.isArray(point) && point.length >= 2)
      .map(([lng, lat]: [number, number]) => ({ latitude: lat, longitude: lng }))
      .filter((point: { latitude: number; longitude: number }) =>
        validCoordinate(point.latitude, -90, 90) && validCoordinate(point.longitude, -180, 180)
      );

    if (polyline.length < 2 || !Number.isFinite(route.distance) || !Number.isFinite(route.duration)) return null;

    return {
      distanceKm: route.distance / 1000,
      // OSRM returns a routing estimate, not live traffic-adjusted time.
      durationMin: Math.max(1, Math.round(route.duration / 60)),
      polyline,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}
