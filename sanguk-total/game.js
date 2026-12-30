/* ============================================================
   《삼국 패권전 : 천하의 서막》 — 게임 본체
   전략(내정·외교·AI) · 영웅(성장·교유·의형제·장비·사건) · 출진·전투 연동
   ============================================================ */
(function () {
  'use strict';
  const D = window.ST_DATA;
  const BATTLE = window.ST_BATTLE;
  const AU = window.ST_AUDIO;
  const MAP = window.ST_MAP;
  const LS_KEY = 'sanguk_total_save_v1';

  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));
  const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
  const fmt = (n) => Math.round(n).toLocaleString('ko-KR');

  // 초기 인연(호감도) — 군주별
  const BONDS = {
    liubei: { guanyu: 84, zhangfei: 82, zhaoyun: 58, mizhu: 55, zhugeliang: 72, xushu: 52, pangtong: 42, machao: 44, huangzhong: 46, weiyan: 32, guanxing: 60, guanping: 62, jiangwei: 40, madai: 38, wangping: 35, masu: 34, fazheng: 36, guansuo: 50 },
    caocao: { xiahoudun: 78, xiahouyuan: 76, xuzhu: 72, guojia: 68, xunyu: 72, yuejin: 60, lidian: 58, yujin: 56, xunyou: 60, jiaxu: 50, chengyu: 55, caoren: 66, caohong: 62, zhangliao: 48, xuhuang: 50, dianwei: 70, simayi: 44 },
    sunquan: { zhouyu: 80, sunce: 82, taishici: 55, huanggai: 66, lingtong: 60, ganning: 54, luxun: 62, zhoutai: 64, chengpu: 60, handang: 56, panzhang: 52, zhangzhao: 68, zhugejin: 64, xusheng: 52, sunjian: 80, dingfeng: 50, lvmeng: 58 },
    lvbu: { chenggong: 52, gaoshun: 62, zhangliao: 42, houjin: 48, weixu: 46 },
    yuanshao: { yanliang: 64, wenchou: 62, shenpei: 60, tianfeng: 44, zhanghe: 46, gaolan: 52, guotu: 54 },
    default: {}
  };
  function initBond(heroId, oid) {
    const m = BONDS[heroId] || {};
    if (m[oid] != null) return m[oid];
    return 34;
  }

  const RULER_ITEMS = {
    liubei: ['shuanggu', 'dilu'],
    caocao: ['yitian', 'dilu'],
    sunquan: ['cixiong', 'dawang'],
    lvbu: ['fangtian', 'chitu'],
    yuanshao: ['cixiong', 'dawang']
  };
  const TITLE_LINE = {
    liubei: '인덕으로 천하를 얻는다. 관우·장비와 의형제의 맹세를 맺어라.',
    caocao: '지략과 결단의 패왕. 천하의 인재를 모아 중원을 통일하라.',
    sunquan: '장강의 영주. 주유와 함께 남방을 지키고 천하로 뻗어 나가라.',
    lvbu: '천하무쌍의 무장. 힘으로 모든 것을 짓밟아라.',
    yuanshao: '사세삼공의 명문. 하북의 병력을 이끌고 천하를 호령하라.'
  };

  let S = null; // 게임 상태
  let setupSel = { scenario: 's194', ruler: 'liubei' };
  let busyModal = false;
  let pendingBattle = null;
  let sortieDraft = null;

  // ---------- 시드 랜덤 ----------
  function srnd() {
    S.rngCount = (S.rngCount || 0) + 1;
    let a = (S.seed + S.rngCount * 2654435761) >>> 0;
    a = Math.imul(a ^ (a >>> 15), 2246822519); a = Math.imul(a ^ (a >>> 13), 3266489917);
    return ((a ^ (a >>> 16)) >>> 0) / 4294967296;
  }
  const rint = (a, b) => a + Math.floor(srnd() * (b - a + 1));

  // ---------- utils ----------
  function toast(text, cls) {
    const layer = $('#toast-layer'); if (!layer) return;
    const el = document.createElement('div'); el.className = 'toast ' + (cls || ''); el.textContent = text;
    layer.appendChild(el);
    setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 3300);
    while (layer.children.length > 4) layer.removeChild(layer.firstChild);
  }
  function floatNumAtClient(x, y, text, bad) {
    const layer = $('#toast-layer'); const wrap = $('#map-wrap'); if (!wrap) return;
    const r = wrap.getBoundingClientRect();
    const el = document.createElement('div'); el.className = 'float-num' + (bad ? ' bad' : ''); el.textContent = text;
    el.style.left = (x - r.left) + 'px'; el.style.top = (y - r.top) + 'px';
    wrap.appendChild(el); setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 1300);
  }
  function showScreen(id) {
    $$('.screen').forEach((s) => s.classList.toggle('active', s.id === id));
    if (id === 'scr-game') { setTimeout(() => MAP.refresh(), 30); }
    if (id === 'scr-battle') { setTimeout(() => BATTLE.resize(), 30); }
  }
  function sfx(n, v) { try { AU.sfx(n, v); } catch (e) {} }

  // ---------- modal ----------
  let currentModalClosable = true;
  function openModal(opt) {
    const layer = $('#modal-layer');
    currentModalClosable = opt.closable !== false;
    $('#modal-title').textContent = opt.title || '';
    const tag = $('#modal-tag'); if (opt.tag) { tag.hidden = false; tag.textContent = opt.tag; } else tag.hidden = true;
    $('#modal-body').innerHTML = opt.body || '';
    $('#modal-foot').innerHTML = opt.foot || '';
    $('#modal-x').style.display = currentModalClosable ? '' : 'none';
    layer.classList.add('show');
    busyModal = true;
    if (opt.onMount) opt.onMount($('#modal-body'), $('#modal-foot'));
  }
  function closeModal() {
    $('#modal-layer').classList.remove('show');
    busyModal = false;
  }
  function isModalOpen() { return $('#modal-layer').classList.contains('show'); }

  // ---------- sound UI ----------
  function updateSoundButtons() {
    const st = AU.state();
    const txt = st.status === 'on' ? '♪ 소리 켜짐' : (st.status === 'locked' ? '♪ 터치하여 소리 켜기' : '🔇 소리 꺼짐');
    const gb = $('#btn-sound'); if (gb) gb.textContent = st.status === 'on' ? '♪ 켜짐' : (st.status === 'locked' ? '♪ 대기' : '🔇 꺼짐');
    const tb = $('#btn-sound-title'); if (tb) tb.textContent = txt;
    const sb = $('#btn-sound-setup'); if (sb) sb.textContent = txt;
  }
  function toggleSound() { AU.toggleSound(); AU.unlock(); updateSoundButtons(); }

  // ---------- portrait helper ----------
  function ptHTML(key, cls, label) { return D.portraitHTML(key, cls || '', label || ''); }

  // ============================================================
  // TITLE & SETUP
  // ============================================================
  function boot() {
    MAP.initTitle($('#title-fx'));
    MAP.setStateGetter(() => S);
    MAP.initMap($('#map-canvas'), { onSelect: onMapSelect });
    BATTLE.init($('#battle-canvas'));
    AU.onChange(updateSoundButtons);
    AU.tryInitialPlay('title');
    // title buttons
    $('#btn-new').addEventListener('click', () => { sfx('click'); AU.unlock(); openSetup(); });
    $('#btn-continue').addEventListener('click', () => { sfx('click'); AU.unlock(); loadGame(); });
    $('#btn-setup-back').addEventListener('click', () => { sfx('click'); showScreen('scr-title'); AU.playBgm('title'); });
    $('#btn-start-game').addEventListener('click', () => { sfx('drum'); startNewGame(setupSel.scenario, setupSel.ruler); });
    const tb = $('#btn-sound-title'); if (tb) tb.addEventListener('click', (e) => { e.stopPropagation(); toggleSound(); });
    const sb = $('#btn-sound-setup'); if (sb) sb.addEventListener('click', (e) => { e.stopPropagation(); toggleSound(); });
    // topbar
    $('#btn-endturn').addEventListener('click', () => { if (S && !busyModal && !S.busy) { sfx('drum2', 0.8); endTurn(); } });
    $('#btn-save').addEventListener('click', () => { saveGame(); toast('천하를 기록했다 (저장 완료)', 'gold'); sfx('select'); });
    $('#btn-sound').addEventListener('click', toggleSound);
    $('#btn-to-title').addEventListener('click', openMenuModal);
    $$('#tabs .tab').forEach((t) => t.addEventListener('click', () => {
      if (!S) return; S.tab = t.dataset.tab; sfx('click', 0.6); renderSidebar();
      $$('#tabs .tab').forEach((x) => x.classList.toggle('active', x.dataset.tab === S.tab));
    }));
    $('#side-body').addEventListener('click', onSidebarClick);
    $('#modal-x').addEventListener('click', () => { if (currentModalClosable) { sfx('click', 0.6); closeModal(); } });
    $('#modal-layer').addEventListener('click', (e) => { if (e.target === $('#modal-layer') && currentModalClosable) closeModal(); });
    // battle buttons
    $('#b-speed').addEventListener('click', () => { BATTLE.setSpeed(); sfx('click', 0.6); });
    $('#b-pause').addEventListener('click', () => { BATTLE.togglePause(); sfx('click', 0.6); });
    $('#b-auto').addEventListener('click', () => { BATTLE.toggleAuto(); sfx('click', 0.6); });
    $('#b-duel').addEventListener('click', () => { if (BATTLE.tryDuel()) sfx('gong', 0.8); });
    $$('.cmd-btn.fm').forEach((b) => b.addEventListener('click', () => { BATTLE.setFormation(b.dataset.fm); }));
    updateContinueBtn();
    renderSetup();
    updateSoundButtons();
  }
  function updateContinueBtn() {
    let has = false;
    try { has = !!localStorage.getItem(LS_KEY); } catch (e) {}
    const btn = $('#btn-continue'); if (btn) btn.hidden = !has;
  }

  function openSetup() {
    renderSetup();
    showScreen('scr-setup');
    AU.playBgm('title');
  }
  function renderSetup() {
    const sc = setupSel.scenario;
    const scList = $('#scenario-list');
    scList.innerHTML = Object.values(D.SCENARIOS).map((s) =>
      `<button class="sc-card ${s.id === sc ? 'sel' : ''}" data-sc="${s.id}">
        <span class="sc-icon">${s.year}</span>
        <div class="sc-name">${s.name}</div>
        <div class="sc-desc">${s.desc}</div>
      </button>`).join('');
    const scenario = D.SCENARIOS[sc];
    const playable = scenario.playable;
    if (!playable.includes(setupSel.ruler)) setupSel.ruler = playable.includes('liubei') ? 'liubei' : playable[0];
    const diff = { liubei: '★★☆', caocao: '★☆☆', sunquan: '★★☆', lvbu: '★★★', yuanshao: '★★☆' };
    const rl = $('#ruler-list');
    rl.innerHTML = playable.map((fid) => {
      const f = D.FACTIONS[fid], r = D.OFFICERS[f.ruler];
      const finfo = scenario.factions[fid];
      const cityNames = finfo.cities.map((cid) => D.CITIES.find((c) => c.id === cid).name).join(' · ');
      const offCount = finfo.officers.length;
      return `<button class="ruler-card ${fid === setupSel.ruler ? 'sel' : ''}" data-ruler="${fid}">
        <div class="rc-pt">${ptHTML(r.p, '', r.name)}<span class="rc-fac" style="background:${f.color}">${f.short}</span><span class="rc-diff">${diff[fid] || '★☆☆'}</span></div>
        <div class="rc-info">
          <div class="rc-name">${r.name}</div>
          <div class="rc-title">${r.title}</div>
          <div class="rc-stats"><span>무력<b>${r.s[0]}</b></span><span>지력<b>${r.s[1]}</b></span><span>통솔<b>${r.s[2]}</b></span><span>매력<b>${r.s[3]}</b></span></div>
          <div class="rc-city">거점 <b>${cityNames}</b> · 장수 ${offCount}명 · 금 ${finfo.gold}</div>
        </div>
      </button>`;
    }).join('');
    scList.querySelectorAll('.sc-card').forEach((b) => b.addEventListener('click', () => { sfx('click', 0.7); setupSel.scenario = b.dataset.sc; renderSetup(); }));
    rl.querySelectorAll('.ruler-card').forEach((b) => b.addEventListener('click', () => { sfx('select', 0.7); setupSel.ruler = b.dataset.ruler; renderSetup(); }));
    const r = D.OFFICERS[D.FACTIONS[setupSel.ruler].ruler];
    const f = D.FACTIONS[setupSel.ruler];
    const finfo = scenario.factions[setupSel.ruler];
    $('#setup-summary').innerHTML = `<b>${scenario.name}</b> — 군주 <b style="color:${f.light}">${r.name} (${f.name})</b> · ${TITLE_LINE[setupSel.ruler] || ''}<br>` +
      `시작 거점 ${finfo.cities.map((cid) => D.CITIES.find((c) => c.id === cid).name).join(', ')} · 장수 ${finfo.officers.length}명 · 금화 ${fmt(finfo.gold)} · 군량 ${fmt(finfo.food)}`;
  }

  // ============================================================
  // NEW GAME
  // ============================================================
  function startNewGame(scenarioId, factionId) {
    const sc = D.SCENARIOS[scenarioId];
    const finfo = sc.factions[factionId];
    const heroId = D.FACTIONS[factionId].ruler;
    const st = {
      v: 1, scenario: scenarioId, faction: factionId, year: sc.year, month: sc.month, turn: 1,
      gold: finfo.gold, food: finfo.food, fame: 30,
      heroId,
      hero: { level: 1, exp: 0, items: (RULER_ITEMS[heroId] || ['shuanggu']).slice(), equip: {} },
      cities: {}, officers: {}, rel: {},
      selectedCity: finfo.cities[0], tab: 'city',
      flags: { eventQueue: ['petition'], usedEvents: [], lvbuLooted: false, tutorialTurns: 0 },
      seed: scenarioId === 's194' ? 20261230 : 20261231, rngCount: 0,
      stats: { battlesWon: 0, captured: 0, recruited: 0, prisoners: 0 },
      history: []
    };
    // 도시
    D.CITIES.forEach((c) => { st.cities[c.id] = { owner: null, troops: 1000, a: c.a, c: c.c, o: c.o, capital: false, governor: null }; });
    Object.keys(sc.factions).forEach((fid) => {
      const fi = sc.factions[fid];
      fi.cities.forEach((cid, idx) => {
        const tune = (sc.cityTune && sc.cityTune[cid]) || {};
        const cs = st.cities[cid];
        cs.owner = fid; cs.troops = tune.t || 2400;
        cs.a = tune.a != null ? tune.a : D.CITIES.find((c) => c.id === cid).a;
        cs.c = tune.c != null ? tune.c : D.CITIES.find((c) => c.id === cid).c;
        cs.o = tune.o != null ? tune.o : D.CITIES.find((c) => c.id === cid).o;
        cs.capital = idx === 0;
      });
    });
    // 장수
    Object.keys(sc.factions).forEach((fid) => {
      const fi = sc.factions[fid];
      fi.officers.forEach((oid, idx) => {
        const d = D.OFFICERS[oid];
        st.officers[oid] = {
          id: oid, faction: fid, city: null, alive: true,
          bond: fid === factionId ? initBond(heroId, oid) : 20, bonded: false, bondMonth: -1,
          level: 1, exp: 0, weapon: d.weapon || null, mount: d.mount || null
        };
      });
      // 배치: 수도→군주, 나머지 분배
      const offs = fi.officers.slice();
      fi.cities.forEach((cid, ci) => {
        const cs = st.cities[cid];
        const take = ci === 0 ? Math.min(offs.length, 4) : Math.ceil(offs.length / fi.cities.length);
        const chosen = offs.splice(0, ci === fi.cities.length - 1 ? offs.length : take);
        chosen.forEach((oid) => { if (!st.officers[oid].city) st.officers[oid].city = cid; });
        // 수도엔 군주
        if (ci === 0 && st.officers[fi.officers[0]]) st.officers[fi.officers[0]].city = cid;
      });
      // 빈 도시 보정
      fi.cities.forEach((cid) => {
        const cs = st.cities[cid];
        const govId = fi.officers.find((oid) => st.officers[oid].city === cid) || fi.officers[0];
        if (st.officers[govId] && st.officers[govId].city !== cid) st.officers[govId].city = cid;
        cs.governor = govId;
      });
    });
    // 재야
    (sc.free || []).forEach((f) => {
      st.officers[f.id] = {
        id: f.id, faction: 'free', city: f.city, alive: true,
        bond: 0, bonded: false, bondMonth: -1, level: 1, exp: 0, weapon: D.OFFICERS[f.id].weapon || null, mount: D.OFFICERS[f.id].mount || null
      };
    });
    // 관계
    const facIds = Object.keys(sc.factions);
    facIds.forEach((a) => { st.rel[a] = {}; facIds.forEach((b) => { st.rel[a][b] = a === b ? 'self' : 'neutral'; }); });
    function setWar(a, b) { if (st.rel[a] && st.rel[a][b] != null && a !== b) { st.rel[a][b] = 'war'; st.rel[b][a] = 'war'; } }
    if (scenarioId === 's194') { setWar('caocao', 'lvbu'); setWar('liubiao', 'sunquan'); }
    else { setWar('caocao', 'liubei'); setWar('caocao', 'sunquan'); setWar('caocao', 'liubiao'); setWar('caocao', 'zhanglu'); }
    // 영웅 장비
    const items = st.hero.items;
    if (items.includes('shuanggu')) st.hero.equip.weapon = 'shuanggu';
    if (items.includes('yitian')) st.hero.equip.weapon = 'yitian';
    if (items.includes('cixiong')) st.hero.equip.weapon = 'cixiong';
    if (items.includes('fangtian')) st.hero.equip.weapon = 'fangtian';
    if (items.includes('dilu')) st.hero.equip.mount = 'dilu';
    if (items.includes('dawang')) st.hero.equip.mount = 'dawang';
    if (items.includes('chitu')) st.hero.equip.mount = 'chitu';
    // 시작 재야가 아군 도시에 있으면 recruit 가능
    S = st;
    enterGame(true);
  }

  function enterGame(isNew) {
    showScreen('scr-game');
    if (S.tab == null) S.tab = 'city';
    $$('#tabs .tab').forEach((x) => x.classList.toggle('active', x.dataset.tab === S.tab));
    renderAll();
    AU.playBgm('map');
    if (isNew) {
      saveGame();
      const fac = D.FACTIONS[S.faction];
      const city = D.CITIES.find((c) => c.id === S.selectedCity);
      setTimeout(() => toast(`${S.year}년 ${S.month}월 — ${fac.name}, ${city.name}에서 천하에 나서다`, 'gold'), 350);
    }
  }

  // ============================================================
  // TOPBAR / SIDEBAR
  // ============================================================
  function myCities() { return Object.keys(S.cities).filter((id) => S.cities[id].owner === S.faction); }
  function citiesOf(fid) { return Object.keys(S.cities).filter((id) => S.cities[id].owner === fid); }
  function totalTroopsOf(fid) { return citiesOf(fid).reduce((a, id) => a + S.cities[id].troops, 0); }
  function avgOrder() { const m = myCities(); if (!m.length) return 0; return Math.round(m.reduce((a, id) => a + S.cities[id].o, 0) / m.length); }
  function officersOf(fid) { return Object.keys(S.officers).filter((id) => S.officers[id].faction === fid && S.officers[id].alive); }
  function officersAt(cid, fid) { return Object.keys(S.officers).filter((id) => { const o = S.officers[id]; return o.alive && o.city === cid && (fid ? o.faction === fid : true); }); }
  function seasonOf(month) { return D.SEASONS.find((s) => month >= s.from && month <= s.to) || D.SEASONS[0]; }
  function bondTierOf(bond) { let t = 0; D.BOND_TIERS.forEach((x, i) => { if (bond >= x.min) t = i; }); return t; }

  function renderAll() {
    if (!S) return;
    renderTopbar(); renderSidebar();
  }
  function renderTopbar() {
    if (!S) return;
    const fac = D.FACTIONS[S.faction];
    const heroData = D.OFFICERS[S.heroId];
    const crest = $('#tb-crest'); crest.textContent = fac.emblem; crest.style.background = `linear-gradient(160deg, ${fac.color}, ${fac.dark})`;
    $('#tb-ruler-name').textContent = heroData.name;
    $('#tb-faction-name').textContent = fac.name;
    $('#res-gold').textContent = fmt(S.gold);
    $('#res-food').textContent = fmt(S.food);
    $('#res-troops').textContent = fmt(totalTroopsOf(S.faction));
    $('#res-order').textContent = avgOrder();
    $('#res-fame').textContent = fmt(S.fame);
    $('#tb-date').textContent = `${S.year}년 ${S.month}월`;
    $('#tb-season').textContent = seasonOf(S.month).icon;
    const et = $('#btn-endturn');
    et.classList.toggle('ready', S.turn <= 2);
  }
  function renderSidebar() {
    if (!S) return;
    $$('#tabs .tab').forEach((x) => x.classList.toggle('active', x.dataset.tab === S.tab));
    const body = $('#side-body');
    if (S.tab === 'city') body.innerHTML = cityPanelHTML();
    else if (S.tab === 'officers') body.innerHTML = officersPanelHTML();
    else body.innerHTML = diplomacyPanelHTML();
    body.scrollTop = 0;
  }

  // ---------- CITY PANEL ----------
  function cityPanelHTML() {
    const cid = S.selectedCity;
    const c = D.CITIES.find((x) => x.id === cid);
    const cs = S.cities[cid];
    const fac = D.FACTIONS[cs.owner];
    const mine = cs.owner === S.faction;
    const govId = cs.governor && S.officers[cs.governor] && S.officers[cs.governor].faction === cs.owner ? cs.governor : null;
    const gov = govId ? D.OFFICERS[govId] : null;
    const freeHere = S.officers && Object.keys(S.officers).filter((id) => S.officers[id].faction === 'free' && S.officers[id].city === cid && S.officers[id].alive);
    const neighbors = D.CITY_NEIGHBORS[cid].map((nid) => ({ c: D.CITIES.find((x) => x.id === nid), cs: S.cities[nid], nid }));
    const enemyAdj = neighbors.filter((n) => n.cs.owner !== cs.owner && (S.rel[cs.owner] || {})[n.cs.owner] !== 'ally');
    const troopPct = clamp(cs.troops / c.maxT * 100, 0, 100);
    let h = '';
    h += `<div class="city-head">
      <div class="city-emblem" style="background:linear-gradient(160deg, ${fac.color}, ${fac.dark})">${fac.emblem}</div>
      <div class="city-title"><div class="ct-name">${c.name} <span style="font-size:13px;color:var(--muted);font-family:var(--sans);font-weight:400">${c.hanzi}</span></div>
      <div class="ct-sub"><span class="chip owner" style="background:${fac.color}">${fac.name}</span><span>${c.terrain}</span>${cs.capital ? '<span class="chip" style="color:#ffe08a;border-color:#b98a32">수도</span>' : ''}${mine ? '' : '<span class="chip" style="color:#ff9c86;border-color:#8c3a2a">적 거점</span>'}</div></div>
    </div>`;
    if (gov) h += `<div class="city-gov">${ptHTML(gov.p, '', gov.name)}<div class="cg-txt">성주 · <b>${gov.name}</b> <span style="color:var(--gold)">${gov.title}</span><br>무력 ${gov.s[0]} · 지력 ${gov.s[1]} · 통솔 ${gov.s[2]}</div></div>`;
    h += `<div class="stat-row stat-a"><span class="st-lbl">🌾 농업</span><span class="st-bar"><i style="width:${cs.a}%"></i></span><span class="st-val">${cs.a}<small> /100</small></span></div>`;
    h += `<div class="stat-row stat-c"><span class="st-lbl">💰 상업</span><span class="st-bar"><i style="width:${cs.c}%"></i></span><span class="st-val">${cs.c}<small> /100</small></span></div>`;
    h += `<div class="stat-row stat-o"><span class="st-lbl">❤ 치안</span><span class="st-bar"><i style="width:${cs.o}%"></i></span><span class="st-val">${cs.o}<small> /100</small></span></div>`;
    h += `<div class="stat-row stat-t"><span class="st-lbl">⚔ 병력</span><span class="st-bar"><i style="width:${troopPct}%"></i></span><span class="st-val">${fmt(cs.troops)}<small> /${fmt(c.maxT)}</small></span></div>`;
    if (mine) {
      h += `<div class="act-grid">`;
      h += actBtn('agri', '🌾', '농업 개발', '금화 100 · 농업 +5~8', S.gold < 100 || cs.a >= 100);
      h += actBtn('comm', '💰', '상업 개발', '금화 100 · 상업 +5~8', S.gold < 100 || cs.c >= 100);
      h += actBtn('order', '❤', '치안 강화', '금화 80 · 치안 +6~9', S.gold < 80 || cs.o >= 100);
      h += actBtn('draft', '⚔', '징병', '금 120·식 150 · 병력 +700', S.gold < 120 || S.food < 150 || cs.troops >= c.maxT - 20);
      h += actBtn('recruit', '📜', `재야 등용 (${freeHere.length})`, freeHere.length ? '금화 80 · 인재를 부른다' : '이 거점에 재야 없음', freeHere.length === 0 || S.gold < 80);
      h += `<button class="act wide ${enemyAdj.length ? 'war' : ''}" data-act="sortie" ${enemyAdj.length === 0 || cs.troops < 350 ? 'disabled' : ''}>
        <div><div class="a-name">⚔ 출진</div><div class="a-cost">${enemyAdj.length ? '인접 적: ' + enemyAdj.map((n) => n.c.name).join(' · ') : (cs.troops < 350 ? '병력 부족' : '인접한 적 거점 없음')}</div></div><span class="a-ico">🚩</span></button>`;
      h += `</div>`;
      h += `<div class="city-foot">월 수입 예상 — 금화 +${fmt(calcIncome().gold)}, 군량 ${calcIncome().food >= 0 ? '+' : ''}${fmt(calcIncome().food)} · 이달 교유하지 않은 장수는 <b>장수</b> 탭에서 담소·주연·수련할 수 있다.</div>`;
    } else {
      h += `<div class="guide-box">이곳은 <b>${fac.name}</b>의 거점. 아군 거점을 선택하면 내정과 출진을 펼칠 수 있습니다.<br>인접 거점: ${neighbors.map((n) => `${n.c.name}(${D.FACTIONS[n.cs.owner] ? D.FACTIONS[n.cs.owner].short : '?'})`).join(' · ')}</div>`;
    }
    return h;
  }
  function actBtn(act, ico, name, cost, disabled) {
    return `<button class="act" data-act="${act}" ${disabled ? 'disabled' : ''}><span class="a-ico">${ico}</span><span class="a-name">${name}</span><span class="a-cost">${cost}</span></button>`;
  }

  // ---------- OFFICERS PANEL ----------
  function heroStats() {
    const base = D.OFFICERS[S.heroId].s.slice();
    const lv = S.hero.level - 1;
    let wuli = base[0] + lv * 2, zhili = base[1] + lv, tongsu = base[2] + lv * 2, meili = base[3];
    const eq = S.hero.equip;
    ['weapon', 'mount', 'book'].forEach((sl) => {
      const it = eq[sl] && D.ITEMS[eq[sl]]; if (!it) return;
      if (it.atk) wuli += Math.round(it.atk * 0.5);
      if (it.zhi) zhili += it.zhi;
      if (it.meili) meili += it.meili;
    });
    return { wuli: Math.round(wuli), zhili: Math.round(zhili), tongsu: Math.round(tongsu), meili: Math.round(meili) };
  }
  function officersPanelHTML() {
    const hero = D.OFFICERS[S.heroId];
    const hs = heroStats();
    const need = 60 + (S.hero.level - 1) * 60;
    const eq = S.hero.equip;
    let h = `<div class="hero-card">${ptHTML(hero.p, '', hero.name)}
      <div class="hero-main">
        <div class="hero-name"><b>${hero.name}</b><span>${hero.title}</span><em>Lv.${S.hero.level}</em></div>
        <div class="exp-bar"><i style="width:${clamp(S.hero.exp / need * 100, 0, 100)}%"></i></div>
        <div class="hero-stats"><div>무력<b>${hs.wuli}</b></div><div>지력<b>${hs.zhili}</b></div><div>통솔<b>${hs.tongsu}</b></div><div>매력<b>${hs.meili}</b></div></div>
        <div class="equip-row">
          <span class="equip-chip"><small>무기</small>${eq.weapon ? D.ITEMS[eq.weapon].name : '없음'}</span>
          <span class="equip-chip"><small>명마</small>${eq.mount ? D.ITEMS[eq.mount].name : '없음'}</span>
          <span class="equip-chip"><small>보물</small>${eq.book ? D.ITEMS[eq.book].name : '없음'}</span>
          <button class="bond-btn" data-act="equip-open">장비 교체</button>
        </div>
      </div></div>`;
    const offs = officersOf(S.faction).filter((id) => id !== S.heroId);
    offs.sort((a, b) => (S.officers[b].bond - S.officers[a].bond) || (D.OFFICERS[b].s[0] - D.OFFICERS[a].s[0]));
    h += `<div class="sec-h"><span>휘하 장수 ${offs.length}명</span><small>호감도 90 → 의형제 (합동 전투 버프)</small></div>`;
    offs.forEach((id) => {
      const o = S.officers[id], d = D.OFFICERS[id], t = D.TYPES[d.t];
      const tier = bondTierOf(o.bond);
      const tierInfo = D.BOND_TIERS[tier];
      const canBond = o.bondMonth !== S.turn;
      const bonded = o.bonded || tier >= 3;
      h += `<div class="off-row">${ptHTML(d.p, '', d.name)}
        <div class="off-main">
          <div class="off-top"><b>${d.name}</b><span class="tbadge" style="color:${t.color};border-color:${t.color}">${t.icon} ${t.name}</span><span style="font-size:10px;color:var(--gold)">${d.title}</span><span class="lv">${S.cities[o.city] ? D.CITIES.find((c) => c.id === o.city).name : ''} · Lv.${o.level || 1}</span></div>
          <div class="off-stats"><span>무<b>${d.s[0]}</b></span><span>지<b>${d.s[1]}</b></span><span>통<b>${d.s[2]}</b></span><span>매<b>${d.s[3]}</b></span></div>
          <div class="bond-line"><span class="bond-tier" style="color:${tierInfo.color}">${tierInfo.name}</span><span class="bond-bar"><i style="width:${clamp(o.bond, 0, 100)}%;background:${tierInfo.color}"></i></span><span style="color:var(--muted)">${o.bond}</span></div>
          ${bonded ? `<div class="bond-acts"><span class="bonded-tag">🤝 의형제 · 합동 전투 공격 +15% · 사기 회복</span></div>`
            : (canBond ? `<div class="bond-acts">
                <button class="bond-btn" data-act="bond" data-kind="talk" data-off="${id}">💬 담소 (+5~8)</button>
                <button class="bond-btn" data-act="bond" data-kind="feast" data-off="${id}" ${S.gold < 60 ? 'disabled' : ''}>🍶 주연 (금 60 · +13~17)</button>
                <button class="bond-btn" data-act="bond" data-kind="train" data-off="${id}">⚔ 수련 (+4~6 · 경험)</button>
              </div>` : `<div class="bond-done">이번 달 교유 완료 — 다음 달에 다시</div>`)}
        </div></div>`;
    });
    h += `<div class="guide-box">장수와 <b>교유</b>해 호감도를 쌓으세요. <b>지인(30) → 친우(60) → 의형제(90)</b>로 승격하면 그 장수가 출전할 때 <b>합동 전투 버프(공격 +15%, 사기 회복)</b>를 받습니다.</div>`;
    return h;
  }

  // ---------- DIPLOMACY PANEL ----------
  function diplomacyPanelHTML() {
    const facs = Object.keys(S.rel[S.faction] || {}).filter((fid) => fid !== S.faction && citiesOf(fid).length > 0);
    facs.sort((a, b) => citiesOf(b).length - citiesOf(a).length);
    let h = `<div class="sec-h"><span>천하 세력</span><small>명성 ${S.fame} · 금화 ${fmt(S.gold)}</small></div>`;
    facs.forEach((fid) => {
      const f = D.FACTIONS[fid], r = D.OFFICERS[f.ruler];
      const rel = S.rel[S.faction][fid] || 'neutral';
      const cities = citiesOf(fid).length, tr = totalTroopsOf(fid);
      const relTxt = rel === 'ally' ? '동맹' : (rel === 'war' ? '교전' : '중립');
      h += `<div class="dip-row">${ptHTML(r.p, '', r.name)}
        <div class="dip-main">
          <div class="dip-name"><span style="color:${f.light}">${f.name}</span><span class="rel-chip rel-${rel}">${relTxt}</span></div>
          <div class="dip-meta">군주 ${r.name} · 거점 ${cities}곳 · 병력 ${fmt(tr)}</div>
        </div>
        <div class="dip-acts">
          ${rel === 'neutral' ? `<button class="bond-btn" data-act="dip-ally" data-fid="${fid}" ${S.gold < 200 ? 'disabled' : ''}>🤝 동맹 (금 200)</button><button class="bond-btn" data-act="dip-war" data-fid="${fid}" style="color:#ffab95;border-color:#a34a3a">⚔ 선전포고</button>` : ''}
          ${rel === 'ally' ? `<button class="bond-btn" data-act="dip-war" data-fid="${fid}" style="color:#ffab95;border-color:#a34a3a">동맹 파기</button>` : ''}
          ${rel === 'war' ? `<button class="bond-btn" data-act="dip-peace" data-fid="${fid}" ${S.gold < 300 ? 'disabled' : ''}>🕊 휴전 제안 (금 300)</button>` : ''}
        </div></div>`;
    });
    h += `<div class="guide-box">출진하면 대상 세력과 자동으로 <b>교전</b> 상태가 됩니다. <b>동맹</b>을 맺은 세력의 거점은 공격할 수 없고, 교전 중인 세력은 다음 달에 아군 거점을 노릴 수 있습니다.</div>`;
    return h;
  }

  // ============================================================
  // SIDEBAR ACTIONS
  // ============================================================
  function onSidebarClick(ev) {
    const btn = ev.target.closest('[data-act]'); if (!btn || btn.disabled) return;
    const act = btn.dataset.act; const cid = S.selectedCity;
    if (act === 'agri' || act === 'comm' || act === 'order') doDevelop(act, cid);
    else if (act === 'draft') doDraft(cid);
    else if (act === 'recruit') openRecruitModal(cid);
    else if (act === 'sortie') openSortieModal(cid);
    else if (act === 'bond') doBond(btn.dataset.off, btn.dataset.kind);
    else if (act === 'equip-open') openEquipModal();
    else if (act === 'dip-ally') doDiplomacy('ally', btn.dataset.fid);
    else if (act === 'dip-war') doDiplomacy('war', btn.dataset.fid);
    else if (act === 'dip-peace') doDiplomacy('peace', btn.dataset.fid);
  }
  function floatAtCity(cid, text, bad) {
    const p = MAP.cityClientPos(cid);
    floatNumAtClient(p.x, p.y - 26, text, bad);
  }
  function addHeroExp(n) {
    S.hero.exp += n;
    let need = 60 + (S.hero.level - 1) * 60;
    while (S.hero.exp >= need) { S.hero.exp -= need; S.hero.level++; need = 60 + (S.hero.level - 1) * 60; toast(`★ 레벨 업! ${D.OFFICERS[S.heroId].name} Lv.${S.hero.level}`, 'gold'); sfx('victory', 0.5); }
  }
  function addOffExp(id, n) {
    const o = S.officers[id]; if (!o) return;
    o.exp = (o.exp || 0) + n;
    while (o.exp >= 80) { o.exp -= 80; o.level = (o.level || 1) + 1; }
  }
  function doDevelop(kind, cid) {
    const cs = S.cities[cid], c = D.CITIES.find((x) => x.id === cid);
    if (cs.owner !== S.faction) return;
    const cost = kind === 'order' ? 80 : 100;
    if (S.gold < cost) { toast('금화가 부족하다', 'bad'); sfx('fail'); return; }
    if (kind === 'agri') { if (cs.a >= 100) return; const add = 5 + rint(0, 3); cs.a = Math.min(100, cs.a + add); floatAtCity(cid, `농업 +${add}`); toast(`${c.name} 농업 +${add} — 곳간이 차오른다`, 'good'); sfx('coin'); }
    else if (kind === 'comm') { if (cs.c >= 100) return; const add = 5 + rint(0, 3); cs.c = Math.min(100, cs.c + add); floatAtCity(cid, `상업 +${add}`); toast(`${c.name} 상업 +${add} — 시장이 활기를 띤다`, 'good'); sfx('coin'); }
    else { if (cs.o >= 100) return; const add = 6 + rint(0, 3); cs.o = Math.min(100, cs.o + add); floatAtCity(cid, `치안 +${add}`); toast(`${c.name} 치안 +${add} — 백성들의 마음이 돌아온다`, 'good'); sfx('select'); }
    S.gold -= cost; S.fame += 1; addHeroExp(12);
    renderAll(); saveGame();
  }
  function doDraft(cid) {
    const cs = S.cities[cid], c = D.CITIES.find((x) => x.id === cid);
    if (cs.owner !== S.faction) return;
    if (S.gold < 120 || S.food < 150) { toast('금화·군량이 부족하다', 'bad'); sfx('fail'); return; }
    if (cs.troops >= c.maxT - 20) { toast('이미 병력이 가득 찼다', 'bad'); return; }
    const add = Math.min(700, c.maxT - cs.troops);
    S.gold -= 120; S.food -= 150; cs.troops += add; cs.o = Math.max(0, cs.o - 3);
    floatAtCity(cid, `병력 +${add}`); toast(`${c.name} 징병 — 병력 +${add}`, 'good'); sfx('drum', 0.8);
    renderAll(); saveGame();
  }
  function doBond(oid, kind) {
    const o = S.officers[oid], d = D.OFFICERS[oid];
    if (!o || o.faction !== S.faction || o.bondMonth === S.turn) return;
    if (o.bonded) return;
    let add = 0, cost = 0;
    if (kind === 'talk') add = 5 + rint(0, 3);
    else if (kind === 'feast') { if (S.gold < 60) { toast('금화가 부족하다', 'bad'); return; } cost = 60; add = 13 + rint(0, 4); }
    else { add = 4 + rint(0, 2); addHeroExp(14); addOffExp(oid, 20); }
    if (cost) S.gold -= cost;
    const oldTier = bondTierOf(o.bond);
    o.bond = Math.min(100, o.bond + add);
    o.bondMonth = S.turn;
    addHeroExp(6);
    const newTier = bondTierOf(o.bond);
    floatAtCity(S.selectedCity, `♥ ${d.name} +${add}`, false);
    if (kind === 'talk') sfx('select', 0.7); else if (kind === 'feast') sfx('coin', 0.8); else sfx('clash', 0.4);
    toast(`${d.name}와(과) ${kind === 'talk' ? '담소' : (kind === 'feast' ? '주연' : '수련')} — 호감도 +${add} (${o.bond})`, 'good');
    if (newTier >= 3 && !o.bonded) {
      o.bonded = true;
      renderAll(); saveGame();
      openBondScene(oid);
      return;
    } else if (newTier > oldTier) {
      toast(`★ ${d.name}와(과) ${D.BOND_TIERS[newTier].name}이 되었다!`, 'gold');
      sfx('bond', 0.6);
    }
    renderAll(); saveGame();
  }
  function openBondScene(oid) {
    const hero = D.OFFICERS[S.heroId], d = D.OFFICERS[oid];
    const body = `<div class="bond-scene">
      <div class="bond-title">의 형 제 결 성</div>
      <div class="bond-pts">${ptHTML(hero.p, '', hero.name)}<div class="bp-vs">結</div>${ptHTML(d.p, '', d.name)}</div>
      <div class="bond-text">“${hero.name} · ${d.name} — 오늘 하늘에 맹세한다.<br>같은 날에 태어나지 못했으나, 같은 날에 죽으리니<br>천하가 우리의 뜻을 기억하리라.”</div>
      <div class="bond-buff">🤝 합동 전투 — ${d.name} 부대 공격 +15% · 아군 사기 회복</div>
    </div>`;
    openModal({
      title: '🤝 의형제', tag: '인연 결성', body, closable: true,
      foot: `<button class="btn btn-gold" id="btn-bond-ok">천지에 맹세한다</button>`,
      onMount: () => {
        $('#btn-bond-ok').addEventListener('click', () => { sfx('bond', 1); sfx('drum2', 0.6); closeModal(); toast(`${d.name}와(과) 의형제를 맺었다! 합동 전투 버프 획득`, 'gold'); });
      }
    });
    sfx('gong', 0.7); sfx('bond', 0.8);
  }
  function openEquipModal() {
    const slots = [['weapon', '무기'], ['mount', '명마'], ['book', '보물']];
    let body = '';
    slots.forEach(([slot, label]) => {
      const list = S.hero.items.filter((id) => D.ITEMS[id].slot === slot);
      body += `<div class="sec-h"><span>${label}</span><small>${S.hero.equip[slot] ? '장착: ' + D.ITEMS[S.hero.equip[slot]].name : '없음'}</small></div>`;
      if (!list.length) body += `<div class="guide-box">보유한 ${label} 아이템이 없다.</div>`;
      list.forEach((id) => {
        const it = D.ITEMS[id]; const eqd = S.hero.equip[slot] === id;
        body += `<div class="item-row"><div class="it-ico">${it.icon}</div><div class="it-main"><b>${it.name}</b><small>${it.desc}</small></div>
          <button class="bond-btn" data-act="equip" data-item="${id}" style="${eqd ? 'color:#ffe08a;border-color:#d9b25f' : ''}">${eqd ? '장착 중 · 해제' : '장착'}</button></div>`;
      });
    });
    openModal({
      title: '장비 교체', tag: '주인공', body, closable: true,
      foot: `<button class="btn btn-gold" id="btn-equip-close">완료</button>`,
      onMount: (b) => {
        b.addEventListener('click', (ev) => {
          const btn = ev.target.closest('[data-act="equip"]'); if (!btn) return;
          const id = btn.dataset.item, it = D.ITEMS[id];
          if (S.hero.equip[it.slot] === id) S.hero.equip[it.slot] = null; else S.hero.equip[it.slot] = id;
          sfx('coin', 0.7);
          closeModal(); renderAll(); saveGame(); openEquipModal();
        });
        $('#btn-equip-close').addEventListener('click', () => { closeModal(); renderAll(); });
      }
    });
  }
  function doDiplomacy(kind, fid) {
    const f = D.FACTIONS[fid];
    if (kind === 'war') {
      if (S.rel[S.faction][fid] === 'war') return;
      S.rel[S.faction][fid] = 'war'; S.rel[fid][S.faction] = 'war';
      toast(`${f.name}에 선전포고! 교전 상태가 되었다`, 'bad'); sfx('horn', 0.8);
    } else if (kind === 'ally') {
      if (S.gold < 200) return;
      S.gold -= 200;
      const heroM = D.OFFICERS[S.heroId].s[3];
      const powerRatio = totalTroopsOf(S.faction) / Math.max(1, totalTroopsOf(fid));
      const chance = clamp(Math.round(32 + S.fame * 0.4 + heroM * 0.2 - powerRatio * 14), 15, 90);
      if (srnd() * 100 < chance) {
        S.rel[S.faction][fid] = 'ally'; S.rel[fid][S.faction] = 'ally';
        toast(`${f.name}와(과) 동맹을 맺었다!`, 'good'); sfx('bond', 0.8);
      } else {
        toast(`${f.name}가 동맹 제안을 거절했다 (성공률 ${chance}%)`, 'bad'); sfx('fail');
      }
    } else if (kind === 'peace') {
      if (S.gold < 300) return;
      S.gold -= 300;
      const chance = clamp(Math.round(38 + S.fame * 0.35 - totalTroopsOf(S.faction) / Math.max(1, totalTroopsOf(fid)) * 10), 15, 88);
      if (srnd() * 100 < chance) {
        S.rel[S.faction][fid] = 'neutral'; S.rel[fid][S.faction] = 'neutral';
        toast(`${f.name}와(과) 휴전했다`, 'good'); sfx('bond', 0.7);
      } else { toast(`${f.name}가 휴전을 거절했다 (성공률 ${chance}%)`, 'bad'); sfx('fail'); }
    }
    renderAll(); saveGame();
  }

  // ============================================================
  // RECRUIT MODAL
  // ============================================================
  function recruitChance(oid) {
    const d = D.OFFICERS[oid], heroM = heroStats().meili;
    return clamp(Math.round(45 + heroM * 0.35 + S.fame * 0.25 - (d.s[0] + d.s[1]) * 0.12), 20, 92);
  }
  function openRecruitModal(cid) {
    const c = D.CITIES.find((x) => x.id === cid);
    const freeHere = Object.keys(S.officers).filter((id) => S.officers[id].faction === 'free' && S.officers[id].city === cid && S.officers[id].alive);
    if (!freeHere.length) { toast('이 거점에 재야 인재가 없다', 'bad'); return; }
    const render = () => {
      let body = `<div class="guide-box" style="margin-top:0">${c.name}에 은거 중인 재야 인재 — 한 번 등용에 <b>금화 80</b>이 들며, 실패하면 금화만 사라진다.</div>`;
      freeHere.forEach((id) => {
        const o = S.officers[id], d = D.OFFICERS[id], t = D.TYPES[d.t];
        if (o.faction !== 'free' || o.city !== cid) return;
        const ch = recruitChance(id);
        body += `<div class="recruit-row">${ptHTML(d.p, '', d.name)}<div class="recruit-main"><b>${d.name}</b> <span style="font-size:11px;color:${t.color}">${t.icon}${t.name}</span> <small>${d.title} · 무 ${d.s[0]} 지 ${d.s[1]} 통 ${d.s[2]} 매 ${d.s[3]}</small></div>
          <span class="recruit-chance">${ch}%</span><button class="btn btn-gold btn-sm" data-recruit="${id}" ${S.gold < 80 ? 'disabled' : ''}>등용</button></div>`;
      });
      openModal({
        title: `재야 등용 — ${c.name}`, tag: '인재', body, closable: true,
        foot: `<button class="btn btn-dark" id="btn-recruit-close">닫기</button>`,
        onMount: (b) => {
          b.addEventListener('click', (ev) => {
            const btn = ev.target.closest('[data-recruit]'); if (!btn) return;
            const id = btn.dataset.recruit; const o = S.officers[id], d = D.OFFICERS[id];
            if (S.gold < 80) { toast('금화가 부족하다', 'bad'); return; }
            S.gold -= 80;
            const ch = recruitChance(id);
            if (srnd() * 100 < ch) {
              o.faction = S.faction; o.city = cid; o.bond = initBond(S.heroId, id); o.bondMonth = -1; o.bonded = false;
              S.stats.recruited++; S.fame += 3; addHeroExp(20);
              sfx('bond', 0.8);
              toast(`★ ${d.name}을(를) 얻었다! ${D.FACTIONS[S.faction].name}의 전력이 되었다`, 'gold');
            } else {
              sfx('fail');
              toast(`${d.name}의 마음을 얻지 못했다 (성공률 ${ch}%)`, 'bad');
            }
            renderAll(); saveGame();
            if (Object.keys(S.officers).some((x) => S.officers[x].faction === 'free' && S.officers[x].city === cid)) render(); else { closeModal(); }
          });
          $('#btn-recruit-close').addEventListener('click', () => closeModal());
        }
      });
    };
    render();
  }

  // ============================================================
  // SORTIE MODAL
  // ============================================================
  function defaultSquadPick(cid) {
    const offs = officersAt(cid, S.faction);
    const sorted = offs.slice().sort((a, b) => D.OFFICERS[b].s[0] - D.OFFICERS[a].s[0]);
    let pick = sorted.slice(0, Math.min(4, sorted.length));
    // 아처가 없으면 최저 무력 1명과 교체해 병종 다양성 확보
    if (!pick.some((id) => D.OFFICERS[id].t === 'A')) {
      const archer = sorted.find((id) => D.OFFICERS[id].t === 'A');
      if (archer && pick.length === 4) pick[3] = archer;
    }
    return pick;
  }
  function openSortieModal(cid) {
    cid = cid || S.selectedCity;
    const cs = S.cities[cid];
    if (cs.owner !== S.faction) { toast('적 거점에서는 출진할 수 없다', 'bad'); return; }
    const srcCity = D.CITIES.find((c) => c.id === cid);
    const targets = D.CITY_NEIGHBORS[cid].map((nid) => ({ id: nid, c: D.CITIES.find((c) => c.id === nid), cs: S.cities[nid] }))
      .filter((t) => t.cs.owner !== S.faction && (S.rel[S.faction][t.cs.owner] || 'neutral') !== 'ally');
    if (!targets.length) { toast('인접한 공격 대상 거점이 없다', 'bad'); return; }
    if (cs.troops < 350) { toast('출진할 병력이 부족하다', 'bad'); return; }
    const weakest = targets.slice().sort((a, b) => a.cs.troops - b.cs.troops)[0];
    sortieDraft = {
      src: cid,
      target: weakest.id,
      picked: defaultSquadPick(cid),
      pct: 90
    };
    renderSortieModal();
  }
  function renderSortieModal() {
    const d = sortieDraft; if (!d) return;
    const srcCity = D.CITIES.find((c) => c.id === d.src), srcCs = S.cities[d.src];
    const targets = D.CITY_NEIGHBORS[d.src].map((nid) => ({ id: nid, c: D.CITIES.find((c) => c.id === nid), cs: S.cities[nid] }))
      .filter((t) => t.cs.owner !== S.faction && (S.rel[S.faction][t.cs.owner] || 'neutral') !== 'ally');
    if (!targets.some((t) => t.id === d.target)) d.target = targets[0].id;
    const tgt = targets.find((t) => t.id === d.target);
    const tgtFac = D.FACTIONS[tgt.cs.owner];
    const tgtGov = tgt.cs.governor ? D.OFFICERS[tgt.cs.governor] : null;
    const offs = officersAt(d.src, S.faction);
    const commit = Math.round(srcCs.troops * d.pct / 100);
    const per = d.picked.length ? Math.round(commit / d.picked.length) : 0;
    // 적 전력 미리보기
    const defOffs = officersAt(d.target, tgt.cs.owner);
    const defPower = tgt.cs.troops;
    let body = '';
    body += `<div class="sortie-preview">
      <span class="pv-chip">아군 <b>${srcCity.name}</b> ${fmt(srcCs.troops)}</span>
      <span class="pv-chip ${tgt.cs.troops < commit * 0.7 ? 'good' : (tgt.cs.troops > commit * 1.15 ? 'bad' : '')}">적 <b>${tgt.c.name}</b> ${fmt(defPower)} · ${tgtFac.name}</span>
      <span class="pv-chip">출전 <b>${fmt(commit)}</b> (${d.picked.length}부대)</span>
      <span class="pv-chip">장수 ${offs.length}명 중 <b>${d.picked.length}</b>명</span>
    </div>`;
    body += `<div class="sortie-sec" style="margin-top:10px"><h4>공격 목표</h4><div class="target-grid">`;
    targets.forEach((t) => {
      const tf = D.FACTIONS[t.cs.owner]; const gov = t.cs.governor && S.officers[t.cs.governor] ? D.OFFICERS[t.cs.governor] : null;
      body += `<button class="target-card ${t.id === d.target ? 'sel' : ''}" data-target="${t.id}">
        <div class="pt">${ptHTML(gov ? gov.p : null, '', t.c.name)}</div>
        <div><div class="tc-name">${t.c.name} <span style="font-size:10px;color:${tf.light}">${tf.name}</span></div>
        <div class="tc-sub">병력 ${fmt(t.cs.troops)} · 성주 ${gov ? gov.name : '없음'}</div></div></button>`;
    });
    body += `</div></div>`;
    body += `<div class="sortie-sec"><h4>출전 부대 편성 (최대 4)</h4><div class="squad-grid">`;
    offs.forEach((id) => {
      const dd = D.OFFICERS[id], o = S.officers[id], t = D.TYPES[dd.t];
      const sel = d.picked.includes(id);
      const bonded = o.bonded || bondTierOf(o.bond) >= 3;
      body += `<button class="squad-pick ${sel ? 'sel' : ''}" data-squad="${id}">
        <div class="pt">${ptHTML(dd.p, '', dd.name)}</div>
        <div><div class="sp-name">${dd.name} <span style="font-size:10px;color:${t.color}">${t.icon}${t.name}</span>${bonded ? ' <span style="font-size:9px;color:#ffd97a">🤝</span>' : ''}</div>
        <div class="sp-sub">무 ${dd.s[0]} 지 ${dd.s[1]} 통 ${dd.s[2]}${id === S.heroId ? ' · 군주' : ''}</div></div>
        <span class="sp-chk">${sel ? '✓' : ''}</span></button>`;
    });
    body += `</div></div>`;
    body += `<div class="sortie-sec"><h4>출전 병력 비율 <b id="sortie-commit-lbl">${d.pct}% · ${fmt(commit)}명</b></h4>
      <div class="troop-slider"><span>30%</span><input type="range" min="30" max="100" step="5" value="${d.pct}" id="sortie-pct"><span>100%</span></div>
      <div class="sortie-preview" style="margin-top:6px">
        ${d.picked.map((id) => `<span class="pv-chip">${D.OFFICERS[id].name} <b>${fmt(per)}</b> ${D.TYPES[D.OFFICERS[id].t].icon}</span>`).join('')}
      </div>
      <div class="guide-box" style="margin-top:8px">상성: <b>창병 > 기병 > 궁병 > 창병</b> · 고지대 공격 <b>+15%</b> · 숲 방어 <b>+</b> · 측면 기습 시 사기 급락 → <b>패주</b>. 전투 중 부대를 골라 진형(학익·방원·봉시)을 바꾸고 <b>일기토</b>를 걸 수 있습니다.</div>
    </div>`;
    openModal({
      title: `출진 — ${srcCity.name} → ${tgt.c.name}`, tag: `${tgtFac.name} 공격`, body, closable: true,
      foot: `<button class="btn btn-dark" id="btn-sortie-cancel">물러난다</button><button class="btn btn-gold" id="btn-sortie-go" ${d.picked.length === 0 ? 'disabled' : ''}>⚔ 출진한다!</button>`,
      onMount: (b, f) => {
        b.querySelectorAll('[data-target]').forEach((el) => el.addEventListener('click', () => { d.target = el.dataset.target; sfx('click', 0.6); renderSortieModal(); }));
        b.querySelectorAll('[data-squad]').forEach((el) => el.addEventListener('click', () => {
          const id = el.dataset.squad;
          if (d.picked.includes(id)) d.picked = d.picked.filter((x) => x !== id);
          else if (d.picked.length < 4) d.picked.push(id);
          else { toast('부대는 최대 4개까지 편성할 수 있다', 'bad'); }
          sfx('click', 0.6); renderSortieModal();
        }));
        const slider = $('#sortie-pct');
        if (slider) slider.addEventListener('input', () => { d.pct = parseInt(slider.value, 10); const c = Math.round(S.cities[d.src].troops * d.pct / 100); $('#sortie-commit-lbl').textContent = `${d.pct}% · ${fmt(c)}명`; });
        $('#btn-sortie-cancel').addEventListener('click', () => { sfx('click'); closeModal(); sortieDraft = null; });
        $('#btn-sortie-go').addEventListener('click', () => { if (!d.picked.length) return; confirmSortie(); });
      }
    });
  }
  function confirmSortie() {
    const d = sortieDraft; if (!d) return;
    const srcCs = S.cities[d.src], tgtCs = S.cities[d.target];
    const commit = Math.round(srcCs.troops * d.pct / 100);
    const picked = d.picked.slice();
    const targetId = d.target, srcId = d.src;
    const prevOwner = tgtCs.owner;
    if ((S.rel[S.faction][prevOwner] || 'neutral') === 'neutral') {
      S.rel[S.faction][prevOwner] = 'war'; S.rel[prevOwner][S.faction] = 'war';
    } else if (S.rel[S.faction][prevOwner] === 'ally') { toast('동맹 세력은 공격할 수 없다', 'bad'); return; }
    srcCs.troops -= commit;
    closeModal(); sortieDraft = null;
    sfx('horn', 1); sfx('drum2', 0.8);
    startBattle(srcId, targetId, picked, commit);
  }

  // ============================================================
  // BATTLE
  // ============================================================
  function unitDesc(oid) {
    const d = D.OFFICERS[oid], o = S.officers[oid];
    let wuli = d.s[0] + ((o.level || 1) - 1) * 2;
    let weaponAtk = 0, chargeBonus = 0; let weaponId = d.weapon || null, mountId = d.mount || null;
    if (oid === S.heroId) {
      weaponId = S.hero.equip.weapon || null; mountId = S.hero.equip.mount || null;
      const bk = S.hero.equip.book && D.ITEMS[S.hero.equip.book];
      if (bk && bk.zhi) { /* 지력 보정은 전투에 소폭 */ }
    }
    if (weaponId && D.ITEMS[weaponId]) weaponAtk = D.ITEMS[weaponId].atk || 0;
    if (mountId && D.ITEMS[mountId]) chargeBonus = D.ITEMS[mountId].charge || 0;
    const tier = o.bonded || bondTierOf(o.bond) >= 3;
    return {
      id: oid, name: d.name, title: d.title, portrait: d.p, type: d.t,
      wuli, zhili: d.s[1], tongsu: d.s[2], meili: d.s[3],
      level: o.level || 1, bonded: !!tier, weaponAtk, chargeBonus,
      isCommander: false
    };
  }
  function genericUnit(i, faction) {
    const defs = [
      { name: '수비대', title: '거점 수비 장수', type: 'S', p: 'img:../yeonggeol/assets/portraits/generic_spear.webp' },
      { name: '향병', title: '향토 수비대', type: 'I', p: 'img:../yeonggeol/assets/portraits/generic_infantry.webp' },
      { name: '수비 궁병', title: '성루 궁병', type: 'A', p: 'img:../yeonggeol/assets/portraits/generic_archer.webp' },
      { name: '기졸', title: '거점 기병', type: 'C', p: 'img:../yeonggeol/assets/portraits/generic_cavalry.webp' }
    ];
    const dd = defs[i % defs.length];
    return { id: 'gen_' + faction + '_' + i, name: dd.name, title: dd.title, portrait: dd.p, type: dd.type, wuli: 64, zhili: 46, tongsu: 56, meili: 50, level: 1, bonded: false, weaponAtk: 0, chargeBonus: 0, isCommander: false };
  }
  function startBattle(srcId, targetId, picked, commit) {
    const tgtCs = S.cities[targetId], tgtCity = D.CITIES.find((c) => c.id === targetId), srcCity = D.CITIES.find((c) => c.id === srcId);
    const enemyFacId = tgtCs.owner;
    const enemyFac = D.FACTIONS[enemyFacId], allyFac = D.FACTIONS[S.faction];
    // 적 부대
    let defIds = officersAt(targetId, enemyFacId);
    const rulerId = enemyFac.ruler;
    defIds.sort((a, b) => (a === rulerId ? -1 : 0) - (b === rulerId ? -1 : 0) || (D.OFFICERS[b].s[0] - D.OFFICERS[a].s[0]));
    if (tgtCs.governor && defIds.includes(tgtCs.governor) && !defIds.slice(0, 4).includes(tgtCs.governor)) { defIds = [defIds[0], tgtCs.governor, ...defIds.filter((x) => x !== defIds[0] && x !== tgtCs.governor)]; }
    let enemyUnits = defIds.slice(0, 4).map((id) => { const u = unitDesc(id); u.isCommander = id === rulerId || id === tgtCs.governor; u.weight = u.isCommander ? 1.55 : 1.0; return u; });
    if (!enemyUnits.length) { enemyUnits = [0, 1, 2].map((i) => genericUnit(i, enemyFacId)); enemyUnits[0].isCommander = true; }
    if (!enemyUnits.some((u) => u.isCommander)) enemyUnits[0].isCommander = true;
    const allyUnits = picked.map((id) => unitDesc(id));
    if (allyUnits.length) allyUnits[0].isCommander = true;
    const config = {
      title: `${tgtCity.name} 공방전`,
      seed: S.seed + S.turn * 977 + targetId.length * 131,
      timeLimit: 100,
      ally: { name: allyFac.name, men: commit, units: allyUnits, faction: { color: allyFac.color, light: allyFac.light, dark: allyFac.dark } },
      enemy: { name: enemyFac.name, men: tgtCs.troops, units: enemyUnits, faction: { color: enemyFac.color, light: enemyFac.light, dark: enemyFac.dark } }
    };
    pendingBattle = { srcId, targetId, picked, commit, enemyFacId, enemyUnits, allyUnits };
    showScreen('scr-battle');
    BATTLE.start(config, onBattleEnd);
    AU.playBgm('battle', { fade: 0.4 });
  }
  function onBattleEnd(res) {
    const pb = pendingBattle; if (!pb) return;
    const tgtCity = D.CITIES.find((c) => c.id === pb.targetId);
    const tgtCs = S.cities[pb.targetId];
    const srcCs = S.cities[pb.srcId];
    if (res.winner === 'ally') {
      // ---- 점령 ----
      const prevOwner = tgtCs.owner;
      const lootGold = Math.round(180 + tgtCs.c * 2.2);
      const lootFood = Math.round(140 + tgtCs.a * 3);
      S.gold += lootGold; S.food += lootFood; S.fame += 14;
      addHeroExp(110);
      pb.picked.forEach((id) => addOffExp(id, 45));
      // 이전 세력 수도 처리
      if (tgtCs.capital) {
        const rest = citiesOf(prevOwner).filter((x) => x !== pb.targetId);
        if (rest.length) S.cities[rest[0]].capital = true;
      }
      tgtCs.owner = S.faction; tgtCs.troops = Math.max(0, res.allyMenLeft); tgtCs.capital = false;
      tgtCs.o = clamp(tgtCs.o - 10, 0, 100);
      tgtCs.governor = pb.picked[0];
      // 아군 부대 장수는 점령지로 이동
      pb.picked.forEach((id) => { S.officers[id].city = pb.targetId; });
      // 패배 세력 장수 처리
      const prevOfficers = officersAt(pb.targetId, prevOwner);
      const restCities = citiesOf(prevOwner).filter((x) => x !== pb.targetId);
      const prisoners = [];
      prevOfficers.forEach((id) => {
        if (restCities.length && srnd() < 0.32 && id !== D.FACTIONS[prevOwner].ruler) {
          S.officers[id].city = restCities[Math.floor(srnd() * restCities.length)];
          S.officers[id].governorFix = true;
        } else {
          prisoners.push(id);
        }
      });
      // 재야로 이미 죽은 경우 제외
      let lootNote = '';
      if (pb.enemyUnits.some((u) => u.id === 'lvbu') && !S.flags.lvbuLooted) {
        S.flags.lvbuLooted = true;
        ['chitu', 'fangtian'].forEach((it) => { if (!S.hero.items.includes(it)) S.hero.items.push(it); });
        lootNote = '🐎 여포가 버리고 간 <b>적토마</b>와 <b>방천화극</b>을 노획했다! (장수 탭 → 장비 교체)';
      }
      // 수도가 아니게 된 이전 세력 거점 수도 보정
      if (restCities.length && !restCities.some((x) => S.cities[x].capital)) S.cities[restCities[0]].capital = true;
      S.stats.battlesWon++;
      S.stats.captured++;
      pendingBattle = null;
      openVictoryModal({ res, pb, tgtCity, lootGold, lootFood, prisoners, lootNote, prevOwner });
      renderAll(); saveGame();
    } else {
      // 패배: 적 잔존 병력 반영
      tgtCs.troops = Math.max(100, res.enemyMenLeft);
      S.fame = Math.max(0, S.fame - 4);
      pendingBattle = null;
      openDefeatModal({ res, pb, tgtCity });
      renderAll(); saveGame();
    }
  }
  function prisonerChance(oid) {
    const d = D.OFFICERS[oid], heroM = heroStats().meili;
    return clamp(Math.round(46 + heroM * 0.35 + S.fame * 0.22 - (d.s[0] + d.s[1]) * 0.12), 20, 92);
  }
  function openVictoryModal(info) {
    const { res, pb, tgtCity, lootGold, lootFood, prisoners, lootNote, prevOwner } = info;
    const prevFac = D.FACTIONS[prevOwner];
    const list = prisoners.slice().sort((a, b) => prisonerChance(b) - prisonerChance(a));
    const prState = {};
    const heroData = D.OFFICERS[S.heroId];
    const body = `<div class="result-wrap">
      <div class="result-title">대 승 리</div>
      <div class="result-sub">${tgtCity.name} 점령 — ${prevFac.name} 격파</div>
      <div class="result-stats">
        <div>아군 잔존<b>${fmt(res.allyMenLeft)}</b></div>
        <div>적 섬멸<b>${fmt(res.enemyLost)}</b></div>
        <div>노획 금화<b>+${fmt(lootGold)}</b></div>
        <div>노획 군량<b>+${fmt(lootFood)}</b></div>
      </div>
      <div class="result-note">🏯 <b>${tgtCity.name}</b>이(가) ${D.FACTIONS[S.faction].name}의 영토가 되었다! · 명성 +14 · ${heroData.name} 경험 +110${lootNote ? '<br>' + lootNote : ''}</div>
      <div class="sec-h" style="margin:8px 2px 6px"><span>포로 처우 (${list.length}명)</span><small>등용 · 석방 · 처형</small></div>
      <div id="prisoner-list"></div>
    </div>`;
    const renderPrisoners = () => {
      const wrap = $('#prisoner-list'); if (!wrap) return;
      wrap.innerHTML = list.map((id) => {
        const d = D.OFFICERS[id], t = D.TYPES[d.t];
        const st = prState[id] || null;
        const chance = prisonerChance(id);
        return `<div class="prisoner-row" data-pr="${id}">${ptHTML(d.p, '', d.name)}
          <div class="pr-main"><b>${d.name}</b> <span style="font-size:10px;color:${t.color}">${t.icon}${t.name}</span>
            <small>${d.title} · 무 ${d.s[0]} 지 ${d.s[1]} 통 ${d.s[2]} · 등용 확률 ${chance}%</small></div>
          <div class="pr-btns">
            ${st ? `<span class="pr-state ${st.cls}">${st.label}</span>` : `
              <button class="btn btn-gold btn-sm" data-pr-act="join" data-id="${id}">등용 (${chance}%)</button>
              <button class="btn btn-dark btn-sm" data-pr-act="free" data-id="${id}">석방</button>
              <button class="btn btn-red btn-sm" data-pr-act="kill" data-id="${id}">처형</button>`}
          </div></div>`;
      }).join('');
    };
    const resolveRest = () => {
      // 미처리 포로는 석방
      list.forEach((id) => {
        if (!prState[id]) {
          const o = S.officers[id];
          if (o.faction === prevOwner && citiesOf(prevOwner).length === 0) { o.faction = 'free'; o.city = pb.targetId; }
          else if (o.faction === prevOwner) { o.city = citiesOf(prevOwner)[0]; }
        }
      });
    };
    openModal({
      title: '⚔ 대승리', tag: tgtCity.name + ' 점령', body, closable: false,
      foot: `<button class="btn btn-gold" id="btn-victory-ok">전장을 거두고 돌아간다</button>`,
      onMount: (b) => {
        renderPrisoners();
        b.addEventListener('click', (ev) => {
          const btn = ev.target.closest('[data-pr-act]'); if (!btn) return;
          const id = btn.dataset.id, act = btn.dataset.prAct, o = S.officers[id], d = D.OFFICERS[id];
          if (act === 'join') {
            const ch = prisonerChance(id);
            if (srnd() * 100 < ch) {
              o.faction = S.faction; o.city = pb.targetId; o.bond = initBond(S.heroId, id); o.bondMonth = -1; o.bonded = false;
              prState[id] = { cls: 'joined', label: '등용 성공!' };
              S.stats.recruited++; S.fame += 3; addHeroExp(25);
              toast(`★ ${d.name} 항복하여 아군이 되었다!`, 'gold'); sfx('bond', 0.9);
            } else {
              prState[id] = { cls: 'rejected', label: '거절당했다' };
              toast(`${d.name}, "두 주인을 섬기지 않겠소."`, 'bad'); sfx('fail');
            }
          } else if (act === 'free') {
            o.faction = 'free'; o.city = pb.targetId;
            prState[id] = { cls: 'freed', label: '석방' };
            S.fame += 2; toast(`${d.name}을(를) 석방했다 — 명성 +2`, 'good'); sfx('select');
          } else if (act === 'kill') {
            o.alive = false; prState[id] = { cls: 'executed', label: '처형' };
            S.fame = Math.max(0, S.fame - 5); toast(`${d.name}을(를) 처형했다 — 명성 -5`, 'bad'); sfx('drum', 0.7);
          }
          renderPrisoners(); renderAll(); saveGame();
        });
        $('#btn-victory-ok').addEventListener('click', () => {
          resolveRest();
          closeModal();
          sfx('select');
          showScreen('scr-game');
          MAP.addMarch(pb.srcId, pb.targetId, D.FACTIONS[S.faction].color);
          AU.playBgm('map');
          renderAll(); saveGame();
          checkEnding();
        });
      }
    });
    sfx('victory', 0.9);
  }
  function openDefeatModal(info) {
    const { res, pb, tgtCity } = info;
    const body = `<div class="result-wrap">
      <div class="result-title defeat">패 배</div>
      <div class="result-sub">${tgtCity.name} 공략 실패</div>
      <div class="result-stats">
        <div>아군 잔존<b>${fmt(res.allyMenLeft)}</b></div>
        <div>아군 손실<b>${fmt(res.allyLost)}</b></div>
        <div>적 손실<b>${fmt(res.enemyLost)}</b></div>
        <div>적 잔존<b>${fmt(res.enemyMenLeft)}</b></div>
      </div>
      <div class="result-note">전열이 무너졌다. 병력을 추스려 다시 천하를 도모하라. (명성 -4)</div>
    </div>`;
    openModal({
      title: '전장에서 물러나다', tag: '패배', body, closable: false,
      foot: `<button class="btn btn-gold" id="btn-defeat-ok">돌아간다</button>`,
      onMount: () => { $('#btn-defeat-ok').addEventListener('click', () => { closeModal(); showScreen('scr-game'); AU.playBgm('map'); renderAll(); saveGame(); }); }
    });
    sfx('fail', 0.9);
  }

  // ============================================================
  // TURN / ECONOMY / EVENTS
  // ============================================================
  function calcIncome() {
    const m = myCities();
    let sumC = 0, sumA = 0, sumO = 0, tr = 0;
    m.forEach((id) => { const cs = S.cities[id]; sumC += cs.c; sumA += cs.a; sumO += cs.o; tr += cs.troops; });
    const avgO = m.length ? sumO / m.length : 0;
    return {
      gold: Math.round((110 + sumC * 1.35) * (0.75 + avgO / 200)),
      food: Math.round((70 + sumA * 2.2) - tr / 38)
    };
  }
  function endTurn() {
    if (!S || S.busy) return;
    S.busy = true;
    const inc = calcIncome();
    S.gold = Math.max(0, S.gold + inc.gold);
    S.food += inc.food;
    let famine = '';
    if (S.food < 0) {
      S.food = 0;
      myCities().forEach((id) => { const cs = S.cities[id]; cs.troops = Math.round(cs.troops * 0.88); cs.o = Math.max(0, cs.o - 4); });
      famine = '기근! 군량이 바닥나 병력이 흩어졌다 (병력 -12%, 민심 -4)';
    }
    const aiLogs = aiPhase();
    S.turn++; S.month++; if (S.month > 12) { S.month = 1; S.year++; }
    S.flags.tutorialTurns = (S.flags.tutorialTurns || 0) + 1;
    renderTopbar();
    const after = () => finishTurn(inc, aiLogs, famine);
    const ev = pickEvent();
    if (ev) openEventModal(ev, after); else after();
  }
  function finishTurn(inc, aiLogs, famine) {
    S.busy = false;
    renderAll(); saveGame();
    toast(`월간 정산 — 금화 +${fmt(inc.gold)}, 군량 ${inc.food >= 0 ? '+' : ''}${fmt(inc.food)}`, 'gold');
    if (famine) setTimeout(() => toast(famine, 'bad'), 500);
    (aiLogs || []).slice(0, 3).forEach((l, i) => setTimeout(() => toast(l.text, l.cls || 'bad'), 900 + i * 650));
    sfx('drum2', 0.6);
    checkEnding();
  }
  function pickEvent() {
    if (S.flags.eventQueue.length) {
      const id = S.flags.eventQueue.shift();
      const ev = D.EVENTS.find((e) => e.id === id);
      if (ev) { S.flags.usedEvents.push(id); return ev; }
    }
    if (srnd() < 0.5) {
      const pool = D.EVENTS.filter((e) => !S.flags.usedEvents.slice(-4).includes(e.id));
      if (pool.length) { const ev = pool[Math.floor(srnd() * pool.length)]; S.flags.usedEvents.push(ev.id); return ev; }
    }
    return null;
  }
  function openEventModal(ev, done) {
    const body = `<div class="ev-hero"><div class="ev-ico">${ev.icon}</div><div class="ev-txt">${ev.body}</div></div>` +
      ev.choices.map((c, i) => `<button class="ev-choice" data-ci="${i}"><b>${c.label}</b><small>${c.hint}</small></button>`).join('');
    openModal({
      title: ev.title, tag: ev.tag, body, closable: false,
      foot: `<span style="font-size:11px;color:var(--muted);margin-right:auto">선택하면 이번 달이 마무리된다</span>`,
      onMount: (b) => {
        b.querySelectorAll('.ev-choice').forEach((el) => el.addEventListener('click', () => {
          const c = ev.choices[+el.dataset.ci];
          applyFx(c.fx || {});
          sfx('select', 0.9);
          closeModal();
          if (done) done();
        }));
      }
    });
  }
  function applyFx(fx) {
    if (fx.gold) { S.gold = Math.max(0, S.gold + fx.gold); }
    if (fx.food) { S.food = Math.max(0, S.food + fx.food); }
    if (fx.fame) { S.fame = Math.max(0, S.fame + fx.fame); }
    if (fx.order) myCities().forEach((id) => { const cs = S.cities[id]; cs.o = clamp(cs.o + fx.order, 0, 100); });
    if (fx.exp) addHeroExp(fx.exp);
    if (fx.troops) {
      if (fx.troops > 0) { myCities().forEach((id) => { S.cities[id].troops += Math.round(fx.troops / Math.max(1, myCities().length)); }); }
      else { let rm = -fx.troops; const sorted = myCities().sort((a, b) => S.cities[b].troops - S.cities[a].troops); sorted.forEach((id) => { const cs = S.cities[id]; const d = Math.min(cs.troops, rm); cs.troops -= d; rm -= d; }); }
    }
    if (fx.item && !S.hero.items.includes(fx.item)) { S.hero.items.push(fx.item); toast(`장비 획득 — ${D.ITEMS[fx.item].name}`, 'gold'); }
    const parts = [];
    if (fx.gold) parts.push(`금화 ${fx.gold > 0 ? '+' : ''}${fx.gold}`);
    if (fx.food) parts.push(`군량 ${fx.food > 0 ? '+' : ''}${fx.food}`);
    if (fx.order) parts.push(`민심 ${fx.order > 0 ? '+' : ''}${fx.order}`);
    if (fx.fame) parts.push(`명성 ${fx.fame > 0 ? '+' : ''}${fx.fame}`);
    if (fx.exp) parts.push(`경험 +${fx.exp}`);
    if (parts.length) toast(parts.join(' · '), (fx.order < 0 || fx.fame < 0) ? 'bad' : 'good');
  }
  function relOf(a, b) { return (S.rel[a] || {})[b] || 'neutral'; }
  function setRel(a, b, v) { if (S.rel[a]) S.rel[a][b] = v; if (S.rel[b]) S.rel[b][a] = v; }

  function aiPhase() {
    const logs = [];
    const facIds = Object.keys(S.rel).filter((fid) => fid !== S.faction && citiesOf(fid).length > 0);
    for (const fid of facIds) {
      const my = citiesOf(fid);
      if (!my.length) continue;
      // 성장
      const cid = my[Math.floor(srnd() * my.length)];
      const cs = S.cities[cid];
      const stat = ['a', 'c', 'o'][Math.floor(srnd() * 3)];
      cs[stat] = Math.min(100, cs[stat] + 2 + Math.floor(srnd() * 3));
      if (cs.troops < 6500 && srnd() < 0.6) cs.troops += 180 + Math.floor(srnd() * 200);
      // 재야 등용 시도
      const freeHere = Object.keys(S.officers).filter((id) => S.officers[id].faction === 'free' && S.officers[id].city === cid);
      if (freeHere.length && srnd() < 0.18) {
        const oid = freeHere[Math.floor(srnd() * freeHere.length)];
        S.officers[oid].faction = fid; S.officers[oid].bond = 20;
        logs.push({ text: `${D.FACTIONS[fid].name}가 ${D.OFFICERS[oid].name}을(를) 등용했다`, cls: 'bad' });
      }
      // 전쟁 수행 (개전 첫 달은 정비 — 3턴부터 본격 공세)
      for (const fromId of (S.turn >= 3 ? my : [])) {
        const fcs = S.cities[fromId];
        if (fcs.troops < 1400) continue;
        for (const nid of D.CITY_NEIGHBORS[fromId]) {
          const toCs = S.cities[nid];
          if (toCs.owner === fid) continue;
          if (relOf(fid, toCs.owner) !== 'war') continue;
          if (fcs.troops > toCs.troops * 1.5 + 250) {
            const commit = Math.round(fcs.troops * 0.72);
            if (toCs.owner === S.faction) {
              // 플레이어 거점 습격
              if (commit > toCs.troops * 1.18) {
                // 함락
                const lostCity = D.CITIES.find((c) => c.id === nid);
                const prevGov = toCs.governor;
                toCs.owner = fid; toCs.troops = Math.round(commit - toCs.troops * 0.55);
                toCs.capital = false;
                fcs.troops -= commit;
                // 아군 장수 이동/포로
                const rest = myCities();
                officersAt(nid, S.faction).forEach((oid) => {
                  if (rest.length) S.officers[oid].city = rest[0];
                  else S.officers[oid].faction = 'free';
                });
                toCs.governor = D.FACTIONS[fid].ruler;
                setRel(fid, S.faction, 'war');
                logs.push({ text: `⚠ ${D.FACTIONS[fid].name}가 ${lostCity.name}을(를) 함락했다!`, cls: 'bad' });
              } else {
                toCs.troops = Math.round(toCs.troops * 0.86);
                fcs.troops -= Math.round(commit * 0.22);
                logs.push({ text: `${D.FACTIONS[fid].name}가 ${D.CITIES.find((c) => c.id === nid).name}을(를) 습격 — 아군이 격퇴했다`, cls: 'bad' });
              }
            } else {
              // AI vs AI
              const defFac = toCs.owner;
              const defCity = D.CITIES.find((c) => c.id === nid);
              const oldOwner = toCs.owner;
              toCs.owner = fid; toCs.troops = Math.round(commit - toCs.troops * 0.6);
              toCs.capital = false;
              fcs.troops -= commit;
              if (toCs.capital === false && citiesOf(oldOwner).length) { /* 수도 보정 */ }
              const rest = citiesOf(oldOwner);
              officersAt(nid, oldOwner).forEach((oid) => { if (rest.length) S.officers[oid].city = rest[0]; else { S.officers[oid].faction = 'free'; } });
              toCs.governor = D.FACTIONS[fid].ruler;
              if (rest.length && !rest.some((x) => S.cities[x].capital)) S.cities[rest[0]].capital = true;
              logs.push({ text: `${D.FACTIONS[fid].name}가 ${D.FACTIONS[oldOwner].name}의 ${defCity.name}을(를) 점령했다`, cls: 'bad' });
            }
            break;
          }
        }
      }
    }
    // 가끔 AI끼리 선전포고
    if (S.turn >= 4 && srnd() < 0.22) {
      const alive = facIds.filter((f) => citiesOf(f).length > 0);
      if (alive.length >= 2) {
        const a = alive[Math.floor(srnd() * alive.length)];
        const aCities = citiesOf(a);
        const b = aCities.flatMap((cid) => D.CITY_NEIGHBORS[cid]).map((nid) => S.cities[nid].owner).filter((o) => o !== a && o !== S.faction && relOf(a, o) === 'neutral');
        if (b.length) {
          const bf = b[Math.floor(srnd() * b.length)];
          setRel(a, bf, 'war');
          logs.push({ text: `${D.FACTIONS[a].name}가 ${D.FACTIONS[bf].name}에 선전포고했다`, cls: '' });
        }
      }
    }
    return logs;
  }

  // ---------- ENDING ----------
  function checkEnding() {
    if (!S) return;
    const mine = myCities().length;
    if (mine >= D.CITIES.length) {
      const body = `<div class="result-wrap">
        <div class="result-title">천하통일</div>
        <div class="result-sub">${D.OFFICERS[S.heroId].name} · ${S.year}년 — 天下를 얻다</div>
        <div class="result-stats"><div>치른 달<b>${S.turn}</b></div><div>출전 승리<b>${S.stats.battlesWon}</b></div><div>등용한 인재<b>${S.stats.recruited}</b></div><div>명성<b>${S.fame}</b></div></div>
        <div class="result-note">모든 거점이 ${D.FACTIONS[S.faction].name}의 깃발 아래 섰다. 새로운 천하의 역사가 시작된다.</div></div>`;
      openModal({ title: '🏯 천하통일', tag: '대단원', body, closable: true, foot: `<button class="btn btn-gold" id="btn-end-ok">천하를 굽어본다</button>`, onMount: () => { $('#btn-end-ok').addEventListener('click', () => closeModal()); } });
      sfx('gong', 0.9); sfx('victory');
    } else if (mine === 0) {
      const body = `<div class="result-wrap"><div class="result-title defeat">천하를 잃다</div><div class="result-sub">${D.FACTIONS[S.faction].name}의 마지막 깃발이 쓰러졌다</div><div class="result-note">타이틀로 돌아가 새로운 천하에 도전하라.</div></div>`;
      openModal({ title: '패망', tag: '끝', body, closable: true, foot: `<button class="btn btn-gold" id="btn-end-ok">타이틀로</button>`, onMount: () => { $('#btn-end-ok').addEventListener('click', () => { closeModal(); showScreen('scr-title'); AU.playBgm('title'); }); } });
    }
  }

  // ============================================================
  // SAVE / LOAD / MENU
  // ============================================================
  function saveGame() {
    if (!S) return;
    try { localStorage.setItem(LS_KEY, JSON.stringify(S)); updateContinueBtn(); } catch (e) {}
  }
  function loadGame() {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (!raw) { toast('저장된 기록이 없다', 'bad'); return; }
      const st = JSON.parse(raw);
      if (!st || !st.cities || !st.officers) { toast('저장 파일이 손상되었다', 'bad'); return; }
      S = st;
      if (!S.tab) S.tab = 'city';
      enterGame(false);
      toast(`기록을 불러왔다 — ${S.year}년 ${S.month}월`, 'gold');
      sfx('select');
    } catch (e) { toast('불러오기에 실패했다', 'bad'); }
  }
  function openMenuModal() {
    const body = `<div class="guide-box" style="margin-top:0">${S.year}년 ${S.month}월 — ${D.FACTIONS[S.faction].name} · 거점 ${myCities().length}곳 · 명성 ${S.fame}</div>
      <div style="display:flex;flex-direction:column;gap:7px;margin-top:10px">
        <button class="btn btn-gold" id="m-save">💾 저장하기</button>
        <button class="btn btn-dark" id="m-title">🏠 타이틀로 (진행은 자동 저장됩니다)</button>
        <button class="btn btn-dark" id="m-close">계속하기</button>
      </div>
      <div class="guide-box">소리: <span id="m-sound-state">${AU.state().status === 'on' ? '켜짐' : '꺼짐/대기'}</span></div>`;
    openModal({
      title: '메뉴', body, closable: true, onMount: () => {
        $('#m-save').addEventListener('click', () => { saveGame(); toast('저장 완료', 'gold'); closeModal(); });
        $('#m-title').addEventListener('click', () => { saveGame(); closeModal(); showScreen('scr-title'); AU.playBgm('title'); updateContinueBtn(); });
        $('#m-close').addEventListener('click', () => closeModal());
      }
    });
  }

  // map select
  function onMapSelect(cid) {
    if (!S) return;
    S.selectedCity = cid;
    if (S.tab !== 'city') { S.tab = 'city'; }
    sfx('click', 0.6);
    renderSidebar();
    const c = D.CITIES.find((x) => x.id === cid), cs = S.cities[cid];
    $('#map-tip').textContent = `${c.name} — ${D.FACTIONS[cs.owner].name} · 병력 ${fmt(cs.troops)}`;
  }

  // ============================================================
  // DEBUG / TEST API
  // ============================================================
  window.ST = {
    get state() { return S; }, set state(v) { S = v; },
    Data: D, Battle: BATTLE, Audio: AU, Map: MAP,
    startNewGame, enterGame, renderAll, saveGame, loadGame,
    openSortieModal, openRecruitModal, openEquipModal,
    doDevelop, doDraft, doBond, doDiplomacy, endTurn, checkEnding,
    calcIncome, myCities, officersAt, officersOf, bondTierOf, prisonerChance, recruitChance,
    mapCityPos: (id) => MAP.cityClientPos(id),
    squadPos: (id) => BATTLE.squadClientPos(id),
    isModalOpen, closeModal, toast,
    get pendingBattle() { return pendingBattle; },
    get sortieDraft() { return sortieDraft; },
    _finishTurn: finishTurn, applyFx
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
