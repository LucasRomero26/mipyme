// The results map works in degrees: a view is [west, south, east, north] and the SVG draws y = -latitude.
export type Bounds = readonly [west: number, south: number, east: number, north: number];
export type Size = { width: number; height: number };
export type Place = { latitude: number; longitude: number };

// The overview shows the mainland; the view may still move out to the San Andrés islands.
export const MAINLAND: Bounds = [-79.2, -4.4, -66.8, 12.6];
const COUNTRY: Bounds = [-81.9, -4.4, -66.8, 13.6];
const CLOSEST_SPAN = 0.45; // about 50 km across
const FURTHEST_ZOOM = 1.15; // relative to the whole country
const REGION_MIN_SPAN = 2.8;
const REGION_MARGIN = 1;

export function fitAspect([x0, y0, x1, y1]: Bounds, { width, height }: Size): Bounds {
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  let w = x1 - x0;
  let h = y1 - y0;
  if (w / h > width / height) h = (w * height) / width;
  else w = (h * width) / height;
  return [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2];
}

export function clampView([x0, y0, x1, y1]: Bounds, size: Size): Bounds {
  const full = fitAspect(MAINLAND, size);
  const widest = (full[2] - full[0]) * FURTHEST_ZOOM;
  const w = x1 - x0;
  const scale = w > widest ? widest / w : w < CLOSEST_SPAN ? CLOSEST_SPAN / w : 1;
  const half = [(w * scale) / 2, ((y1 - y0) * scale) / 2];
  const cx = Math.min(Math.max((x0 + x1) / 2, COUNTRY[0]), COUNTRY[2]);
  const cy = Math.min(Math.max((y0 + y1) / 2, COUNTRY[1]), COUNTRY[3]);
  return [cx - half[0], cy - half[1], cx + half[0], cy + half[1]];
}

export function regionBounds(places: Place[]): Bounds {
  if (!places.length) return MAINLAND;
  const lngs = places.map((p) => p.longitude);
  const lats = places.map((p) => p.latitude);
  const [x0, x1, y0, y1] = [Math.min(...lngs), Math.max(...lngs), Math.min(...lats), Math.max(...lats)];
  const span = Math.max(x1 - x0, y1 - y0, REGION_MIN_SPAN) + REGION_MARGIN;
  const [cx, cy] = [(x0 + x1) / 2, (y0 + y1) / 2];
  return [cx - span / 2, cy - span / 2, cx + span / 2, cy + span / 2];
}

export function degreesPerPixel(view: Bounds, size: Size): number {
  return (view[2] - view[0]) / (size.width || 1);
}

export function toPixels(view: Bounds, size: Size, { latitude, longitude }: Place): [x: number, y: number] {
  const unit = degreesPerPixel(view, size);
  return [(longitude - view[0]) / unit, (view[3] - latitude) / unit];
}

export function zoomAt(view: Bounds, size: Size, px: number, py: number, factor: number): Bounds {
  const unit = degreesPerPixel(view, size);
  const [mx, my] = [view[0] + px * unit, view[3] - py * unit];
  const [x0, y0, x1, y1] = view;
  return clampView([mx - (mx - x0) * factor, my - (my - y0) * factor, mx + (x1 - mx) * factor, my + (y1 - my) * factor], size);
}

export function panBy(view: Bounds, size: Size, dx: number, dy: number): Bounds {
  const unit = degreesPerPixel(view, size);
  const [x0, y0, x1, y1] = view;
  return clampView([x0 - dx * unit, y0 + dy * unit, x1 - dx * unit, y1 + dy * unit], size);
}
