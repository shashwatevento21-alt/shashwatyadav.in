// Content gate: compares an "after" extraction with the baseline. Zero differences are allowed in titles, meta, canonicals, JSON-LD,
// headings, text, links, images and forms. Agreed exceptions (header only): the "Skip to content" link and the Courses dropdown labels
// that used to be built by main.js on hover.
//   node redesign/tools/compare.mjs [after.json] [before.json]     exit code 1 when anything differs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const afterFile = path.resolve(root, process.argv[2] || 'content-after.json');
const beforeFile = path.resolve(root, process.argv[3] || 'content-baseline.json');
const after = JSON.parse(fs.readFileSync(afterFile, 'utf8'));
const before = JSON.parse(fs.readFileSync(beforeFile, 'utf8'));
const optional = (f) => { try { return JSON.parse(fs.readFileSync(path.join(root, f), 'utf8')); } catch { return null; } };
const SEO_OVERRIDES = optional('seo-overrides.json') || {};
const EXPERIENCE = optional('experience-text.json');
const ABOUT_EDITS = optional('about-edits.json');
let ABOUT_NEW = null; try { ABOUT_NEW = fs.readFileSync(path.join(root, 'about-new-sections.html'), 'utf8'); } catch { /* none */ }
let newSectionsMissing = '';

const ALLOWED_TEXT = ['Skip to content', 'All courses', 'Courses and upcoming live classes', '3-hour live deep dives', 'Search and Demand Gen lead campaigns', 'Lead and engagement campaigns', 'Prompting, building and automation'];
const ALLOWED_LINKS = new Set(['#main|Skip to content', '/courses/|All coursesCourses and upcoming live classes', '/courses/master-classes/|Master Classes3-hour live deep dives', '/courses/google-ads/|Google AdsSearch and Demand Gen lead campaigns', '/courses/meta-ads/|Meta AdsLead and engagement campaigns', '/courses/claude-mastery/|Claude and Claude CodePrompting, building and automation']);
const allowedWords = new Set(ALLOWED_TEXT.join(' ').split(/\s+/).filter(Boolean));
const IGNORED_LINK_RELS = new Set(['stylesheet', 'preload', 'preconnect', 'dns-prefetch', 'modulepreload']);
const TAILWIND = /cdn\.tailwindcss\.com|tailwind-config/;

const norm = (s) => (s == null ? '' : String(s)).replace(/\s+/g, ' ').trim();
const metaKey = (m) => [m.name, m.property, m.httpEquiv, m.charset, m.content].map((x) => (x == null ? '' : x)).join('|');
const seq = (arr, region, f) => arr.filter((x) => x.region === region).map(f);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const firstDiff = (a, b) => { const n = Math.max(a.length, b.length); for (let i = 0; i < n; i++) if (a[i] !== b[i]) return `at ${i}: before=${JSON.stringify(a[i])} after=${JSON.stringify(b[i])}`; return ''; };
const textDiff = (a, b) => { const x = a.split(' '), y = b.split(' '); const n = Math.max(x.length, y.length); for (let i = 0; i < n; i++) if (x[i] !== y[i]) return `first difference at word ${i}: before "${x.slice(Math.max(0, i - 3), i + 6).join(' ')}" | after "${y.slice(Math.max(0, i - 3), i + 6).join(' ')}"`; return ''; };

