import * as pc from './vendor/playcanvas.mjs';

const PRESETS = {
  low: { dpr: 0.65, lod: 0.45, budget: 350_000 },
  medium: { dpr: 1.0, lod: 1.0, budget: 900_000 },
  high: { dpr: 1.35, lod: 1.8, budget: 2_000_000 },
  ultra: { dpr: Math.max(1.75, Math.min(window.devicePixelRatio || 1.75, 2.0)), lod: 3.5, budget: 0 },
};

const els = {
  canvas: document.getElementById('splat-canvas'),
  loadingOverlay: document.getElementById('loading-overlay'),
  loadingBar: document.getElementById('loading-bar'),
  loadingStatus: document.getElementById('loading-status'),
  dropOverlay: document.getElementById('drop-overlay'),
  fidelityToggle: document.getElementById('fidelity-toggle'),
  fidelityPanel: document.getElementById('fidelity-panel'),
  themeToggle: document.getElementById('theme-toggle'),
  sliderDpr: document.getElementById('slider-dpr'),
  sliderLod: document.getElementById('slider-lod'),
  sliderFov: document.getElementById('slider-fov'),
  sliderSpeed: document.getElementById('slider-speed'),
  valDpr: document.getElementById('val-dpr'),
  valLod: document.getElementById('val-lod'),
  valFov: document.getElementById('val-fov'),
  valSpeed: document.getElementById('val-speed'),
  statsLine: document.getElementById('stats-line'),
  bookmarksBar: document.getElementById('bookmarks-bar'),
  btnCopyCam: document.getElementById('btn-copy-cam'),
  btnResetCam: document.getElementById('btn-reset-cam'),
  fileInput: document.getElementById('file-input'),
  toast: document.getElementById('toast'),
  hintLine: document.getElementById('hint-line'),
};

let app = null;
let cameraEntity = null;
let splatEntity = null;
let meshEntity = null;
let simRootEntity = null;
let keyLightEntity = null;
let fillLightEntity = null;
let studioEnvAtlas = null;
let practicalLightsRoot = null;
let currentAsset = null;
let sceneConfig = null;
let rendererLabel = 'webgl2';
let collisionGrid = null;

const state = {
  viewMode: 'splat', // 'splat' | 'mesh' | 'sim'
  wallCollision: true,
  navMode: 'drone', // 'drone' | 'orbit'
  moveSpeed: 1.0,
  dpr: 1.25,
  lodScale: 1.5,
  fov: 65,
  budget: 2_000_000,
  // Camera pose & smooth drone gimbal targets
  pos: new pc.Vec3(-1.25, 1.55, 1.85),
  vel: new pc.Vec3(0, 0, 0),
  yaw: 0,
  pitch: -10,
  targetYaw: 0,
  targetPitch: -10,
  roll: 0,
  orbitTarget: new pc.Vec3(0.1, 0.82, -0.75),
  orbitDistance: 2.8,
  // Tween for bookmark flights
  tween: null,
  keys: new Set(),
  pointerLocked: false,
  dragging: false,
  dragMoved: false,
  dragButton: 0,
  lastX: 0,
  lastY: 0,
  touches: new Map(),
  lastPinchDist: 0,
};

function showToast(msg) {
  els.toast.textContent = msg;
  els.toast.classList.remove('hidden');
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => els.toast.classList.add('hidden'), 1800);
}

function setLoading(visible, status = '', progress = null) {
  if (status) els.loadingStatus.textContent = status;
  if (progress !== null) {
    els.loadingBar.style.width = `${Math.max(8, Math.min(100, progress))}%`;
  }
  els.loadingOverlay.classList.toggle('hidden', !visible);
}

function getThemeClearColor() {
  const theme = document.documentElement.getAttribute('data-theme');
  return theme === 'light'
    ? new pc.Color(0.925, 0.922, 0.91, 1)
    : new pc.Color(0.047, 0.047, 0.055, 1);
}

function syncThemeButton() {
  const theme = document.documentElement.getAttribute('data-theme') || 'dark';
  els.themeToggle.textContent = theme === 'dark' ? 'light' : 'dark';
  if (cameraEntity && cameraEntity.camera) {
    cameraEntity.camera.clearColor = getThemeClearColor();
  }
}

function lookAtAngles(from, to) {
  const dir = new pc.Vec3().sub2(to, from);
  const dist = Math.max(0.05, dir.length());
  dir.scale(1 / dist);
  const yaw = Math.atan2(-dir.x, -dir.z) * pc.math.RAD_TO_DEG;
  const pitch = Math.asin(pc.math.clamp(dir.y, -0.999, 0.999)) * pc.math.RAD_TO_DEG;
  return { yaw, pitch, dist };
}

function getForwardVec() {
  const q = new pc.Quat().setFromEulerAngles(state.pitch, state.yaw, 0);
  return q.transformVector(new pc.Vec3(0, 0, -1));
}

function getRightVec() {
  const q = new pc.Quat().setFromEulerAngles(0, state.yaw, 0);
  return q.transformVector(new pc.Vec3(1, 0, 0));
}

function setCameraPose(posArr, targetArr, instant = false) {
  const newPos = new pc.Vec3(posArr[0], posArr[1], posArr[2]);
  const newTarget = new pc.Vec3(targetArr[0], targetArr[1], targetArr[2]);

  if (instant) {
    state.tween = null;
    state.pos.copy(newPos);
    state.vel.set(0, 0, 0);
    state.orbitTarget.copy(newTarget);
    const { yaw, pitch, dist } = lookAtAngles(newPos, newTarget);
    state.yaw = yaw;
    state.pitch = pitch;
    state.targetYaw = yaw;
    state.targetPitch = pitch;
    state.roll = 0;
    state.orbitDistance = dist;
    applyCameraTransform();
    return;
  }

  const startPos = state.pos.clone();
  const startTarget = state.pos.clone().add(getForwardVec().scale(Math.max(1.2, state.orbitDistance)));
  state.tween = {
    t: 0,
    duration: 0.75,
    startPos,
    endPos: newPos,
    startTarget,
    endTarget: newTarget,
  };
}

function applyCameraTransform() {
  if (!cameraEntity) return;
  cameraEntity.setLocalPosition(state.pos);
  cameraEntity.setLocalEulerAngles(state.pitch, state.yaw, state.roll);
}

