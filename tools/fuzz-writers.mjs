#!/usr/bin/env node
// Searches for carriers: anything that makes page data appear inside a legacy template's subtree
// in the same task the template is parsed, which turns escaped text into AngularJS template source.
//
//   node tools/fuzz-writers.mjs                       # the native sweep
//   node tools/fuzz-writers.mjs --mode control        # positive control, a connect-time widget
//   node tools/fuzz-writers.mjs --mode both --out evidence/fuzz-writers.jsonl
//
// The oracle is the bridge's own two statements (upgrade_helper.ts#L253-L256), with nothing else
// on the page:
//
//   host.innerHTML = template;    // host is attached to the live document
//   read(host);                   // same task, before anything can await
//
// A window is a hit when the marker, which only exists elsewhere on the page and never in the
// template, shows up in the subtree's text or in any attribute value (AngularJS interpolates
// attributes too). Sync hits are carriers. Clean windows are parked and read again after two
// frames and 150 ms; hits there are recorded as late and are not carriers, because the compile
// has already run by then.
import {writeFile, mkdir} from 'node:fs/promises';
import {dirname} from 'node:path';
import {evaluate, launch} from './lib/cdp.mjs';

const USAGE = [
  'Usage: node tools/fuzz-writers.mjs [options]',
  '',
  '  --mode native|control|both   native: nothing defined (default). control: a connect-time widget',
  '  --out PATH                   write JSONL: per-mode totals plus one row per hit family',
  '  --chrome PATH                Chrome binary',
  '  --headed                     show the window',
  '  --async-sample N             clean windows kept for one late re-read (default 4000)',
].join('\n');

function parseArgs(argv) {
  const options = {mode: 'native', out: null, chrome: null, headed: false, asyncSample: 4000};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      console.log(USAGE);
      process.exit(0);
    } else if (arg === '--mode') options.mode = argv[++i];
    else if (arg === '--out') options.out = argv[++i];
    else if (arg === '--chrome') options.chrome = argv[++i];
    else if (arg === '--headed') options.headed = true;
    else if (arg === '--async-sample') options.asyncSample = Number(argv[++i]);
    else throw new Error('Unknown option: ' + arg + '\n\n' + USAGE);
  }
  if (!['native', 'control', 'both'].includes(options.mode)) throw new Error(USAGE);
  return options;
}

