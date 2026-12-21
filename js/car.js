// Low-poly 3D car built from boxes: body, cabin, spinning/steering wheels,
// headlights, taillights and an optional police light bar.
import * as THREE from 'three';

const glassMat = new THREE.MeshLambertMaterial({ color: 0x101c33 });
const tyreMat = new THREE.MeshLambertMaterial({ color: 0x0c0d12 });
const hubMat = new THREE.MeshLambertMaterial({ color: 0xb9c4d8 });
const headMat = new THREE.MeshBasicMaterial({ color: 0xfff2c4 });
const tailMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a });
const trimMat = new THREE.MeshLambertMaterial({ color: 0x14161f });

function box(w, h, d, mat, x, y, z) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  return mesh;
}

export function buildCar({ color = 0xffcf3f, police = false, taxi = false, type = 'sedan' } = {}) {
  const car = new THREE.Group();
  const body = new THREE.Group();
  car.add(body);
  const paint = new THREE.MeshLambertMaterial({ color: police ? 0xf2f4f8 : color });

  // Lower body + sculpted nose/tail (front faces -Z)
  body.add(box(1.9, 0.55, 4.4, paint, 0, 0.55, 0));
  body.add(box(1.78, 0.34, 1.1, paint, 0, 0.78, -1.85));          // hood slope block
  body.add(box(1.86, 0.3, 0.7, paint, 0, 0.82, 1.95));            // trunk
  body.add(box(1.94, 0.28, 0.35, trimMat, 0, 0.38, -2.22));       // front bumper
  body.add(box(1.94, 0.28, 0.35, trimMat, 0, 0.38, 2.22));        // rear bumper
  body.add(box(1.7, 0.1, 0.5, trimMat, 0, 1.02, 2.05));           // spoiler
  body.add(box(0.12, 0.28, 0.12, trimMat, -0.7, 0.88, 2.05));
  body.add(box(0.12, 0.28, 0.12, trimMat, 0.7, 0.88, 2.05));

  // Cabin with glasshouse — shape changes by vehicle type
  if (type === 'suv' || type === 'van') {
    body.add(box(1.8, 0.95, 3.1, paint, 0, 1.25, 0.45));
    body.add(box(1.84, 0.55, 2.9, glassMat, 0, 1.42, 0.45));
    body.add(box(1.86, 0.12, 3.2, paint, 0, 1.78, 0.45));
  } else if (type === 'pickup') {
    body.add(box(1.7, 0.72, 1.5, glassMat, 0, 1.18, -0.55));
    body.add(box(1.76, 0.1, 1.6, paint, 0, 1.58, -0.55));
    body.add(box(1.84, 0.5, 1.9, trimMat, 0, 0.95, 1.25));        // open bed
    body.add(box(1.6, 0.34, 1.7, paint, 0, 1.02, 1.25));
  } else if (type === 'sports') {
    body.add(box(1.6, 0.45, 1.9, glassMat, 0, 1.0, 0.25));
    body.add(box(1.66, 0.09, 1.95, paint, 0, 1.26, 0.25));
  } else {
    body.add(box(1.66, 0.62, 2.1, glassMat, 0, 1.12, 0.15));
    body.add(box(1.74, 0.1, 2.2, paint, 0, 1.47, 0.15));
    body.add(box(1.7, 0.5, 0.14, paint, 0, 1.05, -0.92));
  }

  // Lights
  body.add(box(0.42, 0.16, 0.08, headMat, -0.62, 0.66, -2.32));
  body.add(box(0.42, 0.16, 0.08, headMat, 0.62, 0.66, -2.32));
  body.add(box(0.46, 0.15, 0.08, tailMat, -0.6, 0.7, 2.34));
  body.add(box(0.46, 0.15, 0.08, tailMat, 0.6, 0.7, 2.34));

  if (police) {
    const stripe = new THREE.MeshLambertMaterial({ color: 0x1c3fae });
    body.add(box(1.92, 0.34, 4.42, stripe, 0, 0.62, 0));
    body.add(box(1.7, 0.12, 0.5, trimMat, 0, 1.6, 0.15));         // light bar base
  }
  if (taxi) body.add(box(0.7, 0.24, 0.34, new THREE.MeshBasicMaterial({ color: 0xffe27a }), 0, 1.66, 0.15));

  const lightRed = police ? box(0.55, 0.2, 0.42, new THREE.MeshBasicMaterial({ color: 0xff2222 }), -0.42, 1.74, 0.15) : null;
  const lightBlue = police ? box(0.55, 0.2, 0.42, new THREE.MeshBasicMaterial({ color: 0x2266ff }), 0.42, 1.74, 0.15) : null;
  if (police) body.add(lightRed, lightBlue);

  // Wheels: front pair steers, all spin
  const wheelGeo = new THREE.CylinderGeometry(0.37, 0.37, 0.3, 14);
  const hubGeo = new THREE.CylinderGeometry(0.19, 0.19, 0.32, 10);
  const wheels = [];
  const steerPivots = [];
  [[-0.92, -1.45, true], [0.92, -1.45, true], [-0.92, 1.45, false], [0.92, 1.45, false]].forEach(([x, z, front]) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.37, z);
    const spin = new THREE.Group();
    const tyre = new THREE.Mesh(wheelGeo, tyreMat); tyre.rotation.z = Math.PI / 2;
    const hub = new THREE.Mesh(hubGeo, hubMat); hub.rotation.z = Math.PI / 2;
    spin.add(tyre, hub);
    pivot.add(spin);
    car.add(pivot);
    wheels.push(spin);
    if (front) steerPivots.push(pivot);
  });

  // Soft blob shadow so the car sits on the road at night
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 5.2),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.42, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.03;
  car.add(shadow);

  return { group: car, body, wheels, steerPivots, lightRed, lightBlue };
}
