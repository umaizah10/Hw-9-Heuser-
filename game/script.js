/**
 * Virtual Pet - Stage 1 Core Logic
 * Fully client-side implementation of the Core Logic plan.
 */

// === Constants ===
const TICK_INTERVAL = 3000;
const TIMER_INTERVAL = 1000;

const COOLDOWN_SECONDS = {
  feed: 3,
  play: 4,
  sleep: 5
};

const BASE_LABELS = {
  feed: "Feed",
  play: "Play",
  sleep: "Sleep"
};

// === State Variables ===
let gameState = "idle"; // "idle" | "running" | "gameover"

let stats = {
  hunger: 50,
  happiness: 50,
  energy: 50
};

let zeroTickCounts = {
  hunger: 0,
  happiness: 0,
  energy: 0
};

let elapsedSeconds = 0;

// === Timer IDs ===
let tickTimerId = null;
let timerTimerId = null;

let cooldownTimerId = {
  feed: null,
  play: null,
  sleep: null
};

let cooldownActive = {
  feed: false,
  play: false,
  sleep: false
};

let feedbackTimerId = null;
let isSleeping = false;
let sleepTimerId = null;

// === DOM References ===
const petNameEl = document.getElementById("pet-name");
const moodTextEl = document.getElementById("mood-text");
const statusTextEl = document.getElementById("status-text");

const hungerBarEl = document.getElementById("hunger-bar");
const happinessBarEl = document.getElementById("happiness-bar");
const energyBarEl = document.getElementById("energy-bar");

const hungerValueEl = document.getElementById("hunger-value");
const happinessValueEl = document.getElementById("happiness-value");
const energyValueEl = document.getElementById("energy-value");

const btnFeed = document.getElementById("btn-feed");
const btnPlay = document.getElementById("btn-play");
const btnSleep = document.getElementById("btn-sleep");

const timerEl = document.getElementById("timer");
const btnStart = document.getElementById("btn-start");
const btnRestart = document.getElementById("btn-restart");

const gameOverOverlay = document.getElementById("game-over-overlay");
const gameOverMessageEl = document.getElementById("game-over-message");
const btnSound = document.getElementById("btn-sound");

// === Audio System (Web Audio API) ===
let soundMuted = false;
let audioCtx = null;

/**
 * Lazily creates or resumes the Web Audio context on user gesture.
 */
function getAudioContext() {
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  if (audioCtx && audioCtx.state === "suspended") {
    audioCtx.resume();
  }
  return audioCtx;
}

/**
 * Synthesizes short, pleasant sound effects without external audio files.
 */
function playSound(type) {
  if (soundMuted) return;

  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;

    if (type === "feed") {
      // Pleasant crunch / chirp: two short cheerful tones
      const osc1 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      osc1.type = "sine";
      osc1.frequency.setValueAtTime(520, now);
      osc1.frequency.exponentialRampToValueAtTime(780, now + 0.08);
      gain1.gain.setValueAtTime(0.14, now);
      gain1.gain.exponentialRampToValueAtTime(0.01, now + 0.12);
      osc1.connect(gain1);
      gain1.connect(ctx.destination);
      osc1.start(now);
      osc1.stop(now + 0.12);

      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.type = "sine";
      osc2.frequency.setValueAtTime(780, now + 0.12);
      osc2.frequency.exponentialRampToValueAtTime(1040, now + 0.22);
      gain2.gain.setValueAtTime(0.14, now + 0.12);
      gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc2.connect(gain2);
      gain2.connect(ctx.destination);
      osc2.start(now + 0.12);
      osc2.stop(now + 0.25);
    } else if (type === "play") {
      // Cheerful arpeggio: C5 -> E5 -> G5
      const notes = [523.25, 659.25, 783.99];
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, now + i * 0.08);
        gain.gain.setValueAtTime(0.16, now + i * 0.08);
        gain.gain.exponentialRampToValueAtTime(0.001, now + (i + 1) * 0.08 + 0.05);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.08);
        osc.stop(now + (i + 1) * 0.08 + 0.05);
      });
    } else if (type === "sleep") {
      // Soft gentle lullaby tone fading out smoothly
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(392, now);
      osc.frequency.linearRampToValueAtTime(329.63, now + 0.35);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.45);
    } else if (type === "gameover") {
      // Melancholic descending notes
      const notes = [392, 349.23, 293.66, 220];
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(freq, now + i * 0.16);
        gain.gain.setValueAtTime(0.12, now + i * 0.16);
        gain.gain.exponentialRampToValueAtTime(0.001, now + (i + 1) * 0.16);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.16);
        osc.stop(now + (i + 1) * 0.16);
      });
    }
  } catch (err) {
    // Fail silently if Web Audio is unsupported or restricted
  }
}

