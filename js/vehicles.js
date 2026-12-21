// Car factory: nicer low-poly models with glass, lights, rims, opening door.
window.Vehicles = (function () {
  var TYPES = {
    sedan:  { label: 'Sedan',        len: 4.6, wid: 1.9, hgt: 0.62, cab: 0.58, top: 46, accel: 17, grip: 7.5 },
    sport:  { label: 'Sports car',       len: 4.5, wid: 2.0, hgt: 0.5,  cab: 0.46, top: 62, accel: 25, grip: 8.5 },
    luxury: { label: 'Luxury Mercedes-style', len: 5.4, wid: 2.02, hgt: 0.5, cab: 0.5, top: 66, accel: 27, grip: 8.8 },
    taxi:   { label: 'Taxi',        len: 4.6, wid: 1.9, hgt: 0.64, cab: 0.6,  top: 44, accel: 16, grip: 7.2 },
    suv:    { label: 'SUV',    len: 4.9, wid: 2.1, hgt: 0.85, cab: 0.72, top: 48, accel: 18, grip: 6.8 },
    pickup: { label: 'Pickup',       len: 5.1, wid: 2.0, hgt: 0.72, cab: 0.66, top: 45, accel: 16, grip: 6.5 },
    van:    { label: 'Van',          len: 5.2, wid: 2.1, hgt: 1.05, cab: 0.85, top: 40, accel: 13, grip: 6.0 },
    police: { label: 'Police',         len: 4.7, wid: 1.95, hgt: 0.64, cab: 0.58, top: 58, accel: 23, grip: 8.2 },
    limo:   { label: 'Luxury limousine', len: 6.9, wid: 2.0, hgt: 0.56, cab: 0.56, top: 52, accel: 18, grip: 7.0 },
    plane:  { label: 'Small plane',  len: 8.5, wid: 2.2, hgt: 1.4, cab: 1.0, top: 95, accel: 22, grip: 3.5 },
    motorcycle: { label: 'Motorcycle', len: 2.3, wid: 0.7,  hgt: 0.5,  cab: 0.4,  top: 60, accel: 30, grip: 6.2 },
    bus:    { label: 'Bus',       len: 10.2, wid: 2.6, hgt: 1.6,  cab: 1.1,  top: 38, accel: 10, grip: 5.2 },
    truck:  { label: 'Truck',          len: 8.6, wid: 2.5,  hgt: 1.1,  cab: 1.0,  top: 40, accel: 11, grip: 5.4 }
  };
  var COLORS = [0xd63c2f, 0x2471c8, 0xf2f3f4, 0x22262e, 0xf5b041, 0x229954, 0x7d3c98,
                0x95a5a6, 0x1abc9c, 0xe67e22, 0x2e4057, 0xc0c8d0];
  var glassMat = null, tyreMat = null, rimMat = null, chromeMat = null;
  function mats() {
    if (glassMat) return;
    glassMat = new THREE.MeshPhongMaterial({ color: 0x2b4a5e, shininess: 180, specular: 0xdff4ff,
      transparent: true, opacity: 0.78 });
    tyreMat = new THREE.MeshLambertMaterial({ color: 0x14161a });
    rimMat = new THREE.MeshPhongMaterial({ color: 0xd8dee6, shininess: 90 });
    chromeMat = new THREE.MeshPhongMaterial({ color: 0xb8c2cc, shininess: 80 });
  }
  var geoCache = {};
  function box(w, h, d, mat, x, y, z) {
    var key = w.toFixed(2) + 'x' + h.toFixed(2) + 'x' + d.toFixed(2);
    if (!geoCache[key]) geoCache[key] = new THREE.BoxGeometry(w, h, d);
    var m = new THREE.Mesh(geoCache[key], mat);
    m.position.set(x, y, z); m.castShadow = true; return m;
  }

  function buildCar(type, color) {
    mats();
    var s = TYPES[type] || TYPES.sedan;
    var paint = new THREE.MeshPhongMaterial({ color: color, shininess: 160, specular: 0xcfe4ff });
    var car = new THREE.Group();
    var body = new THREE.Group(); car.add(body);          // body rolls/pitches separately
    var L = s.len, W = s.wid;
    if (type === 'motorcycle' || type === 'bus' || type === 'truck' || type === 'plane') {
      return buildSpecial(type, s, paint, car, body);
    }

    var lower = box(W, s.hgt, L, paint, 0, 0.42 + s.hgt / 2, 0); body.add(lower);
    var nose = box(W * 0.94, s.hgt * 0.55, 0.7, paint, 0, 0.42 + s.hgt * 0.42, L / 2 + 0.18);
    nose.rotation.x = 0.16; body.add(nose);
    var bumperF = box(W * 0.98, 0.3, 0.28, chromeMat, 0, 0.42, L / 2 + 0.32); body.add(bumperF);
    var bumperR = box(W * 0.98, 0.3, 0.28, chromeMat, 0, 0.42, -L / 2 - 0.1); body.add(bumperR);
    body.add(box(W * 0.7, 0.22, 0.1, new THREE.MeshLambertMaterial({ color: 0x1a1d24 }), 0, 0.62, L / 2 + 0.44)); // grille

    if (type === 'pickup') {
      body.add(box(W * 0.92, s.cab, L * 0.34, glassMat, 0, 0.42 + s.hgt + s.cab / 2 - 0.05, L * 0.16));
      body.add(box(W * 0.96, 0.1, L * 0.4, paint, 0, 0.42 + s.hgt + s.cab + 0.02, L * 0.16));
      body.add(box(W * 0.9, 0.42, L * 0.42, new THREE.MeshLambertMaterial({ color: 0x2c2f36 }),
        0, 0.42 + s.hgt + 0.1, -L * 0.27));              // open bed
    } else if (type === 'van') {
      body.add(box(W * 0.94, s.cab, L * 0.78, paint, 0, 0.42 + s.hgt + s.cab / 2 - 0.08, -L * 0.06));
      body.add(box(W * 0.9, s.cab * 0.55, 0.1, glassMat, 0, 0.42 + s.hgt + s.cab * 0.55, L * 0.34));
      [-1, 1].forEach(function (sd) {
        body.add(box(0.06, s.cab * 0.45, L * 0.5, glassMat, sd * W * 0.48, 0.42 + s.hgt + s.cab * 0.58, -L * 0.1));
      });
    } else {
      var cabZ = type === 'sport' ? -L * 0.06 : 0;
      var cabin = box(W * 0.86, s.cab, L * 0.46, glassMat, 0, 0.42 + s.hgt + s.cab / 2 - 0.04, cabZ);
      body.add(cabin);
      body.add(box(W * 0.88, 0.1, L * 0.48, paint, 0, 0.42 + s.hgt + s.cab + 0.03, cabZ)); // roof
      [-1, 1].forEach(function (sd) {                    // pillars
        body.add(box(0.12, s.cab, 0.14, paint, sd * W * 0.42, 0.42 + s.hgt + s.cab / 2, cabZ + L * 0.22));
        body.add(box(0.12, s.cab, 0.14, paint, sd * W * 0.42, 0.42 + s.hgt + s.cab / 2, cabZ - L * 0.22));
      });
    }
    if (type === 'sport') {                               // spoiler
      body.add(box(W * 0.92, 0.09, 0.5, paint, 0, 1.28, -L / 2 + 0.15));
      [-0.6, 0.6].forEach(function (x) { body.add(box(0.1, 0.34, 0.3, paint, x, 1.08, -L / 2 + 0.15)); });
    }
    if (type === 'taxi') {
      var sign = box(0.9, 0.34, 0.4, new THREE.MeshBasicMaterial({ color: 0xffd84d }), 0, 1.86, 0);
      body.add(sign);
    }
    var lightBar = null;
    if (type === 'police') {
      body.add(box(W * 1.001, 0.34, L * 0.96, new THREE.MeshLambertMaterial({ color: 0xf4f6f8 }), 0, 0.78, 0));
      lightBar = new THREE.Group();
      var red = box(0.62, 0.24, 0.42, new THREE.MeshBasicMaterial({ color: 0xff2a2a }), -0.42, 0, 0);
      var blue = box(0.62, 0.24, 0.42, new THREE.MeshBasicMaterial({ color: 0x2a6bff }), 0.42, 0, 0);
      lightBar.add(red); lightBar.add(blue);
      lightBar.position.set(0, 0.42 + s.hgt + s.cab + 0.22, 0);
      body.add(lightBar);
      car.userData.lights = { red: red, blue: blue };
    }
    // headlights / taillights
    [-1, 1].forEach(function (sd) {
      var hl = box(0.42, 0.2, 0.08, new THREE.MeshBasicMaterial({ color: 0xfff2c0 }), sd * W * 0.32, 0.72, L / 2 + 0.46);
      body.add(hl);
      var tl = box(0.42, 0.18, 0.08, new THREE.MeshBasicMaterial({ color: 0xff3030 }), sd * W * 0.32, 0.74, -L / 2 - 0.22);
      body.add(tl);
      var mirror = box(0.3, 0.16, 0.1, paint, sd * (W / 2 + 0.16), 1.22, L * 0.2);
      body.add(mirror);
    });
    // driver door (opens on enter/exit) — pivot at front edge, left side
    var doorPivot = new THREE.Group();
    doorPivot.position.set(-W / 2 - 0.02, 0.85, L * 0.22);
    var door = box(0.07, 0.78, 1.15, paint, 0, 0, -0.57);
    var doorGlass = box(0.06, 0.44, 1.0, glassMat, 0, 0.58, -0.57);
    doorPivot.add(door); doorPivot.add(doorGlass);
    body.add(doorPivot);


    // ---- realistic detail pass: trim, handles, arches, exhaust, plates ----
    var darkTrim = new THREE.MeshPhongMaterial({ color: 0x11141a, shininess: 60 });
    [-1, 1].forEach(function (sd) {
      body.add(box(0.05, 0.07, L * 0.82, chromeMat, sd * (W / 2 + 0.015), 0.52, 0));        // side chrome strip
      body.add(box(0.06, 0.16, L * 0.7, darkTrim, sd * (W / 2 + 0.01), 0.3, 0));           // side skirt
      [L * 0.08, -L * 0.2].forEach(function (z) {
        body.add(box(0.05, 0.05, 0.3, chromeMat, sd * (W / 2 + 0.03), 0.92, z));          // door handles
      });
      body.add(box(0.05, 0.05, L * 0.44, chromeMat, sd * (W * 0.445), 0.42 + s.hgt + 0.02, cabZ || 0)); // window chrome
      [L / 2 - 0.85, -(L / 2 - 0.85)].forEach(function (z) {                               // wheel arches
        var arch = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.07, 8, 18, Math.PI), darkTrim);
        arch.position.set(sd * (W / 2 - 0.02), 0.4, z); arch.rotation.y = Math.PI / 2;
        arch.castShadow = true; body.add(arch);
      });
      var exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.22, 12), chromeMat);
      exhaust.rotation.x = Math.PI / 2; exhaust.position.set(sd * W * 0.32, 0.3, -L / 2 - 0.28); body.add(exhaust);
    });
    body.add(box(0.62, 0.18, 0.04, new THREE.MeshLambertMaterial({ color: 0xf4f6f8 }), 0, 0.55, L / 2 + 0.5));  // front plate
    body.add(box(0.62, 0.18, 0.04, new THREE.MeshLambertMaterial({ color: 0xf4f6f8 }), 0, 0.58, -L / 2 - 0.26)); // rear plate
    // interior hint through glass: seats + steering wheel
    if (type !== 'van' && type !== 'pickup') {
      var seatMat = new THREE.MeshLambertMaterial({ color: 0x3a2e28 });
      [-0.42, 0.42].forEach(function (x) {
        body.add(box(0.52, 0.62, 0.16, seatMat, x, 0.42 + s.hgt + 0.22, (cabZ || 0) - 0.18));
        body.add(box(0.52, 0.14, 0.5, seatMat, x, 0.42 + s.hgt - 0.02, (cabZ || 0) + 0.05));
      });
      var wheel = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.035, 8, 20), darkTrim);
      wheel.position.set(-0.42, 0.42 + s.hgt + 0.32, (cabZ || 0) + L * 0.17); wheel.rotation.x = -0.5; body.add(wheel);
      body.add(box(W * 0.78, 0.16, 0.34, darkTrim, 0, 0.42 + s.hgt + 0.18, (cabZ || 0) + L * 0.19)); // dash
    }
    if (type === 'luxury' || type === 'limo') {
      // Unmistakable Mercedes-style flagship: huge upright chrome grille,
      // vertical slats, three-point star emblem, long low hood.
      var grilleFrame = box(W * 0.62, 0.58, 0.12, chromeMat, 0, 0.62, L / 2 + 0.46); body.add(grilleFrame);
      var grille = box(W * 0.56, 0.5, 0.13, darkTrim, 0, 0.62, L / 2 + 0.48); body.add(grille);
      for (var gi = -5; gi <= 5; gi++) body.add(box(0.05, 0.48, 0.06, chromeMat, gi * 0.105, 0.62, L / 2 + 0.56));
      body.add(box(W * 0.6, 0.07, 0.07, chromeMat, 0, 0.93, L / 2 + 0.5));
      var star = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.035, 10, 32), chromeMat);
      star.position.set(0, 0.64, L / 2 + 0.6); body.add(star);
      for (var si = 0; si < 3; si++) {
        var spokeStar = box(0.035, 0.3, 0.04, chromeMat, 0, 0.64, L / 2 + 0.6);
        spokeStar.rotation.z = si * Math.PI * 2 / 3; body.add(spokeStar);
      }
      var hoodStar = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.016, 8, 20), chromeMat);
      hoodStar.position.set(0, 1.02, L / 2 + 0.28); body.add(hoodStar);
      [-1, 1].forEach(function (sd) {
        var led = box(0.52, 0.07, 0.06, new THREE.MeshBasicMaterial({ color: 0xd8f4ff }), sd * W * 0.34, 0.84, L / 2 + 0.5);
        led.rotation.y = sd * -0.18; body.add(led);
        var tail = box(0.56, 0.09, 0.06, new THREE.MeshBasicMaterial({ color: 0xff2244 }), sd * W * 0.33, 0.86, -L / 2 - 0.25);
        body.add(tail);
      });
      body.add(box(W * 0.82, 0.06, L * 0.34, glassMat, 0, 0.42 + s.hgt + s.cab + 0.1, cabZ)); // panoramic roof
      [-1, 1].forEach(function (sd) {
        body.add(box(0.05, 0.06, L * 0.5, chromeMat, sd * (W * 0.45), 0.42 + s.hgt + s.cab + 0.02, cabZ)); // chrome window trim
        [-0.14, 0.14].forEach(function (off) {  // quad exhaust tips
          var tip = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.24, 12), chromeMat);
          tip.rotation.x = Math.PI / 2; tip.position.set(sd * W * 0.34 + off, 0.3, -L / 2 - 0.3); body.add(tip);
        });
        var drl = box(0.58, 0.05, 0.05, new THREE.MeshBasicMaterial({ color: 0xbfeaff }), sd * W * 0.35, 0.76, L / 2 + 0.54);
        drl.rotation.y = sd * -0.15; body.add(drl);
      });
      var hood = box(W * 0.9, 0.08, L * 0.3, paint, 0, 0.42 + s.hgt + 0.04, L * 0.32); hood.rotation.x = 0.045; body.add(hood);
    }
    // wheels with rims + spokes
    var wheels = [], steerWheels = [];
    var wheelGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.3, 18);
    var rimGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.32, 12);
    [[-1, 1], [1, 1], [-1, -1], [1, -1]].forEach(function (p) {
      var pivot = new THREE.Group();
      pivot.position.set(p[0] * (W / 2 - 0.08), 0.38, p[1] * (L / 2 - 0.85));
      var spin = new THREE.Group(); pivot.add(spin);
      var tyre = new THREE.Mesh(wheelGeo, tyreMat);
      tyre.rotation.z = Math.PI / 2; tyre.castShadow = true; spin.add(tyre);
      var rim = new THREE.Mesh(rimGeo, rimMat); rim.rotation.z = Math.PI / 2; spin.add(rim);
      for (var k = 0; k < (type === 'luxury' ? 5 : 3); k++) {
        var spoke = box(0.34, 0.09, 0.4, rimMat, 0, 0, 0);
        spoke.rotation.x = k * Math.PI / (type === 'luxury' ? 5 : 3); spin.add(spoke);
      }
      car.add(pivot); wheels.push(spin);
      if (p[1] > 0) steerWheels.push(pivot);
    });

    car.userData.spec = s; car.userData.type = type; car.userData.body = body;
    car.userData.wheels = wheels; car.userData.steerWheels = steerWheels; car.userData.paint = paint;
    car.userData.door = doorPivot; car.userData.radius = L * 0.52;
    return car;
  }
  function wheelSet(car, positions, r, wdt) {
    var wheels = [], steerWheels = [];
    var tyreGeo = new THREE.CylinderGeometry(r, r, wdt, 16);
    var rimGeo = new THREE.CylinderGeometry(r * 0.55, r * 0.55, wdt + 0.02, 10);
    positions.forEach(function (p) {
      var pivot = new THREE.Group(); pivot.position.set(p[0], r, p[1]);
      var spin = new THREE.Group(); pivot.add(spin);
      var tyre = new THREE.Mesh(tyreGeo, tyreMat); tyre.rotation.z = Math.PI / 2; tyre.castShadow = true; spin.add(tyre);
      var rim = new THREE.Mesh(rimGeo, rimMat); rim.rotation.z = Math.PI / 2; spin.add(rim);
      car.add(pivot); wheels.push(spin);
      if (p[1] > 0) steerWheels.push(pivot);
    });
    return { wheels: wheels, steerWheels: steerWheels };
  }
  function buildSpecial(type, s, paint, car, body) {
    var L = s.len, W = s.wid, dark = new THREE.MeshLambertMaterial({ color: 0x1a1d24 });
    var doorPivot = new THREE.Group(); body.add(doorPivot);
    if (type === 'motorcycle') {
      var frame = box(0.34, 0.42, 1.7, paint, 0, 0.62, -0.05); frame.rotation.x = 0.06; body.add(frame);
      var tank = box(0.44, 0.34, 0.72, paint, 0, 0.92, 0.28); tank.rotation.x = -0.18; body.add(tank);
      body.add(box(0.4, 0.14, 0.85, dark, 0, 0.95, -0.45));                    // seat
      var fork = box(0.1, 1.15, 0.1, chromeMat, 0, 0.72, 0.98); fork.rotation.x = 0.42; body.add(fork);
      body.add(box(0.72, 0.07, 0.07, dark, 0, 1.22, 0.72));                    // handlebar
      body.add(box(0.3, 0.24, 0.1, new THREE.MeshBasicMaterial({ color: 0xfff2c0 }), 0, 1.02, 1.02));
      body.add(box(0.26, 0.12, 0.08, new THREE.MeshBasicMaterial({ color: 0xff3030 }), 0, 0.88, -1.02));
      var exhaust = box(0.13, 0.13, 0.95, chromeMat, 0.26, 0.42, -0.45); body.add(exhaust);
      if (window.People) {                                                     // rider, shown while ridden
        var rider = window.People.buildPerson({ shirt: 0x22262e, pants: 0x1f2a44, cap: 0xd63c2f });
        rider.position.set(0, 0.72, -0.32); rider.rotation.x = 0.34; rider.visible = false;
        body.add(rider); car.userData.rider = rider;
      }
      var mw = wheelSet(car, [[0, 1.0], [0, -0.95]], 0.37, 0.16);
      car.userData.wheels = mw.wheels; car.userData.steerWheels = mw.steerWheels;
    } else if (type === 'bus') {
      body.add(box(W, 2.5, L, paint, 0, 1.75, 0));
      body.add(box(W * 1.01, 0.95, L * 0.94, glassMat, 0, 2.35, -0.1));        // window band
      body.add(box(W * 0.92, 0.8, 0.1, glassMat, 0, 2.2, L / 2 + 0.02));       // windshield
      body.add(box(W * 0.98, 0.4, 0.24, chromeMat, 0, 0.55, L / 2 + 0.1));
      body.add(box(W * 0.98, 0.4, 0.24, chromeMat, 0, 0.55, -L / 2 - 0.1));
      [-1, 1].forEach(function (sd) {
        body.add(box(0.5, 0.3, 0.08, new THREE.MeshBasicMaterial({ color: 0xfff2c0 }), sd * W * 0.34, 0.95, L / 2 + 0.06));
        body.add(box(0.5, 0.3, 0.08, new THREE.MeshBasicMaterial({ color: 0xff3030 }), sd * W * 0.34, 0.95, -L / 2 - 0.06));
      });
      var bw = wheelSet(car, [[-1.15, 3.4], [1.15, 3.4], [-1.15, -3.4], [1.15, -3.4]], 0.52, 0.36);
      car.userData.wheels = bw.wheels; car.userData.steerWheels = bw.steerWheels;
    } else if (type === 'plane') {
      var fus = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 0.75, 8.2, 18), paint);
      fus.rotation.x = Math.PI / 2; fus.position.y = 1.75; fus.castShadow = true; body.add(fus);
      var noseC = new THREE.Mesh(new THREE.SphereGeometry(1.02, 16, 12), paint);
      noseC.position.set(0, 1.75, 4.05); body.add(noseC);
      body.add(box(1.5, 0.75, 1.5, glassMat, 0, 2.35, 2.9));                       // cockpit
      for (var wi = 0; wi < 6; wi++) [-1, 1].forEach(function (sd) {
        body.add(box(0.06, 0.42, 0.55, glassMat, sd * 1.02, 2.05, 1.6 - wi * 0.95)); // windows
      });
      var wing = box(11.5, 0.16, 1.7, paint, 0, 1.35, 0.2); body.add(wing);
      [-1, 1].forEach(function (sd) {
        var eng = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.46, 1.7, 14), chromeMat);
        eng.rotation.x = Math.PI / 2; eng.position.set(sd * 2.9, 1.05, 0.85); body.add(eng);
        body.add(box(0.08, 0.5, 0.9, paint, sd * 5.7, 1.62, 0.2));                 // winglets
      });
      var tailFin = box(0.16, 2.3, 1.7, paint, 0, 3.15, -3.75); tailFin.rotation.x = -0.25; body.add(tailFin);
      body.add(box(4.4, 0.14, 1.15, paint, 0, 2.25, -3.9));                        // tailplane
      body.add(box(2.14, 0.4, 5.6, new THREE.MeshLambertMaterial({ color: 0x1c4e80 }), 0, 1.18, -0.4)); // livery stripe
      var pw = wheelSet(car, [[0, 3.1], [-1.05, -0.5], [1.05, -0.5]], 0.42, 0.3);
      car.userData.wheels = pw.wheels; car.userData.steerWheels = pw.steerWheels;
    } else { // truck: cab + cargo box
      body.add(box(W * 0.96, 1.9, 2.0, paint, 0, 1.45, L / 2 - 1.15));
      body.add(box(W * 0.88, 0.85, 0.1, glassMat, 0, 1.95, L / 2 - 0.12));
      body.add(box(W, 2.7, L * 0.66, new THREE.MeshLambertMaterial({ color: 0xeef1f4 }), 0, 1.95, -L * 0.15));
      body.add(box(W * 1.01, 0.5, L * 0.66, paint, 0, 0.85, -L * 0.15));
      body.add(box(W * 0.98, 0.4, 0.24, chromeMat, 0, 0.55, L / 2 + 0.05));
      [-1, 1].forEach(function (sd) {
        body.add(box(0.5, 0.3, 0.08, new THREE.MeshBasicMaterial({ color: 0xfff2c0 }), sd * W * 0.34, 0.95, L / 2 - 0.1));
        body.add(box(0.5, 0.3, 0.08, new THREE.MeshBasicMaterial({ color: 0xff3030 }), sd * W * 0.34, 0.95, -L / 2 - 0.02));
      });
      var tw = wheelSet(car, [[-1.1, 3.2], [1.1, 3.2], [-1.1, -2.6], [1.1, -2.6], [-1.1, -3.8], [1.1, -3.8]], 0.52, 0.36);
      car.userData.wheels = tw.wheels; car.userData.steerWheels = tw.steerWheels;
    }
    car.userData.spec = s; car.userData.type = type; car.userData.body = body;
    car.userData.door = doorPivot; car.userData.radius = L * 0.52;
    car.userData.paint = paint;
    return car;
  }
  return { buildCar: buildCar, TYPES: TYPES, COLORS: COLORS };
})();
