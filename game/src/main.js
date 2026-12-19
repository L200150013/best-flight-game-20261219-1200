// main.js — Ring Runner: three sunset sorties over Ember Island.
// Wires the island, the Emberwing, the rings, the instruments and the sound
// into one game loop with a title, briefings, landings, crashes and scores.

import { ChaseCamera, headingVector } from './camera.js';
import { drawSky, drawSea, drawTerrain, drawTrees, heightAt, RUNWAY } from './terrain.js';
import { Aircraft, Particles, clamp } from './aircraft.js';
import { drawRunway, runwayAlignment } from './rings.js';
import { MISSIONS, MissionRun } from './missions.js';
import { FlightControls } from './input.js';
import { FlightAudio } from './audio.js';
import { drawHud, drawSpeedLines, wrapText } from './hud.js';

const canvas = document.getElementById('sky');
const ctx = canvas.getContext('2d');
const cam = new ChaseCamera();
const plane = new Aircraft();
const particles = new Particles();
const controls = new FlightControls(canvas);
const audio = new FlightAudio();

let screen = 'title';        // title | brief | flying | paused | result | victory
let missionIndex = 0;
let mission = new MissionRun(0);
let totalScore = 0;
let result = null;           // { ok, title, lines, score }
let time = 0;
let shake = 0;
let smokeTimer = 0;
let fallingParcel = null;
let buttons = [];
let demoAutopilot = true;
let lastWarnAt = 0;

function resize() {
  const dpr = Math.min(1.5, window.devicePixelRatio || 1);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
  cam.resize(canvas.width, canvas.height);
}
window.addEventListener('resize', resize);
resize();

function startMission(index) {
  missionIndex = index;
  mission = new MissionRun(index);
  const def = MISSIONS[index];
  plane.reset(def.start, def.startHeading);
  plane.fuel = def.fuel;
  plane.carryingParcel = def.parcel;
  fallingParcel = null;
  particles.items.length = 0;
  cam.snapBehind(plane);
  screen = 'brief';
}

function beginFlight() {
  screen = 'flying';
  demoAutopilot = false;
  audio.wake();
  audio.click();
}

function finishMission(ok, title, lines) {
  const score = mission.score(plane);
  if (ok) totalScore += score.total;
  result = { ok, title, lines, score };
  screen = ok && missionIndex === MISSIONS.length - 1 ? 'victory' : 'result';
  audio.setFlight(0, 0, false);
  if (ok) audio.fanfare();
}

// A gentle autopilot flies the title-screen demo and proves the route exists.
function autopilotControls(target, targetAlt) {
  const dx = target.x - plane.pos.x, dz = target.z - plane.pos.z;
  const bearing = Math.atan2(dx, -dz);
  let err = bearing - plane.heading;
  while (err > Math.PI) err -= Math.PI * 2;
  while (err < -Math.PI) err += Math.PI * 2;
  const roll = clamp(err * 1.15, -0.85, 0.85);
  const altErr = targetAlt - plane.pos.y;
  const pitch = clamp(altErr / 130 - plane.pitch * 1.4, -0.7, 0.7);
  const throttle = plane.speed < 52 ? 0.8 : plane.speed > 66 ? -0.8 : 0;
  return { throttle, roll, pitch };
}

function crash(reason) {
  particles.burst(plane.pos, 90, '#ff8a3c', 26, 1.6, 2.6);
  particles.burst(plane.pos, 60, '#4a4048', 16, 2.6, 3.4);
  particles.burst(plane.pos, 40, '#ffd98a', 34, 0.9, 1.8);
  shake = 1;
  audio.crash();
  finishMission(false, 'CRASHED', [reason, 'The Emberwing will fly again.']);
}

