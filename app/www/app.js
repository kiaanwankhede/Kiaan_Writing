/*
 * Learn2Write — a calm, reward-based writing app (Android tablet + stylus).
 *
 * Routine: First write -> Then ONE picture with its spelling.
 * Errorless tracing: the ink only moves forward along the correct path,
 * so wandering off simply pauses it. There is no "wrong" sound or screen.
 *
 * Grows with him: begins with one big character and lots of room to wander.
 * As he masters a level, the room shrinks, characters get smaller and more
 * characters appear on each screen (see LEVELS).
 */
(function () {
  'use strict';

  var D = window.PP_DATA;
  var SHAPES = D.SHAPES, SETS = D.SETS, NAMES = D.NAMES;
  var REWARDS = window.PP_REWARDS || [];
  var STORE_KEY = 'l2w.v3';   // revamp: starts fresh
  var UI = 'img/ui/', PIC = 'img/p/';

  // n = characters per screen, size = share of the writing area's height,
  // tol = how far (in 1/100ths of a character) the pen may wander from the path.
  // 24 levels in 4 stages. Tracing levels change ONE thing at a time; each new
  // stage starts a little easier again.
  //   n = characters per screen, size = share of the writing area's height
  //   (or mm = cap height in millimetres), tol = room to wander off the path in
  //   1/100ths of a character, guide = what helps him.
  // Every character has its own step on this ladder (see chState). n = how many fit on
  // one screen; a set of writes (5 by default) is spread over as many screens as needed.
  // tol = half the width of the road, in 1/100ths of the character's height. The road he
  // sees is exactly the zone that counts: leave it and the character starts again.
  var LEVELS = [
    { n: 1, size: 0.96, tol: 12,  guide: 'strong', stage: 1, note: 'Trace · wide road · arrows · sheet of 6' },
    { n: 1, size: 0.86, tol: 11,  guide: 'strong', stage: 1, note: 'Trace · a little narrower · arrows · sheet of 6' },
    { n: 1, size: 0.86, tol: 11,  guide: 'medium', stage: 1, note: 'Trace · dots only · sheet of 6' },
    { n: 2, size: 0.74, tol: 9.5, guide: 'medium', stage: 1, note: 'Trace · narrower road · dots only · sheet of 6' },
    { n: 2, size: 0.74, tol: 9.5, guide: 'light',  stage: 1, note: 'Trace · faint road · sheet of 9' },
    { n: 3, size: 0.62, tol: 8,   guide: 'light',  stage: 1, note: 'Trace · narrow faint road · sheet of 9' },
    { n: 2, size: 0.74, tol: 8,   guide: 'dotted', stage: 2, startDot: true, note: 'Dotted outline · sheet of 9' },
    { n: 3, size: 0.62, tol: 7,   guide: 'dotted', stage: 2, startDot: true, note: 'Dotted outline · tighter · sheet of 9' },
    { n: 1, size: 0.80, tol: 11,  guide: 'free',   stage: 3, model: true, startDot: true, note: 'Copy the models · with a start dot · sheet of 12' },
    { n: 3, mm: 22,     tol: 10,  guide: 'free',   stage: 3, model: true, note: 'Copy the models · no start dot · sheet of 12' },
    { n: 1, size: 0.80, tol: 11,  guide: 'memory', stage: 4, startDot: true, note: 'Hear it, write it · with a start dot · sheet of 12' },
    { n: 3, mm: 22,     tol: 10,  guide: 'memory', stage: 4, note: 'Hear it, write it · no help · sheet of 12' }
  ];
  // Saved levels from older versions, mapped onto today's 24 levels:
  // v1 had 9 levels; v2 had 22 (its 21-22 are now 22-23).
  var OLD_LEVEL_MAP = { 1: 1, 2: 3, 3: 4, 4: 7, 5: 9, 6: 11, 7: 14, 8: 18, 9: 20 };
  var V2_LEVEL_MAP = { 21: 22, 22: 23 };
  var MMPX = 160 / 25.4; // Android CSS px per millimetre (1 dp = 1/160 inch)
  // Each try gets 1 to 10 stars. Every step of the old 5-star scale is split in two,
  // so 9-10 stars here is what used to be 5 stars.
  var STAR_CUTS = [0.93, 0.85, 0.775, 0.7, 0.6, 0.5, 0.4, 0.3, 0.15];
  var LEVEL_UP = { turns: 5, stars: 8 };   // last 5 turns averaging 8 of 10 stars or more
  var LEVEL_DOWN = { turns: 3, stars: 4 }; // last 3 turns averaging under 4 of 10 stars

  var prefersReduced = false;
  try { prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}

  var DEFAULTS = {
    settings: {
      name: '', set: 'both', order: 'steps', turns: '3', sheetSize: 'auto', pace: 'steady', stepMark: 'on', outside: 'strict', log: 'on',
      levelMode: 'auto', fixedLevel: '1',
      demo: 'fade', voice: 'spell', chime: 'on', calm: prefersReduced ? 'on' : 'off', palm: 'on', sheet: 'weak', restart: 'number', statsRange: '30'
    },
    level: 1, nextLevel: 1, levelHist: [],
    stats: {},      // key -> { tries, recent: [scores 0..1], best, last }
    sessions: [],   // { at, level, turns, avg }
    cursor: {},     // set -> next index when practising "in order"
    rewardDeck: [], rewardPos: 0,
    pen: { seen: false, varied: false }, // has a stylus been used, and does it report pressure?
    paper: {}       // key -> [{ r: 0..5 (0 = not rated), at }] for work done on paper
  };

  // ---------------------------------------------------------------- storage
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function load() {
    var d = clone(DEFAULTS);
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        var saved = JSON.parse(raw);
        for (var k in saved) if (k !== 'settings') d[k] = saved[k];
        for (var s in saved.settings || {}) d.settings[s] = saved.settings[s];
      }
    } catch (e) {}
    return d;
  }
  var data = load();
  var S = data.settings;
  var APP_VERSION = '0.13.0';

  // ---------------------------------------------------------------- activity log
  // A plain list of what happened (sheets, boxes, restarts, touches the app ignored and
  // why), kept on the tablet only. A grown-up can save or share it from the Grown-ups
  // area so problems can be diagnosed. Nothing is sent anywhere by the app itself.
  var LOG_KEY = 'l2w.log', LOG = [], logDirty = false;
  try { LOG = JSON.parse(localStorage.getItem(LOG_KEY) || '[]') || []; } catch (e) { LOG = []; }
  function log(ev, o) {
    if (S.log === 'off') return;
    o = o || {}; o.e = ev; o.t = Date.now();
    LOG.push(o);
    if (LOG.length > 6000) LOG = LOG.slice(-5000);
    logDirty = true;
  }
  function flushLog() {
    if (!logDirty) return;
    logDirty = false;
    try { localStorage.setItem(LOG_KEY, JSON.stringify(LOG)); }
    catch (e) { LOG = LOG.slice(-Math.floor(LOG.length / 2)); try { localStorage.setItem(LOG_KEY, JSON.stringify(LOG)); } catch (e2) {} }
  }
  setInterval(flushLog, 4000);
  document.addEventListener('visibilitychange', flushLog);
  window.addEventListener('pagehide', flushLog);
  window.addEventListener('error', function (e) { log('err', { m: String(e.message).slice(0, 200), at: (e.filename || '').split('/').pop() + ':' + e.lineno }); });
  function r1(x) { return Math.round(x * 10) / 10; }
  // His pen line in a box, thinned to at most ~70 points: "x,y x,y|x,y ..." (| = pen lifted)
  function traceText(strokes) {
    var n = 0; (strokes || []).forEach(function (st) { n += st.length; });
    var step = Math.max(1, Math.ceil(n / 70));
    return (strokes || []).map(function (st) {
      return st.filter(function (_, i) { return i % step === 0 || i === st.length - 1; }).map(function (p) { return Math.round(p[0]) + ',' + Math.round(p[1]); }).join(' ');
    }).join('|');
  }
  log('app', { v: APP_VERSION, w: window.innerWidth, h: window.innerHeight, dpr: window.devicePixelRatio || 1, ua: navigator.userAgent.slice(0, 160) });
  if (data.levelsV !== 3) {
    var from = data.levelsV || 1;
    var mapLv = function (n) {
      n = parseInt(n, 10) || 1;
      if (from === 1) n = OLD_LEVEL_MAP[n] || 1;
      return V2_LEVEL_MAP[n] || n;
    };
    data.level = mapLv(data.level);
    data.nextLevel = mapLv(data.nextLevel || data.level);
    S.fixedLevel = String(mapLv(S.fixedLevel));
    data.levelsV = 3;
    try { localStorage.setItem(STORE_KEY, JSON.stringify(data)); } catch (e) {}
  }
  // Stars used to be out of 5 and are now out of 10: paper ratings saved before are doubled.
  if (data.starsV !== 10) {
    Object.keys(data.paper || {}).forEach(function (k) {
      (data.paper[k] || []).forEach(function (x) { if (x.r > 0) x.r = Math.min(10, x.r * 2); });
    });
    data.starsV = 10;
    try { localStorage.setItem(STORE_KEY, JSON.stringify(data)); } catch (e) {}
  }
  // Version 0.7: "Show me" fades instead of playing before every stroke, and numbers
  // are introduced step by step. Installs that still have the old defaults move over once.
  if (data.prefsV !== 7) {
    if (S.demo === 'on') S.demo = 'fade';
    if (S.order === 'sequence') S.order = 'steps';
    data.prefsV = 7;
    try { localStorage.setItem(STORE_KEY, JSON.stringify(data)); } catch (e) {}
  }
  // Daily totals for the Stats panel. Older versions only kept finished sessions,
  // so those are turned into daily totals once.
  if (!data.days) {
    data.days = {};
    (data.sessions || []).forEach(function (s) {
      var d = dayRec(s.at);
      d.sess++; d.turns += s.turns; d.st += starsFor(s.avg) * s.turns; d.lv = s.level;
    });
    try { localStorage.setItem(STORE_KEY, JSON.stringify(data)); } catch (e) {}
  }
  function save() { try { localStorage.setItem(STORE_KEY, JSON.stringify(data)); } catch (e) {} }

  // ---------------------------------------------------------------- native bridge
  // Inside the Android app, Capacitor exposes native plugins. In a plain
  // browser (used for quick checks) they are missing and we fall back.
  var Cap = window.Capacitor;
  var isNative = !!(Cap && Cap.isNativePlatform && Cap.isNativePlatform());
  function plugin(name) {
    if (!isNative) return null;
    try { return (Cap.Plugins && Cap.Plugins[name]) || (Cap.registerPlugin ? Cap.registerPlugin(name) : null); } catch (e) { return null; }
  }
  var NativeTTS = plugin('TextToSpeech');
  var NativeApp = plugin('App');

  // ---------------------------------------------------------------- sound
  var actx = null;
  function audio() {
    if (!actx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (AC) { try { actx = new AC(); } catch (e) {} }
    }
    if (actx && actx.state === 'suspended') actx.resume();
    return actx;
  }
  function tone(freq, start, dur, gain) {
    var ctx = audio();
    if (!ctx) return;
    var o = ctx.createOscillator(), g = ctx.createGain();
    var t = ctx.currentTime + start;
    o.type = 'sine';
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(ctx.destination);
    o.start(t); o.stop(t + dur + 0.05);
  }
  function chime(kind) {
    if (S.chime !== 'on') return;
    if (kind === 'stroke') tone(659.25, 0, 0.35, 0.05);
    else if (kind === 'char') { tone(587.33, 0, 0.4, 0.045); tone(783.99, 0.1, 0.5, 0.045); }
    else { tone(523.25, 0, 0.5, 0.045); tone(659.25, 0.12, 0.5, 0.045); tone(783.99, 0.24, 0.8, 0.045); }
  }

  // ---------------------------------------------------------------- speech
  // Android's WebView has no Web Speech API, so the app uses the tablet's
  // own text-to-speech engine through a native plugin.
  var webTTS = 'speechSynthesis' in window;
  var hasTTS = !!NativeTTS || webTTS;
  var voice = null;
  var ttsLang = navigator.language || 'en-US';
  if (!/^en/i.test(ttsLang)) ttsLang = 'en-US';
  function pickVoice() {
    if (!webTTS) return;
    var vs = speechSynthesis.getVoices() || [];
    var lang = ttsLang.toLowerCase();
    var en = vs.filter(function (v) { return /^en/i.test(v.lang); });
    voice = en.filter(function (v) { return v.lang.toLowerCase() === lang; })[0] ||
            en.filter(function (v) { return v.default; })[0] || en[0] || null;
  }
  if (!NativeTTS && webTTS) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
  function unlockSpeech() {
    audio();
    if (NativeTTS || !webTTS) return;
    try { var u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } catch (e) {}
  }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function speak(text) {
    return new Promise(function (res) {
      if (!hasTTS) return res();
      var done = false;
      function fin() { if (!done) { done = true; res(); } }
      setTimeout(fin, 1200 + text.length * 160); // never hang if a voice misbehaves
      if (NativeTTS) {
        NativeTTS.speak({ text: text, lang: ttsLang, rate: 0.85, pitch: 1.05, volume: 1, category: 'playback' }).then(fin, fin);
        return;
      }
      try {
        var u = new SpeechSynthesisUtterance(text);
        u.rate = 0.82; u.pitch = 1.05;
        if (voice) { u.voice = voice; u.lang = voice.lang; }
        u.onend = fin; u.onerror = fin;
        speechSynthesis.speak(u);
      } catch (e) { fin(); }
    });
  }
  var speakRun = 0;
  function stopSpeech() {
    speakRun++;
    if (NativeTTS) { try { NativeTTS.stop().catch(function () {}); } catch (e) {} }
    else if (webTTS) { try { speechSynthesis.cancel(); } catch (e) {} }
  }
  function sayName(key) {
    if (S.voice === 'off' || !hasTTS) return;
    stopSpeech();
    speak(NAMES[key] || key);
  }

  // Word tiles: A P P L E
  function buildTiles(el, word) {
    el.innerHTML = '';
    word.toUpperCase().split('').forEach(function (ch) {
      var t = document.createElement('span');
      if (/[A-Z]/.test(ch)) { t.className = 'tile'; t.textContent = ch; }
      else { t.className = 'tile gap'; t.textContent = ch === '-' ? '-' : ''; }
      el.appendChild(t);
    });
    var letters = word.replace(/[^A-Za-z]/g, '').length;
    el.dataset.len = letters > 9 ? 'long' : letters > 6 ? 'mid' : 'short';
  }

  // "Apple! A, P, P, L, E. Apple!" with each tile lighting up in turn.
  function playWord(el, word) {
    stopSpeech();
    var run = speakRun;
    var tiles = Array.prototype.slice.call(el.querySelectorAll('.tile:not(.gap)'));
    var useVoice = hasTTS && S.voice !== 'off';
    function alive() { return run === speakRun; }
    function clear() { tiles.forEach(function (t) { t.classList.remove('lit'); }); }
    function all() { tiles.forEach(function (t) { t.classList.add('lit'); }); }
    clear();
    return (useVoice ? speak(word + '!') : wait(250)).then(function () {
      if (!alive()) return;
      var spell = S.voice === 'spell' || (!useVoice && S.calm !== 'on');
      if (!spell) return;
      return tiles.reduce(function (chain, t) {
        return chain.then(function () {
          if (!alive()) return;
          clear(); t.classList.add('lit');
          return (useVoice && S.voice === 'spell') ? speak(t.textContent) : wait(450);
        });
      }, Promise.resolve());
    }).then(function () {
      if (!alive()) return;
      all();
      return useVoice ? speak(word) : wait(500);
    }).then(function () { return wait(900); }).then(function () { if (alive()) clear(); });
  }

  // ---------------------------------------------------------------- geometry
  function resample(points, step) {
    var pts = [points[0].slice()], cum = [0], total = 0;
    for (var i = 1; i < points.length; i++) {
      var x0 = points[i - 1][0], y0 = points[i - 1][1], x1 = points[i][0], y1 = points[i][1];
      var d = Math.hypot(x1 - x0, y1 - y0);
      if (d === 0) continue;
      var n = Math.max(1, Math.ceil(d / step));
      for (var k = 1; k <= n; k++) {
        var t = k / n;
        pts.push([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t]);
        total += d / n;
        cum.push(total);
      }
    }
    return { pts: pts, cum: cum, len: total };
  }
  function idxAt(st, s) {
    if (s <= 0) return 0;
    if (s >= st.len) return st.pts.length - 1;
    var lo = 0, hi = st.cum.length - 1;
    while (lo < hi) { var mid = (lo + hi + 1) >> 1; if (st.cum[mid] <= s) lo = mid; else hi = mid - 1; }
    return lo;
  }
  function pointAt(st, s) {
    var i = idxAt(st, s);
    if (i >= st.pts.length - 1) return st.pts[st.pts.length - 1];
    var a = st.pts[i], b = st.pts[i + 1];
    var seg = st.cum[i + 1] - st.cum[i] || 1;
    var t = (s - st.cum[i]) / seg;
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  }
  function tangentAt(st, s) {
    var a = pointAt(st, Math.max(0, s - 1.5)), b = pointAt(st, Math.min(st.len, s + 1.5));
    return Math.atan2(b[1] - a[1], b[0] - a[0]);
  }
  function dist(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1]); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  // Free-writing check: $P point-cloud recognizer (Vatavu, Anthony & Wobbrock, 2012).
  // Compares the shape he wrote with every character in the practice set.
  var PN = 32, TPL = {};
  function pLen(strokes) { var L = 0; strokes.forEach(function (s) { for (var i = 1; i < s.length; i++) L += Math.hypot(s[i][0] - s[i - 1][0], s[i][1] - s[i - 1][1]); }); return L; }
  function pResample(strokes, n) {
    var I = pLen(strokes) / (n - 1), out = [], D = 0;
    strokes.forEach(function (s0) {
      var s = s0.map(function (p) { return [p[0], p[1]]; });
      if (!out.length) out.push(s[0].slice());
      for (var i = 1; i < s.length; i++) {
        var d = Math.hypot(s[i][0] - s[i - 1][0], s[i][1] - s[i - 1][1]);
        if (D + d >= I && d > 0) {
          var t = (I - D) / d, q = [s[i - 1][0] + t * (s[i][0] - s[i - 1][0]), s[i - 1][1] + t * (s[i][1] - s[i - 1][1])];
          out.push(q); s.splice(i, 0, q); D = 0;
        } else D += d;
      }
    });
    var last = strokes[strokes.length - 1];
    while (out.length < n) out.push(last[last.length - 1].slice());
    return out.slice(0, n);
  }
  function pCloud(strokes) {
    var pts = pResample(strokes, PN), b = bbox([pts]);
    var size = Math.max(b.maxx - b.minx, b.maxy - b.miny) || 1, cx = 0, cy = 0;
    pts = pts.map(function (p) { return [(p[0] - b.minx) / size, (p[1] - b.miny) / size]; });
    pts.forEach(function (p) { cx += p[0]; cy += p[1]; });
    cx /= pts.length; cy /= pts.length;
    return pts.map(function (p) { return [p[0] - cx, p[1] - cy]; });
  }
  function pCloudDist(a, b, start) {
    var n = a.length, used = [], sum = 0, i = start;
    do {
      var min = Infinity, idx = -1;
      for (var j = 0; j < n; j++) if (!used[j]) { var d = Math.hypot(a[i][0] - b[j][0], a[i][1] - b[j][1]); if (d < min) { min = d; idx = j; } }
      used[idx] = true;
      sum += (1 - ((i - start + n) % n) / n) * min;
      i = (i + 1) % n;
    } while (i !== start);
    return sum;
  }
  function pMatch(a, b) {
    var step = Math.floor(Math.sqrt(a.length)), min = Infinity;
    for (var i = 0; i < a.length; i += step) min = Math.min(min, pCloudDist(a, b, i), pCloudDist(b, a, i));
    return min;
  }
  function tpl(key) { return TPL[key] || (TPL[key] = pCloud(SHAPES[key].strokes)); }
  function bbox(strokes) {
    var b = { minx: Infinity, miny: Infinity, maxx: -Infinity, maxy: -Infinity };
    strokes.forEach(function (s) { s.forEach(function (p) { b.minx = Math.min(b.minx, p[0]); b.maxx = Math.max(b.maxx, p[0]); b.miny = Math.min(b.miny, p[1]); b.maxy = Math.max(b.maxy, p[1]); }); });
    return b;
  }

  // ---------------------------------------------------------------- formation check
  // The shape check alone accepts a number drawn from the wrong end, or a mirror
  // image (a backwards 2 or 4). Writing habits form at the free-writing levels, so
  // he must also face the right way, go the right way and start in the right place.
  // If not, nothing "fails": the path appears and they trace it together.
  var TPLM = {};
  var ASYM = {};
  function asym(key) { return key in ASYM ? ASYM[key] : (ASYM[key] = pMatch(tpl(key), tplMirror(key))); }
  function tplMirror(key) { return TPLM[key] || (TPLM[key] = tpl(key).map(function (p) { return [-p[0], p[1]]; })); }
  function nearestTangent(tstrokes, p) {
    var best = Infinity, tg = [0, 0];
    tstrokes.forEach(function (st) {
      var P = st.pts;
      for (var i = 0; i < P.length; i++) {
        var dx0 = P[i][0] - p[0], dy0 = P[i][1] - p[1], d = dx0 * dx0 + dy0 * dy0;
        if (d < best) {
          best = d;
          var a = P[Math.max(0, i - 2)], b = P[Math.min(P.length - 1, i + 2)];
          var dx = b[0] - a[0], dy = b[1] - a[1], n = Math.hypot(dx, dy) || 1;
          tg = [dx / n, dy / n];
        }
      }
    });
    return tg;
  }
  function formationCheck(c, strokes, cand, dT) {
    var out = { dT: dT, dM: pMatch(cand, tplMirror(c.key)), agree: 1, worst: 1, startD: 0, issue: null };
    // Facing the wrong way: the mirror image fits clearly better than the number itself.
    // Only for shapes that look different in a mirror (not 8).
    if (asym(c.key) >= 0.6 && out.dM < dT * 0.8) { out.issue = 'mirrored'; return out; }
    // Fit his writing onto the model's box (same height, centred), then compare.
    var bt = bbox(c.strokes.map(function (s) { return s.pts; })), bc = bbox(strokes);
    var th = (bt.maxy - bt.miny) || 1, chh = (bc.maxy - bc.miny) || 1, tw = bt.maxx - bt.minx, cw = bc.maxx - bc.minx;
    var sy = th / chh, sx = (tw > th * 0.3 && cw > chh * 0.3) ? clamp(tw / cw, sy * 0.6, sy * 1.6) : sy;
    var tcx = (bt.minx + bt.maxx) / 2, ccx = (bc.minx + bc.maxx) / 2;
    var mapped = strokes.map(function (s) { return s.map(function (p) { return [tcx + (p[0] - ccx) * sx, bt.miny + (p[1] - bc.miny) * sy]; }); });
    // Direction: each piece of his line against the direction of the nearest part of the model.
    var total = pLen(mapped), sum = 0, lenSum = 0, worst = 1;
    mapped.forEach(function (s0) {
      if (s0.length < 2) return;
      var s = resample(s0, 3).pts, a = 0, L = 0;
      for (var i = 1; i < s.length; i++) {
        var dx = s[i][0] - s[i - 1][0], dy = s[i][1] - s[i - 1][1], d = Math.hypot(dx, dy);
        if (!d) continue;
        var tg = nearestTangent(c.strokes, [(s[i][0] + s[i - 1][0]) / 2, (s[i][1] + s[i - 1][1]) / 2]);
        a += dx * tg[0] + dy * tg[1]; L += d;
      }
      if (!L) return;
      sum += a; lenSum += L;
      if (L >= 0.2 * total) worst = Math.min(worst, a / L);
    });
    out.agree = lenSum ? sum / lenSum : 1; out.worst = worst;
    // 8 starts and ends at the top, so either way round (or two circles) is fine at this age.
    if (c.key !== '8' && (worst < -0.3 || out.agree < -0.1)) { out.issue = 'backwards'; return out; }
    // Start: the very first touch should be near the start of one of the model's strokes.
    var f = mapped[0][0];
    out.startD = Math.min.apply(null, c.strokes.map(function (s) { return dist(f, s.pts[0]); }));
    if (c.key === '8' ? f[1] > bt.miny + th * 0.5 : out.startD > 30) out.issue = 'start';
    return out;
  }

  // ---------------------------------------------------------------- scoring
  // One attempt at one character -> 0..1. Based on how close the pen stayed to
  // the path (compared with the room allowed at this level), how often it
  // wandered right off, and how often "Show me" help was needed.
  // Staying on the road is what counts: a box finished on the road with at most one
  // restart is always 8 stars or more. Being close to the middle only decides 8, 9 or 10.
  // rel = average drift from the middle (0 = middle, 1 = edge of the road).
  function traceScore(rel, lapses, helps) {
    return clamp(1 - 0.22 * clamp((rel - 0.2) / 0.7, 0, 1) - 0.1 * Math.max(0, lapses - 1) - 0.08 * helps, 0, 1);
  }
  function scoreAttempt(m, tol) { return traceScore(m.devN ? (m.devSum / m.devN) / tol : 0.5, m.lapses, m.helps); }
  function starsFor(score) {
    for (var i = 0; i < STAR_CUTS.length; i++) if (score >= STAR_CUTS[i]) return 10 - i;
    return 1;
  }
  function avgStars(scores) { return scores.reduce(function (a, b) { return a + starsFor(b); }, 0) / scores.length; }
  function rating(key) {
    var st = data.stats[key];
    if (!st || !st.recent.length) return null;
    var r = st.recent.slice(-5);
    var avg = avgStars(r);
    var trend = 0;
    if (st.recent.length >= 6) {
      var last = st.recent.slice(-3), prev = st.recent.slice(-6, -3);
      var mean = function (a) { return a.reduce(function (x, y) { return x + y; }, 0) / a.length; };
      var diff = mean(last) - mean(prev);
      trend = diff > 0.06 ? 1 : diff < -0.06 ? -1 : 0;
    }
    return { stars: avg, tries: st.tries, trend: trend };
  }
  function recordAttempt(key, score, m) {
    var st = data.stats[key] || { tries: 0, recent: [], best: 0, last: 0 };
    if (m && m.presN >= 5 && data.pen.varied) {
      st.pres = (st.pres || []).concat(Math.round(m.presSum / m.presN * 100) / 100).slice(-10);
    }
    st.tries++;
    st.recent.push(Math.round(score * 100) / 100);
    if (st.recent.length > 10) st.recent = st.recent.slice(-10);
    st.best = Math.max(st.best, score);
    st.last = Date.now();
    data.stats[key] = st;
  }

  // ---------------------------------------------------------------- daily totals
  // One small record per day: sessions, turns, the sum of turn stars, writing time,
  // pictures, paper turns, the level, and per character
  // [tries, sum of stars, restarts, wander-offs, "Show me" help, milliseconds,
  //  tries on his own (no demo or help), wrong-way attempts]. The last two are new in 0.7.
  function dayKey(t) {
    var d = new Date(t);
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }
  function dayRec(t) {
    var k = dayKey(t || Date.now()), d = data.days[k];
    if (!d) {
      d = data.days[k] = { sess: 0, turns: 0, st: 0, ms: 0, pics: 0, paper: 0, lv: currentLevel(), c: {} };
      var all = Object.keys(data.days).sort();
      while (all.length > 400) delete data.days[all.shift()];
    }
    return d;
  }

  // ---------------------------------------------------------------- levels
  // Each character has its own step. hist = stars of recent sets at this step.
  function chState(k) {
    if (!data.ch) data.ch = {};
    return data.ch[k] || (data.ch[k] = { lv: 1, hist: [], p: 0, sets: 0, last: 0 });
  }
  // Average step of the characters he has practised (for the Stats chart).
  function currentLevel() {
    var ks = Object.keys(data.ch || {}).filter(function (k) { return data.ch[k].sets > 0; });
    if (!ks.length) return 1;
    return clamp(Math.round(ks.reduce(function (a, k) { return a + data.ch[k].lv; }, 0) / ks.length), 1, LEVELS.length);
  }
  // After a set: the app works out by itself whether this character moves up or down.
  // Pace "steady" (default): 4 full sheets of good boxes for each step. "faster": 2, or one
  // near-perfect sheet done on his own. No limit per day.
  // Down: a sheet under 4 stars, or one that had to be made easier half-way.
  function paceRule() { return S.pace === 'fast' ? { sets: 2 } : { sets: 4 }; }
  // ch.p = progress towards the next step, 0 to 1. Every finished box moves it a little:
  // 8 stars or more adds its share of a sheet, 5 to 7 half of it, under 5 takes a share away.
  // A whole good sheet adds 25% (50% at the faster pace); a whole poor one takes 25%.
  function boxShare(stars, lv) {
    var full = 1 / paceRule().sets;
    return (stars >= 8 ? full : stars >= 5 ? full / 2 : -0.25) / sheetSize(lv);
  }
  function creditBox(set, score) {
    var ch = chState(set.key);
    if (S.levelMode === 'fixed' || set.lv !== ch.lv) return;
    ch.p = clamp((ch.p || 0) + boxShare(starsFor(score), set.lv), 0, 1);
  }
  // Once, after updating from a version that marked too hard and moved only after whole
  // sheets: mark the boxes saved in the log again, so earlier practice counts.
  function creditOldWork() {
    Object.keys(data.ch || {}).forEach(function (k) {
      var ch = data.ch[k], p = 0;
      if (ch.p != null) return;
      LOG.forEach(function (e) {
        if (e.k !== k) return;
        if (e.e === 'sheetDone' && e.moved) p = 0;
        if (e.e !== 'box' || e.lv !== ch.lv) return;
        var sc = e.sc;
        if (LEVELS[e.lv - 1].stage < 3) sc = traceScore(e.sc > 0 ? 0.1 + 0.7 * clamp(1 - e.sc - 0.12 * e.lap - 0.15 * e.help, 0, 1) : 0.8, e.lap, e.help);
        p = clamp(p + boxShare(starsFor(sc), e.lv), 0, 0.95);
      });
      ch.p = Math.max(p, Math.min(0.95, goodSheetsOld(ch.hist || []) / 4));
    });
  }
  function goodSheetsOld(hist) {
    return hist.reduce(function (n, h) { return clamp(n + ((typeof h === 'number' ? h : h.s) >= 8 ? 1 : -1), 0, 4); }, 0);
  }
  creditOldWork();
  // Progress in percent. "next" = how much of the practice for the next step is done;
  // "total" = the whole way, steps 1 to 12, including the part-way bit of this step.
  function progressOf(key) {
    var ch = (data.ch || {})[key];
    if (!ch) return { lv: 1, next: 0, total: 0 };
    var p = S.levelMode === 'fixed' ? 0 : ch.p || 0;
    return { lv: ch.lv, next: Math.round(p * 100), total: (ch.lv - 1 + p) / LEVELS.length * 100 };
  }
  function pctTxt(v) { return (v > 0 && v < 10 ? Math.round(v * 10) / 10 : Math.round(v)) + '%'; }
  function stepMarkText(set) {
    if (S.stepMark === 'off') return '';
    var p = progressOf(set.key), eased = set.lv !== p.lv;
    var t = (/[0-9]/.test(set.key) ? 'Number ' : 'Letter ') + set.key + ': ' + pctTxt(eased ? (set.lv - 1) / LEVELS.length * 100 : p.total) + ' done\nStep ' + set.lv + ' of ' + LEVELS.length;
    // A sheet made easier part-way starts its new step from nothing.
    if (S.levelMode === 'fixed') return t;
    var next = eased ? 0 : p.next;
    return t + ' · ' + next + '% ' + (set.lv < LEVELS.length ? 'to step ' + (set.lv + 1) : 'of the last step');
  }
  function updateMastery(set) {
    var ch = chState(set.key), st = avgStars(set.scores), today = dayKey(Date.now());
    ch.sets++; ch.last = Date.now(); ch.moved = 0; ch.lastSt = Math.round(st * 10) / 10;
    if (S.levelMode === 'fixed') return;
    // At step 1 there is nothing lower to go to: a poor sheet is then just a weak one.
    if (set.eased && set.lv < ch.lv) { ch.moved = set.lv - ch.lv; ch.lv = set.lv; ch.hist = []; ch.p = 0; return; }
    if (st < 4 && ch.lv > 1) { ch.lv--; ch.moved = -1; ch.hist = []; ch.p = 0; return; }
    ch.hist.push({ s: Math.round(st * 10) / 10, d: today });
    if (ch.hist.length > 60) ch.hist = ch.hist.slice(-60);
    var ready = ch.p > 0.999;
    var fast = S.pace === 'fast' && st >= 9.5 && set.own;
    if ((ready || fast) && ch.lv < LEVELS.length) { ch.lv++; ch.moved = 1; ch.hist = []; ch.p = 0; }
  }
  // Level changes wait for the next session, so the screen never changes
  // unexpectedly in the middle of practice.
  function recordTurnForLevel(turnScore) {
    data.levelHist.push(turnScore);
    if (data.levelHist.length > 10) data.levelHist = data.levelHist.slice(-10);
    if (S.levelMode === 'fixed') return;
    var h = data.levelHist;
    if (h.length >= LEVEL_UP.turns && avgStars(h.slice(-LEVEL_UP.turns)) >= LEVEL_UP.stars && data.level < LEVELS.length) {
      data.nextLevel = data.level + 1;
    } else if (h.length >= LEVEL_DOWN.turns && avgStars(h.slice(-LEVEL_DOWN.turns)) < LEVEL_DOWN.stars && data.level > 1) {
      data.nextLevel = data.level - 1;
    } else {
      data.nextLevel = data.level;
    }
  }
  function applyPendingLevel() {
    if (S.levelMode === 'fixed') return;
    if (data.nextLevel && data.nextLevel !== data.level) {
      data.level = data.nextLevel;
      data.levelHist = [];
      save();
    }
  }

  // ---------------------------------------------------------------- rewards
  // One picture per success, from a shuffled deck: no repeats until all have been seen.
  function shuffled(n, avoidFirst) {
    var a = [];
    for (var i = 0; i < n; i++) a.push(i);
    for (var j = n - 1; j > 0; j--) { var k = Math.floor(Math.random() * (j + 1)); var t = a[j]; a[j] = a[k]; a[k] = t; }
    if (avoidFirst !== undefined && a[0] === avoidFirst && n > 1) { a.push(a.shift()); }
    return a;
  }
  // One picture per set. For a letter, the word starts with that letter (a different
  // picture each time until every picture for that letter has been seen). For a number,
  // any picture, shown that many times.
  function nextReward(key) {
    if (!REWARDS.length) return { w: 'Star', src: UI + 'star.svg' };
    var L = key && /[A-Z]/.test(key) ? key : null, pool = [];
    REWARDS.forEach(function (r, i) { if (!L || r.w.charAt(0).toUpperCase() === L) pool.push(i); });
    // A letter with few words of its own (X, Q, Z) also uses words that contain it: box, fox, six.
    if (L && pool.length < 10) REWARDS.forEach(function (r, i) { if (pool.indexOf(i) === -1 && r.w.toUpperCase().indexOf(L) !== -1 && pool.length < 14) pool.push(i); });
    if (!pool.length) REWARDS.forEach(function (r, i) { pool.push(i); });
    if (!data.decks) data.decks = {};
    var dk = L || '#', deck = data.decks[dk];
    if (!deck || deck.n !== pool.length || deck.pos >= deck.order.length) {
      var last = deck && deck.order.length ? deck.order[deck.order.length - 1] : -1, order = pool.slice();
      for (var i = order.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = order[i]; order[i] = order[j]; order[j] = t; }
      if (order.length > 1 && order[0] === last) { order.push(order.shift()); }
      deck = data.decks[dk] = { n: pool.length, order: order, pos: 0 };
    }
    var r = REWARDS[deck.order[deck.pos++]];
    data.rewardPos = (data.rewardPos || 0) + 1;
    save();
    return { w: r.w, src: PIC + r.p + '.webp', count: key && /[1-9]/.test(key) ? +key : 1, num: key && /[1-9]/.test(key) ? key : null };
  }

  // ---------------------------------------------------------------- screens
  var $ = function (id) { return document.getElementById(id); };
  var current = 'home';
  function show(name) {
    current = name;
    var screens = document.querySelectorAll('.screen');
    for (var i = 0; i < screens.length; i++) screens[i].hidden = screens[i].dataset.screen !== name;
    if (name !== 'reward' && name !== 'trace') stopSpeech();
    if (name === 'home') renderHome();
    if (name === 'trace') { layout(); startLoop(); }
    if (name === 'parent') renderParent();
  }
  function applyCalm() { document.documentElement.classList.toggle('calm', S.calm === 'on'); }

  // Press-and-hold buttons keep little hands from leaving by accident.
  function holdButton(el, ms, onDone) {
    var t0 = 0, raf = 0, active = false;
    function set(p) { el.style.setProperty('--p', p); }
    function tick() {
      var p = Math.min(1, (performance.now() - t0) / ms);
      set(p);
      if (p >= 1) { active = false; set(0); onDone(); return; }
      raf = requestAnimationFrame(tick);
    }
    el.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      active = true; t0 = performance.now();
      try { el.setPointerCapture(e.pointerId); } catch (err) {}
      raf = requestAnimationFrame(tick);
    });
    function cancel() { if (!active) return; active = false; cancelAnimationFrame(raf); set(0); }
    el.addEventListener('pointerup', cancel);
    el.addEventListener('pointercancel', cancel);
    el.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    el.addEventListener('click', function (e) { if (e.detail === 0) onDone(); }); // keyboard users
  }

  // ---------------------------------------------------------------- home
  function renderHome() {
    var name = (S.name || '').trim();
    $('greeting').textContent = name ? 'Hi ' + name + '!' : 'Hi there!';
  }

  // ---------------------------------------------------------------- session
  var session = null;
  function setKeys() { return (SETS[S.set] || SETS.numbers).keys.slice(); }
  // Step by step: numbers come in developmental order, by the strokes they need: a straight
  // line (1), then circles and curves (9 3 6, with 9 and 6 kept apart because they look
  // alike), then slanted lines (7 2), then two-stroke numbers (5 4), and the crossing 8 last.
  // Letters: straight lines, then curves, then diagonals. He starts with two, and the next
  // one is added between sessions once every current one averages 7 stars or more.
  // Numbers and letters mixed, by the strokes they need: straight lines first (1 L T I),
  // then curves, then slanted lines, and the crossing shapes last.
  var MERGED = ['1', 'L', 'T', 'I', '9', '3', 'E', 'F', 'H', '6', 'O', 'C', '7', '2', 'U', 'D', '5', '4', 'P', 'B', 'J', 'G', 'S', 'Q', '8', 'R', 'V', 'A', 'N', 'M', 'K', 'W', 'X', 'Y', 'Z'];
  function introOrder() {
    var keys = setKeys(), out = MERGED.filter(function (k) { return keys.indexOf(k) !== -1; });
    keys.forEach(function (k) { if (out.indexOf(k) === -1) out.push(k); });
    return out;
  }
  function readyKey(k) { var r = rating(k); return !!r && r.tries >= 3 && r.stars >= 7; }
  // He starts with three characters; more join between sessions (see maybeUnlock).
  function stepCount() {
    var order = introOrder();
    if (!data.introN) data.introN = 3;
    return Math.min(data.introN, order.length);
  }
  function practiceKeys() { return introOrder().slice(0, stepCount()); }
  function maybeUnlock() {
    var order = introOrder(), n = stepCount();
    // A new character joins when every current one has had at least 3 sets and fewer
    // than 5 are still on the early tracing steps, so there is variety without overload.
    var cur = order.slice(0, n);
    var early = cur.filter(function (k) { return chState(k).lv < 4; }).length;
    var practised = cur.every(function (k) { return chState(k).sets >= 3; });
    if (practised && early < 5 && n < order.length) data.introN = n + 1;
  }
  // Which characters to practise this session: more of the ones on low steps, new ones,
  // and ones not seen for a few days; never the same one twice in a row.
  function chooseKeys(nSets) {
    var keys = practiceKeys(), out = [], now = Date.now();
    for (var s = 0; s < nSets; s++) {
      var w = keys.map(function (k) {
        var ch = chState(k);
        var x = 1 + (LEVELS.length - ch.lv) / 3 + (ch.sets ? 0 : 3) + Math.min(7, (now - (ch.last || 0)) / 864e5) / 2;
        if (out.indexOf(k) !== -1) x *= 0.02;
        if (keys.length > 1 && out[out.length - 1] === k) x = 0;
        return x;
      });
      var sum = w.reduce(function (a, b) { return a + b; }, 0), r = Math.random() * sum, i = 0;
      for (; i < keys.length - 1; i++) { r -= w[i]; if (r <= 0) break; }
      out.push(keys[i]);
    }
    return out;
  }
  function pickChars(total) {
    var keys = setKeys(), q = [], i;
    if (S.order === 'shuffle') {
      var bag = [];
      while (q.length < total) {
        if (!bag.length) bag = keys.slice().sort(function () { return Math.random() - 0.5; });
        var k = bag.shift();
        if (q.length && q[q.length - 1] === k && keys.length > 1) { bag.push(k); continue; }
        q.push(k);
      }
    } else if (S.order === 'weak' || S.order === 'steps') {
      // More turns on the characters with the fewest stars; untried ones count as weak.
      // Step by step: only the ones introduced so far, with extra turns on the newest
      // (mixed in with the ones he already knows).
      if (S.order === 'steps') keys = practiceKeys();
      var newest = keys[keys.length - 1];
      var weights = keys.map(function (k) {
        var r = rating(k), w = r ? Math.pow((12 - r.stars) / 2, 2) : 16;
        return S.order === 'steps' && k === newest && (!r || r.tries < 10) ? Math.max(w, 9) : w;
      });
      while (q.length < total) {
        var sum = weights.reduce(function (a, b) { return a + b; }, 0), x = Math.random() * sum;
        for (i = 0; i < keys.length; i++) { x -= weights[i]; if (x <= 0) break; }
        var pick = keys[Math.min(i, keys.length - 1)];
        if (q.length && q[q.length - 1] === pick && keys.length > 1) continue;
        q.push(pick);
      }
    } else {
      var c = (data.cursor[S.set] || 0) % keys.length;
      for (i = 0; i < total; i++) q.push(keys[(c + i) % keys.length]);
      data.cursor[S.set] = (c + total) % keys.length;
    }
    return q;
  }
  // A sheet: like a notebook page, a row of models on top and rows of three boxes below.
  // It starts at 6 writes (2 rows) and grows to 9 and then 12 (4 rows) as his step rises.
  function sheetSize(lv) {
    if (S.sheetSize && S.sheetSize !== 'auto') return parseInt(S.sheetSize, 10) || 6;
    return lv <= 4 ? 6 : lv <= 8 ? 9 : 12;
  }
  // A session is a few sheets. A sheet is all writes of ONE character, then one picture.
  function startSession() {
    unlockSpeech();
    maybeUnlock();
    var nSets = parseInt(S.turns, 10) || 3;
    session = {
      sets: chooseKeys(nSets).map(function (k) { var lv = chState(k).lv; return { key: k, lv: lv, R: sheetSize(lv), done: 0, scores: [], own: true, poor: 0, eased: false }; }),
      si: 0, doneTurn: false, turnScores: [], own: []
    };
    dayRec().sess++;
    log('session', { sets: session.sets.map(function (x) { return x.key + ':' + x.lv + ':' + x.R; }) });
    save();
    startTurn();
  }
  // On the writing screen: one dot per write in this set. Elsewhere: one star per set.
  function renderStars(el, writes) {
    el.innerHTML = '';
    var set = session.sets && session.sets[session.si];
    var n = writes && set ? set.R : (session.sets ? session.sets.length : 1);
    for (var i = 0; i < n; i++) {
      var li = document.createElement('li'), on;
      if (writes && set) { on = i < set.done; li.className = on ? 'on' : (i === set.done ? 'now' : ''); }
      else {
        on = i < session.si || (i === session.si && session.doneTurn);
        li.className = on ? 'on' + (session.own && session.own[i] ? ' super' : '') : (i === session.si ? 'now' : '');
      }
      li.innerHTML = '<img src="' + UI + 'star.svg" alt="">';
      el.appendChild(li);
    }
  }

  // ---------------------------------------------------------------- tracing
  var T = null;
  var canvas = $('trace-canvas'), ctx = canvas.getContext('2d');
  var geo = { w: 600, h: 400, dpr: 1, cells: [] };

  function newChar(key, L) {
    return {
      key: key,
      strokes: SHAPES[key].strokes.map(function (s) { return resample(s, 1); }),
      si: 0, prog: 0, done: false,
      free: L.guide === 'free' || L.guide === 'memory', ink: [], assist: false, evalTimer: null,
      m: { devSum: 0, devN: 0, lapses: 0, helps: 0, shown: 0, wrongWay: 0, t0: 0, presSum: 0, presN: 0 }
    };
  }
  function startTurn() {
    var set = session.sets[session.si];
    var L = LEVELS[set.lv - 1], keys = [];
    for (var q = 0; q < set.R - set.done; q++) keys.push(set.key);
    session.doneTurn = false;
    T = {
      L: L, lv: set.lv, chars: keys.map(function (k) { return newChar(k, L); }), ci: 0,
      tracking: false, downId: null, downType: '', done: false, glowAt: 0,
      lastProgressAt: performance.now(), demo: null, finger: null, hover: null, nudgeAt: 0, t0: performance.now(), sheet: true
    };
    T.chars[0].m.t0 = performance.now();
    $('trace-label').textContent = L.guide === 'memory' ? 'Listen and write' :
      (L.guide === 'free' ? 'Write ' : /[0-9]/.test(set.key) ? 'Number ' : 'Letter ') + set.key;
    $('btn-hear').hidden = L.guide !== 'memory';
    T.labelText = $('trace-label').textContent;
    // A quiet watermark for the grown-up: which step this character is on.
    $('step-mark').textContent = stepMarkText(set);
    renderStars($('stars-trace'), true);
    show('trace');
    log('sheet', { k: set.key, lv: set.lv, boxes: keys.length, px: geo.cells[0] ? Math.round(geo.cells[0].s) : 0, tol: r1(tolUnits()), guide: L.guide });
    beginChar(450);
  }
  function cur() { return T.chars[T.ci]; }
  // "Show me" fades (time delay). It plays straight away the first two times he meets a
  // character at a stage, and at Levels 1-3. Later he gets a few seconds to start on his
  // own before it plays (3 s at Levels 4-9, 5 s at 10-17). From Level 18 it plays only
  // when he taps "Show me", is stuck for 7 seconds, or after 3 restarts.
  // Returns the wait in ms, or null for no automatic demo.
  function autoDemoDelay(c) {
    if (S.demo === 'off') return null;
    if (S.demo === 'on') return 0;
    var g = T.L.guide, st = data.stats[c.key];
    var seen = st && st.stage ? st.stage[T.L.stage] || 0 : 0;
    if (seen < 2 || g === 'strong') return 0;
    if (g === 'medium') return 3000;
    if (g === 'light' || g === 'dotted') return 5000;
    return null;
  }
  function autoDemo(c, after) {
    var dl = autoDemoDelay(c), ci = T.ci, si = c.si;
    if (dl == null) return;
    setTimeout(function () {
      if (!T || T.done || T.tracking || T.demo || T.ci !== ci || cur() !== c || c.done || c.si !== si || c.prog > 0 || (c.free && !c.assist && c.ink.length)) return;
      c.m.shown++;
      playDemo(false);
    }, after + dl);
  }
  function beginChar(delay) {
    var c = cur(), key = c.key, ci = T.ci;
    sayName(key);
    if (T.L.guide === 'memory') {
      // No model: he hears the number. Without voice, show a quantity cue (●●●) for numbers.
      if (S.voice === 'off' || !hasTTS) $('trace-label').textContent = /[0-9]/.test(key) ? 'Write \u25CF'.replace('\u25CF', new Array(+key + 1).join('\u25CF')) : 'Write ' + key;
      return;
    }
    autoDemo(c, delay || 450);
  }

  function layout() {
    var wrap = $('canvas-wrap').getBoundingClientRect();
    var w = Math.max(260, Math.floor(wrap.width)), h = Math.max(220, Math.floor(wrap.height));
    var dpr = Math.min(window.devicePixelRatio || 1, 3);
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    geo.w = w; geo.h = h; geo.dpr = dpr;
    if (!T) return;
    if (T.sheet) { layoutSheet(w, h); return; }
    var n = T.chars.length, pad = Math.min(w, h) * 0.05, gap = h * 0.06;
    geo.sheet = null; geo.modelCells = [];
    var mS = T.L.model ? Math.min((h - 2 * pad) * 0.5, w * 0.2) : 0;
    var left = pad + (mS ? mS + gap : 0), availW = w - left - pad;
    var sMax = T.L.mm ? T.L.mm * MMPX / 0.8 : T.L.size * (h - 2 * pad);
    var s = Math.min(sMax, (availW - gap * (n - 1)) / n, h - 2 * pad);
    var total = n * s + (n - 1) * gap;
    var x0 = left + (availW - total) / 2, y0 = (h - s) / 2;
    geo.model = mS ? { x: pad, y: (h - mS) / 2, s: mS } : null;
    geo.cells = [];
    for (var i = 0; i < n; i++) geo.cells.push({ x: x0 + i * (s + gap), y: y0, s: s });
  }
  // Notebook sheet: an optional row of three models on top, then rows of three boxes.
  function layoutSheet(w, h) {
    var n = T.chars.length, cols = 3, rows = Math.ceil(n / cols), model = T.L.guide !== 'memory';
    var allRows = rows + (model ? 1 : 0), padX = w * 0.04, padY = h * 0.035;
    var colW = (w - 2 * padX) / cols, rowH = (h - 2 * padY) / allRows;
    var s = Math.min(colW * 0.62, rowH * 0.8);
    geo.sheet = { x0: padX, x1: w - padX, y0: padY, colW: colW, rowH: rowH, rows: allRows, cols: cols, s: s };
    geo.modelCells = [];
    geo.cells = [];
    for (var r = 0; r < allRows; r++) for (var c = 0; c < cols; c++) {
      var cell = { x: padX + c * colW + (colW - s) / 2, y: padY + r * rowH + (rowH - s) / 2, s: s };
      if (model && r === 0) geo.modelCells.push(cell); else if (geo.cells.length < n) geo.cells.push(cell);
    }
    geo.model = model ? geo.modelCells[0] : null;
  }
  window.addEventListener('resize', function () { if (current === 'trace') layout(); });

  function toUnits(e, ci) {
    var r = canvas.getBoundingClientRect(), c = geo.cells[ci];
    return [(e.clientX - r.left - c.x) * 100 / c.s, (e.clientY - r.top - c.y) * 100 / c.s];
  }
  // Half the road's width in character units; never thinner than about 10 px each side.
  function tolUnits() { var c = geo.cells[T.ci] || geo.cells[0]; return Math.max(T.L.tol, c ? 1000 / c.s : 0); }
  // How far the pen is from the nearest part of the whole character's outline.
  function outlineDist(c, p) {
    var best = Infinity;
    for (var k = 0; k < c.strokes.length; k++) {
      var P = c.strokes[k].pts;
      for (var i = 0; i < P.length; i += 2) { var d = dist(p, P[i]); if (d < best) best = d; }
    }
    return best;
  }
  function startTolUnits() {
    var c = geo.cells[T.ci];
    return Math.max(tolUnits() * 1.35, 12, 26 * 100 / c.s); // never smaller than ~26 px
  }

  function playDemo(isHelp) {
    if (!T || T.done) return;
    var c = cur(), st = c.strokes[c.si];
    if (isHelp) c.m.helps++;
    log('demo', { ci: T.ci, k: c.key, asked: isHelp ? 1 : 0 });
    if (c.free && !c.assist) {
      var tot = c.strokes.reduce(function (a, s) { return a + s.len; }, 0);
      T.demo = { model: !!T.L.model, cell: !T.L.model, ci: T.ci, t0: performance.now(), dur: Math.max(900, tot * 12) };
      return;
    }
    T.demo = { ci: T.ci, si: c.si, from: c.prog, t0: performance.now(), dur: Math.max(700, (st.len - c.prog) * 14) };
  }

  // Stylus first: while the pen is in use, fingers and the resting palm are ignored.
  var lastPenAt = -1e9, penDown = false;
  function palmBlocked(e) {
    return S.palm === 'on' && e.pointerType === 'touch' && (penDown || performance.now() - lastPenAt < 5000);
  }

  // Palm guard for simple styluses (they look like a finger to the tablet).
  // 1) Size: a palm's contact is much bigger than a pen tip. The limit adapts to
  //    the touches that actually write, and never drops below a child's finger.
  // 2) Take-over: a touch that is not writing (e.g. a resting palm) gives way
  //    to the next touch, so the pen is never locked out.
  var contactSizes = (data.pen && data.pen.sizes) ? data.pen.sizes.slice() : [];
  function contactSize(e) {
    var s = Math.max(e.width || 0, e.height || 0);
    return s > 1.5 ? s : 0; // 0 = this tablet does not report touch size
  }
  function palmLimit() {
    // Until the app has seen a few real writing touches it does not guess: an early guess
    // (80 px) could mistake a stylus for a palm, so the pen did nothing in the first box.
    if (contactSizes.length < 3) return Infinity;
    var a = contactSizes.slice().sort(function (x, y) { return x - y; });
    return clamp(a[Math.floor(a.length / 2)] * 3, 70, 170);
  }
  function looksLikePalm(e) {
    if (S.palm !== 'on' || e.pointerType !== 'touch') return false;
    var s = contactSize(e);
    if (!(s > 0 && s > palmLimit())) return false;
    // A touch that lands right on the start dot is the pen, whatever its size.
    if (T && !T.tracking && !T.done && geo.cells[T.ci]) {
      var c = cur(), p = toUnits(e, T.ci);
      if (c.free && !c.assist ? inCell(p) && !c.ink.length && dist(p, c.strokes[0].pts[0]) < 18 : dist(p, pointAt(c.strokes[c.si], c.prog)) <= startTolUnits()) return false;
    }
    return true;
  }
  function noteWritingSize(e) {
    var s = contactSize(e);
    if (!s || e.pointerType !== 'touch') return;
    contactSizes.push(Math.round(s));
    if (contactSizes.length > 15) contactSizes.shift();
    data.pen.sizes = contactSizes.slice();
  }
  function canTakeOver(e) {
    if (S.palm !== 'on') return e.pointerType === 'pen' && T.downType !== 'pen';
    if (e.pointerType === 'pen' && T.downType !== 'pen') return true;
    if (!T.tracking) return true;
    var c = cur();
    if (c.free && !c.assist) { var s = c.ink[c.ink.length - 1]; if (s && pLen([s]) < 6) return true; }
    return false;
  }
  function dropHolder() {
    var c = cur();
    if (T.tracking && c.free && !c.assist) c.ink.pop(); // remove the resting hand's tiny mark
    T.tracking = false; T.downId = null;
  }

  canvas.addEventListener('pointerdown', function (e) {
    if (!T || T.done) return;
    if (e.pointerType === 'pen') { penDown = true; lastPenAt = performance.now(); }
    var dl = { ci: T.ci, pt: e.pointerType, sz: Math.round(contactSize(e)), pr: r1(e.pressure || 0), lim: isFinite(palmLimit()) ? palmLimit() : 0 };
    if (palmBlocked(e)) { dl.r = 'ignored: finger while pen in use'; log('down', dl); return; }
    if (looksLikePalm(e)) { dl.r = 'ignored: palm-sized'; log('down', dl); return; }
    if (T.downId !== null && T.downId !== e.pointerId) {
      if (!canTakeOver(e)) { dl.r = 'ignored: another touch is writing'; log('down', dl); return; }
      dropHolder(); dl.took = 1;
    }
    e.preventDefault();
    audio();
    T.downId = e.pointerId; T.downType = e.pointerType;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    var p = toUnits(e, T.ci);
    T.finger = p; T.hover = null;
    if (cur().free && !cur().assist) { freeDown(e, p); if (T.tracking) noteWritingSize(e); notePressure(e); dl.r = T.tracking ? 'writing' : 'outside the box'; log('down', dl); return; }
    if (!tryPickUp(p)) { T.nudgeAt = performance.now(); dl.r = 'not on the start dot'; dl.d = Math.round(dist(p, pointAt(cur().strokes[cur().si], cur().prog))); } // gently point at where to start; no error sound
    else { noteWritingSize(e); dl.r = 'writing'; }
    log('down', dl);
    rawPoint(cur(), p, e);
    notePressure(e);
  });
  canvas.addEventListener('pointermove', function (e) {
    if (!T || T.done) return;
    if (e.pointerType === 'pen') lastPenAt = performance.now();
    if (e.pointerId !== T.downId) {
      if (e.pointerType === 'pen' && T.downId === null) T.hover = toUnits(e, T.ci); // pen hovering above the screen
      return;
    }
    var evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
    if (!evs.length) evs = [e];
    for (var i = 0; i < evs.length && !T.done && T.downId !== null; i++) {
      var p = toUnits(evs[i], T.ci);
      T.finger = p;
      if (cur().free && !cur().assist) { if (T.tracking) freeMove(evs[i], p); }
      else if (T.tracking) advance(p); else tryPickUp(p);
      if (T.ci < T.chars.length) rawPoint(T.chars[T.ci], p, evs[i]);
      notePressure(evs[i]);
    }
  });
  function release(e) {
    if (e.pointerType === 'pen') { penDown = false; lastPenAt = performance.now(); }
    if (!T || e.pointerId !== T.downId) return;
    var c = cur(), wasFree = T.tracking && c.free && !c.assist && !T.done;
    T.chars.forEach(function (ch) { ch.rawOpen = false; });
    var midStroke = T.tracking && !wasFree && !T.done && c.prog > 3 && c.prog < c.strokes[c.si].len - 3;
    T.tracking = false; T.downId = null; T.finger = null;
    if (wasFree) freeUp();
    if (midStroke && S.restart !== 'off') {
      // A quick bounce of the pen is forgiven; a real lift starts again.
      clearTimeout(T.liftTimer);
      T.liftTimer = setTimeout(function () {
        if (T && cur() === c && !T.tracking && !c.done && c.prog > 3) { c.m.lapses++; restartChar(c, 'lift'); }
      }, 300);
    }
  }
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', function (e) { if (T) log('cancel', { ci: T.ci, pt: e.pointerType, mine: e.pointerId === T.downId ? 1 : 0 }); release(e); });
  canvas.addEventListener('pointerleave', function (e) { if (T && e.pointerType === 'pen' && T.downId === null) T.hover = null; });

  // Pen pressure (0..1), reported by active styluses such as the Lenovo Tab Pen.
  // A passive rubber-tip stylus acts like a finger and reports no pressure.
  function notePressure(ev) {
    if (ev.pointerType !== 'pen' || !T || !T.tracking || T.done) return;
    if (!data.pen.seen) { data.pen.seen = true; save(); }
    var pr = ev.pressure;
    if (!(pr > 0)) return;
    if (!data.pen.varied && Math.abs(pr - 0.5) > 0.01 && pr < 1) { data.pen.varied = true; save(); }
    var m = cur().m;
    m.presSum += pr; m.presN++;
  }
  function pressureWord(v) { return v < 0.2 ? 'light' : v > 0.65 ? 'pressing hard' : 'comfortable'; }

  function tryPickUp(p) {
    var c = cur();
    var head = pointAt(c.strokes[c.si], c.prog);
    if (dist(p, head) > startTolUnits()) return false;
    clearTimeout(T.liftTimer);
    T.tracking = true;
    T.demo = null;
    if (T.labelText !== undefined && $('trace-label').textContent !== T.labelText && !c.assist) $('trace-label').textContent = T.labelText;
    if (!c.m.t0) c.m.t0 = performance.now();
    advance(p);
    return true;
  }

  // Lifting the pen or leaving the path mid-stroke starts the number again from the
  // green dot (or just that stroke, per the grown-ups setting). No buzzer: the ink
  // fades and the dot pulses. After 3 restarts on one number, "Show me" plays and
  // only the current stroke restarts, so he can always finish.
  function restartChar(c, why) {
    if (S.restart === 'off' || !T || c.done) return;
    c.restarts = (c.restarts || 0) + 1;
    var scope = S.restart === 'stroke' || c.restarts > 3 ? 'stroke' : 'number';
    log('restart', { ci: T.chars.indexOf(c), k: c.key, why: why || 'lift', scope: scope, si: c.si, prog: Math.round(c.prog), n: c.restarts });
    var segs = [];
    if (scope === 'number') for (var i = 0; i < c.si; i++) segs.push([i, c.strokes[i].len]);
    if (c.prog > 0) segs.push([c.si, c.prog]);
    T.fade = { ci: T.chars.indexOf(c), segs: segs, t0: performance.now() };
    if (scope === 'number') { c.si = 0; c.raw = []; c.m.devSum = 0; c.m.devN = 0; } else if (c.raw && c.raw.length) c.raw.pop();
    c.rawOpen = false;
    c.prog = 0;
    T.tracking = false;
    T.nudgeAt = performance.now();
    T.lastProgressAt = performance.now();
    if (!c.assist) $('trace-label').textContent = 'Start again from the green dot';
    if (!c.assist && why === 'outside') $('trace-label').textContent = 'Stay on the road. Start again from the green dot';
    if (!T.saidRestart && S.voice !== 'off') { T.saidRestart = true; stopSpeech(); speak(why === 'outside' ? 'Stay on the road. Again, from the green dot' : 'Again, from the green dot'); }
    if (c.restarts === 3) setTimeout(function () { if (T && cur() === c && !T.tracking) playDemo(true); }, 600);
  }

  // What his pen really did while tracing (the blue ink snaps to the path). Shown in
  // pencil grey once the box is finished, so grown-ups can see how he actually writes.
  function rawPoint(c, p, e) {
    if (!c || c.done || (c.free && !c.assist) || !T.tracking) return;
    c.raw = c.raw || [];
    if (!c.rawOpen) { c.raw.push([]); c.rawOpen = true; }
    var s = c.raw[c.raw.length - 1], last = s[s.length - 1];
    if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) >= 0.6) s.push([p[0], p[1], pressOf(e)]);
  }
  function advance(p) {
    var c = cur(), st = c.strokes[c.si];
    var tol = tolUnits();
    var i0 = idxAt(st, c.prog - 4), i1 = Math.min(st.pts.length - 1, idxAt(st, c.prog + 22) + 1);
    var best = -1, bd = Infinity;
    for (var i = i0; i <= i1; i++) {
      var d = dist(p, st.pts[i]);
      if (d < bd) { bd = d; best = i; }
    }
    T.finger = p;
    // Strict (default): the moment the pen leaves the road he sees, the character starts
    // again. Gentle: only when it goes far off (the earlier behaviour).
    var off = S.outside === 'gentle' ? bd > tol * 2.2 : outlineDist(c, p) > tol + 1.5;
    if (off) {
      if (c.prog <= 3 && S.outside !== 'gentle') return; // still settling onto the start
      T.tracking = false; c.m.lapses++;
      if (S.restart !== 'off' && c.prog > 3) restartChar(c, 'outside');
      else log('outside', { ci: T.ci, k: c.key, kept: 1 });
      return;
    }
    c.m.devSum += Math.min(bd, tol); c.m.devN++;
    if (bd <= tol) {
      var s = st.cum[best];
      if (s > c.prog) { c.prog = s; T.lastProgressAt = performance.now(); }
      if (c.prog >= st.len - 3) completeStroke(p);
    }
  }

  // ---------------------------------------------------------------- free writing
  function pressOf(e) { return e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : 0.5; }
  function inCell(p) { return p[0] > -25 && p[0] < 125 && p[1] > -25 && p[1] < 125; }
  function freeDown(e, p) {
    var c = cur();
    if (!inCell(p)) { T.nudgeAt = performance.now(); return; }
    clearTimeout(c.evalTimer); c.evalTimer = null;
    T.demo = null;
    if (!c.m.t0) c.m.t0 = performance.now();
    c.ink.push([[p[0], p[1], pressOf(e)]]);
    T.tracking = true; T.lastProgressAt = performance.now();
  }
  function freeMove(e, p) {
    var c = cur(), s = c.ink[c.ink.length - 1];
    if (!s) return;
    var last = s[s.length - 1];
    if (Math.hypot(p[0] - last[0], p[1] - last[1]) < 0.6) return;
    s.push([p[0], p[1], pressOf(e)]);
    T.lastProgressAt = performance.now();
  }
  function freeUp() {
    var c = cur(), need = c.strokes.reduce(function (a, s) { return a + s.len; }, 0) * 0.45;
    if (pLen(c.ink) >= need) c.evalTimer = setTimeout(function () { evaluateFree(c); }, 1000);
  }
  // Checks the shape once he pauses. Recognised: success. Not recognised: the path
  // appears and he traces it, so every turn still ends in success (errorless).
  var lastEval = null;
  function evaluateFree(c) {
    if (!T || cur() !== c || c.done || T.tracking) return;
    var strokes = c.ink.map(function (s) { return s.map(function (p) { return [p[0], p[1]]; }); }).filter(function (s) { return s.length > 1; });
    if (!strokes.length) return;
    var cand = pCloud(strokes), dT = pMatch(cand, tpl(c.key)), best = Infinity;
    setKeys().forEach(function (k) { if (k !== c.key) best = Math.min(best, pMatch(cand, tpl(k))); });
    var b = bbox(strokes), hgt = b.maxy - b.miny, big = Math.max(hgt, b.maxx - b.minx);
    // A little stricter than before (was 1.6), now that he has some control.
    var ok = dT <= 1.45 && dT <= best * 1.15 && big >= 22;
    var form = ok ? formationCheck(c, strokes, cand, dT) : null;
    lastEval = { key: c.key, dT: dT, best: best, ok: ok, form: form };
    log('check', { ci: T.ci, k: c.key, ok: ok ? 1 : 0, dT: r1(dT), other: isFinite(best) ? r1(best) : 0, size: Math.round(big), issue: form && form.issue ? form.issue : '' });
    if (form && form.issue) c.m.wrongWay = (c.m.wrongWay || 0) + 1;
    if (ok && !form.issue) {
      var inLines = 0, total = 0;
      strokes.forEach(function (s) { s.forEach(function (p) { total++; if (p[1] >= 0 && p[1] <= 100) inLines++; }); });
      var shape = clamp(1 - (dT - 0.5) / 1.1, 0, 1), size = clamp(1 - Math.abs(hgt - 80) / 80, 0, 1);
      c.m.free = { shape: Math.round(shape * 100) / 100, size: Math.round(size * 100) / 100 };
      finishChar(c, clamp(0.6 * shape + 0.2 * size + 0.2 * (inLines / total) - 0.15 * c.m.helps, 0, 1));
    } else {
      c.assist = true; c.m.helps++;
      c.si = 0; c.prog = 0;
      T.lastProgressAt = performance.now();
      $('trace-label').textContent = "Let's trace it together";
      if (S.voice !== 'off') { stopSpeech(); speak("Let's trace it together"); }
      if (S.demo !== 'off') setTimeout(function () { if (T && cur() === c && !T.tracking) playDemo(false); }, 900);
    }
  }

  function finishChar(c, score) {
    c.si = c.strokes.length - 1;
    c.done = true;
    c.score = score;
    recordAttempt(c.key, c.score, c.m);
    var stt = data.stats[c.key];
    stt.stage = stt.stage || {};
    stt.stage[T.L.stage] = (stt.stage[T.L.stage] || 0) + 1;
    var set = session.sets && session.sets[session.si];
    log('box', { ci: T.ci, k: c.key, lv: T.lv, st: starsFor(score), sc: Math.round(score * 100) / 100, re: c.restarts || 0, lap: c.m.lapses, help: c.m.helps, demo: c.m.shown, assist: c.assist ? 1 : 0, wrong: c.m.wrongWay || 0,
      ms: Math.round(performance.now() - (c.m.t0 || performance.now())), pt: T.downType || '', tr: traceText(c.raw && c.raw.length && (!c.free || c.assist) ? c.raw : c.ink) });
    if (set) {
      set.scores.push(score); set.done++;
      creditBox(set, score);
      if (c.m.shown || c.m.helps || c.assist) set.own = false;
      if (starsFor(score) <= 3 || c.assist || (c.restarts || 0) >= 3) set.poor++;
      // Keeping it fun: two hard writes on one sheet (very low stars, needed the path, or
      // three restarts) and it gets easier straight away; the sheet ends after one more box.
      if (!set.eased && set.poor >= 2 && set.done < set.R) {
        set.eased = true;
        set.R = set.done + 1;
        log('eased', { k: set.key, lv: set.lv, after: set.done });
        if (set.lv > 1 && S.levelMode !== 'fixed') {
          set.lv--; T.L = LEVELS[set.lv - 1]; T.lv = set.lv;
          if (T.ci + 1 < T.chars.length) T.chars[T.ci + 1] = newChar(set.key, T.L);
          $('step-mark').textContent = stepMarkText(set);
        }
      }
      $('step-mark').textContent = stepMarkText(set);
      renderStars($('stars-trace'), true);
    }
    var dc = dayRec(), a = dc.c[c.key] || (dc.c[c.key] = [0, 0, 0, 0, 0, 0, 0, 0]);
    while (a.length < 8) a.push(0);
    a[0]++; a[1] += starsFor(score); a[2] += c.restarts || 0; a[3] += c.m.lapses; a[4] += c.m.helps;
    a[5] += Math.min(300000, Math.round(performance.now() - (c.m.t0 || performance.now())));
    a[6] += !c.m.shown && !c.m.helps && !c.assist ? 1 : 0;   // on his own: no demo, no help
    a[7] += c.m.wrongWay || 0;                                 // started wrong, backwards or mirrored
    T.tracking = false;
    if (T.ci < T.chars.length - 1 && !(set && set.done >= set.R)) {
      chime('char');
      T.ci++;
      T.demo = null;
      T.lastProgressAt = performance.now();
      cur().m.t0 = performance.now();
      save();
      beginChar(500);
      return;
    }
    T.done = true; T.glowAt = performance.now();
    chime('turn');
    turnDone();
  }

  function completeStroke(p) {
    var c = cur(), st = c.strokes[c.si];
    c.prog = st.len;
    c.si++;
    if (c.si < c.strokes.length) {
      chime('stroke');
      c.prog = 0;
      T.lastProgressAt = performance.now();
      var keepGoing = T.tracking && dist(p, c.strokes[c.si].pts[0]) <= startTolUnits();
      if (!keepGoing) {
        T.tracking = false;
        autoDemo(c, 350);
      }
      return;
    }
    // Character finished. Traced after a free-writing attempt counts as help (at most 5 of 10 stars).
    var sc = scoreAttempt(c.m, tolUnits());
    finishChar(c, c.assist ? Math.min(sc * 0.6, 0.55) : sc);
  }

  // Spoken praise the moment a turn is finished, before the picture's word. A turn with
  // no "Show me" and no help gets "All by yourself!" and a super star in his star row
  // (differential reinforcement of independent work). Still exactly one picture.
  var PRAISE = ['Well done!', 'Great writing!', 'You did it!'], praiseN = 0, praiseP = Promise.resolve();
  function praise(own) {
    if (S.voice === 'off' || !hasTTS) return Promise.resolve();
    stopSpeech();
    return speak(own ? 'All by yourself!' : PRAISE[praiseN++ % PRAISE.length]);
  }
  function turnDone() {
    var set = session.sets[session.si];
    var sum = 0, done = T.chars.filter(function (c) { return c.done; });
    done.forEach(function (c) { sum += c.score; });
    var turnScore = sum / Math.max(1, done.length);
    session.turnScores.push(turnScore);
    var dd = dayRec();
    dd.turns++; dd.st += starsFor(turnScore);
    dd.ms += Math.min(900000, Math.round(performance.now() - T.t0));
    if (set.done < set.R) {
      save();
      setTimeout(function () { if (current === 'trace' && session.sets && session.sets[session.si] === set) startTurn(); }, 900);
      return;
    }
    // The set is finished: praise, work out his next step for this character, one picture.
    session.own[session.si] = set.own;
    T.own = set.own;
    praiseP = praise(set.own);
    updateMastery(set);
    log('sheetDone', { k: set.key, lv: set.lv, boxes: set.done, stars: r1(avgStars(set.scores)), own: set.own ? 1 : 0, eased: set.eased ? 1 : 0, moved: chState(set.key).moved || 0, now: chState(set.key).lv });
    dd.lv = currentLevel();
    save();
    setTimeout(function () { showReward(set.key); }, 750);
  }

  // Drawing ---------------------------------------------------------------
  var C = { paper: '#FFFFFF', lines: '#EFE9DE', base: '#E2D9C9', track: '#ECE5D8', ink: '#4263EB', start: '#2F9E6B', arrow: '#B7AC98', ghost: '#F08C00' };

  function polyline(st, from, to) {
    var i0 = idxAt(st, from), i1 = idxAt(st, to);
    var a = pointAt(st, from);
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    for (var i = i0 + 1; i <= i1; i++) ctx.lineTo(st.pts[i][0], st.pts[i][1]);
    var b = pointAt(st, to);
    ctx.lineTo(b[0], b[1]);
  }

  // Pencil-look ink: graphite grey, darker and a little thicker with more pen pressure.
  function drawInk(ch, alpha, blue, strokes) {
    var varied = data.pen.varied;
    (strokes || ch.ink).forEach(function (s) {
      for (var i = 1; i < s.length; i++) {
        var pr = s[i][2];
        ctx.globalAlpha = alpha * (blue ? 1 : varied ? 0.45 + 0.55 * pr : 0.85);
        ctx.strokeStyle = blue ? C.ink : '#3A3F47';
        ctx.lineWidth = blue ? 6 : 4.2 * (varied ? 0.75 + 0.5 * pr : 1);
        ctx.beginPath(); ctx.moveTo(s[i - 1][0], s[i - 1][1]); ctx.lineTo(s[i][0], s[i][1]); ctx.stroke();
      }
      if (s.length === 1) { ctx.globalAlpha = alpha; ctx.fillStyle = blue ? C.ink : '#3A3F47'; ctx.beginPath(); ctx.arc(s[0][0], s[0][1], 2.2, 0, Math.PI * 2); ctx.fill(); }
    });
    ctx.globalAlpha = 1;
  }
  function roundRect(x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  // A free-writing cell: just the lines, a soft box and (at the first free level) a start dot.
  function drawFree(ch, isCur, now) {
    if (isCur) {
      ctx.fillStyle = '#F5F7FF'; roundRect(-8, -2, 116, 104, 10); ctx.fill();
      // keep the writing lines visible inside the box, like on paper
      ctx.lineWidth = 0.8; ctx.strokeStyle = C.base;
      [10, 90].forEach(function (y) { ctx.beginPath(); ctx.moveTo(-8, y); ctx.lineTo(108, y); ctx.stroke(); });
      ctx.setLineDash([3, 3]); ctx.strokeStyle = '#E4DCCB';
      ctx.beginPath(); ctx.moveTo(-8, 50); ctx.lineTo(108, 50); ctx.stroke(); ctx.setLineDash([]);
    }
    else if (!ch.done) { ctx.strokeStyle = C.track; ctx.lineWidth = 1; ctx.setLineDash([3, 3]); roundRect(-8, -2, 116, 104, 10); ctx.stroke(); ctx.setLineDash([]); }
    if (isCur && T.L.startDot && !ch.ink.length) {
      var p0 = ch.strokes[0].pts[0], pulse = S.calm === 'on' ? 0 : Math.sin(now / 260);
      ctx.fillStyle = C.start; ctx.beginPath(); ctx.arc(p0[0], p0[1], 5 + pulse, 0, Math.PI * 2); ctx.fill();
    }
    if (ch.done && T.done && S.calm !== 'on') {
      var gl = Math.min(1, (now - T.glowAt) / 500);
      ctx.shadowColor = 'rgba(66, 99, 235, .45)'; ctx.shadowBlur = 12 * Math.sin(gl * Math.PI) * geo.dpr;
    }
    drawInk(ch, 1, ch.done);
    ctx.shadowBlur = 0;
    if (isCur && T.demo && T.demo.cell) {
      var tot = ch.strokes.reduce(function (a, s) { return a + s.len; }, 0);
      var f = Math.min(1, (now - T.demo.t0) / T.demo.dur), left = f * tot, gp = null;
      ctx.strokeStyle = C.ghost; ctx.lineWidth = 7; ctx.globalAlpha = 0.45;
      for (var i = 0; i < ch.strokes.length && left > 0; i++) {
        var st = ch.strokes[i], upto = Math.min(st.len, left);
        polyline(st, 0, upto); ctx.stroke(); gp = pointAt(st, upto); left -= st.len;
      }
      ctx.globalAlpha = 1;
      if (gp) { ctx.fillStyle = C.ghost; ctx.beginPath(); ctx.arc(gp[0], gp[1], 5, 0, Math.PI * 2); ctx.fill(); }
      if (f >= 1 && now - T.demo.t0 > T.demo.dur + 600) T.demo = null;
    }
    if (isCur && T.hover && !T.tracking) {
      ctx.strokeStyle = 'rgba(66, 99, 235, .45)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(T.hover[0], T.hover[1], 3.5, 0, Math.PI * 2); ctx.stroke();
    }
  }
  // The model to copy, in its own box on the left. "Show me" draws it stroke by stroke.
  function drawModel(now) {
    var m = geo.model, k = geo.dpr, ch = T.done ? T.chars[T.chars.length - 1] : cur();
    ctx.setTransform(k, 0, 0, k, 0, 0);
    ctx.fillStyle = '#F4EFE6'; roundRect(m.x, m.y, m.s, m.s, 18); ctx.fill();
    ctx.setTransform(k * m.s / 112, 0, 0, k * m.s / 112, k * (m.x + m.s * 6 / 112), k * (m.y + m.s * 6 / 112));
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = '#1F2A44'; ctx.lineWidth = 8;
    ch.strokes.forEach(function (st) { polyline(st, 0, st.len); ctx.stroke(); });
    var p0 = ch.strokes[0].pts[0];
    ctx.fillStyle = C.start; ctx.beginPath(); ctx.arc(p0[0], p0[1], 6, 0, Math.PI * 2); ctx.fill();
    if (T.demo && T.demo.model) {
      var tot = ch.strokes.reduce(function (a, s) { return a + s.len; }, 0);
      var f = Math.min(1, (now - T.demo.t0) / T.demo.dur), left = f * tot, gp = null;
      ctx.strokeStyle = C.ghost; ctx.lineWidth = 9; ctx.globalAlpha = 0.5;
      for (var i = 0; i < ch.strokes.length && left > 0; i++) {
        var st = ch.strokes[i], upto = Math.min(st.len, left);
        polyline(st, 0, upto); ctx.stroke();
        gp = pointAt(st, upto); left -= st.len;
      }
      ctx.globalAlpha = 1;
      if (gp) { ctx.fillStyle = C.ghost; ctx.beginPath(); ctx.arc(gp[0], gp[1], 6, 0, Math.PI * 2); ctx.fill(); }
      if (f >= 1 && now - T.demo.t0 > T.demo.dur + 400) T.demo = null;
    }
    ctx.setTransform(k, 0, 0, k, 0, 0);
  }

  // The notebook page: ruled rows with a dashed middle line, three columns, models on top.
  function drawSheetGrid(now) {
    var g = geo.sheet, k = geo.dpr;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    for (var r = 0; r < g.rows; r++) {
      var top = g.y0 + r * g.rowH, cy = top + (g.rowH - g.s) / 2, u = g.s / 100;
      ctx.lineWidth = 1; ctx.strokeStyle = C.base;
      [10, 90].forEach(function (y) { ctx.beginPath(); ctx.moveTo(g.x0, cy + y * u); ctx.lineTo(g.x1, cy + y * u); ctx.stroke(); });
      ctx.setLineDash([4, 4]); ctx.strokeStyle = '#E4DCCB';
      ctx.beginPath(); ctx.moveTo(g.x0, cy + 50 * u); ctx.lineTo(g.x1, cy + 50 * u); ctx.stroke(); ctx.setLineDash([]);
    }
    ctx.strokeStyle = '#EFE9DE'; ctx.lineWidth = 1;
    for (var c = 1; c < g.cols; c++) { var x = g.x0 + c * g.colW; ctx.beginPath(); ctx.moveTo(x, g.y0); ctx.lineTo(x, g.y0 + g.rows * g.rowH); ctx.stroke(); }
    if (geo.modelCells.length) {
      ctx.fillStyle = '#FAF6EE'; ctx.fillRect(g.x0, g.y0, g.x1 - g.x0, g.rowH);
      var ch = T.done ? T.chars[T.chars.length - 1] : cur();
      geo.modelCells.forEach(function (m, i) {
        ctx.setTransform(k * m.s / 100, 0, 0, k * m.s / 100, k * m.x, k * m.y);
        ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#1F2A44'; ctx.lineWidth = 7;
        ch.strokes.forEach(function (st) { polyline(st, 0, st.len); ctx.stroke(); });
        if (i === 0 && T.L.guide === 'free') { var p0 = ch.strokes[0].pts[0]; ctx.fillStyle = C.start; ctx.beginPath(); ctx.arc(p0[0], p0[1], 5.5, 0, Math.PI * 2); ctx.fill(); }
        if (i === 0 && T.demo && T.demo.model) {
          var tot = ch.strokes.reduce(function (a, s) { return a + s.len; }, 0);
          var f = Math.min(1, (now - T.demo.t0) / T.demo.dur), left = f * tot, gp = null;
          ctx.strokeStyle = C.ghost; ctx.lineWidth = 9; ctx.globalAlpha = 0.5;
          for (var j = 0; j < ch.strokes.length && left > 0; j++) { var st = ch.strokes[j], upto = Math.min(st.len, left); polyline(st, 0, upto); ctx.stroke(); gp = pointAt(st, upto); left -= st.len; }
          ctx.globalAlpha = 1;
          if (gp) { ctx.fillStyle = C.ghost; ctx.beginPath(); ctx.arc(gp[0], gp[1], 6, 0, Math.PI * 2); ctx.fill(); }
          if (f >= 1 && now - T.demo.t0 > T.demo.dur + 400) T.demo = null;
        }
      });
      ctx.setTransform(k, 0, 0, k, 0, 0);
    }
  }
  function draw(now) {
    var k = geo.dpr;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    ctx.fillStyle = C.paper;
    ctx.fillRect(0, 0, geo.w, geo.h);
    if (!T || !geo.cells.length) return;
    var calm = S.calm === 'on', guide = T.L.guide;

    if (geo.sheet) drawSheetGrid(now);
    // Writing lines across the whole page, like the paper he will move on to.
    var c0 = geo.cells[0], u = c0.s / 100;
    if (!geo.sheet) {
    var lx0 = geo.model ? geo.model.x + geo.model.s + (c0.x - geo.model.x - geo.model.s) * 0.4 : geo.w * 0.03;
    ctx.lineWidth = Math.max(1, 0.8 * u);
    ctx.strokeStyle = C.base;
    [10, 90].forEach(function (y) { ctx.beginPath(); ctx.moveTo(lx0, c0.y + y * u); ctx.lineTo(geo.w * 0.97, c0.y + y * u); ctx.stroke(); });
    ctx.setLineDash([3 * u, 3 * u]);
    ctx.strokeStyle = C.lines;
    ctx.beginPath(); ctx.moveTo(lx0, c0.y + 50 * u); ctx.lineTo(geo.w * 0.97, c0.y + 50 * u); ctx.stroke();
    ctx.setLineDash([]);
    if (geo.model) drawModel(now);
    }
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (var ci = 0; ci < T.chars.length; ci++) {
      var ch = T.chars[ci], cell = geo.cells[ci];
      var isCur = ci === T.ci && !T.done;
      ctx.setTransform(k * cell.s / 100, 0, 0, k * cell.s / 100, k * cell.x, k * cell.y);
      if (geo.sheet && !isCur && !ch.done) continue;
      // A finished box shows his real pencil line, not the neat path.
      if (geo.sheet && ch.done) {
        var real = ch.raw && ch.raw.length && (!ch.free || ch.assist) ? ch.raw : ch.ink;
        drawInk(ch, 1, false, real);
        continue;
      }
      if (ch.free && !ch.assist) { drawFree(ch, isCur, now); continue; }
      var g = ch.assist ? 'strong' : guide;
      if (ch.assist) drawInk(ch, 0.25, false); // what he wrote, faintly, under the path

      // Track (the road to follow). Upcoming characters wait quietly in the background.
      ctx.globalAlpha = g === 'light' ? 0.45 : 1;
      if (!isCur && !ch.done) ctx.globalAlpha *= 0.55;
      var roadW = 2 * Math.max(T.L.tol, 1000 / cell.s), inkW = clamp(roadW * 0.45, 5, 11);
      if (g === 'dotted') { // a thin dotted outline, like the printed sheet, on a barely visible band he must stay inside
        ctx.save(); ctx.globalAlpha *= 0.5; ctx.strokeStyle = C.track; ctx.lineWidth = roadW;
        ch.strokes.forEach(function (st) { polyline(st, 0, st.len); ctx.stroke(); });
        ctx.restore();
        ctx.strokeStyle = '#8E95A1'; ctx.lineWidth = 2.6; ctx.setLineDash([0.1, 5.5]);
      } else { ctx.strokeStyle = C.track; ctx.lineWidth = roadW; }
      ch.strokes.forEach(function (st) { polyline(st, 0, st.len); ctx.stroke(); });
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;

      // A restarted attempt fades away
      if (T.fade && T.fade.ci === ci) {
        var ff = (now - T.fade.t0) / 500;
        if (ff >= 1 || calm) T.fade = null;
        else {
          ctx.globalAlpha = 1 - ff; ctx.strokeStyle = C.ink; ctx.lineWidth = g === 'dotted' ? Math.min(6, inkW) : inkW;
          T.fade.segs.forEach(function (sg) { polyline(ch.strokes[sg[0]], 0, sg[1]); ctx.stroke(); });
          ctx.globalAlpha = 1;
        }
      }

      // Ink (thinner over a dotted outline, like a pen)
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = g === 'dotted' ? Math.min(6, inkW) : inkW;
      if (T.done && !calm) {
        var gl = Math.min(1, (now - T.glowAt) / 500);
        ctx.shadowColor = 'rgba(66, 99, 235, .45)';
        ctx.shadowBlur = 12 * Math.sin(gl * Math.PI) * k;
      }
      for (var i = 0; i < ch.strokes.length; i++) {
        var st = ch.strokes[i];
        if (ch.done || i < ch.si) { polyline(st, 0, st.len); ctx.stroke(); }
        else if (i === ch.si && ch.prog > 0) { polyline(st, 0, ch.prog); ctx.stroke(); }
      }
      ctx.shadowBlur = 0;
      if (!isCur) continue;

      var curSt = ch.strokes[ch.si];

      // Direction arrows along what is left of the current stroke
      if (g === 'strong') {
        ctx.strokeStyle = C.arrow;
        ctx.lineWidth = 1.8;
        for (var s = ch.prog + 10; s < curSt.len - 6; s += 15) {
          var pt = pointAt(curSt, s), a = tangentAt(curSt, s);
          ctx.save();
          ctx.translate(pt[0], pt[1]); ctx.rotate(a);
          ctx.beginPath(); ctx.moveTo(-2.2, -3); ctx.lineTo(1.6, 0); ctx.lineTo(-2.2, 3); ctx.stroke();
          ctx.restore();
        }
      }
      // Finish ring
      if (g === 'strong' || g === 'medium') {
        var end = curSt.pts[curSt.pts.length - 1];
        ctx.strokeStyle = C.arrow; ctx.lineWidth = 1.4;
        ctx.setLineDash([2, 2]);
        ctx.beginPath(); ctx.arc(end[0], end[1], 6.5, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]);
      }
      // Demo: a ghost dot shows the way
      if (T.demo && !T.demo.model && !T.demo.cell && T.demo.ci === ci) {
        var f = Math.min(1, (now - T.demo.t0) / T.demo.dur);
        var ds = ch.strokes[T.demo.si];
        var upto = T.demo.from + (ds.len - T.demo.from) * f;
        ctx.globalAlpha = 0.28; ctx.strokeStyle = C.ghost; ctx.lineWidth = 8;
        polyline(ds, T.demo.from, upto); ctx.stroke();
        ctx.globalAlpha = 1;
        var gp = pointAt(ds, upto);
        ctx.fillStyle = C.ghost;
        ctx.beginPath(); ctx.arc(gp[0], gp[1], 5.5, 0, Math.PI * 2); ctx.fill();
        if (f >= 1 && now - T.demo.t0 > T.demo.dur + 300) T.demo = null;
      }
      // Head: where to put the pen (green at a fresh start, blue to carry on)
      var head = pointAt(curSt, ch.prog);
      var pulse = calm ? 0 : Math.sin(now / 260) * 1.1;
      var nudge = now - T.nudgeAt < 700 ? 3 * Math.sin(((now - T.nudgeAt) / 700) * Math.PI) : 0;
      var r = (g === 'light' ? 6 : g === 'dotted' ? 5.5 : 7.5) + pulse + nudge;
      ctx.fillStyle = ch.prog === 0 ? C.start : C.ink;
      ctx.beginPath(); ctx.arc(head[0], head[1], r, 0, Math.PI * 2); ctx.fill();
      // A plain dot: no stroke numbers, because he is learning these very numerals.
      // Only the next stroke's dot is shown, so the order is still clear.
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(head[0], head[1], 2.4, 0, Math.PI * 2); ctx.fill();
      // Pen hover ring and a soft halo under the pen
      if (T.hover && !T.tracking) {
        ctx.strokeStyle = 'rgba(66, 99, 235, .45)'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(T.hover[0], T.hover[1], 3.5, 0, Math.PI * 2); ctx.stroke();
      }
      if (T.tracking && T.finger) {
        ctx.fillStyle = 'rgba(66, 99, 235, .12)';
        ctx.beginPath(); ctx.arc(T.finger[0], T.finger[1], 9, 0, Math.PI * 2); ctx.fill();
      }
    }

    // Stuck for a while? Show the way again (only when "Show me" is on).
    if (S.demo !== 'off' && !T.done && !T.tracking && !T.demo && now - T.lastProgressAt > 7000) {
      T.lastProgressAt = now;
      playDemo(true);
    }
  }

  var looping = false;
  function startLoop() {
    if (looping) return;
    looping = true;
    (function frame(now) {
      if (current !== 'trace') { looping = false; return; }
      draw(now);
      requestAnimationFrame(frame);
    })(performance.now());
  }

  // ---------------------------------------------------------------- reward
  var shownReward = null;
  function showReward(key) {
    var rw = nextReward(key);
    shownReward = rw;
    log('reward', { k: key || '', w: rw.w });
    dayRec().pics++;
    save();
    session.doneTurn = true;
    renderStars($('stars-reward'));
    var img = $('reward-img'), btn = $('reward-pic'), multi = $('reward-multi');
    img.src = rw.src;
    img.alt = rw.w;
    // A number shows that many of the picture, to count along.
    img.hidden = rw.count > 1;
    multi.hidden = rw.count <= 1;
    multi.innerHTML = '';
    multi.dataset.n = rw.count;
    for (var i = 0; i < rw.count && rw.count > 1; i++) { var m = document.createElement('img'); m.src = rw.src; m.alt = ''; multi.appendChild(m); }
    btn.classList.remove('pop', 'fade'); void btn.offsetWidth; btn.classList.add('fade');
    buildTiles($('reward-tiles'), rw.w);
    show('reward');
    var pp = praiseP;
    setTimeout(function () {
      pp.then(function () { return rw.num && S.voice !== 'off' && hasTTS ? speak(NAMES[rw.num]) : null; })
        .then(function () { if (current === 'reward' && shownReward === rw) playWord($('reward-tiles'), rw.w); });
    }, 350);
  }
  $('reward-pic').addEventListener('click', function () { if (shownReward) playWord($('reward-tiles'), shownReward.w); });

  $('btn-next').addEventListener('click', function () {
    if (session.paper) { show('home'); return; }
    session.si++;
    if (session.si >= session.sets.length) { finishSession(); return; }
    startTurn();
  });

  // ---------------------------------------------------------------- done
  function finishSession() {
    log('sessionEnd', { sets: session.sets.length });
    flushLog();
    var sc = session.turnScores;
    var avg = sc.length ? sc.reduce(function (a, b) { return a + b; }, 0) / sc.length : 0;
    data.sessions.push({ at: Date.now(), level: currentLevel(), turns: session.sets.length, avg: Math.round(avg * 100) / 100 });
    if (data.sessions.length > 60) data.sessions = data.sessions.slice(-60);
    save();
    var row = $('done-stars');
    row.innerHTML = '';
    for (var i = 0; i < session.sets.length; i++) row.innerHTML += '<li class="on' + (session.own[i] ? ' super' : '') + '"><img src="' + UI + 'star.svg" alt=""></li>';
    chime('turn');
    show('done');
  }
  $('btn-done-home').addEventListener('click', function () { show('home'); });

  // ---------------------------------------------------------------- grown-ups
  function starRow(n) {
    var full = Math.round(n * 2) / 2, html = '';
    for (var i = 1; i <= 10; i++) html += '<i class="' + (full >= i ? 'f' : full >= i - 0.5 ? 'h' : '') + '"></i>';
    return html;
  }
  function fmtDate(t) {
    var d = new Date(t);
    return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) + ' ' + d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  }
  function renderParent() {
    var keys = practiceKeys(), laterN = introOrder().length - keys.length;
    $('perf-later').textContent = laterN ? laterN + ' more characters come later, as he moves up.' : '';
    renderStats(keys);
    // Performance per character
    var grid = $('perf-grid');
    grid.innerHTML = '';
    var rated = [];
    keys.forEach(function (key) {
      var r = rating(key);
      var li = document.createElement('li');
      // Green 7-10 stars, yellow 5-6, red 1-4
      li.className = 'perf' + (r ? (r.stars >= 7 ? ' b4' : r.stars >= 5 ? ' b3' : ' b2') : ' none');
      li.innerHTML = '<span class="ch"></span><span class="sc"></span><span class="st"></span><span class="meta"></span>';
      li.querySelector('.ch').textContent = key;
      if (r) {
        rated.push({ key: key, stars: r.stars });
        li.querySelector('.sc').innerHTML = r.stars.toFixed(1) + '<small> / 10</small>' + (r.trend > 0 ? ' <em>↑</em>' : r.trend < 0 ? ' <em>↓</em>' : '');
        li.querySelector('.st').innerHTML = starRow(r.stars);
        var pr = (data.paper[key] || []).filter(function (x) { return x.r > 0; }).slice(-5);
        var paperTxt = pr.length ? ' · paper ' + Math.round(pr.reduce(function (a, x) { return a + x.r; }, 0) / pr.length * 10) / 10 + '★' : '';
        li.querySelector('.meta').textContent = r.tries + (r.tries === 1 ? ' try' : ' tries') + paperTxt;
      } else {
        li.querySelector('.sc').innerHTML = '<small>' + (practiceKeys().indexOf(key) === -1 ? 'comes later' : 'not tried yet') + '</small>';
        li.querySelector('.st').innerHTML = starRow(0);
      }
      grid.appendChild(li);
    });
    rated.sort(function (a, b) { return b.stars - a.stars; });
    var good = rated.filter(function (r) { return r.stars >= 7; }).slice(0, 5).map(function (r) { return r.key; });
    var weak = rated.slice().reverse().filter(function (r) { return r.stars < 7; }).slice(0, 5).map(function (r) { return r.key; });
    $('perf-good').textContent = good.length ? good.join('  ') : '–';
    $('perf-weak').textContent = weak.length ? weak.join('  ') : '–';

    // Each character's own step
    var order = introOrder(), started = stepCount();
    $('level-now').textContent = started + ' of ' + order.length + ' characters started';
    $('level-note').textContent = 'each has its own step, 1 to ' + LEVELS.length;
    var ladder = $('level-ladder');
    ladder.innerHTML = '';
    order.forEach(function (k, i) {
      var li = document.createElement('li'), ch = (data.ch || {})[k], lv = ch ? ch.lv : 1, L = LEVELS[lv - 1];
      li.className = (i < started ? 'st' + L.stage : 'later');
      li.title = i < started ? L.note : 'comes later';
      li.innerHTML = '<b></b><span></span>' + (i < started ? '<div class="pm"><button data-k="' + k + '" data-d="-1" aria-label="Easier">−</button><button data-k="' + k + '" data-d="1" aria-label="Harder">+</button></div>' : '');
      li.querySelector('b').textContent = k;
      li.querySelector('span').textContent = i < started ? 'step ' + lv : 'later';
      if (i < started) {
        var pr = progressOf(k), bar = document.createElement('div');
        bar.className = 'prog';
        bar.innerHTML = '<i><u style="width:' + pr.next + '%"></u></i><em>' +
          (S.levelMode === 'fixed' ? 'set by you' : pr.next + (lv < LEVELS.length ? '% to step ' + (lv + 1) : '% of last step')) + '</em>' +
          '<em>' + (ch && ch.lastSt != null ? 'last sheet ' + fmt1(ch.lastSt) + '★' : 'no sheet yet') + '</em>';
        li.insertBefore(bar, li.querySelector('.pm'));
      }
      ladder.appendChild(li);
    });
    $('level-msg').textContent = S.levelMode === 'fixed'
      ? 'Steps are fixed by you. Use − and + to change a character. Switch to Automatic to let the app do it.'
      : (S.pace === 'fast' ? 'Automatic, faster pace: ' : 'Automatic, steady pace: ') +
        'every good box (8★ or more) fills the bar a little, and a box of 5★ to 7★ fills half as much. A full good sheet adds ' + (S.pace === 'fast' ? '50' : '25') + '%. A poor box (under 5★) takes a little away, at most 25% for a whole sheet. At 100% the letter moves up a step. ' +
        'Staying on the road with no more than one restart is always 8★ or more.' +
        ' From step 2 on, it moves down after a sheet under 4★ or one that had to be made easier. Steps 1–6 trace, 7–8 dotted, 9–10 copy, 11–12 hear and write. − and + let you adjust.';
    $('fixed-level-field').hidden = true;

    // Sessions
    var tb = $('session-rows');
    tb.innerHTML = '';
    var recent = data.sessions.slice(-8).reverse();
    if (!recent.length) tb.innerHTML = '<tr><td colspan="4" class="muted">No sessions yet.</td></tr>';
    recent.forEach(function (s) {
      var tr = document.createElement('tr');
      tr.innerHTML = '<td></td><td></td><td></td><td class="st"></td>';
      tr.children[0].textContent = fmtDate(s.at);
      tr.children[1].textContent = 'Step ' + s.level;
      tr.children[2].textContent = s.turns + (s.turns === 1 ? ' set' : ' sets');
      tr.children[3].innerHTML = starRow(starsFor(s.avg));
      tb.appendChild(tr);
    });
    renderPressure(keys);
    renderPaper(keys);
    renderLog();
    var seen = data.rewardPos || 0;
    $('pictures-seen').textContent = seen + ' pictures shown so far · ' + REWARDS.length + ' in the library';

    // Settings controls
    var sel = $('set-select');
    if (!sel.options.length) Object.keys(SETS).forEach(function (k) { var o = document.createElement('option'); o.value = k; o.textContent = SETS[k].label; sel.appendChild(o); });
    sel.value = S.set;
    var segs = document.querySelectorAll('.seg');
    for (var i = 0; i < segs.length; i++) {
      var setting = segs[i].dataset.setting;
      var btns = segs[i].querySelectorAll('button');
      for (var j = 0; j < btns.length; j++) btns[j].setAttribute('aria-pressed', btns[j].dataset.value === String(S[setting]) ? 'true' : 'false');
    }
    $('name-input').value = S.name || '';
    var info = $('steps-info');
    info.hidden = false;
    var ord = introOrder(), nn = stepCount();
    info.textContent = 'Practising now: ' + ord.slice(0, nn).join(' ') + '. ' + (nn < ord.length ? 'Next: ' + ord[nn] + ', added once each of these has had 3 sets (up to 5 on the early tracing steps at a time).' : 'All of them are in practice.');
  }

  function renderPressure(keys) {
    var box = $('pressure-body');
    if (!data.pen.seen) { box.innerHTML = '<p class="hint">No stylus used yet. Pressure appears here once he writes with the pen.</p>'; return; }
    if (!data.pen.varied) { box.innerHTML = '<p class="hint">This stylus does not report pressure, so it works like a finger. An active pen (one that pairs with the tablet, such as the Lenovo Tab Pen) is needed to measure pressure.</p>'; return; }
    var all = [], rows = [];
    keys.forEach(function (k) {
      var st = data.stats[k];
      if (st && st.pres && st.pres.length) {
        var r = st.pres.slice(-5), avg = r.reduce(function (a, b) { return a + b; }, 0) / r.length;
        all = all.concat(r);
        rows.push({ k: k, v: avg });
      }
    });
    if (!all.length) { box.innerHTML = '<p class="hint">Pressure will appear after his next tries with the pen.</p>'; return; }
    var mean = all.reduce(function (a, b) { return a + b; }, 0) / all.length;
    var html = '<div class="gauge"><div class="zones"><span>Light</span><span>Comfortable</span><span>Pressing hard</span></div>' +
      '<div class="gbar"><i style="left:' + Math.round(clamp(mean, 0, 1) * 100) + '%"></i></div></div>' +
      '<p class="pres-now">Overall: <b>' + pressureWord(mean) + '</b> (' + Math.round(mean * 100) + '%)</p><ul class="pres-grid">';
    rows.forEach(function (r) {
      html += '<li class="' + (r.v < 0.2 ? 'lo' : r.v > 0.65 ? 'hi' : 'ok') + '"><b>' + r.k + '</b><span><i style="width:' + Math.round(clamp(r.v, 0, 1) * 100) + '%"></i></span><small>' + Math.round(r.v * 100) + '%</small></li>';
    });
    box.innerHTML = html + '</ul><p class="hint">Average pen pressure over his last 5 tries per character. Every pen reads a little differently, so the trend matters more than the exact number. Steady, comfortable pressure helps when he moves to pencil and paper.</p>';
  }

  // ---------------------------------------------------------------- stats
  // Progress over a chosen period, built from the daily totals.
  function dateOf(k) { var p = k.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function addDays(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); }
  function fmtDay(d) { return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }); }
  function fmtMin(ms) {
    var m = Math.round(ms / 60000);
    if (ms > 0 && m === 0) return 'under 1 min';
    return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + (m % 60 ? (m % 60) + ' min' : '');
  }
  function fmt1(x) { return (Math.round(x * 10) / 10).toFixed(1); }
  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function sumDays(list, keys) {
    var t = { sess: 0, turns: 0, st: 0, ms: 0, pics: 0, paper: 0, practised: 0, c: {} };
    list.forEach(function (k) {
      var d = data.days[k];
      if (!d) return;
      t.sess += d.sess; t.turns += d.turns; t.st += d.st; t.ms += d.ms; t.pics += d.pics; t.paper += d.paper || 0;
      if (d.turns || d.paper) t.practised++;
      Object.keys(d.c || {}).forEach(function (ch) {
        if (keys && keys.indexOf(ch) === -1) return;
        var a = t.c[ch] || (t.c[ch] = [0, 0, 0, 0, 0, 0, 0, 0, 0]), src = d.c[ch];
        for (var i = 0; i < 8; i++) a[i] += src[i] || 0;
        if (src.length >= 8) a[8] += src[0];   // tries recorded with "on his own" (0.7 and later)
      });
    });
    t.tries = 0; t.restarts = 0; t.own = 0; t.ownN = 0; t.wrong = 0;
    Object.keys(t.c).forEach(function (ch) { var a = t.c[ch]; t.tries += a[0]; t.restarts += a[2]; t.own += a[6]; t.ownN += a[8]; t.wrong += a[7]; });
    return t;
  }
  function statsPeriod() {
    var span = parseInt(S.statsRange, 10) || 0;
    var all = Object.keys(data.days).sort();
    var end = new Date(); end = new Date(end.getFullYear(), end.getMonth(), end.getDate());
    var start = span ? addDays(end, 1 - span) : (all.length ? dateOf(all[0]) : end);
    if (start > end) start = end;
    var days = [], prev = [];
    for (var d = start; d <= end; d = addDays(d, 1)) days.push(dayKey(d.getTime()));
    if (span) for (var p = addDays(start, -span); p < start; p = addDays(p, 1)) prev.push(dayKey(p.getTime()));
    // Level on the day before the period, so the level line starts where he was
    var before = all.filter(function (k) { return k < days[0]; });
    var lv0 = before.length ? data.days[before[before.length - 1]].lv : null;
    return { span: span, start: start, days: days, prev: prev, lv0: lv0 };
  }
  function buckets(P) {
    var size = P.days.length > 92 ? 7 : 1, B = [], lv = P.lv0;
    for (var i = 0; i < P.days.length; i += size) {
      var ks = P.days.slice(i, i + size), t = sumDays(ks);
      ks.forEach(function (k) { if (data.days[k] && (data.days[k].turns || data.days[k].sess)) lv = data.days[k].lv; });
      var d0 = dateOf(ks[0]);
      B.push({
        keys: ks, t: t, lv: lv,
        label: size === 1 ? fmtDay(d0) : 'Week of ' + fmtDay(d0),
        short: fmtDay(d0),
        stars: t.turns ? t.st / t.turns : null,
        min: t.turns ? t.ms / 60000 : null
      });
    }
    return { B: B, weekly: size === 7 };
  }
  function niceMax(v) {
    var steps = [4, 6, 10, 20, 30, 40, 60, 80, 120, 180, 240, 300, 480, 600];
    for (var i = 0; i < steps.length; i++) if (v <= steps[i]) return steps[i];
    return Math.ceil(v / 100) * 100;
  }

  // A column chart or a stepped line chart in plain SVG, with a tap/hover readout.
  function drawChart(box, B, opt) {
    var W = Math.max(280, Math.round(box.getBoundingClientRect().width || 800)), H = opt.h;
    var Lp = 36, Rp = opt.endLabel ? 64 : 10, Tp = 14, Bp = 26, pw = W - Lp - Rp, ph = H - Tp - Bp;
    var n = B.length, band = pw / n, base = Tp + ph;
    var y = function (v) { return Tp + ph - (v - opt.min) / (opt.max - opt.min) * ph; };
    var cx = function (i) { return Lp + band * i + band / 2; };
    var s = '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true">';
    opt.ticks.forEach(function (t) {
      s += '<line class="grid" x1="' + Lp + '" x2="' + (W - Rp) + '" y1="' + y(t) + '" y2="' + y(t) + '"/>';
      s += '<text class="tick" x="' + (Lp - 8) + '" y="' + (y(t) + 4) + '" text-anchor="end">' + t + '</text>';
    });
    if (opt.ref) {
      s += '<line class="ref" x1="' + Lp + '" x2="' + (W - Rp) + '" y1="' + y(opt.ref.v) + '" y2="' + y(opt.ref.v) + '"/>';
      s += '<text class="reftxt" x="' + (Lp - 8) + '" y="' + (y(opt.ref.v) + 4) + '" text-anchor="end">' + esc(opt.ref.label) + '</text>';
    }
    if (opt.type === 'col') {
      var cw = Math.max(2, Math.min(24, band * 0.7));
      B.forEach(function (b, i) {
        var v = opt.val(b);
        if (v == null || v <= 0) return;
        var x = cx(i) - cw / 2, top = y(Math.min(v, opt.max)), r = Math.min(4, cw / 2, base - top);
        s += '<path class="col" data-i="' + i + '" d="M' + x + ',' + base + 'V' + (top + r) + 'Q' + x + ',' + top + ' ' + (x + r) + ',' + top +
          'H' + (x + cw - r) + 'Q' + (x + cw) + ',' + top + ' ' + (x + cw) + ',' + (top + r) + 'V' + base + 'Z"/>';
      });
    } else {
      var d = '', last = null, prevY = null;
      B.forEach(function (b, i) {
        var v = opt.val(b);
        if (v == null) return;
        var px = cx(i), py = y(v);
        d += prevY == null ? 'M' + px + ',' + py : 'L' + px + ',' + prevY + 'L' + px + ',' + py;
        prevY = py; last = { x: px, y: py, v: v };
      });
      if (d) s += '<path class="lvl" d="' + d + '"/>';
      if (last) {
        s += '<circle class="dot" cx="' + last.x + '" cy="' + last.y + '" r="4.5"/>';
        if (opt.endLabel) s += '<text class="endl" x="' + (last.x + 10) + '" y="' + (last.y + 4) + '">' + esc(opt.endLabel(last.v)) + '</text>';
      }
      s += '<line class="cross" x1="0" x2="0" y1="' + Tp + '" y2="' + base + '" visibility="hidden"/><circle class="dot hov" r="4.5" visibility="hidden"/>';
    }
    s += '<line class="base" x1="' + Lp + '" x2="' + (W - Rp) + '" y1="' + base + '" y2="' + base + '"/>';
    // Date labels: the newest day, then every few days back, at least 64 px apart
    var step = Math.max(1, Math.ceil(64 / band));
    for (var i = n - 1; i >= 0; i -= step) s += '<text class="xl" x="' + cx(i) + '" y="' + (H - 6) + '" text-anchor="middle">' + esc(B[i].short) + '</text>';
    for (var j = 0; j < n; j++) s += '<rect class="hit" data-i="' + j + '" x="' + (Lp + band * j) + '" y="0" width="' + band + '" height="' + H + '"/>';
    s += '</svg>';
    box.innerHTML = s + '<div class="tip" hidden><b></b><span></span></div>';
    box._B = B; box._opt = opt; box._geo = { cx: cx, y: y };
    if (!box._wired) {
      box._wired = true;
      var tipAt = function (e) {
        var hit = e.target.closest && e.target.closest('.hit');
        if (!hit) return;
        var i = +hit.getAttribute('data-i'), b = box._B[i], o = box._opt, g = box._geo, tip = box.querySelector('.tip');
        var v = o.val(b), lines = o.tip(b, v);
        tip.querySelector('b').textContent = lines[0];
        tip.querySelector('span').textContent = lines[1];
        tip.hidden = false;
        var x = g.cx(i), top = v == null ? g.y(o.min) : g.y(Math.min(v, o.max));
        var w = box.clientWidth;
        tip.style.left = Math.max(70, Math.min(w - 70, x)) + 'px';
        tip.style.top = (top - 10) + 'px';
        box.querySelectorAll('.col.on').forEach(function (el) { el.classList.remove('on'); });
        var col = box.querySelector('.col[data-i="' + i + '"]');
        if (col) col.classList.add('on');
        var cr = box.querySelector('.cross'), hv = box.querySelector('.hov');
        if (cr) {
          cr.setAttribute('x1', x); cr.setAttribute('x2', x); cr.setAttribute('visibility', 'visible');
          if (v != null) { hv.setAttribute('cx', x); hv.setAttribute('cy', g.y(v)); hv.setAttribute('visibility', 'visible'); } else hv.setAttribute('visibility', 'hidden');
        }
      };
      box.addEventListener('pointermove', tipAt);
      box.addEventListener('pointerdown', tipAt);
      box.addEventListener('pointerleave', function (e) {
        if (e.pointerType !== 'mouse') return;
        box.querySelector('.tip').hidden = true;
        box.querySelectorAll('.col.on').forEach(function (el) { el.classList.remove('on'); });
        var cr = box.querySelector('.cross');
        if (cr) { cr.setAttribute('visibility', 'hidden'); box.querySelector('.hov').setAttribute('visibility', 'hidden'); }
      });
    }
  }

  function delta(cur, prev, upIsGood, span, digits) {
    if (cur == null || prev == null || !span) return '';
    var diff = cur - prev, f = Math.pow(10, digits || 1);
    var shown = Math.round(Math.abs(diff) * f) / f;
    var vs = ' vs the ' + span + ' days before';
    if (shown === 0) return '<span class="d flat">Same as the ' + span + ' days before</span>';
    var good = diff > 0 === upIsGood;
    return '<span class="d ' + (good ? 'good' : 'bad') + '">' + (diff > 0 ? '▲ ' : '▼ ') + shown.toFixed(digits == null ? 1 : digits) + (diff > 0 ? ' up' : ' down') + vs + '</span>';
  }

  function renderStats(keys) {
    var P = statsPeriod(), cur = sumDays(P.days, keys), prev = P.span ? sumDays(P.prev, keys) : null;
    var noun = setKeys().every(function (k) { return /[0-9]/.test(k); }) ? 'Numbers' : 'Characters';
    var periodTxt = P.span ? 'of the last ' + P.span + ' days' : 'since ' + fmtDay(P.start);
    var avgSt = cur.turns ? cur.st / cur.turns : null, prevSt = prev && prev.turns ? prev.st / prev.turns : null;
    var rpn = cur.tries ? cur.restarts / cur.tries : null, prevRpn = prev && prev.tries ? prev.restarts / prev.tries : null;
    var doneP = keys.reduce(function (a, k) { return a + progressOf(k).total; }, 0);
    var tiles = [
      ['Progress', pctTxt(keys.length ? doneP / keys.length : 0), 'of the 12 steps, for the ' + keys.length + ' characters he has started · ' + pctTxt(doneP / introOrder().length) + ' of all ' + introOrder().length],
      ['Days practised', cur.practised + '', periodTxt],
      ['Writing time', cur.ms ? fmtMin(cur.ms) : '0 min', cur.practised && cur.ms ? 'about ' + fmtMin(cur.ms / cur.practised) + ' on a day he practised' : 'time spent writing in turns'],
      [noun + ' written', cur.tries + '', cur.ownN ? Math.round(cur.own / cur.ownN * 100) + '% on his own, with no demo or help' : 'traced or written on the tablet'],
      ['Characters started', keys.length + '<small> of ' + introOrder().length + '</small>', (function () {
        var c = keys.filter(function (k) { return chState(k).lv >= 9; }).length, d = keys.filter(function (k) { var l = chState(k).lv; return l >= 7 && l < 9; }).length;
        return c + ' writing without a path · ' + d + ' on dotted · ' + (keys.length - c - d) + ' tracing';
      })()],
      ['Sets finished', (function () { var n = 0; P.days.forEach(function (k) { if (data.days[k]) n += data.days[k].pics - (data.days[k].paper || 0); }); return n; })() + '', 'a set is one sheet of one character, then a picture'],
      ['Pictures earned', cur.pics + '', cur.paper ? 'including ' + cur.paper + ' for writing on paper' : 'one after every set'],
      ['Average stars', avgSt == null ? '–' : fmt1(avgSt) + '<small> / 10</small>', delta(avgSt, prevSt, true, P.span) || 'per turn'],
      ['Restarts per ' + noun.toLowerCase().replace(/s$/, ''), rpn == null ? '–' : fmt1(rpn), delta(rpn, prevRpn, false, P.span) || 'pen lifted or left the path']
    ];
    $('stats-kpis').innerHTML = tiles.map(function (t) {
      return '<div class="kpi"><span class="k">' + esc(t[0]) + '</span><span class="v">' + t[1] + '</span><span class="s">' + t[2] + '</span></div>';
    }).join('');

    var BB = buckets(P), B = BB.B, has = cur.turns > 0;
    $('stats-charts').hidden = !has;
    $('stats-empty').hidden = has;
    $('stats-detail').hidden = !(cur.tries || cur.paper);
    var per = BB.weekly ? 'per week' : 'per day';
    $('cap-stars').textContent = 'Average stars ' + per;
    $('cap-time').textContent = 'Writing time ' + per;
    $('cap-stars-sub').textContent = 'Out of 10. The darker line is 8★: good sheets at 8★ or more move a character up a step. Tap a column to see that ' + (BB.weekly ? 'week.' : 'day.');
    if (has) {
      var tipLine = function (b) {
        return b.t.turns ? b.label + ' · ' + b.t.turns + (b.t.turns === 1 ? ' turn' : ' turns') + ' · ' + fmtMin(b.t.ms) : b.label + ' · no practice';
      };
      drawChart($('chart-stars'), B, { type: 'col', h: 210, min: 0, max: 10, ticks: [0, 5, 10], ref: { v: 8, label: '8★' },
        val: function (b) { return b.stars; },
        tip: function (b, v) { return [v == null ? 'No practice' : fmt1(v) + ' ★ out of 10', tipLine(b)]; } });
      var maxMin = Math.max.apply(null, B.map(function (b) { return b.min || 0; }));
      var mm = niceMax(Math.max(5, maxMin));
      drawChart($('chart-time'), B, { type: 'col', h: 170, min: 0, max: mm, ticks: [0, mm / 2, mm],
        val: function (b) { return b.min; },
        tip: function (b, v) { return [v == null ? 'No practice' : fmtMin(b.t.ms), b.label + (b.t.sess ? ' · ' + b.t.sess + (b.t.sess === 1 ? ' session' : ' sessions') : '')]; } });
      drawChart($('chart-level'), B, { type: 'line', h: 170, min: 1, max: LEVELS.length, ticks: [1, 4, 8, 12],
        val: function (b) { return b.lv; },
        endLabel: function (v) { return 'Step ' + v; },
        tip: function (b, v) { return [v == null ? 'Not started' : 'Average step ' + v, b.label]; } });
      var firstLv = null;
      B.forEach(function (b) { if (firstLv == null && b.lv != null) firstLv = b.lv; });
      var lastLv = B[B.length - 1].lv;
      $('cap-level-sub').textContent = firstLv != null && lastLv !== firstLv ? 'From step ' + firstLv + ' to step ' + lastLv + ' (of 12), averaged over his characters' : 'Step ' + lastLv + ' of 12 on average, all through this period';
    }

    // Each character in this period
    var stepTxt = function (k) { var l = chState(k).lv; return l + ' · ' + ['', 'trace', 'dotted', 'copy', 'hear'][LEVELS[l - 1].stage] + ' · ' + pctTxt(progressOf(k).total); };
    var rows = keys.map(function (k) {
      var a = cur.c[k], b = prev && prev.c[k];
      var pr = (data.paper[k] || []).filter(function (x) { return x.r > 0 && dayKey(x.at) >= P.days[0]; });
      var paper = pr.length ? fmt1(pr.reduce(function (s, x) { return s + x.r; }, 0) / pr.length) + ' ★' : '–';
      if (!a || !a[0]) return '<tr class="none"><th scope="row">' + esc(k) + '</th><td class="n">' + stepTxt(k) + '</td><td colspan="7">' + 'not written in this period' + '</td><td>' + paper + '</td></tr>';
      var st = a[1] / a[0], pst = b && b[0] ? b[1] / b[0] : null;
      var ch = pst == null ? '–' : Math.abs(st - pst) < 0.05 ? 'same' : (st > pst ? '▲ ' : '▼ ') + fmt1(Math.abs(st - pst));
      var chCls = pst == null || Math.abs(st - pst) < 0.05 ? '' : st > pst ? 'good' : 'bad';
      return '<tr><th scope="row">' + esc(k) + '</th><td class="n">' + stepTxt(k) + '</td><td class="n">' + a[0] + '</td>' +
        '<td><span class="meter" role="img" aria-label="' + fmt1(st) + ' stars out of 10"><i><b style="width:' + (st * 10) + '%"></b></i><span class="n">' + fmt1(st) + '</span></span></td>' +
        '<td class="n ' + chCls + '">' + ch + '</td>' +
        '<td class="n">' + (a[8] ? Math.round(a[6] / a[8] * 100) + '%' : '–') + '</td>' +
        '<td class="n">' + fmt1(a[2] / a[0]) + '</td><td class="n">' + (a[7] || '–') + '</td>' +
        '<td class="n">' + Math.round(a[5] / a[0] / 1000) + ' s</td><td class="n">' + paper + '</td></tr>';
    });
    $('stats-chars').innerHTML = '<thead><tr><th scope="col">' + (noun === 'Numbers' ? 'Number' : 'Character') + '</th><th scope="col">Step (of 12)</th><th scope="col">Tries</th><th scope="col">Stars</th><th scope="col">' +
      (P.span ? 'Change' : '') + '</th><th scope="col">On his own</th><th scope="col">Restarts</th><th scope="col">Wrong way</th><th scope="col">Time</th><th scope="col">Paper</th></tr></thead><tbody>' + rows.join('') + '</tbody>';
    $('stats-chars-cap').textContent = (P.span ? 'Change compares the stars with the ' + P.span + ' days before. ' : '') +
      'On his own: written with no "Show me" demo and no help. Restarts: per try. Wrong way: in free writing, started in the wrong place, drawn backwards or as a mirror image; the app then showed him the right way. Mirror-image numbers are common in young children and usually fade by about age 7.';

    // Day by day
    var dayRows = P.days.slice().reverse().filter(function (k) { var d = data.days[k]; return d && (d.turns || d.paper); }).map(function (k) {
      var d = data.days[k];
      return '<tr><th scope="row">' + esc(fmtDay(dateOf(k))) + '</th><td class="n">' + d.sess + '</td><td class="n">' + d.turns + '</td><td class="n">' +
        (d.turns ? fmt1(d.st / d.turns) + ' ★' : '–') + '</td><td class="n">' + (d.ms ? fmtMin(d.ms) : '–') + '</td><td class="n">' + d.lv + '</td><td class="n">' + d.pics + '</td></tr>';
    });
    $('stats-days').innerHTML = '<thead><tr><th scope="col">Day</th><th scope="col">Sessions</th><th scope="col">Screens</th><th scope="col">Average stars</th><th scope="col">Writing time</th><th scope="col">Step</th><th scope="col">Pictures</th></tr></thead><tbody>' +
      (dayRows.length ? dayRows.join('') : '<tr><td colspan="7" class="muted">No practice in this period.</td></tr>') + '</tbody>';
  }
  window.addEventListener('resize', function () { if (current === 'parent') renderStats(setKeys()); });

  // ---------------------------------------------------------------- logs (grown-ups)
  function logFile() {
    var d = new Date(), z = function (n) { return ('0' + n).slice(-2); };
    var name = 'learn2write-log-' + d.getFullYear() + z(d.getMonth() + 1) + z(d.getDate()) + '-' + z(d.getHours()) + z(d.getMinutes()) + '.txt';
    var body = { app: 'Learn2Write', version: APP_VERSION, exported: d.toISOString(), settings: S, steps: data.ch || {}, introduced: stepCount(),
      days: data.days || {}, pen: data.pen || {}, events: LOG };
    return { name: name, text: JSON.stringify(body) };
  }
  function renderLog() {
    var first = LOG.length ? fmtDate(LOG[0].t) : '';
    var kb = Math.round(JSON.stringify(LOG).length / 1024);
    $('log-info').textContent = S.log === 'off' ? 'The log is switched off. Nothing new is being added.' + (LOG.length ? ' ' + LOG.length + ' earlier entries are still saved.' : '')
      : LOG.length ? LOG.length + ' entries since ' + first + ' (about ' + kb + ' KB). The oldest are dropped after 5,000.' : 'Nothing logged yet.';
  }
  function logMsg(t) { $('log-msg').textContent = t; }
  $('btn-log-save').addEventListener('click', function () {
    flushLog();
    var f = logFile(), nat = window.L2WNative;
    if (nat && nat.saveLog) {
      var where = '';
      try { where = nat.saveLog(f.name, f.text); } catch (e) {}
      logMsg(where ? 'Saved as ' + where + '. Open the Files app, Downloads, to find it.' : 'Could not save to Downloads on this tablet. Use "Share log" instead.');
      return;
    }
    try { // in a browser: an ordinary download
      var a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([f.text], { type: 'text/plain' })); a.download = f.name;
      document.body.appendChild(a); a.click(); a.remove();
      logMsg('Downloaded ' + f.name + '.');
    } catch (e2) { logMsg('Could not save the log here.'); }
  });
  $('btn-log-share').addEventListener('click', function () {
    flushLog();
    var f = logFile(), nat = window.L2WNative;
    if (nat && nat.shareLog) { try { nat.shareLog(f.name, f.text); logMsg('Choose where to send ' + f.name + '.'); } catch (e) { logMsg('Sharing did not open. Try "Save to Downloads".'); } }
    else logMsg('Sharing works in the tablet app. Here, use "Save to Downloads".');
  });
  $('btn-log-clear').addEventListener('click', function () {
    if (!window.confirm('Delete the saved log? His stars, steps and stats are not affected.')) return;
    LOG = []; logDirty = true; flushLog(); logMsg('Log deleted.'); renderLog();
  });

  // ---------------------------------------------------------------- paper practice
  var paperSel = [], paperRating = 0;
  function weakest(n) {
    var keys = practiceKeys();
    var scored = keys.map(function (k) { var r = rating(k); return { k: k, s: r ? r.stars : 5 }; });
    scored.sort(function (a, b) { return a.s - b.s; });
    return scored.slice(0, n).map(function (x) { return x.k; }).sort(function (a, b) { return keys.indexOf(a) - keys.indexOf(b); });
  }
  function renderPaper(keys) {
    var pick = $('paper-pick');
    pick.innerHTML = '';
    paperSel = paperSel.filter(function (k) { return keys.indexOf(k) !== -1; });
    keys.forEach(function (key) {
      var li = document.createElement('li'), b = document.createElement('button');
      b.textContent = key;
      b.setAttribute('aria-pressed', paperSel.indexOf(key) !== -1 ? 'true' : 'false');
      b.addEventListener('click', function () {
        var i = paperSel.indexOf(key);
        if (i === -1) paperSel.push(key); else paperSel.splice(i, 1);
        b.setAttribute('aria-pressed', i === -1 ? 'true' : 'false');
      });
      li.appendChild(b); pick.appendChild(li);
    });
    var rate = $('paper-rate');
    rate.innerHTML = '';
    for (var n = 1; n <= 10; n++) (function (n) {
      var b = document.createElement('button');
      b.className = n <= paperRating ? 'on' : '';
      b.setAttribute('aria-label', n + (n === 1 ? ' star' : ' stars'));
      b.innerHTML = '<i></i>';
      b.addEventListener('click', function () { paperRating = paperRating === n ? 0 : n; renderPaper(setKeys()); });
      rate.appendChild(b);
    })(n);
  }
  $('btn-paper-reward').addEventListener('click', function () {
    var keys = paperSel.length ? paperSel.slice() : [];
    keys.forEach(function (k) {
      data.paper[k] = (data.paper[k] || []).concat({ r: paperRating, at: Date.now() }).slice(-20);
    });
    dayRec().paper++;
    save();
    unlockSpeech();
    paperSel = []; paperRating = 0;
    session = { paper: true, sets: null, si: 0, doneTurn: false, turnScores: [], own: [] };
    praiseP = praise(false);
    showReward(keys[0]);
  });

  // Practice sheet: each row has the model, two dotted copies to trace and three empty boxes.
  function sheetCell(key, kind) {
    var lines = '<line x1="0" y1="10" x2="100" y2="10" stroke="#D8CFBF" stroke-width="1"/><line x1="0" y1="90" x2="100" y2="90" stroke="#D8CFBF" stroke-width="1"/><line x1="0" y1="50" x2="100" y2="50" stroke="#E9E3D7" stroke-width="1" stroke-dasharray="3 3"/>';
    var body = '';
    if (kind !== 'blank') {
      SHAPES[key].strokes.forEach(function (st) {
        var d = 'M' + st.map(function (p) { return p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join(' L');
        body += kind === 'model'
          ? '<path d="' + d + '" fill="none" stroke="#1F2A44" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>'
          : '<path d="' + d + '" fill="none" stroke="#9AA0AA" stroke-width="3.2" stroke-linecap="round" stroke-dasharray="0.1 6"/>';
      });
      if (kind === 'dots') { var p0 = SHAPES[key].strokes[0][0]; body += '<circle cx="' + p0[0] + '" cy="' + p0[1] + '" r="3.6" fill="#2F9E6B"/>'; }
    }
    return '<svg viewBox="-6 0 112 100" xmlns="http://www.w3.org/2000/svg">' + lines + body + '</svg>';
  }
  function buildSheet() {
    var keys = S.sheet === 'all' ? practiceKeys().slice(0, 9) : weakest(6);
    var name = (S.name || '').trim();
    var html = '<div class="sheet-head"><h1>Learn2Write practice</h1><span>' + new Date().toLocaleDateString() + '</span></div>' +
      '<p class="sheet-name">Name: ' + (name ? name.replace(/[<>&]/g, '') : '______________________') + '</p>';
    keys.forEach(function (k) {
      html += '<div class="sheet-row">' + sheetCell(k, 'model') + sheetCell(k, 'dots') + sheetCell(k, 'dots') + sheetCell(k, 'blank') + sheetCell(k, 'blank') + sheetCell(k, 'blank') + '</div>';
    });
    html += '<p class="sheet-foot">Start at the green dot. Trace the dotted ones, then write it on your own. When a row is done, open Learn2Write → Grown-ups → Done on paper to give the picture.</p>';
    $('print-sheet').innerHTML = html;
  }
  $('btn-print').addEventListener('click', function () {
    buildSheet();
    setTimeout(function () {
      if (window.L2WNative && window.L2WNative.print) window.L2WNative.print(); // Android print: printer or "Save as PDF"
      else window.print();
    }, 100);
  });

  // Touch check: lets a grown-up see whether the pen and his palm are told apart.
  (function () {
    var pad = $('touch-test'), out = $('touch-test-out');
    if (!pad) return;
    pad.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      if (e.pointerType === 'pen') { out.textContent = 'Pen detected: pressure and the palm guard work automatically with this pen.'; return; }
      if (e.pointerType === 'mouse') { out.textContent = 'Mouse: try this on the tablet with the pen and his palm.'; return; }
      var s = contactSize(e), lim = palmLimit();
      if (!s) { out.textContent = 'This tablet does not report touch size, so palms cannot be told apart by size. Taking over from a resting palm still works; keep the glove for free writing.'; return; }
      out.textContent = 'Touch size ' + Math.round(s) + ' px: ' + (s > lim ? 'treated as a palm and ignored.' : 'treated as the pen or a finger and used.') + ' (Palm limit now ' + Math.round(lim) + ' px.)';
    });
  })();

  $('set-select').addEventListener('change', function (e) { S.set = e.target.value; save(); renderParent(); });
  $('fixed-level').addEventListener('change', function (e) { S.fixedLevel = e.target.value; save(); renderParent(); });
  document.querySelectorAll('.seg').forEach(function (seg) {
    seg.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b) return;
      var key = seg.dataset.setting;
      S[key] = b.dataset.value;
      if (key === 'levelMode' && S.levelMode === 'fixed') S.fixedLevel = String(data.level);
      if (key === 'levelMode' && S.levelMode === 'auto') { data.nextLevel = data.level; }
      save(); applyCalm(); renderParent();
    });
  });
  $('name-input').addEventListener('input', function (e) { S.name = e.target.value.slice(0, 24); save(); });
  $('level-ladder').addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b) return;
    var ch = chState(b.dataset.k);
    ch.lv = clamp(ch.lv + (+b.dataset.d), 1, LEVELS.length); ch.hist = []; ch.p = 0;
    save(); renderParent();
  });
  $('btn-reset').addEventListener('click', function () {
    if (!window.confirm('Reset stars, level and session history? Settings stay.')) return;
    data.stats = {}; data.sessions = []; data.cursor = {}; data.level = 1; data.nextLevel = 1; data.levelHist = []; data.paper = {}; data.days = {}; data.ch = {}; data.introN = 0; data.decks = {};
    save(); renderParent();
  });
  $('btn-parent-done').addEventListener('click', function () { show('home'); });

  // ---------------------------------------------------------------- wiring
  $('btn-start').addEventListener('click', startSession);
  $('btn-show').addEventListener('click', function () { audio(); playDemo(true); });
  $('btn-hear').addEventListener('click', function () { if (T && !T.done) sayName(cur().key); });
  holdButton($('btn-parent'), 2000, function () { show('parent'); });
  holdButton($('btn-exit'), 1200, function () { var st = session && session.sets && session.sets[session.si]; log('exit', st ? { k: st.key, done: st.done, of: st.R } : {}); show('home'); });

  // Android back button: never drops him out of the app.
  if (NativeApp && NativeApp.addListener) {
    try {
      NativeApp.addListener('backButton', function () {
        if (current === 'parent' || current === 'done') show('home');
      });
    } catch (e) {}
  }

  applyCalm();
  show('home');

  // Small hook used by automated checks: current state and on-screen stroke points.
  window.PicturePen = {
    // Test hook: start a session with these characters at these steps.
    startSets: function (list, R) {
      session = { sets: list.map(function (x) { return { key: x[0], lv: x[1], R: R || sheetSize(x[1]), done: 0, scores: [], own: true, poor: 0, eased: false }; }), si: 0, doneTurn: false, turnScores: [], own: [] };
      startTurn();
    },
    lastEval: function () { return lastEval; },
    toScreen: function (pts) {
      var r = canvas.getBoundingClientRect(), c = geo.cells[T.ci];
      return pts.map(function (p) { return [r.left + c.x + p[0] * c.s / 100, r.top + c.y + p[1] * c.s / 100]; });
    },
    state: function () {
      return { screen: current, keys: T && T.chars.map(function (c) { return c.key; }), ci: T && T.ci, stroke: T && cur().si, done: T && T.done, idx: session && session.idx, level: currentLevel(), tracking: !!(T && T.tracking), downType: T && T.downType, free: !!(T && cur().free), assist: !!(T && cur().assist), prog: T ? Math.round(cur().prog) : null, restarts: T ? (cur().restarts || 0) : null };
    },
    strokeScreenPoints: function (otherKey) {
      if (!T) return [];
      var r = canvas.getBoundingClientRect(), c = geo.cells[T.ci];
      var strokes = otherKey ? SHAPES[otherKey].strokes.map(function (s) { return resample(s, 1); }) : cur().strokes;
      return strokes.map(function (st) {
        return st.pts.filter(function (_, i) { return i % 3 === 0 || i === st.pts.length - 1; }).map(function (p) {
          return [r.left + c.x + p[0] * c.s / 100, r.top + c.y + p[1] * c.s / 100];
        });
      });
    }
  };
})();
