// Visual regression for the About page: viewport screenshots at the same scroll positions on today's live page and on the local build, at 360 / 390 / 768 /
// 1024 / 1440, compared pixel by pixel (a threshold ignores image noise). Pass widths as arguments to run fewer.
//   node redesign/tools/about-visual.mjs [widths...]
import fs from 'node:fs';
import { launchChrome } from './cdp.mjs';

const widths = process.argv.length > 2 ? process.argv.slice(2).map(Number) : [360, 390, 768, 1024, 1440];
const dir = new URL('../screens/about-v/', import.meta.url);
fs.mkdirSync(dir, { recursive: true });
const sides = { live: 'https://shashwatyadav.com/about', local: 'http://test.local:8090/about' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const chrome = await launchChrome(9361, ['--host-resolver-rules=MAP test.local 127.0.0.1']);
const STEPS = 12;
try {
  const dp = await chrome.newPage({ width: 800, height: 600 });
  await dp.goto('http://127.0.0.1:8090/terms', { settle: 100 }); // same origin as the images, so the canvas can read them
  const rowsAll = [];
  for (const w of widths) {
    const pages = {};
    for (const [side, url] of Object.entries(sides)) { const p = await chrome.newPage({ width: w, height: 900, mobile: w < 768 }); await p.goto(url, { settle: 2000 }); pages[side] = p; }
    const docH = await pages.live.eval('document.documentElement.scrollHeight');
    let worst = 0, total = 0, n = 0; const bad = [];
    for (let i = 0; i < STEPS; i++) {
      const y = Math.round((docH - 900) * i / (STEPS - 1));
      const shots = {};
      for (const [side, p] of Object.entries(pages)) {
        await p.eval(`window.scrollTo(0, ${y})`); await sleep(1100);
        shots[side] = (await p.cdp('Page.captureScreenshot', { format: 'png' })).data;
        fs.writeFileSync(new URL(`${side}-${w}-${i}.png`, dir), Buffer.from(shots[side], 'base64'));
      }
      const pct = await dp.eval(`new Promise((res) => { const load = (u) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.src = u; });
        Promise.all([load('/redesign/screens/about-v/live-${w}-${i}.png'), load('/redesign/screens/about-v/local-${w}-${i}.png')]).then(([a, b]) => { const W = Math.min(a.width, b.width), H = Math.min(a.height, b.height);
          const get = (im) => { const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.drawImage(im, 0, 0); return x.getImageData(0, 0, W, H).data; };
          const A = get(a), B = get(b); let d = 0; for (let k = 0; k < A.length; k += 4) if (Math.abs(A[k] - B[k]) + Math.abs(A[k + 1] - B[k + 1]) + Math.abs(A[k + 2] - B[k + 2]) > 60) d++;
          res(d / (W * H) * 100); }); })`);
      total += pct; n++; if (pct > worst) worst = pct; if (pct > 0.5) bad.push(`y=${y}: ${pct.toFixed(2)}%`);
    }
    for (const p of Object.values(pages)) await p.close();
    console.log(`${w}px  ${STEPS} viewports  average ${(total / n).toFixed(3)}%  worst ${worst.toFixed(3)}%  ${bad.length ? 'above 0.5%: ' + bad.join(', ') : 'none above 0.5%'}`);
    rowsAll.push({ w, avg: total / n, worst });
  }
  fs.writeFileSync(new URL('../about-visual.json', import.meta.url), JSON.stringify(rowsAll, null, 1));
} finally { await chrome.close(); }
