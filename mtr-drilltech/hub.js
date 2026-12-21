/**
 * MTR DRILLTECH explorer home and component catalogue.
 *
 * A site-only layer over the generated explorer (see apply.mjs). It adds two
 * pages above the 3D workspace:
 *
 *   Home       where a session starts: the rig models, the catalogue, the live
 *              operation replays, walk mode, the equipment bench, the missions
 *              and the HWU Level 2 simulator.
 *   Catalogue  every equipment record of the three models, by system, with its
 *              function, location, hazards and connections, and a jump to the
 *              same record in 3D.
 *
 * The records are the explorer's own (explorer.getCatalogue()), so the
 * catalogue can never disagree with the 3D inspector. They are illustrative
 * training records, not rig-specific engineering data.
 *
 * Addresses: #home, #catalogue, #catalogue/<model>, #catalogue/<model>/<id>,
 * #explorer. Test hook: window.mtrHub.{show, hide, open, state}.
 */
// The explorer module finishes loading only once its first 3D scene is up, so
// it is imported in the background and the home page shows straight away.
let explorer = null;

const $ = (s, root = document) => root.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MODELS = ['jackup', 'land', 'hwu'];
const BLURB = {
  jackup: 'Self-elevating offshore unit with a cantilevered drilling package.',
  land: 'Onshore drilling package on a steel substructure.',
  hwu: 'Hydraulic jack and slips working tubulars over a live-well stack.',
};

const H = { view: null, model: 'jackup', system: 'all', record: null, query: '', data: null, el: null };

function data() {
  if (!H.data) H.data = explorer.getCatalogue();
  return H.data;
}

const loadingPage = () => `<div class="hub-page hub-home"><p class="hub-eyebrow">MTR DRILLTECH · RIG EXPLORER</p><h1>Loading the explorer…</h1><p class="hub-lead">Equipment records and the first 3D model are on their way.</p></div>`;

/* ------------------------------------------------------------------ pages */

