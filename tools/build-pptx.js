#!/usr/bin/env node
// Builds docs/download/Learn2Write-levels.pptx: one slide per step, with what changed.
// It reads the same data as the steps web page (docs/levels.html) and the step
// screenshots in docs/assets/levels/, so the two always say the same thing.
//
//   npm install pptxgenjs        (once, anywhere on NODE_PATH)
//   node tools/build-pptx.js [output.pptx]
const fs = require('fs');
const path = require('path');
const pptxgen = require('pptxgenjs');

const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || path.join(ROOT, 'docs', 'download', 'Learn2Write-levels.pptx');
const html = fs.readFileSync(path.join(ROOT, 'docs', 'levels.html'), 'utf8');
const d0 = html.indexOf('var D = ') + 8;
const D = JSON.parse(html.slice(d0, html.indexOf(';\n', d0)));
const LEVELS = D.LEVELS, STAGES = D.STAGES;
const shot = (n) => path.join(ROOT, 'docs', 'assets', 'levels', 'level' + n + '.jpg');
// rules, read from the page so they stay in step with it
const strip = (s) => s.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').trim();
const rules = [...html.matchAll(/<b>([^<]+)<\/b><span>([^<]*)<\/span>/g)].map((m) => [strip(m[1]), strip(m[2])]).slice(0, 4);
const same = [...html.matchAll(/<li><i>\d<\/i>([^<]*)<\/li>/g)].map((m) => strip(m[1]));

const C = { navy: '1F2A44', teal: '2F7D6D', blue: '4263EB', gold: 'F2B544', orange: 'F08C00', violet: '7A4FB5', muted: '6E6A63', tint: 'F3F6F9', white: 'FFFFFF', warm: 'FFF1DD', line: 'D9DEE5' };
const STAGE_COL = [C.teal, C.blue, C.teal, C.violet];
const HEAD = 'Century Schoolbook', BODY = 'Calibri';
const ROWS = [['per', 'Boxes on the sheet'], ['size', 'Size'], ['room', 'The road (he must stay on it)'], ['guide', 'Guide']];
const perTxt = (v) => v + (Number(v) === 1 ? ' box' : ' boxes');
const W = 13.33, FOOT = 'Learn2Write · the 12 steps';