/**
 * Toggles audio mute state and updates the UI button.
 */
function toggleSound() {
  soundMuted = !soundMuted;
  if (btnSound) {
    btnSound.textContent = soundMuted ? "🔇 Sound: OFF" : "🔊 Sound: ON";
    btnSound.setAttribute("aria-label", soundMuted ? "Unmute sound" : "Mute sound");
  }
  if (!soundMuted) {
    getAudioContext();
  }
}

// === Helper Functions ===

/**
 * Clamps a number between min and max inclusive.
 */
function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

/**
 * Formats seconds into MM:SS format.
 */
function formatTime(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  const paddedMins = mins < 10 ? "0" + mins : mins;
  const paddedSecs = secs < 10 ? "0" + secs : secs;
  return `${paddedMins}:${paddedSecs}`;
}

/**
 * Computes mood text based on the average of all three stats.
 */
function getMoodText() {
  const avg = Math.floor((stats.hunger + stats.happiness + stats.energy) / 3);
  if (avg >= 70) {
    return "😊 Your pet is thriving!";
  } else if (avg >= 40) {
    return "🙂 Your pet is doing okay.";
  } else if (avg >= 15) {
    return "😟 Your pet needs attention!";
  } else {
    return "😢 Your pet is in critical condition!";
  }
}

/**
 * Computes color for stat bar fill based on current stat value.
 */
function getBarColor(value) {
  if (value >= 70) return "var(--bar-green)";
  if (value >= 40) return "var(--bar-yellow)";
  if (value >= 15) return "var(--bar-orange)";
  return "var(--bar-red)";
}

/**
 * Computes status line about the single lowest stat.
 * Tie-breaker priority: Hunger > Energy > Happiness
 */
function getDefaultStatusLine() {
  // Determine lowest stat following tie priority
  let lowestStat = "hunger";
  let lowestVal = stats.hunger;

  // Compare with energy: energy only wins if strictly less than hunger
  if (stats.energy < lowestVal) {
    lowestStat = "energy";
    lowestVal = stats.energy;
  }

  // Compare with happiness: happiness only wins if strictly less than lowestVal
  if (stats.happiness < lowestVal) {
    lowestStat = "happiness";
    lowestVal = stats.happiness;
  }

  if (lowestVal >= 26) {
    return "";
  }

  if (lowestStat === "hunger") {
    if (lowestVal <= 10) {
      return "🍽️ Your pet is starving! Feed it immediately!";
    } else {
      return "🍽️ Your pet is getting hungry.";
    }
  } else if (lowestStat === "energy") {
    if (lowestVal <= 10) {
      return "💤 Your pet is exhausted! Let it sleep!";
    } else {
      return "💤 Your pet is getting sleepy.";
    }
  } else if (lowestStat === "happiness") {
    if (lowestVal <= 10) {
      return "🎾 Your pet is miserable! Play with it!";
    } else {
      return "🎾 Your pet is getting bored.";
    }
  }

  return "";
}

/**
 * Updates Pixel's SVG expression based on mood and gameState.
 */
