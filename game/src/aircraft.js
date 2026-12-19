// aircraft.js — the little red Emberwing: flight model, a built-from-polygons
// airframe with a spinning prop and lit nav lights, plus smoke/dust particles.

import { headingVector } from './camera.js';

export class Aircraft {
  constructor() {
    this.reset({ x: 0, y: 200, z: 900 }, 0);
  }

  reset(pos, heading) {
    this.pos = { ...pos };
    this.heading = heading;
    this.pitch = 0;
    this.bank = 0;
    this.speed = 46;          // metres per second
    this.throttle = 0.62;
    this.fuel = 100;
    this.hull = 100;
    this.propAngle = 0;
    this.stalled = false;
    this.carryingParcel = false;
    this.verticalSpeed = 0;
    this.onGround = false;
  }

  get speedKmh() { return this.speed * 3.6; }
  get headingDeg() { return ((this.heading * 180 / Math.PI) % 360 + 360) % 360; }

  // controls: { throttle: -1..1, roll: -1..1, pitch: -1..1 } (pitch + = nose up)
  update(dt, controls) {
    this.throttle = clamp(this.throttle + controls.throttle * 0.55 * dt, 0, 1);
    if (this.fuel <= 0) this.throttle = Math.max(0, this.throttle - dt * 0.8);

    const cruise = 16 + this.throttle * 64;
    if (!this.onGround || this.throttle > 0.55) {
      this.speed += (cruise - this.speed) * 0.22 * dt;
    }
    this.speed -= Math.sin(this.pitch) * 8.6 * dt;      // climbs cost, dives pay
    this.speed = clamp(this.speed, this.onGround ? 0 : 6, 105);

    const wantBank = controls.roll * 1.02;
    this.bank += (wantBank - this.bank) * Math.min(1, dt * 4.2);
    const turnRate = 9.81 * Math.tan(this.bank) / Math.max(26, this.speed);
    this.heading += turnRate * dt;

    this.stalled = this.speed < 24 && !this.onGround;
    const pitchAuthority = clamp(this.speed / 42, 0.25, 1.15);
    this.pitch += controls.pitch * 0.85 * pitchAuthority * dt;
    if (this.stalled) this.pitch -= dt * 0.55;          // the nose drops on its own
    this.pitch = clamp(this.pitch, -0.92, 0.72);

    const fwd = headingVector(this.heading, this.pitch);
    const sink = this.stalled ? (24 - this.speed) * 0.55 : 0;
    this.verticalSpeed = fwd.y * this.speed - sink;
    this.pos.x += fwd.x * this.speed * dt;
    this.pos.y += this.verticalSpeed * dt;
    this.pos.z += fwd.z * this.speed * dt;

    if (!this.onGround) this.fuel = Math.max(0, this.fuel - dt * (0.30 + this.throttle * 0.80));
    this.propAngle += dt * (6 + this.throttle * 46);
  }

  // Local airframe point (x right, y up, z aft) into the world.
  toWorld(p) {
    const cr = Math.cos(this.bank), sr = Math.sin(this.bank);
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const ch = Math.cos(this.heading), sh = Math.sin(this.heading);
    // roll, then pitch (nose up lifts -z), then yaw
    let x = p.x * cr - p.y * sr;
    let y = p.x * sr + p.y * cr;
    let z = p.z;
    const y2 = y * cp + z * sp;
    const z2 = -y * sp + z * cp;
    y = y2; z = z2;
    return {
      x: this.pos.x + x * ch - z * sh,
      y: this.pos.y + y,
      z: this.pos.z + x * sh + z * ch,
    };
  }

