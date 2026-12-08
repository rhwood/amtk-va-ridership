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

// Runs before first paint so the sidebar does not flash open or closed. Without a saved
// state the sidebar starts open, except on narrow screens where it would cover the page.
const headScript =
  `try{var d=document.documentElement,s=sessionStorage.getItem('sidebar');` +
  `d.dataset.sidebar=s||(matchMedia('${NARROW_QUERY}').matches?'closed':'open')}catch(e){}`;

const barsIcon =
  '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false">' +
  '<path d="M3 6h18M3 12h18M3 18h18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';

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
<button id="nav-toggle" class="nav-toggle" type="button" aria-label="Global navigation" aria-controls="sidebar" aria-expanded="true">${barsIcon}</button>
<span class="brand"><b>AMTRAK VA</b><span>RIDERSHIP</span></span>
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
