// Koi simulation: pure logic (no canvas) so it can be unit-tested.
(function (root) {
const N = 16, TAU = Math.PI * 2;
const R = (a, b) => a + Math.random() * (b - a);
const wrap = a => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };
const angd = (a, b) => wrap(b - a);
const PAL = {
  kohaku: ['#f6f3ea', '#ef5a1f', '#d8321b'], sanke: ['#f6f3ea', '#f2701f', '#18181c'],
  showa: ['#18181c', '#ee4a1c', '#f4f1e6'], ogon: ['#e9b53a', '#f6d36a', '#c98a1a'],
  orange: ['#f0731f', '#ffa24a', '#d4521a'], tancho: ['#f6f3ea', '#e11d2a', '#f6f3ea']
};
function makeFish(w, h, i) {
  const kinds = Object.keys(PAL), kind = kinds[i % kinds.length], len = R(110, 170);
  const f = { id: i, kind, len, x: R(0, w), y: R(0, h), a: R(0, TAU), v: len * .6, boost: 0, kick: 0,
    waveT: R(0, 9), amp: .25, fleeing: 0, sp: [], pts: [], patches: [] };
  for (let j = 0; j < N; j++) { f.sp.push({ x: f.x - Math.cos(f.a) * j * len / N, y: f.y - Math.sin(f.a) * j * len / N }); f.pts.push({ x: f.x, y: f.y }); }
  const np = kind === 'ogon' ? 2 : kind === 'tancho' ? 1 : 5;
  for (let j = 0; j < np; j++) f.patches.push({ t: kind === 'tancho' ? .08 : R(.05, .85), o: kind === 'tancho' ? 0 : R(-.45, .45), r: R(.12, .3), c: PAL[kind][1 + (j % 2)] });
  return f;
}
function createWorld(w, h, n) { const W = { w, h, t: 0, fish: [], food: [], ripples: [], lastR: 0 }; setFish(W, n); return W; }
function setFish(W, n) { while (W.fish.length < n) W.fish.push(makeFish(W.w, W.h, W.fish.length)); W.fish.length = n; }
function ripple(W, x, y, s) { W.ripples.push({ x, y, r: 4, max: 70 + 90 * s, a: .35 * Math.min(1, s + .3) }); if (W.ripples.length > 60) W.ripples.shift(); }
function step(W, dt, inp, au, cfg) {
  W.t += dt;
  const e = au.energy, beat = au.beat;
  if (inp.speed > 160 && W.t - W.lastR > .14) { ripple(W, inp.mx, inp.my, .25); W.lastR = W.t; }
  if (beat) for (let k = 0; k < 3; k++) { const f = W.fish[(Math.random() * W.fish.length) | 0]; if (f) ripple(W, f.x, f.y, beat); }
  for (const f of W.fish) {
    let turn = Math.sin(W.t * .35 + f.id * 1.7) * .5 + Math.sin(W.t * .8 + f.id * 3.1) * .25;
    const m = 130;
    if (f.x < m || f.x > W.w - m || f.y < m || f.y > W.h - m) turn += angd(f.a, Math.atan2(W.h / 2 - f.y, W.w / 2 - f.x)) * 1.6;
    // flee from cursor
    const dx = f.x - inp.mx, dy = f.y - inp.my, d = Math.hypot(dx, dy), reach = cfg.flee + f.len * .5;
    let fl = 0;
    if (d < reach) {
      fl = Math.min(1, (1 - d / reach) * (.7 + Math.min(inp.speed / 1200, 1.5)));
      turn += angd(f.a, Math.atan2(dy, dx)) * (6 * fl + 1);
      f.boost = Math.max(f.boost, fl * 3.2);
    }
    f.fleeing = fl;
    // food
    if (!fl) {
      let best = null, bd = 520;
      for (const o of W.food) { const q = Math.hypot(o.x - f.x, o.y - f.y); if (q < bd) { bd = q; best = o; } }
      if (best) {
        turn += angd(f.a, Math.atan2(best.y - f.y, best.x - f.x)) * 3; f.boost = Math.max(f.boost, .4);
        if (bd < f.len * .3) { best.life = 0; ripple(W, best.x, best.y, .4); }
      }
    }
    // music dance
    if (e > .04) turn += Math.sin(W.t * (2 + 3 * e) + f.id * .6) * e * 2.4;
    if (beat) {
      f.boost = Math.max(f.boost, .7 * beat);
      if (Math.random() < .6) f.kick = (Math.random() < .5 ? -1 : 1) * R(2, 5) * beat;
      if (beat > .8 && Math.random() < .25) f.kick = (Math.random() < .5 ? -1 : 1) * R(9, 13);
    }
    f.kick *= Math.exp(-dt * 3.5);
    f.a += Math.max(-14, Math.min(14, turn + f.kick)) * dt;
    f.boost *= Math.exp(-dt * 2.2);
    const target = f.len * (.55 + .5 * e) * (1 + f.boost);
    f.v += (target - f.v) * Math.min(1, dt * (f.boost > .5 ? 8 : 2.5));
    f.x += Math.cos(f.a) * f.v * dt; f.y += Math.sin(f.a) * f.v * dt;
    f.waveT += dt * (3 + f.v / f.len * 4 + e * 5);
    f.amp = .22 + e * .55 + Math.min(f.boost, 2) * .18;
    // spine chain
    const s = f.sp, L = f.len / N; s[0].x = f.x; s[0].y = f.y;
    for (let j = 1; j < N; j++) { const p = s[j - 1], q = s[j]; const ax = q.x - p.x, ay = q.y - p.y, dd = Math.hypot(ax, ay) || 1; q.x = p.x + ax / dd * L; q.y = p.y + ay / dd * L; }
    for (let j = 0; j < N; j++) {
      const a = s[Math.max(j - 1, 0)], b = s[Math.min(j + 1, N - 1)], tx = a.x - b.x, ty = a.y - b.y, tl = Math.hypot(tx, ty) || 1;
      const off = Math.sin(f.waveT - j * .45) * f.amp * f.len * .09 * (.15 + j / (N - 1) * .85);
      f.pts[j].x = s[j].x + (-ty / tl) * off; f.pts[j].y = s[j].y + (tx / tl) * off;
    }
  }
  for (const o of W.food) o.life -= dt;
  W.food = W.food.filter(o => o.life > 0);
  for (const r of W.ripples) { r.r += (60 + r.max * .6) * dt; r.a *= Math.exp(-dt * 1.6); }
  W.ripples = W.ripples.filter(r => r.r < r.max && r.a > .01);
}
const api = { N, PAL, createWorld, setFish, step, ripple };
if (typeof module !== 'undefined') module.exports = api; else root.Sim = api;
})(this);
