/* Controller of "Decouple to Plan, Recouple to Control", in plain JavaScript.
   No DOM and no onnxruntime in here: the three networks are passed in as async functions, so the file also runs in
   Node for the parity tests. A port of the frozen Python solver (dqmpc: eval/swm_solver.py, control/*, common/paths.py)
   with the diagonal precision (TwoRoom, Reacher) and the diagonal plus low-rank one (PushT).

   Shapes: D = 192 latent size, P waypoints, K draws, T = 5 window steps (tau), NU = 10 packed action (5 frames x 2),
   N = T * NU = 50 action coordinates of a window. Matrices are flat, row-major Float64Arrays. */
(window.LiveParts ||= {}).controller = function (root) {
'use strict';
const D = 192, T = 5, NU = 10, N = T * NU, EPS = 1e-6;
const now = () => performance.now(), clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// ------------------------------------------------------------------------------------------------ random numbers
class Rng {
  constructor(seed) { this.s = (seed >>> 0) || 1; this.spare = null; }
  uniform() {                                                              // mulberry32
    let t = this.s = (this.s + 0x6D2B79F5) >>> 0;
    t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  normal() {                                                               // Box-Muller
    if (this.spare !== null) { const v = this.spare; this.spare = null; return v; }
    const r = Math.sqrt(-2 * Math.log(1 - this.uniform())), a = 2 * Math.PI * this.uniform();
    this.spare = r * Math.sin(a); return r * Math.cos(a);
  }
}

// ------------------------------------------------------------------------------------------------ linear algebra
/* Symmetric eigendecomposition (Householder tridiagonalisation + implicit QL; EISPACK tred2/tql2).
   V (n x n) enters as the matrix and leaves with the eigenvectors in its columns. Returns ascending eigenvalues. */
function eigh(V, n) {
  const d = new Float64Array(n), e = new Float64Array(n);
  for (let j = 0; j < n; j++) d[j] = V[(n - 1) * n + j];
  for (let i = n - 1; i > 0; i--) {
    let scale = 0, h = 0;
    for (let k = 0; k < i; k++) scale += Math.abs(d[k]);
    if (scale === 0) {
      e[i] = d[i - 1];
      for (let j = 0; j < i; j++) { d[j] = V[(i - 1) * n + j]; V[i * n + j] = 0; V[j * n + i] = 0; }
    } else {
      for (let k = 0; k < i; k++) { d[k] /= scale; h += d[k] * d[k]; }
      let f = d[i - 1], g = Math.sqrt(h); if (f > 0) g = -g;
      e[i] = scale * g; h -= f * g; d[i - 1] = f - g;
      for (let j = 0; j < i; j++) e[j] = 0;
      for (let j = 0; j < i; j++) {
        f = d[j]; V[j * n + i] = f; g = e[j] + V[j * n + j] * f;
        for (let k = j + 1; k <= i - 1; k++) { const v = V[k * n + j]; g += v * d[k]; e[k] += v * f; }
        e[j] = g;
      }
      f = 0;
      for (let j = 0; j < i; j++) { e[j] /= h; f += e[j] * d[j]; }
      const hh = f / (h + h);
      for (let j = 0; j < i; j++) e[j] -= hh * d[j];
      for (let j = 0; j < i; j++) {
        f = d[j]; g = e[j];
        for (let k = j; k <= i - 1; k++) V[k * n + j] -= f * e[k] + g * d[k];
        d[j] = V[(i - 1) * n + j]; V[i * n + j] = 0;
      }
    }
    d[i] = h;
  }
  for (let i = 0; i < n - 1; i++) {
    V[(n - 1) * n + i] = V[i * n + i]; V[i * n + i] = 1;
    const h = d[i + 1];
    if (h !== 0) {
      for (let k = 0; k <= i; k++) d[k] = V[k * n + i + 1] / h;
      for (let j = 0; j <= i; j++) {
        let g = 0;
        for (let k = 0; k <= i; k++) g += V[k * n + i + 1] * V[k * n + j];
        for (let k = 0; k <= i; k++) V[k * n + j] -= g * d[k];
      }
    }
    for (let k = 0; k <= i; k++) V[k * n + i + 1] = 0;
  }
  for (let j = 0; j < n; j++) { d[j] = V[(n - 1) * n + j]; V[(n - 1) * n + j] = 0; }
  V[n * n - 1] = 1; e[0] = 0;
  // QL on the tridiagonal matrix; the rotations are applied to a row-wise copy of the vectors (contiguous memory)
  const R = new Float64Array(n * n);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) R[j * n + i] = V[i * n + j];
  for (let i = 1; i < n; i++) e[i - 1] = e[i];
  e[n - 1] = 0;
  let f = 0, tst1 = 0;
  for (let l = 0; l < n; l++) {
    tst1 = Math.max(tst1, Math.abs(d[l]) + Math.abs(e[l]));
    let m = l; while (m < n - 1 && Math.abs(e[m]) > 2.220446049250313e-16 * tst1) m++;
    if (m > l) {
      let iter = 0;
      do {
        let g = d[l], p = (d[l + 1] - g) / (2 * e[l]), r = Math.hypot(p, 1); if (p < 0) r = -r;
        d[l] = e[l] / (p + r); d[l + 1] = e[l] * (p + r);
        const dl1 = d[l + 1]; let h = g - d[l];
        for (let i = l + 2; i < n; i++) d[i] -= h;
        f += h; p = d[m];
        let c = 1, c2 = 1, c3 = 1, s = 0, s2 = 0; const el1 = e[l + 1];
        for (let i = m - 1; i >= l; i--) {
          c3 = c2; c2 = c; s2 = s;
          g = c * e[i]; h = c * p; r = Math.hypot(p, e[i]);
          e[i + 1] = s * r; s = e[i] / r; c = p / r; p = c * d[i] - s * g; d[i + 1] = h + s * (c * g + s * d[i]);
          const a = i * n, b = a + n;
          for (let k = 0; k < n; k++) { const y = R[b + k], x = R[a + k]; R[b + k] = s * x + c * y; R[a + k] = c * x - s * y; }
        }
        p = -s * s2 * c3 * el1 * e[l] / dl1; e[l] = s * p; d[l] = c * p;
      } while (Math.abs(e[l]) > 2.220446049250313e-16 * tst1 && ++iter < 60);
    }
    d[l] += f; e[l] = 0;
  }
  const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => d[a] - d[b]), w = new Float64Array(n);
  order.forEach((o, i) => { w[i] = d[o]; for (let k = 0; k < n; k++) V[k * n + i] = R[o * n + k]; });
  return w;
}

