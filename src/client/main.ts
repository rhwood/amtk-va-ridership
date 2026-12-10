import { nearest } from './nearest.ts';

// Keep in sync with NARROW_QUERY in src/build/layout.ts and the media query in styles.css.
const narrow = matchMedia('(max-width: 767px)');
const html = document.documentElement;
const toggle = document.getElementById('nav-toggle');
const sidebar = document.getElementById('sidebar');

const main = document.getElementById('main');
const isOpen = (): boolean => html.dataset.sidebar !== 'closed';

// On narrow screens the open sidebar covers the page, so the page behind it is made inert:
// keyboard focus and screen readers stay in the menu until it is closed.
function syncSidebar(): void {
  toggle?.setAttribute('aria-expanded', String(isOpen()));
  if (main) {
    main.inert = narrow.matches && isOpen();
  }
}

function setSidebar(state: 'open' | 'closed'): void {
  html.dataset.sidebar = state;
  syncSidebar();
  try {
    sessionStorage.setItem('sidebar', state);
  } catch {
    // Storage can be unavailable (private browsing, disabled); the toggle still works.
  }
}

syncSidebar();
narrow.addEventListener('change', syncSidebar);
toggle?.addEventListener('click', () => {
  setSidebar(isOpen() ? 'closed' : 'open');
  if (narrow.matches && isOpen()) {
    sidebar?.querySelector('a')?.focus();
  }
});
// On narrow screens close the menu once a page is picked, or with Escape.
sidebar?.addEventListener('click', (event) => {
  if (narrow.matches && (event.target as Element).closest('a')) {
    setSidebar('closed');
  }
});

// Theme switcher: no data-theme (and no saved value) means follow the system setting.
type Theme = 'system' | 'light' | 'dark';
const themeButtons = document.querySelectorAll<HTMLButtonElement>('[data-theme-choice]');
const asTheme = (value: string | null | undefined): Theme => (value === 'light' || value === 'dark' ? value : 'system');

function applyTheme(theme: Theme): void {
  if (theme === 'system') {
    delete html.dataset.theme;
  } else {
    html.dataset.theme = theme;
  }
  for (const button of themeButtons) {
    button.setAttribute('aria-pressed', String(button.dataset.themeChoice === theme));
  }
}

applyTheme(asTheme(html.dataset.theme));
for (const button of themeButtons) {
  button.addEventListener('click', () => {
    const theme = asTheme(button.dataset.themeChoice);
    applyTheme(theme);
    try {
      if (theme === 'system') {
        localStorage.removeItem('theme');
      } else {
        localStorage.setItem('theme', theme);
      }
    } catch {
      // Storage can be unavailable; the choice then lasts only for this page.
    }
  });
}
// Keep other open tabs in step with a change made in this one.
addEventListener('storage', (event) => {
  if (event.key === 'theme' || event.key === null) {
    applyTheme(asTheme(event.newValue));
  }
});

// Chart tooltips: show the value of the point nearest the pointer.
const hiders: (() => void)[] = [];
for (const plot of document.querySelectorAll<HTMLElement>('.plot')) {
  const svg = plot.querySelector('svg');
  const tip = plot.querySelector<HTMLElement>('.tip');
  if (!svg || !tip) {
    continue;
  }
  const view = svg.viewBox.baseVal;
  const xOnly = plot.dataset.nearest === 'x';
  // Anchor each tooltip at the top centre of its point or bar.
  const points = [...svg.querySelectorAll<SVGGraphicsElement>('[data-v]')].map((el) => {
    const box = el.getBBox();
    return { el, x: box.x + box.width / 2, y: box.y };
  });
  let active: SVGGraphicsElement | undefined;

  const hide = (): void => {
    active?.classList.remove('active');
    active = undefined;
    tip.hidden = true;
  };

  svg.addEventListener('pointermove', (event) => {
    const box = svg.getBoundingClientRect();
    const x = ((event.clientX - box.left) / box.width) * view.width;
    const y = ((event.clientY - box.top) / box.height) * view.height;
    const point = points[nearest(points, x, y, xOnly)];
    if (!point || point.el === active) {
      return;
    }
    active?.classList.remove('active');
    active = point.el;
    active.classList.add('active');
    tip.textContent = '';
    const label = document.createElement('span');
    label.textContent = point.el.dataset.l ?? '';
    const value = document.createElement('b');
    value.textContent = point.el.getAttribute('data-v');
    tip.append(label, value);
    for (const line of (point.el.dataset.d ?? '').split('\n').filter(Boolean)) {
      const change = document.createElement('small');
      change.textContent = line;
      tip.append(change);
    }
    tip.className = `tip ${point.el.parentElement?.classList[1] ?? ''}`;
    tip.style.left = `${(point.x / view.width) * 100}%`;
    tip.style.top = `${(point.y / view.height) * 100}%`;
    tip.dataset.side = point.x > view.width * 0.75 ? 'left' : point.x < view.width * 0.25 ? 'right' : '';
    tip.hidden = false;
  });
  svg.addEventListener('pointerleave', hide);
  hiders.push(hide);
}

// Escape dismisses an open tooltip; otherwise it closes the menu where it covers the page.
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') {
    return;
  }
  const openTip = document.querySelector('.tip:not([hidden])');
  if (openTip) {
    hiders.forEach((hide) => hide());
  } else if (narrow.matches && isOpen()) {
    setSidebar('closed');
    toggle?.focus();
  }
});
