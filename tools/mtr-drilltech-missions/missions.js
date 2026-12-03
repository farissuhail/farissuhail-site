/**
 * MTR DRILLTECH walk-mode missions.
 *
 * A site-only layer over the generated explorer (see apply.mjs). A mission
 * sends the crew member, on foot in walk mode, to a list of stations on the
 * rig: a beacon and a direction arrow show the way, some missions run against
 * a clock, and some stations ask a question on arrival. A debrief closes it.
 *
 * The drills themselves are in missions-data.js and are familiarisation
 * content, not procedures. This file only runs them, on top of walk mode's
 * public hooks (window.mtrWalk.{start, stop, active, state, spot, goTo}).
 *
 * Test hook: window.mtrMissions.{list, open, start, stop, arrive, answer, next, tick, active, state}.
 */
import { MISSIONS, NOTE } from './missions-data.js';

const $ = (s, root = document) => root.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const REACH = 4.2;      // metres on plan from the standing spot
const REACH_UP = 3.2;   // metres of height either way: the right deck, not the one below
const STORE = 'mtr-missions';

const M = { run: null, raf: 0, hud: null, card: null, beacon: null, last: 0, listOpen: false };

const scene = () => window.__mtrScene;
const model = () => scene()?.walkKit?.mode || 'jackup';
const stage = () => $('.stage');
const best = () => { try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch { return {}; } };
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const nameOf = (id) => scene()?.walkKit?.components.find((c) => c.id === id)?.name || id;
function toast(text) { const t = $('#toast'); if (!t) return; t.textContent = text; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 3500); }

/* ------------------------------------------------------------------ list */

function showCard(html, cls = '') {
  closeCard();
  document.exitPointerLock?.();
  const card = document.createElement('div');
  card.className = 'mission-card ' + cls;
  card.setAttribute('role', 'dialog');
  card.innerHTML = html;
  card.addEventListener('click', onCardClick);
  stage().appendChild(card);
  M.card = card;
  card.querySelector('button')?.focus({ preventScroll: true });
}
function closeCard() { M.card?.remove(); M.card = null; M.listOpen = false; }

function open() {
  if (M.run) return;
  if (!scene()) return;
  const mine = MISSIONS.filter((m) => m.model === model());
  const done = best();
  const rows = mine.map((m, n) => {
    const b = done[m.id];
    return `<li><div><span class="mission-kind">${esc(m.kind)} · ${m.limit ? clock(m.limit) + ' limit' : 'no clock'} · ${m.steps.length} station${m.steps.length > 1 ? 's' : ''}</span>
      <b>${n + 1}. ${esc(m.title)}</b><p>${esc(m.brief)}</p>${b ? `<i>Best: ${clock(b.time)}${b.asked ? ` · ${b.right}/${b.asked} answers` : ''}</i>` : ''}</div>
      <button type="button" class="primary" data-mission-start="${esc(m.id)}">Start</button></li>`;
  }).join('');
  showCard(`<header><div><span class="mission-eyebrow">MISSIONS</span><h2>Drills on foot</h2></div><button type="button" data-mission="close" aria-label="Close">✕</button></header>
    <p class="mission-lead">Each drill puts you on the rig in walk mode. Follow the beacon to each station; some ask a question when you arrive.</p>
    <ol class="mission-list">${rows}</ol><p class="mission-note">${esc(NOTE)}</p>`, 'list');
  M.listOpen = true;
}

/* ------------------------------------------------------------------- run */

async function start(id) {
  const m = MISSIONS.find((x) => x.id === id && x.model === model());
  if (!m) return false;
  stop(true);
  closeCard();
  window.mtrHub?.hide();
  if (window.mtrBench?.active) window.mtrBench.close();
  if (window.mtrLive?.active) window.mtrLive.stop();
  if (!window.mtrWalk?.active) window.mtrWalk?.start();
  for (let i = 0; i < 100 && !window.mtrWalk?.state; i++) await new Promise((r) => setTimeout(r, 100));
  if (!window.mtrWalk?.state) { toast('Walk mode could not start, so the mission was not started.'); return false; }
  M.run = { m, step: -1, elapsed: 0, paused: false, answers: [], skipped: [], spot: null, done: false };
  buildHud();
  M.last = performance.now();
  advance();
  cancelAnimationFrame(M.raf);
  M.raf = requestAnimationFrame(frame);
  return true;
}

