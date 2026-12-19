// hud.js — lit flight instruments: altitude, speed and heading big enough to
// read at a glance, a compass ribbon, fuel and hull gauges, and the arrow
// that points at whatever the mission wants next.

const INK = '#ffe9c4';
const AMBER = '#ffb84d';
const PANEL = 'rgba(24,14,38,0.62)';
const EDGE = 'rgba(255,196,110,0.55)';

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PANEL;
  ctx.strokeStyle = EDGE;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 12);
  ctx.fill();
  ctx.stroke();
}

function gauge(ctx, x, y, w, label, fraction, colour, warn) {
  ctx.fillStyle = 'rgba(255,233,196,0.85)';
  ctx.font = '700 13px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(label, x, y - 5);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, 13, 6);
  ctx.fill();
  ctx.fillStyle = warn ? '#ff5545' : colour;
  const filled = Math.max(0, Math.min(1, fraction)) * w;
  if (filled > 2) {
    ctx.beginPath();
    ctx.roundRect(x, y, filled, 13, 6);
    ctx.fill();
  }
}

function bigReadout(ctx, x, y, label, value, unit, align = 'left') {
  ctx.textAlign = align;
  ctx.fillStyle = AMBER;
  ctx.font = '700 14px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(label, x, y);
  ctx.fillStyle = INK;
  ctx.font = '800 46px "Segoe UI", system-ui, sans-serif';
  ctx.shadowColor = 'rgba(255,150,60,0.65)';
  ctx.shadowBlur = 12;
  ctx.fillText(value, x, y + 46);
  ctx.shadowBlur = 0;
  const w = ctx.measureText(value).width;
  ctx.fillStyle = 'rgba(255,233,196,0.8)';
  ctx.font = '700 15px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(unit, align === 'left' ? x + w + 7 : x - w - 7, y + 46);
}

export function drawCompass(ctx, cam, plane) {
  const { width } = cam;
  const cx = width / 2, y = 16, w = Math.min(560, width * 0.52), h = 52;
  panel(ctx, cx - w / 2, y, w, h);
  const heading = plane.headingDeg;
  const pxPerDeg = w / 110;
  ctx.save();
  ctx.beginPath();
  ctx.rect(cx - w / 2 + 4, y + 2, w - 8, h - 4);
  ctx.clip();
  ctx.textAlign = 'center';
  for (let d = -70; d <= 70; d += 5) {
    const deg = ((Math.round(heading / 5) * 5 + d) % 360 + 360) % 360;
    const x = cx + (deg - heading + (deg - heading < -180 ? 360 : deg - heading > 180 ? -360 : 0)) * pxPerDeg;
    if (x < cx - w / 2 || x > cx + w / 2) continue;
    const major = deg % 30 === 0;
    ctx.strokeStyle = major ? INK : 'rgba(255,233,196,0.45)';
    ctx.lineWidth = major ? 2.4 : 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y + h - 8);
    ctx.lineTo(x, y + h - (major ? 22 : 15));
    ctx.stroke();
    if (major) {
      const names = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' };
      ctx.fillStyle = names[deg] ? AMBER : INK;
      ctx.font = `800 ${names[deg] ? 21 : 16}px "Segoe UI", system-ui, sans-serif`;
      ctx.fillText(names[deg] ?? String(deg / 10).padStart(2, '0'), x, y + 24);
    }
  }
  ctx.restore();
  // Centre caret and the heading number itself, big.
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.moveTo(cx - 9, y + h + 2);
  ctx.lineTo(cx + 9, y + h + 2);
  ctx.lineTo(cx, y + h + 14);
  ctx.closePath();
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.font = '800 30px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = INK;
  ctx.shadowColor = 'rgba(255,150,60,0.65)';
  ctx.shadowBlur = 10;
  ctx.fillText(`${String(Math.round(heading)).padStart(3, '0')}°`, cx, y + h + 46);
  ctx.shadowBlur = 0;
  ctx.font = '700 12px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = AMBER;
  ctx.fillText('HEADING', cx, y + h + 62);
}

