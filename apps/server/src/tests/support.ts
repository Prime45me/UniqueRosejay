import { spawn } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/* Helpers shared by the integration suites added in Phase 3E (admin passwords, currency validation). */

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const tsxCli = resolve(root, '../../node_modules/tsx/dist/cli.mjs');

/** Returns TEST_DATABASE_URL, refusing anything that is not a dedicated *_test database. */
export function requireTestDatabase(): string {
  const refuse = (reason: string): never => {
    console.error(`${reason} Refusing to run.`);
    process.exit(1);
  };
  const raw = process.env.TEST_DATABASE_URL ?? refuse('Set TEST_DATABASE_URL to a disposable *_test database.');
  let name = '';
  try {
    const url = new URL(raw);
    if (!['postgres:', 'postgresql:'].includes(url.protocol)) refuse('TEST_DATABASE_URL must use PostgreSQL.');
    name = url.pathname.replace(/^\/+/, '').toLowerCase();
  } catch {
    refuse('TEST_DATABASE_URL is not a valid URL.');
  }
  if (!name.endsWith('_test')) refuse('TEST_DATABASE_URL must target a dedicated *_test database.');
  return raw;
}

export interface ScriptResult {
  status: number | null;
  stdout: string;
  stderr: string;
}

/**
 * Runs a server script without blocking this process (a blocked process cannot notice that the API closed
 * an idle keep-alive connection, and its next request then fails with ECONNRESET).
 * `answers` replies to prompts: each reply is sent once its prompt text appears.
 */
export function runScript(
  env: NodeJS.ProcessEnv,
  script: string,
  args: string[] = [],
  options: { input?: string; nodeArgs?: string[]; answers?: [prompt: string, reply: string][] } = {}
): Promise<ScriptResult> {
  return new Promise((done, fail) => {
    const child = spawn(process.execPath, [tsxCli, ...(options.nodeArgs ?? []), script, ...args], { cwd: root, env });
    const answers = [...(options.answers ?? [])];
    let stdout = '';
    let stderr = '';
    let seen = 0;
    const timer = setTimeout(() => child.kill(), 30_000);
    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString();
      const at = answers.length ? stdout.indexOf(answers[0][0], seen) : -1;
      if (at !== -1) {
        seen = at + answers[0][0].length;
        child.stdin.write(`${answers.shift()![1]}\n`);
      }
    });
    child.stderr.on('data', (chunk) => (stderr += chunk.toString()));
    child.stdin.on('error', () => undefined); // the script may exit before reading its input
    if (!options.answers) child.stdin.end(options.input ?? '');
    child.on('error', fail);
    child.on('close', (status) => {
      clearTimeout(timer);
      done({ status, stdout, stderr });
    });
  });
}

export async function startServer(env: NodeJS.ProcessEnv, port: number) {
  let log = '';
  const child = spawn(process.execPath, [tsxCli, 'src/index.ts'], { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] });
  child.stdout.on('data', (chunk) => (log += chunk.toString()));
  child.stderr.on('data', (chunk) => (log += chunk.toString()));
  const stop = () =>
    new Promise<void>((done) => {
      if (child.exitCode !== null || child.signalCode !== null) return done();
      child.once('close', () => done());
      if (!child.kill()) done();
    });
  const deadline = Date.now() + 40_000;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/health`);
      await res.arrayBuffer();
      if (res.ok) return { stop, log: () => log };
    } catch {
      // not listening yet
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  await stop();
  throw new Error(`Test server did not start in time.\n${log.slice(-2000)}`);
}

let visitors = 0;

/** A cookie-keeping client. Each one has its own visitor address, so per-IP limits do not interact. */
export class Browser {
  cookies = new Map<string, string>();
  private readonly address: string;

  constructor(private readonly base: string) {
    visitors += 1;
    this.address = `198.51.100.${visitors}`;
  }

  cookieHeader() {
    return [...this.cookies].map(([key, value]) => `${key}=${value}`).join('; ');
  }

  async call(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
    const res = await fetch(this.base + path, {
      method,
      headers: {
        'x-forwarded-for': this.address,
        ...(body ? { 'content-type': 'application/json' } : {}),
        ...(this.cookies.size ? { cookie: this.cookieHeader() } : {}),
        ...headers
      },
      body: body ? JSON.stringify(body) : undefined
    });
    for (const line of res.headers.getSetCookie()) {
      const [pair] = line.split(';');
      const index = pair.indexOf('=');
      if (pair.slice(index + 1) === '') this.cookies.delete(pair.slice(0, index));
      else this.cookies.set(pair.slice(0, index), pair.slice(index + 1));
    }
    const json = (await res.json()) as any;
    return { status: res.status, json, data: json.data };
  }
}

export function createChecks() {
  let passed = 0;
  return {
    passed: () => passed,
    async check(name: string, fn: () => Promise<void> | void) {
      try {
        await fn();
        passed += 1;
        console.log(`  ✓ ${name}`);
      } catch (error) {
        console.error(`  ✗ ${name}`);
        process.exitCode = 1;
        throw error;
      }
    }
  };
}