function applyFidelity() {
  if (!app || !cameraEntity) return;

  const clampedDpr = pc.math.clamp(state.dpr, 0.4, 2.5);
  app.graphicsDevice.maxPixelRatio = clampedDpr;
  app.resizeCanvas();

  cameraEntity.camera.fov = state.fov;

  const sceneGsplat = app.scene && app.scene.gsplat;
  if (sceneGsplat) {
    if ('lodUpdateDistance' in sceneGsplat) {
      sceneGsplat.lodUpdateDistance = Math.max(0.15, 0.8 / state.lodScale);
    }
    if ('splatBudget' in sceneGsplat) {
      sceneGsplat.splatBudget = state.budget;
    }
  }

  if (splatEntity && splatEntity.gsplat) {
    const g = splatEntity.gsplat;
    if ('lodBaseDistance' in g) g.lodBaseDistance = 2.5 * state.lodScale;
    if ('lodMultiplier' in g) g.lodMultiplier = 2.2 + 0.4 * state.lodScale;
  }

  els.valDpr.textContent = `${state.dpr.toFixed(2)}×`;
  els.valLod.textContent = `${state.lodScale.toFixed(2)}×`;
  els.valFov.textContent = `${Math.round(state.fov)}°`;
  els.valSpeed.textContent = `${state.moveSpeed.toFixed(1)}×`;
  els.sliderSpeed.value = String(pc.math.clamp(state.moveSpeed, 0.2, 4.0));
}

function selectPreset(name) {
  const p = PRESETS[name];
  if (!p) return;
  state.dpr = p.dpr;
  state.lodScale = p.lod;
  state.budget = p.budget;

  els.sliderDpr.value = String(p.dpr);
  els.sliderLod.value = String(p.lod);
  document.querySelectorAll('[data-preset]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.preset === name);
  });
  applyFidelity();
}

function clearPresetHighlight() {
  document.querySelectorAll('[data-preset]').forEach((btn) => btn.classList.remove('active'));
}

function updateHintLine() {
  if (state.navMode === 'orbit') {
    els.hintLine.textContent = 'drag to orbit · right-drag to pan · scroll to zoom';
  } else if (state.pointerLocked) {
    els.hintLine.textContent = 'flying drone · mouse to steer · wasd move · space/q up & down · shift boost · esc exit';
  } else {
    els.hintLine.textContent = 'click viewport to fly drone · wasd move · space/q up & down · scroll speed';
  }
}

function setNavMode(mode) {
  state.navMode = mode;
  if (mode === 'orbit') {
    if (document.pointerLockElement === els.canvas) {
      document.exitPointerLock();
    }
    state.orbitDistance = pc.math.clamp(state.orbitDistance, 0.6, 8.0);
    state.orbitTarget.copy(state.pos).add(getForwardVec().scale(state.orbitDistance));
  }
  document.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.nav === mode);
  });
  updateHintLine();
}

async function loadCollisionGrid(url) {
  try {
    const bust = url.includes('?') ? `${url}&v=pass31` : `${url}?v=pass139`;
    const res = await fetch(bust, { cache: 'no-store' });
    if (!res.ok) return;
    const data = await res.json();
    if (data.version === 2) {
      collisionGrid = {
        version: 2,
        radius: data.radius || 0.18,
        R_w2l: data.R_w2l,
        R_l2w: data.R_l2w,
        bounds: data.boundsLocal,
        boxes: data.boxes || [],
        obbs: data.obbs || [],
      };
      console.log(
        `[viewer] Loaded Smooth-Slide Collision v2 (${collisionGrid.boxes.length} AABBs + ${collisionGrid.obbs.length} OBBs, r=${collisionGrid.radius}m)`
      );
      ensurePracticalRoomLights();
    } else {
      collisionGrid = {
        version: 1,
        cell: data.cellSize,
        ox: data.origin[0],
        oy: data.origin[1],
        oz: data.origin[2],
        dx: data.dims[0],
        dy: data.dims[1],
        dz: data.dims[2],
        set: new Set(data.occupied),
      };
      console.log(`[viewer] Loaded legacy 3D voxel collision grid (${collisionGrid.set.size} voxels)`);
    }
  } catch {
    collisionGrid = null;
  }
}

function mulMat3Vec(M, x, y, z) {
  return [
    M[0][0] * x + M[0][1] * y + M[0][2] * z,
    M[1][0] * x + M[1][1] * y + M[1][2] * z,
    M[2][0] * x + M[2][1] * y + M[2][2] * z,
  ];
}

function resolveSphereBox(p, v, r, u0, y0, w0, u1, y1, w1) {
  const cx = Math.max(u0, Math.min(p[0], u1));
  const cy = Math.max(y0, Math.min(p[1], y1));
  const cz = Math.max(w0, Math.min(p[2], w1));
  const dx = p[0] - cx;
  const dy = p[1] - cy;
  const dz = p[2] - cz;
  const d2 = dx * dx + dy * dy + dz * dz;
  if (d2 >= r * r) return false;

  let nx = 0, ny = 0, nz = 0, pen = 0;
  if (d2 > 1e-10) {
    const d = Math.sqrt(d2);
    nx = dx / d;
    ny = dy / d;
    nz = dz / d;
    pen = r - d;
  } else {
    // Sphere center inside box -> push out along shallowest face normal!
    const dl = p[0] - u0, dr = u1 - p[0];
    const db = p[1] - y0, dt = y1 - p[1];
    const dn = p[2] - w0, ds = w1 - p[2];
    const m = Math.min(dl, dr, db, dt, dn, ds);
    if (m === dl) { nx = -1; pen = dl + r; }
    else if (m === dr) { nx = 1; pen = dr + r; }
    else if (m === db) { ny = -1; pen = db + r; }
    else if (m === dt) { ny = 1; pen = dt + r; }
    else if (m === dn) { nz = -1; pen = dn + r; }
    else { nz = 1; pen = ds + r; }
  }
  const eps = 1e-4;
  p[0] += nx * (pen + eps);
  p[1] += ny * (pen + eps);
  p[2] += nz * (pen + eps);
  // Project velocity onto tangent plane -> buttery smooth sliding along every flat surface!
  const vn = v[0] * nx + v[1] * ny + v[2] * nz;
  if (vn < 0) {
    v[0] -= vn * nx;
    v[1] -= vn * ny;
    v[2] -= vn * nz;
  }
  return true;
}

