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
import { GAME, NOTE, SQUADS, DAY_ONE, ROLES } from './game-data.js';
import { createPartView } from './part-view.js';

const $ = (s, root = document) => root.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

const STORE = 'mtr-nocap';   // kept from the game's first name, so saved progress carries over
const HASH = '#gaming';
/** The game's address. The first name's address still opens it. */
const isGameHash = () => location.hash === HASH || location.hash === '#nocap';
/** The signed-in account, when the page sits behind the account gate. */
const player = () => window.mtrAccess?.session?.()?.user || '';
/** A game pass opens the game only: there is no explorer to exit to. */
const gameOnly = () => window.mtrAccess?.session?.()?.plan === 'game';
const REACH = 4.2;       // metres on plan from the standing spot
const REACH_UP = 3.2;    // metres of height either way
const HOLD_SEC = 2.2;    // how long a check is held
const STEP_XP = 100;
const PASS = 0.6;        // share of the mission's XP that unlocks the next one
const RANKS = ['ROOKIE', 'LOCKED IN', 'SOLID', 'LEGEND'];
const TIMES = ['dawn', 'gold', 'storm'];
const GOLD_HAT = '#e6b422';   // the side job's reward (tools/mtr-drilltech-sim)
const GUIDE_SEC = 15;   // how long the marks on the deck stay
const TALK_SEC = 4.2;   // one line from the deck lead   // time of day and weather, by mission (tools/mtr-drilltech-sim)

const G = {
  state: 'off', el: null, view: null, hud: null, role: 0, pick: 0, run: null, result: null,
  raf: 0, last: 0, t: 0, beacon: null, base: null, show: null, holding: false, opening: false, prev: null, ac: null,
  card: null, part: null, drawn: 'shaded', warm: 0,
};

const scene = () => window.__mtrScene;
const kit = () => scene()?.walkKit;
const walk = () => window.mtrWalk;
const nameOf = (id) => kit()?.components.find((c) => c.id === id)?.name || id;

/* ------------------------------------------------------------- progress */

function load() {
  try { const s = JSON.parse(localStorage.getItem(STORE)); if (s?.v === 1) return s; } catch { /* nothing stored, or storage is off */ }
  return { v: 1, inducted: false, sound: true, last: ROLES[0].id, roles: {} };
}
let S = load();
function save() { try { localStorage.setItem(STORE, JSON.stringify(S)); } catch { /* private mode: progress lasts for this visit */ } }

const missionsOf = (role) => [DAY_ONE, ...role.missions];
const bestOf = (role, m) => S.roles[role.id]?.[m.id] || null;
const passed = (role, i) => (bestOf(role, missionsOf(role)[i])?.pct ?? 0) >= PASS;
const unlocked = (role, i) => i === 0 || passed(role, i - 1);
const passedCount = (role) => missionsOf(role).filter((_, i) => passed(role, i)).length;
const xpOf = (role) => missionsOf(role).reduce((n, m) => n + (bestOf(role, m)?.xp || 0), 0);
function nextMission(role) { const list = missionsOf(role); const i = list.findIndex((_, n) => !passed(role, n)); return i < 0 ? list.length - 1 : i; }
const grade = (pct) => (pct >= 0.95 ? 'S' : pct >= 0.8 ? 'A' : pct >= PASS ? 'B' : 'C');

/* ---------------------------------------------------------------- sound */

