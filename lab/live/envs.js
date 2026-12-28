/* The three environments of the live controller: physics, camera image, goals and shoves. No DOM in here, so the file
   also runs in Node for the tests against the original simulators.

   Every environment offers: start({state, goal}), step(action), push(shove), setGoal(goal), done(), view() (its state as
   numbers, for drawing), goalView(), look(), the 224 x 224 image that the encoder sees now, and render(view), the image
   of any other state. */
(window.LiveParts ||= {}).envs = function (root) {
'use strict';
const SIDE = 224, f32 = Math.fround, clip = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const wrap = a => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));

// ------------------------------------------------------------------------------------------------ TwoRoom
/* swm/TwoRoom-v1 with its default variation: 224 x 224 px, a vertical wall at x = 112, one door centred at y = 49. */
class TwoRoom {
  constructor() { this.pos = [60, 112]; this.goal = [164, 112]; this.background = null; }
  static clampBorder(v) { return clip(v, 14 + 7, 224 - 14 - 7); }
  static inDoor(y) { return y >= 49 - 14 - 1.75 && y <= 49 + 14 + 1.75; }
  /* A point the agent's centre can occupy: inside the border, and beside the wall unless it stands in the door. */
  static feasible(p) {
    let x = TwoRoom.clampBorder(p[0]); const y = TwoRoom.clampBorder(p[1]);
    if (x > 100 && x < 124 && !TwoRoom.inDoor(y)) x = x < 112 ? 99.5 : 124.5;
    return [f32(x), f32(y)];
  }
  static collide(from, to) {                                               // _apply_collisions
    let x = TwoRoom.clampBorder(to[0]); const y = TwoRoom.clampBorder(to[1]);
    if (from[0] < 112) { if (x > 100 && !TwoRoom.inDoor(y)) x = 99.5; }
    else if (x < 124 && !TwoRoom.inDoor(y)) x = 124.5;
    return [f32(x), f32(y)];
  }
  start({ state, goal }) { this.pos = TwoRoom.feasible(state); this.setGoal(goal); }
  setGoal(g) { this.goal = TwoRoom.feasible(g); }
  view() { return this.pos; }
  look() { return this.render(this.pos); }
  goalView() { return this.goal; }
  done() { return this.dist() < 16; }
  dist() { return Math.hypot(this.pos[0] - this.goal[0], this.pos[1] - this.goal[1]); }
  /* One physical frame: action in [-1, 1]^2 times the speed of 5 px. */
  step(a) { this.pos = TwoRoom.collide(this.pos, [0, 1].map(i => f32(this.pos[i] + f32(f32(clip(a[i], -1, 1)) * 5)))); }
  /* Displacement by hand: moved in small pieces, so walls stop it and the door lets it through. */
  push({ d }) {
    const n = Math.max(1, Math.ceil(Math.hypot(d[0], d[1]) / 2));
    for (let i = 0; i < n; i++) this.pos = TwoRoom.collide(this.pos, [this.pos[0] + d[0] / n, this.pos[1] + d[1] / n]);
  }
  walls() {                                                                // 1 where black: wall stripe and border lines
    if (this.background) return this.background;
    const m = new Uint8Array(SIDE * SIDE), line = v => (v >= 10 && v < 14) || (v >= 210 && v < 214);
    for (let y = 0; y < SIDE; y++) for (let x = 0; x < SIDE; x++) if ((x >= 107 && x <= 117 && !(y >= 35 && y <= 63)) || line(x) || line(y)) m[y * SIDE + x] = 1;
    return (this.background = m);
  }
  /* The env's render: a Gaussian dot of std 7 alpha-blended in red, in float32 and truncated to uint8 as there. */
  render(pos) {
    const m = this.walls(), out = new Uint8Array(SIDE * SIDE * 3), px = f32(pos[0]), py = f32(pos[1]);
    const dot = new Float32Array(SIDE * SIDE); let top = 0;
    for (let y = 0; y < SIDE; y++) {
      const dy = f32(y - py), dy2 = f32(dy * dy);
      for (let x = 0; x < SIDE; x++) {
        const dx = f32(x - px), v = f32(Math.exp(f32(-f32(f32(dx * dx) + dy2) / 98)));
        dot[y * SIDE + x] = v; if (v > top) top = v;
      }
    }
    for (let i = 0; i < dot.length; i++) {
      const a = Math.min(1, f32(dot[i] / top)), base = m[i] ? 0 : 255, bg = f32(base * f32(1 - a));
      out[3 * i] = f32(bg + f32(255 * a)); out[3 * i + 1] = out[3 * i + 2] = bg;
    }
    return out;
  }
}
TwoRoom.solver = { floor: .05, rank: 0, waypoints: 100 };
TwoRoom.frames = 200;

