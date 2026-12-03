import * as THREE from 'three';
import { KARTS, STYLE_NAMES } from './data/karts.js';
import { TRACKS, CUPS, trackById } from './data/tracks.js';
import { THEMES } from './data/themes.js';
import { Track } from './track.js';
import { buildPath } from './trackPath.js';
import { Race, POINTS, ITEMS } from './race.js';
import { Hud, drawTrackThumb } from './hud.js';
import { Garage } from './garage.js';
import { Input } from './input.js';
import { Audio } from './audio.js';
import { formatTime, ordinal, cssColor } from './util.js';

// ------------------------------------------------------------------ persistence
const store = {
  get(k, d) { try { const v = localStorage.getItem('kf_' + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('kf_' + k, JSON.stringify(v)); } catch { /* private mode */ } },
};
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
const settings = Object.assign({ difficulty: 'normal', laps: 3, opponents: 7, music: 0.35, sfx: 0.7, shadows: true, quality: isTouch ? 1.25 : 2, touch: 'auto' }, store.get('settings', {}));
const records = store.get('records', {}); // trackId -> { lap, race }
const trophies = store.get('trophies', {}); // `${cup}_${diff}` -> best place
let selectedKart = store.get('kart', 'blaze');

// ------------------------------------------------------------------ core objects
const canvas = document.getElementById('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
const audio = new Audio();
audio.setVolumes(settings.sfx, settings.music);
const input = new Input();
const hud = new Hud(document.getElementById('hud'));
const garage = new Garage();
const screens = document.getElementById('screens');
const loading = document.getElementById('loading');
const touchEl = document.getElementById('touch');
input.bindTouch(touchEl);
document.getElementById('hud-pause').addEventListener('click', () => { if (race && race.phase !== 'finished' && current?.name === 'race') setPaused(true); });

let race = null;         // the race being played
let attract = null;      // demo race behind the menus
let view = 'attract';    // what the canvas shows: 'attract' | 'race' | 'garage'
let paused = false;
let current = null;      // current screen name
let gp = null;           // grand prix state
let lastRaceCfg = null;

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, settings.quality));
  renderer.setSize(w, h, false);
  for (const r of [race, attract]) if (r) { r.camera.aspect = w / h; r.camera.updateProjectionMatrix(); }
  garage.frame(w / h);
}
window.addEventListener('resize', resize);

// ------------------------------------------------------------------ helpers
const $ = (sel, root = screens) => root.querySelector(sel);
const $$ = (sel, root = screens) => [...root.querySelectorAll(sel)];
const kartById = (id) => KARTS.find((k) => k.id === id) || KARTS[0];
function statBars(stats) {
  return ['speed', 'accel', 'handling', 'weight'].map((s) => `
    <div class="stat"><span>${{ speed: 'Speed', accel: 'Accel', handling: 'Handling', weight: 'Weight' }[s]}</span>
    <div class="bar"><i style="width:${stats[s] * 10}%"></i></div></div>`).join('');
}
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const pathCache = new Map();
function pathFor(id) { if (!pathCache.has(id)) pathCache.set(id, buildPath(trackById(id))); return pathCache.get(id); }
function saveSettings() { store.set('settings', settings); }

function wireButtons() {
  $$('[data-go]').forEach((b) => b.addEventListener('click', () => { audio.play(b.dataset.go === 'back' ? 'back' : 'click'); go(b.dataset.go, b.dataset); }));
  $$('button, .card').forEach((b) => b.addEventListener('pointerenter', () => audio.play('hover')));
}

// ------------------------------------------------------------------ screens
const backStack = [];
function go(name, data = {}) {
  if (name === 'back') { const prev = backStack.pop(); if (prev) show(prev.name, prev.data, true); return; }
  if (actions[name]) return actions[name](data);
  show(name, data);
}

function show(name, data = {}, isBack = false) {
  if (!isBack && current && current.name !== name && !['loading', 'results', 'pause', 'podium'].includes(current.name)) backStack.push(current);
  current = { name, data };
  screens.innerHTML = SCREENS[name](data);
  screens.className = 'screen-' + name;
  wireButtons();
  SCREENS_AFTER[name]?.(data);
  view = ['kartSelect', 'podium'].includes(name) ? 'garage' : (race ? 'race' : 'attract');
}

