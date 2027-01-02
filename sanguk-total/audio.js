/* ============================================================
   《삼국 패권전》 — 소리
   BGM 5곡(WebAudio AudioBuffer, 크로스페이드·무이음 루프)
   + 절차적 효과음(말발굽·화살·검격·함성·북·클릭·승전)
   ============================================================ */
window.ST_AUDIO = (function () {
  'use strict';
  const BGM_FILES = {
    title: 'assets/bgm/title.mp3',
    map: 'assets/bgm/map.mp3',
    battle: 'assets/bgm/battle.mp3',
    duel: 'assets/bgm/duel.mp3',
    victory: 'assets/bgm/victory.mp3'
  };
  let ctx = null, master = null, bgmBus = null, sfxBus = null;
  const buffers = {};
  const loading = {};
  let curName = null, curSrc = null, curGain = null;
  let wanted = null;
  let soundOn = true;
  let noiseBuf = null;
  let listeners = [];
  let unlocked = false;

  function notify() {
    listeners.forEach((fn) => { try { fn(state()); } catch (e) {} });
  }
  function state() {
    let s = 'off';
    if (ctx && ctx.state === 'running' && soundOn) s = 'on';
    else if (soundOn && wanted) s = 'locked';
    return { status: s, bgm: curName || wanted, on: soundOn, hasCtx: !!ctx };
  }
  function onChange(fn) { listeners.push(fn); fn(state()); return () => { listeners = listeners.filter((f) => f !== fn); }; }

  function ensureCtx() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try { ctx = new AC(); } catch (e) { ctx = null; return null; }
    master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
    bgmBus = ctx.createGain(); bgmBus.gain.value = 0.62; bgmBus.connect(master);
    sfxBus = ctx.createGain(); sfxBus.gain.value = 0.7; sfxBus.connect(master);
    // white noise buffer
    const len = ctx.sampleRate * 1.5;
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    ctx.onstatechange = () => { notify(); };
    return ctx;
  }

  async function loadBuffer(name) {
    if (buffers[name]) return buffers[name];
    if (loading[name]) return loading[name];
    loading[name] = (async () => {
      try {
        const res = await fetch(BGM_FILES[name]);
        if (!res.ok) throw new Error('http ' + res.status);
        const ab = await res.arrayBuffer();
        ensureCtx();
        const buf = await ctx.decodeAudioData(ab);
        buffers[name] = buf;
        return buf;
      } catch (e) {
        console.warn('BGM load failed:', name, e);
        return null;
      }
    })();
    return loading[name];
  }

  function stopCurrent(fade) {
    if (!curSrc) return;
    const src = curSrc, g = curGain;
    curSrc = null; curGain = null;
    try {
      const t = ctx.currentTime;
      g.gain.cancelScheduledValues(t);
      g.gain.setValueAtTime(g.gain.value, t);
      g.gain.linearRampToValueAtTime(0.0001, t + (fade || 1.1));
      src.stop(t + (fade || 1.1) + 0.05);
      src.onended = () => { try { g.disconnect(); } catch (e) {} };
    } catch (e) { try { src.stop(); } catch (e2) {} }
  }

  function startBuffer(name, fade) {
    const buf = buffers[name];
    if (!buf) return;
    const src = ctx.createBufferSource();
    src.buffer = buf; src.loop = true;
    const g = ctx.createGain();
    g.gain.value = 0.0001;
    src.connect(g); g.connect(bgmBus);
    const t = ctx.currentTime;
    g.gain.linearRampToValueAtTime(1.0, t + (fade || 1.2));
    src.start(t);
    curSrc = src; curGain = g; curName = name;
  }

  // BGM 전환 (크로스페이드) — 잠금 상태면 대기열에만 저장
  function playBgm(name, opts) {
    opts = opts || {};
    wanted = name;
    if (!ctx || ctx.state !== 'running' || !soundOn) { notify(); return; }
    if (curName === name && curSrc) return;
    loadBuffer(name).then((buf) => {
      if (!buf || wanted !== name) return;
      if (!ctx || ctx.state !== 'running' || !soundOn) return;
      if (curName === name && curSrc) return;
      stopCurrent(opts.fade || 1.1);
      startBuffer(name, opts.fade || 1.2);
      notify();
    });
  }

  // 전역 언락 (첫 터치/키 → AudioContext resume + 대기 BGM 시작)
  function unlock() {
    ensureCtx();
    if (!ctx) return;
    const go = () => {
      if (ctx.state === 'running') {
        if (!unlocked) { unlocked = true; }
        notify();
        if (soundOn && wanted && !curSrc) {
          const n = wanted;
          loadBuffer(n).then((buf) => {
            if (buf && wanted === n && soundOn && !curSrc && ctx.state === 'running') {
              stopCurrent(0.1); startBuffer(n, 0.5); notify();
            }
          });
        }
      }
    };
    if (ctx.state !== 'running') {
      ctx.resume().then(go).catch(() => {});
    } else go();
  }

  function tryInitialPlay(name) {
    wanted = name;
    ensureCtx();
    if (!ctx) { notify(); return; }
    // 로드 즉시 재생 시도 (브라우저가 허용하면 바로 재생)
    loadBuffer(name).then((buf) => {
      if (!buf) return;
      if (ctx.state === 'running' && wanted === name && soundOn && !curSrc) {
        stopCurrent(0.1); startBuffer(name, 0.4); notify();
      } else {
        ctx.resume().then(() => {
          if (ctx.state === 'running' && wanted === name && soundOn && !curSrc) {
            stopCurrent(0.1); startBuffer(name, 0.4); notify();
          }
        }).catch(() => {});
      }
      notify();
    });
    notify();
  }

  function setSound(on) {
    soundOn = !!on;
    if (!ctx) { notify(); return; }
    if (master) master.gain.setTargetAtTime(soundOn ? 0.9 : 0.0001, ctx.currentTime, 0.08);
    if (soundOn) unlock();
    notify();
  }
  function toggleSound() { setSound(!soundOn); return soundOn; }

  // ---- 효과음 (절차적) ----
  function envGain(t0, a, d, peak) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d);
    return g;
  }
  function tone(type, f0, f1, t0, dur, peak, dest) {
    const o = ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t0);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
    const g = envGain(t0, Math.min(0.02, dur * 0.2), dur, peak);
    o.connect(g); g.connect(dest || sfxBus);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }
  function noise(t0, dur, peak, dest, attack, filterType, freq, q) {
    const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    const g = envGain(t0, attack || 0.008, dur, peak);
    let node = s;
    if (filterType) {
      const f = ctx.createBiquadFilter(); f.type = filterType; f.frequency.value = freq || 1000; f.Q.value = q || 0.8;
      s.connect(f); node = f;
    }
    node.connect(g); g.connect(dest || sfxBus);
    s.start(t0); s.stop(t0 + dur + 0.08);
  }
  // v1.9: 결과 바로 보기(스킵) 등 빠른 시뮬레이션 중에는 효과음을 잠시 억제한다
  let sfxHold = 0;
  function holdSfx(on) { sfxHold = Math.max(0, sfxHold + (on ? 1 : -1)); }
  function sfx(name, vol) {
    if (sfxHold > 0) return;
    if (!ctx || ctx.state !== 'running' || !soundOn) return;
    const v = (vol == null ? 1 : vol);
    const t = ctx.currentTime + 0.005;
    try {
      switch (name) {
        case 'click': tone('triangle', 900, 620, t, 0.06, 0.16 * v); break;
        case 'select': tone('sine', 660, 990, t, 0.09, 0.16 * v); tone('sine', 1320, 1320, t + 0.04, 0.1, 0.08 * v); break;
        case 'coin': tone('sine', 1560, 1560, t, 0.12, 0.14 * v); tone('sine', 2080, 2080, t + 0.06, 0.16, 0.12 * v); break;
        case 'drum':
          tone('sine', 120, 42, t, 0.34, 0.6 * v);
          noise(t, 0.12, 0.28 * v, null, 0.004, 'lowpass', 320);
          break;
        case 'drum2':
          tone('sine', 96, 40, t, 0.26, 0.45 * v);
          tone('sine', 150, 55, t + 0.13, 0.28, 0.5 * v);
          break;
        case 'arrow':
          noise(t, 0.22, 0.22 * v, null, 0.01, 'bandpass', 2400, 1.6);
          tone('sawtooth', 1600, 280, t, 0.2, 0.07 * v);
          break;
        case 'arrowhit':
          noise(t, 0.07, 0.2 * v, null, 0.002, 'bandpass', 1400, 1.2);
          tone('sine', 220, 110, t, 0.06, 0.15 * v);
          break;
        case 'clash':
          noise(t, 0.07, 0.26 * v, null, 0.001, 'highpass', 3000);
          tone('square', 2300 + Math.random() * 400, 1200, t, 0.09, 0.09 * v);
          tone('triangle', 3200 + Math.random() * 500, 1800, t + 0.01, 0.08, 0.07 * v);
          break;
        case 'horse':
          for (let i = 0; i < 4; i++) {
            tone('sine', 130 - i * 6, 52, t + i * 0.11, 0.09, 0.32 * v);
            noise(t + i * 0.11, 0.05, 0.12 * v, null, 0.002, 'lowpass', 400);
          }
          break;
        case 'horn':
          tone('sawtooth', 196, 196, t, 0.9, 0.16 * v);
          tone('sawtooth', 294, 294, t + 0.05, 0.85, 0.12 * v);
          tone('sine', 392, 392, t + 0.1, 0.8, 0.08 * v);
          break;
        case 'shout':
          noise(t, 0.55, 0.26 * v, null, 0.06, 'bandpass', 620, 0.7);
          noise(t + 0.05, 0.45, 0.14 * v, null, 0.08, 'bandpass', 1150, 0.9);
          break;
        case 'gong':
          tone('sine', 220, 210, t, 1.2, 0.28 * v);
          tone('sine', 334, 322, t, 1.0, 0.14 * v);
          tone('sine', 552, 530, t, 0.7, 0.08 * v);
          noise(t, 0.5, 0.1 * v, null, 0.01, 'bandpass', 2500, 1.5);
          break;
        case 'victory':
          [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
            tone('triangle', f, f, t + i * 0.12, 0.6, 0.16 * v);
            tone('sawtooth', f / 2, f / 2, t + i * 0.12, 0.5, 0.06 * v);
          });
          noise(t + 0.4, 0.7, 0.16 * v, null, 0.05, 'highpass', 5000);
          break;
        case 'bond':
          [392, 493.88, 587.33, 783.99, 987.77].forEach((f, i) => tone('sine', f, f, t + i * 0.09, 0.9, 0.1 * v));
          break;
        case 'fail':
          tone('sawtooth', 330, 196, t, 0.35, 0.14 * v);
          tone('sine', 196, 130, t + 0.12, 0.4, 0.12 * v);
          break;
        case 'thunder':
          noise(t, 1.0, 0.32 * v, null, 0.02, 'lowpass', 180);
          tone('sine', 70, 35, t, 0.9, 0.4 * v);
          break;
        default: tone('sine', 700, 700, t, 0.05, 0.12 * v);
      }
    } catch (e) { /* ignore */ }
  }

  // 첫 제스처에서 언락 · v1.16: 캡처 단계 + 더 많은 입력(첫 터치 즉시)에서 확실히 resume/재생
  function bindUnlock() {
    let last = 0;
    const h = () => { const n = Date.now(); if (n - last < 250 && ctx && ctx.state === 'running') return; last = n; unlock(); };
    ['pointerdown', 'touchstart', 'touchend', 'mousedown', 'keydown', 'click'].forEach((ev) => {
      window.addEventListener(ev, h, { capture: true, passive: true });
    });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) unlock();
    });
  }
  bindUnlock();

  return { playBgm, tryInitialPlay, sfx, holdSfx, setSound, toggleSound, unlock, state, onChange, get ctx() { return ctx; } };
})();
