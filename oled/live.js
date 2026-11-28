// live screens: small programs, not baked loops. one tick every 50 ms draws a 32x128 1-bit
// buffer, and keys push them. integer math and one xorshift only, so each ports to c line for line.
(() => {
const W = 32, H = 128, TICK = 50;

function xs(seed) {
  let s = (seed >>> 0) || 0x9e3779b9;
  return n => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s % n; };
}
const put = (b, x, y) => { if (x >= 0 && x < W && y >= 0 && y < H) b[y * W + x] = 1; };
function line(b, x0, y0, x1, y1, keep) {
  const dx = Math.abs(x1 - x0), sx = x0 < x1 ? 1 : -1, dy = -Math.abs(y1 - y0), sy = y0 < y1 ? 1 : -1;
  let e = dx + dy;
  for (;;) {
    if (!keep || keep()) put(b, x0, y0);
    if (x0 === x1 && y0 === y1) return;
    const e2 = 2 * e;
    if (e2 >= dy) { e += dy; x0 += sx; }
    if (e2 <= dx) { e += dx; y0 += sy; }
  }
}
const rect = (b, x, y, w, h) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) put(b, x + i, y + j); };

// rain: sixteen drops, most of them streaks; the long ones fall faster. keys whip it up, it calms back.
function drop(s, d) {
  const r = s.r;
  d.x = r(W);
  if (r(5) === 0) { d.len = 1 + r(2); d.v = 3 + r(3); }
  else { d.len = 4 + r(11); d.v = 4 + (d.len >> 1) + r(3); }
  d.y = -r(48) << 4;
}
const rain = {
  init(r) {
    const s = { r, boost: 0, drops: [], splash: [] };
    for (let i = 0; i < 16; i++) { const d = {}; drop(s, d); d.y = r(H + d.len) << 4; s.drops.push(d); }
    return s;
  },
  key(s) { s.boost = Math.min(s.boost + 12, 112); },
  step(s) {
    s.boost -= (s.boost + 15) >> 4;
    for (const d of s.drops) {
      const was = d.y >> 4;
      d.y += (d.v * (16 + s.boost)) >> 4;
      const now = d.y >> 4;
      if (was < H && now >= H && d.len > 3) s.splash.push({ x: d.x, t: 4 });
      if (now - d.len >= H) drop(s, d);
    }
    for (const p of s.splash) p.t--;
    s.splash = s.splash.filter(p => p.t > 0);
  },
  draw(s, b) {
    for (const d of s.drops) { const y = d.y >> 4; for (let i = 0; i < d.len; i++) put(b, d.x, y - i); }
    for (const p of s.splash) { const k = p.t > 2 ? 1 : 2; put(b, p.x - k, H - k); put(b, p.x + k, H - k); }
  },
  info: s => `wind ${(1 + s.boost / 16).toFixed(1)}×`,
};

// lightning: a black glass, and your keys call the bolts:
// each press strikes with a chance of one in `every`, so it lands about every Nth key, never on the beat.
function bolt(s) {
  const r = s.r, segs = [];
  const walk = (x, y, n, lean, br) => {
    while (n-- > 0 && y < H - 1) {
      const ny = Math.min(H - 1, y + 3 + r(6) - (br ? 1 : 0));
      const nx = Math.max(0, Math.min(W - 1, x + r(9) - 4 + (br ? lean : (W / 2 - x) >> 3)));
      segs.push({ x0: x, y0: y, x1: nx, y1: ny, br });
      if (!br && r(4) === 0) walk(nx, ny, 2 + r(5), r(2) ? 2 : -2, true);
      x = nx; y = ny;
    }
  };
  walk(8 + r(16), 0, r(3) ? 99 : 10 + r(10), 0, false);
  s.segs = segs;
}
const lightning = {
  init(r) { return { r, every: 8, t: -1, segs: [], force: false }; },
  key(s) { if (s.r(s.every) === 0) s.force = true; },
  strike(s) { s.force = true; },
  step(s) {
    const r = s.r;
    if (s.t >= 0) { if (++s.t > 16) s.t = -1; }
    else if (s.force) { s.force = false; bolt(s); s.t = 0; }
  },
  draw(s, b) {
    const t = s.t, r = s.r;
    if (t < 0 || t === 1 || t === 4) return;
    if (t === 0) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (((x + 3 * y) & 7) === 0) put(b, x, y);
    const fade = t > 6 ? t - 6 : 0;
    const keep = fade ? () => r(10) >= fade : null;
    for (const g of s.segs) {
      if (g.br && t > 8) continue;
      line(b, g.x0, g.y0, g.x1, g.y1, keep);
      if (!g.br && t <= 3) line(b, g.x0 + 1, g.y0, g.x1 + 1, g.y1, keep);
    }
  },
  info: s => `a strike every ~${s.every} keys`,
};