const actions = {
  quick: () => { show('kartSelect', { next: 'trackSelect', mode: 'race' }); },
  tt: () => show('kartSelect', { next: 'trackSelect', mode: 'tt' }),
  gp: () => show('kartSelect', { next: 'cupSelect', mode: 'gp' }),
};

const SCREENS = {
  title: () => `
    <div class="title-wrap">
      <div class="logo"><span class="l1">KART</span><span class="l2">FRENZY</span><span class="l3">3D</span></div>
      <div class="tagline">${TRACKS.length} tracks · ${KARTS.length} karts · 4 cups</div>
      <button class="big pulse" id="start-btn">${isTouch ? 'TAP TO START' : 'PRESS ENTER TO START'}</button>
    </div>`,

  menu: () => `
    <div class="menu-wrap">
      <div class="logo small"><span class="l1">KART</span><span class="l2">FRENZY</span><span class="l3">3D</span></div>
      <div class="menu-list">
        <button class="menu-btn gp" data-go="gp"><b>Grand Prix</b><small>Win a cup across 4 tracks</small></button>
        <button class="menu-btn qr" data-go="quick"><b>Quick Race</b><small>Pick any track and race</small></button>
        <button class="menu-btn tt" data-go="tt"><b>Time Trial</b><small>Beat your best times</small></button>
        <div class="menu-row">
          <button class="menu-btn sm" data-go="settings"><b>Settings</b></button>
          <button class="menu-btn sm" data-go="howto"><b>How to Play</b></button>
        </div>
      </div>
      <div class="trophy-shelf">${CUPS.map((c) => { const t = trophies[c.id + '_' + settings.difficulty]; return `<div class="cupmini ${t ? 'won p' + t : ''}" title="${c.name}">${c.icon}<i>${t ? ['🥇', '🥈', '🥉'][t - 1] : ''}</i></div>`; }).join('')}</div>
    </div>`,

  kartSelect: (d) => {
    const k = kartById(selectedKart);
    return `
    <div class="ks">
      <div class="ks-info panel">
        <div class="ks-name" id="ks-name">${k.name}</div>
        <div class="ks-style" id="ks-style">${STYLE_NAMES[k.style]}</div>
        <div id="ks-stats">${statBars(k.stats)}</div>
      </div>
      <div class="ks-side">
        <h2>Choose your kart</h2>
        <div class="kart-grid">${KARTS.map((x) => `
          <button class="card kart-card ${x.id === k.id ? 'sel' : ''}" data-kart="${x.id}" style="--c:${cssColor(x.color)};--a:${cssColor(x.accent)}">
            <span class="kc-sw"></span><span class="kc-n">${x.name}</span></button>`).join('')}
        </div>
        <div class="btn-row">
          <button class="ghost" data-go="back">◀ Back</button>
          <button class="primary" id="ks-ok">Select ▶</button>
        </div>
      </div>
    </div>`;
  },

  cupSelect: () => `
    <div class="panel wide">
      <h2>Grand Prix · Choose a cup</h2>
      ${diffPicker()}
      <div class="cup-grid">${CUPS.map((c) => { const t = trophies[c.id + '_' + settings.difficulty]; return `
        <button class="card cup-card" data-cup="${c.id}">
          <div class="cup-icon">${c.icon}</div><div class="cup-name">${c.name}</div>
          <div class="cup-tracks">${c.tracks.map((id) => `<span>${trackById(id).name}</span>`).join('')}</div>
          <div class="cup-trophy">${t ? ['🥇 Gold', '🥈 Silver', '🥉 Bronze'][t - 1] : '—'}</div>
        </button>`; }).join('')}
      </div>
      <div class="btn-row"><button class="ghost" data-go="back">◀ Back</button></div>
    </div>`,

  trackSelect: (d) => `
    <div class="panel wide">
      <h2>${d.mode === 'tt' ? 'Time Trial' : 'Quick Race'} · Choose a track</h2>
      <div class="track-grid">${TRACKS.map((t) => {
        const th = THEMES[t.theme]; const r = records[t.id];
        return `<button class="card track-card" data-track="${t.id}" style="--s1:${cssColor(th.sky[0])};--s2:${cssColor(th.ground)}">
          <canvas width="150" height="100" data-thumb="${t.id}"></canvas>
          <div class="tc-name">${t.name}</div>
          <div class="tc-rec">${r && r.lap ? '⏱ ' + formatTime(r.lap) : '&nbsp;'}</div>
        </button>`; }).join('')}
      </div>
      <div class="race-opts">
        ${d.mode === 'tt' ? '' : diffPicker()}
        <div class="opt"><label>Laps</label><div class="seg" data-setting="laps">${[1, 2, 3, 4, 5].map((n) => `<button data-v="${n}" class="${settings.laps === n ? 'on' : ''}">${n}</button>`).join('')}</div></div>
        ${d.mode === 'tt' ? '' : `<div class="opt"><label>Rivals</label><div class="seg" data-setting="opponents">${[3, 5, 7].map((n) => `<button data-v="${n}" class="${settings.opponents === n ? 'on' : ''}">${n}</button>`).join('')}</div></div>`}
      </div>
      <div class="track-blurb" id="tblurb">Pick a track to race!</div>
      <div class="btn-row"><button class="ghost" data-go="back">◀ Back</button></div>
    </div>`,

  settings: () => `
    <div class="panel">
      <h2>Settings</h2>
      <div class="opt-list">
        ${diffPicker()}
        <div class="opt"><label>Default laps</label><div class="seg" data-setting="laps">${[1, 2, 3, 4, 5].map((n) => `<button data-v="${n}" class="${settings.laps === n ? 'on' : ''}">${n}</button>`).join('')}</div></div>
        <div class="opt"><label>Rivals</label><div class="seg" data-setting="opponents">${[3, 5, 7].map((n) => `<button data-v="${n}" class="${settings.opponents === n ? 'on' : ''}">${n}</button>`).join('')}</div></div>
        <div class="opt"><label>Music</label><input type="range" min="0" max="1" step="0.05" value="${settings.music}" data-range="music"></div>
        <div class="opt"><label>Sound FX</label><input type="range" min="0" max="1" step="0.05" value="${settings.sfx}" data-range="sfx"></div>
        <div class="opt"><label>Graphics</label><div class="seg" data-setting="quality">${[[1, 'Fast'], [1.5, 'Balanced'], [2, 'Sharp']].map(([v, n]) => `<button data-v="${v}" class="${settings.quality === v ? 'on' : ''}">${n}</button>`).join('')}</div></div>
        <div class="opt"><label>Shadows</label><div class="seg" data-setting="shadows">${[[true, 'On'], [false, 'Off']].map(([v, n]) => `<button data-v="${v}" class="${settings.shadows === v ? 'on' : ''}">${n}</button>`).join('')}</div></div>
        <div class="opt"><label>Touch buttons</label><div class="seg" data-setting="touch">${[['auto', 'Auto'], ['on', 'On'], ['off', 'Off']].map(([v, n]) => `<button data-v="${v}" class="${settings.touch === v ? 'on' : ''}">${n}</button>`).join('')}</div></div>
      </div>
      <div class="btn-row"><button class="ghost" id="reset-records">Reset records</button><button class="primary" data-go="back">Done</button></div>
    </div>`,

  howto: () => `
    <div class="panel">
      <h2>How to Play</h2>
      <div class="howto">
        <div class="keys">
          <div><kbd>W</kbd><kbd>↑</kbd> Accelerate</div>
          <div><kbd>S</kbd><kbd>↓</kbd> Brake / Reverse</div>
          <div><kbd>A</kbd><kbd>D</kbd><kbd>←</kbd><kbd>→</kbd> Steer</div>
          <div><kbd>Space</kbd><kbd>Shift</kbd> Hop &amp; Drift</div>
          <div><kbd>E</kbd><kbd>X</kbd><kbd>Ctrl</kbd> Use item</div>
          <div><kbd>C</kbd> Look behind</div>
          <div><kbd>Esc</kbd><kbd>P</kbd> Pause</div>
          <div class="dim">🎮 Gamepads work too: A/RT gas, B/LT brake, LB/RB drift, X/Y item.</div>
        </div>
        <div class="tips">
          <p><b>Drift boosts:</b> hold drift while turning. Sparks go <span style="color:#3fb6ff">blue</span> → <span style="color:#ff9a1a">orange</span> → <span style="color:#c65bff">purple</span>. Let go for a turbo — the longer the drift, the bigger the boost!</p>
          <p><b>Rocket start:</b> press accelerate just as the “1” appears. Too early and you’ll stall.</p>
          <p><b>Item boxes</b> <span class="qbox">?</span> give you: ${Object.values(ITEMS).map((i) => `${i.icon} ${i.name}`).join(', ')}.</p>
          <p><b>Boost pads</b> (orange arrows) give you a free burst of speed.</p>
          <p><b>Grand Prix:</b> 4 races, points for every finish: ${POINTS.join(', ')}. Highest total wins the cup.</p>
        </div>
      </div>
      <div class="btn-row"><button class="primary" data-go="back">Got it</button></div>
    </div>`,

  pause: () => `
    <div class="panel small-panel">
      <h2>Paused</h2>
      <div class="menu-list">
        <button class="menu-btn sm" id="p-resume"><b>Resume</b></button>
        ${gp ? '' : '<button class="menu-btn sm" id="p-restart"><b>Restart</b></button>'}
        <button class="menu-btn sm" id="p-quit"><b>Quit to Menu</b></button>
      </div>
    </div>`,

  results: (d) => {
    const rows = d.results.map((r) => {
      const pts = gp ? POINTS[r.place - 1] || 0 : null;
      return `<div class="res-row ${r.isPlayer ? 'me' : ''}" style="--c:${cssColor(r.def.color)}">
        <span class="rp">${ordinal(r.place)}</span><span class="rs"></span><span class="rn">${r.name}</span>
        <span class="rt">${r.estimated ? '<em>' + formatTime(r.time) + '</em>' : formatTime(r.time)}</span>
        ${gp ? `<span class="rpts">+${pts}</span><span class="rtot">${gp.points[r.def.id]}</span>` : ''}</div>`;
    }).join('');
    const me = d.results.find((r) => r.isPlayer);
    const tt = d.mode === 'tt';
    return `
    <div class="panel wide results">
      <h2>${tt ? 'Time Trial' : gp ? `${gp.cup.name} · Race ${gp.index + 1}/4` : 'Race Results'} <small>${d.trackName}</small></h2>
      ${tt ? `<div class="tt-sum">
          <div><label>Total</label><b>${formatTime(me.time)}</b>${d.newRace ? '<i class="rec">NEW RECORD!</i>' : ''}</div>
          <div><label>Best lap</label><b>${formatTime(me.bestLap)}</b>${d.newLap ? '<i class="rec">NEW RECORD!</i>' : ''}</div>
          <div class="laps">${me.lapTimes.map((t, i) => `<span>Lap ${i + 1}: ${formatTime(t)}</span>`).join('')}</div>
        </div>` : `<div class="res-head"><span>Pos</span><span></span><span>Racer</span><span>Time</span>${gp ? '<span>Pts</span><span>Total</span>' : ''}</div><div class="res-list ${gp ? 'gp' : ''}">${rows}</div>
        ${d.newLap ? '<div class="rec-line">🏁 New best lap: ' + formatTime(me.bestLap) + '</div>' : ''}`}
      <div class="btn-row">
        ${gp ? `<button class="primary" id="r-next">${gp.index < 3 ? 'Next Race ▶' : 'Final Standings ▶'}</button>`
             : `<button class="ghost" id="r-menu">Main Menu</button><button class="ghost" id="r-tracks">Change Track</button><button class="primary" id="r-again">Race Again</button>`}
      </div>
    </div>`;
  },

  standings: () => {
    const list = gp.entrants.map((e) => ({ ...e, pts: gp.points[e.def.id] })).sort((a, b) => b.pts - a.pts);
    return `
    <div class="panel wide results">
      <h2>${gp.cup.name} · Standings after race ${gp.index + 1}</h2>
      <div class="res-list">${list.map((e, i) => `<div class="res-row ${e.isPlayer ? 'me' : ''}" style="--c:${cssColor(e.def.color)}">
        <span class="rp">${ordinal(i + 1)}</span><span class="rs"></span><span class="rn">${e.name}</span><span class="rtot">${e.pts}</span></div>`).join('')}</div>
      <div class="next-track">Next: <b>${trackById(gp.cup.tracks[gp.index + 1]).name}</b></div>
      <div class="btn-row"><button class="ghost" id="s-quit">Quit GP</button><button class="primary" id="s-next">Start Race ▶</button></div>
    </div>`;
  },

  podium: (d) => `
    <div class="podium-wrap">
      <div class="pod-top">
        <h1 class="pod-title">${d.place <= 3 ? ['🏆 CHAMPION!', '🥈 SO CLOSE!', '🥉 ON THE PODIUM!'][d.place - 1] : 'BETTER LUCK NEXT TIME'}</h1>
        <div class="pod-sub">${gp.cup.name} · ${settings.difficulty.toUpperCase()} · You finished ${ordinal(d.place)}</div>
      </div>
      <div class="pod-bottom">
        <div class="podium">${[1, 0, 2].map((i) => { const e = d.list[i]; return e ? `
          <div class="pod p${i + 1} ${e.isPlayer ? 'me' : ''}"><div class="pod-name" style="--c:${cssColor(e.def.color)}">${e.name}</div><div class="pod-pts">${e.pts} pts</div><div class="pod-block">${i + 1}</div></div>` : ''; }).join('')}
        </div>
        <div class="btn-row"><button class="primary" id="pod-done">Back to Menu</button></div>
      </div>
    </div>`,
};

