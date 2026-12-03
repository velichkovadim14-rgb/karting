import * as THREE from 'three';
import { trs, shade } from './util.js';

// Shared low-poly unit geometries
const G = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 8),
  cyl6: new THREE.CylinderGeometry(0.5, 0.5, 1, 6),
  cylHi: new THREE.CylinderGeometry(0.5, 0.5, 1, 16),
  taper: new THREE.CylinderGeometry(0.35, 0.5, 1, 8),
  cone: new THREE.ConeGeometry(0.5, 1, 8),
  cone4: new THREE.ConeGeometry(0.5, 1, 4),
  sphere: new THREE.SphereGeometry(0.5, 10, 7),
  ico: new THREE.IcosahedronGeometry(0.5, 0),
  ico1: new THREE.IcosahedronGeometry(0.5, 1),
  oct: new THREE.OctahedronGeometry(0.5, 0),
  dodec: new THREE.DodecahedronGeometry(0.5, 0),
  disc: new THREE.CircleGeometry(0.5, 16).rotateX(-Math.PI / 2),
  torus: new THREE.TorusGeometry(0.5, 0.12, 6, 16),
  halfTorus: new THREE.TorusGeometry(0.5, 0.15, 6, 10, Math.PI),
  hemi: new THREE.SphereGeometry(0.5, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2),
};

