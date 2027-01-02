/* ============================================================
   《삼국 패권전 : 천하의 서막》 v1.7 — 데이터
   - 장수 162명 · 유화 초상화 아틀라스(../yeonggeol/assets) 재활용 + 신규 초상 2종
   - 거점 30곳(단일 연결 그래프) · 시나리오 7종(184·190·194·200·208·219·227) · 세력 20 · 사건 11종 · 장비 12종
   - v1.1: 거점 14→30 확장, 도시 간 장수 이동, 월간 행동력(AP)
   - v1.3: 194년 시나리오 손책 군주 교정 · 건물 4종(내정/건설) · 장비 상점 · 외교 선물
   - v1.5: 방어 성벽(WALL HP/방어 보너스/선제 화살) · 장수 생몰년(BIRTH) 표기
   - v1.6: 천통 엔딩 · 포로 도주/퇴각 · 등용 확률 현실화(충신 CORE_LOYAL) · 궁병/성벽 밸런스
   - v1.7: 시나리오 2종→7종 확장(184 황건의 난 · 190 반동탁 연합 · 194 군웅할거 · 200 관도대전 · 208 적벽대전 · 219 한중 쟁탈전 · 227 제갈량 북벌)
           장수 102→162명(신규 60명) · 생몰년 LIFE 수치화(자동 검증) · 기존 2종 장수 배치 생몰년 교정
   ============================================================ */