// ------------------------------------------------------------------------------------------------ Reacher
/* dm_control's reacher as swm/ReacherDMControl-v0 runs it: two hinge joints in a plane under a fixed camera. The
   equations of motion are MuJoCo's for this model (Euler step, implicit damping, soft limit on the wrist); the image is
   ray-cast with the lighting of MuJoCo's renderer over a picture of the empty floor. */
const H = .02, DAMP = .01, GEAR = .05, LIMIT = 2.7925268, LINK = .12, RAD = .01;
const I1 = 6.33135639e-05 + .0418879 * .06 ** 2 + (.03560472 + .00418879) * LINK ** 2, I2 = 3.91756604e-05 + .03560472 * .05 ** 2 + 1.67551608e-07 + .00418879 * LINK ** 2;
const COUPLE = (.03560472 * .05 + .00418879 * LINK) * LINK, WRIST = 20740.54873182;
const LENS = 112 / Math.tan(Math.PI / 8), EYE = .75, ARM = [.7, .5, .3], TIP = [.7, .4, .2], HUB = [.3, .5, .7];
const SAMPLES = [[.375, .125], [.875, .375], [.125, .625], [.625, .875]];
class Reacher {
  constructor({ floor }) { this.floor = floor; this.q = [0, 0]; this.v = [0, 0]; this.goal = [1, 1]; }
  static tip([a, b]) { return [LINK * (Math.cos(a) + Math.cos(a + b)), LINK * (Math.sin(a) + Math.sin(a + b))]; }
  /* Joint angles that put the fingertip on p, on the side of the elbow that is closer to `near`. */
  static reach(p, near) {
    const r = clip(Math.hypot(p[0], p[1]), .046, .236), at = Math.atan2(p[1], p[0]), bend = Math.acos(clip(r * r / (2 * LINK * LINK) - 1, -1, 1));
    const both = [bend, -bend].map(b => [near[0] + wrap(at - b / 2 - near[0]), b]), far = q => Math.abs(q[0] - near[0]) + Math.abs(q[1] - near[1]);
    return far(both[0]) <= far(both[1]) ? both[0] : both[1];
  }
  start({ state, goal }) { this.q = [state[0], clip(state[1], -2.75, 2.75)]; this.v = [0, 0]; this.setGoal(goal); }
  setGoal(g) { this.goal = [g[0], clip(g[1], -2.75, 2.75)]; }
  view() { return this.q; }
  look() { return this.render(this.q); }
  goalView() { return this.goal; }
  done() { return Math.abs(wrap(this.q[0] - this.goal[0])) < .05 && Math.abs(this.q[1] - this.goal[1]) < .05; }
  push({ to, d }) { const q = to ? Reacher.reach(to, this.q) : [this.q[0] + d[0], this.q[1] + d[1]]; this.q = [q[0], clip(q[1], -2.75, 2.75)]; this.v = [0, 0]; }
  step(a) { const u = [clip(a[0], -1, 1), clip(a[1], -1, 1)]; this.tick(u); this.tick(u); }
  tick(u) {
    const [q0, q1] = this.q, [v0, v1] = this.v, c = Math.cos(q1), s = Math.sin(q1), a = I1 + I2 + 2 * COUPLE * c, b = I2 + COUPLE * c, d = I2;
    const f0 = GEAR * u[0] - DAMP * v0 + COUPLE * s * (2 * v0 * v1 + v1 * v1); let f1 = GEAR * u[1] - DAMP * v1 - COUPLE * s * v0 * v0;
    const gap = LIMIT - Math.abs(q1);
    if (gap < 0) {                                                         // MuJoCo's soft constraint: solref .02 1, solimp .9 .95 .001
      const side = q1 > 0 ? -1 : 1, x = Math.min(1, -gap / .001), imp = .9 + .05 * (x < .5 ? 2 * x * x : 1 - 2 * (1 - x) ** 2), det = a * d - b * b;
      const want = -2 / (.95 * .04) * side * v1 - imp * gap / (.95 * .04) ** 2, have = side * (a * f1 - b * f0) / det;
      f1 += side * Math.max(0, (want - have) / (a / det + (1 - imp) / imp * WRIST));
    }
    const A = a + H * DAMP, E = d + H * DAMP, det = A * E - b * b;
    this.v = [v0 + H * (E * f0 - b * f1) / det, v1 + H * (A * f1 - b * f0) / det]; this.q = [q0 + H * this.v[0], q1 + H * this.v[1]];
  }
  render(q) {
    const out = Uint8Array.from(this.floor), c0 = Math.cos(q[0]), s0 = Math.sin(q[0]), c1 = Math.cos(q[0] + q[1]), s1 = Math.sin(q[0] + q[1]), z = RAD;
    const O = [0, 0], W = [LINK * c0, LINK * s0], E = [W[0] + .1 * c1, W[1] + .1 * s1], F = [W[0] + LINK * c1, W[1] + LINK * s1], h = z - EYE;
    let t, n;                                                              // nearest hit so far along the ray and its normal
    const ball = (x, y, c) => {
      const b = x * c[0] + y * c[1] - h, m = x * x + y * y + 1, D = b * b - m * (c[0] * c[0] + c[1] * c[1] + h * h - RAD * RAD); if (D < 0) return false;
      const s = (b - Math.sqrt(D)) / m; if (s >= t) return false;
      t = s; n = [(s * x - c[0]) / RAD, (s * y - c[1]) / RAD, (-s - h) / RAD]; return true;
    };
    const capsule = (x, y, a, b, ux, uy) => {                              // along and across the axis a-b
      const dl = x * ux + y * uy, dt = -x * uy + y * ux, ot = a[0] * uy - a[1] * ux, ol = -(a[0] * ux + a[1] * uy), A = dt * dt + 1, B = ot * dt + h, D = B * B - A * (ot * ot + h * h - RAD * RAD);
      if (D >= 0) { const s = (-B - Math.sqrt(D)) / A, l = ol + s * dl; if (l >= 0 && l <= Math.hypot(b[0] - a[0], b[1] - a[1])) { if (s >= t) return false; const c = (ot + s * dt) / RAD; t = s; n = [-c * uy, c * ux, (-s - h) / RAD]; return true; } }
      const i = ball(x, y, a), j = ball(x, y, b); return i || j;
    };
    const near = (x, y, a, b) => { const ux = b[0] - a[0], uy = b[1] - a[1], s = clip(((x - a[0]) * ux + (y - a[1]) * uy) / (ux * ux + uy * uy || 1), 0, 1); return Math.hypot(x - a[0] - s * ux, y - a[1] - s * uy) < RAD; };
    const P = [O, W, E, F], X = P.map(p => 112 - LENS * p[0] / h), Y = P.map(p => 112 + LENS * p[1] / h), lo = a => Math.max(0, Math.floor(Math.min(...a) - 6)), hi = a => Math.min(SIDE - 1, Math.ceil(Math.max(...a) + 6));
    for (let y = lo(Y); y <= hi(Y); y++) for (let x = lo(X); x <= hi(X); x++) {
      const o = 3 * (y * SIDE + x), sum = [0, 0, 0]; let seen = false;
      for (const [mx, my] of SAMPLES) {
        const dx = (x + mx - 112) / LENS, dy = (112 - y - my) / LENS; let rgb = null; t = 1e9; n = null;
        const top = EYE - 2 * RAD, hub = Math.hypot(top * dx, top * dy) < .011; if (hub) { t = top; n = [0, 0, 1]; rgb = HUB; }
        if (capsule(dx, dy, O, W, c0, s0)) rgb = ARM; if (capsule(dx, dy, W, E, c1, s1)) rgb = ARM; if (ball(dx, dy, F)) rgb = TIP;
        if (rgb && rgb !== HUB) {                                          // headlight and lamp, both straight down
          const px = t * dx, py = t * dy, l = Math.hypot(px, py, t), hx = -px / l, hy = -py / l, hz = t / l + 1, nz = Math.max(n[2], 0);
          const shine = nz > 0 ? .2 * Math.max(0, (n[0] * hx + n[1] * hy + n[2] * hz) / Math.hypot(hx, hy, hz)) ** 64 : 0;
          for (let c = 0; c < 3; c++) sum[c] += 255 * Math.min(1, rgb[c] * (.4 + 1.5 * nz) + shine); seen = true;
        } else {
          const gx = EYE * dx, gy = EYE * dy, dark = !rgb && (near(gx, gy, O, W) || near(gx, gy, W, E) || near(gx, gy, F, F)); seen ||= dark;
          for (let c = 0; c < 3; c++) sum[c] += this.floor[o + c] * (dark ? .6 : 1);
        }
      }
      if (seen) for (let c = 0; c < 3; c++) out[o + c] = Math.round(sum[c] / 4);
    }
    return out;
  }
}
Reacher.solver = { floor: .1, rank: 0, waypoints: 200 };
Reacher.frames = 600;