function resolveSphereObb(p, v, r, obb) {
  const [cx, y0, cz, hx, y1, hz, cosA, sinA] = obb;
  // Transform sphere center & velocity into OBB local frame (rotation by -yaw around Y)
  const rx = p[0] - cx;
  const rz = p[2] - cz;
  // Note: trimesh rotation_matrix(yaw, [0,1,0]) maps [lx, lz] -> [cos*lx + sin*lz, -sin*lx + cos*lz]
  // Inverse maps [rx, rz] -> [cos*rx - sin*rz, sin*rx + cos*rz]
  const lx = cosA * rx - sinA * rz;
  const lz = sinA * rx + cosA * rz;
  const qx = Math.max(-hx, Math.min(lx, hx));
  const qy = Math.max(y0, Math.min(p[1], y1));
  const qz = Math.max(-hz, Math.min(lz, hz));
  const dx = lx - qx;
  const dy = p[1] - qy;
  const dz = lz - qz;
  const d2 = dx * dx + dy * dy + dz * dz;
  if (d2 >= r * r) return false;

  let lnx = 0, lny = 0, lnz = 0, pen = 0;
  if (d2 > 1e-10) {
    const d = Math.sqrt(d2);
    lnx = dx / d;
    lny = dy / d;
    lnz = dz / d;
    pen = r - d;
  } else {
    const dl = lx + hx, dr = hx - lx;
    const db = p[1] - y0, dt = y1 - p[1];
    const dn = lz + hz, ds = hz - lz;
    const m = Math.min(dl, dr, db, dt, dn, ds);
    if (m === dl) { lnx = -1; pen = dl + r; }
    else if (m === dr) { lnx = 1; pen = dr + r; }
    else if (m === db) { lny = -1; pen = db + r; }
    else if (m === dt) { lny = 1; pen = dt + r; }
    else if (m === dn) { lnz = -1; pen = dn + r; }
    else { lnz = 1; pen = ds + r; }
  }
  // Rotate push-out normal back to apartment local space (+yaw around Y)
  const nx = cosA * lnx + sinA * lnz;
  const ny = lny;
  const nz = -sinA * lnx + cosA * lnz;
  const eps = 1e-4;
  p[0] += nx * (pen + eps);
  p[1] += ny * (pen + eps);
  p[2] += nz * (pen + eps);
  const vn = v[0] * nx + v[1] * ny + v[2] * nz;
  if (vn < 0) {
    v[0] -= vn * nx;
    v[1] -= vn * ny;
    v[2] -= vn * nz;
  }
  return true;
}

function resolveAllCollisionsLocal(p, v, g) {
  const r = g.radius;
  const b = g.bounds;
  for (let iter = 0; iter < 5; iter++) {
    let hit = false;
    // 1. Hard apartment outer envelope clamp (impossible to escape outside shell!)
    if (b) {
      if (p[0] < b[0] + r) { p[0] = b[0] + r; if (v[0] < 0) v[0] = 0; hit = true; }
      if (p[0] > b[3] - r) { p[0] = b[3] - r; if (v[0] > 0) v[0] = 0; hit = true; }
      if (p[1] < b[1] + r) { p[1] = b[1] + r; if (v[1] < 0) v[1] = 0; hit = true; }
      if (p[1] > b[4] - r) { p[1] = b[4] - r; if (v[1] > 0) v[1] = 0; hit = true; }
      if (p[2] < b[2] + r) { p[2] = b[2] + r; if (v[2] < 0) v[2] = 0; hit = true; }
      if (p[2] > b[5] - r) { p[2] = b[5] - r; if (v[2] > 0) v[2] = 0; hit = true; }
    }
    // 2. All exact axis-aligned walls, floors, ceilings, cabinets & furniture AABBs
    const boxes = g.boxes;
    for (let i = 0; i < boxes.length; i++) {
      const bx = boxes[i];
      if (
        p[0] + r <= bx[0] || p[0] - r >= bx[3] ||
        p[1] + r <= bx[1] || p[1] - r >= bx[4] ||
        p[2] + r <= bx[2] || p[2] - r >= bx[5]
      ) continue;
      if (resolveSphereBox(p, v, r, bx[0], bx[1], bx[2], bx[3], bx[4], bx[5])) hit = true;
    }
    // 3. All oriented curved-wall & angled-furniture OBBs
    const obbs = g.obbs;
    for (let i = 0; i < obbs.length; i++) {
      if (resolveSphereObb(p, v, r, obbs[i])) hit = true;
    }
    if (!hit) break;
  }
}

function isPointBlocked(x, y, z) {
  if (!state.wallCollision || !collisionGrid) return false;
  const g = collisionGrid;
  if (g.version === 2) {
    const p = mulMat3Vec(g.R_w2l, x, y, z);
    const v = [0, 0, 0];
    const p0 = [p[0], p[1], p[2]];
    resolveAllCollisionsLocal(p, v, g);
    const d2 = (p[0] - p0[0]) ** 2 + (p[1] - p0[1]) ** 2 + (p[2] - p0[2]) ** 2;
    return d2 > 1e-6;
  }
  const r = 0.14;
  const offsets = [
    [0, 0, 0], [r, 0, 0], [-r, 0, 0], [0, r, 0], [0, -r, 0], [0, 0, r], [0, 0, -r],
  ];
  for (let i = 0; i < offsets.length; i++) {
    const ix = Math.floor((x + offsets[i][0] - g.ox) / g.cell);
    const iy = Math.floor((y + offsets[i][1] - g.oy) / g.cell);
    const iz = Math.floor((z + offsets[i][2] - g.oz) / g.cell);
    if (ix < 0 || iy < 0 || iz < 0 || ix >= g.dx || iy >= g.dy || iz >= g.dz) continue;
    const key = ix + g.dx * (iy + g.dy * iz);
    if (g.set.has(key)) return true;
  }
  return false;
}