/* The tracking cost of a window: H = M' Q M, c = M' Q r and r' Q r for M (T D x N), with Q = diag(q) - C'C per step
   (C: T blocks of m rows x D, or null). Action block j only moves predictions after it, so row block t of M (paper: the
   block-triangular M of eq. ltv) has only (t + 1) NU non-zero columns. */
function normalEquations(M, q, r, C = null, m = 0) {
  const H = new Float64Array(N * N), c = new Float64Array(N); let rQr = 0;
  for (let t = 0; t < T; t++) {
    const w = (t + 1) * NU;
    for (let i = t * D; i < (t + 1) * D; i++) {
      const o = i * N, qi = q[i], qr = qi * r[i]; rQr += qr * r[i];
      for (let a = 0; a < w; a++) {
        const v = M[o + a], qm = qi * v, h = a * N; c[a] += qr * v;
        for (let b = a; b < w; b++) H[h + b] += qm * M[o + b];
      }
    }
    if (C) for (let g = 0; g < m; g++) {
      const row = new Float64Array(w), at = (t * m + g) * D; let v = 0;
      for (let j = 0; j < D; j++) { const cj = C[at + j]; if (cj === 0) continue; const o = (t * D + j) * N; v += cj * r[t * D + j]; for (let a = 0; a < w; a++) row[a] += cj * M[o + a]; }
      rQr -= v * v;
      for (let a = 0; a < w; a++) { const x = row[a], h = a * N; c[a] -= x * v; for (let b = a; b < w; b++) H[h + b] -= x * row[b]; }
    }
  }
  for (let a = 0; a < N; a++) for (let b = 0; b < a; b++) H[a * N + b] = H[b * N + a];
  return { H, c, rQr };
}

/* Trust region (paper app. solver): min z'Hz + 2c'z, |z| <= beta, so z = -(H + ell)^-1 c with ell = 0 when the free step
   fits the budget and otherwise the root of |z| = beta (Newton on 1/|z|, one Cholesky factorisation per step).
   e: residual the budget leaves; eFree: residual no action removes (paper eq. residuals). x = -z. */
const FAC = new Float64Array(N * N);
function factor(H, ell, tiny) {
  for (let i = 0; i < N; i++) for (let j = 0; j <= i; j++) {
    let s = H[i * N + j]; const a = i * N, b = j * N; for (let k = 0; k < j; k++) s -= FAC[a + k] * FAC[b + k];
    if (i === j) { s += ell; FAC[a + i] = s > tiny ? Math.sqrt(s) : 1e100; } else FAC[a + j] = s / FAC[b + j];
  }
}
function trustRegion({ H, c, rQr }, beta) {
  let top = 1e-12, ell = 0, e = 0, eFree = 0; for (let i = 0; i < N; i++) top = Math.max(top, H[i * N + i]);
  const tiny = 1e-13 * top, x = new Float64Array(N);
  for (let it = 0; it < 40; it++) {
    factor(H, ell, tiny); let xx = 0, ww = 0, cx = 0;
    for (let i = 0; i < N; i++) { let s = c[i]; for (let k = 0; k < i; k++) s -= FAC[i * N + k] * x[k]; x[i] = s / FAC[i * N + i]; }
    for (let i = N - 1; i >= 0; i--) { let s = x[i]; for (let k = i + 1; k < N; k++) s -= FAC[k * N + i] * x[k]; x[i] = s / FAC[i * N + i]; }
    for (let i = 0; i < N; i++) { xx += x[i] * x[i]; cx += c[i] * x[i]; }
    e = rQr - cx - ell * xx; if (it === 0) eFree = rQr - cx;
    const n = Math.sqrt(xx); if (n <= beta * (1 + 1e-9)) break;
    const w = new Float64Array(N); for (let i = 0; i < N; i++) { let s = x[i]; for (let k = 0; k < i; k++) s -= FAC[i * N + k] * w[k]; w[i] = s / FAC[i * N + i]; ww += w[i] * w[i]; }
    ell += xx / ww * (n - beta) / beta;
  }
  return { x, ell, e: Math.max(e, 0), eFree: Math.max(eFree, 0) };
}

