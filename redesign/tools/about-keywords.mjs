// Keyword counts for the About page main content: "Shashwat Yadav" (phrase) and "Shashwat" used alone (never followed by "Yadav"). Visible text only.
//   node redesign/tools/about-keywords.mjs before.json after.json
import fs from 'node:fs';
const f = (file) => JSON.parse(fs.readFileSync(file, 'utf8')).pages['/about'];
const stat = (e) => {
  const t = e.text.content; const words = t.split(/\s+/).filter(Boolean).length;
  const phrase = (t.match(/Shashwat Yadav/g) || []).length, alone = (t.match(/Shashwat(?! Yadav)/g) || []).length;
  const h = e.headings.filter((x) => x.region === 'content' && x.level <= 3);
  return { words, phrase, phrasePct: +(phrase / words * 100).toFixed(2), alone, alonePct: +(alone / words * 100).toFixed(2),
    h1: e.headings.filter((x) => x.level === 1 && x.region === 'content').length,
    headingsWithPhrase: h.filter((x) => /Shashwat Yadav/.test(x.text)).length, headingsWithAlone: h.filter((x) => /Shashwat(?! Yadav)/.test(x.text)).length,
    firstSentence: t.slice(0, 120) };
};
const [b, a] = process.argv.slice(2);
console.log('BEFORE', JSON.stringify(stat(f(b)), null, 1)); console.log('AFTER ', JSON.stringify(stat(f(a)), null, 1));