function homePage() {
  const d = data();
  const total = MODELS.reduce((n, m) => n + d[m].components.length, 0);
  const rigs = MODELS.map((m) => `
    <button class="hub-rig" data-open-model="${m}">
      <span class="hub-rig-tag">${esc(d[m].info.eyebrow.replace(' ENGINEERING', ''))}</span>
      <b>${esc(d[m].info.title)}</b>
      <small>${esc(BLURB[m])}</small>
      <i>${d[m].systems.length} systems · ${d[m].components.length} assemblies</i>
    </button>`).join('');
  return `
  <div class="hub-page hub-home">
    <p class="hub-eyebrow">MTR DRILLTECH · RIG EXPLORER</p>
    <h1>Learn the rig, system by system.</h1>
    <p class="hub-lead">${MODELS.length} rig models · ${total} equipment assemblies · 3 operation replays. Pick where to start.</p>

    <section class="hub-nocap" aria-label="HWU x GAMING, the crew game">
      <div><span>NEW · HWU CREW MODE</span><h2>HWU <i>&#215;</i> <b>GAMING</b></h2><p>Pick your character from the plug and abandonment crew, from the OIM to the roustabout, and play their missions on foot. Everyone starts with Day One: name the basic components and know the everyday HSE rules.</p></div>
      <a class="hub-poster" href="assets/gaming-poster.webp" target="_blank" rel="noopener" title="Open the poster"><img src="assets/gaming-poster.webp" alt="HWU x GAMING poster: two crew in orange coveralls and harnesses stand on a platform" width="1191" height="1685" loading="lazy"></a>
      <button type="button" data-nocap="1">PLAY</button>
    </section>

    <section class="hub-nocap hub-intro" aria-label="Intro to Oil & Gas, the course game">
      <div><span>NEW · FOR NEWBIES</span><h2>INTRO TO <b>OIL &amp; GAS</b></h2><p>Five days of an oil and gas induction, played on the hydraulic workover unit: where oil comes from, how a well lives and ends, every part of the unit, how a job is run, well pressure, the rules and the business. Briefings at the stations, then checks.</p></div>
      <button type="button" data-nocap="intro">START</button>
    </section>

    <section class="hub-block">
      <header><h2>Rigs and units</h2><p>Open a model in 3D. Orbit it, isolate a system, look inside an assembly or build it up part by part.</p></header>
      <div class="hub-rigs">${rigs}</div>
    </section>

    <div class="hub-cards">
      <article class="hub-card">
        <h2>Component catalogue</h2>
        <p>Every assembly listed by system: what it does, where it sits, the hazards around it and what it connects to.</p>
        <div class="hub-actions"><button class="hub-btn primary" data-go="catalogue">Open the catalogue</button></div>
      </article>
      <article class="hub-card">
        <h2>Live operations</h2>
        <p>Replay a scenario on the rig with readings on the equipment, the well below it and decision moments to answer.</p>
        <div class="hub-actions"><button class="hub-btn primary" data-live="jackup">Jack-up drilling</button><button class="hub-btn" data-live="hwu" data-scn="hwu">HWU sand clean-out</button><button class="hub-btn" data-live="hwu" data-scn="hwu-pa">HWU plug and abandonment</button></div>
      </article>
      <article class="hub-card">
        <h2>Plug and abandonment job sheets</h2>
        <p>Eight animated drawings of the job on the HWU: the well, the unit and the six stages, with the barrier register filling in as each plug is proven.</p>
        <div class="hub-actions"><button class="hub-btn primary" data-sheets="d1">Open the job sheets</button><button class="hub-btn" data-sheets="unit">The unit</button><button class="hub-btn" data-sheets="d4">Deep plugs</button></div>
      </article>
      <article class="hub-card">
        <h2>Walk the rig</h2>
        <p>Go on deck as a crew member. Take the crew brief, walk between work areas and inspect equipment up close.</p>
        <div class="hub-actions"><button class="hub-btn primary" data-walk="jackup">Jack-up</button><button class="hub-btn" data-walk="land">Land rig</button><button class="hub-btn" data-walk="hwu">HWU</button></div>
      </article>
      <article class="hub-card">
        <h2>Equipment bench</h2>
        <p>Take one assembly off the rig and onto a stage: explode it, build it up piece by piece and cut a section through it.</p>
        <div class="hub-actions"><button class="hub-btn primary" data-bench-model="jackup" data-bench-id="bop">Jack-up BOP</button><button class="hub-btn" data-bench-model="land" data-bench-id="mud-pumps">Mud pumps</button><button class="hub-btn" data-bench-model="hwu" data-bench-id="hwu-jack">HWU jack</button></div>
      </article>
      <article class="hub-card">
        <h2>Missions</h2>
        <p>Drills on foot: follow the beacon to each station, some against the clock, and answer for what you would do there.</p>
        <div class="hub-actions"><button class="hub-btn primary" data-missions-model="jackup">Jack-up</button><button class="hub-btn" data-missions-model="land">Land rig</button><button class="hub-btn" data-missions-model="hwu">HWU</button></div>
      </article>
      <article class="hub-card">
        <h2>HWU Level 2 simulator</h2>
        <p>Run the hydraulic workover unit through its operations at the console, step by step.</p>
        <div class="hub-actions"><a class="hub-btn primary" href="level2/">Open the simulator</a></div>
      </article>
    </div>
    <p class="hub-note">Illustrative training models and scenarios. Not an engineering design, an operating procedure or a record of any rig.</p>
  </div>`;
}

function matches(c, q) {
  return !q || [c.name, c.code, c.id, c.summary, ...(c.aliases || [])].join(' ').toLowerCase().includes(q);
}

function cataloguePage() {
  const d = data();
  const cat = d[H.model];
  const q = H.query.toLowerCase().trim();
  const found = cat.components.filter((c) => matches(c, q));
  const shown = found.filter((c) => H.system === 'all' || c.system === H.system);
  const sysName = (id) => cat.systems.find((s) => s.id === id)?.name || id;
  const tabs = MODELS.map((m) => `<button class="hub-tab ${m === H.model ? 'active' : ''}" data-cat-model="${m}">${esc(d[m].info.short)}</button>`).join('');
  const sysRows = [{ id: 'all', name: 'All systems' }, ...cat.systems].map((s) => {
    const n = s.id === 'all' ? found.length : found.filter((c) => c.system === s.id).length;
    return `<button class="hub-sys ${s.id === H.system ? 'active' : ''}" data-cat-system="${s.id}"><code>${s.id === 'all' ? '··' : esc(s.id)}</code><span>${esc(s.name)}</span><i>${n}</i></button>`;
  }).join('');
  const cards = shown.map((c) => `
    <button class="hub-rec ${c.id === H.record ? 'active' : ''}" data-cat-record="${esc(c.id)}">
      <span class="hub-rec-top"><code>${esc(c.code)}</code><em>${esc(sysName(c.system))}</em></span>
      <b>${esc(c.name)}</b>
      <small>${esc(c.summary)}</small>
      <i>${c.hazards.length} hazards · ${c.connections.length} connections</i>
    </button>`).join('') || `<p class="hub-empty">No equipment matches “${esc(H.query)}” on this model.</p>`;
  return `
  <div class="hub-page hub-cat ${H.record ? 'has-record' : ''}">
    <div class="hub-cat-head">
      <div><p class="hub-eyebrow">COMPONENT CATALOGUE</p><h1>${esc(cat.info.title)}</h1>
      <p class="hub-lead">${cat.systems.length} systems · ${cat.components.length} assemblies, the same records as the 3D model.</p></div>
      <div class="hub-cat-tools"><div class="hub-tabs" role="tablist" aria-label="Rig model">${tabs}</div>
      <input class="hub-search" type="search" placeholder="Find equipment, ID or alias" aria-label="Search the catalogue" value="${esc(H.query)}"/></div>
    </div>
    <div class="hub-cat-body">
      <nav class="hub-systems" aria-label="Systems">${sysRows}</nav>
      <div class="hub-grid">${cards}</div>
      ${recordPanel(cat)}
    </div>
  </div>`;
}