// ------------------------------------------------------------------------------------------------ polylines (common/paths.py)
function arclength(path, P) {
  const a = new Float64Array(P);
  for (let i = 1; i < P; i++) { let s = 0; for (let j = 0, o = i * D; j < D; j++) { const v = path[o + j] - path[o - D + j]; s += v * v; } a[i] = a[i - 1] + Math.sqrt(s); }
  return a;
}
function interp1(a, s) { const n = a.length; s = Math.min(Math.max(s, 0), n - 1); const lo = Math.min(Math.floor(s), n - 2), f = s - lo; return a[lo] * (1 - f) + a[lo + 1] * f; }
function interpRow(path, P, dim, s, out, at) {
  s = Math.min(Math.max(s, 0), P - 1); const lo = Math.min(Math.floor(s), P - 2), f = s - lo, o = lo * dim;
  for (let j = 0; j < dim; j++) out[at + j] = path[o + j] * (1 - f) + path[o + dim + j] * f;
}
function indexAt(arc, target, eps = EPS) {                                  // inverse of arclength (torch.searchsorted, left)
  const n = arc.length; target = Math.min(Math.max(target, 0), arc[n - 1]);
  let lo = 0, hi = n; while (lo < hi) { const m = (lo + hi) >> 1; if (arc[m] < target) lo = m + 1; else hi = m; }
  const i = Math.min(Math.max(lo, 1), n - 1);
  return i - 1 + (target - arc[i - 1]) / Math.max(arc[i] - arc[i - 1], eps);
}
/* Fractional index of the closest point of the path to x (at offset o), searched on indices [lo, hi]. */
function project(path, P, x, o, lo, hi) {
  let best = Infinity, bi = 0, bt = 0, any = false;
  for (let i = 0; i < P - 1; i++) any = any || !(i + 1 <= lo || i >= hi);
  for (let i = 0; i < P - 1; i++) {
    if (any && (i + 1 <= lo || i >= hi)) continue;
    const a = i * D; let xv = 0, vv = 0;
    for (let j = 0; j < D; j++) { const v = path[a + D + j] - path[a + j]; xv += (x[o + j] - path[a + j]) * v; vv += v * v; }
    const t = Math.min(Math.max(xv / Math.max(vv, EPS), 0), 1); let d2 = 0;
    for (let j = 0; j < D; j++) { const p = path[a + j], v = x[o + j] - (p + t * (path[a + D + j] - p)); d2 += v * v; }
    if (d2 < best) { best = d2; bi = i; bt = t; }
  }
  return Math.max(Math.min(bi + bt, hi), lo);
}

// ------------------------------------------------------------------------------------------------ plan set (plan_set.py)
/* Paths are aligned to their medoid by a monotone projection in the top-8 principal subspace of all draws; then
   V_k = max(mean over the other draws of the squared difference to draw k, floor) per waypoint and coordinate
   (paper eq. precision: Q = diag(V)^-1). rank > 0 adds the directions in which the draws vary together, see spread().
   W: K Float64Arrays (P x D). */
