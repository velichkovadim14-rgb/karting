import * as THREE from 'three';

// Procedurally builds a low-poly kart model. Kart faces +Z, origin on the ground.

const matCache = new Map();
export function mat(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (!matCache.has(key)) {
    let m;
    if (opts.glow) m = new THREE.MeshBasicMaterial({ color, transparent: !!opts.opacity, opacity: opts.opacity ?? 1 });
    else m = new THREE.MeshStandardMaterial({
      color,
      roughness: opts.roughness ?? 0.45,
      metalness: opts.metal ?? 0.15,
      transparent: opts.opacity !== undefined,
      opacity: opts.opacity ?? 1,
      flatShading: opts.flat ?? false,
    });
    matCache.set(key, m);
  }
  return matCache.get(key);
}

const DARK = 0x222428;
const GREY = 0x6b7078;
const CHROME = 0xd8dde3;
const TIRE = 0x1a1a1a;

function add(parent, geo, material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.castShadow = true;
  m.receiveShadow = false;
  parent.add(m);
  return m;
}
const box = (p, w, h, d, c, x, y, z, o) => add(p, new THREE.BoxGeometry(w, h, d), typeof c === 'object' ? c : mat(c, o), x, y, z);
const cylZ = (p, r1, r2, len, c, x, y, z, seg = 14) => add(p, new THREE.CylinderGeometry(r1, r2, len, seg), typeof c === 'object' ? c : mat(c), x, y, z, Math.PI / 2, 0, 0);
const sph = (p, r, c, x, y, z, sx = 1, sy = 1, sz = 1, o) => { const m = add(p, new THREE.SphereGeometry(r, 18, 12), typeof c === 'object' ? c : mat(c, o), x, y, z); m.scale.set(sx, sy, sz); return m; };

function makeWheel(r, width, hubColor, opts = {}) {
  const g = new THREE.Group();
  const tire = add(g, new THREE.CylinderGeometry(r, r, width, 16), mat(TIRE, { roughness: 0.9 }), 0, 0, 0, 0, 0, Math.PI / 2);
  tire.castShadow = true;
  if (opts.whitewall) add(g, new THREE.CylinderGeometry(r * 0.75, r * 0.75, width + 0.02, 16), mat(0xf5f5f0), 0, 0, 0, 0, 0, Math.PI / 2);
  add(g, new THREE.CylinderGeometry(r * 0.5, r * 0.5, width + 0.04, 8), mat(hubColor, { metal: 0.6, roughness: 0.3 }), 0, 0, 0, 0, 0, Math.PI / 2);
  // tread blocks so spinning is visible
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const b = add(g, new THREE.BoxGeometry(width * 1.02, r * 0.18, r * 0.3), mat(0x2c2c2c), 0, Math.cos(a) * r * 0.93, Math.sin(a) * r * 0.93, a, 0, 0);
    b.castShadow = false;
  }
  return g;
}

function makeDriver(parent, def, x, y, z, scale = 1) {
  const d = new THREE.Group();
  d.position.set(x, y, z);
  d.scale.setScalar(scale);
  // torso
  add(d, new THREE.CapsuleGeometry(0.26, 0.3, 4, 10), mat(def.accent === 0xffffff ? def.color : def.accent), 0, 0.35, 0);
  // arms reaching forward to the wheel
  const armMat = mat(def.accent === 0xffffff ? def.color : def.accent);
  add(d, new THREE.CapsuleGeometry(0.08, 0.38, 3, 6), armMat, 0.24, 0.42, 0.25, Math.PI / 2.6, 0, 0.2);
  add(d, new THREE.CapsuleGeometry(0.08, 0.38, 3, 6), armMat, -0.24, 0.42, 0.25, Math.PI / 2.6, 0, -0.2);
  // head / helmet
  const head = sph(d, 0.27, def.helmet, 0, 0.88, 0.02);
  add(d, new THREE.BoxGeometry(0.36, 0.13, 0.14), mat(0x111418, { metal: 0.8, roughness: 0.1 }), 0, 0.9, 0.2);
  // helmet stripe
  add(d, new THREE.BoxGeometry(0.08, 0.04, 0.5), mat(def.color), 0, 1.14, 0.0).rotation.x = 0;
  head.castShadow = true;
  parent.add(d);
  return d;
}

