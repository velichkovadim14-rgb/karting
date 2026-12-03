import { ITEMS } from './race.js';
import { formatTime, ordinal, cssColor } from './util.js';

const ROULETTE_ICONS = Object.values(ITEMS).map((i) => i.icon);

export class Hud {
  constructor(root) {
    this.root = root;
    this.el = (id) => root.querySelector('#' + id);
    this.pos = this.el('hud-pos');
    this.posSuffix = this.el('hud-pos-suf');
    this.lap = this.el('hud-lap');
    this.time = this.el('hud-time');
    this.lapTime = this.el('hud-laptime');
    this.itemIcon = this.el('hud-item-icon');
    this.itemCount = this.el('hud-item-count');
    this.itemBox = this.el('hud-item');
    this.speed = this.el('hud-speed');
    this.speedBar = this.el('hud-speedbar');
    this.drift = this.el('hud-drift');
    this.driftFill = this.el('hud-drift-fill');
    this.banner_ = this.el('hud-banner');
    this.wrong = this.el('hud-wrong');
    this.standings = this.el('hud-standings');
    this.mapCanvas = this.el('hud-map');
    this.mapCtx = this.mapCanvas.getContext('2d');
    this.mapTrack = null;
    this.last = {};
  }

  show(on) { this.root.classList.toggle('hidden', !on); }

  reset() {
    this.mapTrack = null;
    this.banner_.className = '';
    this.banner_.textContent = '';
    this.last = {};
  }

  banner(text, kind = '') {
    const b = this.banner_;
    b.textContent = text;
    b.className = '';
    void b.offsetWidth; // restart animation
    b.className = 'show ' + kind;
  }

  update(s) {
    const set = (key, v, fn) => { if (this.last[key] !== v) { this.last[key] = v; fn(v); } };
    const tt = s.mode === 'tt';
    set('place', tt ? '' : s.place, (v) => {
      this.pos.textContent = v === '' ? '' : v;
      this.posSuffix.textContent = v === '' ? '' : ordinal(v).replace(String(v), '');
      this.pos.parentElement.dataset.place = v;
    });
    set('lap', `${s.lap}/${s.laps}`, (v) => (this.lap.innerHTML = `<small>LAP</small> ${v}`));
    this.time.textContent = formatTime(s.phase === 'race' || s.phase === 'finished' ? s.time : 0);
    this.lapTime.textContent = (isFinite(s.bestLap) ? 'BEST ' + formatTime(s.bestLap) : '');
    set('speed', Math.round(s.speed), (v) => (this.speed.textContent = v));
    this.speedBar.style.transform = `scaleX(${s.speedRatio.toFixed(3)})`;

    // item slot
    if (s.roulette) {
      const i = Math.floor(performance.now() / 70) % ROULETTE_ICONS.length;
      this.itemIcon.textContent = ROULETTE_ICONS[i];
      this.itemBox.classList.add('spin');
      this.itemCount.textContent = '';
    } else {
      this.itemBox.classList.remove('spin');
      set('item', s.item + s.itemCount, () => {
        this.itemIcon.textContent = s.item ? ITEMS[s.item].icon : '';
        this.itemCount.textContent = s.item && s.itemCount > 1 ? '×' + s.itemCount : '';
        this.itemBox.classList.toggle('has', !!s.item);
      });
    }

    // drift meter
    set('drift', s.driftStage, (v) => {
      this.drift.classList.toggle('active', v >= 0);
      this.drift.dataset.stage = v;
    });
    if (s.driftStage >= 0) this.driftFill.style.transform = `scaleX(${Math.min(1, s.driftCharge / 3.3).toFixed(3)})`;

    set('wrong', s.wrongWay && s.phase === 'race', (v) => this.wrong.classList.toggle('show', v));

    // standings
    if (!tt && s.order) {
      const key = s.order.map((k) => k.id).join(',');
      set('order', key, () => {
        this.standings.innerHTML = s.order.map((k) =>
          `<div class="row ${k.isPlayer ? 'me' : ''}"><span class="p">${k.place}</span><span class="sw" style="background:${cssColor(k.def.color)}"></span><span class="n">${k.name}</span></div>`).join('');
      });
    } else set('order', '', () => (this.standings.innerHTML = ''));
  }

