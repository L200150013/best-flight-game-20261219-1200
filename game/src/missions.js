// missions.js — three sorties over Ember Island, each with a different job:
// thread the rings, drop a parcel low in the river valley, then bring her
// home to the strip before the tank runs dry.

import { TargetRing } from './rings.js';
import { RUNWAY } from './terrain.js';

const DEG = Math.PI / 180;

export const MISSIONS = [
  {
    name: 'Mission 1 — Ring Tour',
    brief: 'Thread all 5 sunset rings over the bay and the meadows.',
    start: { x: 420, y: 210, z: 1380 },
    startHeading: 335 * DEG,
    fuel: 100,
    parcel: false,
    landToFinish: false,
    rings: [
      { x: 120, y: 190, z: 820, heading: 345 * DEG },
      { x: -260, y: 230, z: 260, heading: 330 * DEG },
      { x: -620, y: 300, z: -260, heading: 315 * DEG },
      { x: -180, y: 260, z: -760, heading: 60 * DEG },
      { x: 420, y: 220, z: -520, heading: 115 * DEG },
    ],
  },
  {
    name: 'Mission 2 — Parcel Drop',
    brief: 'Carry the parcel low through the river ring, then ride 2 rings home.',
    start: { x: -980, y: 330, z: -1150 },
    startHeading: 150 * DEG,
    fuel: 100,
    parcel: true,
    landToFinish: false,
    rings: [
      { x: -300, y: 120, z: 60, heading: 168 * DEG, radius: 24, parcelDrop: true },
      { x: 260, y: 190, z: 640, heading: 95 * DEG },
      { x: 900, y: 210, z: 420, heading: 80 * DEG },
    ],
  },
  {
    name: 'Mission 3 — Home Before Dark',
    brief: 'One ring over the water, then land on the strip. Mind the fuel.',
    start: { x: -1500, y: 300, z: 900 },
    startHeading: 62 * DEG,
    fuel: 62,
    parcel: false,
    landToFinish: true,
    rings: [
      { x: -420, y: 240, z: 240, heading: 72 * DEG },
    ],
  },
];

export class MissionRun {
  constructor(index) {
    this.index = index;
    this.def = MISSIONS[index];
    this.rings = this.def.rings.map(
      (r) => new TargetRing({ x: r.x, y: r.y, z: r.z }, r.heading, r.radius ?? 27));
    this.ringIndex = 0;
    this.elapsed = 0;
    this.parcelDropped = false;
    this.landed = false;
    this.finished = false;
    this.message = '';
    this.messageUntil = 0;
  }

  get activeRing() {
    return this.ringIndex < this.rings.length ? this.rings[this.ringIndex] : null;
  }

  get ringsDone() { return this.ringIndex; }
  get ringsTotal() { return this.rings.length; }

  objectiveText() {
    if (this.finished) return 'Sortie complete';
    const ring = this.activeRing;
    if (ring) {
      const def = this.def.rings[this.ringIndex];
      if (def.parcelDrop && !this.parcelDropped) return 'Drop the parcel through the low river ring';
      return `Thread ring ${this.ringIndex + 1} of ${this.rings.length}`;
    }
    if (this.def.landToFinish) return 'Land on the home strip — gentle, aligned, slow';
    return 'Head home';
  }

  // Where the guidance arrow points: next ring, else the runway threshold.
  targetPoint() {
    const ring = this.activeRing;
    if (ring) return ring.pos;
    return { x: RUNWAY.x, y: RUNWAY.height + 26, z: RUNWAY.z + RUNWAY.length / 2 };
  }

  // Feed the aircraft's movement; returns events the game should celebrate.
  update(dt, plane, prevPos, now) {
    this.elapsed += dt;
    const events = [];
    const ring = this.activeRing;
    if (ring && ring.crossedBy(prevPos, now)) {
      ring.passed = true;
      ring.flash = 1;
      const def = this.def.rings[this.ringIndex];
      if (def.parcelDrop && plane.carryingParcel) {
        plane.carryingParcel = false;
        this.parcelDropped = true;
        events.push('parcel');
        this.say('Parcel away — clean drop!', now);
      } else {
        events.push('ring');
        this.say(`Ring ${this.ringIndex + 1} threaded!`, now);
      }
      this.ringIndex++;
      if (!this.activeRing && !this.def.landToFinish) {
        this.finished = true;
        events.push('complete');
      }
    }
    for (const r of this.rings) r.flash = Math.max(0, r.flash - dt * 1.6);
    return events;
  }

  say(text, now) {
    this.message = text;
    this.messageUntil = now + 2.6;
  }

  score(plane) {
    const ringPoints = this.ringsDone * 400;
    const fuelBonus = Math.round(plane.fuel) * 6;
    const hullBonus = Math.round(plane.hull) * 4;
    const timeBonus = Math.max(0, 900 - Math.round(this.elapsed) * 6);
    const landingBonus = this.landed ? 800 : 0;
    return {
      rings: ringPoints, fuel: fuelBonus, hull: hullBonus,
      time: timeBonus, landing: landingBonus,
      total: ringPoints + fuelBonus + hullBonus + timeBonus + landingBonus,
    };
  }
}