function checkGroundContact(dt) {
  const ground = heightAt(plane.pos.x, plane.pos.z);
  const gear = ground + 1.35;
  if (plane.pos.y > gear) { plane.onGround = false; return; }

  const { overStrip, aligned } = runwayAlignment(plane.pos, plane.heading);
  const sink = -plane.verticalSpeed;
  const gentle = sink < 6.5 && Math.abs(plane.bank) < 0.38;

  if (overStrip && aligned && gentle && plane.speed < 42) {
    // A landing. Roll out, brake, and either finish or take off again.
    if (!plane.onGround) {
      particles.burst(
        { x: plane.pos.x, y: ground + 1, z: plane.pos.z }, 26, '#d8c8a8', 9, 1.1, 1.6);
      audio.thump(0.7);
      mission.say(plane.speed < 30 ? 'Greased it! Beautiful landing.' : 'Down — a firm arrival.', time);
    }
    plane.onGround = true;
    plane.pos.y = gear;
    plane.pitch += (0 - plane.pitch) * Math.min(1, dt * 5);
    plane.bank += (0 - plane.bank) * Math.min(1, dt * 5);
    plane.speed = Math.max(0, plane.speed - dt * (plane.throttle > 0.55 ? -14 : 11));
    if (plane.speed < 5 && plane.throttle < 0.4) {
      if (mission.def.landToFinish && !mission.activeRing) {
        mission.landed = true;
        mission.finished = true;
        finishMission(true, 'HOME BEFORE DARK', [
          'Wheels down on the strip with the light fading.',
          `Fuel left in the tank: ${Math.ceil(plane.fuel)}.`,
        ]);
      } else if (mission.activeRing) {
        mission.say('On the ground — throttle up to take off again.', time);
      }
    }
    return;
  }

  if (overStrip && sink < 13 && plane.speed < 58) {
    // Hard arrival on the strip: bounce, bend something, keep flying.
    plane.hull -= 22;
    plane.pos.y = gear + 2.5;
    plane.pitch = Math.max(plane.pitch, 0.10);
    plane.speed *= 0.82;
    shake = Math.max(shake, 0.55);
    particles.burst(plane.pos, 30, '#ffb84d', 14, 0.8, 1.6);
    audio.thump(1);
    mission.say('Heavy landing! Hull damaged.', time);
    if (plane.hull <= 0) crash('The undercarriage gave up on the strip.');
    return;
  }

  if (ground <= 0.4) {
    crash('You ditched in the sea short of the island.');
    return;
  }
  if (plane.speed > 34 || sink > 9) {
    crash(overStrip
      ? 'Too fast and crooked — the strip ran out.'
      : 'You flew into the island. Terrain always wins.');
    return;
  }
  // A slow forced landing in a field: bent, but alive and able to depart.
  if (!plane.onGround) {
    plane.hull -= 30;
    particles.burst(plane.pos, 40, '#a8b878', 12, 1.4, 2.0);
    audio.thump(1);
    mission.say('Forced landing! Hull badly bent.', time);
    if (plane.hull <= 0) { crash('The airframe broke up in the field.'); return; }
  }
  plane.onGround = true;
  plane.pos.y = gear;
  plane.pitch += (0 - plane.pitch) * Math.min(1, dt * 5);
  plane.bank += (0 - plane.bank) * Math.min(1, dt * 5);
  plane.speed = Math.max(0, plane.speed - dt * (plane.throttle > 0.6 ? -12 : 16));
}

