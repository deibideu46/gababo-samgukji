/* ============================================================
   가바보영걸삼국 — 절차형 아트 (장수 초상화 / 병종 SD 스프라이트 / 성 아이콘)
   ※ 제미나이 등으로 교체할 에셋 슬롯은 assets/art-overrides.js 참고
   ============================================================ */
(function (root) {
  'use strict';

  // ---- 해시 & 시드 랜덤 ----
  function hash(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function mulberry(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ---- 세력/유형별 팔레트 ----
  const LOOK_BASE = {
    liubei:   { robe: '#1f6b46', robeDark: '#0f3a25', accent: '#e0bd6a', bgA: '#244a35', bgB: '#07110c' },
    caocao:   { robe: '#21447f', robeDark: '#112548', accent: '#e0bd6a', bgA: '#1f3a63', bgB: '#060b14' },
    yuanshao: { robe: '#8a6518', robeDark: '#4a3508', accent: '#f3d58a', bgA: '#4a3a14', bgB: '#100c04' },
    gongsun:  { robe: '#5a6c7c', robeDark: '#2c3742', accent: '#e6eef5', bgA: '#2e3d4a', bgB: '#080c10' },
    dongzhuo: { robe: '#7e2020', robeDark: '#420e0e', accent: '#f0c869', bgA: '#4a1616', bgB: '#110404' },
    liubiao:  { robe: '#4b2f80', robeDark: '#261643', accent: '#e0bd6a', bgA: '#32205a', bgB: '#0a0614' },
    sunquan:  { robe: '#91491a', robeDark: '#4d240a', accent: '#f5cf74', bgA: '#54300f', bgB: '#120904' },
    liuzhang: { robe: '#1d6266', robeDark: '#0c3437', accent: '#e0bd6a', bgA: '#174548', bgB: '#041012' },
    zhanglu:  { robe: '#5b611d', robeDark: '#2e310d', accent: '#e9d27a', bgA: '#3a3e12', bgB: '#0c0d03' },
    free:     { robe: '#4e4a44', robeDark: '#28251f', accent: '#d9b25f', bgA: '#35302a', bgB: '#0d0b09' },
    bandit:   { robe: '#6b431c', robeDark: '#38210b', accent: '#e0b76a', bgA: '#452c12', bgB: '#100a04' },
    pirate:   { robe: '#1f4d5e', robeDark: '#0e2833', accent: '#d9c27a', bgA: '#173b48', bgB: '#050e12' },
    tribal:   { robe: '#6e4a22', robeDark: '#3a230c', accent: '#f0cf7a', bgA: '#49301a', bgB: '#120a04' }
  };

  // 개별 장수 외형 지정(없으면 병종·해시로 자동 결정)
  const LOOK_OVERRIDE = {
    liubei:    { hat: 'topknot', beard: 'goatee', hair: '#1b1310', face: 'calm' },
    guanyu:    { hat: 'bandana', beard: 'long', skin: '#c97c5e', skinDark: '#9b5540', hair: '#17110d', hatColor: '#2c6a48', face: 'stern' },
    zhangfei:  { hat: 'bandana', beard: 'full', skin: '#c8926a', skinDark: '#96643f', hair: '#120d0a', hatColor: '#3a3a48', face: 'fierce' },
    zhaoyun:   { hat: 'helmet', beard: 'none', face: 'calm', plume: '#e9edf2' },
    caocao:    { hat: 'crown', beard: 'goatee', face: 'stern', skin: '#e6bd95', skinDark: '#b08455' },
    xiahoudun: { hat: 'helmet', beard: 'full', face: 'fierce', hatColor: '#24447f' },
    xiahouyuan:{ hat: 'helmet', beard: 'goatee', face: 'stern' },
    xuzhu:     { hat: 'bandana', beard: 'full', face: 'fierce', hatColor: '#3a3a48' },
    guojia:    { hat: 'scholar', beard: 'none', young: true },
    yuanshao:  { hat: 'topknot', beard: 'long', face: 'stern' },
    yanliang:  { hat: 'helmet', beard: 'full', face: 'fierce' },
    wenchou:   { hat: 'helmet', beard: 'full', face: 'fierce' },
    tianfeng:  { hat: 'scholar', beard: 'long', old: true },
    shenpei:   { hat: 'scholar', beard: 'goatee' },
    gongsunzan:{ hat: 'helmet', beard: 'goatee', face: 'stern', plume: '#e8eef5' },
    dongzhuo:  { hat: 'crown', beard: 'full', face: 'fierce', skin: '#d39c74', skinDark: '#a06a44' },
    lvbu:      { hat: 'helmet', beard: 'none', face: 'fierce', plume: '#e14a3a', hatColor: '#7a1c1c' },
    huaxiong:  { hat: 'helmet', beard: 'full', face: 'fierce', hatColor: '#7a1c1c' },
    houjin:    { hat: 'helmet', beard: 'goatee', face: 'stern' },
    zhangliao: { hat: 'helmet', beard: 'goatee', face: 'stern', hatColor: '#5a6c7c' },
    chengong:  { hat: 'scholar', beard: 'goatee' },
    liubiao:   { hat: 'crown', beard: 'long', old: true },
    huangzu:   { hat: 'helmet', beard: 'stubble' },
    kuailiang: { hat: 'scholar', beard: 'goatee', old: true },
    kuaiyue:   { hat: 'scholar', beard: 'goatee' },
    sunquan:   { hat: 'crown', beard: 'goatee', face: 'calm', skin: '#dcae86', skinDark: '#a9794f' },
    zhouyu:    { hat: 'scholar', beard: 'none', young: true },
    taishici:  { hat: 'helmet', beard: 'goatee', face: 'stern' },
    huanggai:  { hat: 'helmet', beard: 'full', old: true },
    lvmeng:    { hat: 'helmet', beard: 'goatee' },
    liuzhang:  { hat: 'crown', beard: 'goatee' },
    zhangren:  { hat: 'helmet', beard: 'goatee' },
    yanan:     { hat: 'helmet', beard: 'long', old: true },
    liyan:     { hat: 'scholar', beard: 'goatee' },
    zhanglu:   { hat: 'scholar', beard: 'long' },
    zhugeliang: { hat: 'scholar', beard: 'goatee', young: true, robe: '#2c7a5a' },
    machao:    { hat: 'helmet', beard: 'none', face: 'fierce', plume: '#e9edf2', hatColor: '#8a8f96' },
    huangzhong: { hat: 'helmet', beard: 'long', old: true },
    dongqian:  { hat: 'scholar', beard: 'long', old: true },
    xushu:     { hat: 'scholar', beard: 'goatee' },
    pangtong:  { hat: 'scholar', beard: 'goatee' },
    weiyan:    { hat: 'helmet', beard: 'goatee', face: 'stern' },
    jiangwei:  { hat: 'helmet', beard: 'none', young: true },
    zhouchang: { hat: 'bandana', beard: 'full', face: 'fierce', hatColor: '#6b431c' },
    liaohua:   { hat: 'bandana', beard: 'goatee', hatColor: '#6b431c' },
    guanhai:   { hat: 'bandana', beard: 'full', face: 'fierce', hatColor: '#7a3a1c' },
    yanbaihu:  { hat: 'bandana', beard: 'goatee', hatColor: '#4a3a22' },
    wanglang:  { hat: 'scholar', beard: 'long', old: true },
    simaju:    { hat: 'bandana', beard: 'stubble', hatColor: '#5a3a18' },
    menghuo:   { hat: 'furhat', beard: 'full', face: 'fierce', skin: '#b9774e', skinDark: '#8a5334' },
    zhurong:   { hat: 'furhat', beard: 'none', female: true, skin: '#e3b088', skinDark: '#b57e58' },
    ganning:   { hat: 'bandana', beard: 'goatee', face: 'stern', hatColor: '#1f4d5e' },
    zhangkai:  { hat: 'bandana', beard: 'stubble', hatColor: '#5a3a18' }
  };

  function getLook(id, off) {
    const o = off || { line: 0, faction: 'free' };
    const key = (o.faction && o.faction !== 'free' && LOOK_BASE[o.faction]) ? o.faction : (LOOK_BASE[o.type] ? o.type : 'free');
    const base = Object.assign({}, LOOK_BASE[key] || LOOK_BASE.free);
    const ov = LOOK_OVERRIDE[id] || {};
    const rnd = mulberry(hash(id + '|look'));
    const look = Object.assign({
      skin: ['#e9c09a', '#e3b58c', '#d9a97e', '#e6b992'][Math.floor(rnd() * 4)],
      hair: '#1b1310',
      hat: 'auto', beard: 'auto', face: 'stern', old: false, young: false, female: false,
      plume: '#c9402f', hatColor: null, hatColorFromBase: true
    }, base, ov);
    look.robeDark = ov.robe ? shade(ov.robe, -0.42) : base.robeDark;
    if (!look.hatColor) look.hatColor = look.robe;
    look.hairColor = look.hair;
    if (look.old) look.hairColor = '#cfcac0';
    look.beardColor = look.hairColor;
    // 자동 병종 기반
    if (look.hat === 'auto') {
      const l = o.line || 0;
      if (l === 8) look.hat = 'scholar';
      else if (l === 3 || l === 4) look.hat = 'helmet';
      else if (l === 0 || l === 1 || l === 2) look.hat = rnd() < 0.55 ? 'helmet' : 'bandana';
      else if (l === 5 || l === 6) look.hat = rnd() < 0.5 ? 'bandana' : 'helmet';
      else if (l === 9) look.hat = 'bandana';
      else look.hat = 'helmet';
    }
    if (look.beard === 'auto') {
      const l = o.line || 0;
      if (look.female) look.beard = 'none';
      else if (look.young) look.beard = 'none';
      else if (look.old) look.beard = 'long';
      else if (l === 8) look.beard = 'goatee';
      else {
        const opts = ['goatee', 'full', 'long', 'stubble', 'none'];
        look.beard = opts[Math.floor(rnd() * opts.length)];
      }
    }
    return look;
  }

  function shade(hex, amt) {
    const c = hex.replace('#', '');
    const n = parseInt(c.length === 3 ? c.split('').map(x => x + x).join('') : c, 16);
    let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    const f = (v) => Math.max(0, Math.min(255, Math.round(v + 255 * amt)));
    return '#' + [f(r), f(g), f(b)].map(v => v.toString(16).padStart(2, '0')).join('');
  }

  // ---- 장수 초상화 (viewBox 200 x 240) ----
  function portraitParts(id, off) {
    const L = getLook(id, off);
    const uid = 'p' + hash(id).toString(36);
    const eyebrow = L.female ? 3 : (L.face === 'fierce' ? 7 : 5.5);
    const browTilt = L.face === 'fierce' ? -9 : (L.face === 'calm' ? -3 : -6);
    const skinD = L.skinDark || shade(L.skin, -0.22);

    let g = '<defs>' +
      `<radialGradient id="${uid}bg" cx="50%" cy="36%" r="78%"><stop offset="0" stop-color="${L.bgA}"/><stop offset="0.62" stop-color="${shade(L.bgA, -0.18)}"/><stop offset="1" stop-color="${L.bgB}"/></radialGradient>` +
      `<linearGradient id="${uid}skin" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${shade(L.skin, 0.08)}"/><stop offset="0.6" stop-color="${L.skin}"/><stop offset="1" stop-color="${skinD}"/></linearGradient>` +
      `<linearGradient id="${uid}robe" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${L.robe}"/><stop offset="1" stop-color="${L.robeDark}"/></linearGradient>` +
      `<linearGradient id="${uid}steel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d9dee6"/><stop offset="0.55" stop-color="#8b95a3"/><stop offset="1" stop-color="#4d5664"/></linearGradient>` +
      `<linearGradient id="${uid}gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe9a8"/><stop offset="0.5" stop-color="#d9ae52"/><stop offset="1" stop-color="#8e6a26"/></linearGradient>` +
      `<radialGradient id="${uid}halo" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="${L.accent}" stop-opacity="0.55"/><stop offset="0.7" stop-color="${L.accent}" stop-opacity="0.12"/><stop offset="1" stop-color="${L.accent}" stop-opacity="0"/></radialGradient>` +
      `<linearGradient id="${uid}fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.55"/></linearGradient>` +
      '</defs>';

    // 배경
    g += `<rect width="200" height="240" fill="url(#${uid}bg)"/>`;
    g += `<circle cx="100" cy="98" r="98" fill="url(#${uid}halo)"/>`;
    g += `<circle cx="100" cy="96" r="62" fill="${L.accent}" opacity="0.10"/>`;
    // 구름 띠
    g += `<path d="M-10,176 Q40,152 84,168 T210,160 L210,200 L-10,200 Z" fill="${L.accent}" opacity="0.08"/>`;
    g += `<path d="M-10,54 Q50,34 96,48 T210,40 L210,62 Q140,74 80,62 T-10,72 Z" fill="#ffffff" opacity="0.05"/>`;

    // 어깨·갑옷
    g += `<path d="M2,240 C6,206 26,184 60,172 L82,164 L118,164 L140,172 C174,184 194,206 198,240 Z" fill="url(#${uid}robe)" stroke="url(#${uid}gold)" stroke-width="2.4"/>`;
    // 견갑(양쪽)
    g += `<path d="M6,240 C10,214 26,196 50,186 C58,204 58,226 54,240 Z" fill="${shade(L.robe, 0.10)}" stroke="url(#${uid}gold)" stroke-width="2"/>`;
    g += `<path d="M194,240 C190,214 174,196 150,186 C142,204 142,226 146,240 Z" fill="${shade(L.robe, 0.10)}" stroke="url(#${uid}gold)" stroke-width="2"/>`;
    g += `<path d="M14,214 Q30,204 46,200 M186,214 Q170,204 154,200" stroke="url(#${uid}gold)" stroke-width="1.6" fill="none" opacity="0.8"/>`;
    // 깃(옷깃) V자
    g += `<path d="M82,164 L100,198 L118,164 L128,170 L100,214 L72,170 Z" fill="${shade(L.robe, 0.18)}" stroke="url(#${uid}gold)" stroke-width="1.8"/>`;
    g += `<circle cx="100" cy="214" r="5" fill="url(#${uid}gold)"/>`;
    // 목
    g += `<path d="M86,146 L114,146 L116,170 Q100,180 84,170 Z" fill="${skinD}"/>`;

    // 귀
    g += `<ellipse cx="61" cy="104" rx="6" ry="11" fill="${skinD}"/><ellipse cx="139" cy="104" rx="6" ry="11" fill="${skinD}"/>`;

    // 얼굴
    g += `<path d="M62,94 C62,64 78,44 100,44 C122,44 138,64 138,94 C138,110 135,126 127,140 C120,153 111,165 100,168 C89,165 80,153 73,140 C65,126 62,110 62,94 Z" fill="url(#${uid}skin)"/>`;
    // 광대·이마 음영
    g += `<path d="M62,96 C64,118 70,134 78,146 C72,128 70,112 70,96 Z" fill="${skinD}" opacity="0.45"/>`;
    g += `<path d="M138,96 C136,118 130,134 122,146 C128,128 130,112 130,96 Z" fill="${skinD}" opacity="0.45"/>`;
    g += `<ellipse cx="100" cy="72" rx="24" ry="10" fill="#fff" opacity="0.10"/>`;

    // 머리카락(속)
    g += `<path d="M58,100 C54,62 74,34 100,34 C126,34 146,62 142,100 C138,80 128,64 112,58 C104,63 90,64 78,60 C68,70 61,84 58,100 Z" fill="${L.hairColor}"/>`;
    // 옆머리
    g += `<path d="M58,98 C55,110 56,122 60,132 C60,118 62,106 66,98 Z" fill="${L.hairColor}"/>`;
    g += `<path d="M142,98 C145,110 144,122 140,132 C140,118 138,106 134,98 Z" fill="${L.hairColor}"/>`;

    // 눈썹
    const bcol = L.old ? '#d8d3c9' : shade(L.hairColor, 0.06);
    g += `<path d="M68,${92 + browTilt * 0.3} Q82,${86 + browTilt * 0.25} 95,${92 - browTilt * 0.3}" stroke="${bcol}" stroke-width="${eyebrow}" stroke-linecap="round" fill="none"/>`;
    g += `<path d="M132,${92 + browTilt * 0.3} Q118,${86 + browTilt * 0.25} 105,${92 - browTilt * 0.3}" stroke="${bcol}" stroke-width="${eyebrow}" stroke-linecap="round" fill="none"/>`;

    // 눈
    g += `<path d="M73,105 Q83,97.5 93,105 Q83,111.5 73,105 Z" fill="#f6ecd9"/>`;
    g += `<path d="M127,105 Q117,97.5 107,105 Q117,111.5 127,105 Z" fill="#f6ecd9"/>`;
    g += `<circle cx="83.5" cy="105" r="4.4" fill="#24160e"/><circle cx="116.5" cy="105" r="4.4" fill="#24160e"/>`;
    g += `<circle cx="85" cy="103.4" r="1.3" fill="#fff"/><circle cx="118" cy="103.4" r="1.3" fill="#fff"/>`;
    g += `<path d="M72,104.5 Q83,96.5 94,104.5" stroke="#2a180d" stroke-width="2.2" fill="none" stroke-linecap="round"/>`;
    g += `<path d="M128,104.5 Q117,96.5 106,104.5" stroke="#2a180d" stroke-width="2.2" fill="none" stroke-linecap="round"/>`;
    // 눈꼬리 주름(노장)
    if (L.old) {
      g += `<path d="M68,108 L62,112 M132,108 L138,112" stroke="${skinD}" stroke-width="1.4" opacity="0.7"/>`;
    }

    // 코
    g += `<path d="M100,102 L96.5,122 Q99.5,127 104,123" stroke="${skinD}" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;
    g += `<path d="M92,124 Q96,127.5 100,125.5 Q104,127.5 108,124" stroke="${skinD}" stroke-width="1.6" fill="none" opacity="0.8"/>`;

    // 입
    const mouthY = 139;
    if (L.face === 'fierce') g += `<path d="M88,${mouthY + 2} Q100,${mouthY - 3} 112,${mouthY + 2} Q100,${mouthY + 6} 88,${mouthY + 2} Z" fill="#6d342e"/>`;
    else g += `<path d="M88,${mouthY} Q100,${mouthY + 5} 112,${mouthY}" stroke="#7b3b35" stroke-width="2.6" fill="none" stroke-linecap="round"/>`;
    if (!L.female) g += `<path d="M92,${mouthY + 9} Q100,${mouthY + 13} 108,${mouthY + 9}" stroke="${skinD}" stroke-width="1.4" fill="none" opacity="0.6"/>`;

    // 수염
    const bc = L.beardColor;
    if (L.beard === 'long') {
      g += `<path d="M80,131 Q92,128 100,133 Q108,128 120,131 Q112,140 100,138 Q88,140 80,131 Z" fill="${bc}"/>`;
      g += `<path d="M84,146 Q84,186 100,216 Q116,186 116,146 Q100,158 84,146 Z" fill="${bc}"/>`;
      g += `<path d="M90,152 Q92,180 100,204" stroke="${shade(bc, 0.12)}" stroke-width="1.6" fill="none" opacity="0.6"/>`;
    } else if (L.beard === 'full') {
      g += `<path d="M66,116 C64,150 78,180 100,190 C122,180 136,150 134,116 C128,134 120,142 100,144 C80,142 72,134 66,116 Z" fill="${bc}"/>`;
      g += `<path d="M82,132 Q92,127 100,133 Q108,127 118,132 Q110,142 100,140 Q90,142 82,132 Z" fill="${bc}"/>`;
      g += `<path d="M84,158 Q88,176 100,184 M116,158 Q112,176 100,184" stroke="${shade(bc, 0.14)}" stroke-width="1.4" fill="none" opacity="0.6"/>`;
    } else if (L.beard === 'goatee') {
      g += `<path d="M84,131 Q92,129 100,133 Q108,129 116,131 Q110,139 100,137 Q90,139 84,131 Z" fill="${bc}"/>`;
      g += `<path d="M91,150 Q94,176 100,184 Q106,176 109,150 Q100,158 91,150 Z" fill="${bc}"/>`;
    } else if (L.beard === 'stubble') {
      g += `<path d="M67,122 C70,150 84,168 100,172 C116,168 130,150 133,122 C126,140 118,150 100,152 C82,150 74,140 67,122 Z" fill="${bc}" opacity="0.30"/>`;
      g += `<path d="M86,131 Q100,128 114,131 Q106,137 100,136 Q94,137 86,131 Z" fill="${bc}" opacity="0.5"/>`;
    }

    // 모자/투구
    const hatCol = L.hatColor || L.robe;
    if (L.hat === 'topknot') {
      g += `<ellipse cx="100" cy="30" rx="15" ry="12" fill="${L.hairColor}"/>`;
      g += `<rect x="84" y="32" width="32" height="7" rx="2.5" fill="url(#${uid}gold)"/>`;
      g += `<path d="M74,30 L126,24" stroke="url(#${uid}gold)" stroke-width="3" stroke-linecap="round"/>`;
      g += `<path d="M91,22 L100,9 L109,22 Z" fill="url(#${uid}gold)" stroke="#6e4c18" stroke-width="1"/>`;
    } else if (L.hat === 'crown') {
      g += `<ellipse cx="100" cy="36" rx="14" ry="10" fill="${L.hairColor}"/>`;
      g += `<path d="M74,58 L78,30 L90,46 L100,20 L110,46 L122,30 L126,58 Z" fill="url(#${uid}gold)" stroke="#6e4c18" stroke-width="1.6"/>`;
      g += `<rect x="72" y="54" width="56" height="8" rx="2" fill="${shade(L.robe, -0.25)}" stroke="url(#${uid}gold)" stroke-width="1.6"/>`;
      g += `<circle cx="100" cy="38" r="4" fill="#b8312f"/><circle cx="100" cy="38" r="1.6" fill="#ffd9d0"/>`;
    } else if (L.hat === 'helmet') {
      g += `<path d="M54,94 C54,50 74,22 100,22 C126,22 146,50 146,94 L136,96 C133,66 120,50 100,50 C80,50 67,66 64,96 Z" fill="url(#${uid}steel)" stroke="#3a4250" stroke-width="1.8"/>`;
      g += `<path d="M53,86 L147,86 L147,98 L53,98 Z" fill="url(#${uid}gold)" stroke="#6e4c18" stroke-width="1.4"/>`;
      g += `<circle cx="100" cy="92" r="6" fill="${hatCol}" stroke="#ffe9a8" stroke-width="1.6"/>`;
      g += `<path d="M100,24 C94,8 104,0 122,2 C110,8 108,16 108,26 Z" fill="${L.plume}" stroke="#7a1c14" stroke-width="1"/>`;
      // 볼가리개
      g += `<path d="M56,96 L62,140 L68,138 L64,98 Z" fill="${shade(hatCol, -0.15)}" stroke="url(#${uid}gold)" stroke-width="1.2"/>`;
      g += `<path d="M144,96 L138,140 L132,138 L136,98 Z" fill="${shade(hatCol, -0.15)}" stroke="url(#${uid}gold)" stroke-width="1.2"/>`;
    } else if (L.hat === 'scholar') {
      g += `<path d="M76,72 L76,32 Q100,10 124,32 L124,72 Z" fill="#161a22" stroke="url(#${uid}gold)" stroke-width="2"/>`;
      g += `<rect x="72" y="62" width="56" height="10" rx="2" fill="url(#${uid}gold)" stroke="#6e4c18" stroke-width="1.2"/>`;
      g += `<path d="M76,34 Q100,14 124,34" stroke="url(#${uid}gold)" stroke-width="1.6" fill="none"/>`;
      g += `<path d="M124,70 Q142,84 140,118" stroke="${shade(hatCol, -0.1)}" stroke-width="4" fill="none" stroke-linecap="round"/>`;
      g += `<circle cx="100" cy="40" r="4.2" fill="${L.accent}" stroke="#fff3cc" stroke-width="1"/>`;
      // 이마 위 머리띠
      g += `<path d="M62,84 Q100,70 138,84 L138,92 Q100,80 62,92 Z" fill="${L.hairColor}" opacity="0.9"/>`;
    } else if (L.hat === 'bandana') {
      g += `<path d="M56,78 Q100,58 144,78 L144,96 Q100,78 56,96 Z" fill="${hatCol}" stroke="${shade(hatCol, -0.3)}" stroke-width="1.6"/>`;
      g += `<path d="M142,80 Q164,86 170,108 Q152,100 140,94 Z" fill="${hatCol}" stroke="${shade(hatCol, -0.3)}" stroke-width="1.4"/>`;
      g += `<path d="M62,86 Q100,70 138,86" stroke="url(#${uid}gold)" stroke-width="2" fill="none" opacity="0.85"/>`;
      g += `<path d="M70,60 Q100,40 130,60" stroke="${L.hairColor}" stroke-width="10" fill="none" stroke-linecap="round"/>`;
    } else if (L.hat === 'furhat') {
      g += `<path d="M66,72 Q100,40 134,72 Z" fill="${shade(hatCol, -0.1)}" stroke="#2a1a0c" stroke-width="1.6"/>`;
      g += `<path d="M52,78 Q100,56 148,78 L148,96 Q100,74 52,96 Z" fill="#d8c8a8" stroke="#8a7550" stroke-width="1.6"/>`;
      g += `<path d="M60,82 L64,94 M74,76 L77,90 M88,72 L90,86 M102,70 L102,84 M116,72 L114,86 M130,76 L127,90 M142,82 L138,94" stroke="#8a7550" stroke-width="1.6" opacity="0.8"/>`;
      g += `<path d="M128,46 Q158,26 180,10 Q164,44 140,62 Z" fill="${L.plume}" stroke="#6e1c14" stroke-width="1.4"/>`;
    }

    // 하단 그라데이션
    g += `<rect x="0" y="196" width="200" height="44" fill="url(#${uid}fade)"/>`;
    return { defs: g, look: L };
  }

  // v3.5 — 신규 장수 전용 엠블럼 초상화: 세력색 + 한자 문양 + 이름 (아틀라스에 없는 장수용 통일 카드)
  const EMBLEM_FNAME = { liubei: '촉', caocao: '위', sunquan: '오', yuanshao: '원소', gongsun: '공손', dongzhuo: '동탁', lvbu: '여포', liubiao: '유표', liuzhang: '유장', zhanglu: '장로', mateng: '마등', yuanshu: '원술', jiaozhi: '사섭', free: '재야' };
  function emblemPortraitSVG(id, off, fac) {
    const o = off || {};
    const fam = (o.faction && LOOK_BASE[o.faction]) ? o.faction : ((fac && LOOK_BASE[fac]) ? fac : 'free');
    const pal = LOOK_BASE[fam] || LOOK_BASE.free;
    const uid = 'em' + hash('emb' + id).toString(36);
    const han = (o.han || o.name || '英').slice(0, 1);
    const fname = EMBLEM_FNAME[fam] || '군웅';
    const nm = o.name || id;
    return `<svg class="pt-svg pt-emblem" viewBox="0 0 200 240" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${nm} 초상화">` +
      `<defs>` +
      `<linearGradient id="${uid}bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${shade(pal.bgA, 0.18)}"/><stop offset="1" stop-color="${pal.bgB}"/></linearGradient>` +
      `<radialGradient id="${uid}gl" cx="50%" cy="42%" r="62%"><stop offset="0" stop-color="${pal.accent}" stop-opacity="0.30"/><stop offset="1" stop-color="${pal.accent}" stop-opacity="0"/></radialGradient>` +
      `<linearGradient id="${uid}fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.78"/></linearGradient>` +
      `</defs>` +
      `<rect width="200" height="240" fill="url(#${uid}bg)"/><rect width="200" height="240" fill="url(#${uid}gl)"/>` +
      `<rect x="7" y="7" width="186" height="226" rx="10" fill="none" stroke="${pal.accent}" stroke-opacity="0.6" stroke-width="3"/>` +
      `<path d="M7 34 L34 7 M193 34 L166 7 M7 206 L34 233 M193 206 L166 233" stroke="${pal.accent}" stroke-opacity="0.45" stroke-width="2.5"/>` +
      `<circle cx="100" cy="104" r="62" fill="${pal.robeDark}" stroke="${pal.accent}" stroke-width="4"/>` +
      `<circle cx="100" cy="104" r="52" fill="none" stroke="${pal.accent}" stroke-opacity="0.55" stroke-width="2" stroke-dasharray="6 5"/>` +
      `<text x="100" y="131" text-anchor="middle" font-family="'Noto Serif CJK KR','Noto Sans CJK KR','Hahmlet',serif" font-size="82" font-weight="900" fill="${pal.accent}" stroke="${pal.robeDark}" stroke-width="2.5" paint-order="stroke">${han}</text>` +
      `<rect x="62" y="17" width="76" height="24" rx="12" fill="${pal.robe}" stroke="${pal.accent}" stroke-width="1.6"/>` +
      `<text x="100" y="34" text-anchor="middle" font-size="13.5" font-weight="900" fill="#fff6dc" letter-spacing="1">${fname}</text>` +
      `<rect x="0" y="180" width="200" height="60" fill="url(#${uid}fade)"/>` +
      `<text x="100" y="215" text-anchor="middle" font-size="30" font-weight="900" fill="#fff3d2" stroke="#0a0806" stroke-width="4.5" paint-order="stroke" letter-spacing="-0.5">${nm}</text>` +
      `<text x="100" y="233" text-anchor="middle" font-size="9.5" fill="${pal.accent}" letter-spacing="2">英傑三國 · ${han}</text>` +
      `</svg>`;
  }

  // v3.9 — 무명·적 병사·의뢰 장수 회화풍 초상화 (제미나이 생성 · 네임드 아틀라스와 같은 유화풍 흉상 · 300×360)
  //   · 적 병사: 병종(보병·창병·방패·기병·궁병)/이름(수비대장·…)/유형(산적·수적·이민족)으로 매핑
  //   · 마을 의뢰 무명 장수: 도적 유형(bandit/pirate/tribal) → 두목 초상
  //   · v3.5 엠블럼 카드로만 남아 있던 네임드 장수도 병종 계열(line)에 맞는 회화풍 초상화로 보여 준다
  const GENERIC_PORTRAITS = {
    infantry: 'assets/portraits/generic_infantry.webp',
    spear: 'assets/portraits/generic_spear.webp',
    archer: 'assets/portraits/generic_archer.webp',
    cavalry: 'assets/portraits/generic_cavalry.webp',
    shield: 'assets/portraits/generic_shield.webp',
    commander: 'assets/portraits/generic_commander.webp',
    bandit: 'assets/portraits/generic_bandit.webp',
    pirate: 'assets/portraits/generic_pirate.webp',
    tribal: 'assets/portraits/generic_tribal.webp',
    strategist: 'assets/portraits/generic_strategist.webp'
  };
  const GENERIC_BY_LINE = ['infantry', 'spear', 'shield', 'cavalry', 'cavalry', 'archer', 'archer', 'infantry', 'strategist', 'infantry', 'infantry'];
  // v4.3 — 신규 장수 77명(총 300명) 전용 공용 회화풍 초상화 매핑 (역할·진영에 맞는 10종 중 지정 — images 생성 없이 기존 자산 사용)
  const V43_PORTRAIT = {
    caozhi: 'strategist', caoxiu: 'cavalry', caorui: 'commander', xiahouba: 'cavalry', xinpi: 'strategist', chenqun: 'strategist',
    yangxiu: 'strategist', wangshuang: 'commander', tianyu: 'cavalry', qianzhao: 'cavalry', wangling: 'infantry', liushan: 'infantry',
    yangyi: 'strategist', chendao: 'spear', wuyi: 'cavalry', wuban: 'infantry', zhangyi2: 'shield', huoyi: 'infantry',
    lvkai: 'strategist', qiaozhou: 'strategist', luoxian: 'spear', machung: 'cavalry', lvfan: 'strategist', panjun: 'strategist',
    lvdai: 'commander', zhangwen: 'strategist', xuezong: 'strategist', shiyi_wu: 'strategist', zhuyi: 'cavalry', sunyi: 'cavalry',
    sunyu: 'cavalry', sunjiao: 'cavalry', xuyou: 'strategist', xunchen: 'strategist', gaogan: 'cavalry', yuanshang: 'cavalry',
    lvkuang: 'cavalry', lvxiang: 'cavalry', lisu: 'cavalry', niufu: 'cavalry', houcheng: 'cavalry', songxian: 'spear',
    chenglian: 'cavalry', liucong: 'infantry', wangcan: 'strategist', yiji: 'strategist', xianglang: 'strategist', fuxun: 'strategist',
    zhanghu: 'cavalry', chensheng: 'cavalry', denglong: 'spear', liugui: 'cavalry', dengxian: 'spear', wulan: 'cavalry',
    qiaorui: 'cavalry', chenlan: 'infantry', yuejiu: 'spear', lifeng: 'spear', yanxiang: 'strategist', shiyi: 'strategist',
    shiwu: 'infantry', shihui: 'cavalry', shier: 'spear', shiguang: 'cavalry', shiyou: 'strategist', yanxing: 'cavalry',
    chenggongying: 'strategist', gongsungong: 'strategist', beiyan: 'cavalry', zuoci: 'strategist', zhangjue: 'strategist', zhangbao2: 'strategist',
    zhangliang: 'spear', mengyou: 'tribal', mulu: 'tribal', wutugu: 'tribal', jinhuansanjie: 'tribal'
  };
  function genericPortraitKey(id, off) {
    const o = off || {};
    if (V43_PORTRAIT[id]) return V43_PORTRAIT[id];   // v4.3 신규 77명: 역할·진영별 지정 초상
    if (o.generic) {   // 마을 의뢰 무명 장수 — 유형별 두목 초상
      if (o.type === 'pirate') return 'pirate';
      if (o.type === 'tribal') return 'tribal';
      if (o.type === 'bandit') return 'bandit';
    }
    const nm = String(o.name || '');
    if (nm) {
      if (/대장/.test(nm) && !/부대장/.test(nm)) return 'commander';   // 수비대장·성문 수비대장·침공대장 (수비부대장은 병종 계열 초상)
      if (/괴수/.test(nm)) return /수적|해적/.test(nm) ? 'pirate' : 'bandit';
      if (/방패/.test(nm)) return 'shield';
      if (/궁수|궁기병/.test(nm)) return 'archer';
      if (/창병/.test(nm)) return 'spear';
      if (/기병|돌격병/.test(nm)) return 'cavalry';
      if (/졸개/.test(nm)) { const l0 = (o.line != null) ? o.line : 0; return GENERIC_BY_LINE[l0] || 'infantry'; }
      if (/해적|수적/.test(nm)) return 'pirate';
      if (/산적/.test(nm)) return 'bandit';
      if (/오환|선비|흉노|강족|이민족/.test(nm)) return 'tribal';
      if (/책사|모사|군사/.test(nm)) return 'strategist';
    }
    const ln = (o.line != null) ? o.line : null;
    if (ln != null && GENERIC_BY_LINE[ln]) return GENERIC_BY_LINE[ln];
    return null;
  }
  function genericPortraitHTML(id, off) {
    const k = genericPortraitKey(id, off);
    if (!k || !GENERIC_PORTRAITS[k]) return null;
    const nm = off && off.name ? off.name : '';
    return `<div class="pt-over pt-generic"><img src="${GENERIC_PORTRAITS[k]}" alt="${nm} 초상화"></div>`;
  }
  // (v3.9 회화풍 무명 초상화 매핑은 아래 root.YGArt로 내보낸다)

  // 외부 override(제미나이 초상화 등) 지원 — v2.1: 개별 이미지(문자열) + 스프라이트 아틀라스([atlas, col, row])
  function portraitSVG(id, off) {
    const art = root.YG_ART || {};
    const ov = (art.portraits && art.portraits[id]) || null;
    if (typeof ov === 'string' && ov.indexOf('emblem:') === 0) {
      // v3.9 — 예전 엠블럼 카드 장수도 회화풍 무명 초상화가 있으면 그것을 보여 준다 (없으면 엠블럼 폴백)
      const gh = genericPortraitHTML(id, off);
      if (gh) return gh;
      return emblemPortraitSVG(id, off, ov.slice(7));
    }
    if (typeof ov === 'string') {
      return `<div class="pt-over"><img src="${ov}" alt=""></div>`;
    }
    if (ov && ov.length === 3 && art.atlas && art.atlas.files) {
      const A = art.atlas;
      const file = A.files[ov[0]];
      if (file) {
        const tw = A.tileW || 300, th = A.tileH || 360;
        const aw = A.imageW || (A.cols || 5) * tw, ah = A.imageH || (A.rows || 4) * th;
        const vx = ov[1] * tw, vy = ov[2] * th;
        return `<svg class="pt-svg pt-atlas" viewBox="${vx} ${vy} ${tw} ${th}" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${off ? off.name : id} 초상화">` +
          `<image href="${file}" x="0" y="0" width="${aw}" height="${ah}" preserveAspectRatio="none"/></svg>`;
      }
    }
    // v3.9 — 아틀라스에 없는 무명 장수·적 병사 → 회화풍 초상화 (매핑이 없으면 기존 절차형 SVG 폴백)
    const gh2 = genericPortraitHTML(id, off);
    if (gh2) return gh2;
    const L = getLook(id, off);
    const p = portraitParts(id, off);
    return `<svg class="pt-svg" viewBox="0 0 200 240" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${off ? off.name : id} 초상화">${p.defs}</svg>`;
  }

  // ---- SD 병종 스프라이트 (viewBox 0 0 64 64) ----
  function unitSpriteSVG(unit) {
    const off = unit.officerId ? (root.OFF ? root.OFF[unit.officerId] : null) : null;
    let key = unit.faction || (off && off.faction) || 'free';
    if (key === 'free' && off && off.type) key = off.type;
    const pal = LOOK_BASE[key] || LOOK_BASE.free;
    const robe = pal.robe, dark = pal.robeDark, acc = pal.accent;
    const line = unit.line || 0, tier = unit.tier || 1;
    const mounted = line === 3 || line === 4 || line === 6 || !!unit.duelMount;
    const wsel = unit.duelMount ? ((line === 3) ? 3 : ((line === 5 || line === 6) ? 6 : 4)) : line;
    const uid = 's' + hash((unit.officerId || unit.name || 'x') + line + tier).toString(36);
    let g = '<defs>' +
      `<linearGradient id="${uid}t" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${shade(robe, 0.18)}"/><stop offset="1" stop-color="${dark}"/></linearGradient>` +
      `<linearGradient id="${uid}m" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e8edf3"/><stop offset="0.6" stop-color="#9aa5b3"/><stop offset="1" stop-color="#5b6676"/></linearGradient>` +
      `<linearGradient id="${uid}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe9a8"/><stop offset="1" stop-color="#b88a34"/></linearGradient>` +
      '</defs>';
    g += `<ellipse cx="32" cy="59" rx="19" ry="4.2" fill="#000" opacity="0.38"/>`;

    if (line === 7) {
      // 투석차 계열
      const wood = '#7a4d27', woodD = '#4a2c12';
      g += `<rect x="8" y="46" width="48" height="8" rx="3" fill="${wood}" stroke="${woodD}" stroke-width="1.6"/>`;
      g += `<circle cx="17" cy="55" r="5.5" fill="${woodD}" stroke="#c9a24b" stroke-width="1.8"/><circle cx="47" cy="55" r="5.5" fill="${woodD}" stroke="#c9a24b" stroke-width="1.8"/>`;
      g += `<path d="M14,46 L46,18 L52,22 L22,46 Z" fill="${wood}" stroke="${woodD}" stroke-width="1.6"/>`;
      g += `<path d="M46,18 L54,10" stroke="#d9b25f" stroke-width="3" stroke-linecap="round"/>`;
      g += `<path d="M48,6 a7,7 0 0 1 12,10 Z" fill="#c4cbd6" stroke="#5b6676" stroke-width="1.4"/>`;
      g += `<rect x="30" y="36" width="16" height="12" rx="2" fill="${shade(robe, -0.1)}" stroke="url(#${uid}g)" stroke-width="1.4"/>`;
      g += `<path d="M40,36 L40,22" stroke="${woodD}" stroke-width="3"/>`;
      g += `<path d="M40,22 L56,16 L56,24 Z" fill="${acc}"/>`;
      if (tier >= 2) g += `<circle cx="40" cy="22" r="3" fill="url(#${uid}g)"/>`;
    } else if (mounted) {
      // 말
      const horse = line === 4 ? '#5a3a22' : '#7a5230';
      const mane = line === 4 ? '#2a1a0e' : '#3a220e';
      g += `<path d="M10,42 Q4,46 6,56" stroke="${mane}" stroke-width="4" fill="none" stroke-linecap="round"/>`;
      g += `<rect x="14" y="40" width="32" height="13" rx="6.5" fill="${horse}"/>`;
      g += `<rect x="18" y="50" width="5" height="10" rx="2" fill="${horse}"/><rect x="37" y="50" width="5" height="10" rx="2" fill="${horse}"/>`;
      g += `<path d="M42,42 L50,29 L58,31 L56,40 L48,48 Z" fill="${horse}"/>`;
      g += `<path d="M50,29 L47,23 L52,26 L54,22 L56,30 Z" fill="${mane}"/>`;
      g += `<circle cx="52" cy="34" r="1.4" fill="#100a06"/>`;
      g += `<rect x="22" y="39" width="18" height="6" rx="2" fill="${acc}" opacity="0.85"/>`;
      // 기수
      g += `<rect x="24" y="30" width="17" height="16" rx="5" fill="url(#${uid}t)" stroke="url(#${uid}g)" stroke-width="1.4"/>`;
      g += `<circle cx="33" cy="21" r="9.5" fill="#e7bc93" stroke="#8a5f3c" stroke-width="1.2"/>`;
      g += `<path d="M23,20 C23,11 28,7 33,7 C39,7 43,11 43,20 L40,19 C38,14 35,12 33,12 C30,12 27,14 26,19 Z" fill="url(#${uid}m)" stroke="#4a5563" stroke-width="1.2"/>`;
      g += `<path d="M23,19 L43,19 L43,22 L23,22 Z" fill="url(#${uid}g)"/>`;
      g += `<circle cx="29" cy="23" r="1.3" fill="#20140c"/><circle cx="37" cy="23" r="1.3" fill="#20140c"/>`;
      if (wsel === 4) {
        // 창 돌격
        g += `<path d="M44,36 L58,8" stroke="#6b4a24" stroke-width="2.6" stroke-linecap="round"/>`;
        g += `<path d="M57,10 L63,2 L60,13 Z" fill="#dfe6ef" stroke="#5b6676" stroke-width="1"/>`;
      } else if (wsel === 3) {
        // 검
        g += `<path d="M43,34 L56,14" stroke="#d7dee8" stroke-width="3" stroke-linecap="round"/><path d="M42,31 L47,37" stroke="url(#${uid}g)" stroke-width="2.2"/>`;
      } else {
        // 궁기병: 활
        g += `<path d="M46,18 Q58,30 46,44" stroke="#6b4a24" stroke-width="2.4" fill="none"/><path d="M46,18 L46,44" stroke="#e8e2cf" stroke-width="1"/>`;
      }
      if (tier >= 2) g += `<path d="M23,21 C21,12 28,4 33,4 C39,4 45,12 43,21 L40,20 C39,13 36,10 33,10 C29,10 27,13 26,20 Z" fill="url(#${uid}g)" opacity="0.9"/>`;
      if (tier >= 3) g += `<path d="M33,6 L33,0 M29,3 L37,3" stroke="url(#${uid}g)" stroke-width="2.4" stroke-linecap="round"/>`;
    } else {
      // 보병 계열
      g += `<rect x="23" y="48" width="7" height="11" rx="2.5" fill="${dark}"/><rect x="34" y="48" width="7" height="11" rx="2.5" fill="${dark}"/>`;
      g += `<path d="M21,34 Q21,28 27,28 L37,28 Q43,28 43,34 L42,49 Q32,53 22,49 Z" fill="url(#${uid}t)" stroke="url(#${uid}g)" stroke-width="1.5"/>`;
      g += `<path d="M22,40 L42,40" stroke="url(#${uid}g)" stroke-width="1.6" opacity="0.85"/>`;
      // 팔
      g += `<path d="M21,34 Q15,38 16,45" stroke="url(#${uid}t)" stroke-width="6" fill="none" stroke-linecap="round"/>`;
      g += `<path d="M43,34 Q49,38 48,45" stroke="url(#${uid}t)" stroke-width="6" fill="none" stroke-linecap="round"/>`;
      // 머리
      g += `<circle cx="32" cy="20" r="10.5" fill="#e9be95" stroke="#8a5f3c" stroke-width="1.2"/>`;
      g += `<circle cx="28" cy="21" r="1.5" fill="#1d120b"/><circle cx="36" cy="21" r="1.5" fill="#1d120b"/>`;
      if (line === 8) {
        // 책사 모자
        g += `<path d="M21,16 L23,6 Q32,0 41,6 L43,16 Z" fill="#1b2029" stroke="url(#${uid}g)" stroke-width="1.4"/>`;
        g += `<rect x="20" y="13" width="24" height="4" rx="1.5" fill="url(#${uid}g)"/>`;
        // 깃선
        g += `<path d="M42,42 Q54,36 56,24 Q48,30 42,34 Z" fill="#f6f1e2" stroke="#b9b09a" stroke-width="1"/>`;
        g += `<path d="M44,46 L52,56" stroke="#6b4a24" stroke-width="2.4" stroke-linecap="round"/>`;
      } else if (line === 2) {
        // 방패 + 검
        g += `<rect x="12" y="30" width="16" height="22" rx="4" fill="url(#${uid}m)" stroke="url(#${uid}g)" stroke-width="1.8"/>`;
        g += `<circle cx="20" cy="41" r="3.4" fill="url(#${uid}g)"/>`;
        g += `<path d="M46,36 L56,20" stroke="#d7dee8" stroke-width="3" stroke-linecap="round"/>`;
        g += `<path d="M22,20 C22,12 27,8 32,8 C38,8 42,12 42,20 Z" fill="url(#${uid}m)" stroke="#4a5563" stroke-width="1.2"/>`;
      } else if (line === 5) {
        // 궁병
        g += `<path d="M46,18 Q60,32 46,46" stroke="#6b4a24" stroke-width="2.6" fill="none"/><path d="M46,18 L46,46" stroke="#e8e2cf" stroke-width="1"/>`;
        g += `<path d="M46,32 L57,32" stroke="#d7dee8" stroke-width="1.8"/><path d="M57,32 L53,29 L53,35 Z" fill="#d7dee8"/>`;
        g += `<path d="M22,20 C22,12 27,8 32,8 C38,8 42,12 42,20 Z" fill="${acc}" stroke="${shade(acc, -0.35)}" stroke-width="1.2"/>`;
      } else if (line === 9) {
        // 무도가 주먹
        g += `<circle cx="14" cy="45" r="5.5" fill="url(#${uid}m)" stroke="url(#${uid}g)" stroke-width="1.6"/><circle cx="50" cy="45" r="5.5" fill="url(#${uid}m)" stroke="url(#${uid}g)" stroke-width="1.6"/>`;
        g += `<path d="M22,18 Q32,12 42,18" stroke="${acc}" stroke-width="3" fill="none"/>`;
      } else if (line === 1) {
        // 창
        g += `<path d="M50,44 L44,6" stroke="#6b4a24" stroke-width="2.8" stroke-linecap="round"/>`;
        g += `<path d="M44,8 L42,0 L47,5 Z" fill="#dfe6ef" stroke="#5b6676" stroke-width="1"/>`;
        g += `<path d="M22,20 C22,12 27,8 32,8 C38,8 42,12 42,20 Z" fill="url(#${uid}m)" stroke="#4a5563" stroke-width="1.2"/>`;
        g += `<rect x="21" y="18" width="22" height="3" rx="1" fill="url(#${uid}g)"/>`;
      } else if (line === 10) {
        // 수송병: 보급 수레(자루·깃발)를 미는 일꾼
        g += `<rect x="24" y="48" width="7" height="11" rx="2.5" fill="${dark}"/><rect x="34" y="48" width="7" height="11" rx="2.5" fill="${dark}"/>`;
        g += `<path d="M21,34 Q21,28 27,28 L37,28 Q43,28 43,34 L42,49 Q32,53 22,49 Z" fill="url(#${uid}t)" stroke="url(#${uid}g)" stroke-width="1.5"/>`;
        g += `<circle cx="32" cy="20" r="9.5" fill="#e9be95" stroke="#8a5f3c" stroke-width="1.2"/>`;
        g += `<circle cx="28.5" cy="21" r="1.4" fill="#1d120b"/><circle cx="35.5" cy="21" r="1.4" fill="#1d120b"/>`;
        g += `<path d="M22,17 Q32,8 42,17 Z" fill="${acc}" stroke="${shade(acc, -0.35)}" stroke-width="1.2"/>`;
        // 수레
        g += `<rect x="40" y="40" width="22" height="13" rx="2.5" fill="#8a5a2c" stroke="#4a2c12" stroke-width="1.4"/>`;
        g += `<circle cx="45" cy="54" r="4.6" fill="#4a2c12" stroke="#c9a24b" stroke-width="1.6"/><circle cx="58" cy="54" r="4.6" fill="#4a2c12" stroke="#c9a24b" stroke-width="1.6"/>`;
        g += `<path d="M44,40 Q50,30 57,40 Z" fill="#e2cf9a" stroke="#8a7550" stroke-width="1.2"/>`;
        g += `<circle cx="50" cy="35" r="3.4" fill="#f2e3b4" stroke="#8a7550" stroke-width="1"/><circle cx="56" cy="36" r="3" fill="#f2e3b4" stroke="#8a7550" stroke-width="1"/>`;
        g += `<path d="M60,40 L60,24 L54,28 L60,31 Z" fill="${acc}" stroke="${shade(acc, -0.3)}" stroke-width="1"/>`;
        if (tier >= 2) g += `<path d="M41,44 L61,44" stroke="url(#${uid}g)" stroke-width="1.6"/>`;
        if (tier >= 3) g += `<circle cx="51" cy="47" r="3" fill="url(#${uid}g)"/>`;
      } else {
        // 단병(검)
        g += `<path d="M47,36 L56,18" stroke="#dfe6ef" stroke-width="3.4" stroke-linecap="round"/><path d="M43,35 L50,40" stroke="url(#${uid}g)" stroke-width="2.4"/>`;
        g += `<path d="M22,20 C22,12 27,8 32,8 C38,8 42,12 42,20 Z" fill="url(#${uid}m)" stroke="#4a5563" stroke-width="1.2"/>`;
        g += `<rect x="21" y="18" width="22" height="3" rx="1" fill="url(#${uid}g)"/>`;
      }
      if (tier >= 3) g += `<circle cx="32" cy="37" r="3" fill="url(#${uid}g)"/>`;
    }
    if (unit.commander) g += `<path d="M51,7 L54,13 L60,13 L55,17 L57,23 L51,19 L45,23 L47,17 L42,13 L48,13 Z" fill="#ffd75e" stroke="#7a4d10" stroke-width="1"/>`;
    const body = unit.side === 'enemy' ? `<g transform="translate(64,0) scale(-1,1)">${g}</g>` : g;
    return `<svg class="u-svg" viewBox="0 0 64 64" aria-hidden="true">${body}</svg>`;
  }

  // ---- 성 아이콘 (지도용, viewBox 0 0 64 60) ----
  function castleSVG(color, opts) {
    const o = opts || {};
    const dark = shade(color, -0.45);
    const uid = 'c' + hash(color + (o.id || '')).toString(36);
    let g = `<defs><linearGradient id="${uid}r" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5a7fa8"/><stop offset="1" stop-color="#263a55"/></linearGradient></defs>`;
    // 성벽
    g += `<rect x="8" y="30" width="48" height="24" fill="#b8a98c" stroke="#5b4a30" stroke-width="1.6"/>`;
    for (let i = 0; i < 6; i++) g += `<rect x="${9 + i * 8}" y="26" width="5" height="5" fill="#c9b998" stroke="#5b4a30" stroke-width="1"/>`;
    // 성문
    g += `<path d="M25,54 L25,42 Q32,34 39,42 L39,54 Z" fill="#2a1a0f"/>`;
    // 망루 지붕
    g += `<path d="M14,30 Q32,12 50,30 Z" fill="url(#${uid}r)" stroke="${dark}" stroke-width="1.6"/>`;
    g += `<path d="M10,30 L54,30" stroke="${dark}" stroke-width="2.4" stroke-linecap="round"/>`;
    g += `<path d="M22,30 Q32,16 42,30 Z" fill="url(#${uid}r)" stroke="${dark}" stroke-width="1.4"/>`;
    g += `<rect x="28" y="34" width="8" height="5" fill="${color}" stroke="${dark}" stroke-width="1"/>`;
    // 깃발
    g += `<path d="M32,14 L32,2 L46,6 L32,10 Z" fill="${color}" stroke="${dark}" stroke-width="1.3"/>`;
    if (o.player) g += `<circle cx="32" cy="30" r="30" fill="none" stroke="#ffe27a" stroke-width="2" stroke-dasharray="5 4" opacity="0.9"/>`;
    return `<svg viewBox="0 0 64 60" class="castle-svg" aria-hidden="true">${g}</svg>`;
  }

  // ---- 마을 주민 SD (걸어 다니는 주민) ----
  function villagerSVG(look, i) {
    const sets = [
      { robe: '#b5672f', robeD: '#6b3714', hat: '#3a2a1a', hatType: 'straw' },
      { robe: '#2f6f8a', robeD: '#173d4d', hat: '#e6d7a8', hatType: 'cap' },
      { robe: '#6f8a3a', robeD: '#3b4d1a', hat: '#5a3a18', hatType: 'bun' },
      { robe: '#8a3f52', robeD: '#4d1f2b', hat: '#d9b25f', hatType: 'cap' }
    ];
    const s = sets[(look + (i || 0)) % sets.length];
    const uid = 'v' + ((look || 0) * 7 + (i || 0));
    let g = `<defs><linearGradient id="${uid}r" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${shade(s.robe, 0.15)}"/><stop offset="1" stop-color="${s.robeD}"/></linearGradient></defs>`;
    g += `<ellipse cx="16" cy="30" rx="9" ry="2.2" fill="#000" opacity="0.32"/>`;
    g += `<path class="v-leg l" d="M13,23 L12,29" stroke="${s.robeD}" stroke-width="3.2" stroke-linecap="round"/><path class="v-leg r" d="M19,23 L20,29" stroke="${s.robeD}" stroke-width="3.2" stroke-linecap="round"/>`;
    g += `<path d="M9,17 Q9,12 14,12 L18,12 Q23,12 23,17 L23,24 Q16,27 9,24 Z" fill="url(#${uid}r)" stroke="${shade(s.robeD, -0.2)}" stroke-width="1"/>`;
    g += `<path class="v-arm l" d="M9,15 Q5,19 7,23" stroke="url(#${uid}r)" stroke-width="3" fill="none" stroke-linecap="round"/><path class="v-arm r" d="M23,15 Q27,19 25,23" stroke="url(#${uid}r)" stroke-width="3" fill="none" stroke-linecap="round"/>`;
    g += `<circle cx="16" cy="8" r="5.4" fill="#ecc49b" stroke="#8a5f3c" stroke-width="0.9"/>`;
    g += `<circle cx="14" cy="8.6" r="0.9" fill="#1d120b"/><circle cx="18" cy="8.6" r="0.9" fill="#1d120b"/>`;
    if (s.hatType === 'straw') g += `<path d="M7,6 L16,0 L25,6 Q16,8 7,6 Z" fill="${s.hat}" stroke="#1f1409" stroke-width="0.8"/>`;
    else if (s.hatType === 'cap') g += `<path d="M10,5 Q16,-1 22,5 Z" fill="${s.hat}" stroke="#6e5a2a" stroke-width="0.8"/>`;
    else g += `<circle cx="16" cy="2.6" r="2.4" fill="${s.hat}"/>`;
    return `<svg class="vil-svg" viewBox="0 0 32 32" aria-hidden="true">${g}</svg>`;
  }

  // ---- 병종 계열 엠블럼 (병종 전환 선택용) ----
  function classSVG(lineId) {
    const map = {
      inf: `<path d="M16,28 L16,6" stroke="#c8d2de" stroke-width="3" stroke-linecap="round"/><path d="M11,14 L21,10" stroke="#d9ae52" stroke-width="3"/><rect x="9" y="20" width="14" height="7" rx="2" fill="#5f7fae" stroke="#e0bd6a"/>`,
      spear: `<path d="M8,28 L24,6" stroke="#8a5a2c" stroke-width="2.4" stroke-linecap="round"/><path d="M23,8 L27,2 L25,11 Z" fill="#dfe6ef"/><path d="M10,16 L22,22" stroke="#d9ae52" stroke-width="3"/>`,
      shield: `<rect x="8" y="6" width="16" height="20" rx="4" fill="#7f93ab" stroke="#e0bd6a" stroke-width="2"/><circle cx="16" cy="16" r="4" fill="#e0bd6a"/>`,
      cav: `<path d="M6,22 Q6,14 14,14 L22,14 L27,9 L29,15 L25,23 L14,23 L8,28 Z" fill="#8a5a30"/><rect x="12" y="6" width="8" height="9" rx="3" fill="#3d74d8"/><circle cx="16" cy="4" r="3.4" fill="#ecc49b"/>`,
      cav2: `<path d="M6,22 Q6,14 14,14 L22,14 L27,9 L29,15 L25,23 L14,23 L8,28 Z" fill="#4a2c12"/><path d="M26,4 L20,26" stroke="#c8d2de" stroke-width="2.4"/><circle cx="16" cy="4" r="3.4" fill="#ecc49b"/>`,
      bow: `<path d="M10,5 Q28,16 10,27" stroke="#8a5a2c" stroke-width="2.8" fill="none"/><path d="M10,5 L10,27" stroke="#efe7cf" stroke-width="1"/><path d="M10,16 L25,16" stroke="#c8d2de" stroke-width="2"/><path d="M25,16 L20,13 L20,19 Z" fill="#c8d2de"/>`,
      bowc: `<path d="M6,22 Q6,14 14,14 L22,14 L26,10 L28,15 L24,23 L14,23 L8,28 Z" fill="#7a5230"/><path d="M18,6 Q26,14 18,22" stroke="#8a5a2c" stroke-width="2.2" fill="none"/>`,
      siege: `<rect x="5" y="20" width="22" height="6" rx="2" fill="#8a5a2c"/><circle cx="9" cy="27" r="3" fill="#4a2c12" stroke="#c9a24b"/><circle cx="23" cy="27" r="3" fill="#4a2c12" stroke="#c9a24b"/><path d="M8,20 L20,6 L24,8 L12,20 Z" fill="#a06a34"/><circle cx="24" cy="6" r="3" fill="#c8d2de"/>`,
      strat: `<path d="M16,6 Q22,10 26,4 Q26,18 16,24 Q6,18 6,4 Q10,10 16,6 Z" fill="#f4efe0" stroke="#b9b09a"/><path d="M16,24 L16,30" stroke="#8a5a2c" stroke-width="2.4"/><circle cx="16" cy="18" r="3" fill="#7a3ea0"/>`,
      martial: `<circle cx="11" cy="18" r="6" fill="#c8d2de" stroke="#e0bd6a" stroke-width="1.6"/><circle cx="21" cy="18" r="6" fill="#c8d2de" stroke="#e0bd6a" stroke-width="1.6"/><path d="M8,8 Q16,3 24,8" stroke="#c9402f" stroke-width="2.6" fill="none"/>`,
      supply: `<rect x="5" y="14" width="20" height="10" rx="2" fill="#8a5a2c" stroke="#4a2c12"/><circle cx="9" cy="27" r="3" fill="#4a2c12" stroke="#c9a24b"/><circle cx="22" cy="27" r="3" fill="#4a2c12" stroke="#c9a24b"/><path d="M8,14 Q12,6 18,14 Z" fill="#e2cf9a"/><path d="M25,14 L25,4 L19,8 L25,10 Z" fill="#4fae6a"/>`
    };
    return `<svg class="cls-emb" viewBox="0 0 32 32" aria-hidden="true">${map[lineId] || map.inf}</svg>`;
  }

  root.YGArt = { hash, mulberry, shade, LOOK_BASE, LOOK_OVERRIDE, getLook, portraitSVG, emblemPortraitSVG, unitSpriteSVG, castleSVG, villagerSVG, classSVG, GENERIC_PORTRAITS, GENERIC_BY_LINE, genericPortraitKey };
})(window);
