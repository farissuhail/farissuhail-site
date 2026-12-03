/**
 * MTR DRILLTECH equipment bench.
 *
 * A site-only layer over the generated explorer (see apply.mjs). The bench
 * takes the selected assembly off the rig and puts it alone on a plain stage:
 *
 *   Explode   spreads its pieces apart about the assembly's centre
 *   Build-up  shows the pieces arriving from the bottom up
 *   Section   cuts through it with a plane (side, front or top)
 *   Internals the explorer's own authored internals, where an assembly has them
 *   Turntable slow rotation; four fixed views
 *
 * Nothing is modelled here: the bench only moves and hides the pieces the
 * explorer already drew, and puts every one back on exit. The geometry stays
 * illustrative, so an exploded view is a way to read the model, not a parts
 * breakdown of any real equipment.
 *
 * Test hook: window.mtrBench.{open, close, toggle, set, view, active, state}.
 */
const $ = (s, root = document) => root.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const B = {
  api: null, kit: null, active: false, id: null, raf: 0,
  explode: 0, build: 1, section: 0, axis: 'x', spin: false, playing: 0,
  pieces: [], hidden: [], mats: new Map(), saved: null, stage: null, ui: null, floor: null, plane: null,
  center: null, box: null, radius: 1,
};

const api = () => B.api || (B.api = window.__mtrScene);
const stageEl = () => $('.stage');
function toast(text) { const t = $('#toast'); if (!t) return; t.textContent = text; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 3500); }

/* ----------------------------------------------------------------- stage */

/** Hide everything in the scene that is not the assembly, a light or a camera. */
function clearStage(part) {
  const path = new Set();
  for (let o = part; o; o = o.parent) path.add(o);
  B.hidden = [];
  const others = new Set(B.kit.parts.values());
  const walk = (node) => {
    for (const child of node.children) {
      if (child === part || child.isLight || child.isCamera) continue;
      if (path.has(child)) { walk(child); continue; }
      if (others.has(child)) continue; // other assemblies: the explorer's isolate hides them
      B.hidden.push([child, child.visible]);
      child.visible = false;
    }
  };
  walk(B.kit.scene);
}

/** Every drawn piece of the assembly: a whole mesh, or one instance of a batched mesh. */
function collectPieces(part) {
  const { THREE } = B.kit;
  const pieces = [];
  const m = new THREE.Matrix4();
  part.updateWorldMatrix(true, true);
  part.traverse((o) => {
    if (!o.isMesh) return;
    let interior = false;
    for (let p = o; p && p !== part; p = p.parent) if (p.userData.interior) interior = true;
    if (o.isInstancedMesh) {
      const base = o.instanceMatrix.array.slice();
      const inv = o.matrixWorld.clone().invert();
      for (let i = 0; i < o.count; i++) {
        m.fromArray(base, i * 16);
        const world = new THREE.Vector3().setFromMatrixPosition(m).applyMatrix4(o.matrixWorld);
        pieces.push({ mesh: o, i, base, inv, world, interior });
      }
      o.userData.benchCull = o.frustumCulled;
      o.frustumCulled = false;
    } else {
      const world = new THREE.Vector3().setFromMatrixPosition(o.matrixWorld);
      pieces.push({ mesh: o, i: -1, pos: o.position.clone(), scale: o.scale.clone(), world, interior, inv: o.parent.matrixWorld.clone().invert() });
    }
  });
  // Build-up order: from the bottom, then from the centre outwards.
  const c = B.center;
  pieces.sort((a, b) => (a.world.y - b.world.y) || (a.world.distanceToSquared(c) - b.world.distanceToSquared(c)));
  pieces.forEach((p, n) => { p.order = n; });
  return pieces;
}

function layout() {
  const { THREE } = B.kit;
  const m = new THREE.Matrix4(), v = new THREE.Vector3(), t = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  const spread = 1 + B.explode * 1.7;
  const shown = Math.round(B.build * B.pieces.length);
  const touched = new Set();
  for (const p of B.pieces) {
    const on = p.order < shown || (shown === 0 && p.order === 0);
    v.copy(p.world).sub(B.center).multiplyScalar(spread).add(B.center).applyMatrix4(p.inv);
    if (p.i >= 0) {
      m.fromArray(p.base, p.i * 16).decompose(t, q, s);
      if (!on) s.setScalar(0);
      m.compose(v, q, s);
      p.mesh.setMatrixAt(p.i, m);
      touched.add(p.mesh);
    } else {
      p.mesh.position.copy(v);
      p.mesh.scale.copy(on ? p.scale : s.setScalar(1e-6));
    }
  }
  touched.forEach((mesh) => { mesh.instanceMatrix.needsUpdate = true; });
}