function updateFlight(dt) {
  const prevPos = { ...plane.pos };
  let input;
  if (demoAutopilot && (screen === 'title' || screen === 'flying')) {
    const ring = mission.activeRing;
    input = autopilotControls(ring ? ring.pos : plane.pos, ring ? ring.pos.y : 220);
  } else {
    input = controls.read();
  }
  plane.update(dt, input);

  if (screen === 'flying') {
    const events = mission.update(dt, plane, prevPos, plane.pos);
    for (const event of events) {
      if (event === 'ring') {
        audio.ringChime();
        const ring = mission.rings[mission.ringIndex - 1];
        particles.burst(ring.pos, 42, '#ffd76e', 17, 1.1, 1.5);
      } else if (event === 'parcel') {
        audio.parcelDrop();
        fallingParcel = {
          pos: { x: plane.pos.x, y: plane.pos.y - 2, z: plane.pos.z },
          vel: { x: Math.sin(plane.heading) * plane.speed * 0.55, y: -2,
                 z: -Math.cos(plane.heading) * plane.speed * 0.55 },
          landed: false,
        };
      } else if (event === 'complete') {
        const last = missionIndex === MISSIONS.length - 1;
        finishMission(true,
          last ? 'ALL SORTIES FLOWN' : 'MISSION COMPLETE',
          [mission.def.brief, `Time ${formatTime(mission.elapsed)} · hull ${Math.ceil(plane.hull)} · fuel ${Math.ceil(plane.fuel)}`]);
      }
    }
    checkGroundContact(dt);
    if (plane.hull <= 0 && screen === 'flying') crash('The hull could take no more.');

    // Warnings worth a beep: stall, dry tank, terrain close below.
    const danger = plane.stalled || plane.fuel <= 0 ||
      (plane.pos.y - heightAt(plane.pos.x, plane.pos.z) < 26 && plane.verticalSpeed < -7);
    if (danger && time - lastWarnAt > 1.1) { audio.warning(); lastWarnAt = time; }
  }

  // Exhaust trail, darker as the hull suffers.
  smokeTimer -= dt;
  if (smokeTimer <= 0 && !plane.onGround) {
    smokeTimer = 0.035;
    const tail = plane.toWorld({ x: 0, y: -0.25, z: 3.3 });
    const hurt = plane.hull < 55;
    particles.spawn(tail,
      { x: (Math.random() - 0.5) * 1.6, y: 1.2, z: (Math.random() - 0.5) * 1.6 },
      hurt ? 1.5 : 0.55, hurt ? 0.5 : 0.22,
      hurt ? 'rgba(52,46,52,0.8)' : 'rgba(255,226,200,0.30)', 0.95, 1.2);
  }

  if (fallingParcel && !fallingParcel.landed) {
    const p = fallingParcel;
    p.vel.y = Math.max(-7.5, p.vel.y - 9.8 * dt * 0.55);   // the chute bites
    p.vel.x *= (1 - dt * 0.7);
    p.vel.z *= (1 - dt * 0.7);
    p.pos.x += p.vel.x * dt;
    p.pos.y += p.vel.y * dt;
    p.pos.z += p.vel.z * dt;
    const ground = heightAt(p.pos.x, p.pos.z);
    if (p.pos.y <= ground + 0.8) {
      p.pos.y = ground + 0.8;
      p.landed = true;
      particles.burst(p.pos, 30, '#bfe8ff', 8, 1.0, 1.3);
      mission.say('Parcel delivered to the river village!', time);
    }
  }

  particles.update(dt);
  cam.follow(plane, dt, heightAt);
  if (shake > 0) {
    cam.pos.x += (Math.random() - 0.5) * shake * 2.4;
    cam.pos.y += (Math.random() - 0.5) * shake * 2.4;
    shake = Math.max(0, shake - dt * 1.7);
  }
  audio.setFlight(plane.throttle, plane.speed, screen === 'flying');
}

