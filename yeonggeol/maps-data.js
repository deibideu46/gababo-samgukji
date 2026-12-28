/* ============================================================
   가바보영걸삼국 v2.5 — 전장 30종 · 18×14 육각(헥스) 이동 칸 데이터 · 병종 11×3 스프라이트 아틀라스
   · 모든 전투 판정(이동·공격·책략·본진·지형)은 그림이 아니라 이 데이터를 기준으로 한다.
   · 헥스: 18열×14행, odd-r 오프셋(홀수 행이 오른쪽으로 반 칸), 좌표는 (열 c, 행 r).
   · rows: 14줄×18글자. 글자→지형: r=길 p=평지 f=숲 h=고지 b=다리 g=성문 s=계단 d=도하 c=성내 i=내성 v=마을 A=아군 본진 E=적군 본진 ~=깊은 물 m=절벽·바위 w=성벽 x=건물·바위
   · atk: 공격측(좌측 A 본진 근처) 시작 10칸 · def: 수비측(우측 E 본진·성문·다리·길목·고지) 거점 10칸
   ============================================================ */
(function (root) {
  'use strict';
  const YG = root.YG = root.YG || {};
  const TERRAIN = {
    'r': { key:'road', name:'길', def:0, cost:{ foot:1, mount:1, siege:1 }, color:'#c8ac72' },
    'p': { key:'plain', name:'평지', def:0, cost:{ foot:1, mount:1, siege:1 }, color:'#8fb867' },
    'f': { key:'forest', name:'숲', def:15, cost:{ foot:2, mount:3, siege:3 }, color:'#3d6e36' },
    'h': { key:'hill', name:'고지', def:25, cost:{ foot:2, mount:3, siege:3 }, color:'#a98d55' },
    'b': { key:'bridge', name:'다리', def:0, cost:{ foot:1, mount:1, siege:1 }, color:'#e5c884' },
    'g': { key:'gate', name:'성문', def:25, cost:{ foot:1, mount:1, siege:1 }, color:'#d98f52' },
    's': { key:'stairs', name:'계단', def:15, cost:{ foot:1, mount:1, siege:2 }, color:'#b7a98e' },
    'd': { key:'ford', name:'도하', def:0, cost:{ foot:2, mount:3, siege:3 }, color:'#6fb6cc' },
    'c': { key:'yard', name:'성내', def:20, cost:{ foot:1, mount:1, siege:1 }, color:'#cdbf9f' },
    'i': { key:'inner', name:'내성', def:35, cost:{ foot:1, mount:2, siege:2 }, color:'#e9dcbb' },
    'v': { key:'village', name:'마을', def:20, cost:{ foot:1, mount:1, siege:1 }, color:'#d8ae63' },
    'A': { key:'hqA', name:'아군 본진', def:20, cost:{ foot:1, mount:1, siege:1 }, color:'#5bb8ff' },
    'E': { key:'hqE', name:'적군 본진', def:20, cost:{ foot:1, mount:1, siege:1 }, color:'#ff6a5a' },
    '~': { key:'water', name:'깊은 물', def:0, cost:{ foot:9, mount:9, siege:9 }, color:'#2d6ea6' },
    'm': { key:'cliff', name:'절벽·바위', def:0, cost:{ foot:9, mount:9, siege:9 }, color:'#6c655c' },
    'w': { key:'wall', name:'성벽', def:30, cost:{ foot:9, mount:9, siege:9 }, color:'#8a8175' },
    'x': { key:'obstacle', name:'건물·바위', def:0, cost:{ foot:9, mount:9, siege:9 }, color:'#5a5148' },
  };
  const MAPS = {
    bandit_camp: { id:'bandit_camp', name:'산적 산채', cat:'new', idx:0, img:'assets/maps/bandit_camp.webp', desc:'산적의 목책 산채와 바위 관문을 지나는 산길 — 다리와 관문을 막아라',
      rows: ["ccccppmmmmmmmmmmmm", "cccppmmmmmmmmmmmmm", "cccccrrrrmmmmmmrrm", "ccccrrrrmmmmmmrrmm", "mmmmrrrrmmmmrrrrhh", "mmmrrrrmmmmrrrrhhp", "ApprrrrrrhhmmhhrrE", "pprrrrrrhhmmhhrrpp", "pphhrrrrrrrrbbbbrr", "phhrrrrrrrrbbbbrrh", "phhhhrrrrhhmmmmrrh", "hhhhrrrrhhmmmmrrhh", "hhhhrrrrhhmmmmrrhh", "hhhrrrrhhmmmmrrhhh"],
      hqA: [0, 6], hqE: [17, 6], atk: [[1, 6], [0, 8], [0, 3], [3, 6], [2, 8], [0, 1], [4, 4], [5, 6], [4, 8], [0, 11]], def: [[15, 6], [14, 5], [12, 8], [14, 8], [16, 8], [12, 5], [16, 4], [15, 10], [14, 12], [13, 6]] },
    pirate_cove: { id:'pirate_cove', name:'해적 수채', cat:'new', idx:1, img:'assets/maps/pirate_cove.webp', desc:'바다에 드리운 모래톱과 해적 요새 — 상륙 지점에서 요새로 이어지는 길',
      rows: ["~~~~~~~~mmmmmmmmmm", "~~~~~~~mmmmmmmmmmc", "~~~~~~~~~hhccccccc", "~~~~~~~~hhcccccccc", "pp~~pppppppprrcccc", "p~~pppppppprrccccp", "ApprrpppprrrrrrrrE", "pprrpppprrrrrrrrpp", "pppppppppppppppphh", "ppppppppppppppphhh", "p~~~~~~pppppprrrrh", "~~~~~~pppppprrrrhh", "~~~~~~mmmmpprrrrhh", "~~~~~mmmmpprrrrhhh"],
      hqA: [0, 6], hqE: [17, 6], atk: [[0, 5], [1, 6], [0, 7], [0, 4], [2, 7], [1, 9], [3, 5], [0, 10], [5, 6], [4, 8]], def: [[15, 6], [14, 5], [16, 4], [12, 5], [16, 8], [14, 8], [10, 5], [13, 6], [15, 3], [13, 3]] },
    mountain_path: { id:'mountain_path', name:'산길', cat:'new', idx:2, img:'assets/maps/mountain_path.webp', desc:'절벽과 폭포 사이로 굽이치는 산길 — 돌다리 하나가 유일한 지름길',
      rows: ["vvvvppmmmm~~mmhhmm", "vvvppmmmm~~mmhhmmr", "vpprrrrrrmm~~hhrrr", "pprrrrrrmm~~hhrrrr", "pppprrrrppbbpprrpp", "ppprrrrppbbpprrppp", "ApprrpprrpprrpprrE", "pprrpprrpprrpprrpp", "pphhpprrrrrrpprrpp", "phhpprrrrrrpprrppp", "ppprrrrrrpp~~pprrp", "mpprrrrrpp~~pprrpp", "mmpprrppmm~~mmppmm", "mpprrppmm~~mmppmmm"],
      hqA: [0, 6], hqE: [17, 6], atk: [[0, 5], [0, 8], [1, 3], [2, 5], [2, 7], [0, 2], [0, 10], [3, 2], [5, 6], [1, 11]], def: [[15, 6], [12, 5], [16, 4], [14, 5], [13, 6], [16, 8], [14, 8], [13, 3], [11, 6], [17, 3]] },
    bamboo_forest: { id:'bamboo_forest', name:'대나무숲', cat:'new', idx:3, img:'assets/maps/bamboo_forest.webp', desc:'대나무숲을 가로지르는 계곡과 다리 — 숲길과 다리 어귀를 지켜라',
      rows: ["fffffffff~~fffffff", "fffffffff~~ffffppf", "ffffpppff~~fffppff", "fffppprrf~~ffppfff", "ffppprrrr~~fpppfff", "fpppprrrr~~pppffff", "Appppprrr~~ppppppE", "pppppprrr~~ppppppp", "fppppprrbbb~pppppf", "pppppprr~~bbpppppf", "fffppppp~~~ppppppf", "fffpppp~~~~pppppff", "ffffff~~~~~ppfffff", "fffff~~~~~pppfffff"],
      hqA: [0, 6], hqE: [17, 6], atk: [[0, 5], [2, 6], [1, 8], [0, 3], [3, 4], [3, 7], [0, 1], [5, 6], [3, 9], [0, 11]], def: [[8, 7], [11, 6], [11, 4], [12, 5], [15, 6], [13, 6], [10, 8], [12, 8], [16, 8], [11, 10]] },
    oasis: { id:'oasis', name:'오아시스', cat:'new', idx:4, img:'assets/maps/oasis.webp', desc:'사막 한가운데 오아시스 마을과 연못 — 마을 어귀와 초원 능선',
      rows: ["ppppppvvvvvvpppppp", "pppppvvvvvvpppppp~", "pppppvvvvvvvvpp~~~", "ppppvvvvvvvvpp~~~~", "pppppppppppppppp~~", "ppppppppppppppp~~p", "AppppppppppppffppE", "ppppppppppppffpppp", "ppffppppppppppffpp", "pffppppppppppffppp", "pffpppppphhppffppp", "pffppppphhppffpppp", "ppffpphhppffppffpp", "pffpphhppffppffppp"],
      hqA: [0, 6], hqE: [17, 6], atk: [[0, 5], [0, 8], [0, 3], [2, 5], [2, 7], [2, 3], [0, 1], [5, 6], [3, 10], [0, 11]], def: [[15, 6], [13, 6], [14, 5], [12, 5], [16, 8], [14, 8], [11, 6], [12, 8], [11, 3], [13, 3]] },
    snow_fortress: { id:'snow_fortress', name:'설산 요새', cat:'new', idx:5, img:'assets/maps/snow_fortress.webp', desc:'눈 덮인 협곡의 석문 요새 — 성문과 얼음 다리를 사이에 둔 공방',
      rows: ["mmmmmmmmppppmmmmmm", "mmmmmmmppppmmmmmmm", "mmm~~~~mmppppmmhhm", "mm~~~~mmppppmmhhmm", "mmppggggbbpphhmmpp", "mppggggbbpphhmmppp", "ApppppppppppppphhE", "pppppppppppppphhpp", "ppppmmppppppmmhhpp", "pppmmppppppmmhhppp", "pmm~~~~ppppppmmhhp", "mmm~~~ppppppmmhhpp", "mmmmppppffppmmppmm", "mmmppppffppmmppmmm"],
      hqA: [0, 6], hqE: [17, 6], atk: [[1, 6], [0, 7], [1, 5], [0, 8], [3, 6], [1, 9], [3, 4], [3, 8], [0, 10], [5, 6]], def: [[6, 5], [8, 5], [10, 5], [15, 6], [16, 4], [12, 5], [13, 6], [16, 8], [14, 8], [11, 6]] },
    terrace_village: { id:'terrace_village', name:'계단식 논 마을', cat:'new', idx:6, img:'assets/maps/terrace_village.webp', desc:'계단식 논 사이로 난 흙길과 산촌 마을 — 계단과 논두렁을 따라',
      rows: ["ppppppvvvvvvvvpppp", "pppppvvvvvvvvppppp", "pppppvvvvvvvvppppp", "ppppvvvvvvvvpppppp", "ppppppssppppvvpppp", "pppppssppppvvppppp", "AppppppppppppppssE", "ppppppppppppppsspp", "ppppppppppmmpppppp", "pppppppppmmppppppp", "pppppppppppppppppp", "pppppppppppppppppp", "ppppppppppmmppppmm", "pppppppppmmppppmmm"],
      hqA: [0, 6], hqE: [17, 6], atk: [[0, 5], [0, 8], [0, 3], [2, 5], [2, 7], [2, 3], [0, 1], [5, 6], [3, 10], [0, 11]], def: [[15, 6], [13, 6], [14, 5], [14, 8], [12, 8], [16, 8], [12, 5], [11, 6], [8, 5], [13, 3]] },
    river_crossing: { id:'river_crossing', name:'강 건너기', cat:'new', idx:7, img:'assets/maps/river_crossing.webp', desc:'굽이치는 강과 돌다리 — 강 건너편 언덕을 차지하라',
      rows: ["ffpppppprr~~pppphh", "fpppppprr~~pppphhh", "fpppprrr~~ppffppph", "pppprrrr~~~pffpphh", "ppppp~~bb~pppppppp", "p~~~pbbb~~pppppppp", "A~~~~~~~bbpppppppE", "~~~~~~dddpp~~~~~~~", "~~~~~~ddddp~~~~~~~", "~~~~~~ddddpp~~~~~~", "pppppppppppp~~~~~~", "pppppppppppppppppp", "pppppppppppppp~~~~", "ppppppppppppppp~~~"],
      hqA: [0, 6], hqE: [17, 6], atk: [[0, 5], [0, 4], [1, 4], [0, 3], [2, 4], [1, 1], [3, 2], [4, 4], [3, 10], [0, 11]], def: [[15, 6], [14, 5], [16, 4], [10, 5], [12, 5], [8, 8], [13, 3], [11, 3], [16, 5], [17, 5]] },
    gate_siege: { id:'gate_siege', name:'성문 공방전', cat:'new', idx:8, img:'assets/maps/gate_siege.webp', desc:'성벽과 큰 성문 앞 평원 — 성문 앞 광장에서 벌어지는 공방전',
      rows: ["mmwwwwwwggggwwwwmm", "mwwwwwwggggwwwwmmm", "mmmwwwwccccccwwwwm", "mmwwwwccccccwwwwmm", "mmwwppppppppppwwmm", "mwwppppppppppwwmmp", "AppppppppppppppppE", "pppppppppppppppppp", "pppppppppppppppppp", "pppppppppppppppppp", "pmmmmppppppppppwwp", "mmmmppppppppppwwpp", "mmmmmmppppppppwwpp", "mmmmmppppppppwwppp"],
      hqA: [0, 6], hqE: [17, 6], atk: [[1, 6], [0, 7], [2, 6], [0, 8], [3, 6], [2, 8], [0, 10], [4, 4], [5, 6], [4, 8]], def: [[8, 5], [10, 5], [9, 3], [11, 3], [8, 1], [6, 5], [12, 5], [10, 1], [7, 3], [11, 6]] },
    coastal_canyon: { id:'coastal_canyon', name:'해안 협곡', cat:'new', idx:9, img:'assets/maps/coastal_canyon.webp', desc:'해안 절벽 협곡과 계곡물 — 다리 하나로 이어진 두 벼랑',
      rows: ["mmmmmmmmmm~~mmmm~~", "mmmmmmmmm~~mmmm~~~", "mmmppppppmm~~mmpp~", "mmppppppmm~~mmpp~~", "pppppppppp~~ppppmm", "ppppppppp~~ppppmmp", "AppppppppppbbppppE", "ppppppppppbbpppppp", "ppppppppmm~~mmpppp", "pppppppmm~~mmppppm", "pmm~~~~~~~~~~ppppm", "mm~~~~~~~~~~ppppmm", "mm~~~~~~~~mmppmmmm", "m~~~~~~~~mmppmmmmm"],
      hqA: [0, 6], hqE: [17, 6], atk: [[0, 5], [0, 7], [2, 4], [2, 7], [1, 9], [3, 5], [0, 10], [3, 2], [5, 6], [4, 8]], def: [[13, 6], [12, 5], [15, 6], [14, 5], [14, 8], [13, 10], [15, 10], [16, 8], [12, 12], [15, 3]] },
    river_valley: { id:'river_valley', name:'강 계곡', cat:'field', idx:10, img:'assets/maps/river_valley.webp', desc:'꽃피는 계곡과 굽이치는 강 — 다리 어귀를 두고 겨루는 야전',
      rows: ["ppppppppppmm~~~~pp", "pppppppppmm~~~~ppp", "pppffppppppmm~~~~p", "ppffppppppmm~~~~pp", "pppppppppp~~~~pppp", "ppppppppp~~~~ppppp", "AppppppppppbbppppE", "ppppppppppbbpppppp", "ppffpp~~~~~~ppffpp", "pffpp~~~~~~ppffppp", "ppppppp~~~~~~ppppp", "pppppp~~~~~~pppppp", "pppppppp~~~~pppppp", "ppppppp~~~~ppppppp"],
      hqA: [0, 6], hqE: [17, 6], atk: [[0, 5], [0, 8], [0, 3], [2, 7], [2, 2], [3, 4], [0, 1], [5, 6], [3, 10], [0, 11]], def: [[13, 6], [15, 6], [14, 5], [16, 4], [12, 8], [14, 8], [16, 8], [13, 10], [15, 10], [11, 6]] },
    forest_highland: { id:'forest_highland', name:'산림 고지', cat:'field', idx:11, img:'assets/maps/forest_highland.webp', desc:'가을 숲으로 둘러싸인 높은 터 — 고지를 차지하는 쪽이 유리하다',
      rows: ["mmffffffffffffffmm", "mffffffffffffffmmf", "mffffffppppppppppf", "ffffffppppppppppff", "ffpppppppphhppppff", "fpppppppphhppppffp", "AppppppffppppppppE", "ppppppffpppppppppp", "ffpppppphhhhppppff", "fpppppphhhhppppfff", "fffffppppppppppfff", "mfffppppppppppffff", "mmffffppppppffffmm", "mffffppppppffffmmm"],
      hqA: [0, 6], hqE: [17, 6], atk: [[0, 5], [0, 8], [0, 3], [2, 7], [1, 9], [3, 4], [1, 1], [5, 6], [4, 8], [1, 11]], def: [[15, 6], [10, 5], [12, 5], [14, 5], [13, 6], [14, 8], [12, 8], [8, 8], [10, 8], [13, 3]] },
    grassland: { id:'grassland', name:'초원', cat:'field', idx:12, img:'assets/maps/grassland.webp', desc:'드넓은 초원과 개울 — 성긴 바위와 고지가 엄폐물',
      rows: ["ppppppppppppmmmmmm", "ppppvpppppppmmmmmm", "pvpppppppppphhpppm", "pppppppppphhppppmm", "pppppppppppppppphh", "pppppppppppppppp~~", "Apppppppppppppp~~E", "~~~ppppppppppp~~pp", "~~~ddd~~~~~~pp~~pp", "~~~ddd~~~~~~~p~~pp", "pppppppppppppp~~pp", "hphppppppppppppppp", "hhhhpppppppppphhhh", "hhhpppppppppphhhhh"],
      hqA: [0, 6], hqE: [17, 6], atk: [[0, 5], [2, 6], [0, 3], [2, 3], [3, 5], [3, 8], [0, 10], [0, 1], [5, 6], [1, 11]], def: [[14, 5], [13, 9], [13, 6], [12, 5], [16, 4], [16, 8], [15, 11], [14, 12], [15, 3], [16, 7]] },
    marsh: { id:'marsh', name:'습지', cat:'field', idx:13, img:'assets/maps/marsh.webp', desc:'물길과 풀섶이 얽힌 습지 — 마른 두덩과 나무다리만이 길이다',
      rows: ["~~pp~~pp~~pp~~pp~~", "~pp~~pp~~pp~~pp~~~", "~pppp~~pppp~~pppp~", "pppp~~pppp~~pppp~~", "pp~~pppp~~pppp~~pp", "p~~pppp~~pppp~~ppp", "AppppppppbbppppppE", "ppppppppbbpppppppp", "pp~~pppp~~pppp~~pp", "p~~pppp~~pppp~~ppp", "ppppp~~pppppp~~ppp", "~ppp~~pppppp~~pppp", "~~pp~~pppp~~pp~~~~", "~pp~~pppp~~pp~~~~~"],
      hqA: [0, 6], hqE: [17, 6], atk: [[0, 5], [0, 8], [0, 3], [2, 7], [3, 5], [0, 10], [1, 1], [3, 3], [5, 6], [1, 11]], def: [[16, 5], [17, 5], [16, 6], [16, 7], [17, 7], [16, 4], [17, 4], [15, 5], [15, 6], [15, 7]] },
    mountain_canyon: { id:'mountain_canyon', name:'산악 협곡', cat:'field', idx:14, img:'assets/maps/mountain_canyon.webp', desc:'단풍 산협과 계곡물 — 협곡 다리 하나가 병목',
      rows: ["mmmmmmmmppmmmmmmmm", "mmmmmmmppmmmmmmmmm", "mmmffppppppmmffppm", "mmffppppppmmffppmm", "mmpppppp~~ppppppmm", "mpppppp~~ppppppmmp", "AppppppppbbppppppE", "ppppppppbbpppppppp", "mmpppp~~~~ppppffmm", "mpppp~~~~ppppffmmm", "mmmffppppppppffffm", "mmmfppppppppffffmm", "mmmmppppppffffmmmm", "mmmppppppffffmmmmm"],
      hqA: [0, 6], hqE: [17, 6], atk: [[1, 6], [0, 7], [2, 4], [3, 6], [1, 9], [3, 2], [4, 4], [5, 6], [4, 8], [3, 10]], def: [[17, 5], [16, 6], [16, 7], [17, 7], [15, 6], [15, 7], [15, 8], [15, 3], [15, 4], [14, 5]] },
    tea_field: { id:'tea_field', name:'차밭', cat:'field', idx:15, img:'assets/maps/tea_field.webp', desc:'초록 차밭 계단과 개울 — 다리와 논두렁 길',
      rows: ["mmppppmmppppffffmm", "mppppmmppppffffmmm", "mffppppppppffppffm", "ffppppppppffppffmm", "pp~~~~ppppppppppmm", "p~~~~ppppppppppmmp", "Apppp~~bbppppppppE", "pppp~~bbpppppppppp", "pppppp~~~~~~pppppp", "ppppp~~~~~~ppppppp", "ppppppppppp~~ppppp", "fppppppppp~~pppppp", "ffpppppppp~~ppffmm", "fpppppppp~~ppffmmm"],
      hqA: [0, 6], hqE: [17, 6], atk: [[0, 5], [2, 6], [0, 8], [0, 3], [2, 8], [4, 6], [1, 1], [3, 3], [3, 9], [1, 11]], def: [[17, 5], [16, 6], [16, 7], [17, 7], [15, 6], [15, 7], [16, 8], [17, 8], [15, 3], [15, 4]] },
    stone_forest: { id:'stone_forest', name:'석림', cat:'field', idx:16, img:'assets/maps/stone_forest.webp', desc:'돌기둥 숲 사이로 난 좁은 길 — 바위 사이 길목을 막아라',
      rows: ["mmmmmmmmmmmmmmppmm", "mmmmmmmmmmmmmppmmm", "mmmppppffppmmppppm", "mmppppffppmmppppmm", "mmppmmppppppmmpppp", "mppmmppppppmmppppp", "AppppppmmppmmppppE", "ppppppmmppmmpppppp", "ppppmmpppppppppppp", "pppmmppppppppppppm", "pmmppppmm~~~~ppppm", "mmmpppmm~~~~ppppmm", "mmmmpppp~~~~ppmmmm", "mmmpppp~~~~ppmmmmm"],
      hqA: [0, 6], hqE: [17, 6], atk: [[1, 6], [0, 8], [2, 4], [3, 6], [1, 9], [3, 8], [0, 10], [3, 2], [5, 6], [3, 10]], def: [[16, 5], [17, 5], [16, 6], [16, 7], [17, 7], [16, 4], [17, 4], [15, 5], [15, 6], [15, 7]] },
    coast: { id:'coast', name:'해안', cat:'field', idx:17, img:'assets/maps/coast.webp', desc:'모래사장과 바다 — 물가 모래톱을 따라 이어지는 해안 야전',
      rows: ["~mmmmmmpp~~pp~~ppp", "~~~mmmmpp~~~p~~ppp", "~~~~mmmppppppbbppp", "~~~~~mmpp~~~pbbppp", "~~~~ppppp~~~ppppmm", "~~~~~ppppp~~ppppmm", "Appppppppp~~pppppE", "~~~~~ppppppp~~pmmm", "~~~ppppppppp~~~~~~", "~~~pppppppmmm~~~~~", "mmppppppmmmm~~~~~~", "mmmpppppmmm~~~~~~~", "mmmppppmmmm~~~~~~~", "mmmmppppmmm~~~~~~~"],
      hqA: [0, 6], hqE: [17, 6], atk: [[1, 6], [2, 6], [3, 6], [4, 6], [3, 8], [2, 10], [4, 4], [5, 6], [4, 8], [3, 9]], def: [[16, 6], [15, 5], [15, 6], [15, 3], [16, 3], [17, 3], [15, 4], [14, 5], [14, 6], [14, 7]] },
    plateau: { id:'plateau', name:'고원', cat:'field', idx:18, img:'assets/maps/plateau.webp', desc:'구름 아래 너른 고원 — 벼랑과 개울이 가장자리를 막는다',
      rows: ["mmmmmmppppppmmmmmm", "mmmmmppppppmmmmmmm", "mmmppppppppppppppm", "mmppppppppppppppmm", "mmpppppppppppppppp", "mppppppppppppppppp", "AppppppppppppppppE", "pppppppppppppppppp", "mmpppppppppp~~pppp", "mpppppppppp~~ppppp", "mmmmmpppppppp~~~~p", "mmmmpppppppp~~~~pp", "mmmmmmppppppmm~~pp", "mmmmmppppppmm~~ppp"],
      hqA: [0, 6], hqE: [17, 6], atk: [[1, 6], [0, 7], [1, 5], [2, 4], [3, 6], [1, 9], [3, 8], [3, 2], [4, 4], [5, 6]], def: [[16, 5], [17, 5], [16, 6], [16, 7], [17, 7], [16, 4], [17, 4], [15, 5], [15, 6], [15, 7]] },
    farmland: { id:'farmland', name:'농경지', cat:'field', idx:19, img:'assets/maps/farmland.webp', desc:'황금빛 논밭과 농가 — 도랑 다리와 여울을 건너야 한다',
      rows: ["pprpppppp~~~pppfff", "pprrppppppppppffff", "ppprpppppppvvvvfff", "ppprppppppvvvvpfff", "ppprpppppppppppfff", "ppprpppppppppppfff", "AppppppppppppppppE", "~~~~~bbppppppp~~~~", "~~~~~~bb~~~~~ddd~~", "ppppppp~~~~~~ddd~~", "pppppppp~~~~~~pp~~", "ppppppppp~~~ppp~~~", "pppppppppppppppp~~", "pppppppppppppppp~~"],
      hqA: [0, 6], hqE: [17, 6], atk: [[0, 5], [2, 6], [0, 3], [0, 9], [2, 3], [3, 5], [2, 9], [0, 1], [5, 6], [0, 11]], def: [[16, 5], [17, 5], [16, 6], [16, 4], [17, 4], [15, 5], [15, 6], [15, 3], [16, 3], [17, 3]] },
    moat_gate: { id:'moat_gate', name:'해자 성문', cat:'siege', idx:20, img:'assets/maps/moat_gate.webp', desc:'해자를 두른 성문 — 돌다리와 성문 안뜰을 지켜라',
      rows: ["mmmmwwwwccccwwwwmm", "mmmwwwwccccwwwwmmm", "mmmwwwwwwggggwwwwm", "mmwwwwwwggggwwwwmm", "pp~~~~~~bbbb~~~~~~", "p~~~~~~bbbb~~~~~~p", "AppppppppppppppppE", "pppppppppppppppppp", "pppppppppp~~~~pppp", "ppppppppp~~~~ppppp", "ppppppp~~~~~~ppppp", "pppppp~~~~~~pppppp", "ppppppppppppppppmm", "pppppppppppppppmmm"],
      hqA: [0, 6], hqE: [17, 6], atk: [[0, 5], [1, 6], [0, 7], [0, 8], [2, 7], [1, 9], [5, 6], [4, 8], [3, 10], [0, 11]], def: [[8, 5], [10, 5], [9, 3], [11, 3], [8, 1], [10, 1], [7, 7], [13, 6], [11, 6], [9, 6]] },
    palace_market: { id:'palace_market', name:'성안 궁전과 시장', cat:'siege', idx:21, img:'assets/maps/palace_market.webp', desc:'성안 궁전과 시장 거리 — 넓은 돌광장과 연못',
      rows: ["wwccccccccccccccww", "wccccccccccccccwwc", "wccccvvvvvvcciiiic", "ccccvvvvvvcciiiicc", "ccvvvvvvvvcciiiicc", "cvvvvvvvvcciiiiccp", "AppccvvvvvvvvvvvvE", "ppccvvvvvvvvvvvvpp", "cccccccc~~~~vvvvcc", "ccccccc~~~~vvvvccc", "ccccccccc~~~~ccccc", "wccccccc~~~~cccccc", "wwccccccccccccccww", "wccccccccccccccwww"],
      hqA: [0, 6], hqE: [17, 6], atk: [[0, 5], [0, 8], [0, 3], [2, 7], [1, 9], [3, 4], [0, 10], [1, 1], [5, 6], [1, 11]], def: [[15, 6], [13, 6], [11, 6], [9, 6], [14, 5], [12, 5], [14, 8], [12, 8], [16, 4], [16, 8]] },
    mountain_fortress: { id:'mountain_fortress', name:'산성', cat:'siege', idx:22, img:'assets/maps/mountain_fortress.webp', desc:'산허리를 감은 산성 — 돌계단과 성문을 넘어야 한다',
      rows: ["mmppppmmccccmmmmmm", "mppppmmccccmmmmmmm", "mpprrppppppppppmmm", "pprrppppppppppmmmm", "ppppmmggggssppppmm", "pppmmggggssppppmmp", "AppppppppppppppppE", "pppppppppppppppppp", "mmppmmppppppppmmmm", "mppmmppppppppmmmmm", "mmmpppppppphhppppm", "mmmppppppphhppppmm", "mmmmppppppppppmmmm", "mmmppppppppppmmmmm"],
      hqA: [0, 6], hqE: [17, 6], atk: [[0, 5], [0, 7], [2, 6], [0, 3], [1, 9], [3, 4], [3, 7], [1, 1], [3, 2], [5, 6]], def: [[6, 5], [8, 5], [10, 5], [7, 3], [9, 3], [11, 3], [12, 5], [14, 5], [13, 3], [15, 6]] },
    inner_port: { id:'inner_port', name:'성안 항구', cat:'siege', idx:23, img:'assets/maps/inner_port.webp', desc:'성안 항구와 운하 — 부두와 돌계단이 이어진다',
      rows: ["ccccvvvvcccccccc~~", "cccvvvvcccccccc~~c", "cccccccccccccccccc", "cccccccccccccccccc", "vv~~~~ccccccccsscc", "v~~~~ccccccccssccp", "Appcc~~ccccccccccE", "ppcc~~ccccccccccpp", "vv~~~~cccccccccccc", "v~~~~ccccccccccccc", "vcc~~~~ccccvvccccc", "vcv~~~ccccvvcccccc", "vvvvcccccccccccccc", "vvvccccccccccccccc"],
      hqA: [0, 6], hqE: [17, 6], atk: [[0, 5], [2, 6], [0, 8], [0, 3], [2, 3], [4, 6], [2, 10], [0, 1], [2, 1], [0, 11]], def: [[15, 6], [14, 5], [13, 6], [16, 4], [14, 8], [12, 8], [16, 8], [12, 5], [11, 6], [10, 5]] },
    lake_keep: { id:'lake_keep', name:'호숫가 성채', cat:'siege', idx:24, img:'assets/maps/lake_keep.webp', desc:'호숫가 성채 — 성문과 성채 안뜰, 호수는 막힌 길',
      rows: ["~~~~cccccccccccccc", "~~~ccccccccccccccc", "~~~~~~~cccciiiiccc", "~~~~~~cccciiiicccc", "~~~~ccccggggcccccc", "~~~ccccggggccccccp", "App~~ccccccccccccE", "pp~~ccccccccccccpp", "ppppcccccccccccccc", "pppccccccccccccccc", "pppppccccccccccccc", "~pppcccccccccccccc", "~~ppcccccccccccccc", "~ppccccccccccccccc"],
      hqA: [0, 6], hqE: [17, 6], atk: [[1, 6], [0, 7], [0, 8], [2, 8], [0, 10], [4, 4], [5, 6], [4, 8], [3, 10], [1, 11]], def: [[8, 5], [10, 5], [9, 3], [11, 3], [6, 5], [12, 5], [9, 6], [11, 6], [13, 6], [15, 6]] },
    inner_barracks: { id:'inner_barracks', name:'성안 병영', cat:'siege', idx:25, img:'assets/maps/inner_barracks.webp', desc:'성안 병영 — 사열장과 병영 마당, 남쪽엔 물길',
      rows: ["wwccccwwccccwwccww", "wccccwwccccwwccwwc", "wccccccccccccccccc", "cccccccccccccccccc", "ccccccppppppcccccc", "cccccppppppccccccp", "AppccccppppppppccE", "ppccccppppppppccpp", "ccccccppppppcccccc", "cccccppppppccccccc", "ccccc~~~~~~~~~~ccc", "cccc~~~~~~~~~~cccc", "ccccccccccccccccww", "cccccccccccccccwww"],
      hqA: [0, 6], hqE: [17, 6], atk: [[0, 5], [0, 8], [0, 3], [2, 7], [1, 9], [3, 4], [1, 1], [5, 6], [3, 10], [0, 11]], def: [[9, 6], [11, 6], [7, 7], [13, 6], [8, 5], [10, 5], [8, 8], [10, 8], [12, 5], [12, 8]] },
    outer_wall_siege: { id:'outer_wall_siege', name:'외성 공방전', cat:'siege', idx:26, img:'assets/maps/outer_wall_siege.webp', desc:'외성 공방전 — 외성벽과 성문, 그 안 도시',
      rows: ["cccccccccccccccccc", "cccccccccccccccccw", "cwwwwwwwwggggwwwww", "wwwwwwwwggggwwwwww", "pppppppppppppppppp", "pppppppppppppppppp", "AppppppppppppppppE", "pppppppppppppppppp", "ppppppppmmpppppppp", "pppppppmmppppppppm", "pppppppppppppppppm", "mpppppppppppppppmm", "mmppppppppppppmmmm", "mppppppppppppmmmmm"],
      hqA: [0, 6], hqE: [17, 6], atk: [[0, 5], [0, 8], [2, 7], [1, 9], [3, 4], [0, 10], [0, 1], [5, 6], [4, 8], [1, 11]], def: [[8, 5], [10, 5], [9, 3], [11, 3], [8, 1], [10, 1], [6, 5], [12, 5], [9, 6], [11, 6]] },
    inner_garden: { id:'inner_garden', name:'성안 정원', cat:'siege', idx:27, img:'assets/maps/inner_garden.webp', desc:'성안 정원 — 연못과 붉은 다리, 궁궐 뜰',
      rows: ["wwccccccccccccccww", "wccccccccccccccwwc", "wccccccccccccccccc", "cccccccccccccccccc", "ccccccccbbbbcccccc", "cccccccbbbbccccccp", "Appcccc~~~~ccccccE", "ppcccc~~~~ccccccpp", "cccccc~~~~cccccccc", "ccccc~~~~ccccccccc", "cccccccccccccccccc", "wccccccccccccccccc", "wwccccccccccccccww", "wccccccccccccccwww"],
      hqA: [0, 6], hqE: [17, 6], atk: [[0, 5], [0, 8], [0, 3], [2, 7], [1, 9], [3, 4], [0, 10], [1, 1], [5, 6], [1, 11]], def: [[10, 5], [8, 5], [11, 6], [13, 6], [15, 6], [12, 5], [10, 8], [12, 8], [14, 5], [14, 8]] },
    coastal_keep: { id:'coastal_keep', name:'해안 성채', cat:'siege', idx:28, img:'assets/maps/coastal_keep.webp', desc:'해안 절벽 위 성채 — 성문과 안뜰, 아래는 바다',
      rows: ["mmmmcccccccccccccc", "mmmccccccccccccccc", "mmmccwwwwggccccccc", "mmccwwwwggcccccccc", "mmcccccccccccccccc", "mccccccccccccccccp", "AppppccccccccccccE", "ppppccccccccccccpp", "ppppppcccccccccccc", "pppppccccccccccccc", "p~~~~ppppppccccccc", "~~~~ppppppcccccccc", "~~~~~~ppppppcccccc", "~~~~~ppppppccccccc"],
      hqA: [0, 6], hqE: [17, 6], atk: [[1, 6], [0, 8], [2, 4], [2, 7], [1, 9], [3, 5], [0, 10], [3, 2], [5, 6], [4, 8]], def: [[9, 6], [7, 7], [8, 5], [9, 3], [11, 3], [10, 5], [8, 1], [10, 1], [6, 5], [13, 6]] },
    citadel: { id:'citadel', name:'내성', cat:'siege', idx:29, img:'assets/maps/citadel.webp', desc:'겹겹의 내성 — 사방 성벽과 두 성문, 안쪽 내성 뜰',
      rows: ["wwwwwwwwccccwwwwww", "wwwwwwwccccwwwwwww", "wwwccccccggggccccw", "wwccccccggggccccww", "wwcciiiiiiiiiiccww", "wcciiiiiiiiiiccwwp", "AppcciiiiiiiiiiccE", "ppcciiiiiiiiiiccpp", "wwcciiiiiiiiiiccww", "wcciiiiiiiiiiccwww", "wwwccccccggggccccw", "wwwcccccggggccccww", "wwwwwwwwwwwwwwwwww", "wwwwwwwwwwwwwwwwww"],
      hqA: [0, 6], hqE: [17, 6], atk: [[1, 6], [0, 7], [2, 4], [3, 6], [2, 8], [3, 2], [4, 4], [5, 6], [4, 8], [3, 10]], def: [[8, 5], [10, 5], [9, 3], [11, 3], [9, 6], [11, 6], [7, 7], [13, 6], [8, 8], [10, 8]] },
  };
  const CASTLE_FIELD = {"beiping": "mountain_canyon", "yangping": "snow_fortress", "daixian": "gate_siege", "jinyang": "plateau", "nanpi": "tea_field", "up": "grassland", "pingyuan": "farmland", "beihai": "coast", "fuyang": "river_valley", "jinliu": "farmland", "luoyang": "stone_forest", "xuchang": "farmland", "wancheng": "forest_highland", "xuzhou": "terrace_village", "xiabi": "river_crossing", "xiaopei": "farmland", "shouchun": "marsh", "hefei": "marsh", "lujiang": "river_valley", "jianye": "river_crossing", "wujun": "tea_field", "kuaiji": "bamboo_forest", "xiangyang": "river_valley", "xinye": "forest_highland", "jiangxia": "marsh", "jiangling": "bamboo_forest", "shishang": "coast", "yuzhang": "bamboo_forest", "changsha": "tea_field", "wuling": "mountain_canyon", "lingling": "forest_highland", "guiyang": "terrace_village", "changan": "stone_forest", "anding": "plateau", "tianshui": "oasis", "xiliang": "oasis", "hanzhong": "mountain_path", "chengdu": "terrace_village", "yongan": "stone_forest", "jiangzhou": "river_crossing", "jianning": "bamboo_forest", "nanhai": "coastal_canyon"};
  const CASTLE_SIEGE = {"beiping": "mountain_fortress", "yangping": "mountain_fortress", "daixian": "mountain_fortress", "jinyang": "moat_gate", "nanpi": "inner_barracks", "up": "palace_market", "pingyuan": "outer_wall_siege", "beihai": "coastal_keep", "fuyang": "inner_barracks", "jinliu": "outer_wall_siege", "luoyang": "palace_market", "xuchang": "citadel", "wancheng": "moat_gate", "xuzhou": "outer_wall_siege", "xiabi": "inner_port", "xiaopei": "moat_gate", "shouchun": "inner_barracks", "hefei": "outer_wall_siege", "lujiang": "inner_port", "jianye": "inner_port", "wujun": "coastal_keep", "kuaiji": "coastal_keep", "xiangyang": "moat_gate", "xinye": "moat_gate", "jiangxia": "lake_keep", "jiangling": "lake_keep", "shishang": "inner_port", "yuzhang": "lake_keep", "changsha": "lake_keep", "wuling": "mountain_fortress", "lingling": "mountain_fortress", "guiyang": "mountain_fortress", "changan": "citadel", "anding": "mountain_fortress", "tianshui": "mountain_fortress", "xiliang": "mountain_fortress", "hanzhong": "mountain_fortress", "chengdu": "inner_garden", "yongan": "mountain_fortress", "jiangzhou": "mountain_fortress", "jianning": "mountain_fortress", "nanhai": "coastal_keep"};
  const REQUEST_MAP = {"bandit": "bandit_camp", "pirate": "pirate_cove", "tribal": "grassland"};
  const ATLASES = [{"file": "assets/units/unit-atlas-1.webp", "cols": 4, "rows": 12, "classes": ["inf_1", "inf_2", "inf_3", "spear_1", "spear_2", "spear_3"]}, {"file": "assets/units/unit-atlas-2.webp", "cols": 4, "rows": 12, "classes": ["shield_1", "shield_2", "shield_3", "cav_1", "cav_2", "cav_3"]}, {"file": "assets/units/unit-atlas-3.webp", "cols": 4, "rows": 12, "classes": ["cav2_1", "cav2_2", "cav2_3", "bow_1", "bow_2", "bow_3"]}, {"file": "assets/units/unit-atlas-4.webp", "cols": 4, "rows": 12, "classes": ["bowc_1", "bowc_2", "bowc_3", "strat_1", "strat_2", "strat_3"]}, {"file": "assets/units/unit-atlas-5.webp", "cols": 4, "rows": 12, "classes": ["supply_1", "supply_2", "supply_3", "siege_1", "siege_2", "siege_3"]}, {"file": "assets/units/unit-atlas-6.webp", "cols": 4, "rows": 6, "classes": ["martial_1", "martial_2", "martial_3"]}];
  const SPRITES = {"inf_1": {"atlas": 0, "row": 0, "line": 0, "tier": 1}, "inf_2": {"atlas": 0, "row": 2, "line": 0, "tier": 2}, "inf_3": {"atlas": 0, "row": 4, "line": 0, "tier": 3}, "spear_1": {"atlas": 0, "row": 6, "line": 1, "tier": 1}, "spear_2": {"atlas": 0, "row": 8, "line": 1, "tier": 2}, "spear_3": {"atlas": 0, "row": 10, "line": 1, "tier": 3}, "shield_1": {"atlas": 1, "row": 0, "line": 2, "tier": 1}, "shield_2": {"atlas": 1, "row": 2, "line": 2, "tier": 2}, "shield_3": {"atlas": 1, "row": 4, "line": 2, "tier": 3}, "cav_1": {"atlas": 1, "row": 6, "line": 3, "tier": 1}, "cav_2": {"atlas": 1, "row": 8, "line": 3, "tier": 2}, "cav_3": {"atlas": 1, "row": 10, "line": 3, "tier": 3}, "cav2_1": {"atlas": 2, "row": 0, "line": 4, "tier": 1}, "cav2_2": {"atlas": 2, "row": 2, "line": 4, "tier": 2}, "cav2_3": {"atlas": 2, "row": 4, "line": 4, "tier": 3}, "bow_1": {"atlas": 2, "row": 6, "line": 5, "tier": 1}, "bow_2": {"atlas": 2, "row": 8, "line": 5, "tier": 2}, "bow_3": {"atlas": 2, "row": 10, "line": 5, "tier": 3}, "bowc_1": {"atlas": 3, "row": 0, "line": 6, "tier": 1}, "bowc_2": {"atlas": 3, "row": 2, "line": 6, "tier": 2}, "bowc_3": {"atlas": 3, "row": 4, "line": 6, "tier": 3}, "strat_1": {"atlas": 3, "row": 6, "line": 7, "tier": 1}, "strat_2": {"atlas": 3, "row": 8, "line": 7, "tier": 2}, "strat_3": {"atlas": 3, "row": 10, "line": 7, "tier": 3}, "supply_1": {"atlas": 4, "row": 0, "line": 8, "tier": 1}, "supply_2": {"atlas": 4, "row": 2, "line": 8, "tier": 2}, "supply_3": {"atlas": 4, "row": 4, "line": 8, "tier": 3}, "siege_1": {"atlas": 4, "row": 6, "line": 9, "tier": 1}, "siege_2": {"atlas": 4, "row": 8, "line": 9, "tier": 2}, "siege_3": {"atlas": 4, "row": 10, "line": 9, "tier": 3}, "martial_1": {"atlas": 5, "row": 0, "line": 10, "tier": 1}, "martial_2": {"atlas": 5, "row": 2, "line": 10, "tier": 2}, "martial_3": {"atlas": 5, "row": 4, "line": 10, "tier": 3}};

  YG.V25 = {
    version: '2.5',
    cols: 18, rows: 14,
    terrain: TERRAIN,
    maps: MAPS,
    mapOrder: Object.keys(MAPS),
    castleField: CASTLE_FIELD,
    castleSiege: CASTLE_SIEGE,
    requestMap: REQUEST_MAP,
    atlases: ATLASES,
    sprites: SPRITES,
    spriteCell: 132,
    anim: { idle: [0, 1], move: [2, 3], attack: [4, 5, 6, 7] },
    // 글자 → 지형 객체
    terr: function (ch) { return TERRAIN[ch] || TERRAIN['p']; },
    walkable: function (ch) { const t = TERRAIN[ch]; return !!t && t.cost.foot < 9; },
    // 전장별 지형 맞춤 육각 칸 목록 (좌표·정규화 비율·인접·이동 가능·지형)
    cells: function (mapId) {
      const m = MAPS[mapId]; if (!m) return null;
      if (m._cells) return m._cells;
      const cols = 18, rows = 14, out = [];
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const ch = m.rows[r][c], t = TERRAIN[ch] || TERRAIN['p'];
        // odd-r 오프셋(pointy-top) 중심의 정규화 비율 좌표
        const nx = (c + 0.5 + 0.5 * (r & 1)) / (cols + 0.5);
        const ny = (0.5 + 0.75 * r) / (0.75 * rows + 0.25);
        out.push({ c: c, r: r, ch: ch, terrain: t.key, name: t.name, def: t.def, cost: t.cost,
          walkable: t.cost.foot < 9, hq: ch === 'A' ? 'ally' : (ch === 'E' ? 'enemy' : null),
          nx: nx, ny: ny, nb: hexNeighbors(c, r, cols, rows) });
      }
      m._cells = out;
      return out;
    },
    cellAt: function (mapId, c, r) { const m = MAPS[mapId]; if (!m || r < 0 || r >= 14 || c < 0 || c >= 18) return null; return YG.V25.cells(mapId)[r * 18 + c]; },
    // 헥스 거리 (odd-r → axial)
    dist: function (ac, ar, bc, br) { const a = axial(ac, ar), b = axial(bc, br); return (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[0] + a[1] - b[0] - b[1])) / 2; },
    neighbors: function (c, r) { return hexNeighbors(c, r, 18, 14); },
    // 맵 선택 규칙
    fieldMapForCastle: function (id) { return CASTLE_FIELD[id] || 'grassland'; },
    siegeMapForCastle: function (id) { return CASTLE_SIEGE[id] || 'outer_wall_siege'; },
    requestMap: function (type) { return REQUEST_MAP[type] || 'grassland'; },
    mapName: function (id) { return MAPS[id] ? MAPS[id].name : id; },
    // 스프라이트 프레임 (병종 계열 id + 단계 1..3, frame 0..7) → 아틀라스 좌표
    sprite: function (lineId, tier, frame) {
      const sp = SPRITES[lineId + '_' + (tier || 1)] || SPRITES['inf_1'];
      const f = ((frame == null ? 0 : frame) % 8);
      const A = ATLASES[sp.atlas];
      return { atlas: sp.atlas, file: A.file, cols: A.cols, rows: A.rows, col: f % 4, row: sp.row + (f >= 4 ? 1 : 0), cell: YG.V25.spriteCell };
    }
  };
  // v2.4 호환 별칭 (기존 코드·세이브·테스트가 YG.V24를 참조해도 새 데이터를 본다)
  YG.V24 = YG.V25;
  function axial(c, r) { return [c - (r - (r & 1)) / 2, r]; }
  function hexNeighbors(c, r, cols, rows) {
    const cand = (r & 1) ? [[c + 1, r], [c - 1, r], [c + 1, r - 1], [c, r - 1], [c + 1, r + 1], [c, r + 1]]
                         : [[c + 1, r], [c - 1, r], [c, r - 1], [c - 1, r - 1], [c, r + 1], [c - 1, r + 1]];
    const out = [];
    for (let i = 0; i < cand.length; i++) { const x = cand[i][0], y = cand[i][1]; if (x >= 0 && y >= 0 && x < cols && y < rows) out.push([x, y]); }
    return out;
  }
})(window);