// the wire: paper tape crawling up out of a punch. every key punches a row of five holes,
// the sprocket line runs regardless. bursts pull the tape through fast, pauses leave it blank.
// the tape wanders a pixel sideways now and then, so no column carries the sprockets all day.
const HX = [0, 5, 14, 19, 24], SPR = 10, HEAD = H - 8, ROW = 5;
const wire = {
  init(r) { return { r, pos: 0, rows: new Uint8Array(64), xo: new Uint8Array(64).fill(2), queue: [], last: -1, x0: 2, wander: 2400 }; },
  key(s, code) { if (s.queue.length < 24) s.queue.push(1 + (code % 31)); },
  step(s) {
    const r = s.r, rh = Math.floor((s.pos >> 4) / ROW), i = rh & 63;
    if (rh !== s.last) { s.rows[i] = 0; s.xo[i] = s.x0; s.last = rh; }
    if (s.queue.length && !s.rows[i]) s.rows[i] = s.queue.shift();
    s.pos += 4 + (s.queue.length ? 24 : 0);
    if (--s.wander <= 0) { s.wander = 1200 + r(2400); s.x0 = Math.max(0, Math.min(5, s.x0 + (r(2) ? 1 : -1))); }
  },
  draw(s, b) {
    const p = s.pos >> 4, rh = Math.floor(p / ROW);
    for (let row = rh; row >= 0 && row > rh - 30; row--) {
      const i = row & 63, top = HEAD - p + ROW * row, x0 = s.xo[i];
      rect(b, x0 + SPR, top + 2, 2, 2);
      for (let k = 0; k < 5; k++) if ((s.rows[i] >> k) & 1) rect(b, x0 + HX[k], top + 1, 3, 3);
    }
  },
  info: s => `queue ${s.queue.length}`,
};

// stars: the baked column of three, turned by your hands: a key is a frame (5 degrees).
// at rest it creeps a frame a minute, so nothing sits on the same pixels till the screen blanks.
const CREEP = 1200;
let columnFrames = null;
function column() {
  if (columnFrames) return columnFrames;
  const a = window.ANIMS.anims['star-column'];
  return columnFrames = a.frames.map(b64 => {
    const t = atob(b64), bits = new Uint8Array(W * H);
    for (let i = 0; i < W * H; i++) bits[i] = (t.charCodeAt(i >> 3) >> (7 - (i & 7))) & 1;
    return bits;
  });
}
const stars = {
  init(r) { return { r, f: 0, pending: 0, idle: 0 }; },
  key(s) { if (s.pending < 72) s.pending++; },
  step(s) {
    const n = column().length;
    if (s.pending) { s.pending--; s.f = (s.f + 1) % n; s.idle = 0; }
    else if (++s.idle >= CREEP) { s.idle = 0; s.f = (s.f + 1) % n; }
  },
  draw(s, b) { b.set(column()[s.f]); },
  info: s => `frame ${s.f}/${column().length}`,
};

// storm: the rain as a background that never hears you, the lightning over it on your keys.
const storm = {
  init(r) { return { r, every: 8, rain: rain.init(r), sky: lightning.init(r) }; },
  key(s) { s.sky.every = s.every; lightning.key(s.sky); },
  strike(s) { lightning.strike(s.sky); },
  step(s) { rain.step(s.rain); lightning.step(s.sky); },
  draw(s, b) { rain.draw(s.rain, b); lightning.draw(s.sky, b); },
  info: s => `rain, and a strike every ~${s.every} keys`,
};

