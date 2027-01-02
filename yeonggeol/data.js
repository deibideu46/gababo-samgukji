/* ============================================================
   가바보영걸삼국 — 데이터 (v2.2)
   시나리오 7종 · 도시 4단계 42성 · 병종 11계열×3단계=33종 · 장수 300명 (v4.4)
   병종별 고유 승급재료(2차/3차) · 레벨별 책략 해금·3단계 진화 · 재설계 상성
   양측 본진(HQ) · (v2.4: 30종 육각 전장은 maps-data.js · 아래 16×11 맵은 호환용 구 데이터) · 계절
   ============================================================ */
(function (root) {
  'use strict';
  const YG = root.YG = root.YG || {};
  YG.VERSION = 'v4.16';
  YG.GAME_TITLE = '가바보영걸삼국';
  YG.START = { year: 194, month: 1, gold: 1200 };
  YG.MAX_TURNS = 60;
  YG.ACTIONS_PER_MONTH = 3;
  YG.MAX_ATTACKERS = 6;
  YG.MAX_DEFENDERS = 10;
  // v4.7 — 월드맵 논리 캔버스(1620×1632 = 기존 1080×1088의 1.5배). 도시 좌표(x%,y%)는 그대로 두고 캔버스만 넓혀
  //   같은 배율에서도 도시 간 픽셀 간격이 넓어져 옹기종기 뭉치지 않는다. (map-bg.jpg 1080×1088을 캔버스에 맞춰 늘려 그린다)
  YG.MAP_CANVAS = { w: 1620, h: 1632, baseW: 1080, baseH: 1088 };

  // 도시 규모 4단계: 소도시(1) → 중소도시(2) → 중도시(3) → 대도시(4)
  YG.SIZES = {
    '소도시':   { rank: 1, devFactor: 1.20, income: 90,  incomeDev: 4, garrison: 2, color: '#9fb8a6', badge: '소' },
    '중소도시': { rank: 2, devFactor: 1.00, income: 160, incomeDev: 5, garrison: 3, color: '#7fc0a0', badge: '중소' },
    '중도시':   { rank: 3, devFactor: 0.78, income: 250, incomeDev: 6, garrison: 4, color: '#e0bd6a', badge: '중' },
    '대도시':   { rank: 4, devFactor: 0.62, income: 380, incomeDev: 7, garrison: 5, color: '#ff9d6a', badge: '대' }
  };
  YG.SIZE_ORDER = ['소도시', '중소도시', '중도시', '대도시'];

  YG.FACTIONS = {
    liubei:   { id: 'liubei',   name: '유비군',   lord: 'liubei',   color: '#3fae6a', dark: '#154a2c', light: '#8fe3ac' },
    caocao:   { id: 'caocao',   name: '조조군',   lord: 'caocao',   color: '#3d74d8', dark: '#14295a', light: '#8fb3ff' },
    yuanshao: { id: 'yuanshao', name: '원소군',   lord: 'yuanshao', color: '#d6b13c', dark: '#4d3c0c', light: '#ffe289' },
    gongsun:  { id: 'gongsun',  name: '공손찬군', lord: 'gongsunzan', color: '#a9bccb', dark: '#33414e', light: '#e2eef7' },
    dongzhuo: { id: 'dongzhuo', name: '동탁군',   lord: 'dongzhuo', color: '#c8433e', dark: '#4a1210', light: '#ff9a8f' },
    lvbu:     { id: 'lvbu',     name: '여포군',   lord: 'lvbu',     color: '#9a4fd0', dark: '#33164d', light: '#d9b3ff' },
    liubiao:  { id: 'liubiao',  name: '유표군',   lord: 'liubiao',  color: '#8a63d2', dark: '#2e1c55', light: '#c8adff' },
    sunquan:  { id: 'sunquan',  name: '손권군',   lord: 'sunquan',  color: '#e08334', dark: '#4f2708', light: '#ffbd82' },
    liuzhang: { id: 'liuzhang', name: '유장군',   lord: 'liuzhang', color: '#2fa7a0', dark: '#0c3836', light: '#8fe6df' },
    zhanglu:  { id: 'zhanglu',  name: '장로군',   lord: 'zhanglu',  color: '#9aa03f', dark: '#35380e', light: '#dbe38a' },
    mateng:   { id: 'mateng',   name: '마등군',   lord: 'mateng',   color: '#b07a3a', dark: '#3e2810', light: '#ffd39a' },
    yuanshu:  { id: 'yuanshu',  name: '원술군',   lord: 'yuanshu',  color: '#c96a8a', dark: '#4a1f30', light: '#ffb8d0' },
    jiaozhi:  { id: 'jiaozhi',  name: '사섭군',   lord: 'shixie',   color: '#4f9ab0', dark: '#163a46', light: '#a8e6f5' },
    free:     { id: 'free',     name: '재야',     lord: null,       color: '#9c9c9c', dark: '#3a3a3a', light: '#d8d8d8' }
  };

  // ------------------------------------------------------------
  //  42성 · 규모 4단계 (대도시 8 · 중도시 12 · 중소도시 12 · 소도시 10)
  //  중국 지도(map-bg.jpg 1080×1088) 위 실제 지리에 맞춘 좌표(x%,y%)
  // ------------------------------------------------------------
  YG.CASTLES = [
    // --- 유주·하북 (8)
    { id: 'beiping',   name: '북평', han: '北平', size: '중도시',   owner: 'gongsun',  dev: 16, x: 78.0, y: 17.0, adj: ['yangping', 'daixian', 'nanpi'],              note: '요동 서쪽 변경의 성' },
    { id: 'yangping',  name: '양평', han: '襄平', size: '중소도시', owner: 'gongsun',  dev: 20, x: 87.0, y: 12.0, adj: ['beiping'],                                    note: '동북 방면의 작은 성' },
    { id: 'daixian',   name: '대현', han: '代縣', size: '중소도시', owner: 'yuanshao', dev: 16, x: 56.0, y: 15.0, adj: ['beiping', 'jinyang'],                         note: '새외 변경의 군사 요지' },
    { id: 'jinyang',   name: '진양', han: '晉陽', size: '중도시',   owner: 'yuanshao', dev: 20, x: 54.0, y: 28.0, adj: ['daixian', 'up', 'luoyang'],                   note: '병주의 중심 성' },
    { id: 'nanpi',     name: '남피', han: '南皮', size: '중도시',   owner: 'yuanshao', dev: 20, x: 70.0, y: 27.0, adj: ['beiping', 'up', 'pingyuan'],                  note: '하북 동쪽의 성' },
    { id: 'up',        name: '업',   han: '鄴',   size: '대도시',   owner: 'yuanshao', dev: 12, x: 60.0, y: 34.0, adj: ['jinyang', 'nanpi', 'pingyuan', 'fuyang', 'jinliu'], note: '하북 최고의 대도시' },
    { id: 'pingyuan',  name: '평원', han: '平原', size: '중도시',   owner: 'yuanshao', dev: 18, x: 67.5, y: 35.5, adj: ['nanpi', 'up', 'beihai', 'fuyang'],            note: '청주의 곡창 지대' },
    { id: 'beihai',    name: '북해', han: '北海', size: '중소도시', owner: 'yuanshao', dev: 18, x: 79.0, y: 38.0, adj: ['pingyuan', 'xiaopei', 'xiabi'],               note: '산동반도 서쪽의 성' },
    // --- 중원 (5)
    { id: 'fuyang',    name: '복양', han: '濮陽', size: '중도시',   owner: 'caocao',   dev: 18, x: 60.0, y: 42.0, adj: ['up', 'pingyuan', 'jinliu', 'xiaopei'],        note: '황하를 굽어보는 요충' },
    { id: 'jinliu',    name: '진류', han: '陳留', size: '중도시',   owner: 'caocao',   dev: 20, x: 53.0, y: 43.0, adj: ['up', 'fuyang', 'luoyang', 'xuchang'],         note: '중원으로 통하는 길목' },
    { id: 'luoyang',   name: '낙양', han: '洛陽', size: '대도시',   owner: 'dongzhuo', dev: 16, x: 44.0, y: 43.0, adj: ['jinliu', 'jinyang', 'changan', 'wancheng', 'xuchang'], note: '옛 도읍의 대도시' },
    { id: 'xuchang',   name: '허창', han: '許昌', size: '대도시',   owner: 'caocao',   dev: 18, x: 54.0, y: 50.0, adj: ['jinliu', 'luoyang', 'wancheng', 'xuzhou', 'shouchun'], note: '조조의 본거지' },
    { id: 'wancheng',  name: '완',   han: '宛',   size: '중도시',   owner: 'yuanshu',  dev: 18, x: 47.0, y: 51.0, adj: ['luoyang', 'xuchang', 'xinye', 'xiangyang'],   note: '남양의 중심 성' },
    // --- 서주·회남 (4)
    { id: 'xuzhou',    name: '서주', han: '徐州', size: '대도시',   owner: 'liubei',   dev: 22, x: 66.5, y: 48.5, adj: ['xuchang', 'xiaopei', 'xiabi', 'shouchun'],    note: '유비의 본거지' },
    { id: 'xiabi',     name: '하비', han: '下邳', size: '중도시',   owner: 'liubei',   dev: 20, x: 74.0, y: 45.0, adj: ['beihai', 'xiaopei', 'xuzhou', 'shouchun'],    note: '서주 동쪽의 성' },
    { id: 'xiaopei',   name: '소패', han: '小沛', size: '중소도시', owner: 'liubei',   dev: 18, x: 68.5, y: 42.0, adj: ['fuyang', 'beihai', 'xuzhou', 'xiabi'],        note: '서주 북쪽의 작은 성' },
    { id: 'shouchun',  name: '수춘', han: '壽春', size: '중도시',   owner: 'yuanshu',  dev: 20, x: 67.5, y: 55.5, adj: ['xuchang', 'xuzhou', 'xiabi', 'hefei'],        note: '회남의 중심 성' },
    // --- 강동·강회 (5)
    { id: 'hefei',     name: '합비', han: '合肥', size: '중도시',   owner: 'yuanshu',  dev: 18, x: 72.5, y: 60.5, adj: ['shouchun', 'lujiang', 'jianye'],              note: '유수와 강을 막는 요새' },
    { id: 'lujiang',   name: '여강', han: '廬江', size: '중소도시', owner: 'yuanshu',  dev: 16, x: 68.5, y: 65.5, adj: ['hefei', 'jianye', 'shishang', 'jiangxia'],     note: '강회 남쪽의 성' },
    { id: 'jianye',    name: '건업', han: '建業', size: '대도시',   owner: 'sunquan',  dev: 12, x: 83.0, y: 58.0, adj: ['hefei', 'lujiang', 'wujun'],                  note: '강동 손권의 도읍' },
    { id: 'wujun',     name: '오',   han: '吳',   size: '중소도시', owner: 'sunquan',  dev: 18, x: 85.0, y: 64.0, adj: ['jianye', 'kuaiji'],                           note: '오군의 중심 성' },
    { id: 'kuaiji',    name: '회계', han: '會稽', size: '소도시',   owner: 'sunquan',  dev: 18, x: 85.0, y: 71.0, adj: ['wujun', 'yuzhang'],                           note: '강동 남쪽의 작은 성' },
    // --- 형주 (10)
    { id: 'xiangyang', name: '양양', han: '襄陽', size: '대도시',   owner: 'liubiao',  dev: 16, x: 56.0, y: 56.0, adj: ['wancheng', 'xinye', 'jiangling', 'hanzhong'],  note: '형주의 대도시' },
    { id: 'xinye',     name: '신야', han: '新野', size: '중소도시', owner: 'liubiao',  dev: 16, x: 50.0, y: 58.5, adj: ['wancheng', 'xiangyang'],                       note: '양양 북쪽의 작은 성' },
    { id: 'jiangxia',  name: '강하', han: '江夏', size: '소도시',   owner: 'liubiao',  dev: 16, x: 62.0, y: 66.5, adj: ['lujiang', 'shishang', 'jiangling'],            note: '장강 중류의 성' },
    { id: 'jiangling', name: '강릉', han: '江陵', size: '중도시',   owner: 'liubiao',  dev: 20, x: 55.0, y: 67.0, adj: ['xiangyang', 'jiangxia', 'wuling', 'changsha', 'yongan'], note: '형주 남부의 중심 성' },
    { id: 'shishang',  name: '시상', han: '柴桑', size: '중소도시', owner: 'liubiao',  dev: 16, x: 74.5, y: 69.5, adj: ['lujiang', 'jiangxia', 'yuzhang'],              note: '수군의 요충 시상' },
    { id: 'yuzhang',   name: '예장', han: '豫章', size: '중소도시', owner: 'liubiao',  dev: 16, x: 73.0, y: 76.0, adj: ['shishang', 'kuaiji', 'changsha'],              note: '강서의 중심 성' },
    { id: 'changsha',  name: '장사', han: '長沙', size: '중도시',   owner: 'liubiao',  dev: 18, x: 59.0, y: 75.0, adj: ['jiangling', 'wuling', 'yuzhang', 'lingling', 'guiyang'], note: '형주 남부의 큰 성' },
    { id: 'wuling',    name: '무릉', han: '武陵', size: '소도시',   owner: 'liubiao',  dev: 14, x: 48.0, y: 72.0, adj: ['jiangling', 'changsha', 'jianning', 'lingling'], note: '산악 깊은 곳의 작은 성' },
    { id: 'lingling',  name: '영릉', han: '零陵', size: '소도시',   owner: 'liubiao',  dev: 14, x: 52.0, y: 82.0, adj: ['changsha', 'guiyang', 'wuling'],               note: '형주 남쪽 끝의 성' },
    { id: 'guiyang',   name: '계양', han: '桂陽', size: '소도시',   owner: 'liubiao',  dev: 14, x: 62.0, y: 84.0, adj: ['changsha', 'lingling', 'nanhai'],              note: '오령 산맥 북쪽의 성' },
    // --- 서량·관중 (4)
    { id: 'changan',   name: '장안', han: '長安', size: '대도시',   owner: 'dongzhuo', dev: 10, x: 32.0, y: 44.0, adj: ['luoyang', 'hanzhong', 'anding', 'tianshui'],  note: '관중의 대도시' },
    { id: 'anding',    name: '안정', han: '安定', size: '중소도시', owner: 'dongzhuo', dev: 14, x: 30.0, y: 33.0, adj: ['changan', 'tianshui', 'xiliang'],             note: '농서의 성' },
    { id: 'tianshui',  name: '천수', han: '天水', size: '중소도시', owner: 'dongzhuo', dev: 14, x: 25.0, y: 40.0, adj: ['changan', 'anding', 'xiliang'],               note: '서량으로 가는 길목' },
    { id: 'xiliang',   name: '서량', han: '西涼', size: '소도시',   owner: 'mateng',   dev: 14, x: 17.0, y: 28.0, adj: ['anding', 'tianshui'],                         note: '서북 변경의 성' },
    // --- 익주·한중·남방 (6)
    { id: 'hanzhong',  name: '한중', han: '漢中', size: '중소도시', owner: 'zhanglu',  dev: 18, x: 40.0, y: 54.0, adj: ['changan', 'xiangyang', 'chengdu'],            note: '촉으로 가는 요충' },
    { id: 'chengdu',   name: '성도', han: '成都', size: '대도시',   owner: 'liuzhang', dev: 12, x: 29.0, y: 68.0, adj: ['hanzhong', 'yongan', 'jiangzhou', 'jianning'], note: '익주의 대도시' },
    { id: 'yongan',    name: '영안', han: '永安', size: '소도시',   owner: 'liuzhang', dev: 14, x: 38.0, y: 69.0, adj: ['jiangling', 'jiangzhou', 'chengdu'],          note: '구강 어귀의 관문' },
    { id: 'jiangzhou', name: '강주', han: '江州', size: '소도시',   owner: 'liuzhang', dev: 14, x: 33.0, y: 75.0, adj: ['yongan', 'chengdu', 'jianning'],              note: '파촉 동쪽의 성' },
    { id: 'jianning',  name: '건녕', han: '建寧', size: '소도시',   owner: 'liuzhang', dev: 12, x: 27.0, y: 80.0, adj: ['chengdu', 'jiangzhou', 'wuling'],              note: '남중의 작은 성' },
    { id: 'nanhai',    name: '남해', han: '南海', size: '소도시',   owner: 'jiaozhi',  dev: 12, x: 66.0, y: 90.0, adj: ['guiyang'],                                     note: '교주 남쪽 바다의 성' }
  ];

  // ------------------------------------------------------------
  //  병종 11계열 × 3단계 = 33종
  //  skillTree: 레벨별 책략 해금·진화 [{lv, id}] — Lv.1에서는 1~2개만!
  // ------------------------------------------------------------
  YG.CLASS_LINES = [
    { id: 'inf',     name: '보병',     role: 'infantry',   titles: ['단병', '중보병', '친위대'],       atk: [22, 48, 84],  def: [12, 24, 46], hp: [40, 90, 150],  mp: [16, 22, 30],  move: [3, 2, 2], range: [1, 1, 1], minRng: [1, 1, 1], promo2: 'p2_inf',     promo3: 'p3_inf',     skillTree: [{ lv: 1, id: 'atkUp' }, { lv: 5, id: 'defUp' }, { lv: 10, id: 'atkUp2' }, { lv: 16, id: 'defUp2' }] },
    { id: 'spear',   name: '창병',     role: 'spear',      titles: ['창병', '장창병', '황금창병'],     atk: [26, 54, 92],  def: [14, 28, 48], hp: [40, 85, 140],  mp: [16, 22, 30],  move: [2, 2, 2], range: [2, 2, 2], minRng: [1, 1, 1], promo2: 'p2_spear',   promo3: 'p3_spear',   skillTree: [{ lv: 1, id: 'atkUp' }, { lv: 5, id: 'defUp' }, { lv: 10, id: 'atkUp2' }, { lv: 16, id: 'defUp2' }] },
    { id: 'shield',  name: '방패병',   role: 'shield',     titles: ['방패병', '철벽병', '호위대'],     atk: [16, 32, 56],  def: [28, 54, 92], hp: [60, 110, 170], mp: [16, 22, 30],  move: [2, 2, 2], range: [1, 2, 2], minRng: [1, 1, 1], promo2: 'p2_shield',  promo3: 'p3_shield',  skillTree: [{ lv: 1, id: 'atkUp' }, { lv: 5, id: 'defUp' }, { lv: 10, id: 'atkUp2' }, { lv: 16, id: 'defUp2' }] },
    { id: 'cav',     name: '경기병',   role: 'cavalry',    titles: ['경기병', '중기병', '근위기병'],   atk: [28, 54, 90],  def: [12, 24, 44], hp: [40, 85, 140],  mp: [16, 22, 30],  move: [4, 3, 3], range: [1, 1, 1], minRng: [1, 1, 1], promo2: 'p2_cav',     promo3: 'p3_cav',     skillTree: [{ lv: 1, id: 'moveUp' }, { lv: 6, id: 'charge' }, { lv: 12, id: 'moveUp2' }, { lv: 18, id: 'charge2' }] },
    { id: 'cav2',    name: '돌격기병', role: 'cavalry',    titles: ['돌격기병', '철기병', '효기대'],   atk: [36, 66, 108], def: [10, 20, 38], hp: [40, 80, 135],  mp: [16, 22, 30],  move: [4, 3, 3], range: [1, 1, 1], minRng: [1, 1, 1], promo2: 'p2_cav2',    promo3: 'p3_cav2',    skillTree: [{ lv: 1, id: 'charge' }, { lv: 6, id: 'moveUp' }, { lv: 12, id: 'charge2' }, { lv: 18, id: 'moveUp2' }] },
    { id: 'bow',     name: '궁병',     role: 'archer',     titles: ['궁병', '강궁병', '연노병'],       atk: [24, 46, 78],  def: [10, 20, 36], hp: [35, 75, 125],  mp: [18, 24, 32],  move: [2, 2, 2], range: [2, 3, 3], minRng: [2, 2, 2], promo2: 'p2_bow',     promo3: 'p3_bow',     skillTree: [{ lv: 1, id: 'snipe' }, { lv: 5, id: 'suppress' }, { lv: 11, id: 'snipe2' }, { lv: 17, id: 'rain' }] },
    { id: 'bowc',    name: '궁기병',   role: 'archer',     titles: ['궁기병', '속사기병', '비기궁병'], atk: [28, 50, 84],  def: [10, 20, 36], hp: [35, 75, 125],  mp: [18, 24, 32],  move: [4, 4, 4], range: [2, 2, 2], minRng: [1, 1, 1], promo2: 'p2_bowc',    promo3: 'p3_bowc',    skillTree: [{ lv: 1, id: 'moveUp' }, { lv: 5, id: 'suppress' }, { lv: 12, id: 'moveUp2' }, { lv: 18, id: 'snipe2' }] },
    { id: 'siege',   name: '공성병',   role: 'siege',      titles: ['투석차', '발석거', '벽력거'],     atk: [42, 76, 116], def: [16, 30, 52], hp: [60, 110, 170], mp: [20, 26, 34],  move: [1, 1, 1], range: [4, 4, 5], minRng: [2, 2, 2], promo2: 'p2_siege',   promo3: 'p3_siege',   skillTree: [{ lv: 1, id: 'powder' }, { lv: 7, id: 'siegeShot' }, { lv: 14, id: 'siegeShot2' }] },
    { id: 'strat',   name: '책사',     role: 'strategist', titles: ['책사', '참모', '군사'],           atk: [12, 22, 40],  def: [14, 28, 48], hp: [30, 60, 100],  mp: [50, 85, 130], move: [2, 2, 2], range: [1, 2, 2], minRng: [1, 1, 1], promo2: 'p2_strat',   promo3: 'p3_strat',   skillTree: [{ lv: 1, id: 'fire' }, { lv: 1, id: 'water' }, { lv: 5, id: 'rockfall' }, { lv: 5, id: 'confuse' }, { lv: 8, id: 'fire2' }, { lv: 8, id: 'water2' }, { lv: 12, id: 'feint' }, { lv: 12, id: 'lightning' }, { lv: 16, id: 'fire3' }, { lv: 16, id: 'water3' }, { lv: 16, id: 'rockfall2' }, { lv: 22, id: 'rockfall3' }, { lv: 22, id: 'lightning2' }, { lv: 22, id: 'confuse2' }, { lv: 22, id: 'feint2' }] },
    { id: 'martial', name: '무도가',   role: 'martial',    titles: ['무도가', '권사', '무성'],         atk: [30, 58, 98],  def: [14, 26, 46], hp: [55, 100, 160], mp: [20, 28, 38],  move: [3, 3, 3], range: [1, 1, 1], minRng: [1, 1, 1], promo2: 'p2_martial', promo3: 'p3_martial', skillTree: [{ lv: 1, id: 'focus' }, { lv: 5, id: 'breathe' }, { lv: 12, id: 'focus2' }] },
    { id: 'supply',  name: '수송병',   role: 'supply',     titles: ['수송병', '보급대', '군수대'],     atk: [14, 26, 44],  def: [18, 34, 56], hp: [55, 105, 165], mp: [40, 65, 100], move: [1, 1, 1], range: [1, 1, 1], minRng: [1, 1, 1], promo2: 'p2_supply',  promo3: 'p3_supply',  skillTree: [{ lv: 1, id: 'resupply' }, { lv: 1, id: 'moraleUp' }, { lv: 6, id: 'forcedMarch' }, { lv: 6, id: 'defRepair' }, { lv: 10, id: 'resupply2' }, { lv: 10, id: 'moraleUp2' }, { lv: 16, id: 'heal' }, { lv: 16, id: 'defRepair2' }] }
  ];

  // ------------------------------------------------------------
  //  책략 (레벨별 해금 · 3단계 진화)
  //  base: 같은 계열의 기본 동작 / tier: 1·2·3 진화 단계 / pow: 위력 배율
  //  target: enemy(적 하나) / ally(아군 하나) / self(자신)
  // ------------------------------------------------------------
  YG.STRATEGIES = {
    // --- 보병·창병·방패병 (무장: 자가 강화 0칸 · 인접 아군 지원 1칸)
    atkUp:     { id: 'atkUp',     name: '공격 강화',   mp: 8,  range: 0, target: 'self',  tier: 1, base: 'atkUp',     desc: '자신과 인접 아군의 공격 +25% (2턴)' },
    defUp:     { id: 'defUp',     name: '방어 태세',   mp: 8,  range: 0, target: 'self',  tier: 1, base: 'defUp',     desc: '자신과 인접 아군의 방어 +25% (2턴 · 일반 공격·반격 피해에만 적용, 책략 피해 미적용)' },
    atkUp2:    { id: 'atkUp2',    name: '강공',        mp: 16, range: 0, target: 'self',  tier: 2, base: 'atkUp',     desc: '자신과 인접 아군의 공격 +45% (2턴)' },
    defUp2:    { id: 'defUp2',    name: '철벽 진형',   mp: 18, range: 1, target: 'ally',  tier: 3, base: 'defUp',     desc: '아군 하나와 그 인접 아군의 방어 +50%, 받는 피해 -15% (2턴 · 일반 공격·반격 피해에만 적용, 책략 피해 미적용)' },
    // --- 기병·궁기병
    moveUp:    { id: 'moveUp',    name: '이동 강화',   mp: 7,  range: 1, target: 'ally',  tier: 1, base: 'moveUp',    desc: '아군 하나의 이동력 +1 (2턴)' },
    charge:    { id: 'charge',    name: '돌격 질주',   mp: 12, range: 0, target: 'self',  tier: 1, base: 'charge',    desc: '다음 공격 1회 위력 +50% (선공·반격 모두 · 턴이 지나도 유지)' },
    moveUp2:   { id: 'moveUp2',   name: '신속 기동',   mp: 14, range: 2, target: 'ally',  tier: 2, base: 'moveUp',    desc: '아군 하나의 이동력 +2, 사기 +10 (2턴)' },
    charge2:   { id: 'charge2',   name: '폭풍 돌격',   mp: 24, range: 0, target: 'self',  tier: 3, base: 'charge',    desc: '3턴간 회심 +35% · 다음 공격 1회 위력 +128% (선공·반격 모두 · 턴이 지나도 유지)' },
    // --- 궁병 (화살·견제 책략 2~3칸)
    snipe:     { id: 'snipe',     name: '정밀 사격',   mp: 10, range: 3, target: 'enemy', tier: 1, base: 'snipe',     pow: 1.0,  desc: '사거리 3의 정밀 사격. 지형 방어 무시' },
    suppress:  { id: 'suppress',  name: '견제 사격',   mp: 10, range: 2, target: 'enemy', tier: 1, base: 'suppress',  pow: 0.55, desc: '사거리 2 견제 사격 — 적 하나의 사기 -25, 다음 턴 이동 -3' },
    snipe2:    { id: 'snipe2',    name: '관통 시위',   mp: 20, range: 3, target: 'enemy', tier: 2, base: 'snipe',     pow: 1.55, desc: '사거리 3의 관통 사격. 지형 방어 무시, 방어 -20%' },
    rain:      { id: 'rain',      name: '연사 폭우',   mp: 30, range: 3, target: 'enemy', tier: 3, base: 'snipe',     pow: 1.35, splash: 1, desc: '사거리 3 화살 폭우 — 대상과 주변 적에게 큰 피해' },
    // --- 공성병 (발석차: 원거리 포격 4칸 · 근접 1칸 사각지대)
    powder:    { id: 'powder',    name: '화약 증강',   mp: 10, range: 0, target: 'self',  tier: 1, base: 'powder',    desc: '다음 공격 위력 +45%, 사거리 +1' },
    siegeShot: { id: 'siegeShot', name: '파성 포격',   mp: 16, range: 4, target: 'enemy', tier: 1, base: 'siegeShot', pow: 1.0,  desc: '사거리 4 포격. 성문·성벽·내성 위 적에게 +60%' },
    siegeShot2:{ id: 'siegeShot2',name: '맹화 포격',   mp: 28, range: 4, target: 'enemy', tier: 2, base: 'siegeShot', pow: 1.6, splash: 1, desc: '사거리 4 맹화 포격. 대상과 주변 적에게 피해, 성벽 +80%' },
    // --- 책사 (화계 → 중화계 → 대화계 / 수계 → 중수계 → 대수계) — 원거리 책략 3~4칸
    fire:      { id: 'fire',      name: '화계',     mp: 12, range: 3, target: 'enemy', tier: 1, base: 'fire',      pow: 1.0,  elem: 'fire',  desc: '사거리 3 — 불길로 적 하나를 공격. 숲에서 위력 +30%' },
    water:     { id: 'water',     name: '수계',     mp: 14, range: 3, target: 'enemy', tier: 1, base: 'water',     pow: 1.05, elem: 'water', desc: '사거리 3 — 물을 몰아 적 하나를 공격. 강·다리 옆 적에게 +30%' },
    rockfall:  { id: 'rockfall',  name: '낙석',     mp: 16, range: 3, target: 'enemy', tier: 1, base: 'rockfall',  pow: 1.15, elem: 'rock',  desc: '사거리 3 — 돌을 떨어뜨려 적 하나를 공격. 산·성벽에서 위력 +30%' },
    confuse:   { id: 'confuse',   name: '혼란',     mp: 18, range: 3, target: 'enemy', tier: 1, base: 'confuse',   desc: '사거리 3 — 적을 혼란시켜 2턴간 행동 불가 (지력 차이 확률)' },
    fire2:     { id: 'fire2',     name: '중화계',   mp: 26, range: 4, target: 'enemy', tier: 2, base: 'fire',      pow: 1.55, elem: 'fire',  desc: '화계 진화 — 사거리 4, 위력 1.55배. 숲 +30%' },
    water2:    { id: 'water2',    name: '중수계',   mp: 28, range: 4, target: 'enemy', tier: 2, base: 'water',     pow: 1.6,  elem: 'water', desc: '수계 진화 — 사거리 4, 위력 1.6배. 강·다리 옆 +30%' },
    feint:     { id: 'feint',     name: '허위',     mp: 20, range: 3, target: 'enemy', tier: 1, base: 'feint',     desc: '사거리 3 — 적 하나의 사기 -25, 다음 행동 봉쇄 (지력 차이)' },
    lightning: { id: 'lightning', name: '번개',     mp: 30, range: 4, target: 'enemy', tier: 1, base: 'lightning', pow: 1.45, elem: 'thunder', desc: '사거리 4 — 낙뢰로 적 하나와 주변 적에게 큰 피해' },
    fire3:     { id: 'fire3',     name: '대화계',   mp: 46, range: 4, target: 'enemy', tier: 3, base: 'fire',      pow: 2.25, elem: 'fire',  splash: 1, desc: '화계 최종 진화 — 위력 2.25배, 주변까지 불길' },
    water3:    { id: 'water3',    name: '대수계',   mp: 48, range: 4, target: 'enemy', tier: 3, base: 'water',     pow: 2.35, elem: 'water', splash: 1, desc: '수계 최종 진화 — 위력 2.35배, 주변까지 물길' },
    rockfall2: { id: 'rockfall2', name: '중낙석',   mp: 34, range: 4, target: 'enemy', tier: 2, base: 'rockfall',  pow: 1.7,  elem: 'rock',  desc: '낙석 진화 — 사거리 4, 위력 1.7배. 산·성벽 +30%' },
    rockfall3: { id: 'rockfall3', name: '대낙석',   mp: 52, range: 4, target: 'enemy', tier: 3, base: 'rockfall',  pow: 2.5,  elem: 'rock',  splash: 1, desc: '낙석 최종 진화 — 위력 2.5배, 주변까지 산사태' },
    lightning2:{ id: 'lightning2',name: '천벌',     mp: 60, range: 4, target: 'enemy', tier: 3, base: 'lightning', pow: 2.6,  elem: 'thunder', splash: 1, desc: '번개 최종 진화 — 하늘의 벼락, 주변 적까지 강타' },
    confuse2:  { id: 'confuse2',  name: '대혼란',   mp: 34, range: 4, target: 'enemy', tier: 2, base: 'confuse',   desc: '혼란 강화 — 3턴간 행동 불가 (지력 차이 확률 상승)' },
    feint2:    { id: 'feint2',    name: '대허위',   mp: 32, range: 4, target: 'enemy', tier: 2, base: 'feint',     desc: '허위 강화 — 사기 -40, 다음 행동 봉쇄 (지력 차이)' },
    // --- 무도가 (자가 강화 0칸)
    focus:     { id: 'focus',     name: '투기 집중', mp: 7,  range: 0, target: 'self',  tier: 1, base: 'focus',     desc: '자신의 회심(치명타) +35% (2턴)' },
    breathe:   { id: 'breathe',   name: '기합 회복', mp: 12, range: 0, target: 'self',  tier: 1, base: 'breathe',   desc: '자신의 병력 30% 회복, MP +20' },
    focus2:    { id: 'focus2',    name: '금강 투기', mp: 18, range: 0, target: 'self',  tier: 2, base: 'focus',     desc: '회심 +80%, 공격 +20% (3턴), 병력 15% 회복' },
    // --- 수송병 (아군 회복·사기 지원 1~2칸)
    resupply:  { id: 'resupply',  name: '보급 치유',   mp: 8,  range: 1, target: 'ally',  tier: 1, base: 'resupply',  pow: 0.25, desc: '사거리 1 — 아군 하나의 병력을 최대병력의 25% 회복' },
    moraleUp:  { id: 'moraleUp',  name: '사기 회복',   mp: 8,  range: 0, target: 'self',  tier: 1, base: 'moraleUp',  desc: '자신과 인접 아군의 사기 +30' },
    forcedMarch:{ id: 'forcedMarch', name: '강행군',   mp: 18, range: 1, target: 'ally',  tier: 1, base: 'forcedMarch', desc: '사거리 1 — 이미 행동한 아군 하나를 다시 움직이게 한다 (이동 +1)' },
    defRepair: { id: 'defRepair', name: '방어 정비',   mp: 10, range: 1, target: 'ally',  tier: 1, base: 'defRepair', desc: '사거리 1 — 아군 하나의 방어 +40% (2턴 · 일반 공격·반격 피해에만 적용), 병력 10% 회복' },
    resupply2: { id: 'resupply2', name: '중보급 치유', mp: 16, range: 2, target: 'ally',  tier: 2, base: 'resupply',  pow: 0.42, desc: '보급 치유 진화 — 사거리 2, 최대병력 42% 회복' },
    moraleUp2: { id: 'moraleUp2', name: '중사기 회복', mp: 16, range: 0, target: 'self',  tier: 2, base: 'moraleUp',  desc: '자신과 3칸 안 아군의 사기 +45' },
    heal:      { id: 'heal',      name: '광역 치유',   mp: 26, range: 2, target: 'ally',  tier: 3, base: 'resupply',  pow: 0.65, splash: 1, desc: '사거리 2 — 대상과 주변 아군의 병력을 크게 회복 (지력 비례)' },
    defRepair2:{ id: 'defRepair2',name: '대정비',      mp: 24, range: 2, target: 'ally',  tier: 3, base: 'defRepair', desc: '사거리 2 — 아군 하나와 인접 아군의 방어 +50%·받는 피해 -15% (2턴 · 일반 공격·반격 피해에만 적용), 병력 20% 회복' }
  };
  // CLASS_LINES.skills = skillTree의 전체 id 목록 (호환용)
  YG.CLASS_LINES.forEach(function (L) {
    L.skills = L.skillTree.map(function (e) { return e.id; });
    L.minLv = L.skillTree[0].lv;
  });
  YG.CLASSES = [];
  YG.CLASS_LINES.forEach(function (L, line) {
    for (let t = 0; t < 3; t++) {
      YG.CLASSES.push({
        id: L.id + '_' + (t + 1), line: line, lineKey: L.id, lineName: L.name, tier: t + 1, name: L.titles[t], role: L.role,
        atk: L.atk[t], def: L.def[t], hp: L.hp[t], mp: L.mp[t], move: L.move[t], range: L.range[t], minRng: L.minRng[t],
        promoTo: t === 0 ? L.promo2 : (t === 1 ? L.promo3 : null),
        reqLv: t === 0 ? 10 : (t === 1 ? 22 : 0),
        promoCityRank: t === 0 ? 3 : (t === 1 ? 4 : 0),
        skillTree: L.skillTree,
        skills: L.skills,
        mounted: L.id === 'cav' || L.id === 'cav2' || L.id === 'bowc'
      });
    }
  });
  YG.classOf = function (line, tier) { return YG.CLASSES[line * 3 + Math.max(0, Math.min(2, tier - 1))]; };
  YG.lineById = function (id) { for (let i = 0; i < YG.CLASS_LINES.length; i++) if (YG.CLASS_LINES[i].id === id) return i; return -1; };
  YG.ROLE_NAMES = { infantry: '보병', spear: '창병', shield: '방패', cavalry: '기병', archer: '궁병', siege: '공성', strategist: '책사', martial: '무도', supply: '수송' };

  // ------------------------------------------------------------
  //  병종 상성 (v2.2 전면 재설계)
  //   방패 > 궁병 +30 / 궁병→방패 -30
  //   궁병 > 기병 +25 / 기병→궁병 -15
  //   창병 > 기병 +30 / 기병→창병 -20
  //   기병 > 보병·책사·수송대 +25
  //   보병 > 창병·방패 +20
  //   무도가 > 책사·수송대 +25
  //   발석차(공성): 원거리 포격 시 전 병종 +25% (방패 +35%), 근접(거리 1)에서는
  //                 주는 피해 -45%, 받는 피해 +45%
  // ------------------------------------------------------------
  YG.AFFINITY_WIN = 1.25;
  YG.AFFINITY_LOSE = 0.80;
  YG.AFFINITY = {
    infantry:   { strong: [['spear', 1.20], ['shield', 1.20]],                          weak: [['cavalry', 0.80], ['archer', 0.85]] },
    spear:      { strong: [['cavalry', 1.30]],                                          weak: [['infantry', 0.80], ['shield', 0.85]] },
    shield:     { strong: [['archer', 1.30]],                                           weak: [['infantry', 0.80], ['martial', 0.90]] },
    cavalry:    { strong: [['infantry', 1.25], ['strategist', 1.25], ['supply', 1.25]], weak: [['spear', 0.80], ['archer', 0.85], ['shield', 0.85]] },
    archer:     { strong: [['cavalry', 1.25], ['infantry', 1.20]],                      weak: [['shield', 0.70], ['martial', 0.85]] },
    siege:      { strong: [],                                                           weak: [] },
    strategist: { strong: [['siege', 1.20], ['supply', 1.15]],                          weak: [['cavalry', 0.80], ['martial', 0.80]] },
    martial:    { strong: [['strategist', 1.25], ['supply', 1.25], ['archer', 1.15]],   weak: [['cavalry', 0.80], ['shield', 0.85]] },
    supply:     { strong: [['siege', 1.10]],                                            weak: [['cavalry', 0.80], ['martial', 0.80], ['strategist', 0.85], ['archer', 0.90]] }
  };
  // dist: 공격자와 대상의 거리(칸). 생략 시 근접(1)로 간주.
  YG.SIEGE_MODE = {
    rangedAny: 1.25, rangedShield: 1.35, meleeDeal: 0.55, meleeTake: 1.45
  };
  YG.affinityMul = function (attRole, defRole, dist) {
    const dd = (dist == null) ? 1 : dist;
    if (attRole === 'siege') return dd >= 2 ? (defRole === 'shield' ? YG.SIEGE_MODE.rangedShield : YG.SIEGE_MODE.rangedAny) : YG.SIEGE_MODE.meleeDeal;
    const a = YG.AFFINITY[attRole]; if (!a) return 1;
    let mul = 1;
    a.strong.forEach(function (p) { if (p[0] === defRole) mul = Math.max(mul, p[1]); });
    a.weak.forEach(function (p) { if (p[0] === defRole) mul = Math.min(mul, p[1]); });
    return mul;
  };
  YG.affinityDefMul = function (attRole, defRole, dist) {
    // 방어자가 발석차이고 근접전(거리 1)이면 받는 피해 +45%
    const dd = (dist == null) ? 1 : dist;
    if (defRole === 'siege' && dd === 1) return YG.SIEGE_MODE.meleeTake;
    return 1;
  };
  YG.affinityInfo = function (attRole, defRole, dist) {
    const dd = (dist == null) ? 1 : dist;
    if (attRole === 'siege') {
      if (dd >= 2) {
        const m = YG.affinityMul('siege', defRole, dd);
        return { mul: m, kind: 'up', text: '▲ 발석차 원거리 포격 (+' + Math.round((m - 1) * 100) + '%)', cls: 'adv-up' };
      }
      return { mul: YG.SIEGE_MODE.meleeDeal, kind: 'down', text: '▼ 발석차 근접전 약함 (주는 피해 -45%)', cls: 'adv-down' };
    }
    const m = YG.affinityMul(attRole, defRole, dd);
    const defM = YG.affinityDefMul(attRole, defRole, dd);
    if (defM > 1) return { mul: m * defM, kind: 'up', text: '▲ 발석차 근접 약점 (+' + Math.round((defM - 1) * 100) + '%)', cls: 'adv-up' };
    if (m > 1) return { mul: m, kind: 'up', text: '▲ 상성 우위 (+' + Math.round((m - 1) * 100) + '%)', cls: 'adv-up' };
    if (m < 1) return { mul: m, kind: 'down', text: '▼ 상성 불리 (-' + Math.round((1 - m) * 100) + '%)', cls: 'adv-down' };
    return { mul: 1, kind: 'even', text: '— 상성 보통', cls: 'adv-even' };
  };
  YG.AFFINITY_ROWS = [
    ['보병',     '창병 · 방패 (+20%)',                 '기병 (-20%) · 궁병 (-15%)'],
    ['창병',     '기병 (+30%)',                        '보병 (-20%) · 방패 (-15%)'],
    ['방패병',   '궁병 (+30% · 화살 차단)',            '보병 (-20%) · 무도가 (-10%)'],
    ['기병',     '보병 · 책사 · 수송대 (+25%)',        '창병 (-20%) · 궁병 (-15%) · 방패 (-15%)'],
    ['궁병',     '기병 (+25%) · 보병 (+20%)',          '방패 (-30%) · 무도가 (-15%)'],
    ['발석차(공성)', '원거리 포격: 전 병종 +25% (방패 +35%)', '근접전(거리 1): 주는 피해 -45% · 받는 피해 +45%'],
    ['책사',     '발석차 (+20%) · 수송대 (+15%)',      '기병 (-20%) · 무도가 (-20%)'],
    ['무도가',   '책사 · 수송대 (+25%) · 궁병 (+15%)', '기병 (-20%) · 방패 (-15%)'],
    ['수송대',   '발석차 (+10%)',                      '기병 · 무도가 (-20%) · 책사 (-15%) · 궁병 (-10%)']
  ];

  // ------------------------------------------------------------
  //  아이템
  // ------------------------------------------------------------
  YG.ITEMS = {
    w1_wood:   { name: '목검',       cat: 'weapon', tier: 1, price: 150,  atk: 8,  desc: '수련용 목검' },
    w1_bronze: { name: '청동검',     cat: 'weapon', tier: 1, price: 420,  atk: 16, desc: '청동으로 벼린 검' },
    w1_spear:  { name: '청동창',     cat: 'weapon', tier: 1, price: 520,  atk: 20, desc: '창병의 기본 창' },
    w1_bow:    { name: '단궁',       cat: 'weapon', tier: 1, price: 460,  atk: 18, desc: '가벼운 사냥 활' },
    w2_iron:   { name: '철검',       cat: 'weapon', tier: 2, price: 1100, atk: 30, desc: '무쇠로 두드린 검' },
    w2_spear:  { name: '강철창',     cat: 'weapon', tier: 2, price: 1400, atk: 36, desc: '긴 날이 달린 창' },
    w2_axe:    { name: '전투도끼',   cat: 'weapon', tier: 2, price: 1500, atk: 40, desc: '무거운 양날 도끼' },
    w2_bow:    { name: '장궁',       cat: 'weapon', tier: 2, price: 1250, atk: 32, desc: '멀리 쏘는 강궁' },
    w3_sword:  { name: '절강검',     cat: 'weapon', tier: 3, price: 2800, atk: 50, desc: '명장이 쓰는 명검' },
    w3_spear:  { name: '은창',       cat: 'weapon', tier: 3, price: 3400, atk: 58, desc: '은빛 날의 장창' },
    w3_axe:    { name: '흑철 대부',  cat: 'weapon', tier: 3, price: 3600, atk: 62, desc: '성을 부수는 대도끼' },
    w3_bow:    { name: '신궁',       cat: 'weapon', tier: 3, price: 3100, atk: 54, desc: '백발백중의 명궁' },
    w4_sword:  { name: '유성검',     cat: 'weapon', tier: 4, price: 5200, atk: 72, desc: '유성을 벤다 전하는 보검' },
    w4_spear:  { name: '용창',       cat: 'weapon', tier: 4, price: 6000, atk: 82, desc: '용의 비늘을 꿰뚫는 창' },
    w4_axe:    { name: '파성부',     cat: 'weapon', tier: 4, price: 6400, atk: 86, desc: '성벽도 베어내는 도끼' },
    w4_bow:    { name: '천궁',       cat: 'weapon', tier: 4, price: 5600, atk: 76, desc: '하늘이 내린 명궁' },
    a1_leather: { name: '가죽 갑옷',  cat: 'armor', tier: 1, price: 150,  def: 8,  desc: '질긴 가죽 갑옷' },
    a1_cloth:   { name: '면갑',       cat: 'armor', tier: 1, price: 400,  def: 14, desc: '겹면으로 꿰맨 갑옷' },
    a1_shield:  { name: '등나무 방패', cat: 'armor', tier: 1, price: 520,  def: 18, hp: 30,  desc: '가벼운 등나무 방패' },
    a2_iron:    { name: '철갑옷',     cat: 'armor', tier: 2, price: 1100, def: 30, desc: '쇠로 만든 갑옷' },
    a2_scale:   { name: '쇄자갑',     cat: 'armor', tier: 2, price: 1400, def: 36, desc: '사슬을 엮은 갑옷' },
    a2_shield:  { name: '철제 방패',  cat: 'armor', tier: 2, price: 1600, def: 40, hp: 60,  desc: '두꺼운 철제 방패' },
    a3_bright:  { name: '명광개',     cat: 'armor', tier: 3, price: 2800, def: 50, desc: '햇빛에 번뜩이는 갑옷' },
    a3_silver:  { name: '은린갑',     cat: 'armor', tier: 3, price: 3400, def: 58, desc: '은비늘을 엮은 갑옷' },
    a3_shield:  { name: '현철방패',   cat: 'armor', tier: 3, price: 3600, def: 62, hp: 100, desc: '검도 튕겨내는 방패' },
    a4_gold:    { name: '금강갑',     cat: 'armor', tier: 4, price: 5200, def: 72, desc: '금강불괴의 갑옷' },
    a4_dragon:  { name: '용린갑',     cat: 'armor', tier: 4, price: 6000, def: 82, desc: '용의 비늘로 만든 갑옷' },
    a4_shield:  { name: '천왕방패',   cat: 'armor', tier: 4, price: 6400, def: 86, hp: 150, desc: '천왕의 위엄이 서린 방패' },
    c1_horse:  { name: '명마 · 대완마', cat: 'acc', tier: 2, price: 1600, move: 1, desc: '발이 빠른 서역 명마 (이동 +1)' },
    c2_book:   { name: '병서 · 손자',   cat: 'acc', tier: 2, price: 1200, int: 5, strat: 10, desc: '지력 +5, 책략 위력 +10%' },
    c3_horse:  { name: '명마 · 절영',   cat: 'acc', tier: 3, price: 3000, move: 1, war: 4, desc: '그림자처럼 달리는 명마 (이동 +1, 무력 +4)' },
    c3_book:   { name: '병서 · 육도',   cat: 'acc', tier: 3, price: 3000, int: 8, strat: 15, desc: '지력 +8, 책략 위력 +15%' },
    c4_horse:  { name: '명마 · 원융마', cat: 'acc', tier: 4, price: 4200, move: 1, war: 6, hp: 80, desc: '명마 중의 명마 (이동 +1, 무력 +6, 최대병력 +80)' },
    u_heal:   { name: '회복약',       cat: 'use', tier: 1, price: 120, heal: 150, useIn: 'battle', desc: '전투 중 병력 150 회복' },
    u_heal2:  { name: '고급회복약',   cat: 'use', tier: 2, price: 320, heal: 420, useIn: 'battle', desc: '전투 중 병력 420 회복' },
    u_mp:     { name: '마력환',       cat: 'use', tier: 1, price: 180, mp: 50, useIn: 'battle', desc: '전투 중 MP 50 회복' },
    u_morale: { name: '사기주',       cat: 'use', tier: 1, price: 150, morale: 25, useIn: 'battle', desc: '전투 중 사기 +25' },
    u_book:   { name: '책략서',       cat: 'use', tier: 2, price: 900, int: 3, useIn: 'menu', desc: '장수 한 명의 지력 +3 (영구)' },
    c_convert: { name: '병종 전환서', cat: 'convert', tier: 3, price: 1800, desc: '장수 한 명의 병종 계열을 원하는 계열로 바꾼다 (등급 유지 · 중도시 이상에서만 판매)' },
    p2_inf:     { name: '강철 보병인',   cat: 'promo', tier: 3, price: 620,  grade: 2, lineKey: 'inf',     desc: '보병 계열 2차 승급 재료 (Lv.10 · 중도시 이상)' },
    p2_spear:   { name: '강철 창날',     cat: 'promo', tier: 3, price: 660,  grade: 2, lineKey: 'spear',   desc: '창병 계열 2차 승급 재료 (Lv.10 · 중도시 이상)' },
    p2_shield:  { name: '철판 방패고리', cat: 'promo', tier: 3, price: 680,  grade: 2, lineKey: 'shield',  desc: '방패병 계열 2차 승급 재료 (Lv.10 · 중도시 이상)' },
    p2_cav:     { name: '준마 편자',     cat: 'promo', tier: 3, price: 700,  grade: 2, lineKey: 'cav',     desc: '경기병 계열 2차 승급 재료 (Lv.10 · 중도시 이상)' },
    p2_cav2:    { name: '철기 투구편',   cat: 'promo', tier: 3, price: 740,  grade: 2, lineKey: 'cav2',    desc: '돌격기병 계열 2차 승급 재료 (Lv.10 · 중도시 이상)' },
    p2_bow:     { name: '청동 시위',     cat: 'promo', tier: 3, price: 640,  grade: 2, lineKey: 'bow',     desc: '궁병 계열 2차 승급 재료 (Lv.10 · 중도시 이상)' },
    p2_bowc:    { name: '속사 활고자',   cat: 'promo', tier: 3, price: 700,  grade: 2, lineKey: 'bowc',    desc: '궁기병 계열 2차 승급 재료 (Lv.10 · 중도시 이상)' },
    p2_siege:   { name: '화약 설계도',   cat: 'promo', tier: 3, price: 800,  grade: 2, lineKey: 'siege',   desc: '공성병 계열 2차 승급 재료 (Lv.10 · 중도시 이상)' },
    p2_strat:   { name: '천문 두루마리', cat: 'promo', tier: 3, price: 820,  grade: 2, lineKey: 'strat',   desc: '책사 계열 2차 승급 재료 (Lv.10 · 중도시 이상)' },
    p2_martial: { name: '무림 비급',     cat: 'promo', tier: 3, price: 780,  grade: 2, lineKey: 'martial', desc: '무도가 계열 2차 승급 재료 (Lv.10 · 중도시 이상)' },
    p2_supply:  { name: '군수 장부',     cat: 'promo', tier: 3, price: 760,  grade: 2, lineKey: 'supply',  desc: '수송병 계열 2차 승급 재료 (Lv.10 · 중도시 이상)' },
    p3_inf:     { name: '왕실 친위 훈장', cat: 'promo', tier: 4, price: 2600, grade: 3, lineKey: 'inf',     desc: '보병 계열 3차 승급 재료 (Lv.22 · 대도시 전용)' },
    p3_spear:   { name: '황금 창봉',     cat: 'promo', tier: 4, price: 2800, grade: 3, lineKey: 'spear',   desc: '창병 계열 3차 승급 재료 (Lv.22 · 대도시 전용)' },
    p3_shield:  { name: '호위대의 인장', cat: 'promo', tier: 4, price: 2900, grade: 3, lineKey: 'shield',  desc: '방패병 계열 3차 승급 재료 (Lv.22 · 대도시 전용)' },
    p3_cav:     { name: '근위마 안장',   cat: 'promo', tier: 4, price: 3000, grade: 3, lineKey: 'cav',     desc: '경기병 계열 3차 승급 재료 (Lv.22 · 대도시 전용)' },
    p3_cav2:    { name: '효기대 군기',   cat: 'promo', tier: 4, price: 3000, grade: 3, lineKey: 'cav2',    desc: '돌격기병 계열 3차 승급 재료 (Lv.22 · 대도시 전용)' },
    p3_bow:     { name: '연노 기계핵',   cat: 'promo', tier: 4, price: 2700, grade: 3, lineKey: 'bow',     desc: '궁병 계열 3차 승급 재료 (Lv.22 · 대도시 전용)' },
    p3_bowc:    { name: '비기궁 화살통', cat: 'promo', tier: 4, price: 2900, grade: 3, lineKey: 'bowc',    desc: '궁기병 계열 3차 승급 재료 (Lv.22 · 대도시 전용)' },
    p3_siege:   { name: '벽력거 부품',   cat: 'promo', tier: 4, price: 3200, grade: 3, lineKey: 'siege',   desc: '공성병 계열 3차 승급 재료 (Lv.22 · 대도시 전용)' },
    p3_strat:   { name: '태공 병법 옥판', cat: 'promo', tier: 4, price: 3200, grade: 3, lineKey: 'strat',  desc: '책사 계열 3차 승급 재료 (Lv.22 · 대도시 전용)' },
    p3_martial: { name: '무성의 권패',   cat: 'promo', tier: 4, price: 3000, grade: 3, lineKey: 'martial', desc: '무도가 계열 3차 승급 재료 (Lv.22 · 대도시 전용)' },
    p3_supply:  { name: '천하 군수 인장', cat: 'promo', tier: 4, price: 2900, grade: 3, lineKey: 'supply', desc: '수송병 계열 3차 승급 재료 (Lv.22 · 대도시 전용)' },
    // --- 성 전용 전설 아이템 (42성 각 1종 · 개발도 100 달성 시 해금)
    leg_xuzhou:    { name: '쌍고검',        cat: 'weapon', tier: 4, price: 6800, atk: 78, war: 6, crit: 8,  legendOf: 'xuzhou',    desc: '한 고조 유방의 쌍고검. 공격 +78, 무력 +6, 회심 +8%' },
    leg_xiabi:     { name: '반룡봉월도',    cat: 'weapon', tier: 4, price: 7200, atk: 84, def: 8,  legendOf: 'xiabi',     desc: '용을 감은 초승달 도. 공격 +84, 방어 +8' },
    leg_xuchang:   { name: '의천검',        cat: 'weapon', tier: 4, price: 7200, atk: 82, int: 8,  legendOf: 'xuchang',   desc: '하늘을 벤다는 보검. 공격 +82, 지력 +8' },
    leg_jinliu:    { name: '태평요술서',    cat: 'acc',    tier: 4, price: 7000, int: 15, mp: 80, strat: 25, legendOf: 'jinliu', desc: '태평도인의 요술서. 지력 +15, MP +80, 책략 +25%' },
    leg_luoyang:   { name: '적토마',        cat: 'acc',    tier: 4, price: 7500, move: 2, war: 5,  legendOf: 'luoyang',   desc: '천 리를 하루에 달리는 명마. 이동 +2, 무력 +5' },
    leg_changan:   { name: '방천화극',      cat: 'weapon', tier: 4, price: 8000, atk: 96, war: 10, legendOf: 'changan',   desc: '여포의 창. 공격 +96, 무력 +10' },
    leg_up:        { name: '청釭검',        cat: 'weapon', tier: 4, price: 7200, atk: 80, crit: 12, legendOf: 'up',        desc: '푸른 등불 같은 광검. 공격 +80, 회심 +12%' },
    leg_nanpi:     { name: '인왕갑',        cat: 'armor',  tier: 4, price: 7200, def: 76, hp: 200, legendOf: 'nanpi',     desc: '인왕의 위엄이 깃든 갑옷. 방어 +76, 최대병력 +200' },
    leg_beiping:   { name: '백은사자갑',    cat: 'armor',  tier: 4, price: 7400, def: 82, hp: 150, legendOf: 'beiping',   desc: '백은사자의 갑옷. 방어 +82, 최대병력 +150' },
    leg_yangping:  { name: '장팔사모',      cat: 'weapon', tier: 4, price: 7800, atk: 92, war: 8,  legendOf: 'yangping',  desc: '장팔사모. 공격 +92, 무력 +8' },
    leg_chengdu:   { name: '팔괘의',        cat: 'armor',  tier: 4, price: 7200, def: 46, int: 12, strat: 15, legendOf: 'chengdu', desc: '팔괘의 도복. 방어 +46, 지력 +12, 책략 +15%' },
    leg_hanzhong:  { name: '청룡언월도',    cat: 'weapon', tier: 4, price: 8000, atk: 94, war: 10, legendOf: 'hanzhong',  desc: '관운장의 청룡언월도. 공격 +94, 무력 +10' },
    leg_xiangyang: { name: '현무갑',        cat: 'armor',  tier: 4, price: 7600, def: 72, hp: 250, legendOf: 'xiangyang', desc: '현무의 껍질로 만든 갑옷. 방어 +72, 최대병력 +250' },
    leg_jiangling: { name: '적로마',        cat: 'acc',    tier: 4, price: 6600, move: 1, hp: 120, legendOf: 'jiangling', desc: '유비의 애마. 이동 +1, 최대병력 +120' },
    leg_jianye:    { name: '고정도',        cat: 'weapon', tier: 4, price: 7400, atk: 86, crit: 15, legendOf: 'jianye',    desc: '강동의 보도. 공격 +86, 회심 +15%' },
    leg_kuaiji:    { name: '손자병법',      cat: 'acc',    tier: 4, price: 7000, int: 10, strat: 20, mp: 40, legendOf: 'kuaiji', desc: '병법의 성전. 지력 +10, 책략 +20%, MP +40' },
    leg_daixian:   { name: '대원궁',        cat: 'weapon', tier: 4, price: 7100, atk: 80, crit: 10, legendOf: 'daixian',   desc: '새외의 명궁. 공격 +80, 회심 +10%' },
    leg_jinyang:   { name: '병주철극',      cat: 'weapon', tier: 4, price: 7500, atk: 88, crit: 8,  legendOf: 'jinyang',   desc: '병주의 철극. 공격 +88, 회심 +8%' },
    leg_pingyuan:  { name: '청주군량인',    cat: 'acc',    tier: 4, price: 6500, mp: 60, strat: 12, legendOf: 'pingyuan', desc: '청주 군량의 인장. MP +60, 책략 +12%' },
    leg_beihai:    { name: '공융의 옥대',   cat: 'acc',    tier: 4, price: 6800, int: 9, mp: 50, legendOf: 'beihai',    desc: '북해 명사의 옥대. 지력 +9, MP +50' },
    leg_fuyang:    { name: '황하수갑',      cat: 'armor',  tier: 4, price: 7300, def: 78, hp: 180, legendOf: 'fuyang',    desc: '황하의 물결을 새긴 갑옷. 방어 +78, 최대병력 +180' },
    leg_wancheng:  { name: '남양우선',      cat: 'acc',    tier: 4, price: 6700, move: 1, lead: 0, hp: 100, legendOf: 'wancheng', desc: '남양의 명우. 이동 +1, 최대병력 +100' },
    leg_xiaopei:   { name: '소패쌍검',      cat: 'weapon', tier: 4, price: 7200, atk: 82, war: 5,  legendOf: 'xiaopei',   desc: '소패에서 벼린 쌍검. 공격 +82, 무력 +5' },
    leg_shouchun:  { name: '옥새의 인끈',    cat: 'acc',    tier: 4, price: 7600, int: 10, hp: 100, legendOf: 'shouchun',  desc: '전국옥새의 인끈. 지력 +10, 최대병력 +100' },
    leg_hefei:     { name: '합비요새갑',    cat: 'armor',  tier: 4, price: 7400, def: 84, hp: 160, legendOf: 'hefei',     desc: '합비 요새의 철갑. 방어 +84, 최대병력 +160' },
    leg_lujiang:   { name: '수전패',        cat: 'armor',  tier: 4, price: 7100, def: 70, hp: 200, legendOf: 'lujiang',   desc: '여강 수군의 패. 방어 +70, 최대병력 +200' },
    leg_wujun:     { name: '오왕의 보도',   cat: 'weapon', tier: 4, price: 7300, atk: 85, crit: 12, legendOf: 'wujun',     desc: '오왕이 쓰던 보도. 공격 +85, 회심 +12%' },
    leg_xinye:     { name: '신야의 군마',   cat: 'acc',    tier: 4, price: 6800, move: 1, war: 5,  legendOf: 'xinye',     desc: '신야의 명마. 이동 +1, 무력 +5' },
    leg_jiangxia:  { name: '강하수병부',    cat: 'acc',    tier: 4, price: 6700, int: 8, mp: 55, legendOf: 'jiangxia',  desc: '강하 수군의 병부. 지력 +8, MP +55' },
    leg_shishang:  { name: '시상루선',      cat: 'acc',    tier: 4, price: 6900, move: 1, hp: 110, legendOf: 'shishang',  desc: '시상 수군의 누선 깃발. 이동 +1, 최대병력 +110' },
    leg_yuzhang:   { name: '예장칠성검',    cat: 'weapon', tier: 4, price: 7200, atk: 83, int: 6,  legendOf: 'yuzhang',   desc: '예장의 칠성검. 공격 +83, 지력 +6' },
    leg_changsha:  { name: '장사대도',      cat: 'weapon', tier: 4, price: 7500, atk: 88, crit: 9,  legendOf: 'changsha',  desc: '장사에서 벼린 대도. 공격 +88, 회심 +9%' },
    leg_wuling:    { name: '무릉도원갑',    cat: 'armor',  tier: 4, price: 7000, def: 74, hp: 190, legendOf: 'wuling',    desc: '무릉 도원의 갑옷. 방어 +74, 최대병력 +190' },
    leg_lingling:  { name: '영릉월아도',    cat: 'weapon', tier: 4, price: 7100, atk: 84, crit: 10, legendOf: 'lingling',  desc: '영릉의 월아도. 공격 +84, 회심 +10%' },
    leg_guiyang:   { name: '계양산성궁',    cat: 'weapon', tier: 4, price: 7300, atk: 86, crit: 11, legendOf: 'guiyang',   desc: '계양 오령의 명궁. 공격 +86, 회심 +11%' },
    leg_anding:    { name: '안정방패',      cat: 'armor',  tier: 4, price: 7300, def: 82, hp: 170, legendOf: 'anding',    desc: '농서의 철방패. 방어 +82, 최대병력 +170' },
    leg_tianshui:  { name: '천수마갑',      cat: 'armor',  tier: 4, price: 7200, def: 76, hp: 200, legendOf: 'tianshui',  desc: '천수의 군마 갑주. 방어 +76, 최대병력 +200' },
    leg_xiliang:   { name: '서량은마',      cat: 'acc',    tier: 4, price: 7400, move: 1, war: 7,  legendOf: 'xiliang',   desc: '서량의 은빛 명마. 이동 +1, 무력 +7' },
    leg_yongan:    { name: '영안수갑',      cat: 'armor',  tier: 4, price: 7000, def: 72, hp: 210, legendOf: 'yongan',    desc: '영안의 강철 갑옷. 방어 +72, 최대병력 +210' },
    leg_jiangzhou: { name: '강주어린갑',    cat: 'armor',  tier: 4, price: 7100, def: 74, hp: 200, legendOf: 'jiangzhou', desc: '파촉의 비늘 갑옷. 방어 +74, 최대병력 +200' },
    leg_jianning:  { name: '남중상아',      cat: 'weapon', tier: 4, price: 7200, atk: 84, war: 6,  legendOf: 'jianning',  desc: '남중의 상아 창. 공격 +84, 무력 +6' },
    leg_nanhai:    { name: '교주산호갑',    cat: 'armor',  tier: 4, price: 6900, def: 72, hp: 220, legendOf: 'nanhai',    desc: '교주 바다의 산호 갑. 방어 +72, 최대병력 +220' }
  };
  YG.LEGEND_BY_CASTLE = {};
  Object.keys(YG.ITEMS).forEach(function (k) { const it = YG.ITEMS[k]; if (it.legendOf) YG.LEGEND_BY_CASTLE[it.legendOf] = k; });
  YG.ITEM_STAT_KEYS = ['atk', 'def', 'int', 'war', 'hp', 'mp', 'move', 'crit', 'strat'];
  YG.BATTLE_USE_ITEMS = ['u_heal', 'u_heal2', 'u_mp', 'u_morale'];
  YG.TOOL_SLOTS = 3;

  // ------------------------------------------------------------
  //  장수 데이터 [id, 이름, 한자, 세력, 성, 유형, 계열, Lv, 무력, 지력, 통솔, 충성, 고용금, 한줄소개]
  //  223명 전원 Lv.1 · 계열(0보병 1창 2방패 3경기병 4돌격기병 5궁 6궁기병 7공성 8책사 9무도가 10수송)
  // ------------------------------------------------------------
  YG.OFFICER_ROWS = [
    ['liubei', '유비', '劉備', 'liubei', null, 'faction', 0, 1, 74, 76, 82, 100, 0, '인의의 군주. 쌍고검을 든다'],
    ['guanyu', '관우', '關羽', 'liubei', null, 'faction', 3, 1, 97, 76, 95, 100, 0, '미염공. 청룡언월도의 주인'],
    ['zhangfei', '장비', '張飛', 'liubei', null, 'faction', 9, 1, 98, 45, 80, 100, 0, '만인지적. 장팔사모를 휘두른다'],
    ['zhaoyun', '조운', '趙雲', 'liubei', null, 'faction', 3, 1, 96, 76, 91, 95, 0, '상산의 백마장군'],
    ['caocao', '조조', '曹操', 'caocao', 'xuchang', 'faction', 3, 1, 76, 91, 96, 100, 0, '난세의 간웅'],
    ['xiahoudun', '하후돈', '夏侯惇', 'caocao', 'xuchang', 'faction', 0, 1, 90, 62, 88, 95, 0, '조조의 원수'],
    ['xuzhu', '허저', '許褚', 'caocao', 'xuchang', 'faction', 9, 1, 96, 36, 80, 90, 0, '호치. 쌍철극의 장수'],
    ['guojia', '곽가', '郭嘉', 'caocao', 'xuchang', 'faction', 8, 1, 32, 98, 78, 85, 0, '조조의 책사, 기책의 달인'],
    ['xiahouyuan', '하후연', '夏侯淵', 'caocao', 'jinliu', 'faction', 6, 1, 91, 58, 86, 90, 0, '신속한 궁병대의 장수'],
    ['yuejin', '악진', '樂進', 'caocao', 'jinliu', 'faction', 1, 1, 82, 54, 80, 88, 0, '선봉을 맡는 창병'],
    ['lidian', '이전', '李典', 'caocao', 'jinliu', 'faction', 2, 1, 78, 62, 78, 86, 0, '신중한 방패장수'],
    ['yuanshao', '원소', '袁紹', 'yuanshao', 'up', 'faction', 3, 1, 78, 74, 90, 95, 0, '하북의 패권자'],
    ['yanliang', '안량', '顏良', 'yuanshao', 'up', 'faction', 4, 1, 94, 42, 86, 85, 0, '하북 제일의 용장'],
    ['wenchou', '문추', '文醜', 'yuanshao', 'up', 'faction', 4, 1, 93, 40, 84, 85, 0, '안량과 쌍벽을 이루는 장수'],
    ['shenpei', '심배', '審配', 'yuanshao', 'up', 'faction', 8, 1, 50, 84, 80, 80, 0, '충직한 모사'],
    ['tianfeng', '전풍', '田豐', 'yuanshao', 'up', 'faction', 8, 1, 44, 94, 82, 82, 0, '원소를 직언하는 지략가'],
    ['zhanghe', '장합', '張郃', 'yuanshao', 'nanpi', 'faction', 3, 1, 89, 70, 88, 84, 0, '쓰러지지 않는 교룡'],
    ['gaolan', '고람', '高覽', 'yuanshao', 'nanpi', 'faction', 1, 1, 82, 56, 78, 80, 0, '하북의 방패장수'],
    ['guotu', '곽도', '郭圖', 'yuanshao', 'nanpi', 'faction', 8, 1, 36, 80, 66, 76, 0, '권모를 좋아하는 모사'],
    ['gongsunzan', '공손찬', '公孫瓚', 'gongsun', 'beiping', 'faction', 3, 1, 86, 66, 86, 92, 0, '백마장군'],
    ['yangang', '엄강', '嚴綱', 'gongsun', 'beiping', 'faction', 1, 1, 78, 44, 74, 82, 0, '공손찬의 선봉장'],
    ['gongsunyue', '공손월', '公孫越', 'gongsun', 'beiping', 'faction', 6, 1, 72, 52, 70, 84, 0, '공손찬의 아우'],
    ['guanjing', '관정', '關靖', 'gongsun', 'beiping', 'faction', 8, 1, 42, 76, 70, 80, 0, '공손찬의 모사'],
    ['gongsunfan', '공손범', '公孫範', 'gongsun', 'yangping', 'faction', 2, 1, 66, 48, 64, 80, 0, '변방의 방패장'],
    ['xianyufu', '선우보', '鮮于輔', 'gongsun', 'yangping', 'faction', 5, 1, 64, 56, 66, 78, 0, '요동의 궁수'],
    ['dongzhuo', '동탁', '董卓', 'dongzhuo', 'luoyang', 'faction', 2, 1, 84, 58, 86, 95, 0, '폭력으로 낙양을 쥔 태사'],
    ['lvbu', '여포', '呂布', 'dongzhuo', 'luoyang', 'faction', 4, 1, 100, 32, 88, 40, 0, '인중여포. 천하무쌍의 무장'],
    ['huaxiong', '화웅', '華雄', 'dongzhuo', 'luoyang', 'faction', 4, 1, 91, 40, 82, 80, 0, '사수관을 지키는 장수'],
    ['houjin', '호진', '胡軫', 'dongzhuo', 'luoyang', 'faction', 1, 1, 80, 44, 74, 78, 0, '동탁군의 선봉 대장'],
    ['lijue', '이각', '李傕', 'dongzhuo', 'changan', 'faction', 3, 1, 82, 50, 76, 76, 0, '서량의 경기병장'],
    ['guosi', '곽사', '郭汜', 'dongzhuo', 'changan', 'faction', 4, 1, 81, 44, 74, 76, 0, '서량의 돌격기병장'],
    ['zhangliao', '장료', '張遼', 'dongzhuo', 'changan', 'faction', 3, 1, 93, 78, 93, 62, 0, '위진의 명장. 아직 동탁 밑에 있다'],
    ['chengong', '진궁', '陳宮', 'dongzhuo', 'changan', 'faction', 8, 1, 52, 90, 78, 66, 0, '의협의 책사'],
    ['gaoshun', '고순', '高順', 'dongzhuo', 'changan', 'faction', 2, 1, 88, 56, 86, 80, 0, '함진영을 이끄는 장수'],
    ['liubiao', '유표', '劉表', 'liubiao', 'xiangyang', 'faction', 0, 1, 56, 76, 84, 95, 0, '형주 목사'],
    ['caimao', '채모', '蔡瑁', 'liubiao', 'xiangyang', 'faction', 6, 1, 70, 70, 78, 82, 0, '형주 수군의 장수'],
    ['huangzu', '황조', '黃祖', 'liubiao', 'jiangxia', 'faction', 6, 1, 74, 48, 74, 82, 0, '강하를 지키는 장수'],
    ['kuailiang', '괴량', '蒯良', 'liubiao', 'xiangyang', 'faction', 8, 1, 38, 88, 74, 84, 0, '형주의 지략가'],
    ['kuaiyue', '괴월', '蒯越', 'liubiao', 'jiangling', 'faction', 8, 1, 40, 86, 72, 84, 0, '형주의 모사'],
    ['wenpin', '문빙', '文聘', 'liubiao', 'jiangling', 'faction', 2, 1, 82, 62, 82, 86, 0, '강하의 중신'],
    ['hanxian', '한현', '韓玄', 'liubiao', 'changsha', 'faction', 0, 1, 66, 58, 70, 80, 0, '장사의 태수'],
    ['sunquan', '손권', '孫權', 'sunquan', 'jianye', 'faction', 0, 1, 72, 86, 92, 95, 0, '강동의 패자'],
    ['zhouyu', '주유', '周瑜', 'sunquan', 'jianye', 'faction', 8, 1, 72, 97, 92, 90, 0, '미주공. 적벽의 지휘관'],
    ['taishici', '태사자', '太史慈', 'sunquan', 'jianye', 'faction', 6, 1, 94, 68, 86, 84, 0, '강동의 궁기병 명수'],
    ['huanggai', '황개', '黃蓋', 'sunquan', 'jianye', 'faction', 2, 1, 84, 62, 82, 88, 0, '노장의 방패장수'],
    ['lvmeng', '여몽', '呂蒙', 'sunquan', 'jianye', 'faction', 8, 1, 86, 84, 88, 86, 0, '오하아몽에서 학문을 이룬 장수'],
    ['chengpu', '정보', '程普', 'sunquan', 'jianye', 'faction', 1, 1, 84, 66, 82, 86, 0, '강동 노장'],
    ['lingtong', '능통', '凌統', 'sunquan', 'jianye', 'faction', 1, 1, 86, 58, 78, 84, 0, '강동의 젊은 용장'],
    ['xusheng', '서성', '徐盛', 'sunquan', 'jianye', 'faction', 2, 1, 78, 60, 78, 84, 0, '강동의 방패장수'],
    ['liuzhang', '유장', '劉璋', 'liuzhang', 'chengdu', 'faction', 0, 1, 48, 62, 70, 92, 0, '익주 목사'],
    ['zhangren', '장임', '張任', 'liuzhang', 'chengdu', 'faction', 5, 1, 86, 72, 84, 86, 0, '익주의 명궁'],
    ['yanan', '엄안', '嚴顏', 'liuzhang', 'chengdu', 'faction', 1, 1, 88, 64, 84, 86, 0, '촉의 노장'],
    ['lengbao', '냉포', '泠苞', 'liuzhang', 'chengdu', 'faction', 10, 1, 76, 48, 72, 80, 0, '부수의 군수 담당'],
    ['liyan', '이엄', '李嚴', 'liuzhang', 'chengdu', 'faction', 10, 1, 78, 72, 78, 80, 0, '익주 동부의 군수·수송을 맡은 장수'],
    ['zhanglu', '장로', '張魯', 'zhanglu', 'hanzhong', 'faction', 8, 1, 56, 74, 78, 92, 0, '오두미도의 교주'],
    ['yangren', '양임', '楊任', 'zhanglu', 'hanzhong', 'faction', 1, 1, 76, 50, 74, 82, 0, '한중의 창병장'],
    ['yanpu', '염포', '閻圃', 'zhanglu', 'hanzhong', 'faction', 8, 1, 40, 80, 72, 84, 0, '한중의 모사'],
    ['zhangwei', '장위', '張衛', 'zhanglu', 'hanzhong', 'faction', 1, 1, 78, 46, 74, 84, 0, '장로의 동생'],
    // --- 오(손권군) 추가 13명
    ['luxun', '육손', '陸遜', 'sunquan', 'jianye', 'faction', 8, 1, 78, 96, 92, 88, 0, '오의 대도독. 화공의 명장'],
    ['handang', '한당', '韓當', 'sunquan', 'jianye', 'faction', 1, 1, 84, 58, 80, 86, 0, '강동의 노장 창병'],
    ['zhoutai', '주태', '周泰', 'sunquan', 'jianye', 'faction', 2, 1, 92, 50, 82, 90, 0, '몸으로 손권을 지킨 방패장수'],
    ['panzhang', '반장', '潘璋', 'sunquan', 'jianye', 'faction', 4, 1, 86, 52, 76, 80, 0, '강동의 돌격기병장'],
    ['zhangzhao', '장소', '張昭', 'sunquan', 'jianye', 'faction', 8, 1, 40, 90, 78, 88, 0, '강동 문신의 영수'],
    ['zhanghong', '장굉', '張紘', 'sunquan', 'wujun', 'faction', 8, 1, 42, 88, 76, 86, 0, '손책·손권을 보좌한 모사'],
    ['guoyong', '고옹', '顧雍', 'sunquan', 'wujun', 'faction', 8, 1, 34, 86, 74, 88, 0, '오의 재상. 온화하고 신중하다'],
    ['zhugejin', '제갈근', '諸葛瑾', 'sunquan', 'jianye', 'faction', 8, 1, 46, 88, 80, 86, 0, '제갈량의 형. 오의 외교·모략가'],
    ['buzhi', '보즐', '步騭', 'sunquan', 'kuaiji', 'faction', 8, 1, 52, 84, 76, 84, 0, '교주를 평정한 오의 중신'],
    ['dingfeng', '정봉', '丁奉', 'sunquan', 'jianye', 'faction', 4, 1, 88, 56, 78, 84, 0, '노익장의 돌격용장'],
    ['quancong', '전종', '全琮', 'sunquan', 'wujun', 'faction', 2, 1, 80, 60, 76, 84, 0, '강동의 방패장수'],
    ['zhuran', '주연', '朱然', 'sunquan', 'jianye', 'faction', 0, 1, 82, 62, 78, 86, 0, '손권의 동창 소년. 오의 보병장'],
    ['zhuheng', '주환', '朱桓', 'sunquan', 'jianye', 'faction', 1, 1, 86, 64, 80, 86, 0, '강동의 창병 명장'],
    // --- 촉(유비군) 추가 11명
    ['madai', '마대', '馬岱', 'liubei', 'chengdu', 'faction', 3, 1, 86, 54, 80, 84, 0, '마초의 종제. 촉의 기병장'],
    ['wangping', '왕평', '王平', 'liubei', 'hanzhong', 'faction', 2, 1, 84, 58, 80, 86, 0, '한중을 지킨 촉의 방패장'],
    ['zhangbao', '장포', '張苞', 'liubei', 'chengdu', 'faction', 3, 1, 86, 54, 78, 86, 0, '장비의 아들. 촉의 기병장'],
    ['guanxing', '관흥', '關興', 'liubei', 'chengdu', 'faction', 3, 1, 88, 56, 80, 86, 0, '관우의 아들. 촉의 기병장'],
    ['fazheng', '법정', '法正', 'liubei', 'chengdu', 'faction', 8, 1, 48, 92, 80, 82, 0, '익주를 들어온 유비의 책사'],
    ['masu', '마속', '馬謖', 'liubei', 'chengdu', 'faction', 8, 1, 58, 90, 78, 80, 0, '재지가 뛰어난 촉의 참모'],
    ['feiyi', '비의', '費禕', 'liubei', 'chengdu', 'faction', 8, 1, 44, 92, 82, 88, 0, '촉한의 재상. 지략이 뛰어나다'],
    ['zhangwan', '장완', '蔣琬', 'liubei', 'chengdu', 'faction', 10, 1, 42, 88, 82, 88, 0, '촉의 군수·내정 명신'],
    ['dongyun', '동윤', '董允', 'liubei', 'chengdu', 'faction', 0, 1, 74, 66, 78, 88, 0, '궁중을 바로잡은 촉의 중신'],
    ['jianyong', '간옹', '簡雍', 'liubei', 'chengdu', 'faction', 1, 1, 80, 60, 76, 84, 0, '유비의 오랜 창병 장수'],
    ['sunqian', '손건', '孫乾', 'liubei', 'chengdu', 'faction', 10, 1, 34, 78, 70, 86, 0, '유비의 사자. 수송과 군량을 맡았다'],
    // --- 위(조조군) 추가 14명
    ['simayi', '사마의', '司馬懿', 'caocao', 'xuchang', 'faction', 8, 1, 52, 98, 94, 96, 0, '중달. 위의 대도독. 제갈량의 맞수'],
    ['xuhuang', '서황', '徐晃', 'caocao', 'luoyang', 'faction', 0, 1, 92, 66, 88, 86, 0, '주아장. 위의 보병 명장'],
    ['yujin', '우금', '于禁', 'caocao', 'xuchang', 'faction', 1, 1, 84, 60, 82, 80, 0, '위의 엄격한 창병장'],
    ['caoren', '조인', '曹仁', 'caocao', 'xuchang', 'faction', 4, 1, 90, 56, 86, 90, 0, '천인장. 위의 돌격기병장'],
    ['caohong', '조홍', '曹洪', 'caocao', 'xuchang', 'faction', 3, 1, 82, 50, 80, 88, 0, '조조의 종제. 위의 기병장'],
    ['caopi', '조비', '曹丕', 'caocao', 'xuchang', 'faction', 8, 1, 50, 84, 80, 88, 0, '위의 세자. 문무에 능하다'],
    ['caozhen', '조진', '曹眞', 'caocao', 'xuchang', 'faction', 2, 1, 86, 60, 84, 88, 0, '위의 방패 명장'],
    ['manchong', '만총', '滿寵', 'caocao', 'xuchang', 'faction', 8, 1, 44, 84, 80, 86, 0, '위의 법률·수비 모사'],
    ['xunyu', '순욱', '荀彧', 'caocao', 'xuchang', 'faction', 8, 1, 38, 95, 86, 90, 0, '왕좌의 재. 조조의 책사'],
    ['xunyou', '순유', '荀攸', 'caocao', 'xuchang', 'faction', 8, 1, 42, 92, 82, 86, 0, '조조의 군사. 기책에 능하다'],
    ['jiaxu', '가후', '賈詡', 'caocao', 'xuchang', 'faction', 8, 1, 40, 97, 86, 74, 0, '독사. 위의 음모·책략가'],
    ['chengyu', '정욱', '程昱', 'caocao', 'xuchang', 'faction', 8, 1, 50, 90, 80, 82, 0, '조조를 곁에서 보좌한 모사'],
    ['dengai', '등애', '鄧艾', 'caocao', 'xuchang', 'faction', 0, 1, 88, 86, 90, 84, 0, '위의 후기 명장. 기습에 능하다'],
    ['dianwei', '전위', '典韋', 'caocao', 'xuchang', 'faction', 9, 1, 96, 36, 80, 92, 0, '고지. 조조를 지킨 무도가'],
    // --- 군웅·이민족·재야 추가 7명
    ['mateng', '마등', '馬騰', 'mateng', 'xiliang', 'faction', 3, 1, 88, 68, 86, 90, 0, '서량의 태수. 마초의 아버지'],
    ['pangde', '방덕', '龐德', 'mateng', 'tianshui', 'faction', 3, 1, 94, 60, 86, 84, 0, '서량의 용장. 백마를 탄다'],
    ['yuanshu', '원술', '袁術', 'yuanshu', 'shouchun', 'faction', 0, 1, 72, 68, 80, 88, 0, '남양의 패자. 전국옥새를 노린다'],
    ['jiling', '기령', '紀靈', 'yuanshu', 'shouchun', 'faction', 4, 1, 86, 50, 78, 82, 0, '원술의 돌격기병장'],
    ['zhangxun', '장훈', '張勳', 'yuanshu', 'hefei', 'faction', 1, 1, 80, 50, 74, 80, 0, '원술의 창병장'],
    ['shixie', '사섭', '士燮', 'jiaozhi', 'nanhai', 'faction', 8, 1, 30, 80, 78, 90, 0, '교주 태수. 남해를 다스린다'],
    ['weixu', '위속', '魏續', 'dongzhuo', 'changan', 'faction', 3, 1, 80, 48, 74, 70, 0, '여포군의 기병장'],
    ['yangsong', '양송', '楊松', 'zhanglu', 'hanzhong', 'faction', 8, 1, 30, 72, 60, 60, 0, '장로의 참모. 탐욕스럽다'],
    ['huatuo', '화타', '華佗', 'free', null, 'wanderer', 10, 1, 20, 90, 60, 70, 800, '신의. 상처를 고치는 의원'],
    // --- 의뢰로 만나는 산적·해적·이민족 두목 (토벌하면 주점에 나타나 금화로 등용)
    ['zhouchang', '주창', '周倉', 'free', null, 'bandit', 1, 1, 88, 45, 80, 35, 0, '관우를 동경하는 산적 두목'],
    ['liaohua', '요화', '廖化', 'free', null, 'bandit', 1, 1, 80, 68, 78, 40, 0, '황건적 출신 산적 두목'],
    ['guanhai', '관해', '管亥', 'free', null, 'bandit', 1, 1, 86, 40, 78, 30, 0, '황건적 잔당의 대장'],
    ['yanbaihu', '엄백호', '嚴白虎', 'free', null, 'pirate', 2, 1, 80, 50, 76, 30, 0, '오군 해안을 노리는 수적 두목'],
    ['wanglang', '왕랑', '王朗', 'free', null, 'pirate', 8, 1, 36, 84, 72, 35, 0, '회계 연안에 웅거한 학사 두목'],
    ['simaju', '사마가', '司馬俱', 'free', null, 'bandit', 7, 1, 78, 44, 72, 30, 0, '투석기를 굴리는 백파적의 두목'],
    ['menghuo', '맹획', '孟獲', 'free', null, 'tribal', 9, 1, 91, 42, 86, 30, 0, '남만의 대왕'],
    ['zhurong', '축융', '祝融', 'free', null, 'tribal', 6, 1, 84, 56, 80, 30, 0, '남만의 여제. 궁기병 명수'],
    ['ganning', '감녕', '甘寧', 'free', null, 'pirate', 6, 1, 95, 74, 88, 30, 0, '비단 돛의 해적 두목'],
    ['zhangkai', '장개', '張闓', 'free', null, 'bandit', 0, 1, 70, 44, 66, 25, 0, '탐욕스러운 산적 두목'],
    // --- 주점에서 금화로 고용하는 재야 인재
    ['zhugeliang', '제갈량', '諸葛亮', 'free', null, 'wanderer', 8, 1, 42, 100, 92, 70, 2400, '와룡. 천하를 셋으로 나눌 지략'],
    ['dongqian', '도겸', '陶謙', 'free', null, 'wanderer', 8, 1, 62, 72, 76, 70, 900, '전 서주 목사'],
    ['machao', '마초', '馬超', 'mateng', 'tianshui', 'faction', 4, 1, 97, 46, 90, 60, 2600, '서량의 금마초'],
    ['huangzhong', '황충', '黃忠', 'free', null, 'wanderer', 6, 1, 94, 62, 88, 66, 2200, '노익장의 명궁'],
    ['xushu', '서서', '徐庶', 'free', null, 'wanderer', 8, 1, 58, 93, 82, 68, 1800, '단복. 의협의 책사'],
    ['pangtong', '방통', '龐統', 'free', null, 'wanderer', 8, 1, 36, 97, 84, 64, 2000, '봉추. 와룡과 쌍벽'],
    ['weiyan', '위연', '魏延', 'free', null, 'wanderer', 3, 1, 92, 58, 84, 62, 1700, '이상한 계책을 내는 용장'],
    ['jiangwei', '강유', '姜維', 'free', null, 'wanderer', 8, 1, 90, 89, 88, 68, 2500, '천수의 젊은 기재'],
    ['majun', '마균', '馬鈞', 'free', null, 'wanderer', 7, 1, 46, 80, 66, 70, 1500, '발석거와 벽력거를 설계한 기교의 달인'],
    ['mizhu', '미축', '糜竺', 'free', null, 'wanderer', 10, 1, 32, 76, 70, 72, 1200, '서주의 부호. 유비의 군량과 수송을 맡았다'],
    // --- v3.5: 삼국지6 장수 DB(sengokubukan.jp/sangoku/db/s6/) 참고 추가 장수 98명 — 빈약 세력(유표·원술·마등·유장·동탁·공손찬·여포·장로)과 대세력 누락 장수
    ['zhangyun', '장윤', '張允', 'liubiao', null, 'faction', 6, 1, 59, 60, 67, 82, 0, '형주 수군을 이끄는 장수'],
    ['liuqi', '유기', '劉琦', 'liubiao', null, 'faction', 8, 1, 19, 73, 57, 84, 0, '유표의 장남. 강하를 지켰다'],
    ['sufei', '소비', '蘇飛', 'liubiao', null, 'faction', 6, 1, 63, 49, 67, 76, 0, '강하의 수군 장수'],
    ['wangwei', '왕위', '王威', 'liubiao', null, 'faction', 1, 1, 60, 68, 59, 80, 0, '유표군의 창병장'],
    ['caixun', '채훈', '蔡勳', 'liubiao', null, 'faction', 6, 1, 58, 46, 65, 78, 0, '채모의 일족. 형주 수군'],
    ['xingdaorong', '형도영', '邢道榮', 'liubiao', null, 'faction', 4, 1, 78, 23, 49, 70, 0, '영릉의 용장. 큰 도끼를 든다'],
    ['baolong', '포륭', '鮑隆', 'liubiao', null, 'faction', 1, 1, 74, 20, 53, 72, 0, '전사 출신의 형주 장수'],
    ['liuxian', '유현', '劉賢', 'liubiao', null, 'faction', 0, 1, 56, 55, 32, 76, 0, '유표의 조카. 영릉 태수'],
    ['yangfeng', '양봉', '楊奉', 'yuanshu', null, 'faction', 3, 1, 78, 61, 62, 70, 0, '백파적 출신. 여포의 장수'],
    ['yuanyin', '원윤', '袁胤', 'yuanshu', null, 'faction', 10, 1, 34, 60, 41, 76, 0, '원술의 일족. 군량을 맡았다'],
    ['leibo', '뇌박', '雷薄', 'yuanshu', null, 'faction', 1, 1, 54, 33, 54, 68, 0, '원술군의 창병장'],
    ['hanxian2', '한섬', '韓暹', 'yuanshu', null, 'faction', 4, 1, 62, 35, 39, 66, 0, '백파적 출신의 돌격기병장'],
    ['hansui', '한수', '韓遂', 'mateng', null, 'faction', 3, 1, 76, 77, 66, 74, 0, '서량의 군웅. 마등과 오랜 라이벌'],
    ['matie', '마철', '馬鉄', 'mateng', null, 'faction', 3, 1, 60, 31, 71, 84, 0, '마등의 아들'],
    ['maxiu', '마휴', '馬休', 'mateng', null, 'faction', 3, 1, 60, 32, 71, 84, 0, '마등의 아들'],
    ['liangxing', '양흥', '梁興', 'mateng', null, 'faction', 4, 1, 68, 17, 52, 72, 0, '서량의 돌격기병장'],
    ['chengyin', '정은', '程銀', 'mateng', null, 'faction', 1, 1, 62, 26, 53, 74, 0, '서량의 창병장'],
    ['chengyi', '성의', '成宜', 'mateng', null, 'faction', 1, 1, 64, 22, 45, 72, 0, '서량의 장수'],
    ['zhangheng', '장횡', '張横', 'mateng', null, 'faction', 4, 1, 67, 25, 53, 74, 0, '서량의 기병장'],
    ['mawan', '마완', '馬玩', 'mateng', null, 'faction', 1, 1, 64, 26, 49, 70, 0, '서량의 장수'],
    ['liuyan', '유언', '劉焉', 'liuzhang', null, 'faction', 8, 1, 40, 74, 60, 90, 0, '익주 목사. 유장의 아버지'],
    ['wanglu', '왕루', '王累', 'liuzhang', null, 'faction', 8, 1, 28, 76, 40, 88, 0, '익주에 충언을 바친 신하'],
    ['zhangsong', '장송', '張松', 'liuzhang', null, 'faction', 8, 1, 28, 93, 49, 60, 0, '익주의 지략가. 뚱보라 놀림받았다'],
    ['yanghuai', '양회', '楊懐', 'liuzhang', null, 'faction', 1, 1, 67, 40, 60, 76, 0, '부수관을 지키는 장수'],
    ['gaopei', '고패', '高沛', 'liuzhang', null, 'faction', 2, 1, 56, 28, 53, 74, 0, '부수관을 지키는 방패장'],
    ['liru', '이유', '李儒', 'dongzhuo', null, 'faction', 8, 1, 22, 90, 64, 92, 0, '동탁의 사위이자 책사'],
    ['caiyong', '채옹', '蔡邕', 'dongzhuo', null, 'faction', 8, 1, 17, 89, 21, 80, 0, '당대의 학자. 채문희의 아버지'],
    ['xurong', '서영', '徐榮', 'dongzhuo', null, 'faction', 4, 1, 63, 33, 47, 82, 0, '동탁군의 기병장. 조조를 패퇴시켰다'],
    ['dongmin', '동민', '董旻', 'dongzhuo', null, 'faction', 2, 1, 65, 49, 52, 84, 0, '동탁의 동생'],
    ['zhangji', '장제', '張済', 'dongzhuo', null, 'faction', 3, 1, 65, 59, 70, 78, 0, '동탁군 장수. 장수(張繡)의 숙부'],
    ['fanchou', '번조', '樊稠', 'dongzhuo', null, 'faction', 4, 1, 77, 21, 67, 74, 0, '서량 출신의 돌격기병장'],
    ['danjing', '단경', '單経', 'gongsun', null, 'faction', 8, 1, 61, 68, 68, 84, 0, '공손찬의 책사'],
    ['gongsunxu', '공손속', '公孫続', 'gongsun', null, 'faction', 4, 1, 76, 41, 60, 82, 0, '공손찬의 일족'],
    ['tiankai', '전해', '田楷', 'gongsun', null, 'faction', 0, 1, 59, 51, 61, 82, 0, '공손찬군의 보병장'],
    ['gongsunkang', '공손강', '公孫康', 'gongsun', null, 'faction', 3, 1, 72, 61, 64, 86, 0, '요동을 다스린 공손씨'],
    ['gongsunyeon', '공손연', '公孫淵', 'gongsun', null, 'faction', 4, 1, 79, 64, 74, 72, 0, '요동에서 연왕을 자칭한 장수'],
    ['gongsundu', '공손도', '公孫度', 'gongsun', null, 'faction', 0, 1, 72, 41, 62, 82, 0, '요동 태수. 공손씨의 시조'],
    ['jiafan', '가범', '賈範', 'gongsun', null, 'faction', 8, 1, 48, 73, 58, 80, 0, '공손연을 간한 모사'],
    ['caoxing', '조성', '曹性', 'lvbu', null, 'faction', 6, 1, 69, 51, 44, 76, 0, '여포군의 궁기병장'],
    ['yangbo', '양백', '楊柏', 'zhanglu', null, 'faction', 1, 1, 54, 53, 55, 70, 0, '양송의 동생'],
    ['haozhao', '학소', '郝昭', 'caocao', null, 'faction', 2, 1, 81, 86, 89, 88, 0, '진창을 지킨 수비의 명장'],
    ['simashi', '사마사', '司馬師', 'caocao', null, 'faction', 3, 1, 64, 91, 87, 88, 0, '사마의의 장남. 위의 대장군'],
    ['simazhao', '사마소', '司馬昭', 'caocao', null, 'faction', 8, 1, 63, 84, 93, 88, 0, '사마의의 차남. 촉을 멸했다'],
    ['zhonghui', '종회', '鍾會', 'caocao', null, 'faction', 8, 1, 58, 93, 84, 74, 0, '사마소의 책사. 촉 정벌의 대장'],
    ['yanghu', '양호', '羊祜', 'caocao', null, 'faction', 3, 1, 69, 80, 91, 86, 0, '양양을 다스린 위의 대장군'],
    ['duyu', '두예', '杜預', 'caocao', null, 'faction', 0, 1, 80, 84, 88, 86, 0, '오를 멸한 위의 명장'],
    ['guohuai', '곽회', '郭淮', 'caocao', null, 'faction', 2, 1, 75, 71, 77, 84, 0, '옹량을 지킨 위의 방패장'],
    ['chentai', '진태', '陳泰', 'caocao', null, 'faction', 4, 1, 76, 70, 79, 84, 0, '사마사·사마소를 보좌한 명장'],
    ['caozhang', '조창', '曹彰', 'caocao', null, 'faction', 4, 1, 88, 37, 75, 88, 0, '조조의 아들. 황색 수염의 맹장'],
    ['zhangxiu', '장수', '張繡', 'caocao', null, 'faction', 4, 1, 72, 69, 71, 72, 0, '완성을 차지한 서량 장수'],
    ['xiahoushang', '하후상', '夏侯尚', 'caocao', null, 'faction', 3, 1, 62, 71, 67, 86, 0, '하후연의 족자. 위의 기병장'],
    ['caochun', '조순', '曹純', 'caocao', null, 'faction', 3, 1, 57, 72, 66, 86, 0, '호표기 기병대를 이끌었다'],
    ['caoang', '조앙', '曹昂', 'caocao', null, 'faction', 3, 1, 65, 62, 44, 88, 0, '조조의 장남. 완성에서 목숨을 잃었다'],
    ['jiachong', '가충', '賈充', 'caocao', null, 'faction', 8, 1, 25, 87, 50, 76, 0, '사마씨의 심복. 위의 권신'],
    ['dongzhao', '동소', '董昭', 'caocao', null, 'faction', 8, 1, 46, 62, 46, 82, 0, '조조를 보좌한 책사'],
    ['liuye', '유엽', '劉曄', 'caocao', null, 'faction', 8, 1, 29, 79, 40, 82, 0, '조조의 모사. 지략이 넓다'],
    ['guanping', '관평', '關平', 'liubei', null, 'faction', 1, 1, 80, 70, 77, 88, 0, '관우의 양자. 충절의 장수'],
    ['guansuo', '관색', '關索', 'liubei', null, 'faction', 3, 1, 85, 67, 69, 86, 0, '관우의 아들. 촉의 기병장'],
    ['maliang', '마량', '馬良', 'liubei', null, 'faction', 8, 1, 25, 87, 57, 86, 0, '백미. 촉의 모사'],
    ['chendeng', '진등', '陳登', 'liubei', null, 'faction', 8, 1, 62, 71, 64, 84, 0, '서주의 지략가. 진규의 아들'],
    ['huangquan', '황권', '黃權', 'liubei', null, 'faction', 8, 1, 46, 77, 76, 84, 0, '촉의 모사. 이릉 후 위로 갔다'],
    ['lihui', '이회', '李恢', 'liubei', null, 'faction', 10, 1, 50, 79, 67, 84, 0, '익주의 군수·외교를 맡은 장수'],
    ['zhangyi', '장의', '張嶷', 'liubei', null, 'faction', 1, 1, 67, 73, 72, 84, 0, '남중을 평정한 촉의 창병장'],
    ['huojun', '곽준', '霍峻', 'liubei', null, 'faction', 2, 1, 69, 73, 76, 86, 0, '가맹관을 지킨 촉의 방패장'],
    ['xiangchong', '향총', '向寵', 'liubei', null, 'faction', 2, 1, 42, 73, 76, 86, 0, '촉한의 근위 수비장'],
    ['liaoli', '요립', '廖立', 'liubei', null, 'faction', 8, 1, 41, 84, 65, 60, 0, '재주가 뛰어난 촉의 모사'],
    ['liufeng', '유봉', '劉封', 'liubei', null, 'faction', 1, 1, 65, 62, 60, 62, 0, '유비의 양자. 촉의 창병장'],
    ['mengda', '맹달', '孟達', 'liubei', null, 'faction', 8, 1, 66, 72, 70, 50, 0, '상용을 맡았던 무장 출신 모사'],
    ['zhugezhan', '제갈첨', '諸葛瞻', 'liubei', null, 'faction', 3, 1, 52, 76, 73, 86, 0, '제갈량의 아들. 촉의 기병장'],
    ['dengzhi', '등지', '鄧芝', 'liubei', null, 'faction', 8, 1, 51, 80, 74, 86, 0, '촉의 외교·정치가'],
    ['sunjian', '손견', '孫堅', 'sunquan', null, 'faction', 3, 1, 95, 76, 96, 92, 0, '강동의 호랑이. 손권의 아버지'],
    ['sunce', '손책', '孫策', 'sunquan', null, 'faction', 4, 1, 96, 78, 96, 90, 0, '소패왕. 강동을 평정했다'],
    ['lusu', '노숙', '魯粛', 'sunquan', null, 'faction', 8, 1, 42, 94, 90, 88, 0, '손권을 보좌한 대도독. 천하이분지계'],
    ['lukang', '육항', '陸抗', 'sunquan', null, 'faction', 8, 1, 69, 94, 95, 86, 0, '육손의 아들. 오의 마지막 명장'],
    ['zhugeke', '제갈각', '諸葛恪', 'sunquan', null, 'faction', 8, 1, 53, 92, 61, 80, 0, '제갈근의 아들. 오의 권신'],
    ['sunshao', '손소', '孫韶', 'sunquan', null, 'faction', 3, 1, 80, 68, 76, 84, 0, '강동의 기병장'],
    ['sunhuan', '손환', '孫桓', 'sunquan', null, 'faction', 4, 1, 65, 70, 79, 84, 0, '이릉에서 유비를 막은 오의 장수'],
    ['zumao', '조무', '祖茂', 'sunquan', null, 'faction', 1, 1, 68, 71, 71, 86, 0, '손견의 심복 창병장'],
    ['kanze', '감택', '闞沢', 'sunquan', null, 'faction', 8, 1, 44, 79, 62, 84, 0, '오의 학자·모사'],
    ['zhuju', '주거', '朱拠', 'sunquan', null, 'faction', 1, 1, 71, 72, 73, 84, 0, '오의 창병 명장'],
    ['chenwu', '진무', '陳武', 'sunquan', null, 'faction', 2, 1, 74, 59, 62, 86, 0, '강동의 방패장수'],
    ['heqi', '하제', '賀斉', 'sunquan', null, 'faction', 4, 1, 73, 64, 74, 82, 0, '산월을 토벌한 오의 기병장'],
    ['jiangqin', '장흠', '蔣欽', 'sunquan', null, 'faction', 6, 1, 66, 67, 64, 84, 0, '오의 궁기병장'],
    ['lingcao', '능조', '凌操', 'sunquan', null, 'faction', 0, 1, 80, 44, 67, 82, 0, '능통의 아버지. 강동의 보병장'],
    ['jushou', '저수', '沮授', 'yuanshao', null, 'faction', 8, 1, 54, 88, 82, 88, 0, '원소를 보좌한 책사. 관도에서 사로잡혔다'],
    ['xinping', '신평', '辛評', 'yuanshao', null, 'faction', 8, 1, 51, 75, 68, 76, 0, '원소의 모사. 신비의 형'],
    ['yuanxi', '원희', '袁煕', 'yuanshao', null, 'faction', 3, 1, 57, 72, 69, 82, 0, '원소의 아들'],
    ['chunyuqiong', '순우경', '淳于瓊', 'yuanshao', null, 'faction', 1, 1, 67, 60, 72, 78, 0, '오소를 지킨 원소군 장수'],
    ['fengji', '봉기', '逢紀', 'yuanshao', null, 'faction', 8, 1, 52, 80, 68, 76, 0, '원소의 모사'],
    ['yuantan', '원담', '袁譚', 'yuanshao', null, 'faction', 1, 1, 59, 55, 67, 76, 0, '원소의 장남. 청주를 다스렸다'],
    ['huangfusong', '황보숭', '皇甫嵩', 'free', null, 'wanderer', 4, 1, 63, 73, 83, 70, 900, '황건의 난을 평정한 후한의 명장'],
    ['zhujun', '주준', '朱儁', 'free', null, 'wanderer', 4, 1, 75, 65, 82, 70, 900, '황건의 난을 평정한 후한의 명장'],
    ['luzhi', '노식', '盧植', 'free', null, 'wanderer', 8, 1, 54, 80, 91, 70, 1000, '유비·공손찬의 스승인 후한의 대학자'],
    ['wangyun', '왕윤', '王允', 'free', null, 'wanderer', 8, 1, 18, 77, 16, 60, 700, '동탁을 주살한 후한의 사도'],
    ['kongrong', '공융', '孔融', 'free', null, 'wanderer', 8, 1, 48, 85, 63, 70, 800, '북해상. 문장가로 이름높다'],
    ['panfeng', '반봉', '潘鳳', 'free', null, 'wanderer', 4, 1, 75, 17, 61, 60, 500, '하북의 무장. 관도에서 용맹을 떨치려 했다'],
    ['liuyao', '유요', '劉繇', 'free', null, 'wanderer', 8, 1, 22, 48, 23, 70, 600, '양주의 자사. 손책에게 패했다'],
    ['zhangying', '장영', '張英', 'free', null, 'wanderer', 1, 1, 65, 40, 55, 66, 500, '유요군의 창병장'],
    // --- v4.3: 실존 삼국지 인물 77명 추가 (223 → 300명) — 위·촉·오·원소·동탁·여포·유표·유장·원술·사섭·마등·공손·황건·남만·재야
    //   수치는 실존 활약상(정사·연의)에 맞춘 통솔·무력·지력 기반, 계열(0보병 1창 2방패 3경기병 4돌격기병 5궁 6궁기병 7공성 8책사 9무도가 10수송)
    ['caozhi', '조식', '曹植', 'caocao', 'xuchang', 'faction', 8, 1, 34, 88, 50, 70, 0, '팔두의 문재. 낙신부를 지은 건안의 문학가'],
    ['caoxiu', '조휴', '曹休', 'caocao', 'xuchang', 'faction', 3, 1, 79, 68, 84, 88, 0, '조조의 족자. 위의 대장군'],
    ['caorui', '조예', '曹叡', 'caocao', 'luoyang', 'faction', 8, 1, 46, 86, 84, 86, 0, '위의 명제. 제갈량의 북벌을 막아냈다'],
    ['xiahouba', '하후패', '夏侯霸', 'caocao', 'changan', 'faction', 4, 1, 79, 56, 82, 76, 0, '하후연의 아들. 후에 촉으로 망명'],
    ['xinpi', '신비', '辛毗', 'yuanshao', 'up', 'faction', 8, 1, 40, 84, 70, 74, 0, '원소의 모사였다가 조조에게 귀순'],
    ['chenqun', '진군', '陳群', 'caocao', 'xuchang', 'faction', 8, 1, 26, 86, 72, 84, 0, '구품관인법을 세운 위의 중신'],
    ['yangxiu', '양수', '楊修', 'caocao', 'luoyang', 'faction', 8, 1, 34, 90, 62, 70, 0, '조조의 주부. 시재가 뛰어났다'],
    ['wangshuang', '왕쌍', '王雙', 'caocao', 'changan', 'faction', 4, 1, 79, 30, 70, 80, 0, '위의 용장. 제갈량의 북벌을 막았다'],
    ['tianyu', '전예', '田豫', 'caocao', 'beiping', 'faction', 3, 1, 76, 70, 82, 86, 0, '북방 오환을 막은 위의 변경 명장'],
    ['qianzhao', '견초', '牽招', 'caocao', 'beiping', 'faction', 3, 1, 78, 68, 80, 86, 0, '요동·북방 변경을 다스린 위의 명장'],
    ['wangling', '왕릉', '王凌', 'caocao', 'shouchun', 'faction', 3, 1, 76, 76, 82, 70, 0, '회남을 다스린 위의 태위. 사마씨에 반기를 들었다'],
    ['liushan', '유선', '劉禪', 'liubei', 'chengdu', 'faction', 8, 1, 20, 50, 44, 60, 0, '촉의 후주. 악두지낙'],
    ['yangyi', '양의', '楊儀', 'liubei', 'hanzhong', 'faction', 8, 1, 46, 86, 74, 78, 0, '제갈량의 장사. 위연과 불화했다'],
    ['chendao', '진도', '陳到', 'liubei', 'yongan', 'faction', 1, 1, 78, 58, 80, 90, 0, '백毦병을 이끈 촉의 명장'],
    ['wuyi', '오의', '吳懿', 'liuzhang', 'chengdu', 'faction', 3, 1, 76, 64, 80, 80, 0, '오씨 형제. 유장의 처남에서 촉의 거기장군이 되었다'],
    ['wuban', '오반', '吳班', 'liubei', 'chengdu', 'faction', 0, 1, 74, 52, 72, 86, 0, '오의의 동생. 촉의 표기장군'],
    ['zhangyi2', '장익', '張翼', 'liubei', 'jiangzhou', 'faction', 2, 1, 72, 70, 76, 84, 0, '촉의 좌거기장군. 강유의 북벌에 참여했다'],
    ['huoyi', '곽익', '霍弋', 'liubei', 'jianning', 'faction', 0, 1, 70, 68, 74, 88, 0, '곽준의 아들. 남중을 지킨 촉의 장수'],
    ['lvkai', '여개', '呂凱', 'liubei', 'jianning', 'faction', 8, 1, 44, 76, 64, 88, 0, '영창태수. 남중의 반란을 막았다'],
    ['qiaozhou', '초주', '譙周', 'liubei', 'chengdu', 'faction', 8, 1, 26, 86, 60, 70, 0, '촉의 대학자. 위에 항복을 권했다'],
    ['luoxian', '나헌', '羅憲', 'liubei', 'yongan', 'faction', 1, 1, 74, 76, 78, 88, 0, '촉의 파동태수. 오의 침공을 막았다'],
    ['machung', '마충', '馬忠', 'liubei', 'jiangzhou', 'faction', 3, 1, 76, 70, 80, 88, 0, '촉의 남중을 평정한 진남대장군'],
    ['lvfan', '여범', '呂範', 'sunquan', 'jianye', 'faction', 8, 1, 50, 76, 74, 86, 0, '손책·손권을 보좌한 오의 중신'],
    ['panjun', '반준', '潘濬', 'sunquan', 'changsha', 'faction', 8, 1, 52, 80, 74, 80, 0, '관우 밑에서 형주를 다스리다 오에 귀순'],
    ['lvdai', '여대', '呂岱', 'sunquan', 'nanhai', 'faction', 3, 1, 78, 72, 82, 86, 0, '교주·형주를 평정한 오의 명장'],
    ['zhangwen', '장온', '張溫', 'sunquan', 'jianye', 'faction', 8, 1, 36, 78, 62, 76, 0, '오의 대신. 촉에 사신으로 다녀왔다'],
    ['xuezong', '설종', '薛綜', 'sunquan', 'jianye', 'faction', 8, 1, 30, 78, 64, 84, 0, '오의 학자·모사'],
    ['shiyi_wu', '시의', '是儀', 'sunquan', 'wujun', 'faction', 8, 1, 28, 72, 60, 90, 0, '손권을 섬긴 오의 직신'],
    ['zhuyi', '주이', '朱異', 'sunquan', 'wujun', 'faction', 3, 1, 72, 52, 72, 80, 0, '주환의 아들. 오의 수군 장수'],
    ['sunyi', '손익', '孫翊', 'sunquan', 'kuaiji', 'faction', 4, 1, 79, 48, 74, 90, 0, '손권의 동생. 단양태수'],
    ['sunyu', '손유', '孫瑜', 'sunquan', 'lujiang', 'faction', 3, 1, 74, 60, 76, 86, 0, '손정의 아들. 손권의 사촌'],
    ['sunjiao', '손교', '孫皎', 'sunquan', 'jiangxia', 'faction', 3, 1, 76, 64, 78, 86, 0, '손정의 아들. 오의 정로장군'],
    ['xuyou', '허유', '許攸', 'yuanshao', 'up', 'faction', 8, 1, 40, 90, 60, 50, 0, '관도에서 조조에게 투항한 원소의 모사'],
    ['xunchen', '순심', '荀諶', 'yuanshao', 'up', 'faction', 8, 1, 36, 84, 68, 82, 0, '원소의 모사. 순욱의 아우'],
    ['gaogan', '고간', '高幹', 'yuanshao', 'jinyang', 'faction', 3, 1, 72, 66, 76, 82, 0, '원소의 생질. 병주 자사'],
    ['yuanshang', '원상', '袁尙', 'yuanshao', 'up', 'faction', 3, 1, 70, 60, 72, 86, 0, '원소의 셋째 아들'],
    ['lvkuang', '여광', '呂曠', 'yuanshao', 'nanpi', 'faction', 4, 1, 68, 44, 66, 78, 0, '원소의 장수'],
    ['lvxiang', '여상', '呂翔', 'yuanshao', 'pingyuan', 'faction', 4, 1, 68, 42, 66, 78, 0, '원소의 장수'],
    ['lisu', '이숙', '李肅', 'dongzhuo', 'luoyang', 'faction', 3, 1, 74, 56, 68, 70, 0, '여포를 매수한 동탁의 장수'],
    ['niufu', '우보', '牛輔', 'dongzhuo', 'changan', 'faction', 4, 1, 76, 40, 70, 86, 0, '동탁의 사위'],
    ['houcheng', '후성', '侯成', 'lvbu', 'xiabi', 'faction', 3, 1, 70, 40, 66, 60, 0, '여포군의 장수'],
    ['songxian', '송헌', '宋憲', 'lvbu', 'xiabi', 'faction', 1, 1, 68, 40, 64, 56, 0, '여포군의 장수'],
    ['chenglian', '성렴', '成廉', 'lvbu', 'xiabi', 'faction', 3, 1, 74, 38, 66, 74, 0, '여포군의 장수'],
    ['liucong', '유종', '劉琮', 'liubiao', 'xiangyang', 'faction', 8, 1, 30, 56, 50, 60, 0, '유표의 둘째 아들. 후에 조조에게 항복했다'],
    ['wangcan', '왕찬', '王粲', 'liubiao', 'xiangyang', 'faction', 8, 1, 24, 86, 56, 76, 0, '건안 칠자의 으뜸'],
    ['yiji', '이적', '伊籍', 'liubiao', 'jiangling', 'faction', 8, 1, 34, 76, 62, 80, 0, '유표의 부하 → 유비의 모사'],
    ['xianglang', '향랑', '向朗', 'liubiao', 'jiangxia', 'faction', 8, 1, 42, 76, 68, 82, 0, '유표 → 유비의 모사'],
    ['fuxun', '부손', '傅巽', 'liubiao', 'xiangyang', 'faction', 8, 1, 30, 78, 64, 70, 0, '유종에게 항복을 권한 모사'],
    ['zhanghu', '장호', '張虎', 'liubiao', 'guiyang', 'faction', 4, 1, 70, 42, 66, 80, 0, '유표군의 장수'],
    ['chensheng', '진생', '陳生', 'liubiao', 'wuling', 'faction', 3, 1, 68, 40, 64, 80, 0, '유표군의 장수'],
    ['denglong', '등룡', '鄧龍', 'liubiao', 'lingling', 'faction', 1, 1, 66, 44, 64, 76, 0, '유표군의 장수'],
    ['liugui', '유괴', '劉璝', 'liuzhang', 'chengdu', 'faction', 4, 1, 74, 54, 72, 82, 0, '유장의 장수. 유비를 막았다'],
    ['dengxian', '등현', '鄧賢', 'liuzhang', 'jiangzhou', 'faction', 1, 1, 70, 48, 66, 78, 0, '유장의 장수. 부수관을 지켰다'],
    ['wulan', '오란', '吳蘭', 'liuzhang', 'yongan', 'faction', 4, 1, 74, 40, 68, 70, 0, '유장의 장수 → 유비에게 귀순'],
    ['qiaorui', '교예', '橋蕤', 'yuanshu', 'lujiang', 'faction', 3, 1, 76, 44, 70, 82, 0, '원술의 대장'],
    ['chenlan', '진란', '陳蘭', 'yuanshu', 'hefei', 'faction', 0, 1, 68, 36, 64, 66, 0, '원술군의 장수'],
    ['yuejiu', '악취', '樂就', 'yuanshu', 'shouchun', 'faction', 1, 1, 70, 40, 66, 80, 0, '원술군의 장수'],
    ['lifeng', '이풍', '李豐', 'yuanshu', 'wancheng', 'faction', 1, 1, 66, 44, 64, 78, 0, '원술의 장수'],
    ['yanxiang', '염상', '閻象', 'yuanshu', 'shouchun', 'faction', 8, 1, 34, 74, 58, 80, 0, '원술의 모사. 칭제를 간했다'],
    ['shiyi', '사일', '士壹', 'jiaozhi', 'nanhai', 'faction', 8, 1, 44, 66, 70, 86, 0, '사섭의 동생. 교지의 합포태수'],
    ['shiwu', '사무', '士武', 'jiaozhi', 'nanhai', 'faction', 0, 1, 60, 50, 62, 84, 0, '사섭의 동생. 남해태수'],
    ['shihui', '사휘', '士徽', 'jiaozhi', 'nanhai', 'faction', 4, 1, 72, 48, 68, 82, 0, '사섭의 아들. 교지태수'],
    ['shier', '사이', '士貳', 'jiaozhi', 'nanhai', 'faction', 1, 1, 62, 48, 60, 82, 0, '사섭의 동생'],
    ['shiguang', '사광', '士匡', 'jiaozhi', 'nanhai', 'faction', 3, 1, 64, 50, 62, 80, 0, '사일의 아들'],
    ['shiyou', '사유', '士䵋', 'jiaozhi', 'nanhai', 'faction', 8, 1, 40, 64, 60, 82, 0, '사섭의 동생'],
    ['yanxing', '염행', '閻行', 'mateng', 'xiliang', 'faction', 4, 1, 76, 52, 72, 76, 0, '한수의 장수. 마초를 공격했다'],
    ['chenggongying', '성공영', '成公英', 'mateng', 'tianshui', 'faction', 8, 1, 44, 76, 66, 82, 0, '한수의 모사'],
    ['gongsungong', '공손공', '公孫恭', 'gongsun', 'yangping', 'faction', 8, 1, 50, 60, 66, 80, 0, '공손도의 아들. 요동태수'],
    ['beiyan', '비연', '卑衍', 'gongsun', 'yangping', 'faction', 4, 1, 70, 40, 66, 70, 0, '공손연의 장수'],
    ['zuoci', '좌자', '左慈', 'free', null, 'wanderer', 8, 1, 20, 88, 40, 60, 1200, '신통력을 지녔다던 방사'],
    ['zhangjue', '장각', '張角', 'free', null, 'bandit', 8, 1, 40, 80, 70, 30, 0, '태평도 교주. 황건의 난을 일으켰다'],
    ['zhangbao2', '장보', '張寶', 'free', null, 'bandit', 8, 1, 44, 64, 64, 30, 0, '황건적 장수. 장각의 아우'],
    ['zhangliang', '장량', '張梁', 'free', null, 'bandit', 1, 1, 70, 44, 62, 30, 0, '황건적 장수. 장각의 아우'],
    ['mengyou', '맹우', '孟優', 'free', null, 'tribal', 1, 1, 78, 36, 68, 30, 0, '맹획의 동생'],
    ['mulu', '목록대왕', '木鹿大王', 'free', null, 'tribal', 8, 1, 76, 40, 70, 30, 0, '남만의 대왕. 야수를 부리는 술법을 쓴다'],
    ['wutugu', '올돌골', '兀突骨', 'free', null, 'tribal', 2, 1, 79, 20, 76, 30, 0, '등갑병을 이끄는 남만의 장수'],
    ['jinhuansanjie', '금환삼결', '金環三結', 'free', null, 'tribal', 4, 1, 78, 24, 62, 30, 0, '남만의 선봉장'],
  ];
  YG.OFF = {};
  YG.OFFICER_ROWS.forEach(function (r) {
    YG.OFF[r[0]] = {
      id: r[0], name: r[1], han: r[2], faction: r[3], castle: r[4], type: r[5], line: r[6],
      lv: r[7], war: r[8], int: r[9], lead: r[10], loy: r[11], hire: r[12], desc: r[13]
    };
  });
  YG.OFFICER_IDS = YG.OFFICER_ROWS.map(function (r) { return r[0]; });

  // ------------------------------------------------------------
  //  지형 & 전장 맵 (16 x 11) — 지형 클러스터링(산맥 능선·강+다리·숲 군락·흙길)
  //  A = 아군 본진, E = 적군 본진
  // ------------------------------------------------------------
  YG.TERRAINS = {
    p: { name: '평지',   def: 0,  tex: 't-grass',   cost: { foot: 1, mount: 1, siege: 1 } },
    f: { name: '숲',     def: 15, tex: 't-forest',  cost: { foot: 2, mount: 3, siege: 3 } },
    m: { name: '산',     def: 30, tex: 't-cliff',   cost: { foot: 2, mount: 9, siege: 9 } },
    r: { name: '강',     def: 0,  tex: 't-river',   cost: { foot: 9, mount: 9, siege: 9 } },
    b: { name: '다리',   def: 0,  tex: 't-bridge',  cost: { foot: 1, mount: 1, siege: 1 } },
    v: { name: '마을',   def: 20, tex: 't-village', cost: { foot: 1, mount: 1, siege: 1 } },
    t: { name: '천막',   def: 10, tex: 't-tent',    cost: { foot: 1, mount: 1, siege: 1 } },
    g: { name: '성문',   def: 25, tex: 't-bridge',  cost: { foot: 1, mount: 1, siege: 1 } },
    s: { name: '성내',   def: 20, tex: 't-stone',   cost: { foot: 1, mount: 1, siege: 1 } },
    w: { name: '성벽',   def: 30, tex: 't-cliff',   cost: { foot: 2, mount: 9, siege: 9 } },
    i: { name: '내성',   def: 35, tex: 't-stone',   cost: { foot: 1, mount: 1, siege: 2 } },
    d: { name: '황무지', def: 0,  tex: 't-sand',    cost: { foot: 2, mount: 1, siege: 2 } },
    A: { name: '아군 본진', def: 20, tex: 't-tent', cost: { foot: 1, mount: 1, siege: 1 }, hq: 'ally' },
    E: { name: '적군 본진', def: 20, tex: 't-tent', cost: { foot: 1, mount: 1, siege: 1 }, hq: 'enemy' },
    F: { name: '본진',   def: 20, tex: 't-tent',    cost: { foot: 1, mount: 1, siege: 1 }, hq: 'enemy' }
  };
  YG.MAPS = {
    plain: [
      'pppppppppppppppp',
      'pppfffpppddpdpEp',
      'ppffffpppdddpppp',
      'pppfppppdddppppp',
      'pppppppdddpmmppp',
      'ppvpppdddpmmpppp',
      'pppppdddppffpppp',
      'ppppdddpfffppppp',
      'ppppddppfffppppp',
      'pAddpppppffppppp',
      'pppppppppppppppp'
    ],
    mountain: [
      'mmppppppppppppmm',
      'mpppffppppffppEm',
      'ppppffffppffpppp',
      'pppppfffpppppppp',
      'ppmmmppppppmmmpp',
      'ppmmmmppppmmmmpp',
      'pppmmpppddppmmpp',
      'pppppppddppppppp',
      'ppppppddpppffppp',
      'pAppfppdpppfffpp',
      'pppppppppppppppp'
    ],
    river: [
      'pppppppppppppppp',
      'pppffpppppppdpEp',
      'ppppppprrpdddppp',
      'pppppffrrpdppppp',
      'ppppppdbbddppppp',
      'mmppppdrrpppffpp',
      'mmppvpdrrppppppp',
      'ppppppdbbpffpppp',
      'ppppdddrrppppppp',
      'pAddppprrppppfpp',
      'pppppppprrpppppp'
    ],
    forest: [
      'ppfppppppffppppp',
      'ppfppppppffpppEp',
      'pppppffffppppppp',
      'pppppfffpppppppf',
      'ppvppppppppffffp',
      'ppppppddfffppppp',
      'ppffppddpppppvpp',
      'ppppppddpffppppp',
      'ppppppddpfffpppp',
      'pAppppppppffpppp',
      'pppppppppppppppp'
    ],
    tribal: [
      'ddppppppppppppdd',
      'dppffppppppfppEd',
      'pppppppppppppppp',
      'pppfttppppttpppp',
      'pppppppppppppppp',
      'ppppppddpppppppp',
      'ppppppddpppppppp',
      'ppppttppppttfppp',
      'ppppppppvppppppp',
      'pAppppppppppfppd',
      'ddppppppppppppdd'
    ],
    siege: [
      'pppppffppppppppp',
      'ppppppppppfppppp',
      'pffppppppppppffp',
      'pppppppppppppppp',
      'wwwwwwwwggwwwwww',
      'ssssssssggssssss',
      'ssssssssssssssss',
      'sssssiiiiiisssss',
      'ppppsiiiiiisssss',
      'spApsiiiEiisssss',
      'pppppppppppppppp'
    ]
  };
  YG.MAP_W = 16; YG.MAP_H = 11;
  // [row(y), col(x)] — 모든 맵에서 통행 가능
  YG.ALLY_STARTS = [[7, 1], [7, 2], [7, 3], [8, 0], [8, 1], [8, 2], [8, 3], [9, 0], [9, 2], [9, 3]];
  YG.ENEMY_STARTS = [[1, 12], [1, 13], [2, 12], [2, 13], [2, 14], [3, 12], [3, 13], [3, 14], [0, 12], [0, 13]];
  YG.SIEGE_ALLY_STARTS = [[9, 1], [9, 3], [8, 0], [8, 1], [8, 2], [8, 3], [10, 0], [10, 1], [10, 3], [10, 4]];
  YG.SIEGE_ENEMY_STARTS = [[8, 6], [8, 7], [8, 8], [8, 9], [9, 6], [9, 9], [10, 6], [10, 7], [10, 8], [10, 9]];
  YG.HQ_TILES = { A: 'ally', E: 'enemy', F: 'enemy' };
  YG.FIELD_MAPS = ['plain', 'mountain', 'river', 'forest'];
  // 성마다 고유 야전장 (42성)
  YG.CASTLE_FIELD = {
    beiping: 'mountain', yangping: 'mountain', daixian: 'mountain', jinyang: 'mountain', nanpi: 'plain', up: 'plain', pingyuan: 'plain', beihai: 'river',
    fuyang: 'plain', jinliu: 'plain', luoyang: 'mountain', xuchang: 'plain', wancheng: 'plain',
    xuzhou: 'river', xiabi: 'river', xiaopei: 'plain', shouchun: 'river', hefei: 'river', lujiang: 'river', jianye: 'river', wujun: 'river', kuaiji: 'forest',
    xiangyang: 'river', xinye: 'plain', jiangxia: 'river', jiangling: 'forest', shishang: 'river', yuzhang: 'forest', changsha: 'forest', wuling: 'mountain', lingling: 'mountain', guiyang: 'forest',
    changan: 'mountain', anding: 'mountain', tianshui: 'mountain', xiliang: 'mountain',
    hanzhong: 'mountain', chengdu: 'forest', yongan: 'mountain', jiangzhou: 'mountain', jianning: 'forest', nanhai: 'forest'
  };
  YG.FIELD_MAP_NAMES = { plain: '평원', mountain: '산악', river: '강변', forest: '숲길', tribal: '초원', siege: '공성전' };

  // ------------------------------------------------------------
  //  계절
  // ------------------------------------------------------------
  YG.SEASONS = {
    spring: { id: 'spring', name: '봄', months: [3, 4, 5], icon: '🌸', color: '#8fd18a', bgm: 'spring' },
    summer: { id: 'summer', name: '여름', months: [6, 7, 8], icon: '☀️', color: '#ffd166', bgm: 'summer' },
    autumn: { id: 'autumn', name: '가을', months: [9, 10, 11], icon: '🍂', color: '#ff9d5c', bgm: 'autumn' },
    winter: { id: 'winter', name: '겨울', months: [12, 1, 2], icon: '❄️', color: '#9cc9ff', bgm: 'winter' }
  };

  // ------------------------------------------------------------
  //  오프닝 · 엔딩 시네마틱
  // ------------------------------------------------------------
  YG.OPENING = {
    title: '가바보영걸삼국',
    sub: '三國志 英傑傳風 · 天下大亂',
    cuts: [
      { img: 'assets/map-bg.jpg', cls: 'kb-1', tag: '第一章', head: '천하는 어지러웠다', text: '후한 말, 황건의 난이 팔주를 삼키고\n군웅이 각자의 깃발을 들었다.' },
      { img: 'assets/battle-bg.jpg', cls: 'kb-2', tag: '第二章', head: '영웅이 들판에 모이다', text: '창과 검이 노을을 가르고\n한 시대의 이름들이 전장에 섰다.' },
      { img: 'assets/town-bg.jpg', cls: 'kb-3', tag: '第三章', head: '성과 백성을 다스리다', text: '마을을 일구고 병종을 가리고\n천하를 이룰 기반을 닦는다.' },
      { img: 'assets/duel-bg.jpg', cls: 'kb-4', tag: '終章', head: '그대의 이름으로', text: '일곱 시나리오, 마흔두 성\n이제, 천하를 통일할 차례다.' }
    ]
  };
  YG.ENDING = {
    title: '가바보영걸삼국',
    cuts: [
      { img: 'assets/map-bg.jpg', cls: 'kb-1', head: '천하가 하나가 되었다', text: '흩어졌던 깃발이 하나로 모이고\n전쟁터에는 다시 평화가 내렸다.' },
      { img: 'assets/battle-bg.jpg', cls: 'kb-2', head: '영걸들의 이름은 남고', text: '수많은 전투와 일기토 끝에\n그대의 군기가 천하에 세워졌다.' },
      { img: 'assets/town-bg.jpg', cls: 'kb-3', head: '백성은 노래한다', text: '성마다 개발도가 채워지고\n마을에는 다시 웃음이 돌아왔다.' },
      { img: 'assets/duel-bg.jpg', cls: 'kb-4', head: '가바보영걸삼국', text: '― 終 ―' }
    ]
  };

  // v3.6 — 의뢰는 플레이어가 차지한 '마을(성)' 단위로 발생한다: 그 성에 연고를 둔 미등장 네임드 장수가 있으면
  //        '네임드 출현' 의뢰, 없으면 '일반 ○○ 두목 (무명 장수)' 의뢰가 발생한다.
  YG.REQUEST_TYPES = {
    bandit: { id: 'bandit', name: '산적 침입', where: ['서주 북쪽 산길', '진류 서쪽 협곡', '양양 산간', '한중 옛 길', '북평 관문', '영릉 산길'], verb: '산적 두목', map: 'forest', generic: ['산적 졸개', '산적 창병', '산적 궁수', '산적 괴수'], lines: [0, 1, 5, 0],
      suffix: '산길', genericName: '무명 산적 두목', genericLabel: '일반 산적 두목 (무명 장수)', leaderLine: 0,
      genericDesc: '무명 출신의 산적 두목 — 산길을 점거하고 행패를 부리던 자. 토벌하면 주점에서 금화로 등용할 수 있다' },
    pirate: { id: 'pirate', name: '해적 침입', where: ['장강 하류', '회계 연안', '하비 수로', '강릉 포구', '시상 수군', '남해 포구'], verb: '해적 두목', map: 'river', generic: ['수적 졸개', '수적 창병', '수적 궁수', '수적 괴수'], lines: [0, 1, 5, 0],
      suffix: '수로', genericName: '무명 해적 두목', genericLabel: '일반 해적 두목 (무명 장수)', leaderLine: 1,
      genericDesc: '무명 출신의 해적 두목 — 수로를 노리고 배를 약탈하던 자. 토벌하면 주점에서 금화로 등용할 수 있다' },
    tribal: { id: 'tribal', name: '이민족 침범', where: ['북방 초원', '서량 변경', '남만 밀림', '요동 벌판', '건녕 산악'], verb: '이민족 맹장', map: 'tribal', generic: ['오환 기병', '선비 궁기병', '흉노 돌격병', '강족 창병'], lines: [3, 6, 4, 1],
      suffix: '변경', genericName: '무명 이민족 맹장', genericLabel: '일반 이민족 맹장 (무명 장수)', leaderLine: 3,
      genericDesc: '무명 출신의 이민족 맹장 — 변경을 노략질하던 자. 토벌하면 주점에서 금화로 등용할 수 있다' }
  };

  // v3.9 — 의뢰 무명 장수 고유 성명 생성 풀 (성 + 외자/두자 이름 · 한자 병기)
  //   기존 네임드 223명 및 이미 등장한 무명 장수 이름과 겹치면 Core.generateGenericName이 다른 조합을 다시 뽑는다.
  YG.GENERIC_NAMES = {
    surnames: [['장', '張'], ['왕', '王'], ['이', '李'], ['유', '劉'], ['조', '曹'], ['진', '陳'], ['손', '孫'], ['마', '馬'], ['황', '黃'], ['주', '周'],
      ['곽', '郭'], ['서', '徐'], ['엄', '嚴'], ['고', '高'], ['송', '宋'], ['하', '何'], ['배', '裵'], ['전', '全'], ['위', '魏'], ['오', '吳'],
      ['허', '許'], ['여', '呂'], ['노', '魯'], ['정', '程'], ['등', '鄧'], ['반', '潘'], ['한', '韓'], ['풍', '馮'], ['채', '蔡'], ['두', '杜'],
      ['소', '蘇'], ['형', '邢'], ['맹', '孟'], ['하', '夏'], ['종', '鍾'], ['설', '薛'], ['염', '閻'], ['문', '文'], ['호', '胡'], ['요', '姚'],
      ['포', '鮑'], ['좌', '左'], ['양', '楊'], ['임', '任'], ['석', '石'], ['우', '于'], ['변', '卞'], ['강', '姜'], ['감', '甘'], ['공', '孔'], ['성', '成'], ['안', '安']],
    given: [['호', '虎'], ['웅', '雄'], ['맹', '猛'], ['강', '强'], ['철', '鐵'], ['용', '龍'], ['걸', '傑'], ['달', '達'], ['원', '遠'], ['익', '翼'],
      ['덕', '德'], ['충', '忠'], ['의', '義'], ['인', '仁'], ['평', '平'], ['안', '安'], ['순', '順'], ['운', '雲'], ['산', '山'], ['해', '海'],
      ['천', '天'], ['광', '光'], ['명', '明'], ['영', '英'], ['준', '俊'], ['기', '起'], ['진', '進'], ['승', '勝'], ['보', '寶'], ['봉', '鳳'],
      ['학', '鶴'], ['연', '淵'], ['창', '昌'], ['성', '成'], ['수', '秀'], ['방', '方'], ['규', '奎'], ['태', '泰'], ['표', '彪'], ['율', '律'],
      ['극', '克'], ['겸', '謙'], ['조', '祖'], ['완', '完'], ['위', '威'], ['열', '烈'], ['화', '和'], ['희', '熙'], ['응', '應'], ['양', '良'],
      ['헌', '憲'], ['환', '煥'], ['건', '建'], ['담', '潭'], ['횡', '橫'], ['패', '沛'], ['굉', '宏'], ['비', '飛'], ['혁', '赫'], ['언', '彦'], ['유', '柔']],
    twoA: [['대', '大'], ['철', '鐵'], ['승', '承'], ['광', '光'], ['영', '永'], ['태', '太'], ['웅', '熊'], ['만', '萬'], ['거', '巨'], ['중', '仲'],
      ['자', '子'], ['원', '元'], ['필', '弼'], ['선', '先'], ['장', '長'], ['석', '碩'], ['호', '浩'], ['덕', '德'], ['명', '明'], ['용', '龍'],
      ['천', '天'], ['산', '山'], ['해', '海'], ['강', '江'], ['세', '世'], ['문', '文'], ['한', '漢'], ['병', '秉'], ['재', '在'], ['기', '奇'], ['동', '東']],
    twoB: [['호', '虎'], ['웅', '雄'], ['용', '龍'], ['달', '達'], ['산', '山'], ['원', '遠'], ['기', '起'], ['익', '翼'], ['강', '强'], ['걸', '傑'],
      ['봉', '鳳'], ['성', '成'], ['명', '明'], ['해', '海'], ['운', '雲'], ['철', '鐵'], ['남', '南'], ['진', '珍'], ['빈', '彬'], ['휘', '輝']]
  };

  YG.castleById = {};
  YG.CASTLES.forEach(function (c) { YG.castleById[c.id] = c; });

  // ------------------------------------------------------------
  //  v3.6 — 의뢰 네임드 장수 연고지(homeCities)
  //  · 각 네임드 산적·해적·이민족 두목은 자기 연고 성을 플레이어가 차지했을 때에만 그 성의 의뢰에 등장한다.
  //  · 지도(42성)에 汝南(여남)이 없으므로, 지리상 가장 가까운 실재 성 新野(xinye)를 여남의 대체 성으로 쓴다.
  //  · 등용·포로·사망·다른 활성 의뢰에 이미 있는 장수는 Core.isOfficerAvailable 전역 검사로 어느 성에서도 재등장하지 않는다.
  // ------------------------------------------------------------
  YG.REQUEST_HOME = {
    zhouchang: { home: '여남', cities: ['xinye'], note: '여남(汝南) — 맵에 없어 가장 가까운 성 신야로 대체' },
    liaohua:   { home: '여남', cities: ['xinye'], note: '여남(汝南) — 맵에 없어 가장 가까운 성 신야로 대체' },
    guanhai:   { home: '북해', cities: ['beihai'], note: '청주 황건적 — 북해를 포위했다' },
    simaju:    { home: '하동', cities: ['jinyang'], note: '백파적 — 하동·병주 변경, 병주 진양으로 매핑' },
    zhangkai:  { home: '서주', cities: ['xuzhou'], note: '서주 목사 도겸의 도위' },
    yanbaihu:  { home: '오군', cities: ['wujun'], note: '오군의 호족 세력' },
    wanglang:  { home: '회계', cities: ['kuaiji'], note: '회계 태수' },
    ganning:   { home: '파군', cities: ['jiangzhou'], note: '익주 파군 임강 — 파촉 동쪽 강주로 매핑' },
    menghuo:   { home: '남중', cities: ['jianning'], note: '남만의 대왕 — 남중 건녕' },
    zhurong:   { home: '남중', cities: ['jianning'], note: '남만의 여제 — 남중 건녕' },
    // v4.3 — 황건적 수령(거록 → 기주 업) · 남만 장수(남중 건녕)
    zhangjue:      { home: '거록', cities: ['up'], note: '황건적 본거지 거록 — 기주 최대 성 업(鄴)으로 매핑' },
    zhangbao2:     { home: '거록', cities: ['up'], note: '황건적 거록 — 기주 업(鄴)' },
    zhangliang:    { home: '거록', cities: ['up'], note: '황건적 거록 — 기주 업(鄴)' },
    mengyou:       { home: '남중', cities: ['jianning'], note: '맹획의 동생 — 남중 건녕' },
    mulu:          { home: '남중', cities: ['jianning'], note: '남만의 대왕 — 남중 건녕' },
    wutugu:        { home: '남중', cities: ['jianning'], note: '남만 등갑병 — 남중 건녕' },
    jinhuansanjie: { home: '남중', cities: ['jianning'], note: '남만 선봉장 — 남중 건녕' }
  };
  Object.keys(YG.REQUEST_HOME).forEach(function (id) {
    const o = YG.OFF[id], h = YG.REQUEST_HOME[id];
    if (!o) throw new Error('REQUEST_HOME unknown officer ' + id);
    h.cities.forEach(function (cid) { if (!YG.castleById[cid]) throw new Error('REQUEST_HOME unknown castle ' + cid); });
    o.homeCities = h.cities.slice(); o.homeLabel = h.home; o.homeNote = h.note;
  });

  // 소유 맵 생성 헬퍼: { 세력: [성 id...] } → { 성 id: 세력 }
  function buildOwner(byFaction) {
    const out = {};
    Object.keys(byFaction).forEach(function (f) {
      byFaction[f].forEach(function (cid) {
        if (!YG.castleById[cid]) throw new Error('unknown castle ' + cid);
        if (out[cid]) throw new Error('duplicate castle ' + cid + ' (' + out[cid] + ',' + f + ')');
        out[cid] = f;
      });
    });
    YG.CASTLES.forEach(function (c) { if (!out[c.id]) throw new Error('unassigned castle ' + c.id); });
    return out;
  }

  const OWN_184 = buildOwner({
    gongsun: ['beiping', 'yangping'],
    yuanshao: ['daixian', 'jinyang', 'nanpi', 'up', 'pingyuan', 'beihai'],
    caocao: ['fuyang', 'jinliu', 'xuchang'],
    dongzhuo: ['luoyang', 'changan', 'tianshui'],
    yuanshu: ['wancheng', 'shouchun', 'hefei', 'lujiang'],
    liubei: ['xuzhou', 'xiaopei', 'xiabi'],
    sunquan: ['jianye', 'wujun', 'kuaiji', 'changsha', 'wuling', 'lingling', 'guiyang'],
    liubiao: ['xiangyang', 'xinye', 'jiangxia', 'jiangling', 'shishang', 'yuzhang'],
    mateng: ['xiliang', 'anding'],
    zhanglu: ['hanzhong'],
    liuzhang: ['chengdu', 'yongan', 'jiangzhou', 'jianning'],
    jiaozhi: ['nanhai']
  });
  const OWN_190 = buildOwner({
    gongsun: ['beiping', 'yangping', 'daixian'],
    yuanshao: ['jinyang', 'nanpi', 'up', 'pingyuan', 'beihai'],
    caocao: ['fuyang', 'jinliu', 'xuchang'],
    dongzhuo: ['luoyang', 'changan', 'tianshui'],
    yuanshu: ['wancheng', 'shouchun', 'hefei', 'lujiang'],
    liubei: ['xuzhou', 'xiaopei', 'xiabi'],
    sunquan: ['jianye', 'wujun', 'kuaiji', 'changsha', 'wuling', 'lingling', 'guiyang'],
    liubiao: ['xiangyang', 'xinye', 'jiangxia', 'jiangling', 'shishang', 'yuzhang'],
    mateng: ['xiliang', 'anding'],
    zhanglu: ['hanzhong'],
    liuzhang: ['chengdu', 'yongan', 'jiangzhou', 'jianning'],
    jiaozhi: ['nanhai']
  });
  const OWN_194 = buildOwner({
    gongsun: ['beiping', 'yangping', 'daixian'],
    yuanshao: ['jinyang', 'nanpi', 'up', 'pingyuan', 'beihai'],
    caocao: ['fuyang', 'jinliu', 'luoyang', 'xuchang'],
    dongzhuo: ['changan', 'tianshui'],
    lvbu: ['xiabi'],
    liubei: ['xuzhou', 'xiaopei'],
    yuanshu: ['wancheng', 'shouchun', 'hefei', 'lujiang'],
    sunquan: ['jianye', 'wujun', 'kuaiji'],
    liubiao: ['xiangyang', 'xinye', 'jiangxia', 'jiangling', 'shishang', 'yuzhang', 'changsha', 'wuling', 'lingling', 'guiyang'],
    mateng: ['xiliang', 'anding'],
    zhanglu: ['hanzhong'],
    liuzhang: ['chengdu', 'yongan', 'jiangzhou', 'jianning'],
    jiaozhi: ['nanhai']
  });
  const OWN_200 = buildOwner({
    yuanshao: ['beiping', 'yangping', 'daixian', 'jinyang', 'nanpi', 'up', 'pingyuan', 'beihai'],
    caocao: ['fuyang', 'jinliu', 'luoyang', 'xuchang', 'wancheng', 'xiabi', 'shouchun', 'hefei', 'changan'],
    liubei: ['xuzhou', 'xiaopei'],
    sunquan: ['jianye', 'wujun', 'kuaiji', 'lujiang', 'yuzhang'],
    liubiao: ['xiangyang', 'xinye', 'jiangxia', 'jiangling', 'shishang', 'changsha', 'wuling', 'lingling', 'guiyang'],
    mateng: ['xiliang', 'anding', 'tianshui'],
    zhanglu: ['hanzhong'],
    liuzhang: ['chengdu', 'yongan', 'jiangzhou', 'jianning'],
    jiaozhi: ['nanhai']
  });
  const OWN_208 = buildOwner({
    caocao: ['beiping', 'yangping', 'daixian', 'jinyang', 'nanpi', 'up', 'pingyuan', 'beihai', 'fuyang', 'jinliu', 'luoyang', 'xuchang', 'wancheng', 'xuzhou', 'xiabi', 'xiaopei', 'shouchun', 'hefei', 'changan', 'xiangyang', 'xinye'],
    sunquan: ['jianye', 'wujun', 'kuaiji', 'lujiang', 'yuzhang', 'shishang'],
    liubei: ['jiangling', 'jiangxia', 'changsha', 'wuling', 'lingling', 'guiyang'],
    mateng: ['xiliang', 'anding', 'tianshui'],
    zhanglu: ['hanzhong'],
    liuzhang: ['chengdu', 'yongan', 'jiangzhou', 'jianning'],
    jiaozhi: ['nanhai']
  });
  const OWN_214 = buildOwner({
    caocao: ['beiping', 'yangping', 'daixian', 'jinyang', 'nanpi', 'up', 'pingyuan', 'beihai', 'fuyang', 'jinliu', 'luoyang', 'xuchang', 'wancheng', 'xuzhou', 'xiabi', 'xiaopei', 'shouchun', 'hefei', 'changan', 'anding', 'tianshui', 'xiliang'],
    sunquan: ['jianye', 'wujun', 'kuaiji', 'lujiang', 'yuzhang', 'shishang', 'jiangxia', 'changsha', 'guiyang'],
    liubei: ['xiangyang', 'xinye', 'jiangling', 'wuling', 'lingling', 'chengdu', 'yongan', 'jiangzhou', 'jianning'],
    zhanglu: ['hanzhong'],
    jiaozhi: ['nanhai']
  });
  const OWN_220 = buildOwner({
    caocao: ['beiping', 'yangping', 'daixian', 'jinyang', 'nanpi', 'up', 'pingyuan', 'beihai', 'fuyang', 'jinliu', 'luoyang', 'xuchang', 'wancheng', 'xuzhou', 'xiabi', 'xiaopei', 'shouchun', 'hefei', 'changan', 'anding', 'tianshui', 'xiliang'],
    sunquan: ['jianye', 'wujun', 'kuaiji', 'lujiang', 'yuzhang', 'shishang', 'xiangyang', 'xinye', 'jiangxia', 'jiangling', 'changsha', 'wuling', 'lingling', 'guiyang', 'nanhai'],
    liubei: ['hanzhong', 'chengdu', 'yongan', 'jiangzhou', 'jianning']
  });

  // ------------------------------------------------------------
  //  시나리오 7종 (42성 판도)
  // ------------------------------------------------------------
  const LATE_CAO = ['simayi', 'xuhuang', 'yujin', 'caoren', 'caopi', 'caozhen', 'manchong', 'xunyou', 'jiaxu', 'dengai', 'wenpin', 'caimao', 'wanglang'];
  const LATE_SUN = ['luxun', 'panzhang', 'zhanghong', 'guoyong', 'zhugejin', 'buzhi', 'dingfeng', 'quancong', 'zhuran', 'zhuheng'];
  const LATE_SHU = ['madai', 'wangping', 'zhangbao', 'guanxing', 'fazheng', 'masu', 'feiyi', 'zhangwan', 'dongyun'];
  const DEAD_YUAN = ['yuanshao', 'yanliang', 'wenchou', 'shenpei', 'tianfeng', 'guotu'];
  const DEAD_GONG = ['gongsunzan', 'yangang', 'gongsunyue', 'guanjing', 'gongsunfan', 'xianyufu'];
  const DEAD_DONG = ['dongzhuo', 'huaxiong', 'houjin', 'lijue', 'guosi', 'chengong', 'gaoshun'];
  const DEAD_LIU = ['liubiao', 'huangzu', 'kuailiang', 'kuaiyue', 'hanxian'];
  const LATE_ZHU = ['luxun', 'panzhang', 'zhanghong', 'guoyong', 'zhugejin', 'buzhi', 'dingfeng', 'quancong', 'zhuran', 'zhuheng'];

  YG.SCENARIOS = [
    {
      id: '184', year: 184, month: 1, name: '황건의 난', sub: '184년 · 창천의 반란',
      desc: '거록에서 장각이 황건적을 일으켰다. 팔주가 불바다가 된 가운데, 의병을 일으킨 유비와 토벌에 나선 조조·원소·공손찬, 서량의 동탁, 형주 유표, 강동 손씨가 각자의 깃발을 올린다.',
      gold: 900, gearTier: 1,
      playable: ['liubei', 'caocao', 'yuanshao', 'gongsun', 'dongzhuo', 'liubiao', 'sunquan'],
      owner: OWN_184,
      dev: { xuzhou: 14, xiabi: 18, xuchang: 14, jinliu: 16, luoyang: 12, changan: 8, up: 10, jianye: 10 },
      moves: {},
      absent: ['lvbu', 'xuzhu', 'guojia', 'zhanghe', 'gaolan', 'simayi', 'xuhuang', 'yujin', 'caoren', 'caopi', 'caozhen', 'manchong', 'xunyu', 'xunyou', 'jiaxu', 'chengyu', 'dengai', 'dianwei', 'wanglang', 'luxun', 'panzhang', 'zhanghong', 'guoyong', 'zhugejin', 'buzhi', 'dingfeng', 'quancong', 'zhuran', 'zhuheng', 'weixu'].concat(LATE_SHU).filter(function (x) { return !!YG.OFF[x]; }),
      assign: {}
    },
    {
      id: '190', year: 190, month: 1, name: '반동탁 연합', sub: '190년 · 낙양을 불태운 폭군',
      desc: '동탁이 낙양을 무대로 조정을 쥐고 폭정을 일삼자, 원소를 맹주로 한 제후 연합이 일어난다. 유비는 서주에서, 조조는 진류에서, 동탁은 낙양·장안에서 각자의 운명을 연다.',
      gold: 1200, gearTier: 1,
      playable: ['liubei', 'caocao', 'yuanshao', 'dongzhuo', 'sunquan', 'gongsun', 'liubiao'],
      owner: OWN_190,
      dev: {}, moves: {},
      absent: ['lvbu', 'xuzhu', 'guojia', 'zhanghe', 'gaolan', 'simayi', 'xuhuang', 'yujin', 'caoren', 'caopi', 'caozhen', 'manchong', 'xunyou', 'jiaxu', 'chengyu', 'dengai', 'dianwei', 'wanglang', 'panzhang', 'zhanghong', 'guoyong', 'zhugejin', 'buzhi', 'dingfeng', 'quancong', 'zhuran', 'zhuheng', 'luxun', 'weixu'].concat(LATE_SHU).filter(function (x) { return !!YG.OFF[x]; }),
      assign: {}
    },
    {
      id: '194', year: 194, month: 1, name: '군웅할거', sub: '194년 · 서주와 하비',
      desc: '동탁이 죽자 서량의 이각·곽사가 장안을 쥐고, 여포는 서주 하비로 달아나 독자 세력을 세웠다. 유비는 서주에서, 조조는 중원에서, 원소는 하북에서 천하를 노린다.',
      gold: 1200, gearTier: 1,
      playable: ['liubei', 'caocao', 'yuanshao', 'lvbu', 'sunquan', 'liubiao'],
      owner: OWN_194,
      dev: { xuzhou: 20, xiabi: 22, xuchang: 20, jinliu: 20 },
      moves: { lvbu: 'lvbu', chengong: 'lvbu', gaoshun: 'lvbu', zhangliao: 'lvbu', huaxiong: 'lvbu', weixu: 'lvbu' },
      absent: ['dongzhuo', 'houjin', 'guojia', 'simayi', 'xuhuang', 'caopi', 'caozhen', 'xunyou', 'jiaxu', 'dengai', 'wanglang', 'luxun', 'panzhang', 'zhanghong', 'guoyong', 'zhugejin', 'buzhi', 'dingfeng', 'quancong', 'zhuran', 'zhuheng'].concat(LATE_SHU).filter(function (x) { return !!YG.OFF[x]; }),
      assign: { lvbu: { xiabi: ['lvbu', 'chengong', 'gaoshun', 'zhangliao', 'huaxiong', 'weixu'] }, liubei: { xuzhou: ['liubei', 'guanyu', 'zhangfei', 'zhaoyun'] } }
    },
    {
      id: '200', year: 200, month: 1, name: '관도대전', sub: '200년 · 하북의 대결',
      desc: '조조가 천자를 모시고 중원을 쥐자, 하북의 원소가 남하한다. 관도를 사이에 둔 두 영웅의 결전 — 유비는 서주에서, 손책은 강동에서 승부수를 노린다.',
      gold: 1300, gearTier: 2,
      playable: ['caocao', 'yuanshao', 'liubei', 'sunquan', 'liubiao'],
      owner: OWN_200,
      dev: { xuchang: 30, jinliu: 26, luoyang: 22, xuzhou: 18, up: 30, nanpi: 22 },
      moves: { zhangliao: 'caocao' },
      absent: DEAD_GONG.concat(DEAD_DONG, ['lvbu', 'dianwei', 'simayi', 'caopi', 'caozhen', 'wanglang'], ['luxun', 'guoyong', 'buzhi', 'dingfeng', 'quancong', 'zhuran', 'zhuheng', 'zhugejin', 'panzhang0'], LATE_SHU).filter(function (x) { return !!YG.OFF[x]; }),
      assign: {}
    },
    {
      id: '208', year: 208, month: 10, name: '적벽대전', sub: '208년 10월 가을 · 장강의 불바람',
      desc: '하북을 평정한 조조가 팔십만 대군으로 남하한다. 유비는 형주에서, 손권은 강동에서, 조조는 북방 이십여 성을 거느리고 장강 너머 천하를 다툰다.',
      gold: 1600, gearTier: 2,
      playable: ['caocao', 'sunquan', 'liubei'],
      owner: OWN_208,
      dev: { xuchang: 44, luoyang: 38, xuzhou: 30, changan: 34, jianye: 30, xiangyang: 24, jiangling: 22 },
      moves: { zhangliao: 'caocao', zhanghe: 'caocao', gaolan: 'caocao', wenpin: 'caocao', caimao: 'caocao', kuaiyue: 'caocao', kuailiang: 'liubei', zhugeliang: 'liubei', zhouchang: 'liubei', liaohua: 'liubei', ganning: 'sunquan', xushu: 'liubei' },
      absent: DEAD_YUAN.concat(DEAD_GONG, DEAD_DONG, ['lvbu', 'dianwei', 'guojia', 'dongqian', 'liubiao', 'huangzu', 'hanxian', 'taishici', 'dengai'], ['guoyong', 'buzhi', 'dingfeng', 'quancong', 'zhuran', 'zhuheng'], LATE_SHU, ['jiangwei']).filter(function (x) { return !!YG.OFF[x]; }),
      assign: { caocao: { xuzhou: ['caocao', 'zhangliao', 'yuejin', 'lidian'], xiabi: ['xiahoudun', 'zhanghe', 'wenpin', 'gaolan'], xuchang: ['xiahouyuan', 'xuzhu', 'xunyou', 'jiaxu'], luoyang: ['xuhuang', 'yujin', 'chengyu'], xiangyang: ['caoren', 'simayi', 'manchong', 'caopi'] }, liubei: { jiangling: ['liubei', 'guanyu', 'zhangfei', 'zhaoyun', 'zhugeliang', 'xushu'] } }
    },
    {
      id: '214', year: 214, month: 6, name: '익주 평정', sub: '214년 · 유비, 성도에 들다',
      desc: '적벽의 승리 뒤 유비는 형주를 발판 삼아 익주로 들어가 성도를 함락했다. 조조는 위를, 손권은 강동과 형주 남부를, 장로는 아직 한중을 지키고 있다.',
      gold: 1800, gearTier: 3,
      playable: ['liubei', 'caocao', 'sunquan', 'zhanglu'],
      owner: OWN_214,
      dev: { xuchang: 50, luoyang: 44, xuzhou: 36, changan: 40, jianye: 38, xiangyang: 32, jiangling: 30, chengdu: 26, hanzhong: 22 },
      moves: { zhangliao: 'caocao', zhanghe: 'caocao', wenpin: 'caocao', caimao: 'caocao', kuaiyue: 'caocao', xushu: 'caocao', zhugeliang: 'liubei', zhouchang: 'liubei', liaohua: 'liubei', machao: 'liubei', huangzhong: 'liubei', pangtong: 'liubei', weiyan: 'liubei', yanan: 'liubei', liuzhang: 'liubei', liyan: 'liubei', kuailiang: 'liubei', mizhu: 'liubei', madai: 'liubei', zhangbao: 'liubei', guanxing: 'liubei', fazheng: 'liubei', masu: 'liubei', feiyi: 'liubei', zhangwan: 'liubei', dongyun: 'liubei', jianyong: 'liubei', sunqian: 'liubei', pangde: 'zhanglu' },
      absent: DEAD_YUAN.concat(DEAD_GONG, DEAD_DONG, ['lvbu', 'dianwei', 'guojia', 'dongqian', 'liubiao', 'huangzu', 'hanxian', 'liuzhang', 'zhangren', 'lengbao', 'mateng', 'zhouyu', 'taishici', 'wanglang', 'jiangwei', 'weixu'], ['dingfeng', 'quancong', 'zhuran', 'zhuheng', 'buzhi', 'guoyong'], ['wangping'], ['zhanghong0']).filter(function (x) { return !!YG.OFF[x]; }),
      assign: { liubei: { chengdu: ['liubei', 'zhugeliang', 'pangtong', 'huangzhong', 'fazheng', 'machao'], xiangyang: ['guanyu', 'zhangfei', 'zhaoyun', 'weiyan', 'madai'], jiangling: ['zhouchang', 'liaohua', 'mizhu'] }, zhanglu: { hanzhong: ['zhanglu', 'yangren', 'yanpu', 'zhangwei', 'pangde'] } }
    },
    {
      id: '220', year: 220, month: 3, name: '삼국정립', sub: '220년 · 위·촉·오의 시대',
      desc: '조조가 세상을 떠나자 조비가 위를 계승해 위·촉·오 삼국이 정립했다. 조비의 위는 중원과 하북을, 유비의 촉은 한중과 성도를, 손권의 오는 강동과 형주를 거느리고 마지막 천하를 다툰다.',
      gold: 2200, gearTier: 3,
      playable: ['liubei', 'caocao', 'sunquan'],
      owner: OWN_220,
      dev: { xuchang: 60, luoyang: 55, xuzhou: 48, changan: 50, jianye: 50, kuaiji: 42, xiangyang: 44, jiangling: 40, chengdu: 40, hanzhong: 36 },
      moves: { zhangliao: 'caocao', zhanghe: 'caocao', wenpin: 'caocao', caimao: 'caocao', kuaiyue: 'caocao', xushu: 'caocao', zhugeliang: 'liubei', zhouchang: 'liubei', liaohua: 'liubei', machao: 'liubei', huangzhong: 'liubei', weiyan: 'liubei', yanan: 'liubei', jiangwei: 'liubei', mizhu: 'liubei', wanglang: 'caocao', madai: 'liubei', zhangbao: 'liubei', guanxing: 'liubei', fazheng: 'liubei', masu: 'liubei', feiyi: 'liubei', zhangwan: 'liubei', dongyun: 'liubei', jianyong: 'liubei', sunqian: 'liubei', wangping: 'liubei' },
      absent: DEAD_YUAN.concat(DEAD_GONG, DEAD_DONG, ['lvbu', 'dianwei', 'guojia', 'dongqian', 'liubiao', 'huangzu', 'kuailiang', 'hanxian', 'liuzhang', 'zhangren', 'lengbao', 'liyan', 'mateng', 'pangde', 'xunyu', 'xiahouyuan', 'yuejin', 'lidian', 'xiahoudun', 'guanyu', 'zhouyu', 'taishici', 'huanggai', 'chengpu', 'lvmeng', 'ganning', 'zhanglu', 'yangren', 'yanpu', 'zhangwei', 'yangsong', 'yuanshu', 'jiling', 'zhangxun', 'shixie', 'weixu', 'zhanghong', ], []).filter(function (x) { return !!YG.OFF[x]; }),
      assign: {
        caocao: { xuchang: ['caocao', 'simayi', 'xunyou', 'jiaxu', 'caopi', 'caozhen', 'caohong', 'chengyu'], luoyang: ['xuhuang', 'yujin', 'manchong'], changan: ['zhangliao', 'zhanghe', 'caoren'] },
        liubei: { chengdu: ['liubei', 'zhugeliang', 'zhaoyun', 'fazheng', 'machao', 'huangzhong'], hanzhong: ['zhangfei', 'weiyan', 'wangping', 'yanan', 'madai', 'feiyi'], yongan: ['zhouchang', 'liaohua', 'zhangbao'] },
        sunquan: { jianye: ['sunquan', 'luxun', 'zhangzhao', 'zhugejin', 'zhuran', 'zhuheng'], xiangyang: ['dingfeng', 'panzhang', 'zhoutai'], jiangling: ['handang', 'xusheng', 'lingtong'] }
      }
    }
  ];
  // assign의 더미 키 제거 (구성 단순화용 → 빈 배열은 무시됨)
  YG.SCENARIOS.forEach(function (s) {
    Object.keys(s.assign || {}).forEach(function (f) {
      Object.keys(s.assign[f]).forEach(function (cid) { if (!YG.castleById[cid]) delete s.assign[f][cid]; });
    });
  });
  YG.scenarioById = {};
  YG.SCENARIOS.forEach(function (s) { YG.scenarioById[s.id] = s; });
  // ------------------------------------------------------------
  //  v2.8 — 모든 군주 선택 해금
  //  시나리오에 성을 가진 세력은 빠짐없이 플레이 가능.
  //  기존 대세력(sc.majors) 순서를 앞에 두고, 나머지 세력은 FACTIONS 선언 순으로 뒤에 붙인다.
  // ------------------------------------------------------------
  YG.SCENARIOS.forEach(function (s) {
    s.majors = s.playable.slice();
    const owners = [];
    YG.CASTLES.forEach(function (c) { const f = s.owner[c.id]; if (owners.indexOf(f) < 0) owners.push(f); });
    const fOrder = Object.keys(YG.FACTIONS);
    owners.filter(function (f) { return s.playable.indexOf(f) < 0; })
      .sort(function (a, b) { return fOrder.indexOf(a) - fOrder.indexOf(b); })
      .forEach(function (f) { s.playable.push(f); });
  });
  YG.castleGenName = ['수비대장', '수비부대장', '수비창병', '수비궁수', '수비기병', '수비방패병'];
  YG.sizeLv = { '소도시': 2, '중소도시': 4, '중도시': 6, '대도시': 8 };
  // ------------------------------------------------------------
  //  v3.5 — 삼국지6 DB 추가 장수 98명의 시나리오 등장 규칙(생몰·활약 시기)과 세력 이동
  // ------------------------------------------------------------
  const V35_PRESENT = {"zhangyun": ["194", "200", "208"], "liuqi": ["194", "200"], "sufei": ["194", "200"], "wangwei": ["194", "200"], "caixun": ["194", "200"], "xingdaorong": ["194", "200"], "baolong": ["194", "200"], "liuxian": ["194", "200"], "yangfeng": ["194"], "yuanyin": ["194"], "leibo": ["194"], "hanxian2": ["194"], "hansui": ["184", "190", "194", "200", "208"], "matie": ["194", "200", "208"], "maxiu": ["194", "200", "208"], "liangxing": ["194", "200", "208"], "chengyin": ["194", "200", "208"], "chengyi": ["194", "200", "208"], "zhangheng": ["194", "200", "208"], "mawan": ["194", "200", "208"], "liuyan": ["190"], "wanglu": ["194", "200", "208"], "zhangsong": ["194", "200", "208"], "yanghuai": ["194", "200", "208"], "gaopei": ["194", "200", "208"], "liru": ["184", "190", "194"], "caiyong": ["184", "190", "194"], "xurong": ["184", "190", "194"], "dongmin": ["184", "190", "194"], "zhangji": ["184", "190", "194"], "fanchou": ["184", "190", "194"], "danjing": ["184", "190", "194"], "gongsunxu": ["184", "190", "194"], "tiankai": ["184", "190", "194"], "gongsunkang": ["200", "208", "214"], "gongsunyeon": ["220"], "gongsundu": ["190", "194"], "jiafan": ["220"], "caoxing": ["194"], "yangbo": ["194", "200", "208", "214"], "haozhao": ["208", "214", "220"], "simashi": ["220"], "simazhao": ["220"], "zhonghui": ["220"], "yanghu": ["220"], "duyu": ["220"], "guohuai": ["208", "214", "220"], "chentai": ["214", "220"], "caozhang": ["194", "200", "208", "214", "220"], "zhangxiu": ["184", "190", "194"], "xiahoushang": ["200", "208", "214", "220"], "caochun": ["184", "190", "194", "200", "208"], "caoang": ["184", "190", "194"], "jiachong": ["220"], "dongzhao": ["194", "200", "208", "214", "220"], "liuye": ["200", "208", "214", "220"], "guanping": ["200", "208", "214"], "guansuo": ["214", "220"], "maliang": ["200", "208", "214", "220"], "chendeng": ["184", "190", "194", "200"], "huangquan": ["208", "214", "220"], "lihui": ["214", "220"], "zhangyi": ["220"], "huojun": ["208", "214"], "xiangchong": ["214", "220"], "liaoli": ["214", "220"], "liufeng": ["208", "214"], "mengda": ["208", "214"], "zhugezhan": ["220"], "dengzhi": ["214", "220"], "sunjian": ["184", "190"], "sunce": ["190", "194", "200"], "lusu": ["200", "208", "214"], "lukang": ["220"], "zhugeke": ["220"], "sunshao": ["200", "208", "214", "220"], "sunhuan": ["220"], "zumao": ["184", "190"], "kanze": ["194", "200", "208", "214", "220"], "zhuju": ["200", "208", "214", "220"], "chenwu": ["194", "200", "208", "214"], "heqi": ["200", "208", "214", "220"], "jiangqin": ["194", "200", "208", "214"], "lingcao": ["194", "200"], "jushou": ["184", "190", "194", "200"], "xinping": ["184", "190", "194", "200"], "yuanxi": ["190", "194", "200"], "chunyuqiong": ["184", "190", "194", "200"], "fengji": ["184", "190", "194", "200"], "yuantan": ["190", "194", "200"], "huangfusong": ["184", "190"], "zhujun": ["184", "190"], "luzhi": ["184", "190"], "wangyun": ["184", "190", "194"], "kongrong": ["184", "190", "194", "200"], "panfeng": ["184", "190"], "liuyao": ["194"], "zhangying": ["194"]};
  const V35_MOVES = {"208": {"mengda": "liuzhang", "zhangyun": "caocao", "gongsunkang": "caocao"}, "214": {"mengda": "liubei", "gongsunkang": "caocao"}, "220": {"mengda": "caocao", "gongsunyeon": "caocao", "jiafan": "caocao"}, "200": {"gongsunkang": "caocao"}};
  YG.SCENARIOS.forEach(function (s) {
    YG.OFFICER_IDS.forEach(function (id) {
      if (!V35_PRESENT[id]) return;
      if (V35_PRESENT[id].indexOf(s.id) < 0 && s.absent.indexOf(id) < 0) s.absent.push(id);
    });
    const mv = V35_MOVES[s.id];
    if (mv) Object.keys(mv).forEach(function (id) { s.moves[id] = mv[id]; });
  });
  YG.V35_ADDED = ["zhangyun", "liuqi", "sufei", "wangwei", "caixun", "xingdaorong", "baolong", "liuxian", "yangfeng", "yuanyin", "leibo", "hanxian2", "hansui", "matie", "maxiu", "liangxing", "chengyin", "chengyi", "zhangheng", "mawan", "liuyan", "wanglu", "zhangsong", "yanghuai", "gaopei", "liru", "caiyong", "xurong", "dongmin", "zhangji", "fanchou", "danjing", "gongsunxu", "tiankai", "gongsunkang", "gongsunyeon", "gongsundu", "jiafan", "caoxing", "yangbo", "haozhao", "simashi", "simazhao", "zhonghui", "yanghu", "duyu", "guohuai", "chentai", "caozhang", "zhangxiu", "xiahoushang", "caochun", "caoang", "jiachong", "dongzhao", "liuye", "guanping", "guansuo", "maliang", "chendeng", "huangquan", "lihui", "zhangyi", "huojun", "xiangchong", "liaoli", "liufeng", "mengda", "zhugezhan", "dengzhi", "sunjian", "sunce", "lusu", "lukang", "zhugeke", "sunshao", "sunhuan", "zumao", "kanze", "zhuju", "chenwu", "heqi", "jiangqin", "lingcao", "jushou", "xinping", "yuanxi", "chunyuqiong", "fengji", "yuantan", "huangfusong", "zhujun", "luzhi", "wangyun", "kongrong", "panfeng", "liuyao", "zhangying"];
  YG.V35_PRESENT = V35_PRESENT;

  // ------------------------------------------------------------
  //  v4.3 — 신규 장수 77명(총 300명) 생몰·활약 시기별 등장 시나리오 + 세력 이동
  //  · PRESENT에 없는 신규 장수 = 재야(wanderer·bandit·tribal)로 모든 시나리오에서 주점·의뢰로 등장
  // ------------------------------------------------------------
  const V43_PRESENT = {
    // 위(조조군)
    caozhi: ['208', '214', '220'], caoxiu: ['200', '208', '214', '220'], caorui: ['220'],
    xiahouba: ['214', '220'], xinpi: ['190', '194', '200', '208', '214', '220'],
    chenqun: ['200', '208', '214', '220'], yangxiu: ['208', '214'], wangshuang: ['214', '220'],
    tianyu: ['208', '214', '220'], qianzhao: ['208', '214', '220'], wangling: ['214', '220'],
    // 촉(유비군)
    liushan: ['214', '220'], yangyi: ['214', '220'], chendao: ['208', '214', '220'],
    wuyi: ['208', '214', '220'], wuban: ['214', '220'], zhangyi2: ['214', '220'],
    huoyi: ['214', '220'], lvkai: ['214', '220'], qiaozhou: ['214', '220'],
    luoxian: ['220'], machung: ['214', '220'],
    // 오(손권군)
    lvfan: ['194', '200', '208', '214', '220'], panjun: ['214', '220'], lvdai: ['200', '208', '214', '220'],
    zhangwen: ['214', '220'], xuezong: ['214', '220'], shiyi_wu: ['214', '220'], zhuyi: ['214', '220'],
    sunyi: ['184', '190', '194', '200'], sunyu: ['184', '190', '194', '200', '208', '214'],
    sunjiao: ['184', '190', '194', '200', '208', '214'],
    // 원소군
    xuyou: ['190', '194', '200'], xunchen: ['190', '194', '200'], gaogan: ['190', '194', '200'],
    yuanshang: ['200'], lvkuang: ['194', '200'], lvxiang: ['194', '200'],
    // 동탁군 · 여포군
    lisu: ['184', '190'], niufu: ['184', '190'],
    houcheng: ['194'], songxian: ['194'], chenglian: ['194'],
    // 유표군
    liucong: ['194', '200', '208'], wangcan: ['194', '200', '208'], yiji: ['194', '200', '208', '214', '220'],
    xianglang: ['200', '208', '214', '220'], fuxun: ['194', '200', '208'],
    zhanghu: ['184', '190', '194', '200'], chensheng: ['184', '190', '194', '200'], denglong: ['184', '190', '194', '200'],
    // 유장군
    liugui: ['194', '200', '208'], dengxian: ['194', '200', '208'], wulan: ['200', '208', '214', '220'],
    // 원술군
    qiaorui: ['190', '194'], chenlan: ['184', '190', '194'], yuejiu: ['184', '190', '194'],
    lifeng: ['184', '190', '194'], yanxiang: ['194'],
    // 사섭군 (220년에는 손권에게 복속)
    shiyi: ['184', '190', '194', '200', '208', '214', '220'], shiwu: ['184', '190', '194', '200', '208', '214', '220'],
    shihui: ['184', '190', '194', '200', '208', '214', '220'], shier: ['184', '190', '194', '200', '208', '214', '220'],
    shiguang: ['184', '190', '194', '200', '208', '214', '220'], shiyou: ['184', '190', '194', '200', '208', '214', '220'],
    // 마등군 · 공손군
    yanxing: ['190', '194', '200', '208'], chenggongying: ['190', '194', '200', '208'],
    gongsungong: ['190', '194', '200', '208', '214', '220'], beiyan: ['220']
  };
  const V43_MOVES = {
    '200': { gongsungong: 'caocao' },
    '208': { xinpi: 'caocao', yiji: 'liubei', xianglang: 'liubei', gongsungong: 'caocao' },
    '214': { xinpi: 'caocao', yiji: 'liubei', xianglang: 'liubei', wuyi: 'liubei', wulan: 'liubei', gongsungong: 'caocao' },
    '220': {
      xinpi: 'caocao', yiji: 'liubei', xianglang: 'liubei', wuyi: 'liubei', wulan: 'liubei', gongsungong: 'caocao', beiyan: 'caocao',
      shixie: 'sunquan', shiyi: 'sunquan', shiwu: 'sunquan', shihui: 'sunquan', shier: 'sunquan', shiguang: 'sunquan', shiyou: 'sunquan'
    }
  };
  YG.SCENARIOS.forEach(function (s) {
    YG.OFFICER_IDS.forEach(function (id) {
      if (!V43_PRESENT[id]) return;
      if (V43_PRESENT[id].indexOf(s.id) < 0 && s.absent.indexOf(id) < 0) s.absent.push(id);
    });
    const mv = V43_MOVES[s.id];
    if (mv) Object.keys(mv).forEach(function (id) { s.moves[id] = mv[id]; const ix = s.absent.indexOf(id); if (ix >= 0) s.absent.splice(ix, 1); });
  });
  YG.V43_ADDED = Object.keys(V43_PRESENT).concat(['zuoci', 'zhangjue', 'zhangbao2', 'zhangliang', 'mengyou', 'mulu', 'wutugu', 'jinhuansanjie']);
  YG.V43_PRESENT = V43_PRESENT;
  YG.V43_MOVES = V43_MOVES;








  // ------------------------------------------------------------
  //  v4.4 — 역사 고증: 시나리오별 군주(leaderId) · 생몰년/활약 연대표 · 세력별 장수 배치
  //   LIFE[id] = [출생년, 사망년, 사망월(0=연말), 출사·활약 시작년(0=없음), 'P'=왕족(나이 제한 예외)]
  //   · 시나리오 연월(Y, M) 기준 — 출생+15년 > Y 이면 미성년으로 제외, 사망년 < Y 또는 (Y=사망년 && M>=사망월)이면 제외.
  //   · 시나리오별 역사 군주(SCENARIO_LORDS): 오(손견→손책→손권), 동탁군(동탁→이각), 위(220년 3월 조비), 유장군(유언) 등.
  // ------------------------------------------------------------
  const V44_LIFE = {liubei:[161,223], guanyu:[160,220,1,0], zhangfei:[165,221], zhaoyun:[168,229], caocao:[155,220,3,0], xiahoudun:[157,220,4,0], xuzhu:[170,226], guojia:[170,207], xiahouyuan:[160,219], yuejin:[160,218], lidian:[174,215], yuanshao:[154,202], yanliang:[160,200,4,0], wenchou:[160,200,4,0], shenpei:[160,204], tianfeng:[160,200], zhanghe:[167,231], gaolan:[170,230], guotu:[160,205], gongsunzan:[150,199,3,0], yangang:[155,191], gongsunyue:[160,191], guanjing:[160,199], gongsunfan:[160,199], xianyufu:[165,230], dongzhuo:[139,192,5,0], lvbu:[161,199,2,0], huaxiong:[160,191], houjin:[160,192], lijue:[160,198], guosi:[160,197], zhangliao:[169,222], chengong:[160,198], gaoshun:[160,198], liubiao:[142,208,8,0], caimao:[160,220], huangzu:[150,208,4,0], kuailiang:[160,210], kuaiyue:[160,214], wenpin:[165,226], hanxian:[160,215], sunquan:[182,252], zhouyu:[175,210], taishici:[166,206], huanggai:[145,215], lvmeng:[178,220,1,0], chengpu:[140,215], lingtong:[189,217], xusheng:[177,227], liuzhang:[162,219], zhangren:[160,214], yanan:[150,220], lengbao:[160,214], liyan:[160,234], zhanglu:[150,216], yangren:[170,215], yanpu:[160,240], zhangwei:[170,215], luxun:[183,245], handang:[145,226], zhoutai:[150,223], panzhang:[160,234], zhangzhao:[156,236], zhanghong:[152,212], guoyong:[168,243], zhugejin:[174,241], buzhi:[165,247], dingfeng:[190,271], quancong:[198,249], zhuran:[182,249], zhuheng:[177,238], madai:[175,230], wangping:[180,248], zhangbao:[190,230], guanxing:[190,225], fazheng:[176,220], masu:[190,228], feiyi:[195,253], zhangwan:[187,246], dongyun:[192,246], jianyong:[160,225], sunqian:[160,215], simayi:[179,251,12,208], xuhuang:[169,227], yujin:[159,221], caoren:[168,223], caohong:[169,232], caopi:[187,226], caozhen:[179,231], manchong:[170,242], xunyu:[163,212], xunyou:[157,214], jiaxu:[147,223], chengyu:[141,220], dengai:[197,264,12,220], dianwei:[160,197], mateng:[150,212], pangde:[170,219], yuanshu:[155,199,6,0], jiling:[155,200], zhangxun:[160,200], shixie:[137,226], weixu:[165,199], yangsong:[165,215], huatuo:[145,208], zhouchang:[170,220], liaohua:[170,264], guanhai:[160,195], yanbaihu:[150,196], wanglang:[150,228], simaju:[160,200], menghuo:[190,230], zhurong:[195,235], ganning:[175,220], zhangkai:[160,200], zhugeliang:[181,234], dongqian:[132,194], machao:[176,222], huangzhong:[148,220], xushu:[168,230], pangtong:[179,214,8,0], weiyan:[170,234], jiangwei:[202,264,12,228], majun:[180,240], mizhu:[160,221], zhangyun:[165,210], liuqi:[176,209], sufei:[165,215], wangwei:[165,210], caixun:[165,210], xingdaorong:[165,210], baolong:[165,210], liuxian:[165,210], yangfeng:[150,197], yuanyin:[165,200], leibo:[160,200], hanxian2:[150,197], hansui:[140,215], matie:[170,212], maxiu:[175,212], liangxing:[170,212], chengyin:[170,215], chengyi:[170,211], zhangheng:[165,215], mawan:[170,212], liuyan:[130,194], wanglu:[165,214], zhangsong:[170,212], yanghuai:[165,212], gaopei:[165,212], liru:[150,192], caiyong:[133,192], xurong:[155,192], dongmin:[155,192], zhangji:[155,196], fanchou:[160,195], danjing:[160,199], gongsunxu:[170,199], tiankai:[160,199], gongsunkang:[170,221], gongsunyeon:[190,238], gongsundu:[150,204], jiafan:[180,238], caoxing:[165,199], yangbo:[170,215], haozhao:[175,229], simashi:[208,255], simazhao:[211,265], zhonghui:[225,264], yanghu:[221,278], duyu:[222,285], guohuai:[180,255], chentai:[200,260], caozhang:[185,223], zhangxiu:[160,207], xiahoushang:[180,226], caochun:[170,210], caoang:[177,197], jiachong:[217,282], dongzhao:[156,236], liuye:[170,234], guanping:[178,219], guansuo:[185,230], maliang:[187,222], chendeng:[163,201], huangquan:[170,240], lihui:[170,231], zhangyi:[195,254], huojun:[178,217], xiangchong:[190,240], liaoli:[170,230], liufeng:[180,220,2,0], mengda:[170,228], zhugezhan:[227,263], dengzhi:[170,251], sunjian:[155,191], sunce:[175,200,5,0], lusu:[172,217], lukang:[226,274], zhugeke:[203,253], sunshao:[188,241], sunhuan:[198,223], zumao:[155,195], kanze:[170,243], zhuju:[194,250], chenwu:[177,215], heqi:[170,227], jiangqin:[165,221], lingcao:[150,203], jushou:[155,200], xinping:[160,204], yuanxi:[175,207], chunyuqiong:[160,200], fengji:[160,202], yuantan:[173,205], huangfusong:[140,195], zhujun:[140,195], luzhi:[139,192], wangyun:[137,192], kongrong:[153,208,9,0], panfeng:[160,191], liuyao:[156,197], zhangying:[160,200], caozhi:[192,232], caoxiu:[175,228], caorui:[205,239], xiahouba:[190,259], xinpi:[170,235], chenqun:[167,237], yangxiu:[175,219,8,0], wangshuang:[180,228], tianyu:[171,252], qianzhao:[175,231], wangling:[172,251], liushan:[207,271,12,0,'P'], yangyi:[175,235], chendao:[170,230], wuyi:[160,237], wuban:[170,230], zhangyi2:[195,264], huoyi:[195,270], lvkai:[190,225], qiaozhou:[201,270], luoxian:[218,270], machung:[185,249], lvfan:[160,228], panjun:[165,239], lvdai:[161,256], zhangwen:[193,228], xuezong:[165,243], shiyi_wu:[165,245], zhuyi:[180,257], sunyi:[184,204], sunyu:[177,215], sunjiao:[177,219], xuyou:[160,204], xunchen:[165,205], gaogan:[165,206], yuanshang:[177,207], lvkuang:[170,230], lvxiang:[170,230], lisu:[160,192], niufu:[155,192], houcheng:[165,199], songxian:[165,199], chenglian:[165,199], liucong:[175,220], wangcan:[177,217], yiji:[165,220], xianglang:[167,247], fuxun:[165,220], zhanghu:[165,210], chensheng:[165,210], denglong:[165,210], liugui:[170,214], dengxian:[170,214], wulan:[170,218], qiaorui:[160,197], chenlan:[160,199], yuejiu:[160,197], lifeng:[160,197], yanxiang:[160,200], shiyi:[150,230], shiwu:[150,230], shihui:[170,226], shier:[170,230], shiguang:[170,230], shiyou:[170,230], yanxing:[160,230], chenggongying:[165,230], gongsungong:[170,230], beiyan:[185,238], zuoci:[150,220], zhangjue:[150,184,10,0], zhangbao2:[160,184,10,0], zhangliang:[160,184,10,0], mengyou:[195,235], mulu:[190,230], wutugu:[190,230], jinhuansanjie:[195,230]};
  const V44_LORDS = {
    '184': { sunquan: 'sunjian', liuzhang: 'liuyan' },
    '190': { sunquan: 'sunjian', liuzhang: 'liuyan' },
    '194': { sunquan: 'sunce', dongzhuo: 'lijue' },
    '200': { sunquan: 'sunce' },
    '208': { liubiao: 'liucong' },
    '214': {},
    '220': { caocao: 'caopi' }
  };
  // 시나리오별 추가 등장(생몰상 가능하지만 기존 표에서 빠졌던 인물) / 추가 제외(세력 규모·역사 배치에 따른 조정)
  const V44_PRESENT_ADD = {
    '184': ['liuyan', 'lvfan', 'jiangqin', 'caoren'],
    '190': ['lvfan', 'lingcao'],
    '194': [],
    '200': [],
    '208': ['liuqi'],
    '214': ['xunyou', 'gaolan'],
    '220': ['xiahoudun', 'mengda', 'dengai', 'gaolan', 'lvkuang', 'lvxiang', 'jiangqin', 'ganning']
  };
  const V44_PRESENT_DROP = {
    '184': ['zhaoyun', 'sunqian', 'chendeng', 'zhangxiu', 'xinping', 'chunyuqiong', 'guotu', 'yangang', 'gongsunyue', 'xianyufu', 'houjin', 'dongmin', 'zhangji', 'fanchou', 'lisu', 'niufu', 'hanxian', 'zhangyun', 'sufei', 'wangwei', 'caixun', 'xingdaorong', 'baolong', 'liuxian', 'yiji', 'xianglang', 'fuxun', 'zhanghu', 'chensheng', 'denglong', 'taishici', 'zhoutai', 'zhangzhao'],
    '190': ['zhaoyun', 'sunqian', 'chendeng', 'zhangxiu', 'yuanxi', 'yuantan', 'xuyou', 'xinpi', 'gongsunxu', 'gongsundu', 'gongsungong', 'dongmin', 'fanchou', 'zhanghu', 'chensheng', 'taishici', 'zhoutai', 'zhangzhao', 'zhouyu', 'shier', 'shiguang', 'shiyou'],
    '194': ['zhaoyun', 'zhangxiu', 'yuanxi', 'yuantan', 'lvkuang', 'lvxiang', 'gongsunxu', 'songxian', 'chenglian', 'sufei', 'wangwei', 'caixun', 'xingdaorong', 'baolong', 'liuxian', 'zhanghu', 'chensheng', 'lvmeng', 'xusheng', 'sunyu', 'sunjiao', 'kanze', 'maxiu', 'liangxing', 'chengyi', 'zhangheng', 'mawan', 'yangfeng', 'leibo', 'hanxian2', 'shier', 'shiguang', 'shiyou'],
    '200': ['chendeng', 'gongsungong', 'sufei', 'wangwei', 'caixun', 'baolong', 'chensheng', 'denglong', 'zhanghu', 'sunyi', 'sunyu', 'sunjiao', 'zhanghong', 'heqi', 'lvdai', 'maxiu', 'liangxing', 'mawan', 'shier', 'shiguang', 'shiyou'],
    '208': ['gongsungong', 'sunjiao', 'liugui', 'dengxian', 'maxiu', 'liangxing', 'mawan', 'shier', 'shiguang', 'shiyou', 'liaohua', 'huojun', 'xianglang'],
    '214': ['zhangbao', 'guanxing', 'guansuo', 'wangping', 'feiyi', 'dongyun', 'zhangwan', 'zhangyi2', 'huoyi', 'xiangchong', 'yangyi', 'machung', 'liaoli', 'liushan', 'zhuju', 'zhuyi', 'yangbo', 'shier', 'shiguang', 'shiyou'],
    '220': ['zhangbao', 'guanxing', 'guansuo', 'zhangyi2', 'huoyi', 'lvkai', 'dengzhi', 'yangyi', 'zhouchang', 'zhugeke', 'shiyou']
  };
  // 시나리오별 세력 이동 추가 (기존 V35/V43 moves 뒤에 적용)
  const V44_MOVES = {
    '190': { mizhu: 'liubei' },
    '200': { gaolan: 'yuanshao', zhanghe: 'yuanshao' },
    '214': { gaolan: 'caocao' },
    '220': { gongsunkang: 'caocao', xianyufu: 'caocao', ganning: 'sunquan', gaolan: 'caocao', lvkuang: 'caocao', lvxiang: 'caocao' }
  };
  function v44Eligible(sc, id) {
    const L = V44_LIFE[id]; if (!L) return true;
    const born = L[0], died = L[1], diedM = L[2] || 12, first = L[3] || 0, flag = L[4];
    if (flag !== 'P' && born && sc.year < born + 15) return false;   // 최소 출사 연령 15세
    if (died) { if (sc.year > died) return false; if (sc.year === died && sc.month >= diedM) return false; }
    if (first && sc.year < first) return false;
    return true;
  }
  YG.SCENARIOS.forEach(function (sc) {
    // ① 시나리오별 세력 이동 추가 (이동한 장수는 제외 목록에서 뺀다)
    const mv44 = V44_MOVES[sc.id] || {};
    Object.keys(mv44).forEach(function (id) { sc.moves[id] = mv44[id]; const ix = sc.absent.indexOf(id); if (ix >= 0) sc.absent.splice(ix, 1); });
    // ② 기존 표(V35/V43 PRESENT) 보정
    (V44_PRESENT_ADD[sc.id] || []).forEach(function (id) { const ix = sc.absent.indexOf(id); if (ix >= 0) sc.absent.splice(ix, 1); });
    // ② 생몰년·활약 시기 위반 → 제외
    YG.OFFICER_IDS.forEach(function (id) {
      if (!v44Eligible(sc, id)) { if (sc.absent.indexOf(id) < 0) sc.absent.push(id); }
    });
    // ③ 시나리오별 세력 규모 조정 제외
    (V44_PRESENT_DROP[sc.id] || []).forEach(function (id) { if (sc.absent.indexOf(id) < 0) sc.absent.push(id); });
    // ④ 역사 군주 (그 세력에 실제로 남아 있을 때만 적용)
    sc.lords = {};
    const L = V44_LORDS[sc.id] || {};
    Object.keys(L).forEach(function (fid) {
      const lid = L[fid]; if (!lid) return;
      if (sc.absent.indexOf(lid) >= 0) return;
      const o = YG.OFF[lid]; if (!o) return;
      const base = sc.moves && sc.moves[lid] ? sc.moves[lid] : o.faction;
      if (o.type === 'faction' && base === fid) sc.lords[fid] = lid;
    });
  });
  YG.V44_LIFE = V44_LIFE;
  YG.V44_LORDS = V44_LORDS;
  YG.V44_PRESENT_ADD = V44_PRESENT_ADD;
  YG.V44_PRESENT_DROP = V44_PRESENT_DROP;
  YG.V44_MOVES = V44_MOVES;
  YG.V44_ELIGIBLE = v44Eligible;

  // ------------------------------------------------------------
  //  v4.4 — 재야(在野) 장수: 연고 성(WANDER_HOME) · 세력별 계열 취향(FACTION_TASTE)
  //   · 활동 가능한 재야형 장수는 시나리오 시작 시 연고 성에 머물며, 그 마을 주점에서 만난다.
  //   · 월이 지날 때 잔류 / 인접 성 이동 / 그 성 주인의 AI 등용 중 하나가 확률로 일어난다.
  // ------------------------------------------------------------
  YG.WANDER_HOME = {
    zhugeliang: ['xiangyang', 'xinye'], xushu: ['xinye', 'xiangyang'], pangtong: ['xiangyang', 'jiangling'],
    weiyan: ['xiangyang', 'wancheng'], huangzhong: ['changsha', 'jiangling'], jiangwei: ['tianshui', 'anding'],
    huatuo: ['xuzhou', 'shouchun'], majun: ['luoyang', 'xuchang'], mizhu: ['xuzhou', 'xiaopei'],
    dongqian: ['xuzhou'], huangfusong: ['luoyang'], zhujun: ['luoyang'], luzhi: ['luoyang', 'beihai'],
    wangyun: ['changan', 'luoyang'], kongrong: ['beihai'], panfeng: ['up', 'jinyang'],
    liuyao: ['shouchun', 'jianye'], zhangying: ['jianye', 'shouchun'], zuoci: ['lujiang', 'shouchun']
  };
  YG.FACTION_TASTE = {
    liubei: [0, 1, 3, 6, 8, 10], caocao: [0, 2, 4, 7, 8, 10], sunquan: [1, 3, 5, 6, 10], yuanshao: [3, 4, 9],
    gongsun: [3, 4, 6], dongzhuo: [4, 9, 0], lvbu: [4, 3, 9], liubiao: [1, 5, 8], liuzhang: [0, 1, 2],
    zhanglu: [0, 9, 10], mateng: [3, 4, 6], yuanshu: [0, 3], jiaozhi: [1, 5, 10]
  };

  // ------------------------------------------------------------
  //  v4.0 — 일기토 명대사 · 라이벌 전용 대사 · 무명/병종별 대사 풀
  //   named[id] : open(개전 도발) / crit(회심의 일격 컷인) / win(승리) / lose(패배)
  //   generic[category] : bandit(산적) · pirate(해적) · tribal(이민족) · soldier(정규군 병사) · captain(수비/침공대장) · officer(전용 대사 없는 일반 장수)
  //   DUEL_RIVALS : pair 두 장수가 맞붙을 때 쓰는 전용 개전(open) · 격돌(clash) 대사
  // ------------------------------------------------------------
  YG.DUEL_LINES = {
    named: {
      liubei: {
        open: ['한나라 종친 유비, 뜻을 펴려 검을 들었다!', '백성을 등에 업고 물러설 수 없소!'],
        crit: ['인의의 검, 결코 약하지 않다!', '두 칼자루가 하나 되어 쏟아진다!'],
        win: ['싸움은 끝났다. 무기를 거두어라.', '이기되 죽이지 않음이 유비의 도다.'],
        lose: ['뜻이 아직 남았거늘… 이 자리에서 쓰러지다니.']
      },
      guanyu: {
        open: ['청룡언월도가 이미 목을 재었다. 각오하라!', '관운장 앞에서 목을 내밀 자, 나서라!'],
        crit: ['일도양단(一刀兩斷)!', '적토마가 하늘을 가르니, 목이 떨어져도 모를 것이다!'],
        win: ['미염공의 칼에 명을 다했거늘, 다음은 없을 것이다.', '목을 자르되, 의는 남기겠다.'],
        lose: ['이 관운장이… 단칼에 무릎 꿇다니. 하늘이여.']
      },
      zhangfei: {
        open: ['야! 내 장팔사모를 받아라!', '삼십만 대군이 와도 이 몸 하나로 막는다!'],
        crit: ['호탕하게 한 번에 끝낸다! 받아라!', '장비의 일갈에 천지가 울린다!'],
        win: ['견딜 놈이 없군! 시원하다!', '이래서야 맛이 없지 않소!'],
        lose: ['크윽… 술이 모자랐나… 다시 만나면 끝장을 보자!']
      },
      zhaoyun: {
        open: ['상산의 조운, 일곱 번도 들어가고 나올 자다.', '백마가 사라지기 전에 네 목부터 사라진다!'],
        crit: ['적진을 뚫듯, 단 한 번에 꿰뚫는다!', '사람도 말도, 막을 자가 없다!'],
        win: ['일개 창으로 네 군을 흩어 버렸다. 다음은 없다.', '상산의 백마장군 앞에는 길이 없다.'],
        lose: ['창이… 멈추다니. 이 몸이 무리했군.']
      },
      machao: {
        open: ['서량의 백마, 모두 씻어 버리겠다!', '기병 일대로 천하를 뒤집어 놓은 마초다. 달아날 생각은 말라!'],
        crit: ['철기 같은 돌진! 부서져라!', '창을 휘두르면 천하의 흙이 뒤집힌다!'],
        win: ['서량의 기병 소리도 못 내며 스러졌군.', '십 리를 달려도 내 창이 먼저 닿는다.'],
        lose: ['이 마초가… 패했다고? 서량의 창이 멈췄다니.']
      },
      huangzhong: {
        open: ['노익장을 무시했다간 천리를 맞으리라!', '백발의 활시위, 백 보 밖의 표적만 남았다!'],
        crit: ['천길을 꿰뚫는 일시(一矢)!', '늙었음이 아니라 익었음을 보여 주마!'],
        win: ['백발의 화살에 목숨을 맡긴 것이 고작이다.', '활을 내리니 표적도 사라졌군.'],
        lose: ['이 늙은 몸이… 활시위를 놓치다니.']
      },
      weiyan: {
        open: ['내 칼이 네보다 빠른지 바로 알려 주마!', '길을 막는 자는 내 보검에 베인다!'],
        crit: ['보검의 일격! 받아 낼 자가 있느냐!', '뼈까지 닿는 한 칼이다!'],
        win: ['내 앞을 막은 것이 화근이었다.', '칼은 입보다 빠르다고 했지.'],
        lose: ['내 칼이… 먼저 멈췄다니. 흥.']
      },
      caocao: {
        open: ['천하의 영웅은 오직 나와 그대뿐이었다. 정면으로 붙자!', '꿈에 남을 검이라도, 직접 확인해 보겠나!'],
        crit: ['기습도 계략이다. 받아라!', '아니면 자를 것이오, 아니면 살려 보낼 것이오!'],
        win: ['그대의 목숨은 내 손안에 있다 — 쓸 만하면 살려 주지.', '천하는 아직 넓고, 영웅은 적은 법이다.'],
        lose: ['오산이었다… 하지만 천하는 다시 기회를 준다.']
      },
      xiahoudun: {
        open: ['아버지의 원수를 갚을 자라면, 여기 서라!', '한쪽 눈이어도 네 눈보다 멀리 본다!'],
        crit: ['외눈에 불이 붙었다! 물러서라!', '맹덕의 검로를 막을 생각은 버려라!'],
        win: ['눈이 하나여도 너를 베기에는 충분했다.', '원수는 하나 더 남았군.'],
        lose: ['한쪽 눈으로 너를 다 보지 못했다… 분하다!']
      },
      xiahouyuan: {
        open: ['삼 일이면 천 리를 달린다. 네 목까지도 그전에 닿지!', '신속함이 내 이름이다!'],
        crit: ['선수(先手)의 활! 맞아라!', '달리다 쏘면 도망칠 틈이 없다!'],
        win: ['내 화살은 먼저 떠났고, 너는 늦었다.', '천리도 삼 일이면 충분했다.'],
        lose: ['활을 든 채 쓰러지다니… 속도가 늦었군.']
      },
      zhangliao: {
        open: ['소패진이라면 또 모르겠지만, 여기서는 내가 앞이다!', '조공 대료(大遼)가 오장을 막는 자다!'],
        crit: ['선봉의 창! 꿰뚫어라!', '추격하는 자에게 자비는 없다!'],
        win: ['적을 무찌르고 도리어 압도했다. 그게 내 싸움이다.', '이름을 바꿔 부르고 싶다면 — 십만 병을 모아 와라.'],
        lose: ['이 장료가… 어이없이 밀리다니.']
      },
      xuhuang: {
        open: ['공명정대한 창이 아니면 이 칼을 받지 못한다!', '서황의 창, 굽히는 법을 모른다!'],
        crit: ['갈라져라! 한 칼에 끝낸다!', '검이 번쩍이니 적이 흩어진다!'],
        win: ['정면 승부는 내 창이 한 수 위였다.', '무명한 창은 오래 버티지 못한다.'],
        lose: ['창끝이 흔들렸나… 내 실수다.']
      },
      yujin: {
        open: ['법도를 아는 자는 패주할 생각을 하지 않는다!', '누란의 장군을 잊었는가!'],
        crit: ['엄정한 일격! 받아 내라!', '제멋대로 구는 적은 베어 버리겠다!'],
        win: ['군율 앞에 적이 스러졌다. 이치에 당연한 일.', '흐트러짐 없는 승리였다.'],
        lose: ['이 우금이 패하다니… 군율에 큰 흠이 남았군.']
      },
      yuejin: {
        open: ['선봉 악진, 먼저 왔다! 덤벼라!', '언제나 앞장서는 창이 바로 내 창이다!'],
        crit: ['선봉의 일격! 먼저 꿰뚫는다!', '내가 먼저 도착했고, 네가 먼저 쓰러진다!'],
        win: ['기수처럼 먼저 선 자가 먼저 이긴다.', '오늘도 선봉은 나였다.'],
        lose: ['앞으로 나섰다가… 먼저 꺾였군.']
      },
      xuzhu: {
        open: ['호치(虎癡) 허저다. 힘이 세다고 소문났으면 직접 맛을 봐라!', '쌍철극이 네 말부터 부수겠다!'],
        crit: ['발가벗은 듯 가볍다! 호랑이의 일격!', '한 번 휘두르면 백 명이 날아간다!'],
        win: ['힘으로 밀어 버렸다. 재주는 안 부려도 된다.', '조공의 노호(怒虎) 앞에서는 조용해야지.'],
        lose: ['이 허저가… 힘이 눌리다니. 거세게 왔군.']
      },
      dianwei: {
        open: ['쌍철극 전위다. 한 번에 둘러치겠다!', '복양의 판을 기억하나? 오늘 다시 벌여 주지!'],
        crit: ['양쪽에서 동시에 온다! 막아 보라!', '고함도 없이, 쌍극으로 끝낸다!'],
        win: ['내 쌍극을 거둔 뒤에야 숨을 쉴 수 있었겠지.', '이름은 전위(典韋)요, 위엄은 다르다.'],
        lose: ['쌍극이… 한쪽이 멈췄다. 분하지만 실력이다.']
      },
      sunjian: {
        open: ['호랑이 병을 이끄는 손견이다. 물러서지 않는다!', '방벽을 세운 자는 내 앞에서 스러진다!'],
        crit: ['막을 자는 막고, 칼은 더 세게 내리친다!', '손견의 고정도(古錠刀)가 번쩍인다!'],
        win: ['호랑이는 한 번 물면 놓지 않는다.', '동탁의 군이 무서워했던 그 이름이 바로 나다.'],
        lose: ['이 손견이… 호랑이의 이빨이 무뎌졌는가.']
      },
      sunce: {
        open: ['작은 패왕 손책이다! 내 창을 받아라!', '아버지의 깃발을 이어, 나는 더 멀리 간다!'],
        crit: ['패왕의 창끝이 번쩍인다!', '이 한 창으로 강동을 열었다!'],
        win: ['강동의 작은 패왕, 이름값은 하지 않았겠나?', '내 창에 스러졌다면 그게 명예다.'],
        lose: ['작은 패왕이라 불렸는데… 오늘은 작아졌군.']
      },
      sunquan: {
        open: ['강동은 아버지와 형이 남긴 것이 아니다 — 내가 지킨다!', '전장에 서면 손권도 군주가 아닌 장수다!'],
        crit: ['한 번 결단하면 흔들리지 않는다!', '물러설 자가 아니라면 받아 보아라!'],
        win: ['강동의 주인은 나다. 잊지 마라.', '천하를 셋으로 나눈 자가 누구였나?'],
        lose: ['군주가 직접 칼을 들면 안 되는 것이었나… 다시는 없다.']
      },
      taishici: {
        open: ['태사자다! 내 창은 나와 상대하는 것을 기다렸다!', '신정령(神亭嶺)에서의 결말을 오늘 다시 짓겠다!'],
        crit: ['창과 창이 맞부딪힌다! 받아라!', '내 창은 꺾이지 않는다!'],
        win: ['좋은 대결이었다. 이름을 기억하지.', '창 끝에 승부는 났지만, 실력은 대등했다.'],
        lose: ['훌륭한 상대였다… 이 태사자가 한 수 밀린 것은 사실이다.']
      },
      zhouyu: {
        open: ['내겐 계략만 있다고? 검도 다루지 못할 줄 알았나!', '적벽의 불은 내가 지폈다 — 이 검도 내가 휘두른다!'],
        crit: ['총명도 검도, 손끝에서 나온다!', '한 수 위를 읽지 못한 것이 오산이다!'],
        win: ['전장은 읽는 자가 이기는 법이다.', '계략은 이미 끝났고, 검은 그 뒤처리였다.'],
        lose: ['병법을 읽었지만… 네 칼은 읽지 못했다. 분하군.']
      },
      ganning: {
        open: ['금패랑 감녕이다! 배 위에서도 뭍에서도 내가 최고다!', '방울 소리가 들렸다면 이미 늦은 거야!'],
        crit: ['백기 습격! 꿈에도 모르게 베어 버린다!', '목적물만 남기고 나머지는 던져 버려라!'],
        win: ['거품도 남지 않게 끝냈다. 깔끔하지?', '이 감녕의 이름을 모르는 자는 강동에서 살지 못한다.'],
        lose: ['이 감녕이… 그물에 걸리다니. 젠장!']
      },
      zhoutai: {
        open: ['두 번은 없다. 내 갑옷은 한 번 더 버텨 줄 것이다!', '주태다. 도전하는 자는 각오해라!'],
        crit: ['몸을 던져 막아 낸 후, 한 번에 베어 버린다!', '적의 창이 내 갑옷에 부딪히는 소리, 좋다!'],
        win: ['몸에 난 상처보다 그대의 상처가 더 크겠군.', '두 번 버텼으니, 이번엔 내 차례다.'],
        lose: ['몸은 버텼는데… 칼이 꺾였군. 크윽.']
      },
      huanggai: {
        open: ['철편(鐵鞭) 한 자루면 충분하다. 덤벼라!', '고육계(苦肉計)의 주인공은 매만 맞고 끝나지 않는다!'],
        crit: ['철편의 일격! 뼈가 부서진다!', '적벽의 불보다 뜨겁다!'],
        win: ['철편은 가볍지 않다. 그대가 가볍게 본 것이 화근이다.', '노장의 철편이 이겼군.'],
        lose: ['철편이… 미처 닿지 못했다. 이 늙은이 실수군.']
      },
      lvbu: {
        open: ['천하무쌍! 여포가 여기 있다!', '너의 목을 걸어라. 내가 직접 가져가겠다!'],
        crit: ['적토마와 방천화극, 막을 자가 없다!', '천하무쌍의 일격을 받아라!'],
        win: ['천하에 나와 맞설 자는 없다.', '너는 이름을 남기지 못했지만, 내 이름은 남는다.'],
        lose: ['이 여포가… 지다니. 적토마가 울부짖는다…']
      },
      dongzhuo: {
        open: ['천하는 나의 것이다! 덤벼도 좋다!', '비만한 몸이라 얕보던가? 가벼이 보지 마라!'],
        crit: ['한 칼에 목을 베어 버리겠다!', '내 칼은 황제 앞에서도 휘두른다!'],
        win: ['나에게 대항하면 이렇게 된다.', '오만한 자는 내 칼의 맛을 봐야 한다.'],
        lose: ['나를 누가 베었나… 하늘까지 배신했다.']
      },
      huaxiong: {
        open: ['쓸모없는 자들이 지르는 소리만 요란하군!', '술 한 사발도 채 못 식히고 베어 버리겠다!'],
        crit: ['한 합에 끝낸다! 목을 내밀어라!', '이 화웅의 이름을 모르는 자가 어디 있나!'],
        win: ['한 합 모자란 자들이 지르고 있었다. 시원치 않군.', '하찮은 목이 어깨에 올라와 있었다.'],
        lose: ['이 화웅이… 단칼에? 말도 안 되는…']
      },
      yuanshao: {
        open: ['사세삼공(四世三公), 하북의 이름이 이 앞에 서 있다!', '명문의 창은 무명보다 무겁다!'],
        crit: ['패권의 일격! 감히 받아 내겠는가!', '강북(河北)의 위세는 가짜가 아니다!'],
        win: ['명문의 문법은 다르다. 오늘의 승리는 당연한 일.', '하북의 깃발 아래에서 무릎을 꿇었겠지.'],
        lose: ['명문이 무명에… 이런 모욕이 어디 있나!']
      },
      yanliang: {
        open: ['하북 제일의 용장 안량이다! 덤벼라!', '내 칼 아래에는 이름도 남지 않는다!'],
        crit: ['하북의 사나이는 이렇게 벤다!', '눈 깜짝할 사이에 끝내 주마!'],
        win: ['하북 제일이라는 말은 헛되지 않지.', '상대가 너무 약해서 아쉬울 뿐이다.'],
        lose: ['이 안량이… 이름을 남기지 못하다니. 분하다!']
      },
      wenchou: {
        open: ['안량의 원수를 내 손으로 갚겠다! 덤벼라!', '북방의 창은 차갑고 단호하다!'],
        crit: ['단칼에 베어 버리겠다!', '순식간에 끝내 주마!'],
        win: ['확실하게 끝냈다. 원수의 원수 값은 하지 않았군.', '차가운 창은 거짓말하지 않는다.'],
        lose: ['안량의 원수도 갚지 못하고… 승상이시여.']
      },
      gongsunzan: {
        open: ['백마의(白馬義)는 항복하지 않는다! 돌격!', '북방의 백마는 거꾸로 서지 않는다!'],
        crit: ['백마의 돌격에 천하가 울린다!', '우리 백마군을 막을 자가 어디 있나!'],
        win: ['백마의 창이 승리를 이끌었다. 북방은 내 땅이다.', '백마가 먼지도 남기지 않았다.'],
        lose: ['백마가… 꺾이다니. 하늘은 원소 편인가.']
      },
      zhugeliang: {
        open: ['깃털 부채를 내려놓고 칼을 들었습니다. 각오하십시오.', '지략만 아는 선비라 생각하십니까?'],
        crit: ['한 수를 읽었습니다. 받으십시오!', '천하를 셋으로 나눈 지혜, 이 검로에도 담겨 있습니다.'],
        win: ['지휘도 검도, 계산대로였습니다.', '승패는 이미 책상 위에서 정해져 있었습니다.'],
        lose: ['계산을 벗어났습니다… 사람을 잘못 읽은 탓입니다.']
      },
      simayi: {
        open: ['인내는 내 무기다. 그대의 허점을 기다리겠다.', '오래 버티는 자가 이긴다. 과연 어느 쪽일까?'],
        crit: ['기회는 한 번, 놓치지 않는다!', '이제 돌아설 때다 — 받아라!'],
        win: ['나는 이기지 못할 싸움을 하지 않는다. 이번도 그랬을 뿐.', '참고 또 참은 결과다.'],
        lose: ['한 번의 판단 착오… 역시 사람은 완벽하지 않군.']
      },
      pangde: {
        open: ['관을 싣고 왔다. 죽을 준비는 이미 끝났다!', '관운장이라도 물러서지 않는다! 덤벼라!'],
        crit: ['결사(決死)의 일격! 받아라!', '관은 이미 내 것이 아니다!'],
        win: ['관을 싣고 온 자는 이기는 길밖에 없다.', '관운장의 이름이 아깝지 않게, 좋은 승부였다.'],
        lose: ['관을 실은 몸이… 쓰러졌으니, 이 또한 명이다.']
      },
      mateng: {
        open: ['서량의 사자, 마등이다! 변방의 창이 먼저 온다!', '서량의 말발굽은 강과 산을 가리지 않는다!'],
        crit: ['서량의 창은 차갑고 빠르다!', '한 번 달리면 멈추지 않는다! 받아라!'],
        win: ['서량의 기병은 달리면 늦추지 않는다.', '서쪽 하늘에 내 이름을 걸어 두겠다.'],
        lose: ['서량의 창이… 꺾이다니. 하늘의 뜻인가.']
      },
      zhanghe: {
        open: ['교묘하게 변하는 것이 내 무기다!', '확실한 기회는 한 번뿐이다. 놓치지 않겠다!'],
        crit: ['선수를 잡았다! 받아라!', '이 한 수를 위해 기다렸다!'],
        win: ['상황을 읽는 자가 이긴다. 오늘도 그랬을 뿐.', '변화무쌍한 승리였다.'],
        lose: ['한 수 읽지 못한 것이 패인이다… 인정하겠다.']
      },
      gaoshun: {
        open: ['함진영(陷陣營)을 상대한 적이 있는가?', '고순의 창은 성벽도 뚫는다. 덤벼라!'],
        crit: ['함진영의 일격! 대열을 꿰뚫는다!', '성벽이든 적이든, 부서질 뿐이다!'],
        win: ['함진영 앞에서는 성도 적도 함락될 뿐이다.', '깨진 대열은 다시 이룰 수 없다.'],
        lose: ['함진영이… 멈추다니. 이 고순이 누추한 골목에 서다.']
      },
      lusu: {
        open: ['강동의 대도독이 됐다고 해서 칼을 못 들 줄 아는가!', '오른손에는 술잔, 왼손에는 칼이다. 덤벼라!'],
        crit: ['술잔을 내려놓고 한 번 벤다!', '칼은 모르는 척, 끝은 확실히!'],
        win: ['친구와도 겨루는 법, 격렬해야 진짜다.', '이 노숙도 칼은 놓지 않는다.'],
        lose: ['술을 너무 마셨나… 칼이 무거웠군.']
      },
      luxun: {
        open: ['불을 지피는 선비가 검도 들 수 있다는 것을 보여 드리겠습니다.', '젊은이가 얕보이십니까? 그 오산을 곧 고치겠습니다.'],
        crit: ['겉으로는 온순해 보여도, 베는 칼은 날카롭습니다!', '한 번 불을 붙이면, 다 태워 버립니다!'],
        win: ['불은 번지면 멈추지 않습니다. 오늘도 그랬습니다.', '오만은 패배의 앞잡이라는 것을 아셨겠지요.'],
        lose: ['젊은 날의 실수로… 오늘은 제가 화를 냈군요.']
      },
      chengpu: {
        open: ['정보(程普)다. 나와 겨루면 늙은이의 창을 알게 될 것이다!', '오군(吳郡)의 노장은 아직 창을 쥐고 있다!'],
        crit: ['노장이 한 번 움직이면, 바람이 바뀐다!', '경험은 무겁다! 받아라!'],
        win: ['경험이라는 것이 바로 이런 것이다.', '이 늙은이의 창은 아직 쓸 만하지 않은가?'],
        lose: ['이 나이에… 젊은이에게 밀렸군. 허허.']
      },
      xusheng: {
        open: ['서성(徐盛)이다. 강동의 방패는 무겁다!', '물러서지 않는다면, 이 창이 답이다!'],
        crit: ['방패로 막고, 창으로 꿰뚫는다!', '한 번 믿음은 끝까지 간다 — 받아라!'],
        win: ['강동의 방패는 무겁지만, 그만큼 단단하다.', '물러서야 할 때와 나서야 할 때를 안다. 오늘은 나섰다.'],
        lose: ['창이… 방패를 뚫지 못했다. 인정한다.']
      },
      lingtong: {
        open: ['능통(凌統)이다. 아버지의 창을 이어받았다!', '내 창은 아버지의 원한을 싣고 있다! 덤벼라!'],
        crit: ['아버지의 창이여! 베어라!', '한 합에 베어, 남김없이!'],
        win: ['아버지의 이름은 헛되지 않았다.', '내 창이 말해 줄 것이다.'],
        lose: ['아버지의 창을… 꺾이다니. 한이 남는다.']
      }
    },
    generic: {
      bandit: {
        open: ['이 산길은 우리 산채 땅이다! 목숨이 아까우면 돌아가라!', '지나가는 자의 돈도 목도 다 내 것이다! 덤벼라!', '산적을 얕보면 뼈도 못 찾는다!'],
        crit: ['크하하! 산에서 굴러온 칼맛을 보여 주마!', '이 한 칼로 네 주머니와 목을 같이 가져간다!', '산길에선 내가 왕이다! 받아라!'],
        win: ['산채의 법도는 살을 남기지 않는다는 것이다.', '굶주린 산적에게 검이 제일 약하단 말이냐!', '오늘도 큰 상이다! 하하하!'],
        lose: ['크윽… 산채에 알리지 마라…', '이런 산골짜기에서… 내 체면이…']
      },
      pirate: {
        open: ['배 위에서 놀던 솜씨, 뭍에서도 통할까? 한번 맛봐라!', '수로를 막고 서면 지나가는 자는 다 내 밥이다! 덤벼라!', '뱃전의 칼날은 소금에 절어 더 날카롭다!'],
        crit: ['수적의 칼은 파도처럼 온다! 받아라!', '배를 뒤집는 한 칼, 맛봐라!', '강바람이 불면 내 칼이 먼저 닿는다!'],
        win: ['강물에 던져 버려라! 다음 배가 또 오겠지.', '물 위에선 내가 왕이고, 뭍에서도 다르지 않아! 하하!', '뱃전에서 물러설 자는 없었다!'],
        lose: ['으윽… 강물에… 빠지다니…', '이런… 배를 잘못 탔군…']
      },
      tribal: {
        open: ['초원의 바람이 너의 이름을 지운다! 덤벼라!', '변경을 넘어온 말발굽은 멈추지 않는다!', '천리 초원의 전사 앞에서 고개를 숙여라!'],
        crit: ['은빛 칼은 달빛 아래서 더 차갑다! 받아라!', '초원의 피가 끓는다! 꿰뚫어라!', '바람처럼 달려와 번개처럼 벤다!'],
        win: ['초원엔 네 이름이 오래 남지 않는다.', '변경의 약자는 이렇게 된다.', '말발굽이 흙으로 돌려 놓으리라.'],
        lose: ['크윽… 초원의 바람이… 꺾이다니…', '이 낯선 땅에서… 내 말이 울부짖는구나.']
      },
      soldier: {
        open: ['성의 명령이다! 한 발짝도 물러서지 않는다!', '수비대의 창은 무겁다! 덤벼라, 적이여!', '내 자리를 지키는 것이 내 의무다!'],
        crit: ['지휘관의 명을 받들어 베어 버리겠다!', '성벽을 등진 창은 물러서지 않는다!', '훈련받은 일격이다! 받아라!'],
        win: ['명을 받들었을 뿐이다. 쓰러진 자는 물러나라.', '수비의 기본은 자리를 지키는 것. 오늘도 지켰다.', '이 급소를 노려 봐야 소용없다!'],
        lose: ['명령을… 다하지 못했다…', '성의… 함락은… 허락할 수 없다…']
      },
      captain: {
        open: ['이 성은 내가 지킨다! 덤벼 볼 테면 덤벼라!', '지휘관의 검은 다르다. 각오해라!', '내 부하들의 앞에서 물러설 수 없다!'],
        crit: ['지휘관의 일격! 꿰뚫어라!', '이 한 합으로 결판을 내겠다!', '명령이 내려졌다 — 베어라!'],
        win: ['부하들이 지켜보고 있다. 물러나라.', '지휘관은 마지막까지 서는 법이다.', '명령 완수. 다음은 없다.'],
        lose: ['부하들은… 이어서 지켜라…', '무명의 지휘관에게… 이런 끝이…']
      },
      officer: {
        open: ['한 번 칼을 빼 들었으니 물러서지 않겠다!', '내 이름을 기억하게 해 주마! 덤벼라!', '장수라면 정면으로 겨루는 법이다!'],
        crit: ['여기다! 이 한 칼을 받아라!', '오늘 내 칼이 먼저다!', '틈이 보였다! 베어라!'],
        win: ['승부는 갈렸다. 물러가라.', '내 이름을 가벼이 보지 마라.', '오늘은 내 날이 섰군.'],
        lose: ['이… 한 수 밀렸군. 인정하지.', '이름도 남기지 못하는구나…']
      }
    }
  };

  YG.DUEL_RIVALS = [
    { pair: ['guanyu', 'huaxiong'],
      open: { guanyu: '한 잔의 술이 식기 전에 돌아오겠소. 목을 내놓으시오.', huaxiong: '어디서 굴러온 붉은 수염이… 이름도 없는 자에게 내 칼이 쓰일 줄이야.' },
      clash: { guanyu: ['술이 아직 따뜻하군. 적토마여, 달려라!', '그대의 목은 이미 술잔 옆에 놓여 있었소.'], huaxiong: ['헛소리! 한 합에 베어 버리겠다!', '붉은 그림자 따위, 내 창 끝에 스러지리라!'] } },
    { pair: ['zhangfei', 'lvbu'],
      open: { zhangfei: '삼성의 가노야! 내 장팔사모를 받아라!', lvbu: '어느 촌뜨기인가 했더니… 제법 큰 소리를 치는군. 천하무쌍 여포다!' },
      clash: { zhangfei: ['백 합을 맞아도 물러서지 않는다! 덤벼라, 여포!', '장팔사모가 우레처럼 내리친다!'], lvbu: ['시끄러운 촌놈 하나가 달려드는군. 방천화극을 받아라!', '천하무쌍의 창은 그대 같은 소리를 삼킨다!'] } },
    { pair: ['guanyu', 'yanliang'],
      open: { guanyu: '하북 제일의 용장이라 했던가. 내 청룡언월도가 직접 확인하겠소.', yanliang: '하북을 모르는 자에게 내 칼을 쓰는 것이 아깝군!' },
      clash: { guanyu: ['적토마가 앞서니, 칼이 뒤따를 뿐.', '이름만 소문난 자는 이렇게 끝난다.'], yanliang: ['하북의 칼이 얼마나 무거운지 보여 주마!', '이 한 칼로 충분하다!'] } },
    { pair: ['guanyu', 'wenchou'],
      open: { guanyu: '안량의 원수인가. 그대도 같은 길을 가겠소.', wenchou: '안량의 원수를 갚는 것은 내 일이다. 각오하라, 관운장!' },
      clash: { guanyu: ['세 합이면 충분하겠소.', '적토마의 발걸음이 그대 목까지 닿았소.'], wenchou: ['안량의 한을 오늘 여기서 풀겠다!', '창이 차갑게 스친다. 물러서라!'] } },
    { pair: ['zhaoyun', 'wenchou'],
      open: { zhaoyun: '북방의 창을 상산의 창으로 막겠다. 덤벼라.', wenchou: '백마를 탄 자가 있다고 들었다. 그 목을 내가 가져가겠다!' },
      clash: { zhaoyun: ['창이 한 번 스치면, 그걸로 끝이다.', '백마는 달리고, 창은 앞선다!'], wenchou: ['이 창이 네 백마를 멈추게 하겠다!', '북방의 창은 차갑다. 받아라!'] } },
    { pair: ['zhaoyun', 'zhangliao'],
      open: { zhaoyun: '조공의 대장군과 겨루게 되다니, 영광이다.', zhangliao: '상산의 백마장군이라… 이름은 들었다. 실력으로 확인하지.' },
      clash: { zhaoyun: ['이번엔 내 창이 먼저 닿는다!', '보아라, 상산의 창을!'], zhangliao: ['적을 무찌르는 것이 내 자리다!', '선봉의 창은 물러서지 않는다!'] } },
    { pair: ['xuzhu', 'machao'],
      open: { xuzhu: '서량의 백마라 불리는 자가 너인가? 내 쌍철극을 받아라!', machao: '호치라 불리는 자인가. 힘만 세면 칼은 짧다! 덤벼라!' },
      clash: { xuzhu: ['몸을 가볍게 했다! 호랑이의 한 방을 받아라!', '힘으로 한 번에 밀어 버리겠다!'], machao: ['백마가 달린다! 받아 내라!', '서량의 창 끝이 네 어깨쯤 한 번에 꿰뚫는다!'] } },
    { pair: ['sunce', 'taishici'],
      open: { sunce: '신정령의 그 결투를 오늘 끝내 보자! 태사자!', taishici: '그 날은 비가 와서 끝나지 않았다. 오늘은 맑은 하늘이니 십이 합을 채워 보자!' },
      clash: { sunce: ['작은 패왕의 창이 이번엔 더 빠르다!', '이 창은 한 번도 물러선 적 없다!'], taishici: ['창이 아직 뜨거워 물릴 때가 아니다!', '신정령의 그 날처럼, 끝까지 겨루자!'] } },
    { pair: ['guanyu', 'huangzhong'],
      open: { guanyu: '노장 황충, 백발이지만 활은 아직 살아 있다는 말을 들었다.', huangzhong: '관운장의 장창을 활로 맞대겠다. 백 보 밖이면 내가 먼저 닿는다!' },
      clash: { guanyu: ['백발의 활 끝을 이 청룡언월도로 끊겠다!', '노익장이란 말, 오늘 다시 듣게 될 것이다.'], huangzhong: ['백 보 밖도 내 활에 닿는다!', '늙은 활시위가 더 날카롭다! 받아라!'] } },
    { pair: ['guanyu', 'pangde'],
      open: { guanyu: '관을 싣고 왔다 하니… 그 각오, 어디서 샀을까.', pangde: '관운장! 오늘 내가 그대의 이름을 관 안에 눕히겠다!' },
      clash: { guanyu: ['번성의 물이 내 창을 막지는 못한다.', '관을 미리 준비해 두었겠지.'], pangde: ['적은 관운장뿐이다! 꿰뚫어라!', '결사의 한 방이다! 받아라!'] } },
    { pair: ['zhangfei', 'machao'],
      open: { zhangfei: '서량의 백마, 마초! 가맹관의 밤을 걸고 정면으로 붙자!', machao: '장비라… 삼성의 이름은 들었다. 내 창은 지지 않는다!' },
      clash: { zhangfei: ['불을 걸고 밤새 겨루어도 물러서지 않는다!', '장팔사모가 땅을 찢는다!'], machao: ['백마가 다시 달린다! 받아라!', '서량의 창은 밤에도 낮처럼 판다!'] } },
    { pair: ['huangzhong', 'xiahouyuan'],
      open: { huangzhong: '정군산의 그 활, 아직 잊지 못했겠지! 백발의 활이 다시 쏘아 올린다!', xiahouyuan: '노장의 활을 얕본 대가를 치르게 하겠다! 오늘은 내가 먼저 달린다!' },
      clash: { huangzhong: ['정군산의 사내, 오늘 여기서 백발의 활을 받아라!', '노장의 활은 멀리서 스며든다!'], xiahouyuan: ['빠르게! 내가 먼저 달려가 베어 버린다!', '천 리를 달린 발이 아직 살아 있다!'] } },
    { pair: ['dianwei', 'lvbu'],
      open: { dianwei: '복양의 그날, 팔십 명을 막을 때처럼 — 오늘은 그대 차례다, 여포!', lvbu: '복양에서 내 길을 막았던 무장인가. 이번엔 도망치지 못할 것이다!' },
      clash: { dianwei: ['쌍철극이 양쪽에서 날아든다! 막아 보라!', '이 한 몸, 복양의 그날처럼 막아 보겠다!'], lvbu: ['지난번과는 다르다! 방천화극을 받아라!', '천하무쌍의 창은 두 번 막히지 않는다!'] } }
  ];
})(window);