function buildPlanSet(W, P, floor, rank = 0) {
  const K = W.length, R = 8, mean = new Float64Array(D), C = new Float64Array(D * D), x = new Float64Array(D);
  for (const w of W) for (let i = 0; i < P; i++) for (let j = 0; j < D; j++) mean[j] += w[i * D + j] / (K * P);
  for (const w of W) for (let i = 0; i < P; i++) {
    for (let j = 0; j < D; j++) x[j] = w[i * D + j] - mean[j];
    for (let a = 0; a < D; a++) { const v = x[a], o = a * D; for (let b = a; b < D; b++) C[o + b] += v * x[b]; }
  }
  for (let a = 0; a < D; a++) for (let b = 0; b < a; b++) C[a * D + b] = C[b * D + a];
  eigh(C, D);
  const low = W.map(w => {
    const y = new Float64Array(P * R);
    for (let i = 0; i < P; i++) for (let r = 0; r < R; r++) { let s = 0; for (let j = 0; j < D; j++) s += (w[i * D + j] - mean[j]) * C[j * D + D - 1 - r]; y[i * R + r] = s; }
    return y;
  });
  let k = 0, best = Infinity;
  for (let a = 0; a < K; a++) {
    let sum = 0; for (let b = 0; b < K; b++) { let s = 0; for (let i = 0; i < P * R; i++) { const v = low[a][i] - low[b][i]; s += v * v; } sum += Math.sqrt(s); }
    if (sum < best - 1e-12) { best = sum; k = a; }
  }
  // medoid resampled at equal arclength = the reference every draw is projected on
  const arc = new Float64Array(P), ref = new Float64Array(P * R), m = low[k];
  for (let i = 1; i < P; i++) { let s = 0; for (let r = 0; r < R; r++) { const v = m[i * R + r] - m[(i - 1) * R + r]; s += v * v; } arc[i] = arc[i - 1] + Math.sqrt(s); }
  for (let i = 0; i < P; i++) interpRow(m, P, R, indexAt(arc, i / (P - 1) * arc[P - 1]), ref, i * R);
  const window = .25 * P;
  const A = W.map((w, d) => {
    const th = new Float64Array(P); let cur = 0;
    for (let j = 0; j < P; j++) {
      const lo = Math.floor(cur); let bd = Infinity, bi = 0, bt = 0;
      for (let i = lo; i < P - 1 && i <= lo + window; i++) {
        let xv = 0, vv = 0; for (let r = 0; r < R; r++) { const v = ref[(i + 1) * R + r] - ref[i * R + r]; xv += (low[d][j * R + r] - ref[i * R + r]) * v; vv += v * v; }
        const t = Math.min(Math.max(xv / Math.max(vv, 1e-12), 0), 1); let d2 = 0;
        for (let r = 0; r < R; r++) { const p = ref[i * R + r], v = low[d][j * R + r] - p - t * (ref[(i + 1) * R + r] - p); d2 += v * v; }
        if (d2 < bd) { bd = d2; bi = i; bt = t; }
      }
      cur = Math.max(cur, bi + bt); th[j] = cur + 1e-4 * j;
    }
    const base = th[0], rel = th.map(v => v - base), out = new Float64Array(P * D);
    for (let i = 0; i < P; i++) {
      const tgt = Math.min(Math.max(i, th[0]), th[P - 1]);
      interpRow(w, P, D, i === 0 ? 0 : i === P - 1 ? P - 1 : indexAt(rel, tgt - base, 1e-12), out, i * D);
    }
    return out;
  });
  const V = variance(A, P, floor);
  return { K, P, W: A, V, ...spread(A, P, floor, Math.min(rank, K - 1)), arc: A.map(w => arclength(w, P)), s: new Float64Array(K), k };
}
/* Per draw, waypoint and coordinate: the mean squared difference to the other draws, at least floor. */
function variance(A, P, floor) {
  const K = A.length, n = P * D, s1 = new Float64Array(n), s2 = new Float64Array(n);
  for (const w of A) for (let i = 0; i < n; i++) { s1[i] += w[i]; s2[i] += w[i] * w[i]; }
  return A.map(w => { const v = new Float64Array(n); for (let i = 0; i < n; i++) v[i] = K < 2 ? floor : Math.max((s2[i] - 2 * w[i] * s1[i] + K * w[i] * w[i]) / (K - 1), floor); return v; });
}
/* Low-rank covariance (precision.py, 'spectral'): Sigma = diag(Vd) + G G' per draw and waypoint, G = the top r principal
   directions of the differences to the other draws, Vd = the variance they leave, at least floor. Each direction is
   shortened by what diag(Vd) already puts along it, so that the floor never adds variance there. */
function spread(A, P, floor, r) {
  const K = A.length, n = K - 1; if (r < 1) return { r: 0 };
  const G = [], Vd = [], X = new Float64Array(n * D);
  for (let k = 0; k < K; k++) {
    const g = new Float64Array(P * r * D), v = new Float64Array(P * D);
    for (let p = 0; p < P; p++) {
      const o = p * D; let row = 0;
      for (let b = 0; b < K; b++) if (b !== k) { for (let j = 0; j < D; j++) { const d = A[b][o + j] - A[k][o + j]; X[row * D + j] = d; v[o + j] += d * d / n; } row++; }
      const S = new Float64Array(n * n); for (let a = 0; a < n; a++) for (let b = a; b < n; b++) { let s = 0; for (let j = 0; j < D; j++) s += X[a * D + j] * X[b * D + j]; S[a * n + b] = S[b * n + a] = s / n; }
      eigh(S, n);
      for (let i = 0; i < r; i++) for (let a = 0, at = (p * r + i) * D; a < n; a++) { const w = S[a * n + n - 1 - i] / Math.sqrt(n); for (let j = 0; j < D; j++) g[at + j] += w * X[a * D + j]; }
      for (let i = 0; i < r; i++) for (let j = 0, at = (p * r + i) * D; j < D; j++) v[o + j] -= g[at + j] * g[at + j];
      for (let j = 0; j < D; j++) v[o + j] = Math.max(v[o + j], floor);
      for (let i = 0; i < r; i++) {
        const at = (p * r + i) * D; let l = 0, u = 0; for (let j = 0; j < D; j++) { const q = g[at + j] * g[at + j]; l += q; u += q * v[o + j]; }
        const f = l > 1e-12 ? Math.sqrt(Math.max(l - u / l, 0) / l) : 0; for (let j = 0; j < D; j++) g[at + j] *= f;
      }
    }
    G.push(g); Vd.push(v);
  }
  return { r, G, Vd };
}
/* Q of draw k at the fractional waypoints `grid`: q (T D) and, with a low-rank part, C (T x 2r x D) by the Woodbury
   identity: Sigma^-1 = diag(q) - C'C. Between waypoints the covariance is interpolated linearly. */
