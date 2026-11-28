// Step 3: trims the career-map markup (<section id="journey">) of the About page. Only whitespace BETWEEN two block-level tags is removed (indentation and blank
// lines); anything touching inline or inline-block elements (span, a, button, svg, strong, text) is left exactly as it is, so nothing can move on screen.
// Idempotent.   node redesign/tools/about-trim.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const file = path.join(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..'), 'about.html');
const html = fs.readFileSync(file, 'utf8');
const a = html.indexOf('<section id="journey"');
const b = html.indexOf('</section>', a) + '</section>'.length;
const section = html.slice(a, b);
const BLOCK = 'section|div|header|ul|ol|li|article|h2|h3|h4|p';
const between = new RegExp('(</?(?:' + BLOCK + ')(?:\\s[^>]*)?>)\\s+(?=</?(?:' + BLOCK + ')(?:\\s[^>]*)?>)', 'g');
const trimmed = section.replace(between, '$1');
if (!process.env.DRY) fs.writeFileSync(file, html.slice(0, a) + trimmed + html.slice(b));
console.log(`career map markup: ${section.length} -> ${trimmed.length} bytes (${section.length - trimmed.length} saved, ${((section.length - trimmed.length) / section.length * 100).toFixed(1)}%)`);
