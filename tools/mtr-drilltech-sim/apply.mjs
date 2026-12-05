/**
 * Add the game world's look and feel to a built copy of the MTR DRILLTECH explorer:
 * sky, sea, light and weather by time of day, worn metal, and a first-person hand tool.
 *
 * Called by tools/build-mtr-drilltech.mjs after the crew game, which it dresses, and
 * runnable on its own against an already-built folder:
 *
 *   node tools/mtr-drilltech-sim/apply.mjs            (defaults to ./mtr-drilltech)
 *
 * Nothing in the upstream app is patched: the layer is one module and one script tag,
 * and it only switches on while the game is open.
 */
import { cp, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));

export async function applySim(target) {
  const file = (name) => path.join(target, name);
  let html = await readFile(file('index.html'), 'utf8');
  if (html.includes('src="sim.js"')) throw new Error('The game world layer is already applied to ' + target);
  const tag = '<script type="module" src="game.js"></script>';
  if (!html.includes(tag)) throw new Error('Apply the crew game before its world layer: ' + target);
  html = html.replace(tag, () => tag + '\r\n  <script type="module" src="sim.js"></script>');
  await writeFile(file('index.html'), html);
  await cp(path.join(HERE, 'sim.js'), file('sim.js'));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const target = path.resolve(process.argv[2] ?? path.join(HERE, '..', '..', 'mtr-drilltech'));
  await applySim(target);
  console.log('Game world layer applied to ' + target);
}
