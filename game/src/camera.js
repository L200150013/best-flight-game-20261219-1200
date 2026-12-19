// camera.js — chase camera and the 3D-to-2D projection every renderer shares.
// World axes: x east, y up, z south. Heading 0 faces north (-z), growing clockwise.

export function headingVector(heading, pitch) {
  const cp = Math.cos(pitch);
  return {
    x: Math.sin(heading) * cp,
    y: Math.sin(pitch),
    z: -Math.cos(heading) * cp,
  };
}

export class ChaseCamera {
  constructor() {
    this.pos = { x: 0, y: 120, z: 300 };
    this.heading = 0;
    this.pitch = -0.08;
    this.roll = 0;
    this.fov = 1.05; // radians, vertical; widens with speed for the rush of air
    this.width = 1280;
    this.height = 800;
    this.right = { x: 1, y: 0, z: 0 };
    this.up = { x: 0, y: 1, z: 0 };
    this.forward = { x: 0, y: 0, z: -1 };
  }

  resize(width, height) {
    this.width = width;
    this.height = height;
  }

  // Glide in behind and above the aircraft. The offset from the aircraft is
  // smoothed, never the absolute position, so speed cannot stretch the leash
  // while turns still swing the camera wide like a real chase plane.
  follow(plane, dt, groundHeight) {
    const back = 12.6 + plane.speed * 0.034;
    const lift = 3.1 + plane.speed * 0.010;
    const fwd = headingVector(plane.heading, plane.pitch * 0.55);
    const wantOffset = {
      x: -fwd.x * back,
      y: -fwd.y * back + lift,
      z: -fwd.z * back,
    };
    if (!this.offset) this.offset = { ...wantOffset };
    const k = 1 - Math.exp(-dt * 3.6);
    this.offset.x += (wantOffset.x - this.offset.x) * k;
    this.offset.y += (wantOffset.y - this.offset.y) * k;
    this.offset.z += (wantOffset.z - this.offset.z) * k;
    this.pos.x = plane.pos.x + this.offset.x;
    this.pos.y = plane.pos.y + this.offset.y;
    this.pos.z = plane.pos.z + this.offset.z;
    const floor = groundHeight(this.pos.x, this.pos.z) + 2.2;
    if (this.pos.y < floor) this.pos.y = floor;

    let dh = plane.heading - this.heading;
    while (dh > Math.PI) dh -= Math.PI * 2;
    while (dh < -Math.PI) dh += Math.PI * 2;
    this.heading += dh * (1 - Math.exp(-dt * 2.6));
    const wantPitch = plane.pitch * 0.62 - 0.055;
    this.pitch += (wantPitch - this.pitch) * (1 - Math.exp(-dt * 2.8));
    // Roll with the bank, but only partway: the horizon tilts, it never spins.
    this.roll += (plane.bank * 0.52 - this.roll) * (1 - Math.exp(-dt * 3.0));
    const wantFov = 1.02 + Math.min(0.30, plane.speed / 320);
    this.fov += (wantFov - this.fov) * (1 - Math.exp(-dt * 1.6));
    this.buildBasis();
  }

  snapBehind(plane) {
    const fwd = headingVector(plane.heading, 0);
    this.offset = { x: -fwd.x * 14.2, y: 3.5, z: -fwd.z * 14.2 };
    this.pos = {
      x: plane.pos.x + this.offset.x,
      y: plane.pos.y + this.offset.y,
      z: plane.pos.z + this.offset.z,
    };
    this.heading = plane.heading;
    this.pitch = -0.06;
    this.roll = 0;
    this.buildBasis();
  }

  buildBasis() {
    const f = headingVector(this.heading, this.pitch);
    // Right before roll: east of the view direction, kept level.
    let r = { x: Math.cos(this.heading), y: 0, z: Math.sin(this.heading) };
    let u = {
      x: r.y * f.z - r.z * f.y,
      y: r.z * f.x - r.x * f.z,
      z: r.x * f.y - r.y * f.x,
    };
    const cr = Math.cos(this.roll), sr = Math.sin(this.roll);
    const rolledRight = {
      x: r.x * cr + u.x * sr,
      y: r.y * cr + u.y * sr,
      z: r.z * cr + u.z * sr,
    };
    const rolledUp = {
      x: u.x * cr - r.x * sr,
      y: u.y * cr - r.y * sr,
      z: u.z * cr - r.z * sr,
    };
    this.forward = f;
    this.right = rolledRight;
    this.up = rolledUp;
    this.focal = (this.height / 2) / Math.tan(this.fov / 2);
  }

  // Project a world point. Returns null behind the camera; depth is metres ahead.
  project(p) {
    const dx = p.x - this.pos.x, dy = p.y - this.pos.y, dz = p.z - this.pos.z;
    const cz = dx * this.forward.x + dy * this.forward.y + dz * this.forward.z;
    if (cz < 0.6) return null;
    const cx = dx * this.right.x + dy * this.right.y + dz * this.right.z;
    const cy = dx * this.up.x + dy * this.up.y + dz * this.up.z;
    return {
      x: this.width / 2 + (cx / cz) * this.focal,
      y: this.height / 2 - (cy / cz) * this.focal,
      depth: cz,
      scale: this.focal / cz,
    };
  }

  distanceTo(p) {
    const dx = p.x - this.pos.x, dy = p.y - this.pos.y, dz = p.z - this.pos.z;
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
  }
}
