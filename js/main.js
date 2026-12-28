// The Cars Game — open-city driving: drive, walk, steal any car, missions, police.
(function () {
  var TILE = City.TILE, EXTENT = City.EXTENT;
  var scene, camera, renderer, clock;
  var player, heroCar, cars = [], traffic = [], peds = [], police = [], officers = [], ambientPlane = null, sinkTimer = 0, boatMode = null;
  var mode = 'car';                       // 'car' | 'foot' | 'transition'
  var heading = 0, vel = new THREE.Vector3(), steer = 0, wheelSpin = 0;
  var footVel = new THREE.Vector3(), footHeading = 0, camYaw = 0, camMode = 0;
  var footVy = 0, footY = 0;
  var keys = {}, running = false, paused = false, busted = false;
  var money = 0, wanted = 0, wantedTimer = 0, bustedMeter = 0, crashCooldown = 0;
  var mission = null, missionMarker, missionArrow, elapsed = 0, missionCycle = 0, missionsDone = 0;
  var camPos = new THREE.Vector3(0, 8, -14), transition = null;
  var dayMode = 0, headlight = null, curDistrict = '', garageOpen = false;
  var GARAGE_COLORS = [0xd63c2f, 0x2471c8, 0xf5b041, 0x229954, 0x7d3c98, 0x101216];
  var DAY_NAMES = ['Day ☀️', 'Sunset 🌇', 'Night 🌙'];
  var smokePool = [], skidPool = [], smokeIdx = 0, skidIdx = 0;
  var $ = function (id) { return document.getElementById(id); };
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function angLerp(a, b, t) {
    var d = (b - a) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2;
    return a + d * t;
  }
  function fwd(h) { return new THREE.Vector3(Math.sin(h), 0, Math.cos(h)); }
  function toast(msg, color) {
    var t = $('toast'); t.textContent = msg; t.style.color = color || '#7ee787';
    t.classList.remove('hidden');
    clearTimeout(t._h); t._h = setTimeout(function () { t.classList.add('hidden'); }, 2200);
  }

  var SAVE_KEY = 'neon-city-drive-save-v1', saved = null, saveTimer = 0;
  function loadSave() {
    try { saved = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch (e) { saved = null; }
    if (saved && typeof saved === 'object') {
      // Validate every field: a hand-edited/corrupt save must not be
      // able to inject NaN money, a wanted level of 99, or dayMode 7
      // (which would break the day/night cycle indexing).
      money = Number.isFinite(saved.money) ? Math.max(0, Math.floor(saved.money)) : 0;
      wanted = clamp(Number.isFinite(saved.wanted) ? saved.wanted : 0, 0, 5);
      missionsDone = Number.isFinite(saved.missionsDone)
        ? Math.max(0, Math.floor(saved.missionsDone)) : 0;
      dayMode = [0, 1, 2].includes(saved.dayMode) ? saved.dayMode : 0;
      if (!Number.isFinite(saved.carColor)) saved.carColor = null;
      if (!Number.isFinite(saved.health)) saved.health = null;
    } else {
      saved = null;
    }
  }
  function saveGame() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({
        money: money, wanted: wanted, missionsDone: missionsDone, dayMode: dayMode,
        carColor: heroCar ? heroCar.baseColor : 0x101216,
        health: heroCar ? Math.round(heroCar.health) : 100
      }));
    } catch (e) {}
  }
  function init() {
    loadSave();
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 1600);
    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(innerWidth, innerHeight);
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    $('game').appendChild(renderer.domElement);
    clock = new THREE.Clock();
    var world = City.build(scene);
    window._sun = world.sun;

    // Hero + starter car
    player = People.buildPerson({ shirt: 0xff7a28, pants: 0x1f2a44, cap: 0x2471c8 });
    scene.add(player);
    heroCar = spawnCar('luxury', (saved && saved.carColor) || 0xc7ccd4, -4.6, 0, 0);
    if (saved && saved.health != null) { heroCar.health = clamp(saved.health, 5, 100); applyDamageVisual(heroCar); }
    City.setTimeOfDay(dayMode);
    heroCar.isHero = true;
    player.visible = false;
    placeCar(heroCar, -4.6, 6, 0); heading = 0;

    headlight = new THREE.SpotLight(0xffe9b8, 0, 65, 0.62, 0.45, 1.2);
    scene.add(headlight); scene.add(headlight.target);
    spawnParked(); spawnTraffic(); spawnPeds(); spawnOfficers(); spawnAirportPlane();
    buildEffects(); newMission(true);

    addEventListener('resize', function () {
      camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
      renderer.setSize(innerWidth, innerHeight);
    });
    bindInput();
    animate();
  }

  function spawnCar(type, color, x, z, h) {
    var mesh = Vehicles.buildCar(type, color);
    scene.add(mesh);
    var car = { mesh: mesh, type: type, heading: h || 0, speed: 0, parked: false, health: 100,
                baseColor: color, label: Vehicles.TYPES[type].label, spec: mesh.userData.spec };
    mesh.position.set(x, 0, z); mesh.rotation.y = car.heading;
    cars.push(car); return car;
  }
  function placeCar(car, x, z, h) {
    car.mesh.position.set(x, 0, z); car.heading = h; car.mesh.rotation.y = h;
  }
  function spawnParked() {
    var types = ['luxury', 'suv', 'taxi', 'limo', 'van', 'sport', 'motorcycle', 'luxury', 'police', 'suv', 'limo', 'bus', 'truck'];
    for (var i = 0; i < 34; i++) {
      var road = (Math.floor(Math.random() * 7) - 3) * TILE;
      var along = (Math.random() - 0.5) * (EXTENT * 1.5);
      if (Math.abs(along % TILE) < 14) along += 20;
      var side = Math.random() < 0.5 ? -7.6 : 7.6;
      var vertical = Math.random() < 0.5;
      var car = spawnCar(types[i % types.length],
        Vehicles.COLORS[Math.floor(Math.random() * Vehicles.COLORS.length)],
        vertical ? road + side : along, vertical ? along : road + side,
        vertical ? (side > 0 ? Math.PI : 0) : (side > 0 ? -Math.PI / 2 : Math.PI / 2));
      car.parked = true;
    }
  }
  function spawnTraffic() {
    var types = ['luxury', 'taxi', 'suv', 'limo', 'pickup', 'motorcycle', 'sport', 'bus', 'truck'];
    for (var i = 0; i < 13; i++) {
      var axis = Math.random() < 0.5 ? 'z' : 'x';
      var road = (Math.floor(Math.random() * 5) - 2) * TILE;
      var dir = Math.random() < 0.5 ? 1 : -1;
      var car = spawnCar(types[i % types.length],
        Vehicles.COLORS[Math.floor(Math.random() * Vehicles.COLORS.length)], 0, 0, 0);
      car.traffic = { axis: axis, road: road, dir: dir, cruise: 9 + Math.random() * 5 };
      var along = (Math.random() - 0.5) * 380;
      positionTraffic(car, along);
      traffic.push(car);
    }
  }
  function laneOffset(dir) { return dir > 0 ? -4.6 : 4.6; }   // right-hand traffic
  function positionTraffic(car, along) {
    var t = car.traffic;
    if (t.axis === 'z') {
      car.mesh.position.set(t.road + laneOffset(t.dir), 0, along);
      car.heading = t.dir > 0 ? 0 : Math.PI;
    } else {
      car.mesh.position.set(along, 0, t.road - laneOffset(t.dir));
      car.heading = t.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    }
    car.mesh.rotation.y = car.heading;
  }
  function spawnOfficers() {
    for (var i = 0; i < 9; i++) {
      var mesh = People.buildPerson({ shirt: 0x1c3d6e, pants: 0x16283f, cap: 0x1c3d6e, jacket: 0x1c3d6e });
      var badge = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xffd84d }));
      badge.position.set(0.16, 1.32, 0.2); mesh.add(badge);
      scene.add(mesh);
      var ix = Math.floor(Math.random() * 5) - 2, iz = Math.floor(Math.random() * 5) - 2;
      mesh.position.set(ix * TILE + 13, 0.35, iz * TILE + 13);
      officers.push({ mesh: mesh, heading: Math.random() * 6.28, patrolT: Math.random() * 4, whistle: 0 });
    }
  }
  function spawnAirportPlane() {
    var p = spawnCar('plane', 0xf4f6f8, -EXTENT + 34, -52, 0); p.parked = true;
    var p2 = spawnCar('plane', 0x1c4e80, -EXTENT + 34, 26, 0); p2.parked = true;
    ambientPlane = spawnCar('plane', 0xe8edf2, -EXTENT, -240, 0);
    ambientPlane.ambient = 0;
  }
  function updateOfficers(dt) {
    var target = mode === 'foot' ? player.position : heroCar.mesh.position;
    officers.forEach(function (o) {
      var pos = o.mesh.position, d = pos.distanceTo(target);
      var chasing = wanted > 0 && d < 85;
      if (chasing) {
        var desired = Math.atan2(target.x - pos.x, target.z - pos.z);
        o.heading = angLerp(o.heading, desired, Math.min(1, dt * 4));
        var sp = mode === 'foot' ? 6.4 : 7.6;
        pos.addScaledVector(fwd(o.heading), sp * dt);
        People.animate(o.mesh, sp, dt, false);
        o.whistle -= dt;
        if (o.whistle <= 0 && d < 40) { o.whistle = 4; toast('👮 Officer whistles: Stop!'); }
        if (mode === 'foot' && d < 2.1 && !busted) {
          bustedMeter += dt / 1.1;
          if (bustedMeter >= 1) { busted = true; $('busted-text').textContent = 'An officer on foot caught you! Fine $300.';
            $('busted-screen').classList.remove('hidden'); }
        }
      } else {
        o.patrolT -= dt;
        if (o.patrolT <= 0) { o.patrolT = 3 + Math.random() * 4; o.heading = Math.random() * 6.28; }
        pos.addScaledVector(fwd(o.heading), 1.5 * dt);
        pos.x = clamp(pos.x, -EXTENT + 20, EXTENT - 30); pos.z = clamp(pos.z, -EXTENT + 20, EXTENT - 20);
        People.animate(o.mesh, 1.5, dt, false);
      }
      o.mesh.rotation.y = o.heading; o.mesh.position.y = 0.35;
    });
    if (ambientPlane) {  // endless takeoff/landing loop over the runway
      ambientPlane.ambient = (ambientPlane.ambient + dt * 0.045) % 1;
      var a = ambientPlane.ambient, m = ambientPlane.mesh;
      m.position.z = -260 + a * 560;
      m.position.x = -EXTENT + (a > 0.55 ? (a - 0.55) * 130 : 0);
      m.position.y = a < 0.3 ? a * a * 260 : (a > 0.8 ? (1 - a) * (1 - a) * 900 : 23);
      m.rotation.y = a > 0.55 ? 0.35 : 0; m.rotation.x = a < 0.3 ? -0.16 : (a > 0.8 ? 0.1 : 0);
    }
  }
  function spawnPeds() {
    for (var i = 0; i < 26; i++) {
      var mesh = People.buildPerson({});
      scene.add(mesh);
      var bx = (Math.floor(Math.random() * 6) - 3 + 0.5) * TILE;
      var bz = (Math.floor(Math.random() * 6) - 3 + 0.5) * TILE;
      var ped = { mesh: mesh, cx: bx, cz: bz, corner: Math.floor(Math.random() * 4),
                  t: Math.random(), speed: 1.1 + Math.random() * 0.9, panic: 0,
                  heading: 0, fleeFrom: null };
      peds.push(ped); positionPed(ped, 0);
    }
    for (var j = 0; j < 9; j++) {           // pedestrians who use crosswalks
      var cm = People.buildPerson({});
      scene.add(cm);
      var ix = Math.floor(Math.random() * 5) - 2, iz = Math.floor(Math.random() * 5) - 2;
      var dir = Math.random() < 0.5 ? 1 : -1;
      cm.position.set(ix * TILE - dir * 14.5, 0.05, iz * TILE + 12.4);
      peds.push({ mesh: cm, cx: 0, cz: 0, corner: 0, t: 0, speed: 0, panic: 0, heading: 0,
                  fleeFrom: null, cross: { ix: ix, iz: iz, dir: dir, walking: false } });
    }
  }
  var BLOCK_HALF = (TILE - City.ROAD_W) / 2 - 2.2;
  function pedPoint(ped) {
    var c = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    var a = c[ped.corner], b = c[(ped.corner + 1) % 4];
    return new THREE.Vector3(
      ped.cx + lerp(a[0], b[0], ped.t) * BLOCK_HALF, 0.35,
      ped.cz + lerp(a[1], b[1], ped.t) * BLOCK_HALF);
  }
  function positionPed(ped, dt) {
    if (ped.cross && ped.panic <= 0) {
      var c = ped.cross, pos = ped.mesh.position;
      var targetX = c.ix * TILE + c.dir * 14.5;
      if (!c.walking) {
        ped.speed = 0;
        ped.heading = c.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
        // cross only while the traffic they face has a red light
        if (City.trafficState('z', c.ix, c.iz, elapsed) === 'red') c.walking = true;
      } else {
        ped.speed = 1.55;
        pos.x += c.dir * ped.speed * dt;
        ped.heading = c.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
        if ((c.dir > 0 && pos.x >= targetX) || (c.dir < 0 && pos.x <= targetX)) {
          c.walking = false; c.dir = -c.dir;
        }
      }
      pos.y = 0.05; ped.mesh.rotation.y = ped.heading;
      return;
    }
    var target = pedPoint(ped);
    if (ped.panic > 0 && ped.fleeFrom) {
      var away = ped.mesh.position.clone().sub(ped.fleeFrom); away.y = 0;
      if (away.lengthSq() > 0.01) {
        away.normalize();
        ped.mesh.position.addScaledVector(away, 5.2 * dt);
        ped.heading = Math.atan2(away.x, away.z);
      }
      ped.mesh.position.y = 0.35 + Math.abs(Math.sin(elapsed * 14)) * 0.16;
    } else {
      var dir = target.clone().sub(ped.mesh.position); dir.y = 0;
      if (dir.length() < 0.6) { ped.corner = (ped.corner + 1) % 4; ped.t = 0; }
      else {
        dir.normalize();
        ped.mesh.position.addScaledVector(dir, ped.speed * dt);
        ped.heading = angLerp(ped.heading, Math.atan2(dir.x, dir.z), Math.min(1, dt * 6));
      }
      ped.mesh.position.y = 0.35;
    }
    ped.mesh.rotation.y = ped.heading;
  }

  function buildEffects() {
    var c = document.createElement('canvas'); c.width = c.height = 64;
    var g = c.getContext('2d');
    var grad = g.createRadialGradient(32, 32, 2, 32, 32, 32);
    grad.addColorStop(0, 'rgba(235,235,240,.85)'); grad.addColorStop(1, 'rgba(220,220,230,0)');
    g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
    var tex = new THREE.CanvasTexture(c);
    for (var i = 0; i < 70; i++) {
      var s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false }));
      s.visible = false; scene.add(s);
      smokePool.push({ s: s, life: 0, vel: new THREE.Vector3() });
    }
    var skidMat = new THREE.MeshBasicMaterial({ color: 0x101014, transparent: true, opacity: 0 });
    for (var j = 0; j < 160; j++) {
      var m = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 1.15), skidMat.clone());
      m.rotation.x = -Math.PI / 2; m.position.y = 0.035; m.visible = false;
      scene.add(m); skidPool.push({ m: m, life: 0 });
    }
    // mission marker: glowing pillar + bouncing arrow
    missionMarker = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 14, 24, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xffd84d, transparent: true, opacity: 0.22,
        side: THREE.DoubleSide, depthWrite: false }));
    missionMarker.position.y = 7; scene.add(missionMarker);
    missionArrow = new THREE.Mesh(new THREE.ConeGeometry(1.3, 2.6, 4),
      new THREE.MeshBasicMaterial({ color: 0xffd84d }));
    missionArrow.rotation.x = Math.PI; scene.add(missionArrow);
  }
  function puff(pos, spread, dark) {
    var p = smokePool[smokeIdx++ % smokePool.length];
    p.s.position.copy(pos); p.s.visible = true; p.life = dark ? 1.5 : 0.85;
    p.s.material.color.setHex(dark ? 0x2a2a30 : 0xffffff);
    p.s.scale.set(1, 1, 1); p.s.material.opacity = dark ? 0.7 : 0.55;
    p.vel.set((Math.random() - 0.5) * spread, 1.6 + Math.random(), (Math.random() - 0.5) * spread);
  }
  function skid(pos, h) {
    var s = skidPool[skidIdx++ % skidPool.length];
    s.m.position.set(pos.x, 0.035, pos.z); s.m.rotation.z = -h;
    s.m.visible = true; s.life = 7; s.m.material.opacity = 0.62;
  }

  function roadPoint() {
    var roadX = (Math.floor(Math.random() * 5) - 2) * TILE;
    var roadZ = (Math.floor(Math.random() * 5) - 2) * TILE;
    if (Math.random() < 0.5) return { x: roadX - 4.6, z: (Math.random() - 0.5) * 380 };
    return { x: (Math.random() - 0.5) * 380, z: roadZ + 4.6 };
  }
  function setMarker(x, z, color) {
    missionMarker.position.x = x; missionMarker.position.z = z;
    missionMarker.material.color.setHex(color);
    missionArrow.material.color.setHex(color);
    missionArrow.position.set(x, 9, z);
  }
  function clearPassenger() {
    if (mission && mission.passenger) { scene.remove(mission.passenger); mission.passenger = null; }
  }
  // Rotates: delivery -> taxi fare -> checkpoint race -> delivery ...
  function newMission(first) {
    clearPassenger();
    var type = first ? 'delivery' : ['delivery', 'taxi', 'race'][missionCycle++ % 3];
    var base = heroCar ? heroCar.mesh.position : new THREE.Vector3();
    if (type === 'race') {
      var pts = [], total = 0, prev = { x: base.x, z: base.z };
      for (var i = 0; i < 5; i++) {
        var pt = roadPoint(); pts.push(pt);
        total += Math.hypot(pt.x - prev.x, pt.z - prev.z); prev = pt;
      }
      mission = { type: 'race', pts: pts, idx: 0, x: pts[0].x, z: pts[0].z,
                  reward: 550, time: Math.max(45, total / 15) };
      setMarker(mission.x, mission.z, 0xff7a28);
      if (!first) toast('Race! Hit 5 checkpoints 🏁');
    } else if (type === 'taxi') {
      var pick = roadPoint();
      var passenger = People.buildPerson({});
      passenger.position.set(pick.x + 3.4, 0.1, pick.z);
      scene.add(passenger);
      mission = { type: 'taxi', stage: 0, x: pick.x, z: pick.z, reward: 0,
                  time: 90, passenger: passenger };
      setMarker(pick.x, pick.z, 0x37d67a);
      toast('A passenger is waiting! Pick them up 🚕');
    } else {
      var pt2 = roadPoint();
      var dist = Math.hypot(pt2.x - base.x, pt2.z - base.z);
      mission = { type: 'delivery', x: pt2.x, z: pt2.z,
                  reward: Math.round(120 + dist * 1.4), time: Math.max(28, dist / 7) };
      setMarker(pt2.x, pt2.z, 0xffd84d);
      if (!first) toast('New delivery mission 📦');
    }
  }

  function bindInput() {
    addEventListener('keydown', function (e) {
      keys[e.code] = true;
      if (e.code === 'Space') e.preventDefault();
      if (!running) return;
      if (e.code === 'KeyE') toggleEnterExit();
      if (e.code === 'Space' && mode === 'foot' && footY <= 0.01) { footVy = 5.6; GameAudio.door(); }
      if (e.code === 'KeyC') { camMode = (camMode + 1) % 3; toast(['Far camera', 'Close camera', 'Driver camera'][camMode]); }
      if (e.code === 'KeyP') togglePause();
      if (e.code === 'KeyT') cycleDay();
      if (e.code === 'KeyG') toggleGarage();
      if (garageOpen && /^Digit[1-6]$/.test(e.code)) paintCar(+e.code.slice(5) - 1);
      if (e.code === 'KeyM') toast(GameAudio.toggleMute() ? 'Sound off' : 'Sound on');
      if (e.code === 'KeyR') { if (busted) restart(); else toast(GameAudio.cycleRadio()); }
    });
    addEventListener('keyup', function (e) { keys[e.code] = false; });
    // If the window loses focus mid-press, keyup never arrives and the
    // car would drive itself forever; clear all keys on blur/hide.
    function clearKeys() { keys = {}; }
    addEventListener('blur', clearKeys);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) clearKeys();
    });
    document.querySelectorAll('#touch button').forEach(function (btn) {
      var k = btn.dataset.k;
      var code = { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', drift: 'Space' }[k];
      btn.addEventListener('touchstart', function (e) {
        e.preventDefault();
        if (k === 'action') toggleEnterExit(); else keys[code] = true;
      }, { passive: false });
      btn.addEventListener('touchend', function (e) { e.preventDefault(); if (code) keys[code] = false; }, { passive: false });
      btn.addEventListener('touchcancel', function () { if (code) keys[code] = false; });
    });
    $('play').onclick = startGame;
    $('resume').onclick = togglePause;
    $('restart').onclick = restart;
    $('garage-close').onclick = toggleGarage;
  }
  function startGame() {
    GameAudio.init();
    $('start').classList.add('hidden');
    $('hud').classList.remove('hidden');
    if ('ontouchstart' in window) $('touch').classList.remove('hidden');
    running = true;
    toast('Deliver the package to the yellow marker 📦');
  }
  function cycleDay() {
    dayMode = (dayMode + 1) % 3;
    City.setTimeOfDay(dayMode);
    toast('Time: ' + DAY_NAMES[dayMode] + (dayMode === 2 ? ' — Headlights on' : ''));
  }
  function inGarage() {
    return mode === 'car' && Math.hypot(heroCar.mesh.position.x - City.GARAGE.x,
                                        heroCar.mesh.position.z - City.GARAGE.z) < City.GARAGE.r;
  }
  function toggleGarage() {
    if (garageOpen) { garageOpen = false; $('garage').classList.add('hidden'); return; }
    if (!inGarage()) { toast('Go to the yellow circle at the garage 🔧', '#ffb84d'); return; }
    var cost = Math.round((100 - heroCar.health) * 2);
    var paid = Math.min(money, cost);
    money -= paid;
    heroCar.health = clamp(heroCar.health + paid / 2, 0, 100);
    applyDamageVisual(heroCar);
    $('garage-info').textContent = cost === 0 ? 'Car is fine, no repair needed ✅'
      : 'Car repaired for $' + paid + (paid < cost ? ' (out of money, partial repair)' : ' ✅');
    garageOpen = true; $('garage').classList.remove('hidden');
    GameAudio.pickup();
  }
  function paintCar(i) {
    if (money < 150) { toast('You need $150$ for paint', '#ffb84d'); return; }
    money -= 150; heroCar.baseColor = GARAGE_COLORS[i]; saveGame();
    applyDamageVisual(heroCar);
    toast('Car repainted 🎨'); GameAudio.pickup();
  }
  function togglePause() {
    if (!running || busted) return;
    paused = !paused;
    $('paused').classList.toggle('hidden', !paused);
  }
  function restart() {
    busted = false; wanted = 0; bustedMeter = 0; money = Math.max(0, money - 300);
    police.forEach(function (p) { scene.remove(p.mesh); });
    police = []; cars = cars.filter(function (c) { return !c.isPolice; });
    placeCar(heroCar, -4.6, 6, 0); heading = 0; vel.set(0, 0, 0);
    mode = 'car'; player.visible = false;
    $('busted-screen').classList.add('hidden');
    newMission(true);
  }

  function nearestCar(maxDist) {
    var best = null, bd = maxDist;
    cars.forEach(function (car) {
      if (car.isPolice) return;
      var d = car.mesh.position.distanceTo(player.position);
      if (d < bd) { bd = d; best = car; }
    });
    return best;
  }
  function doorWorld(car) {
    var side = new THREE.Vector3(-1.7, 0, 0.4).applyAxisAngle(new THREE.Vector3(0, 1, 0), car.heading);
    return car.mesh.position.clone().add(side);
  }
  function toggleEnterExit() {
    if (!running || paused || busted || transition) return;
    if (mode === 'car') {
      var spot = doorWorld(heroCar);
      if (heroCar.mesh.userData.rider) heroCar.mesh.userData.rider.visible = false;
      transition = { kind: 'exit', t: 0, car: heroCar, from: spot.clone(), to: spot };
      player.position.copy(spot); player.visible = true;
      footHeading = heading + Math.PI / 2; footY = 0; footVy = 0;
      mode = 'transition'; GameAudio.door();
    } else if (mode === 'foot') {
      var car = nearestCar(4.2);
      if (!car) return;
      transition = { kind: 'enter', t: 0, car: car, from: player.position.clone(), to: doorWorld(car) };
      mode = 'transition'; GameAudio.door();
    }
  }
  function updateTransition(dt) {
    var tr = transition; tr.t += dt / 0.95;
    var car = tr.car;
    car.mesh.userData.door.rotation.y = -Math.sin(Math.min(1, tr.t) * Math.PI) * 1.05;
    if (tr.kind === 'enter') {
      player.position.lerpVectors(tr.from, tr.to, Math.min(1, tr.t));
      var d = tr.to.clone().sub(tr.from);
      if (d.lengthSq() > 0.01) player.rotation.y = Math.atan2(d.x, d.z);
      People.animate(player, 2.4, dt, false);
      if (tr.t >= 1) {
        if (car.traffic) { traffic = traffic.filter(function (c) { return c !== car; }); car.traffic = null; }
        car.parked = false; heroCar = car; heading = car.heading;
        vel.copy(fwd(heading)).multiplyScalar(car.speed || 0);
        player.visible = false; mode = 'car'; transition = null;
        toast('You got in: ' + car.label + ' 🚗');
        if (wanted === 0 && Math.random() < 0.5) addWanted(1);
      }
    } else {
      var step = Math.min(1, tr.t);
      player.position.copy(tr.to);
      player.position.y = Math.sin(step * Math.PI) * 0.12;
      player.rotation.y = heading + Math.PI / 2 + Math.sin(step * Math.PI) * 0.5;
      People.animate(player, tr.t < 0.75 ? 1.9 : 0, dt, false);
      if (tr.t >= 1) { mode = 'foot'; transition = null; vel.set(0, 0, 0); }
    }
  }
  function addWanted(n) {
    wanted = clamp(wanted + n, 0, 5); wantedTimer = 0;
    if (wanted > 0) toast('Police are after you! ' + '★'.repeat(wanted), '#ff8a8a');
  }

  // ---------- driving physics (velocity-vector model => real drift) ----------
  function updateDriving(dt) {
    var spec = heroCar.spec;
    var f = fwd(heading), right = new THREE.Vector3(f.z, 0, -f.x);
    var fSpeed = vel.dot(f), latSpeed = vel.dot(right);
    var throttle = (keys.KeyW || keys.ArrowUp) ? 1 : 0;
    var brake = (keys.KeyS || keys.ArrowDown) ? 1 : 0;
    var steerIn = ((keys.KeyA || keys.ArrowLeft) ? 1 : 0) - ((keys.KeyA || keys.ArrowLeft) ? 0 : 0) +
                  ((keys.KeyD || keys.ArrowRight) ? -1 : 0);
    // A = left (+), D = right (-)
    steerIn = ((keys.KeyA || keys.ArrowLeft) ? 1 : 0) - ((keys.KeyD || keys.ArrowRight) ? 1 : 0);
    var handbrake = !!keys.Space;
    steer = lerp(steer, steerIn, Math.min(1, dt * (steerIn === 0 ? 7 : 5)));

    var accelCurve = spec.accel * (heroCar.health < 25 ? 0.5 : 1) * (1 - clamp(Math.abs(fSpeed) / spec.top, 0, 1) * 0.82);
    if (throttle) fSpeed += accelCurve * dt;
    if (brake) fSpeed -= (fSpeed > 1 ? 34 : 13) * dt;              // brake, then reverse
    fSpeed = clamp(fSpeed, -13, spec.top);
    fSpeed -= fSpeed * (handbrake ? 0.55 : 0.16) * dt;             // drag
    if (!throttle && !brake) fSpeed -= Math.sign(fSpeed) * Math.min(Math.abs(fSpeed), 3.2 * dt);

    var grip = handbrake ? 1.15 : spec.grip;
    latSpeed -= latSpeed * Math.min(1, grip * dt);                  // tyres kill sideways slide
    var turnRate = steer * clamp(Math.abs(fSpeed) / 9, 0, 1) * (handbrake ? 1.75 : 1.12) *
                   (1 - clamp(Math.abs(fSpeed) / spec.top, 0, 1) * 0.38);
    heading += turnRate * dt * Math.sign(fSpeed || 1);
    f = fwd(heading); right = new THREE.Vector3(f.z, 0, -f.x);
    vel.copy(f).multiplyScalar(fSpeed).addScaledVector(right, latSpeed);

    var pos = heroCar.mesh.position;
    pos.addScaledVector(vel, dt);
    pos.x = clamp(pos.x, -EXTENT, EXTENT); pos.z = clamp(pos.z, -EXTENT, EXTENT);
    heroCar.heading = heading; heroCar.speed = fSpeed;
    heroCar.mesh.rotation.y = heading;

    // body language: roll in corners, pitch under accel/brake, suspension bob
    var body = heroCar.mesh.userData.body;
    var targetRoll = heroCar.type === 'motorcycle'
      ? clamp(-steer * clamp(Math.abs(fSpeed) / 26, 0, 1) * 0.62 - latSpeed * 0.01, -0.68, 0.68)
      : clamp(-latSpeed * 0.016 - steer * Math.abs(fSpeed) * 0.0016, -0.09, 0.09);
    if (heroCar.mesh.userData.rider) heroCar.mesh.userData.rider.visible = true;
    body.rotation.z = lerp(body.rotation.z, targetRoll, Math.min(1, dt * 6));
    var targetPitch = clamp((throttle ? -0.022 : 0) + (brake && fSpeed > 2 ? 0.035 : 0), -0.04, 0.05);
    body.rotation.x = lerp(body.rotation.x, targetPitch, Math.min(1, dt * 5));
    body.position.y = Math.sin(elapsed * 22) * 0.008 * clamp(Math.abs(fSpeed) / 20, 0, 1);

    wheelSpin += fSpeed * dt / 0.38;
    heroCar.mesh.userData.wheels.forEach(function (w) { w.rotation.x = wheelSpin; });
    heroCar.mesh.userData.steerWheels.forEach(function (w) { w.rotation.y = steer * 0.48; });

    var drifting = Math.abs(latSpeed) > 3.4 && Math.abs(fSpeed) > 7;
    if (drifting || (handbrake && Math.abs(fSpeed) > 12)) {
      [-0.85, 0.85].forEach(function (side) {
        var rear = pos.clone().addScaledVector(f, -1.7).addScaledVector(right, side);
        rear.y = 0.25; puff(rear, 1.4); skid(rear, heading);
      });
    }
    GameAudio.engine(clamp(Math.abs(fSpeed) / spec.top, 0, 1), true);
    collide(pos, clamp(heroCar.mesh.userData.radius * 0.62, 0.75, 3.1), true);
    return fSpeed;
  }

  function collide(pos, radius, isPlayerCar) {
    City.colliders.forEach(function (c) {
      var nx = clamp(pos.x, c.minX, c.maxX), nz = clamp(pos.z, c.minZ, c.maxZ);
      var dx = pos.x - nx, dz = pos.z - nz, d2 = dx * dx + dz * dz;
      if (d2 < radius * radius) {
        if (d2 < 0.0001) { pos.x = c.maxX + radius; return; }
        var d = Math.sqrt(d2);
        pos.x = nx + dx / d * radius; pos.z = nz + dz / d * radius;
        if (isPlayerCar && vel.length() > 6 && crashCooldown <= 0) onCrash(0.45);
        if (isPlayerCar) vel.multiplyScalar(0.55);
      }
    });
    cars.forEach(function (car) {
      if (car === heroCar && mode !== 'foot') return;
      var d = pos.distanceTo(car.mesh.position);
      var minD = radius + car.mesh.userData.radius * 0.82;
      if (d < minD && d > 0.01) {
        var push = pos.clone().sub(car.mesh.position); push.y = 0; push.normalize();
        pos.addScaledVector(push, minD - d);
        if (isPlayerCar && vel.length() > 7 && crashCooldown <= 0) {
          onCrash(0.6);
          if (car.traffic || car.parked) addWanted(1);
          car.mesh.position.addScaledVector(push, -0.7);
          car.heading += (Math.random() - 0.5) * 0.5;
          car.mesh.rotation.y = car.heading;
        }
        if (isPlayerCar) vel.multiplyScalar(0.6);
      }
    });
  }
  function applyDamageVisual(car) {
    var dmg = 1 - car.health / 100;
    if (car.mesh.userData.paint) {
      var c = new THREE.Color(car.baseColor);
      c.lerp(new THREE.Color(0x141416), dmg * 0.78);       // scorched, dented look
      car.mesh.userData.paint.color.copy(c);
    }
    car.mesh.userData.body.scale.y = 1 - dmg * 0.07;        // crumpled body
    car.mesh.userData.body.position.x = dmg * 0.06;
  }
  function onCrash(strength) {
    crashCooldown = 0.8; GameAudio.crash();
    heroCar.health = clamp(heroCar.health - (4 + vel.length() * strength * 0.85), 0, 100);
    applyDamageVisual(heroCar);
    if (heroCar.health < 30) toast('Car is wrecked! Go to the garage 🔧', '#ffb84d');
    camPos.y += strength * 0.5;
    for (var i = 0; i < 8; i++) {
      var p = heroCar.mesh.position.clone(); p.y = 0.7; puff(p, 3);
    }
  }

  function updateFoot(dt) {
    var run = keys.ShiftLeft || keys.ShiftRight;
    var swimming = player.position.x > SEA_X - 4;
    var speed = swimming ? 3.1 : (run ? 7.4 : 3.6);
    var ix = ((keys.KeyD || keys.ArrowRight) ? 1 : 0) - ((keys.KeyA || keys.ArrowLeft) ? 1 : 0);
    var iz = ((keys.KeyW || keys.ArrowUp) ? 1 : 0) - ((keys.KeyS || keys.ArrowDown) ? 1 : 0);
    var moving = ix !== 0 || iz !== 0;
    if (moving) {
      var moveAng = camYaw + Math.atan2(-ix, iz);
      footHeading = angLerp(footHeading, moveAng, Math.min(1, dt * 11));
      footVel.copy(fwd(footHeading)).multiplyScalar(speed);
    } else footVel.multiplyScalar(Math.max(0, 1 - dt * 10));
    player.position.addScaledVector(footVel, dt);
    player.position.x = clamp(player.position.x, -EXTENT, EXTENT + 240);
    player.position.z = clamp(player.position.z, -EXTENT, EXTENT);
    if (footVy !== 0 || footY > 0) {           // jump physics
      footVy -= 15.5 * dt; footY += footVy * dt;
      if (footY <= 0) { footY = 0; footVy = 0; }
    }
    player.position.y = swimming ? -0.62 + Math.sin(elapsed * 2.1) * 0.09 : footY;
    player.rotation.y = footHeading;
    player.rotation.x = swimming ? 1.18 : 0;
    if (!swimming) collide(player.position, 0.55, false);
    People.animate(player, footVel.length(), dt, false, footY > 0.05, swimming);
    if (swimming && keys.KeyE) {  // board a nearby boat
      var nb = null, nd = 9;
      City.boats.forEach(function (bt) { var dd = bt.mesh.position.distanceTo(player.position); if (dd < nd) { nd = dd; nb = bt; } });
      if (nb) { boatMode = nb; nb.driven = true; nb.eLock = true; nb.heading = nb.mesh.rotation.y; mode = 'boat';
        toast('⛵ You boarded the boat! WASD to drive,E to get out'); }
    }
    GameAudio.engine(0, false);
    var near = nearestCar(4.2);
    var prompt = $('prompt');
    if (near) {
      prompt.innerHTML = 'Press <b>E</b> to ride ' + near.label;
      prompt.classList.remove('hidden');
    } else prompt.classList.add('hidden');
  }

  function updateTraffic(dt) {
    traffic.forEach(function (car) {
      var t = car.traffic, pos = car.mesh.position;
      var ahead = pos.clone().addScaledVector(fwd(car.heading), 7);
      var focus = mode === 'foot' ? player.position : heroCar.mesh.position;
      var blocked = ahead.distanceTo(focus) < 6.5;
      var alongNow = t.axis === 'z' ? pos.z : pos.x;
      var rel = ((alongNow % TILE) + TILE) % TILE;
      var distNext = t.dir > 0 ? TILE - rel : rel;
      if (distNext > 12.5 && distNext < 21) {          // approaching a signal
        var crossAt = alongNow + t.dir * distNext;
        var ix2 = t.axis === 'z' ? Math.round(t.road / TILE) : Math.round(crossAt / TILE);
        var iz2 = t.axis === 'z' ? Math.round(crossAt / TILE) : Math.round(t.road / TILE);
        if (Math.abs(ix2) <= 2 && Math.abs(iz2) <= 2 &&
            City.trafficState(t.axis, ix2, iz2, elapsed) !== 'green') blocked = true;
      }
      traffic.forEach(function (o) { if (o !== car && ahead.distanceTo(o.mesh.position) < 6) blocked = true; });
      car.speed = lerp(car.speed || 0, blocked ? 0 : t.cruise, Math.min(1, dt * (blocked ? 3.2 : 0.9)));
      pos.addScaledVector(fwd(car.heading), car.speed * dt);
      var along = t.axis === 'z' ? pos.z : pos.x;
      // turn at intersections sometimes; wrap at city edge
      var nearCross = Math.abs(((along % TILE) + TILE) % TILE) < car.speed * dt + 0.4;
      if (nearCross && Math.random() < 0.4 && Math.abs(along) > 4) {
        var crossRoad = Math.round(along / TILE) * TILE;
        var newDir = Math.random() < 0.5 ? 1 : -1;
        t.axis = t.axis === 'z' ? 'x' : 'z';
        t.road = crossRoad; t.dir = newDir;
        positionTraffic(car, t.axis === 'z' ? pos.z : pos.x);
      }
      if (Math.abs(along) > EXTENT - 8) positionTraffic(car, -Math.sign(along) * (EXTENT - 30));
      car.mesh.userData.wheels.forEach(function (w) { w.rotation.x += car.speed * dt / 0.38; });
    });
  }

  function updatePeds(dt) {
    var focus = mode === 'car' ? heroCar.mesh.position : player.position;
    var danger = mode === 'car' && vel.length() > 9;
    peds.forEach(function (ped) {
      var d = ped.mesh.position.distanceTo(focus);
      if (danger && d < 11) { ped.panic = 1.6; ped.fleeFrom = focus.clone(); }
      else if (ped.panic > 0) ped.panic -= dt;
      positionPed(ped, dt);
      People.animate(ped.mesh, ped.panic > 0 ? 5.2 : ped.speed, dt, ped.panic > 0);
      if (mode === 'car' && d < 1.7 && vel.length() > 5 && crashCooldown <= 0) {
        crashCooldown = 1; addWanted(1); toast('You hit someone! Police are coming', '#ff8a8a');
        ped.panic = 2.5; ped.fleeFrom = focus.clone();
      }
    });
  }

  function updatePolice(dt) {
    if (wanted > 0) {
      wantedTimer += dt;
      if (wantedTimer > 26 && mode === 'car' && vel.length() > 14) {
        wanted--; wantedTimer = 0; toast(wanted ? 'Wanted star dropped ★' : 'You escaped the police ✅');
      }
      var want = Math.min(1 + wanted, 5);
      while (police.length < want) {
        var ang = Math.random() * Math.PI * 2;
        var focus = mode === 'foot' ? player.position : heroCar.mesh.position;
        var car = spawnCar('police', 0x1c2733, focus.x + Math.sin(ang) * 75, focus.z + Math.cos(ang) * 75, 0);
        car.isPolice = true; car.speed = 0; police.push(car);
      }
    }
    var target = mode === 'foot' ? player.position : heroCar.mesh.position;
    var nearest = 999;
    police = police.filter(function (car) {
      if (wanted === 0) { scene.remove(car.mesh); cars = cars.filter(function (c) { return c !== car; }); return false; }
      var toT = target.clone().sub(car.mesh.position); toT.y = 0;
      var dist = toT.length(); nearest = Math.min(nearest, dist);
      var desired = Math.atan2(toT.x, toT.z);
      car.heading = angLerp(car.heading, desired, Math.min(1, dt * 1.9));
      var top = car.spec.top * (0.82 + wanted * 0.05);
      car.speed = lerp(car.speed, dist > 7 ? top : 6, Math.min(1, dt * 0.8));
      car.mesh.position.addScaledVector(fwd(car.heading), car.speed * dt);
      car.mesh.rotation.y = car.heading;
      car.mesh.userData.wheels.forEach(function (w) { w.rotation.x += car.speed * dt / 0.38; });
      var flash = Math.sin(elapsed * 11) > 0;
      car.mesh.userData.lights.red.material.color.setHex(flash ? 0xff2a2a : 0x661111);
      car.mesh.userData.lights.blue.material.color.setHex(flash ? 0x112266 : 0x2a6bff);
      if (dist < 4.6 && mode === 'car' && vel.length() > 10 && crashCooldown <= 0) onCrash(0.4);
      return true;
    });
    GameAudio.siren(wanted > 0 && police.length > 0, elapsed);
    var playerSlow = mode === 'foot' || vel.length() < 4;
    if (wanted > 0 && nearest < 9 && playerSlow && !busted) {
      bustedMeter += dt / 2.6;
      $('busted').classList.remove('hidden');
      $('busted-fill').style.width = clamp(bustedMeter * 100, 0, 100) + '%';
      if (bustedMeter >= 1) {
        busted = true;
        $('busted-text').textContent = 'Police busted you. Fine: $300. Your money: $' + Math.max(0, money - 300);
        $('busted-screen').classList.remove('hidden');
        GameAudio.engine(0, false); GameAudio.siren(false, 0);
      }
    } else {
      bustedMeter = Math.max(0, bustedMeter - dt * 0.5);
      if (bustedMeter === 0) $('busted').classList.add('hidden');
    }
  }

  var SEA_X = 272;
  function updateWater(dt) {
    if (mode === 'car' && heroCar.type !== 'plane' && heroCar.mesh.position.x > SEA_X) {
      sinkTimer += dt;
      heroCar.mesh.position.y = Math.max(-2.6, heroCar.mesh.position.y - dt * 0.75);
      heroCar.mesh.rotation.z = Math.sin(elapsed * 2) * 0.06;
      vel.multiplyScalar(Math.max(0, 1 - dt * 1.6));
      if (Math.random() < dt * 14) { var bp = heroCar.mesh.position.clone(); bp.y = 0.25; puff(bp, 1.4); }
      if (sinkTimer > 0.4 && sinkTimer < 0.5) toast('🌊 Car is sinking! Get out fast E', '#8fd4ff');
      if (sinkTimer > 3.2) {
        sinkTimer = 0; money = Math.max(0, money - 200); heroCar.health = Math.max(15, heroCar.health - 35);
        applyDamageVisual(heroCar);
        placeCar(heroCar, EXTENT - 62, heroCar.mesh.position.z, -Math.PI / 2); heading = -Math.PI / 2;
        heroCar.mesh.rotation.z = 0; vel.set(0, 0, 0);
        toast('Tow truck pulled the car from the sea (-$200) 🚨', '#ffb84d'); saveGame();
      }
    } else if (mode === 'car') { sinkTimer = 0; if (heroCar.type !== 'plane') heroCar.mesh.position.y = 0; }
    if (mode === 'car' && heroCar.type === 'plane') {  // simple flight physics
      var sp = vel.length();
      var lift = sp > 26 ? (keys.KeyW || keys.ArrowUp ? 7.5 : 2.2) : -6;
      heroCar.mesh.position.y = clamp(heroCar.mesh.position.y + lift * dt * clamp(sp / 40, 0, 1.4), 0, 90);
      heroCar.mesh.rotation.x = lerp(heroCar.mesh.rotation.x, heroCar.mesh.position.y > 1 ? -0.1 : 0, dt * 2);
      if (heroCar.mesh.position.y > 2 && Math.random() < dt * 0.5) toast('✈️ You are flying! Slow down to land');
    }
    if (boatMode) {
      var b = boatMode.mesh, turn = ((keys.KeyA ? 1 : 0) - (keys.KeyD ? 1 : 0));
      boatMode.heading += turn * dt * 0.7;
      var bsp = (keys.KeyW ? 13 : keys.KeyS ? -4 : 0);
      b.position.addScaledVector(fwd(boatMode.heading), bsp * dt);
      b.position.x = clamp(b.position.x, SEA_X + 6, EXTENT + 260);
      b.position.y = 0.1 + Math.sin(elapsed * 1.4) * 0.14;
      b.rotation.y = boatMode.heading; b.rotation.z = Math.sin(elapsed) * 0.04;
      player.position.copy(b.position); player.position.y = 1.5; player.rotation.y = boatMode.heading;
      if (keys.KeyE && !boatMode.eLock) { boatMode.driven = false; boatMode = null; mode = 'foot'; }
      if (!keys.KeyE) boatMode.eLock = false;
    }
  }
  function completeMission(bonus) {
    var pay = mission.reward + (bonus || 0);
    money += pay; missionsDone++;
    toast('Mission complete! +$' + pay + ' 💰'); saveGame();
    GameAudio.pickup(); clearPassenger(); newMission(false);
  }
  function updateMission(dt) {
    if (!mission) return;
    mission.time -= dt;
    var focus = mode === 'foot' ? player.position : heroCar.mesh.position;
    var dist = Math.hypot(mission.x - focus.x, mission.z - focus.z);
    missionArrow.position.y = 9 + Math.sin(elapsed * 3.2) * 0.9;
    missionArrow.rotation.y = elapsed * 2;
    missionMarker.material.opacity = 0.16 + Math.sin(elapsed * 4) * 0.07;
    if (mission.passenger) People.animate(mission.passenger, 0, dt, false);
    var label;
    if (mission.type === 'taxi') {
      label = mission.stage === 0 ? '🚕 Pick up the passenger' : '🚕 Drop off the passenger — Fare $' + mission.reward;
    } else if (mission.type === 'race') {
      label = '🏁 Checkpoint ' + (mission.idx + 1) + '/5 — Prize $' + mission.reward;
    } else {
      label = '📦 Deliver the package — Reward $' + mission.reward;
    }
    $('mission').textContent = label + ' · ' + Math.round(dist) + 'm · Time ' +
      Math.max(0, Math.ceil(mission.time)) + 's';
    var arrived = dist < 5 && mode === 'car';
    if (arrived && mission.type === 'delivery') {
      completeMission(Math.max(0, Math.round(mission.time * 4)));
    } else if (arrived && mission.type === 'taxi' && mission.stage === 0) {
      if (vel.length() < 4) {
        mission.stage = 1; clearPassenger();
        var drop = roadPoint();
        mission.reward = Math.round(150 + Math.hypot(drop.x - mission.x, drop.z - mission.z) * 1.6);
        mission.x = drop.x; mission.z = drop.z; mission.time = Math.max(mission.time, 60);
        setMarker(drop.x, drop.z, 0xffd84d);
        toast('Passenger in! Take them to the yellow marker 🚕'); GameAudio.door();
      }
    } else if (arrived && mission.type === 'taxi') {
      completeMission(Math.max(0, Math.round(mission.time * 3)));
    } else if (arrived && mission.type === 'race') {
      mission.idx++;
      GameAudio.pickup();
      if (mission.idx >= mission.pts.length) {
        completeMission(Math.max(0, Math.round(mission.time * 6)));
      } else {
        mission.x = mission.pts[mission.idx].x; mission.z = mission.pts[mission.idx].z;
        setMarker(mission.x, mission.z, 0xff7a28);
        toast('Checkpoint ' + mission.idx + '/5 ✅ Keep going!');
      }
    } else if (mission.time <= 0) {
      toast('Time up! New mission', '#ffb84d'); clearPassenger(); newMission(false);
    }
  }

  function updateCamera(dt) {
    var focus, desiredYaw, dist, height;
    if (mode === 'foot' || transition) {
      focus = player.position; desiredYaw = footHeading; dist = 7.5; height = 3.4;
      if (transition && transition.kind === 'enter') { focus = transition.car.mesh.position; desiredYaw = transition.car.heading; dist = 10; height = 4; }
    } else {
      focus = heroCar.mesh.position; desiredYaw = heading;
      dist = [10.5, 7.5, 0.4][camMode]; height = [3.1, 2.4, 1.3][camMode];
    }
    camYaw = angLerp(camYaw, desiredYaw, Math.min(1, dt * (mode === 'car' ? 3.4 : 4.5)));
    var back = fwd(camYaw).multiplyScalar(-dist);
    var targetPos = focus.clone().add(back); targetPos.y = height;
    // keep camera out of buildings
    City.colliders.forEach(function (c) {
      if (targetPos.x > c.minX && targetPos.x < c.maxX && targetPos.z > c.minZ && targetPos.z < c.maxZ)
        targetPos.y = Math.max(targetPos.y, 26);
    });
    camPos.lerp(targetPos, Math.min(1, dt * 5.2));           // spring lag
    camera.position.copy(camPos);
    var look = focus.clone().addScaledVector(fwd(camYaw), mode === 'car' ? 7 : 2.5);
    look.y = mode === 'car' && camMode === 2 ? 1.25 : 1.7;
    camera.lookAt(look);
    var speedRatio = mode === 'car' ? clamp(vel.length() / 55, 0, 1) : 0;
    var targetFov = 62 + speedRatio * 13;
    if (Math.abs(camera.fov - targetFov) > 0.1) {
      camera.fov = lerp(camera.fov, targetFov, Math.min(1, dt * 3));
      camera.updateProjectionMatrix();
    }
    if (window._sun) {                                        // shadows follow player
      window._sun.position.set(focus.x - 140, 230, focus.z - 90);
      window._sun.target.position.copy(focus);
    }
  }

  function drawMinimap() {
    var cv = $('minimap'), g = cv.getContext('2d'), S = cv.width, C = S / 2, scale = S / 340;
    var focus = mode === 'foot' ? player.position : heroCar.mesh.position;
    g.clearRect(0, 0, S, S);
    g.fillStyle = '#232b3d'; g.fillRect(0, 0, S, S);
    g.strokeStyle = '#4a5878'; g.lineWidth = Math.max(3, City.ROAD_W * scale);
    for (var i = -City.HALF; i <= City.HALF; i++) {
      g.beginPath();
      g.moveTo(C + (i * TILE - focus.x) * scale, 0); g.lineTo(C + (i * TILE - focus.x) * scale, S); g.stroke();
      g.beginPath();
      g.moveTo(0, C + (i * TILE - focus.z) * scale); g.lineTo(S, C + (i * TILE - focus.z) * scale); g.stroke();
    }
    function dot(x, z, color, r) {
      var px = C + (x - focus.x) * scale, py = C + (z - focus.z) * scale;
      if (px < 4 || py < 4 || px > S - 4 || py > S - 4) return;
      g.fillStyle = color; g.beginPath(); g.arc(px, py, r, 0, 7); g.fill();
    }
    cars.forEach(function (c) { if (!c.isPolice) dot(c.mesh.position.x, c.mesh.position.z, 'rgba(255,255,255,.55)', 2.4); });
    police.forEach(function (c) {                       // police: red, pulsing
      dot(c.mesh.position.x, c.mesh.position.z, '#ff4040', 4 + Math.sin(elapsed * 7) * 1.1);
    });
    function icon(x, z, emoji, clampEdge) {
      var px = C + (x - focus.x) * scale, py = C + (z - focus.z) * scale;
      if (clampEdge) { px = clamp(px, 13, S - 13); py = clamp(py, 13, S - 13); }
      else if (px < 6 || py < 6 || px > S - 6 || py > S - 6) return;
      g.font = '15px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(emoji, px, py);
    }
    icon(City.GARAGE.x, City.GARAGE.z, '🔧', true);      // workshop
    if (mission) {
      var col = mission.type === 'taxi' && mission.stage === 0 ? '#37d67a'
              : mission.type === 'race' ? '#ff7a28' : '#ffd84d';
      var mx = clamp(C + (mission.x - focus.x) * scale, 10, S - 10);
      var my = clamp(C + (mission.z - focus.z) * scale, 10, S - 10);
      g.strokeStyle = col; g.lineWidth = 2.4;
      g.beginPath(); g.arc(mx, my, 7 + Math.sin(elapsed * 5) * 1.8, 0, 7); g.stroke();
      dot(mission.x, mission.z, col, 4.5);
      if (mission.type === 'taxi' && mission.stage === 0) icon(mission.x, mission.z, '🚕', true);
      if (mission.type === 'race') icon(mission.x, mission.z, '🏁', true);
    }
    // player arrow
    var h = mode === 'foot' ? footHeading : heading;
    g.save(); g.translate(C, C); g.rotate(Math.atan2(Math.sin(h), -Math.cos(h)) + Math.PI);
    g.fillStyle = '#fff'; g.beginPath();
    g.moveTo(0, -9); g.lineTo(6, 7); g.lineTo(0, 3.5); g.lineTo(-6, 7); g.closePath(); g.fill();
    g.restore();
  }

  function updateHud(fSpeed) {
    $('stars').textContent = '★'.repeat(wanted) + '☆'.repeat(5 - wanted);
    $('money').textContent = '$' + money;
    var hf = $('health-fill');
    hf.style.width = heroCar.health + '%';
    hf.style.background = heroCar.health > 55 ? 'linear-gradient(90deg,#37d67a,#a8e063)'
      : (heroCar.health > 28 ? 'linear-gradient(90deg,#f5b041,#ffd84d)' : 'linear-gradient(90deg,#e74c3c,#ff7a28)');
    var kmh = mode === 'car' ? Math.abs(Math.round((fSpeed || 0) * 3.6)) : Math.round(footVel.length() * 3.6);
    $('speed').textContent = kmh;
    var mins = [11 * 60 + 30, 18 * 60 + 45, 22 * 60 + 10][dayMode] + Math.floor(elapsed / 6);
    $('clock').textContent = String(Math.floor(mins / 60) % 24).padStart(2, '0') + ':' +
      String(mins % 60).padStart(2, '0');
    if (mode === 'car') {
      if (inGarage() && !garageOpen) {
        $('prompt').innerHTML = 'Press <b>G</b> to the garage — Repair & paint 🔧';
        $('prompt').classList.remove('hidden');
      } else $('prompt').classList.add('hidden');
    }
    var ring = City.garageRing();
    if (ring) ring.material.opacity = 0.55 + Math.sin(elapsed * 4) * 0.35;
    drawMinimap();
  }

  function animate() {
    requestAnimationFrame(animate);
    var dt = Math.min(clock.getDelta(), 0.05);
    if (running && !paused && !busted && !garageOpen) {
      elapsed += dt;
      saveTimer += dt; if (saveTimer > 2.5) { saveTimer = 0; saveGame(); }
      crashCooldown = Math.max(0, crashCooldown - dt);
      var fSpeed = 0;
      if (transition) updateTransition(dt);
      else if (mode === 'car') fSpeed = updateDriving(dt);
      else if (mode === 'boat') { /* handled in updateWater */ }
      else updateFoot(dt);
      updateTraffic(dt); updatePeds(dt); updatePolice(dt); updateOfficers(dt); updateMission(dt); City.updateBoats(elapsed, dt); updateWater(dt);
      if (mode === 'car' && heroCar.health < 58 && Math.random() < dt * (heroCar.health < 28 ? 22 : 9)) {
        var hood = heroCar.mesh.position.clone().addScaledVector(fwd(heading), heroCar.spec.len * 0.38);
        hood.y = 1.05; puff(hood, 0.7, true);
      }
      smokePool.forEach(function (p) {
        if (p.life <= 0) return;
        p.life -= dt;
        p.s.position.addScaledVector(p.vel, dt);
        var sc = p.s.scale.x + dt * 3.4; p.s.scale.set(sc, sc, 1);
        p.s.material.opacity = Math.max(0, p.life * 0.6);
        if (p.life <= 0) p.s.visible = false;
      });
      skidPool.forEach(function (s) {
        if (s.life <= 0) return;
        s.life -= dt; s.m.material.opacity = clamp(s.life / 7, 0, 1) * 0.62;
        if (s.life <= 0) s.m.visible = false;
      });
      City.updateLights(elapsed);
      if (headlight) {
        var hp = heroCar.mesh.position;
        headlight.position.set(hp.x, 1.1, hp.z);
        var hf = fwd(heading);
        headlight.target.position.set(hp.x + hf.x * 26, 0.2, hp.z + hf.z * 26);
        headlight.intensity = mode === 'car' ? [0, 0.9, 2.4][dayMode] : 0;
      }
      var dNow = City.districtAt(heroCar.mesh.position.x, heroCar.mesh.position.z);
      if (dNow !== curDistrict) {
        if (curDistrict) toast('Entered ' + City.DISTRICT_NAMES[dNow]);
        curDistrict = dNow;
      }
      updateCamera(dt); updateHud(fSpeed);
    } else if (!running) {
      // menu orbit around hero car
      elapsed += dt;
      var t = elapsed * 0.16;
      camera.position.set(heroCar.mesh.position.x + Math.sin(t) * 13, 4.5,
                          heroCar.mesh.position.z + Math.cos(t) * 13);
      camera.lookAt(heroCar.mesh.position.x, 1.2, heroCar.mesh.position.z);
      City.updateLights(elapsed);
      updateTraffic(dt * 0.6); updatePeds(dt * 0.6);
    }
    renderer.render(scene, camera);
  }
  init();
})();
