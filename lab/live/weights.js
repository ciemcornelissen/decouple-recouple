/* Shipped weights -> the float32 external data of the ONNX graphs, and thin wrappers around the sessions.
   Most matrices travel as int8 with one scale per channel, everything small as float16; both are expanded to float32
   here. */
(window.LiveParts ||= {}).weights = function (root) {
'use strict';
const D = 192, NU = 10;
const half = (() => {                                                      // float16 -> float32 table
  let t = null;
  return () => {
    if (t) return t; t = new Float32Array(65536);
    for (let i = 0; i < 65536; i++) {
      const s = i & 0x8000 ? -1 : 1, e = (i >> 10) & 31, m = i & 1023;
      t[i] = e === 0 ? s * m * 2 ** -24 : e === 31 ? (m ? NaN : s * Infinity) : s * (1 + m / 1024) * 2 ** (e - 15);
    }
    return t;
  };
})();
function dequantise(graph, files) {
  const out = new Float32Array(graph.bytes / 4);
  for (const t of graph.tensors) {
    const f = files[t.file], o = t.off / 4;
    if (t.kind === 'q8') {
      const q = new Int8Array(f.buffer, f.byteOffset + t.at, t.n), g = files[t.sfile], rows = t.shape[0], cols = t.n / rows;
      const s = new Float32Array(g.slice(t.sat, t.sat + 4 * (t.axis === 0 ? rows : t.shape[1])).buffer);
      if (t.axis === 0) for (let i = 0, k = 0; i < rows; i++) { const v = s[i]; for (let j = 0; j < cols; j++, k++) out[o + k] = q[k] * v; }
      else for (let i = 0, k = 0; i < rows; i++) for (let j = 0; j < cols; j++, k++) out[o + k] = q[k] * s[j];
    } else if (t.kind === 'f16') { const h = half(), q = new Uint16Array(f.slice(t.at, t.at + 2 * t.n).buffer); for (let i = 0; i < t.n; i++) out[o + i] = h[q[i]]; }
    else out.set(new Float32Array(f.slice(t.at, t.at + 4 * t.n).buffer), o);
  }
  return new Uint8Array(out.buffer);
}
/* encode(x) / step(z, a, B, h) / denoise(y, B, P, t, start, goal) on float32 arrays. */
function makeNets(ort, s, { width = 5, keep = 2 } = {}) {
  const T = (d, dims) => new ort.Tensor('float32', d, dims);
  const run = async (sess, feeds) => { const r = await sess.run(feeds), t = r[sess.outputNames[0]], d = t.data; for (const k in feeds) feeds[k].dispose?.(); return d; };
  return {
    encode: x => run(s.enc, { x: T(x, [1, 3, 224, 224]) }),
    step: (z, a, B, h) => run(s.step, { z: T(z, [B, h, D]), a: T(a, [B, h, NU]) }),
    /* latents -> the state they show, n x keep numbers, for drawing only (TwoRoom's network also returns three PCA values) */
    readout: async z => { const n = z.length / D, r = await run(s.probe, { z: T(z, [n, D]) }), o = new Float32Array(n * keep); for (let i = 0; i < n; i++) for (let j = 0; j < keep; j++) o[i * keep + j] = r[i * width + j]; return o; },
    denoise: (y, B, P, t, start, goal) => run(s.den, { y: T(y, [B, P, D]), t: T(Float32Array.of(t), [1]), start: T(Float32Array.from(start), [1, D]), goal: T(Float32Array.from(goal), [1, D]), frac: T(Float32Array.from({ length: P }, (_, i) => i / (P - 1)), [P]) }),
  };
}
/* The three networks on fixed inputs against stored outputs; returns the largest relative error. */
async function selfTest(nets, aux, encoderInput) {
  const sin = (n, k, a) => Float32Array.from({ length: n }, (_, i) => a * Math.sin(i * k)), t = aux.test;
  const rel = (a, b) => { let e = 0, n = 0; for (let i = 0; i < b.length; i++) { e += (a[i] - b[i]) ** 2; n += b[i] ** 2; } return a.length === b.length ? Math.sqrt(e / n) : Infinity; };
  const out = [];
  if (encoderInput) out.push(rel(await nets.encode(encoderInput), t.z));
  out.push(rel(await nets.step(sin(4 * 3 * D, .7391, 1), sin(4 * 3 * NU, .3713, 1), 4, 3), t.step));
  out.push(rel(await nets.denoise(sin(2 * 24 * D, .5717, 1.2), 2, 24, 30, t.start, t.goal), t.denoise));
  return out.map(e => Number.isFinite(e) ? e : Infinity);
}
root.LiveWeights = { dequantise, makeNets, selfTest };
};
