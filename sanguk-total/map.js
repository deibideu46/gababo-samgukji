/* ============================================================
   《삼국 패권전》 v1.1 — 지도 · 타이틀 배경 렌더러
   - 30거점(1400×1100 논리 좌표) · 드래그 팬/휠·핀치 줌
   - 화면 고정 크기 라벨(이름+병력 배지 일체형) · 충돌 회피 선언(겹침 0)
   ============================================================ */
window.ST_MAP = (function () {
  'use strict';
  const D = window.ST_DATA;
  const LW = 1400, LH = 1100;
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
      // v1.3: 고밀도(dpr>1) 기기에서 캔버스가 좌상단 1/4만 그려지던 문제 수정 — CSS 크기 좌표로 전체를 그린다
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#0d0806'); g.addColorStop(0.42, '#2a160c'); g.addColorStop(0.62, '#5a2a12'); g.addColorStop(0.72, '#1a0e08'); g.addColorStop(1, '#070504');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      const sx = W * 0.70, sy = H * 0.40;
      let sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, H * 0.62);
      sg.addColorStop(0, 'rgba(255,226,160,0.95)'); sg.addColorStop(0.08, 'rgba(255,172,80,0.75)'); sg.addColorStop(0.3, 'rgba(210,88,30,0.28)'); sg.addColorStop(1, 'rgba(120,40,10,0)');
      ctx.fillStyle = sg; ctx.fillRect(0, 0, W, H);
      ctx.beginPath(); ctx.arc(sx, sy, H * 0.085, 0, 6.283); ctx.fillStyle = 'rgba(255,232,180,0.92)'; ctx.fill();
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
      ridge(ctx, H * 0.66, H * 0.30, 11, 'rgba(22,14,10,0.82)', 7);
      for (const m of mist) {
        m.x += m.sp * 0.6; if (m.x > 1.3) m.x = -0.4;
        const mx = m.x * W, my = m.y * H;
        const mg = ctx.createRadialGradient(mx, my, 0, mx, my, m.w * W * 0.5);
        mg.addColorStop(0, `rgba(200,160,110,${m.a})`); mg.addColorStop(1, 'rgba(200,160,110,0)');
        ctx.save(); ctx.translate(mx, my); ctx.scale(1, 0.18); ctx.translate(-mx, -my);
        ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(mx, my, m.w * W * 0.5, 0, 6.283); ctx.fill(); ctx.restore();
      }
      ridge(ctx, H * 0.78, H * 0.26, 23, '#150e0a', 6);
      ridge(ctx, H * 0.92, H * 0.22, 37, '#0d0907', 5);
      ctx.fillStyle = '#090605';
      const bx = W * 0.2, by = H * 0.855;
      for (let i = 0; i < 9; i++) {
        const px = bx + i * W * 0.018 + (i % 2) * 8, ph = 34 + (i % 3) * 10;
        ctx.fillRect(px, by - ph, 2.2, ph);
        const wave = Math.sin(t * 2.2 + i) * 3;
        ctx.beginPath(); ctx.moveTo(px + 2, by - ph); ctx.lineTo(px + 2 + 17, by - ph + 4 + wave); ctx.lineTo(px + 2 + 15, by - ph + 15 + wave); ctx.lineTo(px + 2, by - ph + 13); ctx.fill();
      }
      ctx.save(); ctx.globalCompositeOperation = 'multiply';
      for (let i = 0; i < 3; i++) {
        const cx = ((t * (7 + i * 3) + i * 400) % (W + 500)) - 250, cy = H * (0.34 + i * 0.07);
        const cg = ctx.createRadialGradient(cx, cy, 0, cx, cy, 260);
        cg.addColorStop(0, 'rgba(30,16,10,0.34)'); cg.addColorStop(1, 'rgba(30,16,10,0)');
        ctx.fillStyle = cg; ctx.save(); ctx.translate(cx, cy); ctx.scale(1.9, 0.5); ctx.translate(-cx, -cy);
        ctx.beginPath(); ctx.arc(cx, cy, 260, 0, 6.283); ctx.fill(); ctx.restore();
      }
      ctx.restore();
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
  // STRATEGIC MAP — world geometry (v1.1: 1400×1100)
  // ------------------------------------------------------------
  let canvas, ctx, staticCv;
  let view = { zoom: 1, cx: LW / 2, cy: LH / 2, scale: 1, fit: 1, ox: 0, oy: 0, cw: 0, ch: 0, dpr: 1, inited: false, userMoved: false };
  let getState = () => null, onSelect = () => {}, onBackground = () => {}, onFocusChange = () => {}, onDeselect = () => {};
  let hoverId = null, t0 = performance.now();
  let marches = [];
  let particles = [];
  let lastLabels = [];
  let lastBadges = [];
  // v1.14: 연결 강조(포커스) 모드 · 길 보기 토글('all' 전체 / 'only' 선택 거점 길만)
  let focusActive = false, roadMode = 'all';
  let lastLayout = { cw: 0, ch: 0, zoom: 1, scale: 1, ox: 0, oy: 0 };

  // 동해/남해(바다) — 해안선을 따라 오른쪽·아래쪽이 바다
  const SEA_POLY = [
    [1280, 0], [1255, 60], [1215, 120], [1180, 185], [1150, 250], [1130, 315], [1150, 365],
    [1200, 392], [1260, 400], [1310, 412], [1338, 430], [1325, 462], [1280, 482], [1215, 492],
    [1200, 540], [1215, 600], [1235, 660], [1250, 720], [1258, 780], [1245, 840], [1200, 895],
    [1130, 950], [1040, 1005], [955, 1045], [900, 1080], [880, 1100], [1400, 1100], [1400, 0]
  ];
  // 요동반도(바다 위 육지)
  const LIAODONG_POLY = [[1150, -10], [1400, -10], [1400, 150], [1350, 220], [1295, 238], [1240, 190], [1195, 120], [1160, 50]];

  const RIVERS = {
    yellow: { pts: [[40, 290], [130, 308], [230, 370], [330, 392], [420, 380], [500, 388], [575, 412], [650, 418], [730, 415], [800, 412], [870, 398], [940, 392], [1010, 386], [1080, 374], [1150, 362], [1208, 356]], label: '황하', lx: 690, ly: 398, rot: -0.02 },
    yangtze: { pts: [[90, 820], [190, 812], [290, 806], [390, 796], [480, 800], [560, 792], [640, 798], [720, 790], [800, 748], [870, 722], [940, 696], [1010, 676], [1070, 668], [1130, 640], [1190, 618], [1238, 602]], label: '장강', lx: 900, ly: 720, rot: 0.06 }
  };
  const MOUNTAINS = [
    [60, 470, 26], [72, 590, 30], [125, 645, 26], [62, 705, 26], [72, 845, 28], [118, 890, 24], [300, 660, 20],
    [425, 695, 20], [330, 500, 22], [450, 470, 18], [490, 520, 20],
    [700, 280, 20], [515, 335, 18], [665, 365, 18],
    [900, 110, 24], [1065, 92, 20], [855, 218, 18],
    [1040, 400, 18], [852, 500, 18],
    [530, 705, 18], [760, 762, 16], [556, 905, 20],
    [620, 965, 22], [705, 1000, 18], [900, 930, 22], [965, 1005, 18],
    [985, 818, 20], [1105, 560, 16], [1118, 885, 18], [1230, 80, 18]
  ];
  const FORESTS = [[235, 660], [420, 560], [525, 570], [880, 770], [1045, 590], [600, 930], [1010, 930], [1080, 140], [560, 465], [755, 318], [355, 880], [950, 250]];
  const REGION_LABELS = [
    ['유주', 1085, 100], ['하북', 735, 180], ['병주', 500, 205], ['요동', 1310, 70], ['관중', 335, 345], ['서량', 100, 250],
    ['중원', 655, 490], ['형주', 705, 770], ['강동', 1085, 795], ['회남', 1005, 540], ['서촉', 95, 640], ['교주', 655, 1045]
  ];

  function buildStatic() {
    const S = 2;
    staticCv = document.createElement('canvas');
    staticCv.width = LW * S; staticCv.height = LH * S;
    const c = staticCv.getContext('2d');
    c.scale(S, S);
    const rnd = mulberry(4242);
    // v1.8 지도 가독성: 배경 지형의 채도·명도·대비를 눌러(어두운 청회·세피아) 거점 노드·도로·라벨이 앞으로 튀어나오게 한다.
    //      도로는 여기 굽지 않고 drawFrame에서 매 프레임(선택 강조·공격 가능 표시) 그린다.
    let g = c.createLinearGradient(0, 0, LW, LH);
    g.addColorStop(0, '#132a36'); g.addColorStop(0.5, '#0d1f28'); g.addColorStop(1, '#07131a');
    c.fillStyle = g; c.fillRect(0, 0, LW, LH);
    // sea waves (muted)
    c.strokeStyle = 'rgba(150,190,205,0.045)'; c.lineWidth = 1;
    for (let i = 0; i < 110; i++) {
      const x = 900 + rnd() * 480, y = rnd() * LH;
      c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + 14, y - 5, x + 28, y); c.stroke();
    }
    // sea polygon — subtle depth gradient
    c.save();
    c.beginPath(); SEA_POLY.forEach((p, i) => (i === 0 ? c.moveTo(p[0], p[1]) : c.lineTo(p[0], p[1]))); c.closePath();
    g = c.createLinearGradient(1100, 0, 1400, LH);
    g.addColorStop(0, 'rgba(36,80,96,0.30)'); g.addColorStop(1, 'rgba(8,26,34,0.30)');
    c.fillStyle = g; c.fill();
    c.restore();
    // land (everything except SEA_POLY) — dark neutral charcoal
    c.save();
    c.beginPath(); c.rect(0, 0, LW, LH);
    c.moveTo(SEA_POLY[0][0], SEA_POLY[0][1]);
    for (let i = SEA_POLY.length - 1; i >= 0; i--) c.lineTo(SEA_POLY[i][0], SEA_POLY[i][1]);
    c.closePath();
    g = c.createLinearGradient(0, 0, LW, LH);
    g.addColorStop(0, '#2b2925'); g.addColorStop(0.45, '#292824'); g.addColorStop(0.72, '#242420'); g.addColorStop(1, '#1b1c1a');
    c.fillStyle = g; c.fill('evenodd');
    c.restore();
    // 요동반도 land
    c.save();
    c.beginPath(); LIAODONG_POLY.forEach((p, i) => (i === 0 ? c.moveTo(p[0], p[1]) : c.lineTo(p[0], p[1]))); c.closePath();
    g = c.createLinearGradient(1150, 0, 1400, 240);
    g.addColorStop(0, '#292924'); g.addColorStop(1, '#202120');
    c.fillStyle = g; c.fill();
    c.restore();
    // coast shadow + foam (muted)
    c.save(); c.shadowColor = 'rgba(0,0,0,0.6)'; c.shadowBlur = 20; c.shadowOffsetX = -6; c.shadowOffsetY = 4;
    c.strokeStyle = 'rgba(126,162,172,0.30)'; c.lineWidth = 2;
    c.beginPath(); SEA_POLY.slice(0, 26).forEach((p, i) => (i === 0 ? c.moveTo(p[0], p[1]) : c.lineTo(p[0], p[1]))); c.stroke();
    c.beginPath(); LIAODONG_POLY.slice(2).forEach((p, i) => (i === 0 ? c.moveTo(p[0], p[1]) : c.lineTo(p[0], p[1]))); c.stroke();
    c.restore();
    // warm sunlight wash (subtle)
    g = c.createRadialGradient(380, 300, 40, 380, 300, 900);
    g.addColorStop(0, 'rgba(205,165,95,0.12)'); g.addColorStop(0.5, 'rgba(150,115,65,0.05)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.fillRect(0, 0, LW, LH);
    // terrain blotches (very low contrast — keeps texture without competing with nodes)
    for (let i = 0; i < 240; i++) {
      const x = rnd() * LW, y = rnd() * LH, r = 26 + rnd() * 70;
      const col = rnd() < 0.5 ? '96,104,76' : (rnd() < 0.5 ? '118,104,78' : '12,12,12');
      const bg = c.createRadialGradient(x, y, 0, x, y, r);
      bg.addColorStop(0, `rgba(${col},${0.02 + rnd() * 0.032})`); bg.addColorStop(1, `rgba(${col},0)`);
      c.fillStyle = bg; c.beginPath(); c.arc(x, y, r, 0, 6.283); c.fill();
    }
    // grain dots
    for (let i = 0; i < 1300; i++) {
      c.fillStyle = `rgba(${rnd() < 0.5 ? '0,0,0' : '255,240,200'},${0.012 + rnd() * 0.016})`;
      c.fillRect(rnd() * LW, rnd() * LH, 1 + rnd() * 1.4, 1 + rnd() * 1.4);
    }
    // rivers — muted teal so terrain reads as a dark map, not a painting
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
      // v1.21: 강물 물줄기를 한 단계 더 또렷하게 — 외곽·본줄기·안쪽 폭을 소폭 키우고(노랑 강 대비 +2px, 장강 +2px)
      //        청람색 채도·불투명도를 올려 전체 보기·확대 모두에서 지형이 읽히게. 배경 층 유지(도로·거점 라벨보다 아래).
      drawPath(k === 'yellow' ? 15.5 : 18.5, 'rgba(2,7,13,0.62)');
      drawPath(k === 'yellow' ? 11 : 12.5, 'rgba(15,58,100,0.90)');
      drawPath(k === 'yellow' ? 6.6 : 7.8, 'rgba(40,104,160,0.84)');
      drawPath(1.6, 'rgba(154,208,248,0.26)');
      c.restore();
    });
    // forests
    FORESTS.forEach(([fx, fy]) => drawTree(c, fx, fy, 8 + rnd() * 2.6, rnd));
    // mountains
    MOUNTAINS.slice().sort((a, b) => a[1] - b[1]).forEach(([mx, my, ms]) => drawMount(c, mx, my, ms * 0.9, rnd));
    // region labels (faint — orientation only)
    c.save();
    c.font = '600 26px "Noto Serif KR","Noto Serif CJK KR",serif';
    c.fillStyle = 'rgba(232,220,196,0.11)'; c.textAlign = 'center'; c.textBaseline = 'middle';
    REGION_LABELS.forEach(([t, x, y]) => { c.save(); c.translate(x, y); c.fillText(t, 0, 0); c.restore(); });
    c.font = '600 17px "Noto Serif KR","Noto Serif CJK KR",serif';
    c.fillStyle = 'rgba(162,212,250,0.38)';   // v1.21: 강 이름 글자 한 단계 선명하게
    ['yellow', 'yangtze'].forEach((k) => { const R = RIVERS[k]; c.save(); c.translate(R.lx, R.ly); c.rotate(R.rot); c.fillText(R.label, 0, 0); c.restore(); });
    c.restore();
    // compass (top-right on sea)
    c.save(); c.translate(1345, 130);
    c.strokeStyle = 'rgba(238,215,160,0.42)'; c.fillStyle = 'rgba(238,215,160,0.6)'; c.lineWidth = 1.5;
    c.beginPath(); c.arc(0, 0, 24, 0, 6.283); c.stroke();
    c.beginPath(); c.arc(0, 0, 18, 0, 6.283); c.stroke();
    c.beginPath(); c.moveTo(0, -30); c.lineTo(6, 4); c.lineTo(0, -2); c.lineTo(-6, 4); c.closePath(); c.fill();
    c.font = '700 13px "Noto Serif KR",serif'; c.textAlign = 'center'; c.fillText('北', 0, 30);
    c.restore();
    // frame ornaments
    c.strokeStyle = 'rgba(217,178,95,0.42)'; c.lineWidth = 2; c.strokeRect(8, 8, LW - 16, LH - 16);
    c.strokeStyle = 'rgba(217,178,95,0.2)'; c.lineWidth = 1; c.strokeRect(13, 13, LW - 26, LH - 26);
    c.strokeStyle = 'rgba(217,178,95,0.55)'; c.lineWidth = 2.5;
    [[16, 16, 1, 1], [LW - 16, 16, -1, 1], [16, LH - 16, 1, -1], [LW - 16, LH - 16, -1, -1]].forEach(([x, y, sx, sy]) => {
      c.beginPath(); c.moveTo(x + 26 * sx, y); c.lineTo(x, y); c.lineTo(x, y + 26 * sy); c.stroke();
    });
    // vignette inside map (stronger — pushes terrain back)
    g = c.createRadialGradient(LW / 2, LH / 2, 380, LW / 2, LH / 2, 980);
    g.addColorStop(0, 'rgba(0,0,0,0.05)'); g.addColorStop(0.65, 'rgba(0,0,0,0.22)'); g.addColorStop(1, 'rgba(0,0,0,0.6)');
    c.fillStyle = g; c.fillRect(0, 0, LW, LH);
  }
  function drawMount(c, x, y, s, rnd) {
    c.save();
    const mg = c.createRadialGradient(x, y + s * 0.25, 0, x, y + s * 0.25, s * 1.5);
    mg.addColorStop(0, 'rgba(150,140,120,0.07)'); mg.addColorStop(1, 'rgba(150,140,120,0)');
    c.fillStyle = mg; c.beginPath(); c.ellipse(x, y + s * 0.25, s * 1.6, s * 0.5, 0, 0, 6.283); c.fill();
    for (let k = 0; k < 2; k++) {
      const ox = k === 0 ? -s * 0.45 : s * 0.42, oy = k === 0 ? s * 0.08 : 0;
      const h = s * (k === 0 ? 0.95 : 1.25);
      const w = s * (k === 0 ? 0.85 : 1.0);
      const g = c.createLinearGradient(x + ox - w, y + oy - h, x + ox + w, y + oy);
      g.addColorStop(0, '#474234'); g.addColorStop(0.45, '#2c2921'); g.addColorStop(1, '#12100c');
      c.beginPath(); c.moveTo(x + ox - w, y + oy); c.lineTo(x + ox, y + oy - h); c.lineTo(x + ox + w, y + oy); c.closePath();
      c.fillStyle = g; c.fill();
      c.strokeStyle = 'rgba(8,7,5,0.5)'; c.lineWidth = 1.1; c.stroke();
      c.beginPath(); c.moveTo(x + ox - w * 0.15, y + oy - h * 0.72); c.lineTo(x + ox - w * 0.55, y + oy - h * 0.12); c.strokeStyle = 'rgba(220,200,160,0.10)'; c.lineWidth = 1.4; c.stroke();
    }
    c.restore();
  }
  function drawTree(c, x, y, r, rnd) {
    c.save();
    c.fillStyle = 'rgba(0,0,0,0.25)';
    c.beginPath(); c.ellipse(x + 2, y + r * 0.8, r * 1.05, r * 0.4, 0, 0, 6.283); c.fill();
    const g = c.createRadialGradient(x - r * 0.35, y - r * 0.4, 1, x, y, r * 1.15);
    g.addColorStop(0, '#3a452f'); g.addColorStop(0.55, '#252e20'); g.addColorStop(1, '#10150e');
    c.fillStyle = g;
    c.beginPath(); c.arc(x, y, r, 0, 6.283); c.fill();
    c.beginPath(); c.arc(x - r * 0.5, y + r * 0.25, r * 0.62, 0, 6.283); c.fill();
    c.beginPath(); c.arc(x + r * 0.55, y + r * 0.2, r * 0.58, 0, 6.283); c.fill();
    c.restore();
  }

  // ------------------------------------------------------------
  // CAMERA (pan / zoom)
  // ------------------------------------------------------------
  function applyView() {
    view.scale = view.fit * view.zoom;
    view.ox = view.cw / 2 - view.cx * view.scale;
    view.oy = view.ch / 2 - view.cy * view.scale;
  }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function clampView() {
    view.zoom = clamp(view.zoom, 1, 4);
    view.scale = view.fit * view.zoom;
    const hw = view.cw / 2 / view.scale, hh = view.ch / 2 / view.scale;
    if (hw * 2 >= LW) view.cx = LW / 2; else view.cx = clamp(view.cx, hw - 30, LW - hw + 30);
    if (hh * 2 >= LH) view.cy = LH / 2; else view.cy = clamp(view.cy, hh - 30, LH - hh + 30);
  }
  function defaultView() {
    const st = getState();
    const small = view.cw < 620;
    view.zoom = small ? (view.cw < 480 ? 2.05 : 1.9) : 1;
    view.scale = view.fit * view.zoom;
    const c = small && st && st.selectedCity ? CITY[st.selectedCity] : null;
    view.cx = c ? c.x : LW / 2; view.cy = c ? c.y : LH / 2;
    clampView(); applyView();
  }
  function zoomAt(px, py, nz) {
    nz = clamp(nz, 1, 4);
    const wx = (px - view.ox) / view.scale, wy = (py - view.oy) / view.scale;
    view.zoom = nz;
    view.scale = view.fit * nz;
    view.cx = wx - (px - view.cw / 2) / view.scale;
    view.cy = wy - (py - view.ch / 2) / view.scale;
    view.userMoved = true;
    clampView(); applyView();
  }
  function zoomBy(f, px, py) { zoomAt(px == null ? view.cw / 2 : px, py == null ? view.ch / 2 : py, view.zoom * f); }
  function fitAll() { view.zoom = 1; view.cx = LW / 2; view.cy = LH / 2; view.userMoved = true; clampView(); applyView(); }
  function centerOn(cid, zoom) {
    const c = CITY[cid]; if (!c) return;
    if (zoom) view.zoom = clamp(zoom, 1, 4);
    view.cx = c.x; view.cy = c.y; view.userMoved = true;
    clampView(); applyView();
  }
  function resetView() { view.userMoved = false; resize(); }

  // ------------------------------------------------------------
  // MAP RUNTIME
  // ------------------------------------------------------------
  // ------------------------------------------------------------
  // v1.4: 가장자리 마커 안전 클램프 · 표지 마진 · 균일 터치 타깃
  // ------------------------------------------------------------
  const EDGE = 6;          // 표지(라벨)가 캔버스 가장자리에서 잘리지 않도록 두는 최소 여백(css px)
  const HIT_R_CSS = 26;    // 도시 마커·표지 공통 히트 반지름(css px) — 지름 52px ≥ 모바일 44px
  // 도시 마커의 화면 좌표 — 뷰포트 가장자리에서 아이콘(깃발·왕관 포함)이 잘리지 않게 안쪽으로 클램프
  function markerScreen(c, cs) {
    const rawX = view.ox + c.x * view.scale, rawY = view.oy + c.y * view.scale;
    // v1.8: 노드 마커는 화면 px 고정 크기(수도 25 · 일반 21) — rs도 같은 화면 px 반지름 사용
    const rs = cs.capital ? 25 : 21;
    const inside = rawX >= -rs && rawX <= view.cw + rs && rawY >= -rs && rawY <= view.ch + rs;
    const M = rs + Math.max(8, 16 * view.scale);
    const sx = inside ? clamp(rawX, M, Math.max(M, view.cw - M)) : rawX;
    const sy = inside ? clamp(rawY, M, Math.max(M, view.ch - M)) : rawY;
    return { sx, sy, rawX, rawY, rs, inside, clamped: inside && (sx !== rawX || sy !== rawY) };
  }
  function garrisonCount(st, cid) {
    if (!st || !st.officers) return -1;
    const own = st.cities[cid] ? st.cities[cid].owner : null;
    let n = 0;
    for (const id in st.officers) { const o = st.officers[id]; if (o && o.alive && o.faction === own && o.city === cid) n++; }
    return n;
  }
  // v1.13: 클릭·호버 판정 — 라벨과 노드가 떨어져 있어도 헷갈리지 않게
  //   ① 마커 중심(시각 반지름 안) 최근접 우선 → ② 라벨 판(확장 4px) → ③ 라벨↔자기 마커 리더선 복도(폭 9px) → ④ 마커 히트 반경(최근접) → ⑤ 라벨 확장 터치 밴드(높이 44px)
  function segDist(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1; const l2 = dx * dx + dy * dy;
    let t = l2 ? ((px - x1) * dx + (py - y1) * dy) / l2 : 0; t = t < 0 ? 0 : (t > 1 ? 1 : t);
    return Math.hypot(px - (x1 + dx * t), py - (y1 + dy * t));
  }
  function hitCityCss(cssX, cssY) {
    const st = getState(); if (!st) return null;
    const labels = (labelCache && labelCache.out) || [];
    const drawn = labels.filter((L) => L.drawn);
    // ① 마커 중심에 직접 닿은 클릭 — 가장 가까운 마커가 이긴다
    let mkBest = null, mkD = 1e9;
    for (const c of D.CITIES) {
      const cs = st.cities[c.id]; if (!cs) continue;
      const mk = markerScreen(c, cs); if (!mk.inside) continue;
      const d = Math.hypot(cssX - mk.sx, cssY - mk.sy);
      if (d <= mk.rs + 1 && d < mkD) { mkD = d; mkBest = c.id; }
    }
    if (mkBest) return mkBest;
    // ② 라벨 판(확장 4px) — 가장 가까운 라벨
    const LPAD = 4;
    let best = null, bd = 1e9;
    for (const L of drawn) {
      const cx = L.x + L.w / 2, cy = L.y + L.h / 2;
      if (Math.abs(cssX - cx) <= L.w / 2 + LPAD && Math.abs(cssY - cy) <= L.h / 2 + LPAD) {
        const d = Math.abs(cssX - cx) + Math.abs(cssY - cy) * 0.4;
        if (d < bd) { bd = d; best = L.id; }
      }
    }
    if (best) return best;
    // ③ v1.16: 마커 히트 반경을 리더선 복도보다 먼저 — 반경 안이면 중심 최근접 마커가 이긴다.
    //        (양양 리더선 부근을 누르려다 옆 강릉 마커에 닿는 오선택을 막는 히트 영역 분리)
    let m2 = null, bd2 = 1e9;
    for (const c of D.CITIES) {
      const cs = st.cities[c.id]; if (!cs) continue;
      const mk = markerScreen(c, cs); if (!mk.inside) continue;
      const d = Math.hypot(cssX - mk.sx, cssY - mk.sy);
      if (d <= HIT_R_CSS && d < bd2) { bd2 = d; m2 = c.id; }
    }
    if (m2) return m2;
    // ④ 리더선 복도 — 라벨 가장자리와 자기 마커를 잇는 선 주변은 그 라벨의 거점 (마커 히트 반경 밖에서만)
    let lead = null, ld = 1e9;
    for (const L of drawn) {
      const nx = clamp(L.sx, L.x, L.x + L.w), ny = clamp(L.sy, L.y, L.y + L.h);
      if ((L.sx - nx) * (L.sx - nx) + (L.sy - ny) * (L.sy - ny) < 1) continue;
      const dd = segDist(cssX, cssY, nx, ny, L.sx, L.sy);
      if (dd <= 9 && dd < ld) { ld = dd; lead = L.id; }
    }
    if (lead) return lead;
    // ④b v1.14: 이웃 연결 배지(이동/공격/동맹/연결) 판
    for (const b of lastBadges) {
      if (cssX >= b.x && cssX <= b.x + b.w && cssY >= b.y && cssY <= b.y + b.h) return b.id;
    }
    // ⑤ 라벨 확장 터치 밴드(높이 44px)
    bd = 1e9;
    for (const L of drawn) {
      const cx = L.x + L.w / 2, cy = L.y + L.h / 2;
      const dx = Math.abs(cssX - cx), dy = Math.abs(cssY - cy);
      if (dx <= L.w / 2 + 2 && dy <= Math.max(L.h / 2, 22)) {
        const d = dx + dy * 0.4;
        if (d < bd) { bd = d; best = L.id; }
      }
    }
    return best;
  }

  function initMap(cv, callbacks) {
    canvas = cv; ctx = cv.getContext('2d');
    if (callbacks) {
      onSelect = callbacks.onSelect || onSelect;
      onBackground = callbacks.onBackground || onBackground;
      onFocusChange = callbacks.onFocusChange || onFocusChange;
      onDeselect = callbacks.onDeselect || onDeselect;
    }
    if (!staticCv) buildStatic();
    resize();
    window.addEventListener('resize', resize);
    const local = (ev) => { const r = canvas.getBoundingClientRect(); return { x: ev.clientX - r.left, y: ev.clientY - r.top }; };
    const hit = (ev) => { const p = local(ev); return hitCityCss(p.x, p.y); };

    const pointers = new Map();
    let drag = null, pinch = null;
    canvas.addEventListener('pointerdown', (ev) => {
      try { canvas.setPointerCapture(ev.pointerId); } catch (e) {}
      pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      if (pointers.size === 1) {
        drag = { x: ev.clientX, y: ev.clientY, cx: view.cx, cy: view.cy, moved: false };
      } else if (pointers.size === 2) {
        const ps = Array.from(pointers.values());
        pinch = { d: Math.hypot(ps[0].x - ps[1].x, ps[0].y - ps[1].y), zoom: view.zoom, cx: view.cx, cy: view.cy,
          mx: (ps[0].x + ps[1].x) / 2, my: (ps[0].y + ps[1].y) / 2 };
        drag = null;
      }
    });
    canvas.addEventListener('pointermove', (ev) => {
      if (!pointers.has(ev.pointerId)) {
        // hover only (no button)
        const id = hit(ev);
        if (id !== hoverId) { hoverId = id; canvas.style.cursor = id ? 'pointer' : (view.zoom > 1 ? 'grab' : 'default'); }
        return;
      }
      pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      if (pointers.size === 2 && pinch) {
        const ps = Array.from(pointers.values());
        const d = Math.hypot(ps[0].x - ps[1].x, ps[0].y - ps[1].y);
        const mx = (ps[0].x + ps[1].x) / 2, my = (ps[0].y + ps[1].y) / 2;
        const r = canvas.getBoundingClientRect();
        const nz = clamp(pinch.zoom * (d / Math.max(10, pinch.d)), 1, 4);
        view.zoom = nz; view.scale = view.fit * nz;
        view.cx = pinch.cx - (mx - r.left - view.cw / 2) / view.scale;
        view.cy = pinch.cy - (my - r.top - view.ch / 2) / view.scale;
        view.userMoved = true;
        clampView(); applyView();
      } else if (drag) {
        const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
        if (Math.hypot(dx, dy) > 6) drag.moved = true;
        if (drag.moved) {
          if (view.zoom <= 1) { view.zoom = 1; }
          view.cx = drag.cx - dx / view.scale;
          view.cy = drag.cy - dy / view.scale;
          view.userMoved = true;
          clampView(); applyView();
          canvas.style.cursor = 'grabbing';
        }
      }
    });
    const endPointer = (ev) => {
      if (!pointers.has(ev.pointerId)) return;
      pointers.delete(ev.pointerId);
      if (pointers.size < 2) pinch = null;
      if (drag) {
        const wasMoved = drag.moved; drag = null;
        canvas.style.cursor = view.zoom > 1 ? 'grab' : 'default';
        if (!wasMoved) { const id = hit(ev); if (id) onSelect(id); else onBackground(); }
      }
    };
    canvas.addEventListener('pointerup', endPointer);
    canvas.addEventListener('pointercancel', (ev) => { pointers.delete(ev.pointerId); drag = null; pinch = null; });
    canvas.addEventListener('pointerleave', () => { hoverId = null; });
    canvas.addEventListener('wheel', (ev) => {
      ev.preventDefault();
      const r = canvas.getBoundingClientRect();
      const f = ev.deltaY < 0 ? 1.16 : 1 / 1.16;
      zoomAt(ev.clientX - r.left, ev.clientY - r.top, view.zoom * f);
    }, { passive: false });

    const zi = document.getElementById('mz-in'); if (zi) zi.addEventListener('click', () => zoomBy(1.35));
    const zo = document.getElementById('mz-out'); if (zo) zo.addEventListener('click', () => zoomBy(1 / 1.35));
    const zf = document.getElementById('mz-fit'); if (zf) zf.addEventListener('click', () => fitAll());
    // v1.14: 길 보기 토글 · 연결 강조 해제
    const zr = document.getElementById('mz-road'); if (zr) zr.addEventListener('click', () => { setRoadMode(roadMode === 'only' ? 'all' : 'only'); });
    const fc = document.getElementById('map-focus-chip'); if (fc) fc.addEventListener('click', (ev) => { ev.stopPropagation(); clearFocus(); onDeselect(); });
    syncFocusUI();

    initParticles('spring');
    let last = performance.now();
    function loop(now) {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const scr = document.getElementById('scr-game');
      if (scr && scr.classList.contains('active')) drawFrame(now, dt);
      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
  }
  function resize() {
    if (!canvas) return;
    const r = canvas.getBoundingClientRect();
    const cw = Math.max(200, r.width), ch = Math.max(200, r.height);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const need = Math.round(cw * dpr) !== canvas.width || Math.round(ch * dpr) !== canvas.height;
    if (need) { canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr); }
    const sizeChanged = Math.abs(cw - view.cw) > 2 || Math.abs(ch - view.ch) > 2;
    view.cw = cw; view.ch = ch; view.dpr = dpr; view.fit = Math.min(cw / LW, ch / LH);
    if (!view.inited || !view.userMoved) { view.inited = true; defaultView(); return; }
    if (sizeChanged) { view.scale = view.fit * view.zoom; clampView(); applyView(); }
  }
  function initParticles(season) {
    const rnd = Math.random;
    particles = Array.from({ length: 52 }, () => ({
      x: rnd() * LW, y: rnd() * LH, vx: (0.6 + rnd() * 1.4) * (season === 'winter' ? -1 : 1), vy: 0.5 + rnd() * 1.3,
      s: 2 + rnd() * 4, ph: rnd() * 6.28, rot: rnd() * 6.28, vr: (rnd() - 0.5) * 1.5
    }));
  }
  function getSeason(month) { return D.SEASONS.find((s) => month >= s.from && month <= s.to) || D.SEASONS[0]; }
  function addMarch(fromId, toId, color, label) {
    const a = CITY[fromId], b = CITY[toId];
    if (!a || !b) return;
    marches.push({ x0: a.x, y0: a.y, x1: b.x, y1: b.y, color: color || '#d9b25f', t0: performance.now(), dur: 1900, label: label || '' });
  }
  function cityAtClient(cx, cy) {
    if (!canvas) return null;
    const r = canvas.getBoundingClientRect();
    return hitCityCss(cx - r.left, cy - r.top);
  }
  function cityClientPos(id) {
    const c = CITY[id]; const st = getState(); const cs = st && st.cities ? st.cities[id] : null;
    const r = canvas.getBoundingClientRect();
    const mk = cs ? markerScreen(c, cs) : { sx: view.ox + c.x * view.scale, sy: view.oy + c.y * view.scale };
    return { x: r.left + mk.sx, y: r.top + mk.sy };
  }
  function cityScreenPos(id) {
    const c = CITY[id]; if (!c) return null;
    return { x: view.ox + c.x * view.scale, y: view.oy + c.y * view.scale };
  }

  // ------------------------------------------------------------
  // LABEL LAYOUT (screen space, constant size, collision-free)
  // v1.2: 전체 보기에서도 30/30 전부 표시 — 자리가 없으면 축약 알약(색 점 + 이름)으로 폴백,
  //       토스트·줌 버튼·AP 팝오버 등 DOM 오버레이도 장애물로 피한다.
  // ------------------------------------------------------------
  const FONT_NAME = '800 12.5px "Noto Serif KR","Noto Serif CJK KR",serif';
  const FONT_TROOP = '700 10.5px "Noto Sans KR","Noto Sans CJK KR",sans-serif';
  const FONT_PILL = '800 11px "Noto Serif KR","Noto Serif CJK KR",serif';
  const PLATE_H = 36;
  const PILL_H = 18;
  let labelCache = { key: '', out: [] };
  function rectHit(a, b) { return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y; }
  function circleRectHit(cx, cy, r, rect) {
    const nx = clamp(cx, rect.x, rect.x + rect.w), ny = clamp(cy, rect.y, rect.y + rect.h);
    return (cx - nx) * (cx - nx) + (cy - ny) * (cy - ny) < r * r;
  }
  // v1.8: 세력 관계 — 내 거점(me) · 동맹(ally) · 교전(war) · 중립(neutral) · 인접 공격 가능(attack)
  function relationOf(st, owner) {
    if (!st || !owner) return 'neutral';
    if (owner === st.faction) return 'me';
    return (st.rel && st.rel[st.faction] && st.rel[st.faction][owner]) || 'neutral';
  }
  function attackableSet(st) {
    const set = {};
    if (!st || !st.cities) return set;
    Object.keys(st.cities).forEach((id) => {
      const cs = st.cities[id]; if (!cs || cs.owner === st.faction) return;
      if (relationOf(st, cs.owner) === 'ally') return;
      if ((D.CITY_NEIGHBORS[id] || []).some((n) => st.cities[n] && st.cities[n].owner === st.faction)) set[id] = 1;
    });
    return set;
  }
  function isUndefendedCity(st, cid) {
    const cs = st && st.cities ? st.cities[cid] : null;
    if (!cs || cs.owner !== st.faction) return false;
    return garrisonCount(st, cid) === 0 || cs.troops <= 0;
  }

  // ------------------------------------------------------------
  // v1.14: 연결 관계 분류 · 포커스(연결 강조) 상태
  //  · move   = 아군↔아군 (이동/지원)      → 밝은 금색/호박색 실선
  //  · attack = 아군↔적(동맹 제외) 공격 가능 → 굵은 선홍색 점선 + 적 방향 화살표
  //  · ally   = 아군↔동맹                  → 밝은 청록색 이중선
  //  · other  = 타 세력↔타 세력             → 밝은 은백/연청색 실선
  // ------------------------------------------------------------
  function pairCat(st, oa, ob) {
    const my = st && st.faction;
    if (!oa || !ob) return 'other';
    const am = oa === my, bm = ob === my;
    if (am && bm) return 'move';
    if (am !== bm) {
      const other = am ? ob : oa;
      return relationOf(st, other) === 'ally' ? 'ally' : 'attack';
    }
    return 'other';
  }
  function neighborInfo(st, fid) {
    const out = {};
    if (!st || !st.cities || !fid || !st.cities[fid]) return out;
    (D.CITY_NEIGHBORS[fid] || []).forEach((nid) => {
      const sa = st.cities[fid], sb = st.cities[nid];
      if (!sa || !sb) return;
      out[nid] = pairCat(st, sa.owner, sb.owner);
    });
    return out;
  }
  // 선택 거점(패널에 열린 거점)을 포커스로 고정한 상태인가 — '선택 해제' 또는 바탕 클릭으로 풀린다
  function pinnedFocusId(st) {
    if (!st || !st.cities) return null;
    const id = st.selectedCity;
    if (!id || !st.cities[id]) return null;
    if (focusActive || roadMode === 'only') return id;
    return null;
  }
  // 실제로 연결 강조를 그릴 중심 거점 — 고정 포커스가 없으면 평소에는 호버 미리보기
  function effFocus(st) {
    if (!st || !st.cities) return null;
    const pin = pinnedFocusId(st);
    if (pin) return pin;
    if (!focusActive && roadMode === 'all' && hoverId && st.cities[hoverId]) return hoverId;
    return null;
  }
  function focusStateNow(st) {
    const eff = effFocus(st);
    const pin = pinnedFocusId(st);
    return { active: focusActive, pinned: pin, eff, roadMode, neighbors: eff ? neighborInfo(st, eff) : {} };
  }
  function syncFocusUI() {
    const st = getState();
    const pin = pinnedFocusId(st);
    const chip = document.getElementById('map-focus-chip');
    if (chip) {
      const show = !!(pin && (focusActive || roadMode === 'only'));
      if (chip.hidden === show) chip.hidden = !show;
      if (show) {
        const nm = CITY[pin] ? CITY[pin].name : '';
        const nmEl = document.getElementById('map-focus-name');
        if (nmEl && nmEl.textContent !== nm) nmEl.textContent = nm;
        const lbl = document.getElementById('map-focus-lbl');
        if (lbl) { const t = roadMode === 'only' ? '연결만 보기' : '연결 강조'; if (lbl.textContent !== t) lbl.textContent = t; }
      }
    }
    const rb = document.getElementById('mz-road');
    if (rb) {
      const only = roadMode === 'only';
      const txt = only ? '길: 선택만' : '길: 전체';
      if (rb.textContent !== txt) rb.textContent = txt;
      rb.classList.toggle('on', only);
      rb.setAttribute('aria-pressed', only ? 'true' : 'false');
      rb.title = only ? '길: 선택만 — 선택한 거점에 이어진 길만 표시 (눌러서 전체 길 보기)' : '길: 전체 — 모든 길 표시 (눌러서 선택한 거점의 길만 보기)';
    }
  }
  function focusCity(cid, opts) {
    const st = getState();
    if (!st || !st.cities || !cid || !CITY[cid] || !st.cities[cid]) return;
    focusActive = true;
    if (opts && opts.center && view.zoom > 1.02) centerOn(cid);
    syncFocusUI();
    onFocusChange(focusStateNow(st));
  }
  function clearFocus() {
    const st = getState();
    const was = focusActive || roadMode !== 'all';
    focusActive = false; roadMode = 'all';
    syncFocusUI();
    if (was) onFocusChange(focusStateNow(st));
  }
  function setRoadMode(m) {
    roadMode = m === 'only' ? 'only' : 'all';
    const st = getState();
    syncFocusUI();
    onFocusChange(focusStateNow(st));
  }

  // DOM 오버레이(토스트·줌 버튼·지도 제목/팁·범례·AP 팝오버)를 캔버스 좌표 장애물로 수집
  function domObstacles() {
    const out = [];
    if (!canvas) return out;
    const cr = canvas.getBoundingClientRect();
    const sel = ['#toast-layer', '#map-zoom', '#mz-road', '#map-focus-chip', '.map-title', '#map-tip', '#map-legend', '#ap-pop'];
    for (const s of sel) {
      const el = document.querySelector(s);
      if (!el || el.hidden) continue;
      if (s === '#toast-layer' && !el.children.length) continue;
      let cs; try { cs = getComputedStyle(el); } catch (e) { continue; }
      if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') continue;
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      const x = r.left - cr.left, y = r.top - cr.top;
      if (x + r.width < 0 || y + r.height < 0 || x > cr.width || y > cr.height) continue;
      out.push({ x: x - 3, y: y - 3, w: r.width + 6, h: r.height + 6 });
    }
    return out;
  }
  function labelDigest(st, domObs) {
    let k = view.cw + '|' + Math.round(view.ch) + '|' + view.zoom.toFixed(3) + '|' + view.ox.toFixed(1) + '|' + view.oy.toFixed(1) + '|' + (st.selectedCity || '') + '|' + (hoverId || '') + '|';
    for (const c of D.CITIES) { const cs = st.cities[c.id]; k += cs ? (cs.owner + ',' + Math.round(cs.troops) + ',' + (cs.owner === st.faction ? ((garrisonCount(st, c.id) === 0 || cs.troops <= 0) ? 'E' : 'g') : '') + ',' + (cs.capital ? 'C' : '') + ',' + relationOf(st, cs.owner).slice(0, 2) + ',') : 'x,'; }
    for (const o of domObs) k += Math.round(o.x) + ',' + Math.round(o.y) + ',' + Math.round(o.w) + ',' + Math.round(o.h) + ';';
    return k;
  }

  // v1.16: 도로(가도) 위에 라벨이 얹히지 않도록 — 도로 곡선을 화면 좌표로 샘플링해 24px 격자 버킷에 담는다.
  //        후보 라벨 판과 겹치는 도로 샘플이 있으면 감점하고, 도로를 피한 자리가 있으면 그쪽을 우선 선택.
  function buildRoadGrid() {
    const CELL = 24, grid = new Map();
    const add = (x, y) => {
      const k = Math.floor(x / CELL) + ',' + Math.floor(y / CELL);
      let arr = grid.get(k); if (!arr) { arr = []; grid.set(k, arr); }
      arr.push(x, y);
    };
    const seen = {};
    Object.keys(D.CITY_NEIGHBORS).forEach((id) => {
      (D.CITY_NEIGHBORS[id] || []).forEach((nid) => {
        const k = id < nid ? id + '|' + nid : nid + '|' + id;
        if (seen[k]) return; seen[k] = 1;
        const a = CITY[id], b = CITY[nid]; if (!a || !b) return;
        const cc = roadCurve(a, b);
        const ax = view.ox + a.x * view.scale, ay = view.oy + a.y * view.scale;
        const bx = view.ox + b.x * view.scale, by = view.oy + b.y * view.scale;
        const cx = view.ox + cc.mx * view.scale, cy = view.oy + cc.my * view.scale;
        const segs = Math.max(12, Math.ceil(Math.hypot(bx - ax, by - ay) / 6));
        for (let i = 1; i < segs; i++) {
          const t = i / segs, u = 1 - t;
          add(u * u * ax + 2 * u * t * cx + t * t * bx, u * u * ay + 2 * u * t * cy + t * t * by);
        }
      });
    });
    return { grid, cell: CELL };
  }
  function roadHitsRect(rg, r, pad) {
    const p = pad == null ? 2 : pad;
    const x0 = Math.floor((r.x - p) / rg.cell), x1 = Math.floor((r.x + r.w + p) / rg.cell);
    const y0 = Math.floor((r.y - p) / rg.cell), y1 = Math.floor((r.y + r.h + p) / rg.cell);
    let hits = 0;
    for (let gx = x0; gx <= x1; gx++) for (let gy = y0; gy <= y1; gy++) {
      const arr = rg.grid.get(gx + ',' + gy); if (!arr) continue;
      for (let i = 0; i < arr.length; i += 2) {
        const x = arr[i], y = arr[i + 1];
        if (x >= r.x - p && x <= r.x + r.w + p && y >= r.y - p && y <= r.y + r.h + p) hits++;
      }
    }
    return hits;
  }

  function layoutLabels(st, domObs) {
    const cw = view.cw, ch = view.ch, sc = view.scale;
    const items = [];
    D.CITIES.forEach((c) => {
      const cs = st.cities[c.id]; if (!cs) return;
      const mk = markerScreen(c, cs);
      if (!mk.inside) return;
      const sx = mk.sx, sy = mk.sy, rs = mk.rs;
      if (sx < -rs - 16 || sx > cw + rs + 16 || sy < -rs - 16 || sy > ch + rs + 16) return;
      items.push({ c, cs, sx, sy, rs, clamped: mk.clamped, empty: isUndefendedCity(st, c.id), rel: relationOf(st, cs.owner), mine: cs.owner === st.faction });
    });
    const attackSet = attackableSet(st);
    const pri = (it) => (it.c.id === st.selectedCity ? 0 : (it.c.id === hoverId ? 1 : (it.mine ? 2 : (attackSet[it.c.id] ? 3 : (it.cs.capital ? 4 : 5)))));
    const order = items.slice().sort((a, b) => (pri(a) - pri(b)) || (a.sy - b.sy) || (a.sx - b.sx));
    const obstacles = items.map((it) => ({ x: it.sx - it.rs - 3, y: it.sy - it.rs - 3, w: it.rs * 2 + 6, h: it.rs * 2 + 6 }));
    const rg = buildRoadGrid();
    const placed = [];
    const out = [];
    // v1.16: 밀집 구간 라벨 여유 확대 — 판 사이 최소 12px(장사·남해, 양양·강릉처럼 붙어 보이던 쌍 분리),
    //        거점 마커·관계 링과는 7px 여유(공격 가능 붉은 링·내 거점 금색 링이 라벨 밑으로 파고들지 않게).
    const GAP = 12;
    const dRectTo = (mx, my, r) => { const qx = clamp(mx, r.x, r.x + r.w), qy = clamp(my, r.y, r.y + r.h); return Math.hypot(mx - qx, my - qy); };
    const fits = (r, it, gapReq) => {
      if (r.x < EDGE || r.y < EDGE || r.x + r.w > cw - EDGE || r.y + r.h > ch - EDGE) return false;
      const G = gapReq == null ? GAP : gapReq;
      const ex = { x: r.x - G, y: r.y - G, w: r.w + G * 2, h: r.h + G * 2 };
      if (placed.some((p) => rectHit(p, ex))) return false;
      if (obstacles.some((o) => rectHit(o, r))) return false;
      if (domObs.some((o) => rectHit(o, r))) return false;
      if (items.some((o) => (o !== it) && circleRectHit(o.sx, o.sy, o.rs + 7, r))) return false;
      if (circleRectHit(it.sx, it.sy, it.rs + 2, r)) return false;
      return true;
    };
    // 후보 위치: 위 → 아래 → 좌우 → 대각 → 거리를 키운 원형 탐색(위쪽 각도부터)
    const ringCands = (w, h, it, maxR) => {
      const out2 = [];
      const gap = it.rs + 4;
      out2.push([it.sx - w / 2, it.sy - gap - h], [it.sx - w / 2, it.sy + gap],
        [it.sx + gap, it.sy - h / 2], [it.sx - gap - w, it.sy - h / 2]);
      const gd = gap * 0.7;
      out2.push([it.sx + gd, it.sy + gd], [it.sx - gd - w, it.sy + gd], [it.sx + gd, it.sy - gd - h], [it.sx - gd - w, it.sy - gd - h]);
      for (let R = it.rs + gap + Math.max(w, h) * 0.30; R <= maxR; R += 5) {
        for (let k = 0; k < 32; k++) {
          // 위(−90°)부터 시계·반시계로 번갈아 — 가까운 자리를 먼저
          const step = (k + 1) >> 1;
          const sgn = (k % 2 === 0) ? 1 : -1;
          const a = -Math.PI / 2 + sgn * step * (Math.PI * 2 / 32);
          out2.push([it.sx + Math.cos(a) * R * 1.12 - w / 2, it.sy + Math.sin(a) * R * 0.94 - h / 2]);
        }
      }
      return out2;
    };
    // 가장 가까운 유효 자리 선택 — 다른 거점 마커가 자기 마커보다 가까우면 감점(라벨이 다른 거점 것으로 오인되는 것 방지)
    //  반올림 오차로 옆 후보가 "더 가깝다"고 뽑히지 않도록 반올림 전 좌표로 거리를 재고, 같으면 후보 순서(위→아래→좌우→대각) 우선
    const pickBest = (w, h, it, maxR, gapReq) => {
      let best = null, bestOff = null;
      const cands = ringCands(w, h, it, maxR);
      for (let ci = 0; ci < cands.length; ci++) {
        const [x0, y0] = cands[ci];
        const r = { x: Math.round(x0), y: Math.round(y0), w, h };
        if (!fits(r, it, gapReq)) continue;
        const raw = { x: x0, y: y0, w, h };
        const dSelf = dRectTo(it.sx, it.sy, raw);
        let dOther = 1e9;
        for (const o of items) { if (o === it) continue; const dd = dRectTo(o.sx, o.sy, raw); if (dd < dOther) dOther = dd; }
        // v1.16: 도로가 판 밑을 지나면 큰 감점 — 도로를 피한 후보가 하나라도 있으면 그중 가장 가까운 자리를 고른다
        const rh = roadHitsRect(rg, r, 2);
        const score = dSelf + ci * 0.02 + (dOther < dSelf ? 40 : (dOther < dSelf + 6 ? 10 : 0)) + (rh > 0 ? 400 + rh * 30 : 0);
        if (rh === 0 && (!bestOff || score < bestOff.score)) bestOff = { r, score };
        if (!best || score < best.score) best = { r, score };
      }
      const pick = bestOff || best;
      return pick ? pick.r : null;
    };
    for (const it of order) {
      // 1) 기본 판(이름 + 병력 배지) — 내 거점은 ★ 접두
      ctx.font = FONT_NAME;
      const nameTxt = (it.mine ? '★ ' : '') + it.c.name;
      const nw = ctx.measureText(nameTxt).width;
      const tr = Math.round(it.cs.troops);
      const trTxt = '⚔ ' + tr.toLocaleString();
      ctx.font = FONT_TROOP;
      const tw = ctx.measureText(trTxt).width;
      const fullW = Math.max(50, Math.ceil(Math.max(nw + 20, tw + 16))), fullH = PLATE_H;
      let rect = null, compact = false, labelTxt = nameTxt;
      rect = pickBest(fullW, fullH, it, it.rs + 66, GAP) || pickBest(fullW, fullH, it, it.rs + 66, 4);
      // 2) 축약 알약(세력 색 점 + 이름) — 좁은 화면·전체 보기용
      ctx.font = FONT_PILL;
      const pillTxt = (it.mine ? '★ ' : '') + it.c.name;
      const pillW = Math.ceil(ctx.measureText(pillTxt).width + 22);
      if (!rect) {
        rect = pickBest(pillW, PILL_H, it, 132, GAP) || pickBest(pillW, PILL_H, it, 132, 2);
        if (rect) { compact = true; labelTxt = pillTxt; }
      }
      // 3) 최후 폴백: 화면 전체에서 가장 가까운 빈 자리 (격자 탐색) — 가장자리 여백 EDGE 유지
      if (!rect) {
        let best = null, bd = 1e9, bestAny = null, bda = 1e9;
        for (let yy = EDGE; yy <= ch - PILL_H - EDGE; yy += 3) {
          for (let xx = EDGE; xx <= cw - pillW - EDGE; xx += 3) {
            const d = Math.hypot(xx + pillW / 2 - it.sx, yy + PILL_H / 2 - it.sy);
            if (d >= bda) continue;
            const r = { x: xx, y: yy, w: pillW, h: PILL_H };
            if (!fits(r, it, 0)) continue;
            if (d < bda) { bda = d; bestAny = r; }
            if (d < bd && roadHitsRect(rg, r, 1) === 0) { bd = d; best = r; }
          }
        }
        if (!best) best = bestAny;
        if (best) { rect = best; compact = true; labelTxt = pillTxt; }
      }
      if (!rect) { out.push({ id: it.c.id, drawn: false, compact: false, sx: it.sx, sy: it.sy, rs: it.rs, x: 0, y: 0, w: 0, h: 0, tr: tr, trTxt: trTxt, empty: it.empty, clamped: it.clamped, rel: it.rel, mine: it.mine, labelTxt: labelTxt, it }); continue; }
      placed.push(rect);
      out.push({ id: it.c.id, drawn: true, compact, x: rect.x, y: rect.y, w: rect.w, h: rect.h, sx: it.sx, sy: it.sy, rs: it.rs, tr: tr, trTxt: trTxt, empty: it.empty, clamped: it.clamped, rel: it.rel, mine: it.mine, labelTxt: labelTxt, it });
    }
    lastLabels = out;
    lastLayout = { cw, ch, zoom: view.zoom, scale: view.scale, ox: view.ox, oy: view.oy };
    return out;
  }

  function drawLabelLayer(st, t) {
    const domObs = domObstacles();
    const key = labelDigest(st, domObs);
    if (key !== labelCache.key) { labelCache.out = layoutLabels(st, domObs); labelCache.key = key; }
    const labels = labelCache.out;
    const eff = effFocus(st);
    const nInfo = eff ? neighborInfo(st, eff) : null;
    const nearOf = (id) => !eff || id === eff || (nInfo && !!nInfo[id]);
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    // v1.18: 강 이름(황하·장강)을 라벨 레이어에 그린다 — 거점 라벨·마커와 겹치지 않는 자리를 찾아 은은하지만 읽히게
    drawRiverNames(st, labels);
    // v1.14: 라벨↔마커 리더선 — 평소에는 1px 점선의 아주 희미한 선(도로로 오인하지 않게), 호버/선택 시에만 선명하게
    for (const L of labels) {
      if (!L.drawn) continue;
      const nx = clamp(L.sx, L.x, L.x + L.w), ny = clamp(L.sy, L.y, L.y + L.h);
      const dd = Math.hypot(nx - L.sx, ny - L.sy);
      if (dd > L.rs + 1.5) {
        const fac = D.FACTIONS[L.it.cs.owner];
        const col = fac ? (fac.light || fac.color) : '#cccccc';
        const emph = st.selectedCity === L.id || hoverId === L.id;
        const ex = L.sx + (nx - L.sx) / dd * (L.rs + 1), ey = L.sy + (ny - L.sy) / dd * (L.rs + 1);
        ctx.save();
        if (emph) {
          ctx.strokeStyle = hexA(col, 0.95); ctx.lineWidth = 1.8; ctx.setLineDash([]);
          ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(nx, ny); ctx.stroke();
          ctx.fillStyle = hexA(col, 0.95);
          ctx.beginPath(); ctx.arc(nx, ny, 2.6, 0, 6.283); ctx.fill();
        } else {
          if (!nearOf(L.id)) ctx.globalAlpha = 0.34;
          ctx.strokeStyle = hexA(col, 0.30); ctx.lineWidth = 1; ctx.setLineDash([2, 3.2]);
          ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(nx, ny); ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = hexA(col, 0.42);
          ctx.beginPath(); ctx.arc(nx, ny, 1.6, 0, 6.283); ctx.fill();
        }
        ctx.restore();
      }
    }
    for (const L of labels) {
      if (!L.drawn) continue;
      // v1.4/v1.8: 무방비(주둔 0명 또는 병력 0명) 경고 — 거점 맥동 붉은 테 (마커 쪽)
      if (L.empty) {
        const pu = 0.5 + 0.5 * Math.sin(t * 5);
        ctx.save();
        if (!nearOf(L.id)) ctx.globalAlpha = 0.34;
        ctx.strokeStyle = `rgba(255,96,72,${0.55 + 0.4 * pu})`; ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.arc(L.sx, L.sy, L.rs + 5 + pu * 2.5, 0, 6.283); ctx.stroke();
        ctx.restore();
      }
    }
    for (const L of labels) {
      if (!L.drawn) continue;
      const cs = L.it.cs, fac = D.FACTIONS[cs.owner];
      const isSel = st.selectedCity === L.id, isMine = cs.owner === st.faction, isHov = hoverId === L.id;
      const rel = L.rel || relationOf(st, cs.owner);
      const facCol = fac ? fac.color : '#888888', facLt = fac ? (fac.light || fac.color) : '#cccccc';
      const dimA = nearOf(L.id) ? 1 : 0.32;
      if (L.empty) {
        // 주둔 0명 / 병력 0명 경고 배지 (! 배지)
        ctx.save();
        if (dimA < 1) ctx.globalAlpha = dimA;
        ctx.fillStyle = '#b3311f'; ctx.strokeStyle = 'rgba(255,200,180,0.98)'; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.arc(L.x + L.w - 3, L.y + 3, 7, 0, 6.283); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fff2e6'; ctx.font = '900 10px "Noto Sans KR","Noto Sans CJK KR",sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('!', L.x + L.w - 3, L.y + 3.6);
        ctx.restore();
      }
      if (L.compact) {
        ctx.save();
        if (dimA < 1) ctx.globalAlpha = dimA;
        // 알약: 어두운 불투명 배경 + 세력 색 테두리(내 거점·동맹·선택·호버 강조)
        ctx.fillStyle = isSel ? 'rgba(46,34,8,0.96)' : (isHov ? 'rgba(40,32,12,0.96)' : (isMine ? 'rgba(26,21,7,0.95)' : 'rgba(8,7,6,0.93)'));
        ctx.shadowColor = 'rgba(0,0,0,0.75)'; ctx.shadowBlur = 4; ctx.shadowOffsetY = 1;
        roundRect(ctx, L.x, L.y, L.w, L.h, L.h / 2); ctx.fill();
        ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
        ctx.strokeStyle = isSel ? '#ffe6a8' : (isHov ? '#fff0b8' : (isMine ? '#ffe27a' : (rel === 'ally' ? '#7fe0e6' : facCol)));
        ctx.lineWidth = isSel ? 2 : (isHov ? 2 : (isMine ? 1.7 : 1.4));
        roundRect(ctx, L.x, L.y, L.w, L.h, L.h / 2); ctx.stroke();
        ctx.fillStyle = facLt; ctx.beginPath(); ctx.arc(L.x + 9.5, L.y + L.h / 2, 3.5, 0, 6.283); ctx.fill();
        ctx.strokeStyle = 'rgba(8,6,4,0.9)'; ctx.lineWidth = 1; ctx.stroke();
        ctx.fillStyle = isSel ? '#fff4d2' : (isMine ? '#ffe9b8' : '#f8eed6'); ctx.font = FONT_PILL; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.fillText(L.labelTxt, L.x + 15.5, L.y + L.h / 2 + 0.6);
        ctx.restore();
        continue;
      }
      ctx.save();
      if (dimA < 1) ctx.globalAlpha = dimA;
      // 판 배경 — 거의 불투명한 어두운 판 + 은은한 그림자(지형과 확실히 분리)
      ctx.shadowColor = 'rgba(0,0,0,0.8)'; ctx.shadowBlur = 6; ctx.shadowOffsetY = 2;
      ctx.fillStyle = isSel ? 'rgba(48,36,10,0.97)' : (isMine ? 'rgba(24,20,8,0.95)' : 'rgba(8,7,6,0.94)');
      roundRect(ctx, L.x, L.y, L.w, L.h, 6); ctx.fill();
      ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
      // 내부 상단 하이라이트
      ctx.strokeStyle = 'rgba(255,240,205,0.10)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(L.x + 6, L.y + 1.5); ctx.lineTo(L.x + L.w - 6, L.y + 1.5); ctx.stroke();
      // 테두리 — 내 거점 금색 / 동맹 청록 / 그 외 세력 대표색(선택·호버 시 밝은 금)
      ctx.strokeStyle = isSel ? '#ffe6a8' : (isHov ? '#fff0b8' : (isMine ? '#ffe27a' : (rel === 'ally' ? '#6fd6dc' : hexA(facCol, 0.95))));
      ctx.lineWidth = isSel ? 2.2 : (isHov ? 2.2 : (isMine ? 1.8 : 1.6));
      if (isMine || isHov) { ctx.shadowColor = isHov ? 'rgba(255,235,170,0.75)' : 'rgba(255,210,110,0.55)'; ctx.shadowBlur = isSel ? 10 : (isHov ? 9 : 5); }
      roundRect(ctx, L.x, L.y, L.w, L.h, 6); ctx.stroke();
      ctx.shadowBlur = 0; ctx.shadowColor = 'transparent';
      // 왼쪽 세력 색 띠
      ctx.fillStyle = isMine ? '#ffd96a' : facLt;
      roundRect(ctx, L.x + 3.5, L.y + 5, 3.2, L.h - 10, 1.6); ctx.fill();
      // 이름
      ctx.fillStyle = isSel ? '#fff4d2' : (isMine ? '#ffe9b8' : '#f8eed6');
      ctx.font = FONT_NAME; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(L.labelTxt, L.x + L.w / 2 + 2, L.y + 12.5);
      // 구분선
      ctx.strokeStyle = 'rgba(217,178,95,0.24)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(L.x + 7, L.y + 21.5); ctx.lineTo(L.x + L.w - 6, L.y + 21.5); ctx.stroke();
      // 병력 — 내 거점 민트 · 동맹 하늘 · 적 연분홍
      ctx.fillStyle = isMine ? '#9fe6c4' : (rel === 'ally' ? '#a8d4ff' : '#f6c9b6'); ctx.font = FONT_TROOP;
      ctx.fillText(L.trTxt, L.x + L.w / 2 + 2, L.y + 29);
      ctx.restore();
    }
    // v1.14: 이웃 거점 관계 배지(이동/공격/동맹/연결) — 라벨·마커와 겹치지 않는 자리에 작게
    drawNeighborBadges(st, eff, labels);
    // march labels
    for (const m of marches) {
      if (!m.label) continue;
      const p = (t * 1000 - m.t0) / m.dur;
      if (p < 0 || p > 1.6) continue;
      const cp = clamp01(p);
      const mx = (m.x0 + m.x1) / 2 + (m.y0 - m.y1) * 0.18, my = (m.y0 + m.y1) / 2 - (m.x1 - m.x0) * 0.18;
      const q = bez(m.x0, m.y0, mx, my, m.x1, m.y1, cp);
      const sx = view.ox + q.x * view.scale, sy = view.oy + q.y * view.scale;
      ctx.save();
      ctx.font = '700 11px "Noto Sans KR","Noto Sans CJK KR",sans-serif';
      const tw = ctx.measureText(m.label).width + 14;
      ctx.fillStyle = 'rgba(14,10,5,0.92)'; roundRect(ctx, sx - tw / 2, sy - 30, tw, 18, 9); ctx.fill();
      ctx.strokeStyle = hexA(m.color, 0.9); ctx.lineWidth = 1.2; roundRect(ctx, sx - tw / 2, sy - 30, tw, 18, 9); ctx.stroke();
      ctx.fillStyle = '#ffe9b8'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(m.label, sx, sy - 20.5);
      ctx.restore();
    }
  }

  // ------------------------------------------------------------
  // v1.18: 강 이름 라벨 — 정적 배경(알파 0.28)에 묻혀 보이지 않던 황하·장강 이름을
  //        거점 라벨이 그려지기 전에 먼저 그려 라벨 아래 층으로 두고, 겹치면 강을 따라 자리를 옮긴다.
  // ------------------------------------------------------------
  function drawRiverNames(st, labels) {
    try {
      if (!st) return;
      const sc = view.scale || 1, fit = view.fit || 1;
      const zRel = Math.max(1, sc / Math.max(0.001, fit));
      const fs = Math.round(clamp(14 + (zRel - 1) * 3.4, 13.5, 24));
      const gapPx = 10;
      const blocked = [];
      (labels || []).forEach((L) => { if (L && L.drawn) blocked.push({ x: L.x - 6, y: L.y - 6, w: L.w + 12, h: L.h + 12 }); });
      D.CITIES.forEach((c) => {
        const cs = st.cities && st.cities[c.id]; if (!cs) return;
        const mk = markerScreen(c, cs); if (!mk.inside) return;
        blocked.push({ x: mk.sx - mk.rs - 8, y: mk.sy - mk.rs - 8, w: mk.rs * 2 + 16, h: mk.rs * 2 + 16 });
      });
      const domObs = domObstacles(); domObs.forEach((o) => blocked.push(o));
      ['yellow', 'yangtze'].forEach((key) => {
        const R = RIVERS[key]; if (!R) return;
        const txt = R.label || '';
        ctx.save();
        ctx.font = '700 ' + fs + 'px "Noto Serif KR","Noto Serif CJK KR","Noto Sans KR",serif';
        const sp = Math.round(fs * 0.22);            // 자간
        const chs = Array.from(txt);
        let tw = 0; chs.forEach((ch) => { tw += ctx.measureText(ch).width + sp; }); tw -= sp;
        const th = Math.round(fs * 1.15);
        // 후보 자리: 기본 자리 → 강을 따라 여러 지점(양옆으로도 조금씩)
        const cands = [[R.lx, R.ly]];
        R.pts.forEach((p, i) => { if (i % 2 === 1) { cands.push([p[0], p[1] - 16]); cands.push([p[0], p[1] + 18]); } });
        let pick = null;
        for (const [wx, wy] of cands) {
          const sx = view.ox + wx * sc, sy = view.oy + wy * sc;
          if (sx < tw / 2 + gapPx || sx > view.cw - tw / 2 - gapPx || sy < th + gapPx || sy > view.ch - th - gapPx) continue;
          const r = { x: sx - tw / 2 - gapPx * 0.6, y: sy - th / 2 - gapPx * 0.4, w: tw + gapPx * 1.2, h: th + gapPx * 0.8 };
          if (blocked.some((o) => rectHit(o, r))) continue;
          pick = { sx, sy }; break;
        }
        if (!pick) { ctx.restore(); return; }
        ctx.globalAlpha = 0.9;
        ctx.translate(pick.sx, pick.sy); ctx.rotate(R.rot || 0);
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        // 강물 위에서도 읽히게 어두운 외곽선 → 밝은 물빛 글자
        ctx.lineWidth = Math.max(3.4, fs * 0.34); ctx.strokeStyle = 'rgba(3,10,20,0.86)';
        ctx.strokeText(txt, 0, 0, tw + 2);
        // 자간을 살린 글자 배치
        let x = -tw / 2;
        ctx.fillStyle = 'rgba(198,230,252,0.94)';
        chs.forEach((ch) => { const w = ctx.measureText(ch).width; ctx.fillText(ch, x + w / 2, 0); x += w + sp; });
        ctx.restore();
      });
    } catch (e) { }
  }

  // ------------------------------------------------------------
  // v1.14 이웃 관계 배지 (이동/공격/동맹/연결)
  // ------------------------------------------------------------
  const NB_BADGE_FONT = '800 9px "Noto Sans KR","Noto Sans CJK KR",sans-serif';
  const NB_BADGE_H = 14;
  const NB_BADGE_STYLE = {
    move:   { txt: '이동', bg: 'rgba(62,42,6,0.95)',  br: '#ffd35c', fg: '#fff3c4', glow: 'rgba(255,204,88,0.75)' },
    attack: { txt: '공격', bg: 'rgba(86,14,8,0.96)',  br: '#ff5a3e', fg: '#ffe4d6', glow: 'rgba(255,84,52,0.8)' },
    ally:   { txt: '동맹', bg: 'rgba(5,46,46,0.95)',  br: '#5fe9e0', fg: '#d6fffb', glow: 'rgba(95,233,224,0.7)' },
    other:  { txt: '연결', bg: 'rgba(22,30,44,0.95)', br: '#cfdff5', fg: '#eef5ff', glow: 'rgba(176,208,250,0.55)' }
  };
  function drawNeighborBadges(st, eff, labels) {
    lastBadges = [];
    if (!eff) return;
    const nInfo = neighborInfo(st, eff);
    const nids = Object.keys(nInfo);
    if (!nids.length) return;
    const domObs = domObstacles();
    const taken = labels.filter((L) => L.drawn).map((L) => ({ x: L.x - 2, y: L.y - 2, w: L.w + 4, h: L.h + 4 }));
    const others = [];
    D.CITIES.forEach((c) => {
      if (c.id === eff || nInfo[c.id]) return;
      const ocs = st.cities[c.id]; if (!ocs) return;
      const om = markerScreen(c, ocs); if (om.inside) others.push({ x: om.sx, y: om.sy, r: om.rs - 2 });
    });
    ctx.save();
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    ctx.font = NB_BADGE_FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const nid of nids) {
      const cs = st.cities[nid], c = CITY[nid]; if (!cs || !c) continue;
      const mk = markerScreen(c, cs); if (!mk.inside) continue;
      const cat = nInfo[nid];
      const sty = NB_BADGE_STYLE[cat] || NB_BADGE_STYLE.other;
      const tw = ctx.measureText(sty.txt).width;
      const w = Math.ceil(tw + 10), h = NB_BADGE_H;
      const r0 = mk.rs;
      const cands = [
        [mk.sx - w / 2, mk.sy + r0 - 6],
        [mk.sx - w / 2, mk.sy - r0 - h + 6],
        [mk.sx + r0 - 8, mk.sy - h / 2],
        [mk.sx - r0 - w + 8, mk.sy - h / 2],
        [mk.sx + r0 * 0.55, mk.sy + r0 * 0.55 - h / 2],
        [mk.sx - r0 * 0.55 - w, mk.sy + r0 * 0.55 - h / 2],
        [mk.sx + r0 * 0.5, mk.sy - r0 * 0.72 - h / 2],
        [mk.sx - r0 * 0.5 - w, mk.sy - r0 * 0.72 - h / 2]
      ];
      let rect = null;
      for (const [x0, y0] of cands) {
        const r = { x: Math.round(x0), y: Math.round(y0), w, h };
        if (r.x < 2 || r.y < 2 || r.x + w > view.cw - 2 || r.y + h > view.ch - 2) continue;
        if (taken.some((q) => rectHit(q, r))) continue;
        if (domObs.some((q) => rectHit(q, r))) continue;
        if (lastBadges.some((b) => rectHit(b, r))) continue;
        if (others.some((o) => circleRectHit(o.x, o.y, o.r, r))) continue;
        rect = r; break;
      }
      if (!rect) rect = { x: Math.round(mk.sx - w / 2), y: Math.round(mk.sy + r0 - 6), w, h };
      lastBadges.push({ id: nid, x: rect.x, y: rect.y, w, h, cat });
      ctx.save();
      ctx.shadowColor = sty.glow; ctx.shadowBlur = 5;
      ctx.fillStyle = sty.bg; roundRect(ctx, rect.x, rect.y, w, h, h / 2); ctx.fill();
      ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0;
      ctx.strokeStyle = sty.br; ctx.lineWidth = 1.2; roundRect(ctx, rect.x, rect.y, w, h, h / 2); ctx.stroke();
      ctx.fillStyle = sty.fg; ctx.fillText(sty.txt, rect.x + w / 2, rect.y + h / 2 + 0.6);
      ctx.restore();
    }
    ctx.restore();
  }

  // ------------------------------------------------------------
  // v1.14 도로(가도) — 관계별 색·선형·화살표의 연결 강조 모드
  //   · 평소: 가늘고 균일한 따뜻한 석회/황토색 + 얇은 다크 케이싱(간선별로 그려 교차점 위/아래를 끊음)
  //   · 포커스: 선택 거점의 1-hop 연결만 굵고 선명하게(이동=금색 실선 · 공격=선홍 점선+화살표 · 동맹=청록 이중선 · 타세력=은백 실선),
  //     나머지 길은 흐리게(0.30) 또는 '길: 선택만'이면 숨김
  // ------------------------------------------------------------
  function roadCurve(a, b) {
    return { mx: (a.x + b.x) / 2 + (a.y - b.y) * 0.08, my: (a.y + b.y) / 2 - (b.x - a.x) * 0.08 };
  }
  function roadEdges(st) {
    const seen = {}, edges = [];
    Object.keys(D.CITY_NEIGHBORS).forEach((id) => {
      D.CITY_NEIGHBORS[id].forEach((nid) => {
        const k = id < nid ? id + '|' + nid : nid + '|' + id;
        if (seen[k]) return; seen[k] = 1;
        const a = CITY[id], b = CITY[nid]; if (!a || !b) return;
        edges.push({ a, b, sa: st.cities[id], sb: st.cities[nid] });
      });
    });
    return edges;
  }
  function quadEdgePoint(e, cc, fromId, s) {
    const tr = e.a.id === fromId ? s : 1 - s;
    const u = 1 - tr;
    const x = u * u * e.a.x + 2 * u * tr * cc.mx + tr * tr * e.b.x;
    const y = u * u * e.a.y + 2 * u * tr * cc.my + tr * tr * e.b.y;
    let dx = 2 * u * (cc.mx - e.a.x) + 2 * tr * (e.b.x - cc.mx);
    let dy = 2 * u * (cc.my - e.a.y) + 2 * tr * (e.b.y - cc.my);
    if (e.a.id !== fromId) { dx = -dx; dy = -dy; }
    const len = Math.hypot(dx, dy) || 1;
    return { x, y, dx: dx / len, dy: dy / len };
  }
  function drawEdgeChevron(e, cc, fromId, s, sizePx, col, darkCol, lwPx, sc) {
    const pt = quadEdgePoint(e, cc, fromId, s);
    const sz = sizePx / sc, wd = sz * 0.78;
    const ax = pt.x + pt.dx * sz * 0.55, ay = pt.y + pt.dy * sz * 0.55;
    const bx = ax - pt.dx * sz * 1.35, by = ay - pt.dy * sz * 1.35;
    const nx = -pt.dy, ny = pt.dx;
    const chev = (c2, lw) => {
      ctx.strokeStyle = c2; ctx.lineWidth = lw / sc;
      ctx.beginPath(); ctx.moveTo(bx - nx * wd, by - ny * wd); ctx.lineTo(ax, ay); ctx.lineTo(bx + nx * wd, by + ny * wd); ctx.stroke();
    };
    if (darkCol) chev(darkCol, lwPx + 2.8);
    chev(col, lwPx);
  }
  function drawRoads(st, t) {
    if (!st || !st.cities) return;
    const sc = view.scale || 1;
    const px = (v) => v / sc;       // 화면 px 고정 두께
    const eff = effFocus(st);
    const edges = roadEdges(st);
    const path = (e, cc) => { ctx.beginPath(); ctx.moveTo(e.a.x, e.a.y); ctx.quadraticCurveTo(cc.mx, cc.my, e.b.x, e.b.y); };
    ctx.save();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    // 평소/비포커스 도로 — 간선별 [얇은 다크 케이싱 → 석회/황토 본선] (교차점에서 위/아래가 깔끔히 끊어짐)
    const drawPlain = (e, lineA, caseA, lw, cw) => {
      const cc = roadCurve(e.a, e.b);
      path(e, cc); ctx.strokeStyle = `rgba(7,6,4,${caseA})`; ctx.lineWidth = px(cw); ctx.stroke();
      path(e, cc); ctx.strokeStyle = `rgba(210,194,157,${lineA})`; ctx.lineWidth = px(lw); ctx.stroke();
    };
    if (!eff) {
      for (const e of edges) drawPlain(e, 0.60, 0.78, 1.9, 4.2);
      ctx.restore();
      return;
    }
    // 1) 포커스 밖의 길 — 흐리게(dim) 또는 '길: 선택만'이면 아예 숨김
    if (roadMode !== 'only') {
      for (const e of edges) {
        if (e.a.id === eff || e.b.id === eff) continue;
        drawPlain(e, 0.30, 0.42, 1.7, 3.6);
      }
    }
    // 2) 선택 거점의 1-hop 연결 — 관계별 색·선형·화살표
    const nInfo = neighborInfo(st, eff);
    const myFac = st.faction;
    const focusEdges = edges.filter((e) => e.a.id === eff || e.b.id === eff);
    const order = { move: 0, ally: 1, other: 2, attack: 3 };
    focusEdges.sort((x, y) => {
      const nx = x.a.id === eff ? x.b.id : x.a.id, ny = y.a.id === eff ? y.b.id : y.a.id;
      return (order[nInfo[nx] || 'other'] - order[nInfo[ny] || 'other']);
    });
    for (const e of focusEdges) {
      const nid = e.a.id === eff ? e.b.id : e.a.id;
      const cat = nInfo[nid] || 'other';
      const cc = roadCurve(e.a, e.b);
      if (cat === 'move') {
        // 아군↔아군 (이동/지원) — 밝은 금색/호박색 실선 + 어두운 외곽선 + 미세 방향 표시
        ctx.save();
        path(e, cc); ctx.strokeStyle = 'rgba(22,14,3,0.96)'; ctx.lineWidth = px(8.6); ctx.stroke();
        ctx.save(); ctx.shadowColor = 'rgba(255,202,84,0.9)'; ctx.shadowBlur = 11;
        path(e, cc); ctx.strokeStyle = '#ffd35c'; ctx.lineWidth = px(4.6); ctx.stroke();
        ctx.restore();
        path(e, cc); ctx.strokeStyle = 'rgba(255,248,214,0.85)'; ctx.lineWidth = px(1.25); ctx.stroke();
        ctx.setLineDash([]);
        drawEdgeChevron(e, cc, eff, 0.70, 5.6, '#fff3c4', 'rgba(22,14,3,0.92)', 2.6, sc);
        ctx.restore();
      } else if (cat === 'ally') {
        // 아군↔동맹 — 밝은 청록색 이중선 (굵은 청록 본선 가운데를 어두운 선으로 갈라 두 줄로)
        ctx.save();
        path(e, cc); ctx.strokeStyle = 'rgba(3,18,18,0.96)'; ctx.lineWidth = px(9.4); ctx.stroke();
        ctx.save(); ctx.shadowColor = 'rgba(88,238,226,0.85)'; ctx.shadowBlur = 10;
        path(e, cc); ctx.strokeStyle = '#5fe9e0'; ctx.lineWidth = px(6.2); ctx.stroke();
        ctx.restore();
        path(e, cc); ctx.strokeStyle = 'rgba(4,26,26,0.96)'; ctx.lineWidth = px(2.0); ctx.stroke();
        ctx.restore();
      } else if (cat === 'attack') {
        // 아군↔적(공격 가능) — 굵은 선홍색 점선 + 적 방향 화살표(▸) 강조
        const fromId = (e.sa && e.sa.owner === myFac) ? e.a.id : e.b.id;
        ctx.save();
        path(e, cc); ctx.strokeStyle = 'rgba(20,3,1,0.96)'; ctx.lineWidth = px(9.6); ctx.stroke();
        ctx.save();
        ctx.shadowColor = 'rgba(255,68,36,0.95)'; ctx.shadowBlur = 12;
        path(e, cc); ctx.strokeStyle = 'rgba(255,86,58,0.98)'; ctx.lineWidth = px(5.3);
        ctx.setLineDash([px(15), px(9)]);
        ctx.lineDashOffset = (fromId === e.a.id ? -1 : 1) * t * 20 / sc;
        ctx.stroke();
        ctx.restore();
        ctx.setLineDash([]);
        path(e, cc); ctx.strokeStyle = 'rgba(255,192,162,0.55)'; ctx.lineWidth = px(1.4); ctx.stroke();
        drawEdgeChevron(e, cc, fromId, 0.68, 7.4, '#ffd9cc', 'rgba(20,3,1,0.95)', 3.2, sc);
        drawEdgeChevron(e, cc, fromId, 0.84, 8.2, '#ffe9df', 'rgba(20,3,1,0.95)', 3.6, sc);
        ctx.restore();
      } else {
        // 타 세력↔타 세력 — 밝은 은백/연청색 실선
        ctx.save();
        path(e, cc); ctx.strokeStyle = 'rgba(5,9,15,0.94)'; ctx.lineWidth = px(7.0); ctx.stroke();
        ctx.save(); ctx.shadowColor = 'rgba(176,212,255,0.75)'; ctx.shadowBlur = 8;
        path(e, cc); ctx.strokeStyle = '#d3e4fa'; ctx.lineWidth = px(3.7); ctx.stroke();
        ctx.restore();
        path(e, cc); ctx.strokeStyle = 'rgba(245,250,255,0.6)'; ctx.lineWidth = px(1.0); ctx.stroke();
        ctx.restore();
      }
    }
    ctx.restore();
  }

  function drawFrame(now, dt) {
    const st = getState();
    const t = now / 1000;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#07090a'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    const k = view.dpr * view.scale;
    ctx.setTransform(k, 0, 0, k, view.dpr * view.ox, view.dpr * view.oy);
    ctx.drawImage(staticCv, 0, 0, LW, LH);
    if (!st) return;
    // v1.14: 연결 강조 대상(포커스) — 이 거점과 1-hop 이웃만 밝게, 나머지 거점은 흐리게(dim 0.30)
    const eff = effFocus(st);
    const nInfo = eff ? neighborInfo(st, eff) : null;
    const nearOf = (id) => !eff || id === eff || (nInfo && !!nInfo[id]);

    // territory glows (v1.8: 은은하게 — 배경을 눌러 세력 색만 흐르게)
    D.CITIES.forEach((c) => {
      const cs = st.cities[c.id]; if (!cs) return;
      const fac = D.FACTIONS[cs.owner]; if (!fac) return;
      const r = 64;
      ctx.save();
      if (!nearOf(c.id)) ctx.globalAlpha = 0.34;
      const g = ctx.createRadialGradient(c.x, c.y, 4, c.x, c.y, r);
      g.addColorStop(0, hexA(fac.light || fac.color, 0.26)); g.addColorStop(0.5, hexA(fac.color, 0.12)); g.addColorStop(1, hexA(fac.color, 0));
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(c.x, c.y, r, 0, 6.283); ctx.fill();
      ctx.restore();
    });
    // river shimmer (v1.14: 더 차갑고 은은하게 — 도로와 확실히 분리 · v1.21: 물결 하이라이트 소폭 상향)
    ctx.save(); ctx.lineCap = 'round';
    ['yellow', 'yangtze'].forEach((key, ki) => {
      const R = RIVERS[key]; const pts = R.pts;
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1];
        for (let j = 0; j < 2; j++) {
          const ph = (t * 0.22 + i * 0.13 + j * 0.5 + ki * 0.3) % 1;
          const x = a[0] + (b[0] - a[0]) * ph, y = a[1] + (b[1] - a[1]) * ph + Math.sin(t * 1.6 + i + j) * 2;
          ctx.strokeStyle = `rgba(168,220,248,${0.10 * Math.sin(Math.PI * ph)})`; ctx.lineWidth = 1.3;
          ctx.beginPath(); ctx.moveTo(x - 7, y); ctx.lineTo(x + 7, y - 1); ctx.stroke();
        }
      }
    });
    ctx.restore();

    // v1.8: 도로(가도) — 지형 위, 거점·라벨 아래
    drawRoads(st, t);

    // season particles (subtle)
    const season = getSeason(st.month || 1);
    if (!particles.length || particles.season !== season.particle) { initParticles(season.particle); particles.season = season.particle; }
    ctx.save(); ctx.globalAlpha = 0.75;
    particles.forEach((p) => {
      p.x += p.vx * dt * 26 * (season.particle === 'firefly' ? 0.4 : 1); p.y += p.vy * dt * 26 * (season.particle === 'firefly' ? 0.3 : 1);
      p.rot += p.vr * dt;
      if (p.y > LH + 10) { p.y = -10; p.x = Math.random() * LW; }
      if (p.x > LW + 10) p.x = -10; if (p.x < -10) p.x = LW + 10;
      if (season.particle === 'petal') {
        ctx.save(); ctx.translate(p.x + Math.sin(t + p.ph) * 8, p.y); ctx.rotate(p.rot);
        ctx.fillStyle = 'rgba(245,190,200,0.5)'; ctx.beginPath(); ctx.ellipse(0, 0, p.s, p.s * 0.5, 0, 0, 6.283); ctx.fill(); ctx.restore();
      } else if (season.particle === 'leaf') {
        ctx.save(); ctx.translate(p.x + Math.sin(t + p.ph) * 10, p.y); ctx.rotate(p.rot);
        ctx.fillStyle = 'rgba(230,150,50,0.5)'; ctx.beginPath(); ctx.ellipse(0, 0, p.s * 1.15, p.s * 0.5, 0, 0, 6.283); ctx.fill(); ctx.restore();
      } else if (season.particle === 'snow') {
        ctx.fillStyle = `rgba(235,245,250,${0.36 + 0.24 * Math.sin(p.ph + t * 2)})`; ctx.beginPath(); ctx.arc(p.x, p.y, p.s * 0.42, 0, 6.283); ctx.fill();
      } else if (season.particle === 'firefly') {
        const a = 0.2 + 0.5 * Math.abs(Math.sin(t * 1.6 + p.ph));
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
      ctx.strokeStyle = hexA(m.color, 0.9); ctx.lineWidth = 4.4; ctx.lineCap = 'round';
      ctx.setLineDash([12, 8]); ctx.lineDashOffset = -t * 60;
      ctx.beginPath(); ctx.moveTo(m.x0, m.y0); ctx.quadraticCurveTo(mx, my, m.x0 + (m.x1 - m.x0) * cp, m.y0 + (m.y1 - m.y0) * cp); ctx.stroke();
      ctx.setLineDash([]);
      const q = bez(m.x0, m.y0, mx, my, m.x1, m.y1, cp);
      ctx.shadowColor = m.color; ctx.shadowBlur = 16;
      ctx.fillStyle = m.color; ctx.beginPath(); ctx.arc(q.x, q.y, 8, 0, 6.283); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#fff2cf'; ctx.font = '700 10px "Noto Sans KR","Noto Sans CJK KR",sans-serif'; ctx.textAlign = 'center'; ctx.fillText('⚔', q.x, q.y + 3.5);
      ctx.restore();
    }

    // cities (v1.8: 세력 대표색 원형 노드 + 한자 문장 · 내 거점/공격 가능/동맹 배지 · 고정 화면 크기)
    const selected = st.selectedCity;
    const myFac = st.faction;
    const attackSet = attackableSet(st);
    D.CITIES.forEach((c) => {
      const cs = st.cities[c.id]; if (!cs) return;
      const fac = D.FACTIONS[cs.owner]; if (!fac) return;
      const mk = markerScreen(c, cs); if (!mk.inside) return;
      const isSel = selected === c.id, isHov = hoverId === c.id, isMine = cs.owner === myFac;
      const rel = relationOf(st, cs.owner);
      const isAlly = rel === 'ally', isAtk = !!attackSet[c.id];
      const r = mk.rs;
      ctx.save();
      ctx.setTransform(k, 0, 0, k, view.dpr * mk.sx, view.dpr * mk.sy);
      if (!nearOf(c.id)) ctx.globalAlpha = 0.30;
      ctx.translate(0, isHov ? -2 : 0);
      // 세력 색 발광 오라
      const auraA = isSel ? 0.5 : (isMine ? 0.4 : (isAtk ? 0.34 : 0.26));
      const ag = ctx.createRadialGradient(0, 0, r * 0.55, 0, 0, r * 2.35);
      ag.addColorStop(0, hexA(fac.light || fac.color, auraA)); ag.addColorStop(0.55, hexA(fac.color, auraA * 0.5)); ag.addColorStop(1, hexA(fac.color, 0));
      ctx.fillStyle = ag; ctx.beginPath(); ctx.arc(0, 0, r * 2.35, 0, 6.283); ctx.fill();
      // 선택 펄스 링
      if (isSel) {
        const pr = r + 12 + Math.sin(t * 3.2) * 3;
        ctx.strokeStyle = 'rgba(255,225,150,0.95)'; ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.arc(0, 0, pr, 0, 6.283); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,225,150,0.3)'; ctx.lineWidth = 8;
        ctx.beginPath(); ctx.arc(0, 0, pr, 0, 6.283); ctx.stroke();
      }
      // 관계 링: 내 거점 = 회전하는 금색 점선 링 · 동맹 = 청록 점선 · 공격 가능(인접 적) = 붉은 점선
      if (isMine) {
        ctx.save(); ctx.rotate(t * 0.35);
        ctx.setLineDash([5, 5]); ctx.lineWidth = 2.2; ctx.strokeStyle = 'rgba(255,222,120,0.95)';
        ctx.beginPath(); ctx.arc(0, 0, r + 6.5, 0, 6.283); ctx.stroke();
        ctx.restore();
      } else if (isAlly) {
        // 동맹 — 굵은 청록 실선 이중 링(교전 상대의 붉은 점선과 확실히 구분)
        ctx.strokeStyle = 'rgba(8,6,4,0.82)'; ctx.lineWidth = 5.8; ctx.beginPath(); ctx.arc(0, 0, r + 5.5, 0, 6.283); ctx.stroke();
        ctx.strokeStyle = 'rgba(96,226,218,0.98)'; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.arc(0, 0, r + 5.5, 0, 6.283); ctx.stroke();
      } else if (isAtk) {
        // v1.9: '공격 가능' 붉은 링 — 굵은 점선 + 어두운 케이싱 + 적열 속선 + 발광 + 펄스 (한눈에 띄도록)
        const adjSel = !!(selected && st.cities[selected] && st.cities[selected].owner === myFac && (D.CITY_NEIGHBORS[selected] || []).includes(c.id));
        const pulse = 0.5 + 0.5 * Math.sin(t * 4.6 + c.x * 0.03);
        const rr = r + 9 + pulse * 2.2 + (adjSel ? 2 : 0);
        ctx.save();
        ctx.lineCap = 'round';
        // 1) 어두운 케이싱 점선 — 어떤 세력 색 위에서도 대비 확보
        ctx.shadowColor = 'rgba(255,58,30,0.95)'; ctx.shadowBlur = (adjSel ? 22 : 15) + pulse * 10;
        ctx.strokeStyle = 'rgba(26,2,0,0.96)'; ctx.lineWidth = 8.4; ctx.setLineDash([13, 6]); ctx.lineDashOffset = -t * 22;
        ctx.beginPath(); ctx.arc(0, 0, rr, 0, 6.283); ctx.stroke();
        // 2) 굵은 붉은 점선 — 펄스에 따라 밝아진다
        ctx.strokeStyle = `rgb(255,${Math.round(74 + pulse * 42)},${Math.round(44 + pulse * 26)})`; ctx.lineWidth = 5.0;
        ctx.beginPath(); ctx.arc(0, 0, rr, 0, 6.283); ctx.stroke();
        ctx.restore();
        // 3) 적열 속선 — 점선 사이까지 이어지는 밝은 실선으로 링을 또렷하게
        ctx.strokeStyle = `rgba(255,${Math.round(196 + pulse * 40)},${Math.round(150 + pulse * 40)},${(0.72 + pulse * 0.24).toFixed(3)})`; ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.arc(0, 0, rr, 0, 6.283); ctx.stroke();
        // 4) 바깥 펄스 파문 — 링이 살아 움직이며 '칠 수 있다' 신호
        const wr = r + 15.5 + pulse * 6.5;
        ctx.strokeStyle = `rgba(255,92,56,${(0.68 - pulse * 0.56).toFixed(3)})`; ctx.lineWidth = adjSel ? 3.4 : 2.6;
        ctx.beginPath(); ctx.arc(0, 0, wr, 0, 6.283); ctx.stroke();
        if (adjSel) { ctx.strokeStyle = `rgba(255,150,110,${(0.34 - pulse * 0.26).toFixed(3)})`; ctx.lineWidth = 2.0; ctx.beginPath(); ctx.arc(0, 0, r + 23 + pulse * 6, 0, 6.283); ctx.stroke(); }
      }
      // 그림자
      ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.beginPath(); ctx.ellipse(1.5, r * 0.78, r * 1.0, r * 0.4, 0, 0, 6.283); ctx.fill();
      // 본체 — 세력 대표색 원형 노드
      ctx.save();
      ctx.shadowColor = hexA(fac.light || fac.color, 0.9); ctx.shadowBlur = isSel ? 18 : 11;
      const g = ctx.createRadialGradient(-r * 0.32, -r * 0.38, r * 0.12, 0, 0, r);
      g.addColorStop(0, fac.light || fac.color); g.addColorStop(0.5, fac.color); g.addColorStop(1, fac.dark || '#1a150e');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, 6.283); ctx.fill();
      ctx.restore();
      // 테두리: 바깥 검은 윤곽 + 안쪽 밝은 림(내 거점은 금색)
      ctx.strokeStyle = 'rgba(6,5,4,0.92)'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.arc(0, 0, r + 1.2, 0, 6.283); ctx.stroke();
      ctx.strokeStyle = isMine ? '#ffe28a' : 'rgba(255,246,224,0.85)'; ctx.lineWidth = isMine ? 2.6 : 1.8;
      ctx.beginPath(); ctx.arc(0, 0, r - 1, 0, 6.283); ctx.stroke();
      // 속 원반 + 세력 한자 문장
      ctx.fillStyle = 'rgba(10,8,6,0.6)'; ctx.beginPath(); ctx.arc(0, 0, r * 0.66, 0, 6.283); ctx.fill();
      ctx.strokeStyle = hexA(fac.light || '#ffffff', 0.55); ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(0, 0, r * 0.66, 0, 6.283); ctx.stroke();
      ctx.font = '900 ' + Math.round(r * 0.86) + 'px "Noto Serif KR","Noto Serif CJK KR","Batang",serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 2.4; ctx.strokeStyle = 'rgba(8,6,4,0.88)'; ctx.strokeText(fac.emblem, 0, 1);
      ctx.fillStyle = '#fff5dc'; ctx.fillText(fac.emblem, 0, 1);
      // 수도 왕관
      if (cs.capital) {
        ctx.fillStyle = '#ffd96a'; ctx.strokeStyle = '#5a3a0e'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(-9, -r - 4); ctx.lineTo(-6, -r - 12); ctx.lineTo(-2.5, -r - 7); ctx.lineTo(0, -r - 13); ctx.lineTo(2.5, -r - 7); ctx.lineTo(6, -r - 12); ctx.lineTo(9, -r - 4); ctx.closePath(); ctx.fill(); ctx.stroke();
      }
      // 깃발(세력 색)
      const ff = Math.sin(t * 3 + c.x * 0.05) * 2.2;
      ctx.strokeStyle = '#d8c79a'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(r * 0.82, -r * 0.55); ctx.lineTo(r * 0.82, -r - 15); ctx.stroke();
      ctx.fillStyle = fac.light || fac.color; ctx.beginPath(); ctx.moveTo(r * 0.82, -r - 15); ctx.lineTo(r * 0.82 + 11 + ff, -r - 11); ctx.lineTo(r * 0.82 + 9 + ff, -r - 4); ctx.lineTo(r * 0.82, -r - 7); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(10,8,6,0.75)'; ctx.lineWidth = 1; ctx.stroke();
      // 관계 배지: 내 거점 ★ / 동맹 🤝 / 공격 가능 ⚔
      const badge = isMine ? { txt: '★', bg: '#ffd96a', fg: '#2a1c05', fs: 10 } : (isAlly ? { txt: '🤝', bg: '#134c4a', fg: '#d8fffb', fs: 9 } : (isAtk ? { txt: '⚔', bg: '#cf2f1b', fg: '#fff2ea', fs: 10, br: 8.4 } : null));
      if (badge) {
        const bx = -r * 0.86, by = -r * 0.86, br = badge.br || 7.8;
        ctx.fillStyle = badge.bg; ctx.strokeStyle = 'rgba(8,6,4,0.92)'; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.arc(bx, by, br, 0, 6.283); ctx.fill(); ctx.stroke();
        ctx.fillStyle = badge.fg; ctx.font = '700 ' + badge.fs + 'px "Noto Sans KR","Noto Sans CJK KR",sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(badge.txt, bx, by + 0.6);
      }
      if (isHov && !isSel) { ctx.strokeStyle = 'rgba(255,230,170,0.75)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(0, 0, r + 8, 0, 6.283); ctx.stroke(); }
      ctx.restore();
    });

    // warm light & cloud shadows (v1.8: 확 줄여 대비 유지)
    ctx.save();
    let lg = ctx.createRadialGradient(150, 60, 20, 150, 60, 1000);
    lg.addColorStop(0, 'rgba(255,214,140,0.08)'); lg.addColorStop(0.5, 'rgba(255,190,100,0.025)'); lg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = lg; ctx.fillRect(0, 0, LW, LH);
    for (let i = 0; i < 2; i++) {
      const cx = ((t * (10 + i * 6) + i * 600) % (LW + 500)) - 250;
      const cy = 260 + i * 380;
      const cg = ctx.createRadialGradient(cx, cy, 0, cx, cy, 320);
      cg.addColorStop(0, 'rgba(0,0,0,0.10)'); cg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = cg; ctx.save(); ctx.translate(cx, cy); ctx.scale(1.9, 0.55); ctx.translate(-cx, -cy);
      ctx.beginPath(); ctx.arc(cx, cy, 320, 0, 6.283); ctx.fill(); ctx.restore();
    }
    ctx.restore();
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 12; i++) {
      const x = ((i * 137.5 + t * (8 + i % 5)) % (LW + 40)) - 20;
      const y = ((i * 83.3 + Math.sin(t * 0.5 + i) * 30 + t * 4) % (LH + 20)) - 10;
      ctx.fillStyle = `rgba(255,210,130,${0.06 + 0.06 * Math.sin(t * 2 + i)})`;
      ctx.beginPath(); ctx.arc(x, y, 1.4 + (i % 3) * 0.5, 0, 6.283); ctx.fill();
    }
    ctx.restore();

    // labels + troop badges (screen space)
    drawLabelLayer(st, t);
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
    initTitle, initMap, resize, addMarch, cityAtClient, cityClientPos, cityScreenPos, getSeason,
    zoomIn: () => zoomBy(1.35), zoomOut: () => zoomBy(1 / 1.35), fitAll, centerOn, resetView,
    setStateGetter(fn) { getState = fn; },
    refresh() { try { resize(); syncFocusUI(); } catch (e) {} },
    // v1.14: 연결 강조(포커스) · 길 보기 토글 API
    focusCity, clearFocus, setRoadMode, toggleRoadMode: () => setRoadMode(roadMode === 'only' ? 'all' : 'only'),
    getFocusState: () => focusStateNow(getState()), getFocus: () => focusStateNow(getState()),
    getBadges: () => lastBadges.map((b) => ({ id: b.id, cat: b.cat, x: b.x, y: b.y, w: b.w, h: b.h })),
    syncFocusUI, pairCat: (oa, ob) => pairCat(getState(), oa, ob), neighborInfo: (fid) => neighborInfo(getState(), fid),
    getLabelRects() {
      return { view: lastLayout, hitRadius: HIT_R_CSS, edge: EDGE, rects: lastLabels.map((L) => ({ id: L.id, drawn: !!L.drawn, compact: !!L.compact, empty: !!L.empty, clamped: !!L.clamped, x: L.x, y: L.y, w: L.w, h: L.h, sx: L.sx, sy: L.sy, rs: L.rs, tr: L.tr, trTxt: L.trTxt })) };
    },
    hitCityCss, cityAtClient, markerScreen: (id) => { const st = getState(); const cs = st && st.cities ? st.cities[id] : null; return cs ? markerScreen(CITY[id], cs) : null; },
    attackableSet: () => attackableSet(getState()), relationOf: (owner) => relationOf(getState(), owner),
    hexA, roundRect, CITY, LW, LH, getView: () => view
  };
})();
