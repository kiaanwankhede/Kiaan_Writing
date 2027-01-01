#!/usr/bin/env node
// Reads a Learn2Write log file (Grown-ups → Logs → Save to Downloads / Share log)
// and prints a plain summary: progress, where he struggles, and signs of app or
// stylus problems.   Usage: node tools/analyze-log.js learn2write-log-....txt
const fs = require('fs');
const file = process.argv[2];
if (!file) { console.error('Usage: node tools/analyze-log.js <log file>'); process.exit(1); }
const D = JSON.parse(fs.readFileSync(file, 'utf8'));
const E = D.events || [];
const of = (e) => E.filter((x) => x.e === e);
const day = (t) => new Date(t).toISOString().slice(0, 10);
const pct = (a, b) => (b ? Math.round((a / b) * 100) + '%' : '–');
const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const f1 = (x) => (Math.round(x * 10) / 10).toFixed(1);
const out = [];
const H = (t) => out.push('', '== ' + t);

out.push(`Learn2Write log · app ${D.version} · exported ${D.exported}`);
if (!E.length) { console.log(out.join('\n') + '\nNo entries.'); process.exit(0); }
out.push(`${E.length} entries from ${new Date(E[0].t).toISOString()} to ${new Date(E[E.length - 1].t).toISOString()}`);
const app = of('app').pop();
if (app) out.push(`Screen ${app.w}×${app.h} (dpr ${app.dpr}) · ${app.ua}`);
const s = D.settings || {};
out.push(`Settings: sheet ${s.sheetSize}, pace ${s.pace}, outside ${s.outside}, restart ${s.restart}, demo ${s.demo}, palm guard ${s.palm}, voice ${s.voice}`);

// ---- practice
H('Practice');
const boxes = of('box'), sheets = of('sheetDone'), days = [...new Set(boxes.map((b) => day(b.t)))];
out.push(`${days.length} days practised · ${of('session').length} sessions · ${sheets.length} sheets finished · ${boxes.length} boxes written`);
out.push(`Sheets left unfinished (home button held): ${of('exit').filter((x) => x.of && x.done < x.of).length}`);
days.forEach((d) => {
  const b = boxes.filter((x) => day(x.t) === d);
  out.push(`  ${d}: ${b.length} boxes, average ${f1(avg(b.map((x) => x.st)))}★, restarts ${b.reduce((a, x) => a + x.re, 0)}, time writing ${Math.round(b.reduce((a, x) => a + x.ms, 0) / 60000)} min`);
});

// ---- per character
H('Each character (step now · boxes · stars · restarts per box · on his own · help)');
const steps = D.steps || {};
// Good sheets (8★ or more adds one, a weaker one takes a quarter away) towards the next step, as the app counts them.
const need = s.pace === 'fast' ? 2 : 4;
const toNext = (k) => {
  const h = (steps[k] && steps[k].hist) || []; let n = 0;
  h.forEach((x) => { n = Math.max(0, Math.min(need, n + ((x.s == null ? x : x.s) >= 8 ? 1 : -need / 4))); });
  const all = sheets.filter((x) => x.k === k), good = all.filter((x) => x.stars >= 8).length;
  return ` (${Math.round((n / need) * 100)}% to the next; ${good} of ${all.length} sheets were 8★ or more)`;
};
const keys = [...new Set(boxes.map((b) => b.k))].sort();
keys.forEach((k) => {
  const b = boxes.filter((x) => x.k === k);
  const own = b.filter((x) => !x.demo && !x.help && !x.assist).length;
  const half = Math.floor(b.length / 2);
  const trend = b.length >= 6 ? avg(b.slice(half).map((x) => x.st)) - avg(b.slice(0, half).map((x) => x.st)) : 0;
  out.push(`  ${k}: step ${steps[k] ? steps[k].lv : '?'}${toNext(k)} · ${b.length} boxes · ${f1(avg(b.map((x) => x.st)))}★${trend > 0.7 ? ' ↑' : trend < -0.7 ? ' ↓' : ''} · ${f1(avg(b.map((x) => x.re)))} restarts · ${pct(own, b.length)} own · ${b.reduce((a, x) => a + x.help, 0)} help`);
});

// ---- restarts
H('Restarts');
const rs = of('restart');
const why = {}; rs.forEach((r) => { why[r.why] = (why[r.why] || 0) + 1; });
out.push(`${rs.length} restarts: ` + (Object.keys(why).map((k) => `${why[k]} ${k === 'outside' ? 'left the road' : 'lifted the pen'}`).join(', ') || 'none'));
const byK = {}; rs.forEach((r) => { byK[r.k] = byK[r.k] || { outside: 0, lift: 0 }; byK[r.k][r.why] = (byK[r.k][r.why] || 0) + 1; });
Object.keys(byK).sort((a, b) => (byK[b].outside + byK[b].lift) - (byK[a].outside + byK[a].lift)).slice(0, 8).forEach((k) => out.push(`  ${k}: left the road ${byK[k].outside || 0}, lifted ${byK[k].lift || 0}`));
out.push(`Sheets made easier half-way: ${of('eased').length} · steps up ${sheets.filter((x) => x.moved > 0).length} · steps down ${sheets.filter((x) => x.moved < 0).length}`);

