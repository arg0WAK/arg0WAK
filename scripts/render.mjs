// Builds assets/*.svg and README.md from data/config.json and data/logo.txt. No dependencies.
// Usage: node scripts/render.mjs
import { readFileSync, writeFileSync, rmSync, mkdirSync } from 'node:fs';

const root = new URL('..', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const cfg = JSON.parse(read('data/config.json'));
const logo = read('data/logo.txt').replace(/\s+$/, '').split('\n');

const THEMES = { dark: ['#f0f6fc', '#8b949e'], light: ['#1f2328', '#6e7781'] };
const SIZES = { wide: 900, narrow: 420 };
const DURATION = 2.8; // seconds per glitch loop: lower is faster
const BURSTS = [[0, 16], [44, 56], [76, 82]]; // glitch windows, in % of the loop

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
let seed = 42;
const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const pick = (a) => a[Math.floor(rnd() * a.length)];

function wrap(text, max) {
  const lines = [''];
  for (let word of String(text).split(/\s+/).filter(Boolean)) {
    while (word.length > max) { lines.push(word.slice(0, max)); word = word.slice(max); }
    const last = lines.at(-1);
    if (!last) lines[lines.length - 1] = word;
    else if (last.length + 1 + word.length <= max) lines[lines.length - 1] += ` ${word}`;
    else lines.push(word);
  }
  return lines.filter(Boolean);
}

// ---- logo with glitch
function glitchLogo(w) {
  seed = 42;
  const cols = Math.max(...logo.map((l) => [...l].length));
  const cw = Math.min(10, (w - 100) / cols);
  const ch = cw * 1.7;
  const x0 = (w - cols * cw) / 2;
  const y0 = 20;
  const k = cw / 10;
  const rect = (x, y, rw, rh, o, extra = '') => `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${(rw + 0.3).toFixed(1)}" height="${(rh + 0.3).toFixed(1)}" fill-opacity="${o}"${extra}/>`;
  const rows = logo.map((line, r) => [...line].flatMap((c, i) => {
    if (c === ' ') return [];
    const top = y0 + r * ch + (c === '▄' ? ch / 2 : 0);
    const half = c === '▀' || c === '▄';
    return [[x0 + i * cw, top, cw, half ? ch / 2 : ch, { '▓': 0.85, '▒': 0.65, '░': 0.45 }[c] ?? 1]];
  }));

  const ticks = BURSTS.flatMap(([a, b]) => Array.from({ length: (b - a) / 2 }, (_, i) => a + i * 2));
  const css = [];
  const anim = (name, during, calm, style) => {
    const frames = [...ticks.map((p) => [p, during(p)]), ...BURSTS.map(([, b]) => [b, calm]), [100, calm]].sort((a, b) => a[0] - b[0]);
    css.push(`@keyframes ${name}{${frames.map(([p, v]) => `${p}%{${style(v)}}`).join('')}}.${name}{animation:${name} ${DURATION}s steps(1,end) infinite}`);
  };
  rows.forEach((_, r) => anim(`s${r}`, () => pick([0, 0, 0, 0, -44, -20, -10, 12, 24, 40]) * k, 0, (v) => `transform:translateX(${v.toFixed(1)}px)`));
  for (let i = 0; i < 8; i += 1) anim(`d${i}`, (p) => (rnd() < (p < 10 ? 0.4 : 0.07) ? 0 : 1), 1, (v) => `opacity:${v}`);

  const main = rows.map((cells, r) => `<g class="s${r}">${cells.map((c) => rect(...c, ` class="d${Math.floor(rnd() * 8)}"`)).join('')}</g>`).join('');
  const all = rows.flat().map((c) => rect(...c)).join('');
  let ghosts = '';
  for (const [name, sign] of [['e1', -1], ['e2', 1]]) {
    anim(name, () => [sign * pick([8, 14, 24, 36]) * k, pick([-4, 0, 0, 4]) * k, pick([0.12, 0.2, 0.28])], [0, 0, 0],
      ([x, y, o]) => `transform:translate(${x.toFixed(1)}px,${y.toFixed(1)}px);opacity:${o}`);
    ghosts += `<g class="${name}" opacity="0">${all}</g>`;
  }
  let noise = '';
  for (let i = 0; i < 6; i += 1) {
    anim(`n${i}`, () => [rnd() < 0.45 ? 1 : 0, pick([-60, -40, -20, 0, 20, 40, 60]) * k], [0, 0], ([o, x]) => `opacity:${o};transform:translateX(${x.toFixed(1)}px)`);
    noise += `<rect class="n${i}" opacity="0" x="${(x0 + rnd() * (cols * cw - 110 * k)).toFixed(1)}" y="${(y0 + rnd() * logo.length * ch).toFixed(1)}" width="${pick([30, 60, 110]) * k}" height="${pick([2, 4, 8]) * k}"/>`;
  }
  return { body: ghosts + main + noise, css: css.join(''), h: Math.ceil(y0 + logo.length * ch + 20) };
}

// ---- output
rmSync(new URL('assets/', root), { recursive: true, force: true });
mkdirSync(new URL('assets/', root), { recursive: true });

function emit(name, label, draw) {
  for (const [size, w] of Object.entries(SIZES)) {
    const { body, h, css = '' } = draw(w, size === 'wide');
    for (const [theme, [ink, dim]] of Object.entries(THEMES)) {
      const style = `rect,text{fill:${ink}}text{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,'DejaVu Sans Mono',monospace;font-size:14px;white-space:pre}`
        + `.dim{fill:${dim}}.ln{stroke:${dim};stroke-dasharray:2 5}.cur{animation:blink 1s steps(1) infinite}@keyframes blink{50%{opacity:0}}${css}`
        + '@media (prefers-reduced-motion:reduce){*{animation:none!important}}';
      writeFileSync(new URL(`assets/${name}-${size}-${theme}.svg`, root),
        `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}"><style>${style}</style>${body}</svg>\n`);
    }
  }
}
const pad = (w) => (w > 500 ? 125 : 10); // left edge of the text column
const text = (x, y, s, cls = '') => `<text x="${x}" y="${y}"${cls ? ` class="${cls}"` : ''}>${esc(s)}</text>`;
const rule = (w, y) => `<line class="ln" x1="${pad(w)}" x2="${w - pad(w)}" y1="${y}" y2="${y}"/>`;
const chars = (px) => Math.floor(px / 8.5);
const heading = (name, title) => emit(name, title, (w) => ({ h: 42, body: text(pad(w), 28, `[ ${title} ]`, 'dim') }));

emit('logo', cfg.user, (w) => glitchLogo(w));

emit('tagline', cfg.tagline, (w) => {
  const x = pad(w);
  const lines = wrap(cfg.tagline, chars(w - 2 * x) - 4);
  const last = lines.at(-1) ?? '';
  const y = 34 + Math.max(lines.length - 1, 0) * 22;
  return {
    h: y + 16,
    body: rule(w, 6) + text(x, 34, '>') + lines.map((l, i) => text(x + 18, 34 + i * 22, l)).join('')
      + `<rect class="cur" x="${(x + 26 + last.length * 8.45).toFixed(0)}" y="${y - 13}" width="8" height="16"/>`,
  };
});

heading('h-projects', 'PROJECTS');
cfg.projects.forEach(([repo, desc], i) => emit(`project-${i}`, `${repo}: ${desc}`, (w, wide) => {
  const x = pad(w);
  if (wide) {
    const name = repo.length > 31 ? `${repo.slice(0, 30)}…` : repo;
    const lines = wrap(desc, chars(w - x - (x + 280)));
    return { h: 8 + lines.length * 19, body: text(x, 19, name) + lines.map((l, n) => text(x + 280, 19 + n * 19, l, 'dim')).join('') };
  }
  const names = wrap(repo, chars(w - 2 * x));
  const lines = wrap(desc, chars(w - 2 * x));
  return {
    h: 12 + (names.length + lines.length) * 19,
    body: names.map((l, n) => text(x, 19 + n * 19, l)).join('') + lines.map((l, n) => text(x, 19 + (names.length + n) * 19, l, 'dim')).join(''),
  };
}));

const groups = Object.entries(cfg.stack);
heading('h-stack', 'STACK');
emit('stack', groups.map(([k, v]) => `${k}: ${v.join(', ')}`).join('; '), (w) => {
  const x = pad(w);
  const col = Math.max(70, ...groups.map(([k]) => k.length * 8.5 + 18));
  const max = chars(w - 2 * x - col);
  let y = 0; let body = '';
  for (const [key, items] of groups) {
    // Wrap between items, so a name like "VS Code" never splits.
    const lines = [];
    for (const item of items) {
      if (lines.length && `${lines.at(-1)} · ${item}`.length <= max) lines[lines.length - 1] += ` · ${item}`;
      else lines.push(item);
    }
    lines.forEach((l, i) => { y += 23; body += (i ? '' : text(x, y, key, 'dim')) + text(x + col, y, l); });
  }
  return { h: y + 24, body: body + rule(w, y + 20) };
});

// ---- notices: rendered as themed SVGs (heading + body), same visual family as PROJECTS/STACK
cfg.notices?.forEach((n, i) => {
  heading(`notice-${i}-h`, n.label);
  emit(`notice-${i}`, `${n.label}: ${n.lines.filter(Boolean).join(' ')}`, (w) => {
    const x = pad(w);
    const max = chars(w - 2 * x);
    let y = 0; let body = '';
    for (const line of n.lines) {
      if (line === '') { y += 10; continue; }
      const cls = line.trimStart().startsWith('*') ? 'dim' : '';
      // Keep short/aligned lines (like "LABEL  :: value") exactly as padded; only
      // word-wrap the ones that are actually too long for the box, so wrapping
      // never destroys the manual column alignment baked into the shorter lines.
      const subs = line.length > max ? wrap(line, max) : [line];
      for (const sub of subs) { y += 20; body += text(x, y, sub, cls); }
    }
    return { h: y + 24, body: body + rule(w, y + 20) };
  });
});

// ---- footer links: small single-size badges, so they pick up the site ink color
// instead of the browser's default blue/underlined link style
function emitBadge(name, label) {
  const w = Math.ceil(label.length * 8.6 + 24);
  const h = 24;
  for (const [theme, [ink]] of Object.entries(THEMES)) {
    const style = `text{fill:${ink};font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,'DejaVu Sans Mono',monospace;font-size:14px;white-space:pre}`;
    writeFileSync(new URL(`assets/${name}-${theme}.svg`, root),
      `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}">`
      + `<style>${style}</style>${text(4, 17, label)}</svg>\n`);
  }
}
const linkEntries = Object.entries(cfg.links);
linkEntries.forEach(([label], i) => emitBadge(`link-${i}`, label));

// ---- README
const base = `https://raw.githubusercontent.com/${cfg.user}/${cfg.user}/HEAD/assets`;
const pic = (name, alt) => '<picture>'
  + ['narrow-dark', 'narrow-light', 'wide-dark'].map((v) => {
    const [size, theme] = v.split('-');
    const media = [size === 'narrow' ? '(max-width: 600px)' : '', `(prefers-color-scheme: ${theme})`].filter(Boolean).join(' and ');
    return `<source media="${media}" srcset="${base}/${name}-${v}.svg">`;
  }).join('')
  + `<img src="${base}/${name}-wide-light.svg" alt="${esc(alt)}" width="100%"></picture>`;
const badge = (name, label) => `<picture><source media="(prefers-color-scheme: dark)" srcset="${base}/${name}-dark.svg">`
  + `<img src="${base}/${name}-light.svg" alt="${esc(label)}"></picture>`;

writeFileSync(new URL('README.md', root), [
  '<!-- Generated file: edit data/config.json, not this one. -->',
  '', pic('logo', cfg.user),
  pic('tagline', cfg.tagline),
  '', pic('h-projects', 'Projects'),
  ...cfg.projects.map(([repo, desc], i) => `<a href="https://github.com/${cfg.user}/${repo}">${pic(`project-${i}`, `${repo}: ${desc}`)}</a>`),
  '', pic('h-stack', 'Stack'),
  pic('stack', groups.map(([k, v]) => `${k}: ${v.join(', ')}`).join('; ')),
  ...(cfg.notices?.length
    ? cfg.notices.flatMap((n, i) => ['', pic(`notice-${i}-h`, n.label), pic(`notice-${i}`, n.label)])
    : []),
  '',
  `<p align="center">${linkEntries.map(([label, url], i) => `<a href="${url}">${badge(`link-${i}`, label)}</a>`).join(' &nbsp;/&nbsp; ')}</p>`,
  '',
].join('\n'));
console.log('render: ok');
