#!/usr/bin/env node
// Loads a page in the installed Chrome (headless) and prints one JSON row per load:
//
//   node tools/check.mjs --url http://localhost:4301 --text .card --reps 3
//
//   alerts     alert() dialogs opened, i.e. executions of the stored value
//   message    what they said (document.domain)
//   rendered   text of each --text selector, to show the value is displayed as text
//   errors     console errors and uncaught exceptions, so a broken page isn't read as a 0
//
// Nothing is injected into the page. Dialogs are counted and dismissed over the DevTools protocol.
import {evaluate, launch} from './lib/cdp.mjs';
import {setTimeout as sleep} from 'node:timers/promises';

const USAGE = [
  'Usage: node tools/check.mjs --url URL [options]',
  '',
  '  --url URL          page to load (required)',
  "  --text SELECTOR    print this element's text; repeatable",
  '  --reps N           loads per run (default 3)',
  '  --settle MS        wait after navigating before reading (default 2500)',
  '  --chrome PATH      Chrome binary (default: the installed Chrome)',
  '  --headed           show the window',
  '  --label NAME       label written into each row',
].join('\n');

function parseArgs(argv) {
  const options = {url: null, text: [], reps: 3, settle: 2500, chrome: null, headed: false, label: ''};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      console.log(USAGE);
      process.exit(0);
    } else if (arg === '--url') options.url = argv[++i];
    else if (arg === '--text') options.text.push(argv[++i]);
    else if (arg === '--reps') options.reps = Number(argv[++i]);
    else if (arg === '--settle') options.settle = Number(argv[++i]);
    else if (arg === '--chrome') options.chrome = argv[++i];
    else if (arg === '--headed') options.headed = true;
    else if (arg === '--label') options.label = argv[++i];
    else throw new Error('Unknown option: ' + arg + '\n\n' + USAGE);
  }
  if (!options.url) throw new Error(USAGE);
  return options;
}

const READ = (selectors) => `(() => {
  const read = (selector) => {
    const node = document.querySelector(selector);
    return node ? node.textContent.replace(/\\s+/g, ' ').trim() : null;
  };
  return JSON.stringify(Object.fromEntries(${JSON.stringify(selectors)}.map((s) => [s, read(s)])));
})()`;

async function loadOnce(options) {
  const handle = await launch({chrome: options.chrome, headed: options.headed});
  try {
    const alerts = [];
    const errors = [];

    handle.session.on((message) => {
      if (message.method === 'Page.javascriptDialogOpening') {
        alerts.push(message.params.message);
        // Dismiss it, or the page stays blocked and nothing else runs.
        handle.session
          .send('Page.handleJavaScriptDialog', {accept: true}, handle.sessionId)
          .catch(() => {});
      } else if (message.method === 'Runtime.exceptionThrown') {
        errors.push(message.params.exceptionDetails.exception?.description ?? 'exception');
      } else if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') {
        errors.push(message.params.args.map((a) => a.value ?? a.description ?? '?').join(' '));
      }
    });

    await handle.session.send('Page.enable', {}, handle.sessionId);
    await handle.session.send('Page.navigate', {url: options.url}, handle.sessionId);
    await sleep(options.settle);

    const rendered = JSON.parse(await evaluate(handle, READ(options.text)));
    return {alerts, rendered, errors};
  } finally {
    await handle.close();
  }
}

const options = parseArgs(process.argv.slice(2));

for (let rep = 1; rep <= options.reps; rep++) {
  const row = await loadOnce(options);
  console.log(
    JSON.stringify({
      label: options.label || undefined,
      url: options.url,
      rep,
      alerts: row.alerts.length,
      message: row.alerts.length ? [...new Set(row.alerts)].join(' | ') : undefined,
      rendered: row.rendered,
      errors: row.errors.length ? row.errors : undefined,
    }),
  );
}
