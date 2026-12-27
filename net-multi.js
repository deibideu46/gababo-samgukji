/* ============================================================================
 * 가바보삼국지 ⚔️ 네트워크 대전 (1:1 온라인 + 오프라인 연습 봇)
 * ----------------------------------------------------------------------------
 * · Supabase REST + Realtime(Broadcast + Postgres Changes) 기반 1:1 대전
 * · net-config.js 에 URL / anon(publishable) 키가 설정되면 즉시 온라인 가동
 * · 미설정 상태에서는 '서버 연결 준비 중'을 정직하게 표시하고
 *   AI 봇 연습 모드(오프라인 시뮬레이션, 온라인 매칭 아님)만 제공
 * · 기존 싱글플레이(#panel, 세이브/전투/일기토/포로 등)와 완전히 분리된
 *   전체 화면 오버레이(#net-overlay)로 동작 → 싱글플레이 코드 무수정
 * · 규칙: 가위바위보 3선승 (최대 5라운드, 생명 3)
 *   - 양쪽 제출 전에는 상대 선택을 절대 표시하지 않음
 *   - 서버 RPC(net_submit_pick)가 한 트랜잭션에서 동시 판정 + 전적 기록
 * ========================================================================== */
(function () {
  'use strict';
  if (window.NetMulti && window.NetMulti.__v) return;

  // --------------------------------------------------------------------------
  // 상수 / 순수 규칙 함수 (테스트용으로 window.NetMulti 에도 노출)
  // --------------------------------------------------------------------------
  var HANDS = [
    { id: 0, emoji: '✌️', name: '가위' },
    { id: 1, emoji: '✊', name: '바위' },
    { id: 2, emoji: '✋', name: '보' }
  ];
  var MAX_ROUNDS = 5;
  var WINS_NEEDED = 3;
  var POLL_MS = 2500;
  var LS_CLIENT = 'gababo_net_client_id_v1';
  var LS_NICK = 'gababo_net_nickname_v1';

  // 장수 이름·무력은 게임 본편(가바보삼국지) 장수 데이터와 같은 값
  var ROSTER = [
    { n: '여포', m: 100 }, { n: '장비', m: 98 }, { n: '관우', m: 97 }, { n: '마초', m: 97 },
    { n: '조운', m: 96 }, { n: '허저', m: 96 }, { n: '감녕', m: 94 }, { n: '황충', m: 93 },
    { n: '태사자', m: 93 }, { n: '장료', m: 92 }, { n: '손책', m: 92 }, { n: '하후돈', m: 90 },
    { n: '서황', m: 90 }, { n: '장합', m: 89 }, { n: '강유', m: 89 }, { n: '주유', m: 71 },
    { n: '조조', m: 72 }, { n: '유비', m: 75 }, { n: '제갈량', m: 38 }
  ];

  /** hostPick 기준 가위바위보 판정 → 'host' | 'guest' | 'draw' */
  function judge(hostPick, guestPick) {
    var d = ((hostPick - guestPick) % 3 + 3) % 3;
    return d === 1 ? 'host' : d === 2 ? 'guest' : 'draw';
  }
  /** 판정 결과를 특정 역할('host'|'guest') 시점의 'win'|'lose'|'draw' 로 변환 */
  function resultForRole(role, res) {
    if (res === 'draw') return 'draw';
    return (res === 'host' && role === 'host') || (res === 'guest' && role === 'guest') ? 'win' : 'lose';
  }
  function resultLabel(r) { return r === 'win' ? '승리' : r === 'lose' ? '패배' : '무승부'; }

  // --------------------------------------------------------------------------
  // 유틸
  // --------------------------------------------------------------------------
  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }
  function uuid() {
    try { if (window.crypto && typeof crypto.randomUUID === 'function') return crypto.randomUUID(); } catch (e) {}
    return 'c-xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      var r = Math.random() * 16 | 0, v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }
  function hashStr(str) {
    var h = 5381, s = String(str || '');
    for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
    return h;
  }
  function generalFor(id) { return ROSTER[hashStr(id) % ROSTER.length]; }
  function seqOf(room) {
    var s = room && room.state_json && Number(room.state_json.seq);
    return isFinite(s) ? s : 0;
  }
  function rowOf(data) { return Array.isArray(data) ? data[0] : data; }
  function toast(msg, ms) {
    if (typeof window.toast === 'function') { try { window.toast(msg, ms || 3000); return; } catch (e) {} }
    var el = $('net-inline-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'net-inline-toast';
      el.className = 'net-inline-toast';
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(el._t);
    el._t = setTimeout(function () { el.classList.remove('show'); }, ms || 3000);
  }
  function getCfg() {
    var c = window.GABABO_NET_CONFIG || {};
    var t = Number(c.RANDOM_TIMEOUT_MS);
    return {
      url: String(c.SUPABASE_URL || '').trim(),
      key: String(c.SUPABASE_ANON_KEY || '').trim(),
      cdn: String(c.SUPABASE_JS_CDN || 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2').trim(),
      randomTimeoutMs: t > 0 ? t : 60000
    };
  }
  function isConfigured() {
    if (typeof window.GABABO_NET_IS_CONFIGURED === 'function') return !!window.GABABO_NET_IS_CONFIGURED();
    var c = getCfg();
    return /^https:\/\/\S+$/i.test(c.url) && c.key.length >= 20;
  }

  // --------------------------------------------------------------------------
  // 상태
  // --------------------------------------------------------------------------
  var state = {
    overlayOpen: false,
    screen: 'lobby',            // lobby | waiting | battle | result | ranking
    configured: false,
    clientId: '',
    nickname: '',
    sb: null,
    sdkPromise: null,
    sdkLoading: false,
    sdkError: null,
    dbReady: null,              // null 확인 전 | true | false
    dbMessage: '',
    busy: false,
    lobbyMsg: '',
    room: null,
    role: null,                 // 'host' | 'guest'
    reveal: null,               // state_json.last (이번 라운드 공개 결과)
    pendingPick: null,
    lastSeenSeq: 0,
    lastUpdated: 0,
    channel: null,
    channelStatus: 'idle',
    resubTimer: null,
    pollTimer: null,
    randomTimer: null,
    randomDeadline: 0,
    lastTouch: 0,
    oppPresent: false,
    oppEverPresent: false,
    oppAnnounced: false,
    practice: null,
    confirmOk: null,
    rankingData: null
  };

  // --------------------------------------------------------------------------
  // 스타일 / DOM
  // --------------------------------------------------------------------------
  var NET_CSS = [
    'html.net-modal-open,html.net-modal-open body{overflow:hidden!important}',
    '.net-entry-btn{background:linear-gradient(135deg,rgba(20,38,48,.94),rgba(36,62,74,.96))!important;color:#ffe591!important;border:1px solid #d4af55!important;box-shadow:0 4px 16px rgba(0,0,0,.45);font-weight:800!important}',
    '.net-entry-btn:hover{background:linear-gradient(135deg,#2a4b5a,#3b6474)!important}',
    '.net-entry-row{display:flex;justify-content:center;margin-top:8px}',
    '.net-entry-row .net-entry-btn{margin:0!important;padding:9px 18px!important;font-size:.9rem!important;border-radius:9px!important;width:100%}',
    '#top-net-btn{background:#1d333f;color:#ffe591;border-color:#8a7239;font-weight:700}',
    '@media (max-width:560px){.intro-actions{flex-wrap:wrap;gap:8px;padding:0 12px}.intro-actions button{padding:9px 14px!important;font-size:.88rem!important}}',
    '#net-overlay{position:fixed;inset:0;z-index:1500;display:none;align-items:center;justify-content:center;padding:max(8px,env(safe-area-inset-top)) 8px max(8px,env(safe-area-inset-bottom));background:rgba(6,12,16,.94);backdrop-filter:blur(3px);color:#f3ecd6;font-family:"Nanum Myeongjo",serif,sans-serif;line-height:1.5}',
    '#net-overlay.open{display:flex}',
    '#net-overlay *{box-sizing:border-box}',
    '#net-overlay button{font-family:inherit}',
    '.net-shell{width:min(560px,100%);height:min(94dvh,780px);background:#121e25;border:3px double #c8a24a;border-radius:12px;box-shadow:0 18px 60px rgba(0,0,0,.75);display:flex;flex-direction:column;overflow:hidden;position:relative}',
    '.net-top{flex:0 0 auto;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 12px;background:linear-gradient(180deg,#1b2d37,#102028);border-bottom:1px solid #3c5562}',
    '.net-title{font-size:1.02rem;font-weight:800;color:#ffd97a;letter-spacing:.02em;display:flex;align-items:baseline;gap:7px;flex-wrap:wrap}',
    '.net-title small{font-size:.72rem;font-weight:600;color:#9fb8c8;letter-spacing:.04em}',
    '.net-top-right{display:flex;align-items:center;gap:6px;flex-shrink:0}',
    '.net-conn-badge{font-size:.7rem;font-weight:700;padding:3px 8px;border-radius:999px;white-space:nowrap;border:1px solid #47626c;background:#1b303a;color:#cfe2e8}',
    '.net-conn-badge.ok{border-color:#3ea86b;color:#b9f2cf;background:#153326}',
    '.net-conn-badge.warn{border-color:#d99a1e;color:#ffe0a3;background:#3a2c12}',
    '.net-close{margin:0;padding:6px 12px;border-radius:999px;background:#243842;color:#f3ecd6;border:1px solid #6f8d9a;font-size:.82rem;cursor:pointer}',
    '.net-close:hover{background:#31525f}',
    '.net-screen{flex:1 1 auto;overflow-y:auto;padding:12px;-webkit-overflow-scrolling:touch}',
    '.net-btn{margin:0;padding:9px 14px;border-radius:8px;background:#24414d;color:#f3ecd6;border:1px solid #5f7f8d;font-size:.9rem;font-weight:700;cursor:pointer;line-height:1.3}',
    '.net-btn:hover:not(:disabled){background:#31596a;border-color:#8fb4c2}',
    '.net-btn:active:not(:disabled){transform:scale(.98)}',
    '.net-btn:disabled{opacity:.42;cursor:not-allowed}',
    '.net-btn.primary{background:linear-gradient(135deg,#c99d36,#f0c76a);color:#17130a;border:1px solid #ffe49c;box-shadow:0 3px 12px rgba(0,0,0,.35)}',
    '.net-btn.primary:hover:not(:disabled){background:linear-gradient(135deg,#e0b247,#ffd97a)}',
    '.net-btn.big{width:100%;padding:13px 16px;font-size:1.02rem;font-weight:900;border-radius:10px}',
    '.net-btn.small{padding:6px 10px;font-size:.8rem;border-radius:999px}',
    '.net-btn.danger{background:linear-gradient(135deg,#8f2f28,#c94c42);border-color:#ff8a7e;color:#fff}',
    '.net-btn.danger-ghost{background:#2a1d1c;border-color:#7d4a44;color:#ffb9ae}',
    '.net-row2{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:8px 0}',
    '.net-status-box{border-radius:9px;padding:10px 12px;margin-bottom:10px;border:1px solid #47626c;background:#182a33}',
    '.net-status-box.warn{border-color:#d99a1e;background:#2e2413;color:#ffe6b8}',
    '.net-status-box.err{border-color:#d9534a;background:#331c1a;color:#ffd2cc}',
    '.net-status-box.ok{border-color:#3ea86b;background:#153326;color:#d4f7e2}',
    '.net-status-box.info{border-color:#4f7f96;background:#172b36;color:#d8eaf2}',
    '.net-status-title{font-weight:800;font-size:.95rem;margin-bottom:3px}',
    '.net-status-desc{font-size:.82rem;opacity:.95;line-height:1.5}',
    '.net-status-desc code{background:#0f1a20;border:1px solid #47626c;border-radius:4px;padding:0 4px;font-size:.8em}',
    '.net-status-box .net-btn{margin-top:8px}',
    '.net-nick-row{display:flex;align-items:center;gap:7px;margin-bottom:8px}',
    '.net-nick-row label{font-size:.8rem;color:#9fb8c8;white-space:nowrap;flex:0 0 auto}',
    '.net-nick-row .net-btn{flex:0 0 auto;white-space:nowrap}',
    '.net-nick-row input{flex:1 1 auto;min-width:0;background:#0f1a20;color:#fff;border:1px solid #47626c;border-radius:8px;padding:8px 10px;font:inherit;font-size:.92rem}',
    '.net-nick-row input:focus,.net-join-row input:focus{outline:2px solid #d4af55;outline-offset:1px}',
    '.net-lobby-msg{font-size:.84rem;min-height:1.2em;margin:2px 0 8px;color:#ffe591;font-weight:700}',
    '.net-lobby-msg.err{color:#ff9d93}',
    '.net-online-box,.net-practice-box,.net-wait-box,.net-result-box,.net-rank-box{background:#16262f;border:1px solid #3f5a67;border-radius:10px;padding:11px 12px;margin-bottom:10px}',
    '.net-online-box.disabled{opacity:.72}',
    '.net-section-title{font-weight:800;font-size:.95rem;color:#ffd97a;margin-bottom:6px;display:flex;align-items:center;gap:7px;flex-wrap:wrap}',
    '.net-practice-tag{font-size:.68rem;font-weight:700;color:#121d22;background:#8fd8c8;border-radius:999px;padding:2px 8px}',
    '.net-practice-box{border-color:#3d7a74;background:#13282b}',
    '.net-practice-desc{font-size:.82rem;color:#bfd8d8;line-height:1.55;margin-bottom:9px}',
    '.net-practice-box .net-btn{width:100%}',
    '.net-join-row{display:flex;gap:7px;margin-top:8px}',
    '.net-join-row .net-btn{flex:0 0 auto;white-space:nowrap}',
    '.net-join-row input{flex:1 1 auto;min-width:0;background:#0f1a20;color:#ffe591;border:1px solid #47626c;border-radius:8px;padding:9px 10px;font:inherit;font-size:1rem;letter-spacing:.16em;text-transform:uppercase;font-weight:800}',
    '.net-join-row input::placeholder{letter-spacing:.02em;font-weight:400;color:#7f98a4}',
    '.net-rule-note{font-size:.76rem;color:#9fb8c8;margin-top:8px;line-height:1.5}',
    '.net-wait-box{text-align:center;padding:18px 14px}',
    '.net-wait-emoji{font-size:2rem;line-height:1.1}',
    '.net-wait-title{font-size:1.12rem;font-weight:900;color:#ffd97a;margin:4px 0 6px}',
    '.net-wait-desc{font-size:.86rem;color:#cfe0e5;line-height:1.6}',
    '.net-code{font-size:2.3rem;font-weight:900;letter-spacing:.34em;color:#ffe591;background:#0d181d;border:2px dashed #b88e2e;border-radius:10px;padding:10px 6px 10px 14px;margin:12px auto 10px;max-width:320px;text-shadow:0 0 18px rgba(240,199,106,.55);user-select:all}',
    '.net-wait-box .net-btn{margin-top:10px}',
    '.net-wait-sub{font-size:.82rem;color:#9fb8c8;margin-top:10px}',
    '.net-random-countdown{font-size:1.05rem;color:#ffe591;font-weight:800;margin:6px 0}',
    '.net-random-countdown b{font-size:1.4rem;color:#ffd23f}',
    '.net-wait-code-small{font-size:.84rem;color:#cfe0e5;margin-top:10px;display:flex;align-items:center;justify-content:center;gap:8px;flex-wrap:wrap}',
    '.net-inline-code{display:inline-block;background:#0d181d;border:1px dashed #b88e2e;border-radius:6px;padding:2px 8px;color:#ffe591;letter-spacing:.14em;font-size:1rem}',
    '.net-spinner{width:30px;height:30px;border:3px solid #33505c;border-top-color:#ffd97a;border-radius:50%;margin:14px auto 4px;animation:net-spin .8s linear infinite}',
    '@keyframes net-spin{to{transform:rotate(360deg)}}',
    '.net-battle-head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px}',
    '.net-mode-badge{font-size:.74rem;font-weight:800;padding:4px 9px;border-radius:999px;border:1px solid #47626c;background:#1b303a;color:#e6f2f7}',
    '.net-mode-badge.online{border-color:#c9564a;color:#ffd0c9;background:#351b19}',
    '.net-mode-badge.practice{border-color:#3d9a8f;color:#c9fff4;background:#122c2c}',
    '.net-round{font-size:.84rem;font-weight:800;color:#ffd97a;background:#1b2a33;border:1px solid #6f6a45;border-radius:999px;padding:4px 10px}',
    '.net-arena{display:grid;grid-template-columns:1fr auto 1fr;gap:7px;align-items:stretch;margin:4px 0 8px}',
    '.net-fighter{position:relative;background:#0f1a20;border:1.5px solid #47626c;border-radius:10px;padding:9px 9px 8px;overflow:hidden;transition:border-color .25s,box-shadow .25s,transform .2s}',
    '.net-fighter.me{border-color:#3ea86b}',
    '.net-fighter.foe{border-color:#c9564a}',
    '.net-fighter.winner{border-color:#ffd23f;box-shadow:0 0 14px rgba(255,210,63,.55);transform:scale(1.02)}',
    '.net-fighter.loser{border-color:#ff5a52;box-shadow:0 0 14px rgba(255,90,82,.5);animation:net-shake .38s ease-in-out}',
    '.net-fighter.draw{border-color:#93b4c4}',
    '.net-role{font-size:.72rem;letter-spacing:.02em;margin-bottom:2px;color:#cfe0e5;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.net-fighter.me .net-role{color:#7ee2a8}',
    '.net-fighter.foe .net-role{color:#ff9b93}',
    '.net-gen-name{font-size:1.12rem;font-weight:900;color:#fff;line-height:1.25;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.net-gen-might{font-size:.68rem;font-weight:600;color:#9fb8c8;margin-left:2px}',
    '.net-hp-row{display:flex;justify-content:space-between;align-items:baseline;font-size:.76rem;margin:5px 0 3px;color:#d9e5e8}',
    '.net-hp-row b{font-size:.95rem;color:#fff}',
    '.net-hp-track{height:11px;background:#24333b;border-radius:999px;overflow:hidden;border:1px solid #3c525c}',
    '.net-hp-fill{height:100%;border-radius:999px;transition:width .45s cubic-bezier(.22,.8,.36,1)}',
    '.net-hp-fill.me-high{background:linear-gradient(90deg,#2fa866,#5ce08e)}',
    '.net-hp-fill.me-mid{background:linear-gradient(90deg,#d99a1e,#f5cb5c)}',
    '.net-hp-fill.me-low{background:linear-gradient(90deg,#c43b31,#ff6b61)}',
    '.net-hp-fill.foe-high{background:linear-gradient(90deg,#d94e43,#ff7a6b)}',
    '.net-hp-fill.foe-mid{background:linear-gradient(90deg,#d97b1e,#f5a94c)}',
    '.net-hp-fill.foe-low{background:linear-gradient(90deg,#9e2121,#e84a4a)}',
    '.net-hearts{font-size:.78rem;letter-spacing:1px;margin-top:4px}',
    '.net-wins{font-size:.74rem;font-weight:700;color:#ffd97a;margin-top:3px}',
    '.net-vs{align-self:center;text-align:center;font-weight:900;color:#f0c76a;font-size:1rem;min-width:30px}',
    '.net-dmg{position:absolute;top:5px;right:8px;font-weight:900;font-size:1.05rem;color:#ffea70;text-shadow:0 1px 4px #000,0 0 8px rgba(255,60,50,.9);animation:net-dmg-float .95s ease-out forwards;pointer-events:none;z-index:2}',
    '@keyframes net-dmg-float{0%{opacity:1;transform:translateY(0) scale(1.15)}65%{opacity:1;transform:translateY(-12px) scale(1)}100%{opacity:0;transform:translateY(-22px) scale(.9)}}',
    '@keyframes net-shake{0%,100%{transform:translateX(0)}20%{transform:translateX(-6px) rotate(-1deg)}40%{transform:translateX(6px) rotate(1deg)}60%{transform:translateX(-4px)}80%{transform:translateX(4px)}}',
    '.net-clash-bar{display:flex;justify-content:center;align-items:center;gap:10px;background:#101c22;border:1px solid #3d5662;border-radius:9px;padding:8px 10px;margin:6px 0;min-height:56px;text-align:center}',
    '.net-clash-bar.win{border-color:#4ad689;background:#12291f}',
    '.net-clash-bar.lose{border-color:#ff7b70;background:#2d1716}',
    '.net-clash-bar.draw{border-color:#7ea1b2;background:#1b2c34}',
    '.net-clash-hand{font-size:1.9rem;line-height:1;min-width:38px}',
    '.net-clash-hand.hidden-hand{filter:grayscale(.6);opacity:.85}',
    '.net-clash-mid{display:flex;flex-direction:column;align-items:center;gap:2px}',
    '.net-clash-mid small{font-size:.76rem;color:#cfe0e5}',
    '.net-res-badge{font-size:.92rem;font-weight:800;padding:3px 12px;border-radius:999px;white-space:nowrap}',
    '.net-res-badge.win{background:#1f6f44;color:#d6ffe6;border:1px solid #4ad689}',
    '.net-res-badge.lose{background:#7a2520;color:#ffdcd8;border:1px solid #ff7b70}',
    '.net-res-badge.draw{background:#35515e;color:#e6f2f7;border:1px solid #7ea1b2}',
    '.net-res-badge.wait{background:#3d3419;color:#ffe6a8;border:1px solid #c9a440}',
    '.net-clash-badge{font-size:.88rem;font-weight:700;padding:4px 12px;border-radius:999px;white-space:nowrap;background:#243842;color:#f3ecd6;border:1px solid #536e7a}',
    '.net-opp-hint{font-size:.82rem;font-weight:800;color:#ffe28a;background:#3a2d10;border:1px solid #b88e2e;border-radius:8px;padding:6px 10px;margin:6px 0;text-align:center}',
    '.net-wait-opp{font-size:.84rem;color:#ffe591;font-weight:700;text-align:center;margin:8px 0;line-height:1.5}',
    '.net-hide-note{display:block;font-size:.74rem;font-weight:400;color:#9fb8c8;margin-top:2px}',
    '.net-rps{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:10px 0 6px}',
    '.net-rps-btn{margin:0;padding:10px 6px;border-radius:11px;background:#1c3440;color:#fff;border:1.5px solid #5f7f8d;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:3px;transition:transform .12s,background-color .15s,border-color .15s}',
    '.net-rps-btn:hover{background:#2a4f60;border-color:#d4af55;transform:translateY(-2px)}',
    '.net-rps-btn:active{transform:scale(.96)}',
    '.net-rps-emoji{font-size:1.75rem;line-height:1}',
    '.net-rps-name{font-size:.82rem;font-weight:800;color:#ffe591}',
    '.net-rps-btn:disabled{opacity:.4;cursor:not-allowed;transform:none}',
    '.net-battle-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-top:10px;padding-top:8px;border-top:1px solid #2f4753}',
    '.net-foot-note{font-size:.74rem;color:#9fb8c8;line-height:1.4}',
    '.net-result-box{text-align:center;padding:18px 14px}',
    '.net-result-box.win{border-color:#c8a24a;background:linear-gradient(180deg,#1a3328,#16262f)}',
    '.net-result-box.lose{border-color:#8a4a44;background:linear-gradient(180deg,#2a1b1a,#16262f)}',
    '.net-result-emoji{font-size:2.6rem;line-height:1.1}',
    '.net-result-title{margin:4px 0 6px;font-size:1.5rem;color:#ffd97a;letter-spacing:.04em}',
    '.net-result-score{font-size:1rem;color:#e6f2f7;margin-bottom:10px}',
    '.net-result-score b{font-size:1.45rem;color:#fff;margin:0 6px}',
    '.net-result-sub{font-size:.84rem;color:#cfe0e5;margin:8px 0 12px;line-height:1.55}',
    '.net-result-actions{display:flex;flex-direction:column;gap:8px}',
    '.net-result-note{font-size:.74rem;color:#9fb8c8;margin-top:9px}',
    '.net-rank-head{display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:8px}',
    '.net-rank-head .net-section-title{margin:0;font-size:.9rem}',
    '.net-rank-sub{font-size:.8rem;font-weight:800;color:#8fd8c8;margin:10px 0 5px}',
    '.net-rank-row{display:grid;grid-template-columns:28px 1fr auto;gap:6px;align-items:center;padding:6px 8px;border:1px solid #33505c;border-radius:7px;margin-bottom:4px;background:#0f1a20;font-size:.84rem}',
    '.net-rank-row .rk{font-weight:900;color:#ffd97a;text-align:center}',
    '.net-rank-row .nm{font-weight:800;color:#fff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.net-rank-row .sc{color:#cfe0e5;font-size:.78rem;white-space:nowrap}',
    '.net-rank-row .sc b{color:#8fd8c8}',
    '.net-recent-row{display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding:5px 8px;border-bottom:1px dashed #2f4753;font-size:.8rem}',
    '.net-recent-row .w{color:#8ff0b6;font-weight:800}',
    '.net-recent-row .l{color:#ff9d93}',
    '.net-recent-row .s{color:#ffd97a;font-weight:800}',
    '.net-recent-row small{color:#8ba3ae;margin-left:auto;font-size:.7rem}',
    '.net-empty{font-size:.84rem;color:#9fb8c8;text-align:center;padding:10px 4px}',
    '.net-confirm{position:absolute;inset:0;z-index:5;background:rgba(5,10,13,.78);display:flex;align-items:center;justify-content:center;padding:16px}',
    '.net-confirm[hidden]{display:none}',
    '.net-confirm-box{width:min(360px,100%);background:#172a33;border:2px solid #c8a24a;border-radius:10px;padding:14px;text-align:center;box-shadow:0 12px 40px rgba(0,0,0,.7)}',
    '.net-confirm-title{font-weight:900;color:#ffd97a;margin-bottom:6px}',
    '.net-confirm-msg{font-size:.86rem;color:#e6f2f7;line-height:1.55;margin-bottom:12px}',
    '.net-confirm-actions{display:flex;justify-content:center;gap:8px;flex-wrap:wrap}',
    '.net-inline-toast{position:fixed;left:50%;bottom:26px;transform:translate(-50%,20px);max-width:min(92vw,440px);background:#101c24;border:2px solid #ffd166;color:#fff3cf;padding:10px 14px;border-radius:12px;font-weight:700;font-size:.86rem;line-height:1.4;text-align:center;z-index:1700;opacity:0;pointer-events:none;transition:opacity .25s,transform .25s;box-shadow:0 10px 30px rgba(0,0,0,.6)}',
    '.net-inline-toast.show{opacity:1;transform:translate(-50%,0)}',
    '@media (max-width:400px){.net-screen{padding:9px}.net-fighter{padding:7px}.net-gen-name{font-size:1rem}.net-clash-hand{font-size:1.6rem}.net-code{font-size:1.9rem;letter-spacing:.26em}.net-title{font-size:.94rem}}'
  ].join('\n');

  var NET_HTML =
    '<div id="net-overlay" role="dialog" aria-modal="true" aria-label="가바보삼국지 네트워크 대전">' +
      '<div class="net-shell">' +
        '<div class="net-top">' +
          '<div class="net-title">⚔️ 네트워크 대전 <small>1:1 가바보 삼국지</small></div>' +
          '<div class="net-top-right">' +
            '<span id="net-conn-badge" class="net-conn-badge" hidden></span>' +
            '<button type="button" id="net-close" class="net-close">✕ 닫기</button>' +
          '</div>' +
        '</div>' +
        '<div id="net-screen" class="net-screen"></div>' +
        '<div id="net-confirm" class="net-confirm" hidden>' +
          '<div class="net-confirm-box">' +
            '<div id="net-confirm-title" class="net-confirm-title">확인</div>' +
            '<div id="net-confirm-msg" class="net-confirm-msg"></div>' +
            '<div class="net-confirm-actions">' +
              '<button type="button" id="net-confirm-ok" class="net-btn danger">확인</button>' +
              '<button type="button" id="net-confirm-cancel" class="net-btn">취소</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>' +
    '</div>';

  function ensureDom() {
    if ($('net-overlay')) return;
    var style = document.createElement('style');
    style.id = 'net-multi-style';
    style.textContent = NET_CSS;
    document.head.appendChild(style);

    var tpl = document.createElement('div');
    tpl.innerHTML = NET_HTML;
    while (tpl.firstChild) document.body.appendChild(tpl.firstChild);

    $('net-close').addEventListener('click', function () { requestClose(); });
    $('net-confirm-cancel').addEventListener('click', function () { hideConfirm(); });
    $('net-confirm-ok').addEventListener('click', function () {
      var fn = state.confirmOk;
      hideConfirm();
      if (typeof fn === 'function') { try { fn(); } catch (e) { console.warn('[NetMulti] confirm action error', e); } }
    });
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape' || !state.overlayOpen) return;
      var c = $('net-confirm');
      if (c && !c.hidden) hideConfirm();
      else requestClose();
    });
  }

  function netConfirm(msgHtml, onOk) {
    var el = $('net-confirm');
    if (!el) return;
    $('net-confirm-msg').innerHTML = msgHtml;
    state.confirmOk = onOk;
    el.hidden = false;
  }
  function hideConfirm() {
    var el = $('net-confirm');
    if (el) el.hidden = true;
    state.confirmOk = null;
  }

  // --------------------------------------------------------------------------
  // 로컬 저장: clientId UUID / 군주 이름
  // --------------------------------------------------------------------------
  function getOrCreateClientId() {
    try {
      var id = localStorage.getItem(LS_CLIENT);
      if (!id || !/^[a-z0-9-]{8,}$/i.test(id)) {
        id = uuid();
        localStorage.setItem(LS_CLIENT, id);
      }
      return id;
    } catch (e) { return uuid(); }
  }
  function saveNicknameLocal(v) { try { localStorage.setItem(LS_NICK, v); } catch (e) {} }
  function getSavedNickname() {
    try {
      var v = (localStorage.getItem(LS_NICK) || '').trim();
      if (v) return v.slice(0, 16);
    } catch (e) {}
    var nick = '군주' + String(Math.floor(1000 + Math.random() * 9000));
    saveNicknameLocal(nick);
    return nick;
  }
  function readNicknameInput() {
    var el = $('net-nickname');
    if (el) {
      var v = String(el.value || '').trim().slice(0, 16);
      if (v) {
        if (v !== state.nickname) { state.nickname = v; saveNicknameLocal(v); }
      } else {
        el.value = state.nickname;
      }
    }
    return state.nickname || '군주';
  }

  // --------------------------------------------------------------------------
  // Supabase SDK 동적 로드 + 오류 매핑
  // --------------------------------------------------------------------------
  function ensureSdk() {
    if (state.sb) return Promise.resolve(state.sb);
    if (window.supabase && typeof window.supabase.createClient === 'function') {
      var c0 = getCfg();
      state.sb = window.supabase.createClient(c0.url, c0.key, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
      });
      return Promise.resolve(state.sb);
    }
    if (state.sdkPromise) return state.sdkPromise;
    var c = getCfg();
    state.sdkPromise = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.async = true;
      s.src = c.cdn;
      s.dataset.netSupabase = '1';
      s.onload = function () { resolve(); };
      s.onerror = function () { state.sdkPromise = null; reject(new Error('CDN_LOAD_FAILED')); };
      document.head.appendChild(s);
    }).then(function () {
      if (!window.supabase || typeof window.supabase.createClient !== 'function') {
        state.sdkPromise = null;
        throw new Error('SDK_UNAVAILABLE');
      }
      var cc = getCfg();
      state.sb = window.supabase.createClient(cc.url, cc.key, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
      });
      return state.sb;
    });
    return state.sdkPromise;
  }

  function mapNetError(e) {
    var msg = String((e && (e.message || e.error_description || e.error || e.details)) || e || '');
    var code = String((e && e.code) || '');
    if (code === 'PGRST202' || code === '42883' || /PGRST202|42883|Could not find the function/i.test(msg)) {
      return 'DB 함수 준비 중 — Supabase SQL Editor에서 supabase-schema.sql을 실행(Run)해 주세요.';
    }
    if (code === 'PGRST205' || code === '42P01' || /PGRST205|42P01|Could not find the table/i.test(msg)) {
      return 'DB 테이블 준비 중 — Supabase SQL Editor에서 supabase-schema.sql을 실행(Run)해 주세요.';
    }
    if (/ROOM_NOT_FOUND/.test(msg)) return '그런 코드의 방이 없습니다. 코드를 다시 확인해 주세요.';
    if (/ROOM_FULL_OR_STARTED/.test(msg)) return '이미 대전이 시작됐거나 정원이 찬 방입니다.';
    if (/INVALID_CODE/.test(msg)) return '방 코드는 영문·숫자 6자리입니다.';
    if (/NOT_IN_ROOM/.test(msg)) return '이 방의 참가자가 아닙니다.';
    if (/NO_OPPONENT/.test(msg)) return '상대가 입장하지 않았습니다.';
    if (/Failed to fetch|NetworkError|Load failed|TypeError: fetch|ERR_NAME|ERR_INTERNET/i.test(msg)) {
      return '서버에 연결하지 못했습니다. 인터넷 연결을 확인해 주세요.';
    }
    if (/Invalid API key|JWT|401|403|apikey|Unauthorized/i.test(msg)) {
      return 'Supabase 키가 올바르지 않습니다. net-config.js 설정을 확인해 주세요.';
    }
    return msg || '알 수 없는 오류가 발생했습니다.';
  }

  async function rpc(name, params) {
    if (!state.sb) throw new Error('SDK_NOT_READY');
    var res = await state.sb.rpc(name, params);
    if (res.error) throw res.error;
    return res.data;
  }

  async function checkDbReady(force) {
    if (!state.sb) return;
    if (state.dbReady !== null && !force) return;
    try {
      var res = await state.sb.from('net_rooms').select('code').limit(1);
      if (res.error) {
        state.dbReady = false;
        state.dbMessage = mapNetError(res.error);
      } else {
        state.dbReady = true;
        state.dbMessage = '';
      }
    } catch (e) {
      state.dbReady = false;
      state.dbMessage = mapNetError(e);
    }
    if (state.overlayOpen && state.screen === 'lobby') renderLobby();
  }
  function noteDbError(e) {
    var m = mapNetError(e);
    if (/DB 테이블 준비 중|DB 함수 준비 중/.test(m)) {
      state.dbReady = false;
      state.dbMessage = m;
    }
    return m;
  }

  // --------------------------------------------------------------------------
  // 렌더: 공통
  // --------------------------------------------------------------------------
  function render() {
    if (!state.overlayOpen) return;
    if (state.screen === 'lobby') renderLobby();
    else if (state.screen === 'waiting') renderWaiting();
    else if (state.screen === 'battle') {
      if (state.practice && state.practice.phase === 'over') renderResult();
      else renderBattle();
    }
    else if (state.screen === 'result') renderResult();
    // ranking 은 openRanking() 이 비동기로 직접 렌더
  }

  function updateConnectionBadge() {
    var el = $('net-conn-badge');
    if (!el) return;
    if (!isConfigured()) { el.hidden = true; return; }
    el.hidden = false;
    if (state.channel && state.channelStatus === 'SUBSCRIBED') {
      if (state.room && state.room.status === 'playing') {
        if (state.oppEverPresent && !state.oppPresent) {
          el.textContent = '⚠️ 상대 연결 끊김?';
          el.className = 'net-conn-badge warn';
        } else if (state.oppPresent) {
          el.textContent = '🟢 상대 접속 중';
          el.className = 'net-conn-badge ok';
        } else {
          el.textContent = '🟢 실시간 연결됨';
          el.className = 'net-conn-badge ok';
        }
      } else {
        el.textContent = '🟢 실시간 연결됨';
        el.className = 'net-conn-badge ok';
      }
    } else if (state.room) {
      el.textContent = '📡 실시간 연결 중…';
      el.className = 'net-conn-badge warn';
    } else {
      el.textContent = '🟢 서버 연결됨';
      el.className = 'net-conn-badge ok';
    }
  }

  // --------------------------------------------------------------------------
  // 렌더: 로비
  // --------------------------------------------------------------------------
  function renderLobby() {
    state.screen = 'lobby';
    updateConnectionBadge();
    var configured = isConfigured();
    var sdkOk = !!state.sb;
    var statusHtml = '';

    if (!configured) {
      statusHtml =
        '<div class="net-status-box warn" id="net-status-box">' +
          '<div class="net-status-title">⚠️ 서버 연결 준비 중 (Supabase 키 설정 전)</div>' +
          '<div class="net-status-desc">온라인 대전 서버가 아직 연결되지 않았습니다. <code>net-config.js</code>에 Supabase Project URL과 anon(publishable) 키를 넣으면 온라인 방 만들기·랜덤 매칭이 켜집니다.<br>지금은 아래 <b>연습 모드</b>로 1:1 가위바위보 3선승 규칙만 체험할 수 있습니다.</div>' +
        '</div>';
    } else if (state.sdkError) {
      statusHtml =
        '<div class="net-status-box err" id="net-status-box">' +
          '<div class="net-status-title">🔴 서버 라이브러리를 불러오지 못했습니다</div>' +
          '<div class="net-status-desc">' + esc(state.sdkError) + '</div>' +
          '<button type="button" id="net-sdk-retry" class="net-btn small">🔄 다시 시도</button>' +
        '</div>';
    } else if (!sdkOk || state.sdkLoading) {
      statusHtml =
        '<div class="net-status-box info" id="net-status-box">' +
          '<div class="net-status-title">⏳ 서버에 연결하는 중…</div>' +
          '<div class="net-status-desc">Supabase 라이브러리를 불러오고 있습니다.</div>' +
        '</div>';
    } else if (state.dbReady === false) {
      statusHtml =
        '<div class="net-status-box warn" id="net-status-box">' +
          '<div class="net-status-title">🟡 서버 연결됨 · DB 테이블 준비 중</div>' +
          '<div class="net-status-desc">' + esc(state.dbMessage || 'Supabase SQL Editor에서 supabase-schema.sql을 실행(Run)하면 바로 온라인 대전이 켜집니다.') + '</div>' +
          '<button type="button" id="net-db-recheck" class="net-btn small">🔄 다시 확인</button>' +
        '</div>';
    } else {
      statusHtml =
        '<div class="net-status-box ok" id="net-status-box">' +
          '<div class="net-status-title">🟢 서버 연결됨 · 온라인 대전 준비 완료</div>' +
          '<div class="net-status-desc">접속한 군주끼리 <b>코드 대전</b> 또는 <b>🎲 랜덤 매칭</b>으로 1:1 대결할 수 있습니다.</div>' +
        '</div>';
    }

    var onlineDisabled = (!configured || !sdkOk) ? ' disabled' : '';

    var html =
      statusHtml +
      '<div class="net-nick-row">' +
        '<label for="net-nickname">군주 이름</label>' +
        '<input id="net-nickname" type="text" maxlength="16" value="' + esc(state.nickname) + '" placeholder="군주 이름">' +
        '<button type="button" id="net-nick-save" class="net-btn small">저장</button>' +
      '</div>' +
      '<div class="net-lobby-msg' + (state.lobbyError ? ' err' : '') + '" id="net-lobby-msg" role="status">' + esc(state.lobbyMsg || '') + '</div>' +
      '<div class="net-online-box' + (onlineDisabled ? ' disabled' : '') + '">' +
        '<div class="net-section-title">⚔️ 온라인 1:1 대전</div>' +
        '<button type="button" id="net-random-btn" class="net-btn primary big"' + onlineDisabled + '>🎲 랜덤 매칭 (접속한 군주끼리)</button>' +
        '<div class="net-row2">' +
          '<button type="button" id="net-create-btn" class="net-btn"' + onlineDisabled + '>🏠 방 만들기 (코드)</button>' +
          '<button type="button" id="net-rank-open" class="net-btn"' + onlineDisabled + '>🏆 랭킹·최근 전적</button>' +
        '</div>' +
        '<div class="net-join-row">' +
          '<input id="net-code-input" type="text" maxlength="6" placeholder="6자리 방 코드" autocapitalize="characters" autocomplete="off" spellcheck="false"' + onlineDisabled + '>' +
          '<button type="button" id="net-join-btn" class="net-btn"' + onlineDisabled + '>코드로 참가</button>' +
        '</div>' +
        '<div class="net-rule-note">가위바위보 3선승 (최대 5라운드) · 양쪽 다 손을 낸 뒤에만 동시 공개 · 승패는 서버가 판정하고 전적·랭킹에 기록됩니다.</div>' +
      '</div>' +
      '<div class="net-practice-box">' +
        '<div class="net-section-title">🧪 연습 모드 <span class="net-practice-tag">오프라인 · AI 봇 시뮬레이션</span></div>' +
        '<div class="net-practice-desc">실제 온라인 매칭이 아닙니다. 온라인 서버 없이 1:1 가위바위보 3선승 규칙과 화면을 미리 체험해 보세요. <b>연습 결과는 랭킹·전적에 기록되지 않습니다.</b></div>' +
        '<button type="button" id="net-practice-start" class="net-btn primary">🤖 AI 봇과 연습 대전</button>' +
      '</div>';

    $('net-screen').innerHTML = html;

    // 이벤트 연결
    $('net-nick-save').addEventListener('click', function () {
      var v = readNicknameInput();
      toast('👤 군주 이름 저장: ' + v);
    });
    $('net-nickname').addEventListener('keydown', function (e) { if (e.key === 'Enter') { readNicknameInput(); e.target.blur(); } });
    $('net-nickname').addEventListener('change', function () { readNicknameInput(); });
    $('net-practice-start').addEventListener('click', startPractice);
    if ($('net-sdk-retry')) $('net-sdk-retry').addEventListener('click', retrySdk);
    if ($('net-db-recheck')) $('net-db-recheck').addEventListener('click', function () {
      state.dbMessage = ''; state.dbReady = null; checkDbReady(true);
    });
    if (!onlineDisabled) {
      $('net-random-btn').addEventListener('click', startRandomMatch);
      $('net-create-btn').addEventListener('click', createCodeRoom);
      $('net-join-btn').addEventListener('click', joinByCode);
      $('net-rank-open').addEventListener('click', openRanking);
      $('net-code-input').addEventListener('keydown', function (e) { if (e.key === 'Enter') joinByCode(); });
      $('net-code-input').addEventListener('input', function (e) {
        e.target.value = String(e.target.value || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
      });
    }
  }

  function setLobbyMsg(text, isError) {
    state.lobbyMsg = text || '';
    state.lobbyError = !!isError;
    var el = $('net-lobby-msg');
    if (el) {
      el.textContent = state.lobbyMsg;
      el.className = 'net-lobby-msg' + (isError ? ' err' : '');
    }
  }

  function retrySdk() {
    state.sdkError = null;
    state.sdkPromise = null;
    state.sdkLoading = true;
    renderLobby();
    ensureSdk().then(function () {
      state.sdkLoading = false;
      state.dbReady = null;
      return checkDbReady(true);
    }).then(function () {
      if (state.overlayOpen && state.screen === 'lobby') renderLobby();
    }).catch(function () {
      state.sdkLoading = false;
      state.sdkError = 'Supabase 라이브러리(CDN)를 불러오지 못했습니다. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.';
      if (state.overlayOpen && state.screen === 'lobby') renderLobby();
    });
  }

  // --------------------------------------------------------------------------
  // 온라인: 방 만들기 / 코드 참가 / 랜덤 매칭
  // --------------------------------------------------------------------------
  function setBusyMessage(text) {
    state.lobbyMsg = text || '';
    state.lobbyError = false;
    var el = $('net-lobby-msg');
    if (el) { el.textContent = state.lobbyMsg; el.className = 'net-lobby-msg'; }
  }

  function busyStart(label) {
    if (state.busy) return false;
    state.busy = true;
    setBusyMessage(label);
    var ids = ['net-random-btn', 'net-create-btn', 'net-join-btn', 'net-rank-open'];
    ids.forEach(function (id) { var b = $(id); if (b) b.disabled = true; });
    return true;
  }
  function busyEnd() {
    state.busy = false;
    ['net-random-btn', 'net-create-btn', 'net-join-btn', 'net-rank-open'].forEach(function (id) {
      var b = $(id); if (b && !b.dataset.locked) b.disabled = false;
    });
  }

  async function createCodeRoom() {
    var name = readNicknameInput();
    if (!busyStart('방을 만드는 중…')) return;
    try {
      var data = await rpc('net_create_room', { p_client_id: state.clientId, p_name: name, p_mode: 'code' });
      var room = rowOf(data);
      if (!room) throw new Error('방을 만들지 못했습니다.');
      state.dbReady = true;
      state.busy = false;
      enterRoom(room);
    } catch (e) {
      var m = noteDbError(e);
      state.busy = false;
      state.lobbyMsg = m;
      state.lobbyError = true;
      renderLobby();
      toast('⚠️ ' + m);
    }
  }

  async function joinByCode() {
    var input = $('net-code-input');
    var code = String(input ? input.value : '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length !== 6) {
      setLobbyMsg('방 코드는 영문·숫자 6자리입니다. (예: 7K2M9Q)', true);
      toast('⚠️ 방 코드는 영문·숫자 6자리입니다.');
      return;
    }
    var name = readNicknameInput();
    if (!busyStart('방에 입장하는 중…')) return;
    try {
      var data = await rpc('net_join_room', { p_code: code, p_client_id: state.clientId, p_name: name });
      var room = rowOf(data);
      if (!room) throw { message: 'ROOM_NOT_FOUND' };
      state.dbReady = true;
      state.busy = false;
      enterRoom(room);
    } catch (e) {
      var m = noteDbError(e);
      state.busy = false;
      state.lobbyMsg = m;
      state.lobbyError = true;
      renderLobby();
      toast('⚠️ ' + m);
    }
  }

  async function startRandomMatch() {
    var name = readNicknameInput();
    if (!busyStart('🎲 접속한 군주를 찾는 중…')) return;
    try {
      var data = await rpc('match_random_room', { p_client_id: state.clientId, p_name: name });
      var room = rowOf(data);
      if (!room) throw new Error('매칭 방을 찾지 못했습니다.');
      state.dbReady = true;
      state.busy = false;
      enterRoom(room);
    } catch (e) {
      var m = noteDbError(e);
      state.busy = false;
      state.lobbyMsg = m;
      state.lobbyError = true;
      renderLobby();
      toast('⚠️ ' + m);
    }
  }

  // --------------------------------------------------------------------------
  // 온라인: 방 입장 / 실시간 구독 / 폴링
  // --------------------------------------------------------------------------
  function enterRoom(room) {
    cleanupOnline(false);
    state.room = room;
    state.role = (room.host_id === state.clientId) ? 'host' : 'guest';
    state.lastSeenSeq = seqOf(room);
    var last = room.state_json && room.state_json.last;
    state.reveal = (last && Number(last.seq) === state.lastSeenSeq) ? last : null;
    state.pendingPick = null;
    state.lastUpdated = Date.parse(room.updated_at) || Date.now();
    state.oppAnnounced = false;
    state.oppPresent = false;
    state.oppEverPresent = false;
    state.lobbyMsg = '';
    state.lobbyError = false;
    if (room.status === 'waiting') state.screen = 'waiting';
    else if (room.status === 'finished') state.screen = 'result';
    else state.screen = 'battle';
    render();
    subscribeRoom(room.code);
    startPolling(room.code);
    if (room.status === 'waiting') startWaiting(room);
    if (room.status === 'playing') setTimeout(function () { broadcastSignal('join'); }, 350);
  }

  function subscribeRoom(code) {
    var sb = state.sb;
    if (!sb) return;
    try {
      var ch = sb.channel('net-room-' + code, {
        config: { broadcast: { self: false }, presence: { key: state.clientId } }
      });
      ch.on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'net_rooms', filter: 'code=eq.' + code }, function (payload) {
        if (payload && payload.new) applyRoom(payload.new, 'realtime');
      });
      ch.on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'net_rooms', filter: 'code=eq.' + code }, function () {
        onRoomClosed();
      });
      ch.on('broadcast', { event: 'signal' }, function (msg) {
        handleSignal(msg && msg.payload ? msg.payload : msg);
      });
      ch.on('presence', { event: 'sync' }, function () { updatePresence(); });
      ch.subscribe(function (status) {
        state.channelStatus = status;
        if (status === 'SUBSCRIBED') {
          try { ch.track({ client_id: state.clientId, name: state.nickname }); } catch (e) {}
          if (state.room && state.room.code === code && state.room.status === 'waiting') broadcastSignal('join');
          updateConnectionBadge();
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          updateConnectionBadge();
          scheduleResubscribe(code);
        }
      });
      state.channel = ch;
    } catch (e) {
      console.warn('[NetMulti] realtime subscribe failed', e);
    }
  }

  function leaveChannel() {
    if (state.resubTimer) { clearTimeout(state.resubTimer); state.resubTimer = null; }
    if (state.channel) {
      try { if (typeof state.channel.unsubscribe === 'function') state.channel.unsubscribe(); } catch (e) {}
    }
    state.channel = null;
    state.channelStatus = 'idle';
    state.oppPresent = false;
    updateConnectionBadge();
  }

  function scheduleResubscribe(code) {
    if (state.resubTimer) return;
    state.resubTimer = setTimeout(function () {
      state.resubTimer = null;
      if (!state.overlayOpen || !state.room || state.room.code !== code) return;
      var ch = state.channel;
      if (ch) { try { ch.unsubscribe(); } catch (e) {} }
      state.channel = null;
      subscribeRoom(code);
    }, 2500);
  }

  function updatePresence() {
    var ch = state.channel;
    if (!ch || !state.room) return;
    var ids = [];
    try {
      var st = ch.presenceState() || {};
      Object.keys(st).forEach(function (k) {
        (st[k] || []).forEach(function (p) { if (p && p.client_id) ids.push(p.client_id); });
      });
    } catch (e) {}
    var oppId = state.role === 'host' ? state.room.guest_id : state.room.host_id;
    if (oppId && oppId !== state.clientId) {
      var seen = ids.indexOf(oppId) !== -1;
      if (seen) state.oppEverPresent = true;
      if (seen !== state.oppPresent) {
        state.oppPresent = seen;
        if (state.overlayOpen && state.screen === 'battle' && state.room.status === 'playing') renderBattle();
        else updateConnectionBadge();
      }
    }
    updateConnectionBadge();
  }

  function handleSignal(p) {
    if (!p || !p.client_id || p.client_id === state.clientId) return;
    if (p.type === 'pick' && state.room && state.room.status === 'playing' && !state.reveal && state.screen === 'battle') {
      state.oppAnnounced = true;
      renderBattle();
    }
    if (p.type === 'join' && state.room && state.room.status === 'waiting') fetchRoomOnce();
  }

  function broadcastSignal(type) {
    try {
      if (state.channel && state.channelStatus === 'SUBSCRIBED') {
        var r = state.channel.send({
          type: 'broadcast', event: 'signal',
          payload: { type: type, client_id: state.clientId, code: state.room ? state.room.code : null }
        });
        if (r && typeof r.catch === 'function') r.catch(function () {});
      }
    } catch (e) {}
  }

  function startPolling(code) {
    stopPolling();
    state.lastTouch = Date.now();
    state.pollTimer = setInterval(function () {
      if (!state.sb || !state.room || state.room.code !== code) return;
      if (state.room.status === 'waiting' && state.role === 'host' && Date.now() - state.lastTouch > 20000) {
        state.lastTouch = Date.now();
        rpc('net_touch_room', { p_code: code, p_client_id: state.clientId }).catch(function () {});
      }
      fetchRoomOnce();
    }, POLL_MS);
  }
  function stopPolling() {
    if (state.pollTimer) { clearInterval(state.pollTimer); state.pollTimer = null; }
  }

  async function fetchRoomOnce() {
    if (!state.sb || !state.room) return;
    var code = state.room.code;
    try {
      var res = await state.sb.from('net_rooms').select('*').eq('code', code).limit(1);
      if (res.error) return;
      if (!state.room || state.room.code !== code) return;
      if (!res.data || !res.data.length) { onRoomClosed(); return; }
      applyRoom(res.data[0], 'poll');
    } catch (e) {}
  }

  function applyRoom(room, source) {
    if (!state.room || !room || room.code !== state.room.code) return;
    var t = Date.parse(room.updated_at) || 0;
    if (t && state.lastUpdated && t < state.lastUpdated - 500) return; // 늦게 도착한 이전 상태 무시
    if (t > state.lastUpdated) state.lastUpdated = t;

    var prev = state.room;
    state.room = room;
    var seq = seqOf(room);
    var last = room.state_json && room.state_json.last;

    if (seq > state.lastSeenSeq) {
      state.lastSeenSeq = seq;
      state.reveal = (last && Number(last.seq) === seq) ? last : null;
      state.pendingPick = null;
      state.oppAnnounced = false;
    }

    updateConnectionBadge();

    if (room.status === 'waiting') {
      if (state.screen !== 'waiting') { state.screen = 'waiting'; startWaiting(room); }
      renderWaiting();
      return;
    }

    if (room.status === 'playing') {
      if (prev.status === 'waiting') {
        state.reveal = null;
        state.pendingPick = null;
        state.oppAnnounced = false;
        state.screen = 'battle';
        stopWaitingTimers();
        toast('⚔️ 상대가 입장했습니다! 대전 시작!');
      }
      if (state.screen !== 'battle') {
        state.screen = 'battle';
        if (state.reveal === null) state.pendingPick = null;
      }
      renderBattle();
      return;
    }

    if (room.status === 'finished') {
      stopWaitingTimers();
      state.screen = 'result';
      renderResult();
    }
  }

  function startWaiting(room) {
    stopWaitingTimers();
    if (room.mode === 'random' && state.role === 'host') {
      state.randomDeadline = Date.now() + getCfg().randomTimeoutMs;
      state.randomTimer = setInterval(function () {
        var remain = Math.max(0, Math.ceil((state.randomDeadline - Date.now()) / 1000));
        var el = $('net-random-countdown');
        if (el) el.textContent = String(remain);
        if (remain <= 0 && state.room && state.room.status === 'waiting') handleRandomTimeout();
      }, 500);
    }
  }
  function stopWaitingTimers() {
    if (state.randomTimer) { clearInterval(state.randomTimer); state.randomTimer = null; }
    state.randomDeadline = 0;
  }

  async function handleRandomTimeout() {
    if (!state.room || state.room.status !== 'waiting') return;
    var code = state.room.code;
    stopWaitingTimers();
    try { await rpc('net_cancel_room', { p_code: code, p_client_id: state.clientId }); } catch (e) {}
    cleanupOnline(true);
    state.lobbyMsg = '⏱ 60초 안에 상대를 찾지 못했습니다. 다시 랜덤 매칭을 시도해 주세요.';
    state.lobbyError = false;
    renderLobby();
    toast(state.lobbyMsg);
  }

  async function cancelWaitingRoom() {
    if (!state.room) return;
    var code = state.room.code;
    var mode = state.room.mode;
    stopWaitingTimers();
    try { await rpc('net_cancel_room', { p_code: code, p_client_id: state.clientId }); } catch (e) {}
    cleanupOnline(true);
    state.lobbyMsg = mode === 'random' ? '랜덤 매칭을 취소했습니다.' : '대기방을 취소했습니다.';
    state.lobbyError = false;
    renderLobby();
    toast(state.lobbyMsg);
  }

  function onRoomClosed() {
    if (!state.room) return;
    var wasHost = state.role === 'host';
    cleanupOnline(true);
    state.lobbyMsg = wasHost ? '방이 닫혔습니다.' : '방이 닫혔습니다. (호스트가 대기를 취소했거나 만료되었습니다)';
    state.lobbyError = false;
    renderLobby();
    toast(state.lobbyMsg);
  }

  function cleanupOnline(resetScreen) {
    stopWaitingTimers();
    stopPolling();
    leaveChannel();
    state.room = null;
    state.role = null;
    state.reveal = null;
    state.pendingPick = null;
    state.lastSeenSeq = 0;
    state.lastUpdated = 0;
    state.oppAnnounced = false;
    state.oppPresent = false;
    state.oppEverPresent = false;
    state.randomDeadline = 0;
    if (resetScreen !== false) state.screen = 'lobby';
  }

  // --------------------------------------------------------------------------
  // 렌더: 대기 화면
  // --------------------------------------------------------------------------
  function copyText(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return legacyCopy(text); });
      }
    } catch (e) {}
    return Promise.resolve(legacyCopy(text));
  }
  function legacyCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch (e) { return false; }
  }
  function copyRoomCode() {
    if (!state.room) return;
    var code = state.room.code;
    copyText(code).then(function (ok) {
      toast(ok ? ('📋 방 코드 복사됨: ' + code) : ('코드를 직접 알려 주세요: ' + code));
    });
  }

  function renderWaiting() {
    var room = state.room;
    if (!room) { renderLobby(); return; }
    var isRandom = room.mode === 'random';
    var hostName = esc(room.host_name || state.nickname);
    var html;
    if (isRandom) {
      var remain = state.randomDeadline ? Math.max(0, Math.ceil((state.randomDeadline - Date.now()) / 1000)) : Math.round(getCfg().randomTimeoutMs / 1000);
      html =
        '<div class="net-wait-box">' +
          '<div class="net-wait-emoji">🎲</div>' +
          '<div class="net-wait-title">랜덤 매칭 중…</div>' +
          '<div class="net-random-countdown">남은 시간 <b id="net-random-countdown">' + remain + '</b>초</div>' +
          '<div class="net-wait-desc"><b>' + hostName + '</b> 군주가 접속한 다른 군주를 찾고 있습니다.<br>같은 시간에 다른 사람이 랜덤 매칭을 누르면 자동으로 연결됩니다.</div>' +
          '<div class="net-wait-code-small">내 대기 코드: <b class="net-inline-code">' + esc(room.code) + '</b> <button type="button" id="net-copy-code" class="net-btn small">📋 복사</button></div>' +
          '<div class="net-spinner" aria-hidden="true"></div>' +
          '<button type="button" id="net-wait-cancel" class="net-btn">🚫 매칭 취소</button>' +
        '</div>';
    } else {
      html =
        '<div class="net-wait-box">' +
          '<div class="net-wait-emoji">🏠</div>' +
          '<div class="net-wait-title">방이 만들어졌습니다</div>' +
          '<div class="net-wait-desc">아래 6자리 코드를 상대에게 알려 주세요.<br>상대가 <b>코드로 참가</b>하면 자동으로 대전이 시작됩니다.</div>' +
          '<div class="net-code" id="net-room-code">' + esc(room.code) + '</div>' +
          '<button type="button" id="net-copy-code" class="net-btn primary">📋 코드 복사</button>' +
          '<div class="net-spinner" aria-hidden="true"></div>' +
          '<div class="net-wait-sub">👑 ' + hostName + ' · 상대 입장을 기다리는 중…</div>' +
          '<button type="button" id="net-wait-cancel" class="net-btn">🚫 대기 취소</button>' +
        '</div>';
    }
    $('net-screen').innerHTML = html;
    $('net-copy-code').addEventListener('click', copyRoomCode);
    $('net-wait-cancel').addEventListener('click', function () { cancelWaitingRoom(); });
    updateConnectionBadge();
  }

  // --------------------------------------------------------------------------
  // 대전 모델 / 렌더: 배틀
  // --------------------------------------------------------------------------
  function hpClass(hp, isFoe) {
    var pct = Math.max(0, Math.min(100, (hp / 3) * 100));
    if (isFoe) return pct <= 30 ? 'foe-low' : pct <= 60 ? 'foe-mid' : 'foe-high';
    return pct <= 30 ? 'me-low' : pct <= 60 ? 'me-mid' : 'me-high';
  }
  function hearts(hp) {
    var n = Math.max(0, Math.min(3, hp));
    return '❤️'.repeat(n) + '🖤'.repeat(3 - n);
  }

  function buildBattleModel() {
    if (state.practice) {
      var p = state.practice;
      var revealP = null;
      if (p.reveal) {
        revealP = { myPick: p.reveal.myPick, oppPick: p.reveal.oppPick, myResult: p.reveal.myResult, round: p.reveal.round };
      }
      return {
        isPractice: true,
        myName: state.nickname, oppName: 'AI 봇',
        myGen: p.myGen, oppGen: p.botGen,
        myHp: p.myHp, oppHp: p.botHp,
        myWins: p.myWins, oppWins: p.botWins,
        round: p.round, maxRounds: MAX_ROUNDS,
        phase: p.phase, // pick | pending | reveal
        myPick: p.myPick,
        oppSubmitted: p.phase !== 'pick',
        oppDisconnected: false,
        reveal: revealP,
        roomCode: null,
        connectionOff: false
      };
    }
    var room = state.room;
    if (!room) return null;
    var imHost = state.role === 'host';
    var hostGen = generalFor(room.host_id);
    var guestGen = generalFor(room.guest_id || 'guest');
    if (guestGen.n === hostGen.n) guestGen = ROSTER[(ROSTER.indexOf(guestGen) + 1) % ROSTER.length];

    var myHp = imHost ? room.host_hp : room.guest_hp;
    var oppHp = imHost ? room.guest_hp : room.host_hp;
    var myWins = imHost ? room.host_wins : room.guest_wins;
    var oppWins = imHost ? room.guest_wins : room.host_wins;

    var roomMyPick = imHost ? room.host_pick : room.guest_pick;
    var roomOppPick = imHost ? room.guest_pick : room.host_pick;
    var myPick = state.pendingPick !== null ? state.pendingPick : roomMyPick;

    var reveal = null;
    if (state.reveal) {
      var last = state.reveal;
      var myP = imHost ? last.host_pick : last.guest_pick;
      var oppP = imHost ? last.guest_pick : last.host_pick;
      var resHost = last.result;
      var myRes = resHost === 'draw' ? 'draw' : ((resHost === 'host' && imHost) || (resHost === 'guest' && !imHost)) ? 'win' : 'lose';
      reveal = { myPick: myP, oppPick: oppP, myResult: myRes, round: last.round };
    }
    var phase = 'pick';
    if (reveal) phase = 'reveal';
    else if (myPick !== null && myPick !== undefined) phase = 'pending';

    return {
      isPractice: false,
      myName: state.nickname,
      oppName: imHost ? (room.guest_name || '상대') : (room.host_name || '상대'),
      myGen: imHost ? hostGen : guestGen,
      oppGen: imHost ? guestGen : hostGen,
      myHp: myHp, oppHp: oppHp,
      myWins: myWins, oppWins: oppWins,
      round: room.round, maxRounds: room.max_rounds || MAX_ROUNDS,
      phase: phase,
      myPick: myPick,
      oppSubmitted: (roomOppPick !== null && roomOppPick !== undefined) || !!state.oppAnnounced,
      oppDisconnected: state.oppEverPresent && !state.oppPresent && room.status === 'playing',
      reveal: reveal,
      roomCode: room.code,
      connectionOff: !!(state.channel && state.channelStatus !== 'SUBSCRIBED')
    };
  }

  function renderBattle() {
    var m = buildBattleModel();
    if (!m) { renderLobby(); return; }
    state.screen = 'battle';

    var meState = '', oppState = '', meDmg = '', oppDmg = '';
    if (m.phase === 'reveal' && m.reveal) {
      if (m.reveal.myResult === 'win') { meState = 'winner'; oppState = 'loser'; oppDmg = '<span class="net-dmg">-1</span>'; }
      else if (m.reveal.myResult === 'lose') { meState = 'loser'; oppState = 'winner'; meDmg = '<span class="net-dmg">-1</span>'; }
      else { meState = 'draw'; oppState = 'draw'; }
    }
    var shownRound = (m.phase === 'reveal' && m.reveal) ? m.reveal.round : m.round;

    var headHtml =
      '<div class="net-battle-head">' +
        (m.isPractice
          ? '<span class="net-mode-badge practice">🧪 연습 모드 · AI 봇 (온라인 아님)</span>'
          : '<span class="net-mode-badge online">🔴 온라인 1:1 · 방 <b>' + esc(m.roomCode) + '</b></span>') +
        '<span class="net-round" id="net-round">라운드 ' + shownRound + ' / ' + m.maxRounds + '</span>' +
      '</div>';

    var arenaHtml =
      '<div class="net-arena">' +
        '<div class="net-fighter me ' + meState + '" id="net-fighter-me">' + meDmg +
          '<div class="net-role">나 · ' + esc(m.myName) + '</div>' +
          '<div class="net-gen-name">' + m.myGen.n + ' <span class="net-gen-might">무력 ' + m.myGen.m + '</span></div>' +
          '<div class="net-hp-row"><span>생명</span><b id="net-hp-me">' + m.myHp + ' / 3</b></div>' +
          '<div class="net-hp-track"><div class="net-hp-fill ' + hpClass(m.myHp, false) + '" style="width:' + (m.myHp / 3 * 100) + '%"></div></div>' +
          '<div class="net-hearts">' + hearts(m.myHp) + '</div>' +
          '<div class="net-wins">선승 ' + m.myWins + ' / 3</div>' +
        '</div>' +
        '<div class="net-vs">VS</div>' +
        '<div class="net-fighter foe ' + oppState + '" id="net-fighter-opp">' + oppDmg +
          '<div class="net-role">상대 · ' + esc(m.oppName) + '</div>' +
          '<div class="net-gen-name">' + m.oppGen.n + ' <span class="net-gen-might">무력 ' + m.oppGen.m + '</span></div>' +
          '<div class="net-hp-row"><span>생명</span><b id="net-hp-opp">' + m.oppHp + ' / 3</b></div>' +
          '<div class="net-hp-track"><div class="net-hp-fill ' + hpClass(m.oppHp, true) + '" style="width:' + (m.oppHp / 3 * 100) + '%"></div></div>' +
          '<div class="net-hearts">' + hearts(m.oppHp) + '</div>' +
          '<div class="net-wins">선승 ' + m.oppWins + ' / 3</div>' +
        '</div>' +
      '</div>';

    var clashHtml = '', actionHtml = '';

    if (m.phase === 'reveal' && m.reveal) {
      var r = m.reveal;
      var myHand = HANDS[r.myPick], oppHand = HANDS[r.oppPick];
      var resLabel = r.myResult === 'win' ? '승리!' : r.myResult === 'lose' ? '패배!' : '무승부!';
      clashHtml =
        '<div class="net-clash-bar ' + r.myResult + '" id="net-clash">' +
          '<span class="net-clash-hand">' + myHand.emoji + '</span>' +
          '<span class="net-clash-mid"><b class="net-res-badge ' + r.myResult + '">' + resLabel + '</b><small>' + myHand.name + ' vs ' + oppHand.name + '</small></span>' +
          '<span class="net-clash-hand">' + oppHand.emoji + '</span>' +
        '</div>';
      actionHtml =
        '<button type="button" id="net-reveal-next" class="net-btn primary big">' +
          (r.myResult === 'draw' ? '🔁 무승부 — 다시 고르기' : ('▶ ' + (r.round + 1) + '라운드 시작')) +
        '</button>';
    } else if (m.phase === 'pending') {
      var myHandW = HANDS[m.myPick] || HANDS[0];
      clashHtml =
        '<div class="net-clash-bar wait" id="net-clash">' +
          '<span class="net-clash-hand">' + myHandW.emoji + '</span>' +
          '<span class="net-clash-mid"><b class="net-res-badge wait">선택 완료!</b><small>내 선택: ' + myHandW.name + ' · 상대 선택은 비밀</small></span>' +
          '<span class="net-clash-hand hidden-hand">❓</span>' +
        '</div>';
      actionHtml =
        '<div class="net-wait-opp" id="net-wait-opp">⏳ ' +
          (m.isPractice ? 'AI 봇이 손을 고르는 중…' : '상대가 손을 낼 때까지 기다리는 중…') +
          '<span class="net-hide-note">' + (m.isPractice ? '곧 동시 공개됩니다!' : '양쪽 제출이 끝나야 동시에 공개됩니다.') + '</span>' +
        '</div>' +
        '<div class="net-rps">' +
          HANDS.map(function (h) { return '<button type="button" class="net-rps-btn" disabled><span class="net-rps-emoji">' + h.emoji + '</span><span class="net-rps-name">' + h.name + '</span></button>'; }).join('') +
        '</div>';
    } else {
      clashHtml =
        '<div class="net-clash-bar info" id="net-clash">' +
          '<span class="net-clash-badge">✊ 손을 내세요! 가위·바위·보 중 하나를 고르세요.</span>' +
        '</div>' +
        (m.oppSubmitted
          ? '<div class="net-opp-hint" id="net-opp-hint">🔥 상대가 먼저 손을 냈습니다! 당신의 선택을 기다리는 중… (상대 패는 아직 비밀)</div>'
          : '');
      actionHtml =
        '<div class="net-rps" role="group" aria-label="가위바위보 선택">' +
          HANDS.map(function (h) {
            return '<button type="button" class="net-rps-btn" data-hand="' + h.id + '" aria-label="' + h.name + '">' +
              '<span class="net-rps-emoji">' + h.emoji + '</span><span class="net-rps-name">' + h.name + '</span></button>';
          }).join('') +
        '</div>';
    }

    var footNote = m.isPractice ? '연습 결과는 기록되지 않습니다'
      : (m.oppDisconnected ? '⚠️ 상대 연결이 끊어진 것 같습니다 — 상대 재연결 대기 중 (내 선택은 그대로 제출됩니다)'
        : (m.connectionOff ? '📡 실시간 연결 끊김 — 자동 재연결 중 (2.5초마다 서버 확인으로 계속 진행)' : '3선승제 · 최대 5라운드'));
    var footHtml =
      '<div class="net-battle-foot">' +
        '<button type="button" id="net-forfeit" class="net-btn danger-ghost">' + (m.isPractice ? '🏳️ 연습 그만두기' : '🏳️ 포기') + '</button>' +
        '<span class="net-foot-note" id="net-foot-note">' + footNote + '</span>' +
      '</div>';

    $('net-screen').innerHTML = headHtml + arenaHtml + clashHtml + actionHtml + footHtml;

    if (m.phase === 'pick') {
      var btns = $('net-screen').querySelectorAll('.net-rps-btn[data-hand]');
      Array.prototype.forEach.call(btns, function (b) {
        b.addEventListener('click', function () {
          var hand = Number(b.dataset.hand);
          if (m.isPractice) practicePick(hand);
          else onlinePick(hand);
        });
      });
    }
    if ($('net-reveal-next')) $('net-reveal-next').addEventListener('click', ackReveal);
    if ($('net-forfeit')) $('net-forfeit').addEventListener('click', onForfeitClick);
    updateConnectionBadge();
  }

  // --------------------------------------------------------------------------
  // 온라인: 선택 제출 / 공개 확인 / 포기 / 재대전
  // --------------------------------------------------------------------------
  async function onlinePick(pick) {
    if (!state.room || state.room.status !== 'playing' || state.reveal) return;
    if (state.pendingPick !== null) return;
    var imHost = state.role === 'host';
    var current = imHost ? state.room.host_pick : state.room.guest_pick;
    if (current !== null && current !== undefined) return;

    state.pendingPick = pick;
    state.oppAnnounced = false;
    renderBattle(); // 내 선택 즉시 표시(상대 선택은 여전히 ❓)
    broadcastSignal('pick');

    try {
      var data = await rpc('net_submit_pick', { p_code: state.room.code, p_client_id: state.clientId, p_pick: pick });
      var room = rowOf(data);
      if (room) applyRoom(room, 'rpc');
    } catch (e) {
      state.pendingPick = null;
      var msg = mapNetError(e);
      toast('⚠️ ' + msg);
      fetchRoomOnce();
      renderBattle();
    }
  }

  function ackReveal() {
    if (state.practice) {
      var p = state.practice;
      if (!p || p.phase !== 'reveal') return;
      p.phase = 'pick';
      p.myPick = null;
      p.reveal = null;
      renderBattle();
      return;
    }
    if (!state.room || state.room.status !== 'playing') return;
    state.reveal = null;
    state.pendingPick = null;
    state.oppAnnounced = false;
    renderBattle();
  }

  function onForfeitClick() {
    if (state.practice) {
      netConfirm('연습 대전을 그만두고 로비로 돌아갈까요?', function () {
        endPractice();
        renderLobby();
      });
      return;
    }
    if (!state.room) return;
    if (state.room.status === 'waiting') {
      netConfirm('대기 중인 방을 취소할까요?', function () { cancelWaitingRoom(); });
      return;
    }
    if (state.room.status === 'playing') {
      netConfirm('정말 포기하시겠습니까?<br>상대가 승리 처리되고 전적에 기록됩니다.', function () { doForfeit(false); });
    }
  }

  async function doForfeit(andClose) {
    if (!state.room) { if (andClose) hideOverlay(); return; }
    var code = state.room.code;
    try {
      var data = await rpc('net_forfeit_room', { p_code: code, p_client_id: state.clientId });
      var room = rowOf(data);
      if (room && state.room && state.room.code === code) applyRoom(room, 'forfeit');
      broadcastSignal('forfeit');
    } catch (e) {
      toast('⚠️ ' + mapNetError(e));
    }
    if (andClose) { cleanupOnline(true); hideOverlay(); }
  }

  async function onRematch() {
    if (state.practice) { startPractice(); return; }
    if (!state.room) { renderLobby(); return; }
    var code = state.room.code;
    try {
      var data = await rpc('net_rematch_room', { p_code: code, p_client_id: state.clientId });
      var room = rowOf(data);
      if (room) {
        state.reveal = null;
        state.pendingPick = null;
        state.lastSeenSeq = seqOf(room) - 1; // seq 증가를 새 라운드로 인식 (last 없음 → 공개 없음)
        applyRoom(room, 'rematch');
        broadcastSignal('rematch');
      }
    } catch (e) {
      var m = mapNetError(e);
      toast('⚠️ ' + m);
      if (/ROOM_NOT_FOUND|NOT_IN_ROOM|NO_OPPONENT/.test(String(e && e.message || ''))) {
        cleanupOnline(true); renderLobby();
      }
    }
  }

  function leaveToLobby() {
    if (state.practice) { endPractice(); renderLobby(); return; }
    if (state.room && state.room.status === 'waiting') { cancelWaitingRoom(); return; }
    cleanupOnline(true);
    state.lobbyMsg = '';
    renderLobby();
  }

  // --------------------------------------------------------------------------
  // 렌더: 결과 화면
  // --------------------------------------------------------------------------
  function renderResult() {
    state.screen = 'result';
    var isPractice = !!state.practice;
    var win = false, draw = false, title = '', sub = '', score = '', myName = '나', oppName = '상대', lastReveal = null, roomCode = '';

    if (isPractice) {
      var p = state.practice;
      win = p.myWins > p.botWins;
      draw = p.myWins === p.botWins;
      title = win ? '🏆 연습 승리!' : draw ? '🤝 무승부' : '💀 연습 패배';
      sub = '연습 모드(AI 봇) 결과입니다. 온라인 전적·랭킹에는 기록되지 않습니다.';
      score = p.myWins + ' - ' + p.botWins;
      myName = state.nickname; oppName = 'AI 봇';
      if (p.reveal) lastReveal = { myPick: p.reveal.myPick, oppPick: p.reveal.oppPick, myResult: p.reveal.myResult };
    } else {
      var room = state.room;
      if (!room) { renderLobby(); return; }
      roomCode = room.code;
      var imHost = state.role === 'host';
      var myWins = imHost ? room.host_wins : room.guest_wins;
      var oppWins = imHost ? room.guest_wins : room.host_wins;
      var forfeitBy = room.state_json && room.state_json.forfeit_by;
      if (forfeitBy && forfeitBy !== state.role) {
        win = true; title = '🏆 승리!'; sub = '상대가 포기했습니다. 전적에 기록되었습니다.';
      } else if (forfeitBy && forfeitBy === state.role) {
        win = false; title = '💀 패배 (포기)'; sub = '내가 포기했습니다. 전적에 기록되었습니다.';
      } else if (myWins > oppWins) {
        win = true; title = '🏆 승리!'; sub = '온라인 1:1 대전 승리! 전적에 기록되었습니다.';
      } else if (myWins < oppWins) {
        win = false; title = '💀 패배'; sub = '다음에 다시 도전해 보세요! 전적에 기록되었습니다.';
      } else {
        draw = true; title = '🤝 무승부'; sub = '무승부로 종료되었습니다.';
      }
      score = myWins + ' - ' + oppWins;
      myName = state.nickname;
      oppName = imHost ? (room.guest_name || '상대') : (room.host_name || '상대');
      var last = room.state_json && room.state_json.last;
      if (last && Number(last.seq) === seqOf(room) && !forfeitBy) {
        var myP = imHost ? last.host_pick : last.guest_pick;
        var oppP = imHost ? last.guest_pick : last.host_pick;
        var resHost = last.result;
        var myRes = resHost === 'draw' ? 'draw' : ((resHost === 'host' && imHost) || (resHost === 'guest' && !imHost)) ? 'win' : 'lose';
        lastReveal = { myPick: myP, oppPick: oppP, myResult: myRes };
      }
    }

    var html = '<div class="net-result-box ' + (win ? 'win' : draw ? 'draw' : 'lose') + '" id="net-result-box">' +
      '<div class="net-result-emoji">' + (win ? '🏆' : draw ? '🤝' : '💀') + '</div>' +
      '<h2 id="net-result-title" class="net-result-title">' + title + '</h2>' +
      '<div class="net-result-score">' + esc(myName) + ' <b>' + score + '</b> ' + esc(oppName) + '</div>';

    if (lastReveal && lastReveal.myPick != null && lastReveal.oppPick != null) {
      var mh = HANDS[lastReveal.myPick], oh = HANDS[lastReveal.oppPick];
      var lbl = lastReveal.myResult === 'win' ? '마지막 승부 승리' : lastReveal.myResult === 'lose' ? '마지막 승부 패배' : '마지막 승부 무승부';
      html += '<div class="net-clash-bar ' + (lastReveal.myResult || 'draw') + '">' +
        '<span class="net-clash-hand">' + mh.emoji + '</span>' +
        '<span class="net-clash-mid"><b class="net-res-badge ' + (lastReveal.myResult || 'draw') + '">' + lbl + '</b><small>' + mh.name + ' vs ' + oh.name + '</small></span>' +
        '<span class="net-clash-hand">' + oh.emoji + '</span>' +
      '</div>';
    }

    html += '<div class="net-result-sub">' + esc(sub) + '</div>';

    if (isPractice) {
      html += '<div class="net-result-actions">' +
        '<button type="button" id="net-rematch" class="net-btn primary big">🔄 다시 연습</button>' +
        '<button type="button" id="net-result-lobby" class="net-btn">🏠 로비로</button>' +
      '</div>';
    } else {
      html += '<div class="net-result-actions">' +
        '<button type="button" id="net-rematch" class="net-btn primary big">🔄 재대전</button>' +
        '<button type="button" id="net-result-lobby" class="net-btn">🏠 로비로</button>' +
        '<button type="button" id="net-result-rank" class="net-btn">🏆 랭킹 보기</button>' +
      '</div>' +
      '<div class="net-result-note">방 코드 <b>' + esc(roomCode) + '</b> · 재대전을 누르면 같은 방에서 바로 다시 겨룹니다.</div>';
    }
    html += '</div>';

    $('net-screen').innerHTML = html;
    if ($('net-rematch')) $('net-rematch').addEventListener('click', onRematch);
    if ($('net-result-lobby')) $('net-result-lobby').addEventListener('click', leaveToLobby);
    if ($('net-result-rank')) $('net-result-rank').addEventListener('click', openRanking);
    updateConnectionBadge();
  }

  // --------------------------------------------------------------------------
  // 랭킹 / 최근 전적
  // --------------------------------------------------------------------------
  function timeAgo(iso) {
    var t = Date.parse(iso);
    if (!isFinite(t)) return '';
    var s = Math.max(0, Math.floor((Date.now() - t) / 1000));
    if (s < 60) return '방금 전';
    if (s < 3600) return Math.floor(s / 60) + '분 전';
    if (s < 86400) return Math.floor(s / 3600) + '시간 전';
    return Math.floor(s / 86400) + '일 전';
  }

  async function openRanking() {
    state.screen = 'ranking';
    $('net-screen').innerHTML =
      '<div class="net-rank-box" id="net-rank-box">' +
        '<div class="net-rank-head">' +
          '<button type="button" id="net-rank-back" class="net-btn small">⬅ 로비로</button>' +
          '<span class="net-section-title">🏆 랭킹 · 최근 전적</span>' +
          '<button type="button" id="net-rank-refresh" class="net-btn small">🔄 새로고침</button>' +
        '</div>' +
        '<div id="net-rank-body"><div class="net-spinner"></div><div class="net-wait-sub">전적을 불러오는 중…</div></div>' +
      '</div>';
    $('net-rank-back').addEventListener('click', function () { cleanupOnline(true); renderLobby(); });
    $('net-rank-refresh').addEventListener('click', function () { loadRanking(); });
    await loadRanking();
  }

  async function loadRanking() {
    var body = $('net-rank-body');
    if (!body) return;
    if (!state.sb) {
      body.innerHTML = '<div class="net-status-box warn"><div class="net-status-title">서버 연결 준비 중</div><div class="net-status-desc">온라인 서버에 연결된 뒤 랭킹을 볼 수 있습니다.</div></div>';
      return;
    }
    body.innerHTML = '<div class="net-spinner"></div><div class="net-wait-sub">전적을 불러오는 중…</div>';
    try {
      var results = await Promise.all([
        state.sb.rpc('net_leaderboard', { p_limit: 10 }),
        state.sb.from('net_matches').select('room_code,winner_name,loser_name,score,played_at').order('played_at', { ascending: false }).limit(20)
      ]);
      var lbRes = results[0], recentRes = results[1];
      if (lbRes.error) throw lbRes.error;
      if (recentRes.error) throw recentRes.error;
      state.dbReady = true;
      var lb = Array.isArray(lbRes.data) ? lbRes.data : (lbRes.data ? [lbRes.data] : []);
      var recent = Array.isArray(recentRes.data) ? recentRes.data : [];
      renderRankingBody(body, lb, recent);
    } catch (e) {
      var m = noteDbError(e);
      if (body.isConnected) {
        body.innerHTML = '<div class="net-status-box warn"><div class="net-status-title">⚠️ 랭킹을 불러오지 못했습니다</div><div class="net-status-desc">' + esc(m) + '</div></div>';
      }
    }
  }

  function renderRankingBody(body, lb, recent) {
    var html = '<div class="net-rank-sub">👑 최다 승수 TOP 10</div>';
    if (!lb.length) {
      html += '<div class="net-empty">아직 기록된 전적이 없습니다. 첫 대전의 승자가 되어 보세요!</div>';
    } else {
      lb.forEach(function (r, i) {
        var games = Number(r.wins) + Number(r.losses);
        var rate = games > 0 ? Math.round(Number(r.wins) / games * 100) : 0;
        var medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : String(i + 1);
        html += '<div class="net-rank-row">' +
          '<span class="rk">' + medal + '</span>' +
          '<span class="nm">' + esc(r.name) + '</span>' +
          '<span class="sc"><b>' + Number(r.wins) + '승</b> ' + Number(r.losses) + '패 · ' + rate + '%</span>' +
        '</div>';
      });
    }
    html += '<div class="net-rank-sub">📜 최근 전적 (최근 20경기)</div>';
    if (!recent.length) {
      html += '<div class="net-empty">아직 끝난 대전이 없습니다.</div>';
    } else {
      recent.forEach(function (r) {
        var score = r.score === '포기' ? '포기승' : r.score;
        html += '<div class="net-recent-row">' +
          '<span class="w">' + esc(r.winner_name) + '</span>' +
          '<span class="s">' + esc(score) + '</span>' +
          '<span class="l">' + esc(r.loser_name) + '</span>' +
          '<small>' + esc(r.room_code || '') + ' · ' + esc(timeAgo(r.played_at)) + '</small>' +
        '</div>';
      });
    }
    body.innerHTML = html;
  }

  // --------------------------------------------------------------------------
  // 연습 모드 (오프라인 AI 봇)
  // --------------------------------------------------------------------------
  function stopPracticeTimer() {
    if (state.practice && state.practice.timer) {
      clearTimeout(state.practice.timer);
      state.practice.timer = null;
    }
  }
  function endPractice() {
    stopPracticeTimer();
    state.practice = null;
    state.reveal = null;
    state.screen = 'lobby';
  }
  function startPractice() {
    cleanupOnline(true);
    stopPracticeTimer();
    var i = Math.floor(Math.random() * ROSTER.length);
    var j = i;
    while (j === i) j = Math.floor(Math.random() * ROSTER.length);
    state.practice = {
      round: 1, maxRounds: MAX_ROUNDS,
      myHp: 3, botHp: 3, myWins: 0, botWins: 0,
      myGen: ROSTER[i], botGen: ROSTER[j],
      myPick: null, botPick: null,
      phase: 'pick', reveal: null, timer: null
    };
    state.reveal = null;
    state.screen = 'battle';
    renderBattle();
  }
  function practicePick(pick) {
    var p = state.practice;
    if (!p || p.phase !== 'pick') return;
    p.myPick = pick;
    p.phase = 'pending';
    renderBattle();
    stopPracticeTimer();
    p.timer = setTimeout(function () {
      if (state.practice !== p) return;
      var botPick = Math.floor(Math.random() * 3);
      var resHost = judge(pick, botPick); // 내가 host 기준
      var myRes = resHost === 'host' ? 'win' : resHost === 'guest' ? 'lose' : 'draw';
      if (myRes === 'win') { p.myWins += 1; p.botHp = Math.max(0, p.botHp - 1); }
      else if (myRes === 'lose') { p.botWins += 1; p.myHp = Math.max(0, p.myHp - 1); }
      var decisive = myRes !== 'draw';
      var over = p.myWins >= WINS_NEEDED || p.botWins >= WINS_NEEDED || (decisive && p.round >= MAX_ROUNDS);
      p.botPick = botPick;
      p.reveal = { myPick: pick, oppPick: botPick, myResult: myRes, round: p.round };
      p.timer = null;
      if (over) {
        p.phase = 'over';
        state.screen = 'result';
        renderResult();
      } else {
        if (decisive) p.round += 1;
        p.phase = 'reveal';
        renderBattle();
      }
    }, 650);
  }

  // --------------------------------------------------------------------------
  // 열기 / 닫기
  // --------------------------------------------------------------------------
  function hideOverlay() {
    state.overlayOpen = false;
    var ov = $('net-overlay');
    if (ov) ov.classList.remove('open');
    document.documentElement.classList.remove('net-modal-open');
    hideConfirm();
  }

  function requestClose() {
    if (state.screen === 'battle' && state.practice) {
      netConfirm('연습 대전을 그만두고 나갈까요?', function () { endPractice(); hideOverlay(); });
      return;
    }
    if (state.screen === 'waiting' && state.room) {
      netConfirm(state.room.mode === 'random' ? '랜덤 매칭을 취소하고 나갈까요?' : '대기 중인 방을 취소하고 나갈까요?', function () {
        cancelWaitingRoom().then(function () { hideOverlay(); });
      });
      return;
    }
    if (state.screen === 'battle' && state.room && state.room.status === 'playing') {
      netConfirm('대전 중입니다. 나가면 <b>포기</b> 처리되어 상대가 승리하고 전적에 기록됩니다.<br>정말 나갈까요?', function () {
        doForfeit(true);
      });
      return;
    }
    if (state.screen === 'result' && state.practice) {
      endPractice();
      hideOverlay();
      return;
    }
    if (state.screen === 'result' || state.screen === 'ranking') {
      cleanupOnline(true);
      hideOverlay();
      return;
    }
    hideOverlay();
  }

  function open() {
    ensureDom();
    if (state.overlayOpen) return;
    state.overlayOpen = true;
    state.configured = isConfigured();
    $('net-overlay').classList.add('open');
    document.documentElement.classList.add('net-modal-open');
    if (typeof window.stopAuto === 'function') { try { window.stopAuto(); } catch (e) {} }

    if (state.screen !== 'lobby' && (state.room || state.practice)) {
      render();
    } else {
      state.screen = 'lobby';
      renderLobby();
    }

    if (isConfigured()) {
      if (state.sb) {
        updateConnectionBadge();
        if (state.dbReady === null) checkDbReady();
      } else if (!state.sdkLoading) {
        state.sdkLoading = true;
        state.sdkError = null;
        renderLobby();
        ensureSdk().then(function () {
          state.sdkLoading = false;
          return checkDbReady(true);
        }).then(function () {
          if (state.overlayOpen && state.screen === 'lobby') renderLobby();
          updateConnectionBadge();
        }).catch(function () {
          state.sdkLoading = false;
          state.sdkError = 'Supabase 라이브러리(CDN)를 불러오지 못했습니다. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.';
          if (state.overlayOpen && state.screen === 'lobby') renderLobby();
        });
      }
    }
  }

  // --------------------------------------------------------------------------
  // 진입 버튼 연결 / 초기화
  // --------------------------------------------------------------------------
  function initEntryButtons() {
    var introNet = $('intro-net-btn');
    if (introNet) {
      introNet.addEventListener('click', function (e) {
        e.stopPropagation();
        var startBtn = $('intro-start');
        if (startBtn) startBtn.click(); // 기존 오프닝 닫기 + BGM 언락 로직 그대로 재사용
        open();
      });
    }
    var topNet = $('top-net-btn');
    if (topNet) topNet.addEventListener('click', function () { open(); });
  }

  function init() {
    ensureDom();
    state.clientId = getOrCreateClientId();
    state.nickname = getSavedNickname();
    state.configured = isConfigured();
    initEntryButtons();
  }

  // 공개 API (테스트/디버깅용)
  window.NetMulti = {
    __v: '1.0',
    open: open,
    close: requestClose,
    state: state,
    HANDS: HANDS,
    judge: judge,
    resultForRole: resultForRole,
    _ensureSdk: ensureSdk,
    _checkDbReady: checkDbReady,
    _render: render
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