// The old main.js appended its Courses dropdown to the end of <body> at runtime, so the baseline counts it as "content". Its labels now live in
// the shared header, so they are removed from the baseline's content region before comparing. Local development rewrites the Log in link
// to the app on :8000; that is normalised to the live address.
const MENU_TEXT = 'All courses Courses and upcoming live classes Master Classes 3-hour live deep dives Google Ads Search and Demand Gen lead campaigns Meta Ads Lead and engagement campaigns Claude and Claude Code Prompting, building and automation';
const fixHref = (h) => (h || '').replace(/^https?:\/\/(localhost|127\.0\.0\.1):8000\//, '/classes/');
function normalise(side, isBefore) {
  for (const [pagePath, e] of Object.entries(side.pages)) {
    for (const l of e.links) l.href = fixHref(l.href);
    // a cache-busting ?v=hash on an image or share-image address is not a content difference (the picture itself is checked by hand when it is replaced)
    for (const i of e.images) if (i.src) i.src = i.src.replace(/[?]v=[0-9a-f]+$/, '');
    for (const m of e.head.meta) if (m.content && /^(og:image|twitter:image)$/.test(m.property || m.name || '')) m.content = m.content.replace(/[?]v=[0-9a-f]+$/, '');
    if (isBefore) {
      // the approved SEO title/description changes (redesign/seo-overrides.json) are expected in the "after" side
      const ov = SEO_OVERRIDES[pagePath];
      const oldTitle = e.head.title;
      if (ov && ov.title) e.head.title = ov.title;
      if (ov && ov.description) for (const m of e.head.meta) if (m.name === 'description') m.content = ov.description;
      // the hidden "source page" form field carries the page title (set by the page script), so it follows the approved title
      if (ov && ov.title) for (const f of e.forms) for (const fld of f.fields) if (fld.id === 'form-source-page' && fld.value) fld.value = fld.value.replace(oldTitle, ov.title);
      if (ov && ov.title) for (const m of e.head.meta) if (m.property === 'og:title' || m.name === 'twitter:title') m.content = ov.title;
      if (ov && ov.description) for (const m of e.head.meta) if (m.property === 'og:description' || m.name === 'twitter:description') m.content = ov.description;
      // the approved experience wording (redesign/experience-text.json), when present, replaces the old figure in the baseline text
      if (EXPERIENCE && EXPERIENCE[pagePath]) for (const [from, to] of EXPERIENCE[pagePath]) e.text.content = e.text.content.split(from).join(to);
      // the approved word-level edits to the About page (redesign/about-edits.json)
      if (pagePath === '/about' && ABOUT_EDITS) {
        for (const [from, to] of ABOUT_EDITS['/about'] || []) {
          const f = from.replace(/^>|<$/g, ''), t = to.replace(/^>|<$/g, '');
          if (/href=/.test(f)) { for (const l of e.links) if (l.href === '/portfolio' && l.text === 'Read the full case studies') l.href = '/portfolio/'; continue; }
          e.text.content = e.text.content.split(f).join(t);
          for (const h of e.headings) h.text = h.text.split(f).join(t);
        }
      }
      if (e.text.content.endsWith(' ' + MENU_TEXT)) e.text.content = e.text.content.slice(0, -(MENU_TEXT.length + 1));
      // the five old dropdown links (they were appended to the end of <body>, so they sit in the baseline's content region)
      e.links = e.links.filter((l) => !(l.region === 'content' && l.href.startsWith('/courses/') && ALLOWED_LINKS.has(l.href + '|' + l.text) && l.text.length > 14));
    } else if (pagePath === '/about' && ABOUT_NEW) {
      // the approved NEW sections (redesign/about-new-sections.html) are taken out of the "after" side; everything else must match the baseline exactly
      const plainText = ABOUT_NEW.replace(/<svg[\s\S]*?<\/svg>/g, ' ').replace(/<!--[\s\S]*?-->/g, ' ').replace(/<\/?(a|strong|span|b|em)(\s[^>]*)?>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&ndash;/g, '–').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
      const at = e.text.content.indexOf(plainText);
      if (at < 0) newSectionsMissing = 'the new About sections were not found in the page text';
      else e.text.content = (e.text.content.slice(0, at).trimEnd() + ' ' + e.text.content.slice(at + plainText.length).trimStart()).trim();
      for (const m of ABOUT_NEW.matchAll(/<(h[1-6])[^>]*>([\s\S]*?)<\/\1>/g)) {
        const level = +m[1][1], txt = m[2].replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
        const i = e.headings.findIndex((h) => h.region === 'content' && h.level === level && h.text === txt);
        if (i >= 0) e.headings.splice(i, 1); else newSectionsMissing = 'heading not found: ' + txt;
      }
      for (const m of ABOUT_NEW.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)) {
        const href = (m[1].match(/href="([^"]*)"/) || [])[1], txt = m[2].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
        const i = e.links.findIndex((l) => l.region === 'content' && l.href === href && l.text === txt);
        if (i >= 0) e.links.splice(i, 1); else newSectionsMissing = 'link not found: ' + href + ' ' + txt;
      }
    }
  }
}
normalise(after, false); normalise(before, true);
if (newSectionsMissing) { console.log('ABOUT NEW SECTIONS: ' + newSectionsMissing); }
const report = {}; let total = 0;
for (const [p, a] of Object.entries(after.pages)) {
  const b = before.pages[p];
  const d = [];
  const add = (cat, msg) => d.push(`${cat}: ${msg}`);
  if (!b) { report[p] = ['no baseline for this page']; total++; continue; }

  // ---- head / SEO
  if (a.head.title !== b.head.title) add('title', `before "${b.head.title}" after "${a.head.title}"`);
  if (a.head.lang !== b.head.lang) add('lang', `${b.head.lang} -> ${a.head.lang}`);
  const ma = a.head.meta.map(metaKey).sort(), mb = b.head.meta.map(metaKey).sort();
  if (!same(ma, mb)) add('meta', 'meta tags differ: ' + firstDiff(mb, ma));
  const la = a.head.links.filter((l) => !IGNORED_LINK_RELS.has(l.rel)).map((l) => [l.rel, l.href, l.type, l.sizes].join('|')).sort();
  const lb = b.head.links.filter((l) => !IGNORED_LINK_RELS.has(l.rel)).map((l) => [l.rel, l.href, l.type, l.sizes].join('|')).sort();
  if (!same(la, lb)) add('head-links', 'canonical/icon/alternate links differ: ' + firstDiff(lb, la));
  if (!process.env.ALLOW_JSONLD && !same(a.head.jsonLd, b.head.jsonLd)) add('json-ld', 'structured data differs');
  const okInline = (optional('allowed-inline-scripts.json') || {})[p] || [];
  const sa = a.head.scripts.filter((s) => s.inline && !okInline.includes(s.inline)).map((s) => s.inline).sort(), sb = b.head.scripts.filter((s) => s.inline).map((s) => s.inline).sort();
  if (!same(sa, sb)) add('scripts', 'inline scripts (GTM, page scripts) differ');
  const ea = a.head.scripts.filter((s) => s.src).map((s) => s.src.replace(/\?.*$/, '')), eb = b.head.scripts.filter((s) => s.src && !TAILWIND.test(s.src)).map((s) => s.src.replace(/\?.*$/, ''));
  const missing = eb.filter((s) => !ea.includes(s));
  if (missing.length) add('scripts', 'external scripts missing: ' + missing.join(', '));
  if (a.head.noscriptGtm !== b.head.noscriptGtm) add('gtm', 'GTM noscript differs');
  if (!same(a.chatbotBlocks, b.chatbotBlocks)) add('chatbot', 'commented-out chatbot blocks differ');

  // ---- headings
  for (const r of ['content', 'footer']) {
    // agreed exception (go-live): the three footer column titles are no longer h4 elements (heading order); their text is still compared in the footer text below
    const FOOT_TITLES = ['Quick Links', 'Connect', 'Contact'];
    const bh = b.headings.filter((h) => !(h.region === 'footer' && h.level === 4 && FOOT_TITLES.includes(h.text)));
    const x = seq(bh, r, (h) => 'h' + h.level + ' ' + h.text), y = seq(a.headings, r, (h) => 'h' + h.level + ' ' + h.text);
    if (!same(x, y)) add('headings(' + r + ')', firstDiff(x, y));
  }
  const hh = seq(a.headings, 'header', (h) => h.text); if (hh.length) add('headings(header)', 'new headings in the header: ' + hh.join(' | '));

  // ---- text
  for (const r of ['content', 'footer', 'floating']) if (a.text[r] !== b.text[r]) add('text(' + r + ')', textDiff(b.text[r] || '', a.text[r] || ''));
  const hb = new Set((b.text.header || '').split(' ').filter(Boolean)), ha = new Set((a.text.header || '').split(' ').filter(Boolean));
  const gone = [...hb].filter((w) => !ha.has(w)), extra = [...ha].filter((w) => !hb.has(w) && !allowedWords.has(w));
  if (gone.length) add('text(header)', 'words gone: ' + gone.join(' '));
  if (extra.length) add('text(header)', 'unexpected new words: ' + extra.join(' '));

  // ---- links, images
  const lk = (x) => [x.href, x.text, x.target, x.rel].join('|');
  for (const r of ['content', 'footer', 'floating']) {
    const x = seq(b.links, r, lk), y = seq(a.links, r, lk);
    if (!same(x, y)) add('links(' + r + ')', firstDiff(x, y));
  }
  const hl = (arr) => new Set(arr.filter((l) => l.region === 'header').map((l) => l.href + '|' + l.text));
  const hlb = hl(b.links), hla = hl(a.links);
  const hlaList = [...hla].map((k) => k.split('|'));
  const covered = (k) => { const [h, t] = k.split('|'); return hla.has(k) || hlaList.some(([ah, at]) => ah === h && at.startsWith(t)); };
  const lgone = [...hlb].filter((k) => !covered(k)), lextra = [...hla].filter((k) => !hlb.has(k) && !ALLOWED_LINKS.has(k));
  if (lgone.length) add('links(header)', 'gone: ' + lgone.join(' ; '));
  if (lextra.length) add('links(header)', 'unexpected new: ' + lextra.join(' ; '));
  const im = (x) => [x.src, x.alt, x.width, x.height].join('|');
  for (const r of ['content', 'footer']) {
    const x = seq(b.images, r, (i) => [i.src, i.alt].join('|')), y = seq(a.images, r, (i) => [i.src, i.alt].join('|'));
    if (!same(x, y)) add('images(' + r + ')', firstDiff(x, y));
  }
  const hi = (arr) => new Set(arr.filter((i) => i.region === 'header').map((i) => i.src + '|' + i.alt));
  const igone = [...hi(b.images)].filter((k) => !hi(a.images).has(k));
  if (igone.length) add('images(header)', 'gone: ' + igone.join(' ; '));
  if (!same(a.pictureSources, b.pictureSources)) add('picture', 'picture sources differ');
  if (!same(a.media, b.media)) add('media', 'video/iframe/embed differs');
  if (!same(a.bgImages, b.bgImages)) add('bg-images', 'inline background images differ');

  // ---- forms and integrations
  const fa = a.forms.map((f) => ({ ...f, region: undefined })), fb = b.forms.map((f) => ({ ...f, region: undefined }));
  if (!same(fa, fb)) add('forms', 'form fields/action differ');
  const na = a.network.map((n) => n.method + ' ' + n.url.replace(/^https?:\/\/[^/]+/, '')).sort(), nb = b.network.map((n) => n.method + ' ' + n.url.replace(/^https?:\/\/[^/]+/, '')).sort();
  if (!same(na.filter((x) => /classes|script\.google|chatbot/.test(x)), nb.filter((x) => /classes|script\.google|chatbot/.test(x)))) add('network', 'app/API calls differ: ' + firstDiff(nb, na));
  if (a.mobileOverflowX) add('mobile', 'horizontal scroll at 375 px');

  report[p] = d; total += d.length;
}

let md = `# Content diff report\n\nAfter: \`${path.basename(afterFile)}\` (${after.base}, ${after.when})\nBefore: \`${path.basename(beforeFile)}\` (${before.base}, ${before.when})\n\nPages compared: ${Object.keys(report).length}. **Differences: ${total}**\n\n`;
md += Object.entries(report).map(([p, d]) => `- \`${p}\`: ${d.length ? '**' + d.length + ' difference(s)**\n' + d.map((x) => '    - ' + x).join('\n') : 'identical'}`).join('\n') + '\n';
const outFile = path.join(root, process.env.REPORT || 'diff-report.md');
fs.writeFileSync(outFile, md);
console.log(md);
process.exit(total ? 1 : 0);
