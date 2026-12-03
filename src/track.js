import * as THREE from 'three';
import { buildPath, SPACING } from './trackPath.js';
import { THEMES } from './data/themes.js';
import { PROPS, PROP_GEOMETRY as G } from './props.js';
import { GeoBucket, TiledBucket, canvasTexture, noiseFill, makeRng, hashString, trs, shade, clamp, cssColor } from './util.js';

const WALL_H = 1.1;
const WALL_T = 0.6;

export class Track {
  constructor(def) {
    this.def = def;
    this.theme = { id: def.theme, ...THEMES[def.theme] };
    const p = buildPath(def);
    Object.assign(this, p); // samples, length, n, halfWidth, shoulder
    this.limit = this.halfWidth + this.shoulder; // lateral position of wall face
    this.group = new THREE.Group();
    this.animated = [];
    this.rng = makeRng(hashString(def.id));
    this._computeBounds();
    this._buildGrid();
    this._markBridges();
  }

  // ---------- spatial queries ----------
  _computeBounds() {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const s of this.samples) {
      minX = Math.min(minX, s.x); maxX = Math.max(maxX, s.x);
      minZ = Math.min(minZ, s.z); maxZ = Math.max(maxZ, s.z);
    }
    this.bounds = { minX, maxX, minZ, maxZ, cx: (minX + maxX) / 2, cz: (minZ + maxZ) / 2 };
  }

  _buildGrid() {
    this.cell = 20;
    this.grid = new Map();
    this.samples.forEach((s, i) => {
      const k = `${Math.floor(s.x / this.cell)},${Math.floor(s.z / this.cell)}`;
      if (!this.grid.has(k)) this.grid.set(k, []);
      this.grid.get(k).push(i);
    });
  }

  /** nearest horizontal distance from (x,z) to the centre line + that sample */
  nearest(x, z, reach = 3) {
    const cx = Math.floor(x / this.cell), cz = Math.floor(z / this.cell);
    let best = Infinity, bi = -1;
    for (let a = -reach; a <= reach; a++) for (let b = -reach; b <= reach; b++) {
      const arr = this.grid.get(`${cx + a},${cz + b}`);
      if (!arr) continue;
      for (const i of arr) {
        const s = this.samples[i];
        const d = (s.x - x) ** 2 + (s.z - z) ** 2;
        if (d < best) { best = d; bi = i; }
      }
    }
    return { dist: Math.sqrt(best), i: bi };
  }

  _markBridges() {
    const { samples, n } = this;
    const lim = this.limit * 2 + 6;
    for (const s of samples) s.bridge = false;
    for (let i = 0; i < n; i++) {
      const a = samples[i];
      if (a.y < 3) continue;
      const near = this.nearestAll(a.x, a.z, lim);
      for (const j of near) {
        const dj = Math.min(Math.abs(i - j), n - Math.abs(i - j));
        if (dj > 40 && a.y - samples[j].y > 3) { a.bridge = true; break; }
      }
    }
    // grow bridge zones so the pillars cover the ramps a bit
    const flags = samples.map((s) => s.bridge);
    for (let i = 0; i < n; i++) if (flags[i]) for (let k = -14; k <= 14; k++) samples[(i + k + n) % n].bridge = true;
  }

  nearestAll(x, z, radius) {
    const out = [];
    const r = Math.ceil(radius / this.cell);
    const cx = Math.floor(x / this.cell), cz = Math.floor(z / this.cell);
    for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) {
      const arr = this.grid.get(`${cx + a},${cz + b}`);
      if (!arr) continue;
      for (const i of arr) {
        const s = this.samples[i];
        if ((s.x - x) ** 2 + (s.z - z) ** 2 < radius * radius) out.push(i);
      }
    }
    return out;
  }

  /**
   * Locate a point relative to the track. hint = previous sample index (-1 for full search).
   */
  locate(x, y, z, hint = -1, out = {}) {
    const { samples, n } = this;
    let best = -1, bd = Infinity;
    if (hint < 0) {
      for (let i = 0; i < n; i++) {
        const s = samples[i];
        const d = (s.x - x) ** 2 + (s.z - z) ** 2 + (s.y - y) ** 2 * 4;
        if (d < bd) { bd = d; best = i; }
      }
    } else {
      for (let k = -18; k <= 18; k++) {
        const i = (hint + k + n) % n;
        const s = samples[i];
        const d = (s.x - x) ** 2 + (s.z - z) ** 2 + (s.y - y) ** 2 * 4;
        if (d < bd) { bd = d; best = i; }
      }
    }
    const sb = samples[best];
    let i0 = best, i1 = (best + 1) % n;
    if ((x - sb.x) * sb.tx + (z - sb.z) * sb.tz < 0) { i0 = (best - 1 + n) % n; i1 = best; }
    const a = samples[i0], b = samples[i1];
    const ex = b.x - a.x, ez = b.z - a.z;
    const segLen2 = ex * ex + ez * ez || 1;
    const t = clamp(((x - a.x) * ex + (z - a.z) * ez) / segLen2, 0, 1);
    const px = a.x + ex * t, pz = a.z + ez * t;
    let tx = a.tx + (b.tx - a.tx) * t, tz = a.tz + (b.tz - a.tz) * t;
    const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
    const rx = -tz, rz = tx;
    const bd2 = i1 === 0 ? this.length : b.d;
    out.idx = best;
    out.i0 = i0;
    out.t = t;
    out.y = a.y + (b.y - a.y) * t;
    out.lat = (x - px) * rx + (z - pz) * rz;
    out.dist = a.d + (bd2 - a.d) * t;
    out.tx = tx; out.tz = tz; out.rx = rx; out.rz = rz;
    out.grade = a.grade + (b.grade - a.grade) * t;
    out.curv = a.curv;
    return out;
  }

  /** world point at distance d along the track and lateral offset lat */
  pointAt(d, lat = 0, out = new THREE.Vector3()) {
    d = ((d % this.length) + this.length) % this.length;
    const i = Math.min(this.n - 1, Math.floor(d / this.length * this.n));
    // walk to the right segment
    let i0 = i;
    while (i0 > 0 && this.samples[i0].d > d) i0--;
    while (i0 < this.n - 1 && this.samples[i0 + 1].d <= d) i0++;
    const a = this.samples[i0], b = this.samples[(i0 + 1) % this.n];
    const bd = i0 + 1 === this.n ? this.length : b.d;
    const t = clamp((d - a.d) / (bd - a.d || 1), 0, 1);
    out.set(a.x + (b.x - a.x) * t + a.rx * lat, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t + a.rz * lat);
    out.idx = i0;
    return out;
  }

  sampleAtDist(d) {
    d = ((d % this.length) + this.length) % this.length;
    return this.samples[Math.min(this.n - 1, Math.round(d / SPACING)) % this.n];
  }

  // ---------- geometry ----------
  build(opts = {}) {
    const th = this.theme;
    this._buildRoad();
    this._buildWalls();
    this._buildUnderside();
    if (!th.noGround) this._buildGround();
    this._buildStartLine();
    this._buildSky();
    this._buildScenery(opts.propScale ?? 1);
    this._findFeatures();
    this._buildBoostPads();
    return this.group;
  }

  /** ribbon between lateral offsets (a,b) with y offsets; segment mask fn(i)->bool */
  _ribbon(latA, latB, yA, yB, vScale, mask, { flip = false } = {}) {
    const { samples, n } = this;
    const pos = [], uv = [], idx = [];
    let vert = 0;
    const segs = [];
    for (let i = 0; i < n; i++) if (!mask || mask(i)) segs.push(i);
    const latFn = (v, s, i) => (typeof v === 'function' ? v(s, i) : v);
    for (const i of segs) {
      const s0 = samples[i], s1 = samples[(i + 1) % n];
      const d0 = s0.d, d1 = i + 1 === n ? this.length : s1.d;
      for (const [s, d, ii] of [[s0, d0, i], [s1, d1, (i + 1) % n]]) {
        const la = latFn(latA, s, ii), lb = latFn(latB, s, ii);
        const ya = latFn(yA, s, ii), yb = latFn(yB, s, ii);
        pos.push(s.x + s.rx * la, s.y + ya, s.z + s.rz * la);
        pos.push(s.x + s.rx * lb, s.y + yb, s.z + s.rz * lb);
        uv.push(0, d / vScale, 1, d / vScale);
      }
      // quad: v0(a0) v1(b0) v2(a1) v3(b1)
      // default winding: normal points up when latA < latB, and left (-right) for vertical strips with yA < yB
      if (!flip) idx.push(vert, vert + 1, vert + 2, vert + 1, vert + 3, vert + 2);
      else idx.push(vert, vert + 2, vert + 1, vert + 1, vert + 2, vert + 3);
      vert += 4;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }

  _mesh(geo, material, { shadow = true, cast = false } = {}) {
    const m = new THREE.Mesh(geo, material);
    m.receiveShadow = shadow;
    m.castShadow = cast;
    this.group.add(m);
    return m;
  }

  _buildRoad() {
    const th = this.theme, W = this.halfWidth, S = this.shoulder;
    const rng = makeRng(7);
    let roadMat;
    if (th.rainbowRoad) {
      const tex = canvasTexture(256, 64, (ctx, w, h) => {
        for (let i = 0; i < 7; i++) {
          ctx.fillStyle = `hsl(${i * 50}, 95%, 58%)`;
          ctx.fillRect((i / 7) * w, 0, w / 7, h);
        }
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.fillRect(0, 0, w, 6);
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ctx.fillRect(0, h / 2, w, 3);
      }, { repeat: true });
      roadMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.92 });
      this.animated.push((t) => { tex.offset.x = (t * 0.05) % 1; });
    } else {
      const tex = canvasTexture(256, 256, (ctx, w, h) => {
        noiseFill(ctx, w, h, cssColor(th.road), 0.12, 9000, 2, rng);
        ctx.fillStyle = cssColor(th.line);
        ctx.fillRect(w * 0.025, 0, w * 0.02, h);
        ctx.fillRect(w * 0.955, 0, w * 0.02, h);
        ctx.globalAlpha = 0.85;
        ctx.fillRect(w * 0.49, 0, w * 0.02, h * 0.45);
        ctx.globalAlpha = 1;
        // tyre marks
        ctx.fillStyle = 'rgba(0,0,0,0.12)';
        ctx.fillRect(w * 0.3, 0, w * 0.04, h);
        ctx.fillRect(w * 0.66, 0, w * 0.04, h);
      }, { repeat: true });
      roadMat = new THREE.MeshStandardMaterial({ map: tex, roughness: th.rain ? 0.25 : 0.85, metalness: th.rain ? 0.3 : 0 });
    }
    this._mesh(this._ribbon(-W, W, 0.06, 0.06, 18), roadMat);

    // shoulders
    const sTex = canvasTexture(64, 64, (ctx, w, h) => noiseFill(ctx, w, h, cssColor(th.shoulder), 0.2, 600, 2, rng), { repeat: true });
    const sMat = th.space
      ? new THREE.MeshBasicMaterial({ color: th.shoulder, transparent: true, opacity: 0.85 })
      : new THREE.MeshStandardMaterial({ map: sTex, roughness: 1 });
    this._mesh(this._ribbon(W, W + S + 0.05, 0.05, 0.05, 6), sMat);
    this._mesh(this._ribbon(-W - S - 0.05, -W, 0.05, 0.05, 6), sMat);

    // kerbs on curvy parts
    const kTex = canvasTexture(16, 64, (ctx, w, h) => {
      ctx.fillStyle = cssColor(th.kerb[0]); ctx.fillRect(0, 0, w, h / 2);
      ctx.fillStyle = cssColor(th.kerb[1]); ctx.fillRect(0, h / 2, w, h / 2);
    }, { repeat: true });
    const kMat = th.night && th.wallStyle === 'neon' ? new THREE.MeshBasicMaterial({ map: kTex }) : new THREE.MeshStandardMaterial({ map: kTex, roughness: 0.7 });
    const curvy = this.samples.map((s) => Math.abs(s.curv) > 1 / 70);
    const n = this.n;
    const kmask = (i) => { for (let k = -4; k <= 4; k++) if (curvy[(i + k + n) % n]) return true; return false; };
    this._mesh(this._ribbon(W - 0.4, W + 1.1, 0.09, 0.12, 4, kmask), kMat);
    this._mesh(this._ribbon(-W - 1.1, -W + 0.4, 0.12, 0.09, 4, kmask), kMat);
  }

  _wallMaterial() {
    const th = this.theme;
    const [c1, c2] = th.wall.map(cssColor);
    const style = th.wallStyle;
    const tex = canvasTexture(64, 128, (ctx, w, h) => {
      ctx.fillStyle = c1; ctx.fillRect(0, 0, w, h);
      if (style === 'tires') {
        for (let i = 0; i < 4; i++) { ctx.fillStyle = i % 2 ? c2 : '#1c1c1c'; ctx.fillRect(0, i * h / 4, w, h / 4); ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(0, i * h / 4, w, 3); }
        ctx.fillStyle = c1; ctx.fillRect(0, 0, w * 0.15, h);
      } else if (style === 'rainbow') {
        for (let i = 0; i < 8; i++) { ctx.fillStyle = `hsl(${i * 45},100%,60%)`; ctx.fillRect(0, i * h / 8, w, h / 8); }
      } else if (style === 'candy') {
        ctx.fillStyle = c2;
        for (let i = -2; i < 6; i++) { ctx.beginPath(); ctx.moveTo(0, i * 32); ctx.lineTo(w, i * 32 + 32); ctx.lineTo(w, i * 32 + 48); ctx.lineTo(0, i * 32 + 16); ctx.fill(); }
      } else if (style === 'logs') {
        for (let i = 0; i < 6; i++) { ctx.fillStyle = i % 2 ? c1 : c2; ctx.fillRect(i * w / 6, 0, w / 6, h); }
      } else if (style === 'stone' || style === 'block') {
        ctx.fillStyle = c2; ctx.fillRect(0, 0, w, h / 2);
        ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 3;
        for (let i = 0; i < 4; i++) { ctx.strokeRect(0, i * h / 4, w, h / 4); }
        ctx.beginPath(); ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h / 4); ctx.moveTo(w / 2, h / 2); ctx.lineTo(w / 2, h * 3 / 4); ctx.stroke();
      } else {
        ctx.fillStyle = c2; ctx.fillRect(0, 0, w, h / 2);
        ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(0, 0, w * 0.2, h);
      }
    }, { repeat: true });
    const glow = ['neon', 'rainbow', 'lava'].includes(style);
    return glow ? new THREE.MeshBasicMaterial({ map: tex }) : new THREE.MeshStandardMaterial({ map: tex, roughness: style === 'ice' ? 0.2 : 0.7, metalness: style === 'rail' ? 0.4 : 0 });
  }

  _buildWalls() {
    const L = this.limit, T = WALL_T, H = WALL_H;
    const mat = this._wallMaterial();
    const vs = 4;
    for (const side of [1, -1]) {
      const inner = side * L, outer = side * (L + T);
      // inner face, top, outer face
      const flip = side < 0;
      this._mesh(this._ribbon(inner, inner, 0, H, vs, null, { flip }), mat, { cast: true });
      this._mesh(this._ribbon(inner, outer, H, H, vs, null, { flip }), mat);
      this._mesh(this._ribbon(outer, outer, 0, H, vs, null, { flip: !flip }), mat, { cast: true });
    }
  }

  _buildUnderside() {
    const th = this.theme, L = this.limit + WALL_T;
    const deckMask = (i) => th.noGround || this.samples[i].bridge;
    const embMask = (i) => !deckMask(i) && (this.samples[i].y > 0.05 || this.samples[(i + 1) % this.n].y > 0.05);
    const embMat = new THREE.MeshStandardMaterial({ color: th.embank, roughness: 1, flatShading: true });
    const deckMat = th.space
      ? new THREE.MeshBasicMaterial({ color: 0x3a1a7a })
      : new THREE.MeshStandardMaterial({ color: 0x8a8a90, roughness: 0.9 });
    // embankments slope 1:1 down to the ground
    for (const side of [1, -1]) {
      const flip = side < 0;
      this._mesh(this._ribbon(side * L, (s) => side * (L + s.y + 0.5), 0, (s) => -s.y - 0.3, 4, embMask, { flip }), embMat);
    }
    // bridge / floating deck: side skirts + underside
    for (const side of [1, -1]) {
      const flip = side < 0;
      this._mesh(this._ribbon(side * L, side * L, -1.4, 0, 4, deckMask, { flip: !flip }), deckMat);
    }
    this._mesh(this._ribbon(-L, L, -1.4, -1.4, 4, deckMask, { flip: true }), deckMat);

    // pillars under bridges
    if (!th.noGround) {
      const B = new GeoBucket();
      for (let i = 0; i < this.n; i += 6) {
        const s = this.samples[i];
        if (!s.bridge || s.y < 2) continue;
        for (const lat of [-this.limit + 1, this.limit - 1]) {
          const x = s.x + s.rx * lat, z = s.z + s.rz * lat;
          // don't drop a pillar onto a road below
          const nb = this.nearest(x, z, 2);
          const ns = this.samples[nb.i];
          if (nb.dist < this.limit + 2 && s.y - ns.y > 3) continue;
          B.add(G.box, trs(x, (s.y - 1.4) / 2, z, 0, Math.atan2(s.tx, s.tz), 0, 1.6, s.y - 1.4, 1.6), 0xb0b0b8);
        }
      }
      const geo = B.build();
      if (geo) this._mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), { cast: true });
    }
  }

  _buildGround() {
    const th = this.theme, b = this.bounds;
    const rng = makeRng(hashString(this.def.id + 'g'));
    const ext = Math.max(b.maxX - b.minX, b.maxZ - b.minZ) / 2;
    let geo;
    if (th.island) {
      const R = ext + 120;
      geo = new THREE.CircleGeometry(1, 96, 0, Math.PI * 2);
      const pos = geo.attributes.position;
      for (let i = 1; i < pos.count; i++) {
        const a = Math.atan2(pos.getY(i), pos.getX(i));
        const r = R * (1 + 0.08 * Math.sin(a * 3 + 1) + 0.05 * Math.sin(a * 7));
        pos.setXY(i, Math.cos(a) * r * ((b.maxX - b.minX) / 2 + 120) / R, Math.sin(a) * r * ((b.maxZ - b.minZ) / 2 + 120) / R);
      }
      geo.rotateX(-Math.PI / 2);
      geo.translate(b.cx, 0, b.cz);
      // water
      const wTex = canvasTexture(128, 128, (ctx, w, h) => {
        ctx.fillStyle = cssColor(th.water); ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2;
        for (let i = 0; i < 14; i++) { const x = rng() * w, y = rng() * h; ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 8, y - 4, x + 16, y); ctx.stroke(); }
      }, { repeat: true });
      wTex.repeat.set(60, 60);
      const water = this._mesh(new THREE.PlaneGeometry(4000, 4000).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: wTex, roughness: 0.15, metalness: 0.3 }));
      water.position.set(b.cx, -0.8, b.cz);
      this.animated.push((t) => { wTex.offset.set(t * 0.01, t * 0.006); });
      // shallow-water ring
      const ring = this._mesh(new THREE.CircleGeometry(1, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: shade(th.water, 0.35), transparent: true, opacity: 0.5 }));
      ring.scale.set((b.maxX - b.minX) / 2 + 150, 1, (b.maxZ - b.minZ) / 2 + 150);
      ring.position.set(b.cx, -0.7, b.cz);
    } else {
      const size = ext * 2 + 1400;
      geo = new THREE.PlaneGeometry(size, size, 90, 90);
      geo.rotateX(-Math.PI / 2);
      geo.translate(b.cx, 0, b.cz);
    }
    geo = geo.toNonIndexed();
    const pos = geo.attributes.position;
    const col = new Float32Array(pos.count * 3);
    const base = new THREE.Color(th.ground);
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i += 3) {
      const v = (rng() - 0.5) * th.groundVar * 2;
      c.copy(base).offsetHSL(0, 0, v);
      for (let k = 0; k < 3; k++) { col[(i + k) * 3] = c.r; col[(i + k) * 3 + 1] = c.g; col[(i + k) * 3 + 2] = c.b; }
    }
    // gentle rolling far away from the track
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const nd = this.nearest(x, z, 4).dist;
      const far = clamp((nd - this.limit - 40) / 200, 0, 1);
      if (!th.island) pos.setY(i, -0.02 + far * (Math.sin(x * 0.012) * Math.cos(z * 0.01) * 18 + 8) * (th.cave ? 3 : 1));
      else {
        // slope down into the sea near the rim
        const dx = (x - b.cx) / ((b.maxX - b.minX) / 2 + 120), dz = (z - b.cz) / ((b.maxZ - b.minZ) / 2 + 120);
        const r = Math.hypot(dx, dz);
        pos.setY(i, -0.02 - clamp((r - 0.85) * 8, 0, 1.4));
      }
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.computeVertexNormals();
    const m = this._mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }));
    m.name = 'ground';

    if (th.cave) {
      // a dark cave ceiling feel: big dome
      const dome = new THREE.Mesh(new THREE.SphereGeometry(ext + 400, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x0c0618, side: THREE.BackSide, fog: false }));
      dome.position.set(b.cx, -40, b.cz);
      dome.scale.y = 0.35;
      this.group.add(dome);
    }
  }

  _buildStartLine() {
    const th = this.theme;
    const s = this.samples[0];
    const W = this.halfWidth;
    const tex = canvasTexture(128, 16, (ctx, w, h) => {
      for (let x = 0; x < 16; x++) for (let y = 0; y < 2; y++) { ctx.fillStyle = (x + y) % 2 ? '#111' : '#fff'; ctx.fillRect(x * 8, y * 8, 8, 8); }
    });
    const line = new THREE.Mesh(new THREE.PlaneGeometry(W * 2, 2), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 }));
    line.rotation.x = -Math.PI / 2;
    line.rotation.z = Math.atan2(s.tx, s.tz) + Math.PI / 2;
    line.position.set(s.x, s.y + 0.08, s.z);
    line.receiveShadow = true;
    this.group.add(line);

    // gantry
    const gantry = new THREE.Group();
    const postMat = new THREE.MeshStandardMaterial({ color: th.night ? 0x333344 : 0xdddddd, metalness: 0.5, roughness: 0.4 });
    const L = this.limit + 1.2;
    for (const side of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.8, 8, 0.8), postMat);
      p.position.set(side * L, 4, 0); p.castShadow = true;
      gantry.add(p);
    }
    const banner = canvasTexture(512, 64, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, w, 0);
      g.addColorStop(0, cssColor(th.kerb[0])); g.addColorStop(1, cssColor(th.wall[1]));
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#fff'; ctx.font = 'italic 900 44px Arial Black, Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(this.def.name.toUpperCase(), w / 2, h / 2 + 2);
      for (let x = 0; x < 6; x++) for (let y = 0; y < 8; y++) { ctx.fillStyle = (x + y) % 2 ? '#111' : '#fff'; ctx.fillRect(x * 8, y * 8, 8, 8); ctx.fillRect(w - 48 + x * 8, y * 8, 8, 8); }
    });
    const beamMat = th.night ? new THREE.MeshBasicMaterial({ map: banner }) : new THREE.MeshStandardMaterial({ map: banner, roughness: 0.6 });
    const beam = new THREE.Mesh(new THREE.BoxGeometry(L * 2 + 0.8, 1.8, 0.6), [postMat, postMat, postMat, postMat, beamMat, beamMat]);
    beam.position.y = 8; beam.castShadow = true;
    gantry.add(beam);
    gantry.position.set(s.x, s.y, s.z);
    gantry.rotation.y = Math.atan2(s.tx, s.tz);
    this.group.add(gantry);
  }

  _buildSky() {
    const th = this.theme;
    const tex = canvasTexture(4, 256, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, cssColor(th.sky[0]));
      g.addColorStop(0.55, cssColor(th.sky[1]));
      g.addColorStop(1, cssColor(th.sky[1]));
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    }, { anisotropy: 1 });
    this.background = tex;
    const b = this.bounds;
    if (th.stars) {
      const rng = makeRng(99);
      const n = 2500, pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        const u = rng() * 2 - 1, a = rng() * Math.PI * 2;
        const r = 1500, y = Math.abs(u) * (th.noGround ? (u > 0 ? 1 : -1) : 1);
        const k = Math.sqrt(1 - y * y);
        pos[i * 3] = b.cx + Math.cos(a) * k * r; pos[i * 3 + 1] = y * r * 0.8 + (th.noGround ? 0 : 40); pos[i * 3 + 2] = b.cz + Math.sin(a) * k * r;
        const c = new THREE.Color().setHSL(rng(), 0.5, 0.75 + rng() * 0.25);
        col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const stars = new THREE.Points(g, new THREE.PointsMaterial({ size: 3, sizeAttenuation: false, vertexColors: true, fog: false }));
      this.group.add(stars);
    }
    if (th.landmark === 'earth') {
      const earthTex = canvasTexture(256, 128, (ctx, w, h) => {
        ctx.fillStyle = '#2a6bd8'; ctx.fillRect(0, 0, w, h);
        const r = makeRng(3);
        ctx.fillStyle = '#3faf4a';
        for (let i = 0; i < 18; i++) { ctx.beginPath(); ctx.ellipse(r() * w, r() * h, 10 + r() * 30, 6 + r() * 16, r() * 3, 0, 7); ctx.fill(); }
        ctx.fillStyle = 'rgba(255,255,255,0.8)';
        for (let i = 0; i < 25; i++) { ctx.beginPath(); ctx.ellipse(r() * w, r() * h, 10 + r() * 30, 2 + r() * 5, 0, 0, 7); ctx.fill(); }
      });
      const earth = new THREE.Mesh(new THREE.SphereGeometry(140, 32, 20), new THREE.MeshBasicMaterial({ map: earthTex, fog: false }));
      earth.position.set(b.cx + 600, 380, b.cz - 700);
      this.group.add(earth);
      this.animated.push((t) => { earth.rotation.y = t * 0.02; });
    }
    if (th.landmark === 'planets') {
      const defs = [[0xff7ab6, 90, 700, 200, -600, true], [0x6af0ff, 50, -800, 300, -300, false], [0xffc93c, 130, -300, -250, 900, true], [0x9b6bff, 40, 500, 120, 800, false]];
      for (const [c, r, x, y, z, ring] of defs) {
        const p = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 20), new THREE.MeshBasicMaterial({ color: c, fog: false }));
        p.position.set(b.cx + x, y, b.cz + z);
        this.group.add(p);
        if (ring) {
          const rm = new THREE.Mesh(new THREE.RingGeometry(r * 1.4, r * 2, 48), new THREE.MeshBasicMaterial({ color: shade(c, 0.4), side: THREE.DoubleSide, transparent: true, opacity: 0.6, fog: false }));
          rm.position.copy(p.position); rm.rotation.x = 1.2; rm.rotation.y = 0.3;
          this.group.add(rm);
        }
      }
    }
    if (th.landmark === 'volcano') {
      const v = new THREE.Group();
      const cone = new THREE.Mesh(new THREE.CylinderGeometry(22, 95, 85, 20, 4, true), new THREE.MeshStandardMaterial({ color: 0x2a1f1c, roughness: 1, flatShading: true }));
      cone.position.y = 42; cone.castShadow = true; cone.receiveShadow = true;
      v.add(cone);
      const lava = new THREE.Mesh(new THREE.CircleGeometry(22, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff6a1a }));
      lava.position.y = 80;
      v.add(lava);
      const lavaMat = new THREE.MeshBasicMaterial({ color: 0xff5a1a });
      const slope = Math.atan2(95 - 22, 85), len = Math.hypot(95 - 22, 85);
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2 + 0.3;
        const holder = new THREE.Group();
        holder.rotation.y = -a;
        const stream = new THREE.Mesh(new THREE.BoxGeometry(0.8, len * (0.55 + (i % 2) * 0.3), 3 + (i % 3)), lavaMat);
        const l = stream.geometry.parameters.height;
        // run from the crater rim down the slope
        stream.position.set(22 + Math.sin(slope) * l / 2 + 0.8, 85 - Math.cos(slope) * l / 2, 0);
        stream.rotation.z = slope;
        holder.add(stream);
        v.add(holder);
      }
      v.position.set(b.cx, 0, b.cz);
      // keep it clear of the track
      const nd = this.nearest(b.cx, b.cz, 8).dist;
      const sc = clamp((nd - this.limit - 15) / 95, 0.4, 1.3);
      v.scale.setScalar(sc);
      this.group.add(v);
    }
  }

  _buildScenery(scale) {
    const th = this.theme;
    const rng = makeRng(hashString(this.def.id + 'props'));
    const B = { lit: new TiledBucket(), glow: new TiledBucket() };
    const entries = Object.entries(th.props);
    const total = entries.reduce((a, [, w]) => a + w, 0);
    const pickProp = () => {
      let r = rng() * total;
      for (const [k, w] of entries) { if ((r -= w) <= 0) return k; }
      return entries[0][0];
    };
    const b = this.bounds;
    const count = Math.round((th.noGround ? 140 : 520) * th.density * scale);
    const clear = this.limit + WALL_T + 2.5;
    const placed = [];
    let tries = 0;
    while (placed.length < count && tries < count * 12) {
      tries++;
      const near = rng() < 0.55;
      let x, z, nd;
      if (near) {
        const s = this.samples[Math.floor(rng() * this.n)];
        const side = rng() < 0.5 ? -1 : 1;
        const off = clear + rng() * 35 + s.y;
        x = s.x + s.rx * off * side; z = s.z + s.rz * off * side;
      } else {
        x = rng.range(b.minX - 260, b.maxX + 260);
        z = rng.range(b.minZ - 260, b.maxZ + 260);
      }
      const type = pickProp();
      const P = PROPS[type];
      if (P.big && near) continue;
      const nr = this.nearest(x, z, Math.ceil((P.r + 40) / this.cell) + 1);
      const ns = this.samples[nr.i] || { y: 0 };
      nd = nr.i < 0 ? Infinity : nr.dist;
      if (nd < clear + P.r + (th.noGround ? 0 : ns.y)) continue;
      if (th.island) {
        const dx = (x - b.cx) / ((b.maxX - b.minX) / 2 + 120), dz = (z - b.cz) / ((b.maxZ - b.minZ) / 2 + 120);
        if (Math.hypot(dx, dz) > 0.85) continue;
      }
      if (th.landmark === 'volcano' && Math.hypot(x - b.cx, z - b.cz) < 70) continue;
      if (P.r > 3 && placed.some((p) => (p[0] - x) ** 2 + (p[1] - z) ** 2 < (p[2] + P.r) ** 2)) continue;
      const y = th.noGround ? rng.range(-60, 20) : (nd > this.limit + 40 ? this._groundHeightGuess(x, z, nd) : 0);
      P.build(B, x, y, z, rng, th);
      placed.push([x, z, P.r]);
    }
    // lamps lining the track
    if (th.lampsAlongTrack) {
      for (let i = 0; i < this.n; i += 22) {
        const s = this.samples[i];
        if (s.bridge || s.y > 1) continue;
        const side = (i / 22) % 2 ? 1 : -1;
        const off = this.limit + WALL_T + 1.2;
        PROPS.lamp.build(B, s.x + s.rx * off * side, s.y, s.z + s.rz * off * side, rng, th, Math.atan2(-s.rx * side, -s.rz * side));
      }
    }
    const litMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true });
    const glowMat = new THREE.MeshBasicMaterial({ vertexColors: true });
    for (const g of B.lit.build()) {
      const m = new THREE.Mesh(g, litMat);
      m.castShadow = true; m.receiveShadow = true;
      this.group.add(m);
    }
    for (const g of B.glow.build()) this.group.add(new THREE.Mesh(g, glowMat));
  }

  _groundHeightGuess(x, z, nd) {
    const far = clamp((nd - this.limit - 40) / 200, 0, 1);
    return -0.02 + far * (Math.sin(x * 0.012) * Math.cos(z * 0.01) * 18 + 8) * (this.theme.cave ? 3 : 1) - 0.5;
  }

  // ---------- gameplay features: item rows & boost pads ----------
  _findFeatures() {
    const n = this.n;
    this.itemRows = [];
    for (const f of [0.18, 0.45, 0.72]) {
      let i = Math.round(f * n);
      this.itemRows.push(i);
    }
    // boost pads on the 2 straightest spots (away from start & items)
    const score = [];
    const win = 15;
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (let k = 0; k < win * 2; k++) s += Math.abs(this.samples[(i + k) % n].curv);
      score.push(s);
    }
    const taken = [0, ...this.itemRows];
    this.boostPads = [];
    const order = [...score.keys()].sort((a, b) => score[a] - score[b]);
    for (const i of order) {
      if (this.boostPads.length >= 3) break;
      if (taken.some((t) => Math.min(Math.abs(t - i), n - Math.abs(t - i)) < 45)) continue;
      const lat = [-0.45, 0.45, 0][this.boostPads.length % 3] * this.halfWidth;
      this.boostPads.push({ idx: i, lat });
      taken.push(i);
    }
  }

  _buildBoostPads() {
    const tex = canvasTexture(64, 128, (ctx, w, h) => {
      ctx.fillStyle = '#ff8a00'; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#ffe25a';
      for (let i = 0; i < 2; i++) {
        const y = i * h / 2;
        ctx.beginPath(); ctx.moveTo(4, y + 40); ctx.lineTo(w / 2, y + 8); ctx.lineTo(w - 4, y + 40); ctx.lineTo(w - 4, y + 56); ctx.lineTo(w / 2, y + 24); ctx.lineTo(4, y + 56); ctx.fill();
      }
    }, { repeat: true });
    tex.repeat.set(1, 2);
    const mat = new THREE.MeshBasicMaterial({ map: tex });
    this.animated.push((t) => { tex.offset.y = -(t * 1.5) % 1; });
    for (const p of this.boostPads) {
      const s = this.samples[p.idx];
      const m = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 6), mat);
      const fwd = new THREE.Vector3(s.tx, s.grade, s.tz).normalize();
      const right = new THREE.Vector3(s.rx, 0, s.rz);
      const up = new THREE.Vector3().crossVectors(right, fwd);
      m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, fwd, up));
      m.position.set(s.x + s.rx * p.lat, s.y + 0.12, s.z + s.rz * p.lat);
      this.group.add(m);
      p.pos = m.position.clone();
    }
  }

  update(t) {
    for (const f of this.animated) f(t);
  }

  dispose() {
    this.group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        const ms = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of ms) { if (m.map) m.map.dispose(); m.dispose(); }
      }
    });
    if (this.background) this.background.dispose();
  }
}
