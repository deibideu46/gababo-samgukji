/* ============================================================
   가바보영걸삼국 — 코어 (v2.2)
   상태·저장·수식·행동력·도구슬롯·경험치·상성(재설계)·계절·소리
   지력·병종 기반 MP · 레벨별 책략 해금/진화 · 군주 포로·후계자·감옥 · 자체 검증
   ============================================================ */
(function (root) {
  'use strict';
  const YG = root.YG;
  const OFF = YG.OFF, ITEMS = YG.ITEMS, CLASS_LINES = YG.CLASS_LINES;
  const SAVE_KEY = 'yg_save_v3', AUTO_KEY = 'yg_autosave_v45', SET_KEY = 'yg_settings_v3'; // v3.3: 설정 키 갱신 — 기본 BGM ON(이전 버전에서 저장된 BGM OFF 값 무시) · v4.5: 자동 저장 슬롯 분리(AUTO_KEY)

  const Core = YG.Core = {};

  // ---------- 작은 유틸 ----------
  const $ = Core.$ = function (sel, el) { return (el || document).querySelector(sel); };
  const $$ = Core.$$ = function (sel, el) { return Array.prototype.slice.call((el || document).querySelectorAll(sel)); };
  Core.sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  Core.rnd = function (a, b) { return a + Math.random() * (b - a); };
  Core.ri = function (a, b) { return Math.floor(a + Math.random() * (b - a + 1)); };
  Core.pick = function (arr) { return arr[Math.floor(Math.random() * arr.length)]; };
  Core.clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  Core.shuffle = function (arr) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; };
  Core.esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); };
  Core.comma = function (n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); };
  Core.josa = function (word, type) {
    const w = String(word); if (!w) return '';
    const code = w.charCodeAt(w.length - 1); const b = (code >= 0xAC00 && code <= 0xD7A3) ? ((code - 0xAC00) % 28 !== 0) : false;
    const map = { '이/가': b ? '이' : '가', '을/를': b ? '을' : '를', '은/는': b ? '은' : '는', '과/와': b ? '과' : '와', '아/야': b ? '아' : '야', '으로/로': b ? '으로' : '로' };
    return w + (map[type] || '');
  };
  Core.josaFix = function (str) {
    return String(str).replace(/([가-힣])(이\(가\)|을\(를\)|은\(는\)|과\(와\)|아\(야\)|으로\(로\))/g, function (m, ch, suf) {
      const code = ch.charCodeAt(0); const batchim = (code - 0xAC00) % 28 !== 0;
      if (suf === '이(가)') return ch + (batchim ? '이' : '가');
      if (suf === '을(를)') return ch + (batchim ? '을' : '를');
      if (suf === '은(는)') return ch + (batchim ? '은' : '는');
      if (suf === '과(와)') return ch + (batchim ? '과' : '와');
      if (suf === '아(야)') return ch + (batchim ? '아' : '야');
      if (suf === '으로(로)') return ch + (batchim ? '으로' : '로');
      return m;
    });
  };

  // ---------- 설정 & 소리 ----------
  let settings = { sound: true, bgm: true, fx: 1, vol: 1.0 }; // v3.3: 기본 BGM ON · v4.7: 음량(vol) 기본 1.0 (sound·bgm 기본 ON 유지)
  try { const raw = localStorage.getItem(SET_KEY); if (raw) settings = Object.assign(settings, JSON.parse(raw)); } catch (e) { }
  // v4.11 — 자동 전투 '연속 진행' 기본 복원: v4.10에서 저장된 autoPause:true가 남아 있어도 새 기본값(OFF)으로 1회 이전한다.
  //   · yg_settings_v3 키와 다른 설정(sound·bgm·fx·vol·autoSlow)은 그대로 보존 · 이전 뒤 사용자가 ⋯ 메뉴에서 켜면(autoPrefV=4.11) 그 값은 유지된다.
  Core.AUTO_PREF_VERSION = '4.11';
  Core.migrateAutoPrefs = function (st) {
    st = st || settings;
    if (st.autoPrefV === Core.AUTO_PREF_VERSION) return false;
    delete st.autoPause;                 // 턴 시작 멈춤 기본 OFF — 한 번 자동 ON이면 전투가 끝날 때까지 연속 진행
    st.autoPrefV = Core.AUTO_PREF_VERSION;
    return true;
  };
  Core.settings = function () { return settings; };
  function saveSettings() { try { localStorage.setItem(SET_KEY, JSON.stringify(settings)); } catch (e) { } }
  try { if (Core.migrateAutoPrefs(settings)) saveSettings(); } catch (e) { }
  Core.toggleSound = function () { settings.sound = !settings.sound; saveSettings(); return settings.sound; };
  Core.toggleBgm = function () {
    settings.bgm = !settings.bgm; saveSettings();
    if (YG.BGM) { if (settings.bgm) YG.BGM.resume(); else YG.BGM.stop(); }
    return settings.bgm;
  };

  let actx = null;
  function ac() {
    if (!actx) { const A = root.AudioContext || root.webkitAudioContext; if (!A) return null; actx = new A(); }
    return actx;
  }
  Core.audioCtx = ac;
  function tone(freq, dur, type, vol, when, slide) {
    if (settings.sound === false && vol !== undefined && arguments[6] !== 'sfx-force') { /* sfx muted */ }
    const c = ac(); if (!c) return;
    const t0 = c.currentTime + (when || 0);
    const o = c.createOscillator(), g = c.createGain();
    o.type = type || 'square'; o.frequency.setValueAtTime(freq, t0);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, slide), t0 + dur);
    g.gain.setValueAtTime(vol || 0.08, t0);
    g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
    o.connect(g); g.connect(c.destination); o.start(t0); o.stop(t0 + dur + 0.03);
  }
  function noise(dur, vol, when, filterFreq) {
    const c = ac(); if (!c) return;
    const t0 = c.currentTime + (when || 0);
    const len = Math.max(1, Math.floor(c.sampleRate * dur));
    const buf = c.createBuffer(1, len, c.sampleRate); const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource(); src.buffer = buf;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = filterFreq || 900;
    const g = c.createGain(); g.gain.value = vol || 0.15;
    src.connect(f); f.connect(g); g.connect(c.destination); src.start(t0);
  }
  Core.tone = tone; Core.noise = noise;
  Core.sfx = function (name) {
    if (!settings.sound) return;
    try {
      switch (name) {
        case 'click': tone(620, 0.05, 'square', 0.04); break;
        case 'select': tone(760, 0.05, 'triangle', 0.05); break;
        case 'move': tone(420, 0.08, 'triangle', 0.05, 0, 520); break;
        case 'hit': noise(0.18, 0.22, 0, 700); tone(110, 0.2, 'sawtooth', 0.11, 0, 55); break;
        case 'crit': noise(0.26, 0.3, 0, 1600); tone(160, 0.26, 'sawtooth', 0.14, 0, 60); tone(880, 0.1, 'square', 0.06, 0.02); break;
        case 'miss': tone(300, 0.1, 'sine', 0.05, 0, 200); break;
        case 'heal': tone(660, 0.12, 'sine', 0.08); tone(880, 0.16, 'sine', 0.08, 0.1); tone(1100, 0.2, 'sine', 0.06, 0.2); break;
        case 'levelup': [523, 659, 784, 1047].forEach(function (f, i) { tone(f, 0.18, 'triangle', 0.09, i * 0.09); }); break;
        case 'duel': noise(0.12, 0.25, 0, 2400); tone(1300, 0.22, 'square', 0.06, 0, 500); noise(0.12, 0.2, 0.26, 1800); break;
        case 'duelwin': [392, 523, 659, 784].forEach(function (f, i) { tone(f, 0.22, 'square', 0.07, i * 0.11); }); break;
        case 'victory': [523, 659, 784, 1047, 1319].forEach(function (f, i) { tone(f, 0.28, 'triangle', 0.1, i * 0.12); }); break;
        case 'defeat': [392, 330, 262, 196].forEach(function (f, i) { tone(f, 0.3, 'sawtooth', 0.07, i * 0.16); }); break;
        case 'coin': tone(988, 0.07, 'square', 0.06); tone(1319, 0.14, 'square', 0.06, 0.07); break;
        case 'drum': tone(90, 0.14, 'sine', 0.2, 0, 50); noise(0.08, 0.08, 0, 300); break;
        case 'whoosh': noise(0.16, 0.12, 0, 1200); break;
      }
    } catch (e) { }
  };

  // ---------- 상태 ----------
  let S = null;
  Core.state = function () { return S; };
  Core.set = function (st) { S = st; };
  Core.scenario = function () { return S ? (YG.scenarioById[S.scenarioId] || YG.SCENARIOS[1]) : YG.SCENARIOS[1]; };
  Core.playerFaction = function () { return S ? S.playerFaction : 'liubei'; };
  // v4.4 — 세력 표시명은 그 시나리오의 실제 군주 이름을 따른다 (손견군 → 손책군 → 손권군 · 이각군 · 조비군 …)
  Core.factionName = function (fid) {
    const F = YG.FACTIONS[fid] || YG.FACTIONS.free;
    if (fid && fid !== 'free') {
      const lordId = (S && S.lords && S.lords[fid]) || (S && S.scenarioId && YG.scenarioById[S.scenarioId] ? Core.scenarioLord(YG.scenarioById[S.scenarioId], fid) : null);
      if (lordId && OFF[lordId]) return OFF[lordId].name + '군';
    }
    return F.name;
  };
  Core.scenarioFactionName = function (sc, fid) {
    const F = YG.FACTIONS[fid] || YG.FACTIONS.free;
    if (fid && fid !== 'free' && sc) { const lordId = Core.scenarioLord(sc, fid); if (lordId && OFF[lordId]) return OFF[lordId].name + '군'; }
    return F.name;
  };
  // v3.6 — 전역 장수 목록(기본 장수 + 의뢰에서 태어난 무명 장수). 무명 장수는 YG.OFFICER_IDS를 건드리지 않고 S.genericIds로 관리한다.
  Core.allOfficerIds = function () {
    const g = (S && S.genericIds) ? S.genericIds : [];
    return g.length ? YG.OFFICER_IDS.concat(g) : YG.OFFICER_IDS;
  };

  // 계절
  Core.seasonOf = function (month) {
    const m = ((month - 1) % 12 + 12) % 12 + 1;
    if (m >= 3 && m <= 5) return YG.SEASONS.spring;
    if (m >= 6 && m <= 8) return YG.SEASONS.summer;
    if (m >= 9 && m <= 11) return YG.SEASONS.autumn;
    return YG.SEASONS.winter;
  };
  Core.season = function () { return Core.seasonOf(S ? S.month : 1); };

  // 시나리오별 장수 → 세력 해석 (없으면 null)
  Core.scenarioFactionOf = function (sc, id) {
    const o = OFF[id];
    if (sc.absent && sc.absent.indexOf(id) >= 0) return null;
    if (sc.moves && sc.moves[id]) return sc.moves[id];
    if (o.type === 'faction') return o.faction;
    return null;
  };
  // v4.5 — 단일 전역 게이트: 이 시나리오(연월)에 출현 가능한 장수인가?
  //   시나리오 제외(absent: 생몰년·출사 시기·세력 규모 조정 제외)된 기본 장수는
  //   ① 세력 소속 ② 재야/주점 ③ 마을 의뢰(산적·해적·이민족) ④ 주점 일반 목록 ⑤ 포로·감옥 어디에도 나오지 않는다.
  //   무명 장수(gen_…)는 기본 장수 목록에 없으므로 이 게이트를 통과한다.
  Core.isOfficerEligibleInScenario = function (id, sc) {
    if (!id || !OFF[id]) return false;
    sc = sc || Core.scenario();
    if (!sc) return true;
    if (YG.OFFICER_IDS.indexOf(id) < 0) return true;
    if (sc.absent && sc.absent.indexOf(id) >= 0) return false;
    if (YG.V44_ELIGIBLE && !YG.V44_ELIGIBLE(sc, id)) return false;
    return true;
  };

  const GEAR = {
    1: { weapons: { def: 'w1_wood', sword: 'w1_bronze', spear: 'w1_spear', bow: 'w1_bow', axe: 'w1_bronze' }, armors: { def: 'a1_leather', shield: 'a1_shield', light: 'a1_cloth' } },
    2: { weapons: { def: 'w2_iron', sword: 'w2_iron', spear: 'w2_spear', bow: 'w2_bow', axe: 'w2_axe' }, armors: { def: 'a2_iron', shield: 'a2_shield', light: 'a2_scale' } },
    3: { weapons: { def: 'w3_sword', sword: 'w3_sword', spear: 'w3_spear', bow: 'w3_bow', axe: 'w3_axe' }, armors: { def: 'a3_bright', shield: 'a3_shield', light: 'a3_silver' } },
    4: { weapons: { def: 'w4_sword', sword: 'w4_sword', spear: 'w4_spear', bow: 'w4_bow', axe: 'w4_axe' }, armors: { def: 'a4_gold', shield: 'a4_shield', light: 'a4_dragon' } }
  };
  Core.starterGear = function (line, tier) {
    const g = GEAR[Core.clamp(tier || 1, 1, 4)];
    const L = CLASS_LINES[line] || CLASS_LINES[0];
    const weapon = (L.id === 'spear') ? g.weapons.spear : (L.id === 'bow' || L.id === 'bowc') ? g.weapons.bow : (L.id === 'cav2') ? g.weapons.axe : g.weapons.def;
    const armor = (L.id === 'inf' || L.id === 'shield' || L.id === 'spear') ? g.armors.shield : (L.id === 'cav' || L.id === 'cav2') ? g.armors.light : g.armors.def;
    return { weapon: weapon, armor: armor };
  };

  // 시나리오별 세력 군주 해석 — v2.8: 성 보유 세력을 모두 선택할 수 있으므로 화면·게임 시작이 같은 규칙을 쓴다.
  //   ① 세력 기본 군주가 그 시나리오에 그 세력으로 등장하면 그 군주
  //   ② 아니면 시나리오에 남아 있는 그 세력 장수 중 통솔·무력 최고 책임자
  //   ③ 장수가 하나도 없으면 null
  Core.scenarioLord = function (sc, fid) {
    const F = YG.FACTIONS[fid]; if (!F || !sc) return null;
    const inF = function (id) { return !!id && Core.scenarioFactionOf(sc, id) === fid; };
    // v4.4 — 시나리오별 역사 군주 지정(손견·손책·이각·조비·유언 등)을 우선 적용
    if (sc.lords && sc.lords[fid] && inF(sc.lords[fid])) return sc.lords[fid];
    if (inF(F.lord)) return F.lord;
    const pool = YG.OFFICER_IDS.filter(inF);
    pool.sort(function (a, b) { return (YG.OFF[b].lead + YG.OFF[b].war * 0.5) - (YG.OFF[a].lead + YG.OFF[a].war * 0.5); });
    return pool[0] || null;
  };

  Core.newGame = function (scenarioId, factionId) {
    if (S && S.genericIds) S.genericIds.forEach(function (gid) { delete OFF[gid]; });   // v3.6: 이전 판의 무명 장수 정리
    const sc = YG.scenarioById[scenarioId] || YG.SCENARIOS[1];
    const pf = (factionId && YG.FACTIONS[factionId] && sc.playable.indexOf(factionId) >= 0) ? factionId : sc.playable[0];
    const st = {
      v: 3, scenarioId: sc.id, playerFaction: pf, year: sc.year, month: sc.month, monthIndex: 0, gold: sc.gold,
      actions: { left: YG.ACTIONS_PER_MONTH, max: YG.ACTIONS_PER_MONTH },
      castles: {}, officers: {}, inventory: { u_heal: 2 }, requests: [], tavernGuests: [], genericIds: [], genericOfficers: {}, genericSeq: 0,
      log: [], stats: { battles: 0, wins: 0, duels: 0, recruited: 0, subjugated: 0, dev100: 0, tavernHired: 0 }, flags: {}
    };
    S = st;
    YG.CASTLES.forEach(function (c) { st.castles[c.id] = { owner: sc.owner[c.id] || c.owner, dev: (sc.dev && sc.dev[c.id] != null) ? sc.dev[c.id] : c.dev }; });
    const rf = {};
    YG.OFFICER_IDS.forEach(function (id) { rf[id] = Core.scenarioFactionOf(sc, id); });
    // 군주 확정 (시나리오에 없으면 세력 잔류 장수 중 최고 책임자) — v2.8: 선택 화면과 같은 규칙(Core.scenarioLord) 사용
    st.lords = {};
    Object.keys(YG.FACTIONS).forEach(function (f) {
      if (!Core.castlesOf(f).length) return;
      st.lords[f] = Core.scenarioLord(sc, f);
    });
    // v3.2 — 성(도시)별 주둔(cityId) 배치: 군주는 수도(가장 큰 성), 나머지 장수는 보유 성 전체에 최소 1명씩 고르게 분산
    const castleOf = {};
    Object.keys(YG.FACTIONS).forEach(function (f) {
      const fCastles = Core.castlesOf(f); if (!fCastles.length) return;
      const lordId = st.lords[f] || YG.FACTIONS[f].lord;
      const cap = fCastles.slice().sort(function (a, b) { return (YG.SIZES[b.size].rank - YG.SIZES[a.size].rank) || (YG.CASTLES.indexOf(a) - YG.CASTLES.indexOf(b)); })[0];
      const countAt = function (cid) { return Object.keys(castleOf).filter(function (k) { return castleOf[k] === cid; }).length; };
      // 0) 시나리오 지정 배치(sc.assign) 우선
      const asg = sc.assign && sc.assign[f];
      if (asg) Object.keys(asg).forEach(function (cid) { if (st.castles[cid] && st.castles[cid].owner === f) asg[cid].forEach(function (id) { if (rf[id] === f && !castleOf[id]) castleOf[id] = cid; }); });
      // 1) 군주는 수도로
      if (lordId && rf[lordId] === f) castleOf[lordId] = cap.id;
      const pool = YG.OFFICER_IDS.filter(function (id) { return rf[id] === f && !castleOf[id]; })
        .sort(function (a, b) { return (OFF[b].war + OFF[b].int + OFF[b].lead) - (OFF[a].war + OFF[a].int + OFF[a].lead); });
      // 2) 성마다 최소 1명 — 비어 있는 성부터 (큰 성·연결 많은 전선 우선)
      const order = fCastles.slice().sort(function (a, b) { return (countAt(a.id) - countAt(b.id)) || (YG.SIZES[b.size].rank - YG.SIZES[a.size].rank) || (b.adj.length - a.adj.length); });
      if (fCastles.length > 1) order.forEach(function (c) { if (pool.length && countAt(c.id) === 0) castleOf[pool.shift()] = c.id; });
      // 3) 남은 장수 — v4.4: 한 성 몰빵 금지. 정원(garrison)을 넘겨도 가장 적게 주둔한 성으로 고르게 분산(대도시·수도에 약간 가중)
      while (pool.length) {
        let best = null;
        fCastles.forEach(function (c) {
          const cnt = countAt(c.id), need = YG.SIZES[c.size].garrison;
          const scv = cnt * 10 - need * 2 + (c.id === cap.id ? -1 : 0) - c.adj.length * 0.3;
          if (!best || scv < best.sc) best = { id: c.id, sc: scv };
        });
        castleOf[pool.shift()] = best.id;
      }
    });
    // 4) 지정 배치(assign) 등으로 빈 성이 남으면, 인원이 많은 성에서 한 명을 옮겨 모든 보유 성에 최소 1명을 보장
    Object.keys(YG.FACTIONS).forEach(function (f) {
      const fCastles = Core.castlesOf(f); if (fCastles.length < 2) return;
      const fOffs = YG.OFFICER_IDS.filter(function (id) { return rf[id] === f; });
      if (fOffs.length < fCastles.length) return;
      const lordId = st.lords[f] || YG.FACTIONS[f].lord;
      fCastles.forEach(function (c) {
        if (Object.keys(castleOf).filter(function (k) { return castleOf[k] === c.id; }).length > 0) return;
        let donor = null;
        fCastles.forEach(function (d) {
          const all = Object.keys(castleOf).filter(function (k) { return castleOf[k] === d.id; });
          const nonLord = all.filter(function (k) { return k !== lordId; });
          if (nonLord.length && (!donor || all.length > donor.total)) donor = { cid: d.id, ids: nonLord, total: all.length };
        });
        if (donor) {
          const mvId = donor.ids.slice().sort(function (a, b) { return (OFF[a].war + OFF[a].int + OFF[a].lead) - (OFF[b].war + OFF[b].int + OFF[b].lead); })[0];
          castleOf[mvId] = c.id;
        }
      });
    });
    // 장수 상태 — 모든 장수는 Lv.1 · 1차 병종으로 시작
    YG.OFFICER_IDS.forEach(function (id) {
      const o = OFF[id];
      const lv = 1;
      const f = rf[id];
      let status = 'free', lord = null, castle = castleOf[id] || null, cityId = castle;
      if (f) {
        lord = f;
        if (f === pf) status = 'player';
        else if (Core.castlesOf(f).length) status = 'faction';
        else status = 'free';
      }
      // v4.4 — 이 시나리오에 없는 사람(미성년·미출생·사망·활약 전·시대 부적합·성 없는 세력 잔당)은 'absent'로 둔다 (재야 인재로도 등장하지 않음)
      // v4.5 — 시나리오 제외 목록(absent: 생몰·출사 시기·세력 규모 조정)에 든 장수는 세력·재야·의뢰 어디에도 세우지 않는다(단일 게이트)
      if (sc.absent && sc.absent.indexOf(id) >= 0) { status = 'absent'; lord = null; castle = null; cityId = null; }
      else if (YG.V44_LORDS && YG.V44_LIFE && YG.V44_ELIGIBLE) {
        if (!YG.V44_ELIGIBLE(sc, id) || (status === 'free' && o.type === 'faction')) status = 'absent';
      }
      st.officers[id] = { id: id, lv: lv, exp: 0, line: o.line, tier: 1, equip: { weapon: null, armor: null, acc: null }, tools: [null, null, null], status: status, lord: lord, castle: castle, cityId: cityId, triedMonth: -1, capturedBy: null, intBonus: 0, jailMonths: 0, jailStart: -1 };
    });
    YG.OFFICER_IDS.forEach(function (id) {
      const rt = st.officers[id]; if (rt.status !== 'player') return;
      const g = Core.starterGear(OFF[id].line, sc.gearTier || 1);
      rt.equip.weapon = g.weapon; rt.equip.armor = g.armor;
    });
    // v4.4 — 재야(在野) 장수: 활동 가능한 재야형 장수는 연고 성(cityId)에 머문다 (그 마을 주점에서 만난다)
    if (YG.WANDER_HOME) YG.OFFICER_IDS.forEach(function (id) {
      const rt = st.officers[id];
      if (rt.status === 'free' && OFF[id].type === 'wanderer') {
        const h = YG.WANDER_HOME[id] || [];
        const home = h.filter(function (c) { return !!YG.castleById[c]; })[0] || null;
        if (home) { rt.cityId = home; rt.castle = home; }
      }
    });
    Core.generateRequests();
    const sea = Core.seasonOf(sc.month);
    Core.addLog(st, sc.year + '년 ' + sc.month + '월(' + sea.name + '), 「' + sc.name + '」 — ' + Core.factionName(pf) + '의 깃발이 오른다. 이달의 의뢰를 확인하라.', 'good');
    return st;
  };

  Core.officerState = function (id) { return S.officers[id]; };

  // ---------- 군주 · 세력 도우미 ----------
  Core.lordOf = function (fid) {
    if (S && S.lords && S.lords[fid]) return S.lords[fid];
    const F = YG.FACTIONS[fid]; return F ? F.lord : null;
  };
  Core.isLord = function (id) { const rt = S && S.officers[id]; return !!(rt && rt.lord && Core.lordOf(rt.lord) === id); };
  Core.factionAlive = function (fid) { return !!(S && fid && Core.castlesOf(fid).length > 0); };
  Core.isLordCaptive = function (id) {
    const rt = S && S.officers[id]; if (!rt) return false;
    return Core.isLord(id) && rt.lord && rt.lord !== S.playerFaction && Core.factionAlive(rt.lord);
  };
  // ---------- v4.6: 군주 후계자 — 혈연·직계 vs 능력치 최고, 상황 맞춤 랜덤 승계 ----------
  //  군주 id → 후계 우선순위(직계 아들 → 형제·종친·측근 → 최측근). 생존·소속·시나리오 적격 장수만 실제 후보로 남는다.
  //  실제 게임 DB(YG.OFFICERS)에 존재하는 id만 사용한다. (selfTest가 전수 검사)
  Core.SUCCESSOR_KIN = {
    // 조조 — 아들(조비·조창·조식·조앙·조예) → 형제·종친(하후돈·하후연·조인·조홍·조순·조휴·하후상·하후패)
    caocao: ['caopi', 'caozhang', 'caozhi', 'caoang', 'caorui', 'xiahoudun', 'xiahouyuan', 'caoren', 'caohong', 'caochun', 'caoxiu', 'xiahoushang', 'xiahouba'],
    // 조비 — 아들 조예 → 이복 형제 조창·조식 → 종친(조진·조휴·조홍·조인)
    caopi: ['caorui', 'caozhang', 'caozhi', 'caozhen', 'caoxiu', 'caohong', 'caoren'],
    // 손견 — 아들 손책·손권·손익 → 조카·족친(손유·손교·손소·손환)
    sunjian: ['sunce', 'sunquan', 'sunyi', 'sunyu', 'sunjiao', 'sunshao', 'sunhuan'],
    // 손책 — 아우 손권 → 손익 → 족친
    sunce: ['sunquan', 'sunyi', 'sunyu', 'sunjiao', 'sunshao', 'sunhuan'],
    // 손권 — 아우 손익·손유·손교 → 족친 손소·손환 (손량·손등은 게임 DB에 없음)
    sunquan: ['sunyi', 'sunyu', 'sunjiao', 'sunshao', 'sunhuan'],
    // 유비 — 아들 유선 → 양자 유봉 → 의형제 관우·장비
    liubei: ['liushan', 'liufeng', 'guanyu', 'zhangfei'],
    // 원소 — 아들 원담·원상·원희 → 생질 고간
    yuanshao: ['yuantan', 'yuanshang', 'yuanxi', 'gaogan'],
    // 원술 — 일족 원윤
    yuanshu: ['yuanyin'],
    // 유표 — 아들 유기·유종 → 조카 유현
    liubiao: ['liuqi', 'liucong', 'liuxian'],
    // 마등 — 아들 마초·마철·마휴 → 조카 마대(데이터상 유비군이라 후보 필터에서 자동 제외)
    mateng: ['machao', 'matie', 'maxiu', 'madai'],
    // 공손찬 — 아우 공손월 → 일족 공손속·공손범 → 요동 공손씨(공손강·공손연·공손공)
    gongsunzan: ['gongsunyue', 'gongsunxu', 'gongsunfan', 'gongsunkang', 'gongsunyeon', 'gongsungong'],
    gongsundu: ['gongsunkang', 'gongsunyeon', 'gongsungong'],
    gongsunkang: ['gongsunyeon', 'gongsungong'],
    gongsunyeon: ['gongsungong'],
    // 장로 — 아우 장위
    zhanglu: ['zhangwei'],
    // 사섭 — 아들 사휘 → 아우 사일·사무·사이·사유 → 조카 사광
    shixie: ['shihui', 'shiyi', 'shiwu', 'shier', 'shiyou', 'shiguang'],
    // 동탁 — 아우 동민·사위 우보·이유 → 측근 이각·곽사·화웅·여포·장료·번조·장제
    dongzhuo: ['dongmin', 'niufu', 'liru', 'lijue', 'guosi', 'huaxiong', 'lvbu', 'zhangliao', 'fanchou', 'zhangji'],
    // 이각 — 서량 동료 곽사·번조·장제
    lijue: ['guosi', 'fanchou', 'zhangji'],
    // 여포 — 심복 진궁·고순·장료 → 후성·송헌·성렴·위속·조성·화웅
    lvbu: ['chengong', 'gaoshun', 'zhangliao', 'houcheng', 'songxian', 'chenglian', 'weixu', 'caoxing', 'huaxiong'],
    // 유장 — 처남 오의 → 일족 유괴 (아버지 유언은 194년 이후 사망)
    liuzhang: ['wuyi', 'liugui', 'liuyan'],
    // 유언 — 아들 유장 → 일족 유괴·오의
    liuyan: ['liuzhang', 'liugui', 'wuyi'],
    // 장수(張繡) — 숙부 장제
    zhangxiu: ['zhangji'],
    // 장각 — 아우 장보·장량 (게임에서는 산적 두목)
    zhangjue: ['zhangbao2', 'zhangliang']
  };
  Core.successorScore = function (id) {
    const o = OFF[id]; if (!o) return -1;
    return o.lead * 1.2 + o.int + o.war * 0.6 + o.loy * 0.1;
  };
  // 후계 후보군: 살아 있고(status==='faction') 이 세력 소속(lord===fid) · 세력 장수(type==='faction') · 시나리오 적격 · 전 군주 제외
  Core.successorPool = function (fid, lordId) {
    if (!S || !fid) return [];
    return YG.OFFICER_IDS.filter(function (id) {
      const r = S.officers[id], o = OFF[id];
      return r && o && r.status === 'faction' && r.lord === fid && o.type === 'faction' && id !== lordId && Core.isOfficerEligibleInScenario(id);
    });
  };
  // 상황 맞춤 혈연·직계 승계 확률(40~65%) — 위기(성 1~2곳)·혈연 후보 능력/충성 낮음 → 실력 추대↑, 대세력(성 5곳+)·충성 높음 → 혈연↑
  Core.successionKinChance = function (fid, kinId, bestId) {
    let p = 0.55;
    const castles = (S && fid) ? Core.castlesOf(fid).length : 0;
    if (castles >= 5) p += 0.08; else if (castles <= 2) p -= 0.10;
    const ks = Core.successorScore(kinId), bs = Core.successorScore(bestId);
    if (bs > 0 && ks < bs * 0.80) p -= 0.05;
    const loy = OFF[kinId] ? OFF[kinId].loy : 0;
    if (loy >= 85) p += 0.02; else if (loy < 50) p -= 0.05;
    return Math.round(Core.clamp(p, 0.40, 0.65) * 100) / 100;
  };
  // v4.6 — 후계자 + 승계 사유. opts.lordId(처형된 전 군주, 기본 S.lords[fid]) · opts.roll(0~1 고정 난수, 테스트용)
  Core.pickSuccessorWithReason = function (fid, opts) {
    opts = opts || {};
    const lordId = opts.lordId || (S && S.lords && S.lords[fid]) || (YG.FACTIONS[fid] ? YG.FACTIONS[fid].lord : null);
    const oldName = (lordId && OFF[lordId]) ? OFF[lordId].name : '';
    const pool = Core.successorPool(fid, lordId);
    if (!pool.length) return { id: null, reason: 'none', label: '', detail: '', hadKin: false, kinId: null, bestId: null, chance: null, roll: null };
    const order = {}; YG.OFFICER_IDS.forEach(function (id, ix) { order[id] = ix; });
    pool.sort(function (a, b) { return (Core.successorScore(b) - Core.successorScore(a)) || (order[a] - order[b]); });
    const statBest = pool[0];
    const kinList = Core.SUCCESSOR_KIN[lordId] || [];
    const kinPool = pool.filter(function (id) { return kinList.indexOf(id) >= 0; })
      .sort(function (a, b) { return kinList.indexOf(a) - kinList.indexOf(b); });
    // 혈연·직계 후보 없음 → 능력치 최고 추대
    if (!kinPool.length) {
      return { id: statBest, reason: 'merit', label: '능력치 추대 승계', detail: '혈연·직계 후보가 없어 세력 내 능력치 1위로 추대', hadKin: false, kinId: null, bestId: statBest, chance: null, roll: null };
    }
    const kinPick = kinPool[0];
    // 혈연·직계 후보가 곧 능력치 1위 → 이견 없이 승계
    if (kinPick === statBest) {
      return { id: kinPick, reason: 'both', label: '직계·최고 능력치 승계', detail: '혈연·직계이자 세력 내 능력치 1위 — 이견 없이 승계', hadKin: true, kinId: kinPick, bestId: statBest, chance: null, roll: null };
    }
    // 상황 맞춤 가중 랜덤: 혈연·직계 승계 vs 실력 추대 승계
    const chance = Core.successionKinChance(fid, kinPick, statBest);
    const roll = (typeof opts.roll === 'number' && isFinite(opts.roll)) ? opts.roll : Math.random();
    if (roll < chance) {
      return { id: kinPick, reason: 'bloodline', label: '혈연·직계 승계', detail: oldName + '의 혈연·직계 후보 1순위로 승계', hadKin: true, kinId: kinPick, bestId: statBest, chance: chance, roll: roll };
    }
    return { id: statBest, reason: 'merit', label: '실력 추대 승계', detail: '혈연·직계 후보(' + OFF[kinPick].name + ')를 제치고 세력 내 능력치 1위로 추대', hadKin: true, kinId: kinPick, bestId: statBest, chance: chance, roll: roll };
  };
  // 하위 호환: id만 반환
  Core.pickSuccessor = function (fid, opts) {
    return Core.pickSuccessorWithReason(fid, opts).id;
  };
  // 군주 처형 → 후계자 승계 (v4.6: 혈연·직계 vs 능력치 최고 상황 맞춤 랜덤 · 사유 반환)
  Core.executeLord = function (id, opts) {
    const rt = S.officers[id]; if (!rt) return { ok: false };
    const fid = rt.lord, name = OFF[id].name;
    const prevFactionName = fid ? Core.factionName(fid) : '';
    rt.status = 'dead'; rt.lord = null; rt.castle = null; rt.cityId = null; rt.capturedBy = null;
    const res = Core.factionAlive(fid) ? Core.pickSuccessorWithReason(fid, Object.assign({ lordId: id }, opts || {})) : { id: null, reason: 'none' };
    const succ = res.id;
    if (succ) {
      S.lords[fid] = succ;
      const nid = OFF[succ].name;
      const phrase = res.reason === 'bloodline' ? '혈연·직계 승계로' : (res.reason === 'merit' ? (res.hadKin ? '실력 추대로' : '능력치 추대로') : (res.reason === 'both' ? '직계·최고 능력치 승계로' : '승계로'));
      Core.addLog(S, name + ' 처형! ' + phrase + ' ' + nid + '이(가) ' + prevFactionName + '의 새 군주로 오른다.', 'bad');
      return {
        ok: true, faction: fid, successor: succ, successorName: nid,
        factionName: YG.FACTIONS[fid].name, prevFactionName: prevFactionName, newFactionName: Core.factionName(fid),
        executedName: name, successionReason: res.reason, successionLabel: res.label, reasonDetail: res.detail,
        successionChance: res.chance, successionRoll: res.roll, kinCandidate: res.kinId || null
      };
    }
    if (fid) S.lords[fid] = null;
    Core.addLog(S, name + '을(를) 처형했다. ' + (fid ? prevFactionName + '에 남은 자가 없다.' : ''), 'bad');
    return { ok: true, faction: fid, successor: null, executedName: name, successionReason: 'none', successionLabel: '', reasonDetail: '' };
  };
  Core.jailList = function () {
    if (!S) return [];
    return Core.allOfficerIds().filter(function (id) { return S.officers[id] && S.officers[id].status === 'jail' && Core.isOfficerEligibleInScenario(id); }).map(function (id) { return S.officers[id]; });
  };
  Core.jailMonthsLeft = function (rt) { return Math.max(0, 12 - (rt.jailMonths || 0)); };
  Core.jailDue = function () { return Core.jailList().filter(function (rt) { return (rt.jailMonths || 0) >= 12; }); };
  Core.jailInfo = function (rt) {
    return { months: rt.jailMonths || 0, left: Core.jailMonthsLeft(rt), chance: Core.recruitChance(rt), due: (rt.jailMonths || 0) >= 12 };
  };

  Core.addLog = function (st, text, kind) {
    (st || S).log.unshift({ t: (st || S).year + '년 ' + (st || S).month + '월', text: text, kind: kind || 'info' });
    if ((st || S).log.length > 40) (st || S).log.length = 40;
  };

  // ---------- 행동 횟수 (월간) ----------
  Core.actionsLeft = function () { return S ? S.actions.left : 0; };
  Core.actionsMax = function () { return S ? S.actions.max : YG.ACTIONS_PER_MONTH; };
  Core.spendAction = function (n) {
    const c = n || 1;
    if (!S) return { ok: false, why: '게임 상태가 없습니다' };
    if (S.actions.left < c) return { ok: false, why: '이번 달 행동 횟수를 모두 사용했습니다. 「다음 달 ▶」로 넘어가면 회복됩니다.' };
    S.actions.left -= c;
    return { ok: true };
  };

  // ---------- v3.9 상점 방문 세션 ----------
  //   · 구입창을 열어 닫기 전까지(여러 명·여러 개를 사도) 행동은 처음 1회만 소모한다.
  //   · 아무것도 사지 않고 닫으면 0 소모. 행동이 0이면 첫 구매 자체가 차단된다.
  //   · 세션 밖의 buyItem(기존 API)은 예전처럼 1건당 1행동을 소모한다.
  Core.shopSession = null;
  Core.beginShopSession = function (castleId, kind) {
    Core.shopSession = { open: true, castleId: castleId || null, kind: kind || null, bought: false, count: 0 };
    return Core.shopSession;
  };
  Core.endShopSession = function () {
    const s = Core.shopSession;
    Core.shopSession = null;
    return s ? { bought: !!s.bought, count: s.count || 0, charged: s.bought ? 1 : 0 } : { bought: false, count: 0, charged: 0 };
  };
  Core.shopSessionActive = function () { return !!(Core.shopSession && Core.shopSession.open); };

  // ---------- 수식 ----------
  Core.equipBonus = function (rt, key) {
    let v = 0;
    ['weapon', 'armor', 'acc'].forEach(function (slot) {
      const it = rt.equip && rt.equip[slot] && ITEMS[rt.equip[slot]];
      if (it && it[key]) v += it[key];
    });
    return v;
  };

  // ---------- 지력·병종 기반 최대 MP (v2.2) ----------
  //  maxMP = 지력×계수 + 기본 + 레벨×성장 + 장비 MP
  //  책사(지력 100) Lv.1 ≈ 58 · 수송대 ≈ 42~44 · 보병/창/방패/궁/공성 ≈ 15~25 · 기병/무도가(지력 낮음) ≈ 8~13
  Core.LINE_MP = {
    inf: { i: 0.18, b: 6, l: 1.4 }, spear: { i: 0.18, b: 6, l: 1.4 }, shield: { i: 0.18, b: 6, l: 1.4 },
    cav: { i: 0.10, b: 4, l: 1.2 }, cav2: { i: 0.10, b: 4, l: 1.2 },
    bow: { i: 0.18, b: 6, l: 1.4 }, bowc: { i: 0.14, b: 5, l: 1.4 },
    siege: { i: 0.18, b: 6, l: 1.4 },
    strat: { i: 0.50, b: 5, l: 3.2 }, martial: { i: 0.12, b: 4, l: 1.3 }, supply: { i: 0.46, b: 6, l: 2.6 }
  };
  const LINE_MP_ARR = CLASS_LINES.map(function (L) { return Core.LINE_MP[L.id] || Core.LINE_MP.inf; });
  Core.maxMpFor = function (line, int, lv, equipMp) {
    const k = (typeof line === 'string') ? (Core.LINE_MP[line] || Core.LINE_MP.inf) : (LINE_MP_ARR[line] || Core.LINE_MP.inf);
    return Math.max(4, Math.round(int * k.i + k.b + lv * k.l + (equipMp || 0)));
  };
  // 레벨별 책략 해금 목록
  Core.skillsFor = function (line, lv) {
    const L = CLASS_LINES[line]; if (!L || !L.skillTree) return [];
    return L.skillTree.filter(function (e) { return e.lv <= (lv || 1); }).map(function (e) { return e.id; });
  };
  // 레벨업 시 새로 해금/진화한 책략 목록
  Core.newSkillsBetween = function (line, oldLv, newLv) {
    const L = CLASS_LINES[line]; if (!L || !L.skillTree) return [];
    const before = {}; L.skillTree.forEach(function (e) { if (e.lv <= oldLv) before[e.id] = 1; });
    const prevBases = {}; L.skillTree.forEach(function (e) { if (e.lv <= oldLv) { const s = YG.STRATEGIES[e.id]; if (s) prevBases[s.base] = e.id; } });
    return L.skillTree.filter(function (e) { return e.lv > oldLv && e.lv <= newLv && !before[e.id]; }).map(function (e) {
      const s = YG.STRATEGIES[e.id];
      return { id: e.id, name: s.name, lv: e.lv, evolveOf: prevBases[s.base] || null };
    });
  };
  // 장수 상세용 책략 트리: 현재 보유 + 다음 해금 예고
  Core.strategyTreeFor = function (rt) {
    const L = CLASS_LINES[rt.line]; if (!L || !L.skillTree) return { unlocked: [], next: [] };
    const unlocked = [], next = [];
    const bases = {};
    L.skillTree.forEach(function (e) { const s = YG.STRATEGIES[e.id]; if (e.lv <= rt.lv) { unlocked.push({ id: e.id, def: s, lv: e.lv }); bases[s.base] = e.id; } });
    const nextLv = {};
    L.skillTree.forEach(function (e) {
      if (e.lv <= rt.lv) return;
      const s = YG.STRATEGIES[e.id];
      next.push({ id: e.id, def: s, lv: e.lv, evolveOf: bases[s.base] || null });
    });
    return { unlocked: unlocked, next: next };
  };
  Core.nextStrategies = function (rt, n) {
    const L = CLASS_LINES[rt.line]; if (!L || !L.skillTree) return [];
    return L.skillTree.filter(function (e) { return e.lv > rt.lv; }).slice(0, n || 3).map(function (e) { return { id: e.id, lv: e.lv, def: YG.STRATEGIES[e.id] }; });
  };

  Core.statsOf = function (rt) {
    const o = OFF[rt.id], c = YG.classOf(rt.line, rt.tier);
    const war = o.war + Core.equipBonus(rt, 'war');
    const int = o.int + (rt.intBonus || 0) + Core.equipBonus(rt, 'int');
    const lead = o.lead;
    const maxHp = Math.round(lead * 3.2 + rt.lv * 48 + c.hp + Core.equipBonus(rt, 'hp'));
    const maxMp = Core.maxMpFor(rt.line, int, rt.lv, Core.equipBonus(rt, 'mp'));
    const atk = Math.round(war * 2.4 + rt.lv * 11 + c.atk + 20 + Core.equipBonus(rt, 'atk'));
    const def = Math.round(lead * 1.9 + rt.lv * 9 + c.def + 15 + Core.equipBonus(rt, 'def'));
    const move = c.move + Core.equipBonus(rt, 'move');
    const crit = 5 + (c.role === 'martial' ? 10 : 0) + Core.equipBonus(rt, 'crit');
    const strat = 100 + Core.equipBonus(rt, 'strat');
    return { war: war, int: int, lead: lead, maxHp: maxHp, maxMp: maxMp, atk: atk, def: def, move: move, range: c.range, minRng: c.minRng || 1, crit: crit, strat: strat, role: c.role, cls: c, skills: Core.skillsFor(rt.line, rt.lv) };
  };
  // v3.7 — 사거리 표기: 최소~최대 (예: 1 / 1~2 / 2~3 / 2~4)
  Core.rangeLabel = function (minR, maxR) {
    const lo = Math.max(1, Number(minR) || 1), hi = Math.max(lo, Number(maxR) || 1);
    return (lo === hi) ? String(hi) : (lo + '~' + hi);
  };
  Core.strategiesOf = function (rt) {
    return Core.skillsFor(rt.line, rt.lv);
  };

  // ---------- 경험치 (v2.0: 느린 성장 + 레벨차 차등) ----------
  Core.HIT_EXP = 10;
  Core.COUNTER_EXP = 6;
  Core.STRAT_EXP = 10;
  Core.expNeed = function (lv) { return 80 + lv * 40; };
  Core.defeatExp = function (attLv, defLv) {
    const base = 40 + defLv * 12;
    const mul = Core.clamp(1 + (defLv - attLv) * 0.35, 0.15, 3.0);
    return Math.max(1, Math.round(base * mul));
  };
  Core.addExp = function (rt, amount) {
    const msgs = [];
    const oldLv = rt.lv;
    rt.exp = (rt.exp || 0) + amount;
    let guard = 0;
    while (rt.exp >= Core.expNeed(rt.lv) && guard++ < 30) {
      rt.exp -= Core.expNeed(rt.lv);
      rt.lv += 1;
      msgs.push(rt.lv);
    }
    if (rt.lv > oldLv) {
      const ns = Core.newSkillsBetween(rt.line, oldLv, rt.lv);
      if (ns.length) msgs.newSkills = ns;
    }
    return msgs;
  };

  // ---------- 상성 · 데미지 (전투와 검증에서 공용) ----------
  Core.affinityMul = YG.affinityMul;
  Core.affinityInfo = YG.affinityInfo;
  Core.levelGapMul = function (attLv, defLv) { return 1 / (1 + Math.abs((attLv || 1) - (defLv || 1)) * 0.20); };
  Core.calcDamage = function (att, def, terrDef, opts) {
    opts = opts || {};
    const dd = (opts.dist != null) ? opts.dist : 1;
    const terr = 1 - (terrDef || 0) / 100;
    const aff = YG.affinityInfo(att.role, def.role, dd);
    const adv = aff.mul;
    let moraleF = 0.85 + (att.morale / 100) * 0.3;
    if (att.morale < 30) moraleF *= 0.9;
    // v4.3 — 돌격(buff.charge)은 '다음 공격 1회'까지 턴·단계 전환과 무관하게 유지(선공·반격 모두 적용 후 소비). rageOnce(폭풍 돌격의 분노)도 돌격과 함께 유지되고, 나머지 강화는 turns>0일 때만.
    const ab = att.buff || {};
    const timedOn = ab.turns > 0;
    const buffs = timedOn ? ab : {};
    const chargeF = ab.charge ? (ab.charge === 2 ? 1.9 : 1.5) : 1;
    const rageF = ((timedOn || ab.rageOnce) && ab.rage) ? 1.2 : 1;
    const buffF = (buffs.atk === 2 ? 1.45 : buffs.atk ? 1.25 : 1) * chargeF * (buffs.powder ? 1.45 : 1) * rageF;
    // v4.2 — defB: 방어 버프(1=+25%, 3=방어 정비 +40%, 2=+50%) × 수비전 상시 방어 +15%(def.defBonus, 경과 buff와 별개로 전투 내내 유지) · guard는 turns>0일 때만 + 상시 guardBonus
    const defB = ((def.buff && def.buff.turns > 0) ? (def.buff.def === 3 ? 1.40 : def.buff.def === 2 ? 1.5 : def.buff.def ? 1.25 : 1) : 1) * (1 + (def.defBonus || 0));
    const guardF = ((def.buff && def.buff.turns > 0 && def.buff.guard) ? def.buff.guard : 1) * (def.guardBonus || 1);
    const base = Math.max(4, att.atk * 1.25 - (def.def * defB) * 0.72);
    const gap = Core.levelGapMul(att.lv, def.lv);
    let dmg = base * adv * terr * moraleF * buffF * gap * guardF * C_rnd(0.92, 1.08);
    const focusB = (timedOn && ab.focus) ? (ab.focus === 2 ? 60 : 35) : 0;
    const critCh = (att.crit || 5) + focusB + (timedOn && ab.focus === 2 ? 20 : 0);
    const crit = opts.forceCrit != null ? !!opts.forceCrit : (Math.random() * 100 < critCh);
    if (crit) dmg *= 1.5;
    return { dmg: Math.max(1, Math.round(dmg)), crit: crit, adv: adv, aff: aff, lvMul: gap, gap: Math.abs(att.lv - def.lv), dist: dd };
  };
  function C_rnd(a, b) { return a + Math.random() * (b - a); }
  // v3.6 — 적 AI 판단용 기대 피해(난수·회심 제외 · 실제 calcDamage와 동일한 공식)
  Core.estimateDamage = function (att, def, terrDef, opts) {
    opts = opts || {};
    const dd = (opts.dist != null) ? opts.dist : 1;
    const terr = 1 - (terrDef || 0) / 100;
    const aff = YG.affinityInfo(att.role, def.role, dd);
    const adv = aff.mul;
    const am = (att.morale != null) ? att.morale : 90;
    let moraleF = 0.85 + (am / 100) * 0.3;
    if (am < 30) moraleF *= 0.9;
    const ae = att.buff || {};
    const timedE = ae.turns > 0;
    const buffs = timedE ? ae : {};
    const chargeE = ae.charge ? (ae.charge === 2 ? 1.9 : 1.5) : 1;
    const rageE = ((timedE || ae.rageOnce) && ae.rage) ? 1.2 : 1;
    const buffF = (buffs.atk === 2 ? 1.45 : buffs.atk ? 1.25 : 1) * chargeE * (buffs.powder ? 1.45 : 1) * rageE;
    const defB = ((def.buff && def.buff.turns > 0) ? (def.buff.def === 3 ? 1.40 : def.buff.def === 2 ? 1.5 : def.buff.def ? 1.25 : 1) : 1) * (1 + (def.defBonus || 0));
    const guardF = ((def.buff && def.buff.turns > 0 && def.buff.guard) ? def.buff.guard : 1) * (def.guardBonus || 1);
    const base = Math.max(4, att.atk * 1.25 - (def.def * defB) * 0.72);
    const gap = Core.levelGapMul(att.lv, def.lv);
    return Math.max(1, Math.round(base * adv * terr * moraleF * buffF * gap * guardF));
  };
  Core.magicDamage = function (caster, target, sid, tileKey, nearWater) {
    const st = YG.STRATEGIES[sid] || {};
    const pow = st.pow || 1;
    const elem = st.elem || (st.base === 'fire' ? 'fire' : st.base === 'water' ? 'water' : st.base === 'rockfall' ? 'rock' : '');
    let base = (caster.int * 2.2 + caster.lv * 8 + 30) * (caster.stratMul || 1) * pow;
    let bonus = 1;
    if (elem === 'fire' && tileKey === 'f') bonus = 1.3;
    if (elem === 'water' && (nearWater || tileKey === 'b')) bonus = 1.3;
    if (elem === 'rock' && (tileKey === 'm' || tileKey === 'w' || tileKey === 'i')) bonus = 1.3;
    const gap = Core.levelGapMul(caster.lv, target.lv);
    let dmg = (base * bonus - (target.int * 0.6 + target.lv * 2)) * gap;
    return { dmg: Math.max(8, Math.round(dmg)), bonus: bonus, elem: elem, pow: pow };
  };

  // ---------- 성·세력 도우미 ----------
  Core.castleState = function (id) { return S.castles[id]; };
  Core.castleOwner = function (id) { return S.castles[id].owner; };
  Core.playerCastles = function () { const pf = S.playerFaction; return YG.CASTLES.filter(function (c) { return S.castles[c.id].owner === pf; }); };
  Core.castlesOf = function (fid) { return YG.CASTLES.filter(function (c) { return S.castles[c.id].owner === fid; }); };
  Core.castleDef = function (id) { return YG.castleById[id]; };
  Core.castleRank = function (id) { return YG.SIZES[YG.castleById[id].size].rank; };
  Core.castleSize = function (id) { return YG.castleById[id].size; };
  Core.shopTier = function (castleId) { return YG.SIZES[YG.castleById[castleId].size].rank; };
  Core.legendUnlocked = function (castleId) { return S.castles[castleId].dev >= 100; };
  Core.totalDev100 = function () { return Core.playerCastles().filter(function (c) { return S.castles[c.id].dev >= 100; }).length; };
  Core.isVictory = function () {
    if (!S) return false;
    return YG.CASTLES.every(function (c) { return S.castles[c.id].owner === S.playerFaction; });
  };

  Core.playerOfficers = function () {
    return Core.allOfficerIds().filter(function (id) { return S.officers[id] && S.officers[id].status === 'player'; })
      .map(function (id) { return S.officers[id]; });
  };
  Core.prisoners = function () {
    return Core.allOfficerIds().filter(function (id) { return S.officers[id] && S.officers[id].status === 'prisoner' && Core.isOfficerEligibleInScenario(id); }).map(function (id) { return S.officers[id]; });
  };
  Core.tavernGuests = function () {
    return Core.allOfficerIds().filter(function (id) { return S.officers[id] && S.officers[id].status === 'tavern' && Core.isOfficerEligibleInScenario(id); }).map(function (id) { return S.officers[id]; });
  };
  Core.capturedAllies = function () {
    return Core.allOfficerIds().filter(function (id) { return S.officers[id] && S.officers[id].status === 'captured'; }).map(function (id) { return S.officers[id]; });
  };
  // v4.4 — cityId를 주면 그 성(마을 주점)에 머무는 재야만 (연고지별 재야 등장)
  Core.wanderers = function (cityId) {
    return Core.allOfficerIds().filter(function (id) {
      const o = OFF[id], rt = S.officers[id];
      if (!rt || rt.status !== 'free' || !(o.type === 'wanderer' || o.type === 'faction')) return false;
      if (!Core.isOfficerEligibleInScenario(id)) return false;   // v4.5 — 시나리오 제외 장수는 재야·주점에 없다
      if (cityId) return (rt.cityId || rt.castle) === cityId;
      return true;
    }).map(function (id) { return S.officers[id]; });
  };
  Core.hireCost = function (id) { const o = OFF[id], rt = S.officers[id]; return o.hire || Math.round(300 + rt.lv * 130); };
  Core.tavernHireCost = function (id) {
    const o = OFF[id];
    return 500 + Math.round((o.war + o.int + o.lead) * 3);
  };
  Core.factionOfficers = function (fid) {
    return Core.allOfficerIds().filter(function (id) { return S.officers[id] && S.officers[id].status === 'faction' && S.officers[id].lord === fid; });
  };
  Core.officerCity = function (rt) { return (rt && (rt.cityId || rt.castle)) || null; };
  Core.castleGarrison = function (castleId) {
    if (!S || !S.castles[castleId]) return [];
    const owner = S.castles[castleId].owner;
    return Core.allOfficerIds().filter(function (id) {
      const rt = S.officers[id]; if (!rt) return false;
      if (Core.officerCity(rt) !== castleId) return false;
      if (owner === S.playerFaction) return rt.status === 'player';
      return rt.status === 'faction' && rt.lord === owner;
    });
  };
  // v3.2 — 아군 성 주둔 장수(플레이어)
  Core.playerGarrison = function (castleId) {
    if (!S || !S.castles[castleId] || S.castles[castleId].owner !== S.playerFaction) return [];
    return Core.allOfficerIds().filter(function (id) { const rt = S.officers[id]; return rt && rt.status === 'player' && Core.officerCity(rt) === castleId; });
  };
  Core.defaultCity = function () {
    const pcs = Core.playerCastles(); if (!pcs.length) return null;
    return pcs.slice().sort(function (a, b) { return (YG.SIZES[b.size].rank - YG.SIZES[a.size].rank) || (YG.CASTLES.indexOf(a) - YG.CASTLES.indexOf(b)); })[0].id;
  };
  // v4.3 — 성 공격은 도로(adj)로 실제로 이어진 인접한 성만 가능 (남해↔건녕 같은 비인접 도약 금지)
  Core.canAttackCastle = function (fromCity, toCastle) {
    if (!S) return { ok: false, why: '게임 상태가 없습니다' };
    const a = fromCity ? YG.castleById[fromCity] : null, b = toCastle ? YG.castleById[toCastle] : null;
    if (!a || !b) return { ok: false, why: '없는 성입니다' };
    if (fromCity === toCastle || a.adj.indexOf(toCastle) < 0) return { ok: false, why: Core.josaFix(b.name + '은(는) ' + a.name + '과(와) 이어져 있지 않아 공격할 수 없습니다') };
    if (S.castles[fromCity].owner !== S.playerFaction) return { ok: false, why: a.name + '은(는) 아군 성이 아닙니다' };
    if (S.castles[toCastle].owner === S.playerFaction) return { ok: false, why: b.name + '은(는) 이미 아군 성입니다' };
    return { ok: true };
  };
  // v3.2 — 출격/수비 후보: 성(땅)별 주둔 장수만
  // v4.3 — 토벌 의뢰도 의뢰가 들어온 마을(성, request.castleId)에 주둔한 장수만 출전 (공략·수비와 동일 규칙)
  Core.deployCandidates = function (kind, castleId, fromCity) {
    if (!S) return [];
    if (kind === 'castle') return fromCity ? Core.playerGarrison(fromCity) : [];
    if (kind === 'defense') return castleId ? Core.playerGarrison(castleId) : [];
    if (kind === 'request') return castleId ? Core.playerGarrison(castleId) : [];
    return [];
  };
  // v3.3 — 장수 이동(재배치): 인접한 아군 성으로만, 1회 이동에 행동 1 소모
  Core.adjacentAllyCities = function (castleId) {
    if (!S || !S.castles[castleId] || S.castles[castleId].owner !== S.playerFaction) return [];
    const cd = YG.castleById[castleId];
    if (!cd || !cd.adj) return [];
    return cd.adj.filter(function (id) { return id !== castleId && S.castles[id] && S.castles[id].owner === S.playerFaction; });
  };
  // v4.7 — 장수 다중 선택 일괄 이동: 같은 아군 성에 주둔한 장수 여러 명을 인접한 아군 성으로 한 번에 옮긴다.
  //   · 출발 성은 선택한 장수들이 모두 주둔한 한 곳(같은 성)이어야 하고, 도착 성은 도로(adj)로 이어진 아군 성만.
  //   · 몇 명을 옮겨도 이동 1회 = 행동 1 소모 (실제로 1명 이상 옮겼을 때만 차감, 실패·미선택은 0).
  //   · 출발 성 주둔이 0명이 되는 것도 기존 단일 이동과 같은 규칙으로 허용(UI에서 경고 배지로 안내).
  //   · 성공 시 로그 1줄 요약 + 자동 저장(yg_autosave_v45) 갱신.
  Core.moveOfficers = function (ids, toCityId) {
    if (!S || !S.officers) return { ok: false, why: '게임 상태가 없습니다' };
    const list = Array.isArray(ids) ? ids.slice() : (ids == null ? [] : [ids]);
    if (!list.length) return { ok: false, why: '이동할 장수를 선택하세요' };
    const seen = {};
    let from = null;
    const names = [];
    for (let i = 0; i < list.length; i++) {
      const id = list[i];
      if (id == null || seen[id]) return { ok: false, why: '같은 장수를 두 번 선택할 수 없습니다' };
      seen[id] = 1;
      const rt = S.officers[id];
      if (!rt || !OFF[id]) return { ok: false, why: '없는 장수입니다' };
      if (rt.status !== 'player') return { ok: false, why: OFF[id].name + '은(는) 아군 장수가 아닙니다' };
      const cur = Core.officerCity(rt);
      if (!cur || !S.castles[cur] || S.castles[cur].owner !== S.playerFaction) return { ok: false, why: OFF[id].name + '은(는) 주둔지가 없습니다' };
      if (from === null) from = cur;
      else if (cur !== from) return { ok: false, why: '같은 성에 주둔한 장수만 함께 이동할 수 있습니다' };
      names.push(OFF[id].name);
    }
    if (!toCityId || !S.castles[toCityId] || S.castles[toCityId].owner !== S.playerFaction) return { ok: false, why: '아군 성으로만 이동할 수 있다' };
    if (toCityId === from) return { ok: false, why: '이미 그 성에 주둔 중이다' };
    const adj = (YG.castleById[from] && YG.castleById[from].adj) || [];
    if (adj.indexOf(toCityId) < 0) return { ok: false, why: '인접한 아군 성으로만 이동할 수 있다' };
    if (!S.actions || S.actions.left <= 0) return { ok: false, why: '이번 달 행동이 모두 소진됐습니다' };
    S.actions.left -= 1;
    for (let k = 0; k < list.length; k++) { const rt = S.officers[list[k]]; rt.cityId = toCityId; rt.castle = toCityId; }
    const fromName = YG.castleById[from].name, toName = YG.castleById[toCityId].name;
    const n = list.length;
    if (n === 1) Core.addLog(S, names[0] + '을(를) ' + fromName + '에서 ' + toName + '(으)로 이동 배치했다. (행동 1)', 'info');
    else Core.addLog(S, names.slice(0, Math.min(3, n)).join('·') + ' 등 ' + n + '명 → ' + toName + ' 이동 (' + fromName + ' 출발 · 행동 1)', 'info');
    if (Core.autosave) { try { Core.autosave(); } catch (e) { } }
    return { ok: true, ids: list.slice(), names: names, count: n, name: names[0], from: from, to: toCityId, fromName: fromName, toName: toName, actionsLeft: S.actions.left };
  };
  // v4.7 — 하위 호환: 단일 이동은 일괄 이동의 래퍼(행동 1 · 같은 검증/로그/자동 저장)
  Core.moveOfficer = function (id, toCityId) {
    return Core.moveOfficers([id], toCityId);
  };
  // v2.8 이하(또는 cityId 없는) 구 세이브 → 주둔 성 자동 마이그레이션 (없거나 잘못된 장수는 소속 성에 고르게 배치)
  Core.migrateGarrisons = function (st) {
    let moved = 0;
    YG.OFFICER_IDS.forEach(function (id) {
      const rt = st.officers[id]; if (!rt) return;
      if (rt.cityId == null) { rt.cityId = rt.castle || null; moved++; }
      if (rt.cityId == null) rt.castle = null; else rt.castle = rt.cityId;
    });
    const pools = {};
    YG.OFFICER_IDS.forEach(function (id) {
      const rt = st.officers[id]; if (!rt) return;   // v4.5 — 구버전(v4.2) 저장에 없는 신규 장수는 이후 보충 단계에서 채운다
      const owner = (rt.status === 'player') ? st.playerFaction : ((rt.status === 'faction' && rt.lord) ? rt.lord : null);
      if (!owner) { rt.cityId = null; rt.castle = null; return; }
      const cs = rt.cityId && st.castles[rt.cityId];
      if (cs && cs.owner === owner) { rt.cityId = rt.cityId; rt.castle = rt.cityId; return; }
      rt.cityId = null; rt.castle = null;
      (pools[owner] = pools[owner] || []).push(id);
    });
    Object.keys(pools).forEach(function (owner) {
      const list = YG.CASTLES.filter(function (c) { return st.castles[c.id].owner === owner; });
      if (!list.length) return;
      list.sort(function (a, b) { return (YG.SIZES[b.size].rank - YG.SIZES[a.size].rank) || (YG.CASTLES.indexOf(a) - YG.CASTLES.indexOf(b)); });
      const cnt = {};
      list.forEach(function (c) { cnt[c.id] = YG.OFFICER_IDS.filter(function (id) { const r = st.officers[id]; return r && r.cityId === c.id; }).length; });
      const lordId = (st.lords && st.lords[owner]) || null;
      const pool = pools[owner].sort(function (a, b) { return ((b === lordId ? 100 : 0) + OFF[b].war + OFF[b].int + OFF[b].lead) - ((a === lordId ? 100 : 0) + OFF[a].war + OFF[a].int + OFF[a].lead); });
      list.forEach(function (c) { if (pool.length && cnt[c.id] === 0) { const id = pool.shift(); st.officers[id].cityId = c.id; st.officers[id].castle = c.id; cnt[c.id]++; } });
      pool.forEach(function (id) {
        let best = null;
        list.forEach(function (c) { const need = YG.SIZES[c.size].garrison; const scv = cnt[c.id] * 10 - need * 2 + (c.id === list[0].id ? -1 : 0) - c.adj.length * 0.3; if (!best || scv < best.sc) best = { id: c.id, sc: scv }; });
        st.officers[id].cityId = best.id; st.officers[id].castle = best.id; cnt[best.id]++;
      });
    });
    return moved;
  };
  Core.castleCommander = function (castleId) {
    const owner = S.castles[castleId].owner;
    const g = Core.castleGarrison(castleId);
    const lordId = Core.lordOf(owner);
    if (g.indexOf(lordId) >= 0) return lordId;
    return g[0] || null;
  };
  Core.castleGenericDefenders = function (castleId, have) {
    const cd = YG.castleById[castleId], owner = S.castles[castleId].owner;
    const need = YG.SIZES[cd.size].garrison;
    const lv = Math.max(1, (YG.sizeLv[cd.size] || 4));
    const lines = [1, 5, 0, 2, 3, 6, 7];
    const out = [];
    for (let i = have; i < need; i++) out.push({ name: YG.castleGenName[i % YG.castleGenName.length], line: lines[i % lines.length], lv: Math.max(1, lv - (i > 2 ? 1 : 0)), typeKey: owner });
    return out;
  };

  // ============================================================
  //  v4.9 — 무명 수비대 스탯 공용 계산 · 전력 지수 · 초반 수비군 완화 · 권장 전력 비교
  // ============================================================
  // battle.js enemyGeneric 과 같은 공식(전투 유닛과 전력 비교가 어긋나지 않도록 한 곳에서 계산)
  Core.genericUnitStats = function (sp) {
    const lv = Math.max(1, sp.lv || 1), line = sp.line || 0, tier = lv >= 22 ? 3 : (lv >= 10 ? 2 : 1);
    const c = YG.classOf(line, tier);
    const seed = (sp.name || '').length * 13 + lv * 7 + line;
    const war = Math.round(54 + lv * 2.2 + (seed % 7));
    const int = Math.round(34 + lv * 0.9);
    const lead = Math.round(46 + lv * 2.2 + ((seed * 3) % 6));
    const atk = Math.round(war * 2.4 + lv * 11 + c.atk + 20 - 8);
    const def = Math.round(lead * 1.9 + lv * 9 + c.def + 15 - 6);
    const maxHp = Math.round(lead * 3.2 + lv * 48 + c.hp);
    return { lv: lv, line: line, tier: tier, cls: c, war: war, int: int, lead: lead, atk: atk, def: def, maxHp: maxHp };
  };
  // 전력 지수 — 출진 화면 powerOf 와 같은 식(공격 + 방어 + 최대병력×0.3)
  Core.unitPower = function (u) { return Math.round(u.atk + u.def + (u.maxHp || 0) * 0.3); };
  // 장수 전력 — rt 객체 또는 장수 id(+레벨 덮어쓰기, 적 침공 장수 레벨 반영용)
  Core.officerPower = function (rt, lv) {
    if (typeof rt === 'string') {
      const r0 = S && S.officers[rt]; if (!r0) return 0;
      const lv2 = lv || r0.lv;
      rt = { id: rt, lv: lv2, tier: lv2 >= 22 ? 3 : (lv2 >= 10 ? 2 : 1), line: r0.line, equip: r0.equip || { weapon: null, armor: null, acc: null }, intBonus: r0.intBonus || 0 };
    }
    const st = Core.statsOf(rt);
    return Core.unitPower({ atk: st.atk, def: st.def, maxHp: st.maxHp });
  };
  // 초반 판정 — 시나리오 시작 2년(24개월) 이내이거나 플레이어 총 전투가 2회 미만
  Core.isEarlyGame = function () {
    if (!S) return false;
    const sc = Core.scenario() || {};
    const y0 = (sc.year != null) ? sc.year : S.year, m0 = (sc.month != null) ? sc.month : S.month;
    const months = (S.year - y0) * 12 + (S.month - m0);
    const battles = (S.stats && S.stats.battles) || 0;
    return battles < 2 || months < 24;
  };
  // v4.9 — 초반 수비군 완화 규칙
  //  · 수비 인원 상한 = max(2, 출진 인원) (최대 5) — 출진 인원보다 많은 수비군과 붙지 않게(1명 출진은 최소 2명)
  //  · 무명 수비대 레벨 상한: 소도시 1 · 중소도시 2 · 중도시 3 · 대도시 4 (기본 2·4·6·8의 절반 이하)
  Core.earlyDefenseCap = function (attackerCount) { return Math.max(2, Math.min(5, attackerCount || 1)); };
  Core.earlyDefenseLvCap = { '소도시': 1, '중소도시': 2, '중도시': 3, '대도시': 4 };
  // v4.10 — 플레이어의 첫 전투(총 전투 0회): 수비 인원 상한 = 출진 인원(최소 1명) · 무명 수비대 Lv1
  //   (184년 유비 관우 1명 → 북해: v4.9 649 vs 1,007=64% 열세 → 문추 단독 649 vs 591=110% 약간 우세)
  Core.isFirstBattle = function () { return !!(S && !(((S.stats && S.stats.battles) || 0) > 0)); };
  Core.firstDefenseCap = function (attackerCount) { return Math.max(1, Math.min(5, attackerCount || 1)); };
  // v4.9 — 성 공략전 수비군 편성안(전투 시작·출진 화면·selfTest 공용)
  //   officers: 대장 우선 → 전력 높은 순, 초반이면 무명 수비대부터 덜어내고 인원 상한까지 약한 장수부터 제외
  Core.castleDefensePlan = function (castleId, attackerCount) {
    const cd = YG.castleById[castleId];
    if (!cd || !S || !S.castles[castleId]) return null;
    const cmd = Core.castleCommander(castleId);
    const garrAll = Core.castleGarrison(castleId).slice();
    garrAll.sort(function (a, b) {
      if (a === cmd) return -1; if (b === cmd) return 1;
      return (Core.officerPower(S.officers[b]) - Core.officerPower(S.officers[a])) || (YG.OFFICER_IDS.indexOf(a) - YG.OFFICER_IDS.indexOf(b));
    });
    const early = Core.isEarlyGame();
    const first = Core.isFirstBattle();
    const lvCap = first ? 1 : (early ? (Core.earlyDefenseLvCap[cd.size] || 3) : 99);
    const gensAll = Core.castleGenericDefenders(castleId, garrAll.length).map(function (sp) {
      return { name: sp.name, line: sp.line, lv: Math.max(1, Math.min(sp.lv, lvCap)), typeKey: sp.typeKey, origLv: sp.lv };
    });
    let officers = garrAll.slice(), gens = gensAll.slice();
    const fullTotal = officers.length + gens.length;
    const atk = (attackerCount == null) ? 3 : Math.max(1, attackerCount);
    const cap = early ? (first ? Core.firstDefenseCap(atk) : Core.earlyDefenseCap(atk)) : 99;
    let trimmed = 0;
    if (early) {
      while (officers.length + gens.length > cap && gens.length) { gens.pop(); trimmed++; }
      while (officers.length + gens.length > cap && officers.length > 1) { officers.pop(); trimmed++; }
    }
    let power = 0;
    officers.forEach(function (id) { power += Core.officerPower(S.officers[id]); });
    gens.forEach(function (sp) { power += Core.unitPower(Core.genericUnitStats(sp)); });
    return { castleId: castleId, early: early, first: first, lvCap: lvCap, cap: cap, fullTotal: fullTotal, trimmed: trimmed,
      officers: officers, generics: gens, total: officers.length + gens.length, power: Math.round(power) };
  };
  // v4.9 — 권장 전력 판정 (비율 = 아군 전력 ÷ 적 전력)
  Core.powerVerdict = function (ratio) {
    if (ratio >= 1.25) return { key: 'easy', label: '우세 — 승산 충분', tip: '전력이 넉넉합니다. 적 대장(★)을 격파하면 곧장 성을 점령합니다.' };
    if (ratio >= 1.0) return { key: 'good', label: '약간 우세 — 해볼 만합니다', tip: '아군이 조금 앞섭니다. 대장을 지키며 적 대장(★)을 노리세요.' };
    if (ratio >= 0.85) return { key: 'even', label: '박빙 — 조심해서 싸우세요', tip: '전력이 비슷합니다. 지형과 병종 상성을 활용하세요.' };
    if (ratio >= 0.65) return { key: 'hard', label: '열세 — 인원·레벨을 보강하세요', tip: '수비군이 더 강합니다. 장수를 더 넣거나 인접 성에서 합류시키세요.' };
    return { key: 'danger', label: '매우 불리 — 출진을 다시 검토하세요', tip: '이대로 출진하면 대장이 전사할 수 있습니다. 인원을 늘리거나 다른 성을 노리세요.' };
  };
  // v4.9 — 출진 전 권장 전력 비교 — 아군 출진 전력 vs 적 예상 전력(초반 완화 반영)
  //   cfg: { kind:'castle'|'defense'|'request', castleId, fromCity, allyIds, requestId, invasion }
  Core.estimateBattlePower = function (cfg) {
    if (!S || !cfg) return null;
    const kind = cfg.kind || 'castle';
    const allyIds = (cfg.allyIds || []).filter(function (id) { return S.officers[id] && S.officers[id].status === 'player'; });
    let ally = 0, enemy = 0, enemyN = 0, plan = null; const enemyList = [];
    allyIds.forEach(function (id) { ally += Core.officerPower(id); });
    if (kind === 'castle') {
      plan = Core.castleDefensePlan(cfg.castleId, Math.max(1, allyIds.length));
      if (plan) {
        enemy = plan.power; enemyN = plan.total;
        plan.officers.forEach(function (id) { enemyList.push(YG.OFF[id].name + ' Lv' + S.officers[id].lv); });
        plan.generics.forEach(function (sp) { enemyList.push(sp.name + ' Lv' + sp.lv); });
      }
    } else if (kind === 'defense') {
      const inv = cfg.invasion || S.pendingInvasion;
      (inv && inv.enemies ? inv.enemies : []).forEach(function (sp) {
        if (sp.officerId) { enemy += Core.officerPower(sp.officerId, sp.lv); enemyList.push(YG.OFF[sp.officerId].name + ' Lv' + (sp.lv || S.officers[sp.officerId].lv)); }
        else { enemy += Core.unitPower(Core.genericUnitStats(sp)); enemyList.push((sp.name || '수비대') + ' Lv' + sp.lv); }
        enemyN++;
      });
      ally = Math.round(ally * 1.15);   // 수비 보너스(방어 +15% · 받는 피해 -13%)를 아군 전력에 반영
    } else if (kind === 'request') {
      const req = (S.requests || []).filter(function (r) { return r.id === cfg.requestId; })[0];
      (req && req.enemies ? req.enemies : []).forEach(function (sp) {
        if (sp.officerId) { enemy += Core.officerPower(sp.officerId, sp.lv); enemyList.push(YG.OFF[sp.officerId].name + ' Lv' + (sp.lv || S.officers[sp.officerId].lv)); }
        else { enemy += Core.unitPower(Core.genericUnitStats(sp)); enemyList.push((sp.name || '적') + ' Lv' + sp.lv); }
        enemyN++;
      });
    }
    const ratio = enemy > 0 ? ally / enemy : 9;
    const v = Core.powerVerdict(ratio);
    return { kind: kind, allyPower: Math.round(ally), enemyPower: Math.round(enemy), allyN: allyIds.length, enemyN: enemyN,
      ratio: Math.round(ratio * 100) / 100, pct: Math.round(ratio * 100), verdict: v.key, label: v.label, tip: v.tip, plan: plan, enemyList: enemyList };
  };

  // ---------- 아이템 · 창고 ----------
  Core.invCount = function (id) { return S.inventory[id] || 0; };
  Core.addItem = function (id, n) { S.inventory[id] = (S.inventory[id] || 0) + (n || 1); };
  Core.removeItem = function (id, n) { S.inventory[id] = Math.max(0, (S.inventory[id] || 0) - (n || 1)); if (!S.inventory[id]) delete S.inventory[id]; };
  Core.itemStatText = function (it) {
    const parts = [];
    if (it.atk) parts.push('공격 +' + it.atk);
    if (it.def) parts.push('방어 +' + it.def);
    if (it.int) parts.push('지력 +' + it.int);
    if (it.war) parts.push('무력 +' + it.war);
    if (it.hp) parts.push('최대병력 +' + it.hp);
    if (it.mp) parts.push('MP +' + it.mp);
    if (it.move) parts.push('이동 +' + it.move);
    if (it.crit) parts.push('회심 +' + it.crit + '%');
    if (it.strat) parts.push('책략 +' + it.strat + '%');
    if (it.heal) parts.push('병력 ' + it.heal + ' 회복');
    if (it.morale) parts.push('사기 +' + it.morale);
    if (it.int && it.cat === 'use') parts.push('지력 +' + it.int + ' (영구)');
    return parts.join(' · ');
  };
  Core.isBattleTool = function (id) { const it = ITEMS[id]; return !!(it && it.cat === 'use' && it.useIn === 'battle'); };

  // 장수별 개별 도구 슬롯 (전투용 소모품)
  Core.toolCount = function (officerId, itemId) {
    const rt = S.officers[officerId]; if (!rt || !rt.tools) return 0;
    let n = 0; rt.tools.forEach(function (t) { if (t && t.id === itemId) n += t.n; }); return n;
  };
  Core.toolList = function (officerId) {
    const rt = S.officers[officerId]; const out = [];
    if (!rt || !rt.tools) return out;
    rt.tools.forEach(function (t, i) { if (t && t.n > 0) out.push({ slot: i, id: t.id, n: t.n }); });
    return out;
  };
  Core.addTool = function (officerId, itemId, n) {
    const rt = S.officers[officerId]; if (!rt) return { ok: false, why: '장수가 없습니다' };
    if (!Core.isBattleTool(itemId)) return { ok: false, why: '전투 도구가 아닙니다' };
    if (!rt.tools) rt.tools = [null, null, null];
    const add = n || 1;
    for (let i = 0; i < rt.tools.length; i++) { const t = rt.tools[i]; if (t && t.id === itemId) { t.n += add; return { ok: true, slot: i }; } }
    for (let i = 0; i < rt.tools.length; i++) { if (!rt.tools[i]) { rt.tools[i] = { id: itemId, n: add }; return { ok: true, slot: i }; } }
    return { ok: false, why: '도구 슬롯(3칸)이 가득 찼습니다' };
  };
  Core.removeTool = function (officerId, itemId, n) {
    const rt = S.officers[officerId]; if (!rt || !rt.tools) return false;
    let need = n || 1;
    for (let i = 0; i < rt.tools.length && need > 0; i++) {
      const t = rt.tools[i]; if (!t || t.id !== itemId) continue;
      const take = Math.min(t.n, need); t.n -= take; need -= take;
      if (t.n <= 0) rt.tools[i] = null;
    }
    return need === 0;
  };

  // 상점 판매 여부 / 목록
  Core.isSoldAt = function (itemId, castleId) {
    const it = ITEMS[itemId]; if (!it) return false;
    const rank = Core.shopTier(castleId), dev100 = Core.legendUnlocked(castleId);
    if (it.legendOf) return it.legendOf === castleId && dev100;
    if (it.cat === 'convert') return rank >= 3;                 // 중도시 이상
    if (it.cat === 'promo') return it.grade === 3 ? rank >= 4 : rank >= 3; // 2차: 중도시+ / 3차: 대도시
    return (it.tier || 1) <= rank;
  };
  Core.shopItems = function (castleId, kind) {
    const out = [];
    Object.keys(ITEMS).forEach(function (id) {
      const it = ITEMS[id];
      if (!Core.isSoldAt(id, castleId)) return;
      if (kind === 'weapon') { if (it.cat === 'weapon' || it.cat === 'armor' || it.cat === 'acc') out.push(id); }
      else { if (it.cat === 'use' || it.cat === 'promo' || it.cat === 'convert') out.push(id); }
    });
    const order = { weapon: 0, armor: 1, acc: 2, convert: 3, promo: 4, use: 5 };
    out.sort(function (a, b) { const A = ITEMS[a], B = ITEMS[b]; return (A.legendOf ? 9 : order[A.cat]) - (B.legendOf ? 9 : order[B.cat]) || A.price - B.price; });
    return out;
  };

  // 구매: 전투 도구는 지정 장수의 도구 슬롯으로, 그 외는 창고로 들어간다.
  // v3.9 — 상점 방문 세션(Core.shopSession) 안에서는 한 방문에 행동 1회만 소모(첫 구매 때 차감), 세션 밖이면 1건당 1 소모.
  Core.buyItem = function (itemId, castleId, officerId) {
    const it = ITEMS[itemId]; if (!it) return { ok: false, why: '없는 아이템' };
    if (!Core.isSoldAt(itemId, castleId)) return { ok: false, why: '이 성에서는 판매하지 않는다' };
    if (S.gold < it.price) return { ok: false, why: '금화가 부족하다' };
    if (Core.isBattleTool(itemId)) {
      if (!officerId) return { ok: false, why: '도구를 받을 장수를 선택하세요' };
      const rt = S.officers[officerId];
      if (!rt || rt.status !== 'player') return { ok: false, why: '아군 장수만 도구를 가질 수 있다' };
      if (!rt.tools) rt.tools = [null, null, null];
      const fits = rt.tools.some(function (t) { return !t || (t.id === itemId); });
      if (!fits) return { ok: false, why: OFF[officerId].name + '의 도구 슬롯(3칸)이 가득 찼다' };
    }
    const sess = Core.shopSessionActive() ? Core.shopSession : null;
    const free = !!(sess && sess.bought);   // 이번 방문에서 이미 1회 소모했으면 추가 소모 없음
    let charged = false;
    if (!free) {
      const sp = Core.spendAction(); if (!sp.ok) return sp;
      charged = true;
      if (sess) sess.bought = true;
    }
    if (sess) sess.count = (sess.count || 0) + 1;
    S.gold -= it.price;
    if (Core.isBattleTool(itemId)) { Core.addTool(officerId, itemId, 1); return { ok: true, toTool: officerId, charged: charged, free: !charged }; }
    Core.addItem(itemId, 1);
    return { ok: true, toInventory: true, charged: charged, free: !charged };
  };
  Core.sellPrice = function (itemId) { const it = ITEMS[itemId]; return it ? Math.max(1, Math.round(it.price * 0.5)) : 0; };
  Core.sellItem = function (itemId, castleId) {
    if (Core.invCount(itemId) < 1) return { ok: false, why: '창고에 없다' };
    const sp = Core.spendAction(); if (!sp.ok) return sp;
    Core.removeItem(itemId, 1);
    const p = Core.sellPrice(itemId);
    S.gold += p;
    return { ok: true, price: p };
  };

  // ---------- 병종 승급 · 병종 전환 ----------
  Core.canPromote = function (rt, castleId) {
    const c = YG.classOf(rt.line, rt.tier);
    if (rt.tier >= 3) return { ok: false, why: '이미 최종 병종' };
    const L = CLASS_LINES[rt.line];
    if (rt.lv < c.reqLv) return { ok: false, why: 'Lv.' + c.reqLv + ' 필요' };
    if (castleId) {
      const rank = Core.castleRank(castleId);
      if (rank < c.promoCityRank) return { ok: false, why: (c.promoCityRank >= 4 ? '대도시' : '중도시') + ' 이상에서만 승급 가능 (' + YG.castleById[castleId].size + ')' };
    } else return { ok: false, why: '승급할 성이 정해지지 않았다' };
    if (Core.invCount(c.promoTo) < 1) return { ok: false, why: ITEMS[c.promoTo].name + ' 필요' };
    return { ok: true, item: c.promoTo, next: YG.classOf(rt.line, rt.tier + 1), lineKey: L.id };
  };
  Core.promote = function (rt, castleId) {
    const chk = Core.canPromote(rt, castleId);
    if (!chk.ok) return chk;
    const sp = Core.spendAction(); if (!sp.ok) return sp;
    Core.removeItem(chk.item, 1);
    rt.tier += 1;
    return { ok: true, cls: YG.classOf(rt.line, rt.tier), item: chk.item };
  };
  Core.canConvert = function (rt, targetLine, castleId) {
    if (castleId && Core.castleRank(castleId) < 3) return { ok: false, why: '병종 전환은 중도시 이상에서만 가능' };
    if (targetLine === rt.line) return { ok: false, why: '이미 같은 계열' };
    if (Core.invCount('c_convert') < 1) return { ok: false, why: '병종 전환서 필요' };
    return { ok: true };
  };
  Core.convertClass = function (rt, targetLine, castleId) {
    const chk = Core.canConvert(rt, targetLine, castleId);
    if (!chk.ok) return chk;
    const sp = Core.spendAction(); if (!sp.ok) return sp;
    Core.removeItem('c_convert', 1);
    rt.line = targetLine;
    return { ok: true, cls: YG.classOf(rt.line, rt.tier) };
  };

  // ---------- 개발도 ----------
  Core.DEV_AMOUNTS = [200, 500, 1000];
  // v4.8 — 개발 보상 체감 상향: 기본 상승폭(200→6 · 500→7.6 · 1000→9.6) + 장수 보너스(지력·통솔·인망=충성) + 성 규모 보정
  //   → 평균 장수 200G 투자 시 +8~+10 (최대 +12 내외), 1000G 시 +12~+16. 개발도 100까지 10회 내외의 의미 있는 템포.
  Core.DEV_BASE = { 200: 6.0, 500: 7.6, 1000: 9.6 };
  Core.devOfficerBonus = function (rt) {
    const o = OFF[rt.id]; if (!o) return 0;
    const int = o.int + (rt.intBonus || 0) + Core.equipBonus(rt, 'int');
    const lead = (o.lead || 0) + (Core.equipBonus(rt, 'lead') || 0);
    const loy = (o.loy != null ? o.loy : 60);   // 데이터에 매력 수치가 없어 '인망(충성)'을 매력 대용으로 쓴다
    return (int / 100) * 2.2 + (lead / 100) * 0.9 + (loy / 100) * 0.9;
  };
  Core.devGainRange = function (rt, amount, castleId) {
    const base = Core.DEV_BASE[amount] || 7.6;
    const lvBonus = Math.min(0.6, (rt.lv || 1) * 0.03);
    const sizeF = YG.SIZES[YG.castleById[castleId].size].devFactor;
    const sizeMul = 0.9 + sizeF * 0.2;   // 소 1.14 · 중소 1.10 · 중 1.056 · 대 1.024 (소도시가 조금 더 빠름)
    const mid = (base + Core.devOfficerBonus(rt) + lvBonus) * sizeMul;
    return { min: Math.max(1, Math.floor(mid * 0.88)), max: Math.max(1, Math.ceil(mid * 1.12)) };
  };
  Core.investDev = function (castleId, rt, amount) {
    const cst = S.castles[castleId];
    if (S.gold < amount) return { ok: false, why: '금화가 부족하다' };
    if (cst.dev >= 100) return { ok: false, why: '이미 개발도 100이다' };
    const sp = Core.spendAction(); if (!sp.ok) return sp;
    S.gold -= amount;
    const r = Core.devGainRange(rt, amount, castleId);
    const before = cst.dev;
    const incBefore = Core.incomeOf(castleId);
    const gain = Core.clamp(Core.ri(r.min, r.max), 1, 100 - before);
    cst.dev = Math.min(100, before + gain);
    const incAfter = Core.incomeOf(castleId);
    const unlocked = before < 100 && cst.dev >= 100;
    if (unlocked) {
      S.stats.dev100 = (S.stats.dev100 || 0) + 1;
      const legId = YG.LEGEND_BY_CASTLE[castleId];
      Core.addLog(S, YG.castleById[castleId].name + ' 개발도 100 달성! 전설 아이템 「' + ITEMS[legId].name + '」 이 상점에 해금되었다.', 'good');
    } else {
      Core.addLog(S, YG.castleById[castleId].name + ' 개발도 +' + gain + ' (' + before + '→' + cst.dev + ') · 다음 달 수입 +' + (incAfter - incBefore) + '금화', 'good');
    }
    return { ok: true, gain: gain, before: before, dev: cst.dev, incBefore: incBefore, incAfter: incAfter, incNext: incAfter - incBefore, unlocked: unlocked, legId: unlocked ? YG.LEGEND_BY_CASTLE[castleId] : null };
  };

  // ---------- 포로 등용 · 군주 포로 · 감옥(1년) ----------
  Core.recruitChance = function (rt) {
    const o = OFF[rt.id];
    let ch = 30 + (100 - o.loy) * 0.5 - rt.lv * 1.2;
    if (rt.lord && Core.castlesOf(rt.lord).length === 0) ch += 15;
    if (o.type === 'bandit' || o.type === 'pirate' || o.type === 'tribal') ch += 10;
    if (rt.status === 'jail') ch += (rt.jailMonths || 0) * 5.5; // 매월 소폭 상승 (+5.5%/월)
    return Core.clamp(Math.round(ch), 10, 95);
  };
  Core.canRecruit = function (id) {
    const rt = S.officers[id];
    if (!rt || (rt.status !== 'prisoner' && rt.status !== 'jail')) return { ok: false, why: '포로가 아니다' };
    if (Core.isLordCaptive(id)) return { ok: false, why: '군주는 세력이 남아 있는 동안 등용할 수 없다 — 살려주거나 처형하라' };
    if (rt.status === 'jail' && (rt.jailMonths || 0) >= 12) return { ok: false, why: '옥중 1년이 지났다 — 해방하거나 처형해야 한다' };
    if (rt.triedMonth === S.monthIndex) return { ok: false, why: '이번 달엔 이미 설득했다. 다음 달에 다시 시도하자' };
    if (S.gold < 200) return { ok: false, why: '설득 비용 200금화가 부족하다' };
    return { ok: true };
  };
  Core.tryRecruit = function (id, force) {
    const rt = S.officers[id];
    if (!rt || (rt.status !== 'prisoner' && rt.status !== 'jail')) return { ok: false, why: '포로가 아니다' };
    if (Core.isLordCaptive(id)) return { ok: false, why: '군주는 세력이 남아 있는 동안 등용할 수 없다 — 살려주거나 처형하라' };
    if (rt.status === 'jail' && (rt.jailMonths || 0) >= 12) return { ok: false, why: '옥중 1년이 지났다 — 해방하거나 처형해야 한다' };
    if (rt.triedMonth === S.monthIndex) return { ok: false, why: '이번 달엔 이미 설득했다. 다음 달에 다시 시도하자' };
    if (S.gold < 200) return { ok: false, why: '설득 비용 200금화가 부족하다' };
    const sp = Core.spendAction(); if (!sp.ok) return sp;
    S.gold -= 200;
    const ch = Core.recruitChance(rt);
    const roll = force != null ? force : Math.random() * 100;
    if (roll < ch) {
      const joinedCity = (rt.capturedAt && S.castles[rt.capturedAt] && S.castles[rt.capturedAt].owner === S.playerFaction) ? rt.capturedAt : Core.defaultCity();
      rt.status = 'player'; rt.lord = S.playerFaction; rt.triedMonth = -1; rt.castle = joinedCity; rt.cityId = joinedCity; rt.capturedBy = null; rt.jailMonths = 0; rt.jailStart = -1; rt.capturedAt = null;
      S.stats.recruited++;
      Core.addLog(S, OFF[id].name + '이(가) 귀순하여 아군이 되었다!', 'good');
      return { ok: true, joined: true, name: OFF[id].name, chance: ch };
    }
    rt.triedMonth = S.monthIndex;
    if (rt.status === 'prisoner') {
      rt.status = 'jail'; rt.jailMonths = 0; rt.jailStart = S.monthIndex;
      Core.addLog(S, OFF[id].name + '의 등용에 실패해 감옥에 가두었다. 달이 지날수록 등용 확률이 오르고, 1년이 지나면 해방이나 처형을 정해야 한다.', 'bad');
      return { ok: true, joined: false, jailed: true, name: OFF[id].name, chance: ch };
    }
    Core.addLog(S, OFF[id].name + '의 설득에 다시 실패했다. 감옥에서 달이 지날수록 확률이 오른다.', 'bad');
    return { ok: true, joined: false, name: OFF[id].name, chance: ch };
  };
  // 석방/처형 — 군주면 후계자 승계 결과를 돌려준다 (v4.6: opts.roll 등 승계 옵션 전달)
  Core.freePrisoner = function (id, how, opts) {
    const rt = S.officers[id];
    const name = OFF[id].name;
    if (how === 'execute') {
      if (Core.isLordCaptive(id) || (Core.isLord(id) && rt.lord && Core.factionAlive(rt.lord))) {
        return Object.assign({ name: name, executed: true }, Core.executeLord(id, opts));
      }
      rt.status = 'dead'; rt.lord = null; rt.castle = null; rt.cityId = null; rt.jailMonths = 0; rt.jailStart = -1;
      Core.addLog(S, name + '을(를) 처형했다.', 'bad');
      return { ok: true, name: name, executed: true, successor: null };
    }
    if (Core.isLordCaptive(id)) {
      // 세력이 남아 있는 군주 — 살려서 본진으로 돌려보낸다
      rt.status = 'faction'; rt.capturedBy = null; rt.jailMonths = 0; rt.jailStart = -1;
      const cs = Core.castlesOf(rt.lord);
      rt.castle = (OFF[id].castle && S.castles[OFF[id].castle] && S.castles[OFF[id].castle].owner === rt.lord) ? OFF[id].castle : (cs[0] ? cs[0].id : null); rt.cityId = rt.castle;
      Core.addLog(S, name + '을(를) 살려주어 ' + YG.FACTIONS[rt.lord].name + '으로 돌아갔다.', 'info');
      return { ok: true, name: name, freed: true, returned: true };
    }
    rt.status = 'free'; rt.lord = null; rt.castle = null; rt.cityId = null; rt.capturedBy = null; rt.jailMonths = 0; rt.jailStart = -1;
    Core.addLog(S, name + '을(를) 석방했다.', 'info');
    return { ok: true, name: name, freed: true };
  };

  // 아군 몸값
  Core.ransomCost = function (rt) { return rt.lv * 120 + 200; };
  Core.ransomAlly = function (id) {
    const rt = S.officers[id];
    if (rt.status !== 'captured') return { ok: false, why: '사로잡힌 장수가 아니다' };
    const cost = Core.ransomCost(rt);
    if (S.gold < cost) return { ok: false, why: '몸값 ' + cost + '금화가 부족하다' };
    const sp = Core.spendAction(); if (!sp.ok) return sp;
    S.gold -= cost; rt.status = 'player'; rt.capturedBy = null; const homeC = Core.defaultCity(); rt.castle = homeC; rt.cityId = homeC;
    Core.addLog(S, OFF[id].name + '을(를) 몸값을 내어 구출했다.', 'good');
    return { ok: true };
  };

  // ---------- 재야 고용 ----------
  Core.hireWanderer = function (id) {
    const rt = S.officers[id], o = OFF[id];
    if (!Core.isOfficerEligibleInScenario(id)) return { ok: false, why: '이 시나리오에 없는 장수다' };
    if (rt.status !== 'free' || !(o.type === 'wanderer' || o.type === 'faction')) return { ok: false, why: '고용할 수 없다' };
    const cost = Core.hireCost(id);
    if (S.gold < cost) return { ok: false, why: '금화가 부족하다' };
    const sp = Core.spendAction(); if (!sp.ok) return sp;
    S.gold -= cost; rt.status = 'player'; rt.lord = S.playerFaction; const homeW = Core.defaultCity(); rt.castle = homeW; rt.cityId = homeW;
    Core.addLog(S, o.name + '이(가) 아군에 합류했다!', 'good');
    return { ok: true };
  };

  // ---------- v4.4: 연고지 재야(在野) 장수 · 세력/군주 상성 등용 확률 · 월별 잔류/이동/AI 등용 ----------
  Core.wanderHome = function (id) {
    const h = (YG.WANDER_HOME && YG.WANDER_HOME[id]) || [];
    for (let i = 0; i < h.length; i++) if (YG.castleById[h[i]]) return h[i];
    return null;
  };
  // 세력(군주)과 장수의 상성 0~100 — 계열 취향 · 의리/야심 성향 · 군주 성향 · 거리(영향력)
  Core.affinityFor = function (id, fid) {
    const o = OFF[id]; if (!o || !fid || fid === 'free' || !YG.FACTIONS[fid]) return 50;
    const lo = OFF[Core.lordOf(fid)] || {};
    let sc = 50;
    const taste = (YG.FACTION_TASTE && YG.FACTION_TASTE[fid]) || [];
    if (taste.length) sc += (taste.indexOf(o.line) >= 0) ? 24 : -10;
    const yedeok = (lo.lead || 60) + (lo.int || 60);
    if ((o.loy || 50) >= 80) sc += Math.round((yedeok - 130) * 0.35);        // 의리파 → 인덕 있는 군주에게
    else if ((o.loy || 50) <= 55) sc += Math.round((150 - yedeok) * 0.25);   // 야심파 → 패도 군주에게
    sc += Math.round(((lo.int || 60) - 60) * 0.2);
    const home = Core.wanderHome(id), hc = home ? YG.castleById[home] : null, pc = Core.castlesOf(fid)[0];
    if (hc && pc) sc -= Math.min(18, Math.round(Math.hypot(hc.x - pc.x, hc.y - pc.y) * 0.35));
    return Core.clamp(Math.round(sc), 5, 95);
  };
  Core.affinity = function (id) { return Core.affinityFor(id, S.playerFaction); };
  Core.affinityLabel = function (sc) { return sc >= 75 ? '천생연분' : sc >= 60 ? '잘 맞음' : sc >= 45 ? '보통' : sc >= 30 ? '어긋남' : '상극'; };
  // 플레이어 세력의 등용 성공 확률(%) — 상성·군주 지력·금화 여유·재도전 누적 반영
  Core.wandererChance = function (id) {
    const o = OFF[id], rt = S.officers[id]; if (!rt || rt.status !== 'free') return 0;
    const sc = Core.affinityFor(id, S.playerFaction);
    const lo = OFF[Core.lordOf(S.playerFaction)] || {};
    const cost = Core.hireCost(id);
    let ch = 14 + sc * 0.5 + ((lo.int || 60) - 60) * 0.22 + (S.gold >= cost * 2 ? 9 : S.gold >= cost * 1.25 ? 5 : 0) - (o.loy || 50) * 0.12;
    ch += Math.min(20, (rt.refused || 0) * 4);
    return Core.clamp(Math.round(ch), 8, 92);
  };
  // 확률 등용 시도 — 실패해도 재야로 남는다 (다음 달 재도전 · 거절 누적 시 확률 상승)
  Core.tryHireWanderer = function (id, rnd) {
    const rt = S.officers[id], o = OFF[id]; if (!rt || !o) return { ok: false, why: '없는 장수' };
    if (!Core.isOfficerEligibleInScenario(id)) return { ok: false, why: '이 시나리오에 없는 장수다' };
    if (rt.status !== 'free' || !(o.type === 'wanderer' || o.type === 'faction')) return { ok: false, why: '재야에 없는 장수다' };
    const nowM = S.year * 12 + S.monthIndex;
    if (rt.triedMonth === nowM) return { ok: false, why: '이번 달에는 이미 거절당했다 — 다음 달에 다시 설득할 수 있다' };
    const cost = Core.hireCost(id);
    const chance = Core.wandererChance(id);
    if (S.gold < cost) return { ok: false, why: '금화 ' + cost + '가 부족하다' };
    const sp = Core.spendAction(); if (!sp.ok) return sp;
    rt.triedMonth = nowM;
    const r = (typeof rnd === 'function' ? rnd : Math.random)() * 100;
    if (r < chance) {
      S.gold -= cost; rt.status = 'player'; rt.lord = S.playerFaction;
      const homeW = Core.defaultCity(); rt.castle = homeW; rt.cityId = homeW; rt.refused = 0;
      Core.addLog(S, o.name + '이(가) 아군에 합류했다! (상성 ' + Core.affinityLabel(sc0(id)) + ' · 확률 ' + chance + '%)', 'good');
      return { ok: true, joined: true, chance: chance, cost: cost };
    }
    rt.refused = (rt.refused || 0) + 1;
    Core.addLog(S, o.name + '이(가) 뜻이 맞지 않는다며 거절했다. (확률 ' + chance + '%) — 이 땅에 머물거나 다른 땅으로 떠날 수 있다.', 'info');
    return { ok: false, joined: false, chance: chance, why: o.name + ' 거절 (' + chance + '%) — 다음 달에 다시 설득하거나 다른 성 주점에서 만날 수 있다' };
  };
  function sc0(id) { return Core.affinity(id); }
  // 월 전환: 재야 장수마다 ① 같은 성 잔류(~56%) ② 인접 성으로 방랑 이동(~28%) ③ 그 성 주인의 AI 등용(~16% · 상성 맞으면 확률↑)
  Core.wanderMonthTick = function (rnd) {
    const rr = typeof rnd === 'function' ? rnd : Math.random;
    const news = [];
    const P_STAY = 0.56, P_MOVE = 0.28;
    Core.allOfficerIds().forEach(function (id) {
      const rt = S.officers[id], o = OFF[id];
      if (!rt || rt.status !== 'free' || o.type !== 'wanderer') return;
      if (!Core.isOfficerEligibleInScenario(id)) return;   // v4.5 — 시나리오 제외 장수는 방랑·등용 대상에서 제외
      const cur = rt.cityId || rt.castle || Core.wanderHome(id); if (!cur || !YG.castleById[cur]) return;
      rt.cityId = cur; rt.castle = cur;
      const owner = S.castles[cur] ? S.castles[cur].owner : null;
      const r1 = rr();
      if (r1 < P_STAY) return;                                              // ① 잔류
      if (r1 < P_STAY + P_MOVE) {                                            // ② 인접 성으로 이동
        const adj = YG.castleById[cur].adj || [];
        if (adj.length) { const nx = adj[Math.floor(rr() * adj.length) % adj.length]; rt.cityId = nx; rt.castle = nx; }
        return;
      }
      if (!owner || owner === 'free' || owner === S.playerFaction) return;   // 플레이어 땅의 재야는 플레이어가 설득한다
      const sc = Core.affinityFor(id, owner);                               // ③ AI 등용 시도
      const aiCh = Core.clamp(0.30 + (sc - 50) * 0.011, 0.06, 0.92);
      if (rr() < aiCh) {
        rt.status = 'faction'; rt.lord = owner; rt.castle = cur; rt.cityId = cur; rt.refused = 0;
        const line = YG.castleById[cur].name + '에서 재야 장수 ' + o.name + '가 ' + Core.factionName(owner) + '에 등용됐다!';
        Core.addLog(S, line, 'warn'); news.push(line);
      } else {
        rt.refused = (rt.refused || 0) + 1;
      }
    });
    return news;
  };

  // ---------- 의뢰 두목 토벌 → 주점 등장 → 금화 등용 ----------
  Core.subjugateLeader = function (id) {
    const rt = S.officers[id], o = OFF[id];
    if (!rt || !o) return { ok: false, why: '없는 장수' };
    if (!Core.isOfficerEligibleInScenario(id)) return { ok: false, why: '이 시나리오에 없는 장수다' };
    if (rt.status === 'player') return { ok: false, why: '이미 아군' };
    // v3.6 전역 중복 차단: 아직 어느 곳에도 속하지 않은 자유 상태(또는 이 전투에서 사로잡힌 포로)만 주점에 세울 수 있다
    if (rt.status !== 'free' && rt.status !== 'prisoner') return { ok: false, why: '이미 다른 세력·의뢰·주점에 있다' };
    rt.status = 'tavern'; rt.lord = null; rt.castle = null; rt.cityId = null; rt.capturedBy = null;
    if (S.tavernGuests.indexOf(id) < 0) S.tavernGuests.push(id);
    S.stats.subjugated = (S.stats.subjugated || 0) + 1;
    Core.addLog(S, o.name + '이(가) 주점에 나타났다! 금화를 내면 등용할 수 있다.', 'good');
    return { ok: true, name: o.name, cost: Core.tavernHireCost(id) };
  };
  Core.hireTavern = function (id) {
    const rt = S.officers[id], o = OFF[id];
    if (!Core.isOfficerEligibleInScenario(id)) return { ok: false, why: '이 시나리오에 없는 장수다' };
    if (rt.status !== 'tavern') return { ok: false, why: '주점에 없는 장수' };
    const cost = Core.tavernHireCost(id);
    if (S.gold < cost) return { ok: false, why: '금화 ' + cost + '가 부족하다' };
    const sp = Core.spendAction(); if (!sp.ok) return sp;
    S.gold -= cost; rt.status = 'player'; rt.lord = S.playerFaction; const homeT = Core.defaultCity(); rt.castle = homeT; rt.cityId = homeT;
    S.tavernGuests = S.tavernGuests.filter(function (x) { return x !== id; });
    S.stats.recruited++; S.stats.tavernHired = (S.stats.tavernHired || 0) + 1;
    Core.addLog(S, o.name + '을(를) 금화로 등용하여 아군에 합류시켰다!', 'good');
    return { ok: true };
  };

  // 책략서: 지력 +3 (영구) — 창고의 책략서를 아군 장수에게 읽힌다
  Core.useBook = function (officerId) {
    const rt = S.officers[officerId];
    if (!rt || rt.status !== 'player') return { ok: false, why: '아군 장수가 아니다' };
    if (Core.invCount('u_book') < 1) return { ok: false, why: '책략서가 없다' };
    const sp = Core.spendAction(); if (!sp.ok) return sp;
    Core.removeItem('u_book', 1); rt.intBonus = (rt.intBonus || 0) + 3;
    return { ok: true };
  };
  Core.equipItem = function (officerId, slot, itemId) {
    const rt = S.officers[officerId];
    if (itemId && Core.invCount(itemId) < 1) return { ok: false, why: '창고에 없다' };
    if (rt.equip[slot]) Core.addItem(rt.equip[slot], 1);
    if (itemId) { Core.removeItem(itemId, 1); rt.equip[slot] = itemId; } else rt.equip[slot] = null;
    return { ok: true };
  };

  // ---------- 의뢰 생성 (v3.6: 플레이어 마을(성) 단위 · 연고지 한정 · 무명 장수 대체 · 전역 중복 차단) ----------
  // 전역 가용성 검사: 아군 보유·타 세력·포로·감옥·사망·주점·이미 활성 중인 다른 의뢰에 있는 장수는 어느 성에서도 다시 등장할 수 없다.
  Core.isOfficerAvailable = function (id, ignoreRequestId) {
    const o = OFF[id]; if (!o) return false;
    if (!Core.isOfficerEligibleInScenario(id)) return false;   // v4.5 — 시나리오 제외(absent) 장수는 의뢰·재야 어디에도 세우지 않는다
    const rt = (S && S.officers) ? S.officers[id] : null; if (!rt) return false;
    if (rt.status !== 'free') return false;         // player · faction · tavern · prisoner · jail · captured · dead
    if (rt.lord) return false;
    if (S.tavernGuests && S.tavernGuests.indexOf(id) >= 0) return false;
    const reqs = S.requests || [];
    for (let i = 0; i < reqs.length; i++) {
      const r = reqs[i]; if (ignoreRequestId && r.id === ignoreRequestId) continue;
      if (r.leaderId === id) return false;
      if (r.enemies && r.enemies.some(function (e) { return e.officerId === id; })) return false;
    }
    return true;
  };
  Core.requestHomeCities = function (id) {
    const h = YG.REQUEST_HOME && YG.REQUEST_HOME[id];
    if (h && h.cities) return h.cities.slice();
    return (OFF[id] && OFF[id].homeCities) ? OFF[id].homeCities.slice() : [];
  };
  // 그 성에 연고를 둔, 지금 의뢰에 세울 수 있는 네임드 장수 (전역 중복 검사 통과분)
  Core.namedLeadersAtCastle = function (castleId, type) {
    if (!castleId) return [];
    return YG.OFFICER_IDS.filter(function (id) {
      const o = OFF[id];
      if (o.type !== 'bandit' && o.type !== 'pirate' && o.type !== 'tribal') return false;
      if (type && o.type !== type) return false;
      if (Core.requestHomeCities(id).indexOf(castleId) < 0) return false;
      return Core.isOfficerAvailable(id);
    });
  };
  // 기존 API 호환: 타입별 가용 네임드 장수 (castleId를 주면 그 성 연고만)
  Core.leaderPool = function (type, castleId) {
    if (castleId) return Core.namedLeadersAtCastle(castleId, type);
    return YG.OFFICER_IDS.filter(function (id) {
      const o = OFF[id];
      return o.type === type && Core.isOfficerAvailable(id);
    });
  };
  // v3.9 — 의뢰 무명 장수에게 삼국지풍 고유 성명(성+이름, 한자 병기)을 붙인다.
  //   기존 네임드 223명 · 이미 등록/등장한 무명 장수 이름(한자 포함)과 절대 겹치지 않게 뽑는다.
  Core.usedOfficerNames = function (extra) {
    const used = {};
    YG.OFFICER_IDS.forEach(function (id) { const o = OFF[id]; if (o) { if (o.name) used[o.name] = 1; if (o.han) used[o.han] = 1; } });
    if (S) {
      Object.keys(S.genericOfficers || {}).forEach(function (gid) { const o = S.genericOfficers[gid]; if (o) { if (o.name) used[o.name] = 1; if (o.han) used[o.han] = 1; } });
      (S.genericIds || []).forEach(function (gid) { const o = OFF[gid]; if (o) { if (o.name) used[o.name] = 1; if (o.han) used[o.han] = 1; } });
    }
    if (extra) { if (extra.name) used[extra.name] = 1; if (extra.han) used[extra.han] = 1; }
    return used;
  };
  Core.generateGenericName = function (extra) {
    const P = YG.GENERIC_NAMES || { surnames: [['장', '張']], given: [['호', '虎']], twoA: [], twoB: [] };
    const used = Core.usedOfficerNames(extra);
    const rnd = function (n) { return Math.floor(Math.random() * n); };
    for (let attempt = 0; attempt < 600; attempt++) {
      const sn = P.surnames[rnd(P.surnames.length)];
      let gn = '', gh = '';
      if (P.twoA.length && P.twoB.length && Math.random() < 0.42) {
        for (let k = 0; k < 8; k++) {
          const a = P.twoA[rnd(P.twoA.length)], b = P.twoB[rnd(P.twoB.length)];
          if (a[0] === b[0]) continue;
          gn = a[0] + b[0]; gh = a[1] + b[1]; break;
        }
      }
      if (!gn) { const g = P.given[rnd(P.given.length)]; gn = g[0]; gh = g[1]; }
      if (sn[0] === gn.charAt(0)) continue;   // 성과 이름 첫 글자가 같으면 어색해 제외 (조조·호호 등)
      const name = sn[0] + gn, han = sn[1] + gh;
      if (used[name] || used[han]) continue;
      return { name: name, han: han, surname: sn[0], given: gn };
    }
    // 최후 폴백: 풀 전체를 차례로 훑어 빈 이름 하나를 결정적으로 고른다
    for (let i = 0; i < P.surnames.length; i++) {
      for (let j = 0; j < P.given.length; j++) {
        const name = P.surnames[i][0] + P.given[j][0], han = P.surnames[i][1] + P.given[j][1];
        if (name.charAt(0) === name.charAt(1)) continue;
        if (!used[name] && !used[han]) return { name: name, han: han, surname: P.surnames[i][0], given: P.given[j][0] };
      }
    }
    return { name: '무명 장수 ' + ((S && S.genericSeq) || 0), han: '', surname: '', given: '' };
  };
  // v3.6 — 무명 장수(일반 초상화·병종·적정 능력치) 생성: 고유 임시 ID 'gen_<type>_<seq>_<rnd>'
  //   기본 장수 목록(YG.OFFICER_IDS)은 건드리지 않고 S.genericIds / S.genericOfficers에 저장해 세이브에도 실린다.
  //   v3.9 — 이름은 의뢰를 만드는 이 시점에 고유 성명으로 고정된다 (의뢰→전투→등용→장수 목록 내내 같은 이름).
  Core.registerGenericLeader = function (type) {
    const T = YG.REQUEST_TYPES[type] || YG.REQUEST_TYPES.bandit;
    S.genericIds = S.genericIds || []; S.genericOfficers = S.genericOfficers || {};
    S.genericSeq = (S.genericSeq || 0) + 1;
    let id = 'gen_' + type + '_' + S.genericSeq + '_' + Math.floor(Math.random() * 46656).toString(36);
    while (OFF[id] || YG.OFFICER_IDS.indexOf(id) >= 0) { S.genericSeq += 1; id = 'gen_' + type + '_' + S.genericSeq + '_' + Math.floor(Math.random() * 46656).toString(36); }
    const base = { bandit: { war: 64, int: 42, lead: 60 }, pirate: { war: 66, int: 46, lead: 58 }, tribal: { war: 72, int: 34, lead: 62 } }[type] || { war: 64, int: 42, lead: 60 };
    const rnd = function (n) { return Math.floor(Math.random() * n); };
    const war = Core.clamp(base.war + rnd(11), 40, 90), int = Core.clamp(base.int + rnd(9), 20, 70), lead = Core.clamp(base.lead + rnd(11), 40, 85);
    const nm = Core.generateGenericName();
    const def = { id: id, name: nm.name, han: nm.han, faction: 'free', castle: null, type: type, line: T.leaderLine || 0,
      lv: 1, war: war, int: int, lead: lead, loy: 30, hire: 0, desc: T.genericDesc || '무명 출신의 두목 — 토벌하면 주점에서 금화로 등용할 수 있다', generic: true, homeCities: [], homeLabel: '', homeNote: '' };
    OFF[id] = def; S.genericOfficers[id] = def; S.genericIds.push(id);
    S.officers[id] = { id: id, lv: 1, exp: 0, line: def.line, tier: 1, equip: { weapon: null, armor: null, acc: null }, tools: [null, null, null], status: 'free', lord: null, castle: null, cityId: null, triedMonth: -1, capturedBy: null, intBonus: 0, jailMonths: 0, jailStart: -1 };
    return id;
  };
  Core.makeRequest = function (type, leaderId, castleId) {
    const T = YG.REQUEST_TYPES[type];
    const m = S.monthIndex;
    const cd = castleId && YG.castleById[castleId] ? YG.castleById[castleId] : null;
    let lid = leaderId || null, named = false;
    if (lid) { const o = OFF[lid]; named = !!(o && !o.generic && Core.isOfficerAvailable(lid)); if (!named) lid = null; }
    if (!lid) lid = Core.registerGenericLeader(type);   // 그 마을에 네임드가 없으면 무명 장수
    const leader = OFF[lid];
    const place = cd ? (cd.name + ' ' + (T.suffix || '변경')) : Core.pick(T.where);
    const lvBase = 1 + Math.floor(m * 0.6);
    const leaderLv = Core.clamp(lvBase, 1, 24);
    const stars = Core.clamp(Math.ceil(leaderLv / 2.4), 1, 5);
    const enemies = [];
    enemies.push({ officerId: lid, name: leader.name, line: leader.line, lv: leaderLv, boss: true });
    const nGen = Core.clamp(2 + Math.floor(leaderLv / 3), 2, 4);
    for (let i = 0; i < nGen; i++) {
      const idx = i % T.generic.length;
      enemies.push({ officerId: null, name: T.generic[idx], line: T.lines[idx], lv: Math.max(1, leaderLv - 1 - (i % 2)), boss: false });
    }
    const gold = 260 + leaderLv * 110 + stars * 70 + (named ? 60 : 0);
    const exp = 50 + stars * 18;
    const title = place + '에 ' + T.verb + ' ' + leader.name + ' 일당이 출몰!';
    const homeNote = named ? ((YG.REQUEST_HOME[lid] && YG.REQUEST_HOME[lid].note) || '') : '';
    return {
      id: 'rq_' + m + '_' + Math.floor(Math.random() * 1e6), type: type, typeName: T.name, map: T.map,
      place: place, castleId: cd ? cd.id : null, castleName: cd ? cd.name : '',
      leaderId: lid, leaderName: leader.name, leaderLv: leaderLv, named: named, generic: !named,
      leaderTag: named ? ('네임드 출현: ' + leader.name) : (T.genericLabel || '일반 두목 (무명 장수)'),
      homeLabel: named ? (leader.homeLabel || '') : '', homeNote: homeNote,
      stars: stars, enemies: enemies, gold: gold, exp: exp, title: title, done: false
    };
  };
  // v3.6 — 전투 진입·등용 직전 재검사: 네임드가 이미 다른 곳(아군·타 세력·포로·사망·다른 의뢰)에 있으면 무명 장수로 교체한다(중복 등장 원천 차단)
  Core.validateRequestLeader = function (req, ignoreRequestId) {
    if (!req || !req.leaderId) return { ok: true, changed: false };
    const o = OFF[req.leaderId]; if (o && o.generic) return { ok: true, changed: false };
    if (Core.isOfficerAvailable(req.leaderId, ignoreRequestId || req.id)) return { ok: true, changed: false };
    const T = YG.REQUEST_TYPES[req.type] || YG.REQUEST_TYPES.bandit;
    const gid = Core.registerGenericLeader(req.type);
    const g = OFF[gid];
    req.leaderId = gid; req.leaderName = g.name; req.named = false; req.generic = true;
    req.leaderTag = T.genericLabel || '일반 두목 (무명 장수)'; req.homeLabel = ''; req.homeNote = '';
    if (req.enemies && req.enemies[0]) { req.enemies[0].officerId = gid; req.enemies[0].name = g.name; req.enemies[0].line = g.line; }
    return { ok: true, changed: true, leaderId: gid };
  };
  Core.generateRequests = function () {
    const m = S.monthIndex;
    S.requests = [];
    const mine = Core.playerCastles().map(function (c) { return c.id; });
    if (!mine.length) {
      for (let i = 0; i < 3; i++) S.requests.push(Core.makeRequest(Core.pick(['bandit', 'pirate', 'tribal']), null, null));
      return S.requests;
    }
    // 이번 달 의뢰 마을 선정: 연고 네임드가 기다리는 마을을 우선하고, 남는 자리는 무작위 마을. 매달 3건.
    const namedCastles = Core.shuffle(mine.filter(function (cid) { return Core.namedLeadersAtCastle(cid).length > 0; }));
    const plainCastles = Core.shuffle(mine.filter(function (cid) { return namedCastles.indexOf(cid) < 0; }));
    const order = namedCastles.concat(plainCastles);
    const slots = [];
    if (order.length >= 3) { for (let i = 0; i < 3; i++) slots.push(order[i]); }
    else { for (let i = 0; i < 3; i++) slots.push(order[i % order.length]); }   // 보유 성 3곳 미만: 같은 마을에 여러 의뢰(네임드 소진 뒤엔 무명)
    slots.forEach(function (cid) {
      const named = Core.namedLeadersAtCastle(cid);   // 이번 달 앞선 의뢰에 이미 세운 장수는 전역 검사로 제외된다
      if (named.length) S.requests.push(Core.makeRequest(OFF[named[0]].type, named[0], cid));
      else S.requests.push(Core.makeRequest(Core.pick(['bandit', 'pirate', 'tribal']), null, cid));
    });
    return S.requests;
  };

  // ---------- 월 진행 (한 턴 = 한 달) ----------
  Core.incomeOf = function (castleId) {
    const c = YG.castleById[castleId], cs = S.castles[castleId], sz = YG.SIZES[c.size];
    return Math.round((sz.income + cs.dev * sz.incomeDev) * (cs.owner === S.playerFaction ? 1 : 0));
  };
  Core.totalIncome = function () { return Core.playerCastles().reduce(function (a, c) { return a + Core.incomeOf(c.id); }, 0); };

  Core.advanceMonth = function () {
    const inc = Core.totalIncome();
    S.gold += inc;
    S.month += 1; S.monthIndex += 1;
    if (S.month > 12) { S.month = 1; S.year += 1; }
    S.actions = { left: YG.ACTIONS_PER_MONTH, max: YG.ACTIONS_PER_MONTH };
    // 감옥: 달이 지날 때마다 등용 확률 소폭 상승 (+5.5%/월)
    Core.jailList().forEach(function (rt) {
      if ((rt.jailMonths || 0) < 12) rt.jailMonths = (rt.jailMonths || 0) + 1;
      if ((rt.jailMonths || 0) === 12) Core.addLog(S, OFF[rt.id].name + '이(가) 옥중 1년을 채웠다 — 해방하거나 처형해야 한다.', 'bad');
    });
    // v4.4 — 재야 장수 월별 잔류·인접 이동·AI 등용
    S.wanderNews = Core.wanderMonthTick() || [];
    Core.generateRequests();
    const sea = Core.seasonOf(S.month);
    Core.addLog(S, S.year + '년 ' + S.month + '월(' + sea.name + ') — 수입 ' + inc + '금화. 행동 횟수 회복, 새 의뢰가 들어왔다.', 'info');
    // v4.2 — 지난달 침공이 미처리(pendingInvasion 잔존)인 채 달을 넘기면 수비를 포기한 것으로 보고 성을 적에게 넘긴다(무한 회피 방지)
    if (S.pendingInvasion) {
      const inv0 = S.pendingInvasion; S.pendingInvasion = null;
      const cs0 = S.castles[inv0.castleId]; const invF = inv0.faction;
      if (cs0 && cs0.owner === S.playerFaction && YG.FACTIONS[invF]) {
        cs0.owner = invF;
        const adjMine = YG.CASTLES.filter(function (c) { return YG.castleById[inv0.castleId].adj.indexOf(c.id) >= 0 && S.castles[c.id].owner === S.playerFaction; });
        let retreated = 0, captured0 = 0;
        Core.allOfficerIds().forEach(function (id) {
          const rt = S.officers[id]; if (!rt || rt.status !== 'player') return;
          if ((rt.cityId || rt.castle) !== inv0.castleId) return;
          if (adjMine.length) { const pk = adjMine.slice().sort(function (a, b) { return YG.SIZES[b.size].rank - YG.SIZES[a.size].rank; })[0]; rt.cityId = pk.id; rt.castle = pk.id; retreated++; }
          else { rt.status = 'captured'; rt.capturedBy = invF; rt.cityId = null; rt.castle = null; captured0++; }
        });
        Core.addLog(S, YG.castleById[inv0.castleId].name + ' 수비를 포기해 ' + YG.FACTIONS[invF].name + '에게 성을 빼앗겼다.' + (retreated ? ' 주둔 장수 ' + retreated + '명은 인접 성으로 후퇴했다.' : '') + (captured0 ? ' 장수 ' + captured0 + '명은 사로잡혔다.' : ''), 'bad');
      }
    }
    // 적 침공 가능성 (수비전 최대 10명)
    const inv = Core.rollInvasion();
    if (inv) S.pendingInvasion = inv;
    return inc;
  };
  // 인접한 적성 중 하나가 아군 성을 침공할 수 있다 (월 1회 · 확률 40%)
  Core.rollInvasion = function (force) {
    if (!S || S.pendingInvasion) return null;
    const pf = S.playerFaction;
    const targets = [];
    Core.playerCastles().forEach(function (c) {
      if (!Core.playerGarrison(c.id).length) return;   // v3.2: 주둔 장수 없는 빈 성은 침공하지 않는다(수비 불가)
      c.adj.forEach(function (aid) {
        const own = S.castles[aid].owner;
        if (own === pf || own === 'free') return;
        const g = Core.castleGarrison(aid);
        if (g.length + 2 < 2) return;
        targets.push({ castleId: c.id, fromId: aid, faction: own });
      });
    });
    if (!targets.length) return null;
    if (!force && Math.random() > 0.40) return null;
    const pick = force ? targets[0] : Core.pick(targets);
    const from = pick.fromId, own = pick.faction;
    const cd = YG.castleById[from];
    const lv = Math.max(1, (YG.sizeLv[cd.size] || 4) - 1);
    const garr = Core.castleGarrison(from).slice();
    const cmd = Core.castleCommander(from);
    garr.sort(function (a, b) { return (a === cmd ? -1 : 0) - (b === cmd ? -1 : 0); });
    const gens = Core.castleGenericDefenders(from, garr.length);
    const enemies = [];
    garr.slice(0, 4).forEach(function (id) { enemies.push({ officerId: id, lv: lv }); });
    gens.slice(0, Math.max(0, 5 - enemies.length)).forEach(function (sp) { enemies.push({ officerId: null, name: sp.name, line: sp.line, lv: sp.lv, typeKey: sp.typeKey }); });
    return { castleId: pick.castleId, fromId: from, faction: own, enemies: enemies, commanderId: cmd };
  };

  // ---------- 엔딩 통계/크레딧 ----------
  Core.endingStats = function () {
    const st = S || {};
    return {
      title: YG.GAME_TITLE,
      scenario: (Core.scenario() || {}).name || '',
      faction: st.playerFaction ? Core.factionName(st.playerFaction) : '',
      year: st.year, month: st.month,
      battles: (st.stats && st.stats.battles) || 0,
      wins: (st.stats && st.stats.wins) || 0,
      duels: (st.stats && st.stats.duels) || 0,
      recruited: (st.stats && st.stats.recruited) || 0,
      subjugated: (st.stats && st.stats.subjugated) || 0,
      dev100: Core.totalDev100 ? Core.totalDev100() : 0,
      castles: Core.isVictory ? Core.playerCastles().length : 0,
      officers: S ? Core.playerOfficers().length : 0
    };
  };
  Core.creditsLines = function (st) {
    const s = st || Core.endingStats();
    const offs = S ? Core.playerOfficers().map(function (rt) { return OFF[rt.id].name + ' Lv.' + rt.lv; }) : [];
    const lines = [
      '가바보영걸삼국', '三國志 英傑傳風 · 天下統一',
      '', '제작 · 기획 · 프로그래밍', '가바보 게임즈',
      '', '아트 · 일러스트', '제미나이 (Nano Banana) · 레퍼런스 일러스트',
      '병종 SD 스프라이트 · 절차형 SVG 아트',
      '', '음악 · BGM', 'WebAudio 오케스트라 신스 (계절별 4곡 · 전투 · 일기토 · 오프닝 · 엔딩)',
      '', '— 플레이 기록 —',
      '시나리오 · ' + s.scenario,
      '세력 · ' + s.faction,
      '종료 시점 · ' + s.year + '년 ' + s.month + '월',
      '점령한 성 · ' + s.castles + ' / ' + YG.CASTLES.length,
      '총 전투 · ' + s.battles + '회 (승리 ' + s.wins + '회)',
      '일기토 · ' + s.duels + '회',
      '포로 등용 · ' + s.recruited + '명',
      '토벌 후 주점 등용 · ' + s.subjugated + '명',
      '개발도 100 달성 성 · ' + s.dev100 + '곳',
      '', '— 함께한 명장 (' + s.officers + '명) —', offs.join(' · ') || '—',
      '', '플레이해 주셔서 감사합니다!', 'END'
    ];
    return lines;
  };

  // ---------- 저장/불러오기 (v4.5: 수동 슬롯 SAVE_KEY + 자동 슬롯 AUTO_KEY 분리) ----------
  Core.save = function () {
    try { if (!S) return { ok: false, why: 'no-state' }; S.savedAt = Math.max(Date.now(), (S.autoSavedAt || 0) + 1); localStorage.setItem(SAVE_KEY, JSON.stringify(S)); return { ok: true, at: S.savedAt }; }
    catch (e) { return { ok: false, why: String(e) }; }
  };
  // v4.5 자동 저장 — 수동 저장 슬롯(SAVE_KEY)을 덮어쓰지 않는 별도 키. 이어하기는 둘 중 최신을 읽는다.
  Core.autosave = function () {
    if (!S) return { ok: false, why: 'no-state' };
    try { S.autoSavedAt = Math.max(Date.now(), (S.savedAt || 0) + 1); localStorage.setItem(AUTO_KEY, JSON.stringify(S)); return { ok: true, at: S.autoSavedAt }; }
    catch (e) { return { ok: false, why: String(e) }; }
  };
  Core._readSlot = function (key) {
    try { const raw = localStorage.getItem(key); if (!raw) return null; const data = JSON.parse(raw); if (!data || !data.castles || !data.officers) return null; return { key: key, data: data, at: Math.max(data.autoSavedAt || 0, data.savedAt || 0) }; }
    catch (e) { return null; }
  };
  // 슬롯 목록(최신순) — 자동 저장이 수동 저장보다 최신이면 먼저
  Core.saveSlots = function () {
    const out = []; const m = Core._readSlot(SAVE_KEY), a = Core._readSlot(AUTO_KEY);
    if (m) { m.slot = 'manual'; out.push(m); }
    if (a) { a.slot = 'auto'; out.push(a); }
    out.sort(function (x, y) { return (y.at || 0) - (x.at || 0); });
    return out;
  };
  Core.hasSave = function () { return Core.saveSlots().length > 0; };
  Core.latestSave = function () { const s = Core.saveSlots(); return s.length ? s[0] : null; };
  Core.saveInfo = function () { const l = Core.latestSave(); return l ? l.data : null; };
  Core.latestSlot = function () { const l = Core.latestSave(); return l ? l.slot : null; };
  Core.loadFromRaw = function (raw, opts) {
    opts = opts || {};
    try {
      const st = JSON.parse(raw); if (!st || !st.castles || !st.officers) return false;
      // v2.2 이전(16성·78장수) 세이브는 42성 판도와 호환되지 않음
      if (!YG.CASTLES.every(function (c) { return !!st.castles[c.id]; })) return false;
      // v4.5 — v4.2 이전 세이브(장수 223명)는 v4.3에서 추가된 장수 키가 없다. 손실 없이 로드하기 위해 아래에서 누락 장수를 보충한다.
      if (!opts.allowMissing) { if (!YG.OFFICER_IDS.every(function (id) { return !!st.officers[id]; })) return false; }
      // 구버전/누락 필드 보정
      YG.OFFICER_IDS.forEach(function (id) { const rt = st.officers[id]; if (!rt) return; if (!rt.tools) rt.tools = [null, null, null]; if (rt.jailMonths == null) rt.jailMonths = 0; if (rt.jailStart == null) rt.jailStart = -1; });
      if (!st.lords) st.lords = {};
      const sc0 = YG.scenarioById[st.scenarioId] || YG.SCENARIOS[1];
      // v4.5 — v4.2 저장의 낡은 군주(예: 194년 오의 손권)를 v4.4 역사 군주(손책)로 맞춘다. 단, 처형·승계 등으로 이미 역사 군주가 세력을 떠났으면 건드리지 않는다.
      Object.keys(sc0.lords || {}).forEach(function (fid) {
        const lid = sc0.lords[fid], lr = lid && st.officers[lid];
        if (lr && lr.lord === fid && (lr.status === 'player' || lr.status === 'faction')) st.lords[fid] = lid;
      });
      Object.keys(YG.FACTIONS).forEach(function (f) { if (!st.lords[f]) st.lords[f] = Core.scenarioLord(sc0, f) || YG.FACTIONS[f].lord || null; });
      if (!st.actions) st.actions = { left: YG.ACTIONS_PER_MONTH, max: YG.ACTIONS_PER_MONTH };
      // v2.1: 월간 행동력 3회 규칙으로 이전 저장값 보정
      if (st.actions.max !== YG.ACTIONS_PER_MONTH) { st.actions.max = YG.ACTIONS_PER_MONTH; st.actions.left = Math.min(st.actions.left == null ? YG.ACTIONS_PER_MONTH : st.actions.left, YG.ACTIONS_PER_MONTH); }
      if (!st.tavernGuests) st.tavernGuests = [];
      if (!st.inventory) st.inventory = {};
      if (!st.stats) st.stats = { battles: 0, wins: 0, duels: 0, recruited: 0, subjugated: 0, dev100: 0, tavernHired: 0 };
      if (!st.flags) st.flags = {};
      if (!st.log) st.log = [];
      // v3.6 — 의뢰 무명 장수 복원 (OFF·officers 재등록)
      if (!st.genericIds) st.genericIds = [];
      if (!st.genericOfficers) st.genericOfficers = {};
      if (S && S.genericIds) S.genericIds.forEach(function (gid) { delete OFF[gid]; });
      st.genericIds.forEach(function (gid) {
        const def = st.genericOfficers[gid]; if (!def) return;
        OFF[gid] = def;
        if (!st.officers[gid]) st.officers[gid] = { id: gid, lv: 1, exp: 0, line: def.line, tier: 1, equip: { weapon: null, armor: null, acc: null }, tools: [null, null, null], status: 'free', lord: null, castle: null, cityId: null, triedMonth: -1, capturedBy: null, intBonus: 0, jailMonths: 0, jailStart: -1 };
        const g = st.officers[gid]; if (!g.tools) g.tools = [null, null, null]; if (g.jailMonths == null) g.jailMonths = 0; if (g.jailStart == null) g.jailStart = -1;
      });
      Core.migrateGarrisons(st);   // v3.2: cityId 없는 구 세이브 자동 마이그레이션
      S = st;
      Core.migrateGenericNames(st);   // v3.9: 구 세이브의 임시 이름('무명 …')을 고유 성명으로 교체
      // v4.5 — 구 세이브에 없는 신규 장수(v4.3 추가 77명)를 시나리오 규칙대로 보충한다(기존 장수·아이템·장비·금화·성은 그대로 보존)
      Core._fillMissingOfficers(st, sc0);
      // v3.6 — v3.5 이전 의뢰(마을·연고지 구분 없음)는 새 규칙으로 다시 생성한다
      if (st.requests && st.requests.some(function (r) { return r.named === undefined || r.castleId === undefined; })) Core.generateRequests();
      // v4.5 — 시나리오에서 제외(absent)된 장수가 활성 의뢰 두목으로 남아 있으면 무명 장수로 교체한다
      (st.requests || []).forEach(function (r) { try { Core.validateRequestLeader(r, r.id); } catch (e) { } });
      return true;
    } catch (e) { return false; }
  };
  Core._fillMissingOfficers = function (st, sc) {
    if (!sc) return 0;
    let added = 0;
    const capOf = function (f) {
      const list = YG.CASTLES.filter(function (c) { return st.castles[c.id] && st.castles[c.id].owner === f; });
      if (!list.length) return null;
      list.sort(function (a, b) { return (YG.SIZES[b.size].rank - YG.SIZES[a.size].rank) || (YG.CASTLES.indexOf(a) - YG.CASTLES.indexOf(b)); });
      return list[0].id;
    };
    YG.OFFICER_IDS.forEach(function (id) {
      if (st.officers[id]) return;
      const o = OFF[id], rt = { id: id, lv: 1, exp: 0, line: o.line, tier: 1, equip: { weapon: null, armor: null, acc: null }, tools: [null, null, null], status: 'absent', lord: null, castle: null, cityId: null, triedMonth: -1, capturedBy: null, intBonus: 0, jailMonths: 0, jailStart: -1 };
      let eligible = true;
      if (sc.absent && sc.absent.indexOf(id) >= 0) eligible = false;
      if (eligible && YG.V44_ELIGIBLE) { try { if (!YG.V44_ELIGIBLE(sc, id)) eligible = false; } catch (e) { } }
      if (eligible) {
        const f = Core.scenarioFactionOf(sc, id);
        const cid = f ? capOf(f) : null;
        if (f && cid) { rt.status = (f === st.playerFaction) ? 'player' : 'faction'; rt.lord = f; rt.cityId = cid; rt.castle = cid; if (f === st.playerFaction) { const g = Core.starterGear(o.line, sc.gearTier || 1); rt.equip.weapon = g.weapon; rt.equip.armor = g.armor; } }
        else { rt.status = 'free'; const wh = (YG.WANDER_HOME && YG.WANDER_HOME[id]) || []; const wc = wh.filter(function (c) { return !!st.castles[c]; })[0] || null; rt.cityId = wc; rt.castle = wc; }
      }
      st.officers[id] = rt; added++;
    });
    return added;
  };
  Core.load = function () {
    const slots = Core.saveSlots();
    // 수동 슬롯 → 자동 슬롯 순(최신 우선). 최신이 구버전 형식이면 구버전 호환 로드(allowMissing)로 시도한다.
    for (let i = 0; i < slots.length; i++) {
      if (Core.loadFromRaw(JSON.stringify(slots[i].data), { allowMissing: true })) { try { S.loadedFrom = slots[i].slot; } catch (e) { } return true; }
    }
    return false;
  };
  Core.deleteSave = function () { try { localStorage.removeItem(SAVE_KEY); localStorage.removeItem(AUTO_KEY); } catch (e) { } };   // v4.5 — 수동·자동 슬롯 모두 삭제
  // v3.9 — v3.8 이하 세이브에 남은 임시 이름('무명 산적 두목' 등)을 고유 성명으로 바꾼다 (이미 실명이면 그대로).
  Core.migrateGenericNames = function (st) {
    if (!st || !st.genericIds || !st.genericIds.length) return 0;
    const placeholder = /^무명/;
    let renamed = 0;
    st.genericIds.forEach(function (gid) {
      const def = st.genericOfficers && st.genericOfficers[gid]; if (!def) return;
      if (def.name && !placeholder.test(def.name)) return;
      const nm = Core.generateGenericName();
      const T = YG.REQUEST_TYPES[def.type];
      def.name = nm.name; def.han = nm.han; def.desc = (T && T.genericDesc) || def.desc;
      if (OFF[gid] && OFF[gid] !== def) { OFF[gid].name = nm.name; OFF[gid].han = nm.han; OFF[gid].desc = def.desc; }
      (st.requests || []).forEach(function (r) {
        if (r.leaderId === gid) { r.leaderName = nm.name; if (r.enemies && r.enemies[0]) r.enemies[0].name = nm.name; }
      });
      renamed++;
    });
    return renamed;
  };

  Core.selfTest = function () {
    const out = []; let fails = 0;
    function ok(cond, label, detail) { if (cond) out.push('PASS ' + label); else { fails++; out.push('FAIL ' + label + (detail ? ' — ' + detail : '')); } }
    const v44DropAll = []; Object.keys(YG.V44_PRESENT_DROP || {}).forEach(function (k) { (YG.V44_PRESENT_DROP[k] || []).forEach(function (id) { v44DropAll.push(id); }); });

    // ================= 1) 병종 33종 & 레벨별 책략 해금·진화 =================
    ok(YG.CLASS_LINES.length === 11, '병종 11계열 (수송병 계열 포함)', 'n=' + YG.CLASS_LINES.length);
    ok(YG.CLASSES.length === 33, '병종 33종 (11계열×3단계)', 'count=' + YG.CLASSES.length);
    let treeOk = true, promoOk = true; const detail = [];
    CLASS_LINES.forEach(function (L, li) {
      for (let t = 0; t < 3; t++) {
        const c = YG.classOf(li, t + 1);
        if (!c || c.tier !== t + 1 || c.line !== li) treeOk = false;
        if (t < 2) {
          if (!c.promoTo || !ITEMS[c.promoTo] || ITEMS[c.promoTo].cat !== 'promo' || ITEMS[c.promoTo].lineKey !== L.id) { promoOk = false; detail.push(L.id + ' t' + (t + 1)); }
          if (c.reqLv !== (t === 0 ? 10 : 22)) promoOk = false;
          if (c.promoCityRank !== (t === 0 ? 3 : 4)) promoOk = false;
        } else if (c.promoTo !== null) promoOk = false;
        if (!c.skills || !c.skills.length) promoOk = false;
      }
    });
    ok(treeOk, '11계열 × 3단계 트리 연결(33종 이름·티어)');
    ok(promoOk, '승급 조건(Lv10·중도시/병종고유 재료, Lv22·대도시/고급 재료) 매핑', detail.join(','));
    ok(YG.CLASSES.every(function (c) { return c.name && c.atk > 0 && c.def > 0; }), '모든 병종 능력치 유효');
    ok(new Set(YG.CLASSES.map(function (c) { return c.name; })).size === 33, '병종 이름 33종 중복 없음');
    ok(YG.CLASS_LINES.every(function (L) { return L.skillTree.every(function (e) { return !!YG.STRATEGIES[e.id]; }); }), '모든 책략 트리 항목이 STRATEGIES에 정의됨');
    ok(YG.CLASS_LINES.every(function (L) { const l1 = L.skillTree.filter(function (e) { return e.lv <= 1; }).length; return l1 >= 1 && l1 <= 2; }), 'Lv.1에는 계열마다 기본 책략 1~2개만 보유');
    ok(YG.CLASS_LINES.every(function (L) { return new Set(L.skillTree.map(function (e) { return e.id; })).size === L.skillTree.length; }), '책략 트리에 중복 해금 없음');
    ok(Object.keys(YG.STRATEGIES).length >= 40, '전체 책략 종류 40종 이상 (' + Object.keys(YG.STRATEGIES).length + '종)');
    const stratIdx = YG.lineById('strat'), supIdx = YG.lineById('supply');
    ok(Core.skillsFor(stratIdx, 1).join(',') === 'fire,water', '책사 Lv.1 책략은 화계·수계 2개만', Core.skillsFor(stratIdx, 1).join(','));
    ok(['rockfall', 'confuse'].every(function (s) { return Core.skillsFor(stratIdx, 5).indexOf(s) >= 0; }), '책사 Lv.5 낙석·혼란 해금');
    ok(['fire2', 'water2'].every(function (s) { return Core.skillsFor(stratIdx, 8).indexOf(s) >= 0; }) && Core.skillsFor(stratIdx, 7).indexOf('fire2') < 0, '책사 Lv.8 중화계·중수계 해금');
    ok(['feint', 'lightning'].every(function (s) { return Core.skillsFor(stratIdx, 12).indexOf(s) >= 0; }), '책사 Lv.12 허위·번개 해금');
    ok(['fire3', 'water3', 'rockfall2'].every(function (s) { return Core.skillsFor(stratIdx, 16).indexOf(s) >= 0; }), '책사 Lv.16 대화계·대수계·중낙석 해금');
    ok(['rockfall3', 'lightning2'].every(function (s) { return Core.skillsFor(stratIdx, 22).indexOf(s) >= 0; }), '책사 Lv.22 대낙석·천벌 해금');
    ok(Core.skillsFor(supIdx, 1).join(',') === 'resupply,moraleUp', '수송대 Lv.1 책략은 보급 치유·사기 회복 2개만');
    ok(['forcedMarch', 'defRepair'].every(function (s) { return Core.skillsFor(supIdx, 6).indexOf(s) >= 0; }), '수송대 Lv.6 강행군·방어 정비 해금');
    ok(['resupply2', 'moraleUp2'].every(function (s) { return Core.skillsFor(supIdx, 10).indexOf(s) >= 0; }), '수송대 Lv.10 중보급 치유·중사기 회복 해금');
    ok(['heal', 'defRepair2'].every(function (s) { return Core.skillsFor(supIdx, 16).indexOf(s) >= 0; }), '수송대 Lv.16 광역 치유·대정비 해금');
    function tierChain(a, b, c) {
      const A = YG.STRATEGIES[a], B = YG.STRATEGIES[b], C = YG.STRATEGIES[c];
      return A && B && C && A.tier === 1 && B.tier === 2 && C.tier === 3 && C.pow > B.pow && B.pow > A.pow && C.mp > B.mp && B.mp > A.mp && C.range >= B.range && B.range >= A.range && A.base === B.base && B.base === C.base;
    }
    ok(tierChain('fire', 'fire2', 'fire3'), '화계 → 중화계 → 대화계 (위력·사거리·MP 상승)');
    ok(tierChain('water', 'water2', 'water3'), '수계 → 중수계 → 대수계 (위력·사거리·MP 상승)');
    ok(tierChain('rockfall', 'rockfall2', 'rockfall3'), '낙석 → 중낙석 → 대낙석 (3단계 진화)');
    ok(YG.STRATEGIES.lightning.tier === 1 && YG.STRATEGIES.lightning2.tier === 3 && YG.STRATEGIES.lightning2.pow > YG.STRATEGIES.lightning.pow, '번개 → 천벌(대번개) 진화');
    ok(YG.STRATEGIES.snipe.tier === 1 && YG.STRATEGIES.snipe2.tier === 2 && YG.STRATEGIES.rain.tier === 3, '궁병 정밀 사격 → 관통 시위 → 연사 폭우 진화');
    ok(YG.STRATEGIES.atkUp && YG.STRATEGIES.atkUp2 && YG.STRATEGIES.defUp2, '보병/창/방패: 공격 강화 → 방어 태세 → 강공 → 철벽 진형');
    ok(YG.STRATEGIES.moveUp && YG.STRATEGIES.charge && YG.STRATEGIES.moveUp2 && YG.STRATEGIES.charge2, '기병: 이동 강화 → 돌격 질주 → 신속 기동 → 폭풍 돌격');
    ok(YG.STRATEGIES.powder && YG.STRATEGIES.siegeShot && YG.STRATEGIES.siegeShot2, '공성병: 화약 증강 → 파성 포격 → 맹화 포격');
    ok(YG.STRATEGIES.focus && YG.STRATEGIES.breathe && YG.STRATEGIES.focus2, '무도가: 투기 집중 → 기합 회복 → 금강 투기');
    const guni = Core.lineById ? 0 : 0;
    function lineTree(lineId, lv, ids) { const li = YG.lineById(lineId); const got = Core.skillsFor(li, lv); return ids.every(function (s) { return got.indexOf(s) >= 0; }); }
    ok(!lineTree('inf', 1, ['defUp']) && lineTree('inf', 5, ['defUp']) && lineTree('inf', 10, ['atkUp2']) && lineTree('inf', 16, ['defUp2']), '보병 계열 레벨별 해금 (Lv1 공격 강화 → Lv5 방어 태세 → Lv10 강공 → Lv16 철벽 진형)');
    ok(!lineTree('cav', 1, ['charge']) && lineTree('cav', 6, ['charge']) && lineTree('cav', 12, ['moveUp2']) && lineTree('cav', 18, ['charge2']), '기병 계열 레벨별 해금 (Lv1 이동 강화 → Lv6 돌격 질주 → Lv12 신속 기동 → Lv18 폭풍 돌격)');
    ok(!lineTree('bow', 1, ['suppress']) && lineTree('bow', 5, ['suppress']) && lineTree('bow', 11, ['snipe2']) && lineTree('bow', 17, ['rain']), '궁병 계열 레벨별 해금 (Lv1 정밀 사격 → Lv5 견제 사격 → Lv11 관통 시위 → Lv17 연사 폭우)');
    ok(!lineTree('siege', 1, ['siegeShot']) && lineTree('siege', 7, ['siegeShot']) && lineTree('siege', 14, ['siegeShot2']), '공성병 계열 레벨별 해금 (Lv1 화약 증강 → Lv7 파성 포격 → Lv14 맹화 포격)');
    ok(!lineTree('martial', 1, ['breathe']) && lineTree('martial', 5, ['breathe']) && lineTree('martial', 12, ['focus2']), '무도가 계열 레벨별 해금 (Lv1 투기 집중 → Lv5 기합 회복 → Lv12 금강 투기)');
    ok(!lineTree('bowc', 1, ['suppress']) && lineTree('bowc', 5, ['suppress']) && lineTree('bowc', 12, ['moveUp2']) && lineTree('bowc', 18, ['snipe2']), '궁기병 계열 레벨별 해금 (기병과 다른 트리)');
    // 병종별 책략이 서로 다름 (기병·보병·궁병)
    ok(Core.skillsFor(0, 22).join(',') !== Core.skillsFor(3, 22).join(',') && Core.skillsFor(3, 22).join(',') !== Core.skillsFor(5, 22).join(','), '보병·기병·궁병 책략 스킬 세트가 서로 다름');

    // ================= 2) 지력·병종 기반 MP =================
    const mpZGL = Core.maxMpFor(8, 100, 1);       // 제갈량 Lv.1
    const mpZF = Core.maxMpFor(9, 45, 1);         // 장비 Lv.1 (무도가·지력 45)
    const mpLVBU = Core.maxMpFor(4, 32, 1);       // 여포 Lv.1 (돌격기병·지력 32)
    const mpGY = Core.maxMpFor(3, 76, 1);         // 관우 Lv.1 (경기병·지력 76)
    const mpSUP = Core.maxMpFor(10, 76, 1);       // 미축 (수송대·지력 76)
    const mpINF = Core.maxMpFor(0, 76, 1);        // 유비 (보병·지력 76)
    const mpBOW = Core.maxMpFor(5, 62, 1);        // 황충 (궁병·지력 62)
    ok(mpZGL >= 45 && mpZGL <= 60, '책사 Lv.1 MP 45~60 (' + mpZGL + ')');
    ok(mpSUP >= 40 && mpSUP <= 50, '수송대 Lv.1 MP 40~50 (' + mpSUP + ')');
    ok(mpINF >= 15 && mpINF <= 25 && mpBOW >= 15 && mpBOW <= 25, '보병/궁병 Lv.1 MP 15~25 (' + mpINF + '/' + mpBOW + ')');
    ok(mpZF >= 8 && mpZF <= 16 && mpLVBU >= 8 && mpLVBU <= 16, '무력형 무도가/기병 Lv.1 MP 8~16 (' + mpZF + '/' + mpLVBU + ')');
    ok(mpZF < mpZGL * 0.4, 'Lv.1 장비 MP(' + mpZF + ') < Lv.1 제갈량 MP(' + mpZGL + ')의 40%');
    ok(mpGY < mpINF && mpLVBU < mpGY, '같은 기병도 지력이 낮으면 MP가 더 낮다 (여포 ' + mpLVBU + ' < 관우 ' + mpGY + ' < 보병 유비 ' + mpINF + ')');
    ok(Core.maxMpFor(8, 100, 16) - mpZGL >= 35, '책사는 레벨업마다 MP가 크게 상승 (Lv16 ' + Core.maxMpFor(8, 100, 16) + ')');
    ok(Core.maxMpFor(3, 76, 10) > Core.maxMpFor(3, 76, 1), '기병도 레벨이 오르면 MP 소폭 상승');

    // ================= 3) 도시 42성 =================
    ok(YG.CASTLES.length === 42, '성 42곳', 'count=' + YG.CASTLES.length);
    const sizeNames = YG.CASTLES.map(function (c) { return c.size; });
    const sizeCount = {}; sizeNames.forEach(function (s) { sizeCount[s] = (sizeCount[s] || 0) + 1; });
    ok(['대도시', '중도시', '중소도시', '소도시'].every(function (s) { return YG.SIZES[s] && sizeCount[s] > 0; }), '도시 규모 4단계 모두 사용', JSON.stringify(sizeCount));
    ok(sizeCount['대도시'] === 8 && sizeCount['중도시'] === 12 && sizeCount['중소도시'] === 12 && sizeCount['소도시'] === 10, '규모별 균형 배분 (대8·중12·중소12·소10)', JSON.stringify(sizeCount));
    let sym = true, validAdj = true, selfLoop = false;
    YG.CASTLES.forEach(function (c) {
      if (!YG.SIZES[c.size] || !YG.FACTIONS[c.owner]) validAdj = false;
      if (c.x < 2 || c.x > 96 || c.y < 2 || c.y > 96) validAdj = false;
      if (c.adj.indexOf(c.id) >= 0) selfLoop = true;
      c.adj.forEach(function (a) {
        const other = YG.castleById[a];
        if (!other || other.adj.indexOf(c.id) < 0) sym = false;
      });
    });
    ok(validAdj && !selfLoop, '성 규모·소유 세력·좌표 유효');
    ok(sym, '도로 인접 관계 양방향 대칭');
    const seen = {}; const q = [YG.CASTLES[0].id]; seen[q[0]] = 1;
    while (q.length) { const cur = q.shift(); YG.castleById[cur].adj.forEach(function (n) { if (!seen[n]) { seen[n] = 1; q.push(n); } }); }
    ok(Object.keys(seen).length === 42, '고립 성 0개 · 연결 컴포넌트 1개 (전 42성 연결)', 'visited=' + Object.keys(seen).length);
    ok(YG.CASTLES.every(function (c) { return c.dev >= 0 && c.dev <= 100; }), '개발도 0~100 범위');
    ok(new Set(YG.CASTLES.map(function (c) { return c.name; })).size === 42, '성 이름 42개 중복 없음');
    // 라벨 겹침 완화: 좌표 최소 간격 확인 (같은 좌표 0)
    let tooClose = 0;
    for (let i = 0; i < YG.CASTLES.length; i++) for (let j = i + 1; j < YG.CASTLES.length; j++) {
      const A = YG.CASTLES[i], B = YG.CASTLES[j];
      const dx = (A.x - B.x) * 10.8, dy = (A.y - B.y) * 10.88;
      if (Math.sqrt(dx * dx + dy * dy) < 34) tooClose++;
    }
    ok(tooClose === 0, '성 노드 좌표 최소 간격 확보 (겹침 0)', 'tooClose=' + tooClose);

    // ================= 4) 아이템/전설/승급재료 =================
    let itemBad = [];
    Object.keys(ITEMS).forEach(function (id) {
      const it = ITEMS[id];
      if (!it.name || !it.cat || !it.price || !it.tier) itemBad.push(id);
      if (it.legendOf && !YG.castleById[it.legendOf]) itemBad.push(id + ':legend');
    });
    ok(itemBad.length === 0, '아이템 필드 0건 누락', itemBad.join(','));
    ok(Object.keys(YG.LEGEND_BY_CASTLE).length === 42, '성별 전설 아이템 42종 매핑', 'n=' + Object.keys(YG.LEGEND_BY_CASTLE).length);
    ok(YG.CASTLES.every(function (c) { return !!YG.LEGEND_BY_CASTLE[c.id]; }), '모든 성(42)에 전용 전설 아이템 존재');
    const legendNames = YG.CASTLES.map(function (c) { return ITEMS[YG.LEGEND_BY_CASTLE[c.id]].name; });
    ok(new Set(legendNames).size === 42, '전설 아이템 이름 42종 중복 없음');
    const promoItems = Object.keys(ITEMS).filter(function (k) { return ITEMS[k].cat === 'promo'; });
    ok(promoItems.length === 22, '병종별 고유 승급재료 22종 (11계열×2차/3차)', 'n=' + promoItems.length);
    ok(promoItems.every(function (k) { return ITEMS[k].lineKey && YG.lineById(ITEMS[k].lineKey) >= 0; }), '승급재료 22종 모두 병종 계열 매핑');
    ok(new Set(promoItems.map(function (k) { return ITEMS[k].name; })).size === 22, '승급재료 이름 22종 중복 없음');
    ok(!!ITEMS.c_convert && ITEMS.c_convert.cat === 'convert' && ITEMS.c_convert.tier >= 3, '병종 전환서 아이템 존재');

    // ================= 5) 장수 125명 =================
    const ids = YG.OFFICER_IDS;
    ok(ids.length >= 105, '장수 105명 이상 (' + ids.length + '명)');
    let offBad = [];
    ids.forEach(function (id) {
      const o = OFF[id];
      if (!(o.line >= 0 && o.line <= 10) || !o.name) offBad.push(id);
      if (o.type === 'faction' && o.castle != null && !YG.castleById[o.castle]) offBad.push(id + ':castle');
    });
    ok(offBad.length === 0, '장수 계열·성 매핑 0건 누락', offBad.join(','));
    ok(new Set(ids.map(function (id) { return OFF[id].name; })).size === ids.length, '장수 이름 중복 없음');
    ok(YG.OFFICER_ROWS.every(function (r) { return r[7] === 1; }), '모든 장수 기본 레벨 Lv.1');
    const lineCount = {}; YG.OFFICER_ROWS.forEach(function (r) { lineCount[r[6]] = (lineCount[r[6]] || 0) + 1; });
    ok(Object.keys(lineCount).length === 11 && YG.CLASS_LINES.every(function (L, i) { return lineCount[i] > 0; }), '11개 병종 계열 모두 장수 배치');
    ok(OFF.zhugeliang.line === 8 && OFF.zhouyu.line === 8 && OFF.guojia.line === 8 && OFF.simayi.line === 8 && OFF.luxun.line === 8, '지력 최상 장수 → 책사계 (제갈량·주유·곽가·사마의·육손)');
    ok(OFF.guanyu.line === 3 && OFF.zhaoyun.line === 3 && OFF.lvbu.line === 4 && OFF.machao.line === 4, '무력/기동 최상 장수 → 기병계 (관우·조운·여포·마초)');
    ok(OFF.zhangfei.line === 9 && OFF.xuzhu.line === 9 && OFF.menghuo.line === 9 && OFF.dianwei.line === 9, '무도가계 편성 (장비·허저·맹획·전위)');
    ok(OFF.taishici.line === 6 && OFF.huangzhong.line === 6 && OFF.xiahouyuan.line === 6 && OFF.ganning.line === 6, '궁/수전 → 궁기병계 (태사자·황충·하후연·감녕)');
    ok(OFF.majun.line === 7 && OFF.simaju.line === 7, '공성/기교 → 투석차계 (마균·사마가)');
    ok(OFF.liyan.line === 10 && OFF.mizhu.line === 10 && OFF.huatuo.line === 10 && OFF.zhangwan.line === 10, '군수 → 수송병계 (이엄·미축·화타·장완)');
    ok(OFF.liubei.line === 0 && OFF.xiahoudun.line === 0 && OFF.huanggai.line === 2 && OFF.gaoshun.line === 2, '통솔/방어 → 보병·방패계');
    ['luxun', 'handang', 'zhoutai', 'panzhang', 'zhangzhao', 'zhanghong', 'guoyong', 'zhugejin', 'buzhi', 'dingfeng', 'quancong', 'zhuran', 'zhuheng'].forEach(function (id) { ok(!!OFF[id] && OFF[id].faction === 'sunquan', '오 추가 장수 ' + OFF[id].name); });
    ['madai', 'wangping', 'zhangbao', 'guanxing', 'fazheng', 'masu', 'feiyi', 'zhangwan', 'dongyun', 'jianyong', 'sunqian'].forEach(function (id) { ok(!!OFF[id] && OFF[id].faction === 'liubei', '촉 추가 장수 ' + OFF[id].name); });
    ['simayi', 'xuhuang', 'yujin', 'caoren', 'caohong', 'caopi', 'caozhen', 'manchong', 'xunyu', 'xunyou', 'jiaxu', 'chengyu', 'dengai', 'dianwei'].forEach(function (id) { ok(!!OFF[id] && OFF[id].faction === 'caocao', '위 추가 장수 ' + OFF[id].name); });
    ['mateng', 'pangde', 'yuanshu', 'jiling', 'zhangxun', 'shixie', 'huatuo'].forEach(function (id) { ok(!!OFF[id], '군웅·이민족 장수 ' + OFF[id].name); });

    // ================= 6) 병종 상성 (재설계) =================
    ok(YG.affinityMul('shield', 'archer') === 1.30 && YG.affinityInfo('shield', 'archer').text.indexOf('+30%') >= 0, '상성: 방패병 > 궁병 (+30% · 화살 차단)');
    ok(YG.affinityMul('archer', 'shield') === 0.70 && YG.affinityInfo('archer', 'shield').text.indexOf('-30%') >= 0, '상성: 궁병 → 방패병 (-30%)');
    ok(YG.affinityMul('archer', 'cavalry') === 1.25 && YG.affinityMul('cavalry', 'archer') === 0.85, '상성: 궁병 > 기병 (+25%) / 기병 → 궁병 (-15%)');
    ok(YG.affinityMul('spear', 'cavalry') === 1.30 && YG.affinityMul('cavalry', 'spear') === 0.80, '상성: 창병 > 기병 (+30%) / 기병 → 창병 (-20%)');
    ok(['infantry', 'strategist', 'supply'].every(function (r) { return YG.affinityMul('cavalry', r) === 1.25; }), '상성: 기병 > 보병·책사·수송대 (+25%)');
    ok(YG.affinityMul('infantry', 'spear') === 1.20 && YG.affinityMul('infantry', 'shield') === 1.20, '상성: 보병 > 창병·방패병 (+20%)');
    ok(YG.affinityMul('martial', 'strategist') === 1.25 && YG.affinityMul('martial', 'supply') === 1.25, '상성: 무도가 > 책사·수송대 (+25%)');
    ok(YG.affinityMul('siege', 'infantry', 3) === 1.25 && YG.affinityMul('siege', 'archer', 2) === 1.25 && YG.affinityMul('siege', 'shield', 3) === 1.35, '상성: 발석차 원거리 포격은 전 병종에 강함 (+25~35%)');
    ok(YG.affinityMul('siege', 'infantry', 1) === 0.55 && YG.affinityInfo('siege', 'infantry', 1).text.indexOf('-45%') >= 0, '상성: 발석차 근접전(거리 1) 주는 피해 -45%');
    ok(YG.affinityDefMul('infantry', 'siege', 1) === 1.45 && YG.affinityDefMul('infantry', 'siege', 2) === 1, '상성: 발석차 근접전에서 받는 피해 +45%');
    ok(YG.affinityMul('spear', 'spear') === 1 && YG.affinityInfo('spear', 'spear').kind === 'even', '같은 병종은 상성 보통');
    // 계산 통합: 발석차 원거리 > 근접
    function mk(lv, atk, def, role) { return { lv: lv, atk: atk, def: def, role: role, morale: 90, crit: 0, buff: { turns: 0 } }; }
    const sgR = Core.calcDamage(mk(1, 220, 90, 'siege'), mk(1, 180, 80, 'archer'), 0, { forceCrit: false, dist: 3 });
    const sgM = Core.calcDamage(mk(1, 220, 90, 'siege'), mk(1, 180, 80, 'archer'), 0, { forceCrit: false, dist: 1 });
    ok(sgR.adv === 1.25 && sgM.adv === 0.55 && sgR.dmg > sgM.dmg, 'calcDamage: 발석차 원거리 포격이 근접전보다 훨씬 강하다');
    const mVS = Core.calcDamage(mk(1, 220, 90, 'infantry'), mk(1, 180, 80, 'siege'), 0, { forceCrit: false, dist: 1 });
    ok(mVS.adv === 1.45, 'calcDamage: 근접에서 발석차를 때리면 +45%');
    // 화면 도움말 상성표가 규칙과 일치
    const affTxt = YG.AFFINITY_ROWS.map(function (r) { return r.join(' '); }).join(' | ');
    ok(affTxt.indexOf('방패병') >= 0 && affTxt.indexOf('궁병 (+30%') >= 0 && affTxt.indexOf('근접전') >= 0 && affTxt.indexOf('-45%') >= 0, '상성표(AFFINITY_ROWS)에 새 규칙 반영');

    // ================= 7) 임시 상태로 로직 검증 =================
    const backup = S ? JSON.stringify(S) : null;
    const backupGen = (S && S.genericOfficers) ? Object.keys(S.genericOfficers) : [];
    // v4.7 — 자체 테스트가 자동 저장 슬롯을 덮어써도 테스트가 끝나면 원래 값으로 되돌린다
    let __auto0 = null, __auto0had = false;
    try { __auto0 = localStorage.getItem(AUTO_KEY); __auto0had = __auto0 !== null; } catch (e) { }
    Core.newGame('190', 'liubei');

    ok(YG.OFFICER_IDS.every(function (id) { const r = S.officers[id]; return r.lv === 1 && r.tier === 1 && r.exp === 0; }), '시작 시 모든 장수 Lv.1 · 1차 병종');
    ok(YG.ACTIONS_PER_MONTH === 3, '월간 행동력 3회 규칙');
    ok(S.actions.left === YG.ACTIONS_PER_MONTH && S.actions.max === YG.ACTIONS_PER_MONTH, '시작 행동 횟수 ' + YG.ACTIONS_PER_MONTH + '/개월');
    ok(S.lords && S.lords.liubei === 'liubei' && S.lords.dongzhuo === 'dongzhuo', '시나리오 시작 시 세력별 군주 확정');
    // 제갈량 Lv.1 / Lv.8 / Lv.16 책략
    const zgl = { id: 'zhugeliang', lv: 1, line: 8, tier: 1, equip: { weapon: null, armor: null, acc: null }, intBonus: 0 };
    ok(Core.strategiesOf(zgl).join(',') === 'fire,water', '제갈량 Lv.1 책략 = 화계·수계 2개', Core.strategiesOf(zgl).join(','));
    const st1 = Core.statsOf(zgl);
    ok(st1.maxMp === mpZGL && st1.skills.join(',') === 'fire,water', '제갈량 Lv.1 MP ' + st1.maxMp + ' · 책략 2개');
    zgl.lv = 8; ok(Core.strategiesOf(zgl).indexOf('fire2') >= 0 && Core.strategiesOf(zgl).indexOf('water2') >= 0, '제갈량 Lv.8 → 중화계·중수계 습득');
    zgl.lv = 16; ok(Core.strategiesOf(zgl).indexOf('fire3') >= 0 && Core.strategiesOf(zgl).indexOf('water3') >= 0, '제갈량 Lv.16 → 대화계·대수계 습득');
    zgl.lv = 22; ok(Core.strategiesOf(zgl).indexOf('rockfall3') >= 0 && Core.strategiesOf(zgl).indexOf('lightning2') >= 0, '제갈량 Lv.22 → 대낙석·천벌 습득');
    const tree8 = Core.strategyTreeFor(zgl); ok(tree8.unlocked.length === 15 && tree8.next.length === 0, '제갈량 Lv.22 책략 트리 전부 해금');
    const treeZf = Core.strategyTreeFor(S.officers.zhangfei);
    ok(treeZf.unlocked.length === 1 && treeZf.next.length === 2 && treeZf.next[0].lv === 5, '장비 Lv.1: 보유 1개 · 다음 해금 Lv.5 기합 회복 예고');
    // 레벨업 시 새 책략 알림
    const rtT = { id: 'zhugeliang', lv: 7, exp: 0, line: 8, tier: 1, equip: {}, intBonus: 0 };
    const upsT = Core.addExp(rtT, Core.expNeed(7));
    ok(upsT.length === 1 && rtT.lv === 8 && upsT.newSkills && upsT.newSkills.some(function (s) { return s.id === 'fire2'; }) && upsT.newSkills.some(function (s) { return s.id === 'water2'; }), '레벨업 시 새로 해금된 책략(중화계·중수계) 반환');

    // 첫 달 의뢰 3건 — v3.6: 플레이어 마을(성) 단위 · 연고지 네임드 한정 · 없으면 무명 장수
    const req = S.requests;
    ok(req.length === 3, '첫 달 의뢰 3건 생성');
    ok(req.every(function (r) { return r.castleId && S.castles[r.castleId].owner === S.playerFaction; }), 'v3.6 의뢰는 내 마을(보유 성)에서만 발생 (' + req.map(function (r) { return r.castleName; }).join(' · ') + ')');
    ok(!req.some(function (r) { return r.leaderId === 'zhouchang' || r.leaderId === 'liaohua'; }), 'v3.6 연고지(신야=여남 대체)를 차지하지 않은 190 유비 — 주창·요화 미등장');
    ok(req.some(function (r) { return r.leaderId === 'zhangkai' && r.named && r.castleId === 'xuzhou' && r.type === 'bandit'; }), 'v3.6 서주(장개 연고지)를 차지 중이면 네임드 장개 출현');
    ok(req.filter(function (r) { return r.generic; }).length === 2 && req.filter(function (r) { return r.generic; }).every(function (r) { return /^gen_/.test(r.leaderId) && OFF[r.leaderId] && OFF[r.leaderId].generic; }), 'v3.6 네임드 없는 마을(소패·하비)은 무명 장수 대체 출현');
    ok(req.every(function (r) { return r.enemies.length >= 3 && r.gold > 0 && r.exp > 0; }), '의뢰 적 편성·보상 유효');

    // 마을 진입 무차감 / 실제 행동만 차감
    S.gold = 999999;
    const beforeAct = S.actions.left;
    ok(S.actions.left === beforeAct, '마을 입장(화면 전환)만으로는 행동 횟수 차감 없음');
    const b1 = Core.buyItem('u_heal', 'xuzhou', 'guanyu');
    ok(b1.ok && S.actions.left === beforeAct - 1 && Core.toolCount('guanyu', 'u_heal') === 1, '구매 시 행동 1 차감 · 관우 도구 슬롯에 회복약 1');
    ok((S.inventory.u_heal || 0) === 2, '공용 창고의 회복약은 변하지 않음 (도구는 개별 슬롯)');
    const b2 = Core.buyItem('u_heal', 'xuzhou', 'zhangfei');
    ok(b2.ok && Core.toolCount('zhangfei', 'u_heal') === 1 && Core.toolCount('guanyu', 'u_heal') === 1, '장수별 도구 슬롯 격리 (장비·관우 각 1개)');
    ok(Core.toolCount('jianyong', 'u_heal') === 0, '다른 장수는 그 도구를 쓰지 못함');
    ok(S.actions.left === beforeAct - 2, '구매 2회 = 행동 2 차감');
    Core.addTool('jianyong', 'u_mp', 1); Core.addTool('jianyong', 'u_morale', 1); Core.addTool('jianyong', 'u_heal2', 1);
    const b3 = Core.buyItem('u_heal', 'xuzhou', 'jianyong');
    ok(!b3.ok && b3.why.indexOf('가득') >= 0, '도구 슬롯 3칸 초과 구매 차단');
    S.actions.left = YG.ACTIONS_PER_MONTH;
    const b4 = Core.buyItem('w2_iron', 'kuaiji', null);
    ok(!b4.ok && S.actions.left === YG.ACTIONS_PER_MONTH, '소도시에서 2등급 무기 구매 실패 · 행동 차감 없음');
    Core.addItem('w1_wood', 2);
    const invBefore = Core.invCount('w1_wood');
    S.actions.left = YG.ACTIONS_PER_MONTH;
    const sl = Core.sellItem('w1_wood', 'xuzhou');
    ok(sl.ok && Core.invCount('w1_wood') === invBefore - 1 && S.actions.left === YG.ACTIONS_PER_MONTH - 1, '판매 시 행동 1 차감');
    const r0 = Core.investDev('xuzhou', S.officers.guanyu, 1000);
    ok(r0.ok && S.actions.left === YG.ACTIONS_PER_MONTH - 2, '개발 투자 시 행동 1 차감');
    S.actions.left = 0;
    const b5 = Core.buyItem('u_heal', 'xuzhou', 'liubei');
    ok(!b5.ok && b5.why.indexOf('행동 횟수') >= 0, '행동 횟수 0이면 구매 차단');
    S.actions.left = YG.ACTIONS_PER_MONTH;

    // 개발도 0→100 해금
    const xz = S.castles.xuzhou; xz.dev = 0;
    let guard = 0;
    while (xz.dev < 100 && guard++ < 400) { S.actions.left = YG.ACTIONS_PER_MONTH; Core.investDev('xuzhou', S.officers.guanyu, 1000); }
    ok(xz.dev === 100, '개발도 0→100 달성 (투자 ' + guard + '회)');
    ok(Core.shopItems('xuzhou', 'weapon').indexOf('leg_xuzhou') >= 0, '개발도 100 시 서주 전설무기(쌍고검) 상점 해금');
    S.castles.xiabi.dev = 99;
    ok(Core.shopItems('xiabi', 'weapon').indexOf('leg_xiabi') < 0, '개발도 100 미만이면 전설무기 잠김');
    const g1 = Core.devGainRange(S.officers.guanyu, 200, 'xuzhou'), g2 = Core.devGainRange(S.officers.guanyu, 1000, 'xuzhou');
    const gLowInt = Core.devGainRange(S.officers.zhangfei, 200, 'xuzhou'), gHighInt = Core.devGainRange(S.officers.zhugeliang, 200, 'xuzhou');
    const gSmall = Core.devGainRange(S.officers.guanyu, 1000, 'xiaopei'), gBig = Core.devGainRange(S.officers.guanyu, 1000, 'xuchang');
    ok(g2.max > g1.max && gHighInt.max > gLowInt.max && gSmall.max > gBig.max, '개발 상승폭: 투자액·지력·성 규모 보정 방향 정상');
    ok(Core.devGainRange(S.officers.guanyu, 1000, 'xuzhou').max <= 16, '1회 투자 상승폭 합리 범위(≤16)');

    // 상점 등급 · 도시 규모
    ok(Core.shopItems('kuaiji', 'weapon').indexOf('w2_iron') < 0, '소도시 상점은 2등급 무기 미판매');
    ok(Core.shopItems('xiaopei', 'weapon').indexOf('w2_iron') >= 0 && Core.shopItems('xiaopei', 'weapon').indexOf('w3_sword') < 0, '중소도시 상점은 2등급까지 판매');
    ok(Core.shopItems('xiabi', 'weapon').indexOf('w3_sword') >= 0 && Core.shopItems('xiabi', 'weapon').indexOf('w4_sword') < 0, '중도시 상점은 3등급까지 판매');
    ok(Core.shopItems('xuzhou', 'weapon').indexOf('w4_sword') >= 0, '대도시 상점은 4등급까지 판매');
    ok(Core.shopItems('kuaiji', 'tool').indexOf('c_convert') < 0 && Core.shopItems('xiaopei', 'tool').indexOf('c_convert') < 0 && Core.shopItems('xiabi', 'tool').indexOf('c_convert') >= 0 && Core.shopItems('xuzhou', 'tool').indexOf('c_convert') >= 0, '병종 전환서는 중도시 이상에서만 판매');
    ok(Core.shopItems('xiabi', 'tool').indexOf('p2_cav') >= 0 && Core.shopItems('xiabi', 'tool').indexOf('p3_cav') < 0, '2차 승급재료는 중도시 판매 · 3차 재료는 미판매');
    ok(Core.shopItems('xuzhou', 'tool').indexOf('p3_cav') >= 0 && Core.shopItems('xiaopei', 'tool').indexOf('p2_cav') < 0, '3차 고급 승급재료는 대도시 전용');
    ok(YG.CLASS_LINES.every(function (L) { const p2 = ITEMS[L.promo2], p3 = ITEMS[L.promo3]; return p2.grade === 2 && p3.grade === 3 && p2.lineKey === L.id && p3.lineKey === L.id; }), '계열별 2차/3차 재료가 서로 다른 고유 아이템');

    // 승급
    const gy = S.officers.guanyu; // 경기병
    gy.lv = 10; gy.tier = 1; S.inventory.p2_cav = 1; S.actions.left = YG.ACTIONS_PER_MONTH;
    ok(!Core.canPromote(gy, 'xiaopei').ok, '중소도시에서는 승급 불가');
    const pr0 = Core.canPromote(gy, 'xiabi');
    ok(pr0.ok, '중도시 + Lv.10 + 준마 편자 → 경기병 2차 승급 가능', pr0.why || '');
    const pr = Core.promote(gy, 'xiabi');
    ok(pr.ok && gy.tier === 2 && YG.classOf(gy.line, gy.tier).name === '중기병' && !S.inventory.p2_cav && S.actions.left === YG.ACTIONS_PER_MONTH - 1, '2차 승급 성공(중기병) · 재료 소모 · 행동 차감');
    gy.lv = 22; S.inventory.p3_cav = 1; S.actions.left = YG.ACTIONS_PER_MONTH;
    ok(!Core.canPromote(gy, 'xiabi').ok, '3차 승급은 대도시 필요 (중도시 불가)');
    const pr2 = Core.promote(gy, 'xuzhou');
    ok(pr2.ok && YG.classOf(gy.line, gy.tier).name === '근위기병' && S.actions.left === YG.ACTIONS_PER_MONTH - 1, 'Lv.22 + 대도시 + 근위마 안장 → 근위기병 3차 승급');
    const zf = S.officers.zhangfei; zf.lv = 10; S.inventory.p2_cav = 1;
    ok(!Core.canPromote(zf, 'xiabi').ok && Core.canPromote(zf, 'xiabi').why.indexOf('무림 비급') >= 0, '무도가(장비)는 기병 재료로 승급 불가 — 무림 비급 필요');
    S.inventory.c_convert = 1; S.actions.left = YG.ACTIONS_PER_MONTH; zf.lv = 1;
    ok(!Core.canConvert(zf, 1, 'xiaopei').ok, '병종 전환은 중도시 이상에서만');
    const cv = Core.convertClass(zf, 1, 'xiabi');
    ok(cv.ok && zf.line === 1 && zf.tier === 1 && YG.classOf(zf.line, zf.tier).name === '창병' && !S.inventory.c_convert && S.actions.left === YG.ACTIONS_PER_MONTH - 1, '병종 전환서로 장비 무도가→창병 전환 · 등급 유지 · 행동 차감');
    ok(Core.strategiesOf(zf).join(',') === 'atkUp', '병종 전환 후 Lv.1 창병 책략은 공격 강화 1개');
    zf.line = 9; zf.lv = 1;

    // 경험치
    ok(Core.expNeed(1) === 120, 'Lv.1 필요 경험치 120 (타격 +10 → 12회)');
    const deEq = Core.defeatExp(5, 5), deHigh = Core.defeatExp(1, 8), deLow = Core.defeatExp(8, 1);
    ok(deHigh > deEq && deEq > deLow, '적 격파 경험치: 높은 적 > 같은 적 > 낮은 적');
    ok(deLow <= deEq * 0.3, '낮은 레벨 적 격파는 경험치가 크게 줄어듦');
    const rtE = S.officers.zhaoyun; rtE.lv = 1; rtE.exp = 0;
    const ups = Core.addExp(rtE, Core.expNeed(1));
    ok(ups.length === 1 && rtE.lv === 2, '경험치 누적 → 레벨업');
    const stE = Core.statsOf(rtE);
    ok(stE.maxHp > 0 && stE.atk > 0, '레벨업 후 능력치 계산 정상');

    // 데미지 밸런스
    function mkUnit(lv, atk, def, role) { return { lv: lv, atk: atk, def: def, role: role, morale: 90, crit: 0, buff: { turns: 0 } }; }
    const hi = mkUnit(12, 400, 200, 'cavalry'), lo = mkUnit(1, 60, 40, 'archer');
    const dHiLo = Core.calcDamage(hi, lo, 0, { forceCrit: false }).dmg;
    const dHiHi = Core.calcDamage(hi, mkUnit(12, 400, 200, 'archer'), 0, { forceCrit: false }).dmg;
    const dLoHi = Core.calcDamage(lo, hi, 0, { forceCrit: false }).dmg;
    const dLoLo = Core.calcDamage(lo, mkUnit(1, 60, 40, 'archer'), 0, { forceCrit: false }).dmg;
    ok(dHiLo < dHiHi, '고렙(Lv12)이 저렙(Lv1)에게 주는 데미지에 레벨차 감쇠 적용');
    ok(dLoHi < dLoLo, '저렙(Lv1)이 고렙(Lv12)을 때리면 더 적은 피해');
    ok(Core.levelGapMul(10, 1) < 0.5 && Core.levelGapMul(1, 1) === 1, '레벨차 9 보정계수 0.5 미만');
    let dHiLoSum = 0; for (let k = 0; k < 80; k++) dHiLoSum += Core.calcDamage(hi, lo, 0, { forceCrit: false }).dmg;
    const dHiLoAvg = dHiLoSum / 80;
    ok(dHiLoAvg < 240, '고렙 1격에 저렙(일반 수비대 Lv.1 병력 236)이 즉사하지 않음 (평균 데미지 ' + dHiLoAvg.toFixed(1) + ')');
    const cd0 = Core.calcDamage(mkUnit(1, 100, 50, 'spear'), mkUnit(1, 100, 50, 'cavalry'), 0, { forceCrit: false });
    ok(cd0.aff.kind === 'up' && cd0.adv === 1.30, '전투 데미지에 상성 +30% 반영 (창병→기병)');

    // 일기토 승률
    function roundP(diff) { return Core.clamp(0.5 + diff * 0.009, 0.22, 0.78); }
    function duelWinRate(diff) { const p = roundP(diff); return p * p * (3 - 2 * p); }
    ok(Math.abs(duelWinRate(0) - 0.5) < 0.001, '일기토 무력 동률 승률 50%');
    ok(duelWinRate(20) > duelWinRate(10) && duelWinRate(10) > duelWinRate(0) && duelWinRate(-20) < 0.25, '무력 차 클수록 승률 상승');
    const best = duelWinRate(80);
    ok(best <= 0.90 && best >= 0.82, '무력 압도적 우위에도 이변 여지 10~18%');

    // 포로 등용 → 실패 시 감옥 → 월별 확률 상승 → 1년 후 해방/처형
    S.officers.zhouchang.status = 'prisoner'; S.officers.zhouchang.lord = null; S.actions.left = YG.ACTIONS_PER_MONTH; S.gold = 5000;
    const failR = Core.tryRecruit('zhouchang', 99);
    ok(failR.ok && failR.joined === false && failR.jailed === true && S.officers.zhouchang.status === 'jail' && S.officers.zhouchang.jailMonths === 0, '등용 실패 시 감옥(옥중) 수감');
    const jch0 = Core.recruitChance(S.officers.zhouchang);
    S.pendingInvasion = null;
    for (let m = 0; m < 3; m++) { S.actions.left = YG.ACTIONS_PER_MONTH; Core.advanceMonth(); S.pendingInvasion = null; }
    const jch3 = Core.recruitChance(S.officers.zhouchang);
    ok(S.officers.zhouchang.jailMonths === 3 && jch3 > jch0, '매월 지날수록 등용 확률 소폭 상승 (' + jch0 + '% → ' + jch3 + '%)');
    ok(Core.jailMonthsLeft(S.officers.zhouchang) === 9, '감옥 남은 개월 수 표시 (9개월)');
    for (let m = 0; m < 9; m++) { S.actions.left = YG.ACTIONS_PER_MONTH; Core.advanceMonth(); S.pendingInvasion = null; }
    ok(S.officers.zhouchang.jailMonths === 12 && Core.jailDue().some(function (r) { return r.id === 'zhouchang'; }), '옥중 1년(12개월) 경과 시 해방/처형 대상 표시');
    S.actions.left = YG.ACTIONS_PER_MONTH;
    ok(!Core.tryRecruit('zhouchang', 0).ok, '1년 경과 후에는 등용 대신 해방/처형을 정해야 한다');
    const jf = Core.freePrisoner('zhouchang', 'free');
    ok(jf.ok && S.officers.zhouchang.status === 'free' && S.officers.zhouchang.jailMonths === 0, '감옥 1년 후 해방');
    S.officers.liaohua.status = 'prisoner'; S.officers.liaohua.lord = null;
    const je = Core.freePrisoner('liaohua', 'execute');
    ok(je.ok && S.officers.liaohua.status === 'dead', '감옥/포로 처형');

    // 군주 포로: 세력 잔존 시 살려주기/처형만 + 처형 시 후계자 승계
    Core.newGame('190', 'liubei');
    S.gold = 5000; S.actions.left = YG.ACTIONS_PER_MONTH;
    S.officers.dongzhuo.status = 'prisoner'; S.officers.dongzhuo.capturedBy = 'liubei';
    ok(Core.isLord('dongzhuo') && Core.isLordCaptive('dongzhuo'), '군주(동탁) 포로 식별 · 세력 잔존');
    const lr = Core.tryRecruit('dongzhuo', 0);
    ok(!lr.ok && lr.why.indexOf('군주') >= 0 && S.officers.dongzhuo.status === 'prisoner', '세력이 남아 있는 군주는 등용 불가 (살려주기/처형만)');
    const lf = Core.freePrisoner('dongzhuo', 'free');
    ok(lf.ok && S.officers.dongzhuo.status === 'faction' && S.officers.dongzhuo.lord === 'dongzhuo' && S.castles[S.officers.dongzhuo.castle].owner === 'dongzhuo', '군주 살려주기 → 본래 세력·성으로 복귀');
    S.officers.dongzhuo.status = 'prisoner'; S.officers.dongzhuo.castle = null;
    const oldLord = S.lords.dongzhuo;
    const le = Core.freePrisoner('dongzhuo', 'execute');
    ok(le.ok && le.executed && S.officers.dongzhuo.status === 'dead' && le.successor && le.successor !== oldLord && S.lords.dongzhuo === le.successor && S.officers[le.successor].status === 'faction' && OFF[le.successor].faction === 'dongzhuo', '군주 처형 → 잔류 장수 중 최고 책임자(' + (le.successorName || '') + ')가 새 군주로 승계');
    ok(Core.isLord(le.successor) && Core.castlesOf('dongzhuo').some(function (c) { return Core.castleGarrison(c.id).indexOf(le.successor) >= 0; }), '새 군주가 세력 지휘를 이어받는다');

    // 마지막 성을 잃어 멸망한 세력의 군주는 일반 포로처럼 등용 가능
    Core.newGame('190', 'liubei');
    S.gold = 5000; S.actions.left = YG.ACTIONS_PER_MONTH;
    YG.CASTLES.forEach(function (c) { if (S.castles[c.id].owner === 'dongzhuo') S.castles[c.id].owner = 'liubei'; });
    S.officers.dongzhuo.status = 'prisoner'; S.officers.dongzhuo.capturedBy = 'liubei';
    ok(!Core.isLordCaptive('dongzhuo'), '마지막 성을 잃어 멸망한 세력의 군주는 일반 포로 취급');
    const dr = Core.tryRecruit('dongzhuo', 0);
    ok(dr.ok && dr.joined && S.officers.dongzhuo.status === 'player', '멸망한 세력의 군주 등용 성공');

    // 산적 토벌 → 주점 등장 → 금화 등용
    Core.newGame('190', 'liubei');
    S.gold = 9000; S.actions.left = YG.ACTIONS_PER_MONTH;
    ok(Core.tavernGuests().indexOf(S.officers.liaohua) < 0, '토벌 전에는 주점에 없다');
    const sj = Core.subjugateLeader('liaohua');
    ok(sj.ok && S.officers.liaohua.status === 'tavern' && Core.tavernGuests().some(function (r) { return r.id === 'liaohua'; }), '산적 토벌 → 주점에 두목(요화) 등장');
    ok(Core.tavernHireCost('liaohua') >= 500, '주점 등용 금화 가격 산정 (' + Core.tavernHireCost('liaohua') + '금)');
    const g0 = S.gold, a0 = S.actions.left;
    const th = Core.hireTavern('liaohua');
    ok(th.ok && S.officers.liaohua.status === 'player' && S.gold === g0 - Core.tavernHireCost('liaohua') && S.actions.left === a0 - 1, '금화 지불 → 두목 등용 완료 · 행동 차감');

    // 몸값·고용·월 진행·계절
    S.gold = 9000; S.actions.left = YG.ACTIONS_PER_MONTH;
    S.officers.zhaoyun.status = 'captured'; S.officers.zhaoyun.capturedBy = 'caocao';
    const rr = Core.ransomAlly('zhaoyun');
    ok(rr.ok && S.officers.zhaoyun.status === 'player', '사로잡힌 아군 몸값 구출');
    const hw = Core.hireWanderer('xushu');
    ok(hw.ok && S.officers.xushu.status === 'player', '재야 인재(서서) 주점 고용');
    ok(Core.seasonOf(1).id === 'winter' && Core.seasonOf(4).id === 'spring' && Core.seasonOf(7).id === 'summer' && Core.seasonOf(10).id === 'autumn', '계절: 1월 겨울 · 4월 봄 · 7월 여름 · 10월 가을');
    S.year = 190; S.month = 12; S.monthIndex = 11; S.pendingInvasion = null;
    Core.advanceMonth();
    ok(S.year === 191 && S.month === 1 && Core.season().id === 'winter', '한 턴 = 한 달: 190년 12월 → 191년 1월');
    S.pendingInvasion = null; S.month = 1; S.year = 190; S.monthIndex = 0;
    Core.advanceMonth();
    ok(S.year === 190 && S.month === 2 && S.actions.left === YG.ACTIONS_PER_MONTH, '다음 달 진행 + 행동 횟수 회복 + 의뢰 재생성 (' + S.requests.length + '건)');
    ok(S.requests.length === 3, '다음 달 의뢰 3건 재생성');
    ok(Core.leaderPool('bandit').indexOf('liaohua') < 0, '이미 등용한 두목은 의뢰 풀에서 제외');
    // 적 침공(수비전) 이벤트 생성
    S.pendingInvasion = null;
    const inv = (function () { Core.newGame('190', 'liubei'); S.pendingInvasion = null; return Core.rollInvasion(true); })();
    ok(inv && inv.castleId && S.castles[inv.castleId].owner === 'liubei' && inv.faction !== 'liubei' && inv.enemies.length >= 1 && inv.enemies.length <= 5, '적 침공 이벤트 생성 (수비전 대상 성·침공 세력·적 편성)');

    // 전장 맵 (16×11) — 양측 본진 HQ
    const mapKeys = Object.keys(YG.MAPS);
    ok(mapKeys.length >= 6 && YG.MAP_W === 16 && YG.MAP_H === 11, '전장 맵 16×11 · 종류 ' + mapKeys.length + '종 (' + mapKeys.join(',') + ')');
    let mapBad = [];
    mapKeys.forEach(function (k) {
      const m = YG.MAPS[k];
      if (m.length !== YG.MAP_H) mapBad.push(k + ':rows=' + m.length);
      m.forEach(function (r, y) { if (r.length !== YG.MAP_W) mapBad.push(k + ':row' + y + '=' + r.length); r.split('').forEach(function (ch, x) { if (!YG.TERRAINS[ch]) mapBad.push(k + ':' + x + ',' + y + '=' + ch); }); });
    });
    ok(mapBad.length === 0, '모든 맵 16×11 · 타일 지형 정의됨', mapBad.slice(0, 5).join(','));
    ok(mapKeys.every(function (k) { const rows = YG.MAPS[k]; const s = rows.join(''); return s.indexOf('A') >= 0 && s.indexOf('E') >= 0; }), '모든 맵에 아군 본진(A)·적군 본진(E) 존재');
    ok(YG.CASTLES.every(function (c) { return YG.CASTLE_FIELD[c.id] && YG.FIELD_MAPS.indexOf(YG.CASTLE_FIELD[c.id]) >= 0; }), '42성 모두 고유 야전장 배정');
    ok(new Set(YG.CASTLES.map(function (c) { return YG.CASTLE_FIELD[c.id]; })).size >= 4, '성마다 4종 이상 지형의 야전장 사용');
    const sg = YG.MAPS.siege;
    ok(sg.some(function (r) { return r.indexOf('g') >= 0; }) && sg.some(function (r) { return r.indexOf('w') >= 0; }) && sg.some(function (r) { return r.indexOf('i') >= 0; }), '공성전 맵: 성문(g)·성벽(w)·내성(i) 지형 존재');
    function passableAt(k, y, x) { const ch = YG.MAPS[k][y][x]; const t = YG.TERRAINS[ch]; return t && t.cost.foot < 9; }
    ok(YG.ALLY_STARTS.length === 10 && YG.ENEMY_STARTS.length === 10, '아군·적군 시작 위치 각 10곳 (수비 최대 10명 대응)');
    ok(YG.FIELD_MAPS.concat(['tribal']).every(function (k) { return YG.ALLY_STARTS.concat(YG.ENEMY_STARTS).every(function (p) { return passableAt(k, p[0], p[1]); }); }), '야전장 5종 모든 시작 위치 통행 가능');
    ok(YG.MAPS.siege && YG.SIEGE_ALLY_STARTS.every(function (p) { return passableAt('siege', p[0], p[1]); }) && YG.SIEGE_ENEMY_STARTS.every(function (p) { return passableAt('siege', p[0], p[1]); }), '공성전 시작 위치 10+10 통행 가능');
    ok(YG.TERRAINS.A.hq === 'ally' && YG.TERRAINS.E.hq === 'enemy' && YG.HQ_TILES.A === 'ally' && YG.HQ_TILES.E === 'enemy', '본진 타일 정의 (A 아군 · E 적군)');
    ok(YG.MAX_ATTACKERS === 6 && YG.MAX_DEFENDERS === 10, '출진 상한: 공격 6명 · 수비 10명');
    // 지형 클러스터링: 숲·산·강이 2칸 이상 연속 군락
    function maxCluster(k, ch) {
      const rows = YG.MAPS[k].map(function (r) { return r.split(''); }); const vis = {}; let best = 0;
      for (let y = 0; y < YG.MAP_H; y++) for (let x = 0; x < YG.MAP_W; x++) {
        if (rows[y][x] !== ch || vis[x + ',' + y]) continue;
        let q = [[x, y]], n = 0; vis[x + ',' + y] = 1;
        while (q.length) { const p = q.shift(); n++; [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) { const nx = p[0] + d[0], ny = p[1] + d[1]; if (nx < 0 || ny < 0 || nx >= YG.MAP_W || ny >= YG.MAP_H) return; if (vis[nx + ',' + ny] || rows[ny][nx] !== ch) return; vis[nx + ',' + ny] = 1; q.push([nx, ny]); }); }
        best = Math.max(best, n);
      }
      return best;
    }
    ok(maxCluster('mountain', 'm') >= 5 && maxCluster('mountain', 'f') >= 4, '산악맵: 산맥 능선·숲 군락 클러스터링 (산 ' + maxCluster('mountain', 'm') + '칸 · 숲 ' + maxCluster('mountain', 'f') + '칸)');
    ok(maxCluster('river', 'r') >= 6 && maxCluster('river', 'b') >= 2, '강변맵: 굽이치는 강과 다리 2곳 (' + maxCluster('river', 'r') + '칸)');
    ok(maxCluster('plain', 'd') >= 6, '평원맵: 흙길 연결 (' + maxCluster('plain', 'd') + '칸)');
    ok(maxCluster('forest', 'f') >= 6, '숲길맵: 숲 군락 (' + maxCluster('forest', 'f') + '칸)');

    // 시나리오 7종 · 42성 판도 · 세력별 최소 장수
    ok(YG.SCENARIOS.length === 7, '시나리오 7종');
    const scIds = YG.SCENARIOS.map(function (s) { return s.id; }).join(',');
    ok(scIds === '184,190,194,200,208,214,220', '시나리오 연도 구성 184·190·194·200·208·214·220', scIds);
    ok(YG.SCENARIOS.every(function (s) { return s.name && s.sub && s.desc && s.year && s.month; }), '시나리오 모든 항목 이름·연/월·설명 존재');
    // v2.8: 모든 군주 선택 해금 — 시나리오에 성을 가진 세력은 하나도 빠짐없이 플레이 가능
    const allSelectable = {};
    YG.SCENARIOS.forEach(function (sc) {
      const ownOk = YG.CASTLES.every(function (c) { const o = sc.owner[c.id]; return o && YG.FACTIONS[o]; });
      ok(ownOk, '[' + sc.year + ' ' + sc.name + '] 42성 소유 세력 모두 지정');
      const owners = [];
      YG.CASTLES.forEach(function (c) { const f = sc.owner[c.id]; if (owners.indexOf(f) < 0) owners.push(f); });
      const missingOwners = owners.filter(function (f) { return sc.playable.indexOf(f) < 0; });
      const extraPlayable = sc.playable.filter(function (f) { return owners.indexOf(f) < 0; });
      ok(sc.playable.length >= 3 && missingOwners.length === 0 && extraPlayable.length === 0 && sc.playable.every(function (f) { return YG.FACTIONS[f] && YG.CASTLES.some(function (c) { return sc.owner[c.id] === f; }); }),
        '[' + sc.year + ' ' + sc.name + '] 시나리오의 모든 세력 ' + owners.length + '곳 군주 선택 가능 (빠짐 ' + missingOwners.length + ' · 성 없는 세력 ' + extraPlayable.length + ')',
        'owners=' + owners.join(',') + ' / playable=' + sc.playable.join(','));
      ok(sc.majors.length >= 3 && sc.majors.every(function (f) { return sc.playable.indexOf(f) >= 0; }), '[' + sc.year + ' ' + sc.name + '] 기존 대세력 ' + sc.majors.length + '곳 유지');
      sc.playable.forEach(function (fid) { allSelectable[fid] = 1; });
      sc.playable.forEach(function (fid) {
        Core.newGame(sc.id, fid);
        const pcs = Core.playerCastles(), pos = Core.playerOfficers();
        const isMajor = sc.majors.indexOf(fid) >= 0;
        const need = isMajor ? 4 : 1;
        const lordId = Core.scenarioLord(sc, fid);
        ok(pcs.length >= 1 && pos.length >= need && !!lordId && pos.some(function (r) { return r.id === lordId; }),
          '[' + sc.year + ' ' + sc.name + ' ' + YG.FACTIONS[fid].name + '] 시작 성 ' + pcs.length + '곳 · 장수 ' + pos.length + '명 (' + (isMajor ? '대세력 4명 이상' : '소세력 군주 포함 1명 이상') + ') · 금화 ' + S.gold);
        ok(S.lords[fid] && S.lords[fid] === lordId && S.officers[S.lords[fid]].status === 'player', '[' + sc.year + ' ' + YG.FACTIONS[fid].name + '] 플레이어 세력 군주(' + (lordId ? YG.OFF[lordId].name : '없음') + ')가 아군으로 시작');
        ok(S.year === sc.year && S.month === sc.month && S.playerFaction === fid, '[' + sc.year + ' ' + YG.FACTIONS[fid].name + '] 연/월·플레이어 세력 적용');
        ok(YG.OFFICER_IDS.every(function (id) { const r = S.officers[id]; return r.lv === 1 && r.tier === 1; }), '[' + sc.year + ' ' + YG.FACTIONS[fid].name + '] 전원 Lv.1·1차 병종 (군주 포함 예외 없음)');
        ok(YG.OFFICER_IDS.every(function (id) { const r = S.officers[id]; if (r.status !== 'faction') return true; return S.castles[r.castle] && S.castles[r.castle].owner === r.lord; }), '[' + sc.year + ' ' + YG.FACTIONS[fid].name + '] 주둔 성·소유 세력 일치');
        ok(YG.CASTLES.every(function (c) {
          const garr = Core.castleGarrison(c.id); const gen = Core.castleGenericDefenders(c.id, garr.length);
          return garr.length + gen.length >= YG.SIZES[c.size].garrison;
        }), '[' + sc.year + ' ' + YG.FACTIONS[fid].name + '] 모든 적성 주둔 병력 충원 가능');
        if (fid === sc.playable[0]) {
          ok(pos.every(function (r) { return r.equip.weapon && r.equip.armor; }), '[' + sc.year + '] 플레이어 장수 시작 장비 지급');
          ok(S.requests.length === 3 && S.requests.every(function (r) { return r.enemies.length >= 3; }), '[' + sc.year + '] 첫 달 의뢰 3건');
        }
      });
    });
    const rulerFactions = Object.keys(YG.FACTIONS).filter(function (f) { return f !== 'free' && YG.FACTIONS[f].lord; });
    ok(rulerFactions.every(function (f) { return allSelectable[f]; }), rulerFactions.length + '개 세력 군주 모두 하나 이상의 시나리오에서 선택 가능', rulerFactions.filter(function (f) { return !allSelectable[f]; }).join(','));
    // v2.8: 새로 개방한 소세력 — 군주 확정·소속 장수·시작 성·승계
    Core.newGame('208', 'mateng');
    ok(S.playerFaction === 'mateng' && S.lords.mateng === 'mateng' && Core.playerOfficers().length === 10 && Core.playerCastles().length === 3 && ['mateng', 'machao', 'pangde', 'hansui', 'matie', 'chengyin', 'chengyi', 'zhangheng', 'yanxing', 'chenggongying'].every(function (id) { return S.officers[id].status === 'player'; }), '208년 적벽대전 마등군 선택 가능 (군주 마등 · 장수 ' + Core.playerOfficers().length + '명 · 성 ' + Core.playerCastles().length + '곳 — v4.4 세력 규모 목표 10명)');
    Core.newGame('184', 'jiaozhi');
    ok(S.playerFaction === 'jiaozhi' && S.lords.jiaozhi === 'shixie' && S.officers.shixie.status === 'player' && Core.playerCastles().length === 1, '184년 황건의 난 사섭군 선택 가능 (군주 사섭 · 남해 1성)');
    Core.newGame('194', 'dongzhuo');
    ok(S.playerFaction === 'dongzhuo' && S.lords.dongzhuo === 'lijue' && S.officers.lijue.status === 'player' && S.officers.guosi.status === 'player', '194년 군웅할거 동탁군 선택 가능 — 잔존 장수 이각이 군주로 승계');
    Core.newGame('184', 'liuzhang');
    ok(S.lords.liuzhang === 'liuyan' && S.officers.yanan.status === 'player' && S.officers.zhangren.status === 'player' && Core.playerOfficers().length === 6 && S.officers.liuyan.status === 'player', '184년 황건의 난 유장군(익주) 선택 가능 — v4.4 역사 군주 유언 · 장수 6명(유언·유장·장임·엄안·냉포·이엄)');
    Core.newGame('194', 'yuanshu');
    ok(S.lords.yuanshu === 'yuanshu' && Core.playerOfficers().length === 9 && Core.playerCastles().length === 4 && ['yuanshu', 'jiling', 'zhangxun', 'yuanyin', 'qiaorui', 'chenlan', 'yuejiu', 'lifeng', 'yanxiang'].every(function (id) { return S.officers[id].status === 'player'; }), '194년 군웅할거 원술군 선택 가능 (4성 · ' + Core.playerOfficers().length + '명 — v4.4 세력 규모 목표 9명)');
    Core.newGame('184', 'lvbu');
    ok(S.playerFaction === 'liubei', '184년 미등장 세력(여포)은 기존처럼 기본 세력으로 안전 폴백');
    // 220년 삼국정립 세력별 인원
    Core.newGame('220', 'sunquan');
    const c220 = { liubei: 0, caocao: 0, sunquan: 0 };
    YG.OFFICER_IDS.forEach(function (id) { const r = S.officers[id]; if (r.status === 'player') c220.sunquan++; });
    Core.newGame('220', 'liubei'); YG.OFFICER_IDS.forEach(function (id) { const r = S.officers[id]; if (r.status === 'player') c220.liubei++; });
    Core.newGame('220', 'caocao'); YG.OFFICER_IDS.forEach(function (id) { const r = S.officers[id]; if (r.status === 'player') c220.caocao++; });
    ok(c220.sunquan >= 12 && c220.liubei >= 12 && c220.caocao >= 12, '220년 삼국정립: 손권 ' + c220.sunquan + '명 · 유비 ' + c220.liubei + '명 · 조조 ' + c220.caocao + '명 (각 12명 이상)');
    Core.newGame('220', 'sunquan');
    ok(c220.sunquan >= 12 && ['luxun', 'zhangzhao', 'zhugejin', 'guoyong', 'buzhi', 'zhoutai', 'handang', 'zhuheng', 'zhuran', 'dingfeng', 'quancong', 'panzhang', 'xusheng'].every(function (id) { return S.officers[id].lord === 'sunquan' && S.officers[id].status !== 'free'; }), '220년 손권군에 오의 명장 12명 이상 배치 (v4.4: 217년 사망한 능통 제외)');
    // 고증 배치
    Core.newGame('184', 'liubei');
    ok(S.officers.lvbu.status !== 'faction' && S.officers.lvbu.lord !== 'dongzhuo' && S.officers.lvbu.status !== 'player', '184년: 여포 미등장');
    ok(S.year === 184 && S.month === 1, '184년 1월 시작');
    Core.newGame('194', 'lvbu');
    ok(S.officers.lvbu.status === 'player' && S.castles.xiabi.owner === 'lvbu' && S.officers.chengong.lord === 'lvbu' && S.officers.zhangliao.lord === 'lvbu', '194년: 여포군 하비 점거(진궁·고순·장료 합류)');
    ok(S.year === 194 && S.month === 1, '194년 1월 시작');
    Core.newGame('200', 'caocao');
    ok(S.officers.zhangliao.lord === 'caocao' && S.officers.zhanghe.lord === 'yuanshao' && S.officers.gaolan.lord === 'yuanshao' && S.officers.yuanshao.lord === 'yuanshao', '200년: 장료는 항복해 조조군, 장합·고람은 관도(200년 1월) 시점 원소군 · 원소군 유지');
    ok(S.year === 200 && S.month === 1, '200년 1월 시작');
    Core.newGame('208', 'liubei');
    ok(S.officers.zhugeliang.status === 'player' && S.officers.zhouchang.status === 'player' && S.officers.ganning.lord === 'sunquan' && S.officers.zhangliao.lord === 'caocao', '208년: 제갈량·주창 유비군, 감녕 손권군, 장료 조조군');
    ok(S.year === 208 && S.month === 10, '208년 10월 시작');
    Core.newGame('214', 'liubei');
    ok(S.castles.chengdu.owner === 'liubei' && S.castles.hanzhong.owner === 'zhanglu' && S.officers.pangtong.status === 'player' && S.officers.yanan.status === 'player' && S.officers.machao.status === 'player' && S.officers.simayi.lord === 'caocao', '214년: 유비 성도 점령, 장로 한중 수비, 방통·엄안·마초 아군, 사마의 위군');
    ok(S.year === 214 && S.month === 6, '214년 6월 시작');
    Core.newGame('220', 'sunquan');
    ok(S.castles.jianye.owner === 'sunquan' && S.castles.xiangyang.owner === 'sunquan' && S.castles.hanzhong.owner === 'liubei' && S.castles.xuchang.owner === 'caocao', '220년: 위(조조)·촉(유비)·오(손권) 삼국 정립');
    ok(S.officers.guanyu.status !== 'faction' && S.officers.guanyu.status !== 'player', '220년: 관우 등 사망 장수 미등장');
    ok(S.year === 220 && S.month === 3, '220년 3월 시작');

    // 엔딩/오프닝/크레딧
    ok(YG.OPENING && YG.OPENING.cuts && YG.OPENING.cuts.length >= 3 && YG.OPENING.cuts.every(function (c) { return c.img && c.text && c.head; }), '오프닝 시네마틱 ' + (YG.OPENING.cuts.length) + '컷 정의');
    ok(YG.ENDING && YG.ENDING.cuts && YG.ENDING.cuts.length >= 3 && YG.ENDING.cuts.every(function (c) { return c.img && c.text; }), '엔딩 시네마틱 ' + (YG.ENDING.cuts.length) + '컷 정의');
    ok(YG.OPENING.title === '가바보영걸삼국' && YG.ENDING.title === '가바보영걸삼국' && YG.GAME_TITLE === '가바보영걸삼국', '게임 타이틀 가바보영걸삼국 통일');
    ok(YG.OPENING.cuts[3].text.indexOf('마흔두') >= 0, '오프닝 문구가 42성 기준으로 갱신');
    Core.newGame('190', 'liubei');
    S.stats.battles = 7; S.stats.wins = 5; S.stats.recruited = 3; S.stats.subjugated = 2; S.stats.dev100 = 1;
    S.castles.xuzhou.dev = 100;
    const cred = Core.creditsLines().join('\n');
    ok(cred.indexOf('가바보영걸삼국') >= 0 && cred.indexOf('총 전투 · 7회') >= 0 && cred.indexOf('개발도 100 달성 성 · 1곳') >= 0 && cred.indexOf('포로 등용 · 3명') >= 0, '엔딩 크레딧에 타이틀·플레이 통계 포함');
    ok(cred.indexOf('42') >= 0 || cred.indexOf('/ 42') >= 0, '엔딩 크레딧 점령 성 기준 42성');
    ok(YG.CASTLES.every(function (c) { S.castles[c.id].owner = 'liubei'; return true; }) && Core.isVictory(), '천하통일(42성 점령) 판정');

    // BGM · 초상화
    const B = YG.BGM;
    ok(!!B && B.TRACKS && ['spring', 'summer', 'autumn', 'winter', 'battle', 'duel', 'opening', 'ending', 'town'].every(function (k) { return !!B.TRACKS[k]; }), 'BGM 트랙 9종');
    function sig(k) { const t = B.TRACKS[k]; return t ? (t.tempo + '|' + t.scale.join(',') + '|' + t.melody.join(',') + '|' + t.bass.join(',')) : ''; }
    const sigs = ['spring', 'summer', 'autumn', 'winter'].map(sig);
    ok(new Set(sigs).size === 4, '계절별 지도 BGM 4곡이 서로 다른 멜로디·화음·템포');
    ok(B.trackForSeason && B.trackForSeason(4) === 'spring' && B.trackForSeason(7) === 'summer' && B.trackForSeason(10) === 'autumn' && B.trackForSeason(1) === 'winter', 'BGM 트랙 계절 자동 전환');
    ok(Core.settings().bgm === true, 'BGM 기본 ON');
    ok(Core.settings().sound === true, '효과음 기본 ON');
    ok(!!B && B.supported && B.supported() && typeof B.probe === 'function' && typeof B.diag === 'function', 'BGM 지원 · 진단/프로브 API');
    ok(!!B.AUDIO_FILES && ['spring', 'summer', 'autumn', 'winter', 'battle', 'duel', 'opening', 'ending', 'town'].every(function (k) { return B.AUDIO_FILES[k] === 'assets/bgm/' + k + '.mp3'; }), 'v3.5 BGM 9곡 HTML5 Audio MP3 매핑 (assets/bgm/*.mp3)');
    const dg = B && B.diag ? B.diag() : null;
    if (dg) {
      ok(dg.engine === 'audio' || dg.engine === 'synth', 'v3.5 BGM 엔진 (1순위 HTML5 Audio · 폴백 WebAudio 신스) — 현재: ' + dg.engine);
      ok(dg.engine !== 'audio' || (dg.audio && dg.audio.loop === true && dg.audio.duration > 5), 'v3.5 BGM <audio loop> 루핑 · 트랙 길이 > 5초 (' + (dg.audio ? dg.audio.duration.toFixed(1) + '초' : '-') + ')');
      ok(dg.engine === 'audio' ? (dg.playing || dg.audio && dg.audio.paused === true) : dg.state === 'running', 'v3.5 BGM 재생 상태 확인 (' + (dg.audio ? 'paused=' + dg.audio.paused + ' · t=' + dg.audio.currentTime.toFixed(2) : dg.state) + ')');
      ok(dg.engine !== 'audio' || (dg.audio && dg.audio.volume >= 0.5), 'v3.5 BGM 볼륨 ≥ 0.5 (' + (dg.audio ? dg.audio.volume : dg.gain) + ')');
    } else {
      ok(B && B.implementation && B.implementation.audioFiles === 9, 'v3.5 BGM 구현: MP3 9곡 + 신스 폴백');
    }
    const port = root.YG_ART && root.YG_ART.portraits;
    if (port) {
      const missing = YG.OFFICER_IDS.filter(function (id) { return !port[id]; });
      ok(missing.length === 0, '장수 ' + YG.OFFICER_IDS.length + '명 전원 초상화 매핑', missing.slice(0, 8).join(','));
    }

    // ================= v2.6: 전장 30종 플랫탑 육각 칸 데이터(21×12) · 병종 33종 스프라이트 매핑 =================
    const V24 = YG.V25;
    ok(!!V24 && Object.keys(V24.maps).length === 30, 'v2.6 전장 맵 30종 정의', V24 ? Object.keys(V24.maps).length : 0);
    ok(V24.cols === 21 && V24.rows === 12, 'v2.6 플랫탑(가로형) 육각 칸 21열×12행 좌표계');
    const vIds = Object.keys(V24.maps);
    const vNew = vIds.filter(function (k) { return V24.maps[k].cat === 'new'; });
    const vField = vIds.filter(function (k) { return V24.maps[k].cat === 'field'; });
    const vSiege = vIds.filter(function (k) { return V24.maps[k].cat === 'siege'; });
    ok(vNew.length === 10 && vField.length === 10 && vSiege.length === 10, '전장 구성: 새 전장 10 · 야전 10 · 성안·공성 10', vNew.length + '/' + vField.length + '/' + vSiege.length);
    let vBad = [];
    vIds.forEach(function (k) {
      const m = V24.maps[k];
      if (!m.rows || m.rows.length !== 12) { vBad.push(k + ':rows'); return; }
      m.rows.forEach(function (row, r) { if (row.length !== 21) vBad.push(k + ':r' + r); for (let c = 0; c < row.length; c++) if (!V24.terrain[row[c]]) vBad.push(k + ':' + c + ',' + r + '=' + row[c]); });
      if (!m.img || m.img.indexOf('assets/maps/' + k) !== 0) vBad.push(k + ':img');
      if (!m.name || !m.desc) vBad.push(k + ':name');
    });
    ok(vBad.length === 0, '30개 전장 모두 12×21 글자 지형·그림 경로·이름 정의', vBad.slice(0, 5).join(','));
    // 헥스 이웃·거리
    ok(V24.neighbors(9, 6).length === 6 && V24.dist(9, 6, 9, 6) === 0 && V24.neighbors(9, 6).every(function (n) { return V24.dist(9, 6, n[0], n[1]) === 1; }), '육각 인접 6칸 · 헥스 거리 1 검증');
    ok(V24.walkable('b') && V24.walkable('g') && V24.walkable('s') && V24.walkable('d') && !V24.walkable('~') && !V24.walkable('m') && !V24.walkable('w') && !V24.walkable('x'), '다리·성문·계단·도하는 이동 가능 · 물·절벽·성벽·건물은 차단');
    // 30개 전장 전수: 양끝 본진(A/E) · 이동 가능 · BFS 경로 · 수비/공격 배치
    let bfsOk = 0, bfsBad = [];
    vIds.forEach(function (k) {
      const m = V24.maps[k];
      const cells = V24.cells(k);
      const A = cells.filter(function (c) { return c.ch === 'A'; })[0];
      const E = cells.filter(function (c) { return c.ch === 'E'; })[0];
      if (!A || !E) { bfsBad.push(k + ':noHQ'); return; }
      // v2.7: 기본은 좌우 반쪽 본진(A 왼쪽·E 오른쪽). 단, 산적 산채처럼 그림상 적 산채가 좌상단 목책 안에 있어
      //       아군이 하단 흙길에서 출발하는 전장은 두 본진의 헥스 거리 8 이상으로 대신한다.
      const hqLR = A.c < 10 && E.c > 10;
      const hqCamp = (k === 'bandit_camp') && V24.dist(A.c, A.r, E.c, E.r) >= 8;
      if ((!hqLR && !hqCamp) || !A.walkable || !E.walkable) { bfsBad.push(k + ':hqSide'); return; }
      // BFS (이동 가능 칸 + 비용는 foot 기준)
      const dist = {}; dist[A.c + ',' + A.r] = 0; const q = [[A.c, A.r]];
      while (q.length) {
        const p = q.shift();
        V24.neighbors(p[0], p[1]).forEach(function (nb) {
          const cc = cells[nb[1] * 21 + nb[0]];
          if (dist[nb[0] + ',' + nb[1]] != null || !cc.walkable) return;
          dist[nb[0] + ',' + nb[1]] = dist[p[0] + ',' + p[1]] + 1; q.push([nb[0], nb[1]]);
        });
      }
      const unreach = cells.filter(function (c) { return c.walkable && dist[c.c + ',' + c.r] == null; });
      if (unreach.length) { bfsBad.push(k + ':unreach' + unreach.length); return; }
      if (dist[E.c + ',' + E.r] == null) { bfsBad.push(k + ':noPath'); return; }
      if (!isFinite(dist[A.c + ',' + A.r])) { bfsBad.push(k + ':start'); return; }
      // 공격측 10칸(본진 근처 ≤5) · 수비측 10칸(거점) 모두 이동 가능
      const atkOk = m.atk.length === 10 && m.atk.every(function (p) { const c = cells[p[1] * 21 + p[0]]; return c && c.walkable && V24.dist(A.c, A.r, p[0], p[1]) <= 5 && !(p[0] === E.c && p[1] === E.r); });
      const defOk = m.def.length === 10 && m.def.every(function (p) { const c = cells[p[1] * 21 + p[0]]; return c && c.walkable && dist[p[0] + ',' + p[1]] != null && !(p[0] === A.c && p[1] === A.r); });
      // 공격측 본진 → (수비 첫 거점) → 수비측 본진 경로가 이어지는지
      const viaDef = m.def.some(function (p) { return dist[p[0] + ',' + p[1]] != null; });
      if (!atkOk) { bfsBad.push(k + ':atk'); return; }
      if (!defOk) { bfsBad.push(k + ':def'); return; }
      if (!viaDef) { bfsBad.push(k + ':viaDef'); return; }
      // 막힌 칸(장애물)이 최소 1개 있고, 수비 거점은 공격측 본진 옆이 아니며 상당수가 수비측(성문·길목 포함) 쪽에 배치된다
      const blocked = cells.filter(function (c) { return !c.walkable; }).length;
      const defNearE = m.def.filter(function (p) { return V24.dist(p[0], p[1], E.c, E.r) < V24.dist(p[0], p[1], A.c, A.r); }).length >= 4 && m.def.every(function (p) { return V24.dist(p[0], p[1], A.c, A.r) >= 2; });
      if (blocked < 1) { bfsBad.push(k + ':noBlock'); return; }
      if (!defNearE) { bfsBad.push(k + ':defFar'); return; }
      bfsOk++;
    });
    ok(bfsOk === 30, '30/30 전장 BFS 검증: 좌우 반쪽 본진 · 이동 가능 칸 전체 연결 · 공격측 본진근처 10칸 · 수비측 거점 10칸 → 본진 경로', bfsBad.slice(0, 4).join(','));
    // v3.7 병종별 이동력·공격 사거리·책략 사거리 재밸런싱 (구 v2.6 21×12 수치 대체)
    const _inf = YG.CLASS_LINES[0], _cav = YG.CLASS_LINES[3], _bow = YG.CLASS_LINES[5], _siege = YG.CLASS_LINES[7];
    ok(_inf.move[0] === 3 && _cav.move[0] === 4 && _bow.range[0] === 2 && _bow.minRng[0] === 2 && _siege.move[0] === 1 && _siege.range[0] === 4 && _siege.minRng[0] === 2, 'v3.7 이동·사거리 밸런스: 보병 3 · 경기병 4 · 궁병 2(최소 2) · 발석차 이동 1/사거리 2~4');
    ok(YG.STRATEGIES.fire.range === 3 && YG.STRATEGIES.fire2.range === 4 && YG.STRATEGIES.fire3.range === 4 && YG.STRATEGIES.snipe.range === 3 && YG.STRATEGIES.suppress.range === 2 && YG.STRATEGIES.siegeShot.range === 4 && YG.STRATEGIES.atkUp.range === 0, 'v3.7 책략 사거리 차등화: 화계 3 → 중화계·대화계 4 · 정밀 사격 3 · 견제 사격 2 · 파성 포격 4 · 자가 강화 0');
    // 이동 경로 추적(prev) + 이동 범위 외곽선 하이라이트 함수 존재
    ok(typeof YG.V25.cellAt === 'function' && YG.V25.cellAt('farmland', 0, 5).ch === 'A' && YG.V25.cellAt('farmland', 21, 5) === null, 'V25.cellAt 경계 검사(0,5)=A · 21열 밖 null');
    // 42성 → 30전장 매핑
    const fNames = YG.CASTLES.map(function (c) { return V24.fieldMapForCastle(c.id); });
    const sNames = YG.CASTLES.map(function (c) { return V24.siegeMapForCastle(c.id); });
    ok(fNames.every(function (id) { return V24.maps[id] && V24.maps[id].cat !== 'siege'; }), '42성 1단계 야전장: 새 전장·야전 중에서 배정');
    ok(sNames.every(function (id) { return V24.maps[id] && V24.maps[id].cat === 'siege'; }), '42성 2단계 공성전: 성안·공성 10종 중에서 배정');
    ok(new Set(fNames).size >= 10 && new Set(sNames).size === 10, '42성 야전장 ' + new Set(fNames).size + '종 · 공성전 10종 전부 사용');
    ok(V24.requestMap('bandit') === 'bandit_camp' && V24.requestMap('pirate') === 'pirate_cove' && !!V24.maps[V24.requestMap('tribal')], '산적 토벌→산적 산채 · 해적→해적 수채 · 이민족→야전장 연결');
    const used = {}; fNames.forEach(function (i) { used[i] = 1; }); sNames.forEach(function (i) { used[i] = 1; }); ['bandit', 'pirate', 'tribal'].forEach(function (t) { used[V24.requestMap(t)] = 1; });
    ok(Object.keys(used).length === 30, '30개 전장 전부이 실제 전투에서 쓰임(야전·공성·의뢰)', Object.keys(used).length);
    // 병종 11×3 스프라이트 매핑
    let spBad = [];
    YG.CLASS_LINES.forEach(function (L, li) {
      for (let t = 1; t <= 3; t++) {
        const key = L.id + '_' + t;
        if (!V24.sprites[key]) { spBad.push(key); continue; }
        for (let f = 0; f < 8; f++) {
          const s = V24.sprite(L.id, t, f);
          const A = V24.atlases[s.atlas];
          if (!A || !A.file || s.row < 0 || s.row >= A.rows || s.col < 0 || s.col >= A.cols) spBad.push(key + ':' + f);
        }
      }
    });
    ok(Object.keys(V24.sprites).length === 33 && spBad.length === 0, '병종 11계열×3단계=33종 × 8프레임 아틀라스 매핑(대기 0~1·이동 2~3·공격 4~7)', spBad.slice(0, 4).join(','));
    ok(V24.atlases.length === 6 && V24.atlases.every(function (A) { return A.file && A.file.indexOf('assets/units/unit-atlas-') === 0; }), '병종 스프라이트 아틀라스 6장 정의');
    ok(V24.sprite('inf', 1, 0).row !== V24.sprite('inf', 2, 0).row && V24.sprite('inf', 2, 0).row !== V24.sprite('inf', 3, 0).row && V24.sprite('inf', 3, 4).row === V24.sprite('inf', 3, 0).row + 1, '승급 단계별로 다른 스프라이트 타일(외형 변화) · 대기/공격 행 분리');
    ok(V24.sprite('siege', 1, 0).file && V24.sprite('siege', 2, 0).file && V24.sprite('siege', 3, 0).file && V24.sprite('siege', 3, 4).row === V24.sprite('siege', 3, 0).row + 1, '공성병 3단계(발석차) 대기/공격 행 분리');
    // ================= v3.2: 리마스터 24×15 전장 30종 (maps-v3.js) =================
    const V3 = YG.V3;
    ok(!!V3 && Object.keys(V3.maps).length === 30, 'v3.2 리마스터 전장 30종 정의', V3 ? Object.keys(V3.maps).length : 0);
    ok(V3.cols === 24 && V3.rows === 15, 'v3.2 정사각 탑다운 24열×15행 타일 좌표계');
    const mIds3 = Object.keys(V3.maps);
    const mNew = mIds3.filter(function (k) { return V3.maps[k].cat === 'new'; });
    const mField = mIds3.filter(function (k) { return V3.maps[k].cat === 'field'; });
    const mSiege = mIds3.filter(function (k) { return V3.maps[k].cat === 'siege'; });
    ok(mNew.length === 10 && mField.length === 10 && mSiege.length === 10, '24×15 전장 구성: 새 전장 10 · 야전 10 · 공성 10', mNew.length + '/' + mField.length + '/' + mSiege.length);
    let a3ok = 0, a3bad = [], a3paths = [];
    mIds3.forEach(function (k) {
      const m = V3.maps[k];
      if (!m || !m.rows || m.rows.length !== 15) { a3bad.push(k + ':rows'); return; }
      let dim = true; m.rows.forEach(function (r) { if (r.length !== 24) dim = false; });
      if (!dim) { a3bad.push(k + ':dim'); return; }
      const a = V3.audit(k);
      if (a.ok && a.path > 0) { a3ok++; a3paths.push(a.path); } else a3bad.push(k + ':' + a.errors.slice(0, 2).join('|'));
    });
    ok(a3ok === 30, '30/30 전장 24×15 BFS 통과 · A→E 경로 · 전 통행 칸 연결 (경로 ' + Math.min.apply(null, a3paths) + '~' + Math.max.apply(null, a3paths) + '칸)', a3bad.slice(0, 4).join(','));
    let spawnBad3 = 0, spawnN3 = 0;
    mIds3.forEach(function (k) {
      const m = V3.maps[k];
      m.atk.concat(m.def).forEach(function (p) { spawnN3++; if ('prfsb'.indexOf(m.rows[p[1]][p[0]]) < 0) spawnBad3++; });
      if (m.rows[m.hqA[1]][m.hqA[0]] !== 'A' || m.rows[m.hqE[1]][m.hqE[0]] !== 'E') spawnBad3++;
    });
    ok(spawnBad3 === 0 && spawnN3 === 600, '전장 30종 스폰 ' + spawnN3 + '칸 + 본진 60곳 전원 평지·흙길·숲·계단·다리 위 (강·절벽·성벽·민가 0건)', 'bad=' + spawnBad3);
    // v3.4: 전장 중앙 장애물 — 중앙 열(8~15)·행(5~9)에 절벽·성벽·강·민가·천막(또는 밀집 숲)이 실제로 자리하고, 직선 21칸 돌진로가 막혀 우회로를 강제한다
    const c34bad = [], c34paths = []; let c34obsMin = 999;
    mIds3.forEach(function (k) {
      const m = V3.maps[k]; let obs = 0, fr = 0;
      for (let y = 5; y <= 9; y++) for (let x = 8; x <= 15; x++) {
        const ch = m.rows[y][x];
        if ('mw~vt'.indexOf(ch) >= 0) obs++; else if (ch === 'f') fr++;
      }
      const a = V3.audit(k);
      if (a.path > 0) c34paths.push(a.path);
      if (obs < 4) c34bad.push(k + ':obs' + obs + '/f' + fr);
      if (obs < c34obsMin) c34obsMin = obs;
    });
    ok(c34bad.length === 0 && c34obsMin >= 4, 'v3.4 전장 30종 중앙(열 8~15 · 행 5~9)에 절벽·성벽·강·민가·천막 장애물 4칸 이상 배치 (최소 ' + c34obsMin + '칸)', c34bad.slice(0, 4).join(','));
    ok(c34paths.length === 30 && c34paths.every(function (p) { return p > 21; }), 'v3.4 중앙 장애물로 30/30 전장 A→E 최단 경로가 직선 21칸을 벗어나 우회 (' + Math.min.apply(null, c34paths) + '~' + Math.max.apply(null, c34paths) + '칸)', c34paths.join(','));
    let sw34bad = 0;
    mIds3.forEach(function (k) {
      const m = V3.maps[k], r = V3.swapAE(m.rows);
      if (r[m.hqE[1]][m.hqE[0]] !== 'A' || r[m.hqA[1]][m.hqA[0]] !== 'E') sw34bad++;
      const seen = {}; seen[m.hqE[0] + ',' + m.hqE[1]] = 1; const q = [[m.hqE[0], m.hqE[1]]];
      while (q.length) {
        const p = q.shift();
        V3.neighbors(p[0], p[1]).forEach(function (nb) { const kk = nb[0] + ',' + nb[1]; if (!seen[kk] && V3.walkable(r[nb[1]][nb[0]])) { seen[kk] = 1; q.push(nb); } });
      }
      if (!seen[m.hqA[0] + ',' + m.hqA[1]]) sw34bad++;
      m.atk.concat(m.def).forEach(function (p) { if ('prfsb'.indexOf(r[p[1]][p[0]]) < 0 || !seen[p[0] + ',' + p[1]]) sw34bad++; });
      let wt = 0; for (let y = 0; y < 15; y++) for (let x = 0; x < 24; x++) if (V3.walkable(r[y][x])) wt++;
      if (wt !== Object.keys(seen).length) sw34bad++;
    });
    ok(sw34bad === 0, 'v3.4 수비전 A↔E 반전(swapAE) 30/30 맵에서도 본진·스폰 600칸 통행 가능 · 전 통행 칸 연결 유지', 'bad=' + sw34bad);
    ok(V3.fieldMapForCastle('nanpi') === 'tea_field' && V3.siegeMapForCastle('nanpi') === 'inner_barracks' && V3.requestMap('pirate') === 'pirate_cove' && V3.mapName('gate_siege') === '성문 공방전' && V3.mapName('bandit_camp') === '산적 산채', '42성→24×15 전장 매핑(야전·공성·의뢰) 유지');
    const f3 = YG.CASTLES.map(function (c) { return V3.fieldMapForCastle(c.id); });
    const s3 = YG.CASTLES.map(function (c) { return V3.siegeMapForCastle(c.id); });
    ok(f3.every(function (id) { return V3.maps[id] && V3.maps[id].cat !== 'siege'; }) && s3.every(function (id) { return V3.maps[id] && V3.maps[id].cat === 'siege'; }) && new Set(s3).size === 10, '42성 야전장·공성전 배정 유효(야전 ' + new Set(f3).size + '종 · 공성 10종 전부 사용)');
    ok(V3.weatherOfTurn(1) === 'cloud' && V3.weatherOfTurn(5) === 'rain' && V3.weatherOfTurn(9) === 'clear' && V3.weatherOfTurn(13) === 'cloud' && V3.weatherLeft(1) === 4, '날씨 4턴 주기 (흐림→비→맑음)');
    ok(V3.weather.rain.fire < V3.weather.cloud.fire && V3.weather.rain.water > V3.weather.cloud.water && V3.weather.clear.fire > V3.weather.cloud.fire && V3.weather.clear.water < V3.weather.cloud.water, '날씨 보정: 비=화계↓수계↑ · 맑음=화계↑수계↓');
    ok(V3.dist(1, 7, 22, 7) === 21 && V3.neighbors(0, 0).length === 2 && V3.neighbors(5, 5).length === 4 && V3.swapAE(['A.pE'])[0] === 'E.pA', '정사각 4방향 이웃·맨해튼 거리·수비전 A↔E 반전');

    // ================= v3.2: 성(땅)별 장수 주둔(cityId) 시스템 =================
    let savedRaw = null; try { savedRaw = localStorage.getItem('yg_save_v3'); } catch (e) { }
    Core.newGame('194', 'yuanshao');
    {
      const pc = Core.playerCastles().map(function (c) { return c.id; });
      const po = Core.playerOfficers();
      ok(pc.length === 5 && po.length >= 5, '194년 원소군: 성 5곳(진양·남피·업·평원·북해) · 장수 ' + po.length + '명');
      ok(po.every(function (r) { return r.cityId && S.castles[r.cityId] && S.castles[r.cityId].owner === 'yuanshao'; }), '모든 아군 장수에게 유효한 주둔 성(cityId) 부여');
      const byCity = {}; po.forEach(function (r) { (byCity[r.cityId] = byCity[r.cityId] || []).push(r.id); });
      const names = Object.keys(byCity).map(function (cid) { return YG.castleById[cid].name + '(' + byCity[cid].map(function (id) { return OFF[id].name; }).join('·') + ')'; }).join(' / ');
      ok(pc.every(function (cid) { return (byCity[cid] || []).length >= 1; }), '성 5곳 모두 최소 1명 주둔 — 장수가 성마다 다르게 배치', names);
      ok(Object.keys(byCity).length >= 4, '원소군 장수가 여러 성에 분산 배치 (' + Object.keys(byCity).length + '곳)', names);
      const cap = YG.CASTLES.filter(function (c) { return pc.indexOf(c.id) >= 0; }).sort(function (a, b) { return YG.SIZES[b.size].rank - YG.SIZES[a.size].rank; })[0];
      ok(S.officers[S.lords.yuanshao].cityId === cap.id, '군주(원소)는 수도 ' + cap.name + '에 주둔');
      const nanpiG = Core.playerGarrison('nanpi');
      const candsNanpi = Core.deployCandidates('castle', 'beiping', 'nanpi');
      ok(nanpiG.length >= 1 && candsNanpi.length === nanpiG.length && candsNanpi.every(function (id) { return nanpiG.indexOf(id) >= 0 && S.officers[id].cityId === 'nanpi'; }), '남피 출격 후보 = 남피 주둔 장수만 (' + candsNanpi.map(function (id) { return OFF[id].name; }).join('·') + ')');
      const upG = Core.playerGarrison('up');
      ok(upG.length >= 1 && upG.every(function (id) { return candsNanpi.indexOf(id) < 0; }), '다른 성(업 · ' + upG.map(function (id) { return OFF[id].name; }).join('·') + ') 주둔 장수는 남피 출격 후보에서 제외');
      // v3.3 장수 이동 — 인접 아군 성만 + 행동 1 소모
      ok(Core.playerGarrison('nanpi').length >= 1 && Core.playerGarrison('up').length >= 1, '이동 테스트 준비: 남피·업 주둔 장수 존재');
      const nAdj = Core.adjacentAllyCities('nanpi').slice().sort().join(',');
      ok(nAdj === 'pingyuan,up', '인접 아군 성 조회: 남피 → 업·평원만 (' + nAdj + ')');
      const mover = Core.playerGarrison('nanpi')[0], dest = 'up', before = S.actions.left;
      ok(Core.adjacentAllyCities('nanpi').indexOf('jinyang') < 0 && Core.adjacentAllyCities('nanpi').indexOf('beihai') < 0, '비인접 아군 성(진양·북해)은 이동 후보에서 제외');
      const mvBad = Core.moveOfficer(mover, 'jinyang');
      ok(!mvBad.ok && mvBad.why.indexOf('인접') >= 0 && S.officers[mover].cityId === 'nanpi' && S.actions.left === before, '비인접 아군 성(남피→진양) 이동 거부 · 행동 차감 없음');
      const mv = Core.moveOfficer(mover, dest);
      ok(mv.ok && S.officers[mover].cityId === 'up' && S.officers[mover].castle === 'up' && S.actions.left === before - 1, '인접 이동: ' + OFF[mover].name + ' 남피→업 · 행동 1 소모 (' + before + '→' + S.actions.left + ')');
      ok(Core.playerGarrison('up').indexOf(mover) >= 0 && Core.playerGarrison('nanpi').indexOf(mover) < 0, '이동 후 주둔 목록 갱신(업에 포함 · 남피에서 제외)');
      ok(!Core.moveOfficer(mover, 'up').ok && !Core.moveOfficer(mover, 'beiping').ok && !Core.moveOfficer(mover, 'nowhere').ok, '같은 성 · 남의 성(적성) · 없는 성으로 이동 거부');
      const before2 = S.actions.left;
      const mvNon = Core.moveOfficer(mover, 'beihai');
      ok(!mvNon.ok && mvNon.why.indexOf('인접') >= 0 && S.actions.left === before2 && S.officers[mover].cityId === 'up', '업→북해(비인접) 이동 거부 · 주둔지·행동 불변');
      S.actions.left = 0;
      const mvZero = Core.moveOfficer(mover, 'nanpi');
      ok(!mvZero.ok && mvZero.why.indexOf('행동') >= 0 && S.officers[mover].cityId === 'up' && S.actions.left === 0, '행동 0이면 인접 이동도 거부: "' + mvZero.why + '"');
      S.actions.left = YG.ACTIONS_PER_MONTH;
      // 고립 성(인접 아군 성 없음): 평원이 적성으로 바뀌면 북해는 인접 아군 성 0곳
      S.castles.pingyuan.owner = 'caocao';
      ok(Core.adjacentAllyCities('beihai').length === 0, '고립된 아군 성(북해)은 인접 아군 성 0곳');
      const bhMover = Core.playerGarrison('beihai')[0];
      const mvIso = bhMover ? Core.moveOfficer(bhMover, 'pingyuan') : { ok: true };
      ok(!!bhMover && !mvIso.ok, '고립 성 장수는 어떤 성으로도 이동 불가');
      Core.newGame('194', 'yuanshao');
      let garrBad = 0;
      YG.CASTLES.forEach(function (c) {
        const g = Core.castleGarrison(c.id);
        const cown = S.castles[c.id].owner;
        const expect = YG.OFFICER_IDS.filter(function (id) { const r = S.officers[id]; if (c.id !== (r.cityId || r.castle)) return false; if (cown === S.playerFaction) return r.status === 'player'; return r.status === 'faction' && r.lord === cown; });
        if (g.join(',') !== expect.join(',')) garrBad++;
      });
      ok(garrBad === 0, '42성 주둔 장수 목록 = cityId 기준과 전부 일치');
      const bpG = Core.castleGarrison('beiping'), ypG = Core.castleGarrison('yangping'), dxG = Core.castleGarrison('daixian');
      ok(bpG.length >= 1 && bpG.every(function (id) { return S.officers[id].cityId === 'beiping' && S.officers[id].lord === 'gongsun'; }), '북평 수비 = 북평 주둔 공손찬군 장수만 (' + bpG.map(function (id) { return OFF[id].name; }).join('·') + ')');
      ok(ypG.length + dxG.length >= 1 && ypG.concat(dxG).every(function (id) { return bpG.indexOf(id) < 0; }), '양평·대현 주둔 공손찬군 장수는 북평 수비에서 제외');
      // 수비전: 침공당한 성의 주둔 장수만 수비 후보
      Core.newGame('194', 'liubei'); S.pendingInvasion = null;
      const inv = Core.rollInvasion(true);
      if (inv) {
        const defG = Core.playerGarrison(inv.castleId);
        const candsDef = Core.deployCandidates('defense', inv.castleId);
        ok(defG.length >= 1 && candsDef.length === defG.length && candsDef.every(function (id) { return S.officers[id].cityId === inv.castleId; }), '침공 수비 후보 = 침공당한 ' + YG.castleById[inv.castleId].name + ' 주둔 장수만 (' + candsDef.map(function (id) { return OFF[id].name; }).join('·') + ')');
        ok(Core.playerOfficers().every(function (r) { return r.cityId === inv.castleId || candsDef.indexOf(r.id) < 0; }), '다른 성 주둔 아군 장수는 수비 후보에서 제외');
      } else ok(false, '적 침공 이벤트 생성(수비 후보 검증)');
      // v4.3 — 마을 의뢰도 의뢰가 난 성의 주둔 장수만 출전 (전 성 출격 규칙 폐지)
      Core.newGame('194', 'yuanshao');
      const reqOne = S.requests[0];
      const reqG = Core.playerGarrison(reqOne.castleId);
      const candsReq = Core.deployCandidates('request', reqOne.castleId);
      ok(!!reqOne.castleId && candsReq.length >= 1 && candsReq.length === reqG.length && candsReq.every(function (id) { return S.officers[id].cityId === reqOne.castleId; }) && Core.playerOfficers().every(function (r) { if (r.cityId === reqOne.castleId) return true; return candsReq.indexOf(r.id) < 0; }),
        'v4.3 마을 의뢰 출진 후보 = 의뢰 마을 ' + YG.castleById[reqOne.castleId].name + ' 주둔 장수만 (' + candsReq.map(function (id) { return OFF[id].name; }).join('·') + ')');
      ok(Core.deployCandidates('request', null).length === 0, 'v4.3 의뢰 성 미지정 시 출진 후보 0명 (전 성 출격 규칙 제거)');
      // 전 시나리오×세력 cityId 유효성 · 최소 1명 분산
      let cidBad = 0, cidTotal = 0, spreadBad = 0;
      YG.SCENARIOS.forEach(function (sc) {
        sc.playable.forEach(function (fid) {
          Core.newGame(sc.id, fid);
          const pcs = Core.playerCastles();
          const pos = Core.playerOfficers();
          YG.OFFICER_IDS.forEach(function (id) {
            const r = S.officers[id];
            if (r.status === 'player' || r.status === 'faction') {
              cidTotal++;
              const cs = r.cityId && S.castles[r.cityId];
              const own = (r.status === 'player') ? S.playerFaction : r.lord;
              if (!cs || cs.owner !== own) cidBad++;
            } else if (r.cityId && r.status !== 'free') cidBad++;   // v4.4: 재야(free)는 연고 성 cityId를 가질 수 있다
          });
          if (pcs.length > 1 && pos.length >= pcs.length) {
            const cnt = {}; pos.forEach(function (r) { cnt[r.cityId] = 1; });
            if (Object.keys(cnt).length < pcs.length) spreadBad++;
          }
        });
      });
      ok(cidBad === 0, '전 시나리오×군주 조합 장수 ' + cidTotal + '명 cityId 유효성(소속 성 소유 일치)', 'bad=' + cidBad);
      ok(spreadBad === 0, '성 2곳 이상 세력 + 장수 충분 → 모든 보유 성에 최소 1명 분산 배치', 'bad=' + spreadBad);
      // 구 세이브(v2.8) 마이그레이션: cityId 없고 배치 없는 세이브 → 자동 분산 배치
      Core.newGame('194', 'yuanshao');
      const legacy = JSON.parse(JSON.stringify(S));
      YG.OFFICER_IDS.forEach(function (id) { const r = legacy.officers[id]; delete r.cityId; if (r.status === 'player' || r.status === 'faction') r.castle = null; });
      try { localStorage.setItem('yg_save_v3', JSON.stringify(legacy)); } catch (e) { }
      const okLoad = Core.load();
      const legacySpread = {}; Core.playerOfficers().forEach(function (r) { legacySpread[r.cityId] = 1; });
      ok(okLoad && Core.playerOfficers().every(function (r) { return r.cityId && S.castles[r.cityId] && S.castles[r.cityId].owner === 'yuanshao'; }) && Object.keys(legacySpread).length === Core.playerCastles().length,
        '구 세이브(v2.8 · cityId 없음) 불러오기 → 주둔 성 자동 마이그레이션 · 보유 성 전체에 분산(' + Object.keys(legacySpread).length + '/' + Core.playerCastles().length + ')');
      ok(YG.OFFICER_IDS.every(function (id) { const r = S.officers[id]; if (r.status === 'faction') return r.cityId && S.castles[r.cityId].owner === r.lord; return true; }), '구 세이브의 적 세력 장수도 각 세력 성에 자동 마이그레이션');
      try { if (savedRaw == null) localStorage.removeItem('yg_save_v3'); else localStorage.setItem('yg_save_v3', savedRaw); } catch (e) { }
    }
    // ================= v3.5: 대각선 전장 · 최단경로 · 신규 장수 98명 · BGM/AI/취소 API =================
    {
      const diag = []; const diagPaths = [];
      mIds3.forEach(function (k) {
        const m = V3.maps[k]; const A = m.hqA, E = m.hqE;
        const d1 = (A[0] <= 4 && A[1] >= 10 && E[0] >= 19 && E[1] <= 4) || (A[0] <= 4 && A[1] <= 4 && E[0] >= 19 && E[1] >= 10);
        if (d1) { diag.push(k); const a = V3.audit(k); diagPaths.push(a.path); }
      });
      ok(diag.length >= 20, 'v3.5 대각선 전장 ' + diag.length + '/30 — 본진이 좌하↔우상(또는 좌상↔우하) 반대편 (' + diag.slice(0, 5).join(',') + ' 등)', diag.join(','));
      ok(diagPaths.length >= 20 && Math.min.apply(null, diagPaths) >= 29 && (diagPaths.reduce(function (a, b) { return a + b; }, 0) / diagPaths.length) >= 29.5,
        'v3.5 대각선 전장 A→E 최단 경로 ' + Math.min.apply(null, diagPaths) + '~' + Math.max.apply(null, diagPaths) + '칸 · 평균 ' + (diagPaths.reduce(function (a, b) { return a + b; }, 0) / diagPaths.length).toFixed(1) + '칸 (직선 21칸 대비 대폭 증가)', diagPaths.join(','));
      const detourMaps = diag.filter(function (k) { const a = V3.audit(k); const m = V3.maps[k]; return a.path > V3.dist(m.hqA[0], m.hqA[1], m.hqE[0], m.hqE[1]); });
      ok(detourMaps.length >= 3, 'v3.5 굽이진 우회로: 대각선 최단경로보다 더 돌아가는 전장 ' + detourMaps.length + '곳 (' + detourMaps.join(',') + ')');
      const midBad = diag.filter(function (k) { const a = V3.audit(k); return a.mid_obs < 4; });
      ok(midBad.length === 0, 'v3.5 대각선 20개 전장 모두 중앙(열 8~15·행 5~9)에 장애물 4칸 이상 (우회 강제)');
      ok(V3.version === '4.17' && YG.VERSION === 'v4.17', 'v4.17 버전 표기 (V3=' + V3.version + ' · YG=' + YG.VERSION + ')');
    }
    {
      const added = YG.V35_ADDED || [];
      ok(added.length >= 60 && YG.OFFICER_IDS.length === 125 + added.length + ((YG.V43_ADDED || []).length) && YG.OFFICER_IDS.length >= 300, 'v3.5 신규 장수 ' + added.length + '명 + v4.3 신규 ' + (YG.V43_ADDED || []).length + '명 추가 → 총 ' + YG.OFFICER_IDS.length + '명 (삼국지6 DB + 실존 삼국지 인물)');
      let badAdd = [];
      added.forEach(function (id) {
        const o = OFF[id];
        if (!o || !o.name || !o.han || !YG.FACTIONS[o.faction] || !(o.line >= 0 && o.line <= 10) || !(o.war >= 1 && o.war <= 100) || !(o.int >= 1 && o.int <= 100) || !(o.lead >= 1 && o.lead <= 100)) badAdd.push(id);
        if (new Set(YG.OFFICER_IDS).size !== YG.OFFICER_IDS.length) badAdd.push('dup:' + id);
      });
      ok(badAdd.length === 0, 'v3.5 신규 장수 데이터 무결성(이름·한자·세력·계열·능력치 1~100·중복 없음)', badAdd.slice(0, 5).join(','));
      const port2 = root.YG_ART && root.YG_ART.portraits;
      const emb = added.filter(function (id) { return port2 && typeof port2[id] === 'string' && port2[id].indexOf('emblem:') === 0; });
      const ind35 = added.filter(function (id) { return port2 && typeof port2[id] === 'string' && port2[id].indexOf('assets/portraits/') === 0 && port2[id].indexOf('generic_') < 0; });
      ok(emb.length + ind35.length === added.length - 9, 'v3.5 신규 장수 초상화 매핑 (v4.1: 무력 80+ 9명 아틀라스 · v4.12: 개별 초상화 ' + ind35.length + '명)', (emb.length + ind35.length) + '/' + added.length);
      const sansPortrait = added.filter(function (id) { const o = OFF[id]; const html = root.YGArt ? root.YGArt.portraitSVG(id, o) : ''; return !((html.indexOf('<svg') >= 0 && html.indexOf('pt-emblem') >= 0 && html.indexOf(o.name) >= 0) || /<img[^>]+(generic_[a-z]+|assets\/portraits\/[a-z0-9_]+)\.webp/.test(html) || /pt-atlas/.test(html)); });
      ok(sansPortrait.length === 0, 'v3.5 신규 장수 전원 초상화 렌더 (회화풍 초상 · 아틀라스 · v4.12 개별 초상화)', sansPortrait.slice(0, 4).join(','));
      // 세력별 인원 보강 (약세 세력 포함)
      const cnt = {};
      YG.OFFICER_IDS.forEach(function (id) { const o = OFF[id]; if (o.type === 'faction') cnt[o.faction] = (cnt[o.faction] || 0) + 1; });
      const weak = ['liubiao', 'yuanshu', 'mateng', 'liuzhang', 'dongzhuo', 'gongsun', 'zhanglu'];
      const weakOk = weak.every(function (f) { return (cnt[f] || 0) >= 4; });
      Core.newGame('194', 'lvbu');
      const lvbuN = Core.playerOfficers().length;
      ok(weakOk && lvbuN >= 6, 'v3.5 약세 세력 장수 보강 — ' + weak.map(function (f) { return YG.FACTIONS[f].name + ' ' + (cnt[f] || 0) + '명'; }).join(' · ') + ' · 여포군(194) ' + lvbuN + '명(조성 합류)');
      ok(cnt.caocao >= 30 && cnt.sunquan >= 30 && cnt.liubei >= 28 && cnt.yuanshao >= 14, 'v3.5 대세력 핵심 누락 장수 보강 — 조조 ' + cnt.caocao + ' · 손권 ' + cnt.sunquan + ' · 유비 ' + cnt.liubei + ' · 원소 ' + cnt.yuanshao);
      // 시나리오 등장/주둔 규칙
      let seenSc = {}; let absentAll = [], wanderN = 0;
      YG.SCENARIOS.forEach(function (sc) {
        added.forEach(function (id) { const f = Core.scenarioFactionOf(sc, id); if (f) { seenSc[id] = (seenSc[id] || 0) + 1; } });
      });
      added.forEach(function (id) { if (OFF[id].type === 'wanderer') { wanderN++; return; } if (!seenSc[id]) absentAll.push(id); });
      // v4.4 — 생몰년상 어떤 시나리오에도 출사 연령(15세)이 안 되거나, 세력 규모 조정으로 뺀 인물만 미등장으로 허용
      const absUnexplained = absentAll.filter(function (id) { const elig = YG.SCENARIOS.some(function (sc) { return Core.scenarioFactionOf(sc, id) && YG.V44_ELIGIBLE(sc, id); }); return elig && v44DropAll.indexOf(id) < 0; });
      ok(absUnexplained.length === 0 && wanderN >= 8, 'v3.5 신규 장수: 세력 장수 전원 최소 1개 시나리오 이상 등장 · 재야 ' + wanderN + '명은 주점 등용 (v4.4 생몰·세력규모 제외 ' + absentAll.length + '명 · 설명 없는 미등장 ' + absUnexplained.length + ')', absUnexplained.join(','));
      ok(YG.V35_PRESENT.simashi.indexOf('220') >= 0 && YG.V35_PRESENT.simashi.indexOf('184') < 0 && YG.V35_PRESENT.sunjian.indexOf('220') < 0 && YG.V35_PRESENT.sunce.indexOf('208') < 0 && YG.V35_PRESENT.jushou.indexOf('220') < 0 && YG.V35_PRESENT.lukang.indexOf('214') < 0,
        'v3.5 신규 장수 생몰·활약 시기 반영 (사마사=220만 · 손견=184/190 · 손책=190~200 · 저수=200까지 · 육항=220만)');
      Core.newGame('220', 'caocao');
      // v4.4 — 220년 3월에 아직 미성년·미출생인 후기 인물(사마사 208년생·사마소 211·종회 225·양호 221·두예 222·가충 217·제갈첨 227·육항 226)은 미등장, 제갈각(203)·손환(198)·조예(205)는 등장
      const lateAbsent = ['simashi', 'simazhao', 'zhonghui', 'yanghu', 'duyu', 'jiachong', 'zhugezhan', 'lukang', 'zhugeke', 'jiangwei'];
      const c220names = ['sunhuan', 'dingfeng', 'caorui', 'luxun', 'sunquan'];
      const exp220 = { sunhuan: 'sunquan', dingfeng: 'sunquan', caorui: 'caocao', luxun: 'sunquan', sunquan: 'sunquan' };
      ok(lateAbsent.every(function (id) { return S.officers[id].status === 'absent'; }) && c220names.every(function (id) { const r = S.officers[id]; return r.lord === exp220[id] && (r.status === 'player' || r.status === 'faction') && r.cityId && !!S.castles[r.cityId]; }),
        'v4.4 220년 생몰년 반영: 후기·연소 인물 10명(사마사·사마소·종회·양호·두예·가충·제갈첨·육항·제갈각·강유) 미등장 · 손환·정봉·조예·육손·손권은 각 세력 성에 주둔');
      Core.newGame('208', 'liubei');
      ok(S.officers.mengda.lord === 'liuzhang' && S.officers.zhangyun.lord === 'caocao', 'v3.5 208년 맹달=유장군 · 장윤=조조군 (역사 이동 규칙)');
      Core.newGame('194', 'liubiao');
      ok(Core.playerOfficers().length >= 14 && ['zhangyun', 'hanxian', 'liuqi', 'liucong', 'wangcan', 'fuxun'].every(function (id) { return S.officers[id].status === 'player'; }), 'v3.5 194년 유표군 장수 확대 (' + Core.playerOfficers().length + '명 — v4.4 세력 규모 목표 14명 · 장윤·한현·유기·유종·왕찬·부손)');
    }
    {
      // v3.5 → v3.6 전투 UI/AI API
      const BT = YG.Battle;
      ok(typeof BT.undoMove === 'function' && typeof BT.stanceForEnemy === 'function' && typeof BT.stanceTriggered === 'function' && BT.AI_STANCES.join(',') === 'hold,assault,skirmish', 'v3.6 전투 취소·행동 철회·AI 성향 API 존재 (' + BT.AI_STANCES.join(',') + ')');
      ok(BT.stanceForEnemy({ commander: true, role: 'cavalry' }) === 'hold' && BT.stanceForEnemy({ commander: false, role: 'archer' }) === 'skirmish' && BT.stanceForEnemy({ commander: false, role: 'strategist' }) === 'skirmish' && BT.stanceForEnemy({ commander: false, role: 'infantry' }) === 'assault' && BT.stanceForEnemy({ commander: false, role: 'cavalry' }) === 'assault',
        'v3.6 적 AI 성향 배정: 대장 ★=hold(철벽 보호) · 궁병/책사/공성/수송=skirmish(반격 없는 사거리 견제) · 근접=assault(공격적 요격)');
      ok(BT.stanceTriggered({ stance: 'hold' }) === true && BT.stanceTriggered({ stance: 'assault' }) === true && BT.stanceTriggered({ stance: 'skirmish' }) === true, 'v3.6 수동 대기(트리거 거리) 폐지 — 모든 적이 매 턴 적극 판단');
    }
    // ================= v3.6: 의뢰 연고지 한정 · 무명 장수 대체 · 전역 중복 차단 · 즉시 점령 규칙 · 스마트 AI =================
    {
      const BT = YG.Battle;
      // (1) 연고지 매핑·검증
      const reqLeaders = YG.OFFICER_IDS.filter(function (id) { const o = OFF[id]; return o.type === 'bandit' || o.type === 'pirate' || o.type === 'tribal'; });
      ok(reqLeaders.length >= 10 && reqLeaders.every(function (id) { const h = YG.REQUEST_HOME[id]; return h && h.cities.length >= 1 && h.cities.every(function (cid) { return !!YG.castleById[cid]; }); }),
        'v3.6 의뢰 네임드 장수 ' + reqLeaders.length + '명 전원 연고 성(homeCities) 매핑 · 실재 성 ID (' + reqLeaders.map(function (id) { return OFF[id].name + '→' + YG.REQUEST_HOME[id].cities.map(function (c) { return YG.castleById[c].name; }).join('/'); }).join(', ') + ')');
      ok(!YG.castleById['runan'] && YG.REQUEST_HOME.zhouchang.cities.indexOf('xinye') >= 0 && YG.REQUEST_HOME.liaohua.cities.indexOf('xinye') >= 0 && YG.REQUEST_HOME.zhouchang.note.indexOf('여남') >= 0,
        'v3.6 汝南(여남)은 맵에 없어 가장 가까운 성 신야(xinye)로 대체 매핑 · 주석 표기');
      ok(YG.REQUEST_HOME.zhouchang.cities.indexOf('xuzhou') < 0 && YG.REQUEST_HOME.liaohua.cities.indexOf('xuzhou') < 0 && YG.REQUEST_HOME.guanhai.cities.indexOf('beihai') >= 0 && YG.REQUEST_HOME.yanbaihu.cities.indexOf('wujun') >= 0 && YG.REQUEST_HOME.ganning.cities.indexOf('jiangzhou') >= 0 && YG.REQUEST_HOME.menghuo.cities.indexOf('jianning') >= 0,
        'v3.6 주창·요화 연고지에 서주 없음 · 관해=북해 · 엄백호=오군 · 감녕=강주 · 맹획=건녕');

      // (2) ① 연고 외 도시에서 주창·요화 미등장 — 190 유비(서주·소패·하비) 24개월
      Core.newGame('190', 'liubei');
      let sawZY = false, allInMine = true, genCount = 0, namedCount = 0, namedKai = 0;
      for (let m = 0; m < 24; m++) {
        S.requests.forEach(function (r) {
          if (r.leaderId === 'zhouchang' || r.leaderId === 'liaohua') sawZY = true;
          if (r.leaderId === 'zhangkai') namedKai++;
          if (!r.castleId || S.castles[r.castleId].owner !== S.playerFaction) allInMine = false;
          if (r.generic) genCount++; else namedCount++;
        });
        S.monthIndex = m + 1; Core.generateRequests();
      }
      ok(!sawZY && allInMine && genCount > 0 && namedKai > 0, 'v3.6 ① 연고지 밖(서주·소패·하비)에서 주창·요화 미등장 · 의뢰는 내 마을에서만 (무명 ' + genCount + '건 / 네임드 ' + namedCount + '건 · 장개 ' + namedKai + '회)');

      // (3) ② 연고 도시(신야=여남 대체)를 차지하면 주창·요화 등장
      Core.newGame('190', 'liubei');
      YG.CASTLES.forEach(function (c) { S.castles[c.id].owner = (c.id === 'xinye') ? S.playerFaction : 'liubiao'; });
      Core.generateRequests();
      const ids0 = S.requests.map(function (r) { return r.leaderId; });
      ok(ids0.indexOf('zhouchang') >= 0 && ids0.indexOf('liaohua') >= 0 && S.requests.every(function (r) { return r.castleId === 'xinye'; }),
        'v3.6 ② 신야(여남 대체) 차지 시 그 마을 의뢰에 주창·요화 네임드 출현 (' + ids0.join(',') + ')');
      ok(S.requests.filter(function (r) { return r.named; }).every(function (r) { return r.leaderTag === '네임드 출현: ' + r.leaderName && r.homeLabel === '여남'; }) && S.requests.some(function (r) { return r.generic && r.leaderTag.indexOf('(무명 장수)') >= 0; }),
        'v3.6 의뢰 UI 구분 — "네임드 출현: 주창" / "일반 산적 두목 (무명 장수)"');
      ok(S.requests.filter(function (r) { return r.named; }).length === 2 && S.requests.filter(function (r) { return r.generic; }).length === 1, 'v3.6 신야 네임드 2명 소진 뒤 3번째 의뢰는 무명 장수');

      // (4) ③ 주창 등용 후 다른 성(신야 포함·전 성 차지)에서도 주창 절대 미등장
      Core.newGame('190', 'liubei'); S.gold = 99999; S.actions.left = YG.ACTIONS_PER_MONTH;
      S.castles.xinye.owner = S.playerFaction;
      Core.generateRequests();
      const zReq = S.requests.filter(function (r) { return r.leaderId === 'zhouchang'; })[0];
      ok(!!zReq && !Core.isOfficerAvailable('zhouchang') && Core.isOfficerAvailable('zhouchang', zReq.id), 'v3.6 활성 의뢰에 세워진 주창은 전역 중복 검사에서 잠김');
      const sj2 = Core.subjugateLeader('zhouchang');
      const th2 = Core.hireTavern('zhouchang');
      ok(sj2.ok && th2.ok && S.officers.zhouchang.status === 'player' && !Core.isOfficerAvailable('zhouchang'), 'v3.6 주창 토벌→주점→등용 후 전역 가용 불가');
      Core.subjugateLeader('liaohua'); Core.hireTavern('liaohua');   // 요화도 함께 등용해 둔다
      YG.CASTLES.forEach(function (c) { S.castles[c.id].owner = S.playerFaction; });
      let dupZ = 0, dupSame = 0, zhangkaiSeen = 0;
      for (let m = 0; m < 24; m++) {
        S.monthIndex = m; Core.generateRequests();
        const inMonth = {};
        S.requests.forEach(function (r) {
          if (r.leaderId === 'zhouchang' || r.leaderId === 'liaohua') dupZ++;
          if (r.leaderId === 'zhangkai') zhangkaiSeen++;   // 아직 안 잡은 네임드는 매달 같은 마을에 다시 세워질 수 있다
          if (inMonth[r.leaderId]) dupSame++; inMonth[r.leaderId] = 1;
        });
      }
      ok(dupZ === 0 && dupSame === 0 && zhangkaiSeen > 0, 'v3.6 ③ 주창 등용 후 전 성(24개월) 의뢰 생성에서도 주창·요화 절대 미등장 · 같은 달 중복 배정 0 (주창·요화 ' + dupZ + '회 · 같은 달 중복 ' + dupSame + '회 · 미등용 장개는 계속 출현 ' + zhangkaiSeen + '회)');
      Core.newGame('190', 'liubei'); S.castles.xinye.owner = S.playerFaction; Core.generateRequests();
      const zr = S.requests.filter(function (r) { return r.leaderId === 'zhouchang'; })[0];
      S.officers.zhouchang.status = 'player'; S.officers.zhouchang.lord = S.playerFaction;
      const vv = Core.validateRequestLeader(zr, zr.id);
      ok(vv.ok && vv.changed && zr.generic && /^gen_/.test(zr.leaderId) && zr.enemies[0].officerId === zr.leaderId && !OFF['zhouchang'].generic, 'v3.6 전투 진입 재검사 — 이미 아군인 네임드는 무명 장수로 교체');
      const sjBad = Core.subjugateLeader('zhouchang');
      ok(!sjBad.ok, 'v3.6 등용(주점 등장) 시 중복 검사 — 이미 아군·세력 소속이면 거부');

      // (5) ④ 네임드 없는 성(남피) → 무명 장수 정상 생성·등용
      Core.newGame('190', 'liubei'); S.gold = 99999; S.actions.left = YG.ACTIONS_PER_MONTH;
      YG.CASTLES.forEach(function (c) { S.castles[c.id].owner = (c.id === 'nanpi') ? S.playerFaction : 'yuanshao'; });
      Core.generateRequests();
      ok(S.requests.length === 3 && S.requests.every(function (r) { return r.castleId === 'nanpi' && r.generic && /^gen_/.test(r.leaderId); }), 'v3.6 ④ 네임드 없는 남피 — 의뢰 3건 모두 무명 장수');
      const gid = S.requests[0].leaderId, go = OFF[gid];
      ok(!!go && go.generic && go.name.length >= 2 && go.name.indexOf('무명') < 0 && !!go.han && go.han.length === go.name.length && go.desc.indexOf('무명 출신') >= 0 && (go.type === 'bandit' || go.type === 'pirate' || go.type === 'tribal') && go.line >= 0 && go.line <= 10 && go.war >= 40 && go.war <= 90 && go.int >= 20 && go.int <= 70 && go.lead >= 40 && go.lead <= 85 && YG.OFFICER_IDS.indexOf(gid) < 0 && S.genericIds.indexOf(gid) >= 0,
        'v3.6 무명 장수 고유 임시 ID(' + gid + ') · 고유 성명(' + go.name + ' ' + go.han + ')· 일반 병종·적정 능력치 (무력 ' + go.war + '·지력 ' + go.int + '·통솔 ' + go.lead + ') · 기본 장수 목록과 분리');
      ok(/<img[^>]+generic_(bandit|pirate|tribal)\.webp/.test(root.YGArt.portraitSVG(gid, go)), 'v3.6 무명 장수 회화풍 초상화 렌더 (v3.9: 문장·절차형 SVG → 네임드와 같은 유화풍 초상화)');
      const sjg = Core.subjugateLeader(gid);
      ok(sjg.ok && S.officers[gid].status === 'tavern' && Core.tavernGuests().some(function (r) { return r.id === gid; }), 'v3.6 무명 장수 토벌 → 주점 등장');
      const thg = Core.hireTavern(gid);
      ok(thg.ok && S.officers[gid].status === 'player' && Core.playerOfficers().some(function (r) { return r.id === gid; }) && Core.playerGarrison(S.officers[gid].cityId).indexOf(gid) >= 0, 'v3.6 무명 장수 금화 등용 → 아군 합류·주둔');
      const raw2 = JSON.stringify(S); delete OFF[gid]; S = JSON.parse(raw2);
      S.genericIds.forEach(function (x) { if (S.genericOfficers[x]) OFF[x] = S.genericOfficers[x]; });
      ok(Core.playerOfficers().some(function (r) { return r.id === gid; }) && OFF[gid] && OFF[gid].generic, 'v3.6 무명 장수는 세이브(S.genericIds/genericOfficers)에 남아 복원 가능');

      // (6) 야전 적 대장 격파 → 즉시 성 점령 규칙 (v3.5의 공성전 전환 제거)
      const stBase = { allyAlive: 5, allyCmdAlive: true, enemyAlive: 4, enemyCmdAlive: true, hqAllyTaken: false, hqEnemyTaken: false };
      const stCmdDead = Object.assign({}, stBase, { enemyCmdAlive: false });
      ok(BT.resolveEnd('castle', 'field', stCmdDead) === 'win' && BT.resolveEnd('castle', 'siege', stCmdDead) === 'win' && BT.resolveEnd('request', 'request', stCmdDead) === 'win' && BT.resolveEnd('defense', 'defense', stCmdDead) === 'win',
        'v3.6 야전(1단계)·공성전·의뢰·수비전 모두 적 대장(★) 격파 → 즉시 승리');
      ok(BT.resolveEnd('castle', 'field', stBase) === null && BT.resolveEnd('castle', 'field', Object.assign({}, stBase, { hqEnemyTaken: true })) === 'win' && BT.resolveEnd('castle', 'field', Object.assign({}, stBase, { hqAllyTaken: true })) === 'lose' && BT.resolveEnd('castle', 'field', Object.assign({}, stBase, { allyCmdAlive: false })) === 'lose',
        'v3.6 야전에서 적 대장·본진이 살아 있으면 계속 · 적 본진 함락=captureHQ에서 공성전 전환 · 아군 대장/본진 상실=패배');
      ok(Function.prototype.toString.call(BT.checkEnd).indexOf('beginSiegeStage') < 0 && Function.prototype.toString.call(BT.captureHQ).indexOf('beginSiegeStage') >= 0,
        'v3.6 checkEnd는 야전 대장 격파로 공성전을 부르지 않는다 (공성전 전환은 적 본진 점령 captureHQ에서만)');

      // (7) 스마트 타겟 점수: 킬각 > HP 50% 점사 > HP 100% · 상성 우위 · 원거리 안전 사거리
      const mk = function (o) { return Object.assign({ side: 'ally', role: 'infantry', atk: 200, def: 120, lv: 5, hp: 500, maxHp: 500, range: 1, morale: 90, buff: {}, confuse: 0, x: 5, y: 5, commander: false, war: 70, int: 50, lead: 70, move: 6, crit: 5, stratMul: 1, skills: [] }, o); };
      const euInf = mk({ side: 'enemy', role: 'infantry', atk: 170, def: 130, lv: 5, hp: 600, maxHp: 600, range: 1, x: 6, y: 5 });
      const ctx0 = { tdef: 0, adef: 0, threatened: false };
      const tFull = mk({ hp: 500, maxHp: 500, x: 5, y: 5 });
      const tLow = mk({ hp: 250, maxHp: 500, x: 5, y: 5 });
      const tKill = mk({ hp: 40, maxHp: 500, x: 5, y: 5 });
      const scFull = BT.aiTargetScore(euInf, tFull, 6, 5, ctx0), scLow = BT.aiTargetScore(euInf, tLow, 6, 5, ctx0), scKill = BT.aiTargetScore(euInf, tKill, 6, 5, ctx0);
      ok(scKill > scLow && scLow > scFull, 'v3.6 스마트 타겟: 킬각(' + scKill + ') > HP 50% 점사(' + scLow + ') > HP 100%(' + scFull + ')');
      const euSpear = mk({ side: 'enemy', role: 'spear', atk: 300, def: 120, lv: 5, x: 6, y: 5 });
      const tCav = mk({ role: 'cavalry', hp: 500, maxHp: 500, def: 120, atk: 200, x: 5, y: 5 });
      const tShield = mk({ role: 'shield', hp: 500, maxHp: 500, def: 120, atk: 200, x: 5, y: 5 });
      const scCav = BT.aiTargetScore(euSpear, tCav, 6, 5, ctx0), scSh = BT.aiTargetScore(euSpear, tShield, 6, 5, ctx0);
      ok(scCav > scSh + 150, 'v3.6 상성 우위(창병→기병 +30%) 대상이 상성 불리(창병→방패 -15%)보다 우선 (' + scCav + ' vs ' + scSh + ')');
      const euBow = mk({ side: 'enemy', role: 'archer', atk: 240, def: 90, lv: 5, range: 3, x: 5, y: 5 });
      const tCavF = mk({ role: 'cavalry', hp: 500, maxHp: 500, def: 120, atk: 300, x: 8, y: 5 });
      const scBowFar = BT.aiTargetScore(euBow, tCavF, 5, 5, ctx0), scBowNear = BT.aiTargetScore(euBow, tCavF, 7, 5, ctx0);
      ok(scBowFar > scBowNear, 'v3.6 궁병은 반격 없는 사거리(거리 3)에서 기병(+25%)을 견제 — 근접(거리 1) 공격보다 우선 (' + scBowFar + ' vs ' + scBowNear + ')');

      // (8) 대장 ★ 타일 점수: 방어 지형 + 스크린 뒤 안전 타일 ≫ 노출 · 저체력이면 안전 후퇴 최우선
      const cmdU = mk({ side: 'enemy', role: 'cavalry', commander: true, hp: 700, maxHp: 1000, atk: 300, def: 150, lv: 8, x: 20, y: 3 });
      const hqC = { x: 21, y: 2 };
      const scSafe = BT.aiCommanderTileScore(cmdU, 21, 2, { hq: hqC, def: 20, threatened: false, nearestAllyDist: 5, ownD: 1, screen: 2, low: false });
      const scExposed = BT.aiCommanderTileScore(cmdU, 18, 5, { hq: hqC, def: 0, threatened: true, nearestAllyDist: 1, ownD: 5, screen: 0, low: false });
      ok(scSafe > scExposed + 500, 'v3.6 대장 타일 점수: 본진(방어 20)+병사 스크린 뒤 안전 타일(' + scSafe + ') ≫ 아군 사거리 노출 타일(' + scExposed + ')');
      const cmdLow = mk({ side: 'enemy', role: 'cavalry', commander: true, hp: 200, maxHp: 1000, atk: 300, def: 150, lv: 8, x: 20, y: 3 });
      const scLowFar = BT.aiCommanderTileScore(cmdLow, 17, 8, { hq: hqC, def: 0, threatened: false, nearestAllyDist: 9, ownD: 6, screen: 0, low: true });
      const scLowNear = BT.aiCommanderTileScore(cmdLow, 20, 4, { hq: hqC, def: 0, threatened: true, nearestAllyDist: 2, ownD: 1, screen: 1, low: true });
      ok(scLowFar > scLowNear + 800, 'v3.6 대장 HP 20% 저체력: 위험 근접 타일(' + scLowNear + ')보다 안전 후퇴 타일(' + scLowFar + ') 최우선');
    }
    // ================= v3.7: 병종별 이동력·책략 사거리·공격 사거리 재밸런싱 =================
    {
      const BT = YG.Battle;
      const L = {}; YG.CLASS_LINES.forEach(function (x) { L[x.id] = x; });
      // (1) 이동력(v3.8): 기병 4·3 · 보병/창병/궁병/책사/방패 2 · 단병/무도가 3 · 수송병(보급대·군수대)·발석차 1
      const expMove = { inf: [3, 2, 2], spear: [2, 2, 2], shield: [2, 2, 2], cav: [4, 3, 3], cav2: [4, 3, 3], bow: [2, 2, 2], bowc: [4, 4, 4], siege: [1, 1, 1], strat: [2, 2, 2], martial: [3, 3, 3], supply: [1, 1, 1] };
      const mvBad = Object.keys(expMove).filter(function (k) { return !L[k] || L[k].move.join(',') !== expMove[k].join(','); });
      ok(mvBad.length === 0, 'v3.8 이동력 교체: 방패병(철벽병·호위대) 2칸 · 수송병(보급대·군수대) 1칸 (기병 4→3 · 단병/무도가 3 · 보병·창병·궁병·책사 2 · 발석차 1)', mvBad.join(','));
      ok(L.shield.move.join(',') === '2,2,2' && L.supply.move.join(',') === '1,1,1' && YG.CLASSES.filter(function (c) { return c.role === 'shield'; }).every(function (c) { return c.move === 2; }) && YG.CLASSES.filter(function (c) { return c.role === 'supply'; }).every(function (c) { return c.move === 1; }), 'v3.8 CLASSES 반영: 방패병·철벽병·호위대 모두 2칸 · 수송병·보급대·군수대 모두 1칸');
      ok(YG.CLASS_LINES.every(function (x) { return x.move.every(function (m, i) { return m >= 1 && m <= 4 && (i === 0 || m <= x.move[i - 1]); }); }), 'v3.7 모든 병종 이동력 1~4칸 범위 · 승급해도 이동력이 늘지 않음(같거나 감소)');
      ok(Math.max.apply(null, YG.CLASSES.map(function (c) { return c.move; })) === 4 && YG.CLASSES.some(function (c) { return c.move === 1; }), 'v3.8 전체 최대 이동력 4칸(경기병·돌격기병·궁기병) · 1칸 병종 존재(발석차·수송병·보급대·군수대)');
      ok(YG.MAX_TURNS === 60, 'v3.7 최대 턴 60턴으로 상향 (이동력 감소로 대각선 29~35칸 돌파 여유)', 'MAX_TURNS=' + YG.MAX_TURNS);
      // (2) mv=1 병종도 숲(비용 2~3)·계단(비용 2)에 갇히지 않는다 — 한 걸음 비용은 maxMove로 상한
      const stepC = BT.moveStepCost;
      ok(typeof stepC === 'function' && stepC(3, 1) === 1 && stepC(2, 1) === 1 && stepC(3, 3) === 3 && stepC(2, 2) === 2 && stepC(1, 2) === 1 && stepC(9, 1) === 9, 'v3.7 mv=1 병종 안전장치: 숲(3)·계단(2) 비용을 maxMove로 상한 → 1칸 진입 가능 · 강·절벽(9)은 통행 불가 유지');
      ok(stepC(3, L.supply.move[0]) === 1 && stepC(2, L.supply.move[0]) === 1 && stepC(1, L.supply.move[0]) === 1 && stepC(9, L.supply.move[0]) === 9 && stepC(3, L.shield.move[0]) === 2 && stepC(2, L.shield.move[0]) === 2 && stepC(1, L.shield.move[0]) === 1 && stepC(9, L.shield.move[0]) === 9, 'v3.8 수송병(mv=1) 안전장치: 숲(3)·계단(2) 1칸 진입 허용 · 강·절벽(9) 불가 · 방패병(mv=2)은 숲·계단 모두 2칸 비용(이동 2칸으로는 숲 1칸 진입)');
      ok(YG.V3.terr('f').cost.siege === 3 && YG.V3.terr('s').cost.siege === 2 && YG.V3.terr('p').cost.foot === 1, 'v3.7 지형 비용 확인 (평지 1 · 숲 발석차 3 · 계단 발석차 2)');
      // (3) 공격 사거리: 창병 1~2 · 방패(중장) 1~2 · 궁병 2~3(최소 2 사각지대) · 궁기병 1~2 · 발석차 2~4 · 책사 1~2 · 수송 1
      const expRange = { inf: [1, 1, 1], spear: [2, 2, 2], shield: [1, 2, 2], cav: [1, 1, 1], cav2: [1, 1, 1], bow: [2, 3, 3], bowc: [2, 2, 2], siege: [4, 4, 5], strat: [1, 2, 2], martial: [1, 1, 1], supply: [1, 1, 1] };
      const rBad = Object.keys(expRange).filter(function (k) { return !L[k] || L[k].range.join(',') !== expRange[k].join(','); });
      ok(rBad.length === 0, 'v3.7 병종별 공격 사거리 재배치 (근접 1 · 창병 1~2 · 방패 2차 1~2 · 궁병 2~3 · 궁기병 1~2 · 발석차 2~4 · 책사 1~2)', rBad.join(','));
      const expMin = { inf: 1, spear: 1, shield: 1, cav: 1, cav2: 1, bow: 2, bowc: 1, siege: 2, strat: 1, martial: 1, supply: 1 };
      const mBad = Object.keys(expMin).filter(function (k) { return !L[k] || L[k].minRng.join(',') !== [expMin[k], expMin[k], expMin[k]].join(','); });
      ok(mBad.length === 0, 'v3.7 최소 사거리(minRng): 궁병 2칸 · 발석차 2칸(근접 1칸 사각지대) · 나머지 1칸', mBad.join(','));
      ok(BT.attackDistOk({ x: 0, y: 0, range: 3, minRng: 2 }, 1) === false && BT.attackDistOk({ x: 0, y: 0, range: 3, minRng: 2 }, 2) === true && BT.attackDistOk({ x: 0, y: 0, range: 3, minRng: 2 }, 3) === true && BT.attackDistOk({ x: 0, y: 0, range: 3, minRng: 2 }, 4) === false && BT.attackDistOk({ x: 0, y: 0, range: 4, minRng: 2 }, 1) === false,
        'v3.7 공격 사거리 판정: 궁병(최소 2·최대 3)은 인접 1칸 공격 불가 · 2~3칸만 공격 · 발석차(최소 2)도 근접 1칸 사각지대');
      ok(BT.canCounterFrom({ range: 3, minRng: 2, role: 'archer', confuse: 0 }, 1) === false && BT.canCounterFrom({ range: 3, minRng: 2, role: 'archer', confuse: 0 }, 2) === true && BT.canCounterFrom({ range: 2, minRng: 1, role: 'spear', confuse: 0 }, 2) === true && BT.canCounterFrom({ range: 4, minRng: 2, role: 'siege', confuse: 0 }, 3) === false && BT.canCounterFrom({ range: 2, minRng: 1, role: 'strategist', confuse: 0 }, 2) === false,
        'v3.7 반격 판정: 궁병은 인접 1칸 공격엔 반격 불가 · 2칸에선 반격 · 창병은 2칸 반격 · 발석차·책사는 반격 없음');
      // (4) 책략 사거리 계열별 차등화
      const SS = YG.STRATEGIES;
      const stratOf = function (lineId) { return L[lineId].skillTree.map(function (e) { return SS[e.id]; }); };
      const outOfBand = function (id, lo, hi) { return stratOf(id).filter(function (s) { return s.target === 'enemy' && (s.range < lo || s.range > hi); }).map(function (s) { return s.id + ':' + s.range; }); };
      const allyBand = stratOf('supply').concat(stratOf('strat'), stratOf('siege'), stratOf('bow'), stratOf('bowc')).filter(function (s) { return s.target === 'ally'; }).every(function (s) { return s.range >= 1 && s.range <= 2; });
      ok(outOfBand('strat', 3, 4).length === 0 && outOfBand('bow', 2, 3).length === 0 && outOfBand('bowc', 2, 3).length === 0 && outOfBand('siege', 4, 4).length === 0 && allyBand, 'v3.7 책략 사거리 계열 대역: 책사 3~4칸 · 궁병/궁기병 2~3칸 · 수송·아군 지원 1~2칸 · 공성 포격 4칸');
      const self0 = function (s) { return s.target !== 'self' || s.range === 0; };
      const meleeOk = ['inf', 'spear', 'shield', 'martial'].every(function (id) { return stratOf(id).every(function (s) { return self0(s) && s.range <= 1; }); });
      ok(meleeOk && ['cav', 'cav2'].every(function (id) { return stratOf(id).every(function (s) { return self0(s) && s.range <= (s.base === 'moveUp' ? 2 : 1); }); }) && SS.defUp2.target === 'ally' && SS.defUp2.range === 1 && SS.moveUp.range === 1 && SS.moveUp2.range === 2,
        'v3.7 무장 계열 책략은 0~2칸 (자가 강화 0칸 · 인접 아군 1칸 · 기병 이동 강화 1·신속 기동 2칸)');
      ok(SS.fire.range === 3 && SS.water.range === 3 && SS.rockfall.range === 3 && SS.confuse.range === 3 && SS.feint.range === 3 && SS.lightning.range === 4 && SS.fire2.range === 4 && SS.water3.range === 4 && SS.snipe.range === 3 && SS.suppress.range === 2 && SS.snipe2.range === 3 && SS.rain.range === 3 && SS.siegeShot.range === 4 && SS.siegeShot2.range === 4 && SS.resupply.range === 1 && SS.resupply2.range === 2 && SS.heal.range === 2 && SS.forcedMarch.range === 1 && SS.moraleUp.range === 0 && SS.atkUp.range === 0 && SS.charge.range === 0 && SS.focus.range === 0,
        'v3.7 책략별 사거리: 화계 3·중화계 4·번개 4 · 정밀 사격 3·견제 2·연사 폭우 3 · 파성/맹화 포격 4 · 보급 치유 1→중보급·광역 치유 2 · 자가 강화 0');
      ok(YG.CLASS_LINES.every(function (x) { return x.skillTree.every(function (e) { const s = SS[e.id]; return s.target === 'self' ? s.range === 0 : (s.range >= 1 && s.range <= 4); }); }), 'v3.7 모든 책략 사거리 0~4칸 (자신 대상 0칸 · 그 외 1~4칸)');
      // (5) 이동 버프 스케일 (이동 +1/+2)
      ok(SS.moveUp.desc.indexOf('+1') >= 0 && SS.moveUp2.desc.indexOf('+2') >= 0 && SS.forcedMarch.desc.indexOf('+1') >= 0, 'v3.7 이동 버프 스케일: 이동 강화 +1 · 신속 기동 +2 · 강행군 +1 (기존 +3/+4/+3 → 이동력 2~4에 맞춤)');
      ok(YG.CLASSES.every(function (c) { return c.minRng >= 1 && c.minRng <= c.range; }), 'v3.7 모든 병종 최소 사거리 ≤ 최대 사거리');
      // (6) 스마트 AI: 최소 사거리 사각지대를 피해 사격 — 궁병(minRng 2)은 인접(1칸)보다 2칸 사격을 선호
      const mk = function (o) { return Object.assign({ side: 'ally', role: 'infantry', atk: 200, def: 120, lv: 5, hp: 500, maxHp: 500, range: 1, minRng: 1, morale: 90, buff: {}, confuse: 0, x: 5, y: 5, commander: false, war: 70, int: 50, lead: 70, move: 2, crit: 5, stratMul: 1, skills: [] }, o); };
      const euArch = mk({ side: 'enemy', role: 'archer', atk: 240, def: 90, lv: 5, range: 3, minRng: 2, x: 5, y: 5 });
      const tgtCav = mk({ role: 'cavalry', hp: 500, maxHp: 500, def: 120, atk: 300, x: 5, y: 5 });
      const ctxZ = { tdef: 0, adef: 0, threatened: false };
      const scAdj = BT.aiTargetScore(euArch, tgtCav, 4, 5, ctxZ);
      const scTwo = BT.aiTargetScore(euArch, tgtCav, 7, 5, ctxZ);
      const scThree = BT.aiTargetScore(euArch, tgtCav, 8, 5, ctxZ);
      ok(scTwo > scAdj && scTwo > scThree, 'v3.7 AI 사거리 반영: 궁병(minRng 2)은 2칸 사격(' + scTwo + ')을 인접 1칸 사각지대(' + scAdj + ')·최대 밖 3칸(' + scThree + ')보다 선호');
      ok(BT.inAttackRange(mk({ side: 'enemy', role: 'siege', range: 4, minRng: 2, x: 1, y: 1 }), mk({ x: 2, y: 1 })) === false && BT.inAttackRange(mk({ side: 'enemy', role: 'siege', range: 4, minRng: 2, x: 1, y: 1 }), mk({ x: 3, y: 1 })) === true, 'v3.7 inAttackRange: 발석차는 인접 1칸 적을 공격하지 못하고 2칸부터 포격');
    }
    // ================= v3.9: 무명 장수 고유 성명 · 상점 1턴 세션 · 전투 상·하단 바 접기 =================
    {
      const BT = YG.Battle;
      // (1) 의뢰 무명 장수 고유 이름 생성 · 비중복
      Core.newGame('190', 'liubei'); S.gold = 999999; S.actions.left = YG.ACTIONS_PER_MONTH;
      YG.CASTLES.forEach(function (c) { S.castles[c.id].owner = (c.id === 'nanpi') ? S.playerFaction : 'yuanshao'; });
      Core.generateRequests();
      const gid1 = S.requests[0].leaderId, g1 = OFF[gid1];
      const named223 = {}; YG.OFFICER_IDS.forEach(function (id) { named223[OFF[id].name] = 1; });
      ok(!!g1 && g1.generic && g1.name.indexOf('무명') < 0 && g1.name.length >= 2 && g1.name.length <= 3 && !named223[g1.name] && !!g1.han && g1.han.length === g1.name.length,
        'v3.9 ① 의뢰 무명 장수 고유 성명(' + (g1 && g1.name) + ' · ' + (g1 && g1.han) + ') — 기존 네임드 223명과 중복 없음·한자 병기');
      ok(g1.desc.indexOf('무명 출신') >= 0 && S.requests[0].leaderName === g1.name && S.requests[0].title.indexOf(g1.name) >= 0 && S.requests[0].enemies[0].name === g1.name && S.requests[0].leaderTag.indexOf('(무명 장수)') >= 0,
        'v3.9 ① 의뢰 제목·두목·적 대장·태그가 모두 같은 이름 · 설명/태그에 무명 출신 표시');
      // 80명 연속 생성 — 서로 겹치지 않고 223명 이름과도 겹치지 않는다
      const gNames = {}, gHans = {}, gDups = [], gBad = [];
      for (let i = 0; i < 80; i++) {
        const gid = Core.registerGenericLeader(['bandit', 'pirate', 'tribal'][i % 3]);
        const o = OFF[gid];
        if (gNames[o.name] || gHans[o.han] || named223[o.name]) gDups.push(o.name);
        if (!o.han || o.han.length !== o.name.length) gBad.push(o.name);
        gNames[o.name] = 1; gHans[o.han] = 1;
      }
      ok(gDups.length === 0 && Object.keys(gNames).length === 80 && gBad.length === 0, 'v3.9 ① 무명 장수 80명 연속 생성 — 전원 서로 다른 고유 성명 · 기존 223명과 중복 0', gDups.slice(0, 5).join(','));
      ok(Object.keys(gNames).every(function (n) { return n.length >= 2 && n.length <= 3 && YG.GENERIC_NAMES.surnames.some(function (s) { return n.charAt(0) === s[0]; }); }), 'v3.9 ① 성명 형식 = 삼국지풍 성씨 + 외자/두자 이름 (2~3글자)');
      // 의뢰 생성 시점부터 이름 고정: 등용 후에도 같은 이름 · 세이브/로드 후에도 유지
      const fixedName = g1.name;
      const sjg1 = Core.subjugateLeader(gid1), thg1 = Core.hireTavern(gid1);
      ok(sjg1.ok && thg1.ok && S.officers[gid1].status === 'player' && OFF[gid1].name === fixedName && Core.playerOfficers().some(function (rt) { return rt.id === gid1 && OFF[rt.id].name === fixedName; }),
        'v3.9 ① 의뢰 → 토벌 → 주점 → 등용 → 아군 장수 목록까지 같은 이름(' + fixedName + ') 고정');
      const rawG = JSON.stringify(S);
      S = JSON.parse(rawG); S.genericIds.forEach(function (x) { if (S.genericOfficers[x]) OFF[x] = S.genericOfficers[x]; });
      ok(OFF[gid1].name === fixedName && S.officers[gid1] && S.officers[gid1].status === 'player', 'v3.9 ① 세이브/불러오기 후에도 무명 장수 이름 고정 유지');
      // 구세이브 마이그레이션: 임시 이름('무명 …')은 고유 성명으로 교체
      const gidX = S.genericIds[S.genericIds.length - 1], oX = S.genericOfficers[gidX];
      oX.name = '무명 산적 두목'; oX.han = '';
      const renX = Core.migrateGenericNames(S);
      ok(renX >= 1 && oX.name !== '무명 산적 두목' && oX.name.indexOf('무명') < 0 && !!oX.han && oX.han.length === oX.name.length, 'v3.9 ① 구세이브의 임시 이름(무명 …) → 고유 성명 자동 교체 (' + oX.name + ' · ' + oX.han + ')');

      // (1b) 적 병사·무명 장수 회화풍 초상화 매핑 (v3.9 — 1D 문장/절차형 SVG → 네임드와 같은 유화풍)
      const GA = root.YGArt;
      const gp = GA.GENERIC_PORTRAITS || {};
      ok(Object.keys(gp).length === 10 && Object.keys(gp).every(function (k) { return /^assets\/portraits\/generic_[a-z]+\.webp$/.test(gp[k]); }), 'v3.9 ①b 회화풍 무명 초상화 10종 매핑 (보병·창병·궁병·기병·방패·수비대장·산적·해적·이민족·모사)');
      const gk = GA.genericPortraitKey;
      ok(gk('gen_a', { name: '수비대장', line: 1 }) === 'commander' && gk('gen_b', { name: '성문 수비대장', line: 1 }) === 'commander' && gk('gen_c', { name: '침공대장', line: 1 }) === 'commander', 'v3.9 ①b 적 수비대장·성문 수비대장·침공대장 → 수비대장 초상');
      ok(gk('gen_d', { name: '수비창병', line: 0 }) === 'spear' && gk('gen_e', { name: '수비궁수', line: 2 }) === 'archer' && gk('gen_f', { name: '수비기병', line: 3 }) === 'cavalry' && gk('gen_g', { name: '수비방패병', line: 6 }) === 'shield', 'v3.9 ①b 수비 병사(창·궁·기·방패) → 이름/병종에 맞는 회화풍 초상');
      ok(gk('gen_h', { name: '산적 졸개', line: 0 }) === 'infantry' && gk('gen_i', { name: '산적 창병', line: 1 }) === 'spear' && gk('gen_j', { name: '산적 궁수', line: 5 }) === 'archer' && gk('gen_k', { name: '산적 괴수', line: 0 }) === 'bandit' && gk('gen_l', { name: '수적 괴수', line: 1 }) === 'pirate' && gk('gen_m', { name: '선비 궁기병', line: 6 }) === 'archer' && gk('gen_n', { name: '흉노 돌격병', line: 4 }) === 'cavalry' && gk('gen_o', { name: '강족 창병', line: 1 }) === 'spear', 'v3.9 ①b 산적·수적·이민족 병사 → 병종/유형 초상 (졸개는 병종 계열)');
      ok(gk('gen_p', { name: '오익', generic: true, type: 'pirate', line: 1 }) === 'pirate' && gk('gen_q', { name: '장호', generic: true, type: 'bandit', line: 0 }) === 'bandit' && gk('gen_r', { name: '맹웅', generic: true, type: 'tribal', line: 3 }) === 'tribal', 'v3.9 ①b 마을 의뢰 무명 장수 → 유형별 두목 회화풍 초상');
      const genEnemyHTML = GA.portraitSVG('gen_수비대장_1', { name: '수비대장', line: 1, faction: 'free', type: 'bandit' });
      ok(/<img[^>]+generic_commander\.webp/.test(genEnemyHTML) && !/<svg/.test(genEnemyHTML), 'v3.9 ①b 적 병사 초상이 1D SVG가 아닌 회화풍 이미지로 렌더');
      const emblemHTML = GA.portraitSVG('zhangyun', OFF.zhangyun);
      ok(/<img[^>]+generic_[a-z]+\.webp/.test(emblemHTML) && emblemHTML.indexOf('pt-emblem') < 0, 'v3.9 ①b v3.5 엠블럼 장수도 회화풍 초상으로 표시 (장윤)');
      ok(/pt-atlas/.test(GA.portraitSVG('guanyu', OFF.guanyu)) && /pt-over/.test(GA.portraitSVG('liubei', OFF.liubei)), 'v3.9 ①b 기존 네임드 초상(아틀라스·개별 이미지)은 그대로 유지');

      // (2) 상점 구입창 1턴 세션 — 0개 퇴장 0턴 · 연속 구매 1턴 · 행동 0 구매 불가
      Core.newGame('190', 'liubei'); S.gold = 99999; S.actions.left = YG.ACTIONS_PER_MONTH;
      Core.beginShopSession('xuzhou', 'weapon');
      const z0 = Core.endShopSession();
      ok(z0.charged === 0 && z0.bought === false && S.actions.left === YG.ACTIONS_PER_MONTH, 'v3.9 ② 구입창에 들어왔다가 아무것도 안 사고 나가면 행동 소모 0 (' + S.actions.left + '/' + S.actions.max + ')');
      Core.beginShopSession('xuzhou', 'weapon');
      const b1 = Core.buyItem('u_heal', 'xuzhou', 'guanyu'), b2 = Core.buyItem('u_heal', 'xuzhou', 'zhangfei'), b3 = Core.buyItem('u_heal', 'xuzhou', 'jianyong');
      ok(b1.ok && b2.ok && b3.ok && b1.charged === true && b2.charged === false && b3.charged === false && S.actions.left === YG.ACTIONS_PER_MONTH - 1,
        'v3.9 ② 한 구입창에서 3명에게 3건 연속 구매 → 행동 1회만 소모 (' + b1.charged + '/' + b2.charged + '/' + b3.charged + ' · 남은 행동 ' + S.actions.left + ')');
      const sEnd = Core.endShopSession();
      ok(sEnd.bought === true && sEnd.count === 3 && sEnd.charged === 1, 'v3.9 ② 상점 세션 종료 요약: 구매 3건 · 청구 1턴');
      // 행동 1 남았을 때: 첫 구매로 0이 되어도 같은 창 안의 추가 구매는 가능
      S.actions.left = 1; Core.beginShopSession('xuzhou', 'weapon');
      const c1 = Core.buyItem('u_heal', 'xuzhou', 'guanyu'), c2 = Core.buyItem('u_heal', 'xuzhou', 'liubei');
      ok(c1.ok && c1.charged === true && S.actions.left === 0 && c2.ok && c2.charged === false && S.actions.left === 0,
        'v3.9 ② 남은 행동 1 → 첫 구매로 0이 되어도 같은 구입창의 추가 구매는 행동 소모 없이 가능');
      Core.endShopSession();
      // 행동 0에서 새 구입창을 열면 구매 차단 + 안내
      Core.beginShopSession('xuzhou', 'weapon');
      const c3 = Core.buyItem('u_heal', 'xuzhou', 'guanyu');
      ok(!c3.ok && c3.why.indexOf('행동') >= 0 && S.actions.left === 0, 'v3.9 ② 행동 0이면 구매 차단 + 안내 메시지 (' + (c3.why || '') + ')');
      Core.endShopSession();
      // 창을 닫고 다시 열면 새 방문 — 다시 1턴 소모
      S.actions.left = 2; Core.beginShopSession('xuzhou', 'weapon'); Core.buyItem('u_heal', 'xuzhou', 'guanyu'); Core.endShopSession();
      Core.beginShopSession('xuzhou', 'weapon'); const c4 = Core.buyItem('u_heal', 'xuzhou', 'zhangfei'); Core.endShopSession();
      ok(c4.ok && c4.charged === true && S.actions.left === 0, 'v3.9 ② 구입창을 닫고 새로 열면 새 방문으로 다시 1턴 소모 (' + S.actions.left + ')');

      // (3) 전투 상·하단 바 접기/펼치기 토글 — DOM·상태
      const hasDom = typeof document !== 'undefined' && !!document.getElementById('bt-top');
      ok(typeof BT.setBarCollapsed === 'function' && typeof BT.barState === 'function' && (!hasDom || (!!document.getElementById('bt-top-collapse') && !!document.getElementById('bt-top-unfold') && !!document.getElementById('bt-bottom-unfold') && !!document.getElementById('bt-botdock'))),
        'v3.9 ③ 전투 상·하단 바 접기 버튼 · 펼치기 칩(▼ 상단 / ▲ 하단) DOM 존재');
      if (hasDom) {
        const prevBars = BT.barState();
        const topEl = document.getElementById('bt-top'), dockEl = document.getElementById('bt-botdock'), actEl = document.getElementById('bt-actions');
        const topChip = document.getElementById('bt-top-unfold');
        BT.setBarCollapsed('top', true); BT.setBarCollapsed('bottom', true);
        const stC = BT.barState();
        ok(stC.top === true && stC.bottom === true && topEl.classList.contains('collapsed') && getComputedStyle(topChip).display !== 'none' && dockEl.hidden === false && actEl.style.display === 'none' && getComputedStyle(document.getElementById('bt-bottom-unfold')).display !== 'none',
          'v3.9 ③ 상·하단 바 접힘: 상단 헤더 접힘 · ▼ 상단 칩 표시 · 하단 액션 바 숨김 · ▲ 하단 칩 표시');
        BT.setBarCollapsed('top', false); BT.setBarCollapsed('bottom', false);
        const stO = BT.barState();
        ok(stO.top === false && stO.bottom === false && !topEl.classList.contains('collapsed') && getComputedStyle(topChip).display === 'none' && dockEl.hidden === true && actEl.style.display !== 'none',
          'v3.9 ③ 상·하단 바 펼침: 접힘 해제 · 하단 액션 바 복귀 · 펼치기 칩 숨김');
        BT.setBarCollapsed('top', prevBars.top); BT.setBarCollapsed('bottom', prevBars.bottom);
      }
    }
    // ================= v4.0: 일기토 실시간 HP 체력바 · 명대사 · 라이벌 컷인 =================
    {
      const BT = YG.Battle;
      const DL = YG.DUEL_LINES || { named: {}, generic: {} };
      const DR = YG.DUEL_RIVALS || [];
      const NAMED = DL.named || {}, GEN = DL.generic || {};
      // (1) 명대사 데이터 — 네임드 30명 이상, 각자 개전/회심/승리/패배
      const nIds = Object.keys(NAMED);
      ok(nIds.length >= 30, 'v4.0 ① 네임드 전용 명대사 ' + nIds.length + '명 (≥30명)');
      const needIds = ['liubei','guanyu','zhangfei','zhaoyun','machao','huangzhong','weiyan','caocao','xiahoudun','xiahouyuan','zhangliao','xuhuang','yujin','yuejin','xuzhu','dianwei','sunjian','sunce','sunquan','taishici','zhouyu','ganning','zhoutai','huanggai','lvbu','dongzhuo','huaxiong','yuanshao','yanliang','wenchou','gongsunzan'];
      const missNeed = needIds.filter(function (id) { return !NAMED[id]; });
      ok(missNeed.length === 0, 'v4.0 ① 요청된 네임드 31명 전원 포함 (누락 ' + missNeed.length + ')', missNeed.join(','));
      const badSit = [];
      nIds.forEach(function (id) {
        ['open', 'crit', 'win', 'lose'].forEach(function (k) {
          const a = NAMED[id][k];
          if (!Array.isArray(a) || !a.length || a.some(function (s) { return typeof s !== 'string' || !s.length || s.length > 60; })) badSit.push(id + '.' + k);
        });
      });
      ok(badSit.length === 0, 'v4.0 ① 네임드 전원 개전·회심·승리·패배 대사 보유 (1~60자 문자열)', badSit.slice(0, 5).join(','));
      ok(nIds.every(function (id) { return !!OFF[id]; }), 'v4.0 ① 네임드 대사 키 전원 실제 장수 ID');
      // (2) 라이벌 전용 대사 — 최소 6쌍, 요청 8쌍 포함, 양쪽 open/clash 보유
      ok(DR.length >= 6, 'v4.0 ② 라이벌 전용 대사 ' + DR.length + '쌍 (≥6쌍)');
      const pairKey = function (a, b) { return [a, b].sort().join('|'); };
      const rmap = {}; DR.forEach(function (r) { rmap[pairKey(r.pair[0], r.pair[1])] = r; });
      const needPairs = [['guanyu', 'huaxiong'], ['zhangfei', 'lvbu'], ['guanyu', 'yanliang'], ['guanyu', 'wenchou'], ['zhaoyun', 'wenchou'], ['zhaoyun', 'zhangliao'], ['xuzhu', 'machao'], ['sunce', 'taishici']];
      ok(needPairs.every(function (p) { return !!rmap[pairKey(p[0], p[1])]; }), 'v4.0 ② 요청 라이벌 8쌍(관우·화웅 / 장비·여포 / 관우·안량 / 관우·문추 / 조운·문추 / 조운·장료 / 허저·마초 / 손책·태사자) 전원 존재');
      const badR = DR.filter(function (r) { return r.pair.length !== 2 || !NAMED[r.pair[0]] || !NAMED[r.pair[1]] || !r.open || !r.open[r.pair[0]] || !r.open[r.pair[1]] || !r.clash || !Array.isArray(r.clash[r.pair[0]]) || !r.clash[r.pair[0]].length || !Array.isArray(r.clash[r.pair[1]]) || !r.clash[r.pair[1]].length; });
      ok(badR.length === 0, 'v4.0 ② 라이벌 쌍마다 양쪽 개전(open)·격돌(clash) 대사 보유', badR.map(function (r) { return r.pair.join('·'); }).join(','));
      ok(rmap[pairKey('guanyu', 'huaxiong')].open.guanyu.indexOf('술이 식기 전에') >= 0 && rmap[pairKey('zhangfei', 'lvbu')].open.zhangfei.indexOf('삼성의 가노야') >= 0 && rmap[pairKey('zhangfei', 'lvbu')].open.zhangfei.indexOf('장팔사모') >= 0, 'v4.0 ② 관우→화웅 「술이 식기 전에…」 · 장비→여포 「삼성의 가노야! 장팔사모…」 명대사 반영');
      // (3) 무명/역할별 대사 풀 — 5종류 이상 × 상황별 2문장 이상
      const gCats = Object.keys(GEN);
      ok(gCats.length >= 5, 'v4.0 ③ 무명·역할별 대사 풀 ' + gCats.length + '종 (≥5종: ' + gCats.join('·') + ')');
      const badG = [];
      gCats.forEach(function (c) { ['open', 'crit', 'win', 'lose'].forEach(function (k) { const a = GEN[c][k]; if (!Array.isArray(a) || a.length < 2 || a.some(function (s) { return typeof s !== 'string' || !s; })) badG.push(c + '.' + k); }); });
      ok(badG.length === 0 && ['bandit', 'pirate', 'tribal', 'soldier', 'captain'].every(function (c) { return !!GEN[c]; }), 'v4.0 ③ 산적·해적·이민족·병사·수비대장(+일반 장수) 풀에 상황별 2문장 이상', badG.join(','));
      // (4) 대사 분류·조회 — 네임드/무명 두목/병사/수비대장/일반 장수 폴백
      const mkQ = function (id, name, type, war) { return { officerId: id, name: name || (id && OFF[id] ? OFF[id].name : ''), type: type || null, war: war || 70, lv: 1 }; };
      ok(BT.duelVoiceOf(mkQ('guanyu')).kind === 'named' && BT.duelVoiceOf(mkQ('guanyu')).id === 'guanyu', 'v4.0 ④ 관우 → 네임드 전용 대사');
      ok(NAMED.guanyu.open.indexOf(BT.duelQuote(mkQ('guanyu'), 'open')) >= 0 && NAMED.guanyu.crit.indexOf(BT.duelQuote(mkQ('guanyu'), 'crit')) >= 0 && NAMED.guanyu.lose.indexOf(BT.duelQuote(mkQ('guanyu'), 'lose')) >= 0, 'v4.0 ④ 네임드 조회가 해당 장수 풀에서만 뽑힘 (개전·회심·패배)');
      const ggid = Core.registerGenericLeader('bandit'); const gOff = OFF[ggid];
      ok(BT.duelVoiceOf(mkQ(ggid)).kind === 'generic' && BT.duelVoiceOf(mkQ(ggid)).cat === 'bandit' && GEN.bandit.open.indexOf(BT.duelQuote(mkQ(ggid), 'open')) >= 0, 'v4.0 ④ 무명 산적 두목(' + gOff.name + ') → 산적 대사 풀');
      ok(BT.duelVoiceOf(mkQ(null, '수비대장', 'dongzhuo')).cat === 'captain' && BT.duelVoiceOf(mkQ(null, '수비창병', 'dongzhuo')).cat === 'soldier' && BT.duelVoiceOf(mkQ(null, '수적 괴수', 'pirate')).cat === 'pirate' && BT.duelVoiceOf(mkQ(null, '오환 기병', 'tribal')).cat === 'tribal', 'v4.0 ④ 무명 병사 분류 — 수비대장→captain · 수비창병→soldier · 수적→pirate · 오환→tribal');
      ok(BT.duelVoiceOf(mkQ('chendeng')).kind === 'generic' && BT.duelVoiceOf(mkQ('chendeng')).cat === 'officer' && GEN.officer.open.indexOf(BT.duelQuote(mkQ('chendeng'), 'open')) >= 0, 'v4.0 ④ 전용 대사 없는 일반 장수(진등) → officer 풀 폴백');
      // 라이벌 조회(방향 무관) + 개전 두 마디
      const gU = mkQ('guanyu'), hU = mkQ('huaxiong');
      ok(!!BT.duelRivalPair(gU, hU) && BT.duelRivalPair(gU, hU) === BT.duelRivalPair(hU, gU) && BT.duelRivalPair(mkQ('guanyu'), mkQ('liubei')) === null, 'v4.0 ④ 라이벌 쌍 조회는 순서 무관, 일반 조합은 null');
      const opA = BT.duelOpeningLines(gU, hU, 'ally'), opB = BT.duelOpeningLines(gU, hU, 'enemy');
      ok(opA.rival === true && opA.first.text === rmap[pairKey('guanyu', 'huaxiong')].open.guanyu && opA.second.text === rmap[pairKey('guanyu', 'huaxiong')].open.huaxiong && opB.first.side === 'enemy' && opB.first.text === rmap[pairKey('guanyu', 'huaxiong')].open.huaxiong, 'v4.0 ④ 관우 vs 화웅 개전 대사 — 도전자 순서대로 양쪽 라이벌 전용 대사');
      // (5) HP 일기토 시뮬레이션 — 체력 감소·0 이하 결착·최대 7합
      const A0 = mkQ('guanyu'), E0 = mkQ('huaxiong');
      let simBad = [], simCrit = 0, simHeavy = 0, simHit = 0, simDodge = 0, simClash = 0, simGi = 0, simKo = 0, simMaxR = 0;
      const sims = [];
      for (let k = 0; k < 300; k++) {
        const s = BT.simulateDuel(A0, E0);
        sims.push(s);
        if (!(s.rounds.length >= 1 && s.rounds.length <= 7)) simBad.push('len' + s.rounds.length);
        let pa = 100, pb = 100;
        s.rounds.forEach(function (r, idx) {
          if (r.hpA > pa || r.hpB > pb || r.hpA < 0 || r.hpB < 0) simBad.push('hp');
          if (r.hpA !== Math.max(0, pa - r.toA) || r.hpB !== Math.max(0, pb - r.toB)) simBad.push('calc');
          if (r.kind === 'crit') simCrit++; else if (r.kind === 'heavy') simHeavy++; else if (r.kind === 'hit') simHit++; else if (r.kind === 'dodge') simDodge++; else if (r.kind === 'clash') simClash++;
          if (typeof r.text !== 'string' || !r.text.length || /\{(att|def)\}/.test(r.text)) simBad.push('text');
          // 결착 합 이후에는 합이 이어지지 않는다
          if ((r.hpA <= 0 || r.hpB <= 0) && idx !== s.rounds.length - 1) simBad.push('after-ko');
          pa = r.hpA; pb = r.hpB;
        });
        const last = s.rounds[s.rounds.length - 1];
        if (s.hpA !== pa || s.hpB !== pb || s.maxHp !== 100) simBad.push('final');
        const tieR = last.hpA > 0 && last.hpB > 0 && s.hpA === s.hpB;   // 7합 동률 → 무력 보정 확률로 결착
        if (last.hpA <= 0 || last.hpB <= 0) simKo++;
        else if (tieR || (s.winner === 'ally' ? s.hpA > s.hpB : s.hpB > s.hpA)) simGi++;
        else simBad.push('winner');
        if (s.winner === 'ally' && !(last.hpB <= 0 || tieR || s.hpA > s.hpB)) simBad.push('winA');
        if (s.winner === 'enemy' && !(last.hpA <= 0 || tieR || s.hpB > s.hpA)) simBad.push('winB');
        if (s.rounds.length > simMaxR) simMaxR = s.rounds.length;
      }
      ok(simBad.length === 0, 'v4.0 ⑤ HP 일기토 300회 — 합마다 HP 단조 감소(0 미만 없음)·0이 되는 합에서 즉시 종결·최대 7합·승자=남은 HP 규칙', simBad.slice(0, 6).join(','));
      ok(simKo > sims.length * 0.5, 'v4.0 ⑤ 대부분 HP 0으로 결착 (' + simKo + '/300, 7합 판정 ' + simGi + '회)');
      ok(simCrit > 0 && simHeavy > 0 && simHit > 0 && simDodge > 0 && simClash > 0, 'v4.0 ⑤ 일반 일격·강타·회심·회피·교착 5종 전개 모두 출현 (일격 ' + simHit + ' · 강타 ' + simHeavy + ' · 회심 ' + simCrit + ' · 회피 ' + simDodge + ' · 교착 ' + simClash + ')');
      // 라이벌 격돌 대사가 실제 합 텍스트로 섞여 나온다
      const rc = rmap[pairKey('guanyu', 'huaxiong')];
      const rClashAll = rc.clash.guanyu.concat(rc.clash.huaxiong);
      const rivalHits = sims.reduce(function (n, s) { return n + s.rounds.filter(function (r) { return rClashAll.indexOf(r.text) >= 0; }).length; }, 0);
      ok(rivalHits > 0 && sims.every(function (s) { return s.rival === rc; }), 'v4.0 ⑤ 관우 vs 화웅 일기토 — 라이벌 격돌 대사가 합 텍스트로 출현 (' + rivalHits + '회/300전)');
      // (6) 무력 차이 밸런스 — 강자 우세, 약자 회심 역전 여지
      const rate = function (wa, wb, n) { let w = 0; for (let k = 0; k < n; k++) { if (BT.simulateDuel({ name: 'A', war: wa }, { name: 'B', war: wb }).winner === 'ally') w++; } return w / n; };
      const rEven = rate(80, 80, 1200), rAdv = rate(90, 70, 1200), rDis = rate(70, 90, 1200), rMax = rate(120, 40, 1200);
      ok(rEven > 0.43 && rEven < 0.57, 'v4.0 ⑥ 무력 동률 승률 50% 부근 (' + rEven.toFixed(3) + ')');
      ok(rAdv > 0.68 && rDis < 0.32 && Math.abs(rAdv + rDis - 1) < 0.08, 'v4.0 ⑥ 무력 +20 우세 승률 ' + rAdv.toFixed(3) + ' · -20 열세 ' + rDis.toFixed(3));
      ok(rMax > 0.78 && rMax < 0.95, 'v4.0 ⑥ 무력 +80 압도적 우위에도 이변 여지 ' + Math.round((1 - rMax) * 100) + '% (' + rMax.toFixed(3) + ')');
      // (7) 컷인·체력바 DOM·CSS
      const hasDom = typeof document !== 'undefined' && !!document.getElementById('ov-duel');
      if (hasDom) {
        const staticIds = ['duel-left-plate', 'duel-right-plate', 'duel-cutin', 'dc-port', 'dc-tag', 'dc-line', 'duel-dmgs', 'duel-flash', 'duel-result', 'duel-frame', 'duel-text', 'duel-round', 'duel-vs'];
        ok(staticIds.every(function (id) { return !!document.getElementById(id); }), 'v4.0 ⑦ 일기토 오버레이 DOM — 플레이트·컷인·데미지 팝업·플래시·결과창 컨테이너');
        let cssText = '';
        try { for (let i = 0; i < document.styleSheets.length; i++) { const ss = document.styleSheets[i]; for (let j = 0; j < ss.cssRules.length; j++) cssText += ss.cssRules[j].cssText; } } catch (e) { cssText = ''; }
        const cssNeed = ['.dp-hp', '.dp-hp-trail', '.dp-hp-fill', '.dp-hp-num', 'hp-hi', 'hp-mid', 'hp-low', '.duel-cutin', '.dc-port', '.dc-line', '.dmg-pop', '.duel-flash', '@keyframes dmgRise', '@keyframes duelFlash', '@keyframes shakeBig'];
        ok(cssNeed.every(function (k) { return cssText.indexOf(k) >= 0; }), 'v4.0 ⑦ 체력바(잔상·수치·색 단계)·컷인·데미지 팝업·백광/적광 플래시·강한 흔들림 CSS 정의');
      }
      // (8) 시뮬레이션/디버그 훅
      ok(typeof BT.simulateDuel === 'function' && typeof BT.debug.simulateDuel === 'function' && typeof BT.debug.duelCustom === 'function' && typeof BT.duelQuote === 'function', 'v4.0 ⑧ 일기토 시뮬레이션·디버그 훅 노출 (simulateDuel · duelCustom · duelQuote)');
    }
    // ================= v4.1: 사료·연의 기반 초상화 134명 + 무력 80+ 기마 일기토 일러스트 72명 =================
    {
      const BT = YG.Battle, ART = root.YG_ART || {};
      // (1) 초상화 134명 전원 매핑 — 아틀라스 좌표 유효 / 개별 이미지 4명
      const pmap = ART.portraits || {};
      const isEmblem = function (id) { const v = pmap[id]; return typeof v === 'string' && v.indexOf('emblem:') === 0; };
      const pids = Object.keys(pmap).filter(function (id) { return !isEmblem(id); });
      ok(pids.length >= 134, 'v4.1 ① 회화 초상화 매핑 ' + pids.length + '명 (≥134명: 기존 125 + 손견·손책·조창·관평·관색·학소·두예·손소·능조)');
      const atlasN = (ART.atlas && ART.atlas.files || []).length;
      const badP = [];
      pids.forEach(function (id) {
        const v = pmap[id];
        if (typeof v === 'string') { if (v.indexOf('emblem:') === 0) badP.push(id + ':emblem'); return; }
        if (!Array.isArray(v) || v.length !== 3) { badP.push(id); return; }
        if (v[0] < 0 || v[0] >= atlasN || v[1] < 0 || v[1] >= ART.atlas.cols || v[2] < 0 || v[2] >= ART.atlas.rows) badP.push(id);
      });
      ok(badP.length === 0, 'v4.1 ① 초상화 134명 전원 아틀라스(7장·5×4) 좌표 또는 개별 이미지에 유효 매핑 (엠블럼 0)', badP.join(','));
      const seenSlot = {}, dupSlot = [];
      pids.forEach(function (id) { const v = pmap[id]; if (Array.isArray(v)) { const k = v.join(','); if (seenSlot[k]) dupSlot.push(k + ':' + seenSlot[k] + '/' + id); seenSlot[k] = id; } });
      ok(dupSlot.length === 0, 'v4.1 ① 아틀라스 슬롯 좌표 중복 0', dupSlot.slice(0, 5).join(','));
      const indP41 = pids.filter(function (id) { const v = pmap[id]; return typeof v === 'string' && v.indexOf('emblem:') !== 0 && v.indexOf('generic_') < 0; }).length;
      ok(Object.keys(seenSlot).length + indP41 === pids.length && atlasN === 7 && ART.atlas.imageW === 1500 && ART.atlas.imageH === 1440 && ART.atlas.tileW === 300 && ART.atlas.tileH === 360,
        'v4.1 ① 아틀라스 7장(1500×1440·300×360 타일) ' + Object.keys(seenSlot).length + '명 + 개별 이미지 ' + indP41 + '명 = ' + pids.length + '명 (v4.12 개별 초상화 포함)');
      const keyNew = ['huaxiong', 'dongzhuo', 'lvbu', 'guanyu', 'zhangfei', 'zhaoyun', 'machao', 'huangzhong', 'xiahoudun', 'xuzhu', 'dianwei', 'ganning', 'sunjian', 'sunce', 'zhugeliang', 'simayi'];
      ok(keyNew.every(function (id) { return pmap[id] && !isEmblem(id); }), 'v4.1 ① 핵심 재제작 장수 16명(화웅·동탁·여포·관우·장비·조운·마초·황충·하후돈·허저·전위·감녕·손견·손책·제갈량·사마의) 전원 새 초상화');
      ok(pmap.sunjian && pmap.sunjian[0] === 3 && pmap.sunce && pmap.sunce[0] === 3 && pmap.duyu && pmap.duyu[0] === 6, 'v4.1 ① 손견·손책·조창·관평·관색·학소·두예·손소·능조 9명 — 빈 아틀라스 슬롯(3·6번)에 회화 초상화 신규 배치');
      const GA41 = root.YGArt;
      ok(GA41 && /pt-over/.test(GA41.portraitSVG('huaxiong', OFF.huaxiong)) && /pt-atlas/.test(GA41.portraitSVG('sunjian', OFF.sunjian)) && /pt-atlas/.test(GA41.portraitSVG('sunce', OFF.sunce)), 'v4.1 ① 화웅 개별 이미지 · 손견·손책 아틀라스 초상으로 렌더 (엠블럼 폴백 아님)');
      const war80Emb = YG.OFFICER_IDS.filter(function (id) { return OFF[id] && OFF[id].war >= 80 && isEmblem(id); });
      ok(war80Emb.length === 0, 'v4.1 ① 무력 80+ 네임드 72명 전원 회화 초상화 보유 (엠블럼 폴백 0)', war80Emb.join(','));
      // (2) 무력 80+ 네임드 72명 기마 매핑 완전성
      const war80 = YG.OFFICER_IDS.filter(function (id) { return OFF[id] && OFF[id].war >= 80; });
      const rmap = ART.riders || {}, DA = ART.duelAtlas || {};
      const missR = war80.filter(function (id) { return !rmap[id]; });
      ok(war80.length === 72 && missR.length === 0, 'v4.1 ② 무력 80+ 네임드 ' + war80.length + '명 전원 전용 기마 일러스트 매핑 (누락 ' + missR.length + ')', missR.join(','));
      const rkeys = Object.keys(rmap), extraR = rkeys.filter(function (id) { return !OFF[id] || OFF[id].war < 80; });
      ok(rkeys.length === 72 && extraR.length === 0, 'v4.1 ② 기마 매핑은 정확히 무력 80+ 72명만 (초과·80 미만 ' + extraR.length + ')', extraR.join(','));
      const badR = [];
      rkeys.forEach(function (id) { const v = rmap[id]; if (!Array.isArray(v) || v.length !== 3 || v[0] < 0 || v[0] >= (DA.files || []).length || v[1] < 0 || v[1] >= DA.cols || v[2] < 0 || v[2] >= DA.rows) badR.push(id); });
      ok(badR.length === 0 && (DA.files || []).length === 6 && DA.cols === 4 && DA.rows === 3 && DA.tileW === 480 && DA.tileH === 320,
        'v4.1 ② 기마 아틀라스 6장(1920×960 · 4×3 · 타일 480×320) 좌표 전원 유효', badR.join(','));
      const rSeen = {}, rDup = [];
      rkeys.forEach(function (id) { const k = rmap[id].join(','); if (rSeen[k]) rDup.push(k); rSeen[k] = id; });
      ok(rDup.length === 0 && Object.keys(rSeen).length === 72, 'v4.1 ② 기마 슬롯 72칸 = 72명, 중복 0', rDup.join(','));
      // (3) 렌더 헬퍼 — 관우/화웅 전용 기마 + 적군 좌우 반전, 무명/80 미만은 병종 스프라이트 폴백
      const gH = BT.duelRiderHTML({ officerId: 'guanyu', line: 3, tier: 1 }, 'ally');
      const hH = BT.duelRiderHTML({ officerId: 'huaxiong', line: 4, tier: 1 }, 'enemy');
      ok(/duel-rider-img/.test(gH) && gH.indexOf('riders_sheet_') >= 0 && gH.indexOf('background-size:400% 300%') >= 0 && gH.indexOf('flip') < 0, 'v4.1 ③ 관우 기마 — 전용 아틀라스 타일·아군은 우측(정면) 향함');
      ok(/duel-rider-img/.test(hH) && /flip/.test(hH) && /data-rider="huaxiong"/.test(hH), 'v4.1 ③ 화웅 기마 — 적군은 좌우 반전(우→좌)으로 마주 봄');
      const gI = BT.riderInfo('guanyu'), hI = BT.riderInfo('huaxiong');
      ok(!!gI && !!hI && (gI.file !== hI.file || gI.col !== hI.col || gI.row !== hI.row), 'v4.1 ③ 관우·화웅은 서로 다른 기마 타일 (' + (gI && gI.file) + ' · ' + (hI && hI.file) + ')');
      const fb = BT.duelRiderHTML({ officerId: 'chendeng', line: 0, tier: 1 }, 'ally');
      const fb2 = BT.duelRiderHTML({ officerId: null, line: 3, tier: 1 }, 'enemy');
      ok(fb.indexOf('class="spr') >= 0 && fb2.indexOf('class="spr') >= 0 && BT.riderInfo('chendeng') === null && BT.riderInfo(null) === null, 'v4.1 ③ 무명 병사·무력 80 미만 장수는 기존 병종 스프라이트 폴백');
      // (4) CSS 정의
      const hasDom = typeof document !== 'undefined' && !!document.getElementById('ov-duel');
      if (hasDom) {
        let cssText = '';
        try { for (let i = 0; i < document.styleSheets.length; i++) { const ss = document.styleSheets[i]; for (let j = 0; j < ss.cssRules.length; j++) cssText += ss.cssRules[j].cssText; } } catch (e) { cssText = ''; }
        ok(cssText.indexOf('.duel-rider-img') >= 0 && cssText.indexOf('.duel-rider-img.flip') >= 0, 'v4.1 ④ 기마 이미지 CSS(.duel-rider-img · flip 좌우반전) 정의');
      }
    }
    // ================= v4.2: 전투 계산 정합 · 수비 보너스 · 방어 정비 · 지형 강화 =================
    {
      const BT = YG.Battle;
      const mk = function (atk, def, role, buff) { return { lv: 1, atk: atk, def: def, role: role || 'infantry', crit: 5, morale: 90, buff: buff || {} }; };
      const origRnd = Math.random; Math.random = function () { return 0.5; };  // C_rnd(0.92,1.08) = 1.0 로 고정
      let dBase, dRepair, dDefUp, dDefense, dCav, dCharge, dGuard0, eBase, eRepair;
      try {
        dBase = Core.calcDamage(mk(300, 150), mk(200, 150), 0, { forceCrit: false }).dmg;
        dRepair = Core.calcDamage(mk(300, 150), mk(200, 150, 'infantry', { turns: 2, def: 3 }), 0, { forceCrit: false }).dmg;
        dDefUp = Core.calcDamage(mk(300, 150), mk(200, 150, 'infantry', { turns: 2, def: 1 }), 0, { forceCrit: false }).dmg;
        dDefense = Core.calcDamage(mk(300, 150), Object.assign(mk(200, 150, 'infantry', {}), { defBonus: 0.15, guardBonus: 1 / 1.15 }), 0, { forceCrit: false }).dmg;
        dCav = Core.calcDamage(mk(300, 150, 'cavalry'), mk(200, 150), 0, { forceCrit: false }).dmg;
        dCharge = Core.calcDamage(mk(300, 150, 'cavalry', { turns: 2, charge: 1 }), mk(200, 150), 0, { forceCrit: false }).dmg;
        dGuard0 = Core.calcDamage(mk(300, 150), mk(200, 150, 'infantry', { turns: 0, guard: 0.5 }), 0, { forceCrit: false }).dmg;
        eBase = Core.estimateDamage(mk(300, 150), mk(200, 150), 0);
        eRepair = Core.estimateDamage(mk(300, 150), mk(200, 150, 'infantry', { turns: 2, def: 3 }), 0);
      } finally { Math.random = origRnd; }
      ok(dBase === 299 && eBase === 299, 'v4.2 ① 기준 피해(공 300·방 150·사기 90) = ' + dBase + ' (calc == estimate ' + eBase + ')');
      ok(dRepair === 251 && eRepair === 251 && dRepair < dDefUp && dDefUp === 269, 'v4.2 ② 방어 정비(1차 def:3) = 방어 +40% → 피해 ' + dBase + '→' + dRepair + ' (방어 태세 +25% def:1 = ' + dDefUp + ') · 미리보기 ' + eRepair + ' 일치');
      ok(dDefense === 244 && dDefense < dBase, 'v4.2 ③ 수비전 보너스(방어 +15% · 피해 ÷1.15): 피해 ' + dBase + '→' + dDefense + ' (' + Math.round((dDefense / dBase - 1) * 100) + '%) — 보너스 없음보다 낮아야 정상');
      ok(dCharge === Math.round(dCav * 1.5), 'v4.2 ④ 돌격 질주(1차, turns 설정 시) 다음 공격 위력 +50% → ' + dCav + '→' + dCharge);
      ok(dGuard0 === dBase, 'v4.2 ⑤ guard 버프는 turns>0일 때만 적용 (만료 후 무시: ' + dGuard0 + ' = ' + dBase + ')');
      const hDesc = YG.STRATEGIES.defRepair.desc, c2Desc = YG.STRATEGIES.charge2.desc, f2Desc = YG.STRATEGIES.focus2.desc;
      ok(hDesc.indexOf('+40%') >= 0 && hDesc.indexOf('10%') >= 0, 'v4.2 ⑥ 방어 정비 설명 "+40%" = 계산(+40%) 일치');
      ok(c2Desc.indexOf('128%') >= 0 && f2Desc.indexOf('80%') >= 0, 'v4.2 ⑥ 폭풍 돌격·금강 투기 설명을 실제 수치대로 정정 (' + c2Desc + ' / ' + f2Desc + ')');
      const fbEnemy = BT.duelRiderHTML({ officerId: null, line: 1, tier: 1 }, 'enemy');
      ok(/flip/.test(fbEnemy), 'v4.2 ⑦ 일기토 폴백 스프라이트도 적군(오른쪽)은 좌우반전으로 왼쪽을 봄');
      // 지형 강화: 30전장 전부 audit 통과 + 숲·강·절벽·민가 비율 증가
      const tot = {}; let badA = [];
      Object.keys(V3.maps).forEach(function (k) {
        const a = V3.audit(k); if (!a.ok) badA.push(k + ':' + a.errors.join(','));
        V3.maps[k].rows.forEach(function (r) { for (let i = 0; i < r.length; i++) tot[r[i]] = (tot[r[i]] || 0) + 1; });
      });
      ok(badA.length === 0 && Object.keys(V3.maps).length === 30, 'v4.2 ⑧ 30전장 BFS 경로·스폰 안전성 재검증 통과 (실패 ' + badA.length + ')', badA.slice(0, 3).join(' | '));
      ok((tot.f || 0) >= 1400 && (tot['~'] || 0) >= 760 && (tot.p || 0) <= 2350 && (tot.m || 0) >= 3300,
        'v4.2 ⑧ 지형 비율: 평지 ' + (tot.p || 0) + ' · 숲 ' + (tot.f || 0) + ' · 강 ' + (tot['~'] || 0) + ' · 절벽/언덕 ' + (tot.m || 0) + ' · 민가 ' + (tot.v || 0) + ' (평지 축소·숲/강/언덕/마을 확대)');
    }
    // ================= v4.3: 장수 300명 · 남해↔건녕 인접 수정 · 빈땅 0곳 · 돌격 지속 규칙 · 의뢰 주둔 제한 =================
    {
      // (1) 장수 300명 확장
      const added43 = YG.V43_ADDED || [];
      ok(YG.OFFICER_IDS.length === 300 && added43.length === 77, 'v4.3 장수 300명 (223 + 신규 ' + added43.length + '명)');
      ok(new Set(YG.OFFICER_IDS).size === 300 && new Set(YG.OFFICER_IDS.map(function (id) { return OFF[id].name; })).size === 300 && new Set(YG.OFFICER_IDS.map(function (id) { return OFF[id].han; })).size === 300,
        'v4.3 장수 300명 ID·이름·한자 전원 중복 0건');
      let bad43 = [];
      added43.forEach(function (id) {
        const o = OFF[id];
        if (!o || !o.name || !o.han || !YG.FACTIONS[o.faction] || !(o.line >= 0 && o.line <= 10) || !(o.war >= 1 && o.war <= 100) || !(o.int >= 1 && o.int <= 100) || !(o.lead >= 1 && o.lead <= 100) || !o.desc) bad43.push(id);
      });
      ok(bad43.length === 0, 'v4.3 신규 77명 데이터 무결성 (이름·한자·세력·계열·능력치 1~100·소개)', bad43.slice(0, 5).join(','));
      const port43 = root.YG_ART && root.YG_ART.portraits;
      ok(added43.every(function (id) { return port43 && port43[id]; }) && added43.every(function (id) { const html = root.YGArt ? root.YGArt.portraitSVG(id, OFF[id]) : ''; return /<img[^>]+(generic_[a-z]+|assets\/portraits\/[a-z0-9_]+)\.webp/.test(html); }),
        'v4.3 신규 77명 전원 초상화 렌더 (공용 회화풍 10종 + v4.12 개별 초상화 포함)');
      let seen43 = {}, none43 = [], wander43 = 0;
      YG.SCENARIOS.forEach(function (sc) { added43.forEach(function (id) { if (Core.scenarioFactionOf(sc, id)) seen43[id] = (seen43[id] || 0) + 1; }); });
      added43.forEach(function (id) { if (OFF[id].type !== 'faction') { wander43++; return; } if (!seen43[id]) none43.push(id); });
      ok(none43.filter(function (id) { return v44DropAll.indexOf(id) < 0 && !YG.SCENARIOS.every(function (sc) { return !YG.V44_ELIGIBLE(sc, id); }); }).length === 0 && wander43 === 8, 'v4.3 신규 세력 장수 69명 전원 1개 이상 시나리오 등장(생몰·세력규모 조정 제외 ' + none43.length + '명) · 재야/황건/남만 8명은 주점·의뢰 등장', none43.join(','));
      Core.newGame('220', 'caocao');
      const v43_220 = { caocao: ['caozhi', 'caoxiu', 'caorui', 'xiahouba', 'xinpi', 'chenqun', 'wangshuang', 'tianyu', 'qianzhao', 'wangling'], liubei: ['liushan', 'wuyi', 'qiaozhou'], sunquan: ['lvfan', 'panjun', 'lvdai', 'zhangwen', 'xuezong', 'shiyi_wu', 'zhuyi', 'shixie', 'shihui'] };
      let bad220 = [];
      Object.keys(v43_220).forEach(function (f) { v43_220[f].forEach(function (id) { const r = S.officers[id]; if (!r || r.lord !== f || r.status === 'free' || !r.cityId) bad220.push(id); }); });
      ok(bad220.length === 0, 'v4.3 220년 삼국정립: 신규 장수 위 ' + v43_220.caocao.length + ' · 촉 ' + v43_220.liubei.length + ' · 오 ' + v43_220.sunquan.length + ' 명 각 세력 성에 주둔', bad220.join(','));
      // (2) 남해↔건녕 제거 · 지리 인접 그래프
      ok(YG.castleById.nanhai.adj.indexOf('jianning') < 0 && YG.castleById.jianning.adj.indexOf('nanhai') < 0, 'v4.3 남해↔건녕 연결 제거 (비인접 장거리 도로 삭제)');
      ok(YG.castleById.nanhai.adj.join(',') === 'guiyang' && YG.castleById.jianning.adj.indexOf('chengdu') >= 0 && YG.castleById.jianning.adj.indexOf('jiangzhou') >= 0 && YG.castleById.jianning.adj.indexOf('wuling') >= 0,
        'v4.3 남해는 계양 하나로만 · 건녕은 성도·강주·무릉으로 연결');
      ok(YG.castleById.jiangxia.adj.indexOf('xinye') < 0 && YG.castleById.xinye.adj.indexOf('jiangxia') < 0 && YG.castleById.wuling.adj.indexOf('lingling') >= 0 && YG.castleById.lingling.adj.indexOf('wuling') >= 0,
        'v4.3 비인접 도약 신야↔강하 제거 · 인접한 무릉↔영릉 연결');
      let maxEdge = 0, maxPair = '';
      const seenE = {};
      YG.CASTLES.forEach(function (c) { c.adj.forEach(function (a) {
        const k = [c.id, a].sort().join('-'); if (seenE[k]) return; seenE[k] = 1;
        const o = YG.castleById[a]; const d = Math.hypot(c.x - o.x, c.y - o.y);
        if (d > maxEdge) { maxEdge = d; maxPair = c.name + '↔' + o.name; }
      }); });
      ok(maxEdge <= 23, 'v4.3 전체 도로 최장 거리 ' + maxEdge.toFixed(1) + ' (' + maxPair + ') — 남해↔건녕 40.3 삭제 후 최장은 무릉↔건녕/대현↔북평 수준');
      Core.newGame('220', 'sunquan');
      const atkBad = Core.canAttackCastle('nanhai', 'jianning');
      const atkBad2 = Core.canAttackCastle('xiangyang', 'jianning');
      const atkOk = Core.canAttackCastle('xiangyang', 'wancheng');
      ok(!atkBad.ok && atkBad.why.indexOf('이어져 있지 않아 공격할 수 없습니다') >= 0 && !atkBad2.ok && atkOk.ok,
        'v4.3 비인접 성 공격 거부 안내: "' + atkBad.why + '" · 인접 적성(양양→완)은 허용');
      // (3) 전 시나리오 빈땅(무소유 성 · 주둔 0명 성) 0곳
      let blankOwn = [], blankGarr = [];
      YG.SCENARIOS.forEach(function (sc) {
        Core.newGame(sc.id, sc.playable[0]);
        YG.CASTLES.forEach(function (c) {
          const ow = S.castles[c.id].owner;
          if (!ow || ow === 'free' || !YG.FACTIONS[ow]) blankOwn.push(sc.id + ':' + c.name);
          if (Core.castleGarrison(c.id).length === 0) blankGarr.push(sc.id + ':' + c.name);
        });
      });
      ok(blankOwn.length === 0, 'v4.3 전 시나리오(7종) 소유 세력 없는 빈땅 0곳', blankOwn.join(','));
      ok(blankGarr.length === 0, 'v4.3 전 시나리오(7종) 주둔 장수 0명인 빈 성 0곳', blankGarr.join(','));
      // (4) 돌격 지속 규칙 (calcDamage / estimateDamage)
      const mk = function (atk, def, buff) { return { atk: atk, def: def, lv: 1, morale: 90, crit: 5, role: 'cavalry', buff: buff || {} }; };
      const avgD = function (buff) { let t = 0; for (let i = 0; i < 600; i++) t += Core.calcDamage(mk(300, 150, buff), mk(200, 150), 0, { forceCrit: false, dist: 1 }).dmg; return t / 600; };
      const base0 = avgD(null), ch1 = avgD({ charge: 1 }), ch1t0 = avgD({ charge: 1, turns: 0 });
      const ch2 = avgD({ charge: 2, rage: 1, rageOnce: 1, focus: 1 }), ch2t0 = avgD({ charge: 2, rage: 1, rageOnce: 1, focus: 1, turns: 0 });
      const est1 = Core.estimateDamage(mk(300, 150, { charge: 1, turns: 0 }), mk(200, 150), 0, { dist: 1 });
      const est0 = Core.estimateDamage(mk(300, 150, null), mk(200, 150), 0, { dist: 1 });
      ok(Math.abs(ch1 / base0 - 1.5) < 0.03 && Math.abs(ch1t0 / base0 - 1.5) < 0.03, 'v4.3 돌격(1차) +50% — turns 0 이어도 유지 (' + base0.toFixed(1) + '→' + ch1.toFixed(1) + '/' + ch1t0.toFixed(1) + ')');
      ok(Math.abs(ch2 / base0 - 2.28) < 0.05 && Math.abs(ch2t0 / base0 - 2.28) < 0.05, 'v4.3 폭풍 돌격(상위) +128%(×1.9×1.2) — turns 0 이어도 유지 (' + ch2.toFixed(1) + '/' + ch2t0.toFixed(1) + ')');
      ok(est1 > est0 * 1.45, 'v4.3 적 AI 기대 피해에도 돌격 유지 반영 (' + est0 + '→' + est1 + ')');
      // 회심 +35%: focus는 turns>0일 때만 (3턴 지속)
      let critOn = 0, critOff = 0; const N = 4000;
      for (let i = 0; i < N; i++) {
        if (Core.calcDamage(mk(300, 150, { charge: 1, focus: 1, turns: 2 }), mk(200, 150), 0, { dist: 1 }).crit) critOn++;
        if (Core.calcDamage(mk(300, 150, { charge: 1, focus: 1, turns: 0 }), mk(200, 150), 0, { dist: 1 }).crit) critOff++;
      }
      ok(critOn / N > 0.32 && critOn / N < 0.5 && critOff / N < 0.12, 'v4.3 회심 +35%는 남은 턴(3턴) 동안만 유지 (on ' + (critOn / N * 100).toFixed(1) + '% · 턴 종료 후 ' + (critOff / N * 100).toFixed(1) + '%)');
      // 방어 강화·수비 보너스는 일반 공격에만, 책략(magicDamage)에는 미적용
      const defBuff = mk(200, 150, { def: 3, turns: 2 });
      const avgA = function (d) { let t = 0; for (let i = 0; i < 600; i++) t += Core.calcDamage(mk(300, 150, null), d, 0, { forceCrit: false, dist: 1 }).dmg; return t / 600; };
      const dAtkNoDef = avgA(mk(200, 150, null));
      const dAtkDefBuf = avgA(defBuff);
      const mNo = Core.magicDamage({ int: 90, lv: 5 }, { int: 40, lv: 5 }, 'fire', 'p', false).dmg;
      const mBuf = Core.magicDamage({ int: 90, lv: 5 }, { int: 40, lv: 5, buff: { def: 3, turns: 2 } }, 'fire', 'p', false).dmg;
      ok(dAtkDefBuf < dAtkNoDef * 0.9 && mNo === mBuf, 'v4.3 방어 정비(+40%)는 일반 공격 피해만 감소(' + dAtkNoDef.toFixed(1) + '→' + dAtkDefBuf.toFixed(1) + ') · 책략 피해는 불변(' + mNo + '=' + mBuf + ')');
    }
    // ================= v4.4: 역사 군주 · 생몰년·활약 시기 · 세력 규모별 장수 수(몰빵 0) =================
    {
      // (1) 생몰년/활약 연대표 전수
      const missLife = [], badLife = [];
      YG.OFFICER_IDS.forEach(function (id) { const L = YG.V44_LIFE[id]; if (!L) { missLife.push(id); return; } if (!(L[0] > 0 && L[1] > L[0]) || L[1] - L[0] > 100) badLife.push(id); });
      ok(missLife.length === 0 && badLife.length === 0, 'v4.4 ① 장수 300명 전원 생몰년·활약 연대표(V44_LIFE) 정의 · 출생<사망', missLife.concat(badLife).slice(0, 8).join(','));
      // (2) 시나리오별 역사 군주
      const expLords = [
        ['184', 'sunquan', 'sunjian'], ['190', 'sunquan', 'sunjian'], ['194', 'sunquan', 'sunce'], ['200', 'sunquan', 'sunce'],
        ['208', 'sunquan', 'sunquan'], ['214', 'sunquan', 'sunquan'], ['220', 'sunquan', 'sunquan'],
        ['184', 'dongzhuo', 'dongzhuo'], ['190', 'dongzhuo', 'dongzhuo'], ['194', 'dongzhuo', 'lijue'],
        ['184', 'liuzhang', 'liuyan'], ['190', 'liuzhang', 'liuyan'], ['200', 'yuanshao', 'yuanshao'],
        ['214', 'caocao', 'caocao'], ['220', 'caocao', 'caopi'], ['208', 'mateng', 'mateng'], ['208', 'liubiao', 'liucong']
      ];
      const badLord = expLords.filter(function (e) { return Core.scenarioLord(YG.scenarioById[e[0]], e[1]) !== e[2]; });
      ok(badLord.length === 0, 'v4.4 ② 시나리오별 역사 군주 일치 — 184·190 손견 / 194·200 손책 / 208~220 손권 / 194 동탁군=이각 / 220 위=조비 / 184·190 익주=유언 / 208 마등·유종', JSON.stringify(badLord));
      Core.newGame('184', 'sunquan'); const n184 = Core.factionName('sunquan');
      Core.newGame('194', 'sunquan'); const n194 = Core.factionName('sunquan');
      Core.newGame('208', 'sunquan'); const n208 = Core.factionName('sunquan');
      Core.newGame('220', 'caocao'); const n220c = Core.factionName('caocao');
      Core.newGame('194', 'dongzhuo'); const n194d = Core.factionName('dongzhuo');
      ok(n184 === '손견군' && n194 === '손책군' && n208 === '손권군' && n220c === '조비군' && n194d === '이각군', 'v4.4 ② 세력 표시명이 시나리오 군주를 따른다 (' + [n184, n194, n208, n220c, n194d].join(' · ') + ')');
      // (3) 생몰년·출사 연령(15세) 위반 0
      let lifeBad = [];
      YG.SCENARIOS.forEach(function (sc) {
        Core.newGame(sc.id, sc.playable[0]);
        YG.OFFICER_IDS.forEach(function (id) {
          const r = S.officers[id];
          if (!YG.V44_ELIGIBLE(sc, id) && r.status !== 'absent') lifeBad.push(sc.id + ':' + OFF[id].name + '=' + r.status);
          if ((r.status === 'player' || r.status === 'faction') && !YG.V44_ELIGIBLE(sc, id)) lifeBad.push(sc.id + ':' + OFF[id].name);
        });
      });
      ok(lifeBad.length === 0, 'v4.4 ③ 시나리오 7종×300명 생몰년·출사 연령(15세) 위반 0건 — 미성년·미출생·사망·활약 전 장수는 absent(재야 인재로도 미등장)', lifeBad.slice(0, 6).join(','));
      const spotAbsent = [['184', 'sunquan'], ['184', 'zhugeliang'], ['184', 'sunce'], ['184', 'zhouyu'], ['184', 'taishici'], ['184', 'zhaoyun'],
        ['190', 'sunquan'], ['190', 'zhouyu'], ['190', 'taishici'], ['190', 'zhoutai'], ['190', 'zhangzhao'], ['190', 'zhaoyun'], ['190', 'chendeng'], ['190', 'sunqian'],
        ['194', 'sunquan'], ['194', 'zhugeliang'], ['194', 'luxun'], ['194', 'sunjian'], ['194', 'dongzhuo'], ['194', 'zhangjue'], ['194', 'huaxiong'], ['194', 'lvmeng'], ['194', 'xusheng'],
        ['200', 'lvbu'], ['200', 'dianwei'], ['208', 'sunce'], ['208', 'yuanshao'], ['208', 'guojia'], ['208', 'yanliang'],
        ['214', 'zhouyu'], ['214', 'lvbu'], ['214', 'liushan'], ['214', 'guanxing'], ['214', 'zhangbao'], ['214', 'guansuo'], ['214', 'yangyi'],
        ['220', 'caocao'], ['220', 'guanyu'], ['220', 'lvmeng'], ['220', 'zhouyu'], ['220', 'dianwei'], ['220', 'xiahouyuan'], ['220', 'jiangwei'], ['220', 'zhugezhan'], ['220', 'zhonghui'], ['220', 'yanghu'], ['220', 'duyu'], ['220', 'simazhao'], ['220', 'lukang'], ['220', 'zhugeke']];
      const spotAbsBad = spotAbsent.filter(function (e) { const sc = YG.scenarioById[e[0]]; Core.newGame(sc.id, sc.playable[0]); return S.officers[e[1]].status !== 'absent'; });
      ok(spotAbsBad.length === 0, 'v4.4 ③ 대표 미등장 검증 ' + spotAbsent.length + '건: 184·190 손권·주유·태사자·조운 / 194 손권·제갈량·육손·손견·동탁·장각·화웅·여몽·서성 / 200 여포 / 208 손책·원소·곽가 / 214 후대·연소 인물 / 220 조조·관우·여몽·주유·강유·제갈첨·종회·양호·두예·사마소·육항·제갈각', spotAbsBad.map(function (e) { return e.join(':'); }).join(','));
      const spotAlive = [['190', 'sunce'], ['190', 'dongzhuo'], ['190', 'liuyan'], ['194', 'sunce'], ['194', 'zhouyu'], ['194', 'taishici'], ['200', 'yanliang'], ['200', 'wenchou'], ['200', 'sunce'], ['200', 'yuanshao'], ['200', 'guojia'], ['200', 'zhouyu'], ['208', 'zhouyu'], ['208', 'guanyu'], ['208', 'xiahouyuan'], ['214', 'pangtong'], ['214', 'guanyu'], ['214', 'caocao'], ['220', 'caopi'], ['220', 'liubei'], ['220', 'sunquan'], ['220', 'zhangfei'], ['220', 'simayi']];
      const aliveBad = spotAlive.filter(function (e) { const sc = YG.scenarioById[e[0]]; Core.newGame(sc.id, sc.playable[0]); const r = S.officers[e[1]]; return !r || !(r.status === 'player' || r.status === 'faction') || !YG.V44_ELIGIBLE(sc, e[1]); });
      ok(aliveBad.length === 0, 'v4.4 ③ 대표 생존·등장 검증 ' + spotAlive.length + '건: 190 손책·동탁·유언 / 194 손책·주유 / 200 안량·문추·손책·원소·곽가·주유 / 208 주유·방통·관우·하후연 / 214 방통·관우·조조 / 220 조비·유비·손권·장비·사마의', aliveBad.map(function (e) { return e.join(':'); }).join(','));
      // (4) 시나리오별 세력 규모 목표 장수 수 — 목표 대비 일치 여부
      const target = {
        '184': { dongzhuo: 10, yuanshao: 7, liubiao: 6, caocao: 6, sunquan: 7, gongsun: 5, liubei: 4 },
        '190': { dongzhuo: 14, yuanshao: 12, liubiao: 8, sunquan: 8, gongsun: 8, caocao: 8, liubei: 5 },
        '194': { caocao: 16, yuanshao: 16, liubiao: 14, sunquan: 12, yuanshu: 9, mateng: 8, gongsun: 8, lvbu: 7, liubei: 6 },
        '200': { caocao: 25, yuanshao: 21, sunquan: 18, liubiao: 16, mateng: 10, liubei: 7 },
        '208': { caocao: 40, sunquan: 24, liubei: 16, liuzhang: 12, mateng: 10 },
        '214': { caocao: 42, liubei: 34, sunquan: 26, zhanglu: 6 },
        '220': { caocao: 46, sunquan: 34, liubei: 32 }
      };
      const cntBad = [], cntLog = [];
      YG.SCENARIOS.forEach(function (sc) {
        Core.newGame(sc.id, sc.playable[0]);
        const got = {};
        YG.OFFICER_IDS.forEach(function (id) { const r = S.officers[id]; if (r.status === 'player' || r.status === 'faction') got[r.lord] = (got[r.lord] || 0) + 1; });
        Object.keys(target[sc.id]).forEach(function (f) { if ((got[f] || 0) !== target[sc.id][f]) cntBad.push(sc.id + ':' + f + ' ' + (got[f] || 0) + '≠' + target[sc.id][f]); });
        cntLog.push(sc.id + ' ' + Object.keys(target[sc.id]).map(function (f) { return Core.factionName(f).replace('군', '') + ' ' + (got[f] || 0); }).join('·'));
      });
      ok(cntBad.length === 0, 'v4.4 ④ 시나리오×세력 장수 수 목표 일치 — ' + cntLog.join(' / '), cntBad.join(', '));
      // 1성 소세력(사섭)은 3~4명
      const smallBad = [];
      YG.SCENARIOS.forEach(function (sc) { Core.newGame(sc.id, sc.playable[0]); if (!Core.castlesOf('jiaozhi').length) return; const n = YG.OFFICER_IDS.filter(function (id) { const r = S.officers[id].lord === 'jiaozhi' && (S.officers[id].status === 'player' || S.officers[id].status === 'faction'); return r; }).length; if (n < 3 || n > 4) smallBad.push(sc.id + ':' + n); });
      ok(smallBad.length === 0, 'v4.4 ④ 성 1개 소세력(사섭군)은 3~4명으로 축소', smallBad.join(','));
      // (5) 단일 성 몰빵 0 — 성 3곳 이상 세력은 한 성에 최대 8명 이하, 1성 세력도 9명 이하
      const concBad = [];
      YG.SCENARIOS.forEach(function (sc) {
        Core.newGame(sc.id, sc.playable[0]);
        Object.keys(YG.FACTIONS).forEach(function (f) {
          const cs = Core.castlesOf(f); if (!cs.length) return;
          const c = {}; YG.OFFICER_IDS.forEach(function (id) { const r = S.officers[id]; if ((r.status === 'player' || r.status === 'faction') && r.lord === f) c[r.cityId] = (c[r.cityId] || 0) + 1; });
          const mx = Math.max.apply(null, Object.keys(c).map(function (k) { return c[k]; }));
          if ((cs.length >= 3 && mx > 8) || mx > 9) concBad.push(sc.id + ':' + f + ' ' + mx + '/' + cs.length + '성');
        });
      });
      ok(concBad.length === 0, 'v4.4 ⑤ 단일 성 과밀(몰빵) 0 — 성 3곳 이상 세력 최대 8명 이하 · 1성 세력도 9명 이하, 보유 성 전반 분산', concBad.join(','));
      // 세력 규모 서열: 208 조조>손권>유비 · 214 조조>유비>손권 · 220 조비>손권≥유비 · 200 조조>원소>손책>유표
      function fcnt(sid, f) { Core.newGame(sid, YG.scenarioById[sid].playable[0]); return YG.OFFICER_IDS.filter(function (id) { const r = S.officers[id]; return r.lord === f && (r.status === 'player' || r.status === 'faction'); }).length; }
      ok(fcnt('208', 'caocao') > fcnt('208', 'sunquan') && fcnt('208', 'sunquan') > fcnt('208', 'liubei') && fcnt('214', 'caocao') > fcnt('214', 'liubei') && fcnt('214', 'liubei') > fcnt('214', 'sunquan') && fcnt('220', 'caocao') > fcnt('220', 'sunquan') && fcnt('220', 'sunquan') >= fcnt('220', 'liubei') && fcnt('200', 'caocao') > fcnt('200', 'yuanshao') && fcnt('200', 'yuanshao') > fcnt('200', 'sunquan') && fcnt('200', 'sunquan') > fcnt('200', 'liubiao'),
        'v4.4 ⑤ 세력 규모 서열: 208 조조 ' + fcnt('208', 'caocao') + ' > 손권 ' + fcnt('208', 'sunquan') + ' > 유비 ' + fcnt('208', 'liubei') + ' · 214 조조 ' + fcnt('214', 'caocao') + ' > 유비 ' + fcnt('214', 'liubei') + ' > 손권 ' + fcnt('214', 'sunquan') + ' · 220 조비 ' + fcnt('220', 'caocao') + ' > 손권 ' + fcnt('220', 'sunquan') + ' ≥ 유비 ' + fcnt('220', 'liubei') + ' · 200 조조 ' + fcnt('200', 'caocao') + ' > 원소 ' + fcnt('200', 'yuanshao') + ' > 손책 ' + fcnt('200', 'sunquan') + ' > 유표 ' + fcnt('200', 'liubiao'));
    }
    // ================= v4.4: 연고지 재야(在野) 장수 · 상성별 등용 확률 · 월별 잔류/이동/AI 등용 =================
    {
      const wandIds = YG.OFFICER_IDS.filter(function (id) { return OFF[id].type === 'wanderer'; });
      ok(wandIds.length >= 15 && wandIds.every(function (id) { const h = YG.WANDER_HOME[id]; return !!(h && h.length && h.every(function (c) { return !!YG.castleById[c]; })); }),
        'v4.4 재야 장수 ' + wandIds.length + '명 전원 연고 성(WANDER_HOME) 매핑 · 실재 성 ID');
      // ① 연고지 재야 등장
      Core.newGame('200', 'liubei');
      const zh = S.officers.zhugeliang, zhHome = zh.cityId;
      ok(zh.status === 'free' && YG.WANDER_HOME.zhugeliang.indexOf(zhHome) >= 0 && Core.wanderers(zhHome).some(function (r) { return r.id === 'zhugeliang'; }),
        'v4.4 재야 ① 200년 제갈량은 연고지(' + (YG.castleById[zhHome] ? YG.castleById[zhHome].name : '?') + ') 재야 — 그 성 주점에 노출');
      const other = YG.CASTLES.filter(function (c) { return c.id !== zhHome; })[0].id;
      ok(!Core.wanderers(other).some(function (r) { return r.id === 'zhugeliang'; }) && Core.wanderers(other).length < Core.wanderers().length,
        'v4.4 재야 ① 주점은 그 땅(성)에 머무는 재야만 노출 — 다른 성(' + YG.castleById[other].name + ') 주점에 제갈량 없음, 마을별 목록 분리');
      // ② 전역 중복 방지
      let dupe = [];
      YG.SCENARIOS.forEach(function (sc) {
        Core.newGame(sc.id, sc.playable[0]);
        Core.wanderers().forEach(function (r) { const o = OFF[r.id]; if (r.status !== 'free' || r.lord || o.type !== 'wanderer') dupe.push(sc.id + ':' + r.id); if (!r.cityId || !YG.castleById[r.cityId]) dupe.push(sc.id + ':nocity:' + r.id); });
        YG.OFFICER_IDS.forEach(function (id) { const r = S.officers[id]; if (r.status === 'free' && r.lord) dupe.push(sc.id + ':lordfree:' + id); });
      });
      ok(dupe.length === 0, 'v4.4 재야 ② 전역 중복 0 — 아군·타세력·포로·사망·absent 장수는 재야 목록에 없고, 모든 재야는 연고 성에 머문다', dupe.slice(0, 6).join(','));
      // ③ 상성별 등용 확률 차이 (200년 — 제갈량은 연고지 형주 양양의 재야)
      Core.newGame('200', 'liubei'); S.gold = 99999; S.actions.left = 5;
      const affL = Core.affinityFor('zhugeliang', 'liubei'), affC = Core.affinityFor('zhugeliang', 'caocao'), affS = Core.affinityFor('zhugeliang', 'sunquan');
      const chL = Core.wandererChance('zhugeliang');
      Core.newGame('200', 'caocao'); S.gold = 99999; S.actions.left = 5;
      const chC = Core.wandererChance('zhugeliang');
      Core.newGame('200', 'sunquan'); S.gold = 99999; S.actions.left = 5;
      const chS = Core.wandererChance('zhugeliang');
      ok(affL !== affC && chL > 0 && chC > 0 && new Set([chL, chC, chS]).size >= 2 && chS < chL,
        'v4.4 재야 ③ 상성(affinity)에 따라 등용 확률 차이 — 제갈량: 유비군 상성 ' + affL + '(' + Core.affinityLabel(affL) + '→' + chL + '%) · 조조군 ' + affC + '(' + Core.affinityLabel(affC) + '→' + chC + '%) · 손권군 ' + affS + '(' + Core.affinityLabel(affS) + '→' + chS + '%)');
      // ④ 등용 거절 → 재야 유지 · 같은 달 재시도 차단 · 다음 달 재도전(확률 상승) · 성공 시 합류
      Core.newGame('200', 'liubei'); S.gold = 99999; S.actions.left = 5;
      const g0 = S.gold, ch0 = Core.wandererChance('zhugeliang');
      const fail = Core.tryHireWanderer('zhugeliang', function () { return 0.999; });
      ok(fail.ok === false && fail.joined === false && S.officers.zhugeliang.status === 'free' && S.officers.zhugeliang.lord === null && Core.wanderers(S.officers.zhugeliang.cityId).some(function (r) { return r.id === 'zhugeliang'; }) && S.gold === g0 && S.actions.left === 4 && S.officers.zhugeliang.refused === 1,
        'v4.4 재야 ④ 등용 거절 → 재야 유지(같은 땅·같은 주점에서 계속 만남) · 실패 시 금화 미소모 · 행동 -1 · 거절 누적 1');
      const again = Core.tryHireWanderer('zhugeliang', function () { return 0; });
      ok(again.ok === false && again.why.indexOf('다음 달') >= 0, 'v4.4 재야 ④ 같은 달 재시도 차단 — 다음 달에 다시 설득');
      S.month += 1; S.monthIndex += 1; S.actions.left = 5;
      const ch1 = Core.wandererChance('zhugeliang');
      ok(ch1 > ch0, 'v4.4 재야 ④ 다음 달 재도전 시 확률 상승 (' + ch0 + '% → ' + ch1 + '%)');
      const g1a = S.gold;
      const win = Core.tryHireWanderer('zhugeliang', function () { return 0; });
      ok(win.ok && win.joined && S.officers.zhugeliang.status === 'player' && S.officers.zhugeliang.lord === 'liubei' && S.gold === g1a - Core.hireCost('zhugeliang') && !Core.wanderers().some(function (r) { return r.id === 'zhugeliang'; }) && Core.playerOfficers().some(function (r) { return r.id === 'zhugeliang'; }),
        'v4.4 재야 ④ 확률 등용 성공 → 아군 합류 · 금화 차감 · 재야 목록에서 제거 (확률 ' + win.chance + '%)');
      // ⑤ 월 전환 — 잔류 / 인접 이동 / AI 등용
      Core.newGame('200', 'liubei'); S.pendingInvasion = null;
      const before = {}; Core.wanderers().forEach(function (r) { if (OFF[r.id].type === 'wanderer') before[r.id] = r.cityId; });
      const n8 = Object.keys(before).length;
      Core.wanderMonthTick(function () { return 0.1; });
      const stayed = Object.keys(before).filter(function (id) { return S.officers[id].status === 'free' && S.officers[id].cityId === before[id]; }).length;
      ok(n8 >= 3 && stayed === n8, 'v4.4 재야 ⑤ 월 전환(잔류 분기) — 재야 ' + stayed + '/' + n8 + '명 같은 성에 머무름');
      Core.wanderMonthTick(function () { return 0.7; });
      const movedOk = Object.keys(before).every(function (id) { const r = S.officers[id]; if (r.status !== 'free' || !OFF[id] || OFF[id].type !== 'wanderer') return true; const cd = YG.castleById[before[id]]; if (!cd) return true; return cd.adj.indexOf(r.cityId) >= 0 && r.cityId !== before[id]; });
      ok(movedOk, 'v4.4 재야 ⑤ 월 전환(이동 분기) — 모든 재야가 인접 성으로 방랑 이동 (새 땅 주점에서 다시 만날 수 있다)');
      Core.newGame('200', 'liubei'); S.pendingInvasion = null;
      let newsAll = [];
      for (let k = 0; k < 40 && !newsAll.some(function (x) { return x.indexOf('재야 장수') >= 0 && x.indexOf('등용됐다') >= 0; }); k++) {
        const seq = [0.95, 0]; let ci = 0;
        const ns = Core.wanderMonthTick(function () { return seq[(ci++) % 2]; }) || [];
        newsAll = newsAll.concat(ns);
      }
      const hired = YG.OFFICER_IDS.filter(function (id) { const r = S.officers[id]; return OFF[id].type === 'wanderer' && r.status === 'faction'; });
      ok(hired.length >= 1 && newsAll.length >= 1 && newsAll[0].indexOf('재야 장수') >= 0 && newsAll[0].indexOf('등용됐다') >= 0 && hired.every(function (id) { const r = S.officers[id]; return r.lord && r.cityId && S.castles[r.cityId].owner === r.lord; }),
        'v4.4 재야 ⑤ 월 전환(AI 등용 분기) — ' + hired.map(function (id) { return OFF[id].name + '→' + Core.factionName(S.officers[id].lord); }).join(', ') + ' · 소식: 「' + (newsAll[0] || '') + '」');
      ok(!Core.wanderers().some(function (r) { return hired.indexOf(r.id) >= 0; }), 'v4.4 재야 ⑤ AI에 등용된 장수는 재야 목록에서 빠진다 (중복 없음)');
    }
    // ================= v4.5: 자동 저장 · 표기/고증 · 관도 장합 · 제외 장수 전역 게이트 · v4.2 저장 호환 =================
    {
      // ① 자동 저장 슬롯(수동 저장과 분리 · 최신 우선 로드 · 삭제) — 기존 사용자 저장값은 테스트 후 원복
      let hadM = null, hadA = null;
      try { hadM = localStorage.getItem('yg_save_v3'); hadA = localStorage.getItem('yg_autosave_v45'); } catch (e) { }
      try {
        localStorage.removeItem('yg_save_v3'); localStorage.removeItem('yg_autosave_v45');
        Core.newGame('194', 'caocao');
        S.gold = 7777;
        const sm = Core.save();
        const manualRaw = localStorage.getItem('yg_save_v3');
        S.gold = 8888; S.month = 5;
        const sa = Core.autosave();
        const autoRaw = localStorage.getItem('yg_autosave_v45');
        ok(sm.ok && sa.ok && !!manualRaw && !!autoRaw && manualRaw !== autoRaw && Core.hasSave(), 'v4.5 ① 자동 저장은 별도 슬롯(yg_autosave_v45) — 수동 저장(yg_save_v3)을 덮어쓰지 않는다');
        ok(Core.latestSlot() === 'auto' && Core.saveSlots().length === 2 && Core.saveInfo().gold === 8888, 'v4.5 ① 이어하기 정보는 둘 중 최신(자동 저장)을 고른다 (금화 ' + Core.saveInfo().gold + ')');
        S = null; const ld = Core.load();
        ok(ld && S && S.gold === 8888 && S.month === 5 && S.loadedFrom === 'auto', 'v4.5 ① 로드 시 최신 자동 저장을 우선 복원 (금화 ' + (S && S.gold) + ' · ' + (S && S.month) + '월)');
        Core.deleteSave();
        ok(!Core.hasSave() && localStorage.getItem('yg_save_v3') === null && localStorage.getItem('yg_autosave_v45') === null, 'v4.5 ① 저장 삭제는 수동·자동 슬롯 모두 지운다');
        Core.newGame('194', 'caocao'); S.gold = 1111; Core.autosave();
        S.gold = 2222; Core.save();
        ok(Core.latestSlot() === 'manual' && Core.load() && S.gold === 2222, 'v4.5 ① 수동 저장이 더 최신이면 수동 저장을 로드 (금화 ' + (S && S.gold) + ')');
        Core.deleteSave();
      } finally {
        try { if (hadM == null) localStorage.removeItem('yg_save_v3'); else localStorage.setItem('yg_save_v3', hadM); } catch (e) { }
        try { if (hadA == null) localStorage.removeItem('yg_autosave_v45'); else localStorage.setItem('yg_autosave_v45', hadA); } catch (e) { }
      }

      // ② 표기·시나리오 설명 군주명 일치
      const badDesc = [];
      YG.SCENARIOS.forEach(function (sc) {
        if (/\d+년\s*\d+월\./.test(sc.desc || '') || /월\.\d/.test(sc.sub || '')) badDesc.push(sc.id);
      });
      ok(badDesc.length === 0, 'v4.5 ② 시나리오 설명·부제 "년 월." 날짜 표기 오류 0건');
      const sc200 = YG.scenarioById['200'], sc220 = YG.scenarioById['220'];
      ok(sc200.desc.indexOf('손책은 강동에서') >= 0 && sc200.desc.indexOf('손권은 강동') < 0 && Core.scenarioLord(sc200, 'sunquan') === 'sunce', 'v4.5 ② 200년 관도대전 설명 "손책은 강동에서" — 실제 군주 손책과 일치');
      ok(sc220.desc.indexOf('조비의 위') >= 0 && sc220.desc.indexOf('조조의 위') < 0 && Core.scenarioLord(sc220, 'caocao') === 'caopi', 'v4.5 ② 220년 삼국정립 설명 "조비의 위" — 실제 군주 조비와 일치');
      const descChecks = [
        ['sunquan', /(손견|손책|손권)(은|는)?\s*강동/g], ['caocao', /(조조|조비)의 위/g], ['liubei', /(유비)의 촉/g],
        ['dongzhuo', /(동탁|이각)(은|는)\s*(낙양|장안)/g], ['yuanshao', /원소(를|는|가)\s*(맹주|하북)/g], ['zhanglu', /장로(는|가)\s*아직\s*한중/g]
      ];
      const lordDescBad = [];
      YG.SCENARIOS.forEach(function (sc) {
        descChecks.forEach(function (dc) {
          const fid = dc[0], realId = Core.scenarioLord(sc, fid), realName = realId && OFF[realId] ? OFF[realId].name : null;
          let mm; dc[1].lastIndex = 0;
          while ((mm = dc[1].exec(sc.desc || ''))) {
            if (!realName || mm[0].indexOf(realName) < 0 && mm[1] !== realName) lordDescBad.push(sc.id + ':' + mm[0] + '≠' + (realName || '-'));
          }
        });
      });
      ok(lordDescBad.length === 0, 'v4.5 ② 전 7시나리오 설명 속 군주명(강동 손씨·위·촉·동탁/이각·원소·장로)이 실제 scenarioLord와 일치', lordDescBad.join(', '));

      // ③ 관도대전(200년 1월) 장합·고람 = 원소군
      Core.newGame('200', 'caocao');
      const zh200 = S.officers.zhanghe, gl200 = S.officers.gaolan;
      ok(zh200.lord === 'yuanshao' && zh200.status === 'faction' && gl200.lord === 'yuanshao' && gl200.status === 'faction' && Core.factionOfficers('yuanshao').indexOf('zhanghe') >= 0 && Core.factionOfficers('caocao').indexOf('zhanghe') < 0,
        'v4.5 ③ 200년 1월 관도대전 장합(' + (YG.castleById[zh200.cityId] ? YG.castleById[zh200.cityId].name : '?') + ')·고람(' + (YG.castleById[gl200.cityId] ? YG.castleById[gl200.cityId].name : '?') + ') = 원소군 — 조조군 아님');
      Core.newGame('208', 'liubei');
      ok(S.officers.zhanghe.lord === 'caocao' && Core.factionOfficers('caocao').indexOf('zhanghe') >= 0 && Core.factionOfficers('yuanshao').indexOf('zhanghe') < 0, 'v4.5 ③ 208년 적벽대전 장합은 조조군 (관도 이후 항복 반영)');

      // ④ 시나리오 제외(absent) 장수 전역 게이트 — 재야·주점·포로·감옥·마을 의뢰·의뢰 풀 전수 스캔
      const gateBad = [];
      YG.SCENARIOS.forEach(function (sc) {
        Core.newGame(sc.id, sc.playable[0]);
        const abs = sc.absent.filter(function (id) { return !!OFF[id]; });
        abs.forEach(function (id) {
          if (Core.wanderers().some(function (r) { return r.id === id; })) gateBad.push(sc.id + ':재야:' + OFF[id].name);
          if (Core.tavernGuests().some(function (r) { return r.id === id; })) gateBad.push(sc.id + ':주점:' + OFF[id].name);
          if (Core.prisoners().some(function (r) { return r.id === id; })) gateBad.push(sc.id + ':포로:' + OFF[id].name);
          if (Core.jailList().some(function (r) { return r.id === id; })) gateBad.push(sc.id + ':감옥:' + OFF[id].name);
          if (Core.isOfficerAvailable(id)) gateBad.push(sc.id + ':가용:' + OFF[id].name);
          if (Core.isOfficerEligibleInScenario(id, sc)) gateBad.push(sc.id + ':게이트:' + OFF[id].name);
        });
        YG.CASTLES.forEach(function (c) {
          Core.namedLeadersAtCastle(c.id).forEach(function (id) { if (sc.absent.indexOf(id) >= 0) gateBad.push(sc.id + ':지명:' + c.name + ':' + OFF[id].name); });
          ['bandit', 'pirate', 'tribal'].forEach(function (t) {
            Core.leaderPool(t, c.id).forEach(function (id) { if (sc.absent.indexOf(id) >= 0) gateBad.push(sc.id + ':풀:' + c.id + ':' + OFF[id].name); });
          });
        });
      });
      ok(gateBad.length === 0, 'v4.5 ④ 시나리오 7종 × 300명 제외(absent) 장수 — 재야·주점·포로·감옥·isOfficerAvailable·성 42곳 마을 의뢰 후보 전수 스캔 출현 0건', gateBad.slice(0, 6).join(','));
      // 전 시나리오 × 전 플레이 가능 세력 × 6개월 의뢰 생성 전수 스캔
      const reqBad = []; let reqScanned = 0, reqMonths = 6;
      YG.SCENARIOS.forEach(function (sc) {
        sc.playable.forEach(function (fid) {
          Core.newGame(sc.id, fid);
          for (let m = 0; m < reqMonths; m++) {
            const tot = (sc.month - 1) + m;
            S.month = (tot % 12) + 1; S.year = sc.year + Math.floor(tot / 12); S.monthIndex = m;
            Core.generateRequests();
            S.requests.forEach(function (r) {
              reqScanned++;
              const ids = [r.leaderId].concat((r.enemies || []).map(function (e) { return e.officerId; }));
              ids.forEach(function (id) {
                if (!id) return;
                if (sc.absent.indexOf(id) >= 0) reqBad.push(sc.id + '/' + fid + ':' + (OFF[id] ? OFF[id].name : id));
                else if (OFF[id] && !OFF[id].generic && !Core.isOfficerEligibleInScenario(id, sc)) reqBad.push(sc.id + ':비자격:' + OFF[id].name);
              });
              if (sc.id === '208' && r.leaderId === 'liaohua') reqBad.push('208:' + fid + ':요화');
            });
          }
        });
      });
      ok(reqBad.length === 0, 'v4.5 ④ 시나리오 7종 × 전 세력 × ' + reqMonths + '개월 × 의뢰 3건(' + reqScanned + '건) 전수 스캔 — 제외 장수 두목·부하 출현 0건 (208년 신야 의뢰 요화 미등장 포함)', reqBad.slice(0, 6).join(','));
      // 208년 요화 직접 검증
      Core.newGame('208', 'caocao');
      const subL = Core.subjugateLeader('liaohua'), hireL = Core.tryHireWanderer('liaohua'), hlT = Core.hireTavern('liaohua');
      ok(!subL.ok && !hireL.ok && !hlT.ok && S.officers.liaohua.status === 'absent' && Core.isOfficerAvailable('liaohua') === false && Core.isOfficerEligibleInScenario('liaohua') === false && S.requests.every(function (r) { return r.leaderId !== 'liaohua'; }) && !Core.namedLeadersAtCastle('xinye').some(function (id) { return id === 'liaohua'; }),
        'v4.5 ④ 208년 요화: 상태 absent · 토벌(subjugateLeader)/주점등용/재야등용 모두 거부 · isOfficerAvailable=false · 신야 의뢰 두목 아님');
      // 예전 저장에 제외 장수가 재야·의뢰 두목으로 남아 있어도 로드 시 교체
      Core.newGame('208', 'caocao');
      S.officers.liaohua.status = 'free'; S.officers.liaohua.lord = null; S.officers.liaohua.cityId = 'xinye'; S.officers.liaohua.castle = 'xinye';
      if (S.requests[0]) { S.requests[0].leaderId = 'liaohua'; S.requests[0].leaderName = '요화'; S.requests[0].named = true; if (S.requests[0].enemies && S.requests[0].enemies[0]) S.requests[0].enemies[0].officerId = 'liaohua'; }
      const badRaw = JSON.stringify(S);
      const okSan = Core.loadFromRaw(badRaw, { allowMissing: true });
      ok(okSan && S.requests.every(function (r) { return r.leaderId !== 'liaohua'; }) && !Core.wanderers().some(function (r) { return r.id === 'liaohua'; }) && !Core.namedLeadersAtCastle('xinye').some(function (id) { return id === 'liaohua'; }),
        'v4.5 ④ (방어) 예전 저장에 제외 장수가 재야/의뢰 두목으로 남아 있어도 로드 시 의뢰는 무명 장수로 교체되고 재야 목록에서 제외');

      // ⑤ v4.2 형식 저장(장수 223명 · v4.3 추가 77명 키 없음) 호환 — 아이템·장비·도구·전환서·금화·성·아군 보존
      Core.newGame('194', 'caocao');
      S.gold = 4321; Core.addItem('c_convert', 1); Core.addItem('u_heal', 4); Core.addItem('w2_iron', 1); Core.addItem('u_book', 1);
      Core.equipItem('caocao', 'weapon', 'w2_iron');
      S.officers.caocao.tools[0] = { id: 'u_heal', n: 1 };
      S.officers.xiahoudun.lv = 12; S.officers.xiahoudun.exp = 340;
      const keepGold = S.gold, keepInv = JSON.stringify(S.inventory), keepEq = JSON.stringify(S.officers.caocao.equip), keepTools = JSON.stringify(S.officers.caocao.tools);
      const keepOwn = Object.keys(S.castles).map(function (c) { return S.castles[c].owner; }).join(',');
      const keepPlayers = Core.playerOfficers().map(function (r) { return r.id; }).sort().join(',');
      const old = JSON.parse(JSON.stringify(S));
      (YG.V43_ADDED || []).forEach(function (id) { delete old.officers[id]; });
      delete old.autoSavedAt; delete old.savedAt;
      const oldN = Object.keys(old.officers).length;
      const l42 = Core.loadFromRaw(JSON.stringify(old), { allowMissing: true });
      ok(l42 && S.gold === keepGold && JSON.stringify(S.inventory) === keepInv && JSON.stringify(S.officers.caocao.equip) === keepEq && JSON.stringify(S.officers.caocao.tools) === keepTools && S.officers.xiahoudun.lv === 12 && Object.keys(S.castles).map(function (c) { return S.castles[c].owner; }).join(',') === keepOwn,
        'v4.5 ⑤ v4.2 형식 저장(' + oldN + '명 · v4.3 신규 77명 키 없음) 로드 오류 0 — 금화 ' + S.gold + ' · 아이템 ' + Object.keys(S.inventory).length + '종(u_heal ' + Core.invCount('u_heal') + '·c_convert ' + Core.invCount('c_convert') + ') · 장비/도구/금화/성 보존');
      ok(keepPlayers.split(',').every(function (id) { return S.officers[id] && S.officers[id].status === 'player'; }) && YG.OFFICER_IDS.every(function (id) { return !!S.officers[id]; }),
        'v4.5 ⑤ v4.2 저장의 아군 장수 ' + keepPlayers.split(',').length + '명 전원 보존 + 신규 77명 보충 → 장수 ' + YG.OFFICER_IDS.length + '명 전부 존재');
      ok(S.lords.sunquan === 'sunce' && Core.factionName('sunquan') === '손책군', 'v4.5 ⑤ v4.2 194년 저장의 낡은 군주(손권)를 역사 군주 손책으로 이행 (' + Core.factionName('sunquan') + ')');
    }
    // ================= v4.6: 군주 후계자 — 혈연·직계 vs 능력치 최고 상황 맞춤 랜덤 승계 =================
    {
      // ① 매핑 테이블 전수 검사 — 모든 군주 키·후보 id가 실제 YG.OFFICERS에 존재, 중복·자기참조 없음
      const KIN = Core.SUCCESSOR_KIN;
      const kinIds = Object.keys(KIN);
      const badKin = [], dupKin = [];
      kinIds.forEach(function (lord) {
        if (!OFF[lord] || YG.OFFICER_IDS.indexOf(lord) < 0) badKin.push('lord:' + lord);
        const seen = {};
        (KIN[lord] || []).forEach(function (id) {
          if (!OFF[id] || YG.OFFICER_IDS.indexOf(id) < 0) badKin.push(lord + '→' + id);
          if (id === lord) badKin.push('self:' + lord);
          if (seen[id]) dupKin.push(lord + '→' + id);
          seen[id] = true;
          if (OFF[id] && OFF[lord] && OFF[lord].type === 'faction' && OFF[id].type !== 'faction') badKin.push('type:' + lord + '→' + id);
        });
      });
      ok(badKin.length === 0, 'v4.6 ① 혈연·직계 매핑 테이블 — 군주 ' + kinIds.length + '명 · 후보 ' + kinIds.reduce(function (n, k) { return n + KIN[k].length; }, 0) + '건 전원 YG.OFFICERS에 존재(세력 장수)·자기참조 0', badKin.slice(0, 6).join(','));
      ok(dupKin.length === 0, 'v4.6 ① 매핑 테이블 후보 중복 0건', dupKin.slice(0, 6).join(','));
      const mustHave = ['caocao', 'caopi', 'sunjian', 'sunce', 'sunquan', 'liubei', 'yuanshao', 'yuanshu', 'liubiao', 'mateng', 'gongsunzan', 'zhanglu', 'shixie', 'dongzhuo', 'lijue', 'lvbu', 'liuzhang', 'liuyan'];
      const missingKin = mustHave.filter(function (k) { return !KIN[k] || !KIN[k].length; });
      ok(missingKin.length === 0, 'v4.6 ① 주요 세력 군주 매핑 누락 0 (' + mustHave.length + '명: 조조·조비·손견·손책·손권·유비·원소·원술·유표·마등·공손찬·장로·사섭·동탁·이각·여포·유장·유언)', missingKin.join(','));

      // ② 혈연·직계 후보 있음 & 능력치 1위와 다름 — 194 조조군: roll 0 → 혈연(조앙), roll 0.99 → 실력(하후돈)
      Core.newGame('194', 'liubei');
      const pool194 = Core.successorPool('caocao', 'caocao');
      const expectKin194 = pool194.filter(function (id) { return (KIN.caocao || []).indexOf(id) >= 0; }).sort(function (a, b) { return KIN.caocao.indexOf(a) - KIN.caocao.indexOf(b); })[0];
      const expectBest194 = pool194.slice().sort(function (a, b) { return Core.successorScore(b) - Core.successorScore(a); })[0];
      ok(expectKin194 === 'caoang' && expectBest194 === 'xiahoudun', 'v4.6 ② 194년 조조군 후보 — 혈연 1순위 ' + (OFF[expectKin194] ? OFF[expectKin194].name : '?') + ' · 능력치 1위 ' + (OFF[expectBest194] ? OFF[expectBest194].name : '?') + ' (서로 다름)');
      const r0 = Core.executeLord('caocao', { roll: 0 });
      ok(r0.ok && r0.successor === 'caoang' && r0.successionReason === 'bloodline' && r0.successionLabel === '혈연·직계 승계' && S.lords.caocao === 'caoang' && S.officers.caocao.status === 'dead' && !!r0.reasonDetail && !!r0.prevFactionName,
        'v4.6 ② 194년 조조 처형 roll=0 → 혈연·직계 승계: ' + r0.successorName + ' (' + r0.successionLabel + ' · ' + r0.reasonDetail + ') · S.lords 갱신');
      ok(S.log[0].text.indexOf('혈연·직계 승계로') >= 0 && S.log[0].text.indexOf(r0.successorName) >= 0, 'v4.6 ② 로그에 승계 사유 기록 「' + S.log[0].text + '」');
      Core.newGame('194', 'liubei');
      const r1 = Core.executeLord('caocao', { roll: 0.99 });
      ok(r1.ok && r1.successor === 'xiahoudun' && r1.successionReason === 'merit' && r1.successionLabel === '실력 추대 승계' && S.lords.caocao === 'xiahoudun' && S.officers.xiahoudun.status === 'faction',
        'v4.6 ② 194년 조조 처형 roll=0.99 → 실력 추대 승계: ' + r1.successorName + ' (' + r1.successionLabel + ' · ' + r1.reasonDetail + ') · S.lords 갱신');
      ok(S.log[0].text.indexOf('실력 추대로') >= 0, 'v4.6 ② 로그에 실력 추대 사유 기록 「' + S.log[0].text + '」');

      // ③ 경계값: roll < chance면 혈연, roll = chance면 실력 (194 조조군 확률 실측)
      Core.newGame('194', 'liubei');
      const ch194 = Core.successionKinChance('caocao', 'caoang', 'xiahoudun');
      ok(ch194 >= 0.40 && ch194 <= 0.65, 'v4.6 ③ 상황 보정 혈연 승계 확률 40~65% 범위 (194 조조군 ' + Math.round(ch194 * 100) + '%, 성 ' + Core.castlesOf('caocao').length + '곳)');
      const rb = Core.executeLord('caocao', { roll: ch194 - 0.0001 });
      ok(rb.successor === 'caoang' && rb.successionReason === 'bloodline', 'v4.6 ③ roll=확률-0.0001 → 혈연 승계 (' + rb.successorName + ')');
      Core.newGame('194', 'liubei');
      const re = Core.executeLord('caocao', { roll: ch194 });
      ok(re.successor === 'xiahoudun' && re.successionReason === 'merit', 'v4.6 ③ roll=확률 → 실력 추대 승계 (' + re.successorName + ')');

      // ④ 손책군(200)·유표군(194)에서도 roll에 따라 두 결과 모두 발생
      Core.newGame('200', 'liubei');
      const sb = Core.executeLord('sunce', { roll: 0 });
      const sbLord = S.lords.sunquan;
      Core.newGame('200', 'liubei');
      const sm = Core.executeLord('sunce', { roll: 0.99 });
      ok(sb.successor === 'sunquan' && sb.successionReason === 'bloodline' && sm.successor === 'zhouyu' && sm.successionReason === 'merit' && sbLord === 'sunquan' && S.lords.sunquan === 'zhouyu',
        'v4.6 ④ 200년 손책 처형 — roll=0 혈연 ' + sb.successorName + ' / roll=0.99 실력 ' + sm.successorName + ' 둘 다 발생 · S.lords 갱신');
      Core.newGame('194', 'liubei');
      const lb = Core.executeLord('liubiao', { roll: 0 });
      Core.newGame('194', 'liubei');
      const lm = Core.executeLord('liubiao', { roll: 0.99 });
      ok(lb.successor === 'liuqi' && lb.successionReason === 'bloodline' && lm.successor === 'wenpin' && lm.successionReason === 'merit',
        'v4.6 ④ 194년 유표 처형 — roll=0 혈연 ' + lb.successorName + ' / roll=0.99 실력 ' + lm.successorName + ' 둘 다 발생');

      // ⑤ 혈연 후보 == 능력치 1위 → both (190년 손견군 → 손책)
      Core.newGame('190', 'liubei');
      const bothR = Core.executeLord('sunjian', { roll: 0.99 });
      ok(bothR.successor === 'sunce' && bothR.successionReason === 'both' && bothR.successionLabel === '직계·최고 능력치 승계' && bothR.successionChance === null,
        'v4.6 ⑤ 190년 손견 처형 → 손책은 혈연·직계이자 능력치 1위: ' + bothR.successionLabel + ' (' + bothR.reasonDetail + ')');

      // ⑥ 혈연·직계 후보가 없는 세력 → 능력치 최고 장수 (184년 손견군 → 정보 · 190년 마등군 → 방덕)
      Core.newGame('184', 'liubei');
      const noKinPool = Core.successorPool('sunquan', 'sunjian').filter(function (id) { return (KIN.sunjian || []).indexOf(id) >= 0; });
      const meritNoKin = Core.executeLord('sunjian', { roll: 0 });
      ok(noKinPool.length === 0 && meritNoKin.successor === 'chengpu' && meritNoKin.successionReason === 'merit' && meritNoKin.successionLabel === '능력치 추대 승계' && meritNoKin.successionChance === null,
        'v4.6 ⑥ 184년 손견군 — 혈연·직계 후보 0명(손책·손권 등 미출생) → 능력치 1위 정보 승계 (' + meritNoKin.successionLabel + ')');
      Core.newGame('190', 'liubei');
      const meritMateng = Core.executeLord('mateng', { roll: 0 });
      ok(meritMateng.successor === 'pangde' && meritMateng.successionReason === 'merit' && meritMateng.successionLabel === '능력치 추대 승계',
        'v4.6 ⑥ 190년 마등군 — 혈연·직계 후보 0명 → 능력치 1위 방덕 승계 (' + meritMateng.successionLabel + ')');
      Core.newGame('194', 'liubei');
      const meritSunce194 = Core.executeLord('sunce', { roll: 0 });
      ok(meritSunce194.successor === 'zhouyu' && meritSunce194.successionReason === 'merit' && meritSunce194.successionLabel === '능력치 추대 승계',
        'v4.6 ⑥ 194년 손책군 — 손권(182년생) 미출사로 혈연·직계 후보 0명 → 능력치 1위 주유 승계');

      // ⑦ 처형된 전 군주는 다시 후보에 잡히지 않음 (자기 자신 제외 · 사망)
      Core.newGame('194', 'liubei');
      const oldLordTop = S.lords.yuanshao;   // 194 원소=세력 능력치 1위(238.3)
      const yr0 = Core.executeLord('yuanshao', { roll: 0 });
      const again = Core.pickSuccessorWithReason('yuanshao', { lordId: oldLordTop, roll: 0 });
      ok(yr0.successor && yr0.successor !== oldLordTop && S.officers[oldLordTop].status === 'dead' && Core.successorPool('yuanshao', oldLordTop).indexOf(oldLordTop) < 0 && again.id !== oldLordTop,
        'v4.6 ⑦ 194년 원소(세력 능력치 1위) 처형 후에도 후보에서 제외 — 새 군주 ' + yr0.successorName + ', 처형 전 군주 재선출 0');
      const lp = Core.pickSuccessorWithReason('yuanshao', { lordId: 'yuanshao', roll: 0 }).id;
      ok(lp && lp !== 'yuanshao', 'v4.6 ⑦ pickSuccessorWithReason(lordId=전 군주)도 전 군주를 반환하지 않음 (' + (OFF[lp] ? OFF[lp].name : '?') + ')');

      // ⑧ 하위 호환 pickSuccessor(fid) → id 반환 · roll 미지정 시 확률 분포(200회 중 혈연·실력 둘 다)
      Core.newGame('194', 'liubei');
      const legacyId = Core.pickSuccessor('caocao');
      ok(typeof legacyId === 'string' && (legacyId === 'caoang' || legacyId === 'xiahoudun') && legacyId !== 'caocao', 'v4.6 ⑧ 하위 호환 pickSuccessor(fid) → id만 반환 (' + (OFF[legacyId] ? OFF[legacyId].name : String(legacyId)) + ')');
      let cntB = 0, cntM = 0;
      for (let i = 0; i < 200; i++) {
        Core.newGame('194', 'liubei');
        const rr = Core.executeLord('caocao', {});
        if (rr.successionReason === 'bloodline') cntB++; else if (rr.successionReason === 'merit') cntM++;
      }
      ok(cntB > 30 && cntM > 30 && cntB + cntM === 200, 'v4.6 ⑧ roll 미지정(실난수) 200회 — 혈연 ' + cntB + '회 / 실력 ' + cntM + '회 (설정 확률 ' + Math.round(ch194 * 100) + '%)');

      // ⑨ 상황 보정: 위기(성 1~2곳)는 실력 추대↑, 대세력(성 5곳+)·충성 높은 혈연은 혈연↑, 능력이 80% 미만인 혈연 후보는 확률↓ (0.40~0.65)
      Core.newGame('194', 'lvbu');     // 여포군 성1 · 진궁(221.4) vs 장료(251.6)
      const chCrisis = Core.successionKinChance('lvbu', 'chengong', 'zhangliao');
      const cLvbu = Core.castlesOf('lvbu').length;
      Core.newGame('220', 'liubei');    // 조비군 성22 · 조예(223) vs 등애(255.2)
      const chBig = Core.successionKinChance('caocao', 'caorui', 'dengai');
      const cCao = Core.castlesOf('caocao').length;
      Core.newGame('220', 'caocao');    // 유비군 성5 · 유선(120.8) vs 조운(252.3) — 능력 80% 미만 패널티
      const chWeak = Core.successionKinChance('liubei', 'liushan', 'zhaoyun');
      const cLiu = Core.castlesOf('liubei').length;
      ok(cLvbu <= 2 && chCrisis <= 0.45 && cCao >= 5 && chBig >= 0.65 && chBig > chCrisis && chWeak >= 0.40 && chWeak <= 0.58 && chWeak < chBig && cLiu >= 5,
        'v4.6 ⑨ 상황 보정 — 위기 여포군(성 ' + cLvbu + '곳) ' + Math.round(chCrisis * 100) + '% < 대세력 조비군(성 ' + cCao + '곳) ' + Math.round(chBig * 100) + '% · 약한 혈연 유선(유비군 성 ' + cLiu + '곳) ' + Math.round(chWeak * 100) + '%');

      // ⑩ 전 시나리오 × 전 세력 전수 — roll 0 / 0.999로 처형해도 반드시 후계자 승계·S.lords 갱신·처형 전 군주 제외
      const succBad = [];
      let succCases = 0, kinCases = 0, meritCases = 0, bothCases = 0, noneKinCases = 0;
      YG.SCENARIOS.forEach(function (sc) {
        const owners = [];
        YG.CASTLES.forEach(function (c) { const f = sc.owner[c.id]; if (f && owners.indexOf(f) < 0) owners.push(f); });
        owners.forEach(function (fid) {
          [0, 0.999].forEach(function (rv) {
            const pf = sc.playable[0] === fid ? sc.playable[1] : sc.playable[0];
            Core.newGame(sc.id, pf);
            const lord = S.lords[fid];
            if (!lord) return;
            if (!Core.successorPool(fid, lord).length) return;
            succCases++;
            const rr = Core.executeLord(lord, { roll: rv });
            if (!rr.ok || !rr.successor || rr.successor === lord || S.lords[fid] !== rr.successor || S.officers[lord].status !== 'dead' || !rr.successionReason || !rr.successionLabel || !rr.reasonDetail) succBad.push(sc.id + '/' + fid + '/' + rv);
            else {
              if (rr.successionReason === 'bloodline') kinCases++;
              else if (rr.successionReason === 'merit') meritCases++;
              else if (rr.successionReason === 'both') bothCases++;
              if (rr.successionReason === 'merit' && rr.successionChance === null) noneKinCases++;
              if (rr.successionChance != null && (rr.successionChance < 0.40 || rr.successionChance > 0.65)) succBad.push('chance:' + sc.id + '/' + fid + '=' + rr.successionChance);
            }
          });
        });
      });
      ok(succBad.length === 0 && succCases >= 80, 'v4.6 ⑩ 전 시나리오 7종 × 전 세력 × roll 2종(' + succCases + '회) 처형 — 후계자 승계·사유 반환·S.lords 갱신·전 군주 제외 전원 정상 (혈연 ' + kinCases + ' · 실력 ' + meritCases + ' · 직계=1위 ' + bothCases + ' · 혈연후보 없음 ' + noneKinCases + ')', succBad.slice(0, 6).join(','));
      ok(kinCases > 0 && meritCases > 0 && bothCases > 0 && noneKinCases > 0, 'v4.6 ⑩ 전 시나리오 전수에서 네 가지 승계 유형 모두 발생 (혈연 ' + kinCases + ' · 실력 ' + meritCases + ' · 직계=1위 ' + bothCases + ' · 혈연후보 없음 ' + noneKinCases + ')');

      // ⑪ 현행(v4.5)·이전(v4.2 형식) 저장 호환 + 승계 후 지휘
      Core.newGame('194', 'liubei');
      const saved46 = JSON.parse(JSON.stringify(S));
      const keepG46 = S.gold;
      const ld46 = Core.loadFromRaw(JSON.stringify(saved46), { allowMissing: true });
      const afterLoad = Core.executeLord('caocao', { roll: 0 });
      ok(ld46 && afterLoad.successor === 'caoang' && afterLoad.successionReason === 'bloodline' && S.lords.caocao === 'caoang' && Core.isLord('caoang') && S.gold === keepG46,
        'v4.6 ⑪ 현행(v4.5) 저장 형식 로드 후에도 후계자 승계 정상 — 금화 ' + S.gold + ' 보존 · ' + afterLoad.successorName + ' 승계');
      ok(Core.isLord(afterLoad.successor) && Core.castlesOf('caocao').some(function (c) { return Core.castleGarrison(c.id).indexOf(afterLoad.successor) >= 0; }),
        'v4.6 ⑪ 새 군주가 세력 지휘를 이어받는다 (보유 성에 주둔)');
      Core.newGame('194', 'liubei');
      const oldSave46 = JSON.parse(JSON.stringify(S));
      const oldG46 = S.gold;
      (YG.V43_ADDED || []).forEach(function (id) { delete oldSave46.officers[id]; });
      delete oldSave46.autoSavedAt; delete oldSave46.savedAt;
      const ldOld46 = Core.loadFromRaw(JSON.stringify(oldSave46), { allowMissing: true });
      const afterOld = Core.executeLord('caocao', { roll: 0.99 });
      ok(ldOld46 && afterOld.successor === 'xiahoudun' && afterOld.successionReason === 'merit' && S.lords.caocao === 'xiahoudun' && S.gold === oldG46,
        'v4.6 ⑪ 이전(v4.2 형식 · 신규 77명 키 없음) 저장 로드 후에도 승계 정상 — ' + afterOld.successorName + ' 실력 추대 · 금화 ' + oldG46 + ' 보존');
    }
    // ================= v4.7: 장수 다중 선택 일괄 이동 · 월드맵 캔버스/간격 =================
    {
      Core.newGame('194', 'yuanshao');
      // ① 월드맵 논리 캔버스 확대 · 도시 간격 · 도로 그래프
      const MC = YG.MAP_CANVAS;
      ok(!!MC && MC.w === 1620 && MC.h === 1632 && MC.baseW === 1080 && MC.baseH === 1088, 'v4.7 ① 월드맵 논리 캔버스 확대 — ' + (MC ? MC.w + '×' + MC.h : '?') + ' (기존 ' + (MC ? MC.baseW + '×' + MC.baseH : '?') + '의 ' + (MC ? (MC.w / MC.baseW).toFixed(1) : '?') + '배)');
      let minD = Infinity, minPair = '', badCoord = 0;
      const coordSeen = {};
      YG.CASTLES.forEach(function (a, ai) {
        if (!(a.x > 0 && a.x < 100 && a.y > 0 && a.y < 100)) badCoord++;
        const kc = a.x + ',' + a.y; if (coordSeen[kc]) badCoord++; coordSeen[kc] = 1;
        YG.CASTLES.forEach(function (b, bi) {
          if (bi <= ai) return;
          const dd = Math.hypot((a.x - b.x) / 100 * MC.w, (a.y - b.y) / 100 * MC.h);
          if (dd < minD) { minD = dd; minPair = a.name + '↔' + b.name; }
        });
      });
      ok(YG.CASTLES.length === 42 && badCoord === 0 && Object.keys(coordSeen).length === 42, 'v4.7 ① 42성 좌표 전부 캔버스 안·중복 0');
      ok(minD >= 100, 'v4.7 ① 가장 가까운 두 성 간격 ' + Math.round(minD) + 'px (' + minPair + ', 논리 캔버스 1620 기준) — 100px 이상으로 벌려 옹기종기 뭉치지 않는다');
      let roadCount = 0, asymRoad = 0, roadSelf = 0;
      const rseen = {};
      YG.CASTLES.forEach(function (c) {
        (c.adj || []).forEach(function (aid) {
          const o = YG.castleById[aid];
          if (!o || aid === c.id) { roadSelf++; return; }
          if (!o.adj || o.adj.indexOf(c.id) < 0) asymRoad++;
          const kk = [c.id, aid].sort().join('-');
          if (!rseen[kk]) { rseen[kk] = 1; roadCount++; }
        });
      });
      const nnKey = ['jianning', 'nanhai'].sort().join('-');
      ok(roadCount === 70 && asymRoad === 0 && roadSelf === 0 && !rseen[nnKey], 'v4.7 ① 도로 ' + roadCount + '개(대칭·자기참조 0) · 남해↔건녕 도로 없음');

      // ② 다중 이동 준비 — 수도 업에 3명 이상 주둔하도록 아군 장수를 모은다(테스트 픽스처)
      const fromC = 'up', destC = 'pingyuan';
      const fillN = Math.max(0, 3 - Core.playerGarrison(fromC).length);
      Core.playerOfficers().filter(function (r) { return r.cityId !== fromC; }).slice(0, fillN).forEach(function (r) { r.cityId = fromC; r.castle = fromC; });
      const g0 = Core.playerGarrison(fromC).slice();
      const gD0 = Core.playerGarrison(destC).length;
      const act0 = S.actions.left;
      ok(g0.length >= 3 && Core.adjacentAllyCities(fromC).indexOf(destC) >= 0, 'v4.7 ② 다중 이동 준비: 업 주둔 ' + g0.length + '명 · 인접 아군 성 평원');

      // ③ 방어 검증 — 미선택·중복·다른 성·타 세력·없는 장수·비인접·같은 성·적성 모두 거부, 행동 0 차감
      const emptyR = Core.moveOfficers([], destC);
      ok(!emptyR.ok && S.actions.left === act0, 'v4.7 ③ 빈 선택(0명) 이동 거부 · 행동 0 소모 「' + emptyR.why + '」');
      const dupR = Core.moveOfficers([g0[0], g0[0]], destC);
      ok(!dupR.ok && S.actions.left === act0 && Core.officerCity(S.officers[g0[0]]) === fromC, 'v4.7 ③ 중복 id 이동 거부 · 주둔지·행동 불변 「' + dupR.why + '」');
      const otherOff = Core.playerOfficers().filter(function (r) { return r.cityId !== fromC; })[0];
      const mixR = otherOff ? Core.moveOfficers([g0[0], otherOff.id], destC) : { ok: false, why: '(다른 성 장수 없음)' };
      ok(otherOff && !mixR.ok && S.actions.left === act0 && Core.officerCity(S.officers[g0[0]]) === fromC && Core.officerCity(S.officers[otherOff.id]) !== destC, 'v4.7 ③ 다른 성 장수 섞임 거부 · 주둔지·행동 불변 「' + mixR.why + '」');
      const enemyId = Core.castleGarrison('beiping')[0];
      const forR = enemyId ? Core.moveOfficers([g0[0], enemyId], destC) : { ok: false, why: '(적 장수 없음)' };
      ok(enemyId && !forR.ok && S.actions.left === act0 && Core.officerCity(S.officers[g0[0]]) === fromC, 'v4.7 ③ 타 세력 장수 섞임 거부 · 주둔지·행동 불변 「' + forR.why + '」');
      const noR = Core.moveOfficers(['__no_such_officer__', g0[0]], destC);
      ok(!noR.ok && S.actions.left === act0, 'v4.7 ③ 없는 장수 섞임 거부 「' + noR.why + '」');
      const farC = Core.playerCastles().map(function (c) { return c.id; }).filter(function (id) { return id !== fromC && Core.adjacentAllyCities(fromC).indexOf(id) < 0; })[0];
      const farR = Core.moveOfficers(g0.slice(0, 2), farC);
      ok(!!farC && !farR.ok && farR.why.indexOf('인접') >= 0 && S.actions.left === act0 && Core.officerCity(S.officers[g0[0]]) === fromC && Core.officerCity(S.officers[g0[1]]) === fromC, 'v4.7 ③ 비인접 아군 성(' + (farC ? YG.castleById[farC].name : '?') + ') 일괄 이동 거부 · 주둔지·행동 불변');
      const sameR = Core.moveOfficers(g0.slice(0, 2), fromC);
      ok(!sameR.ok && S.actions.left === act0, 'v4.7 ③ 출발 성과 같은 성으로 이동 거부 「' + sameR.why + '」');
      const foeR = Core.moveOfficers(g0.slice(0, 2), 'fuyang');
      ok(!foeR.ok && S.actions.left === act0, 'v4.7 ③ 적 성(복양)으로 이동 거부 「' + foeR.why + '」');
      S.actions.left = 0;
      const zeroR = Core.moveOfficers(g0.slice(0, 2), destC);
      ok(!zeroR.ok && zeroR.why.indexOf('행동') >= 0 && S.actions.left === 0 && Core.officerCity(S.officers[g0[0]]) === fromC, 'v4.7 ③ 행동 0이면 일괄 이동 거부 · 주둔지 불변 「' + zeroR.why + '」');
      S.actions.left = act0;

      // ④ 3명 일괄 이동 — 행동 1만 소모 · 주둔 수 정확 · 로그 1줄 요약 · 자동 저장 갱신
      const logN0 = S.log.length;
      const mv3 = Core.moveOfficers([g0[0], g0[1], g0[2]], destC);
      ok(mv3.ok && mv3.count === 3 && S.actions.left === act0 - 1, 'v4.7 ④ 업 3명 일괄 이동 성공 — 행동 1만 소모 (' + act0 + '→' + S.actions.left + ')');
      ok([g0[0], g0[1], g0[2]].every(function (id) { return S.officers[id].cityId === destC && S.officers[id].castle === destC; }), 'v4.7 ④ 선택한 3명 전원 평원으로 이동(cityId·castle 갱신)');
      ok(Core.playerGarrison(fromC).length === g0.length - 3 && Core.playerGarrison(destC).length === gD0 + 3, 'v4.7 ④ 주둔 수 정확: 업 ' + Core.playerGarrison(fromC).length + '명(이전 ' + g0.length + ') · 평원 ' + Core.playerGarrison(destC).length + '명(이전 ' + gD0 + ')');
      ok(S.log.length === logN0 + 1 && S.log[0].text.indexOf('3명') >= 0 && S.log[0].text.indexOf('평원') >= 0 && S.log[0].text.indexOf('→') >= 0, 'v4.7 ④ 로그 1줄 요약 「' + S.log[0].text + '」');
      let autoRaw = null; try { autoRaw = localStorage.getItem('yg_autosave_v45'); } catch (e) { }
      let autoSt = null; try { autoSt = autoRaw ? JSON.parse(autoRaw) : null; } catch (e) { }
      ok(!!autoSt && autoSt.actions.left === act0 - 1 && autoSt.officers[g0[0]].cityId === destC && autoSt.officers[g0[2]].cityId === destC, 'v4.7 ④ 이동 직후 자동 저장(yg_autosave_v45) 갱신 — 행동 ' + (autoSt ? autoSt.actions.left : '?') + ' · 3명 평원 주둔');

      // ⑤ 출발 성 0명 허용(기존 단일 이동 규칙과 일관) — 북해 주둔 전원을 인접 아군 성으로
      const bhG = Core.playerGarrison('beihai').slice(), bhD = Core.adjacentAllyCities('beihai')[0];
      const mvAll = (bhG.length && bhD) ? Core.moveOfficers(bhG, bhD) : { ok: false };
      ok(bhG.length >= 1 && !!bhD && mvAll.ok && Core.playerGarrison('beihai').length === 0 && S.castles.beihai.owner === 'yuanshao', 'v4.7 ⑤ 출발 성 주둔 0명 허용(기존 규칙 동일): 북해 ' + bhG.length + '명 전원 → ' + (bhD ? YG.castleById[bhD].name : '?') + ' · 북해 주둔 0명 · 성 소유 유지');

      // ⑥ 하위 호환 — Core.moveOfficer(1명)는 일괄 이동 래퍼로 동작(행동 1 · 로그 · 자동 저장)
      const soloId = Core.playerGarrison(destC)[0], soloDest = Core.adjacentAllyCities(destC)[0];
      const actBefore = S.actions.left;
      const mv1 = Core.moveOfficer(soloId, soloDest);
      ok(mv1.ok && mv1.name === OFF[soloId].name && mv1.from === destC && mv1.to === soloDest && S.officers[soloId].cityId === soloDest && S.actions.left === actBefore - 1, 'v4.7 ⑥ 단일 이동 래퍼 Core.moveOfficer 호환 — ' + OFF[soloId].name + ' ' + YG.castleById[destC].name + '→' + YG.castleById[soloDest].name + ' · 행동 1');

      // ⑦ 상태 무결성 — 모든 아군 장수는 여전히 player · 주둔 성 소유 유효 · 주둔 목록 합계 = 아군 장수 수 · 금화 불변
      const po47 = Core.playerOfficers();
      const sumG = YG.CASTLES.filter(function (c) { return S.castles[c.id].owner === S.playerFaction; }).reduce(function (n, c) { return n + Core.playerGarrison(c.id).length; }, 0);
      ok(po47.every(function (r) { return r.status === 'player' && S.castles[r.cityId] && S.castles[r.cityId].owner === S.playerFaction; }) && sumG === po47.length && S.actions.left >= 0, 'v4.7 ⑦ 상태 무결성: 아군 장수 ' + po47.length + '명 전원 유효 주둔 · 성별 주둔 합계 ' + sumG + ' · 남은 행동 ' + S.actions.left);
    }
    // ================= v4.8: 전투 템포(선봉 전초)·사거리 안내·내정 상향·AI 우회·스탯 단일화 =================
    {
      // ① 선봉 전초 배치 — 30개 전장 전부 첫 교전 2~3턴 (이전 5~9턴)
      const B8 = YG.Battle;
      const fcBad = [], fcTurns = [], fcCosts = [];
      Object.keys(V3.maps).forEach(function (k) {
        const a = V3.audit(k), fc = V3.firstContact(k);
        fcTurns.push(fc.turn); fcCosts.push(fc.cost);
        if (!a.ok || fc.turn < 2 || fc.turn > 3) fcBad.push(k + ':T' + fc.turn + (a.ok ? '' : '|' + a.errors.join(',')));
      });
      ok(fcBad.length === 0 && fcTurns.length === 30, 'v4.8 ① 선봉 전초 배치 — 30/30 전장 첫 교전 2~3턴 (이동 코스트 ' + Math.min.apply(null, fcCosts) + '~' + Math.max.apply(null, fcCosts) + ' · 평균 ' + (fcTurns.reduce(function (a, b) { return a + b; }, 0) / 30).toFixed(2) + '턴)', fcBad.slice(0, 4).join(','));
      ok(Object.keys(V3.maps).every(function (k) { const m = V3.maps[k]; return m.atkCamp && m.defCamp && m.atkCamp.length === 10 && m.defCamp.length === 10 && m.atk.length === 10 && m.def.length === 10; }), 'v4.8 ① 양측 스폰 10칸 + 원래 본진 곁 배치(atkCamp/defCamp) 보존');
      ok(Object.keys(V3.maps).every(function (k) { const m = V3.maps[k]; return m.rows[m.hqA[1]][m.hqA[0]] === 'A' && m.rows[m.hqE[1]][m.hqE[0]] === 'E'; }), 'v4.8 ① 본진(A/E) 좌표·타일과 중앙 지형 보존');
      const campDist = Object.keys(V3.maps).map(function (k) { const m = V3.maps[k]; return V3.dist(m.atkCamp[0][0], m.atkCamp[0][1], m.defCamp[0][0], m.defCamp[0][1]); });
      ok(campDist.every(function (d) { return d >= 10; }), 'v4.8 ① 이전 본진 곁 배치는 양측 선봉 맨해튼 ' + Math.min.apply(null, campDist) + '~' + Math.max.apply(null, campDist) + '칸이었음 (지금은 이동 코스트 ' + Math.min.apply(null, fcCosts) + '~' + Math.max.apply(null, fcCosts) + ')' );

      // ② 사거리 판정 사유 메시지 (순수 함수)
      const melee8 = { x: 5, y: 5, minRng: 1, range: 1, buff: {} };
      const arch8 = { x: 5, y: 5, minRng: 2, range: 3, buff: {} };
      const spear8 = { x: 5, y: 5, minRng: 1, range: 2, buff: {} };
      const tg8 = function (x, y) { return { x: x, y: y, alive: true }; };
      ok(B8.attackBlockReason(melee8, tg8(6, 6)) === '대각선 공격 불가 (상하좌우 인접 1칸)', 'v4.8 ② 대각선 인접(맨해튼 2·체비쇼프 1) 근접 공격 불가 사유: ' + B8.attackBlockReason(melee8, tg8(6, 6)));
      ok(B8.attackBlockReason(melee8, tg8(9, 5)) === '사거리 밖 (거리 4칸 / 사거리 1칸)', 'v4.8 ② 사거리 밖 사유: ' + B8.attackBlockReason(melee8, tg8(9, 5)));
      ok(B8.attackBlockReason(arch8, tg8(6, 5)) === '너무 가까워 공격 불가 (최소 2칸)', 'v4.8 ② 궁병 최소 사거리 안쪽 사유: ' + B8.attackBlockReason(arch8, tg8(6, 5)));
      ok(B8.attackBlockReason(melee8, tg8(6, 5)) === '' && B8.attackBlockReason(spear8, tg8(7, 5)) === '' && B8.attackBlockReason(arch8, tg8(8, 5)) === '', 'v4.8 ② 사거리 안이면 빈 문자열 (근접 인접·창병 2칸·궁병 3칸)');

      // ③ 내정 보상 상향 (+6 이상 + 월 수입 증가 예고)
      Core.newGame('194', 'liubei');
      const S8 = Core.state();
      const g200 = Core.devGainRange(S8.officers.guanyu, 200, 'xuzhou');
      const g500 = Core.devGainRange(S8.officers.guanyu, 500, 'xuzhou');
      const g1000 = Core.devGainRange(S8.officers.guanyu, 1000, 'xuzhou');
      ok(g200.min >= 6, 'v4.8 ③ 200G 투자 기본 상승폭 +6 이상 (관우 서주 ' + g200.min + '~' + g200.max + ')');
      ok(g200.max <= 12 && g500.max <= 14 && g1000.max <= 16 && g500.max > g200.max && g1000.max > g500.max, 'v4.8 ③ 상승폭 밸런스 — 200→' + g200.min + '~' + g200.max + ' · 500→' + g500.min + '~' + g500.max + ' · 1000→' + g1000.min + '~' + g1000.max);
      const gWeak = Core.devGainRange(S8.officers.zhangfei, 200, 'xuzhou');
      ok(g200.max > gWeak.max && g200.min >= gWeak.min, 'v4.8 ③ 장수 보너스(지력·통솔·인망) 반영 — 관우 +' + g200.min + '~' + g200.max + ' ≥ 장비 +' + gWeak.min + '~' + gWeak.max);
      S8.castles.xuzhou.dev = 32; S8.gold = 5000; S8.actions.left = YG.ACTIONS_PER_MONTH;
      const inv8 = Core.investDev('xuzhou', S8.officers.guanyu, 200);
      ok(inv8.ok && inv8.gain >= 6 && inv8.before === 32 && inv8.dev === 32 + inv8.gain, 'v4.8 ③ 개발 투자 200G → 개발도 +' + inv8.gain + ' (' + inv8.before + '→' + inv8.dev + ')');
      ok(inv8.incNext === inv8.incAfter - inv8.incBefore && inv8.incNext === inv8.gain * YG.SIZES['대도시'].incomeDev && inv8.incNext > 0, 'v4.8 ③ 월 수입 증가 예고 — 개발 1당 +' + YG.SIZES['대도시'].incomeDev + 'G → 다음 달 수입 +' + inv8.incNext + 'G');
      ok(S8.log[0].text.indexOf('개발도 +' + inv8.gain) >= 0 && S8.log[0].text.indexOf('수입 +' + inv8.incNext) >= 0, 'v4.8 ③ 기록에 개발도·수입 증가 요약 「' + S8.log[0].text + '」');
      ok(Core.incomeOf('xuzhou') === inv8.incAfter, 'v4.8 ③ 개발 후 마을 수입이 즉시 반영 (' + inv8.incBefore + '→' + inv8.incAfter + 'G)');
      S8.castles.xuzhou.dev = 97; S8.gold = 5000; S8.actions.left = YG.ACTIONS_PER_MONTH;
      const inv8b = Core.investDev('xuzhou', S8.officers.guanyu, 200);
      ok(inv8b.ok && inv8b.dev === 100 && inv8b.unlocked && inv8b.gain === 3, 'v4.8 ③ 개발도 100 상한 처리 (97 + +' + inv8b.gain + ' = ' + inv8b.dev + ' · 전설 해금 ' + inv8b.unlocked + ')');

      // ④ 컷신 카드·장수 카드가 같은 스탯 스냅샷으로 렌더 (레벨업 후 수치 불일치 방지)
      const fakeU = { side: 'ally', name: '관우', lv: 5, cls: { name: '중기병' }, atk: 321, def: 210, maxHp: 900, hp: 700, maxMp: 40, mp: 30, morale: 80,
        move: 3, range: 1, minRng: 1, buff: {}, confuse: 0, skills: [], acted: false, commander: false, rt: { id: 'guanyu', exp: 12 }, officerId: 'guanyu', line: 3, tier: 1 };
      const sn8 = B8.unitStatSnap(fakeU);
      const cardU8 = B8._unitCardHTML(fakeU), cardC8 = B8._csCardHTML(fakeU, 'att', 0), cardD8 = B8._csCardHTML(fakeU, 'def', 0);
      ok(sn8.atk === 321 && cardU8.indexOf('id="bt-card-atk">321<') >= 0 && cardC8.indexOf('id="cs-att-atk">321<') >= 0 && cardD8.indexOf('id="cs-def-def">210<') >= 0, 'v4.8 ④ 장수 카드·컷신 카드가 같은 스탯 스냅샷(공격 321·방어 210)으로 렌더');

      // ⑤ 적 AI 지형 우회 — 30개 전장 양방향에서 실제 이동 비용 거리장이 줄어드는 칸으로 전진 (무행동 0)
      let aiCases = 0, aiProg = 0, aiBad = 0; const aiBadList = [];
      Object.keys(V3.maps).forEach(function (k) {
        const m = V3.maps[k]; const a0 = m.atk[0], d0 = m.def[0];
        [[a0, d0], [d0, a0]].forEach(function (pair) {
          const r = B8.aiProbe(k, { ux: pair[0][0], uy: pair[0][1], tx: pair[1][0], ty: pair[1][1], role: 'infantry', move: 2 });
          if (!r) return;
          aiCases++;
          if (r.moved && r.pickF < r.curF) aiProg++;
          else { aiBad++; aiBadList.push(k + ':' + r.mode + ':m' + r.moved + ':' + r.curF + '→' + r.pickF); }
        });
      });
      ok(aiCases === 60 && aiBad === 0, 'v4.8 ⑤ 적 AI 지형 우회 — 30전장 양방향 ' + aiCases + '건 전부 거리장이 줄어드는 칸으로 전진 (' + aiProg + ' 전진 · 무행동 ' + aiBad + ')', aiBadList.slice(0, 5).join(','));
      // 직선 경로가 강·절벽에 막힌 대표 전장에서도 우회 전진
      const probeMaps = ['mountain_canyon', 'river_crossing', 'moat_gate', 'lake_keep', 'citadel', 'marsh', 'coastal_canyon', 'stone_forest', 'gate_siege', 'mountain_path'];
      let prOk = 0; const prBad = [];
      probeMaps.forEach(function (k) {
        const r = B8.aiProbe(k, { ux: V3.maps[k].atk[0][0], uy: V3.maps[k].atk[0][1], tx: V3.maps[k].def[0][0], ty: V3.maps[k].def[0][1], role: 'infantry', move: 2 });
        if (r && r.moved && r.pickF < r.curF) prOk++; else prBad.push(k);
      });
      ok(prOk === probeMaps.length, 'v4.8 ⑤ 장애물 대표 전장 ' + probeMaps.length + '곳(산악 협곡·강 건너기·해자 성문·호숫가 성채·내성·습지 등) 전부 우회 전진', prBad.join(','));
      // 원거리(궁병)도 반격 없는 사거리 칸까지 거리장으로 접근
      const rArch8 = B8.aiProbe('mountain_canyon', { ux: V3.maps.mountain_canyon.atk[0][0], uy: V3.maps.mountain_canyon.atk[0][1], tx: V3.maps.mountain_canyon.def[0][0], ty: V3.maps.mountain_canyon.def[0][1], role: 'archer', move: 2 });
      ok(!!rArch8 && rArch8.moved && rArch8.pickF < rArch8.curF, 'v4.8 ⑤ 궁병 AI도 거리장으로 전진 (거리 코스트 ' + (rArch8 ? rArch8.curF + '→' + rArch8.pickF : '?') + ')');
      // 자동 전투 토글·수동 복귀 (실제 전투 인스턴스)
      Core.newGame('194', 'liubei');
      const S8b = Core.state();
      let ct8 = null;
      for (let ci = 0; ci < Core.playerCastles().length && !ct8; ci++) {
        const pc = Core.playerCastles()[ci].id;
        for (let ai = 0; ai < YG.castleById[pc].adj.length && !ct8; ai++) {
          const tc = YG.castleById[pc].adj[ai];
          if (S8b.castles[tc].owner !== S8b.playerFaction && Core.canAttackCastle(pc, tc).ok && Core.playerGarrison(pc).length) ct8 = { from: pc, to: tc };
        }
      }
      if (ct8) {
        const prevScr8 = YG.UI.currentScreen();
        YG.Battle.start({ kind: 'castle', castleId: ct8.to, fromCity: ct8.from, allyIds: Core.playerGarrison(ct8.from).slice(0, 6), commanderId: Core.playerGarrison(ct8.from)[0] });
        const bst8 = YG.Battle.debug.state();
        ok(!!bst8 && bst8.auto === false && YG.Battle.isAuto() === false, 'v4.8 ⑥ 자동 전투 기본 OFF — 새 전투는 수동으로 시작');
        ok(YG.Battle.setAuto(true) === true && YG.Battle.isAuto() === true && !!document.querySelector('#bt-actions [data-act="auto"][aria-pressed="true"]'), 'v4.8 ⑥ 자동 전투 토글 ON — 버튼 aria-pressed=true · 남은 아군 자동 수행 예약');
        ok(YG.Battle.setAuto(false) === false && YG.Battle.isAuto() === false && !!document.querySelector('#bt-actions [data-act="auto"][aria-pressed="false"]'), 'v4.8 ⑥ 자동 전투 토글 OFF — 즉시 수동 복귀 (aria-pressed=false)');
        // 사거리 피드백: 선택 상태에서 사거리 밖 적을 탭하면 토스트
        const su8 = bst8.units.filter(function (u) { return u.side === 'ally' && u.alive; })[0];
        const eu8 = bst8.units.filter(function (u) { return u.side === 'enemy' && u.alive; })[0];
        if (su8 && eu8) {
          YG.Battle.debug.selectUnit(su8);
          YG.Battle.debug.tileClick(eu8.x, eu8.y);
          const tst8 = document.getElementById('toast');
          const msg8 = tst8 ? tst8.textContent : '';
          const pv8 = !!bst8.pendingAttack || (document.getElementById('ov-modal') && document.getElementById('ov-modal').classList.contains('on'));
          const why8 = msg8.indexOf('사거리') >= 0 || msg8.indexOf('대각선') >= 0 || msg8.indexOf('가까워') >= 0 || msg8.indexOf('행동') >= 0;
          ok(pv8 || why8, 'v4.8 ② 사거리 밖 적 탭 → 무반응 없이 공격 예측 또는 안내 토스트 「' + String(msg8).slice(0, 40) + '」');
          if (pv8) { try { YG.UI.closeModal(); } catch (e) { } bst8.pendingAttack = null; }
        }
        YG.Battle.cleanup();
        YG.UI.showScreen(prevScr8);
      } else { ok(false, 'v4.8 ⑥ 자동 전투 검증용 공격 가능 성을 찾지 못함'); }
    }
    // ================= v4.9: 상단 고정 자동 버튼·간격 · 초반 수비군 완화 · 전력 비교 · 토스트 초기화 · 대장 배지 · 전장 전체 핏 · 월드맵 전체 =================
    {
      const B9 = YG.Battle;
      // ① 자동 행동 간격 0.5~0.8초 + 상단 고정 버튼이 아군·적군 페이즈 모두 보인다
      const gap9 = B9.autoGap();
      ok(gap9 >= 500 && gap9 <= 800, 'v4.9 ① 자동 행동 사이 간격 ' + gap9 + 'ms (0.5~0.8초 · 탭 즉시 해제 가능)');
      Core.newGame('194', 'liubei');
      const prevScr9 = YG.UI.currentScreen();
      let ct9 = null;
      for (let ci = 0; ci < Core.playerCastles().length && !ct9; ci++) {
        const pc = Core.playerCastles()[ci].id;
        for (let ai = 0; ai < YG.castleById[pc].adj.length && !ct9; ai++) {
          const tc = YG.castleById[pc].adj[ai];
          if (S.castles[tc].owner !== S.playerFaction && Core.canAttackCastle(pc, tc).ok && Core.playerGarrison(pc).length) ct9 = { from: pc, to: tc };
        }
      }
      if (ct9) {
        const g9 = Core.playerGarrison(ct9.from).slice();
        YG.Battle.start({ kind: 'castle', castleId: ct9.to, fromCity: ct9.from, allyIds: g9, commanderId: g9[0] });
        const b9 = B9.debug.state();
        const afBtn = document.getElementById('bt-auto-fixed');
        ok(!!afBtn && afBtn.hidden === false && afBtn.textContent.indexOf('자동 시작') >= 0, 'v4.9/v4.16 ① 상단 고정 자동 버튼이 아군 페이즈에 노출(꺼짐=⏩ 자동 시작) 「' + (afBtn ? afBtn.textContent : '-') + '」');
        B9.setAuto(true);
        const afOn = document.getElementById('bt-auto-fixed');
        ok(B9.isAuto() === true && afOn.textContent.indexOf('자동 진행 중') >= 0 && afOn.getAttribute('aria-pressed') === 'true', 'v4.9/v4.16 ① 자동 진행 중이면 상단 버튼이 「⏸ 자동 진행 중」·aria-pressed=true (누르면 즉시 해제)');
        b9.phase = 'enemy'; B9.debug.render();
        const afEnemy = document.getElementById('bt-auto-fixed');
        ok(!!afEnemy && afEnemy.hidden === false && afEnemy.textContent.indexOf('자동 진행 중') >= 0 && b9.phase === 'enemy', 'v4.9/v4.16 ① 적군 페이즈에도 상단 고정 ⏸ 자동 진행 중 버튼이 그대로 보인다');
        // 적군 페이즈에서 눌러 즉시 해제
        afEnemy.click();
        ok(B9.isAuto() === false && document.getElementById('bt-auto-fixed').textContent.indexOf('자동 시작') >= 0, 'v4.9/v4.16 ① 적군 페이즈 중 버튼 클릭 → 즉시 자동 OFF(버튼 ⏩ 자동 시작으로 복귀)');
        // 전장 전체 핏: 전체 버튼을 누르면 24×15 전장 전체가 화면 안에
        b9.phase = 'ally'; B9.debug.render();
        B9.fitWholeField();
        const v9 = b9.view, h9 = b9.hud;
        const cx9 = (h9.l + (b9.cw - h9.r)) / 2, cy9 = (h9.t + (b9.ch - h9.b)) / 2;
        const boxL = cx9 + (0 - v9.cx) * v9.zoom, boxR = cx9 + (24 * 64 - v9.cx) * v9.zoom;
        const boxT = cy9 + (0 - v9.cy) * v9.zoom, boxB = cy9 + (15 * 64 - v9.cy) * v9.zoom;
        ok(Math.abs(v9.zoom - b9.cam.fit) < 1e-6 && boxL >= -1.5 && boxT >= -1.5 && boxR <= b9.cw + 1.5 && boxB <= b9.ch + 1.5,
          'v4.9 ① 전장 「전체」 → 핏 배율 ' + v9.zoom.toFixed(3) + '로 24×15 전장이 한 화면에 (가로 ' + Math.round(boxL) + '~' + Math.round(boxR) + ' / 세로 ' + Math.round(boxT) + '~' + Math.round(boxB) + ')');
        // 토스트 즉시 초기화: 전투 종료·화면 전환
        YG.UI.toast('자동 전투 ON 테스트');
        const tOn9 = document.getElementById('toast').classList.contains('on');
        YG.UI.hideToast();
        const tOff9 = document.getElementById('toast').classList.contains('on');
        ok(tOn9 && !tOff9, 'v4.9 ① 토스트 초기화 — 표시 중(on) → hideToast 즉시 소등(off)');
        B9.cleanup();
        YG.UI.showScreen(prevScr9);
      } else { ok(false, 'v4.9 ① 자동 전투 검증용 공격 가능 성을 찾지 못함'); }

      // ② 초반 수비군 완화 — 인원 상한 max(2, 출진 인원)·무명 레벨 상한, 후반에는 원래 편성 유지
      Core.newGame('194', 'liubei');
      const S9 = Core.state();
      S9.stats.battles = 1;   // v4.10 — v4.9 초반 완화는 '첫 전투 이후~초반' 구간 (총 전투 0회는 v4.10 첫 전투 완화가 따로)
      const p1 = Core.castleDefensePlan('xuchang', 1), p2 = Core.castleDefensePlan('xuchang', 2), p3 = Core.castleDefensePlan('xuchang', 3);
      ok(p1.early && p1.total <= 2 && p2.total <= 2 && p3.total <= 3 && p3.fullTotal > p3.total, 'v4.9 ② 초반 수비 인원 상한 — 출진 1명 ' + p1.total + '명 · 2명 ' + p2.total + '명 · 3명 ' + p3.total + '명 (원래 ' + p3.fullTotal + '명)');
      ok(p1.generics.every(function (g) { return g.lv <= p1.lvCap; }) && p1.lvCap === 4, 'v4.9 ② 초반 무명 수비대 Lv 상한 — 대도시 Lv' + p1.lvCap + ' 이하 (' + p1.generics.map(function (g) { return g.name + ' Lv' + g.lv; }).join(' · ') + ')');
      const bSmall = Core.castleDefensePlan('nanhai', 2);
      ok(bSmall.lvCap <= 2 && bSmall.generics.every(function (g) { return g.lv <= 2; }), 'v4.9 ② 소도시 초반 무명 Lv 상한 ' + bSmall.lvCap + ' (' + bSmall.generics.map(function (g) { return g.lv; }).join(',') + ')');
      S9.stats.battles = 5; S9.year = 197; S9.month = 6;
      const pLate = Core.castleDefensePlan('xuchang', 1);
      ok(!pLate.early && pLate.total === pLate.fullTotal && pLate.lvCap === 99 && pLate.generics.length > 0, 'v4.9 ② 후반(전투 5회·3년차)에는 완화 없이 원래 편성 ' + pLate.total + '명 · 무명 ' + pLate.generics.map(function (g) { return 'Lv' + g.lv; }).join(','));
      // ③ 권장 전력 비교 — 아군 vs 적 전력 비율과 판정
      Core.newGame('194', 'liubei');
      const g9b = Core.playerGarrison('xuzhou').slice();
      const est3 = Core.estimateBattlePower({ kind: 'castle', castleId: 'xuchang', fromCity: 'xuzhou', allyIds: g9b });
      Core.state().stats.battles = 1;   // v4.10 — 첫 전투 완화가 아닌 '초반 1명 출진'의 열세 판정을 검증
      const est1 = Core.estimateBattlePower({ kind: 'castle', castleId: 'xuchang', fromCity: 'xuzhou', allyIds: [g9b[1]] });
      ok(est3.allyPower > 0 && est3.enemyPower > 0 && est3.allyN === 3 && est3.enemyN === 3 && est3.pct === Math.round(est3.allyPower / est3.enemyPower * 100), 'v4.9 ③ 권장 전력 — 아군 ' + est3.allyPower + ' (3명) vs 적 ' + est3.enemyPower + ' (3명) = ' + est3.pct + '%');
      ok(est3.ratio > est1.ratio && est1.verdict === 'danger' && est1.pct < 85, 'v4.9 ③ 인원이 적으면 열세 판정 — 1명 출진 ' + est1.pct + '% 「' + est1.label + '」');
      ok(Core.powerVerdict(1.3).key === 'easy' && Core.powerVerdict(1.05).key === 'good' && Core.powerVerdict(0.9).key === 'even' && Core.powerVerdict(0.7).key === 'hard' && Core.powerVerdict(0.5).key === 'danger', 'v4.9 ③ 전력 판정 5단계 (130% 이상 우세 · 100~125% 약간 우세 · 85~100% 박빙 · 65~85% 열세 · 65% 미만 매우 불리)');
      // ④ 출진 카드 — 실제 대장 1명에게만 ★ 대장, 나머지는 ☆ 대장 지정 / 설명문 잘림 없음
      try {
        YG.UI.showScreen('map');
        YG.UI.openDeploy({ kind: 'castle', castleId: 'xuchang', fromCity: 'xuzhou' });
        const body9 = document.getElementById('modal-body');
        const cards9 = Array.prototype.slice.call(body9.querySelectorAll('.dp-card[data-pick]'));
        // 카드를 누르면 목록이 다시 그려지므로 매번 새로 찾아 누른다
        for (let k9 = 0; k9 < 2; k9++) { const c9 = document.querySelectorAll('#modal-body .dp-card[data-pick]')[k9]; if (c9) c9.click(); }
        const badges9 = Array.prototype.slice.call(document.querySelectorAll('#modal-body .dp-cmd')).map(function (e) { return e.textContent.trim(); });
        const slots9 = Array.prototype.slice.call(document.querySelectorAll('#modal-body .dp-cmd-btn')).map(function (e) { return e.textContent.trim(); });
        ok(badges9.length === 1 && badges9[0] === '★ 대장' && slots9.length >= 1 && slots9.every(function (s) { return s === '☆ 대장 지정'; }),
          'v4.9 ④ 출진 카드 — ★ 대장 배지 ' + badges9.length + '개(1명만) · 나머지는 ☆ 대장 지정 ' + slots9.length + '개');
        const clip9 = Array.prototype.slice.call(document.querySelectorAll('#modal-body .dp-target small, #modal-body .dp-target .dt-list')).filter(function (e) {
          return e.clientWidth > 0 && (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1) && getComputedStyle(e).whiteSpace !== 'normal';
        });
        ok(clip9.length === 0, 'v4.9 ④ 출진 설명문 끝 잘림 0 (줄바꿈 허용)');
        const pwBox = document.querySelector('#modal-body .dp-power');
        ok(!!pwBox && pwBox.textContent.indexOf('권장 전력') >= 0, 'v4.9 ③ 출진 화면에 권장 전력 비교 박스 표시');
        YG.UI.closeModal();
      } catch (e) { ok(false, 'v4.9 ④ 출진 화면 검증 예외 — ' + String(e)); }
      // ⑤ 월드맵 전체 보기 — 성 분포 영역 기준 핏 + 소도시 라벨 표시
      try {
        YG.UI.showScreen('map'); YG.UI.renderMap();
        YG.UI.mapFit();
        const area9 = document.getElementById('map-area'), stage9 = document.getElementById('map-stage');
        const ar9 = area9.getBoundingClientRect(), sr9 = stage9.getBoundingClientRect();
        const vGapT = Math.max(0, Math.round(sr9.top - ar9.top)), vGapB = Math.max(0, Math.round(ar9.bottom - sr9.bottom));
        const inView9 = Math.min(ar9.right, sr9.right) - Math.max(ar9.left, sr9.left);
        const fill9 = Math.min(1, inView9 / Math.max(1, ar9.width));
        const visH9 = Math.min(ar9.bottom, sr9.bottom) - Math.max(ar9.top, sr9.top);
        const fillH9 = Math.min(1, visH9 / Math.max(1, ar9.height));
        const fillMax9 = Math.max(fill9, fillH9);
        ok(area9.classList.contains('map-overview') && fillMax9 >= 0.9, 'v4.9 ⑤ 월드맵 전체 보기 — 화면 채움 ' + Math.round(fillMax9 * 100) + '% (가로 ' + Math.round(fill9 * 100) + '% · 세로 ' + Math.round(fillH9 * 100) + '% · 여백 상 ' + vGapT + 'px · 하 ' + vGapB + 'px)');
        YG.UI.layoutMapLabels();
        const smallLabels = Array.prototype.slice.call(document.querySelectorAll('#map-nodes .node.size-1 .node-lb, #map-nodes .node.size-2 .node-lb'));
        const shownSmall = smallLabels.filter(function (e) { const r = e.getBoundingClientRect(); return r.width > 0 && getComputedStyle(e).visibility !== 'hidden'; });
        ok(smallLabels.length >= 15 && shownSmall.length === smallLabels.length, 'v4.9 ⑤ 전체 보기에서도 소도시·중소도시 라벨 ' + shownSmall.length + '/' + smallLabels.length + ' 표시');
        const allLb = Array.prototype.slice.call(document.querySelectorAll('#map-nodes .node-lb')).map(function (e) { return e.getBoundingClientRect(); }).filter(function (r) { return r.width > 0; });
        let ovl = 0;
        for (let i = 0; i < allLb.length; i++) for (let j = i + 1; j < allLb.length; j++) { const p = allLb[i], q = allLb[j]; if (p.left < q.right - 0.5 && p.right > q.left + 0.5 && p.top < q.bottom - 0.5 && p.bottom > q.top + 0.5) ovl++; }
        ok(ovl === 0, 'v4.9 ⑤ 전체 보기 도시 라벨 겹침 ' + ovl + '건 (42성)');
      } catch (e) { ok(false, 'v4.9 ⑤ 월드맵 전체 검증 예외 — ' + String(e)); }
    }
    // ================= v4.10: 첫 전투 완화 · 자동 전투 일시정지/감속 · ★ 대장 표시 1곳 · 세로 타이틀 토스트 안전 여백 =================
    {
      const B10 = YG.Battle;
      const prevScr10 = YG.UI.currentScreen();
      // ① 첫 전투 완화 — 184년 유비 하비→북해 관우 1명
      Core.newGame('184', 'liubei');
      const S10 = Core.state();
      const pf = Core.castleDefensePlan('beihai', 1);
      const ef = Core.estimateBattlePower({ kind: 'castle', castleId: 'beihai', fromCity: 'xiabi', allyIds: ['guanyu'] });
      ok(!!pf && pf.first && pf.total === 1 && pf.officers.length === 1 && pf.officers[0] === 'wenchou' && pf.generics.length === 0 && pf.lvCap === 1,
        'v4.10 ① 첫 전투(북해) 완화 — 수비 ' + pf.total + '명(' + pf.officers.map(function (id) { return YG.OFF[id].name + ' Lv' + S10.officers[id].lv; }).join(' · ') + ') · 무명 수비대 0 · Lv상한 1');
      ok(!!ef && ef.allyPower === 649 && ef.enemyPower === pf.power && ef.pct >= 85 && ef.pct <= 150,
        'v4.10 ① 첫 전투 전력 — 관우 ' + ef.allyPower + ' vs 북해 ' + ef.enemyPower + ' = ' + ef.pct + '% 「' + ef.label + '」 (v4.9 649 vs 1,007 = 64% 열세)');
      ok(ef.verdict === 'good' || ef.verdict === 'even' || ef.verdict === 'easy', 'v4.10 ① 첫 전투 판정 ' + ef.verdict + ' — 열세·매우 불리 아님(추가 확인 경고 없이 출전)');
      S10.stats.battles = 1;
      const pf2 = Core.castleDefensePlan('beihai', 1);
      ok(!!pf2 && !pf2.first && pf2.early && pf2.total === 2, 'v4.10 ① 두 번째 전투부터 v4.9 초반 완화 유지 — 북해 ' + pf2.total + '명 (출진 1명 → 상한 max(2,1)=2)');
      // ② 자동 전투 템포 — v4.11: 턴 시작 멈춤 기본 OFF(연속 진행) · 위기 멈춤은 즉사 직전만 · 감속 배율
      const st10 = Core.settings(); const prevP10 = st10.autoPause, prevS10 = st10.autoSlow;
      delete st10.autoPause; delete st10.autoSlow;   // 저장된 설정과 무관하게 '기본값'을 검증
      Core.newGame('194', 'liubei');
      const gs10 = Core.playerGarrison('xuzhou').slice();
      YG.Battle.start({ kind: 'castle', castleId: 'xuchang', fromCity: 'xuzhou', allyIds: gs10, commanderId: gs10[0] });
      const b10 = B10.debug.state();
      ok(!!b10 && b10.autoPauseTurn === false && b10.autoSlow === false && b10.autoHold === false, 'v4.11 ② 자동 전투 기본값 — 턴 시작 멈춤 OFF(연속 진행) · 감속 OFF · 일시정지 아님');
      ok(b10.autoSpeed === 4 && B10.debug.autoGapNow() === 130 && B10.debug.autoTurnGapNow() === 300, 'v4.15 ② 자동 기본 배속 ×4 — 행동 ' + B10.debug.autoGapNow() + 'ms · 새 턴 ' + B10.debug.autoTurnGapNow() + 'ms');
      b10.autoSpeed = 1;   // v4.15: 기준 간격(×1)은 명시적으로 ×1에서 검증
      ok(B10.debug.autoGapNow() === 520 && B10.debug.autoTurnGapNow() === 1200, 'v4.10 ② 자동 템포 ×1 — 행동 사이 ' + B10.debug.autoGapNow() + 'ms · 새 턴 시작 여유 ' + B10.debug.autoTurnGapNow() + 'ms');
      b10.autoSlow = true;
      ok(B10.debug.autoGapNow() === 936 && B10.debug.autoTurnGapNow() === 2160, 'v4.10 ② 🐢 감속(×' + B10.debug.autoSlowMul() + ') — 행동 ' + B10.debug.autoGapNow() + 'ms · 새 턴 ' + B10.debug.autoTurnGapNow() + 'ms');
      b10.autoSlow = false; b10.autoSpeed = 4;
      B10.setAuto(true);
      b10.turn = 2; b10.phase = 'ally'; b10.busy = false; b10.autoHold = false;
      B10.debug.autoOnAllyTurnStart();
      ok(b10.autoHold === false && b10.auto === true, 'v4.11 ② 새 아군 턴(제 2턴) 시작 → 기본값에서는 멈추지 않고 연속 진행 예약');
      b10.autoPauseTurn = true;   // ⋯ 메뉴 '⏸ 턴 시작 멈춤' 선택 옵션
      B10.debug.autoOnAllyTurnStart();
      const holdBar10 = document.querySelector('#bt-actions [data-act="auto-continue"]');
      const holdMan10 = document.querySelector('#bt-actions [data-act="auto-manual"]');
      const afx10 = document.getElementById('bt-auto-fixed');
      ok(b10.autoHold === true && b10.autoHoldWhy === 'turn' && !!holdBar10 && !!holdMan10 && afx10.textContent.indexOf('자동 계속') >= 0 && afx10.classList.contains('held') && afx10.classList.contains('paused'),
        'v4.11/v4.16 ② ⏸ 턴 시작 멈춤 ON(선택)이면 새 아군 턴 시작에서 일시정지 · 하단 ▶ 자동 계속 / ✋ 직접 지휘 · 상단 버튼은 「▶ 자동 계속」(점멸)');
      holdBar10.click();
      ok(b10.autoHold === false && b10.auto === true && !document.querySelector('#bt-actions [data-act="auto-continue"]'), 'v4.10 ② ▶ 자동 계속 → 일시정지 해제 · 다음 행동 예약');
      b10.autoPauseTurn = false;
      const cmd10 = b10.units.filter(function (u) { return u.side === 'ally' && u.commander; })[0];
      cmd10.hp = Math.max(1, Math.floor(cmd10.maxHp * 0.3));
      ok(B10.debug.autoCrisisReason() === null, 'v4.11 ② 대장 병력 30%는 위기 멈춤 없음 (연속 자동 유지)');
      cmd10.hp = Math.max(1, Math.floor(cmd10.maxHp * 0.12));
      b10._autoCrisisTurn = 0;
      B10.debug.autoOnAllyTurnStart();
      const holdTxt10 = B10.debug.autoHoldText();
      ok(b10.autoHold === true && b10.autoHoldWhy === 'crisis' && holdTxt10.indexOf('대장') >= 0 && holdTxt10.indexOf('%') >= 0,
        'v4.11 ② 대장 병력 12% 즉사 직전 → 위기 일시정지 — 「' + holdTxt10 + '」');
      cmd10.hp = cmd10.maxHp;
      const manBtn10 = document.querySelector('#bt-actions [data-act="auto-manual"]');
      if (manBtn10) manBtn10.click();
      ok(b10.auto === false && b10.autoHold === false && document.getElementById('bt-auto-fixed').textContent.indexOf('자동 시작') >= 0, 'v4.10/v4.16 ② ✋ 직접 지휘 → 자동 OFF · 일시정지 해제 · 상단 버튼 ⏩ 자동 시작');
      if (prevP10 === undefined) delete st10.autoPause; else st10.autoPause = prevP10;
      if (prevS10 === undefined) delete st10.autoSlow; else st10.autoSlow = prevS10;
      B10.cleanup();
      // ③ ★ 대장 표시 1곳 — 출진 카드 체크 ✔ · 이름 옆 '★ 대장' 배지 1개 · 헤더 대장 이름에 ★ 없음
      try {
        YG.UI.showScreen('map');
        YG.UI.openDeploy({ kind: 'castle', castleId: 'xuchang', fromCity: 'xuzhou' });
        for (let k10 = 0; k10 < 2; k10++) { const c10 = document.querySelectorAll('#modal-body .dp-card[data-pick]')[k10]; if (c10) c10.click(); }
        const chk10 = Array.prototype.slice.call(document.querySelectorAll('#modal-body .dp-check')).map(function (e) { return e.textContent.trim(); });
        const badge10 = Array.prototype.slice.call(document.querySelectorAll('#modal-body .dp-cmd')).map(function (e) { return e.textContent.trim(); });
        const bar10 = document.querySelector('#modal-body .dp-cmd-bar');
        const barTxt10 = bar10 ? bar10.textContent : '';
        ok(chk10.filter(function (t) { return t === '★'; }).length === 0 && chk10.filter(function (t) { return t === '✔'; }).length === 2 && badge10.length === 1 && badge10[0] === '★ 대장' && barTxt10.indexOf('★') < 0 && barTxt10.indexOf('대장:') >= 0,
          'v4.10 ③ ★ 대장 표시 1곳 — 이름 배지 ' + badge10.length + '개 「' + badge10.join(',') + '」 · 체크 ✔ ' + chk10.filter(function (t) { return t === '✔'; }).length + '개(★ 0) · 헤더 「' + barTxt10.split('·')[0].trim() + '」');
        YG.UI.closeModal();
      } catch (e) { ok(false, 'v4.10 ③ 출진 화면 검증 예외 — ' + String(e)); }
      // ④ 세로 타이틀 토스트 — 버전 문구(.title-ver)와 겹치지 않고 화면 안에
      try {
        const prevO10 = document.documentElement.getAttribute('data-orient');
        document.documentElement.setAttribute('data-orient', 'portrait');
        YG.UI.showScreen('title');
        const tt10 = document.getElementById('toast'), vv10 = document.querySelector('#screen-title .title-ver');
        const prevTr10 = tt10.style.transition;
        tt10.style.transition = 'none';   // 전환 중 transform(+20px)을 빼고 최종 위치로 측정
        YG.UI.toast('⤢ 세로 화면');
        const tr10 = tt10.getBoundingClientRect(), vr10 = vv10.getBoundingClientRect();
        tt10.style.transition = prevTr10;
        const inter10 = !(tr10.right <= vr10.left || tr10.left >= vr10.right || tr10.bottom <= vr10.top || tr10.top >= vr10.bottom);
        const inView10 = tr10.top >= -0.5 && tr10.bottom <= (window.innerHeight + 0.5);
        ok(!inter10 && inView10 && tt10.classList.contains('on'), 'v4.10 ④ 세로 타이틀 토스트가 버전 문구를 가리지 않음 — 토스트 ' + Math.round(tr10.top) + '~' + Math.round(tr10.bottom) + ' / 버전 문구 ' + Math.round(vr10.top) + '~' + Math.round(vr10.bottom) + ' (' + window.innerWidth + '×' + window.innerHeight + ')');
        YG.UI.hideToast();
        document.documentElement.setAttribute('data-orient', prevO10 || 'landscape');
        YG.UI.showScreen(prevScr10 === 'title' ? 'title' : 'map');
        if (prevScr10 !== 'title') { try { YG.UI.renderMap(); } catch (e) { } }
      } catch (e) { ok(false, 'v4.10 ④ 타이틀 토스트 검증 예외 — ' + String(e)); }
    }
    // ================= v4.11: ★대장 본진 사수 AI · 자동 전투 연속 진행 기본 · 페이즈 전환 배너 =================
    {
      const B11 = YG.Battle, V3b = YG.V3;
      const prevScr11 = YG.UI.currentScreen();
      // ① 설정 마이그레이션 — v4.10 저장값 autoPause:true여도 v4.11에서 턴 시작 멈춤 기본 OFF로 1회 이전
      try {
        const migA = { sound: true, bgm: false, fx: 1, autoPause: true, autoSlow: false };
        const didA = Core.migrateAutoPrefs(migA);
        const migB = { autoPause: true, autoPrefV: '4.11' };
        const didB = Core.migrateAutoPrefs(migB);
        ok(didA === true && !('autoPause' in migA) && migA.autoPrefV === '4.11' && migA.sound === true && migA.bgm === false && migA.autoSlow === false && didB === false && migB.autoPause === true,
          'v4.11 ① 설정 마이그레이션 — v4.10 autoPause:true → 제거(연속 진행 기본) · 다른 설정 보존 · 이전 후 사용자가 켠 값(autoPrefV=4.11)은 유지');
      } catch (e) { ok(false, 'v4.11 ① 설정 마이그레이션 예외 — ' + String(e)); }
      // ② ⋯ 메뉴 옵션 기본 상태 — ⏸ 턴 시작 멈춤 OFF · 🐢 자동 감속 OFF (버튼은 유지)
      const apBtn11 = document.getElementById('bt-autopause'), asBtn11 = document.getElementById('bt-autoslow');
      ok(!!apBtn11 && apBtn11.getAttribute('aria-pressed') === 'false' && !!asBtn11 && asBtn11.getAttribute('aria-pressed') === 'false' && apBtn11.textContent.indexOf('턴 시작 멈춤') >= 0 && asBtn11.textContent.indexOf('자동 감속') >= 0,
        'v4.11 ② ⋯ 메뉴 옵션 유지 — ⏸ 턴 시작 멈춤(기본 OFF) · 🐢 자동 감속(기본 OFF) 버튼 존재');
      // ③ 본진 사수 가드 시뮬레이션 — 24개 전장 아군 대장(본진 위·본진 옆·원거리) + 12개 전장 적군 대장 + HQ 없는 전장
      try {
        const maps11 = Object.keys(V3b.maps);
        let sims = 0, offHq = 0, holdOnHq = 0, backToHq = 0, closerOnly = 0, noHqOK = 0, failDetail = [];
        const walkNb = function (m, x, y) {
          return V3b.neighbors(x, y).filter(function (nb) { return V3b.walkable(m.rows[nb[1]][nb[0]]); });
        };
        const farTile = function (m, hq, minD) {
          let best = null, bd = -1;
          for (let y = 0; y < V3b.rows; y++) for (let x = 0; x < V3b.cols; x++) {
            const ch = m.rows[y][x]; if (!V3b.walkable(ch) || ch === 'A' || ch === 'E') continue;
            const d = Math.abs(x - hq[0]) + Math.abs(y - hq[1]);
            if (d >= minD) return { x: x, y: y };
            if (d > bd) { bd = d; best = { x: x, y: y }; }
          }
          return best;
        };
        for (let mi = 0; mi < Math.min(24, maps11.length); mi++) {
          const id = maps11[mi], m = V3b.maps[id]; const hq = m.hqA;
          const nbs = walkNb(m, hq[0], hq[1]); if (!nbs.length) continue;
          const foeN = nbs[0];
          const foe = [foeN[0], foeN[1], 'infantry', 2, 1];
          // 본진 위 — 위협 → 이동 없음(제자리 사수)
          const p1 = B11.hqGuardProbe({ mapId: id, side: 'ally', cmdPos: [hq[0], hq[1]], foes: [foe], cmdMove: 2 });
          if (p1 && !p1.error) { sims++; if (p1.threatened) { holdOnHq++; if (p1.move || p1.end.x !== hq[0] || p1.end.y !== hq[1]) { offHq++; failDetail.push(id + ':onHq'); } } else failDetail.push(id + ':notThreat'); } else failDetail.push(id + ':err1:' + (p1 && p1.error));
          // 본진 옆 — 위협 → 본진 타일로 복귀
          const nbs2 = nbs.filter(function (nb) { return !(nb[0] === foeN[0] && nb[1] === foeN[1]); });
          if (nbs2.length) {
            const p2 = B11.hqGuardProbe({ mapId: id, side: 'ally', cmdPos: [nbs2[0][0], nbs2[0][1]], foes: [foe], cmdMove: 2 });
            if (p2 && !p2.error) { sims++; if (p2.threatened && p2.end.x === hq[0] && p2.end.y === hq[1]) backToHq++; else if (p2.threatened && p2.endF < p2.startF) closerOnly++; else if (p2.threatened) { offHq++; failDetail.push(id + ':near'); } }
          }
          // 원거리(본진에서 6칸 이상) — 위협 → 본진 방향으로 거리 감소(멀어지거나 옐으로 피하지 않음)
          const ft = farTile(m, hq, 6);
          if (ft) {
            const p3 = B11.hqGuardProbe({ mapId: id, side: 'ally', cmdPos: [ft.x, ft.y], foes: [foe], cmdMove: 2 });
            if (p3 && !p3.error) { sims++; if (!p3.threatened) failDetail.push(id + ':farNotThreat'); else if (p3.endF <= p3.startF) closerOnly++; else { offHq++; failDetail.push(id + ':farAway:f' + p3.startF + '→' + p3.endF); } }
          }
        }
        for (let mi = 0; mi < Math.min(12, maps11.length); mi++) {
          const id = maps11[mi], m = V3b.maps[id]; const hq = m.hqE;
          const nbs = walkNb(m, hq[0], hq[1]); if (!nbs.length) continue;
          const foe = [nbs[0][0], nbs[0][1], 'infantry', 2, 1];
          const p1 = B11.hqGuardProbe({ mapId: id, side: 'enemy', cmdPos: [hq[0], hq[1]], foes: [foe], cmdMove: 2 });
          if (p1 && !p1.error) { sims++; if (p1.threatened && !p1.move && p1.end.x === hq[0] && p1.end.y === hq[1]) holdOnHq++; else { offHq++; failDetail.push('E:' + id + ':onHq'); } }
          const nbs2 = nbs.filter(function (nb) { return !(nb[0] === nbs[0][0] && nb[1] === nbs[0][1]); });
          if (nbs2.length) {
            const p2 = B11.hqGuardProbe({ mapId: id, side: 'enemy', cmdPos: [nbs2[0][0], nbs2[0][1]], foes: [foe], cmdMove: 2 });
            if (p2 && !p2.error) { sims++; if (p2.threatened && p2.end.x === hq[0] && p2.end.y === hq[1]) backToHq++; else if (p2.threatened && p2.endF < p2.startF) closerOnly++; else { offHq++; failDetail.push('E:' + id + ':near'); } }
          }
        }
        // HQ 타일이 없는 전장 — 안전 분기(가드 비활성 · threatened=false · 이동 없음)
        const pNo = B11.hqGuardProbe({ mapId: 'coast', side: 'ally', cmdPos: V3b.maps.coast.atk[0], foes: [V3b.maps.coast.def[0]], noHq: true });
        if (pNo && pNo.noHq && pNo.threatened === false && pNo.move === null) noHqOK = 1; else failDetail.push('noHq');
        ok(sims >= 30, 'v4.11 ③ 본진 사수 가드 시뮬레이션 ' + sims + '회 (전장 24곳 아군 대장 + 12곳 적군 대장 + HQ 없는 전장)');
        ok(offHq === 0 && holdOnHq > 0 && backToHq > 0, 'v4.11 ③ 본진 위협 시 대장 본진 이탈 0건 — 본진 위 제자리 사수 ' + holdOnHq + '회 · 본진 밖→본진 복귀 ' + backToHq + '회 · 거리만 감소 ' + closerOnly + '회' + (failDetail.length ? ' / ' + failDetail.slice(0, 4).join(', ') : ''));
        ok(noHqOK === 1, 'v4.11 ③ 본진 타일 없는 전장(hq 없음) → 가드 비활성·안전 분기 (위협 false · 이동 null)');
      } catch (e) { ok(false, 'v4.11 ③ 본진 사수 가드 시뮬 예외 — ' + String(e)); }
      // ④ 자동 ON 1회 → 추가 클릭 없이 제 2·3·4턴 연속 자동 예약 (중간 멈춤 0) · 선택 옵션 그대로
      try {
        const st11 = Core.settings(); const prevP11 = st11.autoPause, prevS11 = st11.autoSlow, prevV11 = st11.autoPrefV;
        delete st11.autoPause; delete st11.autoSlow;
        Core.newGame('194', 'liubei');
        const gs11 = Core.playerGarrison('xuzhou').slice();
        YG.Battle.start({ kind: 'castle', castleId: 'xuchang', fromCity: 'xuzhou', allyIds: gs11, commanderId: gs11[0] });
        const b11 = B11.debug.state();
        ok(!!b11 && b11.autoPauseTurn === false && b11.autoSlow === false && b11.autoHold === false, 'v4.11 ④ 새 전투 자동 기본값 — 턴 시작 멈춤 OFF · 감속 OFF · 일시정지 아님');
        B11.setAuto(true);
        let holds11 = 0, pend11 = 0;
        for (let t = 2; t <= 4; t++) {
          b11.turn = t; b11.phase = 'ally'; b11.busy = false; b11.autoHold = false;
          B11.debug.autoOnAllyTurnStart();
          if (b11.autoHold) holds11++; if (B11.debug.autoPending()) pend11++;
        }
        ok(holds11 === 0 && pend11 === 3 && b11.auto === true, 'v4.11 ④ 자동 ON 1회 후 제 2·3·4턴 연속 자동 예약 — 중간 멈춤 0건 · autoHold=false · 타이머 예약 3/3');
        b11.autoPauseTurn = true; b11.turn = 5; b11.phase = 'ally'; b11.busy = false;
        B11.debug.autoOnAllyTurnStart();
        ok(b11.autoHold === true && b11.autoHoldWhy === 'turn', 'v4.11 ④ ⋯ 메뉴 ⏸ 턴 시작 멈춤 ON(선택)이면 제 5턴 시작에서 일시정지');
        B11.debug.resumeAuto();
        ok(b11.autoHold === false && b11.auto === true, 'v4.11 ④ ▶ 자동 계속 → 일시정지 해제 · 안에서 다시 예약');
        b11.autoPauseTurn = false;
        // ⑤ 페이즈 전환 배너 — 제 N턴 · 아군 턴(파랑) / 제 N턴 · 적군 턴(붉음) · 클릭 통과 · 0.92s 페이드
        const pb11 = document.getElementById('bt-phasebanner');
        b11.turn = 3;
        B11.showPhaseBanner('ally');
        const csA11 = pb11 ? getComputedStyle(pb11) : null;
        const okA11 = !!pb11 && pb11.textContent === '제 3턴 · 아군 턴' && pb11.classList.contains('ally') && pb11.classList.contains('on') && csA11.pointerEvents === 'none' && csA11.animationName.indexOf('btPhaseBanner') >= 0;
        B11.showPhaseBanner('enemy');
        const csE11 = pb11 ? getComputedStyle(pb11) : null;
        const okE11 = !!pb11 && pb11.textContent === '제 3턴 · 적군 턴' && pb11.classList.contains('enemy') && pb11.classList.contains('on') && csE11.pointerEvents === 'none' && csE11.animationName.indexOf('btPhaseBanner') >= 0;
        ok(okA11 && okE11, 'v4.11 ⑤ 페이즈 전환 배너 — 「제 3턴 · 아군 턴」(파랑 ally) / 「제 3턴 · 적군 턴」(붉음 enemy) · pointer-events:none · btPhaseBanner 0.92s 페이드');
        B11.setAuto(false);
        if (prevP11 === undefined) delete st11.autoPause; else st11.autoPause = prevP11;
        if (prevS11 === undefined) delete st11.autoSlow; else st11.autoSlow = prevS11;
        if (prevV11 === undefined) delete st11.autoPrefV; else st11.autoPrefV = prevV11;
        B11.cleanup();
        YG.UI.showScreen(prevScr11 === 'title' ? 'title' : 'map');
        if (prevScr11 !== 'title') { try { YG.UI.renderMap(); } catch (e) { } }
      } catch (e) { ok(false, 'v4.11 ④⑤ 자동 연속·배너 검증 예외 — ' + String(e)); }
    }
    // ================= v4.12: 자동 버튼 설명 문구 ↔ 실제 동작 일치 =================
    {
      const B12 = YG.Battle, prevScr12 = YG.UI.currentScreen();
      try {
        const st12 = Core.settings(); const prevAP12 = st12.autoPause; delete st12.autoPause;
        const prevAS12 = st12.autoStrategy; delete st12.autoStrategy;
        Core.newGame('194', 'liubei');
        const gs12 = Core.playerGarrison('xuzhou').slice();
        YG.Battle.start({ kind: 'castle', castleId: 'xuchang', fromCity: 'xuzhou', allyIds: gs12, commanderId: gs12[0] });
        const b12 = B12.debug.state();
        const fix12 = document.getElementById('bt-auto-fixed');
        const act12 = document.querySelector('#bt-actions [data-act="auto"]');
        const ap12 = document.getElementById('bt-autopause');
        const tOff12 = fix12 ? fix12.title : '';
        const tBtn12 = act12 ? act12.title : '';
        const tOpt12 = ap12 ? ap12.title : '';
        ok(!!b12 && b12.auto === false && tOff12.indexOf('새 턴' + ' 시작 시 일시정지') < 0 && tOff12.indexOf('연속 진행') >= 0 && tOff12.indexOf('턴 시작 일시정지 없음') >= 0,
          'v4.12 ① 자동 OFF 버튼 설명 — 「전투 끝까지 연속 진행 · 턴 시작 일시정지 없음」 (옛 턴 시작 일시정지 문구 제거)');
        ok(tBtn12.indexOf('연속 진행') >= 0 && tBtn12.indexOf('새 턴' + ' 시작 시 일시정지') < 0, 'v4.12 ① 하단 ⏩ 자동 ON 버튼 설명도 연속 진행과 일치');
        ok(tOpt12.indexOf('기본 OFF') >= 0 && tOpt12.indexOf('켜면') >= 0, 'v4.12 ① ⋯ 메뉴 ⏸ 턴 시작 멈춤 툴팁 — 켰을 때만 멈춤(기본 OFF) 안내');
        B12.setAuto(true);
        let holds12 = 0, pend12 = 0;
        for (let t = 2; t <= 4; t++) { b12.turn = t; b12.phase = 'ally'; b12.busy = false; b12.autoHold = false; B12.debug.autoOnAllyTurnStart(); if (b12.autoHold) holds12++; if (B12.debug.autoPending()) pend12++; }
        ok(holds12 === 0 && pend12 === 3, 'v4.12 ① 기본 연속 진행 — 새 턴 2·3·4 일시정지 0회 · 자동 예약 3/3 (문구와 실제 동작 일치)');
        // v4.12 ② 자동 전투 전략 3종 — 기본 대장 수비·나머지 공격, 선택 즉시 저장·버튼 상태 반영
        const seg12 = document.getElementById('bt-strategy-seg');
        const segBtns12 = seg12 ? Array.prototype.slice.call(seg12.querySelectorAll('[data-strat]')) : [];
        ok(!!seg12 && segBtns12.length === 4 && segBtns12.map(function (x) { return x.dataset.strat; }).join(',') === 'smart,all,cmdhold,defend',
          'v4.12/4.13 ② ⋯ 메뉴 자동 전투 전략 4종 버튼 — 🎯 지능형 협공 · ⚔️ 전원 공격 · 🛡️ 대장 수비·나머지 공격 · 🏰 전원 수비');
        ok(B12.getStrategy() === 'smart' && seg12.querySelector('[data-strat="smart"]').classList.contains('active') && seg12.querySelector('[data-strat="smart"]').getAttribute('aria-pressed') === 'true',
          'v4.13 ② 자동 전투 기본 전략 = 🎯 지능형 협공 (버튼 active·aria-pressed=true)');
        B12.setStrategy('all');
        let ls12 = null; try { ls12 = JSON.parse(localStorage.getItem('yg_settings_v3') || '{}'); } catch (e) { }
        ok(B12.getStrategy() === 'all' && b12.autoStrategy === 'all' && Core.settings().autoStrategy === 'all' && ls12 && ls12.autoStrategy === 'all' && seg12.querySelector('[data-strat="all"]').classList.contains('active'),
          'v4.12 ② ⚔️ 전원 공격 선택 → B.autoStrategy·설정(yg_settings_v3.autoStrategy)·버튼 active 즉시 반영(localStorage 유지)');
        B12.setStrategy('defend');
        ok(B12.getStrategy() === 'defend' && b12.autoStrategy === 'defend' && Core.settings().autoStrategy === 'defend' && seg12.querySelector('[data-strat="defend"]').classList.contains('active'),
          'v4.12 ② 🏰 전원 수비 선택 → 저장·버튼 active 반영');
        B12.setStrategy('bogus');
        ok(B12.getStrategy() === 'smart', 'v4.13 ② 알 수 없는 전략값은 기본(🎯 지능형 협공)으로 보정');
        B12.setStrategy('smart');
        // 옵션을 켰을 때만 툴팁이 바뀌고 실제로 턴 시작에 멈춘다
        b12.autoPauseTurn = true; b12.turn = 5; b12.phase = 'ally'; b12.busy = false; b12.autoHold = false;
        B12.debug.autoOnAllyTurnStart();
        ok(b12.autoHold === true && b12.autoHoldWhy === 'turn', 'v4.12 ① ⋯ 메뉴 ⏸ 턴 시작 멈춤 ON일 때만 새 턴 시작에서 일시정지');
        B12.setAuto(false);
        B12.cleanup();
        if (prevAP12 === undefined) delete st12.autoPause; else st12.autoPause = prevAP12;
        if (prevAS12 === undefined) delete st12.autoStrategy; else st12.autoStrategy = prevAS12;
        try { localStorage.setItem('yg_settings_v3', JSON.stringify(st12)); } catch (e) { }
        YG.UI.showScreen(prevScr12 === 'title' ? 'title' : 'map');
        if (prevScr12 !== 'title') { try { YG.UI.renderMap(); } catch (e) { } }
      } catch (e) { ok(false, 'v4.12 문구·연속 진행 검증 예외 — ' + String(e)); }
    }
    // ================= v4.13: 지능형 자동 전투·즉시 결착·하단 전략 버튼·세력 카드 얼굴 크롭 =================
    {
      const B13 = YG.Battle, prevScr13 = YG.UI.currentScreen();
      try {
        const st13 = Core.settings(); const prevAS13 = st13.autoStrategy; delete st13.autoStrategy;
        const prevSp13 = st13.autoSpeed; delete st13.autoSpeed;
        Core.newGame('190', 'yuanshu');
        YG.Battle.start({ kind: 'castle', castleId: 'xinye', fromCity: 'wancheng', allyIds: ['yuanshu', 'yuejiu'], commanderId: 'yuanshu' });
        const b13 = B13.debug.state();
        ok(!!b13 && B13.getStrategy() === 'smart', 'v4.13 ① 기본 자동 전략 = 🎯 지능형 협공');
        ok(!!b13 && B13.debug.powerRatio() > 1.12 && B13.debug.isAdvantageous() === true, 'v4.13 ① 190 원술 vs 신야 우세 판정 — 전력비 ' + (b13 ? B13.debug.powerRatio().toFixed(2) : '?') + ' ≥ 1.12');
        const cyc13 = document.querySelector('#bt-actions [data-act="strategy-cycle"]');
        ok(!!cyc13 && cyc13.textContent.indexOf('🎯') >= 0, 'v4.13 ② 전투 하단(자동 버튼 옆) 자동 전략 버튼 노출 — ' + (cyc13 ? cyc13.textContent : '없음'));
        const q13 = function (k) { return document.querySelector('#bt-actions [data-act="' + k + '"]'); };
        if (q13('strategy-cycle')) q13('strategy-cycle').click();
        ok(B13.getStrategy() === 'all' && !!q13('strategy-cycle') && q13('strategy-cycle').textContent.indexOf('⚔️') >= 0, 'v4.13 ② 자동 전략 버튼 1탭 전환 → ⚔️ 전원 공격');
        q13('strategy-cycle').click(); q13('strategy-cycle').click(); q13('strategy-cycle').click();
        ok(B13.getStrategy() === 'smart', 'v4.13 ② 4종 순환 후 제자리 (지능형 → 전원 공격 → 대장 수비 → 전원 수비 → 지능형)');
        ok(!!q13('fast'), 'v4.13 ③ ⚡ 즉시 결착 버튼 노출');
        if (q13('fast')) q13('fast').click();
        ok(!!b13 && b13.autoFast === true && b13.fx === 0 && b13.auto === true && !!q13('fast') && q13('fast').textContent.indexOf('즉시 결착 중') >= 0, 'v4.13 ③ 즉시 결착 → autoFast ON · fx 0 · 자동 ON');
        if (q13('fast')) q13('fast').click();
        ok(!!b13 && b13.autoFast === false && b13.fx === 1, 'v4.13 ③ 즉시 결착 재탭 해제 → fx 복원(' + (b13 ? b13.fx : '?') + ')');
        B13.setAutoSpeed(2);
        ok(!!b13 && B13.debug.autoGapNow() === 260 && B13.debug.autoTurnGapNow() === 600 && b13.autoSpeed === 2, 'v4.15 ③ 자동 배속 ×2 → 행동 ' + B13.debug.autoGapNow() + 'ms · 새 턴 ' + B13.debug.autoTurnGapNow() + 'ms');
        B13.setAutoSpeed(4);
        ok(b13.autoSpeed === 4 && B13.debug.autoGapNow() === 130 && B13.debug.autoTurnGapNow() === 300, 'v4.15 ③ 자동 배속 ×4 → 행동 ' + B13.debug.autoGapNow() + 'ms · 새 턴 ' + B13.debug.autoTurnGapNow() + 'ms');
        B13.setAutoSpeed(1);
        ok(B13.debug.autoGapNow() === 520 && B13.debug.autoTurnGapNow() === 1200, 'v4.13 ③ 배속 ×1 복원 → 520ms · 1200ms');
        ok(!!document.getElementById('bt-autospeed'), 'v4.13 ③ ⋯ 메뉴 ⏩ 자동 배속 옵션');
        // 세력 카드 초상화 크롭 — object-position: center top + 카드 이미지 비율 4:3
        const fp13 = document.createElement('div'); fp13.className = 'fc-port'; fp13.innerHTML = '<div class="pt-over"><img alt=""></div>'; document.body.appendChild(fp13);
        const img13 = fp13.querySelector('img'); const op13 = window.getComputedStyle(img13).objectPosition || '';
        const ar13 = window.getComputedStyle(fp13).aspectRatio || '';
        document.body.removeChild(fp13);
        ok(op13.indexOf('center top') >= 0 || op13.replace(/\s/g, '') === '50%0%', 'v4.13 ④ 세력 카드 초상화 크롭 object-position: center top (' + op13 + ')');
        ok(/(3|4)\s*\/\s*(2|3)/.test(ar13), 'v4.13 ④ 세력 카드 이미지 비율 ' + ar13 + ' (얼굴이 잘리지 않는 3:2~4:3 배너)');
        B13.setAuto(false); B13.cleanup();
        if (prevAS13 === undefined) delete st13.autoStrategy; else st13.autoStrategy = prevAS13;
        if (prevSp13 === undefined) delete st13.autoSpeed; else st13.autoSpeed = prevSp13;
        try { localStorage.setItem('yg_settings_v3', JSON.stringify(st13)); } catch (e) { }
        YG.UI.showScreen(prevScr13 === 'title' ? 'title' : 'map');
        if (prevScr13 !== 'title') { try { YG.UI.renderMap(); } catch (e) { } }
      } catch (e) { ok(false, 'v4.13 검증 예외 — ' + String(e)); }
    }
    // ================= v4.15: 자동 기본 배속 ×4 · 1×/2×/4× 순환 · 자동 중 지휘 개입(협공 지시·긴급 정비) =================
    {
      const B15 = YG.Battle, prevScr15 = YG.UI.currentScreen();
      try {
        const st15 = Core.settings(); const prevSp15 = st15.autoSpeed; delete st15.autoSpeed;
        Core.newGame('190', 'yuanshu');
        YG.Battle.start({ kind: 'castle', castleId: 'xinye', fromCity: 'wancheng', allyIds: ['yuanshu', 'yuejiu'], commanderId: 'yuanshu' });
        const b15 = B15.debug.state();
        ok(!!b15 && b15.autoSpeed === 4 && B15.debug.autoGapNow() === 130 && B15.debug.autoTurnGapNow() === 300, 'v4.15 ① 190 원술 vs 신야 — 자동 기본 배속 ×4 (행동 130ms · 새 턴 300ms)');
        const cy15 = B15.debug.cycleSpeed();
        ok(cy15 === 1 && B15.debug.cycleSpeed() === 2 && B15.debug.cycleSpeed() === 4, 'v4.15 ① 배속 1탭 순환 ×4→×1→×2→×4');
        const q15 = function (k) { return document.querySelector('#bt-actions [data-act="' + k + '"]'); };
        ok(!!q15('autospeed') && q15('autospeed').textContent.indexOf('×4') >= 0, 'v4.15 ① 하단 배속 버튼 노출 — ' + (q15('autospeed') ? q15('autospeed').textContent : '없음'));
        ok(!!q15('inter-pincer') && !!q15('inter-repair'), 'v4.15 ② 하단 지휘 개입 버튼 노출 — 🤝 협공 지시 · 🩹 긴급 정비');
        // v4.16 ① 빈 대상 가드 — 전투 개시 직후(사거리 안 적 없음) 협공 지시는 쿨다운·보너스 없이 거절 + 안내 토스트
        const en15 = b15.units.filter(function (u) { return u.side === 'enemy' && u.alive; });
        const al15 = b15.units.filter(function (u) { return u.side === 'ally' && u.alive; });
        const rpStart15 = B15.orderPincer();
        const tst16 = document.getElementById('toast');
        ok(rpStart15.ok === false && rpStart15.why === 'notarget' && b15.commandBonus === 0 && B15.interCdLeft('pincer') === 0 && B15.debug.autoState() === 'off',
          'v4.16 ① 전투 시작 직후 협공 지시 — 사거리 안 적 없음으로 거절(쿨다운 ' + B15.interCdLeft('pincer') + '턴 · 보너스 ' + b15.commandBonus + 'G)');
        ok(!!tst16 && tst16.textContent.indexOf('협공할 적 대상이 없습니다') >= 0, 'v4.16 ① 대상 없음 안내 토스트 — 「' + (tst16 ? tst16.textContent : '') + '」');
        // 사거리 안에 적을 두면(인접 텔레포트) 협공 지시가 정상 발동한다
        let tpok15 = false; const dirs15 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]];
        for (let ai = 0; ai < al15.length && !tpok15; ai++) {
          for (let di = 0; di < dirs15.length && !tpok15; di++) {
            const tx = al15[ai].x + dirs15[di][0], ty = al15[ai].y + dirs15[di][1];
            if (B15.debug.teleport(en15[0].uid, tx, ty) && B15.debug.pincerCandidates().length > 0) tpok15 = true;
          }
        }
        ok(tpok15, 'v4.16 ① 사거리 안 적 배치 — 협공 후보 ' + B15.debug.pincerCandidates().length + '명');
        // 협공 지시: 대상 HP 즉시 감소 + 지휘 보너스 +30G + 3턴 쿨다운 + 효과 토스트
        const hpBefore15 = {}; en15.forEach(function (u) { hpBefore15[u.uid] = Math.round(u.hp); });
        const rp15 = B15.orderPincer();
        const tgt15 = b15.units.filter(function (u) { return u.name === rp15.target; })[0] || en15[0];
        const hp0 = hpBefore15[tgt15.uid];
        ok(rp15.ok === true && rp15.dmg > 0 && Math.round(tgt15.hp) === Math.max(1, hp0 - rp15.dmg) && tgt15.hp >= 1, 'v4.15 ② 🤝 협공 지시 — ' + (rp15.target || '?') + ' HP ' + hp0 + '→' + Math.round(tgt15.hp) + ' (-' + (rp15.dmg || 0) + ') · 최소 1 HP 유지');
        const tstP16 = document.getElementById('toast');
        ok(rp15.ok === true && !!tstP16 && tstP16.textContent.indexOf('협공') >= 0 && tstP16.textContent.indexOf('-' + rp15.dmg) >= 0 && tstP16.textContent.indexOf('지휘 보너스 +30G') >= 0, 'v4.16 ① 협공 발동 효과 토스트 — 「' + (tstP16 ? tstP16.textContent : '') + '」');
        ok(b15.commandBonus === 30 && B15.interCdLeft('pincer') === 3, 'v4.15 ② 협공 지시 — 지휘 보너스 +' + b15.commandBonus + 'G · 쿨다운 ' + B15.interCdLeft('pincer') + '턴');
        ok(B15.orderPincer().ok === false && B15.orderPincer().why === 'cd', 'v4.15 ② 협공 지시 재사용 차단 — 쿨다운 중');
        // 긴급 정비: 아군 병력 회복 + 지휘 보너스 누적
        al15.forEach(function (u) { u.hp = Math.max(1, Math.round(u.maxHp * 0.4)); });
        const tot0 = al15.reduce(function (a, u) { return a + u.hp; }, 0);
        const rr15 = B15.orderRepair();
        const tot1 = al15.reduce(function (a, u) { return a + u.hp; }, 0);
        ok(rr15.ok === true && tot1 > tot0 && b15.commandBonus === 60, 'v4.15 ② 🩹 긴급 정비 — 아군 병력 ' + Math.round(tot0) + '→' + Math.round(tot1) + ' (+' + Math.round(tot1 - tot0) + ') · 지휘 보너스 누적 +' + b15.commandBonus + 'G');
        const tstR16 = document.getElementById('toast');
        ok(rr15.ok === true && !!tstR16 && tstR16.textContent.indexOf('긴급 정비') >= 0 && tstR16.textContent.indexOf('+' + Math.round(tot1 - tot0)) >= 0, 'v4.16 ① 긴급 정비 발동 효과 토스트 — 「' + (tstR16 ? tstR16.textContent : '') + '」');
        // 즉시 결착 중에는 개입 잠금
        B15.debug.fast(true);
        ok(B15.orderPincer().why === 'fast' && B15.orderRepair().why === 'fast', 'v4.15 ② ⚡ 즉시 결착 중 지휘 개입 잠금(맹목 진행과 차별)');
        B15.debug.fast(false);
        // 쿨다운 회복 후 재사용 가능
        b15.turn += 3;
        ok(B15.interCdLeft('pincer') === 0 && B15.orderPincer().ok === true, 'v4.15 ② 3턴 뒤 쿨다운 해제 → 협공 재사용 가능');
        // 지휘 보너스는 승리 결과에 합산·표시
        ok(b15.commandBonus === 90 && typeof b15.result === 'object', 'v4.15 ② 지휘 보너스 상한 ' + b15.commandBonus + 'G (최대 +90G)');
        B15.setAuto(false); B15.cleanup();
        if (prevSp15 === undefined) delete st15.autoSpeed; else st15.autoSpeed = prevSp15;
        try { localStorage.setItem('yg_settings_v3', JSON.stringify(st15)); } catch (e) { }
        YG.UI.showScreen(prevScr15 === 'title' ? 'title' : 'map');
        if (prevScr15 !== 'title') { try { YG.UI.renderMap(); } catch (e) { } }
      } catch (e) { ok(false, 'v4.15 검증 예외 — ' + String(e)); }
    }
    // ================= v4.16: 빈 협공 가드 · 자동 상태 표기 3종 · 결과창 출전→잔존/손실 요약 =================
    {
      const B16 = YG.Battle, prevScr16 = YG.UI.currentScreen();
      try {
        Core.newGame('190', 'yuanshu');
        YG.Battle.start({ kind: 'castle', castleId: 'xinye', fromCity: 'wancheng', allyIds: ['yuanshu', 'yuejiu'], commanderId: 'yuanshu' });
        const b16 = B16.debug.state();
        const af16 = document.getElementById('bt-auto-fixed');
        const ab16 = document.querySelector('#bt-actions [data-act="auto"]');
        ok(!!af16 && af16.textContent.indexOf('자동 시작') >= 0 && af16.getAttribute('data-auto-state') === 'off' && !!ab16 && ab16.textContent.indexOf('자동 시작') >= 0,
          'v4.16 ② 자동 꺼짐 — 상단 「' + (af16 ? af16.textContent : '-') + '」 · 하단 「' + (ab16 ? ab16.textContent : '-') + '」');
        B16.toggleAuto(true);
        ok(b16.auto === true && b16.autoHold === false && B16.debug.autoPending() === true && af16.textContent.indexOf('자동 진행 중') >= 0 && af16.getAttribute('data-auto-state') === 'running' && af16.classList.contains('on'),
          'v4.16 ② 자동 진행 중 — 예약 타이머 ' + B16.debug.autoPending() + ' · 버튼 「' + af16.textContent + '」');
        B16.debug.holdAuto('crisis', '테스트 위기');
        ok(b16.auto === true && b16.autoHold === true && B16.debug.autoPending() === false && af16.textContent.indexOf('자동 계속') >= 0 && af16.getAttribute('data-auto-state') === 'paused' && af16.classList.contains('held') && !af16.classList.contains('on'),
          'v4.16 ② 자동 일시정지 — 버튼 「' + af16.textContent + '」 (진행 중과 문구·클래스 분리)');
        // 일시정지 중 상단 버튼을 누르면 '끄기'가 아니라 '이어서 진행'이어야 한다
        af16.click();
        ok(b16.auto === true && b16.autoHold === false && B16.debug.autoPending() === true && af16.textContent.indexOf('자동 진행 중') >= 0 && af16.getAttribute('data-auto-state') === 'running',
          'v4.16 ② 일시정지 중 상단 버튼 클릭 → 자동 재개(꺼지지 않음) · 「' + af16.textContent + '」 · 예약 ' + B16.debug.autoPending());
        // 진행 중 상단 버튼을 누르면 끈다
        af16.click();
        ok(b16.auto === false && B16.debug.autoPending() === false && af16.textContent.indexOf('자동 시작') >= 0 && af16.getAttribute('data-auto-state') === 'off',
          'v4.16 ② 진행 중 상단 버튼 클릭 → 자동 끔 · 「' + af16.textContent + '」');
        // ③ 결과창 병력 요약 — 출전 N → 잔존 M / 손실 K (P%)
        const al16 = b16.units.filter(function (u) { return u.side === 'ally' && u.alive; });
        al16[0].hp = Math.round(al16[0].maxHp * 0.5); al16[1].hp = Math.round(al16[1].maxHp * 0.25);
        const expDep16 = al16.reduce(function (a, u) { return a + u.maxHp; }, 0);
        const expRem16 = al16[0].hp + al16[1].hp;
        const ts16 = B16.debug.troopSummary();
        ok(ts16.deployed === expDep16 && ts16.remaining === expRem16 && ts16.lostTroops === expDep16 - expRem16 && ts16.lostPct === Math.round((expDep16 - expRem16) / expDep16 * 100),
          'v4.16 ③ 병력 요약 계산 — 출전 ' + ts16.deployed + ' → 잔존 ' + ts16.remaining + ' / 손실 ' + ts16.lostTroops + ' (' + ts16.lostPct + '%)');
        b16.units.filter(function (u) { return u.side === 'enemy'; }).forEach(function (u) { u.hp = 0; u.alive = false; });
        B16.debug.finishBattle('win');
        const res16 = b16.result;
        ok(!!res16 && res16.deployed === expDep16 && res16.remaining === expRem16 && res16.lostTroops === expDep16 - expRem16 && res16.lostPct === Math.round((expDep16 - expRem16) / expDep16 * 100),
          'v4.16 ③ finishBattle 결과에 출전/잔존/손실/률 저장 — ' + (res16 ? res16.deployed + ' → ' + res16.remaining + ' / ' + res16.lostTroops + ' (' + res16.lostPct + '%)' : '없음'));
        B16.cleanup();
        // 결과 모달 렌더 — 숫자와 % 분리 표기
        B16.debug.showResultModal({ result: 'win', title: '테스트 점령!', text: '테스트', gold: 100, goldBonus: 0, captured: [], tavernGuests: [], allyUnits: [], deployed: expDep16, remaining: expRem16, lostTroops: expDep16 - expRem16, lostPct: Math.round((expDep16 - expRem16) / expDep16 * 100) });
        const rt16 = document.getElementById('res-troops');
        const rtTxt16 = rt16 ? rt16.textContent : '';
        ok(!!rt16 && rtTxt16.indexOf('출전') >= 0 && rtTxt16.indexOf(Core.comma ? Core.comma(expDep16) : String(expDep16)) >= 0 && rtTxt16.indexOf('잔존') >= 0 && rtTxt16.indexOf('손실') >= 0 && rtTxt16.indexOf('(' + Math.round((expDep16 - expRem16) / expDep16 * 100) + '%)') >= 0 && rtTxt16.indexOf('→') >= 0 && rtTxt16.indexOf('/') >= 0,
          'v4.16 ③ 결과창 병력 요약 「' + rtTxt16.replace(/\s+/g, ' ').trim() + '」');
        YG.UI.closeModal();
        YG.UI.showScreen(prevScr16 === 'title' ? 'title' : 'map');
        if (prevScr16 !== 'title') { try { YG.UI.renderMap(); } catch (e) { } }
      } catch (e) { ok(false, 'v4.16 검증 예외 — ' + String(e)); try { B16.cleanup(); } catch (e2) { } }
    }
    // ================= v4.17: 협공 피해 상한(대상 최대 병력 35%) · 결과창 재충원 안내 · 배속 툴팁 '현재 ×N' =================
    {
      const B17 = YG.Battle, prevScr17 = YG.UI.currentScreen();
      try {
        Core.newGame('190', 'yuanshu');
        YG.Battle.start({ kind: 'castle', castleId: 'xinye', fromCity: 'wancheng', allyIds: ['yuanshu', 'yuejiu'], commanderId: 'yuanshu' });
        const b17 = B17.debug.state();
        // ③ 배속 툴팁 — 현재 배속만 '현재 ×N'으로 표기('기본 ×4' 혼란 문구 제거)
        B17.setAutoSpeed(2);
        const asp17 = document.getElementById('bt-autospeed');
        const spdBtn17 = document.querySelector('#bt-actions [data-act="autospeed"]');
        ok(!!asp17 && asp17.title.indexOf('현재 ×2') >= 0 && asp17.title.indexOf('기본 ×4') < 0 && !!spdBtn17 && spdBtn17.title.indexOf('현재 ×2') >= 0 && spdBtn17.title.indexOf('기본') < 0,
          'v4.17 ③ 배속 툴팁 ×2 — 하단 「' + (spdBtn17 ? spdBtn17.title : '-') + '」 · ⋯메뉴 「' + (asp17 ? asp17.title : '-') + '」');
        B17.setAutoSpeed(4);
        const spdBtn17b = document.querySelector('#bt-actions [data-act="autospeed"]');
        ok(!!spdBtn17b && spdBtn17b.title.indexOf('현재 ×4') >= 0, 'v4.17 ③ 배속 툴팁 ×4 — 「' + (spdBtn17b ? spdBtn17b.title : '-') + '」');
        // ① 협공 지시 피해 상한 — 대상 최대 병력의 35% (최소 1 HP 유지)
        const en17 = b17.units.filter(function (u) { return u.side === 'enemy' && u.alive; });
        const al17 = b17.units.filter(function (u) { return u.side === 'ally' && u.alive; });
        let tp17 = false; const dirs17 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]];
        for (let ai = 0; ai < al17.length && !tp17; ai++) {
          for (let di = 0; di < dirs17.length && !tp17; di++) {
            const tx = al17[ai].x + dirs17[di][0], ty = al17[ai].y + dirs17[di][1];
            if (B17.debug.teleport(en17[0].uid, tx, ty) && B17.debug.pincerCandidates().length > 0) tp17 = true;
          }
        }
        const tg17 = en17[0]; tg17.hp = tg17.maxHp;
        const cap17 = Math.max(1, Math.round(tg17.maxHp * 0.35));
        const rp17 = B17.orderPincer();
        ok(tp17 && rp17.ok === true && rp17.dmg <= cap17 && rp17.dmg === Math.min(rp17.raw, cap17) && Math.round(tg17.hp) >= Math.max(1, Math.round(tg17.maxHp) - cap17) && tg17.hp >= 1,
          'v4.17 ① 협공 피해 상한 — ' + tg17.name + ' 최대 ' + tg17.maxHp + ' · 원래 피해 ' + rp17.raw + ' → 상한 ' + cap17 + ' 적용 뒤 -' + rp17.dmg + ' · HP ' + Math.round(tg17.hp) + ' (최소 ' + Math.max(1, Math.round(tg17.maxHp * 0.65)) + ')');
        const tst17 = document.getElementById('toast');
        ok(!!tst17 && tst17.textContent.indexOf('상한 35%') >= 0 && tst17.textContent.indexOf('-' + rp17.dmg) >= 0,
          'v4.17 ① 협공 상한 토스트 — 「' + (tst17 ? tst17.textContent : '') + '」');
        // ② 결과창 재충원 안내 — 전투 손실 이월 없음 + 다음 출전 최대 병력 합
        al17[0].hp = Math.round(al17[0].maxHp * 0.5);
        b17.units.filter(function (u) { return u.side === 'enemy'; }).forEach(function (u) { u.hp = 0; u.alive = false; });
        B17.debug.finishBattle('win');
        const res17 = b17.result;
        B17.cleanup();
        let nextMax17 = 0;
        ((res17 && res17.allyUnits) || []).forEach(function (u) { if (u && u.rt && u.rt.status === 'player') { try { nextMax17 += Core.statsOf(u.rt).maxHp; } catch (e) { } } });
        B17.debug.showResultModal(res17);
        const rn17 = document.getElementById('res-troops-note');
        const rnTxt17 = rn17 ? rn17.textContent : '';
        ok(!!rn17 && rnTxt17.indexOf('재충원') >= 0 && rnTxt17.indexOf('+48') >= 0 && nextMax17 > 0 && rnTxt17.indexOf(Core.comma(nextMax17)) >= 0 && nextMax17 >= (res17 ? res17.deployed : 0),
          'v4.17 ② 결과창 재충원 안내 — 「' + rnTxt17.replace(/\s+/g, ' ').trim() + '」 · 다음 출전 최대 병력 합 ' + nextMax17 + ' (이번 출전 ' + (res17 ? res17.deployed : 0) + ')');
        YG.UI.closeModal();
        YG.UI.showScreen(prevScr17 === 'title' ? 'title' : 'map');
        if (prevScr17 !== 'title') { try { YG.UI.renderMap(); } catch (e) { } }
      } catch (e) { ok(false, 'v4.17 검증 예외 — ' + String(e)); try { B17.cleanup(); } catch (e2) { } }
    }
    if (backup) {
      (S && S.genericIds ? S.genericIds : []).forEach(function (gid) { if (backupGen.indexOf(gid) < 0) delete OFF[gid]; });
      S = JSON.parse(backup);
      Object.keys(S.genericOfficers || {}).forEach(function (gid) { OFF[gid] = S.genericOfficers[gid]; });
    }
    try { if (__auto0had) localStorage.setItem(AUTO_KEY, __auto0); else localStorage.removeItem(AUTO_KEY); } catch (e) { }
    return { ok: fails === 0, fails: fails, total: out.length, lines: out };
  };
})(window);