// ---- free writing
const checks = of('check');
if (checks.length) {
  H('Free writing checks');
  const issues = {}; checks.forEach((c) => { const i = c.ok ? (c.issue || 'accepted') : 'shape not recognised'; issues[i] = (issues[i] || 0) + 1; });
  out.push(Object.keys(issues).map((k) => `${k}: ${issues[k]}`).join(' · '));
}

// ---- pen and touch
H('Pen and touch (signs of stylus or palm trouble)');
const downs = of('down');
const types = {}; downs.forEach((d) => { types[d.pt] = (types[d.pt] || 0) + 1; });
out.push(`${downs.length} touches · by type: ${Object.keys(types).map((k) => k + ' ' + types[k]).join(', ')}`);
const reasons = {}; downs.forEach((d) => { reasons[d.r] = (reasons[d.r] || 0) + 1; });
Object.keys(reasons).sort((a, b) => reasons[b] - reasons[a]).forEach((r) => out.push(`  ${r}: ${reasons[r]} (${pct(reasons[r], downs.length)})`));
const sizes = (r) => downs.filter((d) => d.r === r && d.sz > 0).map((d) => d.sz).sort((a, b) => a - b);
const range = (a) => (a.length ? `${a[0]}–${a[a.length - 1]} px, middle ${a[Math.floor(a.length / 2)]}` : 'not reported');
out.push(`Contact size of touches that wrote: ${range(sizes('writing'))}`);
out.push(`Contact size of touches ignored as palm: ${range(sizes('ignored: palm-sized'))}`);
out.push(`Touches cancelled by Android: ${of('cancel').length} (of which the writing touch: ${of('cancel').filter((c) => c.mine).length})`);
// first box of each sheet versus the rest
const first = downs.filter((d) => d.ci === 0), rest = downs.filter((d) => d.ci > 0);
const okShare = (a) => pct(a.filter((d) => d.r === 'writing').length, a.length);
out.push(`Touches that wrote: first box of a sheet ${okShare(first)} (${first.length} touches) · other boxes ${okShare(rest)} (${rest.length} touches)`);
const missD = downs.filter((d) => d.r === 'not on the start dot' && d.d != null).map((d) => d.d);
if (missD.length) out.push(`"Not on the start dot": ${missD.length} touches, typically ${Math.round(avg(missD))} units away (the character is 100 units tall)`);
const boxPt = {}; boxes.forEach((b) => { boxPt[b.pt || '?'] = (boxPt[b.pt || '?'] || 0) + 1; });
out.push(`Boxes finished with: ${Object.keys(boxPt).map((k) => k + ' ' + boxPt[k]).join(', ')}`);

// ---- errors
const errs = of('err');
H('App errors');
out.push(errs.length ? errs.slice(-10).map((e) => `  ${new Date(e.t).toISOString()} ${e.m} (${e.at})`).join('\n') : 'none');

// ---- things worth a look
H('Worth a look');
const flags = [];
if (first.length >= 5 && rest.length >= 5) {
  const a = first.filter((d) => d.r === 'writing').length / first.length, b = rest.filter((d) => d.r === 'writing').length / rest.length;
  if (a < b - 0.25) flags.push(`First box of a sheet accepts far fewer touches (${Math.round(a * 100)}%) than other boxes (${Math.round(b * 100)}%).`);
}
if (reasons['ignored: palm-sized'] > downs.length * 0.3) flags.push('Many touches are ignored as palm-sized: the palm limit may be too low for this stylus.');
if (of('cancel').filter((c) => c.mine).length > 5) flags.push('Android often cancels the writing touch (its own palm rejection?).');
if (why.lift > boxes.length) flags.push('More pen-lift restarts than boxes: the stylus may be losing contact; consider "Start that stroke again" or "Carry on".');
if (why.outside > boxes.length * 1.5) flags.push('He leaves the road very often: consider the Gentle setting or a lower step.');
keys.forEach((k) => { const b = boxes.filter((x) => x.k === k); if (b.length >= 6 && avg(b.map((x) => x.st)) < 5) flags.push(`"${k}" averages under 5★ over ${b.length} boxes.`); });
if (errs.length) flags.push(`${errs.length} app errors logged.`);
out.push(flags.length ? flags.map((x) => '- ' + x).join('\n') : 'Nothing stands out.');
console.log(out.join('\n'));
