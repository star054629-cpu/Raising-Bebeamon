/* ===========================
   BABYGOCHI — script.js
=========================== */

// ─── Audio Context (lazy) ───────────────────────────────────────────────────
let audioCtx = null;
function getAudioCtx() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  return audioCtx;
}

// ─── State ──────────────────────────────────────────────────────────────────
const DEFAULTS = {
  exp: 0,
  points: 0,
  waterGauge: 50,
  postureGauge: 50,
  sleepGauge: 50,
  isSleeping: false,
  muted: false,
};

let state = { ...DEFAULTS };
let postureTimerInterval = null;
let postureTimerSec = 0;
let decayInterval = null;
let sleepExpInterval = null;

// ─── Level config ────────────────────────────────────────────────────────────
const LEVELS = [
  { min: 0,   max: 100, lv: 1, emoji: '🐻', name: '꼬물이 아기 곰',      evo: null },
  { min: 101, max: 300, lv: 2, emoji: '🐼', name: '말랑말랑 촉촉 곰',   evo: '🐼' },
  { min: 301, max: Infinity, lv: 3, emoji: '🐻', name: '근엄직립 우람 곰', evo: '🐻👑' },
];

function getCurrentLevel() {
  return LEVELS.slice().reverse().find(l => state.exp >= l.min) || LEVELS[0];
}

// ─── Persistence ────────────────────────────────────────────────────────────
function saveState() {
  const toSave = { ...state, isSleeping: false }; // don't persist sleeping
  localStorage.setItem('babygochi_state', JSON.stringify(toSave));
}

function loadState() {
  try {
    const raw = localStorage.getItem('babygochi_state');
    if (raw) {
      state = { ...DEFAULTS, ...JSON.parse(raw) };
    }
  } catch (e) { /* ignore */ }
}

// ─── DOM refs ────────────────────────────────────────────────────────────────
const els = {
  levelVal:      document.getElementById('level-val'),
  expVal:        document.getElementById('exp-val'),
  pointsVal:     document.getElementById('points-val'),
  expBarFill:    document.getElementById('exp-bar-fill'),
  expBarLabel:   document.getElementById('exp-bar-label'),
  babyEmoji:     document.getElementById('baby-emoji'),
  crownOverlay:  document.getElementById('crown-overlay'),
  levelBadge:    document.getElementById('level-badge'),
  sleepZzz:      document.getElementById('sleep-zzz'),
  waterFill:     document.getElementById('water-fill'),
  postureFill:   document.getElementById('posture-fill'),
  sleepFill:     document.getElementById('sleep-fill'),
  waterPct:      document.getElementById('water-pct'),
  posturePct:    document.getElementById('posture-pct'),
  sleepPct:      document.getElementById('sleep-pct'),
  postureBtn:    document.getElementById('posture-btn'),
  postureBtnTxt: document.getElementById('posture-btn-text'),
  sleepBtn:      document.getElementById('sleep-btn'),
  sleepBtnTxt:   document.getElementById('sleep-btn-text'),
  muteBtn:       document.getElementById('mute-btn'),
  bgWrapper:     document.getElementById('bg-wrapper'),
  levelupOverlay:document.getElementById('levelup-overlay'),
  levelupEmoji:  document.getElementById('levelup-emoji'),
  levelupDesc:   document.getElementById('levelup-desc'),
  particlesCont: document.getElementById('particles-container'),
};

