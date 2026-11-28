// About page icons: the 47 inline <svg> icons in <main> (8 distinct drawings) become <svg ...><use href="/assets/icons-about.svg?v=HASH#ab-N"/></svg>.
// The outer <svg> keeps its viewBox / fill / stroke / class / aria-hidden attributes, so size, colour and alignment are unchanged; only the drawing is shared.
// Idempotent: run again after editing the sprite to refresh the version hash.   node redesign/tools/about-icons.mjs
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const pageFile = path.join(repo, 'about.html'), spriteFile = path.join(repo, 'assets', 'icons-about.svg');
let html = fs.readFileSync(pageFile, 'utf8');
const start = html.indexOf('<main'), end = html.indexOf('</main>');
let main = html.slice(start, end);

// the drawings (kept in the sprite file between runs, so a second run finds them there)
const symbols = new Map();
if (fs.existsSync(spriteFile)) for (const m of fs.readFileSync(spriteFile, 'utf8').matchAll(/<symbol id="(ab-\d+)" viewBox="0 0 24 24">([\s\S]*?)<\/symbol>/g)) symbols.set(m[2], m[1]);
const sprite = () => `<svg xmlns="http://www.w3.org/2000/svg" style="display:none">\n${[...symbols].map(([inner, id]) => `<symbol id="${id}" viewBox="0 0 24 24">${inner}</symbol>`).join('\n')}\n</svg>\n`;
let converted = 0;
const convert = (str) => str.replace(/<svg\b([^>]*)>([\s\S]*?)<\/svg>/g, (m, attrs, inner) => {
  if (/<use\b/.test(inner)) return m;
  if (!/viewBox="0 0 24 24"/.test(attrs) || /<symbol|<defs|<style|<title|<desc/.test(inner)) return m; // anything unusual stays inline
  if (!symbols.has(inner)) symbols.set(inner, 'ab-' + (symbols.size + 1));
  converted++;
  return `<svg${attrs}><use href="@@SPRITE@@#${symbols.get(inner)}"/></svg>`;
});
main = convert(main);
// the new About sections live in their own file and are inserted by build-schema.mjs on every run: they use the shared icons too
const newFile = path.join(repo, 'redesign', 'about-new-sections.html');
let newSections = convert(fs.readFileSync(newFile, 'utf8'));
fs.writeFileSync(spriteFile, sprite());
const hash = crypto.createHash('sha1').update(fs.readFileSync(spriteFile)).digest('hex').slice(0, 8);
main = main.replace(/@@SPRITE@@|\/assets\/icons-about\.svg\?v=[0-9a-f]+/g, `/assets/icons-about.svg?v=${hash}`);
newSections = newSections.replace(/@@SPRITE@@|\/assets\/icons-about\.svg\?v=[0-9a-f]+/g, `/assets/icons-about.svg?v=${hash}`);
fs.writeFileSync(newFile, newSections);
fs.writeFileSync(pageFile, html.slice(0, start) + main + html.slice(end));
console.log(`icons: ${converted} converted this run, ${symbols.size} drawings in the sprite, version ${hash}`);
