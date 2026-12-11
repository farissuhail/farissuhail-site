/**
 * HWU x GAMING: what the game adds to the unit while it is open.
 *
 *   more kit      five pieces of equipment the explorer's model does not have (power tong,
 *                 rotary table, weight indicator, accumulator unit, fluid pump)
 *   crew          people at their stations, who turn to you and can be talked to
 *   loose items   what a drops sweep leaves about the unit, with a few things that are secured
 *
 * Everything is built here from plain shapes: generic training geometry, not a drawing of
 * any real equipment and not a site layout. Nothing is added to the explorer's own model or
 * its records, and it is all taken away again when the game closes. Places are found on the
 * unit as it stands (free deck near the equipment each thing belongs with), a little each
 * frame, so a change to the model moves them instead of breaking them.
 *
 * Runs on walk mode's hooks (window.mtrWalk): levels, stepTo, solid, crew.
 */
import { KIT, CREW, LOOSE, ROLES } from './game-data.js';

const walk = () => window.mtrWalk;
const REACH_KIT = 5, REACH_CREW = 3.6, REACH_LOOSE = 3.4;
const ITEM_SCALE = 1.9;
const FAR_SHADOW = 11, FAR_MOVE = 20, FAR_DRAW = 46, MAX_DRAWN = 6;   // metres from the player: crew shadows, crew breathing, crew drawn at all; and how many at once   // loose items are drawn large enough to be found

let W = null;

/* --------------------------------------------------------------- shapes */

function tools(T) {
  const made = new Map();
  const mat = (color, rough = 0.65, metal = 0.15, extra) => {
    const key = color + rough + metal + (extra ? JSON.stringify(extra) : '');
    if (!made.has(key)) { const m = new T.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra }); window.mtrSim?.dress?.(m); made.set(key, m); }
    return made.get(key);
  };
  const put = (parent, o, x, y, z, rot) => { o.position.set(x, y, z); if (rot) o.rotation.set(...rot); o.castShadow = o.receiveShadow = true; parent.add(o); return o; };
  const box = (parent, m, w, h, d, x, y, z, rot) => put(parent, new T.Mesh(new T.BoxGeometry(w, h, d), m), x, y, z, rot);
  const cyl = (parent, m, r, h, x, y, z, rot, r2 = r) => put(parent, new T.Mesh(new T.CylinderGeometry(r2, r, h, 20), m), x, y, z, rot);
  const ball = (parent, m, r, x, y, z) => put(parent, new T.Mesh(new T.SphereGeometry(r, 18, 12), m), x, y, z);
  const ring = (parent, m, r, tube, x, y, z, rot, arc = Math.PI * 2) => put(parent, new T.Mesh(new T.TorusGeometry(r, tube, 10, 28, arc), m), x, y, z, rot);
  const UP = new T.Vector3(0, 1, 0);
  const strut = (parent, m, a, b, t) => {
    const A = new T.Vector3(...a), d = new T.Vector3(...b).sub(A), o = cyl(parent, m, t / 2, d.length(), 0, 0, 0);
    o.position.copy(A).addScaledVector(d, 0.5); o.quaternion.setFromUnitVectors(UP, d.normalize()); return o;
  };
  const C = {
    dark: mat('#1b2327', 0.6, 0.3), steel: mat('#9aa4a8', 0.35, 0.8), grey: mat('#6f7c80', 0.5, 0.5), yellow: mat('#e2a81c', 0.6, 0.25),
    orange: mat('#f08a24', 0.55, 0.15), red: mat('#c8371b', 0.55, 0.2), teal: mat('#12736b', 0.62, 0.3), tealDark: mat('#0b4a45', 0.6, 0.3),
    white: mat('#dfe6e6', 0.7, 0.05), blue: mat('#1a5fb4', 0.55, 0.3), bottle: mat('#22323b', 0.45, 0.5), wood: mat('#b07a3c', 0.8, 0), rubber: mat('#15191b', 0.9, 0),
  };
  return { mat, put, box, cyl, ball, ring, strut, C, made };
}

const H = Math.PI / 2;