function updatePetExpression() {
  const petSvg = document.getElementById("pet-svg");
  const mouth = document.getElementById("pet-mouth");
  const leftEyeWhite = document.getElementById("pet-left-eye");
  const rightEyeWhite = document.getElementById("pet-right-eye");
  const leftX = document.getElementById("pet-left-x");
  const rightX = document.getElementById("pet-right-x");
  const leftPupil = document.getElementById("pet-left-pupil");
  const rightPupil = document.getElementById("pet-right-pupil");
  const sleepingEyes = document.getElementById("pet-sleeping-eyes");

  if (!petSvg || !mouth) {
    return;
  }

  // Remove all mood classes
  petSvg.classList.remove(
    "mood-thriving",
    "mood-okay",
    "mood-warning",
    "mood-critical",
    "mood-dead"
  );

  if (gameState === "gameover") {
    isSleeping = false;
    if (sleepTimerId !== null) {
      clearTimeout(sleepTimerId);
      sleepTimerId = null;
    }
    petSvg.classList.add("mood-dead");
    mouth.setAttribute("d", "M 80 140 Q 87 136 94 140 Q 100 144 106 140 Q 113 136 120 140");
    if (leftEyeWhite) leftEyeWhite.style.display = "none";
    if (rightEyeWhite) rightEyeWhite.style.display = "none";
    if (sleepingEyes) sleepingEyes.style.display = "none";
    if (leftX) leftX.style.display = "block";
    if (rightX) rightX.style.display = "block";
    return;
  }

  // When sleeping during running state, show closed sleeping eye curves
  if (isSleeping && gameState === "running") {
    petSvg.classList.add("mood-okay");
    mouth.setAttribute("d", "M 88 136 Q 100 144 112 136");
    if (leftEyeWhite) leftEyeWhite.style.display = "none";
    if (rightEyeWhite) rightEyeWhite.style.display = "none";
    if (leftX) leftX.style.display = "none";
    if (rightX) rightX.style.display = "none";
    if (sleepingEyes) sleepingEyes.style.display = "block";
    return;
  }

  // Show normal eyes, hide sleeping and X eyes
  if (leftEyeWhite) leftEyeWhite.style.display = "";
  if (rightEyeWhite) rightEyeWhite.style.display = "";
  if (sleepingEyes) sleepingEyes.style.display = "none";
  if (leftX) leftX.style.display = "none";
  if (rightX) rightX.style.display = "none";

  const avg = Math.floor((stats.hunger + stats.happiness + stats.energy) / 3);

  if (avg >= 70) {
    petSvg.classList.add("mood-thriving");
    mouth.setAttribute("d", "M 80 138 Q 100 158 120 138");
    if (leftPupil) leftPupil.setAttribute("r", "8");
    if (rightPupil) rightPupil.setAttribute("r", "8");
  } else if (avg >= 40) {
    petSvg.classList.add("mood-okay");
    mouth.setAttribute("d", "M 85 135 Q 100 148 115 135");
    if (leftPupil) leftPupil.setAttribute("r", "7");
    if (rightPupil) rightPupil.setAttribute("r", "7");
  } else if (avg >= 15) {
    petSvg.classList.add("mood-warning");
    mouth.setAttribute("d", "M 85 138 L 115 138");
    if (leftPupil) leftPupil.setAttribute("r", "5");
    if (rightPupil) rightPupil.setAttribute("r", "5");
  } else {
    petSvg.classList.add("mood-critical");
    mouth.setAttribute("d", "M 80 145 Q 100 132 120 145");
    if (leftPupil) leftPupil.setAttribute("r", "4");
    if (rightPupil) rightPupil.setAttribute("r", "4");
  }
}

/**
 * Synchronizes DOM displays with the current state.
 */