function recordPanel(cat) {
  const c = cat.components.find((x) => x.id === H.record);
  if (!c) return '';
  const sys = cat.systems.find((s) => s.id === c.system);
  const link = (id) => {
    const o = cat.components.find((x) => x.id === id);
    return o ? `<button class="hub-link" data-cat-record="${esc(id)}"><code>${esc(o.code)}</code>${esc(o.name)}</button>` : '';
  };
  return `
  <aside class="hub-record" aria-label="Equipment record">
    <button class="hub-close" data-cat-record="" aria-label="Close the record">✕</button>
    <p class="hub-eyebrow">${esc(sys?.name || c.system)} · ASSEMBLY</p>
    <h2>${esc(c.name)}</h2>
    <p class="hub-meta"><span class="badge">Illustrative</span><code>${esc(c.code)}</code></p>
    <div class="hub-actions"><button class="hub-btn primary" data-show3d="${esc(c.id)}">Show in 3D</button><button class="hub-btn" data-bench-model="${H.model}" data-bench-id="${esc(c.id)}">Open on the bench</button></div>
    <h3>What it does</h3><p>${esc(c.summary)}</p>
    <h3>How it works</h3><p>${esc(c.engineering)}</p>
    <h3>Where it is</h3><p>${esc(c.location)}</p>
    <h3>Hazard awareness</h3><ul>${c.hazards.map((h) => `<li>${esc(h)}</li>`).join('')}</ul>
    <h3>Connected to</h3><div class="hub-links">${c.connections.map(link).join('') || '<p>No connections recorded.</p>'}</div>
    ${c.aliases?.length ? `<h3>Also called</h3><p>${c.aliases.map(esc).join(' · ')}</p>` : ''}
    <p class="hub-note">Generic training record. Use the rig's approved procedures and equipment documentation before any operation.</p>
  </aside>`;
}

/* ------------------------------------------------------------- behaviour */

function render(keepFocus) {
  const focusSearch = keepFocus && document.activeElement?.classList.contains('hub-search');
  const caret = focusSearch ? document.activeElement.selectionStart : 0;
  const scroll = $('.hub-grid', H.el)?.scrollTop || 0;
  H.el.innerHTML = !explorer ? loadingPage() : H.view === 'catalogue' ? cataloguePage() : homePage();
  if (focusSearch) { const s = $('.hub-search', H.el); s.focus(); s.setSelectionRange(caret, caret); }
  if (keepFocus && $('.hub-grid', H.el)) $('.hub-grid', H.el).scrollTop = scroll;
}

function address() {
  const want = H.view === 'catalogue'
    ? '#catalogue/' + H.model + (H.record ? '/' + H.record : '')
    : H.view === 'home' ? '#home' : '#explorer';
  if (location.hash !== want) history.replaceState(null, '', want);
}

function syncNav() {
  document.querySelectorAll('.nav-tab').forEach((b) => {
    if (b.dataset.hub) b.classList.toggle('active', b.dataset.hub === H.view);
    else if (b.dataset.view === 'explorer') b.classList.toggle('active', !H.view);
    else if (H.view) b.classList.remove('active');
  });
}

function show(view = 'home', opts = {}) {
  if (window.mtrWalk?.active) window.mtrWalk.stop();
  if (window.mtrLive?.active) window.mtrLive.pause();
  H.view = view === 'catalogue' ? 'catalogue' : 'home';
  if (opts.model && MODELS.includes(opts.model)) { if (opts.model !== H.model) H.system = 'all'; H.model = opts.model; }
  if ('record' in opts) H.record = opts.record || null;
  if (explorer && H.record && !data()[H.model].components.some((c) => c.id === H.record)) H.record = null;
  H.el.style.top = $('.topbar').offsetHeight + 'px';
  H.el.hidden = false;
  document.body.classList.add('hub-open');
  render();
  H.el.scrollTop = 0;
  syncNav();
  address();
}

