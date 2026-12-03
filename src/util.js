import * as THREE from 'three';

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));
export const wrapAngle = (a) => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};

// Small deterministic RNG (mulberry32)
export function makeRng(seed) {
  let s = seed >>> 0;
  const rng = () => {
    s |= 0; s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  rng.range = (a, b) => a + (b - a) * rng();
  rng.int = (a, b) => Math.floor(a + (b - a + 1) * rng());
  rng.pick = (arr) => arr[Math.floor(rng() * arr.length)];
  return rng;
}

export function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export function formatTime(t) {
  if (!isFinite(t)) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

export function ordinal(n) {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

/**
 * Collects many small geometries (with a transform + flat colour each) and
 * merges them into a single vertex-coloured BufferGeometry: one draw call
 * for hundreds of scenery props.
 */
export class GeoBucket {
  constructor() { this.parts = []; this.count = 0; }
  add(geo, matrix, color) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.applyMatrix4(matrix);
    const c = color instanceof THREE.Color ? color : new THREE.Color(color);
    this.parts.push({ g, c });
    this.count += g.attributes.position.count;
    return this;
  }
  build() {
    if (!this.parts.length) return null;
    const pos = new Float32Array(this.count * 3);
    const nor = new Float32Array(this.count * 3);
    const col = new Float32Array(this.count * 3);
    let o = 0;
    for (const { g, c } of this.parts) {
      const p = g.attributes.position.array;
      if (!g.attributes.normal) g.computeVertexNormals();
      const n = g.attributes.normal.array;
      pos.set(p, o * 3);
      nor.set(n, o * 3);
      const cnt = g.attributes.position.count;
      for (let i = 0; i < cnt; i++) {
        col[(o + i) * 3] = c.r; col[(o + i) * 3 + 1] = c.g; col[(o + i) * 3 + 2] = c.b;
      }
      o += cnt;
      g.dispose();
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    out.setAttribute('color', new THREE.BufferAttribute(col, 3));
    out.computeBoundingSphere();
    this.parts = []; this.count = 0;
    return out;
  }
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();
export function trs(x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  _e.set(rx, ry, rz);
  _q.setFromEuler(_e);
  _s.set(sx, sy, sz);
  _p.set(x, y, z);
  return _m.clone().compose(_p, _q, _s);
}

// ---------- Canvas textures ----------
export function canvasTexture(w, h, draw, { repeat = false, anisotropy = 8 } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  draw(ctx, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = anisotropy;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  return t;
}

export function noiseFill(ctx, w, h, base, amount, count = 4000, size = 2, rng = Math.random) {
  ctx.fillStyle = base; ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < count; i++) {
    const v = (rng() - 0.5) * amount;
    ctx.fillStyle = v > 0 ? `rgba(255,255,255,${v})` : `rgba(0,0,0,${-v})`;
    ctx.fillRect(rng() * w, rng() * h, size, size);
  }
}

export function shade(hex, f) {
  const c = new THREE.Color(hex);
  if (f >= 0) c.lerp(new THREE.Color(0xffffff), f); else c.multiplyScalar(1 + f);
  return c;
}

export function cssColor(hex) {
  return '#' + new THREE.Color(hex).getHexString();
}

/** GeoBucket split into square tiles so off-screen scenery can be frustum culled. */
export class TiledBucket {
  constructor(size = 160) { this.size = size; this.tiles = new Map(); }
  add(geo, matrix, color) {
    const e = matrix.elements;
    const key = `${Math.floor(e[12] / this.size)},${Math.floor(e[14] / this.size)}`;
    let b = this.tiles.get(key);
    if (!b) { b = new GeoBucket(); this.tiles.set(key, b); }
    b.add(geo, matrix, color);
    return this;
  }
  build() { return [...this.tiles.values()].map((b) => b.build()).filter(Boolean); }
}
