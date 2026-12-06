import { DrifterGame } from "./game.js";

const $ = (selector) => document.querySelector(selector);
const show = (element, visible) => element.classList.toggle("is-hidden", !visible);
const formatScore = (value) => String(Math.max(0, Math.floor(value))).padStart(5, "0");
const FALLBACK_STATS = {
  schemaVersion: 1,
  totalRuns: 0,
  bestScore: 0,
  bestByDifficulty: { easy: 0, normal: 0, hard: 0 },
  runs: []
};

async function loadJson(path, fallback) {
  try {
    const response = await fetch(path);
    if (!response.ok) throw new Error("Could not load " + path);
    return await response.json();
  } catch (error) {
    console.warn(error);
    return structuredClone(fallback);
  }
}

function loadStats(defaults) {
  try {
    const saved = localStorage.getItem("drifter.stats.v1");
    if (!saved) return defaults;
    const parsed = JSON.parse(saved);
    return {
      ...defaults,
      ...parsed,
      bestByDifficulty: { ...defaults.bestByDifficulty, ...(parsed.bestByDifficulty || {}) },
      runs: Array.isArray(parsed.runs) ? parsed.runs : []
    };
  } catch (error) {
    console.warn("Saved stats could not be read.", error);
    return defaults;
  }
}

function loadPreferences() {
  try {
    return JSON.parse(localStorage.getItem("drifter.preferences.v1") || "{}");
  } catch {
    return {};
  }
}

function savePreferences(preferences) {
  try {
    localStorage.setItem("drifter.preferences.v1", JSON.stringify(preferences));
  } catch (error) {
    console.warn("Preferences could not be saved in this browser.", error);
  }
}

function saveStats(stats) {
  try {
    localStorage.setItem("drifter.stats.v1", JSON.stringify(stats));
  } catch (error) {
    console.warn("Stats could not be saved in this browser.", error);
  }
}