/** Each builder draws into `g` with its front on +z, and returns the box you aim at: [w, h, d, x, y, z]. */
const BUILD = {
  'x-accumulator'(g, { box, cyl, ball, C, T }) {
    box(g, C.dark, 2.6, 0.12, 1.3, 0, 0.06, 0);
    for (const x of [-1.25, 1.25]) for (const z of [-0.6, 0.6]) box(g, C.yellow, 0.07, 1.8, 0.07, x, 1.0, z);
    for (const z of [-0.6, 0.6]) box(g, C.yellow, 2.57, 0.07, 0.07, 0, 1.9, z);
    for (const x of [-1.25, 1.25]) box(g, C.yellow, 0.07, 0.07, 1.27, x, 1.9, 0);
    for (let i = 0; i < 4; i++) for (const z of [-0.3, 0.3]) {
      const x = -1.02 + i * 0.36;
      cyl(g, C.bottle, 0.15, 1.25, x, 0.8, z);
      ball(g, C.orange, 0.15, x, 1.42, z).scale.y = 0.6;
      cyl(g, C.steel, 0.03, 0.12, x, 0.16, z);
    }
    cyl(g, C.steel, 0.035, 1.35, -0.48, 0.17, 0, [0, 0, H]);
    box(g, C.teal, 0.85, 0.95, 1.0, 0.75, 0.6, 0);
    box(g, C.tealDark, 0.9, 0.05, 1.05, 0.75, 1.1, 0);
    box(g, C.white, 0.05, 0.6, 0.02, 0.75, 0.6, 0.51);
    box(g, C.white, 0.84, 0.56, 0.06, 0.75, 1.52, 0.5);
    for (let i = 0; i < 3; i++) { cyl(g, C.dark, 0.09, 0.04, 0.49 + i * 0.26, 1.63, 0.54, [H, 0, 0]); cyl(g, C.white, 0.072, 0.045, 0.49 + i * 0.26, 1.63, 0.545, [H, 0, 0]); }
    for (let i = 0; i < 4; i++) box(g, i % 2 ? C.red : C.orange, 0.04, 0.17, 0.04, 0.45 + i * 0.2, 1.38, 0.56, [0, 0, i % 2 ? 0.45 : -0.45]);
    cyl(g, C.blue, 0.11, 0.4, -0.9, 0.26, 0.55, [0, 0, H]);
    box(g, C.dark, 0.16, 0.18, 0.16, -0.6, 0.26, 0.55);
    void T;
    return [2.6, 1.95, 1.3, 0, 0.98, 0];
  },
  'x-pump'(g, { box, cyl, ball, C }) {
    box(g, C.dark, 3.2, 0.14, 1.5, 0, 0.07, 0);
    box(g, C.teal, 1.25, 1.0, 1.1, -0.1, 0.64, 0);
    cyl(g, C.tealDark, 0.42, 0.1, -0.1, 0.72, 0.58, [H, 0, 0]);
    box(g, C.grey, 0.8, 0.7, 1.0, 0.98, 0.5, 0);
    for (let i = 0; i < 3; i++) { cyl(g, C.orange, 0.13, 0.12, 1.42, 0.5, -0.32 + i * 0.32, [0, 0, H]); cyl(g, C.dark, 0.12, 0.12, 0.98, 0.91, -0.32 + i * 0.32); }
    cyl(g, C.steel, 0.09, 1.1, 1.2, 0.24, 0, [H, 0, 0]);
    cyl(g, C.steel, 0.06, 0.55, 0.66, 1.12, 0.3);
    ball(g, C.orange, 0.27, 0.66, 1.58, 0.3);
    cyl(g, C.dark, 0.1, 0.04, 1.0, 1.25, 0.32, [H, 0, 0]); cyl(g, C.white, 0.082, 0.045, 1.0, 1.25, 0.325, [H, 0, 0]);
    cyl(g, C.steel, 0.02, 0.4, 1.0, 1.05, 0.3);
    cyl(g, C.red, 0.05, 0.22, 0.66, 1.1, -0.15);
    box(g, C.dark, 0.85, 0.15, 0.75, -1.15, 0.22, 0);
    cyl(g, C.blue, 0.34, 0.8, -1.15, 0.63, 0, [0, 0, H]);
    box(g, C.yellow, 0.5, 0.72, 0.1, -0.78, 0.62, 0.62);
    return [3.2, 1.9, 1.5, 0, 0.95, 0];
  },
  // The post stands at the inner rail; the tong hangs from its arm over the opening, beside the pipe (-z).
  'x-tong'(g, { box, cyl, ring, strut, C }) {
    box(g, C.dark, 0.3, 0.04, 0.3, 0, 0.02, 0);
    cyl(g, C.yellow, 0.05, 2.5, 0, 1.25, 0);
    box(g, C.yellow, 0.08, 0.08, 1.25, 0, 2.46, -0.57);
    strut(g, C.yellow, [0, 1.85, 0], [0, 2.42, -0.55], 0.06);
    cyl(g, C.steel, 0.012, 0.95, 0, 1.96, -1.05);
    cyl(g, C.dark, 0.04, 0.26, 0, 2.22, -1.05);
    box(g, C.red, 0.55, 0.24, 1.0, 0, 1.3, -1.0);
    ring(g, C.red, 0.27, 0.09, 0, 1.3, -1.62, [H, 0, 2.3], Math.PI * 1.55);
    cyl(g, C.dark, 0.1, 0.32, 0, 1.58, -0.74);
    box(g, C.dark, 0.28, 0.14, 0.34, 0, 1.46, -0.98);
    box(g, C.steel, 0.74, 0.03, 0.03, 0, 1.46, -0.56);
    box(g, C.tealDark, 0.5, 0.16, 0.8, 0, 0.94, -1.08);
    for (const x of [-0.2, 0.2]) cyl(g, C.steel, 0.02, 0.24, x, 1.12, -0.8);
    for (const x of [-0.07, 0.07]) strut(g, C.rubber, [x, 1.3, -0.5], [x, 0.5, -0.04], 0.035);
    cyl(g, C.dark, 0.075, 0.04, 0.2, 1.52, -0.55, [H, 0, 0]); cyl(g, C.white, 0.06, 0.045, 0.2, 1.52, -0.545, [H, 0, 0]);
    return [0.9, 1.9, 2.1, 0, 1.3, -0.85];
  },
  'x-gauge'(g, { box, cyl, ring, strut, put, C, T }) {
    box(g, C.dark, 0.3, 0.04, 0.3, 0, 0.02, 0);
    cyl(g, C.steel, 0.04, 1.35, 0, 0.675, 0);
    cyl(g, C.dark, 0.3, 0.14, 0, 1.56, 0.02, [H, 0, 0]);
    ring(g, C.yellow, 0.3, 0.025, 0, 1.56, 0.09);
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const x = c.getContext('2d'); x.translate(128, 128);
    x.fillStyle = '#f2f5f4'; x.beginPath(); x.arc(0, 0, 126, 0, Math.PI * 2); x.fill();
    x.strokeStyle = '#132126'; x.lineCap = 'round';
    for (let i = 0; i <= 40; i++) { const a = Math.PI * 0.75 + (i / 40) * Math.PI * 1.5, long = i % 5 === 0; x.lineWidth = long ? 5 : 2; x.beginPath(); x.moveTo(Math.cos(a) * (long ? 92 : 100), Math.sin(a) * (long ? 92 : 100)); x.lineTo(Math.cos(a) * 114, Math.sin(a) * 114); x.stroke(); }
    x.strokeStyle = '#c8371b'; x.lineWidth = 9; x.beginPath(); x.arc(0, 0, 108, Math.PI * 1.95, Math.PI * 2.25); x.stroke();
    x.fillStyle = '#132126'; x.font = '700 21px Poppins, Arial, sans-serif'; x.textAlign = 'center'; x.fillText('WEIGHT', 0, 54); x.font = '600 12px Poppins, Arial, sans-serif'; x.fillText('ILLUSTRATIVE', 0, 74);
    const needle = (a, len, col, w) => { x.strokeStyle = col; x.lineWidth = w; x.beginPath(); x.moveTo(-Math.cos(a) * 16, -Math.sin(a) * 16); x.lineTo(Math.cos(a) * len, Math.sin(a) * len); x.stroke(); };
    needle(Math.PI * 1.32, 96, '#132126', 6); needle(Math.PI * 1.06, 70, '#c8371b', 4);
    x.fillStyle = '#132126'; x.beginPath(); x.arc(0, 0, 11, 0, Math.PI * 2); x.fill();
    const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace;
    put(g, new T.Mesh(new T.CircleGeometry(0.275, 40), new T.MeshStandardMaterial({ map: tex, roughness: 0.5 })), 0, 1.56, 0.096).castShadow = false;
    cyl(g, C.dark, 0.11, 0.1, 0, 1.12, 0.03, [H, 0, 0]); cyl(g, C.white, 0.09, 0.105, 0, 1.12, 0.032, [H, 0, 0]);
    strut(g, C.rubber, [0.05, 1.3, -0.06], [0.1, 0.06, -0.1], 0.03);
    cyl(g, C.orange, 0.03, 0.06, 0.2, 1.3, 0.02, [H, 0, 0]);
    return [0.8, 1.95, 0.46, 0, 0.97, -0.06];
  },
  // Sits on the travelling head, around the pipe.
  'x-rotary'(g, { box, cyl, ring, strut, C }) {
    cyl(g, C.dark, 0.8, 0.26, 0, 0.13, 0);
    cyl(g, C.steel, 0.66, 0.14, 0, 0.33, 0);
    cyl(g, C.grey, 0.3, 0.07, 0, 0.42, 0);
    for (let i = 0; i < 4; i++) { const a = i * H + 0.6; box(g, C.dark, 0.11, 0.08, 0.11, Math.cos(a) * 0.47, 0.42, Math.sin(a) * 0.47, [0, -a, 0]); }
    ring(g, C.yellow, 0.84, 0.03, 0, 0.3, 0, [H, 0, 0]);
    box(g, C.dark, 0.3, 0.26, 0.32, 0.86, 0.15, 0);
    cyl(g, C.orange, 0.15, 0.44, 1.02, 0.2, 0, [H, 0, 0]);
    for (const z of [-0.12, 0.12]) strut(g, C.rubber, [1.05, 0.2, z], [1.45, -0.35, z * 3], 0.04);
    cyl(g, C.yellow, 0.035, 0.12, -0.72, 0.36, 0);
    return [2.2, 0.8, 1.9, 0.2, 0.3, 0];
  },
};