(async () => {
  const pres = new pptxgen();
  pres.layout = 'LAYOUT_WIDE';
  pres.title = 'Learn2Write: the 12 steps';
  pres.author = 'Learn2Write';
  pres.theme = { headFontFace: HEAD, bodyFontFace: BODY };

  pres.defineSlideMaster({ title: 'Title', background: { color: C.navy }, objects: [
    { placeholder: { options: { name: 'title', type: 'title', x: 0.6, y: 2.1, w: 6.2, h: 1.7, fontFace: HEAD, fontSize: 40, bold: true, color: C.white, align: 'left', valign: 'top', margin: 0 }, text: '' } },
    { placeholder: { options: { name: 'body', type: 'body', x: 0.6, y: 3.95, w: 6.0, h: 1.6, fontFace: BODY, fontSize: 16, color: 'DCE3EE', valign: 'top', margin: 0 }, text: '' } }
  ] });
  pres.defineSlideMaster({ title: 'Section', background: { color: C.navy }, objects: [
    { placeholder: { options: { name: 'title', type: 'title', x: 0.6, y: 2.55, w: 6.2, h: 0.9, fontFace: HEAD, fontSize: 36, bold: true, color: C.white, align: 'left', valign: 'top', margin: 0 }, text: '' } },
    { placeholder: { options: { name: 'body', type: 'body', x: 0.6, y: 3.7, w: 6.0, h: 1.8, fontFace: BODY, fontSize: 16, color: 'DCE3EE', valign: 'top', margin: 0 }, text: '' } }
  ] });
  pres.defineSlideMaster({ title: 'Title only', background: { color: C.white }, objects: [
    { placeholder: { options: { name: 'title', type: 'title', x: 0.6, y: 0.4, w: W - 1.2, h: 0.8, fontFace: HEAD, fontSize: 30, bold: true, color: C.navy, align: 'center', valign: 'middle', margin: 0 }, text: '' } },
    { text: { text: FOOT, options: { x: 0.6, y: 6.98, w: 6, h: 0.3, fontFace: BODY, fontSize: 10, color: C.muted, margin: 0 } } }
  ], slideNumber: { x: W - 1.1, y: 6.98, w: 0.5, h: 0.3, fontFace: BODY, fontSize: 10, color: C.muted, align: 'right' } });

  // A screenshot in a tablet frame (screenshots are 16:10)
  const tablet = (s, n, x, y, w, alt, frame) => {
    const h = w / 1.6, pad = w * 0.022;
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: x - pad, y: y - pad, w: w + 2 * pad, h: h + 2 * pad, rectRadius: 0.12, fill: { color: frame || C.navy }, line: { color: frame || C.navy }, objectName: alt + ' frame' });
    s.addImage({ path: shot(n), x, y, w, h, altText: alt, objectName: alt });
    return h;
  };

  // ---- title
  pres.addSection({ title: 'Overview' });
  let s = pres.addSlide({ masterName: 'Title', sectionTitle: 'Overview' });
  s.addText('Learn2Write: the 12 steps', { placeholder: 'title' });
  s.addText('Every number and letter moves through 12 steps on its own, from tracing on a wide road to writing it from memory. He fills a notebook-style sheet, then gets one picture.', { placeholder: 'body' });
  tablet(s, 1, 7.45, 0.85, 4.9, 'Step 1 screenshot', '6E7891');
  tablet(s, 12, 8.25, 3.85, 4.4, 'Step 12 screenshot', '6E7891');
  s.addText('Step 1', { x: 7.45, y: 0.42, w: 2, h: 0.32, fontFace: BODY, fontSize: 12, bold: true, color: C.gold, margin: 0, isTextBox: true });
  s.addText('Step 12', { x: 8.25, y: 6.72, w: 2, h: 0.32, fontFace: BODY, fontSize: 12, bold: true, color: C.gold, margin: 0, isTextBox: true });
  s.addNotes('Each character has its own step, 1 to 12, in four stages: tracing on a road (1-6), a dotted outline (7-8), copying the models (9-10) and writing from memory (11-12). The app moves each character up or down by itself.');

  // ---- overview: four stages
  s = pres.addSlide({ masterName: 'Title only', sectionTitle: 'Overview' });
  s.addText('Four stages, 12 steps for every character', { placeholder: 'title' });
  STAGES.forEach((st, i) => {
    const w = 2.86, x = 0.6 + i * (w + 0.23);
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y: 1.75, w, h: 4.35, rectRadius: 0.12, fill: { color: C.tint }, line: { color: C.tint }, objectName: 'Stage ' + st.id + ' card' });
    tablet(s, st.from, x + 0.18, 1.96, w - 0.36, 'Stage ' + st.id + ' screenshot');
    s.addText('STAGE ' + st.id + ' · STEPS ' + st.levels, { x: x + 0.2, y: 3.75, w: w - 0.4, h: 0.3, fontFace: BODY, fontSize: 12, bold: true, charSpacing: 1, color: STAGE_COL[i], margin: 0, isTextBox: true });
    s.addText(st.name, { x: x + 0.2, y: 4.1, w: w - 0.4, h: 0.45, fontFace: BODY, fontSize: 20, bold: true, color: C.navy, margin: 0, valign: 'top', isTextBox: true });
    s.addText(st.text, { x: x + 0.2, y: 4.62, w: w - 0.4, h: 1.35, fontFace: BODY, fontSize: 14, color: C.muted, margin: 0, valign: 'top', isTextBox: true });
  });
  s.addNotes('Each new stage changes the kind of help he gets. Sheets grow from 6 boxes to 9 and then 12.');

  // ---- one slide per step, with a divider before each stage
  LEVELS.forEach((L) => {
    const ST = STAGES[L.stage - 1], sec = 'Stage ' + ST.id + ': ' + ST.name;
    if (L.n === ST.from) {
      pres.addSection({ title: sec });
      const dv = pres.addSlide({ masterName: 'Section', sectionTitle: sec });
      dv.addText('STAGE ' + ST.id + ' · STEPS ' + ST.levels, { x: 0.6, y: 2.05, w: 6, h: 0.35, fontFace: BODY, fontSize: 14, bold: true, charSpacing: 1.5, color: C.gold, margin: 0, isTextBox: true });
      dv.addText(ST.name, { placeholder: 'title' });
      dv.addText(ST.text, { placeholder: 'body' });
      tablet(dv, L.n, 7.3, 1.75, 5.4, 'Stage ' + ST.id + ' first step screenshot', '6E7891');
      dv.addNotes('Stage ' + ST.id + ', steps ' + ST.levels + ': ' + ST.name + '. ' + ST.text);
    }
    const sl = pres.addSlide({ masterName: 'Title only', sectionTitle: sec });
    sl.addText('Step ' + L.n + ' · ' + L.title, { placeholder: 'title', fit: 'shrink' });
    tablet(sl, L.n, 0.6, 1.5, 7.2, 'Step ' + L.n + ' screenshot');
    const rx = 8.2, rw = W - 0.6 - rx;
    sl.addText(L.n === 1 ? 'STARTING POINT' : (L.n === ST.from ? 'NEW STAGE · CHANGED FROM STEP ' : 'WHAT CHANGED FROM STEP ') + (L.n === 1 ? '' : L.n - 1), { x: rx, y: 1.38, w: rw, h: 0.28, fontFace: BODY, fontSize: 11, bold: true, charSpacing: 1, color: L.n === 1 ? C.teal : C.orange, margin: 0, isTextBox: true });
    ROWS.forEach(([k, label], i) => {
      const y = 1.74 + i * 0.86, ch = Object.prototype.hasOwnProperty.call(L.changed, k);
      sl.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: rx, y, w: rw, h: 0.78, rectRadius: 0.08, fill: { color: ch ? C.warm : C.tint }, line: { color: ch ? C.orange : C.tint, width: ch ? 1.25 : 0 }, objectName: label + ' row' });
      sl.addText(label, { x: rx + 0.16, y: y + 0.07, w: rw - 1.4, h: 0.2, fontFace: BODY, fontSize: 10, color: ch ? '8A5A00' : C.muted, margin: 0, isTextBox: true });
      sl.addText(k === 'per' ? perTxt(L[k]) : String(L[k]), { x: rx + 0.16, y: y + 0.27, w: rw - 0.32, h: 0.28, fontFace: BODY, fontSize: 14, bold: ch, color: C.navy, margin: 0, valign: 'middle', fit: 'shrink', isTextBox: true });
      if (ch) {
        sl.addText('was: ' + (k === 'per' ? perTxt(L.changed[k]) : L.changed[k]), { x: rx + 0.16, y: y + 0.55, w: rw - 0.32, h: 0.18, fontFace: BODY, fontSize: 10, color: C.muted, margin: 0, isTextBox: true });
        sl.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: rx + rw - 1.02, y: y + 0.08, w: 0.88, h: 0.2, rectRadius: 0.1, fill: { color: C.orange }, line: { color: C.orange }, objectName: label + ' changed tag' });
        sl.addText('CHANGED', { x: rx + rw - 1.02, y: y + 0.08, w: 0.88, h: 0.2, fontFace: BODY, fontSize: 8, bold: true, color: C.white, align: 'center', valign: 'middle', margin: 0, isTextBox: true });
      }
    });
    sl.addText([{ text: 'Why: ', options: { bold: true, color: C.teal } }, { text: L.why, options: { color: C.navy } }], { x: rx, y: 5.22, w: rw, h: 0.78, fontFace: BODY, fontSize: L.why.length > 170 ? 11 : 12, margin: 0, valign: 'top', fit: 'shrink', isTextBox: true });
    sl.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: rx, y: 6.06, w: rw, h: 0.62, rectRadius: 0.08, fill: { color: 'FFF4D6' }, line: { color: 'FFF4D6' }, objectName: 'Picture rule' });
    sl.addText([{ text: 'Picture: ', options: { bold: true, color: '8A5A00' } }, { text: 'when the sheet is full, ' + L.per + ' boxes of the same character.', options: { color: C.navy } }], { x: rx + 0.14, y: 6.06, w: rw - 0.28, h: 0.62, fontFace: BODY, fontSize: 12, margin: 0, valign: 'middle', isTextBox: true });
    const changedTxt = Object.keys(L.changed).map((k) => ROWS.find((r) => r[0] === k)[1].toLowerCase()).join(', ') || 'nothing (starting point)';
    sl.addNotes('Step ' + L.n + ': ' + L.title + '. Changes from the previous step: ' + changedTxt + '. ' + L.why);
  });

  // ---- rules
  pres.addSection({ title: 'Rules' });
  s = pres.addSlide({ masterName: 'Title only', sectionTitle: 'Rules' });
  s.addText('How a character moves between steps', { placeholder: 'title' });
  const marks = ['↑', '↓', '≠', '±'], cols = [C.teal, C.orange, C.blue, C.navy];
  rules.forEach(([head, body], i) => {
    const y = 1.55 + i * 1.28;
    s.addShape(pres.shapes.OVAL, { x: 0.6, y, w: 0.8, h: 0.8, fill: { color: cols[i] }, line: { color: cols[i] }, objectName: head + ' icon circle' });
    s.addText(marks[i], { x: 0.6, y, w: 0.8, h: 0.8, fontFace: BODY, fontSize: 24, bold: true, color: C.white, align: 'center', valign: 'middle', margin: 0, isTextBox: true });
    s.addText(head, { x: 1.65, y: y - 0.02, w: 4.7, h: 0.38, fontFace: BODY, fontSize: 20, bold: true, color: C.navy, margin: 0, valign: 'middle', isTextBox: true });
    s.addText(body, { x: 1.65, y: y + 0.38, w: 4.7, h: 0.7, fontFace: BODY, fontSize: 14, color: C.muted, margin: 0, valign: 'top', isTextBox: true });
  });
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 6.9, y: 1.45, w: W - 0.6 - 6.9, h: 5.25, rectRadius: 0.14, fill: { color: C.tint }, line: { color: C.tint }, objectName: 'Same at every step card' });
  s.addText('The same at every step', { x: 7.2, y: 1.62, w: 5.2, h: 0.42, fontFace: BODY, fontSize: 20, bold: true, color: C.navy, margin: 0, valign: 'middle', isTextBox: true });
  same.forEach((t, i) => {
    const y = 2.18 + i * 0.74;
    s.addShape(pres.shapes.OVAL, { x: 7.2, y: y + 0.06, w: 0.36, h: 0.36, fill: { color: C.teal }, line: { color: C.teal }, objectName: 'Point ' + (i + 1) + ' marker' });
    s.addText(String(i + 1), { x: 7.2, y: y + 0.06, w: 0.36, h: 0.36, fontFace: BODY, fontSize: 12, bold: true, color: C.white, align: 'center', valign: 'middle', margin: 0, isTextBox: true });
    s.addText(t, { x: 7.72, y, w: W - 0.6 - 7.72 - 0.25, h: 0.66, fontFace: BODY, fontSize: 14, color: C.navy, margin: 0, valign: 'middle', fit: 'shrink', isTextBox: true });
  });
  s.addNotes('A character moves up after four good sheets. Every good box counts. A poor sheet takes away at most a quarter of that progress, and a very poor one moves it a step back. Each character moves on its own.');

  await pres.writeFile({ fileName: OUT });
  // Folder entries in the zip can stop the file opening through cloud services: remove them.
  try { require('child_process').execFileSync('zip', ['-dq', OUT, '*/'], { stdio: 'ignore' }); } catch (e) {}
  console.log('wrote ' + OUT + ' (' + (LEVELS.length + STAGES.length + 3) + ' slides)');
})();
