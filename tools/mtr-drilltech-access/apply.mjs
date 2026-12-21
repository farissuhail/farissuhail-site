// Adds the account gate to the published MTR DRILLTECH folder.
//
// Called by tools/build-mtr-drilltech.mjs after the folder is regenerated,
// and by tools/mtr-access.mjs whenever the account list changes.
//
// The gate is a front-door lock for a static site (see gate.js): accounts
// are stored as salted PBKDF2 hashes in users.json, never as passwords.
import { copyFile, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const USERS_FILE = path.join(HERE, 'users.json');
export const PAY_FILE = path.join(HERE, 'pay.json');
const PAY_INTRO = { label: 'Lifetime pass', price: 'RM150', days: 0, url: '' };
const PAY_DEFAULT = { label: '1-month pass', price: 'RM188', days: 30, url: '', intro: PAY_INTRO };

/**
 * The paid passes: name, price, length in days (0: it does not run out) and the payment page
 * the button opens. The top level is HWU x GAMING; "intro" is Intro to Oil & Gas.
 */
export async function readPay() {
  try {
    const saved = JSON.parse(await readFile(PAY_FILE, 'utf8'));
    return { ...PAY_DEFAULT, ...saved, intro: { ...PAY_INTRO, ...(saved.intro || {}) } };
  } catch (error) {
    if (error.code === 'ENOENT') return { ...PAY_DEFAULT, intro: { ...PAY_INTRO } };
    throw error;
  }
}
const GATE_TAGS = '<script src="access.js"></script><script src="gate.js"></script>';

export async function readUsers() {
  try {
    return JSON.parse(await readFile(USERS_FILE, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
}

/** Writes the public account list (username, salt, iterations, hash). */
export async function writeAccessList(target) {
  // Where set: x = the time the account ends, p = its plan or plans ("game" opens HWU x GAMING only,
  // "intro" opens Intro to Oil & Gas only), k = the plans that were bought for life and outlast x.
  const users = (await readUsers()).map(({ u, s, n, h, x, p, k }) => ({ u, s, n, h, ...(x ? { x } : {}), ...(p ? { p } : {}), ...(k ? { k } : {}) }));
  const pay = await readPay();
  await writeFile(path.join(target, 'access.js'), `window.MTR_ACCESS=${JSON.stringify(users)};\nwindow.MTR_PAY=${JSON.stringify(pay)};\n`);
  return users.length;
}

export async function applyAccessGate(target) {
  const indexPath = path.join(target, 'index.html');
  let html = await readFile(indexPath, 'utf8');
  if (html.includes('gate.js')) throw new Error('Access gate is already applied to ' + indexPath);
  const anchor = '<link rel="stylesheet" href="style.css" />';
  if (html.split(anchor).length !== 2) throw new Error('Expected pattern missing: access gate anchor');
  html = html.replace(anchor, `${GATE_TAGS}\n  ${anchor}`);
  await writeFile(indexPath, html);
  await copyFile(path.join(HERE, 'gate.js'), path.join(target, 'gate.js'));
  await copyFile(path.join(HERE, 'login.html'), path.join(target, 'login.html'));
  await copyFile(path.join(HERE, 'pass.html'), path.join(target, 'pass.html'));
  return writeAccessList(target);
}
