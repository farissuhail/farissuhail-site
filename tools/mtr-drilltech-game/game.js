/**
 * HWU x GAMING: the crew game on the hydraulic workover unit.
 *
 * A site-only layer over the generated explorer (see apply.mjs). The player
 * picks one of the crew positions of a plug and abandonment job and plays that
 * character's missions on foot, in walk mode, on the HWU model. Every
 * character's first mission is the same induction (name the basic components,
 * then everyday HSE); after it the missions belong to the discipline.
 *
 * Three kinds of objective (the content is in game-data.js):
 *   tag   find the assembly without a beacon, aim at it and tag it
 *   ask   walk to the beacon and answer a question
 *   hold  walk to the beacon and hold the action key to carry out a check
 *
 * Every objective ends on a card for the assembly it was about (a correct tag,
 * an answered question, a finished check): a 3D view of it on its own
 * (part-view.js) and what its equipment record says, with the clock stopped.
 *
 * It runs on walk mode's public hooks (window.mtrWalk): the character's
 * colours, a showcase camera for the title and crew screens, the inspect
 * action for tagging, and the key hook, because walk mode takes every key.
 *
 * Test hook: window.mtrGame.{open, close, pick, mission, brief, start, tagNow,
 * cardNext, partMode, arrive, answer, next, holdFor, hint, pause, resume, tick, reset, state}.
 */
import * as CREW from './game-data.js';
import { COURSE } from './intro-data.js';
import { figure, figureWords } from './figures.js?v=3';
import { createStudio } from './scenes3d.js';
import { world } from './world.js';
import { createMusic } from './music.js';
import { createPartView } from './part-view.js?v=3';   // v=3: stills for the day board, the title page's unit; the address changes so a browser's older copy is not paired with this file

const $ = (s, root = document) => root.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/**
 * Two games run on this engine, one at a time. The crew game (HWU x GAMING) is the first;
 * the course (Intro to Oil & Gas, intro-data.js) is the same walk with briefings in it.
 * Each has its own content, address, saved progress, pass mark and pass ("plan").
 */
const CAMPS = {
  crew: { id: 'crew', data: CREW, store: 'mtr-nocap', hash: '#gaming', pass: 0.6, plan: 'game' },   // the store keeps the game's first name, so saved progress carries over
  intro: { id: 'intro', data: COURSE, store: 'mtr-intro', hash: '#intro', pass: 0.7, plan: 'intro' },
};
let C = CAMPS.crew, GAME, NOTE, SQUADS, DAY_ONE, ROLES, EXTRAS, MENTORS, STORE, HASH, PASS;   // PASS: the share of a job's XP that passes it
const course = () => C.id === 'intro';
/* The course can be played in Bahasa Melayu (the crew game is in English only). The Malay content
   (intro-data.ms.js) and interface text (ui.ms.js) are fetched the first time they are asked for. */
let LANG = 'en', MS = null;
try { const v = localStorage.getItem('mtr-lang'); LANG = v === 'ms' || v === 'en' ? v : (navigator.language || '').toLowerCase().startsWith('ms') ? 'ms' : 'en'; } catch { /* storage is off: English */ }
const malay = () => LANG === 'ms' && !!MS && C.id === 'intro';
async function loadMalay() {
  if (MS) return true;
  try {
    const [d, u] = await Promise.all([import('./intro-data.ms.js'), import('./ui.ms.js')]);
    MS = { data: d.COURSE, ui: u.UI, kit: u.EQUIP, crew: u.CREW_LINES, walk: u.WALK };
  } catch { MS = null; }
  return !!MS;
}
/** Interface text: tr`Module passed`, tr`${n} of ${all} passed`. The English is the key; a line with no Malay stays English. */
function tr(strings, ...vals) {
  const key = typeof strings === 'string' ? strings : strings.join('{}');
  const tpl = malay() ? MS.ui[key] ?? key : key;
  let i = 0;
  return tpl.replace(/\{(\d*)\}/g, (_, n) => String(vals[n === '' ? i++ : +n] ?? ''));
}
/** Which game an address opens. The crew game's first name still opens it. */
const campOfHash = () => (location.hash === '#intro' ? 'intro' : location.hash === '#gaming' || location.hash === '#nocap' ? 'crew' : null);
const isGameHash = () => !!campOfHash();
/** The signed-in account, when the page sits behind the account gate. */
const player = () => window.mtrAccess?.session?.()?.user || '';
/** The account's plans: "full" is everything; a game pass names the game or games it opens. */
const plans = () => String(window.mtrAccess?.session?.()?.plan || 'full').split(',');
const allowed = (camp) => plans().includes('full') || plans().includes(CAMPS[camp].plan);
/** A game pass opens its game only: there is no explorer to exit to. */
const gameOnly = () => !plans().includes('full');
/** The game to open: the one asked for when the pass covers it, else the first it does cover. */
const homeCamp = (want) => (want && allowed(want) ? want : Object.keys(CAMPS).find(allowed) || 'crew');
const REACH = 4.2;       // metres on plan from the standing spot
const REACH_UP = 3.2;    // metres of height either way
const HOLD_SEC = 2.2;    // how long a check is held
const STEP_XP = 100;
const LEARN_XP = 20;     // a briefing taken (the course)
const AGAIN_XP = 50;     // a missed check put right on its second go (the course)
const RANKS = ['ROOKIE', 'LOCKED IN', 'SOLID', 'LEGEND'];
const TIMES = ['dawn', 'gold', 'storm'];
const GOLD_HAT = '#e6b422';   // the side job's reward (tools/mtr-drilltech-sim)
const GUIDE_SEC = 15;   // how long the marks on the deck stay
const TALK_SEC = 4.2;   // one line from the deck lead   // time of day and weather, by mission (tools/mtr-drilltech-sim)

const G = {
  state: 'off', el: null, view: null, hud: null, role: 0, pick: 0, run: null, result: null,
  raf: 0, last: 0, t: 0, beacon: null, base: null, show: null, holding: false, opening: false, prev: null, ac: null,
  card: null, part: null, drawn: 'shaded', warm: 0, rng: Math.random, race: null, versus: null, copied: '', raceMsg: '', talk: null,
};

const scene = () => window.__mtrScene;
const kit = () => scene()?.walkKit;
const walk = () => window.mtrWalk;
/** An equipment record: the explorer's own, or one of the game's (more kit, loose items). */
const compOf = (id) => { const c = world.record(id) || kit()?.components.find((x) => x.id === id) || null; return c && malay() && MS.kit[id] ? { ...c, ...MS.kit[id] } : c; };
const nameOf = (id) => compOf(id)?.name || id;
/** Where to stand beside it. */
const spotOf = (id) => world.spot(id) || walk()?.spot(id) || null;
/** The walk kit, with the game's own models findable beside the unit's (for the card's 3D view). */
const viewKit = () => { const k = kit(); return { ...k, parts: { get: (id) => world.part(id) || k.parts.get(id) } }; };

/* ------------------------------------------------------------- progress */

function load() {
  try { const s = JSON.parse(localStorage.getItem(STORE)); if (s?.v === 1) return s; } catch { /* nothing stored, or storage is off */ }
  return { v: 1, inducted: false, sound: true, last: ROLES[0].id, roles: {} };
}
let S;
/** Switch to one of the games: its content, its address and its saved progress. */
function useCampaign(id) {
  C = CAMPS[id] || CAMPS.crew;
  const data = C.id === 'intro' && LANG === 'ms' && MS ? MS.data : C.data;
  ({ GAME, NOTE, SQUADS, ROLES } = data);
  DAY_ONE = data.DAY_ONE || null; EXTRAS = data.EXTRAS || []; MENTORS = data.MENTORS || {};
  STORE = C.store; HASH = C.hash; PASS = C.pass;
  S = load();
  figureWords(malay() ? (s) => MS.ui[s] ?? s : null);
  hudWords();
}
useCampaign('crew');
function save() { try { localStorage.setItem(STORE, JSON.stringify(S)); } catch { /* private mode: progress lasts for this visit */ } }

const missionsOf = (role) => (DAY_ONE ? [DAY_ONE, ...role.missions] : role.missions);
/** Everything a character can be sent on: the missions, then the side jobs every character shares. */
const jobsOf = (role) => [...missionsOf(role), ...EXTRAS];
const bestOf = (role, m) => S.roles[role.id]?.[m.id] || null;
const passed = (role, i) => (bestOf(role, jobsOf(role)[i])?.pct ?? 0) >= PASS;
/** The course runs in order: a day opens when every module of the day before is passed. */
const dayDone = (role) => missionsOf(role).every((_, i) => passed(role, i));
const roleOpen = (role) => { if (!course()) return true; const n = ROLES.indexOf(role); return n <= 0 || dayDone(ROLES[n - 1]); };
const unlocked = (role, i) => roleOpen(role) && (i === 0 || (jobsOf(role)[i]?.extra ? passed(role, 0) : passed(role, i - 1)));
const passedCount = (role) => missionsOf(role).filter((_, i) => passed(role, i)).length;
const xpOf = (role) => missionsOf(role).reduce((n, m) => n + (bestOf(role, m)?.xp || 0), 0);
function nextMission(role) { const list = missionsOf(role); const i = list.findIndex((_, n) => !passed(role, n)); return i < 0 ? list.length - 1 : i; }
const grade = (pct) => (pct >= 0.95 ? 'S' : pct >= 0.8 ? 'A' : pct >= PASS ? 'B' : 'C');

/** What a step is worth: a briefing is taken, not scored; a second go patches the first and adds nothing of its own. */
const worth = (s) => (s.retry ? 0 : s.k === 'learn' ? LEARN_XP : STEP_XP);
const full = (s) => (s.retry ? !!s.ok : s.xp >= worth(s));
/** The steps that stop you at a beacon with something on screen, and those of them that are scored. */
const STOPS = ['ask', 'order', 'calc', 'learn'];
const CHECKS = ['ask', 'order', 'calc'];
/** The course's modules are numbered through the days; a practical and the final check carry their own name. */
function tagOf(role, m, i) {
  if (!course()) return m.extra ? 'SIDE JOB' : `MISSION ${String(i + 1).padStart(2, '0')}`;
  if (m.kind === 'sweep') return tr`PRACTICAL`;
  if (role.id === 'final') return tr`FINAL CHECK`;
  const all = ROLES.flatMap((r) => r.missions).filter((x) => x.kind !== 'sweep');
  return tr`MODULE ${String(all.indexOf(m) + 1).padStart(2, '0')}`;
}
const courseDone = () => course() && ROLES.every(dayDone);
/** What follows a passed job: the next one, or in the course the next day once this one is complete. */
function nextUp(x) {
  if (!x?.pass || x.extra) return null;
  if (x.mission + 1 < missionsOf(ROLES[x.role]).length) return { role: x.role, mission: x.mission + 1 };
  return course() && x.role + 1 < ROLES.length && dayDone(ROLES[x.role]) ? { role: x.role + 1, mission: 0 } : null;
}

/* ---------------------------------------------------------------- sound */

function audio() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    const ac = G.ac || (G.ac = new AC());
    if (ac.state === 'suspended') ac.resume();
    return ac;
  } catch { return null; }
}
/** The soundtrack (music.js): on unless it was switched off. It waits, like the cues, for a click or a key. */
const music = createMusic(() => G.ac || null);
function tune() { if (S.music !== false && G.state !== 'off') { audio(); music.start(); } else music.stop(); }

/** Short synthesised cues. Nothing is loaded; the first one waits for a click or a key. */
function sfx(name) {
  if (!S.sound) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ac = audio(); if (!ac) return;
    const notes = {
      tick: [[880, 0, 0.05, 'square']],
      ok: [[660, 0, 0.09, 'triangle'], [990, 0.08, 0.14, 'triangle']],
      bad: [[196, 0, 0.16, 'sawtooth'], [147, 0.12, 0.2, 'sawtooth']],
      start: [[392, 0, 0.1, 'triangle'], [523, 0.1, 0.1, 'triangle'], [784, 0.2, 0.22, 'triangle']],
      win: [[523, 0, 0.12, 'triangle'], [659, 0.11, 0.12, 'triangle'], [784, 0.22, 0.12, 'triangle'], [1047, 0.33, 0.34, 'triangle']],
      fail: [[392, 0, 0.16, 'triangle'], [330, 0.15, 0.16, 'triangle'], [262, 0.3, 0.32, 'triangle']],
    }[name] || [];
    for (const [freq, at, len, type] of notes) {
      const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at;
      o.type = type; o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.07, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len + 0.03);
    }
  } catch { /* no audio: the game is the same without it */ }
}

/* ------------------------------------------------------------ interface */

function build() {
  if (G.el) return;
  const el = document.createElement('div');
  el.className = 'nocap';
  el.hidden = true;
  el.innerHTML = '<div class="nocap-fx" aria-hidden="true"></div><div class="nocap-view"></div>';
  el.addEventListener('click', onClick);
  el.addEventListener('submit', onSubmit);
  document.body.appendChild(el);
  G.el = el; G.view = $('.nocap-view', el);

  const hud = document.createElement('div');
  hud.className = 'nocap-hud';
  hud.hidden = true;
  hud.innerHTML = `
    <div class="nh-obj"><span class="nh-chip"></span><b class="nh-say"></b><small class="nh-sub"></small><ol class="nh-list" aria-label="Job steps"></ol><p class="nh-side" hidden></p><div class="nh-pips" aria-hidden="true"></div></div>
    <div class="nh-top"><span class="nh-env"></span><span class="nh-clock">0:00</span><span class="nh-xp">0 XP</span></div>
    <div class="nh-arrow" aria-hidden="true" hidden><svg viewBox="0 0 24 24"><path d="M12 3l7 16-7-4-7 4z"/></svg></div>
    <div class="nh-banner" aria-hidden="true" hidden><span></span><b></b></div>
    <div class="nh-pop" role="status" aria-live="polite"></div>
    <div class="nh-aim" aria-hidden="true"></div>
    <div class="nh-talk" role="status" aria-live="polite" hidden><b></b><p></p><small><kbd>Enter</kbd> <span data-w="next">next</span></small></div>
    <div class="nh-prompt" hidden><span class="nh-prompt-text"></span><i><u></u></i></div>
    <button type="button" class="nh-act" hidden>HOLD</button>
    <div class="nh-btns"><button type="button" data-g="hint"><span data-w="Hint">Hint</span><kbd>H</kbd></button><button type="button" data-g="guide"><span data-w="Guide">Guide</span><kbd>N</kbd></button><button type="button" data-g="view"><span data-w="View">View</span><kbd>V</kbd></button><button type="button" data-g="pause"><span data-w="Pause">Pause</span><kbd>Esc</kbd></button></div>`;
  hud.addEventListener('click', onClick);
  const act = $('.nh-act', hud);
  const press = (down) => (e) => { if (act.dataset.mode !== 'hold') return; e.preventDefault(); G.holding = down; };
  act.addEventListener('click', () => { if (act.dataset.mode === 'tag') walk()?.act('inspect'); else if (act.dataset.mode === 'use') window.mtrSim?.use?.(); act.blur(); });
  act.addEventListener('pointerdown', press(true));
  for (const type of ['pointerup', 'pointercancel', 'pointerleave']) act.addEventListener(type, press(false));
  $('.stage').appendChild(hud);
  G.hud = hud;
  hudWords();
}

