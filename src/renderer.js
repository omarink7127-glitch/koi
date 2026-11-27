const cv = document.getElementById('c'), ctx = cv.getContext('2d');
let cfg = { fish: 10, audio: true, sens: 1, flee: 220, theme: 'daylight', fps: 60, testBeat: false }, W, dpr = 1, paused = false;
const TH = {
  daylight: { w: ['#12908f', '#0b6577', '#073d52'], caus: '216,255,240', ca: .16, tint: null },
  golden: { w: ['#1d8078', '#0f5a58', '#0a3d44'], caus: '255,226,160', ca: .17, tint: 'rgba(255,160,50,.14)' },
  night: { w: ['#0a3350', '#06223a', '#030f1d'], caus: '110,210,255', ca: .09, tint: 'rgba(0,10,40,.25)', night: true }
};
const inp = { mx: -9999, my: -9999, speed: 0, px: 0, py: 0 }, au = { energy: 0, beat: 0, pulse: 0 };
function resize() { dpr = window.devicePixelRatio || 1; cv.width = Math.round(innerWidth * dpr); cv.height = Math.round(innerHeight * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (!W) W = Sim.createWorld(innerWidth, innerHeight, cfg.fish); else { W.w = innerWidth; W.h = innerHeight; } buildScene(); }
function rnd(s) { s = Math.sin(s * 127.1) * 43758.5; return s - Math.floor(s); }
let pads = [], blobs = [], lanterns = [], glow;
function buildScene() {
  pads = []; for (let i = 0; i < 5; i++) pads.push({ x: innerWidth * (.1 + .8 * rnd(i + 1)), y: innerHeight * (.12 + .76 * rnd(i + 9)), r: 55 + 40 * rnd(i + 4), rot: rnd(i) * 6.28, lotus: i % 2 === 0 });
  blobs = []; for (let i = 0; i < 70; i++) blobs.push({ x: rnd(i + 20) * innerWidth, y: rnd(i + 40) * innerHeight, r: 90 + rnd(i + 60) * 200, s: .1 + rnd(i + 80) * .25, p: rnd(i) * 6.28 });
  lanterns = []; for (let i = 0; i < 4; i++) lanterns.push({ x: innerWidth * (.15 + .7 * rnd(i + 30)), y: innerHeight * (.2 + .6 * rnd(i + 50)), p: i });
  glow = document.createElement('canvas'); glow.width = glow.height = 128; const g = glow.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
}
function drawGlow(x, y, r, rgb, a) { ctx.globalAlpha = a; ctx.drawImage(tinted(rgb), x - r, y - r, r * 2, r * 2); ctx.globalAlpha = 1; }
const tcache = {}; function tinted(rgb) { if (tcache[rgb]) return tcache[rgb]; const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, `rgba(${rgb},1)`); gr.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return tcache[rgb] = c; }

// ---------- audio ----------
let ac, an, data, stream, avg = 0, lastBeat = 0, sm = { b: 0, m: 0, h: 0 };
async function stopAudio() { try { stream && stream.getTracks().forEach(t => t.stop()); ac && ac.close(); } catch {} stream = ac = an = null; }
async function startAudio() {
  await stopAudio(); if (!cfg.audio) { api.audioStatus('off'); return; }
  try { stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true }); stream.getVideoTracks().forEach(t => t.stop()); if (!stream.getAudioTracks().length) throw 0; api.audioStatus('system loopback'); }
  catch { try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); api.audioStatus('microphone (fallback)'); } catch { api.audioStatus('none available'); return; } }
  ac = new AudioContext(); an = ac.createAnalyser(); an.fftSize = 1024; an.smoothingTimeConstant = .55;
  ac.createMediaStreamSource(new MediaStream(stream.getAudioTracks())).connect(an); data = new Uint8Array(an.frequencyBinCount);
}
function analyze(dt, now) {
  let b = 0, m = 0, h = 0;
  if (cfg.testBeat) { const ph = (now / 1000 * 2) % 1; b = Math.pow(1 - ph, 3) * .9; m = .35 + .2 * Math.sin(now / 300); h = .25 * (1 - ph); }
  else if (an) { an.getByteFrequencyData(data); const av = (a, z) => { let s = 0; for (let i = a; i < z; i++) s += data[i]; return s / (z - a) / 255; }; b = av(1, 6) * cfg.sens; m = av(6, 40) * cfg.sens; h = av(40, 200) * cfg.sens * 1.5; }
  sm.b += (b - sm.b) * Math.min(1, dt * 20);
  au.beat = 0;
  if (b > avg * 1.3 + .06 && now - lastBeat > 280) { au.beat = Math.min(1, Math.max(.3, (b - avg) * 4 + .5)); lastBeat = now; }
  avg += (b - avg) * Math.min(1, dt * 1.5);
  const tgt = (b + m + h < .03) ? 0 : Math.min(1, (b * .6 + m * .3 + h * .1) * 1.8);
  au.energy += (tgt - au.energy) * Math.min(1, dt * (tgt > au.energy ? 8 : 1.2));
  au.pulse = Math.max(au.pulse * Math.exp(-dt * 5), au.beat, sm.b * .4);
}