/** Small things for the drops sweep, drawn lying on the deck at the origin. */
const ITEM = {
  spanner(g, { box, cyl, C }) { box(g, C.steel, 0.26, 0.018, 0.035, 0, 0.012, 0); for (const x of [-0.14, 0.14]) cyl(g, C.steel, 0.036, 0.018, x, 0.012, 0); },
  hammer(g, { box, cyl, C }) { cyl(g, C.wood, 0.016, 0.3, 0, 0.03, 0, [0, 0, H]); box(g, C.dark, 0.045, 0.06, 0.12, 0.15, 0.03, 0); },
  bolts(g, { cyl, C }) { for (const [x, z, r] of [[0, 0, 0], [0.08, 0.05, 1], [-0.07, 0.06, 2], [0.03, -0.09, 0.5]]) { cyl(g, C.steel, 0.012, 0.07, x, 0.014, z, [0, r, H]); cyl(g, C.grey, 0.024, 0.018, x + 0.04 * Math.cos(r), 0.014, z - 0.04 * Math.sin(r), [0, r, H]); } },
  shackle(g, { cyl, ring, C }) { ring(g, C.steel, 0.06, 0.016, 0, 0.018, 0, [H, 0, 0], Math.PI * 1.4); cyl(g, C.dark, 0.014, 0.15, 0.03, 0.018, 0.045, [0, 0.5, H]); },
  torch(g, { cyl, C }) { cyl(g, C.yellow, 0.022, 0.16, 0, 0.024, 0, [0, 0, H]); cyl(g, C.dark, 0.032, 0.05, 0.1, 0.03, 0, [0, 0, H]); },
  radio(g, { box, cyl, C }) { box(g, C.dark, 0.065, 0.035, 0.15, 0, 0.018, 0); cyl(g, C.rubber, 0.006, 0.1, 0.02, 0.018, -0.12, [H, 0, 0]); box(g, C.orange, 0.03, 0.006, 0.04, 0, 0.038, 0.03); },
  bottle(g, { cyl, mat, C }) { cyl(g, mat('#4aa3df', 0.2, 0.1, { transparent: true, opacity: 0.75 }), 0.036, 0.19, 0, 0.095, 0); cyl(g, C.white, 0.02, 0.03, 0, 0.2, 0); },
  offcut(g, { cyl, C }) { cyl(g, C.steel, 0.045, 0.34, 0, 0.045, 0, [0, 0, H]); cyl(g, C.dark, 0.034, 0.345, 0, 0.045, 0, [0, 0, H]); },
  disc(g, { cyl, C, mat }) { cyl(g, mat('#5b5148', 0.9, 0), 0.09, 0.008, 0, 0.005, 0); cyl(g, C.steel, 0.02, 0.01, 0, 0.006, 0); },
  clamp(g, { box, cyl, C }) { box(g, C.grey, 0.11, 0.05, 0.07, 0, 0.026, 0); cyl(g, C.steel, 0.012, 0.13, 0.02, 0.06, 0, [0, 0, 0.5]); cyl(g, C.dark, 0.022, 0.02, 0.05, 0.11, 0); },
  tape(g, { box, C }) { box(g, C.yellow, 0.07, 0.035, 0.07, 0, 0.018, 0); box(g, C.dark, 0.02, 0.012, 0.03, 0.045, 0.012, 0); },
  tethered(g, k) { ITEM.spanner(g, k); k.box(g, k.C.tealDark, 0.07, 0.05, 0.07, 0.42, 0.025, 0.12); k.ring(g, k.C.steel, 0.022, 0.006, 0.42, 0.07, 0.12); k.strut(g, k.C.orange, [0.14, 0.02, 0], [0.42, 0.06, 0.12], 0.012); },
  bag(g, { box, ring, C }) { box(g, C.orange, 0.34, 0.2, 0.2, 0, 0.1, 0); box(g, C.dark, 0.3, 0.012, 0.03, 0, 0.205, 0); ring(g, C.dark, 0.07, 0.012, 0, 0.21, 0, [0, H, 0], Math.PI); },
  ext(g, { box, cyl, C }) { box(g, C.dark, 0.2, 0.02, 0.2, 0, 0.01, 0); box(g, C.grey, 0.03, 0.42, 0.14, -0.08, 0.22, 0); cyl(g, C.red, 0.055, 0.32, 0, 0.19, 0); cyl(g, C.dark, 0.02, 0.06, 0, 0.38, 0); box(g, C.grey, 0.14, 0.02, 0.15, -0.02, 0.3, 0); },
};

