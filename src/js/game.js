import { RoadRenderer } from "./renderer.js";

const TRAFFIC_COLORS = ["#f1f5ee", "#baff35", "#6f7a70", "#222a24", "#dce5d8", "#8d9b8b"];

export class DrifterGame {
  constructor(canvas, config, hooks = {}) {
    this.renderer = new RoadRenderer(canvas);
    this.config = config;
    this.hooks = hooks;
    this.state = "menu";
    this.difficulty = "normal";
    this.steeringMode = config.steering?.defaultMode || "tap";
    this.fpsLimit = config.performance?.defaultFPSLimit ?? 60;
    this.fpsSampleStart = 0;
    this.fpsFrameCount = 0;
    this.playerX = 1;
    this.targetLane = 1;
    this.steerInput = 0;
    this.steerVelocity = 0;
    this.playerLean = 0;
    this.playerCrash = null;
    this.collisionCar = null;
    this.cars = [];
    this.ambientCars = [];
    this.particles = [];
    this.spawnTimer = 0;
    this.ambientTimer = 0;
    this.motion = 0;
    this.elapsed = 0;
    this.score = 0;
    this.bonusScore = 0; this.hornCooldown = 0;
    this.scoreCoinsAwarded = 0; this.runCoinsEarned = 0;
    this.coinSpawnTimer = 4; this.coinOrbs = [];
    this.vehicle = config.garage?.cars?.[0] || {id:"drifter",handlingMultiplier:1,coinMagnetRadius:0,hornCooldownMultiplier:1};
    this.speed = 0;
    this.flash = 0;
    this.crashAge = 0;
    this.lastTime = 0;
    this.frame = 0;
    this.lastReportedScore = -1;
    this.lastLane = 1;
    this.debugHitboxes = false;
    this.running = true;
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  }

  emitState() {
    if (this.hooks.onState) this.hooks.onState(this.state, this);
  }

  getPlayerDepth() {
    const configured = this.config.physics?.playerDepth ?? 0.82;
    return Math.min(configured, this.renderer.width < 700 ? 0.70 : 0.82);
  }

  setFPSLimit(limit) {
    const supported = [0, 30, 60, 90, 120];
    const parsed = Number(limit);
    this.fpsLimit = supported.includes(parsed) ? parsed : 60;
    this.lastTime = 0;
    this.fpsSampleStart = 0;
    this.fpsFrameCount = 0;
  }

  setSteeringMode(mode) {
    if (mode !== "tap" && mode !== "hold") return;
    this.steeringMode = mode;
    this.steerInput = 0;
    if (mode === "tap") this.targetLane = Math.max(0, Math.min(2, Math.round(this.playerX)));
    if (this.hooks.onSteeringMode) this.hooks.onSteeringMode(mode);
  }

  setSteerInput(direction) {
    if (this.state !== "playing" || this.steeringMode !== "hold") return;
    this.steerInput = Math.max(-1, Math.min(1, direction));
  }

  setVehicle(vehicle) { if (vehicle) this.vehicle = vehicle; }
  awardRunCoins(amount, source) {
    const coins=Math.max(0,Math.floor(amount)); if(!coins) return;
    this.runCoinsEarned+=coins; if(this.hooks.onCoinEarned) this.hooks.onCoinEarned(coins,source);
  }
  awardScoreCoins() {
    const scorePerCoin=Math.max(1,this.config.economy?.scorePerCoin??65);
    const earned=Math.floor(this.score/scorePerCoin), amount=earned-this.scoreCoinsAwarded;
    if(amount<=0) return; this.scoreCoinsAwarded=earned; this.awardRunCoins(amount,"score");
  }
  randomOrbDelay() {
    const economy=this.config.economy||{}, min=economy.orbSpawnMinSeconds??3.6, max=Math.max(min,economy.orbSpawnMaxSeconds??5.4);
    return min+Math.random()*(max-min);
  }
  spawnCoinOrb() {
    const blocked=new Set(this.cars.filter(car=>!car.offRoad&&car.progress<0.36).map(car=>car.lane));
    const lanes=[0,1,2].filter(lane=>!blocked.has(lane)&&!this.coinOrbs.some(orb=>orb.lane===lane&&orb.progress<0.42));
    if(!lanes.length) return false;
    this.coinOrbs.push({id:this.frame+Math.random(),lane:lanes[Math.floor(Math.random()*lanes.length)],progress:0.015,phase:Math.random()*Math.PI*2,collected:false});
    return true;
  }
  updateCoinOrbs(dt, playerBox) {
    const economy=this.config.economy||{}; this.coinSpawnTimer-=dt;
    if(this.coinSpawnTimer<=0){
      if(this.coinOrbs.length<(economy.maxOrbsOnRoad??2)&&Math.random()<(economy.orbSpawnChance??0.54)) this.spawnCoinOrb();
      this.coinSpawnTimer=this.randomOrbDelay();
    }
    const depth=economy.orbPickupHalfDepth??0.065;
    const width=(economy.orbPickupLaneDistance??0.17)+(this.vehicle?.coinMagnetRadius??0);
    for(const orb of this.coinOrbs){
      orb.progress+=dt*(0.34+this.speed/500);
      if(Math.abs(playerBox.x-orb.lane)<=width&&Math.abs(playerBox.z-orb.progress)<=depth){
        orb.collected=true; this.awardRunCoins(1,"orb"); if(this.hooks.onOrbCollect) this.hooks.onOrbCollect(orb);
      }
    }
    this.coinOrbs=this.coinOrbs.filter(orb=>!orb.collected&&orb.progress<1.08);
  }