// ---------- drawing ----------
const PROF = [.55, .85, 1, 1, .95, .85, .72, .6, .5, .4, .32, .25, .2, .16, .12, .1];
function nrm(p, j) { const a = p[Math.max(j - 1, 0)], b = p[Math.min(j + 1, p.length - 1)], tx = a.x - b.x, ty = a.y - b.y, l = Math.hypot(tx, ty) || 1; return { x: -ty / l, y: tx / l, tx: tx / l, ty: ty / l }; }
function smooth(pts) { ctx.moveTo(pts[0].x, pts[0].y); for (let i = 1; i < pts.length - 1; i++) { const mx = (pts[i].x + pts[i + 1].x) / 2, my = (pts[i].y + pts[i + 1].y) / 2; ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my); } const l = pts[pts.length - 1]; ctx.lineTo(l.x, l.y); }
function outline(f, ox, oy, grow) {
  const p = f.pts, L = [], Rr = [];
  for (let j = 0; j < p.length; j++) { const n = nrm(p, j), w = f.len * .095 * PROF[j] + (grow || 0); L.push({ x: p[j].x + n.x * w + ox, y: p[j].y + n.y * w + oy }); Rr.push({ x: p[j].x - n.x * w + ox, y: p[j].y - n.y * w + oy }); }
  const n0 = nrm(p, 0), nose = { x: p[0].x + n0.tx * f.len * .05 + ox, y: p[0].y + n0.ty * f.len * .05 + oy };
  return [nose, ...L, ...Rr.reverse(), nose];
}
function tail(f, alpha, col) {
  const p = f.pts, e = p[p.length - 1], q = p[p.length - 4], dx = e.x - q.x, dy = e.y - q.y, l = Math.hypot(dx, dy) || 1, dx_ = dx / l, dy_ = dy / l, nx = -dy_, ny = dx_;
  const T = f.len * .42, sw = Math.sin(f.waveT - 16 * .45) * f.len * .12 * (.6 + f.amp), bx = e.x, by = e.y;
  const tip = s => ({ x: bx + dx_ * T + nx * (s * T * .5 + sw), y: by + dy_ * T + ny * (s * T * .5 + sw) });
  const t1 = tip(1), t2 = tip(-1), nt = { x: bx + dx_ * T * .62 + nx * sw * .6, y: by + dy_ * T * .62 + ny * sw * .6 };
  const g = ctx.createLinearGradient(bx, by, nt.x, nt.y); g.addColorStop(0, `rgba(${col},${alpha})`); g.addColorStop(1, `rgba(${col},${alpha * .12})`);
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(bx, by);
  ctx.bezierCurveTo(bx + dx_ * T * .3 + nx * T * .5, by + dy_ * T * .3 + ny * T * .5, t1.x - dx_ * T * .1, t1.y - dy_ * T * .1, t1.x, t1.y);
  ctx.quadraticCurveTo(nt.x + nx * T * .15, nt.y + ny * T * .15, nt.x, nt.y); ctx.quadraticCurveTo(nt.x - nx * T * .15, nt.y - ny * T * .15, t2.x, t2.y);
  ctx.bezierCurveTo(t2.x - dx_ * T * .1, t2.y - dy_ * T * .1, bx + dx_ * T * .3 - nx * T * .5, by + dy_ * T * .3 - ny * T * .5, bx, by); ctx.fill();
}
function fins(f, col) {
  const p = f.pts;
  for (const s of [1, -1]) {
    const n = nrm(p, 3), w = f.len * .095 * PROF[3], bx = p[3].x + n.x * w * s * .9, by = p[3].y + n.y * w * s * .9, fl = f.len * .2 * (1 + .35 * Math.sin(f.waveT * 1.3 + s));
    const tx = bx - n.tx * fl * .8 + n.x * s * fl * .75, ty = by - n.ty * fl * .8 + n.y * s * fl * .75;
    const g = ctx.createLinearGradient(bx, by, tx, ty); g.addColorStop(0, `rgba(${col},.65)`); g.addColorStop(1, `rgba(${col},.05)`); ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(bx, by); ctx.quadraticCurveTo(bx - n.tx * fl * .1 + n.x * s * fl * .8, by - n.ty * fl * .1 + n.y * s * fl * .8, tx, ty); ctx.quadraticCurveTo(bx - n.tx * fl * .7, by - n.ty * fl * .7, bx, by); ctx.fill();
  }
}
const FINCOL = { kohaku: '255,235,220', sanke: '255,240,225', showa: '255,225,200', ogon: '255,225,140', orange: '255,200,140', tancho: '255,245,235' };
function drawShadow(f) { ctx.fillStyle = 'rgba(0,25,35,.28)'; ctx.beginPath(); smooth(outline(f, 14, 22, 0)); ctx.fill(); }
function drawFish(f, T) {
  const p = f.pts, pal = Sim.PAL[f.kind], fc = FINCOL[f.kind];
  tail(f, .7, fc); fins(f, fc);
  const g = ctx.createLinearGradient(p[0].x, p[0].y, p[15].x, p[15].y); g.addColorStop(0, pal[0]); g.addColorStop(1, f.kind === 'ogon' ? pal[2] : pal[0]);
  ctx.save(); ctx.beginPath(); smooth(outline(f, 0, 0, 0)); ctx.fillStyle = g; ctx.fill(); ctx.clip();
  for (const pt of f.patches) { const j = Math.min(15, Math.floor(pt.t * 15)), n = nrm(p, j), w = f.len * .095 * PROF[j], cx = p[j].x + n.x * pt.o * w, cy = p[j].y + n.y * pt.o * w, r = f.len * pt.r;
    const gr = ctx.createRadialGradient(cx, cy, 0, cx, cy, r); gr.addColorStop(0, pt.c); gr.addColorStop(.75, pt.c); gr.addColorStop(1, pt.c + '00'); ctx.fillStyle = gr; ctx.beginPath(); ctx.ellipse(cx, cy, r, r * .8, Math.atan2(n.ty, n.tx), 0, 6.28); ctx.fill(); }
  // belly shading + top highlight
  ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(255,255,255,.22)'; ctx.lineWidth = f.len * .035; ctx.beginPath(); for (let j = 1; j < 13; j++) { const n = nrm(p, j), w = f.len * .095 * PROF[j] * .4; const x = p[j].x + n.x * w, y = p[j].y + n.y * w; j === 1 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); } ctx.stroke();
  ctx.strokeStyle = 'rgba(0,30,40,.28)'; ctx.lineWidth = f.len * .06; ctx.beginPath(); for (let j = 1; j < 13; j++) { const n = nrm(p, j), w = f.len * .095 * PROF[j] * .95; const x = p[j].x - n.x * w, y = p[j].y - n.y * w; j === 1 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); } ctx.stroke();
  ctx.restore();
  ctx.fillStyle = '#0a0a0e'; for (const s of [1, -1]) { const n = nrm(p, 1), w = f.len * .095 * PROF[1] * .7; ctx.beginPath(); ctx.arc(p[1].x + n.x * w * s, p[1].y + n.y * w * s, f.len * .014, 0, 6.28); ctx.fill(); }
  if (T.night) { const c = p[5]; ctx.globalCompositeOperation = 'lighter'; drawGlow(c.x, c.y, f.len * 1.1, f.kind === 'ogon' ? '255,220,120' : '120,220,255', .35 + au.pulse * .4); ctx.globalCompositeOperation = 'source-over'; }
}
function drawPad(p, t) {
  const bob = Math.sin(t * .6 + p.rot) * 2, x = p.x + bob, y = p.y + Math.cos(t * .5 + p.rot) * 2;
  ctx.fillStyle = 'rgba(0,20,25,.25)'; ctx.beginPath(); ctx.ellipse(x + 10, y + 16, p.r, p.r * .95, 0, 0, 6.28); ctx.fill();
  const g = ctx.createRadialGradient(x - p.r * .3, y - p.r * .3, 0, x, y, p.r); g.addColorStop(0, '#5fbf5a'); g.addColorStop(1, '#2d8a45');
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, p.r, p.rot + .25, p.rot + 6.28 - .25); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.lineWidth = 1.5; ctx.stroke();
  if (p.lotus) for (let ring = 0; ring < 2; ring++) for (let i = 0; i < 8; i++) { const a = i / 8 * 6.28 + ring * .4, L = p.r * (.5 - ring * .18);
    ctx.save(); ctx.translate(x, y); ctx.rotate(a); const pg = ctx.createLinearGradient(0, 0, L, 0); pg.addColorStop(0, '#fff2f6'); pg.addColorStop(1, ring ? '#ff6fa3' : '#f58db4');
    ctx.fillStyle = pg; ctx.beginPath(); ctx.ellipse(L * .55, 0, L * .55, L * .24, 0, 0, 6.28); ctx.fill(); ctx.restore(); }
  if (p.lotus) { ctx.fillStyle = '#ffd35a'; ctx.beginPath(); ctx.arc(x, y, p.r * .08, 0, 6.28); ctx.fill(); }
}
function render(t, T) {
  const w = innerWidth, h = innerHeight, bg = ctx.createLinearGradient(0, 0, w * .4, h); bg.addColorStop(0, T.w[0]); bg.addColorStop(.55, T.w[1]); bg.addColorStop(1, T.w[2]);
  ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'lighter';
  for (const b of blobs) drawGlow(b.x + Math.sin(t * b.s + b.p) * 60, b.y + Math.cos(t * b.s * 1.3 + b.p) * 45, b.r * (1 + .15 * Math.sin(t * b.s * 2 + b.p)), T.caus, T.ca * (.5 + .5 * Math.sin(t * b.s * 3 + b.p)) * (1 + au.pulse * 1.2));
  ctx.globalCompositeOperation = 'source-over';
  for (const f of W.fish) drawShadow(f);
  for (const f of W.fish) drawFish(f, T);
  for (const o of W.food) { ctx.fillStyle = '#c98a3a'; ctx.beginPath(); ctx.arc(o.x, o.y, 4, 0, 6.28); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.beginPath(); ctx.arc(o.x - 1, o.y - 1, 1.4, 0, 6.28); ctx.fill(); }
  ctx.lineWidth = 2; for (const r of W.ripples) { ctx.strokeStyle = `rgba(220,255,250,${r.a})`; ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, 6.28); ctx.stroke(); ctx.strokeStyle = `rgba(220,255,250,${r.a * .5})`; ctx.beginPath(); ctx.arc(r.x, r.y, r.r * .72, 0, 6.28); ctx.stroke(); }
  for (const p of pads) drawPad(p, t);
  if (T.night) { ctx.globalCompositeOperation = 'lighter'; for (const l of lanterns) { const x = l.x + Math.sin(t * .4 + l.p) * 15, y = l.y + Math.cos(t * .35 + l.p) * 10; drawGlow(x, y, 190, '255,170,70', .5 + au.pulse * .4); }
    ctx.globalCompositeOperation = 'source-over'; for (const l of lanterns) { const x = l.x + Math.sin(t * .4 + l.p) * 15, y = l.y + Math.cos(t * .35 + l.p) * 10; ctx.fillStyle = '#ff9a3c'; ctx.beginPath(); ctx.roundRect(x - 14, y - 18, 28, 36, 9); ctx.fill(); ctx.fillStyle = '#ffe2a0'; ctx.beginPath(); ctx.roundRect(x - 8, y - 12, 16, 24, 6); ctx.fill(); } }
  if (T.tint) { ctx.fillStyle = T.tint; ctx.fillRect(0, 0, w, h); }
  const v = ctx.createRadialGradient(w / 2, h / 2, h * .4, w / 2, h / 2, h * .95); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,15,25,.35)'); ctx.fillStyle = v; ctx.fillRect(0, 0, w, h);
}

