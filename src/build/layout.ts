import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { escapeHtml } from './chart.ts';
import { type Page, type SiteData, isGroup, nav } from './pages.ts';

export interface LayoutOptions {
  /** Site base path, starting and ending with '/'. */
  base: string;
  /** Short content hashes appended to asset URLs so browsers fetch new versions after a deploy. */
  cssVersion: string;
  jsVersion: string;
}

/** Breakpoint below which the sidebar overlays the page; keep in sync with styles.css and main.ts. */
export const NARROW_QUERY = '(max-width: 767px)';

// Runs before first paint so the sidebar does not flash open or closed and a saved theme
// applies without a flash of the other one. Without a saved state the sidebar starts open,
// except on narrow screens where it would cover the page; without a saved theme the system
// setting applies.
const headScript =
  `var d=document.documentElement;try{var s=sessionStorage.getItem('sidebar');` +
  `d.dataset.sidebar=s||(matchMedia('${NARROW_QUERY}').matches?'closed':'open')}catch(e){}` +
  `try{var t=localStorage.getItem('theme');if(t==='light'||t==='dark')d.dataset.theme=t}catch(e){}`;

/**
 * Inline a Lucide icon (https://lucide.dev, ISC licence) from the lucide-static package, read at build
 * time. The licence comment and XML namespace are dropped, the size is set, and it is hidden from
 * assistive technology because the button carries the label.
 */
export function lucideIcon(name: string, size = 20): string {
  return inlineSvg(readFileSync(fileURLToPath(import.meta.resolve(`lucide-static/icons/${name}.svg`)), 'utf8'), size);
}

/** Reduce an SVG file to a compact, decorative inline `<svg>` element of the given size. */
export function inlineSvg(file: string, size: number): string {
  // Keep only the <svg> element, which drops the licence comment that precedes it.
  const start = file.indexOf('<svg');
  const end = file.lastIndexOf('</svg>');
  if (start < 0 || end < start) {
    throw new Error('SVG file has no <svg> element');
  }
  return file
    .slice(start, end + '</svg>'.length)
    .replace(/\s+/g, ' ')
    .replace(/> </g, '><')
    .replace(' xmlns="http://www.w3.org/2000/svg"', '')
    .replace(/ width="\d+" height="\d+"/, ` width="${size}" height="${size}" aria-hidden="true" focusable="false"`)
    .replace(/ (\/?)>/g, '$1>')
    .trim();
}

const menuIcon = lucideIcon('menu', 24);

/** Theme choices shown in the masthead; 'system' clears the saved preference. */
const themes = [
  { choice: 'system', label: 'System theme', icon: lucideIcon('monitor') },
  { choice: 'light', label: 'Light theme', icon: lucideIcon('sun') },
  { choice: 'dark', label: 'Dark theme', icon: lucideIcon('moon') },
];

const themeSwitcher =
  '<div class="theme" role="group" aria-label="Colour theme">' +
  themes
    .map(
      ({ choice, label, icon }) =>
        `<button type="button" data-theme-choice="${choice}" aria-pressed="false" aria-label="${label}" ` +
        `title="${label}">${icon}</button>`,
    )
    .join('') +
  '</div>';

export const pageHref = (page: Page, base: string): string => base + page.path;

function renderNav(current: Page, base: string): string {
  const item = (page: Page): string =>
    `<li><a href="${pageHref(page, base)}"${page === current ? ' aria-current="page"' : ''}>${page.label}</a></li>`;
  const entries = nav
    .map((entry) =>
      isGroup(entry)
        ? `<li><details${entry.pages.includes(current) ? ' open' : ''}><summary>${entry.label}</summary>` +
          `<ul>${entry.pages.map(item).join('')}</ul></details></li>`
        : item(entry),
    )
    .join('');
  return `<nav id="sidebar" class="sidebar" aria-label="Global"><ul>${entries}</ul></nav>`;
}

export function renderPage(page: Page, data: SiteData, { base, cssVersion, jsVersion }: LayoutOptions): string {
  return `<!DOCTYPE html>
<html lang="en-US">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(page.title)}</title>
<meta name="application-name" content="Amtrak Virginia Ridership">
<link rel="icon" type="image/png" href="${base}images/favicon.png">
<link rel="stylesheet" href="${base}app.css?v=${cssVersion}">
<script>${headScript}</script>
<script type="module" src="${base}app.js?v=${jsVersion}"></script>
</head>
<body>
<a class="skip" href="#main">Skip to Content</a>
<header class="masthead">
<!-- Icons: Lucide, ISC licence, https://lucide.dev/license -->
<button id="nav-toggle" class="nav-toggle" type="button" aria-label="Global navigation" aria-controls="sidebar" aria-expanded="true">${menuIcon}</button>
<span class="brand"><b>AMTRAK VA</b><span>RIDERSHIP</span></span>
${themeSwitcher}
</header>
<div class="page">
${renderNav(page, base)}
<main id="main" tabindex="-1">
${page.body(data, base)}
</main>
</div>
</body>
</html>
`;
}
