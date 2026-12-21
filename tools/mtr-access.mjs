// Manage MTR DRILLTECH accounts (rig explorer, HWU Level 2 simulator, HWU x GAMING).
//
//   node tools/mtr-access.mjs list
//   node tools/mtr-access.mjs add <username> [password] [--days N] [--plan game]
//                                              no password: one is generated
//                                              --days N:    the account stops working after N days
//                                              --plan game: the account opens HWU x GAMING only
//   node tools/mtr-access.mjs pass <username> [password]
//                                              a paid game pass: the same as
//                                              add ... --plan game --days <days in pay.json>
//   node tools/mtr-access.mjs pass-intro <username> [password]
//                                              a paid lifetime pass for Intro to Oil & Gas: an
//                                              account that opens the course only, with no end
//                                              date. For a username that already exists, leave
//                                              the password out: the account keeps its password
//                                              and gains the course for life.
//   node tools/mtr-access.mjs remove <username>
//   node tools/mtr-access.mjs pay-url-intro [https://... | off]
//                                              the payment page of the Intro to Oil & Gas pass
//   node tools/mtr-access.mjs pay-url [https://... | off]
//                                              the payment page the "Pay" button opens:
//                                              the link of a Billplz Payment Form with a
//                                              fixed amount, https://www.billplz.com/<form id>
//
// How a pass is sold: the buyer pays on the Billplz form and gives an email address there.
// The payment shows up in Billplz (Billings > the form) and in the Billplz notification email.
// Then:  node tools/mtr-access.mjs pass <buyer's email>   and commit, push, and send the buyer
// the password it prints. No Billplz key is ever needed by, or stored in, this site.
//
// Passwords are never stored: only a salted PBKDF2-SHA256 hash goes into
// tools/mtr-drilltech-access/users.json and the published access.js.
// A change is live only after it is committed and pushed.
import { pbkdf2Sync, randomBytes } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readUsers, readPay, writeAccessList, USERS_FILE, PAY_FILE } from './mtr-drilltech-access/apply.mjs';

const TARGET = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'mtr-drilltech');
const ITERATIONS = 200000;
const DAY = 864e5;

const args = process.argv.slice(2);
const flags = {};
const plain = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--days' || args[i] === '--plan') flags[args[i].slice(2)] = args[++i];
  else plain.push(args[i]);
}
const [command, rawName, rawPassword] = plain;
const name = (rawName || '').trim().toLowerCase();

function usage() {
  console.log('Usage: node tools/mtr-access.mjs list | add <username> [password] [--days N] [--plan game|intro|game,intro] | pass <username> [password] | pass-intro <username> [password] | remove <username> | pay-url [https://... | off] | pay-url-intro [https://... | off]');
  process.exit(1);
}

async function save(users) {
  await writeFile(USERS_FILE, JSON.stringify(users, null, 2) + '\n');
  await writeAccessList(TARGET);
}

const day = (ms) => new Date(ms).toISOString().slice(0, 10);
const PLANS = { game: 'HWU x GAMING', intro: 'Intro to Oil & Gas' };
const planName = (p) => (p ? p.split(',').map((x) => PLANS[x] || x).join(' + ') + ' only' : 'full access');
const users = await readUsers();
const pay = await readPay();

