// Low-poly humans with articulated limbs and smooth walk/run cycles.
window.People = (function () {
  var SKIN = [0xf1c27d, 0xe0ac69, 0xc68642, 0x8d5524, 0xffdbac];
  var SHIRTS = [0xd63c2f, 0x2471c8, 0xf5b041, 0x229954, 0xecf0f1, 0x7d3c98, 0x16a085, 0xe67e22];
  var PANTS = [0x2c3e50, 0x1a1a2e, 0x5d6d7e, 0x4a3728, 0x283747];
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  var limbGeos = {};
  function limb(w, len, mat) {
    var pivot = new THREE.Group();
    var key = w + 'x' + len;
    if (!limbGeos[key]) limbGeos[key] = new THREE.BoxGeometry(w, len, w);
    var mesh = new THREE.Mesh(limbGeos[key], mat);
    mesh.position.y = -len / 2; mesh.castShadow = true;
    pivot.add(mesh); return pivot;
  }
  function buildPerson(opts) {
    opts = opts || {};
    var skin = new THREE.MeshLambertMaterial({ color: opts.skin || pick(SKIN) });
    var shirt = new THREE.MeshLambertMaterial({ color: opts.shirt || pick(SHIRTS) });
    var pants = new THREE.MeshLambertMaterial({ color: opts.pants || pick(PANTS) });
    var hairMat = new THREE.MeshLambertMaterial({ color: opts.hair || pick([0x1a120b, 0x3b2314, 0x6e4a1f, 0x222222]) });
    var p = new THREE.Group();
    var hips = new THREE.Group(); hips.position.y = 0.98; p.add(hips);
    var torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.74, 12), shirt);
    torso.scale.z = 0.62; torso.position.y = 0.38; torso.castShadow = true; hips.add(torso);
    var jacket = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.32, 0.5, 12, 1, true),
      new THREE.MeshLambertMaterial({ color: opts.jacket || 0x243447, side: THREE.DoubleSide }));
    jacket.scale.z = 0.66; jacket.position.y = 0.34; hips.add(jacket);
    var neck = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.16, 10), skin);
    neck.position.y = 0.8; hips.add(neck);
    var belt = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.14, 0.32), pants);
    belt.position.y = 0.02; hips.add(belt);
    var head = new THREE.Group(); head.position.y = 0.86; hips.add(head);
    var skull = new THREE.Mesh(new THREE.SphereGeometry(0.23, 16, 14), skin);
    skull.scale.set(0.92, 1.08, 0.98); skull.position.y = 0.22; skull.castShadow = true; head.add(skull);
    var nose = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), skin);
    nose.position.set(0, 0.2, 0.23); head.add(nose);
    [-1, 1].forEach(function (sd) {
      var eye = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0x14100c }));
      eye.position.set(sd * 0.085, 0.27, 0.205); head.add(eye);
      var ear = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), skin);
      ear.position.set(sd * 0.22, 0.22, 0); head.add(ear);
    });
    var hair = new THREE.Mesh(new THREE.SphereGeometry(0.255, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), hairMat);
    hair.position.y = 0.27; head.add(hair);
    if (opts.cap) {
      var cap = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.27, 0.12, 12),
        new THREE.MeshLambertMaterial({ color: opts.cap }));
      cap.position.y = 0.42; head.add(cap);
      var brim = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.05, 0.3),
        new THREE.MeshLambertMaterial({ color: opts.cap }));
      brim.position.set(0, 0.37, 0.34); head.add(brim);
    }
    var armL = limb(0.16, 0.72, shirt); armL.position.set(-0.36, 0.68, 0); hips.add(armL);
    var armR = limb(0.16, 0.72, shirt); armR.position.set(0.36, 0.68, 0); hips.add(armR);
    [armL, armR].forEach(function (arm) {
      var hand = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), skin);
      hand.position.y = -0.76; arm.add(hand);
    });
    var legL = limb(0.2, 0.92, pants); legL.position.set(-0.15, 0, 0); hips.add(legL);
    var legR = limb(0.2, 0.92, pants); legR.position.set(0.15, 0, 0); hips.add(legR);
    [legL, legR].forEach(function (leg) {
      var shoe = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.11, 0.34),
        new THREE.MeshLambertMaterial({ color: 0xf2f3f4 }));
      shoe.position.set(0, -0.94, 0.06); leg.add(shoe);
    });
    p.userData = { hips: hips, head: head, armL: armL, armR: armR, legL: legL, legR: legR, phase: Math.random() * 6 };
    return p;
  }
  // speed: m/s of movement; panic raises arms. dt advances the cycle.
  function animate(person, speed, dt, panic, air, swim) {
    var u = person.userData;
    u.phase += dt * (2.2 + speed * 2.6);
    var swing = Math.min(1, speed / 3) * (speed > 4.5 ? 1.05 : 0.72);
    var s = Math.sin(u.phase) * swing;
    u.legL.rotation.x = s; u.legR.rotation.x = -s;
    if (panic) {
      u.armL.rotation.x = -2.7 + Math.sin(u.phase * 2.2) * 0.5;
      u.armR.rotation.x = -2.7 - Math.sin(u.phase * 2.2) * 0.5;
      u.armL.rotation.z = 0.5; u.armR.rotation.z = -0.5;
    } else {
      u.armL.rotation.x = -s * 0.85; u.armR.rotation.x = s * 0.85;
      u.armL.rotation.z = 0.09; u.armR.rotation.z = -0.09;
    }
    if (air) {  // jump pose: arms up, knees bent
      u.armL.rotation.x = -2.9; u.armR.rotation.x = -2.5;
      u.armL.rotation.z = 0.35; u.armR.rotation.z = -0.35;
      u.legL.rotation.x = 0.75; u.legR.rotation.x = -0.45;
    }
    if (swim) {  // freestyle stroke, body horizontal handled by caller rotation
      u.armL.rotation.x = Math.sin(u.phase * 1.6) * 2.6;
      u.armR.rotation.x = Math.sin(u.phase * 1.6 + Math.PI) * 2.6;
      u.legL.rotation.x = Math.sin(u.phase * 2.4) * 0.55;
      u.legR.rotation.x = -Math.sin(u.phase * 2.4) * 0.55;
    }
    var bob = speed > 0.2 ? Math.abs(Math.cos(u.phase)) * 0.07 * Math.min(1, speed / 3) : Math.sin(u.phase * 0.35) * 0.012;
    u.hips.position.y = 0.98 + bob;
    u.hips.rotation.z = Math.sin(u.phase) * 0.045 * Math.min(1, speed / 3);
    u.hips.rotation.x = speed > 4.5 ? 0.16 : speed * 0.012;
    u.head.rotation.y = speed < 0.2 ? Math.sin(u.phase * 0.3) * 0.4 : 0;
  }
  return { buildPerson: buildPerson, animate: animate };
})();
