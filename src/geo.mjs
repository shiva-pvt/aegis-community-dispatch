/**
 * Geospatial utilities for responder-to-incident proximity scoring.
 */

const EARTH_RADIUS_KM = 6371.0088;

function toRadians(degrees) {
  return (degrees * Math.PI) / 180;
}

/**
 * Validates latitude and longitude bounds.
 * @param {{ lat: number, lon: number }} point
 */
export function assertValidCoordinate(point, label = "coordinate") {
  if (
    !point ||
    typeof point.lat !== "number" ||
    typeof point.lon !== "number" ||
    Number.isNaN(point.lat) ||
    Number.isNaN(point.lon) ||
    point.lat < -90 ||
    point.lat > 90 ||
    point.lon < -180 ||
    point.lon > 180
  ) {
    throw new RangeError(`Invalid ${label}: expected { lat: [-90,90], lon: [-180,180] }`);
  }
}

/**
 * Computes great-circle Haversine distance in kilometers.
 * @param {{ lat: number, lon: number }} a
 * @param {{ lat: number, lon: number }} b
 * @returns {number}
 */
export function haversineKm(a, b) {
  assertValidCoordinate(a, "origin");
  assertValidCoordinate(b, "destination");

  const dLat = toRadians(b.lat - a.lat);
  const dLon = toRadians(b.lon - a.lon);
  const lat1 = toRadians(a.lat);
  const lat2 = toRadians(b.lat);

  const sinLat = Math.sin(dLat / 2);
  const sinLon = Math.sin(dLon / 2);
  const h = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLon * sinLon;
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  return Number((EARTH_RADIUS_KM * c).toFixed(3));
}

/**
 * Estimates travel ETA in whole minutes (minimum 1 minute for non-zero distance).
 */
export function estimateEtaMinutes(origin, destination, speedKmh = 35) {
  if (!Number.isFinite(speedKmh) || speedKmh <= 0) {
    throw new RangeError("speedKmh must be a positive finite number");
  }
  const km = haversineKm(origin, destination);
  if (km === 0) return 0;
  return Math.max(1, Math.ceil((km / speedKmh) * 60));
}
