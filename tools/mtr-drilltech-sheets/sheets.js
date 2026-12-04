/**
 * MTR DRILLTECH · plug-and-abandonment job sheets (site layer, not part of the
 * upstream app).
 *
 * Eight animated drawings of an example plug-and-abandonment job on the HWU,
 * opened from the Home page: the well, the unit, then the six stages. Each
 * sheet plays once, can be scrubbed, and has its key points, the barrier
 * register and links into the 3D explorer (the replay of the same job, walk
 * mode, the equipment bench) beside it as ordinary text.
 *
 * The drawings are in sheets-draw.js. Like the replays, the job is an authored
 * example for familiarisation: not a well programme and not a record of a well.
 *
 * Test hook: window.mtrSheets.{open, close, go, seek, play, pause, state}
 */
import { createDrawings, PLUGS } from './sheets-draw.js';

const SHEETS = [
  { id: 'd1', tab: 'The well', sec: 7, links: ['replay'], alt: 'Section through the example well before abandonment: three cemented casing strings, tubing and a packer, perforations in a depleted reservoir below a shale cap rock.' },
  { id: 'unit', tab: 'The unit', sec: 8, links: ['walk', 'missions', 'bench:hwu-bop', 'bench:hwu-jack'], alt: 'Elevation of the hydraulic workover unit on the well with its fourteen assemblies numbered, and the jack and slips pulling pipe one stroke at a time.' },
  { id: 'd2', tab: '1 · Kill and pull', sec: 9, links: ['replay', 'bench:hwu-bop'], alt: 'Kill brine is reverse circulated down the annulus and up the tubing until the tubing pressure reads zero; the well-control stack replaces the tree and the tubing is pulled.' },
  { id: 'd3', tab: '2 · Log', sec: 6.5, links: ['replay'], alt: 'A cement bond log is run in the 7 inch casing: no cement behind the casing above 1,450 m, good cement from 1,800 to 2,240 m opposite the cap rock.' },
  { id: 'd4', tab: '3 · Deep plugs', sec: 10, links: ['replay'], alt: 'Detail of the first permanent barrier: a bridge plug at 2,235 m, a cement plug placed on it up to 2,085 m, tagged with weight and pressure tested.' },
  { id: 'd5', tab: 'Key point', sec: 8.5, links: ['replay'], alt: 'Plan views of the well: a permanent barrier seals the full cross-section, inside the casing, behind it and against sealing rock; casing with no cement behind it is removed first.' },
  { id: 'd6', tab: '4 · Cut and pull', sec: 8, links: ['replay', 'bench:hwu-jack'], alt: 'The 7 inch casing is cut at 380 m and the 380 m above the cut is pulled, leaving the full bore of the 9 5/8 inch casing open.' },
  { id: 'd7', tab: '5–6 · Plug and cap', sec: 9, links: ['replay'], alt: 'A surface cement plug is set from 360 to 210 m, tagged and tested; the well is observed, the final cap is fitted and all three barriers are in place.' },
];
const STAGES = ['Kill and pull', 'Log', 'Deep plugs', 'Cut and pull', 'Surface plug', 'Cap'];
const LINKS = {
  replay: 'Replay the job in 3D',
  walk: 'Walk the unit',
  missions: 'Drills on foot',
  'bench:hwu-bop': 'Well-control stack on the bench',
  'bench:hwu-jack': 'Hydraulic jack on the bench',
};

const $ = (sel, root = document) => root.querySelector(sel);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const J = { el: null, D: null, i: 0, k: 0, playing: false, last: 0, raf: 0, back: '' };

/* ------------------------------------------------------------------ view */

