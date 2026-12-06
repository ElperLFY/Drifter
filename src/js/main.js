import { DrifterGame } from "./game.js";

const $ = (selector) => document.querySelector(selector);
const show = (element, visible) => element.classList.toggle("is-hidden", !visible);
const formatScore = (value) => String(Math.max(0, Math.floor(value))).padStart(5, "0");
const FALLBACK_STATS = {
  schemaVersion: 1,
  totalRuns: 0,
  bestScore: 0,
  bestByDifficulty: { easy: 0, normal: 0, hard: 0 },
  runs: [],
  coins: 0,
  ownedCars: ["drifter"],
  selectedCar: "drifter"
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

function loadStats(defaults, carCatalog = []) {
  const allowedCars = new Set(carCatalog.map(car => car.id));
  const defaultCar = allowedCars.has(defaults.selectedCar) ? defaults.selectedCar : (carCatalog[0]?.id || "drifter");
  try {
    const saved = localStorage.getItem("drifter.stats.v1");
    if (!saved) return { ...defaults, ownedCars: [defaultCar], selectedCar: defaultCar };
    const parsed = JSON.parse(saved);
    const ownedCars = Array.isArray(parsed.ownedCars) ? [...new Set(parsed.ownedCars.filter(id => allowedCars.has(id)))] : [defaultCar];
    if (!ownedCars.includes(defaultCar)) ownedCars.unshift(defaultCar);
    return {
      ...defaults, ...parsed,
      bestByDifficulty: { ...defaults.bestByDifficulty, ...(parsed.bestByDifficulty || {}) },
      runs: Array.isArray(parsed.runs) ? parsed.runs : [],
      coins: Math.max(0, Math.floor(Number(parsed.coins) || 0)),
      ownedCars,
      selectedCar: ownedCars.includes(parsed.selectedCar) ? parsed.selectedCar : defaultCar
    };
  } catch (error) {
    console.warn("Saved stats could not be read.", error);
    return { ...defaults, ownedCars: [defaultCar], selectedCar: defaultCar };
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
    performance: { defaultFPSLimit: 60 },
    physics: {
      holdSteerSpeed: 3.5, steerAcceleration: 20, playerDepth: 0.78,
      nearMissCloseClearance: 0.05, nearMissMediumClearance: 0.13, nearMissMaxClearance: 0.26,
      nearMissClosePoints: 90, nearMissMediumPoints: 60, nearMissOuterPoints: 30,
      hornCooldownSeconds: 0.65, hornReactionDepth: 0.26, hornReactionLaneDistance: 1.25,
      hornLaneSwerveSeconds: 0.5, hornOffRoadSwerveSeconds: 0.78, hornOffRoadOffset: 0.82,
      playerHitboxHalfWidth: 0.32, playerHitboxHalfDepth: 0.045,
      trafficHitboxHalfWidth: 0.32, trafficHitboxHalfDepth: 0.045,
      crashAnimationSeconds: 0.95
    },
    economy: { scorePerCoin: 65, orbSpawnMinSeconds: 3.6, orbSpawnMaxSeconds: 5.4, orbSpawnChance: 0.54, maxOrbsOnRoad: 2, orbPickupHalfDepth: 0.065, orbPickupLaneDistance: 0.17, orbMagnetBonus: 0.24 },
    garage: { defaultCar: "drifter", cars: [
      { id: "drifter", name: "DRIFTER", price: 0, paint: "#baff35", accent: "#efffcf", description: "The original ride. Balanced and ready for anything.", perkLabel: "BALANCED", handlingMultiplier: 1, coinMagnetRadius: 0, hornCooldownMultiplier: 1 },
      { id: "comet", name: "COMET", price: 90, paint: "#63e5ff", accent: "#d7faff", description: "A lighter chassis responds faster to every steering input.", perkLabel: "+18% HANDLING", handlingMultiplier: 1.18, coinMagnetRadius: 0, hornCooldownMultiplier: 1 },
      { id: "magnet", name: "MAGNET GT", price: 180, paint: "#c48cff", accent: "#f0ddff", description: "A tuned pickup field pulls coin orbs in from a little farther away.", perkLabel: "COIN MAGNET", handlingMultiplier: 1, coinMagnetRadius: 0.24, hornCooldownMultiplier: 1 },
      { id: "hornet", name: "HORNET", price: 300, paint: "#ffb84d", accent: "#fff0c9", description: "A sharper horn system gets traffic moving again sooner.", perkLabel: "-28% HORN COOLDOWN", handlingMultiplier: 1.08, coinMagnetRadius: 0, hornCooldownMultiplier: 0.72 }
    ] },
    difficulties: {
      easy: { label: "Cruise", startSpeed: 190, acceleration: 1.8, spawnInterval: 1.45, minimumSpawnInterval: 1, spawnAcceleration: 0.005, scoreRate: 10, steerResponsiveness: 10 },
      normal: { label: "Rush", startSpeed: 230, acceleration: 2.5, spawnInterval: 1.12, minimumSpawnInterval: 0.72, spawnAcceleration: 0.007, scoreRate: 12, steerResponsiveness: 10 },
      hard: { label: "Mayhem", startSpeed: 275, acceleration: 3.3, spawnInterval: 0.88, minimumSpawnInterval: 0.56, spawnAcceleration: 0.009, scoreRate: 14, steerResponsiveness: 10 }
    }
  });

  let stats = loadStats(defaults, config.garage?.cars || []);
  let preferences = loadPreferences();
  let lastRunWasNewBest = false;
  let settingsOpenedFromRun = false;
  let fpsCounterEnabled = preferences.showFps === true;
  const defaultMode = config.steering?.defaultMode || "tap";
  const defaultFPS = config.performance?.defaultFPSLimit ?? 60;
  const menuScreen = $("#menu-screen");
  const hudScreen = $("#hud-screen");
  const difficultyLayer = $("#difficulty-layer");
  const pauseLayer = $("#pause-layer");
  const gameoverLayer = $("#gameover-layer");
  const howLayer = $("#how-layer");
  const settingsLayer = $("#settings-layer");
  const holdControls = $("#hold-controls");
  const gameShell = $(".game-shell");
  const fpsCounter = $("#fps-counter");
  const scoreValue = $("#score-value");
  const hornButton = $("#horn-button");
  const actionToast = $("#action-toast");
  const coinBalance = $("#coin-balance");
  const garageWallet = $("#garage-wallet");
  const garageLayer = $("#garage-layer");
  const garageGrid = $("#garage-grid");
  const heldDirections = new Set();
  const pointerDirections = new Map();

  function updateBest() {
    $("#menu-best").textContent = formatScore(stats.bestScore);
  }
  function updateCoinWallet() {
    const value = Math.max(0, Math.floor(stats.coins || 0));
    coinBalance.textContent = String(value);
    garageWallet.textContent = String(value) + " COINS AVAILABLE";
  }
  function getCarDefinition(id = stats.selectedCar) {
    return (config.garage?.cars || []).find(car => car.id === id) || (config.garage?.cars || [])[0] || {id:"drifter",paint:"#baff35",accent:"#efffcf"};
  }
  function persistStats() { saveStats(stats); updateBest(); updateCoinWallet(); }
  updateBest();
  updateCoinWallet();

  let hornAudioContext = null;
  function playHornSound() {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    try {
      hornAudioContext ||= new AudioContextClass();
      if (hornAudioContext.state === "suspended") hornAudioContext.resume();
      const now = hornAudioContext.currentTime;
      const envelope = hornAudioContext.createGain();
      envelope.gain.setValueAtTime(0.0001, now);
      envelope.gain.exponentialRampToValueAtTime(0.075, now + 0.025);
      envelope.gain.setValueAtTime(0.075, now + 0.19);
      envelope.gain.exponentialRampToValueAtTime(0.0001, now + 0.40);
      envelope.connect(hornAudioContext.destination);

      [[392, "sawtooth"], [493.88, "triangle"]].forEach(([frequency, type]) => {
        const oscillator = hornAudioContext.createOscillator();
        oscillator.type = type;
        oscillator.frequency.setValueAtTime(frequency, now);
        oscillator.connect(envelope);
        oscillator.start(now);
        oscillator.stop(now + 0.42);
      });
    } catch (error) {
      console.warn("Horn audio is unavailable in this browser.", error);
    }
  }

  function showActionToast(message, variant) {
    actionToast.textContent = message;
    actionToast.className = "action-toast " + variant;
    void actionToast.offsetWidth;
    actionToast.classList.add("is-visible");
  }

  function renderGarage() {
    garageGrid.replaceChildren();
    for (const car of (config.garage?.cars || [])) {
      const owned=stats.ownedCars.includes(car.id), selected=stats.selectedCar===car.id;
      const card=document.createElement("article"); card.className="garage-card"+(selected?" is-selected":"");
      const preview=document.createElement("div"); preview.className="garage-preview";
      preview.style.setProperty("--car-paint",car.paint); preview.style.setProperty("--car-accent",car.accent||car.paint);
      const silhouette=document.createElement("span"); silhouette.className="garage-car-silhouette"; silhouette.textContent="◆"; preview.append(silhouette);
      const name=document.createElement("h3"); name.textContent=car.name;
      const desc=document.createElement("p"); desc.textContent=car.description;
      const perk=document.createElement("span"); perk.className="garage-perk"; perk.textContent=car.perkLabel;
      const action=document.createElement("button"); action.type="button"; action.className="garage-action"+(selected?" is-selected":"");
      action.dataset.carId=car.id; action.dataset.carAction=owned?"select":"buy";
      if(selected){action.textContent="SELECTED";action.disabled=true;}
      else if(owned){action.textContent="SELECT CAR";}
      else {action.textContent="BUY · "+car.price+" COINS";action.disabled=stats.coins<car.price;}
      card.append(preview,name,desc,perk,action); garageGrid.append(card);
    }
    updateCoinWallet();
  }
  function selectCar(carId) {
    if(!stats.ownedCars.includes(carId)) return;
    stats.selectedCar=carId; game.setVehicle(getCarDefinition(carId)); persistStats(); renderGarage();
    showActionToast(getCarDefinition(carId).name+" SELECTED","coin");
  }
  function purchaseOrSelectCar(carId,action) {
    const car=getCarDefinition(carId); if(!car) return;
    if(action==="buy") {
      if(stats.ownedCars.includes(carId)||stats.coins<car.price) return;
      stats.coins-=car.price; stats.ownedCars.push(carId); stats.selectedCar=carId;
      game.setVehicle(car); persistStats(); renderGarage(); showActionToast(car.name+" UNLOCKED","coin"); return;
    }
    selectCar(carId);
  }

  const game = new DrifterGame($("#road-canvas"), config, {
    onState(state, instance) {
      const isRun = ["playing", "paused", "crashing", "gameover"].includes(state);
      show(menuScreen, state === "menu");
      show(hudScreen, isRun);
      show(pauseLayer, state === "paused");
      show(gameoverLayer, state === "gameover");
      show(holdControls, state === "playing" && instance.steeringMode === "hold");
      show(hornButton, state === "playing");
      if (state === "menu") updateCoinWallet();
      gameShell.classList.toggle("is-hold-steering", state === "playing" && instance.steeringMode === "hold");
      show(fpsCounter, fpsCounterEnabled && isRun);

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
      if (["paused", "menu", "gameover", "crashing"].includes(state)) {
        heldDirections.clear();
        pointerDirections.clear();
        gameShell.classList.remove("is-steering-left", "is-steering-right");
      }
    },
    onSteeringMode(mode) {
      $("#steering-hud-label").textContent = mode.toUpperCase();
      $("#controls-hint").textContent = mode === "hold"
        ? "HOLD LEFT / RIGHT SIDE TO SWERVE"
        : "← → OR A / D TO CHANGE LANES";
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
    onFPS(measured, limit) {
      fpsCounter.textContent = "FPS: " + measured + (limit ? " / " + limit : "");
    },
    onNearMiss(points) { showActionToast("+" + points + " NEAR MISS", "near-miss"); },
    onCoinEarned(amount, source) {
      stats.coins += amount; persistStats();
      if(source==="orb") showActionToast("+"+amount+" COIN ORB","coin");
      else showActionToast("+"+amount+" COIN · SCORE BANKED","coin");
      renderGarage();
    },
    onHorn(reaction) {
      playHornSound();
      if (reaction?.offRoad) showActionToast("ROAD RAGE!", "off-road");
      else if (reaction) showActionToast("THEY MOVED!", "horn");
      else showActionToast("HONK!", "horn");
    },
    onRunEnd(run) {
      $("#run-coins-earned").textContent = "+" + run.coinsEarned + " COINS";
      const oldBest = stats.bestScore;
      stats.totalRuns += 1;
      stats.bestScore = Math.max(stats.bestScore, run.score);
      stats.bestByDifficulty[run.difficulty] = Math.max(stats.bestByDifficulty[run.difficulty] || 0, run.score);
      stats.runs.unshift(run); stats.runs = stats.runs.slice(0, 100);
      lastRunWasNewBest = run.score > oldBest; persistStats();
      $("#final-score").textContent = formatScore(run.score);
    }
  });

  function persistPreferences() {
    savePreferences(preferences);
  }

  function selectSteeringMode(mode, persist = true) {
    game.setSteeringMode(mode);
    preferences.steeringMode = mode;
    if (persist) persistPreferences();
  }

  function setFPSLimit(value, persist = true) {
    const supported = [30, 60, 90, 120, 0];
    const parsed = Number(value);
    const safeValue = supported.includes(parsed) ? parsed : defaultFPS;
    game.setFPSLimit(safeValue);
    $("#fps-limit").value = String(safeValue);
    preferences.fpsLimit = safeValue;
    if (persist) persistPreferences();
  }

  function setFPSCounter(enabled, persist = true) {
    fpsCounterEnabled = Boolean(enabled);
    $("#fps-toggle").checked = fpsCounterEnabled;
    show(fpsCounter, fpsCounterEnabled && ["playing", "paused", "crashing", "gameover"].includes(game.state));
    if (persist) {
      preferences.showFps = fpsCounterEnabled;
      persistPreferences();
    }
  }

  function refreshHeldSteering() {
    const pointerValues = [...pointerDirections.values()];
    const steerLeft = heldDirections.has(-1) || pointerValues.includes(-1);
    const steerRight = heldDirections.has(1) || pointerValues.includes(1);
    const direction = Number(steerRight) - Number(steerLeft);
    game.setSteerInput(direction);
    gameShell.classList.toggle("is-steering-left", steerLeft && !steerRight);
    gameShell.classList.toggle("is-steering-right", steerRight && !steerLeft);
  }

  const initialMode = preferences.steeringMode === "hold" || preferences.steeringMode === "tap"
    ? preferences.steeringMode : defaultMode;
  selectSteeringMode(initialMode, false);
  setFPSLimit(preferences.fpsLimit ?? defaultFPS, false);
  setFPSCounter(fpsCounterEnabled, false);

  document.querySelectorAll("[data-steering-mode]").forEach(button => {
    button.addEventListener("click", () => selectSteeringMode(button.dataset.steeringMode));
  });

  $("#play-button").addEventListener("click", () => show(difficultyLayer, true));
  $("#garage-button").addEventListener("click", () => { renderGarage(); show(garageLayer, true); });
  $("#garage-close").addEventListener("click", () => show(garageLayer, false));
  garageLayer.addEventListener("click", event => { if(event.target===garageLayer) show(garageLayer,false); });
  garageGrid.addEventListener("click", event => {
    const action=event.target.closest("[data-car-action]"); if(!action) return;
    purchaseOrSelectCar(action.dataset.carId,action.dataset.carAction);
  });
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
  $("#horn-button").addEventListener("click", () => game.honk());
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

  function closeSettings() {
    show(settingsLayer, false);
    show($("#reset-confirmation"), false);
    if (settingsOpenedFromRun && game.state === "paused") game.resume();
    settingsOpenedFromRun = false;
  }

  $("#settings-button").addEventListener("click", () => {
    settingsOpenedFromRun = game.state === "playing";
    if (settingsOpenedFromRun) game.pause();
    $("#fps-limit").value = String(game.fpsLimit);
    $("#fps-toggle").checked = fpsCounterEnabled;
    show($("#reset-confirmation"), false);
    show(settingsLayer, true);
  });
  $("#settings-close").addEventListener("click", closeSettings);
  settingsLayer.addEventListener("click", event => {
    if (event.target === settingsLayer) closeSettings();
  });
  $("#fps-limit").addEventListener("change", event => setFPSLimit(event.target.value));
  $("#fps-toggle").addEventListener("change", event => setFPSCounter(event.target.checked));

  $("#reset-data-button").addEventListener("click", () => show($("#reset-confirmation"), true));
  $("#cancel-reset").addEventListener("click", () => show($("#reset-confirmation"), false));
  $("#confirm-reset").addEventListener("click", () => {
    localStorage.removeItem("drifter.stats.v1"); localStorage.removeItem("drifter.preferences.v1");
    stats=loadStats(structuredClone(defaults),config.garage?.cars||[]);
    game.setVehicle(getCarDefinition()); persistStats(); renderGarage();
    preferences = {};
    lastRunWasNewBest = false;
    updateBest();
    selectSteeringMode(defaultMode, false);
    setFPSLimit(defaultFPS, false);
    setFPSCounter(false, false);
    show($("#reset-confirmation"), false);
  });

  function getScreenSteerDirection(clientX) {
    const bounds = gameShell.getBoundingClientRect();
    return clientX < bounds.left + bounds.width / 2 ? -1 : 1;
  }

  gameShell.addEventListener("pointerdown", event => {
    if (game.state !== "playing" || game.steeringMode !== "hold") return;

    // Keep actual UI controls (especially Pause) clickable instead of steering through them.
    const interactiveTarget = event.target instanceof Element
      ? event.target.closest("button, a, input, select, textarea, [role='button']")
      : null;
    if (interactiveTarget) return;

    event.preventDefault();
    pointerDirections.set(event.pointerId, getScreenSteerDirection(event.clientX));
    try {
      gameShell.setPointerCapture(event.pointerId);
    } catch (error) {
      // Pointer capture is best-effort; window-level release handlers remain as a fallback.
    }
    refreshHeldSteering();
  });

  window.addEventListener("pointermove", event => {
    if (!pointerDirections.has(event.pointerId)) return;
    const direction = getScreenSteerDirection(event.clientX);
    if (pointerDirections.get(event.pointerId) !== direction) {
      pointerDirections.set(event.pointerId, direction);
      refreshHeldSteering();
    }
  });

  function releasePointerSteering(event) {
    if (!pointerDirections.has(event.pointerId)) return;
    pointerDirections.delete(event.pointerId);
    refreshHeldSteering();
  }

  window.addEventListener("pointerup", releasePointerSteering);
  window.addEventListener("pointercancel", releasePointerSteering);
  gameShell.addEventListener("lostpointercapture", releasePointerSteering);
  gameShell.addEventListener("contextmenu", event => {
    if (game.state === "playing" && game.steeringMode === "hold") event.preventDefault();
  });

  window.addEventListener("keydown", event => {
    const key = event.key.toLowerCase();
    if ((key === " " || key === "spacebar" || key === "h") && game.state === "playing" && !event.repeat) {
      event.preventDefault();
      game.honk();
    }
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
        refreshHeldSteering();
      } else if (!event.repeat) {
        game.move(direction);
      }
    }
    if (key === "escape") {
      if (!settingsLayer.classList.contains("is-hidden")) closeSettings();
      else if (!difficultyLayer.classList.contains("is-hidden")) show(difficultyLayer, false);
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
      refreshHeldSteering();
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
    gameShell.classList.remove("is-steering-left", "is-steering-right");
    game.setSteerInput(0);
    if (game.state === "playing") game.pause();
  });

  game.setVehicle(getCarDefinition());
  renderGarage();
  show(menuScreen, true);
  show(hudScreen, false);
}

boot();