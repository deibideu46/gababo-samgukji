/* ============================================================
   가바보영걸삼국 — WebAudio 오케스트라풍 BGM (v2.2 — 재생 버그 수정)
   계절별 지도 테마 4곡(봄·여름·가을·겨울) · 마을 · 전투 · 일기토 · 오프닝 · 엔딩
   - 마스터 게인 0.9 + 컴프레서 + AnalyserNode (실제 출력 레벨 검증 가능)
   - suspended 상태에서 resume() 완료를 확인한 뒤 스케줄러 시작
   - pointerdown / touchstart / click / keydown 어느 터치에도 즉시 unlock
   - 재생 중 ctx가 suspended로 돌아가면 자동 재개 (WebView 대응)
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
    battle: {
      name: '전투 — 출진', tempo: 140, root: 55, scale: [0, 1, 3, 5, 7, 8, 10],
      melody: [0, 0, 3, 0, 5, 3, 1, 0, 7, 7, 5, 3, 1, 0, 1, 3, 0, 0, 3, 5, 7, 8, 7, 5, 3, 5, 3, 1, 0, 1, 0, -1],
      harmony: [[0, 3, 7], [0, 3, 7], [1, 5, 8], [0, 3, 7], [8, 12, 15], [7, 10, 14], [5, 8, 12], [0, 3, 7]],
      bass: [0, 0, 0, 0, 8, 8, 1, 0],
      drums: 'kskkhskkkskkhsss', vol: 1.0
    },
    duel: {
      name: '일기토 — 일합필승', tempo: 158, root: 57, scale: [0, 1, 3, 5, 6, 8, 10],
      melody: [0, 3, 6, 3, 0, 3, 8, 6, 10, 8, 6, 3, 1, 3, 6, 0, 12, 10, 8, 6, 3, 6, 8, 10, 6, 3, 1, 0, 3, 6, 8, 0],
      harmony: [[0, 3, 6], [3, 6, 10], [1, 5, 8], [0, 3, 6], [8, 11, 15], [6, 10, 13], [3, 6, 10], [0, 3, 6]],
      bass: [0, 0, 3, 3, 8, 8, 1, 0],
      drums: 'kskskskksskskskk', vol: 1.0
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

  const MASTER_GAIN = 0.9;       // 마스터 출력 (컴프레서 전)
  const MUSIC_LEVEL = 0.9;       // musicGain 목표값
  let ctx = null, musicGain = null, comp = null, analyser = null, analyserBuf = null;
  let current = null, timer = null, retryTimer = null, step = 0, nextTime = 0, unlocked = false, playing = false;
  let noteCount = 0, lastRms = 0, lastPeak = 0, lastSchedAt = 0;
  let wantTrack = null;

  function supported() { return !!(root.AudioContext || root.webkitAudioContext); }
  function ensureCtx() {
    if (ctx || !supported()) return ctx;
    const A = root.AudioContext || root.webkitAudioContext;
    ctx = new A();
    comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 20; comp.ratio.value = 5; comp.attack.value = 0.003; comp.release.value = 0.25;
    musicGain = ctx.createGain();
    musicGain.gain.value = 0.0001;
    analyser = ctx.createAnalyser();
    analyser.fftSize = 2048; analyser.smoothingTimeConstant = 0.5;
    analyserBuf = new Float32Array(analyser.fftSize);
    musicGain.connect(comp);
    comp.connect(analyser);
    analyser.connect(ctx.destination);
    return ctx;
  }
  function midi(n) { return 440 * Math.pow(2, (n - 69) / 12); }
  function schedTime() { return Math.max(ctx.currentTime + 0.04, nextTime); }

  function scheduleNote(freq, t, dur, type, vol, pan, attack) {
    if (!ctx) return;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'triangle'; o.frequency.setValueAtTime(freq, t);
    const a = attack == null ? 0.012 : attack;
    const peak = Math.max(0.02, vol);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0008, t + Math.max(a + 0.03, dur));
    if (pan != null && ctx.createStereoPanner) {
      const p = ctx.createStereoPanner(); p.pan.value = pan;
      o.connect(g); g.connect(p); p.connect(musicGain);
    } else { o.connect(g); g.connect(musicGain); }
    o.start(t); o.stop(t + dur + 0.08);
    noteCount++;
  }
  function scheduleBass(freq, t, dur, vol) {
    if (!ctx) return;
    const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(freq, t);
    f.type = 'lowpass'; f.frequency.setValueAtTime(460, t); f.frequency.exponentialRampToValueAtTime(170, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(f); f.connect(g); g.connect(musicGain); o.start(t); o.stop(t + dur + 0.06);
    noteCount++;
  }
  function schedulePad(notes, t, dur, vol) {
    if (!ctx) return;
    notes.forEach(function (semi, i) {
      const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
      o.type = 'sawtooth'; o.frequency.setValueAtTime(midi(semi), t); o.detune.value = (i - 1) * 6;
      f.type = 'lowpass'; f.frequency.setValueAtTime(800, t); f.frequency.linearRampToValueAtTime(1500, t + dur * 0.5); f.frequency.linearRampToValueAtTime(700, t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + dur * 0.2); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
      o.connect(f); f.connect(g); g.connect(musicGain); o.start(t); o.stop(t + dur + 0.06);
      noteCount++;
    });
  }
  function scheduleDrum(ch, t, isAccent) {
    if (!ctx) return;
    if (ch === 'k') {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(isAccent ? 150 : 120, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
      g.gain.setValueAtTime(isAccent ? 0.42 : 0.28, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      o.connect(g); g.connect(musicGain); o.start(t); o.stop(t + 0.2);
      noteCount++;
    } else if (ch === 's') {
      const len = Math.floor(ctx.sampleRate * 0.13), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = ctx.createBufferSource(); src.buffer = buf;
      const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 1400;
      const g = ctx.createGain(); g.gain.value = isAccent ? 0.15 : 0.09;
      src.connect(f); f.connect(g); g.connect(musicGain); src.start(t);
      noteCount++;
    } else if (ch === 'h') {
      const len = Math.floor(ctx.sampleRate * 0.04), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = ctx.createBufferSource(); src.buffer = buf;
      const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 6000;
      const g = ctx.createGain(); g.gain.value = 0.035;
      src.connect(f); f.connect(g); g.connect(musicGain); src.start(t);
    }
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
      const s = step;
      const m = T.melody.length, h = T.harmony.length, b = T.bass.length, d = T.drums.length;
      const semi = T.melody[s % m];
      if (semi >= 0) {
        const f = midi(T.root + 12 + semi);
        scheduleNote(f, nextTime, stepDur * 0.95, 'triangle', 0.16 * T.vol, -0.15);
        scheduleNote(f * 2, nextTime, stepDur * 0.55, 'sine', 0.05 * T.vol, 0.2);
        if (s % 8 === 0) scheduleNote(f, nextTime, stepDur * 1.9, 'square', 0.06 * T.vol, 0.05);
      }
      if (s % 2 === 0) {
        const bsemi = T.bass[(Math.floor(s / 2)) % b];
        scheduleBass(midi(T.root - 24 + bsemi), nextTime, stepDur * 2.2, 0.20 * T.vol);
      }
      if (s % 8 === 0) {
        const chord = T.harmony[(Math.floor(s / 8)) % h];
        schedulePad(chord.map(function (c) { return T.root + c; }), nextTime, stepDur * 8.1, 0.05 * T.vol);
      }
      const ch = T.drums[s % d];
      if (ch && ch !== '.') scheduleDrum(ch, nextTime, s % 8 === 0);
      nextTime += stepDur; step++;
    }
    readRms();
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

  function startScheduler(trackId) {
    if (!ctx || current !== trackId) return;
    if (ctx.state !== 'running') return; // resume 완료 후 재시도
    nextTime = ctx.currentTime + 0.06;
    if (!playing) {
      playing = true;
      if (timer) clearInterval(timer);
      timer = setInterval(scheduleAhead, 50);
    }
    if (musicGain) {
      try {
        musicGain.gain.cancelScheduledValues(ctx.currentTime);
        musicGain.gain.setTargetAtTime(MUSIC_LEVEL, ctx.currentTime, 0.08);
      } catch (e) { }
    }
    scheduleAhead();
  }

  const UNLOCK_EVENTS = ['pointerdown', 'touchstart', 'touchend', 'click', 'mousedown', 'keydown'];
  const BGM = YG.BGM = {
    TRACKS: TRACKS,
    implementation: { masterGain: MASTER_GAIN, musicLevel: MUSIC_LEVEL, compressor: true, analyser: true, unlockEvents: UNLOCK_EVENTS },
    trackForSeason: function (month) {
      const m = ((month - 1) % 12 + 12) % 12 + 1;
      if (m >= 3 && m <= 5) return 'spring';
      if (m >= 6 && m <= 8) return 'summer';
      if (m >= 9 && m <= 11) return 'autumn';
      return 'winter';
    },
    current: function () { return current; },
    isPlaying: function () { return playing; },
    isUnlocked: function () { return unlocked; },
    supported: supported,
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
      if (!en) { current = trackId; return; }
      wantTrack = trackId;
      if (current === trackId && playing && ctx && ctx.state === 'running') return;
      ensureCtx(); if (!ctx) return;
      if (current !== trackId) { current = trackId; step = 0; }
      const tryStart = function () { startScheduler(trackId); };
      if (ctx.state === 'suspended') {
        try { ctx.resume().then(tryStart).catch(function () { }); } catch (e) { }
        // WebView에서 resume가 늦게 풀리는 경우를 대비해 재시도
        if (!retryTimer) {
          retryTimer = setInterval(function () {
            if (!ctx || !current || !playing && !wantTrack) return;
            if (ctx.state === 'running') { clearInterval(retryTimer); retryTimer = null; if (current) startScheduler(current); }
            else { try { ctx.resume().catch(function () { }); } catch (e) { } }
          }, 350);
        }
      } else tryStart();
    },
    resume: function () {
      const en = YG.Core && YG.Core.settings().bgm; if (!en) return;
      ensureCtx(); if (!ctx) return;
      if (ctx.state === 'suspended') { try { ctx.resume().then(function () { if (current || wantTrack) BGM.play(current || wantTrack); }).catch(function () { }); } catch (e) { } }
      else { if (current || wantTrack) BGM.play(current || wantTrack); }
    },
    stop: function () {
      if (timer) { clearInterval(timer); timer = null; }
      if (retryTimer) { clearInterval(retryTimer); retryTimer = null; }
      playing = false; wantTrack = null;
      if (musicGain && ctx) { try { musicGain.gain.cancelScheduledValues(ctx.currentTime); musicGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.05); } catch (e) { } }
    },
    unlock: function () {
      ensureCtx(); if (!ctx) return false;
      if (unlocked && ctx.state === 'running' && playing) return true;
      const finish = function () {
        unlocked = true;
        if (musicGain) { try { musicGain.gain.setTargetAtTime(MUSIC_LEVEL, ctx.currentTime, 0.08); } catch (e) { } }
        const target = current || wantTrack;
        if (target && YG.Core && YG.Core.settings().bgm) { current = target; if (!playing || ctx.state === 'running') BGM.play(target); }
      };
      if (ctx.state === 'suspended') {
        try { ctx.resume().then(finish).catch(function () { }); } catch (e) { }
      } else finish();
      return ctx.state === 'running';
    },
    init: function () {
      if (!supported()) return;
      ensureCtx();
      if (ctx && ctx.state === 'suspended') { try { ctx.resume().catch(function () { }); } catch (e) { } }
      if (ctx && ctx.state === 'running') unlocked = true;
      // 첫 터치/클릭/키 입력이 오면 즉시 재생 — 한 번에 성공하지 못해도(WebView 이벤트 종류 차이) 실제 재생될 때까지 계속 잡는다.
      const onGesture = function () {
        const done = BGM.unlock();
        if (done && ctx && ctx.state === 'running' && playing) {
          UNLOCK_EVENTS.forEach(function (ev) { root.removeEventListener(ev, onGesture, true); });
          try { document.removeEventListener('visibilitychange', onVisible); } catch (e) { }
        }
      };
      const onVisible = function () {
        if (document.visibilityState !== 'visible' || !ctx) return;
        if (ctx.state === 'suspended') { try { ctx.resume().then(function () { if (current || wantTrack) BGM.play(current || wantTrack); }).catch(function () { }); } catch (e) { } }
        else if ((current || wantTrack) && !playing) BGM.play(current || wantTrack);
      };
      UNLOCK_EVENTS.forEach(function (ev) { root.addEventListener(ev, onGesture, { capture: true, passive: true }); });
      try { document.addEventListener('visibilitychange', onVisible); } catch (e) { }
      root.addEventListener('pageshow', onVisible);
      if (ctx && ctx.state === 'running') onGesture();
    },
    // 진단: 현재 AudioContext 상태·게인·노트 수·AnalyserNode RMS
    diag: function () {
      if (ctx) readRms();
      return {
        supported: supported(), state: ctx ? ctx.state : 'none', current: current, playing: playing, unlocked: unlocked,
        gain: musicGain ? musicGain.gain.value : 0, masterGain: MASTER_GAIN, notes: noteCount,
        rms: lastRms, peak: lastPeak, analyser: !!analyser, step: step, sampleRate: ctx ? ctx.sampleRate : 0
      };
    },
    // QA용: 오디오를 실제로 재생하고 RMS를 측정해 반환 (제스처/자동재생 허용 환경에서 동작)
    probe: function (trackId) {
      const tid = trackId || current || 'battle';
      ensureCtx();
      if (!ctx) return Promise.resolve(BGM.diag());
      wantTrack = tid;
      const run = function () {
        unlocked = true; current = tid; step = 0;
        startScheduler(tid);
        return new Promise(function (resolve) {
          setTimeout(function () { resolve(BGM.diag()); }, 950);
        });
      };
      if (ctx.state === 'suspended') {
        return ctx.resume().then(run).catch(function () { return BGM.diag(); });
      }
      return run();
    }
  };
})(window);