// ─── Render ──────────────────────────────────────────────────────────────────
function render() {
  const lvl = getCurrentLevel();

  // Stats
  els.levelVal.textContent  = lvl.lv;
  els.expVal.textContent    = state.exp;
  els.pointsVal.textContent = state.points;

  // EXP bar
  let expPct = 0;
  if (lvl.lv === 1) expPct = (state.exp / 100) * 100;
  else if (lvl.lv === 2) expPct = ((state.exp - 101) / 199) * 100;
  else expPct = 100;
  expPct = Math.min(100, Math.max(0, expPct));
  els.expBarFill.style.width = expPct + '%';
  if (lvl.lv < 3) {
    const nextExp = lvl.lv === 1 ? 100 : 300;
    els.expBarLabel.textContent = `${state.exp} / ${nextExp} EXP`;
  } else {
    els.expBarLabel.textContent = `MAX 👑`;
  }

  // Baby emoji & badge
  if (!state.isSleeping) {
    let emoji = lvl.emoji;
    if (state.waterGauge <= 30)   emoji = '🥵';
    else if (state.postureGauge <= 30) emoji = '🐢';
    els.babyEmoji.textContent = emoji;
  } else {
    els.babyEmoji.textContent = lvl.emoji;
  }
  els.levelBadge.textContent = lvl.name;

  // Crown overlay — only visible at level 3
  if (lvl.lv === 3) {
    els.crownOverlay.classList.add('visible');
  } else {
    els.crownOverlay.classList.remove('visible');
  }

  // Gauges
  setGauge(els.waterFill,   els.waterPct,   state.waterGauge);
  setGauge(els.postureFill, els.posturePct, state.postureGauge);
  setGauge(els.sleepFill,   els.sleepPct,   state.sleepGauge);

  // Mute
  els.muteBtn.textContent = state.muted ? '🔇' : '🔊';
}

function setGauge(fillEl, pctEl, value) {
  const v = Math.max(0, Math.min(100, value));
  fillEl.style.width = v + '%';
  pctEl.textContent  = Math.round(v) + '%';
  if (v <= 30) {
    fillEl.style.background = 'linear-gradient(90deg, #ff4d4d, #ff9999)';
  } else if (v <= 60) {
    fillEl.style.background = '';
  } else {
    fillEl.style.background = '';
  }
}

// ─── Add EXP ─────────────────────────────────────────────────────────────────
function addExp(amount, pts = 0) {
  const prevLvl = getCurrentLevel().lv;
  state.exp    = Math.max(0, state.exp + amount);
  state.points = Math.max(0, state.points + pts);
  const newLvl = getCurrentLevel();

  if (newLvl.lv > prevLvl && newLvl.evo) {
    showLevelUp(newLvl);
    playLevelUp();
    spawnConfetti();
  }
  render();
  saveState();
}

// ─── QUEST: Drink Water ───────────────────────────────────────────────────────
function drinkWater() {
  state.waterGauge = Math.min(100, state.waterGauge + 20);
  addExp(10, 5);
  playWaterDrop();
  spawnParticles(els.babyEmoji, ['💧','✨','🫧','💦'], 8);
  babyShake();
  render();
  saveState();
}

// ─── QUEST: Posture Timer ─────────────────────────────────────────────────────
function startPostureTimer() {
  if (postureTimerInterval) return;
  postureTimerSec = 5; // 5 second test mode
  els.postureBtn.disabled = true;

  const ring = document.createElement('div');
  ring.className = 'timer-ring';
  ring.id = 'timer-ring';
  els.postureBtn.appendChild(ring);

  updatePostureBtnLabel();

  postureTimerInterval = setInterval(() => {
    postureTimerSec--;
    updatePostureBtnLabel();
    if (postureTimerSec <= 0) {
      clearInterval(postureTimerInterval);
      postureTimerInterval = null;
      postureComplete();
    }
  }, 1000);
}

function updatePostureBtnLabel() {
  if (postureTimerSec > 0) {
    els.postureBtnTxt.textContent = `바른 자세 중... ${postureTimerSec}초`;
  }
}

function postureComplete() {
  const ring = document.getElementById('timer-ring');
  if (ring) ring.remove();
  els.postureBtnTxt.textContent = '30분 바른 자세 타이머';
  els.postureBtn.disabled = false;

  state.postureGauge = Math.min(100, state.postureGauge + 30);
  addExp(20, 10);
  playDing();
  spawnParticles(els.babyEmoji, ['⭐','✨','🌟','💫'], 12);
  babyShake();
  render();
  saveState();
}

// ─── QUEST: Sleep Toggle ──────────────────────────────────────────────────────
function toggleSleep() {
  if (state.isSleeping) {
    wakeUp();
  } else {
    goToSleep();
  }
}

