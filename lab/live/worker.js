/* The live controller: owns the networks, the environment and the control loop. engine.js starts it in a worker, or,
   where a page may not start workers, in the page itself. `self` is the scope it runs in, `port` how it talks. */
(window.LiveParts ||= {}).worker = function (self, port) {
'use strict';
const { Controller, D, T, decodeAux } = self.LiveController, { open, normalise, TwoRoom, Reacher, PushT } = self.LiveEnvs;
const KIND = { tworoom: TwoRoom, reacher: Reacher, pusht: PushT }, FPS = 20;
const emit = (type, data = {}, transfer = []) => port.postMessage({ type, data }, transfer);
const send = (type, data) => emit(type, data, [...new Set(Object.values(data).filter(ArrayBuffer.isView).map(v => v.buffer))]);
const channel = new MessageChannel(), queue = []; channel.port1.onmessage = () => queue.shift()();
const tick = () => new Promise(r => { queue.push(r); channel.port2.postMessage(0); });       // let messages in between runs
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ------------------------------------------------------------------------------------------------ loading
let aux, manifest, nets = null, defaults = null, kind = null, env = null;
const report = part => emit('progress', { stage: 'initialise', part });

/* packs: [{bytes, files}], see pack/index.js. Every entry is gzipped. */
function reader(packs) {
  const raw = async n => { const { bytes, files } = packs.find(p => p.files[n]), [at, size] = files[n]; return new Uint8Array(await new Response(new Blob([bytes.subarray(at, at + size)]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()); };
  return { raw, text: async n => new TextDecoder().decode(await raw(n)) };
}
async function openSessions(read) {
  const url = (s, type) => URL.createObjectURL(new Blob([s], { type })), sessions = {};
  const [wasm, mjs, js] = await Promise.all([read.raw('ort.wasm'), read.text('ort.mjs'), read.text('ort.js')]);
  await port.script(url(js, 'text/javascript'));                           // sets the global `ort`
  const ort = self.ort;
  // one thread: a page without COOP/COEP headers has no SharedArrayBuffer
  ort.env.wasm.numThreads = 1; ort.env.wasm.wasmPaths = { mjs: url(mjs, 'text/javascript') }; ort.env.wasm.wasmBinary = wasm.buffer; ort.env.logLevel = 'error';
  const weights = await Promise.all(manifest.files.map(f => read.raw(f.name)));
  for (const g of ['probe', 'enc', 'step', 'den']) {
    report({ probe: 'read-out', enc: 'encoder', step: 'world model', den: 'planner' }[g]); await tick();
    const G = manifest.graphs[g], graph = await read.raw(G.onnx);
    sessions[g] = await ort.InferenceSession.create(graph, { executionProviders: ['wasm'], graphOptimizationLevel: 'all', logSeverityLevel: 3, externalData: G.data ? [{ path: G.data, data: self.LiveWeights.dequantise(G, weights) }] : undefined });
    await tick();
  }
  nets = self.LiveWeights.makeNets(ort, sessions, aux.readout);
  report('self-test'); await tick();
  const err = await self.LiveWeights.selfTest(nets, aux, normalise(env.render(aux.test.view || aux.test.xy)));
  if (!err.every(e => e < 1e-2)) throw new Error('self-test mismatch: ' + err.map(e => e.toExponential(1)).join(', '));
  return err;
}

/* Planner settings that answer within a few seconds on this machine. */
async function chooseDefaults() {
  report('speed test'); await tick();
  const run = () => nets.denoise(new Float32Array(2 * 48 * D), 2, 48, 20, aux.test.start, aux.test.goal); await run(); const t = performance.now(); await run();
  const slow = performance.now() - t > 260;                                // ms per denoising step for two paths of 48 waypoints
  return { ...(slow ? { draws: 6, waypoints: 40, ddimSteps: 8 } : { draws: 8, waypoints: 48, ddimSteps: 10 }), iterations: 2, jacobian: 'forward', chunk: 2, floor: kind.solver.floor, rank: kind.solver.rank,
    ...(kind.solver.patience ? { patience: kind.solver.patience, maxReplans: kind.solver.maxReplans } : {}) };
}
async function load({ env: name, packs }) {
  const t0 = performance.now(), read = reader(packs); kind = KIND[name];
  report('unpacking'); [manifest, aux, env] = await Promise.all([read.text('weights.json').then(JSON.parse), read.text('aux.json').then(s => decodeAux(JSON.parse(s))), open(name, read.raw)]);
  const selfTest = await openSessions(read); defaults = await chooseDefaults();
  return { env: name, seconds: (performance.now() - t0) / 1e3, defaults: { ...defaults }, paper: { draws: 25, waypoints: kind.solver.waypoints, ddimSteps: 50, iterations: 3 }, selfTest };
}

// ------------------------------------------------------------------------------------------------ control loop
let ctl = null, run = 0, busy = null, pendingGoal = null, moved = false, frame = 0, limit = 0;
const alive = id => id === run, f32 = a => Float32Array.from(a);
const sendFrame = () => send('frame', { frame, view: f32(env.view()) });

async function makePlan(id, z, reason) {
  const t0 = performance.now(), { draws: K, waypoints: P } = ctl.opts, ok = () => alive(id) && !pendingGoal; moved = false;
  // every denoising step is shown as the current noised sample x_t, mapped to latents and read out by the probe
  const W = await ctl.sample(z, ctl.zGoal, async (step, steps, x) => { send('denoise', { step, steps, K, P, reason, paths: await nets.readout(x) }); await tick(); }, ok);
  if (!W) return false;
  if (reason !== 'start' && reason !== 'goal') ctl.replans++;
  const plan = ctl.setPaths(W), flat = new Float32Array(K * P * D); plan.W.forEach((w, k) => flat.set(w, k * P * D));
  send('plan', { frame, paths: await nets.readout(flat), K, P, k: plan.k, reason, ms: performance.now() - t0 });
  return true;
}
async function newGoal(goal) { env.setGoal(goal); ctl.reset(await nets.encode(normalise(env.render(env.goalView())))); limit = frame + kind.frames; }

async function loop(id) {
  let warm = null;
  for (;;) {
    await tick(); if (!alive(id)) return;
    if (pendingGoal) { const g = pendingGoal; pendingGoal = null; await newGoal(g); ctl.why = 'goal'; }
    const z = await nets.encode(normalise(env.look())); if (!alive(id)) return;
    if (env.done()) { send('done', { success: true, frames: frame }); return; }
    if (frame >= limit) { send('done', { success: false, frames: frame }); return; }
    const reason = ctl.replanReason(z);
    if (reason) {
      if (!await makePlan(id, z, reason)) { if (!alive(id)) return; continue; }
      if (moved) { ctl.plan = null; ctl.why = 'surprise'; ctl.zPred = null; continue; }       // displaced while planning: these paths start elsewhere
    }
    const o = await ctl.solve(z, warm), f = o.frontier; if (!alive(id)) return; warm = o.u.slice(10);
    const both = new Float32Array(2 * T * D); both.set(f.ref); both.set(await ctl.rollout(z, o.u), T * D); if (!alive(id)) return;
    const seen = await nets.readout(both), S = seen.length / (2 * T); if (!alive(id)) return;
    send('solve', { frame, k: o.k, switched: o.switched, best: f.best, tried: f.e.length, predErr: o.predErr, target: seen.slice((T - 1) * S, T * S), forecast: seen.slice(T * S), ms: o.ms.jacobian + o.ms.solve });
    for (const a of ctl.actions(o.u)) {                                     // execute the first action block: five physical frames
      const t = performance.now(); if (!alive(id)) return; if (pendingGoal) break;
      env.step(a); frame++; sendFrame();
      if (env.done()) { send('done', { success: true, frames: frame }); return; }
      await sleep(Math.max(0, 1000 / FPS - (performance.now() - t)));
    }
  }
}
/* Runs one loop at a time: a new one waits for the previous to notice that it is over. */
function launch(prepare) {
  const id = ++run, before = busy;
  busy = (async () => {
    await before; if (!alive(id)) return;
    try { await prepare(); if (alive(id)) await loop(id); }
    catch (e) { if (alive(id)) emit('error', { message: String(e?.message || e) }); }
    finally { if (alive(id)) busy = null; }
  })();
}
const commands = {
  start({ state, goal, seed = 0 }) {
    pendingGoal = null; moved = false;
    launch(async () => { env.start({ state, goal }); frame = 0; ctl = new Controller(nets, aux, { ...defaults, seed }); await newGoal(goal); sendFrame(); });
  },
  stop() { run++; pendingGoal = null; },
  push(p) { if (!ctl) return; env.push(p); moved = true; ctl.replans = Math.min(ctl.replans, ctl.opts.maxReplans - 2); limit = frame + kind.frames; sendFrame(); },
  setGoal(g) { if (!ctl) return; if (busy) pendingGoal = g; else launch(async () => { await newGoal(g); ctl.why = 'goal'; }); },
};
port.onmessage = async ({ data: { cmd, arg } }) => {
  if (cmd !== 'load') { commands[cmd]?.(arg); return; }
  try { emit('loaded', { result: await load(arg) }); } catch (e) { emit('loaded', { error: String(e?.message || e) }); }
};
};