/** The HUD's fixed words, in the language of the game that is open. */
function hudWords() { for (const el of G.hud?.querySelectorAll('[data-w]') || []) el.textContent = tr(el.dataset.w); }

/* Walk mode (tools/mtr-drilltech-walk) speaks English. While the course is in Malay its two touch buttons are
   relabelled, and its few messages are put into Malay as they appear; both go back when the game closes. */
function walkWords(on) {
  for (const [k, w] of [['jump', 'Jump'], ['run', 'Run']]) { const b = document.querySelector('.crew-hud .walk-touch[data-walk="' + k + '"]'); if (b) b.textContent = (on && malay() && MS.walk[w]) || w; }
  const el = document.getElementById('walk-msg');
  if (!el || el.dataset.ms) return;
  el.dataset.ms = '1';
  new MutationObserver(() => {
    if (!malay() || G.state === 'off') return;
    const s = el.textContent, m = s.match(/^(Up|Down) to elevation (.+)$/);
    const ms = m ? MS.walk[m[1]]?.replace('{}', m[2]) : MS.walk[s];
    if (ms && ms !== s) el.textContent = ms;
  }).observe(el, { childList: true, characterData: true, subtree: true });
}

/** The course's language, chosen on its title page and kept for the next visit. */
const langView = () => `<div class="nc-lang" role="group" aria-label="Language / Bahasa">${[['en', 'English'], ['ms', 'Bahasa Melayu']].map(([id, name]) => `<button type="button" data-g-lang="${id}" class="${(malay() ? 'ms' : 'en') === id ? 'on' : ''}" aria-pressed="${(malay() ? 'ms' : 'en') === id}">${name}</button>`).join('')}</div>`;
async function setLang(id) {
  if (!course() || (id !== 'ms' && id !== 'en')) return false;
  if (id === 'ms' && !(await loadMalay())) return false;
  if (!course() || G.state !== 'title') return false;   // only between jobs: a job in play keeps the words it started with
  LANG = id;
  try { localStorage.setItem('mtr-lang', id); } catch { /* kept for this visit only */ }
  useCampaign(C.id);
  G.result = null;
  sfx('tick'); render();
  return true;
}

function setState(state) {
  G.state = state;
  const playing = state === 'play' || state === 'ask' || state === 'learn' || state === 'card' || state === 'pause';
  document.body.classList.toggle('nocap-play', playing);
  music.mood(playing ? 'job' : 'menu'); tune();
  G.el.dataset.state = state; G.el.dataset.camp = G.hud.dataset.camp = C.id; G.el.dataset.lang = malay() ? 'ms' : 'en';
  walkWords(state !== 'off');
  G.el.hidden = state === 'off';
  G.hud.hidden = !playing;
  if (state !== 'play') { G.holding = false; walk()?.clearKeys?.(); document.exitPointerLock?.(); }
  // Between jobs the unit sits at dusk; a job brings its own time of day and weather.
  if (!playing && state !== 'off') window.mtrSim?.time('dusk');
  render();
}

function render() {
  const html = { title: titleView, select: selectView, brief: briefView, ask: askView, learn: learnView, record: recordView, card: cardView, pause: pauseView, result: resultView }[G.state]?.() ?? '';
  G.view.innerHTML = html;
  if (G.state === 'title' && course()) mountHero(); else dropHero();
  if (G.state === 'card') mountPart();
  if (G.state === 'select') shootBoard();
  if (G.state === 'brief' && course()) warmStills();
  // A question takes the focus itself, not its first option: Enter must not answer by accident.
  (G.view.querySelector('[data-focus]') || G.view.querySelector('button'))?.focus({ preventScroll: true });
}

/* --------------------------------------------------------------- course */

const stepsIn = (kinds) => ROLES.reduce((n, r) => n + r.missions.reduce((k, m) => k + (m.steps || []).filter((s) => kinds.includes(s.k)).length, 0), 0);

function courseTitle() {
  const days = ROLES.filter((r) => r.id !== 'final'), modules = days.flatMap((r) => r.missions).filter((m) => m.kind !== 'sweep');
  const done = ROLES.reduce((n, r) => n + passedCount(r), 0), all = ROLES.reduce((n, r) => n + r.missions.length, 0);
  return `<section class="nc-title nc-course">
    <div class="nc-hero" aria-hidden="true"></div>
    <p class="nc-pre">${tr`MTR DRILLTECH PRESENTS`}</p>
    <h1 class="nc-logo" aria-label="${esc(GAME.name)}"><span>INTRO TO</span><span>OIL &amp; GAS</span></h1>
    <p class="nc-eyebrow">${esc(GAME.eyebrow)} · ${tr`LEARN IT ON THE RIG`}</p>
    <p class="nc-tag">${esc(GAME.tagline)}</p>
    ${langView()}
    <button type="button" class="nc-start" data-g="crew" data-focus>${done ? tr`CONTINUE` : tr`PRESS START`}</button>
    <p class="nc-how">${tr`${days.length} days · ${modules.length} modules · ${stepsIn(['learn'])} briefings · ${stepsIn(CHECKS)} checks`}${done ? ` · ${tr`${done} of ${all} passed`}` : ''}</p>
    <div class="nc-foot"><button type="button" data-g="record">${tr`Course record`}</button><button type="button" data-g="sound">${tr`Sound`}: ${S.sound ? tr`on` : tr`off`}</button><button type="button" data-g="music">${tr`Music`}: ${S.music !== false ? tr`on` : tr`off`}</button><button type="button" data-g="other">${tr`Also`}: HWU &#215; GAMING</button>${gameOnly() ? '' : `<button type="button" data-g="exit">${tr`Exit to the explorer`}</button>`}${player() ? `<button type="button" data-g="signout">${tr`Sign out`}</button>` : ''}</div>
    ${player() ? `<p class="nc-player">${tr`PLAYER`} <b>${esc(player())}</b></p>` : ''}
    <p class="nc-note">${esc(NOTE)}</p>
  </section>`;
}