function formatTime(seconds) {
  const m = Math.floor(seconds / 60), s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

function drawParcel(ctx2) {
  if (!fallingParcel) return;
  const p = fallingParcel;
  const sway = Math.sin(time * 2.4) * 1.4;
  const box = cam.project(p.pos);
  if (!box) return;
  if (!p.landed) {
    const chute = cam.project({ x: p.pos.x + sway, y: p.pos.y + 4.6, z: p.pos.z });
    if (chute) {
      const w = 3.4 * chute.scale;
      ctx2.fillStyle = '#e8553e';
      ctx2.beginPath();
      ctx2.ellipse(chute.x, chute.y, w, w * 0.42, 0, Math.PI, 0);
      ctx2.closePath();
      ctx2.fill();
      ctx2.strokeStyle = 'rgba(255,240,220,0.85)';
      ctx2.lineWidth = 1.4;
      for (const off of [-w, 0, w]) {
        ctx2.beginPath();
        ctx2.moveTo(chute.x + off, chute.y);
        ctx2.lineTo(box.x, box.y - 0.6 * box.scale);
        ctx2.stroke();
      }
    }
  }
  const s = Math.max(3, 1.25 * box.scale);
  ctx2.fillStyle = '#b07a45';
  ctx2.fillRect(box.x - s / 2, box.y - s / 2, s, s * 0.85);
  ctx2.strokeStyle = '#7a5228';
  ctx2.lineWidth = 1.6;
  ctx2.strokeRect(box.x - s / 2, box.y - s / 2, s, s * 0.85);
  ctx2.beginPath();
  ctx2.moveTo(box.x, box.y - s / 2);
  ctx2.lineTo(box.x, box.y + s * 0.35);
  ctx2.stroke();
}

function drawWorld() {
  drawSky(ctx, cam, time);
  drawSea(ctx, cam, time);
  drawTerrain(ctx, cam);
  drawTrees(ctx, cam);
  drawRunway(ctx, cam, time);
  const active = mission.activeRing;
  for (const ring of mission.rings) ring.draw(ctx, cam, time, ring === active);
  drawParcel(ctx);
  particles.draw(ctx, cam);
  if (screen !== 'result' || result?.ok) plane.draw(ctx, cam, time);
  if (screen === 'flying' || screen === 'paused') drawSpeedLines(ctx, cam, plane, time);
}

// --- Screens drawn over the living world. ---
function button(x, y, w, h, label, action) {
  const hover = false;
  ctx.fillStyle = hover ? '#ffb84d' : 'rgba(255,150,60,0.92)';
  ctx.strokeStyle = '#ffe9c4';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 14);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#33182e';
  ctx.font = '900 26px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, x + w / 2, y + h / 2 + 9);
  buttons.push({ x, y, w, h, action });
}

function dim(alpha) {
  ctx.fillStyle = `rgba(20,10,34,${alpha})`;
  ctx.fillRect(0, 0, cam.width, cam.height);
}

function drawTitle() {
  const { width, height } = cam;
  dim(0.18);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd76e';
  ctx.font = '900 96px "Segoe UI", system-ui, sans-serif';
  ctx.shadowColor = 'rgba(255,120,40,0.85)';
  ctx.shadowBlur = 34;
  ctx.fillText('RING RUNNER', width / 2, height * 0.24);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ffe9c4';
  ctx.font = '600 27px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('Three sunset sorties over Ember Island', width / 2, height * 0.24 + 48);
  ctx.font = '600 20px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,233,196,0.92)';
  ctx.fillText('Thread the rings · drop the parcel · land before dark', width / 2, height * 0.24 + 84);
  button(width / 2 - 150, height * 0.68, 300, 68, '▶  FLY', 'fly');
  ctx.font = '600 19px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,233,196,0.95)';
  ctx.fillText('W/S throttle · A/D or mouse to bank · ↑/↓ pitch · R restart · M mute',
    width / 2, height * 0.68 + 112);
  ctx.font = '600 16px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,233,196,0.75)';
  ctx.fillText('Mind your fuel, your hull, and the island itself.', width / 2, height * 0.68 + 142);
}