function updateUI() {
  // Update stat values and progress bars
  hungerValueEl.textContent = `${stats.hunger} / 100`;
  happinessValueEl.textContent = `${stats.happiness} / 100`;
  energyValueEl.textContent = `${stats.energy} / 100`;

  hungerBarEl.style.width = `${stats.hunger}%`;
  happinessBarEl.style.width = `${stats.happiness}%`;
  energyBarEl.style.width = `${stats.energy}%`;

  // Color-coded stat bars (Stage 2)
  hungerBarEl.style.backgroundColor = getBarColor(stats.hunger);
  happinessBarEl.style.backgroundColor = getBarColor(stats.happiness);
  energyBarEl.style.backgroundColor = getBarColor(stats.energy);

  // Update pet expression (Stage 2)
  updatePetExpression();

  // Update mood
  moodTextEl.textContent = getMoodText();

  // If no temporary action feedback is showing, show default status line
  if (!feedbackTimerId) {
    statusTextEl.textContent = getDefaultStatusLine();
  }
}

/**
 * Displays feedback message for 2 seconds, then reverts to the status line.
 */
function showFeedback(message) {
  if (feedbackTimerId !== null) {
    clearTimeout(feedbackTimerId);
    feedbackTimerId = null;
  }

  statusTextEl.textContent = message;

  feedbackTimerId = setTimeout(() => {
    feedbackTimerId = null;
    statusTextEl.textContent = getDefaultStatusLine();
  }, 2000);
}

// === Cooldown Management ===

/**
 * Starts cooldown countdown for an action.
 */
function startCooldown(action, buttonEl) {
  cooldownActive[action] = true;
  buttonEl.disabled = true;

  let remainingSeconds = COOLDOWN_SECONDS[action];
  buttonEl.textContent = `${BASE_LABELS[action]} (${remainingSeconds}s)`;

  cooldownTimerId[action] = setInterval(() => {
    remainingSeconds -= 1;

    if (remainingSeconds <= 0) {
      clearInterval(cooldownTimerId[action]);
      cooldownTimerId[action] = null;
      cooldownActive[action] = false;
      buttonEl.textContent = BASE_LABELS[action];

      if (gameState === "running") {
        buttonEl.disabled = false;
      }
    } else {
      buttonEl.textContent = `${BASE_LABELS[action]} (${remainingSeconds}s)`;
    }
  }, 1000);
}

/**
 * Clears all active cooldown timers and resets button states.
 */
function clearAllCooldowns() {
  const actions = [
    { key: "feed", btn: btnFeed },
    { key: "play", btn: btnPlay },
    { key: "sleep", btn: btnSleep }
  ];

  actions.forEach(({ key, btn }) => {
    if (cooldownTimerId[key] !== null) {
      clearInterval(cooldownTimerId[key]);
      cooldownTimerId[key] = null;
    }
    cooldownActive[key] = false;
    btn.textContent = BASE_LABELS[key];
  });
}

// === Actions ===

/**
 * Feed action (+20 Hunger, 3s cooldown).
 */
function feed() {
  if (gameState !== "running" || cooldownActive.feed) {
    return;
  }

  if (isSleeping) {
    isSleeping = false;
    if (sleepTimerId !== null) {
      clearTimeout(sleepTimerId);
      sleepTimerId = null;
    }
  }

  stats.hunger = clamp(stats.hunger + 20, 0, 100);

  // Immediate reset rule
  if (stats.hunger > 0) {
    zeroTickCounts.hunger = 0;
  }

  startCooldown("feed", btnFeed);
  updateUI();
  showFeedback("🍖 Yum! Your pet eats happily.");
  playSound("feed");
}

/**
 * Play action (+15 Happiness, -10 Energy, -5 Hunger, 4s cooldown).
 * Requires Energy >= 10.
 */
