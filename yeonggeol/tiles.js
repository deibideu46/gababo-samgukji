/* ============================================================
   가바보영걸삼국 v3.2 리마스터 — 손그림 타일 텍스처 기반 지형 페인터 (24×15 전장 30종)
   - 타일 데이터(2D 배열)는 그대로 진실. 텍스처(assets/tiles/*.png)를
     유기적 마스크(블러 + 노이즈)로 합성해 한 폭의 수채/유화 일러스트처럼 그린다.
   - 유닛/통행 판정은 app.js의 타일 데이터만 따른다.
   ============================================================ */
(function (root) {
  'use strict';

  // ---- 결정적 난수 (타일 좌표 시드) ----
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function seedOf(x, y, s) { return (x * 73856093) ^ (y * 19349663) ^ ((s || 0) * 83492791); }

  const TILE_NAMES = ['grass', 'road', 'water', 'bank', 'forest', 'wall', 'stairs', 'cliff', 'bridge', 'tent', 'house'];

  function loadTileImages() {
    return Promise.all(TILE_NAMES.map(name => new Promise(res => {
      const im = new Image();
      im.onload = () => res([name, im]);
      im.onerror = () => { console.warn('[v31] 타일 텍스처 로드 실패', name); res([name, null]); };
      im.src = 'assets/tiles/' + name + '.png';
    }))).then(list => { const o = {}; list.forEach(p => { o[p[0]] = p[1]; }); return o; });
  }

  // ------------------------------------------------------------
  //  값 노이즈 (유기적 가장자리용)
  // ------------------------------------------------------------
  function makeValueNoise(cell, seed) {
    const cellSize = cell;
    const gw = 512, gh = 512;
    const grid = new Float32Array(gw * gh);
    const r = rng(seed);
    for (let i = 0; i < grid.length; i++) grid[i] = r();
    return function (x, y) {
      const fx = x / cellSize, fy = y / cellSize;
      const ix = ((Math.floor(fx) % (gw - 2)) + (gw - 2)) % (gw - 2), iy = ((Math.floor(fy) % (gh - 2)) + (gh - 2)) % (gh - 2);
      const tx = fx - Math.floor(fx), ty = fy - Math.floor(fy);
      const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      const a = grid[iy * gw + ix], b = grid[iy * gw + ix + 1], c = grid[(iy + 1) * gw + ix], d = grid[(iy + 1) * gw + ix + 1];
      return a * (1 - sx) * (1 - sy) + b * sx * (1 - sy) + c * (1 - sx) * sy + d * sx * sy;
    };
  }

  function makePattern(g, img, spanPx) {
    const c = document.createElement('canvas');
    c.width = Math.max(2, Math.round(spanPx)); c.height = Math.max(2, Math.round(spanPx));
    const cg = c.getContext('2d');
    cg.imageSmoothingEnabled = true; cg.imageSmoothingQuality = 'high';
    cg.drawImage(img, 0, 0, c.width, c.height);
    return g.createPattern(c, 'repeat');
  }

  // 마스크 캔버스: 도형(흰색) → 블러 → 노이즈로 가장자리 흩트리기
  function organicMask(Wm, Hm, drawFn, opt) {
    opt = opt || {};
    const mc = document.createElement('canvas'); mc.width = Wm; mc.height = Hm;
    const m = mc.getContext('2d'); m.fillStyle = '#fff'; m.strokeStyle = '#fff';
    drawFn(m);
    let src = mc;
    if (opt.blur) {
      const bc = document.createElement('canvas'); bc.width = Wm; bc.height = Hm;
      const b = bc.getContext('2d');
      b.filter = 'blur(' + opt.blur + 'px)';
      b.drawImage(mc, 0, 0);
      src = bc;
    }
    const out = document.createElement('canvas'); out.width = Wm; out.height = Hm;
    const o = out.getContext('2d', { willReadFrequently: true }); o.drawImage(src, 0, 0);
    if (opt.noiseAmp) {
      const id = o.getImageData(0, 0, Wm, Hm); const d = id.data;
      const n1 = makeValueNoise(opt.cell || 14, opt.seed || 7);
      const n2 = makeValueNoise((opt.cell || 14) / 2.6, (opt.seed || 7) + 31);
      const lo = opt.lo == null ? 0.30 : opt.lo, hi = opt.hi == null ? 0.72 : opt.hi;
      const amp = opt.noiseAmp;
      for (let y = 0; y < Hm; y++) {
        for (let x = 0; x < Wm; x++) {
          const i = (y * Wm + x) * 4 + 3;
          const a = d[i] / 255;
          if (a <= 0.004) { d[i] = 0; continue; }
          const nz = n1(x, y) * 0.62 + n2(x, y) * 0.38;
          let v = (a + (nz - 0.5) * amp - lo) / (hi - lo);
          v = v < 0 ? 0 : (v > 1 ? 1 : v); v = v * v * (3 - 2 * v);
          d[i] = Math.round(v * 255);
        }
      }
      o.putImageData(id, 0, 0);
    }
    return out;
  }

  function boundaryPoints(mask, stride) {
    const w = mask.width, h = mask.height;
    const d = mask.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
    const pts = []; let c = 0;
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const a = d[(y * w + x) * 4 + 3];
        if (a > 30 && a < 232) { c++; if (c % stride === 0) pts.push([x, y, a / 255]); }
      }
    }
    return pts;
  }

  function ellipseStr(g, cx, cy, rx, ry, fill, rot) {
    g.beginPath(); g.ellipse(cx, cy, rx, ry, rot || 0, 0, Math.PI * 2); g.fillStyle = fill; g.fill();
  }

  // ------------------------------------------------------------
  //  메인: 전체 지형 캔버스
  // ------------------------------------------------------------
  async function paintTerrain(rows, TS, opts) {
    opts = opts || {};
    const glyphA = opts.glyphA || '劉', glyphE = opts.glyphE || '華';
    const labelA = opts.labelA || '아군 본진', labelE = opts.labelE || '적군 본진';
    const imgs = await loadTileImages();
    const H = rows.length, W = rows[0].length;
    const T = TS, cw = W * TS, ch = H * TS;
    const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
    const ctx = cv.getContext('2d');
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';

    const at = (x, y) => (y < 0 || y >= H || x < 0 || x >= W) ? 'm' : rows[y][x];
    const MF = 0.5, mt = T * MF, mw = W * mt, mh = H * mt; // 마스크 해상도(타일당 64px)

    const tilesOf = chs => {
      const out = [];
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (chs.indexOf(rows[y][x]) >= 0) out.push([x, y]);
      return out;
    };
    const roadTiles = tilesOf('r');
    const waterTiles = tilesOf('~b');
    const forestTiles = tilesOf('f');

    // =========================================================
    //  1) 잔디 바탕 — 심리스 잔디 텍스처(3타일 주기) + 큰 스케일 변주
    // =========================================================
    if (imgs.grass) {
      const p1 = makePattern(ctx, imgs.grass, T * 3.05);
      ctx.save(); ctx.fillStyle = p1; ctx.fillRect(0, 0, cw, ch); ctx.restore();
      // 다른 스케일의 같은 텍스처를 은은히 겹쳐 반복감 제거
      ctx.save(); ctx.globalAlpha = 0.30; ctx.globalCompositeOperation = 'soft-light';
      const p2 = makePattern(ctx, imgs.grass, T * 4.35);
      ctx.translate(173, 291); ctx.fillStyle = p2; ctx.fillRect(-173, -291, cw, ch); ctx.restore();
    } else {
      ctx.fillStyle = '#7fa94c'; ctx.fillRect(0, 0, cw, ch);
    }
    // 큰 얼룩(햇빛/그늘 패치)
    const grd = rng(20261229);
    for (let i = 0; i < 26; i++) {
      const px = grd() * cw, py = grd() * ch, rr = T * (1.4 + grd() * 2.6);
      const g = ctx.createRadialGradient(px, py, 0, px, py, rr);
      const light = grd() < 0.5;
      g.addColorStop(0, light ? 'rgba(232,232,140,0.16)' : 'rgba(32,64,28,0.20)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.save(); ctx.globalCompositeOperation = light ? 'soft-light' : 'multiply';
      ctx.fillStyle = g; ctx.fillRect(px - rr, py - rr, rr * 2, rr * 2); ctx.restore();
    }

    // 공용 레이어 유틸 (전체 크기 임시 캔버스)
    function newLayer() { const c = document.createElement('canvas'); c.width = cw; c.height = ch; const g = c.getContext('2d'); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; return [c, g]; }
    function fillMasked(img, span, mask, opt) {
      opt = opt || {};
      const [lc, g] = newLayer();
      if (img) {
        const pat = makePattern(g, img, span);
        g.save(); g.translate(opt.ox || 0, opt.oy || 0); g.fillStyle = pat; g.fillRect(-(opt.ox || 0), -(opt.oy || 0), cw, ch); g.restore();
      } else { g.fillStyle = opt.color || '#000'; g.fillRect(0, 0, cw, ch); }
      if (mask) { g.globalCompositeOperation = 'destination-in'; g.drawImage(mask, 0, 0, cw, ch); }
      return [lc, g];
    }
    function stampMasked(img, span, mask, opt) {
      const [lc] = fillMasked(img, span, mask, opt);
      ctx.save(); ctx.globalAlpha = opt && opt.alpha != null ? opt.alpha : 1;
      if (opt && opt.blend) ctx.globalCompositeOperation = opt.blend;
      ctx.drawImage(lc, opt && opt.dx || 0, opt && opt.dy || 0);
      ctx.restore();
      lc.width = 1; lc.height = 1;
    }

    // =========================================================
    //  2) 흙길 — 유기적 마스크 + 잔디/자갈 가장자리 + 수레바퀴 결
    // =========================================================
    if (roadTiles.length && imgs.road) {
      const rr = rng(seedOf(11, 7, 5));
      const drawRoadShapes = (m, scale) => {
        for (const [x, y] of roadTiles) {
          const cx = (x + 0.5) * mt, cy = (y + 0.5) * mt;
          const jx = (rr() - 0.5) * mt * 0.16, jy = (rr() - 0.5) * mt * 0.16;
          const rx = mt * (0.70 + rr() * 0.12) * scale, ry = mt * (0.70 + rr() * 0.12) * scale;
          m.beginPath(); m.ellipse(cx + jx, cy + jy, rx, ry, rr() * 3.14, 0, 6.3); m.fill();
          // 이웃한 길 타일과 넓게 연결
          for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
            const nx = x + dx, ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= W || ny >= H || rows[ny][nx] !== 'r') continue;
            const mx = cx + dx * mt * 0.5, my = cy + dy * mt * 0.5;
            m.beginPath(); m.ellipse(mx, my, (dx ? mt * 0.42 : mt * 0.60) * scale, (dy ? mt * 0.42 : mt * 0.60) * scale, 0, 0, 6.3); m.fill();
          }
        }
      };
      const roadMask = organicMask(mw, mh, m => drawRoadShapes(m, 1.0), { blur: 4.5, noiseAmp: 0.62, cell: 13, seed: 41, lo: 0.34, hi: 0.70 });
      const roadWide = organicMask(mw, mh, m => drawRoadShapes(m, 1.16), { blur: 7, noiseAmp: 0.30, cell: 16, seed: 43, lo: 0.42, hi: 0.72 });

      // 길 가장자리의 젖은 흙 그늘(길보다 살짝 넓게)
      stampMasked(null, 0, roadWide, { color: 'rgba(64,44,22,0.55)', alpha: 0.62 });
      // 본체: 흙 텍스처
      stampMasked(imgs.road, T * 2.4, roadMask, { alpha: 1 });

      // 수레바퀴 자국(길 내부에만, source-atop으로 마스킹된 레이어 위에)
      {
        const [lc, g] = fillMasked(imgs.road, T * 2.4, roadMask);
        g.globalCompositeOperation = 'source-atop';
        g.strokeStyle = 'rgba(88,58,28,0.30)'; g.lineCap = 'round';
        const rl = ch => ch === 'r' || ch === 'b' || ch === 'E';
        for (const [x, y] of roadTiles) {
          const h = (rl(at(x - 1, y)) ? 1 : 0) + (rl(at(x + 1, y)) ? 1 : 0);
          const v = (rl(at(x, y - 1)) ? 1 : 0) + (rl(at(x, y + 1)) ? 1 : 0);
          const X = x * T, Y = y * T;
          if (h === 2 && v <= 1) {
            // 가로로 뻗은 길 — 좌우로 매끄럽게 이어지는 두 줄 수레바퀴 자국
            for (const yy of [0.36, 0.65]) {
              g.lineWidth = T * 0.034;
              const y0 = Y + T * yy + Math.sin(X * 0.017 + yy * 9) * T * 0.012;
              const yc = Y + T * yy + Math.sin((X + T * 0.5) * 0.017 + yy * 9) * T * 0.020;
              const y1 = Y + T * yy + Math.sin((X + T) * 0.017 + yy * 9) * T * 0.012;
              g.beginPath(); g.moveTo(X - 2, y0);
              g.quadraticCurveTo(X + T * 0.5, yc, X + T + 2, y1); g.stroke();
            }
          } else if (v === 2 && h <= 1) {
            // 세로로 뻗은 길
            for (const xx of [0.38, 0.63]) {
              g.lineWidth = T * 0.034;
              const x0 = X + T * xx + Math.sin(Y * 0.019 + xx * 7) * T * 0.012;
              const xc = X + T * xx + Math.sin((Y + T * 0.5) * 0.019 + xx * 7) * T * 0.020;
              const x1 = X + T * xx + Math.sin((Y + T) * 0.019 + xx * 7) * T * 0.012;
              g.beginPath(); g.moveTo(x0, Y - 2);
              g.quadraticCurveTo(xc, Y + T * 0.5, x1, Y + T + 2); g.stroke();
            }
          }
        }
        // 밝은 흙 하이라이트 점
        g.fillStyle = 'rgba(246,220,170,0.20)';
        for (let i = 0; i < roadTiles.length * 14; i++) {
          const x = grd() * cw, y = grd() * ch;
          g.beginPath(); g.arc(x, y, 1.5 + grd() * 3.5, 0, 6.3); g.fill();
        }
        ctx.drawImage(lc, 0, 0);
        lc.width = 1; lc.height = 1;
      }

      // 가장자리 잔풀·자갈 흩뿌리기
      const pts = boundaryPoints(roadMask, 5);
      const br = rng(seedOf(5, 9, 3));
      ctx.save();
      ctx.lineCap = 'round';
      for (const [mx0, my0, a] of pts) {
        const px = mx0 / MF, py = my0 / MF;
        const k = br();
        if (k < 0.52) {
          // 잔풀 포기
          const n = 3 + ((br() * 3) | 0);
          for (let j = 0; j < n; j++) {
            const ang = -Math.PI / 2 + (br() - 0.5) * 1.5;
            const len = T * (0.045 + br() * 0.05);
            ctx.strokeStyle = ['#9fcb63', '#7fae48', '#6b9a3c', '#b8d97a'][(br() * 4) | 0];
            ctx.globalAlpha = 0.55 + br() * 0.35;
            ctx.lineWidth = T * (0.014 + br() * 0.012);
            ctx.beginPath(); ctx.moveTo(px + (br() - 0.5) * T * 0.03, py);
            ctx.quadraticCurveTo(px + Math.cos(ang) * len * 0.5 + (br() - 0.5) * 5, py + Math.sin(ang) * len * 0.6, px + Math.cos(ang) * len, py + Math.sin(ang) * len);
            ctx.stroke();
          }
        } else if (k < 0.78) {
          // 자갈
          const r0 = T * (0.012 + br() * 0.022);
          ctx.globalAlpha = 0.85;
          ellipseStr(ctx, px + r0 * 0.25, py + r0 * 0.35, r0 * 1.15, r0 * 0.8, 'rgba(54,36,16,0.42)');
          ellipseStr(ctx, px, py, r0, r0 * 0.72, '#bfb29e');
          ellipseStr(ctx, px - r0 * 0.25, py - r0 * 0.2, r0 * 0.5, r0 * 0.36, '#e8dcc6');
        }
      }
      ctx.restore();
    }

    // =========================================================
    //  3) 강 — 기슭(모래·조약돌) + 수변 그림자 + 거품 + 물 텍스처
    // =========================================================
    if (waterTiles.length && imgs.water) {
      const wr = rng(seedOf(3, 17, 9));
      const drawWaterShapes = (m, scale) => {
        for (const [x, y] of waterTiles) {
          const cx = (x + 0.5) * mt, cy = (y + 0.5) * mt;
          const rx = mt * (0.80 + wr() * 0.05) * scale, ry = mt * (0.80 + wr() * 0.05) * scale;
          m.beginPath(); m.ellipse(cx, cy, rx, ry, wr() * 3.14, 0, 6.3); m.fill();
        }
      };
      const bankMask = organicMask(mw, mh, m => drawWaterShapes(m, 1.0), { blur: 5, noiseAmp: 0.42, cell: 12, seed: 61, lo: 0.34, hi: 0.72 });
      const waterMask = organicMask(mw, mh, m => drawWaterShapes(m, 0.78), { blur: 3.2, noiseAmp: 0.34, cell: 10, seed: 67, lo: 0.34, hi: 0.68 });

      // 기슭 그늘 → 기슭 텍스처
      stampMasked(null, 0, bankMask, { color: 'rgba(28,24,14,0.5)', alpha: 0.5, dx: 3, dy: 5 });
      stampMasked(imgs.bank, T * 2.2, bankMask, { alpha: 1 });
      // 물가 안쪽 어두운 그림자
      stampMasked(null, 0, waterMask, { color: 'rgba(8,22,32,0.75)', alpha: 0.55, dx: 0, dy: 5 });
      // 물 본체
      stampMasked(imgs.water, T * 2.4, waterMask, { alpha: 1 });

      // 물가 거품 — 물 마스크 안쪽 경계를 따라 흰 물결 점/선
      {
        const [fc, fg] = newLayer();
        const pts = boundaryPoints(waterMask, 3);
        const fr = rng(seedOf(13, 5, 2));
        fg.lineCap = 'round';
        for (const [mx0, my0, a] of pts) {
          const px = mx0 / MF, py = my0 / MF;
          if (fr() < 0.35) continue;
          const rad = T * (0.012 + fr() * 0.022);
          fg.fillStyle = 'rgba(232,248,252,' + (0.35 + fr() * 0.5).toFixed(2) + ')';
          fg.beginPath(); fg.ellipse(px, py - 2, rad * (1 + fr() * 1.2), rad * 0.8, fr() * 1.2, 0, 6.3); fg.fill();
          if (fr() < 0.30) {
            fg.strokeStyle = 'rgba(240,252,255,0.55)'; fg.lineWidth = T * 0.026;
            fg.beginPath(); fg.moveTo(px - rad * 2, py - T * 0.055);
            fg.quadraticCurveTo(px, py - T * 0.085, px + rad * 2, py - T * 0.05); fg.stroke();
          }
        }
        fg.globalCompositeOperation = 'destination-in';
        fg.drawImage(waterMask, 0, 0, cw, ch);
        ctx.drawImage(fc, 0, 0);
        fc.width = 1; fc.height = 1;
      }
      // 물 내부 은은한 깊이 그라데이션(가장자리 살짝 어둡게)
      {
        const [wc, wg] = fillMasked(imgs.water, T * 2.4, waterMask);
        wg.globalCompositeOperation = 'source-atop';
        const lg = wg.createLinearGradient(0, 0, cw, 0);
        lg.addColorStop(0, 'rgba(6,26,44,0.20)'); lg.addColorStop(0.5, 'rgba(0,0,0,0)'); lg.addColorStop(1, 'rgba(6,26,44,0.20)');
        wg.fillStyle = lg; wg.fillRect(0, 0, cw, ch);
        // 맑은 반짝임
        const sr = rng(seedOf(31, 11, 4));
        wg.fillStyle = 'rgba(220,246,255,0.35)';
        for (let i = 0; i < waterTiles.length * 7; i++) {
          const [tx, ty] = waterTiles[(sr() * waterTiles.length) | 0];
          const px = (tx + 0.15 + sr() * 0.7) * T, py = (ty + 0.15 + sr() * 0.7) * T;
          wg.beginPath(); wg.ellipse(px, py, T * (0.03 + sr() * 0.05), T * 0.012, -0.15, 0, 6.3); wg.fill();
        }
        ctx.drawImage(wc, 0, 0);
        wc.width = 1; wc.height = 1;
      }
    }

    // =========================================================
    //  4) 숲 — 텍스처 수관 덩어리 + 입체 하이라이트 + 접촉 그림자
    // =========================================================
    if (forestTiles.length && imgs.forest) {
      const frnd = rng(seedOf(7, 21, 6));
      const blobs = [];
      for (const [x, y] of forestTiles) {
        // 타일당 2~3개의 수관 덩어리
        const n = 2 + ((frnd() * 2) | 0);
        for (let k = 0; k < n; k++) {
          const bx = (x + 0.5 + (frnd() - 0.5) * 0.44) * mt, by = (y + 0.5 + (frnd() - 0.5) * 0.44) * mt;
          const br = mt * (0.44 + frnd() * 0.16);
          blobs.push({ x: bx, y: by, r: br });
        }
      }
      const canopyMask = organicMask(mw, mh, m => {
        for (const b of blobs) { m.beginPath(); m.arc(b.x, b.y, b.r, 0, 6.3); m.fill(); }
      }, { blur: 3.4, noiseAmp: 0.5, cell: 8, seed: 73, lo: 0.34, hi: 0.70 });

      // 접촉 그림자 (남동쪽으로 오프셋)
      stampMasked(null, 0, canopyMask, { color: 'rgba(10,20,8,0.85)', alpha: 0.52, dx: 12, dy: 16 });
      // 수관 텍스처
      const [fc, fg] = fillMasked(imgs.forest, T * 1.85, canopyMask);
      fg.globalCompositeOperation = 'source-atop';
      // 덩어리마다 왼쪽 위 햇빛 / 오른쪽 아래 그늘
      for (const b of blobs) {
        const cx = b.x / MF, cy = b.y / MF, rad = b.r / MF;
        const lg = fg.createRadialGradient(cx - rad * 0.42, cy - rad * 0.48, rad * 0.08, cx, cy, rad * 1.05);
        lg.addColorStop(0, 'rgba(248,244,160,0.34)');
        lg.addColorStop(0.45, 'rgba(180,210,110,0.10)');
        lg.addColorStop(0.78, 'rgba(10,28,10,0.0)');
        lg.addColorStop(1, 'rgba(6,18,8,0.62)');
        fg.fillStyle = lg; fg.beginPath(); fg.arc(cx, cy, rad * 1.05, 0, 6.3); fg.fill();
        // 잎 반짝임
        for (let i = 0; i < 7; i++) {
          const a = -2.8 + frnd() * 2.2, d = rad * (0.15 + frnd() * 0.62);
          fg.fillStyle = 'rgba(214,238,150,' + (0.30 + frnd() * 0.35).toFixed(2) + ')';
          fg.beginPath(); fg.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, rad * (0.04 + frnd() * 0.05), 0, 6.3); fg.fill();
        }
      }
      ctx.drawImage(fc, 0, 0);
      fc.width = 1; fc.height = 1;
    }

    // =========================================================
    //  5) 구조물 타일 (계단·성벽·절벽·다리·천막·민가·본진)
    // =========================================================
    const ROADLIKE = { r: 1, A: 1, E: 1, s: 1, b: 1 };
    function tilePatternFill(g, img, span, X, Y, T2, ox, oy) {
      // 타일별로 다른 부분을 쓰도록 오프셋된 패턴
      const p = makePattern(g, img, span);
      g.save(); g.translate(ox || 0, oy || 0); g.fillStyle = p;
      g.fillRect(X - (ox || 0), Y - (oy || 0), T2, T2); g.restore();
    }

    function paintStairs(X, Y, rnd, x, y) {
      if (imgs.stairs) tilePatternFill(ctx, imgs.stairs, T * 0.95, X, Y, T, -((x * 37) % 29), -((y * 53) % 23));
      else { ctx.fillStyle = '#b3a892'; ctx.fillRect(X, Y, T, T); }
      // 톤 보정: 계단의 오목한 면 강조
      const g = ctx.createLinearGradient(0, Y, 0, Y + T);
      g.addColorStop(0, 'rgba(255,246,218,0.22)'); g.addColorStop(0.5, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(24,16,8,0.34)');
      ctx.fillStyle = g; ctx.fillRect(X, Y, T, T);
      // 이끼·균열
      if (rnd() < 0.65) {
        const mx = X + T * (0.14 + rnd() * 0.72), my = Y + T * (0.14 + rnd() * 0.72);
        ellipseStr(ctx, mx, my, T * (0.05 + rnd() * 0.07), T * 0.04, 'rgba(100,132,62,0.42)');
        ellipseStr(ctx, mx + T * 0.04, my + T * 0.02, T * 0.03, T * 0.022, 'rgba(150,180,96,0.5)');
      }
      if (at(x, y - 1) === 'w' || at(x - 1, y) === 'w') {
        ctx.fillStyle = 'rgba(20,16,10,0.32)'; ctx.fillRect(X, Y, T, T * 0.15); ctx.fillRect(X, Y, T * 0.13, T);
      }
      if (at(x, y + 1) !== 's' && at(x, y + 1) !== 'w' && at(x, y + 1) !== 'A') {
        ctx.fillStyle = 'rgba(16,12,6,0.6)'; ctx.fillRect(X, Y + T - Math.max(2, T * 0.03), T, Math.max(2, T * 0.03));
        const eg = ctx.createLinearGradient(X, Y + T * 0.82, X, Y + T);
        eg.addColorStop(0, 'rgba(44,34,18,0)'); eg.addColorStop(1, 'rgba(44,34,18,0.62)');
        ctx.fillStyle = eg; ctx.fillRect(X, Y + T * 0.82, T, T * 0.18);
      }
      if (at(x + 1, y) !== 's' && at(x + 1, y) !== 'w') {
        const eg = ctx.createLinearGradient(X + T * 0.84, 0, X + T, 0);
        eg.addColorStop(0, 'rgba(40,30,16,0)'); eg.addColorStop(1, 'rgba(40,30,16,0.34)');
        ctx.fillStyle = eg; ctx.fillRect(X + T * 0.84, Y, T * 0.16, T);
      }
    }

    function paintWall(X, Y, rnd, x, y) {
      const topH = T * 0.60;
      // 하단 성벽 면 (석축)
      if (imgs.wall) tilePatternFill(ctx, imgs.wall, T * 1.05, X, Y + topH, T, (x * 29) % 17, (y * 41) % 13);
      else { ctx.fillStyle = '#6c6356'; ctx.fillRect(X, Y + topH, T, T - topH); }
      const fg = ctx.createLinearGradient(0, Y + topH, 0, Y + T);
      fg.addColorStop(0, 'rgba(70,56,40,0.28)'); fg.addColorStop(0.4, 'rgba(42,32,20,0.52)'); fg.addColorStop(1, 'rgba(10,8,4,0.80)');
      ctx.fillStyle = fg; ctx.fillRect(X, Y + topH, T, T - topH);
      // 성벽 면 세로 이음
      ctx.strokeStyle = 'rgba(24,18,12,0.55)'; ctx.lineWidth = Math.max(1.2, T * 0.015);
      for (let i = 0; i < 4; i++) {
        const xx = X + (i + (rnd() < 0.5 ? 0.5 : 0)) * (T / 4);
        ctx.beginPath(); ctx.moveTo(xx, Y + topH); ctx.lineTo(xx, Y + T); ctx.stroke();
      }
      ctx.beginPath(); ctx.moveTo(X, Y + topH + (T - topH) * 0.5); ctx.lineTo(X + T, Y + topH + (T - topH) * 0.5); ctx.stroke();
      // 하단 경계 그림자
      ctx.fillStyle = 'rgba(12,8,4,0.35)'; ctx.fillRect(X, Y + T - Math.max(2, T * 0.035), T, Math.max(2, T * 0.035));

      // 상단 성루(순찰로)
      if (imgs.wall) tilePatternFill(ctx, imgs.wall, T * 1.15, X, Y + T * 0.12, T, -((x * 19) % 29), -((y * 31) % 23));
      else { ctx.fillStyle = '#a79d8e'; ctx.fillRect(X, Y, T, topH); }
      ctx.save(); ctx.beginPath(); ctx.rect(X, Y, T, topH); ctx.clip();
      const tg = ctx.createLinearGradient(X, Y, X + T, Y + topH);
      tg.addColorStop(0, 'rgba(255,244,214,0.26)'); tg.addColorStop(0.5, 'rgba(24,16,8,0.16)'); tg.addColorStop(1, 'rgba(20,14,8,0.46)');
      ctx.fillStyle = tg; ctx.fillRect(X, Y, T, topH);
      ctx.restore();
      // 흉벽(성가퀴) — 입체 베벨
      const merW = T * 0.205, merH = T * 0.185, gap = (T - merW * 4) / 5;
      for (let i = 0; i < 4; i++) {
        const mx = X + gap + i * (merW + gap);
        // 아래쪽 그림자
        ctx.fillStyle = 'rgba(16,10,4,0.68)'; ctx.fillRect(mx + 2, Y + merH, merW, T * 0.065);
        const mg = ctx.createLinearGradient(mx, Y, mx + merW, Y + merH);
        mg.addColorStop(0, '#fdf3da'); mg.addColorStop(0.5, '#d8cbaf'); mg.addColorStop(1, '#978a73');
        ctx.fillStyle = mg;
        ctx.beginPath();
        ctx.moveTo(mx + 1, Y); ctx.lineTo(mx + merW - 1, Y); ctx.lineTo(mx + merW, Y + merH); ctx.lineTo(mx, Y + merH); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(34,24,12,0.75)'; ctx.lineWidth = Math.max(1, T * 0.014); ctx.stroke();
        ctx.fillStyle = 'rgba(255,252,236,0.70)'; ctx.fillRect(mx + 1.5, Y + 1.5, merW - 3, Math.max(1.5, T * 0.028));
        // 성가퀴 위 이끼 점
        if (rnd() < 0.4) ellipseStr(ctx, mx + merW * (0.3 + rnd() * 0.4), Y + merH * 0.55, merW * 0.22, merH * 0.16, 'rgba(104,128,66,0.45)');
      }
      // 성루 앞 절벽면 하이라이트
      ctx.fillStyle = 'rgba(255,246,225,0.28)'; ctx.fillRect(X, Y + topH, T, Math.max(1.5, T * 0.022));
      if (at(x, y - 1) === 'w') { ctx.fillStyle = 'rgba(10,8,5,0.30)'; ctx.fillRect(X, Y, T, T * 0.06); }
      if (rnd() < 0.6) ellipseStr(ctx, X + T * rnd(), Y + T * 0.76, T * 0.09, T * 0.045, 'rgba(88,116,60,0.5)');
    }

    function paintCliff(X, Y, rnd, x, y) {
      const belowCliff = at(x, y + 1) === 'm';
      const faceY = belowCliff ? Y + T + 2 : Y + T * 0.60;
      // 고원 상면 — 바위 텍스처
      ctx.save(); ctx.beginPath(); ctx.rect(X, Y, T, faceY - Y); ctx.clip();
      if (imgs.cliff) tilePatternFill(ctx, imgs.cliff, T * 1.2, X, Y, T, -((x * 47) % 31), -((y * 61) % 29));
      else { ctx.fillStyle = '#a48f6d'; ctx.fillRect(X, Y, T, T); }
      // 상면 입체 음영
      const rg = ctx.createLinearGradient(X, Y, X + T, Y + T);
      rg.addColorStop(0, 'rgba(255,244,214,0.34)'); rg.addColorStop(0.45, 'rgba(0,0,0,0)'); rg.addColorStop(1, 'rgba(26,16,8,0.48)');
      ctx.fillStyle = rg; ctx.fillRect(X, Y, T, T);
      if (at(x, y - 1) !== 'm') { ctx.fillStyle = 'rgba(255,246,216,0.40)'; ctx.fillRect(X, Y, T, T * 0.05); }
      if (at(x - 1, y) !== 'm') { ctx.fillStyle = 'rgba(255,240,208,0.26)'; ctx.fillRect(X, Y, T * 0.05, T); }
      if (at(x + 1, y) !== 'm') { ctx.fillStyle = 'rgba(30,22,14,0.36)'; ctx.fillRect(X + T - T * 0.06, Y, T * 0.06, T); }
      // 균열
      ctx.strokeStyle = 'rgba(44,30,16,0.72)'; ctx.lineCap = 'round';
      for (let i = 0; i < 4; i++) {
        ctx.lineWidth = T * (0.012 + rnd() * 0.012);
        let cx = X + T * (0.25 + rnd() * 0.5), cy = Y + T * (0.2 + rnd() * 0.3);
        ctx.beginPath(); ctx.moveTo(cx, cy);
        for (let k = 0; k < 3; k++) { cx += (rnd() - 0.5) * T * 0.18; cy += (rnd() - 0.2) * T * 0.1; ctx.lineTo(cx, cy); }
        ctx.stroke();
      }
      // 이끼·풀
      if (rnd() < 0.6) {
        const gx = X + T * (0.22 + rnd() * 0.56), gy = Y + T * (0.2 + rnd() * 0.26);
        ellipseStr(ctx, gx, gy, T * (0.09 + rnd() * 0.08), T * 0.06, 'rgba(104,136,70,0.55)');
        ellipseStr(ctx, gx + T * 0.03, gy - T * 0.02, T * 0.05, T * 0.035, 'rgba(148,176,98,0.62)');
      }
      ctx.restore();
      // 남쪽 절벽 단면(층리)
      if (!belowCliff) {
        const fy = Y + T * 0.60;
        ctx.save();
        ctx.beginPath(); ctx.rect(X, fy, T, T - (fy - Y)); ctx.clip();
        if (imgs.cliff) tilePatternFill(ctx, imgs.cliff, T * 1.6, X, Y + T * 3, T, (x * 13) % 21, (y * 17) % 19);
        const fgrad = ctx.createLinearGradient(0, fy, 0, Y + T);
        fgrad.addColorStop(0, 'rgba(86,66,44,0.28)'); fgrad.addColorStop(0.45, 'rgba(44,32,20,0.62)'); fgrad.addColorStop(1, 'rgba(18,12,6,0.82)');
        ctx.fillStyle = fgrad; ctx.fillRect(X, fy, T, T - (fy - Y));
        for (let i = 0; i < 9; i++) {
          const xx = X + rnd() * T;
          ctx.strokeStyle = rnd() < 0.55 ? 'rgba(16,10,4,0.55)' : 'rgba(210,184,142,0.30)';
          ctx.lineWidth = T * (0.016 + rnd() * 0.026);
          ctx.beginPath(); ctx.moveTo(xx, fy - T * 0.02); ctx.lineTo(xx + (rnd() - 0.5) * T * 0.16, Y + T + 2); ctx.stroke();
        }
        ctx.fillStyle = 'rgba(255,238,204,0.30)'; ctx.fillRect(X, fy, T, T * 0.03);
        ctx.restore();
      } else {
        // 맨 아래 행: 단면이 화면 끝까지
        const fy = Y + T * 0.55;
        const fgrad = ctx.createLinearGradient(0, fy, 0, Y + T);
        fgrad.addColorStop(0, 'rgba(40,30,18,0.0)'); fgrad.addColorStop(1, 'rgba(14,10,4,0.78)');
        ctx.fillStyle = fgrad; ctx.fillRect(X, fy, T, T - (fy - Y));
      }
    }

    function paintBridge(X, Y, rnd, x, y) {
      const up = at(x, y - 1), dn = at(x, y + 1), lf = at(x - 1, y), rt = at(x + 1, y);
      const railTop = up !== 'b', railBot = dn !== 'b';
      const deckT = railTop ? Y + T * 0.13 : Y - 2, deckB = railBot ? Y + T - T * 0.13 : Y + T + 2;
      // 물 위 그림자
      ctx.fillStyle = 'rgba(4,16,28,0.5)'; ctx.fillRect(X, deckB + T * 0.02, T, T * 0.07);
      if (railTop) { ctx.fillStyle = 'rgba(4,16,28,0.35)'; ctx.fillRect(X, deckT + T * 0.06, T, T * 0.05); }
      // 판자 데크 — 나무 텍스처
      ctx.save();
      ctx.beginPath(); ctx.rect(X, deckT, T, deckB - deckT); ctx.clip();
      if (imgs.bridge) {
        // 텍스처의 판자 결(세로 줄)이 다리 진행 방향과 수직이 되게 그대로 사용
        const span = T * 0.92;
        const p = makePattern(ctx, imgs.bridge, span);
        ctx.fillStyle = p; ctx.fillRect(X, deckT, T, deckB - deckT);
      } else { ctx.fillStyle = '#b3834b'; ctx.fillRect(X, deckT, T, deckB - deckT); }
      const dg = ctx.createLinearGradient(0, deckT, 0, deckB);
      dg.addColorStop(0, 'rgba(255,236,196,0.22)'); dg.addColorStop(0.5, 'rgba(0,0,0,0)'); dg.addColorStop(1, 'rgba(26,14,4,0.42)');
      ctx.fillStyle = dg; ctx.fillRect(X, deckT, T, deckB - deckT);
      // 가로 빔
      ctx.fillStyle = 'rgba(70,42,18,0.42)'; ctx.fillRect(X, Y + T * 0.31, T, T * 0.04); ctx.fillRect(X, Y + T * 0.66, T, T * 0.04);
      ctx.restore();
      // 난간
      const rail = (yy) => {
        ctx.fillStyle = 'rgba(6,20,34,0.45)'; ctx.fillRect(X, yy + T * 0.085, T, T * 0.035);
        const rg = ctx.createLinearGradient(0, yy, 0, yy + T * 0.085);
        rg.addColorStop(0, '#a36b34'); rg.addColorStop(0.45, '#7a4c21'); rg.addColorStop(1, '#4a2c12');
        ctx.fillStyle = rg; ctx.fillRect(X, yy, T, T * 0.085);
        ctx.fillStyle = 'rgba(255,224,170,0.45)'; ctx.fillRect(X, yy, T, Math.max(1.5, T * 0.018));
        ctx.fillStyle = 'rgba(20,10,4,0.5)'; ctx.fillRect(X, yy + T * 0.085 - 1, T, Math.max(1.5, T * 0.014));
        for (let i = 0; i < 3; i++) {
          const px = X + (i * T) / 2.2 + T * 0.05;
          ctx.fillStyle = 'rgba(12,6,2,0.55)'; ctx.fillRect(px + 2, yy - T * 0.02, T * 0.085, T * 0.13);
          ctx.fillStyle = '#6a421c'; ctx.fillRect(px, yy - T * 0.028, T * 0.08, T * 0.13);
          ctx.fillStyle = 'rgba(255,214,150,0.5)'; ctx.fillRect(px, yy - T * 0.028, T * 0.08, T * 0.024);
          ctx.fillStyle = '#3a2410'; ctx.fillRect(px + T * 0.035, yy - T * 0.028, Math.max(1.5, T * 0.02), T * 0.13);
        }
      };
      if (railTop) rail(Y + T * 0.015);
      if (railBot) rail(Y + T * 0.885);
      // 다리 입구 기둥
      if (lf !== 'b') {
        ctx.fillStyle = 'rgba(10,6,2,0.5)'; ctx.fillRect(X + T * 0.03, Y, T * 0.09, T);
        ctx.fillStyle = '#5a3818'; ctx.fillRect(X, Y, T * 0.075, T);
        ctx.fillStyle = 'rgba(255,220,160,0.3)'; ctx.fillRect(X, Y, T * 0.022, T);
      }
      if (rt !== 'b') {
        ctx.fillStyle = 'rgba(20,10,4,0.5)'; ctx.fillRect(X + T - T * 0.07, Y, T * 0.07, T);
        ctx.fillStyle = '#3f2610'; ctx.fillRect(X + T - T * 0.06, Y, T * 0.03, T);
      }
    }

    function paintTent(X, Y, rnd, x, y) {
      const cx = X + T * 0.5, cy = Y + T * 0.52;
      // 접촉 그림자 (남동쪽)
      ctx.save(); ctx.filter = 'blur(' + Math.round(T * 0.055) + 'px)';
      ellipseStr(ctx, cx + T * 0.08, cy + T * 0.11, T * 0.44, T * 0.34, 'rgba(10,18,8,0.55)');
      ctx.restore();
      if (imgs.tent) {
        const S = T * 1.14;
        ctx.drawImage(imgs.tent, cx - S * 0.5, cy - S * 0.5, S, S);
      } else {
        ellipseStr(ctx, cx, cy, T * 0.38, T * 0.36, '#e2d0ac');
        ellipseStr(ctx, cx, cy, T * 0.7 * 0.1, T * 0.1, '#875a2a');
      }
      // 은은한 메달 위 햇빛
      ctx.save(); ctx.globalCompositeOperation = 'soft-light';
      const hg = ctx.createRadialGradient(cx - T * 0.12, cy - T * 0.14, 0, cx, cy, T * 0.42);
      hg.addColorStop(0, 'rgba(255,250,210,0.55)'); hg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(cx, cy, T * 0.42, 0, 6.3); ctx.fill(); ctx.restore();
    }

    function paintVillage(X, Y, rnd, x, y) {
      const cx = X + T * 0.5, cy = Y + T * 0.52;
      ctx.save(); ctx.filter = 'blur(' + Math.round(T * 0.05) + 'px)';
      ellipseStr(ctx, cx + T * 0.09, cy + T * 0.12, T * 0.44, T * 0.34, 'rgba(10,16,8,0.55)');
      ctx.restore();
      if (imgs.house) {
        const S = T * 1.22;
        ctx.drawImage(imgs.house, cx - S * 0.5, cy - S * 0.5, S, S);
      } else {
        ctx.fillStyle = '#4f6a82'; ctx.fillRect(X + T * 0.1, Y + T * 0.12, T * 0.8, T * 0.6);
      }
    }

    function flag(px, py, w, h, colA, colB, glyph) {
      ctx.fillStyle = 'rgba(15,12,8,0.42)'; ctx.fillRect(px + T * 0.035, py, T * 0.05, h);
      ctx.fillStyle = '#6a4a26'; ctx.fillRect(px, py, T * 0.042, h);
      ctx.fillStyle = '#c69b5c'; ctx.fillRect(px - T * 0.01, py - T * 0.04, T * 0.062, T * 0.055);
      const g = ctx.createLinearGradient(px, py, px + w, py);
      g.addColorStop(0, colA); g.addColorStop(1, colB);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(px + T * 0.04, py + T * 0.07);
      ctx.quadraticCurveTo(px + w * 0.5, py - T * 0.02, px + w, py + T * 0.09);
      ctx.quadraticCurveTo(px + w * 0.84, py + T * 0.21, px + w * 0.94, py + T * 0.36);
      ctx.quadraticCurveTo(px + w * 0.5, py + T * 0.25, px + T * 0.04, py + T * 0.42);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(255,220,140,0.8)'; ctx.lineWidth = T * 0.02; ctx.stroke();
      if (glyph) {
        ctx.save();
        ctx.fillStyle = 'rgba(255,248,225,0.96)';
        ctx.font = '700 ' + Math.round(T * 0.2) + 'px "Noto Serif CJK KR", serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(glyph, px + w * 0.44, py + T * 0.2);
        ctx.restore();
      }
    }

    function paintAllyHQ(X, Y, rnd, x, y) {
      if (imgs.wall) tilePatternFill(ctx, imgs.wall, T * 1.7, X, Y, T, -((x * 23) % 17), -((y * 37) % 19));
      else { ctx.fillStyle = '#cdc3ae'; ctx.fillRect(X, Y, T, T); }
      const g = ctx.createLinearGradient(X, Y, X + T, Y + T);
      g.addColorStop(0, 'rgba(255,246,220,0.35)'); g.addColorStop(1, 'rgba(24,20,30,0.30)');
      ctx.fillStyle = g; ctx.fillRect(X, Y, T, T);
      // 발밑 청색 링
      ctx.strokeStyle = 'rgba(96,176,255,0.75)'; ctx.lineWidth = T * 0.04;
      ctx.beginPath(); ctx.ellipse(X + T * 0.5, Y + T * 0.64, T * 0.32, T * 0.2, 0, 0, 6.3); ctx.stroke();
      ctx.fillStyle = 'rgba(80,160,255,0.16)'; ctx.beginPath(); ctx.ellipse(X + T * 0.5, Y + T * 0.64, T * 0.32, T * 0.2, 0, 0, 6.3); ctx.fill();
      flag(X + T * 0.42, Y + T * 0.08, T * 0.54, T * 0.74, '#3f97f0', '#1c5cb0', glyphA);
      ctx.save();
      ctx.fillStyle = 'rgba(232,244,255,0.98)';
      ctx.font = '700 ' + Math.round(T * 0.135) + 'px "Noto Sans CJK KR", sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.strokeStyle = 'rgba(10,14,20,0.82)'; ctx.lineWidth = T * 0.032; ctx.lineJoin = 'round';
      ctx.strokeText(labelA, X + T * 0.5, Y + T * 0.93); ctx.fillText(labelA, X + T * 0.5, Y + T * 0.93);
      ctx.restore();
    }

    function paintEnemyHQ(X, Y, rnd, x, y) {
      if (imgs.road) tilePatternFill(ctx, imgs.road, T * 1.9, X, Y, T, -((x * 31) % 27), -((y * 53) % 23));
      else { ctx.fillStyle = '#b79a70'; ctx.fillRect(X, Y, T, T); }
      const dk = ctx.createLinearGradient(X, Y, X + T, Y + T);
      dk.addColorStop(0, 'rgba(40,26,14,0.16)'); dk.addColorStop(1, 'rgba(20,10,6,0.42)');
      ctx.fillStyle = dk; ctx.fillRect(X, Y, T, T);
      // 붉은 융단 + 금테
      const cg = ctx.createRadialGradient(X + T * 0.5, Y + T * 0.58, T * 0.05, X + T * 0.5, Y + T * 0.58, T * 0.4);
      cg.addColorStop(0, '#c84a3c'); cg.addColorStop(1, '#7a221c');
      ctx.fillStyle = cg; ctx.beginPath(); ctx.ellipse(X + T * 0.5, Y + T * 0.58, T * 0.37, T * 0.3, 0, 0, 6.3); ctx.fill();
      ctx.strokeStyle = 'rgba(244,212,128,0.9)'; ctx.lineWidth = T * 0.028;
      ctx.beginPath(); ctx.ellipse(X + T * 0.5, Y + T * 0.58, T * 0.32, T * 0.25, 0, 0, 6.3); ctx.stroke();
      flag(X + T * 0.42, Y + T * 0.08, T * 0.54, T * 0.74, '#e3594a', '#8f2119', glyphE);
      ellipseStr(ctx, X + T * 0.18, Y + T * 0.845, T * 0.1, T * 0.1, 'rgba(20,10,4,0.45)');
      ellipseStr(ctx, X + T * 0.18, Y + T * 0.84, T * 0.1, T * 0.1, '#5a3418');
      ellipseStr(ctx, X + T * 0.18, Y + T * 0.82, T * 0.1, T * 0.09, '#b34432');
      ellipseStr(ctx, X + T * 0.18, Y + T * 0.82, T * 0.07, T * 0.06, '#e6d2a4');
      ctx.save();
      ctx.fillStyle = 'rgba(255,230,220,0.98)';
      ctx.font = '700 ' + Math.round(T * 0.135) + 'px "Noto Sans CJK KR", sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.strokeStyle = 'rgba(30,8,6,0.85)'; ctx.lineWidth = T * 0.032; ctx.lineJoin = 'round';
      ctx.strokeText(labelE, X + T * 0.5, Y + T * 0.95); ctx.fillText(labelE, X + T * 0.5, Y + T * 0.95);
      ctx.restore();
    }

    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const ch0 = rows[y][x];
        const X = x * T, Y = y * T, rnd = rng(seedOf(x, y, ch0.charCodeAt(0)));
        switch (ch0) {
          case 's': paintStairs(X, Y, rnd, x, y); break;
          case 'w': paintWall(X, Y, rnd, x, y); break;
          case 'm': paintCliff(X, Y, rnd, x, y); break;
          case 'b': paintBridge(X, Y, rnd, x, y); break;
          case 't': paintTent(X, Y, rnd, x, y); break;
          case 'v': paintVillage(X, Y, rnd, x, y); break;
          case 'A': paintAllyHQ(X, Y, rnd, x, y); break;
          case 'E': paintEnemyHQ(X, Y, rnd, x, y); break;
        }
      }
    }

    // =========================================================
    //  6) 성벽·천막·민가가 아래 칸에 드리우는 부드러운 그림자
    // =========================================================
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const ch0 = rows[y][x];
        if ('wmtv'.indexOf(ch0) < 0) continue;
        const below = y + 1 < H ? rows[y + 1][x] : 'm';
        if ('wmtv'.indexOf(below) >= 0) continue;
        if (below === '~' || below === 'b') continue;
        const gx = x * T, gy = (y + 1) * T;
        if (ch0 === 'w' || ch0 === 'm') {
          const g = ctx.createLinearGradient(0, gy, 0, gy + T * 0.42);
          g.addColorStop(0, 'rgba(12,12,8,0.52)'); g.addColorStop(0.5, 'rgba(12,12,8,0.22)'); g.addColorStop(1, 'rgba(12,12,8,0)');
          ctx.fillStyle = g; ctx.fillRect(gx, gy, T, T * 0.42);
          const gr = ctx.createLinearGradient(gx + T, 0, gx + T + T * 0.16, 0);
          gr.addColorStop(0, 'rgba(12,12,8,0.30)'); gr.addColorStop(1, 'rgba(12,12,8,0)');
          ctx.fillStyle = gr; ctx.fillRect(gx + T, gy - T, T * 0.16, T);
        }
      }
    }

    // =========================================================
    //  7) 전체 대기감: 따뜻한 햇빛 + 약한 비네트 + 구름 그림자 결
    // =========================================================
    {
      const sg = ctx.createRadialGradient(cw * 0.26, ch * 0.14, 0, cw * 0.26, ch * 0.14, Math.max(cw, ch) * 0.72);
      sg.addColorStop(0, 'rgba(255,238,176,0.17)'); sg.addColorStop(0.55, 'rgba(255,232,160,0.05)'); sg.addColorStop(1, 'rgba(255,232,160,0)');
      ctx.save(); ctx.globalCompositeOperation = 'soft-light'; ctx.fillStyle = sg; ctx.fillRect(0, 0, cw, ch); ctx.restore();
      const lg = ctx.createLinearGradient(0, 0, cw, ch);
      lg.addColorStop(0, 'rgba(255,232,170,0.06)'); lg.addColorStop(0.5, 'rgba(255,232,170,0)'); lg.addColorStop(1, 'rgba(24,34,58,0.10)');
      ctx.fillStyle = lg; ctx.fillRect(0, 0, cw, ch);
      // 아주 옅은 구름 그늘 얼룩(정적)
      const cr = rng(seedOf(99, 1, 7));
      for (let i = 0; i < 5; i++) {
        const px = cr() * cw, py = cr() * ch, rx = T * (2.2 + cr() * 2.4), ry = T * (1.2 + cr() * 1.3);
        const cg = ctx.createRadialGradient(px, py, 0, px, py, Math.max(rx, ry));
        cg.addColorStop(0, 'rgba(14,26,22,0.13)'); cg.addColorStop(1, 'rgba(14,26,22,0)');
        ctx.save(); ctx.translate(px, py); ctx.scale(1, ry / rx); ctx.translate(-px, -py);
        ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(px, py, rx, 0, 6.3); ctx.fill(); ctx.restore();
      }
      const vg = ctx.createRadialGradient(cw / 2, ch / 2, Math.min(cw, ch) * 0.50, cw / 2, ch / 2, Math.max(cw, ch) * 0.72);
      vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(12,10,6,0.30)');
      ctx.fillStyle = vg; ctx.fillRect(0, 0, cw, ch);
    }
    return cv;
  }

  root.YG31Tiles = { paintTerrain: paintTerrain, rng: rng, seedOf: seedOf, TILE_NAMES: TILE_NAMES };
  root.YG30Tiles = root.YG31Tiles; // 하위 호환
  root.YGTiles = root.YG31Tiles;
})(window);
