// City construction: asphalt streets, sidewalks, buildings, lights, props.
window.City = (function () {
  var TILE = 78, ROAD_W = 20, HALF = 3;           // roads at multiples of TILE
  var EXTENT = TILE * HALF + 60;
  var colliders = [], trafficLights = [], lampGlows = [], boats = [], ambientPlanes = [], skyUniforms = null, hemiLight = null, sunLight = null, sceneRef = null;
  var GARAGE = { x: 34, z: 34, r: 10.5 }, garageRing = null;
  var SHOPS = ['Nile Cafe', 'Al Sham Restaurant', 'Al Noor Pharmacy', 'Supermarket', 'Oriental Sweets',
               'City Library', 'Power Gym', 'Mobile Shop', 'Local Bakery', 'Sunset Cafe'];
  var seed = 42;
  function rnd() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
  function pick(a) { return a[Math.floor(rnd() * a.length)]; }
  // City districts by position: glass downtown, beach boulevard east,
  // quiet residential west, mixed blocks in between.
  function districtAt(x, z) {
    if (Math.hypot(x, z) < 118) return 'downtown';
    if (x > 108) return 'beach';
    if (x < -108) return 'residential';
    return 'mixed';
  }
  var DISTRICT_NAMES = { downtown: 'Downtown 🏙️', beach: 'Corniche & Beach 🏖️',
                         residential: 'Residential District 🏡', mixed: 'City District' };

  function canvasTex(w, h, draw) {
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    var t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
    return t;
  }
  function asphaltTexture() {
    return canvasTex(256, 256, function (g, w, h) {
      g.fillStyle = '#2b2e36'; g.fillRect(0, 0, w, h);
      for (var i = 0; i < 2600; i++) {
        g.fillStyle = 'rgba(' + (140 + Math.random() * 80) + ',' + (140 + Math.random() * 80) + ',150,' + (Math.random() * 0.14) + ')';
        g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
      }
      g.fillStyle = 'rgba(0,0,0,.18)';
      g.fillRect(28, 0, 44, h); g.fillRect(w - 72, 0, 44, h);        // tyre-polished lanes
      g.fillStyle = '#e8e4d8'; g.fillRect(6, 0, 5, h); g.fillRect(w - 11, 0, 5, h); // edge lines
      g.fillStyle = '#f5c542'; g.fillRect(w / 2 - 3, 18, 6, 92);    // centre dash
    });
  }
  function sidewalkTexture() {
    return canvasTex(256, 256, function (g, w, h) {
      g.fillStyle = '#8d929e'; g.fillRect(0, 0, w, h);
      for (var i = 0; i < 1400; i++) {
        g.fillStyle = 'rgba(60,64,74,' + Math.random() * 0.16 + ')';
        g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
      }
      g.strokeStyle = 'rgba(40,44,54,.55)'; g.lineWidth = 3;
      for (var x = 0; x <= w; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
      for (var y = 0; y <= h; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    });
  }
  function facadeTexture(base, litRatio) {
    return canvasTex(256, 384, function (g, w, h) {
      g.fillStyle = base; g.fillRect(0, 0, w, h);
      var grad = g.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, 'rgba(255,255,255,.28)'); grad.addColorStop(1, 'rgba(20,60,110,.18)');
      g.fillStyle = grad; g.fillRect(0, 0, w, h);
      for (var y = 18; y < h - 30; y += 42) for (var x = 16; x < w - 26; x += 40) {
        var lit = Math.random() < litRatio;
        g.fillStyle = lit ? '#ffffff' : (Math.random() < 0.5 ? '#2e6ea8' : '#4d94c9');
        g.fillRect(x, y, 26, 30);
        g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(x, y, 26, 4);
        g.strokeStyle = 'rgba(0,0,0,.5)'; g.strokeRect(x, y, 26, 30);
      }
    });
  }
  function signTexture(text, bg) {
    var c = document.createElement('canvas'); c.width = 512; c.height = 96;
    var g = c.getContext('2d');
    g.fillStyle = bg; g.fillRect(0, 0, 512, 96);
    g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 5; g.strokeRect(6, 6, 500, 84);
    g.fillStyle = '#fff'; g.font = 'bold 46px Tahoma, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, 256, 52);
    return new THREE.CanvasTexture(c);
  }
  function glowTexture() {
    var c = document.createElement('canvas'); c.width = c.height = 128;
    var g = c.getContext('2d');
    var grad = g.createRadialGradient(64, 64, 2, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255,220,160,.95)'); grad.addColorStop(0.35, 'rgba(255,190,110,.4)');
    grad.addColorStop(1, 'rgba(255,180,90,0)');
    g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  }

  function build(scene) {
    // Sky dome with sunset gradient + fog
    sceneRef = scene;
    skyUniforms = { top: { value: new THREE.Color(0x1f73f2) },
                    mid: { value: new THREE.Color(0x73b8ff) },
                    low: { value: new THREE.Color(0xd1ebff) } };
    var sky = new THREE.Mesh(new THREE.SphereGeometry(900, 24, 14), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyUniforms,
      vertexShader: 'varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 mid; uniform vec3 low; varying vec3 vP;' +
        ' void main(){ float h=normalize(vP).y;' +
        ' vec3 c=h>0.22?mix(mid,top,smoothstep(.22,.75,h)):mix(low,mid,smoothstep(-.05,.22,h));' +
        ' gl_FragColor=vec4(c,1.0); }'
    }));
    scene.add(sky);
    scene.fog = new THREE.Fog(0xbfe0f7, 220, 780);

    var hemi = new THREE.HemisphereLight(0xcfe8ff, 0x8a9a7a, 0.95); scene.add(hemi); hemiLight = hemi;
    var sun = new THREE.DirectionalLight(0xfff3dd, 1.55);
    sun.position.set(-140, 230, -90); sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -160; sun.shadow.camera.right = 160;
    sun.shadow.camera.top = 160; sun.shadow.camera.bottom = -160;
    sun.shadow.camera.far = 600; sun.shadow.bias = -0.0006;
    scene.add(sun); scene.add(sun.target); sunLight = sun;

    // Base ground (dark earth between blocks)
    var ground = new THREE.Mesh(new THREE.PlaneGeometry(EXTENT * 2 + 400, EXTENT * 2 + 400),
      new THREE.MeshLambertMaterial({ color: 0x9aa48e }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = -0.05; ground.receiveShadow = true;
    scene.add(ground);

    var asphalt = asphaltTexture();
    var roadMat = new THREE.MeshLambertMaterial({ map: asphalt });
    var walkTex = sidewalkTexture(); walkTex.repeat.set(7, 7);
    var walkMat = new THREE.MeshLambertMaterial({ map: walkTex });
    var curbMat = new THREE.MeshLambertMaterial({ color: 0x6d7280 });

    // Roads (both axes) + intersections
    for (var i = -HALF; i <= HALF; i++) {
      [0, 1].forEach(function (axis) {
        var tex = asphalt.clone(); tex.needsUpdate = true; tex.repeat.set(1, EXTENT * 2 / TILE);
        var road = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_W, EXTENT * 2),
          new THREE.MeshLambertMaterial({ map: tex }));
        road.rotation.x = -Math.PI / 2;
        if (axis === 0) { road.position.set(i * TILE, 0.01, 0); }
        else { road.rotation.z = Math.PI / 2; road.position.set(0, 0.012, i * TILE); }
        road.receiveShadow = true; scene.add(road);
      });
    }
    // Crosswalks at every intersection
    var stripeMat = new THREE.MeshBasicMaterial({ color: 0xe9e6da, transparent: true, opacity: 0.85 });
    var stripeGeo = new THREE.PlaneGeometry(1.1, 3.4);
    for (var ix = -HALF; ix <= HALF; ix++) for (var iz = -HALF; iz <= HALF; iz++) {
      for (var s = 0; s < 4; s++) {
        var ang = s * Math.PI / 2;
        for (var k = -2; k <= 2; k++) {
          var stripe = new THREE.Mesh(stripeGeo, stripeMat);
          stripe.rotation.x = -Math.PI / 2; stripe.rotation.z = ang;
          var off = ROAD_W / 2 + 2.2;
          stripe.position.set(
            ix * TILE + Math.sin(ang) * off + Math.cos(ang) * k * 2.6, 0.03,
            iz * TILE + Math.cos(ang) * off - Math.sin(ang) * k * 2.6);
          scene.add(stripe);
        }
      }
    }

    // Blocks: sidewalk slab + buildings + shops + trees
    var facadeMats = ['#7fb6d9', '#eef1f4', '#5f97c4', '#f4f1ea', '#8fc3e2', '#e8ecf0'].map(function (c) {
      return new THREE.MeshLambertMaterial({ map: facadeTexture(c, 0.06) });
    });
    var roofMat = new THREE.MeshLambertMaterial({ color: 0x2e3242 });
    var glassMats = ['#3d7ea6', '#2e6ea8', '#5b9bc4', '#35708f'].map(function (c) {
      return new THREE.MeshPhongMaterial({ map: facadeTexture(c, 0.22), shininess: 110, specular: 0xcfe8ff });
    });
    var beachMats = ['#fdf6ec', '#f7ead2', '#eef6f7', '#fbe9d7'].map(function (c) {
      return new THREE.MeshLambertMaterial({ map: facadeTexture(c, 0.03) });
    });
    var houseMats = ['#f6e3c5', '#f3d9cf', '#dcead2', '#f9efc9', '#e8ddf2'].map(function (c) {
      return new THREE.MeshLambertMaterial({ map: facadeTexture(c, 0.02) });
    });
    var houseRoofMats = [0xb5533c, 0x8c4a32, 0x6e5a4e, 0xa03d2d].map(function (c) {
      return new THREE.MeshLambertMaterial({ color: c });
    });
    var sandMat = new THREE.MeshLambertMaterial({ color: 0xeed9a4 });
    var lawnMat = new THREE.MeshLambertMaterial({ color: 0x7fae62 });
    var trunkMat = new THREE.MeshLambertMaterial({ color: 0x5a4030 });
    var leafMats = [0x2e6b34, 0x38763c, 0x2a5d3a].map(function (c) { return new THREE.MeshLambertMaterial({ color: c }); });
    var glowTex = glowTexture();
    var poleMat = new THREE.MeshLambertMaterial({ color: 0x39404e });

    for (var bx = -HALF; bx < HALF; bx++) for (var bz = -HALF; bz < HALF; bz++) {
      var cx = (bx + 0.5) * TILE, cz = (bz + 0.5) * TILE, block = TILE - ROAD_W;
      var district = districtAt(cx, cz);
      var slab = new THREE.Mesh(new THREE.BoxGeometry(block, 0.35, block),
        district === 'beach' ? sandMat : (district === 'residential' ? lawnMat : walkMat));
      slab.position.set(cx, 0.17, cz); slab.receiveShadow = true; scene.add(slab);
      var curb = new THREE.Mesh(new THREE.BoxGeometry(block + 0.7, 0.22, block + 0.7), curbMat);
      curb.position.set(cx, 0.08, cz); scene.add(curb);

      if (bx === 0 && bz === 0) {           // the workshop block, near spawn
        var gBody = new THREE.Mesh(new THREE.BoxGeometry(38, 10, 18),
          new THREE.MeshLambertMaterial({ color: 0xd8dee6 }));
        gBody.position.set(46, 5.3, 56); gBody.castShadow = true; gBody.receiveShadow = true; scene.add(gBody);
        var gRoof = new THREE.Mesh(new THREE.BoxGeometry(40, 0.8, 20),
          new THREE.MeshLambertMaterial({ color: 0xb03a2e }));
        gRoof.position.set(46, 10.7, 56); scene.add(gRoof);
        var gSign = new THREE.Mesh(new THREE.PlaneGeometry(30, 4.4),
          new THREE.MeshBasicMaterial({ map: signTexture('Repair & Paint Garage 🔧', '#7d2a1e') }));
        gSign.position.set(46, 8.6, 46.8); gSign.rotation.y = Math.PI; scene.add(gSign);
        [-11, 0, 11].forEach(function (off) {   // open bays
          var bay = new THREE.Mesh(new THREE.PlaneGeometry(8.5, 6.4),
            new THREE.MeshBasicMaterial({ color: 0x14181f }));
          bay.position.set(46 + off, 3.4, 46.9); bay.rotation.y = Math.PI; scene.add(bay);
        });
        colliders.push({ minX: 27, maxX: 65, minZ: 47, maxZ: 65 });
        garageRing = new THREE.Mesh(new THREE.RingGeometry(GARAGE.r - 1.1, GARAGE.r, 40),
          new THREE.MeshBasicMaterial({ color: 0xffb84d, transparent: true, opacity: 0.85, side: THREE.DoubleSide }));
        garageRing.rotation.x = -Math.PI / 2;
        garageRing.position.set(GARAGE.x, 0.42, GARAGE.z); scene.add(garageRing);
        var gPole = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 7, 6), poleMat);
        gPole.position.set(16, 3.5, 16); scene.add(gPole);
        var gFlag = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 2.2),
          new THREE.MeshBasicMaterial({ map: signTexture('Garage 🔧', '#b03a2e'), side: THREE.DoubleSide }));
        gFlag.position.set(16, 6.6, 16); scene.add(gFlag);
        continue;
      }

      var lots = rnd() < 0.45 ? [[0, 0, block - 14, block - 14]]
        : [[-block / 4, -block / 4, block / 2 - 6, block / 2 - 6], [block / 4, -block / 4, block / 2 - 6, block / 2 - 6],
           [-block / 4, block / 4, block / 2 - 6, block / 2 - 6], [block / 4, block / 4, block / 2 - 6, block / 2 - 6]];
      lots.forEach(function (lot) {
        if (rnd() < 0.12) return; // empty lot / parking
        var w = lot[2], d = lot[3], hgt, pool;
        if (district === 'downtown') { hgt = 52 + rnd() * 48; pool = glassMats; w *= 0.82; d *= 0.82; }
        else if (district === 'beach') { hgt = 9 + rnd() * 13; pool = beachMats; }
        else if (district === 'residential') { hgt = 5.5 + rnd() * 3.5; pool = houseMats; w *= 0.78; d *= 0.78; }
        else { hgt = 16 + rnd() * 40; pool = facadeMats; }
        var mats = [pick(pool), pick(pool), roofMat, roofMat, pick(pool), pick(pool)];
        var b = new THREE.Mesh(new THREE.BoxGeometry(w, hgt, d), mats);
        b.position.set(cx + lot[0], hgt / 2 + 0.35, cz + lot[1]);
        b.castShadow = true; b.receiveShadow = true; scene.add(b);
        colliders.push({ minX: b.position.x - w / 2, maxX: b.position.x + w / 2,
                         minZ: b.position.z - d / 2, maxZ: b.position.z + d / 2 });
        if (district === 'residential') {           // pitched house roof
          var roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.72, 3.2, 4), pick(houseRoofMats));
          roof.position.set(b.position.x, hgt + 1.9, b.position.z);
          roof.rotation.y = Math.PI / 4; roof.scale.set(w / Math.max(w, d), 1, d / Math.max(w, d));
          roof.castShadow = true; scene.add(roof);
        }
        if (district === 'downtown' && hgt > 78) {  // tower spire + beacon
          var spire = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.5, 12, 6), poleMat);
          spire.position.set(b.position.x, hgt + 6.3, b.position.z); scene.add(spire);
          var beacon = new THREE.Mesh(new THREE.SphereGeometry(0.55, 8, 8),
            new THREE.MeshBasicMaterial({ color: 0xff4040 }));
          beacon.position.set(b.position.x, hgt + 12.4, b.position.z); scene.add(beacon);
        }
        // rooftop props
        var ac = new THREE.Mesh(new THREE.BoxGeometry(3, 1.6, 3), poleMat);
        ac.position.set(b.position.x + (rnd() - 0.5) * w * 0.5, hgt + 1.1, b.position.z + (rnd() - 0.5) * d * 0.5);
        scene.add(ac);
        if (rnd() < 0.5) {
          var tank = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.7, 3, 10),
            new THREE.MeshLambertMaterial({ color: 0x7a6a55 }));
          tank.position.set(b.position.x - w * 0.28, hgt + 1.9, b.position.z + d * 0.26);
          scene.add(tank);
        }
        // storefront sign + awning facing nearest road
        if (rnd() < 0.62) {
          var side = Math.floor(rnd() * 4), ang2 = side * Math.PI / 2;
          var sign = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(w, d) * 0.8, 2.6),
            new THREE.MeshBasicMaterial({ map: signTexture(pick(SHOPS),
              pick(['#b03a2e', '#1a5276', '#7d3c98', '#b7950b', '#117864', '#935116'])) }));
          var dist = (side % 2 === 0 ? d : w) / 2 + 0.15;
          sign.position.set(b.position.x + Math.sin(ang2) * dist, 4.6, b.position.z + Math.cos(ang2) * dist);
          sign.rotation.y = ang2; scene.add(sign);
          var awning = new THREE.Mesh(new THREE.BoxGeometry(Math.min(w, d) * 0.8, 0.18, 2.4),
            new THREE.MeshLambertMaterial({ color: pick([0xc0392b, 0x2471a3, 0x229954, 0xd4ac0d]) }));
          awning.position.set(b.position.x + Math.sin(ang2) * (dist + 1.1), 3.1,
                              b.position.z + Math.cos(ang2) * (dist + 1.1));
          awning.rotation.y = ang2; awning.rotation.x = 0.28; scene.add(awning);
        }
      });

      // trees on sidewalk corners
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (c) {
        if (rnd() < 0.25) return;
        var tx = cx + c[0] * (block / 2 - 2.4), tz = cz + c[1] * (block / 2 - 2.4);
        var trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 2.6, 6), trunkMat);
        trunk.position.set(tx, 1.6, tz); trunk.castShadow = true; scene.add(trunk);
        for (var s2 = 0; s2 < 3; s2++) {
          var ball = new THREE.Mesh(new THREE.SphereGeometry(1.7 - s2 * 0.35, 8, 7), pick(leafMats));
          ball.position.set(tx + (rnd() - 0.5) * 1.2, 3.6 + s2 * 0.95, tz + (rnd() - 0.5) * 1.2);
          ball.castShadow = true; scene.add(ball);
        }
        colliders.push({ minX: tx - 0.4, maxX: tx + 0.4, minZ: tz - 0.4, maxZ: tz + 0.4 });
      });
    }

    function palm(x, z, scale) {
      var g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(scale || 1);
      var lean = (rnd() - 0.5) * 0.14;
      for (var seg = 0; seg < 5; seg++) {
        var trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.3 - seg * 0.035, 0.36 - seg * 0.035, 1.9, 7), trunkMat);
        trunk.position.set(Math.sin(lean) * seg * 1.75, 0.95 + seg * 1.82, 0);
        trunk.rotation.z = lean; trunk.castShadow = true; g.add(trunk);
      }
      var topX = Math.sin(lean) * 8.6, topY = 9.4;
      for (var f = 0; f < 9; f++) {
        var frond = new THREE.Group();
        frond.position.set(topX, topY, 0); frond.rotation.y = f / 9 * Math.PI * 2;
        var leaf = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.05, 3.6), pick(leafMats));
        leaf.position.set(0, 0.55, 1.7); leaf.rotation.x = 0.5; leaf.castShadow = true;
        var tip = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.05, 2.2), pick(leafMats));
        tip.position.set(0, -0.15, 3.9); tip.rotation.x = 1.05; tip.castShadow = true;
        frond.add(leaf); frond.add(tip); g.add(frond);
      }
      scene.add(g);
      colliders.push({ minX: x - 0.45, maxX: x + 0.45, minZ: z - 0.45, maxZ: z + 0.45 });
    }
    // Palm-lined medians down the middle of every boulevard
    var medianMat = new THREE.MeshLambertMaterial({ color: 0x5d8a4a });
    var medianCurb = new THREE.MeshLambertMaterial({ color: 0xd8dce2 });
    for (var mi = -HALF; mi <= HALF; mi++) {
      [0, 1].forEach(function (axis) {
        for (var seg = -HALF; seg < HALF; seg++) {
          var mid = (seg + 0.5) * TILE, len = TILE - ROAD_W - 4;
          var strip = new THREE.Mesh(new THREE.BoxGeometry(axis === 0 ? 2.6 : len, 0.42, axis === 0 ? len : 2.6), medianMat);
          strip.position.set(axis === 0 ? mi * TILE : mid, 0.21, axis === 0 ? mid : mi * TILE);
          strip.receiveShadow = true; scene.add(strip);
          var edge = new THREE.Mesh(new THREE.BoxGeometry(axis === 0 ? 3.1 : len, 0.2, axis === 0 ? len : 3.1), medianCurb);
          edge.position.set(strip.position.x, 0.1, strip.position.z); scene.add(edge);
          colliders.push({ minX: strip.position.x - (axis === 0 ? 1.3 : len / 2),
                           maxX: strip.position.x + (axis === 0 ? 1.3 : len / 2),
                           minZ: strip.position.z - (axis === 0 ? len / 2 : 1.3),
                           maxZ: strip.position.z + (axis === 0 ? len / 2 : 1.3) });
          for (var pp = -1; pp <= 1; pp++) {
            var along = mid + pp * (len / 3.2);
            palm(axis === 0 ? mi * TILE : along, axis === 0 ? along : mi * TILE, 0.92 + rnd() * 0.3);
          }
        }
      });
    }
    for (var pi = -HALF; pi <= HALF; pi++) for (var pj = -4; pj <= 4; pj++) {
      if ((pi + pj) % 2 === 0) continue;
      palm(pi * TILE + ROAD_W / 2 + 2.6, pj * TILE / 1.45, 0.85 + rnd() * 0.3);
      palm(pj * TILE / 1.45, pi * TILE - ROAD_W / 2 - 2.6, 0.85 + rnd() * 0.3);
    }

    // Beach + sea along the east edge, umbrellas on the sand
    var sand = new THREE.Mesh(new THREE.PlaneGeometry(46, EXTENT * 2),
      new THREE.MeshLambertMaterial({ color: 0xf2dfae }));
    sand.rotation.x = -Math.PI / 2; sand.position.set(EXTENT - 42, 0.02, 0);
    sand.receiveShadow = true; scene.add(sand);
    var sea = new THREE.Mesh(new THREE.PlaneGeometry(520, EXTENT * 2 + 500),
      new THREE.MeshPhongMaterial({ color: 0x1a7fb8, shininess: 160, specular: 0xbfe8ff, transparent: true, opacity: 0.92 }));
    sea.rotation.x = -Math.PI / 2; sea.position.set(EXTENT + 238, 0.06, 0); scene.add(sea);
    var umbMats = [0xe74c3c, 0xf39c12, 0x16a085, 0x2980b9].map(function (c) {
      return new THREE.MeshLambertMaterial({ color: c });
    });
    for (var ui = 0; ui < 26; ui++) {
      var ux = EXTENT - 58 + rnd() * 34, uz = (rnd() - 0.5) * EXTENT * 1.7;
      var upole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 2.6, 5), poleMat);
      upole.position.set(ux, 1.3, uz); scene.add(upole);
      var umb = new THREE.Mesh(new THREE.ConeGeometry(2.1, 0.8, 8), pick(umbMats));
      umb.position.set(ux, 2.8, uz); umb.castShadow = true; scene.add(umb);
      if (ui % 2 === 0) palm(ux - 4 - rnd() * 6, uz + 3, 0.9 + rnd() * 0.35);
    }

    // Street lights along roads
    var lampMat = new THREE.MeshBasicMaterial({ color: 0xffe2b0 });
    var lampPoleGeo = new THREE.CylinderGeometry(0.14, 0.18, 7.5, 6);
    var lampBulbGeo = new THREE.SphereGeometry(0.42, 8, 8);
    for (var li = -HALF; li <= HALF; li++) for (var lj = -4; lj <= 4; lj++) {
      if ((li + lj) % 2 !== 0) continue;
      [[li * TILE + ROAD_W / 2 + 1, lj * TILE / 1.35], [lj * TILE / 1.35, li * TILE + ROAD_W / 2 + 1]].forEach(function (p) {
        var pole = new THREE.Mesh(lampPoleGeo, poleMat);
        pole.position.set(p[0], 3.75, p[1]); scene.add(pole);
        var bulb = new THREE.Mesh(lampBulbGeo, lampMat);
        bulb.position.set(p[0], 7.6, p[1]); scene.add(bulb);
        var glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true,
          opacity: 0.18, depthWrite: false }));
        glow.scale.set(7, 7, 1); glow.position.copy(bulb.position); scene.add(glow);
        lampGlows.push(glow);
      });
    }

    // Traffic lights at inner intersections
    for (var tx2 = -2; tx2 <= 2; tx2++) for (var tz2 = -2; tz2 <= 2; tz2++) {
      var px = tx2 * TILE + ROAD_W / 2 + 1.4, pz = tz2 * TILE + ROAD_W / 2 + 1.4;
      var pole2 = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 6, 6), poleMat);
      pole2.position.set(px, 3, pz); scene.add(pole2);
      var box = new THREE.Mesh(new THREE.BoxGeometry(0.8, 2.1, 0.8),
        new THREE.MeshLambertMaterial({ color: 0x22262e }));
      box.position.set(px, 6.4, pz); scene.add(box);
      var lamps = [0xff4040, 0xffc040, 0x40e070].map(function (col, idx) {
        var lamp = new THREE.Mesh(new THREE.SphereGeometry(0.27, 10, 10),
          new THREE.MeshBasicMaterial({ color: 0x333333 }));
        lamp.position.set(px, 7.05 - idx * 0.65, pz - 0.45); scene.add(lamp);
        lamp.userData.col = col; return lamp;
      });
      trafficLights.push({ lamps: lamps, phase: (tx2 + tz2) % 2 === 0 ? 0 : 5 });
    }

    // ---- outdoor cafe seating rows along a boulevard ----
    var tableMat = new THREE.MeshLambertMaterial({ color: 0xf4f1ea });
    for (var ci = 0; ci < 14; ci++) {
      var cxp = ROAD_W / 2 + 4.2, czp = -150 + ci * 22;
      var table = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.1, 12), tableMat);
      table.position.set(cxp, 0.85, czp); table.castShadow = true; scene.add(table);
      var leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.85, 6), poleMat);
      leg.position.set(cxp, 0.42, czp); scene.add(leg);
      var umb2 = new THREE.Mesh(new THREE.ConeGeometry(1.7, 0.65, 8), pick(umbMats));
      umb2.position.set(cxp, 2.6, czp); scene.add(umb2);
      [-1.25, 1.25].forEach(function (off) {
        var chair = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.75, 0.55),
          new THREE.MeshLambertMaterial({ color: 0x8a5a33 }));
        chair.position.set(cxp + off, 0.42, czp); chair.castShadow = true; scene.add(chair);
      });
    }
    // ---- police station ----
    (function () {
      var g = new THREE.Group(); g.position.set(-TILE - 26, 0, TILE + 24); scene.add(g);
      var main = new THREE.Mesh(new THREE.BoxGeometry(34, 13, 22),
        new THREE.MeshLambertMaterial({ color: 0xdfe6ee })); main.position.y = 6.5; main.castShadow = true; g.add(main);
      var band = new THREE.Mesh(new THREE.BoxGeometry(34.3, 2.4, 22.3),
        new THREE.MeshLambertMaterial({ color: 0x1c3d6e })); band.position.y = 10.6; g.add(band);
      var sign = new THREE.Mesh(new THREE.PlaneGeometry(24, 3.4),
        new THREE.MeshBasicMaterial({ map: signTexture('Police Station 🚓 POLICE', '#1c3d6e') }));
      sign.position.set(0, 10.6, 11.25); g.add(sign);
      for (var wxi = -3; wxi <= 3; wxi++) {
        var win = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.2, 0.15),
          new THREE.MeshPhongMaterial({ color: 0x9fd4ff, shininess: 120 }));
        win.position.set(wxi * 4.4, 6.4, 11.05); g.add(win);
      }
      colliders.push({ minX: -TILE - 43, maxX: -TILE - 9, minZ: TILE + 13, maxZ: TILE + 35 });
    })();
    // ---- airport: terminal, tower, runway, jet bridges (west edge) ----
    (function () {
      var AX = -EXTENT + 34;
      var apron = new THREE.Mesh(new THREE.PlaneGeometry(120, EXTENT * 1.9),
        new THREE.MeshLambertMaterial({ color: 0x565d66 }));
      apron.rotation.x = -Math.PI / 2; apron.position.set(AX, 0.09, 0); apron.receiveShadow = true; scene.add(apron);
      var runway = new THREE.Mesh(new THREE.PlaneGeometry(30, EXTENT * 1.85),
        new THREE.MeshLambertMaterial({ color: 0x2c3038 }));
      runway.rotation.x = -Math.PI / 2; runway.position.set(AX - 34, 0.12, 0); scene.add(runway);
      for (var ri = -16; ri <= 16; ri++) {
        var dash = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 9),
          new THREE.MeshBasicMaterial({ color: 0xffffff }));
        dash.rotation.x = -Math.PI / 2; dash.position.set(AX - 34, 0.15, ri * 30); scene.add(dash);
        [-14, 14].forEach(function (off) {
          var edge = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8),
            new THREE.MeshBasicMaterial({ color: 0xffe9a8 }));
          edge.position.set(AX - 34 + off, 0.35, ri * 30); scene.add(edge);
        });
      }
      var term = new THREE.Mesh(new THREE.BoxGeometry(26, 15, 120),
        new THREE.MeshPhongMaterial({ color: 0xcfe3f2, shininess: 90 }));
      term.position.set(AX + 42, 7.5, 0); term.castShadow = true; scene.add(term);
      var roof = new THREE.Mesh(new THREE.CylinderGeometry(15, 15, 122, 20, 1, false, 0, Math.PI),
        new THREE.MeshLambertMaterial({ color: 0xeef3f7, side: THREE.DoubleSide }));
      roof.rotation.z = Math.PI / 2; roof.rotation.y = Math.PI / 2;
      roof.position.set(AX + 42, 15, 0); scene.add(roof);
      var asign = new THREE.Mesh(new THREE.PlaneGeometry(52, 6),
        new THREE.MeshBasicMaterial({ map: signTexture('City International Airport ✈️ AIRPORT', '#123a5e') }));
      asign.position.set(AX + 28.8, 12.5, 0); asign.rotation.y = -Math.PI / 2; scene.add(asign);
      for (var jb = -2; jb <= 2; jb++) {
        var bridge = new THREE.Mesh(new THREE.BoxGeometry(17, 2.6, 3),
          new THREE.MeshLambertMaterial({ color: 0xe8edf2 }));
        bridge.position.set(AX + 20, 4.6, jb * 26); bridge.castShadow = true; scene.add(bridge);
      }
      var tower = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 4.2, 34, 12),
        new THREE.MeshLambertMaterial({ color: 0xe6ebf0 }));
      tower.position.set(AX + 38, 17, 84); tower.castShadow = true; scene.add(tower);
      var cab = new THREE.Mesh(new THREE.CylinderGeometry(5.4, 4.2, 4.6, 12),
        new THREE.MeshPhongMaterial({ color: 0x7fc4e8, shininess: 140 }));
      cab.position.set(AX + 38, 36, 84); scene.add(cab);
      colliders.push({ minX: AX + 29, maxX: AX + 55, minZ: -60, maxZ: 60 });
    })();
    // ---- boats & yachts in the sea ----
    for (var bi = 0; bi < 6; bi++) {
      var boat = new THREE.Group();
      var hull = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 0.7, 9, 10),
        new THREE.MeshPhongMaterial({ color: bi % 2 ? 0xf4f6f8 : 0x1c4e80, shininess: 100 }));
      hull.rotation.x = Math.PI / 2; hull.scale.y = 1; hull.position.y = 0.55; boat.add(hull);
      var deck = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.35, 7.6),
        new THREE.MeshLambertMaterial({ color: 0xd9b98a })); deck.position.y = 1.35; boat.add(deck);
      var cabin = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.5, 3.4),
        new THREE.MeshPhongMaterial({ color: 0xffffff, shininess: 90 }));
      cabin.position.set(0, 2.25, -0.6); cabin.castShadow = true; boat.add(cabin);
      var mast = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 6.5, 6), poleMat);
      mast.position.set(0, 4.6, 1.7); boat.add(mast);
      if (bi % 2 === 0) {
        var sail = new THREE.Mesh(new THREE.ConeGeometry(1.9, 5.2, 4),
          new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide }));
        sail.scale.z = 0.14; sail.position.set(0, 4.5, 0.4); boat.add(sail);
      }
      boat.position.set(EXTENT + 55 + bi * 34, 0.1, -190 + bi * 68);
      scene.add(boat);
      boats.push({ mesh: boat, phase: bi * 1.7, speed: 2.2 + bi * 0.5, heading: bi % 2 ? 0.4 : -0.4, driven: false });
    }
    return { sun: sun };
  }

  function updateLights(t) {
    trafficLights.forEach(function (tl) {
      var cyc = (t + tl.phase) % 10;
      var active = cyc < 4.4 ? 2 : (cyc < 5.4 ? 1 : 0); // green, amber, red
      tl.lamps.forEach(function (lamp, idx) {
        lamp.material.color.setHex(idx === active ? lamp.userData.col : 0x333333);
      });
    });
  }

  // 0 = day, 1 = sunset, 2 = night
  var DAY_MODES = [
    { top: 0x1f73f2, mid: 0x73b8ff, low: 0xd1ebff, fog: 0xbfe0f7, fogNear: 220, fogFar: 780,
      hemi: 0.95, sun: 1.55, sunCol: 0xfff3dd, glow: 0.18 },
    { top: 0x35407e, mid: 0xe2703a, low: 0xffb36b, fog: 0xf2a56b, fogNear: 160, fogFar: 620,
      hemi: 0.55, sun: 0.95, sunCol: 0xff9a4d, glow: 0.55 },
    { top: 0x050914, mid: 0x0d1830, low: 0x1b2b4a, fog: 0x0a1224, fogNear: 90, fogFar: 460,
      hemi: 0.28, sun: 0.22, sunCol: 0x9db8e8, glow: 0.95 }
  ];
  function setTimeOfDay(mode) {
    var m = DAY_MODES[mode % 3];
    if (skyUniforms) {
      skyUniforms.top.value.setHex(m.top); skyUniforms.mid.value.setHex(m.mid);
      skyUniforms.low.value.setHex(m.low);
    }
    if (sceneRef && sceneRef.fog) {
      sceneRef.fog.color.setHex(m.fog); sceneRef.fog.near = m.fogNear; sceneRef.fog.far = m.fogFar;
    }
    if (hemiLight) hemiLight.intensity = m.hemi;
    if (sunLight) { sunLight.intensity = m.sun; sunLight.color.setHex(m.sunCol); }
    lampGlows.forEach(function (g) { g.material.opacity = m.glow; });
  }

  // Signal state for traffic travelling along `axis` through intersection (ix, iz).
  function trafficState(axis, ix, iz, t) {
    var phase = (ix + iz) % 2 === 0 ? 0 : 5;
    var cyc = (t + phase) % 10;
    if (axis === 'z') return cyc < 4.4 ? 'green' : (cyc < 5.4 ? 'amber' : 'red');
    return cyc < 5.4 ? 'red' : (cyc < 9.4 ? 'green' : 'amber');
  }

  function updateBoats(t, dt) {
    boats.forEach(function (b) {
      if (b.driven) return;
      b.mesh.position.z += Math.sin(b.heading) * 0 + b.speed * dt * (b.phase % 2 < 1 ? 1 : -1);
      if (Math.abs(b.mesh.position.z) > EXTENT) b.phase += 1;
      b.mesh.position.y = 0.1 + Math.sin(t * 1.3 + b.phase) * 0.16;
      b.mesh.rotation.z = Math.sin(t * 0.9 + b.phase) * 0.045;
      b.mesh.rotation.y = b.phase % 2 < 1 ? 0 : Math.PI;
    });
  }
  return { build: build, updateLights: updateLights, updateBoats: updateBoats, boats: boats, colliders: colliders, setTimeOfDay: setTimeOfDay,
           trafficState: trafficState,
           districtAt: districtAt, DISTRICT_NAMES: DISTRICT_NAMES, GARAGE: GARAGE,
           garageRing: function () { return garageRing; },
           TILE: TILE, ROAD_W: ROAD_W, HALF: HALF, EXTENT: EXTENT };
})();