function precision(plan, k, grid) {
  const { P, r } = plan, q = new Float64Array(T * D); grid.forEach((s, t) => interpRow(r ? plan.Vd[k] : plan.V[k], P, D, s, q, t * D));
  for (let i = 0; i < T * D; i++) q[i] = 1 / q[i];
  if (!r) return { q, C: null, m: 0 };
  const m = 2 * r, C = new Float64Array(T * m * D), g = new Float64Array(m * D), L = new Float64Array(m * m), G = plan.G[k];
  for (let t = 0; t < T; t++) {
    const s = clamp(grid[t], 0, P - 1), lo = Math.min(Math.floor(s), P - 2), a = Math.sqrt(1 - (s - lo)), b = Math.sqrt(s - lo), at = t * m * D, qt = t * D;
    for (let i = 0; i < r; i++) for (let j = 0; j < D; j++) { g[i * D + j] = a * G[(lo * r + i) * D + j]; g[(r + i) * D + j] = b * G[((lo + 1) * r + i) * D + j]; }
    for (let i = 0; i < m * D; i++) C[at + i] = g[i] * q[qt + i % D];
    for (let i = 0; i < m; i++) for (let j = 0; j <= i; j++) {
      let v = i === j ? 1 : 0; for (let d = 0; d < D; d++) v += g[i * D + d] * C[at + j * D + d];
      L[i * m + j] = v;                                                    // I + G' diag(q) G, before C is overwritten
    }
    for (let i = 0; i < m; i++) for (let j = 0; j <= i; j++) { let v = L[i * m + j]; for (let c = 0; c < j; c++) v -= L[i * m + c] * L[j * m + c]; L[i * m + j] = i === j ? Math.sqrt(v) : v / L[j * m + j]; }
    for (let i = 0; i < m; i++) { for (let j = 0; j < i; j++) { const v = L[i * m + j]; for (let d = 0; d < D; d++) C[at + i * D + d] -= v * C[at + j * D + d]; } const v = 1 / L[i * m + i]; for (let d = 0; d < D; d++) C[at + i * D + d] *= v; }
  }
  return { q, C, m };
}

// ------------------------------------------------------------------------------------------------ frontier and selection
/* chi^2 quantile at p = 0.99 with k degrees of freedom (Wilson-Hilferty), k = rank of M. */
const chi2 = k => k * Math.pow(1 - 2 / (9 * k) + 2.3263 * Math.sqrt(2 / (9 * k)), 3);
const TOL = chi2(N), TOL_C = 2.3263478740408408 * 2 * Math.sqrt(T * D - N);

/* Coast point (closest path point to the predicted window end) and rho = beta |M_T' tangent|, how far along the path
   the budget moves the window end; both as arclength. */
function reachAlong(path, arc, P, xbar, M, s, beta) {
  const coast = project(path, P, xbar, (T - 1) * D, s, P - 1), tan = new Float64Array(D), row = new Float64Array(2 * D);
  const unit = (i, at) => {
    const a = Math.max(i - 1, 0) * D, b = Math.min(i + 1, P - 1) * D; let n = 0;
    for (let j = 0; j < D; j++) { const v = path[b + j] - path[a + j]; row[at + j] = v; n += v * v; }
    n = Math.max(Math.sqrt(n), EPS); for (let j = 0; j < D; j++) row[at + j] /= n;
  };
  const lo = Math.min(Math.floor(coast), P - 2), f = coast - lo; unit(lo, 0); unit(lo + 1, D);
  let n = 0; for (let j = 0; j < D; j++) { tan[j] = row[j] * (1 - f) + row[D + j] * f; n += tan[j] * tan[j]; }
  n = Math.max(Math.sqrt(n), EPS);
  let g2 = 0;
  for (let a = 0; a < N; a++) { let g = 0; for (let j = 0; j < D; j++) g += M[((T - 1) * D + j) * N + a] * tan[j]; g2 += g * g; }
  return { aS: interp1(arc, s), aCoast: interp1(arc, coast), rho: beta * Math.sqrt(g2) / n };
}
/* T anchors at equal arclength on [aS, aEnd], as fractional path indices (past the goal: the goal). */
const anchors = (arc, aS, aEnd) => Array.from({ length: T }, (_, j) => indexAt(arc, aS + (j + 1) / T * (aEnd - aS)));
function furthestAccepted(crit, tol, fallback) {
  const lim = Math.min(...crit) + tol; let b = -1; crit.forEach((c, i) => { if (c <= lim) b = i; }); return b < 0 ? fallback : b;
}
const argmin = a => a.reduce((b, v, i) => v < a[b] ? i : b, 0);

/* The quadratic cost of steering the predicted window xbar onto the anchors `grid` of draw k. */
function windowCost(plan, k, grid, xbar, M, Q = precision(plan, k, grid)) {
  const ref = new Float64Array(T * D), r = new Float64Array(T * D); grid.forEach((s, t) => interpRow(plan.W[k], plan.P, D, s, ref, t * D));
  for (let i = 0; i < T * D; i++) r[i] = xbar[i] - ref[i];
  return { ref, ...normalEquations(M, Q.q, r, Q.C, Q.m) };
}

