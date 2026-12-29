import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { room, landmarks, kinds, fixtures, furnitureMesh, buildRoom } from './room.js';
import { makeLink, readLink, prefix } from './links.js';
import { inventory, planSheet } from './plan-sheet.js';

const $ = (id) => document.getElementById(id);
const storageKey = 'room-layout-studio-v1';
const halfW = room.width / 2,
  halfD = room.depth / 2;
const angle = (degrees) => (degrees * Math.PI) / 180;
const clamp = THREE.MathUtils.clamp;
const round = (value, precision = 1000) => Math.round(value * precision) / precision;
const itemName = (item) => `${kinds[item.type].label} ${item.id}`;
const enc = (items, tableTotals) => JSON.stringify({ version: 1, room: 'studio-12', items, tableTotals });
const limit = 200;
const defaultYaw = -0.98,
  defaultPitch = 0.77;
let items = preset('pods');
let tableTotals;
try {
  const saved = localStorage.getItem(storageKey);
  if (saved) ({ items, tableTotals } = decode(saved));
} catch {
  /* The built-in layout is available even when storage is disabled. */
}
let selected = null;
let undo = [],
  redo = [];
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' });
} catch {
  $('webgl-error').hidden = false;
  for (const control of document.querySelectorAll('button, input, select')) control.disabled = true;
}
if (renderer)
  start().catch((error) => {
    console.error(error);
    $('webgl-error').textContent =
      'The room could not be loaded. Please open this file in a current version of Chrome, Edge or Firefox.';
    $('webgl-error').hidden = false;
  });

function preset(name) {
  const furniture = [];
  const add = (type, x, z, rotation = 0) =>
    furniture.push({ id: furniture.length + 1, type, x: round(x), z: round(z), rotation });
  if (name === 'workshop') {
    add('long', -2.25, -2.06, 90);
    add('table', 3.04, -1.6, 90);
    for (const x of [-1.38, 1.96]) add('long', x, 0.28);
    for (const z of [-3.34, -2.52, -1.7, -0.88]) add('chair', -3.3, z, 270);
    for (const z of [-2.42, -1.6, -0.78]) add('chair', 3.99, z, 90);
    for (const x of [-2.0, -0.98, 0.04, 1.06, 2.08, 3.1]) add('chair', x, 1.29);
    for (const x of [-1.96, 0.49]) {
      add('table', x, 5.04);
      for (const offset of [-0.59, 0.59]) add('chair', x + offset, 4.1, 180);
    }
    add('table', 0.38, 2.82);
    for (const x of [-0.22, 0.98]) add('chair', x, 1.87, 180);
    for (const z of [-3.6, -1.78]) add('side', -5.1, z, 90);
    add('side', -0.55, -4.96);
  }
  if (name === 'pods') {
    for (const x of [-2.18, 2.18])
      for (const z of [-3.38, 0.0, 3.7]) {
        add(z === -3.38 ? 'long' : 'table', x, z);
        for (const offset of [-0.77, 0, 0.77]) {
          add('chair', x + offset, z - 0.92, 180);
          add('chair', x + offset, z + 0.92);
        }
      }
    add('side', -0.55, -4.96);
  }
  if (name === 'rows') {
    for (const z of [-3.95, -2.78, -1.61, -0.44, 0.73, 1.9, 3.07, 4.24]) {
      for (const x of [-3.72, -2.53, -0.74, 0.74, 1.95, 3.65]) add('chair', x, z);
    }
    add('side', -0.55, -4.96);
  }
  return furniture;
}

function rectangle(item) {
  const { width, depth } = kinds[item.type] || item;
  const a = angle(item.rotation || 0);
  return {
    x: item.x,
    z: item.z,
    w: width / 2,
    d: depth / 2,
    u: [Math.cos(a), -Math.sin(a)],
    v: [Math.sin(a), Math.cos(a)],
  };
}
function radius(shape, [x, z]) {
  return (
    shape.w * Math.abs(x * shape.u[0] + z * shape.u[1]) + shape.d * Math.abs(x * shape.v[0] + z * shape.v[1])
  );
}
function overlaps(a, b) {
  return [a.u, a.v, b.u, b.v].every(
    (axis) =>
      Math.abs((a.x - b.x) * axis[0] + (a.z - b.z) * axis[1]) < radius(a, axis) + radius(b, axis) - 0.008,
  );
}
function position(item, x, z, snap = false) {
  const rect = rectangle(item);
  const insetX = Math.ceil(radius(rect, [1, 0]) * 1000) / 1000;
  const insetZ = Math.ceil(radius(rect, [0, 1]) * 1000) / 1000;
  item.x = round(clamp(snap ? round(x, 10) : x, -halfW + insetX, halfW - insetX));
  item.z = round(clamp(snap ? round(z, 10) : z, -halfD + insetZ, halfD - insetZ));
}
function decode(raw) {
  const data = JSON.parse(raw);
  if (
    data?.version !== 1 ||
    data.room !== 'studio-12' ||
    !Array.isArray(data.items) ||
    data.items.length > limit
  )
    throw new Error('Unsupported layout');
  const ids = new Set();
  const loaded = data.items.map((item) => {
    if (
      !item ||
      typeof item.type !== 'string' ||
      !Object.hasOwn(kinds, item.type) ||
      !Number.isSafeInteger(item.id) ||
      item.id < 1 ||
      item.id > 999999 ||
      ids.has(item.id) ||
      ![item.x, item.z, item.rotation].every(Number.isFinite)
    )
      throw new Error('Invalid furniture');
    ids.add(item.id);
    const object = {
      id: item.id,
      type: item.type,
      rotation: round(((item.rotation % 360) + 360) % 360) % 360,
    };
    position(object, item.x, item.z);
    return object;
  });
  return { items: loaded, tableTotals: data.tableTotals };
}
function download(data, filename, type) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const link = document.createElement('a');
  link.download = filename;
  link.href = url;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

