/* ============================================================
   가바보영걸삼국 v3.6 — 리마스터 전장 30종 (24×15 정사각 탑다운 타일) · 대각선 본진 + 굽이친 3갈래 우회로 + 중앙 장애물
   · 모든 전투 판정(이동·공격·책략·본진·지형)은 이 타일 데이터(rows)를 기준으로 한다.
   · 글자→지형: p 평지 · r 흙길 · f 숲 · s 석계단(성문·계단) · b 나무다리 · A 아군 본진 · E 적군 본진
                ~ 강 · w 성벽 · m 절벽 · t 천막 · v 민가
   · rows: 15줄×24글자 · hqA/hqE: 본진 좌표 [x,y] · atk/def: 공격측/수비측 시작 10칸 [x,y]
   · v3.1 리마스터 타일 페인터(tiles.js · assets/tiles/*.png 11종)가 이 데이터를 그대로 그린다.
   ============================================================ */
(function (root) {
  'use strict';
  const YG = root.YG = root.YG || {};
  const COLS = 24, ROWS = 15;

  const TERRAIN = {
    'p': { key: 'plain',   name: '평지',     def: 0,  cost: { foot: 1, mount: 1, siege: 1 }, color: '#85ab50', mini: '#85ab50' },
    'r': { key: 'road',    name: '흙길',     def: 0,  cost: { foot: 1, mount: 1, siege: 1 }, color: '#cba46c', mini: '#cba46c' },
    'f': { key: 'forest',  name: '숲',       def: 15, cost: { foot: 2, mount: 3, siege: 3 }, color: '#2f6a2f', mini: '#2f6a2f' },
    's': { key: 'stairs',  name: '석계단',   def: 15, cost: { foot: 1, mount: 1, siege: 2 }, color: '#b7ab93', mini: '#b7ab93' },
    'b': { key: 'bridge',  name: '나무다리', def: 0,  cost: { foot: 1, mount: 1, siege: 1 }, color: '#b8844a', mini: '#b8844a' },
    'A': { key: 'hqA',     name: '아군 본진', def: 20, cost: { foot: 1, mount: 1, siege: 1 }, color: '#3f97f0', mini: '#3f97f0', hq: 'ally' },
    'E': { key: 'hqE',     name: '적군 본진', def: 20, cost: { foot: 1, mount: 1, siege: 1 }, color: '#e05445', mini: '#e05445', hq: 'enemy' },
    '~': { key: 'water',   name: '강',       def: 0,  cost: { foot: 9, mount: 9, siege: 9 }, color: '#2f7fa9', mini: '#2f7fa9' },
    'w': { key: 'wall',    name: '성벽',     def: 30, cost: { foot: 9, mount: 9, siege: 9 }, color: '#8f8577', mini: '#8f8577', siege: true },
    'm': { key: 'cliff',   name: '절벽',     def: 0,  cost: { foot: 9, mount: 9, siege: 9 }, color: '#9c8a6b', mini: '#9c8a6b' },
    't': { key: 'tent',    name: '천막',     def: 0,  cost: { foot: 9, mount: 9, siege: 9 }, color: '#e2d0ac', mini: '#e2d0ac' },
    'v': { key: 'village', name: '민가',     def: 15, cost: { foot: 9, mount: 9, siege: 9 }, color: '#4a627a', mini: '#4a627a', siege: true }
  };

  // 하늘 날씨 — 4턴마다 바뀐다 (책략 화계·수계 연동)
  const WEATHER = {
    cloud: { key: 'cloud', name: '흐림', icon: '☁', fire: 1.00, water: 1.00 },
    rain:  { key: 'rain',  name: '비',   icon: '🌧', fire: 0.55, water: 1.35 },
    clear: { key: 'clear', name: '맑음', icon: '☀', fire: 1.40, water: 0.60 }
  };
  const WORDER = ['cloud', 'rain', 'clear'];

  const MAPS = {
    bandit_camp: { id: 'bandit_camp', name: '산적 산채', cat: 'new', idx: 0, desc: '산적의 목책 산채와 바위 관문을 지나는 산길 — 목책 문과 숲길을 막아라 · 대각선 본진·3갈래 우회로',
      rows: ["mmmmmmmmmmmmmmmmmmmmmmmm", "mmmmmmmmmmmmmmmmmwwppppp", "mmrrrrrrrmmmrrrrrvmppEpp", "mrrmmmmmrmmmrmmmmvtppppp", "mrmmffffrmmfffmmmwmvrrmm", "mrmmffffrrrfffmmmmmrmrmm", "mrmmffffmmrrrrmmmmrrmrmm", "mrrmmmmmmmrmmrmmmrrmrrmm", "mmrmmmmmmmrmmrmmrrmrrmmm", "mmrmmmmmmmrmmrfffmmrmmmm", "mmrmmmmmmffffmfffmrrmmmm", "pppppmrrrffffrrmmmrmmmmm", "ppApprrmmmrmmmrmmrrmmmmm", "ppppprrrrrrmmmrrrrmmmmmm", "mmmmmmmmmmmmmmmmmmmmmmmm"],
      hqA: [2, 12], hqE: [21, 2],
      atk: [[1, 12], [3, 12], [2, 11], [2, 13], [0, 12], [1, 11], [1, 13], [4, 12], [3, 11], [3, 13]],
      def: [[20, 2], [22, 2], [21, 1], [21, 3], [19, 2], [20, 1], [20, 3], [23, 2], [22, 1], [22, 3]] },
    pirate_cove: { id: 'pirate_cove', name: '해적 수채', cat: 'new', idx: 1, desc: '바다에 드리운 모래톱과 해적 요새 — 상륙 지점에서 목책 요새로 이어지는 길 · 대각선 본진·3갈래 우회로',
      rows: ["mmmmmmmmmmmmmmmmmmmmmmmm", "pppppmmmmmmmmmmmmmmmmmmm", "ppApprrrrrrrrmmmmmmmmmmm", "ppppprrmmmmmrmfffmmmmmmm", "mmrmffrrrmmmrmfffmmmmmmm", "mmrmffmmrrmmrrrrmmmmmmmm", "mmrrffffffmmmmmrmmmmmmmm", "mmmrrmffffmmmmmrrmmmmmmm", "~~~~bmmmmrrrrrrrrrrrmmmm", "~~~~brmmmmmmmmmrmmmrrm~~", "~~~~~bb~~~~~~bbrrmmtrm~~", "~~~~~~bbb~fffb~rrrrppppp", "~~~~~~~~bb~~~b~mrrrppEpp", "~~~~~~~~~bbbbb~~~~tppppp", "~~~~~~~~~~~~~~~~~~~~~~~~"],
      hqA: [2, 2], hqE: [21, 12],
      atk: [[1, 2], [3, 2], [2, 1], [2, 3], [0, 2], [1, 1], [1, 3], [4, 2], [3, 1], [3, 3]],
      def: [[20, 12], [22, 12], [21, 11], [21, 13], [19, 12], [20, 11], [20, 13], [23, 12], [22, 11], [22, 13]] },
    mountain_path: { id: 'mountain_path', name: '산길', cat: 'new', idx: 2, desc: '절벽과 계곡물 사이로 굽이치는 산길 — 외나무다리 하나가 유일한 지름길 · 대각선 본진·3갈래 우회로',
      rows: ["mmmmmmmmmmmmmmmmmmmmmmmm", "mmmmmmmmmmmmmmmmmmmppppp", "mmmmmmmmmmmmmmmrrrrppEpp", "mmmrrrrrrmmbbrrfffmppppp", "mmrrrrrrrrrb~mmrrrrrrrmm", "mmrmrfffffrr~mmrmmmmmrmm", "mmrmrfffffrrbmmrmmmmrrmm", "mmrmmmmmmrm~brrrmmmrrmmm", "mmrmmmmmmrm~~mffffmrmmmm", "mmrmmrrrrrm~~mffffrrmmmm", "mmrmmrmmmmm~~mmmmrmmmmmm", "ppppprmmmmm~~rmmmrmmmmmm", "ppApprmmmmmmrrmmmrmmmmmm", "ppppprrrrrrrrrrrrrmmmmmm", "mmmmmmmmmmmmmmmmmmmmmmmm"],
      hqA: [2, 12], hqE: [21, 2],
      atk: [[1, 12], [3, 12], [2, 11], [2, 13], [0, 12], [1, 11], [1, 13], [4, 12], [3, 11], [3, 13]],
      def: [[20, 2], [22, 2], [21, 1], [21, 3], [19, 2], [20, 1], [20, 3], [23, 2], [22, 1], [22, 3]] },
    bamboo_forest: { id: 'bamboo_forest', name: '대나무숲', cat: 'new', idx: 3, desc: '대나무숲을 가로지르는 계곡과 세 다리 — 숲길과 다리 어귀를 지켜라 · 대각선 본진·3갈래 우회로',
      rows: ["mmmmmmmmmmmmmmmmmmmmmmmm", "pppppmrrffrmmmmmmmmmmmmm", "ppApprrmffrm~mmmmmmmmmmm", "ppppprmmmmrr~mmmmmmmmmmm", "mmrmmrrrrmmrbrrmmmmmmmmm", "mmrmmmmmrmmm~mfffmmmmmmm", "mmrmmmffffmm~mfffrrmmmmm", "mmrmmmffffrrbrfffmrmmmmm", "mmrrmmffffmm~mmrmmrmmmmm", "mmmffffmmmmm~mmrmmrrrmmm", "mmmffffrrrrr~mmrrrrrrmmm", "mmmmmmmmmmmrrrrrfffppppp", "mmmmmmmmmmmmmmmrmmmppEpp", "mmmmmmmmmmmmmmmrrrrppppp", "mmmmmmmmmmmmmmmmmmmmmmmm"],
      hqA: [2, 2], hqE: [21, 12],
      atk: [[1, 2], [3, 2], [2, 1], [2, 3], [0, 2], [1, 1], [1, 3], [4, 2], [3, 1], [3, 3]],
      def: [[20, 12], [22, 12], [21, 11], [21, 13], [19, 12], [20, 11], [20, 13], [23, 12], [22, 11], [22, 13]] },
    oasis: { id: 'oasis', name: '오아시스', cat: 'new', idx: 4, desc: '사막 한가운데 오아시스 마을과 연못 — 마을 어귀와 숲 그늘 · 대각선 본진·3갈래 우회로',
      rows: ["mmmmmmmmmmmmmmmmmmmmmmmm", "mmmmmmmmmmmmmmmmmmmppppp", "mmmmrrrrrffrrrrrrrrppEpp", "mmmrrrrrrffmmmmmttmppppp", "mmrrrmmmrmm~mmmmttmmmrmm", "mrrmrvvvvpp~~mmmmmmmrrmm", "mrmmmvvvpp~~~rrrmmmrrrmm", "mrmmmm~~ppv~~mmrmmrffrmm", "mrrmmmm~mrm~mmmrmrrffrmm", "mmrmmmmmmrmmmmmrrrmmrrmm", "mmrmmmmmrrmmmvvvmmmrrmmm", "pppppmrrrmmrrvvvmmrrmmmm", "ppApprrmmmmrmmmrmrrmmmmm", "pppppmrrrrrrmmmrrrmmmmmm", "mmmmmmmmmmmmmmmmmmmmmmmm"],
      hqA: [2, 12], hqE: [21, 2],
      atk: [[1, 12], [3, 12], [2, 11], [2, 13], [0, 12], [1, 11], [1, 13], [4, 12], [3, 11], [3, 13]],
      def: [[20, 2], [22, 2], [21, 1], [21, 3], [19, 2], [20, 1], [20, 3], [23, 2], [22, 1], [22, 3]] },
    snow_fortress: { id: 'snow_fortress', name: '설산 요새', cat: 'new', idx: 5, desc: '눈 덮인 협곡의 석문 요새 — 얼음 다리와 성문을 사이에 둔 공방 · 대각선 본진·3갈래 우회로',
      rows: ["mmmmmmmmmmmmmmmmmmmmmmmm", "pppppmmrrrrrmmmmmmmmmmmm", "ppApprrrmmmrmmmmmmmmmmmm", "pppppmrmmmmr~~~mmmmmmmmm", "mmrmmmrmmmmr~~~rrmmmmmmm", "mmrmmmrrrrrmmmmmrrmmmmmm", "mmrrmmmmmmrrmmmmmrmmmmmm", "mmmrrmmmmmmrrrrmrrmmmmmm", "mmmmrrrrrmmmmmrmrmmmmmmm", "mmmmmmmmrmmmmmrmrwwwswww", "mmmmmmmmrmmmrrrrrwmtsmmm", "mmmmm~~~~rrrrmmmrsrppppp", "mmmmm~~~~mmmmmmmmsrppEpp", "mmmmmmmmmmmmmmmmmwmppppp", "mmmmmmmmmmmmmmmmmmmmmmmm"],
      hqA: [2, 2], hqE: [21, 12],
      atk: [[1, 2], [3, 2], [2, 1], [2, 3], [0, 2], [1, 1], [1, 3], [4, 2], [3, 1], [3, 3]],
      def: [[20, 12], [22, 12], [21, 11], [21, 13], [19, 12], [20, 11], [20, 13], [23, 12], [22, 11], [22, 13]] },
    terrace_village: { id: 'terrace_village', name: '계단식 논 마을', cat: 'new', idx: 6, desc: '계단식 논 사이로 난 흙길과 산촌 마을 — 석계단과 논두렁을 따라 · 대각선 본진·3갈래 우회로',
      rows: ["mmmmmmmmmmmmmmmmmmmmmmmm", "mmmmmmmmmmmmmmmmmmmppppp", "mmmmmmmmmmvvrrrrrrrppEpp", "mmmrrrrrrmvvrmmmmmmppppp", "mmrrssssrsssrmmmmmmrrrmm", "mrrmsvvsrrrrrmmrrrrrmrmm", "mrmmmssssrrrrrrrmvvmmrmm", "mrmmmssssrmmmmmrmvvmmrmm", "mrrmmrrrrrmmmssssmmmmrmm", "mmrmmrmmmmmmmsvvsmmmrrmm", "mmrmmrmmmmmmssvvsmmrrmmm", "ppppprmmmmmrrrrrsmrrmmmm", "ppApprrmmmmrmmmrmrrmmmmm", "pppppmrrrrrrmmmrrrmmmmmm", "mmmmmmmmmmmmmmmmmmmmmmmm"],
      hqA: [2, 12], hqE: [21, 2],
      atk: [[1, 12], [3, 12], [2, 11], [2, 13], [0, 12], [1, 11], [1, 13], [4, 12], [3, 11], [3, 13]],
      def: [[20, 2], [22, 2], [21, 1], [21, 3], [19, 2], [20, 1], [20, 3], [23, 2], [22, 1], [22, 3]] },
    river_crossing: { id: 'river_crossing', name: '강 건너기', cat: 'new', idx: 7, desc: '굽이치는 강과 두 다리 — 강 건너편 언덕을 차지하라 · 대각선 본진·3갈래 우회로',
      rows: ["ppfffffppppppppfpppppppf", "ppppppfffffmpppfffpppppp", "pppppp~fpppmvrrrrrrppEpp", "pppp~~~~~r~vvrpmpppppppp", "fff~~~~bbr~~vrmmmrrrrrpp", "ffff~~~b~bbbrrmmmrprrrpp", "ffffff~r~~~~~mmmmrprvpfp", "ppffffprp~~~pm~mrrprv~fp", "fppfpmrrp~~bbbbbbfrr~~ff", "fppmmrrmpp~b~bbbbbrpppff", "pppprrpppp~r~b~~~ffffppf", "ppppppp~bbbb~b~pppfpfffp", "ppApprbbb~~~bb~pppppfffp", "ppppprp~~bbbb~pmmpppff~p", "fpppprrrrr~ffffpppppff~p"],
      hqA: [2, 12], hqE: [21, 2],
      atk: [[1, 12], [3, 12], [2, 11], [2, 13], [0, 12], [1, 11], [1, 13], [4, 12], [3, 11], [3, 13]],
      def: [[20, 2], [22, 2], [21, 1], [21, 3], [19, 2], [20, 1], [20, 3], [23, 2], [22, 1], [22, 3]] },
    gate_siege: { id: 'gate_siege', name: '성문 공방전', cat: 'new', idx: 8, desc: '성벽과 큰 성문 앞 평원 — 성문 안 광장에서 벌어지는 공방전 · 대각선 본진·3갈래 우회로',
      rows: ["mmmmmmmmmmmmmmmmwwwwwwww", "mmmmmmmmmmmmmmmmsmmppppp", "mmmmrrrrrrrrrrrrsrrppEpp", "mmmmrmmmmmmmmfffwmtppppp", "mrrrrmmmmmmmmfffwmrrvrmm", "mrmmmmmmmmmmmmmrwrrssrmm", "mrmmmmffffrrrrrrwmmmmrmm", "mrmmmmffffmmmmmrmmmmmrmm", "mrrmmrrrrrmmmmmmmmmmrrmm", "mmrmmrmmmmmfffmmmmmrrmmm", "mmrmmrmmmmmfffmmmmrrmmmm", "ppppprmmmmmrrrrrmrrmmmmm", "ppApprrmmmmrmmmrrrmmmmmm", "pppppmrrrrrrmmmrrmmmmmmm", "mmmmmmmmmmmmmmmmmmmmmmmm"],
      hqA: [2, 12], hqE: [21, 2],
      atk: [[1, 12], [3, 12], [2, 11], [2, 13], [0, 12], [1, 11], [1, 13], [4, 12], [3, 11], [3, 13]],
      def: [[20, 2], [22, 2], [21, 1], [21, 3], [19, 2], [20, 1], [20, 3], [23, 2], [22, 1], [22, 3]] },
    coastal_canyon: { id: 'coastal_canyon', name: '해안 협곡', cat: 'new', idx: 9, desc: '해안 절벽 협곡과 계곡물 — 다리 하나로 이어진 두 벼랑 · 대각선 본진·3갈래 우회로',
      rows: ["mmmmmmmmmmmmmmmmmmmmmmmm", "mmmmmmmmmmmmmmmmmmmppppp", "mmmmmmmmmmmmmmmrrrrppEpp", "mmmmrrrrrmmrrrfffmtppppp", "mmmrrmmmrmmrmmfffmmrrmmm", "mmrrmffffmmrmmmrrrrrmmmm", "mmrmmffffrrrmmmrmmmrmmmm", "mmrmmmmmmrrrrrrrmrrrmmmm", "mmrmmmmmmrmmmmmmmvmmmmm~", "mmrmmrrrrrmmm~mmmmmmmm~~", "mmrmmrmmrr~m~mmmmmmmm~~~", "ppppprmmrmmmmmmmmmmm~~~~", "ppApprmmrm~~~~~~~~~~~~~~", "ppppprrrrm~~~~~~~~~~~~~~", "mmmmmmmmmm~~~~~~~~~~~~~~"],
      hqA: [2, 12], hqE: [21, 2],
      atk: [[1, 12], [3, 12], [2, 11], [2, 13], [0, 12], [1, 11], [1, 13], [4, 12], [3, 11], [3, 13]],
      def: [[20, 2], [22, 2], [21, 1], [21, 3], [19, 2], [20, 1], [20, 3], [23, 2], [22, 1], [22, 3]] },
    river_valley: { id: 'river_valley', name: '강 계곡', cat: 'field', idx: 10, desc: '꽃피는 계곡과 굽이치는 강 — 다리 어귀를 두고 겨루는 야전 · 대각선 본진·3갈래 우회로',
      rows: ["pppppppppffppppffppppppp", "pppppppppppppppffppppppp", "pfpffffffpppppfrrrrppEpp", "pfpmvpfpfrrrbbbrmppppppp", "pfmmmffrrrmpp~~~mmprrrpp", "pffmprrrfmmmpp~~brrrrrvv", "pfffrrfffpmpprrbb~frrfpp", "ffprrfpffppprrff~~~rffpp", "fprrpfppprrrrppfp~bbpfff", "pprfffvrrr~~~~ppprb~~pff", "pprprrrrffffpprtrrm~~~mm", "pppppffmmfprrrrfmmmm~~~m", "ppApprffrrrrpmffppmpp~~~", "ppppprrrrpppfmpfpfpppp~~", "pppp~~ffffppfmpppffppppp"],
      hqA: [2, 12], hqE: [21, 2],
      atk: [[1, 12], [3, 12], [2, 11], [2, 13], [0, 12], [1, 11], [1, 13], [4, 12], [3, 11], [3, 13]],
      def: [[20, 2], [22, 2], [21, 1], [21, 3], [19, 2], [20, 1], [20, 3], [23, 2], [22, 1], [22, 3]] },
    forest_highland: { id: 'forest_highland', name: '산림 고지', cat: 'field', idx: 11, desc: '가을 숲으로 둘러싸인 높은 터 — 숲길을 끼고 벌어지는 야전 · 대각선 본진·3갈래 우회로',
      rows: ["ffffffpppppfffffffffffff", "pppppprrrrrfffffffffffff", "ppApprrpffrrrrffpfffffff", "pppppprrfmm~~rrmmpffffff", "mprptttrrmmfffffmmpfvfff", "mfrftttprrmmfmmfmmrpffmf", "mfrfffmmprrmppmmfprpffmf", "mfrrrpfmffrrrrpmpprrpfmf", "mfvvrrpmmf~mmrrrrmmmrpmf", "mfffmrrrrp~pmmffprrmrpff", "fffffmpprrrrpmffffrrrpff", "fffffffmmmprrrrrrrrppppp", "fffffffffmfpppffffpppEpp", "fffffffffffffffffffppppp", "ffffffffffffffffffffffff"],
      hqA: [2, 2], hqE: [21, 12],
      atk: [[1, 2], [3, 2], [2, 1], [2, 3], [0, 2], [1, 1], [1, 3], [4, 2], [3, 1], [3, 3]],
      def: [[20, 12], [22, 12], [21, 11], [21, 13], [19, 12], [20, 11], [20, 13], [23, 12], [22, 11], [22, 13]] },
    grassland: { id: 'grassland', name: '초원', cat: 'field', idx: 12, desc: '드넓은 초원과 개울 — 성긴 바위와 숲 그늘이 엄폐물 · 대각선 본진·3갈래 우회로',
      rows: ["ppppppppppppfffppppppppp", "ppppppppppppffppmmfmpppp", "ppAppppppppmpfpffpfmppff", "ppppppppppfmmppfftpfppff", "ppppppmmmpffmmffffffpfff", "mmpppfffmmpffmfffpffffpp", "mfpfffffpmpffmfmmfffp~~~", "mffppffffmfffmmpmmfppppp", "mmppppfffmmfffmppmmppppp", "pmppfffffpmppffpppmmpppp", "pmpfmmmmpppp~~~~pppmpppp", "ffffppfmmpp~~~~~pppppppp", "fffppfffmmp~~~~~pfpppEpp", "ffppppfppmffffffffpppppp", "ppppppp~~~fffppfpppppppp"],
      hqA: [2, 2], hqE: [21, 12],
      atk: [[1, 2], [3, 2], [2, 1], [2, 3], [0, 2], [1, 1], [1, 3], [4, 2], [3, 1], [3, 3]],
      def: [[20, 12], [22, 12], [21, 11], [21, 13], [19, 12], [20, 11], [20, 13], [23, 12], [22, 11], [22, 13]] },
    marsh: { id: 'marsh', name: '습지', cat: 'field', idx: 13, desc: '물길과 풀섶이 얽힌 습지 — 마른 두덩과 나무다리만이 길이다 · 대각선 본진·3갈래 우회로',
      rows: ["ppppffffffffffpppppp~~ff", "pppppfrrrrrfffppppfpp~pf", "ppApprrfffrrrrfffpfpp~pf", "pppppfrrfp~ffrrrrffppppf", "pfrfpp~rb~~~~fffrrf~ppff", "pfrf~~~~br~fff~pfrb~~ffp", "pfrffp~ffbrf~~~~~fr~vmpp", "pfrrrfff~~brrr~fffrrvvff", "ppffrbf~~~~~frrrrbfrrfpf", "ppp~~bbbb~~fp~f~~bb~rfpp", "ppppp~ffrbrb~~~~f~rrrfpp", "pmppfpppff~rrbrrbrrppppp", "pmfffpffp~~~ff~~~~~ppEpp", "ppffffffpp~pfffp~ppppppp", "ppppfmmmppppfffppppppppp"],
      hqA: [2, 2], hqE: [21, 12],
      atk: [[1, 2], [3, 2], [2, 1], [2, 3], [0, 2], [1, 1], [1, 3], [4, 2], [3, 1], [3, 3]],
      def: [[20, 12], [22, 12], [21, 11], [21, 13], [19, 12], [20, 11], [20, 13], [23, 12], [22, 11], [22, 13]] },
    mountain_canyon: { id: 'mountain_canyon', name: '산악 협곡', cat: 'field', idx: 14, desc: '단풍 산협과 계곡물 — 협곡의 외나무다리가 병목 · 대각선 본진·3갈래 우회로',
      rows: ["mmmmmmmmmm~~mmmmmmmmmmmm", "mmmmmmmmmm~~mmmmmmmppppp", "mmmmmmmmmm~~mrrrrrrppEpp", "mmmmrrrrrrb~mrmmmmmppppp", "mmmrrmmmmmb~mfffrrrrrrmm", "mmrrmmmmmmbbrfffrmmmrrmm", "mmrmmmmmmm~~mrmmmmtrrmmm", "mmrmmmmmmm~~mrmmmmmrmmmm", "mmrmmmmmmmbbrrmmmmmrmmmm", "mmrmmmmrrrb~mmmmmmrrmmmm", "mmrmmmrrrrbbrrmmmrrmmmmm", "ppppprrmrm~~mrmmmrmmmmmm", "ppApprmmrm~~mrmmrrmmmmmm", "ppppprrrrmmmmrrrrmmmmmmm", "mmmmmmmmmmmmmmmmmmmmmmmm"],
      hqA: [2, 12], hqE: [21, 2],
      atk: [[1, 12], [3, 12], [2, 11], [2, 13], [0, 12], [1, 11], [1, 13], [4, 12], [3, 11], [3, 13]],
      def: [[20, 2], [22, 2], [21, 1], [21, 3], [19, 2], [20, 1], [20, 3], [23, 2], [22, 1], [22, 3]] },
    tea_field: { id: 'tea_field', name: '차밭', cat: 'field', idx: 15, desc: '초록 차밭 계단과 개울 — 다리와 논두렁 길 · 대각선 본진·3갈래 우회로',
      rows: ["mmmmmmmmmmmmmmmmmmmmmmmm", "mmmmmmmmmmmmmmmmmmmppppp", "mmmmmmmmmmmmrrrrrrrppEpp", "mmmrrrrrrmtmrsssmmmppppp", "mmrrmmmmrmmmrsssrrrrrrmm", "mrrmssssrrrrrrmmmmmmmrmm", "mrmmssvvmrrrrrmmmmmmmrmm", "mrmmssssmrmmmmmmmmmmmrmm", "mrrmssssrrmmmmmvvmrrrrmm", "mmrmmrmmmmmmmmmvvmrmmmm~", "mmrmmssssmmmmmmmmmrmmmm~", "ppppprmmmmmrrrrrrrrmmmm~", "ppApprrmmmmrmmmmmmmmmmm~", "pppppmrrrrrrmmmmmmmmmmmm", "mmmmmmmmmmmmmmmmmmmmmmmm"],
      hqA: [2, 12], hqE: [21, 2],
      atk: [[1, 12], [3, 12], [2, 11], [2, 13], [0, 12], [1, 11], [1, 13], [4, 12], [3, 11], [3, 13]],
      def: [[20, 2], [22, 2], [21, 1], [21, 3], [19, 2], [20, 1], [20, 3], [23, 2], [22, 1], [22, 3]] },
    stone_forest: { id: 'stone_forest', name: '석림', cat: 'field', idx: 16, desc: '돌기둥 숲 사이로 난 좁은 길 — 바위 사이 길목을 막아라 · 대각선 본진·3갈래 우회로',
      rows: ["mmmmmmmmmmmmmmmmmmmmmmmm", "mmmmmmmmmmmmmmmmmmmppppp", "mmmmmmmrrrrrrmmmmrrppEpp", "mmmmmmmrmmmmrmmmmrmppppp", "mmmrrrrrmmmmmrrrrrrrrrmm", "mmrrmmmmmmmmmmmrmmmmmrmm", "mmrmmvmmrssrrrrrmmmmmrmm", "mmrmmmmmrssmmmmmmtmmmrmm", "mmrmmrrmrmmmmmmmmmmmrrmm", "mmrmmrmmmmmmmmmmmmmrrmmm", "mmrmmrmmmmmmssmmmmrrmmmm", "ppppprmmmmmrrrrrmmrmmmmm", "ppApprrmmmmrmmmrmrrmmmmm", "pppppmrrrrrrmmmrrrmmmmmm", "mmmmmmmmmmmmmmmmmmmmmmmm"],
      hqA: [2, 12], hqE: [21, 2],
      atk: [[1, 12], [3, 12], [2, 11], [2, 13], [0, 12], [1, 11], [1, 13], [4, 12], [3, 11], [3, 13]],
      def: [[20, 2], [22, 2], [21, 1], [21, 3], [19, 2], [20, 1], [20, 3], [23, 2], [22, 1], [22, 3]] },
    coast: { id: 'coast', name: '해안', cat: 'field', idx: 17, desc: '모래사장과 바다 — 물가 모래톱을 따라 이어지는 해안 야전 · 대각선 본진·3갈래 우회로',
      rows: ["ffmmpppffppp~~~ppmpppppp", "fpf~pppmffpvvppppppppppp", "pff~ffpppffrrrrrrrrppEpp", "ffpppffrppprpffppppppppp", "ffpffprrtpmrmpfpppprrppp", "fffprrrrrrrrfrmpppvrrfff", "fffrrmmmpmpprrmmmrrrpffm", "pprrppmrrrrrrrrrrrppffpm", "pprppfprmmmrpffffmpppppp", "pprffrrrrrrrffpmmmmmppfp", "pprprrrrpmppffpppmppppff", "ppppprpfp~~~~~~~~~~~~~~~", "ppApprff~~~~~~~~~~~~~~~~", "ppppp~~~~~~~~~~~~~~~~~~~", "~~~~~~~~~~~~~~~~~~~~~~~~"],
      hqA: [2, 12], hqE: [21, 2],
      atk: [[1, 12], [3, 12], [2, 11], [2, 13], [0, 12], [1, 11], [1, 13], [4, 12], [3, 11], [3, 13]],
      def: [[20, 2], [22, 2], [21, 1], [21, 3], [19, 2], [20, 1], [20, 3], [23, 2], [22, 1], [22, 3]] },
    plateau: { id: 'plateau', name: '고원', cat: 'field', idx: 18, desc: '구름 아래 너른 고원 — 벼랑과 개울이 가장자리를 막는다 · 대각선 본진·3갈래 우회로',
      rows: ["ppppfffffpfffppppmmpfpff", "pppppfpppppppmmpppppfffp", "ppAppppppppppppfpppppfpp", "pppppfffpppmpfffffpfffff", "pppppppfffpmmppfppffffpf", "pppppmmmfpppmmppmfffpfff", "mfpppppmmfffpmppmmtpppfp", "mfpppfppmmfppmmpfmmpfffm", "mppfffffpmmpppmmfpmmpppp", "mmpfffffffmppppmpppmmppp", "pmppfppppppp~~b~~b~~mppp", "pfpppmmmppfppp~~~ffppppp", "ffff~~pmmfffppppffpppEpp", "pppfppppmpfppfffffpppppp", "pffpppppppppfffppfpppppp"],
      hqA: [2, 2], hqE: [21, 12],
      atk: [[1, 2], [3, 2], [2, 1], [2, 3], [0, 2], [1, 1], [1, 3], [4, 2], [3, 1], [3, 3]],
      def: [[20, 12], [22, 12], [21, 11], [21, 13], [19, 12], [20, 11], [20, 13], [23, 12], [22, 11], [22, 13]] },
    farmland: { id: 'farmland', name: '농경지', cat: 'field', idx: 19, desc: '황금빛 논밭과 농가 — 두 도랑을 다리로 건너야 한다 · 대각선 본진·3갈래 우회로',
      rows: ["pfffffffppffffppppmppppp", "ppppfffffffpfpppppmppppp", "pffffpppffffvpppppfppEpp", "pppfffpvpffvvvpppffppppp", "~ppfrrrrrvffrrrrrrrrrrpp", "~ppprffvrpfprvvppfffrrff", "~f~~b~~~b~~~b~~~~~~bbbff", "pfpprvpprrrrrpppvprrprff", "mprrrvvpvrrrrpvvvrrrrrpf", "fprppvppprpprpprrrprpppp", "fpb~~~~~~b~~bbbb~~~b~~pf", "pppppprrrrmprrrrrrrrpfpf", "ppApprrrpmmprffpppfppfpf", "pppppffrrrrrrfppp~~ppppp", "ppppfffpppppppppp~~ppppp"],
      hqA: [2, 12], hqE: [21, 2],
      atk: [[1, 12], [3, 12], [2, 11], [2, 13], [0, 12], [1, 11], [1, 13], [4, 12], [3, 11], [3, 13]],
      def: [[20, 2], [22, 2], [21, 1], [21, 3], [19, 2], [20, 1], [20, 3], [23, 2], [22, 1], [22, 3]] },
    moat_gate: { id: 'moat_gate', name: '해자 성문', cat: 'siege', idx: 20, desc: '해자를 두른 성문 — 돌다리와 성문 안뜰을 지켜라',
      rows: ["mmmmmmmmmmmmmmmmmmmmmmmm", "fpppppp~~mpmm~~fwwwwwwww", "fpfffffpppppm~~fwffppppw", "fpffffp~fffpp~~fwssssssw", "ppppppp~fffpp~~fwsvvstsw", "ppppppp~fppff~~fwsfpppsw", "pppppfffftpffbbfssfpppsw", "pArrrrrrrrrmmrrrrrrrrrEw", "pppppffvptpppbbpssppppsw", "pppppffffpppp~~pwsppppsw", "fppppppfffffp~~fwsvvstsw", "fpfffpppfffff~~fwssssssw", "fpfffmmpppfpf~~fwvvppppw", "pppppmpppffpp~~pwwwwwwww", "mmmmmmmmmmmmmmmmmmmmmmmm"],
      hqA: [1, 7], hqE: [22, 7],
      atk: [[0, 7], [2, 7], [1, 6], [1, 8], [3, 7], [0, 6], [0, 8], [2, 6], [2, 8], [1, 5]],
      def: [[21, 7], [22, 6], [22, 8], [20, 7], [21, 6], [21, 8], [22, 5], [22, 9], [19, 7], [20, 6]] },
    palace_market: { id: 'palace_market', name: '성안 궁전과 시장', cat: 'siege', idx: 21, desc: '성안 궁전과 시장 거리 — 넓은 돌광장과 연못',
      rows: ["mmmmmmmmmmmmmmmmmmmmmmmm", "pppffppffpppwwwwwwwwwwww", "mppfffpfppppwssssssssssw", "pppfffpfffppwssvvsvvsssw", "pppfpppfffppwssvvsvvsstw", "pppffffppfffwssssssssssw", "ppppppfff~~fss~~sssssssw", "pArrrrrrrrrrrrrrttrrrrEw", "ppppfvvppppfss~~sssssssw", "pppfffpmmpffwssssssssssw", "fpppffffffm~wssvvsvvsstw", "ffpfffpffff~wssvvssssssw", "pppfffppppf~wssssssssssw", "ppppppppmpfpwwwwwwwwwwww", "mmmmmmmmmmmmmmmmmmmmmmmm"],
      hqA: [1, 7], hqE: [22, 7],
      atk: [[0, 7], [2, 7], [1, 6], [1, 8], [3, 7], [0, 6], [0, 8], [2, 6], [2, 8], [1, 5]],
      def: [[21, 7], [22, 6], [22, 8], [20, 7], [21, 6], [21, 8], [22, 5], [22, 9], [19, 7], [20, 6]] },
    mountain_fortress: { id: 'mountain_fortress', name: '산성', cat: 'siege', idx: 22, desc: '산허리를 감은 산성 — 석계단과 성문을 넘어야 한다',
      rows: ["mmmmmmmmmmmmmmmmmmmmmmmm", "mmmmmmmmmmmmmmmmmmmmmmmm", "mmmmmmmmmmmmmmmmmmmmmmmm", "mffmmpfppppppwwwwwwwwwww", "mpffffffffppfwssvvstsssw", "mpfff~ffffppfwsssssssssw", "mpppp~~ppppppss~~ttpppsw", "mArrrrrrrrmmrrrrrrrrrrEw", "mppppmmvvvppfssff~~pppsw", "mpfffmmfffpffwsssssssssw", "mpfffmfffffffwssvvstsssw", "mppppffmmffppwwwwwwwwwww", "mmmmmmmmmmmmmmmmmmmmmmmm", "mmmmmmmmmmmmmmmmmmmmmmmm", "mmmmmmmmmmmmmmmmmmmmmmmm"],
      hqA: [1, 7], hqE: [22, 7],
      atk: [[2, 7], [1, 6], [1, 8], [3, 7], [2, 6], [2, 8], [1, 5], [1, 9], [4, 7], [3, 6]],
      def: [[21, 7], [22, 6], [22, 8], [20, 7], [21, 6], [21, 8], [22, 5], [22, 9], [19, 7], [20, 6]] },
    inner_port: { id: 'inner_port', name: '성안 항구', cat: 'siege', idx: 23, desc: '성안 항구와 운하 — 큰 나무다리와 돌계단이 이어진다',
      rows: ["wwwwwwwwwwwwwwwwwwwwwwww", "wwwwwwww~~wwwwwwwwwwwwww", "ws~~~~ss~~sssssssssssssw", "ws~~~~ss~~sssvvsvvsstssw", "ws~~~~ss~~sssvvssssssssw", "ws~~~~ss~~sssssssstssssw", "wsssssssbbssss~~sssssssw", "wArrrrrrrrrrrr~~rrrrrrEw", "wsssssssbbssss~~sssssssw", "ws~~~~ss~~sssssssstssssw", "ws~~~~ss~~sssvvsvvsssssw", "ws~~~~ss~~sssssssssstssw", "ws~~~~ss~~sssssssssssssw", "wwwwwwww~~wwwwwwwwwwwwww", "wwwwwwwwwwwwwwwwwwwwwwww"],
      hqA: [1, 7], hqE: [22, 7],
      atk: [[2, 7], [1, 6], [1, 8], [3, 7], [2, 6], [2, 8], [1, 5], [1, 9], [4, 7], [3, 6]],
      def: [[21, 7], [22, 6], [22, 8], [20, 7], [21, 6], [21, 8], [22, 5], [22, 9], [19, 7], [20, 6]] },
    lake_keep: { id: 'lake_keep', name: '호숫가 성채', cat: 'siege', idx: 24, desc: '호숫가 성채 — 성문과 성채 안뜰, 호수는 막힌 길',
      rows: ["mmmmmmmmmmppppmppffpmmmm", "mmmmmmmmmmpppmpp~fppmmmm", "pppppfffppppffpwwwwwwwww", "pppppfppp~~~ffpwppffffpw", "ppppffpprrrrrppwsstssvsw", "pppppffprfffrppwsttfppsw", "ppppmffprfffrppsspvpppsw", "pArrrrrrrr~~rrrrrrrrrrEw", "pppp~~~~~~~~pppssvppppsw", "pp~~~~~~~~~~pppws~~pppsw", "pf~~~~~~~~~~ffpwsstssvsw", "ff~~~~~~~~~~ffpwpppmpppw", "pf~~~~~~~~~~fffwwwwwwwww", "mm~~~~~~~~~~ffffpmfppppp", "mm~~~~~~~~~~ppfffffffffp"],
      hqA: [1, 7], hqE: [22, 7],
      atk: [[0, 7], [2, 7], [1, 6], [1, 8], [3, 7], [0, 6], [0, 8], [2, 6], [2, 8], [1, 5]],
      def: [[21, 7], [22, 6], [22, 8], [20, 7], [21, 6], [21, 8], [22, 5], [22, 9], [19, 7], [20, 6]] },
    inner_barracks: { id: 'inner_barracks', name: '성안 병영', cat: 'siege', idx: 25, desc: '성안 병영 — 사열장과 천막 막사, 남쪽엔 물길',
      rows: ["mmmmmmmmmmmmmmmmmmmmmmmm", "~pfffffpppppwwwwwwwwwwww", "~ffffpfpppppwssssssssssw", "fffffpffffppwstttsttsvsw", "ppp~~ppfffppwssssssssssw", "ppp~~pppppppwsspffffpssw", "ppppppvvppppsssppffppssw", "pArrrrrrrmmrrrrrttrrrrEw", "pppppffffmppsssp~~pppssw", "ppffffpfffppwssppppppssw", "ffffffffffppwssssssssssw", "ffpppppppmmpwstttsttsvsw", "ff~~~b~~b~~fwssssssssssw", "mmfffppppppfwwwwwwwwwwww", "mmmmmmmmmmmmmmmmmmmmmmmm"],
      hqA: [1, 7], hqE: [22, 7],
      atk: [[0, 7], [2, 7], [1, 6], [1, 8], [3, 7], [0, 6], [0, 8], [2, 6], [2, 8], [1, 5]],
      def: [[21, 7], [22, 6], [22, 8], [20, 7], [21, 6], [21, 8], [22, 5], [22, 9], [19, 7], [20, 6]] },
    outer_wall_siege: { id: 'outer_wall_siege', name: '외성 공방전', cat: 'siege', idx: 26, desc: '외성 공방전 — 외성벽과 성문, 그 안 도시',
      rows: ["mmmmmmmmmmmmmmmmmmmmmmmm", "pfffff~~~~ppwwwwwwwwwwww", "pffffpfffpppwpfffppppppw", "ppfffpfffpppwfpvvpvvptpw", "ppmmppfffpppwfpvpmpppppw", "ppppfffpppppwfsssppppppw", "ppppffppppppsfsssppppppw", "pArrrrrrrrmmrrrwwrrrrrEw", "ppppppffppppsvvpppsssppw", "pppppppfppppwpffppsssppw", "fffffffffpppwppvvpvvpppw", "fffffffffpppwpppvppmptfw", "ffffpfppffffwffffppmfffw", "fppppfppfffpwwwwwwwwwwww", "mmmmmmmmmmmmmmmmmmmmmmmm"],
      hqA: [1, 7], hqE: [22, 7],
      atk: [[0, 7], [2, 7], [1, 6], [1, 8], [3, 7], [0, 6], [0, 8], [2, 6], [2, 8], [1, 5]],
      def: [[21, 7], [22, 6], [22, 8], [20, 7], [21, 6], [21, 8], [22, 5], [22, 9], [19, 7], [20, 6]] },
    inner_garden: { id: 'inner_garden', name: '성안 정원', cat: 'siege', idx: 27, desc: '성안 정원 — 연못과 나무다리, 숲과 궁궐 뜰',
      rows: ["mmmmmmmmmmmmmmmmmmmmmmmm", "pfffffppppppwwwwwwwwwwww", "ppfffmffffppwssssssssssw", "ppfffmfffpffwsvssvsssssw", "pppppmfffpffws~b~sssppsw", "ppppppfp~~fpws~b~sffsssw", "ppppffff~vppss~b~~sssssw", "pArrrrrrrrrrrssss~ssssEw", "ppppm~~pppvvsssssbsssssw", "pppmmpppppppwsfff~ffstsw", "ppfffpffffffwsfff~ffsssw", "ppffffffffpfwsffffffstsw", "pppppffffpppwssssssssssw", "pppppfppfpffwwwwwwwwwwww", "mmmmmmmmmmmmmmmmmmmmmmmm"],
      hqA: [1, 7], hqE: [22, 7],
      atk: [[0, 7], [2, 7], [1, 6], [1, 8], [3, 7], [0, 6], [0, 8], [2, 6], [2, 8], [1, 5]],
      def: [[21, 7], [22, 6], [22, 8], [20, 7], [21, 6], [21, 8], [22, 5], [22, 9], [19, 7], [20, 6]] },
    coastal_keep: { id: 'coastal_keep', name: '해안 성채', cat: 'siege', idx: 28, desc: '해안 절벽 위 성채 — 성문과 안뜰, 아래는 바다',
      rows: ["mmmmmmmmmmmmmmmmmmmmmmmm", "mmmmmmmmmmmmmmmmmmmmmmmm", "mmpffffppppppwwwwwwwwwwp", "mmpfffffffpppwspppptsvsp", "mmpfrrrrrrrppwsppvvssssp", "pppppppp~~rfpssppppssssp", "pppppppm~~rffssp~~pssssp", "pArrrrrrrmmrrrrrttrrrrEp", "pppppppffffppwspfffssssp", "ppppfffmfffffwsppppssss~", "pmppfffmfffffwwwwww~~~~~", "~~~~ffffpffffff~~~~~~~~~", "~~~~pppmpppf~~~~~~~~~~~~", "~~~~ppppppfp~~~~~~~~~~~~", "~~~~ppppppff~~~~~~~~~~~~"],
      hqA: [1, 7], hqE: [22, 7],
      atk: [[0, 7], [2, 7], [1, 6], [1, 8], [3, 7], [0, 6], [0, 8], [2, 6], [2, 8], [1, 5]],
      def: [[23, 7], [21, 7], [22, 6], [22, 8], [20, 7], [23, 6], [23, 8], [21, 6], [21, 8], [22, 5]] },
    citadel: { id: 'citadel', name: '내성', cat: 'siege', idx: 29, desc: '겹겹의 내성 — 두 겹 성벽과 두 성문, 안쪽 내성 뜰',
      rows: ["mmmmmmmmmmmmmmmmmmmmmmmm", "p~~~pmpppwwwwwwwwwwwwwww", "ppfffppppwfpppffwwwwwwww", "fffffpffpwfvvvffwssssssw", "fp~~pmffpwfppfffwsststsw", "pppmfmpppwpttftpwsffppsw", "ppppffpppsvppfvpssfpppsw", "pArrrrrrrrrrwwrrrrrrrrEw", "pppppppppsffffffssppppsw", "pppppppppwfpfftfwsppppsw", "ppppmmffpwppppffwsststsw", "ppfffpffpwpvvvffwssssssw", "ppfffppppwfffpfpwwwwwwww", "ppppffpppwwwwwwwwwwwwwww", "mmmmmmmmmmmmmmmmmmmmmmmm"],
      hqA: [1, 7], hqE: [22, 7],
      atk: [[0, 7], [2, 7], [1, 6], [1, 8], [3, 7], [0, 6], [0, 8], [2, 6], [2, 8], [1, 5]],
      def: [[21, 7], [22, 6], [22, 8], [20, 7], [21, 6], [21, 8], [22, 5], [22, 9], [19, 7], [20, 6]] }
  };

  // ============================================================
  //  v4.8 — 선봉 전초 배치(배치 거리 축소)
  //   · 본진(A/E)과 전장 중앙 지형은 그대로 두고, A→E 최단 경로(지형 이동 비용)의 28% / 72% 지점을 중심으로
  //     양측 10칸 스폰 클러스터를 옮겨 첫 교전이 2~3턴 안에 벌어지게 한다.
  //   · 원래 본진 곁 배치(10칸)는 m.atkCamp / m.defCamp 에 보존한다.
  // ============================================================
  const DEPLOY_FRAC = 0.27;
  function spawnOK(ch) { return 'prfsb'.indexOf(ch) >= 0; }
  function footDijkstra(m, src) {
    const dist = {}, prev = {};
    const sk = src[0] + ',' + src[1]; dist[sk] = 0;
    const open = [[sk, 0]];
    while (open.length) {
      let bi = 0; for (let i = 1; i < open.length; i++) if (open[i][1] < open[bi][1]) bi = i;
      const cur = open.splice(bi, 1)[0]; const k = cur[0], c = cur[1];
      if (c > dist[k]) continue;
      const p = k.split(','), x = +p[0], y = +p[1];
      neighbors(x, y).forEach(function (nb) {
        const nx = nb[0], ny = nb[1], ch = m.rows[ny][nx];
        if (!walkable(ch)) return;
        const nc = c + terr(ch).cost.foot; const nk = nx + ',' + ny;
        if (dist[nk] == null || nc < dist[nk]) { dist[nk] = nc; prev[nk] = [x, y]; open.push([nk, nc]); }
      });
    }
    return { dist: dist, prev: prev };
  }
  function deployCluster(m, center) {
    const seen = {}; const q = [[center[0], center[1], 0]]; seen[center[0] + ',' + center[1]] = 1;
    const cand = [];
    while (q.length) {
      const cur = q.shift(); const x = cur[0], y = cur[1], d = cur[2];
      const ch = m.rows[y][x];
      const isHq = (x === m.hqA[0] && y === m.hqA[1]) || (x === m.hqE[0] && y === m.hqE[1]);
      if (spawnOK(ch) && !isHq) cand.push({ x: x, y: y, d: d, pref: ('prs'.indexOf(ch) >= 0 ? 0 : (ch === 'b' ? 1 : 2)) });
      neighbors(x, y).forEach(function (nb) {
        const nk = nb[0] + ',' + nb[1]; if (seen[nk]) return; if (!walkable(m.rows[nb[1]][nb[0]])) return;
        seen[nk] = 1; q.push([nb[0], nb[1], d + 1]);
      });
    }
    cand.sort(function (a, b) { return (a.d - b.d) || (a.pref - b.pref) || (a.x - b.x) || (a.y - b.y); });
    return cand.slice(0, 10).map(function (t) { return [t.x, t.y]; });
  }
  function layoutDeploy() {
    Object.keys(MAPS).forEach(function (id) {
      const m = MAPS[id];
      if (m.atkCamp) return;
      m.atkCamp = m.atk; m.defCamp = m.def;
      const dj = footDijkstra(m, m.hqA); const ak = m.hqA[0] + ',' + m.hqA[1], ek = m.hqE[0] + ',' + m.hqE[1];
      if (dj.dist[ek] == null) return;
      const path = []; let cur = ek; let guard = 0;
      while (cur !== ak && guard++ < 500) {
        const p = cur.split(','); path.unshift([+p[0], +p[1]]);
        const pv = dj.prev[cur]; if (!pv) break; cur = pv[0] + ',' + pv[1];
      }
      path.unshift([m.hqA[0], m.hqA[1]]);
      const cum = [0];
      for (let i = 1; i < path.length; i++) cum.push(cum[i - 1] + terr(m.rows[path[i][1]][path[i][0]]).cost.foot);
      const total = cum[cum.length - 1];
      const centerAt = function (f) { const tgt = f * total; for (let i = 0; i < path.length; i++) if (cum[i] >= tgt - 1e-9) return path[i]; return path[path.length - 1]; };
      let ca = null, ce = null, ok = false;
      // 첫 교전이 1턴에 너무 빨리 붙지 않도록(2~3턴 목표) 양측 클러스터를 0.02씩 뒤로 물러나며 다시 잡는다
      for (let step = 0; step <= 4 && !ok; step++) {
        const f = DEPLOY_FRAC - step * 0.02;
        ca = deployCluster(m, centerAt(f)); ce = deployCluster(m, centerAt(1 - f));
        if (ca.length !== 10 || ce.length !== 10) continue;
        ok = contactTurnOf(contactCost(m, ca, ce)) >= 2;
        if (step === 4) ok = ca.length === 10 && ce.length === 10;
      }
      if (ca && ca.length === 10 && ce && ce.length === 10) { m.atk = ca; m.def = ce; m.deployShifted = true; }
      else { m.atk = m.atkCamp; m.def = m.defCamp; }
    });
  }
  layoutDeploy();
  // 첫 교전 코스트: 공격측 스폰 → 수비측 스폰(또는 그 상하좌우 인접 1칸)까지의 최소 이동 코스트(보병 기준)
  function contactCost(m, atkTiles, defTiles) {
    const goals = {};
    defTiles.forEach(function (p) {
      const js = [[p[0], p[1]]].concat(neighbors(p[0], p[1]));
      js.forEach(function (q) { if (q[0] >= 0 && q[1] >= 0 && q[0] < COLS && q[1] < ROWS && walkable(m.rows[q[1]][q[0]])) goals[q[0] + ',' + q[1]] = 1; });
    });
    let best = 999;
    atkTiles.forEach(function (p) {
      const dj = footDijkstra(m, p);
      Object.keys(goals).forEach(function (g) { if (dj.dist[g] != null && dj.dist[g] < best) best = dj.dist[g]; });
    });
    return best;
  }
  // 양측이 턴마다 보병 이동 2칸씩 접근한다고 볼 때 첫 교전 턴(공격측 턴 기준): c ≤ (T-1)*4 + 3
  function contactTurnOf(cost) {
    for (let T = 1; T <= 9; T++) if (cost <= (T - 1) * 4 + 3) return T;
    return 99;
  }

  const CASTLE_FIELD = {"beiping": "mountain_canyon", "yangping": "snow_fortress", "daixian": "gate_siege", "jinyang": "plateau", "nanpi": "tea_field", "up": "grassland", "pingyuan": "farmland", "beihai": "coast", "fuyang": "river_valley", "jinliu": "farmland", "luoyang": "stone_forest", "xuchang": "farmland", "wancheng": "forest_highland", "xuzhou": "terrace_village", "xiabi": "river_crossing", "xiaopei": "farmland", "shouchun": "marsh", "hefei": "marsh", "lujiang": "river_valley", "jianye": "river_crossing", "wujun": "tea_field", "kuaiji": "bamboo_forest", "xiangyang": "river_valley", "xinye": "forest_highland", "jiangxia": "marsh", "jiangling": "bamboo_forest", "shishang": "coast", "yuzhang": "bamboo_forest", "changsha": "tea_field", "wuling": "mountain_canyon", "lingling": "forest_highland", "guiyang": "terrace_village", "changan": "stone_forest", "anding": "plateau", "tianshui": "oasis", "xiliang": "oasis", "hanzhong": "mountain_path", "chengdu": "terrace_village", "yongan": "stone_forest", "jiangzhou": "river_crossing", "jianning": "bamboo_forest", "nanhai": "coastal_canyon"};
  const CASTLE_SIEGE = {"beiping": "mountain_fortress", "yangping": "mountain_fortress", "daixian": "mountain_fortress", "jinyang": "moat_gate", "nanpi": "inner_barracks", "up": "palace_market", "pingyuan": "outer_wall_siege", "beihai": "coastal_keep", "fuyang": "inner_barracks", "jinliu": "outer_wall_siege", "luoyang": "palace_market", "xuchang": "citadel", "wancheng": "moat_gate", "xuzhou": "outer_wall_siege", "xiabi": "inner_port", "xiaopei": "moat_gate", "shouchun": "inner_barracks", "hefei": "outer_wall_siege", "lujiang": "inner_port", "jianye": "inner_port", "wujun": "coastal_keep", "kuaiji": "coastal_keep", "xiangyang": "moat_gate", "xinye": "moat_gate", "jiangxia": "lake_keep", "jiangling": "lake_keep", "shishang": "inner_port", "yuzhang": "lake_keep", "changsha": "lake_keep", "wuling": "mountain_fortress", "lingling": "mountain_fortress", "guiyang": "mountain_fortress", "changan": "citadel", "anding": "mountain_fortress", "tianshui": "mountain_fortress", "xiliang": "mountain_fortress", "hanzhong": "mountain_fortress", "chengdu": "inner_garden", "yongan": "mountain_fortress", "jiangzhou": "mountain_fortress", "jianning": "mountain_fortress", "nanhai": "coastal_keep"};
  const REQUEST_MAP = {"bandit": "bandit_camp", "pirate": "pirate_cove", "tribal": "grassland"};

  function terr(ch) { return TERRAIN[ch] || TERRAIN.p; }
  function walkable(ch) { const t = TERRAIN[ch]; return !!t && t.cost.foot < 9; }
  function neighbors(x, y) {
    const out = [];
    if (x > 0) out.push([x - 1, y]);
    if (x < COLS - 1) out.push([x + 1, y]);
    if (y > 0) out.push([x, y - 1]);
    if (y < ROWS - 1) out.push([x, y + 1]);
    return out;
  }
  function dist(ax, ay, bx, by) { return Math.abs(ax - bx) + Math.abs(ay - by); }
  function swapAE(rows) {
    return rows.map(function (r) { return r.replace(/[AE]/g, function (ch) { return ch === 'A' ? 'E' : 'A'; }); });
  }
  function cells(mapId) {
    const m = MAPS[mapId]; if (!m) return [];
    if (!m._cells) {
      const out = [];
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
        const ch = m.rows[y][x], t = terr(ch);
        out.push({ x: x, y: y, c: x, r: y, ch: ch, terrain: t.key, name: t.name, def: t.def, cost: t.cost, walkable: walkable(ch), key: t.key, hq: ch === 'A' ? 'ally' : (ch === 'E' ? 'enemy' : null) });
      }
      m._cells = out;
    }
    return m._cells;
  }
  function cellAt(mapId, x, y) { const m = MAPS[mapId]; if (!m || x < 0 || y < 0 || x >= COLS || y >= ROWS) return null; return cells(mapId)[y * COLS + x]; }
  // BFS: 통행 가능 칸 전체 연결 + A→E 경로 길이 (도달 불가면 -1)
  function audit(mapId) {
    const m = MAPS[mapId]; if (!m) return { ok: false, errors: ['no map'] };
    const errors = [];
    if (!m.rows || m.rows.length !== ROWS) errors.push('rows=' + (m.rows ? m.rows.length : 0));
    for (let y = 0; y < ROWS; y++) { if (!m.rows[y] || m.rows[y].length !== COLS) errors.push('row' + y + 'len'); }
    if (errors.length) return { ok: false, errors: errors };
    function walk(x, y) { return x >= 0 && y >= 0 && x < COLS && y < ROWS && walkable(m.rows[y][x]); }
    const A = m.hqA, E = m.hqE;
    if (m.rows[A[1]][A[0]] !== 'A') errors.push('hqA tile');
    if (m.rows[E[1]][E[0]] !== 'E') errors.push('hqE tile');
    if (m.rows[A[1]][A[0]] !== 'A' || m.rows[E[1]][E[0]] !== 'E') return { ok: false, errors: errors };
    const d = {}; d[A[0] + ',' + A[1]] = 0; const q = [[A[0], A[1]]];
    while (q.length) {
      const p = q.shift();
      neighbors(p[0], p[1]).forEach(function (nb) {
        const k = nb[0] + ',' + nb[1];
        if (d[k] != null || !walk(nb[0], nb[1])) return;
        d[k] = d[p[0] + ',' + p[1]] + 1; q.push([nb[0], nb[1]]);
      });
    }
    if (d[E[0] + ',' + E[1]] == null) errors.push('no A->E path');
    let unreach = 0;
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (walkable(m.rows[y][x]) && d[x + ',' + y] == null) unreach++;
    if (unreach) errors.push('unreachable ' + unreach);
    // 본진·스폰: 반드시 통행 가능 타일(평지·흙길·숲·계단·다리) 위 & 서로 겹침 없음
    const SPAWN = 'prfsb';
    function checkSpots(arr, label) {
      if (!Array.isArray(arr) || arr.length !== 10) { errors.push(label + ' n=' + (arr ? arr.length : 0)); return; }
      const seen = {};
      arr.forEach(function (p) {
        const ch = (p[0] >= 0 && p[0] < COLS && p[1] >= 0 && p[1] < ROWS) ? m.rows[p[1]][p[0]] : null;
        if (!ch || SPAWN.indexOf(ch) < 0) errors.push(label + ' block@' + p[0] + ',' + p[1] + ':' + ch);
        if (d[p[0] + ',' + p[1]] == null) errors.push(label + ' unreach@' + p[0] + ',' + p[1]);
        if (seen[p[0] + ',' + p[1]]) errors.push(label + ' dup@' + p[0] + ',' + p[1]);
        seen[p[0] + ',' + p[1]] = 1;
      });
    }
    checkSpots(m.atk, 'atk'); checkSpots(m.def, 'def');
    if (m.ap < 0) {}
    m.atk.forEach(function (p) { if (p[0] === E[0] && p[1] === E[1]) errors.push('atk on E'); });
    m.def.forEach(function (p) { if (dist(p[0], p[1], E[0], E[1]) >= dist(p[0], p[1], A[0], A[1])) errors.push('def side@' + p[0] + ',' + p[1]); });
    const nearE = m.def.filter(function (p) { return dist(p[0], p[1], E[0], E[1]) < dist(p[0], p[1], A[0], A[1]); }).length;
    if (nearE < 4) errors.push('defNearE ' + nearE);
    // v4.8 — 선봉 전초 배치: 공격측 스폰은 적 본진보다 아군 본진에, 수비측 스폰은 아군 본진보다 적 본진에 가깝다
    m.atk.forEach(function (p) { if (dist(p[0], p[1], E[0], E[1]) <= dist(p[0], p[1], A[0], A[1])) errors.push('atk side@' + p[0] + ',' + p[1]); });
    const cCost = contactCost(m, m.atk, m.def);
    const cTurn = contactTurnOf(cCost);
    if (cTurn > 3) errors.push('firstContact T' + cTurn + ' c' + cCost);
    // 겹침
    m.atk.forEach(function (a) { m.def.forEach(function (b) { if (a[0] === b[0] && a[1] === b[1]) errors.push('atk/def overlap'); }); });
    let blocked = 0;
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (!walkable(m.rows[y][x])) blocked++;
    if (blocked < 1) errors.push('noBlock');
    return { ok: errors.length === 0, errors: errors, path: d[E[0] + ',' + E[1]], blocked: blocked, reach: Object.keys(d).length, contactCost: cCost, contactTurn: cTurn };
  }

  YG.V3 = {
    version: '4.14', cols: COLS, rows: ROWS, tile: 64, tsTerr: 128,
    terrain: TERRAIN, maps: MAPS, mapOrder: Object.keys(MAPS),
    deployFrac: DEPLOY_FRAC,
    deploySpots: function (mapId, side) { const m = MAPS[mapId]; if (!m) return []; return (side === 'def' ? m.def : m.atk) || []; },
    firstContact: function (mapId) { const m = MAPS[mapId]; if (!m) return { cost: 999, turn: 99 }; const cost = contactCost(m, m.atk, m.def); return { cost: cost, turn: contactTurnOf(cost) }; },
    contactTurnOf: contactTurnOf,
    contactCost: contactCost,
    castleField: CASTLE_FIELD, castleSiege: CASTLE_SIEGE, requestMapTable: REQUEST_MAP,
    weather: WEATHER, weatherOrder: WORDER,
    weatherOfTurn: function (t) { return WORDER[Math.floor((Math.max(1, t) - 1) / 4) % 3]; },
    weatherLeft: function (t) { const b = Math.floor((Math.max(1, t) - 1) / 4); return (b + 1) * 4 - (t - 1); },
    nextWeather: function (t) { return WORDER[(Math.floor((Math.max(1, t) - 1) / 4) + 1) % 3]; },
    terr: terr, walkable: walkable, neighbors: neighbors, dist: dist, swapAE: swapAE, cells: cells, cellAt: cellAt, audit: audit,
    fieldMapForCastle: function (id) { return CASTLE_FIELD[id] || 'grassland'; },
    siegeMapForCastle: function (id) { return CASTLE_SIEGE[id] || 'outer_wall_siege'; },
    requestMap: function (type) { return REQUEST_MAP[type] || 'grassland'; },
    mapName: function (id) { return MAPS[id] ? MAPS[id].name : id; }
  };
  // 별칭 (v3.1 검증 스크립트 호환)
  YG.V31 = YG.V3;
})(window);
