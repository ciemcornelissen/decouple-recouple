/* swm/PushT-v1 for the browser: the same Munk2D space (see add_tee, _setup, step in the environment) and the same
   drawing calls, rasterised with pygame's rules into 512 x 512 and scaled to 224 x 224 as cv2.resize does.
   The drawing half follows pygame 2.6.1's draw.c and is therefore under the LGPL 2.1, see LGPL.txt. */
#include "chipmunk/chipmunk_private.h"
#include <math.h>
#include <stdlib.h>
#define W 512
#define R 224
#define OUT __attribute__((visibility("default"))) 
static cpSpace *space; static cpBody *agent, *block, *still; static cpShape *disc, *tee[2], *wall[4];
static unsigned char img[W * W * 3], small[R * R * 3];
static double state[8], goal_pose[3] = {256, 256, M_PI / 4};
static int contacts;

OUT unsigned char *pixels(void) { return small; }
OUT unsigned char *big(void) { return img; }
OUT double *obs(void) {
  state[0] = agent->p.x; state[1] = agent->p.y; state[2] = block->p.x - 0 ; state[3] = block->p.y; state[4] = block->a;
  state[5] = agent->v.x; state[6] = agent->v.y; cpVect p = cpBodyGetPosition(block); state[2] = p.x; state[3] = p.y; state[7] = contacts; return state;
}
OUT void init(void) {
  if (space) {                                                                 /* a new start forgets the old contacts */
    cpSpaceFree(space); for (int i = 0; i < 4; i++) cpShapeFree(wall[i]); cpShapeFree(disc); cpShapeFree(tee[0]); cpShapeFree(tee[1]); cpBodyFree(agent); cpBodyFree(block); cpBodyFree(still);
  }
  space = cpSpaceNew(); space->damping = 0;
  still = cpBodyNewStatic(); cpSpaceAddBody(space, still);
  const double w[4][4] = {{5, 506, 5, 5}, {5, 5, 506, 5}, {506, 5, 506, 506}, {5, 506, 506, 506}};
  for (int i = 0; i < 4; i++) { wall[i] = cpSegmentShapeNew(still, cpv(w[i][0], w[i][1]), cpv(w[i][2], w[i][3]), 2); cpSpaceAddShape(space, wall[i]); }
  agent = cpBodyNewKinematic(); cpBodySetPosition(agent, cpv(256, 400)); disc = cpCircleShapeNew(agent, .375 * 40, cpvzero);
  cpSpaceAddBody(space, agent); cpSpaceAddShape(space, disc);
  const double s = 30, l = 4;
  cpVect a[4] = {{-l * s / 2, s}, {l * s / 2, s}, {l * s / 2, 0}, {-l * s / 2, 0}}, b[4] = {{-s / 2, s}, {-s / 2, l * s}, {s / 2, l * s}, {s / 2, s}};
  double in = cpMomentForPoly(1, 4, a, cpvzero, 0);
  block = cpBodyNew(1, in + in); tee[0] = cpPolyShapeNew(block, 4, a, cpTransformIdentity, 0); tee[1] = cpPolyShapeNew(block, 4, b, cpTransformIdentity, 0);
  cpVect ca = cpShapeGetCenterOfGravity(tee[0]), cb = cpShapeGetCenterOfGravity(tee[1]);
  cpBodySetCenterOfGravity(block, cpvmult(cpvadd(ca, cb), .5)); cpBodySetPosition(block, cpv(400, 100)); cpBodySetAngle(block, 0);
  cpSpaceAddBody(space, block); cpSpaceAddShape(space, tee[0]); cpSpaceAddShape(space, tee[1]);
}
/* _set_state: velocity, positions, angle before position, then one physics step */
OUT void set_state(double ax, double ay, double bx, double by, double angle, double vx, double vy) {
  cpBodySetVelocity(agent, cpv(vx, vy)); cpBodySetPosition(agent, cpv(ax, ay)); cpBodySetAngle(block, angle); cpBodySetPosition(block, cpv(bx, by)); cpSpaceStep(space, .01);
}
/* step: a PD-controlled kinematic pusher towards position + 100 action, ten substeps of 10 ms */
OUT void act(double ux, double uy) {
  cpVect target = cpv(agent->p.x + ux * 100, agent->p.y + uy * 100); contacts = 0;
  for (int i = 0; i < 10; i++) {
    cpVect p = agent->p, v = agent->v; double ax = 100 * (target.x - p.x) + 20 * (0 - v.x), ay = 100 * (target.y - p.y) + 20 * (0 - v.y);
    cpBodySetVelocity(agent, cpv(v.x + ax * .01, v.y + ay * .01)); cpSpaceStep(space, .01); contacts += space->arbiters->num;
  }
}
/* ------------------------------------------------------------------ drawing */
typedef struct { int r, g, b; } Col;
static void put(int x, int y, Col c) { if (x < 0 || y < 0 || x >= W || y >= W) return; unsigned char *p = img + 3 * (y * W + x); p[0] = c.r; p[1] = c.g; p[2] = c.b; }
static void row(int x0, int x1, int y, Col c) { if (x1 < x0) { int t = x0; x0 = x1; x1 = t; } if (x0 < 0) x0 = 0; if (x1 > W - 1) x1 = W - 1; for (int x = x0; x <= x1; x++) put(x, y, c); }
static int iround(double v) { return (int)nearbyint(v); }                     /* Python's round: ties to even */
static void poly(const int *X, const int *Y, int n, Col c) {
  int lo = Y[0], hi = Y[0], cut[16]; for (int i = 1; i < n; i++) { if (Y[i] < lo) lo = Y[i]; if (Y[i] > hi) hi = Y[i]; }
  if (lo == hi) { int a = X[0], b = X[0]; for (int i = 1; i < n; i++) { if (X[i] < a) a = X[i]; if (X[i] > b) b = X[i]; } row(a, b, lo, c); return; }
  for (int y = lo; y <= hi; y++) {
    int m = 0;
    for (int i = 0; i < n; i++) {
      int j = i ? i - 1 : n - 1, a = j, b = i; if (Y[a] == Y[b]) continue; if (Y[a] > Y[b]) { a = i; b = j; }
      if ((y >= Y[a] && y < Y[b]) || (y == hi && Y[b] == hi)) cut[m++] = (int)((double)(y - Y[a]) * (X[b] - X[a]) / (Y[b] - Y[a]) + X[a]);
    }
    for (int i = 1; i < m; i++) for (int j = i; j && cut[j] < cut[j - 1]; j--) { int t = cut[j]; cut[j] = cut[j - 1]; cut[j - 1] = t; }
    for (int i = 0; i + 1 < m; i += 2) row(cut[i], cut[i + 1], y, c);
  }
  for (int i = 0; i < n; i++) { int j = i ? i - 1 : n - 1; if (Y[i] == Y[j] && Y[i] > lo && Y[i] < hi) row(X[i], X[j], Y[i], c); }
}
static void circle(int x0, int y0, int r, Col c) {
  if (r < 1) return; int f = 1 - r, dx = 0, dy = -2 * r, x = 0, y = r;
  while (x < y) {
    if (f >= 0) { y--; dy += 2; f += dy; }
    x++; dx += 2; f += dx + 1;
    if (f >= 0) { row(x0 - x, x0 + x - 1, y0 + y - 1, c); row(x0 - x, x0 + x - 1, y0 - y, c); }
    row(x0 - y, x0 + y - 1, y0 + x - 1, c); row(x0 - y, x0 + y - 1, y0 - x, c);
  }
}
/* a Bresenham line widened along the axis it changes least in; clipping only matters off screen */
static void thick(int x1, int y1, int x2, int y2, int width, Col c) {
  int dx = abs(x2 - x1), dy = abs(y2 - y1), sx = x1 < x2 ? 1 : -1, sy = y1 < y2 ? 1 : -1, e = (dx > dy ? dx : -dy) / 2, flat = dx <= dy;
  for (;;) {
    for (int k = -(width - 1) / 2; k <= width / 2; k++) flat ? put(x1 + k, y1, c) : put(x1, y1 + k, c);
    if (x1 == x2 && y1 == y2) return;
    int q = e; if (q > -dx) { e -= dy; x1 += sx; } if (q < dy) { e += dx; y1 += sy; }
  }
}
static void fat(cpVect a, cpVect b, double radius, Col c) {
  int x1 = iround(a.x), y1 = iround(a.y), x2 = iround(b.x), y2 = iround(b.y), r = iround(fmax(1, radius * 2)); thick(x1, y1, x2, y2, r, c);
  if (r <= 2) return;
  double ox = abs(y2 - y1), oy = abs(x2 - x1); if (ox == 0 && oy == 0) return;
  double k = radius / sqrt(ox * ox + oy * oy); int px = iround(ox * k), py = iround(oy * k);
  int X[4] = {x1 - px, x1 + px, x2 + px, x2 - px}, Y[4] = {y1 - py, y1 + py, y2 + py, y2 - py}; poly(X, Y, 4, c);
  circle(x1, y1, iround(radius), c); circle(x2, y2, iround(radius), c);
}
static void mixin(int x, int y, Col c, float b) {
  if (x < 0 || y < 0 || x >= W || y >= W) return; unsigned char *p = img + 3 * (y * W + x);
  p[0] = (unsigned char)(b * c.r + (1 - b) * p[0]); p[1] = (unsigned char)(b * c.g + (1 - b) * p[1]); p[2] = (unsigned char)(b * c.b + (1 - b) * p[2]);
}
static void aaline(int x0, int y0, int x1, int y1, Col c) {                    /* anti-aliased, whole-pixel ends */
  if (x0 == x1 && y0 == y1) { mixin(x0, y0, c, 1); return; }
  int steep = abs(x1 - x0) < abs(y1 - y0), t; if (steep) { t = x0; x0 = y0; y0 = t; t = x1; x1 = y1; y1 = t; }
  if (x1 < x0) { t = x0; x0 = x1; x1 = t; t = y0; y0 = y1; y1 = t; }
  float g = (float)(y1 - y0) / (float)(x1 - x0), y = (float)y0 + 1.f;
#define P(u, v, b) (steep ? mixin(v, u, c, b) : mixin(u, v, c, b))
  P(x0, y0, 1); y += g; P(x1, y1, 1);
  for (int x = x0 + 1; x < x1; x++, y += g) { int i = (int)y; float b = 1 - y + i; P(x, i - 1, b); if (i < y) P(x, i, 1 - b); }
}
static Col light(Col c) { Col o = {iround(fminf(1.2 * (float)c.r, 255)), iround(fminf(1.2 * (float)c.g, 255)), iround(fminf(1.2 * (float)c.b, 255))}; return o; }
static const Col BLUE = {65, 105, 225}, SLATE = {119, 136, 153}, GREY = {211, 211, 211}, GREEN = {144, 238, 144}, HIT = {231, 76, 60};