function goToSleep() {
  state.isSleeping = true;
  document.body.classList.add('night-mode', 'sleeping');
  els.sleepBtnTxt.textContent = '깨우기';
  els.babyEmoji.textContent   = '🐻';
  render();
  playLullaby();

  sleepExpInterval = setInterval(() => {
    state.sleepGauge = Math.min(100, state.sleepGauge + 2);
    addExp(1, 0);
    render();
    saveState();
  }, 1000);

  generateStars();
}

function wakeUp() {
  state.isSleeping = false;
  document.body.classList.remove('night-mode', 'sleeping');
  els.sleepBtnTxt.textContent = '일찍 자기 잠자기';

  if (sleepExpInterval) {
    clearInterval(sleepExpInterval);
    sleepExpInterval = null;
  }
  render();
  saveState();
}

// ─── Gauge Decay (over time) ──────────────────────────────────────────────────
function startDecay() {
  decayInterval = setInterval(() => {
    if (!state.isSleeping) {
      state.waterGauge   = Math.max(0, state.waterGauge   - 1);
      state.postureGauge = Math.max(0, state.postureGauge - 0.5);
      state.sleepGauge   = Math.max(0, state.sleepGauge   - 0.3);
    }
    render();
    saveState();
  }, 5000); // decay every 5s
}

// ─── Click baby for fun ───────────────────────────────────────────────────────
els.babyEmoji.addEventListener('click', () => {
  babyShake();
  spawnParticles(els.babyEmoji, ['❤️','🩷','💖','✨'], 6);
});

function babyShake() {
  els.babyEmoji.classList.remove('shaking');
  void els.babyEmoji.offsetWidth; // reflow
  els.babyEmoji.classList.add('shaking');
  els.babyEmoji.addEventListener('animationend', () => {
    els.babyEmoji.classList.remove('shaking');
  }, { once: true });
}

// ─── Particles ────────────────────────────────────────────────────────────────
function spawnParticles(anchorEl, emojis, count = 8) {
  const rect   = anchorEl.getBoundingClientRect();
  const cx     = rect.left + rect.width / 2;
  const cy     = rect.top  + rect.height / 2;

  for (let i = 0; i < count; i++) {
    const p   = document.createElement('div');
    p.className = 'particle';
    p.textContent = emojis[Math.floor(Math.random() * emojis.length)];

    const angle  = (Math.PI * 2 / count) * i + (Math.random() - 0.5) * 0.6;
    const dist   = 60 + Math.random() * 80;
    const dx     = Math.cos(angle) * dist;
    const dy     = Math.sin(angle) * dist - 40;

    p.style.setProperty('--dx', dx + 'px');
    p.style.setProperty('--dy', dy + 'px');
    p.style.left = cx + 'px';
    p.style.top  = cy + 'px';
    p.style.animationDelay = (Math.random() * 0.15) + 's';

    els.particlesCont.appendChild(p);
    p.addEventListener('animationend', () => p.remove());
  }
}

// ─── Confetti burst (level up) ────────────────────────────────────────────────
function spawnConfetti() {
  const confettiEmojis = ['🎉','🎊','⭐','🌟','✨','🎈','🏆','💛','🩷','💜'];
  for (let i = 0; i < 30; i++) {
    const c = document.createElement('div');
    c.className = 'confetti';
    c.textContent = confettiEmojis[Math.floor(Math.random() * confettiEmojis.length)];

    const startX = window.innerWidth  * Math.random();
    const startY = window.innerHeight * 0.3 + Math.random() * 100;
    const cx = (Math.random() - 0.5) * 500;
    const cy = window.innerHeight * 0.5 + Math.random() * 200;
    const cr = (Math.random() - 0.5) * 720 + 'deg';

    c.style.left  = startX + 'px';
    c.style.top   = startY + 'px';
    c.style.setProperty('--cx', cx + 'px');
    c.style.setProperty('--cy', cy + 'px');
    c.style.setProperty('--cr', cr);
    c.style.animationDelay = (Math.random() * 0.4) + 's';

    document.body.appendChild(c);
    c.addEventListener('animationend', () => c.remove());
  }
}

// ─── Level Up UI ──────────────────────────────────────────────────────────────
function showLevelUp(lvl) {
  els.levelupEmoji.textContent = lvl.emoji;
  els.levelupDesc.textContent  = `${lvl.name}으로 진화!`;
  els.levelupOverlay.classList.add('visible');
}

