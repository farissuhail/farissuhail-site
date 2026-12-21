/**
 * Intro to Oil & Gas: small 3D models for the lesson pictures.
 *
 * The briefings and picture questions show a reservoir, a production curve and
 * a well being killed. Each is modelled here in 3D and photographed once, off
 * screen; the card shows the still with its numbers and labels drawn over it
 * (figures.js), so the picture is the same for everyone and costs nothing to
 * keep on a card. The models use the same measures as the flat drawings they
 * replace (a 400 x 300 frame), which stay as the fallback when a device gives
 * no second 3D context.
 *
 * All of it is made for this game: generic teaching models, not to scale and
 * not a drawing of any real well or field.
 *
 *   const studio = createStudio(THREE)     null when there is no second 3D context
 *   studio.shot(name, width)               { src, w, h, pts }: pts are named points, 0..1 across and down the picture
 *   studio.dispose()
 *
 * Names: 'trap', 'curve', 'kill-reverse', 'kill-bullhead'.
 */
export function createStudio(T) {
  const canvas = document.createElement('canvas');
  let renderer;
  try { renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true }); } catch { return null; }
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.setClearColor(0x000000, 0);

  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(24, 4 / 3, 1, 9000);
  const key = new T.DirectionalLight('#fff3e0', 2.5); key.position.set(-420, 760, 900);
  const fill = new T.DirectionalLight('#cfe6ff', 0.8); fill.position.set(800, 200, 300);
  scene.add(key, fill, new T.HemisphereLight('#eaf6ff', '#2b4a52', 1.7));

  const UP = new T.Vector3(0, 1, 0);
  /** A point of the 400 x 300 drawing frame, z towards the viewer. */
  const P = (x, y, z = 0) => new T.Vector3(x - 200, 150 - y, z);
  const mat = (color, o = {}) => new T.MeshStandardMaterial({ color, roughness: 0.82, metalness: 0.02, ...o });
  const glow = (color) => mat(color, { emissive: color, emissiveIntensity: 0.4, roughness: 0.5 });

  /** A round arrow through the points, with a head on the last one. */
  function arrow(g, pts, color, r = 3.2, head = true) {
    const m = glow(color);
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], last = i === pts.length - 2;
      const dir = b.clone().sub(a).normalize();
      const len = a.distanceTo(b) - (last && head ? r * 3.2 : 0);
      const shaft = new T.Mesh(new T.CylinderGeometry(r, r, len, 14), m);
      shaft.position.copy(a).addScaledVector(dir, len / 2);
      shaft.quaternion.setFromUnitVectors(UP, dir);
      const joint = new T.Mesh(new T.SphereGeometry(r, 14, 10), m);
      joint.position.copy(a);
      g.add(shaft, joint);
      if (last && head) {
        const tip = new T.Mesh(new T.ConeGeometry(r * 2.4, r * 3.6, 18), m);
        tip.position.copy(b).addScaledVector(dir, -r * 1.8);
        tip.quaternion.setFromUnitVectors(UP, dir);
        g.add(tip);
      }
    }
  }

  /* A reservoir as a cut block: arched layers, the fluids lying in the crest by weight. */
  function trap() {
    const g = new T.Group(), D = 170, N = 72, FACE = D / 2;
    const arc = (base) => (x) => base - 2 * (x / 400) * (1 - x / 400) * 80;
    const flat = (y) => () => y;
    const slab = (upper, lower, color, lo = -1e9, hi = 1e9) => {
      const top = [], bottom = [];
      for (let i = 0; i <= N; i++) {
        const x = 400 * i / N, a = Math.max(upper(x), lo), b = Math.min(lower(x), hi);
        if (b - a < 0.05) continue;
        top.push([x, a]); bottom.push([x, b]);
      }
      if (top.length < 2) return;
      const s = new T.Shape();
      top.forEach(([x, y], i) => (i ? s.lineTo(x - 200, 150 - y) : s.moveTo(x - 200, 150 - y)));
      bottom.reverse().forEach(([x, y]) => s.lineTo(x - 200, 150 - y));
      s.closePath();
      const m = new T.Mesh(new T.ExtrudeGeometry(s, { depth: D, bevelEnabled: false }), mat(color));
      m.position.z = -FACE;
      g.add(m);
    };
    slab(flat(24), arc(70), '#3c6b78');                 // ground and overburden
    slab(arc(70), arc(110), '#4d7480');
    slab(arc(110), arc(140), '#8b9aa3');                // seal rock
    slab(arc(140), arc(200), '#ecd68a', -1e9, 118);     // reservoir rock: gas...
    slab(arc(140), arc(200), '#2e2a22', 118, 142);      // ...oil...
    slab(arc(140), arc(200), '#6fa2c6', 142, 1e9);      // ...water
    slab(arc(200), arc(235), '#8a7858');                // the bed they migrated through
    slab(arc(235), flat(300), '#4a372b');               // source rock
    for (const x of [150, 250]) arrow(g, [P(x, 240, FACE + 3), P(x, 203, FACE + 3)], '#ffd98a', 2.4);
    return { group: g, yaw: 0.44, tilt: 0.3, ratio: 0.75, pts: { seal: P(200, 86, FACE), res: P(200, 130, FACE), source: P(200, 252, FACE) } };
  }

  /* Production over a field's life, as a block standing on a time line. */
  function curve() {
    const g = new T.Group(), FRONT = 46;
    const Q = (x, y, z = 0) => new T.Vector3(x - 212, 220 - y, z);
    const main = new T.Shape();
    main.moveTo(44 - 212, 0); main.lineTo(92 - 212, 150); main.lineTo(190 - 212, 150);
    main.bezierCurveTo(240 - 212, 146, 290 - 212, 70, 380 - 212, 14);
    main.lineTo(380 - 212, 0); main.closePath();
    g.add(new T.Mesh(new T.ExtrudeGeometry(main, { depth: FRONT, bevelEnabled: false, curveSegments: 40 }), mat('#2ad3ab', { roughness: 0.6 })));
    const more = new T.Shape();
    more.moveTo(226 - 212, 0); more.lineTo(226 - 212, 124);
    more.bezierCurveTo(262 - 212, 124, 300 - 212, 92, 378 - 212, 44);
    more.lineTo(378 - 212, 0); more.closePath();
    const extra = new T.Mesh(new T.ExtrudeGeometry(more, { depth: 30, bevelEnabled: false, curveSegments: 40 }), mat('#f4a03a', { roughness: 0.6 }));
    extra.position.z = -34;
    g.add(extra);
    const floor = new T.Mesh(new T.BoxGeometry(392, 5, 150), mat('#0e323c'));
    floor.position.set(0, -2.6, 8);
    g.add(floor);
    for (let i = 0; i <= 8; i++) {   // years ticked off along the time line
      const tick = new T.Mesh(new T.BoxGeometry(1.4, 0.8, 150), mat('#2b6f74'));
      tick.position.set(44 - 212 + i * 42, 0.3, 8);
      g.add(tick);
    }
    arrow(g, [Q(44, 220, FRONT + 4), Q(44, 22, FRONT + 4)], '#dcecef', 1.7);
    arrow(g, [Q(44, 220, FRONT + 4), Q(390, 220, FRONT + 4)], '#dcecef', 1.7);
    return { group: g, yaw: 0.5, tilt: 0.3, ratio: 0.68, pts: {
      rate: Q(44, 8, FRONT + 4), time: Q(392, 240, FRONT + 30), ramp: Q(62, 240, FRONT + 30), plateau: Q(141, 56, FRONT),
      decline: Q(298, 240, FRONT + 30), injection: Q(330, 122, -19),
    } };
  }

  /* A well cut down the middle: casing, tubing, packer, perforations, and where the kill fluid goes. */
  function well(how) {
    const g = new T.Group(), reverse = how === 'reverse', R = 90, r = 24, BACK = 150, Z = 4;
    // A shape drawn in plan (x across, s into the picture) and stood up between two heights of the frame.
    const stand = new T.Matrix4().makeBasis(new T.Vector3(1, 0, 0), new T.Vector3(0, 0, -1), new T.Vector3(0, 1, 0));
    const column = (shape, top, bottom, color) => {
      const geo = new T.ExtrudeGeometry(shape, { depth: bottom - top, bevelEnabled: false, curveSegments: 28 });
      geo.applyMatrix4(stand);
      const m = new T.Mesh(geo, mat(color));
      m.position.y = 150 - bottom;
      g.add(m);
    };
    const ground = (hole) => {
      const s = new T.Shape();
      s.moveTo(-200, 0);
      if (hole) { s.lineTo(-R, 0); s.absarc(0, 0, R, Math.PI, 0, true); }
      s.lineTo(200, 0); s.lineTo(200, BACK); s.lineTo(-200, BACK); s.closePath();
      return s;
    };
    column(ground(true), 34, 244, '#33606d');
    column(ground(true), 244, 284, '#8a7858');     // the formation
    column(ground(false), 284, 300, '#8a7858');
    const pipe = (rad, top, bottom, color) => {
      const m = new T.Mesh(new T.CylinderGeometry(rad, rad, bottom - top, 44, 1, true, Math.PI / 2, Math.PI), mat(color, { side: T.DoubleSide }));
      m.position.y = 150 - (top + bottom) / 2;
      g.add(m);
    };
    const edge = (x, top, bottom, w, color) => {
      const m = new T.Mesh(new T.BoxGeometry(w, bottom - top, w), mat(color, { roughness: 0.5, metalness: 0.3 }));
      m.position.set(x, 150 - (top + bottom) / 2, -w / 2 + 0.6);
      g.add(m);
    };
    pipe(R - 1, 34, 284, '#14404c');               // casing, seen from inside
    for (const x of [-R, R]) edge(x, 34, 284, 6, '#c4d2d5');
    const shoe = new T.Mesh(new T.CircleGeometry(R - 1, 40, 0, Math.PI), mat('#0f333d', { side: T.DoubleSide }));
    shoe.rotation.x = -Math.PI / 2;
    shoe.position.y = 150 - 283.5;
    g.add(shoe);
    pipe(r, 34, 250, '#2a6b7a');                   // tubing
    for (const x of [-r, r]) {
      if (reverse) { edge(x, 34, 188, 5, '#eef5f4'); edge(x, 204, 250, 5, '#eef5f4'); }   // the gap is the open sliding sleeve
      else edge(x, 34, 250, 5, '#eef5f4');
    }
    const ring = new T.Shape();
    ring.moveTo(-(R - 3), 0); ring.absarc(0, 0, R - 3, Math.PI, 0, true);
    ring.lineTo(r + 3, 0); ring.absarc(0, 0, r + 3, 0, Math.PI, false); ring.closePath();
    column(ring, 214, 228, '#9aa7ae');             // packer
    for (const x of [-(R + 7), R + 7]) for (const y of [262, 272]) {
      const hole = new T.Mesh(new T.CylinderGeometry(2.6, 2.6, 26, 12), glow('#ffd98a'));
      hole.rotation.z = Math.PI / 2;
      hole.position.copy(P(200 + x, y, 1.5));
      g.add(hole);
    }
    if (reverse) {
      arrow(g, [P(132, 44, Z), P(132, 196, Z), P(186, 196, Z)], '#f4a03a');
      arrow(g, [P(268, 44, Z), P(268, 196, Z), P(214, 196, Z)], '#f4a03a');
      arrow(g, [P(200, 208, Z), P(200, 30, Z)], '#2ad3ab');
      return { group: g, yaw: 0.3, tilt: 0.2, ratio: 0.75, pts: { in: P(162, 20, Z), out: P(238, 20, Z), sleeve: P(302, 200, Z), packer: P(102, 225, Z), perfs: P(90, 271, Z) } };
    }
    arrow(g, [P(200, 26, Z), P(200, 267, Z)], '#f4a03a', 3.2, false);
    arrow(g, [P(200, 267, Z), P(84, 267, Z)], '#f4a03a');
    arrow(g, [P(200, 267, Z), P(316, 267, Z)], '#f4a03a');
    return { group: g, yaw: 0.3, tilt: 0.2, ratio: 0.75, pts: { in: P(200, 16, Z), into: P(392, 298, Z), none: P(66, 122, Z), packer: P(102, 225, Z), perfs: P(98, 298, Z) } };
  }

  /** Stand the camera off so the model and its label points fill the picture, leaving a margin for the labels. */
  function frame(group, marks, yaw, tilt, aspect) {
    const box = new T.Box3().setFromObject(group), mid = box.getCenter(new T.Vector3());
    const dir = new T.Vector3(Math.sin(yaw) * Math.cos(tilt), Math.sin(tilt), Math.cos(yaw) * Math.cos(tilt));
    const pts = [...marks];
    for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) pts.push(new T.Vector3(x, y, z));
    let d = box.getSize(new T.Vector3()).length() * 2;
    camera.aspect = aspect;
    for (let i = 0; i < 40; i++) {
      camera.position.copy(mid).addScaledVector(dir, d);
      camera.near = d / 40; camera.far = d * 5;
      camera.lookAt(mid);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld(true);
      let worst = 0;
      for (const p of pts) { const q = p.clone().project(camera); worst = Math.max(worst, Math.abs(q.x) / 0.9, Math.abs(q.y) / 0.86); }
      if (Math.abs(worst - 1) < 0.004) break;
      d *= worst;
    }
  }

  const MAKE = { trap, curve, 'kill-reverse': () => well('reverse'), 'kill-bullhead': () => well('bullhead') };

  function shot(name, w = 880) {
    if (!MAKE[name]) return null;
    const { group, pts, yaw, tilt, ratio } = MAKE[name]();
    scene.add(group);
    group.updateMatrixWorld(true);
    const h = Math.round(w * ratio);
    renderer.setPixelRatio(1);
    renderer.setSize(w, h, false);
    frame(group, Object.values(pts), yaw, tilt, w / h);
    renderer.render(scene, camera);
    let src = '';
    try { src = canvas.toDataURL('image/webp', 0.9); } catch { /* no picture: the flat drawing is used */ }
    const out = {};
    for (const [k, p] of Object.entries(pts)) { const q = p.clone().project(camera); out[k] = [(q.x + 1) / 2, (1 - q.y) / 2]; }
    scene.remove(group);
    group.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); });
    return src ? { src, w, h, pts: out } : null;
  }

  return { shot, dispose() { renderer.dispose(); renderer.forceContextLoss(); } };
}
