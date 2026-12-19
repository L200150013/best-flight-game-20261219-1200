// rings.js — the glowing target rings you thread, and the home runway with
// its markings, edge lights, hangar and windsock.

import { RUNWAY, heightAt } from './terrain.js';

export class TargetRing {
  constructor(pos, heading, radius = 26) {
    this.pos = pos;
    this.heading = heading;   // direction of travel through the ring
    this.radius = radius;
    this.passed = false;
    this.flash = 0;
  }

  // Signed distance of a point from the ring's plane, along its axis.
  planeDistance(p) {
    const ax = Math.sin(this.heading), az = -Math.cos(this.heading);
    return (p.x - this.pos.x) * ax + (p.z - this.pos.z) * az;
  }

  // Did the segment prev->now cross the ring plane inside the hoop?
  crossedBy(prev, now) {
    const d0 = this.planeDistance(prev), d1 = this.planeDistance(now);
    if (d0 === d1 || (d0 < 0) === (d1 < 0)) return false;
    const t = d0 / (d0 - d1);
    const hit = {
      x: prev.x + (now.x - prev.x) * t,
      y: prev.y + (now.y - prev.y) * t,
      z: prev.z + (now.z - prev.z) * t,
    };
    const dx = hit.x - this.pos.x, dy = hit.y - this.pos.y, dz = hit.z - this.pos.z;
    return dx * dx + dy * dy + dz * dz < this.radius * this.radius;
  }

  draw(ctx, cam, time, isActive) {
    const centre = cam.project(this.pos);
    if (!centre) return;
    // Hoop points in the plane facing the direction of travel.
    const right = { x: Math.cos(this.heading), z: Math.sin(this.heading) };
    const pts = [];
    const SEGMENTS = 40;
    for (let i = 0; i <= SEGMENTS; i++) {
      const a = (i / SEGMENTS) * Math.PI * 2;
      const p = cam.project({
        x: this.pos.x + right.x * Math.cos(a) * this.radius,
        y: this.pos.y + Math.sin(a) * this.radius,
        z: this.pos.z + right.z * Math.cos(a) * this.radius,
      });
      if (!p) return;
      pts.push(p);
    }
    const pulse = isActive ? 0.75 + 0.25 * Math.sin(time * 4.2) : 0.4;
    const flashBoost = this.flash > 0 ? this.flash * 2.2 : 0;
    const colour = this.passed ? '120,230,160' : isActive ? '255,196,64' : '255,150,110';

    // Beacon column so the active ring reads from across the island.
    if (isActive && !this.passed) {
      const top = cam.project({ x: this.pos.x, y: this.pos.y + 420, z: this.pos.z });
      if (top) {
        const w = Math.max(3, this.radius * 0.32 * centre.scale);
        const grad = ctx.createLinearGradient(0, top.y, 0, centre.y);
        grad.addColorStop(0, 'rgba(255,196,64,0)');
        grad.addColorStop(1, `rgba(255,196,64,${0.20 * pulse})`);
        ctx.fillStyle = grad;
        ctx.fillRect(centre.x - w / 2, top.y, w, centre.y - top.y);
      }
    }

    const strokeHoop = (widthScale, alpha) => {
      ctx.strokeStyle = `rgba(${colour},${alpha})`;
      ctx.lineWidth = Math.max(1.5, this.radius * 0.085 * centre.scale * widthScale);
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.stroke();
    };
    strokeHoop(3.1, 0.16 * pulse + flashBoost * 0.3);   // outer glow
    strokeHoop(1.7, 0.38 * pulse + flashBoost * 0.4);   // mid glow
    strokeHoop(1.0, 0.95);                              // bright core

    // Chevrons at the top pointing the way through.
    if (isActive && !this.passed && centre.depth < 900) {
      const s = Math.max(6, this.radius * 0.30 * centre.scale);
      ctx.fillStyle = `rgba(255,220,130,${0.55 + 0.4 * pulse})`;
      const bob = Math.sin(time * 4.2) * s * 0.16;
      ctx.beginPath();
      ctx.moveTo(centre.x - s, centre.y - s * 0.4 + bob);
      ctx.lineTo(centre.x, centre.y + s * 0.45 + bob);
      ctx.lineTo(centre.x + s, centre.y - s * 0.4 + bob);
      ctx.lineTo(centre.x, centre.y - s * 0.05 + bob);
      ctx.closePath();
      ctx.fill();
    }
  }
}

