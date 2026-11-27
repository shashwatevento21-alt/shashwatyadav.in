// About page regression check, live (today's page) vs the local build, at 360 / 390 / 768 / 1024 / 1440:
//  - every in-page anchor (and a career-map chapter hash) lands in the same place
//  - the career map's progress line (--j-progress) draws the same at the top, middle and bottom of the map
//  - page height, horizontal scroll, and the first FAQ / chapter toggles still work
//   node redesign/tools/about-regression.mjs
import fs from 'node:fs';
import { launchChrome } from './cdp.mjs';

const sides = { live: 'https://shashwatyadav.com/about', local: 'http://test.local:8090/about' };
const ids = ['who', 'approach', 'glance', 'industries', 'results', 'campaigns', 'journey', 'journey-evento', 'evento', 'services', 'clients', 'skills', 'process', 'certifications', 'built', 'faq', 'at-a-glance', 'more-faq', 'read-more', 'contact'];
const widths = [360, 390, 768, 1024, 1440];
const chrome = await launchChrome(9358, ['--host-resolver-rules=MAP test.local 127.0.0.1']);
const res = {};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  for (const [side, url] of Object.entries(sides)) for (const w of widths) {
    const r = { anchors: {}, progress: {} };
    for (const id of ids) {
      const p = await chrome.newPage({ width: w, height: 900, mobile: w < 768 });
      await p.goto(`${url}#${id}`, { settle: 1800 });
      r.anchors[id] = await p.eval(`(() => { const e = document.getElementById(${JSON.stringify(id)}); if (!e) return null; return Math.round(e.getBoundingClientRect().top); })()`);
      await p.close();
    }
    const p = await chrome.newPage({ width: w, height: 900, mobile: w < 768 });
    await p.goto(url, { settle: 1500 });
    const read = () => p.eval(`(() => { const r = document.querySelector('.journey-route'); return r ? getComputedStyle(r).getPropertyValue('--j-progress').trim() : null; })()`);
    r.progress.top = await read();
    for (const [name, frac] of [['enter', -0.1], ['mid', 0.5], ['late', 0.85], ['end', 1.05]]) {
      await p.eval(`(() => { const j = document.getElementById('journey').getBoundingClientRect(); window.scrollTo(0, scrollY + j.top + j.height * ${frac} - innerHeight * 0.4); })()`);
      await sleep(900);
      r.progress[name] = await read();
    }
    // the toggles still work: a chapter card and an FAQ item
    r.toggles = await p.eval(`(() => { const b = document.querySelector('.journey-toggle'); const before = b.getAttribute('aria-expanded'); b.click(); const after = b.getAttribute('aria-expanded'); const q = document.querySelector('.abt-q'); const qb = q.getAttribute('aria-expanded'); q.click(); return { chapter: before + '>' + after, faq: qb + '>' + q.getAttribute('aria-expanded') }; })()`);
    r.height = await p.eval('document.documentElement.scrollHeight');
    r.overflow = await p.eval('document.documentElement.scrollWidth - innerWidth');
    await p.close();
    res[`${side}-${w}`] = r;
  }
} finally { await chrome.close(); }
fs.writeFileSync(new URL('../about-regression.json', import.meta.url), JSON.stringify(res, null, 1));
let bad = 0;
for (const w of widths) {
  const a = res[`live-${w}`], b = res[`local-${w}`];
  const anchorDiffs = ids.filter((id) => Math.abs((a.anchors[id] ?? 0) - (b.anchors[id] ?? 0)) > 6).map((id) => `${id}: ${a.anchors[id]} vs ${b.anchors[id]}`);
  const progDiffs = Object.keys(a.progress).filter((k) => Math.abs(parseFloat(a.progress[k]) - parseFloat(b.progress[k])) > 0.03).map((k) => `${k}: ${a.progress[k]} vs ${b.progress[k]}`);
  const sameToggles = JSON.stringify(a.toggles) === JSON.stringify(b.toggles);
  console.log(`${w}px  anchors ${anchorDiffs.length ? 'DIFF ' + anchorDiffs.join('; ') : 'same (±6px)'} | progress ${progDiffs.length ? 'DIFF ' + progDiffs.join('; ') : 'same'} (${Object.entries(b.progress).map(([k, v]) => k + '=' + v).join(' ')}) | toggles ${sameToggles ? 'same' : 'DIFF'} | height ${a.height} vs ${b.height} | overflow ${a.overflow}/${b.overflow}`);
  if (anchorDiffs.length || progDiffs.length || !sameToggles) bad++;
}
console.log(bad ? `${bad} width(s) with differences` : 'no differences');
