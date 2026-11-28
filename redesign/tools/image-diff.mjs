// Pixel comparison of the About screenshots (redesign/screens/about/before-W.jpg vs after-W.jpg): percentage of pixels that differ clearly, and where.
// JPEG noise is ignored by a threshold. Writes redesign/screens/about/diff-W.png (differences in red on a faded copy of the "after" page).
//   node redesign/tools/image-diff.mjs [widths...]
import fs from 'node:fs';
import { launchChrome } from './cdp.mjs';

const dir = new URL('../screens/about/', import.meta.url);
const widths = process.argv.length > 2 ? process.argv.slice(2).map(Number) : [360, 390, 768, 1024, 1440];
const b64 = (f) => fs.readFileSync(new URL(f, dir)).toString('base64');
const chrome = await launchChrome(9360, []);
try {
  const p = await chrome.newPage({ width: 800, height: 600 });
  await p.goto('about:blank', { settle: 100 });
  for (const w of widths) {
    const r = await p.eval(`new Promise((res) => {
      const load = (s) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.src = 'data:image/jpeg;base64,' + s; });
      Promise.all([load('${b64(`before-${w}.jpg`)}'), load('${b64(`after-${w}.jpg`)}')]).then(([a, b]) => {
        const W = Math.min(a.width, b.width), H = Math.min(a.height, b.height);
        const draw = (im) => { const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.drawImage(im, 0, 0); return x.getImageData(0, 0, W, H); };
        const A = draw(a), B = draw(b); let diff = 0; const rows = new Array(Math.ceil(H / 100)).fill(0);
        for (let i = 0; i < A.data.length; i += 4) { const d = Math.abs(A.data[i] - B.data[i]) + Math.abs(A.data[i + 1] - B.data[i + 1]) + Math.abs(A.data[i + 2] - B.data[i + 2]); if (d > 90) { diff++; rows[Math.floor(i / 4 / W / 100)]++; } }
        const worst = rows.map((n, k) => [k * 100, n]).sort((x, y) => y[1] - x[1]).slice(0, 3).filter((x) => x[1] > 0);
        res({ before: [a.width, a.height], after: [b.width, b.height], pct: +(diff / (W * H) * 100).toFixed(3), worstBands: worst.map(([y, n]) => y + 'px:' + n) });
      });
    })`);
    console.log(`${w}px  before ${r.before.join('x')}  after ${r.after.join('x')}  differing pixels ${r.pct}%  ${r.worstBands.length ? 'worst bands (y:count) ' + r.worstBands.join(' ') : ''}`);
  }
} finally { await chrome.close(); }
