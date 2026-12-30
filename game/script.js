/**
 * Pixel Sanctuary — Upgraded Virtual Pet Engine
 * Features: Day/Sunset/Night skies, eye tracking, click-to-pet, XP & Levels,
 * Coins & Wardrobe unlocks, Star Catch Mini-Game, Web Audio SFX & localStorage.
 */
document.addEventListener('DOMContentLoaded', () => {
  const TICK_INTERVAL = 3200;
  const TIMER_INTERVAL = 1000;
  const COOLDOWN_SECONDS = { feed: 2, play: 3, sleep: 4 };
  const BASE_LABELS = { feed: '🍗 Feed', play: '🎾 Play', sleep: '💤 Sleep' };
  const SAVE_KEY = 'pixel_sanctuary_save_v2';
  const THEMES = [
    { id: 'sky-night', label: '🌙 Night' },
    { id: 'sky-sunset', label: '🌅 Sunset' },
    { id: 'sky-day', label: '☀️ Day' }
  ];

  // Persistent Progress
  let progress = loadProgress();
  function loadProgress() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (raw) return JSON.parse(raw);
    } catch {}
    return { coins: 20, xp: 0, level: 1, unlocked: ['none', 'bow'], equipped: 'none', bestTime: 0, bestStars: 0 };
  }
  function saveProgress() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(progress)); } catch {}
  }

  // Live Game State
  let gameState = 'idle'; // idle | running | gameover
  let stats = { hunger: 65, happiness: 65, energy: 70 };
  let zeroTickCounts = { hunger: 0, happiness: 0, energy: 0 };
  let elapsedSeconds = 0;
  let tickTimerId = null;
  let timerTimerId = null;
  let cooldownTimerId = { feed: null, play: null, sleep: null };
  let cooldownActive = { feed: false, play: false, sleep: false };
  let feedbackTimerId = null;
  let isSleeping = false;
  let sleepTimerId = null;
  let themeIdx = 0;
  let soundMuted = false;
  let audioCtx = null;

  // Mini-game state
  let mgActive = false;
  let mgScore = 0;
  let mgTime = 15;
  let mgSpawnId = null;
  let mgClockId = null;

  // DOM References
  const petStage = document.getElementById('pet-stage');
  const petSvg = document.getElementById('pet-svg');
  const particleContainer = document.getElementById('particle-container');
  const moodTextEl = document.getElementById('mood-text');
  const statusTextEl = document.getElementById('status-text');

  const hungerBarEl = document.getElementById('hunger-bar');
  const happinessBarEl = document.getElementById('happiness-bar');
  const energyBarEl = document.getElementById('energy-bar');
  const hungerValueEl = document.getElementById('hunger-value');
  const happinessValueEl = document.getElementById('happiness-value');
  const energyValueEl = document.getElementById('energy-value');

  const coinsEl = document.getElementById('coins-value');
  const levelEl = document.getElementById('level-value');
  const xpBarEl = document.getElementById('xp-bar');
  const xpTextEl = document.getElementById('xp-text');
  const timerEl = document.getElementById('timer');
  const bestTimeEl = document.getElementById('best-time');
  const bestStarsEl = document.getElementById('best-stars');

  const btnFeed = document.getElementById('btn-feed');
  const btnPlay = document.getElementById('btn-play');
  const btnSleep = document.getElementById('btn-sleep');
  const btnMinigame = document.getElementById('btn-minigame');
  const btnStart = document.getElementById('btn-start');
  const btnRestart = document.getElementById('btn-restart');
  const btnOverlayRestart = document.getElementById('btn-overlay-restart');
  const btnSound = document.getElementById('btn-sound');
  const btnTheme = document.getElementById('btn-theme');

  const gameOverOverlay = document.getElementById('game-over-overlay');
  const gameOverMessageEl = document.getElementById('game-over-message');

  const starGameLayer = document.getElementById('star-game-layer');
  const starSpawnZone = document.getElementById('star-spawn-zone');
  const mgScoreEl = document.getElementById('mg-score');
  const mgTimeEl = document.getElementById('mg-time');

  const wardrobeBtns = document.querySelectorAll('.ward-btn');
  const pupilLeft = document.getElementById('pupil-group-left');
  const pupilRight = document.getElementById('pupil-group-right');

  // -------------------------------------------------------------------------
  // Audio (Web Audio API)
  // -------------------------------------------------------------------------
  function getAudio() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
    return audioCtx;
  }

  function playTone(freq, endFreq, dur, type = 'sine', delay = 0, vol = 0.13) {
    if (soundMuted) return;
    try {
      const ctx = getAudio();
      if (!ctx) return;
      const t = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    } catch {}
  }

  function playSound(kind) {
    if (kind === 'feed')   { playTone(520, 780, 0.12); playTone(780, 1060, 0.14, 'sine', 0.11); }
    if (kind === 'play')   { [523, 659, 784].forEach((f, i) => playTone(f, null, 0.12, 'triangle', i * 0.07)); }
    if (kind === 'sleep')  { playTone(392, 294, 0.45, 'sine', 0, 0.11); }
    if (kind === 'pet')    { playTone(660, 920, 0.12, 'sine', 0, 0.1); }
    if (kind === 'star')   { playTone(880, 1320, 0.11, 'triangle', 0, 0.12); }
    if (kind === 'levelup'){ [523, 659, 784, 1047].forEach((f, i) => playTone(f, null, 0.18, 'triangle', i * 0.08, 0.14)); }
    if (kind === 'gameover'){ [392, 349, 294, 220].forEach((f, i) => playTone(f, null, 0.18, 'sawtooth', i * 0.14, 0.08)); }
  }

  // -------------------------------------------------------------------------
  // Particles & Helpers
  // -------------------------------------------------------------------------
  function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }
  function fmtTime(s) {
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }

  function spawnParticles(emoji, count = 6) {
    for (let i = 0; i < count; i++) {
      const el = document.createElement('span');
      el.className = 'particle';
      el.textContent = emoji;
      el.style.left = `${40 + Math.random() * 20}%`;
      el.style.top = `${42 + Math.random() * 14}%`;
      el.style.setProperty('--dx', `${(Math.random() - 0.5) * 120}px`);
      el.style.setProperty('--dy', `${-45 - Math.random() * 65}px`);
      particleContainer.appendChild(el);
      setTimeout(() => el.remove(), 1100);
    }
  }

  function xpNeeded(level) { return level * 50; }

  function awardProgress(xpGain, coinGain) {
    progress.xp += xpGain;
    progress.coins += coinGain;
    let leveled = false;
    while (progress.xp >= xpNeeded(progress.level)) {
      progress.xp -= xpNeeded(progress.level);
      progress.level += 1;
      progress.coins += 10;
      leveled = true;
    }
    if (leveled) {
      playSound('levelup');
      spawnParticles('🎉', 10);
      showFeedback(`🌟 LEVEL UP! Pixel reached Lv ${progress.level} (+10 bonus coins)!`);
    }
    saveProgress();
    renderProgress();
  }

  function renderProgress() {
    coinsEl.textContent = progress.coins;
    levelEl.textContent = progress.level;
    const need = xpNeeded(progress.level);
    xpBarEl.style.width = `${Math.min(100, (progress.xp / need) * 100)}%`;
    xpTextEl.textContent = `${progress.xp} / ${need}`;
    bestTimeEl.textContent = fmtTime(progress.bestTime || 0);
    bestStarsEl.textContent = progress.bestStars || 0;

    // Accessories
    document.querySelectorAll('.accessory').forEach(a => a.classList.add('hidden'));
    if (progress.equipped && progress.equipped !== 'none') {
      const target = document.getElementById(`acc-${progress.equipped}`);
      if (target) target.classList.remove('hidden');
    }

    wardrobeBtns.forEach(btn => {
      const acc = btn.dataset.acc;
      const owned = progress.unlocked.includes(acc);
      btn.classList.toggle('active', progress.equipped === acc);
      const small = btn.querySelector('small');
      if (small) {
        if (owned) small.textContent = progress.equipped === acc ? 'Wearing' : 'Owned';
        else small.textContent = `🪙 ${btn.dataset.cost}`;
      }
    });
  }

  function showFeedback(msg) {
    if (feedbackTimerId) clearTimeout(feedbackTimerId);
    statusTextEl.textContent = msg;
    feedbackTimerId = setTimeout(() => {
      feedbackTimerId = null;
      statusTextEl.textContent = getHintLine();
    }, 2200);
  }

  function getMoodAvg() {
    return Math.round((stats.hunger + stats.happiness + stats.energy) / 3);
  }

  function getHintLine() {
    const min = Math.min(stats.hunger, stats.happiness, stats.energy);
    if (min >= 28) return '';
    if (stats.hunger === min) return '🍽️ Pixel is getting hungry!';
    if (stats.energy === min) return '💤 Pixel is sleepy — take a nap!';
    return '🎾 Pixel wants to play or catch stars!';
  }

  function updateExpression() {
    const mouth = document.getElementById('pet-mouth');
    const lEye = document.getElementById('pet-left-eye');
    const rEye = document.getElementById('pet-right-eye');
    const sleepEyes = document.getElementById('pet-sleeping-eyes');
    const lX = document.getElementById('pet-left-x');
    const rX = document.getElementById('pet-right-x');

    petSvg.classList.remove('mood-thriving', 'mood-okay', 'mood-warning', 'mood-critical', 'mood-dead');

    if (gameState === 'gameover') {
      petSvg.classList.add('mood-dead');
      lEye.style.display = 'none'; rEye.style.display = 'none';
      sleepEyes.style.display = 'none';
      lX.style.display = 'block'; rX.style.display = 'block';
      mouth.setAttribute('d', 'M 90 152 Q 110 140 130 152');
      return;
    }

    if (isSleeping) {
      petSvg.classList.add('mood-okay');
      lEye.style.display = 'none'; rEye.style.display = 'none';
      lX.style.display = 'none'; rX.style.display = 'none';
      sleepEyes.style.display = 'block';
      mouth.setAttribute('d', 'M 96 147 Q 110 155 124 147');
      return;
    }

    lEye.style.display = ''; rEye.style.display = '';
    sleepEyes.style.display = 'none';
    lX.style.display = 'none'; rX.style.display = 'none';

    const avg = getMoodAvg();
    if (avg >= 70) {
      petSvg.classList.add('mood-thriving');
      mouth.setAttribute('d', 'M 88 144 Q 110 166 132 144');
      moodTextEl.textContent = '✨ Pixel is thriving & joyful!';
    } else if (avg >= 40) {
      petSvg.classList.add('mood-okay');
      mouth.setAttribute('d', 'M 94 146 Q 110 158 126 146');
      moodTextEl.textContent = '🙂 Pixel is doing great! Tap to pet.';
    } else if (avg >= 15) {
      petSvg.classList.add('mood-warning');
      mouth.setAttribute('d', 'M 94 150 L 126 150');
      moodTextEl.textContent = '😟 Pixel needs some care!';
    } else {
      petSvg.classList.add('mood-critical');
      mouth.setAttribute('d', 'M 92 156 Q 110 142 128 156');
      moodTextEl.textContent = '😢 Pixel is in critical condition!';
    }
  }

  function updateUI() {
    hungerValueEl.textContent = `${stats.hunger} / 100`;
    happinessValueEl.textContent = `${stats.happiness} / 100`;
    energyValueEl.textContent = `${stats.energy} / 100`;
    hungerBarEl.style.width = `${stats.hunger}%`;
    happinessBarEl.style.width = `${stats.happiness}%`;
    energyBarEl.style.width = `${stats.energy}%`;
    timerEl.textContent = fmtTime(elapsedSeconds);
    updateExpression();
    if (!feedbackTimerId) statusTextEl.textContent = getHintLine();
  }

  function squishPet() {
    petSvg.classList.remove('pet-squish');
    void petSvg.offsetWidth;
    petSvg.classList.add('pet-squish');
  }

  // -------------------------------------------------------------------------
  // Cooldowns & Care Actions
  // -------------------------------------------------------------------------
  function startCooldown(action, btn) {
    cooldownActive[action] = true;
    btn.disabled = true;
    let rem = COOLDOWN_SECONDS[action];
    btn.textContent = `${BASE_LABELS[action]} (${rem}s)`;
    cooldownTimerId[action] = setInterval(() => {
      rem -= 1;
      if (rem <= 0) {
        clearInterval(cooldownTimerId[action]);
        cooldownTimerId[action] = null;
        cooldownActive[action] = false;
        btn.textContent = BASE_LABELS[action];
        if (gameState === 'running' && !mgActive) btn.disabled = false;
      } else {
        btn.textContent = `${BASE_LABELS[action]} (${rem}s)`;
      }
    }, 1000);
  }

  function clearCooldowns() {
    [['feed', btnFeed], ['play', btnPlay], ['sleep', btnSleep]].forEach(([k, btn]) => {
      if (cooldownTimerId[k]) clearInterval(cooldownTimerId[k]);
      cooldownTimerId[k] = null;
      cooldownActive[k] = false;
      btn.textContent = BASE_LABELS[k];
    });
  }

  function wakeIfSleeping() {
    if (isSleeping) {
      isSleeping = false;
      if (sleepTimerId) { clearTimeout(sleepTimerId); sleepTimerId = null; }
    }
  }

  function feed() {
    if (gameState !== 'running' || cooldownActive.feed || mgActive) return;
    wakeIfSleeping();
    stats.hunger = clamp(stats.hunger + 22, 0, 100);
    zeroTickCounts.hunger = 0;
    const foodEl = document.getElementById('pet-food-item');
    if (foodEl) {
      foodEl.style.display = 'block';
      setTimeout(() => { foodEl.style.display = 'none'; }, 750);
    }
    squishPet();
    spawnParticles('🍓', 5);
    playSound('feed');
    startCooldown('feed', btnFeed);
    awardProgress(8, 3);
    showFeedback('🍰 Yummy! +22 Hunger · +8 XP · +3 Coins');
    updateUI();
  }

  function play() {
    if (gameState !== 'running' || cooldownActive.play || mgActive) return;
    if (stats.energy < 10) {
      showFeedback('😴 Too tired to play! Let Pixel sleep first.');
      return;
    }
    wakeIfSleeping();
    stats.happiness = clamp(stats.happiness + 18, 0, 100);
    stats.energy = clamp(stats.energy - 9, 0, 100);
    stats.hunger = clamp(stats.hunger - 4, 0, 100);
    zeroTickCounts.happiness = 0;
    squishPet();
    spawnParticles('✨', 7);
    playSound('play');
    startCooldown('play', btnPlay);
    awardProgress(10, 4);
    showFeedback('🎾 Fun time! +18 Joy · +10 XP · +4 Coins');
    updateUI();
  }

  function sleep() {
    if (gameState !== 'running' || cooldownActive.sleep || mgActive) return;
    stats.energy = clamp(stats.energy + 28, 0, 100);
    stats.hunger = clamp(stats.hunger - 4, 0, 100);
    zeroTickCounts.energy = 0;
    isSleeping = true;
    if (sleepTimerId) clearTimeout(sleepTimerId);
    sleepTimerId = setTimeout(() => {
      isSleeping = false;
      sleepTimerId = null;
      updateUI();
    }, 2100);
    spawnParticles('💤', 5);
    playSound('sleep');
    startCooldown('sleep', btnSleep);
    awardProgress(6, 2);
    showFeedback('💤 Cozy nap! +28 Energy · +6 XP');
    updateUI();
  }

  function petPixel() {
    if (gameState === 'gameover' || mgActive) return;
    squishPet();
    spawnParticles('💖', 4);
    playSound('pet');
    if (gameState === 'running') {
      stats.happiness = clamp(stats.happiness + 3, 0, 100);
      awardProgress(2, 1);
      showFeedback('💖 Pixel loves pats! +3 Joy · +1 Coin');
      updateUI();
    } else {
      showFeedback('💖 Press Start Game to begin your adventure!');
    }
  }

  // -------------------------------------------------------------------------
  // Star Catch Mini-Game
  // -------------------------------------------------------------------------
  function startStarGame() {
    if (gameState !== 'running' || mgActive) return;
    mgActive = true;
    mgScore = 0;
    mgTime = 15;
    mgScoreEl.textContent = '0';
    mgTimeEl.textContent = '15';
    starSpawnZone.innerHTML = '';
    starGameLayer.classList.remove('hidden');
    btnFeed.disabled = true; btnPlay.disabled = true; btnSleep.disabled = true; btnMinigame.disabled = true;

    const spawnStar = () => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'catch-star-btn';
      btn.textContent = '⭐';
      btn.style.left = `${8 + Math.random() * 78}%`;
      btn.style.top = `${8 + Math.random() * 72}%`;
      btn.addEventListener('click', () => {
        if (!mgActive) return;
        mgScore += 1;
        mgScoreEl.textContent = mgScore;
        playSound('star');
        btn.remove();
      });
      starSpawnZone.appendChild(btn);
      setTimeout(() => btn.remove(), 1700);
    };

    spawnStar();
    mgSpawnId = setInterval(spawnStar, 620);
    mgClockId = setInterval(() => {
      mgTime -= 1;
      mgTimeEl.textContent = mgTime;
      if (mgTime <= 0) endStarGame();
    }, 1000);
  }

  function endStarGame() {
    mgActive = false;
    clearInterval(mgSpawnId);
    clearInterval(mgClockId);
    starGameLayer.classList.add('hidden');
    starSpawnZone.innerHTML = '';

    const joyBonus = Math.min(35, mgScore * 3);
    const coinBonus = mgScore * 2;
    const xpBonus = mgScore * 4;
    stats.happiness = clamp(stats.happiness + joyBonus, 0, 100);
    if (mgScore > progress.bestStars) progress.bestStars = mgScore;
    awardProgress(xpBonus, coinBonus);
    spawnParticles('🌟', 9);
    playSound('levelup');
    showFeedback(`⭐ Caught ${mgScore} stars! +${coinBonus} Coins · +${xpBonus} XP`);

    if (gameState === 'running') {
      if (!cooldownActive.feed) btnFeed.disabled = false;
      if (!cooldownActive.play) btnPlay.disabled = false;
      if (!cooldownActive.sleep) btnSleep.disabled = false;
      btnMinigame.disabled = false;
    }
    updateUI();
  }

  // -------------------------------------------------------------------------
  // Main Loop & Lifecycle
  // -------------------------------------------------------------------------
  function tick() {
    if (mgActive) return;
    stats.hunger = clamp(stats.hunger - 3, 0, 100);
    stats.happiness = clamp(stats.happiness - 2, 0, 100);
    stats.energy = clamp(stats.energy - 1, 0, 100);

    ['hunger', 'happiness', 'energy'].forEach(k => {
      zeroTickCounts[k] = stats[k] === 0 ? zeroTickCounts[k] + 1 : 0;
    });

    if (zeroTickCounts.hunger >= 2 || zeroTickCounts.happiness >= 2 || zeroTickCounts.energy >= 2) {
      endGame();
      return;
    }
    updateUI();
  }

  function startGame() {
    getAudio();
    gameState = 'running';
    btnStart.classList.add('hidden');
    btnRestart.classList.remove('hidden');
    gameOverOverlay.classList.add('hidden');
    btnFeed.disabled = false; btnPlay.disabled = false; btnSleep.disabled = false; btnMinigame.disabled = false;
    if (tickTimerId) clearInterval(tickTimerId);
    if (timerTimerId) clearInterval(timerTimerId);
    tickTimerId = setInterval(tick, TICK_INTERVAL);
    timerTimerId = setInterval(() => {
      elapsedSeconds += 1;
      timerEl.textContent = fmtTime(elapsedSeconds);
    }, TIMER_INTERVAL);
    updateUI();
  }

  function endGame() {
    gameState = 'gameover';
    clearInterval(tickTimerId);
    clearInterval(timerTimerId);
    clearCooldowns();
    btnFeed.disabled = true; btnPlay.disabled = true; btnSleep.disabled = true; btnMinigame.disabled = true;
    if (elapsedSeconds > progress.bestTime) {
      progress.bestTime = elapsedSeconds;
      saveProgress();
      renderProgress();
    }
    gameOverMessageEl.textContent = `You cared for Pixel for ${fmtTime(elapsedSeconds)} (Best: ${fmtTime(progress.bestTime)}). Ready for another run?`;
    gameOverOverlay.classList.remove('hidden');
    playSound('gameover');
    updateUI();
  }

  function restartGame() {
    stats = { hunger: 65, happiness: 65, energy: 70 };
    zeroTickCounts = { hunger: 0, happiness: 0, energy: 0 };
    elapsedSeconds = 0;
    clearCooldowns();
    wakeIfSleeping();
    startGame();
  }

  // -------------------------------------------------------------------------
  // Events
  // -------------------------------------------------------------------------
  btnFeed.addEventListener('click', feed);
  btnPlay.addEventListener('click', play);
  btnSleep.addEventListener('click', sleep);
  btnMinigame.addEventListener('click', startStarGame);
  btnStart.addEventListener('click', startGame);
  btnRestart.addEventListener('click', restartGame);
  btnOverlayRestart.addEventListener('click', restartGame);

  petSvg.addEventListener('click', petPixel);
  petSvg.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); petPixel(); } });

  // Cursor Eye Tracking
  petStage.addEventListener('mousemove', (e) => {
    if (!pupilLeft || !pupilRight || isSleeping || gameState === 'gameover') return;
    const rect = petSvg.getBoundingClientRect();
    const dx = clamp((e.clientX - (rect.left + rect.width / 2)) / 36, -4, 4);
    const dy = clamp((e.clientY - (rect.top + rect.height / 2)) / 36, -3, 3);
    pupilLeft.setAttribute('transform', `translate(${dx.toFixed(1)}, ${dy.toFixed(1)})`);
    pupilRight.setAttribute('transform', `translate(${dx.toFixed(1)}, ${dy.toFixed(1)})`);
  });

  // Theme & Sound Toggles
  btnTheme.addEventListener('click', () => {
    petStage.classList.remove(THEMES[themeIdx].id);
    themeIdx = (themeIdx + 1) % THEMES.length;
    petStage.classList.add(THEMES[themeIdx].id);
    btnTheme.textContent = THEMES[themeIdx].label;
  });

  btnSound.addEventListener('click', () => {
    soundMuted = !soundMuted;
    btnSound.textContent = soundMuted ? '🔇 Sound: OFF' : '🔊 Sound: ON';
  });

  // Wardrobe Purchases & Equip
  wardrobeBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const acc = btn.dataset.acc;
      const cost = Number(btn.dataset.cost || 0);
      if (progress.unlocked.includes(acc)) {
        progress.equipped = acc;
        playSound('pet');
        spawnParticles('✨', 4);
      } else if (progress.coins >= cost) {
        progress.coins -= cost;
        progress.unlocked.push(acc);
        progress.equipped = acc;
        playSound('levelup');
        spawnParticles('🎉', 8);
        showFeedback(`🛍️ Unlocked & equipped ${acc}!`);
      } else {
        showFeedback(`🪙 Need ${cost} coins! Play Star Game to earn more.`);
      }
      saveProgress();
      renderProgress();
    });
  });

  // Keyboard Shortcuts
  document.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (k === 'f') feed();
    else if (k === 'p') play();
    else if (k === 's') sleep();
    else if (k === 'm') btnSound.click();
  });

  // Initial Paint
  renderProgress();
  updateUI();
});