export function drawTargetArrow(ctx, cam, plane, target) {
  const dx = target.x - plane.pos.x, dz = target.z - plane.pos.z;
  const dist = Math.sqrt(dx * dx + dz * dz);
  const bearing = Math.atan2(dx, -dz);
  let rel = bearing - plane.heading;
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel < -Math.PI) rel += Math.PI * 2;
  const onScreen = cam.project(target);
  const { width, height } = cam;
  const inView = onScreen && Math.abs(rel) < 0.62 &&
    onScreen.x > 70 && onScreen.x < width - 70 &&
    onScreen.y > 90 && onScreen.y < height - 150;
  if (inView) {
    // A bracket around the target itself, with its range.
    const s = 30;
    ctx.strokeStyle = 'rgba(255,210,110,0.9)';
    ctx.lineWidth = 2.6;
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      ctx.beginPath();
      ctx.moveTo(onScreen.x + sx * s, onScreen.y + sy * s - sy * 13);
      ctx.lineTo(onScreen.x + sx * s, onScreen.y + sy * s);
      ctx.lineTo(onScreen.x + sx * s - sx * 13, onScreen.y + sy * s);
      ctx.stroke();
    }
    ctx.textAlign = 'center';
    ctx.font = '800 19px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = INK;
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 6;
    ctx.fillText(`${Math.round(dist)} m`, onScreen.x, onScreen.y + s + 24);
    ctx.shadowBlur = 0;
    return;
  }
  // Off-screen: an arrow pinned to the edge, pointing the way to turn.
  const cx = width / 2, cy = height / 2;
  const rx = width / 2 - 86, ry = height / 2 - 150;
  const ang = rel - Math.PI / 2;
  const x = cx + Math.cos(ang) * rx;
  const y = cy + Math.sin(ang) * ry;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rel);
  ctx.fillStyle = 'rgba(255,184,77,0.95)';
  ctx.shadowColor = 'rgba(255,140,50,0.8)';
  ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.moveTo(0, -26);
  ctx.lineTo(17, 14);
  ctx.lineTo(0, 5);
  ctx.lineTo(-17, 14);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.textAlign = 'center';
  ctx.font = '800 18px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = INK;
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 6;
  ctx.fillText(`${Math.round(dist)} m`, x, y + 44);
  ctx.shadowBlur = 0;
}

