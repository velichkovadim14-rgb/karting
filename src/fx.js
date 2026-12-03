import * as THREE from 'three';

const VS = `
attribute float size;
attribute vec4 pcolor;
varying vec4 vC;
void main() {
  vC = pcolor;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = size * (420.0 / max(0.1, -mv.z));
  gl_Position = projectionMatrix * mv;
}`;
const FS = `
varying vec4 vC;
void main() {
  float d = length(gl_PointCoord - 0.5);
  if (d > 0.5) discard;
  gl_FragColor = vec4(vC.rgb, vC.a * smoothstep(0.5, 0.15, d));
}`;

/** Simple CPU particle system with per-particle size, colour and alpha. */
export class Particles {
  constructor(scene, max = 1200, additive = false) {
    this.max = max;
    this.pos = new Float32Array(max * 3);
    this.col = new Float32Array(max * 4);
    this.size = new Float32Array(max);
    this.vel = new Float32Array(max * 3);
    this.life = new Float32Array(max);
    this.maxLife = new Float32Array(max);
    this.baseSize = new Float32Array(max);
    this.grow = new Float32Array(max);
    this.grav = new Float32Array(max);
    this.alpha = new Float32Array(max);
    this.next = 0;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('pcolor', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    this.geo = g;
    const m = new THREE.ShaderMaterial({
      vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.points = new THREE.Points(g, m);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    scene.add(this.points);
  }

  emit(x, y, z, vx, vy, vz, color, size, life, { grow = 0, gravity = 0, alpha = 1 } = {}) {
    const i = this.next;
    this.next = (this.next + 1) % this.max;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    const c = typeof color === 'number' ? _c.setHex(color) : color;
    this.col[i * 4] = c.r; this.col[i * 4 + 1] = c.g; this.col[i * 4 + 2] = c.b; this.col[i * 4 + 3] = alpha;
    this.life[i] = life; this.maxLife[i] = life;
    this.baseSize[i] = size; this.grow[i] = grow; this.grav[i] = gravity; this.alpha[i] = alpha;
    this.size[i] = size;
  }

  update(dt) {
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) { if (this.size[i] !== 0) { this.size[i] = 0; this.col[i * 4 + 3] = 0; } continue; }
      this.life[i] -= dt;
      const k = Math.max(0, this.life[i] / this.maxLife[i]);
      this.vel[i * 3 + 1] -= this.grav[i] * dt;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      this.size[i] = this.baseSize[i] * (1 + this.grow[i] * (1 - k));
      this.col[i * 4 + 3] = this.alpha[i] * Math.min(1, k * 2);
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.pcolor.needsUpdate = true;
    this.geo.attributes.size.needsUpdate = true;
  }

  clear() { this.life.fill(0); }
}
const _c = new THREE.Color();

/** Rain / snow / embers that follow the camera */
export class Weather {
  constructor(scene, type) {
    this.type = type;
    const n = type === 'rain' ? 2500 : type === 'snow' ? 1800 : 500;
    this.n = n;
    this.box = type === 'embers' ? 70 : 60;
    const pos = new Float32Array(n * (type === 'rain' ? 6 : 3));
    this.seed = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      this.seed[i * 3] = Math.random(); this.seed[i * 3 + 1] = Math.random(); this.seed[i * 3 + 2] = Math.random();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    if (type === 'rain') {
      this.obj = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xaabbdd, transparent: true, opacity: 0.45 }));
    } else {
      this.obj = new THREE.Points(g, new THREE.PointsMaterial({
        color: type === 'snow' ? 0xffffff : 0xff7a2a, size: type === 'snow' ? 0.35 : 0.3,
        transparent: true, opacity: 0.9, depthWrite: false,
        blending: type === 'embers' ? THREE.AdditiveBlending : THREE.NormalBlending,
      }));
    }
    this.obj.frustumCulled = false;
    this.geo = g;
    scene.add(this.obj);
  }

  update(t, cam) {
    const p = this.geo.attributes.position.array;
    const B = this.box, H = 40;
    for (let i = 0; i < this.n; i++) {
      const sx = this.seed[i * 3], sy = this.seed[i * 3 + 1], sz = this.seed[i * 3 + 2];
      let x, y, z;
      if (this.type === 'rain') {
        y = H - ((sy * H + t * 38) % H);
        x = (sx * B * 2 + t * 2) % (B * 2) - B; z = sz * B * 2 - B;
      } else if (this.type === 'snow') {
        y = H - ((sy * H + t * 3) % H);
        x = sx * B * 2 - B + Math.sin(t * 0.7 + sy * 20) * 2; z = sz * B * 2 - B + Math.cos(t * 0.5 + sx * 20) * 2;
      } else {
        y = (sy * H + t * 4) % H - 5;
        x = sx * B * 2 - B + Math.sin(t + sz * 30) * 3; z = sz * B * 2 - B;
      }
      // wrap around the camera
      const wx = cam.x + (((x - cam.x) % (B * 2)) + B * 3) % (B * 2) - B;
      const wz = cam.z + (((z - cam.z) % (B * 2)) + B * 3) % (B * 2) - B;
      const wy = cam.y - 10 + y;
      if (this.type === 'rain') {
        p[i * 6] = wx; p[i * 6 + 1] = wy; p[i * 6 + 2] = wz;
        p[i * 6 + 3] = wx - 0.05; p[i * 6 + 4] = wy - 0.9; p[i * 6 + 5] = wz;
      } else {
        p[i * 3] = wx; p[i * 3 + 1] = wy; p[i * 3 + 2] = wz;
      }
    }
    this.geo.attributes.position.needsUpdate = true;
  }
}
