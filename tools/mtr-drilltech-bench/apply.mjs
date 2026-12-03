/**
 * Add the equipment bench to a built copy of the MTR DRILLTECH explorer.
 *
 * Called by tools/build-mtr-drilltech.mjs after the live operations layer (the
 * bench puts its toolbar button next to Live ops and uses the scene hooks walk
 * mode publishes), and runnable on its own against an already-built folder:
 *
 *   node tools/mtr-drilltech-bench/apply.mjs            (defaults to ./mtr-drilltech)
 *
 * The toolbar button is added by bench.js at run time, so the only upstream
 * text touched here is the help table.
 */
import { cp, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));

function replaceOnce(source, find, replace, label) {
  if (!source.includes(find)) throw new Error(`Expected pattern missing (bench: ${label}): ${find.slice(0, 80)}`);
  return source.replace(find, () => replace);
}

export async function applyBench(target) {
  const file = (name) => path.join(target, name);

  let html = await readFile(file('index.html'), 'utf8');
  if (html.includes('src="bench.js"')) throw new Error('The equipment bench is already applied to ' + target);
  html = replaceOnce(
    html,
    '<script type="module" src="live.js"></script>',
    '<script type="module" src="live.js"></script>\r\n  <script type="module" src="bench.js"></script>',
    'script tag',
  );
  await writeFile(file('index.html'), html);

  let app = await readFile(file('app.js'), 'utf8');
  app = replaceOnce(
    app,
    "['Live operations replay','L']",
    "['Live operations replay','L'],['Equipment bench for the selected assembly','K']",
    'help rows',
  );
  await writeFile(file('app.js'), app);

  const css = (await readFile(file('style.css'), 'utf8')) + '\n' + (await readFile(path.join(HERE, 'bench.css'), 'utf8'));
  await writeFile(file('style.css'), css);

  await cp(path.join(HERE, 'bench.js'), file('bench.js'));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const target = path.resolve(process.argv[2] ?? path.join(HERE, '..', '..', 'mtr-drilltech'));
  await applyBench(target);
  console.log('Equipment bench applied to ' + target);
}