/* ------------------------------------------------------------- planning */

const near = (a, b, d) => Math.hypot(a.x - b.x, a.z - b.z) < d;
/** Over the opening in the middle of the work basket, at its height. */
const inWell = (p) => !!W.well?.r && Math.abs(p.y - W.well.y) < 1.5 && Math.max(Math.abs(p.x - W.well.x), Math.abs(p.z - W.well.z)) < W.well.r;

/** Clear, level deck at height y: something to stand on, and nothing in the way up to head height. */
function clear(x, z, y) {
  const L = walk().levels(x, z);
  return L.some((v) => Math.abs(v - y) < 0.15) && !L.some((v) => v > y + 0.15 && v < y + 2.7);
}

/** A free patch for a footprint w x d (front on +z) near an anchor. Works a little each call. */
function* findPatch(anchor, y, w, d, avoid) {
  const wk = walk(), cands = [];
  for (let i = -8; i <= 8; i++) for (let j = -8; j <= 8; j++) for (let q = 0; q < 4; q++) cands.push({ x: anchor.x + i, z: anchor.z + j, rot: q * H, score: Math.hypot(i, j) + q * 0.01 });
  cands.sort((a, b) => a.score - b.score);
  const x0 = -w / 2 - 0.45, x1 = w / 2 + 0.45, z0 = -d / 2 - 0.45, z1 = d / 2 + 1.5;   // room to stand in front
  for (const c of cands) {
    yield;
    if (!clear(c.x, c.z, y)) continue;
    const cs = Math.cos(c.rot), sn = Math.sin(c.rot), at = (lx, lz) => ({ x: c.x + lx * cs + lz * sn, z: c.z - lx * sn + lz * cs });
    const stand = at(0, d / 2 + 0.95);
    if (avoid.some((p) => near(p, c, Math.max(w, d) / 2 + 2.4) || near(p, stand, 1.6))) continue;
    const pts = [];
    for (let lx = x0; lx <= x1 + 1e-6; lx += 0.6) { const row = []; for (let lz = z0; lz <= z1 + 1e-6; lz += 0.6) row.push(at(lx, lz)); pts.push(row); }
    let ok = true;
    for (let a = 0; a < pts.length && ok; a++) for (let b = 0; b < pts[a].length && ok; b++) {
      yield;
      const p = pts[a][b];
      ok = clear(p.x, p.z, y);
      for (const q of [pts[a + 1]?.[b], pts[a][b + 1]]) if (ok && q) ok = wk.stepTo(p.x, y, p.z, q.x - p.x, q.z - p.z) != null;
    }
    if (ok) return { x: c.x, y, z: c.z, rot: c.rot, stand: { x: stand.x, y, z: stand.z, yaw: c.rot + Math.PI } };
  }
  return null;
}

