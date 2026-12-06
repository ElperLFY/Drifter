import { DrifterGame } from "./game.js";
const $ = (selector) => document.querySelector(selector);
const show = (element, visible) => element.classList.toggle("is-hidden", !visible);
const formatScore = (value) => String(Math.max(0, Math.floor(value))).padStart(5, "0");
const FALLBACK_STATS = { schemaVersion: 1, totalRuns: 0, bestScore: 0, bestByDifficulty: { easy: 0, normal: 0, hard: 0 }, runs: [] };
async function loadJson(path, fallback) {
  try { const response = await fetch(path); if (!response.ok) throw new Error("Could not load " + path); return await response.json(); }
  catch (error) { console.warn(error); return structuredClone(fallback); }
}
function loadStats(defaults) {
  try {
    const saved = localStorage.getItem("drifter.stats.v1"); if (!saved) return defaults;
    const parsed = JSON.parse(saved);
    return { ...defaults, ...parsed, bestByDifficulty: { ...defaults.bestByDifficulty, ...(parsed.bestByDifficulty || {}) }, runs: Array.isArray(parsed.runs) ? parsed.runs : [] };
  } catch (error) { console.warn("Saved stats could not be read.", error); return defaults; }
}
function saveStats(stats) { try { localStorage.setItem("drifter.stats.v1", JSON.stringify(stats)); } catch (error) { console.warn("Stats could not be saved in this browser.", error); } }
function downloadStats(stats) {
  const blob = new Blob([JSON.stringify(stats, null, 2)], { type: "application/json" }), url = URL.createObjectURL(blob), link = document.createElement("a");
  link.href = url; link.download = "drifter-stats.json"; document.body.append(link); link.click(); link.remove(); URL.revokeObjectURL(url);
}
async function boot() {
  const defaults = await loadJson("./data/stats.json", FALLBACK_STATS);
  const config = await loadJson("./data/difficulty.json", { difficulties: {
    easy: { label: "Cruise", startSpeed: 190, acceleration: 1.8, spawnInterval: 1.45, minimumSpawnInterval: 1, spawnAcceleration: .005, scoreRate: 10, steerResponsiveness: 10 },
    normal: { label: "Rush", startSpeed: 230, acceleration: 2.5, spawnInterval: 1.12, minimumSpawnInterval: .72, spawnAcceleration: .007, scoreRate: 12, steerResponsiveness: 10 },
    hard: { label: "Mayhem", startSpeed: 275, acceleration: 3.3, spawnInterval: .88, minimumSpawnInterval: .56, spawnAcceleration: .009, scoreRate: 14, steerResponsiveness: 10 }
  }});
  const stats = loadStats(defaults), menuScreen = $("#menu-screen"), hudScreen = $("#hud-screen");
  const difficultyLayer = $("#difficulty-layer"), pauseLayer = $("#pause-layer"), gameoverLayer = $("#gameover-layer"), howLayer = $("#how-layer");
  const scoreValue = $("#score-value"); let lastRunWasNewBest = false;
  function updateBest() { $("#menu-best").textContent = formatScore(stats.bestScore); }
  updateBest();
  const game = new DrifterGame($("#road-canvas"), config, {
    onState(state, instance) {
      const isRun = state === "playing" || state === "paused" || state === "gameover";
      show(menuScreen, state === "menu"); show(hudScreen, isRun); show(pauseLayer, state === "paused"); show(gameoverLayer, state === "gameover");
      if (state === "playing") {
        $("#difficulty-label").textContent = (config.difficulties[instance.difficulty].label || instance.difficulty).toUpperCase();
        scoreValue.textContent = formatScore(instance.score);
        $("#speed-value").textContent = Math.round(instance.speed) + " KM/H";
      }
      if (state === "gameover") {
        $("#final-score").textContent = formatScore(instance.score);
        $("#new-best-message").textContent = lastRunWasNewBest ? "NEW PERSONAL BEST. THAT'S HOW IT'S DONE." : "KEEP PUSHING. THE ROAD ISN'T DONE WITH YOU.";
      }
    },
    onScore(score, speed) { scoreValue.textContent = formatScore(score); $("#speed-value").textContent = Math.round(speed) + " KM/H"; },
    onRunEnd(run) {
      const oldBest = stats.bestScore; stats.totalRuns += 1; stats.bestScore = Math.max(stats.bestScore, run.score);
      stats.bestByDifficulty[run.difficulty] = Math.max(stats.bestByDifficulty[run.difficulty] || 0, run.score);
      stats.runs.unshift(run); stats.runs = stats.runs.slice(0, 100); lastRunWasNewBest = run.score > oldBest;
      saveStats(stats); updateBest(); $("#final-score").textContent = formatScore(run.score);
    }
  });
  $("#play-button").addEventListener("click", () => show(difficultyLayer, true));
  $("#difficulty-close").addEventListener("click", () => show(difficultyLayer, false));
  difficultyLayer.addEventListener("click", (event) => { if (event.target === difficultyLayer) show(difficultyLayer, false); });
  document.querySelectorAll("[data-difficulty]").forEach((button) => button.addEventListener("click", () => {
    lastRunWasNewBest = false; show(difficultyLayer, false); game.start(button.dataset.difficulty);
  }));
  $("#pause-button").addEventListener("click", () => game.pause());
  $("#resume-button").addEventListener("click", () => game.resume());
  $("#pause-menu-button").addEventListener("click", () => { show(pauseLayer, false); game.backToMenu(); });
  $("#retry-button").addEventListener("click", () => game.start(game.difficulty));
  $("#gameover-menu-button").addEventListener("click", () => game.backToMenu());
  $("#how-button").addEventListener("click", () => show(howLayer, true));
  $("#how-close").addEventListener("click", () => show(howLayer, false));
  $("#how-play-button").addEventListener("click", () => { show(howLayer, false); show(difficultyLayer, true); });
  $("#export-stats").addEventListener("click", () => downloadStats(stats));
  window.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();
    if (["arrowleft", "arrowright", " "].includes(key)) event.preventDefault();
    if (key === "arrowleft" || key === "a") game.move(-1);
    if (key === "arrowright" || key === "d") game.move(1);
    if (key === "escape") {
      if (!difficultyLayer.classList.contains("is-hidden")) show(difficultyLayer, false);
      else if (!howLayer.classList.contains("is-hidden")) show(howLayer, false);
      else if (game.state === "playing") game.pause();
      else if (game.state === "paused") game.resume();
    }
  });
  let touchStartX = null;
  $("#road-canvas").addEventListener("touchstart", (event) => { touchStartX = event.changedTouches[0].clientX; }, { passive: true });
  $("#road-canvas").addEventListener("touchend", (event) => {
    if (touchStartX === null) return; const delta = event.changedTouches[0].clientX - touchStartX;
    if (Math.abs(delta) > 24) game.move(delta < 0 ? -1 : 1); touchStartX = null;
  }, { passive: true });
  window.addEventListener("blur", () => { if (game.state === "playing") game.pause(); });
  show(menuScreen, true); show(hudScreen, false);
}
boot();