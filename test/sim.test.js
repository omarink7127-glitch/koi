const Sim = require('../src/sim.js'); const assert = require('assert');
const cfg = { flee: 220 }, quiet = { energy: 0, beat: 0 };
// 1) flee: place cursor right next to fish 0, it must get away fast and boost
let W = Sim.createWorld(1600, 900, 10); const f = W.fish[0];
f.x = 800; f.y = 450; f.a = 0; f.v = 100; f.boost = 0;
const inp = { mx: 860, my: 450, speed: 900 }; let maxV = f.v, d0 = 60;
for (let i = 0; i < 60; i++) { Sim.step(W, 1 / 60, inp, quiet, cfg); maxV = Math.max(maxV, f.v); }
const d1 = Math.hypot(f.x - inp.mx, f.y - inp.my);
console.log('flee: dist', d0, '->', d1.toFixed(0), 'peak speed', maxV.toFixed(0));
assert(d1 > 200, 'fish must move away from cursor'); assert(maxV > 250, 'fish must burst');
// 2) far cursor: no flee
W = Sim.createWorld(1600, 900, 10); const g = W.fish[0]; g.x = 800; g.y = 450;
Sim.step(W, 1 / 60, { mx: 100, my: 100, speed: 900 }, quiet, cfg); assert(g.fleeing === 0, 'far cursor must not trigger flee');
// 3) faster/closer = stronger
const s = (dist, sp) => { const w = Sim.createWorld(1600, 900, 1), h = w.fish[0]; h.x = 800; h.y = 450; Sim.step(w, 1 / 60, { mx: 800 + dist, my: 450, speed: sp }, quiet, cfg); return h.fleeing; };
assert(s(40, 800) > s(180, 800) && s(100, 1200) > s(100, 50), 'closer/faster -> stronger'); console.log('flee strength ok');
// 4) dance: music vs silence (body wave amp, boost on beat, ripples on beat)
const run = (au) => { const w = Sim.createWorld(1600, 900, 10); let amp = 0, rip = 0;
  for (let i = 0; i < 180; i++) { Sim.step(w, 1 / 60, { mx: -9999, my: -9999, speed: 0 }, { energy: au.energy, beat: i % 30 === 0 ? au.beat : 0 }, cfg); amp += w.fish[0].amp; rip = Math.max(rip, w.ripples.length); } return { amp: amp / 180, rip }; };
const calm = run({ energy: 0, beat: 0 }), dance = run({ energy: .8, beat: 1 });
console.log('calm', calm, 'dance', dance);
assert(dance.amp > calm.amp * 1.8, 'bodies wave more with music'); assert(dance.rip > calm.rip, 'beats make ripples');
// 5) food gets eaten
W = Sim.createWorld(1600, 900, 6); W.food.push({ x: W.fish[0].x + 150, y: W.fish[0].y, life: 20 });
for (let i = 0; i < 600 && W.food.length; i++) Sim.step(W, 1 / 60, { mx: -9999, my: -9999, speed: 0 }, quiet, cfg);
assert(W.food.length === 0, 'food eaten'); console.log('ALL SIM TESTS PASSED');
