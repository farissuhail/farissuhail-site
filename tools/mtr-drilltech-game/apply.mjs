/**
 * Add HWU x GAMING, the crew game, to a built copy of the MTR DRILLTECH explorer.
 *
 * Called by tools/build-mtr-drilltech.mjs after the job sheets (the Home page
 * carries the card that opens the game, and the game runs on the hooks walk
 * mode publishes), and runnable on its own against an already-built folder:
 *
 *   node tools/mtr-drilltech-game/apply.mjs            (defaults to ./mtr-drilltech)
 *
 * Nothing in the upstream app is patched: the layer is three modules, their
 * styles and one script tag.
 */
import { cp, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { checkMalay } from './check-ms.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));

function replaceOnce(source, find, replace, label) {
  if (!source.includes(find)) throw new Error(`Expected pattern missing (game: ${label}): ${find.slice(0, 80)}`);
  return source.replace(find, () => replace);
}

export async function applyGame(target) {
  const file = (name) => path.join(target, name);

  let html = await readFile(file('index.html'), 'utf8');
  if (html.includes('src="game.js"')) throw new Error('The crew game is already applied to ' + target);
  if (!html.includes('src="walk.js"')) throw new Error('Apply walk mode before the crew game: ' + target);
  if (!html.includes('src="hub.js"')) throw new Error('Apply the explorer home before the crew game: ' + target);
  html = replaceOnce(
    html,
    '<script type="module" src="live.js"></script>',
    '<script type="module" src="live.js"></script>\r\n  <script type="module" src="game.js"></script>',
    'script tag',
  );
  await writeFile(file('index.html'), html);

  const css = (await readFile(file('style.css'), 'utf8')) + '\n' + (await readFile(path.join(HERE, 'game.css'), 'utf8'));
  await writeFile(file('style.css'), css);

  await cp(path.join(HERE, 'game.js'), file('game.js'));
  await cp(path.join(HERE, 'game-data.js'), file('game-data.js'));
  // The second game on the same engine: Intro to Oil & Gas (its content, and the figures its cards draw).
  await cp(path.join(HERE, 'intro-data.js'), file('intro-data.js'));
  await cp(path.join(HERE, 'figures.js'), file('figures.js'));
  await cp(path.join(HERE, 'scenes3d.js'), file('scenes3d.js'));
  // The course in Bahasa Melayu: its content and the interface text, fetched only when that language is picked.
  const malay = await checkMalay();
  if (malay.bad.length) throw new Error('The Bahasa Melayu files are out of step with the English ones (node tools/mtr-drilltech-game/check-ms.mjs):\n  ' + malay.bad.slice(0, 12).join('\n  '));
  await cp(path.join(HERE, 'intro-data.ms.js'), file('intro-data.ms.js'));
  await cp(path.join(HERE, 'ui.ms.js'), file('ui.ms.js'));
  await cp(path.join(HERE, 'part-view.js'), file('part-view.js'));   // the 3D view on the card that follows a tag
  // What the game adds to the unit while it is open (more kit, crew, loose items), and its soundtrack.
  await cp(path.join(HERE, 'world.js'), file('world.js'));
  await cp(path.join(HERE, 'music.js'), file('music.js'));
  // Key art for the player sign-in and pass pages, made from the game's own models:
  // the unit as a line drawing (gaming-bg.jpg). The three crew cut-outs (gaming-crew.webp) are no longer shown.
  // Both pages show the game's poster (gaming-poster.webp, made in the poster folder by web-poster.mjs).
  for (const art of ['gaming-bg.jpg', 'gaming-poster.webp']) await cp(path.join(HERE, art), file('assets/' + art));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const target = path.resolve(process.argv[2] ?? path.join(HERE, '..', '..', 'mtr-drilltech'));
  await applyGame(target);
  console.log('Crew game applied to ' + target);
}