static void on_circle(cpVect p, cpFloat a, cpFloat r, cpSpaceDebugColor o, cpSpaceDebugColor f, cpDataPointer d) { int x = iround(p.x), y = iround(p.y); circle(x, y, iround(r), BLUE); circle(x, y, iround(r - 4), light(BLUE)); }
static void on_segment(cpVect a, cpVect b, cpSpaceDebugColor c, cpDataPointer d) { aaline(iround(a.x), iround(a.y), iround(b.x), iround(b.y), HIT); }
static void on_fat(cpVect a, cpVect b, cpFloat r, cpSpaceDebugColor o, cpSpaceDebugColor f, cpDataPointer d) { fat(a, b, r, GREY); }
static void on_poly(int n, const cpVect *v, cpFloat r, cpSpaceDebugColor o, cpSpaceDebugColor f, cpDataPointer d) {
  int X[8], Y[8]; for (int i = 0; i < n; i++) { X[i] = iround(v[i].x); Y[i] = iround(v[i].y); } X[n] = X[0]; Y[n] = Y[0]; poly(X, Y, n + 1, light(SLATE));
  for (int i = 0; i < n; i++) fat(v[i], v[(i + 1) % n], 2, SLATE);
}
static void on_dot(cpFloat s, cpVect p, cpSpaceDebugColor c, cpDataPointer d) {}
static cpSpaceDebugColor colour(cpShape *s, cpDataPointer d) { cpSpaceDebugColor c = {0, 0, 0, 1}; return c; }