function downloadStats(stats) {
  const blob = new Blob([JSON.stringify(stats, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "drifter-stats.json";
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

async function boot() {
  const defaults = await loadJson("./data/stats.json", FALLBACK_STATS);
  const config = await loadJson("./data/difficulty.json", {
    steering: { defaultMode: "tap" },
    physics: { holdSteerSpeed: 2.15, steerAcceleration: 8, playerDepth: 0.84, playerHitboxHalfWidth: 0.27, playerHitboxHalfDepth: 0.045, trafficHitboxHalfWidth: 0.27, trafficHitboxHalfDepth: 0.045, crashAnimationSeconds: 0.95 },
    difficulties: {
      easy: { label: "Cruise", startSpeed: 190, acceleration: 1.8, spawnInterval: 1.45, minimumSpawnInterval: 1, spawnAcceleration: 0.005, scoreRate: 10, steerResponsiveness: 10 },
      normal: { label: "Rush", startSpeed: 230, acceleration: 2.5, spawnInterval: 1.12, minimumSpawnInterval: 0.72, spawnAcceleration: 0.007, scoreRate: 12, steerResponsiveness: 10 },
      hard: { label: "Mayhem", startSpeed: 275, acceleration: 3.3, spawnInterval: 0.88, minimumSpawnInterval: 0.56, spawnAcceleration: 0.009, scoreRate: 14, steerResponsiveness: 10 }
    }
  });

  const stats = loadStats(defaults);
  const preferences = loadPreferences();
  const menuScreen = $("#menu-screen");
  const hudScreen = $("#hud-screen");
  const difficultyLayer = $("#difficulty-layer");
  const pauseLayer = $("#pause-layer");
  const gameoverLayer = $("#gameover-layer");
  const howLayer = $("#how-layer");
  const holdControls = $("#hold-controls");
  const scoreValue = $("#score-value");
  let lastRunWasNewBest = false;
  const heldDirections = new Set();
  const pointerDirections = new Set();

  function updateBest() {
    $("#menu-best").textContent = formatScore(stats.bestScore);
  }

  function refreshHeldSteering(game) {
    const direction = (heldDirections.has(1) || pointerDirections.has(1) ? 1 : 0) -
      (heldDirections.has(-1) || pointerDirections.has(-1) ? 1 : 0);
    game.setSteerInput(direction);
  }

  updateBest();
  const game = new DrifterGame($("#road-canvas"), config, {
    onState(state, instance) {
      const isRun = ["playing", "paused", "crashing", "gameover"].includes(state);
      show(menuScreen, state === "menu");
      show(hudScreen, isRun);
      show(pauseLayer, state === "paused");
      show(gameoverLayer, state === "gameover");
      if (state === "playing") {
        $("#difficulty-label").textContent = (config.difficulties[instance.difficulty].label || instance.difficulty).toUpperCase();
        scoreValue.textContent = formatScore(instance.score);
        $("#speed-value").textContent = Math.round(instance.speed) + " KM/H";
      }
      if (state === "gameover") {
        $("#final-score").textContent = formatScore(instance.score);
        $("#new-best-message").textContent = lastRunWasNewBest
          ? "NEW PERSONAL BEST. THAT'S HOW IT'S DONE."
          : "KEEP PUSHING. THE ROAD ISN'T DONE WITH YOU.";
      }
      if (state === "paused" || state === "menu" || state === "gameover" || state === "crashing") {
        heldDirections.clear();
        pointerDirections.clear();
      }
    },
    onSteeringMode(mode) {
      $("#steering-hud-label").textContent = mode.toUpperCase();
      $("#controls-hint").textContent = mode === "hold"
        ? "HOLD ← → OR A / D TO SWERVE"
        : "← → OR A / D TO CHANGE LANES";
      show(holdControls, mode === "hold");
      document.querySelectorAll("[data-steering-mode]").forEach(button => {
        const selected = button.dataset.steeringMode === mode;
        button.classList.toggle("is-selected", selected);
        button.setAttribute("aria-pressed", String(selected));
      });
    },
    onScore(score, speed) {
      scoreValue.textContent = formatScore(score);
      $("#speed-value").textContent = Math.round(speed) + " KM/H";
    },
    onRunEnd(run) {
      const oldBest = stats.bestScore;
      stats.totalRuns += 1;
      stats.bestScore = Math.max(stats.bestScore, run.score);
      stats.bestByDifficulty[run.difficulty] = Math.max(stats.bestByDifficulty[run.difficulty] || 0, run.score);
      stats.runs.unshift(run);
      stats.runs = stats.runs.slice(0, 100);
      lastRunWasNewBest = run.score > oldBest;
      saveStats(stats);
      updateBest();
      $("#final-score").textContent = formatScore(run.score);
    }
  });

  function selectSteeringMode(mode) {
    game.setSteeringMode(mode);
    const preferencesNow = { ...preferences, steeringMode: mode };
    Object.assign(preferences, preferencesNow);
    savePreferences(preferencesNow);
    heldDirections.clear();
    pointerDirections.clear();
  }

  const initialMode = preferences.steeringMode === "hold" ? "hold" :
    preferences.steeringMode === "tap" ? "tap" : (config.steering?.defaultMode || "tap");
  selectSteeringMode(initialMode);
  document.querySelectorAll("[data-steering-mode]").forEach(button => {
    button.addEventListener("click", () => selectSteeringMode(button.dataset.steeringMode));
  });

  $("#play-button").addEventListener("click", () => show(difficultyLayer, true));
  $("#difficulty-close").addEventListener("click", () => show(difficultyLayer, false));
  difficultyLayer.addEventListener("click", event => {
    if (event.target === difficultyLayer) show(difficultyLayer, false);
  });
  document.querySelectorAll("[data-difficulty]").forEach(button => {
    button.addEventListener("click", () => {
      lastRunWasNewBest = false;
      show(difficultyLayer, false);
      game.start(button.dataset.difficulty);
    });
  });
  $("#pause-button").addEventListener("click", () => game.pause());
  $("#resume-button").addEventListener("click", () => game.resume());
  $("#pause-menu-button").addEventListener("click", () => {
    show(pauseLayer, false);
    game.backToMenu();
  });
  $("#retry-button").addEventListener("click", () => game.start(game.difficulty));
  $("#gameover-menu-button").addEventListener("click", () => game.backToMenu());
  $("#how-button").addEventListener("click", () => show(howLayer, true));
  $("#how-close").addEventListener("click", () => show(howLayer, false));
  $("#how-play-button").addEventListener("click", () => {
    show(howLayer, false);
    show(difficultyLayer, true);
  });
  $("#export-stats").addEventListener("click", () => downloadStats(stats));

  function bindHoldButton(button, direction) {
    button.addEventListener("pointerdown", event => {
      event.preventDefault();
      button.setPointerCapture?.(event.pointerId);
      pointerDirections.add(direction);
      button.classList.add("is-pressed");
      refreshHeldSteering(game);
    });
    const release = event => {
      if (event) event.preventDefault();
      pointerDirections.delete(direction);
      button.classList.remove("is-pressed");
      refreshHeldSteering(game);
    };
    button.addEventListener("pointerup", release);
    button.addEventListener("pointercancel", release);
    button.addEventListener("lostpointercapture", release);
    button.addEventListener("contextmenu", event => event.preventDefault());
  }

  bindHoldButton($("#hold-left"), -1);
  bindHoldButton($("#hold-right"), 1);

  window.addEventListener("keydown", event => {
    const key = event.key.toLowerCase();
    if (key === "b" && !event.repeat) {
      game.setDebugHitboxes(!game.debugHitboxes);
      show($("#debug-indicator"), game.debugHitboxes);
    }
    const direction = key === "arrowleft" || key === "a" ? -1 :
      key === "arrowright" || key === "d" ? 1 : 0;
    if (direction && game.state === "playing") {
      event.preventDefault();
      if (game.steeringMode === "hold") {
        heldDirections.add(direction);
        refreshHeldSteering(game);
      } else if (!event.repeat) {
        game.move(direction);
      }
    }
    if (key === "escape") {
      if (!difficultyLayer.classList.contains("is-hidden")) show(difficultyLayer, false);
      else if (!howLayer.classList.contains("is-hidden")) show(howLayer, false);
      else if (game.state === "playing") game.pause();
      else if (game.state === "paused") game.resume();
    }
  });

  window.addEventListener("keyup", event => {
    const key = event.key.toLowerCase();
    const direction = key === "arrowleft" || key === "a" ? -1 :
      key === "arrowright" || key === "d" ? 1 : 0;
    if (direction) {
      heldDirections.delete(direction);
      refreshHeldSteering(game);
    }
  });

  let touchStartX = null;
  $("#road-canvas").addEventListener("touchstart", event => {
    if (game.steeringMode === "tap") touchStartX = event.changedTouches[0].clientX;
  }, { passive: true });
  $("#road-canvas").addEventListener("touchend", event => {
    if (touchStartX === null) return;
    const delta = event.changedTouches[0].clientX - touchStartX;
    if (Math.abs(delta) > 24) game.move(delta < 0 ? -1 : 1);
    touchStartX = null;
  }, { passive: true });

  window.addEventListener("blur", () => {
    heldDirections.clear();
    pointerDirections.clear();
    game.setSteerInput(0);
    if (game.state === "playing") game.pause();
  });

  show(menuScreen, true);
  show(hudScreen, false);
}
boot();