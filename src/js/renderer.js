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
    const yTop = this.height * .19, center = this.width * .5;
    const topHalf = this.width * .105, bottomHalf = this.width * (this.width < 700 ? .48 : .40);
    const depth = Math.max(0, Math.min(1.15, t));
    return { y: yTop + (this.height - yTop) * depth, left: center - (topHalf + (bottomHalf - topHalf) * depth), right: center + (topHalf + (bottomHalf - topHalf) * depth) };
  }
  laneX(lane, t) {
    const road = this.roadAt(t);
    return road.left + (road.right - road.left) * ((lane + .5) / 3);
  }
  render(scene) {
    const ctx = this.ctx, w = this.width, h = this.height, motion = scene.motion || 0;
    ctx.clearRect(0, 0, w, h);
    const sky = ctx.createLinearGradient(0, 0, 0, h * .55);
    sky.addColorStop(0, "#142432"); sky.addColorStop(.55, "#32434a"); sky.addColorStop(1, "#7b7767");
    ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
    this.drawSkyline(ctx, motion); this.drawRoad(ctx, motion); this.drawScenery(ctx, motion);
    const cars = [...(scene.cars || [])].sort((a, b) => a.progress - b.progress);
    for (const car of cars) this.drawCar(ctx, this.laneX(car.lane, car.progress), this.roadAt(car.progress).y, this.carScale(car.progress), car.color, false, car.variant || 0);
    if (scene.showPlayer) this.drawCar(ctx, this.laneX(scene.playerLane ?? 1, .82), this.roadAt(.82).y + 3, .92, "#c8ff4d", true, 0);
    if (scene.flash > 0) { ctx.fillStyle = "rgba(255,70,55," + (scene.flash * .17) + ")"; ctx.fillRect(0, 0, w, h); }
  }
  drawSkyline(ctx, motion) {
    const w = this.width, h = this.height, horizon = h * .2;
    ctx.fillStyle = "#182630";
    let x = -20;
    while (x < w + 35) {
      const index = Math.floor((x + motion * 24) / 65), width = 25 + ((index * 17 + 41) % 29), height = 28 + ((index * 31 + 17) % 72);
      ctx.fillRect(x, horizon - height, width, height + 5);
      if (width > 39) {
        ctx.fillStyle = "rgba(200,255,77,.12)";
        for (let wy = horizon - height + 10; wy < horizon - 7; wy += 13) { ctx.fillRect(x + 7, wy, 3, 4); ctx.fillRect(x + 17, wy, 3, 4); }
        ctx.fillStyle = "#182630";
      }
      x += width + 5;
    }
    const haze = ctx.createLinearGradient(0, horizon - 50, 0, horizon + 65);
    haze.addColorStop(0, "rgba(22,34,41,0)"); haze.addColorStop(1, "rgba(180,164,128,.2)");
    ctx.fillStyle = haze; ctx.fillRect(0, horizon - 55, w, 130);
  }
  drawRoad(ctx, motion) {
    const h = this.height, top = this.roadAt(0), bottom = this.roadAt(1.12);
    ctx.beginPath(); ctx.moveTo(top.left, top.y); ctx.lineTo(top.right, top.y); ctx.lineTo(bottom.right, bottom.y); ctx.lineTo(bottom.left, bottom.y); ctx.closePath();
    const asphalt = ctx.createLinearGradient(0, top.y, 0, h);
    asphalt.addColorStop(0, "#343a3c"); asphalt.addColorStop(1, "#202629"); ctx.fillStyle = asphalt; ctx.fill();
    ctx.save(); ctx.beginPath(); ctx.moveTo(top.left, top.y); ctx.lineTo(top.right, top.y); ctx.lineTo(bottom.right, bottom.y); ctx.lineTo(bottom.left, bottom.y); ctx.closePath(); ctx.clip();
    const glow = ctx.createLinearGradient(this.width * .5, 0, this.width * .5, h);
    glow.addColorStop(0, "rgba(255,255,255,.01)"); glow.addColorStop(1, "rgba(255,255,255,.035)"); ctx.fillStyle = glow; ctx.fillRect(0, top.y, this.width, h - top.y);
    for (let boundary = 1; boundary <= 2; boundary++) {
      for (let i = 0; i < 15; i++) {
        const t0 = ((i / 15 + (motion % 1)) % 1) * 1.04, t1 = Math.min(1.14, t0 + .026 + t0 * .015), a = this.roadAt(t0), b = this.roadAt(t1);
        const xa = a.left + (a.right - a.left) * boundary / 3, xb = b.left + (b.right - b.left) * boundary / 3, thickness = 1 + t0 * 3.2;
        ctx.fillStyle = "rgba(236,239,222," + (.32 + t0 * .22) + ")";
        ctx.beginPath(); ctx.moveTo(xa - thickness / 2, a.y); ctx.lineTo(xa + thickness / 2, a.y); ctx.lineTo(xb + thickness, b.y); ctx.lineTo(xb - thickness, b.y); ctx.closePath(); ctx.fill();
      }
    }
    for (let i = 0; i < 13; i++) {
      const t = ((i / 13 + (motion * .8 % 1)) % 1) * 1.08, r = this.roadAt(t);
      ctx.fillStyle = "rgba(8,12,14," + (.03 + t * .035) + ")"; ctx.fillRect(r.left, r.y, r.right - r.left, Math.max(1, t * 2));
    }
    ctx.restore();
    ctx.strokeStyle = "#d6d2b2"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(top.left, top.y); ctx.lineTo(bottom.left, bottom.y); ctx.moveTo(top.right, top.y); ctx.lineTo(bottom.right, bottom.y); ctx.stroke();
  }
  drawScenery(ctx, motion) {
    for (let side = 0; side < 2; side++) for (let i = 0; i < 7; i++) {
      const t = ((i / 7 + (motion * .44 % 1)) % 1) * 1.06, road = this.roadAt(t), scale = .18 + t * .92;
      const x = side === 0 ? road.left - 43 * scale : road.right + 43 * scale, y = road.y, trunkH = 24 * scale, crown = 13 * scale;
      ctx.fillStyle = "rgba(9,20,20,.55)"; ctx.fillRect(x - 2 * scale, y - trunkH, 4 * scale, trunkH);
      ctx.fillStyle = i % 2 ? "#243b38" : "#304b42"; ctx.beginPath(); ctx.arc(x, y - trunkH - crown * .35, crown, 0, Math.PI * 2); ctx.fill();
    }
  }
  carScale(progress) { return .23 + Math.max(0, Math.min(1, progress)) * .88; }
  drawCar(ctx, x, y, scale, color, isPlayer, variant) {
    const width = (isPlayer ? 63 : 57 + (variant % 3) * 4) * scale, height = (isPlayer ? 100 : 87) * scale;
    ctx.save(); ctx.translate(x - width / 2, y - height * .83); ctx.scale(width / 60, height / 88);
    ctx.fillStyle = "rgba(0,0,0,.32)"; ctx.beginPath(); ctx.ellipse(31, 78, 35, 10, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#111719"; ctx.fillRect(3, 25, 7, 42); ctx.fillRect(50, 25, 7, 42);
    ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(12, 14); ctx.quadraticCurveTo(13, 5, 21, 4); ctx.lineTo(39, 4); ctx.quadraticCurveTo(48, 5, 49, 14); ctx.lineTo(57, 57); ctx.quadraticCurveTo(58, 68, 51, 72); ctx.lineTo(9, 72); ctx.quadraticCurveTo(2, 68, 3, 57); ctx.closePath(); ctx.fill();
    ctx.fillStyle = isPlayer ? "#35464b" : "#273640"; ctx.beginPath(); ctx.moveTo(18, 12); ctx.lineTo(42, 12); ctx.lineTo(48, 33); ctx.lineTo(12, 33); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "rgba(191,220,224,.22)"; ctx.beginPath(); ctx.moveTo(20, 14); ctx.lineTo(29, 14); ctx.lineTo(29, 31); ctx.lineTo(16, 31); ctx.closePath(); ctx.fill();
    ctx.fillStyle = isPlayer ? "#efffbf" : "#d9d4bd"; ctx.fillRect(8, 8, 7, 3); ctx.fillRect(45, 8, 7, 3);
    ctx.fillStyle = "#ff554b"; ctx.fillRect(8, 65, 8, 4); ctx.fillRect(44, 65, 8, 4);
    ctx.fillStyle = "rgba(0,0,0,.23)"; ctx.fillRect(14, 38, 32, 3);
    if (isPlayer) { ctx.fillStyle = "rgba(200,255,77,.65)"; ctx.fillRect(27, 49, 6, 9); ctx.fillStyle = "#f4ffd8"; ctx.fillRect(27, 4, 6, 2); }
    ctx.restore();
  }
}