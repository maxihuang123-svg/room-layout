import * as THREE from 'three';

export const room = { width: 12, depth: 12, height: 3.45 };
export const landmarks = {
  glazedDoors: -3.35,
  entryDoors: -0.8,
  sideDoors: 2.85,
  screen: { x: 0.4, z: -5.59, width: 4.0, depth: 0.36, name: 'projection screen' },
  monitor: { x: 3.34, z: -5.46, width: 1.32, depth: 0.55, name: 'monitor stand' },
  flipchart: { x: -2.28, z: -5.21, width: 0.7, depth: 0.64, name: 'flipchart stand' },
  shelving: { x: 3.6, z: 5.7, width: 0.95, depth: 0.44, name: 'shelving' },
};
export const kinds = {
  table: { label: 'Worktable', width: 2.4, depth: 1.06, height: 1.04 },
  long: { label: 'Long worktable', width: 3.3, depth: 1.3, height: 1.08 },
  chair: { label: 'Stool', width: 0.52, depth: 0.56, height: 1.02 },
  small: { label: 'Small chair', width: 0.46, depth: 0.5, height: 0.82 },
  side: { label: 'Side table', width: 1.8, depth: 0.6, height: 0.76 },
};
const columns = [
  { x: -4.6, z: 2.0 },
  { x: 4.6, z: 2.0 },
];
export const fixtures = [
  ...columns.map((point) => ({ ...point, width: 0.36, depth: 0.36, name: 'column' })),
  landmarks.screen,
  landmarks.monitor,
  landmarks.flipchart,
  landmarks.shelving,
  { x: -1.82, z: -5.74, width: 0.34, depth: 0.34, name: 'glazing column' },
];

function texture(width, height, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext('2d'));
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

