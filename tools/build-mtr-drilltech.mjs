/**
 * Build the public copy of the MTR DRILLTECH explorer for farissuhail.com.
 *
 * The canonical application lives outside this repository and is never edited:
 *   C:/Users/Surface Laptop 5/Documents/ChatGPT/Project ABC/mtr-drilltech-app/dist
 *
 * This script copies that dist/ into ./mtr-drilltech/ and applies exactly two
 * categories of change, both of which are required for a public deploy:
 *
 * 1. Sub-directory paths. The original app is served from a domain root and uses
 *    root-relative URLs (/style.css, /data/equipment.json). On this site it lives
 *    at /mtr-drilltech/, so those are rewritten to document-relative URLs.
 *
 * 2. Planning data withheld. The June 2026 LTDS records are derived from a source
 *    marked CONFIDENTIAL / Internal. They are not published: the two LTDS JSON
 *    files are omitted, their fetches are replaced with empty catalogues, and the
 *    Malaysia Fleet entry points are hidden. The DOM nodes stay in place so no
 *    script in the app dereferences a missing element.
 *
 * Nothing else is touched: same three models, same geometry, styles, controls,
 * inspector tabs and copy.
 *
 * Usage:  node tools/build-mtr-drilltech.mjs
 */
import { cp, mkdir, mkdtemp, readFile, rm, writeFile, readdir, stat } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyWalkMode } from './mtr-drilltech-walk/apply.mjs';
import { applyLiveOps } from './mtr-drilltech-live/apply.mjs';
import { applyBench } from './mtr-drilltech-bench/apply.mjs';
import { applyMissions } from './mtr-drilltech-missions/apply.mjs';
import { applyHub } from './mtr-drilltech-hub/apply.mjs';
import { applySheets } from './mtr-drilltech-sheets/apply.mjs';
import { applyGame } from './mtr-drilltech-game/apply.mjs';
import { applySim } from './mtr-drilltech-sim/apply.mjs';
import { applyAccessGate } from './mtr-drilltech-access/apply.mjs';

const SITE = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const SOURCE = path.resolve(
  'C:/Users/Surface Laptop 5/Documents/ChatGPT/Project ABC/mtr-drilltech-app/dist',
);
const TARGET = path.join(SITE, 'mtr-drilltech');

/** LTDS-derived files that must not be published. */
const WITHHELD = ['data/ltds.json', 'data/hwu-ltds.json'];

function replaceOnce(source, find, replace, label) {
  if (!source.includes(find)) throw new Error(`Expected pattern missing (${label}): ${find.slice(0, 80)}`);
  return source.replace(find, replace);
}

async function walk(dir, base = dir) {
  const out = [];
  for (const entry of await readdir(dir)) {
    const full = path.join(dir, entry);
    if ((await stat(full)).isDirectory()) out.push(...(await walk(full, base)));
    else out.push(path.relative(base, full).split(path.sep).join('/'));
  }
  return out;
}

// Hand-authored parts of the published folder that do not come from the
// upstream app. They are set aside before the folder is regenerated and put
// back afterwards: level2/ is the HWU Level 2 operations simulator.
const SITE_ONLY = ['level2'];
const keep = await mkdtemp(path.join(os.tmpdir(), 'mtr-drilltech-keep-'));
for (const rel of SITE_ONLY) {
  await cp(path.join(TARGET, rel), path.join(keep, rel), { recursive: true }).catch((error) => {
    if (error.code !== 'ENOENT') throw error;
  });
}

await rm(TARGET, { recursive: true, force: true });
await mkdir(TARGET, { recursive: true });
await cp(SOURCE, TARGET, { recursive: true });

for (const rel of SITE_ONLY) {
  await cp(path.join(keep, rel), path.join(TARGET, rel), { recursive: true }).catch((error) => {
    if (error.code !== 'ENOENT') throw error;
  });
}
await rm(keep, { recursive: true, force: true });

for (const rel of WITHHELD) {
  await rm(path.join(TARGET, rel), { force: true });
}

/* ---------------------------------------------------------------- */
/* index.html                                                        */
/* ---------------------------------------------------------------- */

let html = await readFile(path.join(TARGET, 'index.html'), 'utf8');

for (const [from, to] of [
  ['href="/style.css"', 'href="style.css"'],
  ['src="/app.js"', 'src="app.js"'],
  ['src="/webmcp.js"', 'src="webmcp.js"'],
  ['src="/assets/mtr-logo-white.png"', 'src="assets/mtr-logo-white.png"'],
]) {
  html = replaceOnce(html, from, to, 'index path');
}