  honk() {
    if (this.state !== "playing" || this.hornCooldown > 0) return false;

    const physics = this.config.physics || {};
    const playerDepth = this.getPlayerDepth();
    const reactionDepth = physics.hornReactionDepth ?? 0.26;
    const reactionLaneDistance = physics.hornReactionLaneDistance ?? 1.25;
    this.hornCooldown = (physics.hornCooldownSeconds ?? 0.65) * (this.vehicle?.hornCooldownMultiplier ?? 1);

    const nearbyCars = this.cars
      .filter(car => !car.honked && !car.swerve && !car.offRoad &&
        Math.abs(car.progress - playerDepth) <= reactionDepth &&
        Math.abs((car.x ?? car.lane) - this.playerX) <= reactionLaneDistance)
      .sort((a, b) => {
        const score = car =>
          Math.abs(car.progress - playerDepth) * 1.8 +
          Math.abs((car.x ?? car.lane) - this.playerX) * 0.45;
        return score(a) - score(b);
      });

    let reaction = null;
    const target = nearbyCars[0];
    if (target) {
      const currentX = target.x ?? target.lane;
      const playerEdge = this.playerX <= 0.42 ? 0 : this.playerX >= 1.58 ? 2 : null;
      const isOuterLaneEasterEgg = playerEdge !== null &&
        target.lane === playerEdge &&
        Math.abs(currentX - playerEdge) <= 0.55;

      let targetX;
      let duration;
      if (isOuterLaneEasterEgg) {
        const offRoadOffset = physics.hornOffRoadOffset ?? 0.82;
        targetX = playerEdge === 0 ? -offRoadOffset : 2 + offRoadOffset;
        duration = physics.hornOffRoadSwerveSeconds ?? 0.78;
      } else {
        const currentLane = Math.max(0, Math.min(2, Math.round(currentX)));
        const otherLanes = [0, 1, 2].filter(lane => lane !== currentLane);
        otherLanes.sort((a, b) =>
          Math.abs(b - this.playerX) - Math.abs(a - this.playerX)
        );
        targetX = otherLanes[0] ?? (currentLane === 0 ? 1 : 0);
        duration = physics.hornLaneSwerveSeconds ?? 0.5;
      }

      const direction = Math.sign(targetX - currentX) || (targetX < 1 ? -1 : 1);
      target.x = currentX;
      target.honked = true;
      target.swerve = {
        startX: currentX,
        targetX,
        age: 0,
        duration,
        direction,
        offRoad: isOuterLaneEasterEgg,
        rotation: 0
      };
      reaction = { offRoad: isOuterLaneEasterEgg };
    }

    if (this.hooks.onHorn) this.hooks.onHorn(reaction);
    return true;
  }

  setDebugHitboxes(enabled) {
    this.debugHitboxes = Boolean(enabled);
  }

