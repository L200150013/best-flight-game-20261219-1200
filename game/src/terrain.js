// terrain.js — Ember Island: a procedural heightfield with a river valley,
// two peaks, a sandy shore and a flattened strip for the runway, drawn as
// shaded quads under one sunset style of sky, sea and haze.

export const RUNWAY = {
  x: 1280, z: 420, heading: 0, length: 560, width: 48, height: 7,
};

const WORLD_HALF = 2700;
const GRID = 88;
const STEP = (WORLD_HALF * 2) / GRID;

// Deterministic value noise so the island is the same island every flight.
function hash2(ix, iz) {
  let n = (ix * 374761393 + iz * 668265263) | 0;
  n = (n ^ (n >> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}

function smoothNoise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz), b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}

function fbm(x, z) {
  return (
    smoothNoise(x, z) * 0.52 +
    smoothNoise(x * 2.13 + 7.3, z * 2.13 + 3.1) * 0.28 +
    smoothNoise(x * 4.7 + 13.7, z * 4.7 + 9.2) * 0.20
  );
}

// The river runs from the big peak's shoulder down to the south beach.
const RIVER = [
  [-520, -420], [-430, -180], [-300, 60], [-210, 330],
  [-60, 620], [40, 920], [120, 1240], [170, 1560],
];