/* Paper eq. frontier: the furthest candidate stretch whose reducible residual e - eFree is within the chi^2 tolerance
   of the smallest one. Candidate 0 is "hold". */
function reachFrontier(plan, k, xbar, M, beta, tolScale) {
  const { P } = plan, path = plan.W[k], arc = plan.arc[k], n = 48;
  const { aS, aCoast, rho } = reachAlong(path, arc, P, xbar, M, plan.s[k], beta), aHi = Math.max(arc[P - 1], aCoast + rho);
  const aC = new Float64Array(n + 1), e = new Float64Array(n + 1), eFree = new Float64Array(n + 1), cand = [];
  for (let c = 0; c <= n; c++) {
    aC[c] = aS + c / n * (aHi - aS);
    const grid = anchors(arc, aS, aC[c]), w = windowCost(plan, k, grid, xbar, M), tr = trustRegion(w, beta);
    e[c] = tr.e; eFree[c] = tr.eFree; cand.push({ grid, ref: w.ref, cost: w, ell: tr.ell });
  }
  const tol = TOL * tolScale, best = furthestAccepted(Array.from(e, (v, i) => v - eFree[i]), tol, argmin(Array.from(e)));
  return { ...cand[best], sStar: cand[best].grid[T - 1], aC, aS, aCoast, rho, e, eFree, tol, best };
}

/* Which draw to follow (paper eq. select, in its "envelope" implementation): on one shared grid of window ends, the
   draw with the smallest budgeted residual, under an isotropic precision 1/floor or the draw's own low-rank one; the
   current draw is kept unless the new one is better by 2 tol_c. */
function selectDraw(plan, xbar, M, beta, floor, tolScale) {
  const { K, P } = plan, n = 16, sE = plan.s[plan.k]; let top = -Infinity;
  const reach = plan.W.map((w, k) => { const r = reachAlong(w, plan.arc[k], P, xbar, M, sE, beta); top = Math.max(top, indexAt(plan.arc[k], Math.min(r.aCoast + r.rho, plan.arc[k][P - 1]))); return r; });
  top = Math.max(Math.min(top, P - 1), sE + 1e-3);
  const q = new Float64Array(T * D).fill(1 / floor), z = new Float64Array(T * D), { H } = plan.r ? {} : normalEquations(M, q, z), E = [], Ef = [];
  for (let k = 0; k < K; k++) {
    const e = new Float64Array(n), f = new Float64Array(n);
    for (let c = 0; c < n; c++) {
      const s = sE + (c + 1) / n * (top - sE);
      if (!(s > sE + EPS)) { e[c] = f[c] = Infinity; continue; }
      const grid = anchors(plan.arc[k], reach[k].aS, interp1(plan.arc[k], s)); let w;
      if (plan.r) w = windowCost(plan, k, grid, xbar, M);
      else {                                                               // one H for all windows, only c differs
        grid.forEach((g, t) => interpRow(plan.W[k], P, D, g, z, t * D)); w = { H, c: new Float64Array(N), rQr: 0 };
        for (let t = 0; t < T; t++) for (let i = t * D, l = (t + 1) * NU; i < (t + 1) * D; i++) {
          const v = xbar[i] - z[i], qv = v / floor, o = i * N; w.rQr += v * qv; for (let a = 0; a < l; a++) w.c[a] += qv * M[o + a];
        }
      }
      ({ e: e[c], eFree: f[c] } = trustRegion(w, beta));
    }
    E.push(e); Ef.push(f);
  }
  const b = [], env = [], red = [];
  for (let c = 0; c < n; c++) { const j = argmin(E.map(e => e[c])); b.push(j); env.push(E[j][c]); red.push(isFinite(E[j][c]) ? E[j][c] - Ef[j][c] : Infinity); }
  const c = furthestAccepted(red, TOL * tolScale, argmin(env)), j = b[c];
  return E[plan.k][c] <= E[j][c] + 2 * TOL_C ? plan.k : j;
}

// ------------------------------------------------------------------------------------------------ the control loop
/* opts: draws, waypoints, ddimSteps, iterations, jacobian 'central' | 'forward', floor, chunk (draws per denoiser call).
   nets: encode(x) -> z;  step(z, a, B, h) -> next z (B x D) from h <= 3 frames;  denoise(y, B, P, t, z0, zg) -> y0. */
class Controller {
  constructor(nets, aux, opts) {
    this.nets = nets; this.aux = aux;
    this.opts = { draws: 25, waypoints: 100, ddimSteps: 50, iterations: 3, jacobian: 'central', eps: .01, floor: .05, rank: 0, surprise: 6.5, maxReplans: 10, patience: 0, chunk: 25, uInitStd: 1e-3, ...opts };
    this.budgetScale = 1; this.tolScale = 1; this.rng = new Rng(this.opts.seed ?? 0); this.plan = null; this.u = null;
  }
  get beta() { return .5 * Math.sqrt(N) * this.budgetScale; }               // b = 0.5 sqrt(tau m)

