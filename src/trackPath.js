import * as THREE from 'three';

export const SPACING = 2; // metres between samples
export const DEFAULT_HALF_WIDTH = 8;
export const SHOULDER = 3;

/**
 * Turns a track definition into evenly spaced samples along a closed spline.
 * Each sample: x,y,z position, tx,tz horizontal unit tangent, rx,rz right vector,
 * d = distance from the start line, curv = signed curvature (1/m).
 */
export function buildPath(def) {
  let pts = def.pts.map(([x, y, z]) => new THREE.Vector3(x, y, z));
  const minY = Math.min(...pts.map((p) => p.y));
  pts.forEach((p) => (p.y -= minY));
  const curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal');
  const approxLen = curve.getLength();
  const n = Math.max(100, Math.round(approxLen / SPACING));
  const raw = curve.getSpacedPoints(n).slice(0, n);

  const samples = raw.map((p) => ({ x: p.x, y: p.y, z: p.z, tx: 0, tz: 0, rx: 0, rz: 0, d: 0, curv: 0, grade: 0 }));
  computeFrames(samples);

  // Pick the straightest spot as the start line (unless overridden)
  let start = def.startIndex;
  if (start === undefined) {
    let best = Infinity;
    const win = Math.round(50 / SPACING);
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (let k = -win; k <= win * 2; k++) s += Math.abs(samples[(i + k + n) % n].curv) + Math.abs(samples[(i + k + n) % n].grade) * 0.05;
      if (s < best) { best = s; start = i; }
    }
    start = (start + win) % n; // grid sits on the straight before the line
  }
  const ordered = [];
  for (let i = 0; i < n; i++) ordered.push(samples[(i + start) % n]);
  let d = 0;
  for (let i = 0; i < n; i++) {
    ordered[i].d = d;
    const a = ordered[i], b = ordered[(i + 1) % n];
    d += Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
  }
  return { samples: ordered, length: d, n, halfWidth: def.width ?? DEFAULT_HALF_WIDTH, shoulder: SHOULDER };
}

function computeFrames(s) {
  const n = s.length;
  for (let i = 0; i < n; i++) {
    const a = s[(i - 1 + n) % n], b = s[(i + 1) % n];
    let tx = b.x - a.x, tz = b.z - a.z;
    const l = Math.hypot(tx, tz) || 1;
    tx /= l; tz /= l;
    s[i].tx = tx; s[i].tz = tz;
    s[i].rx = -tz; s[i].rz = tx;
    s[i].grade = (b.y - a.y) / (l || 1);
  }
  for (let i = 0; i < n; i++) {
    const a = s[(i - 2 + n) % n], b = s[(i + 2) % n];
    const ang = Math.atan2(a.tx * b.tz - a.tz * b.tx, a.tx * b.tx + a.tz * b.tz);
    s[i].curv = ang / (4 * SPACING); // + = turning toward... sign only used for racing line
  }
}

/** Sanity checks used by tools/validate.mjs */
export function validatePath(path) {
  const { samples, n } = path;
  const W = path.halfWidth + path.shoulder;
  let minRadius = Infinity, minGap = Infinity, gapAt = null;
  for (let i = 0; i < n; i++) {
    const r = 1 / Math.max(1e-6, Math.abs(samples[i].curv));
    if (r < minRadius) minRadius = r;
  }
  const skip = Math.round(80 / SPACING);
  for (let i = 0; i < n; i += 2) {
    for (let j = i + skip; j < n; j += 2) {
      if (n - (j - i) < skip) continue;
      const a = samples[i], b = samples[j];
      if (Math.abs(a.y - b.y) > 5) continue;
      const g = Math.hypot(a.x - b.x, a.z - b.z) - 2 * W - Math.max(a.y, b.y);
      if (g < minGap) { minGap = g; gapAt = [i, j]; }
    }
  }
  return { length: path.length, minRadius, minGap, gapAt };
}