function courseBrief() {
  const role = ROLES[G.role], m = jobsOf(role)[G.pick], sweep = m.kind === 'sweep', final = role.id === 'final';
  const rules = sweep ? `
      <li><b>${tr`FIND`}</b><span>${tr`${m.count} loose items are somewhere on the unit: in the work basket, on the stairs, at the deck edge.`}</span></li>
      <li><b>${tr`TAG`}</b><span>${tr`Aim at one and press <kbd>E</kbd>. Each one ends on a card: why it is a risk, and the control.`}</span></li>
      <li><b>${tr`CHECK`}</b><span>${tr`Some things are secured, as they should be. Tagging one of those as loose costs XP.`}</span></li>
      <li><b>${tr`HINT`}</b><span>${tr`<kbd>H</kbd> puts a beacon on the nearest one. That item is then worth 40 XP.`}</span></li>` : `
      ${final ? '' : `<li><b>${tr`BRIEFING`}</b><span>${tr`Walk to the amber beam. The crew at that station brief you: read it, then carry on.`}</span></li>`}
      <li><b>${tr`CHECK`}</b><span>${final ? tr`Walk to the amber beam and answer: a question, steps to put in order, or a sum. The clock stops while you answer.` : tr`After a briefing comes a check: a question, steps to put in order, or a sum. The clock stops while you answer.`}</span></li>
      <li><b>${tr`FIND`}</b><span>${tr`Some steps have no beacon. Find the equipment, aim at it and press <kbd>E</kbd>.`}</span></li>
      <li><b>${tr`AGAIN`}</b><span>${tr`A check you miss comes back once at the end, for ${AGAIN_XP} XP.`}</span></li>`;
  return `<section class="nc-card nc-brief">
    <span class="nc-kicker">${tagOf(role, m, G.pick)} · ${esc(role.short).toUpperCase()} · ${esc(role.nick).toUpperCase()}</span>
    <h2>${esc(m.title)}</h2>
    <p class="nc-sub">${esc(m.sub)}</p>
    <p class="nc-lead">${esc(m.lead)}</p>
    ${sweep || final ? '' : `<h3 class="nc-cover">${tr`This module covers`}</h3><ul class="nc-goals">${m.goals.map((g) => `<li>${esc(g)}</li>`).join('')}</ul>`}
    <ul class="nc-rules">${rules}
    </ul>
    <p class="nc-meta">${tr`${sweep ? m.count : m.steps.length} objectives · par ${clock(m.par)} · ${Math.round(PASS * 100)}% of the XP passes it · <kbd>N</kbd> guide · <kbd>Esc</kbd> pause`}</p>
    <footer><button type="button" class="primary" data-g="start" data-focus>${tr`LET'S GO`}</button><button type="button" data-g="crew">${tr`Back`}</button></footer>
  </section>`;
}

/** A briefing: who gives it and where, the points, a figure when there is one, and the one line to keep. */
function learnView() {
  const r = G.run, s = r.steps[r.i];
  return `<section class="nc-card nc-learn ${s.fig ? 'has-fig' : ''}">
    <span class="nc-kicker">${tr`BRIEFING · OBJECTIVE ${r.i + 1} OF ${r.steps.length}`}</span>
    <p class="nc-mentor"><b>${esc(MENTORS[s.at] || 'DECK LEAD')}</b><span>${tr`at the ${esc(nameOf(s.at))}`}</span></p>
    <h2>${esc(s.title)}</h2>
    <div class="nc-learn-body">${figure(s.fig, still)}<ul class="nc-points">${s.pts.map((p) => `<li>${esc(p)}</li>`).join('')}</ul></div>
    <p class="nc-short"><b>${tr`IN SHORT`}</b>${esc(s.short)}</p>
    <footer><button type="button" class="primary" data-g="learn-next" data-focus>${tr`Got it`}</button><span class="nc-part-hint">${tr`The clock is stopped`}<i> · <kbd>Enter</kbd></i></span></footer>
  </section>`;
}

function learnNext() {
  const r = G.run;
  if (!r || G.state !== 'learn' || !(r.read > 1)) return;   // not on the key that was still down from the walk
  const s = r.steps[r.i];
  s.xp = LEARN_XP; s.done = true; s.ok = true;
  sfx('tick');
  setState('play'); G.last = performance.now();
  pop(tr`Briefing taken: ${s.title}`, 'ok', `+${LEARN_XP} XP`);
  advance();
}

const kick = (r, s) => `${s.retry ? tr`ONE MORE GO` : tr`OBJECTIVE ${r.i + 1} OF ${r.steps.length}`} · ${esc(nameOf(s.at)).toUpperCase()}`;

/** What is said once a check is answered. */
function verdictOf(s) {
  if (s.retry) return s.ok ? tr`Got it. +${AGAIN_XP} XP` : tr`Not this time. The answer is below.`;
  if (s.xp >= STEP_XP) return tr`Clean. +${STEP_XP} XP`;
  if (s.xp > 0) return tr`There in the end. +${s.xp} XP`;
  return course() ? tr`Not the expected answer. It comes back at the end.` : 'Not the expected answer.';
}

/** Score a check. A second go scores nothing of its own: it puts the first one right. */
function settle(s, xp) {
  if (!s.retry) { s.xp = xp; return; }
  s.xp = 0; s.ok = xp > 0;
  if (xp > 0) { s.of.fixed = true; s.of.xp = Math.max(s.of.xp, AGAIN_XP); }
}

/** Steps to put in order: tap them first to last. Three wrong taps and the order is shown. */
function orderView(r, s) {
  const done = s.given != null;
  const items = s.shown.map((n, i) => {
    const at = s.picked.indexOf(n);
    return `<button type="button" data-g-order="${i}" class="${at >= 0 ? 'right' : s.miss === i ? 'wrong' : ''}" ${at >= 0 || done ? 'disabled' : ''}><kbd>${i + 1}</kbd><span>${esc(s.items[n])}</span><em>${at >= 0 ? at + 1 : ''}</em></button>`;
  }).join('');
  const verdict = !done ? `<p class="nc-meta ${s.misses ? 'bad' : ''}">${tr`Tap them in order, first to last.`} ${s.misses ? tr`${s.misses} wrong so far: a third shows the order.` : tr`The clock is stopped while you answer.`}</p>`
    : `<div class="nc-why ${s.ok ? 'ok' : s.xp ? 'part' : 'no'}"><b>${esc(verdictOf(s))}</b>${figure(['seq', s.items])}<p>${esc(s.why)}</p></div>
       <footer><button type="button" class="primary" data-g="next" data-focus>${tr`Continue`}</button></footer>`;
  return `<section class="nc-card nc-ask nc-order" ${done ? '' : 'tabindex="-1" data-focus'}>
    <span class="nc-kicker">${kick(r, s)}</span>
    <h2>${esc(s.q)}</h2>
    <div class="nc-options">${items}</div>${verdict}
  </section>`;
}

function pickOrder(i) {
  const r = G.run;
  if (!r || G.state !== 'ask') return;
  const s = r.steps[r.i];
  if (s.k !== 'order' || s.given != null || !(i >= 0 && i < s.shown.length)) return;
  const n = s.shown[i];
  if (s.picked.includes(n)) return;
  if (n === s.picked.length) { s.picked.push(n); s.miss = null; sfx('tick'); }
  else { s.misses += 1; s.miss = i; sfx('bad'); }
  const out = s.misses >= 3;
  if (out || s.picked.length === s.items.length) {
    s.given = 1; s.done = true; s.ok = !out && s.misses === 0;
    settle(s, out ? 0 : [STEP_XP, 65, 30][s.misses]);
    sfx(out ? 'bad' : 'ok');
  }
  render();
}

/** A sum: type the number. A wrong first answer gets one more try. */
function calcView(r, s) {
  const done = s.given != null;
  const body = !done
    ? `<form class="nc-calc" data-g-form="calc"><input name="code" inputmode="decimal" autocomplete="off" spellcheck="false" maxlength="12" placeholder="${tr`your answer`}" aria-label="${tr`Your answer, in ${esc(s.unit)}`}" data-focus><span>${esc(s.unit)}</span><button type="submit">${tr`Check`}</button></form>
       <p class="nc-meta ${s.tries ? 'bad' : ''}">${s.tries ? tr`Not ${esc(s.said)}. One more try: check the formula and the units.` : tr`Work it out and type the number. The clock is stopped while you answer.`}</p>`
    : `<div class="nc-why ${s.ok ? 'ok' : s.xp ? 'part' : 'no'}"><b>${esc(verdictOf(s))}</b><p class="nc-work">${esc(s.work)}</p></div>
       <footer><button type="button" class="primary" data-g="next" data-focus>${tr`Continue`}</button></footer>`;
  return `<section class="nc-card nc-ask nc-sum">
    <span class="nc-kicker">${kick(r, s)}</span>
    <h2>${esc(s.q)}</h2>${body}
  </section>`;
}

function submitCalc(text) {
  const r = G.run;
  if (!r || G.state !== 'ask') return;
  const s = r.steps[r.i];
  if (s.k !== 'calc' || s.given != null) return;
  const v = parseFloat(String(text ?? '').replace(/[^0-9.-]/g, ''));
  if (!Number.isFinite(v)) { sfx('tick'); return; }
  const right = Math.abs(v - s.answer) <= Math.abs(s.answer) * s.tol + 1e-9;
  s.said = String(text).trim().slice(0, 14);
  if (!right && !s.tries && !s.retry) { s.tries = 1; sfx('bad'); render(); return; }
  s.given = v; s.done = true; s.ok = right && !s.tries;
  settle(s, right ? (s.tries ? 60 : STEP_XP) : 0);
  sfx(right ? 'ok' : 'bad');
  render();
}

/** The course: checks that were missed come back once, after the last step, each at its own station. */
function again(r) {
  if (!course() || r.again) return false;
  r.again = true;
  const missed = r.steps.filter((s) => CHECKS.includes(s.k) && !s.skipped && s.xp === 0);
  for (const s of missed) r.steps.push(fresh({ ...s, retry: true, of: s, say: tr`Again: ${s.say.replace(/^[^:]+: /, '')}` }));
  if (missed.length) { banner(tr`ONE MORE GO`, tr`${missed.length} to put right`); sfx('start'); }
  return missed.length > 0;
}

const KIND = { learn: 'BRIEF', ask: 'CHECK', order: 'ORDER', calc: 'SUM', tag: 'TAG', hold: 'HOLD', loose: 'FOUND' };

function courseResult() {
  const x = G.result, role = ROLES[x.role];
  const up = nextUp(x), whole = x.pass && courseDone(), dayEnd = x.pass && dayDone(role);
  const review = x.steps.map((s) => {
    const label = s.k === 'learn' ? s.title : s.k === 'hold' ? s.act : s.q || s.say;
    const expected = s.k === 'ask' ? s.o[0] : s.k === 'calc' ? `${s.answer.toLocaleString('en')} ${s.unit}` : s.k === 'order' ? s.items.join(' > ') : '';
    const detail = CHECKS.includes(s.k) && !s.ok ? `<p><i>${s.fixed ? tr`Put right on the second go.` + ' ' : ''}${tr`Expected:`}</i> ${esc(expected)}</p><p>${esc(s.k === 'calc' ? s.work : s.why)}</p>`
      : s.k === 'tag' && (s.strikes || s.hinted) ? `<p>${s.strikes ? (s.strikes > 1 ? tr`${s.strikes} wrong tags` : tr`${s.strikes} wrong tag`) : ''}${s.strikes && s.hinted ? ', ' : ''}${s.hinted ? tr`hint used` : ''}. ${tr`It is the ${esc(nameOf(s.at))}.`}</p>` : s.k === 'loose' && s.hinted ? `<p>${tr`Found with a hint.`}</p>` : '';
    return `<li class="${full(s) ? 'ok' : s.xp > 0 ? 'part' : 'no'}"><span>${tr(KIND[s.k] || '')}</span><div><b>${esc(label)}</b>${detail}</div><em>+${s.xp}</em></li>`;
  }).join('');
  const stats = x.sweep
    ? `<div><b>${x.clean}/${x.tags}</b><span>${tr`found without a hint`}</span></div><div><b>${x.wrong}</b><span>${tr`secured items tagged`}</span></div>`
    : `<div><b>${x.right}/${x.asked}</b><span>${tr`right first time`}${x.fixed ? ` · ${tr`${x.fixed} put right`}` : ''}</span></div><div><b>${x.learned}</b><span>${tr`briefings taken`}</span></div>`;
  return `<section class="nc-card nc-result ${x.pass ? 'pass' : 'fail'}">
    <div class="nc-grade" aria-label="${tr`Grade ${x.grade}`}">${x.grade}</div>
    <span class="nc-kicker">${esc(role.short).toUpperCase()} · ${tagOf(role, missionsOf(role)[x.mission], x.mission)}</span>
    <h2>${x.pass ? (whole ? tr`Course complete` : dayEnd ? tr`${esc(role.short)} complete` : x.sweep ? tr`Deck is clear` : tr`Module passed`) : tr`Run it back`}</h2>
    <p class="nc-sub">${esc(x.title)}${x.pass ? (whole ? tr`: every objective of the course is covered` : '') : tr`: ${Math.round(PASS * 100)}% of the XP is needed to pass`}</p>
    <div class="nc-stats"><div><b>${x.xp}</b><span>${tr`of ${x.max} XP`}</span></div><div><b>${clock(x.time)}</b><span>par ${clock(x.par)}${x.bonus ? ' · +' + x.bonus + ' XP' : ''}</span></div>${stats}</div>
    ${x.overboard ? `<p class="nc-meta">${x.overboard > 1 ? tr`Overboard ${x.overboard} times: -${x.overboard * 50} XP. Stay inside the handrails.` : tr`Overboard ${x.overboard} time: -${x.overboard * 50} XP. Stay inside the handrails.`}</p>` : ''}
    ${x.skipped ? `<p class="nc-meta">${x.skipped > 1 ? tr`${x.skipped} steps could not be reached on this model and did not count.` : tr`${x.skipped} step could not be reached on this model and did not count.`}</p>` : ''}
    <ol class="nc-review">${review}</ol>
    <p class="nc-note">${esc(NOTE)}</p>
    <footer>${up ? `<button type="button" class="primary" data-g="next-mission" data-focus>${up.role !== x.role ? tr`On to ${esc(ROLES[up.role].short)}` : tr`Next module`}</button>` : whole ? `<button type="button" class="primary" data-g="record" data-focus>${tr`Course record`}</button>` : ''}<button type="button" class="${up || whole ? '' : 'primary'}" data-g="restart" ${up || whole ? '' : 'data-focus'}>${x.pass ? tr`Play it again` : tr`Run it back`}</button><button type="button" data-g="crew">${tr`Back to the course`}</button></footer>
  </section>`;
}

/** Every objective of the course, by day and module, ticked when its module is passed. */
function recordView() {
  const all = ROLES.reduce((n, r) => n + r.missions.length, 0), done = ROLES.reduce((n, r) => n + passedCount(r), 0);
  const goals = ROLES.flatMap((r) => r.missions.flatMap((m, i) => m.goals.map(() => passed(r, i))));
  const got = goals.filter(Boolean).length, whole = courseDone();
  const days = ROLES.map((r) => {
    const rows = r.missions.map((m, i) => {
      const b = bestOf(r, m), ok = passed(r, i);
      return `<li class="${ok ? 'ok' : b ? 'part' : ''}"><div><span>${tagOf(r, m, i)}</span><b>${esc(m.title)}</b><em>${b ? `${grade(b.pct)} · ${Math.round(b.pct * 100)}%` : tr`NOT YET`}</em></div><ul>${m.goals.map((g) => `<li>${esc(g)}</li>`).join('')}</ul></li>`;
    }).join('');
    return `<section class="${dayDone(r) ? 'ok' : ''}"><h3><span>${esc(r.short)}</span>${esc(r.name)}<em>${dayDone(r) ? tr`COMPLETE` : tr`${passedCount(r)} of ${r.missions.length}`}</em></h3><ol>${rows}</ol></section>`;
  }).join('');
  return `<section class="nc-card nc-record ${whole ? 'whole' : ''}">
    <span class="nc-kicker">${tr`COURSE RECORD`}${player() ? ` · ${esc(player())}` : ''}</span>
    <h2>${whole ? tr`All objectives covered` : tr`${got} of ${goals.length} objectives covered`}</h2>
    <p class="nc-sub">${whole ? (S.doneAt ? tr`Every module and the final check passed on ${esc(S.doneAt)}.` : tr`Every module and the final check passed.`) : tr`${done} of ${all} modules passed. An objective is covered when its module is passed at ${Math.round(PASS * 100)}% or better.`}</p>
    <div class="nc-meter" role="img" aria-label="${tr`${got} of ${goals.length} objectives covered`}"><i style="width:${((100 * got) / goals.length).toFixed(1)}%"></i></div>
    <div class="nc-days">${days}</div>
    <p class="nc-note">${tr`This record is kept in this browser, on this device. It is a record of play, not a certificate.`} ${esc(NOTE)}</p>
    <footer><button type="button" class="primary" data-g="record-back" data-focus>${tr`Back`}</button></footer>
  </section>`;
}

function titleView() {
  if (course()) return courseTitle();
  return `<section class="nc-title">
    <p class="nc-pre">MTR DRILLTECH PRESENTS</p>
    <h1 class="nc-logo" aria-label="${esc(GAME.name)}"><span>HWU<i>&#215;</i></span><span>GAMING</span></h1>
    <p class="nc-eyebrow">${esc(GAME.eyebrow)} · PLUG AND ABANDON</p>
    <p class="nc-tag">${esc(GAME.tagline)}</p>
    <button type="button" class="nc-start" data-g="crew" data-focus>PRESS START</button>
    <p class="nc-how">${ROLES.length} crew positions · ${ROLES.length * 3} missions · one well to seal</p>
    <div class="nc-foot"><button type="button" data-g="sound">Sound: ${S.sound ? 'on' : 'off'}</button><button type="button" data-g="music">Music: ${S.music !== false ? 'on' : 'off'}</button><button type="button" data-g="other">Also: Intro to Oil &amp; Gas</button>${gameOnly() ? '' : '<button type="button" data-g="exit">Exit to the explorer</button>'}${player() ? '<button type="button" data-g="signout">Sign out</button>' : ''}</div>
    ${player() ? `<p class="nc-player">PLAYER <b>${esc(player())}</b></p>` : ''}
    <p class="nc-note">${esc(NOTE)}</p>
  </section>`;
}

/* Lesson pictures: stills of small 3D models (scenes3d.js), taken when first needed and kept for the visit.
   A device with no second 3D context gets the flat drawings instead. */
const STILLS = new Map();
let studio = null, studioOff = 0;
function still(name) {
  if (STILLS.has(name)) return STILLS.get(name);
  const T = kit()?.THREE;
  if (!T) return null;
  let s = null;
  try { studio ||= createStudio(T); s = studio?.shot(name, matchMedia('(pointer: coarse)').matches ? 680 : 900) || null; } catch { s = null; }
  STILLS.set(name, s);
  clearTimeout(studioOff);
  studioOff = setTimeout(() => { studio?.dispose(); studio = null; }, 5000);
  return s;
}
/** The stills a job will show, taken while its briefing page is up, so no card waits for one. */
function warmStills() {
  const names = new Set();
  for (const s of jobsOf(ROLES[G.role])[G.pick]?.steps || []) {
    const f = s.fig;
    if (Array.isArray(f) && ['trap', 'curve', 'kill'].includes(f[0])) names.add(f[0] === 'kill' ? 'kill-' + f[1] : f[0]);
  }
  let i = 0;
  for (const name of names) if (!STILLS.has(name)) setTimeout(() => { if (G.state !== 'off') still(name); }, 350 + 120 * i++);
}

/* The day board: pictures beside the day's list. The unit and its assemblies are stills taken from the
   model itself, once, off screen (a live view each would be too much); the diagrams are the course's own. */
const SHOTS = new Map();   // what to show -> image address; '' when no still could be taken
let shooter = null;
const shotKey = (b) => (b.rig ? 'rig' : b.at);
const shotsOf = (role) => (role.board || []).filter((b) => !b.fig).map(shotKey);

function boardView(role) {
  const cards = (role.board || []).map((b) => {
    if (b.fig) return `<div class="nc-pic is-fig">${figure(b.fig, still)}<span class="nc-cap"><i>DIAGRAM</i><b>${esc(b.cap)}</b></span></div>`;
    const key = shotKey(b), src = SHOTS.get(key), cap = b.cap || nameOf(b.at);
    if (src === '') return '';
    return `<div class="nc-pic is-3d ${src ? 'ready' : ''}" data-shot="${esc(key)}"><img alt="${tr`${esc(cap)}, from the 3D model`}" ${src ? `src="${src}"` : ''}><span class="nc-cap"><i>3D</i><b>${esc(cap)}</b></span></div>`;
  }).join('');
  return cards ? `<div class="nc-show" aria-label="${tr`Pictures for ${esc(role.short)}`}">${cards}</div>` : '';
}

function shootBoard() {
  // The game's own kit (pump, accumulator...) is stood on the deck a moment after the game opens: the unit's own parts go first.
  const can = (k) => !SHOTS.has(k) && (world.state?.placed || !k.startsWith('x-'));
  const left = () => [...shotsOf(ROLES[G.role]), ...ROLES.flatMap(shotsOf)].filter((k) => !SHOTS.has(k));
  const next = () => left().find(can);
  if (shooter || !kit() || !left().length) return;
  let view = null;
  try { view = createPartView(viewKit()); } catch { /* no second 3D context on this device */ }
  if (!view) { for (const k of ROLES.flatMap(shotsOf)) SHOTS.set(k, ''); for (const el of G.view.querySelectorAll('[data-shot]')) el.remove(); return; }
  shooter = view;
  const small = matchMedia('(pointer: coarse)').matches;
  let waits = 0;
  const step = () => {
    if (shooter !== view) return;   // a new scene took it away
    if (G.state === 'select' && !next() && left().length && ++waits < 50) return void setTimeout(step, 300);   // waiting for the kit
    const key = G.state === 'select' ? next() || left()[0] : null;
    if (!key) { view.dispose(); shooter = null; return; }
    let src = '';
    try {
      const rig = key === 'rig';
      if (view.show(rig ? kit().components.map((c) => c.id) : key, { lines: !rig })) src = view.shot(small ? 440 : 600, small ? 330 : 450, rig ? { yaw: -0.6, tilt: 0.2, zoom: 0.76 } : {});
    } catch { /* this one stays without a picture */ }
    SHOTS.set(key, src);
    for (const el of G.view.querySelectorAll('[data-shot]')) {
      if (el.dataset.shot !== key) continue;
      if (src) { el.querySelector('img').src = src; el.classList.add('ready'); } else el.remove();
    }
    setTimeout(step, 60);
  };
  setTimeout(step, 300);
}

function selectView() {
  const role = ROLES[G.role], list = jobsOf(role);
  const roster = ROLES.map((r, i) => `<button type="button" role="option" aria-selected="${i === G.role}" class="${i === G.role ? 'on' : ''} ${roleOpen(r) ? '' : 'shut'}" data-g-role="${i}">
      <i>${String(i + 1).padStart(2, '0')}</i><span><b>${esc(r.short)}</b><small>${esc(SQUADS[r.squad])}</small></span>
      <em aria-label="${tr`${passedCount(r)} of ${missionsOf(r).length} passed`}">${missionsOf(r).map((_, n) => `<u class="${passed(r, n) ? 'ok' : ''}"></u>`).join('')}</em>
    </button>`).join('');
  const rows = list.map((m, i) => {
    const b = bestOf(role, m), open = unlocked(role, i);
    const status = !open ? tr`LOCKED` : b ? `${grade(b.pct)} · ${b.xp} XP` : tr`NEW`;
    return `<button type="button" class="${i === G.pick ? 'on' : ''} ${open ? '' : 'locked'} ${b && b.pct >= PASS ? 'done' : ''}" data-g-mission="${i}" ${open ? '' : 'disabled'}>
      <i>${String(i + 1).padStart(2, '0')}</i><span><b>${esc(m.title)}</b><small>${m.extra ? '<u>SIDE JOB</u> ' : course() ? `<u>${tagOf(role, m, i)}</u> ` : ''}${esc(i === 0 && DAY_ONE ? 'Induction: every character starts here' : m.sub)}</small></span><em>${status}</em></button>`;
  }).join('');
  const m = list[G.pick];
  return `<section class="nc-select">
    <header class="nc-bar"><button type="button" data-g="title" aria-label="${tr`Back to the title`}">&#8592;</button><div><span>${esc(GAME.name)} · ${esc(GAME.eyebrow)}</span><b>${course() ? tr`Pick your day` : 'Pick your character'}</b></div>${course() ? `<button type="button" class="nc-more" data-g="record">${tr`Course record`}</button>` : ''}</header>
    <div class="nc-roster" role="listbox" aria-label="Crew positions">${roster}</div>
    ${boardView(role)}
    <aside class="nc-role" style="--role:${esc(role.outfit.vest)}">
      <span class="nc-squad">${esc(course() ? role.short.toUpperCase() : SQUADS[role.squad])} · ${course() ? tr`${passedCount(role)} of ${list.length} passed` : RANKS[passedCount(role)]} · ${xpOf(role)} XP</span>
      <h2>${esc(role.nick)}</h2>
      <p class="nc-name">${esc(role.name)}</p>
      <p class="nc-line">${esc(role.line)}</p>
      ${course() ? `<p class="nc-can">${role.id === 'final' ? tr`In this check you will:` : tr`By the end of this day you can:`}</p>` : ''}<ul class="nc-does">${role.does.map((d) => `<li>${esc(d)}</li>`).join('')}</ul>
      <div class="nc-missions">${rows}</div>
      ${roleOpen(role) ? `<button type="button" class="nc-go" data-g="brief" data-focus>${course() ? tr`START` : 'LOCK IN'}<small>${esc(m.title)}</small></button>` : `<p class="nc-shut">${tr`Pass every module of ${esc(ROLES[G.role - 1].short)} to open this one.`}</p>`}
      <p class="nc-keys"><kbd>&#8593;</kbd><kbd>&#8595;</kbd> ${course() ? tr`day` : 'character'} · <kbd>1</kbd>–<kbd>${list.length}</kbd> ${tr`job`} · <kbd>Enter</kbd> ${tr`lock in`}</p>
    </aside>
  </section>`;
}

/* A race is one job played by two people on the same draw; its code carries the character, the job and the seed. */
const B36 = (n) => n.toString(36).toUpperCase();
const checkOf = (text) => B36([...text].reduce((a, c, i) => (a + c.charCodeAt(0) * (i + 7)) % 36, 0));
const raceCode = (role, job, seed) => { const body = 'R' + B36((seed * 8 + job) * 16 + role); return body + checkOf(body); };
function readRace(text) {
  const t = String(text || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (t.length < 3 || t[0] !== 'R' || checkOf(t.slice(0, -1)) !== t.slice(-1)) return null;
  const n = parseInt(t.slice(1, -1), 36);
  if (!Number.isFinite(n)) return null;
  const role = n % 16, job = Math.floor(n / 16) % 8, seed = Math.floor(n / 128);
  return role < ROLES.length && job < jobsOf(ROLES[role]).length ? { role, job, seed, code: t } : null;
}
/** What a finished race run is sent back as: the race, then time, XP and pass or not. */
function resultCode(race, x) {
  const pay = B36((Math.min(5999, Math.round(x.time)) * 512 + Math.min(511, Math.round(x.xp / 5))) * 2 + (x.pass ? 1 : 0));
  return race.code + '-' + pay + checkOf(race.code + pay);
}
function readResult(text) {
  const [a, b] = String(text || '').toUpperCase().replace(/[^A-Z0-9-]/g, '').split('-');
  const race = readRace(a);
  if (!race || !b || b.length < 2 || checkOf(race.code + b.slice(0, -1)) !== b.slice(-1)) return null;
  const n = parseInt(b.slice(0, -1), 36);
  return Number.isFinite(n) ? { race, pass: n % 2 === 1, xp: (Math.floor(n / 2) % 512) * 5, time: Math.floor(n / 1024) } : null;
}
/** 1 when my run beats theirs, -1 when it loses: a pass beats a fail, then the faster pass, then the XP. */
function versus(me, them) {
  if (me.pass !== them.pass) return me.pass ? 1 : -1;
  const mine = Math.min(5999, Math.round(me.time));
  if (me.pass && mine !== them.time) return mine < them.time ? 1 : -1;
  return Math.sign(Math.round(me.xp / 5) * 5 - them.xp);
}
const rngOf = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

function raceView() {
  const r = G.race;
  return r
    ? `<div class="nc-race on"><b>RACE</b><code>${esc(r.code)}</code><button type="button" data-g="race-copy">${G.copied === 'race' ? 'Copied' : 'Copy'}</button><button type="button" data-g="race-off">Leave the race</button>
        <p>Send this code to your rival. They enter it here and get the same character, the same job and the same draw. Each plays on their own device; the fastest pass wins.</p></div>`
    : `<div class="nc-race"><b>RACE A FRIEND</b><button type="button" data-g="race-new">Make a race code</button>
        <form data-g-form="race-join"><input name="code" autocomplete="off" spellcheck="false" maxlength="14" placeholder="or enter a code" aria-label="Race code"><button type="submit">Join</button></form>
        ${G.raceMsg ? `<p class="bad">${esc(G.raceMsg)}</p>` : ''}</div>`;
}

function briefView() {
  if (course()) return courseBrief();
  const role = ROLES[G.role], m = jobsOf(role)[G.pick];
  const first = m === DAY_ONE, sweep = m.kind === 'sweep';
  const count = sweep ? m.count : first ? (S.inducted && !G.race ? DAY_ONE.short : DAY_ONE.full).reduce((a, b) => a + b, 0) : m.steps.length;
  const lead = sweep ? 'Anything loose at height is a dropped object waiting to happen. Walk the unit and find it before it falls.'
    : m.extra ? 'Five more pieces of equipment are on the unit: a power tong, a rotary table, a weight indicator, an accumulator unit and a fluid pump. Find each one, and know what it is for.'
    : first ? (S.inducted && !G.race ? 'Re-induction for a new character: a shorter draw from the same components and the same rules.' : 'Before anyone works on the unit: name the basic components, then show you know the everyday rules.')
    : esc(role.line);
  const rules = sweep ? `
      <li><b>FIND</b><span>${m.count} loose items are somewhere on the unit: in the work basket, on the stairs, at the deck edge.</span></li>
      <li><b>TAG</b><span>Aim at one and press <kbd>E</kbd>. Each one ends on a card: why it is a risk, and the control.</span></li>
      <li><b>CHECK</b><span>Some things are secured, as they should be. Tagging one of those as loose costs XP.</span></li>
      <li><b>HINT</b><span><kbd>H</kbd> puts a beacon on the nearest one. That item is then worth 40 XP.</span></li>` : `
      <li><b>TAG</b><span>No beacon. Find the equipment, aim at it and press <kbd>E</kbd>. A wrong tag costs XP.</span></li>
      <li><b>BEACON</b><span>Walk to the amber beam. Some stations ask a question; the clock stops while you answer.</span></li>
      <li><b>HOLD</b><span>At a check, hold <kbd>E</kbd> until the bar fills.</span></li>
      <li><b>CARD</b><span>Each objective ends on a card for that equipment: a 3D view and what it is for. The clock waits.</span></li>`;
  return `<section class="nc-card nc-brief">
    <span class="nc-kicker">${m.extra ? 'SIDE JOB' : `MISSION ${String(G.pick + 1).padStart(2, '0')}`} · ${esc(role.short).toUpperCase()}</span>
    <h2>${esc(m.title)}</h2>
    <p class="nc-sub">${esc(m.sub)}</p>
    <p class="nc-lead">${lead}</p>
    <ul class="nc-rules">${rules}
    </ul>
    <p class="nc-meta">${count} objectives · par ${clock(m.par)} · ${m.extra ? 'the crew are at their stations: aim at one and press <kbd>E</kbd> to talk' : `${Math.round(PASS * 100)}% of the XP unlocks the next mission`} · <kbd>H</kbd> hint · <kbd>Esc</kbd> pause</p>
    ${raceView()}
    <footer><button type="button" class="primary" data-g="start" data-focus>${G.race ? 'START THE RACE' : "LET'S GO"}</button><button type="button" data-g="crew">Back</button></footer>
  </section>`;
}

function askView() {
  const r = G.run, s = r.steps[r.i], a = s.given;
  if (s.k === 'order') return orderView(r, s);
  if (s.k === 'calc') return calcView(r, s);
  const options = s.opts.map((o, i) => `<button type="button" data-g-answer="${i}" class="${a == null ? '' : i === s.correct ? 'right' : i === a ? 'wrong' : ''}" ${a == null ? '' : 'disabled'}><kbd>${i + 1}</kbd><span>${esc(o)}</span></button>`).join('');
  const verdict = a == null ? `<p class="nc-meta">${tr`The clock is stopped while you answer.`}</p>`
    : `<div class="nc-why ${a === s.correct ? 'ok' : 'no'}"><b>${esc(verdictOf(s))}</b><p>${esc(s.why)}</p></div>
       <footer><button type="button" class="primary" data-g="next" data-focus>${tr`Continue`}</button></footer>`;
  return `<section class="nc-card nc-ask ${s.fig ? 'has-fig' : ''}" ${a == null ? 'tabindex="-1" data-focus' : ''}>
    <span class="nc-kicker">${kick(r, s)}</span>
    <h2>${esc(s.q)}</h2>${figure(s.fig, still)}
    <div class="nc-options">${options}</div>${verdict}
  </section>`;
}

/** How the explorer names the unit's systems. */
const SYSTEMS = { SS: 'Structure & Access', HY: 'Hydraulic Lift & Slips', WC: 'Well Control', PS: 'Hydraulic Power & Control', DS: 'Tubulars & Handling' };

/** What the card says was done, by kind of objective. */
const DID = { tag: 'TAGGED', ask: 'ANSWERED', hold: 'CHECK DONE', loose: 'LOOSE ITEM FOUND' };

/** After an objective: the assembly it was about on its own, and what its equipment record says. */
function cardView() {
  const k = G.card, r = G.run;
  const gain = k.xp > 0 ? `+${k.xp} XP${k.kind === 'tag' && k.clean ? ' · ' + tr`CLEAN` : ''}` : tr`NO XP`;
  const c = compOf(k.id) || { id: k.id, name: k.id };
  const chips = (list, cls = '') => (list?.length ? `<ul class="nc-chips ${cls}">${list.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '');
  const part = (head, body) => (body ? `<h3>${head}</h3>${body}` : '');
  const drawn = G.drawn || 'shaded';
  return `<section class="nc-card nc-part" aria-label="${esc(c.name)}">
    <div class="nc-part-view">
      <span class="nc-part-tag">${tr`3D VIEW`}<small>${tr`Drag to turn · scroll to zoom`}</small></span>
      <div class="nc-part-modes" role="group" aria-label="How the model is drawn"><button type="button" class="${drawn === 'shaded' ? 'on' : ''}" data-g-part="shaded">${tr`Model`}</button><button type="button" class="${drawn === 'lines' ? 'on' : ''}" data-g-part="lines">${tr`Line drawing`}</button></div>
      <p class="nc-part-foot">${tr`Illustrative model · generic training geometry`}</p>
    </div>
    <div class="nc-part-info">
      <div class="nc-part-text">
        <span class="nc-kicker">${tr(DID[k.kind] || 'DONE')} · ${tr`OBJECTIVE ${r.i + 1} OF ${r.steps.length}`}</span>
        <h2>${esc(c.name)}</h2>
        <p class="nc-part-id">${c.code ? `<code>${esc(c.code)}</code>` : ''}${SYSTEMS[c.system] ? `<span>${esc(tr(SYSTEMS[c.system]))}</span>` : ''}<b class="${k.xp > 0 ? '' : 'none'}">${gain}</b></p>
        ${part(k.kind === 'loose' ? tr`Why it is a risk` : tr`What it does`, c.summary && `<p class="lead">${esc(c.summary)}</p>`)}
        ${part(k.kind === 'loose' ? tr`The control` : tr`Engineering note`, c.engineering && `<p>${esc(c.engineering)}</p>`)}
        ${part(tr`Where it sits`, c.location && `<p>${esc(c.location)}</p>`)}
        ${part(tr`Watch out for`, chips(c.hazards, 'warn'))}
        ${part(tr`Works with`, chips((c.connections || []).map(nameOf)))}
        <p class="nc-note">${esc(NOTE)}</p>
      </div>
      <footer><button type="button" class="primary" data-g="card-next" data-focus>${tr`Continue`}</button><span class="nc-part-hint">${tr`The clock is stopped`}<i> · <kbd>Enter</kbd></i></span></footer>
    </div>
  </section>`;
}

