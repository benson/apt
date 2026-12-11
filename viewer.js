import * as pc from './vendor/playcanvas.mjs';
import { createLiveWorld } from './live_world.js?v=live70';

const UA = (typeof navigator !== 'undefined' && navigator.userAgent) || '';
const isInAppBrowser = /Instagram|FBAN|FBAV|TikTok|BytedanceWebview|Snapchat|Line\/|Twitter|LinkedInApp|MicroMessenger|wv\)|; wv/i.test(UA);
const isCoarsePointer = () => Boolean(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
const isMobileViewport = () => isInAppBrowser || /iPhone|iPad|iPod|Android|Mobile/i.test(UA) || isCoarsePointer() || window.innerWidth <= 768;
const getResponsiveFov = () => (window.innerWidth <= 640 && window.innerHeight > window.innerWidth ? 74 : 65);

// Initialize self-hosted 29KB meshopt decoder (zero CDN, fast mobile/in-app browser decompression!)
if (typeof pc.meshoptInitialize === 'function') {
  pc.meshoptInitialize({ url: './vendor/meshopt_decoder.mjs' });
}

const els = {
  canvas: document.getElementById('splat-canvas'),
  loadingOverlay: document.getElementById('loading-overlay'),
  loadingBar: document.getElementById('loading-bar'),
  loadingStatus: document.getElementById('loading-status'),
  nb3Toggle: document.getElementById('nb3-toggle'),
  soundToggle: document.getElementById('sound-toggle'),
  fidelityToggle: document.getElementById('fidelity-toggle'),
  fidelityPanel: document.getElementById('fidelity-panel'),
  themeToggle: document.getElementById('theme-toggle'),
  reticle: document.getElementById('reticle'),
  interactPrompt: document.getElementById('interact-prompt'),
  statsLine: document.getElementById('stats-line'),
  bookmarksBar: document.getElementById('bookmarks-bar'),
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
let liveClocks = null;
let liveWorld = null;
let nb3Demo = null;
let lastPresence = null;
let currentAsset = null;
let sceneConfig = null;
let rendererLabel = 'webgl2';
let collisionGrid = null;

const state = {
  viewMode: 'sim', // 'sim' | 'splat' | 'mesh'
  wallCollision: true,
  navMode: 'drone', // 'drone' | 'orbit'
  moveSpeed: 1.0,
  dpr: isInAppBrowser ? 1.0 : (isMobileViewport() ? Math.min(window.devicePixelRatio || 1, 1.55) : 1.35),
  lodScale: 1.8,
  fov: getResponsiveFov(),
  budget: 2_000_000,
  touchThrust: 0,
  touchTap: null,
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

function showToast() {
  // Action toast popups disabled for a cleaner, more immersive experience
  if (els.toast) els.toast.classList.add('hidden');
}

function setLoading(visible, status = '', progress = null) {
  if (status) els.loadingStatus.textContent = status;
  if (progress !== null) {
    els.loadingBar.style.width = `${Math.max(8, Math.min(100, progress))}%`;
  }
  els.loadingOverlay.classList.toggle('hidden', !visible);
}

function getThemeClearColor() {
  return new pc.Color(0.047, 0.047, 0.055, 1);
}

function syncThemeButton() {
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
}

function setInteractPrompt(_item) {
  // Hover text removed — reticle/cursor color change indicates interactivity cleanly
}

function updateHintLine() {
  // Top-left hint text removed for a cleaner viewport (controls live inside Menu)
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
    const bust = url.includes('?') ? `${url}&v=live43` : `${url}?v=live43`;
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

async function loadGlbIntoEntity(url, name, parent, transform = null, onProgress = null) {
  let loadUrl = url;
  let blobUrl = null;
  if (onProgress && typeof fetch === 'function') {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const enc = (res.headers.get('content-encoding') || '').toLowerCase();
      const total = enc && enc !== 'identity' ? 0 : (Number(res.headers.get('content-length')) || 0);
      if (res.body && typeof res.body.getReader === 'function') {
        const reader = res.body.getReader();
        const chunks = [];
        let received = 0;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          chunks.push(value);
          received += value.byteLength;
          onProgress(received, total);
        }
        const blob = new Blob(chunks, { type: 'model/gltf-binary' });
        blobUrl = URL.createObjectURL(blob);
        loadUrl = blobUrl;
      }
    } catch {
      loadUrl = url;
    }
  }

  return new Promise((resolve, reject) => {
    const asset = new pc.Asset(name, 'container', { url: loadUrl, filename: `${name}.glb` });
    const cleanup = () => {
      if (blobUrl) {
        URL.revokeObjectURL(blobUrl);
        blobUrl = null;
      }
    };
    asset.on('load', () => {
      cleanup();
      try {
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
      } catch (e) {
        reject(e);
      }
    });
    asset.on('error', (err) => {
      cleanup();
      reject(err);
    });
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

const TIDBYT_LIVE_URL = 'https://apt-tidbyt-live.bensonperry.workers.dev/latest';
const TIDBYT_W = 64;
const TIDBYT_H = 32;
const TIDBYT_SCALE = 4; // 256x128 LED dot-matrix canvas
const TIDBYT_BG_MAX = 0.38;
const TIDBYT_LEVELS = 16;
const TIDBYT_TAU = Math.PI * 2;

const TIDBYT_STYLES = {
  ocean: {
    pal: [[4, 2, 24], [8, 20, 70], [40, 10, 90], [10, 70, 95], [30, 110, 90]],
    fn: (x, y, t, sinT, cosT) =>
      (Math.sin(x * 5.0 + 2.0 * sinT + t) +
        Math.sin((x * 3.0 + y * 4.0) - 2.0 * t) +
        Math.sin(Math.hypot(x - 0.5 - 0.3 * cosT, y - 0.5 - 0.3 * sinT) * 9.0 - t) + 3.0) / 6.0,
  },
  ember: {
    pal: [[20, 2, 0], [70, 10, 0], [120, 30, 0], [170, 70, 5], [200, 120, 20]],
    fn: (x, y, t) =>
      (Math.sin(TIDBYT_TAU * (2.0 * y + 0.3 * x) + t) +
        0.6 * Math.sin(TIDBYT_TAU * (3.0 * y - 0.5 * x) + 2.0 * t) +
        0.4 * Math.sin(TIDBYT_TAU * 1.5 * x - t) + 2.0) / 4.0,
  },
  aurora: {
    pal: [[2, 6, 16], [0, 40, 40], [0, 90, 60], [40, 120, 90], [90, 40, 120]],
    fn: (x, y, t) =>
      ((Math.sin(TIDBYT_TAU * 1.2 * x + t + 1.5 * Math.sin(TIDBYT_TAU * 0.5 * x + t)) +
        0.5 * Math.sin(TIDBYT_TAU * 2.1 * x - t + 0.5 * Math.sin(TIDBYT_TAU * y)) + 1.5) / 3.0) *
      (1.0 - 0.55 * y),
  },
  lavender: {
    pal: [[12, 4, 24], [40, 10, 70], [90, 30, 110], [140, 60, 120], [180, 100, 140]],
    fn: (x, y, t) =>
      (Math.sin(TIDBYT_TAU * (1.5 * x + y) - t) +
        0.5 * Math.sin(TIDBYT_TAU * (0.7 * x - 1.3 * y) + t) + 1.5) / 3.0,
  },
  forest: {
    pal: [[2, 10, 4], [10, 40, 15], [30, 80, 25], [70, 110, 30], [140, 120, 40]],
    fn: (x, y, t, _s, _c, bx, by) => {
      let v = 0;
      for (let i = 0; i < 3; i++) {
        const dx = x - bx[i];
        const dy = (y - by[i]) * 0.6;
        v += Math.exp(-(dx * dx + dy * dy) / 0.03);
      }
      return Math.min(1.0, Math.max(0.0, v / 1.4));
    },
  },
  mono: {
    pal: [[2, 4, 14], [6, 12, 36], [10, 20, 56], [14, 28, 72], [18, 36, 88]],
    fn: (x, y, t) =>
      0.45 +
      0.25 *
        Math.sin(TIDBYT_TAU * 3.0 * x + t + 0.8 * Math.sin(TIDBYT_TAU * 2.0 * y - t)) *
        Math.sin(TIDBYT_TAU * 1.5 * y + t),
  },
  sunset: {
    pal: [[20, 4, 30], [90, 20, 60], [170, 50, 50], [210, 100, 40], [230, 160, 60]],
    fn: (x, y, t) =>
      Math.min(
        1.0,
        Math.max(0.0, y + 0.1 * Math.sin(TIDBYT_TAU * 1.5 * x + t) + 0.06 * Math.sin(TIDBYT_TAU * 0.7 * x - 2.0 * t) + 0.05)
      ),
  },
};

// Precompute palette scale & 64x32 normalized grid once
for (const key of Object.keys(TIDBYT_STYLES)) {
  const s = TIDBYT_STYLES[key];
  let mx = 1;
  for (const c of s.pal) mx = Math.max(mx, c[0], c[1], c[2]);
  s.scale = (TIDBYT_BG_MAX * 255.0) / mx;
}
const TIDBYT_GRID_X = new Float32Array(TIDBYT_W * TIDBYT_H);
const TIDBYT_GRID_Y = new Float32Array(TIDBYT_W * TIDBYT_H);
for (let py = 0; py < TIDBYT_H; py++) {
  for (let px = 0; px < TIDBYT_W; px++) {
    const idx = py * TIDBYT_W + px;
    TIDBYT_GRID_X[idx] = px / TIDBYT_W;
    TIDBYT_GRID_Y[idx] = py / TIDBYT_H;
  }
}

const NYC_TIME_FMT = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  hour: 'numeric',
  minute: '2-digit',
  second: '2-digit',
  hour12: true,
});

const SEVEN_SEG_MAP = {
  '0': [1, 1, 1, 0, 1, 1, 1],
  '1': [0, 0, 1, 0, 0, 1, 0],
  '2': [1, 0, 1, 1, 1, 0, 1],
  '3': [1, 0, 1, 1, 0, 1, 1],
  '4': [0, 1, 1, 1, 0, 1, 0],
  '5': [1, 1, 0, 1, 0, 1, 1],
  '6': [1, 1, 0, 1, 1, 1, 1],
  '7': [1, 0, 1, 0, 0, 1, 0],
  '8': [1, 1, 1, 1, 1, 1, 1],
  '9': [1, 1, 1, 1, 0, 1, 1],
};

function drawSevenSegDigit(ctx, ch, x, y, w, h, t) {
  const segs = SEVEN_SEG_MAP[ch];
  if (!segs) return;
  const midY = y + Math.round((h - t) * 0.5);
  const topH = midY - y + Math.round(t * 0.5);
  const botH = y + h - midY;
  // [top, top-left, top-right, mid, bot-left, bot-right, bot]
  if (segs[0]) ctx.fillRect(x, y, w, t);
  if (segs[1]) ctx.fillRect(x, y, t, topH);
  if (segs[2]) ctx.fillRect(x + w - t, y, t, topH);
  if (segs[3]) ctx.fillRect(x, midY, w, t);
  if (segs[4]) ctx.fillRect(x, midY, t, botH);
  if (segs[5]) ctx.fillRect(x + w - t, midY, t, botH);
  if (segs[6]) ctx.fillRect(x, y + h - t, w, t);
}

function getNycClockParts() {
  const parts = NYC_TIME_FMT.formatToParts(new Date());
  let hour = '12', minute = '00', second = '00';
  for (const p of parts) {
    if (p.type === 'hour') hour = p.value;
    else if (p.type === 'minute') minute = p.value;
    else if (p.type === 'second') second = p.value;
  }
  return { hour, minute, second: parseInt(second, 10) || 0 };
}

function renderOvenClockCanvas(ctx, w, h) {
  const { hour, minute, second } = getNycClockParts();
  ctx.fillStyle = '#0a0f14';
  ctx.fillRect(0, 0, w, h);

  const digitW = 36;
  const digitH = 58;
  const segT = 8;
  const gap = 11;
  const colonW = 14;
  const chars = [...hour, ':', ...minute];
  let totalW = 0;
  for (let i = 0; i < chars.length; i++) {
    totalW += chars[i] === ':' ? colonW : digitW;
    if (i < chars.length - 1) totalW += gap;
  }
  let cx = Math.round((w - totalW) * 0.5);
  const cy = Math.round((h - digitH) * 0.5);

  ctx.save();
  ctx.shadowColor = 'rgba(72, 232, 255, 0.72)';
  ctx.shadowBlur = 7;
  ctx.fillStyle = '#5ee8ff';
  for (const ch of chars) {
    if (ch === ':') {
      if (second % 2 === 0) {
        const dotX = cx + Math.round((colonW - segT) * 0.5);
        ctx.fillRect(dotX, cy + 14, segT, segT);
        ctx.fillRect(dotX, cy + digitH - 14 - segT, segT, segT);
      }
      cx += colonW + gap;
    } else {
      drawSevenSegDigit(ctx, ch, cx, cy, digitW, digitH, segT);
      cx += digitW + gap;
    }
  }
  ctx.restore();
}

function initLiveClocks(rootEntity) {
  if (!app || !rootEntity) return;
  const tidbytMats = new Set();
  const ovenClockMats = new Set();
  const renders = rootEntity.findComponents('render');
  for (const r of renders) {
    for (const mi of r.meshInstances || []) {
      const m = mi.material;
      if (!m || !m.name) continue;
      if (m.name === 'mat_tidbyt_screen') tidbytMats.add(m);
      else if (m.name === 'oven_clock') ovenClockMats.add(m);
    }
  }

  const device = app.graphicsDevice;
  const texFmt = pc.PIXELFORMAT_SRGBA8 ?? pc.PIXELFORMAT_RGBA8;

  // 1) Live Tidbyt Gen 2 (64x32 exact pixlet foreground + animated compose.py color fields)
  let tidbytState = null;
  if (tidbytMats.size > 0) {
    const dispW = TIDBYT_W * TIDBYT_SCALE;
    const dispH = TIDBYT_H * TIDBYT_SCALE;
    const dispCanvas = document.createElement('canvas');
    dispCanvas.width = dispW;
    dispCanvas.height = dispH;
    const dispCtx = dispCanvas.getContext('2d', { alpha: false });
    const dispImg = dispCtx.createImageData(dispW, dispH);

    const fgCanvas = document.createElement('canvas');
    fgCanvas.width = TIDBYT_W;
    fgCanvas.height = TIDBYT_H;
    const fgCtx = fgCanvas.getContext('2d', { willReadFrequently: true });

    const firstMat = [...tidbytMats][0];
    const origMap = firstMat.emissiveMap || firstMat.diffuseMap;
    const tex = new pc.Texture(device, {
      name: 'live-tidbyt-screen',
      width: dispW,
      height: dispH,
      format: origMap ? origMap.format : texFmt,
      magFilter: pc.FILTER_LINEAR,
      minFilter: pc.FILTER_LINEAR,
      addressU: pc.ADDRESS_CLAMP_TO_EDGE,
      addressV: pc.ADDRESS_CLAMP_TO_EDGE,
      mipmaps: false,
      flipY: false,
    });

    tidbytState = {
      mats: [...tidbytMats],
      tex,
      bound: false,
      dispCanvas,
      dispCtx,
      dispImg,
      fgCanvas,
      fgCtx,
      fgRgb: new Uint8Array(TIDBYT_W * TIDBYT_H * 3),
      lit: new Uint8Array(TIDBYT_W * TIDBYT_H),
      halo: new Uint8Array(TIDBYT_W * TIDBYT_H),
      hasFg: false,
      styles: ['ocean', 'ember', 'aurora', 'lavender', 'forest', 'mono', 'sunset'],
      styleOffset: 0,
      activeStyle: 'ocean',
      updatedAt: null,
      temp: null,
      trains: null,
      brightness: null,
      lastFetchMs: 0,
      lastRenderMs: 0,
      framesRendered: 0,
      fetching: false,
      lastError: null,
      bx: new Float32Array(3),
      by: new Float32Array(3),
    };
  }

  // 2) Live NYC Kitchen Digital Clocks (stove + microwave + standing desk handset)
  let ovenState = null;
  if (ovenClockMats.size > 0) {
    const cw = 256;
    const ch = 96;
    const clockCanvas = document.createElement('canvas');
    clockCanvas.width = cw;
    clockCanvas.height = ch;
    const clockCtx = clockCanvas.getContext('2d', { alpha: false });
    renderOvenClockCanvas(clockCtx, cw, ch);

    const firstMat = [...ovenClockMats][0];
    const origMap = firstMat.emissiveMap || firstMat.diffuseMap;
    const clockTex = new pc.Texture(device, {
      name: 'live-oven-clock',
      width: cw,
      height: ch,
      format: origMap ? origMap.format : texFmt,
      magFilter: pc.FILTER_LINEAR,
      minFilter: pc.FILTER_LINEAR,
      addressU: pc.ADDRESS_CLAMP_TO_EDGE,
      addressV: pc.ADDRESS_CLAMP_TO_EDGE,
      mipmaps: false,
      flipY: false,
    });
    clockTex.setSource(clockCanvas);
    for (const m of ovenClockMats) {
      m.diffuseMap = clockTex;
      m.emissiveMap = clockTex;
      m.emissive.set(0.95, 1.0, 1.0);
      m.update();
    }
    ovenState = {
      mats: [...ovenClockMats],
      tex: clockTex,
      canvas: clockCanvas,
      ctx: clockCtx,
      lastSec: -1,
    };
  }

  liveClocks = { tidbyt: tidbytState, oven: ovenState };
  if (tidbytState) {
    fetchTidbytLiveFrame();
  }
}

async function fetchTidbytLiveFrame() {
  if (!liveClocks || !liveClocks.tidbyt || liveClocks.tidbyt.fetching) return;
  const st = liveClocks.tidbyt;
  st.fetching = true;
  st.lastFetchMs = performance.now();
  try {
    const res = await fetch(TIDBYT_LIVE_URL, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!data || !data.ok || !data.fgPngBase64) {
      throw new Error((data && data.error) || 'invalid live payload');
    }
    const img = new Image();
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = () => reject(new Error('failed decoding fgPngBase64'));
      img.src = `data:image/png;base64,${data.fgPngBase64}`;
    });

    st.fgCtx.clearRect(0, 0, TIDBYT_W, TIDBYT_H);
    st.fgCtx.drawImage(img, 0, 0, TIDBYT_W, TIDBYT_H);
    const px = st.fgCtx.getImageData(0, 0, TIDBYT_W, TIDBYT_H).data;
    st.lit.fill(0);
    st.halo.fill(0);
    for (let i = 0; i < TIDBYT_W * TIDBYT_H; i++) {
      const r = px[i * 4];
      const g = px[i * 4 + 1];
      const b = px[i * 4 + 2];
      st.fgRgb[i * 3] = r;
      st.fgRgb[i * 3 + 1] = g;
      st.fgRgb[i * 3 + 2] = b;
      if (r + g + b > 0) st.lit[i] = 1;
    }
    for (let y = 0; y < TIDBYT_H; y++) {
      for (let x = 0; x < TIDBYT_W; x++) {
        if (!st.lit[y * TIDBYT_W + x]) continue;
        for (let dy = -1; dy <= 1; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= TIDBYT_H) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx;
            if (nx < 0 || nx >= TIDBYT_W) continue;
            st.halo[ny * TIDBYT_W + nx] = 1;
          }
        }
      }
    }

    if (Array.isArray(data.styles) && data.styles.length > 0) {
      const valid = data.styles.filter((k) => Boolean(TIDBYT_STYLES[k]));
      if (valid.length > 0) st.styles = valid;
    }
    st.updatedAt = data.updatedAt || null;
    st.temp = data.temp ?? null;
    st.trains = data.trains || null;
    st.brightness = data.brightness ?? null;
    st.hasFg = true;
    st.lastError = null;

    if (data.presence) {
      lastPresence = data.presence;
      if (liveWorld) liveWorld.setPresence(lastPresence);
    }

    renderTidbytFrame(Date.now());
  } catch (err) {
    st.lastError = err ? String(err.message || err) : 'fetch error';
  } finally {
    st.fetching = false;
  }
}