function diffPicker() {
  return `<div class="opt"><label>Difficulty</label><div class="seg" data-setting="difficulty">${[['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']].map(([v, n]) => `<button data-v="${v}" class="${settings.difficulty === v ? 'on' : ''}">${n}</button>`).join('')}</div></div>`;
}

function wireSegments(onChange) {
  $$('.seg').forEach((seg) => {
    const key = seg.dataset.setting;
    seg.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
      let v = b.dataset.v;
      if (v === 'true') v = true; else if (v === 'false') v = false; else if (!isNaN(+v)) v = +v;
      settings[key] = v;
      saveSettings();
      seg.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
      audio.play('click');
      if (key === 'quality') resize();
      if (key === 'shadows') { for (const r of [race, attract]) if (r) r.sun.castShadow = v; }
      onChange?.(key, v);
    }));
  });
}

const SCREENS_AFTER = {
  title: () => {
    const start = () => { audio.unlock(); audio.startMusic('menu'); show('menu'); };
    $('#start-btn').addEventListener('click', start);
  },
  menu: () => { backStack.length = 0; },
  kartSelect: (d) => {
    garage.show(kartById(selectedKart));
    const pick = (id) => {
      selectedKart = id;
      store.set('kart', id);
      const k = kartById(id);
      garage.show(k);
      $('#ks-name').textContent = k.name;
      $('#ks-style').textContent = STYLE_NAMES[k.style];
      $('#ks-stats').innerHTML = statBars(k.stats);
      $$('.kart-card').forEach((c) => c.classList.toggle('sel', c.dataset.kart === id));
    };
    $$('.kart-card').forEach((c) => c.addEventListener('click', () => { audio.play('click'); pick(c.dataset.kart); }));
    $('#ks-ok').addEventListener('click', () => { audio.play('click'); show(d.next, { mode: d.mode }); });
    screens._keyHandler = (e) => {
      const i = KARTS.findIndex((k) => k.id === selectedKart);
      if (e.code === 'ArrowRight') pick(KARTS[(i + 1) % KARTS.length].id);
      if (e.code === 'ArrowLeft') pick(KARTS[(i - 1 + KARTS.length) % KARTS.length].id);
      if (e.code === 'ArrowDown') pick(KARTS[(i + 4) % KARTS.length].id);
      if (e.code === 'ArrowUp') pick(KARTS[(i - 4 + KARTS.length) % KARTS.length].id);
      if (e.code === 'Enter') { show(d.next, { mode: d.mode }); return true; }
    };
  },
  cupSelect: () => {
    wireSegments(() => show('cupSelect', {}, true));
    $$('.cup-card').forEach((c) => c.addEventListener('click', () => { audio.play('click'); startGP(c.dataset.cup); }));
  },
  trackSelect: (d) => {
    wireSegments();
    $$('canvas[data-thumb]').forEach((cv) => drawTrackThumb(cv, pathFor(cv.dataset.thumb).samples));
    $$('.track-card').forEach((c) => {
      c.addEventListener('pointerenter', () => { const t = trackById(c.dataset.track); $('#tblurb').innerHTML = `<b>${t.name}</b> — ${t.blurb}`; });
      c.addEventListener('click', () => { audio.play('click'); startRace({ trackId: c.dataset.track, mode: d.mode }); });
    });
  },
  settings: () => {
    wireSegments();
    $$('[data-range]').forEach((r) => r.addEventListener('input', () => {
      settings[r.dataset.range] = +r.value;
      audio.setVolumes(settings.sfx, settings.music);
      saveSettings();
    }));
    $('#reset-records').addEventListener('click', (e) => {
      const btn = e.currentTarget;
      if (!btn.dataset.armed) { btn.dataset.armed = '1'; btn.textContent = 'Tap again to confirm'; audio.play('click'); return; }
      btn.textContent = 'Records cleared';
      btn.disabled = true;
      for (const k of Object.keys(records)) delete records[k];
      for (const k of Object.keys(trophies)) delete trophies[k];
      store.set('records', records); store.set('trophies', trophies);
      audio.play('back');
    });
  },
  pause: () => {
    $('#p-resume').addEventListener('click', () => setPaused(false));
    $('#p-restart')?.addEventListener('click', () => { setPaused(false); startRace(lastRaceCfg); });
    $('#p-quit').addEventListener('click', () => { setPaused(false); quitToMenu(); });
  },
  results: (d) => {
    $('#r-next')?.addEventListener('click', () => {
      audio.play('click');
      if (gp.index < 3) show('standings');
      else finishGP();
    });
    $('#r-menu')?.addEventListener('click', () => { audio.play('back'); quitToMenu(); });
    $('#r-tracks')?.addEventListener('click', () => { audio.play('click'); endRace(); backStack.length = 0; backStack.push({ name: 'menu', data: {} }); show('trackSelect', { mode: d.mode }); });
    $('#r-again')?.addEventListener('click', () => { audio.play('click'); startRace(lastRaceCfg); });
  },
  standings: () => {
    $('#s-next').addEventListener('click', () => { audio.play('click'); gp.index++; startRace({ trackId: gp.cup.tracks[gp.index], mode: 'race' }); });
    $('#s-quit').addEventListener('click', () => { audio.play('back'); gp = null; quitToMenu(); });
  },
  podium: () => {
    $('#pod-done').addEventListener('click', () => { audio.play('click'); gp = null; quitToMenu(); });
  },
};

