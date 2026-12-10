import fsp, { mkdtemp, rm } from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';

const dist = resolve(import.meta.dirname, '..', '..', 'dist');

/**
 * Send this process's reads and writes of the real dist/ to a new temporary directory, so code that
 * always uses dist/ can be tested without replacing it. Call before importing that code.
 */
export async function redirectDist(): Promise<{ dir: string; remove: () => Promise<void> }> {
  const dir = await mkdtemp(join(tmpdir(), 'amtk-va-ridership-dist-'));
  const remove = rm.bind(undefined, dir, { recursive: true, force: true });
  const redirect = (arg: unknown): unknown =>
    typeof arg === 'string' && (arg === dist || arg.startsWith(dist + sep)) ? dir + arg.slice(dist.length) : arg;
  const functions = fsp as unknown as Record<string, (...args: unknown[]) => unknown>;
  for (const name of ['copyFile', 'mkdir', 'readFile', 'rm', 'stat', 'writeFile']) {
    const original = functions[name];
    functions[name] = (...args) => original(...args.map(redirect));
  }
  syncBuiltinESMExports();
  return { dir, remove };
}