function advance() {
  const r = M.run;
  r.step += 1;
  while (r.step < r.m.steps.length) {
    r.spot = window.mtrWalk.spot(r.m.steps[r.step].at);
    if (r.spot) break;
    r.skipped.push(r.m.steps[r.step].at); // an assembly with nowhere to stand beside it on this model
    r.step += 1;
  }
  if (r.step >= r.m.steps.length) { finish(true); return; }
  placeBeacon(r.spot);
  paintHud();
}

function placeBeacon(spot) {
  const kit = scene().walkKit, { THREE } = kit;
  removeBeacon();
  const g = new THREE.Group();
  const mat = (opacity) => new THREE.MeshBasicMaterial({ color: '#f4a03a', transparent: true, opacity, depthWrite: false, fog: false });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 26, 12, 1, true), mat(0.42));
  beam.position.y = 13;
  const ring = new THREE.Mesh(new THREE.RingGeometry(REACH - 0.35, REACH, 48), mat(0.75));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.06;
  ring.material.side = THREE.DoubleSide; beam.material.side = THREE.DoubleSide;
  g.add(beam, ring);
  g.position.set(spot.x, spot.y, spot.z);
  g.renderOrder = 8;
  kit.scene.add(g);
  M.beacon = g;
}
function removeBeacon() {
  if (!M.beacon) return;
  M.beacon.parent?.remove(M.beacon);
  M.beacon.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  M.beacon = null;
}

function frame(now) {
  const r = M.run;
  if (!r || r.done) return;
  M.raf = requestAnimationFrame(frame);
  const dt = Math.min(0.5, (now - M.last) / 1000);
  M.last = now;
  tick(dt);
}

function tick(dt = 0) {
  const r = M.run;
  if (!r || r.done) return;
  const w = window.mtrWalk?.state;
  if (!w) { stop(); toast('Mission stopped: you left walk mode.'); return; }
  if (r.paused) return;
  r.elapsed += dt;
  if (r.m.limit && r.elapsed >= r.m.limit) { r.elapsed = r.m.limit; finish(false); return; }
  const dx = r.spot.x - w.x, dz = r.spot.z - w.z;
  r.dist = Math.hypot(dx, dz);
  r.dy = r.spot.y - w.y;
  if (M.beacon) M.beacon.children[0].material.opacity = 0.3 + 0.18 * Math.sin(r.elapsed * 4);
  if (r.dist <= REACH && Math.abs(r.dy) <= REACH_UP) { arrive(); return; }
  paintHud(dx, dz);
}

function arrive() {
  const r = M.run;
  if (!r || r.done || r.paused) return;
  const s = r.m.steps[r.step];
  if (!s.ask) { toast('Reached: ' + nameOf(s.at)); advance(); return; }
  r.paused = true;
  removeBeacon();
  paintHud();
  showCard(`<header><div><span class="mission-eyebrow">STATION ${r.step + 1} OF ${r.m.steps.length} · ${esc(nameOf(s.at)).toUpperCase()}</span><h2>${esc(s.ask.q)}</h2></div></header>
    <div class="mission-options">${s.ask.options.map((o, i) => `<button type="button" data-mission-answer="${i}"><kbd>${i + 1}</kbd><span>${esc(o)}</span></button>`).join('')}</div>
    <p class="mission-note">The clock is stopped while you answer.</p>`, 'ask');
}

function answer(i) {
  const r = M.run;
  if (!r || !r.paused || !M.card?.classList.contains('ask') || M.card.dataset.answered) return;
  const s = r.m.steps[r.step];
  const right = +i === s.ask.correct;
  r.answers.push({ at: s.at, q: s.ask.q, given: +i, right });
  M.card.dataset.answered = '1';
  M.card.querySelectorAll('[data-mission-answer]').forEach((b, n) => {
    b.disabled = true;
    b.classList.toggle('right', n === s.ask.correct);
    b.classList.toggle('wrong', n === +i && !right);
  });
  M.card.querySelector('.mission-note').outerHTML = `<div class="mission-why ${right ? 'ok' : 'no'}"><b>${right ? 'That is the expected answer.' : 'Not the expected answer.'}</b><p>${esc(s.ask.why)}</p></div>
    <footer><button type="button" class="primary" data-mission="next">Continue</button></footer>`;
  M.card.querySelector('[data-mission="next"]').focus({ preventScroll: true });
}

