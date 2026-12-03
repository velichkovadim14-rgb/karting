import * as THREE from 'three';
import { buildKart } from './kartModel.js';
import { Particles, Weather } from './fx.js';
import { clamp, lerp, damp, wrapAngle, canvasTexture, makeRng } from './util.js';

export const ITEMS = {
  nitro:     { name: 'Nitro',       icon: '🔥' },
  triple:    { name: 'Triple Nitro',icon: '🔥' },
  oil:       { name: 'Oil Slick',   icon: '🛢️' },
  rocket:    { name: 'Homing Rocket', icon: '🚀' },
  bomb:      { name: 'Bomb',        icon: '💣' },
  shield:    { name: 'Shield',      icon: '🛡️' },
  lightning: { name: 'Lightning',   icon: '⚡' },
};
const ITEM_KEYS = Object.keys(ITEMS);

const DIFF = {
  easy:   { cls: 0.84, ai: 0.86, rb: 0.5, aiItems: 0.5 },
  normal: { cls: 1.0,  ai: 0.93, rb: 1.0, aiItems: 1.0 },
  hard:   { cls: 1.14, ai: 1.0,  rb: 1.25, aiItems: 1.4 },
};
export const POINTS = [15, 12, 10, 8, 6, 4, 2, 1];

const DRIFT_STAGES = [1.0, 2.1, 3.3];
const DRIFT_BOOST = [0.7, 1.15, 1.7];
const DRIFT_COLORS = [0xffffff, 0x3fb6ff, 0xff9a1a, 0xc65bff];

const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();

export class Race {
  constructor({ renderer, audio, input, track, entrants, laps = 3, difficulty = 'normal', mode = 'race', hud = null, onFinish = null, settings = {} }) {
    this.renderer = renderer;
    this.audio = audio;
    this.input = input;
    this.track = track;
    this.laps = laps;
    this.diff = DIFF[difficulty] || DIFF.normal;
    this.mode = mode; // 'race' | 'tt' | 'attract'
    this.hud = hud;
    this.onFinish = onFinish;
    this.settings = settings;
    this.rng = makeRng((Math.random() * 1e9) | 0);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(72, 1, 0.3, 3000);
    this._setupScene();

    this.particles = new Particles(this.scene, 1400, false);
    this.glow = new Particles(this.scene, 1400, true);
    const th = track.theme;
    this.weather = th.rain ? new Weather(this.scene, 'rain') : th.snowfall ? new Weather(this.scene, 'snow') : th.embers ? new Weather(this.scene, 'embers') : null;

    this.karts = [];
    this.projectiles = [];
    this.hazards = [];
    this.itemBoxes = [];
    this.time = 0;
    this.raceTime = 0;
    this.phase = mode === 'attract' ? 'race' : 'intro';
    this.phaseTime = 0;
    this.finishedOrder = [];
    this.camShake = 0;
    this.camMode = 0;
    this.camTimer = 0;
    this.lightning = 0;
    this.nextLightning = 6;

    this._spawnKarts(entrants);
    if (mode !== 'tt') this._spawnItemBoxes();
    if (mode === 'tt') { const p = this.player; p.item = 'triple'; p.itemCount = 3; }
    this.camYaw = this.focus.heading;
    this._placeCameraBehind(this.focus, true);
  }

