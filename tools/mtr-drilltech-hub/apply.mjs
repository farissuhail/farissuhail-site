/**
 * Add the explorer home and the component catalogue to a built copy of the
 * MTR DRILLTECH explorer.
 *
 * Called by tools/build-mtr-drilltech.mjs after the live operations layer (the
 * home page links to walk mode and to the live replays), and runnable on its
 * own against an already-built folder:
 *
 *   node tools/mtr-drilltech-hub/apply.mjs            (defaults to ./mtr-drilltech)
 *
 * The catalogue lists the same equipment records the 3D explorer shows. The
 * explorer works out each model's records inside switchModel(), so this script
 * lifts those statements into a helper and exposes it as
 * explorer.getCatalogue() instead of keeping a second copy of the rules.
 */
import { cp, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));

function replaceOnce(source, find, replace, label) {
  if (!source.includes(find)) throw new Error(`Expected pattern missing (hub: ${label}): ${find.slice(0, 80)}`);
  return source.replace(find, () => replace);
}

function between(source, from, to, label) {
  const a = source.indexOf(from);
  const b = a < 0 ? -1 : source.indexOf(to, a);
  if (a < 0 || b < 0) throw new Error(`Expected pattern missing (hub: ${label})`);
  return source.slice(a, b);
}

export async function applyHub(target) {
  const file = (name) => path.join(target, name);

  let html = await readFile(file('index.html'), 'utf8');
  if (html.includes('src="hub.js"')) throw new Error('The explorer home is already applied to ' + target);
  html = replaceOnce(
    html,
    '<script type="module" src="live.js"></script>',
    '<script type="module" src="live.js"></script>\r\n  <script type="module" src="hub.js"></script>',
    'script tag',
  );
  await writeFile(file('index.html'), html);

  let app = await readFile(file('app.js'), 'utf8');
  // The statements in switchModel() that turn `mode` into its records and systems.
  const records = between(app, 'const landIds=new Set(', 'byId.clear();', 'model records');
  const systems = between(app, 'systems=allSystems.filter(', '\n', 'model systems').trim();
  for (const [text, label] of [[records, 'records'], [systems, 'systems']]) {
    if (/\b(scene|selected|byId|\$)\b/.test(text.replace(/\$\{/g, ''))) throw new Error(`Model ${label} now depend on page state (hub)`);
  }
  app = replaceOnce(
    app,
    'export const explorer={',
    `function catalogueFor(mode){let components,sourceNote,systems;${records}${systems}return{components,systems,sourceNote,info:modelInfo[mode]};}\n` +
      'export const explorer={\n  getCatalogue:()=>Object.fromEntries(Object.keys(modelInfo).map(m=>[m,catalogueFor(m)])),',
    'explorer export',
  );
  await writeFile(file('app.js'), app);

  const css = (await readFile(file('style.css'), 'utf8')) + '\n' + (await readFile(path.join(HERE, 'hub.css'), 'utf8'));
  await writeFile(file('style.css'), css);

  await cp(path.join(HERE, 'hub.js'), file('hub.js'));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const target = path.resolve(process.argv[2] ?? path.join(HERE, '..', '..', 'mtr-drilltech'));
  await applyHub(target);
  console.log('Explorer home and catalogue applied to ' + target);
}