function restorePieces() {
  const done = new Set();
  for (const p of B.pieces) {
    if (p.i >= 0) {
      if (done.has(p.mesh)) continue;
      done.add(p.mesh);
      p.mesh.instanceMatrix.array.set(p.base);
      p.mesh.instanceMatrix.needsUpdate = true;
      p.mesh.computeBoundingBox(); p.mesh.computeBoundingSphere();
      p.mesh.frustumCulled = p.mesh.userData.benchCull ?? true;
      delete p.mesh.userData.benchCull;
    } else { p.mesh.position.copy(p.pos); p.mesh.scale.copy(p.scale); }
  }
  B.pieces = [];
}

function cut() {
  const { THREE, renderer } = B.kit;
  const on = B.section > 0.005;
  if (!B.plane) B.plane = new THREE.Plane();
  const a = B.axis, min = B.box.min[a], max = B.box.max[a], pad = (max - min) * 0.02 + 0.05;
  B.plane.normal.set(a === 'x' ? -1 : 0, a === 'y' ? -1 : 0, a === 'z' ? -1 : 0);
  // The plane travels from one face of the assembly to the other; what is past it is removed.
  B.plane.constant = (max + pad) - B.section * (max - min + pad * 2);
  renderer.localClippingEnabled = on || B.saved.clipping;
  for (const [mat, was] of B.mats) {
    const had = !!mat.clippingPlanes?.length;
    mat.clippingPlanes = on ? [B.plane] : was.planes;
    mat.side = on ? THREE.DoubleSide : was.side;
    if (had !== on) mat.needsUpdate = true;
  }
}

function setup(id) {
  const { THREE, scene, controls } = B.kit;
  const part = B.kit.parts.get(id);
  if (!part) return false;
  if (B.id) teardownPart();
  B.id = id;
  part.updateWorldMatrix(true, true);
  B.box = new THREE.Box3().setFromObject(part);
  B.center = B.box.getCenter(new THREE.Vector3());
  B.radius = Math.max(B.box.getSize(new THREE.Vector3()).length() / 2, 1);
  clearStage(part);
  B.pieces = collectPieces(part);
  B.mats = new Map();
  part.traverse((o) => { if (o.isMesh) for (const mat of [].concat(o.material)) if (!B.mats.has(mat)) B.mats.set(mat, { planes: mat.clippingPlanes ?? null, side: mat.side }); });

  const floor = new THREE.Group();
  const r = B.radius * 1.9;
  const disc = new THREE.Mesh(new THREE.CircleGeometry(r, 64), new THREE.MeshBasicMaterial({ color: '#12333b', transparent: true, opacity: 0.9 }));
  disc.rotation.x = -Math.PI / 2;
  const grid = new THREE.PolarGridHelper(r, 12, 6, 64, '#1f6b66', '#1a4d52');
  grid.position.y = 0.02;
  floor.add(disc, grid);
  floor.position.set(B.center.x, B.box.min.y - Math.max(0.05, B.radius * 0.04), B.center.z);
  scene.add(floor);
  B.floor = floor;

  B.explode = 0; B.build = 1; B.section = 0; B.playing = 0;
  layout(); cut();
  controls.target.copy(B.center);
  view('iso');
  paint(true);
  return true;
}

function teardownPart() {
  restorePieces();
  for (const [mat, was] of B.mats) { if (mat.clippingPlanes !== was.planes || mat.side !== was.side) { mat.clippingPlanes = was.planes; mat.side = was.side; mat.needsUpdate = true; } }
  B.mats = new Map();
  for (const [o, was] of B.hidden) o.visible = was;
  B.hidden = [];
  if (B.floor) { B.kit.scene.remove(B.floor); B.floor.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); B.floor = null; }
  B.id = null;
}

function view(name) {
  const { camera, controls } = B.kit;
  const dir = { iso: [1, 0.62, 1], front: [0, 0.18, 1], side: [1, 0.18, 0], top: [0.02, 1, 0.02] }[name] || [1, 0.62, 1];
  const len = Math.hypot(...dir);
  const d = (B.radius * (1.25 + B.explode * 1.5)) / Math.tan((camera.fov * Math.PI) / 360) * 1.05;
  controls.target.copy(B.center);
  camera.position.set(B.center.x + (dir[0] / len) * d, B.center.y + (dir[1] / len) * d, B.center.z + (dir[2] / len) * d);
  controls.update();
  camera.updateMatrixWorld();
  // The explorer may still be gliding the camera somewhere else. Asking it to
  // frame the assembly from here points that glide at this view instead, sized
  // to the pieces as they are now spread.
  refreshBounds();
  api().focus(B.id);
}

function refreshBounds() {
  const seen = new Set();
  for (const p of B.pieces) if (p.i >= 0 && !seen.has(p.mesh)) { seen.add(p.mesh); p.mesh.computeBoundingBox(); p.mesh.computeBoundingSphere(); }
}