  minimap(track, karts, player, boxes, hazards) {
    const c = this.mapCanvas, ctx = this.mapCtx;
    const W = c.width, H = c.height;
    if (this.mapTrack !== track) {
      this.mapTrack = track;
      const b = track.bounds;
      const pad = 14;
      const sx = (W - pad * 2) / (b.maxX - b.minX), sz = (H - pad * 2) / (b.maxZ - b.minZ);
      const s = Math.min(sx, sz);
      // map: world +x -> screen left (so that driving feels right when looking from above, north = -z)
      this.proj = (x, z) => [W / 2 - (x - b.cx) * s, H / 2 - (z - b.cz) * s];
      const off = document.createElement('canvas');
      off.width = W; off.height = H;
      const o = off.getContext('2d');
      o.lineJoin = 'round';
      const path = () => {
        o.beginPath();
        track.samples.forEach((p, i) => { const [x, y] = this.proj(p.x, p.z); i ? o.lineTo(x, y) : o.moveTo(x, y); });
        o.closePath();
      };
      o.strokeStyle = 'rgba(0,0,0,0.55)'; o.lineWidth = 9; path(); o.stroke();
      o.strokeStyle = 'rgba(255,255,255,0.9)'; o.lineWidth = 5; path(); o.stroke();
      const s0 = track.samples[0];
      const [x0, y0] = this.proj(s0.x, s0.z);
      o.fillStyle = '#ff3355'; o.fillRect(x0 - 4, y0 - 4, 8, 8);
      this.mapBg = off;
    }
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(this.mapBg, 0, 0);
    for (const h of hazards) {
      const [x, y] = this.proj(h.pos.x, h.pos.z);
      ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(x, y, 2.5, 0, 7); ctx.fill();
    }
    const sorted = [...karts].sort((a, b) => (a.isPlayer ? 1 : 0) - (b.isPlayer ? 1 : 0));
    for (const k of sorted) {
      const [x, y] = this.proj(k.pos.x, k.pos.z);
      ctx.fillStyle = cssColor(k.def.color);
      ctx.strokeStyle = k.isPlayer ? '#fff' : 'rgba(0,0,0,0.7)';
      ctx.lineWidth = k.isPlayer ? 3 : 1.5;
      ctx.beginPath(); ctx.arc(x, y, k.isPlayer ? 6 : 4.5, 0, 7); ctx.fill(); ctx.stroke();
    }
  }
}

/** Draw a small track outline (for menus). */
export function drawTrackThumb(canvas, samples, color = '#fff') {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const s of samples) { minX = Math.min(minX, s.x); maxX = Math.max(maxX, s.x); minZ = Math.min(minZ, s.z); maxZ = Math.max(maxZ, s.z); }
  const pad = 10;
  const sc = Math.min((W - pad * 2) / (maxX - minX), (H - pad * 2) / (maxZ - minZ));
  const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
  const proj = (x, z) => [W / 2 - (x - cx) * sc, H / 2 - (z - cz) * sc];
  ctx.clearRect(0, 0, W, H);
  ctx.lineJoin = 'round';
  const path = () => {
    ctx.beginPath();
    samples.forEach((p, i) => { const [x, y] = proj(p.x, p.z); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
    ctx.closePath();
  };
  ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 8; path(); ctx.stroke();
  ctx.strokeStyle = color; ctx.lineWidth = 4; path(); ctx.stroke();
  const [x0, y0] = proj(samples[0].x, samples[0].z);
  ctx.fillStyle = '#ff3355'; ctx.beginPath(); ctx.arc(x0, y0, 4, 0, 7); ctx.fill();
}