function moveWithCollision(step) {
  if (!state.wallCollision || !collisionGrid) {
    state.pos.add(step);
    state.orbitTarget.add(step);
    return;
  }
  const g = collisionGrid;
  if (g.version === 2) {
    const pLoc = mulMat3Vec(g.R_w2l, state.pos.x, state.pos.y, state.pos.z);
    const sLoc = mulMat3Vec(g.R_w2l, step.x, step.y, step.z);
    const vLoc = mulMat3Vec(g.R_w2l, state.vel.x, state.vel.y, state.vel.z);
    const dist = Math.hypot(sLoc[0], sLoc[1], sLoc[2]);
    // Sub-step <= 4cm so even Shift-boost can NEVER tunnel through thin walls or furniture!
    const nSteps = Math.max(1, Math.min(24, Math.ceil(dist / 0.04)));
    const sx = sLoc[0] / nSteps;
    const sy = sLoc[1] / nSteps;
    const sz = sLoc[2] / nSteps;
    const startW = state.pos.clone();
    for (let k = 0; k < nSteps; k++) {
      pLoc[0] += sx;
      pLoc[1] += sy;
      pLoc[2] += sz;
      resolveAllCollisionsLocal(pLoc, vLoc, g);
    }
    const newW = mulMat3Vec(g.R_l2w, pLoc[0], pLoc[1], pLoc[2]);
    const newV = mulMat3Vec(g.R_l2w, vLoc[0], vLoc[1], vLoc[2]);
    state.pos.set(newW[0], newW[1], newW[2]);
    state.vel.set(newV[0], newV[1], newV[2]);
    state.orbitTarget.add(state.pos.clone().sub(startW));
    return;
  }
  // Legacy voxel fallback
  const nx = state.pos.x + step.x;
  if (!isPointBlocked(nx, state.pos.y, state.pos.z)) {
    state.pos.x = nx;
    state.orbitTarget.x += step.x;
  } else {
    state.vel.x = 0;
  }
  const ny = state.pos.y + step.y;
  if (!isPointBlocked(state.pos.x, ny, state.pos.z)) {
    state.pos.y = ny;
    state.orbitTarget.y += step.y;
  } else {
    state.vel.y = 0;
  }
  const nz = state.pos.z + step.z;
  if (!isPointBlocked(state.pos.x, state.pos.y, nz)) {
    state.pos.z = nz;
    state.orbitTarget.z += step.z;
  } else {
    state.vel.z = 0;
  }
}

function loadGlbIntoEntity(url, name, parent, transform = null) {
  return new Promise((resolve, reject) => {
    const asset = new pc.Asset(name, 'container', { url });
    asset.on('load', () => {
      const entity = asset.resource.instantiateRenderEntity();
      entity.name = name;
      if (transform) {
        if (transform.position) entity.setLocalPosition(...transform.position);
        if (transform.rotation) entity.setLocalEulerAngles(...transform.rotation);
        if (transform.scale) {
          const s = Array.isArray(transform.scale) ? transform.scale : [transform.scale, transform.scale, transform.scale];
          entity.setLocalScale(...s);
        }
      }
      parent.addChild(entity);
      resolve(entity);
    });
    asset.on('error', (err) => reject(err));
    app.assets.add(asset);
    app.assets.load(asset);
  });
}

function getOrCreateInteriorEnvAtlas(device) {
  if (studioEnvAtlas) return studioEnvAtlas;
  try {
    const w = 128;
    const h = 64;
    const data = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++) {
      const v = y / (h - 1);
      for (let x = 0; x < w; x++) {
        const az = (x / w) * Math.PI * 2;
        let r, g, b;
        if (v < 0.35) {
          const dome = Math.max(0, 1.0 - v / 0.35);
          r = 222 + dome * 33;
          g = 214 + dome * 30;
          b = 200 + dome * 26;
        } else if (v < 0.68) {
          const win1 = Math.exp(-Math.pow(Math.sin(az - 0.3), 2) * 16.0) * Math.exp(-Math.pow((v - 0.48) / 0.14, 2));
          const win2 = Math.exp(-Math.pow(Math.sin(az + 2.8), 2) * 16.0) * Math.exp(-Math.pow((v - 0.48) / 0.14, 2));
          const wg = Math.min(1.0, win1 + win2);
          r = 184 + wg * 71;
          g = 176 + wg * 76;
          b = 164 + wg * 91;
        } else {
          // Bright warm sunlit plaster & oak-floor GI bounce so -Y ceilings and undersides stay airy & natural
          const t = (v - 0.68) / 0.32;
          r = 216 - t * 24;
          g = 204 - t * 26;
          b = 188 - t * 28;
        }
        const idx = (y * w + x) * 4;
        data[idx] = Math.min(255, Math.max(0, Math.round(r)));
        data[idx + 1] = Math.min(255, Math.max(0, Math.round(g)));
        data[idx + 2] = Math.min(255, Math.max(0, Math.round(b)));
        data[idx + 3] = 255;
      }
    }
    const src = new pc.Texture(device, {
      name: 'interior-env-equirect',
      width: w,
      height: h,
      format: pc.PIXELFORMAT_SRGBA8 ?? pc.PIXELFORMAT_RGBA8,
      projection: pc.TEXTUREPROJECTION_EQUIRECT,
      addressU: pc.ADDRESS_REPEAT,
      addressV: pc.ADDRESS_CLAMP_TO_EDGE,
      mipmaps: false,
      levels: [data],
    });
    studioEnvAtlas = pc.EnvLighting.generateAtlas(src, { size: 512 });
    src.destroy();
  } catch (e) {
    console.warn('[viewer] envAtlas fallback:', e);
    studioEnvAtlas = null;
  }
  return studioEnvAtlas;
}

