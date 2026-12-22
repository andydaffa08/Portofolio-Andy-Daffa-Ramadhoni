(function () {
  'use strict';

  /* ---------- Konstanta dunia ---------- */
  const W = 1920, H = 1280;
  const BOUNDS = { x0: 100, x1: W - 100, y0: 130, y1: H - 90 };

  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function seeded(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shade(hex, amt) {
    const n = parseInt(hex.slice(1), 16);
    const r = clamp((n >> 16) + amt, 0, 255);
    const g = clamp(((n >> 8) & 255) + amt, 0, 255);
    const b = clamp((n & 255) + amt, 0, 255);
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }

  /* ---------- Primitif pixel-perfect (tanpa anti-aliasing) ---------- */
  function pixelate(c) {
    const fr = c.fillRect.bind(c);
    c.fillRect = function (x, y, w, h) {
      const x0 = Math.round(x), y0 = Math.round(y), x1 = Math.round(x + w), y1 = Math.round(y + h);
      if (x1 > x0 && y1 > y0) fr(x0, y0, x1 - x0, y1 - y0);
    };
    return c;
  }
  function ell(c, x, y, rx, ry, fill) {
    if (rx <= 0 || ry <= 0) return;
    c.fillStyle = fill;
    const y0 = Math.floor(y - ry), y1 = Math.ceil(y + ry);
    for (let yy = y0; yy < y1; yy++) {
      const dy = (yy + 0.5 - y) / ry;
      if (dy < -1 || dy > 1) continue;
      const hw = rx * Math.sqrt(1 - dy * dy);
      c.fillRect(x - hw, yy, hw * 2, 1);
    }
  }
  function poly(c, pts, fill) {
    c.fillStyle = fill;
    let minY = Infinity, maxY = -Infinity;
    pts.forEach(function (p) { minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]); });
    for (let y = Math.floor(minY); y < Math.ceil(maxY); y++) {
      const sy = y + 0.5, xs = [];
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length];
        if ((a[1] <= sy && b[1] > sy) || (b[1] <= sy && a[1] > sy)) xs.push(a[0] + (sy - a[1]) / (b[1] - a[1]) * (b[0] - a[0]));
      }
      xs.sort(function (p, q) { return p - q; });
      for (let i = 0; i + 1 < xs.length; i += 2) c.fillRect(xs[i], y, xs[i + 1] - xs[i], 1);
    }
  }
  function frameRect(c, x, y, w, h, col) {
    c.fillStyle = col;
    c.fillRect(x, y, w, 1); c.fillRect(x, y + h - 1, w, 1); c.fillRect(x, y, 1, h); c.fillRect(x + w - 1, y, 1, h);
  }
  function bitmap(c, x, y, rows, col) {
    c.fillStyle = col;
    rows.forEach(function (row, j) { for (let i = 0; i < row.length; i++) if (row[i] === '#') c.fillRect(x + i, y + j, 1, 1); });
  }
  const STAR = ['..#..', '.###.', '#####', '.###.', '.#.#.'];

  /* ---------- Data bangunan ---------- */
  const PLACES = [
    { id: 'about', emoji: '🏠', title: 'Tentang Saya', name: 'TENTANG SAYA', mini: 'Tentang Saya',
      x: 260, y: 190, w: 220, h: 170, wall: '#f1e3c6', roof: '#b5482f', trim: '#7a2e1d', wins: [24, 162], kind: 'house' },
    { id: 'skills', emoji: '🔧', title: 'Skill & Alat', name: 'SKILL & ALAT', mini: 'Skill & Alat',
      x: 850, y: 110, w: 220, h: 170, wall: '#cdb892', roof: '#4b5a8a', trim: '#2f3a5c', wins: [24, 162], kind: 'workshop' },
    { id: 'portfolio', emoji: '🖼️', title: 'Galeri Project', name: 'GALERI PROJECT', mini: 'Galeri Project',
      x: 1400, y: 170, w: 300, h: 190, wall: '#efe9f7', roof: '#6d28d9', trim: '#43178f', wins: [22, 70, 196, 244], kind: 'gallery' },
    { id: 'experience', emoji: '🏥', title: 'Pengalaman Kerja', name: 'PENGALAMAN', mini: 'Pengalaman',
      x: 300, y: 830, w: 260, h: 190, wall: '#f5f7fa', roof: '#2f9bb0', trim: '#1d6a7a', wins: [24, 70, 156, 202], kind: 'clinic' },
    { id: 'contact', emoji: '📮', title: 'Hubungi Saya', name: 'HUBUNGI SAYA', mini: 'Hubungi Saya',
      x: 1360, y: 830, w: 260, h: 190, wall: '#f3d9a4', roof: '#e8761a', trim: '#9a4a0c', wins: [30, 196], kind: 'post' }
  ];
  PLACES.forEach(function (p) { p.doorX = p.x + p.w / 2; p.doorY = p.y + p.h; });
  const placeById = {};
  PLACES.forEach(function (p) { placeById[p.id] = p; });

  /* ---------- Jalan & area ---------- */
  const ROADS = [
    [190, 610, 1540, 60], [190, 610, 60, 500], [1670, 610, 60, 500], [190, 1050, 1540, 60],
    [930, 280, 60, 830], [340, 360, 60, 250], [1520, 360, 60, 250], [400, 1010, 60, 50], [1460, 1010, 60, 50]
  ];
  const PLAZA = [880, 560, 160, 150];
  const POND = { cx: 700, cy: 800, rx: 104, ry: 64 };
  const FIELD = [1100, 720, 200, 180];
  const FOUNTAIN = { x: 960, y: 640 };

  /* ---------- Penghalang ---------- */
  const solids = [];
  PLACES.forEach(function (p) { solids.push([p.x + 2, p.y + 34, p.w - 4, p.h - 34]); });
  solids.push([FOUNTAIN.x - 32, FOUNTAIN.y - 8, 64, 34]);
  solids.push([FIELD[0] - 10, FIELD[1] - 10, FIELD[2] + 20, FIELD[3] + 20]);
  solids.push([placeById.skills.x - 52, placeById.skills.y + placeById.skills.h - 36, 36, 36]);
  solids.push([placeById.contact.x + placeById.contact.w + 14, placeById.contact.y + placeById.contact.h - 46, 26, 40]);
  solids.push([862, 722, 10, 8]);

  /* ---------- Pohon ---------- */
  const trees = [];
  (function genTrees() {
    const r = seeded(42);
    const avoid = [];
    ROADS.forEach(function (a) { avoid.push([a[0] - 34, a[1] - 34, a[2] + 68, a[3] + 68]); });
    PLACES.forEach(function (p) { avoid.push([p.x - 70, p.y - 80, p.w + 140, p.h + 140]); });
    avoid.push([PLAZA[0] - 20, PLAZA[1] - 20, PLAZA[2] + 40, PLAZA[3] + 40]);
    avoid.push([FIELD[0] - 40, FIELD[1] - 40, FIELD[2] + 80, FIELD[3] + 80]);
    avoid.push([POND.cx - 150, POND.cy - 110, 300, 220]);
    function free(x, y) {
      for (let i = 0; i < avoid.length; i++) {
        const a = avoid[i];
        if (x > a[0] && x < a[0] + a[2] && y > a[1] && y < a[1] + a[3]) return false;
      }
      return true;
    }
    function add(x, y) {
      const k = r(), s = r();
      trees.push({ x: Math.round(x), y: Math.round(y), si: s < 0.33 ? 0 : (s < 0.7 ? 1 : 2), kind: k < 0.6 ? 0 : (k < 0.85 ? 1 : 2) });
    }
    [64, 112, H - 70, H - 26].forEach(function (y, ri) {
      for (let x = 20 + (ri % 2) * 26; x < W; x += 52) {
        const px = x + (r() - 0.5) * 14, py = y + (r() - 0.5) * 8;
        if (free(px, py)) add(px, py);
      }
    });
    [26, 78, W - 78, W - 26].forEach(function (x, ci) {
      for (let y = 160 + (ci % 2) * 26; y < H - 80; y += 52) {
        const px = x + (r() - 0.5) * 8, py = y + (r() - 0.5) * 14;
        if (free(px, py)) add(px, py);
      }
    });
    let tries = 0;
    while (tries++ < 600 && trees.length < 330) {
      const x = 130 + r() * (W - 260), y = 170 + r() * (H - 300);
      if (!free(x, y)) continue;
      let ok = true;
      for (let i = 0; i < trees.length; i++) {
        if (Math.abs(trees[i].x - x) < 70 && Math.abs(trees[i].y - y) < 50) { ok = false; break; }
      }
      if (ok && r() < 0.5) add(x, y);
    }
    trees.forEach(function (t) { solids.push([t.x - 7, t.y - 9, 14, 9]); });
  })();

  const lamps = [[560, 600], [760, 600], [1160, 600], [1360, 600], [920, 440], [920, 880], [1000, 440], [1000, 880], [560, 1040], [1360, 1040]];

  /* ---------- Sprite pohon (di-cache) ---------- */
  const TREE_S = [0.9, 1.05, 1.2];
  const treeSprites = {};
  function paintTree(g, x, y, s, kind) {
    ell(g, x, y - 1, 17 * s, 5 * s, 'rgba(0,0,0,.25)');
    g.fillStyle = '#2e1b0d'; g.fillRect(x - 5 * s, y - 25 * s, 10 * s, 26 * s);
    g.fillStyle = '#6b4423'; g.fillRect(x - 4 * s, y - 25 * s, 8 * s, 24 * s);
    g.fillStyle = '#8a5a32'; g.fillRect(x - 4 * s, y - 25 * s, 3 * s, 24 * s);
    const cx = x, cy = y - 46 * s;
    if (kind === 1) {
      const cols = ['#2a6f3b', '#348545', '#3f9a52'];
      for (let i = 0; i < 3; i++) {
        const baseY = cy + 26 * s - i * 15 * s, hw = (27 - i * 7) * s, apex = baseY - 24 * s;
        poly(g, [[cx - hw - 2, baseY + 2], [cx, apex - 3], [cx + hw + 2, baseY + 2]], '#143a22');
        poly(g, [[cx - hw, baseY], [cx, apex], [cx + hw, baseY]], cols[i]);
        poly(g, [[cx - hw, baseY], [cx, apex], [cx - hw * 0.35, baseY]], 'rgba(255,255,255,.12)');
      }
    } else {
      const sak = kind === 2;
      const out = sak ? '#8a2f50' : '#1b4a21', dark = sak ? '#d9628a' : '#2f7d32', mid = sak ? '#f08cac' : '#3f9a3c', lite = sak ? '#ffc0d4' : '#5cbd4f';
      const blobs = [[2, 8, 27, 21, dark], [-3, 2, 24, 20, mid], [12, 1, 15, 14, mid], [-9, -7, 13, 10, lite]];
      blobs.forEach(function (b) { ell(g, cx + b[0] * s, cy + b[1] * s, b[2] * s + 1.6, b[3] * s + 1.6, out); });
      blobs.forEach(function (b) { ell(g, cx + b[0] * s, cy + b[1] * s, b[2] * s, b[3] * s, b[4]); });
      g.fillStyle = dark; g.fillRect(cx - 14 * s, cy + 14 * s, 3, 2); g.fillRect(cx + 8 * s, cy + 18 * s, 3, 2);
    }
  }
  function getTreeSprite(kind, si) {
    const key = kind + '_' + si;
    if (treeSprites[key]) return treeSprites[key];
    const s = TREE_S[si];
    const w = Math.ceil(68 * s), h = Math.ceil(84 * s);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = pixelate(c.getContext('2d'));
    const ox = Math.floor(w / 2), oy = h - 4;
    paintTree(g, ox, oy, s, kind);
    return (treeSprites[key] = { c: c, ox: ox, oy: oy });
  }

  /* ---------- Layer statis ---------- */
  const staticCanvas = document.createElement('canvas');
  const miniCache = document.createElement('canvas');
  miniCache.width = 150; miniCache.height = 100;

  function buildStatic() {
    staticCanvas.width = W; staticCanvas.height = H;
    const g = pixelate(staticCanvas.getContext('2d'));
    const r = seeded(7);

    // rumput (ubin 8px + dither)
    const greens = ['#62ae4c', '#5fab49', '#67b550', '#5aa546'];
    for (let ty = 0; ty < H / 8; ty++) {
      for (let tx = 0; tx < W / 8; tx++) {
        const v = r();
        g.fillStyle = v < 0.68 ? greens[0] : greens[1 + Math.floor(r() * 3)];
        g.fillRect(tx * 8, ty * 8, 8, 8);
      }
    }
    for (let i = 0; i < 1300; i++) {
      const x = Math.floor(r() * W), y = Math.floor(r() * H);
      g.fillStyle = '#4a9a3a';
      g.fillRect(x, y + 1, 1, 3); g.fillRect(x + 2, y, 1, 4); g.fillRect(x + 4, y + 2, 1, 2);
    }
    const petals = ['#ffffff', '#ffd54a', '#ff8fb1', '#c9a4ff', '#ff7b6b'];
    for (let i = 0; i < 340; i++) {
      const x = Math.floor(r() * W), y = Math.floor(r() * H);
      const c = petals[Math.floor(r() * petals.length)];
      g.fillStyle = '#3c8a31'; g.fillRect(x + 1, y + 2, 1, 4);
      g.fillStyle = c; g.fillRect(x, y, 3, 3);
      g.fillStyle = '#ffeb7a'; g.fillRect(x + 1, y + 1, 1, 1);
    }

    // jalan tanah
    ROADS.forEach(function (a) { g.fillStyle = '#7d6035'; g.fillRect(a[0] - 4, a[1] - 4, a[2] + 8, a[3] + 8); });
    ROADS.forEach(function (a) { g.fillStyle = '#b08d57'; g.fillRect(a[0] - 2, a[1] - 2, a[2] + 4, a[3] + 4); });
    ROADS.forEach(function (a) { g.fillStyle = '#dcc08d'; g.fillRect(a[0], a[1], a[2], a[3]); });
    ROADS.forEach(function (a) {
      const n = Math.floor(a[2] * a[3] / 200);
      for (let i = 0; i < n; i++) {
        g.fillStyle = r() < 0.5 ? '#c9a975' : '#ecd9ae';
        g.fillRect(a[0] + r() * (a[2] - 4), a[1] + r() * (a[3] - 4), 2 + r() * 2, 2);
      }
    });

    // alun-alun
    g.fillStyle = '#4e4e5c'; g.fillRect(PLAZA[0] - 4, PLAZA[1] - 4, PLAZA[2] + 8, PLAZA[3] + 8);
    for (let yy = 0; yy < PLAZA[3]; yy += 18) {
      for (let xx = 0; xx < PLAZA[2]; xx += 20) {
        g.fillStyle = ((xx / 20 + yy / 18) % 2 === 0) ? '#bdbdca' : '#adadbb';
        g.fillRect(PLAZA[0] + xx, PLAZA[1] + yy, Math.min(19, PLAZA[2] - xx), Math.min(17, PLAZA[3] - yy));
      }
    }

    // kolam
    ell(g, POND.cx, POND.cy + 4, POND.rx + 22, POND.ry + 20, '#8d7a4a');
    ell(g, POND.cx, POND.cy + 4, POND.rx + 19, POND.ry + 17, '#c9b27a');
    ell(g, POND.cx, POND.cy + 4, POND.rx + 14, POND.ry + 12, '#e6d3a0');
    ell(g, POND.cx, POND.cy, POND.rx + 5, POND.ry + 5, '#1f5f93');
    ell(g, POND.cx, POND.cy, POND.rx + 2, POND.ry + 2, '#2f86c0');
    ell(g, POND.cx, POND.cy, POND.rx, POND.ry, '#47a8e0');
    ell(g, POND.cx - 14, POND.cy - 10, POND.rx - 26, POND.ry - 20, '#5bb8ee');
    [[-50, 12], [30, 24], [60, -16]].forEach(function (p) {
      ell(g, POND.cx + p[0], POND.cy + p[1], 13, 8, '#2a6b32');
      ell(g, POND.cx + p[0], POND.cy + p[1], 11, 6, '#3f9f4a');
      ell(g, POND.cx + p[0] - 2, POND.cy + p[1] - 1, 4, 3, '#ff8fb1');
    });
    [[-124, 30], [118, -24], [-96, -52]].forEach(function (p) {
      ell(g, POND.cx + p[0], POND.cy + p[1], 15, 10, '#4e4e5a');
      ell(g, POND.cx + p[0], POND.cy + p[1], 13, 8, '#8e8e9a');
      ell(g, POND.cx + p[0] - 3, POND.cy + p[1] - 3, 6, 3, '#b4b4c0');
    });
    for (let i = 0; i < 12; i++) {
      const a = r() * Math.PI * 2;
      const x = POND.cx + Math.cos(a) * (POND.rx + 10), y = POND.cy + Math.sin(a) * (POND.ry + 8);
      g.fillStyle = '#4c8f35';
      g.fillRect(x, y - 14, 2, 14); g.fillRect(x + 4, y - 10, 2, 10); g.fillRect(x - 3, y - 9, 2, 9);
      g.fillStyle = '#7a5230'; g.fillRect(x - 1, y - 18, 4, 5);
    }

    // kebun
    g.fillStyle = '#3a2512'; g.fillRect(FIELD[0] - 7, FIELD[1] - 7, FIELD[2] + 14, FIELD[3] + 14);
    g.fillStyle = '#5a3a1f'; g.fillRect(FIELD[0] - 5, FIELD[1] - 5, FIELD[2] + 10, FIELD[3] + 10);
    g.fillStyle = '#7a5230'; g.fillRect(FIELD[0], FIELD[1], FIELD[2], FIELD[3]);
    for (let yy = 10; yy < FIELD[3] - 6; yy += 22) {
      g.fillStyle = '#684327'; g.fillRect(FIELD[0] + 4, FIELD[1] + yy, FIELD[2] - 8, 10);
      for (let xx = 10; xx < FIELD[2] - 10; xx += 20) {
        g.fillStyle = '#3f9a3c'; g.fillRect(FIELD[0] + xx, FIELD[1] + yy - 6, 5, 9);
        g.fillStyle = '#62c155'; g.fillRect(FIELD[0] + xx - 3, FIELD[1] + yy - 3, 4, 5);
        g.fillRect(FIELD[0] + xx + 4, FIELD[1] + yy - 4, 4, 5);
        if ((xx / 20 + yy / 22) % 3 === 0) { g.fillStyle = '#ff7b6b'; g.fillRect(FIELD[0] + xx + 1, FIELD[1] + yy - 8, 4, 4); }
      }
    }
    for (let xx = FIELD[0] - 10; xx <= FIELD[0] + FIELD[2] + 6; xx += 20) {
      g.fillStyle = '#6a4a1c'; g.fillRect(xx - 1, FIELD[1] - 13, 7, 16); g.fillRect(xx - 1, FIELD[1] + FIELD[3] - 3, 7, 16);
      g.fillStyle = '#c9954a'; g.fillRect(xx, FIELD[1] - 12, 5, 14); g.fillRect(xx, FIELD[1] + FIELD[3] - 2, 5, 14);
    }
    for (let yy = FIELD[1] - 10; yy <= FIELD[1] + FIELD[3] + 4; yy += 20) {
      g.fillStyle = '#6a4a1c'; g.fillRect(FIELD[0] - 13, yy - 1, 16, 7); g.fillRect(FIELD[0] + FIELD[2] - 3, yy - 1, 16, 7);
      g.fillStyle = '#c9954a'; g.fillRect(FIELD[0] - 12, yy, 14, 5); g.fillRect(FIELD[0] + FIELD[2] - 2, yy, 14, 5);
    }
    g.fillStyle = '#a97a35';
    g.fillRect(FIELD[0] - 12, FIELD[1] - 6, FIELD[2] + 24, 3);
    g.fillRect(FIELD[0] - 12, FIELD[1] + FIELD[3] + 4, FIELD[2] + 24, 3);

    buildMini();
  }

  function buildMini() {
    const m = miniCache.getContext('2d');
    const mw = miniCache.width, mh = miniCache.height;
    const k = mw / W;
    m.fillStyle = '#4d9a3e'; m.fillRect(0, 0, mw, mh);
    m.fillStyle = '#dcc08d';
    ROADS.forEach(function (a) { m.fillRect(a[0] * k, a[1] * k, Math.max(2, a[2] * k), Math.max(2, a[3] * k)); });
    m.fillStyle = '#bdbdca'; m.fillRect(PLAZA[0] * k, PLAZA[1] * k, PLAZA[2] * k, PLAZA[3] * k);
    m.fillStyle = '#47a8e0'; m.fillRect((POND.cx - POND.rx) * k, (POND.cy - POND.ry) * k, POND.rx * 2 * k, POND.ry * 2 * k);
    m.fillStyle = '#7a5230'; m.fillRect(FIELD[0] * k, FIELD[1] * k, FIELD[2] * k, FIELD[3] * k);
    m.fillStyle = '#2f7d32';
    trees.forEach(function (t) { m.fillRect(Math.round(t.x * k) - 1, Math.round(t.y * k) - 2, 2, 2); });
    PLACES.forEach(function (p) {
      m.fillStyle = p.roof; m.fillRect(Math.round(p.x * k), Math.round(p.y * k), Math.round(p.w * k), Math.round(p.h * k));
      m.strokeStyle = 'rgba(0,0,0,.7)'; m.strokeRect(Math.round(p.x * k) + .5, Math.round(p.y * k) + .5, Math.round(p.w * k), Math.round(p.h * k));
    });
    // label nama tempat
    m.font = '700 8px Inter, sans-serif'; m.textAlign = 'center'; m.textBaseline = 'middle';
    m.lineJoin = 'round'; m.lineWidth = 3;
    PLACES.forEach(function (p) {
      const tw = m.measureText(p.mini).width;
      const lx = clamp(Math.round((p.x + p.w / 2) * k), tw / 2 + 2, mw - tw / 2 - 2);
      const ly = Math.round((p.y + p.h) * k) + 8;
      m.strokeStyle = '#14101f'; m.strokeText(p.mini, lx, ly);
      m.fillStyle = '#fff'; m.fillText(p.mini, lx, ly);
    });
  }

  /* ---------- Canvas: buffer rendah → layar ---------- */
  const canvas = $('#game');
  const screen = canvas.getContext('2d', { alpha: false });
  const buf = document.createElement('canvas');
  const ctx = pixelate(buf.getContext('2d'));
  const mini = $('#minimap');
  const mctx = mini.getContext('2d');
  let vw = 0, vh = 0, bw = 320, bh = 240, k = 2;
  const cam = { x: 0, y: 0 };

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    vw = window.innerWidth; vh = window.innerHeight;
    canvas.width = Math.round(vw * dpr); canvas.height = Math.round(vh * dpr);
    const target = vw < 700 ? 300 : 560;           // lebar pandang (unit dunia)
    k = Math.max(2, Math.round(canvas.width / target));
    while (k > 2 && canvas.height / k < 260) k--;  // jaga tinggi pandang minimal
    bw = Math.ceil(canvas.width / k); bh = Math.ceil(canvas.height / k);
    buf.width = bw; buf.height = bh;
    sizeMini();
  }
  // ukuran peta mini mengikuti CSS agar teks label tetap tajam
  function sizeMini() {
    const mw = mini.clientWidth || 192;
    const mh = Math.round(mw * H / W);
    if (mini.width !== mw || mini.height !== mh) {
      mini.width = mw; mini.height = mh;
      miniCache.width = mw; miniCache.height = mh;
      buildMini();
    }
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', function () { setTimeout(resize, 200); });
  document.addEventListener('gesturestart', function (e) { e.preventDefault(); });

  /* ---------- State ---------- */
  const state = { started: false, panel: null, near: null, visited: {}, lb: false, allDone: false };
  const player = { x: 960, y: 745, dir: 'down', moving: false, anim: 0, dust: 0 };
  const keys = {};
  const joy = { x: 0, y: 0, active: false, id: null };
  const dust = [];
  function canMove() { return state.started && !state.panel && !state.lb; }

  function blocked(x, y) {
    if (x < BOUNDS.x0 || x > BOUNDS.x1 || y < BOUNDS.y0 || y > BOUNDS.y1) return true;
    const rx = x - 7, ry = y - 6, rw = 14, rh = 8;
    for (let i = 0; i < solids.length; i++) {
      const s = solids[i];
      if (rx < s[0] + s[2] && rx + rw > s[0] && ry < s[1] + s[3] && ry + rh > s[1]) return true;
    }
    const dx = (x - POND.cx) / (POND.rx - 4), dy = (y - POND.cy) / (POND.ry - 4);
    return dx * dx + dy * dy < 1;
  }

  /* ---------- Input ---------- */
  const KEYMAP = {
    ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
    ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ShiftLeft: 'shift', ShiftRight: 'shift'
  };
  window.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'Escape') {
      if (state.lb) return;
      if (!$('#menu').hidden) { toggleMenu(false); return; }
      if (state.panel) closePanel();
      return;
    }
    if (!state.started) {
      if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); startGame(); }
      return;
    }
    if (!canMove()) return;
    const kk = KEYMAP[e.code];
    if (kk) { keys[kk] = true; e.preventDefault(); return; }
    if ((e.code === 'KeyE' || e.code === 'Enter' || e.code === 'Space') && state.near) {
      e.preventDefault(); openPanel(state.near.id);
    }
  });
  window.addEventListener('keyup', function (e) { const kk = KEYMAP[e.code]; if (kk) keys[kk] = false; });
  window.addEventListener('blur', function () { for (const kk in keys) keys[kk] = false; joyReset(); });

  /* Joystick & tombol A (sentuh) */
  const joyEl = $('#joystick'), knob = $('.knob', joyEl), actBtn = $('#actBtn');
  function joyMove(e) {
    const r = joyEl.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    let dx = (e.clientX - cx) / (r.width / 2), dy = (e.clientY - cy) / (r.height / 2);
    const l = Math.hypot(dx, dy);
    if (l > 1) { dx /= l; dy /= l; }
    joy.x = dx; joy.y = dy;
    knob.style.transform = 'translate(' + dx * 38 + 'px,' + dy * 38 + 'px)';
  }
  function joyReset() { joy.x = joy.y = 0; joy.active = false; knob.style.transform = ''; }
  joyEl.addEventListener('pointerdown', function (e) { e.preventDefault(); joy.active = true; joy.id = e.pointerId; joyEl.setPointerCapture(e.pointerId); joyMove(e); });
  joyEl.addEventListener('pointermove', function (e) { if (joy.active && e.pointerId === joy.id) joyMove(e); });
  joyEl.addEventListener('pointerup', joyReset);
  joyEl.addEventListener('pointercancel', joyReset);
  actBtn.addEventListener('pointerdown', function (e) { e.preventDefault(); if (state.near && canMove()) openPanel(state.near.id); });
  if (('ontouchstart' in window) || navigator.maxTouchPoints > 0) document.body.classList.add('touch');

  /* ---------- Intro, HUD, menu ---------- */
  const intro = $('#intro'), hud = $('#hud'), hint = $('#hint');
  function startGame() {
    if (state.started) return;
    state.started = true;
    intro.classList.add('leaving');
    setTimeout(function () { intro.hidden = true; }, 800);
    hud.classList.remove('hidden');
    hint.classList.remove('hidden');
    joyEl.classList.remove('hidden');
    actBtn.classList.remove('hidden');
    setTimeout(function () { hint.classList.add('hidden'); }, 9000);
  }
  $('#startBtn').addEventListener('click', startGame);

  const menuBtn = $('#menuBtn'), menu = $('#menu');
  function toggleMenu(open) {
    const o = typeof open === 'boolean' ? open : menu.hidden;
    menu.hidden = !o;
    menuBtn.setAttribute('aria-expanded', String(o));
  }
  menuBtn.addEventListener('click', function (e) { e.stopPropagation(); toggleMenu(); });
  document.addEventListener('click', function (e) { if (!menu.hidden && !menu.contains(e.target)) toggleMenu(false); });
  $$('[data-place]', menu).forEach(function (b) {
    b.addEventListener('click', function () {
      const p = placeById[b.getAttribute('data-place')];
      player.x = p.doorX; player.y = p.doorY + 30; player.dir = 'up';
      for (const kk in keys) keys[kk] = false;
      toggleMenu(false);
      openPanel(p.id);
    });
  });

  const starsEl = $('#stars'), progText = $('#progressText');
  function renderProgress() {
    let html = '', n = 0;
    PLACES.forEach(function (p) {
      const on = !!state.visited[p.id];
      if (on) n++;
      html += '<span class="' + (on ? 'on' : '') + '">★</span>';
    });
    starsEl.innerHTML = html;
    progText.textContent = n + '/' + PLACES.length;
    return n;
  }
  renderProgress();

  const toastEl = $('#toast'); let toastT = null;
  function toast(msg, ms) {
    toastEl.textContent = msg; toastEl.hidden = false;
    clearTimeout(toastT);
    toastT = setTimeout(function () { toastEl.hidden = true; }, ms || 3500);
  }

  const promptEl = $('#prompt'), promptText = $('#promptText');
  promptEl.addEventListener('click', function () { if (state.near && canMove()) openPanel(state.near.id); });

  /* ---------- Panel ---------- */
  const overlay = $('#panelOverlay'), panelTitle = $('#panelTitle'), panelClose = $('#panelClose');
  function openPanel(id) {
    const p = placeById[id];
    if (!p) return;
    state.panel = id;
    for (const kk in keys) keys[kk] = false;
    joyReset();
    panelTitle.textContent = p.emoji + ' ' + p.title;
    $$('.place').forEach(function (el) { el.hidden = el.getAttribute('data-place') !== id; });
    $('#panelBody').scrollTop = 0;
    overlay.hidden = false;
    document.body.classList.add('panel-open');
    panelClose.focus({ preventScroll: true });
    if (!state.visited[id]) {
      state.visited[id] = true;
      const n = renderProgress();
      if (n === PLACES.length && !state.allDone) {
        state.allDone = true;
        setTimeout(function () { toast('🎉 Semua lokasi sudah dikunjungi! Terima kasih sudah mampir. Yuk ngobrol lewat Kantor Pos.', 6000); }, 400);
      }
    }
  }
  function closePanel() {
    state.panel = null;
    overlay.hidden = true;
    document.body.classList.remove('panel-open');
  }
  panelClose.addEventListener('click', closePanel);
  overlay.addEventListener('mousedown', function (e) { if (e.target === overlay) closePanel(); });

  /* ---------- Filter galeri & lightbox ---------- */
  const filterBtns = $$('.filter-btn');
  const portfolioItems = $$('.portfolio-item');
  filterBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      filterBtns.forEach(function (b) { b.classList.remove('active'); });
      btn.classList.add('active');
      const f = btn.getAttribute('data-filter');
      portfolioItems.forEach(function (item) {
        item.style.display = (f === 'all' || item.getAttribute('data-filter') === f) ? 'block' : 'none';
      });
    });
  });

  function trackLightbox(lb) {
    lb.on('open', function () { state.lb = true; });
    lb.on('close', function () {
      setTimeout(function () { state.lb = false; }, 50);
      setTimeout(function () { try { lb.destroy(); } catch (err) { /* abaikan */ } }, 600);
    });
  }
  $('.portfolio-grid').addEventListener('click', function (e) {
    const trigger = e.target.closest('.project-trigger');
    if (!trigger) return;
    e.preventDefault();
    if (typeof GLightbox === 'undefined') { window.open(trigger.getAttribute('href'), '_blank'); return; }

    const projectId = trigger.getAttribute('data-project');
    const isVideo = trigger.getAttribute('data-type') === 'video';
    const videoUrl = trigger.getAttribute('href');

    if (isVideo && videoUrl) {
      const lb = GLightbox({
        elements: [{ href: videoUrl, type: 'video', title: trigger.getAttribute('data-title') || '' }],
        autoplayVideos: true, touchNavigation: false, loop: false, keyboardNavigation: false,
        gallery: { enabled: false }, closeOnOutsideClick: true
      });
      trackLightbox(lb);
      lb.open();
      const removeArrows = function () {
        const n = document.querySelector('.glightbox-container .gnext');
        const p = document.querySelector('.glightbox-container .gprev');
        if (n) n.remove(); if (p) p.remove();
      };
      setTimeout(removeArrows, 50); setTimeout(removeArrows, 200);
      lb.on('open', removeArrows);
      return;
    }
    const items = $$('[data-project="' + projectId + '"]');
    const elements = items.map(function (item) {
      return { href: item.getAttribute('href'), type: 'image', title: item.getAttribute('data-title') || '' };
    });
    const lb = GLightbox({ elements: elements, gallery: { enabled: elements.length > 1 }, touchNavigation: true, loop: false, autoplayVideos: false });
    trackLightbox(lb);
    lb.open();
  });

  /* ---------- Ayam & kupu-kupu ---------- */
  const chickens = [];
  (function () {
    const r = seeded(9);
    for (let i = 0; i < 3; i++) chickens.push({ x: 1040 + r() * 260, y: 940 + r() * 70, tx: 0, ty: 0, wait: r() * 2, dir: 1, peck: 0 });
  })();
  const butterflies = [];
  (function () {
    const r = seeded(5);
    const cols = ['#ffd54a', '#ff8fb1', '#c9a4ff', '#7fd8ff'];
    for (let i = 0; i < 7; i++) butterflies.push({ x: 200 + r() * (W - 400), y: 200 + r() * (H - 400), ph: r() * 10, col: cols[i % cols.length], sp: 12 + r() * 14 });
  })();
  function updateChickens(dt) {
    chickens.forEach(function (c) {
      if (c.wait > 0) { c.wait -= dt; c.peck += dt * 6; return; }
      if (!c.tx) { c.tx = 1020 + Math.random() * 300; c.ty = 935 + Math.random() * 85; }
      const dx = c.tx - c.x, dy = c.ty - c.y, d = Math.hypot(dx, dy);
      if (d < 3) { c.tx = 0; c.wait = 1 + Math.random() * 3; return; }
      c.x += dx / d * 26 * dt; c.y += dy / d * 26 * dt; c.dir = dx >= 0 ? 1 : -1;
    });
  }

  /* ---------- Update ---------- */
  function camTarget() {
    const tx = player.x - bw / 2, ty = player.y - 24 - bh / 2;
    return {
      x: bw >= W ? (W - bw) / 2 : clamp(tx, 0, W - bw),
      y: bh >= H ? (H - bh) / 2 : clamp(ty, 0, H - bh)
    };
  }
  function update(dt) {
    let ax = 0, ay = 0;
    if (canMove()) {
      ax = (keys.right ? 1 : 0) - (keys.left ? 1 : 0) + joy.x;
      ay = (keys.down ? 1 : 0) - (keys.up ? 1 : 0) + joy.y;
    }
    const len = Math.hypot(ax, ay);
    if (len > 0.15) {
      if (len > 1) { ax /= len; ay /= len; }
      const sp = (keys.shift ? 250 : 165) * Math.min(1, len);
      const nx = player.x + ax * sp * dt, ny = player.y + ay * sp * dt;
      let moved = false;
      if (!blocked(nx, player.y)) { player.x = nx; moved = true; }
      if (!blocked(player.x, ny)) { player.y = ny; moved = true; }
      player.moving = moved;
      if (Math.abs(ax) > Math.abs(ay)) player.dir = ax > 0 ? 'right' : 'left';
      else player.dir = ay > 0 ? 'down' : 'up';
      player.anim += dt * 9 * (sp / 165);
      player.dust -= dt;
      if (moved && player.dust <= 0) {
        player.dust = keys.shift ? 0.07 : 0.14;
        dust.push({ x: player.x + (Math.random() - 0.5) * 6, y: player.y - 1, life: 0.45 });
      }
    } else player.moving = false;
    for (let i = dust.length - 1; i >= 0; i--) { dust[i].life -= dt; if (dust[i].life <= 0) dust.splice(i, 1); }

    let near = null;
    if (canMove()) {
      for (let i = 0; i < PLACES.length; i++) {
        const p = PLACES[i];
        if (Math.abs(player.x - p.doorX) < 44 && player.y > p.doorY - 2 && player.y < p.doorY + 62) { near = p; break; }
      }
    }
    if (near !== state.near) {
      state.near = near;
      if (near) { promptText.textContent = 'Masuk ' + near.title; promptEl.hidden = false; actBtn.classList.add('ready'); }
      else { promptEl.hidden = true; actBtn.classList.remove('ready'); }
    }
    updateChickens(dt);

    const g = camTarget(), f = Math.min(1, dt * 7);
    cam.x += (g.x - cam.x) * f; cam.y += (g.y - cam.y) * f;
  }

  /* ---------- Gambar: pemain ---------- */
  function drawPlayer() {
    const x = Math.round(player.x), y = Math.round(player.y);
    const dir = player.dir, mv = player.moving;
    const sw = mv ? Math.sin(player.anim * 2) : 0;
    ctx.save();
    ctx.translate(x, y);
    ell(ctx, 0, 0, 10, 4, 'rgba(0,0,0,.3)');
    ctx.translate(0, mv ? (Math.abs(sw) > 0.6 ? -1 : 0) : 0);
    if (dir === 'right') ctx.scale(-1, 1);   // sprite samping dasarnya menghadap kiri
    const side = dir === 'left' || dir === 'right';
    const O = '#1a1226';

    const lL = 10 - (sw > 0.4 ? 3 : 0), rL = 10 - (sw < -0.4 ? 3 : 0);
    if (side) {
      const a = sw > 0 ? 2 : -1, b = sw > 0 ? -2 : 1;
      ctx.fillStyle = O; ctx.fillRect(-5 + a, -lL - 1, 7, lL + 2); ctx.fillRect(-1 + b, -rL - 1, 7, rL + 2);
      ctx.fillStyle = '#243b6b'; ctx.fillRect(-4 + a, -lL, 5, lL - 3); ctx.fillRect(0 + b, -rL, 5, rL - 3);
      ctx.fillStyle = '#e8e3f0'; ctx.fillRect(-4 + a, -3, 7, 3); ctx.fillRect(0 + b, -3, 7, 3);
    } else {
      ctx.fillStyle = O; ctx.fillRect(-6, -lL - 1, 7, lL + 2); ctx.fillRect(0, -rL - 1, 7, rL + 2);
      ctx.fillStyle = '#243b6b'; ctx.fillRect(-5, -lL, 5, lL - 3); ctx.fillRect(1, -rL, 5, rL - 3);
      ctx.fillStyle = '#e8e3f0'; ctx.fillRect(-5, -3, 5, 3); ctx.fillRect(1, -3, 5, 3);
    }
    const shirt = '#7c3aed', shirtD = '#5b21b6';
    ctx.fillStyle = O; ctx.fillRect(-7, -22, 14, 14);
    ctx.fillStyle = shirt; ctx.fillRect(-6, -21, 12, 12);
    ctx.fillStyle = shirtD; ctx.fillRect(-6, -12, 12, 3);
    if (!side) {
      const aL = mv ? Math.round(sw * 2) : 0;
      ctx.fillStyle = O; ctx.fillRect(-10, -22 + aL, 4, 12); ctx.fillRect(6, -22 - aL, 4, 12);
      ctx.fillStyle = shirt; ctx.fillRect(-9, -21 + aL, 3, 9); ctx.fillRect(6, -21 - aL, 3, 9);
      ctx.fillStyle = '#f0c9a0'; ctx.fillRect(-9, -12 + aL, 3, 3); ctx.fillRect(6, -12 - aL, 3, 3);
    } else {
      const aL = mv ? Math.round(sw * 3) : 0;
      ctx.fillStyle = O; ctx.fillRect(-3 + aL, -22, 6, 13);
      ctx.fillStyle = shirtD; ctx.fillRect(-2 + aL, -21, 4, 9);
      ctx.fillStyle = '#f0c9a0'; ctx.fillRect(-2 + aL, -12, 4, 3);
    }
    if (dir === 'up') { ctx.fillStyle = '#f5c542'; ctx.fillRect(-5, -20, 10, 9); ctx.fillStyle = '#c99a1e'; ctx.fillRect(-5, -13, 10, 2); }
    ctx.fillStyle = O; ctx.fillRect(-7, -34, 14, 14);
    ctx.fillStyle = '#f0c9a0'; ctx.fillRect(-6, -31, 12, 11);
    ctx.fillStyle = '#2b2118';
    if (dir === 'up') ctx.fillRect(-6, -33, 12, 13);
    else if (side) {
      ctx.fillRect(-6, -33, 12, 5); ctx.fillRect(1, -33, 5, 13);
      ctx.fillStyle = O; ctx.fillRect(-4, -26, 2, 3);
    } else {
      ctx.fillRect(-6, -33, 12, 5); ctx.fillRect(-6, -33, 3, 9); ctx.fillRect(3, -33, 3, 9);
      ctx.fillStyle = O; ctx.fillRect(-4, -26, 2, 3); ctx.fillRect(2, -26, 2, 3);
      ctx.fillStyle = '#d99c8a'; ctx.fillRect(-2, -22, 4, 1);
    }
    ctx.restore();
  }

  /* ---------- Gambar: bangunan ---------- */
  const pxFont = function (n) { return n + 'px "Press Start 2P", ui-monospace, monospace'; };

  function gear(cx, cy, r, col, time) {
    const ph = Math.floor(time * 2) % 2 ? Math.PI / 8 : 0;
    ctx.fillStyle = col;
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4 + ph;
      ctx.fillRect(cx + Math.cos(a) * (r + 1) - 2, cy + Math.sin(a) * (r + 1) - 2, 4, 4);
    }
    ell(ctx, cx, cy, r, r, col);
    ell(ctx, cx, cy, r * 0.42, r * 0.42, '#4b3a10');
  }
  function smoke(x, y, time, col) {
    for (let i = 0; i < 4; i++) {
      const t = ((time * 0.35 + i / 4) % 1);
      ell(ctx, Math.round(x + Math.sin(t * 5 + i) * 6 + t * 12), Math.round(y - t * 46), 4 + t * 8, 3 + t * 6, 'rgba(' + col + ',' + ((1 - t) * 0.6).toFixed(2) + ')');
    }
  }
  function flowerPot(x, y) {
    ctx.fillStyle = '#7a3c1c'; ctx.fillRect(x - 1, y - 10, 14, 11);
    ctx.fillStyle = '#a85a32'; ctx.fillRect(x, y - 8, 12, 9);
    ctx.fillStyle = '#c47244'; ctx.fillRect(x - 1, y - 10, 14, 3);
    ctx.fillStyle = '#3f9a3c'; ctx.fillRect(x + 5, y - 17, 2, 8); ctx.fillRect(x + 2, y - 15, 3, 3); ctx.fillRect(x + 7, y - 15, 3, 3);
    ctx.fillStyle = '#ff7b9c'; ctx.fillRect(x + 4, y - 21, 5, 5);
    ctx.fillStyle = '#ffe27a'; ctx.fillRect(x + 6, y - 19, 1, 1);
  }
  function crate(x, y, w, h) {
    ctx.fillStyle = '#4a2c0c'; ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
    ctx.fillStyle = '#b5803f'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#7a4f1d'; ctx.fillRect(x, y, w, 3); ctx.fillRect(x, y + h - 3, w, 3); ctx.fillRect(x, y, 3, h); ctx.fillRect(x + w - 3, y, 3, h);
    for (let i = 3; i < Math.min(w, h) - 3; i++) ctx.fillRect(x + i, y + i, 2, 2);
  }

  function drawBuilding(b, time, near) {
    const x = b.x, y = b.y, w = b.w, h = b.h;
    const rh = Math.round(h * 0.45);

    poly(ctx, [[x - 6, y + h], [x + w + 6, y + h], [x + w + 34, y + h + 14], [x + 22, y + h + 14]], 'rgba(0,0,0,.26)');

    // dinding
    ctx.fillStyle = b.wall; ctx.fillRect(x, y + rh - 8, w, h - rh + 8);
    if (b.kind === 'workshop') {
      ctx.fillStyle = 'rgba(80,50,20,.18)';
      for (let xx = x + 12; xx < x + w; xx += 14) ctx.fillRect(xx, y + rh - 8, 2, h - rh + 8);
    }
    if (b.kind === 'house' || b.kind === 'post') {
      ctx.fillStyle = 'rgba(120,70,40,.12)';
      for (let yy = y + rh + 4; yy < y + h - 12; yy += 12) {
        for (let xx = x + ((yy - y) / 12 % 2 ? 0 : 12); xx < x + w; xx += 24) ctx.fillRect(xx, yy, 22, 2);
      }
    }
    ctx.fillStyle = '#9d9588'; ctx.fillRect(x, y + h - 12, w, 12);
    ctx.fillStyle = 'rgba(255,255,255,.2)'; ctx.fillRect(x, y + h - 12, w, 2);
    ctx.fillStyle = 'rgba(0,0,0,.14)'; ctx.fillRect(x, y + rh - 8, 4, h - rh + 8); ctx.fillRect(x + w - 4, y + rh - 8, 4, h - rh + 8);
    frameRect(ctx, x - 1, y + rh - 9, w + 2, h - rh + 10, '#1d1410');

    // atap
    poly(ctx, [[x - 16, y + rh + 1], [x + 17, y - 2], [x + w - 17, y - 2], [x + w + 16, y + rh + 1]], '#1d1410');
    for (let r = 0; r < rh; r++) {
      const t = r / rh, l = x + 18 - 32 * t, rr = x + w - 18 + 32 * t, band = Math.floor(r / 10), inb = r % 10;
      ctx.fillStyle = b.roof; ctx.fillRect(l, y + r, rr - l, 1);
      if (inb < 5) { ctx.fillStyle = band % 2 ? 'rgba(0,0,0,.10)' : 'rgba(255,255,255,.09)'; ctx.fillRect(l, y + r, rr - l, 1); }
      if (inb === 9) { ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.fillRect(l, y + r, rr - l, 1); }
    }
    for (let r = 0; r < rh; r += 10) {
      const t = r / rh, l = x + 18 - 32 * t, rr = x + w - 18 + 32 * t, band = r / 10;
      ctx.fillStyle = 'rgba(0,0,0,.2)';
      for (let cx = x - 14 + (band % 2 ? 10 : 0); cx < x + w + 14; cx += 20) {
        if (cx > l + 1 && cx < rr - 3) ctx.fillRect(cx, y + r, 2, Math.min(10, rh - r));
      }
    }
    ctx.fillStyle = 'rgba(255,255,255,.28)'; ctx.fillRect(x + 18, y, w - 36, 2);
    ctx.fillStyle = b.trim; ctx.fillRect(x - 14, y + rh - 4, w + 28, 6);
    ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.fillRect(x, y + rh + 2, w, 6);

    // jendela / bingkai
    const wy = y + rh + 10;
    b.wins.forEach(function (wx, i) {
      const X = x + wx;
      ctx.fillStyle = '#1d1410'; ctx.fillRect(X - 4, wy - 4, 42, 42);
      ctx.fillStyle = b.trim; ctx.fillRect(X - 3, wy - 3, 40, 40);
      if (b.kind === 'gallery') {
        ctx.fillStyle = ['#7fd8ff', '#ffb36b', '#c9a4ff', '#8ee3b4'][i % 4]; ctx.fillRect(X, wy, 34, 34);
        poly(ctx, [[X, wy + 34], [X, wy + 22], [X + 12, wy + 18], [X + 22, wy + 28], [X + 34, wy + 14], [X + 34, wy + 34]], ['#3f9a3c', '#8a5a9a', '#4b7ad6', '#2f7d6a'][i % 4]);
        ell(ctx, X + 25, wy + 9, 5, 5, '#fff6b0');
      } else {
        const lit = near || (b.kind === 'clinic') || (Math.sin(time * 0.7 + X) > 0.9);
        ctx.fillStyle = lit ? '#ffe9a8' : '#a9d8f2'; ctx.fillRect(X, wy, 34, 34);
        ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.fillRect(X + 3, wy + 3, 5, 14); ctx.fillRect(X + 3, wy + 20, 5, 3);
        ctx.fillStyle = b.trim; ctx.fillRect(X + 15, wy, 4, 34); ctx.fillRect(X, wy + 15, 34, 4);
      }
      ctx.fillStyle = shade(b.trim, 30); ctx.fillRect(X - 5, wy + 36, 44, 4);
    });

    // pintu
    const dw = 38, dh = 60, dx = x + w / 2 - dw / 2, dy = y + h - dh, cxd = x + w / 2;
    ctx.fillStyle = '#1d1410'; ctx.fillRect(dx - 4, dy, dw + 8, dh); ell(ctx, cxd, dy, dw / 2 + 4, dw / 2 + 4, '#1d1410');
    ctx.fillStyle = b.trim; ctx.fillRect(dx - 3, dy, dw + 6, dh); ell(ctx, cxd, dy, dw / 2 + 3, dw / 2 + 3, b.trim);
    ctx.fillStyle = '#6b3f1d'; ctx.fillRect(dx, dy, dw, dh); ell(ctx, cxd, dy, dw / 2, dw / 2, '#6b3f1d');
    ctx.fillStyle = '#85502a'; ctx.fillRect(dx + 4, dy - 4, 13, dh - 8); ctx.fillRect(dx + 21, dy - 4, 13, dh - 8);
    ctx.fillStyle = '#3d210c'; ctx.fillRect(cxd - 1, dy - dw / 2, 2, dh + dw / 2);
    ctx.fillStyle = '#f5c542'; ctx.fillRect(dx + dw - 9, dy + dh / 2 + 4, 4, 4);
    ctx.fillStyle = '#6e6e6e'; ctx.fillRect(dx - 7, y + h - 5, dw + 14, 7);
    ctx.fillStyle = '#a6a6a6'; ctx.fillRect(dx - 7, y + h - 5, dw + 14, 2);
    if (near) ell(ctx, cxd, y + h + 24, 46, 14, 'rgba(255,233,168,' + (0.3 + Math.sin(time * 5) * 0.08).toFixed(2) + ')');

    flowerPot(dx - 26, y + h);
    flowerPot(dx + dw + 14, y + h);

    // ekstra khas
    if (b.kind === 'house') {
      ctx.fillStyle = '#1d1410'; ctx.fillRect(x + w - 69, y - 23, 26, 46);
      ctx.fillStyle = '#8a8a96'; ctx.fillRect(x + w - 66, y - 18, 22, 40);
      ctx.fillStyle = '#6e6e7a'; ctx.fillRect(x + w - 68, y - 22, 26, 6);
      smoke(x + w - 55, y - 24, time, '240,240,245');
    } else if (b.kind === 'workshop') {
      gear(x + w / 2, y + rh / 2 + 2, 15, '#f5c542', time);
      crate(x - 50, y + h - 36, 36, 36);
      crate(x - 44, y + h - 60, 24, 24);
      ctx.fillStyle = '#1d1410'; ctx.fillRect(x + 39, y - 15, 18, 32);
      ctx.fillStyle = '#8a8a96'; ctx.fillRect(x + 40, y - 14, 16, 30);
      smoke(x + 48, y - 18, time + 0.3, '200,200,212');
    } else if (b.kind === 'gallery') {
      const cols = ['#a78bfa', '#fbbf24', '#ffffff', '#fb7185'];
      for (let i = 0; i < 10; i++) {
        const px = x - 6 + i * (w / 9), sway = Math.round(Math.sin(time * 2.2 + i) * 2);
        poly(ctx, [[px - 7, y + rh + 2], [px + 7, y + rh + 2], [px + sway, y + rh + 17]], cols[i % 4]);
      }
      const cx = x + w / 2, cy = y + rh / 2;
      ctx.fillStyle = '#1d1410'; ctx.fillRect(cx - 24, cy - 14, 48, 34);
      ctx.fillStyle = '#fff'; ctx.fillRect(cx - 22, cy - 12, 44, 30);
      ctx.fillStyle = '#6d28d9'; ctx.fillRect(cx - 19, cy - 9, 38, 24);
      ell(ctx, cx + 8, cy - 1, 4, 4, '#fbbf24');
      poly(ctx, [[cx - 19, cy + 15], [cx - 6, cy], [cx + 4, cy + 10], [cx + 19, cy - 2], [cx + 19, cy + 15]], '#a78bfa');
    } else if (b.kind === 'clinic') {
      const cx = x + w / 2, cy = y + rh / 2 + 2;
      ctx.fillStyle = '#1d1410'; ctx.fillRect(cx - 22, cy - 22, 44, 44);
      ctx.fillStyle = '#fff'; ctx.fillRect(cx - 20, cy - 20, 40, 40);
      ctx.fillStyle = '#e53935'; ctx.fillRect(cx - 5, cy - 14, 10, 28); ctx.fillRect(cx - 14, cy - 5, 28, 10);
      ctx.fillStyle = '#d6dde5'; ctx.fillRect(x - 56, y + h - 16, 40, 5); ctx.fillRect(x - 54, y + h - 11, 4, 11); ctx.fillRect(x - 24, y + h - 11, 4, 11);
      ctx.fillStyle = '#8a97a6'; ctx.fillRect(x - 56, y + h - 12, 40, 1);
    } else if (b.kind === 'post') {
      const cx = x + w / 2, cy = y + rh / 2 + 2;
      ctx.fillStyle = '#1d1410'; ctx.fillRect(cx - 24, cy - 16, 48, 34);
      ctx.fillStyle = '#fff'; ctx.fillRect(cx - 22, cy - 14, 44, 30);
      poly(ctx, [[cx - 22, cy - 14], [cx + 22, cy - 14], [cx, cy + 6]], '#dcdcdc');
      poly(ctx, [[cx - 22, cy - 12], [cx + 22, cy - 12], [cx, cy + 4]], '#fff');
      ctx.fillStyle = '#e53935'; ctx.fillRect(cx + 10, cy + 6, 8, 6);
      const mx = x + w + 16, my = y + h - 40;
      ctx.fillStyle = '#1d1410'; ctx.fillRect(mx - 2, my - 8, 28, 50); ell(ctx, mx + 12, my + 4, 14, 14, '#1d1410');
      ctx.fillStyle = '#7a3a0a'; ctx.fillRect(mx + 8, my + 30, 8, 10);
      ctx.fillStyle = '#e8761a'; ctx.fillRect(mx, my + 4, 24, 28); ell(ctx, mx + 12, my + 4, 12, 12, '#e8761a');
      ctx.fillStyle = '#b95a10'; ctx.fillRect(mx, my + 24, 24, 8);
      ctx.fillStyle = '#1e1e1e'; ctx.fillRect(mx + 4, my + 10, 16, 3);
      ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(mx + 2, my + 4, 3, 22);
    }

    // papan nama (1 baris, font 8px agar tajam)
    ctx.font = pxFont(8); ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    const tw = Math.round(ctx.measureText(b.name).width) + 16;
    const pxl = Math.round(x + w / 2 - tw / 2), pyl = y - 38 + (near ? Math.round(Math.sin(time * 4) * 2) : 0);
    ctx.fillStyle = '#4a321c'; ctx.fillRect(pxl + 8, pyl + 20, 3, 18); ctx.fillRect(pxl + tw - 11, pyl + 20, 3, 18);
    ctx.fillStyle = '#1d1410'; ctx.fillRect(pxl - 4, pyl - 4, tw + 8, 28);
    ctx.fillStyle = near ? '#fbbf24' : '#c9954a'; ctx.fillRect(pxl - 3, pyl - 3, tw + 6, 26);
    ctx.fillStyle = '#2a1b12'; ctx.fillRect(pxl, pyl, tw, 20);
    ctx.fillStyle = '#fff'; ctx.fillText(b.name, pxl + 8, pyl + 6);
    if (state.visited[b.id]) bitmap(ctx, pxl + tw - 4, pyl - 11, STAR, '#fbbf24');
    if (near) {
      const ay = Math.round(pyl - 12 - Math.abs(Math.sin(time * 5)) * 6), mx2 = Math.round(x + w / 2);
      poly(ctx, [[mx2 - 9, ay - 9], [mx2 + 9, ay - 9], [mx2, ay + 5]], '#1d1410');
      poly(ctx, [[mx2 - 7, ay - 7], [mx2 + 7, ay - 7], [mx2, ay + 2]], '#fbbf24');
    }
  }

  /* ---------- Gambar: lain-lain ---------- */
  function drawFountain(time) {
    const x = FOUNTAIN.x, y = FOUNTAIN.y;
    ell(ctx, x, y + 14, 42, 15, 'rgba(0,0,0,.24)');
    ell(ctx, x, y + 8, 39, 19, '#4e4e5c');
    ell(ctx, x, y + 7, 37, 17, '#a8a8b6');
    ell(ctx, x, y + 6, 31, 13, '#47a8e0');
    ell(ctx, x - 6, y + 4, 16, 5, '#7cc8f2');
    ctx.fillStyle = '#4e4e5c'; ctx.fillRect(x - 7, y - 17, 14, 24);
    ctx.fillStyle = '#9a9aa8'; ctx.fillRect(x - 6, y - 16, 12, 22);
    ctx.fillStyle = '#b8b8c6'; ctx.fillRect(x - 6, y - 16, 4, 22);
    ell(ctx, x, y - 16, 12, 5, '#b8b8c6');
    ctx.fillStyle = '#bfe8ff';
    for (let i = 0; i < 10; i++) {
      const t = ((time * 0.9 + i / 10) % 1), a = (i / 10) * Math.PI * 2;
      const r = Math.sin(t * Math.PI) * 22, hgt = Math.sin(t * Math.PI) * 26;
      ctx.fillRect(x + Math.cos(a) * r, y - 18 - hgt + t * 14 + Math.sin(a) * r * 0.35, 3, 3);
    }
  }
  function drawLamp(l, time) {
    ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.fillRect(l[0] - 4, l[1] - 1, 10, 3);
    ctx.fillStyle = '#1a1a26'; ctx.fillRect(l[0] - 2, l[1] - 31, 5, 31);
    ctx.fillStyle = '#3a3a4a'; ctx.fillRect(l[0] - 1, l[1] - 30, 3, 30);
    ctx.fillStyle = '#1a1a26'; ctx.fillRect(l[0] - 6, l[1] - 37, 13, 10);
    ctx.fillStyle = '#ffe27a'; ctx.fillRect(l[0] - 4, l[1] - 35, 9, 6);
    ell(ctx, l[0], l[1] - 32, 20, 15, 'rgba(255,226,122,' + (0.13 + Math.sin(time * 2 + l[0]) * 0.03).toFixed(2) + ')');
  }
  function drawSign() {
    const x = 867, y = 730;
    ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.fillRect(x - 3, y - 1, 12, 4);
    ctx.fillStyle = '#4a321c'; ctx.fillRect(x - 2, y - 34, 6, 34);
    ctx.fillStyle = '#6b4a2b'; ctx.fillRect(x - 1, y - 34, 3, 34);
    ctx.font = pxFont(8); ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    const tw = Math.round(ctx.measureText('DESA PORTOFOLIO').width) + 14;
    const bx = Math.round(x + 1 - tw / 2);
    ctx.fillStyle = '#1d1410'; ctx.fillRect(bx - 3, y - 54, tw + 6, 24);
    ctx.fillStyle = '#c9954a'; ctx.fillRect(bx - 2, y - 53, tw + 4, 22);
    ctx.fillStyle = '#2a1b12'; ctx.fillRect(bx, y - 51, tw, 18);
    ctx.fillStyle = '#fff'; ctx.fillText('DESA PORTOFOLIO', bx + 7, y - 46);
  }
  function drawScarecrow() {
    const x = FIELD[0] + FIELD[2] / 2, y = FIELD[1] + FIELD[3] - 18;
    ctx.fillStyle = '#6b4a2b'; ctx.fillRect(x - 2, y - 44, 4, 46); ctx.fillRect(x - 20, y - 36, 40, 4);
    ctx.fillStyle = '#1d1410'; ctx.fillRect(x - 9, y - 39, 18, 20);
    ctx.fillStyle = '#c0392b'; ctx.fillRect(x - 8, y - 38, 16, 18);
    ell(ctx, x, y - 48, 7, 7, '#f0c9a0');
    ctx.fillStyle = '#b8860b'; ctx.fillRect(x - 11, y - 56, 22, 4); ctx.fillRect(x - 6, y - 64, 12, 9);
    ctx.fillStyle = '#1b1b2a'; ctx.fillRect(x - 3, y - 49, 2, 2); ctx.fillRect(x + 2, y - 49, 2, 2);
  }
  function drawChicken(c, time) {
    ctx.save(); ctx.translate(Math.round(c.x), Math.round(c.y)); ctx.scale(c.dir, 1);
    ell(ctx, 0, 0, 7, 2.5, 'rgba(0,0,0,.22)');
    const hop = c.wait > 0 ? 0 : (Math.sin(time * 14) > 0 ? 1 : 0);
    ctx.translate(0, -hop);
    ctx.fillStyle = '#1d1410'; ctx.fillRect(-9, -13, 15, 11);
    ctx.fillStyle = '#fff'; ctx.fillRect(-6, -12, 12, 9);
    ctx.fillStyle = '#e0e0e0'; ctx.fillRect(-8, -11, 3, 5);
    const peck = c.wait > 0 ? Math.round(Math.max(0, Math.sin(c.peck)) * 3) : 0;
    ctx.fillStyle = '#fff'; ctx.fillRect(4, -17 + peck, 5, 7);
    ctx.fillStyle = '#e53935'; ctx.fillRect(5, -19 + peck, 3, 3);
    ctx.fillStyle = '#f5a623'; ctx.fillRect(9, -14 + peck, 3, 2);
    ctx.fillStyle = '#1b1b2a'; ctx.fillRect(7, -15 + peck, 1, 1);
    ctx.fillStyle = '#f5a623'; ctx.fillRect(-2, -3, 1, 3); ctx.fillRect(2, -3, 1, 3);
    ctx.restore();
  }
  function drawButterfly(b, time) {
    const x = b.x + Math.sin(time * 0.35 + b.ph) * b.sp * 3 + Math.cos(time * 0.9 + b.ph) * 8;
    const y = b.y + Math.cos(time * 0.27 + b.ph) * b.sp * 2 + Math.sin(time * 1.3 + b.ph) * 6;
    const f = Math.abs(Math.sin(time * 14 + b.ph)) > 0.5 ? 3 : 1;
    ctx.fillStyle = b.col;
    ctx.fillRect(x - f - 1, y - 3, f, 3); ctx.fillRect(x + 1, y - 3, f, 3);
    ctx.fillStyle = '#2a2230'; ctx.fillRect(x - 1, y - 3, 2, 5);
  }
  function drawWater(time) {
    ctx.fillStyle = 'rgba(255,255,255,.6)';
    for (let i = 0; i < 9; i++) {
      const px = POND.cx - 84 + ((i * 53 + time * 14) % 168), py = POND.cy - 40 + ((i * 29) % 80), len = 10 + (i % 3) * 3;
      const e1 = Math.pow((px - POND.cx) / (POND.rx - 8), 2) + Math.pow((py - POND.cy) / (POND.ry - 8), 2);
      const e2 = Math.pow((px + len - POND.cx) / (POND.rx - 8), 2) + Math.pow((py - POND.cy) / (POND.ry - 8), 2);
      if (e1 < 1 && e2 < 1) ctx.fillRect(px, py, len, 1);
    }
  }

  /* ---------- Render ---------- */
  function render(time) {
    const camX = Math.round(cam.x), camY = Math.round(cam.y);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#1f3d22'; ctx.fillRect(0, 0, bw, bh);
    ctx.setTransform(1, 0, 0, 1, -camX, -camY);

    const vx0 = camX, vy0 = camY, vx1 = camX + bw, vy1 = camY + bh;
    const ix0 = Math.max(0, vx0), iy0 = Math.max(0, vy0), ix1 = Math.min(W, vx1), iy1 = Math.min(H, vy1);
    if (ix1 > ix0 && iy1 > iy0) ctx.drawImage(staticCanvas, ix0, iy0, ix1 - ix0, iy1 - iy0, ix0, iy0, ix1 - ix0, iy1 - iy0);

    drawWater(time);
    dust.forEach(function (d) {
      const t = 0.45 - d.life;
      ell(ctx, d.x, d.y - t * 10, 2 + t * 6, 1.5 + t * 3, 'rgba(239,227,196,' + (d.life / 0.45 * 0.7).toFixed(2) + ')');
    });

    const list = [], m = 90;
    trees.forEach(function (t) {
      if (t.x > vx0 - m && t.x < vx1 + m && t.y > vy0 - 20 && t.y < vy1 + 100) {
        list.push({ y: t.y, f: function () { const sp = getTreeSprite(t.kind, t.si); ctx.drawImage(sp.c, t.x - sp.ox, t.y - sp.oy); } });
      }
    });
    PLACES.forEach(function (b) {
      if (b.x + b.w > vx0 - 80 && b.x < vx1 + 80 && b.y + b.h > vy0 - 30 && b.y - 80 < vy1) {
        list.push({ y: b.y + b.h, f: function () { drawBuilding(b, time, state.near === b); } });
      }
    });
    lamps.forEach(function (l) { if (l[0] > vx0 - 30 && l[0] < vx1 + 30) list.push({ y: l[1], f: function () { drawLamp(l, time); } }); });
    chickens.forEach(function (c) { list.push({ y: c.y, f: function () { drawChicken(c, time); } }); });
    list.push({ y: FOUNTAIN.y + 20, f: function () { drawFountain(time); } });
    list.push({ y: 730, f: drawSign });
    list.push({ y: FIELD[1] + FIELD[3] - 10, f: drawScarecrow });
    list.push({ y: player.y, f: drawPlayer });
    list.sort(function (a, b) { return a.y - b.y; });
    list.forEach(function (o) { o.f(); });

    butterflies.forEach(function (b) { drawButterfly(b, time); });
    for (let i = 0; i < 4; i++) {
      const cx = ((time * 14 + i * 620) % (W + 700)) - 350, cy = 260 + i * 290;
      ell(ctx, cx, cy, 190, 70, 'rgba(10,30,20,.07)');
      ell(ctx, cx + 110, cy + 24, 120, 50, 'rgba(10,30,20,.07)');
    }

    // tampilkan ke layar: skala bilangan bulat, tanpa pemulusan
    screen.setTransform(1, 0, 0, 1, 0, 0);
    screen.imageSmoothingEnabled = false;
    screen.drawImage(buf, 0, 0, bw, bh, 0, 0, bw * k, bh * k);
    renderMini(time);
  }

  function renderMini(time) {
    if (!state.started) return;
    const kk = mini.width / W;
    mctx.clearRect(0, 0, mini.width, mini.height);
    mctx.drawImage(miniCache, 0, 0);
    PLACES.forEach(function (p) {
      if (state.visited[p.id]) { mctx.fillStyle = '#fbbf24'; mctx.fillRect(Math.round(p.doorX * kk) - 2, Math.round(p.doorY * kk), 4, 3); }
    });
    mctx.strokeStyle = 'rgba(255,255,255,.7)'; mctx.lineWidth = 1;
    mctx.strokeRect(Math.round(cam.x * kk) + .5, Math.round(cam.y * kk) + .5, Math.round(bw * kk), Math.round(bh * kk));
    mctx.fillStyle = Math.floor(time * 3) % 2 ? '#fff' : '#fbbf24';
    const px = Math.round(player.x * kk), py = Math.round(player.y * kk);
    mctx.fillRect(px - 2, py - 2, 4, 4);
    mctx.strokeStyle = '#000'; mctx.strokeRect(px - 1.5, py - 1.5, 4, 4);
  }

  /* ---------- Loop ---------- */
  let last = 0;
  function frame(now) {
    const t = now / 1000;
    const dt = Math.min(0.05, last ? t - last : 0.016);
    last = t;
    update(dt);
    render(t);
    requestAnimationFrame(frame);
  }

  resize();
  buildStatic();
  (function () { const g = camTarget(); cam.x = g.x; cam.y = g.y; })();
  if (document.fonts && document.fonts.load) document.fonts.load('8px "Press Start 2P"').catch(function () {});
  requestAnimationFrame(frame);

  window.__village = {
    start: startGame,
    open: openPanel,
    goto: function (id) {
      const p = placeById[id];
      player.x = p.doorX; player.y = p.doorY + 30; player.dir = 'up';
      const g = camTarget(); cam.x = g.x; cam.y = g.y;
    }
  };
})();