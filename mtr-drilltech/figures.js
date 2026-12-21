/**
 * Figures for the course game's briefings and picture questions (intro-data.js).
 *
 * A figure is a short spec, drawn here as markup the card can show:
 *   ['seq', [labels], mark?]          steps in a row, numbered
 *   ['cmp', [left, right], [[a, b]]]  two things side by side
 *   ['stack', [labels], mark?]        things on top of each other, numbered from the top
 *   ['trap', mark?]                   a reservoir in section: seal, reservoir, source
 *   ['curve']                         production rate over a field's life
 *   ['kill', 'reverse' | 'bullhead']  where the kill fluid goes
 *
 * The last three are pictures. Given a still of their 3D model (scenes3d.js,
 * through the second argument of figure) they show that, with the numbers and
 * labels drawn over it; without one they are drawn flat, as before.
 *
 * A mark picks one numbered item out for a question: the figure then shows
 * its numbers but not its names. All of it is drawn for this game: generic
 * teaching pictures, not to scale.
 */
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* The words on the pictures are English; the game can hand over a function that gives them in another language. */
let say = (s) => s;
export function figureWords(fn) { say = typeof fn === 'function' ? fn : (s) => s; }
const W = (s) => esc(say(s));

const seq = (items, mark) => `<ol class="fig fig-seq">${items.map((t, i) => `<li class="${mark === i + 1 ? 'hi' : ''}"><i>${i + 1}</i><span>${esc(t)}</span></li>`).join('')}</ol>`;

const cmp = ([a, b], rows) => `<table class="fig fig-cmp"><thead><tr><th>${esc(a)}</th><th>${esc(b)}</th></tr></thead><tbody>${rows.map(([x, y]) => `<tr><td>${esc(x)}</td><td>${esc(y)}</td></tr>`).join('')}</tbody></table>`;

const stack = (items, mark) => `<ol class="fig fig-stack ${mark ? 'quiz' : ''}">${items.map((t, i) => `<li class="${mark === i + 1 ? 'hi' : ''}"><i>${i + 1}</i><span>${mark === i + 1 ? '?' : esc(t)}</span></li>`).join('')}</ol>`;

const band = (top, bottom, rise, fill, extra = '') => `<path d="M0,${top} Q200,${top - rise} 400,${top} L400,${bottom} Q200,${bottom - rise} 0,${bottom} Z" fill="${fill}" ${extra}/>`;
const dot = (x, y, n, on) => `<g class="${on ? 'hi' : ''}"><circle cx="${x}" cy="${y}" r="${on ? 17 : 13}"/><text x="${x}" y="${y + 5}" text-anchor="middle">${n}</text></g>`;

/* A still of a 3D model, with its numbers and labels over it. Its points come as 0..1 across and down. */
const at = (s, k, w, h) => [Math.round(s.pts[k][0] * w * 10) / 10, Math.round(s.pts[k][1] * h * 10) / 10];
const tx = (s, k, w, h, text, anchor = 'middle', cls = '') => { const [x, y] = at(s, k, w, h); return `<text x="${x}" y="${y}" text-anchor="${anchor}"${cls ? ` class="${cls}"` : ''}>${W(text)}</text>`; };
const stage = (s, alt, w, h, over, key = '') => `<figure class="fig fig-draw fig-3d"><div class="fig-stage"><img src="${s.src}" alt="${W(alt)}"><svg viewBox="0 0 ${w} ${h}" aria-hidden="true">${over}</svg></div>${key}</figure>`;