// Everything below this line runs in the page.
const SWEEP = `(async (mode, asyncSample) => {
  const MARKER = 'ZZMARK';

  // ---- the element corpus -------------------------------------------------
  const HTML = ('a abbr address area article aside audio b base bdi bdo blockquote body br button ' +
    'canvas caption cite code col colgroup data datalist dd del details dfn dialog div dl dt em ' +
    'embed fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 head header hgroup hr html i ' +
    'iframe img input ins kbd label legend li link main map mark menu meta meter nav noscript ' +
    'object ol optgroup option output p param picture pre progress q rp rt ruby s samp script ' +
    'search section select selectedcontent slot small source span strong style sub summary sup ' +
    'table tbody td template textarea tfoot th thead time title tr track u ul var video wbr ' +
    'fencedframe listbox permission').split(' ');
  const SVG = ('svg g defs use symbol text tspan textPath foreignObject image rect circle ellipse ' +
    'line polyline polygon path marker pattern mask clipPath linearGradient radialGradient stop ' +
    'filter feImage feBlend animate set animateTransform switch desc title metadata view a script ' +
    'style').split(' ');
  const MATHML = ('math mrow mi mn mo ms mtext mspace msqrt mfrac msup msub msubsup munder mover ' +
    'munderover mmultiscripts mtable mtr mtd maction semantics annotation annotation-xml merror ' +
    'mpadded mphantom mstyle').split(' ');

  // Attribute shapes. Each is applied to every element, so the sweep covers the attributes that
  // make an element reference, mirror or adopt something else in the page.
  const SHAPES = [
    {name: 'bare', attrs: ''},
    {name: 'ids', attrs: ' id="t" name="t" class="t"'},
    {name: 'refs', attrs: ' for="src" form="srcform" list="srclist" href="#src" xlink:href="#src" src="#src" data="#src" use="#src"'},
    {name: 'labels', attrs: ' label="l" value="v" title="t" alt="a" placeholder="p" aria-label="al" aria-labelledby="src" aria-describedby="src"'},
    {name: 'state', attrs: ' open selected checked autofocus popover="auto" hidden="until-found" shadowrootmode="open" slot="s" dirname="d" contenteditable="true"'},
    {name: 'mirror', attrs: ' behavior="mirror" part="p" exportparts="p" itemprop="i" headers="src" scope="row"'},
  ];

  // Containers: each puts the marker somewhere a template could reach from, and exposes #host.
  // The last ones reproduce the shapes the known carriers need.
  const CONTAINERS = [
    {name: 'sibling-text', html: '<div class="row"><span class="owner">' + MARKER + '</span><span id="host"></span></div>'},
    {name: 'ancestor-attr', html: '<div class="row" title="' + MARKER + '" data-owner="' + MARKER + '" aria-label="' + MARKER + '"><span id="host"></span></div>'},
    {name: 'parent-text', html: '<div class="row">' + MARKER + '<span id="host"></span></div>'},
    {name: 'labelled', html: '<div class="row"><label id="src" for="t">' + MARKER + '</label><span id="host"></span></div>'},
    {name: 'form-values', html: '<form id="srcform" name="srcform"><input id="src" name="src" value="' + MARKER + '"><textarea>' + MARKER + '</textarea><span id="host"></span></form>'},
    {name: 'datalist', html: '<div><datalist id="srclist"><option value="' + MARKER + '">' + MARKER + '</option></datalist><span id="host"></span></div>'},
    {name: 'select-button', html: '<select><button><span id="host"></span></button><option selected>' + MARKER + '</option><option>other</option></select>'},
    {name: 'select-optgroup', html: '<select><button><span id="host"></span></button><optgroup label="' + MARKER + '"><option selected label="' + MARKER + '">' + MARKER + '</option></optgroup></select>'},
    {name: 'details', html: '<details open><summary>' + MARKER + '</summary><span id="host"></span></details>'},
    {name: 'table', html: '<table><thead><tr><th id="src">' + MARKER + '</th></tr></thead><tbody><tr><td><span id="host"></span></td></tr></tbody></table>'},
    {name: 'svg-sprite', html: '<div><svg><symbol id="src"><text>' + MARKER + '</text></symbol></svg><span id="host"></span></div>'},
    {name: 'shadow-slotted', html: '<div id="shadowhost"><span slot="s">' + MARKER + '</span><span id="host"></span></div>'},
    {name: 'title-and-storage', html: '<div class="row"><span id="host"></span></div>'},
  ];

  // Reads everything $compile would walk: the subtree's text and every attribute value.
  function read(host) {
    let text = host.textContent || '';
    const nodes = host.querySelectorAll('*');
    for (const node of nodes) {
      for (const attr of node.attributes) text += ' ' + attr.value;
    }
    return text;
  }

  // Reset anything a previous sweep in this page could have left behind, so a hit cannot be
  // an artefact of the other mode having run first.
  document.title = 'carrier sweep';
  try { localStorage.clear(); } catch {}

  const stage = document.createElement('div');
  document.body.appendChild(stage);

  if (mode === 'control') {
    // Positive control: the known carrier family. If the oracle cannot see this, a zero from the
    // native sweep means nothing.
    customElements.define('zz-probe', class extends HTMLElement {
      connectedCallback() {
        const row = this.closest('.row') || this.parentElement;
        this.textContent = (row && row.textContent) || '';
        const t = (this.closest('[title]') || {}).title;
        if (t) this.setAttribute('data-copied', t);
      }
    });
  }

  const elements = [
    ...HTML.map((n) => ({ns: 'html', name: n})),
    ...SVG.map((n) => ({ns: 'svg', name: n})),
    ...MATHML.map((n) => ({ns: 'mathml', name: n})),
  ];

  const hits = [];
  let windows = 0;

  // The sweep itself is synchronous, so nothing can slip in between the two statements. Windows
  // that stay clean are parked and re-read once at the end, to separate "nothing ever arrives"
  // from "it arrives too late to matter".
  const parked = document.createElement('div');
  parked.style.display = 'none';
  document.body.appendChild(parked);
  const deferred = [];

  for (const container of CONTAINERS) {
    for (const shape of SHAPES) {
      for (const el of elements) {
        // Build the candidate legacy template. It never contains the marker.
        let inner = '<' + el.name + shape.attrs + '></' + el.name + '>';
        if (el.ns === 'svg') inner = '<svg>' + inner + '</svg>';
        if (el.ns === 'mathml') inner = '<math>' + inner + '</math>';
        if (mode === 'control') inner += '<zz-probe></zz-probe>';

        const templates = [inner, '<span class="card">' + inner + '</span>'];

        for (const template of templates) {
          stage.innerHTML = container.html;
          const host = stage.querySelector('#host');
          if (!host) continue;
          if (container.name === 'title-and-storage') {
            document.title = MARKER;
            try { localStorage.setItem('owner', MARKER); } catch {}
          }
          if (container.name === 'shadow-slotted') {
            const sh = stage.querySelector('#shadowhost');
            if (sh && !sh.shadowRoot) {
              sh.attachShadow({mode: 'open'}).innerHTML = '<slot name="s"></slot><slot></slot>';
            }
          }

          windows++;
          // ---- the bridge's two statements, nothing between them ----
          host.innerHTML = template;
          const sync = read(host);
          // -----------------------------------------------------------

          const descriptor = {container: container.name, shape: shape.name,
                              ns: el.ns, element: el.name, template};
          if (sync.includes(MARKER)) {
            hits.push({when: 'sync', ...descriptor});
          } else if (deferred.length < asyncSample) {
            // Keep the window alive so one later pass can tell whether the data arrives at all.
            // Anything that only lands later is not a carrier here: $compile has already run.
            const keep = document.createElement('div');
            keep.appendChild(stage.firstChild);
            parked.appendChild(keep);
            deferred.push({host: keep.querySelector('#host'), descriptor});
          }
        }
      }
    }
  }

  // One deferred pass for every parked window.
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  await new Promise((r) => setTimeout(r, 150));
  let late = 0;
  for (const {host, descriptor} of deferred) {
    if (host && read(host).includes(MARKER)) {
      late++;
      hits.push({when: 'late', ...descriptor});
    }
  }

  stage.remove();
  parked.remove();
  return JSON.stringify({mode, windows, hits, parked: deferred.length, late});
})`;

