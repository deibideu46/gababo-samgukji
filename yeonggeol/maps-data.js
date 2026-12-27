/* ============================================================
   가바보영걸삼국 v2.4 — 전장 30종 · 육각(헥스) 이동 칸 데이터 · 병종 11×3 스프라이트 아틀라스
   · 모든 전투 판정(이동·공격·책략·본진·지형)은 그림이 아니라 이 데이터를 기준으로 한다.
   · 헥스: 9열×7행, odd-r 오프셋(홀수 행이 오른쪽으로 반 칸), 좌표는 (열 c, 행 r).
   · rows: 7줄×9글자. 글자→지형: r=길 p=평지 f=숲 h=고지 b=다리 g=성문 s=계단 d=도하 c=성내 i=내성 v=마을 A=아군 본진 E=적군 본진 ~=깊은 물 m=절벽·바위 w=성벽 x=건물·바위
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
      rows: ["ccpmmmmmm", "ccrrmmmrm", "mmrrmmrrh", "ArrrhmhrE", "phrrrrbbr", "hhrrhmmrh", "hhrrhmmrh"],
      hqA: [0, 3], hqE: [8, 3], atk: [[1, 3], [0, 4], [1, 4], [0, 1], [1, 1], [1, 5], [0, 0], [3, 2], [3, 4], [0, 6]], def: [[7, 3], [7, 2], [6, 4], [7, 4], [8, 4], [6, 2], [8, 2], [7, 5], [7, 6], [6, 3]] },
    pirate_cove: { id:'pirate_cove', name:'해적 수채', cat:'new', idx:1, img:'assets/maps/pirate_cove.webp', desc:'바다에 드리운 모래톱과 해적 요새 — 상륙 지점에서 요새로 이어지는 길',
      rows: ["~~~~mmmmm", "~~~~hcccc", "p~pppprcc", "ArpprrrrE", "pppppppph", "~~~ppprrh", "~~~mmprrh"],
      hqA: [0, 3], hqE: [8, 3], atk: [[0, 2], [1, 3], [0, 4], [1, 4], [2, 2], [2, 3], [2, 4], [3, 2], [3, 3], [3, 4]], def: [[7, 3], [7, 2], [8, 2], [6, 2], [8, 4], [7, 4], [5, 2], [6, 3], [7, 1], [6, 1]] },
    mountain_path: { id:'mountain_path', name:'산길', cat:'new', idx:2, img:'assets/maps/mountain_path.webp', desc:'절벽과 폭포 사이로 굽이치는 산길 — 돌다리 하나가 유일한 지름길',
      rows: ["vvpmm~mhm", "prrrm~hrr", "pprrpbprp", "ArprprprE", "phprrrprp", "prrrp~prp", "mprpm~mpm"],
      hqA: [0, 3], hqE: [8, 3], atk: [[0, 2], [1, 2], [1, 3], [0, 4], [1, 4], [0, 0], [2, 0], [3, 3], [2, 5], [1, 6]], def: [[7, 3], [6, 2], [8, 2], [7, 2], [6, 3], [8, 4], [7, 4], [6, 1], [5, 3], [8, 1]] },
    bamboo_forest: { id:'bamboo_forest', name:'대나무숲', cat:'new', idx:3, img:'assets/maps/bamboo_forest.webp', desc:'대나무숲을 가로지르는 계곡과 다리 — 숲길과 다리 어귀를 지켜라',
      rows: ["fffff~fff", "ffff~ffff", "fppp~ppff", "AppbppppE", "fppp~pppf", "fppp~pppf", "fff~~pfff"],
      hqA: [0, 3], hqE: [8, 3], atk: [[0, 2], [1, 2], [1, 3], [0, 4], [1, 4], [1, 5], [0, 0], [2, 0], [3, 3], [0, 6]], def: [[4, 3], [5, 3], [5, 2], [6, 2], [7, 3], [6, 3], [5, 4], [6, 4], [8, 4], [5, 5]] },
    oasis: { id:'oasis', name:'오아시스', cat:'new', idx:4, img:'assets/maps/oasis.webp', desc:'사막 한가운데 오아시스 마을과 연못 — 마을 어귀와 초원 능선',
      rows: ["pppvvvppp", "ppvvvvp~~", "pppppppp~", "ApppppfpE", "pfpppppfp", "fppphpfpp", "pfphpfpfp"],
      hqA: [0, 3], hqE: [8, 3], atk: [[0, 2], [1, 2], [1, 3], [0, 4], [1, 4], [1, 5], [0, 0], [2, 0], [3, 3], [0, 6]], def: [[7, 3], [6, 3], [7, 2], [6, 2], [8, 4], [7, 4], [5, 3], [6, 4], [5, 1], [6, 1]] },
    snow_fortress: { id:'snow_fortress', name:'설산 요새', cat:'new', idx:5, img:'assets/maps/snow_fortress.webp', desc:'눈 덮인 협곡의 석문 요새 — 성문과 얼음 다리를 사이에 둔 공방',
      rows: ["mmmmppmmm", "m~~mppmhm", "mpggbphmp", "ApppppphE", "ppmpppmhp", "m~~pppmhp", "mmppfpmpm"],
      hqA: [0, 3], hqE: [8, 3], atk: [[1, 2], [1, 3], [0, 4], [1, 4], [2, 2], [2, 3], [3, 2], [3, 3], [3, 4], [2, 6]], def: [[3, 2], [4, 2], [5, 2], [7, 3], [8, 2], [6, 2], [6, 3], [8, 4], [7, 4], [5, 3]] },
    terrace_village: { id:'terrace_village', name:'계단식 논 마을', cat:'new', idx:6, img:'assets/maps/terrace_village.webp', desc:'계단식 논 사이로 난 흙길과 산촌 마을 — 계단과 논두렁을 따라',
      rows: ["pppvvvvpp", "ppvvvvppp", "pppsppvpp", "AppppppsE", "pppppmppp", "ppppppppp", "pppppmppm"],
      hqA: [0, 3], hqE: [8, 3], atk: [[0, 2], [1, 2], [1, 3], [0, 4], [1, 4], [1, 5], [0, 0], [2, 0], [3, 3], [0, 6]], def: [[7, 3], [6, 3], [7, 2], [7, 4], [6, 4], [8, 4], [6, 2], [5, 3], [4, 2], [6, 1]] },
    river_crossing: { id:'river_crossing', name:'강 건너기', cat:'new', idx:7, img:'assets/maps/river_crossing.webp', desc:'굽이치는 강과 돌다리 — 강 건너편 언덕을 차지하라',
      rows: ["fppprppph", "pprrrpfph", "ppppppppp", "Ap~~b~~pE", "pp~~p~~pp", "ppppp~~ph", "fppppppfm"],
      hqA: [0, 3], hqE: [8, 3], atk: [[0, 2], [1, 2], [1, 3], [0, 4], [1, 4], [0, 0], [2, 0], [3, 2], [2, 5], [0, 6]], def: [[7, 3], [7, 2], [8, 2], [8, 4], [7, 4], [5, 2], [6, 2], [4, 4], [6, 1], [5, 1]] },
    gate_siege: { id:'gate_siege', name:'성문 공방전', cat:'new', idx:8, img:'assets/maps/gate_siege.webp', desc:'성벽과 큰 성문 앞 평원 — 성문 앞 광장에서 벌어지는 공방전',
      rows: ["mwwwggwwm", "mwwcccwwm", "mwpppppwm", "ApppppppE", "ppppppppp", "mmpppppwp", "mmmppppwp"],
      hqA: [0, 3], hqE: [8, 3], atk: [[1, 3], [0, 4], [1, 4], [2, 2], [2, 3], [2, 4], [3, 2], [3, 3], [3, 4], [2, 5]], def: [[4, 2], [5, 2], [4, 1], [5, 1], [4, 0], [3, 2], [6, 2], [5, 0], [3, 1], [5, 3]] },
    coastal_canyon: { id:'coastal_canyon', name:'해안 협곡', cat:'new', idx:9, img:'assets/maps/coastal_canyon.webp', desc:'해안 절벽 협곡과 계곡물 — 다리 하나로 이어진 두 벼랑',
      rows: ["mmmmm~mm~", "mpppm~mp~", "ppppp~ppm", "AppppbppE", "ppppm~mpp", "m~~~~~ppm", "m~~~~mpmm"],
      hqA: [0, 3], hqE: [8, 3], atk: [[0, 2], [1, 2], [1, 3], [0, 4], [1, 4], [1, 1], [2, 2], [2, 3], [2, 4], [3, 3]], def: [[6, 3], [6, 2], [7, 3], [7, 2], [7, 4], [6, 5], [7, 5], [8, 4], [6, 6], [7, 1]] },
    river_valley: { id:'river_valley', name:'강 계곡', cat:'field', idx:10, img:'assets/maps/river_valley.webp', desc:'꽃피는 계곡과 굽이치는 강 — 다리 어귀를 두고 겨루는 야전',
      rows: ["pppppm~~p", "pfpppm~~p", "ppppp~~pp", "AppppbppE", "pfp~~~pfp", "ppp~~~ppp", "pppp~~ppp"],
      hqA: [0, 3], hqE: [8, 3], atk: [[0, 2], [1, 2], [1, 3], [0, 4], [1, 4], [1, 5], [0, 0], [2, 0], [3, 3], [0, 6]], def: [[6, 3], [7, 3], [7, 2], [8, 2], [6, 4], [7, 4], [8, 4], [6, 5], [7, 5], [5, 3]] },
    forest_highland: { id:'forest_highland', name:'산림 고지', cat:'field', idx:11, img:'assets/maps/forest_highland.webp', desc:'가을 숲으로 둘러싸인 높은 터 — 고지를 차지하는 쪽이 유리하다',
      rows: ["mfffffffm", "fffpppppf", "fpppphppf", "AppfppppE", "fppphhppf", "ffpppppff", "mffpppffm"],
      hqA: [0, 3], hqE: [8, 3], atk: [[0, 2], [1, 2], [1, 3], [0, 4], [1, 4], [0, 1], [2, 0], [3, 3], [2, 5], [1, 6]], def: [[7, 3], [5, 2], [6, 2], [7, 2], [6, 3], [7, 4], [6, 4], [4, 4], [5, 4], [6, 1]] },
    grassland: { id:'grassland', name:'초원', cat:'field', idx:12, img:'assets/maps/grassland.webp', desc:'드넓은 초원과 개울 — 성긴 바위와 고지가 엄폐물',
      rows: ["ppppppmmm", "ppppphppm", "pppppppph", "ApppppppE", "ppphp~~pp", "pppppp~pp", "hhppppphh"],
      hqA: [0, 3], hqE: [8, 3], atk: [[0, 2], [1, 2], [1, 3], [0, 4], [1, 4], [1, 5], [0, 0], [2, 0], [3, 3], [0, 6]], def: [[7, 3], [7, 2], [7, 4], [6, 3], [6, 2], [8, 2], [8, 4], [7, 5], [7, 6], [7, 1]] },
    marsh: { id:'marsh', name:'습지', cat:'field', idx:13, img:'assets/maps/marsh.webp', desc:'물길과 풀섶이 얽힌 습지 — 마른 두덩과 나무다리만이 길이다',
      rows: ["~p~p~p~p~", "pp~pp~pp~", "p~pp~pp~p", "ApppbpppE", "p~pp~pp~p", "pp~ppp~pp", "~p~pp~p~~"],
      hqA: [0, 3], hqE: [8, 3], atk: [[0, 2], [1, 3], [0, 4], [0, 1], [1, 1], [2, 2], [2, 3], [0, 5], [3, 3], [1, 6]], def: [[8, 2], [7, 3], [8, 4], [7, 1], [6, 3], [7, 5], [8, 5], [7, 0], [6, 1], [6, 2]] },
    mountain_canyon: { id:'mountain_canyon', name:'산악 협곡', cat:'field', idx:14, img:'assets/maps/mountain_canyon.webp', desc:'단풍 산협과 계곡물 — 협곡 다리 하나가 병목',
      rows: ["mmmmpmmmm", "mfpppmfpm", "mppp~pppm", "ApppbpppE", "mpp~~ppfm", "mfppppffm", "mmpppffmm"],
      hqA: [0, 3], hqE: [8, 3], atk: [[1, 2], [1, 3], [1, 4], [1, 1], [2, 2], [2, 3], [2, 4], [2, 1], [3, 3], [2, 6]], def: [[7, 3], [7, 4], [7, 5], [7, 1], [7, 2], [6, 3], [6, 1], [6, 5], [6, 2], [5, 3]] },
    tea_field: { id:'tea_field', name:'차밭', cat:'field', idx:15, img:'assets/maps/tea_field.webp', desc:'초록 차밭 계단과 개울 — 다리와 논두렁 길',
      rows: ["mppmppffm", "fppppfpfm", "p~~pppppm", "Ap~bppppE", "ppp~~~ppp", "ppppp~ppp", "fpppp~pfm"],
      hqA: [0, 3], hqE: [8, 3], atk: [[0, 2], [1, 3], [0, 4], [1, 4], [0, 1], [1, 1], [1, 5], [2, 0], [3, 3], [0, 6]], def: [[7, 3], [8, 4], [7, 1], [7, 2], [6, 3], [7, 4], [7, 5], [8, 5], [7, 0], [7, 6]] },
    stone_forest: { id:'stone_forest', name:'석림', cat:'field', idx:16, img:'assets/maps/stone_forest.webp', desc:'돌기둥 숲 사이로 난 좁은 길 — 바위 사이 길목을 막아라',
      rows: ["mmmmmmmpm", "mppfpmppm", "mpmpppmpp", "AppmpmppE", "ppmpppppp", "mppm~~ppm", "mmpp~~pmm"],
      hqA: [0, 3], hqE: [8, 3], atk: [[1, 2], [1, 3], [0, 4], [1, 4], [1, 1], [2, 3], [1, 5], [2, 1], [3, 2], [2, 6]], def: [[8, 2], [7, 3], [8, 4], [7, 1], [7, 2], [6, 3], [7, 4], [7, 5], [7, 0], [6, 1]] },
    coast: { id:'coast', name:'해안', cat:'field', idx:17, img:'assets/maps/coast.webp', desc:'모래사장과 바다 — 물가 모래톱을 따라 이어지는 해안 야전',
      rows: ["mpppm~~m~", "pppppm~m~", "pppppp~~~", "ApppppppE", "pppppp~p~", "mmpppp~p~", "~~mpp~~~~"],
      hqA: [0, 3], hqE: [8, 3], atk: [[0, 2], [1, 2], [1, 3], [0, 4], [1, 4], [0, 1], [1, 1], [2, 0], [3, 3], [2, 5]], def: [[7, 3], [6, 3], [7, 4], [7, 5], [5, 3], [5, 2], [4, 3], [5, 4], [5, 5], [4, 1]] },
    plateau: { id:'plateau', name:'고원', cat:'field', idx:18, img:'assets/maps/plateau.webp', desc:'구름 아래 너른 고원 — 벼랑과 개울이 가장자리를 막는다',
      rows: ["mmmpppmmm", "mpppppppm", "mpppppppp", "ApppppppE", "mppppp~pp", "mmpppp~~p", "mmmpppm~p"],
      hqA: [0, 3], hqE: [8, 3], atk: [[1, 2], [1, 3], [1, 4], [1, 1], [2, 2], [2, 3], [2, 4], [2, 1], [3, 3], [2, 5]], def: [[8, 2], [7, 3], [8, 4], [7, 1], [7, 2], [6, 3], [7, 4], [8, 5], [6, 1], [6, 2]] },
    farmland: { id:'farmland', name:'농경지', cat:'field', idx:19, img:'assets/maps/farmland.webp', desc:'황금빛 논밭과 농가 — 도랑 다리와 여울을 건너야 한다',
      rows: ["ppppppppp", "pppppvvpp", "pppppppmp", "ApppppppE", "pp~~b~~dp", "ppppppppp", "ppppppppp"],
      hqA: [0, 3], hqE: [8, 3], atk: [[0, 2], [1, 2], [1, 3], [0, 4], [1, 4], [1, 5], [0, 0], [2, 0], [3, 3], [0, 6]], def: [[8, 2], [7, 3], [8, 4], [7, 1], [8, 1], [6, 3], [7, 4], [7, 5], [8, 5], [7, 0]] },
    moat_gate: { id:'moat_gate', name:'해자 성문', cat:'siege', idx:20, img:'assets/maps/moat_gate.webp', desc:'해자를 두른 성문 — 돌다리와 성문 안뜰을 지켜라',
      rows: ["mmwwccwwm", "mwwwggwwm", "p~~~bb~~~", "ApppppppE", "ppppp~~pp", "ppp~~~ppp", "ppppppppm"],
      hqA: [0, 3], hqE: [8, 3], atk: [[0, 2], [1, 3], [0, 4], [1, 4], [2, 3], [2, 4], [0, 5], [1, 5], [3, 3], [0, 6]], def: [[4, 2], [5, 2], [4, 1], [5, 1], [4, 0], [5, 0], [3, 3], [6, 3], [5, 3], [4, 3]] },
    palace_market: { id:'palace_market', name:'성안 궁전과 시장', cat:'siege', idx:21, img:'assets/maps/palace_market.webp', desc:'성안 궁전과 시장 거리 — 넓은 돌광장과 연못',
      rows: ["wcccccccw", "ccvvvciic", "cvvvvciic", "AcvvvvvvE", "cccc~~vvc", "cccc~~ccc", "wcccccccw"],
      hqA: [0, 3], hqE: [8, 3], atk: [[0, 2], [1, 2], [1, 3], [0, 4], [1, 4], [0, 1], [2, 0], [3, 3], [2, 5], [1, 6]], def: [[7, 3], [6, 3], [5, 3], [4, 3], [7, 2], [6, 2], [7, 4], [6, 4], [8, 2], [8, 4]] },
    mountain_fortress: { id:'mountain_fortress', name:'산성', cat:'siege', idx:22, img:'assets/maps/mountain_fortress.webp', desc:'산허리를 감은 산성 — 돌계단과 성문을 넘어야 한다',
      rows: ["mppmccmmm", "prpppppmm", "ppmggsppm", "ApppppppE", "mpmppppmm", "mpppphppm", "mmpppppmm"],
      hqA: [0, 3], hqE: [8, 3], atk: [[0, 2], [1, 2], [1, 3], [1, 4], [0, 1], [1, 1], [2, 3], [1, 5], [2, 0], [3, 3]], def: [[3, 2], [4, 2], [5, 2], [3, 1], [4, 1], [5, 1], [6, 2], [7, 2], [6, 1], [7, 3]] },
    inner_port: { id:'inner_port', name:'성안 항구', cat:'siege', idx:23, img:'assets/maps/inner_port.webp', desc:'성안 항구와 운하 — 부두와 돌계단이 이어진다',
      rows: ["ccvvcccc~", "ccccccccc", "v~~ccccsc", "Ac~cccccE", "v~~cccccc", "c~~ccvccc", "vvccccccc"],
      hqA: [0, 3], hqE: [8, 3], atk: [[0, 2], [1, 3], [0, 4], [0, 1], [1, 1], [0, 0], [2, 0], [3, 3], [0, 6], [2, 6]], def: [[7, 3], [7, 2], [6, 3], [8, 2], [7, 4], [6, 4], [8, 4], [6, 2], [5, 3], [5, 2]] },
    lake_keep: { id:'lake_keep', name:'호숫가 성채', cat:'siege', idx:24, img:'assets/maps/lake_keep.webp', desc:'호숫가 성채 — 성문과 성채 안뜰, 호수는 막힌 길',
      rows: ["~~ccccccc", "~~~cciicc", "~~ccggccc", "A~ccccccE", "ppccccccc", "ppccccccc", "~pccccccc"],
      hqA: [0, 3], hqE: [8, 3], atk: [[0, 4], [1, 4], [2, 2], [2, 3], [2, 4], [0, 5], [1, 5], [2, 0], [3, 2], [2, 6]], def: [[4, 2], [5, 2], [4, 1], [5, 1], [3, 2], [6, 2], [4, 3], [5, 3], [6, 3], [7, 3]] },
    inner_barracks: { id:'inner_barracks', name:'성안 병영', cat:'siege', idx:25, img:'assets/maps/inner_barracks.webp', desc:'성안 병영 — 사열장과 병영 마당, 남쪽엔 물길',
      rows: ["wccwccwcw", "ccccccccc", "cccpppccc", "AccppppcE", "cccpppccc", "cc~~~~~cc", "ccccccccw"],
      hqA: [0, 3], hqE: [8, 3], atk: [[0, 2], [1, 2], [1, 3], [0, 4], [1, 4], [0, 1], [1, 5], [2, 0], [3, 3], [0, 6]], def: [[4, 3], [5, 3], [3, 3], [6, 3], [4, 2], [5, 2], [4, 4], [5, 4], [6, 2], [6, 4]] },
    outer_wall_siege: { id:'outer_wall_siege', name:'외성 공방전', cat:'siege', idx:26, img:'assets/maps/outer_wall_siege.webp', desc:'외성 공방전 — 외성벽과 성문, 그 안 도시',
      rows: ["ccccccccc", "wwwwggwww", "ppppppppp", "ApppppppE", "ppppmpppp", "ppppppppm", "mppppppmm"],
      hqA: [0, 3], hqE: [8, 3], atk: [[0, 2], [1, 2], [1, 3], [0, 4], [1, 4], [0, 0], [2, 0], [3, 3], [2, 5], [1, 6]], def: [[4, 2], [5, 2], [4, 1], [5, 1], [4, 0], [5, 0], [3, 2], [6, 2], [4, 3], [5, 3]] },
    inner_garden: { id:'inner_garden', name:'성안 정원', cat:'siege', idx:27, img:'assets/maps/inner_garden.webp', desc:'성안 정원 — 연못과 붉은 다리, 궁궐 뜰',
      rows: ["wcccccccw", "ccccccccc", "ccccbbccc", "Acc~~cccE", "ccc~~cccc", "ccccccccc", "wcccccccw"],
      hqA: [0, 3], hqE: [8, 3], atk: [[0, 2], [1, 2], [1, 3], [0, 4], [1, 4], [0, 1], [2, 0], [3, 2], [2, 5], [1, 6]], def: [[5, 2], [4, 2], [5, 3], [6, 3], [7, 3], [6, 2], [5, 4], [6, 4], [7, 2], [7, 4]] },
    coastal_keep: { id:'coastal_keep', name:'해안 성채', cat:'siege', idx:28, img:'assets/maps/coastal_keep.webp', desc:'해안 절벽 위 성채 — 성문과 안뜰, 아래는 바다',
      rows: ["mmccccccc", "mcwwgcccc", "mcccccccc", "ApccccccE", "pppcccccc", "~~pppcccc", "~~~pppccc"],
      hqA: [0, 3], hqE: [8, 3], atk: [[1, 2], [1, 3], [0, 4], [1, 4], [1, 1], [2, 2], [2, 3], [2, 4], [2, 0], [3, 3]], def: [[4, 3], [3, 3], [4, 2], [4, 1], [5, 1], [5, 2], [4, 0], [5, 0], [3, 2], [6, 3]] },
    citadel: { id:'citadel', name:'내성', cat:'siege', idx:29, img:'assets/maps/citadel.webp', desc:'겹겹의 내성 — 사방 성벽과 두 성문, 안쪽 내성 뜰',
      rows: ["wwwwccwww", "wcccggccw", "wciiiiicw", "AciiiiicE", "wciiiiicw", "wcccggccw", "wwwwwwwww"],
      hqA: [0, 3], hqE: [8, 3], atk: [[1, 2], [1, 3], [1, 4], [1, 1], [2, 2], [2, 3], [2, 4], [1, 5], [2, 1], [3, 3]], def: [[4, 2], [5, 2], [4, 1], [5, 1], [4, 3], [5, 3], [3, 3], [6, 3], [4, 4], [5, 4]] },
  };
  const CASTLE_FIELD = {"beiping": "mountain_canyon", "yangping": "snow_fortress", "daixian": "gate_siege", "jinyang": "plateau", "nanpi": "tea_field", "up": "grassland", "pingyuan": "farmland", "beihai": "coast", "fuyang": "river_valley", "jinliu": "farmland", "luoyang": "stone_forest", "xuchang": "farmland", "wancheng": "forest_highland", "xuzhou": "terrace_village", "xiabi": "river_crossing", "xiaopei": "farmland", "shouchun": "marsh", "hefei": "marsh", "lujiang": "river_valley", "jianye": "river_crossing", "wujun": "tea_field", "kuaiji": "bamboo_forest", "xiangyang": "river_valley", "xinye": "forest_highland", "jiangxia": "marsh", "jiangling": "bamboo_forest", "shishang": "coast", "yuzhang": "bamboo_forest", "changsha": "tea_field", "wuling": "mountain_canyon", "lingling": "forest_highland", "guiyang": "terrace_village", "changan": "stone_forest", "anding": "plateau", "tianshui": "oasis", "xiliang": "oasis", "hanzhong": "mountain_path", "chengdu": "terrace_village", "yongan": "stone_forest", "jiangzhou": "river_crossing", "jianning": "bamboo_forest", "nanhai": "coastal_canyon"};
  const CASTLE_SIEGE = {"beiping": "mountain_fortress", "yangping": "mountain_fortress", "daixian": "mountain_fortress", "jinyang": "moat_gate", "nanpi": "inner_barracks", "up": "palace_market", "pingyuan": "outer_wall_siege", "beihai": "coastal_keep", "fuyang": "inner_barracks", "jinliu": "outer_wall_siege", "luoyang": "palace_market", "xuchang": "citadel", "wancheng": "moat_gate", "xuzhou": "outer_wall_siege", "xiabi": "inner_port", "xiaopei": "moat_gate", "shouchun": "inner_barracks", "hefei": "outer_wall_siege", "lujiang": "inner_port", "jianye": "inner_port", "wujun": "coastal_keep", "kuaiji": "coastal_keep", "xiangyang": "moat_gate", "xinye": "moat_gate", "jiangxia": "lake_keep", "jiangling": "lake_keep", "shishang": "inner_port", "yuzhang": "lake_keep", "changsha": "lake_keep", "wuling": "mountain_fortress", "lingling": "mountain_fortress", "guiyang": "mountain_fortress", "changan": "citadel", "anding": "mountain_fortress", "tianshui": "mountain_fortress", "xiliang": "mountain_fortress", "hanzhong": "mountain_fortress", "chengdu": "inner_garden", "yongan": "mountain_fortress", "jiangzhou": "mountain_fortress", "jianning": "mountain_fortress", "nanhai": "coastal_keep"};
  const REQUEST_MAP = {"bandit": "bandit_camp", "pirate": "pirate_cove", "tribal": "grassland"};
  const ATLASES = [{"file": "assets/units/unit-atlas-1.webp", "cols": 4, "rows": 12, "classes": ["inf_1", "inf_2", "inf_3", "spear_1", "spear_2", "spear_3"]}, {"file": "assets/units/unit-atlas-2.webp", "cols": 4, "rows": 12, "classes": ["shield_1", "shield_2", "shield_3", "cav_1", "cav_2", "cav_3"]}, {"file": "assets/units/unit-atlas-3.webp", "cols": 4, "rows": 12, "classes": ["cav2_1", "cav2_2", "cav2_3", "bow_1", "bow_2", "bow_3"]}, {"file": "assets/units/unit-atlas-4.webp", "cols": 4, "rows": 12, "classes": ["bowc_1", "bowc_2", "bowc_3", "strat_1", "strat_2", "strat_3"]}, {"file": "assets/units/unit-atlas-5.webp", "cols": 4, "rows": 12, "classes": ["supply_1", "supply_2", "supply_3", "siege_1", "siege_2", "siege_3"]}, {"file": "assets/units/unit-atlas-6.webp", "cols": 4, "rows": 6, "classes": ["martial_1", "martial_2", "martial_3"]}];
  const SPRITES = {"inf_1": {"atlas": 0, "row": 0, "line": 0, "tier": 1}, "inf_2": {"atlas": 0, "row": 2, "line": 0, "tier": 2}, "inf_3": {"atlas": 0, "row": 4, "line": 0, "tier": 3}, "spear_1": {"atlas": 0, "row": 6, "line": 1, "tier": 1}, "spear_2": {"atlas": 0, "row": 8, "line": 1, "tier": 2}, "spear_3": {"atlas": 0, "row": 10, "line": 1, "tier": 3}, "shield_1": {"atlas": 1, "row": 0, "line": 2, "tier": 1}, "shield_2": {"atlas": 1, "row": 2, "line": 2, "tier": 2}, "shield_3": {"atlas": 1, "row": 4, "line": 2, "tier": 3}, "cav_1": {"atlas": 1, "row": 6, "line": 3, "tier": 1}, "cav_2": {"atlas": 1, "row": 8, "line": 3, "tier": 2}, "cav_3": {"atlas": 1, "row": 10, "line": 3, "tier": 3}, "cav2_1": {"atlas": 2, "row": 0, "line": 4, "tier": 1}, "cav2_2": {"atlas": 2, "row": 2, "line": 4, "tier": 2}, "cav2_3": {"atlas": 2, "row": 4, "line": 4, "tier": 3}, "bow_1": {"atlas": 2, "row": 6, "line": 5, "tier": 1}, "bow_2": {"atlas": 2, "row": 8, "line": 5, "tier": 2}, "bow_3": {"atlas": 2, "row": 10, "line": 5, "tier": 3}, "bowc_1": {"atlas": 3, "row": 0, "line": 6, "tier": 1}, "bowc_2": {"atlas": 3, "row": 2, "line": 6, "tier": 2}, "bowc_3": {"atlas": 3, "row": 4, "line": 6, "tier": 3}, "strat_1": {"atlas": 3, "row": 6, "line": 7, "tier": 1}, "strat_2": {"atlas": 3, "row": 8, "line": 7, "tier": 2}, "strat_3": {"atlas": 3, "row": 10, "line": 7, "tier": 3}, "supply_1": {"atlas": 4, "row": 0, "line": 8, "tier": 1}, "supply_2": {"atlas": 4, "row": 2, "line": 8, "tier": 2}, "supply_3": {"atlas": 4, "row": 4, "line": 8, "tier": 3}, "siege_1": {"atlas": 4, "row": 6, "line": 9, "tier": 1}, "siege_2": {"atlas": 4, "row": 8, "line": 9, "tier": 2}, "siege_3": {"atlas": 4, "row": 10, "line": 9, "tier": 3}, "martial_1": {"atlas": 5, "row": 0, "line": 10, "tier": 1}, "martial_2": {"atlas": 5, "row": 2, "line": 10, "tier": 2}, "martial_3": {"atlas": 5, "row": 4, "line": 10, "tier": 3}};

  YG.V24 = {
    version: '2.4',
    cols: 9, rows: 7,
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
      const cols = 9, rows = 7, out = [];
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
    cellAt: function (mapId, c, r) { const m = MAPS[mapId]; if (!m || r < 0 || r >= 7 || c < 0 || c >= 9) return null; return YG.V24.cells(mapId)[r * 9 + c]; },
    // 헥스 거리 (odd-r → axial)
    dist: function (ac, ar, bc, br) { const a = axial(ac, ar), b = axial(bc, br); return (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[0] + a[1] - b[0] - b[1])) / 2; },
    neighbors: function (c, r) { return hexNeighbors(c, r, 9, 7); },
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
      return { atlas: sp.atlas, file: A.file, cols: A.cols, rows: A.rows, col: f % 4, row: sp.row + (f >= 4 ? 1 : 0), cell: YG.V24.spriteCell };
    }
  };
  function axial(c, r) { return [c - (r - (r & 1)) / 2, r]; }
  function hexNeighbors(c, r, cols, rows) {
    const cand = (r & 1) ? [[c + 1, r], [c - 1, r], [c + 1, r - 1], [c, r - 1], [c + 1, r + 1], [c, r + 1]]
                         : [[c + 1, r], [c - 1, r], [c, r - 1], [c - 1, r - 1], [c, r + 1], [c - 1, r + 1]];
    const out = [];
    for (let i = 0; i < cand.length; i++) { const x = cand[i][0], y = cand[i][1]; if (x >= 0 && y >= 0 && x < cols && y < rows) out.push([x, y]); }
    return out;
  }
})(window);
