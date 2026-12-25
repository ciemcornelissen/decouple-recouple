/* window.LiveTracker: the paper's controller, live in this browser, on TwoRoom, PushT or Reacher.
   Everything arrives through script tags, so it also starts from a local file or inside a sandboxed frame. The work
   happens in a worker made from the sources below; a page that may not start workers runs it itself. */
(function () {
'use strict';
const here = new URL('.', document.currentScript.src).href;
const script = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = () => { s.remove(); ok(); }; s.onerror = () => { s.remove(); no(new Error('could not load ' + src.split('/').slice(-2).join('/'))); }; document.head.append(s); });
const fetchScript = src => script(src).catch(() => script(src));           // one retry
const bytesOf = Uint8Array.fromBase64 ? s => Uint8Array.fromBase64(s) : s => { const b = atob(s), o = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) o[i] = b.charCodeAt(i); return o; };

/* The pack of one environment, and from the first pack the chunks that hold the shared runtime. */
async function download(env, progress) {
  await Promise.all(['controller.js', 'envs.js', 'weights.js', 'worker.js', 'pack/index.js'].map(f => fetchScript(here + f)));
  const { chunk, packs } = window.LivePack, all = p => Array.from({ length: p.chunks }, (_, i) => i), size = (p, i) => Math.min(chunk, p.bytes - i * chunk), base = packs.tworoom;
  const runtime = all(base).filter(i => Object.entries(base.files).some(([n, [at, len]]) => n.startsWith('ort.') && at < (i + 1) * chunk && at + len > i * chunk));
  const want = env === 'tworoom' ? { tworoom: all(base) } : { tworoom: runtime, [env]: all(packs[env]) }, out = {}, jobs = []; let total = 0, done = 0;
  for (const [n, list] of Object.entries(want)) { out[n] = new Uint8Array(Math.min(packs[n].bytes, (list.at(-1) + 1) * chunk)); for (const i of list) { jobs.push(packs[n].dir + String(i).padStart(2, '0')); total += size(packs[n], i); } }
  window.LivePack.put = (i, s, n = 'tworoom') => { const b = bytesOf(s); out[n].set(b, i * chunk); done += b.length; progress(done, total); };
  const lane = async () => { while (jobs.length) await fetchScript(`${here}pack/${jobs.shift()}.js`); };
  await Promise.all([lane(), lane(), lane(), lane()]);
  return Object.keys(out).reverse().map(n => ({ bytes: out[n], files: packs[n].files }));                        // own files first
}
/* A worker, or an object that behaves like one. Resolves once the other side has answered. */
function inWorker() {
  const { controller, envs, weights, worker } = window.LiveParts;
  const boot = 'self.worker=true;self.script=async u=>importScripts(u);postMessage({type:"hello"});';
  const w = new Worker(URL.createObjectURL(new Blob([`(${controller})(self);(${envs})(self);(${weights})(self);(${worker})(self,self);${boot}`], { type: 'text/javascript' })));
  return new Promise((ok, no) => { w.onmessage = () => ok(w); w.onerror = e => { w.terminate(); no(new Error(e.message || 'no workers here')); }; setTimeout(() => no(new Error('the worker did not answer')), 8000); });
}
function inPage() {
  const scope = Object.create(window), far = { script, postMessage: data => setTimeout(() => near.onmessage({ data })) }, near = { postMessage: data => far.onmessage({ data }), terminate() {} };
  for (const p of ['controller', 'envs', 'weights']) window.LiveParts[p](scope); window.LiveParts.worker(scope, far); return near;
}
class LiveTracker {
  constructor() { this.handlers = {}; this.waiting = null; this.info = null; this.worker = null; }
  on(type, f) { (this.handlers[type] ||= new Set()).add(f); return () => this.off(type, f); }
  off(type, f) { this.handlers[type]?.delete(f); }
  emit(type, data) { this.handlers[type]?.forEach(f => f(data)); this.handlers['*']?.forEach(f => f(type, data)); }
  load(o = {}) { return this.waiting ||= this.open(o).catch(e => { this.waiting = null; this.dispose(); throw e; }); }
  async open({ env = 'tworoom', page = false }) {
    const packs = this.packs ||= await download(env, (loaded, total) => this.emit('progress', { stage: 'download', loaded, total }));
    this.worker = page ? inPage() : await inWorker().catch(e => { console.warn(e); return inPage(); });
    return new Promise((resolve, reject) => {
      this.worker.onerror = e => { const err = new Error(e.message || 'the controller stopped'); this.info ? this.emit('error', { message: err.message }) : reject(err); };
      this.worker.onmessage = ({ data: { type, data } }) => {
        if (type !== 'loaded') return this.emit(type, data);
        if (data.error) return reject(new Error(data.error));
        this.info = data.result; this.packs = null; resolve(this.info);
      };
      this.worker.postMessage({ cmd: 'load', arg: { env, packs } });
    });
  }
  command(cmd, arg) { if (!this.info) throw new Error('LiveTracker: await load() first'); this.worker.postMessage({ cmd, arg }); return this; }
  start(o) { return this.command('start', o); }
  stop() { return this.command('stop'); }
  push(d) { return this.command('push', d); }
  setGoal(g) { return this.command('setGoal', g); }
  dispose() { this.worker?.terminate(); this.worker = null; this.info = null; this.waiting = null; }
}
window.LiveTracker = LiveTracker;
})();