function renderTidbytFrame(nowMs) {
  if (!liveClocks || !liveClocks.tidbyt || !liveClocks.tidbyt.hasFg) return;
  const st = liveClocks.tidbyt;
  const styleIdx = (Math.floor(nowMs / 15000) + (st.styleOffset || 0)) % st.styles.length;
  const styleName = st.styles[styleIdx] || 'ocean';
  const style = TIDBYT_STYLES[styleName] || TIDBYT_STYLES.ocean;
  st.activeStyle = styleName;

  const t = TIDBYT_TAU * ((nowMs % 15000) / 15000);
  const sinT = Math.sin(t);
  const cosT = Math.cos(t);
  if (styleName === 'forest') {
    for (let i = 0; i < 3; i++) {
      const ph = (i * TIDBYT_TAU) / 3.0;
      st.bx[i] = 0.5 + 0.38 * Math.cos(t + ph);
      st.by[i] = 0.5 + 0.35 * Math.sin(2.0 * t + ph);
    }
  }

  const pal = style.pal;
  const palN = pal.length - 1;
  const palScale = style.scale;
  const fn = style.fn;
  const out = st.dispImg.data;
  const dispW = TIDBYT_W * TIDBYT_SCALE;

  for (let py = 0; py < TIDBYT_H; py++) {
    const rowOff = py * TIDBYT_W;
    for (let px = 0; px < TIDBYT_W; px++) {
      const idx = rowOff + px;
      let r, g, b;
      if (st.lit[idx]) {
        r = st.fgRgb[idx * 3];
        g = st.fgRgb[idx * 3 + 1];
        b = st.fgRgb[idx * 3 + 2];
      } else {
        let v = fn(TIDBYT_GRID_X[idx], TIDBYT_GRID_Y[idx], t, sinT, cosT, st.bx, st.by);
        v = Math.round(v * TIDBYT_LEVELS) / TIDBYT_LEVELS;
        if (v < 0) v = 0;
        else if (v > 1) v = 1;
        const scaled = v * palN;
        const pi = Math.min(palN - 1, scaled | 0);
        const pf = scaled - pi;
        const c0 = pal[pi];
        const c1 = pal[pi + 1];
        const mult = st.halo[idx] ? palScale * 0.25 : palScale;
        r = Math.min(255, Math.max(0, Math.round((c0[0] + (c1[0] - c0[0]) * pf) * mult)));
        g = Math.min(255, Math.max(0, Math.round((c0[1] + (c1[1] - c0[1]) * pf) * mult)));
        b = Math.min(255, Math.max(0, Math.round((c0[2] + (c1[2] - c0[2]) * pf) * mult)));
      }

      // Render crisp 4x4 physical LED cell (3x3 luminous diode core + 1px dark matrix pitch)
      const baseX = px * TIDBYT_SCALE;
      const baseY = py * TIDBYT_SCALE;
      const dimR = (r * 0.28) | 0;
      const dimG = (g * 0.28) | 0;
      const dimB = (b * 0.28) | 0;
      for (let sy = 0; sy < TIDBYT_SCALE; sy++) {
        const dstRow = ((baseY + sy) * dispW + baseX) * 4;
        const edgeY = sy === TIDBYT_SCALE - 1;
        for (let sx = 0; sx < TIDBYT_SCALE; sx++) {
          const o = dstRow + sx * 4;
          const isGap = edgeY || sx === TIDBYT_SCALE - 1;
          out[o] = isGap ? dimR : r;
          out[o + 1] = isGap ? dimG : g;
          out[o + 2] = isGap ? dimB : b;
          out[o + 3] = 255;
        }
      }
    }
  }

  st.dispCtx.putImageData(st.dispImg, 0, 0);
  if (!st.bound) {
    st.tex.setSource(st.dispCanvas);
    for (const m of st.mats) {
      m.diffuseMap = st.tex;
      m.emissiveMap = st.tex;
      m.emissive.set(1.12, 1.12, 1.12);
      m.update();
    }
    st.bound = true;
  } else {
    st.tex.upload();
  }
  st.framesRendered++;
}

