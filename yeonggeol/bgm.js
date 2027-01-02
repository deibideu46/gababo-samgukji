/* ============================================================
   가바보영걸삼국 — BGM (v3.5 · HTML5 Audio 루핑 MP3 엔진 + WebAudio 신스 폴백)
   계절별 지도 테마 4곡(봄·여름·가을·겨울) · 마을 · 전투 · 일기토 · 오프닝 · 엔딩
   - v3.5: 9곡을 루핑 MP3(assets/bgm/*.mp3)로 렌더링해 HTML5 <audio loop>로 재생 — Android WebView/Pickle 미니앱에서 확실히 들린다
   - 첫 터치(pointerdown/touchstart/click/keydown) 즉시 재생, 백그라운드 일시정지·복귀 재생
   - 파일 오류 시 WebAudio 신스로 자동 폴백
   ============================================================ */
(function (root) {
  'use strict';
  const YG = root.YG = root.YG || {};

  const TRACKS = {
    spring: {
      name: '봄 — 대지의 서막', tempo: 104, root: 60, scale: [0, 2, 4, 7, 9],
      melody: [0, 2, 4, 7, 9, 7, 4, 2, 0, 4, 7, 9, 12, 9, 7, 4, 2, 4, 7, 9, 11, 9, 7, 4, 7, 4, 2, 0, 2, 4, 0, -1],
      harmony: [[0, 4, 7], [7, 11, 14], [9, 12, 16], [5, 9, 12], [0, 4, 7], [7, 11, 14], [2, 5, 9], [0, 4, 7]],
      bass: [0, 7, 5, 7, 0, 7, 2, 0],
      drums: 'kh..kh..ks..kh.h', vol: 0.85
    },
    summer: {
      name: '여름 — 불타는 장강', tempo: 126, root: 62, scale: [0, 2, 4, 7, 9, 11],
      melody: [0, 4, 7, 9, 11, 9, 7, 4, 7, 9, 11, 14, 12, 11, 9, 7, 4, 7, 9, 11, 12, 11, 9, 7, 9, 7, 4, 2, 4, 0, -1, -1],
      harmony: [[0, 4, 7], [9, 12, 16], [7, 11, 14], [5, 9, 12], [2, 5, 9], [7, 11, 14], [0, 4, 7], [9, 12, 16]],
      bass: [0, 0, 7, 7, 9, 9, 5, 0],
      drums: 'khshkhshkskkkhsh', vol: 0.9
    },
    autumn: {
      name: '가을 — 낙엽의 군상', tempo: 88, root: 57, scale: [0, 3, 5, 7, 10],
      melody: [0, 3, 5, 7, 10, 7, 5, 3, 5, 7, 10, 12, 15, 12, 10, 7, 10, 7, 5, 3, 5, 3, 0, 3, 5, 7, 5, 3, 0, -1, -1, -1],
      harmony: [[0, 3, 7], [5, 8, 12], [8, 12, 15], [3, 7, 10], [0, 3, 7], [5, 8, 12], [10, 14, 17], [0, 3, 7]],
      bass: [0, 5, 3, 5, 0, 5, 10, 0],
      drums: 'k...h...s...h.k.', vol: 0.85
    },
    winter: {
      name: '겨울 — 설원의 결전', tempo: 72, root: 52, scale: [0, 2, 3, 7, 8],
      melody: [0, 2, 3, 7, 8, 7, 3, 2, 0, 3, 7, 8, 10, 8, 7, 3, 2, 3, 7, 8, 7, 3, 2, 0, 0, 3, 2, 0, -1, -1, -1, -1],
      harmony: [[0, 3, 7], [3, 7, 10], [8, 12, 15], [2, 5, 9], [0, 3, 7], [3, 7, 10], [7, 10, 14], [0, 3, 7]],
      bass: [0, 3, 8, 3, 0, 3, 2, 0],
      drums: 'k.......s.......', vol: 0.8
    },
    town: {
      name: '마을 — 사람들', tempo: 112, root: 65, scale: [0, 2, 4, 7, 9],
      melody: [0, 2, 4, 2, 7, 4, 2, 0, 4, 7, 9, 7, 4, 2, 4, 0, 2, 4, 7, 4, 9, 7, 4, 2, 0, 2, 4, 7, 4, 2, 0, -1],
      harmony: [[0, 4, 7], [2, 5, 9], [4, 7, 11], [0, 4, 7], [5, 9, 12], [4, 7, 11], [2, 5, 9], [0, 4, 7]],
      bass: [0, 2, 4, 0, 5, 4, 2, 0],
      drums: 'kh.hks.hkh.hks.h', vol: 0.62
    },
    // v4.7 — 전투·공성·일기토는 '긴박·웅장한 오케스트라 군악' 모드(war): 팀파니·전쟁북 16분 오스티나토 + 금관 파워코드 멜로디 + 단조 현악 스타카토 + 심벌즈
    battle: {
      name: '전투 — 출진 (D단조 · 144 BPM)', tempo: 144, root: 50, scale: [0, 2, 3, 5, 7, 8, 10], war: true,
      melody: [0, 0, 2, 0, 3, 2, 0, -1, 0, 0, 2, 5, 3, 2, 0, -1, 3, 3, 2, 1, 0, 2, 5, 3, 3, 1, 0, -1, 4, 4, 1, 0],
      harmony: [[0, 3, 7], [0, 3, 7], [8, 12, 15], [10, 14, 17], [0, 3, 7], [0, 3, 7], [3, 7, 10], [7, 11, 14]],
      bass: [0, 0, 0, 0, 8, 8, 1, 0],
      drums: 'k.h.s.h.k.h.s.h.', vol: 1.0
    },
    siege: {
      name: '공성 — 성문 돌파 (E단조 · 137 BPM)', tempo: 137, root: 52, scale: [0, 2, 3, 5, 7, 8, 10], war: true,
      melody: [0, 0, 2, 5, 3, 2, 0, -1, 0, 0, 2, 5, 7, 5, 2, -1, 3, 3, 2, 1, 0, 2, 4, 2, 1, 1, 0, -1, 4, 4, 1, 0],
      harmony: [[0, 3, 7], [0, 3, 7], [3, 7, 10], [5, 9, 12], [0, 3, 7], [5, 9, 12], [8, 12, 15], [7, 11, 14]],
      bass: [0, 0, 8, 8, 0, 5, 1, 0],
      drums: 'k...s...k..ks.h.', vol: 1.0
    },
    duel: {
      name: '일기토 — 일합필승 (D단조 · 155 BPM)', tempo: 155, root: 50, scale: [0, 2, 3, 5, 7, 8, 10], war: true,
      melody: [0, 0, 2, 5, 3, 2, 0, -1, 0, 0, 2, 5, 7, 5, 2, 0, 5, 5, 4, 2, 0, 3, 5, 7, 5, 2, 1, 0, 4, 4, 1, 0],
      harmony: [[0, 3, 7], [8, 12, 15], [10, 14, 17], [0, 3, 7], [0, 3, 7], [8, 12, 15], [3, 7, 10], [7, 11, 14]],
      bass: [0, 0, 8, 8, 0, 0, 1, 0],
      drums: 'k.h.s.h.k.h.s.hh', vol: 1.0
    },
    opening: {
      name: '오프닝 — 천하대란', tempo: 76, root: 50, scale: [0, 2, 4, 5, 7, 9, 11],
      melody: [0, 4, 7, 12, 11, 7, 9, 12, 14, 12, 11, 7, 4, 7, 12, 12, 16, 14, 12, 11, 7, 9, 11, 12, 14, 12, 11, 7, 4, 7, 12, 0],
      harmony: [[0, 4, 7], [5, 9, 12], [9, 12, 16], [7, 11, 14], [0, 4, 7], [5, 9, 12], [7, 11, 14], [0, 4, 7]],
      bass: [0, 0, 5, 5, 9, 9, 7, 0],
      drums: 'k...s...k.k.s...', vol: 1.0
    },
    ending: {
      name: '엔딩 — 천하통일', tempo: 92, root: 60, scale: [0, 2, 4, 7, 9, 12],
      melody: [0, 4, 7, 12, 16, 12, 14, 12, 9, 12, 7, 9, 4, 7, 12, 7, 9, 12, 16, 19, 16, 14, 12, 9, 7, 4, 7, 9, 12, 16, 12, 0],
      harmony: [[0, 4, 7], [4, 7, 11], [9, 12, 16], [7, 11, 14], [5, 9, 12], [4, 7, 12], [7, 11, 14], [0, 4, 7]],
      bass: [0, 4, 9, 7, 5, 4, 7, 0],
      drums: 'k.h.s.h.k.h.s.h.', vol: 1.0
    }
  };

  // ============================================================
  //  v3.5 — HTML5 <audio> 루핑 MP3 엔진 (1순위) + WebAudio 신스 (폴백)
  //  · Android WebView/Pickle 미니앱은 <audio src> 재생이 가장 확실하다.
  //  · mp3 9곡은 이 신스의 악보(TRACKS)를 그대로 렌더링한 루핑 트랙(assets/bgm/*.mp3).
  //  · 파일이 없거나 재생 불가(오류)면 자동으로 WebAudio 신스로 폴백한다.
  // ============================================================
  const AUDIO_FILES = {
    spring: 'assets/bgm/spring.mp3', summer: 'assets/bgm/summer.mp3', autumn: 'assets/bgm/autumn.mp3', winter: 'assets/bgm/winter.mp3',
    town: 'assets/bgm/town.mp3', battle: 'assets/bgm/battle.mp3', siege: 'assets/bgm/siege.mp3', duel: 'assets/bgm/duel.mp3', opening: 'assets/bgm/opening.mp3', ending: 'assets/bgm/ending.mp3'
  };
  const AUDIO_VOLUME = 1.0;   // v4.3 — -14 LUFS로 리마스터한 새 오케스트라 BGM을 최대 음량으로
  const MASTER_GAIN = 0.9;
  const MUSIC_LEVEL = 0.9;

  let engine = 'audio';          // 'audio' | 'synth'
  let audioEl = null, audioFail = {}, audioTried = {};
  let current = null, wantTrack = null, playing = false, unlocked = false, pausedByHidden = false;
  // v4.7 — 자동재생 차단(첫 제스처 대기) 상태와 ♪ 첫 터치 안내 배지
  let tapNeeded = false, hintTimer = 0;
  function bgmVolume() {
    let v = 1.0; try { v = YG.Core && YG.Core.settings ? YG.Core.settings().vol : 1.0; } catch (e) { }
    if (v == null || isNaN(v)) v = 1.0;
    return Math.max(0, Math.min(1, v));
  }
  function syncHint() {
    try {
      const en = !!(YG.Core && YG.Core.settings && YG.Core.settings().bgm);
      const show = !!(en && supported() && tapNeeded && !isActuallyPlaying());
      const els = document.querySelectorAll('#btn-sound, #btn-bgm-title, .bgm-hint');
      for (let i = 0; i < els.length; i++) {
        if (els[i].classList && els[i].classList.contains('bgm-hint')) { if (show) els[i].removeAttribute('hidden'); else els[i].setAttribute('hidden', ''); }
        else if (els[i].classList) els[i].classList.toggle('bgm-tap-hint', show);
      }
      // v4.13 — 잠금 상태(첫 터치 전)를 버튼 글자·설명에도 일치시킨다: 🔇(대기) ↔ 🔊(재생 중)
      const bt = document.getElementById('btn-bgm-title');
      if (bt) {
        if (show) { bt.textContent = '🔇 터치하면 BGM 켜짐'; bt.title = '브라우저 자동재생 차단 — 화면을 한 번 터치하면 BGM이 즉시 재생됩니다'; }
        else if (en) { bt.textContent = '🔊 BGM ON'; bt.title = 'BGM 켜짐 — 누르면 BGM 끄기'; }
      }
      const bs = document.getElementById('btn-sound');
      if (bs && show) { bs.textContent = '🔇'; bs.title = '소리 대기 — 화면을 터치하면 BGM이 켜집니다'; }
    } catch (e) { }
  }
  function setTapNeeded(v) { if (tapNeeded === v) return; tapNeeded = v; syncHint(); }

  // ---- WebAudio 신스(폴백) 상태 ----
  let ctx = null, musicGain = null, comp = null, analyser = null, analyserBuf = null;
  let timer = null, retryTimer = null, step = 0, nextTime = 0;
  let noteCount = 0, lastRms = 0, lastPeak = 0, lastSchedAt = 0;

  function supported() { return !!(root.Audio || root.AudioContext || root.webkitAudioContext); }
  function log() { try { if (root.console && root.console.debug) root.console.debug.apply(root.console, ['[BGM]'].concat([].slice.call(arguments))); } catch (e) { } }
  function trackName(id) { return TRACKS[id] ? TRACKS[id].name : id; }

  // ---------- Audio 요소 엔진 ----------
  function ensureAudio() {
    if (audioEl || typeof root.Audio === 'undefined') return audioEl;
    try {
      audioEl = new root.Audio();
      audioEl.loop = true;
      audioEl.preload = 'auto';
      audioEl.volume = AUDIO_VOLUME;
      audioEl.setAttribute('playsinline', '');
      audioEl.addEventListener('error', function () { onAudioError(); });
      audioEl.addEventListener('playing', function () { if (!current) return; playing = true; unlocked = true; setTapNeeded(false); log('playing', current); });
      audioEl.addEventListener('pause', function () { log('pause', current); });
    } catch (e) { audioEl = null; }
    return audioEl;
  }
  function onAudioError() {
    if (!audioEl || !current) return;
    audioFail[current] = true;
    log('audio error on', current, audioEl.error && audioEl.error.code);
    // 이 트랙 파일이 없거나 재생 불가 → 신스 폴백
    switchToSynth('audio-error:' + current);
  }
  function audioCanPlayTrack(id) { return !!AUDIO_FILES[id] && !audioFail[id]; }
  function audioPlay(trackId) {
    const el = ensureAudio();
    if (!el || !audioCanPlayTrack(trackId)) return false;
    const file = AUDIO_FILES[trackId];
    const abs = new URL(file, root.location ? root.location.href : 'http://x/').href;
    if (el.src !== abs) {
      el.src = file;
      try { el.load(); } catch (e) { }
    }
    try { el.volume = Math.max(0, Math.min(1, AUDIO_VOLUME * bgmVolume())); el.loop = true; } catch (e) { }
    let pr = null;
    try { pr = el.play(); } catch (e) { pr = null; }
    if (pr && pr.then) {
      pr.then(function () {
        if (current === trackId) { playing = true; unlocked = true; setTapNeeded(false); log('play ok', trackId); }
      }).catch(function (err) {
        // 자동재생 차단(제스처 대기) — 다음 제스처에서 unlock()이 다시 재생한다. (콘솔 에러 없이 조용히 대기)
        log('play blocked', trackId, err && err.name);
        if (current === trackId) setTapNeeded(true);
        if (unlocked && current === trackId) switchToSynth('play-rejected:' + (err && err.name));
      });
    }
    return true;
  }
  // v4.3 — 제스처 뒤 <audio>가 재생되지 못한 채 멈춰 있으면(무음 WebView) WebAudio 신스로 폴백
  let stallTimer = null;
  function armStallWatch(trackId) {
    if (stallTimer) { clearTimeout(stallTimer); stallTimer = null; }
    if (!audioEl || !trackId) return;
    const t0 = audioEl.currentTime;
    stallTimer = setTimeout(function () {
      stallTimer = null;
      if (engine !== 'audio' || current !== trackId || !audioEl) return;
      if (audioEl.paused || (audioEl.currentTime <= t0 + 0.02 && audioEl.readyState < 3)) {
        if (current === trackId) switchToSynth('gesture-stall:' + trackId);
      }
    }, 900);
  }
  function audioStop() {
    if (!audioEl) return;
    try { audioEl.pause(); } catch (e) { }
  }

  // ---------- WebAudio 신스(폴백) ----------
  function ensureCtx() {
    if (ctx || !(root.AudioContext || root.webkitAudioContext)) return ctx;
    const A = root.AudioContext || root.webkitAudioContext;
    ctx = new A();
    comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 20; comp.ratio.value = 5; comp.attack.value = 0.003; comp.release.value = 0.25;
    musicGain = ctx.createGain();
    musicGain.gain.value = 0.0001;
    analyser = ctx.createAnalyser();
    analyser.fftSize = 2048; analyser.smoothingTimeConstant = 0.5;
    analyserBuf = new Float32Array(analyser.fftSize);
    musicGain.connect(comp); comp.connect(analyser); analyser.connect(ctx.destination);
    return ctx;
  }
  function midi(n) { return 440 * Math.pow(2, (n - 69) / 12); }
  function scheduleNote(freq, t, dur, type, vol, pan, attack) {
    if (!ctx) return;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'triangle'; o.frequency.setValueAtTime(freq, t);
    const a = attack == null ? 0.012 : attack;
    const peak = Math.max(0.02, vol);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0008, t + Math.max(a + 0.03, dur));
    if (pan != null && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; o.connect(g); g.connect(p); p.connect(musicGain); }
    else { o.connect(g); g.connect(musicGain); }
    o.start(t); o.stop(t + dur + 0.08); noteCount++;
  }
  function scheduleBass(freq, t, dur, vol) {
    if (!ctx) return;
    const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(freq, t);
    f.type = 'lowpass'; f.frequency.setValueAtTime(460, t); f.frequency.exponentialRampToValueAtTime(170, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(f); f.connect(g); g.connect(musicGain); o.start(t); o.stop(t + dur + 0.06); noteCount++;
  }
  function schedulePad(notes, t, dur, vol) {
    if (!ctx) return;
    notes.forEach(function (semi, i) {
      const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
      o.type = 'sawtooth'; o.frequency.setValueAtTime(midi(semi), t); o.detune.value = (i - 1) * 6;
      f.type = 'lowpass'; f.frequency.setValueAtTime(800, t); f.frequency.linearRampToValueAtTime(1500, t + dur * 0.5); f.frequency.linearRampToValueAtTime(700, t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + dur * 0.2); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
      o.connect(f); f.connect(g); g.connect(musicGain); o.start(t); o.stop(t + dur + 0.06); noteCount++;
    });
  }
  // v4.7 — 군악(war) 폴백 신스: 금관(brass) · 현악 스타카토 · 심벌즈 · 전쟁북(taiko)
  function scheduleBrass(freq, t, dur, vol, pan) {
    if (!ctx) return;
    for (let d = -1; d <= 1; d += 2) {
      const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
      o.type = 'sawtooth'; o.frequency.setValueAtTime(freq * (d < 0 ? 0.9975 : 1.0025), t);
      f.type = 'lowpass'; f.frequency.setValueAtTime(2600, t); f.frequency.linearRampToValueAtTime(1400, t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.022);
      g.gain.setValueAtTime(vol * 0.85, t + Math.max(0.03, dur * 0.68)); g.gain.exponentialRampToValueAtTime(0.0008, t + dur + 0.09);
      if (pan != null && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; o.connect(f); f.connect(g); g.connect(p); p.connect(musicGain); }
      else { o.connect(f); f.connect(g); g.connect(musicGain); }
      o.start(t); o.stop(t + dur + 0.12); noteCount++;
    }
  }
  function scheduleBrassChord(notes, t, dur, vol) { notes.forEach(function (n, i) { scheduleBrass(midi(n), t, dur, vol, (i - 1) * 0.32); }); }
  function scheduleStr(freq, t, dur, vol) {
    if (!ctx) return;
    const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(freq, t);
    f.type = 'highpass'; f.frequency.value = 260;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0008, t + dur + 0.055);
    o.connect(f); f.connect(g); g.connect(musicGain); o.start(t); o.stop(t + dur + 0.08); noteCount++;
  }
  function scheduleCym(t, vol) {
    if (!ctx) return;
    const len = Math.floor(ctx.sampleRate * 1.0), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    const src = ctx.createBufferSource(); src.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 3000;
    const g = ctx.createGain(); g.gain.value = vol;
    src.connect(f); f.connect(g); g.connect(musicGain); src.start(t); noteCount++;
  }
  function scheduleDrum(ch, t, isAccent) {
    if (!ctx) return;
    if (ch === 'k') {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(isAccent ? 150 : 120, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
      g.gain.setValueAtTime(isAccent ? 0.42 : 0.28, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      o.connect(g); g.connect(musicGain); o.start(t); o.stop(t + 0.2); noteCount++;
    } else if (ch === 't') {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(isAccent ? 98 : 84, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.09);
      g.gain.setValueAtTime(isAccent ? 0.24 : 0.14, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
      o.connect(g); g.connect(musicGain); o.start(t); o.stop(t + 0.15); noteCount++;
    } else if (ch === 's' || ch === 'h') {
      const durS = ch === 's' ? 0.13 : 0.04, len = Math.floor(ctx.sampleRate * durS), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = ctx.createBufferSource(); src.buffer = buf;
      const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = ch === 's' ? 1400 : 6000;
      const g = ctx.createGain(); g.gain.value = ch === 's' ? (isAccent ? 0.15 : 0.09) : 0.035;
      src.connect(f); f.connect(g); g.connect(musicGain); src.start(t); if (ch === 's') noteCount++;
    }
  }
  function readRms() {
    if (!analyser || !analyserBuf) return 0;
    try {
      if (analyser.getFloatTimeDomainData) analyser.getFloatTimeDomainData(analyserBuf);
      else { const b = new Uint8Array(analyser.fftSize); analyser.getByteTimeDomainData(b); for (let i = 0; i < b.length; i++) analyserBuf[i] = (b[i] - 128) / 128; }
      let sum = 0, peak = 0;
      for (let i = 0; i < analyserBuf.length; i++) { const v = analyserBuf[i]; sum += v * v; if (Math.abs(v) > peak) peak = Math.abs(v); }
      lastRms = Math.sqrt(sum / analyserBuf.length); lastPeak = peak;
    } catch (e) { }
    return lastRms;
  }
  function scheduleAhead() {
    if (!ctx || !current) return;
    if (ctx.state === 'suspended') { try { ctx.resume().catch(function () { }); } catch (e) { } return; }
    const T = TRACKS[current]; if (!T) return;
    if (nextTime < ctx.currentTime - 0.5) nextTime = ctx.currentTime + 0.05;
    lastSchedAt = Date.now();
    const stepDur = 60 / T.tempo / 2;
    let guard = 0;
    while (nextTime < ctx.currentTime + 0.4 && guard++ < 32) {
      const s = step, m = T.melody.length, h = T.harmony.length, b = T.bass.length, d = T.drums.length;
      if (T.war) {
        // v4.7 — 긴박·웅장한 오케스트라 군악: 금관 멜로디 + 현악 16분 오스티나토 + 팀파니·전쟁북 + 금관 파워코드 + 심벌즈
        const six = stepDur / 2, semiW = T.melody[s % m], chW = T.harmony[Math.floor(s / 8) % h];
        if (semiW >= 0) {
          scheduleBrass(midi(T.root + 12 + semiW), nextTime, stepDur * 1.8, 0.15 * T.vol, 0.12);
          scheduleBrass(midi(T.root + semiW), nextTime, stepDur * 1.8, 0.075 * T.vol, -0.18);
        }
        for (let k2 = 0; k2 < 2; k2++) {
          const ci = (s * 2 + k2) % 6, toneSemi = [0, chW[1], chW[2], chW[0] + 12, chW[2], chW[1]][ci];
          scheduleStr(midi(T.root + 12 + toneSemi), nextTime + six * k2, six * 0.8, (k2 === 0 ? 0.075 : 0.05) * T.vol);
          scheduleDrum('t', nextTime + six * k2, (s * 2 + k2) % 4 === 0);
        }
        if (s % 2 === 0) scheduleBass(midi(T.root - 24 + T.bass[(Math.floor(s / 2)) % b]), nextTime, stepDur * 1.9, 0.19 * T.vol);
        if (s % 8 === 0) scheduleBrassChord(chW.map(function (c) { return T.root + c; }), nextTime, stepDur * 6.5, 0.05 * T.vol);
        if (s % 8 === 0) scheduleCym(nextTime, 0.10 * T.vol);
        if (s % 8 === 4) scheduleDrum('s', nextTime, true);
        if (s % 8 === 3 || s % 8 === 7) scheduleDrum('s', nextTime, false);
        scheduleDrum('k', nextTime, s % 8 === 0);
        nextTime += stepDur; step++;
        continue;
      }
      const semi = T.melody[s % m];
      if (semi >= 0) {
        const f = midi(T.root + 12 + semi);
        scheduleNote(f, nextTime, stepDur * 0.95, 'triangle', 0.16 * T.vol, -0.15);
        scheduleNote(f * 2, nextTime, stepDur * 0.55, 'sine', 0.05 * T.vol, 0.2);
        if (s % 8 === 0) scheduleNote(f, nextTime, stepDur * 1.9, 'square', 0.06 * T.vol, 0.05);
      }
      if (s % 2 === 0) { const bsemi = T.bass[(Math.floor(s / 2)) % b]; scheduleBass(midi(T.root - 24 + bsemi), nextTime, stepDur * 2.2, 0.20 * T.vol); }
      if (s % 8 === 0) { const chord = T.harmony[(Math.floor(s / 8)) % h]; schedulePad(chord.map(function (c) { return T.root + c; }), nextTime, stepDur * 8.1, 0.05 * T.vol); }
      const ch = T.drums[s % d]; if (ch && ch !== '.') scheduleDrum(ch, nextTime, s % 8 === 0);
      nextTime += stepDur; step++;
    }
    readRms();
  }
  function startScheduler(trackId) {
    if (!ctx || current !== trackId) return;
    if (ctx.state !== 'running') return;
    nextTime = ctx.currentTime + 0.06;
    if (!timer) timer = setInterval(scheduleAhead, 50);
    playing = true; unlocked = true; setTapNeeded(false);
    if (musicGain) { try { musicGain.gain.cancelScheduledValues(ctx.currentTime); musicGain.gain.setTargetAtTime(MUSIC_LEVEL * bgmVolume(), ctx.currentTime, 0.08); } catch (e) { } }
    scheduleAhead();
  }
  function stopSynthTimer() {
    if (timer) { clearInterval(timer); timer = null; }
    if (musicGain && ctx) { try { musicGain.gain.cancelScheduledValues(ctx.currentTime); musicGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.03); } catch (e) { } }
  }
  function switchToSynth(why) {
    if (engine === 'synth' && ctx) return;
    engine = 'synth';
    log('switch to synth:', why);
    audioStop();
    ensureCtx(); if (!ctx) { engine = 'none'; return; }
    const tid = current || wantTrack; if (!tid) return;
    unlocked = true;
    const go = function () { startScheduler(tid); };
    if (ctx.state === 'suspended') { try { ctx.resume().then(go).catch(function () { }); } catch (e) { } } else go();
    if (!retryTimer) {
      retryTimer = setInterval(function () {
        if (engine !== 'synth' || !current) return;
        if (ctx && ctx.state === 'running') { clearInterval(retryTimer); retryTimer = null; startScheduler(current); }
        else if (ctx) { try { ctx.resume().catch(function () { }); } catch (e) { } }
      }, 400);
    }
  }

  // ---------- 공통 ----------
  function isActuallyPlaying() {
    if (engine === 'audio') return !!(audioEl && current && !audioEl.paused && !audioEl.ended);
    if (engine === 'synth') return !!(ctx && current && playing && ctx.state === 'running');
    return false;
  }
  function startTrack(trackId) {
    if (engine === 'audio') {
      if (audioPlay(trackId)) return;
      switchToSynth('no-audio-file:' + trackId);
    }
    if (engine === 'synth') {
      ensureCtx(); if (!ctx) return;
      if (ctx.state === 'suspended') { try { ctx.resume().then(function () { startScheduler(trackId); }).catch(function () { }); } catch (e) { } }
      else startScheduler(trackId);
    }
  }

  const UNLOCK_EVENTS = ['pointerdown', 'touchstart', 'touchend', 'click', 'mousedown', 'keydown'];
  const BGM = YG.BGM = {
    TRACKS: TRACKS,
    AUDIO_FILES: AUDIO_FILES,
    implementation: { engine: 'audio+synth-fallback', audioFiles: 10, audioVolume: AUDIO_VOLUME, masterGain: MASTER_GAIN, compressor: true, analyser: true, unlockEvents: UNLOCK_EVENTS, v43: 'orchestral-remaster -14LUFS · gesture-stall fallback', v47: 'war BGM remaster (battle 144/siege 137/duel 155 BPM, -14 LUFS) · first-gesture unlock · tap hint' },
    tapNeeded: function () { return tapNeeded; },
    trackForSeason: function (month) {
      const m = ((month - 1) % 12 + 12) % 12 + 1;
      if (m >= 3 && m <= 5) return 'spring';
      if (m >= 6 && m <= 8) return 'summer';
      if (m >= 9 && m <= 11) return 'autumn';
      return 'winter';
    },
    current: function () { return current; },
    playing: isActuallyPlaying,
    isPlaying: isActuallyPlaying,
    isUnlocked: function () { return unlocked; },
    supported: supported,
    engineName: function () { return engine; },
    audioElement: function () { return audioEl; },
    trackForScreen: function (screen, month) {
      if (screen === 'battle') return 'battle';
      if (screen === 'town') return 'town';
      if (screen === 'opening') return 'opening';
      if (screen === 'ending') return 'ending';
      if (screen === 'duel') return 'duel';
      return BGM.trackForSeason(month || 1);
    },
    play: function (trackId) {
      if (!TRACKS[trackId]) return;
      const en = YG.Core && YG.Core.settings().bgm;
      if (!en) { current = trackId; audioStop(); playing = false; setTapNeeded(false); return; }
      wantTrack = trackId;
      if (current === trackId && isActuallyPlaying()) return;
      if (current !== trackId) { current = trackId; step = 0; }
      if (engine === 'audio') startTrack(trackId);
      else if (engine === 'synth') startTrack(trackId);
      else { engine = 'audio'; startTrack(trackId); }
    },
    resume: function () {
      const en = YG.Core && YG.Core.settings().bgm; if (!en) return;
      const t = current || wantTrack; if (!t) return;
      current = t; startTrack(t);
    },
    stop: function () {
      playing = false; wantTrack = null; setTapNeeded(false);
      audioStop();
      if (timer) { clearInterval(timer); timer = null; }
      if (retryTimer) { clearInterval(retryTimer); retryTimer = null; }
      if (musicGain && ctx) { try { musicGain.gain.cancelScheduledValues(ctx.currentTime); musicGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.05); } catch (e) { } }
    },
    unlock: function () {
      unlocked = true;
      const t = current || wantTrack;
      const en = YG.Core && YG.Core.settings().bgm;
      try { const c = ensureCtx(); if (c && c.state === 'suspended') c.resume(); } catch (e) { }
      if (t && en) {
        if (engine === 'audio') {
          if (audioEl && !audioEl.paused && audioEl.src && !audioEl.ended) { playing = true; setTapNeeded(false); return true; }
          audioPlay(t); armStallWatch(t);
        } else if (engine === 'synth') {
          ensureCtx();
          if (ctx && ctx.state === 'suspended') { try { ctx.resume().then(function () { startScheduler(t); }).catch(function () { }); } catch (e) { } }
          else if (ctx) startScheduler(t);
        }
      }
      return true;
    },
    init: function () {
      if (!supported()) return;
      ensureAudio();
      // BGM 기본 ON — 첫 화면부터 바로 재생 시도(자동재생 허용 기기), 차단되면 조용히 기다렸다가 첫 터치에서 즉시 재생
      // v4.12 — 첫 화면 트랙을 미리 대기열에 올려 둔다: 자동재생이 막힌 기기에서도 '아무 곳이나 첫 터치'만으로 즉시 재생
      if (!wantTrack && !current) { try { wantTrack = BGM.trackForSeason((YG.Core.state() && YG.Core.state().month) || 1); current = wantTrack; } catch (e) { } }
      if (YG.Core && YG.Core.settings().bgm) {
        const t = wantTrack || current;
        if (t) { current = t; if (engine === 'audio') startTrack(t); }
      }
      // v4.7 — 켜자마자 AudioContext 도 함께 생성·resume 시도(허용 기기에서는 즉시 소리, 차단 기기에서는 첫 제스처에서 그대로 재개)
      try { const c = ensureCtx(); if (c && c.state === 'suspended') { const pr = c.resume(); if (pr && pr.catch) pr.catch(function () { }); } } catch (e) { }
      syncHint();
      let gestureSeen = 0;
      const onGesture = function () {
        const t = current || wantTrack;
        if (!t || !(YG.Core && YG.Core.settings().bgm)) return;
        gestureSeen++;
        // v4.7 — 문서 전역 첫 제스처(어디를 눌러도)에서 AudioContext.resume() + 현재 씬 BGM 재생을 한 번에 언락
        try { const c = ensureCtx(); if (c && c.state === 'suspended') c.resume(); } catch (e) { }
        if (engine === 'audio') {
          unlocked = true;
          if (!audioEl || audioEl.paused) { audioPlay(t); armStallWatch(t); }
          else if (tapNeeded) setTapNeeded(false);
        } else if (engine === 'synth') {
          // 이전 제스처에서 <audio>가 막혀 신스로 폴백했었다면, 새 제스처에서 오디오를 한 번 더 시도한다 (되면 원래 음원, 안 되면 신스 유지)
          if (audioEl && audioEl.paused && !audioFail[t]) {
            stopSynthTimer();
            engine = 'audio';
            unlocked = true;
            audioPlay(t); armStallWatch(t);
          } else BGM.unlock();
        }
      };
      UNLOCK_EVENTS.forEach(function (ev) { root.addEventListener(ev, onGesture, { capture: true, passive: true }); });
      // 백그라운드로 가면 일시정지, 돌아오면 이어서 재생
      const onVis = function () {
        if (!(YG.Core && YG.Core.settings().bgm)) return;
        const t = current || wantTrack;
        if (!t) return;
        if (document.visibilityState === 'hidden') { pausedByHidden = isActuallyPlaying(); audioStop(); }
        else if (pausedByHidden) { pausedByHidden = false; startTrack(t); }
      };
      try { document.addEventListener('visibilitychange', onVis); } catch (e) { }
      root.addEventListener('pageshow', function () { const t = current || wantTrack; if (t && YG.Core && YG.Core.settings().bgm && !isActuallyPlaying()) startTrack(t); });
    },
    // 진단: 엔진·트랙·재생 상태·현재 재생 시간/길이·RMS(신스 또는 probe 측정값)
    diag: function () {
      if (engine === 'synth') readRms();
      const a = audioEl;
      return {
        engine: engine, supported: supported(),
        state: engine === 'audio' ? (isActuallyPlaying() ? 'running' : (unlocked ? 'idle' : 'suspended')) : (ctx ? ctx.state : 'none'),
        current: current, wantTrack: wantTrack, playing: isActuallyPlaying(), unlocked: unlocked,
        gain: engine === 'audio' ? (a ? a.volume : AUDIO_VOLUME) : (musicGain ? musicGain.gain.value : 0),
        masterGain: MASTER_GAIN, notes: engine === 'audio' ? step : noteCount, rms: lastRms, peak: lastPeak, analyser: !!analyser, step: step, sampleRate: ctx ? ctx.sampleRate : 0,
        tapNeeded: tapNeeded, vol: bgmVolume(), ctxState: ctx ? ctx.state : 'none',
        audio: a ? { paused: a.paused, ended: a.ended, currentTime: a.currentTime, duration: isFinite(a.duration) ? a.duration : 0, readyState: a.readyState, loop: a.loop, volume: a.volume, muted: a.muted, src: a.currentSrc || a.src, error: a.error ? a.error.code : 0 } : null,
        audioFail: Object.keys(audioFail), files: AUDIO_FILES
      };
    },
    // QA: 요청 트랙을 실제로 재생하고 0.9초 뒤 상태 + (별도 AudioContext로) 실제 신호 RMS/피크를 측정해 반환
    probe: function (trackId) {
      const tid = trackId || current || 'battle';
      wantTrack = tid; current = tid; unlocked = true; step = 0;
      if (engine === 'audio') startTrack(tid);
      return new Promise(function (resolve) {
        if (engine !== 'audio' || typeof root.AudioContext === 'undefined') { setTimeout(function () { resolve(BGM.diag()); }, 950); return; }
        // 실제 mp3 출력 신호를 별도 Audio 요소 + AnalyserNode로 계측
        let el2 = null, pctx = null, out = { probeRms: 0, probePeak: 0, probeTime: 0, probePaused: true, probeDuration: 0, probeError: 0 };
        try {
          el2 = new root.Audio(AUDIO_FILES[tid]); el2.loop = true; el2.volume = 0.8;
          pctx = new (root.AudioContext || root.webkitAudioContext)();
          const src = pctx.createMediaElementSource(el2), an = pctx.createAnalyser(); an.fftSize = 2048;
          src.connect(an); an.connect(pctx.destination);
          if (pctx.state === 'suspended') { try { pctx.resume(); } catch (e) { } }
          el2.play().catch(function () { });
          const buf = new Float32Array(an.fftSize);
          setTimeout(function () {
            try {
              an.getFloatTimeDomainData(buf);
              let sum = 0, pk = 0; for (let i = 0; i < buf.length; i++) { const v = buf[i]; sum += v * v; if (Math.abs(v) > pk) pk = Math.abs(v); }
              out.probeRms = Math.sqrt(sum / buf.length); out.probePeak = pk;
              out.probeTime = el2.currentTime; out.probePaused = el2.paused; out.probeDuration = isFinite(el2.duration) ? el2.duration : 0;
              out.probeError = el2.error ? el2.error.code : 0;
            } catch (e) { }
            try { el2.pause(); pctx.close(); } catch (e) { }
            const d = BGM.diag(); for (const k in out) d[k] = out[k]; resolve(d);
          }, 900);
        } catch (e) {
          setTimeout(function () { resolve(BGM.diag()); }, 900);
        }
      });
    }
  };
})(window);