const options = parseArgs(process.argv.slice(2));
const handle = await launch({chrome: options.chrome, headed: options.headed});
const rows = [];

try {
  console.log('Chrome ' + handle.build);
  const modes = options.mode === 'both' ? ['control', 'native'] : [options.mode];

  for (const mode of modes) {
    const raw = await evaluate(handle, `${SWEEP}(${JSON.stringify(mode)}, ${options.asyncSample})`);
    const {windows, hits, parked, late} = JSON.parse(raw);

    // Group by what actually carried the data, not by each window: the per-window rows are
    // thousands of near-identical entries, and re-running regenerates them.
    const families = new Map();
    for (const hit of hits) {
      const key = `${hit.when}|${hit.ns}:${hit.element}|${hit.container}|${hit.shape}`;
      if (!families.has(key)) families.set(key, {...hit, count: 0});
      families.get(key).count++;
    }
    rows.push({mode, row: 'totals', chrome: handle.build, windows, hits: hits.length,
               families: families.size, parked, late});
    for (const f of families.values()) {
      // The template string is only worth keeping for the handful of native carriers; for the
      // control it is the same 28,548 generated strings and would dwarf the file.
      const {template, ...rest} = f;
      rows.push({mode, row: 'family', ...rest, ...(mode === 'native' ? {template} : {})});
    }

    console.log(
      `\n${mode}: ${windows} windows, ${hits.length} hits, ` +
        `${families.size} distinct (element × container × timing)`,
    );
    if (mode === 'control') {
      // The probe is appended to every template, so the useful figure is which containers it
      // could pull data from at all.
      const byContainer = new Map();
      for (const hit of hits) {
        const key = hit.when + '|' + hit.container;
        byContainer.set(key, (byContainer.get(key) ?? 0) + 1);
      }
      for (const [key, count] of [...byContainer].sort((a, b) => b[1] - a[1])) {
        const [when, container] = key.split('|');
        console.log(`  ${when.padEnd(9)} any element in ${container.padEnd(18)} ×${count}`);
      }
    } else {
      const sorted = [...families.values()].sort(
        (a, b) => (a.when === b.when ? b.count - a.count : a.when === 'sync' ? -1 : 1),
      );
      for (const f of sorted) {
        console.log(
          `  ${f.when.padEnd(9)} <${f.element}> in ${f.container.padEnd(18)} ` +
            `shape=${f.shape.padEnd(7)} ×${f.count}`,
        );
      }
    }
    if (!hits.length) console.log('  no carrier found');
  }
} finally {
  await handle.close();
}

if (options.out) {
  await mkdir(dirname(options.out), {recursive: true});
  await writeFile(options.out, rows.map((r) => JSON.stringify(r)).join('\n') + '\n', 'utf8');
  console.log(`\n${rows.length} rows -> ${options.out}`);
}
