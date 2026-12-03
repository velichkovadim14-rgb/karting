// Keyboard + gamepad + touch input, merged into one control state.
export class Input {
  constructor() {
    this.keys = new Set();
    this.pressed = new Set(); // edge-triggered this frame
    this.touch = { left: false, right: false, gas: false, brake: false, drift: false, item: false };
    this.touchItemEdge = false;
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      if (!this.keys.has(e.code)) this.pressed.add(e.code);
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
    this.padPrev = {};
  }

  bindTouch(root) {
    const map = { 'tc-left': 'left', 'tc-right': 'right', 'tc-gas': 'gas', 'tc-brake': 'brake', 'tc-drift': 'drift', 'tc-item': 'item' };
    for (const [id, key] of Object.entries(map)) {
      const el = root.querySelector('#' + id);
      if (!el) continue;
      const on = (e) => { e.preventDefault(); if (key === 'item' && !this.touch.item) this.touchItemEdge = true; this.touch[key] = true; el.classList.add('down'); };
      const off = (e) => { e.preventDefault(); this.touch[key] = false; el.classList.remove('down'); };
      el.addEventListener('touchstart', on, { passive: false });
      el.addEventListener('touchend', off, { passive: false });
      el.addEventListener('touchcancel', off, { passive: false });
      el.addEventListener('mousedown', on);
      el.addEventListener('mouseup', off);
      el.addEventListener('mouseleave', off);
    }
  }

  wasPressed(...codes) { return codes.some((c) => this.pressed.has(c)); }
  down(...codes) { return codes.some((c) => this.keys.has(c)); }

  pad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of pads) if (p && p.connected) return p;
    return null;
  }

  controls() {
    if (!this._cache) this._cache = this._read();
    return this._cache;
  }

  _read() {
    const k = (...c) => this.down(...c);
    let steer = 0, throttle = 0, brake = 0, drift = false, item = false, look = false, pause = false;
    if (k('ArrowLeft', 'KeyA')) steer -= 1;
    if (k('ArrowRight', 'KeyD')) steer += 1;
    if (k('ArrowUp', 'KeyW')) throttle = 1;
    if (k('ArrowDown', 'KeyS')) brake = 1;
    if (k('Space', 'ShiftLeft', 'ShiftRight')) drift = true;
    if (this.wasPressed('KeyE', 'KeyX', 'ControlLeft', 'ControlRight', 'Enter', 'KeyF')) item = true;
    if (k('KeyC', 'KeyQ')) look = true;
    if (this.wasPressed('Escape', 'KeyP')) pause = true;

    const p = this.pad();
    if (p) {
      const ax = p.axes[0] || 0;
      if (Math.abs(ax) > 0.15) steer = Math.max(-1, Math.min(1, steer + ax));
      const b = (i) => p.buttons[i] && (p.buttons[i].pressed || p.buttons[i].value > 0.3);
      const val = (i) => (p.buttons[i] ? p.buttons[i].value : 0);
      if (b(0) || b(7)) throttle = Math.max(throttle, b(7) ? Math.max(val(7), 0.6) : 1);
      if (b(1) || b(6)) brake = 1;
      if (b(5) || b(4)) drift = true;
      if (p.buttons[14]?.pressed) steer = -1;
      if (p.buttons[15]?.pressed) steer = 1;
      const edge = (i) => b(i) && !this.padPrev[i];
      if (edge(2) || edge(3)) item = true;
      if (edge(9)) pause = true;
      if (b(8)) look = true;
      for (let i = 0; i < p.buttons.length; i++) this.padPrev[i] = b(i);
    }

    const t = this.touch;
    if (t.left) steer = -1;
    if (t.right) steer = 1;
    if (t.gas) throttle = 1;
    if (t.brake) brake = 1;
    if (t.drift) drift = true;
    if (this.touchItemEdge) { item = true; this.touchItemEdge = false; }

    return { steer, throttle, brake, drift, item, look, pause };
  }

  endFrame() { this.pressed.clear(); this._cache = null; }
}