// radius = rough footprint used for clearance from the track
export const PROPS = {
  tree: { r: 3, build(B, x, y, z, rng) {
    const s = rng.range(0.8, 1.4);
    B.lit.add(G.cyl, trs(x, y + 1.3 * s, z, 0, 0, 0, 0.5 * s, 2.6 * s, 0.5 * s), 0x7a5230);
    const g = rng.pick([0x3f9a3a, 0x4caf50, 0x2e8b3a, 0x5cbf4a]);
    B.lit.add(G.ico1, trs(x, y + 3.6 * s, z, rng() * 3, rng() * 3, 0, 4 * s), g);
    if (rng() < 0.5) B.lit.add(G.ico1, trs(x + 0.9 * s, y + 4.6 * s, z + 0.4 * s, 0, rng() * 3, 0, 2.6 * s), shade(g, 0.12));
  } },
  autumnTree: { r: 3, build(B, x, y, z, rng) {
    const s = rng.range(0.8, 1.4);
    B.lit.add(G.cyl, trs(x, y + 1.3 * s, z, 0, 0, 0, 0.5 * s, 2.6 * s, 0.5 * s), 0x6a4224);
    const g = rng.pick([0xe8662b, 0xd8342b, 0xf2b632, 0xc4501e, 0xe89a2b]);
    B.lit.add(G.ico1, trs(x, y + 3.6 * s, z, rng() * 3, rng() * 3, 0, 4.2 * s), g);
    B.lit.add(G.ico1, trs(x - 0.8 * s, y + 4.7 * s, z - 0.3 * s, 0, rng() * 3, 0, 2.6 * s), shade(g, 0.15));
  } },
  pine: { r: 2.5, build(B, x, y, z, rng) {
    const s = rng.range(0.9, 1.7);
    B.lit.add(G.cyl, trs(x, y + 1 * s, z, 0, 0, 0, 0.5 * s, 2 * s, 0.5 * s), 0x5a3a20);
    const g = rng.pick([0x1f6a35, 0x2a7a3a, 0x1a5a2f]);
    for (let i = 0; i < 3; i++) B.lit.add(G.cone, trs(x, y + (2.4 + i * 1.6) * s, z, 0, rng() * 3, 0, (4 - i * 1.0) * s, 2.8 * s, (4 - i * 1.0) * s), shade(g, i * 0.05));
  } },
  snowPine: { r: 2.5, build(B, x, y, z, rng) {
    const s = rng.range(0.9, 1.8);
    B.lit.add(G.cyl, trs(x, y + 1 * s, z, 0, 0, 0, 0.5 * s, 2 * s, 0.5 * s), 0x5a3a20);
    for (let i = 0; i < 3; i++) {
      const w = (4 - i * 1.0) * s;
      B.lit.add(G.cone, trs(x, y + (2.4 + i * 1.6) * s, z, 0, 0, 0, w, 2.8 * s, w), 0x2a5a45);
      B.lit.add(G.cone, trs(x, y + (2.9 + i * 1.6) * s, z, 0, 0, 0, w * 0.6, 1.8 * s, w * 0.6), 0xf4f8ff);
    }
  } },
  bush: { r: 1.5, build(B, x, y, z, rng) {
    const g = rng.pick([0x3f9a3a, 0x4caf50, 0x5a8a2a, 0x2e7a35]);
    for (let i = 0; i < 3; i++) B.lit.add(G.ico, trs(x + rng.range(-1, 1), y + 0.5, z + rng.range(-1, 1), rng(), rng(), 0, rng.range(1.2, 2)), shade(g, rng.range(-0.1, 0.1)));
  } },
  flower: { r: 1, build(B, x, y, z, rng) {
    const c = rng.pick([0xff5a8a, 0xffd23f, 0xffffff, 0xb57bff, 0xff7a3a]);
    for (let i = 0; i < 6; i++) {
      const fx = x + rng.range(-1.5, 1.5), fz = z + rng.range(-1.5, 1.5);
      B.lit.add(G.cyl, trs(fx, y + 0.25, fz, 0, 0, 0, 0.06, 0.5, 0.06), 0x3a8a2a);
      B.lit.add(G.sphere, trs(fx, y + 0.55, fz, 0, 0, 0, 0.3), c);
    }
  } },
  rock: { r: 2, build(B, x, y, z, rng, theme) {
    const s = rng.range(0.8, 3);
    const base = theme.rock ?? (theme.space ? 0x9a9aa0 : 0x8a8a85);
    B.lit.add(G.dodec, trs(x, y + s * 0.3, z, rng() * 3, rng() * 3, rng() * 3, s * rng.range(1, 1.6), s, s * rng.range(1, 1.4)), shade(base, rng.range(-0.2, 0.1)));
  } },
  house: { r: 6, build(B, x, y, z, rng) {
    const w = rng.range(5, 8), d = rng.range(5, 7), h = rng.range(3, 5), ry = rng() * Math.PI;
    B.lit.add(G.box, trs(x, y + h / 2, z, 0, ry, 0, w, h, d), rng.pick([0xfff2d6, 0xf2e2c2, 0xe8d8ff, 0xd6f0ff]));
    B.lit.add(G.cone4, trs(x, y + h + 1.5, z, 0, ry + Math.PI / 4, 0, Math.max(w, d) * 1.45, 3, Math.max(w, d) * 1.45), rng.pick([0xc4402b, 0x3a5a9a, 0x6a4a3a]));
  } },
  windmill: { r: 6, build(B, x, y, z, rng) {
    B.lit.add(G.taper, trs(x, y + 7, z, 0, 0, 0, 4, 14, 4), 0xf2eee6);
    B.lit.add(G.cone, trs(x, y + 15, z, 0, 0, 0, 4.4, 3, 4.4), 0xa03a2b);
    const ry = rng() * Math.PI * 2;
    for (let i = 0; i < 4; i++) B.lit.add(G.box, trs(x + Math.sin(ry) * 2.3, y + 13, z + Math.cos(ry) * 2.3, 0, ry, i * Math.PI / 2 + 0.3, 0.8, 11, 0.2).multiply(trs(0, 5.5, 0)), 0xfff8ee);
  } },
  cactus: { r: 1.5, build(B, x, y, z, rng) {
    const h = rng.range(3, 6), g = rng.pick([0x3f8a3a, 0x4f9a40, 0x2f7a3a]);
    B.lit.add(G.cyl, trs(x, y + h / 2, z, 0, 0, 0, 0.9, h, 0.9), g);
    B.lit.add(G.sphere, trs(x, y + h, z, 0, 0, 0, 0.9), g);
    const ry = rng() * Math.PI;
    for (const side of [-1, 1]) {
      if (rng() < 0.3) continue;
      const ah = h * rng.range(0.35, 0.6);
      const ox = Math.cos(ry) * side, oz = Math.sin(ry) * side;
      B.lit.add(G.cyl, trs(x + ox * 0.9, y + ah, z + oz * 0.9, 0, -ry, Math.PI / 2, 0.6, 1.2, 0.6), g);
      B.lit.add(G.cyl, trs(x + ox * 1.5, y + ah + 0.9, z + oz * 1.5, 0, 0, 0, 0.6, 1.8, 0.6), g);
      B.lit.add(G.sphere, trs(x + ox * 1.5, y + ah + 1.8, z + oz * 1.5, 0, 0, 0, 0.6), g);
    }
  } },
  mesa: { r: 26, big: true, build(B, x, y, z, rng, theme) {
    const r = rng.range(12, 26), h = rng.range(18, 45);
    const base = theme.id === 'canyon' ? 0xb4502a : 0xc98a50;
    B.lit.add(G.cyl6, trs(x, y + h * 0.3, z, 0, rng() * 3, 0, r * 2.1, h * 0.6, r * 2.1), shade(base, -0.1));
    B.lit.add(G.cyl6, trs(x, y + h * 0.75, z, 0, rng() * 3, 0, r * 1.8, h * 0.5, r * 1.8), base);
    B.lit.add(G.cyl6, trs(x, y + h * 1.02, z, 0, rng() * 3, 0, r * 1.75, h * 0.06, r * 1.75), shade(base, 0.15));
  } },
  skull: { r: 1, build(B, x, y, z, rng) {
    B.lit.add(G.dodec, trs(x, y + 0.4, z, rng(), rng(), 0, 1.2, 0.9, 1.1), 0xf2ecd8);
  } },
  palm: { r: 3, build(B, x, y, z, rng) {
    const segs = 6, lean = rng.range(0.1, 0.35), dir = rng() * Math.PI * 2;
    let px = x, py = y, pz = z;
    for (let i = 0; i < segs; i++) {
      const a = lean * (i / segs) * 1.6;
      const nx = px + Math.cos(dir) * Math.sin(a) * 1.3, nz = pz + Math.sin(dir) * Math.sin(a) * 1.3, ny = py + Math.cos(a) * 1.3;
      B.lit.add(G.cyl, trs((px + nx) / 2, (py + ny) / 2, (pz + nz) / 2, Math.sin(dir) * a, 0, -Math.cos(dir) * a, 0.55 - i * 0.03, 1.35, 0.55 - i * 0.03), i % 2 ? 0x9a7040 : 0x8a6035);
      px = nx; py = ny; pz = nz;
    }
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + rng();
      const m = trs(px, py, pz, 0, a, 0).multiply(trs(0, 0, 0, 0.55, 0, 0)).multiply(trs(0, 0, 1.6, 0, 0, 0, 0.9, 0.12, 3.6));
      B.lit.add(G.box, m, rng.pick([0x2f9a3a, 0x3faf45, 0x268a30]));
    }
    if (rng() < 0.6) for (let i = 0; i < 3; i++) B.lit.add(G.sphere, trs(px + rng.range(-0.4, 0.4), py - 0.4, pz + rng.range(-0.4, 0.4), 0, 0, 0, 0.5), 0x5a3a1a);
  } },
  umbrella: { r: 2.5, build(B, x, y, z, rng) {
    B.lit.add(G.cyl, trs(x, y + 1.4, z, 0.1, 0, 0, 0.1, 2.8, 0.1), 0xeeeeee);
    const c = rng.pick([0xff3355, 0x2fa6ff, 0xffd23f, 0x4fe3b5, 0xff7a3a]);
    B.lit.add(G.cone, trs(x, y + 2.9, z, 0.1, 0, 0, 4, 1, 4), c);
    B.lit.add(G.box, trs(x + 1.5, y + 0.05, z, 0, rng() * 3, 0, 1.2, 0.08, 2.2), shade(c, 0.4));
  } },
  hut: { r: 5, build(B, x, y, z, rng) {
    const ry = rng() * 3;
    B.lit.add(G.box, trs(x, y + 1.5, z, 0, ry, 0, 5, 3, 5), 0xc9a26b);
    B.lit.add(G.cone4, trs(x, y + 4, z, 0, ry + Math.PI / 4, 0, 8.5, 2.5, 8.5), 0xe0c070);
  } },
  pumpkin: { r: 1.2, build(B, x, y, z, rng) {
    const s = rng.range(0.8, 1.6);
    B.lit.add(G.ico1, trs(x, y + 0.5 * s, z, 0, rng() * 3, 0, 1.6 * s, 1.1 * s, 1.6 * s), 0xf27a1a);
    B.lit.add(G.cyl, trs(x, y + 1.15 * s, z, 0, 0, 0.2, 0.15 * s, 0.4 * s, 0.15 * s), 0x4a6a1a);
  } },
  snowman: { r: 1.5, build(B, x, y, z, rng) {
    B.lit.add(G.sphere, trs(x, y + 0.9, z, 0, 0, 0, 2), 0xffffff);
    B.lit.add(G.sphere, trs(x, y + 2.3, z, 0, 0, 0, 1.4), 0xffffff);
    B.lit.add(G.sphere, trs(x, y + 3.3, z, 0, 0, 0, 1), 0xffffff);
    const ry = rng() * 6;
    B.lit.add(G.cone, trs(x + Math.sin(ry) * 0.5, y + 3.3, z + Math.cos(ry) * 0.5, Math.PI / 2, ry, 0, 0.18, 0.6, 0.18).multiply(trs(0, 0, 0)), 0xff7a1a);
    B.lit.add(G.cyl, trs(x, y + 3.95, z, 0, 0, 0, 0.8, 0.6, 0.8), 0x222222);
    B.lit.add(G.cyl, trs(x, y + 3.7, z, 0, 0, 0, 1.2, 0.08, 1.2), 0x222222);
  } },
  iceSpike: { r: 2, build(B, x, y, z, rng) {
    for (let i = 0; i < 3; i++) B.lit.add(G.cone4, trs(x + rng.range(-1.2, 1.2), y + 2, z + rng.range(-1.2, 1.2), rng.range(-0.3, 0.3), rng() * 3, rng.range(-0.3, 0.3), rng.range(1, 1.8), rng.range(3, 6), rng.range(1, 1.8)), rng.pick([0xbfe6ff, 0x9fd8ff, 0xdff4ff]));
  } },
  building: { r: 14, big: true, build(B, x, y, z, rng, theme) {
    const w = rng.range(14, 26), d = rng.range(14, 26), h = rng.range(18, 90), ry = rng.int(0, 3) * Math.PI / 2 + rng.range(-0.05, 0.05);
    const night = theme.night;
    B.lit.add(G.box, trs(x, y + h / 2, z, 0, ry, 0, w, h, d), night ? rng.pick([0x2a2c44, 0x34304a, 0x262c3e]) : rng.pick([0xa8b0b8, 0xc8c0b0, 0x8a9aa8]));
    const neon = rng.pick([0xff3fd2, 0x1fe0ff, 0xfff04f, 0x39ff88, 0xff7a3a, 0xb08aff]);
    if (night) {
      const floors = Math.floor(h / 4);
      for (let f = 1; f < floors; f++) {
        if (rng() < 0.35) continue;
        const c = rng() < 0.75 ? 0xffe8a0 : neon;
        B.glow.add(G.box, trs(x, y + f * 4, z, 0, ry, 0, w + 0.1, 0.6, d + 0.1), shade(c, -rng.range(0, 0.5)));
      }
      B.glow.add(G.box, trs(x, y + h + 0.2, z, 0, ry, 0, w * 0.8, 0.4, d * 0.8), neon);
    } else {
      for (let f = 1; f < Math.floor(h / 4); f++) B.lit.add(G.box, trs(x, y + f * 4, z, 0, ry, 0, w + 0.1, 1.2, d + 0.1), 0x4a6a8a);
    }
    if (rng() < 0.5) {
      B.lit.add(G.cyl, trs(x, y + h + 4, z, 0, 0, 0, 0.3, 8, 0.3), 0x888888);
      B.glow.add(G.sphere, trs(x, y + h + 8, z, 0, 0, 0, 0.8), 0xff2020);
    }
  } },
  lamp: { r: 1, build(B, x, y, z, rng, theme, ang = rng() * 6) {
    B.lit.add(G.cyl, trs(x, y + 4, z, 0, 0, 0, 0.25, 8, 0.25), 0x4a4e55);
    B.lit.add(G.box, trs(x + Math.sin(ang) * 1.2, y + 8, z + Math.cos(ang) * 1.2, 0, ang, 0, 0.2, 0.2, 2.4), 0x4a4e55);
    B.glow.add(G.sphere, trs(x + Math.sin(ang) * 2.3, y + 7.8, z + Math.cos(ang) * 2.3, 0, 0, 0, 0.7), theme.id === 'city' ? 0xff9ef0 : 0xfff2c0);
  } },
  mushroom: { r: 1.5, build(B, x, y, z, rng) {
    const s = rng.range(0.8, 2);
    B.lit.add(G.cyl, trs(x, y + 0.8 * s, z, 0, 0, 0, 0.6 * s, 1.6 * s, 0.6 * s), 0xf2ead8);
    B.lit.add(G.hemi, trs(x, y + 1.5 * s, z, 0, 0, 0, 2.6 * s, 1.6 * s, 2.6 * s), 0xd8342b);
    for (let i = 0; i < 4; i++) { const a = rng() * 6; B.lit.add(G.sphere, trs(x + Math.sin(a) * 0.7 * s, y + 2.05 * s, z + Math.cos(a) * 0.7 * s, 0, 0, 0, 0.35 * s), 0xffffff); }
  } },
  lavaRock: { r: 3, build(B, x, y, z, rng) {
    const s = rng.range(1.5, 4.5);
    B.lit.add(G.dodec, trs(x, y + s * 0.3, z, rng() * 3, rng() * 3, rng() * 3, s * 1.3, s, s * 1.2), rng.pick([0x2a2220, 0x3a2e2a, 0x1f1a1a]));
    B.glow.add(G.box, trs(x, y + s * 0.35, z, rng(), rng() * 3, rng(), s * 1.35, 0.15, 0.15), 0xff5a1a);
  } },
  lavaPool: { r: 6, build(B, x, y, z, rng) {
    const s = rng.range(5, 12);
    B.lit.add(G.cyl, trs(x, y + 0.05, z, 0, 0, 0, s * 1.15, 0.3, s * 1.15), 0x1a1210);
    B.glow.add(G.disc, trs(x, y + 0.22, z, 0, 0, 0, s, 1, s), 0xff6a1a);
    B.glow.add(G.disc, trs(x, y + 0.24, z, 0, 0, 0, s * 0.5, 1, s * 0.5), 0xffc84a);
  } },
  deadTree: { r: 2, build(B, x, y, z, rng) {
    const s = rng.range(1, 1.6);
    B.lit.add(G.cyl, trs(x, y + 2 * s, z, 0, 0, rng.range(-0.1, 0.1), 0.5 * s, 4 * s, 0.5 * s), 0x2a2220);
    for (let i = 0; i < 3; i++) B.lit.add(G.cyl, trs(x, y + (2.5 + i * 0.6) * s, z, 0, rng() * 6, 0.8, 0.25 * s, 2.2 * s, 0.25 * s).multiply(trs(0, 1.1 * s, 0)), 0x2a2220);
  } },
  lollipop: { r: 2, build(B, x, y, z, rng) {
    const s = rng.range(1, 1.8), ry = rng() * 6;
    B.lit.add(G.cyl, trs(x, y + 2.5 * s, z, 0, 0, 0, 0.3 * s, 5 * s, 0.3 * s), 0xffffff);
    const c = rng.pick([0xff3f8a, 0x4fe3b5, 0xffd23f, 0x9b6bff, 0x3fb6ff]);
    B.lit.add(G.cylHi, trs(x, y + 6 * s, z, Math.PI / 2, ry, 0, 4.5 * s, 0.6 * s, 4.5 * s), c);
    B.lit.add(G.torus, trs(x, y + 6 * s, z, 0, ry, 0, 2.6 * s, 2.6 * s, 2.6 * s), 0xffffff);
    B.lit.add(G.torus, trs(x, y + 6 * s, z, 0, ry, 0, 1.3 * s, 1.3 * s, 2.6 * s), 0xffffff);
  } },
  candyCane: { r: 1.5, build(B, x, y, z, rng) {
    const s = rng.range(1, 1.6), ry = rng() * 6;
    for (let i = 0; i < 8; i++) B.lit.add(G.cyl, trs(x, y + (i + 0.5) * 0.8 * s, z, 0, 0, 0, 0.8 * s, 0.8 * s, 0.8 * s), i % 2 ? 0xffffff : 0xe8312f);
    B.lit.add(G.halfTorus, trs(x + Math.sin(ry) * 1.0 * s, y + 6.4 * s, z + Math.cos(ry) * 1.0 * s, 0, ry + Math.PI / 2, 0, 2 * s, 2 * s, 4 * s), 0xe8312f);
  } },
  gumdrop: { r: 2, build(B, x, y, z, rng) {
    const s = rng.range(1.2, 3);
    B.lit.add(G.hemi, trs(x, y, z, 0, 0, 0, 2 * s, 2.4 * s, 2 * s), rng.pick([0xff3f8a, 0x4fe3b5, 0xffd23f, 0x9b6bff, 0xff7a3a, 0x3fb6ff]));
  } },
  cupcake: { r: 3, build(B, x, y, z, rng) {
    const s = rng.range(1.5, 2.5);
    B.lit.add(G.taper, trs(x, y + 0.9 * s, z, Math.PI, 0, 0, 2.6 * s, 1.8 * s, 2.6 * s), rng.pick([0x9b6bff, 0x3fb6ff, 0xffd23f]));
    B.lit.add(G.sphere, trs(x, y + 2 * s, z, 0, 0, 0, 2.8 * s, 1.8 * s, 2.8 * s), rng.pick([0xffc8e8, 0xfff2d6, 0x8a5a3a]));
    B.lit.add(G.sphere, trs(x, y + 3 * s, z, 0, 0, 0, 0.7 * s), 0xe8112f);
  } },
  jungleTree: { r: 3.5, build(B, x, y, z, rng) {
    const s = rng.range(1, 1.7);
    B.lit.add(G.taper, trs(x, y + 4 * s, z, 0, 0, 0, 0.9 * s, 8 * s, 0.9 * s), 0x5a4a30);
    const g = rng.pick([0x1f7a2a, 0x2a8a35, 0x186a25]);
    B.lit.add(G.ico1, trs(x, y + 8.5 * s, z, 0, rng() * 3, 0, 7 * s, 3 * s, 7 * s), g);
    B.lit.add(G.ico1, trs(x + 1.5 * s, y + 9.8 * s, z - s, 0, rng() * 3, 0, 4.5 * s, 2.2 * s, 4.5 * s), shade(g, 0.1));
  } },
  fern: { r: 1.5, build(B, x, y, z, rng) {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + rng();
      B.lit.add(G.cone4, trs(x, y + 0.3, z, 0, a, 0).multiply(trs(0, 0.3, 0.9, 1.1, 0, 0, 0.6, 2, 0.15)), rng.pick([0x2f9a3a, 0x3faf45]));
    }
  } },
  ruin: { r: 5, build(B, x, y, z, rng) {
    const stone = rng.pick([0x9a9a88, 0x8a8a7a, 0xa8a090]);
    if (rng() < 0.4) {
      for (let i = 0; i < 4; i++) B.lit.add(G.box, trs(x, y + 1 + i * 2, z, 0, 0.3, 0, 12 - i * 2.6, 2, 12 - i * 2.6), shade(stone, -i * 0.04));
    } else {
      for (let i = 0; i < 4; i++) {
        const h = rng() < 0.4 ? rng.range(1.5, 3) : rng.range(5, 8);
        const px = x + (i % 2) * 5 - 2.5, pz = z + Math.floor(i / 2) * 5 - 2.5;
        B.lit.add(G.box, trs(px, y + h / 2, pz, 0, 0.3, 0, 1.4, h, 1.4), stone);
      }
      B.lit.add(G.box, trs(x - 2.5, y + 8.2, z, 0, 0.3, 0, 1.6, 0.8, 7), shade(stone, -0.05));
    }
  } },
  container: { r: 4, build(B, x, y, z, rng) {
    const ry = rng.int(0, 1) * Math.PI / 2;
    const n = rng.int(1, 3);
    for (let i = 0; i < n; i++) B.lit.add(G.box, trs(x, y + 1.3 + i * 2.6, z, 0, ry + rng.range(-0.05, 0.05), 0, 2.5, 2.6, 6.2), rng.pick([0xc4402b, 0x2f6bff, 0x2fbf4a, 0xff8a1e, 0x8a9aa8, 0xffd60a]));
  } },
  crane: { r: 6, big: true, build(B, x, y, z, rng) {
    const ry = rng() * 6;
    B.lit.add(G.box, trs(x, y + 15, z, 0, ry, 0, 1.6, 30, 1.6), 0xffc20a);
    B.lit.add(G.box, trs(x, y + 30, z, 0, ry, 0, 1.2, 1.2, 28).multiply(trs(0, 0, 6)), 0xffc20a);
    B.lit.add(G.box, trs(x, y + 29, z, 0, ry, 0, 3, 3, 3).multiply(trs(0, 0, -2.5)), 0x555555);
    B.lit.add(G.box, trs(x, y + 1, z, 0, ry, 0, 6, 2, 6), 0x555555);
  } },
  crater: { r: 7, build(B, x, y, z, rng) {
    const s = rng.range(4, 10);
    B.lit.add(G.torus, trs(x, y, z, Math.PI / 2, 0, 0, s, s, s * 3), 0x9a9aa0);
    B.lit.add(G.disc, trs(x, y + 0.05, z, 0, 0, 0, s * 0.95, 1, s * 0.95), 0x5a5a60);
  } },
  dome: { r: 9, build(B, x, y, z, rng) {
    const s = rng.range(10, 18);
    B.lit.add(G.hemi, trs(x, y, z, 0, 0, 0, s, s * 0.8, s), 0xe8ecf2);
    B.glow.add(G.box, trs(x, y + s * 0.12, z, 0, rng() * 3, 0, s * 1.01, 0.5, s * 0.2), 0x6af0ff);
    B.lit.add(G.box, trs(x + s * 0.5, y + 1.5, z, 0, 0, 0, 4, 3, 3), 0xc8ccd4);
  } },
  antenna: { r: 3, build(B, x, y, z, rng) {
    B.lit.add(G.cyl, trs(x, y + 4, z, 0, 0, 0, 0.4, 8, 0.4), 0xb8bcc4);
    B.lit.add(G.hemi, trs(x, y + 8, z, 2.2, rng() * 6, 0, 5, 1.6, 5), 0xe8ecf2);
    B.glow.add(G.sphere, trs(x, y + 9, z, 0, 0, 0, 0.5), 0xff3355);
  } },
  crystal: { r: 2.5, build(B, x, y, z, rng) {
    const c = rng.pick([0xb08aff, 0x1fe0ff, 0xff6ad5, 0x7affd8]);
    const n = rng.int(2, 5);
    for (let i = 0; i < n; i++) {
      const h = rng.range(2, 8);
      B.glow.add(G.oct, trs(x + rng.range(-1.5, 1.5), y + h * 0.35, z + rng.range(-1.5, 1.5), rng.range(-0.4, 0.4), rng() * 3, rng.range(-0.4, 0.4), h * 0.3, h, h * 0.3), shade(c, rng.range(-0.3, 0.1)));
    }
  } },
  glowShroom: { r: 1.5, build(B, x, y, z, rng) {
    const s = rng.range(0.8, 2.2);
    B.lit.add(G.cyl, trs(x, y + 0.8 * s, z, 0, 0, 0, 0.4 * s, 1.6 * s, 0.4 * s), 0xd8d0f0);
    B.glow.add(G.hemi, trs(x, y + 1.5 * s, z, 0, 0, 0, 2.2 * s, 1.2 * s, 2.2 * s), rng.pick([0x39ff88, 0x1fe0ff, 0xff6ad5]));
  } },
  asteroid: { r: 6, build(B, x, y, z, rng) {
    const s = rng.range(3, 14);
    B.lit.add(G.dodec, trs(x, y + rng.range(-30, 50), z, rng() * 3, rng() * 3, rng() * 3, s * rng.range(1, 1.6), s, s * rng.range(1, 1.4)), shade(0x6a5a7a, rng.range(-0.3, 0.2)));
  } },
};
PROPS.lamp.r = 1;

export { G as PROP_GEOMETRY };