// ------------------------------------------------------------------ game flow
function pickRivals(n) {
  return shuffle(KARTS.filter((k) => k.id !== selectedKart)).slice(0, n);
}

function startGP(cupId) {
  const cup = CUPS.find((c) => c.id === cupId);
  const rivals = pickRivals(settings.opponents);
  const entrants = [...rivals.map((def) => ({ def, name: def.name })), { def: kartById(selectedKart), name: 'You', isPlayer: true }];
  gp = { cup, index: 0, entrants, points: Object.fromEntries(entrants.map((e) => [e.def.id, 0])) };
  startRace({ trackId: cup.tracks[0], mode: 'race' });
}

function finishGP() {
  const list = gp.entrants.map((e) => ({ ...e, pts: gp.points[e.def.id] })).sort((a, b) => b.pts - a.pts);
  const place = list.findIndex((e) => e.isPlayer) + 1;
  const key = gp.cup.id + '_' + settings.difficulty;
  if (place <= 3 && (!trophies[key] || place < trophies[key])) { trophies[key] = place; store.set('trophies', trophies); }
  endRace();
  garage.show(kartById(selectedKart));
  show('podium', { list, place });
  if (place <= 3) audio.play('finish');
}

function showLoading(text) {
  loading.querySelector('.lt').textContent = text;
  loading.classList.remove('hidden');
}