  draw(ctx, cam, time) {
    const polys = [];
    const quad = (pts, colour) => polys.push({ pts, colour });
    const RED = '#d63c2a', RED_D = '#a82a1c', CREAM = '#f4e3c2',
      CREAM_D = '#d9c49c', DARK = '#3a2e35', GLASS = '#1d4e79', YELLOW = '#f6b73c';

    // Fuselage: four-sided rings from spinner to tail, tapering aft.
    const rings = [
      { z: -3.55, w: 0.12, top: 0.34, bot: -0.36 },
      { z: -3.05, w: 0.66, top: 0.74, bot: -0.70 },
      { z: -1.70, w: 0.80, top: 0.92, bot: -0.80 },
      { z: -0.20, w: 0.78, top: 1.08, bot: -0.76 },
      { z: 1.30, w: 0.58, top: 0.92, bot: -0.58 },
      { z: 2.70, w: 0.28, top: 0.66, bot: -0.24 },
      { z: 3.35, w: 0.08, top: 0.46, bot: 0.12 },
    ];
    const ringPts = (r) => [
      { x: -r.w, y: r.top * 0.45, z: r.z }, { x: 0, y: r.top, z: r.z },
      { x: r.w, y: r.top * 0.45, z: r.z }, { x: r.w * 0.82, y: r.bot, z: r.z },
      { x: 0, y: r.bot - 0.08, z: r.z }, { x: -r.w * 0.82, y: r.bot, z: r.z },
    ];
    const sideColour = [CREAM, CREAM, RED, RED_D, RED_D, RED];
    for (let i = 0; i < rings.length - 1; i++) {
      const a = ringPts(rings[i]), b = ringPts(rings[i + 1]);
      for (let s = 0; s < 6; s++) {
        const s2 = (s + 1) % 6;
        quad([a[s], a[s2], b[s2], b[s]], sideColour[s]);
      }
    }
    // Canopy glass over the cockpit hump.
    quad([
      { x: -0.50, y: 0.86, z: -1.25 }, { x: 0.50, y: 0.86, z: -1.25 },
      { x: 0.42, y: 1.26, z: -0.15 }, { x: -0.42, y: 1.26, z: -0.15 },
    ], GLASS);
    quad([
      { x: -0.42, y: 1.26, z: -0.15 }, { x: 0.42, y: 1.26, z: -0.15 },
      { x: 0.32, y: 1.02, z: 0.90 }, { x: -0.32, y: 1.02, z: 0.90 },
    ], '#2a6ea8');

    // Main wing: cream with red tips, slight dihedral, real thickness.
    for (const side of [-1, 1]) {
      const root = { x: side * 0.50, y: 0.22, z: -0.85 };
      const tip = { x: side * 5.15, y: 0.62, z: -0.45 };
      const rootB = { x: side * 0.50, y: 0.22, z: 1.25 };
      const tipB = { x: side * 5.15, y: 0.62, z: 1.05 };
      const mid = { x: side * 3.75, y: 0.50, z: -0.58 };
      const midB = { x: side * 3.75, y: 0.50, z: 1.12 };
      quad([root, mid, midB, rootB], CREAM);
      quad([mid, tip, tipB, midB], RED);
      const drop = (p) => ({ x: p.x, y: p.y - 0.13, z: p.z });
      quad([drop(rootB), drop(midB), drop(mid), drop(root)], CREAM_D);
      quad([drop(midB), drop(tipB), drop(tip), drop(mid)], RED_D);
      quad([tip, tipB, drop(tipB), drop(tip)], RED_D);
      // Wheel spat on a strut under each wing.
      quad([
        { x: side * 1.55, y: -0.55, z: -0.15 }, { x: side * 1.85, y: -0.55, z: -0.15 },
        { x: side * 1.85, y: -1.28, z: 0.28 }, { x: side * 1.55, y: -1.28, z: 0.28 },
      ], RED);
    }
    // Tailplane and fin.
    quad([
      { x: -2.05, y: 0.50, z: 2.45 }, { x: 2.05, y: 0.50, z: 2.45 },
      { x: 1.88, y: 0.50, z: 3.50 }, { x: -1.88, y: 0.50, z: 3.50 },
    ], CREAM);
    quad([
      { x: 0, y: 0.52, z: 2.25 }, { x: 0, y: 1.90, z: 2.95 },
      { x: 0, y: 1.86, z: 3.55 }, { x: 0, y: 0.50, z: 3.50 },
    ], RED);
    quad([
      { x: 0.03, y: 1.22, z: 2.74 }, { x: 0.03, y: 1.88, z: 2.97 },
      { x: 0.03, y: 1.85, z: 3.53 }, { x: 0.03, y: 1.18, z: 3.34 },
    ], YELLOW);

    // The parcel slung under the belly on mission two.
    if (this.carryingParcel) {
      const b = { x: 0, y: -1.55, z: 0.25 };
      const w = 0.62, h = 0.55, d = 0.72;
      const face = (pts, c) => quad(pts, c);
      face([{ x: b.x - w, y: b.y, z: b.z - d }, { x: b.x + w, y: b.y, z: b.z - d },
            { x: b.x + w, y: b.y + h, z: b.z - d }, { x: b.x - w, y: b.y + h, z: b.z - d }], '#b07a45');
      face([{ x: b.x - w, y: b.y + h, z: b.z - d }, { x: b.x + w, y: b.y + h, z: b.z - d },
            { x: b.x + w, y: b.y + h, z: b.z + d }, { x: b.x - w, y: b.y + h, z: b.z + d }], '#c98f55');
      face([{ x: b.x + w, y: b.y, z: b.z - d }, { x: b.x + w, y: b.y, z: b.z + d },
            { x: b.x + w, y: b.y + h, z: b.z + d }, { x: b.x + w, y: b.y + h, z: b.z - d }], '#96683a');
      face([{ x: b.x - w, y: b.y, z: b.z + d }, { x: b.x - w, y: b.y, z: b.z - d },
            { x: b.x - w, y: b.y + h, z: b.z - d }, { x: b.x - w, y: b.y + h, z: b.z + d }], '#a5743f');
    }

    // Project, depth-sort, paint.
    const drawn = [];
    for (const poly of polys) {
      const pts = [];
      let depth = 0, ok = true;
      for (const p of poly.pts) {
        const s = cam.project(this.toWorld(p));
        if (!s) { ok = false; break; }
        pts.push(s); depth += s.depth;
      }
      if (ok) drawn.push({ pts, colour: poly.colour, depth: depth / poly.pts.length });
    }
    drawn.sort((a, b) => b.depth - a.depth);
    for (const poly of drawn) {
      ctx.fillStyle = poly.colour;
      ctx.beginPath();
      ctx.moveTo(poly.pts[0].x, poly.pts[0].y);
      for (let i = 1; i < poly.pts.length; i++) ctx.lineTo(poly.pts[i].x, poly.pts[i].y);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(40,16,20,0.35)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Propeller: translucent disc plus two blurred blades, spinner on top.
    const hub = cam.project(this.toWorld({ x: 0, y: 0.05, z: -3.62 }));
    if (hub) {
      const r = 1.42 * hub.scale;
      ctx.fillStyle = 'rgba(30,22,28,0.10)';
      ctx.beginPath(); ctx.arc(hub.x, hub.y, r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(30,22,28,0.22)';
      ctx.lineWidth = Math.max(1.5, r * 0.05);
      ctx.beginPath(); ctx.arc(hub.x, hub.y, r, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = 'rgba(24,18,22,0.75)';
      ctx.lineWidth = Math.max(2, r * 0.10);
      for (const off of [0, Math.PI]) {
        const a = this.propAngle + off;
        ctx.beginPath();
        ctx.moveTo(hub.x, hub.y);
        ctx.lineTo(hub.x + Math.cos(a) * r, hub.y + Math.sin(a) * r);
        ctx.stroke();
      }
      ctx.fillStyle = YELLOW;
      ctx.beginPath(); ctx.arc(hub.x, hub.y, Math.max(2.5, r * 0.14), 0, Math.PI * 2); ctx.fill();
    }

    // Nav lights: red port, green starboard, white tail strobe.
    const blink = (time * 1.4) % 1 < 0.12;
    const light = (p, colour, on) => {
      const s = cam.project(this.toWorld(p));
      if (!s) return;
      const r = Math.max(2, 0.16 * s.scale);
      if (on) {
        ctx.fillStyle = colour;
        ctx.globalAlpha = 0.35;
        ctx.beginPath(); ctx.arc(s.x, s.y, r * 3.2, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 1;
      }
      ctx.fillStyle = colour;
      ctx.beginPath(); ctx.arc(s.x, s.y, r, 0, Math.PI * 2); ctx.fill();
    };
    light({ x: -5.15, y: 0.62, z: 0.3 }, '#ff4040', true);
    light({ x: 5.15, y: 0.62, z: 0.3 }, '#39e75f', true);
    light({ x: 0, y: 0.45, z: 3.5 }, '#ffffff', blink);
  }
}

export function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

// --- Particles: exhaust puffs, landing dust, crash fire, ring sparkles. ---
export class Particles {
  constructor() { this.items = []; }

  spawn(pos, vel, life, size, colour, grow = 1.6, gravity = 0) {
    this.items.push({ pos: { ...pos }, vel, life, age: 0, size, colour, grow, gravity });
    if (this.items.length > 420) this.items.splice(0, this.items.length - 420);
  }

  burst(pos, count, colour, speed, life, size) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const up = Math.random() * 0.9;
      this.spawn(pos, {
        x: Math.cos(a) * speed * Math.random(),
        y: up * speed,
        z: Math.sin(a) * speed * Math.random(),
      }, life * (0.6 + Math.random() * 0.7), size * (0.7 + Math.random() * 0.7), colour, 2.2, -3.5);
    }
  }

  update(dt) {
    for (const p of this.items) {
      p.age += dt;
      p.vel.y += p.gravity * dt;
      p.pos.x += p.vel.x * dt;
      p.pos.y += p.vel.y * dt;
      p.pos.z += p.vel.z * dt;
      p.size += p.grow * dt;
    }
    this.items = this.items.filter((p) => p.age < p.life);
  }

  draw(ctx, cam) {
    const sorted = [...this.items].sort(
      (a, b) => cam.distanceTo(b.pos) - cam.distanceTo(a.pos));
    for (const p of sorted) {
      const s = cam.project(p.pos);
      if (!s) continue;
      const fade = 1 - p.age / p.life;
      ctx.globalAlpha = Math.min(0.7, fade * 1.1);
      ctx.fillStyle = p.colour;
      ctx.beginPath();
      ctx.arc(s.x, s.y, Math.min(30, Math.max(1, p.size * s.scale)), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}
