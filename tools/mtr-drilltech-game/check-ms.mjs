/**
 * Check that the course's Bahasa Melayu files are in step with the English ones.
 *
 *   node tools/mtr-drilltech-game/check-ms.mjs
 *
 * Run by apply.mjs on every build, so a build stops when:
 *   - intro-data.ms.js no longer has the shape of intro-data.js (a step added to one and
 *     not the other, an answer or a station that differs, options or points that do not
 *     line up one for one);
 *   - game.js or figures.js asks for interface text that ui.ms.js does not have, or a
 *     translation dropped a {} value or a piece of markup.
 * Text left in English is listed as a note, not an error: some of it is meant to be
 * (formulas, names, terms the crews use in English).
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const load = (name) => import(pathToFileURL(path.join(HERE, name)).href);

/** Keys whose values are not text for the player: they must be the same in both files. */
const SAME = new Set(['id', 'k', 'at', 'kind', 'squad', 'unit', 'model', 'coverall', 'hat', 'vest', 'rig', 'answer', 'tol', 'par', 'count']);

function compare(en, ms, where, out, key = '') {
  if (Array.isArray(en) || Array.isArray(ms)) {
    if (!Array.isArray(en) || !Array.isArray(ms) || en.length !== ms.length) { out.bad.push(`${where}: ${Array.isArray(en) ? en.length : typeof en} items in English, ${Array.isArray(ms) ? ms.length : typeof ms} in Malay`); return; }
    en.forEach((v, i) => {
      // A figure is [type, ...]: its type, and which way a well kill goes, are not text.
      const fixed = key === 'fig' && (i === 0 || (en[0] === 'kill' && i === 1) || typeof v === 'number');
      compare(v, ms[i], `${where}[${i}]`, out, fixed ? 'id' : key === 'fig' ? 'figtext' : key);
    });
    return;
  }
  if (en && typeof en === 'object') {
    if (!ms || typeof ms !== 'object') { out.bad.push(`${where}: missing in Malay`); return; }
    const a = Object.keys(en).filter((k) => en[k] !== undefined).sort(), b = Object.keys(ms).filter((k) => ms[k] !== undefined).sort();
    if (a.join() !== b.join()) out.bad.push(`${where}: fields differ (${a.join()} | ${b.join()})`);
    for (const k of a) if (k in ms) compare(en[k], ms[k], `${where}.${k}`, out, k);
    return;
  }
  if (typeof en !== typeof ms) { out.bad.push(`${where}: ${typeof en} in English, ${typeof ms} in Malay`); return; }
  if (typeof en !== 'string' || SAME.has(key)) { if (en !== ms) out.bad.push(`${where}: ${JSON.stringify(en)} in English, ${JSON.stringify(ms)} in Malay`); return; }
  out.texts += 1;
  if (!ms.trim()) out.bad.push(`${where}: empty in Malay`);
  else if (en === ms && en.length > 25 && /[a-z]{4,} [a-z]{3,}/.test(en)) out.same.push(`${where}: ${en}`);
}