// blade: for a dark room. the glass stays black, and once in a long while one cut goes through it:
// the stroke sweeps in, flashes, opens into a thin slit, holds with light leaking through, closes, dissolves.
// one cut crosses the desk: both screens are windows on one strip, the left glass, a gap of GAP pixels
// nobody sees, the right glass, and a single straight line runs through all of it, high on one screen
// and low on the other. the central rolls the dice and sends a byte of seed; each half derives the same cut from it.
const BLADE = { every: 30 }, GAP = 12, SPAN = W + GAP + W;
function cutOf(seed) {
  const r = xs(0x9e3779b9 ^ Math.imul(seed, 0x01000193)), lean = r(2), y = -40 + r(40);
  return { lean, y, drop: 150 + r(50) };
}
function cutPath(s) {
  const c = s.cut, x0 = c.lean ? SPAN + 3 : -4, x1 = c.lean ? -4 : SPAN + 3, y0 = c.y, y1 = c.y + c.drop;
  const pts = [], off = s.side ? W + GAP : 0;
  const dx = Math.abs(x1 - x0), sx = x0 < x1 ? 1 : -1, dy = -(y1 - y0);
  let x = x0, y = y0, e = dx + dy;
  for (;;) {
    pts.push(x - off, y);
    if (x === x1 && y === y1) break;
    const e2 = 2 * e;
    if (e2 >= dy) { e += dy; x += sx; }
    if (e2 <= dx) { e += dx; y++; }
  }
  s.pts = pts;
}
// the pilot light: three single-pixel stars, so the glass doesn't read as dead. each sinks a pixel
// every 15-20 s (it reads as still, and no pixel holds long enough to burn), wraps to the top in a new
// column, and goes out for a second now and then. a cut that passes through one puts it out, and it
// comes back somewhere else 5-10 s later.
const STARS = 3, SINK = 300, BLINK = 1200;
function star(s, st) { const r = s.r; st.x = r(W); st.y = r(H); st.per = SINK + r(SINK >> 2); st.k = r(st.per); st.off = 0; st.dead = false; }
const blade = {
  init(r) {
    const s = { r, side: 0, t: -1, go: false, cut: null, pts: [], stars: [] };
    for (let i = 0; i < STARS; i++) { const st = {}; star(s, st); s.stars.push(st); }
    return s;
  },
  key() {},
  cut(s, side, seed) { s.side = side; s.cut = cutOf(seed); cutPath(s); s.go = true; },
  step(s) {
    const r = s.r;
    if (s.go) { s.go = false; s.t = 0; } else if (s.t >= 0 && ++s.t > 23) s.t = -1;
    for (const st of s.stars) {
      if (--st.k <= 0) { st.k = st.per; if (++st.y >= H) { st.y = 0; st.x = r(W); } }
      if (st.off > 0) { if (--st.off === 0 && st.dead) star(s, st); }
      else if (r(BLINK) === 0) st.off = 10 + r(20);
    }
    if (s.t === 2) {
      const p = s.pts;
      for (let i = 0; i < p.length; i += 2)
        for (const st of s.stars)
          if (!st.dead && p[i + 1] === st.y && Math.abs(p[i] - st.x) <= 2) { st.dead = true; st.off = 100 + r(100); }
    }
  },
  // t 0-1 the sweep, 2 the flash, 3 the line, 4-7 the slit opens, 8-11 it holds with light
  // leaking through, 12-16 it closes back to one line, 17-23 the line dissolves.
  draw(s, b) {
    for (const st of s.stars) if (!st.off) put(b, st.x, st.y);
    const t = s.t, r = s.r, p = s.pts, n = p.length >> 1;
    if (t < 0) return;
    if (t <= 3) {
      const to = t === 0 ? (n * 7) >> 4 : n;
      for (let i = 0; i < to; i++) {
        put(b, p[2 * i], p[2 * i + 1]);
        if (t === 2) put(b, p[2 * i] + 1, p[2 * i + 1]);
      }
      return;
    }
    const g = t <= 7 ? (t - 3) * 2 : t <= 11 ? 8 : t <= 16 ? (16 - t) * 2 : 0;
    const fade = t > 16 ? t - 16 : 0, leak = t >= 8 && t <= 11;
    for (let i = 0; i < n; i++) {
      const x = p[2 * i], y = p[2 * i + 1];
      if (x < -6 || x > W + 5 || (fade && r(8) < fade)) continue;
      const w = ((g * 4 * i * (n - i) + ((n * n) >> 1)) / (n * n)) | 0, l = x - (w >> 1);
      put(b, l, y);
      put(b, l + w, y);
      if (leak) for (let k = 1; k < w; k++) if (r(3) === 0) put(b, l + k, y);
    }
  },
  info: s => (s.t >= 0 ? `cutting, t ${s.t}` : `dark · a cut every ~${BLADE.every} keys`) + ` · stars ${s.stars.filter(st => !st.off).length}/${STARS}`,
};

// a sine table, 256 steps a turn, -127..127: the firmware bakes the same one.
const SIN = Int8Array.from({ length: 256 }, (_, i) => Math.round(127 * Math.sin(i * Math.PI / 128)));
const sn = p => SIN[p & 255];
// a cheap distance: the octagon, max + min/2. close enough for rings 32 px wide.
const dist = (dx, dy) => { dx = Math.abs(dx); dy = Math.abs(dy); return dx > dy ? dx + (dy >> 1) : dy + (dx >> 1); };