function build() {
  J.el = document.createElement('section');
  J.el.id = 'mtr-sheets';
  J.el.className = 'sheets';
  J.el.hidden = true;
  J.el.setAttribute('aria-label', 'Plug and abandonment job sheets');
  J.el.innerHTML = `
    <header class="sheets-head">
      <div class="sheets-name"><p class="sheets-eyebrow">HWU · PLUG AND ABANDONMENT</p><h1>Job sheets</h1></div>
      <nav class="sheets-tabs" aria-label="Sheets">${SHEETS.map((s, i) => `<button type="button" data-sheet="${i}">${esc(s.tab)}</button>`).join('')}</nav>
      <button type="button" class="sheets-close" data-sheets-close aria-label="Close the job sheets"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
    </header>
    <div class="sheets-body">
      <div class="sheets-stage">
        <div class="sheets-scroll" tabindex="0"><canvas role="img"></canvas></div>
        <p class="sheets-pan">Drag the drawing sideways to see the labels.</p>
        <div class="sheets-bar">
          <button type="button" data-sheets-step="-1" aria-label="Previous sheet"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 6-6 6 6 6"/></svg></button>
          <button type="button" class="sheets-play" data-sheets-play></button>
          <input type="range" min="0" max="1000" value="0" aria-label="Position in this sheet">
          <span class="sheets-count" aria-live="polite"></span>
          <button type="button" data-sheets-step="1" aria-label="Next sheet"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m10 6 6 6-6 6"/></svg></button>
        </div>
      </div>
      <aside class="sheets-side" aria-live="off"></aside>
    </div>`;
  $('#app').appendChild(J.el);
  J.cv = $('canvas', J.el);
  J.D = createDrawings(J.cv);
  J.range = $('input[type=range]', J.el);

  J.el.addEventListener('click', (e) => {
    const t = e.target.closest('[data-sheet],[data-sheets-close],[data-sheets-step],[data-sheets-play],[data-sheets-link]');
    if (!t) return;
    const d = t.dataset;
    if ('sheetsClose' in d) close();
    else if (d.sheet) go(+d.sheet);
    else if (d.sheetsStep) go(J.i + +d.sheetsStep);
    else if ('sheetsPlay' in d) (J.playing ? pause() : play());
    else if (d.sheetsLink) follow(d.sheetsLink);
  });
  J.range.addEventListener('input', () => { pause(); J.k = J.range.value / 1000; paint(); });
  new ResizeObserver(() => { if (!J.el.hidden) paint(); }).observe(J.cv);
}