function closeLevelUp() {
  els.levelupOverlay.classList.remove('visible');
}

// ─── Stars background ─────────────────────────────────────────────────────────
function generateStars() {
  const starsEl = document.getElementById('stars');
  if (starsEl.childElementCount > 0) return;
  for (let i = 0; i < 80; i++) {
    const s = document.createElement('div');
    s.className = 'star';
    const size = 1 + Math.random() * 2.5;
    s.style.cssText = `
      width:${size}px; height:${size}px;
      left:${Math.random()*100}%;
      top:${Math.random()*100}%;
      animation-delay:${Math.random()*3}s;
      animation-duration:${1.5+Math.random()*2}s;
    `;
    starsEl.appendChild(s);
  }
}

// ─── Mute button ─────────────────────────────────────────────────────────────
els.muteBtn.addEventListener('click', () => {
  state.muted = !state.muted;
  render();
  saveState();
});

// ─── Reset button ────────────────────────────────────────────────────────────
els.muteBtn.addEventListener('click', () => {}); // handled above

document.getElementById('reset-btn').addEventListener('click', () => {
  if (!confirm('베비몬을 다시 처음부터 키울까요? 모든 기록이 사라져요! 🥺')) return;
  if (state.isSleeping) wakeUp();
  if (postureTimerInterval) {
    clearInterval(postureTimerInterval);
    postureTimerInterval = null;
    const ring = document.getElementById('timer-ring');
    if (ring) ring.remove();
    els.postureBtnTxt.textContent = '30분 바른 자세 타이머';
    els.postureBtn.disabled = false;
  }
  state = { ...DEFAULTS };
  localStorage.removeItem('babygochi_state');
  render();
});

// ─── Web Audio API Sounds ─────────────────────────────────────────────────────

function playSound(fn) {
  if (state.muted) return;
  try {
    const ctx = getAudioCtx();
    if (ctx.state === 'suspended') ctx.resume();
    fn(ctx);
  } catch (e) { /* silently ignore audio errors */ }
}

function playWaterDrop() {
  playSound(ctx => {
    // Soft water drop: two short sine blips
    [0, 0.08].forEach((delay, i) => {
      const osc  = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);

      const freq = i === 0 ? 900 : 1200;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime + delay);
      osc.frequency.exponentialRampToValueAtTime(200, ctx.currentTime + delay + 0.18);

      gain.gain.setValueAtTime(0.18, ctx.currentTime + delay);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + delay + 0.2);

      osc.start(ctx.currentTime + delay);
      osc.stop(ctx.currentTime + delay + 0.22);
    });
  });
}

function playDing() {
  playSound(ctx => {
    // 띵동 — two bright tones
    [[0, 1400], [0.15, 1800]].forEach(([delay, freq]) => {
      const osc  = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, ctx.currentTime + delay);
      gain.gain.setValueAtTime(0.25, ctx.currentTime + delay);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + delay + 0.5);

      osc.start(ctx.currentTime + delay);
      osc.stop(ctx.currentTime + delay + 0.55);
    });
  });
}

function playLullaby() {
  playSound(ctx => {
    // Soft descending lullaby — three notes
    [[0, 440], [0.3, 370], [0.6, 330]].forEach(([delay, freq]) => {
      const osc  = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime + delay);
      gain.gain.setValueAtTime(0.12, ctx.currentTime + delay);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + delay + 0.6);

      osc.start(ctx.currentTime + delay);
      osc.stop(ctx.currentTime + delay + 0.65);
    });
  });
}

function playLevelUp() {
  playSound(ctx => {
    // Ascending arpeggio fanfare
    const notes = [261, 329, 392, 523, 659, 784, 1046];
    notes.forEach((freq, i) => {
      const osc  = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, ctx.currentTime + i * 0.08);
      gain.gain.setValueAtTime(0.2, ctx.currentTime + i * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.08 + 0.4);

      osc.start(ctx.currentTime + i * 0.08);
      osc.stop(ctx.currentTime + i * 0.08 + 0.45);
    });
  });
}

// ─── Init ────────────────────────────────────────────────────────────────────
loadState();
render();
startDecay();