let seed = 2107;
function random() {
  seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
  return seed / 4294967296;
}
function woodTexture() {
  return texture(768, 384, (ctx) => {
    ctx.fillStyle = '#b98852';
    ctx.fillRect(0, 0, 768, 384);
    const tones = ['#cda36b', '#966d47', '#d5ac74', '#ad7948', '#e0ba81', '#886341'];
    for (let i = 0; i < 4200; i++) {
      const x = random() * 768,
        y = random() * 384;
      const length = 5 + random() * 45,
        width = 0.6 + random() * 3.8;
      const tilt = (random() - 0.55) * 0.65;
      ctx.fillStyle = tones[i % tones.length];
      ctx.globalAlpha = 0.17 + random() * 0.45;
      ctx.setTransform(Math.cos(tilt), Math.sin(tilt), -Math.sin(tilt), Math.cos(tilt), x, y);
      ctx.beginPath();
      ctx.ellipse(0, 0, length, width, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}
export function concreteTexture() {
  return texture(896, 704, (ctx) => {
    ctx.fillStyle = '#aaa69b';
    ctx.fillRect(0, 0, 896, 704);
    for (let i = 0; i < 880; i++) {
      const x = random() * 896,
        y = random() * 704,
        r = 3 + random() * 85;
      const gradient = ctx.createRadialGradient(x, y, 0, x, y, r);
      gradient.addColorStop(0, i % 3 ? '#635c4d14' : '#ece9dc35');
      gradient.addColorStop(1, '#aaa69b00');
      ctx.fillStyle = gradient;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    const pixels = ctx.getImageData(0, 0, 896, 704);
    for (let i = 0; i < pixels.data.length; i += 4) {
      const value = random() * 10 - 5;
      for (let channel = 0; channel < 3; channel++) pixels.data[i + channel] += value;
    }
    ctx.putImageData(pixels, 0, 0);
  });
}
const material = (color, options) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...options });
const paint = {
  slab: material(0x858779),
  floor: material(0xffffff, { map: concreteTexture(), roughness: 0.65 }),
  seam: material(0x827f73),
  wall: material(0xeeeae0),
  concrete: material(0xb5afa0),
  trim: material(0x454945),
  steel: material(0x979a95, { metalness: 0.42, roughness: 0.34 }),
  zinc: material(0x777d76, { metalness: 0.38 }),
  door: material(0x393d3e),
  glass: material(0xa4d1dc, {
    transparent: true,
    opacity: 0.25,
    depthWrite: false,
    roughness: 0.27,
    side: THREE.DoubleSide,
  }),
  wood: material(0xffffff, { map: woodTexture(), roughness: 0.57 }),
  edge: material(0x9c693d),
  paleWood: material(0xc9a16a),
  seat: material(0x292b2b, { roughness: 0.48 }),
  board: material(0xf5f5ed, { roughness: 0.45 }),
  screen: material(0xf9f6e9, { roughness: 0.99 }),
  monitor: material(0x253136, { roughness: 0.35 }),
  red: material(0xa34536),
  green: material(0x377655),
};
const unitBox = new THREE.BoxGeometry(1, 1, 1);
const unitCylinder = new THREE.CylinderGeometry(1, 1, 1, 24);

function part(parent, geometry, surface, dimensions, point, shadow = true) {
  const mesh = new THREE.Mesh(geometry, surface);
  mesh.scale.set(...dimensions);
  mesh.position.set(...point);
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}
const box = (parent, w, h, d, x, y, z, surface, shadow = true) =>
  part(parent, unitBox, surface, [w, h, d], [x, y, z], shadow);
const cylinder = (parent, radius, height, x, y, z, surface) =>
  part(parent, unitCylinder, surface, [radius, height, radius], [x, y, z]);
function tube(parent, from, to, radius, surface) {
  const a = new THREE.Vector3(...from),
    b = new THREE.Vector3(...to);
  const mesh = cylinder(parent, radius, a.distanceTo(b), ...a.clone().lerp(b, 0.5).toArray(), surface);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.sub(a).normalize());
}
function group(name, parent, x = 0, y = 0, z = 0) {
  const object = new THREE.Group();
  object.name = name;
  object.position.set(x, y, z);
  parent?.add(object);
  return object;
}

function table(type) {
  const { width: w, depth: d, height: h } = kinds[type];
  const work = type !== 'side';
  const g = group(kinds[type].label);
  const frame = work ? paint.zinc : paint.trim;
  box(g, w, 0.045, d, 0, h - 0.0225, 0, work ? paint.wood : paint.paleWood);
  box(g, w - 0.004, 0.014, d - 0.004, 0, h - 0.043, 0, paint.edge);
  for (const x of [-w / 2 + 0.11, w / 2 - 0.11]) {
    for (const z of [-d / 2 + 0.09, d / 2 - 0.09]) {
      box(g, 0.045, h - 0.076, 0.045, x, (h - 0.036) / 2, z, frame);
      cylinder(g, 0.034, 0.035, x, 0.018, z, paint.trim);
    }
    for (const height of [h - 0.11, work ? 0.25 : 0.15]) box(g, 0.04, 0.035, d - 0.15, x, height, 0, frame);
  }
  for (const z of [-d / 2 + 0.09, d / 2 - 0.09]) {
    box(g, w - 0.19, 0.036, 0.037, 0, h - 0.086, z, frame);
    if (work) box(g, w - 0.2, 0.029, 0.031, 0, 0.25, z, frame);
  }
  return g;
}
function stool() {
  const g = group('Stool');
  part(g, new THREE.SphereGeometry(1, 20, 10), paint.seat, [0.237, 0.047, 0.221], [0, 0.685, -0.034]);
  const back = part(
    g,
    new THREE.SphereGeometry(1, 18, 10),
    paint.seat,
    [0.235, 0.123, 0.038],
    [0, 0.902, 0.17],
  );
  back.rotation.x = -0.19;
  for (const x of [-1, 1]) {
    tube(g, [x * 0.153, 0.64, 0.1], [x * 0.17, 0.9, 0.17], 0.014, paint.steel);
    for (const z of [-1, 1]) {
      tube(g, [x * 0.228, 0.028, z * 0.226], [x * 0.143, 0.66, z * 0.135], 0.014, paint.steel);
      cylinder(g, 0.021, 0.032, x * 0.228, 0.016, z * 0.226, paint.trim);
    }
  }
  const ring = part(g, new THREE.TorusGeometry(0.204, 0.0115, 8, 30), paint.steel, [1, 1, 1], [0, 0.245, 0]);
  ring.rotation.x = Math.PI / 2;
  return g;
}
function smallChair() {
  const g = group('Small chair');
  // The stack beside the monitor has a grey cushion, dark back and bent steel legs.
  function roundedPanel(w, h, r) {
    const s = new THREE.Shape();
    const x = w / 2,
      y = h / 2;
    s.moveTo(-x + r, -y);
    s.lineTo(x - r, -y);
    s.quadraticCurveTo(x, -y, x, -y + r);
    s.lineTo(x, y - r);
    s.quadraticCurveTo(x, y, x - r, y);
    s.lineTo(-x + r, y);
    s.quadraticCurveTo(-x, y, -x, y - r);
    s.lineTo(-x, -y + r);
    s.quadraticCurveTo(-x, -y, -x + r, -y);
    return s;
  }
  function pad(shape, thickness, surface, point) {
    const geom = new THREE.ExtrudeGeometry(shape, {
      depth: thickness,
      bevelThickness: 0.008,
      bevelSize: 0.008,
      bevelSegments: 2,
      curveSegments: 5,
    });
    return part(g, geom, surface, [1, 1, 1], point);
  }
  pad(roundedPanel(0.414, 0.4, 0.047), 0.038, material(0x92938d), [0, 0.421, 0]).rotation.x = -Math.PI / 2;
  const back = roundedPanel(0.382, 0.325, 0.045);
  const handle = new THREE.Path();
  handle.absellipse(0, 0.113, 0.058, 0.015, 0, Math.PI * 2, true);
  back.holes.push(handle);
  pad(back, 0.017, paint.seat, [0, 0.646, 0.192]).rotation.x = 0.1;
  for (const sign of [-1, 1]) {
    const x = sign * 0.198;
    tube(g, [sign * 0.213, 0.012, -0.22], [x, 0.405, -0.182], 0.012, paint.steel);
    tube(g, [x, 0.405, -0.182], [x, 0.405, 0.165], 0.012, paint.steel);
    tube(g, [sign * 0.216, 0.012, 0.232], [x, 0.405, 0.165], 0.012, paint.steel);
    tube(g, [x, 0.405, 0.165], [sign * 0.169, 0.68, 0.204], 0.012, paint.steel);
    for (const z of [-0.22, 0.232]) cylinder(g, 0.014, 0.022, sign * 0.215, 0.011, z, paint.seat);
  }
  return g;
}
const templates = {
  table: table('table'),
  long: table('long'),
  side: table('side'),
  chair: stool(),
  small: smallChair(),
};
export function furnitureMesh(item, parent) {
  const model = templates[item.type].clone();
  model.name = `${kinds[item.type].label} ${item.id}`;
  model.userData.id = item.id;
  parent.add(model);
  return model;
}

function door(parent, x, width, glass = false) {
  box(parent, width, 2.25, 0.12, x, 1.125, 0, paint.trim);
  for (const direction of [-1, 1]) {
    const at = x + (direction * width) / 4;
    box(parent, width / 2 - 0.042, 2.177, 0.13, at, 1.1, 0.013, paint.door);
    if (glass) box(parent, width / 2 - 0.2, 1.48, 0.13, at, 1.28, 0.026, paint.glass, false);
    box(parent, 0.14, 0.029, 0.06, x + direction * 0.14, 1.01, 0.115, paint.steel);
  }
  box(parent, 0.29, 0.115, 0.035, x, 2.43, 0.11, paint.green);
}
function solidWall(parent, length, doorway) {
  const h = room.height;
  if (!doorway) {
    box(parent, length, h, 0.17, 0, h / 2, 0, paint.wall, false);
    box(parent, length, 0.1, 0.18, 0, 0.063, 0, paint.slab, false);
  } else {
    const [x, w] = doorway;
    for (const [left, right] of [
      [-length / 2, x - w / 2],
      [x + w / 2, length / 2],
    ]) {
      box(parent, right - left, h, 0.17, (left + right) / 2, h / 2, 0, paint.wall, false);
      box(parent, right - left, 0.1, 0.18, (left + right) / 2, 0.063, 0, paint.slab, false);
    }
    box(parent, w, h - 2.25, 0.17, x, (h + 2.25) / 2, 0, paint.wall, false);
    door(parent, x, w);
  }
}

export function buildRoom(model) {
  const { width, depth, height } = room;
  const halfW = width / 2,
    halfD = depth / 2;
  const { glazedDoors, entryDoors, sideDoors, screen, monitor, flipchart, shelving } = landmarks;
  const shell = group('Room shell', model);
  box(shell, width + 0.32, 0.23, depth + 0.32, 0, -0.122, 0, paint.slab, false);
  box(shell, width, 0.016, depth, 0, -0.008, 0, paint.floor, false);
  for (const x of [-1.95, 1.95]) box(shell, 0.012, 0.002, depth, x, 0.001, 0, paint.seam, false);
  for (const z of [-2.85, 2.58]) box(shell, width, 0.002, 0.012, 0, 0.001, z, paint.seam, false);

  const north = group('Glazed facade', shell, 0, 0, -depth / 2 - 0.09);
  const south = group('Whiteboard wall', shell, 0, 0, depth / 2 + 0.09);
  south.rotation.y = Math.PI;
  const west = group('Entry wall', shell, -width / 2 - 0.09, 0, 0);
  west.rotation.y = Math.PI / 2;
  const east = group('Side wall', shell, width / 2 + 0.09, 0, 0);
  east.rotation.y = -Math.PI / 2;
  solidWall(south, width + 0.32);
  solidWall(west, depth, [-entryDoors, 1.72]);
  solidWall(east, depth, [sideDoors, 1.55]);
  const dividers = [-halfW, glazedDoors - 0.81, glazedDoors + 0.81, -1.19, 0.16, 1.51, 2.86, 4.19, halfW];
  for (const x of dividers) box(north, 0.073, height, 0.14, x, height / 2, 0, paint.trim, false);
  for (const y of [0.038, 2.54, 3.34]) box(north, width, 0.075, 0.14, 0, y, 0, paint.trim, false);
  for (let i = 1; i < dividers.length; i++) {
    const [x1, x2] = [dividers[i - 1], dividers[i]];
    box(north, x2 - x1 - 0.05, 3.31, 0.022, (x1 + x2) / 2, 1.69, 0.015, paint.glass, false);
  }
  box(north, 0.055, 2.49, 0.16, glazedDoors, 1.27, 0.006, paint.trim);
  for (const offset of [-0.1, 0.1])
    box(north, 0.046, 0.37, 0.061, glazedDoors + offset, 1.1, 0.11, paint.steel);

  const lowWalls = group('Cutaway edges', shell);
  function cutEdge(wall, length, opening, clearWidth) {
    const edge = group('Wall section', lowWalls);
    edge.position.copy(wall.position);
    edge.rotation.copy(wall.rotation);
    const intervals = clearWidth
      ? [
          [-length / 2, opening - clearWidth / 2],
          [opening + clearWidth / 2, length / 2],
        ]
      : [[-length / 2, length / 2]];
    for (const [start, end] of intervals) {
      box(edge, end - start, 0.12, 0.17, (start + end) / 2, 0.06, 0, paint.trim, false);
    }
    return edge;
  }
  const edges = [
    cutEdge(north, width + 0.32, glazedDoors, 1.62),
    cutEdge(south, width + 0.32),
    cutEdge(west, depth, -entryDoors, 1.72),
    cutEdge(east, depth, sideDoors, 1.55),
  ];
  lowWalls.userData.previewOnly = true;
  const doorMarkers = group('Door thresholds', shell);
  box(doorMarkers, 1.62, 0.014, 0.23, glazedDoors, 0.007, -halfD + 0.02, paint.steel, false);
  box(doorMarkers, 0.23, 0.014, 1.73, -halfW, 0.007, entryDoors, paint.steel, false);
  box(doorMarkers, 0.23, 0.014, 1.55, halfW, 0.007, sideDoors, paint.steel, false);

  const structure = group('Columns', model);
  const planMarks = group('Floor plan symbols', model);
  planMarks.userData.previewOnly = true;
  for (const { x, z } of columns) {
    const p = group('Concrete column', structure, x, 0, z);
    cylinder(p, 0.175, height, 0, height / 2, 0, paint.concrete);
    cylinder(planMarks, 0.175, 0.006, x, height + 0.005, z, paint.trim);
    for (const y of [0.55, 1.04, 1.5]) cylinder(p, 0.1765, 0.011, 0, y, 0, paint.slab);
  }
  cylinder(north, 0.165, height, -1.82, height / 2, 0.25, paint.concrete);

  for (const x of [-1.55, -0.02, 1.51, 3.04]) {
    box(south, 1.53, 1.11, 0.048, x, 1.6, 0.113, paint.steel);
    box(south, 1.47, 1.052, 0.024, x, 1.6, 0.144, paint.board);
    box(south, 1.51, 0.026, 0.1, x, 1.044, 0.16, paint.zinc);
  }
  for (const wall of [west, east]) {
    box(wall, 3.6, 0.035, 0.023, wall === west ? 3.0 : -1.0, 1.73, 0.105, paint.red);
    box(wall, 0.145, 0.25, 0.045, -0.96, 1.39, 0.107, paint.board);
    box(wall, 0.052, 0.055, 0.041, -0.96, 1.37, 0.146, paint.red);
  }
  const clock = cylinder(west, 0.165, 0.05, -entryDoors, 2.86, 0.12, paint.zinc);
  clock.rotation.x = Math.PI / 2;
  const dial = cylinder(west, 0.139, 0.012, -entryDoors, 2.86, 0.151, paint.board);
  dial.rotation.x = Math.PI / 2;
  box(west, 0.015, 0.105, 0.012, -entryDoors, 2.902, 0.163, paint.door).rotation.z = 0.25;
  box(west, 0.084, 0.013, 0.012, -entryDoors + 0.036, 2.86, 0.164, paint.door).rotation.z = 0.2;

  const equipment = group('Presentation equipment', model);
  box(equipment, screen.width, 1.99, 0.074, screen.x, 1.79, screen.z, paint.trim);
  box(equipment, screen.width - 0.09, 1.91, 0.019, screen.x, 1.79, screen.z + 0.045, paint.screen, false);
  for (const y of [0.78, 2.81])
    box(equipment, screen.width + 0.07, 0.042, 0.09, screen.x, y, screen.z, paint.trim);
  box(equipment, monitor.width, 0.76, 0.075, monitor.x, 1.56, monitor.z - 0.14, paint.seat);
  box(equipment, 1.24, 0.69, 0.015, monitor.x, 1.56, monitor.z - 0.092, paint.monitor, false);
  box(equipment, 0.09, 1.1, 0.081, monitor.x, 0.58, monitor.z - 0.12, paint.trim);
  box(equipment, 0.94, 0.06, monitor.depth, monitor.x, 0.1, monitor.z, paint.trim);
  box(equipment, 0.65, 0.89, 0.055, flipchart.x, 1.41, flipchart.z - 0.04, paint.board).rotation.x = -0.1;
  box(equipment, 0.7, 0.06, 0.081, flipchart.x, 0.96, flipchart.z - 0.01, paint.zinc);
  for (const offset of [-0.27, 0.27]) {
    tube(
      equipment,
      [flipchart.x + offset, 0.04, flipchart.z + 0.29],
      [flipchart.x + offset, 1.81, flipchart.z - 0.04],
      0.018,
      paint.steel,
    );
  }
  tube(
    equipment,
    [flipchart.x, 0.04, flipchart.z - 0.35],
    [flipchart.x, 1.55, flipchart.z - 0.04],
    0.018,
    paint.steel,
  );

  const storage = group('Steel shelving', model, shelving.x, 0, shelving.z);
  for (const x of [-0.46, 0.46])
    for (const z of [-0.18, 0.18]) box(storage, 0.035, 1.93, 0.035, x, 0.965, z, paint.trim);
  for (const y of [0.14, 0.51, 0.91, 1.3, 1.74]) box(storage, 0.92, 0.026, 0.39, 0, y, 0, paint.zinc);
  box(storage, 0.35, 0.25, 0.29, -0.22, 1.445, 0, paint.edge);
  return { walls: [north, south, west, east], edges, planMarks };
}