// ---------- loop & wiring ----------
let last = 0;
function frame(ts) {
  requestAnimationFrame(frame);
  if (paused || !W || ts - last < 1000 / cfg.fps - 3) return;
  const dt = Math.min((ts - last) / 1000, .05) || .016; last = ts;
  inp.speed*=Math.exp(-dt*6); analyze(dt, ts); Sim.step(W, dt, inp, au, cfg); render(ts / 1000, TH[cfg.theme] || TH.daylight);
}
api.onInput(v => { const dx = v.x - inp.mx, dy = v.y - inp.my; if (inp.mx > -9000) inp.speed += (Math.hypot(dx, dy) / .016 - inp.speed) * .35; inp.mx = v.x; inp.my = v.y;
  if (v.click && W) for (let i = 0; i < 5; i++) W.food.push({ x: v.x + (Math.random() - .5) * 50, y: v.y + (Math.random() - .5) * 50, life: 25 }); });
api.onPause(p => paused = p);
api.onCfg(c => { const prev = cfg; cfg = { ...cfg, ...c }; if (W) Sim.setFish(W, cfg.fish); if (!an && !stream || prev.audio !== cfg.audio) startAudio(); });
window.addEventListener('resize', resize);
window.addEventListener('error', e => console.error('renderer error', e.message));
resize(); api.get().then(c => { cfg = { ...cfg, ...c }; Sim.setFish(W, cfg.fish); startAudio(); }); requestAnimationFrame(frame);
