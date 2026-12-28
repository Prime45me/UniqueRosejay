import { stdin, stdout } from 'node:process';

/* Helpers shared by the administrator command-line tools (provision.ts, recover.ts). */

/** Parses `--key value` and `--flag`. Passwords as arguments are refused: they leak into shell history and process lists. */
export function parseCliArgs(argv: string[], passwordHint: string) {
  const args: Record<string, string | boolean> = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith('--')) continue;
    const key = token.slice(2);
    if (/^pass(word)?(=|$)/i.test(key)) {
      throw new Error(`Do not pass passwords as CLI arguments. ${passwordHint}`);
    }
    const next = argv[i + 1];
    if (next && !next.startsWith('--')) {
      args[key] = next;
      i += 1;
    } else {
      args[key] = true;
    }
  }
  return args;
}

export async function promptHidden(promptText: string): Promise<string> {
  if (!stdin.isTTY) {
    throw new Error('Interactive password prompt requires a TTY. Use --password-stdin instead.');
  }
  stdout.write(promptText);
  stdin.setRawMode(true);
  stdin.resume();
  stdin.setEncoding('utf8');

  let value = '';
  return new Promise((resolve, reject) => {
    const onData = (chunk: string) => {
      for (const ch of chunk) {
        if (ch === '\r' || ch === '\n') {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.removeListener('data', onData);
          stdout.write('\n');
          resolve(value);
          return;
        }
        if (ch === '\u0003') {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.removeListener('data', onData);
          stdout.write('\n');
          reject(new Error('Cancelled.'));
          return;
        }
        if (ch === '\u007f' || ch === '\b') {
          if (value.length > 0) value = value.slice(0, -1);
          continue;
        }
        value += ch;
      }
    };
    stdin.on('data', onData);
  });
}

export async function readPasswordFromStdin(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of stdin) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks).toString('utf8').replace(/\r?\n$/, '');
}