function ensurePracticalRoomLights() {
  if (!app || !collisionGrid || !collisionGrid.R_l2w) return;
  if (!practicalLightsRoot) {
    practicalLightsRoot = new pc.Entity('practical-room-lights');
    app.root.addChild(practicalLightsRoot);
    const specs = [
      // [name, localU, localY, localW, r, g, b, intensity, range] — 9 non-overlapping room lights for locked 60+ FPS!
      ['lamp-living-west',  -5.45, 1.56,  0.85, 1.00, 0.89, 0.72, 0.48, 4.4],
      ['day-living-win',    -5.80, 1.70, -0.05, 0.96, 0.98, 1.00, 0.26, 4.4],
      ['lamp-kitchen-uc',   -1.65, 1.44, -0.88, 1.00, 0.94, 0.82, 0.38, 3.6],
      ['lamp-bath-vanity',   0.24, 1.98, -0.92, 1.00, 0.95, 0.86, 0.32, 2.8],
      ['lamp-hall-mirror',   0.69, 1.15,  0.42, 1.00, 0.98, 0.94, 0.32, 2.8],
      ['lamp-office-flr',    2.05, 1.54, -0.95, 1.00, 0.88, 0.68, 0.38, 3.8],
      ['lamp-bedroom-alc',   4.95, 2.15,  0.75, 1.00, 0.94, 0.84, 0.22, 3.2],
      ['lamp-bedroom-se',    7.42, 1.04,  1.32, 1.00, 0.84, 0.60, 0.40, 3.6],
      ['day-bedroom-win',    7.45, 1.65,  0.05, 0.96, 0.98, 1.00, 0.24, 4.2],
    ];
    for (const [name, u, y, w, r, g, b, intensity, range] of specs) {
      const wp = mulMat3Vec(collisionGrid.R_l2w, u, y, w);
      const ent = new pc.Entity(name);
      ent.addComponent('light', {
        type: 'point',
        color: new pc.Color(r, g, b),
        intensity,
        range,
        castShadows: false,
      });
      ent.setPosition(wp[0], wp[1], wp[2]);
      practicalLightsRoot.addChild(ent);
    }
  }
  practicalLightsRoot.enabled = state.viewMode === 'sim';
}

async function setViewMode(mode) {
  state.viewMode = mode;
  document.querySelectorAll('[data-mode]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mode === mode);
  });

  if (splatEntity) splatEntity.enabled = mode === 'splat';
  if (meshEntity) meshEntity.enabled = mode === 'mesh';
  if (simRootEntity) simRootEntity.enabled = mode === 'sim';
  ensurePracticalRoomLights();

  // Studio clay directional lighting for solid mesh vs PBR ArchViz IBL + practical room lights for semantic hybrid 4k
  if (app && app.scene) {
    if (mode === 'mesh') {
      app.scene.envAtlas = null;
      app.scene.ambientLight = new pc.Color(0.48, 0.49, 0.51);
      if (keyLightEntity && keyLightEntity.light) keyLightEntity.light.intensity = 0.85;
      if (fillLightEntity && fillLightEntity.light) fillLightEntity.light.intensity = 0.45;
    } else if (mode === 'sim') {
      const atlas = getOrCreateInteriorEnvAtlas(app.graphicsDevice);
      app.scene.envAtlas = atlas;
      app.scene.skyboxIntensity = atlas ? 0.58 : 1.0;
      app.scene.ambientLight = atlas ? new pc.Color(0.40, 0.39, 0.38) : new pc.Color(0.72, 0.71, 0.69);
      if (keyLightEntity && keyLightEntity.light) keyLightEntity.light.intensity = 0.52;
      if (fillLightEntity && fillLightEntity.light) fillLightEntity.light.intensity = 0.22;
    } else {
      app.scene.envAtlas = null;
      app.scene.ambientLight = new pc.Color(0.72, 0.71, 0.69);
      if (keyLightEntity && keyLightEntity.light) keyLightEntity.light.intensity = 0.52;
      if (fillLightEntity && fillLightEntity.light) fillLightEntity.light.intensity = 0.28;
    }
  }

  if (mode === 'mesh' && !meshEntity) {
    const rawMeshUrl = (sceneConfig && sceneConfig.meshUrl) || './assets/apartment_mesh.glb';
    const meshUrl = rawMeshUrl.includes('?') ? `${rawMeshUrl}&v=pass31` : `${rawMeshUrl}?v=pass139`;
    if (await urlExists(rawMeshUrl)) {
      setLoading(true, 'loading solid 3d mesh…', 45);
      try {
        meshEntity = await loadGlbIntoEntity(meshUrl, 'apartment-solid-mesh', app.root);
        setLoading(false, 'ready', 100);
        showToast('solid mesh mode');
      } catch (e) {
        console.error(e);
        setLoading(false);
        showToast('could not load solid mesh');
      }
    } else {
      showToast('solid mesh still building…');
    }
  } else if (mode === 'sim' && !simRootEntity) {
    simRootEntity = new pc.Entity('hybrid-textured-root');
    app.root.addChild(simRootEntity);
    const rawHybridUrl = (sceneConfig && sceneConfig.hybridUrl) || './assets/apartment_textured.glb';
    const hybridUrl = rawHybridUrl.includes('?') ? `${rawHybridUrl}&v=pass31` : `${rawHybridUrl}?v=pass139`;
    setLoading(true, 'loading 4k photo-textured hybrid mesh…', 40);
    try {
      if (await urlExists(rawHybridUrl)) {
        await loadGlbIntoEntity(hybridUrl, 'apartment-hybrid-4k', simRootEntity);
        setLoading(false, 'ready', 100);
        showToast('hybrid 4k mode (solid geometry + real video texture)');
      } else {
        setLoading(false);
        showToast('hybrid 4k mesh still baking…');
      }
    } catch (e) {
      console.error(e);
      setLoading(false);
      showToast('could not load hybrid 4k mesh');
    }
  }
}

async function urlExists(url) {
  try {
    const res = await fetch(url, { method: 'HEAD' });
    return res.ok;
  } catch {
    return false;
  }
}

function loadSplat(url, filename = null) {
  setLoading(true, 'loading 3d gaussian splat…', 25);

  if (splatEntity) {
    splatEntity.destroy();
    splatEntity = null;
  }
  if (currentAsset) {
    app.assets.remove(currentAsset);
    currentAsset.unload();
    currentAsset = null;
  }

  const assetName = filename || url.split('/').pop() || 'apartment.sog';
  const fileObj = { url, filename: assetName };
  const asset = new pc.Asset(assetName, 'gsplat', fileObj);
  currentAsset = asset;

  asset.on('progress', (received, total) => {
    if (total > 0) {
      setLoading(true, 'streaming splat data…', 25 + Math.round((received / total) * 70));
    }
  });

  asset.on('error', (err) => {
    console.error('[viewer] Failed to load splat:', err);
    setLoading(true, `failed to load ${assetName} — drop a .ply or .sog file`, 100);
  });

  asset.on('load', () => {
    splatEntity = new pc.Entity('apartment-splat');
    const isUnified = assetName.endsWith('.json') || assetName.endsWith('.sog');
    splatEntity.addComponent('gsplat', {
      asset,
      unified: isUnified,
    });

    const rot = (sceneConfig && sceneConfig.rotationEuler) || [0, 0, 0];
    splatEntity.setLocalEulerAngles(rot[0], rot[1], rot[2]);
    app.root.addChild(splatEntity);

    applyFidelity();
    setLoading(false, 'ready', 100);
    showToast(`loaded ${assetName}`);
  });

  app.assets.add(asset);
  app.assets.load(asset);
}

