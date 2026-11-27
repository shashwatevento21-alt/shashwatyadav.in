// Heights of the About sections at several widths (after the page has been scrolled through, so everything is rendered).
import fs from 'node:fs';
import { launchChrome } from './cdp.mjs';
const LATER = ['industries', 'results', 'campaigns', 'journey', 'evento', 'services', 'clients', 'skills', 'process', 'certifications', 'built', 'faq', 'at-a-glance', 'more-faq', 'read-more', 'contact'];
const widths = [360, 390, 768, 1024, 1440];
const c = await launchChrome(9357, []);
const out = {};
try {
  for (const w of widths) {
    const p = await c.newPage({ width: w, height: 900, mobile: w < 768 });
    await p.goto('http://127.0.0.1:8090/about', { settle: 1500 }); await p.scrollThrough();
    out[w] = await p.eval(`Object.fromEntries(${JSON.stringify(LATER)}.map((id) => [id, (() => { const e = document.getElementById(id); const cs = getComputedStyle(e); return Math.round(e.getBoundingClientRect().height - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - parseFloat(cs.borderTopWidth) - parseFloat(cs.borderBottomWidth)); })()]))`);
    await p.close();
  }
} finally { await c.close(); }
fs.writeFileSync(new URL('../section-heights.json', import.meta.url), JSON.stringify(out, null, 1));
console.table(out);
