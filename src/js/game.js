import { RoadRenderer } from "./renderer.js";
const TRAFFIC_COLORS = ["#d95d4f", "#547caa", "#d0a45f", "#8b73a7", "#d7d9d5", "#4d8c83", "#aaacb0"];
export class DrifterGame {
  constructor(canvas, config, hooks = {}) {
    this.renderer = new RoadRenderer(canvas); this.config = config; this.hooks = hooks; this.state = "menu"; this.difficulty = "normal";
    this.playerLane = 1; this.targetLane = 1; this.cars = []; this.ambientCars = []; this.spawnTimer = 0; this.ambientTimer = 0;
    this.motion = 0; this.elapsed = 0; this.score = 0; this.speed = 0; this.flash = 0; this.lastTime = 0; this.frame = 0; this.lastReportedScore = -1; this.lastLane = 1;
    this.running = true; this.loop = this.loop.bind(this); requestAnimationFrame(this.loop);
  }
  emitState() { if (this.hooks.onState) this.hooks.onState(this.state, this); }
  start(difficulty = "normal") {
    this.difficulty = this.config.difficulties[difficulty] ? difficulty : "normal";
    const settings = this.config.difficulties[this.difficulty]; this.state = "playing"; this.playerLane = 1; this.targetLane = 1;
    this.cars = []; this.spawnTimer = .6; this.elapsed = 0; this.score = 0; this.speed = settings.startSpeed; this.flash = 0;
    this.lastReportedScore = -1; this.ambientCars = []; this.emitState();
  }
  move(direction) { if (this.state === "playing") this.targetLane = Math.max(0, Math.min(2, this.targetLane + direction)); }
  pause() { if (this.state === "playing") { this.state = "paused"; this.emitState(); } }
  resume() { if (this.state === "paused") { this.state = "playing"; this.emitState(); } }
  backToMenu() { this.state = "menu"; this.cars = []; this.targetLane = 1; this.playerLane = 1; this.emitState(); }
  addTraffic(progress, ambient = false) {
    let lane = Math.floor(Math.random() * 3);
    if (!ambient && lane === this.lastLane && Math.random() < .68) lane = (lane + 1 + Math.floor(Math.random() * 2)) % 3;
    this.lastLane = lane;
    const car = { id: this.frame + Math.random(), lane, progress, color: TRAFFIC_COLORS[Math.floor(Math.random() * TRAFFIC_COLORS.length)], variant: Math.floor(Math.random() * 3) };
    (ambient ? this.ambientCars : this.cars).push(car);
  }
  update(dt) {
    this.frame += 1; this.flash = Math.max(0, this.flash - dt * 2.8);
    if (this.state === "menu" || this.state === "selecting") {
      this.motion += dt * .17; this.ambientTimer += dt;
      if (this.ambientTimer > .7) { this.ambientTimer = 0; this.addTraffic(.05 + Math.random() * .34, true); }
      for (const car of this.ambientCars) car.progress += dt * .19;
      this.ambientCars = this.ambientCars.filter(car => car.progress < 1.12); return;
    }
    if (this.state !== "playing") return;
    const settings = this.config.difficulties[this.difficulty];
    this.elapsed += dt; this.speed = settings.startSpeed + this.elapsed * settings.acceleration;
    this.motion += dt * (.42 + this.speed / 330); this.score = Math.floor(this.elapsed * settings.scoreRate + this.elapsed * this.elapsed * .025);
    this.playerLane += (this.targetLane - this.playerLane) * Math.min(1, dt * settings.steerResponsiveness);
    this.spawnTimer -= dt;
    const spawnEvery = Math.max(settings.minimumSpawnInterval, settings.spawnInterval - this.elapsed * settings.spawnAcceleration);
    if (this.spawnTimer <= 0) { this.addTraffic(.01); this.spawnTimer = spawnEvery * (.82 + Math.random() * .36); }
    for (const car of this.cars) {
      car.progress += dt * (.34 + this.speed / 500);
      if (car.progress > .735 && car.progress < .925 && car.lane === Math.round(this.playerLane)) { this.endRun(); return; }
    }
    this.cars = this.cars.filter(car => car.progress < 1.14);
    if (this.score !== this.lastReportedScore) { this.lastReportedScore = this.score; if (this.hooks.onScore) this.hooks.onScore(this.score, this.speed); }
  }
  endRun() {
    if (this.state !== "playing") return;
    this.state = "gameover"; this.flash = 1;
    const run = { difficulty: this.difficulty, score: this.score, durationSeconds: Math.round(this.elapsed * 10) / 10, averageSpeed: Math.round(this.speed), playedAt: new Date().toISOString() };
    if (this.hooks.onRunEnd) this.hooks.onRunEnd(run);
    this.emitState();
  }
  loop(now) {
    if (!this.running) return;
    const dt = this.lastTime ? Math.min((now - this.lastTime) / 1000, .04) : 0; this.lastTime = now;
    this.update(dt);
    const active = this.state === "playing" || this.state === "paused" || this.state === "gameover";
    this.renderer.render({ cars: active ? this.cars : this.ambientCars, playerLane: this.playerLane, showPlayer: active, motion: this.motion, flash: this.flash });
    requestAnimationFrame(this.loop);
  }
}