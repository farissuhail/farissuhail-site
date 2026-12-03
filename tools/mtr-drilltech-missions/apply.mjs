/**
 * Add the walk-mode missions to a built copy of the MTR DRILLTECH explorer.
 *
 * Called by tools/build-mtr-drilltech.mjs after the equipment bench (the
 * missions button sits after it in the toolbar, and missions use the hooks walk
 * mode publishes), and runnable on its own against an already-built folder:
 *
 *   node tools/mtr-drilltech-missions/apply.mjs         (defaults to ./mtr-drilltech)
 *
 * Buttons are added by missions.js at run time, so the only upstream text
 * touched here is the help table.
 */
import { cp, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));

function replaceOnce(source, find, replace, label) {
  if (!source.includes(find)) throw new Error(`Expected pattern missing (missions: ${label}): ${find.slice(0, 80)}`);
  return source.replace(find, () => replace);
}

export async function applyMissions(target) {
  const file = (name) => path.join(target, name);

  let html = await readFile(file('index.html'), 'utf8');
  if (html.includes('src="missions.js"')) throw new Error('Missions are already applied to ' + target);
  html = replaceOnce(
    html,
    '<script type="module" src="bench.js"></script>',
    '<script type="module" src="bench.js"></script>\r\n  <script type="module" src="missions.js"></script>',
    'script tag',
  );
  await writeFile(file('index.html'), html);

  let app = await readFile(file('app.js'), 'utf8');
  app = replaceOnce(
    app,
    "['Equipment bench for the selected assembly','K']",
    "['Equipment bench for the selected assembly','K'],['Missions: drills on foot','M']",
    'help rows',
  );
  await writeFile(file('app.js'), app);

  const css = (await readFile(file('style.css'), 'utf8')) + '\n' + (await readFile(path.join(HERE, 'missions.css'), 'utf8'));
  await writeFile(file('style.css'), css);

  await cp(path.join(HERE, 'missions.js'), file('missions.js'));
  await cp(path.join(HERE, 'missions-data.js'), file('missions-data.js'));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const target = path.resolve(process.argv[2] ?? path.join(HERE, '..', '..', 'mtr-drilltech'));
  await applyMissions(target);
  console.log('Missions applied to ' + target);
}
