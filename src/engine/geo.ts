import { GeoPoint } from '../types/grid';

const EARTH_RADIUS_KM = 6371.0088;

export function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function toDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

/**
 * Great-circle Haversine distance in kilometers.
 */
export function haversineKm(a: GeoPoint, b: GeoPoint): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Total length in kilometers along an ordered polyline of GeoPoints.
 */
export function polylineLengthKm(points: GeoPoint[]): number {
  if (points.length < 2) return 0;
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += haversineKm(points[i - 1], points[i]);
  }
  return total;
}

/**
 * Web Mercator normalized coordinates [0..1] for exact Google Earth / OSM tile alignment.
 */
export function lngToNormX(lng: number): number {
  return (lng + 180) / 360;
}

export function latToNormY(lat: number): number {
  const clamped = Math.max(-85.0511, Math.min(85.0511, lat));
  const rad = toRad(clamped);
  return (1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2;
}

export function normXToLng(nx: number): number {
  return nx * 360 - 180;
}

export function normYToLat(ny: number): number {
  const n = Math.PI - 2 * Math.PI * ny;
  return toDeg(Math.atan(0.5 * (Math.exp(n) - Math.exp(-n))));
}

/**
 * Meters per pixel at a given latitude and continuous Web Mercator zoom.
 */
export function metersPerPixelAtLat(lat: number, zoom: number): number {
  return (156543.03392 * Math.cos(toRad(lat))) / Math.pow(2, zoom);
}

/**
 * Equirectangular projection relative to an origin coordinate (returns meters X, Y where +Y is North).
 */
export function projectToMeters(point: GeoPoint, origin: GeoPoint): { x: number; y: number } {
  const cosLat = Math.cos(toRad(origin.lat));
  const x = toRad(point.lng - origin.lng) * EARTH_RADIUS_KM * 1000 * cosLat;
  const y = toRad(point.lat - origin.lat) * EARTH_RADIUS_KM * 1000;
  return { x, y };
}

export function unprojectFromMeters(x: number, y: number, origin: GeoPoint): GeoPoint {
  const cosLat = Math.max(0.01, Math.cos(toRad(origin.lat)));
  const lat = origin.lat + toDeg(y / (EARTH_RADIUS_KM * 1000));
  const lng = origin.lng + toDeg(x / (EARTH_RADIUS_KM * 1000 * cosLat));
  return { lat, lng };
}

/**
 * Closest point on segment AB to point P (in planar meter space for local wind farm scale).
 */
export function closestPointOnSegment(
  p: GeoPoint,
  a: GeoPoint,
  b: GeoPoint,
  origin: GeoPoint
): { point: GeoPoint; distMeters: number; t: number } {
  const pm = projectToMeters(p, origin);
  const am = projectToMeters(a, origin);
  const bm = projectToMeters(b, origin);

  const dx = bm.x - am.x;
  const dy = bm.y - am.y;
  const lenSq = dx * dx + dy * dy;

  if (lenSq < 1e-6) {
    const dist = Math.hypot(pm.x - am.x, pm.y - am.y);
    return { point: { ...a }, distMeters: dist, t: 0 };
  }

  let t = ((pm.x - am.x) * dx + (pm.y - am.y) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));

  const cx = am.x + t * dx;
  const cy = am.y + t * dy;
  const distMeters = Math.hypot(pm.x - cx, pm.y - cy);
  return {
    point: unprojectFromMeters(cx, cy, origin),
    distMeters,
    t,
  };
}

export function bearingDeg(a: GeoPoint, b: GeoPoint): number {
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const dLng = toRad(b.lng - a.lng);
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

export function isValidCoordinate(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180 &&
    !(lat === 0 && lng === 0)
  );
}

/**
 * Generates a closed padded polygon enclosing a set of GeoPoints (e.g. Feeder WTGs).
 * - 1 point: 16-vertex smooth circle polygon
 * - 2 points: rounded stadium/capsule polygon
 * - 3+ points: convex hull expanded outward from centroid by marginMeters
 */
export function computeFeederZonePolygon(
  points: GeoPoint[],
  marginMeters = 220
): GeoPoint[] {
  if (points.length === 0) return [];
  const origin: GeoPoint = {
    lat: points.reduce((s, p) => s + p.lat, 0) / points.length,
    lng: points.reduce((s, p) => s + p.lng, 0) / points.length,
  };

  if (points.length === 1) {
    const out: GeoPoint[] = [];
    const steps = 16;
    for (let i = 0; i < steps; i++) {
      const ang = (2 * Math.PI * i) / steps;
      out.push(
        unprojectFromMeters(
          Math.cos(ang) * marginMeters,
          Math.sin(ang) * marginMeters,
          origin
        )
      );
    }
    return out;
  }

  const mPts = points.map((p) => projectToMeters(p, origin));

  if (points.length === 2) {
    const [a, b] = mPts;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const baseAngle = Math.atan2(dy, dx);
    const out: GeoPoint[] = [];
    const arcSteps = 8;
    // Semicircle around B
    for (let i = 0; i <= arcSteps; i++) {
      const ang = baseAngle - Math.PI / 2 + (Math.PI * i) / arcSteps;
      out.push(
        unprojectFromMeters(
          b.x + Math.cos(ang) * marginMeters,
          b.y + Math.sin(ang) * marginMeters,
          origin
        )
      );
    }
    // Semicircle around A
    for (let i = 0; i <= arcSteps; i++) {
      const ang = baseAngle + Math.PI / 2 + (Math.PI * i) / arcSteps;
      out.push(
        unprojectFromMeters(
          a.x + Math.cos(ang) * marginMeters,
          a.y + Math.sin(ang) * marginMeters,
          origin
        )
      );
    }
    return out;
  }

  // Andrew's monotone chain 2D convex hull
  const sorted = [...mPts].sort((p1, p2) =>
    p1.x !== p2.x ? p1.x - p2.x : p1.y - p2.y
  );
  const cross = (o: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }) =>
    (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

  const lower: { x: number; y: number }[] = [];
  for (const p of sorted) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) {
      lower.pop();
    }
    lower.push(p);
  }
  const upper: { x: number; y: number }[] = [];
  for (let i = sorted.length - 1; i >= 0; i--) {
    const p = sorted[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) {
      upper.pop();
    }
    upper.push(p);
  }
  const hull = lower.slice(0, -1).concat(upper.slice(0, -1));

  // Fallback for collinear 3+ points
  if (hull.length < 3) {
    return computeFeederZonePolygon([points[0], points[points.length - 1]], marginMeters);
  }

  const cx = hull.reduce((s, p) => s + p.x, 0) / hull.length;
  const cy = hull.reduce((s, p) => s + p.y, 0) / hull.length;

  return hull.map((p) => {
    const vx = p.x - cx;
    const vy = p.y - cy;
    const d = Math.hypot(vx, vy) || 1;
    return unprojectFromMeters(
      p.x + (vx / d) * marginMeters,
      p.y + (vy / d) * marginMeters,
      origin
    );
  });
}