/**
 * Put the 3D view into the card that was just drawn. One view serves every card of a visit:
 * its shaders are built once, and left idle between cards it costs the game nothing measurable.
 */
function mountPart() {
  const host = $('.nc-part-view', G.view);
  if (!host) return;
  if (!G.part) { try { G.part = createPartView(viewKit()); } catch { G.part = null; } }
  G.part?.mode(G.drawn || 'shaded');
  if (G.part?.show(G.card.id)) host.prepend(G.part.canvas);
  else host.classList.add('none');
}

function dropPart() { clearTimeout(G.warm); G.part?.dispose(); G.part = null; G.hero = false; }

/* The course's title page: the whole unit on its own, turning slowly, in place of the deck behind it.
   It borrows the card's 3D view, so the visit still holds one extra 3D context and not two.
   A device that gives none keeps the deck as its backdrop. */
const HERO_EASY = matchMedia('(pointer: coarse)').matches;   // phones draw it every other frame
function mountHero() {
  const host = $('.nc-hero', G.view);
  if (!host || !kit()) return;
  if (!G.part) { try { G.part = createPartView(viewKit()); } catch { G.part = null; } }
  if (!G.part) return;
  if (!G.hero) { G.part.mode('shaded'); G.hero = G.part.show(kit().components.map((c) => c.id), { lines: false }); G.heroT = 0; G.heroN = 0; }
  if (!G.hero) return;
  host.append(G.part.canvas);
  host.parentElement.classList.add('hero-on');
  layoutHero();
  clearTimeout(G.heroLay); G.heroLay = setTimeout(layoutHero, 700);   // once the fonts have settled
  // Drawn as soon as its shaders are ready, without waiting on the frame loop (which idles in a hidden or throttled tab).
  for (const ms of [120, 400, 900, 1700, 2600]) setTimeout(() => { if (G.hero && G.state === 'title') G.part?.frame(0); }, ms);
}
/** Where the unit goes: beside the words on a wide screen; above them where there is room; behind them, dimmed, on a phone. */
function layoutHero() {
  const sec = G.view && $('.nc-course', G.view);
  if (!sec || !G.hero || G.state !== 'title') return;
  const stack = innerWidth <= 1100 || innerWidth < innerHeight;
  sec.classList.toggle('hero-stack', stack);
  sec.classList.remove('hero-dim');
  sec.style.removeProperty('--hero-h');
  if (!stack) return;
  const first = [...sec.children].find((c) => !c.classList.contains('nc-hero'));
  const free = first.getBoundingClientRect().top - sec.getBoundingClientRect().top;
  if (free < 200) sec.classList.add('hero-dim'); else sec.style.setProperty('--hero-h', Math.round(free + 26) + 'px');
}
addEventListener('resize', () => { if (G.state === 'title' && G.hero) layoutHero(); });
function dropHero() { if (G.hero) { G.hero = false; G.part?.show([]); } }
function heroFrame(dt) {
  G.heroT += dt;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches, side = !$('.nc-course.hero-stack', G.view);
  G.part.turn(-0.6 + (still ? 0 : G.heroT * 0.085), side ? 0.2 : 0.22, side ? 0.8 : 0.78);
  if (HERO_EASY && (G.heroN = (G.heroN + 1) % 2)) return;
  G.part.frame(dt);
}