// topo: a slowly breathing field, plasma made of four sines, drawn as contour lines only, like a map
// of terrain that shifts over minutes. thin lines, full of them, and calm. keys drop stones: a ring
// runs out through the contours and settles.
const TOPO_STEP = 80, RINGS = 6;
const topo = {
  init(r) {
    return { r, ph: [r(4096), r(4096), r(4096), r(4096), r(4096), r(4096)], lv: new Int8Array(W * H), rings: [] };
  },
  key(s) {
    const r = s.r;
    if (s.rings.length >= RINGS) s.rings.shift();
    s.rings.push({ x: r(W), y: 8 + r(H - 16), rad: 0, a: 90 });
  },
  step(s) {
    const p = s.ph;
    p[0] += 3; p[1] += 2; p[2] += 5; p[3] += 1; p[4] += 2; p[5] += 3;
    for (const g of s.rings) { g.rad += 2; g.a -= 3; }
    s.rings = s.rings.filter(g => g.a > 0);
  },
  draw(s, b) {
    const p = s.ph, lv = s.lv;
    const cx = 16 + (sn(p[4] >> 4) * 24 >> 7), cy = 64 + (sn(p[5] >> 4) * 60 >> 7);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let f = sn((x * 3 + y + (p[0] >> 4))) + sn((y * 2 + (p[1] >> 4))) +
        sn((x * 4 - y * 2 + (p[2] >> 4))) + sn((dist(x - cx, y - cy) * 3 + (p[3] >> 4)));
      for (const g of s.rings) {
        const d = Math.abs(dist(x - g.x, y - g.y) - g.rad);
        if (d < 6) f += (g.a * (6 - d)) / 6 | 0;
      }
      lv[y * W + x] = (f + 1024) / TOPO_STEP | 0;
    }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const v = lv[y * W + x];
      if ((x < W - 1 && lv[y * W + x + 1] !== v) || (y < H - 1 && lv[(y + 1) * W + x] !== v)) put(b, x, y);
    }
  },
  info: s => `rings ${s.rings.length}`,
};

// aurora: a curtain of rays hanging down the strip. each column is a ray standing on a wavy hem,
// tall where the curtain is bright and missing where it's dark, solid at the hem and thinning upward
// in dashes, dithered along the ray only. the hem sits low, 15-30 px off the bottom, and wanders a
// little over minutes. keys make a ray flare. the firmware dims the panel while it's on.
const DASH = [0, 4, 2, 6, 1, 5, 3, 7];
const aurora = {
  init(r) { return { r, ph: [r(4096), r(4096), r(4096), r(4096), r(4096)], flares: [] }; },
  key(s) {
    const r = s.r;
    if (s.flares.length >= 6) s.flares.shift();
    s.flares.push({ x: r(W), a: 120 });
  },
  step(s) {
    const p = s.ph;
    p[0] += 5; p[1] -= 3; p[2] += 2; p[3] += 1; p[4] += 9;
    for (const f of s.flares) f.a -= 4;
    s.flares = s.flares.filter(f => f.a > 0);
  },
  draw(s, b) {
    const p = s.ph, base = 106 + (sn(p[3] >> 5) * 10 >> 7);
    for (let x = 0; x < W; x++) {
      let ray = sn(x * 53 + (p[0] >> 3)) + sn(x * 29 + (p[1] >> 3)) + (sn(x * 9 + (p[4] >> 4)) >> 1) - 60;
      for (const f of s.flares) { const d = Math.abs(x - f.x); if (d < 6) ray += (f.a * (6 - d)) / 6 | 0; }
      if (ray <= 0) continue;
      const len = Math.min(ray >> 1, 100), hem = base + (sn(x * 5 + (p[2] >> 3)) * 10 >> 7);
      for (let k = 0; k < len; k++) {
        const y = hem - k;
        if ((len - k) * 8 > DASH[(y + x * 3) & 7] * len) put(b, x, y);
      }
    }
  },
  info: s => `flares ${s.flares.length}`,
};