function next() {
  const r = M.run;
  if (!r || !r.paused || !M.card?.dataset.answered) return;
  closeCard();
  r.paused = false;
  M.last = performance.now();
  advance();
}

function finish(completed) {
  const r = M.run;
  r.done = true;
  cancelAnimationFrame(M.raf);
  removeBeacon();
  M.hud?.remove(); M.hud = null;
  const right = r.answers.filter((a) => a.right).length, asked = r.answers.length;
  if (completed) {
    const all = best(), old = all[r.m.id];
    if (!old || right > old.right || (right === old.right && r.elapsed < old.time)) {
      all[r.m.id] = { time: Math.round(r.elapsed), right, asked };
      try { localStorage.setItem(STORE, JSON.stringify(all)); } catch { /* private mode: the result is still shown */ }
    }
  }
  const recap = r.answers.map((a) => `<li class="${a.right ? 'ok' : 'no'}"><b>${esc(nameOf(a.at))}</b><span>${a.right ? 'Expected answer' : 'Review this one'}</span></li>`).join('');
  showCard(`<header><div><span class="mission-eyebrow">DEBRIEF · ${esc(r.m.kind).toUpperCase()}</span><h2>${esc(r.m.title)}: ${completed ? 'completed' : 'out of time'}</h2></div></header>
    <div class="mission-stats"><div><b>${clock(r.elapsed)}</b><span>${r.m.limit ? 'of ' + clock(r.m.limit) : 'time taken'}</span></div>
      <div><b>${Math.min(r.step, r.m.steps.length) - r.skipped.length}/${r.m.steps.length}</b><span>stations reached</span></div>
      <div><b>${asked ? right + '/' + asked : '–'}</b><span>expected answers</span></div></div>
    ${completed ? '' : `<p class="mission-lead">The clock ran out before you reached ${esc(nameOf(r.m.steps[Math.min(r.step, r.m.steps.length - 1)].at))}. Walk the route once without the clock, then try again.</p>`}
    ${recap ? `<ul class="mission-recap">${recap}</ul>` : ''}
    ${r.skipped.length ? `<p class="mission-note">Skipped, no standing place on this model: ${r.skipped.map(nameOf).map(esc).join(', ')}.</p>` : ''}
    <p class="mission-note">${esc(NOTE)}</p>
    <footer><button type="button" class="primary" data-mission-start="${esc(r.m.id)}">Run it again</button><button type="button" data-mission="list">All missions</button><button type="button" data-mission="close">Keep walking</button></footer>`, 'debrief');
  M.result = { id: r.m.id, completed, time: r.elapsed, right, asked, skipped: r.skipped.slice() };
  M.run = null;
}

function stop(quiet) {
  cancelAnimationFrame(M.raf);
  removeBeacon();
  M.hud?.remove(); M.hud = null;
  if (M.run) { M.run = null; if (!quiet) closeCard(); }
}

/* ------------------------------------------------------------------- hud */

function buildHud() {
  M.hud?.remove();
  const hud = document.createElement('div');
  hud.className = 'mission-hud';
  hud.innerHTML = `<div class="mission-arrow" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 3l7 16-7-4-7 4z"/></svg></div>
    <div class="mission-text"><span class="mission-eyebrow"></span><b></b><small></small></div>
    <div class="mission-time"></div><button type="button" data-mission="abort" title="Stop this mission">Stop</button>`;
  hud.addEventListener('click', (e) => { if (e.target.closest('[data-mission="abort"]')) { stop(); toast('Mission stopped.'); } });
  stage().appendChild(hud);
  M.hud = hud;
}