  /* DDIM (eta = 0) on the deviation y from the straight latent line; y is zero at both ends (paper eq. bridge). */
  async sample(z0, zg, onStep, alive) {
    const { draws: K, waypoints: P, ddimSteps: S, chunk } = this.opts, { alphaBar, zMean, zStd, residualStd } = this.aux.bridge;
    const n = P * D, y = new Float32Array(K * n), last = alphaBar.length - 1, line = new Float32Array(n);
    for (let i = 0; i < P; i++) for (let j = 0; j < D; j++) line[i * D + j] = z0[j] + i / (P - 1) * (zg[j] - z0[j]);
    for (let k = 0; k < K; k++) for (let i = D; i < n - D; i++) y[k * n + i] = this.rng.normal();
    const latents = () => { const x = new Float32Array(K * n); for (let k = 0, o = 0; k < K; k++) for (let i = 0; i < n; i++, o++) x[o] = line[i] + residualStd * zStd[i % D] * y[o]; return x; };
    if (onStep) await onStep(0, S, latents());
    const at = i => Math.round(S > 1 ? last * (1 - i / (S - 1)) : last);
    for (let i = 0; i < S; i++) {
      const ab = alphaBar[at(i)], nx = i + 1 < S ? alphaBar[at(i + 1)] : 1, sa = Math.sqrt(ab), sb = Math.max(Math.sqrt(1 - ab), 1e-8), ca = Math.sqrt(nx), cb = Math.sqrt(Math.max(1 - nx, 0));
      for (let lo = 0; lo < K; lo += chunk) {
        const B = Math.min(chunk, K - lo), y0 = await this.nets.denoise(y.slice(lo * n, (lo + B) * n), B, P, at(i), z0, zg);
        if (!alive()) return null;
        for (let k = 0; k < B; k++) for (let j = D; j < n - D; j++) { const o = (lo + k) * n + j, c = y0[k * n + j]; y[o] = ca * c + cb * (y[o] - sa * c) / sb; }
      }
      if (onStep) await onStep(i + 1, S, latents());
      if (!alive()) return null;
    }
    const x = latents(), W = [];
    for (let k = 0; k < K; k++) { const w = Float64Array.from(x.subarray(k * n, (k + 1) * n)); for (let j = 0; j < D; j++) { w[j] = z0[j]; w[n - D + j] = zg[j]; } W.push(w); }
    return W;
  }

  /* Prediction zbar (T x D) of the actions u and M = d zbar / d u by finite differences of the frozen world model.
     Perturbing action block j leaves everything up to step j unchanged, so step t only runs blocks 0..t. */
  async linearise(z0, u) {
    const { eps, jacobian } = this.opts, signs = jacobian === 'central' ? [1, -1] : [1], base = [Float32Array.from(z0)], pert = [null];
    const M = new Float64Array(T * D * N), xbar = new Float64Array(T * D);
    for (let t = 0; t < T; t++) {
      const n = (t + 1) * NU, B = 1 + n * signs.length, lo = Math.max(0, t - 2), h = t - lo + 1, z = new Float32Array(B * h * D), a = new Float32Array(B * h * NU);
      for (let b = 0; b < B; b++) {
        const j = (b - 1) % n, sign = signs[Math.floor((b - 1) / n)], block = b ? Math.floor(j / NU) : T;
        for (let f = lo; f <= t; f++) {
          const o = (b * h + f - lo);
          if (block >= f) z.set(base[f], o * D);
          else { const m = f * NU, r = (b - 1 >= n ? m : 0) + j; z.set(pert[f].subarray(r * D, (r + 1) * D), o * D); }
          for (let i = 0; i < NU; i++) a[o * NU + i] = u[f * NU + i] + (block === f && j % NU === i ? sign * eps : 0);
        }
      }
      const out = await this.nets.step(z, a, B, h);
      base.push(out.slice(0, D)); pert.push(out.slice(D));
      for (let i = 0; i < D; i++) xbar[t * D + i] = out[i];
      for (let j = 0; j < n; j++) for (let i = 0; i < D; i++) {
        const p = out[(1 + j) * D + i];
        M[(t * D + i) * N + j] = signs.length === 2 ? (p - out[(1 + n + j) * D + i]) / (2 * eps) : (p - out[i]) / eps;
      }
    }
    return { xbar, M };
  }
  async rollout(z0, u) {
    const z = [Float32Array.from(z0)], out = new Float64Array(T * D);
    for (let t = 0; t < T; t++) {
      const lo = Math.max(0, t - 2), h = t - lo + 1, zz = new Float32Array(h * D);
      for (let f = lo; f <= t; f++) zz.set(z[f], (f - lo) * D);
      const r = await this.nets.step(zz, Float32Array.from(u.subarray(lo * NU, (t + 1) * NU)), 1, h); z.push(Float32Array.from(r)); out.set(r, t * D);
    }
    return out;
  }

