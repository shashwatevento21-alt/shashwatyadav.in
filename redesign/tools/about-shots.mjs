// About page, before (live) vs after (local build): full-page screenshots at 360 / 390 / 768 / 1024 / 1440, horizontal-scroll check, and the line
// count of the edited / new headings at 360 px.   node redesign/tools/about-shots.mjs      (needs serve.mjs on :8090)
import fs from 'node:fs';
import { launchChrome } from './cdp.mjs';

const dir = new URL('../screens/about/', import.meta.url);
fs.mkdirSync(dir, { recursive: true });
const widths = [360, 390, 768, 1024, 1440];
const sides = [['before', 'https://shashwatyadav.com/about'], ['after', 'http://test.local:8090/about']];
const probe = `(() => {
  const lines = (el) => { const cs = getComputedStyle(el); const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.2; return Math.round(el.getBoundingClientRect().height / lh); };
  const heads = [...document.querySelectorAll('h2, h3')].filter((h) => /Shashwat/.test(h.textContent) && !h.closest('.journey-item, .abt-faq'));
  return { overflow: document.documentElement.scrollWidth - innerWidth, headings: heads.map((h) => lines(h) + ' lines: ' + h.textContent.trim().slice(0, 50)).filter((x) => parseInt(x) >= 3) };
})()`;
const chrome = await launchChrome(9353, ['--host-resolver-rules=MAP test.local 127.0.0.1']);
try {
  for (const [side, url] of sides) for (const w of widths) {
    const pg = await chrome.newPage({ width: w, height: 900, mobile: w < 768 });
    await pg.goto(url, { settle: 1500 }); await pg.scrollThrough();
    const r = await pg.eval(probe);
    await pg.screenshot(new URL(`${side}-${w}.jpg`, dir).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
    console.log(side, w, 'overflow', r.overflow, '| headings with 3+ lines:', r.headings.length ? r.headings.join(' ; ') : 'none');
    await pg.close();
  }
} finally { await chrome.close(); }