if (command === 'list') {
  if (!users.length) console.log('No accounts yet.');
  for (const user of users) {
    const plan = user.p ? user.p + ' pass' : 'full';
    const until = (user.x ? (user.x <= Date.now() ? `ENDED ${day(user.x)}` : `until ${day(user.x)}`) : 'no end date') + (user.k ? ` (${user.k}: for life)` : '');
    console.log(`${user.u.padEnd(28)} ${plan.padEnd(16)} ${until.padEnd(18)} added ${user.added}${user.note ? '  ' + user.note : ''}`);
  }
  console.log(`\nHWU x GAMING payment page: ${pay.url || 'not set (the pass page offers email instead)'}   ·   ${pay.label}, ${pay.price}, ${pay.days} days`);
  console.log(`Intro to Oil & Gas payment page: ${pay.intro.url || 'not set (the pass page offers email instead)'}   ·   ${pay.intro.label}, ${pay.intro.price}, no end date`);
} else if (command === 'add' || command === 'pass' || command === 'pass-intro') {
  if (!/^[a-z0-9._@-]{2,40}$/.test(name)) {
    console.error('Username: 2-40 characters from a-z, 0-9, dot, dash, underscore, @.');
    process.exit(1);
  }
  const plan = command === 'pass' ? 'game' : command === 'pass-intro' ? 'intro' : flags.plan;
  if (plan !== undefined && !(plan && plan.split(',').every((p) => PLANS[p]))) {
    console.error('Plans: "game" (HWU x GAMING only), "intro" (Intro to Oil & Gas only) or "game,intro". Leave --plan out for a full account.');
    process.exit(1);
  }
  const existing = users.findIndex((user) => user.u === name);
  if (command === 'pass-intro' && existing >= 0 && !rawPassword) {
    // An account that is already there keeps its password and gains the course, for life.
    const old = users[existing];
    if (!old.p) {
      console.log(`${name} already has full access, which includes Intro to Oil & Gas. Nothing changed.`);
      process.exit(0);
    }
    old.p = [...new Set([...old.p.split(','), 'intro'])].join(',');
    old.k = 'intro';
    await save(users);
    console.log(`${name} keeps its password and now has Intro to Oil & Gas for life${old.x ? `; the rest of the account ${old.x <= Date.now() ? 'ended on' : 'runs until'} ${day(old.x)}` : ''}.`);
    console.log('Commit and push for it to take effect on the live site.');
    process.exit(0);
  }
  const days = flags.days !== undefined ? Number(flags.days) : command === 'pass' ? pay.days : 0;
  if (!Number.isFinite(days) || days < 0 || days > 3660) {
    console.error('--days takes a number of days, for example --days 30.');
    process.exit(1);
  }
  const generated = !rawPassword;
  const password = rawPassword || randomBytes(9).toString('base64url');
  if (password.length < 8) {
    console.error('Password must be at least 8 characters.');
    process.exit(1);
  }
  const salt = randomBytes(16).toString('hex');
  const hash = pbkdf2Sync(password, Buffer.from(salt, 'hex'), ITERATIONS, 32, 'sha256').toString('hex');
  const entry = { u: name, s: salt, n: ITERATIONS, h: hash, added: new Date().toISOString().slice(0, 10) };
  if (plan) entry.p = plan;
  if (days) entry.x = Date.now() + days * DAY;
  if (existing >= 0) users[existing] = entry; else users.push(entry);
  await save(users);
  console.log(`${existing >= 0 ? 'Replaced' : 'Added'} ${name}: ${planName(plan)}, ${days ? `works until ${day(entry.x)}` : 'no end date'}.`);
  if (generated) console.log(`Password: ${password}   (shown once, not stored)`);
  console.log('Commit and push for it to take effect on the live site.');
} else if (command === 'remove') {
  const left = users.filter((user) => user.u !== name);
  if (left.length === users.length) {
    console.error(`No account named ${name}.`);
    process.exit(1);
  }
  await save(left);
  console.log(`Removed ${name}. Commit and push for it to take effect on the live site.`);
} else if (command === 'pay-url' || command === 'pay-url-intro') {
  const forIntro = command === 'pay-url-intro', product = forIntro ? pay.intro : pay;
  if (!rawName) {
    console.log(product.url || 'No payment page is set.');
  } else {
    const url = rawName === 'off' ? '' : rawName;
    if (url && !/^https:\/\/[^\s"'<>]+$/.test(url)) {
      console.error('The payment page must be an https:// address.');
      process.exit(1);
    }
    const host = url ? new URL(url).hostname.toLowerCase() : '';
    if (/(^|\.)billplz(-sandbox)?\.com$/.test(host) && /\/(api|bills)\//.test(new URL(url).pathname + '/')) {
      console.error('That is a bill or an API address. Give the Payment Form link, which looks like https://www.billplz.com/abc123xy');
      process.exit(1);
    }
    await writeFile(PAY_FILE, JSON.stringify(forIntro ? { ...pay, intro: { ...pay.intro, url } } : { ...pay, url }, null, 2) + '\n');
    await writeAccessList(TARGET);
    console.log(url ? `The Pay button of the ${forIntro ? 'Intro to Oil & Gas' : 'HWU x GAMING'} pass now opens ${url}` : 'Payment page removed: the pass page offers email instead.');
    if (/(^|\.)billplz-sandbox\.com$/.test(host)) console.log('This is the Billplz SANDBOX: the pass page shows a TEST MODE line and no real payment is taken.');
    else if (/(^|\.)billplz\.com$/.test(host)) console.log(`Billplz Payment Form. Check in Billplz that the form charges a fixed ${product.price} with a fixed quantity of 1${forIntro ? ', and that it sends the buyer back to pass.html?p=intro' : ''}.`);
    console.log('Commit and push for it to take effect on the live site.');
  }
} else {
  usage();
}