// Hide the Malaysia Fleet entry points rather than deleting the nodes.
html = replaceOnce(
  html,
  '<button class="nav-tab" data-view="fleet">',
  '<button class="nav-tab" data-view="fleet" hidden>',
  'fleet tab',
);
html = replaceOnce(
  html,
  '<button id="show-fleet" class="rig-selector">',
  '<button id="show-fleet" class="rig-selector" hidden>',
  'rig selector',
);

// The published edition shows no planning records, so say so in the metadata.
html = replaceOnce(
  html,
  'content="MTR DRILLTECH interactive jack-up, land rig and hydraulic workover unit explorer with June 2026 LTDS planning records."',
  'content="MTR DRILLTECH interactive jack-up, land rig and hydraulic workover unit explorer. Public edition: illustrative 3D models only, without planning records."',
  'meta description',
);
html = replaceOnce(html, 'JUNE 2026 <b>LTDS</b>', 'PUBLIC <b>EDITION</b>', 'source edition badge');

// A way back to the site section that hosts this.
html = replaceOnce(
  html,
  '<div class="header-right">',
  '<div class="header-right"><a class="icon-btn" href="/mtr-drilltech.html" title="Back to the MTR DRILLTECH section on farissuhail.com" aria-label="Back to the MTR DRILLTECH section">&#8592;</a>',
  'back link',
);

// Top-bar link to the HWU Level 2 simulator (mtr-drilltech/level2/).
html = replaceOnce(
  html,
  '<span class="count">11</span></button></nav>',
  '<span class="count">11</span></button><a class="nav-tab" href="level2/" title="HWU Level 2 operations simulator">HWU Level 2 Simulator</a></nav>',
  'level 2 link',
);

await writeFile(path.join(TARGET, 'index.html'), html);

/* ---------------------------------------------------------------- */
/* app.js                                                            */
/* ---------------------------------------------------------------- */

let app = await readFile(path.join(TARGET, 'app.js'), 'utf8');

app = replaceOnce(
  app,
  "readData('/data/equipment.json'),readData('/data/ltds.json'),readData('/data/hwu-equipment.json'),readData('/data/hwu-ltds.json')",
  "readData('data/equipment.json'),Promise.resolve(EMPTY_CATALOG),readData('data/hwu-equipment.json'),Promise.resolve(EMPTY_CATALOG)",
  'data reads',
);

app = replaceOnce(
  app,
  "$('.main-nav .count').textContent=[...catalog.rigs,...hwuCatalog.rigs].filter(isUnitRecord).length;",
  "$('.main-nav .count').textContent=[...catalog.rigs,...hwuCatalog.rigs].filter(isUnitRecord).length;$('#rig-selector-label').textContent='Illustrative models only';",
  'count line',
);

// Declared once, ahead of the boot block that consumes it.
app = replaceOnce(
  app,
  'try{\r\n  const readData=',
  "const EMPTY_CATALOG={rigs:[],datasetName:'Withheld from the public edition',sourceSnapshotMonth:null,coverage:null,caveats:[],rigNamesRemoved:true};\r\ntry{\r\n  const readData=",
  'empty catalog',
);

// The Evidence tab names the source attachment. The public edition carries none
// of its contents, so it does not need to carry its internal filename either.
app = replaceOnce(
  app,
  '<b>Rig Planning LTDS_File June 2026_0168.pdf</b>',
  '<b>June 2026 LTDS planning attachment &middot; withheld from this edition</b>',
  'source filename',
);

// Educational hover card: hovering a part shows its name plus the engineering
// and safety notes already held in the equipment data (the upstream app shows
// the name only). Re-rendered only when the hovered part changes, and kept
// inside the viewport.
app = replaceOnce(
  app,
  "label.textContent=hover.name;label.hidden=false;label.style.left=Math.min(hover.x+14,$('#viewport').clientWidth-180)+'px';label.style.top=Math.max(10,hover.y-36)+'px';",
  `const hc=byId.get(hover.id),hk=mode+':'+hover.id;if(label.dataset.key!==hk){label.dataset.key=hk;label.classList.add('rich');label.innerHTML='<div class="hl-top"><b>'+esc(hover.name)+'</b>'+(hc?'<code>'+esc(hc.code)+'</code>':'')+'</div>'+(hc?'<span class="hl-head">Engineering</span><p>'+esc(hc.engineering)+'</p><span class="hl-head hl-safety">Safety</span><ul>'+hc.hazards.map(h=>'<li>'+esc(h)+'</li>').join('')+'</ul><small>Educational awareness only \\u00b7 illustrative model</small>':'');}label.hidden=false;const vp=$('#viewport'),lw=label.offsetWidth,lh=label.offsetHeight;let lx=hover.x+16;if(lx+lw>vp.clientWidth-8)lx=hover.x-16-lw;let ly=hover.y+16;if(ly+lh>vp.clientHeight-8)ly=hover.y-16-lh;label.style.left=Math.max(8,lx)+'px';label.style.top=Math.max(8,ly)+'px';`,
  'hover card',
);

