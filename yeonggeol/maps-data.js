/* ============================================================
   가바보영걸삼국 v2.6 — 전장 30종 · 21×12 플랫탑(flat-top) 육각(헥스) 이동 칸 데이터 · 병종 11×3 스프라이트 아틀라스
   · 모든 전투 판정(이동·공격·책략·본진·지형)은 그림이 아니라 이 데이터를 기준으로 한다.
   · 헥스: 21열×12행, odd-q 오프셋(홀수 열이 아래로 반 칸) 플랫탑 — 위아래가 평평한 가로형 육각, 좌표는 (열 c, 행 r).
   · rows: 12줄×21글자. 글자→지형: r=길 p=평지 f=숲 h=고지 b=다리 g=성문 s=계단 d=도하 c=성내 i=내성 v=마을 A=아군 본진 E=적군 본진 ~=깊은 물 m=절벽·바위 w=성벽 x=건물·바위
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
      rows: ["ccccpppmmmmmmmmmmmmmm", "ccccppmrmrmmmmmmmrmmm", "cccccrrrrrmmmmmmmrrmm", "cmcmcrrrrmmmmmmrrrrhm", "mmmmrrrrrmmmmrrrrrhhp", "mpprrrrrrrhhmmmhhrrpE", "Apprrrrrrrhhmmhbhrrpp", "pphhrrrrrrrrrbbbbbrrr", "phhhrhrrrrrhrmbmbrrrh", "phhhhrrrrrhhhmmmmrrhh", "hhhhhrrrrhhmmmmmrrrhh", "hhhhrrrrrhhmmmmrrrhhh"],
      hqA: [0, 6], hqE: [20, 5], atk: [[1, 5], [2, 7], [0, 8], [0, 3], [2, 3], [4, 6], [0, 1], [5, 3], [5, 8], [0, 11]], def: [[15, 6], [13, 4], [12, 8], [14, 8], [16, 8], [11, 5], [16, 4], [16, 10], [15, 11], [12, 7]] },
    pirate_cove: { id:'pirate_cove', name:'해적 수채', cat:'new', idx:1, img:'assets/maps/pirate_cove.webp', desc:'바다에 드리운 모래톱과 해적 요새 — 상륙 지점에서 요새로 이어지는 길',
      rows: ["~~~m~m~~~~~wwxxxxx~~~", "mmm~~~~~~~wwxcEcccxxw", "mmm~~~~p~~wwccccccxxw", "~~~~~pffppw~wgwwwwxxx", "~~~~~pfppr~~b~~~~~x~~", "~~~b~bppprrrrppppp~~~", "xxx~bbbbpprrrppb~p~~~", "xxxx~~~~pfrprpp~bbbb~", "xxx~~~~~~ppprp~~~~bb~", "x~~~~~~~~~~~p~~p~p~p~", "~~~~~~~~~Appbrpppppxp", "~~~~~~~~~ppprrppp~~xx"],
      hqA: [9, 10], hqE: [14, 1], atk: [[10, 10], [11, 10], [13, 10], [14, 10], [10, 11], [12, 11], [14, 11], [12, 9], [11, 8], [12, 8]], def: [[14, 2], [15, 1], [13, 1], [15, 2], [13, 2], [16, 1], [16, 2], [12, 2], [17, 1], [17, 2]] },
    mountain_path: { id:'mountain_path', name:'산길', cat:'new', idx:2, img:'assets/maps/mountain_path.webp', desc:'절벽과 폭포 사이로 굽이치는 산길 — 돌다리 하나가 유일한 지름길',
      rows: ["vvvvpppmmmm~~mmmhhmmm", "vpvrppmrmrmm~~mhhrmmr", "vpprrrrrrrmmm~~hhrrrr", "pppprrrrrpmb~bhprrrpr", "pppprrrrrppbbpprrrppp", "ApprrrpprrppbrrpprrpE", "ppprrpprrrpprrppprrpp", "pphhppprrrrrrppprrppp", "pphrprrrrrrpr~pprrppp", "pmpprrrrrrppp~~pprrpp", "mmpprrrppmp~~~pmpprmp", "mmpprrpppmm~~mmpppmmm"],
      hqA: [0, 5], hqE: [20, 5], atk: [[0, 4], [1, 6], [3, 4], [3, 6], [2, 2], [0, 9], [0, 0], [5, 2], [5, 6], [3, 8]], def: [[15, 6], [12, 5], [16, 4], [14, 5], [13, 6], [16, 8], [14, 8], [13, 3], [11, 6], [17, 3]] },
    bamboo_forest: { id:'bamboo_forest', name:'대나무숲', cat:'new', idx:3, img:'assets/maps/bamboo_forest.webp', desc:'대나무숲을 가로지르는 계곡과 다리 — 숲길과 다리 어귀를 지켜라',
      rows: ["ffffffffff~~~ffffffpf", "fffffffpfff~~ffffpppf", "ffffppprfr~~~ffpppfff", "fffpppprrrf~~ffppffff", "ffpppprrrr~~~ppppffff", "Apppppprrr~~~pppppppE", "ppppppprrrr~~pppppppp", "fpppppprrbbbbbppppppf", "pfppppppr~~~bpppppppf", "ffffppppp~~~~ppppppff", "ffffpfp~~~~~~ppfffpff", "ffffff~~~~~~pppffffff"],
      hqA: [0, 5], hqE: [20, 5], atk: [[0, 4], [1, 6], [3, 4], [3, 6], [2, 2], [0, 9], [0, 0], [5, 2], [5, 6], [3, 8]], def: [[8, 7], [10, 7], [9, 4], [13, 4], [15, 6], [13, 6], [9, 7], [12, 8], [16, 8], [12, 11]] },
    oasis: { id:'oasis', name:'오아시스', cat:'new', idx:4, img:'assets/maps/oasis.webp', desc:'사막 한가운데 오아시스 마을과 연못 — 마을 어귀와 초원 능선',
      rows: ["pppppppvvvvvvpppppppp", "ppppppvvvvvvvvppp~pp~", "pppppvvvvvvvvvvpp~~~~", "ppppppvpppvpvppppp~~~", "pppppppppppppppppp~~p", "AppppppppppppppffpppE", "ppppppppppppppfpfpppp", "ppffppppppppppppffppp", "pffpppppppphpppffpppp", "ppffpppppphhhppffpppp", "ppffppphhphfpffpffppp", "ppffpphhhppffppfffppp"],
      hqA: [0, 5], hqE: [20, 5], atk: [[0, 4], [1, 5], [2, 4], [0, 7], [0, 2], [3, 6], [2, 2], [0, 0], [5, 3], [1, 9]], def: [[15, 6], [13, 6], [14, 5], [12, 5], [16, 8], [14, 8], [11, 6], [12, 8], [11, 3], [13, 3]] },
    snow_fortress: { id:'snow_fortress', name:'설산 요새', cat:'new', idx:5, img:'assets/maps/snow_fortress.webp', desc:'눈 덮인 협곡의 석문 요새 — 성문과 얼음 다리를 사이에 둔 공방',
      rows: ["mmmmmmmmmppppmmmmmmmm", "mmm~mmm~pmppppmmmhmmm", "mmm~~~~mmmpppppmmhhmm", "mmmp~g~ggbppppmhmmhpm", "mmppgggggbbpphhmmmppp", "mpppgpppppppppppphhpE", "Appppppppppppppmphhpp", "ppppmmmppppppmmmhhppp", "pmp~m~p~ppppppmmhhppp", "pmmm~~~ppppppppmmhhpp", "mmmm~p~ppfppppmmpphmp", "mmmmpppppffppmmpppmmm"],
      hqA: [0, 6], hqE: [20, 5], atk: [[1, 5], [1, 6], [0, 7], [2, 5], [3, 5], [3, 7], [0, 9], [3, 3], [5, 3], [5, 5]], def: [[6, 5], [8, 5], [10, 5], [16, 7], [15, 3], [12, 5], [13, 6], [16, 8], [13, 8], [11, 6]] },
    terrace_village: { id:'terrace_village', name:'계단식 논 마을', cat:'new', idx:6, img:'assets/maps/terrace_village.webp', desc:'계단식 논 사이로 난 흙길과 산촌 마을 — 계단과 논두렁을 따라',
      rows: ["pppppppvvvvvvvvvppppp", "ppppppvvvvvvvvvpppppp", "pppppvvvvvvvvvvpppppp", "ppppppvsspvpvppvppppp", "ppppppsssppppvvpppppp", "AppppppppppppppppsspE", "pppppppppppppppppsspp", "pppppppppppmmpppppppp", "ppppppppppppmpppppppp", "ppppppppppppppppppppp", "pppppppppppmpmpppppmp", "pppppppppppmmpppppmmm"],
      hqA: [0, 5], hqE: [20, 5], atk: [[0, 4], [1, 5], [2, 4], [0, 7], [0, 2], [3, 6], [2, 2], [0, 0], [5, 3], [1, 9]], def: [[15, 6], [13, 6], [14, 5], [14, 8], [11, 8], [16, 8], [12, 5], [11, 6], [8, 5], [13, 3]] },
    river_crossing: { id:'river_crossing', name:'강 건너기', cat:'new', idx:7, img:'assets/maps/river_crossing.webp', desc:'굽이치는 강과 돌다리 — 강 건너편 언덕을 차지하라',
      rows: ["ffppppppprr~~ppppphhh", "fpppppprr~rp~ppfpphhh", "fpppprrrrr~~ppffppphh", "ppppppr~bb~p~pfppppph", "ppp~~pbbbb~~ppppppppp", "A~~~~~~~~bbpppppppppE", "~~~~~~~ddddpp~~~~~~~~", "~~~~~~~dddddpp~~~~~~~", "~p~p~p~pdpdppp~~~~~~~", "pppppppppppppp~p~~~~~", "pppppppppppppppp~~~~~", "pppppppppppppppp~~~~~"],
      hqA: [0, 5], hqE: [20, 5], atk: [[0, 4], [1, 4], [2, 4], [0, 2], [2, 2], [0, 0], [5, 2], [5, 4], [3, 8], [1, 9]], def: [[15, 5], [14, 5], [16, 4], [10, 5], [12, 5], [8, 8], [13, 3], [11, 3], [16, 5], [17, 5]] },
    gate_siege: { id:'gate_siege', name:'성문 공방전', cat:'new', idx:8, img:'assets/maps/gate_siege.webp', desc:'성벽과 큰 성문 앞 평원 — 성문 앞 광장에서 벌어지는 공방전',
      rows: ["mmwwwwwwwggggwwwwwmmm", "mmwwwwwwgcgcgcwwwwmmm", "mmmwwwwccccccccwwwwmm", "mmmwwpwpppcpcpwpwwwmm", "mmwwpppppppppppwwwmmp", "mpppppppppppppppppppE", "Apppppppppppppppppppp", "ppppppppppppppppppppp", "pmpmpmpppppppppppwppp", "pmmmmppppppppppppwwpp", "mmmmmmppppppppppwwwpp", "mmmmmmpppppppppwwwppp"],
      hqA: [0, 6], hqE: [20, 5], atk: [[1, 5], [1, 6], [0, 7], [2, 5], [2, 7], [3, 5], [0, 9], [4, 8], [5, 3], [5, 5]], def: [[10, 5], [9, 3], [11, 3], [8, 1], [12, 5], [10, 1], [11, 6], [20, 4], [19, 5], [20, 6]] },
    coastal_canyon: { id:'coastal_canyon', name:'해안 협곡', cat:'new', idx:9, img:'assets/maps/coastal_canyon.webp', desc:'해안 절벽 협곡과 계곡물 — 다리 하나로 이어진 두 벼랑',
      rows: ["mmmmmmmmmmm~~mmmmm~~~", "mmmpmmmpmpmm~~mmmp~~~", "mmmpppppppmmm~~mmpp~~", "mpmpppppppm~~~mppppm~", "ppppppppppp~~pppppmmp", "Appppppppppp~bbpppppE", "ppppppppppppbbpmppppp", "pppppppppmm~~mmmppppp", "pmp~p~p~m~m~~~mpppppm", "pmm~~~~~~~~~~~~ppppmm", "mmm~~~~~~~~m~mppmmpmm", "mm~~~~~~~~~mmppmmmmmm"],
      hqA: [0, 5], hqE: [20, 5], atk: [[0, 4], [1, 6], [3, 4], [3, 6], [3, 2], [2, 8], [0, 9], [5, 2], [5, 4], [5, 7]], def: [[13, 6], [13, 4], [16, 7], [14, 5], [15, 8], [14, 10], [15, 10], [16, 8], [13, 11], [15, 3]] },
    river_valley: { id:'river_valley', name:'강 계곡', cat:'field', idx:10, img:'assets/maps/river_valley.webp', desc:'꽃피는 계곡과 굽이치는 강 — 다리 어귀를 두고 겨루는 야전',
      rows: ["pppppppppppmm~~~~~ppp", "pppfppppppppmm~~~~ppp", "pppffppppppppmm~~~~pp", "ppppfpppppp~m~~~pp~pp", "ppppppppppp~~~~pppppp", "Appppppppppp~bbpppppE", "ppppppppppppbbppppppp", "ppffppp~~~~~~pppffppp", "ppfppp~p~~~~~~ppfpppp", "ppppppp~~~~~~~~pppppp", "ppppppppp~~~~~ppppppp", "ppppppppp~~~~pppppppp"],
      hqA: [0, 5], hqE: [20, 5], atk: [[0, 4], [1, 5], [2, 4], [0, 7], [0, 2], [3, 6], [2, 2], [0, 0], [5, 2], [1, 9]], def: [[13, 6], [15, 6], [14, 5], [16, 4], [13, 7], [14, 8], [16, 8], [14, 10], [15, 10], [11, 6]] },
    forest_highland: { id:'forest_highland', name:'산림 고지', cat:'field', idx:11, img:'assets/maps/forest_highland.webp', desc:'가을 숲으로 둘러싸인 높은 터 — 고지를 차지하는 쪽이 유리하다',
      rows: ["mmffffffffffffffffmmm", "mffffffffpfpfpfpfpmmf", "mffffffppppppppppppff", "fffpfpfpppphphpppppff", "ffppppppppphhpppppffp", "ApppppppffpphpppppppE", "pfpppppfffppppppppppp", "ffppppppphhhhpppppfff", "ffpfpfpphphphppppffff", "fmfffppppppppppppffff", "mmffffpppppppppffffmf", "mmffffpppppppfffffmmm"],
      hqA: [0, 5], hqE: [20, 5], atk: [[0, 4], [0, 6], [2, 4], [2, 6], [1, 1], [4, 4], [4, 6], [0, 9], [5, 2], [5, 7]], def: [[15, 6], [10, 5], [12, 5], [14, 5], [13, 6], [14, 8], [12, 8], [8, 8], [10, 8], [13, 3]] },
    grassland: { id:'grassland', name:'초원', cat:'field', idx:12, img:'assets/maps/grassland.webp', desc:'드넓은 초원과 개울 — 성긴 바위와 고지가 엄폐물',
      rows: ["pppppvppppppppmmmmmmm", "pvpppvppppppppmhmpmmm", "ppppppppppppphhppppmm", "pppppppppppphpppppphm", "ppppppppppppppppppp~~", "Apppppppppppppppp~~~~", "~~~~ppppppppppppp~~pE", "~~~~ddd~~~~~~~pp~~ppp", "~p~pdpdp~p~p~p~pp~~pp", "phphpppppppppppp~pppp", "hhphpppppppppppphhphp", "hhhhppppppppppphhhhhh"],
      hqA: [0, 5], hqE: [20, 6], atk: [[0, 4], [1, 5], [0, 2], [3, 4], [2, 2], [0, 9], [0, 0], [5, 2], [5, 6], [3, 8]], def: [[14, 5], [13, 9], [13, 6], [12, 5], [16, 4], [16, 8], [15, 11], [13, 11], [15, 3], [15, 6]] },
    marsh: { id:'marsh', name:'습지', cat:'field', idx:13, img:'assets/maps/marsh.webp', desc:'물길과 풀섶이 얽힌 습지 — 마른 두덩과 나무다리만이 길이다',
      rows: ["~~pp~~~~~~~pp~~~pp~~~", "~ppp~~~~~p~pp~~ppp~~~", "~pppp~~pppppp~~pppp~~", "ppp~pp~pp~pp~ppp~~pp~", "pp~~ppppp~~pppp~~~ppp", "ApppppppppbbppppppppE", "ppppppppppbbppppppppp", "pp~~ppppp~~ppppp~~ppp", "pp~pppp~~p~pppp~~pppp", "p~ppp~~pppppppp~~pppp", "~~ppp~~pppp~p~~~~~p~p", "~~pp~~ppppp~~~~~~~~~~"],
      hqA: [0, 5], hqE: [20, 5], atk: [[0, 4], [2, 5], [1, 6], [1, 2], [3, 2], [4, 6], [0, 9], [2, 1], [5, 3], [3, 8]], def: [[16, 5], [17, 5], [16, 6], [15, 6], [18, 7], [15, 3], [18, 4], [15, 5], [14, 7], [15, 7]] },
    mountain_canyon: { id:'mountain_canyon', name:'산악 협곡', cat:'field', idx:14, img:'assets/maps/mountain_canyon.webp', desc:'단풍 산협과 계곡물 — 협곡 다리 하나가 병목',
      rows: ["mmmmmmmmmppmmmmmmmmmm", "mmmfmmmpppppmmmfmpmmm", "mmmffppppppppmmffppmm", "mmmpfpppp~ppmpfppppmm", "mmppppppp~~pppppppmmp", "mpppppppppbbppppppppE", "Amppppppppbbppppppppp", "mmppppp~~~~pppppffmmm", "mmpfpf~p~p~ppppfffmmm", "mmmmfppppppppppffffmm", "mmmmfppppppfpfffmmfmm", "mmmmpppppppffffmmmmmm"],
      hqA: [0, 6], hqE: [20, 5], atk: [[1, 5], [2, 5], [2, 6], [2, 7], [2, 4], [2, 8], [4, 6], [3, 2], [5, 3], [5, 8]], def: [[17, 5], [16, 6], [16, 7], [17, 7], [15, 6], [15, 7], [15, 8], [15, 3], [15, 4], [14, 5]] },
    tea_field: { id:'tea_field', name:'차밭', cat:'field', idx:15, img:'assets/maps/tea_field.webp', desc:'초록 차밭 계단과 개울 — 다리와 논두렁 길',
      rows: ["mmpppppmmppppfffffmmm", "mfppppmppppppffpffmmm", "mffppppppppppffppffmm", "fpf~p~ppppppfpppppfmm", "pp~~~~ppppppppppppmmp", "Appp~p~~bbppppppppppE", "ppppp~~bbbppppppppppp", "ppppppp~~~~~~pppppppp", "pppppp~p~p~p~~ppppppp", "pfppppppppppp~~pppppp", "ffppppppppp~~~ppffpmp", "ffppppppppp~~ppfffmmm"],
      hqA: [0, 5], hqE: [20, 5], atk: [[0, 4], [2, 5], [1, 6], [1, 2], [3, 2], [4, 6], [0, 9], [2, 1], [5, 2], [3, 8]], def: [[17, 5], [16, 6], [16, 7], [17, 7], [15, 6], [15, 7], [16, 8], [17, 8], [15, 3], [15, 4]] },
    stone_forest: { id:'stone_forest', name:'석림', cat:'field', idx:16, img:'assets/maps/stone_forest.webp', desc:'돌기둥 숲 사이로 난 좁은 길 — 바위 사이 길목을 막아라',
      rows: ["mmmmmmmmmmmmmmmmppmmm", "mmmpmmmpmfmpmmmpppmmm", "mmmppppfffpppmmppppmm", "mmmppmppppppmppmppppm", "mmppmmpppppppmmpppppp", "mpppmpppmmpppmmpppppE", "Appppppmmmppmmppppppp", "ppppmmmpppppppppppppp", "pmppmppppmp~p~ppppppm", "pmmmpppmmm~~~~~ppppmm", "mmmmppppp~~~~~ppmmpmm", "mmmmppppp~~~~ppmmmmmm"],
      hqA: [0, 6], hqE: [20, 5], atk: [[1, 5], [1, 6], [0, 7], [2, 7], [2, 4], [0, 9], [4, 6], [3, 8], [3, 2], [5, 8]], def: [[16, 5], [17, 5], [16, 6], [16, 7], [17, 7], [16, 4], [17, 4], [15, 5], [15, 6], [15, 7]] },
    coast: { id:'coast', name:'해안', cat:'field', idx:17, img:'assets/maps/coast.webp', desc:'모래사장과 바다 — 물가 모래톱을 따라 이어지는 해안 야전',
      rows: ["~mm~mmmmpp~~~~p~~pppp", "~~~~mmmmpppp~ppb~pppp", "~~~~m~mmppp~p~pbbbppp", "~~~~~pmpppp~~~pppppmp", "~~~~~~pppp~p~~pppppmm", "~~~~~pppppp~~~ppppEmm", "~~~~~~pppppppp~~~pmmm", "~~~~Appppppppm~~~~~~~", "~m~ppppppmpmmmm~~~~~~", "mmpmppppppmmm~~~~~~~~", "mmmpppppmmmmm~~~~~~~~", "mmmmmpppmmmmm~~~~~~~~"],
      hqA: [4, 7], hqE: [18, 5], atk: [[5, 7], [5, 5], [3, 8], [7, 5], [7, 7], [5, 9], [3, 10], [7, 3], [9, 6], [7, 10]], def: [[15, 5], [14, 5], [13, 6], [15, 3], [16, 3], [17, 3], [15, 4], [14, 4], [12, 6], [12, 7]] },
    plateau: { id:'plateau', name:'고원', cat:'field', idx:18, img:'assets/maps/plateau.webp', desc:'구름 아래 너른 고원 — 벼랑과 개울이 가장자리를 막는다',
      rows: ["mmmmmmmppppppmmmmmmmm", "mmmpmmppppppppmpmpmmm", "mmmppppppppppppppppmm", "mmmpppppppppppppppppm", "mmppppppppppppppppppp", "mpppppppppppppppppppE", "Amppppppppppppp~ppppp", "mmppppppppppp~~~ppppp", "mmpmpmpppppppp~~p~ppp", "mmmmmpppppppppp~~~~pp", "mmmmmmpppppppp~m~~~pp", "mmmmmmpppppppmm~~~ppp"],
      hqA: [0, 6], hqE: [20, 5], atk: [[1, 5], [2, 5], [2, 6], [2, 7], [2, 4], [4, 5], [4, 8], [3, 2], [5, 3], [5, 6]], def: [[16, 5], [17, 5], [16, 6], [16, 7], [17, 7], [16, 4], [17, 4], [15, 5], [14, 6], [16, 8]] },
    farmland: { id:'farmland', name:'농경지', cat:'field', idx:19, img:'assets/maps/farmland.webp', desc:'황금빛 논밭과 농가 — 도랑 다리와 여울을 건너야 한다',
      rows: ["pprrpppppp~p~ppppffff", "ppprrppppppppvpvpffff", "pppppppppppppvvvvpfff", "ppprrpppppppvpvppffff", "pppprpppppppppppppfff", "Appprpppppppppppppp~E", "~~~~~~bbpppppppdp~~~~", "~~~p~p~bb~~~~~~ddd~~~", "pppppppp~~~~~~~~dpd~~", "pppppppppp~~~~~ppp~~~", "pppppppppppp~ppppp~~~", "ppppppppppppppppppp~~"],
      hqA: [0, 5], hqE: [20, 5], atk: [[0, 4], [1, 5], [0, 2], [3, 4], [0, 8], [2, 2], [0, 0], [5, 2], [5, 7], [1, 9]], def: [[16, 5], [17, 5], [16, 6], [16, 4], [17, 4], [15, 5], [15, 6], [15, 3], [16, 3], [17, 3]] },
    moat_gate: { id:'moat_gate', name:'해자 성문', cat:'siege', idx:20, img:'assets/maps/moat_gate.webp', desc:'해자를 두른 성문 — 돌다리와 성문 안뜰을 지켜라',
      rows: ["mmmmwwwwwccccwwwwwmmm", "mmmwwwwwcwcgcgwwwwmmm", "mmmwwwwwwwgggggwwwwmm", "mpm~w~w~~bgbgbw~~~w~m", "pp~~~~~~~bbbb~~~~~~~p", "Appp~pppppppbpppppppE", "ppppppppppppppp~ppppp", "ppppppppppp~~~~~ppppp", "ppppppppp~p~~~~pppppp", "ppppppp~~~~~~~~pppppp", "pppppppppp~p~ppppppmp", "ppppppppppppppppppmmm"],
      hqA: [0, 5], hqE: [20, 5], atk: [[0, 4], [1, 4], [2, 5], [1, 6], [3, 6], [0, 8], [2, 8], [5, 5], [4, 8], [1, 9]], def: [[10, 5], [9, 3], [11, 3], [10, 1], [13, 6], [11, 6], [9, 6], [20, 4], [19, 5], [20, 6]] },
    palace_market: { id:'palace_market', name:'성안 궁전과 시장', cat:'siege', idx:21, img:'assets/maps/palace_market.webp', desc:'성안 궁전과 시장 거리 — 넓은 돌광장과 연못',
      rows: ["wwccccccccccccccccwww", "wccccccvcvcvccciciwwc", "wccccvvvvvvvvcciiiicc", "cccvcvvvvvvccciiiiicc", "ccvvvvvvvvvcciiiiiccp", "AppcvcvvvvvvcvvvvvvpE", "pcpccvvvvvvvvvvvvvvpp", "ccccccccc~~~~vvvvvccc", "cccccccc~c~~~~vcvcccc", "cwcccccccc~~~~~cccccc", "wwcccccccc~c~ccccccwc", "wwccccccccccccccccwww"],
      hqA: [0, 5], hqE: [20, 5], atk: [[0, 4], [0, 6], [2, 4], [2, 6], [0, 8], [1, 1], [3, 2], [5, 2], [5, 5], [3, 8]], def: [[15, 6], [13, 6], [11, 6], [9, 6], [14, 5], [12, 5], [14, 8], [13, 7], [16, 4], [16, 8]] },
    mountain_fortress: { id:'mountain_fortress', name:'산성', cat:'siege', idx:22, img:'assets/maps/mountain_fortress.webp', desc:'산허리를 감은 산성 — 돌계단과 성문을 넘어야 한다',
      rows: ["mmpppppmmccccmmmmmmmm", "mpprppmpcpcpcpmpmmmmm", "mpprrppppppppppppmmmm", "pppprmpgggpspsppppmmm", "ppppmmgggggsspppppmmp", "ApppmpppppppspppppppE", "pmppppppppppppppppppp", "mmppmmmpppppppppmmmmm", "mmppmpppppppphppmpmmm", "mmmmppppppppphhppppmm", "mmmmpppppppphpppmmpmm", "mmmmpppppppppppmmmmmm"],
      hqA: [0, 5], hqE: [20, 5], atk: [[0, 4], [1, 4], [0, 6], [2, 4], [2, 6], [1, 1], [3, 2], [5, 2], [5, 5], [3, 8]], def: [[8, 5], [10, 5], [7, 3], [9, 3], [11, 3], [12, 5], [14, 5], [13, 3], [15, 6], [20, 4]] },
    inner_port: { id:'inner_port', name:'성안 항구', cat:'siege', idx:23, img:'assets/maps/inner_port.webp', desc:'성안 항구와 운하 — 부두와 돌계단이 이어진다',
      rows: ["ccccvvvvvccccccccc~~~", "ccccvvvccccccccccc~~c", "ccccccccccccccccccccc", "cvc~c~ccccccccccssccc", "vv~~~~cccccccccsssccp", "Appc~c~~ccccccccccccE", "pvpcc~~ccccccccccccpp", "vv~~~~~cccccccccccccc", "vc~~~~c~cccccvccccccc", "vvcv~~~ccccccvvcccccc", "vvcv~c~cccccvcccccccc", "vvvvccccccccccccccccc"],
      hqA: [0, 5], hqE: [20, 5], atk: [[0, 4], [1, 5], [0, 7], [0, 2], [3, 6], [2, 2], [0, 0], [5, 2], [5, 5], [1, 9]], def: [[15, 6], [14, 5], [13, 6], [16, 4], [14, 8], [12, 8], [16, 8], [12, 5], [11, 6], [10, 5]] },
    lake_keep: { id:'lake_keep', name:'호숫가 성채', cat:'siege', idx:24, img:'assets/maps/lake_keep.webp', desc:'호숫가 성채 — 성문과 성채 안뜰, 호수는 막힌 길',
      rows: ["~~~~ccccccccccccccccc", "~~~~ccc~ccccciciccccc", "~~~~~~~cccccciiiicccc", "~~~~~c~ccgcgigicccccc", "~~~~cccccggggcccccccp", "~pp~c~ccccccgcccccccE", "App~~ccccccccccccccpp", "ppppccccccccccccccccc", "ppppcpccccccccccccccc", "p~pppcccccccccccccccc", "~~pppcccccccccccccccc", "~~ppccccccccccccccccc"],
      hqA: [0, 6], hqE: [20, 5], atk: [[1, 5], [1, 6], [0, 7], [2, 7], [0, 8], [4, 5], [4, 7], [5, 3], [5, 8], [3, 9]], def: [[8, 5], [10, 5], [9, 3], [11, 3], [12, 5], [9, 6], [11, 6], [13, 6], [15, 6], [19, 4]] },
    inner_barracks: { id:'inner_barracks', name:'성안 병영', cat:'siege', idx:25, img:'assets/maps/inner_barracks.webp', desc:'성안 병영 — 사열장과 병영 마당, 남쪽엔 물길',
      rows: ["wwcccccwwccccwwwccwww", "wcccccwcccccccwcccwwc", "wcccccccccccccccccccc", "cccccccpppcpcpccccccc", "ccccccpppppppcccccccp", "AppcccccpppppppppcccE", "pcpccccppppppppcpccpp", "cccccccppppppcccccccc", "ccccccp~p~p~p~c~ccccc", "ccccc~~~~~~~~~~~~cccc", "cccccc~ccc~c~c~ccccwc", "ccccccccccccccccccwww"],
      hqA: [0, 5], hqE: [20, 5], atk: [[0, 4], [1, 5], [2, 4], [0, 7], [3, 6], [1, 1], [3, 2], [4, 4], [5, 2], [1, 9]], def: [[9, 6], [11, 6], [13, 6], [10, 5], [8, 8], [10, 8], [12, 5], [12, 8], [19, 4], [19, 5]] },
    outer_wall_siege: { id:'outer_wall_siege', name:'외성 공방전', cat:'siege', idx:26, img:'assets/maps/outer_wall_siege.webp', desc:'외성 공방전 — 외성벽과 성문, 그 안 도시',
      rows: ["ccccccccccccccccccccc", "cwcwcccwcwcgcgcwcwccw", "cwwwwwwwwwgggggwwwwww", "wpwpwpwpppgpgpwpppwpw", "ppppppppppppppppppppp", "ApppppppppppppppppppE", "ppppppppppppppppppppp", "pppppppppmmpppppppppp", "ppppppppmpmpppppppppm", "pmpppppppppppppppppmm", "mmppppppppppppppmmpmm", "mmpppppppppppppmmmmmm"],
      hqA: [0, 5], hqE: [20, 5], atk: [[0, 4], [2, 4], [1, 6], [0, 2], [4, 6], [0, 9], [0, 0], [5, 3], [5, 7], [3, 8]], def: [[10, 5], [9, 3], [11, 3], [10, 1], [12, 5], [9, 6], [11, 6], [19, 4], [20, 4], [19, 5]] },
    inner_garden: { id:'inner_garden', name:'성안 정원', cat:'siege', idx:27, img:'assets/maps/inner_garden.webp', desc:'성안 정원 — 연못과 붉은 다리, 궁궐 뜰',
      rows: ["wwccccccccccccccccwww", "wcccccccccccccccccwwc", "wcccccccccccccccccccc", "cccccccccbcbcbccccccc", "cccccccccbbbbcccccccp", "Appccccc~~~~bcccccccE", "pcpcccc~~~~~cccccccpp", "ccccccc~~~~cccccccccc", "cccccc~c~c~cccccccccc", "cwccccccccccccccccccc", "wwcccccccccccccccccwc", "wwccccccccccccccccwww"],
      hqA: [0, 5], hqE: [20, 5], atk: [[0, 4], [0, 6], [2, 4], [2, 6], [0, 8], [1, 1], [3, 2], [5, 2], [5, 5], [3, 8]], def: [[9, 4], [7, 4], [12, 7], [13, 6], [15, 6], [12, 5], [9, 8], [12, 8], [14, 5], [14, 8]] },
    coastal_keep: { id:'coastal_keep', name:'해안 성채', cat:'siege', idx:28, img:'assets/maps/coastal_keep.webp', desc:'해안 절벽 위 성채 — 성문과 안뜰, 아래는 바다',
      rows: ["mmmmccccccccccccccccc", "mmmccccwcwcgccccccccc", "mmmccwwwwwgggcccccccc", "mmmcccwcccgcccccccccc", "mmccccccccccccccccccp", "mpppcpccccccccccccccE", "Appppccccccccccccccpp", "pppppppcccccccccccccc", "p~p~p~cpcpcpccccccccc", "p~~~~ppppppppcccccccc", "~~~~~~ppppppcpccccccc", "~~~~~~pppppppcccccccc"],
      hqA: [0, 6], hqE: [20, 5], atk: [[1, 5], [0, 7], [2, 7], [2, 4], [3, 5], [0, 9], [4, 4], [4, 8], [3, 2], [5, 5]], def: [[9, 6], [9, 3], [11, 3], [10, 5], [10, 1], [13, 6], [19, 4], [19, 5], [20, 4], [20, 6]] },
    citadel: { id:'citadel', name:'내성', cat:'siege', idx:29, img:'assets/maps/citadel.webp', desc:'겹겹의 내성 — 사방 성벽과 두 성문, 안쪽 내성 뜰',
      rows: ["wwwwwwwwwccccwwwwwwww", "wwwcwwwccccgcgwcwcwww", "wwwcccccccgggggccccww", "wwwcciciiigigicicccww", "wwcciiiiiiiiiiicccwwp", "wppciciiiiiiiiiiiccpE", "Awpcciiiiiiiiiiiiccpp", "wwcciiiiiiiiiiiiccwww", "wwccicicicigigicccwww", "wwwwccccccgggggccccww", "wwwwcwcwwwgwgwcwwwcww", "wwwwwwwwwwwwwwwwwwwww"],
      hqA: [0, 6], hqE: [20, 5], atk: [[1, 5], [2, 5], [2, 4], [3, 6], [2, 8], [4, 5], [3, 2], [5, 3], [5, 6], [5, 8]], def: [[10, 5], [9, 3], [11, 3], [9, 6], [11, 6], [13, 6], [10, 8], [20, 4], [19, 5], [20, 6]] },
  };
  const CASTLE_FIELD = {"beiping": "mountain_canyon", "yangping": "snow_fortress", "daixian": "gate_siege", "jinyang": "plateau", "nanpi": "tea_field", "up": "grassland", "pingyuan": "farmland", "beihai": "coast", "fuyang": "river_valley", "jinliu": "farmland", "luoyang": "stone_forest", "xuchang": "farmland", "wancheng": "forest_highland", "xuzhou": "terrace_village", "xiabi": "river_crossing", "xiaopei": "farmland", "shouchun": "marsh", "hefei": "marsh", "lujiang": "river_valley", "jianye": "river_crossing", "wujun": "tea_field", "kuaiji": "bamboo_forest", "xiangyang": "river_valley", "xinye": "forest_highland", "jiangxia": "marsh", "jiangling": "bamboo_forest", "shishang": "coast", "yuzhang": "bamboo_forest", "changsha": "tea_field", "wuling": "mountain_canyon", "lingling": "forest_highland", "guiyang": "terrace_village", "changan": "stone_forest", "anding": "plateau", "tianshui": "oasis", "xiliang": "oasis", "hanzhong": "mountain_path", "chengdu": "terrace_village", "yongan": "stone_forest", "jiangzhou": "river_crossing", "jianning": "bamboo_forest", "nanhai": "coastal_canyon"};
  const CASTLE_SIEGE = {"beiping": "mountain_fortress", "yangping": "mountain_fortress", "daixian": "mountain_fortress", "jinyang": "moat_gate", "nanpi": "inner_barracks", "up": "palace_market", "pingyuan": "outer_wall_siege", "beihai": "coastal_keep", "fuyang": "inner_barracks", "jinliu": "outer_wall_siege", "luoyang": "palace_market", "xuchang": "citadel", "wancheng": "moat_gate", "xuzhou": "outer_wall_siege", "xiabi": "inner_port", "xiaopei": "moat_gate", "shouchun": "inner_barracks", "hefei": "outer_wall_siege", "lujiang": "inner_port", "jianye": "inner_port", "wujun": "coastal_keep", "kuaiji": "coastal_keep", "xiangyang": "moat_gate", "xinye": "moat_gate", "jiangxia": "lake_keep", "jiangling": "lake_keep", "shishang": "inner_port", "yuzhang": "lake_keep", "changsha": "lake_keep", "wuling": "mountain_fortress", "lingling": "mountain_fortress", "guiyang": "mountain_fortress", "changan": "citadel", "anding": "mountain_fortress", "tianshui": "mountain_fortress", "xiliang": "mountain_fortress", "hanzhong": "mountain_fortress", "chengdu": "inner_garden", "yongan": "mountain_fortress", "jiangzhou": "mountain_fortress", "jianning": "mountain_fortress", "nanhai": "coastal_keep"};
  const REQUEST_MAP = {"bandit": "bandit_camp", "pirate": "pirate_cove", "tribal": "grassland"};
  const ATLASES = [{"file": "assets/units/unit-atlas-1.webp", "cols": 4, "rows": 12, "classes": ["inf_1", "inf_2", "inf_3", "spear_1", "spear_2", "spear_3"]}, {"file": "assets/units/unit-atlas-2.webp", "cols": 4, "rows": 12, "classes": ["shield_1", "shield_2", "shield_3", "cav_1", "cav_2", "cav_3"]}, {"file": "assets/units/unit-atlas-3.webp", "cols": 4, "rows": 12, "classes": ["cav2_1", "cav2_2", "cav2_3", "bow_1", "bow_2", "bow_3"]}, {"file": "assets/units/unit-atlas-4.webp", "cols": 4, "rows": 12, "classes": ["bowc_1", "bowc_2", "bowc_3", "strat_1", "strat_2", "strat_3"]}, {"file": "assets/units/unit-atlas-5.webp", "cols": 4, "rows": 12, "classes": ["supply_1", "supply_2", "supply_3", "siege_1", "siege_2", "siege_3"]}, {"file": "assets/units/unit-atlas-6.webp", "cols": 4, "rows": 6, "classes": ["martial_1", "martial_2", "martial_3"]}];
  const SPRITES = {"inf_1": {"atlas": 0, "row": 0, "line": 0, "tier": 1}, "inf_2": {"atlas": 0, "row": 2, "line": 0, "tier": 2}, "inf_3": {"atlas": 0, "row": 4, "line": 0, "tier": 3}, "spear_1": {"atlas": 0, "row": 6, "line": 1, "tier": 1}, "spear_2": {"atlas": 0, "row": 8, "line": 1, "tier": 2}, "spear_3": {"atlas": 0, "row": 10, "line": 1, "tier": 3}, "shield_1": {"atlas": 1, "row": 0, "line": 2, "tier": 1}, "shield_2": {"atlas": 1, "row": 2, "line": 2, "tier": 2}, "shield_3": {"atlas": 1, "row": 4, "line": 2, "tier": 3}, "cav_1": {"atlas": 1, "row": 6, "line": 3, "tier": 1}, "cav_2": {"atlas": 1, "row": 8, "line": 3, "tier": 2}, "cav_3": {"atlas": 1, "row": 10, "line": 3, "tier": 3}, "cav2_1": {"atlas": 2, "row": 0, "line": 4, "tier": 1}, "cav2_2": {"atlas": 2, "row": 2, "line": 4, "tier": 2}, "cav2_3": {"atlas": 2, "row": 4, "line": 4, "tier": 3}, "bow_1": {"atlas": 2, "row": 6, "line": 5, "tier": 1}, "bow_2": {"atlas": 2, "row": 8, "line": 5, "tier": 2}, "bow_3": {"atlas": 2, "row": 10, "line": 5, "tier": 3}, "bowc_1": {"atlas": 3, "row": 0, "line": 6, "tier": 1}, "bowc_2": {"atlas": 3, "row": 2, "line": 6, "tier": 2}, "bowc_3": {"atlas": 3, "row": 4, "line": 6, "tier": 3}, "strat_1": {"atlas": 3, "row": 6, "line": 7, "tier": 1}, "strat_2": {"atlas": 3, "row": 8, "line": 7, "tier": 2}, "strat_3": {"atlas": 3, "row": 10, "line": 7, "tier": 3}, "supply_1": {"atlas": 4, "row": 0, "line": 8, "tier": 1}, "supply_2": {"atlas": 4, "row": 2, "line": 8, "tier": 2}, "supply_3": {"atlas": 4, "row": 4, "line": 8, "tier": 3}, "siege_1": {"atlas": 4, "row": 6, "line": 9, "tier": 1}, "siege_2": {"atlas": 4, "row": 8, "line": 9, "tier": 2}, "siege_3": {"atlas": 4, "row": 10, "line": 9, "tier": 3}, "martial_1": {"atlas": 5, "row": 0, "line": 10, "tier": 1}, "martial_2": {"atlas": 5, "row": 2, "line": 10, "tier": 2}, "martial_3": {"atlas": 5, "row": 4, "line": 10, "tier": 3}};

  YG.V25 = {
    version: '2.6',
    cols: 21, rows: 12,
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
      const cols = 21, rows = 12, out = [];
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const ch = m.rows[r][c], t = TERRAIN[ch] || TERRAIN['p'];
        // odd-q 오프셋(flat-top: 위아래가 평평한 가로형) 중심의 정규화 비율 좌표
        const nx = (1 + 1.5 * c) / (1.5 * cols + 0.5);
        const ny = (1 + 2 * r + (c & 1)) / (2 * rows + 1);
        out.push({ c: c, r: r, ch: ch, terrain: t.key, name: t.name, def: t.def, cost: t.cost,
          walkable: t.cost.foot < 9, hq: ch === 'A' ? 'ally' : (ch === 'E' ? 'enemy' : null),
          nx: nx, ny: ny, nb: hexNeighbors(c, r, cols, rows) });
      }
      m._cells = out;
      return out;
    },
    cellAt: function (mapId, c, r) { const m = MAPS[mapId]; if (!m || r < 0 || r >= 12 || c < 0 || c >= 21) return null; return YG.V25.cells(mapId)[r * 21 + c]; },
    // 헥스 거리 (odd-q → axial)
    dist: function (ac, ar, bc, br) { const a = axial(ac, ar), b = axial(bc, br); return (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[0] + a[1] - b[0] - b[1])) / 2; },
    neighbors: function (c, r) { return hexNeighbors(c, r, 21, 12); },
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
  function axial(c, r) { return [c, r - (c - (c & 1)) / 2]; }
  function hexNeighbors(c, r, cols, rows) {
    const cand = (c & 1) ? [[c, r - 1], [c + 1, r], [c + 1, r + 1], [c, r + 1], [c - 1, r + 1], [c - 1, r]]
                         : [[c, r - 1], [c + 1, r - 1], [c + 1, r], [c, r + 1], [c - 1, r], [c - 1, r - 1]];
    const out = [];
    for (let i = 0; i < cand.length; i++) { const x = cand[i][0], y = cand[i][1]; if (x >= 0 && y >= 0 && x < cols && y < rows) out.push([x, y]); }
    return out;
  }
})(window);