function steeringWheel(parent, x, y, z) {
  const sw = add(parent, new THREE.TorusGeometry(0.17, 0.035, 6, 16), mat(DARK), x, y, z, -0.6, 0, 0);
  add(parent, new THREE.CylinderGeometry(0.03, 0.03, 0.35, 6), mat(GREY), x, y - 0.12, z - 0.12, -0.6 - Math.PI / 2 + 0.6, 0, 0);
  return sw;
}

// --- Body styles. Each returns { wheels: [{x,z,r,w,front}], exhaust: [Vector3], driver: [x,y,z,scale] }
const STYLES = {
  classic(b, def) {
    box(b, 1.3, 0.14, 2.3, DARK, 0, 0.26, 0);
    box(b, 1.15, 0.32, 0.75, def.color, 0, 0.42, 1.0);
    box(b, 1.35, 0.12, 0.25, def.accent, 0, 0.3, 1.45);
    box(b, 0.32, 0.34, 1.25, def.color, 0.66, 0.42, -0.05);
    box(b, 0.32, 0.34, 1.25, def.color, -0.66, 0.42, -0.05);
    box(b, 0.34, 0.08, 1.27, def.accent, 0.66, 0.6, -0.05);
    box(b, 0.34, 0.08, 1.27, def.accent, -0.66, 0.6, -0.05);
    box(b, 0.8, 0.5, 0.45, GREY, 0, 0.55, -0.95, { metal: 0.5 });
    box(b, 0.55, 0.55, 0.15, def.color, 0, 0.72, -0.48);
    cylZ(b, 0.07, 0.09, 0.4, CHROME, 0.25, 0.55, -1.25);
    cylZ(b, 0.07, 0.09, 0.4, CHROME, -0.25, 0.55, -1.25);
    steeringWheel(b, 0, 0.75, 0.55);
    return { wheels: std(0.85, 0.9, -0.85, 0.3, 0.34, 0.28), exhaust: [new THREE.Vector3(0.25, 0.55, -1.48), new THREE.Vector3(-0.25, 0.55, -1.48)], driver: [0, 0.38, -0.15, 1] };
  },
  formula(b, def) {
    box(b, 0.9, 0.18, 2.6, DARK, 0, 0.24, -0.1);
    box(b, 0.5, 0.26, 1.6, def.color, 0, 0.4, 0.75);
    add(b, new THREE.ConeGeometry(0.25, 0.5, 4), mat(def.color), 0, 0.4, 1.78, Math.PI / 2, Math.PI / 4, 0);
    box(b, 1.9, 0.06, 0.35, def.accent, 0, 0.22, 1.7);
    box(b, 0.06, 0.25, 0.4, def.color, 0.92, 0.3, 1.7);
    box(b, 0.06, 0.25, 0.4, def.color, -0.92, 0.3, 1.7);
    box(b, 0.38, 0.36, 1.2, def.color, 0.55, 0.4, -0.35);
    box(b, 0.38, 0.36, 1.2, def.color, -0.55, 0.4, -0.35);
    box(b, 0.5, 0.55, 0.9, def.color, 0, 0.62, -0.75);
    box(b, 1.6, 0.07, 0.45, def.accent, 0, 1.2, -1.3);
    box(b, 0.05, 0.6, 0.4, DARK, 0.4, 0.92, -1.3);
    box(b, 0.05, 0.6, 0.4, DARK, -0.4, 0.92, -1.3);
    box(b, 0.06, 0.4, 0.5, def.color, 0.8, 1.05, -1.3);
    box(b, 0.06, 0.4, 0.5, def.color, -0.8, 1.05, -1.3);
    cylZ(b, 0.08, 0.1, 0.3, CHROME, 0, 0.5, -1.3);
    steeringWheel(b, 0, 0.7, 0.45);
    return { wheels: [...pair(0.9, 1.05, 0.3, 0.3, true), ...pair(0.9, -0.95, 0.37, 0.42, false)], exhaust: [new THREE.Vector3(0, 0.5, -1.5)], driver: [0, 0.36, -0.15, 1] };
  },
  buggy(b, def) {
    box(b, 1.4, 0.16, 2.2, DARK, 0, 0.42, 0);
    box(b, 1.3, 0.3, 0.7, def.color, 0, 0.6, 0.85);
    box(b, 1.6, 0.14, 0.18, def.accent, 0, 0.45, 1.3);
    box(b, 1.6, 0.14, 0.18, def.accent, 0, 0.45, -1.2);
    box(b, 1.2, 0.4, 0.6, def.color, 0, 0.7, -0.85);
    const cage = mat(def.accent, { metal: 0.6 });
    for (const sx of [-1, 1]) {
      box(b, 0.08, 1.0, 0.08, cage, sx * 0.6, 1.0, 0.35);
      box(b, 0.08, 1.0, 0.08, cage, sx * 0.6, 1.0, -0.55);
      box(b, 0.08, 0.08, 1.0, cage, sx * 0.6, 1.5, -0.1);
    }
    box(b, 1.28, 0.08, 0.08, cage, 0, 1.5, 0.35);
    box(b, 1.28, 0.08, 0.08, cage, 0, 1.5, -0.55);
    // headlights
    sph(b, 0.12, 0xfff7c2, 0.35, 1.55, 0.42, 1, 1, 0.6, { glow: true });
    sph(b, 0.12, 0xfff7c2, -0.35, 1.55, 0.42, 1, 1, 0.6, { glow: true });
    cylZ(b, 0.08, 0.11, 0.4, CHROME, 0.4, 0.75, -1.25);
    steeringWheel(b, 0, 0.92, 0.5);
    return { wheels: std(1.0, 0.9, -0.9, 0.44, 0.44, 0.42), exhaust: [new THREE.Vector3(0.4, 0.75, -1.5)], driver: [0, 0.55, -0.1, 1] };
  },
  monster(b, def) {
    box(b, 1.3, 0.25, 2.2, DARK, 0, 0.9, 0);
    box(b, 1.7, 0.55, 2.5, def.color, 0, 1.25, 0);
    box(b, 1.72, 0.12, 2.52, def.accent, 0, 1.08, 0);
    box(b, 1.2, 0.25, 0.5, def.accent, 0, 1.6, 0.95);
    for (const sx of [-1, 1]) { box(b, 0.1, 0.55, 0.1, CHROME, sx * 0.45, 1.0, 0.95, { metal: 0.8 }); box(b, 0.1, 0.55, 0.1, CHROME, sx * 0.45, 1.0, -0.95, { metal: 0.8 }); }
    box(b, 1.9, 0.2, 0.2, CHROME, 0, 0.95, 1.35, { metal: 0.8 });
    cylZ(b, 0.1, 0.13, 0.6, CHROME, 0.55, 1.5, -1.35);
    cylZ(b, 0.1, 0.13, 0.6, CHROME, -0.55, 1.5, -1.35);
    sph(b, 0.14, 0xfff7c2, 0.55, 1.3, 1.26, 1, 1, 0.5, { glow: true });
    sph(b, 0.14, 0xfff7c2, -0.55, 1.3, 1.26, 1, 1, 0.5, { glow: true });
    steeringWheel(b, 0, 1.85, 0.4);
    return { wheels: std(1.15, 1.0, -1.0, 0.66, 0.66, 0.6), exhaust: [new THREE.Vector3(0.55, 1.5, -1.7), new THREE.Vector3(-0.55, 1.5, -1.7)], driver: [0, 1.48, -0.25, 1] };
  },
  hover(b, def) {
    const shape = new THREE.Shape();
    shape.moveTo(0, 1.5); shape.lineTo(0.85, 0.4); shape.lineTo(0.9, -1.2); shape.lineTo(-0.9, -1.2); shape.lineTo(-0.85, 0.4); shape.closePath();
    const g = new THREE.ExtrudeGeometry(shape, { depth: 0.3, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 1 });
    add(b, g, mat(def.color, { metal: 0.5, roughness: 0.25 }), 0, 0.42, 0, Math.PI / 2, 0, 0);
    box(b, 1.5, 0.1, 0.3, def.accent, 0, 0.45, -1.0);
    box(b, 1.2, 0.3, 0.5, def.accent, 0, 0.68, -0.95);
    box(b, 0.1, 0.4, 0.5, def.color, 0.85, 0.75, -1.1);
    box(b, 0.1, 0.4, 0.5, def.color, -0.85, 0.75, -1.1);
    const glow = mat(def.color, { glow: true });
    for (const [x, z] of [[0.7, 0.8], [-0.7, 0.8], [0.75, -0.9], [-0.75, -0.9]]) {
      add(b, new THREE.CylinderGeometry(0.28, 0.28, 0.08, 16), mat(DARK), x, 0.28, z);
      add(b, new THREE.CylinderGeometry(0.22, 0.22, 0.04, 16), glow, x, 0.23, z).castShadow = false;
    }
    cylZ(b, 0.15, 0.2, 0.3, GREY, 0.35, 0.6, -1.3);
    cylZ(b, 0.15, 0.2, 0.3, GREY, -0.35, 0.6, -1.3);
    add(b, new THREE.CylinderGeometry(0.13, 0.13, 0.05, 12), glow, 0.35, 0.6, -1.46, Math.PI / 2, 0, 0).castShadow = false;
    add(b, new THREE.CylinderGeometry(0.13, 0.13, 0.05, 12), glow, -0.35, 0.6, -1.46, Math.PI / 2, 0, 0).castShadow = false;
    steeringWheel(b, 0, 0.82, 0.45);
    return { wheels: [], hover: true, exhaust: [new THREE.Vector3(0.35, 0.6, -1.5), new THREE.Vector3(-0.35, 0.6, -1.5)], driver: [0, 0.45, -0.25, 1] };
  },
  retro(b, def) {
    sph(b, 1, def.color, 0, 0.55, 0, 0.75, 0.36, 1.45, { metal: 0.3, roughness: 0.3 });
    sph(b, 0.42, def.color, 0.75, 0.45, 0.9, 0.6, 0.6, 1.0);
    sph(b, 0.42, def.color, -0.75, 0.45, 0.9, 0.6, 0.6, 1.0);
    sph(b, 0.42, def.color, 0.75, 0.45, -0.9, 0.6, 0.6, 1.0);
    sph(b, 0.42, def.color, -0.75, 0.45, -0.9, 0.6, 0.6, 1.0);
    box(b, 1.4, 0.1, 0.12, CHROME, 0, 0.35, 1.45, { metal: 0.9, roughness: 0.15 });
    box(b, 1.4, 0.1, 0.12, CHROME, 0, 0.35, -1.45, { metal: 0.9, roughness: 0.15 });
    box(b, 0.12, 0.05, 2.6, def.accent, 0, 0.92, 0);
    sph(b, 0.11, 0xfff7c2, 0.45, 0.62, 1.38, 1, 1, 0.5, { glow: true });
    sph(b, 0.11, 0xfff7c2, -0.45, 0.62, 1.38, 1, 1, 0.5, { glow: true });
    add(b, new THREE.BoxGeometry(0.9, 0.3, 0.04), mat(0xbfe6ff, { opacity: 0.45, metal: 0.9, roughness: 0.05 }), 0, 1.0, 0.55, -0.4, 0, 0);
    cylZ(b, 0.06, 0.08, 0.3, CHROME, 0.3, 0.32, -1.5);
    steeringWheel(b, 0, 0.92, 0.3);
    return { wheels: std(0.78, 0.9, -0.9, 0.33, 0.33, 0.26, { whitewall: true }), exhaust: [new THREE.Vector3(0.3, 0.32, -1.68)], driver: [0, 0.5, -0.4, 1] };
  },
  rocket(b, def) {
    cylZ(b, 0.5, 0.55, 2.2, def.color, 0, 0.62, -0.15, 16);
    add(b, new THREE.ConeGeometry(0.5, 0.9, 16), mat(def.accent), 0, 0.62, 1.4, Math.PI / 2, 0, 0);
    cylZ(b, 0.56, 0.56, 0.12, def.accent, 0, 0.62, 0.35, 16);
    for (const [rz, x, y] of [[0, 0, 1.22], [Math.PI / 2, 0.6, 0.62], [-Math.PI / 2, -0.6, 0.62]]) {
      const f = add(b, new THREE.BoxGeometry(0.06, 0.6, 0.6), mat(def.accent), x, y, -1.0, 0, 0, rz);
      f.rotation.x = -0.3;
    }
    cylZ(b, 0.42, 0.32, 0.35, GREY, 0, 0.62, -1.38, 16);
    add(b, new THREE.CylinderGeometry(0.3, 0.3, 0.04, 16), mat(0xff9a3c, { glow: true }), 0, 0.62, -1.56, Math.PI / 2, 0, 0).castShadow = false;
    // portholes
    sph(b, 0.12, 0x9fe8ff, 0.5, 0.75, 0.6, 0.3, 1, 1, { glow: true });
    sph(b, 0.12, 0x9fe8ff, -0.5, 0.75, 0.6, 0.3, 1, 1, { glow: true });
    box(b, 1.5, 0.1, 0.2, DARK, 0, 0.3, 0.9);
    box(b, 1.5, 0.1, 0.2, DARK, 0, 0.3, -0.9);
    steeringWheel(b, 0, 1.15, 0.35);
    return { wheels: std(0.75, 0.9, -0.9, 0.28, 0.28, 0.26), exhaust: [new THREE.Vector3(0, 0.62, -1.6)], driver: [0, 0.75, -0.25, 0.95] };
  },
  muscle(b, def) {
    box(b, 1.65, 0.45, 2.7, def.color, 0, 0.6, 0, { metal: 0.4, roughness: 0.3 });
    box(b, 0.25, 0.46, 2.72, def.accent, 0.3, 0.6, 0);
    box(b, 0.25, 0.46, 2.72, def.accent, -0.3, 0.6, 0);
    box(b, 0.5, 0.2, 0.6, GREY, 0, 0.9, 0.85, { metal: 0.6 });
    box(b, 0.45, 0.1, 0.05, DARK, 0, 0.92, 1.16);
    box(b, 1.7, 0.08, 0.3, def.color, 0, 1.15, -1.25);
    box(b, 0.08, 0.3, 0.2, DARK, 0.6, 0.98, -1.25);
    box(b, 0.08, 0.3, 0.2, DARK, -0.6, 0.98, -1.25);
    box(b, 1.4, 0.15, 0.1, DARK, 0, 0.5, 1.36);
    sph(b, 0.1, 0xfff7c2, 0.6, 0.65, 1.35, 1.4, 0.8, 0.4, { glow: true });
    sph(b, 0.1, 0xfff7c2, -0.6, 0.65, 1.35, 1.4, 0.8, 0.4, { glow: true });
    box(b, 0.3, 0.08, 0.05, 0xff2020, 0.55, 0.7, -1.36, { glow: true });
    box(b, 0.3, 0.08, 0.05, 0xff2020, -0.55, 0.7, -1.36, { glow: true });
    cylZ(b, 0.07, 0.09, 0.3, CHROME, 0.5, 0.42, -1.45);
    cylZ(b, 0.07, 0.09, 0.3, CHROME, -0.5, 0.42, -1.45);
    steeringWheel(b, 0, 1.0, 0.2);
    return { wheels: [...pair(0.88, 0.95, 0.33, 0.32, true), ...pair(0.9, -0.95, 0.42, 0.42, false)], exhaust: [new THREE.Vector3(0.5, 0.42, -1.62), new THREE.Vector3(-0.5, 0.42, -1.62)], driver: [0, 0.65, -0.35, 1] };
  },
  bubble(b, def) {
    sph(b, 0.9, def.color, 0, 0.6, 0, 1, 0.55, 1.25, { roughness: 0.3 });
    box(b, 1.8, 0.18, 0.2, def.accent, 0, 0.45, 1.05);
    box(b, 1.8, 0.18, 0.2, def.accent, 0, 0.45, -1.05);
    sph(b, 0.6, 0xbfe6ff, 0, 1.0, -0.1, 1, 0.9, 1.1, { opacity: 0.3, metal: 0.9, roughness: 0.05 }).castShadow = false;
    sph(b, 0.12, def.accent, 0, 1.6, -0.1);
    add(b, new THREE.CylinderGeometry(0.02, 0.02, 0.5, 5), mat(GREY), 0.4, 1.3, -0.8);
    sph(b, 0.07, 0xff3355, 0.4, 1.58, -0.8, 1, 1, 1, { glow: true });
    steeringWheel(b, 0, 0.92, 0.35);
    return { wheels: std(0.72, 0.75, -0.75, 0.27, 0.27, 0.24), exhaust: [new THREE.Vector3(0, 0.45, -1.25)], driver: [0, 0.5, -0.15, 0.9] };
  },
  shark(b, def) {
    box(b, 1.3, 0.16, 2.3, DARK, 0, 0.26, 0);
    sph(b, 0.75, def.color, 0, 0.5, 0.15, 0.85, 0.42, 1.75, { roughness: 0.35 });
    sph(b, 0.6, def.accent, 0, 0.38, 0.4, 0.8, 0.28, 1.6);
    // teeth
    for (let i = -3; i <= 3; i++) add(b, new THREE.ConeGeometry(0.05, 0.12, 4), mat(0xffffff), i * 0.1, 0.42, 1.5 - Math.abs(i) * 0.04, Math.PI, 0, 0);
    // eyes
    sph(b, 0.07, 0x111111, 0.4, 0.62, 1.15);
    sph(b, 0.07, 0x111111, -0.4, 0.62, 1.15);
    const fin = new THREE.Shape();
    fin.moveTo(0, 0); fin.lineTo(-0.9, 0); fin.quadraticCurveTo(-0.85, 0.5, -1.1, 1.0); fin.quadraticCurveTo(-0.3, 0.6, 0, 0);
    const fg = new THREE.ExtrudeGeometry(fin, { depth: 0.08, bevelEnabled: false });
    add(b, fg, mat(def.color), -0.04, 0.95, -0.3, 0, -Math.PI / 2, 0);
    const tail = new THREE.Shape();
    tail.moveTo(0, 0); tail.lineTo(-0.6, 0.55); tail.lineTo(-0.45, 0); tail.lineTo(-0.6, -0.4); tail.closePath();
    add(b, new THREE.ExtrudeGeometry(tail, { depth: 0.07, bevelEnabled: false }), mat(def.color), -0.035, 0.7, -1.15, 0, -Math.PI / 2, 0);
    cylZ(b, 0.07, 0.09, 0.3, CHROME, 0.35, 0.4, -1.35);
    steeringWheel(b, 0, 0.82, 0.45);
    return { wheels: std(0.85, 0.85, -0.85, 0.3, 0.33, 0.28), exhaust: [new THREE.Vector3(0.35, 0.4, -1.52)], driver: [0, 0.42, -0.2, 1] };
  },
};