function drawBrief() {
  const { width, height } = cam;
  dim(0.34);
  const w = Math.min(680, width * 0.86), h = 330;
  const x = width / 2 - w / 2, y = height / 2 - h / 2;
  ctx.fillStyle = 'rgba(26,15,42,0.88)';
  ctx.strokeStyle = 'rgba(255,196,110,0.7)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 20);
  ctx.fill();
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffb84d';
  ctx.font = '900 40px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(mission.def.name.toUpperCase(), width / 2, y + 66);
  ctx.fillStyle = '#ffe9c4';
  ctx.font = '600 23px "Segoe UI", system-ui, sans-serif';
  wrapText(ctx, mission.def.brief, width / 2 - 280, y + 112, 560, 32);
  ctx.textAlign = 'center';
  ctx.font = '600 19px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,233,196,0.85)';
  const facts = [
    `Rings: ${mission.ringsTotal}${mission.def.parcel ? ' · parcel aboard' : ''}` +
      `${mission.def.landToFinish ? ' · then land on the strip' : ''}`,
    `Fuel: ${mission.def.fuel} · W/S throttle · A/D bank · ↑/↓ pitch · mouse steers`,
  ];
  facts.forEach((line, i) => ctx.fillText(line, width / 2, y + 196 + i * 30));
  button(width / 2 - 150, y + h - 92, 300, 64, 'TAKE OFF', 'takeoff');
}

function drawResult() {
  const { width, height } = cam;
  dim(result.ok ? 0.30 : 0.42);
  const w = Math.min(660, width * 0.86), h = 430;
  const x = width / 2 - w / 2, y = height / 2 - h / 2;
  ctx.fillStyle = 'rgba(26,15,42,0.90)';
  ctx.strokeStyle = result.ok ? 'rgba(123,228,149,0.75)' : 'rgba(255,110,90,0.75)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 20);
  ctx.fill();
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = result.ok ? '#7be495' : '#ff8a75';
  ctx.font = '900 46px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(result.title, width / 2, y + 70);
  ctx.fillStyle = '#ffe9c4';
  ctx.font = '600 21px "Segoe UI", system-ui, sans-serif';
  result.lines.forEach((line, i) => ctx.fillText(line, width / 2, y + 112 + i * 30));
  if (result.ok) {
    const s = result.score;
    const rows = [
      ['Rings threaded', s.rings],
      ['Fuel remaining', s.fuel],
      ['Hull intact', s.hull],
      ['Swift flying', s.time],
    ];
    if (s.landing) rows.push(['Landing bonus', s.landing]);
    ctx.font = '600 20px "Segoe UI", system-ui, sans-serif';
    rows.forEach(([label, value], i) => {
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(255,233,196,0.88)';
      ctx.fillText(label, x + 110, y + 196 + i * 30);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#ffd76e';
      ctx.fillText(String(value), x + w - 110, y + 196 + i * 30);
    });
    const totalY = y + 196 + rows.length * 30 + 8;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffe9c4';
    ctx.font = '900 24px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('Sortie score', x + 110, totalY);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffd76e';
    ctx.fillText(String(s.total), x + w - 110, totalY);
    ctx.textAlign = 'center';
    ctx.font = '700 19px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,233,196,0.85)';
    ctx.fillText(`Campaign total: ${totalScore}`, width / 2, totalY + 34);
  }
  const label = !result.ok ? 'FLY IT AGAIN'
    : screen === 'victory' ? 'FLY THE CAMPAIGN AGAIN' : 'NEXT MISSION ▶';
  button(width / 2 - 190, y + h - 84, 380, 62, label, 'next');
}

function drawPaused() {
  dim(0.45);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9c4';
  ctx.font = '900 54px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('PAUSED', cam.width / 2, cam.height / 2 - 30);
  ctx.font = '600 21px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('P or Esc to resume · R to restart the sortie', cam.width / 2, cam.height / 2 + 16);
  ctx.fillText('W/S throttle · A/D or mouse bank · ↑/↓ pitch', cam.width / 2, cam.height / 2 + 50);
}

function advance() {
  audio.wake();
  if (screen === 'title') { totalScore = 0; startMission(0); }
  else if (screen === 'brief') beginFlight();
  else if (screen === 'result') {
    if (result.ok) startMission(missionIndex + 1);
    else startMission(missionIndex);
  } else if (screen === 'victory') { totalScore = 0; startMission(0); }
  else if (screen === 'paused') screen = 'flying';
}

