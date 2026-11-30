import Mapbox from "@rnmapbox/maps";

/**
 * Mapbox on both phones, the same light style as www.famcircle.in.
 * The public token is enough: Mapbox no longer needs a secret download token to build.
 */
export const MAPBOX_TOKEN = process.env.EXPO_PUBLIC_MAPBOX_TOKEN ?? "";
Mapbox.setAccessToken(MAPBOX_TOKEN).catch(() => {});
Mapbox.setTelemetryEnabled(false);

export const STYLE = "mapbox://styles/mapbox/light-v11";

/** A place's radius as a polygon, for the dashed ring on the map. */
export function ring(lat: number, lng: number, r: number) {
  const pts: [number, number][] = [];
  for (let i = 0; i <= 48; i++) {
    const a = (i / 48) * 2 * Math.PI;
    pts.push([lng + (r / (111_320 * Math.cos((lat * Math.PI) / 180))) * Math.cos(a), lat + (r / 110_540) * Math.sin(a)]);
  }
  return pts;
}

export { Mapbox };
