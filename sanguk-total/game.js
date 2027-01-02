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
  // v1.8: 한국어 조사 종성 규칙 — 이름 뒤에 로/으로·를/을·가/이·는/은·와/과를 받침에 맞게 붙인다
  function hasBatchim(word) {
    const t = String(word == null ? '' : word).trim();
    if (!t) return false;
    const ch = t.charCodeAt(t.length - 1);
    if (ch < 0xAC00 || ch > 0xD7A3) return false;
    return ((ch - 0xAC00) % 28) !== 0;
  }
  function josaTail(word, kind) {
    const t = String(word == null ? '' : word).trim();
    const ch = t ? t.charCodeAt(t.length - 1) : 0;
    const hangul = ch >= 0xAC00 && ch <= 0xD7A3;
    const batchim = hangul && ((ch - 0xAC00) % 28) !== 0;
    const rieul = hangul && ((ch - 0xAC00) % 28) === 8;
    if (kind === 'ro') return (batchim && !rieul) ? '으로' : '로';
    if (kind === 'eul') return batchim ? '을' : '를';
    if (kind === 'i') return batchim ? '이' : '가';
    if (kind === 'eun') return batchim ? '은' : '는';
    if (kind === 'wa') return batchim ? '과' : '와';
    return '';
  }
  function josa(word, kind) { return String(word == null ? '' : word) + josaTail(word, kind); }
  function escAttr(t) { return String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

  // 초기 인연(호감도) — 군주별
  const BONDS = {
    liubei: { guanyu: 84, zhangfei: 82, zhaoyun: 58, mizhu: 55, zhugeliang: 72, xushu: 52, pangtong: 42, machao: 44, huangzhong: 46, weiyan: 32, guanxing: 60, guanping: 62, jiangwei: 40, madai: 38, wangping: 35, masu: 34, fazheng: 36, guansuo: 50 },
    caocao: { xiahoudun: 78, xiahouyuan: 76, xuzhu: 72, guojia: 68, xunyu: 72, yuejin: 60, lidian: 58, yujin: 56, xunyou: 60, jiaxu: 50, chengyu: 55, caoren: 66, caohong: 62, zhangliao: 48, xuhuang: 50, dianwei: 70, simayi: 44 },
    sunquan: { zhouyu: 80, sunce: 82, taishici: 55, huanggai: 66, lingtong: 60, ganning: 54, luxun: 62, zhoutai: 64, chengpu: 60, handang: 56, panzhang: 52, zhangzhao: 68, zhugejin: 64, xusheng: 52, sunjian: 80, dingfeng: 50, lvmeng: 58 },
    sunce: { sunquan: 84, zhouyu: 80, taishici: 56, huanggai: 66, lingtong: 62, zhoutai: 64, chengpu: 60, handang: 56, panzhang: 52, zhangzhao: 62, zhugejin: 58, sunjian: 86 },
    lvbu: { chenggong: 52, gaoshun: 62, zhangliao: 42, houjin: 48, weixu: 46 },
    yuanshao: { yanliang: 64, wenchou: 62, shenpei: 60, tianfeng: 44, zhanghe: 46, gaolan: 52, guotu: 54 },
    // v1.7: 시나리오 7종 확장 — 신규 군주 인연
    hejin: { hemao: 60, huangfusong: 56, zhujun: 54, luzhi: 52, wangyun: 50, yuanshao: 48, yuanshu: 44 },
    zhangjue: { zhangbao: 82, zhangliang: 82, zhangmancheng: 50, bocai: 50 },
    dongzhuo: { lvbu: 60, lijue: 56, guosi: 54, huaxiong: 58, zhangliao: 44, gaoshun: 46, wangyun: 20 },
    gongsunzan: { gongsunyue: 80, yangang: 64 },
    taogian: { mizhu: 56 },
    liuyan: { zhanglu: 50, zhangren: 56, yanan: 50, lengbao: 48, liyan: 52, zhangwei: 46, yangren: 48, yanpu: 50 },
    sunjian: { sunce: 86, zhouyu: 50, chengpu: 70, huanggai: 68, handang: 64, zhuzhi: 66 },
    mateng: { machao: 80, pangde: 66, madai: 68 },
    caorui: { simayi: 50, caozhen: 66, caoxiu: 58, chenqun: 58, zhongyao: 56, wanglang: 52, huaxin: 50 },
    liushan: { zhugeliang: 86, jiangwan: 60, feiyi: 58, dongyun: 58, zhaoyun: 66, weiyan: 50, wangping: 48, liyan: 46 },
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
    sunce: ['cixiong', 'dawang'],
    lvbu: ['fangtian', 'chitu'],
    yuanshao: ['cixiong', 'dawang'],
    // v1.7
    hejin: ['yitian', 'dawang'],
    zhangjue: ['taiping', 'dunjia'],
    dongzhuo: ['cixiong', 'dawang'],
    gongsunzan: ['jueding', 'dawang'],
    sunjian: ['cixiong', 'dawang'],
    caorui: ['yitian', 'dilu'],
    liushan: ['shuanggu', 'dilu']
  };
  const TITLE_LINE = {
    liubei: '인덕으로 천하를 얻는다. 관우·장비와 의형제의 맹세를 맺어라.',
    caocao: '지략과 결단의 패왕. 천하의 인재를 모아 중원을 통일하라.',
    sunquan: '장강의 영주. 주유와 함께 남방을 지키고 천하로 뻗어 나가라.',
    sunce: '강동의 소패왕. 아버지 손견의 유지를 이어 장강을 넘어 천하로 뻗어 나가라.',
    lvbu: '천하무쌍의 무장. 힘으로 모든 것을 짓밟아라.',
    yuanshao: '사세삼공의 명문. 하북의 병력을 이끌고 천하를 호령하라.',
    // v1.7: 시나리오 7종 신규 군주
    hejin: '대장군의 인수. 쇠락하는 한실을 다시 세우고 황건을 꺾어라.',
    zhangjue: '대현량사. 창천을 향해 황건의 깃발을 높이 들어라.',
    dongzhuo: '서량의 폭군. 힘으로 조정을 쥐고 천하를 흔들어라.',
    gongsunzan: '백마의 의종. 유주에서 출발해 하북을 제패하라.',
    taogian: '서주의 원로. 중원의 요충을 지켜내라.',
    liuyan: '익주의 목. 천부의 땅에서 한실의 후예를 도모하라.',
    sunjian: '강동의 호랑이. 의병을 일으켜 황건을 토벌하고 천하로 나아가라.',
    mateng: '서량의 호랑이. 관중과 서북의 기병을 이끌고 천하를 노려라.',
    caorui: '위의 천자. 대장군 사마의와 함께 촉의 북벌을 막아내라.',
    liushan: '촉의 후주. 상국 제갈량에게 천하의 뜻을 맡겨라.'
  };
  // v1.7: 시나리오 카드 난이도 별 (신규 세력 포함)
  const DIFF_STARS = {
    caocao: '★☆☆', liubei: '★★☆', sunquan: '★★☆', sunce: '★★☆', lvbu: '★★★', yuanshao: '★★☆',
    sunjian: '★★☆', gongsunzan: '★★☆', mateng: '★★★', dongzhuo: '★★☆', yuanshu: '★★☆', liubiao: '★★☆',
    taogian: '★★☆', liuyan: '★☆☆', gongsun: '★★★', liuzhang: '★★★', zhanglu: '★★★', shixie: '★★★',
    han: '★★☆', yellowturban: '★★★', wei: '★☆☆', shu: '★★★'
  };

  let S = null; // 게임 상태
  let setupSel = { scenario: 's194', ruler: 'liubei' };
  let busyModal = false;
  let pendingBattle = null;
  let sortieDraft = null;
  let moveDraft = null;
  // v1.5: AI 침공/패전 보고서는 S.defenseReports(저장 상태)에 쌓고, 방어 대기 침공은 S.pendingDefenses 큐로 관리한다

  // ---------- 시드 랜덤 ----------
  function srnd() {
    S.rngCount = (S.rngCount || 0) + 1;
    let a = (S.seed + S.rngCount * 2654435761) >>> 0;
    a = Math.imul(a ^ (a >>> 15), 2246822519); a = Math.imul(a ^ (a >>> 13), 3266489917);
    return ((a ^ (a >>> 16)) >>> 0) / 4294967296;
  }
  const rint = (a, b) => a + Math.floor(srnd() * (b - a + 1));

  // ---------- v1.1: 월간 행동력(AP) ----------
  const AP_EMPTY_MSG = "이달 행동력을 모두 썼어요. '다음 달'을 눌러 회복하세요.";
  const AP_FORMULA_TXT = 'AP = min(8, max(3, 2 + ⌈보유 거점 / 2⌉))';
  function calcMaxApN(c) {
    return Math.min(8, Math.max(3, 2 + Math.ceil(c / 2)));
  }
  function calcMaxAp(n) {
    const c = n == null ? myCities().length : n;
    return calcMaxApN(c);
  }
  function ensureAp() {
    if (!S) return;
    if (S.maxAp == null) S.maxAp = calcMaxAp();
    if (S.ap == null) S.ap = S.maxAp;
    if (S.ap > S.maxAp) S.ap = S.maxAp;
    if (S.ap < 0) S.ap = 0;
  }
  function spendAP(n) {
    n = n == null ? 1 : n;
    ensureAp();
    if (S.ap < n) { toast(AP_EMPTY_MSG, 'bad'); sfx('fail'); return false; }
    S.ap -= n;
    return true;
  }

  // ---------- utils ----------
  function toast(text, cls) {
    const layer = $('#toast-layer'); if (!layer) return;
    const el = document.createElement('div'); el.className = 'toast ' + (cls || ''); el.textContent = text;
    layer.appendChild(el);
    setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 3300);
    const maxToasts = window.innerWidth <= 860 ? 2 : 4;
    while (layer.children.length > maxToasts) layer.removeChild(layer.firstChild);
  }

  // ---------- v1.2: AP 부여 공식 안내 팝오버 ----------
  function apNextStep() {
    const n = myCities().length, cur = calcMaxAp(n);
    if (cur >= 8) return { n: n, cur: cur, next: null, need: 0 };
    let m = n + 1;
    while (m <= 30 && calcMaxAp(m) <= cur) m++;
    return { n: n, cur: cur, next: cur + 1, need: m - n };
  }
  function renderApPop() {
    const pop = $('#ap-pop'); if (!pop) return;
    const st = apNextStep();
    const nextTxt = st.next
      ? `현재 거점 <b>${st.n}곳</b> → 월 AP <b>${st.cur}점</b> <span style="color:#9fe6c4">(거점 ${st.need}곳 더 확보 시 +1 → 월 AP ${st.next}점!)</span>`
      : `현재 거점 <b>${st.n}곳</b> → 월 AP <b>${st.cur}점</b> <span style="color:#9fe6c4">— 이미 최대 월 AP 8점!</span>`;
    pop.innerHTML = `<button class="ap-pop-x" id="ap-pop-x">닫기 ✕</button>
      <div class="ap-pop-h">⚡ 월간 행동력(AP) 부여 공식</div>
      <div class="ap-formula">${AP_FORMULA_TXT}</div>
      <div class="ap-now">${nextTxt}</div>
      <div class="ap-tip">예: 거점 2곳 → AP 3 · 3곳 → AP 4 · 5곳 → AP 5 · 7곳 → AP 6 · 최대 8<br>AP는 매달 시작에 가득 회복되며, 징병·등용·이동·교유·외교·출진에 ⚡1이 듭니다. <b>개발·건설은 ⚡0</b>(금화·군량을 씁니다).</div>`;
    const x = $('#ap-pop-x'); if (x) x.addEventListener('click', (e) => { e.stopPropagation(); closeApPop(); });
  }
  function positionApPop() {
    const pop = $('#ap-pop'), wrap = $('#res-ap-wrap'); if (!pop || !wrap) return;
    const r = wrap.getBoundingClientRect();
    const w = pop.offsetWidth || 300, h = pop.offsetHeight || 150;
    const left = clamp(r.left + r.width / 2 - w / 2, 8, Math.max(8, window.innerWidth - w - 8));
    const top = Math.min(Math.round(r.bottom + 8), Math.max(8, window.innerHeight - h - 8));
    pop.style.left = left + 'px'; pop.style.top = top + 'px';
  }
  function openApPop() {
    const pop = $('#ap-pop'); if (!pop) return;
    renderApPop(); pop.hidden = false; positionApPop();
    sfx('click', 0.6);
  }
  function closeApPop() { const pop = $('#ap-pop'); if (pop) pop.hidden = true; }
  function toggleApPop() { const pop = $('#ap-pop'); if (!pop) return; if (pop.hidden) openApPop(); else closeApPop(); }
  function floatNumAtClient(x, y, text, bad) {
    const layer = $('#toast-layer'); const wrap = $('#map-wrap'); if (!wrap) return;
    const r = wrap.getBoundingClientRect();
    const el = document.createElement('div'); el.className = 'float-num' + (bad ? ' bad' : ''); el.textContent = text;
    el.style.left = (x - r.left) + 'px'; el.style.top = (y - r.top) + 'px';
    wrap.appendChild(el); setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 1300);
  }
  function showScreen(id) {
    $$('.screen').forEach((s) => s.classList.toggle('active', s.id === id));
    closeApPop();
    if (id === 'scr-game') { setTimeout(() => MAP.refresh(), 30); }
    if (id === 'scr-title') { const tip = $('#map-tip'); if (tip) tip.textContent = MAP_TIP_DEFAULT; }   // v1.8: 타이틀 복귀 시 지도 툴팁 즉시 초기화
    if (id === 'scr-battle') { setTimeout(() => BATTLE.resize(), 30); }
  }
  function sfx(n, v) { try { AU.sfx(n, v); } catch (e) {} }

  // ---------- modal ----------
  let currentModalClosable = true;
  function openModal(opt) {
    closeApPop();
    const layer = $('#modal-layer');
    currentModalClosable = opt.closable !== false;
    $('#modal-title').textContent = opt.title || '';
    const tag = $('#modal-tag'); if (opt.tag) { tag.hidden = false; tag.textContent = opt.tag; } else tag.hidden = true;
    // v1.4: 본문·푸터를 새 요소로 교체 — 같은 모달을 다시 그릴 때 onMount의 클릭 핸들러가 중복 등록되지 않게 한다
    const oldBody = $('#modal-body'), oldFoot = $('#modal-foot');
    const nb = oldBody.cloneNode(false), nf = oldFoot.cloneNode(false);
    oldBody.parentNode.replaceChild(nb, oldBody); oldFoot.parentNode.replaceChild(nf, oldFoot);
    nb.innerHTML = opt.body || '';
    nf.innerHTML = opt.foot || '';
    $('#modal-x').style.display = currentModalClosable ? '' : 'none';
    // v1.8: 모달 종류별 클래스(출진 모달 등) — 매번 초기화 후 지정
    const mEl = $('#modal'); if (mEl) mEl.className = 'modal' + (opt.cls ? ' ' + opt.cls : '');
    layer.classList.add('show');
    document.body.classList.add('modal-open');
    busyModal = true;
    if (opt.onMount) opt.onMount($('#modal-body'), $('#modal-foot'));
  }
  function closeModal() {
    $('#modal-layer').classList.remove('show');
    document.body.classList.remove('modal-open');
    busyModal = false;
  }
  function isModalOpen() { return $('#modal-layer').classList.contains('show'); }

  // ---------- sound UI ----------
  function updateSoundButtons() {
    const st = AU.state();
    const txt = st.status === 'on' ? '♪ 소리 켜짐' : (st.status === 'locked' ? '♪ 터치하여 소리 켜기' : '🔇 소리 꺼짐');
    const gb = $('#btn-sound'); if (gb) gb.textContent = st.status === 'on' ? '♪ 켜짐' : (st.status === 'locked' ? '♪ 대기' : '🔇 꺼짐');
    const tb = $('#btn-sound-title'); if (tb) tb.textContent = txt;
    // v1.7: 설정 화면 헤더 버튼은 짧은 문구(모바일 헤더 한 줄 유지)
    const stxt = st.status === 'on' ? '♪ 켜짐' : (st.status === 'locked' ? '♪ 소리' : '🔇 꺼짐');
    const sb = $('#btn-sound-setup'); if (sb) sb.textContent = stxt;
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
    MAP.initMap($('#map-canvas'), { onSelect: onMapSelect, onBackground: onMapBackground, onDeselect: deselectCity, onFocusChange: () => { refreshMapTip(); } });
    BATTLE.init($('#battle-canvas'));
    AU.onChange(updateSoundButtons);
    AU.tryInitialPlay('title');
    // title buttons
    $('#btn-new').addEventListener('click', () => { sfx('click'); AU.unlock(); openSetup(); });
    $('#btn-continue').addEventListener('click', () => { sfx('click'); AU.unlock(); loadGame(); });
    $('#btn-setup-back').addEventListener('click', () => { sfx('click'); showScreen('scr-title'); AU.playBgm('title'); });
    $('#btn-start-game').addEventListener('click', () => { sfx('drum'); startNewGame(setupSel.scenario, setupSel.ruler); });
    const sbb = $('#btn-step-back'); if (sbb) sbb.addEventListener('click', () => { sfx('click', 0.7); showSetupStep(1); });
    const tb = $('#btn-sound-title'); if (tb) tb.addEventListener('click', (e) => { e.stopPropagation(); toggleSound(); });
    const sb = $('#btn-sound-setup'); if (sb) sb.addEventListener('click', (e) => { e.stopPropagation(); toggleSound(); });
    // topbar
    $('#btn-endturn').addEventListener('click', () => { if (S && !busyModal && !S.busy) { sfx('drum2', 0.8); endTurn(); } });
    $('#btn-save').addEventListener('click', () => { manualSave(); });
    $('#btn-sound').addEventListener('click', toggleSound);
    $('#btn-to-title').addEventListener('click', openMenuModal);
    $$('#tabs .tab').forEach((t) => t.addEventListener('click', () => {
      if (!S) return; S.tab = t.dataset.tab; sfx('click', 0.6); renderSidebar();
      $$('#tabs .tab').forEach((x) => x.classList.toggle('active', x.dataset.tab === S.tab));
    }));
    $('#side-body').addEventListener('click', onSidebarClick);
    $('#modal-x').addEventListener('click', () => { if (currentModalClosable) { sfx('click', 0.6); closeModal(); } });
    $('#modal-layer').addEventListener('click', (e) => { if (e.target === $('#modal-layer') && currentModalClosable) closeModal(); });
    // v1.2: AP 배지 → 부여 공식 팝오버
    const apWrap = $('#res-ap-wrap');
    if (apWrap) {
      apWrap.setAttribute('role', 'button'); apWrap.setAttribute('tabindex', '0');
      apWrap.addEventListener('click', (e) => { e.stopPropagation(); toggleApPop(); });
      apWrap.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleApPop(); } });
    }
    document.addEventListener('click', (e) => {
      const pop = $('#ap-pop'); if (!pop || pop.hidden) return;
      if (e.target.closest && (e.target.closest('#ap-pop') || e.target.closest('#res-ap-wrap'))) return;
      closeApPop();
    });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeApPop(); });
    window.addEventListener('resize', () => { const pop = $('#ap-pop'); if (pop && !pop.hidden) positionApPop(); });
    // battle buttons
    $('#b-speed').addEventListener('click', () => { BATTLE.setSpeed(); sfx('click', 0.6); });
    $('#b-pause').addEventListener('click', () => { BATTLE.togglePause(); sfx('click', 0.6); });
    $('#b-auto').addEventListener('click', () => { BATTLE.toggleAuto(); sfx('click', 0.6); });
    const bSkip = $('#b-skip'); if (bSkip) bSkip.addEventListener('click', () => { if (BATTLE.skipToEnd()) sfx('drum2', 0.7); });
    $('#b-duel').addEventListener('click', () => { if (BATTLE.tryDuel()) sfx('gong', 0.8); });
    $$('.cmd-btn.fm').forEach((b) => b.addEventListener('click', () => { BATTLE.setFormation(b.dataset.fm); }));
    // v1.13: 수동 전술 버튼 — 화계 · 고무
    const bFire = $('#b-fire'); if (bFire) bFire.addEventListener('click', () => { if (BATTLE.useFire()) sfx('click', 0.5); });
    const bInsp = $('#b-inspire'); if (bInsp) bInsp.addEventListener('click', () => { if (BATTLE.useInspire()) sfx('click', 0.5); });
    // v1.6: 천하통일 엔딩 컨트롤 — 스킵 / 다시 보기 / 새 게임 시작 / 타이틀로
    const eSkip = $('#end-skip'), eReplay = $('#end-replay'), eNew = $('#end-new'), eTitle = $('#end-title');
    if (eSkip) eSkip.addEventListener('click', () => { sfx('click', 0.7); if (endingFinal) return; showEndingFinal(); });
    if (eReplay) eReplay.addEventListener('click', () => { sfx('click', 0.7); endingFinal = false; playEndingAct(1); });
    if (eNew) eNew.addEventListener('click', () => { sfx('select'); closeEndingCinematic(); openSetup(); AU.playBgm('title'); });
    if (eTitle) eTitle.addEventListener('click', () => { sfx('click'); closeEndingCinematic(); showScreen('scr-title'); AU.playBgm('title'); updateContinueBtn(); });
    updateContinueBtn();
    renderSetup();
    updateSoundButtons();
  }
  function updateContinueBtn() {
    let has = false;
    try { has = !!localStorage.getItem(LS_KEY); } catch (e) {}
    const btn = $('#btn-continue'); if (btn) btn.hidden = !has;
  }

  // v1.7: 2단계 선택 — 1단계 시대(시나리오 7종) → 2단계 군주(해당 시대의 모든 세력)
  let setupStep = 1;
  function scenarioStats(s) {
    const fids = Object.keys(s.factions);
    const officers = fids.reduce((n, fid) => n + s.factions[fid].officers.length, 0);
    const free = (s.free || []).length;
    const playable = (s.playable && s.playable.length) ? s.playable : fids;
    const rulers = playable.map((fid) => D.OFFICERS[D.FACTIONS[fid].ruler].name);
    return { fids, officers, free, playable, rulers };
  }
  function openSetup() {
    setupStep = 1;
    renderSetup();
    showScreen('scr-setup');
    AU.playBgm('title');
    requestAnimationFrame(() => updateSetupScrollHint());
    setTimeout(() => updateSetupScrollHint(), 80);
  }
  function showSetupStep(step) {
    setupStep = step;
    renderSetup();
    requestAnimationFrame(() => updateSetupScrollHint());
  }
  // v1.8: 시대 카드가 잘려 스크롤이 필요할 때 — 하단 페이드 + '▾ 아래로 스크롤' 힌트(스크롤 가능성 명확화)
  let setupHintBound = false;
  function updateSetupScrollHint() {
    if (!setupHintBound) {
      setupHintBound = true;
      const b0 = $('#setup-body');
      if (b0) b0.addEventListener('scroll', () => updateSetupScrollHint(), { passive: true });
      window.addEventListener('resize', () => updateSetupScrollHint());
    }
    const body = $('#setup-body'), hint = $('#setup-scroll-hint'), fade = $('#setup-scroll-fade');
    if (!body || !hint) return;
    const scr = $('#scr-setup'); if (!scr || !scr.classList.contains('active')) { hint.hidden = true; if (fade) fade.hidden = true; return; }
    const can = body.scrollHeight - body.clientHeight > 6;
    const atEnd = body.scrollTop + body.clientHeight >= body.scrollHeight - 6;
    const showMore = can && !atEnd;
    hint.hidden = !can;
    if (fade) fade.hidden = !showMore;
    hint.classList.toggle('more-below', showMore);
    hint.classList.toggle('at-end', can && atEnd);
    const br = body.getBoundingClientRect(), sr = scr.getBoundingClientRect();
    const offBottom = Math.max(0, Math.round(sr.bottom - br.bottom));
    hint.style.bottom = (offBottom + 4) + 'px';
    if (fade) { fade.style.bottom = offBottom + 'px'; fade.style.height = '34px'; }
    const txt = hint.querySelector('.sh-txt');
    const cards = Array.from(document.querySelectorAll('#scenario-list .sc-card'));
    const hiddenN = (setupStep === 1) ? cards.filter((el) => el.getBoundingClientRect().bottom > br.bottom - 2).length : 0;
    if (txt) txt.textContent = showMore ? (hiddenN ? `아래로 스크롤 — 남은 시대 ${hiddenN}개 더 보기` : '아래로 스크롤 — 내용이 더 있습니다') : '▲ 위로 스크롤해 다시 보기';
  }
  function pickValidRuler(sc) {
    const st = scenarioStats(sc);
    if (!st.playable.includes(setupSel.ruler)) setupSel.ruler = st.playable.includes('liubei') ? 'liubei' : st.playable[0];
  }
  function renderSetup() {
    const ids = Object.keys(D.SCENARIOS);
    if (!D.SCENARIOS[setupSel.scenario]) setupSel.scenario = ids[0];
    const sc = D.SCENARIOS[setupSel.scenario];
    const stt = scenarioStats(sc);
    pickValidRuler(sc);
    const scr = $('#scr-setup');
    scr.dataset.step = String(setupStep);
    const tt = $('#setup-title');
    if (tt) tt.innerHTML = setupStep === 1
      ? `천하의 서막 — <b>시대 선택</b> <small>${ids.length}개 시대</small>`
      : `군주 선택 — <b>${sc.short}</b> <small>${sc.year}년 ${sc.month}월</small>`;
    // ---------- 1단계: 시대 카드 7종 ----------
    const scList = $('#scenario-list');
    scList.innerHTML = ids.map((id) => {
      const s = D.SCENARIOS[id];
      const st = scenarioStats(s);
      const mini = st.rulers.length > 6 ? st.rulers.slice(0, 6).join(' · ') + ' 외 ' + (st.rulers.length - 6) + '명' : st.rulers.join(' · ');
      return `<button class="sc-card ${s.id === sc.id ? 'sel' : ''}" data-sc="${s.id}">
        <span class="sc-icon">${s.year}</span>
        <span class="sc-main">
          <span class="sc-name">${s.name}</span>
          <span class="sc-desc">${s.desc}</span>
          <span class="sc-meta"><b>세력 ${st.fids.length}</b> · 거점 30 · 장수 ${st.officers}명${st.free ? ` <em>+ 재야 ${st.free}</em>` : ''}</span>
          <span class="sc-rulers"><span class="rw-full">군주 ${st.rulers.join(' · ')}</span><span class="rw-mini">군주 ${mini}</span></span>
        </span>
      </button>`;
    }).join('');
    scList.querySelectorAll('.sc-card').forEach((b) => b.addEventListener('click', () => {
      sfx('click', 0.7);
      setupSel.scenario = b.dataset.sc;
      pickValidRuler(D.SCENARIOS[setupSel.scenario]);
      setupStep = 2;
      renderSetup();
      const sb0 = $('#setup-body'); if (sb0) sb0.scrollTop = 0;
      updateSetupScrollHint();
    }));
    // ---------- 2단계: 군주 카드 ----------
    const rl = $('#ruler-list');
    rl.innerHTML = stt.playable.map((fid) => {
      const f = D.FACTIONS[fid], r = D.OFFICERS[f.ruler];
      const finfo = sc.factions[fid];
      const cityNames = finfo.cities.map((cid) => D.CITIES.find((c) => c.id === cid).name).join(' · ');
      const offCount = finfo.officers.length;
      return `<button class="ruler-card ${fid === setupSel.ruler ? 'sel' : ''}" data-ruler="${fid}">
        <div class="rc-pt">${ptHTML(r.p, '', r.name)}<span class="rc-fac" style="background:${f.color}">${f.short}</span><span class="rc-diff">${DIFF_STARS[fid] || '★☆☆'}</span></div>
        <div class="rc-info">
          <div class="rc-name">${r.name}</div>
          <div class="rc-title">${r.title}</div>
          <div class="rc-stats"><span>무력<b>${r.s[0]}</b></span><span>지력<b>${r.s[1]}</b></span><span>통솔<b>${r.s[2]}</b></span><span>매력<b>${r.s[3]}</b></span></div>
          <div class="rc-city">거점 <b>${cityNames}</b> · 장수 ${offCount}명 · 금 ${finfo.gold}</div>
        </div>
      </button>`;
    }).join('');
    rl.querySelectorAll('.ruler-card').forEach((b) => b.addEventListener('click', () => { sfx('select', 0.7); setupSel.ruler = b.dataset.ruler; renderSetup(); }));
    const rsec = $('#ruler-sec-label');
    if (rsec) rsec.innerHTML = `2 · 군주 <small>${sc.name} · 세력 ${stt.fids.length} · 거점 30 · 장수 ${stt.officers}명${stt.free ? ` (+재야 ${stt.free})` : ''} · ${stt.playable.length}개 세력 중 선택</small>`;
    const r = D.OFFICERS[D.FACTIONS[setupSel.ruler].ruler];
    const f = D.FACTIONS[setupSel.ruler];
    const finfo = sc.factions[setupSel.ruler];
    $('#setup-summary').innerHTML = setupStep === 1
      ? `<span class="sf-hint">시대를 누르면 <b>군주 선택</b>으로 넘어갑니다 · 7개 시대 (184 ~ 227)</span>`
      : `<b>${sc.name}</b> — 군주 <b style="color:${f.light}">${r.name} (${f.name})</b> · ${TITLE_LINE[setupSel.ruler] || r.title}<br>` +
        `시작 거점 ${finfo.cities.map((cid) => D.CITIES.find((c) => c.id === cid).name).join(', ')} · 장수 ${finfo.officers.length}명 · 금화 ${fmt(finfo.gold)} · 군량 ${fmt(finfo.food)}`;
    // v1.8: 시대 카드 스크롤 힌트 갱신
    if (typeof updateSetupScrollHint === 'function') requestAnimationFrame(() => updateSetupScrollHint());
  }

  // ============================================================
  // NEW GAME
  // ============================================================
  function startNewGame(scenarioId, factionId) {
    const sc = D.SCENARIOS[scenarioId];
    const finfo = sc.factions[factionId];
    const heroId = D.FACTIONS[factionId].ruler;
    const st = {
      v: 2, version: D.VERSION, scenario: scenarioId, faction: factionId, year: sc.year, month: sc.month, turn: 1,
      gold: finfo.gold, food: finfo.food, fame: 30, ap: null, maxAp: null,
      heroId,
      hero: { level: 1, exp: 0, items: (RULER_ITEMS[heroId] || ['shuanggu']).slice(), equip: {} },
      cities: {}, officers: {}, rel: {},
      favor: {}, pendingPrisoners: null, pendingDefenses: [], defenseReports: [],
      merit: {}, unified: false, gameOver: false, unifiedInfo: null,
      selectedCity: finfo.cities[0], tab: 'city',
      flags: { eventQueue: ['petition'], usedEvents: [], lastEventId: null, eventLast: {}, eventLog: [], lvbuLooted: false, tutorialTurns: 0 },
      seed: scenarioId === 's194' ? 20261230 : (scenarioId === 's208' ? 20261231 : 20260000 + (parseInt(String(scenarioId).replace(/\D/g, ''), 10) || 1)), rngCount: 0,
      stats: { battles: 0, battlesWon: 0, captured: 0, recruited: 0, prisoners: 0, defenseWins: 0 },
      history: []
    };
    // 도시
    D.CITIES.forEach((c) => { st.cities[c.id] = { owner: null, troops: 1000, a: c.a, c: c.c, o: c.o, capital: false, governor: null, b: { farm: 0, market: 0, wall: 0, barracks: 0 } }; });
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
      fi.officers.forEach((oid) => {
        const d = D.OFFICERS[oid];
        st.officers[oid] = {
          id: oid, faction: fid, city: null, alive: true,
          bond: fid === factionId ? initBond(heroId, oid) : 20, bonded: false, bondMonth: -1,
          level: 1, exp: 0, weapon: d.weapon || null, mount: d.mount || null
        };
      });
      // v1.1: 시나리오에 명시된 주둔(garrison) 우선 배치 → 나머지 장수는 가장 적은 거점에 고루 분배
      const gar = fi.garrison || {};
      const placed = {};
      fi.cities.forEach((cid) => {
        (gar[cid] || []).forEach((oid) => { if (st.officers[oid] && !placed[oid]) { st.officers[oid].city = cid; placed[oid] = true; } });
      });
      const spare = fi.officers.filter((oid) => !placed[oid]);
      spare.sort((a, b) => (a === fi.officers[0] ? -1 : 0) - (b === fi.officers[0] ? -1 : 0));
      spare.forEach((oid) => {
        let best = fi.cities[0], bc = 1e9;
        fi.cities.forEach((cid) => {
          const n = Object.keys(st.officers).filter((x) => st.officers[x] && st.officers[x].faction === fid && st.officers[x].city === cid).length;
          if (n < bc) { bc = n; best = cid; }
        });
        st.officers[oid].city = best;
      });
      // 성주: 수도엔 군주, 나머지는 그 거점의 첫 장수
      fi.cities.forEach((cid) => {
        const cs = st.cities[cid];
        const list = fi.officers.filter((oid) => st.officers[oid] && st.officers[oid].city === cid);
        cs.governor = list.includes(fi.officers[0]) ? fi.officers[0] : (list[0] || null);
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
    if (sc.wars) (sc.wars || []).forEach(([a, b]) => setWar(a, b));
    else if (scenarioId === 's194') { setWar('caocao', 'lvbu'); setWar('liubiao', 'sunquan'); }
    else { setWar('caocao', 'liubei'); setWar('caocao', 'sunquan'); setWar('caocao', 'liubiao'); setWar('caocao', 'zhanglu'); }
    // v1.7: 시나리오 시작 동맹 (예: 227년 촉한↔오)
    if (sc.allies) (sc.allies || []).forEach(([a, b]) => { if (st.rel[a] && st.rel[a][b] != null && a !== b) { st.rel[a][b] = 'ally'; st.rel[b][a] = 'ally'; } });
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
    st.maxAp = Math.min(8, Math.max(3, 2 + Math.ceil(finfo.cities.length / 2)));
    st.ap = st.maxAp;
    S = st;
    enterGame(true);
  }

  function enterGame(isNew) {
    showScreen('scr-game');
    if (S.tab == null) S.tab = 'city';
    ensureAp();
    $$('#tabs .tab').forEach((x) => x.classList.toggle('active', x.dataset.tab === S.tab));
    renderAll();
    try { MAP.resetView(); MAP.clearFocus(); } catch (e) {}
    // v1.15: 저장 시점에 연결 강조가 켜져 있었다면 불러오기 후에도 같은 선택·강조 상태로 복원
    if (!isNew && S.mapFocus && S.selectedCity && S.cities[S.selectedCity]) {
      try { MAP.focusCity(S.selectedCity); } catch (e) {}
    }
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
    refreshMapTip();      // v1.8: 거점 소유·병력·선택 변경을 지도 툴팁에 즉시 반영(이전 게임 툴팁 잔류 방지)
    updateMapLegend();    // v1.8: 세력 범례를 현재 소유 상태로 갱신
    try { MAP.syncFocusUI(); } catch (e) {}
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
    // v1.1: AP 배지 + 다음 달 강조 · v1.2: 거점 증가 시 AP 성장 안내
    const newMaxAp = calcMaxAp();
    if (S.maxAp == null) { S.maxAp = newMaxAp; }
    else if (newMaxAp > S.maxAp) {
      const gain = newMaxAp - S.maxAp;
      S.maxAp = newMaxAp;
      S.ap = Math.min(newMaxAp, (S.ap == null ? newMaxAp : S.ap) + gain);
      toast(`⚡ 거점이 늘어 월 행동력 +${gain} — AP ${S.ap}/${S.maxAp} (${AP_FORMULA_TXT})`, 'gold');
    } else { S.maxAp = newMaxAp; }
    if (S.ap == null) S.ap = S.maxAp;
    if (S.ap > S.maxAp) S.ap = S.maxAp;
    if (S.ap < 0) S.ap = 0;
    const apWrap = $('#res-ap-wrap'), apEl = $('#res-ap');
    if (apWrap && apEl) {
      apEl.textContent = `AP ${S.ap}/${S.maxAp}`;
      apWrap.classList.toggle('low', S.ap > 0 && S.ap <= 1);
      apWrap.classList.toggle('empty', S.ap <= 0);
      apWrap.classList.toggle('bump', false);
      apWrap.title = `월간 행동력(AP) — ${AP_FORMULA_TXT} · 눌러서 부여 공식 보기`;
    }
    const et = $('#btn-endturn');
    // v1.6: 천하통일(게임 종료) 후에는 "다음 달" 진행을 완전히 막는다
    const ended = !!(S.unified || S.gameOver);
    if (ended) {
      et.disabled = true; et.classList.add('ended'); et.classList.remove('ap-empty', 'ready', 'garrison-warn');
      et.innerHTML = '👑 천하통일'; et.title = '천하통일 — 엔딩이 열려 있다';
      return;
    }
    et.disabled = false; et.classList.remove('ended');
    et.classList.toggle('ap-empty', S.ap <= 0);
    et.classList.toggle('ready', S.turn <= 2 && S.ap > 0);
    // v1.4: 주둔 0명 거점이 있으면 다음 달 버튼에 경고 배지 · v1.8: 병력 0명 무방비 거점도 포함
    const undefG = undefendedCities();
    et.classList.toggle('garrison-warn', undefG.length > 0);
    et.innerHTML = undefG.length ? `다음 달 ▶<span class="et-warn">⚠${undefG.length}</span>` : '다음 달 ▶';
    et.title = undefG.length ? `${undefG.map((u) => D.CITIES.find((x) => x.id === u.cid).name + (u.noOff && u.noTroop ? '(장수·병력 0)' : (u.noOff ? '(장수 0)' : '(병력 0)'))).join(' · ')} — 다음 달 전 경고 확인` : '';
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
  // v1.14: 연결 거점 바로가기 칩 — 아군·적·동맹 관계를 한눈에, 누르면 바로 선택/출진
  function neighborCatOf(oa, ob) {
    const my = S.faction;
    if (oa === my && ob === my) return 'move';
    if ((oa === my) !== (ob === my)) {
      const other = oa === my ? ob : oa;
      const rel = ((S.rel && S.rel[my]) || {})[other] || 'neutral';
      return rel === 'ally' ? 'ally' : 'attack';
    }
    return 'other';
  }
  // v1.15: 칩 표기를 '내 관점 소유자 + 실제 클릭 동작'으로 통일 — 툴팁(title)도 실제 동작과 1:1 대조
  //   · 내 거점 선택: 내 거점 ⇄(거점 보기) · 공격 ⚔(클릭=출진 화면) · 동맹 🤝(거점 보기)
  //   · 타 세력 거점 선택: 내 거점(출진) ⇄(클릭=내 거점 보기) · 적/중립/동맹(거점 보기)
  function neighborChipsHTML(cid, cs, neighbors) {
    const my = S.faction;
    const viewMine = cs.owner === my;
    const viewRel = viewMine ? 'self' : (((S.rel && S.rel[my]) || {})[cs.owner] || 'neutral');
    const rows = (neighbors || []).map((n) => {
      const ob = n.cs ? n.cs.owner : null;
      const rel = ((S.rel && S.rel[my]) || {})[ob] || 'neutral';
      let cat, tag, ic, title;
      if (ob === my) {
        cat = 'move';
        if (viewMine) { tag = '내 거점'; ic = '⇄'; title = `${n.c.name} · 내 거점 — 클릭=거점 보기 (선택 이동)`; }
        else if (viewRel === 'ally') { tag = '내 거점'; ic = '⇄'; title = `${n.c.name} · 내 거점 — 클릭=거점 보기 (동맹 거점에서는 출진할 수 없음)`; }
        else { tag = '내 거점(출진)'; ic = '⚔'; title = `${n.c.name} · 내 거점 — 클릭=거점 보기 (이 거점에서 출진 가능)`; }
      } else if (rel === 'ally') {
        cat = 'ally'; tag = '동맹'; ic = '🤝'; title = `${n.c.name} · 동맹 거점 — 클릭=거점 보기 (공격할 수 없음)`;
      } else if (viewMine) {
        cat = 'attack'; tag = '공격'; ic = '⚔'; title = `${n.c.name} · 공격 가능 — 클릭=출진 화면 (${n.c.name} 공격)`;
      } else {
        cat = 'other'; tag = rel === 'war' ? '적' : '중립'; ic = ''; title = `${n.c.name} · ${tag} 거점 — 클릭=거점 보기`;
      }
      return `<button class="nb-chip nb-${cat}" data-nb="${n.nid}" data-nb-cat="${cat}" title="${escAttr(title)}"><span class="nb-txt"><b>${n.c.name}</b> · ${tag}${ic ? ' ' + ic : ''}</span></button>`;
    }).join('');
    const headHint = viewMine ? '공격 칩=출진 화면 · 그 외=거점 보기' : '칩=거점 보기 · 지도 연결 강조';
    return `<div class="nb-box" id="nb-box">
      <div class="nb-head"><span>🔗 연결 거점 (${(neighbors || []).length}곳)</span><small>${headHint}</small></div>
      <div class="nb-chips">${rows}</div>
    </div>`;
  }
  function selectCityFromChip(nid) {
    if (!S || !S.cities[nid]) return;
    S.selectedCity = nid; S.tab = 'city';
    renderAll();
    try { MAP.focusCity(nid, { center: true }); } catch (e) {}
  }
  function onNeighborChip(nid, cat) {
    if (!S || !S.cities[nid]) return;
    const src = S.selectedCity;
    const scs = S.cities[src];
    const nc = D.CITIES.find((c) => c.id === nid);
    if (cat === 'attack' && scs && scs.owner === S.faction) {
      // 내 거점 패널의 적 칩 → 바로 출진 모달 (대상을 그 적 거점으로 세팅)
      if (isGameEnded()) { blockEndedAction(); return; }
      if (S.ap < 1) { toast(AP_EMPTY_MSG, 'bad'); selectCityFromChip(nid); return; }
      const ready = officersAt(src, S.faction).length > 0 && scs.troops >= 350;
      if (ready) {
        openSortieModal(src);
        if (sortieDraft) { sortieDraft.target = nid; renderSortieModal(); }
        return;
      }
      toast('이 거점에서는 지금 출진할 수 없다 — 적 거점을 선택했다', 'bad');
      selectCityFromChip(nid);
      return;
    }
    selectCityFromChip(nid);
    if (cat === 'ally' && nc && scs && scs.owner === S.faction) toast(`${nc.name} — 동맹 거점. 공격할 수 없습니다.`, 'good');
  }
  // v1.3: 병영 단계 포함 최대 병력
  function cityB(cs) { return (cs && cs.b) || { farm: 0, market: 0, wall: 0, barracks: 0 }; }
  function cityMaxT(cid) {
    const c = D.CITIES.find((x) => x.id === cid);
    const cs = S.cities[cid];
    return c.maxT + 500 * (cityB(cs).barracks || 0);
  }
  // v1.4: 건설·증축 단계별 금화·군량 비용 (단계 0→Lv.1, 1→Lv.2, 2→Lv.3 · 배수 1 · 1.8 · 2.8)
  function bldCost(bd, lv) {
    const mul = (D.BUILDING_COST_MUL || [1, 1.8, 2.8])[clamp(lv, 0, 2)] || 1;
    return { gold: Math.round(bd.gold * mul), food: Math.round(bd.food * mul) };
  }
  // v1.15: 선택 없음 상태 — 우측 상세 패널 대기 화면
  function cityEmptyHTML() {
    return `<div class="city-empty" id="city-empty">
      <div class="ce-ico">🗺</div>
      <div class="ce-title">거점을 선택해 주세요</div>
      <div class="ce-sub">지도에서 거점을 누르면 상세 정보와 내정·출진 명령이 열립니다.</div>
      <div class="ce-tip">빈 바탕을 누르거나 <b>✕ 선택 해제</b>를 누르면 이 화면으로 돌아옵니다.</div>
    </div>`;
  }
  function cityPanelHTML() {
    const cid = S.selectedCity;
    if (!cid || !S.cities[cid]) return cityEmptyHTML();
    const c = D.CITIES.find((x) => x.id === cid);
    const cs = S.cities[cid];
    const cb = cityB(cs);
    const maxT = cityMaxT(cid);
    const fac = D.FACTIONS[cs.owner];
    const mine = cs.owner === S.faction;
    const ownerRel = mine ? 'self' : (((S.rel && S.rel[S.faction]) || {})[cs.owner] || 'neutral');
    const govId = cs.governor && S.officers[cs.governor] && S.officers[cs.governor].faction === cs.owner ? cs.governor : null;
    const gov = govId ? D.OFFICERS[govId] : null;
    const freeHere = S.officers && Object.keys(S.officers).filter((id) => S.officers[id].faction === 'free' && S.officers[id].city === cid && S.officers[id].alive);
    const neighbors = D.CITY_NEIGHBORS[cid].map((nid) => ({ c: D.CITIES.find((x) => x.id === nid), cs: S.cities[nid], nid }));
    const enemyAdj = neighbors.filter((n) => n.cs.owner !== cs.owner && (S.rel[cs.owner] || {})[n.cs.owner] !== 'ally');
    const troopPct = clamp(cs.troops / maxT * 100, 0, 100);
    let h = '';
    h += `<div class="city-head">
      <div class="city-emblem" style="background:linear-gradient(160deg, ${fac.color}, ${fac.dark})">${fac.emblem}</div>
      <div class="city-title"><div class="ct-name">${c.name} <span style="font-size:13px;color:var(--muted);font-family:var(--sans);font-weight:400">${c.hanzi}</span></div>
      <div class="ct-sub"><span class="chip owner" style="background:${fac.color}">${fac.name}</span><span>${c.terrain}</span>${cs.capital ? '<span class="chip" style="color:#ffe08a;border-color:#b98a32">수도</span>' : ''}${mine ? '' : (ownerRel === 'ally' ? '<span class="chip" style="color:#9fe6c4;border-color:#2f6b58">🤝 동맹 거점</span>' : '<span class="chip" style="color:#ff9c86;border-color:#8c3a2a">적 거점</span>')}</div></div>
    </div>`;
    // v1.14: 연결 거점 바로가기 칩 (패널 상단)
    h += neighborChipsHTML(cid, cs, neighbors);
    if (gov) h += `<div class="city-gov">${ptHTML(gov.p, '', gov.name)}<div class="cg-txt">성주 · <b>${gov.name}</b> <span style="color:var(--gold)">${gov.title}</span><br>${statNums(govId)}</div></div>`;
    // v1.5: 거점 내 주둔 장수 전체 목록 (성주 배지·초상화·이름·무/지/통·병력·상태) — 카드 탭 → 장수 상세 정보 모달
    h += garrisonListHTML(cid, cs.owner, mine);
    h += `<div class="stat-row stat-a"><span class="st-lbl">🌾 농업</span><span class="st-bar"><i style="width:${cs.a}%"></i></span><span class="st-val">${cs.a}<small> /100</small></span></div>`;
    h += `<div class="stat-row stat-c"><span class="st-lbl">💰 상업</span><span class="st-bar"><i style="width:${cs.c}%"></i></span><span class="st-val">${cs.c}<small> /100</small></span></div>`;
    h += `<div class="stat-row stat-o"><span class="st-lbl">❤ 치안</span><span class="st-bar"><i style="width:${cs.o}%"></i></span><span class="st-val">${cs.o}<small> /100</small></span></div>`;
    h += `<div class="stat-row stat-t"><span class="st-lbl">⚔ 병력</span><span class="st-bar"><i style="width:${troopPct}%"></i></span><span class="st-val">${fmt(cs.troops)}<small> /${fmt(maxT)}</small></span></div>`;
    const bldList = Object.values(D.BUILDINGS).filter((bd) => (cb[bd.key] || 0) > 0);
    h += `<div class="bld-row">${bldList.length ? bldList.map((bd) => `<span class="bld-chip">${bd.icon} ${bd.name} <b>Lv.${cb[bd.key]}</b></span>`).join('') : '<span class="bld-chip none">🏗 건물 없음 — 건설로 거점을 키우시오</span>'}</div>`;
    if (mine) {
      const apOut = S.ap < 1;
      const apLockCls = apOut ? ' ap-locked' : '';
      const myCityCount = myCities().length;
      const hereOffs = officersAt(cid, S.faction).length;
      // v1.4: 주둔 0 경고 배지
      const emptyGarrison = hereOffs === 0;
      if (emptyGarrison) h += `<div class="garrison-warn-box" id="garrison-warn-box">⚠ <b>주둔 장수 0명</b> — 이 거점을 지킬 장수가 없습니다. 다음 달로 넘어가면 적의 침공에 그대로 함락될 수 있습니다. <b>장수 이동</b>으로 배치하세요.</div>`;
      // v1.8: 병력 0명 무방비 거점 경고
      if (cs.troops <= 0) h += `<div class="garrison-warn-box" id="garrison-troop-warn-box">⚠ <b>병력 0명</b> — 방어할 병력이 없습니다. 적이 침공하면 저항 없이 그대로 함락됩니다. <b>징병</b>이나 다른 거점의 <b>장수 이동</b>으로 병력을 채우세요.</div>`;
      const bCost0 = bldCost(D.BUILDINGS.farm, cb.farm || 0);
      h += `<div class="act-grid">`;
      h += actBtn('agri', '🌾', '농업 개발', `금화 120 · 농업 +6~9 · ⚡0`, S.gold < 120 || cs.a >= 100, false);
      h += actBtn('comm', '💰', '상업 개발', `금화 120 · 상업 +6~9 · ⚡0`, S.gold < 120 || cs.c >= 100, false);
      h += actBtn('order', '❤', '치안 강화', `금화 100 · 치안 +7~10 · ⚡0`, S.gold < 100 || cs.o >= 100, false);
      h += actBtn('draft', '⚔', '징병', `금 150·식 200 · 병력 +${800 + 150 * (cb.barracks || 0)} · ⚡1`, S.gold < 150 || S.food < 200 || cs.troops >= maxT - 20, apOut);
      h += actBtn('build', '🏗', '건설·증축', `금화 ${fmt(bCost0.gold)}~ · 농지·시장·성벽·병영 · ⚡0`, S.gold < bCost0.gold, false);
      h += actBtn('recruit', '📜', `재야 등용 (${freeHere.length})`, freeHere.length ? '금화 80 · 인재를 부른다 · ⚡1' : '이 거점에 재야 없음', freeHere.length === 0 || S.gold < 80, apOut);
      h += actBtn('move', '⇄', '장수 이동', myCityCount < 2 ? '보유 거점 2곳 이상 필요' : (hereOffs ? `주둔 ${hereOffs}명 중 선택 이동 · ⚡1` : '이 거점에 주둔 장수 없음'), myCityCount < 2 || hereOffs === 0, apOut);
      const noGarrison = hereOffs === 0;
      // v1.8: 출진 버튼 비활성 사유를 명확히 — 버튼 안 문구 + 툴팁(title) + 클릭 토스트
      const endedNow = !!(S.unified || S.gameOver);
      const adjAllAlly = enemyAdj.length === 0 && neighbors.some((n) => n.cs.owner !== cs.owner && (S.rel[S.faction] || {})[n.cs.owner] === 'ally');
      const blockReasons = [];
      if (endedNow) blockReasons.push('천하통일 — 진행 종료');
      if (noGarrison) blockReasons.push('주둔 장수 0명 — 장수를 먼저 배치해야 합니다');
      if (enemyAdj.length === 0) blockReasons.push(adjAllAlly ? '인접 거점이 모두 동맹 — 공격할 대상이 없습니다' : '인접한 적 거점이 없습니다');
      if (cs.troops < 350) blockReasons.push(`병력 부족 (${fmt(cs.troops)}명 · 최소 350명 필요)`);
      const apReason = apOut ? '행동력(AP) 부족 — 다음 달에 회복됩니다' : '';
      const sortieBlocked = blockReasons.length > 0;
      const allReasons = blockReasons.concat(apReason ? [apReason] : []);
      const subTxt = sortieBlocked
        ? `⚠ 출진 불가 — ${blockReasons.join(' · ')}${apReason ? ' · ' + apReason : ''}`
        : (enemyAdj.length ? `인접 적: ${enemyAdj.map((n) => n.c.name).join(' · ')} · ⚡1${apReason ? ' · ⚠ ' + apReason : ''}` : '');
      h += `<button class="act wide ${enemyAdj.length ? 'war' : ''}${apLockCls}${sortieBlocked ? ' is-blocked' : ''}" data-act="sortie" data-reason="${escAttr(allReasons.join(' · '))}" title="${escAttr(sortieBlocked ? '출진 불가 사유: ' + allReasons.join(' · ') : (apReason ? apReason : '출진 — 인접한 적 거점을 공격합니다 (⚡1)'))}" aria-label="출진${sortieBlocked ? ' 불가: ' + escAttr(blockReasons.join(', ')) : ''}" ${apOut && !sortieBlocked ? 'data-ap-lock="1"' : ''} ${sortieBlocked ? 'disabled' : ''}>
        <div><div class="a-name">⚔ 출진${sortieBlocked ? ' <span class="a-lock-tag">사유</span>' : ''}</div><div class="a-cost">${subTxt}</div></div><span class="a-ico">🚩</span></button>`;
      h += `</div>`;
      h += `<div class="city-foot">월 수입 예상 — 금화 +${fmt(calcIncome().gold)}, 군량 ${calcIncome().food >= 0 ? '+' : ''}${fmt(calcIncome().food)} · 월 행동력 <b>⚡${S.maxAp}</b>점 — 공식 <b>${AP_FORMULA_TXT}</b> (현재 거점 ${myCityCount}곳) · 개발·건설 <b>⚡0</b> · 징병·등용·이동·교유·외교·출진 <b>⚡1</b>.</div>`;
    } else {
      h += `<div class="guide-box">이곳은 <b>${fac.name}</b>의 거점.${ownerRel === 'ally' ? ' <b>동맹 거점</b> — 공격할 수 없습니다.' : ''} 아군 거점을 선택하면 내정과 출진을 펼칠 수 있습니다.<br>인접 거점: ${neighbors.map((n) => `${n.c.name}(${D.FACTIONS[n.cs.owner] ? D.FACTIONS[n.cs.owner].short : '?'})`).join(' · ')}</div>`;
    }
    return h;
  }
  function actBtn(act, ico, name, cost, disabled, apOut) {
    const lock = apOut && !disabled;
    return `<button class="act${lock ? ' ap-locked' : ''}" data-act="${act}"${lock ? ' data-ap-lock="1"' : ''} ${disabled ? 'disabled' : ''}><span class="a-ico">${ico}</span><span class="a-name">${name}</span><span class="a-cost">${cost}</span></button>`;
  }

  // ---------- v1.5: 거점 주둔 장수 목록 · 장수 상세 정보 모달 ----------
  // v1.9: 거점 주둔 장수별 병력 표시값 — 장수별로 따로 저장된 병력이 아니라 '현재 거점 총병력(cs.troops)'을
  //       주둔 장수 전원에게 가중치(군주·성주 1.55배)로 나눈 값이다. 합계는 항상 거점 총병력과 정확히 일치하며,
  //       장수가 합류(등용)·이동하면 같은 총병력이라도 1인당 표시가 다시 나뉜다. (출전 당시 분배와는 기준이 다름)
  function garrisonAlloc(cid, fid) {
    const cs = S.cities[cid];
    const total = Math.max(0, Math.round(cs.troops || 0));
    const ids = officersAt(cid, fid);
    const fac = D.FACTIONS[fid] || {};
    const ws = ids.map((id) => ((id === fac.ruler || id === cs.governor) ? 1.55 : 1.0));
    const alloc = D.splitByWeight(ws, total);   // v1.11: 단일 배분 함수
    return ids.map((id, i) => ({ id, men: alloc[i] }));
  }
  function garrisonListHTML(cid, fid, mine) {
    const cs = S.cities[cid];
    if (!cs) return '';
    const rows = garrisonAlloc(cid, fid);
    if (!rows.length) return mine ? '' : `<div class="guide-box">주둔 장수 없음 — 무주지.</div>`;
    const fac = D.FACTIONS[fid] || {};
    const rulerId = fac.ruler;
    const total = Math.max(0, Math.round(cs.troops || 0));
    const sumMen = rows.reduce((a, r) => a + r.men, 0);
    const cmdN = rows.filter((r) => r.id === cs.governor || r.id === rulerId).length;
    let h = `<div class="sec-h gar-h"><span>${mine ? '🏯 주둔 장수' : '🔭 정찰 — 주둔 장수'} <b class="gar-cnt">${rows.length}</b>명</span><small>${mine ? '눌러서 상세 정보' : '적 정보 공개'}</small></div>`;
    // v1.9: 표시 기준 명시 — 전투 직후 등 장수 수가 바뀌면 1인당 숫자가 달라지는 이유를 바로 보이게
    h += `<div class="gar-basis" id="gar-basis" title="출전 당시의 부대별 분배가 아니라, 현재 거점 총병력 ${fmt(total)}을 주둔 장수 ${rows.length}명에게 군주·성주 1.55배 가중으로 재분배한 표시값입니다.">📌 <b>표시 기준 — 거점 총병력 ${fmt(total)} 재분배</b> · 주둔 장수 ${rows.length}명${cmdN ? `(★군주·성주 ${cmdN}명 ×1.55배)` : ''} 합계 <b>${fmt(sumMen)}</b> = 병력 ${fmt(total)}${sumMen === total ? ' ✓' : ' ⚠'}<br><span>전투 후에는 생존 총병력이 그때의 주둔 장수(합류·이동 포함) 수로 다시 나뉘므로, 출전 당시 분배와 숫자가 달라 보일 수 있습니다.</span></div>`;
    h += `<div class="gar-list">`;
    rows.forEach(({ id, men }) => {
      const d = D.OFFICERS[id], o = S.officers[id], t = D.TYPES[d.t];
      const isGov = cs.governor === id;
      const isRuler = rulerId === id;
      const isCmd = isGov || isRuler;
      const stats = officerStatsOf(id);
      const duty = isGov ? '성주 · 성벽 수비 지휘' : (isRuler ? '군주 · 친정 대기' : '주둔 대기');
      h += `<button class="gar-off${isCmd ? ' cmd' : ''}" data-officer="${id}" data-gar-city="${cid}">
        <span class="gar-pt">${ptHTML(d.p, '', d.name)}</span>
        <span class="gar-main">
          <span class="gar-top"><b>${d.name}</b>${isGov ? '<span class="gar-badge gov">성주</span>' : ''}${isRuler ? '<span class="gar-badge ruler">군주</span>' : ''}<span class="gar-type" style="color:${t.color};border-color:${t.color}">${t.icon}${t.name}</span>${o.bonded ? '<span class="gar-badge ally">🤝</span>' : ''}</span>
          <span class="gar-stats"><span>무 <b>${stats.wuli}</b>${stats.wuli !== d.s[0] ? `<small class="stat-b">(${d.s[0]}+${stats.wuli - d.s[0]})</small>` : ''}</span><span>지 <b>${stats.zhili}</b>${stats.zhili !== d.s[1] ? `<small class="stat-b">(${d.s[1]}+${stats.zhili - d.s[1]})</small>` : ''}</span><span>통 <b>${stats.tongsu}</b>${stats.tongsu !== d.s[2] ? `<small class="stat-b">(${d.s[2]}+${stats.tongsu - d.s[2]})</small>` : ''}</span></span>
          <span class="gar-duty" title="현재 거점 총병력 ${fmt(total)}을 주둔 장수 ${rows.length}명에게 가중 분배한 표시값">병력 <b>${fmt(men)}</b>${isCmd ? ' <em class="gar-cmd">★1.55배</em>' : ''} · ${duty}</span>
        </span>
        <span class="gar-more">›</span></button>`;
    });
    h += `</div>`;
    if (!mine) h += `<div class="gar-scout-note">정찰 정보 — 적 주둔 장수·병력은 출진 전 공개되는 정보입니다. 카드를 눌러 장수 상세 정보를 확인하세요.</div>`;
    return h;
  }
  function officerStatsOf(oid) {
    const d = D.OFFICERS[oid], o = S.officers[oid] || {};
    if (oid === S.heroId) return heroStats();
    const lv = (o.level || 1) - 1;
    return { wuli: d.s[0] + lv * 2, zhili: d.s[1] + lv, tongsu: d.s[2] + lv * 2, meili: d.s[3] };
  }
  // v1.6: 능력치 표기 통일 — 모든 화면이 officerStatsOf(레벨·장비 보너스 포함) 결과를 쓰고, 보너스가 있으면 (기본 N+보너스) 병기
  function statNums(oid, withMeili) {
    const b = (D.OFFICERS[oid] && D.OFFICERS[oid].s) || [0, 0, 0, 0];
    const st = officerStatsOf(oid);
    const arr = [['무', st.wuli, b[0]], ['지', st.zhili, b[1]], ['통', st.tongsu, b[2]]];
    if (withMeili) arr.push(['매', st.meili, b[3]]);
    return arr.map(([k, v, base]) => `${k} ${v}${v !== base ? `(기본 ${base}+${v - base})` : ''}`).join(' · ');
  }
  function officerEquipList(oid) {
    const o = S.officers[oid] || {}; const out = [];
    if (oid === S.heroId) {
      [['weapon', '무기'], ['mount', '명마'], ['book', '보물']].forEach(([sl, lbl]) => {
        const id = S.hero.equip[sl]; if (id && D.ITEMS[id]) out.push(Object.assign({ slot: sl, slotName: lbl }, D.ITEMS[id]));
      });
      return out;
    }
    if (o.weapon && D.ITEMS[o.weapon]) out.push(Object.assign({ slot: 'weapon', slotName: '무기' }, D.ITEMS[o.weapon]));
    if (o.mount && D.ITEMS[o.mount]) out.push(Object.assign({ slot: 'mount', slotName: '명마' }, D.ITEMS[o.mount]));
    return out;
  }
  function openOfficerModal(oid) {
    const d = D.OFFICERS[oid], o = S.officers[oid];
    if (!d || !o) return;
    const city = o.city ? D.CITIES.find((c) => c.id === o.city) : null;
    const cs = city ? S.cities[city.id] : null;
    const fac = o.faction !== 'free' ? D.FACTIONS[o.faction] : null;
    const facName = fac ? fac.name : '재야';
    const mine = o.faction === S.faction;
    const isGov = !!(cs && cs.governor === oid);
    const isRuler = !!(fac && fac.ruler === oid);
    const t = D.TYPES[d.t];
    const st = officerStatsOf(oid);
    const eq = officerEquipList(oid);
    const birth = (D.BIRTH && D.BIRTH[oid]) || '미상';
    const tier = D.BOND_TIERS[bondTierOf(o.bond || 0)];
    const pct = (v) => clamp(Math.round(v), 0, 130) / 130 * 100;
    const statRow = (lbl, val, cls, base) => `<div class="offm-stat"><span class="os-lbl">${lbl}</span><span class="os-bar"><i class="${cls}" style="width:${pct(val)}%"></i></span><span class="os-val">${val}${val !== base ? `<small>(${base}+${val - base})</small>` : ''}</span></div>`;
    const adjMine = city ? (D.CITY_NEIGHBORS[city.id] || []).filter((nid) => S.cities[nid].owner === S.faction && S.cities[nid].troops >= 350).sort((a, b) => S.cities[b].troops - S.cities[a].troops)[0] : null;
    const canAttackHere = !mine && !!adjMine && cs && cs.owner && cs.owner !== S.faction && (S.rel[S.faction][cs.owner] || 'neutral') !== 'ally';
    const traits = [];
    if (isRuler) traits.push('👑 군주 — 세력의 주인');
    if (isGov) traits.push('🏯 성주 — 이 거점의 수성 지휘');
    if (o.bonded || (mine && bondTierOf(o.bond || 0) >= 3)) traits.push('🤝 의형제 — 합동 전투 공격 +15% · 사기 회복');
    eq.forEach((e) => traits.push(`${e.icon} ${e.slotName} ${e.name} — ${e.desc}`));
    const body = `<div class="offm">
      <div class="offm-top">
        <div class="offm-pt">${ptHTML(d.p, 'offm-big', d.name)}</div>
        <div class="offm-info">
          <div class="offm-name">${d.name} <span class="offm-hz">${d.hanzi || ''}</span></div>
          <div class="offm-tags">
            <span class="chip owner" style="background:${fac ? fac.color : '#5a5040'}">${facName}</span>
            <span class="chip" style="color:${t.color};border-color:${t.color}">${t.icon} ${t.name}</span>
            ${isRuler ? '<span class="chip gold">군주</span>' : ''}${isGov ? '<span class="chip gold">성주</span>' : ''}
          </div>
          <div class="offm-desc">${d.title} · 생몰년 <b>${birth}</b><br>${facName} 소속 · ${city ? `<b>${city.name}</b> 주둔` : '거처 없음'} · Lv.${o.level || 1}${mine && !isRuler ? ` · 호감도 <b>${o.bond || 0}</b> (${tier.name})` : ''}</div>
        </div>
      </div>
      <div class="offm-stats">${statRow('무력', st.wuli, 'wu', d.s[0])}${statRow('지력', st.zhili, 'ji', d.s[1])}${statRow('통솔', st.tongsu, 'tong', d.s[2])}${statRow('매력', st.meili, 'me', d.s[3])}</div>
      <div class="sec-h"><span>보유 장비 · 특성</span><small>${eq.length}종</small></div>
      <div class="offm-traits">${traits.length ? traits.map((x) => `<span class="equip-chip">${x}</span>`).join('') : '<span class="equip-chip">특성 없음 — 장비 없음</span>'}</div>
      ${city ? `<div class="offm-loc">현재 거점 — <b>${city.name}</b> <small>${city.hanzi || ''}</small> · ${cs && cs.owner && D.FACTIONS[cs.owner] ? D.FACTIONS[cs.owner].name : ''} · 병력 ${fmt(cs.troops)} · 성벽 Lv.${cityB(cs).wall || 0}</div>` : ''}
      <div class="offm-rule">${mine ? '출전 부대는 최대 4부대 — 성주·군주가 우선 편성됩니다. 주둔 중인 거점은 카드의 병력 비중대로 수비를 나눕니다.' : '적 거점의 주둔 정보는 정찰 공개 범위입니다.'}</div>
    </div>`;
    const footBtns = [];
    if (mine && city && cs && cs.owner === S.faction) {
      const canMove = myCities().length >= 2;
      const enemyAdj = (D.CITY_NEIGHBORS[city.id] || []).filter((nid) => S.cities[nid].owner !== S.faction && (S.rel[S.faction][S.cities[nid].owner] || 'neutral') !== 'ally');
      footBtns.push(`<button class="btn btn-dark btn-sm" id="ofm-move" ${canMove ? '' : 'disabled'}>⇄ 이동</button>`);
      footBtns.push(`<button class="btn btn-dark btn-sm" id="ofm-sortie" ${(enemyAdj.length && cs.troops >= 350) ? '' : 'disabled'}>⚔ 출진</button>`);
      if (oid === S.heroId) footBtns.push(`<button class="btn btn-dark btn-sm" id="ofm-equip">🎽 장비 교체</button>`);
    }
    if (canAttackHere) footBtns.push(`<button class="btn btn-gold btn-sm" id="ofm-attack">⚔ 이 거점 공략 (${D.CITIES.find((c) => c.id === adjMine).name}에서)</button>`);
    footBtns.push(`<button class="btn btn-gold btn-sm" id="ofm-close">닫기</button>`);
    openModal({
      title: `${d.name} — 장수 정보`, tag: `${facName} · ${d.title}`, body, closable: true,
      foot: footBtns.join(''),
      onMount: () => {
        const bind = (id, fn) => { const el = document.getElementById(id); if (el) el.addEventListener('click', fn); };
        bind('ofm-close', () => { sfx('click', 0.6); closeModal(); });
        bind('ofm-move', () => { closeModal(); S.selectedCity = city.id; S.tab = 'city'; renderAll(); openMoveModal(city.id); });
        bind('ofm-sortie', () => { closeModal(); S.selectedCity = city.id; S.tab = 'city'; renderAll(); openSortieModal(city.id); });
        bind('ofm-equip', () => { closeModal(); openEquipModal(); });
        bind('ofm-attack', () => {
          closeModal(); S.selectedCity = adjMine; S.tab = 'city'; renderAll(); openSortieModal(adjMine);
          if (sortieDraft) { sortieDraft.target = city.id; renderSortieModal(); }
        });
      }
    });
    sfx('select', 0.6);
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
          <button class="bond-btn" data-act="shop-open">🛒 장비 상점</button>
        </div>
      </div></div>`;
    const offs = officersOf(S.faction).filter((id) => id !== S.heroId);
    offs.sort((a, b) => (S.officers[b].bond - S.officers[a].bond) || (D.OFFICERS[b].s[0] - D.OFFICERS[a].s[0]));
    h += `<div class="sec-h"><span>휘하 장수 ${offs.length}명</span><small>호감도 90 → 의형제 · 교유 각 ⚡1</small></div>`;
    const apOut = S.ap < 1;
    offs.forEach((id) => {
      const o = S.officers[id], d = D.OFFICERS[id], t = D.TYPES[d.t];
      const tier = bondTierOf(o.bond);
      const tierInfo = D.BOND_TIERS[tier];
      const canBond = o.bondMonth !== S.turn;
      const bonded = o.bonded || tier >= 3;
      h += `<div class="off-row">${ptHTML(d.p, '', d.name)}
        <div class="off-main">
          <div class="off-top"><b>${d.name}</b><span class="tbadge" style="color:${t.color};border-color:${t.color}">${t.icon} ${t.name}</span><span style="font-size:10px;color:var(--gold)">${d.title}</span><span class="lv">${S.cities[o.city] ? D.CITIES.find((c) => c.id === o.city).name : ''} · Lv.${o.level || 1}</span></div>
          <div class="off-stats"><span>${statNums(id, true)}</span></div>
          <div class="bond-line"><span class="bond-tier" style="color:${tierInfo.color}">${tierInfo.name}</span><span class="bond-bar"><i style="width:${clamp(o.bond, 0, 100)}%;background:${tierInfo.color}"></i></span><span style="color:var(--muted)">${o.bond}</span></div>
          ${bonded ? `<div class="bond-acts"><span class="bonded-tag">🤝 의형제 · 합동 전투 공격 +15% · 사기 회복</span></div>`
            : (canBond ? `<div class="bond-acts">
                <button class="bond-btn${apOut ? ' ap-locked' : ''}" data-act="bond" data-kind="talk" data-off="${id}" ${apOut ? 'data-ap-lock="1"' : ''}>💬 담소 (+5~8) ⚡1</button>
                <button class="bond-btn${apOut && S.gold >= 60 ? ' ap-locked' : ''}" data-act="bond" data-kind="feast" data-off="${id}" ${S.gold < 60 ? 'disabled' : (apOut ? 'data-ap-lock="1"' : '')}>🍶 주연 (금 60 · +13~17) ⚡1</button>
                <button class="bond-btn${apOut ? ' ap-locked' : ''}" data-act="bond" data-kind="train" data-off="${id}" ${apOut ? 'data-ap-lock="1"' : ''}>⚔ 수련 (+4~6 · 경험) ⚡1</button>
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
    let h = `<div class="sec-h"><span>천하 세력</span><small>명성 ${S.fame} · 금화 ${fmt(S.gold)} · ⚡AP ${S.ap}/${S.maxAp}</small></div>`;
    const apOut = S.ap < 1;
    const favor = S.favor || {};
    facs.forEach((fid) => {
      const f = D.FACTIONS[fid], r = D.OFFICERS[f.ruler];
      const rel = S.rel[S.faction][fid] || 'neutral';
      const cities = citiesOf(fid).length, tr = totalTroopsOf(fid);
      const relTxt = rel === 'ally' ? '동맹' : (rel === 'war' ? '교전' : '중립');
      const fv = favor[fid] || 0;
      const grudge = (S.grudge && S.grudge[fid]) || 0;
      h += `<div class="dip-row">${ptHTML(r.p, '', r.name)}
        <div class="dip-main">
          <div class="dip-name"><span style="color:${f.light}">${f.name}</span><span class="rel-chip rel-${rel}">${relTxt}</span></div>
          <div class="dip-meta">군주 ${r.name} · 거점 ${cities}곳 · 병력 ${fmt(tr)}${fv ? ` · <span style="color:#f2b8c6">호감 +${fv}</span>` : ''}${grudge ? ` · <span style="color:#ff9c86">원한 ${grudge}</span>` : ''}</div>
        </div>
        <div class="dip-acts">
          <button class="bond-btn${apOut && S.gold >= 200 ? ' ap-locked' : ''}" data-act="dip-gift" data-fid="${fid}" ${S.gold < 200 ? 'disabled' : (apOut ? 'data-ap-lock="1"' : '')}>🎁 선물 (금 200 · ⚡1)</button>
          ${rel === 'neutral' ? `<button class="bond-btn${apOut && S.gold >= 200 ? ' ap-locked' : ''}" data-act="dip-ally" data-fid="${fid}" ${S.gold < 200 ? 'disabled' : (apOut ? 'data-ap-lock="1"' : '')}>🤝 동맹 (금 200 · ⚡1)</button><button class="bond-btn" data-act="dip-war" data-fid="${fid}" style="color:#ffab95;border-color:#a34a3a">⚔ 선전포고 (⚡0)</button>` : ''}
          ${rel === 'ally' ? `<button class="bond-btn" data-act="dip-war" data-fid="${fid}" style="color:#ffab95;border-color:#a34a3a">동맹 파기 (⚡0)</button>` : ''}
          ${rel === 'war' ? `<button class="bond-btn${apOut && S.gold >= 300 ? ' ap-locked' : ''}" data-act="dip-peace" data-fid="${fid}" ${S.gold < 300 ? 'disabled' : (apOut ? 'data-ap-lock="1"' : '')}>🕊 휴전 제안 (금 300 · ⚡1)</button>` : ''}
        </div></div>`;
    });
    h += `<div class="guide-box">출진하면 대상 세력과 자동으로 <b>교전</b> 상태가 됩니다. <b>동맹</b>을 맺은 세력의 거점은 공격할 수 없고, 교전 중인 세력은 다음 달에 아군 거점을 노릴 수 있습니다.<br>🎁 <b>선물</b> (금 200 · ⚡1): 호감 +18 (최대 60) → 동맹 성공률 +0.35%p·휴전 성공률 +0.4%p (호감은 매달 -4씩 식음). 석방한 군주의 세력에는 <b>원한</b>이 쌓여 외교가 어려워집니다.<br>외교 행동력: 선물·동맹·휴전 제안 <b>⚡1</b> · 선전포고·동맹 파기 <b>⚡0</b></div>`;
    return h;
  }

  // ============================================================
  // SIDEBAR ACTIONS
  // ============================================================
  // v1.6: 천하통일(게임 종료) 상태 — 진행 액션을 모두 막고 엔딩으로 안내
  function isGameEnded() { return !!(S && (S.unified || S.gameOver)); }
  function blockEndedAction() {
    if (!isGameEnded()) return false;
    toast('천하통일 — 이미 천하를 얻었다. 엔딩을 다시 보거나 새 게임을 시작하세요.', 'gold');
    sfx('fail', 0.6);
    if (!document.getElementById('ending-layer') || document.getElementById('ending-layer').hidden) openEndingCinematic();
    return true;
  }
  function onSidebarClick(ev) {
    const nbBtn = ev.target.closest('[data-nb]');
    if (nbBtn) { sfx('click', 0.6); onNeighborChip(nbBtn.dataset.nb, nbBtn.dataset.nbCat); return; }
    const offBtn = ev.target.closest('[data-officer]');
    if (offBtn) { sfx('click', 0.6); openOfficerModal(offBtn.dataset.officer); return; }
    const btn = ev.target.closest('[data-act]'); if (!btn) return;
    if (btn.disabled) return;
    if (isGameEnded() && btn.dataset.act !== 'equip-open' && btn.dataset.act !== 'shop-open') { blockEndedAction(); return; }
    if (btn.dataset.apLock) { toast(AP_EMPTY_MSG, 'bad'); sfx('fail'); return; }
    const act = btn.dataset.act; const cid = S.selectedCity;
    if (act === 'agri' || act === 'comm' || act === 'order') doDevelop(act, cid);
    else if (act === 'draft') doDraft(cid);
    else if (act === 'recruit') openRecruitModal(cid);
    else if (act === 'move') openMoveModal(cid);
    else if (act === 'sortie') {
      if (officersAt(cid, S.faction).length === 0) { toast('주둔 장수가 없는 거점에서는 출진할 수 없다 — 장수를 먼저 배치하세요', 'bad'); sfx('fail'); return; }
      openSortieModal(cid);
    }
    else if (act === 'bond') doBond(btn.dataset.off, btn.dataset.kind);
    else if (act === 'equip-open') openEquipModal();
    else if (act === 'shop-open') openShopModal();
    else if (act === 'build') openBuildModal(cid);
    else if (act === 'dip-ally') doDiplomacy('ally', btn.dataset.fid);
    else if (act === 'dip-gift') doDiplomacy('gift', btn.dataset.fid);
    else if (act === 'dip-war') doDiplomacy('war', btn.dataset.fid);
    else if (act === 'dip-peace') doDiplomacy('peace', btn.dataset.fid);
  }
  function floatAtCity(cid, text, bad) {
    if (!cid || !MAP || !MAP.cityClientPos) return;
    const p = MAP.cityClientPos(cid); if (!p) return;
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
    if (isGameEnded()) { blockEndedAction(); return; }
    const cs = S.cities[cid], c = D.CITIES.find((x) => x.id === cid);
    if (cs.owner !== S.faction) return;
    // v1.4: 개발·치안은 행동력 ⚡0 — 금화를 대량 소모하는 내정 싱크 (AP 병목 해소)
    const cost = kind === 'order' ? 100 : 120;
    if (S.gold < cost) { toast('금화가 부족하다', 'bad'); sfx('fail'); return; }
    if ((kind === 'agri' && cs.a >= 100) || (kind === 'comm' && cs.c >= 100) || (kind === 'order' && cs.o >= 100)) { toast('이미 최고 수준이다', 'bad'); return; }
    if (kind === 'agri') { const add = 6 + rint(0, 3); cs.a = Math.min(100, cs.a + add); floatAtCity(cid, `농업 +${add}`); toast(`${c.name} 농업 +${add} — 곳간이 차오른다`, 'good'); sfx('coin'); }
    else if (kind === 'comm') { const add = 6 + rint(0, 3); cs.c = Math.min(100, cs.c + add); floatAtCity(cid, `상업 +${add}`); toast(`${c.name} 상업 +${add} — 시장이 활기를 띤다`, 'good'); sfx('coin'); }
    else { const add = 7 + rint(0, 3); cs.o = Math.min(100, cs.o + add); floatAtCity(cid, `치안 +${add}`); toast(`${c.name} 치안 +${add} — 백성들의 마음이 돌아온다`, 'good'); sfx('select'); }
    S.gold -= cost; S.fame += 1; addHeroExp(12);
    renderAll(); saveGame();
  }
  function doDraft(cid) {
    if (isGameEnded()) { blockEndedAction(); return; }
    const cs = S.cities[cid], c = D.CITIES.find((x) => x.id === cid);
    if (cs.owner !== S.faction) return;
    const maxT = cityMaxT(cid);
    if (S.gold < 150 || S.food < 200) { toast('금화·군량이 부족하다', 'bad'); sfx('fail'); return; }
    if (cs.troops >= maxT - 20) { toast('이미 병력이 가득 찼다', 'bad'); return; }
    if (!spendAP(1)) return;
    const add = Math.min(800 + 150 * (cityB(cs).barracks || 0), maxT - cs.troops);
    S.gold -= 150; S.food -= 200; cs.troops += add; cs.o = Math.max(0, cs.o - 3);
    floatAtCity(cid, `병력 +${add}`); toast(`${c.name} 징병 — 병력 +${add}`, 'good'); sfx('drum', 0.8);
    renderAll(); saveGame();
  }
  function doBond(oid, kind) {
    if (isGameEnded()) { blockEndedAction(); return; }
    const o = S.officers[oid], d = D.OFFICERS[oid];
    if (!o || o.faction !== S.faction || o.bondMonth === S.turn) return;
    if (o.bonded) return;
    let add = 0, cost = 0, heroExp = 0, offExp = 0;
    if (kind === 'talk') add = 5 + rint(0, 3);
    else if (kind === 'feast') { if (S.gold < 60) { toast('금화가 부족하다', 'bad'); return; } cost = 60; add = 13 + rint(0, 4); }
    else { add = 4 + rint(0, 2); heroExp = 14; offExp = 20; }
    if (!spendAP(1)) return;
    if (cost) S.gold -= cost;
    if (heroExp) addHeroExp(heroExp);
    if (offExp) addOffExp(oid, offExp);
    const oldTier = bondTierOf(o.bond);
    o.bond = Math.min(100, o.bond + add);
    o.bondMonth = S.turn;
    addHeroExp(6);
    const newTier = bondTierOf(o.bond);
    floatAtCity(S.selectedCity, `♥ ${d.name} +${add}`, false);
    if (kind === 'talk') sfx('select', 0.7); else if (kind === 'feast') sfx('coin', 0.8); else sfx('clash', 0.4);
    toast(`${josa(d.name, 'wa')} ${kind === 'talk' ? '담소' : (kind === 'feast' ? '주연' : '수련')} — 호감도 +${add} (${o.bond})`, 'good');
    if (newTier >= 3 && !o.bonded) {
      o.bonded = true;
      renderAll(); saveGame();
      openBondScene(oid);
      return;
    } else if (newTier > oldTier) {
      toast(`★ ${josa(d.name, 'wa')} ${D.BOND_TIERS[newTier].name}이 되었다!`, 'gold');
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
        $('#btn-bond-ok').addEventListener('click', () => { sfx('bond', 1); sfx('drum2', 0.6); closeModal(); toast(`${josa(d.name, 'wa')} 의형제를 맺었다! 합동 전투 버프 획득`, 'gold'); });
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
  // v1.3: 장비 상점 — 금화로 무기·명마·보물 구입 (군자금 싱크)
  function openShopModal() {
    const render = () => {
      let body = `<div class="guide-box" style="margin-top:0">금화로 장비를 사들인다. 산 장비는 <b>장수 탭 → 장비 교체</b>에서 즉시 장착할 수 있다. (상점 구매는 행동력을 쓰지 않는다)</div>`;
      D.SHOP.forEach((sh) => {
        const it = D.ITEMS[sh.id];
        const own = S.hero.items.includes(sh.id);
        const afford = S.gold >= sh.price;
        body += `<div class="item-row"><div class="it-ico">${it.icon}</div><div class="it-main"><b>${it.name}</b> <span class="shop-price">💰 ${fmt(sh.price)}</span><small>${it.desc}</small></div>
          <button class="bond-btn" data-buy="${sh.id}" ${own || !afford ? 'disabled' : ''}>${own ? '보유 중' : (afford ? '구매' : '금화 부족')}</button></div>`;
      });
      openModal({
        title: '🛒 장비 상점', tag: `금화 ${fmt(S.gold)}`, body, closable: true,
        foot: `<button class="btn btn-gold" id="btn-shop-close">닫기</button>`,
        onMount: (b) => {
          b.addEventListener('click', (ev) => {
            const btn = ev.target.closest('[data-buy]'); if (!btn || btn.disabled) return;
            const id = btn.dataset.buy, sh = D.SHOP.find((x) => x.id === id);
            if (!sh || S.hero.items.includes(id)) return;
            if (S.gold < sh.price) { toast('금화가 부족하다', 'bad'); sfx('fail'); return; }
            S.gold -= sh.price; S.hero.items.push(id);
            toast(`🛒 ${D.ITEMS[id].name} 구입 완료 (금화 -${fmt(sh.price)})`, 'gold'); sfx('coin');
            renderAll(); saveGame(); render();
          });
          $('#btn-shop-close').addEventListener('click', () => closeModal());
        }
      });
    };
    render();
  }

  // v1.3: 건설·증축 — 거점 건물(농지·시장·성벽·병영) 업그레이드 (금화·군량 싱크 + 전략 선택)
  function openBuildModal(cid) {
    if (isGameEnded()) { blockEndedAction(); return; }
    cid = cid || S.selectedCity;
    const cs = S.cities[cid];
    if (!cs || cs.owner !== S.faction) { toast('아군 거점에서만 건설할 수 있다', 'bad'); return; }
    const c = D.CITIES.find((x) => x.id === cid);
    const render = () => {
      const cb = cityB(cs);
      let body = `<div class="guide-box" style="margin-top:0"><b>${c.name}</b> 건설·증축 — 각 건물은 최대 Lv.3. 단계가 오를수록 <b>금화·군량 소모가 커지고</b>(1 / 1.8 / 2.8배) 효과도 커진다. <b>행동력은 쓰지 않는다 (⚡0)</b>.</div>`;
      Object.values(D.BUILDINGS).forEach((bd) => {
        const lv = cb[bd.key] || 0;
        const maxed = lv >= bd.max;
        const cost = bldCost(bd, lv);
        const goldNeed = cost.gold, foodNeed = cost.food;
        const afford = S.gold >= goldNeed && S.food >= foodNeed;
        body += `<div class="bld-card"><div class="bld-ico">${bd.icon}</div><div class="bld-main"><b>${bd.name} <span class="bld-lv">Lv.${lv}/${bd.max}</span></b><small>${bd.desc}</small>
          <small class="bld-cost">${maxed ? '최고 단계' : `다음 단계 — 💰 ${fmt(goldNeed)}${foodNeed ? ` · 🌾 ${fmt(foodNeed)}` : ''} · ⚡0`}</small></div>
          <button class="bond-btn" data-build="${bd.key}" ${maxed || !afford ? 'disabled' : ''}>${maxed ? '완성' : (afford ? '증축' : '자원 부족')}</button></div>`;
      });
      body += `<div class="guide-box">현재 보유 — 금화 ${fmt(S.gold)} · 군량 ${fmt(S.food)} · ⚡AP ${S.ap}/${S.maxAp} (증축에는 AP를 쓰지 않는다)</div>`;
      openModal({
        title: `🏗 건설·증축 — ${c.name}`, tag: '내정 · ⚡0', body, closable: true,
        foot: `<button class="btn btn-gold" id="btn-build-close">닫기</button>`,
        onMount: (b) => {
          b.addEventListener('click', (ev) => {
            const btn = ev.target.closest('[data-build]'); if (!btn || btn.disabled) return;
            const key = btn.dataset.build, bd = D.BUILDINGS[key];
            const lv = cityB(cs)[key] || 0;
            if (lv >= bd.max) return;
            const cost = bldCost(bd, lv);
            if (S.gold < cost.gold || S.food < cost.food) { toast('금화·군량이 부족하다', 'bad'); sfx('fail'); return; }
            S.gold -= cost.gold; S.food -= cost.food;
            if (!cs.b) cs.b = { farm: 0, market: 0, wall: 0, barracks: 0 };
            cs.b[key] = lv + 1;
            S.fame += 1; addHeroExp(10);
            toast(`🏗 ${c.name} ${bd.name} Lv.${lv + 1} 완성! (금화 -${fmt(cost.gold)}${cost.food ? ` · 군량 -${fmt(cost.food)}` : ''})`, 'gold'); sfx('drum', 0.8);
            renderAll(); saveGame(); render();
          });
          $('#btn-build-close').addEventListener('click', () => closeModal());
        }
      });
    };
    render();
  }

  function doDiplomacy(kind, fid) {
    if (isGameEnded()) { blockEndedAction(); return; }
    const f = D.FACTIONS[fid];
    if (kind === 'gift') {
      if (S.gold < 200) { toast('금화가 부족하다', 'bad'); return; }
      if (!spendAP(1)) return;
      S.gold -= 200;
      S.favor = S.favor || {};
      const prev = S.favor[fid] || 0;
      S.favor[fid] = Math.min(60, prev + 18);
      S.fame += 1;
      toast(`🎁 ${f.name}에 선물을 보냈다 — 호감 +${S.favor[fid] - prev} (${S.favor[fid]})`, 'good'); sfx('coin', 0.8);
    } else if (kind === 'war') {
      if (S.rel[S.faction][fid] === 'war') return;
      S.rel[S.faction][fid] = 'war'; S.rel[fid][S.faction] = 'war';
      toast(`${f.name}에 선전포고! 교전 상태가 되었다 (⚡0)`, 'bad'); sfx('horn', 0.8);
    } else if (kind === 'ally') {
      if (S.gold < 200) { toast('금화가 부족하다', 'bad'); return; }
      if (!spendAP(1)) return;
      S.gold -= 200;
      const heroM = D.OFFICERS[S.heroId].s[3];
      const powerRatio = totalTroopsOf(S.faction) / Math.max(1, totalTroopsOf(fid));
      const fv = (S.favor && S.favor[fid]) || 0, gr = (S.grudge && S.grudge[fid]) || 0;
      const chance = clamp(Math.round(32 + S.fame * 0.4 + heroM * 0.2 - powerRatio * 14 + fv * 0.35 - gr * 14), 5, 92);
      if (srnd() * 100 < chance) {
        S.rel[S.faction][fid] = 'ally'; S.rel[fid][S.faction] = 'ally';
        toast(`${josa(f.name, 'wa')} 동맹을 맺었다!`, 'good'); sfx('bond', 0.8);
      } else {
        toast(`${josa(f.name, 'i')} 동맹 제안을 거절했다 (성공률 ${chance}%)`, 'bad'); sfx('fail');
      }
    } else if (kind === 'peace') {
      if (S.gold < 300) { toast('금화가 부족하다', 'bad'); return; }
      if (!spendAP(1)) return;
      S.gold -= 300;
      const fv = (S.favor && S.favor[fid]) || 0, gr = (S.grudge && S.grudge[fid]) || 0;
      const chance = clamp(Math.round(38 + S.fame * 0.35 - totalTroopsOf(S.faction) / Math.max(1, totalTroopsOf(fid)) * 10 + fv * 0.4 - gr * 12), 5, 92);
      if (srnd() * 100 < chance) {
        S.rel[S.faction][fid] = 'neutral'; S.rel[fid][S.faction] = 'neutral';
        toast(`${josa(f.name, 'wa')} 휴전했다`, 'good'); sfx('bond', 0.7);
      } else { toast(`${josa(f.name, 'i')} 휴전을 거절했다 (성공률 ${chance}%)`, 'bad'); sfx('fail'); }
    }
    renderAll(); saveGame();
  }

  // ============================================================
  // RECRUIT MODAL
  // ============================================================
  function recruitChance(oid) {
    const d = D.OFFICERS[oid], heroM = heroStats().meili;
    let base = 45 + heroM * 0.35 + S.fame * 0.25 - (d.s[0] + d.s[1]) * 0.12;
    // v1.3: 석방자 등용 제한 (석방 직후 6개월 불가, 이후에도 거절 확률 대폭 상향)
    const o = S.officers[oid];
    if (o) {
      if (o.noRecruitUntilTurn != null && S.turn < o.noRecruitUntilTurn) return 0;
      if (o.freedTurn != null) base -= (S.turn - o.freedTurn < 6) ? 40 : 18;
    }
    return clamp(Math.round(base), 5, 92);
  }
  function openRecruitModal(cid) {
    if (isGameEnded()) { blockEndedAction(); return; }
    const c = D.CITIES.find((x) => x.id === cid);
    const freeHere = Object.keys(S.officers).filter((id) => S.officers[id].faction === 'free' && S.officers[id].city === cid && S.officers[id].alive);
    if (!freeHere.length) { toast('이 거점에 재야 인재가 없다', 'bad'); return; }
    const render = () => {
      let body = `<div class="guide-box" style="margin-top:0">${c.name}에 은거 중인 재야 인재 — 한 번 등용에 <b>금화 80 · 행동력 ⚡1</b>이 들며, 실패하면 금화만 사라진다.</div>`;
      freeHere.forEach((id) => {
        const o = S.officers[id], d = D.OFFICERS[id], t = D.TYPES[d.t];
        if (o.faction !== 'free' || o.city !== cid) return;
        const ch = recruitChance(id);
        const lockLeft = recruitLockLeft(o);
        const apOut = S.ap < 1;
        if (ch <= 0) {
          body += `<div class="recruit-row locked">${ptHTML(d.p, '', d.name)}<div class="recruit-main"><b>${d.name}</b> <span style="font-size:11px;color:${t.color}">${t.icon}${t.name}</span> <small>${d.title} · ${statNums(id, true)}</small></div>
            <span class="recruit-chance" style="color:#ffab95">등용 불가</span><button class="btn btn-dark btn-sm" disabled>석방 후 ${lockLeft}개월 남음</button></div>`;
          return;
        }
        body += `<div class="recruit-row">${ptHTML(d.p, '', d.name)}<div class="recruit-main"><b>${d.name}</b> <span style="font-size:11px;color:${t.color}">${t.icon}${t.name}</span> <small>${d.title} · ${statNums(id, true)}</small></div>
          <span class="recruit-chance">${ch}%</span><button class="btn btn-gold btn-sm${apOut && S.gold >= 80 ? ' ap-locked' : ''}" data-recruit="${id}" ${S.gold < 80 ? 'disabled' : ''} ${apOut ? 'data-ap-lock="1"' : ''}>등용 ⚡1</button></div>`;
      });
      openModal({
        title: `재야 등용 — ${c.name}`, tag: '인재', body, closable: true,
        foot: `<button class="btn btn-dark" id="btn-recruit-close">닫기</button>`,
        onMount: (b) => {
          b.addEventListener('click', (ev) => {
            const btn = ev.target.closest('[data-recruit]'); if (!btn) return;
            if (btn.disabled) return;
            if (btn.dataset.apLock) { toast(AP_EMPTY_MSG, 'bad'); sfx('fail'); return; }
            const id = btn.dataset.recruit; const o = S.officers[id], d = D.OFFICERS[id];
            if (S.gold < 80) { toast('금화가 부족하다', 'bad'); return; }
            if (!spendAP(1)) return;
            S.gold -= 80;
            const ch = recruitChance(id);
            if (srnd() * 100 < ch) {
              o.faction = S.faction; o.city = cid; o.bond = initBond(S.heroId, id); o.bondMonth = -1; o.bonded = false;
              S.stats.recruited++; S.fame += 3; addHeroExp(20);
              sfx('bond', 0.8);
              toast(`★ ${josa(d.name, 'eul')} 얻었다! ${D.FACTIONS[S.faction].name}의 전력이 되었다`, 'gold');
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
    // v1.12: 기본 편성은 가용 장수 전원(부대 상한 4부대) — 4번째 장수를 빼고 나가 부대 수 열세로 패배하던 문제를 없앤다.
    //   전원 출전으로 잔류 장수가 0명이 되면 v1.8의 '잔류 0명' 경고 배지 + 출진 확인 모달이 그대로 뜬다.
    const maxPick = Math.min(4, offs.length);
    let pick = sorted.slice(0, maxPick);
    if (!pick.some((id) => D.OFFICERS[id].t === 'A')) {
      const archer = sorted.find((id) => D.OFFICERS[id].t === 'A');
      if (archer && pick.length && !pick.includes(archer)) pick[pick.length - 1] = archer;
    }
    // 군주·성주가 있으면 우선 포함해 1.55배 지휘부대를 살린다
    const cs = S.cities[cid] || {};
    const cmdId = [S.heroId, cs.governor].find((id) => offs.includes(id));
    if (cmdId && !pick.includes(cmdId) && pick.length) pick[pick.length - 1] = cmdId;
    return pick;
  }
  function openSortieModal(cid) {
    cid = cid || S.selectedCity;
    if (isGameEnded()) { blockEndedAction(); return; }
    const cs = S.cities[cid];
    if (cs.owner !== S.faction) { toast('적 거점에서는 출진할 수 없다', 'bad'); return; }
    // v1.6: 주둔 장수 0명 거점은 출진 불가
    if (officersAt(cid, S.faction).length === 0) { toast('주둔 장수가 없는 거점에서는 출진할 수 없다 — 장수를 먼저 배치하세요', 'bad'); sfx('fail'); return; }
    const srcCity = D.CITIES.find((c) => c.id === cid);
    const neighbors = D.CITY_NEIGHBORS[cid].map((nid) => ({ id: nid, c: D.CITIES.find((c) => c.id === nid), cs: S.cities[nid] }));
    const targets = neighbors.filter((t) => t.cs.owner !== S.faction && (S.rel[S.faction][t.cs.owner] || 'neutral') !== 'ally');
    if (!targets.length) {
      const allAlly = neighbors.some((t) => t.cs.owner !== S.faction && (S.rel[S.faction][t.cs.owner] || 'neutral') === 'ally');
      toast(allAlly ? '인접 거점이 모두 동맹 — 공격할 대상이 없다' : '인접한 공격 대상 거점이 없다', 'bad'); sfx('fail'); return;
    }
    if (cs.troops < 350) { toast(`출진할 병력이 부족하다 (${fmt(cs.troops)}명 · 최소 350명)`, 'bad'); sfx('fail'); return; }
    const weakest = targets.slice().sort((a, b) => a.cs.troops - b.cs.troops)[0];
    sortieDraft = {
      src: cid,
      target: weakest.id,
      picked: defaultSquadPick(cid),
      pct: 90
    };
    renderSortieModal();
  }
  // v1.8: 출전 병력 분배 — 출진 화면 미리보기와 실제 전투가 같은 규칙(같은 함수)을 쓴다.
  //  · 출전 총병력 = round(거점 병력 × 비율%)  (30~100%, 5% 단위)
  //  · 군주·성주 부대 = 가중치 1.55배, 나머지 부대 = 1.0배 → 가중치 비례 분배(내림 후 소수부 큰 부대부터 +1명, 합계 = 총병력)
  //  · 최대 4부대(장수 1명 = 1부대) · 선택하지 않은 장수의 병력은 거점에 남는다
  function sortieCommanderIds(d) {
    const cs = S.cities[d.src] || {};
    const rulerId = D.FACTIONS[S.faction] ? D.FACTIONS[S.faction].ruler : null;
    return d.picked.filter((id) => id === rulerId || id === cs.governor);
  }
  function sortieWeights(d) {
    const cs = S.cities[d.src] || {};
    const rulerId = D.FACTIONS[S.faction] ? D.FACTIONS[S.faction].ruler : null;
    const govId = cs.governor;
    return d.picked.map((id) => ((id === rulerId || id === govId) ? 1.55 : 1.0));
  }
  // v1.11: 출진 미리보기와 실제 전투(startBattle)가 함께 쓰는 단일 배분 결과.
  //   · D.splitByWeight(가중치, 출전 총병력) 하나로 분배 → 미리보기 숫자 = 전투 투입 숫자 (오차 0)
  //   · 0명이 된 장수는 units에서 빼고 excluded에 남겨 화면에 '0명 · 출전 제외'로 명시한다
  function sortieAllocation(d) {
    const srcCs = S.cities[d.src];
    const total = Math.max(0, Math.round(srcCs.troops || 0));   // v1.9: 정수 병력 기준 — 합계 오차 0
    const commit = Math.round(total * d.pct / 100);
    const picked = d.picked || [];
    const n = picked.length;
    if (!n) return { commit: 0, alloc: [], rest: total, weights: [], units: [], excluded: [] };
    const weights = sortieWeights(d);
    const alloc = D.splitByWeight(weights, commit);
    const units = [], excluded = [];
    picked.forEach((id, i) => {
      const men = alloc[i] || 0;
      if (men > 0) units.push({ id, men, weight: weights[i] });
      else excluded.push({ id, men: 0, weight: weights[i], reason: '병력 0' });
    });
    return { commit, alloc, rest: total - commit, weights, units, excluded };
  }
  // v1.8: 잔류 현황 — 잔류 장수 수 / 잔류 병력 수와 경고(0명) 여부
  function sortieStayInfo(d) {
    const offs = officersAt(d.src, S.faction);
    const al = sortieAllocation(d);
    const restOff = Math.max(0, offs.length - d.picked.length);
    const restTroops = Math.max(0, al.rest);
    const noOff = restOff <= 0, noTroop = restTroops <= 0;
    const warns = [];
    if (noOff) warns.push({ code: 'no-off', txt: '잔류 장수 0명 — 이 거점에 남는 장수가 없습니다' });
    if (noTroop) warns.push({ code: 'no-troop', txt: '잔류 병력 0명 — 무방비 거점이 됩니다' });
    return { totalOff: offs.length, restOff, restTroops, commit: al.commit, pickOff: d.picked.length, noOff, noTroop, warns };
  }
  function sortieStayHTML(d, info) {
    const i = info || sortieStayInfo(d);
    const safe = !i.warns.length;
    const totalTroops = S.cities[d.src].troops;
    return `<div class="stay-box ${safe ? 'safe' : 'danger'}" id="sortie-stay-box" role="status" aria-live="polite">
      <div class="stay-chips">
        <span class="stay-chip ${i.noTroop ? 'bad' : 'ok'}" id="stay-troop-chip">🏯 잔류 병력 <b>${fmt(i.restTroops)}</b> / ${fmt(totalTroops)}</span>
        <span class="stay-chip ${i.noOff ? 'bad' : 'ok'}" id="stay-off-chip">👤 잔류 장수 <b>${i.restOff}명</b> / ${i.totalOff}명</span>
      </div>
      ${i.warns.length
        ? `<div class="stay-warn danger" id="sortie-stay-warn">${i.warns.map((w) => `<span class="w-badge" data-warn="${w.code}">⚠ ${w.txt}</span>`).join('')}</div>`
        : `<div class="stay-warn ok" id="sortie-stay-warn"><span class="ok-badge">✓ 잔류 장수 ${i.restOff}명 · 잔류 병력 ${fmt(i.restTroops)} — 거점 방어 유지</span></div>`}
    </div>`;
  }
  // v1.5: 거점 수비 부대 편성안 (공통 규칙) — 미리보기·방어 선택 모달·실제 전투 투입이 같은 함수를 쓴다
  //  · 최대 4부대(장수 1명 = 1부대), 군주·성주 부대는 가중치 1.55배
  //  · 부대별 병력 합계 = 거점 병력과 정확히 일치(내림 후 소수부 큰 부대부터 +1)
  function garrisonPlan(cid, fid, totalMen) {
    const cs = S.cities[cid] || {};
    const fac = D.FACTIONS[fid] || {};
    const rulerId = fac.ruler, govId = cs.governor;
    let defIds = officersAt(cid, fid);
    defIds.sort((a, b) => ((a === rulerId ? -1 : 0) - (b === rulerId ? -1 : 0)) || ((a === govId ? -1 : 0) - (b === govId ? -1 : 0)) || ((D.OFFICERS[b].s[0] + D.OFFICERS[b].s[2]) - (D.OFFICERS[a].s[0] + D.OFFICERS[a].s[2])));
    let list = defIds.slice(0, 4).map((id) => ({ id, name: D.OFFICERS[id].name, type: D.OFFICERS[id].t, generic: false, isCommander: id === rulerId || id === govId }));
    if (!list.length) {
      list = [
        { id: 'gen_0', name: '수비대', type: 'S', generic: true, isCommander: true },
        { id: 'gen_1', name: '향병', type: 'I', generic: true, isCommander: false },
        { id: 'gen_2', name: '수비 궁병', type: 'A', generic: true, isCommander: false }
      ];
    } else if (!list.some((u) => u.isCommander)) list[0].isCommander = true;
    const ws = list.map((u) => (u.isCommander ? 1.55 : 1.0));
    const alloc = D.splitByWeight(ws, totalMen);   // v1.11: 단일 배분 함수
    return { list, alloc, troops: totalMen, facName: fac.name || '' };
  }
  function enemyDefensePlan(targetId) {
    const tgtCs = S.cities[targetId];
    return garrisonPlan(targetId, tgtCs.owner, tgtCs.troops);
  }
  function sortiePerChipsHTML(d, alloc, weights, excludedIds) {
    const ws = weights || d.picked.map(() => 1.0);
    const ex = excludedIds ? excludedIds.slice() : d.picked.filter((id, i) => !(alloc[i] > 0));
    const sum = d.picked.reduce((a, id, i) => a + (ex.includes(id) ? 0 : (alloc[i] || 0)), 0);
    const basis = `<div class="alloc-basis" id="sortie-alloc-basis">📌 <b>출전 당시 분배</b> — 출전 총병력 <b>${fmt(sum)}</b>을 출전 ${d.picked.length - ex.length}부대에 가중 분배(합계 ${fmt(sum)} ✓). <b>이 숫자 그대로 전투에 투입</b>되며, 전투 화면의 부대 병력과 1명도 다르지 않습니다.${ex.length ? ` <span class="alloc-ex">${ex.map((id) => D.OFFICERS[id].name).join(' · ')} — 병력 0명이라 출전 제외</span>` : ''}</div>`;
    return basis + d.picked.map((id, i) => {
      if (ex.includes(id)) return `<span class="pv-chip excluded">${D.OFFICERS[id].name} <b>0</b> ${D.TYPES[D.OFFICERS[id].t].icon} <em>출전 제외</em></span>`;
      return `<span class="pv-chip${ws[i] > 1 ? ' cmd' : ''}">${D.OFFICERS[id].name} <b>${fmt(alloc[i] || 0)}</b> ${D.TYPES[D.OFFICERS[id].t].icon}${ws[i] > 1 ? ' <em class="cmd-star">★×1.55</em>' : ''}</span>`;
    }).join('');
  }
  function sortieRuleHTML(d, a) {
    // v1.8: 출전 규칙 — 실제 분배 공식(군주·성주 1.55배 가중)과 문구를 완전히 일치
    return `<details class="sortie-rule" id="sortie-rule"><summary><b>출전 규칙</b> — 총병력 = 거점 병력 × <span id="sortie-rule-pct">${d.pct}%</span> · 최대 4부대 · <b>군주·성주 부대 1.55배</b> 가중 분배 <span class="sr-more">자세히 ▾</span></summary><div class="sr-body">출전 총병력 = 거점 병력 × <span class="sr-pct">${d.pct}%</span> · 최대 <b>4부대</b>(장수 1명 = 1부대) · 부대별 병력 = 총병력 × (가중치 ÷ 가중치 합계) — <b>군주·성주 부대 가중치 1.55배</b>, 나머지 부대 1.0배(내림 후 소수부가 큰 부대부터 +1명, 합계 = 출전 총병력) · <b>아래 부대별 병력의 합계가 그대로 전투에 투입</b>됩니다 · 선택하지 않은 부대 몫은 거점에 남습니다 · 적 수비대도 최대 4부대, 군주·성주 부대는 1.55배로 분배됩니다.<br><b>전투 후 표시 기준</b> — 점령지 <b>거점 상세</b>의 장수별 병력은 전투 생존 총병력을 그때의 주둔 장수 전원(합류한 포로 포함)에게 같은 1.55배 가중으로 <b>다시 나눈 값</b>입니다. 전투 중 손실·합류·이동으로 장수 수가 바뀌면 1인당 표시가 출전 당시 분배와 달라지며, 합계는 항상 거점 총병력과 일치합니다. 전투 직후의 실제 부대별 잔존 병력은 <b>승리 결과창</b>에서 확인할 수 있습니다.</div></details>`;
  }
  function renderSortieModal() {
    const d = sortieDraft; if (!d) return;
    const srcCity = D.CITIES.find((c) => c.id === d.src), srcCs = S.cities[d.src];
    const targets = D.CITY_NEIGHBORS[d.src].map((nid) => ({ id: nid, c: D.CITIES.find((c) => c.id === nid), cs: S.cities[nid] }))
      .filter((t) => t.cs.owner !== S.faction && (S.rel[S.faction][t.cs.owner] || 'neutral') !== 'ally');
    if (!targets.some((t) => t.id === d.target)) d.target = targets[0].id;
    const tgt = targets.find((t) => t.id === d.target);
    const tgtFac = D.FACTIONS[tgt.cs.owner];
    const offs = officersAt(d.src, S.faction);
    const al = sortieAllocation(d);
    const commit = al.commit, alloc = al.alloc;
    const stay = sortieStayInfo(d);
    // 적 전력 미리보기 (실제 전투와 같은 편성·분배)
    const plan = enemyDefensePlan(d.target);
    const defPower = plan.troops;
    let body = '';
    body += `<div class="sortie-preview">
      <span class="pv-chip">아군 <b>${srcCity.name}</b> ${fmt(srcCs.troops)}</span>
      <span class="pv-chip ${defPower < commit * 0.7 ? 'good' : (defPower > commit * 1.15 ? 'bad' : '')}">적 <b>${tgt.c.name}</b> ${fmt(defPower)} · ${tgtFac.name}</span>
      <span class="pv-chip" id="sortie-commit-chip">출전 <b>${fmt(commit)}</b> (${d.picked.length}부대)</span>
      <span class="pv-chip" id="sortie-rest-chip">거점 잔류 <b>${fmt(al.rest)}</b></span>
      <span class="pv-chip" id="sortie-stay-count-chip">장수 ${offs.length}명 중 출전 <b>${d.picked.length}</b> · 잔류 <b>${stay.restOff}</b></span>
    </div>`;
    body += `<div class="sortie-rules-top">${sortieRuleHTML(d, al)}</div>`;
    body += `<div class="sortie-sec" style="margin-top:10px"><h4>공격 목표</h4><div class="target-grid">`;
    targets.forEach((t) => {
      const tf = D.FACTIONS[t.cs.owner]; const gov = t.cs.governor && S.officers[t.cs.governor] ? D.OFFICERS[t.cs.governor] : null;
      const tp = enemyDefensePlan(t.id);
      body += `<button class="target-card ${t.id === d.target ? 'sel' : ''}" data-target="${t.id}">
        <div class="pt">${ptHTML(gov ? gov.p : null, '', t.c.name)}</div>
        <div><div class="tc-name">${t.c.name} <span style="font-size:10px;color:${tf.light}">${tf.name}</span></div>
        <div class="tc-sub">병력 ${fmt(t.cs.troops)} · 성주 ${gov ? gov.name : '없음'} · ${tp.list.length}부대</div>
        <div class="tc-alloc">${tp.list.map((u, i) => `${u.name}${u.isCommander ? '★' : ''} <b>${fmt(tp.alloc[i])}</b>`).join(' · ')}</div></div></button>`;
    });
    body += `</div></div>`;
    const cmdIds = sortieCommanderIds(d);
    body += `<div class="sortie-sec"><h4>출전 부대 편성 (최대 4) <small>★ 군주·성주 부대 = 병력 1.55배</small></h4><div class="squad-grid">`;
    offs.forEach((id) => {
      const dd = D.OFFICERS[id], o = S.officers[id], t = D.TYPES[dd.t];
      const sel = d.picked.includes(id);
      const isCmd = cmdIds.includes(id);
      const bonded = o.bonded || bondTierOf(o.bond) >= 3;
      const pidx = d.picked.indexOf(id);
      const amt = pidx >= 0 ? (alloc[pidx] || 0) : 0;
      const amtTag = sel ? (amt > 0 ? `<span class="sp-alloc">출전 ${fmt(amt)}명</span>` : `<span class="sp-alloc ex">0명 · 출전 제외</span>`) : `<span class="sp-alloc off">미출전</span>`;
      body += `<button class="squad-pick ${sel ? 'sel' : ''}${isCmd ? ' cmd' : ''}" data-squad="${id}">
        <div class="pt">${ptHTML(dd.p, '', dd.name)}</div>
        <div><div class="sp-name">${dd.name} <span style="font-size:10px;color:${t.color}">${t.icon}${t.name}</span>${isCmd ? ' <span class="sp-cmd">★1.55배</span>' : ''}${bonded ? ' <span style="font-size:9px;color:#ffd97a">🤝</span>' : ''}</div>
        <div class="sp-sub">${statNums(id)}${id === S.heroId ? ' · 군주' : ''}${id === srcCs.governor ? ' · 성주' : ''}</div>
        <div class="sp-alloc-row">${amtTag}</div></div>
        <span class="sp-chk">${sel ? '✓' : ''}</span></button>`;
    });
    body += `</div></div>`;
    // v1.11: 미출전 장수·부대 수 열세 안내 — 4부대를 채우지 않고 출진하면 불리할 수 있음을 명시
    // v1.12: 부대 수 열세 경고는 확인 모달과 같은 문구(sortieSquadWarn)를 쓴다
    const unPicked = offs.filter((id) => !d.picked.includes(id));
    const dis = sortieSquadDisadvantage(d, plan);
    const hintBits = [];
    if (unPicked.length && d.picked.length < 4) hintBits.push(`💡 미출전 장수 ${unPicked.map((id) => D.OFFICERS[id].name).join(' · ')} — 카드를 눌러 부대에 추가(최대 4부대)`);
    if (dis.enemyN_gt) hintBits.push(`⚠ 부대 수 열세 — 아군 ${dis.allyN}부대 vs 적 ${dis.enemyN}부대 · 장수를 더 편성하면 유리합니다`);
    if (hintBits.length) body += `<div class="sortie-hint${dis.enemyN_gt ? ' warn-less' : ''}" id="sortie-hint">${hintBits.join('<br>')}</div>`;
    body += `<div class="sortie-sec"><h4>출전 병력 비율 <b id="sortie-commit-lbl">${d.pct}% · ${fmt(commit)}명</b></h4>
      <div class="troop-slider"><span>30%</span><input type="range" min="30" max="100" step="5" value="${d.pct}" id="sortie-pct"><span>100%</span></div>
      <div class="sortie-preview" id="sortie-per-chips" style="margin-top:6px">${sortiePerChipsHTML(d, alloc, al.weights)}</div>
      <div class="guide-box" style="margin-top:8px">상성: <b>창병 > 기병 > 궁병 > 창병</b> · 고지대 공격 <b>+15%</b> · 숲 방어 <b>+</b> · 측면 기습 시 사기 급락 → <b>패주</b>(패주한 부대 병력은 전장 이탈) · 전투 중 부대를 골라 진형(학익·방원·봉시)을 바꾸고 적을 누르면 <b>돌격</b>(재사용 10초) · <b>화계·고무·일제사격·일기토</b>는 직접 누를 때만 발동하는 수동 전술입니다(자동 지휘는 쓰지 않으며, 결과창에 발동 횟수·추정 피해 절감이 표시됩니다).</div>
    </div>`;
    body += sortieStayHTML(d, stay);
    const apOut = S.ap < 1;
    openModal({
      title: `출진 — ${srcCity.name} → ${tgt.c.name}`, tag: `${tgtFac.name} 공격`, body, closable: true, cls: 'sortie-modal',
      foot: `${apOut ? '<span class="foot-note bad" id="sortie-ap-note">⚡ 행동력(AP) 부족 — 다음 달에 회복됩니다</span>' : ''}<button class="btn btn-dark" id="btn-sortie-cancel">물러난다</button><button class="btn btn-gold${apOut ? ' ap-locked' : ''}${(stay.warns.length || dis.enemyN_gt) ? ' warn-go' : ''}" id="btn-sortie-go" ${d.picked.length === 0 ? 'disabled' : ''} ${apOut ? 'data-ap-lock="1"' : ''}>⚡1 ⚔ 출진한다!</button>`,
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
        if (slider) slider.addEventListener('input', () => {
          d.pct = parseInt(slider.value, 10);
          updateSortieDynamic();
        });
        $('#btn-sortie-cancel').addEventListener('click', () => { sfx('click'); closeModal(); sortieDraft = null; });
        $('#btn-sortie-go').addEventListener('click', () => {
          if (!d.picked.length || $('#btn-sortie-go').disabled) return;
          if (S.ap < 1) { toast(AP_EMPTY_MSG, 'bad'); sfx('fail'); return; }
          // v1.12: 잔류 0명 경고(v1.8) 또는 부대 수 열세(아군 부대 < 적 부대)면 출진 전 확인 모달
          if (sortieStayInfo(d).warns.length || sortieSquadDisadvantage(d).enemyN_gt) { openSortieConfirmModal(d); return; }
          confirmSortie();
        });
      }
    });
  }
  // v1.8: 출진 모달 실시간 갱신 — 비율 슬라이더·부대 선택 시 잔류 장수/병력·경고 배지·버튼을 즉시 갱신
  function updateSortieDynamic() {
    const d = sortieDraft; if (!d) return;
    const a = sortieAllocation(d);
    const stay = sortieStayInfo(d);
    const lbl = $('#sortie-commit-lbl'); if (lbl) lbl.textContent = `${d.pct}% · ${fmt(a.commit)}명`;
    const chip = $('#sortie-commit-chip'); if (chip) chip.innerHTML = `출전 <b>${fmt(a.commit)}</b> (${d.picked.length}부대)`;
    const rchip = $('#sortie-rest-chip'); if (rchip) rchip.innerHTML = `거점 잔류 <b>${fmt(a.rest)}</b>`;
    const sc = $('#sortie-stay-count-chip'); if (sc) sc.innerHTML = `장수 ${stay.totalOff}명 중 출전 <b>${d.picked.length}</b> · 잔류 <b>${stay.restOff}</b>`;
    const per = $('#sortie-per-chips'); if (per) per.innerHTML = sortiePerChipsHTML(d, a.alloc, a.weights, a.excluded.map((x) => x.id));
    const rp = $('#sortie-rule-pct'); if (rp) rp.textContent = `${d.pct}%`;
    document.querySelectorAll('.sr-pct').forEach((el) => { el.textContent = `${d.pct}%`; });
    const sbox = $('#sortie-stay-box'); if (sbox) sbox.outerHTML = sortieStayHTML(d, stay);
    const go = $('#btn-sortie-go'); if (go) go.classList.toggle('warn-go', stay.warns.length > 0 || sortieSquadDisadvantage(d).enemyN_gt);
  }
  // v1.12: 부대 수 열세 판정 — 아군 부대 수 < 적 수비 부대 수. 출진 모달 안내와 출진 전 확인 모달이 같은 문구를 쓴다
  function sortieSquadDisadvantage(d, planOpt) {
    const plan = planOpt || enemyDefensePlan(d.target);
    const offs = officersAt(d.src, S.faction);
    const allyN = d.picked.length, enemyN = plan.list.length;
    const unpicked = offs.filter((id) => !d.picked.includes(id));
    const enemyN_gt = enemyN > allyN;
    const unpickedTxt = unpicked.length ? ` (미출전 장수 있음: ${unpicked.map((id) => D.OFFICERS[id].name).join(' · ')})` : '';
    return { allyN, enemyN, unpicked, enemyN_gt, txt: `부대 수 열세 — 아군 ${allyN}부대 vs 적 ${enemyN}부대${unpickedTxt}` };
  }
  // v1.8: 잔류 0명(장수 또는 병력) 출진 확인창 — 의도적 올인은 확인 후 가능, 실수로 빈 성 만들기 방지
  function openSortieConfirmModal(d) {
    d = d || sortieDraft; if (!d) return;
    const info = sortieStayInfo(d);
    const dis = sortieSquadDisadvantage(d);
    const srcCity = D.CITIES.find((c) => c.id === d.src), tgt = D.CITIES.find((c) => c.id === d.target);
    const al = sortieAllocation(d);
    const pickedNames = d.picked.map((id) => D.OFFICERS[id].name).join(' · ');
    const leftTxt = [info.noOff ? '장수 <b>0명</b>' : `장수 <b>${info.restOff}명</b>`, info.noTroop ? '병력 <b>0명</b>' : `병력 <b>${fmt(info.restTroops)}명</b>`].join(' · ');
    // v1.12: 부대 수 열세(아군 < 적)면 확인 모달에 강한 경고를 맨 위에 띄운다
    const disRow = dis.enemyN_gt ? `<div class="sc-warn-row sc-warn-squad" data-warn="squad-less">⚠ <b>부대 수 열세 — 아군 ${dis.allyN}부대 vs 적 ${dis.enemyN}부대${dis.unpicked.length ? ` (미출전 장수 있음: ${dis.unpicked.map((id) => D.OFFICERS[id].name).join(' · ')})` : ''}</b></div>` : '';
    const warnNote = info.warns.length
      ? `이대로 출진하면 <b>${srcCity.name}</b>에 ${leftTxt}만 남습니다. 다음 달 적의 침공이 오면 <b>그대로 함락</b>될 수 있습니다.`
      : `아군 부대가 적보다 적으면 <b>각개격파</b>당해 우세한 병력으로도 패할 수 있습니다. 미출전 장수를 더 편성하면 유리합니다.`;
    const title = dis.enemyN_gt ? '⚠ 부대 수 열세 — 정말 이대로 출진할까요?' : '⚠ 잔류 0명 — 정말 이대로 출진할까요?';
    const body = `<div class="sortie-confirm" id="sortie-confirm">
      <div class="sc-route">⚔ <b>${srcCity.name}</b> → <b>${tgt.name}</b> · 출전 <b>${fmt(al.commit)}</b>명 (${d.picked.length}부대 vs 적 ${dis.enemyN}부대)</div>
      <div class="sc-off">출전 장수: ${pickedNames}</div>
      <div class="sc-warn">
        ${disRow}
        ${info.warns.map((w) => `<div class="sc-warn-row" data-warn="${w.code}">⚠ <b>${w.txt}</b></div>`).join('')}
        <div class="sc-warn-note">${warnNote}</div>
      </div>
      <div class="guide-box" style="margin-top:8px">의도한 <b>${dis.enemyN_gt ? '열세 출진·올인' : '올인'}</b>이라면 그대로 출진하세요. 실수라면 <b>돌아가서 조정</b>해 부대나 비율을 바꾸세요.</div>
    </div>`;
    openModal({
      title, tag: `${srcCity.name} → ${tgt.name}`, cls: 'confirm-modal', body, closable: true,
      foot: `<button class="btn btn-dark" id="btn-sc-back">↩ 돌아가서 조정</button><button class="btn btn-red" id="btn-sc-go">⚠ 이대로 출진 (⚡1)</button>`,
      onMount: () => {
        $('#btn-sc-back').addEventListener('click', () => { sfx('click', 0.6); renderSortieModal(); });
        $('#btn-sc-go').addEventListener('click', () => { sfx('horn', 0.9); confirmSortie(true); });
      }
    });
    sfx('fail', 0.6);
  }
  function confirmSortie(force) {
    const d = sortieDraft; if (!d) return;
    if (isGameEnded()) { blockEndedAction(); return; }
    if ((S.rel[S.faction][S.cities[d.target].owner] || 'neutral') === 'ally') { toast('동맹 세력은 공격할 수 없다', 'bad'); return; }
    // v1.8: 잔류 0명이면 확인창을 거친다(force=true는 확인창의 '이대로 출진') · v1.12: 부대 수 열세도 확인창
    if (!force && (sortieStayInfo(d).warns.length || sortieSquadDisadvantage(d).enemyN_gt)) { openSortieConfirmModal(d); return; }
    if (!spendAP(1)) return;
    const srcCs = S.cities[d.src], tgtCs = S.cities[d.target];
    const al = sortieAllocation(d);
    // v1.11: 0명 장수는 제외한 '실제 출전 부대'만 startBattle로 넘긴다 — 미리보기 칩·전투 부대·분배가 같은 원천
    const picked = al.units.map((u) => u.id);
    const alloc = al.units.map((u) => u.men);
    const allyWeights = al.units.map((u) => u.weight);
    const commit = alloc.reduce((a, b) => a + b, 0);
    if (!picked.length) { toast('출전할 부대가 없다 (병력 0명)', 'bad'); sfx('fail'); return; }
    const targetId = d.target, srcId = d.src;
    const prevOwner = tgtCs.owner;
    if ((S.rel[S.faction][prevOwner] || 'neutral') === 'neutral') {
      S.rel[S.faction][prevOwner] = 'war'; S.rel[prevOwner][S.faction] = 'war';
    }
    srcCs.troops -= commit;
    closeModal(); sortieDraft = null;
    sfx('horn', 1); sfx('drum2', 0.8);
    startBattle(srcId, targetId, picked, commit, alloc, allyWeights);
  }

  // ============================================================
  // v1.1: 장수 이동 (다중 선택 일괄 이동 · AP 1)
  // ============================================================
  function fixGovernor(cid) {
    const cs = S.cities[cid]; if (!cs || !cs.owner) return;
    const list = officersAt(cid, cs.owner);
    const cur = cs.governor;
    if (cur && S.officers[cur] && S.officers[cur].alive && S.officers[cur].faction === cs.owner && S.officers[cur].city === cid) return;
    const ruler = D.FACTIONS[cs.owner] ? D.FACTIONS[cs.owner].ruler : null;
    cs.governor = list.includes(ruler) ? ruler : (list.slice().sort((a, b) => D.OFFICERS[b].s[2] - D.OFFICERS[a].s[2])[0] || null);
  }
  function moveTargetsOf(from) {
    const adj = D.CITY_NEIGHBORS[from] || [];
    return myCities().filter((x) => x !== from).sort((a, b) => (adj.includes(b) ? 1 : 0) - (adj.includes(a) ? 1 : 0));
  }
  function openMoveModal(cid) {
    cid = cid || S.selectedCity;
    if (isGameEnded()) { blockEndedAction(); return; }
    const cs = S.cities[cid];
    if (cs.owner !== S.faction) { toast('아군 거점에서만 장수를 이동할 수 있다', 'bad'); return; }
    const mine = myCities().filter((x) => x !== cid);
    if (mine.length < 1) { toast('이동할 다른 아군 거점이 없다', 'bad'); return; }
    const offs = officersAt(cid, S.faction);
    if (!offs.length) { toast('이 거점에 주둔한 장수가 없다', 'bad'); return; }
    if (S.ap < 1) { toast(AP_EMPTY_MSG, 'bad'); sfx('fail'); return; }
    moveDraft = { from: cid, to: moveTargetsOf(cid)[0], picked: [] };
    renderMoveModal();
  }
  function renderMoveModal() {
    const d = moveDraft; if (!d) return;
    const prevScroll = isModalOpen() && $('#modal-body') ? $('#modal-body').scrollTop : 0;
    const fc = D.CITIES.find((x) => x.id === d.from), fcs = S.cities[d.from];
    const fromOffs = officersAt(d.from, S.faction).slice().sort((a, b) => (D.OFFICERS[b].s[0] + D.OFFICERS[b].s[2]) - (D.OFFICERS[a].s[0] + D.OFFICERS[a].s[2]));
    const targets = moveTargetsOf(d.from);
    if (!targets.includes(d.to)) d.to = targets[0];
    const adj = D.CITY_NEIGHBORS[d.from] || [];
    const tc = D.CITIES.find((x) => x.id === d.to);
    const apOut = S.ap < 1;
    let body = `<div class="mv-origin">출발 <b>${fc.name}</b> <span style="color:var(--muted)">· 주둔 장수 ${fromOffs.length}명 · 병력 ${fmt(fcs.troops)}</span><span class="mv-arrow">➜ 도착 <b style="color:var(--gold-hi)">${tc.name}</b></span></div>`;
    body += `<div class="mv-sec"><h4>도착 거점 <small>내 보유 거점 ${targets.length}곳 · 인접 여부 표시</small></h4><div class="mv-dest-list">`;
    targets.forEach((tid) => {
      const c = D.CITIES.find((x) => x.id === tid), cs = S.cities[tid];
      const isAdj = adj.includes(tid);
      body += `<button class="mv-dest ${tid === d.to ? 'sel' : ''}" data-mv-dest="${tid}"><span class="md-dot"></span><span><span class="md-name">${c.name}</span><br><span class="md-sub">주둔 ${officersAt(tid, S.faction).length}명 · 병력 ${fmt(cs.troops)}</span></span><span class="md-flag${isAdj ? '' : ' far'}">${isAdj ? '인접' : '원거리'}</span></button>`;
    });
    body += `</div></div>`;
    body += `<div class="mv-sec"><h4><span>이동할 장수 선택 <b style="color:var(--gold-hi)">${d.picked.length}/${fromOffs.length}</b></span><span class="mv-tools"><button type="button" id="mv-selall">전체 선택</button><button type="button" id="mv-selnone">전체 해제</button></span></h4><div class="mv-off-list">`;
    fromOffs.forEach((id) => {
      const dd = D.OFFICERS[id], o = S.officers[id], t = D.TYPES[dd.t];
      const sel = d.picked.includes(id);
          body += `<label class="mv-off ${sel ? 'sel' : ''}" data-mv-off="${id}"><input type="checkbox" data-mv-chk="${id}" ${sel ? 'checked' : ''}><span class="mv-chk">${sel ? '✓' : ''}</span>${ptHTML(dd.p, '', dd.name)}<span><span class="mo-name">${dd.name} <span style="font-size:10px;color:${t.color}">${t.icon}${t.name}</span>${id === S.heroId ? ' <span style="font-size:9px;color:#ffd97a">군주</span>' : ''}${id === fcs.governor ? ' <span style="font-size:9px;color:#ffd97a">성주</span>' : ''}</span><span class="mo-sub">${statNums(id)} · Lv.${o.level || 1}</span></span></label>`;
    });
    body += `</div>`;
    const allSel = fromOffs.length > 0 && d.picked.length === fromOffs.length;
    body += `<div class="mv-warn ${allSel ? '' : 'off'}" id="mv-warn">⚠ 출발 거점 <b>${fc.name}</b>에 장수가 0명이 됩니다 — 방어가 취약해집니다</div>`;
    body += `<div class="mv-summary" id="mv-summary">${d.picked.length ? `<b>${D.OFFICERS[d.picked[0]].name}</b>${d.picked.length > 1 ? ` 외 ${d.picked.length - 1}명` : ''} → <b>${tc.name}</b>${josaTail(tc.name, 'ro')} 이동 · 행동력 <b>⚡1</b> 소모` : '이동할 장수를 선택하시오 (행동력 ⚡1)'}</div>`;
    body += `</div>`;
    openModal({
      title: `⇄ 장수 이동 — ${fc.name} → ${tc.name}`, tag: '행동력 ⚡1', body, closable: true,
      foot: `<button class="btn btn-dark" id="btn-move-cancel">취소</button><button class="btn btn-gold${apOut ? ' ap-locked' : ''}" id="btn-move-go" ${d.picked.length === 0 ? 'disabled' : ''} ${apOut ? 'data-ap-lock="1"' : ''}>⇄ 이동 확정 (⚡1)</button>`,
      onMount: (b) => {
        b.querySelectorAll('[data-mv-dest]').forEach((el) => el.addEventListener('click', () => { d.to = el.dataset.mvDest; sfx('click', 0.6); renderMoveModal(); }));
        b.querySelectorAll('[data-mv-off]').forEach((el) => el.addEventListener('click', (ev) => {
          ev.preventDefault();
          const id = el.dataset.mvOff;
          if (d.picked.includes(id)) d.picked = d.picked.filter((x) => x !== id); else d.picked.push(id);
          sfx('click', 0.5); renderMoveModal();
        }));
        const sa = $('#mv-selall'); if (sa) sa.addEventListener('click', () => { d.picked = officersAt(d.from, S.faction).slice(); sfx('select', 0.6); renderMoveModal(); });
        const sn = $('#mv-selnone'); if (sn) sn.addEventListener('click', () => { d.picked = []; sfx('click', 0.6); renderMoveModal(); });
        $('#btn-move-cancel').addEventListener('click', () => { sfx('click'); moveDraft = null; closeModal(); });
        $('#btn-move-go').addEventListener('click', () => confirmMove());
      }
    });
    const mb = $('#modal-body'); if (mb) mb.scrollTop = prevScroll;
  }
  function confirmMove() {
    const d = moveDraft; if (!d) return;
    if (isGameEnded()) { blockEndedAction(); return; }
    const ids = (d.picked || []).filter((id) => S.officers[id] && S.officers[id].alive && S.officers[id].faction === S.faction && S.officers[id].city === d.from);
    if (!ids.length) { toast('이동할 장수를 선택하시오', 'bad'); return; }
    if (!S.cities[d.to] || S.cities[d.to].owner !== S.faction) { toast('도착 거점이 아군 거점이 아니다', 'bad'); return; }
    if (!spendAP(1)) return;
    const from = d.from, to = d.to;
    ids.forEach((id) => { S.officers[id].city = to; if (S.officers[id].governorFix) delete S.officers[id].governorFix; });
    fixGovernor(from); fixGovernor(to);
    const fc = D.CITIES.find((x) => x.id === from), tc = D.CITIES.find((x) => x.id === to);
    const names = ids.map((id) => D.OFFICERS[id].name);
    const msg = names.length > 1 ? `${names[0]} 외 ${names.length - 1}명: ${fc.name} → ${tc.name} 이동` : `${names[0]}: ${fc.name} → ${tc.name} 이동`;
    moveDraft = null;
    closeModal();
    MAP.addMarch(from, to, D.FACTIONS[S.faction].color, `장수 ${ids.length}명 이동`);
    const spare = officersAt(from, S.faction).length;
    toast(msg, 'gold');
    if (spare === 0) setTimeout(() => toast(`⚠ ${fc.name}에 주둔 장수가 없다 — 방어가 취약하다`, 'bad'), 650);
    sfx('horse', 0.9);
    renderAll(); saveGame();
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
  function startBattle(srcId, targetId, picked, commit, allyAlloc, allyWeights) {
    if (isGameEnded()) { blockEndedAction(); return; }
    const tgtCs = S.cities[targetId], tgtCity = D.CITIES.find((c) => c.id === targetId), srcCity = D.CITIES.find((c) => c.id === srcId);
    const enemyFacId = tgtCs.owner;
    const enemyFac = D.FACTIONS[enemyFacId], allyFac = D.FACTIONS[S.faction];
    // 적 부대 — 미리보기(enemyDefensePlan)와 같은 편성·분배를 그대로 쓴다
    const plan = enemyDefensePlan(targetId);
    const enemyUnits = plan.list.map((u, i) => {
      const un = u.generic ? genericUnit(i, enemyFacId) : unitDesc(u.id);
      un.isCommander = u.isCommander; un.weight = u.isCommander ? 1.55 : 1.0;
      return un;
    });
    const allyUnits = picked.map((id) => unitDesc(id));
    // v1.9: 지휘관 표시를 분배 가중치(군주·성주 1.55배)와 동일한 기준으로 맞춘다 — 예전에는 무조건 picked[0]만 ★
    const allyRulerId = allyFac.ruler, allySrcGovId = S.cities[srcId] ? S.cities[srcId].governor : null;
    allyUnits.forEach((u, i) => {
      u.isCommander = (u.id === allyRulerId || u.id === allySrcGovId);
      u.weight = (allyWeights && allyWeights[i] != null) ? allyWeights[i] : (u.isCommander ? 1.55 : 1.0);
    });
    if (allyUnits.length && !allyUnits.some((u) => u.isCommander)) allyUnits[0].isCommander = true;
    // 아군 부대별 병력: 출진 화면(sortieAllocation)이 계산한 분배를 그대로 전달 — 같은 단일 배분 함수 결과
    const aAlloc = (allyAlloc && allyAlloc.length === allyUnits.length && allyAlloc.reduce((a, b) => a + b, 0) === commit) ? allyAlloc.slice() : null;
    const config = {
      title: `${tgtCity.name} 공방전`,
      seed: S.seed + S.turn * 977 + targetId.length * 131,
      timeLimit: 100,
      ally: { name: allyFac.name, men: commit, allocs: aAlloc, units: allyUnits, faction: { color: allyFac.color, light: allyFac.light, dark: allyFac.dark } },
      enemy: { name: enemyFac.name, men: plan.troops, allocs: plan.alloc, units: enemyUnits, faction: { color: enemyFac.color, light: enemyFac.light, dark: enemyFac.dark } }
    };
    pendingBattle = { srcId, targetId, picked, commit, allyAlloc: aAlloc, enemyFacId, enemyUnits, allyUnits };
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
      // v1.9: 점령지 성주 = 출전 부대 중 지휘관(군주·성주 가중치 1.55배와 같은 기준), 없으면 picked[0]
      const capRulerId = D.FACTIONS[S.faction].ruler;
      tgtCs.governor = pb.picked.find((id) => id === capRulerId || id === srcCs.governor) || pb.picked[0];
      // v1.4: 출진 장수의 점령지 이동은 "점령 후 거처" 선택(기본: 최소 1명 본거지 자동 잔류)으로 결정한다.
      //   → pendingPrisoners에 picked/srcId를 보관하고 아래 applyPostCaptureGarrison로 배치
      fixGovernor(pb.srcId); fixGovernor(pb.targetId);
      // 패배 세력 장수 처리 — v1.6: 생포 / 후퇴·도주(인접 또는 최단 아군 거점) / 탈출(재야 전환) 확률 분기
      const prevOfficers = officersAt(pb.targetId, prevOwner);
      const restCities = citiesOf(prevOwner).filter((x) => x !== pb.targetId);
      const prisoners = [], retreated = [], escaped = [];
      const euRes = {}; (res.enemyUnits || []).forEach((u) => { euRes[u.id] = u; });
      prevOfficers.forEach((id) => {
        const d = D.OFFICERS[id], of = S.officers[id];
        const isRuler = !!(D.FACTIONS[prevOwner] && D.FACTIONS[prevOwner].ruler === id);
        const ur = euRes[id];
        // 기본 생포율: 일반 25~45% · 군주 15~25%
        let cap = isRuler ? (0.15 + srnd() * 0.10) : (0.25 + srnd() * 0.20);
        if (ur) {
          const frac = ur.men / Math.max(1, ur.maxMen);
          if (ur.routed || ur.eliminated) cap += 0.12;   // 부대 패주·전멸
          if (frac < 0.30) cap += 0.08;                   // 병력 소진
        }
        if (restCities.length === 0) cap += 0.08;         // 최후 거점 — 도망칠 곳이 없다
        if (d.s[0] >= 90) cap -= 0.05;                    // 민첩한 무장은 도주에 유리
        cap = clamp(cap, isRuler ? 0.15 : 0.22, 0.72);
        if (srnd() < cap) { prisoners.push(id); return; }
        if (restCities.length) {
          const to = nearestRetreatCity(pb.targetId, restCities);
          of.city = to; of.governorFix = true;
          retreated.push({ id, toId: to, toName: D.CITIES.find((c) => c.id === to).name });
        } else {
          // 세력 멸망 — 일부는 빠져나가 재야로 은둔한다 (등용 가능한 재야 인재)
          of.faction = 'free'; of.city = pb.targetId; of.bond = 0; of.bonded = false; of.bondMonth = -1;
          escaped.push({ id, cityId: pb.targetId, cityName: tgtCity.name });
        }
      });
      S.stats.battles = (S.stats.battles || 0) + 1;
      S.stats.prisoners = (S.stats.prisoners || 0) + prisoners.length;
      // v1.6: 공훈 기록 — 부대별 격파 수 + 출전 보너스
      (res.allyUnits || []).forEach((u) => addMerit(u.id, Math.round(u.killed || 0) + 20));
      addMerit(S.heroId, 25);
      // 재야로 이미 죽은 경우 제외
      let lootNote = '';
      if (pb.enemyUnits.some((u) => u.id === 'lvbu') && !S.flags.lvbuLooted) {
        S.flags.lvbuLooted = true;
        ['chitu', 'fangtian'].forEach((it) => { if (!S.hero.items.includes(it)) S.hero.items.push(it); });
        lootNote = '🐎 여포가 버리고 간 <b>적토마</b>와 <b>방천화극</b>을 노획했다! (장수 탭 → 장비 교체)';
      }
      // 수도가 아니게 된 이전 세력 거점 수도 보정
      if (restCities.length && !restCities.some((x) => S.cities[x].capital)) S.cities[restCities[0]].capital = true;
      restCities.forEach((cid) => fixGovernor(cid));
      S.stats.battlesWon++;
      S.stats.captured++;
      pendingBattle = null;
      // v1.3: 미처리 포로를 저장 상태에 보관 → 선택 전에 종료/새로고침해도 불러오기 때 선택창 복구
      // v1.4: picked(출진 장수) · stayMode(잔류 방식) · stayIds(직접 선택)도 함께 보관
      const srcCityObj = D.CITIES.find((c) => c.id === pb.srcId);
      S.pendingPrisoners = {
        targetId: pb.targetId, prevOwner, ids: prisoners.slice(), srcId: pb.srcId, done: {},
        retreated: retreated.slice(), escaped: escaped.slice(),
        allyMenLeft: res.allyMenLeft, allyCommitted: res.allyCommitted, enemyLost: res.enemyLost,
        allyRecovered: res.allyRecovered || 0,
        allyRecoveredWounded: res.allyRecoveredWounded || 0, allyRecoveredFled: res.allyRecoveredFled || 0,
        allyFieldLeft: res.allyFieldLeft != null ? res.allyFieldLeft : res.allyMenLeft,
        allyUnits: (res.allyUnits || []).map((u) => ({ id: u.id, name: u.name, men: u.men, maxMen: u.maxMen, routed: !!u.routed, eliminated: !!u.eliminated,
          recovered: u.recovered || 0, recoveredWounded: u.recoveredWounded || 0, recoveredFled: u.recoveredFled || 0 })),
        manualUses: res.manualUses || 0, manualBreakdown: res.manualBreakdown || null, manualSaved: res.manualSaved || 0,
        lootGold, lootFood, lootNote,
        picked: pb.picked.slice(), stayMode: 'auto', stayIds: [], srcName: srcCityObj ? srcCityObj.name : '',
        tgtName: tgtCity.name
      };
      applyPostCaptureGarrison(S.pendingPrisoners);
      renderAll(); saveGame();
      openVictoryModal(S.pendingPrisoners);
    } else {
      // 패배: 적 잔존 병력 반영
      tgtCs.troops = Math.max(100, res.enemyMenLeft);
      S.fame = Math.max(0, S.fame - 4);
      S.stats.battles = (S.stats.battles || 0) + 1;
      (res.allyUnits || []).forEach((u) => addMerit(u.id, Math.round(u.killed || 0) + 8));
      pendingBattle = null;
      openDefeatModal({ res, pb, tgtCity });
      renderAll(); saveGame();
    }
  }
  // v1.6: 공훈 — 전투에서 격파한 적·출전 보너스 누적 (명예의 전당 정렬근거)
  function addMerit(oid, n) {
    if (!oid || !S.officers[oid]) return;
    if (!S.merit || typeof S.merit !== 'object') S.merit = {};
    S.merit[oid] = (S.merit[oid] || 0) + Math.max(0, Math.round(n || 0));
  }
  function meritOf(oid) {
    const o = S.officers[oid];
    const m = (S.merit && S.merit[oid]) || 0;
    if (m > 0) return m;
    // 구세이브 호환 — 공훈 기록이 없으면 레벨·경험으로 대체
    return o ? Math.round((o.level || 1) * 12 + (o.exp || 0) * 0.1) : 0;
  }
  // v1.6: 후퇴 목적지 — 인접한 아군 거점 우선, 없으면 최단 거리 아군 거점
  function nearestRetreatCity(fromId, restCities) {
    if (!restCities || !restCities.length) return null;
    const adj = (D.CITY_NEIGHBORS[fromId] || []).filter((n) => restCities.includes(n));
    if (adj.length) return adj[Math.floor(srnd() * adj.length)];
    const fc = D.CITIES.find((c) => c.id === fromId);
    return restCities.slice().sort((a, b) => {
      const ca = D.CITIES.find((c) => c.id === a), cb = D.CITIES.find((c) => c.id === b);
      return Math.hypot(ca.x - fc.x, ca.y - fc.y) - Math.hypot(cb.x - fc.x, cb.y - fc.y);
    })[0];
  }
  // v1.6: 충성 성향 — 같은 성씨(한자 첫 글자)는 '가족', 세력별 직계 충신은 '충신'
  function loyaltyOf(oid, facId) {
    const d = D.OFFICERS[oid], fac = facId && D.FACTIONS[facId] ? D.FACTIONS[facId] : null;
    if (!fac || !d) return { core: false, label: '일반' };
    const rd = D.OFFICERS[fac.ruler];
    if (rd && d.hanzi && rd.hanzi && d.hanzi[0] === rd.hanzi[0]) return { core: true, label: '가족' };
    const list = (D.CORE_LOYAL && D.CORE_LOYAL[facId]) || [];
    if (list.indexOf(oid) >= 0) return { core: true, label: '충신' };
    return { core: false, label: '일반' };
  }
  // v1.6: 포로 등용 확률 — 영지 잔존 여부 · 군주 거부 · 충신/가족 · 매력·명성·호감 반영
  //  · 군주 + 영지 잔존 → 0% (절대 거부: "아직 남은 영지가 있다")
  //  · 영지 잔존 + 핵심 충신/가족 → 5~18% · 일반 → 15~38%
  //  · 세력 멸망(영지 0) → 45~85% · 군주 35~55%
  function prisonerRecruitInfo(oid, pp) {
    const d = D.OFFICERS[oid], of = S.officers[oid];
    pp = pp || S.pendingPrisoners || null;
    const prevOwner = (pp && pp.prevOwner) || (of && of.faction) || null;
    const fac = prevOwner && D.FACTIONS[prevOwner] ? D.FACTIONS[prevOwner] : null;
    const isRuler = !!(fac && fac.ruler === oid);
    const restCities = (prevOwner && prevOwner !== 'free') ? citiesOf(prevOwner) : [];
    const restN = restCities.length;
    const aliveFaction = restN > 0;
    const loy = loyaltyOf(oid, prevOwner);
    const reasons = [];
    const heroM = heroStats().meili;
    const fame = S.fame || 0;
    const charmN = clamp((heroM - 50) / 50, 0, 1);
    const fameN = clamp((fame - 30) / 150, 0, 1);
    const bond = (of && of.bond) || 0;
    const bonded = !!(of && of.bonded);
    const talent = clamp((d.s[0] + d.s[1]) / 200, 0, 1);
    if (of && of.noRecruitUntilTurn != null && S.turn < of.noRecruitUntilTurn) {
      reasons.push({ text: `석방 후 ${of.noRecruitUntilTurn - S.turn}개월 등용 불가`, cls: 'bad' });
      reasons.push(aliveFaction ? { text: '세력 잔존', cls: 'warn' } : { text: '세력 멸망', cls: 'good' });
      return { chance: 0, refuse: false, locked: true, restN, isRuler, loy, reasons };
    }
    if (isRuler && aliveFaction) {
      reasons.push({ text: '세력 잔존', cls: 'warn' }, { text: '군주 거부 0%', cls: 'bad' }, { text: `잔존 거점 ${restN}곳`, cls: '' });
      return { chance: 0, refuse: true, locked: false, restN, isRuler, loy, reasons };
    }
    let chance;
    if (aliveFaction) {
      if (loy.core) {
        // 핵심 충신·가족 — 영지가 남아 있는 동안 잘 꺾이지 않는다
        chance = 5 + charmN * 4 + fameN * 3 + bond / 40 + (bonded ? 2 : 0) - Math.min(5, restN * 1.2) - talent * 2;
        chance = clamp(chance, 5, 18);
      } else {
        chance = 16 + charmN * 8 + fameN * 6 + bond / 20 + (bonded ? 4 : 0) + (1 - talent) * 4 - Math.min(6, restN * 1.5);
        chance = clamp(chance, 15, 38);
      }
      reasons.push({ text: '세력 잔존', cls: 'warn' });
      reasons.push({ text: loy.core ? (loy.label === '가족' ? '가족·충신' : '충신') : '일반', cls: loy.core ? 'bad' : '' });
      reasons.push({ text: `잔존 거점 ${restN}곳`, cls: '' });
    } else if (isRuler) {
      // 멸망한 군주 — 보수적이지만 등용 가능
      chance = 32 + charmN * 10 + fameN * 8 + bond / 25 + (bonded ? 4 : 0) - talent * 4;
      chance = clamp(chance, 35, 55);
      reasons.push({ text: '세력 멸망', cls: 'good' }, { text: '군주', cls: 'gold' });
    } else {
      chance = 50 + charmN * 12 + fameN * 10 + bond / 12 + (bonded ? 6 : 0) - talent * 8 - (loy.core ? 14 : 0);
      chance = clamp(chance, 45, 85);
      reasons.push({ text: '세력 멸망', cls: 'good' });
      if (loy.core) reasons.push({ text: loy.label, cls: 'bad' });
    }
    if (bonded) reasons.push({ text: '의형제', cls: 'gold' });
    if (of && of.freedTurn != null) {
      const since = S.turn - of.freedTurn;
      if (since < 6) chance -= 25; else if (since < 12) chance -= 10;
    }
    chance = Math.round(clamp(chance, 0, 100));
    return { chance, refuse: false, locked: false, restN, isRuler, loy, reasons };
  }
  function prisonerChance(oid, pp) { return prisonerRecruitInfo(oid, pp).chance; }
  function recruitLockLeft(o) {
    if (!o || o.noRecruitUntilTurn == null) return 0;
    return Math.max(0, o.noRecruitUntilTurn - S.turn);
  }
  // v1.3: 석방 후폭풍 — 군주는 남은 거점 세력으로 복귀(없으면 재야 은둔), 6개월 등용 쿨다운, 세력 원한 상승
  //  반환: 'ruler-return' | 'ruler-exile' | 'free'
  function releasePrisoner(id, pp) {
    const o = S.officers[id];
    const prevOwner = pp.prevOwner;
    const isRuler = !!(D.FACTIONS[prevOwner] && D.FACTIONS[prevOwner].ruler === id);
    const restCities = citiesOf(prevOwner).filter((x) => x !== pp.targetId);
    o.freedTurn = S.turn; o.bond = 0; o.bonded = false; o.bondMonth = -1;
    S.grudge = S.grudge || {};
    S.grudge[prevOwner] = Math.min(9, (S.grudge[prevOwner] || 0) + (isRuler ? 2 : 1));
    if (isRuler) {
      o.noRecruitUntilTurn = S.turn + 6;
      if (restCities.length) { o.faction = prevOwner; o.city = restCities[0]; fixGovernor(restCities[0]); return 'ruler-return'; }
      o.faction = 'free'; o.city = pp.targetId; return 'ruler-exile';
    }
    o.noRecruitUntilTurn = S.turn + 3;
    o.faction = 'free'; o.city = pp.targetId;
    return 'free';
  }
  // v1.4: 점령 후 거처 — 본거지(srcId) 공백 방지
  //   stayMode: 'auto'(기본) = 본거지에 다른 주둔 장수가 없으면 가장 약한 1명 자동 잔류 (군주 제외 우선)
  //             'all' = 전원 점령지로 이동 · 'manual' = stayIds 직접 선택 (점령지에 최소 1명은 남긴다)
  function pickedOf(pp) { return (pp && Array.isArray(pp.picked)) ? pp.picked : []; }
  function srcOthersOf(pp) {
    const picked = pickedOf(pp);
    return officersAt(pp.srcId, S.faction).filter((id) => !picked.includes(id));
  }
  function effectiveStay(pp) {
    const picked = pickedOf(pp);
    const srcId = pp && pp.srcId;
    if (!picked.length || !srcId) return [];
    if (pp.stayMode === 'all') return [];
    if (pp.stayMode === 'manual') {
      const ids = (pp.stayIds || []).filter((id) => picked.includes(id));
      return ids.length >= picked.length ? ids.slice(0, picked.length - 1) : ids;
    }
    if (srcOthersOf(pp).length >= 1) return [];
    if (picked.length < 2) return [];
    const pool = picked.filter((id) => id !== S.heroId);
    const cands = pool.length ? pool : picked;
    const weakest = cands.slice().sort((a, b) => ((D.OFFICERS[a].s[0] + D.OFFICERS[a].s[2]) - (D.OFFICERS[b].s[0] + D.OFFICERS[b].s[2])) || (D.OFFICERS[a].s[0] - D.OFFICERS[b].s[0]))[0];
    return [weakest];
  }
  function applyPostCaptureGarrison(pp) {
    const picked = pickedOf(pp);
    if (!picked.length || !pp.srcId) return [];
    const stay = effectiveStay(pp);
    picked.forEach((id) => {
      const o = S.officers[id]; if (!o) return;
      const oldCity = o.city;
      o.city = stay.includes(id) ? pp.srcId : pp.targetId;
      if (oldCity !== o.city) delete o.governorFix;
    });
    fixGovernor(pp.srcId); fixGovernor(pp.targetId);
    return stay;
  }
  // v1.15: 손실률 구간에 맞는 승리 문구 — 자동 손실 24%를 '대승리'로 부르던 괴리 해소
  //   ≤12% 대승리 · 13~28% 승리 · 29~45% 격전 승 · >45% 신승
  function victoryGrade(lossPct) {
    const p = Math.max(0, Math.round(lossPct || 0));
    if (p <= 12) return { key: 'great', title: '⚔ 대승리', big: '대 승 리', mini: '대승리' };
    if (p <= 28) return { key: 'win', title: '⚔ 승리', big: '승 리', mini: '승리' };
    if (p <= 45) return { key: 'hard', title: '⚔ 격전 승', big: '격 전 승', mini: '격전 승' };
    return { key: 'close', title: '⚔ 신승', big: '신 승', mini: '신승' };
  }
  function openVictoryModal(pp) {
    const tgtCity = D.CITIES.find((c) => c.id === pp.targetId);
    const prevFac = D.FACTIONS[pp.prevOwner];
    const list = (pp.ids || []).filter((id) => S.officers[id] && S.officers[id].alive).sort((a, b) => prisonerChance(b, pp) - prisonerChance(a, pp));
    // 이미 처리한 포로 상태는 저장된 done에서 복원 (선택 전 종료 후 불러오기 → 처리한 것은 그대로 유지)
    const prState = Object.assign({}, pp.done || {});
    const markDone = (id, st) => { prState[id] = st; pp.done = pp.done || {}; pp.done[id] = st; };
    const heroData = D.OFFICERS[S.heroId];
    const picked = pickedOf(pp);
    const srcName = pp.srcName || (pp.srcId ? (D.CITIES.find((c) => c.id === pp.srcId) || {}).name || '' : '');
    // v1.11: 복귀 요약 — 전장 생존 + 경상 복귀 + 패주 재집결 = 최종 잔존 (모두 정수, 합계 오차 0)
    const committed = Math.max(0, pp.allyCommitted || 0);
    const leftMen = Math.max(0, pp.allyMenLeft || 0);
    const lostMen = Math.max(0, committed - leftMen);            // 최종 손실
    const recMen = Math.max(0, pp.allyRecovered || 0);
    const woundedBack = Math.min(recMen, Math.max(0, pp.allyRecoveredWounded || 0));
    const fledBack = Math.max(0, recMen - woundedBack);          // 경상 + 패주 재집결 = 복귀 합계 보장(구세이브 호환)
    const fieldLeft = pp.allyFieldLeft != null ? pp.allyFieldLeft : Math.max(0, committed - lostMen - recMen);
    const rawLost = Math.max(0, committed - fieldLeft);          // 전투 손실(복귀 전) = 전사·패주 이탈
    const lossPct = committed ? Math.round(lostMen / committed * 100) : 0;
    const grade = victoryGrade(lossPct);
    // v1.9/v1.11: 전투 직후 부대별 잔존 병력 + 부대별 복귀 인원(↩ +N)
    const aUnits = (pp.allyUnits || []).filter((u) => u && u.id);
    let unitBlock = '';
    if (aUnits.length) {
      const shown = aUnits.map((u) => ({
        name: u.name, men: Math.max(0, Math.round(u.men || 0)), routed: !!u.routed, eliminated: !!u.eliminated,
        rec: Math.max(0, Math.round(u.recovered || 0)), recW: Math.max(0, Math.round(u.recoveredWounded || 0)), recF: Math.max(0, Math.round(u.recoveredFled || 0))
      }));
      let sumShown = shown.reduce((a, u) => a + u.men, 0);
      const diff = leftMen - sumShown;   // 반올림 오차 보정(구세이브 호환) — 부대별 합계 = 최종 잔존
      if (diff && shown.length) {
        let bi = 0; shown.forEach((u, i) => { if (u.men > shown[bi].men) bi = i; });
        shown[bi].men = Math.max(0, shown[bi].men + diff);
        sumShown = shown.reduce((a, u) => a + u.men, 0);
      }
      const chipHtml = shown.map((u) => {
        if (u.rec > 0) {
          const tip = `경상 복귀 +${fmt(u.recW)}${u.recF > 0 ? ` · 패주 재집결 +${fmt(u.recF)}` : ''}`;
          return `<span class="ru-chip returned" title="${tip}">${u.name} <b>${fmt(u.men)}</b> <em>↩ +${fmt(u.rec)}</em></span>`;
        }
        if ((u.routed || u.eliminated) && u.men <= 0) return `<span class="ru-chip routed">${u.name} <b>${u.eliminated ? '전투불능' : '패주·이탈'}</b></span>`;
        return `<span class="ru-chip">${u.name} <b>${fmt(u.men)}</b></span>`;
      }).join('');
      unitBlock = `<div class="result-units" id="result-units">
        <div class="ru-h">⚔ 부대별 잔존 · 복귀 <small>출전 분배(${fmt(committed)}) → 전투·복귀 결과 · ↩ = 복귀 인원</small></div>
        <div class="ru-chips">${chipHtml}</div>
        <div class="ru-note">부대별 합계 <b>${fmt(sumShown)}</b> = 최종 잔존 <b>${fmt(leftMen)}</b>명 ${sumShown === leftMen ? '✓' : '⚠'} · 점령지 <b>거점 상세</b>의 장수별 병력은 이 생존 총병력을 점령 후 주둔 장수 전원(합류한 포로 포함)에게 1.55배 가중으로 다시 나눈 표시값입니다(합계는 항상 거점 총병력과 일치).</div>
      </div>`;
    }
    const detailBits = [];
    if (picked.length && pp.srcId) detailBits.push('🏰 거처');
    if (list.length) detailBits.push(`🎯 포로 ${list.length}명 처우`);
    const retN = (pp.retreated || []).length + (pp.escaped || []).length;
    if (retN) detailBits.push(`🏃 후퇴·탈출 ${retN}명`);
    const hasDetail = detailBits.length > 0;
    const manualLine = manualSummaryHTML(pp);
    const body = `<div class="result-wrap res-step1" id="res-step1" data-grade="${grade.key}">
      <div class="result-title" data-grade="${grade.key}">${grade.big}</div>
      <div class="result-sub">${tgtCity.name} 점령 — ${prevFac.name} 격파 · 최종 손실 ${lossPct}%</div>
      <div class="res-hero" id="res-hero">
        <div class="result-stats res-kpis">
          <div>총 투입<b>${fmt(committed)}</b></div>
          <div>전투 손실<b>${fmt(rawLost)}</b></div>
          <div>최종 손실<b>${fmt(lostMen)} <small class="kpi-pct">(${lossPct}%)</small></b></div>
          <div class="stat-left">아군 잔존<b>${fmt(leftMen)}</b></div>
        </div>
        <div class="res-recover" id="res-recover">
          <span class="rr r1">전장 생존 <b>${fmt(fieldLeft)}</b></span><i class="rr-op">+</i><span class="rr r2">경상 복귀 <b>+${fmt(woundedBack)}</b></span><i class="rr-op">+</i><span class="rr r3">패주 재집결 <b>+${fmt(fledBack)}</b></span><i class="rr-op">=</i><span class="rr r4">최종 잔존 <b>${fmt(leftMen)}</b></span>
        </div>
      </div>
      <div class="res-rewards" id="res-rewards">
        <span>⚔ 적 섬멸 <b>${fmt(pp.enemyLost)}</b></span><span>💰 노획 금화 <b>+${fmt(pp.lootGold)}</b></span><span>🌾 노획 군량 <b>+${fmt(pp.lootFood)}</b></span><span>★ 명성 <b>+14</b></span><span>${heroData.name} 경험 <b>+110</b></span>
      </div>
      ${manualLine}
      ${unitBlock}
      <div class="result-note">🏯 <b>${tgtCity.name}</b>${josaTail(tgtCity.name, 'i')} ${D.FACTIONS[S.faction].name}의 영토가 되었다! · 잔존 병력 ${fmt(leftMen)}명이 이 거점에 주둔한다${pp.lootNote ? '<br>' + pp.lootNote : ''}</div>
      ${hasDetail ? `<div class="res-next" id="res-next">다음 단계 — ${detailBits.join(' · ')} <small>(또는 아래 <b>⚡ 바로 적용 · 완료</b>로 기본 설정 그대로 한 번에 마칩니다)</small></div>` : ''}
    </div>
    <div class="res-step2" id="res-step2" hidden>
      <div class="res-mini" id="res-mini">${grade.title} · <b>${tgtCity.name}</b> 점령 · 잔존 <b>${fmt(leftMen)}</b>/${fmt(committed)} · 최종 손실 <b>${fmt(lostMen)} (${lossPct}%)</b> · 복귀 <b>+${fmt(recMen)}</b> (경상 +${fmt(woundedBack)} · 패주 +${fmt(fledBack)})</div>
      <div id="stay-sec"></div>
      <div id="retreat-sec"></div>
      <div class="sec-h" style="margin:4px 2px 4px"><span>포로 처우 (${list.length}명)</span><small>등용 · 석방 · 처형</small></div>
      <div id="prisoner-list"></div>
    </div>`;
    // v1.4: 점령 후 거처 선택 UI (기본: 최소 1명 본거지 자동 잔류)
    const renderStay = () => {
      const wrap = $('#stay-sec'); if (!wrap) return;
      if (!picked.length || !pp.srcId) { wrap.innerHTML = ''; return; }
      const stay = effectiveStay(pp);
      const mode = pp.stayMode || 'auto';
      const others = srcOthersOf(pp);
      const movers = picked.filter((id) => !stay.includes(id));
      let note;
      if (stay.length) note = `🛡 본거지 <b>${srcName}</b>에 <b>${stay.map((id) => D.OFFICERS[id].name).join(' · ')}</b> 잔류 · <b>${tgtCity.name}</b>${josaTail(tgtCity.name, 'ro')} ${movers.length}명 이동`;
      else if (others.length) note = `<b>${srcName}</b>에 다른 주둔 장수 ${others.length}명(${others.map((id) => D.OFFICERS[id].name).join(' · ')})이 있어 전원 <b>${tgtCity.name}</b>${josaTail(tgtCity.name, 'ro')} 이동합니다`;
      else note = `⚠ <b>${srcName}</b>에 주둔 장수가 0명이 됩니다 — 방어가 취약해집니다`;
      const chips = picked.map((id) => {
        const d = D.OFFICERS[id], t = D.TYPES[d.t];
        const isStay = stay.includes(id);
        return `<button class="stay-chip ${isStay ? 'stay' : 'move'}" data-stay-off="${id}">${ptHTML(d.p, '', d.name)}<span><b>${d.name}</b><small>${t.icon}${t.name} · ${isStay ? '🏯 ' + srcName + ' 잔류' : '⚔ ' + tgtCity.name + ' 이동'}</small></span></button>`;
      }).join('');
      wrap.innerHTML = `<div class="stay-head"><span>🏰 점령 후 거처 — 본거지 <b>${srcName}</b> · 점령지 <b>${tgtCity.name}</b></span><small>본거지 공백 방지</small></div>
        <div class="stay-opts">
          <button class="stay-opt ${mode === 'auto' ? 'sel' : ''}" data-stay-mode="auto">🛡 최소 1명 본거지 자동 잔류 <small>(권장)</small></button>
          <button class="stay-opt ${mode === 'all' ? 'sel' : ''}" data-stay-mode="all">🚩 전원 점령지로 이동</button>
          <button class="stay-opt ${mode === 'manual' ? 'sel' : ''}" data-stay-mode="manual">🎯 잔류 장수 직접 선택</button>
        </div>
        <div class="stay-chips">${chips}</div>
        <div class="stay-note" id="stay-note">${note}</div>`;
    };
    const renderPrisoners = () => {
      const wrap = $('#prisoner-list'); if (!wrap) return;
      const undN = list.filter((id) => !prState[id]).length;
      // v1.15: 완료 버튼 문구를 미결정 수에 맞춰 갱신 — 두 번 눌러 확인하던 단계를 없애고 한 번에 안내
      const okb = $('#btn-victory-ok');
      if (okb) okb.textContent = undN ? `전장을 거두고 돌아간다 (미결정 ${undN}명 석방)` : '전장을 거두고 돌아간다';
      if (!list.length) { wrap.innerHTML = `<div class="guide-box">포로가 없다.</div>`; return; }
      const autoNote = undN ? `<div class="pr-auto-note" id="pr-auto-note">남은 포로 <b>${undN}명</b>은 처우를 정하지 않으면 완료 시 자동으로 <b>석방</b>됩니다.</div>` : '';
      wrap.innerHTML = autoNote + list.map((id) => {
        const d = D.OFFICERS[id], t = D.TYPES[d.t];
        const st = prState[id] || null;
        const info = prisonerRecruitInfo(id, pp);
        const chips = info.reasons.map((r) => `<span class="pr-chip ${r.cls || ''}">${r.text}</span>`).join('');
        return `<div class="prisoner-cell"><div class="prisoner-row${info.refuse ? ' refuse' : ''}" data-pr="${id}">${ptHTML(d.p, '', d.name)}
          <div class="pr-main"><b>${d.name}</b> <span style="font-size:10px;color:${t.color}">${t.icon}${t.name}</span>
            <div class="pr-chips">${chips}</div>
            <small>${d.title} · ${statNums(id)} · 등용 확률 <b class="pr-ch">${info.chance}%</b></small></div>
          <div class="pr-btns">
            ${st ? `<span class="pr-state ${st.cls}">${st.label}</span>` : `
              <button class="btn btn-gold btn-sm" data-pr-act="join" data-id="${id}" ${info.refuse || info.locked ? 'disabled' : ''}>${info.refuse ? '등용 거부 (0%)' : (info.locked ? '등용 불가' : `등용 (${info.chance}%)`)}</button>
              <button class="btn btn-dark btn-sm" data-pr-act="free" data-id="${id}">석방</button>
              <button class="btn btn-red btn-sm" data-pr-act="kill" data-id="${id}">처형</button>`}
          </div></div>${info.refuse && !st ? `<div class="pr-refuse-note">👑 <b>${d.name}</b>${josaTail(d.name, 'eun')} 군주라 아직 남은 영지가 있다(${info.restN}곳) — "두 주인을 섬기지 않겠소." 등용을 거부한다 · 석방·처형만 가능.</div>` : ''}</div>`;
      }).join('');
    };
    // v1.6: 후퇴·도주한 장수 / 탈출(재야 전환) 장수 — 포로 처우와 구분해 따로 보여 준다
    const renderRetreat = () => {
      const wrap = $('#retreat-sec'); if (!wrap) return;
      const ret = pp.retreated || [], esc = pp.escaped || [];
      if (!ret.length && !esc.length) { wrap.innerHTML = ''; return; }
      let h = '';
      if (ret.length) {
        h += `<div class="sec-h" style="margin:4px 2px 4px"><span>🏃 후퇴·도주한 장수 (${ret.length}명)</span><small>남은 거점으로 퇴각</small></div><div class="retreat-list">` +
          ret.map((r) => {
            const d = D.OFFICERS[r.id], t = D.TYPES[d.t];
            return `<div class="retreat-row" data-retreat="${r.id}">${ptHTML(d.p, '', d.name)}<div class="rt-main"><b>${d.name}</b> <span style="font-size:10px;color:${t.color}">${t.icon}${t.name}</span><small>${d.title} · ${statNums(r.id)}</small></div><div class="rt-to">🏯 <b>${r.toName}</b>${josaTail(r.toName, 'ro')} 퇴각</div></div>`;
          }).join('') + '</div>';
      }
      if (esc.length) {
        h += `<div class="sec-h" style="margin:4px 2px 4px"><span>🌾 탈출 — 재야로 전환 (${esc.length}명)</span><small>세력 멸망 · 재야 은둔</small></div><div class="retreat-list">` +
          esc.map((r) => {
            const d = D.OFFICERS[r.id], t = D.TYPES[d.t];
            return `<div class="retreat-row escape" data-escape="${r.id}">${ptHTML(d.p, '', d.name)}<div class="rt-main"><b>${d.name}</b> <span style="font-size:10px;color:${t.color}">${t.icon}${t.name}</span><small>${d.title} · ${statNums(r.id)}</small></div><div class="rt-to">재야 · ${r.cityName} 은둔</div></div>`;
          }).join('') + '</div>';
      }
      wrap.innerHTML = `<div class="retreat-box">${h}</div>`;
    };
    const resolveRest = () => {
      // 미처리 포로는 석방 — 석방 후폭풍 동일 적용
      list.forEach((id) => {
        const st = prState[id], o = S.officers[id]; if (!o) return;
        if (st && (st.cls === 'joined' || st.cls === 'executed' || st.cls === 'freed')) return;
        if (st && st.cls === 'rejected') {
          const restCities = citiesOf(pp.prevOwner).filter((x) => x !== pp.targetId);
          if (restCities.length) { o.city = restCities[0]; }
          else releasePrisoner(id, pp);
          return;
        }
        releasePrisoner(id, pp);
      });
    };
    const footBtns = hasDetail
      ? `<button class="btn btn-dark" id="btn-vic-back" hidden>← 결과 요약</button><button class="btn btn-gold" id="btn-vic-next">다음: ${detailBits.join(' · ')} →</button><button class="btn btn-vic-instant" id="btn-vic-instant" title="기본 거처(자동 잔류)와 미결정 포로 석방을 한 번에 적용하고 전장을 거둡니다">⚡ 바로 적용 · 완료</button><button class="btn btn-gold" id="btn-victory-ok" hidden>전장을 거두고 돌아간다</button>`
      : `<button class="btn btn-gold" id="btn-victory-ok">전장을 거두고 돌아간다</button>`;
    openModal({
      title: grade.title, tag: tgtCity.name + ' 점령', body, closable: false, cls: 'victory-modal',
      foot: footBtns,
      onMount: (b) => {
        renderPrisoners();
        renderStay();
        renderRetreat();
        // v1.11: 2단계 — 1단계 핵심 결과·복귀 요약, 2단계 거처·포로 처리
        let step = 1;
        const setStep = (n) => {
          step = n;
          const s1 = $('#res-step1'), s2 = $('#res-step2'), bodyEl = $('#modal-body');
          if (s1) s1.hidden = (n !== 1);
          if (s2) s2.hidden = (n !== 2);
          const nx = $('#btn-vic-next'), bk = $('#btn-vic-back'), ok = $('#btn-victory-ok');
          if (nx) nx.hidden = (n !== 1);
          if (bk) bk.hidden = (n !== 2);
          if (ok) ok.hidden = hasDetail ? (n !== 2) : false;
          if (bodyEl) bodyEl.scrollTop = 0;
          sfx('click', 0.6);
        };
        const nx = $('#btn-vic-next'); if (nx) nx.addEventListener('click', () => setStep(2));
        const bk = $('#btn-vic-back'); if (bk) bk.addEventListener('click', () => setStep(1));
        // v1.4: 점령 후 거처 — 모드 선택 / 장수별 잔류·이동 토글
        b.addEventListener('click', (ev) => {
          const modeBtn = ev.target.closest('[data-stay-mode]');
          if (modeBtn) {
            const m = modeBtn.dataset.stayMode;
            if (m === 'manual') {
              const autoCopy = Object.assign({}, pp, { stayMode: 'auto' });
              pp.stayMode = 'manual'; pp.stayIds = effectiveStay(autoCopy);
            } else { pp.stayMode = m; pp.stayIds = []; }
            applyPostCaptureGarrison(pp); renderStay(); renderAll(); saveGame(); sfx('click', 0.6);
            return;
          }
          const chip = ev.target.closest('[data-stay-off]');
          if (chip) {
            const id = chip.dataset.stayOff;
            let ids = effectiveStay(pp).slice();
            if (ids.includes(id)) ids = ids.filter((x) => x !== id);
            else {
              if (ids.length >= picked.length - 1) { toast('점령지에는 최소 1명이 주둔해야 한다', 'bad'); sfx('fail'); return; }
              ids.push(id);
            }
            pp.stayMode = 'manual'; pp.stayIds = ids;
            applyPostCaptureGarrison(pp); renderStay(); renderAll(); saveGame(); sfx('click', 0.5);
          }
        });
        b.addEventListener('click', (ev) => {
          const btn = ev.target.closest('[data-pr-act]'); if (!btn) return;
          const id = btn.dataset.id, act = btn.dataset.prAct;
          const d = D.OFFICERS[id];
          if (act === 'join' && prState[id]) return;
          if (act === 'join') {
            const info = prisonerRecruitInfo(id, pp);
            if (info.locked) { toast(`${josa(d.name, 'eun')} 아직 등용할 수 없다 (석방 후 등용 제한)`, 'bad'); sfx('fail'); return; }
            if (info.refuse) { toast(`${d.name}, "아직 남은 영지가 있다." — 등용 거부 (0%)`, 'bad'); sfx('fail'); return; }
            const ch = info.chance;
            if (srnd() * 100 < ch) {
              S.officers[id].faction = S.faction; S.officers[id].city = pp.targetId; S.officers[id].bond = initBond(S.heroId, id); S.officers[id].bondMonth = -1; S.officers[id].bonded = false;
              markDone(id, { cls: 'joined', label: '등용 성공!' });
              S.stats.recruited++; S.fame += 3; addHeroExp(25);
              toast(`★ ${d.name} 항복하여 아군이 되었다!`, 'gold'); sfx('bond', 0.9);
            } else {
              markDone(id, { cls: 'rejected', label: '거절당했다' });
              toast(`${d.name}, "두 주인을 섬기지 않겠소."`, 'bad'); sfx('fail');
            }
          } else if (act === 'free') {
            const mode = releasePrisoner(id, pp);
            markDone(id, { cls: 'freed', label: mode === 'ruler-return' ? '석방 · 세력 복귀' : (mode === 'ruler-exile' ? '석방 · 6개월 등용 불가' : '석방') });
            S.fame += 2;
            toast(mode === 'ruler-return'
              ? `${josa(d.name, 'eul')} 석방했다 — ${josa(prevFac.name, 'ro')} 복귀, 6개월간 등용 불가 · 원한 +2 · 명성 +2`
              : (mode === 'ruler-exile'
                ? `${josa(d.name, 'eul')} 석방했다 — 세력이 사라져 재야로 은둔, 6개월간 등용 불가 · 원한 +2 · 명성 +2`
                : `${josa(d.name, 'eul')} 석방했다 — 재야로 돌아감 (3개월간 등용 어려움) · 원한 +1 · 명성 +2`), 'good'); sfx('select');
          } else if (act === 'kill') {
            S.officers[id].alive = false; markDone(id, { cls: 'executed', label: '처형' });
            S.fame = Math.max(0, S.fame - 5); toast(`${josa(d.name, 'eul')} 처형했다 — 명성 -5`, 'bad'); sfx('drum', 0.7);
          }
          renderPrisoners(); renderAll(); saveGame();
        });
        // v1.15: 결과창 단계 단순화 — ① '다음' → ② '전장을 거두고 돌아간다' 2클릭, 또는 '⚡ 바로 적용 · 완료' 1클릭으로 끝낸다
        //        미결정 포로 자동 석방은 버튼 문구·안내 문구로 미리 알리고 두 번 누르게 하지 않는다
        const finishVictory = () => {
          applyPostCaptureGarrison(pp);
          resolveRest();
          S.pendingPrisoners = null;
          closeModal();
          sfx('select');
          showScreen('scr-game');
          if (pp.srcId) MAP.addMarch(pp.srcId, pp.targetId, D.FACTIONS[S.faction].color);
          AU.playBgm('map');
          renderAll(); saveGame();
          checkEnding();
        };
        $('#btn-victory-ok').addEventListener('click', () => { if (hasDetail && step === 1) { setStep(2); return; } finishVictory(); });
        const instBtn = $('#btn-vic-instant'); if (instBtn) instBtn.addEventListener('click', finishVictory);
      }
    });
    sfx('victory', 0.9);
  }
  // v1.13: 결과창 수동 전술 요약 줄 — 발동 횟수·전술별 내역·추정 피해 절감. 0회면 미사용 안내
  function manualSummaryHTML(src) {
    const uses = Math.max(0, (src && src.manualUses) || 0);
    if (!uses) return `<div class="res-manual none" id="res-manual">💡 수동 전술 미사용 — 전장에서 <b>화계·고무·일제사격·돌격·일기토</b>를 직접 쓰면 손실을 더 줄일 수 있습니다</div>`;
    const mb = (src && src.manualBreakdown) || {};
    const parts = [];
    if (mb.dash) parts.push(`돌격 ${mb.dash}`);
    if (mb.fire) parts.push(`화계 ${mb.fire}`);
    if (mb.inspire) parts.push(`고무 ${mb.inspire}`);
    if (mb.volley) parts.push(`일제사격 ${mb.volley}`);
    if (mb.duel) parts.push(`일기토 ${mb.duel}`);
    const saved = Math.max(0, (src && src.manualSaved) || 0);
    return `<div class="res-manual used" id="res-manual">🎯 수동 전술 <b>${uses}회</b> 발동${parts.length ? ` <small>(${parts.join(' · ')})</small>` : ''} · 추정 피해 절감 <b>+${fmt(saved)}</b></div>`;
  }
  // v1.3: 불러오기 시 미처리 포로 선택창 복구
  function resumePendingPrisoners() {
    if (!S || !S.pendingPrisoners) return false;
    S.pendingPrisoners.ids = (S.pendingPrisoners.ids || []).filter((id) => S.officers[id] && S.officers[id].alive);
    showScreen('scr-game');
    openVictoryModal(S.pendingPrisoners);
    return true;
  }
  // v1.12: 패배 결과창 정보 통일 — 승리창(1단계)과 같은 구조:
  //   KPI 4칸(총 투입 / 전투 손실 / 최종 손실(률) / 아군 잔존) · 복귀 분리 스트립(0도 명시) · 부대별 잔존·복귀 칩(↩ +N)
  //   패배 시 경상 복귀·패주 재집결은 0명이며, 패주·전장 이탈 부대의 병력은 잔존에 포함되지 않는다.
  function openDefeatModal(info) {
    const { res, pb, tgtCity } = info;
    const committed = Math.max(0, res.allyCommitted || 0);
    const leftMen = Math.max(0, res.allyMenLeft || 0);            // 최종 잔존(패배 시 복귀 0 → 전장 생존과 같다)
    const lostMen = Math.max(0, committed - leftMen);             // 최종 손실
    const recMen = Math.max(0, res.allyRecovered || 0);            // 패배 시 0
    const woundedBack = Math.min(recMen, Math.max(0, res.allyRecoveredWounded || 0));
    const fledBack = Math.max(0, recMen - woundedBack);
    const fieldLeft = res.allyFieldLeft != null ? Math.max(0, res.allyFieldLeft) : leftMen;
    const rawLost = Math.max(0, committed - fieldLeft);           // 전투 손실(복귀 전)
    const lossPct = committed ? Math.round(lostMen / committed * 100) : 0;
    const aUnits = (res.allyUnits || []).filter((u) => u && u.id);
    let unitBlock = '';
    if (aUnits.length) {
      const shown = aUnits.map((u) => {
        const menRaw = Math.max(0, Math.round(u.men || 0));
        const out = !!u.routed || !!u.eliminated;                // 패주·전장 이탈(잔존 집계 제외)
        return { name: u.name, menRaw, men: out ? 0 : menRaw, out, routed: !!u.routed, eliminated: !!u.eliminated,
          rec: Math.max(0, Math.round(u.recovered || 0)), recW: Math.max(0, Math.round(u.recoveredWounded || 0)), recF: Math.max(0, Math.round(u.recoveredFled || 0)) };
      });
      let sumShown = shown.reduce((a, u) => a + u.men, 0);
      const diff = leftMen - sumShown;   // 반올림·구세이브 호환 보정(전장 생존 부대에만)
      if (diff) {
        let bi = -1;
        shown.forEach((u, i) => { if (!u.out && (bi < 0 || u.men > shown[bi].men)) bi = i; });
        if (bi >= 0) { shown[bi].men = Math.max(0, shown[bi].men + diff); sumShown = shown.reduce((a, u) => a + u.men, 0); }
      }
      const chipHtml = shown.map((u) => {
        const recTxt = `<em class="zero">↩ +${fmt(u.rec)}</em>`;
        if (u.out) {
          const tip = `전투불능·전장 이탈 — 잔존 집계 제외 (이탈 병력 ${fmt(u.menRaw)}명 · 복귀 +${fmt(u.rec)})`;
          return `<span class="ru-chip routed" title="${tip}">${u.name} <b>${u.eliminated && u.menRaw <= 0 ? '전투불능' : '패주·이탈'}</b> ${recTxt}</span>`;
        }
        const tip = `전장 생존 ${fmt(u.men)} · 복귀 +${fmt(u.rec)}${u.rec > 0 ? ` (경상 +${fmt(u.recW)}${u.recF > 0 ? ` · 패주 +${fmt(u.recF)}` : ''})` : ''}`;
        return `<span class="ru-chip${u.rec > 0 ? ' returned' : ' zero'}" title="${tip}">${u.name} <b>${fmt(u.men)}</b> ${recTxt}</span>`;
      }).join('');
      unitBlock = `<div class="result-units" id="result-units">
        <div class="ru-h">⚔ 부대별 잔존 · 복귀 <small>출전 분배(${fmt(committed)}) → 전투·복귀 결과 · ↩ = 복귀 인원(패배 시 0)</small></div>
        <div class="ru-chips">${chipHtml}</div>
        <div class="ru-note">부대별 전장 생존 합계 <b>${fmt(sumShown)}</b> = 최종 잔존 <b>${fmt(leftMen)}</b>명 ${sumShown === leftMen ? '✓' : '⚠'} · 경상 복귀 <b>+${fmt(woundedBack)}</b> · 패주 재집결 <b>+${fmt(fledBack)}</b> (패배 시 복귀 0명) · 패주·이탈 부대의 병력은 잔존에 포함되지 않습니다.</div>
      </div>`;
    }
    const body = `<div class="result-wrap" id="res-defeat">
      <div class="result-title defeat">패 배</div>
      <div class="result-sub">${tgtCity.name} 공략 실패 — 적 잔존 ${fmt(res.enemyMenLeft)}명</div>
      <div class="res-hero" id="res-hero">
        <div class="result-stats res-kpis">
          <div>총 투입<b>${fmt(committed)}</b></div>
          <div>전투 손실<b>${fmt(rawLost)}</b></div>
          <div>최종 손실<b>${fmt(lostMen)} <small class="kpi-pct">(${lossPct}%)</small></b></div>
          <div class="stat-left">아군 잔존<b>${fmt(leftMen)}</b></div>
        </div>
        <div class="res-recover" id="res-recover">
          <span class="rr r1">전장 생존 <b>${fmt(fieldLeft)}</b></span><i class="rr-op">+</i><span class="rr r2">경상 복귀 <b>+${fmt(woundedBack)}</b></span><i class="rr-op">+</i><span class="rr r3">패주 재집결 <b>+${fmt(fledBack)}</b></span><i class="rr-op">=</i><span class="rr r4">최종 잔존 <b>${fmt(leftMen)}</b></span>
        </div>
      </div>
      ${unitBlock}
      ${manualSummaryHTML(res)}
      <div class="result-note">전열이 무너졌다. 패주한 부대의 병력은 전장을 이탈해 잔존에서 빠진다. <b>패배 시에는 경상 복귀·패주 재집결이 0명</b>이다. 병력을 추스려 다시 천하를 도모하라. (명성 -4)</div>
    </div>`;
    openModal({
      title: '전장에서 물러나다', tag: '패배', body, closable: false, cls: 'defeat-modal',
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
    // v1.3: 시장·농지 건물이 해당 거점의 상업·농업 기여분을 늘린다 · v1.4: 단계당 +15%
    m.forEach((id) => { const cs = S.cities[id]; const cb = cityB(cs); sumC += cs.c * (1 + 0.15 * (cb.market || 0)); sumA += cs.a * (1 + 0.15 * (cb.farm || 0)); sumO += cs.o; tr += cs.troops; });
    const avgO = m.length ? sumO / m.length : 0;
    return {
      gold: Math.round((110 + sumC * 1.35) * (0.75 + avgO / 200)),
      food: Math.round((70 + sumA * 2.2) - tr / 38)
    };
  }
  // v1.4: 주둔 장수 0명 아군 거점 (다음 달 전 경고 대상)
  function emptyGarrisonCities() {
    if (!S) return [];
    return myCities().filter((cid) => officersAt(cid, S.faction).length === 0);
  }
  // v1.8: 무방비 거점 — 주둔 장수 0명이거나 병력 0명인 아군 거점 (다음 달 전 경고 대상)
  function undefendedCities() {
    if (!S) return [];
    return myCities().map((cid) => {
      const cs = S.cities[cid];
      const noOff = officersAt(cid, S.faction).length === 0;
      const noTroop = cs.troops <= 0;
      return (noOff || noTroop) ? { cid, noOff, noTroop } : null;
    }).filter(Boolean);
  }
  function endTurn(force) {
    if (!S || S.busy) return;
    if (isGameEnded()) { blockEndedAction(); return; }   // v1.6: 천하통일 후 진행 차단
    if (S.pendingDefenses && S.pendingDefenses.length) { processDefenseQueue(); return; }
    // v1.4: 주둔 0명 거점이 있으면 다음 달 전에 경고 확인 (force=true면 통과)
    if (!force) {
      const undef = undefendedCities();
      if (undef.length) { openGarrisonWarnModal(undef); return; }
    }
    S.busy = true;
    // v1.3 월 전환 순서: ① 상태 정산(수입·기근·호감 감소·AI·달력·AP 회복) → ② 새 달 사건 모달 → ③ 정산 알림
    // v1.4: ④ AI 침공/패전 보고서 모달
    const inc = calcIncome();
    S.gold = Math.max(0, S.gold + inc.gold);
    S.food += inc.food;
    let famine = '';
    if (S.food < 0) {
      S.food = 0;
      myCities().forEach((id) => { const cs = S.cities[id]; cs.troops = Math.round(cs.troops * 0.88); cs.o = Math.max(0, cs.o - 4); });
      famine = '기근! 군량이 바닥나 병력이 흩어졌다 (병력 -12%, 민심 -4)';
    }
    if (S.favor) Object.keys(S.favor).forEach((k) => { S.favor[k] = Math.max(0, (S.favor[k] || 0) - 4); });
    const aiLogs = aiPhase();
    const inv = (S.defenseReports || []).slice();
    S.turn++; S.month++; if (S.month > 12) { S.month = 1; S.year++; }
    S.flags.tutorialTurns = (S.flags.tutorialTurns || 0) + 1;
    // 새 달 확정: AP 완충 후 바로 반영·저장 (날짜·AP·자원이 먼저 정산된 뒤 사건을 묻는다)
    S.maxAp = calcMaxAp();
    S.ap = S.maxAp;
    renderAll(); saveGame();
    const after = () => finishTurn(inc, aiLogs, famine, inv);
    const ev = pickEvent();
    if (ev) openEventModal(ev, after); else after();
  }
  function finishTurn(inc, aiLogs, famine, inv) {
    S.busy = false;
    renderAll(); saveGame();
    toast(`월간 정산 — 금화 +${fmt(inc.gold)}, 군량 ${inc.food >= 0 ? '+' : ''}${fmt(inc.food)}`, 'gold');
    setTimeout(() => toast(`⚡ 새 달 행동력 회복 — AP ${S.ap}/${S.maxAp}`, 'good'), 240);
    if (famine) setTimeout(() => toast(famine, 'bad'), 700);
    const nonInvLogs = (aiLogs || []).filter((l) => !/(습격|함락|침공)/.test(l.text || ''));
    nonInvLogs.slice(0, 3).forEach((l, i) => setTimeout(() => toast(l.text, l.cls || 'bad'), 1150 + i * 650));
    sfx('drum2', 0.6);
    if (S.pendingDefenses && S.pendingDefenses.length) {
      // v1.5: 침공당한 거점을 순서대로 방어 선택(직접 방어 지휘 / 자동 방어) 처리 — 큐가 비면 보고서 모달
      setTimeout(() => processDefenseQueue(), 450);
    } else if (inv && inv.length) {
      // v1.4: AI 침공/패전 보고서를 반드시 모달로 띄운다 (무통보 상실 방지)
      setTimeout(() => openInvasionReportModal(inv), 450);
    } else {
      checkEnding();
    }
  }
  // v1.5: AI 침공/패전 보고서 모달 — 직접 방어 지휘/자동 방어/무주 함락 결과와 성벽 상태를 카드로 정리
  let lastInvasionReport = null;
  function openInvasionReportModal(list) {
    if (!list || !list.length) { checkEnding(); return; }
    lastInvasionReport = list;
    const cap = list.filter((r) => r.type === 'captured').length;
    const rep = list.length - cap;
    const cards = list.map((r) => {
      const isCap = r.type === 'captured';
      // v1.8: 주둔 장수 수와 나열 이름을 정확히 일치 — 4명 초과 생략 시 '외 N명' 명시
      const offNames = (r.defOfficers || []).filter(Boolean);
      const offCount = Math.max(r.officerCount || 0, offNames.length);
      const shownN = Math.min(offNames.length, 4);
      const offTxt = !offCount ? '없음 (주둔 0명)'
        : (!offNames.length ? `이름 기록 없음 (외 ${offCount}명)`
          : offNames.slice(0, 4).join(' · ') + (offCount > shownN ? ` 외 ${offCount - shownN}명` : ''));
      const modeTxt = r.mode === 'direct' ? '직접 방어 지휘' : (r.mode === 'auto' ? '자동 방어' : '');
      const resultTxt = isCap ? '함락 — 거점 상실' : (r.mode === 'direct' ? '격퇴 — 직접 방어 승리' : '격퇴 — 자동 방어');
      const wallTxt = (r.wallBroken == null) ? '' : (r.wallBroken ? '성벽 붕괴 후' : `성벽 유지 (잔여 ${fmt(r.wallHpLeft || 0)} HP)`);
      let note;
      if (isCap) {
        note = r.noDefenders
          ? `⚠ <b>${r.cityName}</b>${josaTail(r.cityName, 'i')} <b>${r.attacker}</b>에게 넘어갔다. 주둔 장수 없음 — 저항 없이 함락`
          : `⚠ <b>${r.cityName}</b>${josaTail(r.cityName, 'i')} <b>${r.attacker}</b>에게 넘어갔다. 아군 병력 ${fmt(r.defTroops)} 전멸 · ` +
            (offCount ? `주둔 장수 ${offCount}명(${offTxt}) → ${r.retreatTo ? josa(r.retreatTo, 'ro') + ' 후퇴' : '재야로 흩어짐'}` : '주둔 장수 없음 — 저항 없이 함락') +
            (modeTxt ? `<br><span class="inv-mode">${modeTxt}</span> 성벽 Lv.${r.wall}${r.wallBroken ? ' — 붕괴 후 함락' : ''}` : '');
      } else {
        note = `🛡 <b>${r.attacker}</b>의 침공을 막아냈다. 아군 병력 ${fmt(r.defTroops)} → ${fmt(r.troopsAfter)} (피해 -${fmt(r.defLoss)}) · 적 손실 약 ${fmt(r.enemyLoss || 0)}` +
          (modeTxt ? `<br><span class="inv-mode">${modeTxt}</span> 성벽 Lv.${r.wall} — ${wallTxt || '유지'}` : '');
      }
      return `<div class="inv-card ${isCap ? 'captured' : 'repelled'}">
        <div class="inv-head">
          <span class="inv-flag" style="background:linear-gradient(160deg, ${r.attackerColor}, #1a120a)">${r.attackerEmblem || ''}</span>
          <b>${r.attacker}</b><span class="inv-route">${r.fromName} ➜ ${r.cityName}</span>
          <span class="inv-result">${resultTxt}</span>
        </div>
        <div class="inv-grid">
          <div>적 침공 병력<b>${fmt(r.commit)}</b></div>
          <div>아군 주둔 장수<b>${offCount}명</b></div>
          <div>아군 병력(침공 전)<b>${fmt(r.defTroops)}</b></div>
          <div>성벽<b>Lv.${r.wall}</b></div>
        </div>
        <div class="inv-officers">주둔 장수: ${offTxt}</div>
        <div class="inv-note">${note}</div>
      </div>`;
    }).join('');
    const title = cap > 0 ? `⚔ 패전 보고서 — ${cap}곳 함락${rep ? ` · ${rep}곳 격퇴` : ''}` : `🔥 침공 보고서 — ${rep}곳 격퇴`;
    const body = `<div class="inv-wrap"><div class="inv-top">${S.year}년 ${S.month}월 — ${D.FACTIONS[S.faction].name}의 거점을 노린 적의 침공 결과</div>${cards}</div>`;
    openModal({
      title, tag: `${S.year}년 ${S.month}월 · 월 전환`, body, closable: false,
      foot: `<button class="btn btn-gold" id="btn-inv-ok">확인</button>`,
      onMount: () => {
        $('#btn-inv-ok').addEventListener('click', () => {
          closeModal();
          S.defenseReports = [];
          renderAll(); saveGame();
          checkEnding();
        });
      }
    });
    sfx(cap ? 'fail' : 'drum', 0.9);
  }

  // ============================================================
  // v1.5: 직접 방어 지휘 — 침공 방어 선택 모달 · 방어전 · 자동 방어 결산 · 침공 큐
  // ============================================================
  function logInvasion(r) {
    if (!r || r._logged) return;
    r._logged = true;
    S.flags.invasionLog = (S.flags.invasionLog || []).concat([{
      turn: S.turn, cityId: r.nid, cityName: r.cityName, attacker: r.attacker, fromName: r.fromName,
      type: r.type, commit: r.commit, defTroops: r.defTroops, defOfficers: r.defOfficers, troopsAfter: r.troopsAfter, defLoss: r.defLoss, mode: r.mode || 'none'
    }]);
    if (S.flags.invasionLog.length > 60) S.flags.invasionLog.splice(0, S.flags.invasionLog.length - 60);
  }
  function defensePromptHTML(d) {
    const cs = S.cities[d.nid]; if (!cs) return '';
    const city = D.CITIES.find((c) => c.id === d.nid);
    const wallLv = cityB(cs).wall || 0;
    const W = D.WALL;
    const atkFac = D.FACTIONS[d.fid];
    const defPlan = garrisonPlan(d.nid, S.faction, cs.troops);
    const atkList = (d.atkOfficers || []);
    const idx = (S.pendingDefenses || []).findIndex((x) => x.id === d.id);
    const total = (S.pendingDefenses || []).length;
    const atkOffTxt = atkList.length ? atkList.map((u) => `${u.name}${u.isCommander ? '★' : ''} <small>${D.TYPES[u.type].icon}</small>`).join(' · ') : '무명 부대';
    const defOffTxt = defPlan.list.map((u, i) => `${u.name}${u.isCommander ? '★' : ''} <b>${fmt(defPlan.alloc[i])}</b> <small>${D.TYPES[u.type].icon}</small>`).join(' · ');
    return `<div class="def-wrap">
      <div class="def-route"><span class="inv-flag" style="background:linear-gradient(160deg, ${atkFac.color}, #1a120a)">${atkFac.emblem}</span><b>${d.attacker}</b> <span class="inv-route">${d.fromName} ➜ ${d.cityName}</span>${total > 1 ? `<span class="def-queue">침공 ${idx + 1} / ${total}</span>` : ''}</div>
      <div class="def-vs">
        <div class="def-col atk"><div class="def-h">⚔ 적 침공군</div><div class="def-big">${fmt(d.commit)}</div><div class="def-lbl">침공 병력</div><div class="def-off">${atkOffTxt}</div></div>
        <div class="def-mid">VS</div>
        <div class="def-col def"><div class="def-h">🛡 아군 수비군 — ${city.name}</div><div class="def-big">${fmt(cs.troops)}</div><div class="def-lbl">주둔 병력</div><div class="def-off">${defOffTxt}</div></div>
      </div>
      <div class="def-wall">
        <div class="def-wall-h"><span>🏯 방어 성벽 <b>Lv.${wallLv} ${W.NAME[wallLv]}</b></span><span>내구도 <b>${fmt(W.HP[wallLv])}</b> HP</span></div>
        <div class="bw-bar"><i style="width:100%"></i></div>
        <div class="def-wall-note">성벽이 살아 있는 동안 — <b>방어측만 활로 공격 가능</b> · 공격측의 모든 타격은 먼저 성벽 HP를 깎는다(방어군 피해 0).<br>성벽이 <b>붕괴</b>하면 그때부터 공격측도 방어군을 직접 타격할 수 있다.</div>
      </div>
      <div class="guide-box" style="margin-top:6px">
        <b>⚔️ 직접 방어 지휘</b> — 실시간 방어전에서 부대를 지휘한다. 성벽 위 활로 적을 쏟아붓고, 성벽이 버티는 동안 적은 방어군을 칠 수 없다.<br>
        <b>🤖 자동 방어</b> — 성벽 Lv.${wallLv} 보너스(유효 방어 전력 +${Math.round(W.DEF[wallLv] * 100)}% · 선제 화살로 적 ${Math.round(W.VOLLEY[wallLv] * 100)}%+ 손실)를 반영해 즉시 결산한다.
      </div>
    </div>`;
  }
  let defensePromptId = null;
  function processDefenseQueue() {
    if (!S) return;
    if (!S.pendingDefenses) S.pendingDefenses = [];
    if (!S.pendingDefenses.length) {
      if (S.defenseReports && S.defenseReports.length) openInvasionReportModal((S.defenseReports || []).slice());
      else checkEnding();
      return;
    }
    if (isModalOpen()) return;
    const d = S.pendingDefenses[0];
    if (!S.cities[d.nid] || S.cities[d.nid].owner !== S.faction) {
      // 그 사이 거점을 잃었으면 공백 처리 후 다음 침공으로
      S.pendingDefenses.shift();
      const cs2 = S.cities[d.nid], fcs2 = S.cities[d.fromId];
      if (cs2 && fcs2 && fcs2.owner === d.fid && cs2.owner !== d.fid) {
        cs2.owner = d.fid; cs2.troops = Math.max(100, Math.round(d.commit * 0.7)); cs2.capital = false; assignAiGovernor(d.nid, d.fid, d.fromId);
      }
      const rep = Object.assign({}, d, { type: 'captured', mode: 'none', noDefenders: true, troopsAfter: cs2 ? cs2.troops : 0, defLoss: d.defTroops, defOfficers: [], officerCount: 0, retreatTo: null, retreatToId: null });
      delete rep.atkOfficers; delete rep.defOfficerIds;
      S.defenseReports = (S.defenseReports || []).concat([rep]);
      logInvasion(rep);
      saveGame();
      setTimeout(processDefenseQueue, 120);
      return;
    }
    openDefensePromptModal(d);
  }
  function openDefensePromptModal(d) {
    defensePromptId = d.id;
    const total = (S.pendingDefenses || []).length;
    openModal({
      title: `🔥 적 침공! ${d.cityName}`, tag: `${S.year}년 ${S.month}월${total > 1 ? ` · ${total}곳 중 1곳` : ''}`, body: defensePromptHTML(d), closable: false,
      foot: `<button class="btn btn-gold" id="btn-def-direct">⚔️ 직접 방어 지휘</button><button class="btn btn-dark" id="btn-def-auto">🤖 자동 방어</button>`,
      onMount: () => {
        const bd = document.getElementById('btn-def-direct'), ba = document.getElementById('btn-def-auto');
        if (bd) bd.addEventListener('click', () => { if (defensePromptId !== d.id) return; defensePromptId = null; sfx('horn', 1); startDefenseBattle(d); });
        if (ba) ba.addEventListener('click', () => { if (defensePromptId !== d.id) return; defensePromptId = null; sfx('drum', 0.8); closeModal(); autoDefenseApply(d); });
      }
    });
    sfx('horn', 0.9); sfx('drum2', 0.7);
  }
  // 자동 방어 결산 — 성벽 Lv 에 따른 유효 방어 전력·선제 화살·피해 감소 반영
  function autoDefenseResolve(d) {
    const cs = S.cities[d.nid];
    const wallLv = cityB(cs).wall || 0;
    const W = D.WALL;
    const effDef = cs.troops * (1 + W.DEF[wallLv]);
    const ratio = d.commit / Math.max(1, effDef);
    if (ratio > 1.25) {
      const enemyLossFrac = clamp(W.VOLLEY[wallLv] + 0.20 + 0.10 * Math.min(1, ratio - 1.25), 0.1, 0.8);
      return { winner: 'captured', allyLeft: 0, enemyLeft: Math.max(50, Math.round(d.commit * (1 - enemyLossFrac))), mode: 'auto', wallBroken: true, wallHpLeft: 0 };
    }
    const enemyLossFrac = clamp(W.VOLLEY[wallLv] + 0.22 * ratio + 0.06, 0.1, 0.82);
    const defLossFrac = clamp(0.20 * ratio / (1 + W.DEF[wallLv]), 0.02, 0.55);
    return {
      winner: 'defend',
      allyLeft: Math.max(50, Math.round(cs.troops * (1 - defLossFrac))),
      enemyLeft: Math.max(0, Math.round(d.commit * (1 - enemyLossFrac))),
      mode: 'auto', wallBroken: false,
      wallHpLeft: Math.round(W.HP[wallLv] * (1 - Math.min(1, enemyLossFrac * 1.15)))
    };
  }
  function autoDefenseApply(d) {
    const o = autoDefenseResolve(d);
    S.pendingDefenses = (S.pendingDefenses || []).filter((x) => x.id !== d.id);
    const rep = applyDefenseOutcome(d, o);
    renderAll(); saveGame();
    if (rep) toast(o.winner === 'defend'
      ? `🛡 자동 방어 — ${d.cityName} 격퇴! (아군 -${fmt(rep.defLoss)} · 적 -${fmt(rep.enemyLoss)})`
      : `⚠ 자동 방어 — ${d.cityName} 함락... (${d.attacker})`, o.winner === 'defend' ? 'good' : 'bad');
    if (S.pendingDefenses.length) setTimeout(processDefenseQueue, 350);
    else setTimeout(() => openInvasionReportModal((S.defenseReports || []).slice()), 450);
  }
  // 방어 결과를 실제 게임 상태에 반영 (직접 방어·자동 방어 공용)
  function applyDefenseOutcome(d, o) {
    const cs = S.cities[d.nid]; if (!cs) return null;
    const fcs = S.cities[d.fromId];
    // v1.8: 같은 달 연속 침공 대비 — 계획 시점 스냅샷(d.defTroops)이 아니라 '직전 전투 직후의 실제 잔여 병력·주둔 장수'를
    //       결산 시점에 다시 읽어 보고서에 기록한다(허창 2차 침공 병력 1,941 → 실제 잔여 1,612 문제).
    const actualDefTroops = Math.max(0, Math.round(cs.troops));
    const curDefOffIds = officersAt(d.nid, S.faction).slice();
    const curDefOffNames = curDefOffIds.map((id) => D.OFFICERS[id].name);
    const repBase = {
      fid: d.fid, attacker: d.attacker, attackerColor: d.attackerColor, attackerEmblem: d.attackerEmblem,
      fromId: d.fromId, fromName: d.fromName, nid: d.nid, cityName: d.cityName, commit: d.commit,
      defTroops: actualDefTroops, defOfficers: curDefOffNames, wall: d.wall, defOfficerIds: curDefOffIds,
      plannedDefTroops: d.defTroops
    };
    delete repBase.atkOfficers;
    let report;
    if (o.winner === 'defend') {
      if (fcs && fcs.owner === d.fid) fcs.troops = Math.max(0, fcs.troops + Math.max(0, o.enemyLeft));
      const before = actualDefTroops;
      cs.troops = Math.max(0, Math.round(o.allyLeft));
      S.fame += 8; addHeroExp(60);
      curDefOffIds.slice(0, 4).forEach((id) => { if (S.officers[id] && S.officers[id].faction === S.faction) { addOffExp(id, 30); addMerit(id, 40); } });
      addMerit(S.heroId, 20);
      S.stats.battles = (S.stats.battles || 0) + 1;
      S.stats.defenseWins = (S.stats.defenseWins || 0) + 1;
      report = Object.assign({}, repBase, {
        type: 'defended', mode: o.mode, wallBroken: !!o.wallBroken, wallHpLeft: Math.max(0, o.wallHpLeft | 0),
        troopsAfter: cs.troops, defLoss: Math.max(0, before - cs.troops), enemyLoss: Math.max(0, d.commit - o.enemyLeft),
        officerCount: curDefOffNames.length
      });
    } else {
      S.stats.battles = (S.stats.battles || 0) + 1;
      cs.owner = d.fid; cs.troops = Math.max(100, Math.round(o.enemyLeft)); cs.capital = false;
      const rest = myCities();
      curDefOffIds.forEach((oid) => { if (rest.length) S.officers[oid].city = rest[0]; else S.officers[oid].faction = 'free'; });
      rest.forEach((cid) => fixGovernor(cid));
      assignAiGovernor(d.nid, d.fid, d.fromId);
      setRel(d.fid, S.faction, 'war');
      // 패배 세력 수도 처리
      if (!rest.some((x) => S.cities[x].capital) && rest.length) S.cities[rest[0]].capital = true;
      report = Object.assign({}, repBase, {
        type: 'captured', mode: o.mode, wallBroken: !!o.wallBroken, wallHpLeft: 0,
        troopsAfter: cs.troops, defLoss: actualDefTroops, officerCount: curDefOffNames.length,
        retreatTo: rest.length ? D.CITIES.find((c) => c.id === rest[0]).name : null, retreatToId: rest.length ? rest[0] : null,
        enemyLoss: Math.max(0, d.commit - o.enemyLeft)
      });
    }
    delete report.defOfficerIds;
    logInvasion(report);
    S.defenseReports = (S.defenseReports || []).concat([report]);
    return report;
  }
  function startDefenseBattle(d) {
    const cs = S.cities[d.nid]; const city = D.CITIES.find((c) => c.id === d.nid);
    const allyFac = D.FACTIONS[S.faction], atkFac = D.FACTIONS[d.fid];
    const plan = garrisonPlan(d.nid, S.faction, cs.troops);
    const allyUnits = plan.list.map((u, i) => { const un = u.generic ? genericUnit(i, S.faction) : unitDesc(u.id); un.isCommander = u.isCommander; un.weight = u.isCommander ? 1.55 : 1.0; return un; });
    let atkList = (d.atkOfficers || []).map((u) => ({ id: u.id, name: u.name, type: u.type, generic: false, isCommander: !!u.isCommander }));
    if (!atkList.length) atkList = [{ id: 'gen_atk_0', name: '침공대', type: 'S', generic: true, isCommander: true }, { id: 'gen_atk_1', name: '침공 궁병', type: 'A', generic: true, isCommander: false }];
    const enemyUnits = atkList.map((u, i) => { const un = u.generic ? genericUnit(i + 1, d.fid) : unitDesc(u.id); un.isCommander = u.isCommander; un.weight = u.isCommander ? 1.55 : 1.0; return un; });
    const ews = enemyUnits.map((u) => u.weight);
    const eAlloc = D.splitByWeight(ews, d.commit);   // v1.11: 단일 배분 함수
    const wallLv = cityB(cs).wall || 0;
    const wallHp = (D.WALL && D.WALL.HP[wallLv]) || 1000;
    const config = {
      mode: 'defense',
      title: `${city.name} 방어전`,
      seed: S.seed + S.turn * 1013 + d.nid.length * 77,
      timeLimit: 110,
      wall: { lv: wallLv, hp: wallHp, maxHp: wallHp },
      ally: { name: `${allyFac.name} 수비군`, men: cs.troops, allocs: plan.alloc, units: allyUnits, faction: { color: allyFac.color, light: allyFac.light, dark: allyFac.dark } },
      enemy: { name: `${atkFac.name} 침공군`, men: d.commit, allocs: eAlloc, units: enemyUnits, faction: { color: atkFac.color, light: atkFac.light, dark: atkFac.dark } }
    };
    pendingBattle = { mode: 'defense', defenseId: d.id, targetId: d.nid, srcId: d.fromId, enemyFacId: d.fid, allyUnits, enemyUnits, commit: d.commit, wallLv };
    S.busy = true;
    closeModal();
    showScreen('scr-battle');
    BATTLE.start(config, onDefenseBattleEnd);
    AU.playBgm('battle', { fade: 0.4 });
    sfx('horn', 1); sfx('drum2', 0.8);
  }
  function onDefenseBattleEnd(res) {
    const pb = pendingBattle; if (!pb || pb.mode !== 'defense') return;
    pendingBattle = null;
    const d = (S.pendingDefenses || []).find((x) => x.id === pb.defenseId) || (S.pendingDefenses || [])[0];
    S.pendingDefenses = (S.pendingDefenses || []).filter((x) => x.id !== (d && d.id));
    if (!d) { S.busy = false; showScreen('scr-game'); return; }
    const o = {
      winner: res.winner === 'ally' ? 'defend' : 'captured',
      allyLeft: res.allyMenLeft, enemyLeft: res.enemyMenLeft, mode: 'direct',
      wallBroken: !!res.wallBroken, wallHpLeft: res.wallHpLeft != null ? res.wallHpLeft : 0
    };
    const rep = applyDefenseOutcome(d, o);
    S.busy = false;
    renderAll(); saveGame();
    showScreen('scr-game'); AU.playBgm('map');
    openDefenseResultModal(d, o, rep, res);
  }
  function openDefenseResultModal(d, o, rep, res) {
    const win = o.winner === 'defend';
    const city = D.CITIES.find((c) => c.id === d.nid);
    const left = (S.pendingDefenses || []).length;
    const body = `<div class="result-wrap">
      <div class="result-title${win ? '' : ' defeat'}">${win ? '방어 성공' : '거점 함락'}</div>
      <div class="result-sub">${city.name} 방어전 — ${d.attacker}의 침공</div>
      <div class="result-stats">
        <div>아군 투입<b>${fmt(res.allyCommitted)}</b></div>
        <div>아군 잔존<b>${fmt(res.allyMenLeft)}</b></div>
        ${(res.allyRecovered || 0) > 0 ? `<div class="stat-rec">경상 복귀<b>+${fmt(res.allyRecoveredWounded || 0)}</b></div><div class="stat-rec">패주 재집결<b>+${fmt(res.allyRecoveredFled || 0)}</b></div>` : ''}
        <div>적 섬멸<b>${fmt(res.enemyLost)}</b></div>
        <div>성벽<b>${res.wallBroken ? '붕괴' : (res.wallHpLeft != null ? fmt(res.wallHpLeft) + ' HP' : '-')}</b></div>
      </div>
      ${(res.allyRecovered || 0) > 0 ? `<div class="res-recover def" id="def-recover"><span class="rr r1">전장 생존 <b>${fmt(res.allyFieldLeft != null ? res.allyFieldLeft : Math.max(0, res.allyMenLeft - (res.allyRecovered || 0)))}</b></span><i class="rr-op">+</i><span class="rr r2">경상 복귀 <b>+${fmt(res.allyRecoveredWounded || 0)}</b></span><i class="rr-op">+</i><span class="rr r3">패주 재집결 <b>+${fmt(res.allyRecoveredFled || 0)}</b></span><i class="rr-op">=</i><span class="rr r4">아군 잔존 <b>${fmt(res.allyMenLeft)}</b></span></div>` : ''}
      <div class="result-note">${win
        ? `🛡 <b>${city.name}</b>${josaTail(city.name, 'eul')} 지켜냈다! ${res.wallBroken ? '성벽은 무너졌으나' : '성벽이 버텨내어'} 적 침공군을 격퇴했다. · 명성 +8 · 잔존 병력 ${fmt(rep ? rep.troopsAfter : res.allyMenLeft)}명이 거점에 주둔한다`
        : `⚠ <b>${city.name}</b>${josaTail(city.name, 'i')} ${d.attacker}에게 넘어갔다. 남은 거점으로 후퇴하여 재기를 도모하라.`}</div>
    </div>`;
    openModal({
      title: win ? '🛡 방어 성공' : '💔 거점 함락', tag: `${city.name} · 직접 방어 지휘`, body, closable: false,
      foot: `<button class="btn btn-gold" id="btn-defres-ok">${left ? '다음 침공 확인' : '침공 보고서 보기'}</button>`,
      onMount: () => {
        const ok = document.getElementById('btn-defres-ok');
        if (ok) ok.addEventListener('click', () => {
          closeModal();
          if ((S.pendingDefenses || []).length) processDefenseQueue();
          else openInvasionReportModal((S.defenseReports || []).slice());
        });
      }
    });
    sfx(win ? 'victory' : 'fail', 0.9);
  }
  // v1.8: 다음 달 전 무방비 거점 경고 확인 모달 — 주둔 장수 0명 / 병력 0명 모두
  function openGarrisonWarnModal(list) {
    const rowsIn = (list || []).map((x) => (typeof x === 'string'
      ? { cid: x, noOff: officersAt(x, S.faction).length === 0, noTroop: S.cities[x].troops <= 0 }
      : x));
    const rows = rowsIn.map((u) => {
      const c = D.CITIES.find((x) => x.id === u.cid), cs = S.cities[u.cid];
      const tags = [];
      if (u.noOff) tags.push('<b class="gw-bad">주둔 장수 0명</b>');
      if (u.noTroop) tags.push('<b class="gw-bad">병력 0명</b>');
      return `<div class="gw-row" data-gw-row="${u.cid}"><span class="gw-name">${c.name}</span><span class="gw-sub">${tags.join(' · ')}${u.noTroop ? '' : ` · 병력 ${fmt(cs.troops)}`} · 성벽 Lv.${cityB(cs).wall || 0}</span><button class="btn btn-dark btn-sm" data-gw-city="${u.cid}">이 거점 보기</button></div>`;
    }).join('');
    const names = rowsIn.map((u) => D.CITIES.find((x) => x.id === u.cid).name).join(' · ');
    const anyNoTroop = rowsIn.some((u) => u.noTroop), anyNoOff = rowsIn.some((u) => u.noOff);
    const what = [anyNoOff ? '주둔 장수가 0명' : '', anyNoTroop ? '병력이 0명' : ''].filter(Boolean).join(', ');
    const body = `<div class="gw-wrap">
      <div class="gw-alert">⚠ <b>${names}</b>에 ${what}인 무방비 거점이 있습니다.</div>
      <div class="guide-box" style="margin-top:0">이대로 다음 달로 넘어가면 적이 이 거점을 침공해 <b>함락</b>될 수 있습니다.${anyNoTroop ? ' <b>병력 0명</b>인 거점은 저항 없이 그대로 함락됩니다 — <b>징병</b>이나 다른 거점의 <b>장수 이동</b>으로 병력을 채우세요.' : ''}${anyNoOff ? ' <b>장수 이동</b>으로 지킬 장수를 배치하세요.' : ''}</div>
      <div class="gw-list">${rows}</div>
    </div>`;
    openModal({
      title: '⚠ 무방비 거점 경고', tag: '다음 달 전 확인', cls: 'garrison-warn-modal', body, closable: true,
      foot: `<button class="btn btn-dark" id="btn-gw-cancel">돌아가서 배치하기</button><button class="btn btn-gold" id="btn-gw-go">⚠ 이대로 다음 달 진행</button>`,
      onMount: (b) => {
        b.querySelectorAll('[data-gw-city]').forEach((el) => el.addEventListener('click', () => {
          const cid = el.dataset.gwCity;
          S.selectedCity = cid; S.tab = 'city';
          closeModal(); renderAll(); try { MAP.centerOn(cid, Math.max(1.6, MAP.getView().zoom)); } catch (e) {}
          sfx('click', 0.6);
        }));
        $('#btn-gw-cancel').addEventListener('click', () => {
          S.selectedCity = rowsIn[0].cid; S.tab = 'city';
          closeModal(); renderAll(); sfx('click', 0.6);
        });
        $('#btn-gw-go').addEventListener('click', () => { closeModal(); endTurn(true); });
      }
    });
    sfx('fail', 0.8);
  }
  // v1.2: 같은 사건 중복 방지 — lastEventId + 사건별 쿨다운(4개월) + 오래 안 나온 사건 우선 순환
  const EVENT_COOLDOWN = 4;
  function markEvent(ev) {
    const F = S.flags;
    F.eventLast = F.eventLast || {}; F.eventLog = F.eventLog || []; F.usedEvents = F.usedEvents || [];
    F.lastEventId = ev.id; F.eventLast[ev.id] = S.turn;
    F.usedEvents.push(ev.id);
    F.eventLog.push({ turn: S.turn, year: S.year, month: S.month, id: ev.id, title: ev.title });
    if (F.eventLog.length > 80) F.eventLog.shift();
  }
  function pickEvent() {
    const F = S.flags;
    F.eventLast = F.eventLast || {}; F.eventLog = F.eventLog || []; F.usedEvents = F.usedEvents || []; F.eventQueue = F.eventQueue || [];
    const cooling = (id) => (F.lastEventId === id) || (F.eventLast[id] != null && (S.turn - F.eventLast[id]) < EVENT_COOLDOWN);
    while (F.eventQueue.length) {
      const id = F.eventQueue.shift();
      const ev = D.EVENTS.find((e) => e.id === id);
      if (ev && !cooling(id)) { markEvent(ev); return ev; }
    }
    let pool = D.EVENTS.filter((e) => !cooling(e.id));
    if (!pool.length) {
      pool = D.EVENTS.filter((e) => e.id !== F.lastEventId)
        .sort((a, b) => ((F.eventLast[a.id] == null ? -999 : F.eventLast[a.id]) - (F.eventLast[b.id] == null ? -999 : F.eventLast[b.id]))).slice(0, 3);
    }
    if (pool.length && srnd() < 0.62) {
      // 오래 등장하지 않은 사건을 우선 후보로 → 골고루 순환
      pool = pool.slice().sort((a, b) => ((F.eventLast[a.id] == null ? -999 : F.eventLast[a.id]) - (F.eventLast[b.id] == null ? -999 : F.eventLast[b.id])));
      const cands = pool.slice(0, Math.max(3, Math.ceil(pool.length / 2)));
      const ev = cands[Math.floor(srnd() * cands.length)];
      markEvent(ev); return ev;
    }
    return null;
  }
  function openEventModal(ev, done) {
    // v1.3: 자원이 모자라는 선택지는 비활성화하고 부족 수량을 명시 (자원이 바닥난 채로 보상만 받는 문제 수정)
    const shortageOf = (fx) => {
      const out = [];
      if (fx.gold < 0 && S.gold < -fx.gold) out.push(`금화 ${fmt(-fx.gold)} 필요(보유 ${fmt(S.gold)})`);
      if (fx.food < 0 && S.food < -fx.food) out.push(`군량 ${fmt(-fx.food)} 필요(보유 ${fmt(S.food)})`);
      if (fx.troops < 0 && totalTroopsOf(S.faction) < -fx.troops) out.push(`병력 ${fmt(-fx.troops)} 필요(보유 ${fmt(totalTroopsOf(S.faction))})`);
      return out;
    };
    const body = `<div class="ev-hero"><div class="ev-ico">${ev.icon}</div><div class="ev-txt">${ev.body}</div></div>` +
      ev.choices.map((c, i) => {
        const sh = shortageOf(c.fx || {});
        return `<button class="ev-choice${sh.length ? ' ev-blocked' : ''}" data-ci="${i}" ${sh.length ? 'disabled' : ''}><b>${c.label}</b><small>${c.hint}${sh.length ? ` · <span style="color:#ffab95">⚠ 선택 불가 — ${sh.join(' · ')}</span>` : ''}</small></button>`;
      }).join('');
    openModal({
      title: ev.title, tag: `${S.year}년 ${S.month}월 · ${ev.tag}`, body, closable: false,
      foot: `<span style="font-size:11px;color:var(--muted);margin-right:auto">${S.year}년 ${S.month}월의 사건 — 선택하면 적용되고 달이 시작된다</span>`,
      onMount: (b) => {
        b.querySelectorAll('.ev-choice').forEach((el) => el.addEventListener('click', () => {
          if (el.disabled) return;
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

  // v1.3: AI 점령지 성주 배치 — 반드시 그 거점에 실제로 주둔한 장수만 성주가 된다.
  //  ① 공격 출발 거점에서 지휘할 장수 1명을 점령지로 데려온다 (군주·기존 성주 제외, 출발지에 2명 이상일 때)
  //  ② 없으면 인접한 아군 거점에서 여유 장수 1명을 데려온다
  //  ③ 그래도 없으면 성주 없음(null) — fixGovernor 규칙과 일치
  function assignAiGovernor(nid, fid, fromId) {
    const rulerId = D.FACTIONS[fid].ruler;
    const pickBest = (list) => list.slice().sort((a, b) => (D.OFFICERS[b].s[0] + D.OFFICERS[b].s[2]) - (D.OFFICERS[a].s[0] + D.OFFICERS[a].s[2]))[0];
    let boss = null;
    if (fromId && S.cities[fromId] && S.cities[fromId].owner === fid) {
      const fromOffs = officersAt(fromId, fid);
      if (fromOffs.length >= 2) {
        const cand = fromOffs.filter((id) => id !== rulerId && id !== S.cities[fromId].governor);
        if (cand.length) { boss = pickBest(cand); S.officers[boss].city = nid; }
      }
    }
    if (!boss) {
      const nbs = (D.CITY_NEIGHBORS[nid] || []).filter((n) => S.cities[n].owner === fid);
      for (const nb of nbs) {
        const offs = officersAt(nb, fid);
        if (offs.length < 2) continue;
        const cand = offs.filter((id) => id !== rulerId && id !== S.cities[nb].governor);
        if (cand.length) { boss = pickBest(cand); S.officers[boss].city = nid; fixGovernor(nb); break; }
      }
    }
    S.cities[nid].governor = boss;
    fixGovernor(nid);
    if (fromId && S.cities[fromId]) fixGovernor(fromId);
    return boss;
  }

  // v1.8: AI 침공 압박 상한 — 한 달에 플레이어 거점을 노리는 침공 수 제한 + 동일 거점 연속 피격 쿨다운 + 시작 완충
  //  · 일반 거점: 시작 직후 2개월(턴 1~2) 완충 · 초반(턴 3~7) 월 최대 1건 · 중반 이후(턴 8~) 월 최대 2건 · 같은 거점 쿨다운 2개월
  // v1.9: 무방비(병력 0) 거점 기민 대응 — 일반 거점 완충은 유지하되, 병력 0 거점은 1개월(턴 1)만 완충 후
  //       월 상한 +1 · 재침공 쿨다운 1개월 · 침공 최소 병력 500으로 낮춰 기회를 놓치지 않는다
  const AI_PRESSURE = { graceTurns: 2, earlyMax: 1, midMax: 2, midTurn: 8, repeatCooldown: 2,
    undefGraceTurns: 1, undefNeed: 500, undefCooldown: 1, undefCapBonus: 1, undefWarChance: 0.75 };
  function aiPressureState() {
    const F = S.flags;
    if (!F.aiPressure || F.aiPressure.turn !== S.turn) F.aiPressure = { turn: S.turn, count: 0 };
    if (!F.aiLastHit) F.aiLastHit = {};
    return F.aiPressure;
  }
  function aiInvasionCap(turn, undef) {
    const base = turn <= AI_PRESSURE.graceTurns ? 0 : (turn < AI_PRESSURE.midTurn ? AI_PRESSURE.earlyMax : AI_PRESSURE.midMax);
    if (!undef) return base;
    if (turn <= AI_PRESSURE.undefGraceTurns) return 0;
    return base + AI_PRESSURE.undefCapBonus;
  }
  function aiCanInvadePlayer(nid, opts) {
    const undef = !!(opts && opts.undef);
    if (undef && S.turn <= AI_PRESSURE.undefGraceTurns) return false;
    const ps = aiPressureState();
    if (ps.count >= aiInvasionCap(S.turn, undef)) return false;
    const last = S.flags.aiLastHit[nid];
    const cd = undef ? AI_PRESSURE.undefCooldown : AI_PRESSURE.repeatCooldown;
    if (last != null && (S.turn - last) < cd) return false;
    return true;
  }
  function aiNotePlayerInvasion(nid) {
    const ps = aiPressureState();
    ps.count++;
    S.flags.aiLastHit[nid] = S.turn;
  }

  function aiPhase() {
    const logs = [];
    const invasions = S.defenseReports = [];   // v1.5: 이번 달 침공 보고서(저장 상태) — 무주 즉시 함락분 + 큐 결산분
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
        logs.push({ text: `${josa(D.FACTIONS[fid].name, 'i')} ${josa(D.OFFICERS[oid].name, 'eul')} 등용했다`, cls: 'bad' });
      }
      // v1.3: AI 장수 이동 — 반드시 "인접한 아군 거점"으로만 한 달에 한 칸씩 (BFS로 전선까지 거리 계산)
      if (my.length >= 2) {
        const front = my.filter((c) => D.CITY_NEIGHBORS[c].some((n) => S.cities[n].owner !== fid && relOf(fid, S.cities[n].owner) === 'war'));
        const frontSet = new Set(front);
        const dist = {}; const q = [];
        front.forEach((c) => { dist[c] = 0; q.push(c); });
        while (q.length) {
          const cur = q.shift();
          for (const n of D.CITY_NEIGHBORS[cur]) {
            if (S.cities[n].owner === fid && dist[n] == null) { dist[n] = dist[cur] + 1; q.push(n); }
          }
        }
        const rear = my.filter((c) => !frontSet.has(c) && dist[c] != null);
        if (frontSet.size && rear.length) {
          const donor = rear.filter((c) => officersAt(c, fid).length >= 2)
            .sort((a, b) => (dist[a] - dist[b]) || (officersAt(b, fid).length - officersAt(a, fid).length))[0];
          if (donor) {
            // 인접한 아군 거점 중 전선에 더 가까워지는 곳(전선이면 0)만 목적지로 선택
            const tgt = D.CITY_NEIGHBORS[donor]
              .filter((n) => S.cities[n].owner === fid && dist[n] != null && dist[n] < dist[donor] && officersAt(n, fid).length < 3)
              .sort((a, b) => (dist[a] - dist[b]) || (officersAt(a, fid).length - officersAt(b, fid).length))[0];
            if (tgt) {
              const donorOffs = officersAt(donor, fid);
              const rulerId = D.FACTIONS[fid].ruler;
              const cand = donorOffs.filter((id) => id !== rulerId && id !== S.cities[donor].governor && !S.officers[id].governorFix)
                .sort((a, b) => (D.OFFICERS[b].s[0] + D.OFFICERS[b].s[2]) - (D.OFFICERS[a].s[0] + D.OFFICERS[a].s[2]));
              if (cand.length) {
                S.officers[cand[0]].city = tgt;
                fixGovernor(donor); fixGovernor(tgt);
              }
            }
          }
        }
      }
      // v1.6: 플레이어와 교전 중이면 전선 거점에 병력을 증강 — 수개월 안에 실제 침공 압박이 온다
      if (S.turn >= 2) {
        const frontVsPlayer = my.filter((c) => D.CITY_NEIGHBORS[c].some((n) => S.cities[n].owner === S.faction));
        if (frontVsPlayer.length && relOf(fid, S.faction) === 'war') {
          const fcity = frontVsPlayer[Math.floor(srnd() * frontVsPlayer.length)];
          const fcs2 = S.cities[fcity];
          if (fcs2 && fcs2.troops < 4000) fcs2.troops += 220 + Math.floor(srnd() * 200);
        }
      }
      // v1.6: AI 선전포고 — 인접한 플레이어 거점이 무방비이거나 병력 열세면 교전 상태가 아니어도 수개월 안에 선전포고
      if (S.turn >= 2 && citiesOf(S.faction).length) {
        const adjPlayer = [];
        for (const cc of my) for (const nn of D.CITY_NEIGHBORS[cc]) if (S.cities[nn].owner === S.faction && !adjPlayer.includes(nn)) adjPlayer.push(nn);
        if (adjPlayer.length && relOf(fid, S.faction) === 'neutral') {
          let wNid = adjPlayer[0], wScore = 1e9, wUndef = false;
          adjPlayer.forEach((nid) => {
            const cs2 = S.cities[nid], undef = officersAt(nid, S.faction).length === 0 || cs2.troops <= 0;
            const score = cs2.troops / (undef ? 2.5 : 1);
            if (score < wScore) { wScore = score; wNid = nid; wUndef = undef; }
          });
          const atkPower = my.reduce((a, c2) => a + S.cities[c2].troops, 0);
          const defPower = S.cities[wNid].troops;
          const weak = wUndef || atkPower > defPower * 1.15;
          // v1.9: 무방비(주둔 0명 또는 병력 0) 거점은 선전포고 확률 0.75 — 기회 포착 시 바로 전쟁 선포(같은 달 침공으로 이어짐)
          const chance = wUndef ? AI_PRESSURE.undefWarChance : (weak ? 0.2 : (S.turn >= 6 ? 0.08 : 0.04));
          if (srnd() < chance) {
            setRel(fid, S.faction, 'war');
            logs.push({ text: `⚔ ${josa(D.FACTIONS[fid].name, 'i')} ${D.FACTIONS[S.faction].name}에 선전포고했다${wUndef ? ` — 무방비 거점 ${josa(D.CITIES.find((x) => x.id === wNid).name, 'eul')} 노린다` : ''}`, cls: 'bad' });
          }
        }
      }
      // 전쟁 수행 — v1.9: 일반 거점은 기존처럼 3턴부터, 무방비(병력 0) 거점은 1개월 완충 후(2턴부터) 기민하게 노린다
      const canInvadeGeneral = S.turn >= 3;
      for (const fromId of (canInvadeGeneral || S.turn > AI_PRESSURE.undefGraceTurns ? my : [])) {
        const fcs = S.cities[fromId];
        // 무방비 거점이 인접해 있으면 소규모 수비대(500+)도 출동, 아니면 기존대로 900+ 이상만
        const adjUndefPlayer = relOf(fid, S.faction) === 'war' && D.CITY_NEIGHBORS[fromId].some((n) => { const ncs = S.cities[n]; return ncs.owner === S.faction && ncs.troops <= 0; });
        if (fcs.troops < (adjUndefPlayer ? AI_PRESSURE.undefNeed : 900)) continue;
        // v1.6: 공격 후보 정렬 — 플레이어의 무방비·병력 열세 거점을 최우선으로 노린다 (v1.9: 병력 0 거점을 최우선)
        const zeroT = (c2) => { const x = S.cities[c2]; return x.owner === S.faction && x.troops <= 0 ? 0 : 1; };
        const nbs = D.CITY_NEIGHBORS[fromId].slice().sort((a, b) => {
          const sa = S.cities[a], sb = S.cities[b];
          const pa = sa.owner === S.faction ? 0 : 1, pb = sb.owner === S.faction ? 0 : 1;
          if (pa !== pb) return pa - pb;
          const ta = zeroT(a), tb = zeroT(b);
          if (ta !== tb) return ta - tb;
          const ua = sa.owner === S.faction && officersAt(a, S.faction).length === 0 ? 0 : 1;
          const ub = sb.owner === S.faction && officersAt(b, S.faction).length === 0 ? 0 : 1;
          if (ua !== ub) return ua - ub;
          return sa.troops - sb.troops;
        });
        for (const nid of nbs) {
          const toCs = S.cities[nid];
          if (toCs.owner === fid) continue;
          if (relOf(fid, toCs.owner) !== 'war') continue;
          const isPlayerTgt = toCs.owner === S.faction;
          const undefTroop = isPlayerTgt && toCs.troops <= 0;   // v1.9: 병력 0 무방비 거점
          if (isPlayerTgt) {
            if (!canInvadeGeneral && !undefTroop) continue;      // 일반 거점은 기존 완충 유지
            if (!aiCanInvadePlayer(nid, { undef: undefTroop })) continue;
          } else if (!canInvadeGeneral) continue;               // AI끼리는 기존처럼 3턴부터
          const noOff = isPlayerTgt && officersAt(nid, S.faction).length === 0;
          // v1.6: 플레이어 거점은 더 낮은 문턱에서도 침공 (무방비 900 · 열세 1.2×+200 · AI끼리는 기존 1.5×+250)
          // v1.9: 병력 0 거점은 500 이상이면 침공 — 병력이 없어 저항 자체가 불가능한 기회를 놓치지 않는다
          const need = isPlayerTgt ? (undefTroop ? AI_PRESSURE.undefNeed : (noOff ? 900 : toCs.troops * 1.2 + 200)) : (toCs.troops * 1.5 + 250);
          if (fcs.troops > need) {
            const commit = Math.round(fcs.troops * 0.72);
            if (toCs.owner === S.faction) {
              // v1.5: 플레이어 거점 침공 — 주둔 장수가 있으면 즉시 결산하지 않고 방어 선택 큐(pendingDefenses)에 넣는다.
              //        무주(주둔 0명) 거점만 즉시 함락 보고서로 처리.
              const wall = cityB(toCs).wall || 0;
              const defBeforeTroops = toCs.troops;
              const defOffIds = officersAt(nid, S.faction).slice();
              const defOfficers = defOffIds.map((id) => D.OFFICERS[id].name);
              const atkFac = D.FACTIONS[fid];
              const nidCity = D.CITIES.find((c) => c.id === nid);
              const invBase = {
                fid, attacker: atkFac.name, attackerColor: atkFac.color, attackerEmblem: atkFac.emblem,
                fromId, fromName: D.CITIES.find((c) => c.id === fromId).name,
                nid, cityName: nidCity.name,
                commit, defTroops: defBeforeTroops, defOfficers, wall, defOfficerIds: defOffIds.slice()
              };
              if (defOffIds.length === 0) {
                // 무주 — 저항 없이 즉시 함락
                toCs.owner = fid; toCs.troops = Math.round(commit * 0.92); toCs.capital = false;
                fcs.troops -= commit;
                assignAiGovernor(nid, fid, fromId);
                setRel(fid, S.faction, 'war');
                logs.push({ text: `⚠ ${josa(atkFac.name, 'i')} ${josa(nidCity.name, 'eul')} 함락했다!`, cls: 'bad' });
                aiNotePlayerInvasion(nid);
                const r0 = Object.assign({}, invBase, { type: 'captured', mode: 'none', noDefenders: true, defOfficers: [], troopsAfter: toCs.troops, defLoss: defBeforeTroops, officerCount: 0, retreatTo: null, retreatToId: null });
                invasions.push(r0); logInvasion(r0);
              } else {
                // 침공군 출발 거점에서 병력 확보(커밋) + 공격 장수 스냅샷 → 방어 큐에 적재
                fcs.troops -= commit;
                const rulerId = atkFac.ruler;
                const atkIds = officersAt(fromId, fid).slice().sort((a, b) => ((a === rulerId ? -1 : 0) - (b === rulerId ? -1 : 0)) || ((D.OFFICERS[b].s[0] + D.OFFICERS[b].s[2]) - (D.OFFICERS[a].s[0] + D.OFFICERS[a].s[2])));
                const atkTop = atkIds.slice(0, 4);
                const atkOfficers = atkTop.map((id) => ({ id, name: D.OFFICERS[id].name, type: D.OFFICERS[id].t, isCommander: id === rulerId || id === atkTop[0] }));
                const item = Object.assign({}, invBase, {
                  id: 'def_' + (S.turn + 1) + '_' + nid + '_' + fid,
                  turn: S.turn + 1, atkOfficers
                });
                S.pendingDefenses = S.pendingDefenses || [];
                S.pendingDefenses.push(item);
                aiNotePlayerInvasion(nid);
                logs.push({ text: `🔥 ${atkFac.name} ${invBase.fromName} → ${nidCity.name} 침공! 방어를 지휘하라`, cls: 'bad' });
              }
            } else {
              // AI vs AI
              const defFac = toCs.owner;
              const defCity = D.CITIES.find((c) => c.id === nid);
              const oldOwner = toCs.owner;
              toCs.owner = fid; toCs.troops = Math.round(commit - toCs.troops * 0.6);
              toCs.capital = false;
              fcs.troops -= commit;
              const rest = citiesOf(oldOwner);
              officersAt(nid, oldOwner).forEach((oid) => { if (rest.length) S.officers[oid].city = rest[0]; else { S.officers[oid].faction = 'free'; } });
              rest.forEach((cid) => fixGovernor(cid));
              assignAiGovernor(nid, fid, fromId);
              if (rest.length && !rest.some((x) => S.cities[x].capital)) S.cities[rest[0]].capital = true;
              logs.push({ text: `${josa(D.FACTIONS[fid].name, 'i')} ${D.FACTIONS[oldOwner].name}의 ${josa(defCity.name, 'eul')} 점령했다`, cls: 'bad' });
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
          logs.push({ text: `${josa(D.FACTIONS[a].name, 'i')} ${D.FACTIONS[bf].name}에 선전포고했다`, cls: '' });
        }
      }
    }
    // v1.3 안전 점검: 모든 거점의 성주가 실제로 그 거점에 주둔한 소속 장수인지 보정
    Object.keys(S.cities).forEach((cid) => {
      const cs = S.cities[cid]; if (!cs.owner) return;
      const g = cs.governor;
      if (g && S.officers[g] && S.officers[g].alive && S.officers[g].faction === cs.owner && S.officers[g].city === cid) return;
      fixGovernor(cid);
    });
    return logs;
  }

  // ---------- ENDING ----------
  function checkEnding() {
    if (!S) return;
    const mine = myCities().length;
    if (mine >= D.CITIES.length) {
      // v1.6: 천하통일 — 진행을 즉시 고정(S.unified / S.gameOver)하고 엔딩 시네마틱을 연다
      if (!S.unified) { S.unified = true; S.unifiedInfo = buildUnifiedInfo(); }
      S.gameOver = true;
      saveGame();
      renderTopbar();
      openEndingCinematic();
      sfx('gong', 0.9); sfx('victory');
      return;
    }
    if (mine === 0) {
      const body = `<div class="result-wrap"><div class="result-title defeat">천하를 잃다</div><div class="result-sub">${D.FACTIONS[S.faction].name}의 마지막 깃발이 쓰러졌다</div><div class="result-note">타이틀로 돌아가 새로운 천하에 도전하라.</div></div>`;
      openModal({ title: '패망', tag: '끝', body, closable: true, foot: `<button class="btn btn-gold" id="btn-end-ok">타이틀로</button>`, onMount: () => { $('#btn-end-ok').addEventListener('click', () => { closeModal(); showScreen('scr-title'); AU.playBgm('title'); }); } });
    }
  }

  // ============================================================
  // v1.6: 천하통일 엔딩 시네마틱 — 1막 천하통일 → 2막 전적·명예의 전당 → 3막 롤링 크레딧
  // ============================================================
  let endingTimers = [];
  let endingFxRaf = 0;
  let endingAct = 0;
  let endingFinal = false;
  function buildUnifiedInfo() {
    const fac = D.FACTIONS[S.faction], heroData = D.OFFICERS[S.heroId];
    const st = S.stats || {};
    const pool = Object.keys(S.officers).filter((id) => S.officers[id] && S.officers[id].alive && S.officers[id].faction === S.faction);
    const hall = pool.slice().sort((a, b) => (meritOf(b) - meritOf(a)) || ((D.OFFICERS[b].s[0] + D.OFFICERS[b].s[2]) - (D.OFFICERS[a].s[0] + D.OFFICERS[a].s[2]))).slice(0, 8);
    return {
      year: S.year, month: S.month, turn: S.turn, heroId: S.heroId, heroName: heroData.name,
      factionId: S.faction, factionName: fac.name, factionEmblem: fac.emblem, factionColor: fac.color,
      stats: {
        battles: st.battles || st.battlesWon || 0, battlesWon: st.battlesWon || 0,
        prisoners: st.prisoners != null ? st.prisoners : (st.captured || 0), recruited: st.recruited || 0,
        defenseWins: st.defenseWins || 0, fame: S.fame || 0
      },
      topMerit: hall.length ? { id: hall[0], name: D.OFFICERS[hall[0]].name, merit: meritOf(hall[0]) } : null,
      hall
    };
  }
  function endingCreditsHTML(info) {
    const facs = Object.keys(D.FACTIONS).map((fid) => D.FACTIONS[fid].name).join(' · ');
    const offIds = Object.keys(D.OFFICERS);
    const offs = offIds.map((id) => D.OFFICERS[id].name).join(' · ');
    return `<div class="er-block er-hero">
        <div class="er-kicker">三國 霸權傳</div>
        <h3>삼국 패권전 : 천하의 서막</h3>
        <div class="er-sub">— 天下의 서막 —</div>
      </div>
      <div class="er-block"><small>제작</small><b>데이비드</b></div>
      <div class="er-block"><small>개발 · 기획 · 아트 디렉션</small><b>가바보 게임즈</b></div>
      <div class="er-block"><small>전투 시스템</small><span>실시간 진형 전장 · 일기토 · 성벽 공방</span></div>
      <div class="er-block"><small>음악</small><span>5색 오케스트라 — title · map · battle · duel · victory</span></div>
      <div class="er-block"><small>등장 세력</small><span>${facs}</span></div>
      <div class="er-block"><small>등장 장수 (${offIds.length}명)</small><span>${offs}</span></div>
      <div class="er-block er-final"><small>천하통일을 이룬 이</small><b>${info.heroName} · ${info.factionName}</b><span>${info.year}년 ${info.month}월 · ${info.turn}개월의 대장정</span></div>
      <div class="er-block er-thanks"><b>플레이해 주셔서 감사합니다</b></div>`;
  }
  function fillEndingContent(info) {
    const a1sub = $('#end-a1-sub'), facts = $('#end-a1-facts'), stats = $('#end-a2-stats'), hall = $('#end-a2-hall'), roll = $('#end-roll');
    if (a1sub) a1sub.innerHTML = `${info.year}년 ${info.month}월 — <b>${info.heroName}</b> · <b>${info.factionName}</b>`;
    if (facts) facts.innerHTML = [
      ['통일 연도', `${info.year}년`], ['군주', info.heroName], ['세력', info.factionName], ['소요 개월', `${info.turn}개월`]
    ].map(([k, v]) => `<div class="ea-fact"><small>${k}</small><b>${v}</b></div>`).join('');
    if (stats) {
      const s = info.stats;
      const top = info.topMerit ? `${info.topMerit.name} <small>공훈 ${fmt(info.topMerit.merit)}</small>` : '-';
      stats.innerHTML = [
        ['총 전투', fmt(s.battles)], ['출전 승리', fmt(s.battlesWon)], ['생포한 포로', fmt(s.prisoners)], ['등용한 인재', fmt(s.recruited)],
        ['성벽 방어 승리', fmt(s.defenseWins)], ['점령 거점', `${D.CITIES.length} / ${D.CITIES.length}`],
        ['최고 공훈 장수', top], ['명성', fmt(s.fame)]
      ].map(([k, v]) => `<div class="ea-stat"><small>${k}</small><b>${v}</b></div>`).join('');
    }
    if (hall) {
      hall.innerHTML = info.hall.map((id, i) => {
        const d = D.OFFICERS[id], t = D.TYPES[d.t], o = S.officers[id];
        return `<div class="ea-hall-card${i === 0 ? ' first' : ''}">${ptHTML(d.p, '', d.name)}<div class="eh-rank">${i === 0 ? '👑 ' : ''}${i + 1}</div><b>${d.name}</b><small>${t.icon}${t.name} · Lv.${(o && o.level) || 1}</small><small class="eh-merit">공훈 ${fmt(meritOf(id))}</small></div>`;
      }).join('');
    }
    if (roll) roll.innerHTML = endingCreditsHTML(info);
  }
  function startEndingFx() {
    if (endingFxRaf) return;
    const cv = $('#ending-fx'); if (!cv) return;
    const ctx = cv.getContext('2d'); if (!ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const r = cv.getBoundingClientRect();
    const W0 = cv.width = Math.max(1, Math.round((r.width || window.innerWidth) * dpr));
    const H0 = cv.height = Math.max(1, Math.round((r.height || window.innerHeight) * dpr));
    const k = Math.min(W0, H0) / 160;
    const parts = [];
    const rnd = () => Math.random();
    const burst = (x, y, n) => {
      for (let i = 0; i < n; i++) {
        const a = rnd() * 6.283, sp = (0.5 + rnd() * 2.6) * k;
        parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 0.5 * k, life: 0.8 + rnd() * 0.9, max: 1.7, r: (1 + rnd() * 2.2) * dpr, col: rnd() < 0.45 ? '#ffe08a' : (rnd() < 0.5 ? '#ffb347' : '#fff3c4') });
      }
      if (parts.length > 520) parts.splice(0, parts.length - 520);
    };
    let last = performance.now(), acc = 1;
    function tick(now) {
      const layer = document.getElementById('ending-layer');
      if (!layer || layer.hidden) { endingFxRaf = 0; return; }
      const dt = Math.min(0.05, (now - last) / 1000); last = now; acc += dt;
      if (endingAct === 1 && acc > 0.42) { acc = 0; burst(W0 * (0.12 + rnd() * 0.76), H0 * (0.1 + rnd() * 0.45), 44); }
      else if (endingAct === 2 && rnd() < dt * 4.5) burst(W0 * (0.08 + rnd() * 0.84), H0 * (0.08 + rnd() * 0.45), 16);
      else if (endingAct === 3 && rnd() < dt * 3) burst(W0 * rnd(), H0 * (0.15 + rnd() * 0.4), 8);
      ctx.clearRect(0, 0, W0, H0);
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i]; p.life -= dt; if (p.life <= 0) { parts.splice(i, 1); continue; }
        p.x += p.vx * dt * 60; p.y += p.vy * dt * 60; p.vy += 0.032 * k * dt * 60; p.vx *= 0.992; p.vy *= 0.992;
        ctx.globalAlpha = Math.max(0, Math.min(1, p.life / p.max));
        ctx.fillStyle = p.col; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fill();
      }
      ctx.globalAlpha = 1;
      endingFxRaf = requestAnimationFrame(tick);
    }
    endingFxRaf = requestAnimationFrame(tick);
  }
  function stopEndingFx() { if (endingFxRaf) cancelAnimationFrame(endingFxRaf); endingFxRaf = 0; }
  function clearEndingTimers() { endingTimers.forEach((t) => clearTimeout(t)); endingTimers = []; }
  function showEndingAct(n) {
    endingAct = n;
    const layer = $('#ending-layer'); if (!layer) return;
    layer.dataset.act = String(n);
    layer.querySelectorAll('.end-act').forEach((el) => el.classList.toggle('show', +el.dataset.eact === n));
    const roll = $('#end-roll');
    if (n === 3 && roll) { roll.classList.remove('rolling'); void roll.offsetWidth; roll.classList.add('rolling'); }
    if (n === 1) { const t = layer.querySelector('.end-act1 .ea-title'); if (t) { t.classList.remove('pop'); void t.offsetWidth; t.classList.add('pop'); } }
    const skip = $('#end-skip'); if (skip) skip.disabled = !!endingFinal;
  }
  function playEndingAct(n) {
    clearEndingTimers();
    showEndingAct(n);
    if (n === 1) endingTimers.push(setTimeout(() => playEndingAct(2), 5200));
    else if (n === 2) endingTimers.push(setTimeout(() => playEndingAct(3), 7000));
    else if (n === 3) endingTimers.push(setTimeout(() => showEndingFinal(), 22000));
  }
  function showEndingFinal() {
    clearEndingTimers(); endingFinal = true;
    showEndingAct(2);
  }
  function openEndingCinematic() {
    const layer = $('#ending-layer'); if (!layer) return;
    const info = S.unified ? (S.unifiedInfo || (S.unifiedInfo = buildUnifiedInfo())) : buildUnifiedInfo();
    fillEndingContent(info);
    endingFinal = false;
    layer.hidden = false;
    document.body.classList.add('ending-open');
    AU.playBgm('victory', { fade: 0.35 });
    startEndingFx();
    playEndingAct(1);
  }
  function closeEndingCinematic() {
    clearEndingTimers(); stopEndingFx(); endingFinal = false; endingAct = 0;
    const layer = $('#ending-layer'); if (layer) layer.hidden = true;
    document.body.classList.remove('ending-open');
  }

  // ============================================================
  // SAVE / LOAD / MENU
  // ============================================================
  // v1.3: 실제로 저장에 성공했을 때만 true. 실패 원인을 S._saveErr 에 기록한다.
  function saveGame() {
    if (!S) return false;
    try {
      // v1.15: 연결 강조(포커스) 상태도 저장 시점 그대로 복원되도록 저장
      try { const fs0 = MAP.getFocusState ? MAP.getFocusState() : null; S.mapFocus = !!(fs0 && fs0.active && S.selectedCity); } catch (e) { S.mapFocus = false; }
      // v1.6: 진행 중 임시 플래그(busy)는 저장하지 않는다 — 불러오기 후 "다음 달"이 잠기는 일 방지
      const snap = (S.busy === true) ? Object.assign({}, S, { busy: false }) : S;
      localStorage.setItem(LS_KEY, JSON.stringify(snap));
      updateContinueBtn();
      S._saveErr = null;
      return true;
    } catch (e) {
      const name = (e && e.name) || 'Error';
      S._saveErr = name;
      try { console.warn('[save] 실패', name, e && e.message); } catch (e2) {}
      return false;
    }
  }
  // v1.3: 수동 저장 — 성공 시에만 성공 알림, 실패 시 실패 사실과 재시도 안내 모달
  function saveFailReason(name) {
    if (name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED') return '저장 공간이 가득 찼습니다 (QuotaExceededError).';
    if (name === 'SecurityError') return '브라우저가 이 사이트의 저장을 차단했습니다 (SecurityError).';
    return '브라우저 저장소에 기록하지 못했습니다 (' + (name || '알 수 없는 오류') + ').';
  }
  function openSaveFailModal() {
    const why = saveFailReason(S && S._saveErr);
    const body = `<div class="result-wrap">
      <div class="result-sub" style="color:#ffab95">저장에 실패했습니다</div>
      <div class="result-note">${why}<br>이 창을 닫거나 앱을 종료하면 이번 진행이 사라질 수 있습니다.<br><br><b>다시 시도</b>를 누르거나, 브라우저 설정에서 사이트 데이터 저장이 허용되어 있는지 확인하고 불필요한 사이트 데이터를 정리한 뒤 재시도하세요.</div>
    </div>`;
    openModal({
      title: '💾 저장 실패', tag: '저장 오류', body, closable: true,
      foot: `<button class="btn btn-dark" id="btn-savefail-close">닫기</button><button class="btn btn-gold" id="btn-savefail-retry">💾 다시 시도</button>`,
      onMount: () => {
        $('#btn-savefail-close').addEventListener('click', () => { closeModal(); });
        $('#btn-savefail-retry').addEventListener('click', () => {
          if (saveGame()) { closeModal(); toast('다시 시도 성공 — 천하를 기록했다 (저장 완료)', 'gold'); sfx('select'); }
          else { openSaveFailModal(); }
        });
      }
    });
    sfx('fail');
  }
  function manualSave() {
    if (!S) return false;
    if (saveGame()) {
      toast('천하를 기록했다 (저장 완료)', 'gold'); sfx('select');
      // v1.6: 저장 버튼에 성공 표시 — 모바일에서도 저장된 것을 바로 확인할 수 있게
      const b = $('#btn-save');
      if (b) {
        b.textContent = '✓ 저장됨'; b.classList.add('saved');
        clearTimeout(manualSave._t);
        manualSave._t = setTimeout(() => { b.textContent = '저장'; b.classList.remove('saved'); }, 1500);
      }
      return true;
    }
    openSaveFailModal();
    return false;
  }
  // v1.1: 구버전(v1.0 · 14거점) 세이브 마이그레이션 — v1.3에서도 v1.0/v1.1/v1.2 저장 그대로 호환
  function migrateSave(st) {
    let changed = false;
    const sc = D.SCENARIOS[st.scenario] || D.SCENARIOS.s194;
    if (!st.cities) st.cities = {};
    if (!st.officers) st.officers = {};
    // v1.2: 사건 쿨다운/기록 필드 보충 (v1.0·v1.1 세이브)
    if (!st.flags) st.flags = {};
    if (!Array.isArray(st.flags.eventQueue)) st.flags.eventQueue = [];
    if (!Array.isArray(st.flags.usedEvents)) st.flags.usedEvents = [];
    if (!st.flags.eventLast || typeof st.flags.eventLast !== 'object') st.flags.eventLast = {};
    if (!Array.isArray(st.flags.eventLog)) st.flags.eventLog = [];
    if (st.flags.lastEventId === undefined) st.flags.lastEventId = null;
    // v1.3: 외교 호감도·원한·미처리 포로 필드 보충
    if (!st.favor || typeof st.favor !== 'object') { st.favor = {}; changed = true; }
    if (!st.grudge || typeof st.grudge !== 'object') { st.grudge = {}; }
    if (st.pendingPrisoners === undefined) st.pendingPrisoners = null;
    // v1.5: 침공 방어 큐·보고서 배열
    if (!Array.isArray(st.pendingDefenses)) { st.pendingDefenses = []; changed = true; }
    if (!Array.isArray(st.defenseReports)) { st.defenseReports = []; changed = true; }
    // v1.6: 천통 엔딩·공훈·저장 안정화 필드
    if (!st.merit || typeof st.merit !== 'object') { st.merit = {}; changed = true; }
    if (st.unified == null) { st.unified = false; changed = true; }
    if (st.gameOver == null) { st.gameOver = false; changed = true; }
    if (st.unifiedInfo === undefined) st.unifiedInfo = null;
    if (!st.stats || typeof st.stats !== 'object') st.stats = { battles: 0, battlesWon: 0, captured: 0, recruited: 0, prisoners: 0, defenseWins: 0 };
    if (st.stats.battles == null) st.stats.battles = st.stats.battlesWon || 0;
    if (st.stats.prisoners == null) st.stats.prisoners = 0;
    if (st.stats.defenseWins == null) st.stats.defenseWins = 0;
    // v1.6: 진행 중 임시 플래그(S.busy)가 저장본에 남아 "다음 달"이 잠기는 문제 방지
    if (st.busy) { st.busy = false; changed = true; }
    // v1.4: 구버전 pendingPrisoners에 picked/stayMode 보충 (v1.3 이전에는 전원 이동으로 이미 배치됨)
    if (st.pendingPrisoners && typeof st.pendingPrisoners === 'object') {
      const pp = st.pendingPrisoners;
      if (!Array.isArray(pp.picked)) {
        pp.picked = Object.keys(st.officers).filter((id) => st.officers[id] && st.officers[id].alive && st.officers[id].faction === st.faction && st.officers[id].city === pp.targetId);
        pp.stayMode = 'all'; pp.stayIds = [];
        changed = true;
      }
      if (pp.stayMode == null) pp.stayMode = 'auto';
      if (!Array.isArray(pp.stayIds)) pp.stayIds = [];
      if (!Array.isArray(pp.retreated)) pp.retreated = [];
      if (!Array.isArray(pp.escaped)) pp.escaped = [];
    }
    // 1) 새로 늘어난 거점: 가장 가까운 기존 소유 거점의 세력을 그대로 물려받아 채운다
    D.CITIES.forEach((c) => {
      if (st.cities[c.id]) return;
      changed = true;
      let bestOwner = null, bd = 1e9;
      D.CITIES.forEach((o) => {
        const os = st.cities[o.id]; if (!os || !os.owner) return;
        const dist = Math.hypot(o.x - c.x, o.y - c.y);
        if (dist < bd) { bd = dist; bestOwner = os.owner; }
      });
      const tune = (sc.cityTune && sc.cityTune[c.id]) || {};
      st.cities[c.id] = { owner: bestOwner, troops: tune.t || 2200, a: tune.a != null ? tune.a : c.a, c: tune.c != null ? tune.c : c.c, o: tune.o != null ? tune.o : c.o, capital: false, governor: null, b: { farm: 0, market: 0, wall: 0, barracks: 0 } };
    });
    // v1.3: 기존 거점에도 건물 단계(b) 필드 보충
    Object.keys(st.cities).forEach((cid) => {
      const cs = st.cities[cid]; if (!cs) return;
      if (!cs.b || typeof cs.b !== 'object') { cs.b = { farm: 0, market: 0, wall: 0, barracks: 0 }; changed = true; }
      else { ['farm', 'market', 'wall', 'barracks'].forEach((k) => { if (cs.b[k] == null) cs.b[k] = 0; }); }
    });
    // 2) v1.1 신규 장수(구 세이브에 없음) → 재야(또는 소속 거점)로 보충
    const addOfficer = (id, city) => {
      if (st.officers[id]) return;
      changed = true;
      const d = D.OFFICERS[id];
      st.officers[id] = { id: id, faction: 'free', city: city, alive: true, bond: 0, bonded: false, bondMonth: -1, level: 1, exp: 0, weapon: d.weapon || null, mount: d.mount || null };
    };
    (sc.free || []).forEach((f) => addOfficer(f.id, f.city));
    Object.keys(sc.factions).forEach((fid) => {
      const fi = sc.factions[fid];
      fi.officers.forEach((oid) => { if (!st.officers[oid]) addOfficer(oid, fi.cities[0]); });
    });
    // 3) 성주 보정
    Object.keys(st.cities).forEach((cid) => {
      const cs = st.cities[cid]; if (!cs.owner) return;
      const cur = cs.governor;
      if (cur && st.officers[cur] && st.officers[cur].alive && st.officers[cur].city === cid && st.officers[cur].faction === cs.owner) return;
      const list = Object.keys(st.officers).filter((id) => st.officers[id].alive && st.officers[id].city === cid && st.officers[id].faction === cs.owner);
      cs.governor = list.length ? list[0] : null;
    });
    // 4) AP 필드
    if (st.ap == null || st.maxAp == null) {
      const n = Object.keys(st.cities).filter((id) => st.cities[id].owner === st.faction).length;
      st.maxAp = Math.min(8, Math.max(3, 2 + Math.ceil(n / 2)));
      st.ap = st.maxAp;
      changed = true;
    }
    // v1.15: 선택 없음(null)도 정상 상태 — 구버전(필드 없음)이나 무효 id만 기본 선택으로 보정
    if (st.selectedCity === undefined) {
      st.selectedCity = Object.keys(st.cities).find((id) => st.cities[id].owner === st.faction) || D.CITIES[0].id;
      changed = true;
    } else if (st.selectedCity !== null && !st.cities[st.selectedCity]) {
      st.selectedCity = Object.keys(st.cities).find((id) => st.cities[id].owner === st.faction) || D.CITIES[0].id;
      changed = true;
    }
    if (st.selectedCity === null) st.mapFocus = false;
    st.v = 2; st.version = D.VERSION;
    return changed;
  }
  function loadGame() {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (!raw) { toast('저장된 기록이 없다', 'bad'); return; }
      const st = JSON.parse(raw);
      if (!st || !st.cities || !st.officers) { toast('저장 파일이 손상되었다', 'bad'); return; }
      const migrated = migrateSave(st);
      S = st;
      S.busy = false;   // v1.6: 저장본에 남은 임시 진행 플래그 해제 (불러오기 후 "다음 달" 잠김 방지)
      if (!S.tab) S.tab = 'city';
      // v1.2: 불러오기 직후 AP 최대치를 조용히 재계산 (성장 토스트 없음)
      S.maxAp = calcMaxAp();
      if (S.ap == null || S.ap > S.maxAp) S.ap = S.maxAp;
      ensureAp();
      enterGame(false);
      toast(`기록을 불러왔다 — ${S.year}년 ${S.month}월` + (migrated ? ' (구버전 → v1.6 자동 이전)' : ''), 'gold');
      if (migrated) setTimeout(() => toast('새 거점은 가장 가까운 세력에 편입 · 건물/외교 필드 보충 완료', 'good'), 600);
      if (S.unified || S.gameOver) {
        // v1.6: 천하통일 저장본 — 새로고침 후에도 엔딩이 다시 열리고 진행이 차단된다
        toast('👑 천하통일 — 저장된 천하를 이어서 엽니다', 'gold');
        setTimeout(() => { if (!isModalOpen()) openEndingCinematic(); }, 450);
        sfx('select');
        return;
      }
      if (S.pendingPrisoners) {
        toast('⚠ 미처리 포로 처우가 남아 있었다 — 이어서 처리하세요', 'bad');
        setTimeout(() => resumePendingPrisoners(), 450);
      } else if (S.pendingDefenses && S.pendingDefenses.length) {
        // v1.5: 새로고침 후에도 미처리 침공 방어를 복구한다
        toast(`⚠ ${S.month}월 침공 ${S.pendingDefenses.length}건 — 방어를 지휘하세요`, 'bad');
        setTimeout(() => processDefenseQueue(), 450);
      } else if (S.defenseReports && S.defenseReports.length) {
        setTimeout(() => openInvasionReportModal(S.defenseReports.slice()), 450);
      }
      sfx('select');
    } catch (e) {
      try { console.warn('[load] 실패', e && e.name, e && e.message); } catch (e2) {}
      toast('불러오기에 실패했다 — ' + ((e && e.message) || '저장 파일 오류'), 'bad');
    }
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
        $('#m-save').addEventListener('click', () => { if (manualSave()) closeModal(); });
        $('#m-title').addEventListener('click', () => { saveGame(); closeModal(); showScreen('scr-title'); AU.playBgm('title'); updateContinueBtn(); });
        $('#m-close').addEventListener('click', () => closeModal());
      }
    });
  }

  // map select
  // v1.8: 지도 툴팁 — 항상 현재 게임 상태에서 파생(선택 거점이 없거나 무효면 기본 안내문). 이전 게임/함락 거점 툴팁 잔류 방지
  const MAP_TIP_DEFAULT = '거점을 눌러 연결 강조 · 드래그로 이동 · 휠/핀치로 확대';
  function mapTipText(cid) {
    if (!S || !S.cities || !cid || !S.cities[cid]) return MAP_TIP_DEFAULT;
    const c = D.CITIES.find((x) => x.id === cid), cs = S.cities[cid];
    if (!c || !cs || !D.FACTIONS[cs.owner]) return MAP_TIP_DEFAULT;
    return `${c.name} — ${D.FACTIONS[cs.owner].name} · 병력 ${fmt(cs.troops)}`;
  }
  function refreshMapTip() {
    const el = $('#map-tip'); if (!el) return;
    el.textContent = mapTipText(S && S.selectedCity);
  }
  // v1.8: 지도 범례 — 현재 세력별 색·거점 수 + 내 거점/공격 가능(인접 적)/동맹 표식
  function updateMapLegend() {
    const el = $('#map-legend'); if (!el) return;
    if (!S || !S.cities) { el.hidden = true; el.innerHTML = ''; return; }
    const present = {};
    Object.keys(S.cities).forEach((cid) => { const o = S.cities[cid].owner; if (o) present[o] = (present[o] || 0) + 1; });
    const relRank = (f) => (f === S.faction ? 0 : (((S.rel[S.faction] || {})[f] === 'war' || (S.rel[S.faction] || {})[f] === 'ally') ? 1 : 2));
    const fids = Object.keys(present).filter((f) => D.FACTIONS[f]).sort((a, b) => (relRank(a) - relRank(b)) || (present[b] - present[a]));
    const sc = D.SCENARIOS[S.scenario];
    // 모바일에서는 한 줄로 — 내 세력·교전/동맹 세력 우선 최대 4개 + 나머지 합계
    const small = typeof window !== 'undefined' && window.innerWidth <= 860;
    const shownF = small ? fids.slice(0, 4) : fids;
    let h = `<span class="lg-title">${sc ? sc.year + '년' : ''}</span>`;
    shownF.forEach((fid) => {
      const f = D.FACTIONS[fid];
      const rel = fid === S.faction ? 'me' : ((S.rel[S.faction] || {})[fid] || 'neutral');
      h += `<span class="lg-item rel-${rel}${fid === S.faction ? ' me' : ''}" data-fid="${fid}" style="--fc:${f.color}"><i></i>${fid === S.faction ? '★' : ''}${f.short || f.name} <b>${present[fid]}</b></span>`;
    });
    if (small && fids.length > shownF.length) h += `<span class="lg-item">+${fids.length - shownF.length}</span>`;
    h += `<span class="lg-keys"><span class="lg-key"><i class="k gold"></i>내 거점</span><span class="lg-key atk"><i class="k war"></i>공격 가능</span><span class="lg-key"><i class="k ally"></i>동맹</span></span>`;
    el.innerHTML = h; el.hidden = false;
  }
  function onMapSelect(cid) {
    if (!S) return;
    S.selectedCity = cid;
    if (S.tab !== 'city') { S.tab = 'city'; }
    sfx('click', 0.6);
    renderSidebar();
    refreshMapTip();
    try { MAP.focusCity(cid); } catch (e) {}
  }
  // v1.15: 진짜 선택 해제 — 지도 포커스 강조·배지, 상단 선택 칩, 우측 상세 패널을 모두 초기화
  function deselectCity() {
    if (!S) return;
    S.selectedCity = null;
    try { MAP.clearFocus(); } catch (e) {}
    renderSidebar();
    refreshMapTip();
    try { MAP.syncFocusUI(); } catch (e) {}
  }
  // v1.14: 빈 바탕 클릭 → 연결 강조 해제 · v1.15: 선택 자체를 해제(패널·칩·강조 모두 초기화)
  function onMapBackground() {
    const fs = MAP.getFocusState ? MAP.getFocusState() : null;
    if (S && S.selectedCity != null) { deselectCity(); sfx('click', 0.35); return; }
    if (fs && (fs.active || fs.roadMode === 'only')) { MAP.clearFocus(); sfx('click', 0.35); }
  }

  // ============================================================
  // DEBUG / TEST API
  // ============================================================
  window.ST = {
    get state() { return S; }, set state(v) { S = v; },
    Data: D, Battle: BATTLE, Audio: AU, Map: MAP,
    startNewGame, enterGame, renderAll, saveGame, manualSave, loadGame, migrateSave, openSetup, showSetupStep, renderSetup,
    get setupSel() { return setupSel; }, get setupStep() { return setupStep; }, scenarioStats,
    openSortieModal, openRecruitModal, openEquipModal, openShopModal, openBuildModal, openMoveModal, confirmMove,
    doDevelop, doDraft, doBond, doDiplomacy, endTurn, checkEnding, aiPhase, assignAiGovernor, fixGovernor,
    calcIncome, calcMaxAp, spendAP, myCities, officersAt, officersOf, bondTierOf, prisonerChance, recruitChance,
    sortieAllocation, enemyDefensePlan, sortiePerChipsHTML, releasePrisoner, resumePendingPrisoners,
    openVictoryModal, openEventModal, cityMaxT, cityB, recruitLockLeft, bldCost,
    emptyGarrisonCities, undefendedCities, openGarrisonWarnModal, openInvasionReportModal,
    // v1.8 검증용 훅
    josa, josaTail, mapTipText, refreshMapTip, updateMapLegend, updateSetupScrollHint,
    sortieStayInfo, openSortieConfirmModal, confirmSortie, sortieCommanderIds, updateSortieDynamic,
    AI_PRESSURE, aiInvasionCap, aiCanInvadePlayer, aiPressureState,
    get mapTipTextNow() { return $('#map-tip') ? $('#map-tip').textContent : ''; },
    // v1.14 검증용 훅
    neighborCatOf, neighborChipsHTML, onNeighborChip, selectCityFromChip, onMapSelect, onMapBackground, deselectCity, cityEmptyHTML, victoryGrade,
    get isSortieModal() { const m = $('#modal'); return !!(m && m.classList.contains('sortie-modal') && isModalOpen()); },
    effectiveStay, applyPostCaptureGarrison,
    garrisonPlan, garrisonAlloc, garrisonListHTML, openOfficerModal, officerStatsOf, officerEquipList,
    processDefenseQueue, openDefensePromptModal, autoDefenseResolve, autoDefenseApply, applyDefenseOutcome, startDefenseBattle, openDefenseResultModal,
    get defensePromptId() { return defensePromptId; },
    getLastInvasionReport: () => lastInvasionReport,
    mapCityPos: (id) => MAP.cityClientPos(id),
    squadPos: (id) => BATTLE.squadClientPos(id),
    isModalOpen, closeModal, toast,
    AP_FORMULA_TXT, calcMaxApN,
    openApPop, closeApPop, isApPopOpen: () => { const p = $('#ap-pop'); return !!p && !p.hidden; },
    eventLog: () => (S && S.flags && S.flags.eventLog) || [],
    get pendingBattle() { return pendingBattle; },
    get sortieDraft() { return sortieDraft; },
    get moveDraft() { return moveDraft; },
    get modalTitle() { return $('#modal-title') ? $('#modal-title').textContent : ''; },
    // v1.6: 엔딩·포로·공훈 검증용 훅
    isGameEnded, blockEndedAction, openEndingCinematic, closeEndingCinematic, playEndingAct, showEndingAct, showEndingFinal, buildUnifiedInfo,
    get endingAct() { return endingAct; }, get endingFinal() { return endingFinal; }, get endingOpen() { const l = $('#ending-layer'); return !!l && !l.hidden; },
    prisonerRecruitInfo, loyaltyOf, meritOf, addMerit, nearestRetreatCity,
    _finishTurn: finishTurn, applyFx, AP_EMPTY_MSG
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
