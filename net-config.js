/* ============================================================================
 * 가바보삼국지 ⚔️ 네트워크 대전 — Supabase 연결 설정
 * ----------------------------------------------------------------------------
 * · SUPABASE_URL      : Supabase Dashboard → Project Settings → API → Project URL
 * · SUPABASE_ANON_KEY : 같은 화면의 client(anon / publishable) 키
 *   ※ service_role(비밀 키)은 절대 넣지 마세요. 이 파일은 공개 정적 파일입니다.
 *
 * 두 값이 비어 있으면 게임의 '네트워크 대전' 탭은 정직하게
 * "서버 연결 준비 중 (Supabase 키 설정 전)" 상태로 남고,
 * 오프라인 연습(AI 봇 시뮬레이션)만 동작합니다.
 *
 * Supabase SQL Editor에서 supabase-schema.sql 을 한 번 실행(Run)하면
 * 위 키만으로 바로 실제 온라인 대전이 켜집니다.
 * ========================================================================== */
window.GABABO_NET_CONFIG = window.GABABO_NET_CONFIG || {
  SUPABASE_URL: 'https://lyqpawixfiveddcbsarw.supabase.co',
  SUPABASE_ANON_KEY: 'sb_publishable_oQnTEmMEBdDmdSQUk2bn9Q_h8wuH_lD',

  // Supabase JS v2 (동적 로드)
  SUPABASE_JS_CDN: 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2',

  // 🎲 랜덤 매칭 최대 대기 시간 (기본 60초)
  RANDOM_TIMEOUT_MS: 60000
};

/* 실제 연결 가능한 설정인지 판별 (빈 값 / 예시 값 자리표시자 걸러내기) */
window.GABABO_NET_IS_CONFIGURED = function () {
  var c = window.GABABO_NET_CONFIG || {};
  var url = String(c.SUPABASE_URL || '').trim();
  var key = String(c.SUPABASE_ANON_KEY || '').trim();
  var isPlaceholder = function (v) {
    return /your|example|placeholder|xxxx/i.test(v);
  };
  return /^https:\/\/\S+$/i.test(url) && !isPlaceholder(url) &&
         key.length >= 20 && !isPlaceholder(key);
};
