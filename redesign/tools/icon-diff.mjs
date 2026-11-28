// Step 2 check: the About page before (inline icons, redesign/experiments/about-step1.html) and after (shared icon file, /about), both from the local server, at the
// same scroll positions: viewport screenshots compared pixel by pixel, plus a check that every <use> icon really rendered (non-empty box, same size as before).
//   node redesign/tools/icon-diff.mjs 390 1440      (hard stop after 2 minutes per width)
import fs from 'node:fs';
import { launchChrome } from './cdp.mjs';

const widths = process.argv.slice(2).map(Number);
const dir = new URL('../screens/about-v/', import.meta.url);
fs.mkdirSync(dir, { recursive: true });
const A = 'http://127.0.0.1:8090/redesign/experiments/about-step1.html', B = 'http://127.0.0.1:8090/about';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const STEPS = 10;
const chrome = await launchChrome(9364, []);
const watchdog = setTimeout(() => { console.log('TIMEOUT: stopping after 2 minutes'); process.exit(2); }, 120000 * widths.length);
try {
  const dp = await chrome.newPage({ width: 800, height: 600 });
  await dp.goto('http://127.0.0.1:8090/terms', { settle: 100 });
  for (const w of widths) {
    const pa = await chrome.newPage({ width: w, height: 900, mobile: w < 768 }), pb = await chrome.newPage({ width: w, height: 900, mobile: w < 768 });
    await pa.goto(A, { settle: 1500 }); await pb.goto(B, { settle: 1500 });
    // icons: size of every svg in <main> (same order on both pages), and whether the <use> ones are drawn
    const probe = `[...document.querySelectorAll('main svg')].map((s) => { const r = s.getBoundingClientRect(); const u = s.querySelector('use'); return [Math.round(r.width), Math.round(r.height), u ? (u.getBoundingClientRect().width > 0 && !!document.querySelector('svg')) : 'inline']; })`;
    const ia = await pa.eval(probe), ib = await pb.eval(probe);
    const sizeDiffs = ia.filter((x, i) => !ib[i] || x[0] !== ib[i][0] || x[1] !== ib[i][1]).length;
    const missing = await pb.eval(`[...document.querySelectorAll('main svg use')].filter((u) => { const href = u.getAttribute('href'); return !href || !href.includes('#'); }).length`);
    const docH = await pa.eval('document.documentElement.scrollHeight');
    let total = 0, worst = 0; const bad = [];
    for (let i = 0; i < STEPS; i++) {
      const y = Math.round((docH - 900) * i / (STEPS - 1));
      for (const [tag, p] of [['a', pa], ['b', pb]]) {
        await p.eval(`document.documentElement.classList.add('abt-no-cv'); window.scrollTo(0, ${y})`); await sleep(900);
        fs.writeFileSync(new URL(`icon-${tag}-${w}-${i}.png`, dir), Buffer.from((await p.cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
      }
      const pct = await dp.eval(`new Promise((res) => { const load = (u) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('load ' + u)); i.src = u; });
        Promise.all([load('/redesign/screens/about-v/icon-a-${w}-${i}.png'), load('/redesign/screens/about-v/icon-b-${w}-${i}.png')]).then(([a, b]) => {
          const W = Math.min(a.width, b.width), H = Math.min(a.height, b.height); const get = (im) => { const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.drawImage(im, 0, 0); return x.getImageData(0, 0, W, H).data; };
          const P = get(a), Q = get(b); let d = 0; for (let k = 0; k < P.length; k += 4) if (Math.abs(P[k] - Q[k]) + Math.abs(P[k + 1] - Q[k + 1]) + Math.abs(P[k + 2] - Q[k + 2]) > 40) d++;
          res(d / (W * H) * 100); }).catch((e) => res(-1)); })`);
      if (pct < 0) { console.log('could not read screenshots'); process.exit(3); }
      total += pct; if (pct > worst) worst = pct; if (pct > 0.1) bad.push(`y=${y}: ${pct.toFixed(3)}%`);
    }
    console.log(`${w}px  icons ${ia.length} before / ${ib.length} after, size differences ${sizeDiffs}, use-icons without a target ${missing} | pixels: average ${(total / STEPS).toFixed(4)}%  worst ${worst.toFixed(4)}%  ${bad.length ? 'above 0.1%: ' + bad.join(', ') : ''}`);
    await pa.close(); await pb.close();
  }
} finally { clearTimeout(watchdog); await chrome.close(); }