function boxOf(id) {
  const part = W.kit.parts.get(id);
  if (!part) return null;
  const b = new W.T.Box3().setFromObject(part);
  return b.isEmpty() ? null : b;
}

/** Set one piece of kit down: its model, the box you aim at, and where to stand to look at it. */
function setDown(id, place, solid = true) {
  const { T, k } = W, rec = KIT.find((c) => c.id === id);
  const holder = new T.Group(), model = new T.Group();
  holder.name = 'Game kit: ' + rec.name; model.name = rec.name;
  const [w, h, d, x, y, z] = BUILD[id](model, k);
  const hit = new T.Mesh(new T.BoxGeometry(w, h, d), W.unseen);
  hit.position.set(x, y, z); hit.castShadow = false; hit.userData.aim = { type: 'kit', id, name: rec.name };
  holder.add(model, hit);
  holder.position.set(place.x, place.y, place.z); holder.rotation.y = place.rot;
  W.root.add(holder); holder.updateMatrixWorld(true);
  W.kits.set(id, { id, rec, holder, model, hit, stand: place.stand, solid });
  W.hits.push(hit);
}

function* plan() {
  const wk = walk(), { T } = W;
  while (!wk?.state || !wk.levels) yield;
  const y0 = W.base.y, avoid = [W.base];
  for (const c of W.kit.components || []) { const s = wk.spot(c.id); if (s && Math.abs(s.y - y0) < 1.5) avoid.push(s); }
  yield;

  // Up in the work basket: the pipe, the walkway round the opening, and the height of both.
  const head = boxOf('hwu-travelling-slips'), basket = boxOf('hwu-workbasket');
  const yb = wk.spot('hwu-travelling-slips')?.y ?? (basket ? basket.min.y + 2.3 : null);
  if (head && yb != null) {
    const cx = (head.min.x + head.max.x) / 2, cz = (head.min.z + head.max.z) / 2;
    W.well = { x: cx, y: yb, z: cz };
    // How far out the walkway starts, on each of the four sides.
    const sides = [];
    for (const [dx, dz] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
      for (let r = 1.2; r <= 5; r += 0.25) {
        yield;
        if (clear(cx + dx * r, cz + dz * r, yb) && clear(cx + dx * (r + 0.5), cz + dz * (r + 0.5), yb)) { sides.push({ dx, dz, r }); break; }
      }
    }
    const at = (s, r) => ({ x: cx + s.dx * r, y: yb, z: cz + s.dz * r });
    const facing = (s) => Math.atan2(s.dx, s.dz);
    let top = head.max.y;
    for (const [dx, dz] of [[0.45, 0], [-0.45, 0], [0, 0.45], [0, -0.45], [0.32, 0.32], [-0.32, 0.32], [0.32, -0.32], [-0.32, -0.32]]) { yield; for (const v of wk.levels(cx + dx, cz + dz)) if (v > top && v < yb + 1.2) top = v; }
    // Inside this square is the opening the jack head works in: nobody stands there and nothing is left there.
    W.well.r = Math.min(...sides.map((q) => q.r), 9) - 0.05;
    setDown('x-rotary', { x: cx, y: top, z: cz, rot: sides[2] ? facing(sides[2]) - H : 0, stand: sides.length ? { ...at(sides[sides.length - 1], sides[sides.length - 1].r + 0.45), yaw: facing(sides[sides.length - 1]) + Math.PI } : null });
    if (sides[0]) setDown('x-tong', { ...at(sides[0], sides[0].r - 0.32), rot: facing(sides[0]), stand: { ...at(sides[0], sides[0].r + 0.5), yaw: facing(sides[0]) + Math.PI } });
    if (sides[1]) setDown('x-gauge', { ...at(sides[1], sides[1].r - 0.3), rot: facing(sides[1]), stand: { ...at(sides[1], sides[1].r + 0.6), yaw: facing(sides[1]) + Math.PI } });
  }

  // On the main deck, each beside what it works with.
  const hpu = boxOf('hwu-hpu'), tank = boxOf('hwu-tank');
  const deck = [
    ['x-accumulator', hpu ? { x: hpu.max.x + 4.5, z: (hpu.min.z + hpu.max.z) / 2 - 1 } : { x: W.base.x - 6, z: W.base.z - 11 }, 2.6, 1.3],
    ['x-pump', tank ? { x: tank.max.x + 3.5, z: (tank.min.z + tank.max.z) / 2 + 2 } : { x: W.base.x - 6, z: W.base.z + 7 }, 3.2, 1.5],
  ];
  for (const [id, anchor, w, d] of deck) {
    const place = yield* findPatch(anchor, y0, w, d, avoid);
    if (place) { setDown(id, place, true); avoid.push({ x: place.x, z: place.z }, place.stand); }
  }
  W.placed = true;
  dispatchEvent(new CustomEvent('mtr-world', { detail: { placed: [...W.kits.keys()] } }));
  yield;

  // Where a loose item could lie: the basket walkway, the stairs and their landings, the deck edge.
  const cells = { basket: [], stairs: [], edge: [] };
  if (basket && yb != null) {
    for (let x = basket.min.x + 0.4; x <= basket.max.x - 0.4; x += 0.55) for (let z = basket.min.z + 0.4; z <= basket.max.z - 0.4; z += 0.55) {
      yield;
      if (!inWell({ x, y: yb, z }) && clear(x, z, yb) && wk.stepTo(x - 0.3, yb, z, 0.3, 0) != null) cells.basket.push({ x, y: yb, z });
    }
  }
  const stairs = boxOf('hwu-access');
  if (stairs && yb != null) {
    for (let x = stairs.min.x + 0.35; x <= stairs.max.x - 0.35; x += 0.7) for (let z = stairs.min.z + 0.35; z <= stairs.max.z - 0.35; z += 0.7) {
      yield;
      for (const y of wk.levels(x, z)) if (y > y0 + 1.4 && y < yb - 0.5 && [[0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]].some(([dx, dz]) => wk.stepTo(x, y, z, dx, dz) != null)) cells.stairs.push({ x, y, z });
    }
  }
  const hull = boxOf('hwu-base');
  if (hull) {
    const inset = 1.4, edge = [];
    for (let x = hull.min.x + inset; x <= hull.max.x - inset; x += 2.2) edge.push([x, hull.min.z + inset], [x, hull.max.z - inset]);
    for (let z = hull.min.z + inset + 2.2; z <= hull.max.z - inset - 2.2; z += 2.2) edge.push([hull.min.x + inset, z], [hull.max.x - inset, z]);
    for (const [x, z] of edge) { yield; if (clear(x, z, y0) && wk.stepTo(x, y0, z, 0.3, 0) != null) cells.edge.push({ x, y: y0, z }); }
  }
  W.cells = cells;
  W.surveyed = true;
  yield;

  // The crew, one at a time: each beside the equipment they work with.
  for (const c of CREW) {
    const role = ROLES.find((r) => r.id === c.role), s = W.kits.get(c.at)?.stand || wk.spot(c.at);
    if (!role || !s) continue;
    let best = null;
    for (const r of [2.0, 2.7, 1.5, 3.4]) {
      for (let i = 0; i < 10 && !best; i++) {
        yield;
        const a = i * Math.PI / 5 + r, p = { x: s.x + Math.sin(a) * r, y: s.y, z: s.z + Math.cos(a) * r };
        if (inWell(p) || !clear(p.x, p.z, p.y) || wk.stepTo(p.x, p.y, p.z, 0.3, 0) == null || wk.stepTo(p.x, p.y, p.z, -0.3, 0) == null) continue;
        if (W.crew.some((n) => near(n.at, p, 1.5)) || near(W.base, p, 2) || [...W.kits.values()].some((q) => q.stand && near(q.stand, p, 0.9))) continue;
        best = p;
      }
      if (best) break;
    }
    if (!best) continue;
    const n = { role: role.id, name: role.short, lines: c.lines, at: best, yaw: Math.atan2(s.x - best.x, s.z - best.z), home: null, path: null, body: null, hit: null, t: 0, leg: 0, wait: 1 + W.crew.length, move: 0, shown: true };
    n.home = n.yaw;
    if (c.walks) {
      // A stretch of clear deck to walk up and down: the longest of eight ways out.
      let far = null;
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4, dx = Math.sin(a) * 0.5, dz = Math.cos(a) * 0.5;
        let x = best.x, z = best.z, len = 0;
        for (let st = 0; st < 14; st++) { yield; if (!clear(x + dx, z + dz, best.y) || wk.stepTo(x, best.y, z, dx, dz) == null) break; x += dx; z += dz; len += 0.5; }
        if (!far || len > far.len) far = { x, z, len };
      }
      if (far && far.len >= 3) n.path = { a: { x: best.x, z: best.z }, b: { x: far.x, z: far.z }, len: far.len };
    }
    const hit = new T.Mesh(new T.BoxGeometry(0.8, 1.9, 0.8), W.unseen);
    hit.castShadow = false; hit.userData.aim = { type: 'crew', id: role.id, name: role.short };
    W.root.add(hit); n.hit = hit; W.hits.push(hit);
    W.crew.push(n);
    const mine = W, body = yield wk.crew(role.outfit);
    if (W !== mine) { body?.dispose(); return; }
    if (body) { body.root.visible = false; W.root.add(body.root); n.body = body; n.meshes = []; body.root.traverse((o) => { if (o.isMesh) n.meshes.push(o); }); n.shadow = true; }
  }
  W.ready = true;
}

