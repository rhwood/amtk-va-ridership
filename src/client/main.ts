import { nearest } from './nearest.ts';

// Keep in sync with NARROW_QUERY in src/build/layout.ts and the media query in styles.css.
const narrow = matchMedia('(max-width: 767px)');
const html = document.documentElement;
const toggle = document.getElementById('nav-toggle');
const sidebar = document.getElementById('sidebar');

function setSidebar(state: 'open' | 'closed'): void {
  html.dataset.sidebar = state;
  toggle?.setAttribute('aria-expanded', String(state === 'open'));
  try {
    sessionStorage.setItem('sidebar', state);
  } catch {
    // Storage can be unavailable (private browsing, disabled); the toggle still works.
  }
}

toggle?.setAttribute('aria-expanded', String(html.dataset.sidebar !== 'closed'));
toggle?.addEventListener('click', () => setSidebar(html.dataset.sidebar === 'closed' ? 'open' : 'closed'));
// On narrow screens the sidebar covers the page, so close it once a page is picked.
sidebar?.addEventListener('click', (event) => {
  if (narrow.matches && (event.target as Element).closest('a')) {
    setSidebar('closed');
  }
});

// Chart tooltips: show the value of the point nearest the pointer.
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
    value.textContent = point.el.dataset.v ?? '';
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
}
