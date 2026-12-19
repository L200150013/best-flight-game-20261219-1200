// input.js — keyboard and mouse flight controls.
// W/S throttle, A/D bank, arrow keys pitch; the mouse steers by its offset
// from screen centre, so a still mouse means straight and level.

export class FlightControls {
  constructor(canvas) {
    this.keys = new Set();
    this.mouse = { x: 0, y: 0, seen: false };
    this.onAction = null;   // (action: 'confirm' | 'restart' | 'pause' | 'mute' | 'help')
    this.onClick = null;    // (x, y) in canvas pixels

    window.addEventListener('keydown', (e) => {
      const key = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) {
        e.preventDefault();
      }
      if (e.repeat) return;
      this.keys.add(key);
      if (key === 'enter' || key === ' ') this.emit('confirm');
      else if (key === 'r') this.emit('restart');
      else if (key === 'p' || key === 'escape') this.emit('pause');
      else if (key === 'm') this.emit('mute');
      else if (key === 'h') this.emit('help');
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());

    canvas.addEventListener('mousemove', (e) => {
      const rect = canvas.getBoundingClientRect();
      this.mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.mouse.y = ((e.clientY - rect.top) / rect.height) * 2 - 1;
      this.mouse.seen = true;
    });
    canvas.addEventListener('mouseleave', () => {
      this.mouse.x = 0;
      this.mouse.y = 0;
    });
    canvas.addEventListener('mousedown', (e) => {
      const rect = canvas.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
      const y = ((e.clientY - rect.top) / rect.height) * canvas.height;
      if (this.onClick) this.onClick(x, y);
    });
    // Touch: drag to steer, tap to confirm.
    canvas.addEventListener('touchstart', (e) => {
      const t = e.touches[0];
      const rect = canvas.getBoundingClientRect();
      this.mouse.x = ((t.clientX - rect.left) / rect.width) * 2 - 1;
      this.mouse.y = ((t.clientY - rect.top) / rect.height) * 2 - 1;
      this.mouse.seen = true;
      if (this.onClick) {
        this.onClick(
          ((t.clientX - rect.left) / rect.width) * canvas.width,
          ((t.clientY - rect.top) / rect.height) * canvas.height);
      }
      e.preventDefault();
    }, { passive: false });
    canvas.addEventListener('touchmove', (e) => {
      const t = e.touches[0];
      const rect = canvas.getBoundingClientRect();
      this.mouse.x = ((t.clientX - rect.left) / rect.width) * 2 - 1;
      this.mouse.y = ((t.clientY - rect.top) / rect.height) * 2 - 1;
      e.preventDefault();
    }, { passive: false });
  }

  emit(action) { if (this.onAction) this.onAction(action); }

  held(...names) { return names.some((n) => this.keys.has(n)); }

  // The merged control axes for this frame, each -1..1.
  read() {
    let throttle = 0, roll = 0, pitch = 0;
    if (this.held('w', 'shift')) throttle += 1;
    if (this.held('s', 'control')) throttle -= 1;
    if (this.held('a', 'arrowleft')) roll -= 1;
    if (this.held('d', 'arrowright')) roll += 1;
    if (this.held('arrowup')) pitch += 1;
    if (this.held('arrowdown')) pitch -= 1;
    // Mouse adds gently on top, with a dead zone around the centre.
    const dead = (v) => (Math.abs(v) < 0.08 ? 0 : v);
    roll += dead(this.mouse.x) * 0.9;
    pitch += dead(-this.mouse.y) * 0.75;
    const clamp = (v) => Math.max(-1, Math.min(1, v));
    return { throttle, roll: clamp(roll), pitch: clamp(pitch) };
  }
}
