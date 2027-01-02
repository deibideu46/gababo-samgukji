/* ============================================================
   가바보영걸삼국 — UI (v2.0)
   타이틀 · 시나리오7/세력선택 · 오프닝/엔딩 시네마틱 · 중국지도(계절)
   마을(주민 애니메이션) · 상점(장수별 도구 슬롯) · 승급/전환 · 주점 · 출진 선택
   ============================================================ */
(function (root) {
  'use strict';
  const YG = root.YG, C = YG.Core, $ = C.$, $$ = C.$$, OFF = YG.OFF, ITEMS = YG.ITEMS;
  const UI = YG.UI = {};
  const esc = C.esc, comma = C.comma;
  // v4.7 — 월드맵 논리 캔버스(1620×1632): 도시 좌표(x%,y%)는 그대로, 캔버스만 1.5배로 넓혀 간격 확보
  const W_MAP = (YG.MAP_CANVAS && YG.MAP_CANVAS.w) || 1620, H_MAP = (YG.MAP_CANVAS && YG.MAP_CANVAS.h) || 1632;

  function bgmForScreen(name) {
    if (!YG.BGM) return;
    if (name === 'battle' || name === 'opening' || name === 'ending') return; // 전투·시네마틱이 직접 제어
    const st = C.state();
    const month = st ? st.month : 1;
    if (name === 'town') YG.BGM.play('town');
    else YG.BGM.play(YG.BGM.trackForSeason(month));
  }

  // ---------- 공통: 화면·모달·토스트 ----------
  let curScreen = 'title';
  UI.showScreen = function (name) {
    // v4.9 — 화면이 바뀌면(전투 종료·맵 복귀·다음 전투 진입 포함) 이전 화면의 토스트를 즉시 초기화
    if (name !== curScreen) { try { UI.hideToast(); } catch (e) { } }
    curScreen = name;
    if (name === 'map') { mapNeedCenter = true; mapResetZoom = true; mapSelId = null; }   // v4.7 — 지도 화면에 들어오면 기본 배율로 내 수도에 자동 포커스
    $$('.screen').forEach(function (s) { s.classList.toggle('active', s.id === 'screen-' + name); });
    document.body.dataset.screen = name;
    window.scrollTo(0, 0);
    bgmForScreen(name);
    if (name !== 'town' && UI.stopTownAnim) UI.stopTownAnim();
  };
  UI.currentScreen = function () { return curScreen; };

  let toastTimer = null, toastQueue = [];
  UI._toastCtx = null;
  // v4.9 — 토스트 즉시 초기화: 표시 중인 토스트·예약 타이머·대기 큐를 모두 비운다(전투 종료·화면 전환 시)
  UI.hideToast = function () {
    const t = $('#toast'); if (t) t.classList.remove('on');
    if (toastTimer) { clearTimeout(toastTimer); toastTimer = null; }
    if (toastQueue.length) toastQueue.length = 0;
    UI._toastCtx = null;
  };
  UI.toastQueue = function () { return toastQueue.slice(); };
  // v4.10 — 세로 타이틀에서 뜨는 토스트(방향 전환 직후 '⤢ 세로 화면' 등)가 버전 문구(.title-ver)를 가리지 않게 안전 여백으로 배치
  //   기본: 하단 안전 영역(bottom 8px + safe-area) → 버전 문구와 겹치면 바로 위 → 자리조차 없으면 화면 맨 위
  function placeToast(t) {
    t.style.top = ''; t.style.bottom = '';
    if (curScreen !== 'title') return;
    if (document.documentElement.getAttribute('data-orient') !== 'portrait') return;
    const ver = document.querySelector('#screen-title .title-ver'); if (!ver) return;
    const H = root.innerHeight || document.documentElement.clientHeight || 0;
    const h = t.offsetHeight || 36;
    const vr = ver.getBoundingClientRect();
    const cs = root.getComputedStyle ? root.getComputedStyle(t) : null;
    const bottomPx = cs ? (parseFloat(cs.bottom) || 0) : 8;
    const finalTop = H - bottomPx - h, finalBottom = H - bottomPx;
    const overlaps = finalTop < vr.bottom - 0.5 && finalBottom > vr.top + 0.5;
    if (!overlaps) return;                 // 하단 안전 영역(버전 문구 아래)에 그대로
    const aboveTop = Math.round(vr.top - 8 - h);
    t.style.bottom = 'auto';
    t.style.top = (aboveTop >= 4 ? aboveTop : 4) + 'px';
  }
  UI.placeToast = placeToast;
  UI.toast = function (msg) {
    const t = $('#toast'); if (!t) return;
    t.innerHTML = C.josaFix(msg); t.classList.add('on');
    // v4.8 — 토스트가 어느 전투 상태(턴·페이즈·자동전투)에서 떴는지 기록 — 상태가 바뀌면 자동으로 숨긴다
    UI._toastCtx = (typeof YG.Battle !== 'undefined' && YG.Battle.toastCtx) ? YG.Battle.toastCtx() : null;
    try { placeToast(t); } catch (e) { }
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('on'); }, 2600);
  };
  C.toast = UI.toast;

  let modalOnClose = null;
  UI.modal = function (html, opts) {
    opts = opts || {};
    // v3.9 — 다른 모달이 앞 모달을 대신 열면(같은 onClose를 쓰는 상점 플로우 전환 제외) 앞 모달의 onClose를 실행해 정리한다
    if (modalOnClose && modalOnClose !== opts.onClose) { const prev = modalOnClose; modalOnClose = null; try { prev(); } catch (e) { } }
    modalOnClose = typeof opts.onClose === 'function' ? opts.onClose : null;
    UI._pager = null;
    const frame = $('#modal-frame'); frame.className = 'modal-frame' + (opts.cls ? ' ' + opts.cls : '');
    const body = $('#modal-body'); body.innerHTML = C.josaFix(html); body.scrollTop = 0;
    body.onclick = null;
    const ov = $('#ov-modal'); ov.classList.add('on');
    ov.onclick = function (ev) { if (ev.target === ov && opts.dismiss !== false) UI.closeModal(); };
    // v3.5 — 어떤 모달이든 [data-close] 버튼(알겠습니다·닫기·취소)은 항상 닫힌다 (게임 방법 창이 안 닫히던 버그 수정)
    body.onclick = function (ev) { const cl = ev.target.closest ? ev.target.closest('[data-close]') : null; if (cl) UI.closeModal(); };
    return body;
  };
  UI.closeModal = function () {
    const cb = modalOnClose; modalOnClose = null;
    UI._pager = null;
    $('#ov-modal').classList.remove('on'); const b = $('#modal-body'); if (b) b.onclick = null;
    if (cb) { try { cb(); } catch (e) { } }
  };
  UI.bindModal = function (fn) {
    const body = $('#modal-body');
    body.onclick = function (ev) {
      const cl = ev.target.closest ? ev.target.closest('[data-close]') : null;
      if (cl) { UI.closeModal(); return; }
      fn(ev);
    };
  };
  UI.confirm = function (html, onYes, yesLabel) {
    UI.modal('<div class="confirm">' + html + '</div><div class="m-btns"><button class="btn gold" data-yes="1">' + (yesLabel || '확인') + '</button><button class="btn" data-close="1">취소</button></div>');
    UI.bindModal(function (ev) {
      const y = ev.target.closest('[data-yes]'); if (y) { UI.closeModal(); onYes(); }
    });
  };
  function kv(k, v) { return '<div class="kv"><span>' + k + '</span><b>' + v + '</b></div>'; }
  function bar(pct, cls) { return '<div class="bar ' + (cls || '') + '"><i style="width:' + Math.max(0, Math.min(100, pct)) + '%"></i></div>'; }
  // ============================================================
  //  v4.4 — 가로/세로 전환 · 페이지네이션(무스크롤) · 공통 UI 도구
  // ============================================================
  const ORIENT_KEY = 'yg_orient_v2';
  let orientMode = null;
  function autoOrient() { return (root.innerWidth > root.innerHeight) ? 'landscape' : 'portrait'; }
  function storedOrient() { try { const v = root.localStorage.getItem(ORIENT_KEY); return (v === 'portrait' || v === 'landscape') ? v : null; } catch (e) { return null; } }
  function syncOrientButtons() {
    const land = orientMode === 'landscape';
    $$('[data-orient-btn]').forEach(function (b) {
      b.textContent = land ? '⤢ 세로' : '⤢ 가로';
      b.setAttribute('aria-label', land ? '세로 화면으로 전환' : '가로 화면으로 전환');
      b.title = land ? '세로 화면으로 전환 (화면 회전)' : '가로 화면으로 전환 (화면 회전)';
    });
  }
  UI.orient = function () { return orientMode || autoOrient(); };
  function applyOrient(mode) {
    orientMode = mode;
    document.documentElement.setAttribute('data-orient', mode);
    syncOrientButtons();
  }
  UI.setOrient = function (mode, persist) {
    if (mode !== 'portrait' && mode !== 'landscape') return;
    applyOrient(mode);
    if (persist !== false) { try { root.localStorage.setItem(ORIENT_KEY, mode); } catch (e) { } }
    // 실제 기기(안드로이드 크롬·PWA)에서는 화면 회전도 시도 — 웹뷰/데스크톱에서 차단돼도 앱 레이아웃은 이미 전환됨
    try { if (persist !== false && root.screen && root.screen.orientation && root.screen.orientation.lock) { const pr = root.screen.orientation.lock(mode); if (pr && pr.catch) pr.catch(function () { }); } } catch (e) { }
    requestAnimationFrame(function () {
      UI.reflow();
      if (UI._repaginate) { try { UI._repaginate(); } catch (e) { } }
      if (curScreen === 'map') { try { fitMap({ reset: true }); } catch (e) { } }
      if (curScreen === 'scenario') { try { if (chosenScenario) chooseScenario(chosenScenario.id); else renderScenarios(); } catch (e) { } }
    });
  };
  UI.reflow = function () {
    if (curScreen === 'map') { try { fitMap(); } catch (e) { } }
    if (curScreen === 'town') { try { fitTownLayer(); } catch (e) { } }
    if (curScreen === 'battle' && YG.Battle && YG.Battle.refit) { try { YG.Battle.refit(); } catch (e) { } }
  };
  UI.toggleOrient = function () {
    const next = UI.orient() === 'portrait' ? 'landscape' : 'portrait';
    UI.setOrient(next, true);
    UI.toast(next === 'landscape' ? '⤢ 가로 화면' : '⤢ 세로 화면');
  };
  function initOrient() {
    applyOrient(storedOrient() || autoOrient());
    if (!document._orientDeleg) {
      document._orientDeleg = 1;
      document.addEventListener('click', function (ev) {
        const b = ev.target.closest ? ev.target.closest('[data-orient-btn]') : null;
        if (b) { ev.preventDefault(); UI.toggleOrient(); }
      });
    }
    let rszTimer = null;
    root.addEventListener('resize', function () {
      const saved = storedOrient();
      if (!saved) {
        const a = autoOrient();
        if (a !== orientMode) {
          applyOrient(a);
          requestAnimationFrame(function () { UI.reflow(); if (UI._repaginate) { try { UI._repaginate(); } catch (e) { } } });
        }
      }
      if (rszTimer) clearTimeout(rszTimer);
      rszTimer = setTimeout(function () { if (UI._repaginate) { try { UI._repaginate(); } catch (e) { } } }, 120);
    });
  }

  // ---------- 페이지네이션: 목록을 '행' 단위로 재어 한 화면에 들어오는 만큼만 보여준다 ----------
  function makePager(listEl, viewEl, opts) {
    opts = opts || {};
    const st = { page: 0, pages: [[]], list: listEl, view: viewEl };
    function measure() {
      const kids = Array.prototype.slice.call(listEl.children);
      kids.forEach(function (k) { k.style.display = ''; });
      void listEl.offsetHeight;
      if (!kids.length) { st.pages = [[]]; return kids; }
      const avail = (viewEl.clientHeight || 400) - 1;
      const listTop = listEl.getBoundingClientRect().top;
      const rows = []; let curTop = null, curRow = null;
      kids.forEach(function (k) {
        const r = k.getBoundingClientRect();
        const top = Math.round(r.top - listTop);
        if (curTop === null || Math.abs(top - curTop) > 4) { curRow = { top: top, bottom: 0, items: [] }; rows.push(curRow); curTop = top; }
        curRow.items.push(k);
        curRow.bottom = Math.max(curRow.bottom, r.bottom - listTop);
      });
      const pages = []; let page = [], pTop = rows[0].top;
      rows.forEach(function (r) {
        if (page.length && (r.bottom - pTop) > avail + 1) { pages.push(page); page = []; pTop = r.top; }
        page = page.concat(r.items);
      });
      if (page.length) pages.push(page);
      st.pages = pages.length ? pages : [[]];
      return kids;
    }
    function render() {
      const kids = measure();
      if (opts.page != null) { st.page = opts.page; opts.page = null; }
      if (st.page >= st.pages.length) st.page = st.pages.length - 1;
      if (st.page < 0) st.page = 0;
      const set = st.pages[st.page] || [];
      kids.forEach(function (k) { k.style.display = (set.indexOf(k) >= 0) ? '' : 'none'; });
      if (opts.infoEl) opts.infoEl.textContent = (st.page + 1) + ' / ' + st.pages.length;
      if (opts.prevEl) opts.prevEl.disabled = st.page <= 0;
      if (opts.nextEl) opts.nextEl.disabled = st.page >= st.pages.length - 1;
      if (opts.navEl) opts.navEl.style.display = st.pages.length > 1 ? '' : 'none';
      if (opts.onRender) opts.onRender(st);
    }
    st.render = render; st.step = function (d) { st.page += d; render(); };
    return st;
  }
  UI.makePager = makePager;
  const PG_NAV = '<div class="pg-nav"><button class="pg-btn" data-pg="prev" aria-label="이전 페이지">◀</button><span class="pg-info">1 / 1</span><button class="pg-btn" data-pg="next" aria-label="다음 페이지">▶</button></div>';
  // 페이지형 모달: 고정 머리(제목·탭) + 페이지 목록 + 고정 발(페이지 넘김·버튼)
  function openPaged(opts) {
    const body = UI.modal('<div class="pg-root">' +
      '<div class="pg-head">' + (opts.head || '') + '</div>' +
      (opts.tabs || '') +
      '<div class="pg-view' + (opts.viewCls ? ' ' + opts.viewCls : '') + '"><div class="pg-list ' + (opts.listClass || '') + '">' + opts.items.join('') + '</div></div>' +
      '<div class="pg-foot">' + PG_NAV + (opts.foot || '') + '</div></div>',
      { cls: 'fill paged ' + (opts.cls || ''), onClose: opts.onClose, dismiss: opts.dismiss });
    const rootEl = body.querySelector('.pg-root');
    const pager = makePager(rootEl.querySelector('.pg-list'), rootEl.querySelector('.pg-view'), {
      infoEl: rootEl.querySelector('.pg-info'), prevEl: rootEl.querySelector('[data-pg="prev"]'), nextEl: rootEl.querySelector('[data-pg="next"]'), navEl: rootEl.querySelector('.pg-nav')
    });
    rootEl._pagerRef = pager;   // v4.5 — 페이지 넘김 클릭을 소유 컨테이너별로 찾기 위한 참조
    UI._pager = pager;
    if (opts.page) pager.page = opts.page;
    pager.render();
    return { body: body, root: rootEl, pager: pager };
  }
  UI.openPaged = openPaged;
  // v4.5 — 페이지 넘김(◀ ▶)은 모달(#modal-frame)뿐 아니라 시나리오·군주 선택(#sc-grid·#fac-grid)에도 있다.
  //   기존에는 #modal-frame에만 위임 리스너가 붙어 있어 세로 모드 시나리오/군주 목록의 ▶ 클릭이 먹지 않았다.
  //   문서 단위 위임으로 모든 페이저(.pg-root·#sc-grid·#fac-grid)를 한 곳에서 처리한다.
  function bindPagerDelegation() {
    if (document._pgBound) return;
    document._pgBound = 1;
    document.addEventListener('click', function (ev) {
      const pg = ev.target.closest ? ev.target.closest('[data-pg]') : null;
      if (!pg || pg.disabled) return;
      const host = pg.closest('.pg-root, #sc-grid, #fac-grid');
      const p = host && host._pagerRef;
      if (!p) return;
      ev.preventDefault(); ev.stopPropagation();
      p.step(pg.dataset.pg === 'next' ? 1 : -1);
    }, true);
  }
  // v4.5 — 화면 방향·크기 변경 시 현재 보이는 페이저를 다시 잽는다(기존에는 미정의 함수라 호출되지 않았다)
  UI._repaginate = function () {
    try {
      const ov = $('#ov-modal');
      if (ov && ov.classList.contains('on')) {
        const rootEl = document.querySelector('#modal-frame .pg-root');
        if (rootEl && rootEl._pagerRef) { rootEl._pagerRef.render(); return; }
      }
      if (curScreen === 'scenario') {
        const g = chosenScenario ? $('#fac-grid') : $('#sc-grid');
        if (g && g._pagerRef) g._pagerRef.render();
      }
    } catch (e) { }
  };

  // ---------- 타이틀 ----------
  function renderTitle() {
    const has = C.hasSave();
    const b = $('#btn-continue'); b.disabled = !has; b.classList.toggle('dim', !has);
    const info = $('#title-saveinfo');
    if (has) {
      const raw = C.saveInfo();
      try {
        const sc = YG.scenarioById[raw.scenarioId];
        const fn = sc ? C.scenarioFactionName(sc, raw.playerFaction) : '';
        const slot = C.latestSlot ? C.latestSlot() : 'manual';
        info.textContent = (slot === 'auto' ? '자동 저장 · ' : '저장된 기록 · ') + (sc ? sc.name : '') + ' ' + raw.year + '년 ' + raw.month + '월 · ' + fn;
      } catch (e) { info.textContent = ''; }
    } else info.textContent = '저장된 기록이 없습니다';
    syncSoundButtons();
  }

  // ---------- 오프닝 · 엔딩 시네마틱 ----------
  let cineTimers = [], cineState = null;
  function clearCineTimers() { cineTimers.forEach(function (t) { clearTimeout(t); }); cineTimers = []; }
  function cineWait(ms) { return new Promise(function (resolve) { const id = setTimeout(resolve, ms); cineTimers.push(id); cineState && cineState.waiters.push(resolve); }); }
  function skipCine() {
    if (!cineState) return;
    clearCineTimers();
    const st = cineState; cineState = null;
    st.waiters.forEach(function (r) { try { r(); } catch (e) { } });
    st.resolveSkip();
  }
  function hideCine() { const ov = $('#ov-cine'); if (ov) ov.classList.remove('on'); }
  UI.playOpening = function (onDone) {
    playCine('opening', function () { if (onDone) onDone(); });
  };
  async function playCine(mode, onDone) {
    const data = mode === 'opening' ? YG.OPENING : YG.ENDING;
    const ov = $('#ov-cine'); if (!ov) { if (onDone) onDone(); return; }
    let skipped = false;
    cineState = { waiters: [], resolveSkip: function () { skipped = true; } };
    const skipHandler = function () { skipCine(); };
    $('#cine-skip').onclick = skipHandler;
    ov.classList.add('on');
    ov.dataset.mode = mode;
    if (YG.BGM) YG.BGM.play(mode === 'opening' ? 'opening' : 'ending');
    const bg = $('#cine-bg'), tag = $('#cine-tag'), head = $('#cine-head'), p = $('#cine-p'), titleEl = $('#cine-title'), step = $('#cine-step');
    titleEl.className = 'cine-title'; titleEl.textContent = '';
    const cuts = data.cuts;
    for (let i = 0; i < cuts.length && !skipped; i++) {
      const c = cuts[i];
      bg.className = 'cine-bg kb ' + (c.cls || 'kb-1');
      bg.style.backgroundImage = 'url(' + c.img + ')';
      tag.textContent = c.tag || (mode === 'ending' ? '終章 ' + (i + 1) : '제 ' + (i + 1) + '막');
      head.textContent = c.head || '';
      p.innerHTML = C.esc(c.text || '').replace(/\n/g, '<br>');
      const box = $('.cine-text'); box.classList.remove('show'); void box.offsetWidth; box.classList.add('show');
      step.textContent = (i + 1) + ' / ' + cuts.length;
      if (i === 0) { bg.classList.add('from-black'); }
      await cineWait(3900);
    }
    if (!skipped && mode === 'opening') {
      titleEl.textContent = data.title; titleEl.classList.add('show');
      await cineWait(2000);
    }
    clearCineTimers(); cineState = null; hideCine();
    $('#cine-skip').onclick = null;
    if (mode === 'ending') { showCredits(); }
    if (onDone) onDone();
  }
  function showCredits() {
    const ov = $('#ov-credits'); if (!ov) return;
    const lines = C.creditsLines();
    const roll = $('#credits-roll');
    roll.innerHTML = lines.map(function (l) {
      if (!l) return '<div class="cr-gap"></div>';
      if (l === '가바보영걸삼국') return '<div class="cr-title">' + esc(l) + '</div>';
      if (l.indexOf('—') === 0) return '<div class="cr-head">' + esc(l) + '</div>';
      if (l === 'END') return '<div class="cr-end">— END —</div>';
      return '<div class="cr-line">' + esc(l) + '</div>';
    }).join('');
    roll.style.animationDuration = Math.max(26, lines.length * 1.25) + 's';
    roll.className = 'credits-roll';
    ov.classList.add('on');
    if (YG.BGM) YG.BGM.play('ending');
    // 롤 끝나면 자동으로 다시 위로 (반복 없음 — 버튼으로 나가기)
  }
  UI.showCredits = showCredits;
  UI.playEnding = function () {
    if (!C.state()) { /* 통계 없이도 재생 가능 */ }
    if (C.state()) C.state().flags.endingSeen = true;
    playCine('ending', null);
  };
  function closeCredits(goTitle) {
    const ov = $('#ov-credits'); if (ov) ov.classList.remove('on');
    if (goTitle) { if (C.autosave && C.state()) C.autosave(); UI.showScreen('title'); renderTitle(); }   // v4.5 — 타이틀 복귀 직전 자동 저장
    else { UI.showScreen('map'); renderMap(); }
  }

  // ---------- 시나리오 · 세력 선택 ----------
  let chosenScenario = null;
  function renderScenarios() {
    chosenScenario = null;
    $('#sc-title').textContent = '시나리오 선택 (7종)';
    $('#sc-step1').hidden = false; $('#sc-step2').hidden = true;
    $('#sc-back-sc').style.display = 'none';
    const cards = YG.SCENARIOS.map(function (sc) {
      const facs = {};
      YG.CASTLES.forEach(function (c) { const f = sc.owner[c.id]; (facs[f] = facs[f] || []).push(c.name); });
      const chips = Object.keys(facs).map(function (f) {
        const F = YG.FACTIONS[f], play = sc.playable.indexOf(f) >= 0;
        return '<span class="fac-chip' + (play ? ' play' : '') + '" style="--fc:' + F.color + '"><i></i>' + C.scenarioFactionName(sc, f).replace('군', '') + '</span>';
      }).join('');
      const sea = C.seasonOf(sc.month);
      return '<button class="sc-card" data-sc="' + sc.id + '">' +
        '<div class="sc-year"><b>' + sc.year + '</b><small>년 ' + sc.month + '월</small><span class="sc-sea sea-' + sea.id + '">' + sea.icon + '</span></div>' +
        '<div class="sc-info"><h3>' + sc.name + ' <small>' + sc.sub + '</small></h3>' +
        '<p>' + sc.desc + '</p><div class="sc-facs">' + chips + '</div></div>' +
        '<span class="sc-go">▶</span></button>';
    });
    $('#sc-grid').innerHTML = '<div class="pg-view"><div class="pg-list sc-list">' + cards.join('') + '</div></div><div class="pg-foot">' + PG_NAV + '</div>';
    const g = $('#sc-grid');
    const pager = makePager(g.querySelector('.pg-list'), g.querySelector('.pg-view'), {
      infoEl: g.querySelector('.pg-info'), prevEl: g.querySelector('[data-pg="prev"]'), nextEl: g.querySelector('[data-pg="next"]'), navEl: g.querySelector('.pg-nav')
    });
    g._pagerRef = pager;   // v4.5 — 문서 위임 클릭이 이 컨테이너의 페이저를 찾도록
    UI._pager = pager; pager.render();
  }
  function chooseScenario(id) {
    const sc = YG.scenarioById[id]; if (!sc) return;
    chosenScenario = sc;
    $('#sc-step1').hidden = true; $('#sc-step2').hidden = false;
    $('#sc-back-sc').style.display = '';
    $('#sc-title').textContent = '세력(군주) 선택';
    $('#sc-chosen').innerHTML = '<div class="sc-chosen-year"><b>' + sc.year + '</b><small>년 ' + sc.month + '월</small></div>' +
      '<div><h3>' + sc.name + ' <small>' + sc.sub + '</small></h3>' +
      '<div class="sc-meta">금화 ' + comma(sc.gold) + ' · 장비 ' + sc.gearTier + '등급 · <b>모든 장수 Lv.1</b> · <b>' + sc.playable.length + '세력 선택 가능</b> · 장수 ' + YG.OFFICER_IDS.length + '명 · <span class="sc-meta-desc">' + sc.desc + '</span></div></div>';
    const cards = sc.playable.map(function (fid) {
      const F = YG.FACTIONS[fid];
      const pcs = YG.CASTLES.filter(function (c) { return sc.owner[c.id] === fid; });
      const offs = YG.OFFICER_IDS.filter(function (id) { return C.scenarioFactionOf(sc, id) === fid; }).sort(function (a, b) { return (OFF[b].war + OFF[b].int) - (OFF[a].war + OFF[a].int); });
      const lordId = C.scenarioLord(sc, fid);
      const lord = lordId ? OFF[lordId] : (OFF[F.lord] || OFF[offs[0]]);
      const stars = pcs.length <= 1 ? 1 : pcs.length === 2 ? 2 : pcs.length <= 4 ? 3 : pcs.length <= 7 ? 4 : 5;
      return '<button class="fac-card" data-fac="' + fid + '" style="--fc:' + F.color + ';--fd:' + F.dark + '">' +
        '<div class="fc-head"><span class="fc-swatch"></span><b>' + C.scenarioFactionName(sc, fid) + '</b><span class="fc-lord">' + (lord ? lord.name : '-') + '</span></div>' +
        '<div class="fc-port">' + (lord ? YGArt.portraitSVG(lord.id, lord) : '') + '</div>' +
        '<div class="fc-castles">' + pcs.map(function (c) { return '<span class="fc-city size-' + YG.SIZES[c.size].rank + '">' + c.name + '</span>'; }).join('') + '</div>' +
        '<div class="fc-off"><span class="fc-lab">장수 ' + offs.length + '명</span>' + offs.slice(0, 5).map(function (id) { return OFF[id].name; }).join('·') + (offs.length > 5 ? ' 외' + (offs.length - 5) : '') + '</div>' +
        '<div class="fc-foot"><span class="fc-stars">' + '★'.repeat(stars) + '☆'.repeat(5 - stars) + '</span><span class="fc-go">선택 ▶</span></div>' +
        '</button>';
    });
    $('#fac-grid').innerHTML = '<div class="pg-view"><div class="pg-list fac-list">' + cards.join('') + '</div></div><div class="pg-foot">' + PG_NAV + '</div>';
    // v4.13 — 세력 카드 초상화 크롭: 아틀라스 SVG도 얼굴 위(상단) 기준으로 잘라 상·하단 잘림 해소
    Array.prototype.forEach.call($('#fac-grid').querySelectorAll('.fc-port svg'), function (sv) { try { sv.setAttribute('preserveAspectRatio', 'xMidYMin slice'); } catch (e) { } });
    const g = $('#fac-grid');
    const pager = makePager(g.querySelector('.pg-list'), g.querySelector('.pg-view'), {
      infoEl: g.querySelector('.pg-info'), prevEl: g.querySelector('[data-pg="prev"]'), nextEl: g.querySelector('[data-pg="next"]'), navEl: g.querySelector('.pg-nav')
    });
    g._pagerRef = pager;   // v4.5 — 문서 위임 클릭이 이 컨테이너의 페이저를 찾도록
    UI._pager = pager; pager.render();
  }
  function startGame(scId, fid) {
    C.newGame(scId, fid);
    if (C.autosave) C.autosave();   // v4.5 — 새 게임 시작 즉시 자동 저장(이어하기 활성화)
    const sc = C.scenario();
    UI.showScreen('map'); renderMap();
    UI.toast('「' + sc.name + '」 ' + C.factionName(fid) + ' — ' + sc.year + '년 ' + sc.month + '월(' + C.season().name + '), 천하에 깃발을 올린다!');
    C.sfx('drum');
  }

  // ---------- 중국지도 (42성 · 확대/축소/드래그/스크롤) ----------
  // v4.7 — 논리 캔버스 1620×1632(기존 1080×1088의 1.5배) + 기본 배율 확대로 도시 간 간격을 넓히고,
  //   손가락·마우스 드래그 패닝을 기본으로 삼는다. '전체' 보기에서는 점·대도시 이름만 남긴 간략 판도.
  const MAP_SQ = { imgW: W_MAP, imgH: H_MAP, coreX: 0, img: 'assets/map-bg.jpg' };
  const MAP_ZOOM_MAX = 2.6;
  let mapZoom = 0;            // CSS px / 논리 px. 0 = 미설정 → fitMap이 기본 배율로 시작
  let mapNeedCenter = true;   // true면 다음 fitMap에서 내 수도 성을 화면 정중앙에 맞춘다
  let mapResetZoom = false;   // true면 다음 fitMap에서 기본 배율로 되돌린다(지도 화면 진입 시)
  let mapSelId = null;        // 마지막으로 연 성(연결 도로 강조)
  let mapDragUntil = 0;       // 드래그 직후 발생하는 click 억제 시각
  function mapGeom() { return MAP_SQ; }
  function isPortraitOrient() { return (document.documentElement.getAttribute('data-orient') || 'portrait') === 'portrait'; }
  function mapAreaEl() { return $('#map-area'); }
  const MAP_FIT_PAD = 2;   // v4.8 — '전체' 보기 좌우·상하 여백을 8→2px로 타이트하게 줄여 지도를 최대한 크게
  // v4.9 — '전체' 보기 기준 영역 = 지도 이미지 전체가 아니라 42개 성이 차지하는 영역(+라벨 여백)
  //   세로 화면에서 정사각 지도를 폭에 맞추면 위아래에 블러 여백이 크게 남던 것을, 성 분포 영역에 맞춰 핏을 계산해 대폭 줄인다
  function mapContentBox() {
    let minX = 100, maxX = 0, minY = 100, maxY = 0;
    (YG.CASTLES || []).forEach(function (c) { if (c.x < minX) minX = c.x; if (c.x > maxX) maxX = c.x; if (c.y < minY) minY = c.y; if (c.y > maxY) maxY = c.y; });
    if (maxX <= minX || maxY <= minY) return { x0: 0, y0: 0, x1: MAP_SQ.imgW, y1: MAP_SQ.imgH };
    const padX = 4.8, padY = 3.4;   // 라벨(약 24px)·점(11px)이 잘리지 않을 논리 좌표 여백
    return {
      x0: Math.max(0, (minX - padX) / 100 * MAP_SQ.imgW), x1: Math.min(MAP_SQ.imgW, (maxX + padX) / 100 * MAP_SQ.imgW),
      y0: Math.max(0, (minY - padY) / 100 * MAP_SQ.imgH), y1: Math.min(MAP_SQ.imgH, (maxY + padY) / 100 * MAP_SQ.imgH)
    };
  }
  function mapFitScale() {
    const a = mapAreaEl(); if (!a) return 1;
    const w = a.clientWidth, h = a.clientHeight; if (!w || !h) return 1;
    const cb = mapContentBox();
    return Math.max(0.05, Math.min((w - MAP_FIT_PAD * 2) / (cb.x1 - cb.x0), (h - MAP_FIT_PAD * 2) / (cb.y1 - cb.y0)));
  }
  // 기본 배율 — 폰(세로·가로)에서는 논리 1px = 화면 1px(화면에 핵심 지역 8~14성), 큰 화면에서는 폭에 맞춰 1~1.6배
  function mapDefaultZoom() {
    const a = mapAreaEl(); if (!a) return 1;
    const w = a.clientWidth, h = a.clientHeight; if (!w || !h) return 1;
    if (isPortraitOrient() || w < 600 || h < 560) return 1;
    return Math.max(1, Math.min(1.6, w / 760));
  }
  function applyMapStage() {
    const a = mapAreaEl(), stage = $('#map-stage'); if (!a || !stage) return false;
    const w = a.clientWidth, h = a.clientHeight; if (!w || !h) return false;
    if (!mapZoom) mapZoom = mapDefaultZoom();
    const fit = mapFitScale();
    mapZoom = Math.max(fit, Math.min(MAP_ZOOM_MAX, mapZoom));
    const sw = Math.round(MAP_SQ.imgW * mapZoom), sh = Math.round(MAP_SQ.imgH * mapZoom);
    stage.style.width = sw + 'px'; stage.style.height = sh + 'px';
    const overview = mapZoom <= fit * 1.12 + 1e-6;
    if (overview) {
      // v4.9 — 전체 보기: stage가 영역보다 크면(성 영역을 꽉 채우느라 잘린 쪽) 스크롤로 중앙을 맞추고,
      //   작으면 성 영역 중앙이 보이는 영역 중앙에 오도록 left/top을 맞춘다
      const cb = mapContentBox(), ccx = (cb.x0 + cb.x1) / 2 * mapZoom, ccy = (cb.y0 + cb.y1) / 2 * mapZoom;
      stage.style.left = (sw <= w + 1) ? Math.max(0, Math.min(w - sw, Math.round(w / 2 - ccx))) + 'px' : '0px';
      stage.style.top = (sh <= h + 1) ? Math.max(0, Math.min(h - sh, Math.round(h / 2 - ccy))) + 'px' : '0px';
    } else {
      stage.style.left = (sw <= w + 1) ? Math.round((w - sw) / 2) + 'px' : '0px';
      stage.style.top = (sh <= h + 1) ? Math.round((h - sh) / 2) + 'px' : '0px';
    }
    a.classList.toggle('map-overview', overview);
    const zl = $('#map-zoom-label');
    if (zl) zl.textContent = overview ? '전체' : Math.round(mapZoom / mapDefaultZoom() * 100) + '%';
    const zin = $('#map-zoom-in'), zout = $('#map-zoom-out');
    if (zin) { const off = mapZoom >= MAP_ZOOM_MAX - 1e-6; zin.disabled = off; zin.classList.toggle('dim', off); }
    if (zout) { const off = mapZoom <= fit + 1e-6; zout.disabled = off; zout.classList.toggle('dim', off); }
    return overview;
  }
  function mapScrollToLogical(lx, ly) {
    const a = mapAreaEl(); if (!a) return;
    a.scrollLeft = Math.max(0, Math.min(a.scrollWidth - a.clientWidth, lx * mapZoom - a.clientWidth / 2));
    a.scrollTop = Math.max(0, Math.min(a.scrollHeight - a.clientHeight, ly * mapZoom - a.clientHeight / 2));
  }
  function focusMapCastle(cid) {
    const cd = cid && YG.castleById[cid]; if (!cd) return false;
    mapScrollToLogical(cd.x / 100 * MAP_SQ.imgW, cd.y / 100 * MAP_SQ.imgH);
    return true;
  }
  function focusPlayerCastle() {
    let cid = null;
    try { if (C.state()) cid = C.defaultCity(); } catch (e) { cid = null; }
    if (cid && focusMapCastle(cid)) return cid;
    mapScrollToLogical(MAP_SQ.imgW / 2, MAP_SQ.imgH / 2);
    return null;
  }
  // v4.7 — fitMap: 배율 적용 · 보던 지점 유지 · 내 수도 포커스 · 전체 보기 전환을 한 곳에서 처리
  function fitMap(opts) {
    opts = opts || {};
    const a = mapAreaEl(), stage = $('#map-stage'); if (!a || !stage) return;
    const w = a.clientWidth, h = a.clientHeight; if (!w || !h) return;
    const prevZ = mapZoom || mapDefaultZoom();
    const cx = (a.scrollLeft + w / 2) / prevZ, cy = (a.scrollTop + h / 2) / prevZ;
    if (mapResetZoom) { opts.reset = true; mapResetZoom = false; }
    if (opts.reset) mapZoom = mapDefaultZoom();
    else if (!mapZoom) mapZoom = mapDefaultZoom();
    applyMapStage();
    if (opts.overview) {
      // v4.9 — 전체 보기: 지도가 영역보다 크면(성 영역을 꽉 채우느라 잘린 쪽) 스크롤로 성 영역 중앙을 보여준다
      const cb = mapContentBox();
      const sx = Math.round((cb.x0 + cb.x1) / 2 * mapZoom - w / 2), sy = Math.round((cb.y0 + cb.y1) / 2 * mapZoom - h / 2);
      a.scrollLeft = Math.max(0, Math.min(a.scrollWidth - w, sx));
      a.scrollTop = Math.max(0, Math.min(a.scrollHeight - h, sy));
    }
    else if (mapNeedCenter || opts.reset) { mapNeedCenter = false; focusPlayerCastle(); }
    else if (opts.keepCenter) mapScrollToLogical(cx, cy);
    scheduleMapLabels();
  }
  function setMapZoom(z, anchor) {
    const a = mapAreaEl(); if (!a) return;
    const w = a.clientWidth, h = a.clientHeight; if (!w || !h) return;
    const oldZ = mapZoom || mapDefaultZoom();
    const ax = anchor ? anchor.x : w / 2, ay = anchor ? anchor.y : h / 2;
    const lx = (a.scrollLeft + ax) / oldZ, ly = (a.scrollTop + ay) / oldZ;
    const fit = mapFitScale();
    mapZoom = Math.max(fit, Math.min(MAP_ZOOM_MAX, Math.round(z * 100) / 100));
    applyMapStage();
    a.scrollLeft = Math.max(0, Math.min(a.scrollWidth - w, lx * mapZoom - ax));
    a.scrollTop = Math.max(0, Math.min(a.scrollHeight - h, ly * mapZoom - ay));
    scheduleMapLabels();
  }
  // v4.7 — ＋/－: 전체 보기에서 ＋는 기본 배율로 복귀, 기본 배율에서 －를 반복하면 마지막에 fitScale(전체 보기)까지 내려간다
  UI.mapZoom = function (dir) {
    const a = mapAreaEl(); if (!a) return;
    const def = mapDefaultZoom(), fit = mapFitScale();
    const z = mapZoom || def;
    if (dir > 0) {
      if (a.classList.contains('map-overview')) { setMapZoom(def); return; }
      setMapZoom(z * 1.35);
    } else {
      if (a.classList.contains('map-overview')) return;
      const nz = z / 1.35;
      if (nz <= def * 0.55) { mapZoom = fit; fitMap({ overview: true }); return; }
      setMapZoom(nz);
    }
  };
  // 「전체」 — 42성 세력 판도를 한눈에. 이때는 map-overview 클래스로 점·대도시 이름만 남긴다
  UI.mapFit = function () { mapZoom = mapFitScale(); fitMap({ overview: true }); };
  // 「내 성」 — 내 수도(가장 큰 아군 성)로 카메라를 되돌린다. 전체 보기였다면 기본 배율로 복귀
  UI.mapHome = function () {
    const a = mapAreaEl(); if (!a) return;
    const def = mapDefaultZoom();
    if (a.classList.contains('map-overview') || !mapZoom || mapZoom < def - 1e-6) { mapZoom = def; applyMapStage(); }
    focusPlayerCastle();
    scheduleMapLabels();
  };
  window.addEventListener('resize', function () { if (curScreen === 'map') fitMap({ keepCenter: true }); });
  if (root.ResizeObserver) {
    const ro = new ResizeObserver(function () { if (curScreen === 'map') fitMap({ keepCenter: true }); });
    document.addEventListener('DOMContentLoaded', function () { const a = $('#map-area'); if (a) ro.observe(a); });
  }
  // v4.7 — 성을 열면 그 성과 이어진 도로만 진하게 강조(선택 성 표시)
  function highlightMapRoads() {
    const roads = $('#map-roads');
    if (roads) Array.prototype.forEach.call(roads.querySelectorAll('path'), function (p) {
      p.classList.toggle('on', !!mapSelId && (p.dataset.a === mapSelId || p.dataset.b === mapSelId));
    });
    const nodesEl = $('#map-nodes');
    if (nodesEl) Array.prototype.forEach.call(nodesEl.querySelectorAll('.node'), function (n) { n.classList.toggle('sel', n.dataset.castle === mapSelId); });
  }
  // v4.7 — 도시 이름표 겹침 해소: 이름표는 아이콘 아래 절대 배치(translateX(-50%))이고,
  //   우선순위(내 성 → 공격 가능 인접 적성 → 큰 성)대로 겹치지 않는 자리를 찾는다. 자리가 없으면 이름표를 숨긴다.
  let mapLabelRaf = 0;
  function scheduleMapLabels() { if (mapLabelRaf) return; mapLabelRaf = requestAnimationFrame(function () { mapLabelRaf = 0; layoutMapLabels(); }); }
  function layoutMapLabels() {
    const nodesEl = $('#map-nodes'), stage = $('#map-stage'), area = mapAreaEl(); if (!nodesEl || !stage) return 0;
    const nodes = Array.prototype.slice.call(nodesEl.querySelectorAll('.node')); if (!nodes.length) return 0;
    const sr = stage.getBoundingClientRect(); if (!sr.width) return 0;
    const overview = !!(area && area.classList.contains('map-overview'));
    const hit = function (a, b) { return a.l < b.r - 0.5 && a.r > b.l + 0.5 && a.t < b.b - 0.5 && a.b > b.t + 0.5; };
    const list = [];
    nodes.forEach(function (n, i) {
      const lb = n.querySelector('.node-lb'); if (!lb) return;
      n.classList.remove('lb-off');
      lb.style.transform = 'translateX(-50%)';
      list.push({ n: n, lb: lb, i: i });   // v4.9 — 전체 보기에서도 모든 성(소도시 포함) 이름표를 겹침 회피로 배치
    });
    list.forEach(function (it) {
      const q = it.lb.getBoundingClientRect();
      if (!q.width || !q.height) return;   // display:none
      it.box = { l: q.left - sr.left, t: q.top - sr.top, r: q.right - sr.left, b: q.bottom - sr.top };
    });
    const active = list.filter(function (it) { return !!it.box; });
    const priOf = function (n) { return n.dataset.pri != null && n.dataset.pri !== '' ? +n.dataset.pri : 30; };
    active.sort(function (a, b) { return (priOf(a.n) - priOf(b.n)) || (a.i - b.i); });
    // 장애물: 성 아이콘 · 주둔 숫자 배지(전체 보기는 점). 이름표가 이웃 성의 아이콘·배지를 가리면 어느 성인지 알 수 없다
    const obstacles = [];
    nodes.forEach(function (n) {
      const ic = n.querySelector('.node-ic'), g = n.querySelector('.node-garr'), dot = n.querySelector('.node-dot');
      if (overview) {
        if (dot) { const q = dot.getBoundingClientRect(); if (q.width) obstacles.push({ n: n, kind: 'dot', l: q.left - sr.left, t: q.top - sr.top, r: q.right - sr.left, b: q.bottom - sr.top }); }
      } else {
        if (ic) { const q = ic.getBoundingClientRect(); if (q.width) obstacles.push({ n: n, kind: 'ic', l: q.left - sr.left, t: q.top - sr.top, r: q.right - sr.left, b: q.bottom - sr.top }); }
        if (g) { const q = g.getBoundingClientRect(); if (q.width) obstacles.push({ n: n, kind: 'garr', l: q.left - sr.left, t: q.top - sr.top, r: q.right - sr.left, b: q.bottom - sr.top }); }
      }
    });
    const hitObs = function (bx, o, self) {
      let pad = o.kind === 'garr' ? 2 : 1;
      if (self && o.kind === 'ic') pad = -4;     // 자기 아이콘은 아래 4px까지는 붙어도 된다(기본 위치가 아이콘 아래 -3px)
      return bx.l < o.r + pad - 0.5 && bx.r > o.l - pad + 0.5 && bx.t < o.b + pad - 0.5 && bx.b > o.t - pad + 0.5;
    };
    const cands = overview
      ? [[0, 0], [0, -28], [20, 0], [-20, 0], [20, -28], [-20, -28], [0, 15], [0, -44], [25, 15], [-25, 15], [25, -44], [-25, -44], [37, 0], [-37, 0], [37, -28], [-37, -28], [0, 30], [0, -60], [0, 45], [0, -76], [48, 15], [-48, 15], [48, -44], [-48, -44], [60, -28], [-60, -28], [60, 0], [-60, 0], [0, -92], [0, 60]]
      : [[0, 0], [0, 14], [-16, 0], [16, 0], [-16, 14], [16, 14], [0, 28], [0, -14], [-32, 0], [32, 0], [-32, 14], [32, 14], [0, 42], [0, -28], [-48, 0], [48, 0], [-48, 14], [48, 14], [0, 56], [0, -42], [-64, 0], [64, 0], [-64, 14], [64, 14]];
    const placed = [];
    let collisions = 0, hidden = 0;
    // v4.9 — 전체 보기: 지도가 영역보다 커서 잘려 보이는 쪽까지 고려해 '지금 보이는 영역'(stage 좌표) 안에만 이름표를 둔다
    const visX0 = area ? area.scrollLeft : 0, visY0 = area ? area.scrollTop : 0;
    const visX1 = Math.min(sr.width, visX0 + (area ? area.clientWidth : sr.width));
    const visY1 = Math.min(sr.height, visY0 + (area ? area.clientHeight : sr.height));
    active.forEach(function (it) {
      let chosen = null;
      // v4.9 — 1차: 보이는 영역 안 + 겹침 없음, 2차(폴백): 겹침만 피해 일단 이름을 보여 준다
      for (let pass = 0; pass < 2 && !chosen; pass++) {
        for (let ci = 0; ci < cands.length; ci++) {
          const dx = cands[ci][0], dy = cands[ci][1];
          const bx = { l: it.box.l + dx, t: it.box.t + dy, r: it.box.r + dx, b: it.box.b + dy };
          if (pass === 0 && overview && (bx.l < visX0 + 1 || bx.t < visY0 + 1 || bx.r > visX1 - 1 || bx.b > visY1 - 1)) continue;
          if (placed.some(function (p) { return hit(bx, p); })) continue;
          if (obstacles.some(function (o) { return hitObs(bx, o, o.n === it.n); })) continue;
          chosen = cands[ci]; break;
        }
      }
      if (!chosen) {
        it.n.classList.add('lb-off');
        hidden++; collisions++;
        return;
      }
      it.lb.style.transform = (chosen[0] || chosen[1]) ? ('translate(calc(-50% + ' + chosen[0] + 'px), ' + chosen[1] + 'px)') : 'translateX(-50%)';
      placed.push({ l: it.box.l + chosen[0], t: it.box.t + chosen[1], r: it.box.r + chosen[0], b: it.box.b + chosen[1] });
    });
    UI._mapLabelHidden = hidden;
    UI._mapLabelCollisions = collisions;
    return collisions;
  }
  UI.layoutMapLabels = layoutMapLabels;

  function renderMap() {
    const S = C.state(); if (!S) return;
    const sea = C.season();
    $('#tb-date').textContent = S.year + '년 ' + S.month + '월 ' + sea.icon + sea.name;
    $('#tb-date').className = 'chip sea-' + sea.id;
    $('#tb-gold').textContent = '💰 ' + comma(S.gold);
    const tbc = $('#tb-castles'); if (tbc) tbc.textContent = '🏯 ' + C.playerCastles().length + '/' + YG.CASTLES.length;
    const tbo = $('#tb-officers'); if (tbo) tbo.textContent = '장수 ' + C.playerOfficers().length;
    const act = $('#tb-actions'); if (act) act.textContent = '⚡ ' + S.actions.left + '/' + S.actions.max;
    syncSoundButtons();
    const bmo = $('#btn-move-officer');
    if (bmo) {
      const canMove = S.actions.left > 0;
      bmo.disabled = !canMove; bmo.classList.toggle('dim', !canMove);
      bmo.setAttribute('aria-disabled', canMove ? 'false' : 'true');
      const sub = bmo.querySelector('.act-sub'); if (sub) sub.textContent = canMove ? '인접 성 재배치 · 행동 1' : '이번 달 행동 소진';
    }
    const rqc = $('#req-count'); if (rqc) { rqc.textContent = S.requests.length; rqc.style.display = S.requests.length ? '' : 'none'; }
    const scr = $('#screen-map'); if (scr) scr.dataset.season = sea.id;
    if (YG.BGM && curScreen === 'map') YG.BGM.play(YG.BGM.trackForSeason(S.month));
    renderMapContent();
    fitMap();
    // 적 침공 대기 중이면 수비 출진 안내 (렌더 후 한 번)
    if (S.pendingInvasion && curScreen === 'map' && !UI._inPrompt) {
      const ov = $('#ov-modal');
      if (!ov || !ov.classList.contains('on')) { UI._inPrompt = true; setTimeout(function () { UI._inPrompt = false; if (C.state() && C.state().pendingInvasion && curScreen === 'map') openDefensePrompt(); }, 350); }
    }
  }
  function renderMapContent() {
    const S = C.state(); if (!S) return;
    const g = mapGeom();
    const seen = {}; let roads = '';
    YG.CASTLES.forEach(function (c) {
      c.adj.forEach(function (a) {
        const k = [c.id, a].sort().join('-'); if (seen[k]) return; seen[k] = 1;
        const o = YG.castleById[a];
        const x1 = g.coreX + c.x / 100 * W_MAP, y1 = c.y / 100 * H_MAP, x2 = g.coreX + o.x / 100 * W_MAP, y2 = o.y / 100 * H_MAP;
        const mx = (x1 + x2) / 2 + (-(y2 - y1)) * 0.07, my = (y1 + y2) / 2 + ((x2 - x1)) * 0.07;
        const d = 'M' + x1.toFixed(1) + ',' + y1.toFixed(1) + ' Q' + mx.toFixed(1) + ',' + my.toFixed(1) + ' ' + x2.toFixed(1) + ',' + y2.toFixed(1);
        roads += '<path d="' + d + '" class="road-sh" data-a="' + c.id + '" data-b="' + a + '"/><path d="' + d + '" class="road" data-a="' + c.id + '" data-b="' + a + '"/>';
      });
    });
    const svgRoads = $('#map-roads');
    if (svgRoads) { svgRoads.setAttribute('viewBox', '0 0 ' + g.imgW + ' ' + g.imgH); svgRoads.innerHTML = roads; }
    const atkPri = {};
    C.playerCastles().forEach(function (mc) { mc.adj.forEach(function (aid) { if (S.castles[aid].owner !== S.playerFaction) atkPri[aid] = 1; }); });
    $('#map-nodes').innerHTML = YG.CASTLES.map(function (c) {
      const cs = S.castles[c.id], F = YG.FACTIONS[cs.owner], mine = cs.owner === S.playerFaction;
      const sz = YG.SIZES[c.size];
      const lx = c.x, ly = c.y;   // 좌표는 퍼센트 그대로 — 캔버스(1620×1632)가 넓어져 간격이 벌어졌다
      const garrIds = C.castleGarrison(c.id), gn = garrIds.length;
      // v4.5 — 라벨 겹침 해소 우선순위: 내 성(0) → 공격 가능한 인접 적성(10) → 그 외(20~), 같은 순위면 큰 성이 먼저
      const pri = mine ? 0 : ((atkPri[c.id] ? 10 : 20) + (5 - sz.rank));
      // v4.7 — 규모 사각 태그(대/중/중소/소) 제거(아이콘 크기로 구분) · '주둔 N' 알약 → 숫자 원형 배지
      return '<button class="node size-' + sz.rank + (mine ? ' mine' : '') + (mapSelId === c.id ? ' sel' : '') + '" data-castle="' + c.id + '" data-pri="' + pri + '" data-size="' + c.size + '" style="left:' + lx.toFixed(3) + '%;top:' + ly + '%;--fc:' + F.color + ';--fd:' + F.dark + '" aria-label="' + c.name + ' ' + c.size + ' 주둔 ' + gn + '명' + (gn ? ' ' + garrIds.map(function (x) { return OFF[x].name; }).join(' ') : '') + '">' +
        '<span class="node-glow"></span><span class="node-dot"></span><span class="node-ic">' + YGArt.castleSVG(F.color, { id: c.id, size: sz.rank }) + '</span>' +
        '<span class="node-lb"><b>' + c.name + '</b></span>' +
        '<span class="node-garr' + (gn ? '' : ' zero') + '" aria-hidden="true">' + gn + '</span></button>';
    }).join('');
    highlightMapRoads();
    scheduleMapLabels();
    const present = {}; YG.CASTLES.forEach(function (c) { present[S.castles[c.id].owner] = 1; });
    const myF = C.factionName(S.playerFaction);
    $('#map-legend').innerHTML = '<div class="lg-title">' + C.scenario().name + ' · <b>' + myF + '</b> · ' + C.scenario().year + '년 시작</div><div class="lg-items">' + Object.keys(present).sort(function (a, b) { return (b === S.playerFaction ? 1 : 0) - (a === S.playerFaction ? 1 : 0); }).map(function (f) {
      const cnt = YG.CASTLES.filter(function (c) { return S.castles[c.id].owner === f; }).length;
      return '<span class="lg-item' + (f === S.playerFaction ? ' me' : '') + '" style="--fc:' + YG.FACTIONS[f].color + '"><i></i>' + C.factionName(f).replace('군', '') + ' <b>' + cnt + '</b></span>';
    }).join('') + '</div>';
  }

  function openCastleInfo(id) {
    const S = C.state(), cs = S.castles[id], cd = YG.castleById[id], F = YG.FACTIONS[cs.owner];
    mapSelId = id; highlightMapRoads();   // v4.7 — 연 성의 연결 도로만 지도에서 진하게
    const mine = cs.owner === S.playerFaction;
    const garr = C.castleGarrison(id);
    const cmd = C.castleCommander(id);
    const adjTxt = cd.adj.map(function (a) { const o = YG.castleById[a], f = S.castles[a].owner; return o.name + '(' + C.factionName(f).replace('군', '') + ')'; }).join(' · ');
    const fromCastles = C.playerCastles().filter(function (mc) { return mc.adj.indexOf(id) >= 0; });
    const legId = YG.LEGEND_BY_CASTLE[id];
    const sz = YG.SIZES[cd.size];
    let btns = '';
    if (mine) btns += '<button class="btn gold" data-go="town">🏘️ 마을 입장</button><button class="btn blue" data-go="move">🔀 장수 이동</button>';
    else if (fromCastles.length) {
      fromCastles.forEach(function (mc) {
        const gn = C.playerGarrison(mc.id).length;
        btns += '<button class="btn red" data-go="attack" data-from="' + mc.id + '"' + (gn ? '' : ' disabled') + '>⚔️ ' + mc.name + ' 출진 <small>' + gn + '명</small></button>';
      });
    }
    btns += '<button class="btn" data-close="1">닫기</button>';
    const garrNames = garr.map(function (x) { return OFF[x].name + (x === cmd ? '★' : '') + ' Lv' + S.officers[x].lv; }).join(' · ');
    const garrTxt = garr.length ? garr.length + '명 · ' + garrNames : (mine ? '0명 — 장수 이동으로 배치' : '0명 (일반 수비대 자동)');
    const hintTxt = (!mine && fromCastles.length && fromCastles.every(function (mc) { return !C.playerGarrison(mc.id).length; })) ? '<div class="ci-note warn">인접 아군 성에 주둔 장수가 없다 — 「🔀 장수 이동」으로 먼저 배치하세요.</div>' : '';
    UI.modal('<div class="ci-head"><div class="ci-ic">' + YGArt.castleSVG(F.color, { id: id, size: sz.rank }) + '</div>' +
      '<div><h3>' + cd.name + ' <small>' + cd.han + '</small></h3><div class="ci-sub" style="color:' + F.light + '">' + C.factionName(cs.owner) + ' · <span class="size-tag size-' + sz.rank + '">' + cd.size + '</span></div></div>' +
      '<button class="btn sm ci-close" data-close="1">✕</button></div>' +
      '<div class="ci-grid">' +
      '<div class="kv"><span>개발도</span><b>' + cs.dev + ' / 100</b>' + bar(cs.dev, 'dev') + '</div>' +
      '<div class="kv"><span>상점</span><b>' + sz.rank + '등급 · 수입 ' + sz.income + '</b></div>' +
      '<div class="kv"><span>야전장</span><b>' + YG.V3.mapName(YG.V3.fieldMapForCastle(id)) + '</b><small>대장★ 격파 = 즉시 점령 · 본진 점령 → 공성 ' + YG.V3.mapName(YG.V3.siegeMapForCastle(id)) + '</small></div>' +
      '<div class="kv"><span>전설</span><b>' + (cs.dev >= 100 ? '「' + ITEMS[legId].name + '」 해금!' : '「' + ITEMS[legId].name + '」') + '</b>' + (cs.dev >= 100 ? '' : '<small>개발도 100 해금</small>') + '</div>' +
      '<div class="kv wide"><span>주둔 장수</span><b>' + garrTxt + '</b></div>' +
      '<div class="kv wide"><span>연결 도로</span><b>' + adjTxt + '</b></div>' +
      '</div>' + hintTxt + '<p class="ci-note">' + cd.note + '</p>' +
      '<p class="ci-note">출격·수비는 <b>주둔 장수만</b> · 이동 1회에 <b>행동 1</b>. 「🔀 장수 이동」은 인접 아군 성으로만.</p>' +
      '<div class="m-btns">' + btns + '</div>');
    UI.bindModal(function (ev) {
      const b = ev.target.closest('[data-go]'); if (!b || b.disabled) return;
      UI.closeModal();
      if (b.dataset.go === 'town') enterTown(id);
      else if (b.dataset.go === 'move') openOfficerMove(id);
      else if (b.dataset.go === 'attack') openDeploy({ kind: 'castle', castleId: id, fromCity: b.dataset.from });
    });
  }

  // ---------- 마을 (주민 애니메이션: 실제 포석 도로를 따라 걷는다) ----------
  let townCastle = null;
  // v4.12 — 마을 배경(1566×988) 실제 포석 도로 중심선 — 퍼센트 좌표 (x%, y%)
  //   town-bg.jpg의 도로 픽셀(모래빛 포석)을 마스크로 추출해 중심선을 다시 잡았다: 도로 가장자리까지 최소 20px(≈ 여유 14~70px) 확보 → 건물·지붕·화단을 절대 지나지 않는다.
  //   · main: 왼쪽 아래 → 중앙 교차로 → 오른쪽 위 궁궐 앞 광장
  //   · upper: 왼쪽 위(무기상점 앞) → 교차로   · left: 왼쪽 중단(주점 앞) → 대로 합류   · right: 교차로 → 오른쪽 아래
  const TOWN_ROADS = {
    main:  [[4.9,98.2],[9.4,91.1],[16.9,85.0],[21.8,80.9],[29.4,74.9],[37.2,68.8],[42.1,65.3],[47.3,60.7],[54.9,55.2],[60.3,49.1],[68.1,44.5],[73.2,40.5],[80.5,34.5],[88.1,26.5],[91.9,26.5],[95.8,28.7],[99.3,32.9]],
    upper: [[24.6,23.1],[26.6,26.3],[31.4,30.4],[36.1,34.4],[41.4,38.5],[46.4,42.5],[51.1,45.5],[56.8,48.4]],
    left:  [[25.6,53.8],[26.5,56.7],[31.4,60.7],[34.8,63.3],[40.9,65.8]],
    right: [[57.8,55.2],[63.3,60.7],[68.3,64.8],[73.5,68.8],[78.4,72.9],[82.7,76.9],[83.3,78.1]]
  };
  const TOWN_W = 1566, TOWN_H = 988;
  // 상인·백성·병사·아낙 등 9명 — 도로별 분산 배치·속도·출발점
  const VILLAGERS = [
    { road: 'main',  from: 0.04, dir:  1, speed: 60, look: 0, scale: 1.00 },
    { road: 'main',  from: 0.28, dir:  1, speed: 47, look: 1, scale: 0.94 },
    { road: 'main',  from: 0.52, dir: -1, speed: 66, look: 2, scale: 1.05 },
    { road: 'main',  from: 0.78, dir: -1, speed: 53, look: 3, scale: 0.96 },
    { road: 'upper', from: 0.10, dir:  1, speed: 42, look: 2, scale: 0.90 },
    { road: 'upper', from: 0.72, dir: -1, speed: 46, look: 1, scale: 0.98 },
    { road: 'left',  from: 0.42, dir:  1, speed: 44, look: 0, scale: 0.92 },
    { road: 'right', from: 0.16, dir:  1, speed: 51, look: 3, scale: 1.00 },
    { road: 'right', from: 0.74, dir: -1, speed: 43, look: 2, scale: 0.95 }
  ];
  const TOWN_ROAD_CACHE = {};
  function townRoad(key) {
    if (TOWN_ROAD_CACHE[key]) return TOWN_ROAD_CACHE[key];
    const pts = TOWN_ROADS[key]; let acc = 0; const arr = [];
    for (let i = 0; i < pts.length; i++) {
      const x = pts[i][0] / 100 * TOWN_W, y = pts[i][1] / 100 * TOWN_H;
      if (i) acc += Math.sqrt((x - arr[i - 1].x) * (x - arr[i - 1].x) + (y - arr[i - 1].y) * (y - arr[i - 1].y));
      arr.push({ x: x, y: y, s: acc });
    }
    return (TOWN_ROAD_CACHE[key] = { pts: arr, len: acc });
  }
  function townPos(road, s) {
    const p = road.pts; if (s <= 0) return p[0]; if (s >= road.len) return p[p.length - 1];
    let i = 1; while (i < p.length - 1 && p[i].s < s) i++;
    const a = p[i - 1], b = p[i]; const seg = (b.s - a.s) || 1; const t = (s - a.s) / seg;
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
  }
  var townRaf = null, townNpcs = [], townStageId = null;
  // 배경 그림이 object-fit:cover로 잘려도 주민 좌표가 그림과 정확히 겹치도록, 그림이 실제로 그려진 상자에 층을 맞춘다
  function fitTownLayer() {
    const stage = $('.town-stage'), layer = $('#town-villagers'); if (!stage || !layer) return;
    const sw = stage.clientWidth, sh = stage.clientHeight; if (!sw || !sh) return;
    const sc = Math.max(sw / TOWN_W, sh / TOWN_H);
    const dw = TOWN_W * sc, dh = TOWN_H * sc;
    layer.style.left = ((sw - dw) / 2).toFixed(1) + 'px';
    layer.style.top = ((sh - dh) / 2).toFixed(1) + 'px';
    layer.style.width = dw.toFixed(1) + 'px'; layer.style.height = dh.toFixed(1) + 'px';
    layer.style.right = 'auto'; layer.style.bottom = 'auto';
  }
  function placeNpc(n) {
    const p = townPos(n.road, n.s); n.x = p.x; n.y = p.y;
    n.el.style.left = (p.x / TOWN_W * 100).toFixed(2) + '%';
    n.el.style.top = (p.y / TOWN_H * 100).toFixed(2) + '%';
    n.el.style.zIndex = String(10 + Math.round(p.y / 8));
  }
  function stepNpc(n, dt) {
    if (n.wait > 0) {
      n.wait -= dt;
      if (n.wait <= 0) { n.dir = -n.dir; n.el.classList.toggle('flip', n.dir < 0); n.el.classList.remove('idle'); }
      return;
    }
    n.s += n.dir * n.cfg.speed * dt;
    if (n.s >= n.road.len) { n.s = n.road.len; n.wait = 0.5; n.el.classList.add('idle'); }
    else if (n.s <= 0) { n.s = 0; n.wait = 0.5; n.el.classList.add('idle'); }
    placeNpc(n);
  }
  function stopTownAnim() { if (townRaf) { cancelAnimationFrame(townRaf); townRaf = null; } townStageId = null; }
  function startTownAnim(force) {
    const layer = $('#town-villagers'); if (!layer) return;
    if (townRaf && !force && townStageId === townCastle) { fitTownLayer(); return; }
    stopTownAnim();
    townStageId = townCastle;
    townNpcs = VILLAGERS.map(function (v, i) {
      const road = townRoad(v.road);
      const el = document.createElement('span');
      el.className = 'vil' + (v.dir < 0 ? ' flip' : '');
      el.dataset.i = String(i); el.dataset.road = v.road; el.dataset.look = String(v.look);
      el.style.setProperty('--sc', String(v.scale));
      el.innerHTML = '<i class="vil-flip"><i class="vil-in">' + YGArt.villagerSVG(v.look, i) + '</i></i>';
      return { cfg: v, road: road, s: v.from * road.len, dir: v.dir, wait: 0, x: 0, y: 0, el: el };
    });
    layer.innerHTML = '';
    townNpcs.forEach(function (n) { layer.appendChild(n.el); placeNpc(n); });
    fitTownLayer();
    let last = (root.performance && performance.now) ? performance.now() : Date.now();
    function frame(now) {
      const dt = Math.min(0.06, Math.max(0, (now - last) / 1000)); last = now;
      for (let i = 0; i < townNpcs.length; i++) stepNpc(townNpcs[i], dt);
      townRaf = requestAnimationFrame(frame);
    }
    townRaf = requestAnimationFrame(frame);
  }
  UI.stopTownAnim = stopTownAnim;
  UI.startTownAnim = startTownAnim;
  UI.townNpc = function () {
    return townNpcs.map(function (n) { return { i: Number(n.el.dataset.i), road: n.cfg.road, x: Math.round(n.x * 10) / 10, y: Math.round(n.y * 10) / 10, dir: n.dir, wait: n.wait > 0 }; });
  };
  UI.townNpcHTML = function () { return townNpcs; };
  if (root.addEventListener) root.addEventListener('resize', function () { if (UI.currentScreen() === 'town') fitTownLayer(); });

  function enterTown(id) { townCastle = id; UI.showScreen('town'); startTownAnim(true); renderTown(); }
  function renderTown() {
    const S = C.state(), cd = YG.castleById[townCastle], cs = S.castles[townCastle];
    $('#town-name').textContent = cd.name + ' 마을';
    $('#town-dev').textContent = cs.dev;
    const lordId = C.lordOf(S.playerFaction), lord = OFF[lordId], rt = S.officers[lordId];
    $('#ts-port').innerHTML = YGArt.portraitSVG(lordId, lord);
    $('#ts-name').textContent = lord.name;
    $('#ts-gold').textContent = comma(S.gold);
    $('#ts-lv').textContent = rt ? rt.lv : 1;
    $('#ts-loc').textContent = cd.name + ' (' + cd.size + ')';
    $('#ts-dev').textContent = cs.dev + ' / 100';
    const tsAct = $('#ts-actions'); if (tsAct) tsAct.textContent = S.actions.left + ' / ' + S.actions.max;
    startTownAnim();
    const legId = YG.LEGEND_BY_CASTLE[townCastle], leg = ITEMS[legId];
    const sea = C.season();
    $('#town-msg').innerHTML = (cs.dev >= 100
      ? '⚜ 개발도 100 달성 — 전설 <b>「' + leg.name + '」</b> 무기상점 해금!'
      : '시설을 눌러 이용 · 개발도 ' + cs.dev + '/100 → 100 시 「' + leg.name + '」 해금') +
      ' <span class="town-act-note">행동 ' + S.actions.left + '/' + S.actions.max + ' · 입장만으로는 차감 없음 · 상점은 한 번 방문에 1회만</span>' +
      ' <span class="town-sea sea-' + sea.id + '">' + sea.icon + ' ' + S.year + '.' + S.month + '</span>';
    $('#town-devbar').style.width = cs.dev + '%';
  }

  // ---------- 상점 (v3.9: 구입창을 닫기 전까지 몇 명·몇 개를 사도 행동 1회만 소모) ----------
  function shopSessionNow() { return C.shopSessionActive() ? C.shopSession : null; }
  function endShopSession() {
    const r = C.endShopSession();
    if (r && r.bought && r.count > 0) UI.toast('상점 구매 완료 — ' + r.count + '건 구매 · 행동 ' + r.charged + '회 소모');
    renderTown();
  }
  function actionNote(r) { return (r && r.charged) ? '행동 -1 · 이제 이 상점을 나가기 전까지 계속 사도 추가 턴 소모 없음' : '추가 구매 — 행동 소모 없음'; }
  function shopBannerHTML(S, sess) {
    if (!sess) return '';
    if (sess.bought) return '<p class="shop-sess free">✅ 이번 방문 ' + sess.count + '건 구매 · 행동 1회 소모 — 추가 구매는 0!</p>';
    if (S.actions.left <= 0) return '<p class="shop-sess warn">⛔ 행동 소진 — 다음 달에 구매 가능 (안 사고 나가면 0)</p>';
    return '<p class="shop-sess">💡 이번 방문 첫 구매만 <b>행동 1</b> — 몇 개를 사도 1회, 안 사고 나가면 <b>0회</b></p>';
  }
  function shopTag(it) {
    if (it.legendOf) return '<span class="sr-tag leg">전설</span>';
    if (it.cat === 'convert') return '<span class="sr-tag conv">전환</span>';
    if (it.cat === 'promo') return '<span class="sr-tag grade g' + it.grade + '">' + (it.grade === 3 ? '3차 승급' : '2차 승급') + '</span>';
    if (it.cat === 'use') return '<span class="sr-tag use">' + (it.useIn === 'battle' ? '전투 도구' : '도구') + '</span>';
    return '';
  }
  function shopRow(id, castleId) {
    const S = C.state(), it = ITEMS[id];
    const sess = shopSessionNow();
    const can = S.gold >= it.price && ((sess && sess.bought) || S.actions.left > 0);
    const stat = (it.cat !== 'use' && it.cat !== 'convert' && it.cat !== 'promo' && YG.ITEM_STAT_KEYS.some(function (k) { return it[k]; }) ? ' · ' + C.itemStatText(it) : '');
    const sub = esc(it.desc) + stat;
    return '<div class="shop-row' + (it.legendOf ? ' legend' : '') + '">' +
      '<div class="sr-main"><div class="sr-nm"><b>' + it.name + '</b>' + shopTag(it) + '</div><small title="' + sub.replace(/"/g, '&quot;') + '">' + sub + '</small></div>' +
      '<div class="sr-buy"><span class="price">' + comma(it.price) + '</span><button class="btn sm ' + (can ? 'gold' : '') + '" data-buy="' + id + '"' + (can ? '' : ' disabled') + '>구매</button></div></div>';
  }
  function shopSellRow(id) {
    const it = ITEMS[id], n = C.invCount(id);
    if (!n) return '';
    return '<div class="shop-row sell"><div class="sr-main"><div class="sr-nm"><b>' + it.name + '</b><span class="sr-tag use">보유 ' + n + '</span></div><small title="' + esc(it.desc).replace(/"/g, '&quot;') + '">' + esc(it.desc) + '</small></div>' +
      '<div class="sr-buy"><span class="price">' + comma(C.sellPrice(id)) + '</span><button class="btn sm" data-sell="' + id + '"' + (C.state().actions.left > 0 ? '' : ' disabled') + '>판매</button></div></div>';
  }
  let shopTab = null;
  function openShop(kind, tab) {
    const S = C.state(), cd = YG.castleById[townCastle], cs = S.castles[townCastle], rank = C.shopTier(townCastle);
    const list = C.shopItems(townCastle, kind);
    let sess = shopSessionNow();
    if (!sess || sess.castleId !== townCastle || sess.kind !== kind) sess = C.beginShopSession(townCastle, kind);
    const legId = YG.LEGEND_BY_CASTLE[townCastle];
    const tabDefs = kind === 'weapon'
      ? [['weapon', '무기'], ['armor', '방어구'], ['acc', '보구'], ['legend', '⚜전설'], ['sell', '판매']]
      : [['use', '회복·도구'], ['convert', '전환서'], ['promo2', '2차 승급'], ['promo3', '3차 승급'], ['sell', '판매']];
    if (!tab || !tabDefs.some(function (t) { return t[0] === tab; })) tab = tabDefs[0][0];
    shopTab = tab;
    let items = [];
    if (tab === 'sell') {
      const invIds = Object.keys(S.inventory).filter(function (k) { return S.inventory[k] > 0 && ITEMS[k]; });
      items = invIds.length ? invIds.map(shopSellRow) : ['<div class="empty">판매할 보관 아이템이 없습니다. (장수별 도구는 각 장수가 들고 있어요)</div>'];
    } else if (tab === 'legend') {
      if (cs.dev >= 100) items = [shopRow(legId)];
      else items = ['<div class="legend-lock"><b>' + ITEMS[legId].name + '</b><small>' + esc(ITEMS[legId].desc) + '</small><div class="lock-bar">' + bar(cs.dev, 'dev') + '<span>개발도 ' + cs.dev + ' / 100 — 100을 채우면 해금</span></div></div>'];
    } else if (tab === 'weapon' || tab === 'armor' || tab === 'acc') {
      items = list.filter(function (id) { return ITEMS[id].cat === tab && !ITEMS[id].legendOf; }).map(function (id) { return shopRow(id); });
    } else if (tab === 'convert') {
      items = list.filter(function (id) { return ITEMS[id].cat === 'convert'; }).map(function (id) { return shopRow(id); });
      if (!items.length) items = ['<div class="empty">병종 전환서는 중도시 이상에서만 판매합니다.</div>'];
    } else if (tab === 'promo2') {
      items = list.filter(function (id) { return ITEMS[id].cat === 'promo' && ITEMS[id].grade === 2; }).map(function (id) { return shopRow(id); });
      if (!items.length) items = ['<div class="empty">2차 승급재료는 중도시 이상에서 팔아요.</div>'];
    } else if (tab === 'promo3') {
      items = list.filter(function (id) { return ITEMS[id].cat === 'promo' && ITEMS[id].grade === 3; }).map(function (id) { return shopRow(id); });
      if (!items.length) items = ['<div class="empty">3차 고급 승급재료는 대도시에서만 팝니다.</div>'];
    } else {
      items = list.filter(function (id) { return ITEMS[id].cat === 'use'; }).map(function (id) { return shopRow(id); });
    }
    const head = '<div class="shop-head"><h2 class="m-title">' + (kind === 'weapon' ? '⚒ 무기상점 · ' + cd.name : '🧪 도구상점 · ' + cd.name) + ' <small>' + rank + '등급</small></h2>' +
      '<span class="shop-gold">💰 <b id="shop-gold">' + comma(S.gold) + '</b> · ⚡ <b>' + S.actions.left + '/' + S.actions.max + '</b></span></div>' + shopBannerHTML(S, sess);
    const tabs = '<div class="pg-tabs tabs">' + tabDefs.map(function (t) { return '<button class="tab' + (tab === t[0] ? ' on' : '') + '" data-shop-tab="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div>';
    const pg = openPaged({ cls: 'shop-modal', head: head, tabs: tabs, listClass: 'shop-list', items: items, foot: '<button class="btn" data-close="1">나가기</button>', onClose: endShopSession });
    UI.bindModal(function (ev) {
      const st = ev.target.closest('[data-shop-tab]'); if (st) { C.sfx('click'); openShop(kind, st.dataset.shopTab); return; }
      const b = ev.target.closest('[data-buy]');
      if (b) { buyFlow(b.dataset.buy, kind); return; }
      const s2 = ev.target.closest('[data-sell]');
      if (s2) {
        const r = C.sellItem(s2.dataset.sell, townCastle);
        if (!r.ok) { UI.toast(r.why); return; }
        if (C.autosave) C.autosave();
        C.sfx('coin'); UI.toast(ITEMS[s2.dataset.sell].name + ' 판매 +' + r.price + '금화'); renderTown(); openShop(kind, 'sell'); return;
      }
    });
    return pg;
  }
  // 구매 플로우: 전투 도구 → 도구를 들 장수 선택 / 장비 → 장착할 장수 or 창고 보관 / 재료·전환서·책략서 → 바로 구매
  function buyFlow(itemId, kind) {
    const it = ITEMS[itemId], S = C.state();
    if (S.gold < it.price) { UI.toast('금화가 부족합니다'); return; }
    const sess = shopSessionNow();
    const freeBuy = !!(sess && sess.bought);
    if (!freeBuy && S.actions.left <= 0) { UI.toast('이번 달 행동 횟수를 모두 사용했습니다. 다음 달로 넘어가면 회복됩니다.'); return; }
    if (C.isBattleTool(itemId)) { openToolTargetPicker(itemId, kind); return; }
    if (it.cat === 'weapon' || it.cat === 'armor' || it.cat === 'acc') { openGearTargetPicker(itemId, kind); return; }
    const r = C.buyItem(itemId, townCastle, null);
    if (!r.ok) { UI.toast(r.why); return; }
    if (C.autosave) C.autosave();
    C.sfx('coin');
    UI.toast(it.name + '을(를) 구매했습니다. (창고 보유 ' + C.invCount(itemId) + '개 · ' + actionNote(r) + ')');
    renderTown(); openShop(kind);
  }
  function openToolTargetPicker(itemId, kind) {
    const it = ITEMS[itemId];
    const offs = C.playerOfficers();
    const items = offs.map(function (rt) {
      const o = OFF[rt.id];
      const tl = C.toolList(rt.id);
      const fits = rt.tools.some(function (t) { return !t || t.id === itemId; });
      return '<button class="pick-row' + (fits ? '' : ' dis') + '" data-tool-to="' + rt.id + '"' + (fits ? '' : ' disabled') + '>' +
        '<span class="pr-port">' + YGArt.portraitSVG(rt.id, o) + '</span>' +
        '<span class="pr-main"><b>' + o.name + '</b><small>Lv ' + rt.lv + ' ' + YG.classOf(rt.line, rt.tier).name + ' · ' + (tl.length ? tl.map(function (t) { return ITEMS[t.id].name + '×' + t.n; }).join(', ') : '도구 없음') + '</small></span>' +
        '<span class="pr-act">' + (fits ? '이 장수에게' : '슬롯 가득') + '</span></button>';
    });
    openPaged({
      cls: 'pick-modal', head: '<h2 class="m-title">' + it.name + ' — 들 장수 선택</h2><p class="m-sub">도구는 <b>장수별 3칸 슬롯</b>에 들어가고 전투에서 <b>그 장수만</b> 사용 · 첫 구매만 행동 1</p>',
      listClass: 'pick-list', items: items, foot: '<button class="btn" data-back-shop="' + kind + '">◀ 상점으로</button>', onClose: endShopSession
    });
    UI.bindModal(function (ev) {
      const back = ev.target.closest('[data-back-shop]'); if (back) { openShop(back.dataset.backShop); return; }
      const p = ev.target.closest('[data-tool-to]'); if (!p) return;
      const r = C.buyItem(itemId, townCastle, p.dataset.toolTo);
      if (!r.ok) { UI.toast(r.why); return; }
      if (C.autosave) C.autosave();
      C.sfx('coin');
      UI.toast(OFF[p.dataset.toolTo].name + '에게 ' + it.name + ' 장착 (' + actionNote(r) + ')');
      renderTown(); openShop(kind);
    });
  }
  function openGearTargetPicker(itemId, kind) {
    const it = ITEMS[itemId];
    const slot = it.cat;
    const slotName = { weapon: '무기', armor: '방어구', acc: '보구' }[slot];
    const items = C.playerOfficers().map(function (rt) {
      const o = OFF[rt.id], cur = rt.equip[slot] ? ITEMS[rt.equip[slot]].name : '없음';
      return '<button class="pick-row" data-gear-to="' + rt.id + '"><span class="pr-port">' + YGArt.portraitSVG(rt.id, o) + '</span>' +
        '<span class="pr-main"><b>' + o.name + '</b><small>' + slotName + ': ' + cur + '</small></span><span class="pr-act">장착</span></button>';
    });
    items.push('<button class="pick-row store" data-gear-store="1"><span class="pr-port store-ic">📦</span><span class="pr-main"><b>창고에 보관</b><small>나중에 장수 상세에서 장착</small></span><span class="pr-act">보관</span></button>');
    openPaged({
      cls: 'pick-modal', head: '<h2 class="m-title">' + it.name + ' — 장착할 장수</h2><p class="m-sub">바로 장착하거나 창고 보관 · 첫 구매만 행동 1</p>',
      listClass: 'pick-list', items: items, foot: '<button class="btn" data-back-shop="' + kind + '">◀ 상점으로</button>', onClose: endShopSession
    });
    UI.bindModal(function (ev) {
      const back = ev.target.closest('[data-back-shop]'); if (back) { openShop(back.dataset.backShop); return; }
      const store = ev.target.closest('[data-gear-store]');
      if (store) {
        const r = C.buyItem(itemId, townCastle, null);
        if (!r.ok) { UI.toast(r.why); return; }
        if (C.autosave) C.autosave();
        C.sfx('coin'); UI.toast(it.name + ' 창고 보관 (' + actionNote(r) + ')'); renderTown(); openShop(kind); return;
      }
      const g = ev.target.closest('[data-gear-to]'); if (!g) return;
      const r = C.buyItem(itemId, townCastle, null);
      if (!r.ok) { UI.toast(r.why); return; }
      C.equipItem(g.dataset.gearTo, slot, itemId);
      if (C.autosave) C.autosave();
      C.sfx('coin'); UI.toast(OFF[g.dataset.gearTo].name + '에게 ' + it.name + ' 장착 (' + actionNote(r) + ')'); renderTown(); openShop(kind);
    });
  }

  // ---------- 마을개발소 ----------
  let devSel = { off: null, amount: 500 };
  let devPage = 0;
  function openDev(page) {
    const S = C.state(), cd = YG.castleById[townCastle], cs = S.castles[townCastle];
    const offs = C.playerOfficers().sort(function (a, b) { return C.statsOf(b).int - C.statsOf(a).int; });
    if (!devSel.off || !S.officers[devSel.off] || S.officers[devSel.off].status !== 'player') devSel.off = offs.length ? offs[0].id : null;
    const selRt = devSel.off ? S.officers[devSel.off] : null;
    const rng = selRt ? C.devGainRange(selRt, devSel.amount, townCastle) : { min: 1, max: 1 };
    const legId = YG.LEGEND_BY_CASTLE[townCastle];
    const szD = YG.SIZES[cd.size], ownD = cs.owner === S.playerFaction ? 1 : 0;
    const incNow = Math.round((szD.income + cs.dev * szD.incomeDev) * ownD);
    const incMin = Math.round((szD.income + Math.min(100, cs.dev + rng.min) * szD.incomeDev) * ownD);
    const incMax = Math.round((szD.income + Math.min(100, cs.dev + rng.max) * szD.incomeDev) * ownD);
    const head = '<div class="shop-head"><h2 class="m-title">🏗 개발소 · ' + cd.name + '</h2><span class="shop-gold">💰 <b>' + comma(S.gold) + '</b> · ⚡ <b>' + S.actions.left + '/' + S.actions.max + '</b></span></div>' +
      '<div class="dev-top"><div class="dev-bar">' + bar(cs.dev, 'dev') + '<b>' + cs.dev + ' / 100</b></div>' +
      '<div class="dev-note">' + (cs.dev >= 100 ? '개발 완료! 전설 「' + ITEMS[legId].name + '」 해금' : '100 달성 시 전설 「' + ITEMS[legId].name + '」 해금 · 월 수입 ' + comma(incNow) + 'G → 개발도 1당 +' + szD.incomeDev + 'G') + '</div></div>' +
      '<div class="dev-formula">상승폭 = 기본(200→6 · 500→8 · 1000→10) + 장수 보너스(지력·통솔·인망) + 성 규모 보정(소 1.20 · 중소 1.00 · 중 0.78 · 대 0.62를 완만하게) · 투자 1회 = 행동 1</div>';
    if (cs.dev >= 100) {
      UI.modal(head + '<div class="m-btns"><button class="btn" data-close="1">닫기</button></div>', { cls: 'dev-modal' });
      return;
    }
    const items = offs.map(function (rt) {
      const o = OFF[rt.id], int = o.int + (rt.intBonus || 0) + C.equipBonus(rt, 'int');
      const r = C.devGainRange(rt, devSel.amount, townCastle);
      return '<button class="dev-off' + (rt.id === devSel.off ? ' sel' : '') + '" data-doff="' + rt.id + '">' +
        '<span class="do-port">' + YGArt.portraitSVG(rt.id, o) + '</span><b>' + o.name + '</b><small>지력 ' + int + '</small><i>+' + r.min + '~' + r.max + '</i></button>';
    });
    const foot = '<span class="dev-preview"><span>예상</span><b>+' + rng.min + ' ~ +' + rng.max + '</b>' + (ownD ? '<small class="dev-inc">수입 +' + (incMin - incNow) + '~' + (incMax - incNow) + 'G</small>' : '') + '</span>' +
      '<button class="btn gold" id="btn-invest"' + (S.gold < devSel.amount || S.actions.left <= 0 ? ' disabled' : '') + '>투자 ' + comma(devSel.amount) + ' 💰</button>' +
      '<button class="btn" data-close="1">닫기</button>';
    const tabs = '<div class="pg-tabs dev-amts">' + C.DEV_AMOUNTS.map(function (a) {
      return '<button class="dev-amt' + (a === devSel.amount ? ' sel' : '') + '" data-damt="' + a + '"><b>' + comma(a) + '</b></button>';
    }).join('') + '<span class="dev-selwho">' + (selRt ? OFF[devSel.off].name + ' 파견' : '') + '</span></div>';
    openPaged({ cls: 'dev-modal', head: head, tabs: tabs, listClass: 'dev-grid', items: items, foot: foot, page: page || 0 });
    UI.bindModal(function (ev) {
      const doff = ev.target.closest('[data-doff]'); if (doff) { devSel.off = doff.dataset.doff; openDev(UI._pager ? UI._pager.page : 0); return; }
      const damt = ev.target.closest('[data-damt]'); if (damt) { devSel.amount = Number(damt.dataset.damt); openDev(UI._pager ? UI._pager.page : 0); return; }
      const inv = ev.target.closest('#btn-invest');
      if (inv && selRt) {
        const r = C.investDev(townCastle, selRt, devSel.amount);
        if (!r.ok) { UI.toast(r.why); return; }
        if (C.autosave) C.autosave();
        C.sfx('coin');
        renderTown();
        if (r.unlocked) {
          C.sfx('victory');
          UI.modal('<div class="unlock-banner"><div class="ub-title">⚜ 개발도 100 달성!</div><div class="ub-name">' + cd.name + ' 전설 아이템<br><b>「' + ITEMS[r.legId].name + '」</b> 해금!</div><p>' + esc(ITEMS[r.legId].desc) + '</p></div><div class="m-btns"><button class="btn gold" id="ub-go">무기상점 보기</button><button class="btn" data-close="1">닫기</button></div>');
          UI.bindModal(function (ev2) { if (ev2.target.closest('#ub-go')) { UI.closeModal(); openShop('weapon'); } });
        } else {
          C.sfx('levelup');
          UI.toast(cd.name + ' 개발도 +' + r.gain + '! (' + r.before + '→' + r.dev + (r.incNext > 0 ? ' · 다음 달 수입 +' + r.incNext + 'G' : '') + ')');
          openDev(UI._pager ? UI._pager.page : 0);
        }
      }
    });
  }

  // ---------- 장수 관리 / 주점 ----------
  let tavernTab = 'officers';
  function officerCardRow(id, mode) {
    const S = C.state(), o = OFF[id], rt = S.officers[id], st = C.statsOf(rt);
    const cls = YG.classOf(rt.line, rt.tier);
    let tail = '';
    if (mode === 'officers') {
      tail = '<button class="btn sm gold" data-detail="' + id + '">관리</button>';
    } else if (mode === 'tavern') {
      tail = '<button class="btn sm gold" data-tavern-hire="' + id + '">금화 등용 <small>' + comma(C.tavernHireCost(id)) + '금</small></button>';
    } else if (mode === 'prisoners' || mode === 'jail') {
      tail = YG.Battle.prisonerButtons(id);
    } else if (mode === 'free') {
      const ch0 = C.wandererChance(id);
      tail = '<button class="btn sm gold" data-hire="' + id + '">등용 <small>' + ch0 + '%</small></button>';
    } else if (mode === 'captured') {
      tail = '<button class="btn sm gold" data-ransom="' + id + '">몸값 지불 <small>' + comma(C.ransomCost(rt)) + '금</small></button>';
    }
    let statsTxt = '무력 ' + st.war + ' · 지력 ' + st.int + ' · 통솔 ' + st.lead + ' · 공격 ' + st.atk + ' · 방어 ' + st.def + ' · 병력 ' + st.maxHp;
    if (mode === 'free') {
      const aff0 = C.affinity(id), ch0 = C.wandererChance(id), loc0 = (rt.cityId || rt.castle) ? YG.castleById[rt.cityId || rt.castle].name : '—';
      statsTxt = '상성 ' + C.affinityLabel(aff0) + ' ' + aff0 + ' · 등용 확률 ' + ch0 + '% · ' + loc0 + ' 체류 · ' + comma(C.hireCost(id)) + '금 · 무력 ' + st.war + ' 지력 ' + st.int + ' 통솔 ' + st.lead;
    }
    return '<div class="off-row' + (mode !== 'officers' ? ' ' + mode : '') + '">' +
      '<div class="or-port" data-detail="' + id + '">' + YGArt.portraitSVG(id, o) + '</div>' +
      '<div class="or-main"><div class="or-head"><b>' + o.name + '</b><small>' + o.han + '</small><span class="or-lv">Lv ' + rt.lv + ' ' + cls.name + '</span></div>' +
      '<div class="or-stats">' + statsTxt + '</div>' +
      '<div class="or-desc">' + esc(o.desc) + (mode === 'captured' ? ' — ' + (rt.capturedBy === 'bandit' || rt.capturedBy === 'pirate' || rt.capturedBy === 'tribal' ? '산적·해적 소굴' : YG.FACTIONS[rt.capturedBy] ? C.factionName(rt.capturedBy) : '적군') + '에 사로잡힘' : '') +
      (mode === 'tavern' ? ' — 두목 토벌 후 주점에 등장! 금화로 등용' : '') + '</div></div>' +
      '<div class="or-btns">' + tail + '</div></div>';
  }
  function openTavern(tab) {
    if (tab) tavernTab = tab;
    const S = C.state();
    const counts = { officers: C.playerOfficers().length, tavern: C.tavernGuests().length, prisoners: C.prisoners().length, jail: C.jailList().length, free: C.wanderers(townCastle).length, captured: C.capturedAllies().length };
    let list = '';
    if (tavernTab === 'officers') {
      list = C.playerOfficers().sort(function (a, b) { return C.statsOf(b).atk - C.statsOf(a).atk; }).map(function (rt) { return officerCardRow(rt.id, 'officers'); }).join('');
    } else if (tavernTab === 'tavern') {
      list = C.tavernGuests().map(function (rt) { return officerCardRow(rt.id, 'tavern'); }).join('') || '<div class="empty">주점에 등용을 기다리는 두목이 없다. 「이달의 의뢰」에서 산적·해적·이민족 두목을 토벌하면 여기에 나타난다.</div>';
    } else if (tavernTab === 'prisoners') {
      list = C.prisoners().map(function (rt) { return officerCardRow(rt.id, 'prisoners'); }).join('') || '<div class="empty">사로잡은 포로가 없다. 전투에서 적 장수를 쓰러뜨리거나 사로잡으면 포로가 된다.</div>';
    } else if (tavernTab === 'jail') {
      list = C.jailList().map(function (rt) { return officerCardRow(rt.id, 'jail'); }).join('') || '<div class="empty">감옥이 비어 있다. 포로 등용에 실패하면 감옥에 수감되어 매월 등용 확률이 오르고, 1년이 지나면 해방이나 처형을 정한다.</div>';
    } else if (tavernTab === 'free') {
      list = C.wanderers(townCastle).map(function (rt) { return officerCardRow(rt.id, 'free'); }).join('') || '<div class="empty">이 마을에 머무는 재야 인재가 없다. 다른 성 주점을 찾거나, 다음 달에 다시 오면 재야 장수가 옮겨올 수 있다.</div>';
    } else {
      list = C.capturedAllies().map(function (rt) { return officerCardRow(rt.id, 'captured'); }).join('') || '<div class="empty">사로잡힌 아군이 없다.</div>';
    }
    const tabs = [['officers', '보유'], ['tavern', '🏮주점'], ['prisoners', '포로'], ['jail', '🔒감옥'], ['free', '재야'], ['captured', '피랍']];
    const head = '<div class="shop-head"><h2 class="m-title">🏮 주점 · 장수관리</h2><span class="shop-gold">💰 <b>' + comma(S.gold) + '</b> · ⚡ <b>' + S.actions.left + '/' + S.actions.max + '</b></span></div>';
    const tabsHtml = '<div class="pg-tabs tabs">' + tabs.map(function (t) { return '<button class="tab' + (tavernTab === t[0] ? ' on' : '') + '" data-tab="' + t[0] + '">' + t[1] + ' <small>' + counts[t[0]] + '</small></button>'; }).join('') + '</div>';
    // 목록을 행 단위로 나눠 페이지로 (스크롤 0)
    const hasList = /^</.test(list) && list.indexOf('off-row') >= 0;
    let items;
    if (hasList) {
      const tmp = document.createElement('div'); tmp.innerHTML = list;
      items = Array.prototype.slice.call(tmp.children).map(function (c) { return c.outerHTML; });
    } else items = [list];
    openPaged({ cls: 'tavern-modal', head: head, tabs: tabsHtml, listClass: 'off-list', items: items, foot: '<button class="btn" data-close="1">나가기</button>' });
    UI.bindModal(function (ev) {
      const tab = ev.target.closest('[data-tab]'); if (tab) { openTavern(tab.dataset.tab); return; }
      const det = ev.target.closest('[data-detail]'); if (det) { openOfficerDetail(det.dataset.detail); return; }
      const th = ev.target.closest('[data-tavern-hire]');
      if (th) { const r = C.hireTavern(th.dataset.tavernHire); UI.toast(r.ok ? OFF[th.dataset.tavernHire].name + '을(를) 금화로 등용했다! (행동 -1)' : r.why); if (r.ok) { C.sfx('coin'); if (C.autosave) C.autosave(); } renderTown(); openTavern('tavern'); return; }
      const rec = ev.target.closest('[data-rec]');
      if (rec) {
        const r = C.tryRecruit(rec.dataset.rec);
        if (r.ok && C.autosave) C.autosave();
        UI.toast(r.ok ? (r.joined ? r.name + '이(가) 귀순했다! (확률 ' + r.chance + '%)' : (r.jailed ? r.name + ' 설득 실패 — 🔒 감옥에 수감 (확률 ' + r.chance + '% · 매월 상승 · 1년 후 해방/처형)' : r.name + '의 설득에 실패했다. (확률 ' + r.chance + '%) 다음 달 재시도 가능')) : r.why);
        renderTown(); openTavern(r.jailed ? 'jail' : (tavernTab === 'jail' ? 'jail' : 'prisoners')); return;
      }
      const fr = ev.target.closest('[data-free]');
      if (fr) { const id = fr.dataset.free; const r = C.freePrisoner(id, 'free'); if (C.autosave) C.autosave(); UI.toast(r.returned ? OFF[id].name + '을(를) 살려주어 본래 세력으로 돌아갔다.' : OFF[id].name + '을(를) 석방했다.'); renderTown(); openTavern(tavernTab === 'jail' ? 'jail' : 'prisoners'); return; }
      const ex = ev.target.closest('[data-exec]');
      if (ex) {
        const id = ex.dataset.exec;
        UI.confirm(OFF[id].name + '을(를) 처형하시겠습니까?' + (C.isLordCaptive(id) ? '<br><small>군주를 처형하면 혈연·직계 후보 또는 능력치 최고 장수 중 상황에 맞는 자가 새 군주로 승계됩니다.</small>' : ''), function () {
          const r = C.freePrisoner(id, 'execute');
          if (C.autosave) C.autosave();
          renderTown(); openTavern(tavernTab === 'jail' ? 'jail' : 'prisoners');
          if (r.successor) YG.Battle.showSuccessorModal(r, function () { openTavern('prisoners'); });
          else UI.toast(OFF[id].name + '을(를) 처형했다.');
        }, '처형'); return;
      }
      const hr = ev.target.closest('[data-hire]');
      if (hr) {
        const idh = hr.dataset.hire;
        const r = C.tryHireWanderer(idh);
        if (r.joined) { if (C.autosave) C.autosave(); C.sfx('coin'); UI.toast(OFF[idh].name + '이(가) 아군에 합류했다! (상성 ' + C.affinityLabel(C.affinity(idh)) + ' · 확률 ' + r.chance + '% · 행동 -1)'); }
        else { C.sfx('error'); UI.toast(r.why); }
        renderTown(); openTavern('free'); return;
      }
      const rs = ev.target.closest('[data-ransom]');
      if (rs) { const r = C.ransomAlly(rs.dataset.ransom); if (r.ok && C.autosave) C.autosave(); UI.toast(r.ok ? OFF[rs.dataset.ransom].name + '을(를) 구출했다! (행동 -1)' : r.why); renderTown(); openTavern('captured'); return; }
    });
  }

  function toolsBoxHTML(rt) {
    const tl = C.toolList(rt.id);
    let cells = '';
    for (let i = 0; i < YG.TOOL_SLOTS; i++) {
      const t = rt.tools && rt.tools[i];
      cells += '<div class="tool-slot' + (t ? ' on' : '') + '"><span>도구 ' + (i + 1) + '</span><b>' + (t ? ITEMS[t.id].name + ' ×' + t.n : '— 비어 있음 —') + '</b><small>' + (t ? esc(ITEMS[t.id].desc) : '상점에서 전투 도구를 사며 이 장수를 고르면 여기에 들어온다') + '</small></div>';
    }
    return '<h4 class="od-h">장수 개별 도구 슬롯 <small>전투에서 이 장수만 사용 (' + (tl.length ? tl.length + '/3칸' : '0/3칸') + ')</small></h4><div class="tool-slots">' + cells + '</div>';
  }
  function officerDetailHTML(id, tab) {
    const S = C.state(), o = OFF[id], rt = S.officers[id], st = C.statsOf(rt), c = st.cls;
    const line = YG.CLASS_LINES[rt.line];
    const expPct = Math.floor((rt.exp || 0) / C.expNeed(rt.lv) * 100);
    const slotName = { weapon: '무기', armor: '방어구', acc: '보구' };
    const chk = C.canPromote(rt, townCastle);
    const nextCls = rt.tier < 3 ? YG.classOf(rt.line, rt.tier + 1) : null;
    const cityName = townCastle ? YG.castleById[townCastle].name + '(' + YG.castleById[townCastle].size + ')' : '';
    const needCity = rt.tier === 1 ? '중도시 이상' : '대도시';
    const tree = line.titles.map(function (t, i) { return '<span class="' + (i + 1 === rt.tier ? 'cur' : (i + 1 < rt.tier ? 'past' : '')) + '">' + t + '</span>'; }).join('<i>→</i>');
    const treeInfo = C.strategyTreeFor(rt);
    const stratRT = function (s) { return (s.target === 'self' || !s.range) ? '자신' : ('사거리 ' + (s.range + (rt.tier >= 3 ? 1 : 0))); };
    const head = '<div class="od-head"><div class="od-port">' + YGArt.portraitSVG(id, o) + '</div>' +
      '<div class="od-title"><h3>' + o.name + ' <small>' + o.han + '</small></h3><div class="od-cls">Lv ' + rt.lv + ' · ' + c.name + ' (' + YG.ROLE_NAMES[c.role] + ')</div>' +
      '<div class="od-tree">' + tree + '</div><div class="od-exp">' + bar(expPct, 'exp') + '<span>' + (rt.exp || 0) + ' / ' + C.expNeed(rt.lv) + '</span></div></div></div>';
    const tabsDef = [['stats', '능력치'], ['skills', '책략 ' + treeInfo.unlocked.length], ['gear', '장비·도구'], ['promo', '승급·전환']];
    if (!tab || !tabsDef.some(function (t) { return t[0] === tab; })) tab = 'stats';
    const tabs = '<div class="pg-tabs tabs od-tabs">' + tabsDef.map(function (t) { return '<button class="tab' + (tab === t[0] ? ' on' : '') + '" data-od-tab="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div>';
    let content = '';
    if (tab === 'stats') {
      content = '<div class="od-grid"><div><span>무력</span><b>' + st.war + '</b></div><div><span>지력</span><b>' + st.int + '</b></div><div><span>통솔</span><b>' + st.lead + '</b></div>' +
        '<div><span>공격</span><b>' + st.atk + '</b></div><div><span>방어</span><b>' + st.def + '</b></div><div><span>병력</span><b>' + st.maxHp + '</b></div>' +
        '<div><span>MP</span><b>' + st.maxMp + '</b></div><div><span>이동</span><b>' + st.move + '</b></div><div><span>사거리</span><b>' + C.rangeLabel(st.minRng, st.range) + '</b></div>' +
        '<div><span>회심</span><b>' + st.crit + '%</b></div><div><span>책략</span><b>' + st.strat + '%</b></div><div><span>충성</span><b>' + Math.round(o.loy || 0) + '</b></div></div>' +
        '<p class="od-desc">' + esc(o.desc) + '</p>';
    } else if (tab === 'skills') {
      const skills = treeInfo.unlocked.map(function (e) { const s = e.def; return '<span class="sk-chip t' + s.tier + '" title="' + esc(s.desc) + '">' + s.name + ' <small>' + stratRT(s) + ' · MP ' + s.mp + ' · Lv.' + e.lv + '</small></span>'; }).join('');
      const nextHtml = treeInfo.next.slice(0, 8).map(function (e) { const s = e.def; return '<span class="sk-next">Lv.' + e.lv + ' <b>' + s.name + '</b>' + (e.evolveOf ? ' <i>진화</i>' : '') + ' <small>' + (s.target === 'self' ? '자신' : ('사거리 ' + s.range)) + ' · MP ' + s.mp + '</small></span>'; }).join('') || '<span class="sk-next done">전체 책략 해금 완료</span>';
      content = '<h4 class="od-h">병종 책략 <small>' + line.name + ' 계열 · ' + treeInfo.unlocked.length + '개 해금</small></h4><div class="sk-list">' + skills + '</div>' +
        '<h4 class="od-h">다음 해금 예고</h4><div class="sk-next-list">' + nextHtml + '</div>';
    } else if (tab === 'gear') {
      const slots = ['weapon', 'armor', 'acc'].map(function (sl) {
        const itId = rt.equip[sl], it = itId ? ITEMS[itId] : null;
        return '<button class="eq-slot" data-eq="' + sl + '"><span>' + slotName[sl] + '</span><b>' + (it ? it.name : '— 없음 —') + '</b><small>' + (it ? esc(it.desc) : '눌러서 장착') + '</small></button>';
      }).join('');
      content = '<h4 class="od-h">장비 <small>장수 개별</small></h4><div class="eq-slots">' + slots + '</div>' + toolsBoxHTML(rt);
    } else {
      const promoBox = rt.tier >= 3 ? '<div class="promo-box done">최종 병종 — ' + c.name + '</div>' :
        '<div class="promo-box' + (chk.ok ? ' ready' : '') + '"><div class="pb-info"><span>' + (rt.tier === 1 ? '2차' : '3차') + ' 승급 → <b>' + nextCls.name + '</b> <small class="pb-mv">이동 ' + nextCls.move + ' · 사거리 ' + C.rangeLabel(nextCls.minRng, nextCls.range) + '</small></span>' +
        '<small>' + needCity + ' (' + cityName + ') + Lv.' + c.reqLv + ' + ' + ITEMS[c.promoTo].name + ' 보유 ' + C.invCount(c.promoTo) + ' · 행동 1' + (chk.ok ? ' — 조건 충족!' : ' — ' + chk.why) + '</small></div>' +
        '<button class="btn sm ' + (chk.ok ? 'gold' : '') + '" id="btn-promote"' + (chk.ok ? '' : ' disabled') + '>승급</button></div>';
      const convOK = C.castleRank(townCastle) >= 3;
      const convBox = '<div class="conv-box"><div class="pb-info"><span>병종 전환서 사용</span><small>원하는 계열로 전환 (등급 유지) · 보유 ' + C.invCount('c_convert') + '장 · ' + (convOK ? '중도시 이상 OK' : '중도시 이상에서만') + ' · 행동 1</small></div>' +
        '<button class="btn sm' + (convOK && C.invCount('c_convert') > 0 ? ' gold' : '') + '" id="btn-convert"' + (convOK && C.invCount('c_convert') > 0 ? '' : ' disabled') + '>병종 전환</button></div>';
      content = '<h4 class="od-h">병종 승급</h4>' + promoBox + '<h4 class="od-h">병종 전환</h4>' + convBox +
        (C.invCount('u_book') > 0 ? '<div class="book-use"><span>책략서 ' + C.invCount('u_book') + '권 — 지력 +3 (행동 1)</span><button class="btn sm gold" id="btn-book">읽기</button></div>' : '');
    }
    return head + tabs + '<div class="od-body">' + content + '</div>' +
      '<div class="m-btns"><button class="btn" data-back-tavern="1">◀ 돌아가기</button><button class="btn" data-close="1">닫기</button></div>';
  }
  function openOfficerDetail(id, tab) {
    UI.modal(officerDetailHTML(id, tab), { cls: 'detail-modal fill' });
    UI.bindModal(function (ev) {
      if (ev.target.closest('[data-back-tavern]')) { openTavern(); return; }
      const tb = ev.target.closest('[data-od-tab]'); if (tb) { C.sfx('click'); openOfficerDetail(id, tb.dataset.odTab); return; }
      const eq = ev.target.closest('[data-eq]'); if (eq) { openEquipPicker(id, eq.dataset.eq); return; }
      const pr = ev.target.closest('#btn-promote');
      if (pr) {
        const r = C.promote(C.state().officers[id], townCastle);
        if (r.ok) { if (C.autosave) C.autosave(); C.sfx('levelup'); UI.toast(OFF[id].name + ' → ' + r.cls.name + ' 승급! (행동 -1)'); renderTown(); openOfficerDetail(id, 'promo'); }
        else UI.toast(r.why || '승급할 수 없습니다');
        return;
      }
      const cv = ev.target.closest('#btn-convert');
      if (cv) { openConvertPicker(id); return; }
      const bk = ev.target.closest('#btn-book');
      if (bk) { const r = C.useBook(id); if (r.ok && C.autosave) C.autosave(); UI.toast(r.ok ? OFF[id].name + ' 지력 +3! (행동 -1)' : r.why); if (r.ok) C.sfx('heal'); renderTown(); openOfficerDetail(id, 'promo'); return; }
    });
  }
  function openEquipPicker(id, slot) {
    const S = C.state(), rt = S.officers[id];
    const cat = slot;
    const invIds = Object.keys(S.inventory).filter(function (k) { return S.inventory[k] > 0 && ITEMS[k] && ITEMS[k].cat === cat; });
    const items = [];
    if (rt.equip[slot]) items.push('<div class="eq-row"><div class="eq-main"><b>' + ITEMS[rt.equip[slot]].name + '</b><small>' + esc(ITEMS[rt.equip[slot]].desc) + '</small></div><button class="btn sm" data-unequip="1">해제</button></div>');
    invIds.forEach(function (k) {
      items.push('<div class="eq-row"><div class="eq-main"><b>' + ITEMS[k].name + '</b><small>' + esc(ITEMS[k].desc) + '</small></div><button class="btn sm gold" data-equip="' + k + '">장착 ×' + S.inventory[k] + '</button></div>');
    });
    if (!invIds.length) items.push('<div class="empty">보관 중인 ' + ({ weapon: '무기', armor: '방어구', acc: '보구' }[slot]) + ' 아이템이 없습니다. 상점에서 구매하세요.</div>');
    openPaged({ cls: 'detail-modal', head: '<h2 class="m-title">' + OFF[id].name + ' — ' + ({ weapon: '무기', armor: '방어구', acc: '보구' }[slot]) + ' 장착</h2>', listClass: 'eq-list', items: items, foot: '<button class="btn" data-back-od="1">◀ 돌아가기</button>' });
    UI.bindModal(function (ev) {
      if (ev.target.closest('[data-back-od]')) { openOfficerDetail(id, 'gear'); return; }
      const un = ev.target.closest('[data-unequip]');
      if (un) { C.equipItem(id, slot, null); C.sfx('click'); openOfficerDetail(id, 'gear'); return; }
      const eq = ev.target.closest('[data-equip]');
      if (eq) {
        const k = eq.dataset.equip;
        C.equipItem(id, slot, k); C.sfx('click');
        if (C.autosave) C.autosave();
        UI.toast(ITEMS[k].name + ' 장착');
        openOfficerDetail(id, 'gear');
      }
    });
  }
  function openConvertPicker(id) {
    const S = C.state(), rt = S.officers[id];
    const items = YG.CLASS_LINES.map(function (L, li) {
      const cur = li === rt.line;
      const c = YG.classOf(li, rt.tier);
      return '<button class="pick-row' + (cur ? ' dis' : '') + '" data-conv-line="' + li + '"' + (cur ? ' disabled' : '') + '>' +
        '<span class="pr-port conv-ic">' + YGArt.classSVG(L.id) + '</span>' +
        '<span class="pr-main"><b>' + L.name + ' 계열' + (cur ? ' (현재)' : '') + '</b><small>' + L.titles.join(' → ') + ' · 이동 ' + c.move + ' · 사거리 ' + C.rangeLabel(c.minRng, c.range) + ' · Lv.1 ' + L.skillTree.filter(function (e) { return e.lv <= 1; }).map(function (e) { return YG.STRATEGIES[e.id].name; }).join(', ') + '</small></span>' +
        '<span class="pr-act">' + (cur ? '현재' : '전환') + '</span></button>';
    });
    openPaged({ cls: 'pick-modal', head: '<h2 class="m-title">' + OFF[id].name + ' — 병종 전환 <small>전환서 ' + C.invCount('c_convert') + '장</small></h2><p class="m-sub">원하는 계열 선택 · 현재 ' + rt.tier + '차 등급 유지 · 행동 1</p>', listClass: 'pick-list', items: items, foot: '<button class="btn" data-back-od="1">◀ 돌아가기</button>' });
    UI.bindModal(function (ev) {
      if (ev.target.closest('[data-back-od]')) { openOfficerDetail(id, 'promo'); return; }
      const p = ev.target.closest('[data-conv-line]'); if (!p) return;
      const r = C.convertClass(rt, Number(p.dataset.convLine), townCastle);
      if (!r.ok) { UI.toast(r.why); return; }
      if (C.autosave) C.autosave();
      C.sfx('levelup'); UI.toast(OFF[id].name + ' → ' + r.cls.name + ' 전환! (행동 -1)'); renderTown(); openOfficerDetail(id, 'promo');
    });
  }

  function openEquipPicker(id, slot) {
    const S = C.state(), rt = S.officers[id];
    const cat = slot;
    const invIds = Object.keys(S.inventory).filter(function (k) { return S.inventory[k] > 0 && ITEMS[k] && ITEMS[k].cat === cat; });
    let html = '<h2 class="m-title">' + OFF[id].name + ' — ' + ({ weapon: '무기', armor: '방어구', acc: '보구' }[slot]) + ' 장착</h2>';
    html += '<div class="eq-list">';
    if (rt.equip[slot]) html += '<div class="eq-row"><div class="eq-main"><b>' + ITEMS[rt.equip[slot]].name + '</b><small>' + esc(ITEMS[rt.equip[slot]].desc) + '</small></div><button class="btn sm" data-unequip="1">해제</button></div>';
    html += invIds.map(function (k) {
      return '<div class="eq-row"><div class="eq-main"><b>' + ITEMS[k].name + '</b><small>' + esc(ITEMS[k].desc) + '</small></div><button class="btn sm gold" data-equip="' + k + '">장착 ×' + S.inventory[k] + '</button></div>';
    }).join('');
    if (!invIds.length) html += '<div class="empty">보관 중인 ' + ({ weapon: '무기', armor: '방어구', acc: '보구' }[slot]) + ' 아이템이 없습니다. 상점에서 구매하세요.</div>';
    html += '</div><div class="m-btns"><button class="btn" data-back-od="1">◀ 돌아가기</button></div>';
    UI.modal(html, { cls: 'detail-modal' });
    UI.bindModal(function (ev) {
      if (ev.target.closest('[data-back-od]')) { openOfficerDetail(id); return; }
      const un = ev.target.closest('[data-unequip]');
      if (un) { C.equipItem(id, slot, null); C.sfx('click'); openOfficerDetail(id); return; }
      const eq = ev.target.closest('[data-equip]');
      if (eq) {
        const k = eq.dataset.equip;
        C.equipItem(id, slot, k); C.sfx('click');
        if (C.autosave) C.autosave();
        UI.toast(ITEMS[k].name + '을(를) 장착했습니다.');
        openOfficerDetail(id);
      }
    });
  }
  function openConvertPicker(id) {
    const S = C.state(), rt = S.officers[id];
    let html = '<h2 class="m-title">' + OFF[id].name + ' — 병종 전환 (전환서 ' + C.invCount('c_convert') + '장)</h2><p class="m-sub">원하는 계열을 고르세요. 현재 등급(' + rt.tier + '차)은 유지됩니다. 행동 1 차감.</p><div class="pick-list">';
    YG.CLASS_LINES.forEach(function (L, li) {
      const cur = li === rt.line;
      const c = YG.classOf(li, rt.tier);
      html += '<button class="pick-row' + (cur ? ' dis' : '') + '" data-conv-line="' + li + '"' + (cur ? ' disabled' : '') + '>' +
        '<span class="pr-port conv-ic">' + YGArt.classSVG(L.id) + '</span>' +
        '<span class="pr-main"><b>' + L.name + ' 계열' + (cur ? ' (현재)' : '') + '</b><small>' + L.titles.join(' → ') + ' · 전환 후 ' + c.name + ' (이동 ' + c.move + '칸 · 사거리 ' + C.rangeLabel(c.minRng, c.range) + ') · Lv.1 책략: ' + L.skillTree.filter(function (e) { return e.lv <= 1; }).map(function (e) { return YG.STRATEGIES[e.id].name; }).join(', ') + '</small></span>' +
        '<span class="pr-act">' + (cur ? '현재' : '전환') + '</span></button>';
    });
    html += '</div><div class="m-btns"><button class="btn" data-back-od="1">◀ 돌아가기</button></div>';
    UI.modal(html, { cls: 'pick-modal' });
    UI.bindModal(function (ev) {
      if (ev.target.closest('[data-back-od]')) { openOfficerDetail(id); return; }
      const p = ev.target.closest('[data-conv-line]'); if (!p) return;
      const r = C.convertClass(rt, Number(p.dataset.convLine), townCastle);
      if (!r.ok) { UI.toast(r.why); return; }
      if (C.autosave) C.autosave();
      C.sfx('levelup'); UI.toast(OFF[id].name + '이(가) ' + r.cls.name + '(으)로 병종을 바꾸었다! (행동 -1)'); renderTown(); openOfficerDetail(id);
    });
  }

  // ---------- 의뢰 ----------
  function openRequests() {
    const S = C.state();
    const items = S.requests.length ? S.requests.map(function (r) {
      const tag = r.named
        ? '<span class="rq-named">네임드 ' + esc(r.leaderName) + '</span>' + (r.homeLabel ? '<span class="rq-home">연고 ' + esc(r.homeLabel) + '</span>' : '')
        : '<span class="rq-generic">' + esc(r.leaderTag || '일반 두목') + '</span>';
      return '<div class="req-card type-' + r.type + (r.named ? ' named' : ' generic') + '">' +
        '<div class="rq-top"><span class="rq-type">' + r.typeName + '</span>' + (r.castleName ? '<span class="rq-castle">🏯 ' + esc(r.castleName) + '</span>' : '') + '<span class="rq-stars">' + '★'.repeat(r.stars) + '☆'.repeat(5 - r.stars) + '</span></div>' +
        '<div class="rq-title">' + esc(r.title) + '</div>' +
        '<div class="rq-tagline">' + tag + '</div>' +
        '<div class="rq-info">두목 <b>' + esc(r.leaderName) + '</b> Lv' + r.leaderLv + ' · 적 ' + r.enemies.length + '명 · ' + YG.V3.mapName(YG.V3.requestMap(r.type)) + '</div>' +
        '<div class="rq-reward">💰 +' + comma(r.gold) + ' · 경험 +' + r.exp + ' · 🏮 토벌 시 주점 등장</div>' +
        '<button class="btn gold" data-req="' + r.id + '">출진 ▶</button></div>';
    }) : ['<div class="empty">이번 달 의뢰는 모두 마쳤습니다. 「다음 달」로 새 의뢰를 받으세요.</div>'];
    openPaged({
      cls: 'req-modal',
      head: '<h2 class="m-title">📜 이달의 의뢰 <small>' + S.year + '년 ' + S.month + '월 ' + C.season().icon + '</small></h2><p class="m-sub">내 마을에 새로 들어온 산적·해적·이민족 의뢰 · <b>의뢰가 난 마을에 주둔한 장수만</b> 출전 · 두목을 토벌하면 <b>주점에 등장</b>해 금화로 등용</p>',
      listClass: 'req-list', items: items, foot: '<button class="btn" data-close="1">닫기</button>'
    });
    UI.bindModal(function (ev) {
      const b = ev.target.closest('[data-req]'); if (!b) return;
      UI.closeModal(); openDeploy({ kind: 'request', requestId: b.dataset.req });
    });
  }

  // ---------- 공격 대상 선택 ----------
  function openAttack() {
    const S = C.state();
    const byTo = {};
    C.playerCastles().forEach(function (mc) {
      mc.adj.forEach(function (aid) {
        if (S.castles[aid].owner === S.playerFaction) return;
        if (!byTo[aid]) byTo[aid] = { to: YG.castleById[aid], from: [] };
        byTo[aid].from.push(mc);
      });
    });
    const keys = Object.keys(byTo);
    const items = keys.length ? keys.map(function (kid) {
      const b = byTo[kid], cd = b.to, cs = S.castles[kid], F = YG.FACTIONS[cs.owner];
      const garr = C.castleGarrison(kid), cmd = C.castleCommander(kid);
      const gen = C.castleGenericDefenders(kid, garr.length);
      const names = garr.map(function (x) { return OFF[x].name + (x === cmd ? '★' : ''); }).concat(gen.map(function (g) { return g.name; }));
      const fbtns = b.from.map(function (mc) {
        const g = C.playerGarrison(mc.id);
        return '<button class="btn red sm" data-atk="' + kid + '" data-from="' + mc.id + '"' + (g.length ? '' : ' disabled') + '>' + mc.name + ' 출진 <small>' + g.length + '명</small></button>';
      }).join('');
      return '<div class="atk-card" style="--fc:' + F.color + '">' +
        '<div class="ak-ic">' + YGArt.castleSVG(F.color, { id: kid, size: YG.SIZES[cd.size].rank }) + '</div>' +
        '<div class="ak-main"><b>' + cd.name + ' <small class="size-tag size-' + YG.SIZES[cd.size].rank + '">' + cd.size + '</small></b><span style="color:' + F.light + '">' + C.factionName(cs.owner) + ' · 개발 ' + cs.dev + ' · ' + YG.V3.mapName(YG.V3.fieldMapForCastle(kid)) + '</span>' +
        '<small title="' + names.join(' ').replace(/"/g, '&quot;') + '">주둔 ' + garr.length + '명: ' + names.join(' · ') + '</small>' +
        '<div class="ak-from">' + fbtns + '</div></div></div>';
    }) : ['<div class="empty">지금은 공격할 수 있는 인접 적성이 없습니다.</div>'];
    openPaged({
      cls: 'atk-modal',
      head: '<h2 class="m-title">⚔️ 타 지역 공격</h2><p class="m-sub"><b>출격 성</b>을 고르면 그 성 주둔 장수만 출격 · 적성은 그 성 주둔 장수만 수비 · 야전에서 <b>적 대장★</b> 격파 = 즉시 점령 / <b>적 본진</b> 점령 → 공성전</p>',
      listClass: 'atk-list', items: items, foot: '<button class="btn" data-close="1">닫기</button>'
    });
    UI.bindModal(function (ev) {
      const b = ev.target.closest('[data-atk]'); if (!b || b.disabled) return;
      const gchk = C.canAttackCastle(b.dataset.from, b.dataset.atk);
      if (!gchk.ok) { UI.toast(gchk.why); return; }
      UI.closeModal(); openDeploy({ kind: 'castle', castleId: b.dataset.atk, fromCity: b.dataset.from });
    });
  }
  function openTownPicker() {
    const S = C.state();
    const pcs = C.playerCastles();
    const items = pcs.map(function (cd) {
      const cs = S.castles[cd.id], legId = YG.LEGEND_BY_CASTLE[cd.id], g = C.playerGarrison(cd.id);
      return '<button class="atk-card own" data-town="' + cd.id + '" style="--fc:' + YG.FACTIONS[S.playerFaction].color + '">' +
        '<div class="ak-ic">' + YGArt.castleSVG(YG.FACTIONS[S.playerFaction].color, { id: cd.id, size: YG.SIZES[cd.size].rank }) + '</div>' +
        '<div class="ak-main"><b>' + cd.name + ' <small class="size-tag size-' + YG.SIZES[cd.size].rank + '">' + cd.size + '</small></b><span>개발 ' + cs.dev + '/100 · 상점 ' + C.shopTier(cd.id) + '등급</span>' +
        '<small>전설 ' + ITEMS[legId].name + (cs.dev >= 100 ? ' (해금!)' : '') + ' · 주둔 ' + g.length + '명' + (g.length ? ': ' + g.map(function (id) { return OFF[id].name; }).join('·') : '') + '</small></div><span class="ak-go">입장 ▶</span></button>';
    });
    openPaged({
      cls: 'atk-modal', head: '<h2 class="m-title">🏘️ 내 성 마을</h2><p class="m-sub">들어갈 성 선택 · 큰 도시일수록 좋은 상점·승급재료 · 개발도 100 전설 아이템 · <b>마을 입장은 행동 차감 없음</b></p>',
      listClass: 'atk-list', items: items, foot: '<button class="btn" data-close="1">닫기</button>'
    });
    UI.bindModal(function (ev) {
      const b = ev.target.closest('[data-town]'); if (!b) return;
      UI.closeModal(); enterTown(b.dataset.town);
    });
  }

  // ---------- 출진 장수 직접 선택 (공격 6명 / 수비 10명 · 대장 ★ 직접 지정) ----------
  let deploySel = { kind: null, castleId: null, fromCity: null, requestId: null, ids: [], commanderId: null, invasion: null };
  function powerOf(rt) { const st = C.statsOf(rt); return st.atk + st.def + st.maxHp * 0.3; }
  function openDeploy(cfg) {
    const kind = cfg.kind || 'castle';
    const S0 = C.state();
    // v4.3 — 도로로 이어져 있지 않은 성은 공격 출진 자체를 막고 안내
    if (kind === 'castle' && cfg.fromCity) {
      const g = C.canAttackCastle(cfg.fromCity, cfg.castleId);
      if (!g.ok) { C.sfx('error'); UI.toast(g.why); return; }
    }
    let fromCity = cfg.fromCity || null;
    if (kind === 'castle' && !fromCity) {
      // 출격 성 미지정 → 목표 적성과 도로로 이어진 아군 성 중 주둔 장수가 있는 곳 우선
      const adjMine = C.playerCastles().filter(function (mc) { return mc.adj.indexOf(cfg.castleId) >= 0; });
      const pickMc = adjMine.filter(function (mc) { return C.playerGarrison(mc.id).length; })[0] || adjMine[0];
      fromCity = pickMc ? pickMc.id : null;
    }
    const defCastle = (kind === 'defense') ? (cfg.castleId || (cfg.invasion && cfg.invasion.castleId) || (S0.pendingInvasion && S0.pendingInvasion.castleId)) : null;
    // v4.3 — 마을 의뢰는 의뢰가 들어온 성(request.castleId)의 주둔 장수만 출전
    const req0 = (kind === 'request') ? S0.requests.filter(function (r) { return r.id === cfg.requestId; })[0] : null;
    const reqCastle = req0 ? (cfg.castleId || req0.castleId || null) : null;
    deploySel = {
      kind: kind, castleId: reqCastle || cfg.castleId || defCastle || null, fromCity: fromCity, requestId: cfg.requestId || null, ids: [], commanderId: null,
      invasion: cfg.invasion || (kind === 'defense' ? S0.pendingInvasion : null)
    };
    renderDeploy();
  }
  UI.openDeploy = openDeploy;
  function deployMax() { return deploySel.kind === 'defense' ? YG.MAX_DEFENDERS : YG.MAX_ATTACKERS; }
  function deployEligible() {
    const cid = deploySel.kind === 'defense' ? (deploySel.castleId || (deploySel.invasion && deploySel.invasion.castleId)) : deploySel.castleId;
    return C.deployCandidates(deploySel.kind, cid, deploySel.fromCity);
  }
  function deploySourceName() {
    if (deploySel.kind === 'defense') { const id = deploySel.castleId || (deploySel.invasion && deploySel.invasion.castleId); return id ? YG.castleById[id].name : ''; }
    if (deploySel.kind === 'castle') return deploySel.fromCity ? YG.castleById[deploySel.fromCity].name : '';
    if (deploySel.kind === 'request') { return deploySel.castleId && YG.castleById[deploySel.castleId] ? YG.castleById[deploySel.castleId].name : ''; }
    return '';
  }
  function deployEnemyInfo(attackerN) {
    const S = C.state();
    if (deploySel.kind === 'castle') {
      const id = deploySel.castleId, cd = YG.castleById[id], cs = S.castles[id], F = YG.FACTIONS[cs.owner];
      // v4.9 — 수비군 편성안(초반 완화 포함)을 화면과 전투가 같은 함수로 계산
      const plan = C.castleDefensePlan(id, Math.max(1, attackerN || 3));
      const garr = plan.officers, cmd = garr[0], gen = plan.generics;
      const list = garr.map(function (x) { const o = OFF[x], r = S.officers[x]; return o.name + (x === cmd ? '★' : '') + ' Lv' + r.lv + ' ' + YG.classOf(r.line, r.tier).name; }).concat(gen.map(function (g) { return g.name + ' Lv' + g.lv; }));
      const fromName = deploySel.fromCity ? YG.castleById[deploySel.fromCity].name : null;
      const earlyTxt = plan.trimmed ? ' <i class="dp-early">초반 완화 ' + plan.fullTotal + '→' + plan.total + '명</i>' : (plan.early ? ' <i class="dp-early">초반 완화</i>' : '');
      return '<div class="dp-target" style="--fc:' + F.color + '"><div class="dt-ic">' + YGArt.castleSVG(F.color, { id: id, size: YG.SIZES[cd.size].rank }) + '</div><div><b>' + (fromName ? fromName + ' 출격 → ' : '') + cd.name + ' 공략전 <small class="size-tag size-' + YG.SIZES[cd.size].rank + '">' + cd.size + '</small></b><small>' + C.factionName(cs.owner) + ' · 개발도 ' + cs.dev + ' · 1단계 야전장(' + YG.V3.mapName(YG.V3.fieldMapForCastle(id)) + ') → 2단계 공성전(' + YG.V3.mapName(YG.V3.siegeMapForCastle(id)) + ') · 수비: <b>' + cd.name + ' ' + plan.total + '명</b>' + earlyTxt + '</small><small class="dt-route">점령 경로: <b>적 대장(★) 격파 = 즉시 점령</b> / <b>적 본진(붉은 깃발) 점령 = 2단계 공성전</b> → 공성전에서 대장 격파 또는 본진 점령</small><div class="dt-list">' + list.join(' · ') + '</div></div></div>';
    }
    if (deploySel.kind === 'defense') {
      const inv = deploySel.invasion, id = deploySel.castleId || (inv && inv.castleId);
      const cd = YG.castleById[id], cs = S.castles[id], F = YG.FACTIONS[inv ? inv.faction : 'free'];
      const from = inv && inv.fromId ? YG.castleById[inv.fromId] : null;
      const list = (inv ? inv.enemies : []).map(function (e) { return (e.officerId ? OFF[e.officerId].name : e.name) + ' Lv' + e.lv; });
      return '<div class="dp-target def" style="--fc:' + F.color + '"><div class="dt-ic">' + YGArt.castleSVG(F.color, { id: id, size: YG.SIZES[cd.size].rank }) + '</div><div><b>🛡 ' + cd.name + ' 수비전</b><small>' + C.factionName(inv ? inv.faction : cs.owner) + (from ? ' (' + from.name + ' 주둔군)' : '') + '의 침공! · 수비 보너스: 아군 방어 +15% · 최대 <b>10명</b> 편성 · 수비 후보: <b>' + cd.name + ' 주둔 장수만</b></small><div class="dt-list">' + list.join(' · ') + '</div></div></div>';
    }
    const req = S.requests.filter(function (r) { return r.id === deploySel.requestId; })[0];
    if (!req) return '';
    const reqTag = req.named
      ? '네임드 출현: <b>' + esc(req.leaderName) + '</b>' + (req.homeLabel ? ' (연고지 ' + esc(req.homeLabel) + ')' : '')
      : esc(req.leaderTag || '일반 두목 (무명 장수)');
    const reqCastleName = deploySel.castleId && YG.castleById[deploySel.castleId] ? YG.castleById[deploySel.castleId].name : (req.castleName || '');
    return '<div class="dp-target" style="--fc:#b0712f"><div><b>' + esc(req.title) + '</b><small>' + req.typeName + ' · 적 ' + req.enemies.length + '명 · 두목 ' + esc(req.leaderName) + ' Lv' + req.leaderLv + ' · 지형 ' + YG.V3.mapName(YG.V3.requestMap(req.type)) + (reqCastleName ? ' · <b>' + esc(reqCastleName) + ' 마을 의뢰</b>' : '') + '</small><div class="dt-list rq-tagline ' + (req.named ? 'named' : 'generic') + '">' + reqTag + ' · 토벌하면 주점에 등장!</div><div class="dt-list">보상: 금화 +' + comma(req.gold) + ' · 경험 +' + req.exp + ' · 출전: <b>' + esc(reqCastleName || '이 성') + ' 주둔 장수만</b></div></div></div>';
  }
  // v4.2 — 수비 출진 모달을 닫으면(취소·배경 클릭) 침공 프롬프트를 다시 띄운다 — pendingInvasion이 남아 침공이 사라지는 치트 방지
  let deploySortie = false;
  function deployCloseGuard() {
    if (deploySortie) { deploySortie = false; return; }
    const S = C.state();
    if (S && S.pendingInvasion && UI.currentScreen() === 'map') {
      setTimeout(function () {
        const ov = document.getElementById('ov-modal');
        if ((!ov || !ov.classList.contains('on')) && C.state() && C.state().pendingInvasion && UI.currentScreen() === 'map') openDefensePrompt();
      }, 60);
    }
  }
  // v4.9 — 출진 실행(전력 경고 확인 뒤에도 같은 경로) — 수비 출진 취소 가드 유지
  function launchSortie(cfg) {
    deploySortie = true;
    UI.closeModal();
    C.sfx('drum');
    YG.Battle.start(cfg);
    if (deploySel.kind === 'defense' && UI.currentScreen() === 'map') {
      deploySortie = false;
      setTimeout(function () { const ov = document.getElementById('ov-modal'); const S2 = C.state(); if (S2 && S2.pendingInvasion && (!ov || !ov.classList.contains('on'))) openDefensePrompt(); }, 80);
    }
  }
  function renderDeploy() {
    const S = C.state();
    const max = deployMax();
    const keepPage = UI._pager ? UI._pager.page : 0;
    const eligible = deployEligible();
    const inEligible = function (id) { return eligible.indexOf(id) >= 0; };
    const offs = C.playerOfficers().slice().sort(function (a, b) {
      const ea = inEligible(a.id) ? 1 : 0, eb = inEligible(b.id) ? 1 : 0;
      return (eb - ea) || (powerOf(b) - powerOf(a));
    });
    const sel = deploySel.ids.filter(inEligible);
    deploySel.ids = sel;
    if (sel.length && sel.indexOf(deploySel.commanderId) < 0) deploySel.commanderId = sel[0];
    if (!sel.length) deploySel.commanderId = null;
    const items = offs.map(function (rt) {
      const o = OFF[rt.id], st = C.statsOf(rt), idx = sel.indexOf(rt.id), on = idx >= 0, isCmd = deploySel.commanderId === rt.id;
      if (!inEligible(rt.id)) {
        const loc = C.officerCity(rt) ? YG.castleById[C.officerCity(rt)].name : '없음';
        return '<button class="dp-card off" data-pick-off="' + rt.id + '" disabled aria-disabled="true">' +
          '<span class="dp-check">—</span>' +
          '<span class="dp-port">' + YGArt.portraitSVG(rt.id, o) + '</span>' +
          '<b>' + o.name + '</b><small>Lv' + rt.lv + ' ' + st.cls.name + '</small><small class="dp-other">' + loc + '</small></button>';
      }
      return '<button class="dp-card' + (on ? ' on' : '') + (isCmd ? ' cmd' : '') + '" data-pick="' + rt.id + '">' +
        '<span class="dp-check">' + (on ? '✔' : '') + '</span>' +   /* v4.10 — 대장 ★는 이름 옆 '★ 대장' 배지 1곳에만 */
        '<span class="dp-port">' + YGArt.portraitSVG(rt.id, o) + '</span>' +
        '<span class="dp-namerow"><b>' + o.name + '</b>' + (isCmd ? '<i class="dp-cmd">★ 대장</i>' : '') + '</span>' +
        '<small>Lv' + rt.lv + ' ' + st.cls.name + '</small><small class="dp-stats">지' + st.int + '·MP' + st.maxMp + '·병' + st.maxHp + '</small>' +
        (on && !isCmd ? '<i class="dp-cmd-btn" data-cmd="' + rt.id + '">☆ 대장 지정</i>' : '') + '</button>';
    });
    const cmdOff = deploySel.commanderId ? OFF[deploySel.commanderId] : null;
    const srcName = deploySourceName();
    const isReq = deploySel.kind === 'request';
    // v4.9 — 출진 전 권장 전력 비교(아군 전력 vs 적 예상 전력 · 초반 완화 반영). 선택 전에는 출진 가능 전원 기준
    const selForPower = sel.length ? sel : eligible.slice(0, max);
    const est = (selForPower.length || deploySel.kind === 'defense' || deploySel.kind === 'request') ? C.estimateBattlePower({ kind: deploySel.kind, castleId: deploySel.castleId, fromCity: deploySel.fromCity, requestId: deploySel.requestId, allyIds: selForPower, invasion: deploySel.invasion }) : null;
    const powerBox = est ? ('<div class="dp-power k-' + est.verdict + '" data-pw-verdict="' + est.verdict + '" data-pw-pct="' + est.pct + '">' +
      '<div class="pw-top"><span>⚔ 권장 전력</span><span>아군 <b>' + comma(est.allyPower) + '</b> (' + est.allyN + '명' + (deploySel.kind === 'defense' ? ' · 수비 +15% 반영' : '') + ')</span><span>vs 적 <b>' + comma(est.enemyPower) + '</b> (' + est.enemyN + '명)</span><span>' + est.pct + '%</span></div>' +
      '<div class="pw-bar"><i style="width:' + Math.max(6, Math.min(100, Math.round(est.pct / 1.5))) + '%"></i></div>' +
      '<div class="pw-verdict">' + est.label + '</div><div class="pw-tip">' + est.tip + (sel.length ? '' : ' (아직 선택 전 — 출진 가능 장수 전원 기준)') + '</div></div>') : '';
    const head = '<h2 class="m-title">' + (deploySel.kind === 'defense' ? '🛡 수비 출진' : '⚔ 출진 장수') + (srcName ? ' — ' + srcName : '') + ' <small class="dp-max">최대 ' + max + '명</small></h2>' + deployEnemyInfo(selForPower.length) + powerBox +
      '<div class="dp-scope">주둔 장수만 출전 (' + eligible.length + '명)' + (eligible.length ? ': ' + eligible.map(function (id) { return OFF[id].name; }).join(' · ') : '') + '</div>' +
      (eligible.length ? '' : '<div class="dp-warn">' + (deploySel.kind === 'defense' ? '주둔 장수가 없습니다 — 이 성을 빼앗깁니다.' : '주둔 장수가 없습니다. 「🔀 장수 이동」으로 배치하거나 다른 인접 성에서 출진하세요.') + '</div>') +
      '<div class="dp-cmd-bar">' + (cmdOff ? '대장: <b>' + cmdOff.name + '</b>' : '장수를 고르면 첫 번째가 대장') + ' · <small>누르면 체크 · 카드의 ☆ 대장 지정으로 대장 변경</small></div>';
    const foot = '<span class="dp-count">출진 ' + sel.length + ' / ' + max + '</span>' +
      '<button class="btn gold big" id="btn-sortie"' + (sel.length ? '' : ' disabled') + '>' + (deploySel.kind === 'defense' ? '수비 개시 🛡' : '전투 개시 ⚔') + '</button>' +
      (deploySel.kind === 'defense' ? '<button class="btn" data-def-back="1">취소</button>' : '<button class="btn" data-close="1">취소</button>');
    openPaged({ cls: 'deploy-modal', head: head, listClass: 'dp-grid', items: items, foot: foot, page: keepPage, dismiss: deploySel.kind !== 'defense', onClose: deploySel.kind === 'defense' ? deployCloseGuard : null });
    UI.bindModal(function (ev) {
      if (ev.target.closest('[data-def-back]')) { UI.closeModal(); return; }
      const cb = ev.target.closest('[data-cmd]');
      if (cb) {
        const cid = cb.dataset.cmd;
        if (deploySel.ids.indexOf(cid) >= 0) { deploySel.commanderId = cid; C.sfx('select'); renderDeploy(); }
        return;
      }
      const p = ev.target.closest('[data-pick]');
      if (p) {
        const id = p.dataset.pick, i = deploySel.ids.indexOf(id);
        if (deployEligible().indexOf(id) < 0) return;
        if (i >= 0) { deploySel.ids.splice(i, 1); if (deploySel.commanderId === id) deploySel.commanderId = deploySel.ids[0] || null; }
        else {
          if (deploySel.ids.length >= deployMax()) { UI.toast('최대 ' + deployMax() + '명까지 출진할 수 있습니다' + (deploySel.kind === 'defense' ? ' (수비)' : ' (공격)')); return; }
          deploySel.ids.push(id);
          if (!deploySel.commanderId) deploySel.commanderId = id;
        }
        C.sfx('click'); renderDeploy(); return;
      }
      const s2 = ev.target.closest('#btn-sortie');
      if (s2) {
        const cfg = {
          kind: deploySel.kind, castleId: deploySel.castleId, fromCity: deploySel.fromCity, requestId: deploySel.requestId,
          allyIds: deploySel.ids.slice(), commanderId: deploySel.commanderId || deploySel.ids[0],
          invasion: deploySel.invasion
        };
        if (!cfg.allyIds.length) return;
        // v4.9 — 첫 출진 전 권장 전력 비교 경고: 열세(85% 미만)면 한 번 더 확인한다
        const est2 = C.estimateBattlePower(cfg);
        if (est2 && est2.ratio < 0.85) {
          UI.modal('<div class="confirm power-confirm"><b>⚠ 전력 ' + (est2.verdict === 'danger' ? '매우 불리' : '열세') + ' — 정말 출진하시겠습니까?</b><br>' +
            '아군 <b>' + comma(est2.allyPower) + '</b> (' + est2.allyN + '명) vs 적 <b>' + comma(est2.enemyPower) + '</b> (' + est2.enemyN + '명) · <b>' + est2.pct + '%</b><br>' +
            '<small>' + est2.label + ' — ' + est2.tip + '</small></div>' +
            '<div class="m-btns"><button class="btn gold" id="pw-go">그래도 출진 ⚔</button><button class="btn" id="pw-back">돌아가서 다시 편성</button></div>', { cls: 'res-modal' });
          UI.bindModal(function (ev2) {
            if (ev2.target.closest('#pw-go')) { launchSortie(cfg); }
            else if (ev2.target.closest('#pw-back')) { renderDeploy(); }
          });
          return;
        }
        launchSortie(cfg);
      }
    });
  }
  // 적 침공 알림 → 수비 출진
  function openDefensePrompt() {
    const S = C.state(), inv = S.pendingInvasion; if (!inv) return;
    const cd = YG.castleById[inv.castleId], from = YG.castleById[inv.fromId], F = YG.FACTIONS[inv.faction];
    const list = (inv.enemies || []).map(function (e) { return (e.officerId ? OFF[e.officerId].name : e.name) + ' Lv' + e.lv; });
    UI.modal('<div class="res-head lose"><h2>🚨 ' + cd.name + ' 침공!</h2><p>' + C.factionName(inv.faction) + (from ? ' (' + from.name + ')' : '') + '이(가) ' + cd.name + '을(를) 공격해 왔다!</p></div>' +
      '<div class="dp-target def" style="--fc:' + F.color + '"><div><b>침공군</b><small>' + list.join(' · ') + '</small></div></div>' +
      '<p class="m-sub">수비전은 <b>' + cd.name + ' 주둔 장수만</b> 참전하며 <b>최대 10명</b>까지 편성할 수 있고, 아군 <b>방어 +15%</b> 보너스가 있습니다. 지면 이 성을 빼앗깁니다.</p>' +
      '<div class="m-btns"><button class="btn gold big" id="btn-defend">🛡 수비 출진 (최대 10명)</button></div>', { cls: 'res-modal', dismiss: false });
    UI.bindModal(function (ev) {
      const b = ev.target.closest('#btn-defend'); if (!b) return;
      UI.closeModal();
      openDeploy({ kind: 'defense', castleId: inv.castleId, invasion: inv });
    });
  }
  UI.openDefensePrompt = openDefensePrompt;
  UI.deploySel = function () { return deploySel; };

  // ---------- v4.7: 장수 이동(다중 선택 일괄 이동) — 같은 성의 아군 장수를 인접 아군 성으로 한 번에 ----------
  //   흐름: ① 출발 성 → ② 도착 성(인접 아군 성) → ③ 장수 체크 다중 선택(페이지 넘김에도 선택 유지)
  //   → 「선택한 N명 이동 (행동 1)」. 몇 명을 옮겨도 행동 1 소모(실패·0명 선택 시 0).
  let mvState = null;   // { step: 1|2|3, from, to, sel: { id: true } }
  function mvGarrison(from) { return C.playerGarrison(from).slice(); }
  function mvSelIds(from) { const g = mvGarrison(from); return g.filter(function (id) { return !!(mvState && mvState.sel[id]); }); }
  function renderOfficerMove() {
    const S = C.state(); if (!S || !mvState) return;
    const actLeft = S.actions.left, actMax = S.actions.max;
    const actWarn = actLeft <= 0 ? '<div class="mv-note warn">이번 달 행동 소진 — 다음 달에 이동할 수 있습니다.</div>' : '';

    // ── ① 출발 성 선택 ──
    if (mvState.step === 1) {
      const pcs = C.playerCastles();
      const head = '<div class="mv-h">① 출발 성 선택</div><div class="mv-sub">🔀 장수 이동 · <b>행동 1</b>(남은 <b>' + actLeft + '/' + actMax + '</b>) · 여러 명을 골라 한 번에 옮깁니다</div>' + actWarn;
      const items = [];
      if (pcs.length < 2) items.push('<div class="empty">아군 성이 2곳 이상일 때 이동할 수 있습니다.</div>');
      else {
        pcs.forEach(function (c) {
          const g = C.playerGarrison(c.id), adj = C.adjacentAllyCities(c.id);
          const can = g.length > 0 && adj.length > 0 && actLeft > 0;
          const why = !g.length ? '주둔 장수 없음' : (!adj.length ? '인접 아군 성 없음' : (actLeft <= 0 ? '행동 소진' : '주둔 ' + g.length + '명 · 인접 아군 ' + adj.length + '곳'));
          items.push('<button class="mv-dest mv-from" data-mv-from="' + c.id + '"' + (can ? '' : ' disabled') + '><span><b>' + c.name + '</b> <small>' + c.size + '</small></span><small>' + why + ' →</small></button>');
        });
      }
      openPaged({ cls: 'mv-modal', head: head, listClass: 'mv-dest-list', items: items, foot: '<button class="btn" data-close="1">닫기</button>' });
      UI.bindModal(function (ev) {
        const b = ev.target.closest('[data-mv-from]');
        if (b && !b.disabled) { mvState.from = b.dataset.mvFrom; mvState.to = null; mvState.sel = {}; mvState.step = 2; C.sfx('select'); renderOfficerMove(); }
      });
      return;
    }

    // ── ② 도착 성 선택(인접 아군 성) ──
    if (mvState.step === 2) {
      const from = YG.castleById[mvState.from];
      const dests = C.adjacentAllyCities(mvState.from);
      const head = '<div class="mv-h">② 도착 성 선택 <small>' + from.name + ' 출발</small></div>' +
        '<div class="mv-sub">' + from.name + ' 주둔 <b>' + C.playerGarrison(mvState.from).length + '명</b> · 도로로 이어진 인접 아군 성으로만 · <b>행동 1</b>(남은 ' + actLeft + '/' + actMax + ')</div>' + actWarn +
        (!dests.length ? '<div class="mv-note">인접한 아군 성 없음 — 이동할 수 없습니다.</div>' : '');
      const items = dests.map(function (cid) {
        const c = YG.castleById[cid], gn = C.playerGarrison(cid).length;
        return '<button class="mv-dest" data-mv-dest="' + cid + '"' + (actLeft <= 0 ? ' disabled' : '') + '><span><b>' + c.name + '</b> <small>' + c.size + '</small></span><small>주둔 ' + gn + '명 · 행동 1 →</small></button>';
      });
      if (!items.length) items.push('<div class="empty">이동할 수 있는 성이 없습니다.</div>');
      openPaged({ cls: 'mv-modal', head: head, listClass: 'mv-dest-list', items: items, foot: '<button class="btn" data-mv-back="1">◀ 출발 성</button><button class="btn" data-close="1">닫기</button>' });
      UI.bindModal(function (ev) {
        const d = ev.target.closest('[data-mv-dest]');
        if (d && !d.disabled) { mvState.to = d.dataset.mvDest; mvState.sel = {}; mvState.step = 3; C.sfx('select'); renderOfficerMove(); }
        const bk = ev.target.closest('[data-mv-back]');
        if (bk) { mvState.step = 1; mvState.to = null; mvState.sel = {}; renderOfficerMove(); }
      });
      return;
    }

    // ── ③ 장수 체크 다중 선택(페이지를 넘겨도 선택 유지) ──
    const fromCd = YG.castleById[mvState.from], toCd = YG.castleById[mvState.to];
    const g = mvGarrison(mvState.from), n = g.length;
    const selN = Object.keys(mvState.sel).length;
    const head = '<div class="mv-h">③ 이동할 장수 선택 <small>' + fromCd.name + ' → ' + toCd.name + '</small></div>' +
      '<div class="mv-sub">' + fromCd.name + ' 주둔 <b>' + n + '명</b> · ' + toCd.name + ' 주둔 <b>' + C.playerGarrison(mvState.to).length + '명</b> · 행동 <b>1</b>(남은 ' + actLeft + '/' + actMax + ')</div>' +
      '<div class="mv-tools"><button class="btn sm" data-mv-all="1">전체 선택</button><button class="btn sm" data-mv-none="1">선택 해제</button><span class="mv-count" id="mv-count">선택 <b>' + selN + '</b>명</span></div>' +
      '<div class="mv-warn" id="mv-warn"' + (selN === n && n > 0 ? '' : ' hidden') + '>출발 성 ' + fromCd.name + ' 주둔이 0명(빈 성)이 됩니다</div>' + actWarn;
    const items = g.map(function (id) {
      const rt = S.officers[id], o = OFF[id], st = C.statsOf(rt), on = !!mvState.sel[id];
      return '<button class="mv-opt' + (on ? ' on' : '') + '" data-mv-opt="' + id + '" role="checkbox" aria-checked="' + (on ? 'true' : 'false') + '"' + (actLeft <= 0 ? ' disabled' : '') + '>' +
        '<span class="mv-chk" aria-hidden="true">' + (on ? '✓' : '') + '</span>' +
        '<span class="mv-port">' + YGArt.portraitSVG(id, o) + '</span>' +
        '<span class="mv-opt-tx"><b>' + o.name + '</b><small>Lv' + rt.lv + ' ' + st.cls.name + ' · 무력 ' + o.war + ' · 지력 ' + o.int + ' · 통솔 ' + o.lead + '</small></span></button>';
    });
    if (!items.length) items.push('<div class="empty">주둔 장수가 없습니다.</div>');
    const paged = openPaged({ cls: 'mv-modal', head: head, listClass: 'mv-opt-list', items: items,
      foot: '<button class="btn" data-mv-back="1">◀ 도착 성</button><button class="btn gold mv-go" id="mv-go" data-mv-go="1"' + (selN ? '' : ' disabled') + '>선택한 ' + selN + '명 이동 (행동 1)</button><button class="btn" data-close="1">닫기</button>' });
    function syncMvUI() {
      const c = mvSelIds(mvState.from).length;
      const cnt = $('#mv-count'); if (cnt) cnt.innerHTML = '선택 <b>' + c + '</b>명';
      const warn = $('#mv-warn'); if (warn) warn.hidden = !(c === n && n > 0);
      const go = $('#mv-go'); if (go) { go.disabled = !c || actLeft <= 0; go.textContent = '선택한 ' + c + '명 이동 (행동 1)'; }
    }
    function paintOpts() {
      Array.prototype.forEach.call(paged.root.querySelectorAll('[data-mv-opt]'), function (b) {
        const on = !!mvState.sel[b.dataset.mvOpt];
        b.classList.toggle('on', on); b.setAttribute('aria-checked', on ? 'true' : 'false');
        const chk = b.querySelector('.mv-chk'); if (chk) chk.textContent = on ? '✓' : '';
      });
    }
    UI.bindModal(function (ev) {
      const opt = ev.target.closest('[data-mv-opt]');
      if (opt && !opt.disabled) {
        const id = opt.dataset.mvOpt;
        if (mvState.sel[id]) delete mvState.sel[id]; else mvState.sel[id] = true;
        paintOpts(); C.sfx('select'); syncMvUI(); return;
      }
      if (ev.target.closest('[data-mv-all]')) { mvState.sel = {}; g.forEach(function (id) { mvState.sel[id] = true; }); paintOpts(); C.sfx('select'); syncMvUI(); return; }
      if (ev.target.closest('[data-mv-none]')) { mvState.sel = {}; paintOpts(); C.sfx('click'); syncMvUI(); return; }
      if (ev.target.closest('[data-mv-back]')) { mvState.step = 2; mvState.sel = {}; renderOfficerMove(); return; }
      const go = ev.target.closest('[data-mv-go]');
      if (go && !go.disabled) {
        const ids = mvSelIds(mvState.from);
        if (!ids.length) { UI.toast('이동할 장수를 선택하세요'); return; }
        const r = C.moveOfficers(ids, mvState.to);
        if (r.ok) {
          const sum = r.count === 1 ? r.name : (r.names.slice(0, 3).join('·') + ' 등 ' + r.count + '명');
          UI.toast(sum + ' ' + r.fromName + '→' + r.toName + ' (행동 1 · 남은 ' + r.actionsLeft + '/' + actMax + ')');
          C.sfx('move');
          mvState = null;
          UI.closeModal();
          renderMap();
        } else { UI.toast(r.why); syncMvUI(); }
      }
    });
  }
  function openOfficerMove(focusCity) {
    const S = C.state(); if (!S) return;
    // 성 정보 창에서 열면 그 성을 출발 성으로 바로 ② 도착 성 선택부터
    if (focusCity && S.castles[focusCity] && S.castles[focusCity].owner === S.playerFaction) mvState = { step: 2, from: focusCity, to: null, sel: {} };
    else mvState = { step: 1, from: null, to: null, sel: {} };
    renderOfficerMove();
  }
  UI.openOfficerMove = openOfficerMove;
  UI.renderOfficerMove = renderOfficerMove;

  // ---------- 다음 달 · 저장 · 메뉴 · 도움말 ----------
  function onNextMonth() {
    const S = C.state(), inc = C.totalIncome();
    const nm = S.month === 12 ? (S.year + 1) + '년 1월' : S.year + '년 ' + (S.month + 1) + '월';
    const nsea = C.seasonOf(S.month === 12 ? 1 : S.month + 1);
    UI.confirm('한 턴이 지나 <b>' + nm + ' (' + nsea.icon + ' ' + nsea.name + ')</b>로 넘어갑니다.<br><br>예상 수입 <b>+' + comma(inc) + ' 금화</b> · 행동 횟수 <b>' + YG.ACTIONS_PER_MONTH + '회</b>로 회복<br>새 의뢰 3건이 들어오고, 남은 의뢰는 사라집니다.<br><small>달이 넘어가면 자동 저장됩니다. 수동 저장은 「⋯ 기능 → 💾 저장」.</small>', function () {
      const inc2 = C.advanceMonth();
      if (C.autosave) C.autosave();   // v4.5 — 월 전환 자동 저장
      renderMap();
      const wnews = (S.wanderNews && S.wanderNews.length) ? ' · 📜 ' + S.wanderNews[0] : '';
      UI.toast(S_yearMonth() + ' (' + C.season().name + ') — 수입 +' + comma(inc2) + '금화 · 행동 회복 · 새 의뢰' + wnews);
      C.sfx('coin');
      const due = C.jailDue();
      if (due.length && !S.pendingInvasion) UI.toast('🔒 ' + OFF[due[0].id].name + '이(가) 옥중 1년을 채웠다 — 감옥 탭에서 해방/처형을 정하세요');
    }, '다음 달 ▶');
  }
  function S_yearMonth() { const S = C.state(); return S.year + '년 ' + S.month + '월'; }

  const HELP_HTML = '<div class="help-top"><h2 class="m-title">📖 가바보영걸삼국 v4.9 — 게임 방법</h2><button class="btn sm help-close" data-close="1" aria-label="도움말 닫기">✕ 닫기</button></div>' +
    '<div class="help">' +
    '<h4>흐름 (한 턴 = 한 달)</h4><ol><li>타이틀 <b>새로 시작</b> → 오프닝 → <b>시나리오 7종</b>(184 황건의 난 · 190 반동탁 연합 · 194 군웅할거 · 200 관도대전 · 208 적벽대전 · 214 익주 평정 · 220 삼국정립) → <b>세력(군주) 선택</b> → 중국지도(42성).</li>' +
    '<li><b>v2.8 모든 군주 선택 해금</b>: 시나리오마다 성을 가진 <b>모든 세력의 군주</b>를 고를 수 있습니다 — 184·190·194년은 12~13세력 전부(유비·조조·원소·공손찬·동탁·유표·손권·원술·마등·장로·유장·사섭, 194년은 여포·이각군 포함), 200년 9세력, 208년 7세력, 214년 5세력, 220년 위·촉·오 3세력. 세력이 작으면 성·장수가 적어 난도가 높습니다(예: 사섭군 1성 1명, 동탁군 194년은 이각이 군주 승계).</li>' +
    '<li>모든 장수는 <b>Lv.1</b>에서 출발. <b>다음 달 ▶</b>을 누르면 정확히 <b>1개월</b>이 지나고(계절: 봄·여름·가을·겨울), 성 수입과 함께 <b>행동 횟수 ' + YG.ACTIONS_PER_MONTH + '회</b>가 회복됩니다.</li>' +
    '<li>행동 횟수는 <b>실제 행동(구입·판매·투자·승급·등용·병종변경) 1회에 1</b>씩만 차감되고, <b>마을 입장만으로는 차감되지 않습니다.</b> <b>상점 구입은 구입창을 닫기 전까지 몇 명·몇 개를 사도 1턴만</b> 소모합니다(아무것도 안 사고 나가면 0턴 · 행동이 0이면 구매 불가).</li></ol>' +
    '<h4>중국 전역 42성 · 4단계</h4><p><b>대도시 8 · 중도시 12 · 중소도시 12 · 소도시 10</b> — <b>소도시</b>(상점 1등급) · <b>중소도시</b>(2등급) · <b>중도시</b>(3등급 · 2차 승급재료 · 병종 전환서) · <b>대도시</b>(4등급 · 3차 고급 승급재료). 지도는 <b>＋/－/내 성/전체</b> 버튼이나 드래그(마우스·손가락)·핀치로 확대·이동할 수 있고, 시작하면 <b>내 수도</b>가 화면 중심에 오며 「전체」는 42성 판도를 점으로 간략히 보여 줍니다. 도시 이름 옆 <b>숫자 원형 배지</b>는 그 성의 주둔 장수 수입니다.</p>' +
    '<h4>병종 33종 (11계열 × 3단계)</h4><p>보병 · 창병 · 방패병 · 경기병 · 돌격기병 · 궁병 · 궁기병 · 공성병(투석차→발석거→벽력거) · 책사 · 무도가 · 수송병(수송병→보급대→군수대).</p>' +
    '<h4>병종 상성 (v2.2 재설계)</h4><table class="aff-table"><tr><th>공격 병종</th><th>▲ 우위</th><th>▼ 불리</th></tr>' +
    YG.AFFINITY_ROWS.map(function (r) { return '<tr><td>' + r[0] + '</td><td>' + r[1] + '</td><td>' + r[2] + '</td></tr>'; }).join('') + '</table>' +
    '<p>발석차(공성)는 <b>원거리 포격(거리 2 이상)</b>에서는 전 병종에 +25%(방패 +35%)로 강하지만, <b>근접전(거리 1)</b>에서는 주는 피해 -45%, 받는 피해 +45%로 매우 약합니다.</p>' +
    '<h4>병종별 이동력 · 공격 사거리 · 책략 사거리 (v3.8 이동력 교체)</h4>' +
    '<table class="aff-table cl-bal-table"><tr><th>계열 (1→2→3차)</th><th>이동</th><th>공격 사거리</th><th>책략 사거리 (적 / 지원 / 자신)</th></tr>' +
    YG.CLASS_LINES.map(function (L) {
      const rg = L.range.map(function (r, i) { return C.rangeLabel(L.minRng[i], r); }).join(' / ');
      const mv = L.move.join(' / ');
      const en = [], sup = [], slf = [];
      L.skillTree.forEach(function (e) { const s = YG.STRATEGIES[e.id]; if (s.target === 'enemy') en.push(s.range); else if (s.target === 'ally') sup.push(s.range); else slf.push(s.range); });
      const band = function (a) { if (!a.length) return ''; const lo = Math.min.apply(null, a), hi = Math.max.apply(null, a); return lo === hi ? (lo + '칸') : (lo + '~' + hi + '칸'); };
      const parts = []; if (en.length) parts.push('적 ' + band(en)); if (sup.length) parts.push('지원 ' + band(sup)); if (slf.length) parts.push('자신 0');
      return '<tr><td>' + L.name + ' (' + L.titles.join('→') + ')</td><td>' + mv + '칸</td><td>' + rg + '칸</td><td>' + (parts.join(' · ') || '—') + '</td></tr>';
    }).join('') + '</table>' +
    '<p><b>이동력</b>은 기병(경기병·돌격기병 4→3칸 · 궁기병 4칸)이 가장 빠르고, 단병·무도가 3칸, 보병(중보병·친위대)·창병·궁병·책사·방패병(철벽병·호위대) 2칸, <b>수송병(보급대·군수대)·발석차(공성) 1칸</b>이 가장 느립니다. 1칸 병종도 숲·계단에는 한 칸 들어갈 수 있습니다. 전장 최대 턴은 <b>60턴</b>입니다.</p>' +
    '<p><b>공격 사거리</b>는 <b>최소~최대</b>로 표시합니다. <b>궁병(2~3칸)</b>과 <b>공성병 — 투석차·발석거(2~4칸), 벽력거(2~5칸)</b>은 <b>인접 1칸이 사각지대</b>라서 공격도 반격도 못 합니다. <b>창병(1~2칸)</b>과 <b>중장 방패병(철벽병·호위대, 1~2칸)</b>은 한 칸 떨어진 적을 찔러 반격합니다. <b>책사</b>는 1차 1칸 · 2차 참모·3차 군사 1~2칸, <b>수송대</b>는 1칸이며, 책사·수송대·공성병은 <b>반격하지 않습니다</b>(책사의 주력은 책략). 궁기병은 1~2칸 기동 사격으로 반격에 강합니다.</p>' +
    '<p><b>책략 사거리</b>: 책사 3~4칸(1차 화계·수계·낙석·혼란·허위 3칸 → 2차 중화계·중수계·중낙석·번개·대혼란·대허위 4칸 → 3차 대화계·대수계·대낙석·천벌 4칸+3차 보정) · 궁병/궁기병 화살·견제 2~3칸 · 수송 보급·치유 1~2칸 · 무장 계열은 자가 강화 <b>0칸(자신)</b>·인접 지원 1칸 · 공성병 포격(파성 포격·맹화 포격) 4칸. <b>3차 병종</b>은 책략 사거리 +1칸(벽력거 포격 5칸, 군사 대화계 5칸).</p>' +
    '<h4>지력·병종 기반 MP 와 레벨별 책략 해금·진화</h4><ul>' +
    '<li>최대 MP는 <b>지력과 병종 계열</b>로 정해집니다. Lv.1 기준 — 책사 45~60 · 수송대 40~50 · 보병/창/방패/궁병/공성 15~25 · 무력형 기병/무도가 8~16. 지력이 낮은 장비(Lv.1 MP 11)는 제갈량(Lv.1 MP 58)의 40%도 안 됩니다.</li>' +
    '<li><b>Lv.1에는 기본 책략 1~2개만</b> 보유하고, 레벨이 오르면 새 책략이 해금되며 기존 책략이 <b>상위 티어로 진화</b>합니다 (위력·사거리·MP 상승).</li>' +
    '<li><b>책사</b>: Lv.1 화계·수계 → Lv.5 낙석·혼란 → Lv.8 <b>중화계·중수계</b> → Lv.12 허위·번개 → Lv.16 <b>대화계·대수계</b>·중낙석 → Lv.22 대낙석·천벌·대혼란·대허위</li>' +
    '<li><b>수송대</b>: Lv.1 보급 치유·사기 회복 → Lv.6 강행군·방어 정비 → Lv.10 중보급 치유·중사기 회복 → Lv.16 광역 치유·대정비</li>' +
    '<li><b>보병/창/방패</b>: Lv.1 공격 강화 → Lv.5 방어 태세 → Lv.10 강공 → Lv.16 철벽 진형</li>' +
    '<li><b>기병</b>: Lv.1 이동 강화 → Lv.6 돌격 질주 → Lv.12 신속 기동 → Lv.18 폭풍 돌격 (돌격기병은 순서가 달라 Lv.1 돌격 질주부터 · 이동 강화 +1칸 · 신속 기동 +2칸)</li>' +
    '<li><b>궁병</b>: Lv.1 정밀 사격 → Lv.5 견제 사격 → Lv.11 관통 시위 → Lv.17 연사 폭우 · <b>궁기병</b>: Lv.1 이동 강화 → Lv.5 견제 사격 → Lv.12 신속 기동 → Lv.18 관통 시위</li>' +
    '<li><b>공성병</b>: Lv.1 화약 증강 → Lv.7 파성 포격 → Lv.14 맹화 포격 · <b>무도가</b>: Lv.1 투기 집중 → Lv.5 기합 회복 → Lv.12 금강 투기</li>' +
    '<li>장수 상세 화면에서 <b>현재 책략 + 다음 해금 예고(Lv.8 중화계 등)</b>를 확인할 수 있고, 레벨업하면 새 책략을 알려 줍니다.</li></ul>' +
    '<h4>출진 · 양측 본진(HQ) · 대장</h4><ul>' +
    '<li><b>성(땅)별 주둔 장수</b>: 모든 장수는 한 성에 주둔합니다. <b>출격 성에 주둔한 장수만</b> 출격하고, 적성에는 <b>그 성에 주둔한 적 장수만</b> 수비로 나옵니다. 적이 침공하면 <b>침공당한 성의 주둔 장수만</b> 수비합니다. <b>마을 의뢰(토벌)도 의뢰가 난 마을(성)에 주둔한 장수만</b> 출전합니다 — 다른 성 주둔 장수는 선택할 수 없고, 주둔 장수가 없으면 「🔀 장수 이동」으로 인접 성에서 데려와야 합니다. 월드맵 「🔀 장수 이동」으로 <b>도로로 이어진 인접한 아군 성</b>끼리만 장수를 옮길 수 있습니다 — 출발 성 → 도착 성을 고른 뒤 장수를 <b>체크박스로 여러 명 골라(전체 선택·해제, 페이지를 넘겨도 선택 유지)</b> 한 번에 옮기고, 몇 명을 옮겨도 이동 1회에 <b>행동 1</b>만 소모합니다(0명 선택·실패 시 0, 인접 아군 성이 없는 고립 성은 이동 불가, 출발 성 주둔이 0명이 되면 경고 표시). 점령에 성공하면 살아남은 출격 장수가 새 점령 성으로 들어갑니다.</li>' +
    '<li>출진 화면에서 <b>출격 성 주둔 장수</b>를 골라 <b>★ 대장</b>을 지정합니다(다른 성 주둔 장수는 선택 불가로 표시). <b>공격·의뢰 출진은 최대 6명</b>, <b>수비전(적 침공 방어)은 최대 10명</b> — 수비 측은 <b>방어 +15%</b> 보너스를 받습니다.</li>' +
    '<li>전장 <b>양끝에 아군 본진(푸른 깃발)</b>과 <b>적군 본진(붉은 깃발)</b>이 있고, 전투 시작 시 <b>전장 전체가 한눈에 들어오는 맞춤 배율</b>로 열립니다 (＋/－·핀치로 확대).</li>' +
    '<li><b>승리</b>: 적 대장(★) 격파 시 즉시 점령 · 적 본진 점령 시 공성전 진입 · <b>패배</b>: 아군 대장(★) 격파 또는 아군 본진 점령.</li>' +
    '<li><b>성 점령 두 가지 길</b>(출진 화면에도 안내): ① <b>야전에서 적 대장(★)을 격파 → 즉시 성 점령</b>(공성전 없이 끝) ② <b>적 본진(붉은 깃발)을 점령 → 적이 성으로 후퇴, 2단계 공성전</b>(성문·성벽·내성)으로 이어지고 공성전에서 적 대장 격파 또는 적 본진 점령 시 성 점령. 의뢰·수비전은 1개 전장에서 적 대장 격파(또는 아군 대장·본진 사수)로 승부가 납니다.</li>' +
    '<li><b>적 AI</b>: 적 대장(★)은 본진 주변 방어 지형에서 병사들의 방어 스크린 뒤에 안전하게 머물며 HP가 낮으면 후퇴·회복합니다. 나머지 적 병사는 킬각 → HP 낮은 아군 → 상성 우위 순으로 점사하고, 원거리·책사는 반격 없는 사거리에서 갉아먹으며, 근접병은 대장을 노리는 아군을 먼저 가로막습니다.</li>' +
    '<li><b>취소·행동 철회</b>: 공격·책략·일기토·아이템 대상을 고르는 중에는 <b>✖ 취소</b> 버튼(또는 우클릭·ESC)으로 턴을 쓰지 않고 행동 메뉴로 돌아옵니다. 이동한 뒤 아직 행동을 확정하지 않았다면 <b>↩ 행동 철회</b>로 원래 자리로 돌아갈 수 있습니다.</li>' +
    '<li><b>상·하단 바 접기/펼치기 (v3.9)</b>: 전투 화면 위쪽 머리말의 <b>▲ 접기</b>(또는 T)를 누르면 상단 바가 한 줄 칩(<b>▼ 상단</b>)만 남는 얇은 띠로 접히고, 아래 행동 바의 <b>▼ 접기</b>(또는 B)를 누르면 <b>▲ 하단</b> 칩(아군 턴이면 <b>턴 종료 ▶</b> 칩까지)만 남아 전장이 넓어집니다. 칩을 누르면 언제든 다시 펼쳐지며, 접은 상태에서 이동을 마쳐 행동 메뉴가 필요하면 하단 바가 자동으로 펼쳐집니다. 접힘 상태는 기억됩니다.</li>' +
    '<li><b>v3.2 리마스터 전장 30종(24×15 정사각 탑다운 타일)</b>: 손그림 타일 11종(풀·흙길·물·기슭·숲·성벽·계단·절벽·다리·천막·민가)으로 그린 유기적 지형 위에 캐릭터가 서는 정사각 전술 그리드입니다. 평상시 격자선 없이, 장수를 선택하면 <b>이동(파랑)·사거리(빨강)·위험(주황)</b> 칸과 <b>경로 점선 화살표</b>가 표시됩니다. <b>미니맵</b>(현재 화면 위치 표시)과 <b>지형 정보(평지 · 방어 0%)</b>가 좌상단(정보 패널은 클릭을 통과하고, 유닛·이동 칸을 가리면 다른 모서리로 자동 이동/숨김), <b>장수 카드</b>(초상화·Lv·병종·병력/MP/사기·금색 경험치 게이지·공격/방어/이동·책략 칩)가 우상단에 있습니다. 적을 누르면 <b>공격 예측 창</b>(예상 피해·잔여 병력·반격·지형 보정·획득 경험치 → 레벨업 예고)이 먼저 뜹니다. <b>연출 3단계</b>(지도만/단순/전체), <b>날씨</b>(4턴마다 흐림·비·맑음 — 비엔 화계 약화·수계 강화, 맑음엔 반대), <b>줌(＋/－/전체·휠·핀치)+드래그 팬</b>을 지원합니다.</li>' +
    '<li><b>전장 양끝에 아군·적군 본진</b>이 있고, 공격측은 본진 근처에서, 수비측은 성문·다리 앞·길목·고지 등 방어에 유리한 거점에서 시작합니다(수비전은 아군이 수비측).</li>' +
    '<li>병종은 11계열×3단계(33종) 각각 대기(0~1)·이동(2~3)·공격(4~7) 프레임 스프라이트로 표시되며, 승급하면 외형이 바뀝니다.</li></ul>' +
    '<h4>군주 포로 · 후계자 승계 · 감옥(1년)</h4><ul>' +
    '<li>포로가 된 <b>군주</b>는 그 세력이 아직 성을 가지고 있으면 <b>살려주기(석방) / 처형</b> 두 가지만 고를 수 있습니다(등용 불가). 살려주면 본래 세력으로 돌아갑니다.</li>' +
    '<li>군주를 <b>처형</b>하면 <b>혈연·직계 우선 후보</b>(아들·형제·종친·최측근)와 <b>세력 내 능력치 1위 장수</b> 중 상황에 맞춰 랜덤으로 <b>새 군주가 승계</b>됩니다(기본 55% — 위기·약한 혈연 후보면 ↓, 대세력·충성 높은 혈연이면 ↑, 40~65%). 직계 후보가 능력치 1위면 이견 없이 승계하고, 혈연·직계 후보가 없으면 능력치 1위가 승계합니다. 승계 팝업에 사유 배지(혈연·직계 승계 / 실력 추대 승계 / 직계·최고 능력치 승계 / 능력치 추대 승계)가 표시되고 기록에 남습니다.</li>' +
    '<li><b>마지막 성을 잃어 멸망한 세력의 군주</b>는 일반 포로처럼 등용할 수 있습니다.</li>' +
    '<li>포로 등용에 실패하면 <b>🔒 감옥</b>에 수감됩니다. 달이 지날수록 등용 확률이 <b>매월 +5.5%</b> 오르고, <b>1년(12개월)</b>이 지나면 반드시 <b>해방</b> 또는 <b>처형</b>을 정해야 합니다. 주점·장수관리의 🔒 감옥 탭에서 관리합니다.</li></ul>' +
    '<h4>승급 · 병종 전환 · 장비</h4><ul><li><b>2차 승급</b>: 중도시 이상 + Lv.10 + 병종별 고유 2차 재료 · <b>3차 승급</b>: 대도시 + Lv.22 + 고급 재료</li><li><b>병종 전환서</b>: 중도시 이상에서 구매, 계열을 바꿉니다(등급 유지 · 책략 트리도 새 계열로).</li>' +
    '<li>전투용 도구는 <b>장수마다 3칸의 개별 도구 슬롯</b>에 들어가고 그 장수만 씁니다.</li></ul>' +
    '<li><b>일기토 리뉴얼 (v4.0)</b>: 일기토는 <b>실시간 체력바(100/100)</b>로 진행됩니다 — 합마다 일반 일격·강타·회심의 일격·회피·교착이 벌어지고, HP가 0이 되면 즉시 결착하며 7합이 지나면 남은 HP가 많은 쪽이 승리합니다(무력이 높을수록 유리, 약자도 회심으로 역전 가능). 개전 도발과 회심의 일격 순간에는 장수의 <b>명대사 컷인</b>이 좌우에서 슬라이드되고(관우 vs 화웅·장비 vs 여포 등 라이벌 전용 대사 포함), 체력바·수치·데미지 팝업과 백광/적광 플래시·스파크 연출이 더해집니다. 이긴 장수는 상대를 사로잡습니다.</li>' +
    '<li><b>출진 화면 수비 표기</b>: 공략전 출진 화면에는 실제 목표 성의 이름과 주둔 수가 표시됩니다(예: 서주 주둔 3명).</li>' +
    '<li><b>일기토 발생 조건 (v4.2)</b>: 아군 장수를 선택해 행동 메뉴가 뜬 상태에서 <b>상하좌우 인접 1칸(거리 1)</b>에 적이 있으면 <b>⚔ 일기토</b> 버튼이 나타납니다. <b>기본 공격이 1칸을 포함하는 병종만</b> 가능하므로, 인접 1칸이 사각지대인 궁병(2~3칸)·공성병(2~4/2~5칸)은 일기토를 신청할 수 없고, 원거리에서도 일기토가 걸리지 않습니다. 일기토는 한 번 수행하면 그 장수의 행동이 끝나며, 이기면 적 장수를 사로잡고 지면 아군이 사로잡힙니다.</li>' +
    '<li><b>v4.2 수정·개선</b>: 돌격 질주(1차)가 다음 공격에 위력 +50%를 정상 적용하고, 공격 버프는 아군·적군·선공·반격 모두 공격 직후 동일하게 소모됩니다. 방어 정비(1차)는 설명대로 방어 +40%. 수비전 보너스(방어 +15% · 받는 피해 -13%)는 경험치를 획득해 능력치를 다시 계산해도 전투 내내 유지됩니다. 성 점령 후에는 <b>격파된 적 장수만 포로</b>가 되고 살아남은 적 장수는 후퇴합니다(세력 멸망 시에는 남은 장수 전원 포로). 전장 지형에 숲·강·언덕·마을이 늘고, 계절·날씨에 따른 색보정과 먼지·안개, 성벽·깃발·유닛 발판이 강화되었습니다.</li>' +
    '<li><b>v4.3 장수 300명 · 지리 인접 · 의뢰 주둔 제한</b>: 실존 삼국지 인물 77명(위·촉·오·원소·동탁·여포·유표·유장·원술·사섭·마등·공손·황건·남만)을 더해 <b>장수 300명</b>이 되었습니다(기존 공용 회화풍 초상화 매핑). <b>남해↔건녕</b>처럼 지리적으로 멀리 뛴 도로를 뺐고(남해는 계양으로만, 건녕은 성도·강주·무릉으로), <b>도로로 이어진 인접한 성만</b> 공격·이동할 수 있습니다. <b>마을 의뢰는 그 마을에 주둔한 장수만</b> 출전합니다. 전 시나리오(7종)에서 소유 세력 없는 빈땅·주둔 0명인 성은 0곳입니다.</li>' +
    '<li><b>v4.3 돌격·수비 규칙</b>: <b>돌격 질주</b>는 「다음 공격 1회 위력 +50%」 — 턴이 지나거나 야전→공성전으로 단계가 바뀌어도 사라지지 않고, 그 장수가 <b>선공 또는 반격</b>으로 공격을 계산하는 순간 적용·소모됩니다(아군·적군 동일). <b>폭풍 돌격</b>은 「3턴간 회심 +35%」가 공격 후에도 남은 턴 동안 이어지고, 다음 공격 1회에 위력 +128%가 붙습니다. <b>방어 태세·방어 정비·철벽 진형 같은 방어 강화</b>와 수비전 보너스(방어 +15%·받는 피해 -13%)는 <b>일반 공격·반격 피해에만</b> 적용되고 <b>책략 피해(화계·수계·낙석·번개·정밀 사격 등)에는 적용되지 않습니다</b>.</li>' +
    '<li><b>초상화·기마 리뉴얼 (v4.1)</b>: 장수 134명 초상화를 삼국지연의·정사·코에이 삼국지 감성으로 전면 재제작했습니다(화웅=거구의 사나운 40대 맹장, 동탁=탐욕스러운 비만 폭군, 여포=자금관 꿩 깃털, 관우=대추빛 얼굴·미염공, 장비=검붉은 얼굴·표범눈·호랑이 수염, 하후돈=외눈 안대, 감녕=깃털·방울 해적 등). 또 <b>무력 80 이상 네임드 72명</b>은 각자 말 색·무기·갑옷이 다른 <b>전용 기마 일기토 일러스트</b>로 달려듭니다(관우 적토마·청룡언월도, 화웅 흑마·대도, 여포 적토마·방천화극, 조운·마초 백마 등).</li>' +
    '<h4>v4.4 가로·세로 전환 · 가독성 · 무스크롤 UI · 역사 고증</h4><ul>' +
    '<li><b>가로/세로 전환 (⤢ 가로 / ⤢ 세로)</b>: 타이틀·월드맵·마을·전투 상단의 <b>⤢ 버튼</b>으로 화면 모드를 바로 바꿉니다. 세로는 「위 헤더 · 가운데 지도/전장 · 아래 버튼」 1단, 가로는 「왼쪽 지도/전장 · 오른쪽 정보·버튼 패널」 2단 레이아웃이며, 휴대폰에서는 화면 회전도 함께 시도합니다. 선택은 기억됩니다(웹뷰·PC에서 회전이 막혀도 앱 레이아웃은 전환).</li>' +
    '<li><b>무스크롤 한 화면</b>: 어떤 탭·모달을 열어도 세로(390×844)·가로(844×390) 화면 안에 모두 들어옵니다. 목록이 길면(군주 선택·출진 장수·상점·장수 목록·도움말) 세로 스크롤 대신 <b>서브탭 + 페이지(◀ 1/3 ▶)</b>으로 넘깁니다.</li>' +
    '<li><b>가독성</b>: 본문 최소 글자 12.5px 이상 · 핵심 수치 강조 · 중복 라벨·긴 안내문을 한 줄 칩으로 축약(자세한 설명은 이 도움말에). 전투 상단은 한 줄 머리말 + <b>⋯ 메뉴</b>(위험 범위·연출 3단계·도움말·퇴각·턴 종료).</li>' +
    '<li><b>본진(HQ) 그래픽</b>: 야전 본진은 목책·천막·화톳불·세력색 군기(군주 성씨 금박 글자), 공성전 본진은 석축 성루·누각·현판·격자 성문·봉화로 새로 그렸습니다. 어떤 배율에서도 선명하고 장수가 본진 위에 당당히 섭니다.</li>' +
    '<li><b>역사 고증</b>: 시나리오별 군주가 시대에 맞습니다 — 184·190 <b>손견</b>, 194·200 <b>손책</b>, 208~220 <b>손권</b>, 194 동탁군 <b>이각</b>, 184·190 익주 <b>유언</b>, 220년 3월 위 <b>조비</b>. 세력 표시명도 군주 이름을 따릅니다(손견군·손책군·손권군·이각군·조비군).</li>' +
    '<li><b>생몰년·활약 시기</b>: 장수 300명 전원에 출생·사망 연도를 두고, 시나리오 연월 기준 <b>만 15세 미만·미출생·이미 사망·활약 전</b> 인물은 그 시나리오에 등장하지 않습니다(예: 184·190 손권·주유·태사자·조운, 194 손권·제갈량·육손·손견·동탁·장각·화웅, 220 조조·관우·여몽·주유·강유·제갈첨·종회·양호·두예·사마소·육항·제갈각).</li>' +
    '<li><b>세력 규모별 장수 수</b>: 영토·세력 규모에 맞춰 분배합니다(184 손견 6~7·조조 6·동탁 10 / 200 조조 26·원소 20·손책 18·유표 16 / 208 조조 40·손권 24·유비 16 / 214 조조 42·유비 34·손권 26 / 220 조비 46·손권 34·유비 32). 한 성에 몰빵하지 않고 보유 성 전반에 고르게 나눠 주둔합니다(성 3곳 이상 세력 최대 8명 이하). 1성 소세력(사섭군)은 3~4명.</li></ul>' +
    '<h4>v4.5 페이지 넘김 · 자동 저장 · 좁은 가로 모드 · 고증 수정</h4><ul>' +
    '<li><b>페이지 넘김</b>: 세로 모드 시나리오 선택(7종)·군주 선택 목록의 <b>◀ 1/N ▶</b> 버튼이 눌리지 않던 문제를 고쳐, 모든 페이지형 목록(시나리오·군주·상점·주점·출진·장수 이동·도움말)에서 다음/이전 페이지로 넘어갑니다. 화면 방향을 바꾸면 페이지도 다시 계산됩니다.</li>' +
    '<li><b>자동 저장</b>: 새 게임 시작, 전투 종료(승리·패배·퇴각), 월 전환, 마을의 구매·판매·등용·투자·승급·전환·장수 이동, 타이틀 복귀 직전에 자동 저장됩니다. 자동 저장은 수동 저장(⋯ → 💾 저장)과 다른 슬롯에 보관되고, 타이틀 <b>이어하기</b>는 둘 중 가장 최근 기록을 불러옵니다.</li>' +
    '<li><b>좁은 화면의 가로 모드</b>: 세로 화면에서 ⤢ 가로를 켜도 오른쪽 패널이 화면 밖으로 잘리거나 군주 카드 글자가 세로로 찌그러지지 않게 패널 비율과 카드 배치를 조정했습니다.</li>' +
    '<li><b>세로 월드맵</b>: 지도가 화면 높이를 꽉 채우게 커져 위아래 빈 공간이 줄었고, 도시 이름표는 우선순위(내 성 → 공격 가능 인접 성 → 큰 성)대로 겹치지 않게 비켜 배치됩니다. 「전체」로 전체 지도, 「＋」로 확대.</li>' +
    '<li><b>전투 「전체」 버튼</b>: 세로 전투에서 하단 행동 바에 가려 잘리던 ＋/－/전체 버튼을 행동 바 위로 올렸습니다.</li>' +
    '<li><b>표기·고증</b>: 기능 메뉴의 「삼국정립 220년 3월」 날짜 표기, 200년 시나리오 설명 「손책은 강동에서」, 220년 설명 「조비의 위」로 수정. 관도대전(200년 1월)의 <b>장합·고람</b>은 조조군이 아니라 <b>원소군</b> 소속으로 바로잡았습니다.</li>' +
    '<li><b>시나리오 제외 장수 차단</b>: 그 시나리오 연월에 등장하지 않는 장수(적벽의 요화 등)는 세력·재야·주점·마을 의뢰·포로·감옥 어디에도 나오지 않습니다.</li>' +
    '<li><b>v4.2 저장 호환</b>: 이전 v4.2 형식의 저장(장수 223명·아이템·장비·도구·전환서)도 손실 없이 불러올 수 있습니다.</li></ul>' +
    '<h4>v4.8 전투 템포 · 자동 전투 · 사거리 안내 · 내정 상향 · AI 우회 · UI 수정</h4><ul>' +
    '<li><b>선봉 전초 배치 (배치 거리 축소)</b>: 본진(깃발)과 전장 중앙 지형은 그대로 두고, 양측 부대가 최단 경로의 27%·73% 지점에 선봉 전초로 배치됩니다. 첫 교전이 <b>2~3턴</b> 안에 벌어집니다(30개 전장 전부 · 이전 5~9턴).</li>' +
    '<li><b>⏩ 자동 전투 토글</b>: 하단 조작 바의 <b>⏩ 자동 전투</b>를 누르면 남은 아군 부대가 스마트 AI로 최선의 공격·책략(회복·공격 책략·자기 강화)·이동을 차례대로 수행합니다. <b>다시 누르면(또는 화면을 탭하면) 즉시 수동 복귀</b>. 단축키 <b>A</b>.</li>' +
    '<li><b>추천 이동 표시</b>: 아군을 선택하면 가장 가까운 적에게 실제 이동 비용으로 가장 빨리 닿을 수 있는 칸에 금색 <b>추천 이동</b> 테두리가 표시됩니다.</li>' +
    '<li><b>사거리 판정 안내</b>: 공격이 안 되는 적을 탭하면 이유를 1줄 토스트로 알려 줍니다 — <b>대각선 공격 불가 (상하좌우 인접 1칸)</b> · <b>사거리 밖 (거리 N칸 / 사거리 min~max칸)</b> · <b>너무 가까워 공격 불가 (최소 N칸)</b> · 이미 행동을 마친 부대는 <b>이번 턴 이미 행동 완료</b>.</li>' +
    '<li><b>내정(개발) 보상 상향</b>: 200G 투자 시 기본 +6(500→+8 · 1000→+10)에 장수 보너스(지력·통솔·인망)가 더해져 보통 <b>+8~+12</b>가 오릅니다. 개발 1당 월 수입이 4~7G 늘어나며, 투자 직후 <b>개발도 +9! (32→41 · 다음 달 수입 +45G)</b>처럼 알려 줍니다.</li>' +
    '<li><b>적 AI 지형 우회</b>: 적 병사가 직선 맨해튼 거리가 아니라 <b>실제 이동 비용 거리장(다익스트라)</b>으로 산·강·성벽·유닛을 돌아 최단으로 접근합니다. 전진이 가능한데 제자리에서 멈추는 무행동을 없앴습니다.</li>' +
    '<li><b>월드맵 「전체」 보기</b>: 좌우 여백을 2px로 줄여 지도를 최대한 크게 보여 주고, 위아래 여백은 검은색 대신 지도가 이어지는 듯한 바다·초원·양피지 그라데이션으로 채웠습니다.</li>' +
    '<li><b>자잘한 수정</b>: 전투 상단바 390px에서도 <b>적 N</b>까지 전 항목 노출 · 출진 카드 <b>★ 대장</b> 배지를 이름 옆으로 옮겨 능력치 가림 해소 · 레벨업 카드(컷신)와 장수 카드가 <b>같은 스탯 스냅샷</b>으로 동시 갱신 · 턴/페이즈/자동 전투가 바뀌면 이전 토스트(이미 행동 완료 등) 자동 소멸.</li></ul>' +
    '<h4>v4.9 자동 OFF 상단 고정 · 초반 수비군 완화 · 토스트·대장 배지·전장 전체 · 월드맵 전체</h4><ul>' +
    '<li><b>⏸ 자동 OFF 상단 고정 버튼</b>: 전투 중에는 <b>아군·적군 페이즈 모두</b>, 상단 바를 접어도 항상 보이는 <b>⏸ 자동 OFF</b> 버튼이 전장 위에 고정됩니다(꺼져 있으면 ⏩ 자동 ON). 자동 행동 사이에는 <b>0.65초 간격</b>을 두어 그 틈에 버튼을 누르거나 화면을 탭하면 <b>즉시 수동 복귀</b>합니다.</li>' +
    '<li><b>초반 수비군 완화</b>: 시나리오 시작 2년 이내이거나 총 전투 2회 미만인 초반에는 (1) 수비 인원을 <b>max(2, 출진 인원)명(최대 5명)</b>으로 맞추고 (2) 무명 수비대 레벨을 소도시 1 · 중소도시 2 · 중도시 3 · 대도시 4 이하로 낮춥니다. 한 번에 너무 많은 수비군과 붙지 않게 됩니다.</li>' +
    '<li><b>권장 전력 비교 경고</b>: 출진 화면에 <b>아군 전력 vs 적 예상 전력(%)</b> 막대와 판정(우세·약간 우세·박빙·열세·매우 불리)이 표시됩니다. 85% 미만(열세·매우 불리)이면 <b>전투 개시</b>를 눌렀을 때 한 번 더 확인합니다.</li>' +
    '<li><b>토스트 즉시 초기화</b>: 전투가 끝나거나 화면이 바뀌면(지도 복귀·다음 전투 진입) 이전 토스트와 타이머를 즉시 지웁니다 — 자동 ON/OFF 토스트가 지도나 다음 전투에 남지 않습니다.</li>' +
    '<li><b>출진 카드 ★ 대장 1명</b>: 실제로 선택된 대장 1명에게만 <b>★ 대장</b> 배지가 붙고, 나머지 선택 카드는 <b>☆ 대장 지정</b> 버튼(다른 색)으로 바뀌었습니다. 출진 설명문은 줄바꿈되어 끝이 잘리지 않습니다.</li>' +
    '<li><b>전장 전체(전체 버튼)</b>: 이제 모바일에서도 <b>전체</b>를 누르면 24×15 전장 전체가 한 화면에 들어오도록 핏 배율로 맞춥니다(여백 최소).</li>' +
    '<li><b>월드맵 전체 보기</b>: 지도 이미지 전체가 아니라 <b>42개 성이 차지하는 영역</b> 기준으로 핏을 계산해 상하 여백을 대폭 줄였고, 전체 보기에서도 <b>소도시 라벨(축약명)</b>까지 겹침 회피로 표시됩니다.</li></ul>' +
    '<h4>경험치 · 이달의 의뢰 · 일기토 · BGM</h4><p>일반 타격 +10 EXP, 레벨 차이로 격파 경험치가 달라집니다. 의뢰 두목을 토벌하면 주점에 등장해 금화로 등용합니다. 연고지 네임드가 없는 마을의 의뢰에는 <b>고유 성명을 가진 무명 장수</b>(예: 장호 · 이웅)가 대신 나타납니다. 계절별 지도 BGM 4곡과 마을·전투·공성·일기토·오프닝·엔딩 음악(총 10곡 · MP3 루핑 재생)이 흐르며, 42성을 모두 점령하면 엔딩이 재생됩니다. v4.7 전투 음악은 더 긴박하고 웅장한 오케스트라 군악으로 리마스터했습니다 — 야전 144 BPM · 공성 137 BPM · 일기토 155 BPM, 팀파니·전쟁북 16분 오스티나토 + 금관 파워코드 멜로디 + 단조 현악 스타카토 + 심벌즈·리버브(-14 LUFS). 자동재생이 막힌 기기에서는 화면을 한 번 누르면(어디든) ♪ 표시와 함께 즉시 음악이 재생됩니다.</p>' +
    '</div><div class="m-btns"><button class="btn gold" data-close="1">알겠습니다</button></div>';
  // v4.4 — 도움말을 주제 서브탭 + 페이지(◀ 1/N ▶)로 (스크롤 0)
  const HELP_TABS = [['기초 흐름', [0, 1]], ['병종·상성', [2, 3, 4]], ['책략·MP', [5]], ['출진·본진', [6]], ['운영·승급', [7, 8]], ['v4.4', [9]], ['v4.5', [10]], ['v4.8', [11]], ['v4.9', [12]], ['의뢰·일기토', [13]]];
  let helpTab = 0;
  function helpBlocks(tabIdx) {
    const raw = HELP_HTML;
    const a = raw.indexOf('<div class="help">') + '<div class="help">'.length;
    const b = raw.lastIndexOf('</div><div class="m-btns">');
    const inner = raw.slice(a, b);
    const parts = inner.split('<h4>').filter(function (x) { return x.trim(); }).map(function (x) { return '<h4>' + x; });
    const idxs = HELP_TABS[tabIdx][1].filter(function (i) { return i < parts.length; });
    const out = [];
    idxs.forEach(function (i) {
      const tmp = document.createElement('div');
      tmp.innerHTML = parts[i];
      Array.prototype.slice.call(tmp.childNodes).forEach(function (nd) {
        if (nd.nodeType !== 1) return;
        const tag = nd.tagName;
        if (tag === 'UL' || tag === 'OL') {
          Array.prototype.slice.call(nd.children).forEach(function (li) {
            out.push('<div class="help-blk help-li">' + li.outerHTML + '</div>');
          });
        } else if (tag === 'TABLE') {
          const rows = Array.prototype.slice.call(nd.querySelectorAll('tr'));
          let i2 = 0;
          while (i2 < rows.length) {
            const chunk = rows.slice(i2, i2 + 4);
            const t = document.createElement('table'); t.className = 'aff-table';
            chunk.forEach(function (r) { t.appendChild(r.cloneNode(true)); });
            out.push('<div class="help-blk">' + t.outerHTML + '</div>');
            i2 += 4;
          }
        } else {
          out.push('<div class="help-blk">' + nd.outerHTML + '</div>');
        }
      });
    });
    return out;
  }
  function showHelp(tab) {
    if (typeof tab === 'number') helpTab = tab;
    const tabsDef = HELP_TABS;
    const tabsHtml = '<div class="pg-tabs tabs help-tabs">' + tabsDef.map(function (t, i) { return '<button class="tab' + (i === helpTab ? ' on' : '') + '" data-help-tab="' + i + '">' + t[0] + '</button>'; }).join('') + '</div>';
    const head = '<div class="help-top"><h2 class="m-title">📖 가바보영걸삼국 v4.9 — 게임 방법</h2><button class="btn sm help-close" data-close="1" aria-label="도움말 닫기">✕ 닫기</button></div>';
    openPaged({ cls: 'help-modal', head: head, tabs: tabsHtml, listClass: 'help-list', items: helpBlocks(helpTab), foot: '<button class="btn gold" data-close="1">알겠습니다</button>' });
    UI.bindModal(function (ev) {
      const tb = ev.target.closest('[data-help-tab]'); if (tb) { C.sfx('click'); showHelp(Number(tb.dataset.helpTab)); }
    });
  }
  UI.showBattleHelp = function () { showHelp(0); };

  function openSystemMenu() {
    const S = C.state();
    UI.modal('<h2 class="m-title">⚙ 기능 · 정보</h2>' +
      '<div class="ci-grid sys-grid">' +
      '<div class="kv"><span>버전</span><b>' + YG.VERSION + '</b></div>' +
      '<div class="kv"><span>시나리오</span><b>' + C.scenario().name + ' ' + S.year + '년 ' + S.month + '월</b></div>' +
      '<div class="kv"><span>세력</span><b>' + C.factionName(S.playerFaction) + '</b></div>' +
      '<div class="kv"><span>보유</span><b>성 ' + C.playerCastles().length + ' · 장수 ' + C.playerOfficers().length + ' · ⚡' + S.actions.left + '/' + S.actions.max + '</b></div>' +
      '</div>' +
      '<div class="sys-grid2"><button class="btn gold" data-sys="save">💾 저장</button><button class="btn" data-sys="load">📂 불러오기</button>' +
      '<button class="btn" data-sys="sound">' + (C.settings().bgm ? '🔊 BGM 끄기' : '🔇 BGM 켜기') + '</button><button class="btn" data-orient-btn>⤢ 가로</button>' +
      '<button class="btn" data-sys="opening">🎬 오프닝</button><button class="btn purple" data-sys="ending">👑 엔딩</button>' +
      '<button class="btn" data-sys="help">📖 게임 방법</button><button class="btn red" data-sys="title">🏠 타이틀</button>' +
      '<button class="btn" data-close="1">닫기</button></div>');
    UI.bindModal(function (ev) {
      const b = ev.target.closest('[data-sys]'); if (!b) return;
      const a = b.dataset.sys;
      if (a === 'save') { UI.closeModal(); doSave(); }
      else if (a === 'load') { UI.closeModal(); doLoad(); }
      else if (a === 'sound') { toggleSoundUI(); UI.closeModal(); }
      else if (a === 'opening') { UI.closeModal(); UI.playOpening(function () { UI.showScreen(curScreen === 'title' ? 'title' : 'map'); if (C.state()) renderMap(); }); }
      else if (a === 'ending') { UI.closeModal(); UI.playEnding(); }
      else if (a === 'help') { UI.closeModal(); showHelp(0); }
      else if (a === 'title') { UI.closeModal(); UI.confirm('타이틀로 돌아갑니다. 현재 진행은 자동 저장됩니다.', function () { if (C.autosave) C.autosave(); UI.showScreen('title'); renderTitle(); }); }
    });
  }
  function doSave() { if (!S_yearlyGuard()) return; const r = C.save(); UI.toast(r.ok ? '저장했습니다. (' + S_yearMonth() + ')' : '저장 실패: ' + r.why); if (r.ok) C.sfx('coin'); }
  function S_yearlyGuard() { return !!C.state(); }
  function doLoad() {
    if (!C.hasSave()) { UI.toast('저장된 기록이 없습니다'); return; }
    if (C.load()) { YG.UI.showScreen('map'); renderMap(); UI.toast('불러왔습니다. (' + S_yearMonth() + (C.latestSlot && C.latestSlot() === 'auto' ? ' · 자동 저장' : '') + ')'); }
    else UI.toast('불러오기 실패');
  }
  // ---------- v3.3: BGM 상태 표시 · 토글 (버튼 표기는 실제 설정과 항상 일치) ----------
  function syncSoundButtons() {
    const on = !!C.settings().bgm;
    // v4.13 — 첫 터치 전(잠금) 상태를 아이콘·문구에 일치: 🔊 재생 중 ↔ 🔇 터치하면 켜짐
    const tapWait = !!(on && YG.BGM && YG.BGM.tapNeeded && YG.BGM.tapNeeded() && !(YG.BGM.playing && YG.BGM.playing()));
    const txt = on ? (tapWait ? '🔇 터치하면 BGM 켜짐' : '🔊 BGM ON') : '🔇 BGM OFF';
    ['#btn-sound', '#btn-bgm-title'].forEach(function (sel) {
      const b = $(sel); if (!b) return;
      b.textContent = (sel === '#btn-sound') ? (on ? (tapWait ? '🔇' : '🔊') : '🔇') : txt; b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.title = on ? (tapWait ? '브라우저 자동재생 차단 — 화면을 한 번 터치하면 BGM이 즉시 재생됩니다' : 'BGM 켜짐 — 누르면 BGM 끄기') : 'BGM 꺼짐 — 누르면 BGM 켜기';
      b.classList.toggle('bgm-tap-hint', tapWait);
    });
  }
  UI.syncSoundButtons = syncSoundButtons;
  function toggleBgmUI() {
    const on = C.toggleBgm();
    if (on && YG.BGM) YG.BGM.resume();
    syncSoundButtons();
    UI.toast(on ? '🔊 BGM 켜짐' : '🔇 BGM 꺼짐');
  }
  function toggleSoundUI() { toggleBgmUI(); }

  // 외부(전투 결과 등)에서 쓰는 진입점
  UI.renderMap = renderMap; UI.enterTown = enterTown; UI.openRequests = openRequests; UI.openAttack = openAttack; UI.openTownPicker = openTownPicker; UI.renderTitle = renderTitle;
  UI.deployEligible = deployEligible; UI.renderDeploy = renderDeploy; UI.openCastleInfo = openCastleInfo;
  UI.renderScenarios = renderScenarios; UI.chooseScenario = chooseScenario; UI.openShop = openShop; UI.openTavern = openTavern; UI.openDev = openDev;

  // ---------- 초기화 ----------
  UI.init = function () {
    if (YG.BGM) { YG.BGM.init(); }
    bindPagerDelegation();
    initOrient();
    // 타이틀
    $('#btn-new').addEventListener('click', function () { C.sfx('click'); UI.playOpening(function () { UI.showScreen('scenario'); renderScenarios(); }); });
    const ob = $('#btn-open-cine'); if (ob) ob.addEventListener('click', function () { C.sfx('click'); UI.playOpening(function () { renderTitle(); }); });
    $('#btn-continue').addEventListener('click', function () { C.sfx('click'); if (!C.hasSave()) { UI.toast('저장된 기록이 없습니다'); return; } if (C.load()) { UI.showScreen('map'); renderMap(); } else UI.toast('불러오기 실패'); });
    $('#btn-title-help').addEventListener('click', function () { C.sfx('click'); showHelp(); });
    const bgt = $('#btn-bgm-title'); if (bgt) bgt.addEventListener('click', function () { toggleBgmUI(); });
    // 시나리오 화면
    $('#sc-back-title').addEventListener('click', function () { UI.showScreen('title'); renderTitle(); });
    $('#sc-back-sc').addEventListener('click', function () { renderScenarios(); });
    $('#sc-grid').addEventListener('click', function (ev) { const c = ev.target.closest('[data-sc]'); if (c) { C.sfx('select'); chooseScenario(c.dataset.sc); } });
    $('#fac-grid').addEventListener('click', function (ev) { const c = ev.target.closest('[data-fac]'); if (c) { C.sfx('drum'); startGame(chosenScenario.id, c.dataset.fac); } });
    // 지도
    $('#btn-attack').addEventListener('click', function () { C.sfx('click'); openAttack(); });
    $('#btn-town').addEventListener('click', function () { C.sfx('click'); openTownPicker(); });
    $('#btn-request').addEventListener('click', function () { C.sfx('click'); openRequests(); });
    const bmo = $('#btn-move-officer'); if (bmo) bmo.addEventListener('click', function () { C.sfx('click'); openOfficerMove(); });
    $('#btn-nextmonth').addEventListener('click', function () { C.sfx('click'); onNextMonth(); });
    const bsv = $('#btn-save'); if (bsv) bsv.addEventListener('click', function () { C.sfx('click'); doSave(); });
    const bld = $('#btn-load'); if (bld) bld.addEventListener('click', function () { C.sfx('click'); doLoad(); });
    const bsnd = $('#btn-sound'); if (bsnd) bsnd.addEventListener('click', function () { toggleSoundUI(); });
    $('#btn-menu').addEventListener('click', function () { C.sfx('click'); openSystemMenu(); });
    $('#map-nodes').addEventListener('click', function (ev) {
      if (Date.now() < mapDragUntil) return;   // v4.7 — 드래그(패닝) 직후의 click은 도시 탭이 아니다
      const n = ev.target.closest('[data-castle]'); if (n) { C.sfx('select'); openCastleInfo(n.dataset.castle); }
    });
    const mzi = $('#map-zoom-in'), mzo = $('#map-zoom-out'), mzf = $('#map-zoom-fit'), mzh = $('#map-zoom-home');
    if (mzi) mzi.addEventListener('click', function () { C.sfx('click'); UI.mapZoom(1); });
    if (mzo) mzo.addEventListener('click', function () { C.sfx('click'); UI.mapZoom(-1); });
    if (mzf) mzf.addEventListener('click', function () { C.sfx('click'); UI.mapFit(); });
    if (mzh) mzh.addEventListener('click', function () { C.sfx('click'); UI.mapHome(); });
    // v4.7 — 손가락·마우스 드래그 패닝(기본). 7px 넘게 움직여야 패닝이고 그 전에는 도시 탭. 두 손가락 핀치 확대/축소 지원
    const mapArea = $('#map-area');
    if (mapArea) {
      const ptrs = {};
      let drag = null, pinch = null;
      function ptrList() { return Object.keys(ptrs).map(function (k) { return ptrs[k]; }); }
      mapArea.addEventListener('pointerdown', function (e) {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        if (e.target.closest && e.target.closest('.map-zoom')) return;
        ptrs[e.pointerId] = { x: e.clientX, y: e.clientY };
        const arr = ptrList();
        if (arr.length === 2) {
          pinch = { d: Math.hypot(arr[0].x - arr[1].x, arr[0].y - arr[1].y), z: mapZoom || mapDefaultZoom() };
          if (drag) drag.moved = true;
          drag = null;
          return;
        }
        if (arr.length > 2) return;
        drag = { id: e.pointerId, x: e.clientX, y: e.clientY, l: mapArea.scrollLeft, t: mapArea.scrollTop, moved: false };
      });
      window.addEventListener('pointermove', function (e) {
        if (!ptrs[e.pointerId]) return;
        ptrs[e.pointerId] = { x: e.clientX, y: e.clientY };
        const arr = ptrList();
        if (pinch && arr.length >= 2) {
          const d = Math.hypot(arr[0].x - arr[1].x, arr[0].y - arr[1].y);
          if (pinch.d > 10 && d > 10) {
            const rect = mapArea.getBoundingClientRect();
            const mx = (arr[0].x + arr[1].x) / 2 - rect.left, my = (arr[0].y + arr[1].y) / 2 - rect.top;
            setMapZoom(pinch.z * d / pinch.d, { x: mx, y: my });
          }
          return;
        }
        if (!drag || drag.id !== e.pointerId) return;
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (!drag.moved && Math.hypot(dx, dy) > 7) drag.moved = true;
        if (drag.moved) {
          mapArea.scrollLeft = drag.l - dx; mapArea.scrollTop = drag.t - dy;
          mapArea.classList.add('map-dragging');
          if (e.cancelable) e.preventDefault();
        }
      }, { passive: false });
      function mapPtrEnd(e) {
        delete ptrs[e.pointerId];
        if (Object.keys(ptrs).length < 2) pinch = null;
        if (drag && drag.id === e.pointerId) {
          if (drag.moved) mapDragUntil = Date.now() + 400;
          drag = null;
          mapArea.classList.remove('map-dragging');
        }
      }
      window.addEventListener('pointerup', mapPtrEnd);
      window.addEventListener('pointercancel', mapPtrEnd);
      mapArea.addEventListener('wheel', function (e) {
        if (!e.ctrlKey) return; e.preventDefault();
        const rect = mapArea.getBoundingClientRect();
        const z = mapZoom || mapDefaultZoom();
        setMapZoom(z + (e.deltaY < 0 ? 0.18 : -0.18), { x: e.clientX - rect.left, y: e.clientY - rect.top });
      }, { passive: false });
    }
    // 마을
    $('#town-back').addEventListener('click', function () { C.sfx('click'); UI.showScreen('map'); renderMap(); });
    $('#town-stage').addEventListener('click', function (ev) {
      const h = ev.target.closest('[data-fac]'); if (!h) return;
      C.sfx('click');
      const f = h.dataset.fac;
      if (f === 'weapon') openShop('weapon');
      else if (f === 'tool') openShop('tool');
      else if (f === 'dev') openDev();
      else if (f === 'tavern') openTavern('officers');
    });
    $('#ts-info').addEventListener('click', function () { openCastleInfo(townCastle); });
    $('#ts-officers').addEventListener('click', function () { openTavern('officers'); });
    $('#ts-map').addEventListener('click', function () { UI.showScreen('map'); renderMap(); });
    $('#ts-sys').addEventListener('click', function () { openSystemMenu(); });
    // 시네마틱 · 크레딧 버튼
    const cb1 = $('#credits-title'); if (cb1) cb1.addEventListener('click', function () { closeCredits(true); });
    const cb2 = $('#credits-map'); if (cb2) cb2.addEventListener('click', function () { closeCredits(false); });
    // 전투 바인딩
    YG.Battle.bind();
    // 첫 화면
    syncSoundButtons();
    UI.showScreen('title'); renderTitle();
    // v3.5 — ESC로 열린 모달 닫기 (게임 방법 등)
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      const ov = $('#ov-modal'); if (ov && ov.classList.contains('on')) UI.closeModal();
    });
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', UI.init); else UI.init();
})(window);
