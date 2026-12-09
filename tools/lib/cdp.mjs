// Minimal DevTools-protocol client: launch the installed Chrome, attach to one page, send
// commands. No dependencies; Node's built-in WebSocket does the work.
import {spawn} from 'node:child_process';
import {mkdtemp, readFile, rm} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'Google/Chrome/Application/chrome.exe'),
  '/usr/bin/google-chrome',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);

export function findChrome(explicit) {
  const candidates = explicit ? [explicit] : CHROME_CANDIDATES;
  const found = candidates.find((path) => existsSync(path));
  if (!found) throw new Error('Chrome not found. Pass --chrome PATH or set CHROME_PATH.');
  return found;
}

export class Session {
  #socket;
  #nextId = 1;
  #pending = new Map();
  #listeners = [];

  constructor(socket) {
    this.#socket = socket;
    socket.addEventListener('message', (event) => {
      const message = JSON.parse(event.data);
      if (message.id && this.#pending.has(message.id)) {
        const {resolve, reject} = this.#pending.get(message.id);
        this.#pending.delete(message.id);
        message.error ? reject(new Error(message.error.message)) : resolve(message.result);
      } else if (message.method) {
        for (const listener of this.#listeners) listener(message);
      }
    });
  }

  static async open(url) {
    const socket = new WebSocket(url);
    await new Promise((resolve, reject) => {
      socket.addEventListener('open', resolve, {once: true});
      socket.addEventListener('error', () => reject(new Error('Cannot reach ' + url)), {once: true});
    });
    return new Session(socket);
  }

  on(listener) {
    this.#listeners.push(listener);
  }

  send(method, params = {}, sessionId) {
    const id = this.#nextId++;
    const payload = {id, method, params};
    if (sessionId) payload.sessionId = sessionId;
    this.#socket.send(JSON.stringify(payload));
    return new Promise((resolve, reject) => this.#pending.set(id, {resolve, reject}));
  }

  close() {
    this.#socket.close();
  }
}

async function readPort(profile) {
  for (let attempt = 0; attempt < 150; attempt++) {
    try {
      const file = await readFile(join(profile, 'DevToolsActivePort'), 'utf8');
      const port = file.split('\n')[0].trim();
      if (port) return Number(port);
    } catch {}
    await sleep(100);
  }
  throw new Error('Chrome did not report a DevTools port');
}

// Launches Chrome with a throwaway profile and attaches to one blank page.
// Returns {session, sessionId, build, close}.
export async function launch({chrome, headed = false} = {}) {
  const binary = findChrome(chrome);
  const profile = await mkdtemp(join(tmpdir(), 'ngupgrade-fuzz-'));
  const args = [
    '--user-data-dir=' + profile,
    '--remote-debugging-port=0',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--disable-gpu',
    'about:blank',
  ];
  if (!headed) args.unshift('--headless=new');
  // Chrome will not start as root without this (containers, CI).
  if (process.getuid?.() === 0) args.unshift('--no-sandbox');

  const child = spawn(binary, args, {stdio: ['ignore', 'ignore', 'pipe']});
  let stderr = '';
  child.stderr.on('data', (chunk) => (stderr = (stderr + chunk).slice(-2000)));
  const port = await readPort(profile).catch((error) => {
    child.kill();
    throw new Error(stderr ? error.message + '\n' + stderr.trim() : error.message);
  });
  const version = await (await fetch('http://127.0.0.1:' + port + '/json/version')).json();
  const session = await Session.open(version.webSocketDebuggerUrl);
  const {targetId} = await session.send('Target.createTarget', {url: 'about:blank'});
  const {sessionId} = await session.send('Target.attachToTarget', {targetId, flatten: true});
  await session.send('Runtime.enable', {}, sessionId);

  return {
    session,
    sessionId,
    build: String(version.Browser ?? '').replace(/^Chrome\//, ''),
    async close() {
      session.close();
      child.kill();
      await rm(profile, {recursive: true, force: true}).catch(() => {});
    },
  };
}

// Evaluates an expression in the page and returns its value, by value.
export async function evaluate(handle, expression, {awaitPromise = true} = {}) {
  const {result, exceptionDetails} = await handle.session.send(
    'Runtime.evaluate',
    {expression, returnByValue: true, awaitPromise},
    handle.sessionId,
  );
  if (exceptionDetails) {
    throw new Error(
      exceptionDetails.exception?.description ?? exceptionDetails.text ?? 'evaluate failed',
    );
  }
  return result.value;
}