function partMode(name) {
  if (G.state !== 'card' || !G.part) return;
  const now = G.drawn = G.part.mode(name);
  for (const b of G.view.querySelectorAll('[data-g-part]')) b.classList.toggle('on', b.dataset.gPart === now);
}

/** The objective just finished ends on its card; the job moves on when the card is closed. */
function openCard(s) {
  removeBeacon(); walk().mark(null); window.mtrSim?.guide(null);
  G.card = { id: s.at, kind: s.k, xp: s.xp, clean: !!s.ok, fin: s.fin, t: 0 };
  setState('card');
}

function cardNext() {
  if (G.state !== 'card' || !G.run) return;
  const k = G.card, r = G.run;
  G.card = null;
  setState('play');
  G.last = performance.now();
  if (k.kind === 'loose') {
    // Picked up and made safe: the sweep goes on until nothing loose is left.
    pop(tr`${nameOf(k.id)}: made safe`, 'ok', `+${k.xp} XP`);
    r.i += 1;
    if (r.i >= r.steps.length) finish(); else paintHud();
    return;
  }
  if (k.kind === 'tag') pop(tr`${nameOf(k.id)}: tagged`, 'ok', `+${k.xp} XP${k.clean ? ' · ' + tr`CLEAN` : ''}`);
  else if (k.kind === 'hold') pop(k.fin || tr`Check done.`, 'ok', `+${k.xp} XP`);
  advance();
}

function pauseView() {
  return `<section class="nc-card nc-pause">
    <span class="nc-kicker">${tr`PAUSED`}</span><h2>${esc(G.run.m.title)}</h2>
    <footer class="stack"><button type="button" class="primary" data-g="resume" data-focus>${tr`Resume`}</button><button type="button" data-g="restart">${course() ? tr`Restart the module` : 'Restart the mission'}</button><button type="button" data-g="crew">${course() ? tr`Back to the course` : 'Back to the crew'}</button><button type="button" data-g="sound">${tr`Sound`}: ${S.sound ? tr`on` : tr`off`}</button><button type="button" data-g="music">${tr`Music`}: ${S.music !== false ? tr`on` : tr`off`}</button><button type="button" data-g="exit">${tr`Exit to the explorer`}</button></footer>
  </section>`;
}

function resultView() {
  if (course()) return courseResult();
  const x = G.result, role = ROLES[x.role], list = missionsOf(role);
  const hasNext = x.pass && !x.extra && x.mission + 1 < list.length;
  const review = x.steps.map((s) => {
    const label = s.k === 'ask' ? s.q : s.k === 'hold' ? s.act : s.say;
    const detail = s.k === 'ask' && !s.ok ? `<p><i>Expected:</i> ${esc(s.o[0])}</p><p>${esc(s.why)}</p>` : s.k === 'tag' && (s.strikes || s.hinted) ? `<p>${s.strikes ? s.strikes + ' wrong tag' + (s.strikes > 1 ? 's' : '') : ''}${s.strikes && s.hinted ? ', ' : ''}${s.hinted ? 'hint used' : ''}. It is the ${esc(nameOf(s.at))}.</p>` : s.k === 'loose' && s.hinted ? '<p>Found with a hint.</p>' : '';
    return `<li class="${s.xp >= STEP_XP ? 'ok' : s.xp > 0 ? 'part' : 'no'}"><span>${s.k === 'loose' ? 'FOUND' : s.k.toUpperCase()}</span><div><b>${esc(label)}</b>${detail}</div><em>+${s.xp}</em></li>`;
  }).join('');
  const lastOfAll = x.pass && !x.extra && x.mission === list.length - 1;
  const stats = x.sweep
    ? `<div><b>${x.clean}/${x.tags}</b><span>found without a hint</span></div><div><b>${x.wrong}</b><span>secured items tagged</span></div>`
    : `<div><b>${x.right}/${x.asked}</b><span>expected answers</span></div><div><b>${x.clean}/${x.tags}</b><span>clean tags</span></div>`;
  let race = '';
  if (x.race) {
    const v = G.versus, said = !v ? '' : v.error ? `<p class="bad">${esc(v.error)}</p>`
      : `<p class="${v.win > 0 ? 'win' : v.win < 0 ? 'bad' : ''}"><b>${v.win > 0 ? 'YOU WIN.' : v.win < 0 ? 'THEY WIN.' : 'A DRAW.'}</b> Rival: ${v.them.pass ? 'passed' : 'did not pass'} in ${clock(v.them.time)} with ${v.them.xp} XP. You: ${x.pass ? 'passed' : 'did not pass'} in ${clock(Math.round(x.time))} with ${x.xp} XP.</p>`;
    race = `<div class="nc-race on"><b>RACE ${esc(x.race.code)}</b><span>Your result code</span><code>${esc(x.race.result)}</code><button type="button" data-g="race-copy-result">${G.copied === 'result' ? 'Copied' : 'Copy'}</button>
      <form data-g-form="race-versus"><input name="code" autocomplete="off" spellcheck="false" maxlength="24" placeholder="Rival's result code" aria-label="Rival's result code"><button type="submit">Compare</button></form>${said}
      <p>Swap result codes with your rival. A pass beats a fail, then the faster time wins, then the XP. The codes are for friendly races: they are not proof of a score.</p></div>`;
  }
  return `<section class="nc-card nc-result ${x.pass ? 'pass' : 'fail'}">
    <div class="nc-grade" aria-label="Grade ${x.grade}">${x.grade}</div>
    <span class="nc-kicker">${esc(role.short).toUpperCase()} · ${x.extra ? 'SIDE JOB' : `MISSION ${String(x.mission + 1).padStart(2, '0')}`}</span>
    <h2>${x.pass ? (lastOfAll ? 'Well capped. GG.' : x.sweep ? 'Deck is clear' : 'Shift complete') : 'Run it back'}</h2>
    <p class="nc-sub">${esc(x.title)}${x.pass ? '' : `: ${Math.round(PASS * 100)}% of the XP is needed to ${x.extra ? 'pass' : 'move on'}`}</p>
    <div class="nc-stats"><div><b>${x.xp}</b><span>of ${x.max} XP</span></div><div><b>${clock(x.time)}</b><span>par ${clock(x.par)}${x.bonus ? ' · +' + x.bonus + ' XP' : ''}</span></div>${stats}</div>
    ${x.overboard ? `<p class="nc-meta">Overboard ${x.overboard} time${x.overboard > 1 ? 's' : ''}: -${x.overboard * 50} XP. Stay inside the handrails.</p>` : ''}
    ${race}
    <ol class="nc-review">${review}</ol>
    <p class="nc-note">${esc(NOTE)}</p>
    <footer>${hasNext ? '<button type="button" class="primary" data-g="next-mission" data-focus>Next mission</button>' : ''}<button type="button" class="${hasNext ? '' : 'primary'}" data-g="restart" ${hasNext ? '' : 'data-focus'}>${x.pass ? 'Play it again' : 'Run it back'}</button><button type="button" data-g="crew">Back to the crew</button></footer>
  </section>`;
}

/* ----------------------------------------------------------------- flow */

async function open(camp) {
  if (G.opening) return false;
  camp = homeCamp(CAMPS[camp] ? camp : campOfHash() || undefined);
  if (G.state !== 'off') {
    // Already open: nothing to do for the same game; the other one takes its place.
    if (camp === C.id) { if (location.hash !== HASH) history.replaceState(null, '', HASH); return false; }
    G.leaving = true; close(true); G.leaving = false;
  }
  useCampaign(camp);
  // The game is for signed-in players: a visitor whose session has ended signs in again first.
  const gate = window.mtrAccess;
  if (gate && !gate.session()) { location.replace(gate.base + 'login.html?next=' + encodeURIComponent(location.pathname + HASH)); return false; }
  G.opening = true;
  try {
    if (camp === 'intro' && LANG === 'ms' && !MS && await loadMalay()) useCampaign(camp);   // the course in Bahasa Melayu
    build();
    window.mtrSheets?.close?.();
    if (window.mtrBench?.active) window.mtrBench.close();
    if (window.mtrLive?.active) window.mtrLive.stop();
    window.mtrMissions?.stop();
    const { explorer } = await import('./app.js');
    window.mtrHub?.hide();
    if (kit()?.mode !== GAME.model) await explorer.setModel(GAME.model);
    for (let i = 0; i < 150 && kit()?.mode !== GAME.model; i++) await wait(100);
    if (kit()?.mode !== GAME.model) return false;
    document.body.classList.add('nocap-on');           // the stage takes the whole window
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    if (walk()?.active) walk().stop();
    walk()?.start();
    for (let i = 0; i < 100 && !walk()?.state; i++) await wait(100);
    const w = walk()?.state;
    if (!w) { document.body.classList.remove('nocap-on'); return false; }
    G.prev = { onKey: walk().onKey, onInspect: walk().onInspect, onOverboard: walk().onOverboard };
    walk().onKey = onKey; walk().onInspect = onInspect; walk().onOverboard = onOverboard;
    // The character stands with the unit behind, facing the camera.
    G.base = { x: w.x, y: w.y, z: w.z, face: w.yaw + Math.PI };
    G.role = Math.max(0, ROLES.findIndex((r) => r.id === S.last));
    if (course() && dayDone(ROLES[G.role])) G.role = Math.max(0, ROLES.findIndex((r) => !dayDone(r)));   // on to the day that is not finished
    G.pick = nextMission(ROLES[G.role]);
    walk().outfit(ROLES[G.role].outfit);
    if (S.gold) walk().outfit({ hat: GOLD_HAT });
    window.mtrSim?.outfit(ROLES[G.role].outfit);
    toBase();
    world.enter(kit(), G.base, ROLES[G.role].id);
    G.t = 0; G.last = performance.now();
    cancelAnimationFrame(G.raf); G.raf = requestAnimationFrame(frame);
    setState('title');
    if (location.hash !== HASH && !(HASH === '#gaming' && location.hash === '#nocap')) history.replaceState(null, '', HASH);
    return true;
  } finally { G.opening = false; }
}

function toBase() {
  const b = G.base;
  walk().put({ x: b.x, y: b.y, z: b.z }, b.face);
  walk().pose({ face: b.face, yaw: b.face, shoulder: 0, first: false });
  G.show = { face: b.face };
}

