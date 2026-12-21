/* MTR DRILLTECH access gate.
 *
 * Loaded (after access.js) by every page that needs an account: the rig
 * explorer and the HWU Level 2 simulator. A visitor without a valid session
 * is sent to login.html.
 *
 * This is a front-door lock for a static site, not server-side security:
 * the files behind it are still served to anyone who asks for them by URL.
 * Source: tools/mtr-drilltech-access/ — do not edit the published copy.
 */
(function () {
  'use strict';
  var KEY = 'mtr-access';
  var users = window.MTR_ACCESS || [];
  var script = document.currentScript;
  var base = script.src.replace(/gate\.js(\?.*)?$/, '');

  function session() {
    try {
      var s = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (!s || !(s.exp > Date.now())) return null;
      for (var i = 0; i < users.length; i++) {
        var a = users[i];
        if (a.u !== s.u || a.h !== s.k) continue;
        var over = a.x && a.x <= Date.now();                 // the account's time has run out...
        if (over && !a.k) return null;                       // ...unless part of it was bought for life (k)
        return { user: s.u, expires: a.x && !over && !a.k ? Math.min(s.exp, a.x) : s.exp, plan: over ? a.k : a.p || 'full' };
      }
    } catch (error) { /* storage unavailable: treated as signed out */ }
    return null;
  }

  function signOut() {
    try { localStorage.removeItem(KEY); } catch (error) { /* nothing stored */ }
    location.href = base + 'login.html';
  }

  window.mtrAccess = { session: session, signOut: signOut, key: KEY, base: base };
  if (script.hasAttribute('data-login')) return;

  var current = session();
  if (!current) {
    document.documentElement.style.visibility = 'hidden';
    var next = location.pathname + location.search + location.hash;
    if (window.stop) window.stop();
    location.replace(base + 'login.html?next=' + encodeURIComponent(next));
    return;
  }

  // A game pass opens its game and nothing else: the explorer always shows the game,
  // and the Level 2 simulator sends its holder back to it. The plans: "game" is HWU x GAMING,
  // "intro" is Intro to Oil & Gas; an account can hold both ("game,intro").
  var HOMES = { game: '#gaming', intro: '#intro' };
  var plans = String(current.plan).split(',');
  if (plans.indexOf('full') < 0) {
    var homes = [];
    for (var p = 0; p < plans.length; p++) if (HOMES[plans[p]]) homes.push(HOMES[plans[p]]);
    if (!homes.length) homes.push(HOMES.game);
    var GAME = homes.indexOf(location.hash) >= 0 ? location.hash : homes[0];
    var here = location.href.split('#')[0].split('?')[0];
    if (here !== base && here !== base + 'index.html') {
      document.documentElement.style.visibility = 'hidden';
      if (window.stop) window.stop();
      location.replace(base + GAME);
      return;
    }
    if (location.hash !== GAME) history.replaceState(null, '', GAME);
    document.documentElement.className += ' plan-game';
    var style = document.createElement('style');
    style.textContent = 'html.plan-game body:not(.nocap-on)>*{visibility:hidden!important}html.plan-game #mtr-hub{display:none!important}' +
      'html.plan-game body:not(.nocap-on)::before{content:"' + (GAME === '#intro' ? 'LOADING INTRO TO OIL AND GAS' : 'LOADING HWU x GAMING') + '";position:fixed;inset:0;z-index:99999;display:grid;' +
      'place-items:center;background:#041217;color:#9fc4c2;font:600 13px/1 system-ui,sans-serif;letter-spacing:.3em}';
    document.head.appendChild(style);
  }

  document.addEventListener('DOMContentLoaded', function () {
    var button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Sign out';
    button.title = 'Signed in as ' + current.user;
    button.setAttribute('style', 'position:fixed;right:10px;bottom:10px;z-index:9999;padding:6px 12px;' +
      'border-radius:999px;border:1px solid rgba(255,255,255,.25);background:rgba(11,32,39,.82);' +
      'color:#cfe3e0;font:600 11px/1 system-ui,sans-serif;letter-spacing:.04em;cursor:pointer');
    button.addEventListener('click', signOut);
    document.body.appendChild(button);
  });
})();