// flight: a wireframe corridor in the screen's own proportions, frames born far off and flying past
// the edges, joined at the corners into rails. the corridor bends: its axis is a slow curve, so the
// vanishing point drifts and you feel the turns. forever forward; keys open the throttle.
const FRAMES = 8, GAPZ = 40, NEAR = 24, FOCAL = 64, TINY = 4;
const flight = {
  init(r) { return { r, d: r(1 << 16), boost: 0, ph: [r(256), r(256)] }; },
  key(s) { s.boost = Math.min(s.boost + 10, 96); },
  step(s) { s.boost -= (s.boost + 15) >> 4; s.d += 16 + s.boost; },
  draw(s, b) {
    const d = s.d >> 4, cam = d, ax = q => sn((q >> 3) + s.ph[0]) * 40, ay = q => sn((q * 3 >> 4) + s.ph[1]) * 90;
    const cx0 = ax(cam), cy0 = ay(cam);
    let prev = null;
    const first = Math.floor(d / GAPZ) + 1;
    for (let i = FRAMES - 1; i >= 0; i--) {
      const at = (first + i) * GAPZ, z = at - d + NEAR;
      const sc = (FOCAL << 8) / z | 0;
      const ox = W / 2 + (((ax(at) - cx0) * sc) >> 15), oy = H / 2 + (((ay(at) - cy0) * sc) >> 15);
      const hw = (W / 2 * sc) >> 8, hh = (H / 2 * sc) >> 8;
      if (hw < TINY) { prev = null; continue; }
      const far = hw < 8;
      const keep = far ? (() => { let n = 0; return () => (n++ & 1) === 0; })() : null;
      const c = [[ox - hw, oy - hh], [ox + hw, oy - hh], [ox + hw, oy + hh], [ox - hw, oy + hh]];
      for (let k = 0; k < 4; k++) line(b, c[k][0], c[k][1], c[(k + 1) & 3][0], c[(k + 1) & 3][1], keep);
      if (prev) for (let k = 0; k < 4; k++) line(b, prev[k][0], prev[k][1], c[k][0], c[k][1], keep);
      prev = c;
    }
  },
  info: s => `speed ${(1 + s.boost / 16).toFixed(1)}×`,
};

// tesseract: a 4d cube turning only through the fourth dimension, mostly in the vertical plane (yw), a
// little in zw, seen from a fixed tilt; no ordinary spin, so the inner cube visibly swells out through
// the top and bottom and the outer one sinks inside, projected 4d to 3d to 2d, so it keeps turning
// itself inside out. big: about a quarter of it hangs off the glass. it floats slowly up and down the
// strip so it never sits on the same pixels; keys spin it faster for a moment.
const TV = [], TE = [];
for (let i = 0; i < 16; i++) TV.push([i & 1 ? 64 : -64, i & 2 ? 64 : -64, i & 4 ? 64 : -64, i & 8 ? 64 : -64]);
for (let i = 0; i < 16; i++) for (let k = 0; k < 4; k++) if (!(i & (1 << k))) TE.push([i, i | (1 << k)]);
const TSIZE = 18, TILT_X = 20, TILT_Y = 24;
const rot = (v, i, j, a) => { const c = sn(a + 64), sv = sn(a), x = v[i], y = v[j]; v[i] = (x * c - y * sv) / 127 | 0; v[j] = (x * sv + y * c) / 127 | 0; };
const tesseract = {
  init(r) { return { r, a: r(4096), b: r(4096), c: r(4096), bob: r(4096), boost: 0 }; },
  key(s) { s.boost = Math.min(s.boost + 8, 64); },
  step(s) {
    s.boost -= (s.boost + 15) >> 4;
    const v = 16 + s.boost;
    s.a += (v * 5) >> 4; s.c += v >> 4; s.bob += 1;
  },
  draw(s, b) {
    const cy = H / 2 + (sn(s.bob >> 5) * 34 >> 7), P = [];
    for (const t of TV) {
      const v = t.slice();
      rot(v, 1, 3, s.a >> 4); rot(v, 2, 3, s.c >> 4); rot(v, 0, 2, TILT_Y); rot(v, 1, 2, TILT_X);
      const k4 = (256 << 8) / (256 - v[3]) | 0;
      const x = (v[0] * k4) >> 8, y = (v[1] * k4) >> 8, z = (v[2] * k4) >> 8;
      const k3 = (384 << 8) / (384 - z) | 0;
      P.push([W / 2 + ((x * k3 * TSIZE) >> 14), cy + ((y * k3 * TSIZE) >> 14)]);
    }
    for (const [i, j] of TE) line(b, P[i][0], P[i][1], P[j][0], P[j][1]);
  },
  info: s => `spin ${(1 + s.boost / 16).toFixed(1)}×`,
};

window.LIVE = { storm, blade, aurora, flight, tesseract, topo, wire, stars, lightning, rain };
window.BLADE = BLADE;
window.LIVE_TICK = TICK;
window.LIVE_XS = xs;
})();