/** Run the plan: a few milliseconds a frame, waiting on each crew figure as it loads. */
function work(budget) {
  if (!W || W.done || W.waiting) return;
  const t0 = performance.now();
  for (;;) {
    let step;
    try { step = W.gen.next(W.sent); } catch (e) { console.warn('Game world:', e); W.done = W.placed = W.surveyed = true; return; }
    W.sent = undefined;
    if (step.done) { W.done = true; W.placed = W.surveyed = true; return; }
    if (step.value && typeof step.value.then === 'function') {
      const mine = W; W.waiting = true;
      step.value.then((v) => { if (W === mine) { W.sent = v; W.waiting = false; } }, () => { if (W === mine) W.waiting = false; });
      return;
    }
    if (performance.now() - t0 > budget) return;
  }
}

/* ---------------------------------------------------------------- frame */

function frame(dt, playing, talking) {
  if (!W) return;
  const wk = walk(), w = wk?.state;
  work(playing ? 2.5 : 6);
  // A new walk needs the kit's bodies again.
  if (w && wk.solid && W.session !== wk.session && W.placed) {
    W.session = wk.session;
    const bodies = [...W.kits.values()].filter((q) => q.solid).map((q) => q.hit);
    if (bodies.length) wk.solid(bodies, 0);
  }
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const reach = (n) => (w ? Math.hypot(w.x - n.at.x, w.y - n.at.y, w.z - n.at.z) : 99);
  const cut = W.crew.length > MAX_DRAWN ? W.crew.map(reach).sort((a, b) => a - b)[MAX_DRAWN - 1] + 0.01 : FAR_DRAW;
  for (const n of W.crew) {
    const b = n.body, show = !!(b && playing && n.role !== W.role);
    const close = w ? Math.hypot(w.x - n.at.x, w.z - n.at.z) : 99, level = w ? Math.abs(w.y - n.at.y) < 2 : false;
    const away = w ? Math.hypot(close, w.y - n.at.y) : 99;
    if (b) b.root.visible = show && away < Math.min(FAR_DRAW, cut);
    n.shown = show;
    if (!show) continue;
    const shadow = away < FAR_SHADOW;
    if (shadow !== n.shadow) { n.shadow = shadow; for (const m of n.meshes) m.castShadow = shadow; }
    const attend = (level && close < 3.2) || talking === n.role;
    let want = n.home, moving = 0;
    if (attend && close > 0.5) want = Math.atan2(w.x - n.at.x, w.z - n.at.z);
    else if (n.path && !still) {
      // Up and down their stretch of deck, with a pause at each end.
      if (n.wait > 0) n.wait -= dt;
      else {
        const to = n.leg ? n.path.a : n.path.b, dx = to.x - n.at.x, dz = to.z - n.at.z, d = Math.hypot(dx, dz);
        if (d < 0.08) { n.leg = 1 - n.leg; n.wait = 3 + (n.t % 2); }
        else { const s = Math.min(d, 0.95 * dt); n.at.x += (dx / d) * s; n.at.z += (dz / d) * s; want = Math.atan2(dx, dz); moving = 1; n.home = want; }
      }
    }
    n.t += dt;
    let turn = want - n.yaw; turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    n.yaw += turn * Math.min(1, dt * 3.5);
    n.move += (moving - n.move) * Math.min(1, dt * 8);
    b.root.position.set(n.at.x, n.at.y, n.at.z); b.root.rotation.y = n.yaw;
    n.hit.position.set(n.at.x, n.at.y + 0.95, n.at.z);
    if (away < FAR_MOVE || n.move > 0.05) b.update(dt, { moveAmt: n.move, running: false, grounded: true, speed: n.move * 0.95 });
  }
  // What is under the centre of the view, of everything the game added.
  W.aim = null;
  if (playing && w) {
    const cam = W.kit.camera;
    cam.getWorldPosition(W.v); cam.getWorldDirection(W.d);
    W.ray.set(W.v, W.d); W.ray.far = 14;
    W.root.updateMatrixWorld();
    let first = 0;
    for (const h of W.ray.intersectObjects(W.hits, false)) {
      const a = h.object.userData.aim;
      if (!h.object.parent || (a.type === 'crew' && !W.crew.find((n) => n.role === a.id)?.shown)) continue;
      if (a.type === 'loose' && !W.loose.find((i) => i.id === a.id)?.out) continue;
      const reach = a.type === 'kit' ? REACH_KIT : a.type === 'crew' ? REACH_CREW : REACH_LOOSE;
      if (Math.hypot(h.point.x - w.x, h.point.y - (w.y + 1.66), h.point.z - w.z) > reach) { if (!W.aim) break; continue; }
      if (!W.aim) { W.aim = { ...a }; if (a.type !== 'crew') break; first = h.distance; continue; }
      if (a.type === 'loose' && h.distance < first + 1.4) W.aim = { ...a };
      break;
    }
  }
}