// ------------------------------------------------------------------------------------------------ PushT
/* swm/PushT-v1: the environment's physics engine (Munk2D) and its drawing rules, compiled to WebAssembly from pusht.c.
   State: pusher x, y, block x, y, block angle, pusher velocity. */
class PushT {
  constructor({ wasm }) {
    const none = () => 0, x = new WebAssembly.Instance(new WebAssembly.Module(wasm), { wasi_snapshot_preview1: new Proxy({}, { get: () => none }) }).exports;
    x._initialize?.(); x.init(); this.x = x; this.goal = [256, 400, 256, 256, 0]; this.canvas = null;
  }
  place(s) { this.x.init(); this.x.set_state(s[0], s[1], s[2], s[3], s[4], s[5] || 0, s[6] || 0); }
  read() { return Array.from(new Float64Array(this.x.memory.buffer, this.x.obs(), 7)); }
  start({ state, goal }) { this.place(state); this.setGoal(goal); }
  setGoal(g) { this.goal = Array.from(g).slice(0, 5); }
  view() { return this.read(); }
  goalView() { return this.goal; }
  done() { const s = this.read(), g = this.goal; return Math.hypot(s[0] - g[0], s[1] - g[1], s[2] - g[2], s[3] - g[3]) < 20 && Math.abs(wrap(s[4] - g[4])) < Math.PI / 9; }
  /* The pusher is steered towards position + 100 a. That target stays on the table; an action that aims inside is left as it is. */
  step(a) { const s = this.read(); this.x.act(...[a[0], a[1]].map((v, i) => clip(f32(f32(clip(v, -1, 1)) * 100) / 100, (8 - s[i]) / 100, (504 - s[i]) / 100))); }
  /* what: 0 the pusher, 1 the block; turn in radians */
  push({ what, d, turn = 0 }) {
    const s = this.read(), i = 2 * what; s[i] = clip(s[i] + d[0], what ? 90 : 25, what ? 422 : 487); s[i + 1] = clip(s[i + 1] + d[1], what ? 90 : 25, what ? 422 : 487);
    if (what) s[4] += turn; s[5] = s[6] = 0; this.place(s);
  }
  /* Drawing another state must not touch the running simulation: it happens in a second copy. */
  render(s) {
    const e = this.canvas ||= new PushT({ wasm: PushT.bytes }); e.place(s); e.x.render();
    return new Uint8Array(e.x.memory.buffer, e.x.pixels(), 3 * SIDE * SIDE).slice();
  }
  look() { this.x.render(); return new Uint8Array(this.x.memory.buffer, this.x.pixels(), 3 * SIDE * SIDE).slice(); }
}
PushT.solver = { floor: .1, rank: 8, waypoints: 200, patience: 8, maxReplans: 30 };
PushT.frames = 600;

/* uint8 HWC -> the encoder's input: float CHW with ImageNet statistics. */
function normalise(rgb) {
  const n = SIDE * SIDE, x = new Float32Array(3 * n), mean = [.485, .456, .406], std = [.229, .224, .225];
  for (let c = 0; c < 3; c++) for (let i = 0; i < n; i++) x[c * n + i] = (rgb[3 * i + c] / 255 - mean[c]) / std[c];
  return x;
}
/* An environment by name; files(name) -> bytes of its data. */
async function open(name, files) {
  if (name === 'reacher') return new Reacher({ floor: await files('floor.u8') });
  if (name === 'pusht') { PushT.bytes = await files('pusht.wasm'); return new PushT({ wasm: PushT.bytes }); }
  return new TwoRoom();
}
root.LiveEnvs = { open, normalise, wrap, TwoRoom, Reacher, PushT };
};
