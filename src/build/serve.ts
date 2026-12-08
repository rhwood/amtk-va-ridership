// Local static server for dist/, resolving extensionless URLs the way GitHub Pages does.
// Usage: node src/build/serve.ts [--dev]   (--dev rebuilds dist/ first)
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { dirname, extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, normalizeBase } from './build.ts';

const dist = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', 'dist');
const base = normalizeBase(process.env.BASE_PATH ?? '/');
const port = Number(process.env.PORT ?? 8080);

const types: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

const isFile = async (path: string): Promise<boolean> => {
  try {
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
};

async function resolveFile(urlPath: string): Promise<string | undefined> {
  if (!urlPath.startsWith(base)) {
    return undefined;
  }
  const relative = normalize(decodeURIComponent(urlPath.slice(base.length)));
  const target = join(dist, relative);
  if (target !== dist && !target.startsWith(dist + sep)) {
    return undefined;
  }
  for (const candidate of [target, `${target}.html`, join(target, 'index.html')]) {
    if (await isFile(candidate)) {
      return candidate;
    }
  }
  return undefined;
}

if (process.argv.includes('--dev')) {
  await build({ basePath: base });
}

createServer(async (req, res) => {
  const { pathname } = new URL(req.url ?? '/', 'http://localhost');
  const file = await resolveFile(pathname);
  const path = file ?? join(dist, '404.html');
  res.writeHead(file ? 200 : 404, { 'Content-Type': types[extname(path)] ?? 'application/octet-stream' });
  res.end(await readFile(path));
}).listen(port, () => console.log(`Serving dist/ at http://localhost:${port}${base}`));
