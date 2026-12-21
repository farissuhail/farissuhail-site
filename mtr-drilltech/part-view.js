/**
 * HWU x GAMING: one assembly on its own, for the card that follows a tag.
 *
 * The view copies the tagged assembly's own meshes out of the unit (the same
 * geometry, nothing new is modelled), stands the copy on a drawing table and
 * turns it slowly. It can be dragged round, and shown either shaded or as a
 * line drawing. The unit in the main scene is not touched: the copy has its
 * own small renderer, its own lights and its own plain materials (the unit's
 * full ones take long enough to build that the card would stall on them).
 *
 * The geometry stays illustrative, so this is a way to look at the model, not
 * a drawing of any real equipment.
 *
 *   const view = createPartView(kit)     null when the device gives no second 3D context
 *   view.canvas                          put it in the page; it sizes itself to its box
 *   view.show(id) / view.frame(dt)       the assembly to show; call frame every frame it is on screen
 *   view.show([id, ...], { lines })      several assemblies as one (the whole unit); lines: false leaves the edges out
 *   view.shot(w, h, { yaw, tilt, zoom }) one still of what is shown, as an image address, without the canvas being on the page
 *   view.mode('shaded' | 'lines')
 *   view.dispose()
 */
const FOV = 26;
const EDGE_ANGLE = 30;        // degrees between faces before an edge is drawn
const MAX_SEGMENTS = 90000;   // edge lines for one assembly