/* ------------------------------------------------------------ the sweep */

function rngOf(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function unscatter() {
  if (!W) return;
  for (const i of W.loose) { W.root.remove(i.holder); const n = W.hits.indexOf(i.hit); if (n >= 0) W.hits.splice(n, 1); i.holder.traverse((o) => o.geometry?.dispose()); }
  W.loose = [];
}

/** Leave `count` loose items and a few secured ones about the unit. The same seed gives the same sweep. */
function scatter(seed, count) {
  if (!W) return null;
  for (let i = 0; i < 4000 && !W.surveyed; i++) { if (W.waiting) break; work(40); }   // a sweep started early finishes the survey first
  if (!W.cells) return null;
  unscatter();
  const { T, k } = W, rnd = rngOf(seed);
  const pick = (list) => list.splice(Math.floor(rnd() * list.length), 1)[0];
  const pool = { basket: W.cells.basket.slice(), stairs: W.cells.stairs.slice(), edge: W.cells.edge.slice() };
  const taken = [...[...W.kits.values()].map((q) => q.stand).filter(Boolean), ...W.crew.filter((n) => !n.path).map((n) => ({ ...n.at }))];
  const cell = (zone) => {
    for (const z of [zone, 'basket', 'edge', 'stairs']) {
      for (let tries = 0; tries < 60 && pool[z].length; tries++) { const c = pick(pool[z]); if (!taken.some((p) => Math.abs(p.y - c.y) < 1 && near(p, c, 1.3))) { taken.push(c); return { ...c, zone: z }; } }
    }
    return null;
  };
  const loose = LOOSE.filter((i) => !i.ok), safe = LOOSE.filter((i) => i.ok);
  const chosen = []; while (chosen.length < count && loose.length) chosen.push(pick(loose));
  const zones = ['basket', 'basket', 'basket', 'basket', 'stairs', 'stairs', 'edge', 'basket', 'stairs', 'edge', 'basket'];
  const all = [...chosen.map((d, n) => [d, zones[n % zones.length]]), ...safe.map((d, n) => [d, ['basket', 'edge', 'stairs'][n % 3]])];
  for (const [d, zone] of all) {
    const c = cell(zone); if (!c) continue;
    const holder = new T.Group(), model = new T.Group(); model.name = d.name;
    ITEM[d.shape](model, k);
    model.scale.setScalar(ITEM_SCALE); model.rotation.y = rnd() * Math.PI * 2;
    const hit = new T.Mesh(new T.SphereGeometry(0.42, 10, 8), W.unseen);
    hit.position.y = 0.2; hit.castShadow = false; hit.userData.aim = { type: 'loose', id: d.id, name: d.name };
    holder.add(model, hit); holder.position.set(c.x + (rnd() - 0.5) * 0.2, c.y + 0.012, c.z + (rnd() - 0.5) * 0.2);
    W.root.add(holder); W.hits.push(hit);
    W.loose.push({ id: d.id, data: d, loose: !d.ok, zone: c.zone, holder, model, hit, out: true, at: { x: holder.position.x, y: c.y, z: holder.position.z } });
  }
  W.root.updateMatrixWorld(true);
  return W.loose.map((i) => ({ id: i.id, name: i.data.name, loose: i.loose, zone: i.zone, at: i.at }));
}

/* ----------------------------------------------------------------- api */

function enter(kit, base, role) {
  leave();
  const T = kit.THREE, root = new T.Group();
  root.name = 'Game world: more kit, crew, loose items';
  kit.scene.add(root);
  W = {
    kit, T, k: { ...tools(T), T }, root, base: { x: base.x, y: base.y, z: base.z }, role, gen: null, sent: undefined, waiting: false, done: false,
    placed: false, surveyed: false, ready: false, kits: new Map(), crew: [], loose: [], hits: [], cells: null, well: null, session: 0, aim: null, tick: 0,
    ray: new T.Raycaster(), v: new T.Vector3(), d: new T.Vector3(), unseen: new T.MeshBasicMaterial({ visible: false }),
  };
  W.gen = plan();
}

function leave() {
  if (!W) return;
  const old = W; W = null;
  old.root.parent?.remove(old.root);
  for (const n of old.crew) n.body?.dispose?.();
  old.root.traverse((o) => { if (o.isMesh && !o.isSkinnedMesh) { o.geometry?.dispose(); o.material?.map?.dispose?.(); } });
  for (const m of old.k.made.values()) m.dispose();
  old.unseen.dispose();
}

export const world = {
  enter, leave, frame, scatter, unscatter,
  role(id) { if (W) W.role = id; },
  get active() { return !!W; },
  /** True once the kit is set down (or there is no world to wait for): the side job takes what room is left. */
  get placed() { return !W || W.placed; },
  get ready() { return !!W?.ready; },
  has: (id) => !!W?.kits.has(id) || !!W?.loose.some((i) => i.id === id),
  /** A record shaped like the explorer's equipment records, for kit and for loose items. */
  record(id) {
    const q = W?.kits.get(id); if (q) return q.rec;
    const i = W?.loose.find((x) => x.id === id) || null;
    return i && { id, name: i.data.name, summary: i.data.risk || i.data.why, engineering: i.data.fix || '', loose: i.loose };
  },
  part: (id) => W?.kits.get(id)?.model || W?.loose.find((i) => i.id === id)?.model || null,
  spot(id) { const s = W?.kits.get(id)?.stand; return s ? { ...s } : null; },
  get aim() { return W?.aim || null; },
  crew(id) { const n = W?.crew.find((c) => c.role === id); return n ? { name: n.name, lines: n.lines, at: { ...n.at } } : null; },
  /** A found item is picked up: it leaves the deck. */
  take(id) { const i = W?.loose.find((x) => x.id === id); if (i) { i.out = false; i.holder.visible = false; } },
  item(id) { const i = W?.loose.find((x) => x.id === id); return i ? { id, name: i.data.name, loose: i.loose, zone: i.zone, out: i.out, at: { ...i.at }, why: i.data.why || '' } : null; },
  get state() {
    return W ? {
      placed: W.placed, surveyed: W.surveyed, ready: W.ready, kit: [...W.kits.values()].map((q) => ({ id: q.id, at: q.holder.position.toArray().map((n) => +n.toFixed(2)), rot: +q.holder.rotation.y.toFixed(2), stand: q.stand && [q.stand.x, q.stand.y, q.stand.z].map((n) => +n.toFixed(2)) })),
      crew: W.crew.map((n) => ({ role: n.role, at: [n.at.x, n.at.y, n.at.z].map((v) => +v.toFixed(2)), body: !!n.body, shown: n.shown, walks: !!n.path })),
      cells: W.cells && { basket: W.cells.basket.length, stairs: W.cells.stairs.length, edge: W.cells.edge.length },
      loose: W.loose.map((i) => ({ id: i.id, loose: i.loose, zone: i.zone, out: i.out, at: [i.at.x, i.at.y, i.at.z].map((v) => +v.toFixed(2)) })), aim: W.aim, well: W.well,
    } : null;
  },
};
window.mtrWorld = world;
