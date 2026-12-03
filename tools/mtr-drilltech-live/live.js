/* Live operations replay for the MTR DRILLTECH explorer.
 *
 * Source: tools/mtr-drilltech-live/, copied into ./mtr-drilltech/ by
 * tools/build-mtr-drilltech.mjs. Do not edit the copy.
 *
 * Plays an illustrative operation against the 3D rig: a clock with replay
 * speeds, a timeline, live readings on the equipment, a depth panel, the well
 * below the rig (with the toolbar's Subsurface view) and decision moments
 * where the replay stops and asks what the crew should do before it shows what
 * the scenario crew did. Scenarios live in live-scenarios.js.
 *
 * It runs beside the scene rather than inside it: its own animation frame
 * moves a few instanced parts and positions DOM labels, so orbiting and Walk
 * Mode keep working. Everything it changes in the scene is put back on exit.
 */
import { SCENARIO_LIST, noise } from './live-scenarios.js';

const $ = (s, r = document) => r.querySelector(s);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, k) => a + (b - a) * k;
const smooth = (k) => k * k * (3 - 2 * k);
const mod = (a, n) => ((a % n) + n) % n;
const num = (v, d = 0) => Number(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const SPEEDS = [[1, '1×'], [30, '30×'], [120, '120×'], [600, '600×'], [3600, '1 h/s']];
const GATE = 0.0005;           // hours before a decision at which the replay holds
const GROUP_COLOR = { a: '#00b18c', b: '#3d8fd1', c: '#7d93a3', d: '#9a7bd1', e: '#e0603a', f: '#2b4a55' };
const LETTERS = 'ABCD';

const L = {
  api: null, kit: null, sc: null, active: false, t: 0, speed: 600, playing: false,
  answers: new Map(), saved: {}, card: null, sub: false, follow: false, glide: null,
  st: null, rig: null, vis: {}, s: null, tags: [], inst: [], moved: [], added: [],
  ui: null, stage: null, last: 0, acc: 1, raf: 0, hadExpanded: false, pick: {}, list: [],
};

/* ------------------------------ scenario maths ------------------------------ */

function wellAt(w, md) {
  if (md <= w.kop) return { tvd: md, dep: 0, inc: 0 };
  const R = 180 / Math.PI / w.build, eob = w.kop + w.maxInc / w.build;
  if (md <= eob) {
    const a = (md - w.kop) * w.build * Math.PI / 180;
    return { tvd: w.kop + R * Math.sin(a), dep: R * (1 - Math.cos(a)), inc: a * 180 / Math.PI };
  }
  const a = w.maxInc * Math.PI / 180;
  return { tvd: w.kop + R * Math.sin(a) + (md - eob) * Math.cos(a), dep: R * (1 - Math.cos(a)) + (md - eob) * Math.sin(a), inc: w.maxInc };
}
function mdOfTvd(w, tvd) {
  let a = 0, b = w.td + 2000;
  for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (wellAt(w, m).tvd < tvd) a = m; else b = m; }
  return (a + b) / 2;
}
function formationAtMd(sc, md) {
  let f = sc.formations[0];
  for (const x of sc.formations) if (md >= x.md0) f = x;
  return f;
}
const ramp = (v, k) => {
  if (!Array.isArray(v)) return v;
  const x = clamp(k, 0, 1) * (v.length - 1), i = Math.min(v.length - 2, Math.floor(x));
  return lerp(v[i], v[i + 1], x - i);
};

function prepare(sc) {
  if (sc.ready) return sc;
  let t = 0, mw = sc.mw0, hole = sc.hole0, depth = 0;
  for (const op of sc.ops) {
    op.t0 = t; t += op.h; op.t1 = t;
    if (op.mw) mw = op.mw;
    op.mwv = mw;
    if (!op.d) op.d = [depth, depth];
    depth = op.d[1];
    op.hole0 = hole;
    if (sc.holeTypes.includes(op.type)) hole = Math.max(hole, op.d[0], op.d[1]);
    op.group = sc.kindGroup[op.type] || 'f';
  }
  sc.hours = t;
  // Markers on operations: a permanent plug's base, pour and proof; a casing
  // that is cut and pulled; and the operation a decision comes just before.
  const keyed = {};
  for (const op of sc.ops) {
    if (op.key) keyed[op.key] = op;
    if (op.plug) {
      const pl = sc.well.plugs.find((x) => x.id === op.plug[0]);
      if (op.plug[1] === 'base') pl.tBase = op.t0 + op.h * 0.4;
      else if (op.plug[1] === 'pour') { pl.t0 = op.t0; pl.t1 = op.t1; }
      else pl.tOk = op.t1;
    }
    if (op.cut) Object.assign(sc.well.casings[op.cut[0]], { cutDepth: op.cut[1], cutT0: op.t0, cutT1: op.t1 });
  }
  for (const d of sc.decisions) if (d.before) d.at = keyed[d.before].t0;
  sc.formations.forEach((f, i) => {
    f.md0 = mdOfTvd(sc.well, f.top);
    f.md1 = mdOfTvd(sc.well, sc.formations[i + 1]?.top ?? sc.well.bottom);
  });
  sc.decisions.forEach((d, i) => { d.i = i; d.id = 'D' + String(i + 1).padStart(2, '0'); });
  sc.ready = true;
  return sc;
}

function stateAt(t) {
  const sc = L.sc;
  t = clamp(t, 0, sc.hours - 1e-6);
  const op = sc.ops.find((o) => t < o.t1) || sc.ops.at(-1);
  const k = (t - op.t0) / op.h;
  const bit = lerp(op.d[0], op.d[1], k), rate = (op.d[1] - op.d[0]) / op.h;
  const hole = sc.holeTypes.includes(op.type) ? Math.max(op.hole0, bit) : op.hole0;
  const o = {};
  if (op.set) for (const key in op.set) o[key] = ramp(op.set[key], k);
  const pos = wellAt(sc.well, bit), f = formationAtMd(sc, Math.max(bit, sc.formations[0].md0));
  const st = sc.channels({ op, k, t, bit, hole, rate, mw: op.mwv, f, pos }, o);
  return Object.assign(st, { op, k, t, bit, hole, rate, pos, f });
}

/** Top of a plug's cement at time t: it rises from the base while it is pumped. */
const plugTop = (p, t) => (t <= p.t0 ? p.base : t >= p.t1 ? p.top : lerp(p.base, p.top, (t - p.t0) / (p.t1 - p.t0)));
const plugText = (p, t) => (t < p.t0 ? 'Bridge plug set' : t < p.t1 ? 'Placing cement' : t < p.tOk ? `${p.name} · setting` : `${p.name} · tested`);
/** Depth ranges where a casing is still in the well (a cut casing is pulled from the top). */
function casingRanges(c, st) {
  if (!c.cutDepth || st.t < c.cutT0) return [[0, c.shoe]];
  const top = st.t < c.cutT1 ? st.bit : 0;
  return top > 0.5 ? [[0, top], [c.cutDepth, c.shoe]] : [[c.cutDepth, c.shoe]];
}

