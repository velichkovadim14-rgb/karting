import * as THREE from 'three';
import { buildKart } from './kartModel.js';
import { canvasTexture } from './util.js';

/** Showroom scene for the kart select screen. */
export class Garage {
  constructor() {
    this.scene = new THREE.Scene();
    this.scene.background = canvasTexture(4, 256, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#1b1446'); g.addColorStop(0.6, '#3a1f6b'); g.addColorStop(1, '#120b2a');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    }, { anisotropy: 1 });
    this.camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200);
    this.scene.add(new THREE.HemisphereLight(0xd0c8ff, 0x302050, 1.3));
    const key = new THREE.DirectionalLight(0xffffff, 2.8);
    key.position.set(5, 9, 6);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    Object.assign(key.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 1, far: 30 });
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(0x7ad8ff, 2.0);
    rim.position.set(-6, 4, -6);
    this.scene.add(rim);

    // turntable
    const floorTex = canvasTexture(512, 512, (ctx, w, h) => {
      const g = ctx.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w / 2);
      g.addColorStop(0, '#5a4a9a'); g.addColorStop(0.7, '#2a1f55'); g.addColorStop(1, 'rgba(20,12,45,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(160,220,255,0.35)'; ctx.lineWidth = 4;
      for (const r of [150, 200]) { ctx.beginPath(); ctx.arc(w / 2, h / 2, r, 0, 7); ctx.stroke(); }
    });
    const floor = new THREE.Mesh(new THREE.CircleGeometry(9, 64), new THREE.MeshStandardMaterial({ map: floorTex, transparent: true, roughness: 0.4, metalness: 0.3 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);
    this.table = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.8, 0.25, 48), new THREE.MeshStandardMaterial({ color: 0x2a2450, metalness: 0.6, roughness: 0.3 }));
    this.table.position.y = 0.12; this.table.receiveShadow = true;
    this.scene.add(this.table);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.7, 0.05, 8, 64), new THREE.MeshBasicMaterial({ color: 0x6af0ff }));
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.25;
    this.scene.add(ring);

    this.pivot = new THREE.Group();
    this.pivot.position.y = 0.25;
    this.scene.add(this.pivot);
    this.models = new Map();
    this.current = null;
    this.angle = 0.6;
    this.camera.position.set(0, 3.1, 8.4);
    this.camera.lookAt(0, 0.7, 0);
    this.offsetX = 0;
  }

  show(def) {
    if (this.current) this.pivot.remove(this.current.root);
    if (!this.models.has(def.id)) {
      const m = buildKart(def);
      m.root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
      this.models.set(def.id, m);
    }
    this.current = this.models.get(def.id);
    this.pivot.add(this.current.root);
    this.pop = 0.0;
  }

  /** shift the view so the kart sits left/right of centre (to make room for UI) */
  frame(aspect) {
    this.camera.aspect = aspect;
    const wide = aspect > 1.2;
    // on wide screens the kart sits in the left half (UI on the right)
    const ox = wide ? 2.4 : 0;
    this.camera.position.set(ox, wide ? 3.0 : 3.4, wide ? 8.6 : 10.5);
    this.camera.lookAt(ox, wide ? 0.8 : -0.6, 0);
    this.camera.updateProjectionMatrix();
  }

  update(dt) {
    this.angle += dt * 0.6;
    this.pivot.rotation.y = this.angle;
    if (this.current) {
      this.pop = Math.min(1, (this.pop ?? 1) + dt * 4);
      const s = 1 + Math.sin(this.pop * Math.PI) * 0.12;
      this.current.root.scale.setScalar(s);
      for (const w of this.current.wheels) w.wheel.rotation.x += dt * 2;
    }
  }
}
