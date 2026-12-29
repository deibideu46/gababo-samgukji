/* ============================================================
   가바보영걸삼국 — 전투 (v2.2)
   16×11 전장 · 양측 본진(HQ) · 대장(★) 선택 · 공격 6명 / 수비 10명
   재설계 상성(발석차 원거리/근접) · 레벨별 책략 해금·진화 · 모바일 맞춤 배율 + 확대
   ============================================================ */
(function (root) {
  'use strict';
  const YG = root.YG, C = YG.Core, $ = C.$, $$ = C.$$;
  const OFF = YG.OFF;
  // v2.6 — 플랫탑(flat-top) 육각(헥스) 전장 21×12 (maps-data.js) · 좌표계 viewBox 1000×(1000·265/396)
  const W = YG.V25.cols, H = YG.V25.rows;
  const VW = 1000, VH = VW * 265 / 396;
  const RX = VW / (1.5 * W + 0.5);          // 가로 꼭짓점 반지름 (위·아래 변이 평평)
  const ROWSTEP = VH / (H + 0.5);           // 한 줄 높이
  const HY = ROWSTEP / 2;                   // 세로 반높이
  const RY = HY / (Math.sqrt(3) / 2);       // 세로 꼭짓점 반지름
  const HS = RX * Math.sqrt(3);             // 참고 길이 (강조선·화살표 크기 기준)
  let B = null, uidSeq = 0, battleSeq = 0;
  const Battle = YG.Battle = {};
  const wait = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  function el(id) { return document.getElementById(id); }
  function toast(m) { if (C.toast) C.toast(m); }

  // 상성: 역할·거리별 (YG.AFFINITY / YG.affinityInfo)
  function roleMul(a, d, dist) { return YG.affinityMul(a, d, dist); }

  // ---------- 도우미 ----------
  function tierForLv(lv) { return lv >= 22 ? 3 : (lv >= 10 ? 2 : 1); }
  function moveType(u) { return u.role === 'siege' ? 'siege' : (u.mounted ? 'mount' : 'foot'); }
  function terrAt(x, y) { return YG.V24.terr(B.grid[y][x]); }
  function unitAt(x, y) { const a = B.units; for (let i = 0; i < a.length; i++) { if (a[i].alive && a[i].x === x && a[i].y === y) return a[i]; } return null; }
  // 육각 거리 (odd-r → axial)
  function mdist(ax, ay, bx, by) { return YG.V24.dist(ax, ay, bx, by); }
  function dist(a, b) { return YG.V24.dist(a.x, a.y, b.x, b.y); }
  // 헥스 중심 (viewBox 단위 · 비율 좌표) — odd-q 오프셋(홀수 열이 아래로 반 칸)
  function hxCX(c, r) { return RX * (1 + 1.5 * c); }
  function hxCY(c, r) { return HY * (1 + 2 * r + (c & 1)); }
  function hxNX(c, r) { return hxCX(c, r) / VW; }
  function hxNY(c, r) { return hxCY(c, r) / VH; }
  function hexVerts(c, r, sc) {
    const cx = hxCX(c, r), cy = hxCY(c, r); const out = [];
    const k = sc || 0.985;
    for (let i = 0; i < 6; i++) {
      const a = Math.PI / 180 * (60 * i);
      out.push([cx + RX * k * Math.cos(a), cy + RY * k * Math.sin(a)]);
    }
    return out;
  }
  function hexPoints(c, r, sc) {
    return hexVerts(c, r, sc).map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' ');
  }
  // 변 k(0=오른아래,1=아래,2=왼아래,3=왼위,4=위,5=오른위) 건너편 이웃 좌표
  function edgeNeighbor(c, r, e) {
    const odd = (c & 1);
    let x, y;
    if (e === 0) { x = c + 1; y = r + odd; }
    else if (e === 1) { x = c; y = r + 1; }
    else if (e === 2) { x = c - 1; y = r + odd; }
    else if (e === 3) { x = c - 1; y = r - 1 + odd; }
    else if (e === 4) { x = c; y = r - 1; }
    else { x = c + 1; y = r - 1 + odd; }
    if (x < 0 || y < 0 || x >= W || y >= H) return null;
    return [x, y];
  }
  function isHqAlly(x, y) { return !!(B && B.hqAlly && B.hqAlly.x === x && B.hqAlly.y === y); }
  function isHqEnemy(x, y) { return !!(B && B.hqEnemy && B.hqEnemy.x === x && B.hqEnemy.y === y); }
  // 유닛 스프라이트 (병종 계열×단계 × 8프레임 아틀라스) — 프레임 HTML
  function sprStyle(lineIdx, tier, frame) {
    const lineId = (YG.CLASS_LINES[lineIdx] || YG.CLASS_LINES[0]).id;
    const s = YG.V24.sprite(lineId, tier, frame);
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
  function alive(side) { return B.units.filter(function (u) { return u.alive && (!side || u.side === side); }); }
  function unitByUid(uid) { for (let i = 0; i < B.units.length; i++) if (B.units[i].uid === uid) return B.units[i]; return null; }
  function commander(side) { for (let i = 0; i < B.units.length; i++) if (B.units[i].side === side && B.units[i].commander && B.units[i].alive) return B.units[i]; return null; }
  function blog(msg) { B.logs.push(msg); if (B.logs.length > 6) B.logs.shift(); const e = el('bt-log'); if (e) e.innerHTML = B.logs.map(function (m) { return '<div>' + C.esc(C.josaFix(m)) + '</div>'; }).join(''); }
  Battle.current = function () { return B; };
  function effMove(u) { const b = u.buff || {}; return Math.max(1, u.move + ((b.turns > 0) ? ((b.move || 0) - (b.slow || 0)) : 0)); }
  function effRange(u) { return u.range + ((u.buff && u.buff.turns > 0 && u.buff.powder) ? 1 : 0); }
  function stratRangeAdd(u) { return u.tier >= 3 ? 1 : 0; }

  // ---------- 유닛 생성 ----------
  function allyFromRt(rt, commanderFlag) {
    const st = C.statsOf(rt), o = OFF[rt.id], c = YG.classOf(rt.line, rt.tier);
    const pf = C.playerFaction();
    return {
      uid: 'u' + (++uidSeq), side: 'ally', officerId: rt.id, name: o.name, han: o.han, faction: pf, palette: pf,
      line: rt.line, tier: rt.tier, lv: rt.lv, war: st.war, int: st.int, lead: st.lead, atk: st.atk, def: st.def,
      maxHp: st.maxHp, hp: st.maxHp, maxMp: st.maxMp, mp: st.maxMp, move: st.move, range: st.range, crit: st.crit,
      stratMul: st.strat / 100, role: st.role, cls: c, mounted: c.mounted, morale: 90, skills: C.skillsFor(rt.line, rt.lv),
      x: 0, y: 0, acted: false, alive: true, commander: !!commanderFlag, buff: {}, confuse: 0, rt: rt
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
      maxHp: st.maxHp, hp: st.maxHp, maxMp: st.maxMp, mp: st.maxMp, move: st.move, range: st.range, crit: st.crit,
      stratMul: st.strat / 100, role: st.role, cls: c, mounted: c.mounted, morale: 86, skills: C.skillsFor(rt.line, lv),
      x: 0, y: 0, acted: false, alive: true, commander: !!commanderFlag, buff: {}, confuse: 0, rt: null
    };
  }
  function enemyGeneric(sp, commanderFlag, typeKey) {
    const lv = sp.lv, line = sp.line, tier = tierForLv(lv), c = YG.classOf(line, tier);
    const seed = (sp.name || '').length * 13 + lv * 7 + line;
    const war = Math.round(54 + lv * 2.2 + (seed % 7));
    const int = Math.round(34 + lv * 0.9);
    const lead = Math.round(46 + lv * 2.2 + ((seed * 3) % 6));
    const def0 = { id: 'gen', lv: lv, line: line, tier: tier, equip: {}, intBonus: 0 };
    const atk = Math.round(war * 2.4 + lv * 11 + c.atk + 20 - 8);
    const def = Math.round(lead * 1.9 + lv * 9 + c.def + 15 - 6);
    const maxHp = Math.round(lead * 3.2 + lv * 48 + c.hp);
    const maxMp = C.maxMpFor(line, int, lv, 0);
    return {
      uid: 'u' + (++uidSeq), side: 'enemy', officerId: null, name: sp.name, han: '', faction: typeKey, palette: typeKey, type: typeKey,
      line: line, tier: tier, lv: lv, war: war, int: int, lead: lead, atk: atk, def: def, maxHp: maxHp, hp: maxHp, maxMp: maxMp, mp: maxMp,
      move: c.move, range: c.range, crit: 5 + (c.role === 'martial' ? 10 : 0), stratMul: 1, role: c.role, cls: c, mounted: c.mounted, skills: C.skillsFor(line, lv),
      morale: 82, x: 0, y: 0, acted: false, alive: true, commander: !!commanderFlag, buff: {}, confuse: 0, rt: null
    };
  }
  function refreshAlly(u) {
    const st = C.statsOf(u.rt), c = YG.classOf(u.rt.line, u.rt.tier);
    const dHp = st.maxHp - u.maxHp, dMp = st.maxMp - u.maxMp;
    u.lv = u.rt.lv; u.tier = u.rt.tier; u.line = u.rt.line;
    u.war = st.war; u.int = st.int; u.lead = st.lead; u.atk = st.atk; u.def = st.def;
    u.maxHp = st.maxHp; u.maxMp = st.maxMp; u.move = st.move; u.range = st.range; u.crit = st.crit; u.stratMul = st.strat / 100; u.role = st.role; u.cls = c; u.mounted = c.mounted;
    u.skills = C.skillsFor(u.rt.line, u.rt.lv);
    if (dHp > 0) u.hp = Math.min(u.maxHp, u.hp + dHp);
    if (dMp > 0) u.mp = Math.min(u.maxMp, u.mp + dMp);
    u.hp = Math.min(u.hp, u.maxHp); u.mp = Math.min(u.mp, u.maxMp);
  }

  function findTile(grid, ch) {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (grid[y][x] === ch) return { x: x, y: y };
    return null;
  }
  function findTileY(grid, ch) {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (grid[y][x] === ch) return { x: x, y: y };
    return null;
  }
  function findDepot(grid) { return findTile(grid, 'E') || findTile(grid, 'F'); }

  // ---------- 전투 시작 ----------
  Battle.start = function (cfg) {
    const S = C.state();
    const kind = cfg.kind;
    const maxAllies = (kind === 'defense') ? YG.MAX_DEFENDERS : YG.MAX_ATTACKERS;
    let mapKey, title, sub, enemyFaction, targetCastle = null, request = null, invasion = null;
    const allyIds = (cfg.allyIds || []).filter(function (id) { return S.officers[id].status === 'player'; }).slice(0, maxAllies);
    if (!allyIds.length) { toast('출진할 장수가 없습니다'); return; }
    const cmdrId = (cfg.commanderId && allyIds.indexOf(cfg.commanderId) >= 0) ? cfg.commanderId : allyIds[0];
    const enemyUnits = [];
    let stage = 'request';
    if (kind === 'castle') {
      targetCastle = cfg.castleId;
      mapKey = YG.V24.fieldMapForCastle(targetCastle);
      stage = 'field';
      const cd = C.castleDef(targetCastle);
      enemyFaction = C.castleOwner(targetCastle);
      const garr = C.castleGarrison(targetCastle).slice();
      const cmd = C.castleCommander(targetCastle);
      garr.sort(function (a, b) { return (a === cmd ? -1 : 0) - (b === cmd ? -1 : 0); });
      garr.forEach(function (id, i) { enemyUnits.push(enemyFromOfficer(id, i === 0)); });
      const gens = C.castleGenericDefenders(targetCastle, garr.length);
      gens.forEach(function (sp) { enemyUnits.push(enemyGeneric({ name: sp.name, line: sp.line, lv: sp.lv }, enemyUnits.length === 0, sp.typeKey)); });
      if (!enemyUnits.length) enemyUnits.push(enemyGeneric({ name: '수비대장', line: 1, lv: 2 }, true, enemyFaction));
      title = cd.name + ' 공략전'; sub = YG.FACTIONS[enemyFaction].name + ' · ' + cd.size + ' · 1단계 ' + YG.V24.mapName(mapKey);
    } else if (kind === 'defense') {
      invasion = cfg.invasion || (S.pendingInvasion) || null;
      targetCastle = cfg.castleId || (invasion && invasion.castleId);
      if (!targetCastle || !invasion) { toast('침공 정보를 찾을 수 없습니다'); return; }
      mapKey = YG.V24.fieldMapForCastle(targetCastle);
      stage = 'defense';
      const cd = C.castleDef(targetCastle);
      enemyFaction = invasion.faction;
      (invasion.enemies || []).slice(0, 6).forEach(function (sp, i) {
        if (sp.officerId) enemyUnits.push(enemyFromOfficer(sp.officerId, i === 0, sp.lv));
        else enemyUnits.push(enemyGeneric({ name: sp.name, line: sp.line, lv: sp.lv }, i === 0, sp.typeKey || enemyFaction));
      });
      if (!enemyUnits.length) enemyUnits.push(enemyGeneric({ name: '침공대장', line: 1, lv: 3 }, true, enemyFaction));
      title = cd.name + ' 수비전'; sub = YG.FACTIONS[enemyFaction].name + '의 침공 · ' + YG.V24.mapName(mapKey) + ' · 수비 보너스 방어 +15%';
    } else {
      request = S.requests.filter(function (r) { return r.id === cfg.requestId; })[0];
      if (!request) { toast('의뢰를 찾을 수 없습니다'); return; }
      mapKey = YG.V24.requestMap(request.type); enemyFaction = request.type;
      request.enemies.forEach(function (sp, i) {
        if (sp.officerId) enemyUnits.push(enemyFromOfficer(sp.officerId, i === 0, sp.lv));
        else enemyUnits.push(enemyGeneric(sp, i === 0, request.type));
      });
      title = request.typeName + ' 토벌전'; sub = request.place + ' · ' + YG.V24.mapName(mapKey);
    }
    // v2.4: 전장별 육각 칸 데이터(maps-data.js)로 전장 구성
    //  · 공격(성 공략·의뢰) = 아군이 공격측 → 좌측 A 본진 근처 'atk'에서 시작, 적군은 수비측 'def' 거점
    //  · 수비전 = 아군이 수비측 → 우측 'def' 거점에서 시작, 적군은 'atk'에서 침공
    const mapDef = YG.V24.maps[mapKey];
    const grid = mapDef.rows.map(function (row) { return row.split(''); });
    const isDefense = (kind === 'defense');
    const allySpots = isDefense ? mapDef.def : mapDef.atk;
    const enemySpots = isDefense ? mapDef.atk : mapDef.def;
    const hqAllyCh = isDefense ? 'E' : 'A', hqEnemyCh = isDefense ? 'A' : 'E';
    const units = [];
    allyIds.forEach(function (id, i) {
      const u = allyFromRt(S.officers[id], id === cmdrId);
      const p = allySpots[i % allySpots.length]; u.x = p[0]; u.y = p[1];
      if (kind === 'defense') { u.buff = { turns: 99, guard: 1.15 }; u.def = Math.round(u.def * 1.15); }
      units.push(u);
    });
    enemyUnits.slice(0, 10).forEach(function (u, i) {
      const p = enemySpots[i % enemySpots.length]; u.x = p[0]; u.y = p[1];
      units.push(u);
    });
    B = {
      kind: kind, castleId: targetCastle, requestId: request ? request.id : null, request: request, enemyFaction: enemyFaction, invasion: invasion,
      title: title, sub: sub, mapKey: mapKey, mapId: mapKey, isDefense: isDefense, grid: grid, units: units, stage: stage, baseTitle: title, commanderId: cmdrId,
      hqAlly: findTile(grid, hqAllyCh), hqEnemy: findTile(grid, hqEnemyCh), hqTaken: { ally: false, enemy: false },
      depot: (stage === 'field') ? findDepot(grid) : null, depotTaken: false,
      turn: 1, phase: 'ally', maxTurns: YG.MAX_TURNS, busy: false, ended: false, logs: [],
      sel: null, inspect: null, mode: 'idle', reach: null, moveSet: {}, atkMap: {}, atkTiles: {}, stratTiles: {},
      stratId: null, stratTargets: [], hover: null, capturedOfficers: [], freedAllies: [], result: null, retreat: false,
      ts: null, panHint: false, fieldSeq: (++battleSeq)
    };
    blog('전투 개시 — ' + title);
    if (kind === 'castle' && stage === 'field') blog('적 대장(★)을 격파하거나 적 본진(붉은 깃발)을 점령하면 공성전으로 이어진다! 아군 대장이나 아군 본진(푸른 깃발)을 빼앗기면 패배!');
    else if (kind === 'defense') blog('아군 본진(푸른 깃발)과 대장을 지켜라! 적 대장을 격파하거나 적 본진을 점령하면 승리한다.');
    else blog('적 대장(★)을 격파하거나 적 본진(붉은 깃발)을 점령하라! 아군 대장·본진을 빼앗기면 패배!');
    YG.UI.showScreen('battle');
    if (YG.BGM) YG.BGM.play(YG.BGM.trackForScreen('battle'));
    renderBattle();
    fitField();
    // 시작 시 전체 전장이 한눈에 보이게 스크롤을 맨 위/왼쪽으로
    const sc0 = el('bt-scroll'); if (sc0) { sc0.scrollLeft = 0; sc0.scrollTop = 0; }
    C.sfx('drum');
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
      const dirs = YG.V25.neighbors(x, y);
      for (let k = 0; k < dirs.length; k++) {
        const nx = dirs[k][0], ny = dirs[k][1];
        const occ = unitAt(nx, ny);
        if (occ && occ.side !== u.side) continue;
        const tc = terrAt(nx, ny).cost[mt]; if (tc >= 9) continue;
        const nc = cst + tc; if (nc > maxMove) continue;
        const key = nx + ',' + ny;
        if (dmap[key] == null || nc < dmap[key]) { dmap[key] = nc; prev[key] = [x, y]; frontier.push([nx, ny, nc]); }
      }
    }
    const stand = [];
    Object.keys(dmap).forEach(function (key) {
      const parts = key.split(','), x = Number(parts[0]), y = Number(parts[1]);
      const occ = unitAt(x, y);
      if (!occ || occ.uid === u.uid) stand.push([x, y, dmap[key]]);
    });
    return { dist: dmap, stand: stand, prev: prev };
  }
  // 최단 이동 경로 (prev 추적) — 시작 칸 포함
  function computePath(reach, u, tx, ty) {
    if (!reach || !reach.prev) return null;
    const out = []; let cur = [tx, ty]; let guard = 0;
    while (!(cur[0] === u.x && cur[1] === u.y) && guard++ < 300) {
      out.unshift(cur);
      const pk = reach.prev[cur[0] + ',' + cur[1]];
      if (!pk) return null;
      cur = pk;
    }
    if (guard >= 300) return null;
    out.unshift([u.x, u.y]);
    return out;
  }
  function computeAttackMap(u, reach) {
    const map = {};
    const rng = effRange(u);
    reach.stand.forEach(function (t) {
      const tx = t[0], ty = t[1], cost = t[2];
      B.units.forEach(function (e) {
        if (!e.alive || e.side === u.side) return;
        if (mdist(e.x, e.y, tx, ty) <= rng) {
          const score = cost - terrAt(tx, ty).def * 0.03;
          if (!map[e.uid] || score < map[e.uid].score) map[e.uid] = { tx: tx, ty: ty, cost: cost, score: score };
        }
      });
    });
    return map;
  }
  function computeStratTiles(u, reach) {
    // 책략 최대 사거리(유닛의 책략 중 최대 range) 기준으로 닿는 타일 집합
    const tiles = {};
    if (!u.skills || !u.skills.length) return tiles;
    let maxR = 0; u.skills.forEach(function (sid) { const s = YG.STRATEGIES[sid]; if (s && s.range > maxR) maxR = s.range; });
    maxR += stratRangeAdd(u);
    reach.stand.forEach(function (t) {
      const tx = t[0], ty = t[1];
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        if (!YG.V24.walkable(B.grid[y][x])) continue;
        if (mdist(x, y, tx, ty) <= maxR && mdist(x, y, tx, ty) >= 1) tiles[x + ',' + y] = 1;
      }
    });
    return tiles;
  }
  function attackTargetsFrom(u) {
    return B.units.filter(function (e) { return e.alive && e.side !== u.side && mdist(e.x, e.y, u.x, u.y) <= effRange(u); });
  }
  function healAmount(caster) { return Math.round(caster.int * 2.2 + caster.lv * 8 + 60); }
  function confuseChance(caster, target) { return C.clamp(0.45 + (caster.int - target.int) * 0.01, 0.15, 0.85); }

  function calcDamage(att, def, terrDef, opts) { return C.calcDamage(att, def, terrDef, opts); }
  function magicDamage(caster, target, sid) {
    const tk = B.grid[target.y][target.x];
    let near = false;
    if (sid === 'water') {
      near = YG.V24.neighbors(target.x, target.y).some(function (nb) {
        const tk2 = YG.V24.terr(B.grid[nb[1]][nb[0]]).key;
        return tk2 === 'water' || tk2 === 'bridge';
      });
    }
    return C.magicDamage(caster, target, sid, tk, near);
  }

  // ---------- 경험치 (v2.0) ----------
  function grantExp(u, amt) {
    if (!u.rt || u.side !== 'ally' || !amt) return null;
    const ups = C.addExp(u.rt, amt);
    refreshAlly(u);
    return { amt: amt, ups: ups };
  }
  Battle.grantExp = grantExp;

  // ---------- 컷씬 (공격/방어) ----------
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
    el('ov-cutscene').classList.remove('on');
    el('cs-scene').className = 'cs-scene';
    el('cs-att').className = 'cs-sprite cs-att';
    el('cs-def').className = 'cs-sprite cs-def';
    el('cs-float').className = 'cs-float';
    el('cs-float2').className = 'cs-float f2';
    el('cs-stamp').className = 'cs-stamp';
    el('cs-stamp2').className = 'cs-stamp s2';
  }
  function portraitOfUnit(u) {
    if (u.officerId && OFF[u.officerId]) return YGArt.portraitSVG(u.officerId, OFF[u.officerId]);
    return YGArt.portraitSVG('gen_' + u.name + '_' + u.line, { name: u.name, line: u.line, faction: 'free', type: u.type || 'bandit' });
  }
  Battle.portraitOfUnit = portraitOfUnit;
  function spriteOfUnit(u, facing, duelMount) {
    return YGArt.unitSpriteSVG({ officerId: u.officerId, faction: u.palette || u.faction, line: u.line, tier: u.tier, side: facing || u.side, commander: u.commander, name: u.name, duelMount: !!duelMount });
  }
  function csCardHTML(u, side, terrDef) {
    const isAlly = u.side === 'ally';
    const expPct = (u.rt ? Math.floor((u.rt.exp || 0) / C.expNeed(u.lv) * 100) : 0);
    const expNum = u.rt ? (u.rt.exp || 0) : 0;
    const port = '<div class="cs-port">' + portraitOfUnit(u) + '</div>';
    if (side === 'att') {
      return port + '<div class="cs-info">' +
        '<div class="cs-head"><span class="cs-name">' + C.esc(u.name) + '</span><span class="cs-lv">Lv ' + u.lv + ' ' + u.cls.name + '</span></div>' +
        '<div class="cs-row"><label>공격</label><div class="bar"><i style="width:' + C.clamp(u.atk / 700 * 100, 5, 100) + '%"></i></div><b>' + u.atk + '</b></div>' +
        '<div class="cs-row"><label>병력</label><div class="bar"><i class="hp" id="cs-att-hpbar" style="width:' + (u.hp / u.maxHp * 100) + '%"></i></div><b id="cs-att-hp">' + u.hp + '/' + u.maxHp + '</b></div>' +
        '<div class="cs-row"><label>사기</label><div class="bar"><i class="mor" id="cs-att-morbar" style="width:' + u.morale + '%"></i></div><b id="cs-att-mor">' + u.morale + '</b></div>' +
        '<div class="cs-row"><label>' + (isAlly ? '경험' : '지형') + '</label>' + (isAlly ? '<div class="bar"><i class="exp" id="cs-att-expbar" style="width:' + expPct + '%"></i></div><b id="cs-att-exp">' + expNum + '</b>' : '<b class="cs-terr">+' + (terrDef || 0) + '%</b>') + '</div>' +
        '</div>';
    }
    return '<div class="cs-info">' +
      '<div class="cs-head"><span class="cs-lv">Lv ' + u.lv + ' ' + u.cls.name + '</span><span class="cs-name">' + C.esc(u.name) + '</span></div>' +
      '<div class="cs-row"><label>방어</label><div class="bar"><i style="width:' + C.clamp(u.def / 600 * 100, 5, 100) + '%"></i></div><b>' + u.def + '</b></div>' +
      '<div class="cs-row"><label>병력</label><div class="bar"><i class="hp" id="cs-def-hpbar" style="width:' + (u.hp / u.maxHp * 100) + '%"></i></div><b id="cs-def-hp">' + u.hp + '/' + u.maxHp + '</b></div>' +
      '<div class="cs-row"><label>사기</label><div class="bar"><i class="mor" id="cs-def-morbar" style="width:' + u.morale + '%"></i></div><b id="cs-def-mor">' + u.morale + '</b></div>' +
      '<div class="cs-row"><label>지형</label><b class="cs-terr">+' + (terrDef || 0) + '%</b></div>' +
      '</div>' + port;
  }
  function csUpdate(side, u) {
    const hp = el('cs-' + side + '-hp'), hpb = el('cs-' + side + '-hpbar'), mor = el('cs-' + side + '-mor'), morb = el('cs-' + side + '-morbar');
    if (hp) hp.textContent = u.hp + '/' + u.maxHp;
    if (hpb) hpb.style.width = (u.hp / u.maxHp * 100) + '%';
    if (mor) mor.textContent = u.morale;
    if (morb) morb.style.width = u.morale + '%';
  }
  function csUpdateExp(side, u) {
    if (!u.rt || side !== 'att') return;
    const e = el('cs-att-exp'), b = el('cs-att-expbar');
    if (e) e.textContent = u.rt.exp || 0;
    if (b) b.style.width = Math.floor((u.rt.exp || 0) / C.expNeed(u.lv) * 100) + '%';
  }
  function csFloat(side, text, cls) {
    const e = el(side === 'def' ? 'cs-float' : 'cs-float2');
    e.textContent = text; e.className = 'cs-float' + (side === 'def' ? '' : ' f2') + ' show ' + (cls || '');
    setTimeout(function () { e.classList.remove('show'); }, 950);
  }
  function csStamp(side, text, extraCls) {
    const e = el(side === 'def' ? 'cs-stamp' : 'cs-stamp2');
    e.textContent = text; e.className = 'cs-stamp' + (side === 'def' ? '' : ' s2') + ' show ' + (extraCls || '');
  }
  function csShake() {
    const sc = el('cs-scene'); sc.classList.remove('shake'); void sc.offsetWidth; sc.classList.add('shake');
  }

  async function doAttack(att, def, opts) {
    opts = opts || {};
    const tdef = terrAt(def.x, def.y).def;
    const atkDist = dist(att, def);
    const info = calcDamage(att, def, tdef, { dist: atkDist });
    const canCounter = (function () { const dd = dist(att, def); return dd <= effRange(def) && def.role !== 'strategist' && def.role !== 'siege' && def.role !== 'supply' && def.confuse <= 0; })();
    // 컷씬 DOM 채우기 (v2.4: 병종×단계 스프라이트 + 상대 방향으로 좌우 반전)
    el('cs-att').innerHTML = spriteOfUnit(att, 'ally', false, 0, def.x < att.x);
    el('cs-def').innerHTML = spriteOfUnit(def, 'enemy', false, 0, att.x < def.x);
    el('cs-att-name').textContent = att.name;
    el('cs-def-name').textContent = def.name;
    el('cs-tag').textContent = B.title + ' · 제 ' + B.turn + '턴';
    el('cs-card-att').innerHTML = csCardHTML(att, 'att', terrAt(att.x, att.y).def);
    el('cs-card-def').innerHTML = csCardHTML(def, 'def', tdef);
    el('cs-hint').textContent = opts.auto ? '' : '화면을 눌러 계속';
    openCs();
    await wait(420);
    // 상성 표시 (공격 전)
    if (info.aff && info.aff.kind === 'up') csStamp('def', info.aff.text, 'adv-up');
    else if (info.aff && info.aff.kind === 'down') csStamp('def', info.aff.text, 'adv-down');
    await wait(240);
    // 공격 프레임(4→5→6→7)을 돌격에 맞춪고, 피해는 타격 프레임(6) 순간에 적용한다
    el('cs-att').classList.add('lunge');
    const asp = el('cs-att').querySelector('.spr');
    if (asp) setSprFrame(asp, 4);
    await wait(85);
    if (asp) setSprFrame(asp, 5);
    await wait(85);
    if (asp) setSprFrame(asp, 6);
    await wait(80);
    C.sfx(info.crit ? 'crit' : 'hit');
    csShake();
    csFloat('def', '-' + info.dmg + (info.crit ? '!' : ''), info.crit ? 'crit' : '');
    def.hp = Math.max(0, def.hp - info.dmg);
    def.morale = Math.max(0, def.morale - (6 + Math.round(16 * Math.min(1, info.dmg / Math.max(1, def.maxHp)))));
    att.morale = Math.min(100, att.morale + 4);
    csUpdate('def', def);
    await wait(300);
    el('cs-att').classList.remove('lunge');
    if (asp) { setSprFrame(asp, 7); setTimeout(function () { if (asp.isConnected) setSprFrame(asp, 0); }, 240); }
    let counter = null, attDead = false, defDead = def.hp <= 0;
    if (defDead) {
      def.alive = false; el('cs-def').classList.add('dead'); csStamp('def', '격파!');
      C.sfx('drum');
    } else if (canCounter) {
      await wait(220);
      counter = calcDamage(def, att, terrAt(att.x, att.y).def, { dist: atkDist });
      counter.dmg = Math.max(1, Math.round(counter.dmg * 0.7));
      el('cs-def').classList.add('lunge');
      const dsp = el('cs-def').querySelector('.spr');
      if (dsp) setSprFrame(dsp, 4);
      await wait(85);
      if (dsp) setSprFrame(dsp, 5);
      await wait(85);
      if (dsp) setSprFrame(dsp, 6);
      await wait(80);
      C.sfx(counter.crit ? 'crit' : 'hit');
      csShake();
      csFloat('att', '-' + counter.dmg + (counter.crit ? '!' : ''), counter.crit ? 'crit' : '');
      att.hp = Math.max(0, att.hp - counter.dmg);
      att.morale = Math.max(0, att.morale - 8);
      csUpdate('att', att);
      await wait(220);
      el('cs-def').classList.remove('lunge');
      if (dsp) { setSprFrame(dsp, 7); setTimeout(function () { if (dsp.isConnected) setSprFrame(dsp, 0); }, 240); }
      if (att.hp <= 0) { attDead = true; att.alive = false; el('cs-att').classList.add('dead'); csStamp('att', '격파!'); C.sfx('drum'); }
    }
    // 공격 후 버프 소모
    if (att.side === 'ally' && att.buff) { att.buff.charge = 0; att.buff.powder = 0; att.buff.rage = 0; }
    // 경험치: 일반 타격 +10 / 적 격파 시 레벨차 차등 큰 경험치
    let expInfo = null;
    if (att.side === 'ally') {
      const gain = C.HIT_EXP + (defDead ? C.defeatExp(att.lv, def.lv) : 0);
      expInfo = grantExp(att, gain);
      if (expInfo) { expInfo.defeat = defDead; csUpdateExp('att', att); }
    }
    if (def.side === 'ally') {
      const gain2 = (counter ? C.COUNTER_EXP : 0) + (attDead ? C.defeatExp(def.lv, att.lv) : 0);
      const e2 = grantExp(def, gain2);
      if (e2 && e2.amt) def._expInfo = e2;
    }
    if (defDead) alive(def.side).forEach(function (u) { u.morale = Math.max(0, u.morale - 5); });
    if (attDead) alive(att.side).forEach(function (u) { u.morale = Math.max(0, u.morale - 5); });
    if (defDead && att.side === 'ally' && expInfo) csFloat('att', '+' + expInfo.amt + ' EXP', 'expgain');
    await wait(340);
    if (expInfo && expInfo.ups && expInfo.ups.length) {
      csStamp('att', 'LEVEL UP!  Lv ' + att.lv);
      C.sfx('levelup');
      csUpdate('att', att); csUpdateExp('att', att);
      await wait(300);
    }
    await waitCsClose(opts.auto ? 1300 : 0);
    closeCs();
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
    if (expInfo && expInfo.newSkills && expInfo.newSkills.length) { csStamp('att', 'NEW ✦ ' + expInfo.newSkills.map(function (s) { return s.name; }).join(' · ')); }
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
  // 즉시 선택형: 현재 위치 또는 이동 가능한 자리에서 사거리 안에 드는 대상을 찾는다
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
    const st = YG.STRATEGIES[sid];
    caster.mp = Math.max(0, caster.mp - st.mp);
    let label = st.name, numText = '', cls = '', note = '', dead = false, healInfo = null, confuseOk = null, expGain = C.STRAT_EXP;
    const isEnemyDmg = (st.target === 'enemy');
    const base = st.base || sid;
    const tk = B.grid[target.y] ? B.grid[target.y][target.x] : 'p';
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
      if (base === 'lightning') note = (note ? note + ' ' : '') + '낙뢰!';
      if (target.hp <= 0) { target.alive = false; dead = true; }
      if (st.splash) { const n = splashOthers(main, base === 'lightning' ? 0.6 : 0.5); if (n) note = (note ? note + ' ' : '') + '주변 적 ' + n + '명에게도 피해'; await wait(220); }
    } else if (base === 'snipe') {
      const armPen = (sid === 'snipe2') ? 0.8 : 1;
      const d = Math.max(4, Math.round((caster.atk * 1.15 * (st.pow || 1) - target.def * 0.35 * armPen) * C.levelGapMul(caster.lv, target.lv) * (caster.stratMul || 1) * YG.affinityMul(caster.role, target.role, dist(caster, target))));
      dmgTotal = d;
      target.hp = Math.max(0, target.hp - d); target.morale = Math.max(0, target.morale - 8);
      numText = '-' + d; cls = 'crit';
      note = (sid === 'snipe2') ? '관통 사격 (지형 방어 무시 · 방어 -20%)' : (sid === 'rain') ? '연사 폭우!' : '정밀 사격 (지형 방어 무시)';
      if (target.hp <= 0) { target.alive = false; dead = true; }
      if (st.splash) { const n = splashOthers(d, 0.5); if (n) note = '연사 폭우! 주변 적 ' + n + '명에게도 피해'; await wait(220); }
    } else if (base === 'suppress') {
      const d = Math.max(2, Math.round((caster.atk * 0.5 - target.def * 0.25) * C.levelGapMul(caster.lv, target.lv) * (st.pow || 0.55) / 0.55));
      dmgTotal = d;
      target.hp = Math.max(0, target.hp - d); target.morale = Math.max(0, target.morale - 25);
      target.buff = target.buff || {}; target.buff.slow = 3; target.buff.turns = Math.max(target.buff.turns || 0, 2);
      numText = '-' + d + ' 사기 -25'; cls = '';
      note = st.name + ' — 다음 턴 이동 -3';
      if (target.hp <= 0) { target.alive = false; dead = true; }
    } else if (base === 'siegeShot') {
      const tkey = YG.V24.terr(tk).key;
      const bonus = (tkey === 'gate' || tkey === 'wall' || tkey === 'inner' || tkey === 'yard') ? (sid === 'siegeShot2' ? 1.8 : 1.6) : 1;
      const d = Math.max(6, Math.round((caster.atk * 1.2 * (st.pow || 1) - target.def * 0.4) * C.levelGapMul(caster.lv, target.lv) * bonus));
      dmgTotal = d;
      target.hp = Math.max(0, target.hp - d); target.morale = Math.max(0, target.morale - 12);
      numText = '-' + d; cls = 'crit';
      note = bonus > 1 ? st.name + '! 성벽·성문·내성 +' + Math.round((bonus - 1) * 100) + '%' : st.name;
      if (target.hp <= 0) { target.alive = false; dead = true; }
      if (st.splash) { const n = splashOthers(d, 0.5); if (n) note += ' · 주변 적 ' + n + '명에게도 피해'; await wait(220); }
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
      target.buff = target.buff || {}; target.buff.move = st.tier >= 2 ? 4 : 3; target.buff.turns = Math.max(target.buff.turns || 0, 2);
      if (st.tier >= 2) target.morale = Math.min(100, target.morale + 10);
      numText = '이동 +' + (st.tier >= 2 ? 4 : 3) + (st.tier >= 2 ? ' 사기 +10' : ''); cls = 'heal'; note = st.name + ' · 2턴';
    } else if (base === 'charge') {
      caster.buff = caster.buff || {}; caster.buff.charge = st.tier >= 2 ? 2 : 1;
      if (st.tier >= 2) { caster.buff.rage = 1; caster.buff.focus = Math.max(caster.buff.focus || 0, 1); caster.buff.turns = Math.max(caster.buff.turns || 0, 2); }
      numText = st.tier >= 2 ? '폭풍 돌격 준비' : '돌격 준비'; cls = 'heal'; note = st.tier >= 2 ? '다음 공격 +90% · 공격·회심 상승' : '다음 공격 +50%';
    } else if (base === 'powder') {
      caster.buff = caster.buff || {}; caster.buff.powder = 1; caster.buff.turns = Math.max(caster.buff.turns || 0, 2);
      numText = '화약 증강'; cls = 'heal'; note = '다음 공격 +45% · 사거리 +1';
    } else if (base === 'focus') {
      caster.buff = caster.buff || {}; caster.buff.focus = st.tier >= 2 ? 2 : 1; caster.buff.turns = Math.max(caster.buff.turns || 0, st.tier >= 2 ? 3 : 2);
      if (st.tier >= 2) {
        caster.buff.rage = 1;
        const b2 = caster.hp; caster.hp = Math.min(caster.maxHp, caster.hp + Math.round(caster.maxHp * 0.15)); healInfo = caster.hp - b2;
      }
      numText = (st.tier >= 2 ? '회심 +60% · 공격 +20%' : '회심 +35%') + (healInfo ? ' · +' + healInfo : ''); cls = 'heal'; note = st.name + ' · ' + (st.tier >= 2 ? 3 : 2) + '턴';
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
      target.acted = false; target.buff = target.buff || {}; target.buff.move = 3; target.buff.turns = Math.max(target.buff.turns || 0, 2);
      numText = '재행동!'; cls = 'heal'; note = '강행군 — 이미 행동한 아군이 다시 움직인다 (이동 +3)';
    } else if (base === 'defRepair') {
      const big = st.tier >= 3;
      const targets = big ? [target].concat(alive(caster.side).filter(function (a) { return a.uid !== target.uid && dist(a, target) <= 1; })) : [target];
      let tot = 0;
      targets.forEach(function (a) {
        a.buff = a.buff || {}; a.buff.def = big ? 2 : 1; a.buff.turns = Math.max(a.buff.turns || 0, 2);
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
    // 컷씬 재사용
    const isEnemyTarget = target.side !== caster.side;
    el('cs-att').innerHTML = spriteOfUnit(caster, caster.side === 'ally' ? 'ally' : 'enemy', false, 0, target.x < caster.x);
    el('cs-def').innerHTML = spriteOfUnit(target, target.side === 'ally' ? 'ally' : 'enemy', false, 0, caster.x < target.x);
    el('cs-att-name').textContent = caster.name;
    el('cs-def-name').textContent = target.name;
    el('cs-tag').textContent = st.name + ' · ' + B.title + ' · 제 ' + B.turn + '턴';
    el('cs-card-att').innerHTML = csCardHTML(caster, 'att', terrAt(caster.x, caster.y).def);
    el('cs-card-def').innerHTML = csCardHTML(target, 'def', terrAt(target.x, target.y).def);
    el('cs-hint').textContent = opts.auto ? '' : '화면을 눌러 계속';
    openCs();
    await wait(400);
    el('cs-scene').classList.add('magic');
    C.sfx(st.target === 'enemy' ? 'whoosh' : 'heal');
    { const csp = el('cs-att').querySelector('.spr'); if (csp) setSprFrame(csp, 5); }
    await wait(260);
    { const csp = el('cs-att').querySelector('.spr'); if (csp) setSprFrame(csp, 6); }
    csFloat('def', numText, cls);
    if (st.target === 'enemy') C.sfx('hit');
    csShake();
    csUpdate('def', target);
    if (dead) { el('cs-def').classList.add('dead'); csStamp('def', '격파!'); }
    else csStamp('def', label + (note ? ' — ' + note : ''));
    // 경험치: 책략 사용 +10, 적 격파 시 차등
    let expInfo = null;
    if (caster.side === 'ally') {
      const gain = C.STRAT_EXP + (dead && isEnemyDmg ? C.defeatExp(caster.lv, target.lv) : 0);
      expInfo = grantExp(caster, gain); csUpdateExp('att', caster); csUpdate('att', caster);
    }
    await wait(420);
    if (expInfo && expInfo.ups && expInfo.ups.length) { csStamp('att', 'LEVEL UP!  Lv ' + caster.lv); C.sfx('levelup'); }
    await waitCsClose(opts.auto ? 1400 : 0);
    closeCs();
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
    return true;
  }
  Battle.useItemInBattle = useItemInBattle;

  // ---------- 일기토 ----------
  function roundP(diff) { return C.clamp(0.5 + diff * 0.009, 0.22, 0.78); }
  function duelWinProb(ua, ub) { const p = roundP(ua.war - ub.war); return p * p * (3 - 2 * p); }
  Battle.duelWinProb = duelWinProb;
  function simulateDuel(ua, ub) {
    const p = roundP(ua.war - ub.war);
    const pA = p * p * (3 - 2 * p);
    const linesA = ['{A}의 기습! {B}가 미처 막지 못한다!', '{A}의 일격이 {B}의 어깨를 스친다!', '{B}의 발걸이가 흔들린다! {A}가 몰아친다!', '{A}의 창끝이 번뜩이며 {B}를 몰아붙인다!'];
    const linesB = ['{B}의 기습! {A}가 뒤로 밀린다!', '{B}의 일격이 {A}의 갑옷을 쪼갠다!', '{A}의 말이 놀라 멈칫한다! {B}가 파고든다!', '{B}의 일격이 스치고, {A}의 컨디션이 흔들린다!'];
    let a = 0, b = 0; const rounds = [];
    while (a < 2 && b < 2) {
      const win = Math.random() < p;
      if (win) a++; else b++;
      const pool = win ? linesA : linesB;
      let t = pool[Math.min(rounds.length, pool.length - 1)];
      t = t.split('{A}').join(ua.name).split('{B}').join(ub.name);
      rounds.push({ winner: win ? 'ally' : 'enemy', text: t });
    }
    return { winner: a >= 2 ? 'ally' : 'enemy', rounds: rounds, prob: pA, roundP: p };
  }
  let duelCloseResolve = null, duelAutoTimer = null;
  function openDuel() { el('ov-duel').classList.add('on'); }
  function closeDuel() { if (duelAutoTimer) { clearTimeout(duelAutoTimer); duelAutoTimer = null; } el('ov-duel').classList.remove('on'); }
  function waitDuelClose(autoMs) {
    return new Promise(function (resolve) {
      duelCloseResolve = resolve;
      el('ov-duel').onclick = function () { if (duelCloseResolve) { const r = duelCloseResolve; duelCloseResolve = null; r(); } };
      if (duelAutoTimer) clearTimeout(duelAutoTimer);
      if (autoMs) duelAutoTimer = setTimeout(function () { if (duelCloseResolve) { const r = duelCloseResolve; duelCloseResolve = null; r(); } }, autoMs);
    });
  }
  function sparks() {
    const box = el('duel-sparks'); box.innerHTML = '';
    for (let i = 0; i < 14; i++) {
      const s = document.createElement('i');
      const ang = Math.random() * Math.PI * 2, len = 26 + Math.random() * 60;
      s.style.setProperty('--dx', Math.cos(ang) * len + 'px');
      s.style.setProperty('--dy', Math.sin(ang) * len + 'px');
      s.style.left = (50 + (Math.random() * 8 - 4)) + '%'; s.style.top = (48 + (Math.random() * 10 - 5)) + '%';
      box.appendChild(s);
    }
    setTimeout(function () { box.innerHTML = ''; }, 650);
  }

  async function startDuel(ally, enemy, challengerSide) {
    const sim = simulateDuel(ally, enemy);
    const S = C.state();
    if (YG.BGM) YG.BGM.play('duel');
    el('duel-left-plate').innerHTML = '<div class="dp-port">' + portraitOfUnit(ally) + '</div><div class="dp-name"><b>' + C.esc(ally.name) + '</b><span>무력 ' + ally.war + ' · Lv ' + ally.lv + ' ' + ally.cls.name + '</span></div>';
    el('duel-right-plate').innerHTML = '<div class="dp-port">' + portraitOfUnit(enemy) + '</div><div class="dp-name"><b>' + C.esc(enemy.name) + '</b><span>무력 ' + enemy.war + ' · Lv ' + enemy.lv + ' ' + enemy.cls.name + '</span></div>';
    el('duel-rider-a').innerHTML = spriteOfUnit(ally, 'ally', true);
    el('duel-rider-b').innerHTML = spriteOfUnit(enemy, 'enemy', true);
    el('duel-round').textContent = '';
    el('duel-text').textContent = (challengerSide === 'ally' ? ally.name : enemy.name) + '의 일기토 신청! 「' + enemy.name + '! 정면으로 승부하라!」';
    el('duel-pips').innerHTML = '<span class="pip a"></span><span class="pip a"></span><span class="ven">VS</span><span class="pip b"></span><span class="pip b"></span>';
    el('duel-result').className = 'duel-result'; el('duel-result').textContent = '';
    el('duel-frame').className = 'duel-frame';
    openDuel();
    C.sfx('duel');
    await wait(1000);
    let aw = 0, ew = 0;
    for (let i = 0; i < sim.rounds.length; i++) {
      const r = sim.rounds[i];
      el('duel-round').textContent = '제 ' + (i + 1) + '합';
      el('duel-text').textContent = r.text;
      el('duel-rider-a').classList.add('clash-l'); el('duel-rider-b').classList.add('clash-r');
      el('duel-frame').classList.remove('shake'); void el('duel-frame').offsetWidth; el('duel-frame').classList.add('shake');
      sparks(); C.sfx('duel');
      await wait(560);
      el('duel-rider-a').classList.remove('clash-l'); el('duel-rider-b').classList.remove('clash-r');
      if (r.winner === 'ally') aw++; else ew++;
      const pips = $$('#duel-pips .pip');
      if (r.winner === 'ally') pips[aw - 1].classList.add('on'); else pips[1 + ew].classList.add('on');
      await wait(560);
    }
    const allyWon = sim.winner === 'ally';
    el('duel-result').textContent = C.josaFix(allyWon ? (ally.name + ' 승리!  ' + enemy.name + '을(를) 사로잡았다!') : (enemy.name + ' 승리!  ' + ally.name + '이(가) 사로잡혔다…'));
    el('duel-result').classList.add('show', allyWon ? 'win' : 'lose');
    C.sfx(allyWon ? 'duelwin' : 'defeat');
    await waitDuelClose(0);
    closeDuel();
    if (YG.BGM) YG.BGM.play('battle');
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
      if (art) { art.status = 'captured'; art.capturedBy = (enemy.type || enemy.lordFac || B.enemyFaction || 'free'); }
      alive('ally').forEach(function (u) { u.morale = Math.max(0, u.morale - 8); });
      toast(ally.name + '이(가) 사로잡혔다… (주점에서 몸값 지불 또는 구출 필요)');
      blog('일기토 — ' + enemy.name + '이(가) ' + ally.name + '을(를) 사로잡았다…');
    }
    return allyWon;
  }

  // ---------- 전투 화면 렌더 ----------
  function spriteOfUnit(u, facing, duelMount, frame, flipRight) {
    // v2.4 — 병종×단계 스프라이트 아틀라스. flipRight=true면 좌우 반전(왼쪽을 바라봄)
    const flip = (flipRight != null) ? !!flipRight : (u.side === 'enemy');
    return sprHTML(u.line, u.tier || 1, frame || 0, flip ? 'flip' : '');
  }
  // ---------- 전투 화면 렌더 (v2.4 육각 칸 + 전장 그림 + 스프라이트) ----------
  function hexClass(x, y) {
    const u = unitAt(x, y);
    const k = x + ',' + y;
    const cell = B.grid[y][x];
    let cl = 'hex';
    if (!YG.V24.walkable(cell)) cl += ' blk';
    if (isHqAlly(x, y)) cl += ' hq hq-ally' + (B.hqTaken.ally ? ' taken' : '');
    if (isHqEnemy(x, y)) cl += ' hq hq-enemy' + (B.hqTaken.enemy ? ' taken' : '');
    if (B.sel) {
      const sel = unitByUid(B.sel);
      if (sel) {
        if (sel.x === x && sel.y === y) cl += ' active';
        if (B.mode === 'select') {
          if (B.moveSet[k]) cl += ' move';
          if (B.atkTiles[k] && u && u.side !== sel.side) cl += ' atk';
          else if (B.stratTiles[k] && !B.atkTiles[k]) cl += ' srange';
        }
        if (B.mode === 'attack' && u && u.side !== sel.side && mdist(u.x, u.y, sel.x, sel.y) <= effRange(sel)) cl += ' atk';
        if (B.mode === 'duel' && u && u.side !== sel.side && mdist(u.x, u.y, sel.x, sel.y) === 1) cl += ' atk';
        if (B.mode === 'strategyTarget' && B.stratTargets.some(function (t) { return t.x === x && t.y === y; })) cl += ' strat';
      }
    }
    if (B.hover && B.hover.x === x && B.hover.y === y) cl += ' hover';
    return cl;
  }
  // v2.5 — 레퍼런스풍 하이라이트: 이동 가능 범위 외곽선(파란 테두리) + 선택 유닛→목적지 이동 경로 화살표
  function renderHighlights(f) {
    const hl = f && f._hl; if (!hl) return;
    let s = '';
    const sel = B.sel ? unitByUid(B.sel) : null;
    if (sel && B.mode === 'select' && B.reach && B.reach.dist && Object.keys(B.reach.dist).length) {
      // 외곽선은 '도달 가능한 모든 칸(reach.dist)' 기준 — 아군이 서 있어 못 서는 칸도 영역 안으로 이어 그린다
      const region = B.reach.dist;
      const segs = [];
      Object.keys(region).forEach(function (k) {
        const p = k.split(','), x = Number(p[0]), y = Number(p[1]);
        const vs = hexVerts(x, y, 0.975);
        for (let e = 0; e < 6; e++) {
          const nb = edgeNeighbor(x, y, e);
          if (nb && region[nb[0] + ',' + nb[1]] != null) continue;
          const a = vs[e], b = vs[(e + 1) % 6];
          segs.push('M' + a[0].toFixed(1) + ' ' + a[1].toFixed(1) + 'L' + b[0].toFixed(1) + ' ' + b[1].toFixed(1));
        }
      });
      if (segs.length) s += '<path class="hl-move" d="' + segs.join('') + '"/>';
      // 이동 경로 화살표 (호버한 목적지까지)
      if (B.hover) {
        const hk = B.hover.x + ',' + B.hover.y;
        if (B.moveSet[hk] && !(B.hover.x === sel.x && B.hover.y === sel.y)) {
          const path = computePath(B.reach, sel, B.hover.x, B.hover.y);
          if (path && path.length > 1) {
            let d = '';
            path.forEach(function (p, i) { const cx = hxCX(p[0], p[1]), cy = hxCY(p[0], p[1]); d += (i ? 'L' : 'M') + cx.toFixed(1) + ' ' + cy.toFixed(1); });
            s += '<path class="hl-path" d="' + d + '"/>';
            const a = path[path.length - 2], b = path[path.length - 1];
            const ax = hxCX(a[0], a[1]), ay = hxCY(a[0], a[1]), bx = hxCX(b[0], b[1]), by = hxCY(b[0], b[1]);
            const ang = Math.atan2(by - ay, bx - ax);
            const ex = bx - Math.cos(ang) * HS * 0.10, ey = by - Math.sin(ang) * HS * 0.10;
            const r = HS * 0.26, spread = 0.55;
            const p1 = [(ex - r * Math.cos(ang - spread)).toFixed(1), (ey - r * Math.sin(ang - spread)).toFixed(1)];
            const p2 = [(ex - r * Math.cos(ang + spread)).toFixed(1), (ey - r * Math.sin(ang + spread)).toFixed(1)];
            s += '<polygon class="hl-arrow" points="' + ex.toFixed(1) + ',' + ey.toFixed(1) + ' ' + p1.join(',') + ' ' + p2.join(',') + '"/>';
            s += '<circle class="hl-dest" cx="' + bx.toFixed(1) + '" cy="' + by.toFixed(1) + '" r="' + (HS * 0.36).toFixed(1) + '"/>';
          }
        }
      }
    }
    hl.innerHTML = s;
  }
  function setHover(x, y) {
    const f = el('bt-field'); if (!f || !f._polys) return;
    const prev = B.hover; if (prev && prev.x === x && prev.y === y) return;
    B.hover = { x: x, y: y };
    [prev, B.hover].forEach(function (h) { if (!h) return; const p = f._polys[h.x + ',' + h.y]; if (p) p.setAttribute('class', hexClass(h.x, h.y)); });
    renderHighlights(f);
    const t = terrAt(x, y), uu = unitAt(x, y);
    el('bt-terrain-name').textContent = t.name;
    el('bt-terrain-def').textContent = '방어 +' + t.def + '%' + (uu ? ' · ' + uu.name : '');
  }
  function unitInnerHTML(u) {
    const badges = (u.commander ? '<i class="ub-cmd">★</i>' : '') + (u.confuse > 0 ? '<i class="ub-cf">?</i>' : '') + (u.buff && u.buff.turns > 0 ? '<i class="ub-bf">▲</i>' : '');
    return '<div class="u-spr">' + spriteOfUnit(u) + '<span class="ub-box">' + badges + '</span></div>';
  }
  // v2.5: 이름 알약·HP바는 모든 유닛 스프라이트 위의 별도 층(.bt-tags)에 그려 다른 유닛 스프라이트에 가리지 않게 한다
  function tagInnerHTML(u) {
    const hpPct = Math.max(0, u.hp / u.maxHp * 100);
    return '<div class="u-hp"><i style="width:' + hpPct + '%"></i></div>' +
      '<div class="u-nm">' + C.esc(u.name) + '</div>';
  }
  function renderField() {
    const f = el('bt-field'); if (!f) return;
    const M = YG.V25.maps[B.mapId];
    // 전장(맵 그림)이 바뀌면 육각 칸·하이라이트·본진·유닛 층을 새로 만든다
    if (f._seq !== B.fieldSeq || f._mapId !== B.mapId) {
      let svg = '';
      for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
        svg += '<polygon class="hex" data-x="' + c + '" data-y="' + r + '" points="' + hexPoints(c, r) + '"><title>' + YG.V25.terr(B.grid[r][c]).name + '</title></polygon>';
      }
      let hqH = '';
      // v2.5: 이름 알약과 겹치지 않게 깃발 글리프만 — 지형/이름은 하단 지형 패널과 툴팁에 표시
      if (B.hqAlly) hqH += '<div class="bt-hq ally" title="' + (B.isDefense ? '수비 본진' : '아군 본진') + '" style="left:' + (hxNX(B.hqAlly.x, B.hqAlly.y) * 100).toFixed(2) + '%;top:' + (hxNY(B.hqAlly.x, B.hqAlly.y) * 100).toFixed(2) + '%">⚑</div>';
      if (B.hqEnemy) hqH += '<div class="bt-hq enemy" title="' + (B.isDefense ? '적 침공 본진' : '적군 본진') + '" style="left:' + (hxNX(B.hqEnemy.x, B.hqEnemy.y) * 100).toFixed(2) + '%;top:' + (hxNY(B.hqEnemy.x, B.hqEnemy.y) * 100).toFixed(2) + '%">⚑</div>';
      f.innerHTML = '<img class="bt-map" src="' + M.img + '" alt="' + C.esc(M.name) + '">' +
        '<svg class="bt-hex" viewBox="0 0 ' + VW.toFixed(1) + ' ' + VH.toFixed(2) + '" preserveAspectRatio="none">' + svg + '</svg>' +
        '<svg class="bt-hl" viewBox="0 0 ' + VW.toFixed(1) + ' ' + VH.toFixed(2) + '" preserveAspectRatio="none"></svg>' +
        '<div class="bt-units" id="bt-units"></div>' +
        '<div class="bt-tags" id="bt-tags"></div>' + hqH;
      f._seq = B.fieldSeq; f._mapId = B.mapId;
      f._polys = {}; f._hl = f.querySelector('.bt-hl');
      const ps = f.querySelectorAll('polygon.hex');
      for (let i = 0; i < ps.length; i++) f._polys[ps[i].dataset.x + ',' + ps[i].dataset.y] = ps[i];
    }
    // 육각 칸 클래스 갱신
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const p = f._polys[x + ',' + y]; if (p) p.setAttribute('class', hexClass(x, y));
    }
    renderHighlights(f);
    // 유닛 층 — DOM 재사용으로 이동·공격 프레임 애니메이션 유지
    const layer = el('bt-units'); if (!layer) return;
    const keep = {};
    B.units.forEach(function (u) {
      if (!u.alive) return;
      keep[u.uid] = 1;
      let node = layer.querySelector('.unit[data-uid="' + u.uid + '"]');
      const pc = hxNX(u.x, u.y) * 100, pt = hxNY(u.x, u.y) * 100;
      if (!node) {
        node = document.createElement('div');
        node.dataset.uid = u.uid;
        node.innerHTML = unitInnerHTML(u);
        node.style.left = pc + '%'; node.style.top = pt + '%';
        node._px = pc; node._py = pt;
        layer.appendChild(node);
        node.classList.add('spawn');
      } else {
        const dx = pc - (node._px == null ? pc : node._px);
        if (Math.abs(dx) > 0.01) {
          // 이동 중: 이동 프레임(2→3) + 방향 좌우 반전
          node.classList.remove('spawn');
          node.classList.add('moving');
          const spr = node.querySelector('.u-spr .spr');
          if (spr) {
            spr.classList.toggle('flip', dx < 0 ? (u.side !== 'enemy') : (u.side === 'enemy'));
            setSprFrame(spr, 2);
            setTimeout(function () { if (spr.dataset.fr === '2') setSprFrame(spr, 3); }, 110);
            setTimeout(function () { node.classList.remove('moving'); const s2 = node.querySelector('.u-spr .spr'); if (s2 && node.isConnected) { s2.classList.toggle('flip', u.side === 'enemy'); setSprFrame(s2, 0); } }, 300);
          }
        }
        node.style.left = pc + '%'; node.style.top = pt + '%';
        node._px = pc; node._py = pt;
        const hp = node.querySelector('.u-hp i'); if (hp) hp.style.width = Math.max(0, u.hp / u.maxHp * 100) + '%';
        const sp = node.querySelector('.u-spr .spr');
        if (sp && (Number(sp.dataset.line) !== u.line || Number(sp.dataset.tier) !== (u.tier || 1))) {
          const box = node.querySelector('.u-spr .ub-box');
          node.querySelector('.u-spr').innerHTML = spriteOfUnit(u) + '<span class="ub-box">' + (box ? box.innerHTML : '') + '</span>';
        }
        const box = node.querySelector('.u-spr .ub-box');
        if (box) {
          const bg = (u.commander ? '<i class="ub-cmd">★</i>' : '') + (u.confuse > 0 ? '<i class="ub-cf">?</i>' : '') + (u.buff && u.buff.turns > 0 ? '<i class="ub-bf">▲</i>' : '');
          if (box.innerHTML !== bg) box.innerHTML = bg;
        }
      }
      node.className = 'unit ' + u.side + (u.acted && u.side === 'ally' ? ' acted' : '') + (B.sel === u.uid ? ' sel' : '') + (B.inspect === u.uid ? ' insp' : '') + (node.classList.contains('moving') ? ' moving' : '');
    });
    // 사라진 유닛 노드 제거
    Array.prototype.slice.call(layer.children).forEach(function (n) { if (!keep[n.dataset.uid]) n.remove(); });
    // v2.5: 이름·HP 층 갱신
    const tl = el('bt-tags'); if (!tl) return;
    const keepT = {};
    B.units.forEach(function (u) {
      if (!u.alive) return;
      keepT[u.uid] = 1;
      let tn = tl.querySelector('.utag[data-uid="' + u.uid + '"]');
      const pc = hxNX(u.x, u.y) * 100, pt = hxNY(u.x, u.y) * 100;
      if (!tn) {
        tn = document.createElement('div'); tn.dataset.uid = u.uid; tn.innerHTML = tagInnerHTML(u);
        tl.appendChild(tn);
      }
      tn.className = 'utag ' + u.side + (u.acted && u.side === 'ally' ? ' acted' : '') + (B.sel === u.uid ? ' sel' : '') + (B.inspect === u.uid ? ' insp' : '');
      tn.style.left = pc + '%'; tn.style.top = pt + '%';
      const thp = tn.querySelector('.u-hp i'); if (thp) thp.style.width = Math.max(0, u.hp / u.maxHp * 100) + '%';
    });
    Array.prototype.slice.call(tl.children).forEach(function (n) { if (!keepT[n.dataset.uid]) n.remove(); });
  }
  function renderMinimap() {
    const cv = el('bt-mini-canvas'); if (!cv) return;
    const ctx = cv.getContext('2d'); const cw = cv.width, ch = cv.height;
    ctx.clearRect(0, 0, cw, ch);
    ctx.fillStyle = '#0b1220'; ctx.fillRect(0, 0, cw, ch);
    const sx = cw / VW, sy = ch / VH;
    function poly(c, r) {
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = Math.PI / 180 * (60 * k);
        const x = (hxCX(c, r) + RX * 1.0 * Math.cos(a)) * sx, y = (hxCY(c, r) + RY * 1.0 * Math.sin(a)) * sy;
        if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath();
    }
    for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
      const t = YG.V24.terr(B.grid[r][c]);
      poly(c, r); ctx.fillStyle = t.color || '#555'; ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 0.6; ctx.stroke();
    }
    // 본진 깃발
    function flag(p, col) {
      if (!p) return;
      const cx = hxNX(p.x, p.y) * cw, cy = hxNY(p.x, p.y) * ch, r = Math.min(cw, ch) * 0.11;
      ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(cx, cy + r); ctx.lineTo(cx, cy - r); ctx.lineTo(cx + r * 1.1, cy - r * 0.35); ctx.lineTo(cx, cy + r * 0.1); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#111'; ctx.lineWidth = 0.8; ctx.stroke();
    }
    flag(B.hqAlly, '#5bc8ff'); flag(B.hqEnemy, '#ff6a5a');
    B.units.forEach(function (u) {
      if (!u.alive) return;
      const cx = hxNX(u.x, u.y) * cw, cy = hxNY(u.x, u.y) * ch, r = Math.max(2.2, cw * 0.032);
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = u.side === 'ally' ? '#54b8ff' : '#ff5b4d'; ctx.fill();
      ctx.lineWidth = 0.9; ctx.strokeStyle = '#0b1220'; ctx.stroke();
      if (u.commander) { ctx.fillStyle = '#ffe27a'; ctx.beginPath(); ctx.arc(cx, cy, r * 0.45, 0, Math.PI * 2); ctx.fill(); }
      if (B.sel === u.uid) { ctx.lineWidth = 1.6; ctx.strokeStyle = '#ffe27a'; ctx.stroke(); }
    });
    ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.strokeRect(0.5, 0.5, cw - 1, ch - 1);
  }
  function unitCardHTML(u) {
    if (!u) return '<div class="uc-empty">아군 장수를 선택하면<br>능력치가 여기 표시됩니다</div>';
    const pct = function (a, b) { return Math.max(0, Math.min(100, b ? a / b * 100 : 0)); };
    const expPct = (u.rt ? Math.floor((u.rt.exp || 0) / C.expNeed(u.lv) * 100) : 0);
    const tools = uintToolsHTML(u);
    return '<div class="uc-port">' + portraitOfUnit(u) + '<span class="uc-side ' + u.side + '">' + (u.side === 'ally' ? '아군' : '적군') + (u.commander ? ' · 대장' : '') + '</span></div>' +
      '<div class="uc-body">' +
      '<div class="uc-head"><b>' + C.esc(u.name) + '</b><span class="uc-lv">Lv ' + u.lv + '</span></div>' +
      '<div class="uc-cls">' + u.cls.name + ' · ' + YG.ROLE_NAMES[u.role] + '</div>' +
      '<div class="uc-row"><span>병력</span><div class="bar"><i class="hp" style="width:' + pct(u.hp, u.maxHp) + '%"></i></div><b>' + u.hp + '/' + u.maxHp + '</b></div>' +
      '<div class="uc-row"><span>MP</span><div class="bar"><i class="mp" style="width:' + pct(u.mp, u.maxMp) + '%"></i></div><b>' + u.mp + '/' + u.maxMp + '</b></div>' +
      '<div class="uc-row"><span>사기</span><div class="bar"><i class="mor" style="width:' + u.morale + '%"></i></div><b>' + u.morale + '</b></div>' +
      '<div class="uc-grid"><div><span>공격</span><b>' + u.atk + '</b></div><div><span>방어</span><b>' + u.def + '</b></div><div><span>이동</span><b>' + effMove(u) + '</b></div><div><span>사거리</span><b>' + effRange(u) + '</b></div></div>' +
      (u.side === 'ally' ? '<div class="uc-row small"><span>경험</span><div class="bar"><i class="exp" style="width:' + expPct + '%"></i></div><b>' + (u.rt ? (u.rt.exp || 0) : 0) + '/' + C.expNeed(u.lv) + '</b></div>' : '') +
      '<div class="uc-grid"><div><span>무력</span><b>' + u.war + '</b></div><div><span>지력</span><b>' + u.int + '</b></div><div><span>통솔</span><b>' + u.lead + '</b></div><div><span>회심</span><b>' + (u.crit || 5) + '%</b></div></div>' +
      tools +
      '</div>';
  }
  function uintToolsHTML(u) {
    if (u.side !== 'ally' || !u.rt) return '';
    const list = C.toolList(u.rt.id);
    return '<div class="uc-tools"><span>도구 슬롯</span>' + (list.length ? list.map(function (t) { return '<i>' + YG.ITEMS[t.id].name + ' ×' + t.n + '</i>'; }).join('') : '<small>비어 있음</small>') + '</div>';
  }

  function renderActions() {
    const box = el('bt-actions'); if (!box) return;
    const sel = B.sel ? unitByUid(B.sel) : null;
    let html = '';
    if (B.busy || B.ended) {
      html = '<span class="bt-hint">' + (B.phase === 'enemy' ? '적군이 움직이는 중…' : '…') + '</span>';
    } else if (B.phase === 'enemy') {
      html = '<span class="bt-hint">적군 페이즈</span>';
    } else if (!sel) {
      html = '<span class="bt-hint">아군 장수를 눌러 선택하세요</span><button class="btn gold" data-act="endturn">턴 종료 ▶</button>';
    } else if (B.mode === 'select') {
      const hasStrat = sel.skills && sel.skills.some(function (sid) { return sel.mp >= YG.STRATEGIES[sid].mp; });
      html = '<span class="bt-hint">파란 칸 이동 · 빨간 칸 공격 · 보라 칸 책략</span>' +
        (hasStrat ? '<button class="btn blue" data-act="strategy">✦ 책략</button>' : '') +
        '<button class="btn" data-act="cancel">취소</button>';
    } else if (B.mode === 'moved') {
      const hasAdjEnemy = attackTargetsFrom(sel).length > 0;
      const hasStrat = sel.skills && sel.skills.some(function (sid) { return sel.mp >= YG.STRATEGIES[sid].mp; });
      const hasItem = unitTools(sel).length > 0;
      if (hasAdjEnemy) html += '<button class="btn red" data-act="attack">⚔ 공격</button>';
      if (hasStrat) html += '<button class="btn blue" data-act="strategy">✦ 책략</button>';
      if (hasAdjEnemy) html += '<button class="btn purple" data-act="duel">⚔ 일기토</button>';
      if (hasItem) html += '<button class="btn" data-act="item">✚ 아이템</button>';
      html += '<button class="btn" data-act="wait">대기</button>';
    } else if (B.mode === 'attack') {
      const tg = attackTargetsFrom(sel);
      html = '<div class="atk-forecast">' + tg.map(function (t) {
        const info = calcDamage(sel, t, terrAt(t.x, t.y).def, { forceCrit: false });
        return '<button class="fc-chip" data-fc="' + t.uid + '"><b>' + C.esc(t.name) + '</b><span>예상 -' + info.dmg + ' (' + t.hp + ')</span><i class="' + info.aff.cls + '">' + info.aff.text + '</i></button>';
      }).join('') + '</div><button class="btn" data-act="back">취소</button>';
    } else if (B.mode === 'duel') {
      html = '<span class="bt-hint">일기토를 신청할 인접한 적을 누르세요</span><button class="btn" data-act="back">취소</button>';
    } else if (B.mode === 'strategy') {
      html = '<div class="strat-list">' + (sel.skills || []).map(function (sid) {
        const s = YG.STRATEGIES[sid]; const dis = sel.mp < s.mp;
        return '<button class="btn strat' + (dis ? ' dis' : '') + '" data-strat="' + sid + '"' + (dis ? ' disabled' : '') + ' title="' + C.esc(s.desc) + '">' + s.name + ' <small>MP ' + s.mp + '</small></button>';
      }).join('') + '</div><button class="btn" data-act="back">취소</button>';
    } else if (B.mode === 'strategyTarget') {
      const s = YG.STRATEGIES[B.stratId];
      html = '<span class="bt-hint">' + s.name + ' 대상(보라 테두리)을 누르세요 — ' + C.esc(s.desc) + '</span><button class="btn" data-act="back">취소</button>';
    } else if (B.mode === 'item') {
      const list = unitTools(sel);
      html = '<div class="strat-list">' + list.map(function (t) {
        return '<button class="btn" data-item="' + t.id + '">' + YG.ITEMS[t.id].name + ' <small>×' + t.n + '</small></button>';
      }).join('') + '</div><button class="btn" data-act="back">취소</button>';
    }
    box.innerHTML = html;
  }
  function renderBattle() {
    if (!B) return;
    el('bt-battle-name').textContent = B.title;
    el('bt-sub').textContent = B.sub || '';
    el('bt-turn').textContent = '제 ' + B.turn + '턴 / ' + B.maxTurns;
    const ph = el('bt-phase'); ph.textContent = B.phase === 'ally' ? '아군 페이즈' : '적군 페이즈'; ph.className = 'bt-phase ' + B.phase;
    el('bt-ally-count').textContent = '● 아군 ' + alive('ally').length;
    el('bt-enemy-count').textContent = '● 적군 ' + alive('enemy').length;
    renderField(); renderMinimap();
    let cu = null;
    if (B.sel) cu = unitByUid(B.sel);
    else if (B.inspect) cu = unitByUid(B.inspect);
    el('bt-card').innerHTML = unitCardHTML(cu);
    const hv = B.hover || (cu ? { x: cu.x, y: cu.y } : null);
    if (hv) {
      const t = terrAt(hv.x, hv.y), uu = unitAt(hv.x, hv.y);
      el('bt-terrain-name').textContent = t.name;
      el('bt-terrain-def').textContent = '방어 +' + t.def + '%' + (uu ? ' · ' + uu.name : '');
    } else { el('bt-terrain-name').textContent = '—'; el('bt-terrain-def').textContent = ''; }
    const zl = el('bt-zoom-label'); if (zl && B.ts) zl.textContent = Math.round(B.ts) + 'px';
    renderActions();
  }
  function fitField(opts) {
    const wrap = el('bt-field-wrap'); const f = el('bt-field'); if (!wrap || !f) return;
    if (opts && opts.keep && B && B.ts) { f.style.setProperty('--fw', B.ts + 'px'); return; }
    const sc = el('bt-scroll');
    const availW = (sc ? sc.clientWidth : wrap.clientWidth) - 10;
    const availH = (sc ? sc.clientHeight : window.innerHeight) - 92;
    // v2.5: 전장 그림(396:265) 비율 그대로 전체가 한눈에 들어오는 맞춤 너비(px)
    const aspect = 396 / 265;
    let fw = Math.floor(Math.min(availW, Math.max(180, availH) * aspect));
    fw = Math.max(320, Math.min(1600, fw));
    // 좌은 화면(모바일): 18×14 헥스와 이름표를 읽을 수 있는 최소 크기로 기본 확대 + 미니맵/드래그 탐색
    if (availW < 640) fw = Math.max(fw, Math.min(660, Math.round(availW * 1.68)));
    if (B) B.ts = fw;
    f.style.setProperty('--fw', fw + 'px');
    const zl = el('bt-zoom-label'); if (zl) zl.textContent = Math.round(fw) + 'px';
  }
  Battle.zoom = function (dir) {
    if (!B) return;
    const cur = B.ts || 600;
    B.ts = Math.max(340, Math.min(1800, Math.round(cur * (dir > 0 ? 1.15 : 0.87))));
    fitField({ keep: true });
    renderBattle();
  };
  Battle.fitToView = function () { if (!B) return; B.ts = null; fitField(); renderBattle(); };
  Battle.fitField = fitField;
  function centerOnUnit(u) {
    const wrap = el('bt-scroll'); if (!wrap || !u || !B.ts) return;
    const cx = hxNX(u.x, u.y) * B.ts, cy = hxNY(u.x, u.y) * B.ts * 265 / 396 + 84;
    const targetL = cx - wrap.clientWidth / 2, targetT = cy - wrap.clientHeight / 2;
    try { wrap.scrollTo({ left: Math.max(0, targetL), top: Math.max(0, targetT), behavior: 'smooth' }); } catch (e) { wrap.scrollLeft = Math.max(0, targetL); wrap.scrollTop = Math.max(0, targetT); }
  }
  window.addEventListener('resize', function () { if (B) { fitField(); } });
  // v2.4: 전장 위 유닛 대기 프레임(0↔1) 미세 교체 — 살아 움직이는 느낌
  if (root.setInterval) root.setInterval(function () {
    const layer = el('bt-units'); if (!layer || !B || B.ended) return;
    const sprs = layer.querySelectorAll('.unit .u-spr .spr');
    for (let i = 0; i < sprs.length; i++) {
      const sp = sprs[i]; const un = sp.closest ? sp.closest('.unit') : null;
      if (un && un.classList.contains('moving')) continue;
      const fr = Number(sp.dataset.fr);
      if (fr === 0) setSprFrame(sp, 1); else if (fr === 1) setSprFrame(sp, 0);
    }
  }, 760);

  // ---------- 선택/이동 ----------
  function clearSel() { B.sel = null; B.mode = 'idle'; B.reach = null; B.moveSet = {}; B.atkMap = {}; B.atkTiles = {}; B.stratTiles = {}; B.stratId = null; B.stratTargets = []; }
  function refreshTiles(u) {
    B.reach = computeReach(u);
    B.atkMap = computeAttackMap(u, B.reach);
    B.moveSet = {}; B.reach.stand.forEach(function (t) { B.moveSet[t[0] + ',' + t[1]] = 1; });
    B.atkTiles = {};
    Object.keys(B.atkMap).forEach(function (uid) { const t = B.atkMap[uid]; const tu = unitByUid(uid); if (tu) B.atkTiles[tu.x + ',' + tu.y] = 1; });
    B.stratTiles = computeStratTiles(u, B.reach);
  }
  function selectUnit(u) {
    if (!u || u.side !== 'ally' || u.acted || u.confuse > 0) {
      if (u && u.side === 'ally' && u.confuse > 0) toast(u.name + '은(는) 혼란 상태라 움직일 수 없다');
      if (u && u.side === 'ally' && u.acted) toast(u.name + '은(는) 이번 턴 이미 행동했다');
      return;
    }
    clearSel();
    B.sel = u.uid; B.mode = 'select'; B.inspect = null; B.hover = { x: u.x, y: u.y };
    refreshTiles(u);
    C.sfx('select');
    renderBattle();
    centerOnUnit(u);
    if (root.requestAnimationFrame) root.requestAnimationFrame(function () { centerOnUnit(u); });
  }
  function onTileClick(x, y) {
    if (!B || B.busy || B.ended || B.phase !== 'ally') return;
    const u = unitAt(x, y);
    B.hover = { x: x, y: y };
    const sel = B.sel ? unitByUid(B.sel) : null;
    if (B.mode === 'idle' || !sel) {
      if (u && u.side === 'ally') selectUnit(u);
      else { B.inspect = u ? u.uid : null; B.sel = null; B.mode = 'idle'; renderBattle(); }
      return;
    }
    if (B.mode === 'select') {
      if (u && u.side === 'ally' && u.uid !== sel.uid) { selectUnit(u); return; }
      if (u && u.side === 'enemy' && B.atkMap[u.uid]) {
        const t = B.atkMap[u.uid];
        sel.x = t.tx; sel.y = t.ty; C.sfx('move');
        B.mode = 'busy'; B.busy = true; renderBattle();
        (async function () { await wait(110); await doAttack(sel, u); finishUnitTurn(sel); })();
        return;
      }
      const k = x + ',' + y;
      if (B.moveSet[k]) {
        sel.x = x; sel.y = y; C.sfx('move');
        B.mode = 'moved'; B.reach = null; B.moveSet = {}; B.atkMap = {}; B.atkTiles = {}; B.stratTiles = {};
        renderBattle();
        // 적 본진 점령 → (성 공략 1단계면 공성전 2단계 / 그 외엔 즉시 승리)
        if (isHqEnemy(x, y) && !B.hqTaken.enemy) {
          B.hqTaken.enemy = true;
          if (B.kind === 'castle' && B.stage === 'field') {
            B.mode = 'busy'; B.busy = true; sel.acted = true; renderBattle();
            (async function () { await busyWait(450); beginSiegeStage(sel); })();
            return;
          }
          sel.acted = true; B.hover = { x: x, y: y };
          blog('적 본진을 점령했다!');
          finishUnitTurn(sel);
          return;
        }
        centerOnUnit(sel);
      } else { renderBattle(); }
      return;
    }
    if (B.mode === 'attack') {
      if (u && u.side === 'enemy' && mdist(u.x, u.y, sel.x, sel.y) <= effRange(sel)) {
        B.mode = 'busy'; B.busy = true; renderBattle();
        (async function () { await doAttack(sel, u); finishUnitTurn(sel); })();
      }
      return;
    }
    if (B.mode === 'duel') {
      if (u && u.side === 'enemy' && dist(u, sel) === 1) {
        B.mode = 'busy'; B.busy = true; renderBattle();
        (async function () { await startDuel(sel, u, 'ally'); finishUnitTurn(sel); })();
      }
      return;
    }
    if (B.mode === 'strategyTarget') {
      const tg = B.stratTargets.filter(function (t) { return t.x === x && t.y === y; })[0];
      if (tg) {
        const target = unitByUid(tg.uid);
        const sid = B.stratId;
        B.mode = 'busy'; B.busy = true; renderBattle();
        (async function () {
          if (tg.tx != null && (sel.x !== tg.tx || sel.y !== tg.ty)) { sel.x = tg.tx; sel.y = tg.ty; C.sfx('move'); renderBattle(); await wait(120); }
          await doStrategy(sel, sid, target, { auto: false });
          finishUnitTurn(sel);
        })();
      }
      return;
    }
    renderBattle();
  }
  function busyWait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  async function finishUnitTurn(u) {
    if (!B || B.ended) return;
    u.acted = true;
    clearSel(); B.busy = false; B.mode = 'idle';
    const r = checkEnd();
    if (r) { renderBattle(); return finishBattle(r); }
    renderBattle();
    if (B.phase === 'ally' && alive('ally').every(function (x) { return x.acted || x.confuse > 0; })) {
      await wait(420);
      if (B && B.phase === 'ally' && !B.ended && !B.busy) endAllyPhase();
    }
  }

  // ---------- 2단계: 적 본진 함락 → 공성전 ----------
  function beginSiegeStage(capturer) {
    if (!B || B.ended) return;
    B.depotTaken = true; B.hqTaken.enemy = true; B.stage = 'siege';
    B.mapKey = YG.V24.siegeMapForCastle(B.castleId); B.mapId = B.mapKey;
    const sMap = YG.V24.maps[B.mapId];
    B.grid = sMap.rows.map(function (row) { return row.split(''); });
    B.hqAlly = findTile(B.grid, 'A'); B.hqEnemy = findTile(B.grid, 'E'); B.hqTaken = { ally: false, enemy: false };
    // 아군: 살아 있는 장수를 성 앞 진영(공격측 본진 근처)으로
    let ai = 0;
    const allyStarts = sMap.atk;
    alive('ally').forEach(function (u) {
      const p = allyStarts[ai % allyStarts.length]; ai++;
      u.x = p[0]; u.y = p[1]; u.acted = false; u.morale = Math.min(100, u.morale + 10);
      u.buff = {}; u.confuse = 0;
    });
    // 적군: 살아 있는 장수가 성 안 수비 거점(성문·성벽·안뜰)으로 후퇴
    let ei = 0;
    const enemyInside = sMap.def;
    alive('enemy').forEach(function (u) {
      const p = enemyInside[ei % enemyInside.length]; ei++;
      u.x = p[0]; u.y = p[1]; u.acted = false; u.morale = Math.min(100, u.morale + 15);
      u.buff = {};
    });
    B.title = B.baseTitle + ' · 공성전';
    B.sub = '2단계 공성전 — ' + YG.V24.mapName(B.mapId) + ' · 적 본진 점령! 적이 성으로 후퇴했다';
    B.fieldSeq = (B.fieldSeq || 0) + 1;
    B.turn = 1; B.maxTurns = YG.MAX_TURNS; B.phase = 'ally'; B.busy = false; B.mode = 'idle';
    clearSel();
    blog('적 본진 함락! ' + (capturer ? capturer.name + '이(가) ' : '') + '적의 지휘부를 빼앗으니 적군이 성으로 후퇴한다!');
    blog('— 2단계 공성전 개시 — 성문을 열고 적 대장을 격파하거나 적 본진을 점령하라!');
    toast('적 본진 함락! 2단계 공성전으로 이어진다');
    C.sfx('drum');
    fitField();
    renderBattle();
    if (YG.BGM) YG.BGM.play('battle');
  }
  Battle.beginSiegeStage = beginSiegeStage;
  Battle.captureDepot = function () {
    if (!B || B.stage !== 'field') return false;
    beginSiegeStage(alive('ally')[0]);
    return true;
  };
  Battle.captureHQ = function (side) {
    if (!B) return null;
    if (side === 'enemy') { B.hqTaken.enemy = true; if (B.kind === 'castle' && B.stage === 'field') { beginSiegeStage(alive('ally')[0]); return 'siege'; } }
    else B.hqTaken.ally = true;
    return checkEnd();
  };

  function checkEnd() {
    if (!B) return null;
    const en = alive('enemy'), al = alive('ally');
    if (!al.length) return 'lose';
    if (B.hqTaken.ally) return 'lose';
    const ac = commander('ally');
    if (!ac || !ac.alive) return 'lose';
    if (B.hqTaken.enemy) return 'win';
    if (!en.length) return 'win';
    const ec = commander('enemy');
    if (!ec || !ec.alive) return 'win';
    return null;
  }
  Battle.checkEnd = checkEnd;

  // ---------- 적군 페이즈 ----------
  async function endAllyPhase() {
    if (!B || B.busy || B.ended) return;
    clearSel(); B.phase = 'enemy'; B.busy = true; renderBattle();
    await wait(380);
    const list = alive('enemy').slice();
    for (let i = 0; i < list.length; i++) {
      if (!B || B.ended) return;
      const eu = list[i]; if (!eu.alive) continue;
      if (eu.confuse > 0) { eu.confuse--; blog(eu.name + '은(는) 혼란에 빠져 움직이지 못했다.'); renderBattle(); await wait(360); continue; }
      await enemyAct(eu);
      if (!B || B.ended) return;
      const r = checkEnd(); if (r) return finishBattle(r);
      await wait(140);
    }
    if (!B || B.ended) return;
    B.units.forEach(function (u) { if (u.alive) { u.acted = false; if (u.buff && u.buff.turns > 0) { u.buff.turns--; if (u.buff.turns === 0) u.buff = {}; } } });
    B.turn++;
    if (B.turn > B.maxTurns) return finishBattle('lose', '시간 초과 — 퇴각');
    B.phase = 'ally'; B.busy = false;
    alive('ally').forEach(function (u) {
      if (u.confuse > 0) { u.confuse--; u.acted = true; blog(u.name + '은(는) 혼란에 빠져 이번 턴 움직이지 못한다.'); }
    });
    blog('— 제 ' + B.turn + '턴, 아군 페이즈 —');
    renderBattle();
    if (alive('ally').every(function (x) { return x.acted; })) { await wait(500); if (B && B.phase === 'ally' && !B.busy && !B.ended) endAllyPhase(); }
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

  async function enemyAct(eu) {
    const reach = computeReach(eu);
    const atkMap = computeAttackMap(eu, reach);
    // 책략 AI: 병종별 보유 책략 사용
    if (eu.skills && eu.skills.length) {
      const hurt = alive('enemy').filter(function (a) { return a.uid !== eu.uid && a.hp < a.maxHp * 0.6; });
      const healSkill = eu.skills.filter(function (s) { const d = YG.STRATEGIES[s]; return d && d.base === 'resupply' && d.target === 'ally' && eu.mp >= d.mp; }).sort(function (a, b) { return YG.STRATEGIES[b].pow - YG.STRATEGIES[a].pow; })[0];
      if (hurt.length && healSkill && eu.mp >= YG.STRATEGIES[healSkill].mp) {
        hurt.sort(function (a, b) { return a.hp / a.maxHp - b.hp / b.maxHp; });
        const tg = hurt[0]; const spot = findStratSpot(eu, reach, tg, YG.STRATEGIES[healSkill].range);
        if (spot && Math.random() < 0.7) {
          eu.x = spot.x; eu.y = spot.y; renderBattle(); await wait(160);
          await doStrategy(eu, healSkill, tg, { auto: true });
          eu.acted = true; renderBattle(); return;
        }
      }
      const atkSkills = eu.skills.filter(function (s) { const d = YG.STRATEGIES[s]; return d.target === 'enemy' && eu.mp >= d.mp; });
      if (atkSkills.length && Math.random() < 0.62) {
        let bestF = null, bestSpot = null, bestSc = -1, bestSid = null;
        atkSkills.forEach(function (sid) {
          const rng = YG.STRATEGIES[sid].range;
          alive('ally').forEach(function (f) {
            const spot = findStratSpot(eu, reach, f, rng); if (!spot) return;
            const sc = (f.atk * 0.5 + f.hp * 0.25) + (f.commander ? 90 : 0) + (f.role === 'strategist' || f.role === 'supply' ? 25 : 0) + Math.random() * 20;
            if (sc > bestSc) { bestSc = sc; bestF = f; bestSpot = spot; bestSid = sid; }
          });
        });
        if (bestF && bestSpot) {
          eu.x = bestSpot.x; eu.y = bestSpot.y; renderBattle(); await wait(160);
          await doStrategy(eu, bestSid, bestF, { auto: true });
          eu.acted = true; renderBattle(); return;
        }
      }
      // 자기 강화 계열
      const selfBuff = eu.skills.filter(function (s) { const d = YG.STRATEGIES[s]; return d.target === 'self' && eu.mp >= d.mp; })[0];
      if (selfBuff && Math.random() < 0.35) {
        await doStrategy(eu, selfBuff, eu, { auto: true });
        eu.acted = true; renderBattle(); return;
      }
    }
    const cand = Object.keys(atkMap).map(function (uid) { return { t: unitByUid(uid), tile: atkMap[uid] }; }).filter(function (c) { return c.t && c.t.alive; });
    if (cand.length) {
      cand.sort(function (a, b) {
        const ka = (a.t.hp <= a.t.maxHp * 0.35 ? -1000 : 0) + (a.t.commander ? -200 : 0) + a.t.hp / a.t.maxHp * 100;
        const kb = (b.t.hp <= b.t.maxHp * 0.35 ? -1000 : 0) + (b.t.commander ? -200 : 0) + b.t.hp / b.t.maxHp * 100;
        return ka - kb;
      });
      const p = cand[0];
      eu.x = p.tile.tx; eu.y = p.tile.ty; renderBattle(); await wait(180);
      await doAttack(eu, p.t, { auto: true });
      eu.acted = true; renderBattle(); return;
    }
    // 접근
    const targets = alive('ally'); if (!targets.length) return;
    let best = null;
    reach.stand.forEach(function (t) {
      let md = 99; targets.forEach(function (a) { md = Math.min(md, mdist(a.x, a.y, t[0], t[1])); });
      const sc = md * 10 + t[2] - terrAt(t[0], t[1]).def * 0.04 + Math.random() * 0.4;
      if (!best || sc < best.sc) best = { x: t[0], y: t[1], sc: sc };
    });
    if (best && (best.x !== eu.x || best.y !== eu.y)) { eu.x = best.x; eu.y = best.y; renderBattle(); await wait(200); }
    // 적이 아군 본진을 밟으면 본진 점령!
    if (isHqAlly(eu.x, eu.y) && !B.hqTaken.ally) { B.hqTaken.ally = true; blog(eu.name + '이(가) 아군 본진을 점령했다!'); }
    const adj = alive('ally').filter(function (a) { return dist(a, eu) === 1; });
    if (adj.length && !eu.dueledOnce && Math.random() < 0.22) {
      adj.sort(function (a, b) { return (b.commander ? 1 : 0) - (a.commander ? 1 : 0) || b.war - a.war; });
      const foe = adj[0];
      if (eu.war <= foe.war + 10) {
        eu.dueledOnce = true;
        B.busy = true; await startDuel(foe, eu, 'enemy');
        B.busy = false;
        return;
      }
    }
    eu.acted = true; renderBattle();
  }

  // ---------- 버튼/타일/줌 이벤트 ----------
  Battle.bind = function () {
    const f = el('bt-field');
    if (f && !f._bound) {
      f._bound = true;
      f.addEventListener('click', function (ev) {
        const tile = ev.target.closest ? ev.target.closest('.hex') : null;
        if (tile) onTileClick(Number(tile.dataset.x), Number(tile.dataset.y));
      });
      // v2.5: 마우스 호버로 이동 경로 화살표 미리보기
      f.addEventListener('pointermove', function (ev) {
        if (!B || B.busy || B.ended) return;
        if (ev.pointerType === 'touch') return;
        const tile = ev.target.closest ? ev.target.closest('.hex') : null;
        if (!tile) return;
        setHover(Number(tile.dataset.x), Number(tile.dataset.y));
      });
    }
    const ab = el('bt-actions');
    if (ab && !ab._bound) {
      ab._bound = true;
      ab.addEventListener('click', function (ev) {
        const b = ev.target.closest ? ev.target.closest('button') : null; if (!b || !B || B.busy || B.ended) return;
        const sel = B.sel ? unitByUid(B.sel) : null;
        if (b.dataset.fc) {
          const u = unitByUid(b.dataset.fc);
          if (u && sel && mdist(u.x, u.y, sel.x, sel.y) <= effRange(sel)) {
            B.mode = 'busy'; B.busy = true; renderBattle();
            (async function () { await doAttack(sel, u); finishUnitTurn(sel); })();
          }
          return;
        }
        if (b.dataset.act) {
          const act = b.dataset.act;
          if (act === 'endturn') { if (B.phase === 'ally' && !B.busy) endAllyPhase(); return; }
          if (act === 'cancel') { clearSel(); renderBattle(); return; }
          if (act === 'back') { if (sel) { if (B.cameFromSelect) { B.cameFromSelect = false; B.mode = 'select'; B.stratId = null; B.stratTargets = []; refreshTiles(sel); } else { B.mode = 'moved'; B.stratId = null; B.stratTargets = []; } } renderBattle(); return; }
          if (act === 'attack') { B.mode = 'attack'; renderBattle(); return; }
          if (act === 'duel') { B.mode = 'duel'; renderBattle(); return; }
          if (act === 'strategy') { B.cameFromSelect = (B.mode === 'select'); B.mode = 'strategy'; renderBattle(); return; }
          if (act === 'item') { B.mode = 'item'; renderBattle(); return; }
          if (act === 'wait') { finishUnitTurn(sel); return; }
        }
        if (b.dataset.strat && sel) {
          const sid = b.dataset.strat, st = YG.STRATEGIES[sid];
          if (sel.mp < st.mp) return;
          const fromSelect = !!B.cameFromSelect;
          B.stratId = sid; B.mode = 'strategyTarget';
          const reach = fromSelect ? computeReach(sel) : null;
          let list = stratTargetsFromSelect(sel, sid, reach);
          if (!list.length) { toast('사거리 안에 대상이 없다'); B.mode = fromSelect ? 'select' : 'moved'; if (fromSelect) refreshTiles(sel); B.stratId = null; renderBattle(); return; }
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
    const rt = el('bt-retreat');
    if (rt && !rt._bound) {
      rt._bound = true;
      rt.addEventListener('click', function () {
        if (!B || B.ended || B.busy) return;
        YG.UI.confirm('전투에서 퇴각하시겠습니까?<br><small>이번 출진은 실패로 처리됩니다.</small>', function () { finishBattle('retreat'); });
      });
    }
    const help = el('bt-help');
    if (help && !help._bound) { help._bound = true; help.addEventListener('click', function () { YG.UI.showBattleHelp(); }); }
    ['bt-zoom-in', 'bt-zoom-out'].forEach(function (id) {
      const zb = el(id);
      if (zb && !zb._bound) { zb._bound = true; zb.addEventListener('click', function () { Battle.zoom(id === 'bt-zoom-in' ? 1 : -1); }); }
    });
    // 모바일 핀치 줌
    const wrap = el('bt-scroll');
    if (wrap && !wrap._pinch) {
      wrap._pinch = true;
      let pinch = null;
      wrap.addEventListener('touchstart', function (e) {
        if (e.touches.length === 2 && B) {
          const dx = e.touches[0].clientX - e.touches[1].clientX, dy = e.touches[0].clientY - e.touches[1].clientY;
          pinch = { d: Math.sqrt(dx * dx + dy * dy), ts: B.ts || 44 };
        }
      }, { passive: true });
      wrap.addEventListener('touchmove', function (e) {
        if (pinch && e.touches.length === 2 && B) {
          const dx = e.touches[0].clientX - e.touches[1].clientX, dy = e.touches[0].clientY - e.touches[1].clientY;
          const d = Math.sqrt(dx * dx + dy * dy);
          const nt = Math.max(26, Math.min(92, Math.round(pinch.ts * (d / pinch.d))));
          if (nt !== B.ts) { B.ts = nt; fitField({ keep: true }); renderBattle(); }
          e.preventDefault();
        }
      }, { passive: false });
      wrap.addEventListener('touchend', function () { pinch = null; }, { passive: true });
    }
  };

  // ---------- 전투 종료 ----------
  async function finishBattle(result, reason) {
    if (!B || B.ended) return;
    B.ended = true; B.busy = true; clearSel(); renderBattle();
    const S = C.state();
    S.stats.battles++;
    const allyUnits = B.units.filter(function (u) { return u.side === 'ally'; });
    const enemyUnits = B.units.filter(function (u) { return u.side === 'enemy'; });
    let captured = [];
    let goldGain = 0, expBonus = 0, title = '', text = '', successor = null;
    const dedup = {};
    B.capturedOfficers.forEach(function (c) { if (!dedup[c.id]) { dedup[c.id] = 1; captured.push(c.id); } });
    const tavernGuests = [];

    if (result === 'win') {
      S.stats.wins++;
      if (B.kind === 'castle') {
        const cs = S.castles[B.castleId], cd = C.castleDef(B.castleId), oldOwner = cs.owner;
        const pf = S.playerFaction, pfName = YG.FACTIONS[pf].name;
        cs.owner = pf;
        goldGain = 250 * YG.SIZES[cd.size].rank + cs.dev * 2;
        enemyUnits.forEach(function (u) { if (u.officerId && !dedup[u.officerId]) { dedup[u.officerId] = 1; captured.push(u.officerId); } });
        const destroyed = C.castlesOf(oldOwner).length === 0;
        if (destroyed) {
          // 세력 멸망 — 남은 장수 전원 포로(군주 포함 → 일반 포로처럼 등용 가능)
          YG.OFFICER_IDS.forEach(function (id) {
            const r = S.officers[id];
            if (r.status === 'faction' && r.lord === oldOwner && !dedup[id]) { dedup[id] = 1; captured.push(id); }
          });
        }
        captured.forEach(function (id) { const r = S.officers[id]; if (r.status !== 'player' && r.status !== 'absent' && r.status !== 'tavern') r.status = 'prisoner'; });
        YG.OFFICER_IDS.forEach(function (id) {
          const r = S.officers[id];
          if (r.status === 'captured' && r.capturedBy === oldOwner) { r.status = 'player'; r.capturedBy = null; B.freedAllies.push(id); }
        });
        S.gold += goldGain;
        C.addLog(S, cd.name + '을(를) 점령하였다! ' + YG.FACTIONS[oldOwner].name + '의 ' + cd.name + '이(가) ' + pfName + '의 손에 들어왔다.', 'good');
        title = '승리! ' + cd.name + ' 점령';
        text = '이제 ' + cd.name + '도 ' + pfName + '의 성이다.';
        if (destroyed) text += ' ' + YG.FACTIONS[oldOwner].name + '은(는) 이로써 멸망했다! 군주를 포함한 남은 장수들은 모두 포로가 되었다.';
        if (B.stage === 'siege') text += ' 적 본진을 함락한 뒤 공성전까지 돌파했다!';
        if (B.freedAllies.length) text += ' 사로잡혀 있던 ' + B.freedAllies.length + '명이 구출되었다!';
      } else if (B.kind === 'defense') {
        const cd = C.castleDef(B.castleId), F = YG.FACTIONS[B.enemyFaction];
        goldGain = 180 * YG.SIZES[cd.size].rank + 120; expBonus = 80;
        enemyUnits.forEach(function (u) { if (u.officerId && !dedup[u.officerId]) { dedup[u.officerId] = 1; captured.push(u.officerId); } });
        captured.forEach(function (id) { const r = S.officers[id]; if (r.status !== 'player' && r.status !== 'absent' && r.status !== 'tavern') r.status = 'prisoner'; });
        S.gold += goldGain;
        allyUnits.forEach(function (u) { if (u.rt && u.alive) { C.addExp(u.rt, expBonus); refreshAlly(u); } });
        if (S.pendingInvasion) S.pendingInvasion = null;
        C.addLog(S, cd.name + ' 수비전 승리! ' + F.name + '의 침공을 격퇴했다.', 'good');
        title = '승리! ' + cd.name + ' 수비';
        text = F.name + '의 침공을 물리쳤다. 수비 보너스(방어 +15%)가 빛났다!';
      } else {
        const req = B.request;
        S.requests = S.requests.filter(function (r) { return r.id !== B.requestId; });
        goldGain = req.gold; expBonus = req.exp;
        if (req.leaderId && S.officers[req.leaderId].status !== 'player' && S.officers[req.leaderId].status !== 'tavern') {
          const r = req.leaderId ? C.subjugateLeader(req.leaderId) : null;
          if (r && r.ok) tavernGuests.push({ id: req.leaderId, cost: r.cost });
        }
        captured = captured.filter(function (id) { return id !== req.leaderId; });
        captured.forEach(function (id) { const r = S.officers[id]; if (r.status !== 'player' && r.status !== 'absent' && r.status !== 'tavern') r.status = 'prisoner'; });
        YG.OFFICER_IDS.forEach(function (id) {
          const r = S.officers[id];
          if (r.status === 'captured' && r.capturedBy === req.type) { r.status = 'player'; r.capturedBy = null; B.freedAllies.push(id); }
        });
        S.gold += goldGain;
        allyUnits.forEach(function (u) { if (u.rt && u.alive) { C.addExp(u.rt, expBonus); refreshAlly(u); } });
        C.addLog(S, req.typeName + ' 토벌 완료! ' + (req.leaderId ? OFF[req.leaderId].name + '이(가) 주점에 나타났다. 금화로 등용할 수 있다.' : '두목을 격파했다.'), 'good');
        title = '승리! ' + req.typeName + ' 토벌';
        text = req.place + '의 적을 모두 물리쳤다.' + (req.leaderId ? ' 두목 ' + OFF[req.leaderId].name + '이(가) 주점에 나타났다!' : '');
      }
    } else if (result === 'retreat') {
      title = '퇴각'; text = '아군은 전장에서 물러났다.';
      C.addLog(S, B.title + '에서 퇴각했다.', 'info');
      if (B.kind === 'defense') {
        const cs = S.castles[B.castleId];
        cs.owner = B.enemyFaction;
        if (S.pendingInvasion) S.pendingInvasion = null;
        text += ' ' + C.castleDef(B.castleId).name + '이(가) ' + YG.FACTIONS[B.enemyFaction].name + '의 손에 넘어갔다…';
        C.addLog(S, C.castleDef(B.castleId).name + ' 수비에 실패해 적에게 빼앗겼다.', 'bad');
      }
    } else {
      title = '패배'; text = reason || '아군의 대장이 쓰러지거나 아군 본진을 빼앗겼다…';
      C.addLog(S, B.title + '에서 패했다.', 'bad');
      if (B.kind === 'defense') {
        const cs = S.castles[B.castleId];
        cs.owner = B.enemyFaction;
        if (S.pendingInvasion) S.pendingInvasion = null;
        text += ' ' + C.castleDef(B.castleId).name + '이(가) ' + YG.FACTIONS[B.enemyFaction].name + '의 손에 넘어갔다…';
        C.addLog(S, C.castleDef(B.castleId).name + ' 수비에 실패해 적에게 빼앗겼다.', 'bad');
      }
    }
    B.result = { result: result, title: title, text: text, gold: goldGain, captured: captured.slice(), tavernGuests: tavernGuests, allyUnits: allyUnits, stage: B.stage, successor: successor };
    C.sfx(result === 'win' ? 'victory' : 'defeat');
    renderBattle();
    await wait(400);
    showResultModal(B.result);
  }

  function prisonerButtons(id) {
    const S = C.state(), rt = S.officers[id];
    if (rt.status === 'player') return '<span class="cap-state">아군 합류!</span>';
    if (rt.status === 'dead') return '<span class="cap-state">처형됨</span>';
    if (rt.status === 'free') return '<span class="cap-state">석방됨</span>';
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
    let html = '<div class="res-head ' + res.result + '"><h2>' + C.esc(res.title) + '</h2><p>' + C.esc(res.text) + '</p></div>';
    if (res.result === 'win') html += '<div class="res-rewards"><div><span>획득 금화</span><b>+' + C.comma(res.gold) + '</b></div></div>';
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
        msg = r.ok ? (r.joined ? (r.name + '이(가) 귀순했다!') : (r.jailed ? r.name + ' 설득 실패 — 감옥에 수감했다 (매월 확률 상승 · 1년 후 해방/처형)' : r.name + '의 설득에 실패했다. 다음 달에 다시 시도하자.')) : r.why;
      } else if (b.dataset.free) {
        const r = C.freePrisoner(id, 'free');
        msg = (r.returned ? OFF[id].name + '을(를) 살려주어 본래 세력으로 돌아갔다.' : r.name + '을(를) 석방했다.');
      } else if (b.dataset.exec) {
        const r = C.freePrisoner(id, 'execute');
        msg = r.successor ? OFF[id].name + '을(를) 처형했다. ' + (r.factionName || '') + '의 새 군주는 ' + r.successorName + '!' : OFF[id].name + '을(를) 처형했다.';
        if (r.successor) showSuccessorModal(r, refreshRow);
        else { toast(msg); refreshRow(id); }
        C.sfx('click'); return;
      }
      toast(msg); C.sfx('click');
      refreshRow(id);
    };
  }
  // 군주 처형 → 후계자 승계 알림 모달
  function showSuccessorModal(res, after) {
    const S = C.state(), o = OFF[res.successor];
    const html = '<div class="res-head win"><h2>👑 새 군주 승계</h2><p>' + YG.FACTIONS[res.faction].name + '의 군주가 처형되어, 남은 장수 중 최고 책임자가 새 군주가 되었다.</p></div>' +
      '<div class="succ-box"><div class="succ-port">' + YGArt.portraitSVG(res.successor, o) + '</div><div><b>' + o.name + ' <small>' + o.han + '</small></b><small>새 군주 · ' + YG.FACTIONS[res.faction].name + '</small><p>' + C.esc(o.desc || '') + '</p></div></div>' +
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
    B = null;
    YG.UI.showScreen('map');
    YG.UI.renderMap();
  }
  Battle.cleanup = cleanupBattle;

  // ---------- 테스트/디버그 훅 ----------
  Battle.debug = {
    autoWin: function () {
      if (!B) return 'no battle';
      alive('enemy').forEach(function (u) { u.hp = 0; u.alive = false; });
      finishBattle('win');
      return 'auto win';
    },
    state: function () { return B; },
    attack: doAttack, strategy: doStrategy, duel: startDuel, endAllyPhase: endAllyPhase, selectUnit: selectUnit, computeReach: computeReach,
    tileClick: onTileClick, render: renderBattle, finishUnitTurn: finishUnitTurn, fitField: fitField, duelWinProb: duelWinProb,
    calcDamage: calcDamage, computeStratTiles: computeStratTiles, stratTargetsFromSelect: stratTargetsFromSelect, beginSiegeStage: beginSiegeStage,
    captureHQ: Battle.captureHQ, finishBattle: finishBattle, showResultModal: showResultModal, prisonerButtons: prisonerButtons
  };
})(window);