function groundQuad(ctx, cam, corners, colour) {
  const pts = [];
  for (const c of corners) {
    const p = cam.project(c);
    if (!p) return;
    pts.push(p);
  }
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.fill();
}

export function drawRunway(ctx, cam, time) {
  const { x, z, length, width, height } = RUNWAY;
  const y = height + 0.25;
  const x0 = x - width / 2, x1 = x + width / 2;
  const z0 = z - length / 2, z1 = z + length / 2;

  // Apron and strip.
  groundQuad(ctx, cam, [
    { x: x - 120, y: height + 0.1, z: z0 - 30 }, { x: x + 130, y: height + 0.1, z: z0 - 30 },
    { x: x + 130, y: height + 0.1, z: z1 + 30 }, { x: x - 120, y: height + 0.1, z: z1 + 30 },
  ], '#8a7a5c');
  groundQuad(ctx, cam, [
    { x: x0, y, z: z0 }, { x: x1, y, z: z0 },
    { x: x1, y, z: z1 }, { x: x0, y, z: z1 },
  ], '#3c3f4a');

  // Threshold bars and centreline dashes.
  for (const endZ of [z0 + 14, z1 - 14]) {
    for (let i = 0; i < 6; i++) {
      const bx = x0 + 5 + i * ((width - 10) / 6);
      groundQuad(ctx, cam, [
        { x: bx, y: y + 0.06, z: endZ - 11 }, { x: bx + 3.4, y: y + 0.06, z: endZ - 11 },
        { x: bx + 3.4, y: y + 0.06, z: endZ + 11 }, { x: bx, y: y + 0.06, z: endZ + 11 },
      ], '#f2ead8');
    }
  }
  for (let d = -length / 2 + 60; d < length / 2 - 50; d += 62) {
    groundQuad(ctx, cam, [
      { x: x - 1.1, y: y + 0.06, z: z + d }, { x: x + 1.1, y: y + 0.06, z: z + d },
      { x: x + 1.1, y: y + 0.06, z: z + d + 30 }, { x: x - 1.1, y: y + 0.06, z: z + d + 30 },
    ], '#f2ead8');
  }
  // Edge lines.
  for (const ex of [x0 + 1.6, x1 - 1.6]) {
    groundQuad(ctx, cam, [
      { x: ex - 0.8, y: y + 0.05, z: z0 }, { x: ex + 0.8, y: y + 0.05, z: z0 },
      { x: ex + 0.8, y: y + 0.05, z: z1 }, { x: ex - 0.8, y: y + 0.05, z: z1 },
    ], '#e8b64c');
  }

  // Edge lights, warm against the dusk; threshold greens, far-end reds.
  const lamp = (lx, lz, colour, r) => {
    const p = cam.project({ x: lx, y: height + 1.1, z: lz });
    if (!p || p.depth > 2600) return;
    const size = Math.max(1.6, r * p.scale);
    ctx.fillStyle = colour;
    ctx.globalAlpha = 0.30;
    ctx.beginPath(); ctx.arc(p.x, p.y, size * 3, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.beginPath(); ctx.arc(p.x, p.y, size, 0, Math.PI * 2); ctx.fill();
  };
  for (let d = -length / 2; d <= length / 2; d += 56) {
    lamp(x0 - 3.5, z + d, '#ffd98a', 0.55);
    lamp(x1 + 3.5, z + d, '#ffd98a', 0.55);
  }
  for (let i = 0; i < 5; i++) {
    lamp(x0 + 4 + i * 10, z0 - 4, '#4dff88', 0.7);
    lamp(x0 + 4 + i * 10, z1 + 4, '#ff5545', 0.7);
  }

  // Hangar with a curved roof and a lit doorway, west of the strip.
  const hx = x - 105, hz = z - 120, hy = heightAt(hx, hz);
  const box = (cx, cy, cz, w, h, d, colours) => {
    const c = [
      { x: cx - w, y: cy, z: cz - d }, { x: cx + w, y: cy, z: cz - d },
      { x: cx + w, y: cy, z: cz + d }, { x: cx - w, y: cy, z: cz + d },
      { x: cx - w, y: cy + h, z: cz - d }, { x: cx + w, y: cy + h, z: cz - d },
      { x: cx + w, y: cy + h, z: cz + d }, { x: cx - w, y: cy + h, z: cz + d },
    ];
    const faces = [
      [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7],
    ];
    const order = faces
      .map((f, i) => ({ f, colour: colours[i], depth: cam.distanceTo(c[f[0]]) }))
      .sort((a, b) => b.depth - a.depth);
    for (const { f, colour } of order) {
      groundQuad(ctx, cam, f.map((i) => c[i]), colour);
    }
  };
  box(hx, hy, hz, 34, 17, 26, ['#7a4a52', '#9c5a52', '#8a5049', '#6e4049', '#84504a']);
  groundQuad(ctx, cam, [ // glowing hangar mouth
    { x: hx + 34.2, y: hy + 1, z: hz - 17 }, { x: hx + 34.2, y: hy + 1, z: hz + 17 },
    { x: hx + 34.2, y: hy + 14, z: hz + 17 }, { x: hx + 34.2, y: hy + 14, z: hz - 17 },
  ], 'rgba(255,196,110,0.92)');
  box(hx + 8, hy + 17, hz - 40, 7, 26, 7, ['#5a4a63', '#6e5a72', '#63506a', '#4e4058', '#584a63']);
  // Control-tower cab, windows lit.
  box(hx + 8, hy + 43, hz - 40, 10, 7, 10, ['#3c3a52', '#ffd98a', '#ffca70', '#e8b64c', '#ffca70']);

  // Windsock streaming in the evening breeze.
  const wx = x + 62, wz = z + 150, wy = heightAt(wx, wz);
  const poleTop = cam.project({ x: wx, y: wy + 13, z: wz });
  const poleBase = cam.project({ x: wx, y: wy, z: wz });
  if (poleTop && poleBase) {
    ctx.strokeStyle = '#e8e0d0';
    ctx.lineWidth = Math.max(1.2, 0.22 * poleTop.scale);
    ctx.beginPath();
    ctx.moveTo(poleBase.x, poleBase.y);
    ctx.lineTo(poleTop.x, poleTop.y);
    ctx.stroke();
    const sway = Math.sin(time * 2.1) * 0.8;
    const sockEnd = cam.project({ x: wx + 9.5, y: wy + 12.2 + sway, z: wz + 2.5 });
    if (sockEnd) {
      ctx.strokeStyle = '#ff7a3c';
      ctx.lineWidth = Math.max(2, 0.85 * poleTop.scale);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(poleTop.x, poleTop.y);
      ctx.lineTo(sockEnd.x, sockEnd.y);
      ctx.stroke();
    }
  }
}

// Is a point over the strip, and how aligned with its heading?
export function runwayAlignment(pos, heading) {
  const dx = Math.abs(pos.x - RUNWAY.x);
  const dz = Math.abs(pos.z - RUNWAY.z);
  const overStrip = dx < RUNWAY.width / 2 + 6 && dz < RUNWAY.length / 2 + 10;
  let dh = Math.abs(((heading - RUNWAY.heading) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2));
  if (dh > Math.PI) dh = Math.PI * 2 - dh;
  const aligned = dh < 0.38 || dh > Math.PI - 0.38;
  return { overStrip, aligned, headingError: dh };
}
