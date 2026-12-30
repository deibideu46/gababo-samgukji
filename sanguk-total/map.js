/* ============================================================
   《삼국 패권전》 — 지도 · 타이틀 배경 렌더러
   ============================================================ */
window.ST_MAP = (function () {
  'use strict';
  const D = window.ST_DATA;
  const LW = 1024, LH = 760;
  const CITY = {}; D.CITIES.forEach((c) => { CITY[c.id] = c; });

  function mulberry(seed) { let a = seed >>> 0; return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  // ------------------------------------------------------------
  // TITLE BACKGROUND
  // ------------------------------------------------------------
  function initTitle(canvas) {
    const ctx = canvas.getContext('2d');
    const rnd = mulberry(77);
    let W = 1280, H = 720, dpr = 1;
    const embers = Array.from({ length: 70 }, () => ({
      x: rnd() * 1.2 - 0.1, y: rnd(), vx: 0.008 + rnd() * 0.03, vy: -(0.012 + rnd() * 0.035),
      r: 0.8 + rnd() * 2.4, ph: rnd() * 6.28, a: 0.35 + rnd() * 0.6
    }));
    const mist = Array.from({ length: 6 }, (_, i) => ({ x: rnd() * 1.4 - 0.2, y: 0.5 + i * 0.07, w: 0.5 + rnd() * 0.5, sp: 0.004 + rnd() * 0.008, a: 0.05 + rnd() * 0.06 }));
    function resize() {
      const r = canvas.getBoundingClientRect();
      W = Math.max(320, r.width); H = Math.max(240, r.height); dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    }
    resize();
    window.addEventListener('resize', resize);
    let t0 = performance.now();
    function ridge(ctx, baseY, amp, seed, fill, peaks) {
      const r = mulberry(seed);
      ctx.beginPath(); ctx.moveTo(0, H);
      const n = peaks || 9;
      for (let i = 0; i <= n; i++) {
        const x0 = (i / n) * W;
        const xm = ((i + 0.5) / n) * W;
        const h = amp * (0.35 + r() * 0.9);
        ctx.quadraticCurveTo(x0 + (xm - x0) * 0.45, baseY - h, xm, baseY - h * 0.25 * r());
        ctx.quadraticCurveTo(xm + (x0 - xm) * 0.25, baseY - h * 0.35, ((i + 1) / n) * W, baseY - (i % 2 ? amp * 0.25 : amp * 0.55));
      }
      ctx.lineTo(W, H); ctx.closePath();
      ctx.fillStyle = fill; ctx.fill();
    }
    function draw(now) {
      const t = (now - t0) / 1000;
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#0d0806'); g.addColorStop(0.42, '#2a160c'); g.addColorStop(0.62, '#5a2a12'); g.addColorStop(0.72, '#1a0e08'); g.addColorStop(1, '#070504');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      // sun
      const sx = W * 0.70, sy = H * 0.40;
      let sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, H * 0.62);
      sg.addColorStop(0, 'rgba(255,226,160,0.95)'); sg.addColorStop(0.08, 'rgba(255,172,80,0.75)'); sg.addColorStop(0.3, 'rgba(210,88,30,0.28)'); sg.addColorStop(1, 'rgba(120,40,10,0)');
      ctx.fillStyle = sg; ctx.fillRect(0, 0, W, H);
      ctx.beginPath(); ctx.arc(sx, sy, H * 0.085, 0, 6.283); ctx.fillStyle = 'rgba(255,232,180,0.92)'; ctx.fill();
      // god rays
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 7; i++) {
        const a = 0.5 + Math.sin(t * 0.18 + i * 1.7) * 0.06;
        ctx.save(); ctx.translate(sx, sy); ctx.rotate(a + i * 0.22);
        const rg = ctx.createLinearGradient(0, 0, W * 0.9, 0);
        rg.addColorStop(0, 'rgba(255,200,120,0.16)'); rg.addColorStop(1, 'rgba(255,200,120,0)');
        ctx.fillStyle = rg; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(W, -W * 0.09); ctx.lineTo(W, W * 0.09); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
      ctx.restore();
      // far ridges
      ridge(ctx, H * 0.66, H * 0.30, 11, 'rgba(22,14,10,0.82)', 7);
      // mist
      for (const m of mist) {
        m.x += m.sp * 0.6; if (m.x > 1.3) m.x = -0.4;
        const mx = m.x * W, my = m.y * H;
        const mg = ctx.createRadialGradient(mx, my, 0, mx, my, m.w * W * 0.5);
        mg.addColorStop(0, `rgba(200,160,110,${m.a})`); mg.addColorStop(1, 'rgba(200,160,110,0)');
        ctx.save(); ctx.translate(mx, my); ctx.scale(1, 0.18); ctx.translate(-mx, -my);
        ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(mx, my, m.w * W * 0.5, 0, 6.283); ctx.fill(); ctx.restore();
      }
      ridge(ctx, H * 0.78, H * 0.26, 23, '#150e0a', 6);
      // middle ridge with fortress silhouette
      ridge(ctx, H * 0.92, H * 0.22, 37, '#0d0907', 5);
      // battle banners silhouette on foreground ridge
      ctx.fillStyle = '#090605';
      const bx = W * 0.2, by = H * 0.855;
      for (let i = 0; i < 9; i++) {
        const px = bx + i * W * 0.018 + (i % 2) * 8, ph = 34 + (i % 3) * 10;
        ctx.fillRect(px, by - ph, 2.2, ph);
        const wave = Math.sin(t * 2.2 + i) * 3;
        ctx.beginPath(); ctx.moveTo(px + 2, by - ph); ctx.lineTo(px + 2 + 17, by - ph + 4 + wave); ctx.lineTo(px + 2 + 15, by - ph + 15 + wave); ctx.lineTo(px + 2, by - ph + 13); ctx.fill();
      }
      // drifting cloud shadows over the sun
      ctx.save(); ctx.globalCompositeOperation = 'multiply';
      for (let i = 0; i < 3; i++) {
        const cx = ((t * (7 + i * 3) + i * 400) % (W + 500)) - 250, cy = H * (0.34 + i * 0.07);
        const cg = ctx.createRadialGradient(cx, cy, 0, cx, cy, 260);
        cg.addColorStop(0, 'rgba(30,16,10,0.34)'); cg.addColorStop(1, 'rgba(30,16,10,0)');
        ctx.fillStyle = cg; ctx.save(); ctx.translate(cx, cy); ctx.scale(1.9, 0.5); ctx.translate(-cx, -cy);
        ctx.beginPath(); ctx.arc(cx, cy, 260, 0, 6.283); ctx.fill(); ctx.restore();
      }
      ctx.restore();
      // embers
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (const e of embers) {
        e.x += e.vx * 0.016; e.y += e.vy * 0.016;
        if (e.y < -0.05) { e.y = 1.05; e.x = rnd(); }
        if (e.x > 1.15) e.x = -0.1;
        const px = e.x * W + Math.sin(t * 0.8 + e.ph) * 14, py = e.y * H;
        const tw = 0.55 + 0.45 * Math.sin(t * 2.4 + e.ph);
        const eg = ctx.createRadialGradient(px, py, 0, px, py, e.r * 5);
        eg.addColorStop(0, `rgba(255,210,130,${e.a * tw})`); eg.addColorStop(0.35, `rgba(255,130,50,${e.a * tw * 0.6})`); eg.addColorStop(1, 'rgba(255,90,20,0)');
        ctx.fillStyle = eg; ctx.beginPath(); ctx.arc(px, py, e.r * 5, 0, 6.283); ctx.fill();
      }
      ctx.restore();
      requestAnimationFrame(draw);
    }
    requestAnimationFrame(draw);
    return { resize };
  }

  // ------------------------------------------------------------
  // STRATEGIC MAP
  // ------------------------------------------------------------
  let canvas, ctx, staticCv, view = { scale: 1, ox: 0, oy: 0, cw: 0, ch: 0, dpr: 1 };
  let getState = () => null, onSelect = () => {}, onHover = () => {};
  let hoverId = null, t0 = performance.now(), lastNow = 0;
  let marches = [];
  let particles = [];
  const RIVERS = {
    yellow: { pts: [[40, 330], [130, 270], [210, 205], [320, 175], [420, 185], [478, 232], [540, 252], [610, 236], [680, 212], [760, 200], [830, 196], [900, 180]], label: '황하', lx: 640, ly: 210, rot: -0.12 },
    yangtze: { pts: [[20, 560], [110, 545], [190, 570], [280, 555], [360, 535], [430, 512], [500, 505], [570, 498], [640, 502], [710, 490], [780, 475], [850, 462], [910, 458], [972, 468]], label: '장강', lx: 600, ly: 480, rot: 0.04 }
  };
  const MOUNTAINS = [
    [120, 385, 34], [168, 368, 30], [214, 392, 28], [150, 418, 26], [108, 432, 24],
    [66, 472, 28], [104, 502, 26], [58, 540, 24], [92, 592, 28], [150, 604, 24], [210, 582, 22], [44, 620, 22],
    [262, 112, 28], [312, 138, 26], [360, 104, 24], [598, 86, 26], [648, 116, 24], [700, 88, 22],
    [356, 340, 22], [384, 358, 18], [886, 250, 20], [930, 300, 16],
    [318, 622, 26], [368, 648, 24], [430, 662, 22], [640, 690, 24], [720, 648, 22], [884, 648, 22], [930, 610, 18]
  ];
  const FORESTS = [[392, 508], [416, 524], [378, 528], [650, 592], [672, 608], [626, 606], [694, 588], [620, 152], [642, 140], [232, 552], [250, 566]];
  const REGION_LABELS = [['하북', 640, 96], ['관중', 150, 268], ['중원', 512, 212], ['형주', 438, 442], ['강동', 838, 430], ['서촉', 78, 452], ['서량', 116, 198], ['유주', 792, 78], ['회남', 706, 380]];

  function buildStatic() {
    const S = 2; // 2x logical
    staticCv = document.createElement('canvas');
    staticCv.width = LW * S; staticCv.height = LH * S;
    const c = staticCv.getContext('2d');
    c.scale(S, S);
    const rnd = mulberry(4242);
    // sea
    let g = c.createLinearGradient(0, 0, LW, LH);
    g.addColorStop(0, '#162c35'); g.addColorStop(0.5, '#10222b'); g.addColorStop(1, '#0a161d');
    c.fillStyle = g; c.fillRect(0, 0, LW, LH);
    // sea waves
    c.strokeStyle = 'rgba(170,210,220,0.07)'; c.lineWidth = 1;
    for (let i = 0; i < 70; i++) {
      const x = 780 + rnd() * 240, y = rnd() * LH;
      c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + 14, y - 5, x + 28, y); c.stroke();
    }
    // land shape
    const coast = [[760, 0], [850, 40], [885, 120], [842, 205], [866, 285], [905, 352], [946, 430], [916, 512], [952, 590], [972, 655], [940, 708], [908, 760]];
    c.beginPath(); c.moveTo(0, 0); coast.forEach((p) => c.lineTo(p[0], p[1])); c.lineTo(0, LH); c.closePath();
    g = c.createLinearGradient(0, 0, LW, LH);
    g.addColorStop(0, '#3b3222'); g.addColorStop(0.45, '#40381f'); g.addColorStop(0.72, '#33301c'); g.addColorStop(1, '#262316');
    c.fillStyle = g; c.fill();
    // coast shadow + foam
    c.save(); c.shadowColor = 'rgba(0,0,0,0.65)'; c.shadowBlur = 22; c.shadowOffsetX = -6; c.shadowOffsetY = 4;
    c.strokeStyle = 'rgba(120,160,160,0.35)'; c.lineWidth = 2.5;
    c.beginPath(); coast.forEach((p, i) => (i === 0 ? c.moveTo(p[0], p[1]) : c.lineTo(p[0], p[1]))); c.stroke();
    c.restore();
    // warm sunlight wash
    g = c.createRadialGradient(300, 220, 40, 300, 220, 720);
    g.addColorStop(0, 'rgba(210,160,80,0.26)'); g.addColorStop(0.5, 'rgba(150,110,50,0.10)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.fillRect(0, 0, LW, LH);
    // terrain blotches
    for (let i = 0; i < 260; i++) {
      const x = rnd() * LW, y = rnd() * LH, r = 20 + rnd() * 70;
      const col = rnd() < 0.5 ? '90,110,60' : (rnd() < 0.5 ? '160,120,60' : '30,30,20');
      const bg = c.createRadialGradient(x, y, 0, x, y, r);
      bg.addColorStop(0, `rgba(${col},${0.05 + rnd() * 0.06})`); bg.addColorStop(1, `rgba(${col},0)`);
      c.fillStyle = bg; c.beginPath(); c.arc(x, y, r, 0, 6.283); c.fill();
    }
    // grain dots
    for (let i = 0; i < 1600; i++) {
      c.fillStyle = `rgba(${rnd() < 0.5 ? '0,0,0' : '255,240,200'},${0.02 + rnd() * 0.03})`;
      c.fillRect(rnd() * LW, rnd() * LH, 1 + rnd() * 1.6, 1 + rnd() * 1.6);
    }
    // roads between neighbors
    c.strokeStyle = 'rgba(235,215,170,0.16)'; c.lineWidth = 1.4; c.setLineDash([2, 6]);
    Object.keys(D.CITY_NEIGHBORS).forEach((id) => {
      D.CITY_NEIGHBORS[id].forEach((nid) => {
        if (id > nid) return;
        const a = CITY[id], b = CITY[nid];
        const mx = (a.x + b.x) / 2 + (a.y - b.y) * 0.08, my = (a.y + b.y) / 2 - (b.x - a.x) * 0.08;
        c.beginPath(); c.moveTo(a.x, a.y); c.quadraticCurveTo(mx, my, b.x, b.y); c.stroke();
      });
    });
    c.setLineDash([]);
    // rivers
    ['yellow', 'yangtze'].forEach((k) => {
      const R = RIVERS[k];
      c.save(); c.lineCap = 'round'; c.lineJoin = 'round';
      const drawPath = (w, col) => {
        c.beginPath();
        const pts = R.pts;
        c.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length - 1; i++) {
          const xc = (pts[i][0] + pts[i + 1][0]) / 2, yc = (pts[i][1] + pts[i + 1][1]) / 2;
          c.quadraticCurveTo(pts[i][0], pts[i][1], xc, yc);
        }
        c.lineTo(pts[pts.length - 1][0], pts[pts.length - 1][1]);
        c.strokeStyle = col; c.lineWidth = w; c.stroke();
      };
      drawPath(k === 'yellow' ? 20 : 24, 'rgba(8,14,16,0.55)');
      drawPath(k === 'yellow' ? 12 : 15, 'rgba(52,86,96,0.95)');
      drawPath(k === 'yellow' ? 7 : 9, 'rgba(88,131,140,0.95)');
      drawPath(2, 'rgba(190,225,225,0.35)');
      c.restore();
    });
    // forests
    FORESTS.forEach(([fx, fy]) => drawTree(c, fx, fy, 9 + rnd() * 3, rnd));
    // mountains
    MOUNTAINS.sort((a, b) => a[1] - b[1]).forEach(([mx, my, ms]) => drawMount(c, mx, my, ms, rnd));
    // region labels
    c.save();
    c.font = '600 26px "Noto Serif KR","Noto Serif CJK KR",serif';
    c.fillStyle = 'rgba(238,220,180,0.22)'; c.textAlign = 'center'; c.textBaseline = 'middle';
    REGION_LABELS.forEach(([t, x, y]) => { c.save(); c.translate(x, y); c.fillText(t, 0, 0); c.restore(); });
    c.font = '600 17px "Noto Serif KR","Noto Serif CJK KR",serif';
    c.fillStyle = 'rgba(200,230,235,0.5)';
    ['yellow', 'yangtze'].forEach((k) => { const R = RIVERS[k]; c.save(); c.translate(R.lx, R.ly); c.rotate(R.rot); c.fillText(R.label, 0, 0); c.restore(); });
    c.restore();
    // compass
    c.save(); c.translate(958, 96);
    c.strokeStyle = 'rgba(238,215,160,0.55)'; c.fillStyle = 'rgba(238,215,160,0.75)'; c.lineWidth = 1.5;
    c.beginPath(); c.arc(0, 0, 24, 0, 6.283); c.stroke();
    c.beginPath(); c.arc(0, 0, 18, 0, 6.283); c.stroke();
    c.beginPath(); c.moveTo(0, -30); c.lineTo(6, 4); c.lineTo(0, -2); c.lineTo(-6, 4); c.closePath(); c.fill();
    c.font = '700 13px "Noto Serif KR",serif'; c.textAlign = 'center'; c.fillText('北', 0, 30);
    c.restore();
    // frame ornaments
    c.strokeStyle = 'rgba(217,178,95,0.4)'; c.lineWidth = 2; c.strokeRect(8, 8, LW - 16, LH - 16);
    c.strokeStyle = 'rgba(217,178,95,0.2)'; c.lineWidth = 1; c.strokeRect(13, 13, LW - 26, LH - 26);
    c.strokeStyle = 'rgba(217,178,95,0.55)'; c.lineWidth = 2.5;
    [[16, 16, 1, 1], [LW - 16, 16, -1, 1], [16, LH - 16, 1, -1], [LW - 16, LH - 16, -1, -1]].forEach(([x, y, sx, sy]) => {
      c.beginPath(); c.moveTo(x + 26 * sx, y); c.lineTo(x, y); c.lineTo(x, y + 26 * sy); c.stroke();
    });
    // vignette inside map
    g = c.createRadialGradient(LW / 2, LH / 2, 220, LW / 2, LH / 2, 640);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.55)');
    c.fillStyle = g; c.fillRect(0, 0, LW, LH);
  }
  function drawMount(c, x, y, s, rnd) {
    c.save();
    // mist at base
    const mg = c.createRadialGradient(x, y + s * 0.25, 0, x, y + s * 0.25, s * 1.5);
    mg.addColorStop(0, 'rgba(190,170,130,0.14)'); mg.addColorStop(1, 'rgba(190,170,130,0)');
    c.fillStyle = mg; c.beginPath(); c.ellipse(x, y + s * 0.25, s * 1.6, s * 0.5, 0, 0, 6.283); c.fill();
    // peaks
    for (let k = 0; k < 2; k++) {
      const ox = k === 0 ? -s * 0.45 : s * 0.42, oy = k === 0 ? s * 0.08 : 0;
      const h = s * (k === 0 ? 0.95 : 1.25);
      const w = s * (k === 0 ? 0.85 : 1.0);
      const g = c.createLinearGradient(x + ox - w, y + oy - h, x + ox + w, y + oy);
      g.addColorStop(0, '#7a6a4c'); g.addColorStop(0.45, '#4b4030'); g.addColorStop(1, '#1b1610');
      c.beginPath(); c.moveTo(x + ox - w, y + oy); c.lineTo(x + ox, y + oy - h); c.lineTo(x + ox + w, y + oy); c.closePath();
      c.fillStyle = g; c.fill();
      c.strokeStyle = 'rgba(15,12,8,0.55)'; c.lineWidth = 1.2; c.stroke();
      // lit ridge
      c.beginPath(); c.moveTo(x + ox - w * 0.15, y + oy - h * 0.72); c.lineTo(x + ox - w * 0.55, y + oy - h * 0.12); c.strokeStyle = 'rgba(235,210,160,0.22)'; c.lineWidth = 1.5; c.stroke();
    }
    c.restore();
  }
  function drawTree(c, x, y, r, rnd) {
    c.save();
    c.fillStyle = 'rgba(0,0,0,0.35)';
    c.beginPath(); c.ellipse(x + 2, y + r * 0.8, r * 1.05, r * 0.4, 0, 0, 6.283); c.fill();
    const g = c.createRadialGradient(x - r * 0.35, y - r * 0.4, 1, x, y, r * 1.15);
    g.addColorStop(0, '#5d6a3a'); g.addColorStop(0.55, '#36442a'); g.addColorStop(1, '#182014');
    c.fillStyle = g;
    c.beginPath(); c.arc(x, y, r, 0, 6.283); c.fill();
    c.beginPath(); c.arc(x - r * 0.5, y + r * 0.25, r * 0.62, 0, 6.283); c.fill();
    c.beginPath(); c.arc(x + r * 0.55, y + r * 0.2, r * 0.58, 0, 6.283); c.fill();
    c.restore();
  }

  // ------------------------------------------------------------
  // MAP RUNTIME
  // ------------------------------------------------------------
  function initMap(cv, callbacks) {
    canvas = cv; ctx = cv.getContext('2d');
    if (callbacks) { onSelect = callbacks.onSelect || onSelect; onHover = callbacks.onHover || onHover; }
    if (!staticCv) buildStatic();
    resize();
    window.addEventListener('resize', resize);
    // input
    const toLogical = (ev) => {
      const r = canvas.getBoundingClientRect();
      const cx = (ev.touches ? ev.touches[0].clientX : ev.clientX) - r.left;
      const cy = (ev.touches ? ev.touches[0].clientY : ev.clientY) - r.top;
      return { x: (cx - view.ox) / view.scale, y: (cy - view.oy) / view.scale };
    };
    const hit = (ev) => {
      const p = toLogical(ev);
      let best = null, bd = 1e9;
      const st = getState();
      if (!st) return null;
      D.CITIES.forEach((c) => {
        const d = Math.hypot(p.x - c.x, p.y - c.y);
        if (d < 38 && d < bd) { bd = d; best = c.id; }
      });
      return best;
    };
    canvas.addEventListener('pointermove', (ev) => {
      const id = hit(ev);
      if (id !== hoverId) { hoverId = id; canvas.style.cursor = id ? 'pointer' : 'default'; }
    });
    canvas.addEventListener('pointerleave', () => { hoverId = null; });
    canvas.addEventListener('click', (ev) => {
      const id = hit(ev);
      if (id) onSelect(id);
    });
    // season particles
    initParticles('spring');
    let last = performance.now();
    function loop(now) {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const scr = document.getElementById('scr-game');
      if (scr && scr.classList.contains('active')) {
        drawFrame(now, dt);
      }
      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
  }
  function resize() {
    if (!canvas) return;
    const r = canvas.getBoundingClientRect();
    const cw = Math.max(200, r.width), ch = Math.max(200, r.height);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr);
    const scale = Math.min(cw / LW, ch / LH);
    view = { scale, ox: (cw - LW * scale) / 2, oy: (ch - LH * scale) / 2, cw, ch, dpr };
  }
  function initParticles(season) {
    const rnd = Math.random;
    particles = Array.from({ length: 42 }, () => ({
      x: rnd() * LW, y: rnd() * LH, vx: (0.6 + rnd() * 1.4) * (season === 'winter' ? -1 : 1), vy: 0.5 + rnd() * 1.3,
      s: 2 + rnd() * 4, ph: rnd() * 6.28, rot: rnd() * 6.28, vr: (rnd() - 0.5) * 1.5
    }));
  }
  function getSeason(month) {
    return D.SEASONS.find((s) => month >= s.from && month <= s.to) || D.SEASONS[0];
  }
  function addMarch(fromId, toId, color) {
    const a = CITY[fromId], b = CITY[toId];
    if (!a || !b) return;
    marches.push({ x0: a.x, y0: a.y, x1: b.x, y1: b.y, color: color || '#d9b25f', t0: performance.now(), dur: 1700 });
  }
  function cityAtClient(cx, cy) {
    if (!canvas) return null;
    const r = canvas.getBoundingClientRect();
    const lx = (cx - r.left - view.ox) / view.scale, ly = (cy - r.top - view.oy) / view.scale;
    let best = null, bd = 1e9;
    D.CITIES.forEach((c) => { const d = Math.hypot(lx - c.x, ly - c.y); if (d < 40 && d < bd) { bd = d; best = c.id; } });
    return best;
  }
  function cityClientPos(id) {
    const c = CITY[id]; const r = canvas.getBoundingClientRect();
    return { x: r.left + view.ox + c.x * view.scale, y: r.top + view.oy + c.y * view.scale };
  }

  function drawFrame(now, dt) {
    const st = getState();
    const t = now / 1000;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#07090a'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(view.dpr * view.scale, 0, 0, view.dpr * view.scale, view.dpr * view.ox, view.dpr * view.oy);
    ctx.drawImage(staticCv, 0, 0, LW, LH);
    if (!st) return;

    // territory glows
    D.CITIES.forEach((c) => {
      const cs = st.cities[c.id]; if (!cs) return;
      const fac = D.FACTIONS[cs.owner]; if (!fac) return;
      const r = 118;
      const g = ctx.createRadialGradient(c.x, c.y, 8, c.x, c.y, r);
      g.addColorStop(0, hexA(fac.color, 0.34)); g.addColorStop(0.55, hexA(fac.color, 0.16)); g.addColorStop(1, hexA(fac.color, 0));
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(c.x, c.y, r, 0, 6.283); ctx.fill();
    });
    // river shimmer
    ctx.save(); ctx.lineCap = 'round';
    ['yellow', 'yangtze'].forEach((k, ki) => {
      const R = RIVERS[k]; const pts = R.pts;
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1];
        for (let j = 0; j < 2; j++) {
          const ph = (t * 0.22 + i * 0.13 + j * 0.5 + ki * 0.3) % 1;
          const x = a[0] + (b[0] - a[0]) * ph, y = a[1] + (b[1] - a[1]) * ph + Math.sin(t * 1.6 + i + j) * 2;
          ctx.strokeStyle = `rgba(220,245,245,${0.22 * Math.sin(Math.PI * ph)})`; ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.moveTo(x - 7, y); ctx.lineTo(x + 7, y - 1); ctx.stroke();
        }
      }
    });
    ctx.restore();

    // season particles
    const season = getSeason(st.month || 1);
    if (!particles.length || particles.season !== season.particle) { initParticles(season.particle); particles.season = season.particle; }
    ctx.save();
    particles.forEach((p) => {
      p.x += p.vx * dt * 26 * (season.particle === 'firefly' ? 0.4 : 1); p.y += p.vy * dt * 26 * (season.particle === 'firefly' ? 0.3 : 1);
      p.rot += p.vr * dt;
      if (p.y > LH + 10) { p.y = -10; p.x = Math.random() * LW; }
      if (p.x > LW + 10) p.x = -10; if (p.x < -10) p.x = LW + 10;
      if (season.particle === 'petal') {
        ctx.save(); ctx.translate(p.x + Math.sin(t + p.ph) * 8, p.y); ctx.rotate(p.rot);
        ctx.fillStyle = 'rgba(245,190,200,0.6)'; ctx.beginPath(); ctx.ellipse(0, 0, p.s, p.s * 0.5, 0, 0, 6.283); ctx.fill(); ctx.restore();
      } else if (season.particle === 'leaf') {
        ctx.save(); ctx.translate(p.x + Math.sin(t + p.ph) * 10, p.y); ctx.rotate(p.rot);
        ctx.fillStyle = 'rgba(230,150,50,0.6)'; ctx.beginPath(); ctx.ellipse(0, 0, p.s * 1.15, p.s * 0.5, 0, 0, 6.283); ctx.fill(); ctx.restore();
      } else if (season.particle === 'snow') {
        ctx.fillStyle = `rgba(235,245,250,${0.5 + 0.3 * Math.sin(p.ph + t * 2)})`; ctx.beginPath(); ctx.arc(p.x, p.y, p.s * 0.42, 0, 6.283); ctx.fill();
      } else if (season.particle === 'firefly') {
        const a = 0.3 + 0.7 * Math.abs(Math.sin(t * 1.6 + p.ph));
        const x = p.x + Math.sin(t * 0.5 + p.ph) * 30, y = p.y + Math.cos(t * 0.4 + p.ph * 2) * 20;
        const g = ctx.createRadialGradient(x, y, 0, x, y, 8);
        g.addColorStop(0, `rgba(230,255,150,${a})`); g.addColorStop(1, 'rgba(200,255,120,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 8, 0, 6.283); ctx.fill();
      }
    });
    ctx.restore();

    // march arrows
    for (let i = marches.length - 1; i >= 0; i--) {
      const m = marches[i]; const p = (now - m.t0) / m.dur;
      if (p >= 1.6) { marches.splice(i, 1); continue; }
      const cp = clamp01(p);
      const mx = (m.x0 + m.x1) / 2 + (m.y0 - m.y1) * 0.18, my = (m.y0 + m.y1) / 2 - (m.x1 - m.x0) * 0.18;
      ctx.save();
      ctx.strokeStyle = hexA(m.color, 0.85); ctx.lineWidth = 4; ctx.lineCap = 'round';
      ctx.setLineDash([12, 8]); ctx.lineDashOffset = -t * 60;
      ctx.beginPath(); ctx.moveTo(m.x0, m.y0); ctx.quadraticCurveTo(mx, my, m.x0 + (m.x1 - m.x0) * cp, m.y0 + (m.y1 - m.y0) * cp); ctx.stroke();
      ctx.setLineDash([]);
      // moving squad marker
      const q = bez(m.x0, m.y0, mx, my, m.x1, m.y1, cp);
      ctx.shadowColor = m.color; ctx.shadowBlur = 16;
      ctx.fillStyle = m.color; ctx.beginPath(); ctx.arc(q.x, q.y, 8, 0, 6.283); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#fff2cf'; ctx.font = '700 10px "Noto Sans KR",sans-serif'; ctx.textAlign = 'center'; ctx.fillText('⚔', q.x, q.y + 3.5);
      ctx.restore();
    }

    // cities
    const selected = st.selectedCity;
    D.CITIES.forEach((c) => {
      const cs = st.cities[c.id]; if (!cs) return;
      const fac = D.FACTIONS[cs.owner];
      const isSel = selected === c.id, isHov = hoverId === c.id;
      const isMine = cs.owner === st.faction;
      const r = cs.capital ? 22 : 18;
      ctx.save();
      ctx.translate(c.x, c.y + (isHov ? -1 : 0));
      // selected pulse ring
      if (isSel) {
        const pr = r + 12 + Math.sin(t * 3.2) * 3;
        ctx.strokeStyle = 'rgba(255,225,150,0.9)'; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(0, 0, pr, 0, 6.283); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,225,150,0.3)'; ctx.lineWidth = 8;
        ctx.beginPath(); ctx.arc(0, 0, pr, 0, 6.283); ctx.stroke();
      }
      // shadow
      ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.beginPath(); ctx.ellipse(2, r * 0.75, r * 1.05, r * 0.42, 0, 0, 6.283); ctx.fill();
      // glow for player owned
      ctx.shadowColor = fac.color; ctx.shadowBlur = isSel ? 16 : 8;
      // wall ring
      let g = ctx.createLinearGradient(-r, -r, r, r);
      g.addColorStop(0, '#6e6046'); g.addColorStop(0.5, '#3c3324'); g.addColorStop(1, '#1a150e');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, 6.283); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = fac.color; ctx.lineWidth = 4.5; ctx.beginPath(); ctx.arc(0, 0, r - 0.5, 0, 6.283); ctx.stroke();
      ctx.strokeStyle = 'rgba(245,228,180,0.65)'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(0, 0, r - 5, 0, 6.283); ctx.stroke();
      // battlements
      ctx.strokeStyle = 'rgba(245,228,180,0.45)'; ctx.lineWidth = 2;
      for (let k = 0; k < 12; k++) { const a = k / 12 * 6.283; ctx.beginPath(); ctx.moveTo(Math.cos(a) * (r - 3), Math.sin(a) * (r - 3)); ctx.lineTo(Math.cos(a) * (r - 8.5), Math.sin(a) * (r - 8.5)); ctx.stroke(); }
      // keep tower
      ctx.fillStyle = fac.dark; ctx.fillRect(-8, -8, 16, 16);
      ctx.fillStyle = fac.color; ctx.fillRect(-5, -5, 10, 10);
      ctx.fillStyle = 'rgba(255,240,200,0.9)'; ctx.beginPath(); ctx.arc(0, 0, 2.2, 0, 6.283); ctx.fill();
      // capital crown
      if (cs.capital) {
        ctx.fillStyle = '#ffd96a'; ctx.strokeStyle = '#5a3a0e'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(-9, -r - 4); ctx.lineTo(-6, -r - 12); ctx.lineTo(-2.5, -r - 7); ctx.lineTo(0, -r - 13); ctx.lineTo(2.5, -r - 7); ctx.lineTo(6, -r - 12); ctx.lineTo(9, -r - 4); ctx.closePath(); ctx.fill(); ctx.stroke();
      }
      // flag pole
      const ff = Math.sin(t * 3 + c.x * 0.05) * 2.5;
      ctx.strokeStyle = '#c9b88e'; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(r - 4, -r + 2); ctx.lineTo(r - 4, -r - 22); ctx.stroke();
      ctx.fillStyle = fac.color; ctx.beginPath(); ctx.moveTo(r - 4, -r - 22); ctx.lineTo(r + 13 + ff, -r - 18); ctx.lineTo(r + 11 + ff, -r - 9); ctx.lineTo(r - 4, -r - 12); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,240,200,0.9)'; ctx.font = '700 8px "Noto Serif KR",serif'; ctx.textAlign = 'center'; ctx.fillText(fac.emblem, r + 2 + ff * 0.4, -r - 13.5);
      // name plate
      const nm = c.name;
      const pw = Math.max(52, nm.length * 17 + 26), ph = 24;
      const px = -pw / 2, py = r + 8;
      ctx.fillStyle = 'rgba(12,9,5,0.86)';
      roundRect(ctx, px, py, pw, ph, 6); ctx.fill();
      ctx.strokeStyle = isSel ? '#ffe6a8' : hexA(fac.color, 0.85); ctx.lineWidth = isSel ? 1.8 : 1.3;
      roundRect(ctx, px, py, pw, ph, 6); ctx.stroke();
      ctx.fillStyle = '#f6ead0'; ctx.font = '800 15px "Noto Serif KR","Noto Serif CJK KR",serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(nm, 0, py + ph / 2 + 1);
      // troop badge
      const tr = Math.round(cs.troops / 100) * 100;
      const bw = 58, bx = -bw / 2, by = py + ph + 2;
      ctx.fillStyle = 'rgba(8,6,4,0.82)'; roundRect(ctx, bx, by, bw, 16, 4); ctx.fill();
      ctx.strokeStyle = 'rgba(217,178,95,0.28)'; ctx.lineWidth = 1; roundRect(ctx, bx, by, bw, 16, 4); ctx.stroke();
      ctx.fillStyle = isMine ? '#9fe6c4' : '#f0c9b8'; ctx.font = '700 10.5px "Noto Sans KR",sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('⚔ ' + tr.toLocaleString(), 0, by + 8.5);
      if (isHov && !isSel) { ctx.strokeStyle = 'rgba(255,230,170,0.6)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, 0, r + 7, 0, 6.283); ctx.stroke(); }
      ctx.restore();
    });

    // warm light & cloud shadows
    ctx.save();
    let lg = ctx.createRadialGradient(120, 40, 20, 120, 40, 760);
    lg.addColorStop(0, 'rgba(255,214,140,0.20)'); lg.addColorStop(0.5, 'rgba(255,190,100,0.06)'); lg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = lg; ctx.fillRect(0, 0, LW, LH);
    for (let i = 0; i < 2; i++) {
      const cx = ((t * (10 + i * 6) + i * 600) % (LW + 500)) - 250;
      const cy = 200 + i * 260;
      const cg = ctx.createRadialGradient(cx, cy, 0, cx, cy, 240);
      cg.addColorStop(0, 'rgba(0,0,0,0.20)'); cg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = cg; ctx.save(); ctx.translate(cx, cy); ctx.scale(1.9, 0.55); ctx.translate(-cx, -cy);
      ctx.beginPath(); ctx.arc(cx, cy, 240, 0, 6.283); ctx.fill(); ctx.restore();
    }
    ctx.restore();
    // golden dust motes
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 16; i++) {
      const x = ((i * 137.5 + t * (8 + i % 5)) % (LW + 40)) - 20;
      const y = ((i * 83.3 + Math.sin(t * 0.5 + i) * 30 + t * 4) % (LH + 20)) - 10;
      ctx.fillStyle = `rgba(255,210,130,${0.12 + 0.12 * Math.sin(t * 2 + i)})`;
      ctx.beginPath(); ctx.arc(x, y, 1.6 + (i % 3) * 0.6, 0, 6.283); ctx.fill();
    }
    ctx.restore();
  }
  function bez(x0, y0, cx, cy, x1, y1, tt) {
    const u = 1 - tt;
    return { x: u * u * x0 + 2 * u * tt * cx + tt * tt * x1, y: u * u * y0 + 2 * u * tt * cy + tt * tt * y1 };
  }
  function roundRect(c, x, y, w, h, r) {
    c.beginPath(); c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r);
    c.lineTo(x + w, y + h - r); c.quadraticCurveTo(x + w, y + h, x + w - r, y + h); c.lineTo(x + r, y + h);
    c.quadraticCurveTo(x, y + h, x, y + h - r); c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y); c.closePath();
  }
  function hexA(hex, a) {
    const h = hex.replace('#', '');
    const n = parseInt(h.length === 3 ? h.split('').map((x) => x + x).join('') : h, 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  }
  function clamp01(v) { return v < 0 ? 0 : (v > 1 ? 1 : v); }

  return {
    initTitle, initMap, resize, addMarch, cityAtClient, cityClientPos, getSeason,
    setStateGetter(fn) { getState = fn; },
    refresh() { try { resize(); } catch (e) {} },
    hexA, roundRect, CITY, LW, LH, getView: () => view
  };
})();