function play() {
  if (gameState !== "running" || cooldownActive.play) {
    return;
  }

  // Precondition: Energy >= 10
  if (stats.energy < 10) {
    showFeedback("😴 Your pet is too tired to play!");
    return;
  }

  if (isSleeping) {
    isSleeping = false;
    if (sleepTimerId !== null) {
      clearTimeout(sleepTimerId);
      sleepTimerId = null;
    }
  }

  stats.happiness = clamp(stats.happiness + 15, 0, 100);
  stats.energy = clamp(stats.energy - 10, 0, 100);
  stats.hunger = clamp(stats.hunger - 5, 0, 100);

  // Immediate reset rule
  if (stats.happiness > 0) {
    zeroTickCounts.happiness = 0;
  }
  if (stats.energy > 0) {
    zeroTickCounts.energy = 0;
  }
  if (stats.hunger > 0) {
    zeroTickCounts.hunger = 0;
  }

  startCooldown("play", btnPlay);
  updateUI();
  showFeedback("🎾 Your pet plays and has fun!");
  playSound("play");
}

/**
 * Sleep action (+25 Energy, -5 Hunger, 5s cooldown).
 */
function sleep() {
  if (gameState !== "running" || cooldownActive.sleep) {
    return;
  }

  stats.energy = clamp(stats.energy + 25, 0, 100);
  stats.hunger = clamp(stats.hunger - 5, 0, 100);

  // Immediate reset rule
  if (stats.energy > 0) {
    zeroTickCounts.energy = 0;
  }
  if (stats.hunger > 0) {
    zeroTickCounts.hunger = 0;
  }

  // Close eyes during the 2-second sleep nap
  isSleeping = true;
  if (sleepTimerId !== null) {
    clearTimeout(sleepTimerId);
    sleepTimerId = null;
  }
  sleepTimerId = setTimeout(() => {
    isSleeping = false;
    sleepTimerId = null;
    updateUI();
  }, 2000);

  startCooldown("sleep", btnSleep);
  updateUI();
  showFeedback("💤 Zzz… Your pet takes a nap.");
  playSound("sleep");
}

// === Game Loop & Losing Conditions ===

/**
 * Checks if any stat has stayed at 0 for 2 consecutive ticks.
 */
function checkLoseCondition() {
  return (
    zeroTickCounts.hunger >= 2 ||
    zeroTickCounts.happiness >= 2 ||
    zeroTickCounts.energy >= 2
  );
}

/**
 * Main game loop tick: decays stats and checks losing condition.
 */
function tick() {
  // 1. Decay stats
  stats.hunger = clamp(stats.hunger - 3, 0, 100);
  stats.happiness = clamp(stats.happiness - 2, 0, 100);
  stats.energy = clamp(stats.energy - 1, 0, 100);

  // Update zero-tick counters
  const statKeys = ["hunger", "happiness", "energy"];
  statKeys.forEach((key) => {
    if (stats[key] === 0) {
      zeroTickCounts[key] += 1;
    } else {
      zeroTickCounts[key] = 0;
    }
  });

  // 2. Check losing condition
  if (checkLoseCondition()) {
    endGame();
    return;
  }

  // 3. Update the UI
  updateUI();
}

/**
 * Handles second-by-second survival timer.
 */
function timerTick() {
  if (elapsedSeconds < 5999) { // 99:59 max
    elapsedSeconds += 1;
    timerEl.textContent = formatTime(elapsedSeconds);
  }
}

// === State Transitions ===

/**
 * Starts the game from IDLE state.
 */
function startGame() {
  if (gameState !== "idle") {
    return;
  }

  // Unlock Web Audio context on user gesture
  getAudioContext();

  gameState = "running";

  btnStart.classList.add("hidden");
  btnRestart.classList.remove("hidden");

  btnFeed.disabled = false;
  btnPlay.disabled = false;
  btnSleep.disabled = false;

  updateUI();

  // Clear any existing intervals if somehow set, ensuring exactly one of each
  if (tickTimerId !== null) {
    clearInterval(tickTimerId);
    tickTimerId = null;
  }
  if (timerTimerId !== null) {
    clearInterval(timerTimerId);
    timerTimerId = null;
  }

  // Start game loops
  tickTimerId = setInterval(tick, TICK_INTERVAL);
  timerTimerId = setInterval(timerTick, TIMER_INTERVAL);
}