function renderBookmarks(bookmarks) {
  els.bookmarksBar.innerHTML = '';
  bookmarks.forEach((bm, idx) => {
    const btn = document.createElement('button');
    btn.className = 'bookmark-btn' + (idx === 0 ? ' active' : '');
    btn.type = 'button';
    btn.textContent = bm.name;
    btn.addEventListener('click', () => {
      document.querySelectorAll('.bookmark-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      setCameraPose(bm.position, bm.target, false);
    });
    els.bookmarksBar.appendChild(btn);
  });
}

function bindInputEvents() {
  const canvas = els.canvas;

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  document.addEventListener('pointerlockchange', () => {
    state.pointerLocked = document.pointerLockElement === canvas;
    if (state.pointerLocked) {
      showToast('drone flight active — press esc for cursor');
    }
    updateHintLine();
  });

  canvas.addEventListener('pointerdown', (e) => {
    canvas.focus();
    state.tween = null;

    if (e.pointerType === 'touch') {
      canvas.setPointerCapture(e.pointerId);
      state.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (state.touches.size === 2) {
        const pts = [...state.touches.values()];
        state.lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      }
      return;
    }

    if (state.navMode === 'drone' && e.button === 0 && !state.pointerLocked) {
      // Request Pointer Lock on left-click for silky drone steering
      canvas.requestPointerLock?.();
      return;
    }

    canvas.setPointerCapture(e.pointerId);
    state.dragging = true;
    state.dragMoved = false;
    state.dragButton = e.button;
    state.lastX = e.clientX;
    state.lastY = e.clientY;
  });

  window.addEventListener('mousemove', (e) => {
    if (!state.pointerLocked || state.navMode !== 'drone') return;
    state.tween = null;
    // Standard FPS / Drone steering: move right -> yaw right (-yaw), move up -> pitch up (+pitch)
    const sens = 0.14;
    state.targetYaw -= e.movementX * sens;
    state.targetPitch = pc.math.clamp(state.targetPitch - e.movementY * sens, -85, 85);
  });

  canvas.addEventListener('pointermove', (e) => {
    if (state.pointerLocked) return;

    if (e.pointerType === 'touch') {
      const prev = state.touches.get(e.pointerId);
      if (!prev) return;
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      state.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (state.touches.size === 1) {
        steerCamera(dx, dy);
      } else if (state.touches.size === 2) {
        const pts = [...state.touches.values()];
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        const delta = (dist - state.lastPinchDist) * 0.014 * state.moveSpeed;
        state.lastPinchDist = dist;
        dollyCamera(delta);
      }
      return;
    }

    if (!state.dragging) return;
    const dx = e.clientX - state.lastX;
    const dy = e.clientY - state.lastY;
    if (Math.hypot(dx, dy) > 2) state.dragMoved = true;
    state.lastX = e.clientX;
    state.lastY = e.clientY;

    if (state.dragButton === 0 && !e.shiftKey) {
      steerCamera(dx, dy);
    } else {
      panCamera(dx, dy);
    }
  });

  const endPointer = (e) => {
    state.touches.delete(e.pointerId);
    if (state.touches.size < 2) state.lastPinchDist = 0;
    if (e.pointerType !== 'touch') state.dragging = false;
  };
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);

  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      state.tween = null;
      if (state.navMode === 'drone' && state.pointerLocked) {
        // Scroll adjusts drone throttle speed while flying!
        const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
        state.moveSpeed = pc.math.clamp(+(state.moveSpeed * factor).toFixed(2), 0.2, 4.0);
        applyFidelity();
        showToast(`drone speed ${state.moveSpeed.toFixed(1)}×`);
      } else {
        const delta = -Math.sign(e.deltaY) * Math.min(Math.abs(e.deltaY), 120) * 0.003 * state.moveSpeed;
        dollyCamera(delta);
      }
    },
    { passive: false }
  );

  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    const k = e.key.toLowerCase();
    if (k === ' ') e.preventDefault();
    state.keys.add(k);
    if (['w', 'a', 's', 'd', 'q', 'e', ' ', 'control', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
      state.tween = null;
    }
    if (k === 'c' && !e.ctrlKey && !e.metaKey) {
      copyCurrentView();
    }
  });

  window.addEventListener('keyup', (e) => {
    state.keys.delete(e.key.toLowerCase());
  });

  window.addEventListener('blur', () => {
    state.keys.clear();
  });

  // Drag & drop local .ply / .sog files
  window.addEventListener('dragover', (e) => {
    e.preventDefault();
    els.dropOverlay.classList.remove('hidden');
  });
  window.addEventListener('dragleave', (e) => {
    if (e.relatedTarget === null) els.dropOverlay.classList.add('hidden');
  });
  window.addEventListener('drop', (e) => {
    e.preventDefault();
    els.dropOverlay.classList.add('hidden');
    const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (file) {
      const blobUrl = URL.createObjectURL(file);
      loadSplat(blobUrl, file.name);
    }
  });
}

function steerCamera(dx, dy) {
  const sens = 0.2;
  if (state.navMode === 'orbit') {
    state.targetYaw -= dx * sens;
    state.targetPitch = pc.math.clamp(state.targetPitch - dy * sens, -85, 85);
    state.yaw = state.targetYaw;
    state.pitch = state.targetPitch;
    const fwd = getForwardVec();
    state.pos.copy(state.orbitTarget).sub(fwd.scale(state.orbitDistance));
    applyCameraTransform();
  } else {
    state.targetYaw -= dx * sens;
    state.targetPitch = pc.math.clamp(state.targetPitch - dy * sens, -85, 85);
  }
}

function panCamera(dx, dy) {
  const scale = 0.004 * state.moveSpeed;
  const right = getRightVec();
  const up = new pc.Vec3(0, 1, 0);
  const offset = right.scale(-dx * scale).add(up.scale(dy * scale));
  moveWithCollision(offset);
  applyCameraTransform();
}

