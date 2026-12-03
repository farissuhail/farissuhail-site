/**
 * Add the Live operations replay to a built copy of the MTR DRILLTECH explorer.
 *
 * Called by tools/build-mtr-drilltech.mjs after walk mode has been applied (the
 * replay uses the `walkKit` that walk mode makes the scene publish), and
 * runnable on its own against an already-built folder:
 *
 *   node tools/mtr-drilltech-live/apply.mjs            (defaults to ./mtr-drilltech)
 *
 * It copies live.js and live-scenarios.js, appends live.css to style.css and
 * adds the script tag. The toolbar button is added by live.js at run time, so
 * no upstream markup is rewritten here.
 */
import { cp, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));

function replaceOnce(source, find, replace, label) {
  if (!source.includes(find)) throw new Error(`Expected pattern missing (live: ${label}): ${find.slice(0, 80)}`);
  return source.replace(find, () => replace);
}

export async function applyLiveOps(target) {
  const file = (name) => path.join(target, name);

  let html = await readFile(file('index.html'), 'utf8');
  if (html.includes('src="live.js"')) throw new Error('Live operations are already applied to ' + target);
  html = replaceOnce(
    html,
    '<script type="module" src="walk.js"></script>',
    '<script type="module" src="walk.js"></script>\r\n  <script type="module" src="live.js"></script>',
    'script tag',
  );
  await writeFile(file('index.html'), html);

  let app = await readFile(file('app.js'), 'utf8');
  app = replaceOnce(
    app,
    "['Chase or first-person view','V']",
    "['Chase or first-person view','V'],['Live operations replay','L'],['Play or pause the replay','Space']",
    'help rows',
  );
  await writeFile(file('app.js'), app);

  const css = (await readFile(file('style.css'), 'utf8')) + '\n' + (await readFile(path.join(HERE, 'live.css'), 'utf8'));
  await writeFile(file('style.css'), css);

  await cp(path.join(HERE, 'live.js'), file('live.js'));
  await cp(path.join(HERE, 'live-scenarios.js'), file('live-scenarios.js'));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const target = path.resolve(process.argv[2] ?? path.join(HERE, '..', '..', 'mtr-drilltech'));
  await applyLiveOps(target);
  console.log('Live operations applied to ' + target);
}