/** Short synthesised cues. Nothing is loaded; the first one waits for a click or a key. */
function sfx(name) {
  if (!S.sound) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ac = G.ac || (G.ac = new AC());
    if (ac.state === 'suspended') ac.resume();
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
    <div class="nh-talk" role="status" aria-live="polite" hidden><b></b><p></p><small><kbd>Enter</kbd> next</small></div>
    <div class="nh-prompt" hidden><span class="nh-prompt-text"></span><i><u></u></i></div>
    <button type="button" class="nh-act" hidden>HOLD</button>
    <div class="nh-btns"><button type="button" data-g="hint">Hint<kbd>H</kbd></button><button type="button" data-g="guide">Guide<kbd>N</kbd></button><button type="button" data-g="view">View<kbd>V</kbd></button><button type="button" data-g="pause">Pause<kbd>Esc</kbd></button></div>`;
  hud.addEventListener('click', onClick);
  const act = $('.nh-act', hud);
  const press = (down) => (e) => { if (act.dataset.mode !== 'hold') return; e.preventDefault(); G.holding = down; };
  act.addEventListener('click', () => { if (act.dataset.mode === 'tag') walk()?.act('inspect'); else if (act.dataset.mode === 'use') window.mtrSim?.use?.(); act.blur(); });
  act.addEventListener('pointerdown', press(true));
  for (const type of ['pointerup', 'pointercancel', 'pointerleave']) act.addEventListener(type, press(false));
  $('.stage').appendChild(hud);
  G.hud = hud;
}

function setState(state) {
  G.state = state;
  const playing = state === 'play' || state === 'ask' || state === 'card' || state === 'pause';
  document.body.classList.toggle('nocap-play', playing);
  G.el.dataset.state = state;
  G.el.hidden = state === 'off';
  G.hud.hidden = !playing;
  if (state !== 'play') { G.holding = false; walk()?.clearKeys?.(); document.exitPointerLock?.(); }
  // Between jobs the unit sits at dusk; a job brings its own time of day and weather.
  if (!playing && state !== 'off') window.mtrSim?.time('dusk');
  render();
}

function render() {
  const html = { title: titleView, select: selectView, brief: briefView, ask: askView, card: cardView, pause: pauseView, result: resultView }[G.state]?.() ?? '';
  G.view.innerHTML = html;
  if (G.state === 'card') mountPart();
  // A question takes the focus itself, not its first option: Enter must not answer by accident.
  (G.view.querySelector('[data-focus]') || G.view.querySelector('button'))?.focus({ preventScroll: true });
}

function titleView() {
  return `<section class="nc-title">
    <p class="nc-pre">MTR DRILLTECH PRESENTS</p>
    <h1 class="nc-logo" aria-label="${esc(GAME.name)}"><span>HWU<i>&#215;</i></span><span>GAMING</span></h1>
    <p class="nc-eyebrow">${esc(GAME.eyebrow)} · PLUG AND ABANDON</p>
    <p class="nc-tag">${esc(GAME.tagline)}</p>
    <button type="button" class="nc-start" data-g="crew" data-focus>PRESS START</button>
    <p class="nc-how">${ROLES.length} crew positions · ${ROLES.length * 3} missions · one well to seal</p>
    <div class="nc-foot"><button type="button" data-g="sound">Sound: ${S.sound ? 'on' : 'off'}</button>${gameOnly() ? '' : '<button type="button" data-g="exit">Exit to the explorer</button>'}${player() ? '<button type="button" data-g="signout">Sign out</button>' : ''}</div>
    ${player() ? `<p class="nc-player">PLAYER <b>${esc(player())}</b></p>` : ''}
    <p class="nc-note">${esc(NOTE)}</p>
  </section>`;
}

function selectView() {
  const role = ROLES[G.role], list = missionsOf(role);
  const roster = ROLES.map((r, i) => `<button type="button" role="option" aria-selected="${i === G.role}" class="${i === G.role ? 'on' : ''}" data-g-role="${i}">
      <i>${String(i + 1).padStart(2, '0')}</i><span><b>${esc(r.short)}</b><small>${esc(SQUADS[r.squad])}</small></span>
      <em aria-label="${passedCount(r)} of 3 missions passed">${[0, 1, 2].map((n) => `<u class="${passed(r, n) ? 'ok' : ''}"></u>`).join('')}</em>
    </button>`).join('');
  const rows = list.map((m, i) => {
    const b = bestOf(role, m), open = unlocked(role, i);
    const status = !open ? 'LOCKED' : b ? `${grade(b.pct)} · ${b.xp} XP` : 'NEW';
    return `<button type="button" class="${i === G.pick ? 'on' : ''} ${open ? '' : 'locked'} ${b && b.pct >= PASS ? 'done' : ''}" data-g-mission="${i}" ${open ? '' : 'disabled'}>
      <i>${String(i + 1).padStart(2, '0')}</i><span><b>${esc(m.title)}</b><small>${esc(i === 0 ? 'Induction: every character starts here' : m.sub)}</small></span><em>${status}</em></button>`;
  }).join('');
  const m = list[G.pick];
  return `<section class="nc-select">
    <header class="nc-bar"><button type="button" data-g="title" aria-label="Back to the title">&#8592;</button><div><span>${esc(GAME.name)} · ${esc(GAME.eyebrow)}</span><b>Pick your character</b></div></header>
    <div class="nc-roster" role="listbox" aria-label="Crew positions">${roster}</div>
    <aside class="nc-role" style="--role:${esc(role.outfit.vest)}">
      <span class="nc-squad">${esc(SQUADS[role.squad])} · ${RANKS[passedCount(role)]} · ${xpOf(role)} XP</span>
      <h2>${esc(role.nick)}</h2>
      <p class="nc-name">${esc(role.name)}</p>
      <p class="nc-line">${esc(role.line)}</p>
      <ul class="nc-does">${role.does.map((d) => `<li>${esc(d)}</li>`).join('')}</ul>
      <div class="nc-missions">${rows}</div>
      <button type="button" class="nc-go" data-g="brief" data-focus>LOCK IN<small>${esc(m.title)}</small></button>
      <p class="nc-keys"><kbd>&#8593;</kbd><kbd>&#8595;</kbd> character · <kbd>1</kbd>–<kbd>3</kbd> mission · <kbd>Enter</kbd> lock in</p>
    </aside>
  </section>`;
}

function briefView() {
  const role = ROLES[G.role], m = missionsOf(role)[G.pick];
  const first = m === DAY_ONE;
  const count = first ? (S.inducted ? DAY_ONE.short : DAY_ONE.full).reduce((a, b) => a + b, 0) : m.steps.length;
  return `<section class="nc-card nc-brief">
    <span class="nc-kicker">MISSION ${String(G.pick + 1).padStart(2, '0')} · ${esc(role.short).toUpperCase()}</span>
    <h2>${esc(m.title)}</h2>
    <p class="nc-sub">${esc(m.sub)}</p>
    <p class="nc-lead">${first
      ? (S.inducted ? 'Re-induction for a new character: a shorter draw from the same components and the same rules.' : 'Before anyone works on the unit: name the basic components, then show you know the everyday rules.')
      : esc(role.line)}</p>
    <ul class="nc-rules">
      <li><b>TAG</b><span>No beacon. Find the equipment, aim at it and press <kbd>E</kbd>. A wrong tag costs XP.</span></li>
      <li><b>BEACON</b><span>Walk to the amber beam. Some stations ask a question; the clock stops while you answer.</span></li>
      <li><b>HOLD</b><span>At a check, hold <kbd>E</kbd> until the bar fills.</span></li>
      <li><b>CARD</b><span>Each objective ends on a card for that equipment: a 3D view and what it is for. The clock waits.</span></li>
    </ul>
    <p class="nc-meta">${count} objectives · par ${clock(m.par)} · ${Math.round(PASS * 100)}% of the XP unlocks the next mission · <kbd>H</kbd> hint · <kbd>Esc</kbd> pause</p>
    <footer><button type="button" class="primary" data-g="start" data-focus>LET'S GO</button><button type="button" data-g="crew">Back</button></footer>
  </section>`;
}

function askView() {
  const r = G.run, s = r.steps[r.i], a = s.given;
  const options = s.opts.map((o, i) => `<button type="button" data-g-answer="${i}" class="${a == null ? '' : i === s.correct ? 'right' : i === a ? 'wrong' : ''}" ${a == null ? '' : 'disabled'}><kbd>${i + 1}</kbd><span>${esc(o)}</span></button>`).join('');
  const verdict = a == null ? '<p class="nc-meta">The clock is stopped while you answer.</p>'
    : `<div class="nc-why ${a === s.correct ? 'ok' : 'no'}"><b>${a === s.correct ? `Clean. +${STEP_XP} XP` : 'Not the expected answer.'}</b><p>${esc(s.why)}</p></div>
       <footer><button type="button" class="primary" data-g="next" data-focus>Continue</button></footer>`;
  return `<section class="nc-card nc-ask" ${a == null ? 'tabindex="-1" data-focus' : ''}>
    <span class="nc-kicker">OBJECTIVE ${r.i + 1} OF ${r.steps.length} · ${esc(nameOf(s.at)).toUpperCase()}</span>
    <h2>${esc(s.q)}</h2>
    <div class="nc-options">${options}</div>${verdict}
  </section>`;
}

/** How the explorer names the unit's systems. */
const SYSTEMS = { SS: 'Structure & Access', HY: 'Hydraulic Lift & Slips', WC: 'Well Control', PS: 'Hydraulic Power & Control', DS: 'Tubulars & Handling' };

/** What the card says was done, by kind of objective. */
const DID = { tag: 'TAGGED', ask: 'ANSWERED', hold: 'CHECK DONE' };

/** After an objective: the assembly it was about on its own, and what its equipment record says. */
function cardView() {
  const k = G.card, r = G.run;
  const gain = k.xp > 0 ? `+${k.xp} XP${k.kind === 'tag' && k.clean ? ' · CLEAN' : ''}` : 'NO XP';
  const c = kit()?.components.find((x) => x.id === k.id) || { id: k.id, name: k.id };
  const chips = (list, cls = '') => (list?.length ? `<ul class="nc-chips ${cls}">${list.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '');
  const part = (head, body) => (body ? `<h3>${head}</h3>${body}` : '');
  const drawn = G.drawn || 'shaded';
  return `<section class="nc-card nc-part" aria-label="${esc(c.name)}">
    <div class="nc-part-view">
      <span class="nc-part-tag">3D VIEW<small>Drag to turn · scroll to zoom</small></span>
      <div class="nc-part-modes" role="group" aria-label="How the model is drawn"><button type="button" class="${drawn === 'shaded' ? 'on' : ''}" data-g-part="shaded">Model</button><button type="button" class="${drawn === 'lines' ? 'on' : ''}" data-g-part="lines">Line drawing</button></div>
      <p class="nc-part-foot">Illustrative model · generic training geometry</p>
    </div>
    <div class="nc-part-info">
      <div class="nc-part-text">
        <span class="nc-kicker">${DID[k.kind] || 'DONE'} · OBJECTIVE ${r.i + 1} OF ${r.steps.length}</span>
        <h2>${esc(c.name)}</h2>
        <p class="nc-part-id">${c.code ? `<code>${esc(c.code)}</code>` : ''}${SYSTEMS[c.system] ? `<span>${esc(SYSTEMS[c.system])}</span>` : ''}<b class="${k.xp > 0 ? '' : 'none'}">${gain}</b></p>
        ${part('What it does', c.summary && `<p class="lead">${esc(c.summary)}</p>`)}
        ${part('Engineering note', c.engineering && `<p>${esc(c.engineering)}</p>`)}
        ${part('Where it sits', c.location && `<p>${esc(c.location)}</p>`)}
        ${part('Watch out for', chips(c.hazards, 'warn'))}
        ${part('Works with', chips((c.connections || []).map(nameOf)))}
        <p class="nc-note">${esc(NOTE)}</p>
      </div>
      <footer><button type="button" class="primary" data-g="card-next" data-focus>Continue</button><span class="nc-part-hint">The clock is stopped<i> · <kbd>Enter</kbd></i></span></footer>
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
  if (!G.part) { try { G.part = createPartView(kit()); } catch { G.part = null; } }
  G.part?.mode(G.drawn || 'shaded');
  if (G.part?.show(G.card.id)) host.prepend(G.part.canvas);
  else host.classList.add('none');
}

function dropPart() { clearTimeout(G.warm); G.part?.dispose(); G.part = null; }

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
  const k = G.card;
  G.card = null;
  setState('play');
  G.last = performance.now();
  if (k.kind === 'tag') pop(`${nameOf(k.id)}: tagged`, 'ok', `+${k.xp} XP${k.clean ? ' · CLEAN' : ''}`);
  else if (k.kind === 'hold') pop(k.fin || 'Check done.', 'ok', `+${k.xp} XP`);
  advance();
}

function pauseView() {
  return `<section class="nc-card nc-pause">
    <span class="nc-kicker">PAUSED</span><h2>${esc(G.run.m.title)}</h2>
    <footer class="stack"><button type="button" class="primary" data-g="resume" data-focus>Resume</button><button type="button" data-g="restart">Restart the mission</button><button type="button" data-g="crew">Back to the crew</button><button type="button" data-g="sound">Sound: ${S.sound ? 'on' : 'off'}</button><button type="button" data-g="exit">Exit to the explorer</button></footer>
  </section>`;
}

function resultView() {
  const x = G.result, role = ROLES[x.role], list = missionsOf(role);
  const hasNext = x.pass && x.mission + 1 < list.length;
  const review = x.steps.map((s) => {
    const label = s.k === 'ask' ? s.q : s.k === 'tag' ? s.say : s.act;
    const detail = s.k === 'ask' && !s.ok ? `<p><i>Expected:</i> ${esc(s.o[0])}</p><p>${esc(s.why)}</p>` : s.k === 'tag' && (s.strikes || s.hinted) ? `<p>${s.strikes ? s.strikes + ' wrong tag' + (s.strikes > 1 ? 's' : '') : ''}${s.strikes && s.hinted ? ', ' : ''}${s.hinted ? 'hint used' : ''}. It is the ${esc(nameOf(s.at))}.</p>` : '';
    return `<li class="${s.xp >= STEP_XP ? 'ok' : s.xp > 0 ? 'part' : 'no'}"><span>${s.k.toUpperCase()}</span><div><b>${esc(label)}</b>${detail}</div><em>+${s.xp}</em></li>`;
  }).join('');
  const lastOfAll = x.pass && x.mission === list.length - 1;
  return `<section class="nc-card nc-result ${x.pass ? 'pass' : 'fail'}">
    <div class="nc-grade" aria-label="Grade ${x.grade}">${x.grade}</div>
    <span class="nc-kicker">${esc(role.short).toUpperCase()} · MISSION ${String(x.mission + 1).padStart(2, '0')}</span>
    <h2>${x.pass ? (lastOfAll ? 'Well capped. GG.' : 'Shift complete') : 'Run it back'}</h2>
    <p class="nc-sub">${esc(x.title)}${x.pass ? '' : `: ${Math.round(PASS * 100)}% of the XP is needed to move on`}</p>
    <div class="nc-stats"><div><b>${x.xp}</b><span>of ${x.max} XP</span></div><div><b>${clock(x.time)}</b><span>par ${clock(x.par)}${x.bonus ? ' · +' + x.bonus + ' XP' : ''}</span></div><div><b>${x.right}/${x.asked}</b><span>expected answers</span></div><div><b>${x.clean}/${x.tags}</b><span>clean tags</span></div></div>
    ${x.overboard ? `<p class="nc-meta">Overboard ${x.overboard} time${x.overboard > 1 ? 's' : ''}: -${x.overboard * 50} XP. Stay inside the handrails.</p>` : ''}
    <ol class="nc-review">${review}</ol>
    <p class="nc-note">${esc(NOTE)}</p>
    <footer>${hasNext ? '<button type="button" class="primary" data-g="next-mission" data-focus>Next mission</button>' : ''}<button type="button" class="${hasNext ? '' : 'primary'}" data-g="restart" ${hasNext ? '' : 'data-focus'}>${x.pass ? 'Play it again' : 'Run it back'}</button><button type="button" data-g="crew">Back to the crew</button></footer>
  </section>`;
}

/* ----------------------------------------------------------------- flow */

async function open() {
  if (G.state !== 'off' || G.opening) return false;
  // The game is for signed-in players: a visitor whose session has ended signs in again first.
  const gate = window.mtrAccess;
  if (gate && !gate.session()) { location.replace(gate.base + 'login.html?next=' + encodeURIComponent(location.pathname + HASH)); return false; }
  G.opening = true;
  try {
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
    G.pick = nextMission(ROLES[G.role]);
    walk().outfit(ROLES[G.role].outfit);
    if (S.gold) walk().outfit({ hat: GOLD_HAT });
    window.mtrSim?.outfit(ROLES[G.role].outfit);
    toBase();
    G.t = 0; G.last = performance.now();
    cancelAnimationFrame(G.raf); G.raf = requestAnimationFrame(frame);
    setState('title');
    if (!isGameHash()) history.replaceState(null, '', HASH);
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
  G.run = null; G.card = null;
  dropPart();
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
  if (gameOnly() && !G.leaving) { setTimeout(open, 0); return; }
  if (!keepAddress) window.mtrHub?.show('home');
}

function pickRole(i) {
  G.role = (i + ROLES.length) % ROLES.length;
  const role = ROLES[G.role];
  G.pick = nextMission(role);
  S.last = role.id; save();
  walk()?.outfit(role.outfit);
  if (S.gold) walk()?.outfit({ hat: GOLD_HAT });
  window.mtrSim?.outfit(role.outfit);
  sfx('tick');
  if (G.state === 'select') { render(); $('.nc-roster .on', G.view)?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
}
function pickMission(i) {
  const role = ROLES[G.role];
  if (i < 0 || i >= missionsOf(role).length || !unlocked(role, i)) { sfx('bad'); return false; }
  G.pick = i; sfx('tick');
  if (G.state === 'select') render();
  return true;
}
function toCrew() {
  removeBeacon(); G.run = null;
  walk()?.mark(null);
  toBase();
  G.pick = Math.min(G.pick, missionsOf(ROLES[G.role]).length - 1);
  if (!unlocked(ROLES[G.role], G.pick)) G.pick = nextMission(ROLES[G.role]);
  setState('select');
}

/* -------------------------------------------------------------- mission */

function shuffle(list) { const a = list.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

function buildSteps(m) {
  let steps;
  if (m === DAY_ONE) {
    const [nt, na] = S.inducted ? DAY_ONE.short : DAY_ONE.full;
    const tags = shuffle(DAY_ONE.tags).slice(0, nt).map((s) => ({ k: 'tag', ...s }));
    const seen = new Set();   // one question per station
    const asks = shuffle(DAY_ONE.asks).filter((s) => !seen.has(s.at) && seen.add(s.at)).slice(0, na).map((s) => ({ k: 'ask', ...s }));
    steps = [];
    for (let i = 0; i < Math.max(nt, na); i++) { if (tags[i]) steps.push(tags[i]); if (asks[i]) steps.push(asks[i]); }
  } else steps = m.steps.map((s) => ({ ...s }));
  for (const s of steps) {
    s.xp = 0; s.strikes = 0; s.hinted = false; s.done = false;
    if (s.k === 'ask') { const order = shuffle([0, 1, 2]); s.opts = order.map((i) => s.o[i]); s.correct = order.indexOf(0); s.given = null; }
  }
  return steps;
}

function start() {
  const role = ROLES[G.role], m = missionsOf(role)[G.pick];
  if (!unlocked(role, G.pick) || !walk()?.state) return false;
  removeBeacon();
  const w = walk();
  // A job is worked through your own eyes; V goes back to the chase view.
  w.pose({ dist: null, shoulder: null, first: true });
  const steps = buildSteps(m);
  // Start away from the first objective, so a mission opens with a walk and not with a question.
  const from = steps[0].at === 'hwu-access' ? 'hwu-tank' : 'hwu-access';
  if (!w.goTo(from)) w.put({ x: G.base.x, y: G.base.y, z: G.base.z }, G.base.face + Math.PI);
  G.run = { m, role: G.role, mission: G.pick, steps, i: -1, elapsed: 0, spot: null, held: 0, overboard: 0, skipped: 0, dist: null, dy: 0 };
  setState('play');
  // Each job has its own time of day and weather.
  const time = m === DAY_ONE ? 'dawn' : TIMES[G.pick % TIMES.length];
  window.mtrSim?.time(time);
  $('.nh-env', G.hud).textContent = window.mtrSim?.label(time) || '';
  banner(`MISSION ${String(G.pick + 1).padStart(2, '0')}`, m.title);
  sfx('start');
  // The deck lead meets you where the job starts: turn to face them, and hear them out.
  const met = window.mtrSim?.greet?.();
  if (met) { const p = w.state; w.put({ x: p.x, y: p.y, z: p.z }, met.yaw); w.pose({ pitch: -0.04 }); }
  talk(m === DAY_ONE
    ? ['Morning. Welcome aboard.', 'Your job card is top left. Walk the unit, name the kit, answer the basics.', 'Lost on deck? Press N and follow the marks.']
    : [`${m.title}. Your job card is top left.`, 'Work it top to bottom and finish each check before you move on.', 'Need the way? Press N and follow the marks.']);
  advance();
  G.last = performance.now();
  // The card's 3D view is made under the opening banner, on the first objective's assembly,
  // so that its shaders are built before the first card needs them.
  clearTimeout(G.warm);
  G.warm = setTimeout(() => {
    if (G.state !== 'play' || !G.run) return;
    try { G.part ||= createPartView(kit()); G.part?.show(G.run.steps.find((x) => !x.done && !x.skipped)?.at); } catch { /* the card says so when there is no view */ }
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
    r.spot = walk().spot(r.steps[r.i].at);
    if (r.spot) break;
    r.steps[r.i].skipped = true; r.skipped += 1; r.i += 1;   // nowhere to stand beside it on this model
  }
  if (r.i >= r.steps.length) { finish(); return; }
  const s = r.steps[r.i];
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
  if (G.state === 'play') tick(dt);
  else if (G.state === 'card') { G.card.t += dt; G.part?.frame(dt); }
  else showcase();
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
  if (G.talk && r.elapsed > 2.4) { if (!G.talk.on) { G.talk.on = true; paintTalk(); } G.talk.t += dt; if (G.talk.t > TALK_SEC) talkNext(); }
  const s = r.steps[r.i];
  const dx = r.spot.x - w.x, dz = r.spot.z - w.z;
  r.dist = Math.hypot(dx, dz); r.dy = r.spot.y - w.y;
  r.near = w.near;
  r.inReach = r.dist <= REACH && Math.abs(r.dy) <= REACH_UP;
  if (G.beacon) {
    G.beacon.children[0].material.opacity = 0.3 + 0.18 * Math.sin(r.elapsed * 4);
    G.beacon.children[0].visible = !(r.inReach && w.firstPerson);   // standing in the beam, through your own eyes, it would tint everything
  }
  if (s.k === 'ask' && r.inReach && r.elapsed > 1.5) { arrive(); return; }   // not under the opening banner
  if (s.k === 'hold') {
    if (r.inReach && G.holding) { r.held += dt; if (r.held >= HOLD_SEC) { completeHold(); return; } }
    else r.held = Math.max(0, r.held - dt * 1.5);
  }
  paintHud(dx, dz);
}

function arrive() {
  const r = G.run;
  if (!r || G.state !== 'play' || r.steps[r.i].k !== 'ask') return;
  removeBeacon();
  setState('ask');
}

function answer(i) {
  const r = G.run;
  if (!r || G.state !== 'ask') return;
  const s = r.steps[r.i];
  if (s.given != null || !(i >= 0 && i < s.opts.length)) return;
  s.given = +i; s.ok = s.given === s.correct; s.xp = s.ok ? STEP_XP : 0; s.done = true;
  sfx(s.ok ? 'ok' : 'bad');
  render();
}

function next() {
  const r = G.run;
  if (!r || G.state !== 'ask' || r.steps[r.i].given == null) return;
  openCard(r.steps[r.i]);
}

function completeHold() {
  const r = G.run, s = r.steps[r.i];
  s.xp = STEP_XP; s.done = true; s.ok = true;
  G.holding = false;
  sfx('ok');
  openCard(s);
}

/** Walk mode's inspect action, while a mission runs: this is the tag. */
function onInspect(nearId) {
  if (G.state === 'off') return false;
  const r = G.run;
  if (!r || G.state !== 'play') return true;
  const s = r.steps[r.i];
  if (s.k !== 'tag') { pop(s.k === 'hold' ? 'Get to the beacon, then hold E.' : 'Follow the beacon.', 'info'); return true; }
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
    pop(`Not it. That is the ${nameOf(nearId)}.`, 'bad', '-25 XP');
    sfx('bad');
    if (s.strikes >= 2 && !s.hinted) hint(true);
    paintHud();
  } else pop('Nothing in range. Get within 5 m and aim at it.', 'info');
  return true;
}

function onOverboard() {
  const r = G.run;
  if (!r || G.state !== 'play') return;
  r.overboard += 1;
  pop('Overboard. Stay inside the handrails.', 'bad', '-50 XP');
  sfx('bad');
}

function hint(auto) {
  const r = G.run;
  if (!r || G.state !== 'play') return;
  const s = r.steps[r.i];
  if (s.k !== 'tag') { pop('Follow the amber beam, or press N for marks on the deck.', 'info'); return; }
  if (s.hinted) return;
  s.hinted = true;
  placeBeacon(r.spot); walk().mark(s.at);
  pop(auto ? 'Two wrong tags: beacon on.' : 'Hint on: follow the beam.', 'info', 'Tag is now worth 40 XP');
  paintHud();
}

/** N: marks on the deck from where you stand to the job. Finding a component is still yours to do. */
function guide() {
  const r = G.run;
  if (!r || G.state !== 'play') return;
  const s = r.steps[r.i];
  if (s.k === 'tag' && !s.hinted) { pop('Finding it is the job. Press H if you want a hint.', 'info'); return; }
  if (!window.mtrSim?.guide(r.spot, GUIDE_SEC)) { pop('Follow the amber beam.', 'info'); return; }
  sfx('tick');
  pop('Guide marks on.', 'info', `${GUIDE_SEC} SECONDS`);
}

/* The deck lead's lines, one at a time, under the view. Walking on does not stop them. */
function talk(lines) { G.talk = lines?.length ? { lines, i: 0, t: 0, on: false } : null; paintTalk(); }
function talkNext() {
  const k = G.talk; if (!k) return;
  k.i += 1; k.t = 0;
  if (k.i >= k.lines.length) G.talk = null;
  paintTalk();
}
function paintTalk() {
  const box = $('.nh-talk', G.hud), k = G.talk;
  box.hidden = !k || !k.on;
  if (k) { $('b', box).textContent = 'DECK LEAD'; $('p', box).textContent = k.lines[k.i]; }
}

function finish() {
  const r = G.run, role = ROLES[r.role];
  removeBeacon(); walk().mark(null);
  window.mtrSim?.guide(null); window.mtrSim?.dismiss?.(); talk(null);
  const steps = r.steps.filter((s) => !s.skipped);
  const max = steps.length * STEP_XP;
  const bonus = r.elapsed <= r.m.par ? 50 : 0;
  const xp = Math.max(0, Math.min(max, steps.reduce((n, s) => n + s.xp, 0) + bonus - r.overboard * 50));
  const pct = max ? xp / max : 0;
  const asks = steps.filter((s) => s.k === 'ask'), tags = steps.filter((s) => s.k === 'tag');
  const pass = pct >= PASS;
  G.result = {
    role: r.role, mission: r.mission, title: r.m.title, xp, max, pct, pass, grade: grade(pct), bonus, time: r.elapsed, par: r.m.par,
    right: asks.filter((s) => s.ok).length, asked: asks.length, clean: tags.filter((s) => s.ok).length, tags: tags.length,
    overboard: r.overboard, skipped: r.skipped, steps,
  };
  const mine = S.roles[role.id] || (S.roles[role.id] = {});
  const old = mine[r.m.id];
  if (!old || pct > old.pct || (pct === old.pct && r.elapsed < old.time)) mine[r.m.id] = { xp, pct, time: Math.round(r.elapsed) };
  if (pass && r.m === DAY_ONE) S.inducted = true;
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
  const r = G.run, hud = G.hud;
  if (!r || !hud || r.i >= r.steps.length) return;
  const s = r.steps[r.i], role = ROLES[r.role];
  $('.nh-chip', hud).textContent = `${role.short} · ${r.m.title}`.toUpperCase();
  $('.nh-say', hud).textContent = s.k === 'hold' && r.inReach ? s.act : s.say;
  const level = Math.abs(r.dy) > REACH_UP ? (r.dy > 0 ? ' · go up a level' : ' · go down a level') : '';
  const where = r.dist == null ? '' : ` · ${Math.round(r.dist)} m${level}`;
  $('.nh-sub', hud).textContent = s.k === 'tag' ? (s.hinted ? `Hint on${where}` : s.clue) : `${nameOf(s.at)}${where}`;
  const pips = $('.nh-pips', hud);
  if (pips.childElementCount !== r.steps.length) pips.innerHTML = r.steps.map(() => '<i></i>').join('');
  const mark = (x, i) => (i === r.i ? 'now' : !x.done ? (x.skipped ? 'skip' : '') : x.xp >= STEP_XP ? 'ok' : x.xp > 0 ? 'part' : 'no');
  [...pips.children].forEach((p, i) => { p.className = mark(r.steps[i], i); });
  // The job card's checklist: every step of the job, ticked off as it is done.
  const list = $('.nh-list', hud), sig = r.m.id + ':' + r.steps.map((x, i) => mark(x, i) + x.xp).join(',');
  if (list.dataset.sig !== sig) {
    list.dataset.sig = sig;
    list.innerHTML = r.steps.map((x, i) => `<li class="${mark(x, i)}">${esc(x.say)}${x.done ? `<span>+${x.xp}</span>` : ''}</li>`).join('');
  }
  $('.nh-clock', hud).textContent = clock(r.elapsed);
  $('.nh-clock', hud).classList.toggle('late', r.elapsed > r.m.par);
  $('.nh-xp', hud).textContent = `${r.steps.reduce((n, x) => n + x.xp, 0)} XP`;

  const arrow = $('.nh-arrow', hud), guided = s.k !== 'tag' || s.hinted;
  arrow.hidden = !guided || dx === undefined;
  if (guided && dx !== undefined) {
    const e = kit().camera.matrixWorld.elements;
    const angle = Math.atan2(dx, dz) - Math.atan2(-e[8], -e[10]);
    arrow.firstElementChild.style.transform = `rotate(${(-angle * 180) / Math.PI}deg)`;
  }

  const prompt = $('.nh-prompt', hud), act = $('.nh-act', hud), bar = $('.nh-prompt u', hud);
  const aim = $('.nh-aim', hud), working = s.k === 'hold' && r.inReach;
  aim.classList.toggle('on', working); aim.style.setProperty('--p', working ? Math.min(100, (r.held / HOLD_SEC) * 100).toFixed(1) : '0');
  if (s.k === 'tag') {
    prompt.hidden = false;
    prompt.classList.toggle('live', !!r.near || (s.hinted && r.inReach));
    $('.nh-prompt-text', hud).innerHTML = r.near || (s.hinted && r.inReach) ? '<kbd>E</kbd> TAG IT' : 'Find it · aim · <kbd>E</kbd> to tag';
    bar.parentElement.hidden = true; act.hidden = false; act.dataset.mode = 'tag'; act.textContent = 'TAG';
  } else if (s.k === 'hold' && r.inReach) {
    prompt.hidden = false; prompt.classList.add('live');
    $('.nh-prompt-text', hud).innerHTML = `HOLD <kbd>E</kbd> · ${esc(s.act)}`;
    bar.parentElement.hidden = false; bar.style.width = `${Math.min(100, (r.held / HOLD_SEC) * 100)}%`;
    act.hidden = false; act.dataset.mode = 'hold'; act.textContent = 'HOLD';
  } else { prompt.hidden = true; act.hidden = true; }
  // The side job borrows the prompt when you are looking at something of its own.
  const side = window.mtrSim?.side?.();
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
  else if (d.gPart) partMode(d.gPart);
  else if (d.g) command(d.g);
  if (t.closest('.nocap-hud')) t.blur();
}

function command(name) {
  if (name === 'crew') { sfx('tick'); toCrew(); }
  else if (name === 'title') { sfx('tick'); toBase(); setState('title'); }
  else if (name === 'brief') { if (unlocked(ROLES[G.role], G.pick)) { sfx('tick'); setState('brief'); } }
  else if (name === 'start') start();
  else if (name === 'restart') { const from = G.run || G.result; if (from) { G.role = from.role; G.pick = from.mission; } start(); }
  else if (name === 'next-mission') { G.pick = Math.min(G.result.mission + 1, missionsOf(ROLES[G.role]).length - 1); toBase(); setState('brief'); }
  else if (name === 'next') next();
  else if (name === 'card-next') { if (G.card?.t > 0.5) cardNext(); }   // not on the Enter that closed the question
  else if (name === 'hint') hint();
  else if (name === 'view') { if (G.state === 'play') walk()?.act('view'); }
  else if (name === 'guide') guide();
  else if (name === 'pause') pause();
  else if (name === 'resume') resume();
  else if (name === 'sound') { S.sound = !S.sound; save(); sfx('tick'); render(); }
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
    if (key === 'e' && window.mtrSim?.side?.()?.prompt) { if (!e.repeat) window.mtrSim.use(); return true; }
    if (key === 'e' && G.run?.steps[G.run.i]?.k === 'hold') { G.holding = true; return true; }
    return 'mgt'.includes(key) && key.length === 1;   // missions, crew brief and go-to stay out of a mission
  }
  if (e.repeat) return true;
  const enter = key === 'enter' || key === ' ';
  if (G.state === 'title') { if (enter) command('crew'); else if (key === 'escape' && !gameOnly()) close(); }
  else if (G.state === 'select') {
    if (key === 'arrowup' || key === 'arrowleft') pickRole(G.role - 1);
    else if (key === 'arrowdown' || key === 'arrowright') pickRole(G.role + 1);
    else if ('123'.includes(key) && key.length === 1) pickMission(+key - 1);
    else if (enter) command('brief');
    else if (key === 'escape') command('title');
  } else if (G.state === 'brief') { if (enter) start(); else if (key === 'escape') toCrew(); }
  else if (G.state === 'ask') {
    const s = G.run.steps[G.run.i];
    if ('123'.includes(key) && key.length === 1 && s.given == null) answer(+key - 1);
    else if (enter && s.given != null) next();
  } else if (G.state === 'card') { if ((enter || key === 'e' || key === 'escape') && G.card.t > 0.5) cardNext();   // not on the key that tagged it
  } else if (G.state === 'pause') { if (enter || key === 'escape') resume(); }
  else if (G.state === 'result') { if (enter) command(G.result.pass && G.result.mission + 1 < missionsOf(ROLES[G.role]).length ? 'next-mission' : 'restart'); else if (key === 'escape') toCrew(); }
  return true;
}
addEventListener('keyup', (e) => { if (e.key?.toLowerCase() === 'e') G.holding = false; }, true);
addEventListener('blur', () => { G.holding = false; });

// A new scene (another model, a rebuild) ends the game: its character and beacon lived in the old one.
addEventListener('mtr-scene-dispose', () => { G.beacon = null; if (G.state !== 'off' && !G.opening) close(); });
addEventListener('hashchange', () => {
  if (isGameHash()) open();
  // A game pass stays in the game: put the address back once the Home page has reacted to it.
  else if (gameOnly()) setTimeout(() => { window.mtrHub?.hide(); history.replaceState(null, '', HASH); if (G.state === 'off') open(); }, 0);
  else if (G.state !== 'off') close(true);
});
if (isGameHash()) {
  const go = () => open();
  if (scene()) setTimeout(go, 0); else addEventListener('mtr-scene', go, { once: true });
}

window.mtrGame = {
  open, close: () => close(), start, answer, next, arrive, hint, pause, resume, tick,
  pick(id) { const i = typeof id === 'number' ? id : ROLES.findIndex((r) => r.id === id); if (i >= 0) pickRole(i); return i >= 0; },
  mission: (i) => pickMission(i),
  screen(name) { if (G.state !== 'off' && ['title', 'select', 'brief'].includes(name)) { if (name === 'brief') setState('brief'); else command(name === 'select' ? 'crew' : 'title'); } },
  tagNow: (id) => onInspect(id ?? G.run?.steps[G.run.i]?.at),
  cardNext, partMode, get part() { return G.part?.state || null; }, partTurn: (yaw, tilt) => G.part?.turn(yaw, tilt),
  guide, talkNext, get talking() { return G.talk ? G.talk.lines[G.talk.i] : null; },
  holdFor(sec = HOLD_SEC + 0.1) { G.holding = true; tick(0); tick(sec); G.holding = false; },
  reset() { S = { v: 1, inducted: false, sound: S.sound, last: ROLES[0].id, roles: {} }; save(); },
  roles: () => ROLES.map((r) => ({ id: r.id, missions: missionsOf(r).map((m) => m.id) })),
  get state() {
    const r = G.run, s = r?.steps[r.i];
    return {
      screen: G.state, role: ROLES[G.role].id, pick: G.pick, inducted: S.inducted, gold: !!S.gold, card: G.card && { id: G.card.id, kind: G.card.kind, xp: G.card.xp, clean: G.card.clean }, sound: S.sound, result: G.result && { ...G.result, steps: undefined },
      run: r && { mission: r.m.id, i: r.i, steps: r.steps.length, kind: s?.k, at: s?.at, correct: s?.correct ?? null, given: s?.given ?? null, hinted: !!s?.hinted, strikes: s?.strikes || 0,
        elapsed: r.elapsed, dist: r.dist, inReach: !!r.inReach, held: r.held, need: HOLD_SEC, beacon: !!G.beacon?.parent, xp: r.steps.reduce((n, x) => n + x.xp, 0), skipped: r.skipped, list: r.steps.map((x) => [x.k, x.at]) },
    };
  },
};