/** Text beside the drawing. Built once per sheet; paint() only switches classes on it. */
function side() {
  const s = SHEETS[J.i], m = J.D.draw(s.id, J.k, s.sec);
  const first = m.stages.length ? Math.min(...m.stages) : (m.done || 0) + 1;
  const stage = (n, i) => `<li class="${m.stages.includes(i + 1) ? 'now' : i + 1 < first ? 'done' : ''}"><b>${i + 1}</b><span>${n}</span></li>`;
  $('.sheets-side', J.el).innerHTML = `
    <p class="sheets-kicker">${esc(m.kicker)}</p>
    <h2>${esc(m.title.join(' '))}</h2>
    <ol class="sheets-stages" aria-label="The six stages of the job">${STAGES.map(stage).join('')}</ol>
    ${m.parts ? `<ol class="sheets-parts">${m.parts.map(([n]) => `<li>${esc(n)}</li>`).join('')}</ol>` : ''}
    <ul class="sheets-notes">${m.notes.map((n) => `<li class="${n.key ? 'key' : ''}">${esc(n.t)}</li>`).join('')}</ul>
    ${m.reg ? `<table class="sheets-reg"><caption>Barrier register · example well</caption><tbody>${PLUGS.map(([n, at]) => `<tr><th scope="row">${n}</th><td>${at}</td><td><i></i></td></tr>`).join('')}</tbody></table>` : ''}
    <div class="sheets-links">${s.links.map((l, i) => `<button type="button" class="${i ? '' : 'primary'}" data-sheets-link="${l}">${LINKS[l]}</button>`).join('')}</div>
    <p class="sheets-fine">Illustrative training drawings, not to scale. The depths and values are an authored example, not a well programme or a record of any well. Plug lengths, the number of barriers and test values come from the governing standard and the approved programme.</p>`;
  J.cv.setAttribute('aria-label', s.alt);
  J.el.querySelectorAll('.sheets-tabs button').forEach((b, i) => { b.classList.toggle('on', i === J.i); if (i === J.i) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
  $('.sheets-tabs .on', J.el)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  $('.sheets-count', J.el).textContent = `Sheet ${J.i + 1} of ${SHEETS.length}`;
  J.el.querySelector('[data-sheets-step="-1"]').disabled = J.i === 0;
  J.el.querySelector('[data-sheets-step="1"]').disabled = J.i === SHEETS.length - 1;
}

/** Draw the current frame and bring the side text in step with it. */
function paint() {
  const s = SHEETS[J.i], m = J.D.draw(s.id, J.k, s.sec), root = $('.sheets-side', J.el);
  root.querySelectorAll('.sheets-notes li').forEach((li, i) => li.classList.toggle('on', J.k >= (m.notes[i].at ?? 0.06 + i * (0.74 / m.notes.length))));
  root.querySelectorAll('.sheets-parts li').forEach((li, i) => li.classList.toggle('on', J.k >= m.parts[i][1]));
  root.querySelectorAll('.sheets-reg tr').forEach((tr, i) => { const ok = m.reg[i] >= 0.5; tr.classList.toggle('ok', ok); $('i', tr).textContent = ok ? 'Tagged · tested' : 'Planned'; });
  J.range.value = Math.round(J.k * 1000);
  const b = $('.sheets-play', J.el), label = J.playing ? 'Pause' : J.k >= 1 && J.seen ? 'Play again' : 'Play';
  if (b.textContent !== label) b.textContent = label;
}

/* ------------------------------------------------------------- playback */

function frame(now) {
  if (!J.playing) return;
  J.k = Math.min(1, J.k + Math.min(0.1, (now - J.last) / 1000) / SHEETS[J.i].sec);
  J.last = now;
  if (J.k >= 1) J.playing = false;
  paint();
  if (J.playing) J.raf = requestAnimationFrame(frame);
}
function play() {
  if (J.k >= 1) J.k = 0;
  J.playing = J.seen = true; J.last = performance.now();
  cancelAnimationFrame(J.raf); J.raf = requestAnimationFrame(frame);
  paint();
}
function pause() { J.playing = false; cancelAnimationFrame(J.raf); paint(); }

/** Show sheet i from its start. With reduced motion it opens on the finished drawing instead of playing. */
function go(i) {
  J.i = Math.max(0, Math.min(SHEETS.length - 1, i));
  J.playing = false; cancelAnimationFrame(J.raf);
  J.k = still() ? 1 : 0; J.seen = false; // with reduced motion the button reads Play, not Play again, until it has run once
  side();
  $('.sheets-scroll', J.el).scrollLeft = 0;
  if (still()) paint(); else play();
  history.replaceState(null, '', '#sheets/' + SHEETS[J.i].id);
}

/* ---------------------------------------------------------- open, close */

function open(sheet = 0) {
  if (!J.el) build();
  if (window.mtrWalk?.active) window.mtrWalk.stop();
  if (window.mtrLive?.active) window.mtrLive.pause();
  if (J.el.hidden) J.back = /^#sheets/.test(location.hash) ? '#home' : location.hash || '#home';
  J.el.style.top = $('.topbar').offsetHeight + 'px';
  J.el.hidden = false;
  document.body.classList.add('sheets-open');
  const i = typeof sheet === 'number' ? sheet : SHEETS.findIndex((s) => s.id === sheet);
  go(i < 0 ? 0 : i);
  document.fonts?.ready.then(() => { if (!J.el.hidden) paint(); });
  $('.sheets-close', J.el).focus({ preventScroll: true });
}

/** Close the sheets. The address goes back to where they were opened from, unless it has already moved on. */
function close(keepAddress) {
  if (!J.el || J.el.hidden) return;
  pause();
  J.el.hidden = true;
  document.body.classList.remove('sheets-open');
  if (!keepAddress) history.replaceState(null, '', J.back);
}

/** Leave the sheets for the matching part of the 3D explorer, on the HWU model. */
async function follow(link) {
  close();
  const { explorer } = await import('./app.js');
  window.mtrHub?.hide();
  await explorer.setModel('hwu');
  setTimeout(() => {
    if (link === 'replay') window.mtrLive?.start('hwu-pa');
    else if (link === 'walk') window.mtrWalk?.start();
    else if (link === 'missions') window.mtrMissions?.open();
    else if (link.startsWith('bench:')) { const id = link.slice(6); explorer.selectComponent(id); window.mtrBench?.open(id); }
  }, 350);
}

// While the sheets are open they own the keyboard: the explorer's and the Home page's shortcuts stay quiet.
window.addEventListener('keydown', (e) => {
  if (!J.el || J.el.hidden) return;
  e.stopImmediatePropagation();
  if (e.key === 'Escape') { e.preventDefault(); close(); return; }
  // A focused control keeps its own keys: the arrows on the slider, Space on a button.
  if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && !e.target.matches?.('input')) { e.preventDefault(); go(J.i + (e.key === 'ArrowRight' ? 1 : -1)); }
  else if (e.key === ' ' && !e.target.closest?.('button,a,input')) { e.preventDefault(); if (J.playing) pause(); else play(); }
}, true);
// The top bar stays in reach; using it leaves the sheets.
document.addEventListener('click', (e) => { if (J.el && !J.el.hidden && e.target.closest('.main-nav,.brand')) close(); }, true);
window.addEventListener('resize', () => { if (J.el && !J.el.hidden) J.el.style.top = $('.topbar').offsetHeight + 'px'; });
window.addEventListener('hashchange', fromAddress);

function fromAddress() {
  const [page, id] = location.hash.replace(/^#\/?/, '').split('/');
  if (page === 'sheets') open(id || 0); else close(true);
}

window.mtrSheets = {
  open, close, go, play, pause,
  seek(k) { pause(); J.k = Math.max(0, Math.min(1, k)); paint(); },
  get state() { return { open: !!J.el && !J.el.hidden, sheet: SHEETS[J.i].id, index: J.i, k: J.k, playing: J.playing, sheets: SHEETS.map((s) => s.id) }; },
};

fromAddress();