function dollyCamera(amount) {
  if (state.navMode === 'orbit') {
    const prevDist = state.orbitDistance;
    state.orbitDistance = pc.math.clamp(state.orbitDistance - amount, 0.25, 18.0);
    const fwd = getForwardVec();
    const desired = state.orbitTarget.clone().sub(fwd.scale(state.orbitDistance));
    const step = desired.sub(state.pos);
    moveWithCollision(step);
    if (state.wallCollision && collisionGrid) {
      state.orbitDistance = pc.math.clamp(state.orbitTarget.distance(state.pos), 0.25, Math.max(prevDist, 18.0));
    }
  } else {
    moveWithCollision(getForwardVec().scale(amount));
  }
  applyCameraTransform();
}

function copyCurrentView() {
  const target = state.pos.clone().add(getForwardVec().scale(1.8));
  const payload = {
    name: 'custom view',
    position: [+state.pos.x.toFixed(3), +state.pos.y.toFixed(3), +state.pos.z.toFixed(3)],
    target: [+target.x.toFixed(3), +target.y.toFixed(3), +target.z.toFixed(3)],
  };
  const text = JSON.stringify(payload, null, 2);
  navigator.clipboard?.writeText(text).then(
    () => showToast('copied camera view json'),
    () => {
      console.log(text);
      showToast('logged camera view to console');
    }
  );
}

function bindUiControls() {
  els.themeToggle.addEventListener('click', () => {
    const cur = document.documentElement.getAttribute('data-theme') || 'dark';
    const next = cur === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem('theme', next);
    syncThemeButton();
  });

  els.fidelityToggle.addEventListener('click', () => {
    const collapsed = els.fidelityPanel.classList.toggle('collapsed');
    els.fidelityToggle.setAttribute('aria-expanded', String(!collapsed));
  });

  document.querySelectorAll('[data-preset]').forEach((btn) => {
    btn.addEventListener('click', () => selectPreset(btn.dataset.preset));
  });

  document.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.addEventListener('click', () => setNavMode(btn.dataset.nav));
  });

  document.querySelectorAll('[data-mode]').forEach((btn) => {
    btn.addEventListener('click', () => setViewMode(btn.dataset.mode));
  });

  const btnCollide = document.getElementById('btn-collide');
  if (btnCollide) {
    btnCollide.addEventListener('click', () => {
      state.wallCollision = !state.wallCollision;
      btnCollide.classList.toggle('active', state.wallCollision);
      btnCollide.textContent = state.wallCollision ? 'walls on' : 'noclip';
      showToast(state.wallCollision ? 'solid wall collisions on' : 'noclip mode (fly through walls)');
    });
  }

  els.sliderDpr.addEventListener('input', () => {
    clearPresetHighlight();
    state.dpr = parseFloat(els.sliderDpr.value);
    applyFidelity();
  });

  els.sliderLod.addEventListener('input', () => {
    clearPresetHighlight();
    state.lodScale = parseFloat(els.sliderLod.value);
    state.budget = state.lodScale > 3.0 ? 0 : Math.round(650_000 * state.lodScale);
    applyFidelity();
  });

  els.sliderFov.addEventListener('input', () => {
    state.fov = parseFloat(els.sliderFov.value);
    applyFidelity();
  });

  els.sliderSpeed.addEventListener('input', () => {
    state.moveSpeed = parseFloat(els.sliderSpeed.value);
    applyFidelity();
  });

  els.btnCopyCam.addEventListener('click', copyCurrentView);
  els.btnResetCam.addEventListener('click', () => {
    const first = sceneConfig && sceneConfig.bookmarks && sceneConfig.bookmarks[0];
    if (first) setCameraPose(first.position, first.target, false);
  });

  els.fileInput.addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (file) {
      const blobUrl = URL.createObjectURL(file);
      loadSplat(blobUrl, file.name);
    }
  });
}

function updateLoop(dt) {
  const safeDt = Math.min(dt, 0.05);

  // Smooth bookmark flight
  if (state.tween) {
    state.tween.t += safeDt / state.tween.duration;
    const u = Math.min(1, state.tween.t);
    const ease = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
    const p = new pc.Vec3().lerp(state.tween.startPos, state.tween.endPos, ease);
    const tgt = new pc.Vec3().lerp(state.tween.startTarget, state.tween.endTarget, ease);
    state.pos.copy(p);
    state.orbitTarget.copy(tgt);
    const { yaw, pitch, dist } = lookAtAngles(p, tgt);
    state.yaw = state.targetYaw = yaw;
    state.pitch = state.targetPitch = pitch;
    state.roll = 0;
    state.orbitDistance = dist;
    applyCameraTransform();
    if (u >= 1) state.tween = null;
    return;
  }

  // Smooth cinematic drone gimbal damping
  const rotDamp = 1 - Math.exp(-18 * safeDt);
  const yawDelta = state.targetYaw - state.yaw;
  state.yaw += yawDelta * rotDamp;
  state.pitch += (state.targetPitch - state.pitch) * rotDamp;

  // Smooth drone flight thrust + subtle banking roll when strafing
  const move = new pc.Vec3(0, 0, 0);
  const fwd = getForwardVec();
  const right = getRightVec();
  let strafeInput = 0;

  if (state.keys.has('w') || state.keys.has('arrowup')) move.add(fwd);
  if (state.keys.has('s') || state.keys.has('arrowdown')) move.sub(fwd);
  if (state.keys.has('d') || state.keys.has('arrowright')) {
    move.add(right);
    strafeInput += 1;
  }
  if (state.keys.has('a') || state.keys.has('arrowleft')) {
    move.sub(right);
    strafeInput -= 1;
  }
  if (state.keys.has(' ') || state.keys.has('e')) move.y += 1;
  if (state.keys.has('q') || state.keys.has('control')) move.y -= 1;

  const boost = state.keys.has('shift') ? 2.2 : 1.0;
  if (move.lengthSq() > 0) {
    move.normalize().scale(2.4 * state.moveSpeed * boost);
  }

  // Gentle cinewhoop-style inertia
  const moveDamp = 1 - Math.exp(-7.5 * safeDt);
  state.vel.lerp(state.vel, move, moveDamp);

  // Subtle roll bank (~2.2 deg) when strafing in drone mode
  const targetRoll = state.navMode === 'drone' ? -strafeInput * 2.2 : 0;
  state.roll += (targetRoll - state.roll) * (1 - Math.exp(-8 * safeDt));

  let changed = Math.abs(yawDelta) > 1e-4 || Math.abs(state.targetPitch - state.pitch) > 1e-4 || Math.abs(state.roll) > 1e-3;
  if (state.vel.lengthSq() > 1e-6) {
    const step = state.vel.clone().scale(safeDt);
    moveWithCollision(step);
    changed = true;
  }
  if (changed) {
    applyCameraTransform();
  }
}