(function () {
  'use strict';

  // 영걸삼국 초상화 아틀라스(5열×4행, 타일 300×360) — [파일번호(1~7), col, row]
  const ATLAS = {
    guanyu:[1,0,0], zhaoyun:[1,1,0], caocao:[1,2,0], xiahoudun:[1,3,0], xuzhu:[1,4,0],
    guojia:[1,0,1], xiahouyuan:[1,1,1], yuejin:[1,2,1], lidian:[1,3,1], yuanshao:[1,4,1],
    yanliang:[1,0,2], wenchou:[1,1,2], shenpei:[1,2,2], tianfeng:[1,3,2], zhanghe:[1,4,2],
    gaolan:[1,0,3], guotu:[1,1,3], gongsunzan:[1,2,3], yangang:[1,3,3], gongsunyue:[1,4,3],
    dongzhuo:[2,3,0], lvbu:[2,4,0], houjin:[2,0,1], lijue:[2,1,1], guosi:[2,2,1],
    zhangliao:[2,3,1], chenggong:[2,4,1], gaoshun:[2,0,2], liubiao:[2,1,2], caimao:[2,2,2],
    huangzu:[2,3,2], kuailiang:[2,4,2], kuaiyue:[2,0,3], wenpin:[2,1,3], sunquan:[2,3,3],
    zhouyu:[2,4,3], taishici:[3,0,0], huanggai:[3,1,0], lvmeng:[3,2,0], chengpu:[3,3,0],
    lingtong:[3,4,0], xusheng:[3,0,1], liuzhang:[3,1,1], zhangren:[3,2,1], yanan:[3,3,1],
    lengbao:[3,4,1], liyan:[3,0,2], zhanglu:[3,1,2], yangren:[3,2,2], yanpu:[3,3,2],
    zhangwei:[3,4,2], liaohua:[3,1,3], yanbaihu:[3,3,3],
    simaju:[4,0,0], menghuo:[4,1,0], zhurong:[4,2,0], ganning:[4,3,0], zhugeliang:[4,0,1],
    machao:[4,1,1], huangzhong:[4,2,1], xushu:[4,3,1], pangtong:[4,4,1], weiyan:[4,0,2],
    jiangwei:[4,1,2], majun:[4,2,2], mizhu:[4,3,2], sunjian:[4,4,2], sunce:[4,0,3],
    caozhang:[4,1,3], guanping:[4,2,3], guansuo:[4,3,3], haozhao:[4,4,3],
    luxun:[5,0,0], handang:[5,1,0], zhoutai:[5,2,0], panzhang:[5,3,0], zhangzhao:[5,4,0],
    zhanghong:[5,0,1], guoyong:[5,1,1], zhugejin:[5,2,1], buzhi:[5,3,1], dingfeng:[5,4,1],
    quancong:[5,0,2], zhuran:[5,1,2], zhuheng:[5,2,2], madai:[5,3,2], wangping:[5,4,2],
    zhangbao:[5,0,3], guanxing:[5,1,3], fazheng:[5,2,3], masu:[5,3,3], feiyi:[5,4,3],
    zhangwan:[6,0,0], dongyun:[6,1,0], jianyong:[6,2,0], sunqian:[6,3,0], simayi:[6,4,0],
    xuhuang:[6,0,1], yujin:[6,1,1], caoren:[6,2,1], caohong:[6,3,1], caopi:[6,4,1],
    caozhen:[6,0,2], manchong:[6,1,2], xunyu:[6,2,2], xunyou:[6,3,2], jiaxu:[6,4,2],
    chengyu:[6,0,3], dengai:[6,1,3], dianwei:[6,2,3], mateng:[6,3,3], pangde:[6,4,3],
    yuanshu:[7,0,0], jiling:[7,1,0], zhangxun:[7,2,0], shixie:[7,3,0], huatuo:[7,4,0],
    weixu:[7,0,1], yangsong:[7,1,1], duyu:[7,2,1], sunshao:[7,3,1], lingcao:[7,4,1],
    yuejin2:[1,2,1],
    // v1.7: 신규 장수 — 아틀라스 미사용 타일 재사용
    luzhi:[3,4,3], caiyong:[5,1,1], caorui:[6,4,0], guohuai:[7,2,1], zhugeke:[7,3,1], wangyun:[2,0,0], huangfusong:[2,1,0], zhujun:[2,2,0], liuyu:[2,2,3], zhuzhi:[3,0,3], zhangliang:[3,2,3], chenqun:[4,2,2], zhangmancheng:[4,4,0], dingyuan:[3,3,3]
  };
  const SINGLE = {
    liubei: '../yeonggeol/assets/p-liubei.jpg',
    zhangfei: '../yeonggeol/assets/p-zhangfei.jpg',
    huaxiong: '../yeonggeol/assets/p-huaxiong.jpg',
    duogan: '../yeonggeol/assets/p-duogan.jpg',
    // v1.7: 신규 장수 초상(생성 2종 + 공용 fallback)
        hejin: 'assets/portraits/hejin.jpg',
        hemao: 'assets/portraits/hemao.jpg',
        zhongyao: '../yeonggeol/assets/portraits/generic_strategist.webp',
        yangbiao: '../yeonggeol/assets/portraits/generic_strategist.webp',
        kongrong: '../yeonggeol/assets/portraits/generic_strategist.webp',
        zhangjue: '../yeonggeol/assets/portraits/generic_strategist.webp',
        bocai: '../yeonggeol/assets/portraits/generic_bandit.webp',
        taogian: '../yeonggeol/assets/portraits/generic_commander.webp',
        liuyan: '../yeonggeol/assets/portraits/generic_strategist.webp',
        shiyi: '../yeonggeol/assets/portraits/generic_spear.webp',
        liushan: '../yeonggeol/assets/portraits/generic_strategist.webp',
        caoxiu: '../yeonggeol/assets/portraits/generic_cavalry.webp',
        xiahoumao: '../yeonggeol/assets/portraits/generic_cavalry.webp',
        tianyu: '../yeonggeol/assets/portraits/generic_spear.webp',
        qianzhao: '../yeonggeol/assets/portraits/generic_cavalry.webp',
        liuye: '../yeonggeol/assets/portraits/generic_strategist.webp',
        wanglang: '../yeonggeol/assets/portraits/generic_strategist.webp',
        huaxin: '../yeonggeol/assets/portraits/generic_strategist.webp',
        jiakui: '../yeonggeol/assets/portraits/generic_spear.webp',
        xiahouba: '../yeonggeol/assets/portraits/generic_cavalry.webp',
        wangling: '../yeonggeol/assets/portraits/generic_commander.webp',
        xumiao: '../yeonggeol/assets/portraits/generic_strategist.webp',
        jiangji: '../yeonggeol/assets/portraits/generic_strategist.webp',
        lvdai: '../yeonggeol/assets/portraits/generic_spear.webp',
        guyong: '../yeonggeol/assets/portraits/generic_strategist.webp',
        heqi: '../yeonggeol/assets/portraits/generic_infantry.webp',
        lvfan: '../yeonggeol/assets/portraits/generic_spear.webp',
        zhangwen: '../yeonggeol/assets/portraits/generic_archer.webp',
    gyue: '../yeonggeol/assets/portraits/generic_cavalry.webp',
    ygang: '../yeonggeol/assets/portraits/generic_spear.webp',
    // v1.16: 영걸삼국 v4.12에서 새로 만든 장수별 개별 초상화 재사용 (중복 타일·공용 초상화 해소)
    zhugeke: '../yeonggeol/assets/portraits/zhugeke.webp', zhujun: '../yeonggeol/assets/portraits/zhujun.webp', caoxiu: '../yeonggeol/assets/portraits/caoxiu.webp', kongrong: '../yeonggeol/assets/portraits/kongrong.webp', liushan: '../yeonggeol/assets/portraits/liushan.webp', zhangxun: '../yeonggeol/assets/portraits/zhangxun.webp', guohuai: '../yeonggeol/assets/portraits/guohuai.webp', caorui: '../yeonggeol/assets/portraits/caorui.webp', huangfusong: '../yeonggeol/assets/portraits/huangfusong.webp', xiahouba: '../yeonggeol/assets/portraits/xiahouba.webp', wangyun: '../yeonggeol/assets/portraits/wangyun.webp', luzhi: '../yeonggeol/assets/portraits/luzhi.webp', zhangjue: '../yeonggeol/assets/portraits/zhangjue.webp', jiling: '../yeonggeol/assets/portraits/jiling.webp',
  };
  const ATLAS_URL = (n) => `../yeonggeol/assets/portraits-atlas-${n}.jpg`;

  // 초상화 HTML (SVG viewBox 크롭 — 비율 유지)
  function portraitHTML(p, cls, label) {
    cls = cls || '';
    if (p && SINGLE[p]) p = SINGLE[p];
    if (!p) return `<div class="pt pt-empty ${cls}"></div>`;
    if (p.indexOf('img:') === 0 || p.indexOf('../') === 0 || p.indexOf('assets/') === 0) {
      const src = p.indexOf('img:') === 0 ? p.slice(4) : p;
      return `<div class="pt pt-img ${cls}"><img src="${src}" alt="${label || ''}" draggable="false"></div>`;
    }
    const a = ATLAS[p];
    if (!a) return `<div class="pt pt-empty ${cls}"></div>`;
    const vx = a[1] * 300, vy = a[2] * 360;
    return `<div class="pt pt-atlas ${cls}"><svg viewBox="${vx} ${vy} 300 360" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${label || ''}">` +
      `<image href="${ATLAS_URL(a[0])}" x="0" y="0" width="1500" height="1440" preserveAspectRatio="none"/></svg></div>`;
  }
  function portraitURL(p) {
    if (p && SINGLE[p]) p = SINGLE[p];
    if (!p) return '';
    if (p.indexOf('img:') === 0) return p.slice(4);
    if (p.indexOf('../') === 0 || p.indexOf('assets/') === 0) return p;
    const a = ATLAS[p];
    return a ? ATLAS_URL(a[0]) : '';
  }

  // ---- 병종 ----
  const TYPES = {
    I: { key: 'I', name: '보병', short: '보', icon: '🛡', color: '#c9a24a' },
    S: { key: 'S', name: '창병', short: '창', icon: '🔱', color: '#3d9a8b' },
    C: { key: 'C', name: '기병', short: '기', icon: '🐎', color: '#c2623a' },
    A: { key: 'A', name: '궁병', short: '궁', icon: '🏹', color: '#7d8fc4' }
  };
  const TRI = { S: 'C', C: 'A', A: 'S' }; // 상성: 창>기>궁>창
  const CMD_COUNTER = {
    // 공격측(행) → 방어측(열) 배율
    // v1.11: 상성 배율 완만화 — 창>기>궁>창 방향은 그대로 두고 극단 배율(1.6/0.65 → 1.4/0.75)을 낮춰
    //   병력 우세가 상성 한 칸에 뒤집히지 않게 한다.
    S: { S: 1.0, C: 1.4, A: 0.85, I: 1.0 },
    C: { S: 0.75, C: 1.0, A: 1.4, I: 1.2 },
    A: { S: 1.25, C: 0.8, A: 1.0, I: 1.0 },
    I: { S: 0.95, C: 0.9, A: 1.05, I: 1.0 }
  };

  // ---- 장수 ----
  // s:[무력, 지력, 통솔, 매력], t:병종, p:초상화키
  const O = {
    // 조조 세력
    caocao:    { name:'조조', hanzi:'曹操', title:'난세의 간웅', s:[96,91,98,94], t:'I', p:'caocao' },
    xiahoudun: { name:'하후돈', hanzi:'夏侯惇', title:'맹장', s:[90,60,88,70], t:'C', p:'xiahoudun' },
    xiahouyuan:{ name:'하후연', hanzi:'夏侯淵', title:'신속한 장수', s:[88,65,86,68], t:'C', p:'xiahouyuan' },
    xuzhu:     { name:'허저', hanzi:'許褚', title:'호치', s:[96,36,66,58], t:'I', p:'xuzhu' },
    guojia:    { name:'곽가', hanzi:'郭嘉', title:'귀재', s:[15,97,78,80], t:'A', p:'guojia' },
    yuejin:    { name:'악진', hanzi:'樂進', title:'선등', s:[82,56,80,62], t:'S', p:'yuejin' },
    lidian:    { name:'이전', hanzi:'李典', title:'유장한 장수', s:[78,64,78,66], t:'S', p:'lidian' },
    yujin:     { name:'우금', hanzi:'于禁', title:'엄정한 장수', s:[78,60,82,58], t:'S', p:'yujin' },
    xunyu:     { name:'순욱', hanzi:'荀彧', title:'왕좌의 지기', s:[20,96,80,92], t:'A', p:'xunyu' },
    xunyou:    { name:'순유', hanzi:'荀攸', title:'평화의 책사', s:[25,93,78,84], t:'A', p:'xunyou' },
    jiaxu:     { name:'가후', hanzi:'賈詡', title:'독사', s:[32,97,86,66], t:'A', p:'jiaxu' },
    chengyu:   { name:'정욱', hanzi:'程昱', title:'강직한 책사', s:[40,92,74,70], t:'A', p:'chengyu' },
    caoren:    { name:'조인', hanzi:'曹仁', title:'천인', s:[86,58,85,64], t:'C', p:'caoren' },
    caohong:   { name:'조홍', hanzi:'曹洪', title:'복덩이', s:[80,50,78,60], t:'S', p:'caohong' },
    dianwei:   { name:'전위', hanzi:'典韋', title:'고지', s:[96,40,70,56], t:'I', p:'dianwei' },
    zhangliao: { name:'장료', hanzi:'張遼', title:'위진소요', s:[93,78,92,72], t:'C', p:'zhangliao' },
    xuhuang:   { name:'서황', hanzi:'徐晃', title:'주아', s:[92,60,90,68], t:'C', p:'xuhuang' },
    simayi:    { name:'사마의', hanzi:'司馬懿', title:'충고의 책사', s:[60,98,96,80], t:'A', p:'simaju' },

    // 유비 세력
    liubei:    { name:'유비', hanzi:'劉備', title:'인덕의 군주', s:[75,78,92,96], t:'I', p:'liubei' },
    guanyu:    { name:'관우', hanzi:'關羽', title:'미염공', s:[97,76,95,93], t:'I', p:'guanyu', weapon:'qinglong' },
    zhangfei:  { name:'장비', hanzi:'張飛', title:'만인지적', s:[98,32,88,44], t:'S', p:'zhangfei', weapon:'zhangba' },
    zhaoyun:   { name:'조운', hanzi:'趙雲', title:'상산의 백룡', s:[96,78,92,90], t:'C', p:'zhaoyun' },
    zhugeliang:{ name:'제갈량', hanzi:'諸葛亮', title:'복룡', s:[38,100,95,96], t:'A', p:'zhugeliang' },
    pangtong:  { name:'방통', hanzi:'龐統', title:'봉추', s:[34,96,86,72], t:'A', p:'pangtong' },
    xushu:     { name:'서서', hanzi:'徐庶', title:'단복', s:[52,94,84,80], t:'A', p:'xushu' },
    weiyan:    { name:'위연', hanzi:'魏延', title:'기습의 명수', s:[91,50,86,52], t:'C', p:'weiyan' },
    jiangwei:  { name:'강유', hanzi:'姜維', title:'유린의 백룡', s:[88,88,90,80], t:'C', p:'jiangwei' },
    machao:    { name:'마초', hanzi:'馬超', title:'서량의 사자', s:[97,44,90,84], t:'C', p:'machao' },
    huangzhong:{ name:'황충', hanzi:'黃忠', title:'노당익장', s:[92,64,88,70], t:'A', p:'huangzhong' },
    madai:     { name:'마대', hanzi:'馬岱', title:'서량의 장수', s:[80,60,80,62], t:'S', p:'madai' },
    guanxing:  { name:'관흥', hanzi:'關興', title:'호랑이의 아들', s:[84,60,82,74], t:'S', p:'guanxing' },
    guanping:  { name:'관평', hanzi:'關平', title:'의로운 아들', s:[80,56,78,70], t:'I', p:'guanping' },
    guansuo:   { name:'관색', hanzi:'關索', title:'화관색', s:[84,60,82,72], t:'S', p:'guansuo' },
    mizhu:     { name:'미축', hanzi:'糜竺', title:'안한의 신하', s:[50,70,76,88], t:'A', p:'mizhu' },
    masu:      { name:'마속', hanzi:'馬謖', title:'백미', s:[52,88,76,70], t:'A', p:'masu' },
    fazheng:   { name:'법정', hanzi:'法正', title:'황무', s:[32,92,80,66], t:'A', p:'fazheng' },
    wangping:  { name:'왕평', hanzi:'王平', title:'무리한 장수', s:[80,62,84,64], t:'S', p:'wangping' },

    // 손권 세력
    sunquan:   { name:'손권', hanzi:'孫權', title:'벽안의 영주', s:[68,80,84,90], t:'I', p:'sunquan' },
    zhouyu:    { name:'주유', hanzi:'周瑜', title:'미주랑', s:[70,98,96,92], t:'A', p:'zhouyu' },
    taishici:  { name:'태사자', hanzi:'太史慈', title:'신의의 무장', s:[94,60,88,80], t:'C', p:'taishici' },
    huanggai:  { name:'황개', hanzi:'黃蓋', title:'노장', s:[84,56,80,66], t:'S', p:'huanggai' },
    lingtong:  { name:'능통', hanzi:'凌統', title:'청년 장수', s:[88,50,80,64], t:'C', p:'lingtong' },
    ganning:   { name:'감녕', hanzi:'甘寧', title:'금범', s:[92,58,86,70], t:'C', p:'ganning' },
    xusheng:   { name:'서성', hanzi:'徐盛', title:'은성', s:[80,60,82,64], t:'S', p:'xusheng' },
    lvmeng:    { name:'여몽', hanzi:'呂蒙', title:'오하아몽', s:[88,84,90,76], t:'S', p:'lvmeng' },
    luxun:     { name:'육손', hanzi:'陸遜', title:'유약한 서생', s:[68,96,94,86], t:'A', p:'luxun' },
    sunjian:   { name:'손견', hanzi:'孫堅', title:'호랑이', s:[93,64,90,82], t:'C', p:'sunjian' },
    sunce:     { name:'손책', hanzi:'孫策', title:'소패왕', s:[94,68,90,86], t:'C', p:'sunce' },
    zhoutai:   { name:'주태', hanzi:'周泰', title:'불굴의 장수', s:[90,40,78,60], t:'I', p:'zhoutai' },
    handang:   { name:'한당', hanzi:'韓當', title:'노익장', s:[84,56,80,62], t:'C', p:'handang' },
    panzhang:  { name:'반장', hanzi:'潘璋', title:'과감한 장수', s:[86,46,78,58], t:'I', p:'panzhang' },
    chengpu:   { name:'정보', hanzi:'程普', title:'원로', s:[82,56,80,64], t:'S', p:'chengpu' },
    zhangzhao: { name:'장소', hanzi:'張昭', title:'강표의 문장', s:[30,88,76,84], t:'A', p:'zhangzhao' },
    zhugejin:  { name:'제갈근', hanzi:'諸葛瑾', title:'큰아들', s:[50,88,80,82], t:'A', p:'zhugejin' },
    dingfeng:  { name:'정봉', hanzi:'丁奉', title:'추방', s:[86,44,76,56], t:'I', p:'dingfeng' },

    // 여포 세력
    lvbu:      { name:'여포', hanzi:'呂布', title:'천하무쌍', s:[100,26,88,36], t:'C', p:'lvbu', weapon:'fangtian', mount:'chitu' },
    chenggong: { name:'진궁', hanzi:'陳宮', title:'지략가', s:[50,94,88,76], t:'A', p:'chenggong' },
    gaoshun:   { name:'고순', hanzi:'高順', title:'함진영', s:[92,56,88,58], t:'S', p:'gaoshun' },
    houjin:    { name:'후성', hanzi:'侯成', title:'여포의 부장', s:[80,40,72,48], t:'I', p:'houjin' },
    weixu:     { name:'위속', hanzi:'魏續', title:'여포의 부장', s:[76,50,74,55], t:'S', p:'weixu' },

    // 원소 세력
    yuanshao:  { name:'원소', hanzi:'袁紹', title:'사세삼공', s:[68,74,86,90], t:'I', p:'yuanshao' },
    yanliang:  { name:'안량', hanzi:'顏良', title:'하북의 명장', s:[92,40,80,56], t:'C', p:'yanliang' },
    wenchou:   { name:'문추', hanzi:'文醜', title:'하북의 명장', s:[90,40,80,54], t:'C', p:'wenchou' },
    shenpei:   { name:'심배', hanzi:'審配', title:'충절의 신하', s:[58,84,78,70], t:'A', p:'shenpei' },
    tianfeng:  { name:'전풍', hanzi:'田豐', title:'강직한 지사', s:[40,92,82,70], t:'A', p:'tianfeng' },
    zhanghe:   { name:'장합', hanzi:'張郃', title:'교묘한 장수', s:[88,78,90,72], t:'S', p:'zhanghe' },
    gaolan:    { name:'고람', hanzi:'高覽', title:'하북의 장수', s:[80,54,78,58], t:'S', p:'gaolan' },
    guotu:     { name:'곽도', hanzi:'郭圖', title:'권모가', s:[30,84,70,52], t:'A', p:'guotu' },

    // 유표 세력
    liubiao:   { name:'유표', hanzi:'劉表', title:'팔준', s:[56,76,80,88], t:'I', p:'liubiao' },
    caimao:    { name:'채모', hanzi:'蔡瑁', title:'형주 수군 대장', s:[76,58,78,58], t:'C', p:'caimao' },
    kuailiang: { name:'괴량', hanzi:'蒯良', title:'형주의 지략', s:[30,88,78,76], t:'A', p:'kuailiang' },
    kuaiyue:   { name:'괴월', hanzi:'蒯越', title:'형주의 지략', s:[34,86,78,74], t:'A', p:'kuaiyue' },
    wenpin:    { name:'문빙', hanzi:'文聘', title:'형주의 수호자', s:[82,60,82,66], t:'S', p:'wenpin' },
    huangzu:   { name:'황조', hanzi:'黃祖', title:'강하의 태수', s:[78,60,80,60], t:'S', p:'huangzu' },

    // 유장 · 장로 세력
    liuzhang:  { name:'유장', hanzi:'劉璋', title:'암약한 군주', s:[42,68,72,78], t:'I', p:'liuzhang' },
    zhangren:  { name:'장임', hanzi:'張任', title:'서촉의 명장', s:[78,64,80,66], t:'S', p:'zhangren' },
    yanan:     { name:'엄안', hanzi:'嚴顏', title:'노익장', s:[86,68,82,70], t:'S', p:'yanan' },
    lengbao:   { name:'냉포', hanzi:'冷苞', title:'서천의 장수', s:[80,56,78,52], t:'S', p:'lengbao' },
    liyan:     { name:'이엄', hanzi:'李嚴', title:'방어의 명수', s:[76,70,80,60], t:'I', p:'liyan' },
    zhanglu:   { name:'장로', hanzi:'張魯', title:'오두미도', s:[48,64,74,76], t:'I', p:'zhanglu' },
    yangren:   { name:'양임', hanzi:'楊任', title:'한중의 장수', s:[72,62,76,58], t:'S', p:'yangren' },
    yanpu:     { name:'염포', hanzi:'閻圃', title:'한중의 모사', s:[30,84,72,66], t:'A', p:'yanpu' },
    zhangwei:  { name:'장위', hanzi:'張衛', title:'장로의 동생', s:[82,60,80,62], t:'C', p:'zhangwei' },

    // 마등 세력
    mateng:    { name:'마등', hanzi:'馬騰', title:'서량의 호랑이', s:[88,60,86,80], t:'C', p:'mateng' },
    pangde:    { name:'방덕', hanzi:'龐德', title:'백마장군', s:[94,66,88,68], t:'S', p:'pangde' },

    // 원술 · 공손 · 사섭 (v1.1 추가 세력)
    yuanshu:   { name:'원술', hanzi:'袁術', title:'중가의 야심', s:[70,68,76,72], t:'I', p:'yuanshu' },
    jiling:    { name:'기령', hanzi:'紀靈', title:'원술의 대장', s:[82,48,76,50], t:'S', p:'jiling' },
    zhangxun:  { name:'장훈', hanzi:'張勳', title:'원술의 장수', s:[78,52,74,52], t:'I', p:'zhangxun' },
    gongsundu: { name:'공손도', hanzi:'公孫度', title:'요동의 패자', s:[72,74,80,72], t:'S', p:'gongsunyue' },
    gongsunkang:{ name:'공손강', hanzi:'公孫康', title:'요동의 후계자', s:[74,70,78,66], t:'C', p:'yangang' },
    shixie:    { name:'사섭', hanzi:'士燮', title:'교주의 태수', s:[48,78,76,80], t:'I', p:'shixie' },

    // v1.1 보강 장수
    zhanghong: { name:'장굉', hanzi:'張紘', title:'강동의 문장', s:[30,86,74,82], t:'A', p:'zhanghong' },
    quancong:  { name:'전종', hanzi:'全琮', title:'용장', s:[76,66,78,70], t:'S', p:'quancong' },
    zhuran:    { name:'주연', hanzi:'朱然', title:'불굴의 장수', s:[82,56,80,66], t:'S', p:'zhuran' },
    lingcao:   { name:'능조', hanzi:'凌操', title:'선등', s:[84,44,76,54], t:'C', p:'lingcao' },
    caozhen:   { name:'조진', hanzi:'曹眞', title:'위의 명장', s:[86,62,84,70], t:'S', p:'caozhen' },
    manchong:  { name:'만총', hanzi:'滿寵', title:'엄정한 태수', s:[74,88,82,72], t:'A', p:'manchong' },
    jianyong:  { name:'간옹', hanzi:'簡雍', title:'유비의 오랜 벗', s:[30,72,70,84], t:'A', p:'jianyong' },
    sunqian:   { name:'손건', hanzi:'孫乾', title:'설객', s:[32,74,72,86], t:'A', p:'sunqian' },
    huatuo:    { name:'화타', hanzi:'華佗', title:'신의', s:[8,72,24,86], t:'A', p:'huatuo' },

    // 재야
    gongsunzan:{ name:'공손찬', hanzi:'公孫瓚', title:'백마 의종', s:[84,60,84,70], t:'C', p:'gongsunzan' },
    huaxiong:  { name:'화웅', hanzi:'華雄', title:'관서의 호걸', s:[92,30,78,40], t:'S', p:'huaxiong' },

    // ---- v1.7 신규 장수 60명 (184~227) ----
    hejin: { name:'하진', hanzi:'何進', title:'대장군', s:[72, 54, 78, 66], t:'I', p:'hejin' },
    hemao: { name:'하묘', hanzi:'何苗', title:'하진의 동생', s:[60, 46, 70, 66], t:'I', p:'hemao' },
    luzhi: { name:'노식', hanzi:'盧植', title:'북해의 대유', s:[58, 90, 84, 82], t:'I', p:'luzhi' },
    huangfusong: { name:'황보숭', hanzi:'皇甫嵩', title:'한실의 명장', s:[86, 82, 92, 78], t:'I', p:'huangfusong' },
    zhujun: { name:'주준', hanzi:'朱儁', title:'의병의 명장', s:[80, 74, 86, 72], t:'S', p:'zhujun' },
    wangyun: { name:'왕윤', hanzi:'王允', title:'사도', s:[46, 88, 76, 86], t:'A', p:'wangyun' },
    dingyuan: { name:'정원', hanzi:'丁原', title:'병주자사', s:[74, 52, 80, 70], t:'C', p:'dingyuan' },
    caiyong: { name:'채옹', hanzi:'蔡邕', title:'문장의 종사', s:[20, 90, 44, 86], t:'A', p:'caiyong' },
    zhongyao: { name:'종요', hanzi:'鍾繇', title:'위의 태부', s:[44, 86, 80, 84], t:'A', p:'zhongyao' },
    liuyu: { name:'유우', hanzi:'劉虞', title:'한실의 종친', s:[54, 74, 78, 86], t:'I', p:'liuyu' },
    yangbiao: { name:'양표', hanzi:'楊彪', title:'한실의 원로', s:[40, 80, 72, 82], t:'A', p:'yangbiao' },
    kongrong: { name:'공융', hanzi:'孔融', title:'북해상', s:[26, 86, 62, 88], t:'A', p:'kongrong' },
    zhangjue: { name:'장각', hanzi:'張角', title:'대현량사', s:[36, 94, 84, 98], t:'A', p:'zhangjue' },
    zhangbao: { name:'장보', hanzi:'張寶', title:'인공장군', s:[78, 58, 80, 70], t:'I', p:'zhangbao' },
    zhangliang: { name:'장량', hanzi:'張梁', title:'인지장군', s:[82, 50, 78, 64], t:'I', p:'zhangliang' },
    zhangmancheng: { name:'장만성', hanzi:'張曼成', title:'남양의 황건', s:[80, 44, 76, 56], t:'I', p:'zhangmancheng' },
    bocai: { name:'파재', hanzi:'波才', title:'영천의 황건', s:[78, 48, 78, 60], t:'I', p:'bocai' },
    dongzhuo: { name:'동탁', hanzi:'董卓', title:'서량의 폭군', s:[88, 60, 90, 38], t:'C', p:'dongzhuo' },
    lijue: { name:'이각', hanzi:'李傕', title:'서량의 교장', s:[86, 46, 80, 48], t:'C', p:'lijue' },
    guosi: { name:'곽사', hanzi:'郭汜', title:'서량의 교장', s:[82, 44, 78, 46], t:'S', p:'guosi' },
    gongsunyue: { name:'공손월', hanzi:'公孫越', title:'공손찬의 동생', s:[74, 50, 76, 58], t:'C', p:'gyue' },
    yangang: { name:'엄강', hanzi:'嚴綱', title:'백마의 장수', s:[78, 48, 78, 56], t:'C', p:'ygang' },
    taogian: { name:'도겸', hanzi:'陶謙', title:'서주의 원로', s:[52, 64, 70, 78], t:'I', p:'taogian' },
    liuyan: { name:'유언', hanzi:'劉焉', title:'익주의 목', s:[44, 72, 74, 76], t:'I', p:'liuyan' },
    shiyi: { name:'사일', hanzi:'士壹', title:'교지의 태수', s:[60, 60, 68, 66], t:'S', p:'shiyi' },
    zhuzhi: { name:'주치', hanzi:'朱治', title:'손견의 노장', s:[74, 60, 80, 70], t:'S', p:'zhuzhi' },
    caopi: { name:'조비', hanzi:'曹丕', title:'위의 문제', s:[70, 84, 82, 86], t:'I', p:'caopi' },
    caozhang: { name:'조창', hanzi:'曹彰', title:'황수호', s:[92, 48, 84, 64], t:'C', p:'caozhang' },
    caorui: { name:'조예', hanzi:'曹叡', title:'위의 명제', s:[58, 86, 84, 80], t:'I', p:'caorui' },
    liushan: { name:'유선', hanzi:'劉禪', title:'촉의 후주', s:[20, 52, 46, 70], t:'I', p:'liushan' },
    haozhao: { name:'학소', hanzi:'郝昭', title:'진창의 수호자', s:[84, 80, 86, 64], t:'S', p:'haozhao' },
    liaohua: { name:'요화', hanzi:'廖化', title:'촉의 노장', s:[76, 64, 80, 68], t:'S', p:'liaohua' },
    zhuhuan: { name:'주환', hanzi:'朱桓', title:'오의 명장', s:[86, 68, 86, 72], t:'S', p:'zhuheng' },
    buzhi: { name:'보즐', hanzi:'步騭', title:'오의 중신', s:[62, 82, 80, 74], t:'I', p:'buzhi' },
    yangsong: { name:'양송', hanzi:'楊松', title:'한중의 참신', s:[24, 70, 50, 40], t:'A', p:'yangsong' },
    feiyi: { name:'비의', hanzi:'費禕', title:'촉의 재상', s:[46, 88, 82, 86], t:'A', p:'feiyi' },
    dongyun: { name:'동윤', hanzi:'董允', title:'촉의 양실', s:[38, 84, 76, 80], t:'A', p:'dongyun' },
    jiangwan: { name:'장완', hanzi:'蔣琬', title:'촉의 승상', s:[40, 88, 82, 84], t:'A', p:'zhangwan' },
    guohuai: { name:'곽회', hanzi:'郭淮', title:'위의 변방 명장', s:[80, 80, 86, 66], t:'C', p:'guohuai' },
    zhugeke: { name:'제갈각', hanzi:'諸葛恪', title:'오의 총명한 후계', s:[72, 86, 84, 72], t:'A', p:'zhugeke' },
    menghuo: { name:'맹획', hanzi:'孟獲', title:'남중의 왕', s:[86, 50, 80, 76], t:'I', p:'menghuo' },
    caoxiu: { name:'조휴', hanzi:'曹休', title:'위의 종실 대장', s:[82, 66, 88, 70], t:'C', p:'caoxiu' },
    xiahoumao: { name:'하후무', hanzi:'夏侯楙', title:'안서장군', s:[56, 50, 66, 60], t:'C', p:'xiahoumao' },
    chenqun: { name:'진군', hanzi:'陳群', title:'위의 상서', s:[40, 88, 82, 84], t:'A', p:'chenqun' },
    tianyu: { name:'전예', hanzi:'田豫', title:'북강의 수호자', s:[80, 78, 86, 70], t:'S', p:'tianyu' },
    qianzhao: { name:'견초', hanzi:'牽招', title:'병주의 수호자', s:[78, 72, 84, 68], t:'C', p:'qianzhao' },
    liuye: { name:'유엽', hanzi:'劉曄', title:'위의 책사', s:[36, 88, 76, 74], t:'A', p:'liuye' },
    wanglang: { name:'왕랑', hanzi:'王朗', title:'위의 사도', s:[24, 84, 70, 84], t:'A', p:'wanglang' },
    huaxin: { name:'화흠', hanzi:'華歆', title:'위의 태위', s:[30, 82, 74, 84], t:'A', p:'huaxin' },
    jiakui: { name:'가규', hanzi:'賈逵', title:'예주의 명신', s:[56, 84, 82, 78], t:'I', p:'jiakui' },
    xiahouba: { name:'하후패', hanzi:'夏侯霸', title:'하후연의 아들', s:[86, 62, 84, 68], t:'C', p:'xiahouba' },
    wangling: { name:'왕릉', hanzi:'王凌', title:'위의 태위', s:[74, 78, 84, 70], t:'I', p:'wangling' },
    xumiao: { name:'서막', hanzi:'徐邈', title:'양주의 태수', s:[56, 80, 76, 74], t:'I', p:'xumiao' },
    jiangji: { name:'장제', hanzi:'蔣濟', title:'위의 태위', s:[46, 84, 78, 76], t:'A', p:'jiangji' },
    lvdai: { name:'여대', hanzi:'呂岱', title:'교주의 정무', s:[78, 78, 86, 72], t:'S', p:'lvdai' },
    guyong: { name:'고옹', hanzi:'顧雍', title:'오의 승상', s:[30, 86, 76, 84], t:'A', p:'guyong' },
    heqi: { name:'하제', hanzi:'賀齊', title:'산월의 토벌자', s:[80, 70, 84, 68], t:'S', p:'heqi' },
    lvfan: { name:'여범', hanzi:'呂範', title:'오의 대사마', s:[74, 72, 82, 74], t:'S', p:'lvfan' },
    zhangwen: { name:'장온', hanzi:'張溫', title:'오의 명사', s:[44, 84, 70, 84], t:'A', p:'zhangwen' },
    dengai: { name:'등애', hanzi:'鄧艾', title:'태산의 명장', s:[88, 90, 94, 70], t:'C', p:'dengai' }
  };

  // ---- 거점 30 (v1.1) ----
  // x,y: 1400×1100 논리 지도 좌표 · 단일 연결 그래프(고립 0곳)
  const CITIES = [
    { id:'yangping', name:'양평',  hanzi:'襄平', x:1285, y:150,  terrain:'요동', maxT:5500, a:54, c:48, o:68 },
    { id:'beiping',  name:'북평',  hanzi:'北平', x:1120, y:225,  terrain:'평원', maxT:6000, a:52, c:48, o:70 },
    { id:'ji',       name:'계',    hanzi:'薊',   x:1010, y:160,  terrain:'평원', maxT:6500, a:58, c:56, o:70 },
    { id:'nanpi',    name:'남피',  hanzi:'南皮', x:980,  y:320,  terrain:'평원', maxT:7000, a:64, c:60, o:70 },
    { id:'ye',       name:'업',    hanzi:'鄴',   x:800,  y:335,  terrain:'평원', maxT:9000, a:66, c:62, o:72 },
    { id:'jinyang',  name:'진양',  hanzi:'晉陽', x:620,  y:270,  terrain:'산악', maxT:7000, a:56, c:54, o:68 },
    { id:'fuyang',   name:'복양',  hanzi:'濮陽', x:935,  y:440,  terrain:'평원', maxT:7500, a:62, c:60, o:68 },
    { id:'chenliu',  name:'진류',  hanzi:'陳留', x:790,  y:440,  terrain:'중원', maxT:7500, a:64, c:60, o:70 },
    { id:'luoyang',  name:'낙양',  hanzi:'洛陽', x:574,  y:438,  terrain:'중원', maxT:8500, a:62, c:66, o:68 },
    { id:'changAn',  name:'장안',  hanzi:'長安', x:400,  y:420,  terrain:'관중', maxT:8500, a:60, c:64, o:66 },
    { id:'tianshui', name:'천수',  hanzi:'天水', x:265,  y:485,  terrain:'산악', maxT:6000, a:50, c:46, o:66 },
    { id:'xiliang',  name:'서량',  hanzi:'西涼', x:115,  y:350,  terrain:'사막', maxT:5500, a:44, c:52, o:64 },
    { id:'hanzhong', name:'한중',  hanzi:'漢中', x:335,  y:605,  terrain:'산악', maxT:6500, a:54, c:46, o:68 },
    { id:'xuchang',  name:'허창',  hanzi:'許昌', x:726,  y:548,  terrain:'중원', maxT:9000, a:68, c:66, o:74 },
    { id:'wan',      name:'완',    hanzi:'宛',   x:540,  y:602,  terrain:'평원', maxT:7000, a:62, c:58, o:68 },
    { id:'xuzhou',   name:'서주',  hanzi:'徐州', x:1115, y:470,  terrain:'평원', maxT:7000, a:60, c:58, o:70 },
    { id:'shouchun', name:'수춘',  hanzi:'壽春', x:940,  y:580,  terrain:'평원', maxT:7000, a:58, c:60, o:64 },
    { id:'xiangyang',name:'양양',  hanzi:'襄陽', x:702,  y:666,  terrain:'평원', maxT:8000, a:64, c:64, o:72 },
    { id:'jiangling',name:'강릉',  hanzi:'江陵', x:594,  y:766,  terrain:'수로', maxT:7000, a:62, c:60, o:68 },
    { id:'jiangxia', name:'강하',  hanzi:'江夏', x:828,  y:710,  terrain:'수로', maxT:6500, a:58, c:54, o:66 },
    { id:'wuling',   name:'무릉',  hanzi:'武陵', x:470,  y:855,  terrain:'산악', maxT:5500, a:58, c:46, o:68 },
    { id:'changsha', name:'장사',  hanzi:'長沙', x:715,  y:860,  terrain:'산악', maxT:6500, a:60, c:54, o:66 },
    { id:'chengdu',  name:'성도',  hanzi:'成都', x:165,  y:745,  terrain:'분지', maxT:8500, a:72, c:66, o:74 },
    { id:'jiangzhou',name:'강주',  hanzi:'江州', x:335,  y:805,  terrain:'산악', maxT:6000, a:54, c:50, o:68 },
    { id:'jianning', name:'건녕',  hanzi:'建寧', x:185,  y:955,  terrain:'산악', maxT:5000, a:50, c:42, o:64 },
    { id:'jianye',   name:'건업',  hanzi:'建業', x:1060, y:635,  terrain:'수로', maxT:8500, a:68, c:70, o:74 },
    { id:'wu',       name:'오',    hanzi:'吳',   x:1165, y:725,  terrain:'수로', maxT:7500, a:66, c:68, o:72 },
    { id:'kuaiji',   name:'회계',  hanzi:'會稽', x:1218, y:838,  terrain:'해안', maxT:6500, a:62, c:64, o:70 },
    { id:'nanhai',   name:'남해',  hanzi:'南海', x:830,  y:1005, terrain:'교주', maxT:5500, a:56, c:58, o:68 },
    { id:'jiaozhi',  name:'교지',  hanzi:'交趾', x:465,  y:1000, terrain:'교주', maxT:5000, a:54, c:52, o:66 }
  ];
  const CITY_NEIGHBORS = {
    yangping:['beiping'],
    beiping:['yangping','ji','nanpi'],
    ji:['beiping','nanpi'],
    nanpi:['beiping','ji','ye','fuyang'],
    ye:['nanpi','jinyang','fuyang','chenliu'],
    jinyang:['ye','luoyang'],
    fuyang:['nanpi','ye','chenliu','xuzhou','shouchun'],
    chenliu:['ye','fuyang','luoyang','xuchang'],
    luoyang:['jinyang','chenliu','changAn','xuchang','wan'],
    changAn:['luoyang','tianshui','hanzhong'],
    tianshui:['xiliang','changAn','hanzhong'],
    xiliang:['tianshui'],
    hanzhong:['changAn','tianshui','chengdu','wan'],
    xuchang:['chenliu','luoyang','wan','xiangyang','shouchun'],
    wan:['luoyang','xuchang','hanzhong','xiangyang'],
    xuzhou:['fuyang','shouchun'],
    shouchun:['fuyang','xuchang','xuzhou','jiangxia','jianye'],
    xiangyang:['xuchang','wan','jiangling','jiangxia'],
    jiangling:['xiangyang','jiangxia','wuling','changsha','jiangzhou'],
    jiangxia:['shouchun','xiangyang','jiangling','changsha'],
    wuling:['jiangling','jiangzhou','changsha','jiaozhi'],
    changsha:['jiangling','jiangxia','wuling','nanhai'],
    chengdu:['hanzhong','jiangzhou','jianning'],
    jiangzhou:['chengdu','jianning','wuling','jiangling'],
    jianning:['chengdu','jiangzhou','jiaozhi'],
    jianye:['shouchun','wu'],
    wu:['jianye','kuaiji'],
    kuaiji:['wu'],
    nanhai:['changsha','jiaozhi'],
    jiaozhi:['wuling','jianning','nanhai']
  };

  // ---- 세력 ----
  const FACTIONS = {
    caocao:   { name:'조조군', short:'위', ruler:'caocao', color:'#2e6fd0', light:'#7ab8ff', dark:'#16335f', emblem:'魏' },
    liubei:   { name:'유비군', short:'촉', ruler:'liubei', color:'#2f9e6b', light:'#7fe0b0', dark:'#123c2a', emblem:'蜀' },
    sunquan:  { name:'손권군', short:'오', ruler:'sunquan', color:'#d0452f', light:'#ff8a66', dark:'#5a1710', emblem:'吳' },
    sunce:    { name:'손책군', short:'오', ruler:'sunce', color:'#d0452f', light:'#ff8a66', dark:'#5a1710', emblem:'吳' },
    lvbu:     { name:'여포군', short:'여', ruler:'lvbu', color:'#a02a8a', light:'#ff7ad9', dark:'#3d0c34', emblem:'呂' },
    yuanshao: { name:'원소군', short:'원', ruler:'yuanshao', color:'#d4a017', light:'#ffe08a', dark:'#54400a', emblem:'袁' },
    liubiao:  { name:'유표군', short:'표', ruler:'liubiao', color:'#3f8f9c', light:'#9fe0e8', dark:'#10353a', emblem:'表' },
    liuzhang: { name:'유장군', short:'장', ruler:'liuzhang', color:'#996a2c', light:'#e8c07a', dark:'#3c2a0e', emblem:'璋' },
    zhanglu:  { name:'장로군', short:'로', ruler:'zhanglu', color:'#7a5ea8', light:'#c7a9ff', dark:'#2c2144', emblem:'魯' },
    mateng:   { name:'마등군', short:'마', ruler:'mateng', color:'#b0652a', light:'#ffb27a', dark:'#45250d', emblem:'馬' },
    gongsun:  { name:'공손군', short:'공', ruler:'gongsundu', color:'#5b7f8c', light:'#a8d4e0', dark:'#1d3238', emblem:'公' },
    yuanshu:  { name:'원술군', short:'술', ruler:'yuanshu', color:'#8a9a2e', light:'#d4e07a', dark:'#333a0e', emblem:'術' },
    shixie:   { name:'사섭군', short:'사', ruler:'shixie', color:'#7d8f6a', light:'#cfe0b8', dark:'#2c3824', emblem:'士' },
    // v1.7: 신규 세력(184·190·227)
    han: { name:'한실', short:'한', ruler:'hejin', color:'#b8862b', light:'#ffe08a', dark:'#4a3a10', emblem:'漢' },
    yellowturban: { name:'황건적', short:'황', ruler:'zhangjue', color:'#e2cf46', light:'#fff7a8', dark:'#5c5410', emblem:'黃' },
    dongzhuo: { name:'동탁군', short:'동', ruler:'dongzhuo', color:'#7a3f8f', light:'#d0a0ff', dark:'#2e1638', emblem:'董' },
    gongsunzan: { name:'공손찬군', short:'찬', ruler:'gongsunzan', color:'#5b7f8c', light:'#a8d4e0', dark:'#1d3238', emblem:'瓚' },
    taogian: { name:'도겸군', short:'겸', ruler:'taogian', color:'#c08a3e', light:'#ffd8a0', dark:'#4a3010', emblem:'謙' },
    liuyan: { name:'유언군', short:'언', ruler:'liuyan', color:'#8a5a3a', light:'#e8b890', dark:'#38200e', emblem:'焉' },
    sunjian: { name:'손견군', short:'견', ruler:'sunjian', color:'#d0452f', light:'#ff8a66', dark:'#5a1710', emblem:'孫' },
    wei: { name:'위', short:'위', ruler:'caorui', color:'#2e6fd0', light:'#7ab8ff', dark:'#16335f', emblem:'魏' },
    shu: { name:'촉한', short:'촉', ruler:'liushan', color:'#2f9e6b', light:'#7fe0b0', dark:'#123c2a', emblem:'蜀' }
  };

  // ---- 시나리오 7종 (v1.7: 184·190·194·200·208·219·227) ----
  //  · factions: 첫 거점이 수도 · officers[0]이 군주 · garrison(명시 주둔) → 나머지는 빈 거점에 자동 분배
  //  · free: 재야 장수 {id, city} · wars/allies: 시작 외교 상태
  const SCENARIOS = {
    s184: {
      id:'s184', name:'184년 2월 · 황건의 난', short:'황건의 난', year:184, month:2,
      desc:'창천에 반기를 든 황건의 물결. 대장군 하진의 한실과 대현량사 장각의 황건적이 맞선다.',
      factions: {
        han: { cities:['luoyang','jinyang','chenliu','changAn','hanzhong','xiangyang','jiangling','jiangxia','wuling','changsha','chengdu','jiangzhou','jianning','nanhai','jiaozhi'], gold:1800, food:8000,
          officers:['hejin','hemao','wangyun','caiyong','yangbiao','kongrong','yuanshao','yuanshu','luzhi','huangfusong','zhujun','dingyuan','liubiao','liuyan','taogian','zhongyao','liuyu','shixie'],
          garrison:{luoyang:['hejin','hemao','wangyun','caiyong'], jinyang:['dingyuan'], chenliu:['yuanshao'], changAn:['zhongyao'], hanzhong:['liuyan'], xiangyang:['liubiao'], jiangling:['huangfusong'], jiangxia:['zhujun'], wuling:['luzhi'], changsha:['taogian'], chengdu:['liuyu'], jiangzhou:['kongrong'], jianning:['yangbiao'], nanhai:['yuanshu'], jiaozhi:['shixie']} },
        yellowturban: { cities:['ye','nanpi','fuyang','wan'], gold:1000, food:6000,
          officers:['zhangjue','zhangbao','zhangliang','zhangmancheng','bocai'],
          garrison:{ye:['zhangjue','zhangliang'], nanpi:['zhangbao'], fuyang:['bocai'], wan:['zhangmancheng']} },
        caocao: { cities:['xuchang'], gold:500, food:2200,
          officers:['caocao','xiahoudun','caoren','caohong','xiahouyuan'],
          garrison:{xuchang:['caocao','xiahoudun','caoren','caohong','xiahouyuan']} },
        liubei: { cities:['ji'], gold:500, food:2200,
          officers:['liubei','guanyu','zhangfei','jianyong'],
          garrison:{ji:['liubei','guanyu','zhangfei','jianyong']} },
        sunjian: { cities:['wu','jianye','kuaiji','xuzhou','shouchun'], gold:900, food:3600,
          officers:['sunjian','chengpu','huanggai','handang','zhuzhi'],
          garrison:{wu:['sunjian'], jianye:['chengpu'], kuaiji:['huanggai'], xuzhou:['handang'], shouchun:['zhuzhi']} },
        gongsunzan: { cities:['yangping','beiping'], gold:700, food:2800,
          officers:['gongsunzan','gongsunyue','yangang'],
          garrison:{yangping:['gongsunzan'], beiping:['gongsunyue','yangang']} },
        dongzhuo: { cities:['tianshui'], gold:600, food:2600,
          officers:['dongzhuo','lijue','guosi','huaxiong'],
          garrison:{tianshui:['dongzhuo','lijue','guosi','huaxiong']} },
        mateng: { cities:['xiliang'], gold:500, food:2200,
          officers:['mateng','pangde'],
          garrison:{xiliang:['mateng','pangde']} },
      },
      cityTune: {
        yangping:{t:2800}, beiping:{t:3000}, ji:{t:2200}, nanpi:{t:3400}, ye:{t:5000}, jinyang:{t:3000},
        fuyang:{t:3200}, chenliu:{t:3200}, luoyang:{t:5600}, changAn:{t:4200}, tianshui:{t:2800}, xiliang:{t:2600},
        hanzhong:{t:2600}, xuchang:{t:2600}, wan:{t:3000}, xuzhou:{t:3000}, shouchun:{t:2800}, xiangyang:{t:3400},
        jiangling:{t:3000}, jiangxia:{t:2800}, wuling:{t:2200}, changsha:{t:2600}, chengdu:{t:3600}, jiangzhou:{t:2400},
        jianning:{t:2000}, jianye:{t:2800}, wu:{t:3000}, kuaiji:{t:2600}, nanhai:{t:2000}, jiaozhi:{t:2000}
      },
      wars: [['han','yellowturban'], ['yellowturban','caocao'], ['yellowturban','liubei'], ['yellowturban','sunjian'], ['yellowturban','gongsunzan']],
      allies: [],
      free: [
        { id:'huatuo', city:'xuzhou' }, { id:'zhaoyun', city:'jinyang' }, { id:'zhangliao', city:'jinyang' },
        { id:'taishici', city:'fuyang' }, { id:'huangzhong', city:'xiangyang' }, { id:'zhanghe', city:'ye' },
        { id:'yuejin', city:'chenliu' }, { id:'yujin', city:'chenliu' }, { id:'dianwei', city:'chenliu' },
        { id:'chengyu', city:'chenliu' }, { id:'xunyu', city:'xuchang' }, { id:'xunyou', city:'xuchang' },
        { id:'jiaxu', city:'tianshui' }, { id:'mizhu', city:'xuzhou' }, { id:'sunqian', city:'fuyang' }
      ],
      playable: ['han','yellowturban','caocao','liubei','sunjian','gongsunzan','dongzhuo','mateng']
    },
    s190: {
      id:'s190', name:'190년 1월 · 반동탁 연합', short:'반동탁 연합', year:190, month:1,
      desc:'동탁이 낙양을 장악했다. 원소·조조·손견 등 열두 제후가 반동탁의 깃발을 든다.',
      factions: {
        dongzhuo: { cities:['luoyang','changAn','jinyang'], gold:1800, food:7000,
          officers:['dongzhuo','lvbu','zhangliao','gaoshun','huaxiong','lijue','guosi','wangyun'],
          garrison:{luoyang:['dongzhuo','lvbu','huaxiong','zhangliao'], changAn:['wangyun','gaoshun'], jinyang:['lijue','guosi']} },
        yuanshao: { cities:['ye','nanpi'], gold:1200, food:4600,
          officers:['yuanshao','yanliang','wenchou','tianfeng','shenpei','guotu','gaolan','zhanghe'],
          garrison:{ye:['yuanshao','tianfeng','shenpei','guotu'], nanpi:['yanliang','wenchou','gaolan','zhanghe']} },
        caocao: { cities:['chenliu'], gold:800, food:3000,
          officers:['caocao','xiahoudun','caoren','caohong','xiahouyuan'],
          garrison:{chenliu:['caocao','xiahoudun','caoren','caohong','xiahouyuan']} },
        liubei: { cities:['fuyang'], gold:700, food:2800,
          officers:['liubei','guanyu','zhangfei','jianyong'],
          garrison:{fuyang:['liubei','guanyu','zhangfei','jianyong']} },
        sunjian: { cities:['changsha','jianye','wu','kuaiji'], gold:1000, food:4000,
          officers:['sunjian','sunce','zhouyu','chengpu','huanggai','handang','zhuzhi'],
          garrison:{changsha:['sunjian','zhuzhi'], jianye:['chengpu'], wu:['sunce','zhouyu'], kuaiji:['huanggai','handang']} },
        yuanshu: { cities:['wan','xuchang','shouchun'], gold:1100, food:4200,
          officers:['yuanshu','jiling','zhangxun'],
          garrison:{wan:['yuanshu'], xuchang:['jiling'], shouchun:['zhangxun']} },
        liubiao: { cities:['xiangyang','jiangling','jiangxia','wuling'], gold:1100, food:4400,
          officers:['liubiao','caimao','kuailiang','kuaiyue','wenpin','huangzu','huangzhong','weiyan'],
          garrison:{xiangyang:['liubiao','kuailiang','kuaiyue'], jiangling:['caimao','wenpin'], jiangxia:['huangzu'], wuling:['huangzhong','weiyan']} },
        taogian: { cities:['xuzhou'], gold:800, food:3200,
          officers:['taogian','mizhu'],
          garrison:{xuzhou:['taogian','mizhu']} },
        gongsunzan: { cities:['beiping','yangping','ji'], gold:900, food:3600,
          officers:['gongsunzan','gongsunyue','yangang'],
          garrison:{beiping:['gongsunzan'], yangping:['gongsunyue'], ji:['yangang']} },
        mateng: { cities:['xiliang','tianshui'], gold:600, food:2600,
          officers:['mateng','pangde','madai'],
          garrison:{xiliang:['mateng','madai'], tianshui:['pangde']} },
        liuyan: { cities:['chengdu','jiangzhou','jianning','hanzhong'], gold:1000, food:4400,
          officers:['liuyan','zhanglu','zhangwei','yangren','yanpu','zhangren','yanan','lengbao','liyan'],
          garrison:{chengdu:['liuyan','liyan','zhangren'], jiangzhou:['yanan'], jianning:['lengbao'], hanzhong:['zhanglu','zhangwei','yangren','yanpu']} },
        shixie: { cities:['jiaozhi','nanhai'], gold:500, food:2400,
          officers:['shixie','shiyi'],
          garrison:{jiaozhi:['shixie'], nanhai:['shiyi']} },
      },
      cityTune: {
        yangping:{t:2600}, beiping:{t:3200}, ji:{t:2800}, nanpi:{t:3600}, ye:{t:4200}, jinyang:{t:3200},
        fuyang:{t:2800}, chenliu:{t:3000}, luoyang:{t:5200}, changAn:{t:4600}, tianshui:{t:2400}, xiliang:{t:2400},
        hanzhong:{t:2600}, xuchang:{t:2800}, wan:{t:3600}, xuzhou:{t:3000}, shouchun:{t:2800}, xiangyang:{t:3600},
        jiangling:{t:2800}, jiangxia:{t:2800}, wuling:{t:2000}, changsha:{t:3400}, chengdu:{t:3400}, jiangzhou:{t:2200},
        jianning:{t:1800}, jianye:{t:2800}, wu:{t:3000}, kuaiji:{t:2600}, nanhai:{t:1800}, jiaozhi:{t:2000}
      },
      wars: [['dongzhuo','yuanshao'], ['dongzhuo','caocao'], ['dongzhuo','sunjian'], ['dongzhuo','yuanshu'], ['dongzhuo','gongsunzan'], ['dongzhuo','liubei']],
      allies: [],
      free: [
        { id:'zhaoyun', city:'jinyang' }, { id:'taishici', city:'fuyang' }, { id:'yuejin', city:'chenliu' },
        { id:'yujin', city:'chenliu' }, { id:'dianwei', city:'chenliu' }, { id:'chengyu', city:'chenliu' },
        { id:'chenggong', city:'chenliu' }, { id:'xunyu', city:'xuchang' }, { id:'xunyou', city:'xuchang' },
        { id:'guojia', city:'xuchang' }, { id:'xushu', city:'xuchang' }, { id:'jiaxu', city:'changAn' },
        { id:'huangfusong', city:'changAn' }, { id:'zhongyao', city:'changAn' }, { id:'yangbiao', city:'changAn' },
        { id:'caiyong', city:'luoyang' }, { id:'zhujun', city:'luoyang' }, { id:'sunqian', city:'fuyang' },
        { id:'kongrong', city:'fuyang' }, { id:'huatuo', city:'xuzhou' }, { id:'ganning', city:'jiangzhou' },
        { id:'liuyu', city:'ji' }, { id:'luzhi', city:'beiping' }
      ],
      playable: ['dongzhuo','yuanshao','caocao','liubei','sunjian','yuanshu','liubiao','taogian','gongsunzan','mateng','liuyan','shixie']
    },
    s194: {
      id:'s194', name:'194년 1월 · 군웅할거', short:'군웅할거', year:194, month:1,
      desc:'동탁이 죽고 천하는 길 잡이 없다. 조조·원소·여포·유비·손책이 야망을 불태운다.',
      factions: {
        caocao: { cities:['xuchang','chenliu','luoyang'], gold:1100, food:4200,
          officers:['caocao','xiahoudun','xiahouyuan','xuzhu','guojia','yuejin','yujin','xunyu','xunyou','caoren','caohong','dianwei'],
          garrison:{xuchang:['caocao','xunyu','xunyou','xuzhu'], chenliu:['xiahoudun','caoren','yuejin','dianwei'], luoyang:['xiahouyuan','caohong','yujin','guojia']} },
        liubei: { cities:['xuzhou'], gold:900, food:3600,
          officers:['liubei','guanyu','zhangfei','zhaoyun','mizhu','jianyong','sunqian'],
          garrison:{xuzhou:['liubei','guanyu','zhangfei','zhaoyun','mizhu','jianyong','sunqian']} },
        sunce: { cities:['jianye','wu','kuaiji'], gold:1000, food:4000,
          officers:['sunce','zhouyu','taishici','huanggai','zhoutai','chengpu','handang','panzhang','zhangzhao','zhugejin','zhanghong','lingcao'],
          garrison:{jianye:['sunce','zhouyu','zhangzhao','zhoutai','chengpu'], wu:['taishici','huanggai','lingcao','panzhang'], kuaiji:['handang','zhugejin','zhanghong']} },
        lvbu: { cities:['fuyang'], gold:700, food:2900,
          officers:['lvbu','chenggong','gaoshun','zhangliao','houjin','weixu'],
          garrison:{fuyang:['lvbu','chenggong','gaoshun','zhangliao','houjin','weixu']} },
        yuanshao: { cities:['ye','nanpi','ji','beiping','jinyang'], gold:1400, food:5400,
          officers:['yuanshao','yanliang','wenchou','shenpei','tianfeng','zhanghe','gaolan','guotu'],
          garrison:{ye:['yuanshao','tianfeng','shenpei','guotu'], nanpi:['yanliang'], ji:['wenchou'], beiping:['gaolan'], jinyang:['zhanghe']} },
        yuanshu: { cities:['shouchun'], gold:800, food:3200,
          officers:['yuanshu','jiling','zhangxun'],
          garrison:{shouchun:['yuanshu','jiling','zhangxun']} },
        liubiao: { cities:['xiangyang','wan','jiangling','jiangxia','changsha','wuling'], gold:1300, food:5600,
          officers:['liubiao','caimao','kuailiang','kuaiyue','wenpin','huangzu','ganning','huangzhong','weiyan'],
          garrison:{xiangyang:['liubiao','kuailiang'], wan:['wenpin'], jiangling:['caimao','kuaiyue'], jiangxia:['huangzu','ganning'], changsha:['huangzhong'], wuling:['weiyan']} },
        gongsun: { cities:['yangping'], gold:600, food:2600,
          officers:['gongsundu','gongsunkang'],
          garrison:{yangping:['gongsundu','gongsunkang']} },
        liuzhang: { cities:['chengdu','jiangzhou','jianning'], gold:900, food:4300,
          officers:['liuzhang','zhangren','yanan','lengbao','liyan'],
          garrison:{chengdu:['liuzhang','liyan'], jiangzhou:['yanan','lengbao'], jianning:['zhangren']} },
        zhanglu: { cities:['hanzhong'], gold:700, food:3000,
          officers:['zhanglu','yangren','yanpu','zhangwei'],
          garrison:{hanzhong:['zhanglu','yangren','yanpu','zhangwei']} },
        mateng: { cities:['xiliang','tianshui','changAn'], gold:600, food:2400,
          officers:['mateng','machao','pangde','madai'],
          garrison:{xiliang:['mateng'], tianshui:['machao','madai'], changAn:['pangde']} },
        shixie: { cities:['jiaozhi','nanhai'], gold:500, food:2400,
          officers:['shixie','shiyi'],
          garrison:{jiaozhi:['shixie'], nanhai:['shiyi']} },
      },
      cityTune: {
        yangping:{t:2400}, beiping:{t:2600}, ji:{t:2600}, nanpi:{t:3200}, ye:{t:5200}, jinyang:{t:2800},
        fuyang:{t:3000}, chenliu:{t:3200}, luoyang:{t:2800}, changAn:{t:3000}, tianshui:{t:2000}, xiliang:{t:2200},
        hanzhong:{t:2400}, xuchang:{t:4600}, wan:{t:2800}, xuzhou:{t:4400}, shouchun:{t:2700}, xiangyang:{t:3600},
        jiangling:{t:2600}, jiangxia:{t:2400}, wuling:{t:2000}, changsha:{t:2200}, chengdu:{t:3400}, jiangzhou:{t:2200},
        jianning:{t:1800}, jianye:{t:3600}, wu:{t:2800}, kuaiji:{t:2600}, nanhai:{t:1600}, jiaozhi:{t:2000}
      },
      wars: [['caocao','lvbu'], ['yuanshu','liubei'], ['yuanshao','gongsun'], ['liubiao','yuanshu'], ['caocao','liubiao'], ['liuzhang','zhanglu'], ['liuzhang','liubiao'], ['mateng','zhanglu'], ['sunce','yuanshu']],
      allies: [],
      free: [
        { id:'pangtong', city:'xiangyang' }, { id:'xushu', city:'xiangyang' }, { id:'simayi', city:'luoyang' },
        { id:'fazheng', city:'chengdu' }, { id:'gongsunzan', city:'ji' }, { id:'lvmeng', city:'jianye' },
        { id:'xusheng', city:'kuaiji' }, { id:'huatuo', city:'xuzhou' }
      ],
      playable: ['caocao','liubei','sunce','lvbu','yuanshao','yuanshu','liubiao','gongsun','liuzhang','zhanglu','mateng','shixie']
    },
    s200: {
      id:'s200', name:'200년 1월 · 관도대전', short:'관도대전', year:200, month:1,
      desc:'원소와 조조가 황하를 사이에 두고 맞선다. 살아 있는 손책, 서주에서 봉기한 유비.',
      factions: {
        caocao: { cities:['xuchang','chenliu','luoyang','changAn','fuyang','wan','shouchun'], gold:1500, food:6200,
          officers:['caocao','xiahoudun','xiahouyuan','caoren','caohong','xuzhu','yuejin','lidian','yujin','xunyu','xunyou','jiaxu','chengyu','guojia','zhangliao','xuhuang','caozhen','manchong'],
          garrison:{xuchang:['caocao','xunyu','xunyou','guojia','jiaxu'], chenliu:['caoren','yuejin'], luoyang:['chengyu'], changAn:['xiahouyuan'], fuyang:['xiahoudun','lidian'], wan:['caohong','xuzhu','caozhen'], shouchun:['yujin','zhangliao','xuhuang','manchong']} },
        yuanshao: { cities:['ye','nanpi','ji','beiping','jinyang'], gold:1500, food:5600,
          officers:['yuanshao','yanliang','wenchou','tianfeng','shenpei','guotu','gaolan','zhanghe'],
          garrison:{ye:['yuanshao','tianfeng','shenpei','guotu'], nanpi:['yanliang'], ji:['wenchou'], beiping:['gaolan'], jinyang:['zhanghe']} },
        sunce: { cities:['jianye','wu','kuaiji'], gold:1000, food:4200,
          officers:['sunce','sunquan','zhouyu','taishici','huanggai','lvmeng','luxun','xusheng','chengpu','zhoutai','zhangzhao','handang','panzhang','zhugejin','zhanghong','lingcao','zhuran'],
          garrison:{jianye:['sunce','sunquan','zhouyu','zhangzhao','chengpu','zhoutai'], wu:['taishici','huanggai','lingcao','panzhang'], kuaiji:['lvmeng','luxun','xusheng','handang','zhugejin','zhanghong','zhuran']} },
        liubei: { cities:['xuzhou'], gold:800, food:3200,
          officers:['liubei','guanyu','zhangfei','zhaoyun','mizhu','jianyong','sunqian'],
          garrison:{xuzhou:['liubei','guanyu','zhangfei','zhaoyun','mizhu','jianyong','sunqian']} },
        liubiao: { cities:['xiangyang','jiangling','jiangxia','wuling','changsha'], gold:1100, food:4800,
          officers:['liubiao','caimao','kuailiang','kuaiyue','wenpin','huangzu','huangzhong','ganning','weiyan'],
          garrison:{xiangyang:['liubiao','kuailiang','kuaiyue'], jiangling:['caimao','wenpin'], jiangxia:['huangzu','ganning'], wuling:['huangzhong'], changsha:['weiyan']} },
        liuzhang: { cities:['chengdu','jiangzhou','jianning'], gold:900, food:4000,
          officers:['liuzhang','zhangren','yanan','lengbao','liyan'],
          garrison:{chengdu:['liuzhang','liyan'], jiangzhou:['yanan'], jianning:['zhangren','lengbao']} },
        zhanglu: { cities:['hanzhong'], gold:700, food:3000,
          officers:['zhanglu','yangren','yanpu','zhangwei','yangsong'],
          garrison:{hanzhong:['zhanglu','yangren','yanpu','zhangwei','yangsong']} },
        mateng: { cities:['xiliang','tianshui'], gold:600, food:2600,
          officers:['mateng','pangde','madai'],
          garrison:{xiliang:['mateng','madai'], tianshui:['pangde']} },
        gongsun: { cities:['yangping'], gold:600, food:2600,
          officers:['gongsundu','gongsunkang'],
          garrison:{yangping:['gongsundu','gongsunkang']} },
        shixie: { cities:['jiaozhi','nanhai'], gold:500, food:2400,
          officers:['shixie','shiyi'],
          garrison:{jiaozhi:['shixie'], nanhai:['shiyi']} },
      },
      cityTune: {
        yangping:{t:2600}, beiping:{t:3000}, ji:{t:3200}, nanpi:{t:3400}, ye:{t:5600}, jinyang:{t:2800},
        fuyang:{t:3600}, chenliu:{t:3400}, luoyang:{t:3600}, changAn:{t:3600}, tianshui:{t:2400}, xiliang:{t:2400},
        hanzhong:{t:2800}, xuchang:{t:5000}, wan:{t:3200}, xuzhou:{t:3000}, shouchun:{t:3400}, xiangyang:{t:4000},
        jiangling:{t:2800}, jiangxia:{t:2600}, wuling:{t:2000}, changsha:{t:2200}, chengdu:{t:3600}, jiangzhou:{t:2400},
        jianning:{t:2000}, jianye:{t:4000}, wu:{t:3000}, kuaiji:{t:2800}, nanhai:{t:1800}, jiaozhi:{t:2000}
      },
      wars: [['caocao','yuanshao'], ['caocao','liubei'], ['yuanshao','liubei'], ['sunce','liubiao'], ['caocao','liubiao']],
      allies: [],
      free: [
        { id:'zhugeliang', city:'xiangyang' }, { id:'pangtong', city:'xiangyang' }, { id:'xushu', city:'xiangyang' },
        { id:'liaohua', city:'xiangyang' }, { id:'simayi', city:'luoyang' }, { id:'fazheng', city:'chengdu' },
        { id:'huatuo', city:'xuzhou' }
      ],
      playable: ['caocao','yuanshao','sunce','liubei','liubiao','liuzhang','zhanglu','mateng','gongsun','shixie']
    },
    s208: {
      id:'s208', name:'208년 9월 · 적벽대전', short:'적벽대전', year:208, month:9,
      desc:'조조가 장강으로 내려온다. 유비와 손권, 두 영웅이 적벽에서 운명을 건 불길을 맞는다.',
      factions: {
        caocao: { cities:['ye','nanpi','ji','beiping','yangping','jinyang','xuchang','luoyang','chenliu','fuyang','xuzhou','shouchun','changAn','tianshui','wan','xiangyang'], gold:2600, food:11000,
          officers:['caocao','xiahoudun','xiahouyuan','xuzhu','yuejin','yujin','xunyu','xunyou','jiaxu','chengyu','caoren','caohong','zhangliao','xuhuang','simayi','lidian','caozhen','manchong','zhanghe','caopi','caozhang'],
          garrison:{ye:['caocao','xunyu','xunyou'], nanpi:['zhanghe'], ji:['zhangliao'], beiping:['caozhang'], yangping:['xuhuang'], jinyang:['chengyu'], xuchang:['caohong','manchong','caopi'], luoyang:['jiaxu'], chenliu:['yujin'], fuyang:['lidian'], xuzhou:['caozhen'], shouchun:['xiahoudun'], changAn:['xiahouyuan'], tianshui:['xuzhu'], wan:['yuejin'], xiangyang:['caoren','simayi']} },
        liubei: { cities:['jiangxia'], gold:800, food:3200,
          officers:['liubei','guanyu','zhangfei','zhaoyun','zhugeliang','xushu','mizhu','guanxing','guanping','jianyong','sunqian'],
          garrison:{jiangxia:['liubei','guanyu','zhangfei','zhaoyun','zhugeliang','xushu','mizhu','guanxing','guanping','jianyong','sunqian']} },
        sunquan: { cities:['jianye','wu','kuaiji'], gold:1600, food:5600,
          officers:['sunquan','zhouyu','huanggai','ganning','lvmeng','luxun','lingtong','xusheng','chengpu','zhoutai','zhangzhao','handang','panzhang','zhugejin','dingfeng','zhuran'],
          garrison:{jianye:['sunquan','zhouyu','zhangzhao','zhoutai','chengpu'], wu:['huanggai','ganning','lingtong','xusheng','panzhang','zhuran'], kuaiji:['lvmeng','luxun','handang','zhugejin','dingfeng']} },
        liubiao: { cities:['jiangling','changsha','wuling'], gold:900, food:3800,
          officers:['liubiao','caimao','kuailiang','kuaiyue','wenpin','huangzu','huangzhong'],
          garrison:{jiangling:['liubiao','caimao','wenpin'], changsha:['huangzhong','kuaiyue'], wuling:['kuailiang','huangzu']} },
        liuzhang: { cities:['chengdu','jiangzhou','jianning'], gold:900, food:4000,
          officers:['liuzhang','zhangren','yanan','lengbao','liyan'],
          garrison:{chengdu:['liuzhang','liyan'], jiangzhou:['yanan'], jianning:['zhangren','lengbao']} },
        zhanglu: { cities:['hanzhong'], gold:700, food:3000,
          officers:['zhanglu','yangren','yanpu','zhangwei','yangsong'],
          garrison:{hanzhong:['zhanglu','yangren','yanpu','zhangwei','yangsong']} },
        mateng: { cities:['xiliang'], gold:600, food:2600,
          officers:['mateng','machao','pangde','madai'],
          garrison:{xiliang:['mateng','machao','pangde','madai']} },
        shixie: { cities:['jiaozhi','nanhai'], gold:500, food:2400,
          officers:['shixie','shiyi'],
          garrison:{jiaozhi:['shixie'], nanhai:['shiyi']} },
      },
      cityTune: {
        yangping:{t:3000}, beiping:{t:3200}, ji:{t:3400}, nanpi:{t:3600}, ye:{t:5200}, jinyang:{t:3400},
        fuyang:{t:4000}, chenliu:{t:3800}, luoyang:{t:4200}, changAn:{t:3800}, tianshui:{t:3000}, xiliang:{t:2600},
        hanzhong:{t:3000}, xuchang:{t:5200}, wan:{t:3200}, xuzhou:{t:3600}, shouchun:{t:4200}, xiangyang:{t:4200},
        jiangling:{t:3800}, jiangxia:{t:3800}, wuling:{t:2000}, changsha:{t:2400}, chengdu:{t:3600}, jiangzhou:{t:3000},
        jianning:{t:2400}, jianye:{t:4800}, wu:{t:3600}, kuaiji:{t:3200}, nanhai:{t:2000}, jiaozhi:{t:2400}
      },
      wars: [['caocao','liubei'], ['caocao','sunquan'], ['caocao','liubiao'], ['caocao','zhanglu'], ['liuzhang','zhanglu'], ['liubiao','shixie'], ['liuzhang','shixie']],
      allies: [],
      free: [
        { id:'pangtong', city:'xiangyang' }, { id:'masu', city:'xiangyang' }, { id:'weiyan', city:'jiangling' },
        { id:'fazheng', city:'chengdu' }, { id:'wangping', city:'hanzhong' }, { id:'huatuo', city:'xuzhou' },
        { id:'liaohua', city:'xiangyang' }
      ],
      playable: ['caocao','liubei','sunquan','liubiao','liuzhang','zhanglu','mateng','shixie']
    },
    s219: {
      id:'s219', name:'219년 7월 · 한중 쟁탈전', short:'한중 쟁탈전', year:219, month:7,
      desc:'유비가 한중을 삼키고 한중왕에 오른다. 관우가 북으로 진군하고 삼국이 피로 그어진다.',
      factions: {
        caocao: { cities:['ye','nanpi','ji','beiping','yangping','jinyang','fuyang','chenliu','luoyang','changAn','tianshui','xiliang','xuchang','wan','xiangyang','shouchun','xuzhou'], gold:3000, food:13000,
          officers:['caocao','caopi','caozhang','xiahoudun','caoren','caohong','xuzhu','yujin','jiaxu','chengyu','zhangliao','xuhuang','simayi','zhanghe','caozhen','manchong','haozhao','guohuai','wenpin','pangde','qianzhao'],
          garrison:{ye:['caocao','caopi'], nanpi:['xuzhu'], ji:['caohong'], beiping:['caozhen'], yangping:['caozhang'], jinyang:['qianzhao'], fuyang:['jiaxu'], chenliu:['simayi'], luoyang:['manchong'], changAn:['zhanghe'], tianshui:['haozhao'], xiliang:['guohuai'], xuchang:['xiahoudun'], wan:['xuhuang'], xiangyang:['caoren','yujin','pangde','wenpin'], shouchun:['zhangliao'], xuzhou:['chengyu']} },
        liubei: { cities:['chengdu','hanzhong','jiangzhou','jianning','jiangling','changsha','wuling'], gold:1400, food:7000,
          officers:['liubei','guanyu','zhangfei','zhaoyun','machao','huangzhong','zhugeliang','fazheng','weiyan','wangping','masu','liyan','yanan','madai','guanping','guanxing','liaohua','mizhu','jianyong','jiangwan','feiyi','dongyun'],
          garrison:{chengdu:['liubei','zhugeliang','fazheng','mizhu','jianyong','feiyi','dongyun'], hanzhong:['weiyan','wangping','huangzhong','masu','machao'], jiangzhou:['zhangfei','liyan','yanan'], jianning:['madai','jiangwan'], jiangling:['guanyu','guanping','liaohua'], changsha:['guanxing'], wuling:['zhaoyun']} },
        sunquan: { cities:['jianye','wu','kuaiji','jiangxia','nanhai','jiaozhi'], gold:1400, food:6000,
          officers:['sunquan','lvmeng','luxun','zhugejin','zhangzhao','zhoutai','handang','panzhang','dingfeng','xusheng','zhuran','quancong','ganning','zhuhuan','buzhi'],
          garrison:{jianye:['sunquan','zhugejin','zhangzhao','zhoutai'], wu:['zhuran','quancong'], kuaiji:['panzhang','dingfeng'], jiangxia:['lvmeng','luxun','ganning','zhuhuan'], nanhai:['xusheng'], jiaozhi:['buzhi','handang']} },
      },
      cityTune: {
        yangping:{t:3000}, beiping:{t:3200}, ji:{t:3400}, nanpi:{t:3600}, ye:{t:5600}, jinyang:{t:3200},
        fuyang:{t:3600}, chenliu:{t:3600}, luoyang:{t:4400}, changAn:{t:4400}, tianshui:{t:3200}, xiliang:{t:3000},
        hanzhong:{t:4600}, xuchang:{t:5000}, wan:{t:3600}, xuzhou:{t:3800}, shouchun:{t:4200}, xiangyang:{t:5200},
        jiangling:{t:4200}, jiangxia:{t:3800}, wuling:{t:2200}, changsha:{t:2800}, chengdu:{t:4200}, jiangzhou:{t:3000},
        jianning:{t:2400}, jianye:{t:5000}, wu:{t:3600}, kuaiji:{t:3200}, nanhai:{t:2400}, jiaozhi:{t:2400}
      },
      wars: [['caocao','liubei'], ['caocao','sunquan'], ['liubei','sunquan']],
      allies: [],
      free: [
        { id:'jiangwei', city:'tianshui' }, { id:'menghuo', city:'jianning' }
      ],
      playable: ['caocao','liubei','sunquan']
    },
    s227: {
      id:'s227', name:'227년 3월 · 제갈량 북벌', short:'북벌 · 출사표', year:227, month:3,
      desc:'조예가 위의 천자가 됐다. 제갈량이 출사표를 올리고 오와 손잡아 북벌의 깃발을 든다.',
      factions: {
        wei: { cities:['luoyang','xuchang','ye','nanpi','ji','beiping','yangping','jinyang','fuyang','chenliu','changAn','tianshui','xiliang','wan','xiangyang','shouchun','xuzhou'], gold:2800, food:12000,
          officers:['caorui','simayi','caozhen','caoxiu','zhanghe','xuhuang','caohong','xuzhu','manchong','guohuai','haozhao','qianzhao','tianyu','chenqun','zhongyao','xiahoumao','liuye','wanglang','huaxin','jiakui','xiahouba','wangling','xumiao','jiangji'],
          garrison:{luoyang:['caorui','chenqun','wanglang','zhongyao','huaxin'], xuchang:['caohong','jiakui'], ye:['caozhen'], nanpi:['jiangji'], ji:['xiahouba'], beiping:['qianzhao'], yangping:['tianyu'], jinyang:['wangling'], fuyang:['xuhuang'], chenliu:['xuzhu'], changAn:['xiahoumao','guohuai'], tianshui:['haozhao'], xiliang:['xumiao'], wan:['simayi'], xiangyang:['zhanghe'], shouchun:['caoxiu','manchong'], xuzhou:['liuye']} },
        shu: { cities:['chengdu','hanzhong','jiangzhou','jianning'], gold:1200, food:6000,
          officers:['liushan','zhugeliang','zhaoyun','weiyan','wangping','liyan','jiangwan','feiyi','dongyun','liaohua','madai','masu','menghuo','guanxing'],
          garrison:{chengdu:['liushan','zhugeliang','liyan','jiangwan','feiyi','dongyun','guanxing'], hanzhong:['zhaoyun','weiyan','wangping','masu','liaohua'], jiangzhou:['madai'], jianning:['menghuo']} },
        sunquan: { cities:['jianye','wu','kuaiji','jiangling','jiangxia','changsha','wuling','nanhai','jiaozhi'], gold:1800, food:8000,
          officers:['sunquan','luxun','zhugejin','zhangzhao','guyong','quancong','zhuran','zhugeke','xusheng','heqi','zhuhuan','panzhang','buzhi','dingfeng','lvdai','lvfan','zhangwen'],
          garrison:{jianye:['sunquan','zhugejin','zhangzhao','guyong','lvfan'], wu:['quancong','zhuran','zhugeke'], kuaiji:['xusheng','heqi'], jiangling:['luxun'], jiangxia:['zhuhuan','panzhang'], changsha:['buzhi'], wuling:['dingfeng'], nanhai:['zhangwen'], jiaozhi:['lvdai']} },
      },
      cityTune: {
        yangping:{t:3000}, beiping:{t:3200}, ji:{t:3400}, nanpi:{t:3600}, ye:{t:5200}, jinyang:{t:3200},
        fuyang:{t:3600}, chenliu:{t:3600}, luoyang:{t:5400}, changAn:{t:4800}, tianshui:{t:3400}, xiliang:{t:3000},
        hanzhong:{t:4800}, xuchang:{t:5000}, wan:{t:4000}, xuzhou:{t:3800}, shouchun:{t:4200}, xiangyang:{t:4600},
        jiangling:{t:4000}, jiangxia:{t:3800}, wuling:{t:2400}, changsha:{t:3000}, chengdu:{t:4200}, jiangzhou:{t:3000},
        jianning:{t:2400}, jianye:{t:5000}, wu:{t:3600}, kuaiji:{t:3200}, nanhai:{t:2400}, jiaozhi:{t:2400}
      },
      wars: [['wei','shu'], ['wei','sunquan']],
      allies: [['shu','sunquan']],
      free: [
        { id:'jiangwei', city:'tianshui' }, { id:'dengai', city:'xuchang' }
      ],
      playable: ['wei','shu','sunquan']
    }
  };

  // ---- 장비 ----
  const ITEMS = {
    shuanggu:  { name:'쌍고검',     slot:'weapon', atk:10, zhi:2, icon:'⚔', desc:'쌍검을 나란히 든 유비의 애검. 지략 +2' },
    qinglong:  { name:'청룡언월도', slot:'weapon', atk:20, icon:'⚔', desc:'관우의 명도. 월 아래 청룡처럼 빛난다. 공격 +20' },
    zhangba:   { name:'장팔사모',   slot:'weapon', atk:18, icon:'⚔', desc:'장비의 사모. 한 번 휘두르면 천군이 흩어진다. 공격 +18' },
    fangtian:  { name:'방천화극',   slot:'weapon', atk:22, icon:'⚔', desc:'여포의 화극. 천하무쌍의 상징. 공격 +22' },
    yitian:    { name:'의천검',     slot:'weapon', atk:14, zhi:4, icon:'⚔', desc:'조조가 품었던 보검. 공격 +14, 지략 +4' },
    cixiong:   { name:'자웅일대검', slot:'weapon', atk:12, zhi:2, icon:'⚔', desc:'한 손에 자검, 한 손에 웅검. 공격 +12, 지략 +2' },
    chitu:     { name:'적토마',     slot:'mount', spd:20, charge:0.15, icon:'🐎', desc:'천리마. 돌격 위력 +15%, 이동 속도 상승' },
    jueding:   { name:'절영',       slot:'mount', spd:15, charge:0.10, icon:'🐎', desc:'그림자를 밟는 명마. 돌격 위력 +10%' },
    dawang:    { name:'대완마',     slot:'mount', spd:12, charge:0.06, icon:'🐎', desc:'서역의 준마. 이동 속도 상승' },
    dilu:      { name:'적로',       slot:'mount', spd:10, charge:0.05, icon:'🐎', desc:'유비가 탄 명마. 오랜 세월을 함께했다' },
    taiping:   { name:'태평요술서', slot:'book', zhi:5, icon:'📜', desc:'도가의 비전. 지략 +5' },
    dunjia:    { name:'둔갑천서',   slot:'book', zhi:4, meili:2, icon:'📜', desc:'기문둔갑의 비서. 지략 +4, 매력 +2' }
  };

  // ---- 월간 사건 ----
  const EVENTS = [
    {
      id:'petition', title:'백성의 탄원', tag:'민심', icon:'🌾',
      body:'흉년이 겹쳐 백성들이 관아 앞에 모여들었다. 곳간에는 아직 군량이 남아 있으나, 군자금도 넉넉지 않다.',
      choices:[
        { label:'곡식 300섬을 풀어 구휼한다', hint:'군량 -300 · 민심 +8 · 명성 +6', fx:{ food:-300, order:8, fame:6 } },
        { label:'세금을 한 달 감면한다', hint:'금화 -150 · 민심 +5 · 명성 +3', fx:{ gold:-150, order:5, fame:3 } },
        { label:'군무가 우선이라 돌려보낸다', hint:'민심 -4', fx:{ order:-4 } }
      ]
    },
    {
      id:'scholar', title:'명사의 방문', tag:'인재', icon:'📜',
      body:'청명한 달빛 아래 수레를 탄 학자가 성문 앞에 당도했다. 천하의 형세를 논하는 눈빛이 범상치 않다.',
      choices:[
        { label:'정중히 예를 갖춰 맞이한다', hint:'금화 -120 · 명성 +8 · 경험 +30', fx:{ gold:-120, fame:8, exp:30 } },
        { label:'술자리를 베풀어 담소한다', hint:'금화 -60 · 민심 +3 · 경험 +15', fx:{ gold:-60, order:3, exp:15 } },
        { label:'바쁘니 다음에 보자 한다', hint:'명성 -2', fx:{ fame:-2 } }
      ]
    },
    {
      id:'bandit', title:'산적의 출몰', tag:'치안', icon:'🗡',
      body:'성을 벗어난 마을에 산적이 들었다. 백성들이 창고를 털리고 곳간을 불태웠다는 소식이 잇따른다.',
      choices:[
        { label:'정병을 보내 토벌한다', hint:'금화 -100 · 병력 -200 · 민심 +4 · 명성 +5', fx:{ gold:-100, troops:-200, order:4, fame:5 } },
        { label:'현상금을 걸고 회유한다', hint:'금화 -180 · 민심 +2', fx:{ gold:-180, order:2 } },
        { label:'성문을 닫고 지킨다', hint:'민심 -5', fx:{ order:-5 } }
      ]
    },
    {
      id:'merchant', title:'서역 상인의 방문', tag:'교역', icon:'🐫',
      body:'먼 서역에서 온 상인 떼가 명마와 보물을 싣고 성에 들어섰다. 눈에 번뜩이는 물건들이 있다.',
      choices:[
        { label:'명마를 비싼 값에 산다', hint:'금화 -200 → 대완마 획득', fx:{ gold:-200, item:'dawang' } },
        { label:'보검을 산다', hint:'금화 -220 → 자웅일대검 획득', fx:{ gold:-220, item:'cixiong' } },
        { label:'구경만 하고 보낸다', hint:'금화 +40 (통행세)', fx:{ gold:40 } }
      ]
    },
    {
      id:'officer_visit', title:'옛 친구의 서신', tag:'인연', icon:'✉',
      body:'멀리서 옛 동료의 서신이 도착했다. 그대의 뜻을 기억한다며, 한 사람을 천거한다는 내용이다.',
      choices:[
        { label:'천거를 받아들인다', hint:'명성 +5 · 경험 +25 · 호감도 +', fx:{ fame:5, exp:25 } },
        { label:'직접 찾아가 예를 갖춘다', hint:'금화 -80 · 명성 +8', fx:{ gold:-80, fame:8 } },
        { label:'답장을 미룬다', hint:'(아무 일도 없다)', fx:{} }
      ]
    },
    {
      id:'harvest', title:'풍년의 기운', tag:'농업', icon:'🌾',
      body:'이번 달은 비가 고르게 내렸다. 곳간이 차오르는 소리에 백성들의 얼굴에도 웃음이 번진다.',
      choices:[
        { label:'군량을 곳간에 가득 채운다', hint:'군량 +500 · 민심 +3', fx:{ food:500, order:3 } },
        { label:'여분을 팔아 군자금을 마련한다', hint:'금화 +180 · 군량 +150', fx:{ gold:180, food:150 } },
        { label:'백성에게 나눠 준다', hint:'민심 +7 · 명성 +4', fx:{ order:7, fame:4 } }
      ]
    },
    {
      id:'plague', title:'역병의 조짐', tag:'민심', icon:'🌫',
      body:'성 외곽에서 열병이 번진다는 소문이 돌았다. 의원들의 약재가 모자란다.',
      choices:[
        { label:'약재를 사서 의원을 돕는다', hint:'금화 -140 · 민심 +5', fx:{ gold:-140, order:5 } },
        { label:'환자를 격리하고 성을 소독한다', hint:'금화 -60 · 민심 +2', fx:{ gold:-60, order:2 } },
        { label:'소문이라며 무시한다', hint:'민심 -5 · 병력 -150', fx:{ order:-5, troops:-150 } }
      ]
    },
    {
      id:'duel_challenge', title:'무사의 도전장', tag:'무예', icon:'⚔',
      body:'지방의 이름난 무사가 성문 앞에 도전장을 걸었다. "성주께서 직접 검을 맞아 주신다면 천하에 이름을 떨칠 것입니다."',
      choices:[
        { label:'몸소 나가 맞아 준다', hint:'경험 +40 · 명성 +6', fx:{ exp:40, fame:6 } },
        { label:'부하 장수에게 맡긴다', hint:'금화 -50 · 명성 +2', fx:{ gold:-50, fame:2 } },
        { label:'도전을 물리친다', hint:'민심 -2', fx:{ order:-2 } }
      ]
    },
    {
      id:'talent_rumor', title:'인재 소문', tag:'인재', icon:'📜',
      body:'장터에 "이 고을에 숨은 큰 재목이 있다"는 소문이 돌았다. 이름난 선비가 초가에 은거하며 천하를 내다본다고 한다.',
      choices:[
        { label:'예를 갖춰 직접 찾아간다', hint:'금화 -80 · 명성 +4 · 경험 +35', fx:{ gold:-80, fame:4, exp:35 } },
        { label:'수소문하여 사람을 보낸다', hint:'금화 -40 · 경험 +20', fx:{ gold:-40, exp:20 } },
        { label:'소문일 뿐이라 여긴다', hint:'(아무 일도 없다)', fx:{} }
      ]
    },
    {
      id:'arms_drill', title:'병기 정비', tag:'군비', icon:'🛠',
      body:'곳간의 창과 갑옷이 낡아 녹슬었다. 대장장이들이 새 달을 맞아 병기를 손볼 것을 청한다.',
      choices:[
        { label:'대장간을 열어 병기를 새로 벼린다', hint:'금화 -140 · 병력 +350 · 민심 +2', fx:{ gold:-140, troops:350, order:2 } },
        { label:'고장 난 것만 고친다', hint:'금화 -60 · 병력 +120', fx:{ gold:-60, troops:120 } },
        { label:'훈련만으로 버틴다', hint:'민심 -2', fx:{ order:-2 } }
      ]
    },
    {
      id:'raid', title:'적의 기습', tag:'전투', icon:'🏹',
      body:'새벽녘 변방에 적의 기습 부대가 나타나 군량 수레를 노렸다. 급히 대응해야 한다.',
      choices:[
        { label:'정예를 내보내 정면으로 맞선다', hint:'병력 -260 · 명성 +6 · 경험 +30', fx:{ troops:-260, fame:6, exp:30 } },
        { label:'군량 일부를 버리고 물러나게 한다', hint:'군량 -220', fx:{ food:-220 } },
        { label:'성문을 굳게 닫고 지킨다', hint:'민심 -3', fx:{ order:-3 } }
      ]
    }
  ];

  // ---- v1.3: 건물(내정·건설) 4종 ----
  // v1.4: 금화·군량 싱크 상향 — 단계별 비용 배수 BUILDING_COST_MUL [Lv1, Lv2, Lv3] · 효과 +15%/단계, 병영 +500/+150
  //   거점별 S.cities[cid].b 에 단계 저장
  const BUILDING_COST_MUL = [1, 1.8, 2.8];
  const BUILDINGS = {
    farm:     { key:'farm',     name:'농지', icon:'🌾', max:3, gold:260, food:0,   desc:'거점의 군량 수입 +15% (단계마다) · 최대 Lv.3' },
    market:   { key:'market',   name:'시장', icon:'💰', max:3, gold:280, food:0,   desc:'거점의 금화 수입 +15% (단계마다) · 최대 Lv.3' },
    wall:     { key:'wall',     name:'성벽', icon:'🧱', max:3, gold:320, food:100, desc:'방어 성벽 내구도·방어 보너스 상승 (단계마다 · Lv.3 최대) · v1.6 밸런스 조정' },
    barracks: { key:'barracks', name:'병영', icon:'⚔',  max:3, gold:300, food:140, desc:'병력 상한 +500 · 징병 시 +150명 (단계마다) · 최대 Lv.3' }
  };

  // ---- v1.3: 장비 상점 (금화 싱크) · v1.4: 가격 상향(1.5배) ----
  const SHOP = [
    { id:'shuanggu', price:520 },
    { id:'cixiong',  price:720 },
    { id:'yitian',   price:1080 },
    { id:'dilu',     price:400 },
    { id:'dawang',   price:620 },
    { id:'jueding',  price:780 },
    { id:'taiping',  price:760 },
    { id:'dunjia',   price:700 }
  ];

  // BGM 목록 (상황별)
  const BGM = {
    title: 'assets/bgm/title.mp3',
    map: 'assets/bgm/map.mp3',
    battle: 'assets/bgm/battle.mp3',
    duel: 'assets/bgm/duel.mp3',
    victory: 'assets/bgm/victory.mp3'
  };

  // ---- v1.5: 방어 성벽 (성벽 Lv.0~3) ----
  //  HP: 실제 방어전에서 공격군이 부숴야 하는 성벽 내구도
  //  DEF: 자동 방어 시 방어측 유효 전력 배율 (1 + DEF[lv])
  //  VOLLEY: 자동 방어 시 선제 수비 화살로 공격군이 잃는 비율
  const WALL = {
    // v1.6 밸런스: v1.5 [1000/2000/3200/4600 · 0.20/0.40/0.65/0.95 · 0.16/0.24/0.33/0.44] → 하향
    HP:     [550, 1100, 1750, 2500],
    DEF:    [0.10, 0.22, 0.36, 0.52],
    VOLLEY: [0.08, 0.13, 0.19, 0.25],
    NAME:   ['목책', '토성', '석성', '철옹성']
  };

  // ---- v1.6: 세력별 직계 충신·가족 (등용 확률 '충신' 근거) ----
  //  같은 성씨(한자는 첫 글자 일치)는 별도로 '가족'으로 판정한다.
  const CORE_LOYAL = {
    // v1.7: 신규 세력·신규 장수 반영
    caocao:  ['xiahoudun', 'xiahouyuan', 'caoren', 'caohong', 'caozhen', 'dianwei', 'xunyu', 'xunyou', 'guojia', 'yuejin', 'lidian', 'yujin', 'chengyu', 'caopi', 'caozhang', 'manchong', 'haozhao', 'guohuai', 'zhanghe'],
    liubei:  ['guanyu', 'zhangfei', 'zhaoyun', 'zhugeliang', 'pangtong', 'xushu', 'mizhu', 'jianyong', 'sunqian', 'guanxing', 'guanping', 'guansuo', 'masu', 'fazheng', 'wangping', 'jiangwei', 'liyan', 'jiangwan', 'feiyi', 'dongyun', 'liaohua', 'menghuo'],
    sunquan:  ['zhouyu', 'chengpu', 'huanggai', 'handang', 'zhangzhao', 'zhanghong', 'zhugejin', 'zhoutai', 'taishici', 'lingtong', 'lvmeng', 'luxun', 'xusheng', 'ganning', 'panzhang', 'dingfeng', 'quancong', 'zhuran', 'lingcao', 'zhuhuan', 'buzhi', 'zhugeke', 'lvdai', 'guyong', 'heqi', 'lvfan', 'zhangwen'],
    sunce:  ['zhouyu', 'taishici', 'huanggai', 'lingtong', 'zhoutai', 'chengpu', 'handang', 'panzhang', 'zhangzhao', 'zhugejin', 'zhanghong', 'lingcao'],
    lvbu:  ['gaoshun', 'chenggong'],
    yuanshao:  ['yanliang', 'wenchou', 'shenpei', 'tianfeng', 'gaolan'],
    liubiao:  ['kuailiang', 'kuaiyue', 'caimao', 'wenpin', 'huangzu'],
    liuzhang:  ['zhangren', 'yanan', 'lengbao', 'liyan'],
    zhanglu:  ['yangren', 'yanpu'],
    mateng:  ['machao', 'madai', 'pangde'],
    yuanshu:  ['jiling', 'zhangxun'],
    gongsun:  ['gongsunkang'],
    shixie:  [],
    han:  ['hemao', 'luzhi', 'huangfusong', 'zhujun', 'wangyun', 'dingyuan', 'zhongyao', 'liuyu', 'yangbiao', 'kongrong'],
    yellowturban:  ['zhangbao', 'zhangliang', 'zhangmancheng', 'bocai'],
    dongzhuo:  ['lvbu', 'zhangliao', 'gaoshun', 'huaxiong', 'lijue', 'guosi'],
    gongsunzan:  ['gongsunyue', 'yangang'],
    taogian:  ['mizhu'],
    liuyan:  ['zhanglu', 'zhangwei', 'yangren', 'yanpu', 'zhangren', 'yanan', 'lengbao', 'liyan'],
    sunjian:  ['sunce', 'chengpu', 'huanggai', 'handang', 'zhuzhi'],
    wei:  ['simayi', 'caozhen', 'caoxiu', 'zhanghe', 'xuhuang', 'caohong', 'xuzhu', 'manchong', 'guohuai', 'haozhao', 'qianzhao', 'tianyu', 'chenqun', 'zhongyao', 'xiahoumao', 'liuye', 'wanglang', 'huaxin', 'jiakui', 'xiahouba', 'wangling', 'xumiao', 'jiangji'],
    shu:  ['zhugeliang', 'zhaoyun', 'weiyan', 'wangping', 'liyan', 'jiangwan', 'feiyi', 'dongyun', 'liaohua', 'madai', 'masu', 'menghuo', 'guanxing']
  };

  // ---- v1.5/v1.7: 장수 생몰년 — LIFE [출생, 사망, 출생미상(1), 사망미상(1)] (미상 연도는 추정치, 표기엔 '?')
  //  시나리오 배치 자동 검증: 모든 배치 장수가 born <= year <= died (＋활동 연령 15세 이상)
  const LIFE = {
    caocao:[155,220,0,0], xiahoudun:[157,220,1,0], xiahouyuan:[160,219,1,0], xuzhu:[170,230,1,0],
    guojia:[170,207,0,0], yuejin:[160,218,1,0], lidian:[180,215,1,0], yujin:[159,221,1,0],
    xunyu:[163,212,0,0], xunyou:[157,214,0,0], jiaxu:[147,223,0,0], chengyu:[141,220,0,0],
    caoren:[168,223,0,0], caohong:[165,232,1,0], dianwei:[160,197,1,0], zhangliao:[169,222,0,0],
    xuhuang:[170,227,1,0], simayi:[179,251,0,0], liubei:[161,223,0,0], guanyu:[160,220,0,0],
    zhangfei:[166,221,1,0], zhaoyun:[168,229,1,0], zhugeliang:[181,234,0,0], pangtong:[179,214,0,0],
    xushu:[170,234,1,0], weiyan:[175,234,1,0], jiangwei:[202,264,0,0], machao:[176,222,0,0],
    huangzhong:[148,220,1,0], madai:[175,240,1,1], guanxing:[193,235,1,1], guanping:[180,220,1,0],
    guansuo:[195,230,1,1], mizhu:[166,221,1,0], masu:[190,228,0,0], fazheng:[176,220,0,0],
    wangping:[185,248,1,0], sunquan:[182,252,0,0], zhouyu:[175,210,0,0], taishici:[166,206,0,0],
    huanggai:[150,215,1,0], lingtong:[189,217,0,0], ganning:[175,220,1,0], xusheng:[177,228,1,0],
    lvmeng:[178,220,0,0], luxun:[183,245,0,0], sunjian:[155,191,0,0], sunce:[175,200,0,0],
    zhoutai:[170,223,1,0], handang:[160,226,1,0], panzhang:[178,234,1,0], chengpu:[140,215,1,0],
    zhangzhao:[156,236,0,0], zhugejin:[174,241,0,0], dingfeng:[190,271,0,0], lvbu:[161,199,1,0],
    chenggong:[160,199,1,0], gaoshun:[160,199,1,0], houjin:[160,205,1,1], weixu:[160,215,1,1],
    yuanshao:[154,202,1,0], yanliang:[160,200,1,0], wenchou:[160,200,1,0], shenpei:[160,204,1,0],
    tianfeng:[150,200,1,0], zhanghe:[167,231,1,0], gaolan:[165,200,1,0], guotu:[150,205,1,0],
    liubiao:[142,208,0,0], caimao:[150,212,1,1], kuailiang:[150,212,1,1], kuaiyue:[150,214,1,0],
    wenpin:[170,226,1,0], huangzu:[148,208,1,0], liuzhang:[162,219,0,0], zhangren:[165,214,1,0],
    yanan:[145,220,1,0], lengbao:[165,213,1,0], liyan:[150,234,1,0], zhanglu:[155,216,1,0],
    yangren:[165,215,1,0], yanpu:[160,230,1,1], zhangwei:[165,215,1,0], mateng:[150,212,1,0],
    pangde:[168,219,1,0], yuanshu:[155,199,1,0], jiling:[160,199,1,0], zhangxun:[160,208,1,1],
    gongsundu:[150,204,0,0], gongsunkang:[160,221,1,1], shixie:[137,226,0,0], zhanghong:[152,212,0,0],
    quancong:[198,249,0,0], zhuran:[182,249,0,0], lingcao:[170,203,1,0], caozhen:[175,231,1,0],
    manchong:[168,242,0,0], jianyong:[160,221,1,0], sunqian:[160,215,1,0], huatuo:[145,208,0,0],
    gongsunzan:[160,199,1,0], huaxiong:[160,191,1,0],
    // v1.7 신규 장수 60명
    hejin:[135,189,0,0], hemao:[150,189,1,0], luzhi:[139,192,0,0], huangfusong:[140,195,1,0],
    zhujun:[150,195,1,0], wangyun:[137,192,0,0], dingyuan:[145,189,1,0], caiyong:[132,192,0,0],
    zhongyao:[151,230,0,0], liuyu:[143,193,1,0], yangbiao:[142,225,0,0], kongrong:[153,208,0,0],
    zhangjue:[130,184,1,0], zhangbao:[150,184,1,0], zhangliang:[155,184,1,0], zhangmancheng:[160,184,1,0],
    bocai:[160,184,1,0], dongzhuo:[139,192,1,0], lijue:[160,198,1,0], guosi:[160,197,1,0],
    gongsunyue:[160,192,1,0], yangang:[165,192,1,0], taogian:[132,194,0,0], liuyan:[140,194,1,0],
    shiyi:[160,226,1,0], zhuzhi:[156,224,0,0], caopi:[187,226,0,0], caozhang:[189,223,1,0],
    caorui:[204,239,0,0], liushan:[207,271,0,0], haozhao:[170,229,1,0], liaohua:[180,264,1,0],
    zhuhuan:[177,238,0,0], buzhi:[180,247,1,0], yangsong:[165,215,1,1], feiyi:[190,253,1,0],
    dongyun:[192,246,1,0], jiangwan:[188,246,1,0], guohuai:[190,255,1,0], zhugeke:[203,253,0,0],
    menghuo:[185,240,1,1], caoxiu:[170,228,1,0], xiahoumao:[180,240,1,1], chenqun:[163,237,0,0],
    tianyu:[171,252,1,0], qianzhao:[185,235,1,1], liuye:[170,234,1,0], wanglang:[155,228,0,0],
    huaxin:[157,232,0,0], jiakui:[174,228,0,0], xiahouba:[195,255,1,1], wangling:[172,251,0,0],
    xumiao:[172,249,0,0], jiangji:[188,249,0,0], lvdai:[161,256,0,0], guyong:[168,243,0,0],
    heqi:[170,227,1,0], lvfan:[165,228,1,0], zhangwen:[193,230,0,0], dengai:[197,264,0,0]
  };
  // 표기용 생몰년 문자열(예: '161–223', '?–220') — LIFE에서 생성
  const BIRTH = {};
  Object.keys(LIFE).forEach((k) => { const a = LIFE[k]; BIRTH[k] = (a[2] ? '?' : a[0]) + '–' + (a[3] ? '?' : a[1]); });

  const BOND_TIERS = [
    { min:0,  name:'초면', color:'#8b8b8b' },
    { min:30, name:'지인', color:'#7fb3d5' },
    { min:60, name:'친우', color:'#6fcf97' },
    { min:90, name:'의형제', color:'#f2b84b' }
  ];

  // v1.11: 부대별 병력 배분 단일 함수 — 가중치 비례(내림) 후 소수부가 큰 순서(동률이면 앞 인덱스)대로 +1명.
  //   합계는 항상 total과 정확히 일치한다. 출진 미리보기·거점 주둔 표시·방어 편성·전투 시작(battle.js)이 모두 이 함수 하나를 쓴다.
  function splitByWeight(weights, total) {
    const ws = (weights || []).map((w) => Math.max(0, Number(w) || 0));
    const n = ws.length;
    const tot = Math.max(0, Math.round(Number(total) || 0));
    if (!n) return [];
    if (n === 1) return [tot];
    const sw = ws.reduce((a, b) => a + b, 0) || 1;
    const raw = ws.map((w) => tot * w / sw);
    const out = raw.map((v) => Math.floor(v));
    let rem = tot - out.reduce((a, b) => a + b, 0);
    raw.map((v, i) => ({ i, f: v - Math.floor(v) })).sort((a, b) => (b.f - a.f) || (a.i - b.i)).forEach((o) => { if (rem > 0) { out[o.i]++; rem--; } });
    return out;
  }
  window.ST_DATA = {
    VERSION: '1.21', BUILDING_COST_MUL, WALL, BIRTH, LIFE, CORE_LOYAL, splitByWeight,
    ATLAS, SINGLE, portraitHTML, portraitURL,
    TYPES, TRI, CMD_COUNTER, OFFICERS: O, CITIES, CITY_NEIGHBORS, FACTIONS, SCENARIOS,
    ITEMS, EVENTS, BGM, BOND_TIERS, BUILDINGS, SHOP,
    SEASONS: [
      { name:'봄', icon:'🌸', from:1, to:3, tint:'#a8c98a', particle:'petal' },
      { name:'여름', icon:'🌿', from:4, to:6, tint:'#7fae5a', particle:'firefly' },
      { name:'가을', icon:'🍂', from:7, to:9, tint:'#c9a24a', particle:'leaf' },
      { name:'겨울', icon:'❄', from:10, to:12, tint:'#c8d6e0', particle:'snow' }
    ],
    GEN_NAMES: ['수비대','향병','군사','보졸','기졸']
  };
})();