function startRace(cfg) {
  lastRaceCfg = cfg;
  const def = trackById(cfg.trackId);
  screens.innerHTML = '';
  current = { name: 'loading', data: {} };
  showLoading(def.name);
  audio.stopMusic();
  // let the loading screen paint before the heavy build
  setTimeout(() => {
    endRace();
    disposeAttract();
    const track = new Track(def);
    track.build({ propScale: settings.quality <= 1 ? 0.6 : 1 });
    let entrants;
    if (cfg.mode === 'tt') entrants = [{ def: kartById(selectedKart), name: 'You', isPlayer: true }];
    else if (gp) {
      // worst in the standings starts at the front
      entrants = [...gp.entrants].sort((a, b) => gp.points[a.def.id] - gp.points[b.def.id] || (a.isPlayer ? 1 : -1));
    } else {
      entrants = [...pickRivals(settings.opponents).map((d) => ({ def: d, name: d.name })), { def: kartById(selectedKart), name: 'You', isPlayer: true }];
    }
    race = new Race({
      renderer, audio, input, track, entrants, laps: settings.laps,
      difficulty: settings.difficulty, mode: cfg.mode, hud,
      settings: { shadows: settings.shadows },
      onFinish: (res) => onRaceFinish(res, cfg),
    });
    hud.reset();
    hud.show(true);
    document.body.classList.toggle('tt', cfg.mode === 'tt');
    touchEl.classList.toggle('hidden', !(settings.touch === 'on' || (settings.touch === 'auto' && isTouch)));
    resize();
    loading.classList.add('hidden');
    screens.innerHTML = '';
    screens.className = 'screen-none';
    current = { name: 'race', data: {} };
    view = 'race';
    paused = false;
    audio.startMusic('race');
  }, 60);
}