function trap(mark, s) {
  const names = ['Seal rock: the lid', 'Reservoir rock: gas on top, oil under it, water below', 'Source rock: where oil and gas are generated'];
  const key = mark ? '' : `<ul class="fig-key">${names.map((t, i) => `<li><i>${i + 1}</i>${W(t)}</li>`).join('')}<li><i>&#8853;</i>${W('Trap: the arch that holds them in place')}</li></ul>`;
  if (s) return stage(s, 'A reservoir as a cut block: three numbered layers under an arch', 400, 300, `<g class="fig-dots">${['seal', 'res', 'source'].map((k, i) => dot(...at(s, k, 400, 300), i + 1, mark === i + 1)).join('')}</g>`, key);
  return `<figure class="fig fig-draw"><svg viewBox="0 0 400 300" role="img" aria-label="${W('A reservoir in section: three numbered layers under an arch')}">
    <rect width="400" height="300" fill="#22404a"/>
    ${band(70, 110, 80, '#3b5863')}${band(110, 140, 80, '#59666e')}
    <clipPath id="fig-res"><path d="M0,140 Q200,60 400,140 L400,200 Q200,120 0,200 Z"/></clipPath>
    <g clip-path="url(#fig-res)"><rect width="400" height="300" fill="#6f9fc0"/><rect width="400" height="142" fill="#2e2a22"/><rect width="400" height="118" fill="#e9d48a"/></g>
    ${band(140, 200, 80, 'none', 'stroke="#ffffff55" stroke-width="1"')}
    ${band(200, 235, 80, '#77684f')}${band(235, 330, 80, '#3f3026')}
    <g stroke="#ffd98a" stroke-width="2" fill="none" stroke-linecap="round"><path d="M150,238 v-34 m-5,7 l5,-7 l5,7"/><path d="M250,238 v-34 m-5,7 l5,-7 l5,7"/></g>
    <g class="fig-dots">${dot(200, 86, 1, mark === 1)}${dot(200, 130, 2, mark === 2)}${dot(200, 250, 3, mark === 3)}</g>
  </svg>${key}</figure>`;
}

const curveKey = () => `<ul class="fig-key">${['Primary recovery: the reservoir\'s own energy', 'Secondary: gas or water injection', 'Tertiary: chemicals or steam'].map((t, i) => `<li><i>${i + 1}</i>${W(t)}</li>`).join('')}</ul>`;
function curve(s) {
  if (s) {
    const t = (k, text, anchor, cls) => tx(s, k, 400, 272, text, anchor, cls);
    return stage(s, 'Production rate over time as a block: a quick rise, a flat plateau, then a long decline', 400, 272,
      `<g class="fig-text">${t('ramp', 'Ramp-up')}${t('plateau', 'Plateau')}${t('decline', 'Decline')}${t('injection', 'with injection', 'middle', 'warm')}${t('time', 'Time', 'end', 'dim')}${t('rate', 'Rate', 'middle', 'dim')}</g>`, curveKey());
  }
  return `<figure class="fig fig-draw"><svg viewBox="0 0 400 260" role="img" aria-label="${W('Production rate over time: a quick rise, a flat plateau, then a long decline')}">
    <g stroke="#ffffff66" stroke-width="1.5" fill="none"><path d="M44,20 V220 H384"/></g>
    <path d="M44,220 L92,70 H190 C240,74 290,150 380,206" fill="none" stroke="#2ad3ab" stroke-width="4" stroke-linejoin="round"/>
    <path d="M226,96 C262,96 300,128 378,176" fill="none" stroke="#f4a03a" stroke-width="2.5" stroke-dasharray="6 6"/>
    <g class="fig-text"><text x="50" y="244">${W('Ramp-up')}</text><text x="118" y="58">${W('Plateau')}</text><text x="286" y="212">${W('Decline')}</text><text x="262" y="98" class="warm">${W('with injection')}</text><text x="372" y="244" text-anchor="end" class="dim">${W('Time')}</text><text x="12" y="30" class="dim">${W('Rate')}</text></g>
  </svg>${curveKey()}</figure>`;
}

