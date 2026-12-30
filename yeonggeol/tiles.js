/* ============================================================
   가바보영걸삼국 v3.4 리마스터 — 손그림 타일 텍스처 기반 지형 페인터 (24×15 전장 30종)
   - 타일 데이터(2D 배열)는 그대로 진실. 텍스처(assets/tiles/*.png)를
     유기적 마스크(블러 + 노이즈)로 합성해 한 폭의 수채/유화 일러스트처럼 그린다.
   - v3.3: 절벽·성벽·계단·강·다리를 타일 단위 반복 대신 "구조물 통합 레이어"로 그려
     격자 이음새·바둑판 반복을 제거. 절벽 남쪽 단면(층리 암벽), 성벽 성가퀴·벽면,
     강-절벽 접합부 폭포, 물가 기슭, 숲 수관 변주, 다리 방향/판자 정렬을 정돈했다.
   - 유닛/통행 판정은 battle.js의 타일 데이터만 따른다.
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
  // 비정사각 패턴(절벽 단면·성벽 벽면용 — 가로로 넓고 세로로 눌린 결)
  function makePatternRect(g, img, w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(2, Math.round(w)); c.height = Math.max(2, Math.round(h));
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
  function cellRect(m, x, y, mt, expand, round, sides) {
    // sides: {l,r,u,d} true = 그 방향이 이어져 있음(확장/축소 없음)
    let x0 = x * mt, y0 = y * mt, x1 = (x + 1) * mt, y1 = (y + 1) * mt;
    if (expand !== 0) {
      if (!sides.l) x0 += expand; if (!sides.r) x1 -= expand;
      if (!sides.u) y0 += expand; if (!sides.d) y1 -= expand;
    }
    const rr = expand !== 0 && round ? Math.abs(expand) : 0;
    const rTL = rr && !sides.l && !sides.u ? rr : 0, rTR = rr && !sides.r && !sides.u ? rr : 0;
    const rBR = rr && !sides.r && !sides.d ? rr : 0, rBL = rr && !sides.l && !sides.d ? rr : 0;
    m.beginPath();
    if (m.roundRect) m.roundRect(x0, y0, x1 - x0, y1 - y0, [rTL, rTR, rBR, rBL]);
    else m.rect(x0, y0, x1 - x0, y1 - y0);
    m.fill();
  }

  // ------------------------------------------------------------
  //  메인: 전체 지형 캔버스
  // ------------------------------------------------------------
  async function paintTerrain(rows, TS, opts) {
    opts = opts || {};
    const glyphA = opts.glyphA || '劉', glyphE = opts.glyphE || '華';
    const labelA = opts.labelA || '아군 본진', labelE = opts.labelE || '적군 본진';
    const imgs = await loadTileImages();
    // 좌우 반전 텍스처 캐시 — 같은 텍스처를 다른 스케일·반전으로 겹쳐 반복감을 깨트린다
    const flipCache = {};
    function flipped(name) {
      if (!imgs[name]) return null;
      if (!flipCache[name]) {
        const c = document.createElement('canvas'); c.width = imgs[name].width; c.height = imgs[name].height;
        const g = c.getContext('2d'); g.translate(c.width, 0); g.scale(-1, 1); g.drawImage(imgs[name], 0, 0);
        flipCache[name] = c;
      }
      return flipCache[name];
    }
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
    const waterTiles = tilesOf('~');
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
    // 마스크 레이어에 다른 스케일의 같은 텍스처를 은은히 겹쳐 반복감을 없앤다 (마스크된 픽셀 위에만)
    function overlayPattern(layerG, img, span, alpha, ox, oy) {
      layerG.save(); layerG.globalAlpha = alpha; layerG.globalCompositeOperation = 'source-atop';
      const p = makePattern(layerG, img, span);
      layerG.translate(ox, oy); layerG.fillStyle = p; layerG.fillRect(-ox, -oy, cw, ch);
      layerG.restore();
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
          const rx = mt * (0.74 + rr() * 0.10) * scale, ry = mt * (0.74 + rr() * 0.10) * scale;
          m.beginPath(); m.ellipse(cx + jx, cy + jy, rx, ry, rr() * 3.14, 0, 6.3); m.fill();
          // 이웃한 길 타일과 넓게 연결
          for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
            const nx = x + dx, ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= W || ny >= H || rows[ny][nx] !== 'r') continue;
            const mx = cx + dx * mt * 0.5, my = cy + dy * mt * 0.5;
            m.beginPath(); m.ellipse(mx, my, (dx ? mt * 0.46 : mt * 0.66) * scale, (dy ? mt * 0.46 : mt * 0.66) * scale, 0, 0, 6.3); m.fill();
          }
        }
      };
      const roadMask = organicMask(mw, mh, m => drawRoadShapes(m, 1.0), { blur: 4.5, noiseAmp: 0.62, cell: 13, seed: 41, lo: 0.34, hi: 0.70 });
      const roadWide = organicMask(mw, mh, m => drawRoadShapes(m, 1.15), { blur: 7, noiseAmp: 0.30, cell: 16, seed: 43, lo: 0.42, hi: 0.72 });

      // 길 가장자리의 젖은 흙 그늘(길보다 살짝 넓게)
      stampMasked(null, 0, roadWide, { color: 'rgba(64,44,22,0.55)', alpha: 0.62 });
      // 본체: 흙 텍스처 (큰 스케일 + 다른 스케일 겹침으로 반복감 완화)
      {
        const [rc, rg] = fillMasked(imgs.road, T * 3.15, roadMask, { ox: 31, oy: 57 });
        rg.globalCompositeOperation = 'source-atop';
        overlayPattern(rg, imgs.road, T * 4.3, 0.30, 119, 157);
        rg.globalCompositeOperation = 'source-atop';
        // 수레바퀴 자국(길 내부에만, source-atop으로 마스킹된 레이어 위에)
        rg.strokeStyle = 'rgba(88,58,28,0.30)'; rg.lineCap = 'round';
        const rl = ch => ch === 'r' || ch === 'b' || ch === 'E';
        for (const [x, y] of roadTiles) {
          const h = (rl(at(x - 1, y)) ? 1 : 0) + (rl(at(x + 1, y)) ? 1 : 0);
          const v = (rl(at(x, y - 1)) ? 1 : 0) + (rl(at(x, y + 1)) ? 1 : 0);
          const X = x * T, Y = y * T;
          if (h === 2 && v <= 1) {
            // 가로로 뻗은 길 — 좌우로 매끄럽게 이어지는 두 줄 수레바퀴 자국
            for (const yy of [0.36, 0.65]) {
              rg.lineWidth = T * 0.034;
              const y0 = Y + T * yy + Math.sin(X * 0.017 + yy * 9) * T * 0.012;
              const yc = Y + T * yy + Math.sin((X + T * 0.5) * 0.017 + yy * 9) * T * 0.020;
              const y1 = Y + T * yy + Math.sin((X + T) * 0.017 + yy * 9) * T * 0.012;
              rg.beginPath(); rg.moveTo(X - 2, y0);
              rg.quadraticCurveTo(X + T * 0.5, yc, X + T + 2, y1); rg.stroke();
            }
          } else if (v === 2 && h <= 1) {
            // 세로로 뻗은 길
            for (const xx of [0.38, 0.63]) {
              rg.lineWidth = T * 0.034;
              const x0 = X + T * xx + Math.sin(Y * 0.019 + xx * 7) * T * 0.012;
              const xc = X + T * xx + Math.sin((Y + T * 0.5) * 0.019 + xx * 7) * T * 0.020;
              const x1 = X + T * xx + Math.sin((Y + T) * 0.019 + xx * 7) * T * 0.012;
              rg.beginPath(); rg.moveTo(x0, Y - 2);
              rg.quadraticCurveTo(xc, Y + T * 0.5, x1, Y + T + 2); rg.stroke();
            }
          }
        }
        // 밝은 흙 하이라이트 점
        rg.fillStyle = 'rgba(246,220,170,0.20)';
        for (let i = 0; i < roadTiles.length * 14; i++) {
          const x = grd() * cw, y = grd() * ch;
          rg.beginPath(); rg.arc(x, y, 1.5 + grd() * 3.5, 0, 6.3); rg.fill();
        }
        ctx.drawImage(rc, 0, 0);
        rc.width = 1; rc.height = 1;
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
    //  3) 강 — 물 타일을 하나로 합친 유기적 수면 (타일 이음새·물방울 반복 제거)
    // =========================================================
    let waterMaskOut = null;
    if (waterTiles.length && imgs.water) {
      const wset = {};
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const c = rows[y][x]; if (c === '~' || c === 'b') wset[x + ',' + y] = c; }
      const waterAll = Object.keys(wset).map(function (k) { return k.split(',').map(Number); });
      function drawWaterUnion(m, expand) {
        // expand<0: 바깥 가장자리를 그만큼 안쪽으로(기슭 확보), expand>0: 바깥으로 확장
        // 이어진 변은 그대로 두어 물 타일끼리 매끄럽게 합쳐진다. 다리 타일은 통째로 포함.
        const stoneAt = (xx, yy) => { if (xx < 0 || yy < 0 || xx >= W || yy >= H) return false; const c = rows[yy][xx]; return c === 'm' || c === 'w'; };
        for (const [x, y] of waterAll) {
          const ch0 = wset[x + ',' + y];
          const sides = { l: !!wset[(x - 1) + ',' + y], r: !!wset[(x + 1) + ',' + y], u: !!wset[x + ',' + (y - 1)], d: !!wset[x + ',' + (y + 1)] };
          // 물 타일을 안쪽으로 줄일 때는 절벽·성벽에 맞닿은 변을 줄이지 않는다(기슭 대신 바위 벽에 바로 닿게)
          const sIn = (expand > 0) ? { l: sides.l || stoneAt(x - 1, y), r: sides.r || stoneAt(x + 1, y), u: sides.u || stoneAt(x, y - 1), d: sides.d || stoneAt(x, y + 1) } : sides;
          if (ch0 === '~' && expand !== 0) cellRect(m, x, y, mt, expand, true, sIn);
          else { m.beginPath(); m.rect(x * mt, y * mt, mt, mt); m.fill(); }
        }
      }
      const bankMask = organicMask(mw, mh, m => drawWaterUnion(m, -mt * 0.20), { blur: 4.2, noiseAmp: 0.46, cell: 11, seed: 61, lo: 0.34, hi: 0.70 });
      const waterMask = organicMask(mw, mh, m => drawWaterUnion(m, mt * 0.19), { blur: 2.6, noiseAmp: 0.30, cell: 9, seed: 67, lo: 0.36, hi: 0.68 });
      waterMaskOut = waterMask;

      // 기슭 그늘 → 기슭 텍스처
      stampMasked(null, 0, bankMask, { color: 'rgba(28,24,14,0.5)', alpha: 0.5, dx: 3, dy: 5 });
      stampMasked(imgs.bank, T * 2.9, bankMask, { alpha: 1 });
      // 물가 안쪽 어두운 그림자
      stampMasked(null, 0, waterMask, { color: 'rgba(8,22,32,0.75)', alpha: 0.55, dx: 0, dy: 5 });
      // 물 본체 — 큰 스케일 + 다른 스케일 겹침으로 반복감 완화
      {
        const [wc, wg] = fillMasked(imgs.water, T * 3.25, waterMask, { ox: 37, oy: 61 });
        wg.globalCompositeOperation = 'source-atop';
        overlayPattern(wg, imgs.water, T * 4.6, 0.24, 151, 223);
        overlayPattern(wg, flipped('water'), T * 3.85, 0.30, 211, 173);
        wg.globalCompositeOperation = 'source-atop';
        // 은은한 깊이 그라데이션(가장자리 살짝 어둡게)
        const lg = wg.createLinearGradient(0, 0, cw, ch);
        lg.addColorStop(0, 'rgba(6,26,44,0.15)'); lg.addColorStop(0.5, 'rgba(0,0,0,0)'); lg.addColorStop(1, 'rgba(6,26,44,0.15)');
        wg.fillStyle = lg; wg.fillRect(0, 0, cw, ch);
        // 맑은 반짝임
        const sr = rng(seedOf(31, 11, 4));
        wg.fillStyle = 'rgba(220,246,255,0.32)';
        for (let i = 0; i < waterTiles.length * 6; i++) {
          const [tx, ty] = waterTiles[(sr() * waterTiles.length) | 0];
          const px = (tx + 0.15 + sr() * 0.7) * T, py = (ty + 0.15 + sr() * 0.7) * T;
          wg.beginPath(); wg.ellipse(px, py, T * (0.03 + sr() * 0.05), T * 0.012, -0.15, 0, 6.3); wg.fill();
        }
        ctx.drawImage(wc, 0, 0);
        wc.width = 1; wc.height = 1;
      }

      // 물가 거품 — 바깥 경계를 따라 흰 물결 점/선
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
    }

    // =========================================================
    //  4) 숲 — 타일마다 크기·배치·색조를 달리한 수관 덩어리 + 접촉 그림자
    // =========================================================
    if (forestTiles.length && imgs.forest) {
      const frnd = rng(seedOf(7, 21, 6));
      const blobs = [];
      for (const [x, y] of forestTiles) {
        const n = 2 + ((frnd() * 3) | 0); // 2~4덩어리
        const cx = x + 0.5, cy = y + 0.5;
        // 중심 덩어리(큼) + 주변 덩어리(작음) — 타일마다 위치·크기·색조가 달라 격자 반복이 안 보인다
        blobs.push({ x: (cx + (frnd() - 0.5) * 0.22) * mt, y: (cy + (frnd() - 0.5) * 0.22) * mt, r: mt * (0.46 + frnd() * 0.16), tone: frnd() });
        for (let k = 1; k < n; k++) {
          const ang = frnd() * Math.PI * 2, dd = 0.20 + frnd() * 0.24; // 타일 단위(0.2~0.44칸)
          blobs.push({ x: (cx + Math.cos(ang) * dd) * mt, y: (cy + Math.sin(ang) * dd) * mt, r: mt * (0.32 + frnd() * 0.16), tone: frnd() });
        }
      }
      const canopyMask = organicMask(mw, mh, m => {
        for (const b of blobs) { m.beginPath(); m.arc(b.x, b.y, b.r, 0, 6.3); m.fill(); }
      }, { blur: 3.4, noiseAmp: 0.5, cell: 8, seed: 73, lo: 0.34, hi: 0.70 });

      // 접촉 그림자 (남동쪽으로 오프셋)
      stampMasked(null, 0, canopyMask, { color: 'rgba(10,20,8,0.85)', alpha: 0.52, dx: 12, dy: 16 });
      // 수관 텍스처
      const [fc, fg] = fillMasked(imgs.forest, T * 2.5, canopyMask, { ox: 53, oy: 71 });
      fg.globalCompositeOperation = 'source-atop';
      // 덩어리마다 왼쪽 위 햇빛 / 오른쪽 아래 그늘 (색조·방향을 살짝씩 변주)
      for (const b of blobs) {
        const cx = b.x / MF, cy = b.y / MF, rad = b.r / MF;
        const lx = cx - rad * (0.34 + b.tone * 0.12), ly = cy - rad * (0.40 + b.tone * 0.12);
        const lg = fg.createRadialGradient(lx, ly, rad * 0.08, cx, cy, rad * 1.05);
        lg.addColorStop(0, b.tone < 0.5 ? 'rgba(248,244,160,0.34)' : 'rgba(206,242,150,0.30)');
        lg.addColorStop(0.45, b.tone < 0.5 ? 'rgba(180,210,110,0.10)' : 'rgba(120,180,96,0.10)');
        lg.addColorStop(0.78, 'rgba(10,28,10,0.0)');
        lg.addColorStop(1, 'rgba(6,18,8,0.64)');
        fg.fillStyle = lg; fg.beginPath(); fg.arc(cx, cy, rad * 1.05, 0, 6.3); fg.fill();
        // 잎 반짝임
        const spark = 5 + ((b.tone * 5) | 0);
        for (let i = 0; i < spark; i++) {
          const a = -2.8 + frnd() * 2.2, d = rad * (0.15 + frnd() * 0.62);
          fg.fillStyle = 'rgba(214,238,150,' + (0.30 + frnd() * 0.35).toFixed(2) + ')';
          fg.beginPath(); fg.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, rad * (0.04 + frnd() * 0.05), 0, 6.3); fg.fill();
        }
      }
      ctx.drawImage(fc, 0, 0);
      fc.width = 1; fc.height = 1;
    }

    // =========================================================
    //  5) 구조물 — 성벽·계단·절벽은 타일을 합쳐 하나의 구조물로 그린다 (v3.3)
    // =========================================================
    const cliffCells = tilesOf('m');
    const wallCells = tilesOf('w');
    const stairCells = tilesOf('s');
    const entCells = tilesOf('tv');

    // 마당(계단·성벽)에 둘러싸인 천막·민가 타일은 잔디 대신 마당 바닥을 깐다
    const paveSet = {};
    stairCells.forEach(function (p) { paveSet[p[0] + ',' + p[1]] = 1; });
    entCells.forEach(function (p) {
      const x = p[0], y = p[1];
      if ([at(x - 1, y), at(x + 1, y), at(x, y - 1), at(x, y + 1)].some(function (c) { return c === 's' || c === 'w'; })) paveSet[x + ',' + y] = 1;
    });
    const paveCells = Object.keys(paveSet).map(function (k) { return k.split(',').map(Number); });

    // ---- 5a) 계단 · 판석 마당 ----
    if (paveCells.length && imgs.stairs) {
      const paveMask = organicMask(mw, mh, m => {
        for (const [x, y] of paveCells) m.fillRect(x * mt, y * mt, mt, mt);
      }, { blur: 1.4, noiseAmp: 0.16, cell: 10, seed: 83, lo: 0.38, hi: 0.66 });
      {
        const [pc, pg] = fillMasked(imgs.stairs, T * 1.95, paveMask, { ox: 29, oy: 43 });
        pg.globalCompositeOperation = 'source-atop';
        overlayPattern(pg, imgs.stairs, T * 3.1, 0.24, 97, 131);
        overlayPattern(pg, flipped('stairs'), T * 2.55, 0.28, 167, 59);
        pg.globalCompositeOperation = 'source-atop';
        // 은은한 햇빛/그늘 얼룩
        const pr = rng(seedOf(41, 17, 3));
        for (let i = 0; i < 10; i++) {
          const px = pr() * cw, py = pr() * ch, rr = T * (1.2 + pr() * 1.8);
          const g = pg.createRadialGradient(px, py, 0, px, py, rr);
          g.addColorStop(0, pr() < 0.5 ? 'rgba(255,244,210,0.14)' : 'rgba(20,16,10,0.16)'); g.addColorStop(1, 'rgba(0,0,0,0)');
          pg.fillStyle = g; pg.fillRect(px - rr, py - rr, rr * 2, rr * 2);
        }
        ctx.drawImage(pc, 0, 0); pc.width = 1; pc.height = 1;
      }
      // 가장자리 입체감 — 타일 안쪽이 아니라 "마당 영역의 테두리"에만
      const inPave = (x, y) => !!paveSet[x + ',' + y];
      for (const [x, y] of stairCells) {
        const X = x * T, Y = y * T;
        const u = inPave(x, y - 1), d = inPave(x, y + 1), l = inPave(x - 1, y), r = inPave(x + 1, y);
        const uW = at(x, y - 1) === 'w';
        if (!u && !uW) { const g = ctx.createLinearGradient(0, Y, 0, Y + T * 0.07); g.addColorStop(0, 'rgba(255,246,220,0.22)'); g.addColorStop(1, 'rgba(255,246,220,0)'); ctx.fillStyle = g; ctx.fillRect(X, Y, T, T * 0.07); }
        if (uW) { const g = ctx.createLinearGradient(0, Y, 0, Y + T * 0.22); g.addColorStop(0, 'rgba(10,8,5,0.52)'); g.addColorStop(1, 'rgba(10,8,5,0)'); ctx.fillStyle = g; ctx.fillRect(X, Y, T, T * 0.22); }
        if (!d) {
          const g = ctx.createLinearGradient(0, Y + T * 0.76, 0, Y + T); g.addColorStop(0, 'rgba(26,18,10,0)'); g.addColorStop(1, 'rgba(26,18,10,0.52)');
          ctx.fillStyle = g; ctx.fillRect(X, Y + T * 0.76, T, T * 0.24);
          ctx.fillStyle = 'rgba(14,10,5,0.60)'; ctx.fillRect(X, Y + T - Math.max(2, T * 0.03), T, Math.max(2, T * 0.03));
        }
        if (!l) { const g = ctx.createLinearGradient(X, 0, X + T * 0.06, 0); g.addColorStop(0, 'rgba(255,246,220,0.16)'); g.addColorStop(1, 'rgba(255,246,220,0)'); ctx.fillStyle = g; ctx.fillRect(X, Y, T * 0.06, T); }
        if (!r) { const g = ctx.createLinearGradient(X + T, 0, X + T - T * 0.12, 0); g.addColorStop(0, 'rgba(16,12,6,0.34)'); g.addColorStop(1, 'rgba(16,12,6,0)'); ctx.fillStyle = g; ctx.fillRect(X + T - T * 0.12, Y, T * 0.12, T); }
      }
      // 드물게 이끼 점
      const mr = rng(seedOf(77, 3, 5));
      ctx.save();
      for (const [x, y] of stairCells) {
        if (mr() < 0.09) ellipseStr(ctx, (x + 0.2 + mr() * 0.6) * T, (y + 0.2 + mr() * 0.6) * T, T * (0.05 + mr() * 0.05), T * 0.032, 'rgba(98,126,64,0.32)');
      }
      ctx.restore();
    }

    // ---- 5b) 성벽 — 통합 석축 + 성가퀴(북쪽 노출면) + 벽면(남쪽 노출면) ----
    if (wallCells.length && imgs.wall) {
      const wallSet = {}; wallCells.forEach(function (p) { wallSet[p[0] + ',' + p[1]] = 1; });
      const wallMask = organicMask(mw, mh, m => {
        for (const [x, y] of wallCells) m.fillRect(x * mt, y * mt, mt, mt);
      }, { blur: 1.2, noiseAmp: 0.12, cell: 10, seed: 91, lo: 0.40, hi: 0.66 });
      {
        const [wc, wg] = fillMasked(imgs.wall, T * 2.7, wallMask, { ox: 47, oy: 23 });
        wg.globalCompositeOperation = 'source-atop';
        overlayPattern(wg, imgs.wall, T * 4.1, 0.24, 113, 173);
        overlayPattern(wg, flipped('wall'), T * 3.3, 0.30, 53, 97);
        wg.globalCompositeOperation = 'source-atop';
        const wr = rng(seedOf(55, 7, 2));
        for (let i = 0; i < 8; i++) {
          const px = wr() * cw, py = wr() * ch, rr = T * (1.4 + wr() * 1.8);
          const g = wg.createRadialGradient(px, py, 0, px, py, rr);
          g.addColorStop(0, wr() < 0.5 ? 'rgba(255,246,214,0.16)' : 'rgba(16,12,8,0.18)'); g.addColorStop(1, 'rgba(0,0,0,0)');
          wg.fillStyle = g; wg.fillRect(px - rr, py - rr, rr * 2, rr * 2);
        }
        ctx.drawImage(wc, 0, 0); wc.width = 1; wc.height = 1;
      }
      const facePat = makePatternRect(ctx, imgs.wall, T * 2.0, T * 1.05);
      // 벽면 · 가장자리 입체감
      for (const [x, y] of wallCells) {
        const X = x * T, Y = y * T;
        const u = at(x, y - 1), d = at(x, y + 1), l = at(x - 1, y), r = at(x + 1, y);
        const uW = u === 'w', dW = d === 'w', lW = l === 'w', rW = r === 'w';
        const rnd = rng(seedOf(x, y, 119));
        if (!uW) {
          // 성가퀴 아래 그늘
          const g = ctx.createLinearGradient(0, Y + T * 0.16, 0, Y + T * 0.44);
          g.addColorStop(0, 'rgba(10,8,5,0.46)'); g.addColorStop(1, 'rgba(10,8,5,0)');
          ctx.fillStyle = g; ctx.fillRect(X, Y + T * 0.16, T, T * 0.28);
        }
        if (!lW) { const g = ctx.createLinearGradient(X, 0, X + T * 0.07, 0); g.addColorStop(0, 'rgba(255,246,220,0.28)'); g.addColorStop(1, 'rgba(255,246,220,0)'); ctx.fillStyle = g; ctx.fillRect(X, Y, T * 0.07, T); }
        if (!rW) { const g = ctx.createLinearGradient(X + T, 0, X + T - T * 0.14, 0); g.addColorStop(0, 'rgba(14,10,6,0.38)'); g.addColorStop(1, 'rgba(14,10,6,0)'); ctx.fillStyle = g; ctx.fillRect(X + T - T * 0.14, Y, T * 0.14, T); }
        if (!dW) {
          // 남쪽에 드러나는 벽면(석축) — 위에서 내려다보는 3/4 시점
          const fy = Y + T * 0.66, fh = T - (fy - Y);
          ctx.save(); ctx.beginPath(); ctx.rect(X, fy, T, fh); ctx.clip();
          ctx.fillStyle = facePat; ctx.fillRect(X, fy, T, fh);
          const fgrad = ctx.createLinearGradient(0, fy, 0, Y + T);
          fgrad.addColorStop(0, 'rgba(70,56,40,0.20)'); fgrad.addColorStop(0.45, 'rgba(40,30,18,0.52)'); fgrad.addColorStop(1, 'rgba(10,8,4,0.84)');
          ctx.fillStyle = fgrad; ctx.fillRect(X, fy, T, fh);
          // 가로 줄눈 · 세로 줄눈
          ctx.strokeStyle = 'rgba(16,10,4,0.52)'; ctx.lineWidth = Math.max(1.5, T * 0.016);
          ctx.beginPath(); ctx.moveTo(X, fy + fh * 0.52); ctx.lineTo(X + T, fy + fh * 0.52); ctx.stroke();
          const nj = 2 + ((rnd() * 2) | 0);
          for (let i = 0; i < nj; i++) {
            const xx = X + T * ((i + 0.5 + (rnd() - 0.5) * 0.4) / nj);
            ctx.beginPath(); ctx.moveTo(xx, fy); ctx.lineTo(xx, fy + fh * 0.52); ctx.stroke();
          }
          ctx.restore();
          // 벽면 위 립 하이라이트 · 맨 아래 그늘
          ctx.fillStyle = 'rgba(255,242,212,0.26)'; ctx.fillRect(X, fy - Math.max(1.5, T * 0.012), T, Math.max(1.5, T * 0.028));
          ctx.fillStyle = 'rgba(8,6,3,0.48)'; ctx.fillRect(X, Y + T - Math.max(2, T * 0.028), T, Math.max(2, T * 0.028));
        }
      }
      // 북쪽에 노출된 성벽 위 흉벽(성가퀴) — 타일 경계를 넘어 연속된 톱니
      const merW = T * 0.19, gap = (T - merW * 4) / 5, merH = T * 0.185;
      for (const [x, y] of wallCells) {
        if (at(x, y - 1) === 'w') continue;
        const X = x * T, Y = y * T, rnd = rng(seedOf(x, y, 211));
        ctx.fillStyle = 'rgba(12,8,4,0.55)';
        for (let i = 0; i < 4; i++) { const mx = X + gap + i * (merW + gap); ctx.fillRect(mx + 2, Y + merH, merW, T * 0.055); }
        for (let i = 0; i < 4; i++) {
          const mx = X + gap + i * (merW + gap);
          const mg = ctx.createLinearGradient(mx, Y, mx + merW, Y + merH);
          mg.addColorStop(0, '#fdf3da'); mg.addColorStop(0.5, '#d8cbaf'); mg.addColorStop(1, '#978a73');
          ctx.fillStyle = mg;
          ctx.beginPath(); ctx.moveTo(mx + 1, Y); ctx.lineTo(mx + merW - 1, Y); ctx.lineTo(mx + merW, Y + merH); ctx.lineTo(mx, Y + merH); ctx.closePath(); ctx.fill();
          ctx.strokeStyle = 'rgba(34,24,12,0.75)'; ctx.lineWidth = Math.max(1, T * 0.012); ctx.stroke();
          ctx.fillStyle = 'rgba(255,252,236,0.72)'; ctx.fillRect(mx + 1.5, Y + 1.5, merW - 3, Math.max(1.5, T * 0.026));
          if (rnd() < 0.35) ellipseStr(ctx, mx + merW * (0.3 + rnd() * 0.4), Y + merH * 0.58, merW * 0.2, merH * 0.15, 'rgba(104,128,66,0.40)');
        }
      }
    }

    // ---- 5c) 절벽 — 통합 바위 고원 + 남쪽 층리 암벽 ----
    if (cliffCells.length && imgs.cliff) {
      // 고원 상면: 절벽 타일 전체를 하나의 바위 지대로 (타일 이음새 없음)
      const topMask = organicMask(mw, mh, m => {
        for (const [x, y] of cliffCells) m.fillRect(x * mt, y * mt, mt, mt);
      }, { blur: 1.8, noiseAmp: 0.22, cell: 10, seed: 101, lo: 0.38, hi: 0.66 });
      {
        const [cc, cg] = fillMasked(imgs.cliff, T * 2.9, topMask, { ox: 41, oy: 67 });
        cg.globalCompositeOperation = 'source-atop';
        overlayPattern(cg, imgs.cliff, T * 4.4, 0.24, 67, 109);
        overlayPattern(cg, flipped('cliff'), T * 3.55, 0.36, 143, 197);
        cg.globalCompositeOperation = 'source-atop';
        // 이끼·햇볕·그늘진 흙 큰 얼룩으로 반복감 제거
        const tr = rng(seedOf(29, 13, 9));
        for (let i = 0; i < 22; i++) {
          const px = tr() * cw, py = tr() * ch, rr = T * (0.9 + tr() * 2.0);
          const g = cg.createRadialGradient(px, py, 0, px, py, rr);
          const kind = tr();
          if (kind < 0.34) g.addColorStop(0, 'rgba(104,132,66,0.30)');
          else if (kind < 0.67) g.addColorStop(0, 'rgba(255,242,206,0.20)');
          else g.addColorStop(0, 'rgba(46,32,18,0.24)');
          g.addColorStop(1, 'rgba(0,0,0,0)');
          cg.fillStyle = g; cg.fillRect(px - rr, py - rr, rr * 2, rr * 2);
        }
        ctx.drawImage(cc, 0, 0); cc.width = 1; cc.height = 1;
      }
      // 남쪽 절벽 단면(층리 암벽) — 남쪽이 절벽이 아닌 타일들만 한 층으로 이어서
      const faceCells = cliffCells.filter(function (p) { return at(p[0], p[1] + 1) !== 'm'; });
      const FY = 0.60;
      if (faceCells.length) {
        const faceMask = organicMask(mw, mh, m => {
          for (const [x, y] of faceCells) m.fillRect(x * mt, y * mt + mt * FY, mt, mt * (1 - FY));
        }, { blur: 2.2, noiseAmp: 0.34, cell: 8, seed: 107, lo: 0.36, hi: 0.70 });
        const [fc, fg] = newLayer();
        {
          // 단면용 텍스처: 가로로 넓고 세로로 눌린 바위 결을 맵 전체에 같은 결로
          const fpat = makePatternRect(fg, imgs.cliff, T * 2.05, T * 1.0);
          fg.fillStyle = fpat; fg.fillRect(0, 0, cw, ch);
        }
        fg.globalCompositeOperation = 'destination-in';
        fg.drawImage(faceMask, 0, 0, cw, ch);
        fg.globalCompositeOperation = 'source-atop';
        // 위→아래 그늘 (단면마다)
        for (const [x, y] of faceCells) {
          const X = x * T, Y = y * T + T * FY, hh = T * (1 - FY);
          const g = fg.createLinearGradient(0, Y, 0, Y + hh);
          g.addColorStop(0, 'rgba(84,62,40,0.10)'); g.addColorStop(0.42, 'rgba(46,32,18,0.46)'); g.addColorStop(1, 'rgba(10,7,4,0.84)');
          fg.fillStyle = g; fg.fillRect(X, Y, T, hh);
        }
        // 가로 층리(지층) 선 — 맵 전체 폭으로 이어지는 물결선(단면 마스크 안에만 보임)
        for (let i = 0; i < 3; i++) {
          const yy = T * (FY + 0.10 + i * 0.11);
          fg.beginPath();
          for (let x = 0; x <= W * 2; x++) {
            const px = x * T * 0.5;
            const py = yy + Math.sin(px * 0.011 + i * 1.7) * T * 0.018 + Math.sin(px * 0.027 + i) * T * 0.008;
            if (x === 0) fg.moveTo(px, py); else fg.lineTo(px, py);
          }
          fg.strokeStyle = i % 2 ? 'rgba(255,228,186,0.20)' : 'rgba(20,13,7,0.42)';
          fg.lineWidth = Math.max(2, T * (0.018 + i * 0.006));
          fg.stroke();
        }
        // 세로 균열 — 드물게, 짧게
        const crackR = rng(seedOf(71, 23, 5));
        for (const [x, y] of faceCells) {
          if (crackR() < 0.45) {
            const X = x * T + T * (0.15 + crackR() * 0.7), Y0 = y * T + T * FY + T * 0.05;
            const len = T * (0.16 + crackR() * 0.14);
            fg.beginPath(); fg.moveTo(X, Y0);
            fg.lineTo(X + (crackR() - 0.5) * T * 0.08, Y0 + len * 0.5);
            fg.lineTo(X + (crackR() - 0.5) * T * 0.10, Y0 + len);
            fg.strokeStyle = 'rgba(12,8,4,0.48)'; fg.lineWidth = Math.max(1.2, T * 0.014); fg.stroke();
          }
        }
        ctx.drawImage(fc, 0, 0); fc.width = 1; fc.height = 1;
        // 단면 위·아래 립: 밝은 바위 모서리와 짙은 밑그림자 (가로로 연속)
        for (const [x, y] of faceCells) {
          const X = x * T, Y = y * T;
          ctx.fillStyle = 'rgba(255,240,208,0.28)'; ctx.fillRect(X, Y + T * FY, T, Math.max(1.5, T * 0.024));
          ctx.fillStyle = 'rgba(8,6,3,0.46)'; ctx.fillRect(X, Y + T - Math.max(2, T * 0.028), T, Math.max(2, T * 0.028));
        }
      }
      // 고원 가장자리 입체감(북·서: 밝게 / 동: 그늘) — 부드러운 그라데이션으로
      for (const [x, y] of cliffCells) {
        const X = x * T, Y = y * T;
        const u = at(x, y - 1), l = at(x - 1, y), r = at(x + 1, y);
        if (u !== 'm') { const g = ctx.createLinearGradient(0, Y, 0, Y + T * 0.10); g.addColorStop(0, 'rgba(255,246,216,0.38)'); g.addColorStop(1, 'rgba(255,246,216,0)'); ctx.fillStyle = g; ctx.fillRect(X, Y, T, T * 0.10); }
        if (l !== 'm') { const g = ctx.createLinearGradient(X, 0, X + T * 0.08, 0); g.addColorStop(0, 'rgba(255,242,210,0.24)'); g.addColorStop(1, 'rgba(255,242,210,0)'); ctx.fillStyle = g; ctx.fillRect(X, Y, T * 0.08, T); }
        if (r !== 'm') { const g = ctx.createLinearGradient(X + T, 0, X + T - T * 0.17, 0); g.addColorStop(0, 'rgba(20,14,8,0.42)'); g.addColorStop(1, 'rgba(20,14,8,0)'); ctx.fillStyle = g; ctx.fillRect(X + T - T * 0.17, Y, T * 0.17, T); }
      }
      // 절벽 테두리에만 아주 드물게 풀 포기 — 땅과 이어지는 자연스러운 경계
      {
        const tuftR = rng(seedOf(19, 37, 11));
        ctx.save(); ctx.lineCap = 'round';
        for (const [x, y] of cliffCells) {
          const u = at(x, y - 1), l = at(x - 1, y), r = at(x + 1, y);
          if (u === 'm' && l === 'm' && r === 'm') continue;
          if (tuftR() < 0.5) {
            const X = x * T + T * (0.1 + tuftR() * 0.8), Y = y * T + (u !== 'm' ? T * 0.02 : T * (0.15 + tuftR() * 0.55));
            for (let j = 0; j < 4; j++) {
              const ang = -Math.PI / 2 + (tuftR() - 0.5) * 1.3, len = T * (0.04 + tuftR() * 0.04);
              ctx.strokeStyle = ['#9fcb63', '#7fae48', '#b8d97a'][(tuftR() * 3) | 0]; ctx.globalAlpha = 0.5 + tuftR() * 0.3; ctx.lineWidth = T * 0.012;
              ctx.beginPath(); ctx.moveTo(X + (tuftR() - 0.5) * T * 0.04, Y); ctx.lineTo(X + Math.cos(ang) * len, Y + Math.sin(ang) * len); ctx.stroke();
            }
          }
        }
        ctx.restore();
      }
    }

    // ---- 5d) 개별 구조물 (다리·천막·민가·본진) ----
    function paintBridge(X, Y, rnd, x, y) {
      const u = at(x, y - 1), d = at(x, y + 1), l = at(x - 1, y), r = at(x + 1, y);
      const vertical = (l === '~' || r === '~') && !(u === '~' || d === '~'); // 좌우가 물이면 남북 다리
      const railTop = vertical ? (l !== 'b') : (u !== 'b');
      const railBot = vertical ? (r !== 'b') : (d !== 'b');
      const alongPrev = vertical ? u : l, alongNext = vertical ? d : r;
      // 물 위 그림자
      ctx.fillStyle = 'rgba(4,16,28,0.42)';
      if (vertical) ctx.fillRect(X + T * 0.05, Y, T * 0.9, T); else ctx.fillRect(X, Y + T * 0.06, T, T * 0.9);
      // 데크 영역
      let dx0, dy0, dx1, dy1;
      if (vertical) { dx0 = X + (railTop ? T * 0.10 : 0); dx1 = X + T - (railBot ? T * 0.10 : 0); dy0 = Y; dy1 = Y + T; }
      else { dx0 = X; dx1 = X + T; dy0 = Y + (railTop ? T * 0.10 : 0); dy1 = Y + T - (railBot ? T * 0.10 : 0); }
      // 판자 데크 — 방향에 맞춰 텍스처 회전, 맵 기준 정렬로 이어지는 판자
      ctx.save();
      ctx.beginPath(); ctx.rect(dx0, dy0, dx1 - dx0, dy1 - dy0); ctx.clip();
      if (vertical) {
        ctx.translate(X + T, Y); ctx.rotate(Math.PI / 2);
        // local(lx,ly) → world(X+T-ly, Y+lx): local x = world y(옆 방향), local y = world x(진행)
        ctx.fillStyle = makePattern(ctx, imgs.bridge, T * 0.94);
        ctx.fillRect(dy0 - Y, X + T - dx1, dy1 - dy0, dx1 - dx0);
      } else {
        ctx.fillStyle = makePattern(ctx, imgs.bridge, T * 0.94);
        ctx.fillRect(dx0, dy0, dx1 - dx0, dy1 - dy0);
      }
      ctx.restore();
      // 덱 음영 · 빔
      ctx.save();
      ctx.beginPath(); ctx.rect(dx0, dy0, dx1 - dx0, dy1 - dy0); ctx.clip();
      const dg = vertical ? ctx.createLinearGradient(dx0, 0, dx1, 0) : ctx.createLinearGradient(0, dy0, 0, dy1);
      dg.addColorStop(0, 'rgba(255,236,196,0.20)'); dg.addColorStop(0.5, 'rgba(0,0,0,0)'); dg.addColorStop(1, 'rgba(20,10,4,0.42)');
      ctx.fillStyle = dg; ctx.fillRect(dx0, dy0, dx1 - dx0, dy1 - dy0);
      ctx.fillStyle = 'rgba(70,42,18,0.40)';
      if (vertical) { ctx.fillRect(X + T * 0.31, dy0, T * 0.04, dy1 - dy0); ctx.fillRect(X + T * 0.65, dy0, T * 0.04, dy1 - dy0); }
      else { ctx.fillRect(dx0, Y + T * 0.31, dx1 - dx0, T * 0.04); ctx.fillRect(dx0, Y + T * 0.65, dx1 - dx0, T * 0.04); }
      ctx.restore();
      // 난간
      function railH(yy) {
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
      }
      function railV(xx) {
        ctx.fillStyle = 'rgba(6,20,34,0.45)'; ctx.fillRect(xx + T * 0.085, Y, T * 0.035, T);
        const rg = ctx.createLinearGradient(xx, 0, xx + T * 0.085, 0);
        rg.addColorStop(0, '#a36b34'); rg.addColorStop(0.45, '#7a4c21'); rg.addColorStop(1, '#4a2c12');
        ctx.fillStyle = rg; ctx.fillRect(xx, Y, T * 0.085, T);
        ctx.fillStyle = 'rgba(255,224,170,0.45)'; ctx.fillRect(xx, Y, Math.max(1.5, T * 0.018), T);
        ctx.fillStyle = 'rgba(20,10,4,0.5)'; ctx.fillRect(xx + T * 0.085 - 1, Y, Math.max(1.5, T * 0.014), T);
        for (let i = 0; i < 3; i++) {
          const py = Y + (i * T) / 2.2 + T * 0.05;
          ctx.fillStyle = 'rgba(12,6,2,0.55)'; ctx.fillRect(xx - T * 0.02, py + 2, T * 0.13, T * 0.085);
          ctx.fillStyle = '#6a421c'; ctx.fillRect(xx - T * 0.028, py, T * 0.13, T * 0.08);
          ctx.fillStyle = 'rgba(255,214,150,0.5)'; ctx.fillRect(xx - T * 0.028, py, T * 0.024, T * 0.08);
          ctx.fillStyle = '#3a2410'; ctx.fillRect(xx - T * 0.028, py + T * 0.035, T * 0.13, Math.max(1.5, T * 0.02));
        }
      }
      if (vertical) {
        if (railTop) railV(X + T * 0.015);
        if (railBot) railV(X + T * 0.885);
      } else {
        if (railTop) railH(Y + T * 0.015);
        if (railBot) railH(Y + T * 0.885);
      }
      // 다리 입구 기둥 (진행 방향 끝이 다리가 아닐 때)
      if (alongPrev !== 'b') {
        if (vertical) { ctx.fillStyle = 'rgba(10,6,2,0.5)'; ctx.fillRect(X, Y + T * 0.03, T, T * 0.09); ctx.fillStyle = '#5a3818'; ctx.fillRect(X, Y, T, T * 0.075); ctx.fillStyle = 'rgba(255,220,160,0.3)'; ctx.fillRect(X, Y, T, T * 0.022); }
        else { ctx.fillStyle = 'rgba(10,6,2,0.5)'; ctx.fillRect(X + T * 0.03, Y, T * 0.09, T); ctx.fillStyle = '#5a3818'; ctx.fillRect(X, Y, T * 0.075, T); ctx.fillStyle = 'rgba(255,220,160,0.3)'; ctx.fillRect(X, Y, T * 0.022, T); }
      }
      if (alongNext !== 'b') {
        if (vertical) { ctx.fillStyle = 'rgba(20,10,4,0.5)'; ctx.fillRect(X, Y + T - T * 0.09, T, T * 0.09); ctx.fillStyle = '#3f2610'; ctx.fillRect(X, Y + T - T * 0.075, T, T * 0.075); }
        else { ctx.fillStyle = 'rgba(20,10,4,0.5)'; ctx.fillRect(X + T - T * 0.09, Y, T * 0.09, T); ctx.fillStyle = '#3f2610'; ctx.fillRect(X + T - T * 0.075, Y, T * 0.075, T); }
      }
    }

    function paintTent(X, Y, rnd, x, y) {
      const cx = X + T * 0.5, cy = Y + T * 0.52;
      // 접촉 그림자 (남동쪽)
      ctx.save(); ctx.filter = 'blur(' + Math.round(T * 0.055) + 'px)';
      ellipseStr(ctx, cx + T * 0.08, cy + T * 0.11, T * 0.44, T * 0.34, 'rgba(10,18,8,0.55)');
      ctx.restore();
      if (imgs.tent) {
        const S = T * (1.10 + rnd() * 0.08);
        ctx.drawImage(imgs.tent, cx - S * 0.5, cy - S * 0.5, S, S);
      } else {
        ellipseStr(ctx, cx, cy, T * 0.38, T * 0.36, '#e2d0ac');
        ellipseStr(ctx, cx, cy, T * 0.7 * 0.1, T * 0.1, '#875a2a');
      }
      // 은은한 햇빛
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
        const S = T * (1.14 + rnd() * 0.10);
        ctx.save(); ctx.translate(cx, cy); if (rnd() < 0.5) ctx.scale(-1, 1);
        ctx.drawImage(imgs.house, -S * 0.5, -S * 0.5, S, S); ctx.restore();
      } else {
        ctx.fillStyle = '#4f6a82'; ctx.fillRect(X + T * 0.1, Y + T * 0.12, T * 0.8, T * 0.6);
      }
    }

    function flag(px, py, w, h, colA, colB, glyph) {
      ctx.save();
      // v4.2 — 성채 깃발 랜드마크 강화: 기둥·천을 더 크고 선명하게, 외곽선·발광 추가
      ctx.fillStyle = 'rgba(15,12,8,0.5)'; ctx.fillRect(px + T * 0.04, py - T * 0.02, T * 0.07, h + T * 0.04);
      ctx.fillStyle = '#6a4a26'; ctx.fillRect(px, py, T * 0.052, h);
      ctx.fillStyle = '#d8b070'; ctx.fillRect(px + T * 0.012, py, T * 0.014, h);
      ctx.fillStyle = '#c69b5c'; ctx.fillRect(px - T * 0.015, py - T * 0.05, T * 0.082, T * 0.07);
      ctx.beginPath(); ctx.arc(px + T * 0.026, py - T * 0.06, T * 0.035, 0, 6.3); ctx.fillStyle = '#ffe29a'; ctx.fill();
      const g = ctx.createLinearGradient(px, py, px + w, py);
      g.addColorStop(0, colA); g.addColorStop(1, colB);
      ctx.fillStyle = g;
      ctx.shadowColor = colA; ctx.shadowBlur = T * 0.14;
      ctx.beginPath();
      ctx.moveTo(px + T * 0.05, py + T * 0.08);
      ctx.quadraticCurveTo(px + w * 0.5, py - T * 0.04, px + w, py + T * 0.10);
      ctx.quadraticCurveTo(px + w * 0.84, py + T * 0.24, px + w * 0.94, py + T * 0.42);
      ctx.quadraticCurveTo(px + w * 0.5, py + T * 0.30, px + T * 0.05, py + T * 0.50);
      ctx.closePath(); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255,228,150,0.95)'; ctx.lineWidth = T * 0.032; ctx.lineJoin = 'round'; ctx.stroke();
      ctx.strokeStyle = 'rgba(20,12,4,0.55)'; ctx.lineWidth = T * 0.014; ctx.stroke();
      if (glyph) {
        ctx.fillStyle = 'rgba(20,10,4,0.65)';
        ctx.font = '900 ' + Math.round(T * 0.30) + 'px "Noto Serif CJK KR", serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(glyph, px + w * 0.44 + T * 0.012, py + T * 0.24 + T * 0.014);
        ctx.fillStyle = 'rgba(255,250,235,0.98)';
        ctx.fillText(glyph, px + w * 0.44, py + T * 0.24);
      }
      ctx.restore();
    }

    function paintAllyHQ(X, Y, rnd, x, y) {
      if (imgs.wall) {
        const p = makePattern(ctx, imgs.wall, T * 1.7);
        ctx.save(); ctx.translate(-((x * 23) % 17), -((y * 37) % 19)); ctx.fillStyle = p; ctx.fillRect(X + ((x * 23) % 17), Y + ((y * 37) % 19), T, T); ctx.restore();
      } else { ctx.fillStyle = '#cdc3ae'; ctx.fillRect(X, Y, T, T); }
      const g = ctx.createLinearGradient(X, Y, X + T, Y + T);
      g.addColorStop(0, 'rgba(255,246,220,0.35)'); g.addColorStop(1, 'rgba(24,20,30,0.30)');
      ctx.fillStyle = g; ctx.fillRect(X, Y, T, T);
      // 발밑 청색 링
      ctx.strokeStyle = 'rgba(96,176,255,0.75)'; ctx.lineWidth = T * 0.04;
      ctx.beginPath(); ctx.ellipse(X + T * 0.5, Y + T * 0.64, T * 0.32, T * 0.2, 0, 0, 6.3); ctx.stroke();
      ctx.fillStyle = 'rgba(80,160,255,0.16)'; ctx.beginPath(); ctx.ellipse(X + T * 0.5, Y + T * 0.64, T * 0.32, T * 0.2, 0, 0, 6.3); ctx.fill();
      flag(X + T * 0.33, Y + T * 0.05, T * 0.64, T * 0.88, '#3f97f0', '#1c5cb0', glyphA);
      ctx.save();
      ctx.fillStyle = 'rgba(232,244,255,0.98)';
      ctx.font = '700 ' + Math.round(T * 0.135) + 'px "Noto Sans CJK KR", sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.strokeStyle = 'rgba(10,14,20,0.82)'; ctx.lineWidth = T * 0.032; ctx.lineJoin = 'round';
      ctx.strokeText(labelA, X + T * 0.5, Y + T * 0.93); ctx.fillText(labelA, X + T * 0.5, Y + T * 0.93);
      ctx.restore();
    }

    function paintEnemyHQ(X, Y, rnd, x, y) {
      if (imgs.road) {
        const p = makePattern(ctx, imgs.road, T * 1.9);
        ctx.save(); ctx.translate(-((x * 31) % 27), -((y * 53) % 23)); ctx.fillStyle = p; ctx.fillRect(X + ((x * 31) % 27), Y + ((y * 53) % 23), T, T); ctx.restore();
      } else { ctx.fillStyle = '#b79a70'; ctx.fillRect(X, Y, T, T); }
      const dk = ctx.createLinearGradient(X, Y, X + T, Y + T);
      dk.addColorStop(0, 'rgba(40,26,14,0.16)'); dk.addColorStop(1, 'rgba(20,10,6,0.42)');
      ctx.fillStyle = dk; ctx.fillRect(X, Y, T, T);
      // 붉은 융단 + 금테
      const cg = ctx.createRadialGradient(X + T * 0.5, Y + T * 0.58, T * 0.05, X + T * 0.5, Y + T * 0.58, T * 0.4);
      cg.addColorStop(0, '#c84a3c'); cg.addColorStop(1, '#7a221c');
      ctx.fillStyle = cg; ctx.beginPath(); ctx.ellipse(X + T * 0.5, Y + T * 0.58, T * 0.37, T * 0.3, 0, 0, 6.3); ctx.fill();
      ctx.strokeStyle = 'rgba(244,212,128,0.9)'; ctx.lineWidth = T * 0.028;
      ctx.beginPath(); ctx.ellipse(X + T * 0.5, Y + T * 0.58, T * 0.32, T * 0.25, 0, 0, 6.3); ctx.stroke();
      flag(X + T * 0.33, Y + T * 0.05, T * 0.64, T * 0.88, '#e3594a', '#8f2119', glyphE);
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
        if (ch0 === 'b' || ch0 === 't' || ch0 === 'v' || ch0 === 'A' || ch0 === 'E') {
          const X = x * T, Y = y * T, rnd = rng(seedOf(x, y, ch0.charCodeAt(0)));
          if (ch0 === 'b') paintBridge(X, Y, rnd, x, y);
          else if (ch0 === 't') paintTent(X, Y, rnd, x, y);
          else if (ch0 === 'v') paintVillage(X, Y, rnd, x, y);
          else if (ch0 === 'A') paintAllyHQ(X, Y, rnd, x, y);
          else if (ch0 === 'E') paintEnemyHQ(X, Y, rnd, x, y);
        }
      }
    }

    // ---- 5e) 강과 절벽·성벽 접합부: 물가 그림자 + 폭포 ----
    if (waterTiles.length) {
      const isStone = c => c === 'm' || c === 'w';
      // 옆이 절벽·성벽이면 그쪽 물가에 짙은 그림자 — 수면 마스크 안에만 그려 타일 사각 테두리가 보이지 않게
      if (waterMaskOut) {
        const [sc, sg] = newLayer();
        for (const [x, y] of waterTiles) {
          const X = x * T, Y = y * T;
          const l = at(x - 1, y), r = at(x + 1, y);
          if (isStone(l)) { const g = sg.createLinearGradient(X, 0, X + T * 0.24, 0); g.addColorStop(0, 'rgba(6,18,28,0.46)'); g.addColorStop(1, 'rgba(6,18,28,0)'); sg.fillStyle = g; sg.fillRect(X, Y, T * 0.24, T); }
          if (isStone(r)) { const g = sg.createLinearGradient(X + T, 0, X + T - T * 0.24, 0); g.addColorStop(0, 'rgba(6,18,28,0.46)'); g.addColorStop(1, 'rgba(6,18,28,0)'); sg.fillStyle = g; sg.fillRect(X + T - T * 0.24, Y, T * 0.24, T); }
        }
        sg.globalCompositeOperation = 'destination-in';
        sg.drawImage(waterMaskOut, 0, 0, cw, ch);
        ctx.drawImage(sc, 0, 0); sc.width = 1; sc.height = 1;
      }
      for (const [x, y] of waterTiles) {
        const X = x * T, Y = y * T;
        const u = at(x, y - 1), d = at(x, y + 1);
        // 위가 절벽·성벽: 물가로 떨어지는 짧은 폭포(거품·물줄기)
        if (isStone(u)) {
          ctx.save();
          const rr = rng(seedOf(x, y, 311));
          const g = ctx.createRadialGradient(X + T * 0.5, Y + T * 0.05, 2, X + T * 0.5, Y + T * 0.12, T * 0.48);
          g.addColorStop(0, 'rgba(228,248,255,0.50)'); g.addColorStop(0.55, 'rgba(190,232,246,0.22)'); g.addColorStop(1, 'rgba(190,232,246,0)');
          ctx.fillStyle = g; ctx.fillRect(X - T * 0.1, Y, T * 1.2, T * 0.55);
          // 절벽 립의 물보라
          ctx.fillStyle = 'rgba(244,253,255,0.62)';
          ctx.beginPath(); ctx.ellipse(X + T * 0.5, Y + T * 0.03, T * 0.20, T * 0.035, 0, 0, 6.3); ctx.fill();
          for (let i = 0; i < 5; i++) {
            const sx = X + T * (0.30 + i * 0.10) + (rr() - 0.5) * T * 0.04, len = T * (0.13 + rr() * 0.13);
            ctx.strokeStyle = 'rgba(238,250,255,' + (0.26 + rr() * 0.30).toFixed(2) + ')'; ctx.lineWidth = T * (0.012 + rr() * 0.016); ctx.lineCap = 'round';
            ctx.beginPath(); ctx.moveTo(sx, Y - T * 0.015); ctx.quadraticCurveTo(sx + (rr() - 0.5) * T * 0.05, Y + len * 0.5, sx + (rr() - 0.5) * T * 0.07, Y + len); ctx.stroke();
          }
          ctx.fillStyle = 'rgba(240,252,255,0.48)';
          for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.ellipse(X + T * (0.34 + rr() * 0.32), Y + T * (0.14 + rr() * 0.08), T * (0.05 + rr() * 0.05), T * 0.026, 0, 0, 6.3); ctx.fill(); }
          ctx.restore();
        }
        // 아래가 절벽·성벽: 강줄기가 그 절벽 단면으로 쏟아지는 폭포 (물이 갑자기 끊기지 않게)
        if (isStone(d)) {
          ctx.save();
          const rr = rng(seedOf(x, y, 331));
          const fy = Y + T; // 아래 절벽 타일의 윗변
          for (let i = 0; i < 6; i++) {
            const sx = X + T * (0.28 + i * 0.085) + (rr() - 0.5) * T * 0.04;
            const g = ctx.createLinearGradient(0, fy - T * 0.02, 0, fy + T * 0.98);
            g.addColorStop(0, 'rgba(240,252,255,0.74)'); g.addColorStop(0.55, 'rgba(214,242,250,0.46)'); g.addColorStop(1, 'rgba(214,242,250,0)');
            ctx.strokeStyle = g; ctx.lineWidth = T * (0.035 + rr() * 0.035); ctx.lineCap = 'round';
            ctx.beginPath(); ctx.moveTo(sx, fy - T * 0.04); ctx.quadraticCurveTo(sx + (rr() - 0.5) * T * 0.05, fy + T * 0.45, sx + (rr() - 0.5) * T * 0.10, fy + T * 0.94); ctx.stroke();
          }
          // 단상 거품
          ctx.fillStyle = 'rgba(240,252,255,0.55)';
          for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.ellipse(X + T * (0.3 + rr() * 0.4), fy + T * (0.02 + rr() * 0.05), T * (0.05 + rr() * 0.05), T * 0.026, 0, 0, 6.3); ctx.fill(); }
          ctx.restore();
        }
      }
    }

    // =========================================================
    //  6) 성벽·절벽·천막·민가가 아래 칸에 드리우는 부드러운 그림자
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
          const g = ctx.createLinearGradient(0, gy, 0, gy + T * 0.36);
          g.addColorStop(0, 'rgba(12,12,8,0.48)'); g.addColorStop(0.5, 'rgba(12,12,8,0.20)'); g.addColorStop(1, 'rgba(12,12,8,0)');
          ctx.fillStyle = g; ctx.fillRect(gx, gy, T, T * 0.36);
          // 오른쪽 그림자는 바로 오른쪽이 같은 구조물(벽·절벽)이 아닐 때만 (내부 타일 이음새 방지)
          const rch = x + 1 < W ? rows[y][x + 1] : 'm';
          if (rch !== 'w' && rch !== 'm') {
            const gr = ctx.createLinearGradient(gx + T, 0, gx + T + T * 0.16, 0);
            gr.addColorStop(0, 'rgba(12,12,8,0.30)'); gr.addColorStop(1, 'rgba(12,12,8,0)');
            ctx.fillStyle = gr; ctx.fillRect(gx + T, gy - T, T * 0.16, T);
          }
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