  // ---------------------------------------------------------------- setup
  _setupScene() {
    const th = this.track.theme;
    this.scene.add(this.track.group);
    this.scene.background = this.track.background;
    this.scene.fog = new THREE.Fog(th.fog, th.cave ? 40 : 120, th.fogFar);
    this.hemi = new THREE.HemisphereLight(th.hemi[0], th.hemi[1], th.hemi[2]);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(th.sun[0], th.sun[1]);
    this.sun.castShadow = this.settings.shadows !== false;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = -70; sc.right = 70; sc.top = 70; sc.bottom = -70; sc.near = 1; sc.far = 400;
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.05;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);
    this.baseHemi = th.hemi[2];
  }

  _spawnKarts(entrants) {
    const tr = this.track;
    const W = tr.halfWidth;
    entrants.forEach((e, i) => {
      const model = buildKart(e.def);
      this.scene.add(model.root);
      model.root.traverse((o) => { if (o.isMesh && o.castShadow === undefined) o.castShadow = true; });
      const s = e.def.stats;
      const stats = {
        top: (28 + s.speed * 1.7) * this.diff.cls,
        accel: 14 + s.accel * 2.4,
        turn: 1.65 + s.handling * 0.1,
        grip: 5 + s.handling * 0.6,
        mass: 1 + s.weight * 0.16,
      };
      // grid: 2 per row, staggered
      const row = Math.floor(i / 2), col = i % 2;
      const d = tr.length - 6 - row * 6 - col * 3;
      const lat = (col ? 1 : -1) * W * 0.42;
      const p = tr.pointAt(d, lat, new THREE.Vector3());
      const smp = tr.samples[p.idx];
      const k = {
        id: i, def: e.def, name: e.name || e.def.name, isPlayer: !!e.isPlayer, model, stats,
        pos: p.clone(), vx: 0, vz: 0, heading: Math.atan2(smp.tx, smp.tz),
        vf: 0, vl: 0, hopY: 0, hopV: 0, steerS: 0,
        idx: p.idx, prevIdx: p.idx, lat, dist: d, lapCount: -1, lapsDone: -1, raceDist: d - tr.length,
        finished: false, finishTime: Infinity, place: i + 1,
        drift: { active: false, dir: 0, charge: 0, stage: 0 }, driftHeld: false,
        boostTime: 0, boostPower: 1, spinTime: 0, spinAngle: 0, shieldTime: 0, squash: 0,
        item: null, itemCount: 0, roulette: 0, rouletteItem: null,
        lapStart: 0, lapTimes: [], bestLap: Infinity, wrongWay: 0, offroad: false,
        wheelSpin: 0, startPress: -1, gridSlot: i,
        ai: e.isPlayer && this.mode !== 'attract' ? null : this._makeAI(i),
        loc: {}, itemHold: 0, stuck: 0,
      };
      this.karts.push(k);
      if (k.isPlayer) this.player = k;
    });
    this.focus = this.player || this.karts[0];
    for (const k of this.karts) { tr.locate(k.pos.x, k.pos.y, k.pos.z, -1, k.loc); k.idx = k.loc.idx; this._applyTransform(k, 0); }
  }

  _makeAI(i) {
    const r = this.rng;
    return {
      skill: this.diff.ai + r.range(-0.035, 0.03) + (this.mode === 'attract' ? 0.05 : 0),
      baseLat: r.range(-0.35, 0.35),
      phase: r() * 10,
      wob: r.range(0.15, 0.3),
      itemDelay: r.range(1, 4),
      driftWant: 0,
    };
  }

  _spawnItemBoxes() {
    const tr = this.track;
    const tex = canvasTexture(128, 128, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#ff4fd8'); g.addColorStop(0.33, '#ffd23f'); g.addColorStop(0.66, '#3fe0ff'); g.addColorStop(1, '#7b3fe4');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(6, 6, w - 12, h - 12);
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 8; ctx.strokeRect(4, 4, w - 8, h - 8);
      ctx.fillStyle = '#fff'; ctx.font = 'bold 96px Arial Black, Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 6;
      ctx.fillText('?', w / 2, h / 2 + 6);
    });
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.9 });
    const geo = new THREE.BoxGeometry(1.5, 1.5, 1.5);
    for (const idx of tr.itemRows) {
      const s = tr.samples[idx];
      for (const f of [-0.66, -0.22, 0.22, 0.66]) {
        const lat = f * tr.halfWidth;
        const m = new THREE.Mesh(geo, mat);
        m.position.set(s.x + s.rx * lat, s.y + 1.2, s.z + s.rz * lat);
        m.rotation.set(0.6, this.rng() * 3, 0.6);
        this.scene.add(m);
        this.itemBoxes.push({ mesh: m, active: true, timer: 0, base: m.position.y });
      }
    }
  }

  // ---------------------------------------------------------------- update
  update(dt) {
    dt = Math.min(dt, 1 / 30);
    this.time += dt;
    this.phaseTime += dt;
    const ctl = this.player ? this.input.controls() : { steer: 0, throttle: 0, brake: 0, drift: false, item: false, look: false };
    this.ctl = ctl;

    if (this.phase === 'intro') {
      if (this.phaseTime > 3.2 || (this.phaseTime > 0.4 && (ctl.throttle || ctl.item))) this._setPhase('countdown');
    } else if (this.phase === 'countdown') {
      const remain = 3 - this.phaseTime;
      const sec = Math.ceil(remain);
      if (sec !== this._lastCount && sec > 0) { this._lastCount = sec; this.audio.play('count'); this.hud?.banner(String(sec), 'count'); }
      // rocket start detection
      // (only counts a fresh press, so holding gas through the intro doesn't stall you)
      if (!ctl.throttle) this._gasReleased = true;
      if (this.player && ctl.throttle && this._gasReleased && this.player.startPress < 0) this.player.startPress = remain;
      if (remain <= 0) {
        this._setPhase('race');
        this.audio.play('go');
        this.hud?.banner('GO!', 'go');
        for (const k of this.karts) {
          if (k.ai) { if (this.rng() < 0.4 * this.diff.ai) this._boost(k, 0.9, 1.25); }
          else if (k.startPress > 0.25 && k.startPress < 1.1) { this._boost(k, 1.1, 1.3); this.audio.play('boost'); }
          else if (k.startPress > 2.2) { k.spinTime = 0.9; }
          k.lapStart = 0;
        }
      }
    }
    const racing = this.phase === 'race' || this.phase === 'finished';
    if (racing) this.raceTime += dt;

    for (const k of this.karts) {
      let c;
      if (k.ai || k.finished) c = this._aiControls(k, dt);
      else c = ctl;
      if (!racing) c = { steer: c.steer, throttle: 0, brake: 0, drift: false, item: false };
      this._updateKart(k, c, dt, racing);
    }
    this._collideKarts();
    this._updateProjectiles(dt);
    this._updateHazards(dt);
    this._updateItemBoxes(dt);
    this._updatePlaces();
    if (racing) this._checkFinish();

    // environment
    this.track.update(this.time);
    this._updateLightning(dt);
    this.particles.update(dt);
    this.glow.update(dt);
    this._updateCamera(dt, ctl);
    if (this.weather) this.weather.update(this.time, this.camera.position);
    const f = this.focus.pos;
    this.sun.position.set(f.x + 50, f.y + 110, f.z + 35);
    this.sun.target.position.set(f.x, f.y, f.z);
    this._updateAudio();
    if (this.hud && this.player) this._updateHud();
  }

  _setPhase(p) { this.phase = p; this.phaseTime = 0; }

  // ---------------------------------------------------------------- kart physics
  _updateKart(k, c, dt, racing) {
    const tr = this.track, st = k.stats;
    const fx = Math.sin(k.heading), fz = Math.cos(k.heading);
    const rx = -fz, rz = fx;
    // split velocity into forward / lateral
    k.vf = k.vx * fx + k.vz * fz;
    k.vl = k.vx * rx + k.vz * rz;

    k.boostTime = Math.max(0, k.boostTime - dt);
    k.shieldTime = Math.max(0, k.shieldTime - dt);
    if (k.spinTime > 0) {
      k.spinTime -= dt;
      k.spinAngle += dt * 14;
      c = { steer: 0, throttle: 0, brake: 0, drift: false, item: false };
      k.drift.active = false;
    } else k.spinAngle = damp(k.spinAngle, Math.round(k.spinAngle / (Math.PI * 2)) * Math.PI * 2, 10, dt);

    // roulette
    if (k.roulette > 0) {
      k.roulette -= dt;
      if (k.isPlayer && Math.floor(k.roulette * 14) !== k._rl) { k._rl = Math.floor(k.roulette * 14); this.audio.play('roulette'); }
      if (k.roulette <= 0) {
        k.item = k.rouletteItem; k.itemCount = k.item === 'triple' ? 3 : 1;
        k.itemHold = 0;
        if (k.isPlayer) this.audio.play('got');
      }
    }
    if (k.item) k.itemHold += dt;
    if (c.item && k.item && racing) this._useItem(k);

    const offroad = Math.abs(k.lat) > tr.halfWidth + 0.4;
    k.offroad = offroad;
    let top = st.top * (k.ai ? k.ai.skill * this._rubberBand(k) : 1);
    let accel = st.accel;
    if (k.boostTime > 0) { top *= 1 + 0.3 * k.boostPower; accel *= 3; }
    else if (offroad) top *= 0.55;
    if (k.finished && !k.ai) top *= 0.6;

    // throttle / brake
    if (c.throttle > 0) {
      if (k.vf < top) k.vf += accel * c.throttle * dt * Math.max(0.3, 1 - k.vf / top);
    } else if (c.brake > 0) {
      if (k.vf > 0.5) k.vf -= 40 * c.brake * dt;
      else k.vf = Math.max(-top * 0.35, k.vf - accel * 0.6 * dt);
    } else {
      k.vf -= Math.sign(k.vf) * Math.min(Math.abs(k.vf), 6 * dt);
    }
    if (k.boostTime > 0 && c.brake === 0) k.vf = Math.max(k.vf, Math.min(top, k.vf + accel * dt));
    if (k.vf > top) k.vf -= Math.min(k.vf - top, (offroad ? 30 : 12) * dt);
    // gravity on slopes
    k.vf -= (k.loc.grade || 0) * 9.8 * dt * 0.6;

    // drifting
    const d = k.drift;
    const dHeld = c.drift;
    if (dHeld && !k.driftHeld && k.hopY <= 0.01) { k.hopV = 4.2; }
    k.driftHeld = dHeld;
    if (!d.active && dHeld && Math.abs(c.steer) > 0.3 && k.vf > 13 && k.spinTime <= 0) {
      d.active = true; d.dir = Math.sign(c.steer); d.charge = 0; d.stage = 0;
    }
    if (d.active && (!dHeld || k.vf < 9)) {
      if (d.stage > 0 && k.vf >= 9) {
        this._boost(k, DRIFT_BOOST[d.stage - 1], 1.0 + d.stage * 0.04);
        if (k.isPlayer) this.audio.play('mini');
      }
      d.active = false; d.stage = 0; d.charge = 0;
    }
    let steer = c.steer;
    let turnRate = st.turn;
    let grip = st.grip;
    if (d.active) {
      steer = d.dir * (0.55 + 0.5 * c.steer * d.dir);
      turnRate *= 1.22;
      grip *= 0.28;
      d.charge += dt * (0.75 + 0.55 * Math.max(0, c.steer * d.dir));
      const ns = d.charge > DRIFT_STAGES[2] ? 3 : d.charge > DRIFT_STAGES[1] ? 2 : d.charge > DRIFT_STAGES[0] ? 1 : 0;
      if (ns !== d.stage && k.isPlayer) this.audio.play('mini');
      d.stage = ns;
    }
    k.steerS = damp(k.steerS, steer, 12, dt);
    const sf = clamp(k.vf / 9, -1, 1) * (1 - 0.22 * clamp(k.vf / st.top, 0, 1.3));
    k.heading -= k.steerS * turnRate * sf * dt;

    // lateral grip
    k.vl *= Math.exp(-grip * dt);
    if (offroad && !d.active) k.vl *= Math.exp(-4 * dt);
    const nfx = Math.sin(k.heading), nfz = Math.cos(k.heading);
    const nrx = -nfz, nrz = nfx;
    // keep the old lateral velocity in world space, then re-split with the new heading
    k.vx = fx * k.vf + rx * k.vl;
    k.vz = fz * k.vf + rz * k.vl;
    const vf2 = k.vx * nfx + k.vz * nfz, vl2 = k.vx * nrx + k.vz * nrz;
    const align = Math.exp(-(d.active ? 2.2 : 9) * dt);
    const vl3 = vl2 * align, vf3 = vf2 + Math.abs(vl2) * (1 - align) * 0.85 * Math.sign(vf2 || 1);
    k.vx = nfx * vf3 + nrx * vl3;
    k.vz = nfz * vf3 + nrz * vl3;

    // move
    k.pos.x += k.vx * dt;
    k.pos.z += k.vz * dt;
    // hop
    k.hopV -= 22 * dt;
    k.hopY = Math.max(0, k.hopY + k.hopV * dt);
    if (k.hopY === 0) k.hopV = 0;

    // track relation
    const L = tr.locate(k.pos.x, k.pos.y, k.pos.z, k.idx, k.loc);
    k.prevIdx = k.idx;
    k.idx = L.idx;
    k.lat = L.lat;
    k.dist = L.dist;
    const lim = tr.limit - 1.0;
    if (Math.abs(k.lat) > lim) {
      const sgn = Math.sign(k.lat);
      const over = k.lat - sgn * lim;
      k.pos.x -= L.rx * over; k.pos.z -= L.rz * over;
      k.lat = sgn * lim;
      const vn = k.vx * L.rx + k.vz * L.rz;
      if (vn * sgn > 0) {
        // remove the into-wall velocity (small bounce on hard hits); grazing costs little speed
        const hard = clamp(Math.abs(vn) / 12, 0, 1);
        k.vx -= L.rx * vn * (1 + 0.35 * hard); k.vz -= L.rz * vn * (1 + 0.35 * hard);
        const keep = 1 - 0.25 * hard;
        k.vx *= keep; k.vz *= keep;
        if (Math.abs(vn) > 7) {
          if (k.isPlayer) { this.audio.play('wall'); this.camShake = Math.max(this.camShake, 0.25); }
          this._sparks(k, sgn, 6);
        }
        // nudge heading parallel to the wall
        const tang = Math.atan2(L.tx, L.tz);
        const diff = wrapAngle(tang - k.heading);
        if (Math.abs(diff) < Math.PI / 2) k.heading += diff * Math.min(1, 3 * dt);
      }
    }
    k.pos.y = L.y + 0.02;

    // lap counting
    const n = tr.n;
    if (k.prevIdx > n * 0.8 && k.idx < n * 0.2) {
      k.lapCount++;
      if (k.lapCount > k.lapsDone) {
        k.lapsDone = k.lapCount;
        if (k.lapCount >= 1 && racing) {
          const lt = this.raceTime - k.lapStart;
          k.lapTimes.push(lt);
          k.bestLap = Math.min(k.bestLap, lt);
          k.lapStart = this.raceTime;
          if (k.lapCount >= this.laps && !k.finished) this._finishKart(k);
          else if (k.isPlayer) {
            if (k.lapCount === this.laps - 1) { this.hud?.banner('FINAL LAP!', 'final'); this.audio.play('final'); }
            else { this.hud?.banner(`LAP ${k.lapCount + 1}`, 'lap'); this.audio.play('lap'); }
          }
        } else if (k.lapCount === 0) k.lapStart = this.raceTime;
      }
    } else if (k.prevIdx < n * 0.2 && k.idx > n * 0.8) {
      k.lapCount--;
    }
    k.raceDist = k.lapCount * tr.length + k.dist;

    // wrong way
    const fwdDot = Math.sin(k.heading) * L.tx + Math.cos(k.heading) * L.tz;
    if (fwdDot < -0.3 && Math.abs(k.vf) > 4) k.wrongWay += dt; else k.wrongWay = Math.max(0, k.wrongWay - dt * 2);

    // boost pads
    for (const p of tr.boostPads) {
      const pd = tr.samples[p.idx].d;
      let dd = Math.abs(k.dist - pd); dd = Math.min(dd, tr.length - dd);
      if (dd < 3.2 && Math.abs(k.lat - p.lat) < 2.2 && k.boostTime < 0.9) {
        this._boost(k, 1.2, 1.1);
        if (k.isPlayer) this.audio.play('boost');
      }
    }

    // AI stuck recovery
    if (k.ai && racing && !k.finished) {
      if (Math.abs(k.vf) < 2.5 && k.spinTime <= 0) k.stuck += dt; else k.stuck = 0;
      if (k.stuck > 2.5) {
        const s = tr.samples[k.idx];
        k.heading = Math.atan2(s.tx, s.tz);
        k.pos.x -= L.rx * k.lat * 0.5; k.pos.z -= L.rz * k.lat * 0.5;
        k.stuck = 0;
      }
    }

    this._applyTransform(k, dt);
    this._kartEffects(k, dt);
  }

  _rubberBand(k) {
    if (!this.player || this.mode === 'attract') return 1;
    const gap = this.player.raceDist - k.raceDist; // + => AI behind player
    return 1 + clamp(gap / 160, -0.07, 0.12) * this.diff.rb;
  }

  _boost(k, time, power) {
    k.boostPower = k.boostTime > 0 ? Math.max(k.boostPower, power) : power;
    k.boostTime = Math.max(k.boostTime, time);
  }

  _applyTransform(k, dt) {
    const m = k.model;
    m.root.position.set(k.pos.x, k.pos.y + k.hopY + (m.hover ? 0.25 + Math.sin(this.time * 4 + k.id) * 0.06 : 0), k.pos.z);
    const grade = k.loc.grade || 0;
    m.root.rotation.order = 'YXZ';
    m.root.rotation.y = k.heading + k.spinAngle;
    m.root.rotation.x = -Math.atan(grade);
    // body lean & drift yaw
    const lean = clamp(-k.steerS * k.vf / 40, -1, 1) * 0.08;
    m.body.rotation.z = damp(m.body.rotation.z, lean, 8, dt);
    const dyaw = k.drift.active ? -k.drift.dir * 0.38 : 0;
    m.body.rotation.y = damp(m.body.rotation.y, dyaw, 8, dt);
    // squash when landing / hit
    k.squash = damp(k.squash, 0, 6, dt);
    m.body.scale.set(1 + k.squash * 0.2, 1 - k.squash * 0.3, 1 + k.squash * 0.1);
    // wheels
    k.wheelSpin += k.vf * dt;
    for (const w of m.wheels) {
      w.wheel.rotation.x = k.wheelSpin / w.r;
      if (w.front) w.pivot.rotation.y = -k.steerS * 0.45;
    }
    m.driver.rotation.z = -k.steerS * 0.15;
    // flames
    const boosting = k.boostTime > 0;
    for (const f of m.flames) {
      f.group.visible = boosting;
      if (boosting) {
        const s = 0.8 + Math.random() * 0.5;
        f.group.scale.set(s, s, s * (1 + k.boostPower * 0.3));
      }
    }
    m.shield.visible = k.shieldTime > 0;
    if (m.shield.visible) { m.shield.rotation.y += dt * 2; m.shield.material.opacity = 0.18 + Math.sin(this.time * 8) * 0.06 + (k.shieldTime < 1.5 ? Math.sin(this.time * 30) * 0.1 : 0); }
  }

  _kartEffects(k, dt) {
    const m = k.model;
    const near = k.pos.distanceToSquared(this.camera.position) < 120 * 120;
    if (!near) return;
    const fx = Math.sin(k.heading), fz = Math.cos(k.heading);
    // drift sparks from rear wheels
    if (k.drift.active && k.hopY < 0.05) {
      const col = DRIFT_COLORS[k.drift.stage];
      for (const side of [-1, 1]) {
        if (Math.random() < 0.7) {
          const ox = -fz * side * 0.9, oz = fx * side * 0.9;
          this.glow.emit(k.pos.x + ox - fx * 0.9, k.pos.y + 0.15, k.pos.z + oz - fz * 0.9,
            (Math.random() - 0.5) * 4 - fx * 3, Math.random() * 3 + 1, (Math.random() - 0.5) * 4 - fz * 3,
            col, k.drift.stage ? 0.35 : 0.2, 0.3, { gravity: 9 });
        }
      }
    }
    // boost exhaust
    if (k.boostTime > 0) {
      _v.set(0, 0, 0);
      for (const e of m.exhaust) {
        _v.copy(e); m.body.localToWorld(_v);
        this.glow.emit(_v.x, _v.y, _v.z, -fx * 8 + (Math.random() - 0.5) * 2, Math.random() * 2, -fz * 8 + (Math.random() - 0.5) * 2, Math.random() < 0.5 ? 0xff8a1a : 0xffd23f, 0.6, 0.25, { grow: -0.6 });
      }
    }
    // dust offroad / tire smoke
    if ((k.offroad && Math.abs(k.vf) > 6) || (k.drift.active && Math.random() < 0.3)) {
      if (Math.random() < 0.6) {
        const th = this.track.theme;
        const col = k.offroad ? new THREE.Color(th.shoulder).lerp(new THREE.Color(0xffffff), 0.3) : new THREE.Color(0xdddddd);
        this.particles.emit(k.pos.x - fx * 1.2 + (Math.random() - 0.5), k.pos.y + 0.3, k.pos.z - fz * 1.2 + (Math.random() - 0.5),
          (Math.random() - 0.5) * 2, 1 + Math.random(), (Math.random() - 0.5) * 2, col, 1.0, 0.8, { grow: 2, alpha: 0.6 });
      }
    }
    // spin stars
    if (k.spinTime > 0 && Math.random() < 0.5) {
      this.glow.emit(k.pos.x, k.pos.y + 2, k.pos.z, (Math.random() - 0.5) * 3, 2, (Math.random() - 0.5) * 3, 0xffe25a, 0.4, 0.5);
    }
  }

  _sparks(k, side, n) {
    const L = k.loc;
    for (let i = 0; i < n; i++) {
      this.glow.emit(k.pos.x + L.rx * side * 1, k.pos.y + 0.5, k.pos.z + L.rz * side * 1,
        (Math.random() - 0.5) * 8 - L.rx * side * 3, Math.random() * 5, (Math.random() - 0.5) * 8 - L.rz * side * 3, 0xffd27a, 0.25, 0.4, { gravity: 12 });
    }
  }

  // ---------------------------------------------------------------- AI
  _aiControls(k, dt) {
    const tr = this.track, ai = k.ai || (k.ai = this._makeAI(k.id));
    const W = tr.halfWidth;
    const look = 9 + Math.max(0, k.vf) * 0.5;
    // curvature ahead -> racing line toward the inside
    let curvSum = 0;
    const s0 = k.dist;
    for (let d = 8; d <= 40; d += 8) curvSum += tr.sampleAtDist(s0 + d).curv;
    const curvAvg = curvSum / 5;
    let lat = ai.baseLat * W + Math.sin(this.time * ai.wob + ai.phase) * W * 0.18 + clamp(curvAvg * 32, -1, 1) * W * 0.55;
    // dodge hazards ahead
    for (const h of this.hazards) {
      let dd = h.d - k.dist; if (dd < -tr.length / 2) dd += tr.length;
      if (dd > 2 && dd < 28 && Math.abs(h.lat - lat) < 3.2) lat = h.lat + (h.lat > 0 ? -4 : 4);
    }
    // dodge karts right ahead
    for (const o of this.karts) {
      if (o === k) continue;
      let dd = o.dist - k.dist; if (dd < -tr.length / 2) dd += tr.length;
      if (dd > 0 && dd < 9 && Math.abs(o.lat - lat) < 2.2 && k.vf > o.vf) lat += o.lat > k.lat ? -2.5 : 2.5;
    }
    lat = clamp(lat, -W + 1.5, W - 1.5);
    const tgt = tr.pointAt(s0 + look, lat, _v2);
    const desired = Math.atan2(tgt.x - k.pos.x, tgt.z - k.pos.z);
    const diff = wrapAngle(desired - k.heading);
    let steer = clamp(-diff * 2.6, -1, 1);

    // speed: look at the bend sharpness further ahead
    const a = tr.sampleAtDist(s0 + 6), b = tr.sampleAtDist(s0 + 10 + k.vf * 1.1);
    const bend = Math.abs(Math.atan2(a.tx * b.tz - a.tz * b.tx, a.tx * b.tx + a.tz * b.tz));
    const want = k.stats.top * clamp(1.18 - bend * 0.5, 0.55, 1.1);
    let throttle = 1, brake = 0;
    if (k.vf > want + 3 && k.boostTime <= 0) { throttle = 0; brake = k.vf > want + 8 ? 0.6 : 0; }
    if (Math.abs(diff) > 1.6) { throttle = 0.4; }

    // drifting through long bends
    let drift = false;
    if (k.drift.active) {
      drift = Math.sign(-diff) === k.drift.dir || Math.abs(diff) < 0.06 ? bend > 0.25 || k.drift.stage < 1 : false;
      if (Math.sign(steer) !== k.drift.dir && Math.abs(steer) > 0.5) drift = false;
    } else if (bend > 0.55 && Math.abs(steer) > 0.45 && k.vf > 18 && this.rng() < dt * 3 * this.diff.ai) {
      drift = true;
    }

    // items
    let item = false;
    if (k.item && k.itemHold > ai.itemDelay / this.diff.aiItems) {
      item = this._aiWantsItem(k, bend);
      if (item) ai.itemDelay = this.rng.range(0.5, 3);
    }
    return { steer, throttle, brake, drift, item };
  }

  _aiWantsItem(k, bend) {
    const it = k.item;
    if (it === 'nitro' || it === 'triple') return bend < 0.25;
    if (it === 'shield' || it === 'lightning') return true;
    const ahead = this._kartAhead(k);
    if (it === 'rocket') return !!ahead && this._gap(k, ahead) < 90;
    if (it === 'bomb') return !!ahead && this._gap(k, ahead) < 35;
    if (it === 'oil') {
      const behind = this.karts.find((o) => o.place === k.place + 1);
      return (behind && this._gap(behind, k) < 18) || k.itemHold > 9;
    }
    return k.itemHold > 6;
  }

  _gap(a, b) { return b.raceDist - a.raceDist; }
  _kartAhead(k) { return this.karts.find((o) => o.place === k.place - 1 && !o.finished) || null; }

  // ---------------------------------------------------------------- items
  _rollItem(k) {
    const n = this.karts.length;
    const p = n > 1 ? (k.place - 1) / (n - 1) : 0;
    let table;
    if (p < 0.2) table = { oil: 35, bomb: 20, shield: 20, nitro: 25 };
    else if (p < 0.65) table = { nitro: 25, rocket: 25, bomb: 20, oil: 15, shield: 10, triple: 5 };
    else table = { triple: 30, rocket: 28, nitro: 15, shield: 10, bomb: 7, lightning: p > 0.8 ? 10 : 0 };
    const total = Object.values(table).reduce((a, b) => a + b, 0);
    let r = this.rng() * total;
    for (const [key, w] of Object.entries(table)) { if ((r -= w) <= 0) return key; }
    return 'nitro';
  }

  _useItem(k) {
    const it = k.item;
    const tr = this.track;
    const consume = () => { k.itemCount--; if (k.itemCount <= 0) { k.item = null; k.itemCount = 0; } };
    if (it === 'nitro' || it === 'triple') {
      this._boost(k, 1.5, 1.12);
      if (k.isPlayer) this.audio.play('boost');
      consume();
    } else if (it === 'shield') {
      k.shieldTime = 8;
      if (k.isPlayer) this.audio.play('shield');
      consume();
    } else if (it === 'oil') {
      const d = k.dist - 3.5;
      const p = tr.pointAt(d, k.lat, new THREE.Vector3());
      this._addOil(p, d, k.lat, k);
      if (this._audible(k)) this.audio.play('drop');
      consume();
    } else if (it === 'rocket' || it === 'bomb') {
      const target = it === 'rocket' ? this._kartAhead(k) : null;
      const mesh = this._projectileMesh(it);
      this.scene.add(mesh);
      this.projectiles.push({
        type: it, owner: k, target, d: k.dist + 3, lat: k.lat,
        speed: it === 'rocket' ? Math.max(70, k.vf + 32) : Math.max(45, k.vf + 22), life: it === 'rocket' ? 8 : 2.4, age: 0, mesh, y: 0,
      });
      if (this._audible(k)) this.audio.play('fire');
      consume();
    } else if (it === 'lightning') {
      for (const o of this.karts) {
        if (o === k || o.place > k.place || o.finished) continue;
        this._hit(o, 0.9, true);
      }
      this.lightning = 0.35;
      this.audio.play('thunder');
      consume();
    }
  }

  _audible(k) { return k.pos.distanceToSquared(this.camera.position) < 80 * 80; }

  _projectileMesh(type) {
    const g = new THREE.Group();
    if (type === 'rocket') {
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.3, 1.4, 10), new THREE.MeshStandardMaterial({ color: 0xe8312f, metalness: 0.4, roughness: 0.3 }));
      body.rotation.x = Math.PI / 2;
      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.5, 10), new THREE.MeshStandardMaterial({ color: 0xffffff }));
      nose.rotation.x = Math.PI / 2; nose.position.z = 0.95;
      for (let i = 0; i < 3; i++) {
        const f = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.5, 0.4), new THREE.MeshStandardMaterial({ color: 0xffd23f }));
        f.rotation.z = (i / 3) * Math.PI * 2; f.position.z = -0.55;
        f.translateY(0.3);
        g.add(f);
      }
      g.add(body, nose);
    } else {
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.6, 16, 12), new THREE.MeshStandardMaterial({ color: 0x222228, metalness: 0.5, roughness: 0.3 }));
      const fuse = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.4, 6), new THREE.MeshStandardMaterial({ color: 0xaa8855 }));
      fuse.position.y = 0.7;
      const spark = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffd23f }));
      spark.position.y = 0.92;
      g.add(ball, fuse, spark);
    }
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    return g;
  }

  _addOil(p, d, lat, owner) {
    const mesh = new THREE.Mesh(new THREE.CircleGeometry(1.6, 20), new THREE.MeshStandardMaterial({ color: 0x111116, roughness: 0.05, metalness: 0.8 }));
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(p.x, p.y + 0.11, p.z);
    mesh.scale.set(1, 1.2, 1);
    const sheen = new THREE.Mesh(new THREE.CircleGeometry(0.7, 16), new THREE.MeshBasicMaterial({ color: 0x6a3aff, transparent: true, opacity: 0.35 }));
    sheen.position.set(0.3, 0.2, 0.01);
    mesh.add(sheen);
    this.scene.add(mesh);
    this.hazards.push({ type: 'oil', mesh, d: ((d % this.track.length) + this.track.length) % this.track.length, lat, owner, age: 0, pos: mesh.position });
  }

  _updateProjectiles(dt) {
    const tr = this.track;
    for (const p of this.projectiles) {
      p.age += dt; p.life -= dt;
      p.d += p.speed * dt;
      if (p.type === 'rocket' && p.target && !p.target.finished) {
        let dd = p.target.dist - (p.d % tr.length); if (dd < -tr.length / 2) dd += tr.length; if (dd > tr.length / 2) dd -= tr.length;
        p.lat = damp(p.lat, p.target.lat, dd < 40 ? 8 : 2, dt);
        if (dd < 0 && dd > -6) p.d = p.target.dist + Math.max(dd, -2); // don't overshoot
      }
      const pt = tr.pointAt(p.d, p.lat, _v);
      const yb = p.type === 'bomb' ? 0.6 + Math.abs(Math.sin(p.age * 6)) * 1.2 : 0.8;
      p.mesh.position.set(pt.x, pt.y + yb, pt.z);
      const s = tr.samples[pt.idx];
      p.mesh.rotation.y = Math.atan2(s.tx, s.tz);
      if (p.type === 'bomb') p.mesh.rotation.x += dt * 10;
      // trail
      this.glow.emit(pt.x - s.tx * 0.8, pt.y + yb, pt.z - s.tz * 0.8, (Math.random() - 0.5), Math.random(), (Math.random() - 0.5), p.type === 'rocket' ? 0xff8a1a : 0xffd23f, 0.5, 0.3, { grow: -0.5 });
      // hits
      for (const k of this.karts) {
        if (k === p.owner && p.age < 0.6) continue;
        if (k.pos.distanceToSquared(p.mesh.position) < (p.type === 'bomb' ? 4 : 3.2)) { p.life = 0; p.hitKart = k; break; }
      }
      if (p.life <= 0) {
        if (p.type === 'bomb') this._explode(p.mesh.position, p.owner);
        else if (p.hitKart) { this._hit(p.hitKart, 1.4); this._burst(p.mesh.position, 0xff6a1a, 30); }
        this.scene.remove(p.mesh);
        p.dead = true;
      }
    }
    this.projectiles = this.projectiles.filter((p) => !p.dead);
  }

  _explode(pos, owner) {
    this._burst(pos, 0xff7a1a, 60, 14);
    this._burst(pos, 0xffe25a, 30, 8);
    for (let i = 0; i < 20; i++) this.particles.emit(pos.x, pos.y, pos.z, (Math.random() - 0.5) * 6, Math.random() * 5, (Math.random() - 0.5) * 6, 0x555555, 2, 1.2, { grow: 2.5, alpha: 0.6 });
    if (pos.distanceToSquared(this.camera.position) < 90 * 90) { this.audio.play('explode'); this.camShake = Math.max(this.camShake, 0.5); }
    for (const k of this.karts) if (k.pos.distanceToSquared(pos) < 7 * 7) this._hit(k, 1.5);
  }

  _burst(pos, color, n, speed = 8) {
    for (let i = 0; i < n; i++) {
      this.glow.emit(pos.x, pos.y, pos.z, (Math.random() - 0.5) * speed, Math.random() * speed * 0.8, (Math.random() - 0.5) * speed, color, 0.6, 0.6, { gravity: 6 });
    }
  }

  _updateHazards(dt) {
    for (const h of this.hazards) {
      h.age += dt;
      for (const k of this.karts) {
        if (k === h.owner && h.age < 1) continue;
        if (k.hopY > 0.6) continue;
        const dx = k.pos.x - h.pos.x, dz = k.pos.z - h.pos.z;
        if (dx * dx + dz * dz < 2.3 * 2.3) { this._hit(k, 1.2); h.dead = true; break; }
      }
      if (h.age > 90) h.dead = true;
      if (h.dead) this.scene.remove(h.mesh);
    }
    this.hazards = this.hazards.filter((h) => !h.dead);
  }

  _hit(k, time, light = false) {
    if (k.shieldTime > 0) {
      k.shieldTime = 0;
      if (k.isPlayer) this.audio.play('shield');
      return;
    }
    if (k.spinTime > 0) return;
    k.spinTime = time;
    const keep = light ? 0.5 : 0.25;
    k.vx *= keep; k.vz *= keep;
    k.boostTime = 0;
    k.drift.active = false;
    k.squash = 1;
    if (!light) k.hopV = 6;
    if (k.isPlayer) { this.audio.play('hit'); this.camShake = 0.6; }
    else if (this._audible(k)) this.audio.play('bump');
  }

  _updateItemBoxes(dt) {
    for (const b of this.itemBoxes) {
      const m = b.mesh;
      m.rotation.y += dt * 1.5;
      m.rotation.x += dt * 0.7;
      if (!b.active) {
        b.timer -= dt;
        const s = clamp(1 - b.timer / 0.4, 0, 1);
        if (b.timer <= 0.4) { m.visible = true; m.scale.setScalar(Math.max(0.01, s)); }
        if (b.timer <= 0) { b.active = true; m.scale.setScalar(1); }
        continue;
      }
      m.position.y = b.base + Math.sin(this.time * 2 + m.position.x) * 0.2;
      for (const k of this.karts) {
        if (k.pos.distanceToSquared(m.position) > 2.6 * 2.6 + 1.5) continue;
        b.active = false; b.timer = 2.5; m.visible = false;
        this._burst(m.position, 0xffffff, 16, 6);
        if (!k.item && k.roulette <= 0) {
          k.roulette = k.isPlayer ? 1.4 : 0.8;
          k.rouletteItem = this._rollItem(k);
          if (k.isPlayer) this.audio.play('item');
        }
        break;
      }
    }
  }

  // ---------------------------------------------------------------- collisions
  _collideKarts() {
    const ks = this.karts;
    for (let i = 0; i < ks.length; i++) for (let j = i + 1; j < ks.length; j++) {
      const a = ks[i], b = ks[j];
      const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
      const dy = b.pos.y - a.pos.y;
      if (Math.abs(dy) > 2.5) continue;
      const d2 = dx * dx + dz * dz;
      const R = 2.1;
      if (d2 > R * R || d2 < 1e-6) continue;
      const d = Math.sqrt(d2), nx = dx / d, nz = dz / d;
      const ma = a.stats.mass, mb = b.stats.mass;
      const pen = R - d;
      a.pos.x -= nx * pen * mb / (ma + mb); a.pos.z -= nz * pen * mb / (ma + mb);
      b.pos.x += nx * pen * ma / (ma + mb); b.pos.z += nz * pen * ma / (ma + mb);
      const rv = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
      if (rv < 0) {
        const jimp = -(1.5) * rv / (1 / ma + 1 / mb);
        a.vx -= (jimp / ma) * nx; a.vz -= (jimp / ma) * nz;
        b.vx += (jimp / mb) * nx; b.vz += (jimp / mb) * nz;
        if ((a.isPlayer || b.isPlayer) && rv < -3) { this.audio.play('bump'); this.camShake = Math.max(this.camShake, 0.15); }
        if (rv < -4) {
          this.glow.emit((a.pos.x + b.pos.x) / 2, a.pos.y + 0.6, (a.pos.z + b.pos.z) / 2, 0, 3, 0, 0xffffff, 0.6, 0.25);
        }
      }
    }
  }

  // ---------------------------------------------------------------- standings
  _updatePlaces() {
    const sorted = [...this.karts].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.raceDist - a.raceDist;
    });
    sorted.forEach((k, i) => (k.place = i + 1));
    this.order = sorted;
  }

  _finishKart(k) {
    k.finished = true;
    k.finishTime = this.raceTime;
    this.finishedOrder.push(k);
    if (k.isPlayer) {
      this.audio.play('finish');
      this.hud?.banner(this.mode === 'tt' ? 'FINISH!' : `${k.place === 1 ? '1st' : k.place === 2 ? '2nd' : k.place === 3 ? '3rd' : k.place + 'th'} PLACE!`, 'finish');
      this._setPhase('finished');
      k.ai = this._makeAI(k.id); // computer drives the cool-down lap
      k.ai.skill = 0.8;
    }
  }

  _checkFinish() {
    if (this.mode === 'attract') {
      // restart karts that finish so the demo goes on forever
      for (const k of this.karts) if (k.finished) { k.finished = false; k.lapCount = 0; k.lapsDone = 0; }
      return;
    }
    if (this.phase === 'finished' && this.phaseTime > 4 && !this._reported) {
      this._reported = true;
      this.onFinish?.(this.results());
    }
  }

  results() {
    const avg = (k) => Math.max(10, (k.raceDist + 10) / Math.max(1, this.raceTime));
    const total = this.laps * this.track.length;
    const list = this.karts.map((k) => ({
      kart: k, name: k.name, def: k.def, isPlayer: k.isPlayer,
      time: k.finished ? k.finishTime : this.raceTime + (total - k.raceDist) / avg(k),
      bestLap: k.bestLap, lapTimes: k.lapTimes, estimated: !k.finished,
    }));
    list.sort((a, b) => a.time - b.time);
    list.forEach((r, i) => (r.place = i + 1));
    return list;
  }

  // ---------------------------------------------------------------- camera
  _placeCameraBehind(k, snap) {
    const fx = Math.sin(this.camYaw), fz = Math.cos(this.camYaw);
    this.camera.position.set(k.pos.x - fx * 7, k.pos.y + 3.2, k.pos.z - fz * 7);
    this.camera.lookAt(k.pos.x + fx * 4, k.pos.y + 1.2, k.pos.z + fz * 4);
  }

  _updateCamera(dt, ctl) {
    const cam = this.camera;
    let k = this.focus;
    if (this.mode === 'attract') {
      // follow the leader, switching shots
      this.camTimer -= dt;
      if (this.camTimer <= 0 || !this._attractTarget) {
        this.camTimer = 6 + Math.random() * 3;
        this.camMode = (this.camMode + 1) % 3;
        this._attractTarget = this.order ? this.order[Math.floor(Math.random() * Math.min(4, this.order.length))] : this.karts[0];
        if (this.camMode === 2) {
          const ahead = this.track.pointAt(this._attractTarget.dist + 60, (Math.random() < 0.5 ? -1 : 1) * (this.track.limit + 4));
          this._trackside = ahead.clone().add(new THREE.Vector3(0, 2.5 + Math.random() * 3, 0));
        }
      }
      k = this.focus = this._attractTarget;
      if (this.camMode === 2) {
        cam.position.copy(this._trackside);
        cam.lookAt(k.pos.x, k.pos.y + 1, k.pos.z);
        cam.fov = 45; cam.updateProjectionMatrix();
        if (cam.position.distanceTo(k.pos) > 140) this.camTimer = 0;
        return;
      }
      if (this.camMode === 1) {
        const a = this.time * 0.3;
        const r = 9;
        _v.set(k.pos.x + Math.sin(a) * r, k.pos.y + 2.5, k.pos.z + Math.cos(a) * r);
        cam.position.lerp(_v, 1 - Math.exp(-6 * dt));
        cam.lookAt(k.pos.x, k.pos.y + 0.9, k.pos.z);
        cam.fov = 60; cam.updateProjectionMatrix();
        return;
      }
    }
    if (this.phase === 'intro') {
      // sweeping fly-in to the grid
      const t = clamp(this.phaseTime / 3.2, 0, 1);
      const e = 1 - Math.pow(1 - t, 3);
      const fx = Math.sin(k.heading), fz = Math.cos(k.heading);
      const ang = (1 - e) * 2.4;
      const r = lerp(40, 7, e);
      const ox = Math.sin(k.heading + Math.PI + ang) * r, oz = Math.cos(k.heading + Math.PI + ang) * r;
      cam.position.set(k.pos.x + ox, k.pos.y + lerp(22, 3.2, e), k.pos.z + oz);
      cam.lookAt(k.pos.x + fx * 4 * e, k.pos.y + 1.2, k.pos.z + fz * 4 * e);
      cam.fov = 72; cam.updateProjectionMatrix();
      this.camYaw = k.heading;
      return;
    }
    if (this.phase === 'finished' && k.isPlayer) {
      const a = this.phaseTime * 0.35 + k.heading + 0.8;
      _v.set(k.pos.x + Math.sin(a) * 8, k.pos.y + 2.6, k.pos.z + Math.cos(a) * 8);
      cam.position.lerp(_v, 1 - Math.exp(-4 * dt));
      cam.lookAt(k.pos.x, k.pos.y + 1, k.pos.z);
      return;
    }
    // chase cam
    const velYaw = Math.hypot(k.vx, k.vz) > 3 ? Math.atan2(k.vx, k.vz) : k.heading;
    const blend = k.vf < -1 ? k.heading : wrapAngle(k.heading + wrapAngle(velYaw - k.heading) * 0.5);
    this.camYaw += wrapAngle(blend - this.camYaw) * (1 - Math.exp(-5 * dt));
    let yaw = this.camYaw;
    if (ctl && ctl.look && k.isPlayer) yaw += Math.PI;
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const sp = clamp(Math.abs(k.vf) / k.stats.top, 0, 1.4);
    const dist = 6.4 + sp * 1.2 + (k.boostTime > 0 ? 1 : 0);
    const h = 2.7 + sp * 0.3;
    _v.set(k.pos.x - fx * dist, k.pos.y + h + k.hopY * 0.3, k.pos.z - fz * dist);
    cam.position.x = _v.x; cam.position.z = _v.z;
    cam.position.y = damp(cam.position.y, _v.y, 8, dt);
    if (this.camShake > 0) {
      this.camShake = Math.max(0, this.camShake - dt);
      cam.position.x += (Math.random() - 0.5) * this.camShake;
      cam.position.y += (Math.random() - 0.5) * this.camShake;
    }
    cam.lookAt(k.pos.x + fx * 4, k.pos.y + 1.3, k.pos.z + fz * 4);
    const fov = 70 + sp * 8 + (k.boostTime > 0 ? 8 : 0);
    cam.fov = damp(cam.fov, fov, 4, dt);
    cam.updateProjectionMatrix();
  }

  _updateLightning(dt) {
    const th = this.track.theme;
    if (th.lightning) {
      this.nextLightning -= dt;
      if (this.nextLightning <= 0) { this.nextLightning = 7 + Math.random() * 10; this.lightning = 0.4; setTimeout(() => this.audio.play('thunder'), 400 + Math.random() * 800); }
    }
    if (this.lightning > 0) {
      this.lightning -= dt;
      const flash = this.lightning > 0 && Math.sin(this.lightning * 60) > 0 ? 2.5 : 0;
      this.hemi.intensity = this.baseHemi + flash;
    } else this.hemi.intensity = this.baseHemi;
  }

  _updateAudio() {
    const cam = this.camera.position;
    for (const k of this.karts) {
      const d = k.pos.distanceTo(cam);
      const vol = k === this.focus ? 1 : clamp(1 - d / 45, 0, 1) * 0.5;
      this.audio.engine(k.id, clamp(Math.abs(k.vf) / 45, 0, 1.3), this.mode === 'attract' ? vol * 0.25 : vol, k.boostTime > 0);
    }
  }

  _updateHud() {
    const p = this.player;
    this.hud.update({
      place: p.place, total: this.karts.length,
      lap: clamp(p.lapCount + 1, 1, this.laps), laps: this.laps,
      time: this.raceTime, lapTime: this.raceTime - p.lapStart, bestLap: p.bestLap,
      speed: Math.max(0, p.vf) * 3.6, speedRatio: clamp(p.vf / (p.stats.top * 1.3), 0, 1),
      item: p.item, itemCount: p.itemCount, roulette: p.roulette > 0, driftStage: p.drift.active ? p.drift.stage : -1,
      driftCharge: p.drift.active ? p.drift.charge : 0,
      wrongWay: p.wrongWay > 1.2, mode: this.mode, phase: this.phase,
      order: this.order,
    });
    this.hud.minimap(this.track, this.karts, this.player, this.itemBoxes, this.hazards);
  }

  dispose() {
    this.audio.stopEngines();
    for (const k of this.karts) this.scene.remove(k.model.root);
    this.scene.traverse((o) => {
      if (o.isMesh || o.isPoints || o.isLineSegments) {
        if (this.track.group !== o && !isDescendant(o, this.track.group)) {
          o.geometry?.dispose();
        }
      }
    });
    this.track.dispose();
  }
}

function isDescendant(o, root) {
  while (o) { if (o === root) return true; o = o.parent; }
  return false;
}

export { ITEM_KEYS };