  start(difficulty = "normal") {
    this.difficulty = this.config.difficulties[difficulty] ? difficulty : "normal";
    const settings = this.config.difficulties[this.difficulty];
    this.state = "playing";
    this.playerX = 1;
    this.targetLane = 1;
    this.steerInput = 0;
    this.steerVelocity = 0;
    this.playerLean = 0;
    this.playerCrash = null;
    this.collisionCar = null;
    this.cars = [];
    this.particles = [];
    this.spawnTimer = 0.6; this.elapsed = 0; this.score = 0; this.bonusScore = 0; this.hornCooldown = 0;
    this.scoreCoinsAwarded = 0; this.runCoinsEarned = 0; this.coinOrbs = []; this.coinSpawnTimer=this.randomOrbDelay();
    this.speed = settings.startSpeed;
    this.flash = 0;
    this.crashAge = 0;
    this.lastReportedScore = -1;
    this.ambientCars = [];
    this.emitState();
  }

  move(direction) {
    if (this.state !== "playing" || this.steeringMode !== "tap") return;
    this.targetLane = Math.max(0, Math.min(2, this.targetLane + Math.sign(direction)));
  }

  pause() {
    if (this.state === "playing") {
      this.steerInput = 0;
      this.state = "paused";
      this.emitState();
    }
  }

  resume() {
    if (this.state === "paused") {
      this.state = "playing";
      this.emitState();
    }
  }

  backToMenu() {
    this.state = "menu";
    this.cars = [];
    this.particles = [];
    this.coinOrbs = [];
    this.playerX = 1;
    this.targetLane = 1;
    this.steerInput = 0;
    this.playerCrash = null;
    this.collisionCar = null;
    this.emitState();
  }

  addTraffic(progress, ambient = false) {
    let lane = Math.floor(Math.random() * 3);
    if (!ambient && lane === this.lastLane && Math.random() < 0.68) {
      lane = (lane + 1 + Math.floor(Math.random() * 2)) % 3;
    }
    this.lastLane = lane;
    const car = {
      id: this.frame + Math.random(),
      lane,
      x: lane,
      progress,
      honked: false,
      swerve: null,
      offRoad: false,
      nearMissWindow: false,
      nearMissClearance: Infinity,
      nearMissAwarded: false,
      color: TRAFFIC_COLORS[Math.floor(Math.random() * TRAFFIC_COLORS.length)],
      variant: Math.floor(Math.random() * 3),
      phase: Math.random() * Math.PI * 2,
      hitbox: {
        halfWidth: this.config.physics?.trafficHitboxHalfWidth ?? 0.27,
        halfDepth: this.config.physics?.trafficHitboxHalfDepth ?? 0.045
      }
    };
    (ambient ? this.ambientCars : this.cars).push(car);
  }

  updateTrafficSwerve(car, dt) {
    if (!car.swerve) return;
    const swerve = car.swerve;
    swerve.age += dt;
    const progress = Math.min(1, swerve.age / swerve.duration);
    const eased = 1 - Math.pow(1 - progress, 3);
    car.x = swerve.startX + (swerve.targetX - swerve.startX) * eased;
    swerve.rotation = swerve.direction * Math.sin(progress * Math.PI) * 0.52;

    if (progress >= 1) {
      car.x = swerve.targetX;
      if (swerve.offRoad) car.offRoad = true;
      car.swerve = null;
    }
  }

  awardNearMiss(car, clearance) {
    if (car.nearMissAwarded || !Number.isFinite(clearance)) return;
    const physics = this.config.physics || {};
    const close = physics.nearMissCloseClearance ?? 0.08;
    const medium = physics.nearMissMediumClearance ?? 0.13;
    const configuredMaximum = physics.nearMissMaxClearance ?? 0.26;
    const playerHalfWidth = physics.playerHitboxHalfWidth ?? 0.32;
    const adjacentLaneClearance = Math.max(0, 1 - playerHalfWidth - car.hitbox.halfWidth);
    // A car centred in the neighbouring lane must never count as a near miss.
    const maximum = Math.min(configuredMaximum, adjacentLaneClearance * 0.8);
    let points = 0;

    if (clearance <= close) points = physics.nearMissClosePoints ?? 90;
    else if (clearance <= medium) points = physics.nearMissMediumPoints ?? 60;
    else if (clearance <= maximum) points = physics.nearMissOuterPoints ?? 30;

    car.nearMissAwarded = true;
    if (!points) return;
    this.bonusScore += points;
    this.score += points;
    if (this.hooks.onNearMiss) this.hooks.onNearMiss(points, clearance);
  }