controls.onAction = (action) => {
  audio.wake();
  if (action === 'confirm') advance();
  else if (action === 'restart' && screen !== 'title') startMission(missionIndex);
  else if (action === 'pause') {
    if (screen === 'flying') screen = 'paused';
    else if (screen === 'paused') screen = 'flying';
  } else if (action === 'mute') audio.toggleMute();
};
controls.onClick = (x, y) => {
  audio.wake();
  const hit = buttons.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
  if (hit) advance();
};

// Opening scene: the demo flight, already threading toward ring one.
startMission(0);
screen = 'title';
demoAutopilot = true;

let lastStamp = performance.now();
function frame(now) {
  const dt = Math.min(0.12, (now - lastStamp) / 1000);
  lastStamp = now;
  time += dt;
  buttons = [];
  if (screen !== 'paused') {
    // Substep the flight model so a slow frame still flies true.
    const steps = Math.max(1, Math.ceil(dt / (1 / 60)));
    for (let i = 0; i < steps; i++) updateFlight(dt / steps);
  }
  drawWorld();
  if (screen === 'flying' || screen === 'paused') drawHud(ctx, cam, plane, mission, time);
  if (screen === 'title') drawTitle();
  else if (screen === 'brief') drawBrief();
  else if (screen === 'result' || screen === 'victory') drawResult();
  else if (screen === 'paused') drawPaused();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Hooks for automated flight checks and screenshot poses; harmless in play.
window.RingRunner = {
  start(index = 0) { totalScore = 0; startMission(index); beginFlight(); },
  brief(index = 0) { startMission(index); },
  title() { startMission(0); screen = 'title'; demoAutopilot = true; },
  place(pose) {
    if (pose.x !== undefined) plane.pos.x = pose.x;
    if (pose.y !== undefined) plane.pos.y = pose.y;
    if (pose.z !== undefined) plane.pos.z = pose.z;
    if (pose.headingDeg !== undefined) plane.heading = pose.headingDeg * Math.PI / 180;
    if (pose.pitchDeg !== undefined) plane.pitch = pose.pitchDeg * Math.PI / 180;
    if (pose.bankDeg !== undefined) plane.bank = pose.bankDeg * Math.PI / 180;
    if (pose.speed !== undefined) plane.speed = pose.speed;
    if (pose.throttle !== undefined) plane.throttle = pose.throttle;
    if (pose.fuel !== undefined) plane.fuel = pose.fuel;
    if (pose.hull !== undefined) plane.hull = pose.hull;
    plane.onGround = false;
    cam.snapBehind(plane);
  },
  autopilot(on) { demoAutopilot = on; },
  profile() {
    const parts = {
      sky: () => drawSky(ctx, cam, time),
      sea: () => drawSea(ctx, cam, time),
      terrain: () => drawTerrain(ctx, cam),
      trees: () => drawTrees(ctx, cam),
      runway: () => drawRunway(ctx, cam, time),
      plane: () => plane.draw(ctx, cam, time),
      hud: () => drawHud(ctx, cam, plane, mission, time),
    };
    const out = {};
    for (const [name, fn] of Object.entries(parts)) {
      const t0 = performance.now();
      for (let i = 0; i < 20; i++) fn();
      out[name] = Math.round((performance.now() - t0) / 20 * 10) / 10;
    }
    return out;
  },
  state() {
    return {
      screen, missionIndex,
      pos: { ...plane.pos }, headingDeg: plane.headingDeg,
      speedKmh: plane.speedKmh, throttle: plane.throttle,
      onGround: plane.onGround, fuel: plane.fuel, hull: plane.hull,
      ringsDone: mission.ringsDone, ringsTotal: mission.ringsTotal,
      objective: mission.objectiveText(), totalScore,
      result: result ? { ok: result.ok, title: result.title } : null,
    };
  },
};
