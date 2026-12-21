// Neon City Drive — a mini GTA-style open-city driving game.
// Vanilla JS + Canvas, no build step. Drive, deliver, drift, outrun police.
(function () {
  "use strict";
  var C = window.City, A = window.GameAudio;
  var canvas = document.getElementById("game"), ctx = canvas.getContext("2d");
  var mini = document.getElementById("minimap"), mctx = mini.getContext("2d");
  var $ = function (id) { return document.getElementById(id); };

  var W = 0, H = 0;
  function resize() { W = canvas.width = innerWidth; H = canvas.height = innerHeight; }
  addEventListener("resize", resize); resize();

  // ---------- input ----------
  var keys = {};
  var KEYMAP = { ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down",
                 ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right",
                 Space: "drift" };
  addEventListener("keydown", function (e) {
    if (KEYMAP[e.code]) { keys[KEYMAP[e.code]] = true; e.preventDefault(); }
    if (e.code === "KeyP" || e.code === "Escape") togglePause();
    if (e.code === "KeyM") A.toggleMute();
    if (e.code === "KeyR" && state !== "menu") startGame();
  });
  addEventListener("keyup", function (e) { if (KEYMAP[e.code]) keys[KEYMAP[e.code]] = false; });
  document.querySelectorAll("#touch button").forEach(function (b) {
    var k = b.dataset.k;
    var on = function (e) { e.preventDefault(); keys[k] = true; };
    var off = function (e) { e.preventDefault(); keys[k] = false; };
    b.addEventListener("touchstart", on, { passive: false });
    b.addEventListener("touchend", off); b.addEventListener("touchcancel", off);
    b.addEventListener("mousedown", on); b.addEventListener("mouseup", off); b.addEventListener("mouseleave", off);
  });
  if ("ontouchstart" in window) $("touch").classList.remove("hidden");

  // ---------- state ----------
  var state = "menu"; // menu | playing | paused | over
  var player, traffic, police, peds, particles, skid;
  var money, wanted, deliveries, mission, bustTimer, sirenTimer, shake, startTime;
  var TRAFFIC_COLORS = ["#e8e8f2", "#f2c94c", "#56ccf2", "#eb5757", "#9b51e0", "#27ae60", "#f2994a"];

  function makeCar(x, y, angle, color) {
    return { x: x, y: y, vx: 0, vy: 0, angle: angle, color: color, w: 44, h: 22, speed: 0 };
  }

  function spawnTraffic() {
    traffic = [];
    for (var i = 0; i < 16; i++) {
      var p = C.randomRoadPoint();
      var vertical = (p.x % C.BLOCK === 0);
      var dir = Math.random() < 0.5 ? 1 : -1;
      var lane = 26 * dir; // drive on the right side of the road
      var car = makeCar(vertical ? p.x + lane : p.x, vertical ? p.y : p.y + lane,
                        vertical ? (dir > 0 ? Math.PI / 2 : -Math.PI / 2) : (dir > 0 ? 0 : Math.PI),
                        TRAFFIC_COLORS[i % TRAFFIC_COLORS.length]);
      car.vertical = vertical; car.dir = dir; car.cruise = 120 + Math.random() * 90;
      traffic.push(car);
    }
  }

  function spawnPeds() {
    peds = [];
    for (var i = 0; i < 26; i++) {
      var p = C.randomRoadPoint();
      peds.push({ x: p.x + 62, y: p.y + (Math.random() * 160 - 80),
                  a: Math.random() * Math.PI * 2, t: Math.random() * 4,
                  color: TRAFFIC_COLORS[(Math.random() * TRAFFIC_COLORS.length) | 0], down: 0 });
    }
  }

  function newMission() {
    var pickup = C.randomRoadPoint(), drop = C.randomRoadPoint();
    var dist = Math.hypot(drop.x - pickup.x, drop.y - pickup.y);
    mission = { stage: "pickup", pickup: pickup, drop: drop,
                reward: 120 + Math.round(dist / 6), timeLeft: 35 + dist / 55 };
    $("mission").textContent = "📦 Pick up the glowing package";
  }

  function startGame() {
    player = makeCar(C.BLOCK, C.BLOCK, 0, "#37f2c8");
    player.health = 100;
    police = []; particles = []; skid = [];
    money = 0; wanted = 0; deliveries = 0; bustTimer = 3; sirenTimer = 0; shake = 0;
    startTime = performance.now();
    spawnTraffic(); spawnPeds(); newMission();
    state = "playing";
    $("overlay").classList.add("hidden");
    $("gameover").classList.add("hidden");
    $("hud").classList.remove("hidden");
    A.start();
  }

  function gameOver(title) {
    state = "over";
    A.bust();
    var mins = ((performance.now() - startTime) / 1000).toFixed(0);
    $("go-title").textContent = title;
    $("go-stats").innerHTML = "💵 Earned <b>$" + money + "</b><br>📦 Deliveries <b>" + deliveries +
      "</b><br>⭐ Peak wanted <b>" + Math.ceil(wanted) + "</b><br>⏱ Survived <b>" + mins + "s</b>";
    $("gameover").classList.remove("hidden");
  }

  function togglePause() {
    if (state === "playing") { state = "paused"; $("mission").textContent = "⏸ Paused — press P to resume"; }
    else if (state === "paused") { state = "playing"; }
  }

  $("start").addEventListener("click", startGame);
  $("again").addEventListener("click", startGame);

  // ---------- physics helpers ----------
  function collideBuildings(car) {
    // circle vs rect, push the car out and kill the into-wall velocity
    var r = 20;
    for (var i = 0; i < C.buildings.length; i++) {
      var b = C.buildings[i];
      if (car.x < b.x - r || car.x > b.x + b.w + r || car.y < b.y - r || car.y > b.y + b.h + r) continue;
      var cx = Math.max(b.x, Math.min(car.x, b.x + b.w));
      var cy = Math.max(b.y, Math.min(car.y, b.y + b.h));
      var dx = car.x - cx, dy = car.y - cy, d2 = dx * dx + dy * dy;
      if (d2 < r * r) {
        var d = Math.sqrt(d2) || 0.01, nx = dx / d, ny = dy / d;
        if (d2 === 0) { nx = 0; ny = -1; }
        car.x = cx + nx * r; car.y = cy + ny * r;
        var into = car.vx * nx + car.vy * ny;
        if (into < 0) {
          car.vx -= into * nx; car.vy -= into * ny;
          if (car === player && into < -140) { damage(6); A.crash(); shake = Math.min(10, -into / 40); }
        }
      }
    }
    car.x = Math.max(24, Math.min(C.WORLD - 24, car.x));
    car.y = Math.max(24, Math.min(C.WORLD - 24, car.y));
  }

  function damage(n) {
    player.health -= n;
    if (player.health <= 0) { player.health = 0; gameOver("WRECKED"); }
  }

  function addWanted(n) { wanted = Math.min(5, wanted + n); }

  function burst(x, y, color, n) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, s = 40 + Math.random() * 160;
      particles.push({ x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.6, color: color });
    }
  }

  // ---------- update ----------
  function updatePlayer(dt) {
    var fx = Math.cos(player.angle), fy = Math.sin(player.angle);
    var fwdSpeed = player.vx * fx + player.vy * fy;
    var latX = player.vx - fx * fwdSpeed, latY = player.vy - fy * fwdSpeed;

    var ACCEL = 460, MAXF = 560, MAXR = 190;
    if (keys.up) { player.vx += fx * ACCEL * dt; player.vy += fy * ACCEL * dt; }
    if (keys.down) {
      var brake = fwdSpeed > 30 ? 720 : 300; // brake first, then reverse
      player.vx -= fx * brake * dt; player.vy -= fy * brake * dt;
    }
    // steering scales with speed, flips in reverse like a real car
    var steer = (keys.left ? -1 : 0) + (keys.right ? 1 : 0);
    var grip = keys.drift ? 1.6 : 7.5;               // handbrake = slide
    player.angle += steer * 2.5 * dt * Math.max(-1, Math.min(1, fwdSpeed / 170)) * (keys.drift ? 1.45 : 1);
    // kill lateral velocity by grip, keep forward velocity (that's the drift feel)
    var latDamp = Math.exp(-grip * dt);
    player.vx = fx * fwdSpeed + latX * latDamp;
    player.vy = fy * fwdSpeed + latY * latDamp;
    // drag + rolling resistance, stronger off-road
    var drag = C.isRoad(player.x, player.y) ? 0.35 : 1.5;
    var d = Math.exp(-drag * dt);
    player.vx *= d; player.vy *= d;
    fwdSpeed = player.vx * fx + player.vy * fy;
    if (fwdSpeed > MAXF) { player.vx -= fx * (fwdSpeed - MAXF); player.vy -= fy * (fwdSpeed - MAXF); }
    if (fwdSpeed < -MAXR) { player.vx -= fx * (fwdSpeed + MAXR); player.vy -= fy * (fwdSpeed + MAXR); }

    player.x += player.vx * dt; player.y += player.vy * dt;
    player.speed = Math.hypot(player.vx, player.vy);
    collideBuildings(player);

    var drifting = keys.drift && player.speed > 150;
    if (drifting || Math.hypot(latX, latY) > 130) {
      skid.push({ x: player.x - fx * 16, y: player.y - fy * 16, a: player.angle, life: 2.4 });
      if (Math.random() < 0.6) burst(player.x - fx * 20, player.y - fy * 20, "rgba(200,200,220,.5)", 1);
    }
    A.engine(Math.min(1, player.speed / MAXF), drifting);
  }

  function updateTraffic(dt) {
    traffic.forEach(function (car) {
      // slow down if the player is right ahead
      var ahead = car.vertical ? (player.y - car.y) * car.dir : (player.x - car.x) * car.dir;
      var side = car.vertical ? Math.abs(player.x - car.x) : Math.abs(player.y - car.y);
      var target = (ahead > 0 && ahead < 110 && side < 34) ? 0 : car.cruise;
      car.speed += (target - car.speed) * Math.min(1, dt * 2.2);
      if (car.vertical) car.y += car.dir * car.speed * dt; else car.x += car.dir * car.speed * dt;

      // at intersections, sometimes turn
      var along = car.vertical ? car.y : car.x;
      var nearCross = Math.abs(along - C.snapRoad(along)) < car.speed * dt + 2;
      if (nearCross && Math.random() < 0.35 && !car.turned) {
        car.turned = true;
        var cross = C.snapRoad(along);
        if (car.vertical) { car.y = cross; car.vertical = false; }
        else { car.x = cross; car.vertical = true; }
        car.dir = Math.random() < 0.5 ? 1 : -1;
        var lane = 26 * car.dir;
        if (car.vertical) car.x = C.snapRoad(car.x) + lane; else car.y = C.snapRoad(car.y) + lane;
        car.angle = car.vertical ? (car.dir > 0 ? Math.PI / 2 : -Math.PI / 2) : (car.dir > 0 ? 0 : Math.PI);
      }
      if (!nearCross) car.turned = false;
      // wrap around the city edges
      if (car.x < 30) car.x = C.WORLD - 30; if (car.x > C.WORLD - 30) car.x = 30;
      if (car.y < 30) car.y = C.WORLD - 30; if (car.y > C.WORLD - 30) car.y = 30;

      // crash into the player
      var dx = player.x - car.x, dy = player.y - car.y, dist = Math.hypot(dx, dy);
      if (dist < 46 && dist > 0) {
        var push = (46 - dist) / dist;
        player.x += dx * push * 0.7; player.y += dy * push * 0.7;
        if (player.speed > 170) {
          damage(5); addWanted(0.6); A.crash(); shake = 7;
          burst(player.x, player.y, "#ffd94d", 10);
          player.vx *= 0.55; player.vy *= 0.55;
        }
      }
    });
  }

  function updatePolice(dt) {
    var wantCount = Math.floor(wanted);
    while (police.length < wantCount) {
      var a = Math.random() * Math.PI * 2;
      var cop = makeCar(player.x + Math.cos(a) * 620, player.y + Math.sin(a) * 620, a + Math.PI, "#16213e");
      cop.x = Math.max(40, Math.min(C.WORLD - 40, cop.x));
      cop.y = Math.max(40, Math.min(C.WORLD - 40, cop.y));
      police.push(cop);
    }
    if (police.length > wantCount) police.length = wantCount;

    var nearest = 1e9;
    police.forEach(function (cop) {
      var dx = player.x - cop.x, dy = player.y - cop.y, dist = Math.hypot(dx, dy);
      nearest = Math.min(nearest, dist);
      var desired = Math.atan2(dy, dx);
      var diff = ((desired - cop.angle + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      cop.angle += Math.max(-2.4 * dt, Math.min(2.4 * dt, diff * 3 * dt));
      var top = 470 + wanted * 26; // more stars = faster cops
      var accel = Math.cos(diff) > 0 ? 430 : 120;
      cop.vx += Math.cos(cop.angle) * accel * dt;
      cop.vy += Math.sin(cop.angle) * accel * dt;
      var sp = Math.hypot(cop.vx, cop.vy);
      if (sp > top) { cop.vx *= top / sp; cop.vy *= top / sp; }
      cop.vx *= Math.exp(-0.5 * dt); cop.vy *= Math.exp(-0.5 * dt);
      cop.x += cop.vx * dt; cop.y += cop.vy * dt;
      collideBuildings(cop);
      if (dist < 48 && player.speed > 60) { // ram
        player.vx += dx / dist * 60; player.vy += dy / dist * 60;
        if (Math.random() < dt * 2) { damage(2); A.crash(); shake = 5; }
      }
    });

    // busted: slow with a cop right next to you
    if (wanted >= 1 && nearest < 95 && player.speed < 55) {
      bustTimer -= dt;
      $("bust").classList.remove("hidden");
      $("bust-t").textContent = Math.max(0, bustTimer).toFixed(1);
      if (bustTimer <= 0) gameOver("BUSTED");
    } else {
      bustTimer = Math.min(3, bustTimer + dt * 1.5);
      $("bust").classList.add("hidden");
    }
    // wanted slowly cools off if you stay clean and far from cops
    if (nearest > 520 && wanted > 0) wanted = Math.max(0, wanted - dt * 0.03);
    sirenTimer -= dt;
    if (police.length && sirenTimer <= 0) { A.siren(); sirenTimer = 1.6; }
  }

  function updatePeds(dt) {
    peds.forEach(function (p) {
      if (p.down > 0) { p.down -= dt; return; }
      p.t -= dt;
      if (p.t <= 0) { p.a = Math.random() * Math.PI * 2; p.t = 2 + Math.random() * 3; }
      var dx = p.x - player.x, dy = p.y - player.y, dist = Math.hypot(dx, dy);
      var sp = 34;
      if (dist < 130 && player.speed > 120) { p.a = Math.atan2(dy, dx); sp = 150; } // run!
      p.x += Math.cos(p.a) * sp * dt; p.y += Math.sin(p.a) * sp * dt;
      p.x = Math.max(20, Math.min(C.WORLD - 20, p.x));
      p.y = Math.max(20, Math.min(C.WORLD - 20, p.y));
      if (dist < 30 && player.speed > 90) {
        p.down = 6; addWanted(1); A.crash(); shake = 6;
        burst(p.x, p.y, "#ff5470", 8);
      }
    });
  }

  function updateMission(dt) {
    var target = mission.stage === "pickup" ? mission.pickup : mission.drop;
    var dist = Math.hypot(player.x - target.x, player.y - target.y);
    if (mission.stage === "drop") {
      mission.timeLeft -= dt;
      $("timer").textContent = "⏱ " + Math.max(0, mission.timeLeft).toFixed(0) + "s · reward $" + mission.reward;
      if (mission.timeLeft <= 0) {
        $("mission").textContent = "⌛ Too slow — new job incoming";
        newMission(); return;
      }
    } else $("timer").textContent = "";
    if (dist < 58) {
      if (mission.stage === "pickup") {
        mission.stage = "drop"; A.pickup();
        $("mission").textContent = "🏁 Deliver it to the green marker — fast!";
        burst(target.x, target.y, "#37b6f2", 14);
      } else {
        var bonus = Math.round(mission.timeLeft) * 2;
        money += mission.reward + bonus; deliveries++;
        A.cash(); burst(target.x, target.y, "#7CFC9A", 18);
        $("mission").textContent = "💵 +$" + (mission.reward + bonus) + " — next job!";
        newMission();
      }
    }
  }

  function update(dt) {
    updatePlayer(dt); updateTraffic(dt); updatePolice(dt); updatePeds(dt); updateMission(dt);
    particles = particles.filter(function (p) {
      p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; return p.life > 0;
    });
    skid = skid.filter(function (s) { s.life -= dt; return s.life > 0; });
    shake = Math.max(0, shake - dt * 26);
    // HUD
    $("money").textContent = "$" + money;
    var stars = Math.ceil(wanted);
    $("wanted").textContent = "★".repeat(stars) + "☆".repeat(5 - stars);
    $("speed").innerHTML = Math.round(player.speed * 0.36) + " <small>km/h</small>";
    $("healthfill").style.width = player.health + "%";
  }

  // ---------- drawing ----------
  function drawCar(car, isPolice, t) {
    ctx.save(); ctx.translate(car.x, car.y); ctx.rotate(car.angle);
    ctx.fillStyle = "rgba(0,0,0,.45)";
    ctx.beginPath(); ctx.roundRect(-car.w / 2 + 3, -car.h / 2 + 5, car.w, car.h, 7); ctx.fill();
    ctx.fillStyle = car.color;
    ctx.beginPath(); ctx.roundRect(-car.w / 2, -car.h / 2, car.w, car.h, 7); ctx.fill();
    if (isPolice) {
      ctx.fillStyle = "#f4f6ff"; ctx.fillRect(-12, -car.h / 2, 24, car.h);
      var flash = Math.sin(t * 14) > 0;
      ctx.fillStyle = flash ? "#ff3040" : "#7a0d18"; ctx.fillRect(-5, -9, 10, 8);
      ctx.fillStyle = flash ? "#123a7a" : "#2e7bff"; ctx.fillRect(-5, 1, 10, 8);
    }
    ctx.fillStyle = "rgba(160,220,255,.85)"; // windshield + rear window
    ctx.fillRect(6, -car.h / 2 + 3, 9, car.h - 6);
    ctx.fillRect(-15, -car.h / 2 + 3, 7, car.h - 6);
    ctx.fillStyle = "#111"; // wheels
    [[-14, -car.h / 2 - 2], [12, -car.h / 2 - 2], [-14, car.h / 2 - 3], [12, car.h / 2 - 3]]
      .forEach(function (w) { ctx.fillRect(w[0], w[1], 11, 5); });
    ctx.fillStyle = "#fff8c9"; // headlights
    ctx.fillRect(car.w / 2 - 3, -car.h / 2 + 2, 3, 5);
    ctx.fillRect(car.w / 2 - 3, car.h / 2 - 7, 3, 5);
    ctx.restore();
  }

  function draw(t) {
    var camX = player ? player.x : C.WORLD / 2, camY = player ? player.y : C.WORLD / 2;
    var shX = (Math.random() - 0.5) * shake, shY = (Math.random() - 0.5) * shake;
    ctx.fillStyle = "#10142b"; ctx.fillRect(0, 0, W, H); // ground / sidewalks
    ctx.save();
    ctx.translate(W / 2 - camX + shX, H / 2 - camY + shY);
    var vx0 = camX - W / 2 - 60, vy0 = camY - H / 2 - 60, vx1 = camX + W / 2 + 60, vy1 = camY + H / 2 + 60;

    // roads
    ctx.fillStyle = "#1b1e33";
    for (var r = 0; r <= C.WORLD; r += C.BLOCK) {
      if (r > vx0 - C.ROAD && r < vx1 + C.ROAD) ctx.fillRect(r - C.ROAD / 2, 0, C.ROAD, C.WORLD);
      if (r > vy0 - C.ROAD && r < vy1 + C.ROAD) ctx.fillRect(0, r - C.ROAD / 2, C.WORLD, C.ROAD);
    }
    // lane dashes
    ctx.fillStyle = "rgba(255,217,77,.55)";
    for (var d = 0; d <= C.WORLD; d += C.BLOCK) {
      for (var s = 0; s < C.WORLD; s += 56) {
        if (d > vx0 && d < vx1 && s > vy0 && s < vy1) ctx.fillRect(d - 2, s, 4, 26);
        if (d > vy0 && d < vy1 && s > vx0 && s < vx1) ctx.fillRect(s, d - 2, 26, 4);
      }
    }
    // skid marks
    ctx.fillStyle = "rgba(0,0,0,.5)";
    skid.forEach(function (s) {
      ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.a);
      ctx.globalAlpha = Math.min(0.6, s.life / 3);
      ctx.fillRect(-4, -13, 9, 4); ctx.fillRect(-4, 9, 9, 4);
      ctx.restore();
    });
    ctx.globalAlpha = 1;

    // mission marker + beacon
    if (mission && state !== "menu") {
      var target = mission.stage === "pickup" ? mission.pickup : mission.drop;
      var col = mission.stage === "pickup" ? "#37b6f2" : "#7CFC9A";
      var pulse = 34 + Math.sin(t * 5) * 8;
      ctx.strokeStyle = col; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(target.x, target.y, pulse, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = col; ctx.font = "30px sans-serif"; ctx.textAlign = "center";
      ctx.fillText(mission.stage === "pickup" ? "📦" : "🏁", target.x, target.y - 46 + Math.sin(t * 4) * 5);
    }

    // buildings with neon trim + lit windows
    C.buildings.forEach(function (b) {
      if (b.x + b.w < vx0 || b.x > vx1 || b.y + b.h < vy0 || b.y > vy1) return;
      ctx.fillStyle = "rgba(0,0,0,.5)"; ctx.fillRect(b.x + 7, b.y + 9, b.w, b.h);
      ctx.fillStyle = b.color; ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.strokeStyle = b.neon; ctx.lineWidth = 2; ctx.globalAlpha = 0.75;
      ctx.strokeRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2);
      ctx.globalAlpha = 1; ctx.fillStyle = "rgba(255,236,170,.8)";
      b.windows.forEach(function (w) {
        if (w[2]) ctx.fillRect(b.x + 8 + w[0] * (b.w - 18), b.y + 8 + w[1] * (b.h - 18), 5, 7);
      });
    });

    // pedestrians
    if (peds) peds.forEach(function (p) {
      ctx.fillStyle = p.down > 0 ? "#666" : p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, 7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#f2c9a0";
      ctx.beginPath(); ctx.arc(p.x, p.y, 3.4, 0, Math.PI * 2); ctx.fill();
    });

    if (traffic) traffic.forEach(function (car) { drawCar(car, false, t); });
    if (police) police.forEach(function (cop) { drawCar(cop, true, t); });
    if (player) {
      // headlight cone
      var grad = ctx.createRadialGradient(player.x, player.y, 10, player.x, player.y, 210);
      grad.addColorStop(0, "rgba(255,246,190,.20)"); grad.addColorStop(1, "rgba(255,246,190,0)");
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(player.x, player.y, 210, 0, Math.PI * 2); ctx.fill();
      drawCar(player, false, t);
    }
    particles.forEach(function (p) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2); ctx.fill();
    });
    ctx.globalAlpha = 1;
    ctx.restore();

    // off-screen mission arrow
    if (mission && state === "playing") {
      var tg = mission.stage === "pickup" ? mission.pickup : mission.drop;
      var sx = tg.x - camX + W / 2, sy = tg.y - camY + H / 2;
      if (sx < 30 || sx > W - 30 || sy < 30 || sy > H - 30) {
        var ang = Math.atan2(sy - H / 2, sx - W / 2);
        var ax = W / 2 + Math.cos(ang) * Math.min(W, H) * 0.36;
        var ay = H / 2 + Math.sin(ang) * Math.min(W, H) * 0.36;
        ctx.save(); ctx.translate(ax, ay); ctx.rotate(ang);
        ctx.fillStyle = mission.stage === "pickup" ? "#37b6f2" : "#7CFC9A";
        ctx.beginPath(); ctx.moveTo(18, 0); ctx.lineTo(-10, -11); ctx.lineTo(-10, 11); ctx.closePath(); ctx.fill();
        ctx.restore();
        ctx.fillStyle = "#fff"; ctx.font = "bold 13px sans-serif"; ctx.textAlign = "center";
        ctx.fillText(Math.round(Math.hypot(tg.x - player.x, tg.y - player.y) / 10) + "m", ax, ay + 30);
      }
    }
    drawMinimap(t);
  }

  function drawMinimap(t) {
    if (!player) return;
    var S = mini.width, scale = S / C.WORLD;
    mctx.fillStyle = "rgba(10,12,30,.9)"; mctx.fillRect(0, 0, S, S);
    mctx.strokeStyle = "rgba(140,160,255,.35)"; mctx.lineWidth = Math.max(2, C.ROAD * scale);
    for (var r = 0; r <= C.WORLD; r += C.BLOCK) {
      mctx.beginPath(); mctx.moveTo(r * scale, 0); mctx.lineTo(r * scale, S); mctx.stroke();
      mctx.beginPath(); mctx.moveTo(0, r * scale); mctx.lineTo(S, r * scale); mctx.stroke();
    }
    if (mission) {
      var tg = mission.stage === "pickup" ? mission.pickup : mission.drop;
      mctx.fillStyle = mission.stage === "pickup" ? "#37b6f2" : "#7CFC9A";
      mctx.beginPath(); mctx.arc(tg.x * scale, tg.y * scale, 4 + Math.sin(t * 6) * 1.4, 0, Math.PI * 2); mctx.fill();
    }
    mctx.fillStyle = "#ff3040";
    police.forEach(function (cop) {
      mctx.beginPath(); mctx.arc(cop.x * scale, cop.y * scale, 3.4, 0, Math.PI * 2); mctx.fill();
    });
    mctx.save();
    mctx.translate(player.x * scale, player.y * scale); mctx.rotate(player.angle);
    mctx.fillStyle = "#fff";
    mctx.beginPath(); mctx.moveTo(7, 0); mctx.lineTo(-5, -4.5); mctx.lineTo(-5, 4.5); mctx.closePath(); mctx.fill();
    mctx.restore();
  }

  // ---------- main loop ----------
  var last = performance.now();
  function frame(now) {
    var dt = Math.min(0.033, (now - last) / 1000); last = now;
    if (state === "playing") update(dt);
    if (player || state === "menu") {
      if (!player) { // menu backdrop: slow pan over the city
        player = makeCar(C.WORLD / 2 + Math.cos(now / 9000) * 500, C.WORLD / 2 + Math.sin(now / 7000) * 500, now / 9000, "#37f2c8");
        traffic = traffic || []; police = police || []; peds = peds || []; particles = []; skid = [];
        draw(now / 1000); player = null;
      } else draw(now / 1000);
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
