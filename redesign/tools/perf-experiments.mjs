// About page performance experiments. The real page is NOT changed: variants are written to redesign/experiments/ (served by serve.mjs on :8090)
// and measured under 4x CPU slowdown: long-task blocking time (like Lighthouse's TBT), layout / style / script time, from navigation start.
//   node redesign/tools/perf-experiments.mjs
import fs from 'node:fs';
import { launchChrome } from './cdp.mjs';

const root = new URL('../../', import.meta.url);
const dir = new URL('redesign/experiments/', root);
fs.mkdirSync(dir, { recursive: true });
const src = fs.readFileSync(new URL('about.html', root), 'utf8');
const journey = fs.readFileSync(new URL('assets/js/journey.js', root), 'utf8');
const LATER = ['industries', 'results', 'campaigns', 'journey', 'evento', 'services', 'clients', 'skills', 'process', 'certifications', 'built', 'faq', 'at-a-glance', 'more-faq', 'read-more', 'contact'];
const cvCss = `<style>${LATER.map((i) => 'section#' + i).join(',')}{content-visibility:auto;contain-intrinsic-size:auto 800px}</style>`;
const variants = {
  'E0-control': (h) => h,
  'E1-content-visibility': (h) => h.replace('</head>', cvCss + '\n</head>'),
  'E2-defer-scripts': (h) => h.replace(/<script src="(\/assets\/js\/(?:journey|about)\.js[^"]*)"><\/script>/g, '<script defer src="$1"></script>'),
  'E3-both': (h) => variants['E2-defer-scripts'](variants['E1-content-visibility'](h)),
  'E5-no-reveal-layers': (h) => h.replace('</head>', '<style>.abt-js .abt-reveal,.journey-js .journey-chapter{opacity:1!important;transform:none!important;transition:none!important}</style></head>'),
  'E6-E3+no-reveal-layers': (h) => variants['E5-no-reveal-layers'](variants['E3-both'](h)),
  'E4-both+no-forced-layout': (h) => variants['E3-both'](h).replace(/\/assets\/js\/journey\.js[^"]*/, '/redesign/experiments/journey-e4.js'),
};
fs.writeFileSync(new URL('journey-e4.js', dir), journey.replace(/^(\s*)update\(\);$/m, '$1window.requestAnimationFrame(update);'));
for (const [name, f] of Object.entries(variants)) fs.writeFileSync(new URL(name + '.html', dir), f(src));

const observer = `(() => { window.__lt = []; try { new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lt.push([e.startTime, e.duration]); }).observe({ type: 'longtask', buffered: true }); } catch (e) {} })();`;
const med = (a) => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];
const chrome = await launchChrome(9355, []);
const rows = [];
try {
  for (const name of (process.env.ONLY ? process.env.ONLY.split(',') : Object.keys(variants))) {
    const runs = [];
    for (let i = 0; i < 3; i++) {
      const p = await chrome.newPage({ width: 390, height: 844, mobile: true });
      await p.cdp('Emulation.setCPUThrottlingRate', { rate: 4 });
      await p.cdp('Performance.enable', {});
      await p.cdp('Page.addScriptToEvaluateOnNewDocument', { source: observer });
      await p.goto(`http://127.0.0.1:8090/redesign/experiments/${name}.html`, { settle: 2500 });
      const m = Object.fromEntries((await p.cdp('Performance.getMetrics', {})).metrics.map((x) => [x.name, x.value]));
      const lt = await p.eval('window.__lt');
      runs.push({ tbt: lt.reduce((a, [, d]) => a + Math.max(0, d - 50), 0), long: lt.length, layout: m.LayoutDuration * 1000, style: m.RecalcStyleDuration * 1000, script: m.ScriptDuration * 1000, task: m.TaskDuration * 1000 });
      await p.close();
    }
    const r = (k) => Math.round(med(runs.map((x) => x[k])));
    rows.push({ variant: name, 'blocking ms': r('tbt'), 'long tasks': r('long'), 'layout ms': r('layout'), 'style ms': r('style'), 'script ms': r('script'), 'all tasks ms': r('task') });
  }
} finally { await chrome.close(); }
console.table(rows);
fs.writeFileSync(new URL('redesign/perf-experiments.json', root), JSON.stringify(rows, null, 1));