/* bilinear 512 -> 224 in the fixed point arithmetic of cv2.resize for uint8 */
static void shrink(void) {
  static int ready, at[R]; static short w0[R], w1[R];
  if (!ready) { for (int i = 0; i < R; i++) { float f = (float)((i + .5) * ((double)W / R) - .5); int s = (int)floorf(f); f -= s; at[i] = s; w0[i] = (short)lrintf((1.f - f) * 2048); w1[i] = (short)lrintf(f * 2048); } ready = 1; }
  for (int y = 0; y < R; y++) {
    const unsigned char *a = img + 3 * W * at[y], *b = a + 3 * W;
    for (int x = 0; x < R; x++) for (int c = 0; c < 3; c++) {
      int k = 3 * at[x] + c, h0 = a[k] * w0[x] + a[k + 3] * w1[x], h1 = b[k] * w0[x] + b[k + 3] * w1[x];
      small[3 * (y * R + x) + c] = (unsigned char)((((w0[y] * (h0 >> 4)) >> 16) + ((w1[y] * (h1 >> 4)) >> 16) + 2) >> 2);
    }
  }
}
OUT void render(void) {
  for (int i = 0; i < W * W * 3; i++) img[i] = 255;
  double C = cos(goal_pose[2]), S = sin(goal_pose[2]);
  for (int k = 0; k < 2; k++) {                                                /* the fixed green T, drawn with the block's shapes */
    int n = cpPolyShapeGetCount(tee[k]), X[8], Y[8];
    for (int i = 0; i < n; i++) { cpVect v = cpPolyShapeGetVert(tee[k], i); X[i] = iround(goal_pose[0] + C * v.x - S * v.y); Y[i] = iround(goal_pose[1] + S * v.x + C * v.y); }
    X[n] = X[0]; Y[n] = Y[0]; poly(X, Y, n + 1, GREEN);
  }
  cpSpaceDebugDrawOptions o = {on_circle, on_segment, on_fat, on_poly, on_dot, CP_SPACE_DEBUG_DRAW_SHAPES | CP_SPACE_DEBUG_DRAW_CONSTRAINTS | CP_SPACE_DEBUG_DRAW_COLLISION_POINTS, {0, 0, 0, 1}, colour, {0, 0, 0, 1}, {0, 0, 0, 1}, 0};
  o.transform = cpTransformIdentity;
  cpSpaceDebugDraw(space, &o); shrink();
}
