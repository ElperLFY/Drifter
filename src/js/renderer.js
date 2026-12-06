const ROAD_BIOMES = [
  {name:"CITY",scenery:"city",skyTop:"#9eb9ca",skyBottom:"#e6d9c4",ground:"#7c8b70",horizon:"#78858a",roadTop:"#555b60",roadBottom:"#3c4146",marking:"#f5f2e8",edge:"#e5e3d9",foliage:"#4f6951",foliageLight:"#82966a",trunk:"#695947",rock:"#879195",haze:"rgba(233,220,193,.20)"},
  {name:"FOREST",scenery:"pine",skyTop:"#8eb5bb",skyBottom:"#d6e0c8",ground:"#617d50",horizon:"#3e614b",roadTop:"#555b5d",roadBottom:"#343b3c",marking:"#f1efe4",edge:"#e7e6dc",foliage:"#315b3c",foliageLight:"#648954",trunk:"#594b38",rock:"#728477",haze:"rgba(207,226,194,.20)"},
  {name:"DESERT",scenery:"cactus",skyTop:"#8ec1d2",skyBottom:"#f2c58d",ground:"#c6a16c",horizon:"#b68158",roadTop:"#626165",roadBottom:"#414044",marking:"#fff0c8",edge:"#f6e1ba",foliage:"#4d784b",foliageLight:"#91a05d",trunk:"#76583d",rock:"#b98357",haze:"rgba(255,220,167,.24)"},
  {name:"ALPINE",scenery:"pine",skyTop:"#8daec5",skyBottom:"#e0e9ed",ground:"#b9c9cd",horizon:"#718b9b",roadTop:"#59636a",roadBottom:"#3e474d",marking:"#ffffff",edge:"#f1f5f4",foliage:"#3f665e",foliageLight:"#8ba9a4",trunk:"#655e51",rock:"#879ca5",haze:"rgba(235,245,248,.30)"},
  {name:"COAST",scenery:"palm",skyTop:"#65b8d0",skyBottom:"#d9e8d9",ground:"#8fb69b",horizon:"#5b9e9a",roadTop:"#565e61",roadBottom:"#394246",marking:"#fff8e9",edge:"#eff3e8",foliage:"#347a5c",foliageLight:"#80ad72",trunk:"#846344",rock:"#a1ae9b",haze:"rgba(211,238,222,.22)"}
];