export function drawHud(ctx, cam, plane, mission, time) {
  const { width, height } = cam;

  drawCompass(ctx, cam, plane);
  drawTargetArrow(ctx, cam, plane, mission.targetPoint());

  // Mission card, top left.
  panel(ctx, 18, 16, 322, 96);
  ctx.textAlign = 'left';
  ctx.fillStyle = AMBER;
  ctx.font = '800 17px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(mission.def.name.toUpperCase(), 36, 46);
  ctx.fillStyle = INK;
  ctx.font = '600 16.5px "Segoe UI", system-ui, sans-serif';
  wrapText(ctx, mission.objectiveText(), 36, 72, 290, 21);
  // Ring pips.
  for (let i = 0; i < mission.ringsTotal; i++) {
    const x = 42 + i * 30, y = 98;
    ctx.strokeStyle = i < mission.ringsDone ? '#7be495' : 'rgba(255,196,110,0.85)';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.arc(x, y, 9, 0, Math.PI * 2);
    ctx.stroke();
    if (i < mission.ringsDone) {
      ctx.fillStyle = '#7be495';
      ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill();
    }
  }
  const mins = Math.floor(mission.elapsed / 60);
  const secs = Math.floor(mission.elapsed % 60);
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(255,233,196,0.85)';
  ctx.font = '700 17px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(`${mins}:${String(secs).padStart(2, '0')}`, 322, 102);

  // Altitude bottom left, speed bottom right — the two numbers that matter.
  panel(ctx, 18, height - 138, 252, 120);
  bigReadout(ctx, 38, height - 112, 'ALTITUDE', String(Math.max(0, Math.round(plane.pos.y))), 'm');
  ctx.textAlign = 'left';
  ctx.font = '700 16px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = plane.verticalSpeed < -9 ? '#ff8a75' : 'rgba(255,233,196,0.85)';
  const vs = plane.verticalSpeed;
  ctx.fillText(`${vs >= 0 ? '▲' : '▼'} ${Math.abs(vs).toFixed(1)} m/s`, 38, height - 34);

  panel(ctx, width - 270, height - 138, 252, 120);
  bigReadout(ctx, width - 250, height - 112, 'SPEED',
    String(Math.round(plane.speedKmh)), 'km/h');
  gauge(ctx, width - 250, height - 44, 212, 'THROTTLE', plane.throttle, AMBER, false);

  // Fuel and hull, bottom centre.
  const cw = 300;
  panel(ctx, width / 2 - cw / 2, height - 104, cw, 86);
  gauge(ctx, width / 2 - cw / 2 + 22, height - 70, cw - 44,
    `FUEL ${Math.ceil(plane.fuel)}`, plane.fuel / 100, '#7be495', plane.fuel < 22);
  gauge(ctx, width / 2 - cw / 2 + 22, height - 38, cw - 44,
    `HULL ${Math.ceil(plane.hull)}`, plane.hull / 100, '#6ec3e8', plane.hull < 35);

  // Warnings that flash where the pilot is already looking.
  ctx.textAlign = 'center';
  const flash = Math.sin(time * 7) > -0.2;
  if (plane.stalled && flash) {
    ctx.font = '900 34px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#ff5545';
    ctx.shadowColor = 'rgba(255,60,40,0.8)';
    ctx.shadowBlur = 14;
    ctx.fillText('STALL — NOSE DOWN, ADD POWER', width / 2, height * 0.30);
    ctx.shadowBlur = 0;
  } else if (plane.fuel <= 0 && flash) {
    ctx.font = '900 32px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#ff5545';
    ctx.fillText('TANK DRY — GLIDE HER HOME', width / 2, height * 0.30);
  } else if (plane.fuel < 22 && flash) {
    ctx.font = '800 26px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = AMBER;
    ctx.fillText('LOW FUEL', width / 2, height * 0.30);
  }

  // Mission message toast.
  if (mission.message && time < mission.messageUntil) {
    ctx.font = '900 38px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#ffe9a8';
    ctx.shadowColor = 'rgba(255,150,50,0.9)';
    ctx.shadowBlur = 18;
    ctx.fillText(mission.message, width / 2, height * 0.20);
    ctx.shadowBlur = 0;
  }
}

export function drawSpeedLines(ctx, cam, plane, time) {
  if (plane.speed < 62) return;
  const { width, height } = cam;
  const strength = Math.min(1, (plane.speed - 62) / 38);
  ctx.strokeStyle = `rgba(255,240,220,${0.20 * strength})`;
  ctx.lineWidth = 2;
  for (let i = 0; i < 26; i++) {
    const seed = (i * 137.5 + Math.floor(time * 9) * 61.7) % 360;
    const ang = (seed / 360) * Math.PI * 2;
    const r0 = Math.min(width, height) * (0.42 + ((i * 29) % 10) / 28);
    const r1 = r0 + 46 + strength * 90;
    const cx = width / 2, cy = height / 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0 * 0.72);
    ctx.lineTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1 * 0.72);
    ctx.stroke();
  }
}

export function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '', yy = y;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      ctx.fillText(line, x, yy);
      line = word;
      yy += lineHeight;
    } else line = trial;
  }
  if (line) ctx.fillText(line, x, yy);
  return yy;
}