const clock = (t) => {
  const m = Math.round(t * 60), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60);
  return `Day ${d + 1} · ${String(h).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};
const barrier = () => L.sc.decisions.find((d) => !L.answers.has(d.i)) || null;
const limit = () => { const b = barrier(); return b ? b.at - GATE : L.sc.hours; };
const score = () => [...L.answers.entries()].filter(([i, a]) => a === L.sc.decisions[i].correct).length;

/* ------------------------------ scene helpers ------------------------------- */

const appState = () => { const s = L.api?.state; return (typeof s === 'function' ? s.call(L.api) : s) || {}; };
function toast(message) {
  const el = $('#toast'); if (!el) return;
  el.textContent = message; el.hidden = false;
  clearTimeout(toast.timer); toast.timer = setTimeout(() => { el.hidden = true; }, 3500);
}

/** Instances of a part's batched meshes that pass `test`, with their base transform. */
function instances(part, test) {
  const T = L.kit.THREE, out = [], m = new T.Matrix4(), p = new T.Vector3(), q = new T.Quaternion(), s = new T.Vector3();
  part?.traverse((o) => {
    if (!o.isInstancedMesh) return;
    for (let i = 0; i < o.count; i++) {
      o.getMatrixAt(i, m); m.decompose(p, q, s);
      if (test(p, s, o)) { const e = { mesh: o, i, base: m.clone(), p: p.clone(), q: q.clone(), s: s.clone() }; out.push(e); L.inst.push(e); }
    }
  });
  return out;
}
let tmpM, tmpP, tmpS, tmpV;
function setInst(e, x, y, z, sx, sy, sz) {
  tmpM.compose(tmpP.set(x, y, z), e.q, tmpS.set(sx, sy, sz));
  e.mesh.setMatrixAt(e.i, tmpM); e.mesh.instanceMatrix.needsUpdate = true; e.mesh.frustumCulled = false;
}
function moveGroup(g, dy) {
  if (!g) return;
  let rec = L.moved.find((r) => r[0] === g);
  if (!rec) L.moved.push(rec = [g, g.position.y]);
  g.position.y = rec[1] + dy;
}

/* ------------------------------ rig animation ------------------------------- */

const STAND = 28.5;
const RIG = {
  drilling: {
    bind() {
      const P = L.kit.parts, trav = P.get('travelling'), td = P.get('top-drive'), ds = P.get('drill-string');
      L.rig = {
        trav, td, h: 15.5, phase: 0,
        lines: instances(trav, (p, s) => s.y > 10 && s.x < 0.2),
        rail: instances(td, (p, s) => s.y > 15),
        string: instances(ds, (p, s) => s.y > 40 && Math.abs(p.x) < 0.6),
      };
    },
    update(st, wall) {
      const r = L.rig, moving = Math.abs(st.rate) > 0.01 && L.playing;
      let target = r.h;
      if (moving && ['drill', 'ream', 'trip', 'casing'].includes(st.op.type)) {
        // A stand that passes in under a second and a half of real time would
        // strobe, so fast replays show a steady representative cycle instead.
        const realSeconds = STAND / Math.abs(st.rate) * 3600 / L.speed;
        if (realSeconds >= 1.5) target = 1.5 + (1 - mod(st.bit, STAND) / STAND) * 25.5;
        else {
          r.phase = (r.phase + wall / 2.6) % 1;
          const k = r.phase < 0.7 ? r.phase / 0.7 : 1 - (r.phase - 0.7) / 0.3;
          target = st.rate < 0 ? 1.5 + 25.5 * smooth(k) : 27 - 25.5 * smooth(k);
        }
      }
      r.h += (target - r.h) * Math.min(1, wall * 7);
      const d = clamp(r.h - 15.5, -12.5, 13);
      moveGroup(r.trav, d); moveGroup(r.td, d);
      for (const e of r.lines) {            // wirelines stay tied to the crown
        const top = e.p.y + e.s.y / 2 - d, bot = e.p.y - e.s.y / 2;
        setInst(e, e.p.x, (top + bot) / 2, e.p.z, e.s.x, Math.max(0.1, top - bot), e.s.z);
      }
      for (const e of r.rail) setInst(e, e.p.x, e.p.y - d, e.p.z, e.s.x, e.s.y, e.s.z);   // guide rail stays put
      for (const e of r.string) {
        const bot = e.p.y - e.s.y / 2, top = e.p.y + e.s.y / 2 + d;
        setInst(e, e.p.x, (top + bot) / 2, e.p.z, e.s.x, top - bot, e.s.z);
      }
      L.vis = { block: r.h };
    },
  },
  workover: {
    bind() {
      const T = L.kit.THREE, P = L.kit.parts, jack = P.get('hwu-jack'), pipe = P.get('hwu-pipe');
      const centre = (p) => Math.abs(p.x) < 0.01 && Math.abs(p.z) < 0.01;
      const r = L.rig = {
        slips: P.get('hwu-travelling-slips'), s: 0, phase: 0, p: 0, power: true,
        rods: instances(jack, (p, s, o) => o.parent === jack && Math.abs(s.y - 2.1) < 0.06 && Math.abs(p.y - 20.33) < 0.06),
        eyes: instances(jack, (p, s, o) => o.parent === jack && Math.abs(p.y - 21.34) < 0.03),
        tube: instances(pipe, (p, s, o) => o.parent === pipe && centre(p) && s.y > 20)[0],
        collars: instances(pipe, (p, s, o) => o.parent === pipe && centre(p) && s.y < 1),
      };
      // The model has three fixed collars; the replay needs one per joint that
      // travels with the pipe, so it hides those and adds its own.
      const src = r.collars[0]?.mesh;
      if (src && pipe) {
        r.own = new T.InstancedMesh(src.geometry, src.material, 7);
        r.own.frustumCulled = false; r.own.userData.componentId = 'hwu-pipe';
        pipe.add(r.own); L.added.push(r.own);
      }
    },
    update(st, wall) {
      const r = L.rig, moving = Math.abs(st.rate) > 0.01 && L.playing, into = st.rate > 0;
      if (moving) {
        const prev = r.phase, power = (ph) => smooth(clamp(ph / 0.42, 0, 1));
        let ph = prev + wall / (L.speed <= 1 ? 12 : 3.4), wrapped = false;
        if (ph >= 1) { ph -= 1; wrapped = true; }
        r.phase = ph;
        const done = wrapped ? 1 - power(prev) + power(ph) : power(ph) - power(prev);
        r.p += (into ? 1 : -1) * done * 1.7;
        const s01 = power(ph) - smooth(clamp((ph - 0.5) / 0.42, 0, 1));
        r.target = (into ? s01 : 1 - s01) * 1.7;
        r.power = ph < 0.46;
      } else { r.target = 0; r.power = true; }
      r.s += ((r.target ?? 0) - r.s) * Math.min(1, wall * 10);
      moveGroup(r.slips, -r.s);
      for (const e of r.rods) { const top = 21.38 - r.s, bot = 19.28; setInst(e, e.p.x, (top + bot) / 2, e.p.z, e.s.x, top - bot, e.s.z); }
      for (const e of r.eyes) setInst(e, e.p.x, e.p.y - r.s, e.p.z, e.s.x, e.s.y, e.s.z);
      const top = 29.35 - mod(r.p, 5);
      if (r.tube) { const e = r.tube, bot = e.p.y - e.s.y / 2; setInst(e, e.p.x, (top + bot) / 2, e.p.z, e.s.x, top - bot, e.s.z); }
      for (const e of r.collars) setInst(e, e.p.x, e.p.y, e.p.z, 0, 0, 0);
      if (r.own) {
        for (let j = 0; j < 7; j++) {
          const y = top - j * 5, on = j < 6 && y > 5;
          tmpM.compose(tmpP.set(0, on ? y : 0, 0), r.collars[0].q, on ? tmpS.set(0.185, 0.34, 0.185) : tmpS.set(0, 0, 0));
          r.own.setMatrixAt(j, tmpM);
        }
        r.own.instanceMatrix.needsUpdate = true;
      }
      L.vis = { stroke: r.s / 1.7 * 3, slips: !moving ? 'Set' : r.power ? 'Gripping' : 'Open' };
    },
  },
};

function restoreRig() {
  for (const e of L.inst) { e.mesh.setMatrixAt(e.i, e.base); e.mesh.instanceMatrix.needsUpdate = true; e.mesh.frustumCulled = true; e.mesh.computeBoundingSphere?.(); }
  for (const [g, y] of L.moved) g.position.y = y;
  for (const m of L.added) { m.parent?.remove(m); m.dispose?.(); }
  L.inst = []; L.moved = []; L.added = []; L.rig = null;
}

/* ------------------------------ the well in 3D ------------------------------ */

const yOf = (tvd) => { const w = L.sc.well; return tvd <= w.seabedMD ? lerp(w.floorY, w.seabedY, tvd / w.seabedMD) : w.seabedY - (tvd - w.seabedMD) / w.scale; };
function posOf(md, out) { const w = L.sc.well, p = wellAt(w, md); return out.set(w.xz[0] + p.dep / w.scale, yOf(p.tvd), w.xz[1]); }

function buildSub() {
  const T = L.kit.THREE, sc = L.sc, w = sc.well, g = new T.Group();
  g.name = 'live-subsurface'; g.visible = false;
  const faceZ = w.xz[1] - w.cut, [x0, x1] = w.block;
  const s = L.s = { group: g, casings: [], N: 260 };
  const tag = (o) => { L.tags.push(Object.assign(makeTag(o.cls), o, { sub: true })); };

  sc.formations.forEach((f, i) => {
    const top = yOf(f.top), bot = yOf(sc.formations[i + 1]?.top ?? w.bottom);
    const m = new T.Mesh(new T.BoxGeometry(x1 - x0, top - bot, w.blockDepth), new T.MeshLambertMaterial({ color: f.color, emissive: f.color, emissiveIntensity: 0.3 }));
    m.position.set((x0 + x1) / 2, (top + bot) / 2, faceZ - w.blockDepth / 2);
    g.add(m);
    tag({ cls: 'plain', pos: new T.Vector3(x0, (top + bot) / 2, faceZ), pri: 4, fixed: `${f.name} · ${f.lith}` });
  });

  const curveTo = (md1) => {
    const pts = [];
    for (let md = w.seabedMD; md < md1; md += 20) pts.push(posOf(md, new T.Vector3()));
    pts.push(posOf(md1, new T.Vector3()));
    return new T.CatmullRomCurve3(pts);
  };
  const tube = (curve, r, radial, mat) => {
    const m = new T.Mesh(new T.TubeGeometry(curve, s.N, r, radial, false), mat);
    m.userData.radial = radial; m.renderOrder = 2; g.add(m); return m;
  };
  const full = curveTo(w.td);
  for (const c of w.casings) {
    const mesh = tube(curveTo(c.shoe), c.r, 14, new T.MeshStandardMaterial({ color: '#c4d0d5', metalness: 0.35, roughness: 0.5, transparent: true, opacity: 0.4, side: T.DoubleSide, depthWrite: false }));
    const rec = { c, mesh, tag: null };
    if (c.cutDepth) {
      rec.upper = tube(curveTo(c.cutDepth), c.r, 14, mesh.material);
      tag({ cls: 'shoe', side: 1, pos: posOf(c.cutDepth, new T.Vector3()), pri: 2, fixed: `${c.name} cut · ${num(c.cutDepth)} m`, when: (st) => st.t >= c.cutT0 });
    }
    s.casings.push(rec);
    tag({ cls: 'shoe', side: 1, pos: posOf(c.shoe, new T.Vector3()), pri: 3, fixed: `${c.name} · ${num(c.shoe)} m`, when: () => rec.mesh.visible && rec.full });
  }
  if (w.holeR) s.hole = tube(full, w.holeR, 10, new T.MeshLambertMaterial({ color: '#3a2f28', transparent: true, opacity: 0.62, depthWrite: false }));
  s.string = tube(full, w.stringR, 8, new T.MeshStandardMaterial({ color: '#eef2f3', metalness: 0.5, roughness: 0.4 }));
  s.string.renderOrder = 3;
  const plan = new T.Line(new T.BufferGeometry().setFromPoints(full.getSpacedPoints(160)), new T.LineDashedMaterial({ color: '#0b4a44', dashSize: 2, gapSize: 2, transparent: true, opacity: 0.7 }));
  plan.computeLineDistances(); g.add(plan);
  s.bit = new T.Mesh(new T.SphereGeometry(Math.max(1.3, w.stringR * 4), 18, 12), new T.MeshBasicMaterial({ color: '#f4a03a' }));
  s.bit.renderOrder = 4; g.add(s.bit);
  s.bitPos = new T.Vector3();
  tag({ cls: 'bit', side: 1, pos: s.bitPos, pri: 0, text: (st) => `${st.casingRun ? 'Casing shoe' : st.op.cut ? 'Cut casing, lower end' : w.markerName} · ${st.f.lith} · ${num(st.bit)} m`, when: (st) => st.bit > w.seabedMD });

  s.plugs = (w.plugs || []).map((p) => {
    const cem = new T.Mesh(new T.CylinderGeometry(p.r, p.r, 1, 18), new T.MeshLambertMaterial({ color: '#b9beb9', emissive: '#b9beb9', emissiveIntensity: 0.3 }));
    const base = new T.Mesh(new T.CylinderGeometry(p.r, p.r, 0.6, 18), new T.MeshLambertMaterial({ color: '#e0603a', emissive: '#e0603a', emissiveIntensity: 0.4 }));
    cem.position.set(w.xz[0], 0, w.xz[1]); base.position.set(w.xz[0], yOf(p.base) - 0.3, w.xz[1]);
    g.add(cem, base);
    tag({
      cls: 'shoe', side: -1, pos: new T.Vector3(w.xz[0] - p.r, yOf((p.base + p.top) / 2), w.xz[1]), pri: 1, when: (st) => st.t >= p.tBase,
      text: (st) => (st.t < p.t0 ? `Bridge plug · ${num(p.base)} m` : st.t < p.t1 ? `Placing cement · top ${num(plugTop(p, st.t))} m` : `${p.name} · ${num(p.top)}–${num(p.base)} m · ${st.t < p.tOk ? 'cement setting' : 'tagged and tested'}`),
    });
    return { p, cem, base, ok: null };
  });

  if (w.fill) {
    s.fill = new T.Mesh(new T.CylinderGeometry(w.fill.r, w.fill.r, 1, 16), new T.MeshLambertMaterial({ color: '#d9a441', emissive: '#d9a441', emissiveIntensity: 0.35 }));
    s.fill.position.set(w.xz[0], 0, w.xz[1]); g.add(s.fill);
    s.fillPos = new T.Vector3();
    tag({ cls: 'shoe', side: -1, pos: s.fillPos, pri: 1, text: (st) => `Sand top · ${num(st.hole)} m`, when: (st) => st.hole < w.fill.pbtd - 2 });
  }
  if (w.perfs) {
    const mat = new T.MeshBasicMaterial({ color: '#ff7a45' }), r = w.casings.at(-1).r;
    for (let md = w.perfs[0]; md <= w.perfs[1]; md += 6.5) for (const side of [-1, 1]) {
      const m = new T.Mesh(new T.BoxGeometry(2.4, 0.16, 0.16), mat);
      m.position.set(w.xz[0] + side * (r + 1.2), yOf(md), w.xz[1]); g.add(m);
    }
    tag({ cls: 'shoe', side: 1, pos: new T.Vector3(w.xz[0] + r + 2.4, yOf((w.perfs[0] + w.perfs[1]) / 2), w.xz[1]), pri: 2, fixed: `Perforations · ${num(w.perfs[0])}–${num(w.perfs[1])} m` });
  }
  L.kit.scene.add(g);

  // Scene objects the well view has to see through or past.
  L.kit.scene.traverse((o) => {
    if (o.isMesh && o.geometry?.type === 'PlaneGeometry' && o.geometry.parameters?.width === 450) s.seabed = o;
  });
  s.keep = {
    maxDistance: L.kit.controls.maxDistance, fog: L.kit.scene.fog?.density,
    seabed: s.seabed && { transparent: s.seabed.material.transparent, opacity: s.seabed.material.opacity, depthWrite: s.seabed.material.depthWrite },
  };
}

function setRange(mesh, k, from = 0) {
  const a = Math.round(clamp(from, 0, 1) * L.s.N), b = Math.round(clamp(k, 0, 1) * L.s.N);
  mesh.geometry.setDrawRange(a * mesh.userData.radial * 6, Math.max(0, b - a) * mesh.userData.radial * 6);
}

function wholeWellView() {
  const T = L.kit.THREE, w = L.sc.well, cam = L.kit.camera;
  const top = w.floorY + 40, bot = yOf(w.bottom), [x0, x1] = w.block;
  const centre = new T.Vector3((x0 + x1) / 2, (top + bot) / 2, w.xz[1]);
  // Frame it in the part of the stage the panels leave free, not the whole canvas.
  const f = L.free, half = Math.tan(cam.fov * Math.PI / 360);
  const fh = clamp((f.b - f.t) / f.ch, 0.3, 1), fw = clamp((f.r - f.l) / f.cw, 0.3, 1);
  const dist = Math.max((top - bot) / (2 * half * fh), (x1 - x0 + 60) / (2 * half * cam.aspect * fw)) * 1.06;
  const back = new T.Vector3(0.3, 0.1, 0.95).normalize();
  const right = new T.Vector3(0, 1, 0).cross(back).normalize(), up = back.clone().cross(right);
  const perPx = 2 * half * dist / f.ch;
  centre.addScaledVector(right, -((f.l + f.r) / 2 - f.cx) * perPx).addScaledVector(up, ((f.t + f.b) / 2 - f.cy) * perPx);
  return [centre.clone().addScaledVector(back, dist), centre];
}
function glideTo(pos, target, dur = 900) {
  const c = L.kit.camera, ctl = L.kit.controls;
  L.glide = { p0: c.position.clone(), t0: ctl.target.clone(), p1: pos, t1: target, at: performance.now(), dur };
}
function camView(name) {
  const T = L.kit.THREE;
  L.follow = false;
  if (name === 'rig') { L.glide = null; L.api.setView?.('iso'); }
  else if (name === 'whole') glideTo(...wholeWellView());
  else if (name === 'follow') {
    L.follow = true;
    const b = posOf(Math.max(L.st.bit, L.sc.well.seabedMD), new T.Vector3());
    glideTo(b.clone().add(new T.Vector3(52, 22, 132)), b, 800);
  }
  paintChrome();
}

function setSub(on) {
  L.sub = on;
  const s = L.s, ctl = L.kit.controls, scene = L.kit.scene;
  s.group.visible = on;
  L.ui.root.classList.toggle('sub', on);
  if (on) {
    if (s.seabed) { const m = s.seabed.material; m.transparent = true; m.opacity = 0.2; m.depthWrite = false; m.needsUpdate = true; }
    camView('whole');
  } else {
    L.follow = false; L.glide = null;
    if (s.seabed) { Object.assign(s.seabed.material, s.keep.seabed); s.seabed.material.needsUpdate = true; }
    if (scene.fog && s.keep.fog != null) scene.fog.density = s.keep.fog;
    ctl.maxDistance = s.keep.maxDistance;
    const c = L.kit.camera;
    if (c.position.y < 4 || c.position.distanceTo(ctl.target) > s.keep.maxDistance || ctl.target.y < -10) L.api.setView?.('iso');
  }
}

function syncSub(st, now) {
  const want = L.active && !!appState().subsurface && !L.stage.classList.contains('walking');
  if (want !== L.sub) setSub(want);
  const s = L.s, w = L.sc.well, ctl = L.kit.controls, cam = L.kit.camera;
  if (!L.sub) return;
  ctl.maxDistance = 1400; ctl.maxPolarAngle = Math.PI * 0.86;
  if (L.kit.scene.fog) L.kit.scene.fog.density = 0.0003;

  const frac = (md) => (md - w.seabedMD) / (w.td - w.seabedMD);
  st.casingRun = L.sc.kind === 'drilling' && (!!st.op.csg || ['casing', 'cement', 'wait'].includes(st.op.type));
  s.string.visible = !st.casingRun && !st.op.cut && st.bit > w.seabedMD + 1;
  if (s.string.visible) setRange(s.string, frac(st.bit));
  if (s.hole) { s.hole.visible = st.hole > w.seabedMD; setRange(s.hole, frac(st.hole)); }
  for (const rec of s.casings) {
    const c = rec.c; rec.full = st.t >= c.at;
    const k = rec.full ? 1 : c.run && st.casingRun ? (st.bit - w.seabedMD) / (c.shoe - w.seabedMD) : 0;
    const cut = c.cutDepth && st.t >= c.cutT0;
    rec.mesh.visible = k > 0.005; setRange(rec.mesh, k, cut ? (c.cutDepth - w.seabedMD) / (c.shoe - w.seabedMD) : 0);
    if (rec.upper) {
      const top = cut && st.t < c.cutT1 ? st.bit : 0;
      rec.upper.visible = top > w.seabedMD + 1;
      if (rec.upper.visible) setRange(rec.upper, (top - w.seabedMD) / (c.cutDepth - w.seabedMD));
    }
  }
  for (const rec of s.plugs) {
    const p = rec.p, a = yOf(plugTop(p, st.t)), b = yOf(p.base), ok = st.t >= p.tOk;
    rec.base.visible = st.t >= p.tBase;
    rec.cem.visible = st.t > p.t0 && a - b > 0.05; rec.cem.scale.y = Math.max(0.01, a - b); rec.cem.position.y = (a + b) / 2;
    if (ok !== rec.ok) { rec.ok = ok; const col = ok ? '#7fd3b6' : '#b9beb9'; rec.cem.material.color.set(col); rec.cem.material.emissive.set(col); }
  }
  posOf(Math.max(st.bit, w.seabedMD), s.bitPos);
  s.bit.position.copy(s.bitPos); s.bit.visible = st.bit > w.seabedMD;
  if (s.fill) {
    const a = yOf(st.hole), b = yOf(w.fill.pbtd);
    s.fill.visible = a - b > 0.05; s.fill.scale.y = Math.max(0.01, a - b); s.fill.position.y = (a + b) / 2;
    s.fillPos.set(w.xz[0] - w.fill.r, a, w.xz[1]);
  }

  if (L.glide) {
    const g = L.glide, k = smooth(clamp((now - g.at) / g.dur, 0, 1));
    cam.position.lerpVectors(g.p0, g.p1, k); ctl.target.lerpVectors(g.t0, g.t1, k);
    if (k >= 1) L.glide = null;
    ctl.update(); cam.updateMatrixWorld();
  } else if (L.follow) {
    tmpV.copy(s.bitPos).sub(ctl.target);
    if (tmpV.lengthSq() > 1e-6) { tmpV.multiplyScalar(0.12); ctl.target.add(tmpV); cam.position.add(tmpV); ctl.update(); cam.updateMatrixWorld(); }
  }
}

/* --------------------------------- labels ---------------------------------- */

function makeTag(cls = '') {
  const el = document.createElement('div');
  el.className = 'live-tag ' + cls; el.hidden = true;
  el.innerHTML = '<i></i><div><small></small><b></b></div>';
  L.ui.tags.append(el);
  return { el, cls, small: $('small', el), b: $('b', el), shown: false, textNow: null, w: 150, h: cls === 'plain' ? 20 : cls ? 26 : 38, place: null };
}
function buildRigTags() {
  const T = L.kit.THREE;
  for (const def of L.sc.labels) {
    const part = L.kit.parts.get(def.part), b = part?.userData.bounds;
    if (!b) continue;
    const pos = new T.Vector3((b.min[0] + b.max[0]) / 2, def.y ?? (def.at === 'mid' ? (b.min[1] + b.max[1]) / 2 : b.max[1]), (b.min[2] + b.max[2]) / 2);
    const tg = Object.assign(makeTag(), def, { pos, part: def.follow ? part : null, rig: true });
    tg.small.textContent = def.name;
    L.tags.push(tg);
  }
}
function updateTags(st, refresh) {
  const cam = L.kit.camera, f = L.free, placed = [];
  for (const tg of L.tags) {
    let show = !(tg.sub && !L.sub) && (!tg.when || tg.when(st));
    let x = 0, y = 0;
    if (show) {
      tmpV.copy(tg.pos);
      if (tg.part) tmpV.y += tg.part.position.y - (L.moved.find((r) => r[0] === tg.part)?.[1] ?? tg.part.position.y);
      if (tg.rig && tmpV.distanceTo(cam.position) > 300) show = false;
      else {
        tmpV.project(cam);
        x = f.cx + tmpV.x * f.cw / 2; y = f.cy - tmpV.y * f.ch / 2;
        if (tmpV.z > 1 || x < f.l || x > f.r || y < f.t || y > f.b) show = false;
      }
    }
    if (show) {
      // Try the placement it had last frame first so labels do not hop about,
      // then its preferred side, then the others, near before far.
      const w = tg.w, h = tg.h, plain = tg.cls === 'plain';
      const pref = tg.side > 0 ? 'r' : tg.side < 0 ? 'l' : 'u';
      const options = plain ? ['q0', 'p0'] : [tg.place, ...[24, 64, 104].flatMap((len) => [pref, 'u', 'r', 'l', 'd'].map((sd) => sd + len))];
      let found = null;
      for (const o of options) {
        if (!o) continue;
        const sd = o[0], len = +o.slice(1);
        const r = sd === 'p' ? [x, y - h / 2, x + w, y + h / 2]
          : sd === 'q' ? [x - w - 4, y - h / 2, x - 4, y + h / 2]
          : sd === 'u' ? [x - w / 2, y - len - h, x + w / 2, y - len]
          : sd === 'd' ? [x - w / 2, y + len, x + w / 2, y + len + h]
          : sd === 'r' ? [x + len, y - h / 2, x + len + w, y + h / 2]
          : [x - len - w, y - h / 2, x - len, y + h / 2];
        if ((!plain || sd === 'q') && (r[0] < f.l || r[2] > f.r || r[1] < f.t || r[3] > f.b + 14)) continue;
        if (placed.some((p) => r[0] < p[2] + 4 && r[2] > p[0] - 4 && r[1] < p[3] + 3 && r[3] > p[1] - 3)) continue;
        found = o; placed.push(r); break;
      }
      if (!found) show = false;
      else if (found !== tg.place) { tg.place = found; tg.el.dataset.side = found[0]; tg.el.style.setProperty('--ld', found.slice(1) + 'px'); }
    }
    if (show !== tg.shown) { tg.el.hidden = !show; tg.shown = show; if (show) tg.dirty = true; }
    if (!show) continue;
    tg.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
    if (refresh || tg.dirty) {
      const text = tg.fixed ?? tg.text(st);
      if (text !== tg.textNow || tg.dirty) {
        tg.b.textContent = tg.textNow = text;
        tg.w = tg.el.lastChild.offsetWidth || tg.w; tg.h = tg.el.lastChild.offsetHeight || tg.h;
      }
      tg.dirty = false;
    }
  }
}

/* ----------------------------------- UI ------------------------------------ */

function buildUI() {
  if (L.ui) return;
  const stage = L.stage = $('.stage');
  const root = document.createElement('div');
  root.className = 'live-ui'; root.hidden = true;
  root.innerHTML = `
    <div class="live-top">
      <div class="live-row">
        <select class="live-scn" aria-label="Choose a replay" title="Choose a replay" hidden></select>
        <button class="live-play" type="button">Play</button>
        <div class="live-speeds" role="group" aria-label="Replay speed">${SPEEDS.map(([v, n]) => `<button type="button" data-speed="${v}">${n}</button>`).join('')}</div>
        <button class="live-jump" type="button" data-jump="op"></button>
        <button class="live-jump" type="button" data-jump="decision">Next decision</button>
        <span class="live-clock"></span>
        <span class="live-score"></span>
        <span class="live-grow"></span>
        <button class="live-x" type="button" aria-label="Close the replay" title="Close the replay (L)">✕</button>
      </div>
      <p class="live-op"><b></b><span></span></p>
      <div class="live-line" title="Drag to move through the replay">
        <canvas></canvas><div class="live-marks"></div><i class="live-cursor"></i>
      </div>
    </div>
    <button class="live-fold" type="button" data-fold="left" aria-label="Show or hide the depth panel">‹</button>
    <button class="live-fold" type="button" data-fold="right" aria-label="Show or hide the readings panel">›</button>
    <aside class="live-left" aria-label="Depth panel">
      <h3></h3><p class="live-sub"></p>
      <canvas class="live-logs"></canvas>
      <div class="live-aux"><canvas></canvas><p></p></div>
      <p class="live-src"></p>
    </aside>
    <aside class="live-right" aria-label="Live readings"></aside>
    <div class="live-subbar">
      <button type="button" data-cam="whole">Whole well</button>
      <button type="button" data-cam="follow"></button>
      <button type="button" data-cam="rig">Rig</button>
      <span>Depth 1:10 below the seabed; hole and pipe enlarged. Layers are illustrative.</span>
    </div>
    <div class="live-card" role="dialog" aria-labelledby="live-card-title" hidden></div>`;
  const tags = document.createElement('div');
  tags.className = 'live-tags';
  stage.append(tags, root);
  const ui = L.ui = {
    root, tags, top: $('.live-top', root), play: $('.live-play', root), clock: $('.live-clock', root), score: $('.live-score', root),
    opKind: $('.live-op b', root), opText: $('.live-op span', root), line: $('.live-line', root), lineCv: $('.live-line canvas', root),
    marks: $('.live-marks', root), cursor: $('.live-cursor', root), left: $('.live-left', root), right: $('.live-right', root),
    head: $('.live-left h3', root), sub: $('.live-sub', root), logs: $('.live-logs', root), aux: $('.live-aux canvas', root),
    auxText: $('.live-aux p', root), src: $('.live-src', root), card: $('.live-card', root), rows: new Map(),
  };

  ui.scn = $('.live-scn', root);
  ui.scn.onchange = () => { const id = ui.scn.value; ui.scn.blur(); start(id); };
  ui.play.onclick = () => setPlaying(!L.playing);
  root.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.speed) { L.speed = +b.dataset.speed; paintChrome(); }
    else if (b.dataset.jump) jump(b.dataset.jump);
    else if (b.dataset.cam) camView(b.dataset.cam);
    else if (b.dataset.fold) {
      const opened = !root.classList.toggle('hide-' + b.dataset.fold);
      if (opened && ui.narrow) root.classList.add('hide-' + (b.dataset.fold === 'left' ? 'right' : 'left'));
      measure();
    }
    else if (b.classList.contains('live-x')) stop();
    else if (b.dataset.opt) answer(+b.dataset.opt);
    else if (b.dataset.card) cardAction(b.dataset.card);
    else if (b.dataset.mark) openDecision(L.sc.decisions[+b.dataset.mark]);
  });
  const scrub = (e) => { const r = ui.line.getBoundingClientRect(); seek(clamp((e.clientX - r.left) / r.width, 0, 1) * L.sc.hours, true); };
  ui.line.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    ui.line.setPointerCapture?.(e.pointerId); ui.scrubbing = true; scrub(e);
  });
  ui.line.addEventListener('pointermove', (e) => { if (ui.scrubbing) scrub(e); });
  for (const type of ['pointerup', 'pointercancel']) ui.line.addEventListener(type, () => { ui.scrubbing = false; });
  new ResizeObserver(measure).observe(stage);
}

function fitCanvas(cv) {
  const dpr = Math.min(2, devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight;
  if (!w || !h) return null;
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
  return { g, w, h };
}

/** Sizes that depend on the stage: narrow layout, free area for labels. */
function measure() {
  const ui = L.ui, stage = L.stage; if (!ui || !L.active) return;
  const W = stage.clientWidth, narrow = W < 780;
  if (narrow !== ui.narrow) { ui.narrow = narrow; ui.root.classList.toggle('narrow', narrow); ui.root.classList.toggle('hide-left', narrow); ui.root.classList.toggle('hide-right', narrow); }
  ui.root.classList.toggle('tight', W < 1240);
  ui.root.classList.toggle('short', stage.clientHeight < 480);
  ui.root.style.setProperty('--live-top', ui.top.offsetHeight + 20 + 'px');
  const sr = stage.getBoundingClientRect(), cr = L.kit.renderer.domElement.getBoundingClientRect();
  const hidL = ui.root.classList.contains('hide-left'), hidR = ui.root.classList.contains('hide-right');
  // On a phone an open panel covers the scene, so the equipment labels wait.
  const covered = narrow && (!hidL || !hidR);
  L.free = {
    cx: cr.left - sr.left + cr.width / 2, cy: cr.top - sr.top + cr.height / 2, cw: cr.width, ch: cr.height,
    l: covered ? W : hidL ? 8 : ui.left.offsetWidth + 18, r: covered ? 0 : W - (hidR ? 8 : ui.right.offsetWidth + 18),
    t: ui.top.offsetHeight + 16, b: stage.clientHeight - 146,
  };
  drawLine(); L.acc = 1;
}

function buildScenarioUI() {
  const ui = L.ui, sc = L.sc;
  ui.root.dataset.kind = sc.kind;
  ui.scn.hidden = L.list.length < 2;
  ui.scn.innerHTML = L.list.map((x) => `<option value="${x.id}">${esc(x.short || x.title)}</option>`).join('');
  ui.scn.value = sc.id;
  $('[data-jump="op"]', ui.root).textContent = 'Next ' + jumpName();
  $('[data-cam="follow"]', ui.root).textContent = 'Follow the ' + sc.well.markerName.toLowerCase();
  ui.src.textContent = sc.note;
  ui.rows.clear();
  ui.right.innerHTML = sc.panels.map((p) => `<h4>${esc(p.title)}</h4>` + p.rows.map(([key, label, unit]) =>
    `<p data-row="${key}"><span>${esc(label)}</span><b></b><i>${esc(unit)}</i></p>`).join('')).join('') +
    `<h4>Timeline</h4><ul class="live-legend">${sc.legend.map(([g, n]) => `<li><i style="background:${GROUP_COLOR[g]}"></i>${esc(n)}</li>`).join('')}<li><i class="mark"></i>Decision moment</li></ul>`;
  for (const p of sc.panels) for (const row of p.rows) ui.rows.set(row[0], { el: $(`[data-row="${row[0]}"] b`, ui.right), row });
  ui.marks.innerHTML = sc.decisions.map((d) => `<button type="button" data-mark="${d.i}" style="left:${d.at / sc.hours * 100}%" aria-label="Decision ${d.id}: ${esc(d.title)}" title="Decision ${d.id}: ${esc(d.title)}"></button>`).join('');
}

function drawLine() {
  const c = fitCanvas(L.ui.lineCv); if (!c) return;
  const { g, w, h } = c, sc = L.sc;
  for (const op of sc.ops) {
    g.fillStyle = GROUP_COLOR[op.group]; g.globalAlpha = op.group === 'f' ? 0.5 : 0.62;
    g.fillRect(op.t0 / sc.hours * w, 8, Math.max(1, (op.t1 - op.t0) / sc.hours * w - 0.5), h - 8);
  }
  g.globalAlpha = 1; g.strokeStyle = '#ffffffc8'; g.lineWidth = 1.2; g.beginPath();
  const y = (d) => 10 + d / sc.well.td * (h - 13);
  sc.ops.forEach((op, i) => { g[i ? 'lineTo' : 'moveTo'](op.t0 / sc.hours * w, y(op.d[0])); g.lineTo(op.t1 / sc.hours * w, y(op.d[1])); });
  g.stroke();
}

function paintChrome() {
  const ui = L.ui; if (!ui || !L.active) return;
  ui.play.textContent = L.playing ? 'Pause' : 'Play';
  ui.play.classList.toggle('on', L.playing);
  for (const b of ui.root.querySelectorAll('[data-speed]')) b.classList.toggle('on', +b.dataset.speed === L.speed);
  for (const b of ui.root.querySelectorAll('[data-cam]')) b.classList.toggle('on', b.dataset.cam === 'follow' && L.follow);
  ui.score.textContent = `Decisions ${score()}/${L.sc.decisions.length}`;
  for (const b of ui.marks.children) {
    const d = L.sc.decisions[+b.dataset.mark], a = L.answers.get(d.i);
    b.className = a === undefined ? '' : a === d.correct ? 'ok' : a === null ? 'skip' : 'bad';
  }
  L.acc = 1;
}

function paint(st) {
  const ui = L.ui, sc = L.sc;
  ui.clock.textContent = clock(st.t);
  ui.opKind.textContent = sc.kindNames[st.op.type] || st.op.type;
  ui.opKind.style.background = GROUP_COLOR[st.op.group];
  if (ui.opText.textContent !== st.op.text) ui.opText.textContent = st.op.text;
  ui.cursor.style.left = (st.t / sc.hours * 100).toFixed(3) + '%';
  if (sc.kind === 'drilling') {
    ui.head.textContent = st.f.name;
    ui.sub.textContent = `${st.f.lith} · bit ${num(st.bit, 1)} m · hole ${num(st.hole, 1)} m`;
    drawLogs(st); drawPath(st);
    ui.auxText.innerHTML = `<b>Well path</b>Bit ${num(st.pos.tvd)} m below the rig floor<br>${num(st.pos.dep)} m sideways<br>${num(st.pos.inc)}° from vertical`;
  } else {
    ui.head.textContent = `String end ${num(st.bit)} m`;
    ui.sub.textContent = sc.subline ? sc.subline(st) : `${st.pipeState} · sand top ${num(st.hole)} m · ${st.f.lith}`;
    drawSketch(st); drawTrends(st);
  }
  for (const { el, row: [key, , , dec = 0, mode] } of ui.rows.values()) {
    const v = st[key];
    el.textContent = typeof v === 'string' ? v : v === undefined ? '–' : (mode === 'signed' && v > 0.04 ? '+' : '') + num(Math.abs(v) < 0.0005 ? 0 : v, dec);
  }
}

/* ------------------------------ depth panel -------------------------------- */

function lithPattern(g, f, x, y, w, h) {
  g.fillStyle = f.color; g.fillRect(x, y, w, h);
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.strokeStyle = '#0b202755'; g.fillStyle = '#0b202766'; g.lineWidth = 1;
  const l = f.lith.toLowerCase(), y0 = Math.floor(y / 8) * 8;
  for (let yy = y0; yy < y + h; yy += 8) {
    const odd = Math.round(yy / 8) % 2;
    for (let xx = x + (odd ? 5 : 0); xx < x + w; xx += 10) {
      if (l.includes('sand')) g.fillRect(xx + 2, yy + 3, 1.6, 1.6);
      else if (l.includes('lime')) { g.strokeRect(xx - 0.5, yy + 0.5, 10, 8); }
      else { g.beginPath(); g.moveTo(xx + 1, yy + 4.5); g.lineTo(xx + 6, yy + 4.5); g.stroke(); }
    }
  }
  g.restore();
}

function drawLogs(st) {
  const c = fitCanvas(L.ui.logs); if (!c) return;
  const { g, w: W, h: H } = c, sc = L.sc, w = sc.well, head = 30, span = 240;
  const top = clamp(st.bit - span * 0.62, w.seabedMD, w.td + 30 - span), bottom = top + span;
  const Y = (md) => head + (md - top) / span * (H - head);
  const ovW = 16, axW = 34, rockX = ovW + axW + 6, rockW = 50, tx = rockX + rockW + 8, tw = (W - tx - 2) / 3;
  g.font = "10px 'DM Sans',sans-serif"; g.textBaseline = 'middle';

  // Whole-well strip with the window that the tracks show.
  const o0 = w.seabedMD, o1 = w.td + 40, OY = (md) => head + (md - o0) / (o1 - o0) * (H - head);
  for (const f of sc.formations) { g.fillStyle = f.color; g.globalAlpha = f.md0 > st.hole ? 0.4 : 1; g.fillRect(0, OY(Math.max(o0, f.md0)), ovW, OY(Math.min(o1, f.md1)) - OY(Math.max(o0, f.md0))); }
  g.globalAlpha = 1; g.strokeStyle = '#ffffff'; g.lineWidth = 1; g.strokeRect(0.5, OY(top) + 0.5, ovW - 1, OY(bottom) - OY(top) - 1);
  g.fillStyle = '#f4a03a'; g.beginPath(); g.moveTo(ovW + 6, OY(st.bit) - 4); g.lineTo(ovW + 1, OY(st.bit)); g.lineTo(ovW + 6, OY(st.bit) + 4); g.fill();

  // Headings.
  g.fillStyle = '#8aa5ad'; g.textAlign = 'right'; g.fillText('m', ovW + axW, 9);
  g.textAlign = 'left'; g.fillText('Rock', rockX, 9);
  [['Gamma', '0', '150'], ['Resist.', '0.2', '200'], ['ROP', '0', '60']].forEach(([n, a, b], i) => {
    const x = tx + i * tw; g.textAlign = 'left'; g.fillText(n, x + 2, 9); g.fillText(a, x + 2, 22); g.textAlign = 'right'; g.fillText(b, x + tw - 4, 22);
  });

  // Rock column: drilled is solid, the prognosis ahead of the hole is dimmed.
  for (const f of sc.formations) {
    const a = Math.max(top, f.md0), b = Math.min(bottom, f.md1); if (b <= a) continue;
    lithPattern(g, f, rockX, Y(a), rockW, Y(b) - Y(a));
  }
  if (st.hole < bottom) {
    const y = Y(Math.max(top, st.hole)); g.fillStyle = '#0d242bb0'; g.fillRect(rockX, y, rockW, H - y);
    g.fillStyle = '#cfe6e0'; g.textAlign = 'center'; if (H - y > 30) g.fillText('expected', rockX + rockW / 2, y + 12);
  }
  // Grid, depth labels and track frames.
  g.textAlign = 'right';
  for (let md = Math.ceil(top / 20) * 20; md < bottom; md += 20) {
    const y = Math.round(Y(md)) + 0.5; g.strokeStyle = '#ffffff12'; g.beginPath(); g.moveTo(tx, y); g.lineTo(W, y); g.stroke();
    if (md % 40 === 0 && y > head + 6) { g.fillStyle = '#8aa5ad'; g.fillText(num(md), ovW + axW, y); }
  }
  g.strokeStyle = '#ffffff22';
  for (let i = 0; i < 3; i++) g.strokeRect(tx + i * tw + 0.5, head + 0.5, tw - 4, H - head - 1);

  // Curves down to the deepest point drilled so far.
  const end = Math.min(bottom, st.hole);
  const tracks = [
    ['#38d6a0', (md, f) => clamp(((f.gr ?? 60) + 9 * noise(md / 4.3) + 5 * noise(md / 1.1 + 7)) / 150, 0, 1)],
    ['#4aa3ff', (md, f) => clamp(Math.log((f.res ?? 1) * Math.exp(0.35 * noise(md / 5 + 3) + 0.18 * noise(md / 1.3)) / 0.2) / Math.log(1000), 0, 1)],
    ['#f08a3a', (md) => clamp(ropAt(md) * (1 + 0.16 * noise(md / 6)) / 60, 0, 1)],
  ];
  tracks.forEach(([color, fn], i) => {
    g.strokeStyle = color; g.lineWidth = 1.3; g.beginPath();
    let first = true;
    for (let md = top; md <= end; md += span / (H - head) * 1.5) {
      const x = tx + i * tw + 1 + fn(md, formationAtMd(sc, md)) * (tw - 6);
      g[first ? 'moveTo' : 'lineTo'](x, Y(md)); first = false;
    }
    g.stroke();
  });

  // Pipe in the rock column and the bit (or casing shoe) marker.
  const by = Y(clamp(st.bit, top, bottom)), cx = rockX + rockW / 2;
  if (st.bit > top) {
    g.strokeStyle = '#eef2f3'; g.lineWidth = 3; g.beginPath(); g.moveTo(cx, head); g.lineTo(cx, by); g.stroke();
    g.fillStyle = '#f4a03a'; g.strokeStyle = '#0b2027'; g.lineWidth = 1; g.beginPath();
    for (let i = 0; i < 6; i++) g[i ? 'lineTo' : 'moveTo'](cx + 7 * Math.cos(i * Math.PI / 3), by + 7 * Math.sin(i * Math.PI / 3));
    g.closePath(); g.fill(); g.stroke();
  }
  // Formation names where their tops cross the window, plus the one at the top.
  const chip = (text, y) => {
    const tw2 = g.measureText(text).width + 8; g.fillStyle = '#0b2027e6'; g.fillRect(rockX, y, tw2, 15);
    g.strokeStyle = '#ffffff40'; g.strokeRect(rockX + 0.5, y + 0.5, tw2 - 1, 14); g.fillStyle = '#eaf4f3'; g.textAlign = 'left'; g.fillText(text, rockX + 4, y + 8);
  };
  chip(formationAtMd(sc, top).name + ' · ' + formationAtMd(sc, top).lith, head + 1);
  for (const f of sc.formations) if (f.md0 > top + 14 && f.md0 < bottom - 6) chip(f.name + ' · ' + f.lith, Y(f.md0));
  // Casing shoes.
  for (const cs of w.casings) if (st.t >= cs.at && cs.shoe > top && cs.shoe < bottom) {
    const y = Y(cs.shoe); g.fillStyle = '#eaf4f3'; g.beginPath(); g.moveTo(rockX - 5, y); g.lineTo(rockX, y - 4); g.lineTo(rockX, y + 4); g.fill();
    g.beginPath(); g.moveTo(rockX + rockW + 5, y); g.lineTo(rockX + rockW, y - 4); g.lineTo(rockX + rockW, y + 4); g.fill();
  }
}
function ropAt(md) {
  const op = L.sc.ops.find((o) => o.type === 'drill' && md >= o.d[0] && md <= o.d[1]);
  return op ? (op.d[1] - op.d[0]) / op.h : 28;
}

function drawPath(st) {
  const c = fitCanvas(L.ui.aux); if (!c) return;
  const { g, w: W, h: H } = c, w = L.sc.well, end = wellAt(w, w.td);
  const k = Math.min((W - 26) / Math.max(1, end.dep), (H - 22) / (end.tvd - w.seabedMD));
  const X = (p) => 10 + p.dep * k, Y = (p) => 12 + (p.tvd - w.seabedMD) * k;
  g.font = "9px 'DM Sans',sans-serif"; g.fillStyle = '#8aa5ad'; g.fillText('Seabed', 22, 9);
  g.strokeStyle = '#ffffff30'; g.beginPath(); g.moveTo(0, 12.5); g.lineTo(W, 12.5); g.stroke();
  const line = (to, color, width, dash) => {
    g.strokeStyle = color; g.lineWidth = width; g.setLineDash(dash || []); g.beginPath();
    for (let md = w.seabedMD; md <= to; md += 20) { const p = wellAt(w, md); g[md === w.seabedMD ? 'moveTo' : 'lineTo'](X(p), Y(p)); }
    const p = wellAt(w, to); g.lineTo(X(p), Y(p)); g.stroke(); g.setLineDash([]);
  };
  line(w.td, '#8aa5ad', 1, [3, 3]);
  if (st.hole > w.seabedMD) line(st.hole, '#4aa3ff', 2);
  for (const cs of w.casings) if (st.t >= cs.at) { const p = wellAt(w, cs.shoe); g.fillStyle = '#eaf4f3'; g.fillRect(X(p) - 4, Y(p) - 0.75, 8, 1.5); }
  if (st.bit > w.seabedMD) { g.fillStyle = '#f4a03a'; g.beginPath(); g.arc(X(st.pos), Y(st.pos), 4, 0, 7); g.fill(); }
  g.fillStyle = '#8aa5ad'; g.fillText(num(end.tvd) + ' m', 2, H - 3);
}

function drawSketch(st) {
  const c = fitCanvas(L.ui.logs); if (!c) return;
  const { g, w: W, h: H } = c, sc = L.sc, w = sc.well, head = 22;
  g.font = "10px 'DM Sans',sans-serif"; g.textBaseline = 'middle';
  const col = (x, cw, d0, d1, title, step, zoom) => {
    const Y = (md) => head + (md - d0) / (d1 - d0) * (H - head - 4), cx = x + 34 + (cw - 34) / 2;
    g.fillStyle = '#8aa5ad'; g.textAlign = 'left'; g.fillText(title, x, 9);
    for (const f of sc.formations) {
      const a = Math.max(d0, f.md0), b = Math.min(d1, f.md1); if (b <= a) continue;
      if (zoom) lithPattern(g, f, x + 34, Y(a), cw - 34, Y(b) - Y(a)); else { g.fillStyle = f.color; g.fillRect(x + 34, Y(a), cw - 34, Y(b) - Y(a)); }
    }
    g.textAlign = 'right'; g.fillStyle = '#8aa5ad';
    for (let md = Math.ceil(d0 / step) * step; md <= d1; md += step) g.fillText(num(md), x + 30, clamp(Y(md), head + 6, H - 8));
    const bore = zoom ? 22 : 5, last = w.casings.length - 1;
    const halfOf = (i) => bore + (last - i) * (zoom ? 9 : 4);
    const dark = (i, r0, r1) => {
      const a = Y(Math.max(d0, r0)), b = Y(Math.min(d1, r1)), half = halfOf(i);
      if (b > a) { g.fillStyle = '#0d242bd0'; g.fillRect(cx - half + 1, a, half * 2 - 2, b - a); }
    };
    w.casings.forEach((cs, i) => {
      const ranges = casingRanges(cs, st), half = halfOf(i);
      g.strokeStyle = '#eef2f3'; g.lineWidth = zoom ? 2.5 : 1.3;
      for (const [r0, r1] of ranges) {
        const a = Y(Math.max(d0, r0)), b = Y(Math.min(d1, r1));
        if (b <= a) continue;
        for (const s of [-1, 1]) { g.beginPath(); g.moveTo(cx + s * half, a); g.lineTo(cx + s * half, b); g.stroke(); }
        if (i === last) dark(i, r0, r1);
      }
      // Where the innermost casing has been pulled, the bore is the next casing out.
      if (i === last && i > 0 && cs.cutDepth && st.t >= cs.cutT0) dark(i - 1, ranges.length > 1 ? ranges[0][1] : 0, cs.cutDepth);
    });
    if (w.fill && st.hole < w.fill.pbtd && w.fill.pbtd > d0) {
      const a = Y(Math.max(d0, st.hole)), b = Y(Math.min(d1, w.fill.pbtd));
      g.fillStyle = '#d9a441'; g.fillRect(cx - bore + 1, a, bore * 2 - 2, b - a);
    }
    if (zoom && w.perfs) {
      g.strokeStyle = '#ff7a45'; g.lineWidth = 1.5;
      for (let md = Math.max(d0, w.perfs[0]); md <= Math.min(d1, w.perfs[1]); md += 3.2) for (const s of [-1, 1]) { g.beginPath(); g.moveTo(cx + s * bore, Y(md)); g.lineTo(cx + s * (bore + 13), Y(md)); g.stroke(); }
    }
    if (zoom && w.fill) {
      g.strokeStyle = '#eaf4f3'; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(cx - bore, Y(w.fill.pbtd)); g.lineTo(cx + bore, Y(w.fill.pbtd)); g.stroke(); g.setLineDash([]);
    }
    const chips = [];
    for (const p of w.plugs || []) {
      if (st.t < p.tBase || p.base < d0 || p.top > d1) continue;
      const half = halfOf(p.in) - 1, top = plugTop(p, st.t), yb = Y(Math.min(d1, p.base)), ya = Y(Math.max(d0, top));
      if (yb > ya) { g.fillStyle = st.t >= p.tOk ? '#7fd3b6' : '#b9beb9'; g.fillRect(cx - half, ya, half * 2, yb - ya); }
      g.fillStyle = '#e0603a'; g.fillRect(cx - half, yb - (zoom ? 2 : 1), half * 2, zoom ? 4 : 2);      // bridge plug
      if (zoom) chips.push([plugText(p, st.t), st.t < p.t1 ? yb + 6 : (Y(p.top) + yb) / 2 - 7]);
    }
    if (st.bit > d0) {
      const y = Y(Math.min(st.bit, d1));
      g.strokeStyle = '#9fe3ff'; g.lineWidth = zoom ? 4 : 1.6; g.beginPath(); g.moveTo(cx, Y(d0)); g.lineTo(cx, y); g.stroke();
      g.fillStyle = '#f4a03a'; g.beginPath(); g.arc(cx, y, zoom ? 6 : 3.5, 0, 7); g.fill();
    } else if (zoom && !chips.length) {
      g.fillStyle = '#cfe6e0'; g.textAlign = 'center'; g.fillText('string end above', cx, head + 12);
    }
    for (const [text, y0] of chips) {
      const tw = g.measureText(text).width + 10, yy = clamp(y0, head + 1, H - 17);
      g.fillStyle = '#0b2027e6'; g.fillRect(cx - tw / 2, yy, tw, 15);
      g.strokeStyle = '#ffffff40'; g.lineWidth = 1; g.strokeRect(cx - tw / 2 + 0.5, yy + 0.5, tw - 1, 14);
      g.fillStyle = '#eaf4f3'; g.textAlign = 'center'; g.fillText(text, cx, yy + 8);
    }
  };
  const a = Math.round(W * 0.36), z = sc.zoom?.(st) || { d: [2100, 2330], title: 'Bottom of well', step: 50 };
  col(0, a, 0, w.bottom, 'Whole well', 500, false);
  // The whole-well column shows which part the detail column covers.
  if (sc.zoom) {
    const Y = (md) => head + md / w.bottom * (H - head - 4);
    g.strokeStyle = '#ffffff'; g.lineWidth = 1; g.strokeRect(34.5, Math.round(Y(z.d[0])) + 0.5, a - 35, Math.max(3, Math.round(Y(z.d[1]) - Y(z.d[0]))));
  }
  col(a + 10, W - a - 10, z.d[0], z.d[1], z.title, z.step, true);
}

function drawTrends(st) {
  const c = fitCanvas(L.ui.aux); if (!c) return;
  const { g, w: W, h: H } = c, hrs = 12, n = 72;
  const rows = L.sc.trends || [['whp', 'Wellhead bar', '#4aa3ff', 100, 200], ['net', 'String weight t', '#38d6a0', -10, 25], ['pumpP', 'Pump bar', '#f08a3a', 0, 260]];
  const rh = H / rows.length;
  g.font = "9px 'DM Sans',sans-serif"; g.textBaseline = 'top';
  const samples = []; for (let i = 0; i <= n; i++) { const t = st.t - hrs + hrs * i / n; samples.push(t >= 0 ? stateAt(t) : null); }
  rows.forEach(([key, label, color, lo, hi], r) => {
    const y0 = r * rh; g.strokeStyle = '#ffffff18'; g.strokeRect(0.5, y0 + 0.5, W - 1, rh - 3);
    g.strokeStyle = color; g.lineWidth = 1.3; g.beginPath(); let first = true;
    samples.forEach((s, i) => { if (!s) return; const y = y0 + (rh - 5) * (1 - clamp((s[key] - lo) / (hi - lo), 0, 1)) + 1; g[first ? 'moveTo' : 'lineTo'](i / n * W, y); first = false; });
    g.stroke(); g.fillStyle = '#cfe6e0'; g.textAlign = 'left'; g.fillText(label, 4, y0 + 3);
    g.textAlign = 'right'; g.fillStyle = color; g.fillText(num(st[key], key === 'net' ? 1 : 0), W - 4, y0 + 3);
  });
}

/* ----------------------------- decision moments ----------------------------- */

function openDecision(d) {
  if (!d) return;
  const pending = !L.answers.has(d.i);
  if (pending) {
    const b = barrier();
    if (b !== d) return openDecision(b);         // earlier decisions come first
    L.resume = L.playing; L.playing = false; L.t = d.at - GATE;
  }
  L.card = { d, pending };
  renderCard(); paintChrome();
}
function renderCard() {
  const card = L.ui.card, sc = L.sc, { d, pending, summary } = L.card;
  if (summary) {
    const n = sc.decisions.length;
    card.innerHTML = `<p class="k">Replay complete</p><h3 id="live-card-title">You matched the scenario crew on ${score()} of ${n} decisions</h3>
      <ul class="sum">${sc.decisions.map((x) => { const a = L.answers.get(x.i); return `<li class="${a === x.correct ? 'ok' : a == null ? 'skip' : 'bad'}"><b>${x.id}</b>${esc(x.title)}<i>${a === x.correct ? 'matched' : a == null ? 'skipped' : 'different'}</i></li>`; }).join('')}</ul>
      <div class="foot"><button type="button" class="go" data-card="restart">Replay from the start</button><button type="button" data-card="close">Close</button></div>
      <small>${esc(sc.note)} ${esc(sc.footnote)}</small>`;
  } else {
    const a = L.answers.get(d.i);
    card.innerHTML = `<p class="k">Decision ${d.i + 1} of ${sc.decisions.length} · ${clock(d.at)}</p><h3 id="live-card-title">${esc(d.title)}</h3>
      <p class="h">What the crew can see</p><ul>${d.situation.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>
      <p class="q">${esc(d.question || 'What should the crew do now?')}</p>
      <div class="opts">${d.options.map((o, i) => `<button type="button" data-opt="${i}" ${pending ? '' : 'disabled'} class="${pending ? '' : (i === d.correct ? 'right ' : '') + (i === a ? 'mine' : '')}"><b>${LETTERS[i]}</b><span>${esc(o)}</span></button>`).join('')}</div>
      ${pending ? `<div class="foot"><button type="button" data-card="skip">Skip and show what happened</button></div>`
        : `<p class="verdict ${a === d.correct ? 'ok' : 'bad'}">${a === d.correct ? 'You matched the scenario crew.' : a == null ? `Skipped. The scenario crew chose ${LETTERS[d.correct]}.` : `The scenario crew chose ${LETTERS[d.correct]}.`}</p>
           <p class="h">What happened</p><p>${esc(d.crew)}</p><p class="h">Why</p><p>${esc(d.why)}</p>
           <div class="foot"><button type="button" class="go" data-card="continue">Continue</button></div>`}
      <small>${esc(sc.footnote)}</small>`;
  }
  card.hidden = false;
  (card.querySelector('.go') || card.querySelector('button:not([disabled])'))?.focus({ preventScroll: true });
}
function answer(i) {
  const c = L.card; if (!c?.pending) return;
  L.answers.set(c.d.i, i); c.pending = false; c.fresh = true;
  renderCard(); paintChrome();
}
function cardAction(name) {
  const c = L.card; if (!c) return;
  if (name === 'skip') return answer(null);
  L.card = null; L.ui.card.hidden = true;
  if (name === 'continue' && c.fresh) { L.t = Math.max(L.t, c.d.at); L.playing = !!L.resume; }
  if (name === 'restart') { L.answers.clear(); L.t = 0; L.playing = true; }
  paintChrome();
}

/* -------------------------------- playback --------------------------------- */

function setPlaying(on) {
  if (L.card) return;
  if (on && L.t >= L.sc.hours - 1e-4) L.t = 0;
  L.playing = on; paintChrome();
}
function seek(t, user) {
  const max = limit();
  if (L.card?.pending) return;
  if (t > max) { L.t = max; const b = barrier(); if (b && user) openDecision(b); }
  else L.t = Math.max(0, t);
  L.acc = 1;
}
function jump(kind) {
  if (L.card) return;
  if (kind === 'decision') {
    const b = barrier();
    if (b) openDecision(b); else { L.t = L.sc.hours; L.playing = false; L.card = { summary: true }; renderCard(); }
    return;
  }
  const g = L.sc.legend[0][0], plugs = !!L.sc.well.plugs;
  const op = L.sc.ops.find((o) => (plugs ? o.plug?.[1] === 'base' : o.group === g) && o.t0 > L.t + 1e-6);
  if (op) seek(op.t0 + 1e-4, true); else toast('No later ' + jumpName() + ' in this replay.');
}
const jumpName = () => L.sc.jumpName || L.sc.legend[0][1].toLowerCase();
function advance(wall) {
  if (!L.playing || L.card) return;
  const t = L.t + wall * L.speed / 3600, b = barrier();
  if (b && t >= b.at - GATE) return openDecision(b);
  if (t >= L.sc.hours) { L.t = L.sc.hours; L.playing = false; L.card = { summary: true }; renderCard(); paintChrome(); return; }
  L.t = t;
}

function tick(wall, now) {
  if (!L.active) return;
  advance(wall);
  const st = L.st = stateAt(L.t);
  RIG[L.sc.kind].update(st, wall);
  Object.assign(st, L.vis);
  syncSub(st, now);
  L.acc += wall;
  const refresh = L.acc >= 0.2;
  updateTags(st, refresh);
  if (refresh) { L.acc = 0; paint(st); }
}
function frame(now) {
  L.raf = requestAnimationFrame(frame);
  const wall = Math.min(0.1, (now - L.last) / 1000 || 0);
  L.last = now;
  tick(wall, now);
}

/* ------------------------------ start and stop ------------------------------ */

/** Starts a replay; `id` picks one of the model's scenarios (default: the last one used). */
function start(id) {
  const api = window.__mtrScene, kit = api?.walkKit;
  if (!kit) return false;
  const list = SCENARIO_LIST[kit.mode];
  if (!list) { toast('Live operations are available on the jack-up and the hydraulic workover unit.'); return false; }
  if (typeof id !== 'string') id = null;
  const sc = list.find((x) => x.id === (id || L.pick[kit.mode])) || list[0];
  if (L.active) { if (!id || L.sc === sc) return true; stop(); }
  L.pick[kit.mode] = sc.id; L.list = list;
  L.api = api; L.kit = kit; L.sc = prepare(sc);
  const T = kit.THREE;
  tmpM = new T.Matrix4(); tmpP = new T.Vector3(); tmpS = new T.Vector3(); tmpV = new T.Vector3();
  buildUI();
  const saved = L.saved[sc.id];
  L.t = saved?.t ?? 0; L.answers = saved?.answers ?? new Map();
  L.card = null; L.sub = false; L.follow = false; L.glide = null; L.tags = []; L.vis = {};
  L.ui.tags.replaceChildren(); L.ui.card.hidden = true;
  buildScenarioUI();
  RIG[sc.kind].bind();
  buildRigTags(); buildSub();
  L.tags.sort((a, b) => (a.pri ?? 9) - (b.pri ?? 9));
  L.active = true; L.playing = true;
  L.ui.root.hidden = false; L.ui.tags.hidden = false;
  L.stage.classList.add('live');
  const ws = $('#workspace');
  L.hadExpanded = ws?.classList.contains('expanded'); ws?.classList.add('expanded');
  $('.toolbar [data-live]')?.classList.add('active');
  L.ui.narrow = undefined; L.ui.root.classList.remove('hide-left', 'hide-right', 'sub');
  measure(); requestAnimationFrame(measure);
  paintChrome();
  L.last = performance.now(); L.acc = 1;
  cancelAnimationFrame(L.raf); L.raf = requestAnimationFrame(frame);
  return true;
}

function stop(disposed) {
  if (!L.active) return;
  cancelAnimationFrame(L.raf);
  L.saved[L.sc.id] = { t: L.t >= L.sc.hours ? 0 : L.t, answers: L.answers };
  if (L.sub && !disposed) setSub(false);
  L.active = false; L.playing = false; L.card = null;
  if (!disposed) restoreRig(); else { L.inst = []; L.moved = []; L.added = []; L.rig = null; }
  if (L.s) {
    L.s.group.parent?.remove(L.s.group);
    L.s.group.traverse((o) => { o.geometry?.dispose?.(); o.material?.dispose?.(); });
    L.s = null;
  }
  L.tags = []; L.ui.tags.replaceChildren();
  L.ui.root.hidden = true; L.ui.tags.hidden = true; L.ui.card.hidden = true;
  L.stage.classList.remove('live');
  if (!L.hadExpanded) $('#workspace')?.classList.remove('expanded');
  $('.toolbar [data-live]')?.classList.remove('active');
}
const toggle = () => (L.active ? (stop(), false) : start());

/* --------------------------------- wiring ---------------------------------- */

function addButton() {
  const walk = $('.toolbar [data-action="walk"]');
  if (!walk || $('.toolbar [data-live]')) return;
  walk.insertAdjacentHTML('afterend', '<button type="button" data-live title="Replay an illustrative operation on this rig (L)"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12h4l2.5-7 4 14 2.5-7h5"/></svg><span>Live ops</span><kbd>L</kbd></button>');
  $('.toolbar [data-live]').onclick = toggle;
}
addButton();
addEventListener('mtr-scene', addButton);
addEventListener('mtr-scene-dispose', () => stop(true));
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || $('#dialog')?.open) return;
  const el = document.activeElement;
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(el?.tagName) || el?.isContentEditable) return;
  if (L.stage?.classList.contains('walking') || appState().walk) return;
  if (e.key === 'l' || e.key === 'L') { e.preventDefault(); toggle(); }
  else if (L.active && e.key === ' ' && el?.tagName !== 'BUTTON') { e.preventDefault(); setPlaying(!L.playing); }
});

// Hooks for scripted checks: the preview pane renders too slowly to judge by eye.
window.mtrLive = {
  start, stop: () => stop(), toggle,
  play: () => setPlaying(true), pause: () => setPlaying(false),
  seek: (hours) => seek(hours, true), setSpeed: (v) => { L.speed = v; paintChrome(); },
  answer, card: cardAction, view: camView, jump,
  step(wall = 1 / 30, frames = 1) { for (let i = 0; i < frames; i++) tick(wall, performance.now()); },
  get active() { return L.active; },
  get state() {
    const st = L.st || {};
    return {
      active: L.active, scenario: L.active ? L.sc.id : null, scenarios: L.list.map((x) => x.id), t: L.t, clock: L.active ? clock(L.t) : '', playing: L.playing, speed: L.speed, sub: L.sub, follow: L.follow,
      card: L.card ? (L.card.summary ? 'summary' : L.card.d.id + (L.card.pending ? '?' : '')) : null,
      score: L.active ? score() : 0, answered: L.answers.size, op: st.op?.type, text: st.op?.text, bit: st.bit, hole: st.hole,
      values: Object.fromEntries(Object.entries(st).filter(([, v]) => typeof v === 'number' || typeof v === 'string')),
      tags: L.tags.filter((t) => t.shown).map((t) => (t.name ? t.name + ': ' : '') + t.textNow),
    };
  },
};