function updateLiveClocks() {
  if (!liveClocks || !simRootEntity || !simRootEntity.enabled) return;
  const perfNow = performance.now();
  const wallNow = Date.now();

  if (liveClocks.tidbyt) {
    const st = liveClocks.tidbyt;
    if (perfNow - st.lastFetchMs >= 30_000) {
      fetchTidbytLiveFrame();
    }
    let tidbytNear = true;
    if (st.bound && collisionGrid && collisionGrid.R_w2l) {
      const lp = mulMat3Vec(collisionGrid.R_w2l, state.pos.x, state.pos.y, state.pos.z);
      tidbytNear = lp[0] < 1.2;
    }
    const tidbytMinMs = isMobileViewport() ? 220 : 100;
    if (st.hasFg && tidbytNear && perfNow - st.lastRenderMs >= tidbytMinMs) {
      st.lastRenderMs = perfNow;
      renderTidbytFrame(wallNow);
    }
  }

  if (liveClocks.oven) {
    const sec = Math.floor(wallNow / 1000);
    if (sec !== liveClocks.oven.lastSec) {
      liveClocks.oven.lastSec = sec;
      renderOvenClockCanvas(liveClocks.oven.ctx, liveClocks.oven.canvas.width, liveClocks.oven.canvas.height);
      liveClocks.oven.tex.upload();
    }
  }
}