  /* New goal or new episode: forget the paths, the drift estimate and the counters. */
  reset(zGoal) { this.zGoal = Float64Array.from(zGoal); this.plan = null; this.zPred = null; this.drift = new Float64Array(D); this.replans = 0; this.why = null; }
  setPaths(W) {
    this.plan = buildPlanSet(W, W[0].length / D, this.opts.floor, this.opts.rank); this.plan.age = 0; this.hist = []; this.marks = []; this.stalled = false; return this.plan;
  }
  /* Stall: s and s* both moved < 0.1 waypoint over three recorded solves. Surprise: |z - predicted z| > gamma_r = 6.5. */
  replanReason(z) {
    if (!this.plan) return this.why || 'start';
    if (this.replans >= this.opts.maxReplans) return null;
    const err = this.predErr(z);
    if (err > this.opts.surprise && (this.plan.age >= 3 || (this.replans === 0 && this.plan.age >= 1))) return 'surprise';
    return this.stalled ? 'stall' : null;
  }
  predErr(z) { if (!this.zPred) return 0; let s = 0; for (let j = 0; j < D; j++) s += (z[j] - this.zPred[j]) ** 2; return Math.sqrt(s); }

  /* One control step from latent z on the current paths. warm: T-1 action blocks of the previous solution. */
  async solve(z, warm) {
    const t0 = now(), plan = this.plan, { P } = plan, beta = this.beta, iters = this.opts.iterations, predErr = this.predErr(z);
    if (this.zPred) for (let j = 0; j < D; j++) this.drift[j] = .5 * this.drift[j] + .5 * (z[j] - this.zPred[j]);   // d_hat (EMA)
    for (let k = 0; k < plan.K; k++) plan.s[k] = project(plan.W[k], P, z, 0, plan.s[k], Math.min(plan.s[k] + .25 * P, P - 1));
    const u = new Float64Array(N); for (let i = 0; i < N; i++) u[i] = this.opts.uInitStd * this.rng.normal();
    if (warm) u.set(warm);
    let fr, lin, xlin, switched = false, tJac = 0;
    for (let it = 0; it < iters; it++) {
      const tj = now(); lin = await this.linearise(z, u); tJac += now() - tj;
      if (it === 0) {                                                      // selection sees the drift-corrected prediction
        const x = lin.xbar.map((v, i) => v + (Math.floor(i / D) + 1) * this.drift[i % D]);
        const k = selectDraw(plan, x, lin.M, beta, this.opts.floor, this.tolScale); switched = k !== plan.k; plan.k = k;
      }
      fr = reachFrontier(plan, plan.k, lin.xbar, lin.M, beta, this.tolScale);
      // Gauss-Newton step with the budget split over the iterations: |du| <= b / N, then the action box |u| <= 4
      const tr = trustRegion(fr.cost, beta / iters), du = tr.x.map(v => -v);
      for (let i = 0; i < N; i++) { const v = Math.min(4, Math.max(-4, u[i] + du[i])); du[i] = v - u[i]; u[i] = v; }
      xlin = Float64Array.from(lin.xbar);
      for (let i = 0; i < T * D; i++) { let s = 0; for (let a = 0; a < N; a++) s += lin.M[i * N + a] * du[a]; xlin[i] += s; }
      this.lambda = tr.ell;
    }
    this.zPred = xlin.slice(0, D); this.u = u;
    const s = plan.s[plan.k];
    if (plan.age >= 2) { this.hist.push([s, fr.sStar]); if (this.hist.length > 3) this.hist.shift(); }                 // cooldown 2
    plan.age++;
    const span = c => Math.max(...this.hist.map(h => h[c])) - Math.min(...this.hist.map(h => h[c]));
    this.stalled = this.hist.length === 3 && span(0) < .1 && span(1) < .1;
    /* Patience (not in the paper): also a stall when no path has moved on by 0.1 waypoint during the last so many solves, even if s* flickers. */
    if (this.opts.patience) {
      this.marks.push(Float64Array.from(plan.s)); if (this.marks.length > this.opts.patience + 1) this.marks.shift();
      if (this.marks.length > this.opts.patience && plan.s.every((v, i) => v - this.marks[0][i] < .1)) this.stalled = true;
    }
    return { u, k: plan.k, switched, s, predErr, xbar: lin.xbar, M: lin.M, xlin, frontier: fr, lambda: this.lambda, ms: { jacobian: tJac, solve: now() - t0 - tJac } };
  }

  /* Standardised action block 0 -> the five physical actions (the environment clips them to [-1, 1]). */
  actions(u) { const { mean, std } = this.aux.action, f = Math.fround; return Array.from({ length: 5 }, (_, i) => [0, 1].map(j => f(f(f(u[2 * i + j]) * std[j]) + mean[j]))); }
}

/* aux.json holds its arrays as base64 float32. */
function decodeAux(o) {
  if (o && typeof o === 'object' && typeof o.f32 === 'string') { const s = atob(o.f32), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return new Float32Array(b.buffer); }
  if (Array.isArray(o) || !o || typeof o !== 'object') return o;
  return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, decodeAux(v)]));
}

root.LiveController = { Controller, Rng, eigh, arclength, buildPlanSet, variance, spread, precision, normalEquations, trustRegion, reachFrontier, selectDraw, decodeAux, D, T, NU, N, TOL };
};