function close(keepAddress) {
  if (G.state === 'off') return;
  cancelAnimationFrame(G.raf);
  removeBeacon();
  G.run = null; G.card = null; G.race = null;
  dropPart(); world.leave(); music.stop();
  const w = walk();
  if (w) {
    if (G.prev) { w.onKey = G.prev.onKey; w.onInspect = G.prev.onInspect; w.onOverboard = G.prev.onOverboard; }
    w.pose?.({ dist: null, shoulder: null }); w.mark?.(null);
    w.outfit?.(null);
    if (w.active) w.stop();
  }
  G.prev = null;
  setState('off');
  document.body.classList.remove('nocap-on', 'nocap-play');
  // A game pass has nowhere else to go: whatever closed the game, it comes straight back.
  if (gameOnly() && !G.leaving) { setTimeout(() => open(C.id), 0); return; }
  if (!keepAddress) window.mtrHub?.show('home');
}

function pickRole(i) {
  G.role = (i + ROLES.length) % ROLES.length;
  const role = ROLES[G.role];
  G.pick = nextMission(role);
  S.last = role.id; save(); world.role(role.id);
  walk()?.outfit(role.outfit);
  if (S.gold) walk()?.outfit({ hat: GOLD_HAT });
  window.mtrSim?.outfit(role.outfit);
  sfx('tick');
  if (G.state === 'select') { render(); $('.nc-roster .on', G.view)?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
}
function pickMission(i) {
  const role = ROLES[G.role];
  if (i < 0 || i >= jobsOf(role).length || !unlocked(role, i)) { sfx('bad'); return false; }
  G.pick = i; sfx('tick');
  if (G.state === 'select') render();
  return true;
}
function toCrew() {
  removeBeacon(); G.run = null; G.race = null; G.versus = null; G.raceMsg = '';
  world.unscatter();
  walk()?.mark(null);
  toBase();
  G.pick = Math.min(G.pick, jobsOf(ROLES[G.role]).length - 1);
  if (!unlocked(ROLES[G.role], G.pick)) G.pick = nextMission(ROLES[G.role]);
  setState('select');
}

/* ----------------------------------------------------------------- race */

function raceNew() {
  const seed = Math.floor(Math.random() * 0xFFFFF) + 1;
  G.race = { seed, code: raceCode(G.role, G.pick, seed) }; G.raceMsg = ''; G.copied = '';
  sfx('ok'); render();
  return G.race.code;
}
function raceJoin(text) {
  const r = readRace(text);
  if (!r) { G.raceMsg = 'That is not a race code. Check it and try again.'; sfx('bad'); render(); return false; }
  pickRole(r.role);
  G.pick = r.job; G.race = { seed: r.seed, code: r.code }; G.raceMsg = ''; G.copied = '';
  sfx('ok'); setState('brief');
  return true;
}
function raceVersus(text) {
  const x = G.result;
  if (!x?.race) return null;
  const them = readResult(text);
  G.versus = !them ? { error: 'That is not a result code. Check it and try again.' }
    : them.race.code !== x.race.code ? { error: 'That result is from a different race.' }
    : { win: versus(x, them), them };
  sfx(G.versus.error ? 'bad' : G.versus.win >= 0 ? 'win' : 'fail'); render();
  return G.versus;
}
function copy(text, what) {
  const done = () => { G.copied = what; render(); };
  try { navigator.clipboard.writeText(text).then(done, () => {}); } catch { /* no clipboard here: the code is on screen to be typed */ }
}
function onSubmit(e) {
  const form = e.target.closest('form[data-g-form]'); if (!form) return;
  e.preventDefault();
  const text = new FormData(form).get('code');
  if (form.dataset.gForm === 'race-join') raceJoin(text); else if (form.dataset.gForm === 'race-versus') raceVersus(text); else if (form.dataset.gForm === 'calc') submitCalc(text);
}

/* -------------------------------------------------------------- mission */

function shuffle(list) { const a = list.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(G.rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

function buildSteps(m) {
  let steps;
  if (m === DAY_ONE) {
    const [nt, na] = S.inducted && !G.race ? DAY_ONE.short : DAY_ONE.full;   // a race is always the full draw, the same for both
    const tags = shuffle(DAY_ONE.tags).slice(0, nt).map((s) => ({ k: 'tag', ...s }));
    const seen = new Set();   // one question per station
    const asks = shuffle(DAY_ONE.asks).filter((s) => !seen.has(s.at) && seen.add(s.at)).slice(0, na).map((s) => ({ k: 'ask', ...s }));
    steps = [];
    for (let i = 0; i < Math.max(nt, na); i++) { if (tags[i]) steps.push(tags[i]); if (asks[i]) steps.push(asks[i]); }
  } else steps = m.steps.map((s) => ({ ...s }));
  return steps.map(fresh);
}

/** A step as it stands before it is played: nothing scored, its options or items in a new order. */
function fresh(s) {
  s.xp = 0; s.strikes = 0; s.hinted = false; s.done = false;
  if (s.k === 'ask') { const order = shuffle(s.o.map((_, i) => i)); s.opts = order.map((i) => s.o[i]); s.correct = order.indexOf(0); s.given = null; }
  else if (s.k === 'order') { s.shown = shuffle(s.items.map((_, i) => i)); if (s.shown.every((n, i) => n === i)) s.shown.reverse(); s.picked = []; s.misses = 0; s.miss = null; s.given = null; }
  else if (s.k === 'calc') { s.tries = 0; s.said = ''; s.given = null; }
  return s;
}

function start() {
  const role = ROLES[G.role], m = jobsOf(role)[G.pick];
  if ((!G.race && !unlocked(role, G.pick)) || !walk()?.state) return false;
  removeBeacon();
  const w = walk();
  // A race is played on its code's draw, so both players get the same job.
  G.rng = G.race ? rngOf(G.race.seed) : Math.random;
  G.versus = null; G.copied = '';
  let steps, sweep = null;
  if (m.kind === 'sweep') {
    const items = world.scatter(G.race ? G.race.seed : Math.floor(Math.random() * 1e9), m.count);
    if (!items?.some((i) => i.loose)) { G.raceMsg = ''; if (G.state === 'brief') { G.view.querySelector('.nc-meta').textContent = tr`The unit is still being set up. Try again in a moment.`; } return false; }
    sweep = { items: items.map((i) => ({ ...i, found: false, wrong: false })), wrong: 0, hint: null };
    steps = sweep.items.filter((i) => i.loose).map((_, n) => ({ k: 'loose', say: tr`Loose item ${n + 1}`, xp: 0, strikes: 0, hinted: false, done: false }));
  } else { world.unscatter(); steps = buildSteps(m); }
  // A job is worked through your own eyes; V goes back to the chase view.
  w.pose({ dist: null, shoulder: null, first: true });
  // Start away from the first objective, so a mission opens with a walk and not with a question.
  const from = steps[0].at === 'hwu-access' ? 'hwu-tank' : 'hwu-access';
  if (!w.goTo(from)) w.put({ x: G.base.x, y: G.base.y, z: G.base.z }, G.base.face + Math.PI);
  G.run = { m, role: G.role, mission: G.pick, steps, sweep, i: sweep ? 0 : -1, elapsed: 0, spot: null, held: 0, overboard: 0, skipped: 0, dist: null, dy: 0 };
  setState('play');
  // Each job has its own time of day and weather.
  const time = m === DAY_ONE ? 'dawn' : TIMES[G.pick % TIMES.length];
  window.mtrSim?.time(time);
  $('.nh-env', G.hud).textContent = tr(window.mtrSim?.label(time) || '');
  banner(G.race ? 'RACE' : tagOf(role, m, G.pick), m.title);
  sfx('start');
  // The deck lead meets you where the job starts: turn to face them, and hear them out.
  const met = window.mtrSim?.greet?.();
  if (met) { const p = w.state; w.put({ x: p.x, y: p.y, z: p.z }, met.yaw); w.pose({ pitch: -0.04 }); }
  talk(sweep
    ? [tr`Drops sweep. ${steps.length} loose items are out there.`, tr`Work basket, stairs, deck edge. Aim at each one and press E.`, tr`Leave what is secured alone. Stuck? Press H.`]
    : m === DAY_ONE
      ? ['Morning. Welcome aboard.', 'Your job card is top left. Walk the unit, name the kit, answer the basics.', 'Lost on deck? Press N and follow the marks.']
      : [tr`${m.title}. Your job card is top left.`, course() ? tr`Walk to the amber beam. The crew at each station brief you, then check you.` : 'Work it top to bottom and finish each check before you move on.', tr`Need the way? Press N and follow the marks.`]);
  if (sweep) paintHud(); else advance();
  G.last = performance.now();
  // The card's 3D view is made under the opening banner, on the first objective's assembly,
  // so that its shaders are built before the first card needs them.
  clearTimeout(G.warm);
  G.warm = setTimeout(() => {
    if (G.state !== 'play' || !G.run) return;
    const first = G.run.sweep ? G.run.sweep.items[0]?.id : G.run.steps.find((x) => !x.done && !x.skipped)?.at;
    try { G.part ||= createPartView(viewKit()); G.part?.show(first); } catch { /* the card says so when there is no view */ }
  }, 900);
  return true;
}

function advance() {
  const r = G.run;
  removeBeacon();
  window.mtrSim?.guide(null);
  walk().mark(null);
  r.i += 1; r.held = 0; r.dist = null;
  while (r.i < r.steps.length) {
    const st = r.steps[r.i];
    r.spot = spotOf(st.at);
    // The course leaves nothing out: a step whose station cannot be stood at is taken at the consoles.
    if (!r.spot && course() && st.k !== 'tag' && spotOf('hwu-controls')) { st.at = 'hwu-controls'; r.spot = spotOf(st.at); }
    if (r.spot) break;
    r.steps[r.i].skipped = true; r.skipped += 1; r.i += 1;   // nowhere to stand beside it on this model
  }
  if (r.i >= r.steps.length && again(r)) r.spot = spotOf(r.steps[r.i].at);
  if (r.i >= r.steps.length) { finish(); return; }
  const s = r.steps[r.i];
  r.t0 = r.elapsed;
  if (s.k !== 'tag') { placeBeacon(r.spot); walk().mark(s.at); }
  paintHud();
}

function placeBeacon(spot) {
  const k = kit(), { THREE } = k;
  removeBeacon();
  const g = new THREE.Group();
  const mat = (opacity) => new THREE.MeshBasicMaterial({ color: '#f4a03a', transparent: true, opacity, depthWrite: false, fog: false, side: THREE.DoubleSide });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 26, 12, 1, true), mat(0.42));
  beam.position.y = 13;
  const ring = new THREE.Mesh(new THREE.RingGeometry(REACH - 0.35, REACH, 48), mat(0.75));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.06;
  g.add(beam, ring);
  g.position.set(spot.x, spot.y, spot.z);
  g.renderOrder = 8;
  k.scene.add(g);
  G.beacon = g;
}
function removeBeacon() {
  if (!G.beacon) return;
  G.beacon.parent?.remove(G.beacon);
  G.beacon.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  G.beacon = null;
}

function frame(now) {
  if (G.state === 'off') return;
  G.raf = requestAnimationFrame(frame);
  const dt = Math.min(0.25, (now - G.last) / 1000);
  G.last = now; G.t += dt;
  world.frame(dt, G.state === 'play', G.talk?.who || null);
  if (G.state === 'play') tick(dt);
  else if (G.state === 'card') { G.card.t += dt; G.part?.frame(dt); }
  else if (G.state === 'learn') { if (G.run) G.run.read += dt; }
  else { showcase(); if (G.state === 'title' && G.hero) heroFrame(dt); }
}

/** Title, crew and result screens: the camera in front of the character, drifting. */
function showcase() {
  const w = walk();
  if (!w?.state || !G.show) return;
  if (G.state === 'ask' || G.state === 'pause') return;
  const wide = G.state === 'title';
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const drift = still ? 0.28 : wide ? G.t * 0.11 : 0.28 + Math.sin(G.t * 0.45) * 0.2;
  w.pose({ yaw: G.show.face + drift, dist: wide ? 6.5 : 3.3, pitch: wide ? -0.1 : -0.05, shoulder: 0, first: false });
}

function tick(dt = 0) {
  const r = G.run;
  if (!r || G.state !== 'play') return;
  const w = walk()?.state;
  if (!w) { close(); return; }
  r.elapsed += dt;
  if (G.talk && (r.elapsed > 2.4 || G.talk.who)) { if (!G.talk.on) { G.talk.on = true; paintTalk(); } G.talk.t += dt; if (G.talk.t > TALK_SEC) talkNext(); }
  const aim = world.aim;
  if (r.sweep) {
    // Everything loose is out at once: no station to walk to, only what is in front of you.
    r.near = aim?.type === 'loose' ? aim.id : null;
    r.close = r.sweep.items.some((i) => !i.found && !i.wrong && Math.abs(i.at.y - w.y) < 2.2 && Math.hypot(i.at.x - w.x, i.at.z - w.z) < 5);
    const h = r.sweep.hint;
    if (G.beacon) G.beacon.children[0].material.opacity = 0.3 + 0.18 * Math.sin(r.elapsed * 4);
    paintHud(h ? h.at.x - w.x : undefined, h ? h.at.z - w.z : undefined);
    return;
  }
  const s = r.steps[r.i];
  const dx = r.spot.x - w.x, dz = r.spot.z - w.z;
  r.dist = Math.hypot(dx, dz); r.dy = r.spot.y - w.y;
  r.near = w.near || (aim?.type === 'kit' ? aim.id : null);
  r.inReach = r.dist <= REACH && Math.abs(r.dy) <= REACH_UP;
  if (G.beacon) {
    G.beacon.children[0].material.opacity = 0.3 + 0.18 * Math.sin(r.elapsed * 4);
    G.beacon.children[0].visible = !(r.inReach && w.firstPerson);   // standing in the beam, through your own eyes, it would tint everything
  }
  if (STOPS.includes(s.k) && r.inReach && r.elapsed > 1.5 && r.elapsed - (r.t0 || 0) > 0.6) { arrive(); return; }   // not under the opening banner, and a breath between two at one station
  if (s.k === 'hold') {
    if (r.inReach && G.holding) { r.held += dt; if (r.held >= HOLD_SEC) { completeHold(); return; } }
    else r.held = Math.max(0, r.held - dt * 1.5);
  }
  paintHud(dx, dz);
}

function arrive() {
  const r = G.run;
  if (!r || G.state !== 'play' || !STOPS.includes(r.steps[r.i].k)) return;
  removeBeacon();
  r.read = 0;
  setState(r.steps[r.i].k === 'learn' ? 'learn' : 'ask');
}

function answer(i) {
  const r = G.run;
  if (!r || G.state !== 'ask') return;
  const s = r.steps[r.i];
  if (s.k !== 'ask' || s.given != null || !(i >= 0 && i < s.opts.length)) return;
  s.given = +i; s.ok = s.given === s.correct; s.done = true;
  settle(s, s.ok ? STEP_XP : 0);
  sfx(s.ok ? 'ok' : 'bad');
  render();
}

function next() {
  const r = G.run;
  if (!r || G.state !== 'ask' || r.steps[r.i].given == null) return;
  if (course()) {
    // The course's checks are about the subject, not the station: no equipment card after them.
    const s = r.steps[r.i];
    setState('play'); G.last = performance.now();
    if (s.retry ? s.ok : s.xp > 0) pop(s.retry ? tr`Put right.` : tr`Check passed.`, 'ok', `+${s.retry ? AGAIN_XP : s.xp} XP`);
    advance();
    return;
  }
  openCard(r.steps[r.i]);
}

function completeHold() {
  const r = G.run, s = r.steps[r.i];
  s.xp = STEP_XP; s.done = true; s.ok = true;
  G.holding = false;
  sfx('ok');
  openCard(s);
}

/** E on one of the crew: they turn to you and say their piece. */
function meet(id) {
  const c = world.crew(id);
  if (!c || !G.run || G.state !== 'play') return false;
  sfx('tick');
  talk((malay() && MS.crew[id]) || c.lines, c.name.toUpperCase(), id);
  G.talk.on = true; paintTalk();
  const met = S.met || (S.met = []);
  if (!met.includes(id)) { met.push(id); save(); pop(tr`Crew met: ${met.length}`, 'info', c.name.toUpperCase()); }
  return true;
}

/** The sweep's tag: right on something loose, wrong on something that is secured. */
function sweepTag(aim) {
  const r = G.run, sw = r.sweep;
  const it = aim?.type === 'loose' ? sw.items.find((i) => i.id === aim.id) : null;
  if (!it || it.found) { pop(tr`Nothing loose in reach. Get close and aim at it.`, 'info'); return true; }
  if (!it.loose) {
    if (it.wrong) { pop(tr`${nameOf(it.id)}: secured.`, 'info'); return true; }
    it.wrong = true; sw.wrong += 1;
    pop(tr`Not loose: ${nameOf(it.id).toLowerCase()}.`, 'bad', '-25 XP');
    talk([compOf(it.id)?.summary || tr`That one is secured.`], 'DECK LEAD', 'lead'); G.talk.on = true; paintTalk();
    sfx('bad'); paintHud();
    return true;
  }
  const s = r.steps[r.i], hinted = sw.hint?.id === it.id;
  it.found = true;
  if (hinted) sw.hint = null;
  Object.assign(s, { say: nameOf(it.id), at: it.id, xp: hinted ? 40 : STEP_XP, done: true, ok: !hinted, hinted });
  sfx('ok');
  openCard(s);
  world.take(it.id);
  return true;
}

/** Walk mode's inspect action, while a mission runs: this is the tag. */
function onInspect(nearId) {
  if (G.state === 'off') return false;
  const r = G.run;
  if (!r || G.state !== 'play') return true;
  const aim = world.aim;
  if (aim?.type === 'crew') { meet(aim.id); return true; }
  if (r.sweep) return sweepTag(aim);
  if (!nearId && aim?.type === 'kit') nearId = aim.id;
  const s = r.steps[r.i];
  if (s.k !== 'tag') { pop(s.k === 'hold' ? tr`Get to the beacon, then hold E.` : tr`Follow the beacon.`, 'info'); return true; }
  const w = walk().state;
  const inReach = Math.hypot(r.spot.x - w.x, r.spot.z - w.z) <= REACH && Math.abs(r.spot.y - w.y) <= REACH_UP;
  // Right when it is under the crosshair, or when you stand at it with nothing else aimed at;
  // once the hint beacon is up, standing in the ring is enough.
  if (nearId === s.at || (inReach && (!nearId || s.hinted))) {
    s.xp = s.hinted ? 40 : Math.max(25, STEP_XP - 25 * s.strikes);
    s.done = true; s.ok = !s.hinted && !s.strikes;
    sfx('ok');
    openCard(s);
  } else if (nearId) {
    s.strikes += 1;
    pop(tr`Not it. That is the ${nameOf(nearId)}.`, 'bad', '-25 XP');
    sfx('bad');
    if (s.strikes >= 2 && !s.hinted) hint(true);
    paintHud();
  } else pop(tr`Nothing in range. Get within 5 m and aim at it.`, 'info');
  return true;
}

function onOverboard() {
  const r = G.run;
  if (!r || G.state !== 'play') return;
  r.overboard += 1;
  pop(tr`Overboard. Stay inside the handrails.`, 'bad', '-50 XP');
  sfx('bad');
}

function hint(auto) {
  const r = G.run;
  if (!r || G.state !== 'play') return;
  if (r.sweep) {
    const sw = r.sweep, w = walk().state;
    if (sw.hint) { pop(tr`Follow the amber beam to it.`, 'info'); return; }
    const left = sw.items.filter((i) => i.loose && !i.found);
    if (!left.length) return;
    left.sort((a, b) => Math.hypot(a.at.x - w.x, (a.at.y - w.y) * 2, a.at.z - w.z) - Math.hypot(b.at.x - w.x, (b.at.y - w.y) * 2, b.at.z - w.z));
    sw.hint = left[0];
    placeBeacon(left[0].at);
    pop(tr`Hint on: the nearest loose item.`, 'info', tr`That one is now worth 40 XP`);
    paintHud();
    return;
  }
  const s = r.steps[r.i];
  if (s.k !== 'tag') { pop(tr`Follow the amber beam, or press N for marks on the deck.`, 'info'); return; }
  if (s.hinted) return;
  s.hinted = true;
  placeBeacon(r.spot); walk().mark(world.has(s.at) ? null : s.at);
  pop(auto ? tr`Two wrong tags: beacon on.` : tr`Hint on: follow the beam.`, 'info', tr`Tag is now worth 40 XP`);
  paintHud();
}

/** N: marks on the deck from where you stand to the job. Finding a component is still yours to do. */
function guide() {
  const r = G.run;
  if (!r || G.state !== 'play') return;
  const s = r.sweep ? null : r.steps[r.i];
  const to = r.sweep ? r.sweep.hint?.at : r.spot;
  if (r.sweep ? !to : s.k === 'tag' && !s.hinted) { pop(r.sweep ? tr`Finding them is the job. Press H if you want a hint.` : tr`Finding it is the job. Press H if you want a hint.`, 'info'); return; }
  if (!window.mtrSim?.guide(to, GUIDE_SEC)) { pop(tr`Follow the amber beam.`, 'info'); return; }
  sfx('tick');
  pop(tr`Guide marks on.`, 'info', tr`${GUIDE_SEC} SECONDS`);
}

/* Lines under the view, one at a time: the deck lead's, or those of a crew member you spoke to. Walking on does not stop them. */
function talk(lines, name = 'DECK LEAD', who = null) { G.talk = lines?.length ? { lines, i: 0, t: 0, on: false, name, who } : null; paintTalk(); }
function talkNext() {
  const k = G.talk; if (!k) return;
  k.i += 1; k.t = 0;
  if (k.i >= k.lines.length) G.talk = null;
  paintTalk();
}
function paintTalk() {
  const box = $('.nh-talk', G.hud), k = G.talk;
  box.hidden = !k || !k.on;
  if (k) { $('b', box).textContent = k.name; $('p', box).textContent = k.lines[k.i]; }
}

function finish() {
  const r = G.run, role = ROLES[r.role];
  removeBeacon(); walk().mark(null);
  window.mtrSim?.guide(null); window.mtrSim?.dismiss?.(); talk(null);
  if (r.sweep) world.unscatter();
  const steps = r.steps.filter((s) => !s.skipped && !s.retry);
  const max = steps.reduce((n, s) => n + worth(s), 0);
  const bonus = r.elapsed <= r.m.par ? 50 : 0, wrong = r.sweep?.wrong || 0;
  const xp = Math.max(0, Math.min(max, steps.reduce((n, s) => n + s.xp, 0) + bonus - r.overboard * 50 - wrong * 25));
  const pct = max ? xp / max : 0;
  const asks = steps.filter((s) => CHECKS.includes(s.k)), tags = steps.filter((s) => s.k === 'tag' || s.k === 'loose');
  const pass = pct >= PASS;
  G.result = {
    role: r.role, mission: r.mission, title: r.m.title, xp, max, pct, pass, grade: grade(pct), bonus, time: r.elapsed, par: r.m.par,
    right: asks.filter((s) => s.ok).length, asked: asks.length, clean: tags.filter((s) => s.ok).length, tags: tags.length,
    overboard: r.overboard, skipped: r.skipped, steps, extra: !!r.m.extra, sweep: !!r.sweep, wrong, race: null,
    fixed: steps.filter((s) => s.fixed).length, learned: steps.filter((s) => s.k === 'learn').length,
  };
  if (G.race) G.result.race = { code: G.race.code, result: resultCode(G.race, G.result) };
  const mine = S.roles[role.id] || (S.roles[role.id] = {});
  const old = mine[r.m.id];
  if (!old || pct > old.pct || (pct === old.pct && r.elapsed < old.time)) mine[r.m.id] = { xp, pct, time: Math.round(r.elapsed) };
  if (pass && r.m === DAY_ONE) S.inducted = true;
  if (courseDone() && !S.doneAt) S.doneAt = new Date().toISOString().slice(0, 10);
  save();
  G.run = null;
  const w = walk().state;
  G.show = { face: w.yaw };
  walk().pose({ face: w.yaw, yaw: w.yaw, shoulder: 0, first: false });
  sfx(pass ? 'win' : 'fail');
  setState('result');
}

function pause() { if (G.state === 'play') { sfx('tick'); setState('pause'); } }
function resume() { if (G.state === 'pause') { setState('play'); G.last = performance.now(); paintHud(); } }

/* ------------------------------------------------------------------ hud */

function banner(small, big) {
  const b = $('.nh-banner', G.hud);
  b.firstElementChild.textContent = small; b.lastElementChild.textContent = big;
  b.hidden = false; b.classList.remove('run'); void b.offsetWidth; b.classList.add('run');
  clearTimeout(banner.t); banner.t = setTimeout(() => { b.hidden = true; }, 2600);
}

function pop(text, kind = 'info', extra = '') {
  const box = $('.nh-pop', G.hud);
  const el = document.createElement('div');
  el.className = 'pop ' + kind;
  el.innerHTML = `<b>${esc(text)}</b>${extra ? `<span>${esc(extra)}</span>` : ''}`;
  box.replaceChildren(el);
  clearTimeout(pop.t); pop.t = setTimeout(() => { if (el.parentNode === box) el.remove(); }, 3200);
}

function paintHud(dx, dz) {
  const r = G.run, hud = G.hud, sw = r?.sweep;
  if (!r || !hud || (!sw && r.i >= r.steps.length)) return;
  const s = sw ? { k: 'loose' } : r.steps[r.i], role = ROLES[r.role];
  $('.nh-chip', hud).textContent = `${role.short} · ${r.m.title}`.toUpperCase();
  $('.nh-say', hud).textContent = sw ? tr`Find the loose items` : s.k === 'hold' && r.inReach ? s.act : s.say;
  if (sw) {
    const left = (zone) => sw.items.filter((i) => i.loose && !i.found && i.zone === zone).length;
    $('.nh-sub', hud).textContent = tr`${r.i} of ${r.steps.length} found · left: work basket ${left('basket')} · stairs ${left('stairs')} · deck edge ${left('edge')}` + (r.close ? ' · ' + tr`something is within 5 m` : '');
  } else {
    const level = Math.abs(r.dy) > REACH_UP ? ' · ' + (r.dy > 0 ? tr`go up a level` : tr`go down a level`) : '';
    const where = r.dist == null ? '' : ` · ${Math.round(r.dist)} m${level}`;
    $('.nh-sub', hud).textContent = s.k === 'tag' ? (s.hinted ? tr`Hint on` + where : s.clue) : `${nameOf(s.at)}${where}`;
  }
  const pips = $('.nh-pips', hud);
  if (pips.childElementCount !== r.steps.length) pips.innerHTML = r.steps.map(() => '<i></i>').join('');
  const mark = (x, i) => (i === r.i ? 'now' : !x.done ? (x.skipped ? 'skip' : '') : full(x) ? 'ok' : x.xp > 0 ? 'part' : 'no');
  [...pips.children].forEach((p, i) => { p.className = mark(r.steps[i], i); });
  // The job card's checklist: every step of the job, ticked off as it is done.
  // A course module is long: its card shows the steps around the one you are on.
  const n = r.steps.length, span = course() ? 7 : n, from = Math.max(0, Math.min(r.i - 2, n - span)), to = Math.min(n, from + span);
  const list = $('.nh-list', hud), sig = r.m.id + ':' + from + ':' + r.steps.map((x, i) => mark(x, i) + x.xp).join(',');
  if (list.dataset.sig !== sig) {
    list.dataset.sig = sig;
    list.innerHTML = (from ? `<li class="more">${tr`${from} done`}</li>` : '')
      + r.steps.slice(from, to).map((x, i) => `<li class="${mark(x, from + i)}">${esc(x.say)}${x.done ? `<span>${x.retry ? (x.ok ? 'OK' : '') : '+' + x.xp}</span>` : ''}</li>`).join('')
      + (to < n ? `<li class="more">${tr`${n - to} more`}</li>` : '');
  }
  $('.nh-clock', hud).textContent = clock(r.elapsed);
  $('.nh-clock', hud).classList.toggle('late', r.elapsed > r.m.par);
  $('.nh-xp', hud).textContent = `${Math.max(0, r.steps.reduce((n, x) => n + x.xp, 0) - (sw?.wrong || 0) * 25)} XP`;

  const arrow = $('.nh-arrow', hud), guided = sw ? !!sw.hint : s.k !== 'tag' || s.hinted;
  arrow.hidden = !guided || dx === undefined;
  if (guided && dx !== undefined) {
    const e = kit().camera.matrixWorld.elements;
    const angle = Math.atan2(dx, dz) - Math.atan2(-e[8], -e[10]);
    arrow.firstElementChild.style.transform = `rotate(${(-angle * 180) / Math.PI}deg)`;
  }

  const prompt = $('.nh-prompt', hud), act = $('.nh-act', hud), bar = $('.nh-prompt u', hud);
  const aim = $('.nh-aim', hud), working = s.k === 'hold' && r.inReach;
  aim.classList.toggle('on', working); aim.style.setProperty('--p', working ? Math.min(100, (r.held / HOLD_SEC) * 100).toFixed(1) : '0');
  if (sw) {
    prompt.hidden = false;
    prompt.classList.toggle('live', !!r.near);
    $('.nh-prompt-text', hud).innerHTML = r.near ? tr`<kbd>E</kbd> TAG AS LOOSE` : tr`Look for anything that could fall · aim · <kbd>E</kbd>`;
    bar.parentElement.hidden = true; act.hidden = false; act.dataset.mode = 'tag'; act.textContent = tr`TAG`;
  } else if (s.k === 'tag') {
    prompt.hidden = false;
    prompt.classList.toggle('live', !!r.near || (s.hinted && r.inReach));
    $('.nh-prompt-text', hud).innerHTML = r.near || (s.hinted && r.inReach) ? tr`<kbd>E</kbd> TAG IT` : tr`Find it · aim · <kbd>E</kbd> to tag`;
    bar.parentElement.hidden = true; act.hidden = false; act.dataset.mode = 'tag'; act.textContent = tr`TAG`;
  } else if (s.k === 'hold' && r.inReach) {
    prompt.hidden = false; prompt.classList.add('live');
    $('.nh-prompt-text', hud).innerHTML = tr`HOLD <kbd>E</kbd> · ${esc(s.act)}`;
    bar.parentElement.hidden = false; bar.style.width = `${Math.min(100, (r.held / HOLD_SEC) * 100)}%`;
    act.hidden = false; act.dataset.mode = 'hold'; act.textContent = tr`HOLD`;
  } else { prompt.hidden = true; act.hidden = true; }
  // One of the crew in front of you: E is a word with them.
  const face = world.aim;
  if (face?.type === 'crew' && !(s.k === 'hold' && r.inReach)) {
    prompt.hidden = false; prompt.classList.add('live');
    $('.nh-prompt-text', hud).innerHTML = tr`<kbd>E</kbd> TALK · ${esc(face.name.toUpperCase())}`;
    bar.parentElement.hidden = true; act.hidden = false; act.dataset.mode = 'tag'; act.textContent = tr`TALK`;
  }
  // The side job borrows the prompt when you are looking at something of its own.
  const side = course() ? null : window.mtrSim?.side?.();
  if (side?.prompt && !(s.k === 'hold' && r.inReach)) {
    prompt.hidden = false; prompt.classList.add('live');
    $('.nh-prompt-text', hud).innerHTML = `<kbd>E</kbd> ${esc(side.prompt)}`;
    bar.parentElement.hidden = true; act.hidden = false; act.dataset.mode = 'use'; act.textContent = 'USE';
  }
  const line = $('.nh-side', hud), say = side ? SIDE_SAY[side.stage] || '' : '';
  if (line.dataset.say !== say) { line.dataset.say = say; line.hidden = !say; line.innerHTML = say; line.classList.toggle('done', side?.stage === 'opened'); }
}
const SIDE_SAY = {
  idle: '<b>Side job</b> A crew crate is caged behind the container. Lift the container clear from the crane controls.',
  lifting: '<b>Side job</b> Lift running. Stay at the controls until the load is down.',
  landed: '<b>Side job</b> Load landed. Open the crew crate.',
  opened: '<b>Side job done</b> Gold hard hat.',
};

// The side job tells the game what happened; the reward is a hat, not points.
addEventListener('mtr-sim-side', (e) => {
  if (G.state !== 'play' || !G.run) return;
  const stage = e.detail?.stage;
  if (stage === 'lifting') { sfx('start'); pop('Lift running. Stay at the controls.', 'info'); }
  else if (stage === 'landed') { sfx('tick'); pop('Load landed. The crew crate is clear.', 'ok'); }
  else if (stage === 'opened') {
    const had = !!S.gold;
    S.gold = true; save();
    walk()?.outfit({ hat: GOLD_HAT });
    sfx('win');
    if (had) pop('Gold hard hat: already yours.', 'ok'); else banner('CREW CRATE', 'Gold hard hat');
  }
  paintHud();
});

/* ---------------------------------------------------------------- input */

function onClick(e) {
  const t = e.target.closest('button'); if (!t) return;
  const d = t.dataset;
  if (d.gRole) pickRole(+d.gRole);
  else if (d.gMission) pickMission(+d.gMission);
  else if (d.gAnswer) answer(+d.gAnswer);
  else if (d.gOrder) pickOrder(+d.gOrder);
  else if (d.gPart) partMode(d.gPart);
  else if (d.gLang) setLang(d.gLang);
  else if (d.g) command(d.g);
  if (t.closest('.nocap-hud')) t.blur();
}

function command(name) {
  if (name === 'crew') { sfx('tick'); toCrew(); }
  else if (name === 'title') { sfx('tick'); toBase(); setState('title'); }
  else if (name === 'brief') { if (unlocked(ROLES[G.role], G.pick)) { sfx('tick'); setState('brief'); } }
  else if (name === 'start') start();
  else if (name === 'restart') { const from = G.run || G.result; if (from) { G.role = from.role; G.pick = from.mission; } start(); }
  else if (name === 'next-mission') { const up = nextUp(G.result); if (up) { if (up.role !== G.role) pickRole(up.role); G.pick = up.mission; } toBase(); setState('brief'); }
  else if (name === 'learn-next') learnNext();
  else if (name === 'record') { if (course() && G.state !== 'off') { sfx('tick'); G.from = G.state === 'title' ? 'title' : 'crew'; toBase(); setState('record'); } }
  else if (name === 'record-back') command(G.from === 'title' ? 'title' : 'crew');
  else if (name === 'other') { const to = course() ? 'crew' : 'intro'; sfx('tick'); if (allowed(to)) open(to); else { G.leaving = true; location.href = (window.mtrAccess?.base || '') + 'pass.html?p=' + CAMPS[to].plan; } }
  else if (name === 'next') next();
  else if (name === 'card-next') { if (G.card?.t > 0.5) cardNext(); }   // not on the Enter that closed the question
  else if (name === 'race-new') raceNew();
  else if (name === 'race-off') { G.race = null; G.copied = ''; sfx('tick'); render(); }
  else if (name === 'race-copy') { if (G.race) copy(G.race.code, 'race'); }
  else if (name === 'race-copy-result') { if (G.result?.race) copy(G.result.race.result, 'result'); }
  else if (name === 'hint') hint();
  else if (name === 'view') { if (G.state === 'play') walk()?.act('view'); }
  else if (name === 'guide') guide();
  else if (name === 'pause') pause();
  else if (name === 'resume') resume();
  else if (name === 'sound') { S.sound = !S.sound; save(); sfx('tick'); render(); }
  else if (name === 'music') { S.music = S.music === false; save(); sfx('tick'); tune(); render(); }
  else if (name === 'exit') close();
  else if (name === 'signout') { G.leaving = true; close(true); window.mtrAccess?.signOut(); }
}

/**
 * Walk mode hands every key to this hook first while the game is open.
 * Returning true keeps the key from walk mode.
 */
function onKey(e, key) {
  if (G.state === 'off') return G.prev?.onKey?.(e, key) || false;
  if (G.state === 'play') {
    if (key === 'escape' || key === 'p') { pause(); return true; }
    if (key === 'h') { if (!e.repeat) hint(); return true; }
    if (key === 'n') { if (!e.repeat) guide(); return true; }
    if (key === 'enter' && G.talk) { if (!e.repeat) talkNext(); return true; }
    if (key === 'e' && G.run?.steps[G.run.i]?.k === 'hold' && G.run.inReach) { G.holding = true; return true; }
    if (key === 'e' && world.aim?.type === 'crew') { if (!e.repeat) meet(world.aim.id); return true; }
    if (key === 'e' && !course() && window.mtrSim?.side?.()?.prompt) { if (!e.repeat) window.mtrSim.use(); return true; }
    if (key === 'e' && G.run?.steps[G.run.i]?.k === 'hold') { G.holding = true; return true; }
    return 'mgt'.includes(key) && key.length === 1;   // missions, crew brief and go-to stay out of a mission
  }
  if (e.repeat) return true;
  const enter = key === 'enter' || key === ' ';
  if (G.state === 'title') { if (enter) command('crew'); else if (key === 'escape' && !gameOnly()) close(); }
  else if (G.state === 'select') {
    if (key === 'arrowup' || key === 'arrowleft') pickRole(G.role - 1);
    else if (key === 'arrowdown' || key === 'arrowright') pickRole(G.role + 1);
    else if ('12345'.includes(key) && key.length === 1) pickMission(+key - 1);
    else if (enter) command('brief');
    else if (key === 'escape') command('title');
  } else if (G.state === 'brief') { if (enter) start(); else if (key === 'escape') toCrew(); }
  else if (G.state === 'ask') {
    const s = G.run.steps[G.run.i];
    if (/^[1-9]$/.test(key) && s.given == null) { if (s.k === 'order') pickOrder(+key - 1); else answer(+key - 1); }
    else if (enter && s.given != null) next();
  } else if (G.state === 'card') { if ((enter || key === 'e' || key === 'escape') && G.card.t > 0.5) cardNext();   // not on the key that tagged it
  } else if (G.state === 'pause') { if (enter || key === 'escape') resume(); }
  else if (G.state === 'learn') { if (enter) learnNext(); }
  else if (G.state === 'record') { if (enter || key === 'escape') command('record-back'); }
  else if (G.state === 'result') { if (enter) command(nextUp(G.result) ? 'next-mission' : G.result.pass && courseDone() ? 'record' : 'restart'); else if (key === 'escape') toCrew(); }
  return true;
}
addEventListener('keyup', (e) => { if (e.key?.toLowerCase() === 'e') G.holding = false; }, true);
addEventListener('blur', () => { G.holding = false; });

// A new scene (another model, a rebuild) ends the game: its character and beacon lived in the old one.
addEventListener('mtr-scene-dispose', () => { G.beacon = null; world.leave(); SHOTS.clear(); if (shooter) { const v = shooter; shooter = null; v.dispose(); } if (G.state !== 'off' && !G.opening) close(); });
addEventListener('hashchange', () => {
  const want = isGameHash() ? campOfHash() : null;   // read now: the Home page rewrites the address next
  if (want && !gameOnly()) open(want);
  // A game pass stays in the game: put the address back once the Home page has reacted to it.
  else if (gameOnly()) setTimeout(() => { window.mtrHub?.hide(); const camp = homeCamp(want || C.id); history.replaceState(null, '', CAMPS[camp].hash); if (G.state === 'off' || camp !== C.id) open(camp); }, 0);
  else if (G.state !== 'off') close(true);
});
if (isGameHash()) {
  const first = campOfHash();   // read now: the Home page rewrites an address it does not know
  const go = () => open(first);
  if (scene()) setTimeout(go, 0); else addEventListener('mtr-scene', go, { once: true });
}

window.mtrGame = {
  open, close: () => close(), start, answer, next, arrive, hint, pause, resume, tick,
  pick(id) { const i = typeof id === 'number' ? id : ROLES.findIndex((r) => r.id === id); if (i >= 0) pickRole(i); return i >= 0; },
  mission: (i) => pickMission(i),
  screen(name) { if (G.state !== 'off' && ['title', 'select', 'brief'].includes(name)) { if (name === 'brief') setState('brief'); else command(name === 'select' ? 'crew' : 'title'); } },
  still: (name) => { const s = still(name); return s ? { w: s.w, h: s.h, pts: s.pts, bytes: s.src.length, src: s.src } : null; },
  get shots() { return { busy: !!shooter, taken: [...SHOTS].map(([k, v]) => [k, v.length]) }; },
  tagNow: (id) => (G.run?.sweep ? sweepTag({ type: 'loose', id }) : onInspect(id ?? G.run?.steps[G.run.i]?.at)),
  meet, raceNew, raceJoin, raceVersus, readRace, readResult, get music() { return music.state; }, get world() { return world.state; },
  cardNext, partMode, get part() { return G.part?.state || null; }, partTurn: (yaw, tilt) => G.part?.turn(yaw, tilt),
  guide, talkNext, get talking() { return G.talk ? G.talk.lines[G.talk.i] : null; },
  get hero() { return G.hero ? G.part?.state || null : null; },
  get camp() { return C.id; }, get lang() { return malay() ? 'ms' : 'en'; }, setLang, words: () => (MS ? Object.keys(MS.ui) : []), camps: Object.keys(CAMPS), allowed, order: pickOrder, calc: submitCalc, record: () => command('record'),
  learnNext() { if (G.run) G.run.read = 9; learnNext(); },
  holdFor(sec = HOLD_SEC + 0.1) { G.holding = true; tick(0); tick(sec); G.holding = false; },
  reset() { S = { v: 1, inducted: false, sound: S.sound, last: ROLES[0].id, roles: {} }; save(); },
  roles: () => ROLES.map((r) => ({ id: r.id, missions: jobsOf(r).map((m) => m.id) })),
  get state() {
    const r = G.run, s = r?.steps[r.i];
    return {
      camp: C.id, step: s && { k: s.k, retry: !!s.retry, next: s.k === 'order' ? s.shown.indexOf(s.picked.length) : null, answer: s.k === 'calc' ? s.answer : null, given: s.given ?? null },
      screen: G.state, role: ROLES[G.role].id, pick: G.pick, inducted: S.inducted, gold: !!S.gold, race: G.race && { ...G.race }, versus: G.versus, met: (S.met || []).length, talker: G.talk?.name || null, card: G.card && { id: G.card.id, kind: G.card.kind, xp: G.card.xp, clean: G.card.clean }, sound: S.sound, result: G.result && { ...G.result, steps: undefined },
      run: r && { mission: r.m.id, i: r.i, steps: r.steps.length, kind: r.sweep ? 'tag' : s?.k, sweep: r.sweep && { left: r.sweep.items.filter((i) => i.loose && !i.found).map((i) => i.id), safe: r.sweep.items.filter((i) => !i.loose).map((i) => i.id), wrong: r.sweep.wrong, hint: r.sweep.hint?.id || null }, near: r.near || null, at: s?.at, correct: s?.correct ?? null, given: s?.given ?? null, hinted: !!s?.hinted, strikes: s?.strikes || 0,
        elapsed: r.elapsed, dist: r.dist, inReach: !!r.inReach, held: r.held, need: HOLD_SEC, beacon: !!G.beacon?.parent, xp: r.steps.reduce((n, x) => n + x.xp, 0), skipped: r.skipped, list: r.steps.map((x) => [x.k, x.at]) },
    };
  },
};