function riverDistance(x, z) {
  let best = 1e9;
  for (let i = 0; i < RIVER.length - 1; i++) {
    const [ax, az] = RIVER[i], [bx, bz] = RIVER[i + 1];
    const abx = bx - ax, abz = bz - az;
    const t = Math.max(0, Math.min(1,
      ((x - ax) * abx + (z - az) * abz) / (abx * abx + abz * abz)));
    const dx = x - (ax + abx * t), dz = z - (az + abz * t);
    const d = dx * dx + dz * dz;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}

function peak(x, z, px, pz, radius, height) {
  const dx = x - px, dz = z - pz;
  const d = Math.sqrt(dx * dx + dz * dz) / radius;
  if (d >= 1) return 0;
  const cone = 1 - d;
  return height * cone * cone * (3 - 2 * cone);
}

export function islandHeight(x, z) {
  const r = Math.sqrt(x * x + z * z) / 2150;
  const falloff = Math.max(0, 1 - r * r);
  let h = falloff * falloff * (46 + fbm(x / 620 + 3.7, z / 620 + 8.1) * 210);
  h += peak(x, z, -680, -560, 980, 430);
  h += peak(x, z, 760, -980, 760, 295);
  h += peak(x, z, -1150, 640, 620, 150);
  h -= 14; // sink the rim under the sea
  // Carve the river valley.
  const rd = riverDistance(x, z);
  if (rd < 190) {
    const riverBed = 3 + Math.max(0, (900 - z)) * 0.012;
    const t = Math.min(1, rd / 190);
    const blend = t * t * (3 - 2 * t);
    h = riverBed + (h - riverBed) * blend;
  }
  // Flatten the airfield shelf on the east beach.
  const rx = Math.abs(x - RUNWAY.x), rz = Math.abs(z - RUNWAY.z);
  if (rx < 260 && rz < 470) {
    const tx = Math.min(1, Math.max(0, (rx - 95) / 165));
    const tz = Math.min(1, Math.max(0, (rz - 330) / 140));
    const t = Math.max(tx, tz);
    const blend = t * t * (3 - 2 * t);
    h = RUNWAY.height + (h - RUNWAY.height) * blend;
  }
  return h;
}

// Fast height for physics: bilinear over the precomputed grid, sea level 0.
const heights = new Float32Array((GRID + 1) * (GRID + 1));
for (let j = 0; j <= GRID; j++) {
  for (let i = 0; i <= GRID; i++) {
    heights[j * (GRID + 1) + i] =
      islandHeight(-WORLD_HALF + i * STEP, -WORLD_HALF + j * STEP);
  }
}

export function heightAt(x, z) {
  const gx = Math.max(0, Math.min(GRID - 0.001, (x + WORLD_HALF) / STEP));
  const gz = Math.max(0, Math.min(GRID - 0.001, (z + WORLD_HALF) / STEP));
  const i = Math.floor(gx), j = Math.floor(gz);
  const fx = gx - i, fz = gz - j;
  const a = heights[j * (GRID + 1) + i], b = heights[j * (GRID + 1) + i + 1];
  const c = heights[(j + 1) * (GRID + 1) + i], d = heights[(j + 1) * (GRID + 1) + i + 1];
  const h = a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
  return Math.max(0, h);
}

const SUN = { x: -0.82, y: 0.30, z: 0.25 }; // low in the west, slightly south
const HAZE = [244, 164, 116];

function quadColour(cx, cz, h, slope) {
  const vary = fbm(cx / 300 + 21.4, cz / 300 + 5.9);
  let rgb;
  if (riverDistance(cx, cz) < 46 && h < 26) rgb = [42, 124, 170];       // river water
  else if (h < 0.6) rgb = [58, 156, 172];                               // shallow lagoon
  else if (h < 6) rgb = [236, 206, 148];                                // beach sand
  else if (h < 52) rgb = [84 + vary * 54, 166 + vary * 40, 62];         // meadow
  else if (h < 185) rgb = [34 + vary * 30, 104 + vary * 36, 52];        // forest
  else if (h < 262) rgb = [96 + vary * 28, 84 + vary * 20, 88];         // rock
  else rgb = [246, 242, 250];                                           // snow cap
  const shade = 0.70 + Math.max(0, slope) * 0.55;
  return [
    Math.min(255, rgb[0] * shade * 1.06),
    Math.min(255, rgb[1] * shade),
    Math.min(255, rgb[2] * shade * 0.92),
  ];
}

// Precompute every quad: grid indices, centre, and its colour pre-blended
// into the sunset haze at thirteen distances, ready to fill with no maths.
const FOG_STEPS = 13;
const quads = [];
for (let j = 0; j < GRID; j++) {
  for (let i = 0; i < GRID; i++) {
    const x0 = -WORLD_HALF + i * STEP, z0 = -WORLD_HALF + j * STEP;
    const h00 = heights[j * (GRID + 1) + i], h10 = heights[j * (GRID + 1) + i + 1];
    const h11 = heights[(j + 1) * (GRID + 1) + i + 1], h01 = heights[(j + 1) * (GRID + 1) + i];
    const cx = x0 + STEP / 2, cz = z0 + STEP / 2;
    const ch = (h00 + h10 + h11 + h01) / 4;
    const dhx = (h10 + h11 - h00 - h01) / (2 * STEP);
    const dhz = (h01 + h11 - h00 - h10) / (2 * STEP);
    const inv = 1 / Math.sqrt(dhx * dhx + 1 + dhz * dhz);
    const lit = (-dhx * SUN.x + SUN.y - dhz * SUN.z) * inv;
    const base = quadColour(cx, cz, ch, lit);
    const fogged = [];
    for (let s = 0; s < FOG_STEPS; s++) {
      const fog = s / (FOG_STEPS - 1);
      const r = Math.round(base[0] + (HAZE[0] - base[0]) * fog);
      const g = Math.round(base[1] + (HAZE[1] - base[1]) * fog);
      const b = Math.round(base[2] + (HAZE[2] - base[2]) * fog);
      fogged.push(`rgb(${r},${g},${b})`);
    }
    quads.push({ i, j, cx, cz, ch, fogged });
  }
}

export function drawSky(ctx, cam, time) {
  const { width, height } = cam;
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#2c1e56');
  grad.addColorStop(0.30, '#6d3268');
  grad.addColorStop(0.52, '#c94f5e');
  grad.addColorStop(0.72, '#f08a4b');
  grad.addColorStop(0.88, '#f9b968');
  grad.addColorStop(1, '#fcd08a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Early stars up high, fading toward the glow.
  ctx.fillStyle = 'rgba(255,244,220,0.75)';
  for (let i = 0; i < 90; i++) {
    const sx = hash2(i, 77) * width;
    const sy = hash2(i, 131) * height * 0.34;
    const tw = 0.5 + 0.5 * Math.sin(time * 1.7 + i * 2.39);
    ctx.globalAlpha = (1 - sy / (height * 0.4)) * (0.35 + 0.4 * tw);
    ctx.fillRect(sx, sy, 1.6, 1.6);
  }
  ctx.globalAlpha = 1;

  // The sun itself, low in the west.
  const sunPos = cam.project({
    x: cam.pos.x + SUN.x * 9000, y: cam.pos.y + SUN.y * 9000, z: cam.pos.z + SUN.z * 9000,
  });
  if (sunPos) {
    const glow = ctx.createRadialGradient(sunPos.x, sunPos.y, 0, sunPos.x, sunPos.y, height * 0.55);
    glow.addColorStop(0, 'rgba(255,214,140,0.85)');
    glow.addColorStop(0.18, 'rgba(255,160,90,0.38)');
    glow.addColorStop(1, 'rgba(255,140,80,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#ffe9b8';
    ctx.beginPath();
    ctx.arc(sunPos.x, sunPos.y, height * 0.045, 0, Math.PI * 2);
    ctx.fill();
  }

  // Slow sunset clouds, billboarded puffs lit pink from below.
  for (let i = 0; i < 26; i++) {
    const ang = hash2(i, 41) * Math.PI * 2;
    const dist = 2600 + hash2(i, 43) * 2600;
    const cloud = {
      x: cam.pos.x + Math.sin(ang) * dist,
      y: 520 + hash2(i, 47) * 340,
      z: cam.pos.z - Math.cos(ang) * dist,
    };
    const p = cam.project(cloud);
    if (!p || p.x < -400 || p.x > width + 400) continue;
    const w = (240 + hash2(i, 53) * 320) * p.scale * 0.055;
    ctx.fillStyle = 'rgba(255,150,130,0.20)';
    for (let k = 0; k < 4; k++) {
      const ox = (k - 1.5) * w * 0.42;
      const oy = Math.sin(i * 3.1 + k * 1.7) * w * 0.07;
      ctx.beginPath();
      ctx.ellipse(p.x + ox, p.y + oy, w * (0.34 - k * 0.03), w * 0.115, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(90,40,90,0.16)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y - w * 0.06, w * 0.52, w * 0.10, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawSea(ctx, cam, time) {
  const { width, height } = cam;
  // One vast plane just under the shore quads; its screen gradient does the rest.
  const corners = [
    { x: cam.pos.x - 9000, y: -0.5, z: cam.pos.z - 9000 },
    { x: cam.pos.x + 9000, y: -0.5, z: cam.pos.z - 9000 },
    { x: cam.pos.x + 9000, y: -0.5, z: cam.pos.z + 9000 },
    { x: cam.pos.x - 9000, y: -0.5, z: cam.pos.z + 9000 },
  ];
  const pts = corners.map((c) => cam.project(c));
  const grad = ctx.createLinearGradient(0, height * 0.35, 0, height);
  grad.addColorStop(0, '#7a4a72');
  grad.addColorStop(0.35, '#3d5a8a');
  grad.addColorStop(1, '#1d3a63');
  ctx.fillStyle = grad;
  ctx.beginPath();
  let started = false;
  for (const p of pts) {
    if (!p) continue;
    if (!started) { ctx.moveTo(p.x, p.y); started = true; }
    else ctx.lineTo(p.x, p.y);
  }
  // Close along the bottom of the screen so the sea always meets the frame.
  ctx.lineTo(width + 60, height + 60);
  ctx.lineTo(-60, height + 60);
  ctx.closePath();
  ctx.fill();

  // A glitter path under the sun.
  const sunSea = cam.project({
    x: cam.pos.x + SUN.x * 7000, y: 0, z: cam.pos.z + SUN.z * 7000,
  });
  if (sunSea) {
    ctx.fillStyle = 'rgba(255,180,110,0.20)';
    for (let i = 0; i < 46; i++) {
      const t = i / 46;
      const y = sunSea.y + (height - sunSea.y) * t * t;
      const wob = Math.sin(time * 2.2 + i * 1.93) * 26 * t;
      const w = 14 + t * width * 0.16;
      ctx.fillRect(sunSea.x - w / 2 + wob, y, w, 2.4 + t * 3);
    }
  }
}

const visible = [];
const nodeScreen = new Array((GRID + 1) * (GRID + 1));
export function drawTerrain(ctx, cam) {
  // Project the shared heightfield nodes once; quads reuse their corners.
  for (let j = 0; j <= GRID; j++) {
    for (let i = 0; i <= GRID; i++) {
      nodeScreen[j * (GRID + 1) + i] = cam.project({
        x: -WORLD_HALF + i * STEP,
        y: heights[j * (GRID + 1) + i],
        z: -WORLD_HALF + j * STEP,
      });
    }
  }
  // Level of detail by distance: full quads nearby, merged 2x2 and 4x4
  // blocks further out, where haze has already softened every edge.
  visible.length = 0;
  for (let bj = 0; bj < GRID; bj += 4) {
    for (let bi = 0; bi < GRID; bi += 4) {
      const centre = quads[(bj + 2) * GRID + (bi + 2)];
      const dx = centre.cx - cam.pos.x, dz = centre.cz - cam.pos.z;
      const distSq = dx * dx + dz * dz;
      if (distSq > 3600 * 3600) continue;
      const ahead = dx * cam.forward.x + dz * cam.forward.z +
        (centre.ch - cam.pos.y) * cam.forward.y;
      if (ahead < -260) continue;
      const dist = Math.sqrt(distSq);
      const step = dist < 750 ? 1 : dist < 1700 ? 2 : 4;
      for (let j = bj; j < bj + 4; j += step) {
        for (let i = bi; i < bi + 4; i += step) {
          visible.push({ i, j, step, ahead, dist });
        }
      }
    }
  }
  visible.sort((a, b) => b.ahead - a.ahead);
  const margin = 240;
  for (const cell of visible) {
    const { i, j, step, dist } = cell;
    const a = nodeScreen[j * (GRID + 1) + i];
    const b = nodeScreen[j * (GRID + 1) + i + step];
    const c = nodeScreen[(j + step) * (GRID + 1) + i + step];
    const d = nodeScreen[(j + step) * (GRID + 1) + i];
    if (!a || !b || !c || !d) continue;
    if ((a.x < -margin && b.x < -margin && c.x < -margin && d.x < -margin) ||
        (a.x > cam.width + margin && b.x > cam.width + margin &&
         c.x > cam.width + margin && d.x > cam.width + margin) ||
        (a.y < -margin && b.y < -margin && c.y < -margin && d.y < -margin) ||
        (a.y > cam.height + margin && b.y > cam.height + margin &&
         c.y > cam.height + margin && d.y > cam.height + margin)) continue;
    const mid = quads[(j + (step >> 1)) * GRID + (i + (step >> 1))];
    const fogStep = Math.min(FOG_STEPS - 1,
      Math.round((1 - Math.exp(-dist / 2400)) * (FOG_STEPS - 1)));
    ctx.fillStyle = mid.fogged[fogStep];
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.lineTo(c.x, c.y);
    ctx.lineTo(d.x, d.y);
    ctx.closePath();
    ctx.fill();
  }
}

// Pine forest scattered over the meadows and lower slopes. Deterministic
// placement, kept clear of the river, the strip and the snow line.
const trees = [];
for (let i = 0; i < 5200 && trees.length < 1900; i++) {
  const x = (hash2(i, 901) * 2 - 1) * 2050;
  const z = (hash2(i, 907) * 2 - 1) * 2050;
  const h = islandHeight(x, z);
  if (h < 9 || h > 165) continue;
  if (riverDistance(x, z) < 62) continue;
  if (Math.abs(x - RUNWAY.x) < 240 && Math.abs(z - RUNWAY.z) < 460) continue;
  const density = fbm(x / 480 + 31.2, z / 480 + 17.8);
  if (hash2(i, 911) > 0.45 + density * 1.1) continue;
  trees.push({ x, y: h, z, size: 13 + hash2(i, 919) * 11, tint: hash2(i, 929) });
}

const treeDraw = [];
export function drawTrees(ctx, cam) {
  treeDraw.length = 0;
  for (const tree of trees) {
    const dx = tree.x - cam.pos.x, dz = tree.z - cam.pos.z;
    const ahead = dx * cam.forward.x + dz * cam.forward.z;
    if (ahead < 4 || ahead > 1200) continue;
    treeDraw.push({ tree, ahead });
  }
  treeDraw.sort((a, b) => b.ahead - a.ahead);
  for (const { tree, ahead } of treeDraw) {
    const base = cam.project({ x: tree.x, y: tree.y, z: tree.z });
    if (!base || base.x < -60 || base.x > cam.width + 60) continue;
    const h = tree.size * base.scale;
    if (h < 2.2) continue;
    const fog = 1 - Math.exp(-ahead / 2400);
    const mix = (c, hazeC) => Math.round(c + (hazeC - c) * fog);
    const green = `rgb(${mix(30 + tree.tint * 26, HAZE[0])},${mix(92 + tree.tint * 34, HAZE[1])},${mix(46, HAZE[2])})`;
    const dark = `rgb(${mix(22 + tree.tint * 18, HAZE[0])},${mix(70 + tree.tint * 26, HAZE[1])},${mix(38, HAZE[2])})`;
    if (h < 15) {
      ctx.fillStyle = dark;
      ctx.beginPath();
      ctx.moveTo(base.x - h * 0.30, base.y);
      ctx.lineTo(base.x, base.y - h);
      ctx.lineTo(base.x + h * 0.30, base.y);
      ctx.closePath();
      ctx.fill();
      continue;
    }
    // Trunk, then two stacked cones catching the sunset on one side.
    ctx.fillStyle = dark;
    ctx.fillRect(base.x - h * 0.035, base.y - h * 0.22, h * 0.07, h * 0.22);
    for (const [lift, halfW, tall] of [[0.16, 0.34, 0.62], [0.52, 0.24, 0.55]]) {
      const bottomY = base.y - h * lift;
      const topY = bottomY - h * tall;
      ctx.fillStyle = dark;
      ctx.beginPath();
      ctx.moveTo(base.x - h * halfW, bottomY);
      ctx.lineTo(base.x, topY);
      ctx.lineTo(base.x, bottomY);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = green;
      ctx.beginPath();
      ctx.moveTo(base.x, bottomY);
      ctx.lineTo(base.x, topY);
      ctx.lineTo(base.x + h * halfW, bottomY);
      ctx.closePath();
      ctx.fill();
    }
  }
}
