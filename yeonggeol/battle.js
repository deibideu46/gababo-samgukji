/* ============================================================
   가바보영걸삼국 — 전투 (v3.2 리마스터)
   · 24×15 정사각 탑다운 타일 전장 30종 (maps-v3.js) + 손그림 타일 페인터(tiles.js · assets/tiles 11종)
   · 아군(파랑)/적군(빨강) 발판 · 좌하단 초상화 썸네일+체력바+이름 · 타일 미니맵(뷰포트·클릭 점프) · 지형 정보
   · 상단 우측 장수 카드(초상화·Lv·병종·병력/MP/사기·금색 경험치 게이지·공격/방어/이동·책략 칩)
   · 공격 예측 창(예상 피해·잔여 병력·반격·지형 보정·획득 경험치 → 레벨업 예고)
   · 연출 3단계(지도만/단순/전체) · 날씨(흐림/비/맑음 · 화계/수계 연동) · 줌/핀치/드래그 팬
   · 캠페인 연동: 레벨·경험치·장비·병종 승급·승패 보상·점령·다음 달 진행·2단계 공성전·일기토·포로
   ============================================================ */
(function (root) {
  'use strict';
  const YG = root.YG, C = YG.Core, $ = C.$, $$ = C.$$;
  const OFF = YG.OFF;
  const V3 = YG.V3;
  const W = V3.cols, H = V3.rows, TILE = V3.tile || 64, TS_TERR = V3.tsTerr || 128;
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  let B = null, uidSeq = 0, battleSeq = 0;
  const Battle = YG.Battle = {};
  // v4.13 — 자동 배속(×2)·즉시 결착(autoFast) 동안 모든 대기 시간을 비례 단축한다
  const wait = function (ms) {
    let sc = 1;
    try { if (B) sc = B.autoFast ? 14 : ((B.autoSpeed === 2 || B.autoSpeed === 4) ? B.autoSpeed : 1); } catch (e) { } // v4.15: 배속 1×·2×·4×
    return new Promise(function (r) { setTimeout(r, Math.max(0, Math.round(ms / sc))); });
  };
  function el(id) { return document.getElementById(id); }
  function toast(m) { if (C.toast) C.toast(m); }
  function key(x, y) { return x + ',' + y; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function perfNow() { return (root.performance && root.performance.now) ? root.performance.now() : Date.now(); }

  // 세력 깃발 글리프 (본진 깃발에 새긴다)
  const FACTION_GLYPH = { liubei: '劉', caocao: '曹', yuanshao: '袁', gongsun: '公', dongzhuo: '董', lvbu: '呂', liubiao: '劉', sunquan: '孫', liuzhang: '劉', zhanglu: '張', mateng: '馬', yuanshu: '袁', jiaozhi: '士', free: '賊', bandit: '賊', pirate: '海', tribal: '胡' };
  // v4.4 — 본진 깃발 글자도 시나리오의 실제 군주 성씨를 따른다 (손견·손책=孫, 이각=李, 조비=曹 …)
  function glyphOf(fid) {
    if (fid && fid !== 'free' && fid !== 'bandit' && fid !== 'pirate' && fid !== 'tribal') {
      const lordId = (C.lordOf ? C.lordOf(fid) : null) || null;
      const lo = lordId ? OFF[lordId] : null;
      if (lo && lo.han) return lo.han.charAt(0);
    }
    return FACTION_GLYPH[fid] || '軍';
  }

  // ---------- 도우미 ----------
  function tierForLv(lv) { return lv >= 22 ? 3 : (lv >= 10 ? 2 : 1); }
  function moveType(u) { return u.role === 'siege' ? 'siege' : (u.mounted ? 'mount' : 'foot'); }
  function terrAt(x, y) { return V3.terr(B.grid[y][x]); }
  function unitAt(x, y) { const a = B.units; for (let i = 0; i < a.length; i++) { if (a[i].alive && a[i].x === x && a[i].y === y) return a[i]; } return null; }
  function mdist(ax, ay, bx, by) { return Math.abs(ax - bx) + Math.abs(ay - by); }
  function dist(a, b) { return mdist(a.x, a.y, b.x, b.y); }
  function inBounds(x, y) { return x >= 0 && y >= 0 && x < W && y < H; }
  function isHqAlly(x, y) { return !!(B && B.hqAlly && B.hqAlly.x === x && B.hqAlly.y === y); }
  function isHqEnemy(x, y) { return !!(B && B.hqEnemy && B.hqEnemy.x === x && B.hqEnemy.y === y); }
  function alive(side) { return B.units.filter(function (u) { return u.alive && (!side || u.side === side); }); }
  function unitByUid(uid) { for (let i = 0; i < B.units.length; i++) if (B.units[i].uid === uid) return B.units[i]; return null; }
  function commander(side) { for (let i = 0; i < B.units.length; i++) if (B.units[i].side === side && B.units[i].commander && B.units[i].alive) return B.units[i]; return null; }
  // v3.6 적 AI 성향: 대장 ★=hold(철벽 보호 — 본진 주변 방어 지형·아군 사거리 회피·병사 스크린 뒤),
  //   원거리·책사·공성·수송=skirmish(반격 없는 사거리에서 적극 견제), 근접=assault(공격적 돌격 + 대장 앞 가로막기·요격)
  function stanceForEnemy(u) {
    if (u.commander) return 'hold';
    if (u.role === 'archer' || u.role === 'strategist' || u.role === 'siege' || u.role === 'supply') return 'skirmish';
    return 'assault';
  }
  function effMove(u) { const b = u.buff || {}; return Math.max(1, u.move + ((b.turns > 0) ? ((b.move || 0) - (b.slow || 0)) : 0)); }
  function effRange(u) { return u.range + ((u.buff && u.buff.turns > 0 && u.buff.powder) ? 1 : 0); }
  // v3.7 — 최소 사거리(사각지대): 궁병·발석차는 인접 1칸을 공격하지 못한다
  function effMinRange(u) { return Math.max(1, (u.minRng || 1)); }
  function attackDistOk(u, d) { return d >= effMinRange(u) && d <= effRange(u); }
  function inAttackRange(att, target) { return attackDistOk(att, mdist(att.x, att.y, target.x, target.y)); }
  // v4.8 — 공격이 안 되는 이유 1줄 안내 (적 탭 무반응 금지)
  function attackBlockReason(att, def) {
    if (!att || !def || !def.alive) return '';
    const dx = Math.abs(att.x - def.x), dy = Math.abs(att.y - def.y), d = dx + dy;
    const minR = effMinRange(att), maxR = effRange(att);
    if (d >= minR && d <= maxR) return '';
    if (d < minR) return '너무 가까워 공격 불가 (최소 ' + minR + '칸)';
    if (dx === 1 && dy === 1 && maxR === 1) return '대각선 공격 불가 (상하좌우 인접 1칸)';
    return '사거리 밖 (거리 ' + d + '칸 / 사거리 ' + C.rangeLabel(minR, maxR) + '칸)';
  }
  Battle.attackBlockReason = attackBlockReason;
  // v4.8 — 장애물·강·절벽·유닛을 돌아가는 실제 이동 비용 거리장(다익스트라). goalKeys에서 전 맵으로 역방향 탐색.
  function moveField(mt, goalKeys, blockKeys) {
    const d = {}; const open = [];
    for (let i = 0; i < goalKeys.length; i++) { d[goalKeys[i]] = 0; open.push([goalKeys[i], 0]); }
    while (open.length) {
      let bi = 0; for (let i = 1; i < open.length; i++) if (open[i][1] < open[bi][1]) bi = i;
      const cur = open.splice(bi, 1)[0]; const k = cur[0], c = cur[1];
      if (c > d[k]) continue;
      const p = k.split(','), x = +p[0], y = +p[1];
      const nbs = V3.neighbors(x, y);
      for (let j = 0; j < nbs.length; j++) {
        const nx = nbs[j][0], ny = nbs[j][1], nk = nx + ',' + ny;
        const tc = V3.terr(B.grid[ny][nx]).cost[mt];
        if (tc >= 9) continue;
        if (blockKeys && blockKeys[nk]) continue;
        const nc = c + tc;
        if (d[nk] == null || nc < d[nk]) { d[nk] = nc; open.push([nk, nc]); }
      }
    }
    return d;
  }
  // 목표에게 공격이 닿는 칸들 — 사거리 [minR..maxR] · 통행 가능 · 다른 유닛이 점유하지 않은 칸
  function attackGoalKeys(u, target, blockKeys) {
    const out = []; const minR = effMinRange(u), maxR = effRange(u);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (!V3.walkable(B.grid[y][x])) continue;
      const d = mdist(x, y, target.x, target.y);
      if (d < minR || d > maxR) continue;
      const k = x + ',' + y;
      if (blockKeys && blockKeys[k]) continue;
      out.push(k);
    }
    return out;
  }
  function occupiedKeys(u, extraSkip) {
    const set = {};
    B.units.forEach(function (o) { if (o.alive && o.uid !== u.uid && !(extraSkip && o.uid === extraSkip)) set[o.x + ',' + o.y] = 1; });
    return set;
  }
  function canCounterFrom(def, dd) { return attackDistOk(def, dd) && def.role !== 'strategist' && def.role !== 'siege' && def.role !== 'supply' && !(def.confuse > 0); }
  // v3.7 + v3.8 — mv=1 병종(발석차·수송병·보급대·군수대)도 숲·계단에 최소 1칸은 진입하도록 한 걸음 비용을 maxMove로 상한
  function moveStepCost(tc, maxMove) { return tc >= 9 ? 9 : Math.min(tc, maxMove); }
  function rangeText(u) { return C.rangeLabel(effMinRange(u), effRange(u)); }
  function stratRangeText(u, s) { return (s.target === 'self' || !s.range) ? '자신' : ('사거리 ' + (s.range + stratRangeAdd(u))); }
  function stratRangeAdd(u) { return u.tier >= 3 ? 1 : 0; }
  function weatherNow() { return V3.weather[B.weather] || V3.weather.cloud; }
  function blog(msg) {
    B.logs.push(msg); if (B.logs.length > 30) B.logs.shift();
    const e = el('bt-log');
    if (e) e.innerHTML = B.logs.slice(-4).map(function (m) { return '<div>' + C.esc(C.josaFix(m)) + '</div>'; }).join('');
  }
  Battle.current = function () { return B; };

  // 유닛 스프라이트 (병종 계열×단계 × 8프레임 아틀라스) — 컷씬용 HTML
  function sprStyle(lineIdx, tier, frame) {
    const lineId = (YG.CLASS_LINES[lineIdx] || YG.CLASS_LINES[0]).id;
    const s = YG.V25.sprite(lineId, tier, frame);
    return 'background-image:url(' + s.file + ');background-size:' + (s.cols * 100) + '% ' + (s.rows * 100) + '%;background-position:' +
      (s.cols > 1 ? (s.col * 100 / (s.cols - 1)).toFixed(3) : 0) + '% ' + (s.rows > 1 ? (s.row * 100 / (s.rows - 1)).toFixed(3) : 0) + '%';
  }
  function sprHTML(lineIdx, tier, frame, extraCls) {
    return '<i class="spr' + (extraCls ? ' ' + extraCls : '') + '" data-line="' + lineIdx + '" data-tier="' + tier + '" data-fr="' + (frame || 0) + '" style="' + sprStyle(lineIdx, tier, frame) + '"></i>';
  }
  function setSprFrame(node, frame) {
    if (!node) return;
    const li = Number(node.dataset.line), ti = Number(node.dataset.tier);
    node.dataset.fr = frame; node.setAttribute('style', sprStyle(li, ti, frame));
  }
  function spriteOfUnit(u, facing, duelMount, frame, flipRight) {
    const flip = (flipRight != null) ? !!flipRight : (u.side === 'enemy');
    return sprHTML(u.line, u.tier || 1, frame || 0, flip ? 'flip' : '');
  }
  // v4.1 — 무력 80+ 네임드 전용 기마 일기토 일러스트 (assets/duel/riders_sheet_1..6.webp · 4×3 아틀라스 · 타일 480×320)
  function riderInfo(officerId) {
    const art = root.YG_ART || {};
    const rv = officerId && art.riders && art.riders[officerId];
    const A = art.duelAtlas;
    if (!rv || !A || !A.files || !A.files[rv[0]]) return null;
    const cols = A.cols || 4, rows = A.rows || 3;
    if (rv[1] < 0 || rv[1] >= cols || rv[2] < 0 || rv[2] >= rows) return null;
    return { file: A.files[rv[0]], col: rv[1], row: rv[2], cols: cols, rows: rows, tileW: A.tileW || 480, tileH: A.tileH || 320 };
  }
  function duelRiderHTML(u, side) {
    const r = riderInfo(u && u.officerId);
    // v4.2 — 방향은 '화면 안 위치'로 고정: 왼쪽(아군)은 오른쪽을 보고, 오른쪽(적군)은 좌우반전으로 왼쪽을 보고 마주 본다.
    if (!r) return spriteOfUnit(u, side, true, 0, side === 'enemy');   // 무명·병사·80 미만은 기존 병종 스프라이트 폴백(적군은 반전)
    const bx = r.cols > 1 ? (r.col * 100 / (r.cols - 1)).toFixed(3) : '0';
    const by = r.rows > 1 ? (r.row * 100 / (r.rows - 1)).toFixed(3) : '0';
    const st = 'background-image:url(' + r.file + ');background-size:' + (r.cols * 100) + '% ' + (r.rows * 100) + '%;background-position:' + bx + '% ' + by + '%';
    return '<i class="duel-rider-img' + (side === 'enemy' ? ' flip' : '') + '" data-rider="' + (u.officerId || '') + '" style="' + st + '"></i>';
  }

  // ---------- 이미지 캐시 (캔버스 초상화 썸네일·유닛 스프라이트) ----------
  const IMG = {};
  function getImg(file) {
    if (!file) return null;
    if (IMG[file] === undefined) {
      IMG[file] = null;
      const im = new Image();
      im.onload = function () { IMG[file] = im; };
      im.onerror = function () { IMG[file] = false; };
      im.src = file;
    }
    return IMG[file] || null;
  }
  function preloadImg(file) { getImg(file); }
  function portraitSrc(officerId) {
    const art = root.YG_ART || {};
    const ov = officerId && art.portraits && art.portraits[officerId];
    if (!ov) return null;
    if (typeof ov === 'string' && ov.indexOf('emblem:') === 0) return null; // v3.5 엠블럼 초상화는 캔버스에서 이름 첫 글자 폴백
    if (typeof ov === 'string') return { file: ov, single: true, sx: 0, sy: 0, sw: 0, sh: 0 };
    if (ov.length === 3 && art.atlas && art.atlas.files) {
      const A = art.atlas; const file = A.files[ov[0]]; if (!file) return null;
      return { file: file, single: false, sx: ov[1] * (A.tileW || 300), sy: ov[2] * (A.tileH || 360), sw: A.tileW || 300, sh: A.tileH || 360 };
    }
    return null;
  }
  function preloadUnits() {
    if (!B) return;
    B.units.forEach(function (u) {
      const lineId = (YG.CLASS_LINES[u.line] || YG.CLASS_LINES[0]).id;
      preloadImg(YG.V25.sprite(lineId, u.tier || 1, 0).file);
      if (u.officerId) { const ps = portraitSrc(u.officerId); if (ps) preloadImg(ps.file); const rd = riderInfo(u.officerId); if (rd) preloadImg(rd.file); }
    });
  }
  function drawPortraitThumb(ctx, officerId, x, y, w, h, fallbackName, ally) {
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    ctx.fillStyle = ally ? '#163a66' : '#5a1a14'; ctx.fillRect(x, y, w, h);
    const ps = officerId ? portraitSrc(officerId) : null;
    let drawn = false;
    if (ps) {
      const im = getImg(ps.file);
      if (im && im.complete && im.naturalWidth) {
        if (ps.single) {
          const iw = im.naturalWidth, ih = im.naturalHeight;
          const sc = Math.max(w / iw, h / ih);
          const dw = iw * sc, dh = ih * sc;
          ctx.drawImage(im, x + (w - dw) / 2, y + (h - dh) * 0.3, dw, dh);
        } else {
          const sc = Math.max(w / ps.sw, h / ps.sh);
          const sw = w / sc, sh = h / sc;
          ctx.drawImage(im, ps.sx + (ps.sw - sw) / 2, ps.sy + (ps.sh - sh) * 0.25, sw, sh, x, y, w, h);
        }
        drawn = true;
      }
    }
    if (!drawn && fallbackName) {
      ctx.fillStyle = ally ? '#cfe8ff' : '#ffd2c6';
      ctx.font = '900 ' + Math.round(h * 0.62) + 'px "Noto Sans CJK KR", sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(String(fallbackName).slice(0, 1), x + w / 2, y + h / 2 + 1);
    }
    ctx.restore();
  }
  function sprImage(u, frame) {
    const lineId = (YG.CLASS_LINES[u.line] || YG.CLASS_LINES[0]).id;
    const s = YG.V25.sprite(lineId, u.tier || 1, frame);
    const im = getImg(s.file);
    return { im: im, sx: s.col * s.cell, sy: s.row * s.cell, sw: s.cell, sh: s.cell };
  }

  // ---------- 유닛 생성 ----------
  function allyFromRt(rt, commanderFlag) {
    const st = C.statsOf(rt), o = OFF[rt.id], c = YG.classOf(rt.line, rt.tier);
    const pf = C.playerFaction();
    return {
      uid: 'u' + (++uidSeq), side: 'ally', officerId: rt.id, name: o.name, han: o.han, faction: pf, palette: pf,
      line: rt.line, tier: rt.tier, lv: rt.lv, war: st.war, int: st.int, lead: st.lead, atk: st.atk, def: st.def,
      maxHp: st.maxHp, hp: st.maxHp, maxMp: st.maxMp, mp: st.maxMp, move: st.move, range: st.range, minRng: st.minRng, crit: st.crit,
      stratMul: st.strat / 100, role: st.role, cls: c, mounted: c.mounted, morale: 90, skills: C.skillsFor(rt.line, rt.lv),
      x: 0, y: 0, px: 0, py: 0, anim: null, offX: 0, offY: 0, acted: false, alive: true, commander: !!commanderFlag, buff: {}, confuse: 0, rt: rt
    };
  }
  function enemyFromOfficer(id, commanderFlag, lvOverride) {
    const rt0 = C.state().officers[id], o = OFF[id];
    const lv = lvOverride || rt0.lv;
    const rt = { id: id, lv: lv, line: rt0.line, tier: tierForLv(lv), equip: rt0.equip || { weapon: null, armor: null, acc: null }, intBonus: rt0.intBonus || 0 };
    const st = C.statsOf(rt), c = YG.classOf(rt.line, rt.tier);
    const fac = o.faction;
    const lordFac = rt0.lord || fac;
    return {
      uid: 'u' + (++uidSeq), side: 'enemy', officerId: id, name: o.name, han: o.han, faction: fac, palette: fac, lordFac: lordFac, type: (o.type !== 'faction' ? o.type : null),
      line: rt.line, tier: rt.tier, lv: lv, war: st.war, int: st.int, lead: st.lead, atk: st.atk, def: st.def,
      maxHp: st.maxHp, hp: st.maxHp, maxMp: st.maxMp, mp: st.maxMp, move: st.move, range: st.range, minRng: st.minRng, crit: st.crit,
      stratMul: st.strat / 100, role: st.role, cls: c, mounted: c.mounted, morale: 86, skills: C.skillsFor(rt.line, lv),
      x: 0, y: 0, px: 0, py: 0, anim: null, offX: 0, offY: 0, acted: false, alive: true, commander: !!commanderFlag, buff: {}, confuse: 0, rt: null
    };
  }
  function enemyGeneric(sp, commanderFlag, typeKey) {
    // v4.9 — 스탯 공식은 Core.genericUnitStats 한 곳에서(전력 비교·초반 완화 계산과 항상 일치)
    const gs = C.genericUnitStats(sp);
    const lv = gs.lv, line = gs.line, tier = gs.tier, c = gs.cls;
    const maxMp = C.maxMpFor(line, gs.int, lv, 0);
    return {
      uid: 'u' + (++uidSeq), side: 'enemy', officerId: null, name: sp.name, han: '', faction: typeKey, palette: typeKey, type: typeKey,
      line: line, tier: tier, lv: lv, war: gs.war, int: gs.int, lead: gs.lead, atk: gs.atk, def: gs.def, maxHp: gs.maxHp, hp: gs.maxHp, maxMp: maxMp, mp: maxMp,
      move: c.move, range: c.range, minRng: c.minRng || 1, crit: 5 + (c.role === 'martial' ? 10 : 0), stratMul: 1, role: c.role, cls: c, mounted: c.mounted, skills: C.skillsFor(line, lv),
      morale: 82, x: 0, y: 0, px: 0, py: 0, anim: null, offX: 0, offY: 0, acted: false, alive: true, commander: !!commanderFlag, buff: {}, confuse: 0, rt: null
    };
  }
  function refreshAlly(u) {
    const st = C.statsOf(u.rt), c = YG.classOf(u.rt.line, u.rt.tier);
    const dHp = st.maxHp - u.maxHp, dMp = st.maxMp - u.maxMp;
    u.lv = u.rt.lv; u.tier = u.rt.tier; u.line = u.rt.line;
    u.war = st.war; u.int = st.int; u.lead = st.lead; u.atk = st.atk; u.def = st.def;
    u.maxHp = st.maxHp; u.maxMp = st.maxMp; u.move = st.move; u.range = st.range; u.minRng = st.minRng; u.crit = st.crit; u.stratMul = st.strat / 100; u.role = st.role; u.cls = c; u.mounted = c.mounted;
    u.skills = C.skillsFor(u.rt.line, u.rt.lv);
    if (dHp > 0) u.hp = Math.min(u.maxHp, u.hp + dHp);
    if (dMp > 0) u.mp = Math.min(u.maxMp, u.mp + dMp);
    u.hp = Math.min(u.hp, u.maxHp); u.mp = Math.min(u.mp, u.maxMp);
  }
  function syncPx(u) { u.px = (u.x + 0.5) * TILE; u.py = (u.y + 0.5) * TILE; u.offX = 0; u.offY = 0; }
  function findTile(grid, ch) {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (grid[y][x] === ch) return { x: x, y: y };
    return null;
  }

  // ---------- 지형 캔버스 (맵별 1회 페인트 후 캐시) ----------
  const terCache = {};
  function terrainKey(mapId, swapped) { return mapId + (swapped ? '|sw' : ''); }
  function rowsOfMap(mapId, swapped) {
    const mp = V3.maps[mapId];
    return swapped ? V3.swapAE(mp.rows) : mp.rows;
  }
  function loadTerrainFor(bb) {
    const k = terrainKey(bb.mapId, bb.swapped);
    if (terCache[k]) { bb.terrainCanvas = terCache[k].canvas; bb.waterTiles = terCache[k].water; return Promise.resolve(); }
    const rows = rowsOfMap(bb.mapId, bb.swapped);
    const opts = { glyphA: glyphOf(bb.allyFaction || C.playerFaction()), glyphE: glyphOf(bb.enemyFaction), labelA: '아군 본진', labelE: '적군 본진' };
    if (!root.YG31Tiles) return Promise.resolve();
    return root.YG31Tiles.paintTerrain(rows, TS_TERR, opts).then(function (cv) {
      const water = [];
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (rows[y][x] === '~' || rows[y][x] === 'b') water.push({ x: x, y: y });
      terCache[k] = { canvas: cv, water: water };
      if (B && B.mapId === bb.mapId && B.swapped === bb.swapped) { B.terrainCanvas = cv; B.waterTiles = water; }
    });
  }

  // ---------- 전투 시작 ----------
  Battle.start = function (cfg) {
    const S = C.state();
    const kind = cfg.kind;
    const maxAllies = (kind === 'defense') ? YG.MAX_DEFENDERS : YG.MAX_ATTACKERS;
    let mapKey, title, sub, enemyFaction, targetCastle = null, request = null, invasion = null, fromCity = null;
    let allyIds = (cfg.allyIds || []).filter(function (id) { return S.officers[id].status === 'player'; }).slice(0, maxAllies);
    if (!allyIds.length) { toast('출진할 장수가 없습니다'); return; }
    let cmdrId = (cfg.commanderId && allyIds.indexOf(cfg.commanderId) >= 0) ? cfg.commanderId : allyIds[0];
    const enemyUnits = [];
    let stage = 'request';
    let earlyNote = '';
    if (kind === 'castle') {
      targetCastle = cfg.castleId;
      fromCity = cfg.fromCity || null;
      if (fromCity) {
        const ag = C.canAttackCastle(fromCity, targetCastle);
        if (!ag.ok) { toast(ag.why); return; }
      }
      mapKey = V3.fieldMapForCastle(targetCastle);
      stage = 'field';
      const cd = C.castleDef(targetCastle);
      enemyFaction = C.castleOwner(targetCastle);
      const garr = C.castleGarrison(targetCastle).slice();
      // v4.9 — 초반 수비군 완화: 출진 인원 대비 수적 열세 방지(인원 상한) + 무명 수비대 레벨 상한
      const fromCount = fromCity ? allyIds.filter(function (id) { return C.officerCity(S.officers[id]) === fromCity; }).length : allyIds.length;
      const plan = C.castleDefensePlan(targetCastle, Math.max(1, fromCount)) || { early: false, total: garr.length, fullTotal: garr.length, trimmed: 0, lvCap: 99, officers: garr, generics: C.castleGenericDefenders(targetCastle, garr.length), power: 0 };
      plan.officers.forEach(function (id, i) { enemyUnits.push(enemyFromOfficer(id, i === 0)); });
      plan.generics.forEach(function (sp) { enemyUnits.push(enemyGeneric({ name: sp.name, line: sp.line, lv: sp.lv }, enemyUnits.length === 0, sp.typeKey)); });
      if (!enemyUnits.length) enemyUnits.push(enemyGeneric({ name: '수비대장', line: 1, lv: 2 }, true, enemyFaction));
      title = cd.name + ' 공략전'; sub = C.factionName(enemyFaction) + ' · ' + cd.size + ' · 수비 ' + plan.total + '명' + (plan.trimmed ? ' (초반 완화 ' + plan.fullTotal + '→' + plan.total + ')' : '') + ' · 1단계 ' + V3.mapName(mapKey) + (fromCity ? ' (' + YG.castleById[fromCity].name + ' 출진)' : '');
      if (plan.early) earlyNote = '초반 완화 — ' + cd.name + ' 수비군 ' + plan.total + '명' + (plan.trimmed ? ' (원래 ' + plan.fullTotal + '명)' : '') + ' · 무명 수비대 Lv' + plan.lvCap + ' 이하';
    } else if (kind === 'defense') {
      invasion = cfg.invasion || (S.pendingInvasion) || null;
      targetCastle = cfg.castleId || (invasion && invasion.castleId);
      if (!targetCastle || !invasion) { toast('침공 정보를 찾을 수 없습니다'); return; }
      mapKey = V3.fieldMapForCastle(targetCastle);
      stage = 'defense';
      const cd = C.castleDef(targetCastle);
      enemyFaction = invasion.faction;
      (invasion.enemies || []).slice(0, 6).forEach(function (sp, i) {
        if (sp.officerId) enemyUnits.push(enemyFromOfficer(sp.officerId, i === 0, sp.lv));
        else enemyUnits.push(enemyGeneric({ name: sp.name, line: sp.line, lv: sp.lv }, i === 0, sp.typeKey || enemyFaction));
      });
      if (!enemyUnits.length) enemyUnits.push(enemyGeneric({ name: '침공대장', line: 1, lv: 3 }, true, enemyFaction));
      title = cd.name + ' 수비전'; sub = C.factionName(enemyFaction) + '의 침공 · ' + V3.mapName(mapKey) + ' · 수비 보너스 방어 +15%';
    } else {
      request = S.requests.filter(function (r) { return r.id === cfg.requestId; })[0];
      if (!request) { toast('의뢰를 찾을 수 없습니다'); return; }
      // v3.6 — 전투 진입 시 전역 중복 재검사: 의뢰 두목(네임드)이 이미 아군·타 세력·포로·다른 의뢰에 있으면 무명 장수로 교체
      C.validateRequestLeader(request, request.id);
      if (request.enemies && request.enemies[0]) request.enemies[0].officerId = request.leaderId;
      mapKey = V3.requestMap(request.type); enemyFaction = request.type;
      request.enemies.forEach(function (sp, i) {
        if (sp.officerId) enemyUnits.push(enemyFromOfficer(sp.officerId, i === 0, sp.lv));
        else enemyUnits.push(enemyGeneric(sp, i === 0, request.type));
      });
      title = request.typeName + ' 토벌전'; sub = request.place + ' · ' + V3.mapName(mapKey);
    }
    // v3.2 — 성(땅)별 주둔 필터: 공격은 출격 성(fromCity) 주둔 장수만, 수비는 침공당한 성 주둔 장수만 참전
    if (kind === 'castle' && fromCity) {
      const fl = allyIds.filter(function (id) { return C.officerCity(S.officers[id]) === fromCity; });
      if (!fl.length) { toast(YG.castleById[fromCity].name + '에 주둔한 출격 장수가 없습니다 — 「장수 이동」으로 배치하세요'); return; }
      allyIds = fl; if (allyIds.indexOf(cmdrId) < 0) cmdrId = allyIds[0];
    } else if (kind === 'defense' && targetCastle) {
      const fl2 = allyIds.filter(function (id) { return C.officerCity(S.officers[id]) === targetCastle; });
      if (!fl2.length) { toast(YG.castleById[targetCastle].name + '에 주둔한 수비 장수가 없습니다'); return; }
      allyIds = fl2; if (allyIds.indexOf(cmdrId) < 0) cmdrId = allyIds[0];
    } else if (kind === 'request' && request) {
      // v4.3 — 마을 의뢰는 의뢰가 난 성에 주둔한 장수만 출전
      const reqCity = request.castleId;
      if (reqCity) {
        const fl3 = allyIds.filter(function (id) { return C.officerCity(S.officers[id]) === reqCity; });
        if (!fl3.length) { toast(YG.castleById[reqCity].name + ' 주둔 장수가 없습니다. 인접 성에서 장수를 이동시키세요'); return; }
        allyIds = fl3; if (allyIds.indexOf(cmdrId) < 0) cmdrId = allyIds[0];
      }
    }
    const mapDef = V3.maps[mapKey];
    const isDefense = (kind === 'defense');
    // 수비전: 지도를 좌우 반전(A↔E)해 아군 본진(파랑)을 수비 성 쪽(오른쪽)에, 적 본진(빨강)을 침공측(왼쪽)에 둔다
    const swapped = isDefense;
    const grid = rowsOfMap(mapKey, swapped);
    const allySpots = isDefense ? mapDef.def : mapDef.atk;
    const enemySpots = isDefense ? mapDef.atk : mapDef.def;
    const units = [];
    allyIds.forEach(function (id, i) {
      const u = allyFromRt(S.officers[id], id === cmdrId);
      const p = allySpots[i % allySpots.length]; u.x = p[0]; u.y = p[1]; syncPx(u);
      // v4.2 — 수비 보너스: 방어 +15%(u.defBonus) + 받는 피해 ÷1.15(u.guardBonus = 1/1.15). buff와 별도 필드라 경험치 획득 후 refreshAlly 재계산·임시 버프 만료에도 전투 내내 유지된다.
      if (kind === 'defense') { u.defBonus = 0.15; u.guardBonus = 1 / 1.15; }
      units.push(u);
    });
    enemyUnits.slice(0, 10).forEach(function (u, i) {
      const p = enemySpots[i % enemySpots.length]; u.x = p[0]; u.y = p[1]; syncPx(u);
      units.push(u);
    });
    // v3.6 — 적 AI 성향: 성 공략전·의뢰(적이 수비측)는 대장=hold(철벽)·근접=assault(공격적 요격)·원거리/책사=skirmish.
    //        수비전(적이 침공측)은 전원 assault(적극 돌격 — 대장도 저체력이면 후퇴).
    units.forEach(function (u) {
      if (u.side !== 'enemy') return;
      u.homeX = u.x; u.homeY = u.y;
      u.stance = (kind === 'defense') ? 'assault' : stanceForEnemy(u);
    });
    const fx0 = (C.settings().fx != null) ? C.settings().fx : 1;
    // v4.16 — 결과창 '출전 N → 잔존 M / 손실 K (P%)' 용 출전 병력 합계(아군 최대 병력 = 출전 병력)
    const deployTotal = units.filter(function (u) { return u.side === 'ally'; }).reduce(function (a, u) { return a + (u.maxHp || 0); }, 0);
    B = {
      kind: kind, castleId: targetCastle, requestId: request ? request.id : null, request: request, enemyFaction: enemyFaction, invasion: invasion,
      fromCity: fromCity, allyFaction: S.playerFaction, deployTotal: deployTotal,
      title: title, sub: sub, mapKey: mapKey, mapId: mapKey, isDefense: isDefense, swapped: swapped, grid: grid, units: units, stage: stage, baseTitle: title, commanderId: cmdrId,
      hqAlly: findTile(grid, 'A'), hqEnemy: findTile(grid, 'E'), hqTaken: { ally: false, enemy: false },
      turn: 1, phase: 'ally', maxTurns: YG.MAX_TURNS, busy: false, ended: false, logs: [],
      sel: null, inspect: null, mode: 'idle', reach: null, moveSet: {}, atkMap: {}, atkTiles: {}, stratTiles: {}, stratTargets: [], cameFromSelect: false,
      stratId: null, hover: null, hoverTarget: null, pathPreview: null, hoverRangeTiles: null, targetTiles: null,
      capturedOfficers: [], freedAllies: [], result: null, retreat: false,
      weather: V3.weatherOfTurn(1), fx: fx0, dangerOn: false, auto: false, dangerSet: {}, enemyActiveId: null, aiLog: [], _allyThreat: null, _threatSig: '',
      // v4.10 — 자동 전투 템포: 턴 시작 일시정지/감속 옵션 · v4.11 — 턴 시작 멈춤 기본 OFF(한 번 자동 ON이면 전투 끝까지 연속 진행)
      autoHold: false, autoHoldWhy: null, autoHoldMsg: '', autoSlow: C.settings().autoSlow === true, autoPauseTurn: C.settings().autoPause === true, _autoCrisisTurn: 0,
      // v4.12 — 자동 전투 전략: all(⚔️ 전원 공격) · cmdhold(🛡️ 대장 수비·나머지 공격, 기본) · defend(🏰 전원 수비)
      // v4.13 — 기본 전략 = smart(🎯 지능형 협공): 우세 전력이면 대장도 함께 진격·협공, 열세·본진 위협 시에만 대장 수비
      autoStrategy: normStrategy(C.settings().autoStrategy),
      autoSpeed: (Number(C.settings().autoSpeed) === 1 || Number(C.settings().autoSpeed) === 2 || Number(C.settings().autoSpeed) === 4) ? Number(C.settings().autoSpeed) : 4, autoFast: false, _fxSaved: null, // v4.15: 기본 배속 ×4 (저장값 1·2·4는 유지)
      _inter_pincer: null, _inter_repair: null, _pincerUid: null, _pincerUntil: 0, commandBonus: 0,
      floats: [], particles: [], rings: [], slashes: [], shake: null,
      anims: null, id: battleSeq, fieldSeq: (++battleSeq), ready: false, terrainCanvas: null, waterTiles: [],
      cam: { cx: W * TILE / 2, cy: H * TILE / 2, zoom: 1, fit: 1, minZoom: 1, maxZoom: 1 },
      view: { cx: W * TILE / 2, cy: H * TILE / 2, zoom: 1 }, cw: 0, ch: 0, dpr: 1,
      hud: { t: 0, b: 0, l: 0, r: 0 }
    };
    B.hover = { x: units[0].x, y: units[0].y };
    blog('전투 개시 — ' + title);
    if (earlyNote) blog(earlyNote);
    if (kind === 'castle' && stage === 'field') blog('적 대장(★)을 격파하면 곧바로 성을 점령한다! 적 본진(붉은 깃발)을 점령하면 2단계 공성전으로 이어진다. 아군 대장이나 아군 본진(푸른 깃발)을 빼앗기면 패배!');
    else if (kind === 'defense') blog('아군 본진(푸른 깃발)과 대장을 지켜라! 적 대장을 격파하거나 적 본진을 점령하면 승리한다.');
    else blog('적 대장(★)을 격파하거나 적 본진(붉은 깃발)을 점령하라! 아군 대장·본진을 빼앗기면 패배!');
    YG.UI.showScreen('battle');
    if (YG.BGM) YG.BGM.play(B.stage === 'siege' ? 'siege' : 'battle');   // v4.7 — 공성전은 공성 BGM(siege), 야전은 battle
    preloadUnits();
    bindOnce();
    resizeStage();
    resetCamera();
    refreshDanger();
    renderBattle();
    loadTerrainFor(B).then(function () { if (B) { B.ready = true; renderBattle(); } });
    C.sfx('drum');
    showPhaseBanner('ally');   // v4.11 — 제 1턴 · 아군 턴
  };

  // ---------- 이동/공격/책략 범위 ----------
  function computeReach(u) {
    const mt = moveType(u);
    const maxMove = effMove(u);
    const dmap = {}; const prev = {}; dmap[u.x + ',' + u.y] = 0;
    const frontier = [[u.x, u.y, 0]];
    while (frontier.length) {
      let bi = 0;
      for (let i = 1; i < frontier.length; i++) if (frontier[i][2] < frontier[bi][2]) bi = i;
      const cur = frontier.splice(bi, 1)[0]; const x = cur[0], y = cur[1], cst = cur[2];
      if (cst > dmap[x + ',' + y]) continue;
      const dirs = V3.neighbors(x, y);
      for (let k = 0; k < dirs.length; k++) {
        const nx = dirs[k][0], ny = dirs[k][1];
        const occ = unitAt(nx, ny);
        if (occ && occ.side !== u.side) continue;
        const tc = moveStepCost(terrAt(nx, ny).cost[mt], maxMove); if (tc >= 9) continue;
        const nc = cst + tc; if (nc > maxMove) continue;
        const kk = nx + ',' + ny;
        if (dmap[kk] == null || nc < dmap[kk]) { dmap[kk] = nc; prev[kk] = [x, y]; frontier.push([nx, ny, nc]); }
      }
    }
    const stand = [];
    Object.keys(dmap).forEach(function (kk) {
      const parts = kk.split(','), x = Number(parts[0]), y = Number(parts[1]);
      const occ = unitAt(x, y);
      if (!occ || occ.uid === u.uid) stand.push([x, y, dmap[kk]]);
    });
    return { dist: dmap, stand: stand, prev: prev };
  }
  function computePath(reach, u, tx, ty) {
    if (!reach || !reach.prev) return null;
    const out = []; let cur = [tx, ty]; let guard = 0;
    while (!(cur[0] === u.x && cur[1] === u.y) && guard++ < 300) {
      out.unshift({ x: cur[0], y: cur[1] });
      const pk = reach.prev[cur[0] + ',' + cur[1]];
      if (!pk) return null;
      cur = pk;
    }
    if (guard >= 300) return null;
    out.unshift({ x: u.x, y: u.y });
    return out;
  }
  function computeAttackMap(u, reach) {
    const map = {};
    const rng = effRange(u), minR = effMinRange(u);
    reach.stand.forEach(function (t) {
      const tx = t[0], ty = t[1], cost = t[2];
      B.units.forEach(function (e) {
        if (!e.alive || e.side === u.side) return;
        const d = mdist(e.x, e.y, tx, ty);
        if (d >= minR && d <= rng) {
          const score = cost - terrAt(tx, ty).def * 0.03;
          if (!map[e.uid] || score < map[e.uid].score) map[e.uid] = { tx: tx, ty: ty, cost: cost, score: score };
        }
      });
    });
    return map;
  }
  function computeStratTiles(u, reach) {
    const tiles = {};
    if (!u.skills || !u.skills.length) return tiles;
    let maxR = 0; u.skills.forEach(function (sid) { const s = YG.STRATEGIES[sid]; if (s && s.range > maxR) maxR = s.range; });
    maxR += stratRangeAdd(u);
    reach.stand.forEach(function (t) {
      const tx = t[0], ty = t[1];
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        if (!V3.walkable(B.grid[y][x])) continue;
        const d = mdist(x, y, tx, ty);
        if (d <= maxR && d >= 1) tiles[x + ',' + y] = 1;
      }
    });
    return tiles;
  }
  function attackTargetsFrom(u) {
    return B.units.filter(function (e) { return e.alive && e.side !== u.side && inAttackRange(u, e); });
  }
  // 위험 범위: 적 전원이 (이동 후) 공격할 수 있는 칸
  function computeDanger() {
    const set = {};
    if (!B) return set;
    alive('enemy').forEach(function (e) {
      const reach = computeReach(e);
      const rng = effRange(e), minR = effMinRange(e);
      reach.stand.forEach(function (t) {
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
          if (!V3.walkable(B.grid[y][x])) continue;
          const d = mdist(x, y, t[0], t[1]);
          if (d >= minR && d <= rng) set[x + ',' + y] = 1;
        }
      });
    });
    return set;
  }
  function refreshDanger() { if (B) B.dangerSet = B.dangerOn ? computeDanger() : {}; }
  function healAmount(caster) { return Math.round(caster.int * 2.2 + caster.lv * 8 + 60); }
  function confuseChance(caster, target) { return C.clamp(0.45 + (caster.int - target.int) * 0.01, 0.15, 0.85); }
  function calcDamage(att, def, terrDef, opts) { return C.calcDamage(att, def, terrDef, opts); }
  function magicDamage(caster, target, sid) {
    const tk = B.grid[target.y][target.x];
    let near = false;
    if (sid === 'water') {
      near = V3.neighbors(target.x, target.y).some(function (nb) {
        const tk2 = V3.terr(B.grid[nb[1]][nb[0]]).key;
        return tk2 === 'water' || tk2 === 'bridge';
      });
    }
    const res = C.magicDamage(caster, target, sid, tk, near);
    const w = weatherNow();
    const wm = res.elem === 'fire' ? w.fire : (res.elem === 'water' ? w.water : 1);
    if (wm !== 1) { res.weather = wm; res.dmg = Math.max(8, Math.round(res.dmg * wm)); }
    return res;
  }

  // ---------- 경험치 (v2.0) ----------
  function grantExp(u, amt) {
    if (!u.rt || u.side !== 'ally' || !amt) return null;
    const ups = C.addExp(u.rt, amt);
    refreshAlly(u);
    return { amt: amt, ups: ups };
  }
  Battle.grantExp = grantExp;

  // ---------- 컷씬 (fx=전체일 때만 · 자동 닫힘 + 클릭 닫힘) ----------
  let csCloseResolve = null, csAutoTimer = null;
  function openCs() {
    el('ov-cutscene').classList.add('on');
    el('ov-cutscene').onclick = function () { if (csCloseResolve) { const r = csCloseResolve; csCloseResolve = null; r(); } };
  }
  function waitCsClose(autoMs) {
    return new Promise(function (resolve) {
      csCloseResolve = resolve;
      if (csAutoTimer) clearTimeout(csAutoTimer);
      if (autoMs) csAutoTimer = setTimeout(function () { if (csCloseResolve) { const r = csCloseResolve; csCloseResolve = null; r(); } }, autoMs);
    });
  }
  function closeCs() {
    if (csAutoTimer) { clearTimeout(csAutoTimer); csAutoTimer = null; }
    const ov = el('ov-cutscene'); if (ov) ov.classList.remove('on');
    const scene = el('cs-scene'); if (scene) scene.className = 'cs-scene';
    const a = el('cs-att'), d = el('cs-def');
    if (a) a.className = 'cs-sprite cs-att'; if (d) d.className = 'cs-sprite cs-def';
    ['cs-float', 'cs-float2', 'cs-stamp', 'cs-stamp2'].forEach(function (id) { const e = el(id); if (e) e.className = id.indexOf('2') >= 0 ? (id === 'cs-float2' ? 'cs-float f2' : 'cs-stamp s2') : (id === 'cs-float' ? 'cs-float' : 'cs-stamp'); });
  }
  function portraitOfUnit(u) {
    if (u.officerId && OFF[u.officerId]) return YGArt.portraitSVG(u.officerId, OFF[u.officerId]);
    return YGArt.portraitSVG('gen_' + u.name + '_' + u.line, { name: u.name, line: u.line, faction: 'free', type: u.type || 'bandit' });
  }
  Battle.portraitOfUnit = portraitOfUnit;
  // v4.8 — 전투 카드(컷신 카드·장수 카드 패널)가 같이 쓰는 단일 스탯 스냅샷 (레벨업 후 두 곳 수치 불일치 방지)
  function unitStatSnap(u) {
    const need = C.expNeed(u.lv);
    return {
      lv: u.lv, cls: (u.cls ? u.cls.name : ''), atk: u.atk, def: u.def, move: effMove(u), range: effRange(u), minRng: effMinRange(u),
      hp: u.hp, maxHp: u.maxHp, mp: u.mp, maxMp: u.maxMp, morale: u.morale,
      exp: u.rt ? (u.rt.exp || 0) : 0, need: need, hasRt: !!u.rt
    };
  }
  Battle.unitStatSnap = unitStatSnap;
  function csCardHTML(u, side, terrDef) {
    const isAlly = u.side === 'ally';
    const s = unitStatSnap(u);
    const expPct = s.hasRt ? Math.floor(s.exp / s.need * 100) : 0;
    const expNum = s.exp;
    const port = '<div class="cs-port">' + portraitOfUnit(u) + '</div>';
    if (side === 'att') {
      return port + '<div class="cs-info">' +
        '<div class="cs-head"><span class="cs-name">' + C.esc(u.name) + '</span><span class="cs-lv">Lv ' + s.lv + ' ' + s.cls + '</span></div>' +
        '<div class="cs-row"><label>공격</label><div class="bar"><i style="width:' + C.clamp(s.atk / 700 * 100, 5, 100) + '%"></i></div><b id="cs-att-atk">' + s.atk + '</b></div>' +
        '<div class="cs-row"><label>병력</label><div class="bar"><i class="hp" id="cs-att-hpbar" style="width:' + (s.hp / s.maxHp * 100) + '%"></i></div><b id="cs-att-hp">' + s.hp + '/' + s.maxHp + '</b></div>' +
        '<div class="cs-row"><label>사기</label><div class="bar"><i class="mor" id="cs-att-morbar" style="width:' + s.morale + '%"></i></div><b id="cs-att-mor">' + s.morale + '</b></div>' +
        '<div class="cs-row"><label>' + (isAlly ? '경험' : '지형') + '</label>' + (isAlly ? '<div class="bar"><i class="exp" id="cs-att-expbar" style="width:' + expPct + '%"></i></div><b id="cs-att-exp">' + expNum + '</b>' : '<b class="cs-terr">+' + (terrDef || 0) + '%</b>') + '</div>' +
        '</div>';
    }
    return '<div class="cs-info">' +
      '<div class="cs-head"><span class="cs-lv">Lv ' + s.lv + ' ' + s.cls + '</span><span class="cs-name">' + C.esc(u.name) + '</span></div>' +
      '<div class="cs-row"><label>방어</label><div class="bar"><i style="width:' + C.clamp(s.def / 600 * 100, 5, 100) + '%"></i></div><b id="cs-def-def">' + s.def + '</b></div>' +
      '<div class="cs-row"><label>병력</label><div class="bar"><i class="hp" id="cs-def-hpbar" style="width:' + (s.hp / s.maxHp * 100) + '%"></i></div><b id="cs-def-hp">' + s.hp + '/' + s.maxHp + '</b></div>' +
      '<div class="cs-row"><label>사기</label><div class="bar"><i class="mor" id="cs-def-morbar" style="width:' + s.morale + '%"></i></div><b id="cs-def-mor">' + s.morale + '</b></div>' +
      '<div class="cs-row"><label>지형</label><b class="cs-terr">+' + (terrDef || 0) + '%</b></div>' +
      '</div>' + port;
  }
  function csUpdate(side, u) {
    // v4.8 — 같은 스탯 스냅샷으로 컷신 카드를 통째로 다시 그린다 (레벨업 후 공격·병력·경험 표기 즉시 반영)
    const host = el('cs-card-' + side);
    if (host) { host.innerHTML = csCardHTML(u, side, terrAt(u.x, u.y).def); return; }
  }
  function csUpdateExp(side, u) {
    if (!u.rt || side !== 'att') return;
    const e = el('cs-att-exp'), b = el('cs-att-expbar');
    if (e) e.textContent = u.rt.exp || 0;
    if (b) b.style.width = Math.floor((u.rt.exp || 0) / C.expNeed(u.lv) * 100) + '%';
  }
  function csFloat(side, text, cls) {
    const e = el(side === 'def' ? 'cs-float' : 'cs-float2'); if (!e) return;
    e.textContent = text; e.className = 'cs-float' + (side === 'def' ? '' : ' f2') + ' show ' + (cls || '');
    setTimeout(function () { e.classList.remove('show'); }, 950);
  }
  function csStamp(side, text, extraCls) {
    const e = el(side === 'def' ? 'cs-stamp' : 'cs-stamp2'); if (!e) return;
    e.textContent = text; e.className = 'cs-stamp' + (side === 'def' ? '' : ' s2') + ' show ' + (extraCls || '');
  }
  function csShake() {
    const sc = el('cs-scene'); if (!sc) return;
    sc.classList.remove('shake'); void sc.offsetWidth; sc.classList.add('shake');
  }

  // ---------- 캔버스 연출 효과 ----------
  function addFloatAt(x, y, text, color, big) {
    if (!B) return;
    B.floats.push({ x: x, y: y, text: text, color: color || '#fff', big: !!big, start: perfNow(), dur: 1100 });
  }
  function addFloat(u, text, color, big) { if (u) addFloatAt(u.px, u.py - TILE * 0.55, text, color, big); }
  function addBurst(x, y, palette, n, speed, life) {
    if (!B) return;
    const colors = Array.isArray(palette) ? palette : [palette];
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = speed * (0.35 + Math.random());
      B.particles.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 14, g: 60, color: colors[(Math.random() * colors.length) | 0], size: 2.4 + Math.random() * 2.8, t0: perfNow(), life: life * (0.7 + Math.random() * 0.5) });
    }
  }
  function addRing(x, y, r0, r1, color, dur, lw) { if (B) B.rings.push({ x: x, y: y, r0: r0, r1: r1, color: color, dur: dur, lw: lw || 4, t0: perfNow() }); }
  function addSlash(att, def, reverse) {
    if (!B) return;
    B.slashes.push({ x1: att.px, y1: att.py, x2: def.px, y2: def.py, reverse: !!reverse, dur: 300, t0: perfNow() });
  }
  function shake(mag) { if (B) B.shake = { mag: mag, dur: 280, t0: perfNow() }; }
  function flashUnit(u) { if (u) u.anim = { type: 'flash', start: perfNow(), dur: 220 }; }
  function startLunge(att, def, dur) {
    const dx = def.x - att.x, dy = def.y - att.y, len = Math.hypot(dx, dy) || 1;
    att.anim = { type: 'attack', start: perfNow(), dur: dur || 380, dx: dx / len, dy: dy / len, range: att.range >= 2 ? TILE * 0.14 : TILE * 0.30 };
  }
  function spawnStratVfx(s, tx, ty) {
    const elem = s.elem || (s.base === 'fire' ? 'fire' : s.base === 'water' ? 'water' : '');
    if (elem === 'fire') { addRing(tx, ty, TILE * 0.15, TILE * 0.85, 'rgba(255,140,50,0.95)', 520, 5); addBurst(tx, ty, ['#ffd27a', '#ff8a3a', '#ff5a2a', '#ffe6b0'], 22, 46, 0.7); }
    else if (elem === 'water') { addRing(tx, ty, TILE * 0.15, TILE * 0.9, 'rgba(90,200,255,0.95)', 560, 5); addBurst(tx, ty, ['#bfeaff', '#6fc9ff', '#ffffff'], 20, 42, 0.65); }
    else if (s.target === 'enemy') { addRing(tx, ty, TILE * 0.1, TILE * 0.7, 'rgba(255,230,150,0.9)', 420, 4); addBurst(tx, ty, ['#fff2c0', '#ffd27a', '#ffffff'], 16, 38, 0.55); }
    else { addRing(tx, ty, TILE * 0.1, TILE * 0.72, 'rgba(140,240,180,0.95)', 520, 4); addBurst(tx, ty, ['#c8ffd8', '#8fe3ac', '#ffffff'], 14, 30, 0.6); }
  }

  // v4.2 — 일회성 공격 버프(돌격·화약·폭풍 돌격의 분노)는 공격을 '계산한 직후' 소비한다.
  //   선공·반격(반격하는 쪽의 버프도) · 아군·적군 구분 없이 동일하게 적용된다.
  function consumeAttackBuffs(u) {
    if (!u || !u.buff) return;
    if (u.buff.charge) { u.buff.charge = 0; if (u.buff.rageOnce) { u.buff.rage = 0; u.buff.rageOnce = 0; } }
    if (u.buff.powder) u.buff.powder = 0;
  }
  // v4.3 — 턴이 지나거나 야전→공성전으로 단계가 바뀔 때 사라지는 '턴제 강화'만 지우고,
  //        '다음 공격 1회까지' 유지되는 돌격(buff.charge · rageOnce)은 그대로 남긴다.
  function stripTimedBuffs(buff) {
    if (!buff) return {};
    const keep = {};
    if (buff.charge) { keep.charge = buff.charge; if (buff.rageOnce) { keep.rage = buff.rage || 1; keep.rageOnce = 1; } }
    return keep;
  }
  async function doAttack(att, def, opts) {
    opts = opts || {};
    if (att.side === 'ally') B._lastAttacker = att;
    const fx = B.fx;
    const cut = fx >= 2;
    const tdef = terrAt(def.x, def.y).def;
    const atkDist = dist(att, def);
    const info = calcDamage(att, def, tdef, { dist: atkDist });
    consumeAttackBuffs(att);
    const canCounter = canCounterFrom(def, dist(att, def));
    if (cut) {
      // v4.2 — 컷인은 항상 공격측(왼쪽)·방어측(오른쪽)으로 배치 — 지도 좌표와 무관하게 서로 마주 보게 고정(공격측은 정면=오른쪽, 방어측은 반전=왼쪽)
      el('cs-att').innerHTML = spriteOfUnit(att, 'ally', false, 0, false);
      el('cs-def').innerHTML = spriteOfUnit(def, 'enemy', false, 0, true);
      el('cs-att-name').textContent = att.name;
      el('cs-def-name').textContent = def.name;
      el('cs-tag').textContent = B.title + ' · 제 ' + B.turn + '턴';
      el('cs-card-att').innerHTML = csCardHTML(att, 'att', terrAt(att.x, att.y).def);
      el('cs-card-def').innerHTML = csCardHTML(def, 'def', tdef);
      el('cs-hint').textContent = opts.auto ? '자동 진행 중…' : '화면을 눌러 계속';
      openCs();
      await wait(380);
      if (info.aff && info.aff.kind === 'up') csStamp('def', info.aff.text, 'adv-up');
      else if (info.aff && info.aff.kind === 'down') csStamp('def', info.aff.text, 'adv-down');
      await wait(200);
      el('cs-att').classList.add('lunge');
      const asp0 = el('cs-att').querySelector('.spr');
      if (asp0) setSprFrame(asp0, 4); await wait(80);
      if (asp0) setSprFrame(asp0, 5); await wait(80);
      if (asp0) setSprFrame(asp0, 6); await wait(70);
    } else if (fx >= 1) {
      if (info.aff && (info.aff.kind === 'up' || info.aff.kind === 'down')) addFloatAt(att.px, att.py - TILE * 0.95, info.aff.text, info.aff.kind === 'up' ? '#ffe27a' : '#9fb6d8', false);
      startLunge(att, def, 380);
      await wait(160);
    }
    C.sfx(info.crit ? 'crit' : 'hit');
    if (def.side === 'enemy') def._provoked = true;
    def.hp = Math.max(0, def.hp - info.dmg);
    def._hitTurn = B.turn;   // v4.13 — 협공(이미 맞은 적 우선)
    def.morale = Math.max(0, def.morale - (6 + Math.round(16 * Math.min(1, info.dmg / Math.max(1, def.maxHp)))));
    att.morale = Math.min(100, att.morale + 4);
    if (cut) { csShake(); csFloat('def', '-' + info.dmg + (info.crit ? '!' : ''), info.crit ? 'crit' : ''); csUpdate('def', def); }
    else if (fx >= 1) addFloat(def, '-' + info.dmg + (info.crit ? '!' : ''), def.side === 'ally' ? '#ff9d8a' : '#ffd76a', info.crit || info.dmg >= def.maxHp * 0.3);
    if (fx >= 2) { addSlash(att, def, false); flashUnit(def); shake(info.crit ? 6 : 4); addBurst(def.px, def.py, ['#ffe6a8', '#ff9a6a', '#ffffff'], 10, 30, 0.45); }
    if (fx >= 1) await wait(cut ? 280 : 200);
    if (cut) {
      el('cs-att').classList.remove('lunge');
      const asp = el('cs-att').querySelector('.spr');
      if (asp) { setSprFrame(asp, 7); setTimeout(function () { if (asp.isConnected) setSprFrame(asp, 0); }, 240); }
    }
    att.anim = null; att.offX = 0; att.offY = 0;
    let counter = null, attDead = false, defDead = def.hp <= 0;
    if (defDead) {
      def.alive = false;
      if (cut) { el('cs-def').classList.add('dead'); csStamp('def', '격파!'); }
      if (fx >= 1) addFloatAt(def.px, def.py - TILE * 0.95, '격파!', '#ff9a7a', true);
      if (fx >= 2) addBurst(def.px, def.py, ['#ffd27a', '#ff7a5a', '#ffffff'], 20, 46, 0.7);
      C.sfx('drum');
    } else if (canCounter) {
      if (cut) await wait(180); else if (fx >= 1) await wait(90);
      counter = calcDamage(def, att, terrAt(att.x, att.y).def, { dist: atkDist });
      consumeAttackBuffs(def);
      counter.dmg = Math.max(1, Math.round(counter.dmg * 0.7));
      if (cut) {
        el('cs-def').classList.add('lunge');
        const dsp0 = el('cs-def').querySelector('.spr');
        if (dsp0) setSprFrame(dsp0, 4); await wait(80);
        if (dsp0) setSprFrame(dsp0, 5); await wait(80);
        if (dsp0) setSprFrame(dsp0, 6); await wait(70);
      } else if (fx >= 1) { startLunge(def, att, 340); await wait(150); }
      C.sfx(counter.crit ? 'crit' : 'hit');
      att.hp = Math.max(0, att.hp - counter.dmg);
      att.morale = Math.max(0, att.morale - 8);
      if (cut) { csShake(); csFloat('att', '-' + counter.dmg + (counter.crit ? '!' : ''), counter.crit ? 'crit' : ''); csUpdate('att', att); }
      else if (fx >= 1) addFloat(att, '-' + counter.dmg + (counter.crit ? '!' : ''), att.side === 'ally' ? '#ff9d8a' : '#ffd76a', counter.crit);
      if (fx >= 2) { addSlash(def, att, true); flashUnit(att); shake(3); addBurst(att.px, att.py, ['#ffe6a8', '#ff9a6a', '#ffffff'], 8, 26, 0.4); }
      if (fx >= 1) await wait(cut ? 200 : 160);
      if (cut) {
        el('cs-def').classList.remove('lunge');
        const dsp = el('cs-def').querySelector('.spr');
        if (dsp) { setSprFrame(dsp, 7); setTimeout(function () { if (dsp.isConnected) setSprFrame(dsp, 0); }, 240); }
      }
      def.anim = null; def.offX = 0; def.offY = 0;
      if (att.hp <= 0) {
        attDead = true; att.alive = false;
        if (cut) { el('cs-att').classList.add('dead'); csStamp('att', '격파!'); }
        if (fx >= 1) addFloatAt(att.px, att.py - TILE * 0.95, '격파!', '#ff9a7a', true);
        if (fx >= 2) addBurst(att.px, att.py, ['#ffd27a', '#ff7a5a', '#ffffff'], 20, 46, 0.7);
        C.sfx('drum');
      }
    }
    // (v4.2) 버프 소비는 위 calcDamage 직후 consumeAttackBuffs로 이동 — 양측·선공·반격 일관
    // 경험치: 일반 타격 +10 / 적 격파 시 레벨차 차등 큰 경험치
    let expInfo = null;
    if (att.side === 'ally') {
      const gain = C.HIT_EXP + (defDead ? C.defeatExp(att.lv, def.lv) : 0);
      expInfo = grantExp(att, gain);
      if (expInfo) { expInfo.defeat = defDead; if (cut) csUpdateExp('att', att); }
    }
    if (def.side === 'ally') {
      const gain2 = (counter ? C.COUNTER_EXP : 0) + (attDead ? C.defeatExp(def.lv, att.lv) : 0);
      const e2 = grantExp(def, gain2);
      if (e2 && e2.amt) def._expInfo = e2;
    }
    if (defDead) alive(def.side).forEach(function (u) { u.morale = Math.max(0, u.morale - 5); });
    if (attDead) alive(att.side).forEach(function (u) { u.morale = Math.max(0, u.morale - 5); });
    if (fx >= 1 && att.side === 'ally' && expInfo && expInfo.amt) addFloatAt(att.px + TILE * 0.18, att.py - TILE * 0.78, 'EXP +' + expInfo.amt, '#9fe8ff', false);
    if (cut) {
      if (defDead && expInfo) csFloat('att', '+' + expInfo.amt + ' EXP', 'expgain');
      await wait(260);
      if (expInfo && expInfo.ups && expInfo.ups.length) { csStamp('att', 'LEVEL UP!  Lv ' + att.lv); C.sfx('levelup'); csUpdate('att', att); csUpdateExp('att', att); await wait(280); }
      await waitCsClose(opts.auto ? 1050 : 1600); closeCs();
    } else if (fx >= 1) {
      if (expInfo && expInfo.ups && expInfo.ups.length) { C.sfx('levelup'); addFloatAt(att.px, att.py - TILE * 1.05, 'LEVEL UP! Lv ' + att.lv, '#ffe27a', true); await wait(240); }
      if (def._expInfo && def._expInfo.ups && def._expInfo.ups.length) { C.sfx('levelup'); addFloatAt(def.px, def.py - TILE * 1.05, 'LEVEL UP! Lv ' + def.lv, '#ffe27a', true); }
    } else {
      if (expInfo && expInfo.ups && expInfo.ups.length) C.sfx('levelup');
      if (def._expInfo && def._expInfo.ups && def._expInfo.ups.length) C.sfx('levelup');
    }
    if (expInfo && expInfo.ups && expInfo.ups.length) announceLearn(att, expInfo);
    if (def._expInfo && def._expInfo.ups && def._expInfo.ups.length) { toast(def.name + ' Lv ' + def.lv + ' 달성!'); def._expInfo = null; }
    return { dmg: info.dmg, crit: info.crit, defDead: defDead, attDead: attDead, counter: counter, aff: info.aff, exp: expInfo };
  }
  // 레벨업 알림 + 새로 해금/진화한 책략 안내
  function learnText(u, expInfo) {
    if (!expInfo || !expInfo.newSkills || !expInfo.newSkills.length) return '';
    return expInfo.newSkills.map(function (s) { return s.name + (s.evolveOf ? '(진화)' : '') + ' Lv.' + s.lv; }).join(' · ');
  }
  function announceLearn(u, expInfo) {
    const txt = learnText(u, expInfo);
    if (txt) { toast(u.name + ' Lv.' + u.lv + ' — 새 책략 습득: ' + txt); blog('✦ ' + u.name + ' Lv.' + u.lv + ' — ' + txt); }
    else toast(u.name + ' Lv.' + u.lv + ' 달성!');
  }

  // ---------- 책략 ----------
  function stratCanTarget(caster, sid) {
    const st = YG.STRATEGIES[sid]; if (!st) return [];
    const rng = st.range + stratRangeAdd(caster);
    const out = [];
    B.units.forEach(function (t) {
      if (!t.alive) return;
      if (st.target === 'self' && t.uid !== caster.uid) return;
      if (st.target === 'enemy' && t.side === caster.side) return;
      if (st.target === 'ally' && t.side !== caster.side) return;
      if (mdist(t.x, t.y, caster.x, caster.y) <= rng) out.push(t);
    });
    return out;
  }
  function stratTargetsFromSelect(caster, sid, reach) {
    const st = YG.STRATEGIES[sid]; if (!st) return [];
    const rng = st.range + stratRangeAdd(caster);
    const out = [];
    if (st.target === 'self') { out.push({ uid: caster.uid, x: caster.x, y: caster.y, tx: caster.x, ty: caster.y }); return out; }
    const seen = {};
    const spots = reach ? reach.stand : [[caster.x, caster.y, 0]];
    B.units.forEach(function (t) {
      if (!t.alive || seen[t.uid]) return;
      if (st.target === 'enemy' && t.side === caster.side) return;
      if (st.target === 'ally' && t.side !== caster.side) return;
      for (let i = 0; i < spots.length; i++) {
        const sp = spots[i];
        if (mdist(sp[0], sp[1], t.x, t.y) <= rng) {
          let best = null;
          spots.forEach(function (s2) { if (mdist(s2[0], s2[1], t.x, t.y) <= rng) { const scv = s2[2] - terrAt(s2[0], s2[1]).def * 0.03; if (!best || scv < best.sc) best = { tx: s2[0], ty: s2[1], sc: scv }; } });
          out.push({ uid: t.uid, x: t.x, y: t.y, tx: best.tx, ty: best.ty });
          seen[t.uid] = 1;
          break;
        }
      }
    });
    return out;
  }

  async function doStrategy(caster, sid, target, opts) {
    opts = opts || {};
    const fx = B.fx;
    const cut = fx >= 2;
    const st = YG.STRATEGIES[sid];
    caster.mp = Math.max(0, caster.mp - st.mp);
    let label = st.name, numText = '', cls = '', note = '', dead = false, healInfo = null, confuseOk = null, expGain = C.STRAT_EXP;
    const isEnemyDmg = (st.target === 'enemy');
    const base = st.base || sid;
    const tk = B.grid[target.y] ? B.grid[target.y][target.x] : 'p';
    const wnow = weatherNow();
    let dmgTotal = 0;
    function splashOthers(main, ratio) {
      const others = alive(target.side).filter(function (t) { return t.uid !== target.uid && dist(t, target) <= 1; });
      others.forEach(function (o) { const d2 = Math.max(8, Math.round(main * ratio)); o.hp = Math.max(0, o.hp - d2); if (o.hp <= 0) o.alive = false; });
      return others.length;
    }
    if (base === 'fire' || base === 'water' || base === 'rockfall' || base === 'lightning') {
      const m = magicDamage(caster, target, sid);
      const main = (base === 'lightning') ? Math.round(m.dmg * 1.15) : m.dmg;
      dmgTotal = main;
      target.hp = Math.max(0, target.hp - main); target.morale = Math.max(0, target.morale - (base === 'lightning' ? 12 : 10));
      numText = '-' + main; cls = 'crit';
      if (m.bonus > 1) note = (m.elem === 'fire' ? '숲에서 불길이 치솟는다!' : m.elem === 'water' ? '물길이 밀려든다!' : '낙석이 쏟아진다!') + ' +30%';
      if (m.weather && m.weather !== 1) note = (note ? note + ' ' : '') + '날씨 ' + wnow.icon + wnow.name + ' ×' + m.weather.toFixed(2);
      if (base === 'lightning') note = (note ? note + ' ' : '') + '낙뢰!';
      if (target.hp <= 0) { target.alive = false; dead = true; }
      if (st.splash) { const n = splashOthers(main, base === 'lightning' ? 0.6 : 0.5); if (n) note = (note ? note + ' ' : '') + '주변 적 ' + n + '명에게도 피해'; if (fx >= 1) await wait(140); }
    } else if (base === 'snipe') {
      const armPen = (sid === 'snipe2') ? 0.8 : 1;
      const d = Math.max(4, Math.round((caster.atk * 1.15 * (st.pow || 1) - target.def * 0.35 * armPen) * C.levelGapMul(caster.lv, target.lv) * (caster.stratMul || 1) * YG.affinityMul(caster.role, target.role, dist(caster, target))));
      dmgTotal = d;
      target.hp = Math.max(0, target.hp - d); target.morale = Math.max(0, target.morale - 8);
      numText = '-' + d; cls = 'crit';
      note = (sid === 'snipe2') ? '관통 사격 (지형 방어 무시 · 방어 -20%)' : (sid === 'rain') ? '연사 폭우!' : '정밀 사격 (지형 방어 무시)';
      if (target.hp <= 0) { target.alive = false; dead = true; }
      if (st.splash) { const n = splashOthers(d, 0.5); if (n) note = '연사 폭우! 주변 적 ' + n + '명에게도 피해'; if (fx >= 1) await wait(140); }
    } else if (base === 'suppress') {
      const d = Math.max(2, Math.round((caster.atk * 0.5 - target.def * 0.25) * C.levelGapMul(caster.lv, target.lv) * (st.pow || 0.55) / 0.55));
      dmgTotal = d;
      target.hp = Math.max(0, target.hp - d); target.morale = Math.max(0, target.morale - 25);
      target.buff = target.buff || {}; target.buff.slow = 3; target.buff.turns = Math.max(target.buff.turns || 0, 2);
      numText = '-' + d + ' 사기 -25'; cls = '';
      note = st.name + ' — 다음 턴 이동 -3';
      if (target.hp <= 0) { target.alive = false; dead = true; }
    } else if (base === 'siegeShot') {
      const tkey = V3.terr(tk).key;
      const bonus = (tkey === 'wall' || tkey === 'gate' || tkey === 'inner' || tkey === 'yard' || tkey === 'village') ? (sid === 'siegeShot2' ? 1.8 : 1.6) : 1;
      const d = Math.max(6, Math.round((caster.atk * 1.2 * (st.pow || 1) - target.def * 0.4) * C.levelGapMul(caster.lv, target.lv) * bonus));
      dmgTotal = d;
      target.hp = Math.max(0, target.hp - d); target.morale = Math.max(0, target.morale - 12);
      numText = '-' + d; cls = 'crit';
      note = bonus > 1 ? st.name + '! 성벽·건물 +' + Math.round((bonus - 1) * 100) + '%' : st.name;
      if (target.hp <= 0) { target.alive = false; dead = true; }
      if (st.splash) { const n = splashOthers(d, 0.5); if (n) note += ' · 주변 적 ' + n + '명에게도 피해'; if (fx >= 1) await wait(140); }
    } else if (base === 'resupply') {
      const amt = Math.round(target.maxHp * (st.pow || 0.25) + caster.int * 0.5);
      const before = target.hp;
      target.hp = Math.min(target.maxHp, target.hp + amt);
      healInfo = target.hp - before;
      let extra = 0;
      if (st.splash) {
        alive(caster.side).filter(function (a) { return a.uid !== target.uid && dist(a, target) <= 1; }).forEach(function (a) {
          const b2 = a.hp; a.hp = Math.min(a.maxHp, a.hp + Math.round(amt * 0.6)); extra += (a.hp - b2);
        });
      }
      numText = '+' + healInfo + (extra ? ' (' + '+' + extra + ')' : ''); cls = 'heal'; note = st.name + (st.splash ? ' — 주변 아군까지' : '');
    } else if (base === 'atkUp') {
      const pct = st.tier >= 2 ? 45 : 25;
      [caster].concat(alive(caster.side).filter(function (a) { return a.uid !== caster.uid && dist(a, caster) <= 1; })).forEach(function (a) {
        a.buff = a.buff || {}; a.buff.atk = st.tier >= 2 ? 2 : 1; a.buff.turns = Math.max(a.buff.turns || 0, 2);
      });
      numText = '공격 +' + pct + '%'; cls = 'heal'; note = '자신과 인접 아군 2턴';
    } else if (base === 'defUp') {
      const pct = st.tier >= 2 ? 50 : 25;
      let targets = [caster].concat(alive(caster.side).filter(function (a) { return a.uid !== caster.uid && dist(a, caster) <= 1; }));
      if (st.tier >= 3 && target && target.uid !== caster.uid) targets = [target].concat(alive(caster.side).filter(function (a) { return a.uid !== target.uid && dist(a, target) <= 1; }));
      targets.forEach(function (a) {
        a.buff = a.buff || {}; a.buff.def = st.tier >= 2 ? 2 : 1; a.buff.turns = Math.max(a.buff.turns || 0, 2);
        if (st.tier >= 3) a.buff.guard = 0.85;
      });
      numText = '방어 +' + pct + '%' + (st.tier >= 3 ? ' · 피해 -15%' : ''); cls = 'heal'; note = st.tier >= 3 ? '대상과 인접 아군 2턴' : '자신과 인접 아군 2턴';
    } else if (base === 'moveUp') {
      target.buff = target.buff || {}; target.buff.move = st.tier >= 2 ? 2 : 1; target.buff.turns = Math.max(target.buff.turns || 0, 2);
      if (st.tier >= 2) target.morale = Math.min(100, target.morale + 10);
      numText = '이동 +' + (st.tier >= 2 ? 2 : 1) + (st.tier >= 2 ? ' 사기 +10' : ''); cls = 'heal'; note = st.name + ' · 2턴';
    } else if (base === 'charge') {
      caster.buff = caster.buff || {}; caster.buff.charge = st.tier >= 2 ? 2 : 1;
      // v4.2 — 1차(돌격 질주)도 지속 턴(turns)을 설정해야 다음 공격에 위력 +50%가 적용된다
      caster.buff.turns = Math.max(caster.buff.turns || 0, st.tier >= 2 ? 3 : 2);
      if (st.tier >= 2) { caster.buff.rage = 1; caster.buff.rageOnce = 1; caster.buff.focus = Math.max(caster.buff.focus || 0, 1); }
      numText = st.tier >= 2 ? '폭풍 돌격 준비' : '돌격 준비'; cls = 'heal'; note = st.tier >= 2 ? '다음 공격 +128% · 회심 +35%' : '다음 공격 +50%';
    } else if (base === 'powder') {
      caster.buff = caster.buff || {}; caster.buff.powder = 1; caster.buff.turns = Math.max(caster.buff.turns || 0, 2);
      numText = '화약 증강'; cls = 'heal'; note = '다음 공격 +45% · 사거리 +1';
    } else if (base === 'focus') {
      caster.buff = caster.buff || {}; caster.buff.focus = st.tier >= 2 ? 2 : 1; caster.buff.turns = Math.max(caster.buff.turns || 0, st.tier >= 2 ? 3 : 2);
      if (st.tier >= 2) {
        caster.buff.rage = 1;
        const b2 = caster.hp; caster.hp = Math.min(caster.maxHp, caster.hp + Math.round(caster.maxHp * 0.15)); healInfo = caster.hp - b2;
      }
      numText = (st.tier >= 2 ? '회심 +80% · 공격 +20%' : '회심 +35%') + (healInfo ? ' · +' + healInfo : ''); cls = 'heal'; note = st.name + ' · ' + (st.tier >= 2 ? 3 : 2) + '턴';
    } else if (base === 'breathe') {
      const before = caster.hp;
      caster.hp = Math.min(caster.maxHp, caster.hp + Math.round(caster.maxHp * 0.3));
      caster.mp = Math.min(caster.maxMp, caster.mp + 20);
      healInfo = caster.hp - before;
      numText = '+' + healInfo + ' MP +20'; cls = 'heal'; note = '기합 회복';
    } else if (base === 'moraleUp') {
      const rng = st.tier >= 2 ? 3 : 2, add = st.tier >= 2 ? 45 : 30;
      [caster].concat(alive(caster.side).filter(function (a) { return a.uid !== caster.uid && dist(a, caster) <= rng; })).forEach(function (a) { a.morale = Math.min(100, a.morale + add); });
      numText = '사기 +' + add; cls = 'heal'; note = st.tier >= 2 ? '자신과 3칸 안 아군' : '자신과 인접 아군';
    } else if (base === 'forcedMarch') {
      target.acted = false; target.buff = target.buff || {}; target.buff.move = 1; target.buff.turns = Math.max(target.buff.turns || 0, 2);
      numText = '재행동!'; cls = 'heal'; note = '강행군 — 이미 행동한 아군이 다시 움직인다 (이동 +1)';
    } else if (base === 'defRepair') {
      const big = st.tier >= 3;
      const targets = big ? [target].concat(alive(caster.side).filter(function (a) { return a.uid !== target.uid && dist(a, target) <= 1; })) : [target];
      let tot = 0;
      targets.forEach(function (a) {
        a.buff = a.buff || {}; a.buff.def = big ? 2 : 3; a.buff.turns = Math.max(a.buff.turns || 0, 2); // v4.2 — 1차 방어 정비 = def:3(×1.40, 설명 +40%와 일치)
        if (big) a.buff.guard = 0.85;
        const b2 = a.hp; a.hp = Math.min(a.maxHp, a.hp + Math.round(a.maxHp * (big ? 0.2 : 0.1))); tot += (a.hp - b2);
      });
      healInfo = tot;
      numText = '+' + tot + ' 방어 +' + (big ? '50%' : '40%'); cls = 'heal'; note = big ? '대정비 — 대상과 인접 아군 2턴' : '2턴';
    } else if (base === 'confuse' || base === 'feint') {
      const isFeint = base === 'feint';
      const big = (sid === 'confuse2' || sid === 'feint2');
      const ch = C.clamp(confuseChance(caster, target) + (sid === 'confuse2' ? 0.1 : 0) - (isFeint && !big ? 0.05 : 0), 0.1, 0.95);
      confuseOk = Math.random() < ch;
      if (confuseOk) {
        if (isFeint) {
          target.confuse = Math.max(target.confuse || 0, big ? 2 : 1);
          target.morale = Math.max(0, target.morale - (big ? 40 : 25));
        } else {
          target.confuse = Math.max(target.confuse || 0, big ? 3 : 2);
        }
      }
      numText = confuseOk ? (isFeint ? st.name + ' 성공!' : '혼란!') : '저항!'; cls = confuseOk ? 'crit' : '';
      note = '성공 확률 ' + Math.round(ch * 100) + '%';
    }
    // 연출: 전체=컷씬 / 단순=캔버스 효과
    if (cut) {
      el('cs-att').innerHTML = spriteOfUnit(caster, caster.side === 'ally' ? 'ally' : 'enemy', false, 0, false);
      el('cs-def').innerHTML = spriteOfUnit(target, target.side === 'ally' ? 'ally' : 'enemy', false, 0, true);
      el('cs-att-name').textContent = caster.name;
      el('cs-def-name').textContent = target.name;
      el('cs-tag').textContent = st.name + ' · ' + B.title + ' · 제 ' + B.turn + '턴';
      el('cs-card-att').innerHTML = csCardHTML(caster, 'att', terrAt(caster.x, caster.y).def);
      el('cs-card-def').innerHTML = csCardHTML(target, 'def', terrAt(target.x, target.y).def);
      el('cs-hint').textContent = opts.auto ? '자동 진행 중…' : '화면을 눌러 계속';
      openCs();
      await wait(360);
      el('cs-scene').classList.add('magic');
      C.sfx(st.target === 'enemy' ? 'whoosh' : 'heal');
      { const csp = el('cs-att').querySelector('.spr'); if (csp) setSprFrame(csp, 5); }
      await wait(240);
      { const csp = el('cs-att').querySelector('.spr'); if (csp) setSprFrame(csp, 6); }
      csFloat('def', numText, cls);
      if (st.target === 'enemy') C.sfx('hit');
      csShake();
      csUpdate('def', target);
      if (dead) { el('cs-def').classList.add('dead'); csStamp('def', '격파!'); }
      else csStamp('def', label + (note ? ' — ' + note : ''));
    } else if (fx >= 1) {
      spawnStratVfx(st, target.px, target.py);
      C.sfx(st.target === 'enemy' ? 'whoosh' : 'heal');
      addFloat(target, numText, cls === 'crit' ? '#ffd76a' : (cls === 'heal' ? '#8fe3ac' : '#e8e2d0'), cls === 'crit');
      if (dead) { addFloatAt(target.px, target.py - TILE * 0.95, '격파!', '#ff9a7a', true); addBurst(target.px, target.py, ['#ffd27a', '#ff7a5a', '#ffffff'], 18, 42, 0.6); }
      if (note) blog(caster.name + ' — ' + st.name + ': ' + note);
      if (fx >= 2) shake(3);
      await wait(220);
    }
    // 경험치: 책략 사용 +10, 적 격파 시 차등
    let expInfo = null;
    if (caster.side === 'ally') {
      const gain = C.STRAT_EXP + (dead && isEnemyDmg ? C.defeatExp(caster.lv, target.lv) : 0);
      expInfo = grantExp(caster, gain);
      if (cut) { csUpdateExp('att', caster); csUpdate('att', caster); }
      if (fx >= 1 && expInfo && expInfo.amt) addFloatAt(caster.px + TILE * 0.18, caster.py - TILE * 0.78, 'EXP +' + expInfo.amt, '#9fe8ff', false);
    }
    if (cut) {
      await wait(320);
      if (expInfo && expInfo.ups && expInfo.ups.length) { csStamp('att', 'LEVEL UP!  Lv ' + caster.lv); C.sfx('levelup'); }
      await waitCsClose(opts.auto ? 1050 : 1600); closeCs();
    } else if (fx >= 1 && expInfo && expInfo.ups && expInfo.ups.length) {
      C.sfx('levelup'); addFloatAt(caster.px, caster.py - TILE * 1.05, 'LEVEL UP! Lv ' + caster.lv, '#ffe27a', true); await wait(220);
    } else if (expInfo && expInfo.ups && expInfo.ups.length) C.sfx('levelup');
    if (expInfo && expInfo.ups && expInfo.ups.length) announceLearn(caster, expInfo);
    if (dead) alive(target.side).forEach(function (u) { u.morale = Math.max(0, u.morale - 5); });
    return { dead: dead, heal: healInfo, confuseOk: confuseOk, dmg: dmgTotal, exp: expInfo };
  }

  // ---------- 전투 중 아이템 (장수가 직접 든 도구만) ----------
  function unitTools(u) {
    if (u.side !== 'ally' || !u.rt) return [];
    return C.toolList(u.rt.id);
  }
  async function useItemInBattle(u, itemId) {
    const it = YG.ITEMS[itemId];
    if (!it || u.side !== 'ally' || C.toolCount(u.rt.id, itemId) < 1) return false;
    C.removeTool(u.rt.id, itemId, 1);
    let text = '';
    if (it.heal) { const b = u.hp; u.hp = Math.min(u.maxHp, u.hp + it.heal); text = '병력 +' + (u.hp - b); }
    if (it.mp) { const b = u.mp; u.mp = Math.min(u.maxMp, u.mp + it.mp); text += (text ? ' ' : '') + 'MP +' + (u.mp - b); }
    if (it.morale) { const b = u.morale; u.morale = Math.min(100, u.morale + it.morale); text += (text ? ' ' : '') + '사기 +' + (u.morale - b); }
    C.sfx('heal');
    toast(u.name + ' — ' + it.name + ': ' + text);
    blog(u.name + '이(가) ' + it.name + '을(를) 사용했다 — ' + text);
    if (B.fx >= 1) { addFloat(u, text, '#8fe3ac', false); addBurst(u.px, u.py, ['#c8ffd8', '#ffffff'], 10, 26, 0.5); }
    return true;
  }
  Battle.useItemInBattle = useItemInBattle;

  // ---------- 일기토 (v4.0: 실시간 HP 체력바 엔진 + 명대사·라이벌 컷인) ----------
  function roundP(diff) { return C.clamp(0.5 + diff * 0.009, 0.22, 0.78); }
  function duelWinProb(ua, ub) { const p = roundP(ua.war - ub.war); return p * p * (3 - 2 * p); }
  Battle.duelWinProb = duelWinProb;
  const DUEL_HP = 100;          // 일기토 체력 기준값 (양측 100/100에서 시작)
  const DUEL_MAX_ROUNDS = 7;    // 7합 안에 반드시 결착
  Battle.DUEL_HP = DUEL_HP;
  Battle.DUEL_MAX_ROUNDS = DUEL_MAX_ROUNDS;

  // 합마다 벌어지는 전개별 서술 텍스트 ( {att} = 치는 쪽, {def} = 맞는 쪽 )
  const DUEL_ROUND_TEXT = {
    hit: ['{att}의 일격이 {def}의 어깨를 스친다!', '{att}의 칼날이 {def}의 갑옷을 긁고 지나간다!', '{att}, 파고들어 {def}를 몰아붙인다!', '{att}의 창끝이 번뜩이며 {def}의 품을 파고든다!'],
    heavy: ['{att}의 강타! {def}의 자세가 크게 무너진다!', '묵직한 일격! {def}의 말이 비틀거린다!', '{att}의 강타가 {def}의 방패를 박살 낸다!', '무거운 칼끝이 {def}를 정통으로 내리친다!'],
    crit: ['회심의 일격! {att}의 칼날이 {def}의 급소를 꿰뚫는다!', '{att}, 빛보다 빠른 회심의 한 방! {def}가 비명을 지른다!', '한 점의 빈틈을 놓치지 않았다! {att}의 회심일격!', '{att}의 일격이 {def}의 갑옷째 갈라 버린다!'],
    dodge: ['{def}, {att}의 일격을 가볍게 흘려보낸다!', '{def}가 몸을 낮춰 {att}의 칼을 피한다!', '{def}, 말고삐를 당겨 {att}의 창을 막아 낸다!', '{att}의 일격이 허공을 가른다 — {def}의 빗나간 회피!'],
    clash: ['두 무기가 정면으로 맞부딪혀 불꽃이 튄다! 팽팽한 교착!', '칼과 창이 맞물려 서로 밀어낸다! 양쪽 모두 상처를 입는다!', '합을 주고받다 무기가 부딪힌다! 교착 상태!'],
    finish: ['{att}의 일격에 {def}가 말에서 굴러떨어진다!', '{def}가 무기를 놓친다! {att}의 승리다!', '{att}의 칼이 {def}의 목전에서 멈춘다 — 승부는 났다!']
  };

  function duelPick(arr, rng) { if (!arr || !arr.length) return ''; return arr[Math.floor((rng || Math.random)() * arr.length)]; }
  function duelRandInt(a, b, rng) { const r = (rng || Math.random)(); return a + Math.floor(r * (b - a + 1)); }

  // 유닛이 쓰는 대사 풀 분류 — named: 전용 대사 보유 / generic: bandit · pirate · tribal · soldier · captain · officer
  function duelVoiceOf(u) {
    const L = YG.DUEL_LINES || { named: {}, generic: {} };
    if (u && u.officerId) {
      if (L.named && L.named[u.officerId]) return { kind: 'named', id: u.officerId };
      const o = OFF[u.officerId];
      if (o && o.generic) {
        const t = o.type;
        return { kind: 'generic', cat: (t === 'pirate' || t === 'tribal' || t === 'bandit') ? t : 'officer' };
      }
      return { kind: 'generic', cat: 'officer' };
    }
    const t = u && u.type;
    if (t === 'bandit' || t === 'pirate' || t === 'tribal') return { kind: 'generic', cat: t };
    if (u && u.name && u.name.indexOf('대장') >= 0) return { kind: 'generic', cat: 'captain' };
    return { kind: 'generic', cat: 'soldier' };
  }
  Battle.duelVoiceOf = duelVoiceOf;

  function duelRivalPair(ua, ub) {
    if (!ua || !ub || !ua.officerId || !ub.officerId) return null;
    const R = YG.DUEL_RIVALS || [];
    for (let i = 0; i < R.length; i++) {
      const p = R[i].pair;
      if ((p[0] === ua.officerId && p[1] === ub.officerId) || (p[0] === ub.officerId && p[1] === ua.officerId)) return R[i];
    }
    return null;
  }
  Battle.duelRivalPair = duelRivalPair;

  // 상황별 대사 한 마디: sit = open | crit | win | lose | clash
  function duelQuote(u, sit, rival, rng) {
    const L = YG.DUEL_LINES || { named: {}, generic: {} };
    const v = duelVoiceOf(u);
    const id = u && u.officerId;
    if (rival && v.kind === 'named') {
      if (sit === 'open' && rival.open && rival.open[id]) return rival.open[id];
      if (sit === 'clash' && rival.clash && rival.clash[id] && rival.clash[id].length) return duelPick(rival.clash[id], rng);
    }
    let pool = null;
    if (v.kind === 'named') pool = L.named[v.id] && L.named[v.id][sit];
    if (!pool) pool = L.generic[v.cat] && L.generic[v.cat][sit];
    if (!pool) pool = L.generic.officer && L.generic.officer[sit];
    return duelPick(pool || [], rng);
  }
  Battle.duelQuote = duelQuote;

  // 개전 두 마디(도전자 → 상대 응수) — 연출·테스트 공용
  function duelOpeningLines(ua, ub, challengerSide, rng) {
    const rival = duelRivalPair(ua, ub);
    const first = challengerSide === 'ally' ? ua : ub;
    const second = challengerSide === 'ally' ? ub : ua;
    return {
      rival: !!rival,
      first: { side: challengerSide, text: duelQuote(first, 'open', rival, rng) },
      second: { side: challengerSide === 'ally' ? 'enemy' : 'ally', text: duelQuote(second, 'open', rival, rng) }
    };
  }
  Battle.duelOpeningLines = duelOpeningLines;
  Battle.riderInfo = riderInfo;
  Battle.duelRiderHTML = duelRiderHTML;

  // 실시간 HP 일기토 시뮬레이션 — 합마다 HP가 깎이고 0이 되면 즉시 결착, 7합이 지나면 남은 HP가 많은 쪽 승리
  function simulateDuel(ua, ub, rng) {
    rng = rng || Math.random;
    const p = roundP(ua.war - ub.war);
    const prob = p * p * (3 - 2 * p);
    const rival = duelRivalPair(ua, ub);
    const nameOf = { ally: ua.name, enemy: ub.name };
    let hpA = DUEL_HP, hpB = DUEL_HP;
    const rounds = [];
    let ended = false;
    for (let i = 0; i < DUEL_MAX_ROUNDS; i++) {
      let kind = 'hit', actor = null, toA = 0, toB = 0;
      const roll = rng();
      if (roll < 0.06) {
        kind = 'clash'; actor = 'both';
        toA = duelRandInt(6, 12, rng); toB = duelRandInt(6, 12, rng);
      } else {
        const allyAttacks = rng() < p;
        actor = allyAttacks ? 'ally' : 'enemy';
        const warAtt = allyAttacks ? ua.war : ub.war, warDef = allyAttacks ? ub.war : ua.war;
        // 약자가 회심을 터뜨릴 확률 +8% — 회심 한 방으로 역전할 여지를 남긴다
        const underdog = warAtt < warDef;
        const critP = 0.11 + (underdog ? 0.08 : 0);
        const x = rng();
        let dmg = 0;
        if (x < 0.07) kind = 'dodge';
        else if (x < 0.07 + critP) { kind = 'crit'; dmg = Math.round(duelRandInt(55, 70, rng) * (underdog ? 1.1 : 1)); }
        else if (x < 0.07 + critP + 0.22) { kind = 'heavy'; dmg = duelRandInt(40, 52, rng); }
        else { kind = 'hit'; dmg = duelRandInt(24, 38, rng); }
        if (allyAttacks) toB = dmg; else toA = dmg;
      }
      hpA = Math.max(0, hpA - toA); hpB = Math.max(0, hpB - toB);
      const att = actor === 'ally' ? 'ally' : (actor === 'enemy' ? 'enemy' : null);
      const other = att === 'ally' ? 'enemy' : 'ally';
      const ko = hpA <= 0 || hpB <= 0;
      let text;
      if (kind === 'clash') text = duelPick(DUEL_ROUND_TEXT.clash, rng);
      else if (ko) text = duelPick(DUEL_ROUND_TEXT.finish, rng).split('{att}').join(nameOf[att]).split('{def}').join(nameOf[other]);
      else {
        let q = '';
        if (rival && rng() < 0.5) {
          const sp = (kind === 'dodge') ? other : att;
          q = duelQuote(sp === 'ally' ? ua : ub, 'clash', rival, rng);
        }
        text = q || duelPick(DUEL_ROUND_TEXT[kind], rng).split('{att}').join(nameOf[att]).split('{def}').join(nameOf[other]);
      }
      rounds.push({ no: i + 1, actor: actor, kind: kind, toA: toA, toB: toB, hpA: hpA, hpB: hpB, ko: ko, text: text });
      if (ko) { ended = true; break; }
    }
    let winner;
    if (hpA <= 0 && hpB <= 0) winner = hpA >= hpB ? 'ally' : 'enemy';
    else if (hpB <= 0) winner = 'ally';
    else if (hpA <= 0) winner = 'enemy';
    else if (hpA !== hpB) winner = hpA > hpB ? 'ally' : 'enemy';
    else winner = rng() < p ? 'ally' : 'enemy';
    return { winner: winner, rounds: rounds, prob: prob, roundP: p, hpA: hpA, hpB: hpB, maxHp: DUEL_HP, ko: ended, rival: rival };
  }
  Battle.simulateDuel = simulateDuel;

  let duelCloseResolve = null, duelAutoTimer = null;
  function openDuel() { el('ov-duel').classList.add('on'); }
  function closeDuel() {
    if (duelAutoTimer) { clearTimeout(duelAutoTimer); duelAutoTimer = null; }
    hideDuelCutin();
    el('ov-duel').classList.remove('on');
  }
  function waitDuelClose(autoMs) {
    return new Promise(function (resolve) {
      duelCloseResolve = resolve;
      el('ov-duel').onclick = function () { if (duelCloseResolve) { const r = duelCloseResolve; duelCloseResolve = null; r(); } };
      if (duelAutoTimer) { clearTimeout(duelAutoTimer); duelAutoTimer = null; }
      if (autoMs) duelAutoTimer = setTimeout(function () { if (duelCloseResolve) { const r = duelCloseResolve; duelCloseResolve = null; r(); } }, autoMs);
    });
  }
  function sparks(n) {
    const box = el('duel-sparks'); if (!box) return; box.innerHTML = '';
    const cnt = n || 14;
    for (let i = 0; i < cnt; i++) {
      const s = document.createElement('i');
      const ang = Math.random() * Math.PI * 2, len = 26 + Math.random() * 60;
      s.style.setProperty('--dx', Math.cos(ang) * len + 'px');
      s.style.setProperty('--dy', Math.sin(ang) * len + 'px');
      s.style.left = (50 + (Math.random() * 8 - 4)) + '%'; s.style.top = (48 + (Math.random() * 10 - 5)) + '%';
      box.appendChild(s);
    }
    setTimeout(function () { box.innerHTML = ''; }, 650);
  }

  // v4.0 — 체력바·컷인·데미지 팝업 DOM
  function duelPlateHTML(u, side) {
    const k = side === 'ally' ? 'a' : 'b';
    const cls = side === 'ally' ? 'ally' : 'enemy';
    return '<div class="dp-port">' + portraitOfUnit(u) + '</div>' +
      '<div class="dp-main">' +
        '<div class="dp-name"><b>' + C.esc(u.name) + '</b><span>무력 ' + u.war + ' · Lv ' + u.lv + ' ' + C.esc(u.cls.name) + '</span></div>' +
        '<div class="dp-hp ' + cls + ' hp-hi" id="duel-hp-' + k + '">' +
          '<i class="dp-hp-trail" id="duel-hp-' + k + '-trail"></i>' +
          '<i class="dp-hp-fill" id="duel-hp-' + k + '-fill"></i>' +
          '<span class="dp-hp-num" id="duel-hp-' + k + '-num">' + DUEL_HP + '<small>/' + DUEL_HP + '</small></span>' +
        '</div>' +
      '</div>';
  }
  function setDuelHp(side, hp) {
    const k = side === 'ally' ? 'a' : 'b';
    const fill = el('duel-hp-' + k + '-fill'), trail = el('duel-hp-' + k + '-trail'), num = el('duel-hp-' + k + '-num'), bar = el('duel-hp-' + k);
    if (!fill) return;
    const pct = C.clamp(hp / DUEL_HP * 100, 0, 100);
    fill.style.width = pct + '%';
    if (trail) trail.style.width = pct + '%';
    if (num) num.innerHTML = hp + '<small>/' + DUEL_HP + '</small>';
    if (bar) { bar.classList.remove('hp-hi', 'hp-mid', 'hp-low'); bar.classList.add(pct > 55 ? 'hp-hi' : pct > 25 ? 'hp-mid' : 'hp-low'); }
  }
  function duelPop(side, text, kind) {
    const box = el('duel-dmgs'); if (!box) return;
    const s = document.createElement('span');
    s.className = 'dmg-pop ' + (side === 'ally' ? 'p-a' : 'p-b') + (kind ? ' ' + kind : '');
    s.textContent = text;
    box.appendChild(s);
    setTimeout(function () { if (s.parentNode) s.parentNode.removeChild(s); }, 1150);
  }
  function showDuelCutin(side, u, tag, text, kind) {
    const box = el('duel-cutin'), port = el('dc-port'), tg = el('dc-tag'), ln = el('dc-line');
    if (!box) return;
    box.className = 'duel-cutin ' + (side === 'ally' ? 'from-left' : 'from-right') + (kind ? ' ' + kind : '');
    if (port) port.innerHTML = u ? portraitOfUnit(u) : '';
    if (tg) tg.textContent = tag;
    if (ln) ln.textContent = text;
    void box.offsetWidth;
    box.classList.add('on');
  }
  function hideDuelCutin() { const box = el('duel-cutin'); if (box) box.classList.remove('on'); }
  function duelFlash(kind) {
    const f = el('duel-flash'); if (!f) return;
    f.className = 'duel-flash ' + kind + ' on';
    void f.offsetWidth;
    setTimeout(function () { f.classList.remove('on'); }, 460);
  }

  async function startDuel(ally, enemy, challengerSide, simOverride) {
    const sim = simOverride || simulateDuel(ally, enemy);
    const S = C.state();
    if (YG.BGM) YG.BGM.play('duel');
    const fast = (B.fx <= 0);
    el('duel-left-plate').innerHTML = duelPlateHTML(ally, 'ally');
    el('duel-right-plate').innerHTML = duelPlateHTML(enemy, 'enemy');
    el('duel-rider-a').innerHTML = duelRiderHTML(ally, 'ally');
    el('duel-rider-b').innerHTML = duelRiderHTML(enemy, 'enemy');
    el('duel-round').textContent = '';
    el('duel-text').textContent = '';
    el('duel-text').style.visibility = 'hidden';
    const dmgs = el('duel-dmgs'); if (dmgs) dmgs.innerHTML = '';
    el('duel-result').className = 'duel-result'; el('duel-result').innerHTML = '';
    el('duel-frame').className = 'duel-frame';
    el('duel-vs').className = 'duel-vs';
    hideDuelCutin();
    openDuel();
    C.sfx('duel');
    setDuelHp('ally', DUEL_HP); setDuelHp('enemy', DUEL_HP);
    const opening = duelOpeningLines(ally, enemy, challengerSide);
    const unitOfSide = { ally: ally, enemy: enemy };
    if (!fast) {
      await wait(420);
      el('duel-vs').classList.add('gone');
      showDuelCutin(opening.first.side, unitOfSide[opening.first.side], unitOfSide[opening.first.side].name + ' · 개전', opening.first.text, 'open');
      C.sfx('duel');
      await wait(1150);
      hideDuelCutin();
      await wait(220);
      showDuelCutin(opening.second.side, unitOfSide[opening.second.side], unitOfSide[opening.second.side].name + ' · 응수', opening.second.text, 'open');
      await wait(1150);
      hideDuelCutin();
      await wait(200);
    } else {
      el('duel-vs').classList.add('gone');
      el('duel-text').style.visibility = 'visible';
      el('duel-text').textContent = opening.first.text + '  /  ' + opening.second.text;
      await wait(30);
    }
    let hpA = DUEL_HP, hpB = DUEL_HP;
    for (let i = 0; i < sim.rounds.length; i++) {
      const r = sim.rounds[i];
      const att = r.actor === 'ally' ? ally : (r.actor === 'enemy' ? enemy : null);
      el('duel-round').textContent = '제 ' + (i + 1) + '합';
      el('duel-text').textContent = r.text;
      el('duel-text').style.visibility = 'visible';
      const fa = el('duel-rider-a'), fb = el('duel-rider-b');
      if (r.kind === 'dodge') {
        if (r.actor === 'ally') { fa.classList.add('lunge-l'); fb.classList.add('evade-r'); }
        else { fb.classList.add('lunge-r'); fa.classList.add('evade-l'); }
      } else if (r.actor === 'both') {
        fa.classList.add('clash-l'); fb.classList.add('clash-r');
      } else if (r.actor === 'ally') {
        fa.classList.add('lunge-l'); fb.classList.add('hit-r');
      } else {
        fb.classList.add('lunge-r'); fa.classList.add('hit-l');
      }
      el('duel-frame').classList.remove('shake', 'shake-big'); void el('duel-frame').offsetWidth;
      el('duel-frame').classList.add(r.kind === 'crit' ? 'shake-big' : 'shake');
      // 타격 순간 — 체력바·데미지 팝업·스파크·플래시·회심 컷인을 동시에 반영한다
      if (r.kind === 'crit') {
        if (!fast) { sparks(22); duelFlash(r.actor === 'ally' ? 'white' : 'red'); }
        C.sfx('duel');
        if (!fast && att) showDuelCutin(r.actor, att, att.name + ' · 회심의 일격', duelQuote(att, 'crit', sim.rival), 'crit');
      } else if (r.kind !== 'dodge') {
        if (!fast) sparks(r.kind === 'heavy' ? 16 : 10);
        C.sfx('duel');
      }
      if (r.toA > 0) { hpA = r.hpA; setDuelHp('ally', hpA); }
      if (r.toB > 0) { hpB = r.hpB; setDuelHp('enemy', hpB); }
      if (!fast) {
        if (r.kind === 'dodge') duelPop(r.actor === 'ally' ? 'enemy' : 'ally', '막아냄!', 'dodge');
        else if (r.kind === 'clash') { if (r.toA) duelPop('ally', '-' + r.toA, 'small'); if (r.toB) duelPop('enemy', '-' + r.toB, 'small'); }
        else if (r.kind === 'crit') duelPop(r.actor === 'ally' ? 'enemy' : 'ally', '회심 -' + (r.actor === 'ally' ? r.toB : r.toA) + '!', 'crit');
        else if (r.kind === 'heavy') duelPop(r.actor === 'ally' ? 'enemy' : 'ally', '-' + (r.actor === 'ally' ? r.toB : r.toA) + ' 강타!', 'heavy');
        else duelPop(r.actor === 'ally' ? 'enemy' : 'ally', '-' + (r.actor === 'ally' ? r.toB : r.toA), 'hit');
      }
      if (!fast) {
        await wait(r.kind === 'crit' ? 1150 : 620);
        if (r.kind === 'crit') hideDuelCutin();
        await wait(r.kind === 'crit' ? 280 : 220);
      } else {
        await wait(40);
      }
      fa.className = 'duel-rider left'; fb.className = 'duel-rider right';
    }
    hpA = sim.hpA; hpB = sim.hpB;
    setDuelHp('ally', hpA); setDuelHp('enemy', hpB);
    const allyWon = sim.winner === 'ally';
    const winUnit = allyWon ? ally : enemy, loseUnit = allyWon ? enemy : ally;
    const winQuote = duelQuote(winUnit, 'win', sim.rival);
    const loseQuote = duelQuote(loseUnit, 'lose', sim.rival);
    const head = allyWon ? (ally.name + ' 승리!  ' + enemy.name + '을(를) 사로잡았다!') : (enemy.name + ' 승리!  ' + ally.name + '이(가) 사로잡혔다…');
    el('duel-result').innerHTML = '<div class="dr-head">' + C.esc(C.josaFix(head)) + '</div>' +
      '<div class="dr-hp">최종 HP — ' + C.esc(ally.name) + ' ' + hpA + '/' + DUEL_HP + ' · ' + C.esc(enemy.name) + ' ' + hpB + '/' + DUEL_HP + '</div>' +
      '<div class="dr-quote">「' + C.esc(winQuote) + '」</div>' +
      '<div class="dr-quote lose">' + C.esc(loseQuote) + '</div>';
    el('duel-result').classList.add('show', allyWon ? 'win' : 'lose');
    C.sfx(allyWon ? 'duelwin' : 'defeat');
    if (!fast) await waitDuelClose(0); else await wait(60);
    closeDuel();
    if (YG.BGM) YG.BGM.play(B && B.stage === 'siege' ? 'siege' : 'battle');   // v4.7 — 일기토 뒤에는 진행 중인 단계의 전투 BGM으로 복귀
    S.stats.duels = (S.stats.duels || 0) + 1;
    if (allyWon) {
      enemy.alive = false;
      ally.morale = Math.min(100, ally.morale + 12);
      const ex = grantExp(ally, C.defeatExp(ally.lv, enemy.lv) + 40);
      toast(ally.name + ' 일기토 승리! Lv ' + ally.lv);
      if (enemy.officerId) {
        if (!B.capturedOfficers.some(function (c) { return c.id === enemy.officerId; })) B.capturedOfficers.push({ id: enemy.officerId, byDuel: true });
        const ert = S.officers[enemy.officerId];
        if (ert && ert.status !== 'player' && ert.status !== 'tavern') ert.status = 'prisoner';
      }
      blog('일기토 — ' + ally.name + '이(가) ' + enemy.name + '을(를) 사로잡았다!');
    } else {
      ally.alive = false;
      const art = S.officers[ally.officerId];
      if (art) { art.status = 'captured'; art.capturedBy = (enemy.type || enemy.lordFac || B.enemyFaction || 'free'); art.cityId = null; art.castle = null; }
      alive('ally').forEach(function (u) { u.morale = Math.max(0, u.morale - 8); });
      toast(ally.name + '이(가) 사로잡혔다… (주점에서 몸값 지불 또는 구출 필요)');
      blog('일기토 — ' + enemy.name + '이(가) ' + ally.name + '을(를) 사로잡았다…');
    }
    return allyWon;
  }

  // ============================================================
  //  캔버스 전장 렌더링 (24×15 타일 · 카메라 · 미니맵)
  // ============================================================
  // v4.4 — 화면 방향(가로/세로)에 따른 레이아웃: 가로는 오른쪽 패널 2단, 세로는 1단
  function isLand() { return document.documentElement && document.documentElement.getAttribute('data-orient') === 'landscape'; }
  // v4.5 — 세로 뷰포트(폭 600 미만)에서 켠 가로 모드는 오른쪽 패널을 두면 전장·카드가 찌그러지므로 세로와 같은 1단 배치
  function isNarrowLand() { return isLand() && (root.innerWidth || 999) < 600; }
  function isLandPanel() { return isLand() && !isNarrowLand(); }
  function isMobileLayout() { return !!B && (B.cw < 720 || B.ch < 480); }
  // v4.3 — HUD를 피한 '보이는 영역'(safe rect)의 중심. 월드 좌표(view.cx,view.cy)는 이 지점에 그려진다.
  function hudInset() { return (B && B.hud) || { t: 0, b: 0, l: 0, r: 0 }; }
  function viewCenter() { const h = hudInset(); return [(h.l + (B.cw - h.r)) / 2, (h.t + (B.ch - h.b)) / 2]; }
  function measureHud() {
    if (!B) return;
    const stage = el('bt-stage'); if (!stage) return;
    const sr = stage.getBoundingClientRect(); if (!sr.width || !sr.height) return;
    const h = { t: 0, b: 0, l: 0, r: 0 };
    // v4.4 가로 2단: 오른쪽 정보·조작 패널 폭만큼 전장 가시 영역을 비운다
    if (isLandPanel()) {
      const mm = el('bt-mm-box'); const panelW = (mm && mm.getBoundingClientRect().width) || Math.max(220, Math.min(320, Math.round((root.innerWidth || 844) * 0.27)));
      h.r = Math.min(Math.round(panelW + 6), Math.round(B.cw * 0.62));
      B.hud = h; return;
    }
    const scr = el('screen-battle');
    const collapsedB = !!(scr && scr.classList.contains('bar-bottom-collapsed'));
    const act = el('bt-actions'), dock = el('bt-botdock');
    if (collapsedB && dock && !dock.hidden) { const dr = dock.getBoundingClientRect(); if (dr.height > 0) h.b = Math.max(0, Math.round(sr.bottom - dr.top + 4)); }
    else if (act) { const ar = act.getBoundingClientRect(); if (ar.height > 0) h.b = Math.max(0, Math.round(sr.bottom - ar.top + 4)); }
    if (isMobileLayout()) {
      const mm = el('bt-mm-box');
      if (mm && !mm.classList.contains('hud-hide')) { const mr = mm.getBoundingClientRect(); if (mr.height > 0) h.t = Math.max(0, Math.round(mr.bottom - sr.top + 12)); }
    }
    B.hud = h;
  }
  function computeCamera() {
    const h = hudInset();
    const fit = Math.max(0.05, Math.min((B.cw - h.l - h.r) / (W * TILE), (B.ch - h.t - h.b) / (H * TILE)));
    const cam = B.cam; cam.fit = fit; cam.minZoom = fit * 0.985; cam.maxZoom = Math.max(fit * 2.8, 1.45);
  }
  function clampCam() {
    const cam = B.cam, c = viewCenter(), z = cam.zoom;
    const mapW = W * TILE, mapH = H * TILE;
    const lw = c[0] / z, rw = (B.cw - c[0]) / z, th = c[1] / z, bh = (B.ch - c[1]) / z;
    if (lw + rw >= mapW) cam.cx = mapW / 2; else cam.cx = clamp(cam.cx, lw, mapW - rw);
    if (th + bh >= mapH) cam.cy = mapH / 2; else cam.cy = clamp(cam.cy, th, mapH - bh);
  }
  function snapView() { B.view.cx = B.cam.cx; B.view.cy = B.cam.cy; B.view.zoom = B.cam.zoom; }
  function mobileZoom() {
    const c = B.cam, h = hudInset();
    const fitH = Math.max(0.1, (B.ch - h.t - h.b) / (H * TILE));
    const fitW = Math.max(0.1, (B.cw - h.l - h.r) / (W * TILE));
    let z;
    if (isLandPanel()) z = clamp(Math.min(c.fit * 2.6, fitH * 2.0, fitW * 2.0), c.fit, c.maxZoom);
    else { const lo = Math.min(c.fit * 2.05, fitH); z = clamp(Math.min(c.fit * 3.1, fitH), lo, c.maxZoom); }
    B._mz = z;   // 모바일 기본(자동) 배율 기억 — HUD 높이가 바뀌면 이 값이면 자동으로 다시 맞춘다
    return z;
  }
  function syncCameraFit() {
    if (!B || !B.cw) return;
    const prevFit = B.cam.fit;
    computeCamera();
    if (!isMobileLayout()) { if (Math.abs(B.cam.zoom - prevFit) < 0.002) B.cam.zoom = B.cam.fit; }
    else if (B._mz != null && Math.abs(B.cam.zoom - B._mz) < 0.004) B.cam.zoom = mobileZoom();
    else if (B.cam.zoom < B.cam.minZoom) B.cam.zoom = B.cam.minZoom;
    B.cam.zoom = clamp(B.cam.zoom, B.cam.minZoom, B.cam.maxZoom);
    clampCam();
  }
  function resetCamera() {
    if (!B) return;
    measureHud();
    computeCamera();
    if (isMobileLayout()) {
      // v4.8 — 선봉 전초 배치에 맞춰 시작 카메라를 아군 선봉(중심)에서 적 방향으로 1.6칸 앞에 맞춘다 (아군 부대가 화면 끝에 걸리지 않게)
      B.cam.zoom = mobileZoom();
      const al = alive('ally'), en = alive('enemy');
      let cx, cy;
      if (al.length) {
        cx = al.reduce(function (s, u) { return s + u.x; }, 0) / al.length;
        cy = al.reduce(function (s, u) { return s + u.y; }, 0) / al.length;
        if (en.length) {
          const ex = en.reduce(function (s, u) { return s + u.x; }, 0) / en.length, ey = en.reduce(function (s, u) { return s + u.y; }, 0) / en.length;
          const dx = ex - cx, dy = ey - cy, len = Math.hypot(dx, dy) || 1;
          cx += dx / len * 1.6; cy += dy / len * 1.6;
        }
      } else { const hq = B.hqAlly; cx = hq ? hq.x + 2.2 : 4.4; cy = hq ? hq.y : 7; }
      B.cam.cx = cx * TILE; B.cam.cy = cy * TILE;
    }
    else { B.cam.zoom = B.cam.fit; B.cam.cx = W * TILE / 2; B.cam.cy = H * TILE / 2; }  // 데스크톱은 전장 전체가 한눈에(양 진영 모두 보이게)
    clampCam(); snapView();
  }
  // v4.9 — 전장 '전체' 버튼: 24×15 전장 전체가 여백 최소로 한 화면에 다 들어오도록 핏 배율로 맞춘다(모바일 포함)
  //   · 핏 = min((가시 폭)/(24×TILE), (가시 높이)/(15×TILE)) — HUD(미니맵·행동 바·오른쪽 패널)를 피한 안전 영역 기준
  //   · 이전에는 모바일에서 resetCamera()가 선봉 확대(mobileZoom)로 돌아가 전체가 안 들어왔다
  function fitWholeField() {
    if (!B) return;
    measureHud(); computeCamera();
    B.cam.zoom = B.cam.fit;
    B.cam.cx = W * TILE / 2; B.cam.cy = H * TILE / 2;
    clampCam(); snapView(); renderMinimap();
    if (B.ready) { try { updateCardFlip(B.sel ? unitByUid(B.sel) : (B.inspect ? unitByUid(B.inspect) : null)); } catch (e) { } }
  }
  Battle.fitWholeField = fitWholeField;
  Battle.refit = function () {
    if (!B) return;
    try { resizeStage(); resetCamera(); renderMinimap(); if (B.ready) { updateCardFlip && null; } } catch (e) { }
  };
  function resizeStage() {
    if (!B) return;
    const stage = el('bt-stage'), canvas = el('bt-canvas'); if (!stage || !canvas) return;
    const r = stage.getBoundingClientRect();
    B.cw = Math.max(1, Math.round(r.width || root.innerWidth || 800)); B.ch = Math.max(1, Math.round(r.height || root.innerHeight || 600));
    B.dpr = Math.min(2, root.devicePixelRatio || 1);
    canvas.width = Math.round(B.cw * B.dpr); canvas.height = Math.round(B.ch * B.dpr);
    canvas.style.width = B.cw + 'px'; canvas.style.height = B.ch + 'px';
    measureHud();
    computeCamera();
    B.cam.zoom = clamp(B.cam.zoom, B.cam.minZoom, B.cam.maxZoom);
    clampCam(); snapView();
    renderMinimap();
    if (B.ready) updateCardFlip(B.sel ? unitByUid(B.sel) : (B.inspect ? unitByUid(B.inspect) : null));
  }

  // ============================================================
  //  v3.9 — 전투 상·하단 바 접기/펼치기 (localStorage에 기억)
  //   · 상단 바(#bt-top)를 접으면 머리말이 한 줄 칩(▼ 상단)만 남는 얇은 띠가 되어 전장이 넓어진다.
  //   · 하단 바(#bt-actions)를 접으면 화면 아래에 ▲ 하단 칩(아군 턴이면 턴 종료 칩까지)만 남는다.
  //   · 접은 상태에서 이동을 마쳐 행동 메뉴(공격·책략·대기…)가 필요해지면 하단 바를 잠시 자동으로 펼치고,
  //     행동이 끝나면 다시 접어 둔다. (그 상태에서 닫기 버튼을 직접 누르면 그 행동 동안은 억제)
  // ============================================================
  const BAR_KEY = 'yg_bt_bars_v1';
  let barPref = null;
  let autoSuppress = false;
  function loadBarPref() {
    if (barPref) return barPref;
    barPref = { top: false, bottom: false };
    try { const raw = root.localStorage && root.localStorage.getItem(BAR_KEY); if (raw) { const j = JSON.parse(raw); barPref.top = !!j.top; barPref.bottom = !!j.bottom; } } catch (e) { }
    return barPref;
  }
  function saveBarPref() { try { root.localStorage && root.localStorage.setItem(BAR_KEY, JSON.stringify(barPref)); } catch (e) { } }
  function bottomNeedsMenu() {
    if (!B || B.ended || B.busy || B.phase !== 'ally') return false;
    return B.mode === 'moved' || B.mode === 'attack' || B.mode === 'duel' || B.mode === 'strategy' || B.mode === 'strategyTarget' || B.mode === 'item';
  }
  function applyBars() {
    const pref = loadBarPref();
    const screen = el('screen-battle'), topEl = el('bt-top'), actEl = el('bt-actions'), dock = el('bt-botdock');
    if (!topEl) return;
    const need = bottomNeedsMenu();
    if (!need) autoSuppress = false;
    const autoBottom = pref.bottom && need && !autoSuppress;
    const bottomCollapsed = pref.bottom && !autoBottom;
    topEl.classList.toggle('collapsed', pref.top);
    const tc = el('bt-top-collapse'); if (tc) tc.setAttribute('aria-expanded', pref.top ? 'false' : 'true');
    const tu = el('bt-top-unfold'); if (tu) tu.setAttribute('aria-expanded', pref.top ? 'false' : 'true');
    if (screen) { screen.classList.toggle('bar-top-collapsed', pref.top); screen.classList.toggle('bar-bottom-collapsed', bottomCollapsed); }
    if (actEl) actEl.style.display = bottomCollapsed ? 'none' : '';
    if (dock) dock.hidden = !bottomCollapsed;
    const et = el('bt-bottom-endturn');
    if (et) et.hidden = !(bottomCollapsed && B && B.phase === 'ally' && !B.busy && !B.ended);
  }
  function setBarCollapsed(which, collapsed) {
    const pref = loadBarPref();
    const c = !!collapsed;
    let changed = false;
    if (which === 'top' && pref.top !== c) { pref.top = c; changed = true; }
    if (which === 'bottom') {
      if (c && bottomNeedsMenu()) autoSuppress = true;   // 액션 메뉴가 필요한 순간에 직접 접은 경우, 이번 행동 동안은 자동 펼침을 막는다
      if (pref.bottom !== c) { pref.bottom = c; changed = true; }
    }
    if (changed) { saveBarPref(); try { C.sfx('click'); } catch (e) { } }
    applyBars();
    if (B && B.cw && YG.UI && YG.UI.currentScreen && YG.UI.currentScreen() === 'battle') resizeStage();
    return pref;
  }
  function barStateNow() {
    const pref = loadBarPref();
    const topEl = el('bt-top'), dock = el('bt-botdock'), actEl = el('bt-actions');
    const need = bottomNeedsMenu();
    const autoBottom = pref.bottom && need && !autoSuppress;
    return {
      top: pref.top, bottom: pref.bottom, needMenu: need, autoBottom: autoBottom, autoSuppress: autoSuppress,
      topCollapsed: !!(topEl && topEl.classList.contains('collapsed')),
      bottomCollapsed: !!(actEl && actEl.style.display === 'none'),
      dockHidden: !!(dock && dock.hidden)
    };
  }
  Battle.setBarCollapsed = function (which, collapsed) { return setBarCollapsed(which, collapsed); };
  Battle.barState = function () { return barStateNow(); };
  function worldToScreen(wx, wy) { const v = B.view, c = viewCenter(); return [(wx - v.cx) * v.zoom + c[0], (wy - v.cy) * v.zoom + c[1]]; }
  function screenToWorld(sx, sy) { const v = B.view, c = viewCenter(); return [(sx - c[0]) / v.zoom + v.cx, (sy - c[1]) / v.zoom + v.cy]; }
  function screenToTile(sx, sy) { const w = screenToWorld(sx, sy); return { x: Math.floor(w[0] / TILE), y: Math.floor(w[1] / TILE) }; }
  function tileToClient(tx, ty) {
    const s = worldToScreen((tx + 0.5) * TILE, (ty + 0.5) * TILE);
    const r = el('bt-canvas').getBoundingClientRect();
    return [r.left + s[0], r.top + s[1]];
  }
  Battle.tileToClient = tileToClient;
  function panToUnit(u) {
    if (!u || !B) return;
    const mob = isMobileLayout();
    if (!mob) return; // 데스크톱(전체 보기)은 카메라 고정
    B.cam.cx = u.px; B.cam.cy = u.py - TILE * 0.25; clampCam(); renderMinimap();
  }
  function zoomAt(sx, sy, newZoom) {
    const cam = B.cam; newZoom = clamp(newZoom, cam.minZoom, cam.maxZoom);
    const w = screenToWorld(sx, sy);
    cam.zoom = newZoom;
    const c = viewCenter();
    cam.cx = w[0] - (sx - c[0]) / cam.zoom;
    cam.cy = w[1] - (sy - c[1]) / cam.zoom;
    clampCam(); renderMinimap();
  }

  function updateUnitAnims(now) {
    for (let i = 0; i < B.units.length; i++) {
      const u = B.units[i], a = u.anim;
      if (!a) { u.px = (u.x + 0.5) * TILE; u.py = (u.y + 0.5) * TILE; u.offX = 0; u.offY = 0; continue; }
      if (a.type === 'move') {
        const n = a.path.length - 1, total = n * a.seg, tt = now - a.start;
        if (tt >= total) { const last = a.path[n]; u.px = (last.x + 0.5) * TILE; u.py = (last.y + 0.5) * TILE; u.anim = null; }
        else {
          const i2 = clamp(Math.floor(tt / a.seg), 0, Math.max(0, n - 1)), f = clamp((tt - i2 * a.seg) / a.seg, 0, 1);
          const p0 = a.path[i2], p1 = a.path[i2 + 1];
          u.px = ((p0.x + (p1.x - p0.x) * f) + 0.5) * TILE;
          u.py = ((p0.y + (p1.y - p0.y) * f) + 0.5) * TILE;
        }
      } else if (a.type === 'attack') {
        const p = (now - a.start) / a.dur;
        if (p >= 1) { u.anim = null; u.offX = 0; u.offY = 0; }
        else { const s = Math.sin(clamp(p, 0, 1) * Math.PI); u.offX = s * a.range * a.dx; u.offY = s * a.range * a.dy; }
      } else if (a.type === 'flash') { if (now - a.start > a.dur) u.anim = null; }
    }
  }

  // ============================================================
  //  v4.2 — 계절·시간대 색보정 + 먼지·안개 오버레이 (SVG/Canvas만 사용, 전투마다 분위기 차별화)
  // ============================================================
  const ATMO = {
    spring: { tint: 'rgba(110,205,125,0.19)', wash: 'rgba(255,225,235,0.07)', fog: 'rgba(226,244,226,', dust: 'rgba(255,238,210,' },
    summer: { tint: 'rgba(30,120,95,0.16)',  wash: 'rgba(255,248,205,0.09)', fog: 'rgba(214,242,232,', dust: 'rgba(246,255,214,' },
    autumn: { tint: 'rgba(240,140,45,0.25)', wash: 'rgba(255,170,80,0.13)',  fog: 'rgba(250,222,176,', dust: 'rgba(255,205,130,' },
    winter: { tint: 'rgba(120,165,225,0.27)', wash: 'rgba(205,228,255,0.13)', fog: 'rgba(226,238,252,', dust: 'rgba(242,250,255,' }
  };
  function seasonKey() { const S = C.state(); const sea = C.seasonOf(S ? S.month : 1); return (sea && sea.id) || 'summer'; }
  function drawAtmosphere(ctx, now) {
    const A = ATMO[seasonKey()] || ATMO.summer; const wk = weatherNow().key;
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    ctx.fillStyle = A.tint; ctx.fillRect(0, 0, W * TILE, H * TILE);
    // 시간대 보정: 홀수 턴=아침 푸른 빛(오른쪽 아래로부터), 짝수 턴=저녁 황금 빛(왼쪽 위로부터)
    const eve = (B.turn % 2 === 0);
    const lg = ctx.createLinearGradient(eve ? 0 : W * TILE, eve ? 0 : H * TILE, eve ? W * TILE : 0, eve ? H * TILE : 0);
    lg.addColorStop(0, A.wash); lg.addColorStop(0.55, 'rgba(0,0,0,0)');
    ctx.fillStyle = lg; ctx.fillRect(0, 0, W * TILE, H * TILE);
    ctx.restore();
    // 날씨 보정: 비=찬 회색 덮개, 맑음=따뜻한 빛, 흐림=약한 대비 감소
    ctx.save();
    if (wk === 'rain') { ctx.fillStyle = 'rgba(30,50,80,0.20)'; ctx.fillRect(0, 0, W * TILE, H * TILE); }
    else if (wk === 'clear') { ctx.globalCompositeOperation = 'overlay'; ctx.fillStyle = 'rgba(255,214,140,0.10)'; ctx.fillRect(0, 0, W * TILE, H * TILE); }
    else { ctx.fillStyle = 'rgba(20,26,34,0.06)'; ctx.fillRect(0, 0, W * TILE, H * TILE); }
    ctx.restore();
  }
  // 화면 좌표 오버레이: 먼지 알갱이 + 낮게 깔린 안개 띠
  function drawFogDust(ctx, now) {
    const A = ATMO[seasonKey()] || ATMO.summer; const t = now * 0.001; const wk = weatherNow().key;
    ctx.save();
    const fogA = wk === 'rain' ? 0.22 : (wk === 'clear' ? 0.09 : 0.14);
    for (let k = 0; k < 2; k++) {
      const fy = B.ch * (0.30 + k * 0.36) + Math.sin(t * 0.21 + k * 1.7) * 12;
      const g = ctx.createLinearGradient(0, fy - 90, 0, fy + 90);
      g.addColorStop(0, A.fog + '0)'); g.addColorStop(0.5, A.fog + fogA.toFixed(3) + ')'); g.addColorStop(1, A.fog + '0)');
      ctx.fillStyle = g;
      const drift = Math.sin(t * (0.05 + k * 0.03)) * B.cw * 0.06;
      ctx.fillRect(-40 + drift, fy - 90, B.cw + 80, 180);
    }
    const n = wk === 'rain' ? 12 : 28;
    for (let i = 0; i < n; i++) {
      const sx = ((t * (14 + (i % 5) * 5) + i * 137.5) % (B.cw + 120)) - 60;
      const sy = ((t * (5 + (i % 3) * 3) + i * 71.3) % (B.ch + 80)) - 40 + Math.sin(t * 0.7 + i) * 14;
      const r = 1.0 + (i % 4) * 0.7;
      ctx.globalAlpha = (wk === 'rain' ? 0.06 : 0.09) + 0.10 * (0.5 + 0.5 * Math.sin(t * 1.3 + i * 1.7));
      ctx.fillStyle = A.dust + '1)';
      ctx.beginPath(); ctx.arc(sx, sy, r, 0, 6.3); ctx.fill();
    }
    if (wk === 'rain') {
      ctx.globalAlpha = 0.20; ctx.strokeStyle = 'rgba(210,230,255,1)'; ctx.lineWidth = 1.1; ctx.beginPath();
      for (let i = 0; i < 70; i++) {
        const rx = ((t * 320 + i * 97) % (B.cw + 60)) - 30, ry = ((t * 900 + i * 173) % (B.ch + 60)) - 30;
        ctx.moveTo(rx, ry); ctx.lineTo(rx - 7, ry + 22);
      }
      ctx.stroke();
    }
    ctx.restore();
  }
  function drawWaterFX(ctx, now) {
    const t = now * 0.001; const wt = B.waterTiles || [];
    for (let wi = 0; wi < wt.length; wi++) {
      const w = wt[wi];
      if (B.grid[w.y][w.x] !== '~') continue;
      const X = w.x * TILE, Y = w.y * TILE;
      for (let k = 0; k < 3; k++) {
        const seed = ((w.x * 7 + w.y * 13 + k * 5) % 17) / 17;
        const yy = Y + ((t * (0.045 + k * 0.018) + seed + k * 0.33) % 1) * TILE;
        const xx = X + TILE * (0.10 + 0.74 * ((seed * 7.13 + k * 0.31) % 1));
        const ww = TILE * (0.14 + 0.11 * ((seed * 3.7 + k * 0.2) % 1));
        const a = 0.10 + 0.20 * (0.5 + 0.5 * Math.sin(t * 2.2 + seed * 20 + k));
        ctx.strokeStyle = 'rgba(230,248,255,' + a.toFixed(3) + ')';
        ctx.lineWidth = 2.0; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(xx, yy); ctx.quadraticCurveTo(xx + ww * 0.5, yy - 4.5, xx + ww, yy); ctx.stroke();
      }
      for (let k = 0; k < 2; k++) {
        const ph = (t * 0.55 + ((w.x * 3 + w.y * 5 + k * 4) % 11) / 11) % 1;
        const a = Math.sin(ph * Math.PI); if (a < 0.12) continue;
        const gx = X + TILE * (0.18 + 0.64 * (((w.x * 11 + w.y * 7 + k * 3) % 13) / 13));
        const gy = Y + TILE * (0.22 + 0.56 * (((w.x * 5 + w.y * 17 + k * 7) % 19) / 19));
        ctx.fillStyle = 'rgba(240,252,255,' + (a * 0.42).toFixed(3) + ')';
        ctx.beginPath(); ctx.ellipse(gx, gy, 5.5 * a + 1.5, 1.5, -0.2, 0, 6.3); ctx.fill();
      }
    }
  }
  function drawClouds(ctx, now) {
    const t = now * 0.001;
    for (let i = 0; i < 3; i++) {
      const cx = ((t * (9 + i * 5) + i * 780) % (W * TILE + 760)) - 380;
      const cy = (i === 0 ? H * TILE * 0.24 : (i === 1 ? H * TILE * 0.62 : H * TILE * 0.86));
      const g = ctx.createRadialGradient(cx, cy, 30, cx, cy, 300);
      g.addColorStop(0, 'rgba(8,16,10,0.12)'); g.addColorStop(1, 'rgba(8,16,10,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(cx, cy, 320, 150, 0, 0, 6.3); ctx.fill();
    }
  }
  function drawTileSet(ctx, set, opts) {
    const keys = Object.keys(set || {}); if (!keys.length) return;
    ctx.save();
    if (opts.fill) {
      ctx.fillStyle = opts.fill;
      for (let i = 0; i < keys.length; i++) { const p = keys[i].split(','); ctx.fillRect(+p[0] * TILE, +p[1] * TILE, TILE, TILE); }
    }
    if (opts.inner) {
      ctx.strokeStyle = opts.inner; ctx.lineWidth = 1; ctx.beginPath();
      for (let i = 0; i < keys.length; i++) { const p = keys[i].split(','); ctx.rect(+p[0] * TILE + 0.5, +p[1] * TILE + 0.5, TILE - 1, TILE - 1); }
      ctx.stroke();
    }
    ctx.strokeStyle = opts.border; ctx.lineWidth = opts.borderW || 2.6; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (opts.glow) { ctx.shadowColor = opts.glow; ctx.shadowBlur = 12; }
    ctx.beginPath();
    for (let i = 0; i < keys.length; i++) {
      const p = keys[i].split(','), x = +p[0], y = +p[1], X = x * TILE, Y = y * TILE;
      if (!set[x + ',' + (y - 1)]) { ctx.moveTo(X, Y); ctx.lineTo(X + TILE, Y); }
      if (!set[(x + 1) + ',' + y]) { ctx.moveTo(X + TILE, Y); ctx.lineTo(X + TILE, Y + TILE); }
      if (!set[x + ',' + (y + 1)]) { ctx.moveTo(X + TILE, Y + TILE); ctx.lineTo(X, Y + TILE); }
      if (!set[(x - 1) + ',' + y]) { ctx.moveTo(X, Y + TILE); ctx.lineTo(X, Y); }
    }
    ctx.stroke(); ctx.restore();
  }
  function drawTileBrackets(ctx, tx, ty, color, lw, pulse) {
    const X = tx * TILE, Y = ty * TILE, L = TILE * 0.26, o = 3;
    ctx.save();
    ctx.strokeStyle = color; ctx.lineWidth = lw || 3; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.shadowColor = color; ctx.shadowBlur = 8 + (pulse || 0) * 8;
    ctx.globalAlpha = 0.85 + (pulse || 0) * 0.15;
    const corners = [[X - o, Y - o, 1, 1], [X + TILE + o, Y - o, -1, 1], [X + TILE + o, Y + TILE + o, -1, -1], [X - o, Y + TILE + o, 1, -1]];
    ctx.beginPath();
    for (let i = 0; i < corners.length; i++) { const c = corners[i]; ctx.moveTo(c[0] + c[2] * L, c[1]); ctx.lineTo(c[0], c[1]); ctx.lineTo(c[0], c[1] + c[3] * L); }
    ctx.stroke(); ctx.restore();
  }
  function drawTag(ctx, cx, cy, text, color) {
    ctx.save();
    ctx.font = '800 13px "Noto Sans CJK KR", sans-serif';
    const w = ctx.measureText(text).width + 16, h = 22, x = cx - w / 2, y = cy - h / 2;
    rr(ctx, x, y, w, h, 7); ctx.fillStyle = 'rgba(16,12,7,0.92)'; ctx.fill();
    ctx.strokeStyle = color; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, cx, cy + 0.5);
    ctx.restore();
  }
  function rr(ctx, x, y, w, h, r) {
    const rad = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y); ctx.arcTo(x + w, y, x + w, y + h, rad); ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad); ctx.arcTo(x, y, x + w, y, rad); ctx.closePath();
  }

  function selUnit() { return B && B.sel ? unitByUid(B.sel) : null; }
  function drawOverlays(ctx, now) {
    const sel = selUnit();
    const t = now / 1000;
    if (!B.ended && B.mode !== 'busy') {
      if (B.dangerOn && B.phase === 'ally' && B.dangerSet) {
        drawTileSet(ctx, B.dangerSet, { fill: 'rgba(255,145,40,0.09)', border: 'rgba(255,158,55,0.95)', borderW: 2.6, glow: 'rgba(255,130,30,0.75)' });
      }
      if (sel && B.mode === 'select' && B.reach && B.reach.dist && Object.keys(B.reach.dist).length) {
        drawTileSet(ctx, B.reach.dist, { fill: 'rgba(74,158,255,0.28)', border: '#8fd3ff', borderW: 2.8, inner: 'rgba(190,228,255,0.16)', glow: 'rgba(70,150,255,0.7)' });
      }
      let atkSet = null;
      if (sel && (B.mode === 'select' || B.mode === 'moved' || B.mode === 'attack' || B.mode === 'duel')) {
        if (B.mode === 'select' && B.hoverRangeTiles) atkSet = B.hoverRangeTiles;
        else if (B.mode === 'select' && B.atkTiles) atkSet = B.atkTiles;
        else if (B.mode === 'moved' || B.mode === 'attack' || B.mode === 'duel') atkSet = B.targetTiles;
      }
      if (atkSet) drawTileSet(ctx, atkSet, { fill: 'rgba(255,72,54,0.11)', border: '#ff6c5c', borderW: 2.4, glow: 'rgba(255,80,60,0.6)' });
      if (sel && B.mode === 'strategyTarget') {
        const tset = {};
        (B.stratTargets || []).forEach(function (tg) { tset[tg.x + ',' + tg.y] = 1; });
        drawTileSet(ctx, tset, { fill: 'rgba(90,220,190,0.14)', border: '#7fe6c8', borderW: 2.6, glow: 'rgba(90,220,190,0.65)' });
      }
    }
    if (B.hover && !B.ended && !B.busy) {
      const X = B.hover.x * TILE, Y = B.hover.y * TILE;
      ctx.fillStyle = 'rgba(255,248,220,0.10)'; ctx.fillRect(X, Y, TILE, TILE);
      ctx.strokeStyle = 'rgba(255,246,214,0.9)'; ctx.lineWidth = 2.2; ctx.strokeRect(X + 1, Y + 1, TILE - 2, TILE - 2);
    }
    if (B.pathPreview && B.pathPreview.length > 1) {
      for (let i = 0; i < B.pathPreview.length; i++) {
        const p = B.pathPreview[i]; const cx = (p.x + 0.5) * TILE, cy = (p.y + 0.5) * TILE;
        const last = i === B.pathPreview.length - 1;
        ctx.beginPath(); ctx.arc(cx, cy, last ? 7 : 4.4, 0, 6.3);
        ctx.fillStyle = last ? 'rgba(255,220,120,0.96)' : 'rgba(224,242,255,0.92)'; ctx.fill();
        ctx.lineWidth = 1.6; ctx.strokeStyle = 'rgba(12,30,60,0.85)'; ctx.stroke();
      }
      const last = B.pathPreview[B.pathPreview.length - 1], a = B.pathPreview[B.pathPreview.length - 2];
      const dx = Math.sign(last.x - a.x), dy = Math.sign(last.y - a.y);
      const cx = (last.x + 0.5) * TILE + dx * TILE * 0.30, cy = (last.y + 0.5) * TILE + dy * TILE * 0.30;
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(Math.atan2(dy, dx));
      ctx.fillStyle = 'rgba(255,220,120,0.96)'; ctx.strokeStyle = 'rgba(40,24,4,0.9)'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(-4, -6.5); ctx.lineTo(-1, 0); ctx.lineTo(-4, 6.5); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
    if (sel && !B.ended) drawTileBrackets(ctx, sel.x, sel.y, '#ffd977', 3.2, 0);
    // v4.8 — 선택 시 가장 가까운 적 방향 '추천 이동' 칸을 금색 점선 테두리로 표시
    if (sel && B.mode === 'select' && B.suggestTile && !B.ended) {
      const pulse = 0.5 + 0.5 * Math.sin(t * 5);
      drawTileBrackets(ctx, B.suggestTile.x, B.suggestTile.y, '#ffe27a', 3.4, pulse);
      drawTag(ctx, (B.suggestTile.x + 0.5) * TILE, B.suggestTile.y * TILE - 8, '추천 이동', '#ffe27a');
    }
  }
  function drawTargetMarkers(ctx, now) {
    if (B.ended) return;
    const sel = selUnit(); if (!sel) return;
    const t = now / 1000, pulse = 0.5 + 0.5 * Math.sin(t * 6);
    if (B.mode === 'attack' || B.mode === 'moved' || B.mode === 'duel') {
      const tg = attackTargetsFrom(sel).filter(function (u) { return B.mode !== 'duel' || dist(u, sel) === 1; });
      for (let i = 0; i < tg.length; i++) drawTileBrackets(ctx, tg[i].x, tg[i].y, '#ff5a48', B.mode === 'moved' ? 2.6 : 3.4, pulse);
    } else if (B.mode === 'strategyTarget') {
      (B.stratTargets || []).forEach(function (v) { drawTileBrackets(ctx, v.x, v.y, '#7fe6c8', 3.4, pulse); });
    }
    if (B.hoverTarget) {
      const tu = unitByUid(B.hoverTarget.uid);
      if (tu && tu.alive) {
        const text = '-' + B.hoverTarget.dmg + (B.hoverTarget.counter ? ' / 반격 -' + B.hoverTarget.counter.dmg : '');
        drawTag(ctx, tu.px, tu.py - TILE * 0.82, text, '#ffe08a');
      }
    }
  }
  function spriteFrame(u, now) {
    const a = u.anim; let f = 0;
    if (a && a.type === 'attack') { const p = clamp((now - a.start) / a.dur, 0, 0.999); f = 4 + Math.min(3, Math.floor(p * 4)); }
    else if (a && a.type === 'move') { f = 2 + (Math.floor(now / 125 + (u.uid.charCodeAt(1) || 0)) % 2); }
    else { f = (Math.floor(now / 620 + ((u.uid.charCodeAt(1) || 0) * 0.37)) % 2); }
    return f;
  }
  function drawUnit(ctx, u, now) {
    const bx = u.px + (u.offX || 0), by = u.py + (u.offY || 0);
    const tileTop = u.py - TILE * 0.5;
    const baseCy = by + TILE * 0.17;
    const selected = B.sel === u.uid;
    const hovered = B.hover && B.hover.x === u.x && B.hover.y === u.y;
    const enemyActive = B.enemyActiveId === u.uid;
    const ally = u.side === 'ally';
    const colA = ally ? '#59b0ff' : '#ff6a55', colB = ally ? '#123f85' : '#6e150f', rim = ally ? '#cfe8ff' : '#ffd2c6';
    ctx.save();
    // 발밑 그림자 (v4.2 — 깊고 둥근 그림자로 입체감·식별성 강화)
    ctx.beginPath(); ctx.ellipse(bx + 2, baseCy + 4.5, TILE * 0.38, TILE * 0.18, 0, 0, 6.3); ctx.fillStyle = 'rgba(0,0,0,0.46)'; ctx.fill();
    ctx.beginPath(); ctx.ellipse(bx + 1.5, baseCy + 3, TILE * 0.30, TILE * 0.13, 0, 0, 6.3); ctx.fillStyle = 'rgba(0,0,0,0.30)'; ctx.fill();
    const tsec = now / 1000;
    if (selected) {
      const pr = 0.5 + 0.5 * Math.sin(tsec * 5);
      ctx.beginPath(); ctx.ellipse(bx, baseCy, TILE * (0.385 + pr * 0.03), TILE * (0.19 + pr * 0.02), 0, 0, 6.3);
      ctx.strokeStyle = 'rgba(255,222,120,0.98)'; ctx.lineWidth = 3.2; ctx.shadowColor = 'rgba(255,200,80,0.95)'; ctx.shadowBlur = 14; ctx.stroke(); ctx.shadowBlur = 0;
    } else if (enemyActive) {
      ctx.beginPath(); ctx.ellipse(bx, baseCy, TILE * 0.385, TILE * 0.19, 0, 0, 6.3);
      ctx.strokeStyle = 'rgba(255,120,90,0.95)'; ctx.lineWidth = 3; ctx.shadowColor = 'rgba(255,90,60,0.9)'; ctx.shadowBlur = 12; ctx.stroke(); ctx.shadowBlur = 0;
    } else if (hovered) {
      ctx.beginPath(); ctx.ellipse(bx, baseCy, TILE * 0.37, TILE * 0.18, 0, 0, 6.3);
      ctx.strokeStyle = 'rgba(255,250,230,0.85)'; ctx.lineWidth = 2.2; ctx.stroke();
    }
    // 발판(아군 파랑 / 적군 빨강 원반) — v4.2 크기·테두리 대비 강화
    const g = ctx.createRadialGradient(bx - TILE * 0.09, baseCy - TILE * 0.07, 2, bx, baseCy, TILE * 0.40);
    g.addColorStop(0, colA); g.addColorStop(0.68, colB); g.addColorStop(1, 'rgba(0,0,0,0.62)');
    ctx.beginPath(); ctx.ellipse(bx, baseCy, TILE * 0.36, TILE * 0.18, 0, 0, 6.3);
    ctx.fillStyle = g; ctx.fill();
    ctx.lineWidth = 2.4; ctx.strokeStyle = rim; ctx.globalAlpha = 0.95; ctx.stroke(); ctx.globalAlpha = 1;
    ctx.beginPath(); ctx.ellipse(bx, baseCy, TILE * 0.40, TILE * 0.20, 0, 0, 6.3);
    ctx.lineWidth = 1.2; ctx.strokeStyle = ally ? 'rgba(140,200,255,0.45)' : 'rgba(255,150,130,0.45)'; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(bx - TILE * 0.07, baseCy - TILE * 0.05, TILE * 0.17, TILE * 0.06, -0.15, Math.PI, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.restore();
    // 스프라이트 (타일 안에 들어오도록)
    const fr = spriteFrame(u, now);
    const sp = sprImage(u, fr);
    if (sp.im && sp.im.complete && sp.im.naturalWidth) {
      const isCav = (u.line === 3 || u.line === 4 || u.line === 6);
      // v4.3 — 축소(전체 보기)에서도 유닛이 또렷이 보이게: 스프라이트 확대 + 진영색 후광 + 밝기·채도 보정 + 접지 그림자
      const S = TILE * (isCav ? 1.32 : 1.22);
      const dx = bx - S / 2, dy = baseCy + S * 0.13 - S;
      ctx.save();
      const dim = ally && B.phase === 'ally' && u.acted && !B.ended;
      ctx.globalAlpha = dim ? 0.74 : 1;
      if (!ally) { ctx.translate(bx, 0); ctx.scale(-1, 1); ctx.translate(-bx, 0); }
      // 1패스: 진영색 후광 (실루엣 밖으로 번지는 빛 — 아군 파랑 / 적군 붉음)
      ctx.save();
      ctx.shadowColor = ally ? 'rgba(86,166,255,0.95)' : 'rgba(255,98,72,0.95)'; ctx.shadowBlur = Math.max(7, TILE * 0.18); ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0;
      try { ctx.filter = 'brightness(1.3) contrast(1.1) saturate(1.2)'; } catch (e) { }
      ctx.drawImage(sp.im, sp.sx, sp.sy, sp.sw, sp.sh, dx, dy, S, S);
      ctx.restore();
      // 2패스: 본체 + 접지 그림자
      ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 4; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 2;
      try { ctx.filter = 'brightness(1.22) contrast(1.08) saturate(1.15)'; } catch (e) { }
      ctx.drawImage(sp.im, sp.sx, sp.sy, sp.sw, sp.sh, dx, dy, S, S);
      try { ctx.filter = 'none'; } catch (e) { }
      ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
      if (u.anim && u.anim.type === 'flash') {
        ctx.globalAlpha = 0.75 * (1 - (now - u.anim.start) / u.anim.dur);
        ctx.globalCompositeOperation = 'lighter';
        ctx.drawImage(sp.im, sp.sx, sp.sy, sp.sw, sp.sh, dx, dy, S, S);
        ctx.globalCompositeOperation = 'source-over';
      }
      ctx.restore();
    }
    // 좌하단 초상화 썸네일 + 체력바 + 이름
    const pw = TILE * 0.30;
    const px = u.px - TILE * 0.46, py = tileTop + TILE * 0.70;
    drawPortraitThumb(ctx, u.officerId, px, py, pw, pw, u.name, ally);
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(8,6,4,0.9)'; ctx.lineWidth = TILE * 0.048; rr(ctx, px, py, pw, pw, TILE * 0.055); ctx.stroke();
    ctx.strokeStyle = ally ? '#a6d4ff' : '#ffb3a6'; ctx.lineWidth = TILE * 0.028; rr(ctx, px, py, pw, pw, TILE * 0.055); ctx.stroke();

    const barX = px + pw + TILE * 0.04, barW = TILE - pw - TILE * 0.115, barH = TILE * 0.15, barY = py + pw - barH;
    ctx.font = '800 ' + Math.max(8, Math.round(TILE * 0.17)) + 'px "Noto Sans CJK KR", sans-serif';
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.lineJoin = 'round'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(8,6,4,0.92)';
    ctx.strokeText(u.name, barX + 0.5, barY - 2.5);
    ctx.fillStyle = selected ? '#ffe9a8' : (ally ? '#e9f4ff' : '#ffe0d8');
    ctx.fillText(u.name, barX + 0.5, barY - 2.5);
    rr(ctx, barX, barY, barW, barH, 2.5); ctx.fillStyle = 'rgba(8,7,5,0.88)'; ctx.fill();
    const ratio = clamp(u.hp / u.maxHp, 0, 1);
    if (ratio > 0) {
      const col = ratio > 0.5 ? '#5fd650' : (ratio > 0.25 ? '#f2c23a' : '#f05a48');
      rr(ctx, barX + 1.1, barY + 1.1, Math.max(1.5, (barW - 2.2) * ratio), barH - 2.2, 2); ctx.fillStyle = col; ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(barX + 1.1, barY + 1.1, Math.max(1.5, (barW - 2.2) * ratio), barH * 0.3);
    }
    ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(255,240,210,0.6)'; rr(ctx, barX, barY, barW, barH, 2.5); ctx.stroke();
    if (u.commander) {
      ctx.save();
      ctx.font = '900 ' + Math.round(TILE * 0.17) + 'px "Noto Sans CJK KR", sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const sx = px + pw * 0.24, sy = py + pw * 0.22;
      ctx.lineWidth = 2.6; ctx.strokeStyle = 'rgba(20,12,2,0.95)'; ctx.strokeText('★', sx, sy);
      ctx.fillStyle = '#ffe27a'; ctx.fillText('★', sx, sy);
      ctx.restore();
    }
  }
  function drawUnits(ctx, now) {
    const list = B.units.filter(function (u) { return u.alive; }).slice().sort(function (a, b) { return (a.py + (a.offY || 0)) - (b.py + (b.offY || 0)); });
    for (let i = 0; i < list.length; i++) drawUnit(ctx, list[i], now);
  }
  function drawEffects(ctx, now) {
    for (let i = B.rings.length - 1; i >= 0; i--) {
      const r = B.rings[i]; const p = (now - r.t0) / r.dur;
      if (p >= 1) { B.rings.splice(i, 1); continue; }
      const rad = r.r0 + (r.r1 - r.r0) * (1 - Math.pow(1 - p, 2));
      ctx.beginPath(); ctx.arc(r.x, r.y, rad, 0, 6.3);
      ctx.strokeStyle = r.color; ctx.globalAlpha = 1 - p; ctx.lineWidth = r.lw * (1 - p * 0.6); ctx.stroke(); ctx.globalAlpha = 1;
    }
    for (let i = B.slashes.length - 1; i >= 0; i--) {
      const s = B.slashes[i]; const p = (now - s.t0) / s.dur;
      if (p >= 1) { B.slashes.splice(i, 1); continue; }
      const mx = (s.x1 + s.x2) / 2, my = (s.y1 + s.y2) / 2 - TILE * 0.15;
      const ang = Math.atan2(s.y2 - s.y1, s.x2 - s.x1) + (Math.random() - 0.5) * 1.2;
      ctx.save(); ctx.translate(mx, my); ctx.rotate(ang);
      ctx.globalAlpha = 1 - p; ctx.strokeStyle = s.reverse ? '#ffd0c0' : '#fff6d8'; ctx.lineWidth = 4.5 * (1 - p * 0.5); ctx.lineCap = 'round';
      ctx.shadowColor = '#ffb050'; ctx.shadowBlur = 12;
      ctx.beginPath(); ctx.arc(0, 0, TILE * 0.42, -0.9, 0.9); ctx.stroke();
      ctx.restore(); ctx.globalAlpha = 1;
    }
    for (let i = B.particles.length - 1; i >= 0; i--) {
      const p = B.particles[i]; const age = (now - p.t0) / 1000;
      if (age > p.life) { B.particles.splice(i, 1); continue; }
      const x = p.x + p.vx * age, y = p.y + p.vy * age + 0.5 * p.g * age * age;
      ctx.globalAlpha = Math.max(0, 1 - age / p.life);
      ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(x, y, p.size * (1 - age / p.life * 0.4), 0, 6.3); ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (let i = B.floats.length - 1; i >= 0; i--) {
      const f = B.floats[i]; const p = (now - f.start) / f.dur;
      if (p >= 1) { B.floats.splice(i, 1); continue; }
      const y = f.y - (f.big ? 42 : 30) * (1 - Math.pow(1 - p, 2));
      const a = p < 0.65 ? 1 : 1 - (p - 0.65) / 0.35;
      ctx.save();
      ctx.globalAlpha = Math.max(0, a);
      ctx.font = '900 ' + (f.big ? Math.round(TILE * 0.42) : Math.round(TILE * 0.33)) + 'px "Noto Sans CJK KR", sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round'; ctx.lineWidth = f.big ? 6 : 4.5; ctx.strokeStyle = 'rgba(12,8,4,0.92)';
      ctx.strokeText(f.text, f.x, y);
      ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, y);
      ctx.restore();
    }
  }

  let rafStarted = false;
  // ============================================================
  //  v4.4 — 본진(HQ) 그래픽: 야전 천막 진영 / 공성 석축 성루·누각
  //   · 정적 부분은 2배 해상도 스프라이트로 한 번만 그려 캐시(성능), 깃발·화톳불·연기·등불은 매 프레임 동적(선명·생동)
  //   · 유닛보다 먼저 그려서 장수가 본진 위에 당당히 선다 (frame()에서 terrain 다음, 유닛 앞)
  // ============================================================
  const HQ_W0 = 232, HQ_H = 214, HQ_PAD = 36;   // 디자인 좌표(px) · 좌우 여유 패드(깃발)
  const HQ_W = HQ_W0 + HQ_PAD * 2, HQ_CX = 116 + HQ_PAD;
  const hqSprites = {};
  function hqTheme(side) {
    if (side === 'ally') return { side: 'ally', main: '#2e7cd6', light: '#93d6ff', dark: '#14427e', deep: '#0a2648', cloth: '#e8f0fa', clothSh: '#9fb6d2', roof: '#2b5ea8', roofSh: '#163a6c', roofHi: '#5a90d8', wood: '#5c3c20', stone: '#8d939e', stoneSh: '#5d6470', stoneHi: '#c2c8d2', gold: '#ffdf8c', flame: '#ffb347' };
    return { side: 'enemy', main: '#c9432f', light: '#ff9c7e', dark: '#6b1a12', deep: '#3b0c08', cloth: '#f4e0d6', clothSh: '#c2968a', roof: '#8e2a20', roofSh: '#58150f', roofHi: '#c85a44', wood: '#4f3018', stone: '#8c8680', stoneSh: '#5c5650', stoneHi: '#c0b8ae', gold: '#ffd76a', flame: '#ff9a3c' };
  }
  function hqGlyph(side) {
    try {
      const fid = side === 'ally' ? ((B && B.allyFaction) || C.playerFaction()) : (B && B.enemyFaction);
      const g = glyphOf(fid); if (g && g !== '軍') return g;
    } catch (e) { }
    return side === 'ally' ? '劉' : '賊';
  }
  function hqRR(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r);
    c.lineTo(x + w, y + h - r); c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    c.lineTo(x + r, y + h); c.quadraticCurveTo(x, y + h, x, y + h - r);
    c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y); c.closePath();
  }
  function hqInfo(side, siege) {
    const k = side + '|' + (siege ? 's' : 'f') + '|' + hqGlyph(side);
    if (!hqSprites[k]) hqSprites[k] = hqBuildSprite(side, siege);
    return hqSprites[k];
  }
  function hqBuildSprite(side, siege) {
    const th = hqTheme(side), glyph = hqGlyph(side);
    const cv = document.createElement('canvas'); cv.width = HQ_W * 2; cv.height = HQ_H * 2;
    const c = cv.getContext('2d'); c.scale(2, 2); c.translate(HQ_PAD, 0);
    const D = { flags: [], flames: [], glows: [], smoke: [] };
    if (!siege) {
      // ---------- 야전 진영 (목책 · 모래주머니 · 천막 · 처마 · 화톳불) ----------
      const cx = 116, baseY = 182;
      // 접지 그림자
      c.save(); const sg = c.createRadialGradient(cx, baseY - 8, 6, cx, baseY - 8, 108);
      sg.addColorStop(0, 'rgba(0,0,0,.55)'); sg.addColorStop(0.7, 'rgba(0,0,0,.30)'); sg.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = sg; c.beginPath(); c.ellipse(cx, baseY - 8, 108, 26, 0, 0, 6.3); c.fill(); c.restore();
      // 흙바닥 + 세력색 링
      c.save(); c.beginPath(); c.ellipse(cx, baseY - 10, 94, 22, 0, 0, 6.3);
      c.fillStyle = 'rgba(96,74,44,.55)'; c.fill();
      c.strokeStyle = th.light; c.globalAlpha = 0.55; c.lineWidth = 2.2; c.stroke(); c.restore();
      // 뒤 목책 (뾰족한 말뚝)
      for (let i = 0; i < 15; i++) {
        const lx = 16 + i * 14.2, hh = 30 + ((i * 7) % 5) * 3;
        const lg = c.createLinearGradient(lx, 0, lx + 10, 0);
        lg.addColorStop(0, '#3f2a15'); lg.addColorStop(0.45, '#8a5f33'); lg.addColorStop(1, '#4a3018');
        c.fillStyle = lg; c.beginPath();
        c.moveTo(lx, 150); c.lineTo(lx, 150 - hh); c.lineTo(lx + 5, 150 - hh - 7); c.lineTo(lx + 10, 150 - hh); c.lineTo(lx + 10, 150); c.closePath(); c.fill();
        c.fillStyle = 'rgba(0,0,0,.30)'; c.fillRect(lx + 7.5, 150 - hh, 2.5, hh);
      }
      c.fillStyle = '#6b4522'; c.fillRect(10, 136, 212, 4); c.fillStyle = 'rgba(255,220,150,.25)'; c.fillRect(10, 136, 212, 1.2);
      // 모래주머니 (좌·우)
      function bags(bx0, dir) {
        for (let r = 0; r < 3; r++) for (let i = 0; i < 3 - r; i++) {
          const bx = bx0 + dir * (i * 13 + r * 6), by = 168 - r * 8;
          hqRR(c, bx - 7, by - 5, 14, 9, 4); c.fillStyle = r % 2 ? '#b89a68' : '#c9ac7a'; c.fill();
          c.strokeStyle = 'rgba(60,42,20,.6)'; c.lineWidth = 1; c.stroke();
          c.fillStyle = 'rgba(255,240,200,.25)'; c.fillRect(bx - 4, by - 4, 8, 1.4);
        }
      }
      bags(20, 1); bags(212, -1);
      // 창 거치대 (오른쪽 뒤)
      for (let i = 0; i < 4; i++) {
        const sx0 = 186 + i * 5, sy0 = 152, tx = sx0 + 12 - i * 2, ty = 104 - i * 2;
        c.strokeStyle = '#6a4a26'; c.lineWidth = 2.4; c.beginPath(); c.moveTo(sx0, sy0); c.lineTo(tx, ty); c.stroke();
        c.fillStyle = '#dfe6ee'; c.beginPath(); c.moveTo(tx, ty); c.lineTo(tx - 2.4, ty + 9); c.lineTo(tx + 2.4, ty + 9); c.closePath(); c.fill();
        c.fillStyle = th.main; c.fillRect(tx - 1.8, ty + 9, 3.6, 5);
      }
      // 천막
      const T0x = 58, T1x = 174, Ty = 118, Tb = 170;
      // 그림자
      c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.ellipse(cx, Tb + 2, 62, 10, 0, 0, 6.3); c.fill();
      // 옆 날개 (측면 커튼)
      c.fillStyle = th.clothSh; c.beginPath(); c.moveTo(T0x + 4, Ty); c.lineTo(T0x - 16, Tb - 4); c.lineTo(T0x - 6, Tb + 2); c.lineTo(T0x + 6, Tb + 2); c.closePath(); c.fill();
      c.beginPath(); c.moveTo(T1x - 4, Ty); c.lineTo(T1x + 16, Tb - 4); c.lineTo(T1x + 6, Tb + 2); c.lineTo(T1x - 6, Tb + 2); c.closePath(); c.fill();
      // 본체 벽
      const wg = c.createLinearGradient(0, Ty, 0, Tb);
      wg.addColorStop(0, th.cloth); wg.addColorStop(1, th.clothSh);
      c.fillStyle = wg; c.beginPath();
      c.moveTo(T0x, Tb + 2); c.quadraticCurveTo(T0x + 2, Ty + 6, T0x + 14, Ty - 2);
      c.lineTo(T1x - 14, Ty - 2); c.quadraticCurveTo(T1x - 2, Ty + 6, T1x, Tb + 2); c.closePath(); c.fill();
      // 주름
      for (let i = 0; i < 7; i++) {
        const fx = T0x + 12 + i * 15.5;
        c.strokeStyle = 'rgba(30,24,16,.22)'; c.lineWidth = 1.8; c.beginPath();
        c.moveTo(fx, Ty + 2); c.quadraticCurveTo(fx + (i % 2 ? 2.5 : -2.5), (Ty + Tb) / 2, fx, Tb); c.stroke();
        c.strokeStyle = 'rgba(255,255,255,.25)'; c.lineWidth = 1; c.beginPath();
        c.moveTo(fx + 2.4, Ty + 4); c.quadraticCurveTo(fx + 2.4 + (i % 2 ? 2.5 : -2.5), (Ty + Tb) / 2, fx + 2.4, Tb - 4); c.stroke();
      }
      // 출입구 (안쪽 어둠 + 젖힌 막)
      c.fillStyle = th.deep; c.beginPath(); c.moveTo(cx - 16, Tb + 2); c.quadraticCurveTo(cx - 15, Ty + 20, cx, Ty + 16); c.quadraticCurveTo(cx + 15, Ty + 20, cx + 16, Tb + 2); c.closePath(); c.fill();
      const dg = c.createLinearGradient(0, Ty + 16, 0, Tb); dg.addColorStop(0, 'rgba(0,0,0,0)'); dg.addColorStop(1, 'rgba(0,0,0,.6)');
      c.fillStyle = dg; c.beginPath(); c.moveTo(cx - 16, Tb + 2); c.quadraticCurveTo(cx - 15, Ty + 20, cx, Ty + 16); c.quadraticCurveTo(cx + 15, Ty + 20, cx + 16, Tb + 2); c.closePath(); c.fill();
      c.fillStyle = th.cloth; c.beginPath(); c.moveTo(cx - 16, Tb + 2); c.quadraticCurveTo(cx - 26, Ty + 44, cx - 34, Ty + 42); c.lineTo(cx - 30, Tb + 2); c.closePath(); c.fill();
      c.beginPath(); c.moveTo(cx + 16, Tb + 2); c.quadraticCurveTo(cx + 26, Ty + 44, cx + 34, Ty + 42); c.lineTo(cx + 30, Tb + 2); c.closePath(); c.fill();
      c.strokeStyle = th.gold; c.lineWidth = 1.6;
      c.beginPath(); c.moveTo(cx - 16, Tb + 2); c.quadraticCurveTo(cx - 26, Ty + 44, cx - 34, Ty + 42); c.stroke();
      c.beginPath(); c.moveTo(cx + 16, Tb + 2); c.quadraticCurveTo(cx + 26, Ty + 44, cx + 34, Ty + 42); c.stroke();
      // 처마 지붕 (팔작지붕 곡선)
      const rg = c.createLinearGradient(0, 82, 0, 142);
      rg.addColorStop(0, th.roofHi); rg.addColorStop(0.4, th.roof); rg.addColorStop(1, th.roofSh);
      c.fillStyle = rg; c.beginPath();
      c.moveTo(20, 132); c.quadraticCurveTo(44, 120, 76, 100); c.lineTo(156, 100);
      c.quadraticCurveTo(188, 120, 212, 132); c.quadraticCurveTo(190, 138, 168, 140);
      c.quadraticCurveTo(116, 146, 64, 140); c.quadraticCurveTo(42, 138, 20, 132); c.closePath(); c.fill();
      // 기와 골
      for (let i = 0; i < 9; i++) {
        const u = (i + 0.5) / 9, rx = 76 + u * 80, ex = 34 + u * 164;
        c.strokeStyle = 'rgba(0,0,0,.26)'; c.lineWidth = 2; c.beginPath(); c.moveTo(rx, 101); c.quadraticCurveTo((rx + ex) / 2, 122, ex, 137); c.stroke();
        c.strokeStyle = 'rgba(255,255,255,.14)'; c.lineWidth = 1; c.beginPath(); c.moveTo(rx + 2, 101); c.quadraticCurveTo((rx + ex) / 2 + 2, 122, ex + 2, 137); c.stroke();
      }
      // 용마루(금장)
      c.strokeStyle = th.gold; c.lineWidth = 3; c.beginPath(); c.moveTo(74, 100); c.lineTo(158, 100); c.stroke();
      c.strokeStyle = 'rgba(30,16,4,.6)'; c.lineWidth = 1; c.beginPath(); c.moveTo(74, 101.8); c.lineTo(158, 101.8); c.stroke();
      // 처마 끝 장식(치미)
      c.fillStyle = th.gold; c.beginPath(); c.moveTo(18, 131); c.lineTo(28, 122); c.lineTo(30, 134); c.closePath(); c.fill();
      c.beginPath(); c.moveTo(214, 131); c.lineTo(204, 122); c.lineTo(202, 134); c.closePath(); c.fill();
      // 처마 금테
      c.strokeStyle = th.gold; c.lineWidth = 2.2; c.beginPath();
      c.moveTo(20, 132); c.quadraticCurveTo(42, 138, 64, 140); c.quadraticCurveTo(116, 146, 168, 140); c.quadraticCurveTo(190, 138, 212, 132); c.stroke();
      // 꼭대기 장식 기둥 + 구슬
      c.fillStyle = '#5a3c1c'; c.fillRect(cx - 1.5, 78, 3, 24);
      c.fillStyle = th.gold; c.beginPath(); c.arc(cx, 76, 5, 0, 6.3); c.fill();
      c.fillStyle = 'rgba(255,255,255,.75)'; c.beginPath(); c.arc(cx - 1.5, 74.5, 1.6, 0, 6.3); c.fill();
      // 등롱 (처마 양끝)
      [40, 192].forEach(function (lx, i) {
        c.fillStyle = '#3a2410'; c.fillRect(lx - 0.8, 134, 1.6, 8);
        hqRR(c, lx - 5, 142, 10, 14, 3); c.fillStyle = '#ffbe55'; c.fill();
        c.strokeStyle = '#7a3a12'; c.lineWidth = 1.2; c.stroke();
        c.fillStyle = '#c0392b'; c.fillRect(lx - 1.5, 156, 3, 6);
        D.glows.push({ x: lx, y: 149, r: 20, col: '255,190,90' });
      });
      // 화톳불 받침 (앞 좌우)
      [66, 166].forEach(function (bx) {
        c.fillStyle = '#4a2f14'; c.beginPath(); c.ellipse(bx, 178, 11, 4.5, 0, 0, 6.3); c.fill();
        c.strokeStyle = '#2a1a0a'; c.lineWidth = 2;
        for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(bx - 9 + i * 3, 180); c.lineTo(bx + 8 - i * 2, 173); c.stroke(); }
        D.flames.push({ x: bx, y: 177, s: 1.0, ph: bx * 0.13 }); D.smoke.push({ x: bx, y: 164, ph: bx * 0.21 });
      });
      // 보급 궤짝
      hqRR(c, 66, 160, 16, 14, 2); c.fillStyle = '#7a5226'; c.fill(); c.strokeStyle = '#3a2410'; c.lineWidth = 1.2; c.stroke();
      c.fillStyle = '#a87a3c'; c.fillRect(66, 166, 16, 2); c.fillRect(73, 160, 2, 14);
      // 대장기 기둥 (오른쪽)
      c.fillStyle = '#4a2f14'; c.fillRect(199, 84, 3.4, 96);
      c.fillStyle = th.gold; c.beginPath(); c.arc(200.7, 82, 4.2, 0, 6.3); c.fill();
      // 작은 지휘기 기둥 (왼쪽)
      c.fillStyle = '#4a2f14'; c.fillRect(26, 100, 2.6, 74);
      c.fillStyle = th.gold; c.beginPath(); c.arc(27.3, 98, 3, 0, 6.3); c.fill();
      // 꼭대기 소기 기둥
      c.fillStyle = '#4a2f14'; c.fillRect(cx - 1, 56, 2, 22);
      c.fillStyle = th.gold; c.beginPath(); c.arc(cx, 54, 2.6, 0, 6.3); c.fill();
      // 이름 패널
      hqRR(c, cx - 46, 188, 92, 19, 6); c.fillStyle = 'rgba(6,10,18,.86)'; c.fill();
      c.strokeStyle = th.gold; c.lineWidth = 1.5; c.stroke();
      c.fillStyle = '#f6ead0'; c.font = '800 12.5px "Noto Sans CJK KR", "Malgun Gothic", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(side === 'ally' ? '아군 본진' : '적군 본진', cx, 198);
      // 동적 정의
      D.flags = [
        { x: 200.7, y: 86, w: 48, h: 34, ph: 0.4, dir: 1, glyph: glyph },       // 대장기 (오른쪽 기둥 → 오른쪽으로)
        { x: 27.3, y: 101, w: 26, h: 20, ph: 1.9, dir: -1, glyph: '' },          // 지휘기 (왼쪽 기둥 → 왼쪽으로)
        { x: cx, y: 57, w: 22, h: 15, ph: 3.1, dir: 1, glyph: '' }               // 꼭대기 소기
      ];
    } else {
      // ---------- 공성전 성루 · 누각 (석축 성대 · 성가퀴 · 격자 성문 · 붉은 기둥 · 현판 · 봉화) ----------
      const cx = 116, baseY = 186;
      // 접지 그림자
      c.save(); const sg = c.createRadialGradient(cx, baseY - 6, 6, cx, baseY - 6, 112);
      sg.addColorStop(0, 'rgba(0,0,0,.6)'); sg.addColorStop(0.72, 'rgba(0,0,0,.32)'); sg.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = sg; c.beginPath(); c.ellipse(cx, baseY - 6, 112, 23, 0, 0, 6.3); c.fill(); c.restore();
      // 돌바닥 광장
      const pg = c.createLinearGradient(0, 152, 0, 190); pg.addColorStop(0, th.stone); pg.addColorStop(1, th.stoneSh);
      hqRR(c, 14, 152, 204, 38, 8); c.fillStyle = pg; c.fill();
      c.strokeStyle = 'rgba(0,0,0,.35)'; c.lineWidth = 1.2;
      for (let i = 0; i < 6; i++) { c.beginPath(); c.moveTo(20 + i * 34, 153); c.lineTo(16 + i * 34, 189); c.stroke(); }
      c.beginPath(); c.moveTo(14, 171); c.lineTo(218, 171); c.stroke();
      c.strokeStyle = 'rgba(255,255,255,.16)'; c.lineWidth = 1; c.beginPath(); c.moveTo(14, 153.5); c.lineTo(218, 153.5); c.stroke();
      // 석축 성대 (사다리꼴)
      const wallTop = 108, wallBot = 158;
      const wg2 = c.createLinearGradient(0, wallTop, 0, wallBot); wg2.addColorStop(0, th.stoneHi); wg2.addColorStop(0.25, th.stone); wg2.addColorStop(1, th.stoneSh);
      c.fillStyle = wg2; c.beginPath(); c.moveTo(18, wallBot); c.lineTo(24, wallTop); c.lineTo(208, wallTop); c.lineTo(214, wallBot); c.closePath(); c.fill();
      // 돌 켜 (줄눈)
      c.save(); c.beginPath(); c.moveTo(18, wallBot); c.lineTo(24, wallTop); c.lineTo(208, wallTop); c.lineTo(214, wallBot); c.closePath(); c.clip();
      for (let r = 0; r < 5; r++) {
        const y = wallTop + r * 10.4;
        c.strokeStyle = 'rgba(0,0,0,.34)'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(10, y); c.lineTo(222, y); c.stroke();
        c.strokeStyle = 'rgba(255,255,255,.18)'; c.lineWidth = 1; c.beginPath(); c.moveTo(10, y + 1.5); c.lineTo(222, y + 1.5); c.stroke();
        for (let x = 20 + (r % 2) * 13; x < 214; x += 26) { c.strokeStyle = 'rgba(0,0,0,.28)'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(x, y); c.lineTo(x - 1, y + 10.4); c.stroke(); }
      }
      c.restore();
      // 성가퀴 (여장)
      for (let i = 0; i < 9; i++) {
        const bx = 26 + i * 21.5;
        c.fillStyle = th.stoneHi; hqRR(c, bx, wallTop - 11, 14, 12, 2); c.fill();
        c.strokeStyle = 'rgba(0,0,0,.42)'; c.lineWidth = 1.2; c.stroke();
        c.fillStyle = 'rgba(0,0,0,.22)'; c.fillRect(bx + 1.5, wallTop - 2.5, 11, 2.5);
      }
      // 성문 (홍예 아치 + 격자 문짝)
      const gcx = cx, gBot = wallBot + 14, gTop = wallBot - 24;
      // 홍예석
      c.save(); c.beginPath(); c.arc(gcx, gTop + 2, 27, Math.PI, 0); c.lineTo(gcx + 27, gTop + 4); c.lineTo(gcx - 27, gTop + 4); c.closePath();
      c.fillStyle = th.stoneHi; c.fill(); c.strokeStyle = 'rgba(0,0,0,.45)'; c.lineWidth = 1.4; c.stroke();
      for (let i = 0; i <= 8; i++) { const a = Math.PI + i * Math.PI / 8; c.beginPath(); c.moveTo(gcx + Math.cos(a) * 18, gTop + 2 + Math.sin(a) * 18); c.lineTo(gcx + Math.cos(a) * 27, gTop + 2 + Math.sin(a) * 27); c.stroke(); }
      c.restore();
      // 문 안쪽 어둠
      c.beginPath(); c.arc(gcx, gTop + 2, 18, Math.PI, 0); c.lineTo(gcx + 18, gBot); c.lineTo(gcx - 18, gBot); c.closePath();
      const ig = c.createLinearGradient(0, gTop - 16, 0, gBot); ig.addColorStop(0, '#241207'); ig.addColorStop(1, '#0a0503');
      c.fillStyle = ig; c.fill();
      // 격자 문짝 (좌·우, 살짝 열림)
      [-1, 1].forEach(function (d) {
        const dx0 = gcx + d * 1.6, dw = d * 16;
        c.beginPath(); c.moveTo(dx0, gBot); c.lineTo(dx0, gTop + 2);
        c.lineTo(gcx + dw, gTop + 8); c.lineTo(gcx + dw, gBot); c.closePath();
        c.fillStyle = '#5a2c17'; c.fill(); c.strokeStyle = '#2a1408'; c.lineWidth = 1.4; c.stroke();
        // 격자 살
        c.strokeStyle = '#e0a944'; c.lineWidth = 1.5;
        for (let i = 1; i <= 3; i++) { const yy = gTop + 2 + i * 9.5; c.beginPath(); c.moveTo(dx0, yy); c.lineTo(gcx + dw, yy + 2.5); c.stroke(); }
        for (let i = 1; i <= 2; i++) { const xx = dx0 + dw * (i / 3); c.beginPath(); c.moveTo(xx, gTop + 2 + i * 1.5); c.lineTo(xx, gBot); c.stroke(); }
        // 문 못(금색)
        c.fillStyle = th.gold;
        for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { c.beginPath(); c.arc(dx0 + dw * (0.2 + j * 0.5), gBot - 6 - i * 10, 1.5, 0, 6.3); c.fill(); }
      });
      // 계단
      for (let i = 0; i < 3; i++) {
        const w2 = 30 - i * 3, y = gBot + i * 5;
        c.fillStyle = i % 2 ? th.stone : th.stoneHi; c.fillRect(gcx - w2, y, w2 * 2, 5);
        c.strokeStyle = 'rgba(0,0,0,.4)'; c.lineWidth = 1; c.strokeRect(gcx - w2, y, w2 * 2, 5);
      }
      // 문 옆 횃불
      [gcx - 36, gcx + 36].forEach(function (tx, i) {
        c.fillStyle = '#3a2410'; c.fillRect(tx - 1.5, wallBot - 14, 3, 16);
        hqRR(c, tx - 4.5, wallBot - 22, 9, 9, 2.5); c.fillStyle = '#d8a23c'; c.fill(); c.strokeStyle = '#5a3410'; c.lineWidth = 1; c.stroke();
        D.flames.push({ x: tx, y: wallBot - 22, s: 0.62, ph: 1.1 + i }); D.smoke.push({ x: tx, y: wallBot - 36, ph: 2.2 + i });
      });
      // 누각 대좌
      hqRR(c, 62, 96, 108, 14, 3); c.fillStyle = th.stoneHi; c.fill(); c.strokeStyle = 'rgba(0,0,0,.45)'; c.lineWidth = 1.4; c.stroke();
      c.fillStyle = 'rgba(0,0,0,.2)'; c.fillRect(64, 107, 104, 3);
      // 난간 (붉은 난간 + 금 장식)
      c.fillStyle = '#9c2f24'; c.fillRect(56, 88, 120, 3.5);
      for (let i = 0; i <= 9; i++) { c.fillStyle = '#b63a2e'; c.fillRect(56 + i * 13.3, 88, 3, 10); c.fillStyle = th.gold; c.fillRect(56 + i * 13.3, 86.6, 3, 2); }
      // 붉은 기둥 4개
      [68, 96, 136, 164].forEach(function (px) {
        const pg2 = c.createLinearGradient(px - 4, 0, px + 4, 0); pg2.addColorStop(0, '#e0584a'); pg2.addColorStop(0.5, '#b63a2e'); pg2.addColorStop(1, '#5e1a13');
        c.fillStyle = pg2; c.fillRect(px - 3.6, 56, 7.2, 34);
        c.fillStyle = th.gold; c.fillRect(px - 4.2, 55, 8.4, 3); c.fillRect(px - 4.2, 87, 8.4, 3);
      });
      // 벽면 격자창 (기둥 사이)
      [71, 100, 140].forEach(function (wx) {
        c.fillStyle = '#1d2c3c'; c.fillRect(wx, 64, 24, 22);
        c.strokeStyle = '#d9a441'; c.lineWidth = 1.2;
        for (let i = 1; i < 3; i++) { c.beginPath(); c.moveTo(wx, 64 + i * 7.3); c.lineTo(wx + 24, 64 + i * 7.3); c.stroke(); c.beginPath(); c.moveTo(wx + i * 8, 64); c.lineTo(wx + i * 8, 86); c.stroke(); }
        c.strokeStyle = '#5e1a13'; c.lineWidth = 1.6; c.strokeRect(wx, 64, 24, 22);
      });
      // 현판 (금테 + 本陣)
      hqRR(c, cx - 17, 64, 34, 15, 2); c.fillStyle = th.deep; c.fill(); c.strokeStyle = th.gold; c.lineWidth = 1.5; c.stroke();
      c.fillStyle = th.gold; c.font = '900 10px "Noto Serif CJK KR", serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('本陣', cx, 72.2);
      // 처마 지붕 (1층)
      const rg2 = c.createLinearGradient(0, 34, 0, 62); rg2.addColorStop(0, th.roofHi); rg2.addColorStop(0.45, th.roof); rg2.addColorStop(1, th.roofSh);
      function roof(cx0, half, ridgeHalf, yRidge, yEave, dip, tipUp) {
        c.fillStyle = rg2; c.beginPath();
        c.moveTo(cx0 - half, yEave - tipUp); c.quadraticCurveTo(cx0 - half + 12, yEave - 4, cx0 - ridgeHalf, yRidge);
        c.lineTo(cx0 + ridgeHalf, yRidge); c.quadraticCurveTo(cx0 + half - 12, yEave - 4, cx0 + half, yEave - tipUp);
        c.quadraticCurveTo(cx0 + half * 0.6, yEave + dip, cx0, yEave + dip);
        c.quadraticCurveTo(cx0 - half * 0.6, yEave + dip, cx0 - half, yEave - tipUp); c.closePath(); c.fill();
        for (let i = 0; i < 8; i++) {
          const u = (i + 0.5) / 8, rx = cx0 - ridgeHalf + u * ridgeHalf * 2, ex = cx0 - half + u * half * 2;
          c.strokeStyle = 'rgba(0,0,0,.28)'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(rx, yRidge + 1); c.quadraticCurveTo((rx + ex) / 2, (yRidge + yEave) / 2, ex, yEave + dip - 3); c.stroke();
        }
        c.strokeStyle = th.gold; c.lineWidth = 2.4; c.beginPath();
        c.moveTo(cx0 - half, yEave - tipUp); c.quadraticCurveTo(cx0 - half * 0.6, yEave + dip, cx0, yEave + dip); c.quadraticCurveTo(cx0 + half * 0.6, yEave + dip, cx0 + half, yEave - tipUp); c.stroke();
        c.fillStyle = th.gold; c.beginPath(); c.moveTo(cx0 - half - 1, yEave - tipUp); c.lineTo(cx0 - half + 8, yEave - tipUp - 8); c.lineTo(cx0 - half + 9, yEave - tipUp + 2); c.closePath(); c.fill();
        c.beginPath(); c.moveTo(cx0 + half + 1, yEave - tipUp); c.lineTo(cx0 + half - 8, yEave - tipUp - 8); c.lineTo(cx0 + half - 9, yEave - tipUp + 2); c.closePath(); c.fill();
      }
      roof(cx, 64, 34, 30, 58, 6, 6);
      // 2층 누각
      [88, 112, 136].forEach(function (px) { c.fillStyle = '#b63a2e'; c.fillRect(px - 3, 22, 6, 12); c.fillStyle = th.gold; c.fillRect(px - 3.6, 21, 7.2, 2.4); });
      c.fillStyle = '#1d2c3c'; c.fillRect(92, 23, 40, 8); c.strokeStyle = '#d9a441'; c.lineWidth = 1; c.strokeRect(92, 23, 40, 8);
      roof(cx, 46, 16, 6, 26, 4, 5);
      // 꼭대기 보주
      c.fillStyle = th.gold; c.beginPath(); c.arc(cx, 4.5, 4, 0, 6.3); c.fill();
      c.fillStyle = 'rgba(255,255,255,.8)'; c.beginPath(); c.arc(cx - 1.2, 3.2, 1.3, 0, 6.3); c.fill();
      // 대장기 기둥 2기 (좌·우)
      [[44, 30], [188, 30]].forEach(function (p) {
        c.fillStyle = '#3a2410'; c.fillRect(p[0] - 1.6, p[1], 3.2, 108);
        c.fillStyle = th.gold; c.beginPath(); c.arc(p[0], p[1] - 1, 3.6, 0, 6.3); c.fill();
      });
      // 봉화 (오른쪽 성가퀴 위)
      c.fillStyle = '#3a2a18'; c.beginPath(); c.ellipse(200, 96, 9, 4, 0, 0, 6.3); c.fill();
      c.fillStyle = '#6a4a26'; c.fillRect(195, 96, 10, 4);
      D.flames.push({ x: 200, y: 95, s: 1.15, ph: 0.2 }); D.smoke.push({ x: 200, y: 78, ph: 0.8, big: 1 });
      // 이름 패널
      hqRR(c, cx - 46, 190, 92, 19, 6); c.fillStyle = 'rgba(6,10,18,.86)'; c.fill();
      c.strokeStyle = th.gold; c.lineWidth = 1.5; c.stroke();
      c.fillStyle = '#f6ead0'; c.font = '800 12.5px "Noto Sans CJK KR", "Malgun Gothic", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(side === 'ally' ? '아군 본진' : '적군 본진', cx, 200);
      D.flags = [
        { x: 44, y: 31, w: 42, h: 34, ph: 0.7, dir: -1, glyph: glyph },
        { x: 188, y: 31, w: 44, h: 32, ph: 2.4, dir: 1, glyph: '' }
      ];
    }
    return { cv: cv, info: D, glyph: glyph, siege: siege };
  }
  function hqDrawFlag(c, f, now, th) {
    const t = now * 0.001;
    const seg = 12;
    const wave = function (u) { return Math.sin(t * 3.4 + f.ph + u * 5.2) * (0.06 + u * 0.20) * f.h; };
    c.save();
    c.beginPath();
    c.moveTo(f.x, f.y);
    for (let i = 1; i <= seg; i++) { const u = i / seg; c.lineTo(f.x + f.dir * u * f.w, f.y + wave(u)); }
    for (let i = seg; i >= 0; i--) { const u = i / seg; c.lineTo(f.x + f.dir * u * f.w, f.y + f.h + wave(u) * 0.9); }
    c.closePath();
    const g = c.createLinearGradient(f.x, f.y, f.x + f.dir * f.w, f.y + f.h);
    g.addColorStop(0, th.light); g.addColorStop(0.42, th.main); g.addColorStop(1, th.dark);
    c.fillStyle = g; c.shadowColor = th.main; c.shadowBlur = 9; c.fill(); c.shadowBlur = 0;
    c.lineWidth = Math.max(1.5, f.h * 0.085); c.strokeStyle = th.gold; c.stroke();
    c.lineWidth = 0.8; c.strokeStyle = 'rgba(24,10,4,.55)'; c.stroke();
    // 주름 음영
    for (let i = 1; i < 4; i++) {
      const u = i / 4; const ux = f.x + f.dir * u * f.w;
      c.strokeStyle = 'rgba(0,0,0,.16)'; c.lineWidth = 1.4;
      c.beginPath(); c.moveTo(ux, f.y + wave(u) + 2); c.quadraticCurveTo(ux + f.dir * 2, f.y + f.h / 2 + wave(u), ux, f.y + f.h + wave(u) * 0.9 - 2); c.stroke();
    }
    if (f.glyph) {
      const gx = f.x + f.dir * f.w * 0.52, gy = f.y + f.h * 0.52 + wave(0.52) * 0.5;
      c.save(); c.translate(gx, gy); c.rotate(Math.sin(t * 3.4 + f.ph + 2.4) * 0.05);
      c.font = '900 ' + Math.round(f.h * 0.66) + 'px "Noto Serif CJK KR", "Malgun Gothic", serif';
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillStyle = 'rgba(24,10,4,.6)'; c.fillText(f.glyph, 1.6, 1.6);
      c.fillStyle = th.gold; c.fillText(f.glyph, 0, 0);
      c.restore();
    }
    c.restore();
  }
  function hqDrawFlame(c, f, now) {
    const t = now * 0.001;
    const fl = Math.sin(t * 11 + f.ph) * 0.5 + Math.sin(t * 17.3 + f.ph * 2.1) * 0.3 + Math.sin(t * 6.1 + f.ph * 3.3) * 0.2;
    const s = f.s;
    // 불빛 글로우
    c.save(); c.globalCompositeOperation = 'lighter';
    const gr = c.createRadialGradient(f.x, f.y - 8 * s, 1, f.x, f.y - 8 * s, (30 + fl * 4) * s);
    gr.addColorStop(0, 'rgba(255,216,120,' + (0.50 + fl * 0.08).toFixed(2) + ')'); gr.addColorStop(0.45, 'rgba(255,150,60,0.26)'); gr.addColorStop(1, 'rgba(255,120,40,0)');
    c.fillStyle = gr; c.beginPath(); c.arc(f.x, f.y - 8 * s, 34 * s, 0, 6.3); c.fill();
    c.restore();
    for (let i = 0; i < 3; i++) {
      const k = i / 2;
      const hgt = (17 - i * 4.6) * s * (1 + fl * 0.1);
      const wid = (7.4 - i * 1.6) * s;
      const lean = (fl * 2.4 + Math.sin(t * 9 + f.ph + i * 1.3) * 1.3) * s;
      c.beginPath();
      c.moveTo(f.x - wid * 0.5 + lean * 0.25, f.y);
      c.quadraticCurveTo(f.x - wid * 0.5 - 2 * s + lean * 0.5, f.y - hgt * 0.55, f.x + lean, f.y - hgt);
      c.quadraticCurveTo(f.x + wid * 0.5 + 2 * s + lean * 0.5, f.y - hgt * 0.55, f.x + wid * 0.5 + lean * 0.25, f.y);
      c.closePath();
      c.fillStyle = i === 0 ? 'rgba(226,74,22,.94)' : (i === 1 ? 'rgba(255,168,48,.96)' : 'rgba(255,244,196,.98)');
      c.fill();
    }
  }
  function hqDrawSmoke(c, sm, now) {
    const t = now * 0.001;
    c.save();
    for (let i = 0; i < 3; i++) {
      const u = ((t * 0.22 + sm.ph + i * 0.33) % 1);
      const yy = sm.y - u * 42 * (sm.big || 0.8), rr = (3 + u * 10) * (sm.big || 1);
      c.fillStyle = 'rgba(200,200,200,' + ((1 - u) * 0.20).toFixed(2) + ')';
      c.beginPath(); c.arc(sm.x + Math.sin(u * 4 + sm.ph) * 5, yy, rr, 0, 6.3); c.fill();
    }
    c.restore();
  }
  function hqDrawGlow(c, gl, now) {
    const t = now * 0.001;
    const fl = 0.85 + Math.sin(t * 6 + gl.x) * 0.08 + Math.sin(t * 13 + gl.y) * 0.05;
    c.save(); c.globalCompositeOperation = 'lighter';
    const g = c.createRadialGradient(gl.x, gl.y, 1, gl.x, gl.y, gl.r * fl);
    g.addColorStop(0, 'rgba(' + gl.col + ',0.55)'); g.addColorStop(0.5, 'rgba(' + gl.col + ',0.22)'); g.addColorStop(1, 'rgba(' + gl.col + ',0)');
    c.fillStyle = g; c.beginPath(); c.arc(gl.x, gl.y, gl.r * fl, 0, 6.3); c.fill();
    c.restore();
  }
  // 본진을 '지금 전장'에 맞춰 그린다 — 유닛보다 먼저 호출
  function drawHQAll(ctx, now) {
    if (!B) return;
    const mp = V3.maps[B.mapId];
    const siege = !!(B.stage === 'siege' || (mp && mp.cat === 'siege'));
    const items = [
      B.hqAlly ? { side: 'ally', hq: B.hqAlly } : null,
      B.hqEnemy ? { side: 'enemy', hq: B.hqEnemy } : null
    ];
    for (let i = 0; i < items.length; i++) {
      const it = items[i]; if (!it) continue;
      const sp = hqInfo(it.side, siege), th = hqTheme(it.side);
      const cx = clamp((it.hq.x + 0.5) * TILE, Math.min(HQ_CX * 0.62, W * TILE * 0.5), W * TILE - Math.min((HQ_W - HQ_CX) * 0.62, W * TILE * 0.5));
      const baseY = clamp((it.hq.y + 1) * TILE + TILE * 0.28, HQ_H - 6, H * TILE - 2);
      const x0 = cx - HQ_CX, y0 = baseY - HQ_H;
      ctx.save();
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(sp.cv, x0, y0, HQ_W, HQ_H);
      ctx.translate(x0, y0);
      sp.info.glows.forEach(function (g) { hqDrawGlow(ctx, g, now); });
      sp.info.smoke.forEach(function (sm) { hqDrawSmoke(ctx, sm, now); });
      sp.info.flames.forEach(function (f) { hqDrawFlame(ctx, f, now); });
      sp.info.flags.forEach(function (f) { hqDrawFlag(ctx, f, now, th); });
      ctx.restore();
    }
  }
  Battle.debugHQ = function () { return { ally: B && B.hqAlly, enemy: B && B.hqEnemy, siege: !!(B && B.stage === 'siege') }; };

  function frame(now) {
    root.requestAnimationFrame(frame);
    const canvas = el('bt-canvas'); if (!canvas) return;
    if (!B || !B.ready || !B.terrainCanvas) return;
    if (!B.cw || !B.ch) resizeStage();
    const ctx = canvas.getContext('2d'); if (!ctx) return;
    updateUnitAnims(now);
    const cam = B.cam, view = B.view;
    view.cx += (cam.cx - view.cx) * 0.16; view.cy += (cam.cy - view.cy) * 0.16; view.zoom += (cam.zoom - view.zoom) * 0.20;
    if (Math.abs(cam.cx - view.cx) < 0.4) view.cx = cam.cx;
    if (Math.abs(cam.cy - view.cy) < 0.4) view.cy = cam.cy;
    if (Math.abs(cam.zoom - view.zoom) < 0.0008) view.zoom = cam.zoom;
    let shx = 0, shy = 0;
    if (B.shake && B.fx >= 2) {
      const p = (now - B.shake.t0) / B.shake.dur;
      if (p < 1) { const m = B.shake.mag * (1 - p); shx = Math.sin(now * 0.07) * m; shy = Math.cos(now * 0.09) * m; }
      else B.shake = null;
    }
    ctx.setTransform(B.dpr, 0, 0, B.dpr, 0, 0);
    ctx.clearRect(0, 0, B.cw, B.ch);
    ctx.fillStyle = '#14110c'; ctx.fillRect(0, 0, B.cw, B.ch);
    ctx.save();
    const vc = viewCenter(); ctx.translate(vc[0] + shx, vc[1] + shy);
    ctx.scale(view.zoom, view.zoom);
    ctx.translate(-view.cx, -view.cy);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(B.terrainCanvas, 0, 0, W * TILE, H * TILE);
    drawHQAll(ctx, now);   // v4.4 — 본진(천막 진영/성루 누각)을 유닛보다 먼저 그려 장수가 본진 위에 선다
    drawAtmosphere(ctx, now);
    drawWaterFX(ctx, now);
    if (B.fx >= 1) drawClouds(ctx, now);
    drawOverlays(ctx, now);
    drawUnits(ctx, now);
    drawTargetMarkers(ctx, now);
    drawEffects(ctx, now);
    ctx.restore();
    drawFogDust(ctx, now);
    const vg = ctx.createRadialGradient(vc[0], vc[1], Math.min(B.cw, B.ch) * 0.55, vc[0], vc[1], Math.max(B.cw, B.ch) * 0.78);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(8,6,3,0.24)');   // v4.3 — 가장자리 어둠을 줄여 축소 시에도 유닛이 밝게 보이게
    ctx.fillStyle = vg; ctx.fillRect(0, 0, B.cw, B.ch);
  }

  // ---------- 미니맵 (타일 1:1 · 뷰포트 사각형 · 클릭/탭 점프) ----------
  function renderMinimap() {
    const cv = el('bt-mini-canvas'); if (!cv || !B) return;
    const ctx = cv.getContext('2d'); const mw = cv.width, mh = cv.height;
    const sx = mw / W, sy = mh / H;
    ctx.clearRect(0, 0, mw, mh);
    ctx.fillStyle = '#0b1220'; ctx.fillRect(0, 0, mw, mh);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const t = V3.terr(B.grid[y][x]);
      ctx.fillStyle = t.mini || t.color || '#555';
      ctx.fillRect(x * sx, y * sy, sx + 0.4, sy + 0.4);
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.12)'; ctx.lineWidth = 0.5;
    for (let x = 1; x < W; x++) { ctx.beginPath(); ctx.moveTo(x * sx, 0); ctx.lineTo(x * sx, mh); ctx.stroke(); }
    for (let y = 1; y < H; y++) { ctx.beginPath(); ctx.moveTo(0, y * sy); ctx.lineTo(mw, y * sy); ctx.stroke(); }
    // 본진 깃발
    function flag(p, col) {
      if (!p) return;
      const cx = (p.x + 0.5) * sx, cy = (p.y + 0.5) * sy, r = Math.min(sx, sy) * 0.42;
      ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(cx - r * 0.5, cy - r); ctx.lineTo(cx + r * 0.6, cy - r * 0.4); ctx.lineTo(cx - r * 0.5, cy + r * 0.2); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(10,10,10,0.8)'; ctx.lineWidth = 0.8; ctx.stroke();
    }
    flag(B.hqAlly, '#7fd0ff'); flag(B.hqEnemy, '#ff6a5a');
    // 유닛
    for (let i = 0; i < B.units.length; i++) {
      const u = B.units[i]; if (!u.alive) continue;
      const cx = (u.x + 0.5) * sx, cy = (u.y + 0.5) * sy, r = u.commander ? 4.6 : 3.8;
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.3);
      ctx.fillStyle = u.side === 'ally' ? '#4aa3ff' : '#ff5a48'; ctx.fill();
      ctx.lineWidth = 1.4; ctx.strokeStyle = u.commander ? '#ffe08a' : 'rgba(10,10,10,0.85)'; ctx.stroke();
      if (B.sel === u.uid) { ctx.beginPath(); ctx.arc(cx, cy, r + 2, 0, 6.3); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.8; ctx.stroke(); }
    }
    // 뷰포트 사각형
    const v = B.view, c = viewCenter();
    const wx0 = clamp(v.cx - c[0] / v.zoom, 0, W * TILE), wy0 = clamp(v.cy - c[1] / v.zoom, 0, H * TILE);
    const wx1 = clamp(v.cx + (B.cw - c[0]) / v.zoom, 0, W * TILE), wy1 = clamp(v.cy + (B.ch - c[1]) / v.zoom, 0, H * TILE);
    const rx = wx0 / TILE * sx, ry = wy0 / TILE * sy, rw = Math.max(2, (wx1 - wx0) / TILE * sx), rh = Math.max(2, (wy1 - wy0) / TILE * sy);
    if (rw < mw - 1.5 || rh < mh - 1.5) {
      ctx.fillStyle = 'rgba(255,246,210,0.08)'; ctx.fillRect(rx, ry, rw, rh);
      ctx.strokeStyle = 'rgba(255,246,210,0.95)'; ctx.lineWidth = 1.8;
      ctx.strokeRect(rx + 1, ry + 1, Math.max(1, rw - 2), Math.max(1, rh - 2));
    }
  }

  // ---------- DOM HUD ----------
  function barHTML(pct, cls) { return '<div class="bt3-bar"><i class="' + (cls || '') + '" style="width:' + clamp(pct, 0, 100).toFixed(1) + '%"></i></div>'; }
  function unitCardHTML(u) {
    // v4.3 — 아무 장수도 선택/조회하지 않았을 때는 정보 패널을 띄우지 않는다(전투 시작 직후 아군 유닛·이동 칸 가림 방지)
    if (!u) return '';
    const s = unitStatSnap(u);   // v4.8 — 컷신 카드와 같은 스탯 스냅샷
    const hpPct = s.hp / s.maxHp * 100, mpPct = s.mp / Math.max(1, s.maxMp) * 100;
    const need = s.need, exp = s.exp, expPct = s.hasRt ? exp / need * 100 : 0;
    const cond = [];
    if (u.side === 'ally' && u.acted) cond.push('행동 완료');
    if (u.confuse > 0) cond.push('혼란 ' + u.confuse + '턴');
    if (u.defBonus) cond.push('수비 보너스 방어+' + Math.round(u.defBonus * 100) + '%');
    if (u.buff && u.buff.turns > 0) cond.push('강화 ' + u.buff.turns + '턴');
    if (u.buff && u.buff.charge) cond.push('돌격 대기 +' + (u.buff.charge === 2 ? '128%' : '50%') + (u.buff.turns > 0 && u.buff.focus ? ' · 회심+' + (u.buff.focus === 2 ? 80 : 35) + '%' : ''));
    if (u.hp / u.maxHp < 0.35) cond.push('병력 위태');
    if (u.morale < 40) cond.push('사기 저하');
    const chips = (u.skills || []).map(function (sid) {
      const st = YG.STRATEGIES[sid]; if (!st) return '';
      return '<span class="bt3-chip-sk' + (u.mp < st.mp ? ' dis' : '') + '" title="' + C.esc(st.desc) + '">' + C.esc(st.name) + ' <small>' + C.esc(stratRangeText(u, st)) + ' · MP ' + st.mp + '</small></span>';
    }).join('');
    let toolsHtml = '';
    if (u.side === 'ally' && u.rt) {
      const tl = C.toolList(u.rt.id);
      toolsHtml = '<div class="bt3-tools"><span>도구</span>' + (tl.length ? tl.map(function (t) { return '<i>' + YG.ITEMS[t.id].name + ' ×' + t.n + '</i>'; }).join('') : '<small>없음</small>') + '</div>';
    }
    return '<div class="bt3-port"><div class="bt3-port-in">' + portraitOfUnit(u) + '</div><span class="bt3-side ' + u.side + '">' + (u.side === 'ally' ? '아군' : '적군') + (u.commander ? ' ★대장' : '') + '</span></div>' +
      '<div class="bt3-cbody">' +
      '<div class="bt3-chead"><b>' + C.esc(u.name) + '</b><span class="bt3-lv" id="bt-card-lv">Lv ' + s.lv + '</span><span class="bt3-cls">' + s.cls + '</span></div>' +
      '<div class="bt3-gauge"><span class="gl">병력</span>' + barHTML(hpPct, 'hp') + '<b>' + s.hp + '/' + s.maxHp + '</b></div>' +
      '<div class="bt3-gauge"><span class="gl">MP</span>' + barHTML(mpPct, 'mp') + '<b>' + s.mp + '/' + s.maxMp + '</b></div>' +
      '<div class="bt3-gauge"><span class="gl">사기</span>' + barHTML(s.morale, 'mor') + '<b>' + s.morale + '</b></div>' +
      '<div class="bt3-gauge exp"><span class="gl">경험치</span>' + barHTML(expPct, 'exp') + '<b>' + (s.hasRt ? exp + '/' + need : '—') + '</b></div>' +
      '<div class="bt3-stats"><div><span>공격</span><b id="bt-card-atk">' + s.atk + '</b></div><div><span>방어</span><b id="bt-card-def">' + s.def + '</b></div><div><span>이동</span><b>' + s.move + '칸</b></div><div><span>사거리</span><b>' + C.rangeLabel(s.minRng, s.range) + '</b></div></div>' +
      (chips ? '<div class="bt3-strats"><span class="bs-l">책략</span>' + chips + '</div>' : '') +
      toolsHtml +
      (cond.length ? '<div class="bt3-cond">' + cond.join(' · ') + '</div>' : '') +
      '</div>';
  }
  Battle._unitCardHTML = unitCardHTML; Battle._csCardHTML = csCardHTML;
  function hintText() {
    if (!B) return '';
    if (B.ended) return '';
    const mob = isMobileLayout();
    if (B.phase === 'enemy') return mob ? '적군이 움직인다…' : '적군 페이즈 · 적군이 움직인다…';
    if (B.mode === 'busy') return '…';
    if (B.mode === 'select') return mob ? '파란 칸을 눌러 이동 · 적을 누르면 공격 예측' : '파란 칸을 눌러 이동 · 적을 누르면 공격 예측 · 우클릭 취소';
    if (B.mode === 'moved') return '공격 · 책략 · 일기토 · 아이템 · 대기 중 선택 — 일기토는 상하좌우 인접 1칸에 적이 있을 때만 (궁병·공성병 불가)';
    if (B.mode === 'attack') return '공격할 적을 선택하세요';
    if (B.mode === 'duel') return '일기토를 신청할 인접한 적을 누르세요';;
    if (B.mode === 'strategy') return '사용할 책략을 선택하세요';
    if (B.mode === 'strategyTarget') return '책략 대상을 선택하세요';
    if (B.mode === 'item') return '사용할 도구를 선택하세요';
    return mob ? '아군 장수를 눌러 선택 · 승리: 적 대장(★) 격파 시 즉시 점령 · 적 본진 점령 시 공성전' : '아군 장수를 눌러 선택하세요 · 승리: 적 대장(★) 격파 시 즉시 점령 · 적 본진(붉은 깃발) 점령 시 공성전 진입';
  }
  function renderActions() {
    const box = el('bt-actions'); if (!box) return;
    const sel = selUnit();
    let html = '';
    if (B.busy || B.ended) {
      html = '<span class="bt3-hint">' + (B.phase === 'enemy' ? '적군이 움직이는 중…' : '…') + '</span>';
    } else if (B.phase === 'enemy') {
      html = '<span class="bt3-hint">적군 페이즈</span>';
    } else if (!sel) {
      if (B.auto && B.autoHold) {
        // v4.10 — 자동 전투 일시정지(새 아군 턴 시작 · 위기): 하단에서 바로 이어 가거나 직접 지휘로 전환
        html = '<span class="bt3-hint bt3-hold-hint">' + C.esc(autoHoldText()) + '</span>' +
          '<button class="btn auto-continue" data-act="auto-continue" title="이 턴부터 자동 전투를 이어서 진행합니다">▶ 자동 계속</button>' +
          '<button class="btn" data-act="auto-manual" title="자동 전투를 끄고 직접 지휘합니다 (맵에서 아군을 눌러도 바로 수동 복귀)">✋ 직접 지휘</button>';
      } else {
        html = (isMobileLayout() ? '<span class="bt3-hint">' + C.esc(hintText()) + '</span>' : '') + '<button class="btn gold" data-act="endturn">턴 종료 ▶</button>';
      }
    } else if (B.mode === 'select') {
      const hasStrat = sel.skills && sel.skills.some(function (sid) { return sel.mp >= YG.STRATEGIES[sid].mp; });
      html = '<span class="bt3-hint">이동(파랑)·공격(빨강)·책략(보라)</span>' +
        (hasStrat ? '<button class="btn blue" data-act="strategy">✦ 책략</button>' : '') +
        '<button class="btn cancel-btn" data-act="cancel">✖ 취소</button>';
    } else if (B.mode === 'moved') {
      const hasAdjEnemy = attackTargetsFrom(sel).length > 0;
      const hasStrat = sel.skills && sel.skills.some(function (sid) { return sel.mp >= YG.STRATEGIES[sid].mp; });
      const hasItem = unitTools(sel).length > 0;
      const hasDuel = hasAdjEnemy && B.units.some(function (e) { return e.alive && e.side !== sel.side && dist(e, sel) === 1; });
      if (hasAdjEnemy) html += '<button class="btn red" data-act="attack">⚔ 공격</button>';
      if (hasStrat) html += '<button class="btn blue" data-act="strategy">✦ 책략</button>';
      if (hasDuel) html += '<button class="btn purple" data-act="duel" title="상하좌우 인접 1칸에 적이 있을 때만 가능 — 한 번 수행하면 그 장수의 행동이 끝납니다">⚔ 일기토</button>';
      if (hasItem) html += '<button class="btn" data-act="item">✚ 아이템</button>';
      // v4.2 — 「행동 철회」는 취소 랩(renderCancelWrap) 1곳으로 통합 (중복 버튼 제거)
      html += '<button class="btn wait-btn" data-act="wait" title="이 장수의 행동을 마칩니다 — 공격·이동 없이 턴을 넘김">⏳ 대기<span class="wait-sub"> — 행동 종료</span></button>';
      html += '<button class="btn cancel-btn" data-act="cancel">✖ 취소</button>';
    } else if (B.mode === 'attack') {
      html = '<span class="bt3-hint">빨간 테두리 적을 누르면 예측 창이 뜹니다</span><button class="btn red cancel-btn" data-act="back">✖ 취소</button>';
    } else if (B.mode === 'duel') {
      html = '<span class="bt3-hint">일기토를 신청할 인접한 적을 누르세요</span><button class="btn red cancel-btn" data-act="back">✖ 취소</button>';
    } else if (B.mode === 'strategy') {
      html = '<div class="strat-list">' + (sel.skills || []).map(function (sid) {
        const s = YG.STRATEGIES[sid]; const dis = sel.mp < s.mp;
        return '<button class="btn strat' + (dis ? ' dis' : '') + '" data-strat="' + sid + '"' + (dis ? ' disabled' : '') + ' title="' + C.esc(s.desc) + '">' + C.esc(s.name) + ' <small>' + C.esc(stratRangeText(sel, s)) + ' · MP ' + s.mp + '</small></button>';
      }).join('') + '</div><button class="btn red cancel-btn" data-act="back">✖ 취소</button>';
    } else if (B.mode === 'strategyTarget') {
      const s = YG.STRATEGIES[B.stratId];
      html = '<span class="bt3-hint">' + C.esc(s.name) + ' 대상(초록 테두리)을 누르세요 — ' + C.esc(s.desc) + '</span><button class="btn red cancel-btn" data-act="back">✖ 취소</button>';
    } else if (B.mode === 'item') {
      const list = unitTools(sel);
      html = '<div class="strat-list">' + list.map(function (t) {
        return '<button class="btn" data-item="' + t.id + '">' + YG.ITEMS[t.id].name + ' <small>×' + t.n + '</small></button>';
      }).join('') + '</div><button class="btn red cancel-btn" data-act="back">✖ 취소</button>';
    }
    // v4.8 — 자동 전투 토글 버튼 (모든 아군 페이즈 모드에서 항상 노출 · 다시 누르면 즉시 수동 복귀)
    // v4.9 — 표기를 상단 고정 버튼과 통일: ⏩ 자동 ON / ⏸ 자동 OFF
    // v4.10 — 일시정지 중에는 하단에 ✋ 직접 지휘가 있으니 중복 버튼은 숨긴다(상단 고정 ⏸ 자동 OFF는 그대로)
    // v4.16 — 상태 표기 3종: 진행 중(⏸ 자동 진행 중 · 끄기) / 꺼짐(⏩ 자동 시작). 일시정지는 위 hold 분기(▶ 자동 계속 · ✋ 직접 지휘)
    const autoBtn = (!B.ended && B.phase === 'ally' && !(B.auto && B.autoHold)) ? '<button class="btn bt3-auto' + (B.auto ? ' on' : '') + '" data-act="auto" aria-pressed="' + (B.auto ? 'true' : 'false') + '" title="' + (B.auto ? '자동 전투가 진행 중입니다 — 누르면 끄고 즉시 수동 조작으로 복귀' : '자동 전투가 꺼져 있습니다 — 누르면 전투가 끝날 때까지 연속 진행 (다시 누르면 즉시 수동 복귀)') + '">' + (B.auto ? '⏸ 자동 진행 중 · 끄기' : '⏩ 자동 시작') + '</button>' : '';
    // v4.13 — 자동 전략 버튼을 ⋯ 숨김 메뉴가 아니라 전투 하단(자동 버튼 옆)에 바로 노출 — 1탭 전환
    const stratBtn = (!B.ended) ? '<button class="btn bt3-strat" data-act="strategy-cycle" title="자동 전투 전략 (1탭 전환) — ' + C.esc(STRATEGY_LABEL[normStrategy(B.autoStrategy)]) + ' · 누를 때마다 🎯 지능형 협공 → ⚔️ 전원 공격 → 🛡️ 대장 수비 → 🏰 전원 수비">' + C.esc(STRATEGY_SHORT[normStrategy(B.autoStrategy)]) + '</button>' : '';
    // v4.13 — 즉시 결착: 남은 전투를 최대 속도로 자동 진행해 결과까지 바로 보여 준다
    const fastBtn = (!B.ended && B.phase === 'ally' && !(B.auto && B.autoHold)) ? '<button class="btn bt3-fast' + (B.autoFast ? ' on' : '') + '" data-act="fast" aria-pressed="' + (B.autoFast ? 'true' : 'false') + '" title="즉시 결착 — 연출을 끄고 최대 속도로 남은 전투를 끝까지 자동 진행해 결과를 바로 보여 줍니다 (다시 누르면 해제)">' + (B.autoFast ? '⚡ 즉시 결착 중' : '⚡ 즉시 결착') + '</button>' : '';
    // v4.15 — 배속 1×·2×·4× 1탭 순환 버튼 + 자동 전투 중 지휘 개입(🤝 협공 · 🩹 긴급 정비)
    const spdNow = (B.autoSpeed === 2 || B.autoSpeed === 4) ? B.autoSpeed : ((B.autoSpeed === 1) ? 1 : 4);
    const speedBtn = (!B.ended) ? '<button class="btn bt3-speed' + (spdNow > 1 ? ' on' : '') + '" data-act="autospeed" title="자동 전투 배속 — 현재 ×' + spdNow + ' · 누르면 ×1 → ×2 → ×4 순환">⏩ ×' + spdNow + '</button>' : '';
    const interLock = !!B.autoFast;
    const pcCd = interCdLeft('pincer'), rpCd = interCdLeft('repair');
    const interBtn = function (act, icon, label, cd, tip) {
      if (B.ended || B.phase !== 'ally') return '';
      const dis = interLock || cd > 0;
      return '<button class="btn bt3-inter' + (dis ? ' off' : '') + '" data-act="' + act + '"' + (dis ? ' disabled' : '') + ' title="' + C.esc(tip) + '">' + icon + ' ' + label + (cd > 0 ? ' (' + cd + '턴)' : (interLock ? ' ⚡' : '')) + '</button>';
    };
    const pincerBtn = interBtn('inter-pincer', '🤝', '협공 지시', pcCd, '협공 지시 — 자동 전투 중에도 즉시! 현재 협공 대상에게 아군 전원이 추가 타격(대상 최대 병력의 35% 상한 · 최소 1 HP)·사기 -16 · 쿨다운 ' + INTER_CD + '턴 · 사용 시 지휘 보너스 +' + INTER_GOLD + 'G (즉시 결착 중에는 사용 불가)');
    const repairBtn = interBtn('inter-repair', '🩹', '긴급 정비', rpCd, '긴급 정비 — 자동 전투 중에도 즉시! 아군 전원 병력 +18%·사기 +12 회복 · 쿨다운 ' + INTER_CD + '턴 · 사용 시 지휘 보너스 +' + INTER_GOLD + 'G (즉시 결착 중에는 사용 불가)');
    box.innerHTML = html + autoBtn + stratBtn + speedBtn + pincerBtn + repairBtn + fastBtn + ((html || autoBtn) ? '<button class="bt3-btn bt3-fold" data-act="fold-bottom" title="하단 바 접기 (B)">▼ 접기</button>' : '');
    renderCancelWrap();
    positionCancelWrap();
  }
  // v4.2 — 취소·철회 랩을 액션바 실제 높이 위에 붙인다 (모바일에서 액션바를 덮지 않게)
  function positionCancelWrap() {
    const act = el('bt-actions'), cw = el('bt-cancel-wrap'), scr = el('screen-battle');
    if (!act || !cw) return;
    if (scr && scr.classList.contains('bar-bottom-collapsed')) { cw.style.bottom = ''; return; }
    const ar = act.getBoundingClientRect();
    if (ar.height > 0) cw.style.bottom = Math.max(0, Math.round(root.innerHeight - ar.top + 8)) + 'px';
    else cw.style.bottom = '';
  }
  // v4.2 — 「대기」 확인: 마지막 아군이면 적군 페이즈로 넘어감을 확인받고, 아니면 바로 행동 종료
  function requestWait(u) {
    if (!B || !u || B.busy || B.ended || B.phase !== 'ally') return;
    const others = alive('ally').filter(function (x) { return x.uid !== u.uid && !x.acted && !(x.confuse > 0); });
    if (others.length > 0) {
      toast('⏳ ' + u.name + ' 대기 — 행동 종료 (남은 아군 ' + others.length + '명)');
      finishUnitTurn(u);
      return;
    }
    YG.UI.modal('<div class="confirm wait-confirm"><b>' + C.esc(u.name) + '</b> 대기 — 이 장수의 행동을 마칩니다.<br><small>' + (u.moved ? '이동한 자리에 그대로 머뭅니다.' : '이동·공격 없이 제자리에 머뭅니다.') + '</small><br><small class="wait-warn">남은 아군이 없어 <b>적군 페이즈로 넘어갑니다</b>.</small></div>' +
      '<div class="m-btns"><button class="btn wait-btn" data-wait-yes="1">⏳ 대기하고 적군 턴으로 ▶</button><button class="btn" data-close="1">취소 — 계속 행동</button></div>');
    YG.UI.bindModal(function (ev) {
      const y = ev.target.closest('[data-wait-yes]'); if (!y) return;
      YG.UI.closeModal(); finishUnitTurn(u);
    });
  }
  // v3.5 — 행동 모드와 무관하게 항상 보이는 취소·행동 철회 버튼 (모바일·데스크톱 공통)
  function renderCancelWrap() {
    const box = el('bt-cancel-wrap'); if (!box) return;
    const sel = selUnit();
    if (!B || B.ended || B.busy || B.phase !== 'ally' || !sel) { box.innerHTML = ''; box.style.display = 'none'; return; }
    const targeting = (B.mode === 'attack' || B.mode === 'duel' || B.mode === 'strategy' || B.mode === 'strategyTarget' || B.mode === 'item');
    const canUndo = sel.moved && !sel.acted;
    let html = '';
    if (targeting) html += '<button class="btn red cw-btn" data-cact="back">✖ 취소</button>';
    if (canUndo) html += '<button class="btn gold cw-btn undo-btn" data-cact="undo">↩ 행동 철회</button>';
    if (B.mode === 'select' || (B.mode === 'moved' && !canUndo)) html += '<button class="btn cw-btn" data-cact="cancel">✖ 선택 취소</button>';
    box.innerHTML = html; box.style.display = html ? 'flex' : 'none';
  }
  function updateTileInfo(tx, ty) {
    const n = el('bt-terrain-name'), d = el('bt-terrain-def'), x = el('bt-terrain-extra');
    if (tx == null || ty == null || !inBounds(tx, ty)) { if (n) n.textContent = '—'; if (d) d.textContent = ''; if (x) x.textContent = ''; return; }
    const t = terrAt(tx, ty), uu = unitAt(tx, ty);
    if (n) n.textContent = t.name;
    if (d) d.textContent = '방어 ' + t.def + '%' + (V3.walkable(B.grid[ty][tx]) ? '' : ' · 통행 불가') + (uu ? ' · ' + uu.name : '');
    if (x) x.textContent = '좌표 ' + String.fromCharCode(65 + tx) + (ty + 1);
  }
  // v4.3 — 정보 패널(mm 박스·장수 카드·상단 안내·로그)이 '유닛·이동 칸·공격/책략 대상 칸'을 절대 가리지 않도록:
  //   가려지면 다른 모서리로 옮기고, 그래도 안 되면 컴팩트(mini) → 숨김(hud-hide). 모든 정보 패널은 pointer-events:none(클릭 통과).
  function updateCardFlip(u) {
    const hud = document.querySelector('#screen-battle .bt3-hud'), card = el('bt-card'), mm = el('bt-mm-box');
    const stage = el('bt-stage');
    if (!hud || !card || !stage || !B || !B.cw) return;
    const sr = stage.getBoundingClientRect(); if (!sr.width) return;
    const cells = []; const seen = {};
    const add = function (x, y) { if (!inBounds(x, y)) return; const k = x + ',' + y; if (seen[k]) return; seen[k] = 1; cells.push([x, y]); };
    B.units.forEach(function (uu) { if (uu.alive) add(uu.x, uu.y); });
    if (B.sel && B.mode === 'select' && B.reach && B.reach.dist) Object.keys(B.reach.dist).forEach(function (k) { const p = k.split(','); add(+p[0], +p[1]); });
    if (B.targetTiles) Object.keys(B.targetTiles).forEach(function (k) { const p = k.split(','); add(+p[0], +p[1]); });
    if (B.stratTiles) Object.keys(B.stratTiles).forEach(function (k) { const p = k.split(','); add(+p[0], +p[1]); });
    if (B.mode === 'strategyTarget') (B.stratTargets || []).forEach(function (tg) { add(tg.x, tg.y); });
    const half = TILE * B.view.zoom * 0.5 + 2;
    const rects = cells.map(function (c) { const p = tileToClient(c[0], c[1]); return { l: p[0] - half, t: p[1] - half, r: p[0] + half, b: p[1] + half }; });
    const hitCells = function (l, t, w, h) { const r = l + w, b = t + h; for (let i = 0; i < rects.length; i++) { const q = rects[i]; if (q.l < r && q.r > l && q.t < b && q.b > t) return true; } return false; };
    const hitBox = function (l, t, w, h, box) { return !!box && box.l < l + w && box.r > l && box.t < t + h && box.b > t; };
    const land = isLandPanel();
    const mob = B.cw < 720 || land;
    const gap = mob ? 6 : 10;
    // 하단에 떠 있는 조작 바(행동 바 · 취소/철회 바 · 접힘 칩) 중 가장 위를 기준으로 카드·미니맵을 그 위에 배치 (버튼과 겹침 방지)
    let botTop = sr.bottom;
    [el('bt-actions'), el('bt-cancel-wrap'), el('bt-botdock')].forEach(function (e) {
      if (!e) return;
      const cs = root.getComputedStyle ? root.getComputedStyle(e) : null;
      if (cs && (cs.display === 'none' || cs.visibility === 'hidden')) return;
      const r = e.getBoundingClientRect(); if (r.height > 0 && r.width > 0) botTop = Math.min(botTop, r.top);
    });
    const botPad = Math.max(6, Math.round(sr.bottom - botTop) + 8);
    positionZoom(sr, land);
    const setPos = function (elm, l, t) { elm.style.left = Math.round(l - sr.left) + 'px'; elm.style.top = Math.round(t - sr.top) + 'px'; elm.style.right = 'auto'; elm.style.bottom = 'auto'; };
    const clearPos = function (elm) { elm.style.left = ''; elm.style.top = ''; elm.style.right = ''; elm.style.bottom = ''; };
    const place = function (w, h, cands, avoid) {
      for (let i = 0; i < cands.length; i++) {
        const l = cands[i][0], t = cands[i][1];
        if (hitCells(l, t, w, h)) continue;
        if (avoid.some(function (bx) { return hitBox(l, t, w, h, bx); })) continue;
        return [l, t];
      }
      return null;
    };
    // 조작 버튼(줌·전체) 자리는 패널이 피한다
    let zoomBox = null;
    ['bt-zoom-in', 'bt-zoom-out', 'bt-zoom-fit'].forEach(function (id) {
      const e = el(id); if (!e) return; const r = e.getBoundingClientRect(); if (!r.width || !r.height) return;
      if (!zoomBox) zoomBox = { l: r.left, t: r.top, r: r.right, b: r.bottom };
      else { zoomBox.l = Math.min(zoomBox.l, r.left); zoomBox.t = Math.min(zoomBox.t, r.top); zoomBox.r = Math.max(zoomBox.r, r.right); zoomBox.b = Math.max(zoomBox.b, r.bottom); }
    });
    // v4.9 — 상단 고정 자동 버튼(#bt-auto-fixed) 박스 — 카드가 이 자리를 비킨다
    const afBtn = el('bt-auto-fixed');
    let afBox = null;
    if (afBtn && !afBtn.hidden) { const ar2 = afBtn.getBoundingClientRect(); if (ar2.width && ar2.height) afBox = { l: ar2.left, t: ar2.top, r: ar2.right, b: ar2.bottom }; }
    const afH = afBox ? Math.max(0, Math.round(afBox.b - sr.top) + 4) : 0;
    const avoidBase = (zoomBox ? [{ l: zoomBox.l - 4, t: zoomBox.t - 4, r: zoomBox.r + 4, b: zoomBox.b + 4 }] : []).concat(afBox ? [{ l: afBox.l - 3, t: afBox.t - 3, r: afBox.r + 3, b: afBox.b + 3 }] : []);
    // ① 장수 카드 — 선택/조회 중인 장수가 있을 때만 표시
    const hasCard = !!u && card.innerHTML.replace(/\s/g, '') !== '';
    let cardBox = null;
    if (hasCard && land) {
      // 가로 2단: 카드는 오른쪽 패널의 미니맵 아래 고정 (카메라가 오른쪽 패널을 피해 그리므로 유닛을 가리지 않는다)
      card.classList.remove('hud-hide', 'mini'); clearPos(card);
      const cr0 = card.getBoundingClientRect(); cardBox = { l: cr0.left, t: cr0.top, r: cr0.right, b: cr0.bottom };
    } else if (hasCard) {
      card.classList.remove('hud-hide', 'mini'); clearPos(card);
      let w = card.offsetWidth, h = card.offsetHeight;
      let cands = [[sr.right - gap - w, sr.top + gap + afH], [sr.right - gap - w, sr.top + gap], [sr.left + gap, sr.top + gap], [sr.right - gap - w, sr.bottom - botPad - h], [sr.left + gap, sr.bottom - botPad - h]];
      let pos = place(w, h, cands, avoidBase);
      if (!pos) {
        card.classList.add('mini'); w = card.offsetWidth; h = card.offsetHeight;
        cands = [[sr.right - gap - w, sr.top + gap + afH], [sr.right - gap - w, sr.top + gap], [sr.left + gap, sr.top + gap], [sr.right - gap - w, sr.bottom - botPad - h], [sr.left + gap, sr.bottom - botPad - h]];
        pos = place(w, h, cands, avoidBase);
      }
      if (pos) { setPos(card, pos[0], pos[1]); cardBox = { l: pos[0], t: pos[1], r: pos[0] + w, b: pos[1] + h }; card.classList.remove('hud-hide'); }
      else card.classList.add('hud-hide');
    } else card.classList.add('hud-hide');
    // ② 미니맵·지형 박스 — 모바일은 상단 여백 예약(좌상단 고정), 데스크톱은 가리면 다른 모서리로/숨김
    let mmBox = null;
    if (mm) {
      if (mob) { mm.classList.remove('hud-hide'); clearPos(mm); }
      else {
        mm.classList.remove('hud-hide'); clearPos(mm);
        const w = mm.offsetWidth, h = mm.offsetHeight;
        const candsMm = [[sr.left + gap, sr.top + gap], [sr.right - gap - w, sr.top + gap], [sr.left + gap, sr.bottom - botPad - h], [sr.right - gap - w, sr.bottom - botPad - h]];
        const posMm = place(w, h, candsMm, cardBox ? [cardBox].concat(avoidBase) : avoidBase);
        if (posMm) { setPos(mm, posMm[0], posMm[1]); mmBox = { l: posMm[0], t: posMm[1], r: posMm[0] + w, b: posMm[1] + h }; }
        else mm.classList.add('hud-hide');
      }
    }
    // ③ 상단 안내(hint)·전투 로그 — 유닛/이동 칸(또는 미니맵 박스)과 겹치면 잠시 투명하게
    [el('bt-hint'), el('bt-log')].forEach(function (elm) {
      if (!elm) return;
      const cs = root.getComputedStyle ? root.getComputedStyle(elm) : null;
      if (cs && cs.display === 'none') { elm.classList.remove('hud-off'); return; }
      const r = elm.getBoundingClientRect(); if (!r.width || !r.height) { elm.classList.remove('hud-off'); return; }
      const hitsPanel = (elm.id === 'bt-log' || land) && ((cardBox && hitBox(r.left, r.top, r.width, r.height, cardBox)) || (mmBox && hitBox(r.left, r.top, r.width, r.height, mmBox)));
      elm.classList.toggle('hud-off', hitsPanel || hitCells(r.left, r.top, r.width, r.height));
    });
  }
  // v4.5 — 세로 모드: 줌(＋/－/전체) 버튼을 하단 행동 바·취소 바·접힘 칩 중 가장 위 위로 올려 '전체'가 가려지지 않게 한다
  function positionZoom(sr, land) {
    const zoomEl = document.querySelector('#screen-battle .bt3-zoom'); if (!zoomEl) return;
    if (land) { zoomEl.style.bottom = ''; return; }
    let botTop = sr ? sr.bottom : 0;
    [el('bt-actions'), el('bt-cancelwrap'), el('bt-botdock')].forEach(function (e) {
      if (!e) return;
      const cs = root.getComputedStyle ? root.getComputedStyle(e) : null;
      if (cs && (cs.display === 'none' || cs.visibility === 'hidden')) return;
      const r = e.getBoundingClientRect(); if (r.height > 0 && r.width > 0) botTop = Math.min(botTop, r.top);
    });
    const bottom = Math.max(6, Math.round((sr ? sr.bottom : root.innerHeight) - botTop) + 8);
    zoomEl.style.bottom = bottom + 'px';
  }
  // v4.9 — 상단 고정 자동 전투 버튼(#bt-auto-fixed): 아군·적군 페이즈 모두, 상단 바를 접어도 항상 보인다
  // v4.10 — 일시정지(턴 시작·위기) 중에도 버튼 문구는 '⏸ 자동 OFF' 그대로(누르면 수동 복귀), 테두리만 점멸해 멈춤 상태를 알린다
  // v4.16 — 자동 루프의 실제 상태: off(꺼짐) · running(진행 중) · paused(일시정지 또는 예약 누락)
  //   표시가 상태와 어긋나지 않도록 'B.auto'만 보지 않고 autoHold·예약 타이머·busy·페이즈를 함께 본다.
  function autoLoopState() {
    if (!B || !B.auto || B.ended) return 'off';
    if (B.autoHold) return 'paused';
    return 'running';
  }
  Battle.autoLoopState = autoLoopState;
  function renderAutoFixed() {
    const btn = el('bt-auto-fixed'); if (!btn) return;
    const show = !!(B && !B.ended);
    if (btn.hidden === show) btn.hidden = !show;
    // v4.16 — 아군 페이즈인데 예약 타이머가 비어 있으면(중단된 채 '진행 중'으로 남던 상태) 여기서 바로 다시 예약해 실제 루프와 표시를 일치시킨다
    if (B && B.auto && !B.ended && !B.autoHold && B.phase === 'ally' && !B.busy && !autoTimer && YG.UI.currentScreen() === 'battle') scheduleAuto(autoGapMs());
    const autoSt = autoLoopState();
    const on = autoSt !== 'off';
    const txt = autoSt === 'running' ? '⏸ 자동 진행 중' : (autoSt === 'paused' ? '▶ 자동 계속' : '⏩ 자동 시작');
    if (btn.textContent !== txt) btn.textContent = txt;
    btn.classList.toggle('on', autoSt === 'running');
    btn.classList.toggle('held', autoSt === 'paused');
    btn.classList.toggle('paused', autoSt === 'paused');
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btn.setAttribute('data-auto-state', autoSt);
    // v4.16: 표기·동작을 상태와 일치 — 진행 중=누르면 끄기 / 일시정지=누르면 이어서 진행 / 꺼짐=누르면 시작
    btn.title = autoSt === 'running' ? '자동 전투 진행 중 — 누르면 끄고 즉시 수동 조작으로 복귀' : (autoSt === 'paused' ? '자동 전투 일시정지 — 누르면 이어서 자동 진행 (끄려면 하단 ✋ 직접 지휘)' : (B.autoPauseTurn ? '자동 전투 꺼짐 — 누르면 시작 (⋯ 메뉴의 ⏸ 턴 시작 멈춤이 켜져 있어 새 아군 턴마다 멈춥니다)' : '자동 전투 꺼짐 — 누르면 아군 AI가 전투 끝까지 연속 진행 (턴 시작 일시정지 없음 · 위기 직전에만 멈춤)'));
    // v4.10 — 세로 안내(hint) 유동 폭: 자동 버튼 왼쪽 가장자리까지 비워 두는 거리(--af-r)를 실제 버튼 위치로 계산
    const st = el('bt-stage');
    if (st) { const r = btn.getBoundingClientRect(); if (r.width) { const vw = root.innerWidth || document.documentElement.clientWidth || 0; if (vw) st.style.setProperty('--af-r', Math.round(vw - r.left + 4) + 'px'); } }
  }
  // v4.11 — 페이즈 전환 배너(중앙 오버레이 · 클릭 통과 · 약 0.9초 페이드 인/아웃): 제 N턴 · 아군 턴 / 제 N턴 · 적군 턴
  let phaseBannerTimer = null;
  function hidePhaseBanner() { const b = el('bt-phasebanner'); if (b) b.classList.remove('on'); if (phaseBannerTimer) { clearTimeout(phaseBannerTimer); phaseBannerTimer = null; } }
  function showPhaseBanner(phase) {
    const b = el('bt-phasebanner'); if (!b || !B) return null;
    const isEnemy = phase === 'enemy';
    const turn = B.turn;
    b.textContent = '제 ' + turn + '턴 · ' + (isEnemy ? '적군 턴' : '아군 턴');
    b.className = 'bt3-phasebanner ' + (isEnemy ? 'enemy' : 'ally');
    void b.offsetWidth;   // 애니메이션 재시작
    b.classList.add('on');
    if (phaseBannerTimer) clearTimeout(phaseBannerTimer);
    phaseBannerTimer = setTimeout(function () { const e = el('bt-phasebanner'); if (e) e.classList.remove('on'); phaseBannerTimer = null; }, 920);
    B.phaseBanner = { phase: isEnemy ? 'enemy' : 'ally', turn: turn, text: b.textContent, t: Date.now() };
    return B.phaseBanner;
  }
  Battle.showPhaseBanner = showPhaseBanner;
  function renderBattle() {
    if (!B) return;
    const q = function (id) { return el(id); };    if (q('bt-battle-name')) q('bt-battle-name').textContent = B.title;
    if (q('bt-sub')) q('bt-sub').textContent = B.sub || '';
    // v4.8 — 좁은 폭(≤520px)에서는 짧은 라벨로 바꿔 '적 N'까지 전 항목이 잘리지 않게 한다
    if (q('bt-turn')) q('bt-turn').innerHTML = '<span class="tt-full">제 ' + B.turn + '턴 / ' + B.maxTurns + '</span><span class="tt-mini">' + B.turn + '/' + B.maxTurns + '</span>';
    const ph = q('bt-phase'); if (ph) { ph.innerHTML = '<span class="pf-full">' + (B.phase === 'ally' ? '아군 페이즈' : '적군 페이즈') + '</span><span class="pf-mini">' + (B.phase === 'ally' ? '아군' : '적군') + '</span>'; ph.className = 'bt3-phase ' + B.phase; }
    const w = weatherNow();
    const wb = q('bt-weather');
    if (wb) {
      wb.innerHTML = '<span class="wx-ic">' + w.icon + '</span><span class="wx-nm"> ' + w.name + '</span>';
      wb.title = '날씨: ' + w.name + ' · ' + V3.weatherLeft(B.turn) + '턴 뒤 ' + V3.weather[V3.nextWeather(B.turn)].name + ' · 화계 ×' + w.fire.toFixed(2) + ' · 수계 ×' + w.water.toFixed(2);
      wb.className = 'bt3-chip weather w-' + w.key;
    }
    // v4.8 — 턴/페이즈/자동전투 상태가 바뀌면 이전 상태의 토스트(예: '이미 행동 완료')를 즉시 걷어낸다
    // v4.16: 협공·긴급 정비 효과 토스트는 페이즈가 바로 바뀌어도 2.6초 동안 유지(지휘 개입 결과를 놓치지 않게)
    if (YG.UI && YG.UI._toastCtx != null && YG.UI._toastCtx !== autoCtxKey() && !(YG.UI._toastKeepUntil && Date.now() < YG.UI._toastKeepUntil) && YG.UI.hideToast) YG.UI.hideToast();
    if (q('bt-ally-count')) q('bt-ally-count').textContent = String(alive('ally').length);
    if (q('bt-enemy-count')) q('bt-enemy-count').textContent = String(alive('enemy').length);
    const db = q('bt-danger'); if (db) db.setAttribute('aria-pressed', B.dangerOn ? 'true' : 'false');
    const apb = q('bt-autopause'); if (apb) apb.setAttribute('aria-pressed', B.autoPauseTurn === true ? 'true' : 'false');
    const asb = q('bt-autoslow'); if (asb) asb.setAttribute('aria-pressed', B.autoSlow ? 'true' : 'false');
    // v4.12 — 자동 전투 전략 세그 버튼 상태 동기화
    const stSeg = q('bt-strategy-seg');
    if (stSeg) Array.prototype.forEach.call(stSeg.children, function (b) {
      const on = (b.dataset.strat === normStrategy(B.autoStrategy));
      b.classList.toggle('active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    const stLbl = q('bt-strategy-cur'); if (stLbl) stLbl.textContent = STRATEGY_LABEL[normStrategy(B.autoStrategy)];
    const asp = q('bt-autospeed'); if (asp) { const sp0 = (B.autoSpeed === 2 || B.autoSpeed === 4) ? B.autoSpeed : 1; asp.setAttribute('aria-pressed', sp0 > 1 ? 'true' : 'false'); asp.textContent = '⏩ 자동 배속 ×' + sp0; asp.title = '자동 배속 — 현재 ×' + sp0 + ' · 누르면 ×1 → ×2 → ×4 순환'; }
    const fxSeg = q('bt-fx-seg');
    if (fxSeg) Array.prototype.forEach.call(fxSeg.children, function (b) { b.classList.toggle('active', Number(b.dataset.fx) === B.fx); });
    let cu = null;
    if (B.sel) cu = unitByUid(B.sel);
    else if (B.inspect) cu = unitByUid(B.inspect);
    const card = q('bt-card'); if (card) card.innerHTML = unitCardHTML(cu);
    updateCardFlip(cu);
    const hint = q('bt-hint'); if (hint) hint.textContent = hintText();
    const hv = B.hover || (cu ? { x: cu.x, y: cu.y } : null);
    if (hv) updateTileInfo(hv.x, hv.y); else updateTileInfo(null, null);
    renderMinimap();
    renderActions();
    renderAutoFixed();
    applyBars();
    measureHud(); syncCameraFit();
    if (B.ready) updateCardFlip(cu);
    positionZoom(el('bt-stage') ? el('bt-stage').getBoundingClientRect() : null, isLandPanel());
    // 취소·철회 바 등은 이 함수 뒤에 표시되므로, 한 프레임 뒤 한 번 더 계산해 줌 버튼이 가려지지 않게 한다
    requestAnimationFrame(function () { if (B) positionZoom(el('bt-stage') ? el('bt-stage').getBoundingClientRect() : null, isLandPanel()); });
    if (B._zoomT) clearTimeout(B._zoomT);
    B._zoomT = setTimeout(function () { if (B) positionZoom(el('bt-stage') ? el('bt-stage').getBoundingClientRect() : null, isLandPanel()); }, 140);
  }

  // ---------- 공격 예측 창 ----------
  function previewData(att, def, moveTile) {
    const tdef = terrAt(def.x, def.y);
    const ax = moveTile ? moveTile.tx : att.x, ay = moveTile ? moveTile.ty : att.y;
    const atkDist = mdist(ax, ay, def.x, def.y);
    const info = calcDamage(att, def, tdef.def, { dist: atkDist, forceCrit: false });
    const defLeft = Math.max(0, def.hp - info.dmg);
    const willKill = defLeft <= 0;
    const canCounter = !willKill && canCounterFrom(def, atkDist);
    let counter = null;
    if (canCounter) {
      const c0 = calcDamage(def, att, terrAt(ax, ay).def, { dist: atkDist, forceCrit: false });
      const cd = Math.max(1, Math.round(c0.dmg * 0.7));
      counter = { dmg: cd, attLeft: Math.max(0, att.hp - cd), crit: c0.crit, aff: c0.aff };
    }
    const gain = (att.side === 'ally') ? (C.HIT_EXP + (willKill ? C.defeatExp(att.lv, def.lv) : 0)) : 0;
    const expNow = att.rt ? (att.rt.exp || 0) : 0, need = C.expNeed(att.lv);
    let after = expNow + gain, lvUps = 0, simLv = att.lv, simExp = after;
    while (simExp >= C.expNeed(simLv) && lvUps < 5) { simExp -= C.expNeed(simLv); simLv++; lvUps++; }
    return { tdef: tdef, info: info, defLeft: defLeft, willKill: willKill, counter: counter, gain: gain, expNow: expNow, after: after, need: need, lvUps: lvUps, simLv: simLv, simExp: simExp, aff: info.aff };
  }
  function pvSideHTML(u, extra) {
    return '<div class="pv-side ' + u.side + '"><div class="pv-port">' + portraitOfUnit(u) + '</div><div class="pv-name">' + C.esc(u.name) + '</div><div class="pv-cls">Lv ' + u.lv + ' ' + u.cls.name + '</div><div class="pv-troops">' + (extra || ('병력 ' + u.hp + '/' + u.maxHp)) + '</div></div>';
  }
  function openAttackPreview(att, def, moveTile) {
    const pv = previewData(att, def, moveTile);
    const c = pv.counter, info = pv.info, terr = pv.tdef;
    const rows = [];
    rows.push('<div class="pv-row dmg"><span class="k">예상 피해</span><span class="v big">-' + info.dmg + (info.crit ? ' ★회심' : '') + '</span></div>');
    rows.push('<div class="pv-row"><span class="k">' + C.esc(def.name) + ' 잔여 병력</span><span class="v ' + (pv.willKill ? 'good' : '') + '">' + def.hp + ' → ' + pv.defLeft + (pv.willKill ? ' (격파)' : '') + '</span></div>');
    rows.push(c ? '<div class="pv-row counter"><span class="k">반격</span><span class="v bad">있음 · -' + c.dmg + (c.crit ? ' ★' : '') + ' (' + C.esc(att.name) + ' ' + att.hp + ' → ' + c.attLeft + ')</span></div>'
      : '<div class="pv-row"><span class="k">반격</span><span class="v good">없음</span></div>');
    rows.push('<div class="pv-row"><span class="k">지형 보정</span><span class="v">' + terr.name + ' · 방어 ' + terr.def + '%' + (terr.def > 0 ? ' (피해 -' + terr.def + '% 적용)' : '') + '</span></div>');
    if (pv.aff) rows.push('<div class="pv-row"><span class="k">상성</span><span class="v ' + (pv.aff.kind === 'up' ? 'good' : (pv.aff.kind === 'down' ? 'bad' : '')) + '">' + pv.aff.text + '</span></div>');
    if (att.side === 'ally') {
      const expTxt = 'EXP +' + pv.gain + ' → ' + pv.after + '/' + pv.need + (pv.lvUps ? ' ★레벨업! Lv ' + pv.simLv + ' (잔여 ' + pv.simExp + '/' + C.expNeed(pv.simLv) + ')' : '');
      rows.push('<div class="pv-row exp"><span class="k">획득 경험치</span><span class="v">' + C.esc(att.name) + ' ' + expTxt + '</span></div>');
    }
    const warn = pv.willKill ? '<div class="pv-warn">★ 예상 격파! ' + C.esc(def.name) + ' 부대가 무너진다</div>'
      : (c && c.attLeft <= 0 ? '<div class="pv-warn danger">⚠ 반격으로 ' + C.esc(att.name) + ' 부대가 격파될 수 있다!</div>' : '');
    const html = '<div class="m-title">⚔ 공격 예측</div>' +
      '<div class="pv-vs">' + pvSideHTML(att, moveTile ? ('이동 → ' + String.fromCharCode(65 + moveTile.tx) + (moveTile.ty + 1)) : null) + '<div class="pv-arrow">➤</div>' + pvSideHTML(def) + '</div>' +
      '<div class="pv-rows">' + rows.join('') + '</div>' + warn +
      '<div class="m-btns"><button class="btn red big" data-pv="ok">⚔ 공격 실행</button><button class="btn" data-pv="cancel">취소</button></div>';
    B.pendingAttack = { attUid: att.uid, defUid: def.uid, tx: moveTile ? moveTile.tx : null, ty: moveTile ? moveTile.ty : null };
    UI_modal(html, 'bt3-pv');
    YG.UI.bindModal(function (ev) {
      const b = ev.target.closest ? ev.target.closest('[data-pv]') : null; if (!b) return;
      if (b.dataset.pv === 'cancel') { YG.UI.closeModal(); B.pendingAttack = null; renderBattle(); return; }
      if (b.dataset.pv === 'ok') { YG.UI.closeModal(); confirmPendingAttack(); }
    });
  }
  function UI_modal(html, cls) { YG.UI.modal(html, { cls: cls || '' }); }
  function confirmPendingAttack() {
    const pa = B && B.pendingAttack; if (!pa) return;
    B.pendingAttack = null;
    const att = unitByUid(pa.attUid), def = unitByUid(pa.defUid); if (!att || !def) return;
    const go = async function () {
      B.mode = 'busy'; B.busy = true; renderBattle();
      if (pa.tx != null && (att.x !== pa.tx || att.y !== pa.ty)) {
        await moveUnitAnimated(att, pa.tx, pa.ty);
      }
      await doAttack(att, def);
      finishUnitTurn(att);
    };
    go();
  }
  Battle.openAttackPreview = openAttackPreview;
  Battle.previewData = previewData;
  async function moveUnitAnimated(u, tx, ty) {
    const from = { x: u.x, y: u.y };
    const reach = computeReach(u);
    const path = computePath(reach, u, tx, ty) || [{ x: u.x, y: u.y }, { x: tx, y: ty }];
    if (B.fx >= 1 && path.length > 1) {
      B.mode = 'busy';
      const spd = B.autoFast ? 12 : autoSpeedMul();
      const seg = Math.round((B.fx >= 2 ? 105 : 125) / spd);
      await new Promise(function (res) {
        u.anim = { type: 'move', path: path, start: perfNow(), seg: seg };
        setTimeout(function () { if (u.anim && u.anim.type === 'move') u.anim = null; u.px = (tx + 0.5) * TILE; u.py = (ty + 0.5) * TILE; res(); }, (path.length - 1) * seg + 30);
      });
    }
    u.x = tx; u.y = ty; syncPx(u);
    C.sfx('move');
    return from;
  }

  // ---------- 선택/이동/입력 ----------
  function clearSel() { B.sel = null; B.mode = 'idle'; B.reach = null; B.moveSet = {}; B.atkMap = {}; B.atkTiles = {}; B.stratTiles = {}; B.stratId = null; B.stratTargets = []; B.hoverTarget = null; B.pathPreview = null; B.hoverRangeTiles = null; B.targetTiles = null; B.suggestTile = null; }
  function attackTileSetOf(u) {
    const set = {}; const rng = effRange(u), minR = effMinRange(u);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const d = mdist(x, y, u.x, u.y); if (d >= minR && d <= rng) set[x + ',' + y] = 1; }
    return set;
  }
  function refreshTiles(u) {
    B.reach = computeReach(u);
    B.atkMap = computeAttackMap(u, B.reach);
    B.moveSet = {}; B.reach.stand.forEach(function (t) { B.moveSet[t[0] + ',' + t[1]] = 1; });
    B.atkTiles = {};
    Object.keys(B.atkMap).forEach(function (uid) { const t = B.atkMap[uid]; const tu = unitByUid(uid); if (tu) B.atkTiles[tu.x + ',' + tu.y] = 1; });
    B.stratTiles = computeStratTiles(u, B.reach);
    B.targetTiles = attackTileSetOf(u);
    // v4.8 — 가장 가까운 적 방향 추천 이동 칸(실제 이동 비용 거리장 기준)
    B.suggestTile = null;
    try { const sg = bestAllyAdvance(u, B.reach); if (sg && (sg.x !== u.x || sg.y !== u.y)) B.suggestTile = { x: sg.x, y: sg.y }; } catch (e) { B.suggestTile = null; }
  }
  function selectUnit(u) {
    if (!u || u.side !== 'ally' || u.acted || u.confuse > 0) {
      if (u && u.side === 'ally' && u.confuse > 0) toast(u.name + '은(는) 혼란 상태라 움직일 수 없다');
      if (u && u.side === 'ally' && u.acted) toast('⏳ ' + u.name + ' — 이번 턴 이미 행동 완료 (다음 턴에 다시 움직일 수 있음)');
      if (u) { B.inspect = u.uid; renderBattle(); }
      return;
    }
    clearSel();
    B.sel = u.uid; B.inspect = null; B.hover = { x: u.x, y: u.y };
    if (u.moved) {
      // 이미 이동한 장수 — 다시 선택하면 행동 메뉴(moved)부터 (재이동 불가, ↩ 행동 철회로 되돌리기 가능)
      B.mode = 'moved'; B.targetTiles = attackTileSetOf(u); B.reach = null; B.moveSet = {}; B.atkMap = {}; B.atkTiles = {}; B.stratTiles = {};
    } else {
      if (u.moveStartX == null || u.moveStartY == null) { u.moveStartX = u.x; u.moveStartY = u.y; }
      B.mode = 'select'; refreshTiles(u);
    }
    C.sfx('select');
    panToUnit(u);
    renderBattle();
  }
  // v3.5 — 이동 철회: 아직 공격·책략·아이템·대기를 확정하지 않았으면 출발 좌표로 즉시 복귀
  function undoMove(u) {
    if (!B || !u || u.side !== 'ally' || !u.moved || u.acted || u.moveStartX == null || u.moveStartY == null) return false;
    const bx = u.moveStartX, by = u.moveStartY;
    u.x = bx; u.y = by; syncPx(u); u.moved = false;
    clearSel(); B.sel = u.uid; B.mode = 'select'; B.inspect = null; B.hover = { x: bx, y: by };
    refreshTiles(u); panToUnit(u); C.sfx('click');
    blog(u.name + ' 행동 철회 — ' + String.fromCharCode(65 + bx) + (by + 1) + ' (' + terrAt(bx, by).name + ')로 복귀');
    toast('↩ ' + u.name + ' 이동을 취소했습니다 — 원래 자리로 복귀');
    renderBattle(); return true;
  }
  Battle.undoMove = undoMove;
  function handleClickTile(x, y) {
    if (!B || B.ended || B.phase !== 'ally') return;
    // v4.10 — 자동 전투 중에는 화면을 누르면(애니메이션 중이라도 · 일시정지 중에도) 즉시 해제하고 수동 복귀
    if (B.auto) autoOffByTouch();
    if (B.busy) return;
    if (!inBounds(x, y)) { return; }
    const u = unitAt(x, y);
    B.hover = { x: x, y: y };
    const sel = selUnit();
    if (B.mode === 'idle' || !sel) {
      if (u) { if (u.side === 'ally') selectUnit(u); else { clearSel(); B.inspect = u.uid; renderBattle(); } }
      else { B.inspect = null; renderBattle(); }
      return;
    }
    if (B.mode === 'select') {
      if (u && u.side === 'ally' && u.uid !== sel.uid) { selectUnit(u); return; }
      if (u && u.side === 'enemy') {
        if (B.atkMap[u.uid]) { const t = B.atkMap[u.uid]; openAttackPreview(sel, u, { tx: t.tx, ty: t.ty }); }
        else toast(attackBlockReason(sel, u) || '사거리 밖입니다 — 파란 칸으로 이동한 뒤 공격하세요');
        return;
      }
      const kk = x + ',' + y;
      if (B.moveSet[kk]) {
        if (x === sel.x && y === sel.y) { B.mode = 'moved'; B.targetTiles = attackTileSetOf(sel); B.reach = null; B.moveSet = {}; renderBattle(); return; }
        doMoveTo(sel, x, y);
        return;
      }
      return;
    }
    if (B.mode === 'moved') {
      if (u && u.side === 'enemy' && inAttackRange(sel, u)) { openAttackPreview(sel, u, null); return; }
      if (u && u.side === 'enemy' && !inAttackRange(sel, u)) { toast(attackBlockReason(sel, u)); return; }
      if (u && u.side === 'ally' && u.uid !== sel.uid) { selectUnit(u); return; }
      return;
    }
    if (B.mode === 'attack') {
      if (u && u.side === 'enemy' && inAttackRange(sel, u)) openAttackPreview(sel, u, null);
      else if (u && u.side === 'enemy') toast(attackBlockReason(sel, u));
      return;
    }
    if (B.mode === 'duel') {
      if (u && u.side === 'enemy' && dist(u, sel) === 1) {
        B.mode = 'busy'; B.busy = true; renderBattle();
        (async function () { await startDuel(sel, u, 'ally'); finishUnitTurn(sel); })();
      } else if (u && u.side === 'enemy') {
        toast('일기토는 상하좌우 인접 1칸에 적이 있을 때만 가능합니다' + (Math.abs(u.x - sel.x) === 1 && Math.abs(u.y - sel.y) === 1 ? ' (대각선 불가)' : ' (거리 ' + dist(u, sel) + '칸)'));
      }
      return;
    }
    if (B.mode === 'strategyTarget') {
      const tg = B.stratTargets.filter(function (t) { return t.x === x && t.y === y; })[0];
      if (tg) {
        const target = unitByUid(tg.uid); const sid = B.stratId;
        B.mode = 'busy'; B.busy = true; renderBattle();
        (async function () {
          if (tg.tx != null && (sel.x !== tg.tx || sel.y !== tg.ty)) {
            const from = { x: sel.x, y: sel.y };
            sel.x = tg.tx; sel.y = tg.ty; syncPx(sel); C.sfx('move'); renderBattle(); await wait(120);
            if (from.x !== tg.tx || from.y !== tg.ty) { /* 이동 후 캐스팅 */ }
          }
          await doStrategy(sel, sid, target, { auto: false });
          finishUnitTurn(sel);
        })();
      }
      return;
    }
    renderBattle();
  }
  async function doMoveTo(u, tx, ty) {
    B.mode = 'busy'; B.busy = true; B.moveSet = {}; B.pathPreview = null; B.hoverRangeTiles = null; B.targetTiles = null; renderBattle();
    // v4.2 — 행동 철회 기준점은 항상 '이번 이동을 시작한 칸'으로 갱신한다 (2턴째 이후 순간이동 방지)
    u.moveStartX = u.x; u.moveStartY = u.y;
    await moveUnitAnimated(u, tx, ty);
    u.moved = true;
    blog(u.name + ' 이동 → ' + String.fromCharCode(65 + tx) + (ty + 1) + ' (' + terrAt(tx, ty).name + ')');
    if (B.fx >= 2) addBurst(u.px, u.py + TILE * 0.3, ['#e2d2b0', '#b9a582', '#d8c8a4'], 8, 14, 0.5);
    panToUnit(u);
    // 적 본진 점령 → (성 공략 1단계면 공성전 2단계 / 그 외엔 즉시 승리)
    if (isHqEnemy(tx, ty) && !B.hqTaken.enemy) {
      B.hqTaken.enemy = true;
      if (B.kind === 'castle' && B.stage === 'field') {
        B.mode = 'busy'; B.busy = true; u.acted = true; renderBattle();
        await wait(380); beginSiegeStage(u);
        return;
      }
      u.acted = true; blog('적 본진을 점령했다!');
      finishUnitTurn(u);
      return;
    }
    B.mode = 'moved'; B.busy = false; B.reach = null; B.atkMap = {}; B.atkTiles = {}; B.stratTiles = {};
    B.targetTiles = attackTileSetOf(u);
    renderBattle();
  }
  function setHoverTile(tx, ty) {
    if (!B || B.busy || B.ended) return;
    const inb = inBounds(tx, ty);
    const kk = inb ? key(tx, ty) : '';
    if (B._hoverKey === kk) return;
    B._hoverKey = kk;
    B.hover = inb ? { x: tx, y: ty } : null;
    B.pathPreview = null; B.hoverRangeTiles = null; B.hoverTarget = null;
    const su = selUnit();
    if (inb && su && B.phase === 'ally' && !B.ended) {
      if (B.mode === 'select' && B.moveSet[kk] && !(tx === su.x && ty === su.y)) {
        B.pathPreview = computePath(B.reach, su, tx, ty);
        B.hoverRangeTiles = (function () { const set = {}; const rng = effRange(su), minR = effMinRange(su); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const d = mdist(x, y, tx, ty); if (d >= minR && d <= rng) set[x + ',' + y] = 1; } return set; })();
      }
      const u = unitAt(tx, ty);
      if (u && u.side === 'enemy' && (B.mode === 'select' || B.mode === 'moved' || B.mode === 'attack')) {
        const fromX = (B.mode === 'select' && B.atkMap[u.uid]) ? B.atkMap[u.uid].tx : su.x;
        const fromY = (B.mode === 'select' && B.atkMap[u.uid]) ? B.atkMap[u.uid].ty : su.y;
        if (mdist(u.x, u.y, fromX, fromY) >= effMinRange(su) && mdist(u.x, u.y, fromX, fromY) <= effRange(su)) {
          const pv = previewData(su, u, B.mode === 'select' && B.atkMap[u.uid] ? { tx: fromX, ty: fromY } : null);
          B.hoverTarget = { uid: u.uid, dmg: pv.info.dmg, counter: pv.counter };
        }
      } else if (u && B.mode === 'strategyTarget' && B.stratTargets.some(function (t) { return t.uid === u.uid; })) {
        B.hoverTarget = { uid: u.uid, dmg: 0, counter: null, strat: true };
      }
    }
    updateTileInfo(inb ? tx : null, inb ? ty : null);
  }

  // ---------- 버튼/캔버스/미니맵/키보드 이벤트 ----------
  const pointers = new Map();
  let drag = null, pinch = null, miniDrag = false;
  function eventPos(e) { const r = el('bt-canvas').getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
  function bindCanvas() {
    const canvas = el('bt-canvas'); if (!canvas || canvas._bound) return; canvas._bound = true;
    canvas.addEventListener('pointerdown', function (e) {
      if (!B || e.button === 2) return;
      try { canvas.setPointerCapture(e.pointerId); } catch (_) { }
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 1) { drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, lastX: e.clientX, lastY: e.clientY, moved: false, mouse: e.pointerType === 'mouse' }; pinch = null; }
      else if (pointers.size === 2) { const pts = Array.from(pointers.values()); const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y); pinch = { d0: Math.max(10, d), zoom0: B.cam.zoom }; drag = null; }
    });
    canvas.addEventListener('pointermove', function (e) {
      if (!B) return;
      if (e.pointerType === 'mouse' && pointers.size === 0) { const p = eventPos(e); const t = screenToTile(p[0], p[1]); setHoverTile(t.x, t.y); return; }
      if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && pointers.size === 2) {
        const pts = Array.from(pointers.values()); const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        B.cam.zoom = clamp(pinch.zoom0 * d / pinch.d0, B.cam.minZoom, B.cam.maxZoom); clampCam(); renderMinimap(); return;
      }
      if (drag && drag.id === e.pointerId) {
        if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > (drag.mouse ? 5 : 9)) drag.moved = true;
        if (drag.moved) { B.cam.cx -= (e.clientX - drag.lastX) / B.cam.zoom; B.cam.cy -= (e.clientY - drag.lastY) / B.cam.zoom; clampCam(); renderMinimap(); }
        drag.lastX = e.clientX; drag.lastY = e.clientY;
      }
    });
    canvas.addEventListener('wheel', function (e) {
      if (!B) return; e.preventDefault();
      const p = eventPos(e); const f = Math.exp(-e.deltaY * 0.0014); zoomAt(p[0], p[1], B.cam.zoom * f);
    }, { passive: false });
    const endPtr = function (e) {
      const wasDrag = drag && drag.id === e.pointerId && drag.moved;
      pointers.delete(e.pointerId);
      if (drag && drag.id === e.pointerId) drag = null;
      if (pointers.size < 2) pinch = null;
      if (!wasDrag && e.type === 'pointerup') {
        const modalOn = el('ov-modal') && el('ov-modal').classList.contains('on');
        if (modalOn) return;
        const p = eventPos(e); const t = screenToTile(p[0], p[1]);
        handleClickTile(t.x, t.y);
      }
    };
    canvas.addEventListener('pointerup', endPtr);
    canvas.addEventListener('pointercancel', function (e) { pointers.delete(e.pointerId); if (drag && drag.id === e.pointerId) drag = null; pinch = null; });
    canvas.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse' && pointers.size === 0) { B._hoverKey = '?'; setHoverTile(-99, -99); } });
    canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); cancelStep(); });
  }
  function bindMinimap() {
    const cv = el('bt-mini-canvas'); if (!cv || cv._bound) return; cv._bound = true;
    const jump = function (e) {
      if (!B) return;
      const r = cv.getBoundingClientRect();
      const mx = (e.clientX - r.left) / r.width * W, my = (e.clientY - r.top) / r.height * H;
      B.cam.cx = clamp(mx, 0, W) * TILE; B.cam.cy = clamp(my, 0, H) * TILE; clampCam(); renderMinimap();
      snapView();
    };
    cv.addEventListener('pointerdown', function (e) { miniDrag = true; try { cv.setPointerCapture(e.pointerId); } catch (_) { } jump(e); });
    cv.addEventListener('pointermove', function (e) { if (miniDrag) jump(e); });
    window.addEventListener('pointerup', function () { miniDrag = false; });
  }
  function cancelStep() {
    if (!B || B.ended || B.busy || B.phase !== 'ally') return;
    if (B.mode === 'attack' || B.mode === 'duel' || B.mode === 'item' || B.mode === 'strategy') {
      const sel = selUnit(); B.mode = sel ? 'moved' : 'idle'; B.targetTiles = sel ? attackTileSetOf(sel) : null; B.stratId = null; renderBattle(); return;
    }
    if (B.mode === 'strategyTarget') {
      const sel = selUnit(); B.mode = B.cameFromSelect ? 'select' : 'moved'; B.stratId = null; B.stratTargets = [];
      if (sel) { if (B.mode === 'select') refreshTiles(sel); else B.targetTiles = attackTileSetOf(sel); }
      renderBattle(); return;
    }
    if (B.mode === 'select' || B.mode === 'moved') { clearSel(); renderBattle(); return; }
  }
  function bindOnce() {
    bindCanvas(); bindMinimap();
    const ab = el('bt-actions');
    if (ab && !ab._bound) {
      ab._bound = true;
      ab.addEventListener('click', function (ev) {
        const b = ev.target.closest ? ev.target.closest('button') : null; if (!b) return;
        if (b.dataset.act === 'fold-bottom') { setBarCollapsed('bottom', true); return; }
        // v4.8 — 자동 전투 토글은 진행 중(busy)에도 항상 눌러 즉시 수동 복귀할 수 있다
        if (b.dataset.act === 'auto') { if (B && !B.ended) toggleAuto(); return; }
        // v4.13 — 하단 자동 전략 1탭 순환 · 즉시 결착 (진행 중에도 동작)
        if (b.dataset.act === 'strategy-cycle') { if (B && !B.ended) { try { C.sfx('click'); } catch (e) { } cycleStrategy(); } return; }
        if (b.dataset.act === 'fast') { if (B && !B.ended) { try { C.sfx('click'); } catch (e) { } toggleFast(); } return; }
        // v4.15 — 배속 1→2→4 순환 · 자동 중 지휘 개입(협공 지시 · 긴급 정비)
        if (b.dataset.act === 'autospeed') { if (B && !B.ended) { try { C.sfx('click'); } catch (e) { } cycleAutoSpeed(); } return; }
        if (b.dataset.act === 'inter-pincer') { if (B && !B.ended) { try { C.sfx('click'); } catch (e) { } orderPincer(); } return; }
        if (b.dataset.act === 'inter-repair') { if (B && !B.ended) { try { C.sfx('click'); } catch (e) { } orderRepair(); } return; }
        // v4.10 — 자동 일시정지에서 바로 이어 가기 / 직접 지휘 전환
        if (b.dataset.act === 'auto-continue') { if (B && !B.ended) resumeAuto(); return; }
        if (b.dataset.act === 'auto-manual') { if (B && !B.ended) toggleAuto(false); return; }
        if (!B || B.busy || B.ended) return;
        const sel = selUnit();
        if (b.dataset.act) {
          const act = b.dataset.act;
          if (act === 'endturn') { if (B.phase === 'ally' && !B.busy) endAllyPhase(); return; }
          if (act === 'cancel') { clearSel(); renderBattle(); return; }
          if (act === 'back') { cancelStep(); return; }
          if (act === 'undo') { if (sel) undoMove(sel); return; }
          if (act === 'attack') { B.mode = 'attack'; B.targetTiles = attackTileSetOf(sel); renderBattle(); return; }
          if (act === 'duel') { B.mode = 'duel'; B.targetTiles = attackTileSetOf(sel); renderBattle(); return; }
          if (act === 'strategy') { B.cameFromSelect = (B.mode === 'select'); B.mode = 'strategy'; renderBattle(); return; }
          if (act === 'item') { B.mode = 'item'; renderBattle(); return; }
          if (act === 'wait') { requestWait(sel); return; }
        }
        if (b.dataset.strat && sel) {
          const sid = b.dataset.strat, st = YG.STRATEGIES[sid];
          if (sel.mp < st.mp) return;
          const fromSelect = !!B.cameFromSelect;
          B.stratId = sid; B.mode = 'strategyTarget';
          const reach = fromSelect ? computeReach(sel) : null;
          const list = stratTargetsFromSelect(sel, sid, reach);
          if (!list.length) { toast('사거리 안에 대상이 없다'); B.mode = fromSelect ? 'select' : 'moved'; B.stratId = null; if (fromSelect) refreshTiles(sel); renderBattle(); return; }
          B.stratTargets = list; C.sfx('select'); renderBattle(); return;
        }
        if (b.dataset.item && sel) {
          (async function () {
            B.busy = true; B.mode = 'busy'; renderBattle();
            const ok = await useItemInBattle(sel, b.dataset.item);
            B.busy = false;
            if (ok) finishUnitTurn(sel); else { B.mode = 'moved'; renderBattle(); }
          })();
          return;
        }
      });
    }
    const bind = function (id, fn) { const e = el(id); if (e && !e._bound) { e._bound = true; e.addEventListener('click', fn); } };
    bind('bt-danger', function () { if (!B) return; B.dangerOn = !B.dangerOn; refreshDanger(); renderBattle(); });
    // v4.10 — 자동 전투 일시정지(턴 시작) · 감속 옵션 토글
    bind('bt-autopause', function () {
      if (!B) return; B.autoPauseTurn = !B.autoPauseTurn; C.settings().autoPause = B.autoPauseTurn;
      if (C.AUTO_PREF_VERSION) C.settings().autoPrefV = C.AUTO_PREF_VERSION;
      try { localStorage.setItem('yg_settings_v3', JSON.stringify(C.settings())); } catch (e) { }
      toast(B.autoPauseTurn ? '⏸ 자동 전투: 새 아군 턴 시작마다 일시정지 (매 턴 ▶ 계속 필요)' : '▶ 자동 전투: 턴 시작 일시정지 OFF — 전투 끝까지 연속 진행');
      renderBattle();
    });
    bind('bt-autospeed', function () { if (!B) return; cycleAutoSpeed(); }); // v4.15 — ×1 → ×2 → ×4 순환
    bind('bt-autoslow', function () {
      if (!B) return; B.autoSlow = !B.autoSlow; C.settings().autoSlow = B.autoSlow;
      try { localStorage.setItem('yg_settings_v3', JSON.stringify(C.settings())); } catch (e) { }
      toast(B.autoSlow ? '🐢 자동 감속 ON — 행동 간격 ×' + AUTO_SLOW_MUL + ' (' + autoGapMs() + 'ms)' : '🐇 자동 보통 속도 — 행동 간격 ' + autoGapMs() + 'ms');
      renderBattle();
      if (B.auto && !B.autoHold && B.phase === 'ally' && !B.ended) scheduleAuto(autoGapMs());
    });
    // v4.12 — 자동 전투 전략 선택(⋯ 메뉴 3종) — 선택은 설정에 저장돼 다음 전투에도 유지
    const stSegEl = el('bt-strategy-seg');
    if (stSegEl && !stSegEl._bound) {
      stSegEl._bound = true;
      stSegEl.addEventListener('click', function (ev) {
        const b = ev.target.closest('[data-strat]'); if (!b) return;
        C.sfx('click'); setAutoStrategy(b.dataset.strat);
      });
    }
    const cw = el('bt-cancel-wrap');
    if (cw && !cw._bound) {
      cw._bound = true;
      cw.addEventListener('click', function (ev) {
        const b = ev.target.closest ? ev.target.closest('[data-cact]') : null; if (!b || !B || B.busy || B.ended) return;
        const a = b.dataset.cact;
        if (a === 'back') cancelStep();
        else if (a === 'undo') undoMove(selUnit());
        else if (a === 'cancel') { clearSel(); renderBattle(); }
      });
    }
    const seg = el('bt-fx-seg');
    if (seg && !seg._bound) {
      seg._bound = true;
      seg.addEventListener('click', function (ev) {
        const b = ev.target.closest ? ev.target.closest('button[data-fx]') : null; if (!b || !B) return;
        B.fx = Number(b.dataset.fx); C.settings().fx = B.fx; try { localStorage.setItem('yg_settings_v3', JSON.stringify(C.settings())); } catch (e) { }
        renderBattle();
      });
    }
    bind('bt-help', function () { YG.UI.showBattleHelp(); });
    const moreBtn = el('bt-more'), menuEl = el('bt-menu');
    if (moreBtn && menuEl) {
      if (!moreBtn._v44bound) {
        moreBtn._v44bound = 1;
        moreBtn.addEventListener('click', function (ev) {
          ev.stopPropagation(); ev.preventDefault();
          const open = menuEl.hidden;
          menuEl.hidden = !open;
          moreBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
          try { C.sfx('click'); } catch (e) { }
        });
        menuEl.addEventListener('click', function () { setTimeout(function () { menuEl.hidden = true; moreBtn.setAttribute('aria-expanded', 'false'); }, 0); });
        document.addEventListener('pointerdown', function (ev) {
          if (menuEl.hidden) return;
          if (menuEl.contains(ev.target) || moreBtn.contains(ev.target) || (ev.target.closest && ev.target.closest('[data-orient-btn]'))) return;
          menuEl.hidden = true; moreBtn.setAttribute('aria-expanded', 'false');
        });
      }
    }
    bind('bt-top-collapse', function () { if (menuEl) { menuEl.hidden = true; if (moreBtn) moreBtn.setAttribute('aria-expanded', 'false'); } setBarCollapsed('top', true); });
    bind('bt-top-unfold', function () { setBarCollapsed('top', false); });
    bind('bt-bottom-unfold', function () { setBarCollapsed('bottom', false); });
    bind('bt-bottom-endturn', function () { if (B && B.phase === 'ally' && !B.busy && !B.ended) endAllyPhase(); });
    bind('bt-endturn', function () { if (B && B.phase === 'ally' && !B.busy && !B.ended) endAllyPhase(); });
    bind('bt-retreat', function () { if (!B || B.ended || B.busy) return; YG.UI.confirm('전투에서 퇴각하시겠습니까?<br><small>이번 출진은 실패로 처리됩니다.</small>', function () { finishBattle('retreat'); }); });
    bind('bt-zoom-in', function () { if (B) { const c = viewCenter(); zoomAt(c[0], c[1], B.cam.zoom * 1.25); } });
    // v4.9 — 상단 고정 자동 버튼: 진행 중(busy·적군 페이즈 포함)에도 항상 눌러 즉시 ON/OFF
    bind('bt-auto-fixed', function () { if (!B || B.ended) return; if (autoLoopState() === 'paused') resumeAuto(); else toggleAuto(); }); // v4.16: 일시정지면 재개, 진행 중이면 끄기, 꺼짐이면 시작
    bind('bt-zoom-out', function () { if (B) { const c = viewCenter(); zoomAt(c[0], c[1], B.cam.zoom / 1.25); } });
    bind('bt-zoom-fit', function () { if (B) { fitWholeField(); } });
    if (!root._bt3_keys) {
      root._bt3_keys = true;
      window.addEventListener('keydown', function (e) {
        if (!B || YG.UI.currentScreen() !== 'battle') return;
        const modalOn = el('ov-modal') && el('ov-modal').classList.contains('on');
        if (modalOn) { if (e.key === 'Escape' && B && !B.ended) { YG.UI.closeModal(); if (B.pendingAttack) B.pendingAttack = null; renderBattle(); } return; }
        const kk = e.key.toLowerCase();
        if (e.key === 'Escape') { cancelStep(); return; }
        if (kk === 'd') { B.dangerOn = !B.dangerOn; refreshDanger(); renderBattle(); }
        else if (kk === 'e') { if (B.phase === 'ally' && !B.busy && !B.ended) endAllyPhase(); }
        else if (kk === 'b') { const p = loadBarPref(); setBarCollapsed('bottom', !p.bottom); }
        else if (kk === 't') { const p = loadBarPref(); setBarCollapsed('top', !p.top); }
        else if (kk === 'a') { toggleAuto(); }
      });
      window.addEventListener('resize', function () { if (B && YG.UI.currentScreen() === 'battle') { resizeStage(); } });
      if (root.ResizeObserver) {
        try { const ro = new ResizeObserver(function () { if (B && YG.UI.currentScreen() === 'battle') resizeStage(); }); ro.observe(el('bt-stage')); } catch (e) { }
      }
    }
    if (!rafStarted) { rafStarted = true; root.requestAnimationFrame(frame); }
  }
  Battle.bind = function () { bindOnce(); };
  Battle.zoom = function (dir) { if (!B) return; const c = viewCenter(); zoomAt(c[0], c[1], B.cam.zoom * (dir > 0 ? 1.2 : 0.83)); };
  Battle.fitToView = function () { if (!B) return; fitWholeField(); };
  Battle.fitField = resizeStage;

  // ---------- 유닛 턴 종료/적군 페이즈 ----------
  async function finishUnitTurn(u) {
    if (!B || B.ended) return;
    u.acted = true;
    clearSel(); B.busy = false; B.mode = 'idle';
    const r = checkEnd();
    if (r) { renderBattle(); return finishBattle(r); }
    renderBattle();
    if (B.phase === 'ally' && alive('ally').every(function (x) { return x.acted || x.confuse > 0; })) {
      if (B.fx >= 1) await wait(320);
      if (B && B.phase === 'ally' && !B.ended && !B.busy) endAllyPhase();
    }
  }

  // ---------- 2단계: 적 본진 함락 → 공성전 ----------
  function beginSiegeStage(capturer) {
    if (!B || B.ended) return;
    B.stage = 'siege';
    if (YG.BGM) YG.BGM.play('siege');   // v4.7 — 2단계 공성전 돌입과 함께 긴박한 공성 BGM으로 전환
    B.mapKey = V3.siegeMapForCastle(B.castleId); B.mapId = B.mapKey;
    B.swapped = false;
    const sMap = V3.maps[B.mapId];
    B.grid = sMap.rows;
    B.hqAlly = findTile(B.grid, 'A'); B.hqEnemy = findTile(B.grid, 'E'); B.hqTaken = { ally: false, enemy: false };
    B.terrainCanvas = null; B.waterTiles = [];
    let ai = 0; const allyStarts = sMap.atk;
    alive('ally').forEach(function (u) { const p = allyStarts[ai % allyStarts.length]; ai++; u.x = p[0]; u.y = p[1]; syncPx(u); u.acted = false; u.moved = false; u.moveStartX = u.x; u.moveStartY = u.y; u.morale = Math.min(100, u.morale + 10); u.buff = stripTimedBuffs(u.buff); u.confuse = 0; });   // v4.3 — 돌격 대기(다음 공격 1회)는 공성전으로 이어져도 유지
    let ei = 0; const enemyInside = sMap.def;
    alive('enemy').forEach(function (u) { const p = enemyInside[ei % enemyInside.length]; ei++; u.x = p[0]; u.y = p[1]; syncPx(u); u.acted = false; u.moved = false; u.moveStartX = u.x; u.moveStartY = u.y; u.morale = Math.min(100, u.morale + 15); u.buff = stripTimedBuffs(u.buff); });
    // v3.5 공성전 — 야전에서 적 대장이 격파됐다면 남은 적 중 최강자를 새 수비대장(★)으로 세운다
    let promoted = null;
    if (!commander('enemy')) {
      const left = alive('enemy').slice().sort(function (a, b) { return (b.lead + b.war) - (a.lead + a.war); });
      if (left.length) { left[0].commander = true; promoted = left[0]; }
    }
    if (!alive('enemy').length) {
      const g = enemyGeneric({ name: '성문 수비대장', line: 1, lv: 4 }, true, B.enemyFaction);
      const p2 = enemyInside[0]; g.x = p2[0]; g.y = p2[1]; syncPx(g); B.units.push(g);
    }
    alive('enemy').forEach(function (u) { u.homeX = u.x; u.homeY = u.y; u.acted = false; u._provoked = false; u.stance = u.commander ? 'hold' : stanceForEnemy(u); });
    B.title = B.baseTitle + ' · 공성전';
    B.sub = '2단계 공성전 — ' + V3.mapName(B.mapId) + ' · 적 본진 점령! 적이 성으로 후퇴했다';
    B.fieldSeq = (B.fieldSeq || 0) + 1; B._fieldCommanderKill = false; B._allyThreat = null; B.aiLog = B.aiLog || [];
    B.turn = 1; B.maxTurns = YG.MAX_TURNS; B.phase = 'ally'; B.busy = false; B.mode = 'idle'; B.weather = V3.weatherOfTurn(1);
    B.ready = false;
    clearSel();
    if (promoted) { blog('적 대장이 쓰러진 자리 — ' + promoted.name + '이(가) 새 수비대장(★)이 되어 성문을 지킨다!'); toast(promoted.name + '이(가) 새 적 대장이 되었다 — 2단계 공성전!'); }
    else { blog('적 본진 함락! ' + (capturer ? capturer.name + '이(가) ' : '') + '적의 지휘부를 빼앗으니 적군이 성으로 후퇴한다!'); toast('적 본진 함락! 2단계 공성전으로 이어진다'); }
    blog('— 2단계 공성전 개시 — 성문을 돌파해 적 대장을 격파하거나 적 본진을 점령하라!');
    C.sfx('drum');
    preloadUnits();
    resizeStage(); resetCamera(); refreshDanger(); renderBattle();
    loadTerrainFor(B).then(function () { if (B) { B.ready = true; renderBattle(); } });
    if (YG.BGM) YG.BGM.play('battle');
    showPhaseBanner('ally');   // v4.11 — 공성전 제 1턴 · 아군 턴
    if (B.auto) scheduleAuto(autoGapMs());   // v4.8 — 자동 전투 중 공성전 진입도 이어서 (v4.10 간격)
  }
  Battle.beginSiegeStage = beginSiegeStage;
  Battle.captureHQ = function (side) {
    if (!B) return null;
    if (side === 'enemy') { B.hqTaken.enemy = true; if (B.kind === 'castle' && B.stage === 'field') { beginSiegeStage(alive('ally')[0]); return 'siege'; } }
    else B.hqTaken.ally = true;
    return checkEnd();
  };
  // v3.6 — 승패 판정 순수 함수 (야전에서 적 대장 ★격파 = 즉시 승리 · 적 본진 점령은 captureHQ에서 공성전 전환)
  function resolveEnd(kind, stage, st) {
    if (!st.allyAlive) return 'lose';
    if (st.hqAllyTaken) return 'lose';
    if (!st.allyCmdAlive) return 'lose';
    if (st.hqEnemyTaken) return 'win';
    if (!st.enemyAlive) return 'win';
    if (!st.enemyCmdAlive) return 'win';
    return null;
  }
  Battle.resolveEnd = resolveEnd;
  function checkEnd() {
    if (!B) return null;
    const en = alive('enemy'), al = alive('ally');
    const ac = commander('ally'); const ec = commander('enemy');
    const r = resolveEnd(B.kind, B.stage, { allyAlive: al.length, allyCmdAlive: !!(ac && ac.alive), enemyAlive: en.length, enemyCmdAlive: !!(ec && ec.alive), hqAllyTaken: !!B.hqTaken.ally, hqEnemyTaken: !!B.hqTaken.enemy });
    // v3.6 (David님 규칙) — 야전(1단계)에서 적 대장(★)을 격파하면 공성전까지 가지 않고 곧바로 성 점령(최종 승리)!
    //   적 본진(깃발 E)을 점령했을 때만 2단계 공성전으로 넘어간다 (captureHQ · doMoveTo에서 전환).
    //   공성전(2단계)에서는 적 대장 격파 또는 적 본진 점령 모두 최종 승리.
    if (r === 'win' && B.kind === 'castle' && B.stage === 'field' && !(ec && ec.alive)) B._fieldCommanderKill = true;
    return r;
  }
  Battle.checkEnd = checkEnd;

  // ---------- 적군 페이즈 ----------
  async function endAllyPhase() {
    if (!B || B.busy || B.ended) return;
    clearAutoTimer();
    clearSel(); B.phase = 'enemy'; B.busy = true; renderBattle();
    showPhaseBanner('enemy');   // v4.11 — 제 N턴 · 적군 턴
    if (B.fx >= 1) await wait(280);
    const list = alive('enemy').slice();
    for (let i = 0; i < list.length; i++) {
      if (!B || B.ended) return;
      // v4.9 — 자동 전투 중에는 적 행동 사이에도 간격(기본 0.65초 · 감속 시 1.8배) — 탭해 OFF할 창. UI는 막지 않고 그대로 진행
      if (B.auto) { await wait(autoGapMs()); if (!B || B.ended) return; }
      const eu = list[i]; if (!eu.alive) continue;
      B.enemyActiveId = eu.uid; panToUnit(eu);
      if (eu.confuse > 0) { eu.confuse--; blog(eu.name + '은(는) 혼란에 빠져 움직이지 못했다.'); renderBattle(); if (B.fx >= 1) await wait(240); continue; }
      await enemyAct(eu);
      if (!B || B.ended) return;
      const r = checkEnd(); if (r) return finishBattle(r);
      B.enemyActiveId = null;
      if (B.fx >= 1) await wait(90);
    }
    if (!B || B.ended) return;
    B.enemyActiveId = null;
    B.units.forEach(function (u) { if (u.alive) { u.acted = false; u.moved = false; u._provoked = false; if (u.buff && u.buff.turns > 0) { u.buff.turns--; if (u.buff.turns === 0) u.buff = stripTimedBuffs(u.buff); } } });
    B.turn++;
    if (B.turn > B.maxTurns) return finishBattle('lose', '시간 초과 — 퇴각');
    B.phase = 'ally'; B.busy = false;
    const oldW = B.weather; B.weather = V3.weatherOfTurn(B.turn);
    if (oldW !== B.weather) blog('날씨가 바뀌었다 — ' + weatherNow().icon + ' ' + weatherNow().name + ' (화계 ×' + weatherNow().fire.toFixed(2) + ' · 수계 ×' + weatherNow().water.toFixed(2) + ')');
    alive('ally').forEach(function (u) {
      if (u.confuse > 0) { u.confuse--; u.acted = true; blog(u.name + '은(는) 혼란에 빠져 이번 턴 움직이지 못한다.'); }
    });
    blog('— 제 ' + B.turn + '턴, 아군 페이즈 —');
    refreshDanger();
    renderBattle();
    showPhaseBanner('ally');   // v4.11 — 제 N턴 · 아군 턴
    if (alive('ally').every(function (x) { return x.acted; })) { if (B.fx >= 1) await wait(320); if (B && B.phase === 'ally' && !B.busy && !B.ended) endAllyPhase(); return; }
    // v4.10 — 자동 전투 중 새 아군 턴: 위기·턴 시작이면 일시정지, 아니면 1.5초 여유 뒤 재개
    if (B.auto) autoOnAllyTurnStart();
  }

  function findStratSpot(u, reach, target, range) {
    let best = null;
    reach.stand.forEach(function (t) {
      if (mdist(t[0], t[1], target.x, target.y) <= range) {
        const sc = t[2] - terrAt(t[0], t[1]).def * 0.05;
        if (!best || sc < best.sc) best = { x: t[0], y: t[1], sc: sc };
      }
    });
    return best;
  }
  // ============================================================
  //  v3.6 — 적 AI 전면 개편
  //   ① 적 대장 ★(hold): 본진 주변 방어 지형 점유 · 아군 위협 사거리 회피 · 내 병사 스크린 뒤 · HP 낮으면 최우선 후퇴/회복/방어
  //   ② 일반 병사: 킬각 → HP 비율 낮은 아군(≤50% 점사) → 상성 우위(+20% 이상) 약한 상대 순 스마트 타겟팅
  //      · 원거리·책사·공성은 반격 없는 사거리(2~3칸)에서 안전하게 갉아먹기 · 근접병은 대장을 노리는 아군을 먼저 가로막고 요격
  // ============================================================
  function estimateDamage(att, def, terrDef, opts) { return C.estimateDamage(att, def, terrDef, opts); }
  function aiLog(rec) { if (!B) return; B.aiLog = B.aiLog || []; B.aiLog.push(rec); if (B.aiLog.length > 300) B.aiLog.shift(); }
  const RANGED_ROLES = { archer: 1, strategist: 1, siege: 1, supply: 1 };
  function allyThreatMap() {
    const sig = alive('ally').map(function (a) { return a.uid + ':' + a.x + ',' + a.y + ':' + effMinRange(a) + '-' + effRange(a); }).join('|');
    if (B._allyThreat && B._threatSig === sig) return B._allyThreat;
    const set = {};
    alive('ally').forEach(function (a) {
      const reach = computeReach(a); const rng = effRange(a), minR = effMinRange(a);
      reach.stand.forEach(function (t) {
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
          if (!V3.walkable(B.grid[y][x])) continue;
          const d = mdist(x, y, t[0], t[1]);
          if (d >= minR && d <= rng) set[x + ',' + y] = 1;
        }
      });
    });
    B._threatSig = sig; B._allyThreat = set; return set;
  }
  function threatenedByAlly(x, y) { return !!allyThreatMap()[x + ',' + y]; }
  function nearestAllyTo(x, y) { let best = null, m = 999; alive('ally').forEach(function (a) { const d = mdist(a.x, a.y, x, y); if (d < m) { m = d; best = a; } }); return best ? { u: best, d: m } : null; }
  function nearestAllyDistTo(x, y) { const n = nearestAllyTo(x, y); return n ? n.d : 999; }
  function ownSoldierDist(eu, x, y) { let m = 999; alive('enemy').forEach(function (s) { if (s === eu) return; const d = mdist(s.x, s.y, x, y); if (d < m) m = d; }); return m; }
  // 대장과 가장 가까운 아군 사이를 내 병사가 막고 있는 수(스크린)
  function screenCount(eu, x, y) {
    const na = nearestAllyTo(x, y); if (!na) return 0;
    const dAll = mdist(na.u.x, na.u.y, x, y); let n = 0;
    alive('enemy').forEach(function (s) { if (s === eu) return; if (mdist(s.x, s.y, na.u.x, na.u.y) < dAll) n++; });
    return n;
  }
  function stanceTriggered(eu) {
    // v3.6 — 수동 대기(트리거 거리 5~6칸) 폐지: 모든 적이 매 턴 적극적으로 판단·이동한다
    return true;
  }
  // 스마트 타겟 점수 (높을수록 우선 공격) — 킬각 ① → HP 낮은 아군·점사 ② → 상성 우위 약한 상대 ③ → 반격 위험 ④ → 원거리 안전 사거리 ⑤ → 설 자리 ⑥
  function targetScore(eu, t, tx, ty, ctx) {
    ctx = ctx || {};
    const dist = mdist(tx, ty, t.x, t.y);
    const tdef = (ctx.tdef != null) ? ctx.tdef : terrAt(t.x, t.y).def;
    const adef = (ctx.adef != null) ? ctx.adef : (((B && B.grid && inBounds(tx, ty)) ? terrAt(tx, ty).def : 0));
    const threat = (ctx.threatened != null) ? ctx.threatened : (B ? threatenedByAlly(tx, ty) : false);
    const ratio = t.hp / t.maxHp;
    const dmg = estimateDamage(eu, t, tdef, { dist: dist });
    const aff = YG.affinityMul(eu.role, t.role, dist);
    let sc = 0;
    // ① 즉시 격파(킬각) 최우선
    if (dmg >= t.hp) sc += 1000 + Math.round(ratio * 100);
    else sc += Math.round(dmg * 1.4);
    // ② HP 비율 낮은 아군 우선 · 잔여 HP 50% 이하 점사
    sc += Math.round((1 - ratio) * 320);
    if (ratio <= 0.5) sc += 220;
    // ③ 상성 우위(+20% 이상)인 약한 상대 우선
    if (aff >= 1.19) sc += Math.round((aff - 1) * 600);
    else if (aff < 1) sc -= Math.round((1 - aff) * 500);
    if (aff >= 1.19 && ratio <= 0.6) sc += 120;
    // ④ 반격 위험 (실제 반격 가능 여부·피해) — v3.7 최소 사거리 사각지대 반영
    const canCounter = canCounterFrom(t, dist);
    if (canCounter) {
      const cd = Math.round(estimateDamage(t, eu, adef, { dist: dist }) * 0.7);
      sc -= cd * 1.1;
      if (cd >= eu.hp) sc -= eu.commander ? 3000 : 800;   // 반격에 격파될 공격은 대장은 절대 금지
    } else if (RANGED_ROLES[eu.role]) {
      sc += 90;   // ⑤ 반격 안 받는 사거리(원거리·책사)
    }
    if (t.commander) sc += 140;
    // ⑥ 공격 후 설 자리 안전도·방어 지형
    if (eu.commander) { if (threat) sc -= 900; sc += adef * 2.2; }
    else { if (threat) sc -= 70; sc += adef * 1.2; }
    sc -= dist * 2;
    return Math.round(sc);
  }
  // 대장 ★ 타일 점수: 방어 지형 우선 · 아군 위협 사거리 회피 · 아군과 거리 · 본진 반경 · 내 병사 스크린
  function commanderTileScore(eu, x, y, ctx) {
    ctx = ctx || {};
    const hq = ctx.hq || (B ? B.hqEnemy : null);
    const def = (ctx.def != null) ? ctx.def : terrAt(x, y).def;
    const threat = (ctx.threatened != null) ? ctx.threatened : (B ? threatenedByAlly(x, y) : false);
    const dA = (ctx.nearestAllyDist != null) ? ctx.nearestAllyDist : nearestAllyDistTo(x, y);
    const low = (ctx.low != null) ? ctx.low : (eu.hp / eu.maxHp <= 0.35);
    const ownD = (ctx.ownD != null) ? ctx.ownD : ownSoldierDist(eu, x, y);
    const scr = (ctx.screen != null) ? ctx.screen : screenCount(eu, x, y);
    const dHq = hq ? mdist(x, y, hq.x, hq.y) : 0;
    let s = 0;
    s += def * 3.0;                                 // 성벽·숲·계단·성내·본진 등 방어 보정 높은 칸 우선
    if (threat) s -= low ? 2200 : 900;              // 아군 위험 사거리에서 최대한 벗어난다
    s += Math.min(dA, 9) * (low ? 60 : 34);         // 아군과 거리 유지 (HP 낮으면 후퇴 최우선)
    if (!low) s -= Math.max(0, dHq - 2) * 90;       // 평시: 본진 2칸 안 고수
    else s -= dHq * 6;                              // 저체력: 안전한 곳으로 후퇴(본진 집착 완화)
    s -= Math.max(0, ownD - 2) * 26;                // 내 병사들이 곁(2칸 내)에 남도록
    s += Math.min(scr, 3) * 34;                     // 병사가 대장과 가장 가까운 아군 사이를 막는 스크린
    if (hq && x === hq.x && y === hq.y) s += 25;    // 본진 타일 자체(깃발) 방어 보너스
    // v4.11 — 대장 ★ 본진 사수 하드 가드: 본진 위협 시 본진 타일 압도 가중치 · 이탈 타일 큰 감점(옆 회피 금지)
    if (ctx.hqGuard && hq) {
      if (x === hq.x && y === hq.y) s += 9000;
      else s -= 1200 + dHq * 800;
    }
    return Math.round(s);
  }
  // ============================================================
  //  v4.11 — 대장(★) 본진 사수 AI (야전·공성 공통 · 아군 자동·적군 AI 모두)
  //    · 본진(HQ) 타일은 대장이 서 있으면 적이 밟을 수 없다. 대장이 옆으로 피해 비우면 다음 적 턴에 즉시 점령 = 패배.
  //    · 적이 본진 반경(그 적의 이동력+사거리+2) 안이거나 한 번에 본진을 밟거나 공격할 수 있으면 '본진 위협' →
  //      대장은 본진 타일을 절대 비우지 않고 제자리 사수·공격·회복만 한다(옆 회피 금지).
  //    · 이미 본진 밖에 있는데 위협이 생기면 최우선으로 본진(또는 본진 직전 최단 칸)으로 복귀.
  //    · 본진 타일이 없는 전장(hqTile 없음)은 가드 비활성 → 기존 AI 그대로.
  // ============================================================
  function hqOfSide(side) { return !B ? null : (side === 'ally' ? (B.hqAlly || null) : (B.hqEnemy || null)); }
  function foeSideOf(side) { return side === 'ally' ? 'enemy' : 'ally'; }
  // 유닛 u의 이번 턴 이동 비용 분포(computeReach와 같은 규칙) — ignoreUid 유닛은 장애물로 보지 않는다
  function moveCostMapIgnoring(u, ignoreUid) {
    const mt = moveType(u), maxMove = effMove(u);
    const dmap = {}; dmap[u.x + ',' + u.y] = 0;
    const frontier = [[u.x, u.y, 0]];
    while (frontier.length) {
      let bi = 0; for (let i = 1; i < frontier.length; i++) if (frontier[i][2] < frontier[bi][2]) bi = i;
      const cur = frontier.splice(bi, 1)[0]; const x = cur[0], y = cur[1], cst = cur[2];
      if (cst > dmap[x + ',' + y]) continue;
      const dirs = V3.neighbors(x, y);
      for (let k = 0; k < dirs.length; k++) {
        const nx = dirs[k][0], ny = dirs[k][1];
        const occ = unitAt(nx, ny);
        if (occ && occ.side !== u.side && occ.uid !== ignoreUid) continue;
        const tc = moveStepCost(terrAt(nx, ny).cost[mt], maxMove); if (tc >= 9) continue;
        const nc = cst + tc; if (nc > maxMove) continue;
        const kk = nx + ',' + ny;
        if (dmap[kk] == null || nc < dmap[kk]) { dmap[kk] = nc; frontier.push([nx, ny, nc]); }
      }
    }
    return dmap;
  }
  // 본진 위협 판정 — { hq, threatened, immediate, closest, attackers }
  //   immediate: 대장이 본진을 비우면 다음 적 이동 한 번으로 본진 타일을 밟을 수 있는 적이 있다
  function hqThreatInfo(side, cmdUid) {
    const hq = hqOfSide(side);
    const out = { hq: hq, threatened: false, immediate: false, closest: 999, attackers: 0 };
    if (!hq || !B || !B.units || !B.grid) return out;
    const cmd = (cmdUid != null) ? { uid: cmdUid } : commander(side);
    const ignore = cmd ? cmd.uid : null;
    const foes = alive(foeSideOf(side));
    const hk = hq.x + ',' + hq.y;
    for (let i = 0; i < foes.length; i++) {
      const e = foes[i];
      const d = mdist(e.x, e.y, hq.x, hq.y);
      if (d < out.closest) out.closest = d;
      const dmap = moveCostMapIgnoring(e, ignore);
      const canStep = dmap[hk] != null;      // 본진이 비면 한 번 이동에 밟을 수 있다
      let canHit = false;                    // 한 번 이동 뒤 본진 타일(대장)을 공격할 수 있다
      if (!canStep) {
        const keys = Object.keys(dmap);
        for (let j = 0; j < keys.length; j++) {
          const p = keys[j].split(',');
          if (attackDistOk(e, mdist(+p[0], +p[1], hq.x, hq.y))) { canHit = true; break; }
        }
      }
      const radius = effMove(e) + effRange(e) + 2;
      if (canStep) { out.attackers++; out.immediate = true; }
      if (canStep || canHit || d <= radius) out.threatened = true;
    }
    return out;
  }
  // 본진까지의 실제 이동 비용 거리장(지형·유닛 우회)
  function hqReturnField(u, hq) { return moveField(moveType(u), [hq.x + ',' + hq.y], occupiedKeys(u)); }
  // 본진 복귀 타일: 이번 턴 본진 타일에 설 수 있으면 본진 타일, 아니면 본진에 가장 가까운(실이동 코스트) 칸
  function hqReturnTile(u, reach, hq) {
    if (!hq || !reach || !reach.stand || !reach.stand.length) return null;
    const land = reach.stand.filter(function (t) { return t[0] === hq.x && t[1] === hq.y; })[0];
    if (land) return { x: hq.x, y: hq.y, onHq: true, f: 0, cost: land[2] };
    const field = hqReturnField(u, hq);
    let best = null;
    reach.stand.forEach(function (t) {
      const x = t[0], y = t[1], k = x + ',' + y;
      const f = field[k] != null ? field[k] : 999;
      // 복귀 최우선(100배 가중) → 같은 거리면 방어 지형 우선 · 이동 코스트 적은 칸
      const sc = -f * 100 + terrAt(x, y).def * 0.4;
      if (!best || sc > best.sc || (sc === best.sc && t[2] < best.cost)) best = { x: x, y: y, sc: sc, f: f, cost: t[2], onHq: false };
    });
    return best;
  }
  // 대장 가드 이동 — 본진 위협이 없으면 null(기존 AI), 있으면 복귀 타일. 이미 본진 위면 null(제자리 사수: 이동 금지)
  function hqGuardMoveTile(u, reach, info) {
    const hq = hqOfSide(u.side); if (!hq) return null;
    info = info || hqThreatInfo(u.side, u.uid);
    if (!info.threatened) return null;
    if (u.x === hq.x && u.y === hq.y) return null;
    return hqReturnTile(u, reach, hq);
  }
  // 대장 진격 리쉬(위협이 없는 동안): 적이 본진 위협 반경에 닿기까지 남은 거리만큼만 본진에서 멀어진다 → 복귀 여유 확보
  function commanderHqLeash(u) {
    const hq = hqOfSide(u.side); if (!hq) return null;
    const foes = alive(foeSideOf(u.side)); if (!foes.length) return null;
    let allow = 999;
    foes.forEach(function (e) {
      const d = mdist(e.x, e.y, hq.x, hq.y);
      const rr = effMove(e) + effRange(e) + 2;
      const a = Math.max(0, d - rr);
      if (a < allow) allow = a;
    });
    return Math.max(effMove(u), allow);
  }
  function attackOptions(eu, reach) {
    const out = []; const bestByTarget = {};
    const allies = alive('ally'); if (!allies.length) return out;
    reach.stand.forEach(function (t) {
      const tx = t[0], ty = t[1];
      allies.forEach(function (a) {
        const dist = mdist(tx, ty, a.x, a.y);
        if (!attackDistOk(eu, dist)) return;
        const sc = targetScore(eu, a, tx, ty) - t[2] * 0.3;
        const cur = bestByTarget[a.uid];
        if (!cur || sc > cur.score) bestByTarget[a.uid] = { t: a, tx: tx, ty: ty, score: sc, cost: t[2] };
      });
    });
    Object.keys(bestByTarget).forEach(function (k) { out.push(bestByTarget[k]); });
    out.sort(function (a, b) { return b.score - a.score; });
    return out;
  }
  async function aiMoveTo(eu, tx, ty) {
    if (eu.x === tx && eu.y === ty) return false;
    await moveUnitAnimated(eu, tx, ty); renderBattle(); if (B.fx >= 1) await wait(70);
    return true;
  }
  function checkAllyHqTaken(eu) {
    if (isHqAlly(eu.x, eu.y) && !B.hqTaken.ally) { B.hqTaken.ally = true; blog(eu.name + '이(가) 아군 본진을 점령했다!'); }
  }
  function bestHealAction(eu, reach) {
    if (!eu.skills || !eu.skills.length) return null;
    const healSkill = eu.skills.filter(function (s) { const d = YG.STRATEGIES[s]; return d && d.base === 'resupply' && d.target === 'ally' && eu.mp >= d.mp; }).sort(function (a, b) { return YG.STRATEGIES[b].pow - YG.STRATEGIES[a].pow; })[0];
    if (!healSkill) return null;
    const hurt = alive('enemy').filter(function (a) { return a.hp < a.maxHp * (a.commander ? 0.75 : 0.55); });
    if (!hurt.length) return null;
    hurt.sort(function (a, b) { return (b.commander ? 1 : 0) - (a.commander ? 1 : 0) || (a.hp / a.maxHp) - (b.hp / b.maxHp); });
    const tg = hurt[0];
    const spot = findStratSpot(eu, reach, tg, YG.STRATEGIES[healSkill].range + stratRangeAdd(eu));
    if (!spot) return null;
    return { sid: healSkill, tg: tg, spot: spot };
  }
  // v4.8 — 적 AI 이동: 직선 맨해튼 탐욕 대신 '실제 이동 비용 거리장(다익스트라)'으로 산·강·성벽·유닛을 돌아 최단으로 접근한다.
  //   · 보병/기병/공성 이동 타입별 지형 비용 · 다른 유닛이 막은 칸은 우회 · 목표 칸에 못 서면 가장 가까운 도달 가능 칸으로 전진
  //   · 제자리 고수보다 전진이 가능하면 반드시 한 칸이라도 나아간다(무행동 방지 안전장치)
  function pickSoldierMoveTile(eu, reach, cmd) {
    const rng = effRange(eu), minR = effMinRange(eu); const ranged = !!RANGED_ROLES[eu.role];
    const allies = alive('ally'); if (!allies.length || !reach.stand.length) return null;
    const mt = moveType(eu);
    const block = occupiedKeys(eu);
    const fieldTo = function (a) {
      const goals = attackGoalKeys(eu, a, block);
      if (!goals.length) return null;
      return moveField(mt, goals, block);
    };
    let best = null;
    if (eu.role === 'supply') {
      // 수송대: 대장 곁(2칸)에서 안전하게 대기·치유 — 거리장으로 대장 주변 2칸 확보
      const cpos = cmd || { x: eu.x, y: eu.y }; const goals = [];
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { if (V3.walkable(B.grid[y][x]) && mdist(x, y, cpos.x, cpos.y) === 2 && !block[x + ',' + y]) goals.push(x + ',' + y); }
      const field = goals.length ? moveField(mt, goals, block) : null;
      reach.stand.forEach(function (t) {
        const x = t[0], y = t[1]; const k = x + ',' + y;
        let sc = -t[2] * 0.3 + terrAt(x, y).def * 1.1;
        if (field && field[k] != null) sc -= field[k] * 9; else sc -= Math.abs(mdist(x, y, cpos.x, cpos.y) - 2) * 16;
        if (threatenedByAlly(x, y)) sc -= 300;
        if (!best || sc > best.sc) best = { x: x, y: y, sc: sc, mode: 'escort' };
      });
      return best;
    }
    if (ranged && eu.role !== 'supply') {
      // 원거리·책사·공성: 우선 타겟의 '반격 없는 사거리 칸'까지 실제 경로로 접근 (막히면 우회)
      let bestT = null, bestTS = -1e9;
      allies.forEach(function (a) {
        const ratio = a.hp / a.maxHp, aff = YG.affinityMul(eu.role, a.role, 1);
        const sc = (1 - ratio) * 200 + (ratio <= 0.5 ? 100 : 0) + (aff >= 1.19 ? 150 : 0) + (a.commander ? 60 : 0) - mdist(eu.x, eu.y, a.x, a.y) * 1.5;
        if (sc > bestTS) { bestTS = sc; bestT = a; }
      });
      const field = fieldTo(bestT) || {};
      reach.stand.forEach(function (t) {
        const x = t[0], y = t[1], k = x + ',' + y; const fd = field[k];
        let sc = 0;
        if (fd === 0) sc += 190;                            // 지금 서면 바로 사거리 (반격 없는 거리)
        else if (fd != null) sc -= Math.min(fd, 60) * 16;     // 사거리 칸까지 실제 이동 코스트 — 장애물·강·유닛은 자연히 우회
        else sc -= mdist(x, y, bestT.x, bestT.y) * 4;        // 도달 불가(고립)일 때만 직선 폴백
        if (threatenedByAlly(x, y)) sc -= (fd === 0 ? 60 : 22);
        if (isHqAlly(x, y)) sc += 500;
        sc += terrAt(x, y).def * 0.5 - t[2] * 0.3;
        if (cmd && cmd.uid !== eu.uid) sc -= Math.max(0, Math.min(20, mdist(x, y, cmd.x, cmd.y) - 6)) * 3;
        if (!best || sc > best.sc) best = { x: x, y: y, sc: sc, fd: fd == null ? 999 : fd, mode: 'skirmish-move', targetName: bestT.name };
      });
      // 안전장치: 점수상 제자리여도 더 가까이 갈 수 있는 칸이 있으면 그쪽으로
      const ck0 = eu.x + ',' + eu.y; const cf0 = field[ck0] != null ? field[ck0] : 999;
      if (best && best.x === eu.x && best.y === eu.y) {
        let mv = null;
        reach.stand.forEach(function (t) { const k = t[0] + ',' + t[1]; const fd = field[k]; if (fd == null || fd >= cf0) return; if (!mv || fd < mv.fd || (fd === mv.fd && terrAt(t[0], t[1]).def > terrAt(mv.x, mv.y).def)) mv = { x: t[0], y: t[1], fd: fd, sc: -fd * 16, mode: 'skirmish-move', targetName: bestT.name }; });
        if (mv) best = mv;
      }
      return best;
    }
    // 근접(assault): 대장을 노리는 아군(nearCmd)이 가까우면 그 아군을, 아니면 약해/상성 우위/가까운 아군을 노린다
    const nearCmd = cmd ? allies.filter(function (a) { return mdist(a.x, a.y, cmd.x, cmd.y) <= 7; }) : [];
    const pool = nearCmd.length ? nearCmd : allies;
    const targets = pool.slice().sort(function (a, b) {
      const sa = (a.commander ? 30 : 0) + (1 - a.hp / a.maxHp) * 120 + (a.role === 'supply' || a.role === 'strategist' ? 40 : 0) - mdist(eu.x, eu.y, a.x, a.y) * 2;
      const sb = (b.commander ? 30 : 0) + (1 - b.hp / b.maxHp) * 120 + (b.role === 'supply' || b.role === 'strategist' ? 40 : 0) - mdist(eu.x, eu.y, b.x, b.y) * 2;
      return sb - sa;
    }).slice(0, 4);
    let bestField = null, bestA = null, bestM = 999;
    targets.forEach(function (a) {
      const field = fieldTo(a); if (!field) return;
      let m = 999;
      reach.stand.forEach(function (t) { const v = field[t[0] + ',' + t[1]]; if (v != null && v < m) m = v; });
      const rank = m + mdist(eu.x, eu.y, a.x, a.y) * 0.2 + (a.commander ? -2 : 0) - (nearCmd.indexOf(a) >= 0 ? 3 : 0);
      if (!bestField || rank < bestM) { bestM = rank; bestField = field; bestA = a; }
    });
    if (bestField) {
      const a0 = bestA;
      reach.stand.forEach(function (t) {
        const x = t[0], y = t[1], k = x + ',' + y; const fd = bestField[k];
        let sc = 0;
        if (fd === 0) sc += 140;                          // 지금 서면 바로 칠 수 있는 칸
        else if (fd != null) sc -= Math.min(fd, 60) * 16;  // 실제 이동 코스트 최소화 (산·강·성벽·유닛 우회)
        else sc -= mdist(x, y, a0.x, a0.y) * 5;
        sc += terrAt(x, y).def * 0.5 - t[2] * 0.35;
        if (threatenedByAlly(x, y)) sc -= 10;
        if (isHqAlly(x, y)) sc += 600;
        if (nearCmd.length && cmd) {
          const dC = mdist(x, y, cmd.x, cmd.y), aToC = mdist(a0.x, a0.y, cmd.x, cmd.y);
          if (mdist(x, y, a0.x, a0.y) < aToC) sc += 8;    // 대장과 아군 사이(앞)에 서서 가로막는다
          if (dC <= 1) sc -= 8;
          sc -= Math.max(0, Math.min(20, dC - 5)) * 0.6;
        } else if (cmd && cmd.uid !== eu.uid) {
          sc -= Math.max(0, Math.min(20, mdist(x, y, cmd.x, cmd.y) - 8)) * 0.6;
        }
        if (!best || sc > best.sc) best = { x: x, y: y, sc: sc, fd: fd == null ? 999 : fd, mode: nearCmd.length ? 'screen' : 'assault-move', targetName: a0.name };
      });
      // 안전장치: 제자리 고수보다 전진 가능한 칸이 있으면 반드시 전진
      const ck = eu.x + ',' + eu.y; const cf = bestField[ck] != null ? bestField[ck] : 999;
      if (best && best.x === eu.x && best.y === eu.y) {
        let mv = null;
        reach.stand.forEach(function (t) { const k = t[0] + ',' + t[1]; const fd = bestField[k]; if (fd == null || fd >= cf) return; if (!mv || fd < mv.fd || (fd === mv.fd && terrAt(t[0], t[1]).def > terrAt(mv.x, mv.y).def)) mv = { x: t[0], y: t[1], fd: fd, sc: -fd * 16, mode: nearCmd.length ? 'screen' : 'assault-move', targetName: a0.name }; });
        if (mv) best = mv;
      }
      return best;
    }
    // 거리장을 만들 수 없는 극단 상황: 가장 가까운 아군 쪽으로 리치 내 최선의 전진
    reach.stand.forEach(function (t) {
      const x = t[0], y = t[1];
      let bs = -1e9, bt = null;
      allies.forEach(function (a) {
        const ratio = a.hp / a.maxHp, aff = YG.affinityMul(eu.role, a.role, 1);
        const as = -mdist(x, y, a.x, a.y) * 11 + (1 - ratio) * 160 + (ratio <= 0.5 ? 70 : 0) + (aff >= 1.19 ? 90 : 0) + (a.commander ? 40 : 0);
        if (as > bs) { bs = as; bt = a; }
      });
      let sc = bs + terrAt(x, y).def * 0.5 - t[2] * 0.3;
      if (threatenedByAlly(x, y)) sc -= 20;
      if (isHqAlly(x, y)) sc += 600;
      if (!best || sc > best.sc) best = { x: x, y: y, sc: sc, mode: 'assault-move', targetName: bt ? bt.name : null };
    });
    return best;
  }
  // ============================================================
  //  v4.8 — 아군 자동 전투 (토글): 남은 아군이 스마트 AI로 이동·공격·책략 수행, 다시 누르면 즉시 수동 복귀
  // ============================================================
  let autoTimer = null;
  // v4.9 — 자동 행동 사이 최소 간격(0.5~0.8초): 그 사이 상단 고정 '⏸ 자동 OFF'를 누르면 즉시 수동 복귀
  let AUTO_GAP_MS = 520;   // v4.15: 자동 행동 사이 대기 650→520ms (기본 배속 ×4와 함께 체감 속도 상향 · 읽을 여유는 유지)
  // v4.10 — 자동 전투 템포: 감속 배율 · 새 아군 턴 시작 전 여유 · 턴 시작/위기 일시정지
  let AUTO_SLOW_MUL = 1.8;
  let AUTO_TURN_GAP_MS = 1200;   // v4.15: 새 아군 턴 시작 여유 1500→1200ms
  function autoSlowOn() { return !!(B && B.autoSlow); }
  // v4.13 — 배속(autoSpeed ×2)·즉시 결착(autoFast) 반영
  function autoSpeedMul() { return (B && (B.autoSpeed === 2 || B.autoSpeed === 4)) ? B.autoSpeed : 1; } // v4.15: ×1·×2·×4
  function autoGapMs() { if (B && B.autoFast) return 12; return Math.max(10, Math.round(AUTO_GAP_MS * (autoSlowOn() ? AUTO_SLOW_MUL : 1) / autoSpeedMul())); }
  function autoTurnGapMs() { if (B && B.autoFast) return 20; return Math.round(AUTO_TURN_GAP_MS * (autoSlowOn() ? AUTO_SLOW_MUL : 1) / autoSpeedMul()); }
  function clearAutoTimer() { if (autoTimer) { clearTimeout(autoTimer); autoTimer = null; } }
  function autoCtxKey() { return B ? (B.id + '|' + B.turn + '|' + B.phase + '|' + (B.auto ? 'auto' : 'man') + '|' + (B.stage || '') + '|' + (B.autoHold ? 'hold' : 'go')) : ''; }
  Battle.toastCtx = autoCtxKey;
  function scheduleAuto(ms) {
    clearAutoTimer();
    if (!B || !B.auto || B.ended || B.autoHold) return;
    autoTimer = setTimeout(runAutoAlly, ms == null ? autoGapMs() : ms);
  }
  // v4.10 — 자동 일시정지 문구(하단 바·상단 안내 공용)
  function autoHoldText() {
    if (!B) return '';
    if (B.autoHoldWhy === 'crisis') return '⏸ ⚠ ' + (B.autoHoldMsg || '위기') + ' — 자동 일시정지 · 직접 지휘하거나 ▶ 계속';
    return '⏸ 자동 일시정지 — 제 ' + B.turn + '턴 시작 · 직접 지휘하거나 ▶ 계속';
  }
  // v4.11 — 위기 판정은 '진짜 즉사 직전'만: 대장 병력 15% 이하 · 아군 병력 10% 이하
  //   (v4.10의 35%·25%·1명vs2명 기준은 연속 자동을 너무 자주 멈춰 축소 — 기본은 전투 끝까지 끊김 없이 진행)
  function autoCrisisReason() {
    if (!B || B.ended) return null;
    const al = alive('ally');
    if (!al.length) return null;
    const cmd = commander('ally');
    if (cmd && cmd.alive && cmd.maxHp > 0 && cmd.hp / cmd.maxHp <= 0.15) return '대장 ' + cmd.name + ' 병력 ' + Math.max(1, Math.round(cmd.hp / cmd.maxHp * 100)) + '%';
    const low = al.filter(function (u) { return u.maxHp > 0 && u.hp / u.maxHp <= 0.10; }).sort(function (a, b) { return a.hp / a.maxHp - b.hp / b.maxHp; })[0];
    if (low) return low.name + ' 병력 ' + Math.max(1, Math.round(low.hp / low.maxHp * 100)) + '%';
    return null;
  }
  function holdAuto(why, msg) {
    if (!B) return;
    if (why === 'crisis' && B.autoFast) return;   // v4.13 — 즉시 결착 중에는 위기 일시정지 없이 끝까지 진행
    clearAutoTimer();
    B.autoHold = true; B.autoHoldWhy = why; B.autoHoldMsg = msg || '';
    if (why === 'crisis') B._autoCrisisTurn = B.turn;
    blog('⏸ 자동 일시정지 — ' + (why === 'crisis' ? '⚠ ' + B.autoHoldMsg : '제 ' + B.turn + '턴 시작') + ' (▶ 자동 계속 또는 직접 지휘)');
    renderBattle();
  }
  function resumeAuto() {
    if (!B || B.ended || !B.auto) return false;
    B.autoHold = false; B.autoHoldWhy = null; B.autoHoldMsg = '';
    clearAutoTimer();
    scheduleAuto(autoGapMs());   // v4.16: 예약을 먼저 걸고 렌더해야 상단 버튼이 '진행 중'으로 바로 표시된다
    renderBattle();
    return true;
  }
  // 새 아군 턴 시작: 진짜 즉사 직전 위기면 멈추고, 턴 시작 멈춤 옵트인(autoPauseTurn === true · v4.11 기본 OFF)이면 턴 2부터 멈춘다
  function autoOnAllyTurnStart() {
    if (!B || !B.auto || B.ended) return;
    const crisis = autoCrisisReason();
    if (crisis) { if (B.autoFast) { scheduleAuto(autoTurnGapMs()); return; } holdAuto('crisis', crisis); return; }   // v4.13b — 즉시 결착 중엔 위기 정지 없이 계속 진행(holdAuto가 조용히 빠져 멈추던 버그 수정)
    if (B.turn >= 2 && B.autoPauseTurn === true) { holdAuto('turn', ''); return; }
    scheduleAuto(autoTurnGapMs());
  }
  // v4.12 — 자동 전투 전략 3종: ⚔️ 전원 공격 · 🛡️ 대장 수비·나머지 공격(기본) · 🏰 전원 수비
  // v4.13 — 4종: 🎯 지능형 협공(기본) · ⚔️ 전원 공격 · 🛡️ 대장 수비·나머지 공격 · 🏰 전원 수비
  const STRATEGY_LABEL = { smart: '🎯 지능형 협공 (우세 시 전원 진격)', all: '⚔️ 전원 공격', cmdhold: '🛡️ 대장 수비·나머지 공격', defend: '🏰 전원 수비' };
  const STRATEGY_SHORT = { smart: '🎯 지능형 협공', all: '⚔️ 전원 공격', cmdhold: '🛡️ 대장 수비', defend: '🏰 전원 수비' };
  const STRATEGY_ORDER = ['smart', 'all', 'cmdhold', 'defend'];
  function normStrategy(v) { return (v === 'smart' || v === 'all' || v === 'defend' || v === 'cmdhold') ? v : 'smart'; }
  function setAutoStrategy(v) {
    const st = normStrategy(v);
    if (B) B.autoStrategy = st;
    try { C.settings().autoStrategy = st; localStorage.setItem('yg_settings_v3', JSON.stringify(C.settings())); } catch (e) { }
    if (B && B.auto && !B.autoHold && B.phase === 'ally' && !B.ended) scheduleAuto(autoGapMs());
    toast('자동 전투 전략 — ' + STRATEGY_LABEL[st]);
    if (B) renderBattle();
    return st;
  }
  function cycleStrategy() { const cur = normStrategy(B ? B.autoStrategy : C.settings().autoStrategy); const i = STRATEGY_ORDER.indexOf(cur); return setAutoStrategy(STRATEGY_ORDER[(i + 1) % STRATEGY_ORDER.length]); }
  Battle.cycleStrategy = cycleStrategy;
  Battle.setStrategy = setAutoStrategy;
  Battle.getStrategy = function () { return B ? normStrategy(B.autoStrategy) : normStrategy(C.settings().autoStrategy); };
  // v4.13 — 즉시 결착: 남은 전투를 최대 속도(연출 끔 + 대기 최소)로 자동 진행해 결과까지 바로 보여 준다
  function exitFast(restoreFx) {
    if (!B) return;
    if (B._fxSaved != null) { if (restoreFx !== false) B.fx = B._fxSaved; B._fxSaved = null; }
    B.autoFast = false;
  }
  function toggleFast(on) {
    if (!B || B.ended) return false;
    const want = (on == null) ? !B.autoFast : !!on;
    if (want) {
      if (!B.autoFast) { B._fxSaved = B.fx; }
      B.autoFast = true; B.fx = 0; B.auto = true; B.autoHold = false; B.autoHoldWhy = null; B.autoHoldMsg = '';
      clearSel(); clearAutoTimer();
      toast('⚡ 즉시 결착 — 남은 전투를 최대 속도로 끝까지 진행합니다');
      scheduleAuto(10); renderBattle();
    } else {
      exitFast(true);
      toast('⚡ 즉시 결착 해제 — ' + (B.auto ? '자동 전투 계속' : '수동 조작'));
      renderBattle();
    }
    return B.autoFast;
  }
  function setAutoSpeed(v) {
    const n = Number(v);
    const sp = (n === 1) ? 1 : (n === 2) ? 2 : 4; // v4.15 — 1× · 2× · 4× (기본 4×)
    if (B) B.autoSpeed = sp;
    try { C.settings().autoSpeed = sp; localStorage.setItem('yg_settings_v3', JSON.stringify(C.settings())); } catch (e) { }
    if (B && B.auto && !B.autoHold && B.phase === 'ally' && !B.ended) scheduleAuto(autoGapMs());
    toast('⏩ 자동 배속 ×' + sp + ' — 행동 간격 ' + autoGapMs() + 'ms · 연출 ×' + sp);
    if (B) renderBattle();
    return sp;
  }
  function cycleAutoSpeed() {
    const cur = B ? ((B.autoSpeed === 1) ? 1 : (B.autoSpeed === 2) ? 2 : 4) : 4;
    return setAutoSpeed(cur === 1 ? 2 : cur === 2 ? 4 : 1);
  }
  Battle.setAutoSpeed = setAutoSpeed; Battle.toggleFast = toggleFast;
  // ===== v4.15: 자동 전투 중 지휘 개입 — 🤝 협공 지시 / 🩹 긴급 정비 =====
  //   지켜보며 지시하면 즉시 효과(추가 타격·회복) + 지휘 보너스 금화(+30G, 최대 +90G) → 즉시 결착(맹목 진행)보다 확실히 유리
  const INTER_CD = 3, INTER_GOLD = 30, INTER_GOLD_MAX = 90;
  const PINCER_CAP = 0.35;   // v4.17: 협공 지시 1회 피해 상한 = 대상 최대 병력의 35% (한 방 즉사 방지 · 대상 HP 최소 1 유지)
  function interReady(key) { if (!B || B.ended || B.autoFast) return false; const last = B['_inter_' + key]; return last == null || (B.turn - last) >= INTER_CD; }
  function interCdLeft(key) { if (!B) return 0; const last = B['_inter_' + key]; if (last == null) return 0; return Math.max(0, INTER_CD - (B.turn - last)); }
  function interLog(key, msg) {
    B['_inter_' + key] = B.turn;
    const prev = B.commandBonus || 0; const nb = Math.min(INTER_GOLD_MAX, prev + INTER_GOLD); const gain = nb - prev;
    B.commandBonus = nb;
    blog('🎖 ' + msg + (gain > 0 ? ' · 지휘 보너스 +' + gain + 'G' : ' · 지휘 보너스 상한 도달'));
    return gain;
  }
  // v4.16 — 협공 지시 대상 자격: 이번 턴 아군이 실제로 공격할 수 있는 사거리 안(이동 포함)에 있는 적만 (HP 1 빈사 제외)
  //   전투 개시 직후처럼 사거리 안에 적이 없으면 쿨다운·보너스를 소모하지 않고 안내 토스트만 띄운다.
  function pincerCandidates() {
    if (!B) return [];
    const al = alive('ally').filter(function (a) { return !(a.confuse > 0); });
    const en = alive('enemy').filter(function (u) { return u.hp > 1; });
    if (!al.length || !en.length) return [];
    const cache = {};
    return en.filter(function (e) {
      return al.some(function (a) {
        let tiles = cache[a.uid];
        if (!tiles) {
          tiles = [[a.x, a.y]];
          try { const r = computeReach(a); if (r && r.stand) tiles = tiles.concat(r.stand); } catch (_) { }
          cache[a.uid] = tiles;
        }
        const rng = effRange(a), minR = effMinRange(a);
        for (let i = 0; i < tiles.length; i++) {
          const d = mdist(tiles[i][0], tiles[i][1], e.x, e.y);
          if (d >= minR && d <= rng) return true;
        }
        return false;
      });
    });
  }
  Battle.pincerCandidates = pincerCandidates;
  function orderPincer() {
    if (!B || B.ended) return { ok: false, why: 'ended' };
    if (B.autoFast) { toast('⚡ 즉시 결착 중에는 지휘 개입을 쓸 수 없어요 — 자동 전투로 지켜보며 지시하세요'); return { ok: false, why: 'fast' }; }
    if (!interReady('pincer')) { const cd = interCdLeft('pincer'); toast('🤝 협공 지시 — 쿨다운 ' + cd + '턴 남음'); return { ok: false, why: 'cd', cd: cd }; }
    const en = alive('enemy'); if (!en.length) { toast('🤝 협공할 적 대상이 없습니다'); return { ok: false, why: 'none' }; }
    // v4.16 — 빈 대상 가드: 사거리 안에 협공할 적이 없으면 쿨다운·지휘 보너스를 소모하지 않고 안내만 (전투 개시 직후 헛사용 방지)
    const cands = pincerCandidates();   // HP 1 빈사 적 제외 · 이번 턴 아군 공격 사거리 안의 적만
    if (!cands.length) {
      const anyHp = en.some(function (u) { return u.hp > 1; });
      toast(anyHp ? '🤝 협공할 적 대상이 없습니다 — 적이 아군 사거리 안에 들어오면 사용할 수 있어요' : '🤝 협공할 수 있는 적이 없습니다 (남은 적이 빈사)');
      return { ok: false, why: anyHp ? 'notarget' : 'noeffect' };
    }
    let tgt = cands.filter(function (u) { return u.uid === B._focusUid; })[0];
    if (!tgt) tgt = cands.slice().sort(function (a, b) { return (a.hp * (1 + (a.def || 0) / 300)) - (b.hp * (1 + (b.def || 0) / 300)); })[0];
    const al = alive('ally');
    let raw = 0; al.forEach(function (a) { raw += Math.round((a.atk || 30) * 0.55 + 12); });
    raw = Math.max(15, Math.round(raw));
    // v4.17 — 협공 피해 상한: 대상 최대 병력의 35%까지(최소 1). 즉사급 한 방을 막아 전술 선택의 여지를 남긴다.
    const cap = Math.max(1, Math.round((tgt.maxHp || 0) * PINCER_CAP));
    const capped = raw > cap;
    const dmg = Math.min(raw, cap);
    const before = Math.round(tgt.hp);
    tgt.hp = Math.max(1, tgt.hp - dmg);   // battle-end 레이스 방지 — 협공만으로는 격파하지 않고 최소 1 HP는 남긴다
    tgt.morale = Math.max(0, tgt.morale - 16); tgt._hitTurn = B.turn;
    B._pincerUid = tgt.uid; B._pincerUntil = B.turn + 1;
    const dealt = before - Math.round(tgt.hp);
    if (!(dealt > 0)) { tgt.hp = before; return { ok: false, why: 'noeffect' }; }
    if (B.fx >= 1) { try { addFloatAt(tgt.px, tgt.py - TILE * 1.05, '협공! -' + dealt, '#ffe27a', true); } catch (e) { } }
    try { C.sfx('crit'); } catch (e) { }
    const capTxt = capped ? ' · 상한 ' + Math.round(PINCER_CAP * 100) + '%' : '';
    const gain16 = interLog('pincer', '🤝 협공 지시 — ' + tgt.name + '에게 협공! -' + dealt + capTxt + ' (남은 HP ' + Math.round(tgt.hp) + '/' + Math.round(tgt.maxHp) + ')');
    // v4.16 — 효과가 발동한 경우 항상 명확한 결과 토스트(피해량·지휘 보너스·쿨다운)
    toast('🤝 협공 지시 — ' + tgt.name + '에게 협공! -' + dealt + capTxt + (gain16 > 0 ? ' · 지휘 보너스 +' + gain16 + 'G' : '') + ' (쿨다운 ' + INTER_CD + '턴)');
    if (YG.UI) YG.UI._toastKeepUntil = Date.now() + 2600;
    renderBattle();
    return { ok: true, dmg: dealt, target: tgt.name, gain: gain16, raw: raw, cap: cap, capped: capped };
  }
  function orderRepair() {
    if (!B || B.ended) return { ok: false, why: 'ended' };
    if (B.autoFast) { toast('⚡ 즉시 결착 중에는 지휘 개입을 쓸 수 없어요 — 자동 전투로 지켜보며 지시하세요'); return { ok: false, why: 'fast' }; }
    if (!interReady('repair')) { const cd = interCdLeft('repair'); toast('🩹 긴급 정비 — 쿨다운 ' + cd + '턴 남음'); return { ok: false, why: 'cd', cd: cd }; }
    const al = alive('ally'); if (!al.length) return { ok: false, why: 'none' };
    const need = al.some(function (u) { return u.hp < u.maxHp; });
    if (!need) { toast('🩹 긴급 정비 — 아군 병력이 이미 가득합니다'); return { ok: false, why: 'noeffect' }; }
    let tot = 0;
    al.forEach(function (u) {
      const b0 = u.hp; u.hp = Math.min(u.maxHp, u.hp + Math.round(u.maxHp * 0.18)); tot += (u.hp - b0);
      u.morale = Math.min(100, u.morale + 12);
      if (B.fx >= 1 && u.hp > b0) { try { addFloatAt(u.px, u.py - TILE * 0.95, '+' + (u.hp - b0), '#9ff0bd', false); } catch (e) { } }
    });
    if (!(tot > 0)) return { ok: false, why: 'noeffect' };
    try { C.sfx('levelup'); } catch (e) { }
    const gain16r = interLog('repair', '🩹 긴급 정비 — 아군 병력 +' + tot + ' 회복 · 사기 +12');
    toast('🩹 긴급 정비 — 아군 병력 +' + tot + ' 회복 · 사기 +12' + (gain16r > 0 ? ' · 지휘 보너스 +' + gain16r + 'G' : '') + ' (쿨다운 ' + INTER_CD + '턴)');
    if (YG.UI) YG.UI._toastKeepUntil = Date.now() + 2600;
    renderBattle();
    return { ok: true, healed: tot, gain: gain16r };
  }
  Battle.orderPincer = orderPincer; Battle.orderRepair = orderRepair; Battle.interCdLeft = interCdLeft;
  // v4.13 — 전력비(우세 판단): 병력 × (1 + 공격/300 + 방어/300) 합산 · 협공 대상 선정
  function sidePower(side) { let p = 0; alive(side).forEach(function (u) { p += u.hp * (1 + (u.atk || 0) / 300 + (u.def || 0) / 300); }); return p; }
  function allyPowerRatio() { const e = sidePower('enemy'); return e > 0 ? sidePower('ally') / e : 9; }
  function focusTargetUid() {
    if (B._pincerUntil && B.turn <= B._pincerUntil && B._pincerUid) { const pt = alive('enemy').filter(function (e) { return e.uid === B._pincerUid; })[0]; if (pt) return pt.uid; } // v4.15: 협공 지시 대상 고정
    if (B._focusTurn === B.turn && B._focusUid) return B._focusUid;
    const en = alive('enemy'); if (!en.length) { B._focusUid = null; return null; }
    const helpers = alive('ally');
    let best = null, bs = 1e18;
    en.forEach(function (e) {
      const tough = e.hp * (1 + (e.def || 0) / 300);
      let d = 99; helpers.forEach(function (a) { const dd = mdist(a.x, a.y, e.x, e.y); if (dd < d) d = dd; });
      const sc = tough + d * 22 + (e.commander ? 90 : 0);
      if (sc < bs) { bs = sc; best = e; }
    });
    B._focusTurn = B.turn; B._focusUid = best ? best.uid : null;
    return B._focusUid;
  }
  function isAdvantageous() { return allyPowerRatio() >= 1.12; }
  // ===== v4.14: 대장 보존·위기 후퇴 보조 =====
  //   allyRetreatTile: 이번 턴 닿을 수 있는 칸 중 '다음 적 턴 위협 범위(위험 칸)' 밖이면서 적과 멀고 본진·지형이 유리한 칸
  // v4.14 — 다가올 적 1턴 예상 피해 지도(칸별): 적이 다음 턴 설 수 있는 칸에서 공격 가능한 모든 칸에 estimateDamage 합산
  function allyThreatMap(u) {
    const set = {};
    try {
      if (!B || !u) return set;
      alive('enemy').forEach(function (e) {
        const reach = computeReach(e); const rng = effRange(e), minR = effMinRange(e);
        reach.stand.forEach(function (t) {
          for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
            if (!V3.walkable(B.grid[y][x])) continue;
            const d = mdist(x, y, t[0], t[1]);
            if (d >= minR && d <= rng) { const k = x + ',' + y; set[k] = (set[k] || 0) + estimateDamage(e, u, terrAt(x, y).def, { dist: d }); }
          }
        });
      });
    } catch (e) { }
    return set;
  }
  function allyRetreatTile(u, reach, danger, threatMap) {
    try {
      const enemies = alive('enemy'); if (!enemies.length || !reach || !reach.stand || !reach.stand.length) return null;
      const hq = B.hqAlly; const hqF = hq ? hqReturnField(u, hq) : null;
      const cap = u.hp * 0.35;
      let best = null;
      reach.stand.forEach(function (t) {
        const x = t[0], y = t[1], k = x + ',' + y;
        if (danger && danger[k]) return;                 // 위험 칸 제외
        const th = threatMap ? (threatMap[k] || 0) : 0;
        if (threatMap && th >= cap) return;              // 예상 피해가 현재 병력의 35% 이상인 칸 제외
        let nd = 99; enemies.forEach(function (e) { const d = mdist(x, y, e.x, e.y); if (d < nd) nd = d; });
        const hqB = (hqF && hqF[k] != null) ? Math.max(0, 14 - hqF[k]) * 5 : 0;
        const sc = nd * 10 + hqB + terrAt(x, y).def * 0.6 - t[2] * 0.4 - th * 0.5;
        if (!best || sc > best.sc) best = { x: x, y: y, sc: sc };
      });
      return best;
    } catch (e) { return null; }
  }
  //   allySafeAdvance: bestAllyAdvance와 같은 전진 점수지만 '위험 칸'은 제외하고 고른다(대장이 적 위협 범위 밖에서 앞장서는 후방 지휘)
  function allySafeAdvance(u, reach, danger, threatMap) {
    try {
      const enemies = alive('enemy'); if (!enemies.length || !reach || !reach.stand || !reach.stand.length) return null;
      const mt = moveType(u), block = occupiedKeys(u);
      // v4.14 — 대장은 동료 최전선보다 앞서 적 진영 깊숙이 들어가지 않는다(빠른 기병 대장이 혼자 돌격해 죽던 문제)
      const neDist = function (x, y) { let d = 99; enemies.forEach(function (e) { const dd = mdist(x, y, e.x, e.y); if (dd < d) d = dd; }); return d; };
      let frontD = 99;
      alive('ally').forEach(function (a) { if (a === u) return; const nd = neDist(a.x, a.y); if (nd < frontD) frontD = nd; });
      const cap = u.hp * 0.35;
      let best = null;
      enemies.forEach(function (e) {
        const goals = attackGoalKeys(u, e, block); if (!goals.length) return;
        const field = moveField(mt, goals, block);
        reach.stand.forEach(function (t) {
          const x = t[0], y = t[1], k = x + ',' + y; const fd = field[k]; if (fd == null) return;
          if (danger && danger[k]) return;
          if (threatMap && (threatMap[k] || 0) >= u.hp * 0.5) return;   // 다음 적 턴 예상 피해가 현재 병력의 50% 이상인 칸 제외
          if (frontD < 99 && neDist(x, y) < frontD) return;
          const ping = u._aiPrevTile && u._aiPrevTile.x === x && u._aiPrevTile.y === y;
          const sc = -Math.min(fd, 60) * 20 + terrAt(x, y).def * 0.45 - t[2] * 0.2 - (e.commander ? 2 : 0) + (e.uid === B._focusUid ? 8 : 0) - (ping ? 400 : 0) - (threatMap ? (threatMap[k] || 0) * 0.3 : 0);
          if (!best || sc > best.sc) best = { x: x, y: y, sc: sc, fd: fd, targetName: e.name };
        });
      });
      return best;
    } catch (e) { return null; }
  }
  // 아군이 적을 칠 때의 점수 (격파각 → 약한 적 → 상성 우위 → 반격 위험 → 대장)
  function allyTargetScore(att, t, tx, ty) {
    const d = mdist(tx, ty, t.x, t.y);
    const tdef = terrAt(t.x, t.y).def, adef = terrAt(tx, ty).def;
    const ratio = t.hp / t.maxHp;
    const dmg = estimateDamage(att, t, tdef, { dist: d });
    const aff = YG.affinityMul(att.role, t.role, d);
    let sc = 0;
    if (dmg >= t.hp) sc += 1000 + Math.round(ratio * 100); else sc += Math.round(dmg * 1.4);
    sc += Math.round((1 - ratio) * 320) + (ratio <= 0.5 ? 220 : 0);
    if (aff >= 1.19) sc += Math.round((aff - 1) * 600); else if (aff < 1) sc -= Math.round((1 - aff) * 500);
    const canCounter = canCounterFrom(t, d);
    if (canCounter) {
      const cd = Math.round(estimateDamage(t, att, adef, { dist: d }) * 0.7);
      sc -= cd * 1.1;
      if (cd >= att.hp) sc -= att.commander ? 3000 : 800;
    } else if (RANGED_ROLES[att.role]) sc += 90;
    if (t.commander) sc += 140;
    sc += adef * 1.2; sc -= d * 2;
    // v4.13 — 협공: 같은 페이즈의 협공 대상(+130) · 이미 다른 아군이 때린 적(+90) 우선
    if (B && t.uid === B._focusUid) sc += 130;
    if (B && t._hitTurn === B.turn) sc += 90;
    return Math.round(sc);
  }
  function allyAttackOptions(u, reach, filterTile) {
    const out = []; const bestByTarget = {};
    const enemies = alive('enemy'); if (!enemies.length) return out;
    reach.stand.forEach(function (t) {
      const tx = t[0], ty = t[1];
      if (filterTile && !filterTile(tx, ty)) return;   // v4.11 — 대장 리쉬(본진 복귀 여유) 밖 칸 제외
      enemies.forEach(function (e) {
        const d = mdist(tx, ty, e.x, e.y);
        if (!attackDistOk(u, d)) return;
        const sc = allyTargetScore(u, e, tx, ty) - t[2] * 0.3;
        const cur = bestByTarget[e.uid];
        if (!cur || sc > cur.score) bestByTarget[e.uid] = { t: e, tx: tx, ty: ty, score: sc, cost: t[2] };
      });
    });
    Object.keys(bestByTarget).forEach(function (k) { out.push(bestByTarget[k]); });
    out.sort(function (a, b) { return b.score - a.score; });
    return out;
  }
  // 가장 가까운 적의 '공격 가능 위치'까지 실제 이동 비용 거리장으로 최선의 전진 칸을 고른다 (아군 자동 전투·추천 이동)
  // v4.13 — 함께 진격하는 동료 그룹(본진에 남아 수비하는 대장 등은 제외 — 수비 병력 쪽으로 되돌아가는 것을 막는다)
  function advanceGroup() {
    const all = alive('ally');
    if (!B) return all;
    const strat = normStrategy(B.autoStrategy);
    if (strat === 'smart' && B._advInit == null) B._advInit = isAdvantageous();
    const adv13 = (strat === 'smart') ? !!B._advInit : false;
    if (strat === 'defend') return [];
    if (strat === 'cmdhold') return all.filter(function (a) { return !a.commander; });
    if (strat === 'smart' && !adv13) return all.filter(function (a) { return !a.commander; });
    return all;
  }
  function bestAllyAdvance(u, reach) {
    const enemies = alive('enemy'); if (!enemies.length || !reach || !reach.stand || !reach.stand.length) return null;
    const mt = moveType(u); const block = occupiedKeys(u);
    let best = null;
    let danger13 = null; try { danger13 = computeDanger(); } catch (e) { danger13 = null; }
    enemies.forEach(function (e) {
      const goals = attackGoalKeys(u, e, block); if (!goals.length) return;
      const field = moveField(mt, goals, block);
      reach.stand.forEach(function (t) {
        const x = t[0], y = t[1], k = x + ',' + y; const fd = field[k]; if (fd == null) return;
        // v4.13 — 협공: 같은 페이즈의 협공 대상 쪽으로 모이기(+8) · 직전 칸으로 되돌아가는 왕복 금지(-400)
        const ping = u._aiPrevTile && u._aiPrevTile.x === x && u._aiPrevTile.y === y;
        // v4.13b — 이번 턴 공격이 가능한 칸(fd=0)이면 적 위협 범위 밖에서 때리는 자리를 우선한다(사거리 2 장수의 원거리 협공 유도)
        const safeHit = (fd === 0 && danger13 && !danger13[k]) ? 26 : 0;
        const sc = -Math.min(fd, 60) * 20 + terrAt(x, y).def * 0.45 - t[2] * 0.2 - (e.commander ? 2 : 0) + (e.uid === B._focusUid ? 8 : 0) - (ping ? 400 : 0) + safeHit;
        if (!best || sc > best.sc) best = { x: x, y: y, sc: sc, fd: fd, targetName: e.name };
      });
    });
    return best;
  }
  // 자동 전투 토글 — 언제든(아군·적군 페이즈 모두) 다시 누르면 즉시 수동 복귀
  function toggleAuto(force) {
    if (!B || B.ended) return false;
    const on = (force == null) ? !B.auto : !!force;
    if (!on && B.autoFast) { exitFast(true); }
    B.auto = on;
    B.autoHold = false; B.autoHoldWhy = null; B.autoHoldMsg = '';
    clearAutoTimer();
    if (B.auto && B.mode !== 'idle' && B.mode !== 'busy') clearSel();
    toast(B.auto ? '⏩ 자동 전투 시작 — 전투가 끝날 때까지 연속 자동 진행 (상단 ⏸ 자동 진행 중을 누르면 즉시 해제 · 맵 탭하면 수동 복귀)' : '⏸ 자동 전투 OFF — 수동 조작');
    if (B.auto) scheduleAuto(autoGapMs());   // v4.16: 예약을 먼저 걸고 렌더해야 상단 버튼이 '진행 중'으로 바로 표시된다
    renderBattle();
    return B.auto;
  }
  // v4.10 — 맵을 누르면(애니메이션 중이라도) 즉시 자동 해제 + 일시정지 해제
  function autoOffByTouch() {
    if (!B || !B.auto) return;
    B.auto = false; B.autoHold = false; B.autoHoldWhy = null; B.autoHoldMsg = '';
    clearAutoTimer();
    toast('⏸ 자동 전투 OFF — 수동 조작');
    renderBattle();
  }
  Battle.toggleAuto = toggleAuto;
  Battle.setAuto = function (on) { return toggleAuto(!!on); };
  Battle.isAuto = function () { return !!(B && B.auto); };
  Battle.autoGap = function () { return AUTO_GAP_MS; };
  // v4.9 — 아군 대장 ★ 자동 이동: 적 위험 범위(다음 적 턴에 적이 닿는 칸)를 피해 가장 안전한 칸으로 접근/대기
  // v4.11 — 본진 리쉬 필터(본진 복귀 여유가 남는 칸만) 추가 → 적이 본진에 가까워지면 대장도 본진 쪽으로 물러난다
  function commanderAdvance(u, reach, leashFilter) {
    const enemies = alive('enemy'); if (!enemies.length || !reach || !reach.stand || !reach.stand.length) return null;
    let danger = {};
    try { danger = computeDanger() || {}; } catch (e) { danger = {}; }
    const curKey = u.x + ',' + u.y;
    const cand = leashFilter ? reach.stand.filter(function (t) { return leashFilter(t[0], t[1]); }) : reach.stand;
    let best = null;
    cand.forEach(function (t) {
      const k = t[0] + ',' + t[1];
      const risky = !!danger[k];
      let md = 999; enemies.forEach(function (e) { const d = mdist(t[0], t[1], e.x, e.y); if (d < md) md = d; });
      const ping = u._aiPrevTile && u._aiPrevTile.x === t[0] && u._aiPrevTile.y === t[1];
      const sc = (risky ? -1000 : 0) + terrAt(t[0], t[1]).def * 0.5 - Math.min(md, 12) * 3 - t[2] * 0.15 - (ping ? 120 : 0);
      if (!best || sc > best.sc) best = { x: t[0], y: t[1], sc: sc, risky: risky, md: md };
    });
    // v4.13 — 제자리 왕복 방지: 현재 칸이 안전하고 최선 칸과 차이가 작으면(≤30) 제자리 고수
    if (best && !danger[curKey]) {
      let cmd = 999; enemies.forEach(function (e) { const d = mdist(u.x, u.y, e.x, e.y); if (d < cmd) cmd = d; });
      const curSc = terrAt(u.x, u.y).def * 0.5 - Math.min(cmd, 12) * 3;
      if (!best.risky && curSc >= best.sc - 30) return { x: u.x, y: u.y, sc: curSc, stay: true, md: cmd };
    }
    if (!best) {
      // 허용 칸이 하나도 없으면(이미 리쉬 밖) 본진 쪽으로 한 걸음
      if (leashFilter && B.hqAlly) {
        const field = hqReturnField(u, B.hqAlly);
        reach.stand.forEach(function (t) {
          const f = field[t[0] + ',' + t[1]]; if (f == null) return;
          const sc = -f * 10 + terrAt(t[0], t[1]).def * 0.3;
          if (!best || sc > best.sc) best = { x: t[0], y: t[1], sc: sc, md: 0 };
        });
      }
      if (!best) return null;
    }
    // 갈 수 있는 모든 칸이 적 위험 범위면 제자리에 머무는 편이 낫다(상대가 이미 닿는 자리라면 기존 진행을 따른다)
    if (best.risky && !danger[curKey]) return { x: u.x, y: u.y, sc: best.sc, stay: true };
    return best;
  }
  // v4.11 — 본진 위(또는 복귀 중 자리)에서 '이동 없이' 할 수 있는 것만: 공격 → 회복 → 공격 책략 → 자기 강화 → 대기
  async function allyHqHoldAction(u) {
    const stay = { stand: [[u.x, u.y, 0]], dist: {}, prev: {} };
    const hp0 = u.commander ? '★ ' : '🛡 ';
    // ① 제자리 공격 (반격에 격파되는 자살 공격은 거른다)
    const opts = allyAttackOptions(u, stay);
    if (opts.length && opts[0].score > -1500) {
      const p = opts[0];
      blog('⏩ ' + hp0 + u.name + ' 본진 사수 — ' + p.t.name + ' 공격');
      await doAttack(u, p.t, { auto: true });
      return 'attack';
    }
    if (u.skills && u.skills.length) {
      const rngAdd = stratRangeAdd(u);
      // ② 회복 책략 (제자리 사거리 안)
      const healSkill = u.skills.filter(function (s) { const d = YG.STRATEGIES[s]; return d && d.base === 'resupply' && d.target === 'ally' && u.mp >= d.mp; }).sort(function (a, b) { return YG.STRATEGIES[b].pow - YG.STRATEGIES[a].pow; })[0];
      if (healSkill) {
        const hurt = alive('ally').filter(function (a) { return a.hp < a.maxHp * (a.commander ? 0.75 : 0.55); });
        if (hurt.length) {
          hurt.sort(function (a, b) { return (b.commander ? 1 : 0) - (a.commander ? 1 : 0) || (a.hp / a.maxHp) - (b.hp / b.maxHp); });
          const tg = hurt[0]; const rng = YG.STRATEGIES[healSkill].range + rngAdd;
          if (mdist(u.x, u.y, tg.x, tg.y) <= rng) {
            blog('⏩ ' + hp0 + u.name + ' → ' + tg.name + ' 회복 책략');
            await doStrategy(u, healSkill, tg, { auto: true });
            return 'heal';
          }
        }
      }
      // ③ 공격 책략 (제자리 사거리 안)
      const atkSkills = u.skills.filter(function (s) { const d = YG.STRATEGIES[s]; return d && d.target === 'enemy' && u.mp >= d.mp; });
      if (atkSkills.length) {
        let bestF = null, bestSc = -1e9, bestSid = null;
        atkSkills.forEach(function (sid) {
          const rng = YG.STRATEGIES[sid].range + rngAdd;
          alive('enemy').forEach(function (f) {
            if (mdist(u.x, u.y, f.x, f.y) > rng) return;
            const sc = allyTargetScore(u, f, u.x, u.y);
            if (sc > bestSc) { bestSc = sc; bestF = f; bestSid = sid; }
          });
        });
        if (bestF && bestSc > 80) {
          blog('⏩ ' + hp0 + u.name + ' → ' + bestF.name + ' 책략');
          await doStrategy(u, bestSid, bestF, { auto: true });
          return 'strategy';
        }
      }
      // ④ 자기 강화 (제자리)
      const selfBuff = u.skills.filter(function (s) { const d = YG.STRATEGIES[s]; return d && d.target === 'self' && u.mp >= d.mp; })[0];
      if (selfBuff && !(u.buff && (u.buff.turns > 0 || u.buff.charge || u.buff.powder))) {
        await doStrategy(u, selfBuff, u, { auto: true });
        blog('⏩ ' + hp0 + u.name + ' → ' + YG.STRATEGIES[selfBuff].name);
        return 'buff';
      }
    }
    return null;
  }
  // 아군 대장 자동 전투 본진 사수 가드 — 본진 위협이 있으면 처리하고 true, 없으면 false(기존 진격 로직)
  async function allyCommanderHqGuard(u, reach) {
    const hq = B.hqAlly; if (!hq) return false;
    const info = hqThreatInfo('ally', u.uid);
    if (!info.threatened) return false;
    const pfx = u.commander ? '★ ' : '🛡 ';
    if (u.x !== hq.x || u.y !== hq.y) {
      const rt = hqReturnTile(u, reach, hq);
      if (rt && (rt.x !== u.x || rt.y !== u.y)) {
        await moveUnitAnimated(u, rt.x, rt.y);
        blog('⏩ ' + pfx + u.name + (rt.onHq ? ' 본진 복귀 — 사수!' : ' 본진으로 복귀 중'));
      }
    }
    const act = await allyHqHoldAction(u);
    if (!act) blog('⏩ ' + pfx + u.name + ' 본진 사수 — 자리 지킴');
    return true;
  }
  async function allyAutoAct(u) {
    const reach = computeReach(u);
    const enemies = alive('enemy');
    if (!enemies.length) { finishUnitTurn(u); return; }
    const isCmd = !!u.commander;
    const strat = normStrategy(B.autoStrategy);
    // v4.14 — 약체 대장 판정: 대장 최대 병력이 동료 평균의 80% 미만이면(저렙 대장·책사 대장 등) 우세여도 앞장세우지 않고 본진 사수(cmdhold)로 돌린다
    const cmdFrail = (function () { if (!isCmd) return false; const oth = alive('ally').filter(function (a) { return a !== u && a.maxHp > 0; }); if (!oth.length) return false; let s = 0; oth.forEach(function (a) { s += a.maxHp; }); return u.maxHp < (s / oth.length) * 0.8; })();
    focusTargetUid();
    // v4.13 — 지능형(smart, 기본): 우세 전력(전력비 ≥ 112%)이면 대장도 함께 진격·협공한다 (열세일 때만 대장 본진 수비)
    //   우세 판단은 전투 시작 시점 기준으로 고정한다 — 전투 중 병력이 줄었다고 갑자기 대장이 후퇴·수비로 바뀌지 않게
    if (strat === 'smart' && B._advInit == null) B._advInit = isAdvantageous();
    const adv = (strat === 'smart') ? !!B._advInit : false;
    // v4.13 — 전략별 본진 수비 대상: defend=전원 · cmdhold=대장만 · smart=대장만(우세 아닐 때) · all=없음
    const holdSide = (strat === 'defend') || (strat === 'cmdhold' && isCmd) || (strat === 'smart' && isCmd && (!adv || cmdFrail));
    // v4.11 — 대장 ★ 본진 사수 하드 가드(본진 위협 시 제자리 사수·공격·회복만) · v4.13 smart는 우세 진격 중에도 본진이 실제 위협받으면 복귀 수비
    if ((holdSide || (strat === 'smart' && isCmd)) && await allyCommanderHqGuard(u, reach)) { finishUnitTurn(u); return; }
    // v4.12 — 수비 리쉬: 대장 수비(cmdhold)는 대장이 본진(및 인접 1칸) 안, 전원 수비(defend)는 전원이 본진 반경 3칸 안을 벗어나지 않는다
    //   (본진이 위협받으면 위의 하드 가드가 본진으로 복귀·제자리 사수)
    let leashFilter = null;
    if (holdSide && B.hqAlly && alive('ally').length > 1) {
      const allow = (strat === 'defend') ? 3 : 1;
      const field = hqReturnField(u, B.hqAlly);
      leashFilter = function (tx, ty) { const f = field[tx + ',' + ty]; return f != null && f <= allow; };
    }
    // ① 공격: 닿는 적이 있으면 최선의 한 수
    // ===== v4.14: 대장 보존·위기 후퇴 =====
    //   우세일 때 대장도 진격하는 smart 전략에서 대장 병력이 40% 이하(또는 55% 이하이면서 적 위협 범위 안)면 앞으로 나서지 않고
    //   다음 적 턴 위협 범위 밖으로 물러나 회복·방어를 우선한다(대장 전사 = 즉시 패배). 마지막 1명만 남으면 다시 싸운다.
    //   병력 25% 이하의 동료는 다른 아군이 싸우고 있을 때만 후퇴·회복한다(무한 후퇴 방지).
    const lastAliveNow = alive('ally').length <= 1;
    const dangerNow = (function () { try { return computeDanger() || {}; } catch (e) { return {}; } })();
    // v4.14 — 대장은 다음 적 1턴에 받을 '예상 피해 합'(칸별)을 계산해 둔다 — 예상 피해가 현재 병력의 50% 이상인 자리면 한 턴 물러난다
    const threatNow = (isCmd && !lastAliveNow) ? allyThreatMap(u) : null;
    const cmdRatio = u.maxHp > 0 ? u.hp / u.maxHp : 1;
    const hurtCmd = isCmd && !lastAliveNow && (cmdRatio <= 0.35 || (cmdRatio <= 0.5 && !!dangerNow[u.x + ',' + u.y]) || (threatNow && (threatNow[u.x + ',' + u.y] || 0) >= u.hp * 0.5));
    const hurtAlly = !isCmd && u.maxHp > 0 && u.hp / u.maxHp <= 0.25 && (!!dangerNow[u.x + ',' + u.y] || u.hp / u.maxHp <= 0.12) && alive('ally').filter(function (a) { return a !== u && a.hp / a.maxHp > 0.35; }).length > 0;
    if ((hurtCmd || hurtAlly) && !leashFilter) {
      const pfx1 = isCmd ? '★ ' : '';
      if (u.skills && u.skills.length) {
        const healS = u.skills.filter(function (s) { const d = YG.STRATEGIES[s]; return d && d.base === 'resupply' && d.target === 'ally' && u.mp >= d.mp; }).sort(function (a, b) { return YG.STRATEGIES[b].pow - YG.STRATEGIES[a].pow; })[0];
        if (healS) {
          const hurt = alive('ally').filter(function (a) { return a.hp < a.maxHp * 0.7; });
          hurt.sort(function (a, b) { return (b.commander ? 1 : 0) - (a.commander ? 1 : 0) || (a.hp / a.maxHp) - (b.hp / b.maxHp); });
          const tg = hurt[0];
          if (tg) {
            const spot = findStratSpot(u, reach, tg, YG.STRATEGIES[healS].range + stratRangeAdd(u));
            if (spot && (!dangerNow[spot.x + ',' + spot.y] || (spot.x === u.x && spot.y === u.y))) {
              if (spot.x !== u.x || spot.y !== u.y) await moveUnitAnimated(u, spot.x, spot.y);
              blog('⏩ ' + pfx1 + u.name + ' → ' + tg.name + ' 회복 책략(보존)');
              await doStrategy(u, healS, tg, { auto: true });
              finishUnitTurn(u); return;
            }
          }
        }
        const defS = u.skills.filter(function (s) { const d = YG.STRATEGIES[s]; return d && d.base === 'defUp' && d.target === 'self' && u.mp >= d.mp; }).sort(function (a, b) { return YG.STRATEGIES[b].pow - YG.STRATEGIES[a].pow; })[0];
        if (defS && (hurtCmd || dangerNow[u.x + ',' + u.y])) {
          const rt0 = allyRetreatTile(u, reach, dangerNow, threatNow);
          if (rt0 && (rt0.x !== u.x || rt0.y !== u.y)) await moveUnitAnimated(u, rt0.x, rt0.y);
          blog('⏩ ' + pfx1 + u.name + ' → ' + YG.STRATEGIES[defS].name + ' (보존)');
          await doStrategy(u, defS, u, { auto: true });
          finishUnitTurn(u); return;
        }
      }
      const rt = allyRetreatTile(u, reach, dangerNow, threatNow);
      if (rt && (rt.x !== u.x || rt.y !== u.y)) {
        const ox = u.x, oy = u.y;
        await moveUnitAnimated(u, rt.x, rt.y);
        u._aiPrevTile = { x: ox, y: oy };
        blog('⏩ ' + pfx1 + u.name + ' 후퇴 → ' + String.fromCharCode(65 + rt.x) + (rt.y + 1) + ' (보존)');
      } else blog('⏩ ' + pfx1 + u.name + ' 보존 — 자리 지킴');
      finishUnitTurn(u); return;
    }
    const opts = allyAttackOptions(u, reach, leashFilter);
    if (opts.length) {
      const p = opts[0];
      if (p.tx !== u.x || p.ty !== u.y) await moveUnitAnimated(u, p.tx, p.ty);
      blog('⏩ ' + u.name + ' → ' + p.t.name + ' 공격');
      await doAttack(u, p.t, { auto: true });
      finishUnitTurn(u); return;
    }
    // ② 책략: 아군 회복 → 적 책략 → 자기 강화
    if (u.skills && u.skills.length) {
      const healSkill = u.skills.filter(function (s) { const d = YG.STRATEGIES[s]; return d && d.base === 'resupply' && d.target === 'ally' && u.mp >= d.mp; }).sort(function (a, b) { return YG.STRATEGIES[b].pow - YG.STRATEGIES[a].pow; })[0];
      if (healSkill) {
        const hurt = alive('ally').filter(function (a) { return a.hp < a.maxHp * (a.commander ? 0.75 : 0.55); });
        if (hurt.length) {
          hurt.sort(function (a, b) { return (b.commander ? 1 : 0) - (a.commander ? 1 : 0) || (a.hp / a.maxHp) - (b.hp / b.maxHp); });
          const tg = hurt[0]; const spot = findStratSpot(u, reach, tg, YG.STRATEGIES[healSkill].range + stratRangeAdd(u));
          if (spot && (!leashFilter || leashFilter(spot.x, spot.y))) {
            if (spot.x !== u.x || spot.y !== u.y) await moveUnitAnimated(u, spot.x, spot.y);
            blog('⏩ ' + u.name + ' → ' + tg.name + ' 회복 책략');
            await doStrategy(u, healSkill, tg, { auto: true });
            finishUnitTurn(u); return;
          }
        }
      }
      const atkSkills = u.skills.filter(function (s) { const d = YG.STRATEGIES[s]; return d && d.target === 'enemy' && u.mp >= d.mp; });
      if (atkSkills.length) {
        let bestF = null, bestSpot = null, bestSc = -1e9, bestSid = null;
        atkSkills.forEach(function (sid) {
          const rng = YG.STRATEGIES[sid].range + stratRangeAdd(u);
          enemies.forEach(function (f) {
            const spot = findStratSpot(u, reach, f, rng); if (!spot) return;
            if (leashFilter && !leashFilter(spot.x, spot.y)) return;   // v4.11 — 대장은 리쉬 밖으로 나가 책략 쓰지 않는다
            const sc = allyTargetScore(u, f, spot.x, spot.y);
            if (sc > bestSc) { bestSc = sc; bestF = f; bestSpot = spot; bestSid = sid; }
          });
        });
        if (bestF && bestSpot && bestSc > 80) {
          if (bestSpot.x !== u.x || bestSpot.y !== u.y) await moveUnitAnimated(u, bestSpot.x, bestSpot.y);
          blog('⏩ ' + u.name + ' → ' + bestF.name + ' 책략');
          await doStrategy(u, bestSid, bestF, { auto: true });
          finishUnitTurn(u); return;
        }
      }
      const selfBuff = u.skills.filter(function (s) { const d = YG.STRATEGIES[s]; return d && d.target === 'self' && u.mp >= d.mp; })[0];
      if (selfBuff && !(u.buff && (u.buff.turns > 0 || u.buff.charge || u.buff.powder))) {
        const mv0 = bestAllyAdvance(u, reach);
        // v4.13 — 자기 강화로 턴을 낭비하지 않는다: 이번 턴 공격할 수 없으면 일단 진격(이동)하고, 적이 바로 앞이거나 수비 자리일 때만 강화
        const canBuffNow = mv0 && (mv0.fd <= 1 || (holdSide && leashFilter && leashFilter(u.x, u.y)));
        if (canBuffNow) {
          await doStrategy(u, selfBuff, u, { auto: true });
          blog('⏩ ' + u.name + ' → ' + YG.STRATEGIES[selfBuff].name);
          finishUnitTurn(u); return;
        }
      }
    }
    // ③ 이동: 실제 이동 비용 거리장으로 가장 가까운 적 쪽으로 접근
    //   · all(전원 공격): 대장 포함 전원 bestAllyAdvance로 적극 진격
    //   · defend(전원 수비): 전원 대장처럼 위험 범위를 피하며 본진 리쉬 안에서 대응
    //   · cmdhold(기본): 대장만 다른 아군이 살아 있을 때 적 위험 범위를 피해 + 본진 리쉬 안에서 안전하게, 나머지는 전원 공격
    const lastAlive = alive('ally').length <= 1;
    let mv;
    if (strat === 'all' || adv) {
      mv = (isCmd && cmdFrail && !lastAlive) ? commanderAdvance(u, reach, leashFilter) : bestAllyAdvance(u, reach);
      // v4.14 — 우세 진격 중 대장은 적 위협 범위 밖 + 동료 최전선 뒤에서만 전진한다(혼자 돌격해 전사 → 즉시 패배 방지)
      if (adv && isCmd && !(cmdFrail && !lastAlive)) {
        const safeMv = allySafeAdvance(u, reach, dangerNow, threatNow);
        if (safeMv) mv = safeMv;
        else { const rt2 = allyRetreatTile(u, reach, dangerNow, threatNow); if (rt2 && (rt2.x !== u.x || rt2.y !== u.y)) mv = { x: rt2.x, y: rt2.y }; }
      }
    }
    else if (strat === 'defend') mv = commanderAdvance(u, reach, leashFilter);
    else mv = (isCmd && !lastAlive) ? commanderAdvance(u, reach, leashFilter) : bestAllyAdvance(u, reach);
    if (mv && !mv.stay && (mv.x !== u.x || mv.y !== u.y)) {
      const ox = u.x, oy = u.y;
      await moveUnitAnimated(u, mv.x, mv.y);
      u._aiPrevTile = { x: ox, y: oy };   // v4.13 — 왕복 감지용 직전 칸
      u._idleTurns = 0;
      blog('⏩ ' + u.name + ' 이동 → ' + String.fromCharCode(65 + mv.x) + (mv.y + 1));
    } else {
      // v4.13 — 제자리 정체 방지: 2턴 연속 아무것도 안 했으면 왕복 패널티를 풀고 다시 전진한다
      u._idleTurns = (u._idleTurns || 0) + 1;
      if (u._idleTurns >= 2 && !leashFilter) {
        u._aiPrevTile = null;
        const alt = bestAllyAdvance(u, reach);
        if (alt && !alt.stay && (alt.x !== u.x || alt.y !== u.y)) {
          await moveUnitAnimated(u, alt.x, alt.y);
          u._idleTurns = 0;
          blog('⏩ ' + u.name + ' 이동 → ' + String.fromCharCode(65 + alt.x) + (alt.y + 1));
        }
      }
    }
    finishUnitTurn(u);
  }
  async function runAutoAlly() {
    autoTimer = null;
    if (!B || !B.auto || B.ended) return;
    if (YG.UI.currentScreen && YG.UI.currentScreen() !== 'battle') return;
    if (B.phase !== 'ally') return;
    if (B.busy) { scheduleAuto(autoGapMs()); return; }
    const unacted = alive('ally').filter(function (x) { return !x.acted && !(x.confuse > 0); });
    // v4.9 — 대장은 마지막에 행동(다른 장수가 먼저 길을 열고 적을 묶은 뒤 안전하게 접근)
    const u = unacted.filter(function (x) { return !x.commander; })[0] || unacted[0];
    if (!u) {
      if (alive('ally').every(function (x) { return x.acted || x.confuse > 0; })) endAllyPhase();
      return;
    }
    clearSel(); B.sel = u.uid; B.busy = true; B.mode = 'busy'; renderBattle();
    try { await allyAutoAct(u); } catch (e) { u.acted = true; }
    if (!B || B.ended) return;
    if (B.busy && B.phase === 'ally') B.busy = false;
    if (B.auto && B.phase === 'ally' && !B.ended && !B.autoHold) {
      // v4.10 — 아직 행동할 아군이 남아 있을 때만 위기(대장·아군 병력 급감, 아군 1명 남음) 체크 후 그 턴 한 번 멈춘다
      //   (마지막 아군이 행동한 뒤에는 턴 종료→적 페이즈→새 턴 시작(autoOnAllyTurnStart)에서 위기를 판정한다)
      const unactedLeft = alive('ally').filter(function (x) { return !x.acted && !(x.confuse > 0); }).length;
      if (unactedLeft && B._autoCrisisTurn !== B.turn) {
        const cr = autoCrisisReason();
        if (cr) { if (B.autoFast) { scheduleAuto(autoGapMs()); return; } holdAuto('crisis', cr); return; }   // v4.13b — 즉시 결착 중엔 위기 정지로 멈추지 않게
      }
      scheduleAuto(autoGapMs());
    }
  }
  Battle.runAutoAlly = runAutoAlly;
  async function enemyAct(eu) {
    const reach = computeReach(eu);
    if (eu.commander && (eu.stance || 'hold') === 'hold') return await enemyCommanderAct(eu, reach);
    // v4.11 — 돌격 성향 대장(수비전 침공군 등)도 본진이 위협받으면 본진을 비우지 않고 사수
    if (eu.commander && B.hqEnemy) {
      const done = await enemyCommanderHqGuard(eu, reach);
      if (done) { eu.acted = true; renderBattle(); return; }
    }
    return await enemySoldierAct(eu, reach);
  }

  // ---------- 적 대장 ★ — 철벽 보호 ----------
  async function enemyCommanderAct(eu, reach) {
    const hq = B.hqEnemy;
    const ratio = eu.hp / eu.maxHp;
    const low = ratio <= 0.35;
    // v4.11 — 본진 사수 하드 가드: 본진 위협(아군이 본진 반경 안·본진 도달/공격 가능)이면 옆으로 피하지 않고 본진 사수
    if (hq && await enemyCommanderHqGuard(eu, reach)) { eu.acted = true; renderBattle(); return; }
    // ① HP가 낮으면 회복·방어 최우선
    if (eu.skills && eu.skills.length) {
      const healSkill = eu.skills.filter(function (s) { const d = YG.STRATEGIES[s]; return d && d.base === 'resupply' && d.target === 'ally' && eu.mp >= d.mp; }).sort(function (a, b) { return YG.STRATEGIES[b].pow - YG.STRATEGIES[a].pow; })[0];
      if (healSkill) {
        const hurt = alive('enemy').filter(function (a) { return a.hp < a.maxHp * (a === eu ? (low ? 0.7 : 0.55) : (a.commander ? 0.75 : 0.55)); });
        if (hurt.length) {
          hurt.sort(function (a, b) { return (a === eu ? -1 : 0) - (b === eu ? -1 : 0) || (a.commander ? -1 : 0) - (b.commander ? -1 : 0) || (a.hp / a.maxHp) - (b.hp / b.maxHp); });
          const tg = hurt[0]; const spot = findStratSpot(eu, reach, tg, YG.STRATEGIES[healSkill].range + stratRangeAdd(eu));
          if (spot) {
            await aiMoveTo(eu, spot.x, spot.y);
            await doStrategy(eu, healSkill, tg, { auto: true });
            aiLog({ turn: B.turn, uid: eu.uid, name: eu.name, commander: true, action: 'heal', skill: healSkill, target: tg.name, hpRatio: Math.round(ratio * 100) / 100, tile: [eu.x, eu.y] });
            eu.acted = true; renderBattle(); return;
          }
        }
      }
      const defBuff = eu.skills.filter(function (s) { const d = YG.STRATEGIES[s]; return d && d.base === 'defUp' && d.target === 'self' && eu.mp >= d.mp; }).sort(function (a, b) { return YG.STRATEGIES[b].pow - YG.STRATEGIES[a].pow; })[0];
      if (defBuff && (low || (threatenedByAlly(eu.x, eu.y) && ratio < 0.75))) {
        await doStrategy(eu, defBuff, eu, { auto: true });
        aiLog({ turn: B.turn, uid: eu.uid, name: eu.name, commander: true, action: 'guard', skill: defBuff, hpRatio: Math.round(ratio * 100) / 100, tile: [eu.x, eu.y] });
        eu.acted = true; renderBattle(); return;
      }
      const atkSkills = eu.skills.filter(function (s) { const d = YG.STRATEGIES[s]; return d && d.target === 'enemy' && eu.mp >= d.mp; });
      if (atkSkills.length && !low) {
        let bestS = null, bestF = null, bestSpot = null, bestSid = null;
        atkSkills.forEach(function (sid) {
          const rng = YG.STRATEGIES[sid].range + stratRangeAdd(eu);
          alive('ally').forEach(function (f) {
            const spot = findStratSpot(eu, reach, f, rng); if (!spot) return;
            if (hq && mdist(spot.x, spot.y, hq.x, hq.y) > 2) return;      // 대장은 본진 2칸 반경을 지킨다
            if (threatenedByAlly(spot.x, spot.y)) return;                 // 안전한 자리에서만
            const sc = targetScore(eu, f, spot.x, spot.y);
            if (!bestS || sc > bestS.sc) { bestS = { sc: sc, sid: sid, f: f, spot: spot }; }
          });
        });
        if (bestS && bestS.sc > -200 && Math.random() < 0.7) {
          await aiMoveTo(eu, bestS.spot.x, bestS.spot.y);
          await doStrategy(eu, bestS.sid, bestS.f, { auto: true });
          aiLog({ turn: B.turn, uid: eu.uid, name: eu.name, commander: true, action: 'strategy', skill: bestS.sid, target: bestS.f.name, score: bestS.sc, tile: [eu.x, eu.y] });
          eu.acted = true; renderBattle(); return;
        }
      }
    }
    // ② 이동·공격: 허용 반경(평시 본진 2칸 · 저체력이면 탈출 우선) 안에서 타일 점수 + 공격 점수 종합
    //    v4.11 — '전부 위협이면 본진 4칸 밖으로 후퇴' 탈출 로직 제거: 본진 위협은 위의 본진 사수 가드가 먼저 처리한다
    let stands = low ? reach.stand.slice() : reach.stand.filter(function (t) { return !hq || mdist(t[0], t[1], hq.x, hq.y) <= 2; });
    if (!stands.length) stands = reach.stand.slice();
    let best = null;
    stands.forEach(function (t) {
      const base = commanderTileScore(eu, t[0], t[1]) - t[2] * 0.25;
      if (!best || base > best.total) best = { x: t[0], y: t[1], total: base, base: base, atk: null };
      alive('ally').forEach(function (a) {
        if (!attackDistOk(eu, mdist(t[0], t[1], a.x, a.y))) return;
        const sc = targetScore(eu, a, t[0], t[1]);
        const total = base + sc;
        if (total > best.total) best = { x: t[0], y: t[1], total: total, base: base, atk: a, atkScore: sc };
      });
    });
    if (!best) { eu.acted = true; renderBattle(); return; }
    const moved = (best.x !== eu.x || best.y !== eu.y);
    if (moved) await aiMoveTo(eu, best.x, best.y);
    if (best.atk) {
      const atk = best.atk;
      const preRatio = Math.round(atk.hp / atk.maxHp * 100) / 100;
      const preAlive = atk.alive;
      await doAttack(eu, atk, { auto: true });
      aiLog({ turn: B.turn, uid: eu.uid, name: eu.name, commander: true, action: 'attack', target: atk.name, targetHpRatio: preRatio, killed: !atk.alive, score: best.atkScore, hpRatio: Math.round(ratio * 100) / 100, tile: [eu.x, eu.y], threatened: threatenedByAlly(eu.x, eu.y) });
    } else {
      aiLog({ turn: B.turn, uid: eu.uid, name: eu.name, commander: true, action: moved ? 'reposition' : 'hold', hpRatio: Math.round(ratio * 100) / 100, low: low, tile: [eu.x, eu.y], threatened: threatenedByAlly(eu.x, eu.y), dAlly: nearestAllyDistTo(eu.x, eu.y), dHq: hq ? mdist(eu.x, eu.y, hq.x, hq.y) : null, screen: screenCount(eu, eu.x, eu.y) });
    }
    eu.acted = true; renderBattle();
  }
  // v4.11 — 적 대장 본진 사수 가드(야전·공성·수비전 공통): 본진 위협 시 본진 이탈 금지 · 밖이면 최우선 복귀 · 제자리 행동만
  async function enemyCommanderHqGuard(eu, reach, info) {
    const hq = B.hqEnemy; if (!hq) return false;
    info = info || hqThreatInfo('enemy', eu.uid);
    if (!info.threatened) return false;
    const ratio = eu.hp / eu.maxHp;
    if (eu.x !== hq.x || eu.y !== hq.y) {
      const rt = hqReturnTile(eu, reach, hq);
      if (rt && (rt.x !== eu.x || rt.y !== eu.y)) {
        await aiMoveTo(eu, rt.x, rt.y);
        aiLog({ turn: B.turn, uid: eu.uid, name: eu.name, commander: true, action: rt.onHq ? 'hq-return' : 'hq-return-step', tile: [eu.x, eu.y], dHq: mdist(eu.x, eu.y, hq.x, hq.y), hpRatio: Math.round(ratio * 100) / 100 });
      }
    }
    const act = await enemyHqHoldAction(eu);
    if (!act) aiLog({ turn: B.turn, uid: eu.uid, name: eu.name, commander: true, action: 'hq-hold', tile: [eu.x, eu.y], onHq: (eu.x === hq.x && eu.y === hq.y), dHq: mdist(eu.x, eu.y, hq.x, hq.y), hpRatio: Math.round(ratio * 100) / 100, dAlly: nearestAllyDistTo(eu.x, eu.y) });
    return true;
  }
  // 적 대장 제자리 행동만(이동 없음): 회복 → 방어 강화 → 공격 책략 → 공격 → 대기
  async function enemyHqHoldAction(eu) {
    const ratio = eu.hp / eu.maxHp;
    if (eu.skills && eu.skills.length) {
      const rngAdd = stratRangeAdd(eu);
      const healSkill = eu.skills.filter(function (s) { const d = YG.STRATEGIES[s]; return d && d.base === 'resupply' && d.target === 'ally' && eu.mp >= d.mp; }).sort(function (a, b) { return YG.STRATEGIES[b].pow - YG.STRATEGIES[a].pow; })[0];
      if (healSkill) {
        const hurt = alive('enemy').filter(function (a) { return a.hp < a.maxHp * (a === eu ? 0.75 : (a.commander ? 0.75 : 0.55)); });
        if (hurt.length) {
          hurt.sort(function (a, b) { return (a === eu ? -1 : 0) - (b === eu ? -1 : 0) || (a.commander ? -1 : 0) - (b.commander ? -1 : 0) || (a.hp / a.maxHp) - (b.hp / b.maxHp); });
          const tg = hurt[0]; const rng = YG.STRATEGIES[healSkill].range + rngAdd;
          if (mdist(eu.x, eu.y, tg.x, tg.y) <= rng) {
            await doStrategy(eu, healSkill, tg, { auto: true });
            aiLog({ turn: B.turn, uid: eu.uid, name: eu.name, commander: true, action: 'heal', skill: healSkill, target: tg.name, hpRatio: Math.round(ratio * 100) / 100, tile: [eu.x, eu.y], hqGuard: true });
            return 'heal';
          }
        }
      }
      const defBuff = eu.skills.filter(function (s) { const d = YG.STRATEGIES[s]; return d && d.base === 'defUp' && d.target === 'self' && eu.mp >= d.mp; }).sort(function (a, b) { return YG.STRATEGIES[b].pow - YG.STRATEGIES[a].pow; })[0];
      if (defBuff && !(eu.buff && eu.buff.turns > 0 && eu.buff.def)) {
        await doStrategy(eu, defBuff, eu, { auto: true });
        aiLog({ turn: B.turn, uid: eu.uid, name: eu.name, commander: true, action: 'guard', skill: defBuff, hpRatio: Math.round(ratio * 100) / 100, tile: [eu.x, eu.y], hqGuard: true });
        return 'guard';
      }
      const atkSkills = eu.skills.filter(function (s) { const d = YG.STRATEGIES[s]; return d && d.target === 'enemy' && eu.mp >= d.mp; });
      if (atkSkills.length) {
        let bestS = null;
        atkSkills.forEach(function (sid) {
          const rng = YG.STRATEGIES[sid].range + rngAdd;
          alive('ally').forEach(function (f) {
            const d = mdist(eu.x, eu.y, f.x, f.y);
            if (d < 1 || d > rng) return;
            const sc = targetScore(eu, f, eu.x, eu.y, { threatened: false });
            if (!bestS || sc > bestS.sc) bestS = { sc: sc, sid: sid, f: f };
          });
        });
        if (bestS && bestS.sc > 80) {
          await doStrategy(eu, bestS.sid, bestS.f, { auto: true });
          aiLog({ turn: B.turn, uid: eu.uid, name: eu.name, commander: true, action: 'strategy', skill: bestS.sid, target: bestS.f.name, score: bestS.sc, tile: [eu.x, eu.y], hqGuard: true });
          return 'strategy';
        }
      }
    }
    // 제자리 공격 — 본진 타일 위에서 적이 사거리 안에 있으면 공격한다(자살 공격 제외)
    let best = null;
    alive('ally').forEach(function (a) {
      if (!attackDistOk(eu, mdist(eu.x, eu.y, a.x, a.y))) return;
      const sc = targetScore(eu, a, eu.x, eu.y, { threatened: false });
      if (!best || sc > best.sc) best = { t: a, sc: sc };
    });
    if (best && best.sc > -1000) {
      const preRatio = Math.round(best.t.hp / best.t.maxHp * 100) / 100;
      await doAttack(eu, best.t, { auto: true });
      aiLog({ turn: B.turn, uid: eu.uid, name: eu.name, commander: true, action: 'attack', target: best.t.name, targetHpRatio: preRatio, killed: !best.t.alive, score: best.sc, hpRatio: Math.round(ratio * 100) / 100, tile: [eu.x, eu.y], hqGuard: true });
      return 'attack';
    }
    return null;
  }

  // ---------- 적 일반 병사 — 전략적·공격적 + 대장 엄호 ----------
  async function enemySoldierAct(eu, reach) {
    const stance = eu.stance || 'assault';
    // ① 책략: 힐(대장 우선) → 공격 책략(스마트 점수) → 자기 강화
    if (eu.skills && eu.skills.length) {
      const heal = bestHealAction(eu, reach);
      if (heal && Math.random() < 0.85) {
        await aiMoveTo(eu, heal.spot.x, heal.spot.y);
        await doStrategy(eu, heal.sid, heal.tg, { auto: true });
        aiLog({ turn: B.turn, uid: eu.uid, name: eu.name, action: 'heal', skill: heal.sid, target: heal.tg.name, tile: [eu.x, eu.y] });
        eu.acted = true; renderBattle(); return;
      }
      const atkSkills = eu.skills.filter(function (s) { const d = YG.STRATEGIES[s]; return d && d.target === 'enemy' && eu.mp >= d.mp; });
      if (atkSkills.length && Math.random() < 0.72) {
        let bestF = null, bestSpot = null, bestSc = -1e9, bestSid = null;
        atkSkills.forEach(function (sid) {
          const rng = YG.STRATEGIES[sid].range + stratRangeAdd(eu);
          alive('ally').forEach(function (f) {
            const spot = findStratSpot(eu, reach, f, rng); if (!spot) return;
            const sc = targetScore(eu, f, spot.x, spot.y) + (threatenedByAlly(spot.x, spot.y) ? -120 : 0);
            if (sc > bestSc) { bestSc = sc; bestF = f; bestSpot = spot; bestSid = sid; }
          });
        });
        if (bestF && bestSpot && bestSc > 60) {
          await aiMoveTo(eu, bestSpot.x, bestSpot.y);
          await doStrategy(eu, bestSid, bestF, { auto: true });
          aiLog({ turn: B.turn, uid: eu.uid, name: eu.name, action: 'strategy', skill: bestSid, target: bestF.name, score: Math.round(bestSc), tile: [eu.x, eu.y] });
          eu.acted = true; renderBattle(); return;
        }
      }
      const selfBuff = eu.skills.filter(function (s) { const d = YG.STRATEGIES[s]; return d && d.target === 'self' && eu.mp >= d.mp; })[0];
      const nearForBuff = nearestAllyDistTo(eu.x, eu.y) <= 8;
      if (selfBuff && nearForBuff && !(eu.buff && (eu.buff.turns > 0 || eu.buff.charge || eu.buff.powder)) && Math.random() < 0.45) {
        await doStrategy(eu, selfBuff, eu, { auto: true });
        aiLog({ turn: B.turn, uid: eu.uid, name: eu.name, action: 'buff', skill: selfBuff, tile: [eu.x, eu.y] });
        eu.acted = true; renderBattle(); return;
      }
    }
    // ② 공격 가능한 아군을 스마트 점수로 고른다 (킬각 → HP 낮은 아군 점사 → 상성 우위 약한 상대)
    const opts = attackOptions(eu, reach);
    if (opts.length) {
      const p = opts[0];
      if (p.tx !== eu.x || p.ty !== eu.y) await aiMoveTo(eu, p.tx, p.ty);
      checkAllyHqTaken(eu);
      const t = p.t; const ratio = t.hp / t.maxHp;
      const aff = YG.affinityMul(eu.role, t.role, mdist(eu.x, eu.y, t.x, t.y));
      await doAttack(eu, t, { auto: true });
      aiLog({ turn: B.turn, uid: eu.uid, name: eu.name, action: 'attack', target: t.name, targetHpRatio: Math.round(ratio * 100) / 100, killed: !t.alive, aff: Math.round(aff * 100) / 100, score: p.score, tile: [eu.x, eu.y], stance: stance });
      eu.acted = true; renderBattle(); return;
    }
    // ③ 공격 불가 → 전략적 재배치 (근접=대장 앞 가로막기·요격 / 원거리=반격 없는 사거리 확보)
    const cmd = commander('enemy');
    const tile = pickSoldierMoveTile(eu, reach, cmd);
    if (tile && (tile.x !== eu.x || tile.y !== eu.y)) {
      await aiMoveTo(eu, tile.x, tile.y);
      aiLog({ turn: B.turn, uid: eu.uid, name: eu.name, action: tile.mode || 'move', target: tile.targetName || null, score: Math.round(tile.sc), tile: [eu.x, eu.y], stance: stance });
    }
    checkAllyHqTaken(eu);
    const adj = alive('ally').filter(function (a) { return dist(a, eu) === 1; });
    if (adj.length && !eu.dueledOnce && Math.random() < 0.22) {
      adj.sort(function (a, b) { return (b.commander ? 1 : 0) - (a.commander ? 1 : 0) || b.war - a.war; });
      const foe = adj[0];
      if (eu.war <= foe.war + 10) {
        eu.dueledOnce = true;
        B.busy = true; await startDuel(foe, eu, 'enemy');
        B.busy = false;
        eu.acted = true; renderBattle();
        return;
      }
    }
    eu.acted = true; renderBattle();
  }

  // ---------- 전투 종료 & 캠페인 반영 (v3.2: 점령 성 주둔 이동 · 함락 성 잔류 적 후퇴) ----------
  function retreatEnemyGarrison(oldOwner, castleId, alsoIds, skipIds) {
    // 성이 함락되면 그 성에 주둔하던(생존·미포로) 적 장수는 인접 자군 성으로 후퇴, 없으면 재야로
    let retreated = 0, freed = 0;
    const S = C.state();
    const force = {}; (alsoIds || []).forEach(function (id) { force[id] = 1; });
    const adjOwn = YG.CASTLES.filter(function (c) { return YG.castleById[castleId].adj.indexOf(c.id) >= 0 && S.castles[c.id].owner === oldOwner; });
    C.allOfficerIds().forEach(function (id) {
      const rt = S.officers[id];
      if (!rt) return;
      if (skipIds && skipIds[id]) return;            // 격파돼 포로가 될 장수는 후퇴 대상에서 제외
      if (rt.status !== 'faction' || rt.lord !== oldOwner) return;
      if ((rt.cityId || rt.castle) !== castleId && !force[id]) return;
      if (adjOwn.length) {
        const pick = adjOwn.slice().sort(function (a, b) { return YG.SIZES[b.size].rank - YG.SIZES[a.size].rank; })[0];
        rt.cityId = pick.id; rt.castle = pick.id; retreated++;
      } else {
        rt.status = 'free'; rt.lord = null; rt.cityId = null; rt.castle = null; freed++;
      }
    });
    return { retreated: retreated, freed: freed };
  }
  function retreatPlayerGarrison(castleId, toFaction) {
    // 아군 성이 함락되면 그 성 주둔 아군은 인접 아군 성으로 후퇴, 없으면 사로잡힘
    const S = C.state();
    const adjMine = YG.CASTLES.filter(function (c) { return YG.castleById[castleId].adj.indexOf(c.id) >= 0 && S.castles[c.id].owner === S.playerFaction; });
    let retreat = 0, capturedN = 0;
    C.allOfficerIds().forEach(function (id) {
      const rt = S.officers[id];
      if (rt.status !== 'player') return;
      if ((rt.cityId || rt.castle) !== castleId) return;
      if (adjMine.length) {
        const pick = adjMine.slice().sort(function (a, b) { return YG.SIZES[b.size].rank - YG.SIZES[a.size].rank; })[0];
        rt.cityId = pick.id; rt.castle = pick.id; retreat++;
      } else {
        rt.status = 'captured'; rt.capturedBy = toFaction || 'free'; rt.cityId = null; rt.castle = null; capturedN++;
      }
    });
    return { retreat: retreat, captured: capturedN };
  }
  async function finishBattle(result, reason) {
    if (!B || B.ended) return;
    const finishBid16 = B.id;   // v4.16: 결과 모달 대기 중 새 전투가 시작되면 이전 전투의 결과창이 새 전투 위에 뜨지 않게 한다
    if (B.autoFast) exitFast(true);
    clearAutoTimer(); B.auto = false; B.autoHold = false; B.autoHoldWhy = null; B.autoHoldMsg = '';
    hidePhaseBanner();   // v4.11 — 전투 종료 시 페이즈 배너 즉시 내림
    // v4.9 — 전투 종료 시 자동 ON/OFF 등 전투 토스트를 즉시 초기화(지도·다음 전투로 남지 않게)
    if (YG.UI && YG.UI.hideToast) YG.UI.hideToast();
    B.ended = true; B.busy = true; clearSel(); renderBattle();
    const S = C.state();
    S.stats.battles++;
    const allyUnits = B.units.filter(function (u) { return u.side === 'ally'; });
    const enemyUnits = B.units.filter(function (u) { return u.side === 'enemy'; });
    let captured = [];
    let goldGain = 0, expBonus = 0, title = '', text = '', successor = null, movedTo = 0;
    const dedup = {};
    B.capturedOfficers.forEach(function (c) { if (!dedup[c.id]) { dedup[c.id] = 1; captured.push(c.id); } });
    const tavernGuests = [];

    if (result === 'win') {
      S.stats.wins++;
      if (B.kind === 'castle') {
        const cs = S.castles[B.castleId], cd = C.castleDef(B.castleId), oldOwner = cs.owner;
        const pf = S.playerFaction, pfName = C.factionName(pf);
        cs.owner = pf;
        goldGain = 250 * YG.SIZES[cd.size].rank + cs.dev * 2;
        // v4.2 — 포로 구분: 격파된 적 장수(u.alive=false)·일기토로 사로잡힌 장수만 포로.
        //   살아남은 출전 적 장수는 포로가 아니라 후퇴(인접 적성, 없으면 재야)한다.
        const survivedEnemy = [];
        enemyUnits.forEach(function (u) {
          if (!u.officerId) return;
          if (u.alive) { survivedEnemy.push(u.officerId); return; }
          if (!dedup[u.officerId]) { dedup[u.officerId] = 1; captured.push(u.officerId); }
        });
        const destroyed = C.castlesOf(oldOwner).length === 0;
        let retreatInfo = null;
        if (destroyed) {
          // 세력 멸망 — 남은 장수 전원 포로(생존 출전 장수·군주 포함 → 일반 포로처럼 등용 가능)
          C.allOfficerIds().forEach(function (id) {
            const r = S.officers[id];
            if (r.status === 'faction' && r.lord === oldOwner && !dedup[id]) { dedup[id] = 1; captured.push(id); }
          });
          C.allOfficerIds().forEach(function (id) {
            const r = S.officers[id];
            if (r.status === 'faction' && r.lord === oldOwner) { r.cityId = null; r.castle = null; }
          });
        } else {
          // 성이 함락되어도 살아남은 출전 적 장수·잔류 적 장수는 인접 적성으로 후퇴(없으면 재야)
          retreatInfo = retreatEnemyGarrison(oldOwner, B.castleId, survivedEnemy, dedup);
        }
        captured.forEach(function (id) { const r = S.officers[id]; if (r.status !== 'player' && r.status !== 'absent' && r.status !== 'tavern') { r.status = 'prisoner'; r.cityId = null; r.castle = null; r.capturedAt = B.castleId; } });
        // v3.2 — 점령에 참여해 살아남은 출격 장수 전원이 새 점령 성으로 주둔지 이동 (쓰러진 장수는 원래 성에 잔류)
        allyUnits.forEach(function (u) {
          if (!u.officerId) return;
          const rt = S.officers[u.officerId]; if (!rt || rt.status !== 'player') return;
          if (u.alive) { rt.cityId = B.castleId; rt.castle = B.castleId; movedTo++; }
        });
        C.allOfficerIds().forEach(function (id) {
          const r = S.officers[id];
          if (r.status === 'captured' && r.capturedBy === oldOwner) { r.status = 'player'; r.capturedBy = null; B.freedAllies.push(id); const home = C.defaultCity(); r.cityId = home; r.castle = home; }
        });
        S.gold += goldGain;
        C.addLog(S, cd.name + '을(를) 점령하였다! ' + C.factionName(oldOwner) + '의 ' + cd.name + '이(가) ' + pfName + '의 손에 들어왔다.', 'good');
        if (movedTo) C.addLog(S, '출격에 참여한 장수 ' + movedTo + '명이 ' + cd.name + '으로 이동해 주둔한다.', 'info');
        title = cd.name + ' 점령!';
        text = (B.stage === 'field' && B._fieldCommanderKill ? '승리 — 적 대장(★) 격파! ' : '승리 — ') + cd.name + '이(가) ' + pfName + '의 성이 되었다.';
        if (movedTo) text += ' 출격한 장수 ' + movedTo + '명이 ' + cd.name + '으로 옮겨 주둔한다.';
        if (destroyed) text += ' ' + C.factionName(oldOwner) + '은(는) 이로써 멸망했다! 군주를 포함한 남은 장수들은 모두 포로가 되었다.';
        else if (retreatInfo && (retreatInfo.retreated || retreatInfo.freed)) text += ' 살아남은 적 장수 ' + (retreatInfo.retreated + retreatInfo.freed) + '명은 후퇴했다' + (retreatInfo.freed ? ' (갈 곳이 없어 재야로)' : '') + '.';
        if (B.stage === 'siege') text += ' 적 본진을 함락한 뒤 공성전까지 돌파했다!';
        if (B.freedAllies.length) text += ' 사로잡혀 있던 ' + B.freedAllies.length + '명이 구출되었다!';
      } else if (B.kind === 'defense') {
        const cd = C.castleDef(B.castleId), F = YG.FACTIONS[B.enemyFaction];
        goldGain = 180 * YG.SIZES[cd.size].rank + 120; expBonus = 80;
        // v4.2 — 수비전도 동일: 격파된 적 장수만 포로, 살아남은 침공 장수는 후퇴(포로 아님)
        enemyUnits.forEach(function (u) { if (!u.officerId || u.alive) return; if (!dedup[u.officerId]) { dedup[u.officerId] = 1; captured.push(u.officerId); } });
        captured.forEach(function (id) { const r = S.officers[id]; if (r.status !== 'player' && r.status !== 'absent' && r.status !== 'tavern') { r.status = 'prisoner'; r.cityId = null; r.castle = null; r.capturedAt = B.castleId; } });
        // v4.2 — 수비 승리 시 적에게 사로잡혀 있던 아군 구출 (공략·의뢰 승리와 동일)
        C.allOfficerIds().forEach(function (id) {
          const r = S.officers[id];
          if (r.status === 'captured' && r.capturedBy === B.enemyFaction) { r.status = 'player'; r.capturedBy = null; B.freedAllies.push(id); const home = C.defaultCity(); r.cityId = home; r.castle = home; }
        });
        S.gold += goldGain;
        allyUnits.forEach(function (u) { if (u.rt && u.alive) { C.addExp(u.rt, expBonus); refreshAlly(u); } });
        if (S.pendingInvasion) S.pendingInvasion = null;
        C.addLog(S, cd.name + ' 수비전 승리! ' + C.factionName(F.id) + '의 침공을 격퇴했다.', 'good');
        title = '수비 성공!';
        text = '승리 — ' + cd.name + ' 수비 성공! ' + C.factionName(F.id) + '의 침공을 물리쳤다. 수비 보너스(방어 +15% · 받는 피해 -13%)가 빛났다!';
        if (B.freedAllies.length) text += ' 사로잡혀 있던 ' + B.freedAllies.length + '명이 구출되었다!';
      } else {
        const req = B.request;
        S.requests = S.requests.filter(function (r) { return r.id !== B.requestId; });
        goldGain = req.gold; expBonus = req.exp;
        if (req.leaderId && S.officers[req.leaderId].status !== 'player' && S.officers[req.leaderId].status !== 'tavern') {
          const r = req.leaderId ? C.subjugateLeader(req.leaderId) : null;
          if (r && r.ok) tavernGuests.push({ id: req.leaderId, cost: r.cost });
        }
        captured = captured.filter(function (id) { return id !== req.leaderId; });
        captured.forEach(function (id) { const r = S.officers[id]; if (r.status !== 'player' && r.status !== 'absent' && r.status !== 'tavern') { r.status = 'prisoner'; r.cityId = null; r.castle = null; } });
        C.allOfficerIds().forEach(function (id) {
          const r = S.officers[id];
          if (r.status === 'captured' && r.capturedBy === req.type) { r.status = 'player'; r.capturedBy = null; B.freedAllies.push(id); const home = C.defaultCity(); r.cityId = home; r.castle = home; }
        });
        S.gold += goldGain;
        allyUnits.forEach(function (u) { if (u.rt && u.alive) { C.addExp(u.rt, expBonus); refreshAlly(u); } });
        C.addLog(S, req.typeName + ' 토벌 완료! ' + (req.leaderId ? OFF[req.leaderId].name + '이(가) 주점에 나타났다. 금화로 등용할 수 있다.' : '두목을 격파했다.'), 'good');
        title = '의뢰 완료!';
        text = '승리 — ' + req.place + '의 적을 모두 물리쳤다.' + (req.leaderId ? ' 두목 ' + OFF[req.leaderId].name + '이(가) 주점에 나타났다!' : '');
      }
    } else if (result === 'retreat') {
      title = '퇴각'; text = '아군은 전장에서 물러났다.';
      C.addLog(S, B.title + '에서 퇴각했다.', 'info');
      if (B.kind === 'defense') {
        const cs = S.castles[B.castleId];
        cs.owner = B.enemyFaction;
        if (S.pendingInvasion) S.pendingInvasion = null;
        const rr = retreatPlayerGarrison(B.castleId, B.enemyFaction);
        text += ' ' + C.castleDef(B.castleId).name + '이(가) ' + C.factionName(B.enemyFaction) + '의 손에 넘어갔다…' + (rr.retreat ? ' 주둔 장수 ' + rr.retreat + '명은 인접 성으로 후퇴했다.' : '');
        C.addLog(S, C.castleDef(B.castleId).name + ' 수비에 실패해 적에게 빼앗겼다.', 'bad');
      }
    } else {
      title = reason || ('패배 — ' + (B.kind === 'castle' ? C.castleDef(B.castleId).name + ' 공략 실패' : (B.kind === 'defense' ? C.castleDef(B.castleId).name + ' 수비 실패' : (B.request ? B.request.typeName + ' 토벌 실패' : '전투 패배'))));
      text = reason ? ('패배 — ' + reason) : '패배 — 아군의 대장이 쓰러지거나 아군 본진을 빼앗겼다…';
      C.addLog(S, B.title + '에서 패했다.', 'bad');
      if (B.kind === 'defense') {
        const cs = S.castles[B.castleId];
        cs.owner = B.enemyFaction;
        if (S.pendingInvasion) S.pendingInvasion = null;
        const rr = retreatPlayerGarrison(B.castleId, B.enemyFaction);
        text += ' ' + C.castleDef(B.castleId).name + '이(가) ' + C.factionName(B.enemyFaction) + '의 손에 넘어갔다…' + (rr.retreat ? ' 주둔 장수 ' + rr.retreat + '명은 인접 성으로 후퇴했다.' : '');
        C.addLog(S, C.castleDef(B.castleId).name + ' 수비에 실패해 적에게 빼앗겼다.', 'bad');
      }
    }
    // v4.15 — 지휘 개입(협공·긴급 정비) 보너스 금화: 승리 시 합산해 결과·저장에 반영
    const cmdBonus = (result === 'win') ? Math.min(INTER_GOLD_MAX, Math.max(0, Math.round(B.commandBonus || 0))) : 0;
    if (cmdBonus > 0) { goldGain += cmdBonus; S.gold += cmdBonus; }
    const ts16 = troopSummary(B.units, B.deployTotal);
    B.result = { result: result, title: title, text: text, gold: goldGain, goldBonus: cmdBonus, captured: captured.slice(), tavernGuests: tavernGuests, allyUnits: allyUnits, stage: B.stage, successor: successor, deployed: ts16.deployed, remaining: ts16.remaining, lostTroops: ts16.lostTroops, lostPct: ts16.lostPct };
    const resObj = B.result;
    if (C.autosave) C.autosave();   // v4.5 — 전투 종료(승리·패배·퇴각) 즉시 자동 저장
    C.sfx(result === 'win' ? 'victory' : 'defeat');
    renderBattle();
    await wait(B.fx >= 1 ? 350 : 30);
    if (!B || B.id !== finishBid16) return;   // v4.9 — 결과 표시 전에 전투가 정리돼도 오류 없이 종료 · v4.16 이전 전투 결과가 새 전투를 덮지 않음
    showResultModal(resObj);
  }

  // v4.16 — 결과창 병력 요약: 출전 N → 잔존 M / 손실 K (P%)  (숫자·% 분리 표기)
  function troopSummary(units, deployTotal) {
    const list = units || [];
    const dep = Math.max(0, Math.round(deployTotal != null ? deployTotal : list.filter(function (u) { return u.side === 'ally'; }).reduce(function (a, u) { return a + (u.maxHp || 0); }, 0)));
    const rem = Math.max(0, Math.round(list.filter(function (u) { return u.side === 'ally' && u.alive; }).reduce(function (a, u) { return a + Math.max(0, u.hp || 0); }, 0)));
    const lost = Math.max(0, dep - rem);
    return { deployed: dep, remaining: rem, lostTroops: lost, lostPct: dep > 0 ? Math.round(lost / dep * 100) : 0 };
  }
  function prisonerButtons(id) {
    const S = C.state(), rt = S.officers[id];
    if (rt.status === 'player') return '<span class="cap-state">아군 합류!</span>';
    if (rt.status === 'dead') return '<span class="cap-state">처형됨</span>';
    if (rt.status === 'free') return '<span class="cap-state">석방됨</span>';
    if (rt.status === 'captured') return '<span class="cap-state">사로잡힘</span>';
    if (rt.status === 'faction') return '<span class="cap-state">후퇴</span>';
    if (rt.status === 'jail') {
      const ji = C.jailInfo(rt);
      return '<span class="cap-state jail">🔒 옥중 ' + ji.months + '개월 · 등용 ' + ji.chance + '% · ' + (ji.due ? '1년 경과 — 해방/처형!' : '남은 ' + ji.left + '개월') + '</span>' +
        (ji.due ? '' : '<button class="btn gold sm" data-rec="' + id + '">등용 시도 <small>' + ji.chance + '% · 200금</small></button>') +
        '<button class="btn sm" data-free="' + id + '">해방</button><button class="btn red sm" data-exec="' + id + '">처형</button>';
    }
    if (C.isLordCaptive(id)) {
      return '<span class="cap-state lord">👑 군주 — 세력 잔존 중 (살려주기/처형만)</span>' +
        '<button class="btn gold sm" data-free="' + id + '">살려주기 (석방)</button><button class="btn red sm" data-exec="' + id + '">처형</button>';
    }
    const ch = C.recruitChance(rt);
    return '<button class="btn gold sm" data-rec="' + id + '">등용 시도 <small>' + ch + '% · 200금</small></button><button class="btn sm" data-free="' + id + '">석방</button><button class="btn red sm" data-exec="' + id + '">처형</button>';
  }

  function showResultModal(res) {
    const S = C.state();
    const victoryNow = C.isVictory();
    const badge = res.result === 'win' ? '<div class="res-badge win">승 리</div>' : (res.result === 'lose' ? '<div class="res-badge lose">패 배</div>' : '<div class="res-badge retreat">퇴 각</div>');
    let html = '<div class="res-head ' + res.result + '">' + badge + '<h2>' + C.esc(res.title) + '</h2><p>' + C.esc(res.text) + '</p></div>';
    if (res.deployed > 0) html += '<div class="res-troops" id="res-troops"><span>출전 <b>' + C.comma(res.deployed) + '</b></span> <span class="rt-sep">→</span> <span>잔존 <b>' + C.comma(res.remaining) + '</b></span> <span class="rt-sep">/</span> <span>손실 <b>' + C.comma(res.lostTroops) + '</b> <small class="kpi-pct">(' + res.lostPct + '%)</small></span></div>';
    // v4.17 — 결과창 병력 재충원 안내: 전투 손실은 다음 전투로 이어지지 않고, 출전 장수는 최대 병력으로 충원돼 출전한다
    //          (최대 병력 = 지휘×3.2 + 레벨×48 + 병종 + 장비 → 승리 경험치로 레벨업하면 +48)
    if (res.deployed > 0) {
      let nextMax = 0, nextN = 0;
      (res.allyUnits || []).forEach(function (u) {
        if (!u || !u.rt) return;
        try { if (u.rt.status === 'player') { nextMax += C.statsOf(u.rt).maxHp; nextN++; } } catch (e) { }
      });
      html += '<div class="res-troops-note" id="res-troops-note">ℹ️ 전투 손실은 다음 전투로 이어지지 않아요 — 출전 장수는 <b>최대 병력으로 재충원</b>되어 출전합니다 (레벨업 시 최대 병력 +48)' + (nextMax > 0 ? ' · 다음 출전 최대 병력 합 <b>' + C.comma(nextMax) + '</b>' : '') + '</div>';
    }
    if (res.result === 'win') html += '<div class="res-rewards"><div><span>획득 금화</span><b>+' + C.comma(res.gold) + '</b></div>' + (res.goldBonus > 0 ? '<div><span>지휘 보너스</span><b>+' + C.comma(res.goldBonus) + '</b></div>' : '') + '</div>';
    if (res.tavernGuests && res.tavernGuests.length) {
      html += '<div class="res-cap-title">🏮 주점에 나타난 두목 — 금화로 등용</div><div class="res-cap">';
      res.tavernGuests.forEach(function (g) {
        const o = OFF[g.id];
        html += '<div class="cap-row" data-id="' + g.id + '"><div class="cap-port">' + YGArt.portraitSVG(g.id, o) + '</div>' +
          '<div class="cap-info"><b>' + o.name + '</b><small>' + C.esc(o.desc || '') + '</small>' +
          '<div class="cap-btns"><button class="btn gold sm" data-tavern-hire="' + g.id + '">금화 등용 <small>' + C.comma(g.cost) + '금</small></button></div></div></div>';
      });
      html += '</div><div class="res-note">* 주점 「주점 등용」 탭에서도 금화로 등용할 수 있습니다.</div>';
    }
    if (res.captured.length) {
      html += '<div class="res-cap-title">사로잡은 장수</div><div class="res-cap">';
      res.captured.forEach(function (id) {
        const o = OFF[id], rt = S.officers[id];
        html += '<div class="cap-row" data-id="' + id + '">' +
          '<div class="cap-port">' + YGArt.portraitSVG(id, o) + '</div>' +
          '<div class="cap-info"><b>' + o.name + '</b><small>' + C.esc(o.desc || '') + '</small>' +
          '<div class="cap-btns">' + prisonerButtons(id) + '</div></div></div>';
      });
      html += '</div><div class="res-note">* 포로는 나중에 마을 「주점/장수관리」의 🔒 감옥 탭에서도 등용·석방·처형할 수 있습니다. 등용 실패 시 감옥에 수감되어 매월 확률이 오르고, 1년이 지나면 해방/처형을 정합니다.</div>';
    }
    html += '<div class="res-btns">' + (victoryNow ? '<button class="btn purple big" id="res-ending">👑 천하통일 — 엔딩 보기</button>' : '') + '<button class="btn gold big" id="res-close">지도로 돌아가기</button></div>';
    YG.UI.modal(html, { cls: 'res-modal' });
    const m = el('modal-body');
    function refreshRow(id) {
      const row = m.querySelector('.cap-row[data-id="' + id + '"]');
      if (row) { const btns = row.querySelector('.cap-btns'); if (btns) btns.innerHTML = prisonerButtons(id); }
    }
    m.onclick = function (ev) {
      const b = ev.target.closest ? ev.target.closest('button') : null; if (!b) return;
      if (b.id === 'res-close') { YG.UI.closeModal(); cleanupBattle(); if (C.isVictory()) { YG.UI.playEnding(); } return; }
      if (b.id === 'res-ending') { YG.UI.closeModal(); cleanupBattle(); YG.UI.playEnding(); return; }
      if (b.dataset.tavernHire) {
        const r = C.hireTavern(b.dataset.tavernHire);
        if (r.ok && C.autosave) C.autosave();
        toast(r.ok ? OFF[b.dataset.tavernHire].name + '을(를) 금화로 등용했다!' : r.why);
        if (r.ok) C.sfx('coin');
        const row = m.querySelector('.cap-row[data-id="' + b.dataset.tavernHire + '"]');
        if (row) row.querySelector('.cap-btns').innerHTML = '<span class="cap-state">' + (S.officers[b.dataset.tavernHire].status === 'player' ? '아군 합류!' : '주점에 있음') + '</span>';
        return;
      }
      const id = b.dataset.rec || b.dataset.free || b.dataset.exec;
      if (!id) return;
      let msg = '';
      if (b.dataset.rec) {
        const r = C.tryRecruit(id);
        if (r.ok && C.autosave) C.autosave();
        msg = r.ok ? (r.joined ? (r.name + '이(가) 귀순했다!') : (r.jailed ? r.name + ' 설득 실패 — 감옥에 수감했다 (매월 확률 상승 · 1년 후 해방/처형)' : r.name + '의 설득에 실패했다. 다음 달에 다시 시도하자.')) : r.why;
      } else if (b.dataset.free) {
        const r = C.freePrisoner(id, 'free');
        if (C.autosave) C.autosave();
        msg = (r.returned ? OFF[id].name + '을(를) 살려주어 본래 세력으로 돌아갔다.' : r.name + '을(를) 석방했다.');
      } else if (b.dataset.exec) {
        const r = C.freePrisoner(id, 'execute');
        if (C.autosave) C.autosave();
        msg = r.successor ? OFF[id].name + '을(를) 처형했다. ' + (r.factionName || '') + '의 새 군주는 ' + r.successorName + '!' : OFF[id].name + '을(를) 처형했다.';
        if (r.successor) showSuccessorModal(r, refreshRow);
        else { toast(msg); refreshRow(id); }
        C.sfx('click'); return;
      }
      toast(msg); C.sfx('click');
      refreshRow(id);
    };
  }
  function showSuccessorModal(res, after) {
    const S = C.state(), o = OFF[res.successor];
    const reason = res.successionReason || 'merit';
    const label = res.successionLabel || (reason === 'bloodline' ? '혈연·직계 승계' : (reason === 'both' ? '직계·최고 능력치 승계' : '능력치 추대 승계'));
    const detail = res.reasonDetail || '남은 장수 중 최고 책임자가 새 군주가 되었다.';
    const prevName = res.prevFactionName || C.factionName(res.faction);
    const newName = res.newFactionName || C.factionName(res.faction);
    const badgeCls = (reason === 'bloodline' || reason === 'both' || reason === 'merit') ? reason : 'merit';
    const html = '<div class="res-head win"><h2>👑 새 군주 승계</h2><p>' + C.esc(prevName) + '의 군주가 처형되어 새 군주가 올랐다.</p></div>' +
      '<div class="succ-reason"><span class="succ-badge ' + badgeCls + '">' + C.esc(label) + '</span><span class="succ-why">' + C.esc(detail) + '</span></div>' +
      '<div class="succ-box"><div class="succ-port">' + YGArt.portraitSVG(res.successor, o) + '</div><div><b>' + o.name + ' <small>' + o.han + '</small></b><small>새 군주 · ' + C.esc(newName) + '</small><p>' + C.esc(o.desc || '') + '</p></div></div>' +
      '<div class="m-btns"><button class="btn gold" id="succ-ok">확인</button></div>';
    YG.UI.modal(html, { cls: 'res-modal' });
    const m = el('modal-body');
    m.onclick = function (ev) {
      const b = ev.target.closest ? ev.target.closest('button') : null;
      if (b && b.id === 'succ-ok') { YG.UI.closeModal(); if (after) after(res.successor); }
    };
  }
  Battle.prisonerButtons = prisonerButtons;
  Battle.showSuccessorModal = showSuccessorModal;

  function cleanupBattle() {
    clearAutoTimer();
    B = null; uidSeq = uidSeq; pointers.clear(); drag = null; pinch = null;
    YG.UI.showScreen('map');
    YG.UI.renderMap();
  }
  Battle.cleanup = cleanupBattle;

  Battle.stanceForEnemy = stanceForEnemy;
  Battle.stanceTriggered = stanceTriggered;
  // v4.11 — 대장 본진 사수 가드 헬퍼(검증·디버깅용)
  Battle.hqThreatInfo = hqThreatInfo;
  Battle.hqGuardMoveTile = hqGuardMoveTile;
  Battle.commanderHqLeash = commanderHqLeash;
  // v4.11 검증용 — 가짜 B로 대장 본진 사수 가드의 결정을 동기 실행한다 (실제 전투 중이 아닐 때만)
  Battle.hqGuardProbe = function (opts) {
    opts = opts || {};
    const mapId = opts.mapId || 'coast', m = V3.maps[mapId]; if (!m) return null;
    const prevB = B;
    const mk = function (side, x, y, role, extra) {
      return Object.assign({
        uid: 'probe_' + side + '_' + (++uidSeq), side: side, name: side, x: x, y: y, px: 0, py: 0, alive: true, hp: 100, maxHp: 100, mp: 20, maxMp: 20, morale: 80, lv: 5,
        role: role || 'infantry', line: 0, tier: 1, cls: { name: role || 'infantry' }, mounted: false, move: opts.cmdMove != null ? opts.cmdMove : 2,
        range: 1, minRng: 1, buff: {}, confuse: 0, skills: [], war: 70, int: 50, lead: 60, atk: 200, def: 150, crit: 5, stratMul: 1, commander: false, acted: false, rt: null
      }, extra || {});
    };
    try {
      const side = opts.side || 'ally';
      const hq = side === 'ally' ? { x: m.hqA[0], y: m.hqA[1] } : { x: m.hqE[0], y: m.hqE[1] };
      const cmd = mk(side, opts.cmdPos[0], opts.cmdPos[1], 'infantry', { uid: 'probe_cmd', commander: true });
      const foes = (opts.foes || []).map(function (f, i) {
        return mk(side === 'ally' ? 'enemy' : 'ally', f[0], f[1], f[2] || 'infantry', { uid: 'probe_foe' + i, move: f[3] != null ? f[3] : 2, range: f[4] != null ? f[4] : 1, mounted: !!f[5] });
      });
      B = {
        grid: m.rows, units: [cmd].concat(foes), stage: 'field', aiLog: [], logs: [], weather: 'cloud', _allyThreat: null, _threatSig: '',
        hqAlly: opts.noHq ? null : { x: m.hqA[0], y: m.hqA[1] }, hqEnemy: opts.noHq ? null : { x: m.hqE[0], y: m.hqE[1] }
      };
      const info = hqThreatInfo(side, cmd.uid);
      if (opts.noHq) return { noHq: true, hq: null, threatened: info.threatened, move: hqGuardMoveTile(cmd, computeReach(cmd), info) };
      const reach = computeReach(cmd);
      const tile = hqGuardMoveTile(cmd, reach, info);
      const field = hqReturnField(cmd, hq);
      const startF = field[cmd.x + ',' + cmd.y] != null ? field[cmd.x + ',' + cmd.y] : 999;
      const endF = tile ? (tile.onHq ? 0 : tile.f) : startF;
      return {
        side: side, mapId: mapId, hq: hq, threatened: info.threatened, immediate: info.immediate, closest: info.closest, attackers: info.attackers,
        cmdPos: [cmd.x, cmd.y], onHq: cmd.x === hq.x && cmd.y === hq.y, reachHq: reach.stand.some(function (t) { return t[0] === hq.x && t[1] === hq.y; }),
        move: tile ? { x: tile.x, y: tile.y, onHq: !!tile.onHq, f: tile.f } : null,
        end: tile ? { x: tile.x, y: tile.y } : { x: cmd.x, y: cmd.y }, startF: startF, endF: endF
      };
    } catch (e) { return { error: String(e) }; }
    finally { B = prevB; }
  };
  Battle.stanceTriggered = stanceTriggered;
  Battle.undoMove = undoMove;
  Battle.AI_STANCES = ['hold', 'assault', 'skirmish'];
  Battle.aiTargetScore = targetScore;
  Battle.aiCommanderTileScore = commanderTileScore;
  Battle.aiAttackOptions = attackOptions;
  // v3.7 — 이동·사거리 밸런스 헬퍼(테스트/검증용)
  Battle.effRange = effRange;
  Battle.effMinRange = effMinRange;
  Battle.attackDistOk = attackDistOk;
  Battle.inAttackRange = inAttackRange;
  Battle.canCounterFrom = canCounterFrom;
  Battle.moveStepCost = moveStepCost;

  // v4.8 검증용 — 전장 하나에 적 1기·아군 목표 1기를 놓고 pickSoldierMoveTile의 선택을 돌려준다 (실제 전투 중이 아닐 때만)
  Battle.aiProbe = function (mapId, opts) {
    opts = opts || {};
    const m = V3.maps[mapId]; if (!m) return null;
    const prevB = B;
    const grid = m.rows;
    const mk = function (side, x, y, role, extra) {
      return Object.assign({
        uid: 'probe_' + side, side: side, name: side, x: x, y: y, px: 0, py: 0, alive: true, hp: 100, maxHp: 100, mp: 20, maxMp: 20, morale: 80, lv: 5,
        role: role, line: 0, tier: 1, cls: { name: role }, mounted: !!opts.mounted, move: opts.move != null ? opts.move : 2,
        range: opts.range != null ? opts.range : (role === 'archer' ? 3 : (role === 'spear' ? 2 : 1)), minRng: opts.minRng != null ? opts.minRng : (role === 'archer' ? 2 : 1),
        buff: {}, confuse: 0, skills: [], war: 70, int: 50, lead: 60, atk: 200, def: 150, crit: 5, stratMul: 1, commander: false, acted: false, rt: null
      }, extra || {});
    };
    try {
      const eu = mk(opts.unitSide || 'enemy', opts.ux, opts.uy, opts.role || 'infantry');
      const al = mk('ally', opts.tx, opts.ty, 'infantry');
      const cmd = opts.cmdPos ? mk('enemy', opts.cmdPos[0], opts.cmdPos[1], 'infantry', { uid: 'probe_cmd', commander: true }) : null;
      B = { grid: grid, units: [eu, al].concat(cmd ? [cmd] : []), hqAlly: { x: m.hqA[0], y: m.hqA[1] }, hqEnemy: { x: m.hqE[0], y: m.hqE[1] }, stage: 'field', aiLog: [], logs: [], weather: 'cloud', _allyThreat: null, _threatSig: '' };
      const reach = computeReach(eu);
      const pick = pickSoldierMoveTile(eu, reach, cmd);
      const block = occupiedKeys(eu);
      const goals = attackGoalKeys(eu, al, block);
      const field = moveField(moveType(eu), goals, block);
      const cur = eu.x + ',' + eu.y;
      const curF = field[cur] != null ? field[cur] : 999;
      const pickF = pick ? (field[pick.x + ',' + pick.y] != null ? field[pick.x + ',' + pick.y] : 999) : 999;
      return { x: pick ? pick.x : null, y: pick ? pick.y : null, mode: pick ? pick.mode : null, moved: !!(pick && (pick.x !== eu.x || pick.y !== eu.y)), curF: curF, pickF: pickF, reachN: reach.stand.length, goals: goals.length };
    } catch (e) { return { error: String(e) }; }
    finally { B = prevB; }
  };
  // ---------- 테스트/디버그 훅 ----------
  Battle.debug = {
    setAutoGap: function (ms) { AUTO_GAP_MS = Math.max(0, Number(ms) || 0); return AUTO_GAP_MS; },
    autoGap: function () { return AUTO_GAP_MS; },
    // v4.10 — 자동 템포 검증용 훅
    autoGapNow: autoGapMs, autoTurnGapNow: autoTurnGapMs, autoSlowMul: function () { return AUTO_SLOW_MUL; },
    autoPending: function () { return !!autoTimer; },
    // v4.11 — 페이즈 배너를 중간 프레임(0.3s)에서 정지해 화면 검증·스크린샷을 찍을 수 있는 훅 (실제 동작은 0.92s 페이드)
    pauseBanner: function (on) {
      const b = el('bt-phasebanner'); if (!b) return null;
      if (on) {
        if (phaseBannerTimer) { clearTimeout(phaseBannerTimer); phaseBannerTimer = null; }
        b.classList.remove('on'); void b.offsetWidth;   // 애니메이션을 다시 시작해 0.3s 프레임에 정지
        b.style.animationDelay = '-0.30s'; b.style.animationPlayState = 'paused';
        b.classList.add('on');
      } else { b.style.animationDelay = ''; b.style.animationPlayState = ''; b.classList.remove('on'); }
      return b.textContent;
    },
    autoTurnGapBase: function (ms) { if (ms != null) AUTO_TURN_GAP_MS = Math.max(0, Number(ms) || 0); return AUTO_TURN_GAP_MS; },
    autoStrategy: function (v) { return v == null ? (B ? normStrategy(B.autoStrategy) : null) : setAutoStrategy(v); },
    setSpeed: function (v) { return setAutoSpeed(v); }, fast: toggleFast, cycleStrategy: cycleStrategy, powerRatio: allyPowerRatio, focus: focusTargetUid, isAdvantageous: isAdvantageous,
    cycleSpeed: cycleAutoSpeed, pincer: orderPincer, repair: orderRepair, interCdLeft: interCdLeft, interReady: interReady,
    autoOnAllyTurnStart: autoOnAllyTurnStart, resumeAuto: resumeAuto, holdAuto: holdAuto, autoCrisisReason: autoCrisisReason, autoHoldText: autoHoldText,
    fitWholeField: fitWholeField,
    autoWin: function () {
      if (!B) return 'no battle';
      alive('enemy').forEach(function (u) { u.hp = 0; u.alive = false; });
      finishBattle('win');
      return 'auto win';
    },
    state: function () { return B; }, autoState: autoLoopState, troopSummary: function () { return B ? troopSummary(B.units, B.deployTotal) : null; }, pincerCandidates: pincerCandidates,
    attack: doAttack, strategy: doStrategy, duel: startDuel, endAllyPhase: endAllyPhase, selectUnit: selectUnit, computeReach: computeReach,
    tileClick: handleClickTile, render: renderBattle, finishUnitTurn: finishUnitTurn, fitField: resizeStage, duelWinProb: duelWinProb,
    simulateDuel: simulateDuel, duelQuote: duelQuote, duelVoiceOf: duelVoiceOf, duelRivalPair: duelRivalPair, duelOpeningLines: duelOpeningLines,
    riderInfo: riderInfo, duelRiderHTML: duelRiderHTML,
    duelCustom: function (allyUid, enemyUid, challengerSide, sim) { const a = unitByUid(allyUid), e = unitByUid(enemyUid); if (!a || !e) return Promise.resolve(null); return startDuel(a, e, challengerSide || 'ally', sim || null); },
    calcDamage: calcDamage, computeStratTiles: computeStratTiles, stratTargetsFromSelect: stratTargetsFromSelect, beginSiegeStage: beginSiegeStage,
    computeAttackMap: computeAttackMap, attackTargetsFrom: attackTargetsFrom, stratTargets: stratCanTarget,
    captureHQ: Battle.captureHQ, finishBattle: finishBattle, showResultModal: showResultModal, prisonerButtons: prisonerButtons,
    targetScore: targetScore, commanderTileScore: commanderTileScore, attackOptions: attackOptions, threat: allyThreatMap, aiLog: function () { return B ? (B.aiLog || []) : []; },
    previewData: previewData, confirmAttack: confirmPendingAttack, moveUnitAnimated: moveUnitAnimated, finishUnitTurn2: finishUnitTurn,
    setFx: function (n) { if (B) { B.fx = Number(n); renderBattle(); } },
    toggleBar: function (which) { const p = loadBarPref(); return setBarCollapsed(which, which === 'top' ? !p.top : !p.bottom); },
    setBar: function (which, collapsed) { return setBarCollapsed(which, collapsed); },
    barState: function () { return barStateNow(); },
    applyBars: applyBars,
    setWeather: function (w) { if (B && V3.weather[w]) { B.weather = w; renderBattle(); } },
    toggleDanger: function () { if (B) { B.dangerOn = !B.dangerOn; refreshDanger(); renderBattle(); } },
    setTroops: function (uid, hp) { const u = unitByUid(uid); if (u) { u.hp = clamp(hp, 1, u.maxHp); renderBattle(); } },
    teleport: function (uid, x, y) { const u = unitByUid(uid); if (u && inBounds(x, y) && V3.walkable(B.grid[y][x]) && !unitAt(x, y)) { u.x = x; u.y = y; syncPx(u); if (B.sel === uid) refreshTiles(u); renderBattle(); return true; } return false; },
    skipPhase: async function () { if (B && B.phase === 'ally' && !B.busy) { alive('ally').forEach(function (u) { u.acted = true; }); await endAllyPhase(); } },
    // v4.8 검증용: 컷신 카드를 띄우고 경험치를 줘 레벨업 후 컷신 카드·장수 카드 수치가 같은지 비교
    csLevelProbe: function (uid, expAmt, keepOpen) {
      if (!B) return null; const u = unitByUid(uid); if (!u || !u.rt) return null;
      const host = el('cs-card-att'); if (!host) return null;
      el('ov-cutscene').classList.add('on');
      host.innerHTML = csCardHTML(u, 'att', terrAt(u.x, u.y).def);
      const beforeAtk = (host.querySelector('#cs-att-atk') || {}).textContent;
      const beforeLv = u.lv;
      const info = expAmt ? grantExp(u, expAmt) : null;
      csUpdate('att', u); csUpdateExp('att', u);
      B.sel = null; B.inspect = uid; renderBattle();
      const csAtk = (el('cs-card-att').querySelector('#cs-att-atk') || {}).textContent;
      const csHp = (el('cs-card-att').querySelector('#cs-att-hp') || {}).textContent;
      const csLvTxt = (el('cs-card-att').querySelector('.cs-lv') || {}).textContent || '';
      const btAtk = (el('bt-card').querySelector('#bt-card-atk') || {}).textContent;
      const btLv = (el('bt-card').querySelector('#bt-card-lv') || {}).textContent;
      const btHpEl = el('bt-card') ? el('bt-card').querySelector('.bt3-gauge b') : null;
      const btHp = btHpEl ? btHpEl.textContent : '';
      const lvOk = csLvTxt.indexOf('Lv ' + u.lv + ' ') === 0 && btLv === ('Lv ' + u.lv);
      if (!keepOpen) { el('ov-cutscene').classList.remove('on'); B.inspect = null; renderBattle(); }
      return { beforeAtk: beforeAtk, beforeLv: beforeLv, csAtk: csAtk, btAtk: btAtk, csHp: csHp, btHp: btHp, csLv: csLvTxt, btLv: btLv, lv: u.lv, atk: u.atk, ups: info && info.ups ? info.ups.length : 0, match: csAtk === btAtk && csHp === btHp && lvOk };
    },
    setAuto: function (on) { return Battle.setAuto(on); }, isAuto: function () { return Battle.isAuto(); }, toggleAuto: toggleAuto,
    allyAttackOptions: allyAttackOptions, bestAllyAdvance: bestAllyAdvance, moveField: moveField, attackGoalKeys: attackGoalKeys, attackBlockReason: attackBlockReason,
    camera: function () { return B ? { cam: B.cam, view: B.view, cw: B.cw, ch: B.ch, ready: B.ready, fx: B.fx, weather: B.weather, dangerOn: B.dangerOn, mode: B.mode } : null; },
    minimise: function (z, cx, cy) { if (B) { B.cam.zoom = z != null ? z : B.cam.fit; B.cam.cx = cx != null ? cx : W * TILE / 2; B.cam.cy = cy != null ? cy : H * TILE / 2; clampCam(); snapView(); renderMinimap(); } }
  };
})(window);