function hide() {
  if (!H.view) return;
  H.view = null;
  H.el.hidden = true;
  document.body.classList.remove('hub-open');
  syncNav();
  address();
  window.dispatchEvent(new Event('resize'));
}

async function openModel(model, then) {
  hide();
  await explorer.setModel(model);
  if (then) setTimeout(then, 350);
}

function onClick(e) {
  const t = e.target.closest('[data-go],[data-open-model],[data-live],[data-walk],[data-cat-model],[data-cat-system],[data-cat-record],[data-show3d],[data-bench-id],[data-missions-model],[data-sheets],[data-nocap]');
  if (!t) return;
  const d = t.dataset;
  if (d.go) show(d.go);
  else if (d.openModel) openModel(d.openModel);
  else if (d.live) openModel(d.live, () => window.mtrLive?.start(d.scn));
  else if (d.walk) openModel(d.walk, () => window.mtrWalk?.start());
  else if (d.catModel) { H.record = null; show('catalogue', { model: d.catModel }); }
  else if (d.catSystem) { H.system = d.catSystem; render(true); }
  else if ('catRecord' in d) { H.record = d.catRecord || null; render(true); address(); if (H.record) $('.hub-record', H.el)?.scrollTo(0, 0); }
  else if (d.show3d) openModel(H.model, () => explorer.selectComponent(d.show3d));
  else if (d.benchId) openModel(d.benchModel, () => { explorer.selectComponent(d.benchId); window.mtrBench?.open(d.benchId); });
  else if (d.missionsModel) openModel(d.missionsModel, () => window.mtrMissions?.open());
  else if (d.sheets) window.mtrSheets?.open(d.sheets);
  else if (d.nocap) window.mtrGame?.open(d.nocap === 'intro' ? 'intro' : 'crew');
}

function fromAddress() {
  const [page, model, record] = location.hash.replace(/^#\/?/, '').split('/');
  if (page === 'catalogue') show('catalogue', { model: model || H.model, record: record || null });
  else if (page === 'explorer') hide();
  else show('home');
}

function mount() {
  H.el = document.createElement('section');
  H.el.id = 'mtr-hub';
  H.el.className = 'hub';
  H.el.hidden = true;
  H.el.setAttribute('aria-label', 'Explorer home and catalogue');
  $('#app').appendChild(H.el);
  H.el.addEventListener('click', onClick);
  H.el.addEventListener('input', (e) => {
    if (!e.target.classList.contains('hub-search')) return;
    H.query = e.target.value;
    render(true);
  });

  const nav = $('.main-nav');
  const explorerTab = $('.nav-tab[data-view="explorer"]', nav);
  // Same markup as the explorer's own tabs: an icon and a label, icon only on phones.
  const tab = (id, label, path) => { const b = document.createElement('button'); b.className = 'nav-tab'; b.dataset.hub = id; b.title = label; b.innerHTML = `<span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg></span>${label}`; b.onclick = () => show(id); return b; };
  nav.insertBefore(tab('home', 'Home', 'm3 10 9-7 9 7 M5 9v12h14V9 M9 21v-8h6v8'), explorerTab);
  explorerTab.after(tab('catalogue', 'Catalogue', 'M4 5h16 M4 12h16 M4 19h16 M8 3v4 M14 10v4 M10 17v4'));
  // The explorer's own tabs (and anything else that changes its view) close the hub.
  nav.addEventListener('click', (e) => { if (e.target.closest('[data-view]')) hide(); }, true);
  $('.brand').addEventListener('click', (e) => { e.preventDefault(); e.stopImmediatePropagation(); show('home'); }, true);

  // While a hub page is open the explorer's keyboard shortcuts stay quiet.
  window.addEventListener('keydown', (e) => {
    if (!H.view) return;
    if (e.key === 'Escape') {
      if (H.view === 'catalogue' && H.record) { H.record = null; render(true); address(); } else hide();
    }
    e.stopPropagation();
  }, true);
  window.addEventListener('hashchange', fromAddress);
  window.addEventListener('resize', () => { if (H.view) H.el.style.top = $('.topbar').offsetHeight + 'px'; });
  fromAddress();
}

mount();
import('./app.js').then((m) => {
  explorer = m.explorer;
  if (H.view) show(H.view, { record: H.record });
}).catch((error) => { console.error(error); hide(); });

window.mtrHub = {
  show, hide,
  open: (model, record) => show('catalogue', { model, record }),
  get state() { return { view: H.view, model: H.model, system: H.system, record: H.record, query: H.query }; },
};
