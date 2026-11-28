// Writes the content-visibility block at the end of assets/css/about.css from redesign/section-heights.json (content-box heights: contain-intrinsic-size
// replaces the content height only, the section padding is added on top). Run node redesign/tools/measure-sections.mjs first, then this.
import fs from 'node:fs';
const root = new URL('../../', import.meta.url);
const H = JSON.parse(fs.readFileSync(new URL('redesign/section-heights.json', root), 'utf8'));
const ids = Object.keys(H['390']).filter((i) => i !== 'contact');
let css = fs.readFileSync(new URL('assets/css/about.css', root), 'utf8');
const at = css.indexOf('\n/* Page speed:');
if (at >= 0) css = css.slice(0, at);
css = css.replace(/\s+$/, '\n');
css += '\n/* Page speed: sections far below the screen are not laid out or painted until they get close (content-visibility). The placeholder heights are the measured\n   content heights at each width, so the page does not jump; the browser remembers the real height after the first render (auto).\n   Not used while jumping to an in-page link (class abt-no-cv, set by the small script in the head): then every section is laid out, so the jump lands exactly. */\n';
css += ids.map((i) => 'html:not(.abt-no-cv) #' + i).join(',\n') + ' { content-visibility: auto; contain-intrinsic-size: auto var(--ph); }\n';
css += ids.map((i) => `#${i} { --ph: ${H[390][i]}px; }`).join('\n') + '\n';
css += `@media (max-width: 374px) {
  ${ids.map((i) => `#${i} { --ph: ${H[360][i]}px; }`).join(' ')}
}
`;
for (const [bp, w] of [[600, 768], [1024, 1024], [1280, 1440]]) css += `@media (min-width: ${bp}px) {\n  ${ids.map((i) => `#${i} { --ph: ${H[w][i]}px; }`).join(' ')}\n}\n`;
fs.writeFileSync(new URL('assets/css/about.css', root), css);
console.log('cv css written for', ids.length, 'sections');