/**
 * Ends the game on losing condition.
 */
function endGame() {
  gameState = "gameover";
  isSleeping = false;
  if (sleepTimerId !== null) {
    clearTimeout(sleepTimerId);
    sleepTimerId = null;
  }

  if (tickTimerId !== null) {
    clearInterval(tickTimerId);
    tickTimerId = null;
  }

  if (timerTimerId !== null) {
    clearInterval(timerTimerId);
    timerTimerId = null;
  }

  // Clean up all active cooldown intervals, reset flags, and restore button labels
  clearAllCooldowns();

  // Keep all action buttons disabled in gameover state
  btnFeed.disabled = true;
  btnPlay.disabled = true;
  btnSleep.disabled = true;

  // Show Game Over overlay
  const finalTime = formatTime(elapsedSeconds);
  gameOverMessageEl.textContent = `Your pet has run away! You survived for ${finalTime}.`;
  gameOverOverlay.classList.remove("hidden");
  playSound("gameover");

  updateUI();
}

/**
 * Restarts the game according to §5.4 (steps 1–14).
 */
function restartGame() {
  isSleeping = false;
  if (sleepTimerId !== null) {
    clearTimeout(sleepTimerId);
    sleepTimerId = null;
  }

  // 1. Stop the game loop tick timer
  if (tickTimerId !== null) {
    clearInterval(tickTimerId);
    tickTimerId = null;
  }

  // 2. Stop the survival timer
  if (timerTimerId !== null) {
    clearInterval(timerTimerId);
    timerTimerId = null;
  }

  // 3. Clear all active cooldown intervals and flags
  clearAllCooldowns();

  // 4. Reset stats
  stats.hunger = 50;
  stats.happiness = 50;
  stats.energy = 50;

  // 5. Reset zero-tick counters
  zeroTickCounts.hunger = 0;
  zeroTickCounts.happiness = 0;
  zeroTickCounts.energy = 0;

  // 6. Reset the survival timer
  elapsedSeconds = 0;
  timerEl.textContent = "00:00";

  // 7. Reset all button labels (handled in clearAllCooldowns)
  btnFeed.textContent = BASE_LABELS.feed;
  btnPlay.textContent = BASE_LABELS.play;
  btnSleep.textContent = BASE_LABELS.sleep;

  // 8. Enable all action buttons
  btnFeed.disabled = false;
  btnPlay.disabled = false;
  btnSleep.disabled = false;

  // 9. Clear the game-over overlay
  gameOverOverlay.classList.add("hidden");
  gameOverMessageEl.textContent = "";

  // 10. Clear active action-feedback timeout
  if (feedbackTimerId !== null) {
    clearTimeout(feedbackTimerId);
    feedbackTimerId = null;
  }
  statusTextEl.textContent = "";

  // 11. Set the pet's reaction text to default
  updateUI();

  // 12. Set gameState to "running"
  gameState = "running";
  btnStart.classList.add("hidden");
  btnRestart.classList.remove("hidden");
  updatePetExpression();

  // 13. Start exactly one new game loop
  tickTimerId = setInterval(tick, TICK_INTERVAL);

  // 14. Start exactly one new survival timer
  timerTimerId = setInterval(timerTick, TIMER_INTERVAL);
}

// === Event Listeners ===
btnFeed.addEventListener("click", feed);
btnPlay.addEventListener("click", play);
btnSleep.addEventListener("click", sleep);
btnStart.addEventListener("click", startGame);
btnRestart.addEventListener("click", restartGame);
if (btnSound) {
  btnSound.addEventListener("click", toggleSound);
}

// Initial UI synchronization on page load (IDLE state)
updateUI();