function onRaceFinish(results, cfg) {
  const def = trackById(cfg.trackId);
  const me = results.find((r) => r.isPlayer);
  const rec = records[def.id] || {};
  let newLap = false, newRace = false;
  if (isFinite(me.bestLap) && (!rec.lap || me.bestLap < rec.lap)) { rec.lap = me.bestLap; newLap = true; }
  if (cfg.mode === 'tt' && (!rec.race || me.time < rec.race)) { rec.race = me.time; newRace = true; }
  records[def.id] = rec;
  store.set('records', records);
  if (gp) for (const r of results) gp.points[r.def.id] += POINTS[r.place - 1] || 0;
  hud.show(false);
  touchEl.classList.add('hidden');
  show('results', { results, mode: cfg.mode, trackName: def.name, newLap, newRace });
}

function endRace() {
  if (race) { race.dispose(); race = null; }
  hud.show(false);
  touchEl.classList.add('hidden');
  audio.stopEngines();
}

function quitToMenu() {
  endRace();
  gp = null;
  startAttract();
  audio.startMusic('menu');
  backStack.length = 0;
  show('menu');
}

function setPaused(p) {
  if (!race) return;
  paused = p;
  if (p) { show('pause'); audio.stopEngines(); }
  else { screens.innerHTML = ''; screens.className = 'screen-none'; current = { name: 'race', data: {} }; }
}