export class RoadRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.resize();
    window.addEventListener("resize", () => this.resize());
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = Math.max(1, rect.width);
    this.height = Math.max(1, rect.height);
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  roadAt(t) {
    const yTop = this.height * 0.19;
    const center = this.width * 0.5;
    const topHalf = this.width * 0.112;
    const bottomHalf = this.width * (this.width < 700 ? 0.49 : 0.42);
    const depth = Math.max(0, Math.min(1.15, t));
    return {
      y: yTop + (this.height - yTop) * depth,
      left: center - (topHalf + (bottomHalf - topHalf) * depth),
      right: center + (topHalf + (bottomHalf - topHalf) * depth)
    };
  }

  roadXAtFraction(fraction, t) {
    const road = this.roadAt(t);
    return road.left + (road.right - road.left) * fraction;
  }

  laneX(lane, t) {
    // All cars and lane markings use this exact projected centre.
    return this.roadXAtFraction((lane + 0.5) / 3, t);
  }

  laneWidthAt(t) {
    const road = this.roadAt(t);
    return (road.right - road.left) / 3;
  }

  render(scene) {
    const ctx = this.ctx, w = this.width, h = this.height;
    const motion = scene.motion || 0, time = scene.time || 0;
    const biome = this.getBiome(scene.biomeTime ?? 0);
    ctx.clearRect(0, 0, w, h);
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.68);
    sky.addColorStop(0, biome.skyTop);
    sky.addColorStop(1, biome.skyBottom);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    this.drawBiomeGround(ctx, biome);
    this.drawSkyline(ctx, motion, time, biome);
    this.drawRoad(ctx, motion, biome);
    this.drawScenery(ctx, motion, biome);

    const cars = [...(scene.cars || [])].sort((a, b) => a.progress - b.progress);
    for (const car of cars) {
      const crash = car.crash;
      const progress = car.progress;
      const lane = (car.x ?? car.lane) + (crash?.offsetLane || 0);
      const x = this.laneX(lane, progress);
      const y = this.roadAt(progress).y;
      const bodyWidth = 88 + (car.variant % 3) * 3;
      const scale = this.carScale(progress, bodyWidth, 0.76);
      const alpha = crash ? Math.max(0, 1 - crash.age * 0.9) : 1;
      const rotation = crash ? crash.rotation : (car.swerve?.rotation ?? Math.sin(time * 1.6 + car.phase) * 0.014);
      this.drawCar(ctx, x, y, scale, car.color, {
        time, phase: car.phase, rotation, alpha, variant: car.variant, crash: Boolean(crash)
      });
      if (scene.debugHitboxes && !crash) this.drawHitbox(ctx, car.x ?? car.lane, progress, car.hitbox.halfWidth, car.hitbox.halfDepth, "#baff35");
    }

    for (const orb of (scene.coinOrbs || [])) {
      const x=this.laneX(orb.lane,orb.progress), roadY=this.roadAt(orb.progress).y;
      const radius=3.5+orb.progress*12;
      this.drawCoinOrb(ctx,x,roadY-radius*1.05,radius,time,orb.phase);
    }
    const playerDepth = scene.playerDepth ?? (w < 700 ? 0.70 : 0.78);
    const playerCrash = scene.playerCrash;
    const playerLane = scene.playerX + (playerCrash?.offsetLane || 0);
    const playerX = this.laneX(playerLane, playerDepth);
    const playerY = this.roadAt(playerDepth).y;
    if (scene.playerLean && !playerCrash) this.drawSkid(ctx, playerX, playerY, scene.playerLean, time);
    if (["playing", "paused", "crashing", "gameover"].includes(scene.state || "")) {
      // Player rendering is driven by the caller's visible-car flag below.
    }
    if (scene.showPlayer !== false) {
      const playerScale = this.carScale(playerDepth, 100, 0.76);
      const vehicle = scene.playerVehicle || {};
      this.drawCar(ctx, playerX, playerY, playerScale, vehicle.paint || "#baff35", {
        time, phase: 0.4, rotation: playerCrash ? playerCrash.rotation : (scene.playerLean || 0),
        alpha: 1, player: true, playerAccent: vehicle.accent || "#efffcf", crash: Boolean(playerCrash)
      });
    }
    for (const particle of (scene.particles || [])) {
      const x = this.laneX(particle.x, particle.z);
      const y = this.roadAt(particle.z).y;
      const alpha = Math.max(0, Math.min(1, particle.life / 0.7));
      ctx.fillStyle = "rgba(214,255,130," + alpha + ")";
      ctx.beginPath();
      ctx.arc(x, y, particle.size * (0.4 + particle.life), 0, Math.PI * 2);
      ctx.fill();
    }
    if (scene.debugHitboxes) {
      this.drawHitbox(ctx, playerLane, playerDepth, scene.playerHitboxHalfWidth, scene.playerHitboxHalfDepth, "#ffffff");
    }
    if (scene.flash > 0) {
      ctx.fillStyle = "rgba(186,255,53," + (scene.flash * 0.13) + ")";
      ctx.fillRect(0, 0, w, h);
    }
  }

  drawCoinOrb(ctx,x,y,radius,time,phase=0) {
    const pulse=0.88+Math.sin(time*5+phase)*0.12;
    ctx.save(); ctx.translate(x,y); ctx.scale(pulse,1/pulse);
    ctx.shadowColor="#ffd45b"; ctx.shadowBlur=radius*1.9; ctx.fillStyle="rgba(255,195,57,.23)";
    ctx.beginPath(); ctx.arc(0,0,radius*1.55,0,Math.PI*2); ctx.fill();
    ctx.shadowBlur=radius*0.65;
    const gold=ctx.createLinearGradient(-radius,-radius,radius,radius);
    gold.addColorStop(0,"#fff3a6"); gold.addColorStop(0.42,"#ffd34d"); gold.addColorStop(1,"#d98918");
    ctx.fillStyle=gold; ctx.beginPath(); ctx.arc(0,0,radius,0,Math.PI*2); ctx.fill(); ctx.shadowBlur=0;
    ctx.strokeStyle="rgba(255,255,225,.9)"; ctx.lineWidth=Math.max(1,radius*0.12);
    ctx.beginPath(); ctx.arc(0,0,radius*0.72,0,Math.PI*2); ctx.stroke();
    ctx.fillStyle="#fff8d5"; ctx.beginPath(); ctx.arc(-radius*0.27,-radius*0.28,radius*0.18,0,Math.PI*2); ctx.fill(); ctx.restore();
  }

  getBiome(time = 0) {
    const cycleSeconds = 36;
    const elapsed = Math.max(0, time);
    const index = Math.floor(elapsed / cycleSeconds) % ROAD_BIOMES.length;
    const nextIndex = (index + 1) % ROAD_BIOMES.length;
    const localTime = elapsed % cycleSeconds;
    const blendStart = 30;
    const rawBlend = Math.max(0, Math.min(1, (localTime - blendStart) / (cycleSeconds - blendStart)));
    const blend = rawBlend * rawBlend * (3 - 2 * rawBlend);
    const current = ROAD_BIOMES[index], next = ROAD_BIOMES[nextIndex];
    const mixed = { ...current, scenery: blend < 0.5 ? current.scenery : next.scenery };
    const colorKeys = ["skyTop","skyBottom","ground","horizon","roadTop","roadBottom","marking","edge","foliage","foliageLight","trunk","rock"];
    for (const key of colorKeys) mixed[key] = this.mixColor(current[key], next[key], blend);
    mixed.haze = blend < 0.5 ? current.haze : next.haze;
    mixed.name = blend < 0.5 ? current.name : next.name;
    return mixed;
  }

  mixColor(first, second, amount) {
    const a = first.match(/[a-f0-9]{2}/gi).map(value => parseInt(value, 16));
    const b = second.match(/[a-f0-9]{2}/gi).map(value => parseInt(value, 16));
    const channels = a.map((value, index) => Math.round(value + (b[index] - value) * amount));
    return "#" + channels.map(value => value.toString(16).padStart(2, "0")).join("");
  }

  drawBiomeGround(ctx, biome) {
    const horizon = this.height * 0.2;
    const ground = ctx.createLinearGradient(0, horizon, 0, this.height);
    ground.addColorStop(0, biome.ground);
    ground.addColorStop(1, this.mixColor(biome.ground, "#31383a", 0.18));
    ctx.fillStyle = ground;
    ctx.fillRect(0, horizon, this.width, this.height - horizon);
  }

  drawSkyline(ctx, motion, time, biome) {
    const w = this.width, h = this.height, horizon = h * 0.2;
    if (biome.scenery === "city") {
      let x = -24, index = 0;
      while (x < w + 35) {
        const width = 25 + ((index * 17 + 41) % 29);
        const height = 28 + ((index * 31 + 17) % 72);
        ctx.fillStyle = index % 2 ? "#65747b" : "#718087";
        ctx.fillRect(x, horizon - height, width, height + 5);
        if (width > 39) {
          ctx.fillStyle = "rgba(255,233,174,.42)";
          for (let wy = horizon - height + 10; wy < horizon - 7; wy += 13) {
            ctx.fillRect(x + 7, wy, 3, 4);
            ctx.fillRect(x + 17, wy, 3, 4);
          }
        }
        x += width + 5;
        index += 1;
      }
    } else {
      ctx.fillStyle = biome.horizon;
      ctx.beginPath();
      ctx.moveTo(0, horizon + 8);
      for (let x = 0; x <= w + 50; x += 50) {
        const wave = Math.sin(x * 0.013 + time * 0.035) * 12 + Math.cos(x * 0.027) * 7;
        const peak = biome.scenery === "cactus" ? 22 : biome.scenery === "pine" ? 58 : 34;
        ctx.lineTo(x, horizon - peak - wave);
        ctx.lineTo(x + 25, horizon - 8 + wave * 0.25);
      }
      ctx.lineTo(w, horizon + 25); ctx.lineTo(0, horizon + 25); ctx.closePath(); ctx.fill();
      if (biome.name === "ALPINE") {
        ctx.fillStyle = "rgba(245,250,250,.72)";
        for (let x = 15; x < w; x += 110) {
          const peakY = horizon - 55 - Math.sin(x * 0.013 + time * 0.035) * 12;
          ctx.beginPath(); ctx.moveTo(x, peakY); ctx.lineTo(x + 12, peakY + 25); ctx.lineTo(x - 9, peakY + 25); ctx.closePath(); ctx.fill();
        }
      }
    }
    const haze = ctx.createLinearGradient(0, horizon - 45, 0, horizon + 72);
    haze.addColorStop(0, "rgba(255,255,255,0)");
    haze.addColorStop(1, biome.haze);
    ctx.fillStyle = haze; ctx.fillRect(0, horizon - 55, w, 130);
    ctx.fillStyle = "rgba(255,255,255,.18)";
    ctx.fillRect(0, horizon + Math.sin(time * 0.4 + motion) * 1.5, w, 1);
  }

  drawRoad(ctx, motion, biome) {
    const h = this.height, top = this.roadAt(0), bottom = this.roadAt(1.12);
    ctx.beginPath();
    ctx.moveTo(top.left, top.y);
    ctx.lineTo(top.right, top.y);
    ctx.lineTo(bottom.right, bottom.y);
    ctx.lineTo(bottom.left, bottom.y);
    ctx.closePath();
    const asphalt = ctx.createLinearGradient(0, top.y, 0, h);
    asphalt.addColorStop(0, biome.roadTop);
    asphalt.addColorStop(1, biome.roadBottom);
    ctx.fillStyle = asphalt;
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(top.left, top.y);
    ctx.lineTo(top.right, top.y);
    ctx.lineTo(bottom.right, bottom.y);
    ctx.lineTo(bottom.left, bottom.y);
    ctx.closePath();
    ctx.clip();

    const roadLight = ctx.createLinearGradient(this.width * 0.5, 0, this.width * 0.5, h);
    roadLight.addColorStop(0, "rgba(255,255,255,.015)");
    roadLight.addColorStop(1, "rgba(0,0,0,.07)");
    ctx.fillStyle = roadLight;
    ctx.fillRect(0, top.y, this.width, h - top.y);

    for (let boundary = 1; boundary <= 2; boundary++) {
      for (let i = 0; i < 15; i++) {
        const t0 = ((i / 15 + (motion % 1)) % 1) * 1.04;
        const t1 = Math.min(1.14, t0 + 0.026 + t0 * 0.015);
        const a = this.roadAt(t0), b = this.roadAt(t1);
        const xa = this.roadXAtFraction(boundary / 3, t0);
        const xb = this.roadXAtFraction(boundary / 3, t1);
        const thickness = 1.1 + t0 * 3.2;
        ctx.fillStyle = biome.marking;
        ctx.beginPath();
        ctx.moveTo(xa - thickness / 2, a.y);
        ctx.lineTo(xa + thickness / 2, a.y);
        ctx.lineTo(xb + thickness, b.y);
        ctx.lineTo(xb - thickness, b.y);
        ctx.closePath();
        ctx.fill();
      }
    }
    for (let i = 0; i < 13; i++) {
      const t = ((i / 13 + (motion * 0.8 % 1)) % 1) * 1.08;
      const r = this.roadAt(t);
      ctx.fillStyle = "rgba(0,0,0," + (0.035 + t * 0.045) + ")";
      ctx.fillRect(r.left, r.y, r.right - r.left, Math.max(1, t * 2));
    }
    ctx.restore();

    ctx.lineWidth = 2.2;
    ctx.strokeStyle = biome.edge;
    ctx.beginPath();
    ctx.moveTo(top.left, top.y);
    ctx.lineTo(bottom.left, bottom.y);
    ctx.moveTo(top.right, top.y);
    ctx.lineTo(bottom.right, bottom.y);
    ctx.stroke();
    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(247,251,242,.32)";
    ctx.beginPath();
    ctx.moveTo(top.left + 4, top.y);
    ctx.lineTo(bottom.left + 7, bottom.y);
    ctx.moveTo(top.right - 4, top.y);
    ctx.lineTo(bottom.right - 7, bottom.y);
    ctx.stroke();
  }

  drawScenery(ctx, motion, biome) {
    for (let side = 0; side < 2; side++) {
      for (let i = 0; i < 8; i++) {
        const t = ((i / 8 + (motion * 0.44 % 1)) % 1) * 1.06;
        const road = this.roadAt(t), scale = 0.20 + t * 0.95;
        const x = side === 0 ? road.left - 43 * scale : road.right + 43 * scale;
        const y = road.y;
        ctx.save();
        if (biome.scenery === "city") {
          const postH=37*scale; ctx.strokeStyle="#59636a"; ctx.lineWidth=2.4*scale;
          ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(x,y-postH); ctx.lineTo(x+(side===0?13:-13)*scale,y-postH); ctx.stroke();
          ctx.fillStyle="#f5e5b7"; ctx.shadowColor="#fff1bd"; ctx.shadowBlur=7*scale;
          ctx.beginPath(); ctx.ellipse(x+(side===0?13:-13)*scale,y-postH,4.5*scale,2.8*scale,0,0,Math.PI*2); ctx.fill();
        } else if (biome.scenery === "cactus") {
          const cactusH=35*scale; ctx.strokeStyle="#557b4d"; ctx.lineWidth=5*scale; ctx.lineCap="round";
          ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(x,y-cactusH);
          ctx.moveTo(x,y-cactusH*.56); ctx.lineTo(x-8*scale,y-cactusH*.56); ctx.lineTo(x-8*scale,y-cactusH*.78);
          ctx.moveTo(x,y-cactusH*.38); ctx.lineTo(x+9*scale,y-cactusH*.38); ctx.lineTo(x+9*scale,y-cactusH*.61); ctx.stroke();
        } else if (biome.scenery === "palm") {
          ctx.strokeStyle=biome.trunk; ctx.lineWidth=4*scale; ctx.beginPath();
          ctx.moveTo(x,y); ctx.quadraticCurveTo(x+(side===0?5:-5)*scale,y-22*scale,x,y-40*scale); ctx.stroke();
          ctx.strokeStyle=biome.foliage; ctx.lineWidth=3.5*scale;
          for(let leaf=0;leaf<6;leaf++){
            const angle=Math.PI*2*leaf/6; ctx.beginPath(); ctx.moveTo(x,y-40*scale);
            ctx.quadraticCurveTo(x+Math.cos(angle)*13*scale,y-40*scale+Math.sin(angle)*12*scale,
              x+Math.cos(angle)*24*scale,y-40*scale+Math.sin(angle)*20*scale); ctx.stroke();
          }
        } else {
          const trunkH=(biome.name==="ALPINE"?36:27)*scale;
          ctx.fillStyle=biome.trunk; ctx.fillRect(x-2*scale,y-trunkH*.25,4*scale,trunkH*.8);
          ctx.fillStyle=i%2?biome.foliage:biome.foliageLight;
          if(biome.name==="ALPINE"){
            for(let tier=0;tier<3;tier++){
              const tierY=y-trunkH+tier*9*scale; ctx.beginPath();
              ctx.moveTo(x,tierY-17*scale); ctx.lineTo(x-(13-tier*2)*scale,tierY+7*scale);
              ctx.lineTo(x+(13-tier*2)*scale,tierY+7*scale); ctx.closePath(); ctx.fill();
            }
          } else {
            const crown=14*scale; ctx.beginPath();
            ctx.arc(x,y-trunkH,crown,0,Math.PI*2);
            ctx.arc(x-crown*.62,y-trunkH+3*scale,crown*.68,0,Math.PI*2);
            ctx.arc(x+crown*.62,y-trunkH+3*scale,crown*.68,0,Math.PI*2); ctx.fill();
          }
        }
        ctx.restore();
      }
    }
  }

  carScale(progress, bodyWidth = 90, laneWidthRatio = 0.76) {
    // Size each vehicle against its local perspective lane, not the viewport.
    // This keeps lane occupancy consistent on phones, tablets and desktops.
    const laneWidth = this.laneWidthAt(progress);
    return Math.max(0.18, Math.min(1.65, (laneWidth * laneWidthRatio) / bodyWidth));
  }

  drawCar(ctx, x, y, scale, color, options = {}) {
    const phase = options.phase || 0;
    const bob = options.crash ? 0 : Math.sin((options.time || 0) * 6 + phase) * 1.15 * scale;
    const alpha = options.alpha ?? 1;
    const tilt = options.rotation || 0;
    const bodyWidth = options.player ? 100 : 88 + ((options.variant || 0) % 3) * 3;
    const bodyHeight = options.player ? 139 : 124;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y + bob);
    ctx.rotate(tilt);
    const sx = bodyWidth / 90, sy = bodyHeight / 126;
    ctx.scale(sx * scale, sy * scale);
    // Anchor at the true horizontal centre and lowest body point.
    ctx.translate(-45, -122);

    // Soft road shadow.
    ctx.fillStyle = "rgba(0,0,0,.62)";
    ctx.beginPath();
    ctx.ellipse(45, 114, 48, 14, 0, 0, Math.PI * 2);
    ctx.fill();

    // Four compact tyres: a separate front pair and rear pair.
    // Each wheel stays small relative to the 90 x 122 body silhouette.
    const wheels = [
      { x: 4, y: 25 }, { x: 74, y: 25 },
      { x: 4, y: 78 }, { x: 74, y: 78 }
    ];
    for (const wheel of wheels) {
      ctx.fillStyle = "#020302";
      ctx.beginPath();
      ctx.roundRect(wheel.x, wheel.y, 12, 21, 4);
      ctx.fill();
      ctx.fillStyle = "#687166";
      ctx.fillRect(wheel.x + 4, wheel.y + 6, 4, 9);
      ctx.fillStyle = "rgba(255,255,255,.16)";
      ctx.fillRect(wheel.x + 2, wheel.y + 4, 1, 12);
    }

    // Sculpted body.
    const body = ctx.createLinearGradient(0, 8, 90, 118);
    body.addColorStop(0, options.player ? (options.playerAccent || "#e5ffc0") : "#f4f6ef");
    body.addColorStop(0.22, color);
    body.addColorStop(0.72, color);
    body.addColorStop(1, options.player ? color : "#657166");
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(20, 7);
    ctx.quadraticCurveTo(25, 1, 35, 1);
    ctx.lineTo(55, 1);
    ctx.quadraticCurveTo(66, 2, 70, 10);
    ctx.lineTo(84, 91);
    ctx.quadraticCurveTo(89, 107, 76, 115);
    ctx.quadraticCurveTo(45, 122, 14, 115);
    ctx.quadraticCurveTo(1, 107, 6, 91);
    ctx.closePath();
    ctx.fill();

    // Rear window, roof glass and reflections.
    const glass = ctx.createLinearGradient(0, 16, 0, 60);
    glass.addColorStop(0, "#273329");
    glass.addColorStop(1, "#090e0a");
    ctx.fillStyle = glass;
    ctx.beginPath();
    ctx.moveTo(23, 16);
    ctx.quadraticCurveTo(27, 10, 36, 10);
    ctx.lineTo(54, 10);
    ctx.quadraticCurveTo(63, 11, 67, 18);
    ctx.lineTo(73, 52);
    ctx.quadraticCurveTo(45, 60, 17, 52);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(245,250,242,.42)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(24, 17);
    ctx.quadraticCurveTo(44, 13, 64, 17);
    ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,.13)";
    ctx.beginPath();
    ctx.moveTo(28, 17);
    ctx.lineTo(36, 15);
    ctx.lineTo(29, 47);
    ctx.lineTo(23, 47);
    ctx.closePath();
    ctx.fill();

    if(options.player){ctx.strokeStyle=options.playerAccent||"#efffcf";ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(45,59);ctx.lineTo(45,99);ctx.stroke();}

    // Rear spoiler and central trim.
    ctx.fillStyle = "#101710";
    ctx.beginPath();
    ctx.roundRect(13, 60, 64, 7, 3);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.18)";
    ctx.fillRect(19, 70, 52, 2);

    // Headlights sit on the nose, inside the front corners (not out by the mirrors).
    ctx.shadowColor = "#fff1c2";
    ctx.shadowBlur = 6;
    ctx.fillStyle = "#fff6d8";
    ctx.beginPath();
    ctx.roundRect(22, 3, 14, 4, 2);
    ctx.roundRect(54, 3, 14, 4, 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Red rear lamps face the player as traffic moves up the road.
    ctx.shadowColor = "#ff3b32";
    ctx.shadowBlur = options.crash ? 14 : 6;
    ctx.fillStyle = "#f0443d";
    ctx.beginPath();
    ctx.roundRect(9, 87, 17, 7, 3);
    ctx.roundRect(64, 87, 17, 7, 3);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#182018";
    ctx.fillRect(29, 88, 32, 4);

    // Rear bumper and diffuser.
    ctx.fillStyle = "#111811";
    ctx.beginPath();
    ctx.roundRect(11, 101, 68, 11, 4);
    ctx.fill();
    ctx.fillStyle = options.player ? (options.playerAccent || "#baff35") : "#7f2826";
    ctx.beginPath();
    ctx.roundRect(34, 103, 22, 3, 1.5);
    ctx.fill();

    // Metallic fender glints.
    ctx.strokeStyle = "rgba(255,255,255,.34)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(12, 78);
    ctx.quadraticCurveTo(10, 92, 15, 98);
    ctx.moveTo(78, 78);
    ctx.quadraticCurveTo(80, 92, 75, 98);
    ctx.stroke();

    if (options.player) {
      ctx.fillStyle = "rgba(186,255,53,.8)";
      ctx.beginPath();
      ctx.roundRect(42, 69, 6, 12, 3);
      ctx.fill();
    }
    ctx.restore();
  }

  drawSkid(ctx, x, y, lean, time) {
    const strength = Math.min(1, Math.abs(lean) * 4);
    if (strength < 0.035) return;
    const side = lean > 0 ? -1 : 1;
    ctx.save();
    ctx.globalAlpha = strength * 0.48;
    ctx.strokeStyle = "#baff35";
    ctx.lineWidth = 2 + strength * 2;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x + side * 33, y - 25);
    ctx.quadraticCurveTo(x + side * (44 + Math.sin(time * 20) * 4), y - 5, x + side * 51, y + 22);
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,.7)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + side * 24, y - 22);
    ctx.quadraticCurveTo(x + side * 33, y - 1, x + side * 38, y + 16);
    ctx.stroke();
    ctx.restore();
  }

  drawHitbox(ctx, lane, progress, halfWidth, halfDepth, color) {
    const road = this.roadAt(progress);
    const centerX = this.laneX(lane, progress);
    const laneWidth = (road.right - road.left) / 3;
    const top = this.roadAt(Math.max(0, progress - halfDepth)).y;
    const bottom = this.roadAt(Math.min(1.15, progress + halfDepth)).y;
    const halfW = laneWidth * halfWidth;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 3]);
    ctx.beginPath();
    ctx.roundRect(centerX - halfW, top, halfW * 2, Math.max(4, bottom - top), 5);
    ctx.stroke();
    ctx.restore();
  }
}