function std(x, fz, rz, fr, rr, w, extra = {}) {
  return [...pair(x, fz, fr, w, true, extra), ...pair(x, rz, rr, w * 1.15, false, extra)];
}
function pair(x, z, r, w, front, extra = {}) {
  return [{ x, z, r, w, front, ...extra }, { x: -x, z, r, w, front, ...extra }];
}

// Merge every mesh under `group` (except excluded subtrees) into one mesh per material.
function mergeGroup(group, exclude = []) {
  group.updateMatrixWorld(true);
  const inv = group.matrixWorld.clone().invert();
  const buckets = new Map();
  const meshes = [];
  const walk = (o) => {
    if (exclude.includes(o)) return;
    if (o.isMesh) meshes.push(o);
    for (const c of o.children) walk(c);
  };
  for (const c of group.children) walk(c);
  for (const m of meshes) {
    let g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    if (!g.attributes.normal) g.computeVertexNormals();
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld));
    if (!buckets.has(m.material)) buckets.set(m.material, { geos: [], cast: false });
    const b = buckets.get(m.material);
    b.geos.push(g);
    b.cast ||= m.castShadow;
    m.parent.remove(m);
    m.geometry.dispose();
  }
  for (const [material, { geos, cast }] of buckets) {
    let count = 0;
    for (const g of geos) count += g.attributes.position.count;
    const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3);
    let o = 0;
    for (const g of geos) { pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); o += g.attributes.position.count; g.dispose(); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = cast && !material.transparent;
    group.add(mesh);
  }
}