  update(dt) {
    this.frame += 1;
    this.flash = Math.max(0, this.flash - dt * 2.8);
    this.hornCooldown = Math.max(0, this.hornCooldown - dt);

    if (this.state === "menu") {
      this.motion += dt * 0.17;
      this.ambientTimer += dt;
      if (this.ambientTimer > 0.7) {
        this.ambientTimer = 0;
        this.addTraffic(0.05 + Math.random() * 0.34, true);
      }
      for (const car of this.ambientCars) car.progress += dt * 0.19;
      this.ambientCars = this.ambientCars.filter(car => car.progress < 1.12);
      return;
    }

    if (this.state === "crashing") {
      this.updateCrash(dt);
      return;
    }
    if (this.state !== "playing") return;

    const settings = this.config.difficulties[this.difficulty];
    const physics = this.config.physics || {};
    const previousX = this.playerX;
    this.elapsed += dt;
    this.speed = settings.startSpeed + this.elapsed * settings.acceleration;
    this.motion += dt * (0.42 + this.speed / 330);
    this.score = Math.floor(this.elapsed * settings.scoreRate + this.elapsed * this.elapsed * 0.025) + this.bonusScore;

    if (this.steeringMode === "hold") {
      const targetVelocity = this.steerInput * (physics.holdSteerSpeed ?? 3.5) * (this.vehicle?.handlingMultiplier ?? 1);
      this.steerVelocity += (targetVelocity - this.steerVelocity) * Math.min(1, dt * (physics.steerAcceleration ?? 20));
      this.playerX += this.steerVelocity * dt;
      this.playerX = Math.max(physics.minPlayerX ?? -0.12, Math.min(physics.maxPlayerX ?? 2.12, this.playerX));
    } else {
      this.playerX += (this.targetLane - this.playerX) * Math.min(1, dt * settings.steerResponsiveness * (this.vehicle?.handlingMultiplier ?? 1));
      this.steerVelocity = dt > 0 ? (this.playerX - previousX) / dt : 0;
    }
    this.playerLean += ((-this.steerVelocity * 0.105) - this.playerLean) * Math.min(1, dt * 8);

    this.spawnTimer -= dt;
    const spawnEvery = Math.max(settings.minimumSpawnInterval, settings.spawnInterval - this.elapsed * settings.spawnAcceleration);
    if (this.spawnTimer <= 0) {
      this.addTraffic(0.01);
      this.spawnTimer = spawnEvery * (0.82 + Math.random() * 0.36);
    }

    const playerBox = {
      x: this.playerX, z: this.getPlayerDepth(),
      halfWidth: physics.playerHitboxHalfWidth ?? 0.32,
      halfDepth: physics.playerHitboxHalfDepth ?? 0.045
    };
    this.updateCoinOrbs(dt,playerBox);

    for (const car of this.cars) {
      this.updateTrafficSwerve(car, dt);
      if (car.offRoad) continue;

      car.progress += dt * (0.34 + this.speed / 500);
      const carX = car.x ?? car.lane;
      const combinedHalfWidth = playerBox.halfWidth + car.hitbox.halfWidth;
      const combinedHalfDepth = playerBox.halfDepth + car.hitbox.halfDepth;
      const horizontalClearance = Math.abs(playerBox.x - carX) - combinedHalfWidth;
      const depthDistance = Math.abs(playerBox.z - car.progress);
      const overlapsX = horizontalClearance < 0;
      const overlapsZ = depthDistance < combinedHalfDepth;

      if (!car.honked && overlapsX && overlapsZ) {
        this.beginCrash(car);
        return;
      }

      if (!car.honked) {
        if (overlapsZ) {
          car.nearMissWindow = true;
          if (horizontalClearance >= 0) {
            car.nearMissClearance = Math.min(car.nearMissClearance, horizontalClearance);
          }
        } else if (car.nearMissWindow && car.progress > playerBox.z) {
          this.awardNearMiss(car, car.nearMissClearance);
          car.nearMissWindow = false;
        }
      }
    }

    this.cars = this.cars.filter(car => car.progress < 1.14 && !car.offRoad);
    this.awardScoreCoins();
    if (this.score !== this.lastReportedScore) {
      this.lastReportedScore = this.score;
      if (this.hooks.onScore) this.hooks.onScore(this.score, this.speed);
    }
  }