function ensurePracticalRoomLights() {
  if (!app || !collisionGrid || !collisionGrid.R_l2w) return;
  if (!practicalLightsRoot) {
    practicalLightsRoot = new pc.Entity('practical-room-lights');
    app.root.addChild(practicalLightsRoot);
    const specs = [
      // [name, localU, localY, localW, r, g, b, intensity, range] — physically tight room ranges so GPU Clustered Lighting skips distant rooms with ZERO popping!
      // 1) Room ceiling fixtures & practical lamps (ALL turn to 0.0 when switched off!)
      ['lamp-living-west',  -5.45, 1.56,  0.85, 1.00, 0.86, 0.64, 0.72, 4.2],
      ['ceil-living',       -4.75, 2.14,  0.20, 1.00, 0.92, 0.78, 0.92, 5.2],
      ['lamp-kitchen-uc',   -1.65, 1.44, -0.88, 1.00, 0.92, 0.78, 0.74, 3.6],
      ['ceil-kitchen',      -2.05, 2.58, -0.15, 1.00, 0.94, 0.84, 0.00, 4.2], // Off by default
      ['lamp-bath-vanity',   0.24, 1.98, -0.92, 1.00, 0.94, 0.84, 0.78, 2.0],
      ['lamp-hall-mirror',   0.69, 1.15,  0.42, 1.00, 0.97, 0.92, 0.58, 2.2],
      ['lamp-office-flr',    2.05, 1.54, -0.95, 1.00, 0.85, 0.62, 0.64, 2.2],
      ['ceil-office',        2.76, 2.14, -0.10, 1.00, 0.92, 0.78, 0.88, 3.1],
      ['lamp-happylight',    3.58, 0.92, -0.78, 1.00, 0.97, 0.90, 0.46, 1.5],
      ['lamp-bedroom-alc',   4.95, 2.15,  0.75, 1.00, 0.92, 0.80, 0.00, 3.0], // Controlled with bedroom ceiling
      ['ceil-bedroom',       6.20, 2.14,  0.25, 1.00, 0.91, 0.76, 0.88, 4.5],
      ['lamp-bedroom-se',    7.42, 1.04,  1.32, 1.00, 0.82, 0.56, 0.68, 3.6],
      // 2) Twin horizontal Philips Hue Play Light Bars angled 45° back behind office monitors for soft wall-wash bias lighting!
      ['hue-bar-L',          2.74, 0.98, -1.20, 1.00, 0.66, 0.34, 0.62, 1.75],
      ['hue-bar-R',          3.30, 0.98, -1.20, 1.00, 0.66, 0.34, 0.62, 1.45],
      // 3) Real Electronics Lights (the ONLY indoor lights left glowing when all room lights are off!)
      ['elec-tidbyt',       -3.83, 1.60, -0.66, 1.00, 0.74, 0.42, 0.14, 1.5],
      ['elec-echo',          7.50, 0.86,  1.32, 0.15, 0.82, 1.00, 0.12, 1.3],
      ['elec-kitchen-clk',  -1.95, 1.32, -0.78, 0.38, 0.86, 1.00, 0.08, 1.4],
      // 4) Real Multi-Bounce Diffuse Wall/Ceiling Radiosity Nodes (tight per-room footprint -> zero over-overlap!)
      ['bounce-living',     -4.65, 1.48,  0.15, 0.96, 0.95, 0.92, 0.0, 4.6],
      ['bounce-kitchen',    -2.15, 1.45, -0.15, 0.96, 0.95, 0.92, 0.0, 2.8],
      ['bounce-hallway',    -0.05, 1.45,  0.76, 0.96, 0.95, 0.92, 0.0, 1.9],
      ['bounce-bath',        0.35, 1.42, -0.55, 0.96, 0.95, 0.92, 0.0, 1.7],
      ['bounce-office',      2.76, 1.46, -0.05, 0.96, 0.95, 0.92, 0.0, 2.6],
      ['bounce-bedroom',     6.10, 1.48,  0.25, 0.96, 0.95, 0.92, 0.0, 4.0],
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
    // Directional wide-cone emitters: 2 real screens + 2 merged physical Window Sky Portals + 2 Tight-Range Outside Sunbeams!
    const spotSpecs = [
      // [name, posU, posY, posW, tgtU, tgtY, tgtW, r, g, b, intensity, range, inner, outer]
      ['elec-tv',          -5.26, 1.00, -0.64, -4.40, 0.72,  1.05, 0.48, 0.72, 1.00, 0.42, 4.5, 52, 80],
      ['elec-monitors',     3.02, 1.08, -0.96,  3.02, 0.78,  0.35, 0.80, 0.88, 1.00, 0.44, 2.3, 52, 80],
      // 2 Physical Window Sky Portals (soft wide falloff from window plane -> natural daylight wash, zero circular wall/ceiling blowout!)
      ['day-west-sky',     -6.22, 1.65,  0.12, -3.40, 0.95,  0.12, 0.90, 0.96, 1.00, 0.00, 6.2, 26, 88],
      ['day-east-sky',      7.82, 1.65,  0.05,  5.20, 0.95,  0.05, 0.90, 0.96, 1.00, 0.00, 5.4, 26, 88],
      // 2 Real Outside Shadow-Casting Sunbeams (positioned closer outside walls with tight 7m range -> crisper shafts + zero cluster overlap into other rooms!)
      ['sun-west-living',  -7.55, 3.18,  0.28, -4.15, 0.35,  0.15, 1.00, 0.95, 0.86, 0.00, 7.6, 28, 52],
      ['sun-east-bedroom',  9.15, 3.12,  0.10,  5.95, 0.45,  0.15, 1.00, 0.95, 0.86, 0.00, 7.0, 28, 52],
    ];
    for (const [name, pu, py, pw, tu, ty, tw, r, g, b, intensity, range, inner, outer] of spotSpecs) {
      const wp = mulMat3Vec(collisionGrid.R_l2w, pu, py, pw);
      const wt = mulMat3Vec(collisionGrid.R_l2w, tu, ty, tw);
      const ent = new pc.Entity(name);
      ent.addComponent('light', {
        type: 'spot',
        color: new pc.Color(r, g, b),
        intensity,
        range,
        innerConeAngle: inner,
        outerConeAngle: outer,
        castShadows: false,
      });
      ent.setPosition(wp[0], wp[1], wp[2]);
      ent.lookAt(wt[0], wt[1], wt[2]);
      ent.rotateLocal(90, 0, 0); // PlayCanvas spot lights emit along local -Y; +90° X aligns -Y with lookAt (-Z)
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

  if (mode === 'splat' && !splatEntity) {
    const primaryOk = sceneConfig && sceneConfig.sceneUrl && (await urlExists(sceneConfig.sceneUrl));
    if (primaryOk) {
      loadSplat(sceneConfig.sceneUrl);
    } else if (sceneConfig && sceneConfig.fallbackSceneUrl && (await urlExists(sceneConfig.fallbackSceneUrl))) {
      loadSplat(sceneConfig.fallbackSceneUrl);
    } else {
      showToast('splat data unavailable');
    }
  } else if (mode === 'mesh' && !meshEntity) {
    const rawMeshUrl = (sceneConfig && sceneConfig.meshUrl) || './assets/apartment_mesh.glb';
    const meshUrl = rawMeshUrl.includes('?') ? `${rawMeshUrl}&v=live31` : `${rawMeshUrl}?v=live31`;
    if (await urlExists(rawMeshUrl)) {
      setLoading(true, 'loading solid 3d mesh…', 45);
      try {
        meshEntity = await loadGlbIntoEntity(meshUrl, 'apartment-solid-mesh', app.root);
        meshEntity.enabled = state.viewMode === 'mesh';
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
    const useMobileAsset = isMobileViewport();
    const rawHybridUrl = useMobileAsset
      ? './assets/apartment_mobile.glb'
      : ((sceneConfig && sceneConfig.hybridUrl) || './assets/apartment_desktop.glb');
    const hybridUrl = rawHybridUrl.includes('?') ? `${rawHybridUrl}&v=live70` : `${rawHybridUrl}?v=live70`;
    setLoading(true, 'loading apartment…', 22);
    try {
      const fallbackBytes = useMobileAsset ? 7_021_000 : 12_651_368;
      await loadGlbIntoEntity(hybridUrl, 'apartment-hybrid-4k', simRootEntity, null, (received, total) => {
        const denom = total > 0 && received <= total ? total : Math.max(received, fallbackBytes);
        const pct = Math.min(1, received / denom);
        const mb = (Math.min(received, denom) / 1e6).toFixed(1);
        const totMb = (denom / 1e6).toFixed(1);
        setLoading(true, `downloading… ${mb} / ${totMb} mb`, 22 + Math.round(pct * 64));
      });
      setLoading(true, 'building scene…', 90);
      initLiveClocks(simRootEntity);
      initNb3Demo(simRootEntity).catch((e) => console.warn('[nb3] demo init skipped:', e));
      liveWorld = createLiveWorld(app, simRootEntity, cameraEntity, collisionGrid, practicalLightsRoot, {
        keyLight: keyLightEntity,
        fillLight: fillLightEntity,
        windowVideos: (sceneConfig && sceneConfig.windowVideos) || null,
        onTapTidbyt: () => {
          if (!liveClocks || !liveClocks.tidbyt) return 'tidbyt';
          liveClocks.tidbyt.styleOffset = ((liveClocks.tidbyt.styleOffset || 0) + 1) % liveClocks.tidbyt.styles.length;
          renderTidbytFrame(Date.now());
          return `tidbyt · ${liveClocks.tidbyt.activeStyle}`;
        },
      });
      if (lastPresence) liveWorld.setPresence(lastPresence);
      simRootEntity.enabled = true;
      // 1-frame hidden shader/pipeline warmup behind loading screen: temporarily disable frustum culling
      // so EVERY room's materials & 1 mirror RT pre-compile before user moves (eliminates first-turn hitches!)
      setLoading(true, 'warming shaders…', 95);
      if (cameraEntity && cameraEntity.camera) {
        cameraEntity.camera.frustumCulling = false;
      }
      await new Promise((r) => requestAnimationFrame(r));
      if (cameraEntity && cameraEntity.camera) {
        cameraEntity.camera.frustumCulling = true;
      }
      await new Promise((r) => requestAnimationFrame(r));
      setLoading(false, 'ready', 100);
    } catch (e) {
      console.error(e);
      setLoading(true, 'could not load apartment — tap to retry', 100);
      els.loadingOverlay?.addEventListener('click', () => window.location.reload(), { once: true });
    }
  }
}

async function loadImageTexture(device, url, { srgb = true, flipY = false, addressU = pc.ADDRESS_CLAMP_TO_EDGE, addressV = pc.ADDRESS_CLAMP_TO_EDGE } = {}) {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  await new Promise((resolve, reject) => {
    img.onload = resolve;
    img.onerror = () => reject(new Error(`Failed to load ${url}`));
    img.src = url;
  });
  // PlayCanvas WebGPU copyExternalImageToTexture requires HTMLCanvasElement / ImageBitmap (not raw HTMLImageElement!)
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d');
  ctx.drawImage(img, 0, 0, w, h);

  const tex = new pc.Texture(device, {
    name: url,
    width: w,
    height: h,
    format: srgb ? (pc.PIXELFORMAT_SRGBA8 ?? pc.PIXELFORMAT_RGBA8) : pc.PIXELFORMAT_RGBA8,
    mipmaps: true,
    minFilter: pc.FILTER_LINEAR_MIPMAP_LINEAR,
    magFilter: pc.FILTER_LINEAR,
    anisotropy: 8,
    addressU,
    addressV,
    flipY,
  });
  tex.setSource(cv);
  tex.upload();
  return tex;
}

async function initNb3Demo(rootEntity) {
  const bust = `v=${Date.now()}`;
  const probe = await fetch(`./assets/nb3_demo/fridge_magnets_3d.glb?${bust}`, { method: 'HEAD' }).catch(() => null);
  if (!probe || !probe.ok) {
    if (els.nb3Toggle) els.nb3Toggle.style.display = 'none';
    return;
  }

  const device = app.graphicsDevice;
  const origMeshHides = [];
  const matSwaps = [];

  const allRenders = rootEntity.findComponents('render');
  const findMeshInstances = (substr) => {
    const out = [];
    for (const r of allRenders) {
      const eName = (r.entity && r.entity.name) || '';
      for (const mi of r.meshInstances || []) {
        const mName = (mi.material && mi.material.name) || '';
        const nName = (mi.node && mi.node.name) || '';
        if (eName === substr || mName === substr || nName === substr) {
          out.push(mi);
        }
      }
    }
    return out;
  };

  // Load 3D depth-displaced + normal-mapped Nano Banana 3 relief GLBs (fridge top-door magnets, missing items & flush closet are baked natively in apartment_desktop.glb!)
  const reliefSpecs = [
    { key: 'mat_rad_front_art', url: `./assets/nb3_demo/rad_grille_3d.glb?${bust}`, name: 'nb3-rad-grille-3d', bump: 1.5 },
    { key: 'art_office_bar_art', url: `./assets/nb3_demo/office_pebble_mosaic_3d.glb?${bust}`, name: 'nb3-office-pebble-3d', bump: 1.45 },
    { key: 'art_bed_east_face_art', url: `./assets/nb3_demo/bed_face_relief_3d.glb?${bust}`, name: 'nb3-bed-face-3d', bump: 1.35 },
  ];
  const reliefEnts = await Promise.all(
    reliefSpecs.map((rs) => loadGlbIntoEntity(rs.url, rs.name, rootEntity).catch(() => null))
  );

  // Ensure crisp normal intensity & hide original flat quads when NB3 is active
  reliefSpecs.forEach((rs, idx) => {
    const ent = reliefEnts[idx];
    if (!ent) return;
    for (const r of ent.findComponents('render')) {
      for (const mi of r.meshInstances || []) {
        if (mi.material) {
          mi.material.bumpiness = rs.bump;
          mi.material.update();
        }
      }
    }
    if (rs.key) {
      for (const mi of findMeshInstances(rs.key)) {
        origMeshHides.push(mi);
      }
    }
  });

  // Load Nano Banana 3 upgraded PBR textures (Batches 1–3: 24 materials + 4 full 3D relief GLBs = 28 upgrades!)
  const swapSpecs = [
    // Framed artworks & prints
    { key: 'art_art_rad_L', diffuseUrl: `./assets/nb3_demo/rad_knight_albedo.jpg?${bust}`, normalUrl: null, repeat: false, bumpiness: 1.0 },
    { key: 'art_art_rad_R', diffuseUrl: `./assets/nb3_demo/rad_moon_knight_albedo.jpg?${bust}`, normalUrl: null, repeat: false, bumpiness: 1.0 },
    { key: 'art_art_rad_mid', diffuseUrl: `./assets/nb3_demo/rad_owl_mid_albedo.jpg?${bust}`, normalUrl: null, repeat: false, bumpiness: 1.0 },
    { key: 'art_art_rad_top', diffuseUrl: `./assets/nb3_demo/rad_owl_top_albedo.jpg?${bust}`, normalUrl: null, repeat: false, bumpiness: 1.0 },
    { key: 'mat_acorn_hummingbird', diffuseUrl: `./assets/nb3_demo/acorn_hummingbird_albedo.jpg?${bust}`, normalUrl: null, repeat: false, bumpiness: 1.0 },
    { key: 'art_bed_head_art', diffuseUrl: `./assets/nb3_demo/bed_birds_albedo.jpg?${bust}`, normalUrl: null, repeat: false, bumpiness: 1.0 },
    { key: 'art_hall_art_1', diffuseUrl: `./assets/nb3_demo/hall_art_1_albedo.jpg?${bust}`, normalUrl: null, repeat: false, bumpiness: 1.0 },
    { key: 'art_hall_art_2', diffuseUrl: `./assets/nb3_demo/hall_art_2_albedo.jpg?${bust}`, normalUrl: null, repeat: false, bumpiness: 1.0 },
    { key: 'art_hall_art_3', diffuseUrl: `./assets/nb3_demo/hall_art_3_albedo.jpg?${bust}`, normalUrl: null, repeat: false, bumpiness: 1.0 },
    { key: 'art_hall_art_4', diffuseUrl: `./assets/nb3_demo/hall_art_4_albedo.jpg?${bust}`, normalUrl: null, repeat: false, bumpiness: 1.0 },
    { key: 'art_hall_art_5', diffuseUrl: `./assets/nb3_demo/hall_art_5_albedo.jpg?${bust}`, normalUrl: null, repeat: false, bumpiness: 1.0 },
    { key: 'art_hall_art_6', diffuseUrl: `./assets/nb3_demo/hall_art_6_albedo.jpg?${bust}`, normalUrl: null, repeat: false, bumpiness: 1.0 },
    // Rugs, upholstery & bedding textiles (corduroy, blood rug, & acorn wood use authentic native PBR materials!)
    { key: 'kilim_rug', diffuseUrl: `./assets/nb3_demo/yesrug_real_albedo.jpg?${bust}`, normalUrl: `./assets/nb3_demo/kilim_rug_normal.jpg?${bust}`, repeat: false, bumpiness: 1.35 },
    { key: 'bed_olive_sheet', diffuseUrl: `./assets/nb3_demo/bed_olive_albedo.jpg?${bust}`, normalUrl: `./assets/nb3_demo/bed_olive_normal.jpg?${bust}`, repeat: true, bumpiness: 1.2 },
    { key: 'bed_olive_pillow', diffuseUrl: `./assets/nb3_demo/bed_olive_albedo.jpg?${bust}`, normalUrl: `./assets/nb3_demo/bed_olive_normal.jpg?${bust}`, repeat: true, bumpiness: 1.2 },
    { key: 'bed_duvet', diffuseUrl: `./assets/nb3_demo/bed_duvet_albedo.jpg?${bust}`, normalUrl: `./assets/nb3_demo/bed_duvet_normal.jpg?${bust}`, repeat: true, bumpiness: 1.25 },
    { key: 'waffle_towel', diffuseUrl: `./assets/nb3_demo/waffle_towel_albedo.jpg?${bust}`, normalUrl: null, repeat: false, bumpiness: 1.0 },
    // Core architectural floors, wood, tile & stone
    { key: 'oak_floor', diffuseUrl: `./assets/nb3_demo/oak_floor_albedo.jpg?${bust}`, normalUrl: `./assets/nb3_demo/oak_floor_normal.jpg?${bust}`, repeat: true, bumpiness: 1.25 },
    { key: 'walnut_wood', diffuseUrl: `./assets/nb3_demo/walnut_albedo.jpg?${bust}`, normalUrl: `./assets/nb3_demo/walnut_normal.jpg?${bust}`, repeat: true, bumpiness: 1.15 },
    { key: 'desk_smooth_walnut', diffuseUrl: `./assets/nb3_demo/walnut_albedo.jpg?${bust}`, normalUrl: `./assets/nb3_demo/walnut_normal.jpg?${bust}`, repeat: true, bumpiness: 1.05 },
    { key: 'subway_tile', diffuseUrl: `./assets/nb3_demo/subway_tile_albedo.jpg?${bust}`, normalUrl: `./assets/nb3_demo/subway_tile_normal.jpg?${bust}`, repeat: true, bumpiness: 1.3 },
    { key: 'marble_floor', diffuseUrl: `./assets/nb3_demo/marble_floor_albedo.jpg?${bust}`, normalUrl: `./assets/nb3_demo/marble_floor_normal.jpg?${bust}`, repeat: true, bumpiness: 1.15 },
    { key: 'marble_wall', diffuseUrl: `./assets/nb3_demo/marble_floor_albedo.jpg?${bust}`, normalUrl: `./assets/nb3_demo/marble_floor_normal.jpg?${bust}`, repeat: true, bumpiness: 1.05 },
    { key: 'coffee_marble', diffuseUrl: `./assets/nb3_demo/coffee_marble_albedo.jpg?${bust}`, normalUrl: null, repeat: true, bumpiness: 1.0 },
    { key: 'quartz_counter', diffuseUrl: `./assets/nb3_demo/quartz_counter_albedo.jpg?${bust}`, normalUrl: null, repeat: true, bumpiness: 1.0 },
    { key: 'rattan_shade', diffuseUrl: `./assets/nb3_demo/rattan_shade_albedo.jpg?${bust}`, normalUrl: null, repeat: true, bumpiness: 1.15 },
    { key: 'wicker_basket', diffuseUrl: `./assets/nb3_demo/rattan_shade_albedo.jpg?${bust}`, normalUrl: null, repeat: true, bumpiness: 1.15 },
    { key: 'ext_brick_red', diffuseUrl: `./assets/nb3_demo/ext_brick_albedo.jpg?${bust}`, normalUrl: null, repeat: true, bumpiness: 1.1 },
  ];

  // Deduplicate texture loads when multiple materials share the same upgraded texture URL
  const texCache = new Map();
  const cachedTex = (url, opts) => {
    const k = `${url}|${opts.srgb}|${opts.flipY}|${opts.addressU}`;
    if (!texCache.has(k)) texCache.set(k, loadImageTexture(device, url, opts));
    return texCache.get(k);
  };

  await Promise.all(
    swapSpecs.map(async (spec) => {
      const mis = findMeshInstances(spec.key);
      const seen = new Set();
      const mats = [];
      for (const mi of mis) {
        if (mi.material && !seen.has(mi.material)) {
          seen.add(mi.material);
          mats.push(mi.material);
        }
      }
      if (!mats.length) return;
      const orig = mats[0];
      const origDiff = orig.diffuseMap || null;
      const flipY = origDiff ? origDiff.flipY : false;
      const addr = spec.repeat ? pc.ADDRESS_REPEAT : pc.ADDRESS_CLAMP_TO_EDGE;
      const [nbDiff, nbNorm] = await Promise.all([
        cachedTex(spec.diffuseUrl, { srgb: true, flipY, addressU: addr, addressV: addr }).catch(() => null),
        spec.normalUrl
          ? cachedTex(spec.normalUrl, { srgb: false, flipY, addressU: addr, addressV: addr }).catch(() => null)
          : Promise.resolve(null),
      ]);
      if (!nbDiff) return;
      for (const mat of mats) {
        matSwaps.push({
          mat,
          origDiffuse: mat.diffuseMap,
          origNormal: mat.normalMap,
          origBump: mat.bumpiness,
          nbDiffuse: nbDiff,
          nbNormal: nbNorm,
          nbBump: spec.bumpiness,
        });
      }
    })
  );

  // Old office closet door is now replaced natively in apartment_desktop.glb with the flush 2-door closet!
  const idxSwaps = [];

  let enabled = true;
  const apply = (on) => {
    enabled = Boolean(on);
    for (const ent of reliefEnts) {
      if (ent) ent.enabled = enabled;
    }
    for (const mi of origMeshHides) {
      mi.visible = !enabled;
    }
    for (const sw of idxSwaps) {
      const dst = sw.ib.lock();
      dst.set(enabled ? sw.maskedIdx : sw.origIdx);
      sw.ib.unlock();
    }
    for (const s of matSwaps) {
      s.mat.diffuseMap = enabled ? s.nbDiffuse : s.origDiffuse;
      if (s.nbNormal) {
        s.mat.normalMap = enabled ? s.nbNormal : s.origNormal;
        s.mat.bumpiness = enabled ? s.nbBump : s.origBump;
      }
      s.mat.update();
    }
    if (els.nb3Toggle) {
      els.nb3Toggle.textContent = enabled ? 'nb3: on' : 'nb3: off';
      els.nb3Toggle.setAttribute('aria-pressed', String(enabled));
      els.nb3Toggle.classList.toggle('active', enabled);
    }
  };

  nb3Demo = {
    isEnabled: () => enabled,
    setEnabled: apply,
    toggle: () => {
      apply(!enabled);
      return enabled;
    },
  };
  apply(true);
  console.log('[nb3] Ready — 5 living room upgrades active (press N or click nb3 toggle to compare)');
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
    splatEntity.enabled = state.viewMode === 'splat';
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
      if (isMobileViewport() && btn.scrollIntoView) {
        btn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      }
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
    if (els.reticle) {
      els.reticle.classList.toggle('hidden', !state.pointerLocked);
      els.reticle.classList.remove('active');
    }
    if (!state.pointerLocked) {
      setInteractPrompt(null);
    } else {
      showToast('drone flight active — press esc for cursor');
    }
    updateHintLine();
  });

  canvas.addEventListener('pointerdown', (e) => {
    canvas.focus();
    state.tween = null;

    if (e.pointerType === 'touch') {
      // Auto-dismiss mobile bottom sheet when tapping the 3D scene
      if (isMobileViewport() && els.fidelityPanel && !els.fidelityPanel.classList.contains('collapsed')) {
        els.fidelityPanel.classList.add('collapsed');
        document.body.classList.remove('menu-open');
        els.fidelityToggle?.setAttribute('aria-expanded', 'false');
      }
      canvas.setPointerCapture(e.pointerId);
      state.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (state.touches.size === 1) {
        state.touchTap = { x: e.clientX, y: e.clientY, t: performance.now(), moved: false, multi: false };
      } else {
        if (state.touchTap) state.touchTap.multi = true;
        if (state.touches.size === 2) {
          const pts = [...state.touches.values()];
          state.lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        }
      }
      return;
    }

    // Half-Life 2 style object carry: while holding a pillow, Left-Click throws, Right-Click drops gently!
    if (state.viewMode === 'sim' && liveWorld && liveWorld.isDraggingPillow()) {
      if (e.button === 2) {
        const msg = liveWorld.dropHeldPillow(state.vel);
        setInteractPrompt(null);
        if (msg) showToast(msg);
        return;
      }
      if (e.button === 0) {
        const msg = liveWorld.throwHeldPillow(state.vel);
        setInteractPrompt(null);
        if (msg) showToast(msg);
        return;
      }
    }

    if (e.button === 0 && state.pointerLocked) {
      if (state.viewMode === 'sim' && liveWorld) {
        const msg = liveWorld.interactCenter(state.vel);
        if (msg) showToast(msg);
      }
      return;
    }

    if (state.navMode === 'drone' && e.button === 0 && !state.pointerLocked) {
      // Single-click interactive props (pick up pillows HL2-style, toggle switches/lamps/TV, click site links, kick soccer ball!)
      if (state.viewMode === 'sim' && liveWorld) {
        const msg = liveWorld.interactScreen(e.clientX, e.clientY, state.vel);
        if (msg) {
          setInteractPrompt(null);
          showToast(msg);
          return;
        }
      }
      // Otherwise request Pointer Lock on left-click for silky drone steering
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
        if (state.touchTap && Math.hypot(e.clientX - state.touchTap.x, e.clientY - state.touchTap.y) > 9) {
          state.touchTap.moved = true;
        }
        steerCamera(dx * 1.15, dy * 1.15);
      } else if (state.touches.size === 2) {
        if (state.touchTap) state.touchTap.multi = true;
        const pts = [...state.touches.values()];
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        const delta = (dist - state.lastPinchDist) * 0.016 * state.moveSpeed;
        state.lastPinchDist = dist;
        dollyCamera(delta);
      }
      return;
    }

    if (state.draggingPillow && liveWorld) {
      liveWorld.movePillowDrag(e.clientX, e.clientY);
      return;
    }

    if (!state.dragging) {
      if (state.viewMode === 'sim' && liveWorld) {
        const hit = liveWorld.hoverScreen(e.clientX, e.clientY);
        canvas.style.cursor = hit ? (hit.id === 'pillow' ? 'grab' : 'pointer') : '';
        setInteractPrompt(hit);
      } else {
        canvas.style.cursor = '';
        setInteractPrompt(null);
      }
      return;
    }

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

  canvas.addEventListener('pointerleave', () => {
    if (!state.pointerLocked) {
      canvas.style.cursor = '';
      setInteractPrompt(null);
    }
  });

  const endPointer = (e) => {
    state.touches.delete(e.pointerId);
    if (state.touches.size < 2) state.lastPinchDist = 0;
    if (e.pointerType === 'touch') {
      const tap = state.touchTap;
      if (state.touches.size === 0) state.touchTap = null;
      if (
        tap &&
        !tap.moved &&
        !tap.multi &&
        performance.now() - tap.t < 320 &&
        state.viewMode === 'sim' &&
        liveWorld
      ) {
        if (liveWorld.isDraggingPillow()) {
          liveWorld.throwHeldPillow(state.vel);
        } else {
          liveWorld.interactScreen(e.clientX, e.clientY, state.vel);
        }
      }
      return;
    }
    if (state.draggingPillow) {
      state.draggingPillow = false;
      canvas.style.cursor = '';
      const relMsg = liveWorld?.endPillowDrag();
      if (relMsg) showToast(relMsg);
      return;
    }
    if (e.pointerType !== 'touch') {
      const wasClick = state.dragging && !state.dragMoved && state.dragButton === 0;
      state.dragging = false;
      if (wasClick && state.navMode === 'orbit' && state.viewMode === 'sim' && liveWorld) {
        const msg = liveWorld.interactScreen(e.clientX, e.clientY);
        if (msg) showToast(msg);
      }
    }
  };
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);

  // Suppress iOS Safari double-tap magnifier loupe, long-press text callout, and pinch page zoom on mobile!
  canvas.addEventListener('touchstart', (e) => { e.preventDefault(); }, { passive: false });
  canvas.addEventListener('touchmove', (e) => { e.preventDefault(); }, { passive: false });
  canvas.addEventListener('dblclick', (e) => { e.preventDefault(); });
  canvas.addEventListener('selectstart', (e) => { e.preventDefault(); });
  document.addEventListener('gesturestart', (e) => { e.preventDefault(); }, { passive: false });
  document.addEventListener('gesturechange', (e) => { e.preventDefault(); }, { passive: false });
  document.addEventListener('gestureend', (e) => { e.preventDefault(); }, { passive: false });

  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      state.tween = null;
      if (liveWorld && liveWorld.isDraggingPillow()) {
        liveWorld.adjustPillowDragDist(-Math.sign(e.deltaY) * 0.14);
        return;
      }
      if (state.navMode === 'drone' && state.pointerLocked) {
        // Scroll adjusts drone throttle speed while flying!
        const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
        state.moveSpeed = pc.math.clamp(+(state.moveSpeed * factor).toFixed(2), 0.3, 3.0);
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
    if (k === 't' && !e.ctrlKey && !e.metaKey && liveClocks && liveClocks.tidbyt) {
      liveClocks.tidbyt.styleOffset = ((liveClocks.tidbyt.styleOffset || 0) + 1) % liveClocks.tidbyt.styles.length;
      renderTidbytFrame(Date.now());
      showToast(`tidbyt style · ${liveClocks.tidbyt.activeStyle}`);
    } else if (k === 'f' && !e.ctrlKey && !e.metaKey && liveWorld) {
      showToast(`ceiling fan · ${liveWorld.cycleFan()}`);
    } else if (k === 'm' && !e.ctrlKey && !e.metaKey && liveWorld) {
      showToast(`live mirrors · ${liveWorld.toggleMirrors() ? 'on' : 'off'}`);
    } else if (k === 'g' && !e.ctrlKey && !e.metaKey && liveWorld) {
      const msg = liveWorld.pickupOrDrop(state.vel);
      setInteractPrompt(null);
      if (msg) showToast(msg);
    } else if (k === 'r' && !e.ctrlKey && !e.metaKey && liveWorld) {
      showToast(liveWorld.resetPillows());
    }
  });

  window.addEventListener('keyup', (e) => {
    state.keys.delete(e.key.toLowerCase());
  });

  window.addEventListener('blur', () => {
    state.keys.clear();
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

function bindUiControls() {
  const syncSoundLabel = (on) => {
    if (!els.soundToggle) return;
    const compact = window.innerWidth <= 640;
    els.soundToggle.textContent = on ? (compact ? 'sound on' : 'sound on') : (compact ? 'sound' : 'sound off');
    els.soundToggle.setAttribute('aria-pressed', String(on));
    els.soundToggle.classList.toggle('active', on);
  };
  syncSoundLabel(false);

  if (els.nb3Toggle) {
    els.nb3Toggle.addEventListener('click', () => {
      if (nb3Demo) nb3Demo.toggle();
    });
  }

  if (els.soundToggle) {
    els.soundToggle.addEventListener('click', () => {
      if (!liveWorld) {
        showToast('audio available once apartment finishes loading');
        return;
      }
      const on = liveWorld.toggleSound();
      syncSoundLabel(on);
      showToast(on ? 'spatial room audio on' : 'spatial room audio muted');
    });
  }

  els.fidelityToggle.addEventListener('click', () => {
    const collapsed = els.fidelityPanel.classList.toggle('collapsed');
    document.body.classList.toggle('menu-open', !collapsed);
    els.fidelityToggle.setAttribute('aria-expanded', String(!collapsed));
  });

  // One-handed mobile forward/back touch glide buttons
  document.querySelectorAll('[data-touch-move]').forEach((btn) => {
    const dir = btn.dataset.touchMove === 'fwd' ? 1 : -1;
    const startMove = (e) => {
      e.preventDefault();
      state.tween = null;
      state.touchThrust = dir;
      btn.classList.add('active');
    };
    const stopMove = () => {
      if (state.touchThrust === dir) state.touchThrust = 0;
      btn.classList.remove('active');
    };
    btn.addEventListener('touchstart', (e) => { e.preventDefault(); }, { passive: false });
    btn.addEventListener('pointerdown', startMove);
    btn.addEventListener('pointerup', stopMove);
    btn.addEventListener('pointercancel', stopMove);
    btn.addEventListener('pointerleave', stopMove);
  });

  const btnResetRoom = document.getElementById('btn-reset-room');
  if (btnResetRoom) {
    btnResetRoom.addEventListener('click', () => {
      if (!liveWorld) return;
      liveWorld.resetPillows();
    });
  }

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

  // Ceiling lights & fan speed controls inside Menu drawer (kept synced with 3D switch clicks!)
  const syncLightMenuButtons = () => {
    if (!liveWorld) return;
    const dbg = liveWorld.getDebugState();
    document.querySelectorAll('[data-ceil]').forEach((btn) => {
      const key = btn.dataset.ceil;
      if (dbg.ceilLights && key in dbg.ceilLights) {
        btn.classList.toggle('active', Boolean(dbg.ceilLights[key]));
      }
    });
    const fanBtn = document.getElementById('btn-fan-speed');
    if (fanBtn && dbg.fanSpeed) {
      fanBtn.textContent = `fan: ${dbg.fanSpeed}`;
      fanBtn.classList.toggle('active', dbg.fanSpeed !== 'off');
    }
    const hueBtn = document.getElementById('btn-hue-bars');
    if (hueBtn) {
      const on = Boolean(dbg.hueBarsOn);
      hueBtn.textContent = 'hue bars';
      hueBtn.classList.toggle('active', on);
    }
    const monBtn = document.getElementById('btn-monitors');
    if (monBtn) {
      const on = Boolean(dbg.monitorsOn);
      monBtn.textContent = 'monitors';
      monBtn.classList.toggle('active', on);
    }
    const allBtn = document.getElementById('btn-all-lights');
    if (allBtn) {
      const anyOn = Boolean(dbg.anyRoomLightOn);
      allBtn.textContent = anyOn ? 'all lights off' : 'all lights on';
      allBtn.classList.toggle('active', !anyOn);
    }
    document.querySelectorAll('[data-tod]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tod === (dbg.timeOfDay || 'live'));
    });
  };
  document.querySelectorAll('[data-ceil]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!liveWorld) return;
      const msg = liveWorld.toggleCeilingLight(btn.dataset.ceil);
      if (msg) showToast(msg);
      syncLightMenuButtons();
    });
  });
  const btnFanSpeed = document.getElementById('btn-fan-speed');
  if (btnFanSpeed) {
    btnFanSpeed.addEventListener('click', () => {
      if (!liveWorld) return;
      const spd = liveWorld.cycleFan();
      showToast(`ceiling fans · ${spd}`);
      syncLightMenuButtons();
    });
  }
  const btnHueBars = document.getElementById('btn-hue-bars');
  if (btnHueBars) {
    btnHueBars.addEventListener('click', () => {
      if (!liveWorld) return;
      showToast(liveWorld.toggleHueBars());
      syncLightMenuButtons();
    });
  }
  const btnMonitors = document.getElementById('btn-monitors');
  if (btnMonitors) {
    btnMonitors.addEventListener('click', () => {
      if (!liveWorld) return;
      showToast(liveWorld.toggleMonitors());
      syncLightMenuButtons();
    });
  }
  const btnAllLights = document.getElementById('btn-all-lights');
  if (btnAllLights) {
    btnAllLights.addEventListener('click', () => {
      if (!liveWorld) return;
      showToast(liveWorld.toggleAllRoomLights());
      syncLightMenuButtons();
    });
  }
  document.querySelectorAll('[data-tod]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!liveWorld) return;
      showToast(liveWorld.setTimeOfDayMode(btn.dataset.tod));
      syncLightMenuButtons();
    });
  });
  setInterval(syncLightMenuButtons, 750);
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

  if (state.keys.has('w') || state.keys.has('arrowup') || state.touchThrust > 0) move.add(fwd);
  if (state.keys.has('s') || state.keys.has('arrowdown') || state.touchThrust < 0) move.sub(fwd);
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

  // Recover gracefully if iOS Safari / Instagram WKWebView suspends WebGL while backgrounded
  els.canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    setLoading(true, 'graphics paused — tap to reload', 100);
    els.loadingOverlay?.addEventListener('click', () => window.location.reload(), { once: true });
  });

  setLoading(true, 'loading config…', 10);
  const cfgPromise = fetch('./config.json', { cache: 'no-store' })
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null);
  const colPromise = loadCollisionGrid('./assets/collision.json');

  const mobile = isMobileViewport();
  setLoading(true, mobile ? 'initializing webgl2…' : 'initializing renderer…', 16);
  const devicePromise = pc.createGraphicsDevice(els.canvas, {
    deviceTypes: mobile
      ? [pc.DEVICETYPE_WEBGL2, pc.DEVICETYPE_WEBGPU]
      : [pc.DEVICETYPE_WEBGPU, pc.DEVICETYPE_WEBGL2],
    antialias: false,
    powerPreference: mobile ? 'default' : 'high-performance',
  });

  const [loadedCfg, , graphicsDevice] = await Promise.all([cfgPromise, colPromise, devicePromise]);
  sceneConfig = loadedCfg || {
    bookmarks: [{ name: 'overview', position: [-1.25, 1.55, 1.85], target: [0.1, 0.82, -0.75] }],
  };
  rendererLabel = graphicsDevice.isWebGPU ? 'webgpu' : 'webgl2';

  app = new pc.Application(els.canvas, { graphicsDevice });
  // Tune PlayCanvas Clustered Lighting for zero-pop GPU spatial light culling & lean shadow atlas (desktop + mobile!)
  // Apartment spans ~15m along World X and ~3m along World Z, so fine X subdivision isolates rooms cleanly!
  // maxLightsPerCell = 24 guarantees NO cluster cell can EVER overflow and drop/flicker lights as camera pans!
  if (app.scene && app.scene.lighting) {
    const l = app.scene.lighting;
    l.cells = mobile ? new pc.Vec3(16, 3, 6) : new pc.Vec3(20, 4, 8);
    l.maxLightsPerCell = 24;
    l.shadowsEnabled = true;
    l.shadowAtlasResolution = mobile ? 1024 : 2048;
    // Lock shadow atlas to permanent equal slots (2x2 = 4 mobile / 3x3 = 9 desktop) so PlayCanvas NEVER
    // dynamically resizes/evicts shadow slots when panning or when mirrors render -> ZERO wall/shadow flashing!
    l.atlasSplit = mobile ? [2] : [3];
    // Hardware bilinear PCF1 = 9x fewer shadow texture fetches/pixel than PCF3 with crisp soft shadows!
    if (typeof pc.SHADOW_PCF1 !== 'undefined') l.shadowType = pc.SHADOW_PCF1;
    l.cookiesEnabled = false;
    l.areaLightsEnabled = false;
  }
  app.setCanvasFillMode(pc.FILLMODE_FILL_WINDOW);
  app.setCanvasResolution(pc.RESOLUTION_AUTO);
  app.start();

  window.addEventListener('resize', () => {
    app.resizeCanvas();
    const nextFov = getResponsiveFov();
    if (nextFov !== state.fov) {
      state.fov = nextFov;
      if (cameraEntity && cameraEntity.camera) cameraEntity.camera.fov = state.fov;
    }
    if (els.nb3Toggle) {
    els.nb3Toggle.addEventListener('click', () => {
      if (nb3Demo) nb3Demo.toggle();
    });
  }

  if (els.soundToggle) {
      const on = els.soundToggle.classList.contains('active');
      els.soundToggle.textContent = on ? 'sound on' : (window.innerWidth <= 640 ? 'sound' : 'sound off');
    }
  });

  cameraEntity = new pc.Entity('main-camera');
  cameraEntity.addComponent('camera', {
    clearColor: getThemeClearColor(),
    fov: state.fov,
    nearClip: 0.08,
    farClip: 95,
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

  if (sceneConfig.bookmarks && sceneConfig.bookmarks.length > 0) {
    renderBookmarks(sceneConfig.bookmarks);
    setCameraPose(sceneConfig.bookmarks[0].position, sceneConfig.bookmarks[0].target, true);
  }

  applyFidelity();
  ensurePracticalRoomLights();

  let frameCount = 0;
  let elapsed = 0;
  app.on('update', (dt) => {
    updateLoop(dt);
    updateLiveClocks();
    const simActive = Boolean(simRootEntity && simRootEntity.enabled);
    if (liveWorld) {
      liveWorld.update(dt, state, simActive);
      if (state.pointerLocked && simActive) {
        const hit = liveWorld.hoverCenter();
        if (els.reticle) els.reticle.classList.toggle('active', Boolean(hit));
        setInteractPrompt(hit);
      }
    }
    frameCount++;
    elapsed += dt;
    if (elapsed >= 0.5) {
      const fps = Math.round(frameCount / elapsed);
      const w = app.graphicsDevice.width;
      const h = app.graphicsDevice.height;
      const colTag = collisionGrid && collisionGrid.version === 2 ? ' · col v2' : '';
      if (els.statsLine) els.statsLine.textContent = `${fps} fps · ${rendererLabel} · ${w}×${h}${colTag}`;
      frameCount = 0;
      elapsed = 0;
    }
  });

  // Boot straight into Hybrid 4K + Drone Fly + Walls On (splat lazy-loads only if selected)
  await setViewMode('sim');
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
    getLiveClockState: () => {
      if (!liveClocks) return null;
      const t = liveClocks.tidbyt;
      const o = liveClocks.oven;
      return {
        tidbyt: t ? {
          bound: t.bound,
          hasFg: t.hasFg,
          activeStyle: t.activeStyle,
          styles: t.styles,
          updatedAt: t.updatedAt,
          temp: t.temp,
          trains: t.trains,
          framesRendered: t.framesRendered,
          lastError: t.lastError,
          materials: t.mats.length,
        } : null,
        oven: o ? {
          materials: o.mats.length,
          lastSec: o.lastSec,
        } : null,
        liveWorld: liveWorld ? liveWorld.getDebugState() : null,
      };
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