async function init() {
  syncThemeButton();
  bindUiControls();
  bindInputEvents();

  setLoading(true, 'loading config…', 10);
  try {
    const res = await fetch('./config.json', { cache: 'no-store' });
    sceneConfig = await res.json();
  } catch {
    sceneConfig = {
      sceneUrl: './assets/lod-meta.json',
      fallbackSceneUrl: './assets/scene.sog',
      defaultPreset: 'high',
      bookmarks: [{ name: 'overview', position: [-1.25, 1.55, 1.85], target: [0.1, 0.82, -0.75] }],
    };
  }

  setLoading(true, 'initializing webgpu / webgl2…', 18);
  const graphicsDevice = await pc.createGraphicsDevice(els.canvas, {
    deviceTypes: [pc.DEVICETYPE_WEBGPU, pc.DEVICETYPE_WEBGL2],
    antialias: false,
    powerPreference: 'high-performance',
  });
  rendererLabel = graphicsDevice.isWebGPU ? 'webgpu' : 'webgl2';

  app = new pc.Application(els.canvas, { graphicsDevice });
  app.setCanvasFillMode(pc.FILLMODE_FILL_WINDOW);
  app.setCanvasResolution(pc.RESOLUTION_AUTO);
  app.start();

  window.addEventListener('resize', () => app.resizeCanvas());

  cameraEntity = new pc.Entity('main-camera');
  cameraEntity.addComponent('camera', {
    clearColor: getThemeClearColor(),
    fov: state.fov,
    nearClip: 0.03,
    farClip: 250,
  });
  app.root.addChild(cameraEntity);

  // Balanced interior lighting so real baked photo textures look natural without harsh double-shadows
  app.scene.ambientLight = new pc.Color(0.92, 0.92, 0.91);
  keyLightEntity = new pc.Entity('interior-key-light');
  keyLightEntity.addComponent('light', {
    type: 'directional',
    color: new pc.Color(1.0, 0.98, 0.95),
    intensity: 0.28,
  });
  keyLightEntity.setLocalEulerAngles(55, 35, 0);
  app.root.addChild(keyLightEntity);

  fillLightEntity = new pc.Entity('interior-fill-light');
  fillLightEntity.addComponent('light', {
    type: 'directional',
    color: new pc.Color(0.92, 0.94, 1.0),
    intensity: 0.16,
  });
  fillLightEntity.setLocalEulerAngles(-35, -145, 0);
  app.root.addChild(fillLightEntity);

  loadCollisionGrid((sceneConfig && sceneConfig.collisionUrl) || './assets/collision.json');

  if (sceneConfig.bookmarks && sceneConfig.bookmarks.length > 0) {
    renderBookmarks(sceneConfig.bookmarks);
    setCameraPose(sceneConfig.bookmarks[0].position, sceneConfig.bookmarks[0].target, true);
  }

  selectPreset(sceneConfig.defaultPreset || 'high');
  updateHintLine();

  let frameCount = 0;
  let elapsed = 0;
  app.on('update', (dt) => {
    updateLoop(dt);
    frameCount++;
    elapsed += dt;
    if (elapsed >= 0.5) {
      const fps = Math.round(frameCount / elapsed);
      const w = app.graphicsDevice.width;
      const h = app.graphicsDevice.height;
      const colTag = collisionGrid && collisionGrid.version === 2 ? ' · col v2' : '';
      els.statsLine.textContent = `${fps} fps · ${rendererLabel} · ${w}×${h}${colTag}`;
      frameCount = 0;
      elapsed = 0;
    }
  });

  const primaryOk = sceneConfig.sceneUrl && (await urlExists(sceneConfig.sceneUrl));
  if (primaryOk) {
    loadSplat(sceneConfig.sceneUrl);
  } else if (sceneConfig.fallbackSceneUrl && (await urlExists(sceneConfig.fallbackSceneUrl))) {
    loadSplat(sceneConfig.fallbackSceneUrl);
  } else {
    setLoading(true, 'no scene yet — drop a .ply or .sog file here, or run pipeline.py', 100);
  }
}

  // Expose clean inspection/verification helper on window for live QA
  window.__viewerDebug = {
    getState: () => ({
      viewMode: state.viewMode,
      wallCollision: state.wallCollision,
      collisionVersion: collisionGrid ? collisionGrid.version : 0,
      pos: [state.pos.x, state.pos.y, state.pos.z],
      localPos: collisionGrid && collisionGrid.version === 2
        ? mulMat3Vec(collisionGrid.R_w2l, state.pos.x, state.pos.y, state.pos.z)
        : null,
      yaw: state.yaw,
      pitch: state.pitch,
    }),
    setLocalPose: (u, y, w, tu, ty, tw) => {
      if (!collisionGrid || collisionGrid.version !== 2) return false;
      const pW = mulMat3Vec(collisionGrid.R_l2w, u, y, w);
      const tW = mulMat3Vec(collisionGrid.R_l2w, tu, ty, tw);
      setCameraPose(pW, tW, true);
      return true;
    },
    testLocalMove: (du, dy, dw, steps = 1) => {
      if (!collisionGrid || collisionGrid.version !== 2) return null;
      const stepW = mulMat3Vec(collisionGrid.R_l2w, du / steps, dy / steps, dw / steps);
      const vW = mulMat3Vec(collisionGrid.R_l2w, du, dy, dw);
      state.vel.set(vW[0], vW[1], vW[2]);
      for (let i = 0; i < steps; i++) {
        moveWithCollision(new pc.Vec3(stepW[0], stepW[1], stepW[2]));
      }
      applyCameraTransform();
      return mulMat3Vec(collisionGrid.R_w2l, state.pos.x, state.pos.y, state.pos.z);
    },
  };

  init().catch((err) => {
  console.error(err);
  setLoading(true, `error initializing viewer: ${err.message}`, 100);
});