/* -------------------------------------------------------------------- ui */

function buildUI() {
  const ui = document.createElement('div');
  ui.className = 'bench-ui';
  ui.innerHTML = `
    <div class="bench-head"><div><span class="bench-eyebrow">EQUIPMENT BENCH</span><b class="bench-name"></b><small class="bench-meta"></small></div>
      <button type="button" class="bench-x" data-bench="close" aria-label="Leave the bench" title="Leave the bench (Esc)">✕</button></div>
    <div class="bench-body">
      <label class="bench-row"><span>Explode <output data-out="explode">0%</output></span><input type="range" min="0" max="100" value="0" data-bench-range="explode" aria-label="Explode the assembly"/></label>
      <label class="bench-row"><span>Build-up <output data-out="build">100%</output></span><input type="range" min="0" max="100" value="100" data-bench-range="build" aria-label="Build the assembly up piece by piece"/></label>
      <label class="bench-row"><span>Section <output data-out="section">off</output></span><input type="range" min="0" max="100" value="0" data-bench-range="section" aria-label="Cut a section through the assembly"/></label>
      <div class="bench-btns" role="group" aria-label="Section direction"><button type="button" data-bench-axis="x">Side cut</button><button type="button" data-bench-axis="z">Front cut</button><button type="button" data-bench-axis="y">Top cut</button></div>
      <div class="bench-btns" role="group" aria-label="Bench actions"><button type="button" data-bench="play">Play build-up</button><button type="button" data-bench="internals">Internals</button><button type="button" data-bench="spin">Turntable</button></div>
      <div class="bench-btns" role="group" aria-label="Camera view"><button type="button" data-bench-view="iso">Iso</button><button type="button" data-bench-view="front">Front</button><button type="button" data-bench-view="side">Side</button><button type="button" data-bench-view="top">Top</button></div>
      <p class="bench-note">Illustrative geometry. Choose another assembly in the navigator to put it on the bench.</p>
    </div>
    <button type="button" class="bench-fold" data-bench="fold" aria-label="Show or hide the bench controls">Bench controls</button>`;
  ui.addEventListener('input', (e) => { const k = e.target.dataset.benchRange; if (k) set(k, e.target.value / 100); });
  ui.addEventListener('click', (e) => {
    const t = e.target.closest('button'); if (!t) return;
    const d = t.dataset;
    if (d.benchAxis) { B.axis = d.benchAxis; if (B.section < 0.005) B.section = 0.5; cut(); paint(true); }
    else if (d.benchView) view(d.benchView);
    else if (d.bench === 'close') close();
    else if (d.bench === 'fold') ui.classList.toggle('folded');
    else if (d.bench === 'spin') { B.spin = !B.spin; paint(); }
    else if (d.bench === 'play') { B.playing = B.playing ? 0 : performance.now(); if (B.playing) B.build = 0; paint(true); }
    else if (d.bench === 'internals') {
      const res = api().action('internals');
      if (res?.message) toast('No internals are modelled for this assembly.');
      paint();
    }
  });
  return ui;
}

function paint(sliders) {
  const ui = B.ui; if (!ui) return;
  const c = B.kit.components.find((x) => x.id === B.id);
  $('.bench-name', ui).textContent = c?.name || B.id;
  $('.bench-meta', ui).textContent = `${c?.code || ''} · ${B.pieces.length} drawn pieces`;
  $('[data-out="explode"]', ui).textContent = Math.round(B.explode * 100) + '%';
  $('[data-out="build"]', ui).textContent = Math.round(B.build * 100) + '%';
  $('[data-out="section"]', ui).textContent = B.section > 0.005 ? Math.round(B.section * 100) + '%' : 'off';
  if (sliders) for (const k of ['explode', 'build', 'section']) $(`[data-bench-range="${k}"]`, ui).value = Math.round(B[k] * 100);
  ui.querySelectorAll('[data-bench-axis]').forEach((b) => b.classList.toggle('on', B.section > 0.005 && b.dataset.benchAxis === B.axis));
  $('[data-bench="spin"]', ui).classList.toggle('on', B.spin);
  $('[data-bench="play"]', ui).textContent = B.playing ? 'Stop' : 'Play build-up';
  const internals = $('[data-bench="internals"]', ui);
  internals.disabled = !api().hasInternals(B.id);
  internals.classList.toggle('on', !!api().state.internals);
  $('.toolbar [data-bench-open]')?.classList.toggle('active', B.active);
}

function set(key, value) {
  if (!B.active || !['explode', 'build', 'section'].includes(key)) return;
  B[key] = Math.min(1, Math.max(0, +value || 0));
  if (key === 'build') B.playing = 0;
  if (key === 'section') cut(); else layout();
  paint();
}

/* ------------------------------------------------------------- lifecycle */