await writeFile(path.join(TARGET, 'app.js'), app);

let css = await readFile(path.join(TARGET, 'style.css'), 'utf8');
css += `
/* Educational hover card (added by tools/build-mtr-drilltech.mjs) */
.hover-label.rich{width:300px;max-width:calc(100% - 16px);padding:12px 14px;border-radius:9px;line-height:1.45;box-shadow:0 10px 34px #061b2166}
.hover-label.rich .hl-top{display:flex;align-items:baseline;justify-content:space-between;gap:10px;margin-bottom:2px}
.hover-label.rich .hl-top b{font-size:13.5px;font-weight:650;color:#eafff7}
.hover-label.rich .hl-top code{font-size:10px;color:#8aa5ad;white-space:nowrap}
.hover-label.rich .hl-head{display:block;margin-top:9px;font-size:9.5px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:#75cfb3}
.hover-label.rich .hl-head.hl-safety{color:#f4a03a}
.hover-label.rich p{margin:3px 0 0;font-size:11.5px;color:#cfe6e0}
.hover-label.rich ul{margin:3px 0 0;padding-left:16px;font-size:11.5px;color:#f1dcc0}
.hover-label.rich small{display:block;margin-top:9px;padding-top:7px;border-top:1px solid #ffffff14;font-size:9.5px;color:#8aa5ad}
`;
await writeFile(path.join(TARGET, 'style.css'), css);

/* ---------------------------------------------------------------- */
/* Walk mode                                                         */
/* ---------------------------------------------------------------- */

// A crew member you can walk around the rig. The feature and the patches it
// needs live in tools/mtr-drilltech-walk/ so they can also be applied on their own.
await applyWalkMode(TARGET);

// Live operations replay (illustrative jack-up drilling and HWU workover
// scenarios with decision moments). Lives in tools/mtr-drilltech-live/ and
// needs the scene hooks that walk mode adds, so it goes after it.
await applyLiveOps(TARGET);

// Equipment bench (tools/mtr-drilltech-bench/): the selected assembly alone on
// a stage, with explode, build-up and section controls.
await applyBench(TARGET);

// Walk-mode missions (tools/mtr-drilltech-missions/): drills on foot with a
// beacon, a clock and questions at the stations. Familiarisation content.
await applyMissions(TARGET);

// Explorer home and component catalogue (tools/mtr-drilltech-hub/). The home
// page starts every other mode, so it goes last.
await applyHub(TARGET);

// Plug-and-abandonment job sheets (tools/mtr-drilltech-sheets/): animated
// drawings of the example job, opened from the home page. Goes after the home
// page, whose card opens them.
await applySheets(TARGET);
// HWU x GAMING, the crew game on the HWU: runs on walk mode, opened from the Home page.
await applyGame(TARGET);
// The game world: sky, sea, weather, worn metal and a first-person hand tool, only while the game is open.
await applySim(TARGET);

/* ---------------------------------------------------------------- */
/* Account gate                                                     */
/* ---------------------------------------------------------------- */

// Sign-in page in front of the explorer (and level2/, which carries the same
// two script tags by hand). Accounts: node tools/mtr-access.mjs.
const accountCount = await applyAccessGate(TARGET);
console.log(`Access gate: ${accountCount} account(s)`);

/* ---------------------------------------------------------------- */
/* Report                                                            */
/* ---------------------------------------------------------------- */

const files = await walk(TARGET);
const leftoverAbsolute = [];
for (const rel of files) {
  if (!/\.(html|js|css)$/.test(rel)) continue;
  const text = await readFile(path.join(TARGET, rel), 'utf8');
  for (const match of text.match(/["'(](\/(?:data|assets|vendor|app|scene|style|webmcp)[A-Za-z0-9._/-]*)/g) ?? []) {
    leftoverAbsolute.push(`${rel}: ${match.slice(1)}`);
  }
}

console.log(
  JSON.stringify(
    {
      target: path.relative(SITE, TARGET),
      files: files.length,
      withheld: WITHHELD,
      ltdsFilesPresent: files.filter((f) => /ltds/i.test(f)),
      leftoverAbsolutePaths: leftoverAbsolute,
    },
    null,
    2,
  ),
);