async function start() {
  const viewport = $('viewport');
  const panel = $('controls-panel');
  const toggle = $('controls-toggle');
  function showControls(open) {
    panel.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
  }
  toggle.onclick = () => showControls(panel.hidden);
  viewport.addEventListener('pointerdown', () => showControls(false));
  document.addEventListener('keydown', (event) => {
    if ($('sharing').open) return;
    if (event.key === 'Escape' && !panel.hidden) {
      showControls(false);
      toggle.focus();
    }
  });
  const fullscreen = $('fullscreen');
  fullscreen.hidden = !document.fullscreenEnabled;
  fullscreen.onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
      showControls(false);
      toggle.focus();
    } catch {
      $('save-status').textContent = 'Fullscreen is unavailable in this browser window.';
    }
  };
  document.addEventListener('fullscreenchange', () => {
    fullscreen.textContent = document.fullscreenElement ? 'Exit fullscreen' : 'Enter fullscreen';
  });
  $('room-dimensions').textContent = `${room.depth} m long × ${room.width} m wide · Studio 12`;
  $('pos-x').max = room.width;
  $('pos-z').max = room.depth;
  const canvas = renderer.domElement;
  canvas.tabIndex = 0;
  canvas.setAttribute(
    'aria-label',
    'Room model. Use the furniture selector to choose an item with the keyboard.',
  );
  viewport.prepend(canvas);
  const maxPixelRatio = Math.min(devicePixelRatio, 1.35);
  renderer.setPixelRatio(maxPixelRatio);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;
  const scene = new THREE.Scene();
  const model = new THREE.Group();
  model.name = 'Studio 12 · Workshop room';
  model.userData = { widthMeters: room.width, depthMeters: room.depth };
  scene.add(model);
  const structure = buildRoom(model);
  // Hide the ceiling from the cutaway and exported scene so the layout stays visible.
  const ceiling = new THREE.Group();
  scene.add(ceiling);
  const ceilingPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(room.width, room.depth),
    new THREE.MeshBasicMaterial({ color: 0xe9e5d9 }),
  );
  ceilingPanel.rotation.x = Math.PI / 2;
  ceilingPanel.position.y = room.height;
  ceiling.add(ceilingPanel);
  const strip = new THREE.BoxGeometry(2.5, 0.05, 0.22);
  const glow = new THREE.MeshBasicMaterial({ color: 0xfffdf5, toneMapped: false });
  for (const x of [-2.7, 2.7])
    for (const z of [-3.6, 0, 3.6]) {
      const light = new THREE.Mesh(strip, glow);
      light.position.set(x, room.height - 0.06, z);
      ceiling.add(light);
    }
  $('view-inside').hidden = false;
  const furniture = new THREE.Group();
  furniture.name = 'Movable furniture';
  model.add(furniture);
  const batches = new THREE.Group();
  scene.add(batches);
  const fastMaterials = new Map();
  let walkSurfaces = [];
  function collectWalkSurfaces() {
    walkSurfaces = [];
    for (const root of [model, batches])
      root.traverse((mesh) => {
        const original = mesh.material;
        if (!mesh.isMesh || !original?.isMeshStandardMaterial || mesh.parent === furniture) return;
        if (!fastMaterials.has(original)) {
          const light = new THREE.MeshLambertMaterial({
            color: original.color,
            map: original.map,
            emissive: original.emissive,
            emissiveMap: original.emissiveMap,
            emissiveIntensity: original.emissiveIntensity,
            transparent: original.transparent,
            opacity: original.opacity,
            alphaTest: original.alphaTest,
            side: original.side,
            depthWrite: original.depthWrite,
            vertexColors: original.vertexColors,
          });
          fastMaterials.set(original, light);
        }
        walkSurfaces.push({ mesh, original, light: fastMaterials.get(original) });
      });
  }
  // Render identical pieces together when walking. Keep the individual objects for picking and export.
  function rebuildBatches() {
    for (const batch of batches.children) batch.dispose();
    batches.clear();
    const groups = new Map();
    furniture.updateMatrixWorld(true);
    furniture.traverse((mesh) => {
      if (!mesh.isMesh) return;
      const key = mesh.geometry.uuid + mesh.material.uuid;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(mesh);
    });
    for (const parts of groups.values()) {
      const first = parts[0];
      const batch = new THREE.InstancedMesh(first.geometry, first.material, parts.length);
      batch.castShadow = first.castShadow;
      batch.receiveShadow = first.receiveShadow;
      parts.forEach((mesh, index) => batch.setMatrixAt(index, mesh.matrixWorld));
      batches.add(batch);
    }
  }
  const gridPoints = [];
  for (let x = 1 - halfW; x < halfW; x++) gridPoints.push(x, 0.005, -halfD, x, 0.005, halfD);
  for (let z = 1 - halfD; z < halfD; z++) gridPoints.push(-halfW, 0.005, z, halfW, 0.005, z);
  const gridGeometry = new THREE.BufferGeometry();
  gridGeometry.setAttribute('position', new THREE.Float32BufferAttribute(gridPoints, 3));
  const grid = new THREE.LineSegments(
    gridGeometry,
    new THREE.LineBasicMaterial({
      color: 0x51594e,
      transparent: true,
      opacity: 0.23,
      depthWrite: false,
    }),
  );
  scene.add(grid);
  scene.add(new THREE.HemisphereLight(0xfaf7eb, 0x858d7c, 2.1));
  const sunlight = new THREE.DirectionalLight(0xfff0dc, 2.1);
  sunlight.position.set(-7.2, 13, -9);
  sunlight.castShadow = true;
  Object.assign(sunlight.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 0.5, far: 35 });
  sunlight.shadow.mapSize.set(1024, 1024);
  sunlight.shadow.normalBias = 0.025;
  sunlight.shadow.bias = -0.00016;
  scene.add(sunlight);
  const fill = new THREE.DirectionalLight(0xdae9ff, 0.48);
  fill.position.set(8, 5, 7);
  scene.add(fill);

  const ortho = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 130);
  const eye = new THREE.PerspectiveCamera(65, 1, 0.04, 130);
  const entrance = new THREE.Vector3(4.87, 1.68, -4.75);
  const walker = entrance.clone();
  const directions = { w: [0, 1], s: [0, -1], a: [-1, 0], d: [1, 0] };
  const arrowKeys = { arrowup: 'w', arrowdown: 's', arrowleft: 'a', arrowright: 'd' };
  const held = new Map();
  let lastWalk = 0;
  let camera = ortho,
    inside = false,
    lookX = 0,
    lookY = 0;
  let freeLook = false;
  let lookRequest = 0;
  const touchFirst = matchMedia('(pointer: coarse)');
  const slots = [null, 'chair', 'side', 'small', 'long', 'table'];

  const tableStock = Array.from(document.querySelectorAll('[data-stock]'), (badge) => {
    const type = badge.dataset.stock;
    return {
      type,
      badge,
      button: badge.closest('button'),
      addButton: document.querySelector(`[data-add="${type}"]`),
      total: 8,
    };
  });
  const available = new Map();
  function totalsForLayout(savedTotals) {
    const totals = {};
    for (const { type, total } of tableStock) {
      const saved = savedTotals?.[type];
      const placed = items.filter((item) => item.type === type).length;
      totals[type] = Math.max(total, placed, Number.isInteger(saved) && saved <= limit ? saved : 0);
    }
    return totals;
  }
  tableTotals = totalsForLayout(tableTotals);
  const hasStock = (type) => available.get(type) !== 0;
  let slot = 0,
    placementAngle = 0,
    candidate = null;
  const previews = new Map();
  const aimCenter = new THREE.Vector2();
  const handRay = new THREE.Raycaster();
  const furnitureBounds = new Map();
  const blockers = [];
  model.updateMatrixWorld(true);
  model.traverse((mesh) => {
    if (mesh.isMesh && !mesh.material.transparent) {
      mesh.geometry.computeBoundingBox();
      blockers.push({ mesh, box: mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld) });
    }
  });
  let pointedId = null;
  function aimedFurniture(point) {
    handRay.setFromCamera(point, eye);
    handRay.far = eye.far;
    const targets = [];
    for (const [piece, box] of furnitureBounds) {
      if (handRay.ray.intersectsBox(box)) targets.push(piece);
    }
    const hit = handRay.intersectObjects(targets, true)[0];
    if (!hit) return null;
    handRay.far = hit.distance - 0.002;
    for (const { mesh, box } of blockers) {
      if (!handRay.ray.intersectsBox(box)) continue;
      let parent = mesh;
      while (parent?.visible) parent = parent.parent;
      if (!parent && handRay.intersectObject(mesh, false).length) return null;
    }
    let piece = hit.object;
    while (piece.parent !== furniture) piece = piece.parent;
    return piece.userData.id;
  }
  const previewMaterial = new THREE.LineBasicMaterial({ color: 0x5fffd6, toneMapped: false });
  const previewFill = new THREE.MeshBasicMaterial({
    color: 0x5fffd6,
    opacity: 0.22,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  const hotbar = $('hotbar');
  function chooseSlot(index) {
    if (!inside) return;
    slot = (index + slots.length) % slots.length;
    candidate = null;
    hotbar
      .querySelectorAll('button')
      .forEach((button, i) => button.setAttribute('aria-pressed', String(i === slot)));
    updateLookHint();
    render();
  }
  for (const button of hotbar.querySelectorAll('button')) {
    button.onclick = () => {
      chooseSlot(Number(button.dataset.slot));
      canvas.focus({ preventScroll: true });
    };
  }
  function placementOutline(type) {
    const source = furnitureMesh({ type, id: 0 }, new THREE.Group());
    source.updateMatrixWorld(true);
    const points = [],
      surface = [];
    source.traverse((mesh) => {
      if (!mesh.isMesh) return;
      const edges = new THREE.EdgesGeometry(mesh.geometry, 25);
      edges.applyMatrix4(mesh.matrixWorld);
      for (const value of edges.attributes.position.array) points.push(value);
      edges.dispose();
      const solid = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
      solid.applyMatrix4(mesh.matrixWorld);
      for (const value of solid.attributes.position.array) surface.push(value);
      solid.dispose();
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    const outline = new THREE.Group();
    const skin = new THREE.BufferGeometry();
    skin.setAttribute('position', new THREE.Float32BufferAttribute(surface, 3));
    outline.add(new THREE.Mesh(skin, previewFill), new THREE.LineSegments(geometry, previewMaterial));
    scene.add(outline);
    return outline;
  }
  function canPlace(item) {
    const bounds = rectangle(item);
    const person = rectangle({ x: walker.x, z: walker.z, width: 0.36, depth: 0.36 });
    return (
      hasStock(item.type) &&
      items.length < limit &&
      !overlaps(bounds, person) &&
      !obstacles.some((shape) => overlaps(bounds, shape))
    );
  }
  function updatePlacement() {
    const type = inside && slots[slot];
    const looking = inside && !slot && (document.pointerLockElement === canvas || freeLook);
    const touchAim = inside && !slot && gesture?.kind === 'look' && !gesture.moved ? gesture.touchAim : null;
    const hitId = looking || touchAim ? aimedFurniture(touchAim || aimCenter) : null;
    const hit = hitId && items.find((item) => item.id === hitId);
    $('aim-dot').hidden = !looking;
    const outlineType = hit?.type ?? (hasStock(type) ? type : null);
    for (const [kind, mesh] of previews) mesh.visible = kind === outlineType;
    if (hit) {
      if (!previews.has(hit.type)) previews.set(hit.type, placementOutline(hit.type));
      const outline = previews.get(hit.type);
      outline.position.set(hit.x, 0.003, hit.z);
      outline.rotation.y = angle(hit.rotation);
      previewMaterial.color.setHex(0xff955b);
      previewFill.color.copy(previewMaterial.color);
      const hint =
        (touchAim ? 'Release to remove ' : 'Click to remove ') + kinds[hit.type].label.toLowerCase();
      if ($('gesture-tip').textContent !== hint) $('gesture-tip').textContent = hint;
    } else if (pointedId && inside && !slot) updateLookHint();
    pointedId = hitId;
    if (!type) {
      candidate = null;
      return;
    }
    if (!hasStock(type)) {
      candidate = null;
      const hint = `Use the empty hand to pick up a ${kinds[type].label.toLowerCase()}`;
      if ($('gesture-tip').textContent !== hint) $('gesture-tip').textContent = hint;
      return;
    }
    if (!previews.has(type)) previews.set(type, placementOutline(type));
    const heading = 2.46 + lookX;
    const distance = clamp(walker.y / Math.tan(Math.max(0.1, 0.03 - lookY)), 0.85, 2.65);
    const item = { type, rotation: placementAngle };
    position(
      item,
      walker.x - Math.sin(heading) * distance,
      walker.z - Math.cos(heading) * distance,
      $('snap').checked,
    );
    const valid = canPlace(item);
    if (
      !candidate ||
      valid !== candidate.valid ||
      candidate.item.type !== type ||
      candidate.item.rotation !== placementAngle
    ) {
      const action = touchFirst.matches ? 'Tap the room to place' : 'Click to place · R to rotate';
      $('gesture-tip').textContent = valid
        ? placementAngle
          ? action + ' · ' + placementAngle + '°'
          : action
        : 'Blocked · Aim at clear floor';
    }
    candidate = { item, valid };
    const outline = previews.get(type);
    previewMaterial.color.setHex(valid ? 0x56ffce : 0xff624f);
    previewFill.color.copy(previewMaterial.color);
    outline.position.set(item.x, 0.008, item.z);
    outline.rotation.y = angle(item.rotation);
  }
  function placePreview() {
    if (!candidate?.valid || candidate.item.type !== slots[slot] || !canPlace(candidate.item)) return;
    const item = { ...candidate.item, id: nextId() };
    edit(() => {
      items.push(item);
      selected = null;
    });
    candidate = null;
  }
  function updateLookHint() {
    if (!inside) return;
    if (slot && candidate) {
      candidate = null;
      render();
      return;
    }
    const active = document.pointerLockElement === canvas || freeLook;
    $('gesture-tip').textContent = active
      ? 'Aim at furniture to remove · Scroll to equip'
      : touchFirst.matches
        ? 'Tap furniture to remove · Swipe to look'
        : 'Click to look around · WASD to walk';
  }
  function stopMouseLook() {
    lookRequest++;
    freeLook = false;
    if (document.pointerLockElement === canvas) document.exitPointerLock();
    updateLookHint();
    render();
  }
  async function startMouseLook() {
    const request = ++lookRequest;
    // Embedded browsers may disable pointer lock. Relative movement over the canvas still works.
    freeLook = true;
    updateLookHint();
    try {
      await canvas.requestPointerLock?.();
    } catch {
      /* Keep cursor-based looking active. */
    }
    if (request !== lookRequest && document.pointerLockElement === canvas) document.exitPointerLock();
  }
  document.addEventListener('pointerlockchange', () => {
    freeLook = false;
    held.clear();
    updateLookHint();
    render();
  });
  document.addEventListener('mousemove', (event) => {
    if (!inside || !(document.pointerLockElement === canvas || (freeLook && event.target === canvas))) return;
    lookX -= event.movementX * 0.0025;
    lookY = clamp(lookY - event.movementY * 0.0025, -1.25, 1.25);
    lastNavigation = performance.now();
    render();
  });
  window.addEventListener('blur', stopMouseLook);
  toggle.addEventListener('click', stopMouseLook);
  const target = new THREE.Vector3();
  const anchor = new THREE.Vector3();
  const meshes = new Map();
  const overlay = new THREE.Group();
  scene.add(overlay);
  const outlineMaterial = new THREE.LineBasicMaterial({ color: 0x174c2b, depthTest: false });
  const issueMaterial = new THREE.LineBasicMaterial({ color: 0xab4c22, depthTest: false });
  const unchanged = new THREE.Vector2();
  const projected = new THREE.Vector3();
  const ray = new THREE.Raycaster();
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const labelData = [
    ['Projection screen', landmarks.screen.x + 0.55, -halfD - 0.61],
    ['Glazed doors', landmarks.glazedDoors, -halfD - 0.61],
    ['Whiteboards', -0.75, halfD + 0.61],
    ['Entry doors', -halfW - 0.85, landmarks.entryDoors],
    ['Side doors', halfW + 0.85, landmarks.sideDoors],
  ].map(([text, x, z]) => {
    const node = document.createElement('span');
    node.className = 'model-label';
    node.textContent = text;
    $('model-labels').append(node);
    return { node, x, z };
  });
  let plan = false,
    yaw = defaultYaw,
    pitch = defaultPitch,
    zoom = 1;
  let raf = 0,
    gesture = null,
    pointer = new THREE.Vector2();
  let previousFrame = 0,
    slowFrames = 0;
  let requestedAt = 0,
    paintEnded = 0,
    walkQuality = 1,
    restoreTimer = 0;
  let lastNavigation = -Infinity;
  let obstacles = [];

  function walk(side, forward, distance) {
    const heading = 2.46 + lookX;
    const step = distance / (Math.hypot(side, forward) || 1);
    const dx = (side * Math.cos(heading) - forward * Math.sin(heading)) * step;
    const dz = (-side * Math.sin(heading) - forward * Math.cos(heading)) * step;
    const body = 0.18;
    function clear(x, z) {
      return obstacles.every(({ x: cx, z: cz, w, d, u, v }) => {
        const offsetX = x - cx,
          offsetZ = z - cz;
        const gapX = Math.abs(offsetX * u[0] + offsetZ * u[1]) - w;
        const gapZ = Math.abs(offsetX * v[0] + offsetZ * v[1]) - d;
        // Allow an exit if a layout edit placed furniture around the camera.
        const startX = walker.x - cx,
          startZ = walker.z - cz;
        const oldGap = Math.max(
          Math.abs(startX * u[0] + startZ * u[1]) - w,
          Math.abs(startX * v[0] + startZ * v[1]) - d,
        );
        return Math.max(gapX, gapZ) >= Math.min(body, oldGap) - 1e-7;
      });
    }
    const x = clamp(walker.x + dx, -halfW + body, halfW - body);
    const z = clamp(walker.z + dz, -halfD + body, halfD - body);
    if (clear(x, walker.z)) walker.x = x;
    if (clear(walker.x, z)) walker.z = z;
  }
  function beginWalk(source, direction) {
    if (held.has(source)) return;
    integrateWalk(performance.now());
    held.set(source, direction);
    render();
  }
  function integrateWalk(now) {
    let side = 0,
      forward = 0;
    for (const key of new Set(held.values())) {
      side += directions[key][0];
      forward += directions[key][1];
    }
    if (side || forward) walk(side, forward, clamp(now - lastWalk, 0, 100) * 0.0018);
    lastWalk = now;
  }
  function endWalk(source) {
    if (!held.has(source)) return;
    lastNavigation = performance.now();
    integrateWalk(lastNavigation);
    held.delete(source);
    render();
  }
  function paintView(now) {
    raf = 0;
    const width = viewport.clientWidth,
      height = viewport.clientHeight;
    if (width < 1 || height < 1) return;
    const moving = inside && (held.size || now - lastNavigation < 320);
    const continuous = previousFrame && requestedAt - paintEnded < 40;
    slowFrames = moving && continuous && now - previousFrame > 25 ? slowFrames + 1 : 0;
    if (slowFrames >= 3) {
      walkQuality = Math.max(0.46, walkQuality * 0.78);
      slowFrames = 0;
    }
    const ratio = moving
      ? Math.min(maxPixelRatio, 1, Math.sqrt(1100000 / (width * height))) * walkQuality
      : maxPixelRatio;
    if (ratio !== renderer.getPixelRatio()) renderer.setPixelRatio(ratio);
    clearTimeout(restoreTimer);
    if (moving && !held.size) restoreTimer = setTimeout(render, 350);
    previousFrame = now;
    const aspect = width / height;
    const span = Math.max(plan ? room.depth + 4.3 : 18.1, (plan ? room.width + 5.8 : 19.5) / aspect) / zoom;
    if (!inside) {
      Object.assign(camera, {
        left: (-span * aspect) / 2,
        right: (span * aspect) / 2,
        top: span / 2,
        bottom: -span / 2,
      });
      camera.updateProjectionMatrix();
    }
    if (plan) {
      camera.up.set(0, 0, -1);
      camera.position.set(target.x, 28, target.z);
    } else if (!inside) {
      camera.up.set(0, 1, 0);
      camera.position.set(
        target.x + 25 * Math.cos(pitch) * Math.sin(yaw),
        target.y + 25 * Math.sin(pitch),
        target.z + 25 * Math.cos(pitch) * Math.cos(yaw),
      );
    }
    if (inside) {
      if (held.size) {
        integrateWalk(Math.max(lastWalk, now));
        render();
      }
      if (camera.aspect !== aspect || camera.fov !== 65 / zoom) {
        camera.aspect = aspect;
        camera.fov = 65 / zoom;
        camera.updateProjectionMatrix();
      }
      camera.position.copy(walker);
      camera.rotation.order = 'YXZ';
      camera.rotation.set(-0.03 + lookY, 2.46 + lookX, 0);
    } else camera.lookAt(target);
    camera.updateMatrixWorld();
    const wallDirections = [-Math.cos(yaw), Math.cos(yaw), -Math.sin(yaw), Math.sin(yaw)];
    structure.walls.forEach((wall, index) => {
      const visible = inside || (!plan && wallDirections[index] < 0.12);
      if (wall.visible !== visible) renderer.shadowMap.needsUpdate = true;
      wall.visible = visible;
      structure.edges[index].visible = !wall.visible;
    });
    grid.visible = plan;
    ceiling.visible = inside;

    batches.visible = inside && gesture?.kind !== 'item';
    furniture.visible = !batches.visible;
    document.querySelector('.scale').hidden = inside;
    structure.planMarks.visible = plan;
    sunlight.castShadow = !plan;
    renderer.getSize(unchanged);
    if (unchanged.x !== width || unchanged.y !== height) renderer.setSize(width, height);
    updatePlacement();
    const fastLighting = moving && walkQuality < 0.85;
    if (fastLighting) for (const surface of walkSurfaces) surface.mesh.material = surface.light;
    renderer.render(scene, camera);
    if (fastLighting) for (const surface of walkSurfaces) surface.mesh.material = surface.original;
    paintEnded = performance.now();
    if (!plan) return;
    for (const { node, x, z } of labelData) {
      projected.set(x, 0, z).project(camera);
      const left = ((projected.x + 1) * width) / 2;
      const top = ((1 - projected.y) * height) / 2;
      node.hidden =
        !plan || left < 45 || left > width - 45 || top < (width > 600 ? 45 : 54) || top > height - 40;
      node.style.left = `${left}px`;
      node.style.top = `${top}px`;
    }
    document.querySelector('.scale i').style.width = `${height / span}px`;
  }
  function render() {
    if (!raf) {
      requestedAt = performance.now();
      raf = requestAnimationFrame(paintView);
    }
  }
  function current() {
    return items.find((item) => item.id === selected);
  }
  function positionMesh(item, mesh) {
    mesh.position.set(item.x, 0, item.z);
    mesh.rotation.y = angle(item.rotation);
    mesh.updateMatrixWorld(true);
    renderer.shadowMap.needsUpdate = true;
  }
  function syncMeshes() {
    renderer.shadowMap.needsUpdate = true;
    const active = new Set(items.map((item) => item.id));
    for (const [id, mesh] of meshes) {
      const item = items.find((entry) => entry.id === id);
      if (!active.has(id) || itemName(item) !== mesh.name) {
        furniture.remove(mesh);
        meshes.delete(id);
      }
    }
    for (const item of items) {
      if (!meshes.has(item.id)) {
        meshes.set(item.id, furnitureMesh(item, furniture));
      }
      positionMesh(item, meshes.get(item.id));
    }
    obstacles = [...fixtures, ...items].map(rectangle);
    furnitureBounds.clear();
    for (const piece of furniture.children) furnitureBounds.set(piece, new THREE.Box3().setFromObject(piece));
    rebuildBatches();
    collectWalkSurfaces();
  }
  function outline(item, material, height) {
    const shape = rectangle(item);
    const points = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(
      ([x, z]) =>
        new THREE.Vector3(
          shape.x + shape.u[0] * x * (shape.w + 0.025) + shape.v[0] * z * (shape.d + 0.025),
          height,
          shape.z + shape.u[1] * x * (shape.w + 0.025) + shape.v[1] * z * (shape.d + 0.025),
        ),
    );
    const line = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(points), material);
    line.renderOrder = 12;
    overlay.add(line);
  }
  function refreshSelection() {
    for (const line of [...overlay.children]) {
      line.geometry.dispose();
      overlay.remove(line);
    }
    const item = current();
    $('item-list').value = item ? String(item.id) : '';
    $('item-controls').disabled = !item;
    $('duplicate').disabled = !item || !hasStock(item.type);
    $('pos-x').value = item ? round(item.x + halfW, 100) : '';
    $('pos-z').value = item ? round(item.z + halfD, 100) : '';
    $('size').textContent = item
      ? `${kinds[item.type].width} × ${kinds[item.type].depth} m · ${item.rotation}°`
      : '';
    let message = '';
    if (item) {
      const shape = rectangle(item);
      const conflicts = items.filter((other) => other.id !== item.id && overlaps(shape, rectangle(other)));
      const blocked = fixtures.find((fixture) => overlaps(shape, rectangle(fixture)));
      if (blocked) message = `Overlaps ${blocked.name}.`;
      else if (conflicts.length)
        message = `Overlaps ${conflicts.length} other ${conflicts.length === 1 ? 'piece' : 'pieces'}.`;
      for (const other of conflicts) outline(other, issueMaterial, kinds[other.type].height + 0.02);
      outline(item, message ? issueMaterial : outlineMaterial, kinds[item.type].height + 0.025);
    }
    $('overlap').textContent = message;
    $('overlap').hidden = !message;
    render();
  }
  function refresh() {
    syncMeshes();
    const list = $('item-list');
    list.replaceChildren(
      new Option('Select furniture', ''),
      ...items.map((item) => new Option(itemName(item), item.id)),
    );
    const count = (kind) => items.filter((item) => item.type === kind).length;
    for (const { type, badge, button, addButton } of tableStock) {
      const remaining = tableTotals[type] - count(type);
      available.set(type, remaining);
      badge.textContent = remaining;
      button.classList.toggle('depleted', remaining === 0);
      const label = `${kinds[type].label}, ${remaining} available`;
      button.setAttribute('aria-label', `${Number(button.dataset.slot) + 1} ${label}`);
      button.title = label;
      addButton.title = label;
      addButton.disabled = remaining === 0;
    }
    const tables = count('table') + count('side') + count('long'),
      chairs = count('chair');
    $('counts').textContent =
      `${tables} ${tables === 1 ? 'table' : 'tables'} · ${chairs} ${chairs === 1 ? 'stool' : 'stools'}`;
    const small = count('small');
    if (small) $('counts').textContent += ` · ${small} small ${small === 1 ? 'chair' : 'chairs'}`;
    $('undo').disabled = !undo.length;
    $('redo').disabled = !redo.length;
    refreshSelection();
  }
  function persist() {
    try {
      localStorage.setItem(storageKey, enc(items, tableTotals));
      $('save-status').textContent = 'Saved in this browser';
    } catch {
      $('save-status').textContent = 'Use Save layout to keep your changes';
    }
  }
  function commit(before) {
    if (enc(items, tableTotals) !== enc(before.items, before.tableTotals)) {
      undo.push(before);
      if (undo.length > 80) undo.shift();
      redo = [];
      persist();
    }
    refresh();
  }
  const snapshot = () => ({ items: structuredClone(items), tableTotals, selected });
  function history(from, to) {
    if (!from.length) return;
    if (gesture) finishGesture(true);
    to.push(snapshot());
    ({ items, tableTotals, selected } = from.pop());
    persist();
    refresh();
  }
  function edit(action) {
    if (gesture) finishGesture(true);
    const before = snapshot();
    action();
    commit(before);
  }
  function nextId() {
    const ids = new Set(items.map((item) => item.id));
    let id = 1;
    while (ids.has(id)) id++;
    return id;
  }
  function add(type, origin) {
    if (!hasStock(type)) return;
    if (items.length >= limit) {
      $('save-status').textContent = `This layout already has ${limit} pieces`;
      return;
    }
    edit(() => {
      const id = nextId();
      const item = { id, type, rotation: origin?.rotation || 0 };
      const start = origin ? [origin.x + 0.8, origin.z + 0.8] : [0, 0];
      const blocked = [...items, ...fixtures].map(rectangle);
      position(item, ...start, $('snap').checked);
      if (blocked.some((other) => overlaps(rectangle(item), other))) {
        const candidates = [];
        for (let x = -halfW + 0.25; x < halfW; x += 0.5) {
          for (let z = -halfD + 0.25; z < halfD; z += 0.5) candidates.push([x, z]);
        }
        candidates.sort(
          (a, b) =>
            Math.hypot(a[0] - start[0], a[1] - start[1]) - Math.hypot(b[0] - start[0], b[1] - start[1]),
        );
        for (const point of candidates) {
          position(item, ...point);
          if (!blocked.some((other) => overlaps(rectangle(item), other))) break;
        }
      }
      items.push(item);
      selected = id;
    });
  }
  function rotateItem(direction = 1) {
    if (!current()) return;
    edit(() => {
      const item = current();
      item.rotation = (item.rotation + 360 + 45 * direction) % 360;
      position(item, item.x, item.z);
    });
  }
  function removeItem(id = selected) {
    const piece = items.find((item) => item.id === id);
    if (!piece) return;
    edit(() => {
      items = items.filter((item) => item.id !== id);
      if (id === selected) selected = null;
    });
    if (inside && available.has(piece.type)) {
      const notice = $('pickup-notice');
      notice.textContent = `${kinds[piece.type].label} picked up · Slot ${slots.indexOf(piece.type) + 1} · ${available.get(piece.type)} available`;
      notice.getAnimations().forEach((animation) => animation.cancel());
      notice.animate([{ opacity: 1 }, { opacity: 1, offset: 0.85 }, { opacity: 0 }], 2800);
    }
  }
  function setView(nextPlan, nextInside = false) {
    renderer.shadowMap.needsUpdate = true;
    for (const { node } of labelData) node.hidden = true;
    stopMouseLook();
    showControls(false);
    held.clear();
    plan = nextPlan;
    inside = nextInside;
    hotbar.hidden = !inside;
    viewport.classList.toggle('inside', inside);
    camera = inside ? eye : ortho;
    target.set(0, plan ? 0 : 0.86, 0);
    zoom = 1;
    $('view-plan').setAttribute('aria-pressed', plan);
    $('view-3d').setAttribute('aria-pressed', !plan && !inside);
    $('view-inside').setAttribute('aria-pressed', inside);
    $('orbit').disabled = plan || inside;
    $('gesture-tip').textContent = plan
      ? 'Drag furniture to move · Drag background to pan'
      : 'Drag furniture to move · Drag background to orbit';
    updateLookHint();
    render();
  }
  function updateRay(event) {
    const bounds = canvas.getBoundingClientRect();
    pointer.set(
      ((event.clientX - bounds.left) / bounds.width) * 2 - 1,
      (-(event.clientY - bounds.top) / bounds.height) * 2 + 1,
    );
    ray.setFromCamera(pointer, camera);
  }
  function pick() {
    const hit = ray.intersectObjects(furniture.children, true)[0];
    let node = hit?.object;
    while (node && node.parent !== furniture) node = node.parent;
    return node?.userData.id;
  }
  function ground() {
    return ray.ray.intersectPlane(plane, new THREE.Vector3());
  }
  function finishGesture(cancel = false) {
    if (!gesture) return;
    const state = gesture;
    gesture = null;
    if (canvas.hasPointerCapture(state.pointerId)) canvas.releasePointerCapture(state.pointerId);
    canvas.classList.remove('dragging');
    if (state.kind === 'item') {
      if (cancel) {
        ({ items, selected } = state.before);
        refresh();
      } else commit(state.before);
    } else if (!cancel && !state.moved && state.button === 0) {
      if (inside && slot && state.kind === 'look') {
        placePreview();
        return;
      }
      if (inside && !slot && state.touchAim) {
        removeItem(aimedFurniture(state.touchAim));
        render();
        return;
      }
      selected = state.hit || null;
      refreshSelection();
    }
  }

  canvas.addEventListener('pointerdown', (event) => {
    if (gesture || ![0, 1, 2].includes(event.button)) return;
    if (inside && event.pointerType === 'mouse' && !event.altKey && event.button === 0) {
      if (slot) placePreview();
      else if (document.pointerLockElement === canvas || freeLook) {
        if (pointedId) {
          removeItem(pointedId);
          pointedId = null;
          updateLookHint();
        }
        return;
      }
      if (document.pointerLockElement !== canvas) {
        canvas.focus({ preventScroll: true });
        if (!freeLook) {
          startMouseLook();
          render();
        }
      }
      return;
    }
    updateRay(event);
    const id = event.button === 0 && !event.shiftKey ? pick() : null;
    const point = ground();
    const base = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      button: event.button,
    };
    canvas.focus({ preventScroll: true });
    canvas.setPointerCapture(event.pointerId);
    canvas.classList.add('dragging');
    if (id && point && (!inside || event.altKey)) {
      selected = id;
      const item = current();
      gesture = { ...base, kind: 'item', before: snapshot(), x: item.x - point.x, z: item.z - point.z };
      refreshSelection();
    } else {
      gesture = {
        ...base,
        hit: id,
        kind: inside ? 'look' : plan || event.shiftKey || event.button !== 0 ? 'pan' : 'orbit',
        yaw,
        pitch,
        lookX,
        lookY,
        point,
        target: target.clone(),
        camera: camera.clone(),
      };
      if (inside && !slot && event.pointerType !== 'mouse') {
        gesture.touchAim = pointer.clone();
        render();
      }
    }
  });
  canvas.addEventListener('pointermove', (event) => {
    if (inside && !gesture && event.pointerType === 'mouse') return;
    updateRay(event);
    if (!gesture) {
      if (event.pointerType === 'mouse') canvas.classList.toggle('over-item', Boolean(pick()));
      return;
    }
    if (event.pointerId !== gesture.pointerId) return;
    const dx = event.clientX - gesture.startX,
      dy = event.clientY - gesture.startY;
    if (!gesture.moved && Math.hypot(dx, dy) < 3) return;
    gesture.moved = true;
    if (gesture.kind === 'item') {
      const point = ground(),
        item = current();
      if (!point || !item) return;
      position(item, point.x + gesture.x, point.z + gesture.z, $('snap').checked);
      positionMesh(item, meshes.get(item.id));
      refreshSelection();
    } else if (gesture.kind === 'look') {
      lookX = gesture.lookX + dx * 0.004;
      lookY = clamp(gesture.lookY + dy * 0.004, -1.25, 1.25);
      lastNavigation = performance.now();
    } else if (gesture.kind === 'orbit') {
      yaw = gesture.yaw - dx * 0.008;
      pitch = clamp(gesture.pitch + dy * 0.006, 0.31, 1.49);
    } else if (gesture.point) {
      ray.setFromCamera(pointer, gesture.camera);
      const point = ground();
      if (point) {
        anchor.subVectors(gesture.point, point);
        target.set(
          clamp(gesture.target.x + anchor.x, -10, 10),
          gesture.target.y,
          clamp(gesture.target.z + anchor.z, -10, 10),
        );
      }
    }
    render();
  });
  canvas.addEventListener('pointerup', (event) => {
    if (event.pointerId === gesture?.pointerId) finishGesture();
  });
  canvas.addEventListener('pointercancel', (event) => {
    if (event.pointerId === gesture?.pointerId) finishGesture(true);
  });
  canvas.addEventListener('lostpointercapture', (event) => {
    if (event.pointerId === gesture?.pointerId) finishGesture(true);
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  function changeZoom(multiplier) {
    zoom = clamp(zoom * multiplier, 0.62, 3.5);
    render();
  }
  let wheelRemainder = 0,
    lastWheel = 0;
  canvas.addEventListener(
    'wheel',
    (event) => {
      if (event.ctrlKey) return;
      event.preventDefault();
      if (inside) {
        if (event.timeStamp - lastWheel > 180) wheelRemainder = 0;
        lastWheel = event.timeStamp;
        wheelRemainder += event.deltaY * (event.deltaMode === 1 ? 24 : event.deltaMode === 2 ? 100 : 1);
        if (Math.abs(wheelRemainder) >= 28) {
          chooseSlot(slot + Math.sign(wheelRemainder));
          wheelRemainder = 0;
        }
        return;
      }
      changeZoom(Math.exp(-Math.sign(event.deltaY) * 0.13));
    },
    { passive: false },
  );
  for (const button of document.querySelectorAll('[data-walk]')) {
    button.onpointerdown = (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      beginWalk(event.pointerId, button.dataset.walk);
    };
    button.onpointerup =
      button.onpointercancel =
      button.onlostpointercapture =
        (event) => endWalk(event.pointerId);
    button.onclick = (event) => {
      if (event.detail === 0) {
        walk(...directions[button.dataset.walk], 0.18);
        render();
      }
    };
  }
  window.addEventListener('blur', () => held.clear());
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) held.clear();
  });
  document.addEventListener('keyup', (event) => endWalk(event.key.toLowerCase()));
  document.addEventListener('keydown', (event) => {
    if ($('sharing').open) return;
    const key = event.key.toLowerCase();
    if (key === 'escape' && (freeLook || document.pointerLockElement === canvas)) {
      stopMouseLook();
      return;
    }
    if (key === 'escape' && gesture) {
      finishGesture(true);
      return;
    }
    if (event.target.matches?.('input, select, textarea')) return;
    if (inside && !event.ctrlKey && !event.altKey && !event.metaKey) {
      if (/^[1-9]$/.test(key) && Number(key) <= slots.length) {
        event.preventDefault();
        chooseSlot(Number(key) - 1);
        return;
      }
      if (slot && key === 'r') {
        event.preventDefault();
        placementAngle = (placementAngle + 45) % 360;
        render();
        return;
      }
    }
    const direction = arrowKeys[key] || key;
    if (inside && Object.hasOwn(directions, direction) && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      beginWalk(key, direction);
      return;
    }
    if ((event.ctrlKey || event.metaKey) && (key === 'z' || key === 'y')) {
      event.preventDefault();
      if (key === 'y' || event.shiftKey) history(redo, undo);
      else history(undo, redo);
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey || !current()) return;
    if (key === 'delete') {
      event.preventDefault();
      removeItem();
    } else if (key === 'r') {
      event.preventDefault();
      rotateItem(event.shiftKey ? -1 : 1);
    } else if (key.startsWith('arrow') && (event.target === canvas || event.target === document.body)) {
      event.preventDefault();
      const step = event.shiftKey ? 0.5 : 0.1;
      edit(() => {
        const item = current();
        position(
          item,
          item.x + step * (Number(key === 'arrowright') - Number(key === 'arrowleft')),
          item.z + step * (Number(key === 'arrowdown') - Number(key === 'arrowup')),
          $('snap').checked,
        );
      });
    }
  });
  $('view-plan').onclick = () => setView(true);
  $('view-inside').onclick = () => setView(false, true);
  $('view-3d').onclick = () => setView(false);
  $('orbit').onclick = () => {
    yaw += Math.PI / 4;
    render();
  };
  $('frame').onclick = () => {
    yaw = defaultYaw;
    pitch = defaultPitch;
    lookX = lookY = 0;
    walker.copy(entrance);
    setView(plan, inside);
  };
  $('zoom-in').onclick = () => changeZoom(1.25);
  $('zoom-out').onclick = () => changeZoom(0.8);
  $('item-list').onchange = (event) => {
    selected = Number(event.target.value) || null;
    refreshSelection();
  };
  $('apply').onclick = () =>
    edit(() => {
      items = preset($('preset').value);
      tableTotals = totalsForLayout();
      selected = null;
    });
  $('rotate').onclick = () => rotateItem();
  $('duplicate').onclick = () => {
    const item = current();
    if (item) add(item.type, item);
  };
  $('remove').onclick = () => {
    removeItem();
    $('item-list').focus();
  };
  $('undo').onclick = () => {
    history(undo, redo);
    if ($('undo').disabled) (redo.length ? $('redo') : $('view-3d')).focus();
  };
  $('redo').onclick = () => {
    history(redo, undo);
    if ($('redo').disabled) (undo.length ? $('undo') : $('view-3d')).focus();
  };
  for (const button of document.querySelectorAll('[data-add]'))
    button.onclick = () => add(button.dataset.add);
  for (const id of ['pos-x', 'pos-z'])
    $(id).onchange = (event) => {
      const item = current();
      if (!item || !Number.isFinite(event.target.valueAsNumber)) {
        refreshSelection();
        return;
      }
      const value = event.target.valueAsNumber;
      edit(() =>
        position(item, id === 'pos-x' ? value - halfW : item.x, id === 'pos-z' ? value - halfD : item.z),
      );
    };
  const sharing = $('sharing');
  const linkField = $('layout-link');
  let pendingLayout;
  let request = 0;
  function showDialog(mode, layout) {
    $('share-title').textContent = {
      share: 'Share this layout',
      open: 'Open shared layout?',
      error: 'Couldn’t open this link',
    }[mode];
    $('share-message').textContent = {
      share: 'Anyone with the link can open a copy. Later edits stay separate.',
      open: 'This replaces the current layout in this browser. You can undo it.',
      error: 'The link may be incomplete or unsupported. Your layout is unchanged.',
    }[mode];
    $('share-preview').innerHTML = layout ? planSheet(layout.items, true) : '';
    $('share-count').textContent = layout ? inventory(layout.items) : '';
    $('share-preview').hidden = !layout;
    $('share-url').hidden = mode !== 'share';
    $('copy-link').hidden = mode !== 'share';
    $('accept-layout').hidden = mode !== 'open';
    $('close-dialog').textContent = mode === 'open' ? 'Keep mine' : 'Close';
    $('share-status').textContent = '';
    if (!sharing.open) sharing.showModal();
  }
  $('share').onclick = async () => {
    const currentRequest = ++request;
    const draft = snapshot();
    showDialog('share', draft);
    linkField.value = '';
    $('copy-link').disabled = true;
    try {
      const url = await makeLink(enc(draft.items, draft.tableTotals), location.href);
      if (currentRequest !== request) return;
      linkField.value = url;
      $('copy-link').disabled = false;
    } catch {
      if (currentRequest === request)
        $('share-status').textContent = 'Links are unavailable here. Use Save layout to share the JSON file.';
    }
  };
  linkField.onclick = () => linkField.select();
  $('copy-link').onclick = async () => {
    const currentRequest = request;
    try {
      await navigator.clipboard.writeText(linkField.value);
      if (currentRequest === request) $('share-status').textContent = 'Link copied';
    } catch {
      if (currentRequest !== request) return;
      linkField.focus();
      linkField.select();
      $('share-status').textContent = 'Use Copy on the selected link.';
    }
  };
  $('close-dialog').onclick = () => sharing.close();
  $('accept-layout').onclick = () => {
    if (!pendingLayout) return;
    applyLayout(pendingLayout);
    sharing.close();
    setView(false);
    toggle.focus();
  };
  function applyLayout(layout) {
    edit(() => {
      items = layout.items;
      tableTotals = totalsForLayout(layout.tableTotals);
      selected = null;
    });
    $('save-status').textContent = 'Layout opened';
  }
  async function checkLink() {
    const currentRequest = ++request;
    const hash = location.hash;
    pendingLayout = null;
    if (!hash.startsWith(prefix)) {
      if (sharing.open) sharing.close();
      return;
    }
    stopMouseLook();
    held.clear();
    if (gesture) finishGesture(true);
    try {
      const layout = decode(await readLink(hash));
      if (currentRequest !== request || location.hash !== hash) return;
      pendingLayout = layout;
      showDialog('open', layout);
    } catch {
      if (currentRequest === request && location.hash === hash) showDialog('error');
    }
  }
  sharing.onclose = () => {
    if (sharing.open) return;
    request++;
    pendingLayout = null;
    if (location.hash.startsWith(prefix)) {
      // A reload after accepting or declining must not prompt again.
      window.history.replaceState(null, '', location.href.split('#')[0]);
    }
  };
  window.addEventListener('hashchange', checkLink);
  $('plan-sheet').onclick = () => download(planSheet(items), 'studio-12.svg', 'image/svg+xml');
  $('save').onclick = () => {
    download(enc(items, tableTotals), 'room-layout.json', 'application/json');
    $('save-status').textContent = 'Layout file downloaded';
  };
  $('open').onclick = () => $('file').click();
  $('file').onchange = async (event) => {
    const file = event.target.files[0];
    if (!file) return;
    try {
      if (file.size > 100000) throw new Error('Layout too large');
      const layout = decode(await file.text());
      applyLayout(layout);
    } catch {
      $('save-status').textContent = 'Could not open this file. Choose a layout JSON saved by the planner.';
    } finally {
      event.target.value = '';
    }
  };
  $('export-model').onclick = async () => {
    const button = $('export-model');
    button.disabled = true;
    $('save-status').textContent = 'Exporting 3D model…';
    try {
      const copy = model.clone();
      const omit = [];
      copy.traverse((object) => {
        object.visible = true;
        if (object.userData.previewOnly) omit.push(object);
      });
      for (const object of omit) object.removeFromParent();
      const glb = await new GLTFExporter().parseAsync(copy, { binary: true });
      download(glb, 'room-layout.glb', 'model/gltf-binary');
      $('save-status').textContent = '3D model downloaded';
    } catch {
      $('save-status').textContent = 'The 3D model export failed. Your layout is still available.';
    } finally {
      button.disabled = false;
    }
  };
  new ResizeObserver(render).observe(viewport);
  setView(false);
  if (!location.hash.startsWith(prefix)) persist();
  refresh();
  await checkLink();
}