export function buildKart(def) {
  const root = new THREE.Group();
  const body = new THREE.Group(); // tilts / hops / drift-yaws
  root.add(body);
  const info = STYLES[def.style](body, def);
  const driver = makeDriver(body, def, ...info.driver);
  mergeGroup(body, [driver]);
  mergeGroup(driver);
  const wheels = [];
  for (const w of info.wheels) {
    const pivot = new THREE.Group();
    pivot.position.set(w.x, w.r, w.z);
    const wheel = makeWheel(w.r, w.w, w.front ? CHROME : 0x999fa8, w);
    mergeGroup(wheel);
    pivot.add(wheel);
    body.add(pivot);
    wheels.push({ pivot, wheel, front: w.front, r: w.r });
  }
  // boost flames
  const flames = [];
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xffa23a, transparent: true, opacity: 0.85 });
  const coreMat = new THREE.MeshBasicMaterial({ color: 0xfff1b0, transparent: true, opacity: 0.95 });
  for (const e of info.exhaust) {
    const f = new THREE.Group();
    f.position.copy(e);
    const outer = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.8, 8), flameMat);
    outer.rotation.x = -Math.PI / 2; outer.position.z = -0.4;
    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.5, 8), coreMat);
    inner.rotation.x = -Math.PI / 2; inner.position.z = -0.25;
    f.add(outer, inner);
    f.visible = false;
    body.add(f);
    flames.push({ group: f, outer, inner, mat: flameMat });
  }
  // shield bubble
  const shield = new THREE.Mesh(
    new THREE.SphereGeometry(1.9, 24, 16),
    new THREE.MeshBasicMaterial({ color: 0x66e0ff, transparent: true, opacity: 0.25, depthWrite: false })
  );
  shield.position.y = 0.8; shield.visible = false;
  root.add(shield);

  return { root, body, driver, wheels, flames, shield, exhaust: info.exhaust, hover: !!info.hover };
}
