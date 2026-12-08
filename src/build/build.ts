import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';
import { parseCsv } from './csv.ts';
import { renderPage } from './layout.ts';
import { type SiteData, notFound, pages } from './pages.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const src = (...parts: string[]): string => join(root, 'src', ...parts);

export interface BuildOptions {
  /** Base path the site is served from; must start and end with '/'. */
  basePath?: string;
  outDir?: string;
}

const hash = (text: string): string => createHash('sha256').update(text).digest('hex').slice(0, 10);

export const normalizeBase = (base: string): string => {
  const trimmed = base.replace(/^\/+|\/+$/g, '');
  return trimmed === '' ? '/' : `/${trimmed}/`;
};

export async function loadData(): Promise<SiteData> {
  const [ridership, otp] = await Promise.all([
    readFile(src('monthly-ridership.csv'), 'utf8'),
    readFile(src('monthly-otp.csv'), 'utf8'),
  ]);
  return { ridership: parseCsv(ridership), otp: parseCsv(otp) };
}

/** Build the whole site into `outDir`, replacing anything already there. Returns the files written. */
export async function build({
  basePath = process.env.BASE_PATH ?? '/',
  outDir = join(root, 'dist'),
}: BuildOptions = {}): Promise<string[]> {
  const base = normalizeBase(basePath);
  const data = await loadData();

  const js = await esbuild.build({
    entryPoints: [src('client', 'main.ts')],
    bundle: true,
    minify: true,
    format: 'esm',
    target: 'es2020',
    write: false,
  });
  const jsText = js.outputFiles[0].text;
  const css = await esbuild.transform(await readFile(src('client', 'styles.css'), 'utf8'), {
    loader: 'css',
    minify: true,
  });

  await rm(outDir, { recursive: true, force: true });
  const written: string[] = [];
  const write = async (path: string, contents: string): Promise<void> => {
    const file = join(outDir, path);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, contents);
    written.push(path);
  };

  await write('app.js', jsText);
  await write('app.css', css.code);
  const layout = { base, cssVersion: hash(css.code), jsVersion: hash(jsText) };
  for (const page of [...pages, notFound]) {
    await write(`${page.path || 'index'}.html`, renderPage(page, data, layout));
  }
  await mkdir(join(outDir, 'images'), { recursive: true });
  await copyFile(src('favicon.png'), join(outDir, 'images', 'favicon.png'));
  written.push('images/favicon.png');
  return written;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const files = await build();
  console.log(`Built ${files.length} files into dist/`);
}