function frame(now) {
  if (!B.active) return;
  B.raf = requestAnimationFrame(frame);
  const a = api();
  if (!a || window.mtrWalk?.active || window.mtrLive?.active) { close(); return; }
  const sel = a.selected;
  if (!sel) { close(); return; }
  if (sel !== B.id) { if (!a.state.isolate) a.action('isolate'); setup(sel); }
  else if (!a.state.isolate) a.action('isolate');
  for (const [o] of B.hidden) o.visible = false;
  const { controls } = B.kit;
  controls.maxPolarAngle = Math.PI * 0.96;
  controls.autoRotate = B.spin;
  if (B.playing) {
    B.build = Math.min(1, (now - B.playing) / 7000);
    if (B.build >= 1) B.playing = 0;
    layout(); paint(true);
  }
}

function open(id) {
  const a = api();
  if (!a?.walkKit) return false;
  id = id || a.selected;
  if (!id || !a.walkKit.parts.has(id)) { toast('Select an assembly first, then open the bench.'); return false; }
  if (window.mtrWalk?.active) window.mtrWalk.stop();
  if (window.mtrLive?.active) window.mtrLive.stop();
  if (B.active) { if (id !== a.selected) a.select(id); return true; }
  B.kit = a.walkKit;
  const { scene, controls, renderer, camera } = B.kit;
  B.saved = {
    background: scene.background, fog: scene.fog, clipping: renderer.localClippingEnabled,
    maxPolar: controls.maxPolarAngle, minDist: controls.minDistance, autoRotate: controls.autoRotate, speed: controls.autoRotateSpeed,
    camera: camera.position.clone(), target: controls.target.clone(), state: { ...a.state },
  };
  if (a.selected !== id) a.select(id);
  if (!a.state.isolate) a.action('isolate');
  if (a.state.fade) a.action('fade');
  scene.background = new B.kit.THREE.Color('#0b2229');
  scene.fog = null;
  controls.minDistance = 0.5;
  controls.autoRotateSpeed = 1.4;
  B.active = true;
  B.stage = stageEl();
  B.stage.classList.add('on-bench');
  B.ui = buildUI();
  B.stage.appendChild(B.ui);
  setup(id);
  B.raf = requestAnimationFrame(frame);
  return true;
}

function close(disposed) {
  if (!B.active) return;
  B.active = false;
  cancelAnimationFrame(B.raf);
  B.ui?.remove(); B.ui = null;
  B.stage?.classList.remove('on-bench');
  $('.toolbar [data-bench-open]')?.classList.remove('active');
  if (disposed) { B.pieces = []; B.hidden = []; B.mats = new Map(); B.floor = null; B.id = null; B.api = null; B.kit = null; return; }
  const { scene, controls, renderer, camera } = B.kit;
  teardownPart();
  const s = B.saved, a = api();
  scene.background = s.background; scene.fog = s.fog; renderer.localClippingEnabled = s.clipping;
  controls.maxPolarAngle = s.maxPolar; controls.minDistance = s.minDist; controls.autoRotate = s.autoRotate; controls.autoRotateSpeed = s.speed;
  if (a) {
    if (a.state.internals) a.action('internals');
    if (a.state.isolate && !s.state.isolate) a.action('isolate');
    if (!window.mtrWalk?.active && !window.mtrLive?.active) { camera.position.copy(s.camera); controls.target.copy(s.target); controls.update(); }
  }
  B.spin = false;
}

const toggle = () => (B.active ? close() : open());

function addButton() {
  B.api = window.__mtrScene || B.api;
  const after = $('.toolbar [data-live]') || $('.toolbar [data-action="walk"]');
  if (!after || $('.toolbar [data-bench-open]')) return;
  after.insertAdjacentHTML('afterend', '<button type="button" data-bench-open title="Put the selected assembly on the bench: explode, build up and section it (K)"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9h18 M5 9v11 M19 9v11 M8 9V5h8v4 M9 14h6"/></svg><span>Bench</span><kbd>K</kbd></button>');
  $('.toolbar [data-bench-open]').onclick = toggle;
}
addButton();
addEventListener('mtr-scene', (e) => { B.api = e.detail; addButton(); });
addEventListener('mtr-scene-dispose', () => close(true));
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || $('#dialog')?.open) return;
  const el = document.activeElement;
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(el?.tagName) && el.type !== 'range') return;
  if (window.mtrWalk?.active) return;
  if (e.key === 'k' || e.key === 'K') { e.preventDefault(); toggle(); }
  else if (B.active && e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); close(); }
}, true);

window.mtrBench = {
  open, close: () => close(), toggle, set, view,
  get active() { return B.active; },
  get state() { return { active: B.active, id: B.id, pieces: B.pieces.length, explode: B.explode, build: B.build, section: B.section, axis: B.axis, hidden: B.hidden.length }; },
};