/** Every interface key game.js and figures.js ask for. */
async function uiKeys() {
  const game = await readFile(path.join(HERE, 'game.js'), 'utf8'), figs = await readFile(path.join(HERE, 'figures.js'), 'utf8');
  const sim = await readFile(path.join(HERE, '..', 'mtr-drilltech-sim', 'sim.js'), 'utf8');
  const keys = new Set();
  let i = 0;
  while ((i = game.indexOf('tr`', i)) >= 0) {
    if (/[A-Za-z0-9_$]/.test(game[i - 1] || '')) { i += 3; continue; }
    let j = i + 3, key = '';
    for (;;) {
      const c = game[j];
      if (c === '`') break;
      if (c === '$' && game[j + 1] === '{') {
        let depth = 1; j += 2;
        while (depth) { const d = game[j++]; if (d === '{') depth++; else if (d === '}') depth--; else if (d === "'" || d === '"') { while (game[j] !== d) j += game[j] === '\\' ? 2 : 1; j++; } }
        key += '{}';
        continue;
      }
      if (c === '\\') { key += game[j + 1]; j += 2; continue; }
      key += c; j++;
    }
    keys.add(key); i = j + 1;
  }
  // Words reached through a variable: the HUD's fixed words, the kinds of step, what was done, the systems, the weather.
  for (const m of game.matchAll(/data-w="([^"]+)"/g)) keys.add(m[1]);
  for (const name of ['KIND', 'DID', 'SYSTEMS']) for (const m of game.match(new RegExp('const ' + name + ' = \\{([^}]*)\\}'))[1].matchAll(/'([^']+)'/g)) keys.add(m[1]);
  keys.add('DONE');
  for (const m of sim.matchAll(/label: '([^']+)'/g)) keys.add(m[1]);
  // The words on the lesson pictures.
  for (const m of figs.matchAll(/W\(\\?'((?:[^'\\]|\\.)*?)\\?'\)/g)) keys.add(m[1].replace(/\\'/g, "'").replace(/\\$/, ''));
  for (const m of figs.matchAll(/t\('[a-z]+', '([^']+)'/g)) keys.add(m[1]);
  for (const m of figs.matchAll(/stage\(s, '([^']+)'/g)) keys.add(m[1]);
  for (const line of figs.split('\n')) {
    if (line.includes('const names = [') || line.includes('const curveKey')) for (const m of line.matchAll(/'((?:[^'\\]|\\.)+)'/g)) if (m[1].length > 8 && !m[1].includes('<')) keys.add(m[1].replace(/\\'/g, "'"));
  }
  return keys;
}

export async function checkMalay() {
  const out = { bad: [], same: [], texts: 0 };
  const [{ COURSE: en }, { COURSE: ms }, { UI, EQUIP, CREW_LINES }, data] = await Promise.all([load('intro-data.js'), load('intro-data.ms.js'), load('ui.ms.js'), load('game-data.js')]);
  compare(en, ms, 'COURSE', out);

  const keys = await uiKeys();
  const holes = (s) => (s.match(/\{\d*\}/g) || []).length, tags = (s) => (s.match(/<[^>]+>/g) || []).sort().join('');
  for (const k of keys) {
    if (!(k in UI)) out.bad.push(`ui.ms.js: no entry for ${JSON.stringify(k)}`);
    else if (holes(k) !== holes(UI[k])) out.bad.push(`ui.ms.js: the {} values differ for ${JSON.stringify(k)}`);
    else if (tags(k) !== tags(UI[k])) out.bad.push(`ui.ms.js: the markup differs for ${JSON.stringify(k)}`);
  }
  const unused = Object.keys(UI).filter((k) => !keys.has(k));

  // The game's own kit, the crew on deck and the loose items each have their Malay.
  for (const k of data.KIT) if (!EQUIP[k.id]?.summary || EQUIP[k.id].hazards?.length !== k.hazards.length) out.bad.push(`ui.ms.js: EQUIP.${k.id} is missing or its hazards do not line up`);
  for (const l of data.LOOSE) if (!EQUIP[l.id]?.name || !EQUIP[l.id].summary || (l.fix && !EQUIP[l.id].engineering)) out.bad.push(`ui.ms.js: EQUIP.${l.id} is missing a name, a risk or a control`);
  for (const c of data.CREW) if (CREW_LINES[c.role]?.length !== c.lines.length) out.bad.push(`ui.ms.js: CREW_LINES.${c.role} does not line up with the crew's lines`);

  return { ...out, keys: keys.size, unused };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const r = await checkMalay();
  for (const s of r.same) console.log('same in both:', s.slice(0, 200));
  for (const k of r.unused) console.log('not asked for:', JSON.stringify(k));
  for (const b of r.bad) console.error('PROBLEM', b.slice(0, 300));
  console.log(`${r.texts} course texts compared, ${r.keys} interface keys, ${r.same.length} left in English, ${r.bad.length} problems`);
  process.exit(r.bad.length ? 1 : 0);
}