function paintHud(dx, dz) {
  const r = M.run, hud = M.hud;
  if (!r || !hud) return;
  const s = r.m.steps[r.step];
  $('.mission-eyebrow', hud).textContent = `STATION ${r.step + 1} OF ${r.m.steps.length} · ${r.m.title.toUpperCase()}`;
  $('.mission-text b', hud).textContent = s.say;
  const level = Math.abs(r.dy ?? 0) > REACH_UP ? (r.dy > 0 ? ' · go up a level' : ' · go down a level') : '';
  $('.mission-text small', hud).textContent = r.paused ? 'Answer the question' : r.dist == null ? nameOf(s.at) : `${nameOf(s.at)} · ${Math.round(r.dist)} m${level}`;
  const left = r.m.limit ? Math.max(0, r.m.limit - r.elapsed) : r.elapsed;
  const t = $('.mission-time', hud);
  t.textContent = clock(left);
  t.classList.toggle('low', !!r.m.limit && left < 30);
  if (dx !== undefined) {
    // Bearing to the station relative to where the camera is looking.
    const cam = scene().walkKit.camera, e = cam.matrixWorld.elements;
    const fx = -e[8], fz = -e[10];
    const angle = Math.atan2(dx, dz) - Math.atan2(fx, fz);
    $('.mission-arrow svg', hud).style.transform = `rotate(${(-angle * 180) / Math.PI}deg)`;
  }
}

/* ---------------------------------------------------------------- wiring */

function onCardClick(e) {
  const t = e.target.closest('button'); if (!t) return;
  const d = t.dataset;
  if (d.missionStart) start(d.missionStart);
  else if (d.missionAnswer) answer(d.missionAnswer);
  else if (d.mission === 'next') next();
  else if (d.mission === 'list') { closeCard(); open(); }
  else if (d.mission === 'close') closeCard();
}

function addButton() {
  const after = $('.toolbar [data-bench-open]') || $('.toolbar [data-live]') || $('.toolbar [data-action="walk"]');
  if (after && !$('.toolbar [data-missions]')) {
    after.insertAdjacentHTML('afterend', '<button type="button" data-missions title="Drills on foot: walk to each station against the clock (M)"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 21V4 M5 4h12l-2.5 4L17 12H5"/></svg><span>Missions</span><kbd>M</kbd></button>');
    $('.toolbar [data-missions]').onclick = () => (M.listOpen ? closeCard() : open());
  }
  // Walk mode hides the toolbar, so its own button row gets a way in as well.
  const row = $('.crew-hud .walk-btns');
  if (row && !$('[data-missions]', row)) {
    const b = document.createElement('button');
    b.type = 'button'; b.dataset.missions = ''; b.title = 'Drills on foot (M)'; b.innerHTML = 'Missions<kbd>M</kbd>';
    b.onclick = () => (M.listOpen ? closeCard() : open());
    row.insertBefore(b, row.querySelector('.walk-exit'));
  }
}
addButton();
addEventListener('mtr-scene', () => { stop(); closeCard(); addButton(); });
addEventListener('mtr-scene-dispose', () => { M.beacon = null; stop(); closeCard(); });
/** Keys the missions own. Returns true when the key was used. */
function onKey(e) {
  if (M.card?.classList.contains('ask')) {
    if (['1', '2', '3'].includes(e.key) && !M.card.dataset.answered) { answer(+e.key - 1); return true; }
    if (e.key === 'Enter' && M.card.dataset.answered) { next(); return true; }
    // Nothing else leaves a question: it has to be answered, or the mission stopped.
    return e.key === 'Escape';
  }
  if (e.key === 'm' || e.key === 'M') { if (M.listOpen) closeCard(); else if (!M.run) open(); return true; }
  if (e.key === 'Escape' && M.card) { closeCard(); return true; }
  return false;
}
// Walk mode takes every key while it runs, so it asks this layer first.
if (window.mtrWalk) window.mtrWalk.onKey = onKey;
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || $('#dialog')?.open) return;
  const el = document.activeElement;
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(el?.tagName) || el?.isContentEditable) return;
  if (onKey(e)) { e.preventDefault(); e.stopImmediatePropagation(); }
}, true);

window.mtrMissions = {
  list: () => MISSIONS.filter((m) => m.model === model()).map((m) => m.id),
  open, start, stop: () => stop(), arrive, answer, next, tick,
  get active() { return !!M.run; },
  get result() { return M.result || null; },
  get state() { const r = M.run; return r && { id: r.m.id, step: r.step, steps: r.m.steps.length, at: r.m.steps[r.step]?.at, elapsed: r.elapsed, paused: r.paused, dist: r.dist ?? null, dy: r.dy ?? null, spot: r.spot && [r.spot.x, r.spot.y, r.spot.z], answers: r.answers.length, skipped: r.skipped.slice(), beacon: !!M.beacon?.parent }; },
};