  beginCrash(car) {
    if (this.state !== "playing") return;
    const side = (car.x ?? car.lane) >= this.playerX ? 1 : -1;
    this.state = "crashing";
    this.steerInput = 0;
    this.crashAge = 0;
    this.flash = 1;
    this.collisionCar = car;
    this.playerCrash = { side: -side, offsetLane: 0, rotation: 0, age: 0 };
    car.crash = { side, offsetLane: 0, rotation: 0, age: 0 };
    for (let i = 0; i < 16; i++) {
      this.particles.push({
        x: (this.playerX + (car.x ?? car.lane)) * 0.5,
        z: 0.84,
        vx: side * (0.35 + Math.random() * 1.8) * (Math.random() < 0.5 ? 1 : -0.35),
        vz: -0.18 + Math.random() * 0.36,
        life: 0.28 + Math.random() * 0.55,
        size: 1.5 + Math.random() * 3.5
      });
    }
    if (this.hooks.onCrash) this.hooks.onCrash();
    this.emitState();
  }

  updateCrash(dt) {
    this.crashAge += dt;
    this.motion += dt * 1.2;
    if (this.playerCrash) {
      this.playerCrash.age += dt;
      this.playerCrash.offsetLane += this.playerCrash.side * dt * 1.1;
      this.playerCrash.rotation += this.playerCrash.side * dt * 2.9;
    }
    if (this.collisionCar?.crash) {
      const crash = this.collisionCar.crash;
      crash.age += dt;
      crash.offsetLane += crash.side * dt * 2.5;
      crash.rotation += crash.side * dt * 4.0;
      this.collisionCar.progress += dt * 0.16;
    }
    for (const particle of this.particles) {
      particle.x += particle.vx * dt;
      particle.z += particle.vz * dt;
      particle.vz += dt * 0.08;
      particle.life -= dt;
    }
    this.particles = this.particles.filter(particle => particle.life > 0);
    if (this.crashAge >= (this.config.physics?.crashAnimationSeconds ?? 0.95)) this.finishRun();
  }

  finishRun() {
    this.awardScoreCoins();
    this.state = "gameover";
    const run = {
      difficulty: this.difficulty,
      score: this.score,
      coinsEarned: this.runCoinsEarned,
      durationSeconds: Math.round(this.elapsed * 10) / 10,
      averageSpeed: Math.round(this.speed),
      playedAt: new Date().toISOString()
    };
    if (this.hooks.onRunEnd) this.hooks.onRunEnd(run);
    this.emitState();
  }

  loop(now) {
    if (!this.running) return;
    const frameInterval = this.fpsLimit > 0 ? 1000 / this.fpsLimit : 0;
    if (frameInterval && this.lastTime && now - this.lastTime < frameInterval - 0.5) {
      requestAnimationFrame(this.loop);
      return;
    }
    const dt = this.lastTime ? Math.min((now - this.lastTime) / 1000, 0.08) : 0;
    this.lastTime = now;
    this.update(dt);
    this.fpsFrameCount += 1;
    if (!this.fpsSampleStart) this.fpsSampleStart = now;
    if (now - this.fpsSampleStart >= 500) {
      const measured = Math.round(this.fpsFrameCount * 1000 / (now - this.fpsSampleStart));
      if (this.hooks.onFPS) this.hooks.onFPS(measured, this.fpsLimit);
      this.fpsSampleStart = now;
      this.fpsFrameCount = 0;
    }
    const active = ["playing", "paused", "crashing", "gameover"].includes(this.state);
    this.renderer.render({
      cars: active ? this.cars : this.ambientCars,
      coinOrbs: active ? this.coinOrbs : [],
      playerVehicle: this.vehicle,
      playerX: this.playerX,
      playerLean: this.playerLean,
      playerCrash: this.playerCrash,
      motion: this.motion,
      time: now / 1000,
      biomeTime: active ? this.elapsed : this.motion * 5,
      flash: this.flash,
      particles: this.particles,
      debugHitboxes: this.debugHitboxes,
      showPlayer: active,
      playerDepth: this.getPlayerDepth(),
      playerHitboxHalfWidth: this.config.physics?.playerHitboxHalfWidth ?? 0.32,
      playerHitboxHalfDepth: this.config.physics?.playerHitboxHalfDepth ?? 0.045
    });
    requestAnimationFrame(this.loop);
  }
}