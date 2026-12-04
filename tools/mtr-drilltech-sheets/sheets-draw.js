/**
 * MTR DRILLTECH · plug-and-abandonment job sheets: the drawings (site layer).
 *
 * Eight animated drawings of an example plug-and-abandonment job on the HWU:
 * the well, the unit, then the six stages. The stages and key points follow the
 * HWU Level 1 trainer deck (modules 11 and 13); the depths and values are those
 * of the "hwu-pa" live replay, so the two tell the same story. They are an
 * authored example: every sheet says "illustrative, not to scale", and plug
 * lengths, barrier counts and test values are engineering review items.
 *
 * Each sheet is a pure function of k (0..1), so the viewer (sheets.js) can
 * play, scrub or jump. draw() returns the sheet's text (kicker, title, notes,
 * barrier register) for the viewer to show beside the canvas as real text.
 */

/** The part of the 1536 x 864 sheet the canvas shows: the drawing viewport and a margin. */
export const VIEW = { x: 36, y: 36, w: 984, h: 792 };
/** The three plugs of the example well, as listed in the barrier register. */
export const PLUGS = [['Barrier 1', '2,085–2,235 m'], ['Barrier 2', '1,800–1,950 m'], ['Surface plug', '210–360 m']];

export function createDrawings(cv) {
  const W = 1536, H = 864;
  const C = { ink: '#d9edf0', dim: '#86aab2', faint: '#4d7078', teal: '#2ad3ab', mint: '#86e6cb', orange: '#f4a03a', red: '#ff7059', steel: '#e6eff2', brine: '#45c4f2', green: '#38d6a0', dark: '#06181e' };
  const F = (w, s, p) => `${w} ${s}px ${p ? "Poppins,'DM Sans'" : "'DM Sans'"},sans-serif`;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  const io = (k) => { k = clamp(k); return k * k * (3 - 2 * k); };
  const out = (k) => 1 - Math.pow(1 - clamp(k), 3);
  const seg = (k, a, b) => clamp((k - a) / (b - a));
  const num = (v) => Math.round(v).toLocaleString('en-US');
  const DV = { x: 44, y: 44, w: 968, h: 776 };       // drawing viewport, in sheet units
  const g = cv.getContext('2d'), pats = {};
  let dpr = 0, meta = null;

  /** Match the bitmap to the canvas's CSS size. dpr = device pixels per sheet unit. */
  function fit() {
    const q = Math.max(0.4, (cv.clientWidth || VIEW.w) / VIEW.w * (devicePixelRatio || 1));
    if (Math.abs(q - dpr) < 0.001) return;
    dpr = q; cv.width = Math.round(VIEW.w * q); cv.height = Math.round(VIEW.h * q);
    const tile = (base, marks, size = 16) => {
      const c = document.createElement('canvas'); c.width = c.height = Math.round(size * dpr);
      const x = c.getContext('2d'); x.scale(dpr, dpr); x.fillStyle = base; x.fillRect(0, 0, size, size); marks(x, size);
      const p = g.createPattern(c, 'repeat'); p.setTransform(new DOMMatrix().scale(1 / dpr)); return p;
    };
    const dash = (col, len) => (x, s) => { x.strokeStyle = col; x.lineWidth = 1; x.beginPath(); x.moveTo(2, 4.5); x.lineTo(2 + len, 4.5); x.moveTo(s / 2 + 2, s / 2 + 4.5); x.lineTo(s / 2 + 2 + len, s / 2 + 4.5); x.stroke(); };
    const dots = (col, pts) => (x) => { x.fillStyle = col; for (const [a, b] of pts) x.fillRect(a, b, 1.5, 1.5); };
    const P5 = [[2, 3], [9, 2], [5, 9], [13, 11], [10, 14]];
    pats.clay = tile('#4d4739', dash('#ffffff1e', 6));
    pats.clayst = tile('#3e473e', dash('#ffffff1e', 4));
    pats.silt = tile('#48473b', (x, s) => { dash('#ffffff1a', 3)(x, s); dots('#ffffff26', [[11, 2], [3, 11]])(x); });
    pats.cap = tile('#2d3d47', dash('#ffffff2a', 7));
    pats.shale = tile('#28353e', dash('#ffffff22', 7));
    pats.sand = tile('#8c7838', dots('#fff3c455', [[3, 3], [11, 7], [6, 12], [14, 14]]));
    pats.cem = tile('#a5b0ae', (x) => { dots('#39484acc', P5)(x); x.strokeStyle = '#39484a99'; x.lineWidth = 0.8; x.beginPath(); x.moveTo(12, 5); x.lineTo(14.5, 7.5); x.lineTo(11.5, 8); x.closePath(); x.stroke(); });
    pats.cemOk = tile('#59b898', dots('#0b3a2ecc', P5));
  }

  /* ------------------------------------------------------------ primitives */
  function T(text, x, y, o = {}) {
    g.save(); g.globalAlpha *= o.al ?? 1; g.font = o.f || F(500, 15); g.fillStyle = o.c || C.ink;
    g.textAlign = o.a || 'left'; g.textBaseline = o.b || 'alphabetic'; g.letterSpacing = (o.ls || 0) + 'px';
    g.fillText(text, x, y); g.restore();
  }
  const line = (x0, y0, x1, y1) => { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
  /** Leader line that draws itself from a point on the drawing to its label. */
  function callout(k, x0, y0, x1, y1, text, o = {}) {
    if (k <= 0) return;
    const a = out(seg(k, 0, 0.55)), col = o.c || C.ink;
    g.save(); g.strokeStyle = col; g.fillStyle = col; g.lineWidth = 1.2; g.globalAlpha *= 0.95;
    const ex = x1 - (o.a === 'right' ? -1 : 1) * 10, mx = lerp(x0, ex, a), my = lerp(y0, y1, Math.min(1, a * 1.6));
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(lerp(x0, x0 + (ex - x0) * 0.25, Math.min(1, a * 4)), my); g.lineTo(mx, my); g.stroke();
    g.beginPath(); g.arc(x0, y0, 3.2, 0, 7); g.fill();
    g.restore();
    const ta = seg(k, 0.4, 1);
    if (ta > 0) {
      T(text, x1, y1 + 1, { f: F(600, o.s || 15.5), c: col, b: 'middle', a: o.a, al: ta });
      if (o.sub) T(o.sub, x1, y1 + 20, { f: F(500, 12.5), c: C.dim, b: 'middle', a: o.a, al: ta });
    }
  }
  function tickMark(k, x, y, s = 10, col = C.green, w = 3) {
    if (k <= 0) return; k = out(k);
    g.save(); g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(x - s, y); const a = Math.min(1, k * 2.5), b = clamp((k - 0.4) / 0.6);
    g.lineTo(x - s + s * 0.7 * a, y + s * 0.7 * a); if (b > 0) g.lineTo(x - s * 0.3 + s * 1.3 * b, y + s * 0.7 - s * 1.5 * b); g.stroke(); g.restore();
  }
  function stamp(k, x, y, text, col = C.green) {
    if (k <= 0) return; const a = out(k);
    g.save(); g.translate(x, y); g.rotate(-0.06); const sc = 1.3 - 0.3 * a; g.scale(sc, sc); g.globalAlpha *= a;
    g.font = F(700, 16); g.letterSpacing = '2.4px'; const w = g.measureText(text).width + 34;
    g.fillStyle = '#06181ef0'; g.strokeStyle = col; g.lineWidth = 2.2; g.beginPath(); g.roundRect(-w / 2, -21, w, 42, 8); g.fill(); g.stroke();
    g.lineWidth = 1; g.globalAlpha *= 0.6; g.beginPath(); g.roundRect(-w / 2 + 4, -17, w - 8, 34, 5); g.stroke(); g.globalAlpha /= 0.6;
    g.fillStyle = col; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 1.2, 1); g.restore();
  }
  function gauge(x, y, r, v, label, val, col = C.teal, al = 1) {
    if (al <= 0) return;
    g.save(); g.globalAlpha *= al; g.fillStyle = '#06181ef2'; g.strokeStyle = '#ffffff66'; g.lineWidth = 1.6;
    g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.stroke();
    const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25;
    g.strokeStyle = '#ffffff30'; g.lineWidth = 4; g.beginPath(); g.arc(x, y, r - 9, a0, a1); g.stroke();
    g.strokeStyle = col; g.beginPath(); g.arc(x, y, r - 9, a0, lerp(a0, a1, clamp(v))); g.stroke();
    g.strokeStyle = '#ffffff70'; g.lineWidth = 1;
    for (let i = 0; i <= 10; i++) { const a = lerp(a0, a1, i / 10); line(x + Math.cos(a) * (r - 4), y + Math.sin(a) * (r - 4), x + Math.cos(a) * (r - (i % 5 ? 8 : 13)), y + Math.sin(a) * (r - (i % 5 ? 8 : 13))); }
    const an = lerp(a0, a1, clamp(v)); g.strokeStyle = C.orange; g.lineWidth = 2.4; g.lineCap = 'round'; line(x - Math.cos(an) * 6, y - Math.sin(an) * 6, x + Math.cos(an) * (r - 14), y + Math.sin(an) * (r - 14));
    g.fillStyle = C.ink; g.beginPath(); g.arc(x, y, 3.4, 0, 7); g.fill();
    g.restore();
    T(val, x, y + r * 0.56, { f: F(700, Math.max(11, r * 0.3)), a: 'center', b: 'middle', al });
    T(label, x, y + r + 17, { f: F(700, 10.5), c: C.dim, a: 'center', ls: 1.6, al });
  }
  function chev(x, y, dir, col, s = 4.5) {
    g.save(); g.translate(x, y); g.rotate({ d: 0, l: Math.PI / 2, u: Math.PI, r: -Math.PI / 2 }[dir]);
    g.strokeStyle = col; g.lineWidth = 1.8; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(-s, -s * 0.6); g.lineTo(0, s * 0.6); g.lineTo(s, -s * 0.6); g.stroke(); g.restore();
  }
  function arrow(x0, y0, x1, y1, col, w = 2, head = 8) {
    const a = Math.atan2(y1 - y0, x1 - x0);
    g.save(); g.strokeStyle = col; g.fillStyle = col; g.lineWidth = w; g.lineCap = 'round'; line(x0, y0, x1 - Math.cos(a) * head * 0.6, y1 - Math.sin(a) * head * 0.6);
    g.beginPath(); g.moveTo(x1, y1); g.lineTo(x1 - Math.cos(a - 0.45) * head, y1 - Math.sin(a - 0.45) * head); g.lineTo(x1 - Math.cos(a + 0.45) * head, y1 - Math.sin(a + 0.45) * head); g.closePath(); g.fill(); g.restore();
  }

  /* ----------------------------------------------------------------- sheet */
  function sheet(k, o) {
    meta = o;
    g.setTransform(dpr, 0, 0, dpr, -VIEW.x * dpr, -VIEW.y * dpr); g.globalAlpha = 1;
    const gr = g.createRadialGradient(520, 400, 80, 520, 400, 1150); gr.addColorStop(0, '#0a2a33'); gr.addColorStop(1, '#04141a');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    g.lineWidth = 1;
    for (let x = 0; x <= W; x += 24) { g.strokeStyle = x % 120 === 0 ? '#1a4a5599' : '#11343d70'; line(x + 0.5, 0, x + 0.5, H); }
    for (let y = 0; y <= H; y += 24) { g.strokeStyle = y % 120 === 0 ? '#1a4a5599' : '#11343d70'; line(0, y + 0.5, W, y + 0.5); }
    g.strokeStyle = '#ffffff2e'; g.lineWidth = 1; g.strokeRect(DV.x + 0.5, DV.y + 0.5, DV.w, DV.h);
    g.fillStyle = '#04141a55'; g.fillRect(DV.x + 1, DV.y + 1, DV.w - 1, DV.h - 1);
  }
  function viewLabel(text) {
    const y = DV.y + DV.h - 17;
    g.strokeStyle = '#ffffff2e'; g.lineWidth = 1; line(DV.x, DV.y + DV.h - 43.5, DV.x + DV.w, DV.y + DV.h - 43.5);
    T(text, DV.x + 18, y, { f: F(700, 12), c: C.teal, ls: 2.6 });
    T('ILLUSTRATIVE · NOT TO SCALE', DV.x + DV.w - 18, y, { f: F(600, 11), c: C.dim, a: 'right', ls: 2 });
  }
  const clipDV = (fn) => { g.save(); g.beginPath(); g.rect(DV.x + 1, DV.y + 1, DV.w - 1, DV.h - 45); g.clip(); fn(); g.restore(); };

  /* ------------------------------------------------------------- well parts */
  const FM = [
    { top: 0, name: 'Shallow clay', short: 'Clay', p: 'clay' }, { top: 520, name: 'Claystone', p: 'clayst' }, { top: 1180, name: 'Siltstone', p: 'silt' },
    { top: 1760, name: 'Shale cap rock', p: 'cap' }, { top: 2240, name: 'Depleted reservoir', p: 'sand' }, { top: 2300, name: 'Shale', p: 'shale' },
  ];
  const BOTTOM = 2390;
  const mapper = (a) => (d) => {
    for (let i = 1; i < a.length; i++) if (d <= a[i][0] || i === a.length - 1) return lerp(a[i - 1][1], a[i][1], (d - a[i - 1][0]) / (a[i][0] - a[i - 1][0]));
  };
  const lin = (d0, d1, y0, y1) => (d) => y0 + (d - d0) / (d1 - d0) * (y1 - y0);

  function rock(Y, x0, x1, d0, d1, al = 1, short) {
    g.save(); g.globalAlpha *= al;
    FM.forEach((f, i) => {
      const a = Math.max(d0, f.top), b = Math.min(d1, FM[i + 1]?.top ?? 1e9); if (b <= a) return;
      g.fillStyle = pats[f.p]; g.fillRect(x0, Y(a), x1 - x0, Y(b) - Y(a));
      if (a === f.top && a > d0) { g.strokeStyle = '#ffffff38'; g.lineWidth = 1; line(x0, Y(a), x1, Y(a)); }
      if (Y(b) - Y(a) > 20) T(((short && f.short) || f.name).toUpperCase(), x0 + 11, Y(a) + 17, { f: F(700, 10.5), c: '#ffffffc0', ls: 1.4 });
    });
    g.restore();
  }
  function fillBetween(Y, cx, r0, r1, d0, d1, style, al = 1) {
    if (d1 <= d0 || al <= 0) return;
    g.save(); g.globalAlpha *= al; g.fillStyle = style; const y = Y(d0), h = Y(d1) - y;
    if (r0 <= 0) g.fillRect(cx - r1, y, 2 * r1, h); else { g.fillRect(cx - r1, y, r1 - r0, h); g.fillRect(cx + r0, y, r1 - r0, h); }
    g.restore();
  }
  function walls(Y, cx, r, d0, d1, o = {}) {
    if (d1 <= d0) return;
    g.save(); g.globalAlpha *= o.al ?? 1; g.strokeStyle = o.c || C.steel; g.lineWidth = o.w || 3; g.lineCap = 'butt';
    for (const s of [-1, 1]) line(cx + s * r, Y(d0), cx + s * r, Y(d1));
    g.restore();
  }
  function shoe(Y, cx, r, d, s = 8) {
    g.save(); g.fillStyle = C.steel;
    for (const k of [-1, 1]) { g.beginPath(); g.moveTo(cx + k * r, Y(d) - s * 1.4); g.lineTo(cx + k * (r + s), Y(d)); g.lineTo(cx + k * r, Y(d)); g.closePath(); g.fill(); }
    g.restore();
  }
  function perfs(Y, cx, r, al = 1, len = 24, step = 6.5) {
    g.save(); g.globalAlpha *= al; g.strokeStyle = C.orange; g.lineWidth = 1.6;
    for (let d = 2262; d <= 2288; d += step) for (const s of [-1, 1]) line(cx + s * (r - 2), Y(d), cx + s * (r + len), Y(d));
    g.restore();
  }
  function ruler(Y, ticks, x) {
    g.save(); g.strokeStyle = '#ffffff66'; g.lineWidth = 1;
    for (const d of ticks) { const y = Math.round(Y(d)) + 0.5; line(x, y, x + 8, y); T(num(d), x - 6, y, { f: F(500, 11.5), c: C.dim, a: 'right', b: 'middle' }); }
    T('m', x - 6, Y(ticks[0]) - 18, { f: F(600, 11), c: C.dim, a: 'right', b: 'middle' });
    g.restore();
  }
  function plug(Y, cx, r, base, top, ok, bp = 1) {
    if (top < base) fillBetween(Y, cx, 0, r - 1.5, top, base, ok ? pats.cemOk : pats.cem);
    if (bp > 0) { g.save(); g.globalAlpha *= bp; g.fillStyle = C.orange; g.fillRect(cx - r + 1.5, Y(base) - 2, 2 * r - 3, 6); g.restore(); }
  }

  /* Surface equipment, drawn sitting on y = 150. */
  function tree(cx, al = 1) {
    if (al <= 0) return;
    g.save(); g.globalAlpha *= al; g.fillStyle = '#0c2f37'; g.strokeStyle = C.ink; g.lineWidth = 1.5;
    const box = (x, y, w, h) => { g.fillRect(x, y, w, h); g.strokeRect(x + 0.5, y + 0.5, w, h); };
    const valve = (x, y, s = 9, horiz) => { g.beginPath(); if (horiz) { g.moveTo(x - s, y - s * 0.7); g.lineTo(x + s, y + s * 0.7); g.lineTo(x + s, y - s * 0.7); g.lineTo(x - s, y + s * 0.7); } else { g.moveTo(x - s * 0.7, y - s); g.lineTo(x + s * 0.7, y + s); g.lineTo(x - s * 0.7, y + s); g.lineTo(x + s * 0.7, y - s); } g.closePath(); g.fill(); g.stroke(); };
    line(cx - 60, 144, cx - 104, 144); valve(cx - 84, 144, 7, true);
    box(cx - 60, 136, 120, 14); box(cx - 44, 122, 88, 14); box(cx - 8, 62, 16, 60);
    valve(cx, 108, 10); valve(cx, 84, 10);
    line(cx + 8, 96, cx + 78, 96); valve(cx + 46, 96, 8, true);
    box(cx - 12, 54, 24, 8);
    g.restore();
  }
  function stack(cx, al = 1) {
    if (al <= 0) return;
    g.save(); g.globalAlpha *= al; g.fillStyle = '#0c2f37'; g.strokeStyle = C.ink; g.lineWidth = 1.5;
    const box = (x, y, w, h, r = 3) => { g.beginPath(); g.roundRect(x + 0.5, y + 0.5, w, h, r); g.fill(); g.stroke(); };
    box(cx - 60, 136, 120, 14); box(cx - 20, 58, 40, 78, 2);
    box(cx - 66, 112, 132, 20); box(cx - 66, 88, 132, 20); box(cx - 50, 62, 100, 22, 11);
    g.strokeStyle = C.teal; line(cx - 86, 122, cx - 66, 122); line(cx + 66, 122, cx + 86, 122); line(cx - 86, 98, cx - 66, 98); line(cx + 66, 98, cx + 86, 98);
    g.restore();
  }

  /* The whole example well on a compressed depth axis. */
  const WW = { cx: 430, x0: 150, x1: 712, r13: 104, r95: 74, r7: 46, rt: 12, h13: 124, h95: 90, h7: 60 };
  const WY = mapper([[0, 150], [620, 300], [1790, 470], [2085, 560], [2235, 650], [2330, 716], [BOTTOM, 760]]);
  function wholeWell(o) {
    const { cx, x0, x1, r13, r95, r7, rt, h13, h95, h7 } = WW, Y = WY;
    const k13 = o.k13 ?? 1, k95 = o.k95 ?? 1, k7 = o.k7 ?? 1, c = o.cem ?? [1, 1, 1], cut = o.cut7 || 0;
    rock(Y, x0, x1, 0, BOTTOM, o.f ?? 1);
    g.strokeStyle = '#ffffff70'; g.lineWidth = 1.5; if ((o.f ?? 1) > 0.5) line(x0 - 20, 150.5, x1 + 20, 150.5);
    fillBetween(Y, cx, 0, h13, 0, 620 * k13, C.dark); if (k95 > 0) fillBetween(Y, cx, 0, h95, 620, lerp(620, 1790, k95), C.dark); if (k7 > 0) fillBetween(Y, cx, 0, h7, 1790, lerp(1790, 2350, k7), C.dark);
    if (o.fluid) fillBetween(Y, cx, 0, r7, cut, 2330, C.brine, o.fluid);
    if (o.fluid && cut) fillBetween(Y, cx, 0, r95, 0, cut, C.brine, o.fluid);
    fillBetween(Y, cx, r13, h13, 0, 620, pats.cem, c[0]);
    fillBetween(Y, cx, r95, h95, 620, 1790, pats.cem, c[1]); fillBetween(Y, cx, r95, r13, 100, 620, pats.cem, c[1]);
    fillBetween(Y, cx, r7, h7, 1790, 2330, pats.cem, c[2]); fillBetween(Y, cx, r7, r95, 1450, 1790, pats.cem, c[2]);
    walls(Y, cx, r13, 0, 620 * k13); if (k13 >= 1) shoe(Y, cx, r13, 620);
    walls(Y, cx, r95, 0, 1790 * k95); if (k95 >= 1) shoe(Y, cx, r95, 1790, 7);
    walls(Y, cx, r7, cut, Math.max(cut, 2330 * k7)); if (k7 >= 1) shoe(Y, cx, r7, 2330, 6);
    perfs(Y, cx, r7, o.perfs ?? 1, 26);
    for (const p of o.plugs || []) plug(Y, cx, p.r || r7, p.base, p.top, p.ok, p.bp ?? 1);
    if (o.tub > 0) {
      const bot = o.tub;
      walls(Y, cx, rt, 0, bot, { c: '#a9e6ff', w: 2 });
      if (bot > 60) {
        g.save(); g.fillStyle = '#0c2f37'; g.strokeStyle = C.ink; g.lineWidth = 1.2;
        for (const s of [-1, 1]) { const x = s > 0 ? cx + rt : cx - r7 + 2, w = r7 - rt - 2, y = Y(bot) - 6; g.fillRect(x, y, w, 12); g.strokeRect(x + 0.5, y + 0.5, w, 12); line(x, y, x + w, y + 12); line(x + w, y, x, y + 12); }
        g.restore();
      }
    }
  }
  const WTICKS = [0, 500, 1000, 1500, 2000, 2330];

  /* ----------------------------------------------------------------- scenes */
  const S = {
    // Sheet 1: the well draws itself.
    d1(k) {
      sheet(k, { no: 1, stages: [], reg: [0, 0, 0], kicker: 'THE WELL · EXAMPLE', title: ['A depleted well,', 'ready to abandon'], notes: [
        { t: 'Three casing strings, cemented in stages' }, { t: 'Completion: 3 1/2" tubing and a packer' }, { t: 'Shale cap rock above the depleted reservoir' }, { t: 'Six stages seal it for good', key: true }] });
      const { cx, r13, r95, r7, rt } = WW, Y = WY;
      clipDV(() => {
        wholeWell({ f: out(seg(k, 0, 0.14)), k13: io(seg(k, 0.08, 0.26)), k95: io(seg(k, 0.2, 0.42)), k7: io(seg(k, 0.36, 0.58)),
          cem: [seg(k, 0.26, 0.34), seg(k, 0.42, 0.5), seg(k, 0.58, 0.66)], tub: 2200 * io(seg(k, 0.52, 0.72)), perfs: seg(k, 0.66, 0.74) });
        tree(cx, out(seg(k, 0.6, 0.72)));
        ruler(Y, WTICKS, 136);
        const cs = [
          [0.30, cx + r13, Y(620), Y(620), '13 3/8" surface casing · 620 m'], [0.46, cx + r95, Y(1790), Y(1790), '9 5/8" casing · 1,790 m'],
          [0.52, cx + (r95 + WW.h95) / 2, Y(1300), Y(1300), 'Cement behind the casing'], [0.72, cx + rt, Y(900), Y(900), '3 1/2" tubing'],
          [0.76, cx + r7 - 8, Y(2200), Y(2200) - 6, 'Packer · 2,200 m'], [0.8, cx + r7 + 26, Y(2275), Y(2275) + 2, 'Perforations · 2,262–2,288 m'],
          [0.84, cx + r7, Y(2330), Y(2330) + 22, '7" production casing · 2,330 m'], [0.7, cx + 46, 96, 82, 'Christmas tree'],
        ];
        for (const [at, x0, y0, y1, text] of cs) callout(seg(k, at, at + 0.14), x0, y0, 752, y1, text);
      });
      viewLabel('SECTION A–A · THE WELL BEFORE ABANDONMENT');
    },

    // Sheet 2: general arrangement of the unit, with the 14 assemblies of the explorer's HWU model.
    unit(k, sec) {
      const names = ['Base and substructure', 'Well-control stack', 'Stationary slips', 'Hydraulic jack', 'Travelling slips', 'Pipe guide', 'Workbasket',
        'Tubing workstring', 'Pipe handling', 'Hydraulic power pack', 'Consoles', 'Flow-control manifold', 'Fluid tank', 'Access stairs'];
      const A = (i) => out(seg(k, 0.03 + i * 0.034, 0.1 + i * 0.034)), TAU = Math.PI * 2, t = k * sec;
      sheet(k, { no: 2, stages: [], kicker: 'THE UNIT · GENERAL ARRANGEMENT', title: ['The unit that', 'does the job'],
        parts: names.map((n, i) => [n, 0.03 + i * 0.034]),
        notes: [{ t: 'Jack and slips move the pipe one stroke at a time; one set of slips always holds it', at: 0.6, key: true }] });
      const cx = 400, DY = 716, STR = 96;
      // Jack cycle: travelling slips grip and the head rises; stationary slips hold while it comes back down.
      const u = seg(k, 0.62, 1), tot = u * 2, c = tot >= 2 ? 0 : tot % 1, up = tot >= 2 ? 0 : io(seg(c, 0.04, 0.5)), down = io(seg(c, 0.6, 0.96));
      const s = c < 0.55 ? up : 1 - down, lifted = (Math.min(2, Math.floor(tot)) + (c < 0.55 ? up : 1)) * STR * (u > 0 ? 1 : 0);
      const trav = u > 0 && tot < 2 && c > 0.02 && c < 0.57, stat = !trav || c > 0.5, yH = 372 - s * STR;
      const part = (i, fn) => { const a = A(i); if (a <= 0) return; g.save(); g.globalAlpha = a; g.translate(0, (1 - a) * 10); g.fillStyle = '#0c2f37'; g.strokeStyle = C.ink; g.lineWidth = 1.5; g.lineJoin = 'round'; fn(); g.restore(); };
      const box = (x, y, w, h, r = 0) => { g.beginPath(); if (r) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); g.fill(); g.stroke(); };
      const valve = (x, y, sz = 6, horiz) => { g.beginPath(); if (horiz) { g.moveTo(x - sz, y - sz * 0.7); g.lineTo(x + sz, y + sz * 0.7); g.lineTo(x + sz, y - sz * 0.7); g.lineTo(x - sz, y + sz * 0.7); } else { g.moveTo(x - sz * 0.7, y - sz); g.lineTo(x + sz * 0.7, y + sz); g.lineTo(x - sz * 0.7, y + sz); g.lineTo(x + sz * 0.7, y - sz); } g.closePath(); g.fill(); g.stroke(); };
      const slips = (y, closed) => {
        g.fillStyle = closed ? C.orange : '#0c2f37'; box(cx - 44, y, 88, 22, 3);
        g.fillStyle = closed ? '#06181e' : C.ink; const o = closed ? 7 : 15;
        for (const d of [-1, 1]) { g.beginPath(); g.moveTo(cx + d * o, y + 3); g.lineTo(cx + d * (o + 17), y + 3); g.lineTo(cx + d * o, y + 19); g.closePath(); g.fill(); }
      };
      const balloon = (i, bx, by, tx, ty) => {
        const a = A(i); if (a <= 0) return; const d = Math.hypot(tx - bx, ty - by), ux = (tx - bx) / d, uy = (ty - by) / d;
        g.save(); g.globalAlpha = a; g.strokeStyle = C.orange; g.fillStyle = C.orange; g.lineWidth = 1.1;
        line(bx + ux * 12, by + uy * 12, lerp(bx + ux * 12, tx, a), lerp(by + uy * 12, ty, a)); if (a >= 1) { g.beginPath(); g.arc(tx, ty, 2.6, 0, TAU); g.fill(); }
        g.fillStyle = '#06181e'; g.lineWidth = 1.5; g.beginPath(); g.arc(bx, by, 12, 0, TAU); g.fill(); g.stroke(); g.restore();
        T(String(i + 1), bx, by + 0.5, { f: F(700, 12.5), c: C.orange, a: 'center', b: 'middle', al: a });
      };
      clipDV(() => {
        // Deck, well centre line and the conductor below it.
        g.strokeStyle = '#ffffff40'; g.lineWidth = 1; for (let x = 66; x < 996; x += 13) line(x, DY + 2, x - 8, DY + 10);
        g.strokeStyle = C.ink; g.lineWidth = 1.6; line(56, DY + 0.5, 1000, DY + 0.5);
        g.strokeStyle = C.steel; g.lineWidth = 2.5; for (const d of [-1, 1]) line(cx + d * 20, DY + 1, cx + d * 20, 772);
        g.fillStyle = C.brine; g.globalAlpha = 0.14; g.fillRect(cx - 19, DY + 1, 38, 56); g.globalAlpha = 1;
        T('DECK', 580, DY + 25, { f: F(700, 10), c: C.dim, ls: 1.6 }); T('WELL', cx + 30, 760, { f: F(700, 10), c: C.dim, ls: 1.6 });

        part(13, () => {        // access stairs: two flights and the landing to the workbasket
          g.lineWidth = 1.3; for (const x of [62, 204]) line(x, DY, x, 362);
          const flight = (xa, ya, xb, yb) => { g.lineWidth = 2.2; line(xa, ya, xb, yb); g.lineWidth = 1.1; line(xa, ya - 30, xb, yb - 30); for (let i = 0; i <= 9; i++) { const x = lerp(xa, xb, i / 9), y = lerp(ya, yb, i / 9); if (i % 3 === 0) line(x, y, x, y - 30); if (i && i < 9) line(x - 6, y, x + 6, y); } };
          flight(70, DY, 196, 554); flight(196, 554, 70, 392);
          g.lineWidth = 2.2; line(176, 554, 204, 554); line(62, 392, 210, 392); g.lineWidth = 1.1; line(62, 362, 204, 362); line(62, 377, 204, 377);
        });
        part(0, () => {         // base and support substructure
          for (const d of [-1, 1]) {
            const xa = cx + d * 100, xb = cx + d * 145; g.lineWidth = 1.1;
            for (const y of [548, 632]) { line(xa, y, xb, y + 84); line(xb, y, xa, y + 84); } line(xa, 632, xb, 632);
            g.lineWidth = 1.5; for (const r of [150, 95]) box(cx + d * r - 5, 548, 10, DY - 548);
          }
          box(cx - 162, 536, 324, 12); box(cx - 170, 708, 80, 8); box(cx + 90, 708, 80, 8);
        });
        part(11, () => { g.strokeStyle = C.brine; g.lineWidth = 2; line(cx + 17, 699, 778, 699); line(864, 694, 886, 694); });   // lines from the stack to the manifold and tank
        part(1, () => {         // well-control stack
          box(cx - 34, 706, 68, 10); box(cx - 17, 692, 34, 14); box(cx - 24, 688, 48, 4); box(cx - 24, 654, 48, 6); box(cx - 24, 622, 48, 4);
          for (const y of [660, 626]) { for (const d of [-1, 1]) { box(d > 0 ? cx + 40 : cx - 78, y + 7, 38, 14, 2); line(cx + d * 78, y + 3, cx + d * 78, y + 25); } box(cx - 40, y, 80, 28, 3); }
          box(cx - 36, 590, 72, 32, 12); box(cx - 15, 548, 30, 42); valve(cx + 64, 699, 6, true);
        });
        part(9, () => {         // hydraulic power pack and its hoses to the jack
          g.strokeStyle = C.teal; g.lineWidth = 1.6; for (const dy of [0, 8]) { g.beginPath(); g.moveTo(646, 668 + dy); g.bezierCurveTo(596, 668 + dy, 620, 498 + dy, cx + 83, 498 + dy); g.stroke(); }
          g.strokeStyle = C.ink; g.lineWidth = 1.5; box(640, 706, 114, 10); box(646, 652, 60, 54, 4); g.lineWidth = 1; for (let y = 662; y < 700; y += 7) line(654, y, 698, y);
          g.lineWidth = 1.5; box(710, 668, 14, 38); g.beginPath(); g.arc(734, 686, 15, 0, TAU); g.fill(); g.stroke(); g.beginPath(); g.arc(734, 686, 5, 0, TAU); g.stroke();
        });
        part(11, () => {        // surface flow-control manifold
          box(772, 706, 94, 10); box(778, 679, 82, 7, 3); for (const x of [792, 819, 846]) { line(x, 686, x, 706); valve(x, 696, 5.5); }
          line(819, 679, 819, 668); g.beginPath(); g.arc(819, 660, 8, 0, TAU); g.fill(); g.stroke(); line(819, 660, 824, 655);
        });
        part(12, () => {        // surface fluid tank
          box(880, 706, 112, 10); box(886, 634, 100, 72, 6); g.fillStyle = C.brine; g.globalAlpha *= 0.3; g.fillRect(888, 662, 96, 42); g.globalAlpha /= 0.3;
          g.lineWidth = 1; line(888, 662, 984, 662); for (let y = 644; y < 704; y += 9) line(894, y, 904, y); line(894, 640, 894, 704); line(904, 640, 904, 704);
        });
        part(3, () => {         // hydraulic jack: rods, then barrels
          for (const d of [-1, 1]) { g.fillStyle = '#a9c0c6'; box(cx + d * 72 - 4, yH, 8, 380 - yH); g.fillStyle = '#0c2f37'; box(cx + d * 72 - 11, 380, 22, 156, 3); box(cx + d * 72 - 13, 374, 26, 8, 2); g.lineWidth = 1; line(cx + d * 72 - 11, 500, cx + d * 72 + 11, 500); g.lineWidth = 1.5; }
        });
        part(5, () => { g.strokeStyle = '#ffffffa0'; g.lineWidth = 1.2; for (const d of [-1, 1]) { line(cx + d * 15, 514, cx + d * 15, 440); line(cx + d * 10.5, 440, cx + d * 10.5, yH); } box(cx - 18, 436, 36, 6, 2); });   // pipe guide
        part(6, () => {         // workbasket and the crew member in it
          for (const d of [-1, 1]) {
            const xo = cx + d * 190, xi = cx + d * 83; box(Math.min(xo, xi), 384, 107, 8);
            g.lineWidth = 1.2; line(xo - d * 3, 392, xi, 470);
            for (const o of [2, 37, 72]) line(xo - d * o, 384, xo - d * o, 326);
            line(xo - d * 2, 326, xo - d * 90, 326); line(xo - d * 2, 355, xo - d * 90, 355); g.lineWidth = 1.5;
          }
          g.save(); g.translate(262, 384); g.fillStyle = '#12414c'; g.lineWidth = 1.3;
          g.beginPath(); g.roundRect(-8, -34, 7, 34, 2); g.roundRect(1, -34, 7, 34, 2); g.fill(); g.stroke(); g.beginPath(); g.roundRect(-9, -70, 18, 38, 6); g.fill(); g.stroke();
          g.beginPath(); g.arc(0, -79, 7.5, 0, TAU); g.fill(); g.stroke(); g.fillStyle = C.orange; g.beginPath(); g.arc(0, -80.5, 8.5, Math.PI, TAU); g.fill(); g.fillRect(-10.5, -81.5, 21, 2.4); g.restore();
        });
        part(10, () => { box(538, 358, 42, 26, 2); g.beginPath(); g.moveTo(538, 358); g.lineTo(580, 348); g.lineTo(580, 358); g.closePath(); g.fill(); g.stroke(); g.lineWidth = 1.6; for (const x of [548, 558, 568]) line(x, 355 - (x - 538) * 0.24, x - 2, 343 - (x - 538) * 0.24); });   // consoles
        part(8, () => {         // pipe handling: gin pole with a joint on the line
          g.lineWidth = 1.3; line(594, 404, 594, 90); line(603, 404, 603, 90); g.lineWidth = 0.9; for (let y = 396; y > 100; y -= 18) { line(594, y, 603, y - 9); line(603, y - 9, 594, y - 18); }
          g.lineWidth = 1.5; box(532, 86, 76, 6); line(603, 120, 560, 92); g.beginPath(); g.arc(540, 97, 5, 0, TAU); g.fill(); g.stroke();
          g.lineWidth = 1; line(540, 102, 540, 150); g.lineWidth = 1.5; box(533, 148, 14, 8, 2); g.strokeStyle = '#a9e6ff'; g.fillStyle = '#0d3540'; box(536, 156, 8, 150);
        });
        part(2, () => slips(514, stat));
        part(4, () => { box(cx - 96, yH - 10, 192, 10, 2); slips(yH - 32, trav); });
        part(7, () => {         // tubing workstring, with couplings that rise as it is pulled
          g.fillStyle = '#0d3540'; g.strokeStyle = '#a9e6ff'; g.lineWidth = 2; g.fillRect(cx - 6, 132, 12, 640); line(cx - 6, 132, cx - 6, 772); line(cx + 6, 132, cx + 6, 772);
          for (let y = 748 - lifted; y < 772; y += 150) if (y > 140) box(cx - 9, y - 6, 18, 12, 2);
          g.beginPath(); g.ellipse(cx, 132, 6, 2.6, 0, 0, TAU); g.fill(); g.stroke();
        });
        g.strokeStyle = '#2ad3ab99'; g.lineWidth = 1; g.setLineDash([16, 5, 3, 5]); line(cx + 0.5, 62, cx + 0.5, 122); g.setLineDash([]);

        balloon(13, 105, 318, 105, 361); balloon(6, 168, 286, 226, 327); balloon(0, 224, 690, 244, 690); balloon(1, 224, 641, cx - 78, 641);
        balloon(5, 224, 470, cx - 15, 470); balloon(4, 300, 232, cx - 42, yH - 22); balloon(7, 456, 152, cx + 7, 190); balloon(8, 664, 150, 604, 180);
        balloon(10, 664, 330, 581, 362); balloon(3, 606, 458, cx + 84, 458); balloon(2, 606, 525, cx + 45, 525); balloon(9, 676, 610, 676, 651);
        balloon(11, 819, 618, 819, 651); balloon(12, 936, 592, 936, 633);

        // Stroke dimension and the cycle read-out.
        const da = seg(k, 0.58, 0.64);
        if (da > 0) {
          g.save(); g.globalAlpha = da; g.strokeStyle = C.mint; g.fillStyle = C.mint; g.lineWidth = 1;
          line(cx + 98, 372.5, cx + 124, 372.5); line(cx + 98, 372.5 - STR, cx + 124, 372.5 - STR); arrow(cx + 116, 330, cx + 116, 372 - STR + 1, C.mint, 1.2, 7); arrow(cx + 116, 320, cx + 116, 371, C.mint, 1.2, 7);
          g.save(); g.translate(cx + 106, 324); g.rotate(-Math.PI / 2); T('STROKE', 0, 0, { f: F(700, 10), c: C.mint, ls: 1.6, a: 'center', b: 'middle' }); g.restore();
          const x = 716, y = 420, w = 262, h = 122;
          g.fillStyle = '#06181eee'; g.strokeStyle = '#ffffff55'; g.fillRect(x, y, w, h); g.strokeRect(x + 0.5, y + 0.5, w, h); line(x, y + 30.5, x + w, y + 30.5);
          g.restore();
          T('JACK CYCLE · PULLING', x + 12, y + 20, { f: F(700, 11), c: C.teal, ls: 2, al: da });
          [['Travelling slips', trav], ['Stationary slips', stat]].forEach(([n, on], i) => {
            const yy = y + 55 + i * 28; T(n, x + 12, yy, { f: F(600, 15), al: da });
            g.save(); g.globalAlpha = da; g.fillStyle = on ? C.orange : '#06181e'; g.strokeStyle = on ? C.orange : C.faint; g.lineWidth = 1.2; g.beginPath(); g.roundRect(x + w - 82, yy - 16, 70, 22, 11); g.fill(); g.stroke(); g.restore();
            T(on ? 'GRIP' : 'OPEN', x + w - 47, yy - 4.5, { f: F(700, 10.5), c: on ? '#06181e' : C.dim, a: 'center', b: 'middle', ls: 1.4, al: da });
          });
          T('Pipe pulled', x + 12, y + 111, { f: F(600, 15), al: da }); T(`${(lifted / STR).toFixed(1)} strokes`, x + w - 12, y + 111, { f: F(700, 15), c: C.mint, a: 'right', al: da });
          if (trav && up > 0 && up < 1) for (let i = 0; i < 3; i++) chev(cx, 250 - ((t * 80 + i * 16) % 48) - 60, 'u', C.mint, 5);
        }
      });
      viewLabel('ELEVATION · HYDRAULIC WORKOVER UNIT ON THE WELL');
    },

    // Sheet 3: reverse circulation kill, then the completion is pulled.
    d2(k, sec) {
      sheet(k, { no: 3, stages: [1], reg: [0, 0, 0], kicker: 'STAGE 1 OF 6', title: ['Kill and pull'], notes: [
        { t: 'Kill the well: reverse circulate kill brine through the opened sliding sleeve', at: 0.04 }, { t: 'Flow check: the well is dead', at: 0.56 },
        { t: 'Two tested barriers, then the tree comes off and the stack goes on', at: 0.66 }, { t: 'The jack recovers the completion', at: 0.8, key: true }] });
      const { cx, r7, rt } = WW, Y = WY, t = k * sec;
      const p = seg(k, 0.08, 0.56), La = Y(2180) - Y(0), dist = p * 2 * La, pumping = k > 0.08 && k < 0.58;
      const tub = k < 0.78 ? 2200 : lerp(2200, 0, io(seg(k, 0.78, 0.98)));
      clipDV(() => {
        wholeWell({ tub, fluid: 0.1 + 0.16 * seg(k, 0.56, 0.62) });
        // Fluids: brine goes down the annulus and comes up the tubing; hydrocarbons leave ahead of it.
        const yA = Math.min(Y(2180), Y(0) + dist), dA = (d) => d, inv = (y) => { for (let d = 0; d <= 2200; d += 5) if (Y(d) >= y) return d; return 2200; };
        if (k < 0.78) {
          fillBetween(Y, cx, rt, r7, 0, inv(yA), C.brine, 0.55);
          const yT = dist > La ? Y(2180) - (dist - La) : Y(2180);
          fillBetween(Y, cx, 0, rt - 1, 0, inv(yT), C.orange, 0.6 * (1 - seg(k, 0.56, 0.62)));
          if (dist > La) fillBetween(Y, cx, 0, rt - 1, inv(yT), 2180, C.brine, 0.7);
          void dA;
          if (pumping) {
            const off = (t * 110) % 30;
            for (let y = Y(0) + off; y < yA - 4; y += 30) for (const s of [-1, 1]) chev(cx + s * (rt + r7) / 2, y, 'd', '#dff6ff');
            for (let y = Y(2180) - off; y > Y(0) + 4; y -= 30) chev(cx, y, 'u', '#fff3dc', 3.6);
            // Sliding sleeve ports.
            if (dist > La * 0.96) for (const s of [-1, 1]) arrow(cx + s * (r7 - 6), Y(2180), cx + s * (rt + 1), Y(2180), '#dff6ff', 1.6, 6);
          }
        }
        const sw = io(seg(k, 0.66, 0.76));
        tree(cx, 1 - sw); stack(cx, sw);
        ruler(Y, WTICKS, 136);
        // Surface lines.
        if (k < 0.7) {
          g.globalAlpha = 1 - seg(k, 0.62, 0.7);
          arrow(cx - 190, 144, cx - 108, 144, C.brine, 2.2); T('KILL BRINE IN', cx - 110, 104, { f: F(700, 10.5), c: C.brine, a: 'right', ls: 1.5 }); T('1.12 sg, down the annulus', cx - 110, 121, { f: F(500, 12), c: C.dim, a: 'right' });
          arrow(cx + 80, 96, cx + 150, 96, C.orange, 2.2); T('OIL AND GAS OUT', cx + 240, 92, { f: F(700, 10.5), c: C.orange, ls: 1.5 }); T('by the tubing, to the choke', cx + 240, 109, { f: F(500, 12), c: C.dim });
          g.globalAlpha = 1;
        }
        const bar = Math.max(0, 62 * (1 - io(seg(k, 0.12, 0.54))));
        gauge(cx + 190, 100, 34, bar / 80, 'TUBING PRESSURE', num(bar) + ' bar', C.orange, 1 - seg(k, 0.7, 0.76));
        g.globalAlpha = 1 - seg(k, 0.72, 0.78);
        callout(seg(k, 0.1, 0.22), cx + rt + 2, Y(2180), 752, Y(2180) - 34, 'Sliding sleeve, opened', { sub: 'the path between annulus and tubing' });
        callout(seg(k, 0.16, 0.28), cx + r7 - 8, Y(2200), 752, Y(2200) + 18, 'Packer · 2,200 m');
        g.globalAlpha = 1;
        if (k > 0.56 && k < 0.8) { const a = seg(k, 0.56, 0.62) * (1 - seg(k, 0.74, 0.8)); g.globalAlpha = a; T('Well dead · flow check static', 772, 318, { f: F(700, 17), c: C.green }); tickMark(seg(k, 0.57, 0.64), 756, 308, 9); g.globalAlpha = 1; }
        callout(seg(k, 0.7, 0.8), cx + 66, 110, 752, 96, 'Well-control stack, tested', { c: C.mint });
        if (k > 0.78) {
          const a = seg(k, 0.78, 0.84); g.globalAlpha = a;
          if (tub > 40) for (let y = Y(tub) - 14 - ((t * 90) % 34); y > Y(0) + 8; y -= 34) chev(cx, y, 'u', C.mint, 4);
          T(`Tubing end ${num(tub)} m`, 752, Y(1000), { f: F(700, 19), c: C.ink }); T('one stroke at a time, hole kept full', 752, Y(1000) + 22, { f: F(500, 13), c: C.dim });
          g.globalAlpha = 1;
        }
      });
      viewLabel(k < 0.77 ? 'SECTION A–A · REVERSE CIRCULATION KILL' : 'SECTION A–A · PULLING THE COMPLETION');
    },

    // Sheet 3: cement bond log.
    d3(k) {
      sheet(k, { no: 4, stages: [2], reg: [0, 0, 0], kicker: 'STAGE 2 OF 6', title: ['Log'], notes: [
        { t: 'Run a cement bond log inside the casing' }, { t: 'Find good cement opposite sealing rock' }, { t: 'Mark where the casing has no cement behind it', key: true }] });
      const { cx, r7 } = WW, Y = WY;
      const dT = lerp(300, 2250, io(seg(k, 0.06, 0.7)));
      clipDV(() => {
        wholeWell({ fluid: 0.2 });
        stack(cx);
        ruler(Y, WTICKS, 136);
        // Wireline and tool.
        g.strokeStyle = '#ffe2b0'; g.lineWidth = 1.2; line(cx, 58, cx, Y(dT) - 18);
        g.fillStyle = C.orange; g.strokeStyle = '#06181e'; g.lineWidth = 1; g.beginPath(); g.roundRect(cx - 6, Y(dT) - 18, 12, 36, 4); g.fill(); g.stroke();
        g.strokeStyle = C.orange; g.lineWidth = 1.4; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(cx + s * 6, Y(dT) - 12); g.quadraticCurveTo(cx + s * (r7 - 4), Y(dT), cx + s * 6, Y(dT) + 12); g.stroke(); }
        // Signal rings into the casing wall.
        g.strokeStyle = '#ffe2b0'; for (let i = 0; i < 2; i++) { const rr = ((k * 60 + i * 0.5) % 1) * (r7 + 20); g.globalAlpha = 0.6 * (1 - rr / (r7 + 20)); g.beginPath(); g.ellipse(cx, Y(dT), rr, rr * 0.3, 0, 0, 7); g.stroke(); } g.globalAlpha = 1;
        // Log track.
        const tx = 590, tw = 116, y0 = Y(300), y1 = Y(2250);
        g.fillStyle = '#06181eee'; g.fillRect(tx, y0 - 30, tw, y1 - y0 + 36); g.strokeStyle = '#ffffff55'; g.lineWidth = 1; g.strokeRect(tx + 0.5, y0 - 30.5, tw, y1 - y0 + 36);
        T('BOND LOG', tx + tw / 2, y0 - 14, { f: F(700, 10.5), c: C.teal, a: 'center', ls: 2 });
        g.strokeStyle = '#ffffff1c'; for (let i = 1; i < 4; i++) line(tx + tw * i / 4, y0 - 4, tx + tw * i / 4, y1);
        T('bonded', tx + 5, y1 + 2, { f: F(500, 9.5), c: C.dim, b: 'bottom' }); T('free pipe', tx + tw - 5, y1 + 2, { f: F(500, 9.5), c: C.dim, a: 'right', b: 'bottom' });
        const amp = (d) => (d < 1450 ? 0.84 : d < 1800 ? lerp(0.84, 0.17, io((d - 1450) / 350)) : d < 2240 ? 0.15 : 0.3) + 0.045 * Math.sin(d / 9) + 0.03 * Math.sin(d / 3.7 + 1);
        g.strokeStyle = C.mint; g.lineWidth = 1.6; g.beginPath();
        for (let d = 300; d <= dT; d += 6) { const x = tx + 8 + clamp(amp(d)) * (tw - 16); d === 300 ? g.moveTo(x, Y(d)) : g.lineTo(x, Y(d)); } g.stroke();
        g.strokeStyle = C.orange; g.lineWidth = 1; g.setLineDash([3, 3]); if (dT < 2250) line(tx, Y(dT), tx + tw, Y(dT)); g.setLineDash([]);
        // Findings.
        const bracket = (a, b, col, kk) => { if (kk <= 0) return; g.save(); g.globalAlpha = kk; g.strokeStyle = col; g.lineWidth = 2.4; const x = tx + tw + 10; g.beginPath(); g.moveTo(x, Y(a)); g.lineTo(x + 8, Y(a)); g.lineTo(x + 8, Y(b)); g.lineTo(x, Y(b)); g.stroke(); g.fillStyle = col; g.globalAlpha = kk * 0.16; g.fillRect(tx, Y(a), tw, Y(b) - Y(a)); g.restore(); };
        const k1 = seg(dT, 1450, 1560), k2 = seg(dT, 2240, 2250) * seg(k, 0.7, 0.78);
        bracket(300, 1450, C.orange, k1); bracket(1800, 2240, C.green, k2);
        if (k1 > 0) { T('No cement behind the 7" casing', 742, Y(900) - 8, { f: F(700, 16), c: C.orange, al: k1 }); T('above 1,450 m: it cannot be part of a barrier', 742, Y(900) + 13, { f: F(500, 12.5), c: C.dim, al: k1 }); }
        if (k2 > 0) { T('Good cement at the cap rock', 742, Y(2020) - 8, { f: F(700, 16), c: C.green, al: k2 }); T('1,800–2,240 m: where the deep plugs go', 742, Y(2020) + 13, { f: F(500, 12.5), c: C.dim, al: k2 }); }
        // Where the plugs will go.
        const k3 = seg(k, 0.8, 0.9);
        if (k3 > 0) { g.save(); g.globalAlpha = k3; g.strokeStyle = C.green; g.lineWidth = 1.6; g.setLineDash([5, 4]); for (const [a, b] of [[2085, 2235], [1800, 1950]]) g.strokeRect(cx - r7 + 4, Y(a), 2 * r7 - 8, Y(b) - Y(a)); g.restore(); }
      });
      viewLabel('SECTION A–A · CEMENT BOND LOG IN THE 7" CASING');
    },

    // Sheet 4: the first deep plug, from base to tested barrier.
    d4(k, sec) {
      sheet(k, { no: 5, stages: [3], reg: [seg(k, 0.9, 0.96), 0, 0], kicker: 'STAGE 3 OF 6', title: ['Deep plugs'], notes: [
        { t: 'Set a base: a permanent bridge plug', at: 0.1 }, { t: 'Place cement on top of it', at: 0.24 }, { t: 'Wait, then tag it with weight', at: 0.5 }, { t: 'Pressure test and record', at: 0.76, key: true }] });
      const cx = 400, x0 = 112, x1 = 690, r7 = 74, rh = 102, rs = 16, Y = lin(2040, 2330, 84, 756), t = k * sec;
      const top = lerp(2235, 2085, io(seg(k, 0.22, 0.45)));
      const dS = k < 0.14 ? lerp(2040, 2233, out(seg(k, 0, 0.14))) : k < 0.45 ? 2232 : k < 0.56 ? lerp(2232, 2052, io(seg(k, 0.45, 0.56))) : k < 0.7 ? lerp(2052, 2086, io(seg(k, 0.62, 0.7))) : k < 0.76 ? 2086 : lerp(2086, 2062, io(seg(k, 0.76, 0.82)));
      const set = io(seg(k, 0.14, 0.2)), tested = k >= 0.9;
      clipDV(() => {
        rock(Y, x0, x1, 2040, 2335);
        fillBetween(Y, cx, 0, rh, 2030, 2336, C.dark);
        fillBetween(Y, cx, 0, r7, 2030, 2336, C.brine, 0.13);
        fillBetween(Y, cx, r7, rh, 2030, 2330, pats.cem);
        perfs(Y, cx, r7, 1, 34, 3.4);
        // Cement plug and its base.
        if (k > 0.22) fillBetween(Y, cx, 0, r7 - 1.5, top, 2235, tested ? pats.cemOk : pats.cem, 1);
        if (k > 0.5 && !tested) fillBetween(Y, cx, 0, r7 - 1.5, top, 2235, '#39484a', 0.22 * seg(k, 0.5, 0.62));
        const bpR = lerp(56, r7 - 1.5, set), bpY = k < 0.14 ? Y(dS) + 2 : Y(2235);
        g.fillStyle = C.orange; g.strokeStyle = '#06181e'; g.lineWidth = 1.2; g.beginPath(); g.roundRect(cx - bpR, bpY, 2 * bpR, 18, 3); g.fill(); g.stroke();
        g.strokeStyle = '#06181e'; g.lineWidth = 1.4; for (let i = -3; i <= 3; i++) line(cx + i * 15 - 4, bpY + 4, cx + i * 15 + 4, bpY + 14);
        if (set > 0) { g.fillStyle = C.steel; g.globalAlpha = set; for (const s of [-1, 1]) for (const dy of [4, 12]) { g.beginPath(); g.moveTo(cx + s * (r7 - 1), bpY + dy - 3); g.lineTo(cx + s * (r7 - 9), bpY + dy); g.lineTo(cx + s * (r7 - 1), bpY + dy + 3); g.fill(); } g.globalAlpha = 1; }
        walls(Y, cx, r7, 2030, 2330, { w: 4.5 });
        shoe(Y, cx, r7, 2330, 9);
        // Workstring.
        fillBetween(Y, cx, 0, rs, 2030, dS, '#0d3540'); walls(Y, cx, rs, 2030, dS, { c: '#a9e6ff', w: 2.4 });
        g.strokeStyle = '#a9e6ff'; g.lineWidth = 2.4; line(cx - rs, Y(dS), cx + rs, Y(dS));
        if (k > 0.22 && k < 0.45) { const off = (t * 130) % 28; for (let y = Y(2040) + off; y < Y(dS) - 5; y += 28) chev(cx, y, 'd', '#e8eeed', 4.2); for (const s of [-1, 1]) arrow(cx + s * 6, Y(dS) + 3, cx + s * 40, Y(dS) + 12, '#e8eeed', 1.5, 6); }
        ruler(Y, [2050, 2100, 2150, 2200, 2250, 2300], 98);
        // Tag.
        if (k > 0.66 && k < 0.8) { const a = seg(k, 0.66, 0.7) * (1 - seg(k, 0.77, 0.8)); g.globalAlpha = a; arrow(cx - 46, Y(dS) - 70, cx - 46, Y(dS) - 8, C.orange, 3, 11); g.globalAlpha = 1; }
        // Pressure test.
        const pt = seg(k, 0.78, 0.84);
        if (pt > 0) { g.globalAlpha = pt * (0.75 + 0.25 * Math.sin(t * 9)); for (const dx of [-56, -34, 34, 56]) arrow(cx + dx, Y(top) - 44, cx + dx, Y(top) - 6, C.brine, 2, 8); g.globalAlpha = 1; }
        callout(seg(k, 0.15, 0.25), cx + r7, Y(2235) + 9, 742, Y(2235) + 9, 'Permanent bridge plug · 2,235 m', { c: C.orange, sub: 'the base: it holds the cement in place' });
        callout(seg(k, 0.3, 0.42), cx + 46, Y(2170), 742, Y(2170), 'Cement plug · 2,085–2,235 m', { sub: 'inside the casing, opposite the cap rock' });
        callout(seg(k, 0.36, 0.48), cx + (r7 + rh) / 2, Y(2120), 742, Y(2120), 'Good cement behind the casing');
        callout(seg(k, 0.7, 0.78), cx + rs, Y(2086), 742, Y(2086) - 8, 'Top of cement tagged · 2,086 m', { c: C.mint, sub: '5 t set down on it: firm' });
        callout(seg(k, 0.02, 0.12), cx + r7 + 34, Y(2275), 742, Y(2275), 'Perforations', { c: C.orange });
        // Waiting on cement, then the test gauge.
        const wc = seg(k, 0.5, 0.54) * (1 - seg(k, 0.62, 0.66));
        if (wc > 0) { g.save(); g.globalAlpha = wc; const x = 870, y = 668; g.fillStyle = '#06181ef2'; g.strokeStyle = '#ffffff70'; g.lineWidth = 1.6; g.beginPath(); g.arc(x, y, 34, 0, 7); g.fill(); g.stroke(); g.strokeStyle = C.ink; g.lineWidth = 2.4; g.lineCap = 'round'; const a = -Math.PI / 2 + seg(k, 0.5, 0.64) * Math.PI * 4; line(x, y, x + Math.cos(a) * 24, y + Math.sin(a) * 24); line(x, y, x + Math.cos(a / 12 - 1) * 15, y + Math.sin(a / 12 - 1) * 15); T('WAITING ON CEMENT', x, y + 54, { f: F(700, 10.5), c: C.dim, a: 'center', ls: 1.6 }); g.restore(); }
        const gv = io(seg(k, 0.78, 0.84));
        gauge(870, 668, 38, gv * 0.72, 'PRESSURE TEST', gv >= 1 ? 'HELD' : 'testing', C.brine, seg(k, 0.76, 0.8));
        if (gv >= 1) tickMark(seg(k, 0.85, 0.9), 928, 662, 10);
        stamp(seg(k, 0.9, 0.97), 800, 118, 'BARRIER 1 · TAGGED AND TESTED');
      });
      viewLabel('DETAIL B · THE FIRST PERMANENT BARRIER');
    },

    // Sheet 5: what makes a permanent barrier, in plan view.
    d5(k, sec) {
      sheet(k, { no: 6, stages: [], done: 3, reg: [1, 1, 0], kicker: 'KEY POINT', title: ['What makes a', 'permanent barrier'], notes: [
        { t: 'Full cross-section: inside the casing and behind it', at: 0.1 }, { t: 'Opposite rock that seals naturally', at: 0.34 }, { t: 'Casing with poor cement behind it is cut and removed first', at: 0.62, key: true }] });
      const t = k * sec, cx = 330, cy = 396, TAU = Math.PI * 2;
      const ring = (r0, r1, style, al = 1) => { if (al <= 0) return; g.save(); g.globalAlpha *= al; g.fillStyle = style; g.beginPath(); g.arc(cx, cy, r1, 0, TAU); if (r0 > 0) { g.moveTo(cx + r0, cy); g.arc(cx, cy, r0, 0, TAU, true); } g.fill('evenodd'); g.restore(); };
      const circ = (r, col, w = 1.5, dashArr) => { g.save(); g.strokeStyle = col; g.lineWidth = w; if (dashArr) g.setLineDash(dashArr); g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.stroke(); g.restore(); };
      clipDV(() => {
        const A = 1 - seg(k, 0.54, 0.6), B = seg(k, 0.58, 0.64);
        // Centre lines.
        g.strokeStyle = '#ffffff40'; g.lineWidth = 1; g.setLineDash([14, 5, 3, 5]); line(cx - 285, cy, cx + 285, cy); line(cx, cy - 285, cx, cy + 285); g.setLineDash([]);
        if (A > 0) {
          g.save(); g.globalAlpha = A;
          ring(0, 262, pats.cap, out(seg(k, 0, 0.1))); circ(262, '#ffffff50', 1, [6, 5]);
          ring(0, 166, C.dark, seg(k, 0.04, 0.12));
          ring(116, 166, pats.cem, seg(k, 0.26, 0.36));
          ring(0, 104, pats.cem, seg(k, 0.12, 0.22));
          ring(104, 116, C.steel, seg(k, 0.06, 0.14)); circ(166, '#ffffff66', 1.2);
          if (k > 0.44) { ring(0, 104, pats.cemOk, seg(k, 0.44, 0.5)); ring(116, 166, pats.cemOk, seg(k, 0.44, 0.5)); circ(262, C.green, 2.2 * seg(k, 0.44, 0.5)); }
          callout(seg(k, 0.14, 0.26), cx + 40, cy - 46, 640, cy - 150, 'Cement inside the casing');
          callout(seg(k, 0.1, 0.2), cx + 110, cy + 4, 640, cy - 50, '7" casing', { c: C.steel });
          callout(seg(k, 0.28, 0.4), cx + 136, cy + 40, 640, cy + 50, 'Good cement behind it', { sub: 'no path up the outside of the casing' });
          callout(seg(k, 0.36, 0.48), cx + 190, cy + 110, 640, cy + 150, 'Rock that seals naturally', { sub: 'shale cap rock all the way round' });
          g.restore();
          if (k > 0.46) stamp(seg(k, 0.46, 0.53) * A, 790, 112, 'FULL CROSS-SECTION SEALED');
        }
        if (B > 0) {
          g.save(); g.globalAlpha = B;
          const rem = io(seg(k, 0.82, 0.9));               // the inner casing is removed
          ring(0, 262, pats.clay, 1); circ(262, '#ffffff50', 1, [6, 5]);
          ring(0, 190, C.dark, 1); ring(150, 190, pats.cem, 1); ring(138, 150, C.steel, 1); circ(190, '#ffffff66', 1.2);
          ring(0, lerp(84, 138, rem), rem >= 1 ? pats.cemOk : pats.cem, 1);
          ring(84, 94, C.steel, 1 - rem);
          if (rem < 1) {
            circ(116, C.red, 1.6 * (1 - rem), [5, 5]);
            g.globalAlpha = B * (1 - rem);
            for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + 0.3, pr = 116, s = 0.5 + 0.5 * Math.sin(t * 6 + i); g.fillStyle = C.red; g.beginPath(); g.arc(cx + Math.cos(a) * pr, cy + Math.sin(a) * pr, 2.5 + 3 * s, 0, 7); g.fill(); }
            g.globalAlpha = B;
          }
          callout(seg(k, 0.62, 0.72), cx + 30, cy - 40, 640, cy - 150, 'Cement inside the 7" casing');
          if (rem < 1) callout(seg(k, 0.66, 0.76) * (1 - rem), cx + 100, cy + 58, 640, cy - 20, 'No cement behind it', { c: C.red, sub: 'an open path past the plug' });
          callout(seg(k, 0.7, 0.8), cx + 144, cy + 70, 640, cy + 100, '9 5/8" casing, good cement behind it', { c: C.steel });
          if (rem > 0) callout(seg(k, 0.84, 0.94), cx + 110, cy - 4, 640, cy - 20, '7" casing cut and removed', { c: C.mint, sub: 'the plug now fills the full bore' });
          g.restore();
          if (k > 0.9) stamp(seg(k, 0.9, 0.97), 790, 112, 'FULL CROSS-SECTION SEALED');
        }
        T(k < 0.57 ? 'SECTION C–C · THROUGH THE DEEP PLUG, IN THE CAP ROCK' : 'SECTION D–D · AT THE SURFACE PLUG DEPTH', cx, cy + 296, { f: F(700, 11), c: C.dim, a: 'center', ls: 2 });
      });
      viewLabel('PLAN VIEW · LOOKING DOWN THE WELL');
    },

    // Sheet 6: cut the 7" casing and pull it.
    d6(k, sec) {
      sheet(k, { no: 7, stages: [4], reg: [1, 1, 0], kicker: 'STAGE 4 OF 6', title: ['Cut and pull'], notes: [
        { t: 'Cut the casing below the plug depth', at: 0.1 }, { t: 'Spear it at surface and pull it with the jack', at: 0.52 }, { t: 'Log the next casing before the plug is set', at: 0.84, key: true }] });
      const G = Z2, { cx, Y } = G, t = k * sec;
      const dC = k < 0.2 ? lerp(150, 362, out(seg(k, 0, 0.2))) : k < 0.46 ? 362 : lerp(362, 120, io(seg(k, 0.46, 0.58)));
      const kn = io(seg(k, 0.2, 0.28)) * (1 - io(seg(k, 0.42, 0.46))), cutK = seg(k, 0.27, 0.4);
      const low = lerp(380, 130, io(seg(k, 0.6, 0.94)));
      clipDV(() => {
        zoom2({ cut: cutK > 0.5 ? 1 : 0, c7top: k < 0.6 ? 380 : low, gap: cutK });
        // Cutter.
        if (k < 0.58) {
          fillBetween(Y, cx, 0, 15, 140, dC, '#0d3540'); walls(Y, cx, 15, 140, dC, { c: '#a9e6ff', w: 2.4 });
          const y = Y(dC); g.fillStyle = '#12414c'; g.strokeStyle = C.ink; g.lineWidth = 1.5; g.beginPath(); g.roundRect(cx - 30, y, 60, 56, 5); g.fill(); g.stroke();
          const ky = Y(380), tip = lerp(30, G.r7 + 12, kn);
          g.fillStyle = C.orange; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(cx + s * 26, ky - 9); g.lineTo(cx + s * tip, ky - 1); g.lineTo(cx + s * tip, ky + 1.5); g.lineTo(cx + s * 26, ky + 4); g.closePath(); g.fill(); }
          if (kn > 0.5 && cutK < 1) {
            g.strokeStyle = C.mint; g.lineWidth = 1.6; g.setLineDash([8, 6]); g.lineDashOffset = -t * 60; g.beginPath(); g.ellipse(cx, y - 26, 40, 9, 0, 0, 7); g.stroke(); g.setLineDash([]); g.lineDashOffset = 0;
            g.fillStyle = '#ffe2b0'; for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const a = ((t * 3 + i * 0.2) % 1); g.globalAlpha = 1 - a; g.fillRect(cx + s * (G.r7 + 4 + a * 26), ky - 14 * a * (i % 2 ? 1 : -1) + i, 2.2, 2.2); } g.globalAlpha = 1;
          }
        }
        // Lift arrows on the freed casing.
        if (k > 0.6 && k < 0.96) { const a = seg(k, 0.6, 0.64) * (1 - seg(k, 0.92, 0.96)); g.globalAlpha = a; for (const s of [-1, 1]) for (let i = 0; i < 3; i++) chev(cx + s * G.r7, Y(low) - 26 - ((t * 70 + i * 16) % 48), 'u', C.mint, 6); g.globalAlpha = 1; }
        ruler(Y, [200, 250, 300, 350, 400], 98);
        callout(seg(k, 0.06, 0.18), cx + (G.r7 + G.r95) / 2, Y(238), 742, Y(238), 'No cement behind the 7" casing', { c: C.red, sub: 'found on the bond log' });
        callout(seg(k, 0.12, 0.24), cx + (G.r95 + G.r13) / 2, Y(305), 742, Y(305), '9 5/8" casing, cemented', { c: C.steel });
        callout(seg(k, 0.24, 0.34), cx + 30, Y(380) + 6, 742, Y(380) + 6, 'Casing cutter · 380 m', { c: C.orange, sub: 'knives open and the string turns' });
        if (k > 0.6) { g.globalAlpha = seg(k, 0.6, 0.66); T(`${num(380 - Math.max(0, (low - 130) / 250 * 380))} m`, 742, 176, { f: F(700, 34, 1), c: C.mint, b: 'middle' }); T('of 7" casing recovered', 742, 204, { f: F(500, 14), c: C.dim, b: 'middle' }); g.globalAlpha = 1; }
        stamp(seg(k, 0.93, 0.99), 810, 100, 'FULL BORE OPEN FOR THE PLUG');
      });
      viewLabel('DETAIL E · CASING CUT AT 380 M');
    },

    // Sheet 7: surface plug, monitor, cap.
    d7(k, sec) {
      sheet(k, { no: 8, stages: [5, 6], reg: [1, 1, seg(k, 0.36, 0.42)], kicker: 'STAGES 5 AND 6 OF 6', title: ['Surface plug', 'and cap'], notes: [
        { t: 'Shallow cement plug across the full bore', at: 0.08 }, { t: 'Tag and test', at: 0.32 }, { t: 'Monitor, then fit the final cap', at: 0.6 }, { t: 'The well is sealed from the reservoir upward', at: 0.84, key: true }] });
      const G = Z2, t = k * sec, xa = seg(k, 0.44, 0.49), xf = io(seg(k, 0.47, 0.54));
      clipDV(() => {
        if (xa < 1) {
          g.save(); g.globalAlpha = 1 - xa;
          const { cx, Y } = G, top = lerp(360, 210, io(seg(k, 0.12, 0.32))), ok = k > 0.4;
          zoom2({ cut: 1, c7top: -1, plug: { top, ok, bp: out(seg(k, 0.03, 0.1)) } });
          const dS = k < 0.1 ? lerp(150, 357, out(seg(k, 0, 0.1))) : k < 0.32 ? 357 : lerp(357, 130, io(seg(k, 0.32, 0.42)));
          if (dS > 132) { fillBetween(Y, cx, 0, 15, 140, dS, '#0d3540'); walls(Y, cx, 15, 140, dS, { c: '#a9e6ff', w: 2.4 }); }
          if (k > 0.12 && k < 0.32) { const off = (t * 130) % 28; for (let y = Y(150) + off; y < Y(dS) - 5; y += 28) chev(cx, y, 'd', '#e8eeed', 4.2); }
          ruler(Y, [200, 250, 300, 350, 400], 98);
          callout(seg(k, 0.06, 0.16), cx + G.r95, Y(360) + 2, 742, Y(360) + 2, 'Bridge plug · 360 m', { c: C.orange, sub: 'the base, set in the 9 5/8" casing' });
          callout(seg(k, 0.18, 0.3), cx + 70, Y(290), 742, Y(290), 'Surface plug · 210–360 m', { sub: 'cement across the full bore' });
          callout(seg(k, 0.1, 0.2), cx + (G.r95 + G.r13) / 2, Y(180), 742, Y(180), 'Cement behind the 9 5/8" casing', { c: C.steel });
          g.restore();
          stamp(seg(k, 0.36, 0.42) * (1 - xa), 800, 100, 'SURFACE PLUG · TAGGED AND TESTED');
        }
        if (xf > 0) {
          g.save(); g.globalAlpha = xf;
          const { cx, r7, r95 } = WW, Y = WY, capK = io(seg(k, 0.74, 0.84));
          wholeWell({ cut7: 380, fluid: 0.14, plugs: [{ base: 2235, top: 2085, ok: 1 }, { base: 1950, top: 1800, ok: 1 }, { base: 360, top: 210, ok: 1, r: r95 }] });
          stack(cx, 1 - seg(k, 0.68, 0.74));
          if (capK > 0) { const y = lerp(70, 132, capK); g.globalAlpha = xf * Math.min(1, capK * 3); g.fillStyle = C.steel; g.strokeStyle = '#06181e'; g.lineWidth = 1.5; g.beginPath(); g.roundRect(cx - WW.r13 - 14, y, 2 * WW.r13 + 28, 18, 3); g.fill(); g.stroke(); g.globalAlpha = xf; }
          ruler(Y, WTICKS, 136);
          callout(seg(k, 0.52, 0.6), cx + r95, Y(285), 752, Y(285), 'Surface plug · 210–360 m', { c: C.green });
          callout(seg(k, 0.54, 0.62), cx + r7, Y(1875), 752, Y(1875), 'Barrier 2 · 1,800–1,950 m', { c: C.green });
          callout(seg(k, 0.56, 0.64), cx + r7, Y(2160), 752, Y(2160), 'Barrier 1 · 2,085–2,235 m', { c: C.green });
          // Monitor trend.
          const mk = seg(k, 0.6, 0.64) * (1 - seg(k, 0.84, 0.88));
          if (mk > 0) { g.globalAlpha = xf * mk; const x = 752, y = 352, w = 236, h = 84; g.fillStyle = '#06181ee6'; g.strokeStyle = '#ffffff55'; g.lineWidth = 1; g.fillRect(x, y, w, h); g.strokeRect(x + 0.5, y + 0.5, w, h); T('WELL OBSERVED · 12 H', x + 9, y + 17, { f: F(700, 10.5), c: C.teal, ls: 1.6 }); g.strokeStyle = C.mint; g.lineWidth = 1.8; g.beginPath(); const n = seg(k, 0.62, 0.74); for (let i = 0; i <= 60 * n; i++) { const px = x + 9 + i * (w - 18) / 60, py = y + 40 + Math.sin(i * 1.7) * 0.9; i ? g.lineTo(px, py) : g.moveTo(px, py); } g.stroke(); T('No flow · no pressure build-up', x + 9, y + 69, { f: F(600, 12.5), c: C.mint }); g.globalAlpha = xf; }
          callout(seg(k, 0.82, 0.9), cx + WW.r13 + 14, 141, 752, 110, 'Final cap fitted', { c: C.steel });
          // Sealed from the reservoir upward.
          const up = seg(k, 0.86, 0.96);
          if (up > 0) { g.globalAlpha = xf * up; const x = cx - WW.h13 - 44; arrow(x, Y(2270), x, lerp(Y(2270), Y(240), out(up)), C.green, 3, 12); g.globalAlpha = xf; }
          g.restore();
          stamp(seg(k, 0.9, 0.97), 868, 690, 'WELL SEALED');
        }
      });
      viewLabel(k < 0.48 ? 'DETAIL F · SURFACE PLUG IN THE 9 5/8" CASING' : 'SECTION A–A · THE WELL AFTER ABANDONMENT');
    },
  };

  /* Shallow detail, 150-430 m, shared by sheets 6 and 7. */
  const Z2 = { cx: 400, x0: 112, x1: 690, r13: 172, h13: 204, r95: 124, r7: 78, Y: lin(150, 430, 100, 752) };
  function zoom2(o) {
    const { cx, x0, x1, r13, h13, r95, r7, Y } = Z2;
    rock(Y, x0, x1, 140, 440, 1, true);
    fillBetween(Y, cx, 0, h13, 140, 440, C.dark);
    fillBetween(Y, cx, 0, r95, 140, 440, C.brine, 0.13);
    fillBetween(Y, cx, r13, h13, 140, 440, pats.cem); fillBetween(Y, cx, r95, r13, 140, 440, pats.cem);
    if (o.plug) plug(Y, cx, r95, 360, o.plug.top, o.plug.ok, o.plug.bp);
    walls(Y, cx, r13, 140, 440, { w: 4.5 }); walls(Y, cx, r95, 140, 440, { w: 4.5 });
    // The 7" casing: whole, or cut at 380 m with the upper part on its way out.
    const top = o.c7top ?? 380;
    walls(Y, cx, r7, 380 + (o.cut ? 2.4 : 0), 440, { w: 4.5 });
    if (top > 140) walls(Y, cx, r7, 140, o.cut ? top - 2.4 : 380, { w: 4.5 });
    if (o.gap > 0 && o.gap < 1) { g.fillStyle = C.orange; g.globalAlpha = 0.9; for (const s of [-1, 1]) g.fillRect(cx + s * r7 - 4, Y(380) - 2, 8, 4); g.globalAlpha = 1; }
  }

  return {
    /** Draw sheet `name` at k (0..1) and return its text. `sec` is the sheet's play time; it sets the pace of the looping motion. */
    draw(name, k, sec = 8) { fit(); g.save(); S[name](clamp(k), sec); g.restore(); return meta; },
    names: Object.keys(S),
  };
}