export function createPartView(kit) {
  const T = kit.THREE;
  const canvas = document.createElement('canvas');
  canvas.className = 'nc-part-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  let renderer;
  try { renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true }); } catch { return null; }
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.setClearColor(0x000000, 0);

  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(FOV, 1, 0.1, 600);
  const pivot = new T.Group();
  scene.add(pivot);

  const key = new T.DirectionalLight('#fff3e0', 3.1); key.position.set(4, 7, 6);
  const fill = new T.DirectionalLight('#cfe6ff', 0.9); fill.position.set(-7, 2.5, 4);
  const rim = new T.DirectionalLight('#7fe6d0', 1.5); rim.position.set(-5, 4, -7);
  scene.add(key, fill, rim, new T.HemisphereLight('#e3f1ff', '#28474c', 1.5));

  const V = { id: null, ready: false, token: 0, mode: 'shaded', yaw: -0.65, tilt: 0.36, zoom: 1, r: 1, across: 1, up: 1, idle: 9, drag: null, w: 0, h: 0, mats: [], meshes: [], lines: null, grid: null, flat: null, segments: 0, frames: 0 };
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  function clear() {
    for (const o of V.meshes) { if (o.userData.pvColor) o.instanceColor = o.userData.pvColor; o.dispose?.(); }
    for (const m of V.mats) m.dispose();
    V.lines?.geometry.dispose(); V.lines?.material.dispose();
    V.grid?.geometry.dispose(); V.grid?.material.dispose();
    V.flat?.dispose();
    pivot.clear();
    Object.assign(V, { id: null, ready: false, mats: [], meshes: [], lines: null, grid: null, flat: null, segments: 0 });
    canvas.classList.remove('ready');
  }

  function show(id, { lines = true } = {}) {
    clear();
    const parts = (Array.isArray(id) ? id : [id]).map((i) => kit.parts.get(i)).filter(Boolean);
    if (!parts.length) return false;
    const holder = new T.Group();
    for (const part of parts) {
      part.updateWorldMatrix(true, true);
      const copy = part.clone(true);
      part.matrixWorld.decompose(copy.position, copy.quaternion, copy.scale);
      copy.matrixAutoUpdate = true;
      holder.add(copy);
    }
    pivot.rotation.set(0, 0, 0);
    pivot.add(holder);
    pivot.updateMatrixWorld(true);   // measured and outlined square to the table, whatever way it was last turned

    // Its own materials, in the unit's colours: the unit's own carry the weather and wear of the job in hand.
    const made = new Map();
    const own = (m) => {
      let c = made.get(m);
      if (!c) {
        const metal = m.metalness || 0;
        c = new T.MeshPhongMaterial({
          color: m.color ? m.color.clone() : new T.Color('#9fb0b3'), map: m.map || null,
          emissive: m.emissive ? m.emissive.clone() : new T.Color(0), emissiveIntensity: m.emissiveIntensity ?? 1,
          specular: new T.Color(1, 1, 1).multiplyScalar(0.06 + metal * 0.3), shininess: 16 + metal * 70,
          transparent: !!m.transparent, opacity: m.opacity ?? 1, side: m.side, flatShading: !!m.flatShading, vertexColors: !!m.vertexColors,
          polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
        });
        made.set(m, c); V.mats.push(c);
      }
      return c;
    };
    holder.traverse((o) => {
      if (!o.isMesh) return;
      o.material = Array.isArray(o.material) ? o.material.map(own) : own(o.material);
      o.userData.pvMat = o.material;
      o.castShadow = false; o.receiveShadow = false;
      V.meshes.push(o);
    });

    // Centre it on the table.
    holder.updateMatrixWorld(true);
    const box = new T.Box3().setFromObject(holder), size = box.getSize(new T.Vector3()), mid = box.getCenter(new T.Vector3());
    holder.position.sub(mid);
    holder.updateMatrixWorld(true);
    V.r = Math.max(0.4, 0.5 * Math.hypot(size.x, size.y, size.z));
    V.across = Math.max(0.3, 0.5 * Math.hypot(size.x, size.z)); V.up = Math.max(0.3, size.y / 2);

    // Edge lines, drawn once for the whole assembly.
    const cache = new Map(), pos = [], m4 = new T.Matrix4(), v = new T.Vector3();
    for (const o of V.meshes) {
      if (!lines || !o.visible || pos.length / 6 > MAX_SEGMENTS) continue;
      let e = cache.get(o.geometry);
      if (!e) { const g = new T.EdgesGeometry(o.geometry, EDGE_ANGLE); e = g.attributes.position.array; g.dispose(); cache.set(o.geometry, e); }
      const n = o.isInstancedMesh ? o.count : 1;
      for (let i = 0; i < n && pos.length / 6 <= MAX_SEGMENTS; i++) {
        if (o.isInstancedMesh) { o.getMatrixAt(i, m4); m4.premultiply(o.matrixWorld); } else m4.copy(o.matrixWorld);
        for (let k = 0; k < e.length; k += 3) { v.set(e[k], e[k + 1], e[k + 2]).applyMatrix4(m4); pos.push(v.x, v.y, v.z); }
      }
    }
    const lg = new T.BufferGeometry();
    lg.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    V.lines = new T.LineSegments(lg, new T.LineBasicMaterial({ transparent: true, toneMapped: false }));
    V.segments = pos.length / 6;
    pivot.add(V.lines);

    // The table: a one-metre grid under it.
    const span = Math.min(60, Math.max(4, Math.ceil(Math.max(size.x, size.z) * 1.35 / 2) * 2));
    V.grid = new T.GridHelper(span, span, '#38d6a0', '#2b6f74');
    V.grid.material.transparent = true; V.grid.material.opacity = 0.34; V.grid.material.toneMapped = false; V.grid.material.depthWrite = false;
    V.grid.position.y = -size.y / 2 - 0.02;
    pivot.add(V.grid);

    V.flat = new T.MeshBasicMaterial({ color: '#06262c', polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1, toneMapped: false });
    Object.assign(V, { id, yaw: -0.65, tilt: 0.36, zoom: 1, idle: 9, drag: null });
    mode(V.mode);
    // Shaders are built off the main thread where the browser can: the card is up at once, the view follows.
    const token = ++V.token, done = () => { if (token === V.token && V.id === id) { V.ready = true; canvas.classList.add('ready'); } };
    resize();
    // Every program this view holds must be linked, not only the last one of each material.
    const from = performance.now();
    const wait = () => {
      if (token !== V.token) return;
      const all = renderer.info.programs || [];
      if (performance.now() - from > 1500 || all.every((p) => !p.isReady || p.isReady())) done(); else setTimeout(wait, 12);
    };
    try { renderer.compile(scene, camera); wait(); } catch { done(); }
    return true;
  }

  function mode(name) {
    V.mode = name === 'lines' ? 'lines' : 'shaded';
    const lines = V.mode === 'lines';
    for (const o of V.meshes) {
      o.material = lines ? V.flat : o.userData.pvMat;
      // A line drawing is one flat tone: per-instance colours would show through it.
      if (lines && o.instanceColor) { o.userData.pvColor = o.instanceColor; o.instanceColor = null; }
      else if (!lines && o.userData.pvColor) { o.instanceColor = o.userData.pvColor; o.userData.pvColor = null; }
    }
    if (V.lines) { V.lines.material.color.set(lines ? '#8ff5dd' : '#04161a'); V.lines.material.opacity = lines ? 0.95 : 0.5; }
    return V.mode;
  }

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return false;
    if (w !== V.w || h !== V.h) {
      V.w = w; V.h = h;
      renderer.setPixelRatio(Math.min(devicePixelRatio || 1, matchMedia('(pointer: coarse)').matches ? 1.5 : 2));
      renderer.setSize(w, h, false);
      camera.aspect = w / h; camera.updateProjectionMatrix();
    }
    return true;
  }

  function place(yaw, tilt, zoom) {
    pivot.rotation.y = yaw;
    // Far enough to hold it at any turn: its width across the table, and its height seen from this tilt.
    const half = T.MathUtils.degToRad(FOV / 2), wide = Math.tan(half) * camera.aspect;
    const tall = V.up * Math.cos(tilt) + V.across * Math.abs(Math.sin(tilt));
    const d = (Math.max(V.across / wide, tall / Math.tan(half)) * 1.16 + V.across * 0.5) * zoom;
    camera.position.set(0, Math.sin(tilt) * d, Math.cos(tilt) * d);
    camera.near = Math.max(0.05, d - V.r * 1.6); camera.far = d + V.r * 3 + 60;
    camera.updateProjectionMatrix();
    camera.lookAt(0, 0, 0);
  }

  function frame(dt = 0) {
    if (!V.id || !V.ready || !resize()) return;
    V.idle += dt;
    if (!V.drag && V.idle > 1.6 && !still()) V.yaw += dt * 0.4;
    place(V.yaw, V.tilt, V.zoom);
    renderer.render(scene, camera);
    V.frames += 1;
  }

  /** One still of what is shown. The canvas need not be on the page; the next live frame sizes itself again. */
  function shot(w, h, { yaw = -0.65, tilt = 0.36, zoom = 1 } = {}) {
    if (!V.id) return '';
    renderer.setPixelRatio(1);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    V.w = 0; V.h = 0;
    place(yaw, tilt, zoom);
    renderer.render(scene, camera);
    try { return canvas.toDataURL('image/webp', 0.88); } catch { return ''; }
  }

  // Drag to turn and tilt; wheel or pinch to come closer.
  const pts = new Map();
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture?.(e.pointerId);
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    V.drag = { gap: 0 }; V.idle = 0;
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = pts.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (pts.size >= 2) {
      const [a, b] = [...pts.values()], gap = Math.hypot(a.x - b.x, a.y - b.y);
      if (V.drag.gap) V.zoom = Math.min(1.7, Math.max(0.5, V.zoom * (V.drag.gap / gap)));
      V.drag.gap = gap;
    } else {
      V.yaw += dx * 0.01;
      V.tilt = Math.min(1.2, Math.max(-0.2, V.tilt + dy * 0.007));
    }
    V.idle = 0;
  });
  const up = (e) => { pts.delete(e.pointerId); if (!pts.size) V.drag = null; else V.drag.gap = 0; V.idle = 0; };
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(type, up);
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); V.zoom = Math.min(1.7, Math.max(0.5, V.zoom * (e.deltaY > 0 ? 1.08 : 0.925))); V.idle = 0; }, { passive: false });
  canvas.addEventListener('dblclick', () => { Object.assign(V, { yaw: -0.65, tilt: 0.36, zoom: 1, idle: 9 }); });

  return {
    canvas, show, frame, mode, shot,
    turn(yaw, tilt = V.tilt, zoom = V.zoom) { V.yaw = yaw; V.tilt = tilt; V.zoom = zoom; V.idle = 0; },
    dispose() {
      clear();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
    get state() { return { id: V.id, ready: V.ready, mode: V.mode, yaw: V.yaw, tilt: V.tilt, zoom: V.zoom, meshes: V.meshes.length, segments: V.segments, frames: V.frames, w: V.w, h: V.h }; },
  };
}
