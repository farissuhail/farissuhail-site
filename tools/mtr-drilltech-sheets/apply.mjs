/**
 * Add the plug-and-abandonment job sheets to a built copy of the MTR DRILLTECH
 * explorer.
 *
 * Called by tools/build-mtr-drilltech.mjs after the explorer home (the Home
 * page carries the button that opens the sheets, and sheets.js has to load
 * before hub.js so that Escape closes the sheets and not the page under them),
 * and runnable on its own against an already-built folder:
 *
 *   node tools/mtr-drilltech-sheets/apply.mjs            (defaults to ./mtr-drilltech)
 *
 * Nothing in the upstream app is patched: the layer is two modules, their
 * styles and one script tag.
 */
import { cp, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));

function replaceOnce(source, find, replace, label) {
  if (!source.includes(find)) throw new Error(`Expected pattern missing (sheets: ${label}): ${find.slice(0, 80)}`);
  return source.replace(find, () => replace);
}

export async function applySheets(target) {
  const file = (name) => path.join(target, name);

  let html = await readFile(file('index.html'), 'utf8');
  if (html.includes('src="sheets.js"')) throw new Error('The job sheets are already applied to ' + target);
  if (!html.includes('src="hub.js"')) throw new Error('Apply the explorer home before the job sheets: ' + target);
  html = replaceOnce(
    html,
    '<script type="module" src="live.js"></script>',
    '<script type="module" src="live.js"></script>\r\n  <script type="module" src="sheets.js"></script>',
    'script tag',
  );
  await writeFile(file('index.html'), html);

  const css = (await readFile(file('style.css'), 'utf8')) + '\n' + (await readFile(path.join(HERE, 'sheets.css'), 'utf8'));
  await writeFile(file('style.css'), css);

  await cp(path.join(HERE, 'sheets.js'), file('sheets.js'));
  await cp(path.join(HERE, 'sheets-draw.js'), file('sheets-draw.js'));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const target = path.resolve(process.argv[2] ?? path.join(HERE, '..', '..', 'mtr-drilltech'));
  await applySheets(target);
  console.log('Job sheets applied to ' + target);
}
