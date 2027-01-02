/* ============================================================
   《삼국 패권전》 — 실시간 진형 전장 (Canvas 2D)
   부대 = 개별 병사 8~16명 스쿼드 · 진형 4종 · 상성 · 지형 · 사기/패주
   화살비 · 기병 돌격 · 일기토 컷인 · 1×/2×/4× · 결과 바로 보기(스킵) · 일시정지 · 자동 지휘
   ============================================================ */
window.ST_BATTLE = (function () {
  'use strict';
  const D = window.ST_DATA;
  // v1.8: 한국어 조사 종성 규칙(로/으로·을/를·이/가·은/는·와/과)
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
  // v1.2: 세로(Portrait) 전장 대응 — 베이스 좌표계는 “아군이 작은 x → 적군이 큰 x”인 장축(x)×단축(y=720).
  //   가로: W=1280, H=720 그대로 화면에 매핑 / 세로: W=1560, H=720 베이스를 90° 회전해 720×1560 세로 화면을 꽉 채운다.
  const H = 720;
  let W = 1280;
  let ORIENT = 'landscape'; // 'landscape' | 'portrait'
  const US = 2.25;            // v1.3 유닛 스프라이트/이펙트 확대 배율 (1.85 → 2.25배: 점처럼 보이지 않게)
  const FSC = 2.3;            // v1.3 진형 간격·부대 크기 확대 배율 (1.7 → 2.3배)
  const B = {
    canvas: null, ctx: null, dpr: 1, view: { scale: 1, ox: 0, oy: 0, cw: 0, ch: 0, orient: 'landscape', worldW: 1280, worldH: 720 },
    phase: 'idle', // idle | intro | fight | duel | over
    t: 0, timeLeft: 100, speed: 2, paused: false, auto: false, ff: false,
    squads: [], byId: {}, selected: null, hoverEnemy: null,
    projectiles: [], stuck: [], particles: [], rings: [], floats: [],
    terrainCv: null, zones: null, rnd: Math.random,
    selectedFx: null, shake: 0, duelCd: 0, volleyCd: 0, fireCd: 0, inspireCd: 0, dashCd: 0, lastRes: null,
    manual: { uses: { dash: 0, fire: 0, inspire: 0, volley: 0, duel: 0 }, dmg: 0, mitigated: 0, total: 0 },
    cfg: null, onEnd: null, ended: false,
    logList: [], sfxT: 0, hudT: 0, cardRefs: {},
    mouse: { x: 0, y: 0 },
    gen: 0, curSeed: 20261230,
    wall: null, mode: 'assault', stats: null
  };
  const TYPES = D.TYPES, COUNTER = D.CMD_COUNTER;
  const BASE_SPEED = { I: 58, S: 56, C: 96, A: 52 };
  const SPEED_STEPS = [1, 2, 4];   // v1.9: 배속 단계 — 기본 2×, 최고 4×, 결과 바로 보기(스킵) 별도
  const RADIUS = { I: 42, S: 42, C: 50, A: 34 };
  const SOLDIERS = { I: 8, S: 8, C: 4, A: 6 };
  const RANGE = { I: 999, S: 999, C: 999, A: 200 };
  // v1.6 궁병 밸런스 — 기본 진형은 학익진, '일제사격'은 쿨다운 스킬(즉시 일제 사격 + 사격 대형 전환)
  const ARCHER_BASE_CADENCE = 2.45;
  const VOLLEY_CADENCE = 1.8;
  const VOLLEY_RANGE_MULT = 1.25;
  const VOLLEY_DMG_MULT = 1.15;
  const VOLLEY_SKILL_CD = 10;      // 일제사격 스킬 재사용 대기(초)
  const VOLLEY_SKILL_DMG = 1.5;  // v1.13: 수동 전술 보상 — 일제사격 스킬 즉시 일제사격 피해 배율 (1.3 → 1.5)
  const VOLLEY_STANCE_T = 5;      // 일제사격 사격 대형 유지 시간(초) — 끝나면 학익진으로 복귀
  // v1.13: 수동 전술(돌격·화계·고무·일제사격·일기토) — 자동 지휘는 쓰지 않고, 직접 누를 때만 발동
  //   (파라미터는 아래 BAL에 모아 두어 밸런스 검증에서 런타임 조정이 가능하다)
  // v1.4: 교전 이격 — 부대 진형 반폭을 고려해 접촉 거리를 넓히고(14 → 46) 부대 간 최소 이격을 강제
  const ENGAGE_PAD = 46;
  const SEP_SAME = 132;   // 같은 편 부대 간 최소 중심 거리 (기존 78)
  const SEP_ENEMY = 112;  // 교전 중인 적 부대와도 유지하는 최소 중심 거리
  const DUEL_RANGE = 480;      // v1.3 일기토 가능 거리 (기존 340 → 480, 이유를 버튼 옆에 표시)
  const FM_NAME = { hakik: '학익진', bangwon: '방원진', bongsi: '봉시진', volley: '일제사격' };
  // v1.5: 방어 성벽 — 성벽 생존 중에는 방어측 활만 공격측에 유효하고, 공격측 타격은 성벽이 대신 받는다
  const WALL_X_RATIO = 0.46;   // 전장 장축 기준 성벽 위치 비율
  const WALL_STANDOFF = 74;    // 공격측이 성벽 앞에 멈춰 서는 거리 (베이스 좌표)
  const WALL_MELEE_MULT = 0.85;// v1.6: 근접 타격 → 성벽 피해 배율 (v1.5 0.45 → 공성측이 성벽을 제때 부순다)
  const WALL_ARROW_MULT = 1.0; // v1.6: 성벽 위 활 → 공격군 피해 배율 (v1.5 1.25 → 1.0)
  const WALL_SHOT_RANGE = 520; // 성벽 위 활 사거리
  const WALL_TYPE_K = 0.35;    // v1.6: 비궁병 수비 병종의 성벽 활 보너스 (v1.5 0.58 → 0.35)
  // v1.10: 승리 손실 밸런스 — ① 부대 규모에 따른 근접 피해를 순수 병력 비례로(작은 부대에 붙던 +0.36 고정 보너스 제거)
  //   v1.9까지는 피해가 (병력/1000 + 0.36)에 비례해 작은 부대가 과하게 강했고, 2,800명 1부대가 710명 부대를 순차 격멸했다
  // ② 교전선의 부대가 여럿이면 화력을 나누어 적용 ③ 승리 후 경상자·패주병 일부 복귀
  const BAL = {
    MEN_K: 1.02,        // menFactor = MEN_K × 병력/1000  (v1.9: 병력/1000 + 0.36)
    REC_WOUND: 0.34,    // v1.13 승리 후 전사 처리된 병력 중 경상자 복귀 비율 (0.21 → 0.34)
    REC_FLEE: 0.88,     // v1.13 승리 후 패주 부대의 생존 병력 중 재집결 복귀 비율 (0.70 → 0.88)
    SPLIT_DMG: 1,       // 1이면 교전 중인 다른 적 부대에도 근접 피해를 분산(접전선 화력 분배)
    // v1.11: 사기(패주 임계) 조정 — 모든 값을 BAL에서 읽는다(밸런스 검증용)
    MORALE_DMG_K: 0.62, // 받은 피해 비율(피해/최대병력)에 비례한 사기 감소
    MORALE_MELEE: 1.25, // 근접 타격 1회당 고정 사기 감소
    MORALE_RANGED: 0.45,// 원거리 화살 1발당 고정 사기 감소
    MORALE_FLANK: 3.2,  // 측면·후방 피격 추가 사기 감소
    MORALE_CHARGE: 2.2, // 돌격 피격 추가 사기 감소
    MORALE_LOW: 0.5,    // 병력 35% 미만 시 추가 사기 감소
    MORALE_VOLLEY: 1.2, // 궁병 일제사격 1회 추가 사기 감소
    CMD_SHOCK: 20,      // 총대장 패주·전멸 시 같은 편 전체 사기 감소
    // v1.11: 자동 지휘 타깃 우선순위 — 유리한 상성(×1.2 이상) 적은 조금 먼저, 불리한 상성(×0.85 이하) 적은 조금 피한다
    //   거리에서 더하고 빼는 방식(px)이라 옆 레인으로 크게 건너가지 않고 가까운 적을 우선한다
    TGT_FAV_ADD: -250,
    TGT_AVOID_ADD: 250,
    TGT_CMD_ADD: 0,
    LANE_W: 0.45,       // 같은 레인(y 차이) 가중 — 클수록 옆 레인으로 건너가지 않고 가까운 레인 적과 싸운다
    // v1.13: 구조적 밸런스 — ① 근접 피해 기본값(피해 템포) ② 출전 총병력 우세 스케일링(양측 대칭) ③ 우세 사기 안정
    MELEE_BASE: 19,     // v1.13 근접 1회 타격 기본 피해 (21 → 19: 교전 피해 템포 완화)
    FORCE_POW: 0.30,    // v1.13 출전 병력 우세 → 피해량 배율 = (내 총병력/적 총병력)^FORCE_POW (양측 대칭)
    MORALE_FORCE_POW: 0.15, // v1.13 출전 병력 우세 → 받는 사기 피해 배율 = (내 총병력/적 총병력)^-MORALE_FORCE_POW
    FORCE_MUL_MIN: 0.86, FORCE_MUL_MAX: 1.15, // v1.13 우세 스케일링 배율 상·하한 (전력비 비례·양측 대칭)
    CMD_MORALE: 0.58,   // v1.13 총대장 부대 사기 피해 배율 — 총대장이 먼저 무너져 전군 연쇄 패주하는 것 완화
    CMD_LAST_STAND: 6,  // v1.15 총대장 최후선 버팀 — 부대 수·남은 병력 우세일 때 총대장 사기는 이 값 아래로 무너지지 않는다
    CMD_LAST_STAND_RATIO: 1.8, // v1.15 최후선 버팀 발동 조건 — 남은 병력이 적의 이 배율 이상이고 부대 수가 밀리지 않을 때
                               //   (1.8배: 219 4v4 우세 승리에서 총대장 패주 0/12 · 1:1 미러와 3v4 열세는 v1.13과 동일 유지)
    OUTNUM_MORALE: 0.22, // v1.13 부대 수 열세 사기 압박 — 살아 있는 부대 수가 적은 쪽은 각개격파 위험(사기 피해 (1+계수×차이), 양측 대칭)
    // v1.18: 열세 완충 — 지고 있는 쪽(남은 병력이 상대보다 적은 쪽)의 붕괴 속도를 늦춘다(양측 대칭).
    //   열세 전투(2,520 투입)가 약 60초 만에 전멸하듯 무너져 유저가 개입(일시정지·수동 전술·퇴각)할 여유가 없던 문제 완화.
    UNDERDOG_DR: 0.55,  // v1.19: 지고 있는 쪽 받는 피해 배율 = 1 - DR × (1 - 내 병력/적 병력)  (0.30 → 0.55: 열세전 초반 붕괴 완화)
    UNDERDOG_MR: 0.80,  // v1.19: 지고 있는 쪽 받는 사기 피해 배율 = 1 - MR × (1 - 내 병력/적 병력)  (0.50 → 0.80)
    UNDERDOG_MIN: 0.35, // v1.19: 완충 배율 하한 (0.55 → 0.35)
    UNDERDOG_ALLY_ONLY: true, // true: 지고 있는 아군(유저)에게만 완충 적용 — 우세전(이기고 있는) 손실·경쾌함은 기존 유지
    // v1.19: 초반 교전 완충 — 출전 병력이 적은 쪽(열세)의 첫 교전(전투 개시 후 OPENING_T초) 충격을 완만하게.
    // v1.20: 초반 ~9초 급감(1,980→1,565, -21%)을 더 완만하게 — 지속 OPENING_T 18→24초·피해 완충 0.40→0.72·사기 완충 0.55→0.95,
    //   초반 구간에서 완충이 더 오래 유지되도록 감쇠 곡선을 √(1-t/T)로 바꾸고 하한을 0.40→0.25로 넓혔다.
    //   여전히 열세(출전부터 열세이거나 현재 지고 있는 아군)에만 적용 — 우세전·수동 전술 우위는 그대로다.
    OPENING_T: 24,      // 초반 완충 지속 시간(전투 경과 초)
    OPENING_DR: 0.72,   // t=0에서 받는 피해 완충 배율(√ 곡선으로 OPENING_T까지 소멸)
    OPENING_MR: 0.95,   // t=0에서 받는 사기 피해 완충 배율
    OPENING_MIN: 0.25,  // v1.20: 초반 완충 배율 하한 (0.40 → 0.25)
    // v1.13 수동 전술 파라미터 — 자동 지휘는 쓰지 않고 플레이어가 직접 발동할 때만 적용
    DASH_CD: 9,         // 돌격(선택 부대 → 적 클릭) 전군 공용 재사용 대기(초)
    DASH_BASE: 42, DASH_K: 0.06, DASH_MORALE: 12, // 돌격 분사 피해 = (기본 + 병력×K)×상성·진형·무력, 대상 사기 -N
    FIRE_CD: 17, FIRE_RANGE: 320, FIRE_BURN_T: 4, // 화계 재사용 대기·사거리·불길 지속(초)
    FIRE_BASE: 32, FIRE_K: 0.02, // 화계 1틱 피해 = 기본 + 최대병력×K (주 대상, 인접 적은 절반)
    INSPIRE_CD: 17, INSPIRE_T: 6, INSPIRE_MORALE: 21, // 고무 재사용 대기·지속(초)·즉시 사기 회복
    INSPIRE_ATK: 1.18, INSPIRE_DEF: 0.85 // 고무 중 가하는 피해 배율·받는 피해 배율
  };
  function menFactor(men) { return BAL.MEN_K * Math.max(0, men || 0) / 1000; }
  // v1.13: 출전 총병력(부대 편성 시 투입) 비율 — 양측 대칭. 병력 우세가 화력·사기 안정으로 이어지는 구조적 스케일링
  function forceRatio(side) {
    const own = totalMen(side) || 1, foe = totalMen(side === 'ally' ? 'enemy' : 'ally') || 1;
    return own / foe;
  }
  function forceMul(side) {
    if (!BAL.FORCE_POW) return 1;
    return clamp(Math.pow(forceRatio(side), BAL.FORCE_POW), BAL.FORCE_MUL_MIN, BAL.FORCE_MUL_MAX);
  }
  function forceMoraleMul(side) {
    if (!BAL.MORALE_FORCE_POW) return 1;
    return clamp(Math.pow(forceRatio(side), -BAL.MORALE_FORCE_POW), 0.75, 1.30);
  }
  // 승리 후 복귀 인원 배분 — 경상 복귀는 부대별 피해 비례, 패주 복귀는 패주 생존 병력 비례(최대잔여 배분으로 합계 정확)
  //  · 전장에 남은 부대(비패주)는 그대로 유지, 패주한 부대는 생존자 일부(REC_FLEE)만 재집결해 돌아오고, 전사 처리된 병력의 REC_WOUND는 경상자로 복귀
  function recoveryShares(units) {
    const aliveOf = units.map((s) => Math.max(0, Math.round(s.men)));
    const killedOf = units.map((s, i) => Math.max(0, Math.round(s.maxMen) - aliveOf[i]));
    // v1.11: 패주 후 전장을 벗어난 부대(eliminated=true여도 men>0)도 '패주 생존 병력'으로 집계해 재집결 복귀 대상에 포함
    //   (기존에는 전장 이탈 시 eliminated=true가 되어 패주 복귀에서 빠졌다 — 병력이 남았는데도 복귀 0)
    const fledOf = units.map((s, i) => (s.routed && aliveOf[i] > 0 ? aliveOf[i] : 0));
    const killed = killedOf.reduce((a, b) => a + b, 0), fled = fledOf.reduce((a, b) => a + b, 0);
    const woundedBack = Math.min(killed, Math.round(killed * BAL.REC_WOUND));
    const fledBack = Math.min(fled, Math.round(fled * BAL.REC_FLEE));
    // v1.11: 경상 복귀(sharesW)와 패주 재집결(sharesF)을 부대별로 따로 배분해 결과창에서 구분 표시할 수 있게 한다
    const sharesW = units.map(() => 0), sharesF = units.map(() => 0);
    const distribute = (weights, amount, out) => {
      const sw = weights.reduce((a, b) => a + b, 0); if (!sw || !amount) return;
      const raw = weights.map((w) => amount * w / sw);
      const base = raw.map((v) => Math.floor(v)); let rem = amount - base.reduce((a, b) => a + b, 0);
      raw.map((v, i) => ({ i, f: v - Math.floor(v) })).sort((a, b) => (b.f - a.f) || (a.i - b.i)).forEach((o) => { if (rem > 0) { base[o.i]++; rem--; } });
      base.forEach((v, i) => { out[i] += v; });
    };
    distribute(killedOf, woundedBack, sharesW);
    distribute(fledOf, fledBack, sharesF);
    const shares = sharesW.map((v, i) => v + sharesF[i]);
    // 전장에 남은(비패주) 부대 병력의 정수 합 — 패주 병력은 전장 이탈이므로 제외
    const fieldLeft = units.reduce((a, s, i) => a + (s.routed ? 0 : aliveOf[i]), 0);
    const keep = units.map((s, i) => (s.routed ? shares[i] : Math.min(Math.round(s.maxMen), aliveOf[i] + shares[i])));
    // keep 합계 = fieldLeft + woundedBack + fledBack (오차 0)
    return { total: woundedBack + fledBack, wounded: woundedBack, fled: fledBack, shares, sharesW, sharesF, keep, fieldLeft };
  }

  function mulberry(seed) { let a = seed >>> 0; return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  function angDiff(a, b) { let d = a - b; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; }
  function angLerp(a, b, t) { return a + angDiff(b, a) * clamp(t, 0, 1); }

  // ------------------------------------------------------------
  // terrain zones (logical base coords)
  // ------------------------------------------------------------
  let HILLS = [], FORESTS = [], RIVER = { cx: 608, slope: 0.16, half: 36 };
  function setupZones() {
    const k = W / 1280;
    HILLS = [{ x: 1010 * k, y: 170, rx: 200, ry: 122 }, { x: 215 * k, y: 588, rx: 185, ry: 100 }];
    FORESTS = [{ x: 398 * k, y: 126, rx: 132, ry: 70 }, { x: 858 * k, y: 572, rx: 142, ry: 78 }];
    RIVER = { cx: 608 * k, slope: 0.16, half: 36 };
  }
  setupZones();
  function riverX(y) { return RIVER.cx + (y - 360) * RIVER.slope; }
  function inHill(x, y) { return HILLS.some((h) => ((x - h.x) / h.rx) ** 2 + ((y - h.y) / h.ry) ** 2 < 1); }
  function inForest(x, y) { return FORESTS.some((f) => ((x - f.x) / f.rx) ** 2 + ((y - f.y) / f.ry) ** 2 < 1); }
  function inRiver(x, y) { return Math.abs(x - riverX(y)) < RIVER.half; }

  // ------------------------------------------------------------
  // formation offsets
  // ------------------------------------------------------------
  function formationOffsets(kind, n) {
    const a = [];
    if (kind === 'bangwon') {
      const cols = Math.max(2, Math.ceil(Math.sqrt(n * 1.2))), rows = Math.ceil(n / cols);
      for (let i = 0; i < n; i++) { const r = Math.floor(i / cols), c = i % cols; a.push({ x: (c - (cols - 1) / 2) * 23, y: (r - (rows - 1) / 2) * 22 }); }
    } else if (kind === 'hakik') {
      for (let i = 0; i < n; i++) {
        const t = n > 1 ? i / (n - 1) - 0.5 : 0;
        a.push({ x: t * Math.min(132, n * 18), y: Math.abs(t) * 56 - 18 + ((i % 3) - 1) * 9 });
      }
    } else if (kind === 'bongsi') {
      let idx = 0, row = 0, len = 1;
      while (idx < n) {
        const l = Math.min(len, n - idx);
        for (let c = 0; c < l; c++) a.push({ x: (c - (l - 1) / 2) * 24, y: 34 - row * 22 });
        idx += l; row++; len = Math.min(len + 1, 4);
      }
    } else { // volley (archer line)
      for (let i = 0; i < n; i++) a.push({ x: (i - (n - 1) / 2) * 22, y: (i % 2) * 20 - 10 });
    }
    return a;
  }

  // ------------------------------------------------------------
  // squads
  // ------------------------------------------------------------
  function makeSquad(side, u, idx, men, faction) {
    // v1.11: 전투 초기 타이머·병사 위상도 시드 난수(B.rnd)로 뽑는다 — 실시간 전투 = ⏩ 결과 = simulate()가 같은 시드에서 동일하게 재현된다
    const rnd0 = (typeof B.rnd === 'function') ? B.rnd : Math.random;
    const type = u.type;
    const n = SOLDIERS[type] || 14;
    const color = faction.color, light = faction.light, dark = faction.dark;
    const sq = {
      id: side + '_' + idx, side, idx,
      officer: u, name: u.name, type, isCommander: !!u.isCommander,
      men, maxMen: men, morale: 100, maxMorale: 100,
      x: 0, y: 0, facing: side === 'ally' ? 0 : Math.PI,
      formation: type === 'C' ? 'bongsi' : 'hakik',
      order: { type: 'auto' }, targetId: null, state: 'idle',
      routed: false, eliminated: false, killed: 0, speed: 0,
      meleeTimer: 0.4 + rnd0() * 0.3, volleyTimer: 1.2 + rnd0() * 0.8,
      chargeCd: 0, hitFlash: 0, lastHurt: 0, volleyFlash: 0, volleyStanceT: 0,
      dashCd: 0, inspireT: 0, burnT: 0, burnTickT: 0, burnDmg: 0, burnOwner: null,
      color, light, dark,
      soldiers: [], baseCount: n,
      bond: !!u.bonded, weaponAtk: u.weaponAtk || 0, chargeBonus: u.chargeBonus || 0,
      hpShown: 100
    };
    for (let i = 0; i < n; i++) sq.soldiers.push({ alive: true, deadT: 0, x: 0, y: 0, face: sq.facing, phase: rnd0() * 6.28, atk: 0, walk: rnd0() * 6.28, tx: 0, ty: 0, moving: 0 });
    return sq;
  }
  function applyFormation(sq, kind, silent) {
    if (kind === 'volley' && sq.type !== 'A') return false;
    sq.formation = kind;
    const offs = formationOffsets(kind, sq.baseCount);
    // 기병은 기마 실루엣이 커서 간격을 더 벌린다
    const k = sq.type === 'C' ? 1.75 : (sq.type === 'A' ? 1.05 : 1.0);
    sq.soldiers.forEach((s, i) => { s.ox = offs[i].x * k; s.oy = offs[i].y * k; });
    if (!silent && sq.side === 'ally') { pushLog(`${sq.name} 부대 — ${FM_NAME[kind]}`, 'good'); }
    return true;
  }

  // ------------------------------------------------------------
  // setup
  // ------------------------------------------------------------
  function init(canvas) {
    B.canvas = canvas; B.ctx = canvas.getContext('2d');
    resize();
    window.addEventListener('resize', resize);
    canvas.addEventListener('pointermove', (ev) => {
      const p = evToLogical(ev); B.mouse = p;
      B.hoverEnemy = null;
      if (B.phase === 'fight') {
        for (const s of B.squads) {
          if (s.side === 'enemy' && !s.routed && Math.hypot(s.x - p.x, s.y - p.y) < 66) { B.hoverEnemy = s.id; break; }
        }
      }
    });
    canvas.addEventListener('click', (ev) => {
      if (B.phase !== 'fight' || B.paused) return;
      const p = evToLogical(ev);
      let clicked = null;
      for (const s of B.squads) {
        if (s.routed) continue;
        if (Math.hypot(s.x - p.x, s.y - p.y) < 66) { clicked = s; break; }
      }
      if (clicked) {
        if (clicked.side === 'ally') { selectSquad(clicked.id); window.ST_AUDIO && ST_AUDIO.sfx('click'); }
        else if (B.selected) {
          const sel = B.byId[B.selected];
          if (sel && !sel.routed) issueAttackOrder(sel, clicked);
        }
        return;
      }
      // ground → move
      if (B.selected) {
        const sel = B.byId[B.selected];
        if (sel && !sel.routed) {
          sel.order = { type: 'move', x: clamp(p.x, 30, W - 30), y: clamp(p.y, 30, H - 30) };
          spawnRing(p.x, p.y, 20, '#ffe6a8');
          ST_AUDIO.sfx('click', 0.7);
        }
      }
    });
    let last = performance.now();
    function loop(now) {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const scr = document.getElementById('scr-battle');
      if (scr && scr.classList.contains('active')) {
        if (B.phase === 'fight' && !B.paused && !B.ended) {
          // v1.11: 고정 스텝(0.033초) 누적기 — 실시간 배속에서도 simulate()·skipToEnd()와 같은 스텝 크기로 진행해 결과가 시드에 대해 재현된다
          B.acc = (B.acc || 0) + dt * B.speed;
          while (B.acc >= 0.033 && !B.ended && B.phase === 'fight') { B.acc -= 0.033; stepSim(0.033); }
        }
        if (B.phase === 'fight' && !B.ended) updateAmbient(dt);
        render(now, dt);
        B.hudT += dt; if (B.hudT > 0.12) { B.hudT = 0; updateHUD(); }
      }
      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
  }
  function resize() {
    const c = B.canvas; if (!c) return;
    const r = c.getBoundingClientRect(); const cw = Math.max(200, r.width), ch = Math.max(200, r.height);
    B.dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.round(cw * B.dpr); c.height = Math.round(ch * B.dpr);
    // v1.2: 화면이 세로면 세로 전장(회전 매핑)으로 전환
    const want = (ch > cw * 1.15) ? 'portrait' : 'landscape';
    if (want !== ORIENT) setOrientation(want);
    const worldW = ORIENT === 'portrait' ? H : W, worldH = ORIENT === 'portrait' ? W : H;
    const scale = Math.min(cw / worldW, ch / worldH);
    B.view = { scale, ox: (cw - worldW * scale) / 2, oy: (ch - worldH * scale) / 2, cw, ch, orient: ORIENT, worldW, worldH };
  }
  function setOrientation(o) {
    const prev = ORIENT;
    ORIENT = o; W = o === 'portrait' ? 1560 : 1280;
    setupZones();
    if (B.wall) B.wall.x = Math.round(W * WALL_X_RATIO);
    if (B.cfg) {
      // 진행 중 방향이 바뀌면 부대를 새 베이스 좌표로 비례 이동
      if (prev !== o) {
        const kx = W / (prev === 'portrait' ? 1560 : 1280);
        for (const sq of B.squads) { sq.x = clamp(sq.x * kx, 44, W - 44); }
      }
      buildTerrain(B.curSeed);
    }
  }
  function syncOrientationFromCanvas() {
    const r = B.canvas.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return;
    const want = (r.height > r.width * 1.15) ? 'portrait' : 'landscape';
    if (want !== ORIENT) { ORIENT = want; W = want === 'portrait' ? 1560 : 1280; setupZones(); }
  }
  // 베이스 좌표 → 캔버스 내 CSS 픽셀 좌표
  function baseToScreen(bx, by) {
    const v = B.view;
    if (ORIENT === 'portrait') return { x: v.ox + by * v.scale, y: v.oy + (W - bx) * v.scale };
    return { x: v.ox + bx * v.scale, y: v.oy + by * v.scale };
  }
  function evToLogical(ev) {
    const r = B.canvas.getBoundingClientRect();
    const cx = (ev.clientX != null ? ev.clientX : ev.touches[0].clientX) - r.left;
    const cy = (ev.clientY != null ? ev.clientY : ev.touches[0].clientY) - r.top;
    const v = B.view;
    if (ORIENT === 'portrait') return { x: W - (cy - v.oy) / v.scale, y: (cx - v.ox) / v.scale };
    return { x: (cx - v.ox) / v.scale, y: (cy - v.oy) / v.scale };
  }
  function squadClientPos(id) {
    const s = B.byId[id]; if (!s) return null;
    const r = B.canvas.getBoundingClientRect();
    const p = baseToScreen(s.x, s.y);
    return { x: r.left + p.x, y: r.top + p.y };
  }

  // ------------------------------------------------------------
  // start / config
  // ------------------------------------------------------------
  function start(config, onEnd) {
    B.gen++;
    B.cfg = config; B.onEnd = onEnd; B.ended = false;
    // v1.2: 전투 시작 전에 현재 화면 방향을 먼저 반영 (세로면 세로 전장)
    syncOrientationFromCanvas();
    resize();
    const seed = config.seed || 20261230;
    B.curSeed = seed;
    B.rnd = mulberry(seed);
    B.t = 0; B.timeLeft = config.timeLimit || 100; B.speed = 2; B.paused = false; B.auto = false; B.ff = false; B.acc = 0;
    B.squads = []; B.byId = {}; B.selected = null; B.hoverEnemy = null;
    B.projectiles = []; B.stuck = []; B.particles = []; B.rings = []; B.floats = [];
    B.shake = 0; B.duelCd = 4; B.volleyCd = 0; B.fireCd = 0; B.inspireCd = 0; B.dashCd = 0; B.logList = []; B.cardRefs = {};
    B.manual = { uses: { dash: 0, fire: 0, inspire: 0, volley: 0, duel: 0 }, dmg: 0, mitigated: 0, total: 0 };
    // v1.5: 방어 성벽 상태 초기화 (방어전 config.mode === 'defense')
    B.mode = config.mode || 'assault';
    B.wall = null;
    B.stats = { wallHits: 0, wallDmgAbsorbed: 0, wallArrows: 0 };
    if (config.mode === 'defense' && config.wall) {
      B.wall = { lv: config.wall.lv || 0, hp: config.wall.hp, maxHp: config.wall.maxHp || config.wall.hp, broken: false, x: Math.round(W * WALL_X_RATIO), hitFlash: 0, lastFloatT: -9, lastWarnT: -99, breakT: 0, dmgTaken: 0 };
    }
    const scrEl = document.getElementById('scr-battle'); if (scrEl) scrEl.classList.toggle('wall-mode', !!B.wall);
    const wallEl = document.getElementById('b-wall'); if (wallEl) wallEl.hidden = !B.wall;
    const allyY = spreadY(config.ally.units.length), enemyY = spreadY(config.enemy.units.length);
    // v1.11: 출진 화면과 같은 단일 배분 함수(ST_DATA.splitByWeight — 최대잔여법, 합계=총병력)로만 분배한다.
    //   예전 splitMen의 Math.round 방식은 합계가 1명 어긋날 수 있어 미리보기와 달라질 수 있었다.
    const splitMen = (units, total) => {
      if (units.length === 1) return [Math.round(total)];
      const ws = units.map((u) => u.weight || (u.isCommander ? 1.55 : 1.0));
      return D.splitByWeight(ws, total);
    };
    // v1.3: 출진 화면이 계산한 부대별 병력(allocs)을 그대로 사용 — 표시 = 실제 투입 (0명 부대는 제외된 상태로 전달된다)
    const useAllocs = (side) => {
      const a = side.allocs;
      if (Array.isArray(a) && a.length === side.units.length) return a.map((v) => Math.max(0, Math.round(v || 0)));
      return splitMen(side.units, side.men);
    };
    const allyMenArr = useAllocs(config.ally), enemyMenArr = useAllocs(config.enemy);
    // 세로 전장에서는 하단 UI(카드/명령)에 가리지 않는 위치에서 출전
    const edge = ORIENT === 'portrait' ? 334 : 214;
    const wallPost = B.wall ? B.wall.x - (ORIENT === 'portrait' ? 128 : 150) : 0;
    config.ally.units.forEach((u, i) => {
      const sq = makeSquad('ally', u, i, allyMenArr[i], config.ally.faction);
      sq.x = B.wall ? wallPost - (i % 2) * 24 : edge + (i % 2) * 22; sq.y = allyY[i];
      sq.postX = sq.x; sq.postY = sq.y;
      applyFormation(sq, sq.formation, true);
      B.squads.push(sq); B.byId[sq.id] = sq;
    });
    config.enemy.units.forEach((u, i) => {
      const sq = makeSquad('enemy', u, i, enemyMenArr[i], config.enemy.faction);
      sq.x = W - edge - 4 - (i % 2) * 22; sq.y = enemyY[i];
      sq.postX = sq.x; sq.postY = sq.y;
      applyFormation(sq, sq.formation, true);
      B.squads.push(sq); B.byId[sq.id] = sq;
    });
    // seed initial positions of soldiers
    B.squads.forEach((sq) => sq.soldiers.forEach((s) => syncSoldierPos(s, sq, 1)));
    // terrain
    buildTerrain(seed);
    // ui
    document.getElementById('b-name').textContent = config.title || '전 장';
    document.getElementById('b-ally-name').textContent = config.ally.name;
    document.getElementById('b-enemy-name').textContent = config.enemy.name;
    document.getElementById('b-obj').textContent = config.mode === 'defense' ? '성벽을 지키고 적 전군을 격파하라' : '적 전군을 격파하라';
    const logEl = document.getElementById('b-log'); if (logEl) logEl.innerHTML = '';
    buildCards();
    setLog(config.mode === 'defense' ? '방어전 개시! 성벽이 버티는 동안 활로 적을 쏟아부어라.' : '전투 개시! 적을 격파하라.', 'good');
    updateHUD(); updateTopButtons();
    B.phase = 'intro';
    const hint = document.getElementById('b-hint'); if (hint) { hint.style.opacity = '1'; setTimeout(() => { hint.style.opacity = '0'; }, 7000); }
    setTimeout(() => { if (B.phase === 'intro') { B.phase = 'fight'; flushLog(); updateTopButtons(); } }, 420);
  }
  // v1.3: 가로(레인)를 전장 전체로 넓게 사용 — 세로 전장에서는 화면 좌우 끝까지,
  //       가로에서는 상단 HUD·하단 카드에 가리지 않는 범위 안에서 상하로 고르게 분산
  function spreadY(n) {
    if (n <= 1) return [360];
    if (ORIENT === 'portrait') {
      const lo = n === 2 ? 190 : (n === 3 ? 120 : 70); const hi = H - lo;
      const out = []; for (let i = 0; i < n; i++) out.push(Math.round(lo + (hi - lo) * i / (n - 1))); return out;
    }
    // v1.12: 가로 전장 레인은 화면 배율·HUD 인셋 측정값과 무관한 고정 베이스 좌표.
    //   (예전에는 uiInsets()/B.view.scale로 계산해 1536×743과 1280×720에서 레인이 1~4px 달라졌고,
    //    그 차이로 같은 4,680 vs 3,800 출전의 승패가 갈렸다 — 219 조조 양양→강하 4부대가 1280에서 패배)
    const L = { 1: [360], 2: [110, 576], 3: [110, 343, 576], 4: [110, 265, 421, 576] };
    if (L[n]) return L[n].slice();
    const out = []; for (let i = 0; i < n; i++) out.push(Math.round(110 + (576 - 110) * i / (n - 1))); return out;
  }

  // ------------------------------------------------------------
  // terrain art (offscreen)
  // ------------------------------------------------------------
  function buildTerrain(seed) {
    const S = 1.5;
    const K = W / 1280; // v1.2: 세로 전장(장축 1560)에서도 지형을 같은 규칙으로 확장
    const cv = document.createElement('canvas'); cv.width = W * S; cv.height = H * S;
    const c = cv.getContext('2d'); c.scale(S, S);
    const rnd = mulberry(seed ^ 0x9e3779b9);
    // base grass
    let g = c.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#6d7440'); g.addColorStop(0.35, '#5f6b38'); g.addColorStop(0.7, '#566330'); g.addColorStop(1, '#3f4e28');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    // large warm/cool patches
    for (let i = 0; i < 110; i++) {
      const x = rnd() * W, y = rnd() * H, r = 60 + rnd() * 180;
      const warm = rnd() < 0.5;
      const pg = c.createRadialGradient(x, y, 0, x, y, r);
      pg.addColorStop(0, warm ? `rgba(170,150,70,${0.05 + rnd() * 0.07})` : `rgba(40,70,30,${0.05 + rnd() * 0.08})`);
      pg.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = pg; c.beginPath(); c.arc(x, y, r, 0, 6.283); c.fill();
    }
    // dirt road across center
    const road = (w, col, dash) => {
      c.save(); c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = col; c.lineWidth = w; if (dash) c.setLineDash(dash);
      c.beginPath(); c.moveTo(-20, 438); c.bezierCurveTo(300 * K, 400, 500 * K, 350, 660 * K, 356); c.bezierCurveTo(830 * K, 362, 1040 * K, 325, 1300 * K, 318); c.stroke(); c.restore();
    };
    road(86, 'rgba(60,46,28,0.55)'); road(68, 'rgba(112,86,54,0.95)'); road(46, 'rgba(138,110,74,0.95)'); road(4, 'rgba(70,52,32,0.6)', [18, 16]);
    // road ruts + speckles
    for (let i = 0; i < 280; i++) {
      const t = rnd(); const x = -20 + t * (W + 40); const y = 438 - Math.sin(t * Math.PI) * 82 + (rnd() - 0.5) * 52;
      c.fillStyle = `rgba(${rnd() < 0.5 ? '40,30,18' : '190,160,110'},${0.12 + rnd() * 0.18})`;
      c.fillRect(x, y, 1.5 + rnd() * 3, 1 + rnd() * 2);
    }
    // grass blades
    for (let i = 0; i < 5200; i++) {
      const x = rnd() * W, y = rnd() * H;
      const shade = rnd();
      const col = shade < 0.35 ? 'rgba(120,140,66,0.5)' : (shade < 0.7 ? 'rgba(60,84,36,0.55)' : (shade < 0.9 ? 'rgba(146,140,70,0.42)' : 'rgba(40,56,26,0.5)'));
      c.strokeStyle = col; c.lineWidth = 1;
      const len = 2.5 + rnd() * 4.5, lean = (rnd() - 0.5) * 3;
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + lean, y - len); c.stroke();
    }
    // little wildflowers
    for (let i = 0; i < 150; i++) {
      const x = rnd() * W, y = rnd() * H;
      c.fillStyle = rnd() < 0.6 ? 'rgba(240,220,120,0.65)' : 'rgba(235,235,230,0.6)';
      c.beginPath(); c.arc(x, y, 1.1 + rnd(), 0, 6.283); c.fill();
    }
    // river
    c.save();
    const rvPath = (off) => { c.beginPath(); c.moveTo(riverX(-20) + off, -20); c.bezierCurveTo(riverX(180) + off + 22, 180, riverX(420) + off - 26, 420, riverX(740) + off, 740); };
    c.lineCap = 'round';
    rvPath(0); c.strokeStyle = 'rgba(22,30,26,0.75)'; c.lineWidth = 92; c.stroke();
    rvPath(0); c.strokeStyle = '#213d48'; c.lineWidth = 78; c.stroke();
    rvPath(0); c.strokeStyle = '#2e5967'; c.lineWidth = 62; c.stroke();
    rvPath(0); c.strokeStyle = 'rgba(86,142,156,0.85)'; c.lineWidth = 44; c.stroke();
    rvPath(-8); c.strokeStyle = 'rgba(190,228,232,0.18)'; c.lineWidth = 8; c.stroke();
    // ripples
    for (let i = 0; i < 70; i++) {
      const y = rnd() * H; const x = riverX(y) + (rnd() - 0.5) * 56;
      c.strokeStyle = `rgba(220,245,248,${0.10 + rnd() * 0.16})`; c.lineWidth = 1.2;
      c.beginPath(); c.moveTo(x - 6, y); c.quadraticCurveTo(x, y - 2.5, x + 6, y); c.stroke();
    }
    c.restore();
    // hills
    HILLS.forEach((h) => {
      // shadow side
      let sg = c.createRadialGradient(h.x + 26, h.y + 30, 10, h.x + 26, h.y + 30, h.rx * 1.15);
      sg.addColorStop(0, 'rgba(20,24,12,0.45)'); sg.addColorStop(0.75, 'rgba(20,24,12,0.20)'); sg.addColorStop(1, 'rgba(20,24,12,0)');
      c.save(); c.translate(h.x + 26, h.y + 30); c.scale(1, h.ry / h.rx * 1.12); c.translate(-(h.x + 26), -(h.y + 30));
      c.fillStyle = sg; c.beginPath(); c.arc(h.x + 26, h.y + 30, h.rx * 1.15, 0, 6.283); c.fill(); c.restore();
      // lit top
      let lg = c.createRadialGradient(h.x - h.rx * 0.25, h.y - h.ry * 0.35, 6, h.x, h.y, h.rx);
      lg.addColorStop(0, 'rgba(176,170,92,0.72)'); lg.addColorStop(0.55, 'rgba(120,124,64,0.45)'); lg.addColorStop(1, 'rgba(90,104,52,0)');
      c.save(); c.translate(h.x, h.y); c.scale(1, h.ry / h.rx); c.translate(-h.x, -h.y);
      c.fillStyle = lg; c.beginPath(); c.arc(h.x, h.y, h.rx, 0, 6.283); c.fill();
      // contour rings
      for (let k = 0.9; k > 0.2; k -= 0.22) {
        c.strokeStyle = `rgba(40,48,22,${0.14 + (1 - k) * 0.12})`; c.lineWidth = 1.4;
        c.beginPath(); c.arc(h.x, h.y, h.rx * k, 0, 6.283); c.stroke();
      }
      c.restore();
      // rocks
      for (let i = 0; i < 7; i++) {
        const a = rnd() * 6.28, rr = rnd() * 0.7;
        const rx = h.x + Math.cos(a) * h.rx * rr, ry = h.y + Math.sin(a) * h.ry * rr;
        drawRock(c, rx, ry, 4 + rnd() * 6, rnd);
      }
    });
    // forests
    FORESTS.forEach((f) => {
      c.save(); c.fillStyle = 'rgba(16,24,12,0.42)';
      c.beginPath(); c.ellipse(f.x + 6, f.y + 8, f.rx * 0.95, f.ry * 0.95, 0, 0, 6.283); c.fill(); c.restore();
      const trees = [];
      for (let i = 0; i < 26; i++) {
        const a = rnd() * 6.28, rr = Math.sqrt(rnd()) * 0.95;
        trees.push({ x: f.x + Math.cos(a) * f.rx * rr, y: f.y + Math.sin(a) * f.ry * rr, s: 15 + rnd() * 12 });
      }
      trees.sort((a, b) => a.y - b.y).forEach((t) => drawBattleTree(c, t.x, t.y, t.s, rnd));
    });
    // camps
    drawCamp(c, 58 * K, 360, 1, '#2f9e6b', rnd, true);   // ally camp (color overwritten at runtime? keep neutral wood + flags generic)
    drawCamp(c, 1224 * K, 360, -1, '#a02a8a', rnd, false);
    // scattered debris & bushes
    for (let i = 0; i < 30; i++) {
      const x = rnd() * W, y = rnd() * H;
      if (Math.abs(x - riverX(y)) < 60) continue;
      drawBush(c, x, y, 7 + rnd() * 8, rnd);
    }
    for (let i = 0; i < 9; i++) {
      const x = 200 * K + rnd() * 880 * K, y = 200 + rnd() * 420;
      c.save(); c.translate(x, y); c.rotate(rnd() * 6.28);
      c.strokeStyle = 'rgba(60,42,24,0.75)'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, 0); c.lineTo(26, 0); c.stroke();
      c.fillStyle = 'rgba(180,185,190,0.8)'; c.beginPath(); c.moveTo(26, -2.5); c.lineTo(34, 0); c.lineTo(26, 2.5); c.fill();
      c.fillStyle = 'rgba(120,36,26,0.75)'; c.beginPath(); c.moveTo(6, 0); c.lineTo(12, -6); c.lineTo(16, 0); c.lineTo(10, 4); c.fill();
      c.restore();
    }
    // global light from top-left + film grain
    let sl = c.createRadialGradient(240, 60, 30, 240, 60, 900);
    sl.addColorStop(0, 'rgba(255,214,130,0.28)'); sl.addColorStop(0.45, 'rgba(255,190,100,0.07)'); sl.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = sl; c.fillRect(0, 0, W, H);
    let vg = c.createRadialGradient(W / 2, H / 2, 260, W / 2, H / 2, 780 * K);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(4,6,3,0.62)');
    c.fillStyle = vg; c.fillRect(0, 0, W, H);
    B.terrainCv = cv;
    // grain tile
    const gc = document.createElement('canvas'); gc.width = 180; gc.height = 180;
    const gx = gc.getContext('2d'); const im = gx.createImageData(180, 180);
    for (let i = 0; i < im.data.length; i += 4) { const v = Math.floor(rnd() * 255); im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 16; }
    gx.putImageData(im, 0, 0); B.grainCv = gc;
    // dust motes
    B.motes = Array.from({ length: 34 }, () => ({ x: rnd() * W, y: rnd() * H, s: 1 + rnd() * 2.2, ph: rnd() * 6.28, vx: 6 + rnd() * 14, vy: -3 + rnd() * 6 }));
  }
  function drawRock(c, x, y, s, rnd) {
    c.save();
    c.fillStyle = 'rgba(0,0,0,0.35)'; c.beginPath(); c.ellipse(x + s * 0.25, y + s * 0.4, s * 1.05, s * 0.5, 0, 0, 6.283); c.fill();
    const g = c.createLinearGradient(x - s, y - s, x + s, y + s);
    g.addColorStop(0, '#9a9382'); g.addColorStop(0.5, '#5c584c'); g.addColorStop(1, '#2c2922');
    c.fillStyle = g; c.beginPath();
    c.moveTo(x - s, y + s * 0.3); c.lineTo(x - s * 0.5, y - s * 0.6); c.lineTo(x + s * 0.2, y - s * 0.8); c.lineTo(x + s, y + s * 0.1); c.lineTo(x + s * 0.6, y + s * 0.5); c.lineTo(x - s * 0.6, y + s * 0.5); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(20,18,12,0.5)'; c.lineWidth = 1; c.stroke();
    c.restore();
  }
  function drawBush(c, x, y, r, rnd) {
    c.save(); c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.ellipse(x + 2, y + r * 0.5, r * 1.1, r * 0.45, 0, 0, 6.283); c.fill();
    for (let k = 0; k < 4; k++) {
      const ox = (rnd() - 0.5) * r, oy = (rnd() - 0.5) * r * 0.5;
      const g = c.createRadialGradient(x + ox - r * 0.3, y + oy - r * 0.3, 1, x + ox, y + oy, r * 0.9);
      g.addColorStop(0, '#7e8f48'); g.addColorStop(1, '#2c3d20');
      c.fillStyle = g; c.beginPath(); c.arc(x + ox, y + oy, r * 0.72, 0, 6.283); c.fill();
    }
    c.restore();
  }
  function drawBattleTree(c, x, y, s, rnd) {
    c.save();
    c.fillStyle = 'rgba(0,0,0,0.4)'; c.beginPath(); c.ellipse(x + s * 0.35, y + s * 0.75, s * 0.95, s * 0.35, 0, 0, 6.283); c.fill();
    c.fillStyle = '#3a2a1a'; c.fillRect(x - s * 0.09, y - s * 0.1, s * 0.18, s * 0.85);
    const blobs = [[-0.35, -0.45, 0.55], [0.3, -0.55, 0.5], [0, -0.85, 0.52], [-0.15, -0.2, 0.45], [0.35, -0.15, 0.42]];
    blobs.forEach(([bx, by, br]) => {
      const cx = x + bx * s, cy = y + by * s, rr = br * s;
      const g = c.createRadialGradient(cx - rr * 0.35, cy - rr * 0.4, 1, cx, cy, rr * 1.15);
      g.addColorStop(0, '#8a9a4e'); g.addColorStop(0.45, '#4f652f'); g.addColorStop(1, '#22301a');
      c.fillStyle = g; c.beginPath(); c.arc(cx, cy, rr, 0, 6.283); c.fill();
    });
    c.restore();
  }
  function drawCamp(c, x, y, dir, color, rnd, leftSide) {
    c.save(); c.translate(x, y);
    // tents
    for (let i = -1; i <= 1; i++) {
      const tx = 0, ty = i * 86 + (leftSide ? 0 : 0);
      if (Math.abs(i) === 0) continue;
      c.save(); c.translate(tx + dir * -22, ty);
      c.fillStyle = 'rgba(0,0,0,0.35)'; c.beginPath(); c.ellipse(4, 20, 34, 12, 0, 0, 6.283); c.fill();
      let g = c.createLinearGradient(-28, -26, 28, 22);
      g.addColorStop(0, '#c9b88f'); g.addColorStop(0.5, '#8f7c58'); g.addColorStop(1, '#4a3c26');
      c.fillStyle = g; c.beginPath(); c.moveTo(-30, 20); c.lineTo(0, -30); c.lineTo(30, 20); c.closePath(); c.fill();
      c.strokeStyle = 'rgba(30,22,12,0.6)'; c.lineWidth = 1.4; c.stroke();
      c.fillStyle = 'rgba(30,20,10,0.55)'; c.beginPath(); c.moveTo(-7, 20); c.lineTo(0, -4); c.lineTo(7, 20); c.closePath(); c.fill();
      c.restore();
    }
    // main pavilion
    c.save(); c.translate(dir * -6, 0);
    c.fillStyle = 'rgba(0,0,0,0.4)'; c.beginPath(); c.ellipse(4, 34, 42, 14, 0, 0, 6.283); c.fill();
    let g = c.createLinearGradient(-36, -44, 36, 36);
    g.addColorStop(0, '#d8c79c'); g.addColorStop(0.5, '#9a855d'); g.addColorStop(1, '#4e3f27');
    c.fillStyle = g; c.beginPath(); c.moveTo(-38, 32); c.lineTo(0, -48); c.lineTo(38, 32); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(30,22,12,0.65)'; c.lineWidth = 1.8; c.stroke();
    c.fillStyle = 'rgba(30,20,10,0.6)'; c.beginPath(); c.moveTo(-10, 32); c.lineTo(0, -8); c.lineTo(10, 32); c.closePath(); c.fill();
    // banner
    c.strokeStyle = '#b7a57a'; c.lineWidth = 3; c.beginPath(); c.moveTo(0, -48); c.lineTo(0, -92); c.stroke();
    c.fillStyle = color; c.beginPath(); c.moveTo(0, -92); c.lineTo(28, -84); c.lineTo(24, -68); c.lineTo(0, -72); c.closePath(); c.fill();
    c.restore();
    c.restore();
  }

  // ------------------------------------------------------------
  // simulation
  // ------------------------------------------------------------
  function stepSim(dt) {
    // v1.3: 결과 확정·결과 모달 표시 뒤에는 절대 시뮬레이션을 진행하지 않는다
    if (B.ended || B.phase !== 'fight') return;
    B.t += dt; B.timeLeft -= dt;
    B.duelCd = Math.max(0, B.duelCd - dt);
    B.volleyCd = Math.max(0, B.volleyCd - dt);
    B.fireCd = Math.max(0, B.fireCd - dt);
    B.inspireCd = Math.max(0, B.inspireCd - dt);
    B.dashCd = Math.max(0, B.dashCd - dt);
    // update squads
    for (const sq of B.squads) {
      if (sq.eliminated) { sq.soldiers.forEach((s) => { if (!s.alive && s.deadT > 0 && s.deadT < 6) s.deadT += dt; }); continue; }
      if (sq.routed) { updateRout(sq, dt); continue; }
      if (sq.hitFlash > 0) sq.hitFlash -= dt;
      if (sq.volleyFlash > 0) sq.volleyFlash -= dt;
      if (sq.chargeCd > 0) sq.chargeCd -= dt;
      if (sq.dashCd > 0) sq.dashCd -= dt;
      if (sq.inspireT > 0) sq.inspireT -= dt;
      if (sq.men <= 0) { eliminate(sq); continue; }
      // v1.13: 화계 불길 — 1초마다 지속 피해 + 사기 잠식(수동 전술 직접 피해로 집계)
      if (sq.burnT > 0) {
        sq.burnT -= dt; sq.burnTickT -= dt;
        if (sq.burnTickT <= 0) {
          sq.burnTickT = 1.0;
          const bapplied = damageSquad(sq, sq.burnDmg, sq.burnOwner, { burn: true });
          if (bapplied > 0) {
            B.manual.dmg += bapplied;
            addFloat(sq.x + (B.rnd() - 0.5) * 26, sq.y - 36, `🔥 불길 -${Math.round(bapplied)}`, 'bad', true);
            spawnSpark(sq.x, sq.y, 5, '#ff9c3a');
          }
          sq.lastHurt = B.t;
        }
        if (sq.routed) { updateRout(sq, dt); continue; }
        if (sq.men <= 0) { eliminate(sq); continue; }
      }
      // v1.5: 성벽 생존 중 — 공격측은 성벽만 타격, 방어측은 성벽 뒤에서 활만 쏜다
      if (isWallUp()) {
        if (sq.hitFlash > 0) sq.hitFlash -= dt;
        if (sq.volleyFlash > 0) sq.volleyFlash -= dt;
        if (sq.chargeCd > 0) sq.chargeCd -= dt;
        if (sq.side === 'enemy') siegeWallStep(sq, dt); else wallDefendStep(sq, dt);
        continue;
      }
      // target selection
      let tgt = null;
      if (sq.order.type === 'attack') { tgt = B.byId[sq.order.targetId]; if (!tgt || tgt.routed) { sq.order = { type: 'auto' }; tgt = null; } }
      if (!tgt) tgt = pickTarget(sq);
      sq.targetId = tgt ? tgt.id : null;
      // decide desired position
      let aimX = sq.x, aimY = sq.y, wantFace = sq.facing, moving = false, speed = 0;
      const fmod = formationSpeed(sq.formation, sq.type) * terrainSpeed(sq.x, sq.y) * (sq.morale < 30 ? 0.88 : 1.0);
      if (!tgt) { aimX = sq.x; aimY = sq.y; }
      else if (sq.order.type === 'move') {
        aimX = sq.order.x; aimY = sq.order.y;
        if (Math.hypot(aimX - sq.x, aimY - sq.y) < 14) { sq.order = { type: 'auto' }; tgt = pickTarget(sq); }
      } else {
        const d = Math.hypot(tgt.x - sq.x, tgt.y - sq.y);
        const isArcher = sq.type === 'A';
        const engage = RADIUS[sq.type] + RADIUS[tgt.type] + ENGAGE_PAD;
        let stopAt;
        if (isArcher) stopAt = (sq.formation === 'volley' ? RANGE.A * 0.84 : RANGE.A * 0.78);
        else stopAt = engage - 4;
        if (d > stopAt + 4) {
          const dx = (tgt.x - sq.x) / d, dy = (tgt.y - sq.y) / d;
          // slight flanking offset for cavalry & wedge formations
          let offA = 0;
          if (sq.formation === 'bongsi' && sq.type === 'C') offA = (sq.idx % 2 === 0 ? 1 : -1) * 0.42;
          const ang = Math.atan2(dy, dx) + offA;
          aimX = sq.x + Math.cos(ang) * d; aimY = sq.y + Math.sin(ang) * d;
          moving = true; speed = BASE_SPEED[sq.type] * fmod * (sq.formation === 'bongsi' ? 1.22 : 1);
        } else if (isArcher && d < 92) {
          // archer kites back
          const dx = (sq.x - tgt.x) / (d || 1), dy = (sq.y - tgt.y) / (d || 1);
          aimX = clamp(sq.x + dx * 80, 40, W - 40); aimY = clamp(sq.y + dy * 80, 40, H - 40);
          moving = true; speed = BASE_SPEED.A * 0.85 * fmod;
          wantFace = Math.atan2(tgt.y - sq.y, tgt.x - sq.x);
        } else {
          wantFace = Math.atan2(tgt.y - sq.y, tgt.x - sq.x);
        }
      }
      if (moving) {
        const dx = aimX - sq.x, dy = aimY - sq.y; const dist = Math.hypot(dx, dy);
        if (dist > 2) {
          const step = Math.min(dist, speed * dt);
          sq.x += dx / dist * step; sq.y += dy / dist * step;
          if (sq.order.type !== 'move' || !sq.targetId) wantFace = Math.atan2(dy, dx);
          sq.state = 'move';
        }
        sq.speed = speed;
      } else sq.speed = 0;
      // keep inside field
      sq.x = clamp(sq.x, 44, W - 44); sq.y = clamp(sq.y, 46, H - 46);
      sq.facing = angLerp(sq.facing, wantFace, dt * 6);
      // v1.4: separation — 같은 편은 넓게(SEP_SAME), 맞붙은 적과도 최소 이격(SEP_ENEMY)으로 진형 겹침 완화
      for (let pass = 0; pass < 2; pass++) {
        for (const o of B.squads) {
          if (o === sq || o.routed) continue;
          const same = o.side === sq.side;
          const sep = same ? SEP_SAME : SEP_ENEMY;
          let dx = sq.x - o.x, dy = sq.y - o.y; let d = Math.hypot(dx, dy);
          if (d < 0.001) { dx = (sq.idx % 2 ? 1 : -1) * 0.7; dy = (o.idx % 2 ? -1 : 1) * 0.7; d = 1; }
          if (d < sep) {
            const gap = sep - d;
            const push = Math.min(gap * 0.5, gap * (same ? 4.0 : 2.5) * dt);
            sq.x += dx / d * push; sq.y += dy / d * push;
            if (same) { o.x = clamp(o.x - dx / d * push * 0.35, 44, W - 44); o.y = clamp(o.y - dy / d * push * 0.35, 46, H - 46); }
          }
        }
      }
      sq.x = clamp(sq.x, 44, W - 44); sq.y = clamp(sq.y, 46, H - 46);
      // combat
      if (tgt && sq.order.type !== 'move') {
        const d = Math.hypot(tgt.x - sq.x, tgt.y - sq.y);
        const engage = RADIUS[sq.type] + RADIUS[tgt.type] + ENGAGE_PAD;
        if (sq.type === 'A') {
          if (sq.volleyStanceT > 0) {
            sq.volleyStanceT -= dt;
            if (sq.volleyStanceT <= 0) {
              sq.volleyStanceT = 0; applyFormation(sq, 'hakik', true);
              if (sq.side === 'ally') pushLog(`${sq.name} 부대 — 사격 대형 종료 (학익진)`, '');
            }
          }
          sq.volleyTimer -= dt;
          if (d <= RANGE.A * (sq.formation === 'volley' ? VOLLEY_RANGE_MULT : 1) && d > 56) {
            sq.state = 'volley';
            if (sq.volleyTimer <= 0) { fireVolley(sq, tgt); sq.volleyTimer = sq.formation === 'volley' ? VOLLEY_CADENCE : ARCHER_BASE_CADENCE; }
          }
          if (d <= engage) { sq.state = 'fight'; meleeTick(sq, tgt, dt); }
        } else if (d <= engage) {
          sq.state = 'fight';
          // charge!
          if (sq.formation === 'bongsi' && sq.speed > 40 && sq.chargeCd <= 0) doCharge(sq, tgt);
          meleeTick(sq, tgt, dt);
        } else sq.state = 'move';
      }
      // morale regen
      if (B.t - sq.lastHurt > 2.6 && sq.state !== 'fight') {
        sq.morale = Math.min(sq.maxMorale, sq.morale + (sq.bond ? 2.4 : 1.4) * dt);
      }
      if (sq.morale < 26 && sq.state !== 'fight') sq.morale -= 0.25 * dt;
      if (sq.morale <= 0) routSquad(sq);
      // living/dead soldier sync
      syncSoldiers(sq, dt);
    }
    // projectiles
    for (let i = B.projectiles.length - 1; i >= 0; i--) {
      const p = B.projectiles[i]; p.t += dt;
      if (p.t >= p.dur) {
        // impact
        if (p.wall) {
          // 공격측 화살 → 성벽에 꽂힌다 (성벽 생존 중 방어군 피해 0)
          if (B.wall && !B.wall.broken) applyWallDamage(p.dmg, p.owner, { arrow: true, at: { x: p.x1, y: p.y1 } });
        } else {
          const tgt = B.byId[p.targetId];
          if (tgt && !tgt.routed) {
            const app = damageSquad(tgt, p.dmg, p.owner, { ranged: true, arrow: true });
            // v1.13: 수동 일제사격 스킬의 추가 피해 부분을 전술 피해로 집계
            if (p.skillExtra) B.manual.dmg += app * p.skillExtra;
            B.stuck.push({ x: p.x1, y: p.y1, a: p.ang, t: 0 });
            if (B.stuck.length > 90) B.stuck.shift();
            spawnDust(p.x1, p.y1, 2, '#c9b58a');
          }
        }
        B.projectiles.splice(i, 1);
      }
    }
    for (let i = B.stuck.length - 1; i >= 0; i--) { B.stuck[i].t += dt; if (B.stuck[i].t > 5) B.stuck.splice(i, 1); }
    if (B.timeLeft <= 0) { endBattle(allyMen() >= enemyMen() ? 'ally' : 'enemy', '시간 종료'); }
    else if (aliveCount('enemy') === 0) endBattle('ally', '적 전군 격파');
    else if (aliveCount('ally') === 0) endBattle('enemy', '아군 전군 궤멸');
  }
  function formationSpeed(fm, type) { return fm === 'bangwon' ? 0.74 : (fm === 'bongsi' ? 1.0 : 1.0); }
  function terrainSpeed(x, y) { let m = 1; if (inRiver(x, y)) m *= 0.62; if (inForest(x, y)) m *= 0.86; return m; }
  function pickTarget(sq) {
    let best = null, bs = 1e9;
    for (const o of B.squads) {
      if (o.side === sq.side || o.routed) continue;
      let d = Math.hypot(o.x - sq.x, o.y - sq.y);
      // v1.3: 같은 레인(같은 y 대역)의 적을 우선 → 교전이 중앙 한 점에 몰리지 않고 전장 전체에 퍼진다
      d += Math.abs(o.y - sq.y) * BAL.LANE_W;
      // v1.11: 상성 인식 — 유리한 상성의 적을 우선 추격하고 불리한 상성의 적은 피한다(자동 지휘 포함)
      const cm = COUNTER[sq.type][o.type];
      if (cm >= 1.2) d += BAL.TGT_FAV_ADD; else if (cm <= 0.85) d += BAL.TGT_AVOID_ADD;
      if (o.isCommander) d += BAL.TGT_CMD_ADD;
      if (d < bs) { bs = d; best = o; }
    }
    return best;
  }
  function doCharge(sq, tgt) {
    sq.chargeCd = 7;
    const cMult = COUNTER[sq.type][tgt.type];
    const fm = sq.formation === 'bongsi' ? 1.6 : 1;
    const bonus = (sq.type === 'C' ? 1.0 : 0.55) * fm * cMult * (1 + sq.chargeBonus);
    const dmg = (18 + sq.men * 0.022) * bonus * forceMul(sq.side) * (sq.inspireT > 0 ? BAL.INSPIRE_ATK : 1) * (0.8 + (sq.officer.wuli / 100) * 0.5);
    damageSquad(tgt, dmg, sq, { charge: true });
    tgt.morale -= 9 + (sq.type === 'C' ? 5 : 0);
    tgt.lastHurt = B.t; tgt.hitFlash = 0.35;
    // knockback
    const a = Math.atan2(tgt.y - sq.y, tgt.x - sq.x);
    tgt.x = clamp(tgt.x + Math.cos(a) * 20, 44, W - 44); tgt.y = clamp(tgt.y + Math.sin(a) * 20, 46, H - 46);
    for (let i = 0; i < 12; i++) spawnDust(tgt.x + (B.rnd() - 0.5) * 70, tgt.y + (B.rnd() - 0.5) * 44, 1, '#cdb98d');
    spawnRing(tgt.x, tgt.y, 72, sq.side === 'ally' ? '#ffe6a8' : '#ff9c86');
    addFloat(tgt.x, tgt.y - 46, `돌격! -${Math.round(dmg)}`, sq.side === 'ally' ? 'gold' : 'bad');
    B.shake = Math.max(B.shake, 7);
    if (sq.side === 'ally') ST_AUDIO.sfx('horse'); else ST_AUDIO.sfx('horse', 0.6);
    pushLog(`${sq.name}의 돌격! ${tgt.name} 부대가 밀렸다`, sq.side === 'ally' ? 'good' : 'bad');
  }
  function officerAtk(sq) {
    if (sq.type === 'A') return 0.45 * sq.officer.wuli + 0.75 * sq.officer.zhili;
    return 0.4 * sq.officer.wuli + 0.72 * sq.officer.zhili + sq.officer.wuli * 0.45;
  }
  function meleeTick(sq, tgt, dt) {
    sq.meleeTimer -= dt;
    if (sq.meleeTimer > 0) return;
    sq.meleeTimer = 0.62;
    const cMult = COUNTER[sq.type][tgt.type];
    const fmAtk = sq.formation === 'hakik' ? 1.16 : (sq.formation === 'bangwon' ? 0.95 : (sq.formation === 'bongsi' ? 1.04 : 1.0));
    const statM = (sq.type === 'A' ? 0.62 : 0.72) + (officerAtk(sq) / 200) * 0.55;
    // flank / rear
    let flank = 1;
    const fa = Math.atan2(sq.y - tgt.y, sq.x - tgt.x);
    const rel = Math.abs(angDiff(fa, tgt.facing)); // tgt facing points toward its target
    if (rel > 2.35) flank = 1.36; else if (rel > 1.15) flank = 1.17;
    const hgt = inHill(sq.x, sq.y) && !inHill(tgt.x, tgt.y) ? 1.15 : 1.0;
    const bond = sq.bond ? 1.15 : 1.0;
    const terr = inForest(tgt.x, tgt.y) ? 0.9 : 1.0;
    const fmul = forceMul(sq.side) * (sq.inspireT > 0 ? BAL.INSPIRE_ATK : 1);
    let dmg = BAL.MELEE_BASE * menFactor(sq.men) * statM * cMult * fmAtk * flank * hgt * bond * terr * fmul * (0.86 + B.rnd() * 0.28);
    if (dmg < 2) dmg = 2;
    // v1.10: 부대가 교전 중인 적이 둘 이상이면(접전선) 화력을 그 적들에게 나누어 적용 — 큰 부대가 작은 부대를 순차 격멸하지 못하게
    let extraFoes = [];
    if (BAL.SPLIT_DMG > 0) {
      for (const o of B.squads) {
        if (o === tgt || o === sq || o.side === sq.side || o.routed) continue;
        const dd = Math.hypot(o.x - sq.x, o.y - sq.y);
        if (dd <= RADIUS[sq.type] + RADIUS[o.type] + ENGAGE_PAD + 26) extraFoes.push(o);
      }
    }
    const splitN = 1 + extraFoes.length;
    const applied = damageSquad(tgt, dmg / splitN, sq, { melee: true, flank: flank > 1.2 });
    tgt.lastHurt = B.t; tgt.hitFlash = 0.22;
    for (const o of extraFoes) {
      const c2 = COUNTER[sq.type][o.type];
      let d2 = BAL.MELEE_BASE * menFactor(sq.men) * statM * c2 * fmAtk * hgt * bond * fmul * (0.86 + B.rnd() * 0.28);
      if (d2 < 2) d2 = 2;
      damageSquad(o, d2 / splitN, sq, { melee: true });
      o.lastHurt = B.t; o.hitFlash = 0.22;
    }
    // soldier attack anims
    sq.soldiers.forEach((s) => { if (s.alive && B.rnd() < 0.5) s.atk = 1; });
    // fx
    const cx = (sq.x + tgt.x) / 2 + (B.rnd() - 0.5) * 42, cy = (sq.y + tgt.y) / 2 + (B.rnd() - 0.5) * 36;
    spawnSpark(cx, cy, flank > 1.2 ? 8 : 4, flank > 1.2 ? '#ffd27a' : '#ffe8b0');
    if (flank > 1.2 && B.t - (tgt._lastFlankLog || -99) > 2.4) { tgt._lastFlankLog = B.t; pushLog(`${sq.name}, ${tgt.name} 측면을 찌른다!`, sq.side === 'ally' ? 'good' : 'bad'); }
    if (B.sfxT <= 0) { ST_AUDIO.sfx('clash', 0.7); B.sfxT = 0.18; }
  }
  function defenseMods(tgt, kind) {
    let m = 1;
    if (tgt.formation === 'bangwon') { m *= 0.76; if (kind === 'charge') m *= 0.68; }
    if (inForest(tgt.x, tgt.y)) m *= (kind === 'ranged' ? 0.62 : 0.84);
    if (inRiver(tgt.x, tgt.y)) m *= 1.12;
    if (kind === 'charge') m *= 0.9;
    return m;
  }
  // v1.18 — 지고 있는 쪽 완충 배율(남은 병력 비율 1 미만일 때만, 양측 대칭)
  function underdogMul(side, k) {
    if (!k) return 1;
    if (BAL.UNDERDOG_ALLY_ONLY && side !== 'ally') return 1;   // 유저(아군)가 지고 있을 때만 완충 — 우세전 손실 완화(기존)는 그대로
    const own = side === 'ally' ? allyMen() : enemyMen();
    const foe = side === 'ally' ? enemyMen() : allyMen();
    if (!(foe > 0) || own >= foe) return 1;
    return Math.max(BAL.UNDERDOG_MIN || 0.7, 1 - k * (1 - Math.max(0, own) / foe));
  }
  // v1.19 — 초반 교전 완충: 출전(투입) 병력이 적은 쪽이 초반 OPENING_T초 동안 받는 피해·사기 피해를 완만하게
  // v1.20 — 초반 ~9초에 완충이 더 오래 남도록 √(1-t/T) 감쇠(앞 절반에서 완만, OPENING_T에서 0)
  function openingRemain() { return (BAL.OPENING_T > 0) ? Math.sqrt(Math.max(0, 1 - B.t / BAL.OPENING_T)) : 0; }
  function openingEligible(side) {
    if (!BAL.OPENING_T || !(BAL.OPENING_DR || BAL.OPENING_MR)) return false;
    if (BAL.UNDERDOG_ALLY_ONLY && side !== 'ally') return false;
    const cfg = B.cfg || {};
    const own0 = (side === 'ally' ? (cfg.ally && cfg.ally.men) : (cfg.enemy && cfg.enemy.men)) || (side === 'ally' ? allyMen() : enemyMen());
    const foe0 = (side === 'ally' ? (cfg.enemy && cfg.enemy.men) : (cfg.ally && cfg.ally.men)) || (side === 'ally' ? enemyMen() : allyMen());
    if (!(foe0 > 0)) return false;
    const ownNow = side === 'ally' ? allyMen() : enemyMen();
    return (own0 < foe0) || (ownNow < foe0);   // 출전부터 열세이거나 현재 지고 있는 쪽
  }
  function openingMul(side, k) {
    if (!k || !openingEligible(side)) return 1;
    return Math.max(BAL.OPENING_MIN != null ? BAL.OPENING_MIN : 0.4, 1 - k * openingRemain());
  }
  function damageSquad(tgt, dmg, owner, opts) {
    if (tgt.routed) return 0;
    opts = opts || {};
    // v1.5: 성벽 생존 중 공격측 타격은 성벽이 대신 받는다 — 방어군 HP 변동 0, wallHp만 감소
    if (owner && owner.side === 'enemy' && tgt.side === 'ally' && isWallUp()) {
      applyWallDamage(dmg * (opts.charge ? 1.5 : 1), owner, { melee: opts.melee, charge: opts.charge });
      return 0;
    }
    let d = dmg * (opts.burn ? 1 : defenseMods(tgt, opts.charge ? 'charge' : (opts.ranged ? 'ranged' : 'melee')));
    // v1.13: 고무 중 받는 피해 -12% (줄어든 만큼을 수동 전술 피해 감소로 집계)
    if (tgt.inspireT > 0 && !opts.burn) {
      const beforeD = d;
      d *= BAL.INSPIRE_DEF;
      if (tgt.side === 'ally') B.manual.mitigated += (beforeD - d);
    }
    // v1.18: 열세 완충 — 지고 있는 쪽이 받는 피해 완화(붕괴 속도 둔화)
    if (BAL.UNDERDOG_DR) d *= underdogMul(tgt.side, BAL.UNDERDOG_DR);
    d *= openingMul(tgt.side, BAL.OPENING_DR);   // v1.19: 초반 교전 완충(열세 쪽 · OPENING_T초 후 소멸)
    // weather/dmg clamp
    d = Math.max(0, Math.min(tgt.men, d));
    tgt.men -= d;
    if (owner) owner.killed += d;
    // morale
    const resil = 1.15 - tgt.officer.tongsu / 320;
    // v1.6: 원거리 화살의 고정 사기 타격을 대폭 축소(0.9 → 0.35) — 다수 화살 한 방에 사기가 무너지던 문제
    let ml = (d / tgt.maxMen) * 100 * BAL.MORALE_DMG_K * resil + (opts.burn ? 3.2 : (opts.ranged ? BAL.MORALE_RANGED : BAL.MORALE_MELEE));
    if (opts.flank) ml += BAL.MORALE_FLANK;
    if (opts.charge) ml += BAL.MORALE_CHARGE;
    if (tgt.men < tgt.maxMen * 0.35) ml += BAL.MORALE_LOW;
    if (tgt.officer.bonded && tgt.side === 'ally') ml *= 0.82;
    if (tgt.isCommander && BAL.CMD_MORALE !== 1) ml *= BAL.CMD_MORALE;
    ml *= forceMoraleMul(tgt.side);
    if (BAL.UNDERDOG_MR) ml *= underdogMul(tgt.side, BAL.UNDERDOG_MR);   // v1.18: 열세 완충 — 지고 있는 쪽 사기 붕괴 둔화
    ml *= openingMul(tgt.side, BAL.OPENING_MR);   // v1.19: 초반 교전 완충 — 초반 사기 급락 완만
    // v1.13: 부대 수 열세 사기 압박(양측 대칭) — 부대 수가 적은 쪽은 여러 적에게 둘러싸여 각개격파된다
    if (BAL.OUTNUM_MORALE) {
      const ownN = B.squads.reduce((a, s) => a + (s.side === tgt.side && !s.routed ? 1 : 0), 0);
      const foeN = B.squads.reduce((a, s) => a + (s.side !== tgt.side && !s.routed ? 1 : 0), 0);
      if (ownN < foeN) ml *= 1 + BAL.OUTNUM_MORALE * Math.min(2, foeN - ownN);
    }
    tgt.morale = Math.max(0, tgt.morale - ml);
    if (tgt.morale <= 0) routSquad(tgt);
    return d;
  }
  function fireVolley(sq, tgt, mult, manual) {
    const n = Math.min(10, Math.max(4, sq.soldiers.filter((s) => s.alive).length));
    const vol = (sq.formation === 'volley' ? VOLLEY_DMG_MULT : 1.0) * (mult || 1);
    const cMult = COUNTER.A[tgt.type];
    const statM = 0.62 + (officerAtk(sq) / 200) * 0.6;
    const hgt = inHill(sq.x, sq.y) && !inHill(tgt.x, tgt.y) ? 1.15 : 1.0;
    const dmgBase = 4.4 * statM * cMult * vol * hgt * forceMul(sq.side) * (sq.inspireT > 0 ? BAL.INSPIRE_ATK : 1);
    const skillExtra = manual ? (1 - 1 / VOLLEY_SKILL_DMG) : 0;
    const shooters = sq.soldiers.filter((s) => s.alive).slice(0, n);
    shooters.forEach((s, i) => {
      const tx = tgt.x + (B.rnd() - 0.5) * 66 + (tgt.x - sq.x) * 0.06, ty = tgt.y + (B.rnd() - 0.5) * 58 + (tgt.y - sq.y) * 0.06;
      B.projectiles.push({ x0: s.x, y0: s.y - 16, x1: tx, y1: ty, t: 0, dur: 0.62 + B.rnd() * 0.2, h: 62 + B.rnd() * 46, dmg: dmgBase, owner: sq, targetId: tgt.id, ang: Math.atan2(ty - s.y, tx - s.x), skillExtra });
      s.atk = 1;
    });
    sq.volleyFlash = 0.5;
    tgt.morale = Math.max(0, tgt.morale - BAL.MORALE_VOLLEY * (manual ? 1.6 : 1));
    tgt.lastHurt = B.t;
    if (tgt.morale <= 0) routSquad(tgt);
    ST_AUDIO.sfx('arrow', sq.side === 'ally' ? 0.9 : 0.55);
    spawnDust(sq.x, sq.y, 2, '#e0d2a8');
  }
  // ------------------------------------------------------------
  // v1.5: 방어 성벽 — 공성·방어 메커니즘
  // ------------------------------------------------------------
  function isWallUp() { return !!(B.wall && !B.wall.broken && B.wall.hp > 0); }
  function applyWallDamage(dmg, owner, opts) {
    const w = B.wall; if (!w || w.broken) return 0;
    opts = opts || {};
    const d = Math.max(1, dmg);
    w.hp = Math.max(0, w.hp - d); w.dmgTaken += d; w.hitFlash = 0.22;
    B.stats.wallHits++; B.stats.wallDmgAbsorbed += d;
    const at = opts.at || { x: w.x, y: owner ? owner.y : H / 2 };
    if (B.t - w.lastFloatT > 0.42) { w.lastFloatT = B.t; addFloat(at.x + (B.rnd() - 0.5) * 46, at.y - 14, `성벽 -${Math.round(d)}`, 'bad', true); }
    spawnSpark(at.x, at.y, 4, '#d8d0c0'); spawnDust(at.x, at.y, 2, '#b8b0a0');
    B.shake = Math.max(B.shake, Math.min(6, 1.2 + d * 0.04));
    if (B.t - w.lastWarnT > 7 && w.hp > 0) {
      w.lastWarnT = B.t;
      pushLog('성벽을 부숴야 방어군을 타격할 수 있습니다!', 'bad');
      addFloat(w.x, clamp(at.y, 100, H - 120) - 56, '성벽을 부숴야 타격 가능!', 'bad');
    }
    if (w.hp <= 0) breakWall();
    return d;
  }
  function breakWall() {
    const w = B.wall; if (!w || w.broken) return;
    w.hp = 0; w.broken = true; w.breakT = 0.001;
    B.shake = 20;
    addFloat(w.x, H * 0.42, '💥 성벽 붕괴!', 'gold');
    pushLog('💥 성벽 붕괴! 이제 공격군이 방어군을 직접 타격할 수 있습니다', 'bad');
    for (let i = 0; i < 46; i++) spawnDust(w.x + (B.rnd() - 0.5) * 110, B.rnd() * H, 1, i % 2 ? '#b9b2a2' : '#8e8778');
    spawnRing(w.x, H / 2, 170, '#ffe6a8'); spawnRing(w.x, H / 2, 110, '#ffb27a');
    ST_AUDIO.sfx('thunder', 0.9); ST_AUDIO.sfx('drum2', 0.9); ST_AUDIO.sfx('shout', 0.6);
  }
  // 방어측(성벽 뒤): 대열을 지키며 성벽 위에서 활을 쏟아붓는다 — 공격측은 성벽 생존 중 방어군을 타격할 수 없다
  function wallDefendStep(sq, dt) {
    const w = B.wall;
    const post = (sq.postX != null ? sq.postX : w.x - 150);
    const dx = post - sq.x;
    if (Math.abs(dx) > 3) { sq.x += clamp(dx, -1, 1) * Math.min(Math.abs(dx), BASE_SPEED[sq.type] * 0.7 * dt); sq.speed = 34; sq.state = 'move'; }
    else { sq.x = post; sq.speed = 0; sq.state = 'volley'; }
    sq.facing = angLerp(sq.facing, 0, dt * 6);
    if (sq.volleyStanceT > 0) {
      sq.volleyStanceT -= dt;
      if (sq.volleyStanceT <= 0) { sq.volleyStanceT = 0; applyFormation(sq, 'hakik', true); }
    }
    sq.volleyTimer -= dt;
    let tgt = null, bd = 1e9;
    for (const o of B.squads) { if (o.side !== 'enemy' || o.routed) continue; const d = Math.hypot(o.x - sq.x, o.y - sq.y); if (d < bd) { bd = d; tgt = o; } }
    if (tgt && sq.volleyTimer <= 0 && bd <= WALL_SHOT_RANGE) {
      fireWallVolley(sq, tgt);
      sq.volleyTimer = sq.type === 'A' ? (sq.formation === 'volley' ? VOLLEY_CADENCE : 2.1) : 2.4;
    }
    if (B.t - sq.lastHurt > 2.6) sq.morale = Math.min(sq.maxMorale, sq.morale + 1.2 * dt);
    syncSoldiers(sq, dt);
  }
  // 공격측: 성벽 앞으로 나아가 성벽만 타격한다 (근접·돌격·사격 모두 wallHp로)
  function siegeWallStep(sq, dt) {
    const w = B.wall;
    const stopX = w.x + WALL_STANDOFF + (sq.idx % 2) * 16;
    if (sq.x > stopX + 3) {
      const sp = BASE_SPEED[sq.type] * formationSpeed(sq.formation, sq.type) * (sq.morale < 30 ? 0.88 : 1) * (sq.formation === 'bongsi' ? 1.18 : 1);
      sq.x -= Math.min(sq.x - stopX, sp * dt);
      const lane = sq.postY != null ? sq.postY : sq.y;
      if (Math.abs(lane - sq.y) > 1) sq.y += clamp(lane - sq.y, -1, 1) * Math.min(Math.abs(lane - sq.y), 60 * dt);
      sq.facing = angLerp(sq.facing, Math.PI, dt * 6);
      sq.speed = sp; sq.state = 'move';
    } else {
      sq.speed = 0; sq.state = 'fight'; sq.facing = angLerp(sq.facing, Math.PI, dt * 6);
      for (const o of B.squads) {
        if (o === sq || o.side !== 'enemy' || o.routed) continue;
        const ddx = sq.x - o.x, ddy = sq.y - o.y; const d = Math.hypot(ddx, ddy);
        if (d > 0.01 && d < 96) { const push = Math.min((96 - d) * 0.5, 110 * dt); sq.y += (ddy / d) * push; sq.x += (ddx / d) * push * 0.3; }
      }
      sq.y = clamp(sq.y, 50, H - 50); sq.x = clamp(sq.x, w.x + 30, W - 44);
      if (sq.type === 'A') {
        sq.volleyTimer -= dt;
        if (sq.volleyTimer <= 0) { fireWallArrowVolley(sq); sq.volleyTimer = 2.0; }
      } else {
        sq.meleeTimer -= dt;
        if (sq.meleeTimer <= 0) { sq.meleeTimer = 0.62; wallMeleeHit(sq); }
      }
    }
    if (B.t - sq.lastHurt > 2.6) sq.morale = Math.min(sq.maxMorale, sq.morale + 1.4 * dt);
    syncSoldiers(sq, dt);
  }
  // 방어측 성벽 위 활 — 궁병은 강하게, 다른 병종도 수비 사수로 함께 화살을 쏟는다
  function fireWallVolley(sq, tgt) {
    const alive = sq.soldiers.filter((s) => s.alive);
    if (!alive.length) return;
    const n = Math.min(sq.type === 'A' ? 10 : 6, Math.max(3, alive.length));
    const vol = (sq.type === 'A' && sq.formation === 'volley') ? VOLLEY_DMG_MULT : 1.0;
    const cMult = COUNTER.A[tgt.type];
    const statM = 0.62 + (officerAtk(sq) / 200) * 0.6;
    const typeK = sq.type === 'A' ? 1.0 : WALL_TYPE_K;
    const dmgBase = 4.4 * statM * cMult * vol * typeK * WALL_ARROW_MULT;
    const shooters = alive.slice(0, n);
    shooters.forEach((s) => {
      const tx = tgt.x + (B.rnd() - 0.5) * 66 + (tgt.x - sq.x) * 0.04, ty = tgt.y + (B.rnd() - 0.5) * 58 + (tgt.y - sq.y) * 0.04;
      B.projectiles.push({ x0: s.x, y0: s.y - 30, x1: tx, y1: ty, t: 0, dur: 0.6 + B.rnd() * 0.2, h: 74 + B.rnd() * 46, dmg: dmgBase, owner: sq, targetId: tgt.id, ang: Math.atan2(ty - s.y, tx - s.x), fromWall: true });
      s.atk = 1;
    });
    sq.volleyFlash = 0.5;
    B.stats.wallArrows++;
    ST_AUDIO.sfx('arrow', sq.side === 'ally' ? 0.85 : 0.5);
    spawnDust(sq.x, sq.y, 1, '#e0d2a8');
  }
  // 공격측 궁병 → 성벽 사격
  function fireWallArrowVolley(sq) {
    const w = B.wall; if (!w) return;
    const alive = sq.soldiers.filter((s) => s.alive);
    if (!alive.length) return;
    const shooters = alive.slice(0, Math.min(9, alive.length));
    const statM = 0.62 + (officerAtk(sq) / 200) * 0.6;
    const dmgBase = 4.6 * statM * (sq.formation === 'volley' ? VOLLEY_DMG_MULT : 1.0);
    shooters.forEach((s) => {
      const ty = clamp(sq.y + (B.rnd() - 0.5) * 130, 30, H - 30);
      B.projectiles.push({ x0: s.x, y0: s.y - 16, x1: w.x + 12, y1: ty, t: 0, dur: 0.42 + B.rnd() * 0.14, h: 34, dmg: dmgBase, owner: sq, wall: true, targetId: null, ang: Math.atan2(ty - s.y, w.x - s.x) });
      s.atk = 1;
    });
    sq.volleyFlash = 0.5;
    ST_AUDIO.sfx('arrow', 0.5);
  }
  // 공격측 근접·돌격 → 성벽 타격
  function wallMeleeHit(sq) {
    const fmAtk = sq.formation === 'hakik' ? 1.16 : (sq.formation === 'bangwon' ? 0.95 : (sq.formation === 'bongsi' ? 1.04 : 1.0));
    const statM = 0.72 + (officerAtk(sq) / 200) * 0.55;
    let dmg = BAL.MELEE_BASE * menFactor(sq.men) * statM * fmAtk * forceMul(sq.side) * WALL_MELEE_MULT * (0.86 + B.rnd() * 0.28);
    if (sq.formation === 'bongsi' && sq.chargeCd <= 0 && B.rnd() < 0.5) {
      sq.chargeCd = 7; dmg *= 1.9;
      addFloat(sq.x - 30 + (B.rnd() - 0.5) * 60, sq.y - 40, '돌격!', 'bad', true);
      B.shake = Math.max(B.shake, 8); ST_AUDIO.sfx('horse', 0.7);
      pushLog(`${sq.name}의 돌격! 성벽이 흔들린다`, 'bad');
    }
    sq.soldiers.forEach((s) => { if (s.alive && B.rnd() < 0.5) s.atk = 1; });
    applyWallDamage(dmg, sq, { at: { x: B.wall.x - 14, y: clamp(sq.y + (B.rnd() - 0.5) * 50, 30, H - 30) } });
    if (B.sfxT <= 0) { ST_AUDIO.sfx('clash', 0.55); B.sfxT = 0.2; }
  }

  function routSquad(sq) {
    if (sq.routed) return;
    // v1.15: 총대장 최후선 버팀 — 우세 승리에서 총대장 부대가 먼저 패주하는 어색한 장면 완화(양측 대칭)
    //   같은 편에 아직 싸우는 다른 부대가 있고, 부대 수·남은 병력 모두 적에게 밀리지 않을 때만 버틴다
    //   (부대 수가 적거나 전력이 열세면 기존대로 무너져 — 3부대 열세 패배·1:1 미러 균형 유지)
    if (sq.isCommander && BAL.CMD_LAST_STAND > 0) {
      const own = B.squads.filter((o) => o.side === sq.side && !o.routed);
      const foes = B.squads.filter((o) => o.side !== sq.side && !o.routed);
      const ownMen = own.reduce((a, o) => a + o.men, 0), foeMen = foes.reduce((a, o) => a + o.men, 0);
      if (own.length >= 2 && own.length >= foes.length && ownMen >= foeMen * (BAL.CMD_LAST_STAND_RATIO || 1)) { sq.morale = Math.max(sq.morale, BAL.CMD_LAST_STAND); return; }
    }
    sq.routed = true; sq.morale = 0; sq.state = 'rout'; sq.order = { type: 'none' };
    for (const s of sq.soldiers) { s.atk = 0; }
    pushLog(`${sq.name} 부대 패주! ${sq.isCommander ? '총대장이 무너졌다!' : ''}`, sq.side === 'ally' ? 'bad' : 'good');
    addFloat(sq.x, sq.y - 64, '패주!', sq.side === 'ally' ? 'bad' : 'gold');
    ST_AUDIO.sfx('horn', sq.side === 'ally' ? 0.9 : 0.7);
    ST_AUDIO.sfx('shout', 0.7);
    if (sq.isCommander) {
      for (const o of B.squads) {
        if (o.side === sq.side && !o.routed) { o.morale = Math.max(0, o.morale - BAL.CMD_SHOCK); if (o.morale <= 0) routSquad(o); }
      }
    }
    if (B.selected === sq.id) { B.selected = null; refreshCards(); }
  }
  function eliminate(sq) {
    if (sq.routed) return;
    sq.men = 0; sq.routed = true; sq.eliminated = true; sq.morale = 0; sq.state = 'dead';
    sq.soldiers.forEach((s) => { if (s.alive) { s.alive = false; s.deadT = 0.001; } });
    // v1.20: '전멸'은 승리 후 경상 복귀(+N)와 모순돼 보였다 — 전장 이탈을 뜻하는 '전투불능 — 전장 이탈'로 통일
    pushLog(`${sq.name} 부대 전투불능 — 전장 이탈!`, sq.side === 'ally' ? 'bad' : 'good');
    if (sq.isCommander) {
      for (const o of B.squads) {
        if (o.side === sq.side && !o.routed) { o.morale = Math.max(0, o.morale - BAL.CMD_SHOCK); if (o.morale <= 0) routSquad(o); }
      }
    }
    if (B.selected === sq.id) { B.selected = null; refreshCards(); }
  }
  function updateRout(sq, dt) {
    const dir = sq.side === 'ally' ? -1 : 1;
    sq.x += dir * 118 * dt; sq.y += Math.sin(B.t * 3 + sq.idx) * 22 * dt;
    sq.facing = angLerp(sq.facing, dir > 0 ? 0 : Math.PI, dt * 6);
    sq.soldiers.forEach((s) => { if (s.alive) { s.walk += dt * 16; } else if (s.deadT < 5) s.deadT += dt; });
    syncSoldierOnly(sq, dt, true);
    if (sq.x < -70 || sq.x > W + 70) sq.eliminated = true;
  }
  function syncSoldiers(sq, dt) {
    // alive target by remaining men
    const n = sq.soldiers.length;
    let targetAlive = Math.max(0, Math.min(n, Math.round(n * sq.men / sq.maxMen * 1.05)));
    if (sq.men > 0 && targetAlive === 0) targetAlive = 1;
    let alive = 0; for (const s of sq.soldiers) if (s.alive) alive++;
    // kill
    for (let i = n - 1; i >= 0 && alive > targetAlive; i--) {
      const s = sq.soldiers[i];
      if (s.alive) { s.alive = false; s.deadT = 0.001; alive--; spawnDust(s.x, s.y, 1, '#b89a78'); }
    }
    syncSoldierOnly(sq, dt, false);
  }
  function syncSoldierPos(s, sq, snap) {
    const off = s.ox || 0, oy = s.oy || 0;
    const cf = Math.cos(sq.facing), sf = Math.sin(sq.facing);
    const tx = sq.x + cf * oy - sf * off, ty = sq.y + sf * oy + cf * off;
    if (snap) { s.x = tx; s.y = ty; s.tx = tx; s.ty = ty; }
    return { tx, ty };
  }
  function syncSoldierOnly(sq, dt, routing) {
    const fwd = sq.state === 'fight' || sq.state === 'volley';
    sq.soldiers.forEach((s, i) => {
      if (!s.alive) { if (s.deadT > 0 && s.deadT < 6) s.deadT += dt; return; }
      const { tx, ty } = syncSoldierPos(s, sq, false);
      // jitter for life
      const jx = Math.sin(B.t * 2.1 + s.phase) * (sq.speed > 5 || routing ? 1.5 : 0.7);
      const jy = Math.cos(B.t * 1.7 + s.phase * 1.3) * 0.8;
      const k = clamp(dt * (sq.speed > 5 || routing ? 9 : 4.5), 0, 1);
      s.x += (tx + jx - s.x) * k; s.y += (ty + jy - s.y) * k;
      if (sq.speed > 5 || routing) s.walk += dt * (routing ? 16 : (sq.type === 'C' ? 14 : 10));
      if (s.atk > 0) s.atk = Math.max(0, s.atk - dt * 2.8);
      s.moving = sq.speed > 5 || routing ? 1 : 0;
    });
  }
  function advance(now, dt) {
    // deterministic dt=1/60 for idle/over
  }

  // ------------------------------------------------------------
  // helpers counts
  // ------------------------------------------------------------
  function allyMen() { return B.squads.reduce((a, s) => a + (s.side === 'ally' && !s.routed ? s.men : 0), 0); }
  function enemyMen() { return B.squads.reduce((a, s) => a + (s.side === 'enemy' && !s.routed ? s.men : 0), 0); }
  function aliveCount(side) { return B.squads.filter((s) => s.side === side && !s.routed).length; }
  function totalMen(side) { return B.squads.reduce((a, s) => a + (s.side === side ? s.maxMen : 0), 0); }
  function avgMorale(side) {
    const arr = B.squads.filter((s) => s.side === side && !s.routed);
    if (!arr.length) return 0;
    return arr.reduce((a, s) => a + s.morale, 0) / arr.length;
  }

  // ------------------------------------------------------------
  // commands (also used by tests)
  // ------------------------------------------------------------
  function selectSquad(id) { const s = B.byId[id]; if (!s || s.side !== 'ally' || s.routed) return; B.selected = id; refreshCards(); }
  function setFormation(fm) {
    if (B.phase !== 'fight') return false;
    if (fm === 'volley') {
      // v1.8: 일시정지 중에는 일제사격을 발동하지 않는다 — 쿨다운도 시작되지 않는다
      if (B.paused) { pushLog('일시정지 중에는 명령할 수 없다 — ▶ 재개 후 사용하라', 'bad'); return false; }
      // v1.6: 일제사격은 쿨다운 스킬 — 연타로 매 클릭 즉시 일제사격이 터지던 버그 수정
      if ((B.volleyCd || 0) > 0) {
        pushLog(`일제사격 재사용 대기 ${Math.ceil(B.volleyCd)}초`, 'bad');
        ST_AUDIO.sfx('fail', 0.5);
        return false;
      }
      const sel = B.byId[B.selected];
      const archers = (sel && sel.type === 'A' && !sel.routed) ? [sel] : B.squads.filter((s) => s.side === 'ally' && s.type === 'A' && !s.routed);
      if (!archers.length) { pushLog('궁병 부대가 없다', 'bad'); return false; }
      // 먼저 사거리 안에 적이 있는 궁병을 추린다 — 사거리 밖에서 허공에 스킬을 낭비하지 않는다
      const ready = [];
      archers.forEach((s) => {
        let best = null, bd = 1e9;
        for (const o of B.squads) {
          if (o.side === s.side || o.routed) continue;
          const dd = Math.hypot(o.x - s.x, o.y - s.y);
          if (dd < bd) { bd = dd; best = o; }
        }
        if (best && bd <= RANGE.A * VOLLEY_RANGE_MULT) ready.push({ s, target: best });
      });
      if (!ready.length) {
        pushLog('일제사격 — 사거리(250) 안에 적이 없다', 'bad');
        ST_AUDIO.sfx('fail', 0.5);
        return false;
      }
      ready.forEach(({ s, target }) => {
        applyFormation(s, 'volley', true); s.volleyStanceT = VOLLEY_STANCE_T;
        fireVolley(s, target, VOLLEY_SKILL_DMG, true); s.volleyTimer = VOLLEY_CADENCE;
        // v1.13: 수동 일제사격 연출 — 부대 위 팝업·링·피해 표기
        spawnRing(s.x, s.y, 86, '#ffe27a');
        for (let i = 0; i < 8; i++) spawnSpark(s.x + (B.rnd() - 0.5) * 50, s.y - 20 + (B.rnd() - 0.5) * 30, 1, '#ffd98a');
        addFloat(s.x, s.y - 60, `🏹 일제사격! ×${VOLLEY_SKILL_DMG}`, 'gold');
        addFloat(target.x, target.y - 42, '화살 세례! 사기↓', 'bad', true);
      });
      B.volleyCd = VOLLEY_SKILL_CD;
      B.manual.uses.volley++; B.manual.total++;
      pushLog(`🏹 궁병대 일제사격! (피해 ×${VOLLEY_SKILL_DMG} · 재사용 ${VOLLEY_SKILL_CD}초)`, 'good');
      ST_AUDIO.sfx('arrow', 0.9);
      ST_AUDIO.sfx('drum', 0.8);
      refreshCards(); updateHUD();
      return true;
    } else {
      const sel = B.byId[B.selected];
      if (sel && !sel.routed) { applyFormation(sel, fm); }
      else { // no selection → all ally squads
        for (const s of B.squads) if (s.side === 'ally' && !s.routed) applyFormation(s, fm, true);
        pushLog(`아군 전군 — ${FM_NAME[fm]}`, 'good');
      }
    }
    ST_AUDIO.sfx('drum', 0.8);
    refreshCards();
    return true;
  }
  // v1.13: 수동 전술 — 돌격(선택 부대 → 적 지정). 직접 지정할 때만 발동하고 자동 지휘는 쓰지 않는다
  //   전군 공용 재사용 대기(BAL.DASH_CD)가 돌아오면 지정하는 순간 돌격 분사 피해 + 대상 사기 타격 + 넉백 연출이 터진다
  function issueAttackOrder(sel, tgt) {
    if (!sel || !tgt || sel.routed || tgt.routed || tgt.side === sel.side) return false;
    sel.order = { type: 'attack', targetId: tgt.id }; sel.targetId = tgt.id;
    spawnRing(tgt.x, tgt.y, 34, '#ff9c86');
    if (sel.side === 'ally' && (B.dashCd || 0) <= 0 && B.phase === 'fight' && !B.paused) doManualDash(sel, tgt);
    else { pushLog(`${sel.name} → ${tgt.name} 돌격!`, 'good'); ST_AUDIO.sfx('horn', 0.6); }
    return true;
  }
  function doManualDash(sel, tgt) {
    B.dashCd = BAL.DASH_CD;
    const cMult = COUNTER[sel.type][tgt.type];
    const fm = sel.formation === 'bongsi' ? 1.25 : 1.0;
    const insp = sel.inspireT > 0 ? BAL.INSPIRE_ATK : 1;
    const bonus = (sel.type === 'C' ? 1.0 : 0.62) * fm * cMult * (1 + (sel.chargeBonus || 0));
    const dmg = (BAL.DASH_BASE + sel.men * BAL.DASH_K) * bonus * insp * forceMul(sel.side) * (0.8 + (sel.officer.wuli / 100) * 0.5);
    const applied = damageSquad(tgt, dmg, sel, { charge: true });
    B.manual.uses.dash++; B.manual.total++; B.manual.dmg += applied;
    tgt.morale = Math.max(0, tgt.morale - BAL.DASH_MORALE);
    tgt.lastHurt = B.t; tgt.hitFlash = 0.35;
    const a = Math.atan2(tgt.y - sel.y, tgt.x - sel.x);
    tgt.x = clamp(tgt.x + Math.cos(a) * 22, 44, W - 44); tgt.y = clamp(tgt.y + Math.sin(a) * 22, 46, H - 46);
    for (let i = 0; i < 16; i++) spawnDust(tgt.x + (B.rnd() - 0.5) * 74, tgt.y + (B.rnd() - 0.5) * 46, 1, '#cdb98d');
    spawnSpark(tgt.x, tgt.y, 12, '#ffd27a');
    spawnRing(tgt.x, tgt.y, 78, '#ffe6a8'); spawnRing(tgt.x, tgt.y, 46, '#ff9c86');
    addFloat(tgt.x, tgt.y - 52, `⚡돌격! -${Math.round(applied)}`, 'gold');
    addFloat(sel.x, sel.y - 58, `${sel.name} 돌격!`, 'gold', true);
    B.shake = Math.max(B.shake, 9);
    ST_AUDIO.sfx('horse'); ST_AUDIO.sfx('clash', 0.8);
    pushLog(`⚡ ${sel.name}의 돌격! ${josa(tgt.name, 'i')} 밀렸다 — 피해 ${Math.round(applied)} · 사기 -${BAL.DASH_MORALE}`, 'good');
    if (tgt.morale <= 0) routSquad(tgt);
    refreshCards(); updateHUD();
  }
  function orderAttack(id) {
    if (B.phase !== 'fight' || !B.selected) return false;
    const sel = B.byId[B.selected], tgt = B.byId[id];
    if (!sel || !tgt || sel.routed || tgt.routed || tgt.side === 'ally') return false;
    issueAttackOrder(sel, tgt);
    return true;
  }
  // v1.13: 수동 전술 화계 — 가장 가까운 적 부대에 불을 질러 주 대상·반경 140px 내 적 부대를 연소시킨다
  function useFire() {
    if (B.phase !== 'fight' || B.paused) return false;
    if (B.fireCd > 0) { pushLog(`화계 재사용 대기 ${Math.ceil(B.fireCd)}초`, 'bad'); ST_AUDIO.sfx('fail', 0.5); return false; }
    const allies = B.squads.filter((s) => s.side === 'ally' && !s.routed);
    if (!allies.length) return false;
    const sel = B.selected ? B.byId[B.selected] : null;
    const src = (sel && !sel.routed) ? [sel] : allies;
    let target = null, bd = 1e9;
    for (const o of B.squads) {
      if (o.side !== 'enemy' || o.routed) continue;
      for (const a of src) { const d = Math.hypot(o.x - a.x, o.y - a.y); if (d < bd) { bd = d; target = o; } }
    }
    if (!target || bd > BAL.FIRE_RANGE) { pushLog(`화계 — 사거리(${BAL.FIRE_RANGE}) 안에 적이 없다`, 'bad'); ST_AUDIO.sfx('fail', 0.5); return false; }
    const hitList = B.squads.filter((o) => o.side === 'enemy' && !o.routed && Math.hypot(o.x - target.x, o.y - target.y) <= 140);
    hitList.forEach((o) => {
      const main = o === target;
      o.burnT = BAL.FIRE_BURN_T; o.burnTickT = 0.55;
      o.burnDmg = Math.round(((main ? BAL.FIRE_BASE : BAL.FIRE_BASE * 0.5) + o.maxMen * (main ? BAL.FIRE_K : BAL.FIRE_K * 0.5)) * forceMul('ally'));
      o.burnOwner = src[0];
      o.morale = Math.max(0, o.morale - (main ? 8 : 4)); o.lastHurt = B.t;
      spawnRing(o.x, o.y, main ? 84 : 56, '#ff9c3a');
      for (let i = 0; i < (main ? 18 : 9); i++) spawnSpark(o.x + (B.rnd() - 0.5) * 64, o.y + (B.rnd() - 0.5) * 42, 1, i % 2 ? '#ff8a2a' : '#ffd05a');
      addFloat(o.x, o.y - 54, main ? '🔥 화계! 불길이 번진다' : '🔥 연소!', 'gold', !main);
      if (o.morale <= 0) routSquad(o);
    });
    B.fireCd = BAL.FIRE_CD; B.shake = Math.max(B.shake, 9); B.manual.uses.fire++; B.manual.total++;
    ST_AUDIO.sfx('thunder', 0.6); ST_AUDIO.sfx('arrow', 0.5);
    pushLog(`🔥 화계! 아군이 ${target.name} 부대에 불을 질렀다 — 적 ${hitList.length}부대 연소`, 'good');
    refreshCards(); updateHUD();
    return true;
  }
  // v1.13: 수동 전술 고무 — 아군 전군 사기 +18, 6초간 공격 +15% · 받는 피해 -12%
  function useInspire() {
    if (B.phase !== 'fight' || B.paused) return false;
    if (B.inspireCd > 0) { pushLog(`고무 재사용 대기 ${Math.ceil(B.inspireCd)}초`, 'bad'); ST_AUDIO.sfx('fail', 0.5); return false; }
    const allies = B.squads.filter((s) => s.side === 'ally' && !s.routed);
    if (!allies.length) return false;
    allies.forEach((s) => {
      const before = s.morale;
      s.morale = Math.min(s.maxMorale, s.morale + BAL.INSPIRE_MORALE);
      s.inspireT = BAL.INSPIRE_T; s.lastHurt = Math.min(s.lastHurt, B.t - 0.01);
      spawnRing(s.x, s.y, 96, '#ffe27a'); spawnRing(s.x, s.y, 60, '#ffd05a');
      const gain = Math.round(s.morale - before);
      addFloat(s.x, s.y - 64, gain > 0 ? `📯 고무! 사기 +${gain}` : '📯 고무! 사기 충만', 'gold');
    });
    B.inspireCd = BAL.INSPIRE_CD; B.manual.uses.inspire++; B.manual.total++;
    B.shake = Math.max(B.shake, 5);
    ST_AUDIO.sfx('horn', 0.8); ST_AUDIO.sfx('drum2', 0.7); ST_AUDIO.sfx('shout', 0.5);
    pushLog(`📯 고무! 아군 전군 사기 +${BAL.INSPIRE_MORALE} · ${BAL.INSPIRE_T}초 공격 +${Math.round((BAL.INSPIRE_ATK - 1) * 100)}% · 받는 피해 -${Math.round((1 - BAL.INSPIRE_DEF) * 100)}%`, 'good');
    refreshCards(); updateHUD();
    return true;
  }
  function orderMove(x, y) {
    if (B.phase !== 'fight' || !B.selected) return false;
    const sel = B.byId[B.selected]; if (!sel || sel.routed) return false;
    sel.order = { type: 'move', x: clamp(x, 30, W - 30), y: clamp(y, 30, H - 30) };
    spawnRing(x, y, 20, '#ffe6a8');
    return true;
  }
  // v1.9: 배속 1× → 2× → 4× 순환 (기본 2× · 최고 4×)
  function nextSpeed(cur) { const i = SPEED_STEPS.indexOf(cur); return SPEED_STEPS[(i < 0 ? 0 : i + 1) % SPEED_STEPS.length]; }
  function setSpeed(v) {
    B.speed = (v != null && SPEED_STEPS.includes(v)) ? v : nextSpeed(B.speed);
    updateTopButtons(); return B.speed;
  }
  function togglePause() { B.paused = !B.paused; updateTopButtons(); updateHUD(); return B.paused; }
  function toggleAuto() { B.auto = !B.auto; if (B.auto) for (const s of B.squads) if (s.side === 'ally' && !s.routed) s.order = { type: 'auto' }; updateTopButtons(); return B.auto; }
  function updateTopButtons() {
    const sp = document.getElementById('b-speed');
    if (sp) { sp.textContent = B.speed + '×'; sp.classList.toggle('on', B.speed > 1); sp.title = `배속 ${B.speed}× — 누르면 ${nextSpeed(B.speed)}×`; }
    const pa = document.getElementById('b-pause'); if (pa) { pa.textContent = B.paused ? '▶' : '⏸'; pa.classList.toggle('on', B.paused); }
    const au = document.getElementById('b-auto'); if (au) au.classList.toggle('on', B.auto);
    const sk = document.getElementById('b-skip');
    if (sk) { const can = !B.ended && (B.phase === 'fight' || B.phase === 'intro'); sk.disabled = !can; sk.classList.toggle('off', !can); }
  }
  // v1.9: 결과 바로 보기(스킵) — 현재 전장 상태에서 남은 전투를 즉시 시뮬레이션해 결과를 확정한다
  //   · 1/60초 고정 스텝(0.033)으로 B.timeLeft가 0이 되거나 한쪽이 궤멸·패주할 때까지 진행 → 실제 전투와 같은 규칙·같은 결과
  //   · 자동 지휘(🤖 자동) 중이면 그대로, 수동 명령 중이면 현재 명령을 유지한 채 끝까지 진행
  function skipToEnd() {
    if (B.ended) return false;
    if (B.phase === 'intro') B.phase = 'fight';
    if (B.phase !== 'fight') return false;
    const dt = 0.033;
    const maxSteps = Math.ceil((Math.max(0, B.timeLeft) + 2) / dt) + 120;
    let n = 0;
    B.ff = true;
    if (window.ST_AUDIO && ST_AUDIO.holdSfx) ST_AUDIO.holdSfx(true);
    try {
      while (!B.ended && B.phase === 'fight' && n < maxSteps) { stepSim(dt); n++; }
      if (!B.ended) endBattle(allyMen() >= enemyMen() ? 'ally' : 'enemy', '시간 종료');
    } finally {
      B.ff = false;
      if (window.ST_AUDIO && ST_AUDIO.holdSfx) ST_AUDIO.holdSfx(false);
    }
    flushLog(); updateHUD(); updateTopButtons();
    if (B.lastRes && window.ST_AUDIO) ST_AUDIO.sfx(B.lastRes.winner === 'ally' ? 'victory' : 'fail', 0.85);
    return true;
  }
  // v1.3: 일기토 조건 — 무명 수비 부대도 "수비대"를 적 지휘관(수장)으로 세우므로 일기토 가능.
  //   가능/불가 이유를 버튼 옆(#b-duel-reason)에 짧게 표시한다.
  function duelTargetOf(sel) {
    let best = null, bd = 1e9;
    for (const s of B.squads) {
      if (s.side !== 'enemy' || s.routed) continue;
      const named = s.officer && !/^gen_/.test(String(s.officer.id));
      if (!(s.isCommander || named)) continue;
      let d = Math.hypot(s.x - sel.x, s.y - sel.y);
      if (s.isCommander) d -= 70;      // 적 지휘관(수장) 우선
      if (d < bd) { bd = d; best = s; }
    }
    return best;
  }
  function duelStatus() {
    if (B.phase === 'duel') return { ok: false, reason: '일기토 진행 중…', sel: null, target: null };
    if (B.phase !== 'fight') return { ok: false, reason: '', sel: null, target: null };
    const sel = B.selected ? B.byId[B.selected] : null;
    if (!sel) return { ok: false, reason: '부대를 먼저 선택하시오', sel: null, target: null };
    if (sel.routed) return { ok: false, reason: '선택한 부대가 패주함', sel, target: null };
    if (sel.type === 'A') return { ok: false, reason: '궁병 부대는 일기토 불가', sel, target: null };
    const cmd = duelTargetOf(sel);
    if (!cmd) return { ok: false, reason: '적장·수장 부대 없음', sel, target: null };
    const dist = Math.round(Math.hypot(cmd.x - sel.x, cmd.y - sel.y));
    if (B.duelCd > 0) return { ok: false, reason: `재사용 대기 ${Math.ceil(B.duelCd)}초`, sel, target: cmd };
    if (dist > DUEL_RANGE) return { ok: false, reason: `적장 ${josa(cmd.officer.name, 'wa')} 거리 ${dist} — ${DUEL_RANGE} 이내면 가능`, sel, target: cmd };
    return { ok: true, reason: `${sel.name} vs 적장 ${cmd.officer.name}`, sel, target: cmd };
  }
  function duelReady() {
    const st = duelStatus();
    return st.ok ? { sel: st.sel, cmd: st.target } : null;
  }
  function tryDuel() {
    const r = duelReady(); if (!r) return false;
    const { sel, cmd } = r;
    B.phase = 'duel'; B.duelCd = 24;
    B.manual.uses.duel++; B.manual.total++;
    // compute outcome
    const bonusL = (sel.bond ? 8 : 0) + (sel.weaponAtk || 0) * 0.5 + (sel.officer.level || 1) * 2;
    const bonusR = (cmd.weaponAtk || 0) * 0.5;
    const scoreL = sel.officer.wuli + sel.officer.zhili * 0.15 + bonusL + B.rnd() * 12;
    const scoreR = cmd.officer.wuli + cmd.officer.zhili * 0.15 + bonusR + B.rnd() * 10;
    const win = scoreL >= scoreR;
    runDuelCutscene(sel.officer, cmd.officer, win, () => {
      if (B.ended) return;
      if (win) {
        const duelCut = Math.round(cmd.men * 0.42);
        cmd.men = Math.max(1, cmd.men * 0.58);
        B.manual.dmg += duelCut;
        cmd.morale = Math.max(0, cmd.morale - 42);
        for (const o of B.squads) if (o.side === 'enemy' && !o.routed) { o.morale = Math.max(0, o.morale - 22); }
        sel.morale = Math.min(100, sel.morale + 18);
        for (const o of B.squads) if (o.side === 'ally' && !o.routed) o.morale = Math.min(100, o.morale + 6);
        spawnRing(cmd.x, cmd.y, 76, '#ffe6a8'); spawnRing(cmd.x, cmd.y, 124, '#ff9c6a');
        addFloat(cmd.x, cmd.y - 46, '일기토 승리! 적군 사기 -22', 'gold');
        B.shake = 12;
        pushLog(`일기토! ${sel.name}, ${josa(cmd.officer.name, 'eul')} 꺾다! 적군 사기 폭락!`, 'good');
        if (cmd.morale <= 0) routSquad(cmd);
        // cascade rout checks
        for (const o of B.squads) if (o.side === 'enemy' && !o.routed && o.morale <= 0) routSquad(o);
      } else {
        sel.men = Math.max(1, sel.men * 0.65);
        sel.morale = Math.max(0, sel.morale - 32);
        for (const o of B.squads) if (o.side === 'ally' && !o.routed) o.morale = Math.max(0, o.morale - 10);
        addFloat(sel.x, sel.y - 46, '일기토 패배...', 'bad');
        B.shake = 10;
        pushLog(`일기토! ${sel.name}, ${cmd.officer.name}에게 밀렸다...`, 'bad');
        if (sel.morale <= 0) routSquad(sel);
        for (const o of B.squads) if (o.side === 'ally' && !o.routed && o.morale <= 0) routSquad(o);
      }
      if (!B.ended) B.phase = 'fight';
    });
    return true;
  }

  // ------------------------------------------------------------
  // duel cutscene (DOM)
  // ------------------------------------------------------------
  function runDuelCutscene(oL, oR, win, done) {
    const layer = document.getElementById('duel-layer');
    document.getElementById('duel-portrait-l').innerHTML = D.portraitHTML(oL.portrait, '', oL.name);
    document.getElementById('duel-portrait-r').innerHTML = D.portraitHTML(oR.portrait, '', oR.name);
    document.getElementById('duel-name-l').textContent = oL.name;
    document.getElementById('duel-sub-l').textContent = oL.title || '';
    document.getElementById('duel-name-r').textContent = oR.name;
    document.getElementById('duel-sub-r').textContent = oR.title || '';
    const hpL = document.getElementById('duel-hp-l'), hpR = document.getElementById('duel-hp-r');
    hpL.style.width = '100%'; hpR.style.width = '100%';
    const clash = document.getElementById('duel-clash'), res = document.getElementById('duel-result');
    clash.className = 'duel-clash'; res.className = 'duel-result'; res.textContent = '';
    layer.classList.remove('show', 'in', 'flash', 'shake'); void layer.offsetWidth;
    layer.classList.add('show');
    requestAnimationFrame(() => layer.classList.add('in'));
    ST_AUDIO.playBgm('duel', { fade: 0.25 });
    ST_AUDIO.sfx('gong', 0.9);
    const words = win ? ['쾅!', '철컥!', '번쩍!', '천하무쌍!'] : ['쾅!', '철컥!', '번쩍!', '버티지 못했다!'];
    const hpSeqL = win ? [80, 64, 50, 26] : [78, 52, 26, 0];
    const hpSeqR = win ? [72, 46, 20, 0] : [84, 68, 52, 22];
    const timers = [];
    const add = (ms, fn) => timers.push(setTimeout(() => { if (layer.classList.contains('show')) fn(); }, ms));
    for (let i = 0; i < 4; i++) {
      add(760 + i * 640, () => {
        clash.textContent = words[i];
        clash.classList.remove('pop'); void clash.offsetWidth; clash.classList.add('pop');
        hpL.style.width = hpSeqL[i] + '%'; hpR.style.width = hpSeqR[i] + '%';
        layer.classList.remove('flash', 'shake'); void layer.offsetWidth;
        layer.classList.add(i === 3 ? 'flash' : 'shake');
        ST_AUDIO.sfx(i === 3 ? 'gong' : 'clash', 1);
        ST_AUDIO.sfx(i === 3 ? 'thunder' : 'clash', 0.7);
      });
    }
    add(3320, () => {
      res.textContent = win ? '승 리!' : '패 배...';
      res.classList.add('show', win ? 'win' : 'lose');
      ST_AUDIO.sfx(win ? 'victory' : 'fail', 1);
    });
    add(4780, () => {
      layer.classList.remove('show', 'in', 'flash', 'shake');
      timers.forEach(clearTimeout);
      ST_AUDIO.playBgm('battle', { fade: 0.6 });
      done();
    });
    B.duelTimers = timers;
  }

  // ------------------------------------------------------------
  // end
  // ------------------------------------------------------------
  function endBattle(winner, reason) {
    if (B.ended) return;
    // v1.3: 승패 확정 즉시 완전 동결 — 루프/타이머/피해 계산/일기토 컷신 모두 멈춘다
    B.ended = true; B.phase = 'over'; B.paused = true;
    if (B.duelTimers) { try { B.duelTimers.forEach(clearTimeout); } catch (e) {} B.duelTimers = null; }
    const dl = document.getElementById('duel-layer'); if (dl) dl.classList.remove('show', 'in', 'flash', 'shake');
    const ally = B.squads.filter((s) => s.side === 'ally');
    const enemy = B.squads.filter((s) => s.side === 'enemy');
    const aCom = Math.round(totalMen('ally')), eCom = Math.round(totalMen('enemy'));
    const eField = Math.round(enemyMen());
    // v1.10: 승리 후 경상자·패주병 일부 복귀 — 승리한 아군(플레이어)에 한해. 패주 부대도 복귀 인원이 있으면 거점으로 돌아온다
    // v1.11: 전장 생존 + 경상 복귀 + 패주 재집결 = 최종 잔존 산술이 정확히 맞도록 모두 정수 기준으로 계산
    const rec = recoveryShares(ally);
    if (winner === 'ally') ally.forEach((s, i) => { s.men = Math.min(s.maxMen, rec.keep[i] || 0); });
    const aField = rec.fieldLeft;
    const recovered = winner === 'ally' ? rec.total : 0;
    const aLeft = winner === 'ally' ? (aField + recovered) : aField, eLeft = eField;
    const res = {
      winner, reason,
      allyCommitted: aCom, enemyCommitted: eCom,
      allyMenLeft: aLeft, enemyMenLeft: eLeft,
      allyFieldLeft: aField, allyRecovered: recovered,
      allyRecoveredWounded: winner === 'ally' ? rec.wounded : 0, allyRecoveredFled: winner === 'ally' ? rec.fled : 0,
      allyLost: Math.max(0, aCom - aLeft), enemyLost: Math.max(0, eCom - eLeft),
      allyRoutedMen: Math.round(ally.filter((s) => s.routed && !s.eliminated).reduce((a, s) => a + s.men, 0)),
      enemyRoutedMen: Math.round(enemy.filter((s) => s.routed && !s.eliminated).reduce((a, s) => a + s.men, 0)),
      allyUnits: ally.map((s, i) => ({ id: s.officer.id, name: s.name, men: Math.max(0, Math.round(s.men)), maxMen: s.maxMen, routed: s.routed, eliminated: !!s.eliminated, killed: Math.round(s.killed),
        recovered: winner === 'ally' ? (rec.shares[i] || 0) : 0, recoveredWounded: winner === 'ally' ? (rec.sharesW[i] || 0) : 0, recoveredFled: winner === 'ally' ? (rec.sharesF[i] || 0) : 0 })),
      enemyUnits: enemy.map((s) => ({ id: s.officer.id, name: s.name, men: Math.max(0, Math.round(s.men)), maxMen: s.maxMen, routed: s.routed, isCommander: s.isCommander, killed: Math.round(s.killed) })),
      duration: Math.round((B.cfg.timeLimit || 100) - Math.max(0, B.timeLeft)),
      mode: B.mode,
      wallBroken: B.wall ? !!B.wall.broken : null,
      wallHpLeft: B.wall ? Math.max(0, Math.round(B.wall.hp)) : null,
      wall: B.wall ? { lv: B.wall.lv, maxHp: B.wall.maxHp, hp: Math.max(0, Math.round(B.wall.hp)), broken: !!B.wall.broken, dmgTaken: Math.round(B.wall.dmgTaken), hits: B.stats.wallHits, arrows: B.stats.wallArrows } : null,
      // v1.13: 수동 전술 요약 — 발동 횟수·전술별 횟수·추정 피해 절감(직접 타격 + 고무 피해 감소)
      manualUses: B.manual.total,
      manualBreakdown: Object.assign({}, B.manual.uses),
      manualDmg: Math.round(B.manual.dmg), manualMitigated: Math.round(B.manual.mitigated),
      manualSaved: Math.max(0, Math.round(B.manual.dmg + B.manual.mitigated))
    };
    // 동결 스냅샷: 결과 모달이 떠 있는 동안 HUD·상태가 이 값에서 절대 변하지 않는다
    B.freeze = { allyMen: aLeft, enemyMen: eLeft, t: B.t, timeLeft: B.timeLeft, squads: B.squads.map((s) => ({ id: s.id, men: Math.round(s.men), morale: Math.round(s.morale), routed: s.routed })), wall: B.wall ? { hp: Math.max(0, Math.round(B.wall.hp)), maxHp: B.wall.maxHp, lv: B.wall.lv, broken: !!B.wall.broken } : null };
    B.lastRes = res;
    if (winner === 'ally') { ST_AUDIO.playBgm('victory', { fade: 0.5 }); ST_AUDIO.sfx('victory'); ST_AUDIO.sfx('drum2'); }
    pushLog(winner === 'ally' ? `승리! ${reason}` : `패배... ${reason}`, winner === 'ally' ? 'good' : 'bad');
    updateHUD();
    setTimeout(() => { if (typeof B.onEnd === 'function') B.onEnd(res); }, 1100);
  }

  // ------------------------------------------------------------
  // ambient fx
  // ------------------------------------------------------------
  function spawnSpark(x, y, n, color) {
    for (let i = 0; i < n; i++) {
      const a = B.rnd() * 6.283, v = 30 + B.rnd() * 90;
      B.particles.push({ type: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 20, life: 0.25 + B.rnd() * 0.25, max: 0.5, color: color || '#ffe8b0' });
    }
    if (B.particles.length > 320) B.particles.splice(0, B.particles.length - 320);
  }
  function spawnDust(x, y, n, color) {
    for (let i = 0; i < n; i++) {
      B.particles.push({ type: 'dust', x: x + (B.rnd() - 0.5) * 20, y: y + (B.rnd() - 0.5) * 12, vx: (B.rnd() - 0.5) * 30, vy: -12 - B.rnd() * 26, life: 0.5 + B.rnd() * 0.5, max: 1.0, r: 6 + B.rnd() * 9, color: color || '#c9b58a' });
    }
    if (B.particles.length > 320) B.particles.splice(0, B.particles.length - 320);
  }
  function spawnRing(x, y, r, color) { B.rings.push({ x, y, r0: r * 0.3, r1: r, t: 0, life: 0.6, color: color || '#ffe6a8' }); if (B.rings.length > 80) B.rings.shift(); }
  function addFloat(x, y, text, kind, small) { const last = B.floats[B.floats.length - 1]; if (last && last.text === text && last.t < 0.28) return; B.floats.push({ x, y, text, kind, small: !!small, t: 0 }); if (B.floats.length > 40) B.floats.shift(); }
  function updateAmbient(dt) {
    if (B.wall) { if (B.wall.hitFlash > 0) B.wall.hitFlash = Math.max(0, B.wall.hitFlash - dt); if (B.wall.broken) B.wall.breakT += dt; }
    B.shake = Math.max(0, B.shake - dt * 26);
    B.sfxT = Math.max(0, B.sfxT - dt);
    for (let i = B.particles.length - 1; i >= 0; i--) {
      const p = B.particles[i]; p.life -= dt; if (p.life <= 0) { B.particles.splice(i, 1); continue; }
      p.x += (p.vx || 0) * dt; p.y += (p.vy || 0) * dt; if (p.type === 'spark') p.vy += 120 * dt; if (p.type === 'dust') p.vy -= 8 * dt;
    }
    for (let i = B.rings.length - 1; i >= 0; i--) { B.rings[i].t += dt; if (B.rings[i].t >= B.rings[i].life) B.rings.splice(i, 1); }
    for (let i = B.floats.length - 1; i >= 0; i--) { B.floats[i].t += dt; if (B.floats[i].t > 1.6) B.floats.splice(i, 1); }
    if (B.motes) for (const m of B.motes) { m.x += m.vx * dt; m.y += m.vy * dt; if (m.x > W + 10) m.x = -10; if (m.y < -10) m.y = H + 10; }
  }

  // ------------------------------------------------------------
  // HUD / cards / log
  // ------------------------------------------------------------
  function buildCards() {
    const wrap = document.getElementById('b-cards'); if (!wrap) return;
    wrap.innerHTML = ''; B.cardRefs = {};
    B.squads.filter((s) => s.side === 'ally').forEach((sq) => {
      const t = TYPES[sq.type];
      const el = document.createElement('div');
      el.className = 'b-card'; el.dataset.id = sq.id;
      el.innerHTML = `<div class="pt">${D.portraitHTML(sq.officer.portrait, '', sq.name)}</div>` +
        `<div class="bc-main"><div class="bc-name">${sq.name} <small>${t.name}</small></div>` +
        `<div class="bc-men"><span class="bc-mor"><em>사기 </em>100</span><span class="bc-count">0</span></div>` +
        `<div class="bc-morale"><i style="width:100%"></i></div></div>` +
        `<span class="bc-fm">${FM_NAME[sq.formation]}</span>${sq.bond ? '<span class="bc-flag">의형제</span>' : ''}`;
      el.addEventListener('click', () => { selectSquad(sq.id); ST_AUDIO.sfx('click', 0.6); });
      wrap.appendChild(el);
      B.cardRefs[sq.id] = { el, mor: el.querySelector('.bc-mor'), count: el.querySelector('.bc-count'), bar: el.querySelector('.bc-morale'), barI: el.querySelector('.bc-morale i'), fm: el.querySelector('.bc-fm') };
    });
  }
  function refreshCards() {
    Object.keys(B.cardRefs).forEach((id) => {
      const r = B.cardRefs[id], sq = B.byId[id];
      r.el.classList.toggle('sel', B.selected === id);
      r.el.classList.toggle('rout', sq.routed);
      r.el.classList.toggle('dead', sq.eliminated);
      r.fm.textContent = FM_NAME[sq.formation];
    });
  }
  function updateHUD() {
    if (!B.cfg) return;
    // v1.3: 전투 종료 후에는 동결 스냅샷 값만 사용 — 결과 모달 뒤 수치가 변하지 않는다
    const frz = B.ended && B.freeze ? B.freeze : null;
    const am = frz ? frz.allyMen : Math.round(allyMen()), em = frz ? frz.enemyMen : Math.round(enemyMen());
    const aT = totalMen('ally') || 1, eT = totalMen('enemy') || 1;
    setText('b-ally-men', am.toLocaleString()); setText('b-enemy-men', em.toLocaleString());
    const ab = document.getElementById('b-ally-bar'), eb = document.getElementById('b-enemy-bar');
    if (ab) ab.style.width = Math.max(0, am / aT * 100).toFixed(1) + '%';
    if (eb) eb.style.width = Math.max(0, em / eT * 100).toFixed(1) + '%';
    const tl = Math.max(0, frz ? frz.timeLeft : B.timeLeft); setText('b-timer', String(Math.floor(tl / 60)).padStart(2, '0') + ':' + String(Math.floor(tl % 60)).padStart(2, '0'));
    // v1.5: 방어 성벽 HP 바
    const wEl = document.getElementById('b-wall');
    if (wEl) {
      if (B.wall) {
        wEl.hidden = false;
        const w = (frz && frz.wall) ? frz.wall : { hp: B.wall.hp, maxHp: B.wall.maxHp, lv: B.wall.lv, broken: !!B.wall.broken };
        setText('b-wall-lv', 'Lv.' + w.lv);
        setText('b-wall-hp', w.broken ? '붕괴' : `${fmtMen(Math.max(0, w.hp))} / ${fmtMen(w.maxHp)}`);
        const bar = document.getElementById('b-wall-bar'); if (bar) bar.style.width = (w.broken ? 0 : Math.max(0, Math.min(1, w.hp / w.maxHp)) * 100).toFixed(1) + '%';
        wEl.classList.toggle('broken', !!w.broken);
        wEl.classList.toggle('hit', B.wall.hitFlash > 0);
        setText('b-wall-state', w.broken ? '💥 붕괴 — 공격측 타격 가능' : '성벽 생존 — 방어측 활만 유효');
      } else wEl.hidden = true;
    }
    // cards
    B.squads.filter((s) => s.side === 'ally').forEach((sq) => {
      const r = B.cardRefs[sq.id]; if (!r) return;
      if (sq.routed) {
        // 패주한 부대의 남은 병력은 전장 이탈 — 카드 숫자도 0으로 내려 전체 합계와 맞춘다
        // v1.20: '전멸 0' 대신 '전투불능 이탈' — 결과창의 경상 복귀(↩ +N)와 이어지는 표현으로 통일
        r.count.textContent = sq.eliminated ? '이탈' : '0';
        r.mor.innerHTML = sq.eliminated ? '전투불능' : '패주·이탈';
        r.barI.style.width = '0%';
        r.bar.classList.add('low');
      } else {
        r.count.textContent = Math.max(0, Math.round(sq.men)).toLocaleString();
        r.mor.innerHTML = `<em>사기 </em>${Math.round(sq.morale)}`;
        r.barI.style.width = Math.max(0, sq.morale) + '%';
        r.bar.classList.toggle('low', sq.morale < 35);
      }
      r.el.classList.toggle('sel', B.selected === sq.id);
      r.el.classList.toggle('rout', sq.routed && !sq.eliminated);
      r.el.classList.toggle('dead', sq.eliminated);
      // v1.13: 돌격 전술 준비 표시 — 쿨다운이 돌아온 아군 부대 카드에 은은한 펄스
      r.el.classList.toggle('dash-rdy', !sq.routed && !sq.eliminated && (B.dashCd || 0) <= 0 && B.phase === 'fight' && !B.paused);
      r.el.classList.toggle('insp', sq.inspireT > 0);
      r.fm.textContent = sq.inspireT > 0 ? FM_NAME[sq.formation] + ' · 고무' : FM_NAME[sq.formation];
    });
    // command buttons
    document.querySelectorAll('.cmd-btn.fm').forEach((b) => {
      const fm = b.dataset.fm; const sel = B.byId[B.selected];
      const active = sel ? sel.formation === fm : (fm === 'volley' ? B.squads.some((s) => s.side === 'ally' && s.type === 'A' && s.formation === 'volley') : false);
      b.classList.toggle('active', !!active && !!sel);
      if (fm === 'volley') {
        const anyA = B.squads.some((s) => s.side === 'ally' && s.type === 'A' && !s.routed);
        const cd = B.volleyCd || 0;
        // v1.8: 일시정지 중에는 버튼 비활성(쿨다운 오발동 방지) · 재개하면 바로 다시 활성
        b.disabled = !anyA || cd > 0 || B.phase !== 'fight' || !!B.paused;
        b.classList.toggle('cooling', cd > 0);
        b.classList.toggle('ready', cd <= 0 && anyA && B.phase === 'fight' && !B.paused);
        b.classList.toggle('paused-lock', !!B.paused && cd <= 0);
        const txt = cd > 0 ? `일제사격 ${Math.ceil(cd)}s` : '일제사격';
        if (b.textContent !== txt) b.textContent = txt;
        b.style.setProperty('--cdp', cd > 0 ? ((cd / VOLLEY_SKILL_CD) * 100).toFixed(0) + '%' : '0%');
      } else b.disabled = false;
    });
    // v1.13: 수동 전술 버튼(화계·고무) — 재사용 대기·준비 펄스·일시정지 잠금
    const setSkillBtn = (id, cd, maxCd, label) => {
      const el = document.getElementById(id); if (!el) return;
      const readyNow = cd <= 0 && B.phase === 'fight' && !B.paused;
      el.disabled = !readyNow;
      el.classList.toggle('cooling', cd > 0);
      el.classList.toggle('ready', readyNow);
      el.classList.toggle('paused-lock', !!B.paused && cd <= 0);
      const txt = cd > 0 ? `${label} ${Math.ceil(cd)}s` : `${label}`;
      if (el.textContent !== txt) el.textContent = txt;
      el.style.setProperty('--cdp', cd > 0 ? ((cd / maxCd) * 100).toFixed(0) + '%' : '0%');
    };
    setSkillBtn('b-fire', B.fireCd || 0, BAL.FIRE_CD, '🔥 화계');
    setSkillBtn('b-inspire', B.inspireCd || 0, BAL.INSPIRE_CD, '📯 고무');
    const dbtn = document.getElementById('b-duel');
    const dwhy = document.getElementById('b-duel-reason');
    if (dbtn) {
      const st = duelStatus();
      const rdy = st.ok;
      dbtn.disabled = !rdy;
      dbtn.classList.toggle('ready', rdy);
      if (rdy) dbtn.textContent = `⚔ 일기토 — ${st.sel.name} vs ${st.target.officer.name}`;
      else if (B.phase === 'duel') dbtn.textContent = '⚔ 일기토 — 격돌 중';
      else if (B.selected && B.duelCd > 0) dbtn.textContent = `⚔ 일기토 (${Math.ceil(B.duelCd)}초)`;
      else dbtn.textContent = '⚔ 일기토';
      if (dwhy) {
        dwhy.textContent = rdy ? `가능 — ${st.reason}` : (st.reason || '');
        dwhy.classList.toggle('ok', rdy);
      }
    }
  }
  function setText(id, txt) { const el = document.getElementById(id); if (el && el.textContent !== txt) el.textContent = txt; }
  function pushLog(text, cls) {
    B.logList.push({ text, cls, t: B.t });
    if (B.logList.length > 3) B.logList.shift();
    if (!B.ff) flushLog();   // v1.9: 스킵 시뮬레이션 중에는 DOM 갱신을 미루고 종료 후 한 번에
  }
  function flushLog() {
    const el = document.getElementById('b-log'); if (!el) return;
    el.innerHTML = B.logList.slice(-3).map((l) => `<div class="${l.cls || ''}">${l.text}</div>`).join('');
  }
  function setLog(text, cls) { B.logList = [{ text, cls, t: B.t }]; flushLog(); }

  // ------------------------------------------------------------
  // render
  // ------------------------------------------------------------
  let grainPattern = null;
  // v1.2: 베이스 좌표 → 화면 변환 (세로 전장은 90° 회전 매핑으로 세로 화면을 꽉 채움)
  function applyWorldTransform(c, shx, shy) {
    const v = B.view; const k = B.dpr * v.scale;
    if (ORIENT === 'portrait') c.setTransform(0, -k, k, 0, B.dpr * v.ox + (shx || 0), B.dpr * (v.oy + W * v.scale) + (shy || 0));
    else c.setTransform(k, 0, 0, k, B.dpr * v.ox + (shx || 0), B.dpr * v.oy + (shy || 0));
  }
  function render(now, dt) {
    const c = B.ctx; if (!c) return;
    const t = now / 1000;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = '#050604'; c.fillRect(0, 0, B.canvas.width, B.canvas.height);
    if (!B.cfg) return;
    // v1.12: 화면 흔들기 오프셋은 렌더 전용 난수(Math.random) — 전투 시드 난수(B.rnd)를 소비하면
    //   실시간 전투와 ⏩ 결과(skipToEnd)·simulate()의 결과가 갈라진다(실시간 자동 지휘에서 확인됨)
    const shx = B.shake > 0 ? (Math.random() - 0.5) * B.shake : 0, shy = B.shake > 0 ? (Math.random() - 0.5) * B.shake * 0.6 : 0;
    applyWorldTransform(c, shx, shy);
    if (B.terrainCv) c.drawImage(B.terrainCv, 0, 0, W, H);
    // river shimmer
    c.save(); c.lineCap = 'round';
    for (let i = 0; i < 14; i++) {
      const y = ((i * 67 + t * 26) % H); const x = riverX(y) + Math.sin(y * 0.05 + t * 2) * 18;
      c.strokeStyle = `rgba(225,248,250,${0.16 + 0.1 * Math.sin(t * 3 + i)})`; c.lineWidth = 2;
      c.beginPath(); c.moveTo(x - 10, y); c.quadraticCurveTo(x, y - 3, x + 10, y); c.stroke();
    }
    c.restore();
    // god rays
    c.save(); c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 5; i++) {
      const a = 0.45 + Math.sin(t * 0.25 + i * 1.3) * 0.07;
      c.save(); c.translate(-40, -40); c.rotate(a + i * 0.2);
      const rg = c.createLinearGradient(0, 0, 1100, 0);
      rg.addColorStop(0, 'rgba(255,214,140,0.13)'); rg.addColorStop(1, 'rgba(255,214,140,0)');
      c.fillStyle = rg; c.beginPath(); c.moveTo(0, 0); c.lineTo(1150, -90); c.lineTo(1150, 110); c.closePath(); c.fill(); c.restore();
    }
    // dust motes
    if (B.motes) for (const m of B.motes) {
      const tw = 0.4 + 0.6 * Math.abs(Math.sin(t * 1.5 + m.ph));
      c.fillStyle = `rgba(255,220,150,${0.22 * tw})`; c.beginPath(); c.arc(m.x, m.y, m.s, 0, 6.283); c.fill();
    }
    c.restore();
    // cloud shadows
    c.save();
    for (let i = 0; i < 3; i++) {
      const cx = ((t * (16 + i * 9) + i * 520) % (W + 560)) - 280, cy = 150 + i * 190;
      const cg = c.createRadialGradient(cx, cy, 0, cx, cy, 280);
      cg.addColorStop(0, 'rgba(6,10,6,0.24)'); cg.addColorStop(1, 'rgba(6,10,6,0)');
      c.fillStyle = cg; c.save(); c.translate(cx, cy); c.scale(2.1, 0.6); c.translate(-cx, -cy); c.beginPath(); c.arc(cx, cy, 280, 0, 6.283); c.fill(); c.restore();
    }
    c.restore();
    // v1.5: 방어 성벽 (생존: 석벽 / 붕괴: 잔해)
    if (B.wall) drawWall(c, t);
    // stuck arrows
    for (const a of B.stuck) {
      const al = a.t > 4 ? Math.max(0, 1 - (a.t - 4)) : 1;
      c.save(); c.translate(a.x, a.y); c.rotate(a.a + 0.5); c.scale(1.5, 1.5); c.globalAlpha = al * 0.85;
      c.strokeStyle = '#4a3520'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(0, 12); c.lineTo(0, -10); c.stroke();
      c.fillStyle = '#cfd6dc'; c.beginPath(); c.moveTo(-2, -10); c.lineTo(0, -16); c.lineTo(2, -10); c.closePath(); c.fill();
      c.strokeStyle = '#d8d0c0'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(-2, 12); c.lineTo(0, 8); c.lineTo(2, 12); c.stroke();
      c.restore();
    }
    // selection / order markers (under soldiers)
    const sel = B.selected ? B.byId[B.selected] : null;
    if (sel && !sel.routed) {
      c.save();
      c.strokeStyle = 'rgba(255,226,150,0.95)'; c.lineWidth = 3; c.setLineDash([10, 8]); c.lineDashOffset = -t * 26;
      c.beginPath(); c.ellipse(sel.x, sel.y + 4, 88, 72, 0, 0, 6.283); c.stroke(); c.setLineDash([]);
      if (sel.order.type === 'move') {
        c.strokeStyle = 'rgba(255,226,150,0.5)'; c.lineWidth = 1.8; c.setLineDash([4, 6]);
        c.beginPath(); c.moveTo(sel.x, sel.y); c.lineTo(sel.order.x, sel.order.y); c.stroke(); c.setLineDash([]);
      } else if (sel.order.type === 'attack' && B.byId[sel.order.targetId] && !B.byId[sel.order.targetId].routed) {
        const tg = B.byId[sel.order.targetId];
        c.strokeStyle = 'rgba(255,150,120,0.55)'; c.lineWidth = 2.2; c.setLineDash([6, 6]);
        c.beginPath(); c.moveTo(sel.x, sel.y); c.lineTo(tg.x, tg.y); c.stroke(); c.setLineDash([]);
      }
      c.restore();
    }
    if (B.hoverEnemy && sel) {
      const tg = B.byId[B.hoverEnemy];
      if (tg && !tg.routed) { c.save(); c.strokeStyle = 'rgba(255,120,90,0.9)'; c.lineWidth = 2.4; c.beginPath(); c.ellipse(tg.x, tg.y + 4, 88, 72, 0, 0, 6.283); c.stroke(); c.restore(); }
    }
    // rings
    for (const r of B.rings) {
      const p = r.t / r.life; const rad = lerp(r.r0, r.r1, p);
      c.save(); c.globalAlpha = (1 - p) * 0.9; c.strokeStyle = r.color; c.lineWidth = 4 * (1 - p) + 1.5;
      c.beginPath(); c.ellipse(r.x, r.y, rad, rad * 0.68, 0, 0, 6.283); c.stroke(); c.restore();
    }
    // v1.3: 부대 발판(세력 색) — 점처럼 보이던 유닛 뭉치를 부대로 읽기 쉽게
    for (const sq of B.squads) {
      if (sq.routed) continue;
      c.save();
      c.fillStyle = sq.side === 'ally' ? 'rgba(90,210,150,0.12)' : 'rgba(240,110,80,0.12)';
      c.strokeStyle = sq === sel ? 'rgba(255,226,150,0.6)' : (sq.side === 'ally' ? 'rgba(150,240,190,0.32)' : 'rgba(255,150,120,0.32)');
      c.lineWidth = 2;
      c.beginPath(); c.ellipse(sq.x, sq.y + 2, 84, 70, 0, 0, 6.283); c.fill(); c.stroke();
      c.restore();
    }
    // dead soldiers, then alive sorted by y
    const drawList = [];
    for (const sq of B.squads) {
      for (let i = 0; i < sq.soldiers.length; i++) {
        const s = sq.soldiers[i];
        if (!s.alive) { if (s.deadT > 0 && s.deadT < 5) drawDead(c, s, sq, t); }
        else drawList.push({ s, sq, i });
      }
    }
    drawList.sort((a, b) => a.s.y - b.s.y);
    for (const d of drawList) drawSoldier(c, d.s, d.sq, d.i, t);
    // projectiles
    for (const p of B.projectiles) {
      const pr = clamp(p.t / p.dur, 0, 1);
      const x = lerp(p.x0, p.x1, pr), y = lerp(p.y0, p.y1, pr) - Math.sin(Math.PI * pr) * p.h;
      const pr2 = clamp(pr + 0.03, 0, 1);
      const x2 = lerp(p.x0, p.x1, pr2), y2 = lerp(p.y0, p.y1, pr2) - Math.sin(Math.PI * pr2) * p.h;
      const a = Math.atan2(y2 - y, x2 - x);
      c.save(); c.translate(x, y); c.rotate(a); c.scale(1.5, 1.5);
      c.strokeStyle = 'rgba(235,225,200,0.75)'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(-13, 0); c.lineTo(6, 0); c.stroke();
      c.fillStyle = '#e8edf0'; c.beginPath(); c.moveTo(6, -1.8); c.lineTo(12, 0); c.lineTo(6, 1.8); c.closePath(); c.fill();
      c.restore();
    }
    // particles
    for (const p of B.particles) {
      const a = clamp(p.life / p.max, 0, 1);
      if (p.type === 'spark') {
        c.save(); c.globalAlpha = a; c.strokeStyle = p.color; c.lineWidth = 2.4; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03); c.stroke(); c.restore();
      } else if (p.type === 'dust') {
        const rg = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * (1.6 - a * 0.6));
        rg.addColorStop(0, hexA(p.color, 0.34 * a)); rg.addColorStop(1, hexA(p.color, 0));
        c.fillStyle = rg; c.beginPath(); c.arc(p.x, p.y, p.r * (1.6 - a * 0.6), 0, 6.283); c.fill();
      }
    }
    // film grain + vignette (베이스 좌표)
    if (B.grainCv) {
      if (!grainPattern) grainPattern = c.createPattern(B.grainCv, 'repeat');
      c.save(); c.globalAlpha = 0.55; c.fillStyle = grainPattern; c.fillRect(0, 0, W, H); c.restore();
    }
    const vg = c.createRadialGradient(W / 2, H / 2, 300, W / 2, H / 2, 800);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.5)');
    c.fillStyle = vg; c.fillRect(0, 0, W, H);
    // ---- 화면 공간(css px, 회전 없음): 숫자·부대 라벨·일시정지 ----
    c.setTransform(B.dpr, 0, 0, B.dpr, 0, 0);
    for (const f of B.floats) {
      const pr = f.t / 1.6; c.save(); c.globalAlpha = pr < 0.15 ? pr / 0.15 : Math.max(0, 1 - (pr - 0.6) / 0.4);
      const sp = baseToScreen(f.x, f.y);
      c.font = `${f.small ? '800 16px' : '900 24px'} "Noto Serif KR","Noto Serif CJK KR",serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.lineWidth = 5; c.strokeStyle = 'rgba(10,8,5,0.88)'; c.strokeText(f.text, sp.x, sp.y - 30 - pr * 38);
      c.fillStyle = f.kind === 'bad' ? '#ff9c86' : '#ffe6a0'; c.fillText(f.text, sp.x, sp.y - 30 - pr * 38); c.restore();
    }
    // v1.3 squad labels — 후보 위치(위·아래·좌우·대각·원형) 탐색, 라벨끼리 겹침·유닛 가림 회피, 밀리면 축약 알약 + 지시선
    const labels = layoutSquadLabels();
    for (const L of labels) paintSquadLabel(c, L.sq, L);
    // intro white flash fade
    if (B.phase === 'intro') {
      const a = 1 - clamp((performance.now() % 500) / 420, 0, 1);
      c.fillStyle = `rgba(8,6,4,${a})`; c.fillRect(0, 0, B.view.cw, B.view.ch);
    }
    if (B.paused && B.phase === 'fight') {
      c.fillStyle = 'rgba(6,4,3,0.42)'; c.fillRect(0, 0, B.view.cw, B.view.ch);
      c.fillStyle = '#ffe6a8'; c.font = '900 40px "Noto Serif KR",serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('일시정지', B.view.cw / 2, B.view.ch / 2 - 14);
      c.font = '600 15px "Noto Sans KR",sans-serif'; c.fillStyle = '#e0d3b6';
      c.fillText('▶ 버튼을 누르면 전투가 계속됩니다', B.view.cw / 2, B.view.ch / 2 + 28);
    }
  }
  // v1.5: 방어 성벽 그리기 (베이스 좌표 — 장축 x를 가로막는 성곽, 생존/붕괴 상태)
  function drawWall(c, t) {
    const w = B.wall; if (!w) return;
    const x = w.x;
    c.save();
    if (!w.broken) {
      c.fillStyle = 'rgba(0,0,0,0.42)'; c.fillRect(x - 22, 0, 88, H);
      const g = c.createLinearGradient(x - 30, 0, x + 30, 0);
      g.addColorStop(0, '#948b79'); g.addColorStop(0.35, '#726a5c'); g.addColorStop(0.7, '#504a40'); g.addColorStop(1, '#2c2822');
      c.fillStyle = g; c.fillRect(x - 30, 0, 60, H);
      for (let yy = 0; yy < H; yy += 34) {
        c.fillStyle = '#82796a'; c.fillRect(x + 30, yy + 4, 13, 24);
        c.fillStyle = 'rgba(20,16,12,0.55)'; c.fillRect(x + 30, yy + 28, 13, 6);
      }
      c.strokeStyle = 'rgba(24,20,14,0.5)'; c.lineWidth = 1.4;
      for (let yy = 0; yy < H; yy += 26) {
        c.beginPath(); c.moveTo(x - 30, yy); c.lineTo(x + 30, yy); c.stroke();
        const off = ((yy / 26) | 0) % 2 ? 14 : 28;
        for (let xx = x - 30 + off; xx < x + 30; xx += 30) { c.beginPath(); c.moveTo(xx, yy); c.lineTo(xx, yy + 26); c.stroke(); }
      }
      c.fillStyle = 'rgba(255,236,190,0.22)'; c.fillRect(x - 30, 0, 5, H);
      [H * 0.2, H * 0.8].forEach((ty) => {
        c.fillStyle = '#5a5246'; c.fillRect(x - 42, ty - 34, 84, 68);
        c.fillStyle = '#7d7462'; c.fillRect(x - 42, ty - 34, 84, 10);
        c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(x - 42, ty + 24, 84, 10);
        c.fillStyle = '#b02f22'; c.fillRect(x - 2, ty - 66, 3, 32);
        c.fillStyle = '#e0654c'; c.beginPath(); c.moveTo(x, ty - 66); c.lineTo(x + 26 + Math.sin(t * 4) * 3, ty - 60); c.lineTo(x + 22, ty - 46); c.lineTo(x, ty - 50); c.closePath(); c.fill();
      });
      if (w.hitFlash > 0) { c.fillStyle = `rgba(255,246,220,${Math.min(0.75, w.hitFlash * 3)})`; c.fillRect(x - 30, 0, 60, H); }
    } else {
      for (let yy = 0; yy < H; yy += 44) {
        const k = (Math.sin(yy * 1.7) + 1) / 2;
        c.fillStyle = k > 0.5 ? '#5d564a' : '#4a443a';
        c.beginPath();
        c.moveTo(x - 28 + k * 26, yy + 4); c.lineTo(x - 4 + k * 40, yy + 10 + k * 10); c.lineTo(x + 18 + k * 22, yy + 32); c.lineTo(x - 16 + k * 10, yy + 38); c.closePath(); c.fill();
        c.fillStyle = 'rgba(255,236,190,0.12)'; c.fillRect(x - 26 + k * 26, yy + 6, 22, 4);
      }
      c.fillStyle = 'rgba(70,64,54,0.75)'; c.fillRect(x - 30, 0, 14, H);
      c.fillStyle = 'rgba(40,36,30,0.55)'; c.fillRect(x + 26, 0, 18, H);
      if (w.breakT < 3) { c.fillStyle = `rgba(190,180,160,${0.35 * (1 - w.breakT / 3)})`; c.fillRect(x - 80, 0, 190, H); }
    }
    c.restore();
  }
  function hexA(hex, a) { const h = hex.replace('#', ''); const n = parseInt(h, 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; }

  // v1.3: 부대 라벨 — 화면 공간에 고정 크기, 후보 위치 탐색으로 라벨 겹침·유닛 가림을 피하고
  //       밀리면 축약 알약으로 바꾸며, 멀어진 라벨은 지시선으로 부대와 연결한다.
  function uiInsets() {
    let top = 0, bot = 0;
    const t = document.getElementById('b-top'), b = document.getElementById('b-bottom');
    if (t) { const r = t.getBoundingClientRect(); if (r.height > 4) top = Math.max(0, r.bottom); }
    if (b) { const r = b.getBoundingClientRect(); if (r.height > 4) bot = Math.max(0, window.innerHeight - r.top); }
    if (!top) top = ORIENT === 'portrait' ? 86 : 44;
    if (!bot) bot = ORIENT === 'portrait' ? 132 : 76;
    return { top, bot };
  }
  // v1.4: 부대 라벨 — 모바일(390×844) 기준 콤팩트 1줄(병종 배지 + 장수명 + 병력 숫자).
  // v1.12: 유닛 스프라이트 점유영역(병사·깃발 포함 bbox)을 기준으로 그 바깥 여백에 배치하고,
  //   어둡고 또렷한 배지 + 외곽선을 넣어 유닛과 겹치지 않고 선명하게 읽히게 한다.
  function labelMetrics(cw) {
    const small = cw < 560;
    return {
      small,
      nameFont: small ? '800 11px "Noto Serif KR","Noto Serif CJK KR",serif' : '800 13px "Noto Serif KR","Noto Serif CJK KR",serif',
      troopFont: small ? '700 9px "Noto Sans KR","Noto Sans CJK KR",sans-serif' : '700 10px "Noto Sans KR","Noto Sans CJK KR",sans-serif',
      badgeFont: small ? '800 8px "Noto Sans KR","Noto Sans CJK KR",sans-serif' : '800 9.5px "Noto Sans KR","Noto Sans CJK KR",sans-serif',
      starFont: small ? '700 7px "Noto Sans KR",sans-serif' : '700 8.5px "Noto Sans KR",sans-serif',
      starW: small ? 6 : 8,
      h: small ? 21 : 24, badge: small ? 12 : 14, padL: small ? 3 : 5, gap: small ? 3 : 4, padR: small ? 5 : 6
    };
  }
  function fmtMen(n) { return Math.round(n).toLocaleString('ko-KR'); }
  // v1.12: 부대 하나의 화면 점유 bbox — 살아있는 병사들의 화면 좌표 + 스프라이트 여유(머리·깃발 위 / 발밑 아래 / 좌우 무기·몸통).
  //   세로(portrait)에서는 전장이 90° 회전되어 스프라이트의 위쪽이 화면 왼쪽을 향한다.
  function squadScreenBox(sq) {
    const v = B.view, sc = v.scale;
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, n = 0;
    for (const s of sq.soldiers) {
      if (!s.alive) continue;
      const q = baseToScreen(s.x, s.y);
      if (q.x < x0) x0 = q.x; if (q.x > x1) x1 = q.x;
      if (q.y < y0) y0 = q.y; if (q.y > y1) y1 = q.y;
      n++;
    }
    if (!n) { const p = baseToScreen(sq.x, sq.y); x0 = x1 = p.x; y0 = y1 = p.y; }
    if (ORIENT === 'portrait') { x0 -= 66 * sc; x1 += 24 * sc; y0 -= 44 * sc; y1 += 44 * sc; }
    else { x0 -= 44 * sc; x1 += 44 * sc; y0 -= 66 * sc; y1 += 24 * sc; }
    return { x0, y0, x1, y1 };
  }
  function layoutSquadLabels() {
    const v = B.view, cw = v.cw, ch = v.ch, ctx = B.ctx;
    const M = labelMetrics(cw);
    const ins = uiInsets();
    const minY = ins.top + 4, maxYEdge = ch - ins.bot - 4;
    const items = B.squads.filter((s) => !s.routed).map((sq) => ({ sq, p: baseToScreen(sq.x, sq.y), box: squadScreenBox(sq) }));
    const pri = (it) => (it.sq.id === B.selected ? 0 : (it.sq.isCommander ? 1 : 2));
    items.sort((a, b) => (pri(a) - pri(b)) || (a.p.y - b.p.y));
    const U_GAP = 3, L_GAP = 4, E_GAP = 4;
    const placed = [];
    const rectHitL = (a, b, gap) => a.x < b.x + b.w + gap && a.x + a.w + gap > b.x && a.y < b.y + b.h + gap && a.y + a.h + gap > b.y;
    const coversUnit = (r, selfId) => items.some((u) => {
      if (u.sq.id === selfId) return false;
      const b = u.box;
      return r.x < b.x1 + U_GAP && r.x + r.w > b.x0 - U_GAP && r.y < b.y1 + U_GAP && r.y + r.h > b.y0 - U_GAP;
    });
    const fits = (x, y, w, h, selfId) => {
      if (x < E_GAP || y < minY || x + w > cw - E_GAP || y + h > maxYEdge) return false;
      const r = { x, y, w, h };
      if (placed.some((p) => rectHitL(p, r, L_GAP))) return false;
      if (coversUnit(r, selfId)) return false;
      return true;
    };
    const out = [];
    for (const it of items) {
      const sq = it.sq, p = it.p, selfId = sq.id, b = it.box;
      const label = sq.name;
      const starW = sq.isCommander ? M.starW : 0;
      const trTxt = fmtMen(sq.men);
      ctx.font = M.nameFont; const tw = ctx.measureText(label).width;
      ctx.font = M.troopFont; const trw = ctx.measureText(trTxt).width;
      const fullW = Math.ceil(M.padL + M.badge + M.gap + tw + starW + 3 + trw + M.padR), fullH = M.h;
      const compW = Math.ceil(M.padL + M.badge + M.gap + tw + starW + M.padR), compH = M.h;
      const bcx = (b.x0 + b.x1) / 2, bcy = (b.y0 + b.y1) / 2;
      const cands = (w, h) => {
        const g = M.small ? 4 : 5, c = [];
        // ① 스프라이트 바로 위 → ② 아래 → ③ 좌우 → ④ 대각 → ⑤ 바깥 원형(위쪽 각도부터)
        c.push([bcx - w / 2, b.y0 - g - h], [bcx - w / 2, b.y1 + g],
          [b.x1 + g, bcy - h / 2], [b.x0 - g - w, bcy - h / 2]);
        c.push([b.x1 + g * 0.5, b.y0 - g * 0.5 - h], [b.x0 - g * 0.5 - w, b.y0 - g * 0.5 - h],
          [b.x1 + g * 0.5, b.y1 + g * 0.5], [b.x0 - g * 0.5 - w, b.y1 + g * 0.5]);
        const hw = (b.x1 - b.x0) / 2, hh = (b.y1 - b.y0) / 2;
        for (let R = 1; R <= (M.small ? 4 : 5); R++) {
          for (let k = 0; k < 12; k++) {
            const step = (k + 1) >> 1, sgn = (k % 2 === 0) ? 1 : -1;
            const a = -Math.PI / 2 + sgn * step * (Math.PI * 2 / 12);
            c.push([bcx + Math.cos(a) * (hw + (M.small ? 24 : 30) * R) - w / 2, bcy + Math.sin(a) * (hh + (M.small ? 20 : 24) * R) - h / 2]);
          }
        }
        return c;
      };
      let chosen = null;
      for (const [x0, y0] of cands(fullW, fullH)) {
        const xx = Math.round(x0), yy = Math.round(y0);
        if (fits(xx, yy, fullW, fullH, selfId)) { chosen = { x: xx, y: yy, w: fullW, h: fullH, compact: false }; break; }
      }
      if (!chosen) {
        for (const [x0, y0] of cands(compW, compH)) {
          const xx = Math.round(x0), yy = Math.round(y0);
          if (fits(xx, yy, compW, compH, selfId)) { chosen = { x: xx, y: yy, w: compW, h: compH, compact: true }; break; }
        }
      }
      if (!chosen) {
        // 최후 폴백: 화면 전체에서 가장 가까운 빈 자리 (격자 탐색) — 다른 유닛·라벨과 안 겹치는 자리
        let best = null, bd = 1e9;
        for (let yy = minY; yy <= maxYEdge - compH; yy += 5) {
          for (let xx = E_GAP; xx <= cw - compW - E_GAP; xx += 5) {
            if (coversUnit({ x: xx, y: yy, w: compW, h: compH }, selfId)) continue;
            if (placed.some((pl) => rectHitL(pl, { x: xx, y: yy, w: compW, h: compH }, L_GAP))) continue;
            const d = Math.hypot(xx + compW / 2 - bcx, yy + compH / 2 - bcy);
            if (d >= bd) continue;
            bd = d; best = { x: xx, y: yy, w: compW, h: compH, compact: true };
          }
        }
        chosen = best || { x: clamp(Math.round(bcx - fullW / 2), E_GAP, Math.max(E_GAP, cw - fullW - E_GAP)), y: clamp(Math.round(b.y0 - 10 - fullH), minY, Math.max(minY, maxYEdge - fullH)), w: fullW, h: fullH, compact: false };
      }
      placed.push({ x: chosen.x, y: chosen.y, w: chosen.w, h: chosen.h });
      out.push(Object.assign({ sq, p, label, trTxt, box: b }, chosen));
    }
    B.lastLabels = out;
    return out;
  }
  function paintSquadLabel(c, sq, L) {
    const p = L.p, x = L.x, y = L.y, w = L.w, h = L.h;
    const M = labelMetrics(B.view.cw);
    c.save();
    // 지시선: 라벨이 유닛 스프라이트에서 멀어졌으면 가는 선으로 연결 (가장 가까운 bbox 지점 → 라벨 가장자리)
    const b = L.box || { x0: p.x - 30, y0: p.y - 30, x1: p.x + 30, y1: p.y + 30 };
    const ux = clamp(x + w / 2, b.x0, b.x1), uy = clamp(y + h / 2, b.y0, b.y1);
    const nx = clamp(ux, x, x + w), ny = clamp(uy, y, y + h);
    const dd = Math.hypot(ux - nx, uy - ny);
    if (dd > 14) {
      c.strokeStyle = sq.side === 'ally' ? 'rgba(150,240,190,0.5)' : 'rgba(255,150,120,0.5)';
      c.lineWidth = 1.2; c.beginPath(); c.moveTo(ux, uy); c.lineTo(nx, ny); c.stroke();
    }
    const isSel = B.selected === sq.id;
    // 반투명 다크 배지 + 그림자 + 또렷한 테두리 — 유닛 위에서도 글자가 또렷하게 읽힌다
    c.shadowColor = 'rgba(0,0,0,0.7)'; c.shadowBlur = 5; c.shadowOffsetY = 1.5;
    c.fillStyle = 'rgba(9,7,4,0.86)'; SK_MAP_RR(c, x, y, w, h, 6); c.fill();
    c.shadowColor = 'transparent'; c.shadowBlur = 0; c.shadowOffsetY = 0;
    c.strokeStyle = isSel ? '#ffe6a8' : (sq.side === 'ally' ? hexA(sq.light, 0.95) : hexA(sq.light, 0.85));
    c.lineWidth = isSel ? 1.9 : 1.3; SK_MAP_RR(c, x, y, w, h, 6); c.stroke();
    // 병종 배지 (왼쪽 작은 사각형)
    const bx = x + M.padL, bs = M.badge, by = y + (h - bs) / 2;
    c.fillStyle = sq.color; SK_MAP_RR(c, bx, by, bs, bs, 3); c.fill();
    c.fillStyle = '#fff'; c.font = M.badgeFont; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(TYPES[sq.type].short, bx + bs / 2, by + bs / 2 + 0.5);
    // 장수명 + (지휘관 별)
    const nx0 = bx + bs + M.gap;
    c.font = M.nameFont; c.textAlign = 'left'; c.textBaseline = 'middle';
    c.fillStyle = isSel ? '#fff2cf' : '#f8eed6';
    c.fillText(L.label, nx0, y + h / 2 + (L.compact ? 0.5 : -0.5));
    if (sq.isCommander) {
      const nw = c.measureText(L.label).width;
      c.font = M.starFont; c.fillStyle = '#ffd97a';
      c.fillText('★', nx0 + nw + 1, y + h / 2 - (L.compact ? 0.5 : 1.5));
    }
    if (!L.compact) {
      // 병력 숫자 (오른쪽)
      c.font = M.troopFont; c.textAlign = 'right';
      c.fillStyle = sq.side === 'ally' ? '#9fe6c4' : '#f3c9b8';
      c.fillText(L.trTxt, x + w - M.padR, y + h / 2 - 0.5);
      // 사기 미니 바 (하단 얇게)
      const bw = w - M.padL - M.padR - 2;
      c.fillStyle = 'rgba(255,255,255,0.14)'; c.fillRect(x + M.padL + 1, y + h - 2.8, bw, 1.5);
      c.fillStyle = sq.morale < 35 ? '#e0654c' : (sq.side === 'ally' ? '#8ee6bc' : '#f0b060');
      c.fillRect(x + M.padL + 1, y + h - 2.8, bw * clamp(sq.morale / 100, 0, 1), 1.5);
    }
    c.restore();
  }
  function drawSquadLabel(c, sq, t) { /* v1.2: render()에서 분산 배치 후 paintSquadLabel 호출 */ }
  function SK_MAP_RR(c, x, y, w, h, r) {
    c.beginPath(); c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r);
    c.lineTo(x + w, y + h - r); c.quadraticCurveTo(x + w, y + h, x + w - r, y + h); c.lineTo(x + r, y + h);
    c.quadraticCurveTo(x, y + h, x, y + h - r); c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y); c.closePath();
  }

  // individual soldier painting (facing right in local space)
  function drawDead(c, s, sq, t) {
    const a = Math.max(0, 1 - s.deadT / 5);
    c.save(); c.globalAlpha = a * 0.8; c.translate(s.x, s.y); c.scale(US, US);
    c.fillStyle = 'rgba(20,14,10,0.55)'; c.beginPath(); c.ellipse(0, 2, 11, 4, 0, 0, 6.283); c.fill();
    c.rotate(s.phase % 6.28);
    c.fillStyle = sq.dark; c.beginPath(); c.ellipse(0, 0, 9, 3.6, 0, 0, 6.283); c.fill();
    c.fillStyle = '#6a7480'; c.beginPath(); c.arc(5, -1, 2.4, 0, 6.283); c.fill();
    if (sq.type === 'C') { c.fillStyle = '#4a2e1c'; c.beginPath(); c.ellipse(-3, 0, 11, 4.4, 0, 0, 6.283); c.fill(); }
    c.restore();
  }

  function drawSoldier(c, s, sq, i, t) {
    const type = sq.type;
    const moving = s.moving;
    const f = sq.facing;
    c.save();
    c.translate(s.x, s.y);
    c.scale(1.16 * US, 1.16 * US);
    // shadow
    c.fillStyle = 'rgba(0,0,0,0.34)'; c.beginPath(); c.ellipse(2.5, 3, type === 'C' ? 11 : 6.4, type === 'C' ? 3.8 : 2.4, 0, 0, 6.283); c.fill();
    c.rotate(f);
    const sw = moving ? Math.sin(s.walk) : Math.sin(t * 2 + s.phase) * 0.25;
    const atkK = s.atk > 0 ? Math.sin((1 - s.atk) * Math.PI) : 0;
    if (type === 'C') {
      // ---- cavalry ----
      const legSw = Math.sin(s.walk) * 5;
      const horseCol = sq.side === 'ally' ? '#5c3d27' : '#3a2b24';
      const horseHi = sq.side === 'ally' ? '#8a6038' : '#5e463a';
      // legs
      c.strokeStyle = '#2a1b10'; c.lineWidth = 2.2; c.lineCap = 'round';
      c.beginPath(); c.moveTo(-7, 2); c.lineTo(-7 + legSw, 8); c.moveTo(-4, 2); c.lineTo(-4 - legSw, 8);
      c.moveTo(6, 2); c.lineTo(6 - legSw, 8); c.moveTo(9, 2); c.lineTo(9 + legSw, 8); c.stroke();
      // tail
      c.strokeStyle = '#231610'; c.lineWidth = 2; c.beginPath(); c.moveTo(-11, -2); c.quadraticCurveTo(-16, 0, -14, 5 + sw * 2); c.stroke();
      // body
      let hg = c.createLinearGradient(-12, -8, 12, 6);
      hg.addColorStop(0, horseHi); hg.addColorStop(1, horseCol);
      c.fillStyle = hg; c.beginPath(); c.ellipse(0, -1, 12.5, 5.8, 0, 0, 6.283); c.fill();
      // neck + head
      c.beginPath(); c.moveTo(7, -4); c.quadraticCurveTo(12, -8, 14, -10); c.lineTo(17, -8); c.quadraticCurveTo(13, -3, 9, 1); c.closePath(); c.fill();
      c.beginPath(); c.ellipse(17, -9, 4.4, 2.6, 0.35, 0, 6.283); c.fill();
      c.fillStyle = '#221610'; c.beginPath(); c.moveTo(14, -12); c.lineTo(15, -15); c.lineTo(16.5, -12); c.closePath(); c.fill();
      // saddle cloth
      c.fillStyle = sq.color; c.beginPath(); c.moveTo(-6, -6); c.lineTo(5, -6); c.lineTo(4, 2); c.lineTo(-5, 2); c.closePath(); c.fill();
      c.fillStyle = hexA('#ffffff', 0.25); c.fillRect(-5, -6, 9, 1.5);
      // rider
      c.save(); c.translate(-1, -10);
      // rider legs
      c.strokeStyle = sq.dark; c.lineWidth = 2.4; c.beginPath(); c.moveTo(0, 2); c.lineTo(3, 6); c.moveTo(-2, 2); c.lineTo(1, 6); c.stroke();
      // torso
      let ag = c.createLinearGradient(-4, -8, 4, 4);
      ag.addColorStop(0, '#9aa6b4'); ag.addColorStop(0.5, '#5a6675'); ag.addColorStop(1, '#2b333d');
      c.fillStyle = ag; c.beginPath(); c.ellipse(0.5, -2, 4.2, 5.4, 0, 0, 6.283); c.fill();
      c.fillStyle = sq.color; c.beginPath(); c.moveTo(-4.5, -2); c.lineTo(5, -2); c.lineTo(4, 1); c.lineTo(-4, 1); c.closePath(); c.fill();
      // head + helmet
      c.fillStyle = '#d9a47a'; c.beginPath(); c.arc(1.5, -9.5, 3.1, 0, 6.283); c.fill();
      c.fillStyle = '#6d7784'; c.beginPath(); c.arc(1.5, -10.3, 3.4, Math.PI, 0); c.fill();
      c.fillRect(-1.2, -10.6, 6.4, 1.2);
      c.fillStyle = sq.light; c.beginPath(); c.moveTo(0.5, -13.4); c.lineTo(2.6, -13.4); c.lineTo(1.8, -18 - sw * 1.5); c.closePath(); c.fill();
      // weapon
      const wa = -0.55 - atkK * 1.15;
      c.save(); c.translate(4, -3); c.rotate(wa);
      if (sq.officer.weapon === 'qinglong' || sq.officer.weapon === 'fangtian' || sq.officer.weapon === 'zhangba') {
        c.strokeStyle = '#5b3a1b'; c.lineWidth = 1.9; c.beginPath(); c.moveTo(0, 0); c.lineTo(22, 0); c.stroke();
        c.fillStyle = '#dfe6ec'; c.beginPath(); c.moveTo(22, -1.8); c.lineTo(31, -4.5); c.lineTo(27, 1.5); c.closePath(); c.fill();
        c.fillStyle = '#c9332a'; c.beginPath(); c.arc(22, 0, 1.6, 0, 6.283); c.fill();
      } else {
        c.strokeStyle = '#5b3a1b'; c.lineWidth = 1.7; c.beginPath(); c.moveTo(0, 0); c.lineTo(19, 0); c.stroke();
        c.fillStyle = '#d7dee4'; c.beginPath(); c.moveTo(19, -2.2); c.lineTo(27, 0); c.lineTo(19, 2.2); c.closePath(); c.fill();
      }
      c.restore();
      c.restore();
    } else {
      // ---- foot soldier ----
      // legs
      c.strokeStyle = '#2b1e13'; c.lineWidth = 2.4; c.lineCap = 'round';
      c.beginPath(); c.moveTo(-1.2, -1); c.lineTo(-1.2 + sw * 3.2, 5.2); c.moveTo(1.4, -1); c.lineTo(1.4 - sw * 3.2, 5.2); c.stroke();
      // torso armor
      let ag = c.createLinearGradient(-4, -8, 4, 3);
      ag.addColorStop(0, '#a7b3c0'); ag.addColorStop(0.45, '#5f6b78'); ag.addColorStop(1, '#28303a');
      c.fillStyle = ag; c.beginPath(); c.moveTo(-3.8, 2); c.lineTo(-4.2, -4.5); c.quadraticCurveTo(0, -7.8, 4.2, -4.5); c.lineTo(3.8, 2); c.closePath(); c.fill();
      // tunic sash
      c.fillStyle = sq.color; c.beginPath(); c.moveTo(-4, -2.2); c.lineTo(4, -2.2); c.lineTo(3.4, 0.4); c.lineTo(-3.6, 0.4); c.closePath(); c.fill();
      c.fillStyle = hexA('#ffffff', 0.22); c.fillRect(-3.8, -2.2, 7.6, 0.9);
      // shoulder guard
      c.fillStyle = '#8b97a5'; c.beginPath(); c.arc(-1.6, -5.4, 2.7, 0, 6.283); c.fill();
      c.strokeStyle = 'rgba(20,24,30,0.5)'; c.lineWidth = 0.8; c.stroke();
      // head + helmet
      c.fillStyle = '#d9a47a'; c.beginPath(); c.arc(1.1, -9.4, 3.0, 0, 6.283); c.fill();
      c.fillStyle = '#6d7784'; c.beginPath(); c.arc(1.1, -10.1, 3.3, Math.PI, 0); c.fill();
      c.fillRect(-1.6, -10.5, 5.6, 1.1);
      c.fillStyle = sq.light; c.beginPath(); c.moveTo(0.2, -13.1); c.lineTo(2.2, -13.1); c.lineTo(1.2, -17.4 - sw * 1.2); c.closePath(); c.fill();
      // weapons by type
      if (type === 'S') {
        const tilt = -0.15 - atkK * 0.75;
        c.save(); c.translate(3, -2); c.rotate(tilt);
        c.strokeStyle = '#5e4123'; c.lineWidth = 1.8; c.beginPath(); c.moveTo(-8, 0); c.lineTo(20, 0); c.stroke();
        c.fillStyle = '#d7dee4'; c.beginPath(); c.moveTo(20, -2.2); c.lineTo(28, 0); c.lineTo(20, 2.2); c.closePath(); c.fill();
        c.fillStyle = '#c9332a'; c.beginPath(); c.arc(20, 0, 1.4, 0, 6.283); c.fill();
        c.restore();
      } else if (type === 'A') {
        // bow
        c.save(); c.translate(6.5, -3); c.rotate(-0.15 + atkK * 0.2);
        c.strokeStyle = '#8a5a2c'; c.lineWidth = 1.7; c.beginPath(); c.arc(0, 0, 7, -1.15, 1.15); c.stroke();
        c.strokeStyle = 'rgba(240,235,220,0.8)'; c.lineWidth = 0.9;
        const pull = atkK * 3;
        c.beginPath(); c.moveTo(7 * Math.cos(-1.15), 7 * Math.sin(-1.15)); c.lineTo(-2 - pull, 0); c.lineTo(7 * Math.cos(1.15), 7 * Math.sin(1.15)); c.stroke();
        if (atkK > 0.1) { c.strokeStyle = '#d9c9a0'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(-2 - pull, 0); c.lineTo(9, 0); c.stroke(); }
        c.restore();
        // quiver
        c.fillStyle = '#4a3320'; c.save(); c.translate(-4.5, -4); c.rotate(0.5); c.fillRect(-1.5, -4, 3, 8); c.restore();
      } else if (type === 'I') {
        // sword + shield
        const sw2 = -0.7 - atkK * 1.25;
        c.save(); c.translate(3.2, -2.4); c.rotate(sw2);
        const isNamed = sq.officer.weapon === 'qinglong' || sq.officer.weapon === 'shuanggu' || sq.officer.weapon === 'yitian';
        const len = isNamed ? 15 : 11;
        c.strokeStyle = isNamed ? '#eef3f7' : '#cfd8df'; c.lineWidth = isNamed ? 2.3 : 1.6; c.lineCap = 'round'; c.beginPath(); c.moveTo(0, 0); c.lineTo(len, 0); c.stroke();
        if (sq.officer.weapon === 'qinglong') { c.fillStyle = '#2e8b57'; c.beginPath(); c.moveTo(len, -2.4); c.lineTo(len + 6, -4); c.lineTo(len + 3, 1.4); c.closePath(); c.fill(); }
        c.fillStyle = '#8a6428'; c.fillRect(-1.8, -1.2, 2.4, 2.4);
        c.restore();
        // shield
        c.save(); c.translate(-1.6, -1.8);
        c.fillStyle = '#5a3b20'; c.beginPath(); c.ellipse(0, 0, 3.2, 5.2, 0, 0, 6.283); c.fill();
        c.strokeStyle = sq.color; c.lineWidth = 1.3; c.stroke();
        c.fillStyle = '#c9b070'; c.beginPath(); c.arc(0.6, 0, 1.1, 0, 6.283); c.fill();
        c.restore();
      }
    }
    // flag bearer (index 0 of each squad)
    if (i === 0) {
      const wave = Math.sin(t * 4.5 + s.phase) * 3;
      c.strokeStyle = '#c9b88e'; c.lineWidth = 2.2; c.beginPath(); c.moveTo(-5, 4); c.lineTo(-5, type === 'C' ? -30 : -26); c.stroke();
      const top = type === 'C' ? -30 : -26;
      let fg = c.createLinearGradient(-5, top, 14, top + 14);
      fg.addColorStop(0, sq.light); fg.addColorStop(0.55, sq.color); fg.addColorStop(1, sq.dark);
      c.fillStyle = fg; c.beginPath(); c.moveTo(-5, top); c.lineTo(11 + wave, top + 3 + wave * 0.4); c.lineTo(9 + wave, top + 14 + wave * 0.4); c.lineTo(-5, top + 12); c.closePath(); c.fill();
      c.fillStyle = 'rgba(255,245,215,0.85)'; c.beginPath(); c.arc(2.5 + wave * 0.4, top + 7, 2.4, 0, 6.283); c.fill();
      c.fillStyle = sq.dark; c.font = '700 4.2px serif'; c.textAlign = 'center'; c.fillText('軍', 2.5 + wave * 0.4, top + 8.6);
    }
    c.restore();
  }

  // ------------------------------------------------------------
  // v1.6: 자동 시뮬레이션(밸런스 검증용 — 화면 렌더 없이 전투 규칙만 실행)
  // ------------------------------------------------------------
  function simulate(config, opts) {
    opts = opts || {};
    B.lastRes = null;
    start(config, null);
    B.phase = 'fight';
    const dt = opts.dt || 0.033;
    const maxT = (config.timeLimit || 100) + 2;
    let nextClick = opts.spamEvery ? 0 : 1e9;
    let nextManual = opts.manual ? 0 : 1e9;
    let wallBreakT = null;
    let skillUses = 0;
    while (!B.ended && B.t < maxT) {
      if (B.phase === 'fight' && B.t >= nextClick) {
        if (setFormation('volley') === true) skillUses++;
        nextClick = B.t + (opts.spamEvery || 1e9);
      }
      // v1.13: 수동 전술 정책(검증용) — 자동 지휘와 같은 타깃 선정 위에 수동 전술을 쿨마다 직접 사용
      if (opts.manual && B.phase === 'fight' && B.t >= nextManual) {
        nextManual = B.t + 0.25;
        const mp = opts.manual === true ? { dash: 1, fire: 1, inspire: 1, volley: 1 } : opts.manual;
        if (mp.inspire && B.inspireCd <= 0) useInspire();
        if (mp.fire && B.fireCd <= 0) useFire();
        if (mp.volley && B.volleyCd <= 0 && B.squads.some((s) => s.side === 'ally' && s.type === 'A' && !s.routed)) setFormation('volley');
        if (mp.dash && (B.dashCd || 0) <= 0) {
          for (const sq of B.squads) {
            if (sq.side !== 'ally' || sq.routed) continue;
            const tgt = pickTarget(sq);
            if (tgt) { issueAttackOrder(sq, tgt); break; }
          }
        }
      }
      stepSim(dt);
      if (B.wall && B.wall.broken && wallBreakT == null) wallBreakT = B.t;
    }
    if (!B.ended) endBattle(allyMen() >= enemyMen() ? 'ally' : 'enemy', '시간 종료');
    const r = B.lastRes ? Object.assign({}, B.lastRes) : null;
    if (r) {
      r.wallBreakT = wallBreakT != null ? Math.round(wallBreakT * 10) / 10 : null;
      r.simDuration = Math.round(B.t * 10) / 10;
      r.skillUses = skillUses;
      r.volleyCdAfter = B.volleyCd != null ? Math.round(B.volleyCd * 10) / 10 : null;
    }
    B.phase = 'idle';
    return r;
  }

  // ------------------------------------------------------------
  // public API
  // ------------------------------------------------------------
  return {
    init, start, resize, squadClientPos, simulate, stepSim,
    selectSquad, setFormation, orderAttack, orderMove, setSpeed, togglePause, toggleAuto, tryDuel, skipToEnd, SPEED_STEPS,
    useFire, useInspire, issueAttackOrder,
    duelReady, duelStatus, B, W, H, FM_NAME, US, SEP_SAME, SEP_ENEMY, ENGAGE_PAD, BAL, menFactor, get orient() { return ORIENT; }, get baseW() { return W; },
    getLayout() {
      const v = B.view;
      const worldW = ORIENT === 'portrait' ? H : W, worldH = ORIENT === 'portrait' ? W : H;
      return {
        orient: ORIENT, baseW: W, baseH: H, worldW, worldH, scale: v.scale, ox: v.ox, oy: v.oy, cw: v.cw, ch: v.ch,
        worldCssW: worldW * v.scale, worldCssH: worldH * v.scale,
        hRatio: (worldH * v.scale) / v.ch, wRatio: (worldW * v.scale) / v.cw,
        unitScale: US, baseSoldierH: 26 * 1.16 * US, spriteCssH: 26 * 1.16 * US * v.scale
      };
    },
    getLabelRects() {
      return {
        cw: B.view.cw, ch: B.view.ch,
        labels: (B.lastLabels || []).map((L) => ({ id: L.sq.id, name: L.sq.name, type: L.sq.type, side: L.sq.side, label: L.label, trTxt: L.trTxt, x: L.x, y: L.y, w: L.w, h: L.h, compact: !!L.compact, px: L.p.x, py: L.p.y }))
      };
    },
    getState() {
      const frz = B.ended && B.freeze ? B.freeze : null;
      return {
        phase: B.phase, ended: B.ended, frozen: !!frz, timeLeft: frz ? frz.timeLeft : B.timeLeft, speed: B.speed, paused: B.paused, auto: B.auto, selected: B.selected,
        duelCd: B.duelCd, volleyCd: B.volleyCd || 0, fireCd: B.fireCd || 0, inspireCd: B.inspireCd || 0, dashCd: B.dashCd || 0,
        manualUses: B.manual.total, manualBreakdown: Object.assign({}, B.manual.uses), manualSaved: Math.max(0, Math.round(B.manual.dmg + B.manual.mitigated)),
        allyMen: frz ? frz.allyMen : Math.round(allyMen()), enemyMen: frz ? frz.enemyMen : Math.round(enemyMen()), orient: ORIENT, mode: B.mode,
        wall: B.wall ? { lv: B.wall.lv, hp: Math.round(B.wall.hp), maxHp: B.wall.maxHp, broken: !!B.wall.broken, dmgTaken: Math.round(B.wall.dmgTaken), hits: B.stats.wallHits, arrows: B.stats.wallArrows, x: B.wall.x } : null,
        wallStats: B.stats ? { wallHits: B.stats.wallHits, wallDmgAbsorbed: Math.round(B.stats.wallDmgAbsorbed), wallArrows: B.stats.wallArrows } : null,
        squads: B.squads.map((s) => ({ id: s.id, side: s.side, name: s.name, type: s.type, men: Math.round(s.men), maxMen: s.maxMen, morale: Math.round(s.morale), routed: s.routed, eliminated: s.eliminated, formation: s.formation, isCommander: s.isCommander, x: Math.round(s.x), y: Math.round(s.y), dashCd: s.dashCd, inspireT: s.inspireT || 0, burnT: s.burnT || 0, aliveSoldiers: s.soldiers.filter((x) => x.alive).length }))
      };
    }
  };
})();