function startAttract() {
  disposeAttract();
  const def = TRACKS[Math.floor(Math.random() * TRACKS.length)];
  const track = new Track(def);
  track.build({ propScale: settings.quality <= 1 ? 0.6 : 1 });
  const entrants = shuffle([...KARTS]).slice(0, 8).map((d) => ({ def: d, name: d.name }));
  attract = new Race({ renderer, audio, input, track, entrants, laps: 999, difficulty: 'normal', mode: 'attract', settings: { shadows: settings.shadows } });
  attract.attractStart = performance.now();
  resize();
}
function disposeAttract() { if (attract) { attract.dispose(); attract = null; } }

// ------------------------------------------------------------------ keyboard shortcuts for menus
window.addEventListener('keydown', (e) => {
  if (!current) return;
  if (current.name === 'title' && (e.code === 'Enter' || e.code === 'Space')) { audio.unlock(); audio.startMusic('menu'); show('menu'); return; }
  if (screens._keyHandler && current.name === 'kartSelect' && screens._keyHandler(e)) return;
  if (e.code === 'Escape' && !['race', 'pause', 'loading', 'results', 'title', 'menu', 'podium', 'standings'].includes(current.name)) { audio.play('back'); go('back'); }
});
document.addEventListener('pointerdown', () => audio.unlock(), { once: true });
document.addEventListener('visibilitychange', () => { if (document.hidden && race && !paused && race.phase !== 'finished') setPaused(true); });

// ------------------------------------------------------------------ main loop
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  if (race && current?.name === 'race') {
    const c = input.controls();
    if (c.pause && race.phase !== 'finished') { setPaused(true); }
  } else if (race && current?.name === 'pause') {
    if (input.wasPressed('Escape', 'KeyP')) setPaused(false);
  }

  if (view === 'garage') {
    garage.update(dt);
    renderer.render(garage.scene, garage.camera);
  } else if (view === 'race' && race) {
    if (!paused) race.update(dt);
    renderer.render(race.scene, race.camera);
  } else if (attract) {
    attract.update(dt);
    renderer.render(attract.scene, attract.camera);
  }
  input.endFrame();
}

// ------------------------------------------------------------------ boot
function boot() {
  resize();
  startAttract();
  show('title');
  loading.classList.add('hidden');
  requestAnimationFrame(frame);
  window.__game = { get race() { return race; }, get attract() { return attract; }, startRace, show, settings };
}
boot();