function kill(how, s) {
  if (s) {
    const t = (k, text, anchor, cls) => tx(s, k, 400, 300, text, anchor, cls);
    const flow = how === 'reverse'
      ? t('in', 'KILL FLUID IN', 'end', 'warm') + t('out', 'RETURNS OUT', 'start', 'cool') + t('sleeve', 'sleeve open', 'start', 'dim')
      : t('in', 'KILL FLUID IN', 'middle', 'warm') + t('into', 'into the formation', 'end', 'dim') + t('none', 'no returns', 'middle', 'dim');
    return stage(s, 'A well cut down the middle, with arrows showing where the kill fluid goes', 400, 300, `<g class="fig-text">${flow}${t('packer', 'packer', 'end', 'dim')}${t('perfs', 'perforations', 'end', 'dim')}</g>`);
  }
  const down = (x, y1, y2, c) => `<path d="M${x},${y1} V${y2} m-6,-9 l6,9 l6,-9" stroke="${c}"/>`;
  const up = (x, y1, y2, c) => `<path d="M${x},${y1} V${y2} m-6,9 l6,-9 l6,9" stroke="${c}"/>`;
  const reverse = how === 'reverse';
  const flow = reverse
    ? `${down(132, 40, 196, '#f4a03a')}${down(268, 40, 196, '#f4a03a')}<path d="M132,196 H176 M268,196 H224" stroke="#f4a03a"/>${up(200, 190, 34, '#2ad3ab')}`
    : `${down(200, 30, 262, '#f4a03a')}<path d="M200,262 H150 m9,-6 l-9,6 l9,6 M200,262 H250 m-9,-6 l9,6 l-9,6" stroke="#f4a03a"/>`;
  const labels = reverse
    ? `<text x="168" y="24" text-anchor="end" class="warm">${W('KILL FLUID IN')}</text><text x="232" y="24" text-anchor="start" class="cool">${W('RETURNS OUT')}</text><text x="306" y="200" class="dim">${W('sleeve open')}</text>`
    : `<text x="200" y="20" text-anchor="middle" class="warm">${W('KILL FLUID IN')}</text><text x="312" y="266" class="dim">${W('into the formation')}</text><text x="96" y="120" text-anchor="middle" class="dim">${W('no returns')}</text>`;
  return `<figure class="fig fig-draw"><svg viewBox="0 0 400 300" role="img" aria-label="${W('A well in section with arrows showing where the kill fluid goes')}">
    <rect width="400" height="300" fill="#22404a"/><rect x="0" y="244" width="400" height="56" fill="#77684f"/>
    <rect x="110" y="34" width="180" height="250" fill="#0d2c35" stroke="#b9c9cc" stroke-width="3"/>
    <rect x="176" y="34" width="48" height="216" fill="#143e49" stroke="#e9f3f2" stroke-width="3"/>
    ${reverse ? '<rect x="172" y="188" width="8" height="16" fill="#22404a"/><rect x="220" y="188" width="8" height="16" fill="#22404a"/>' : ''}
    <rect x="113" y="214" width="62" height="14" fill="#59666e"/><rect x="225" y="214" width="62" height="14" fill="#59666e"/>
    <g stroke="#ffd98a" stroke-width="3"><path d="M104,262 h12 M104,272 h12 M284,262 h12 M284,272 h12"/></g>
    <g fill="none" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">${flow}</g>
    <g class="fig-text">${labels}<text x="94" y="226" text-anchor="end" class="dim">${W('packer')}</text><text x="94" y="270" text-anchor="end" class="dim">${W('perforations')}</text></g>
  </svg></figure>`;
}

/** The markup for a figure spec, or nothing. */
export function figure(spec, still) {
  if (!Array.isArray(spec)) return '';
  const [type, a, b] = spec;
  const s = (name) => (typeof still === 'function' ? still(name) : null);
  if (type === 'seq') return seq(a, b);
  if (type === 'cmp') return cmp(a, b);
  if (type === 'stack') return stack(a, b);
  if (type === 'trap') return trap(a, s('trap'));
  if (type === 'curve') return curve(s('curve'));
  if (type === 'kill') return kill(a, s('kill-' + a));
  return '';
}
