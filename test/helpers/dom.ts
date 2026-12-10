import { Window } from 'happy-dom';

/** Stands in for the narrow-screen media query. */
export class FakeMedia extends EventTarget {
  matches = false;
  query = '';

  set(matches: boolean): void {
    this.matches = matches;
    // Node's Event, saved before the DOM globals replace it, matches Node's EventTarget.
    this.dispatchEvent(new NodeEvent('change'));
  }
}
const NodeEvent = Event;

/** In-memory Storage that can be made to throw, as it does when a browser blocks storage. */
export class FakeStorage {
  blocked = false;
  readonly items = new Map<string, string>();

  setItem(key: string, value: string): void {
    this.check();
    this.items.set(key, value);
  }

  removeItem(key: string): void {
    this.check();
    this.items.delete(key);
  }

  private check(): void {
    if (this.blocked) {
      throw new Error('Storage is blocked');
    }
  }
}

/** Load `html` into a DOM and install the browser globals src/client/main.ts uses. */
export function installDom(html: string): { media: FakeMedia; session: FakeStorage; local: FakeStorage } {
  const window = new Window({ url: 'http://localhost/' });
  window.document.write(html);
  const media = new FakeMedia();
  const session = new FakeStorage();
  const local = new FakeStorage();
  const globals = {
    document: window.document,
    Event: window.Event,
    MouseEvent: window.MouseEvent,
    PointerEvent: window.PointerEvent,
    KeyboardEvent: window.KeyboardEvent,
    StorageEvent: window.StorageEvent,
    addEventListener: window.addEventListener.bind(window),
    dispatchEvent: window.dispatchEvent.bind(window),
    matchMedia: (query: string) => {
      media.query = query;
      return media;
    },
    sessionStorage: session,
    localStorage: local,
  };
  for (const [name, value] of Object.entries(globals)) {
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  }
  // There is no layout here: take boxes from the SVG attributes, and show every chart at half size.
  for (const el of document.querySelectorAll<SVGGraphicsElement>('[data-v]')) {
    const [cx, cy, r] = ['cx', 'cy', 'r'].map((name) => Number(el.getAttribute(name)));
    el.getBBox = () => ({ x: cx - r, y: cy - r, width: 2 * r, height: 2 * r }) as DOMRect;
  }
  for (const svg of document.querySelectorAll('svg')) {
    const [, , width, height] = (svg.getAttribute('viewBox') ?? '').split(' ').map(Number);
    svg.getBoundingClientRect = () => ({ left: 100, top: 50, width: width / 2, height: height / 2 }) as DOMRect;
    Object.defineProperty(svg, 'viewBox', { value: { baseVal: { x: 0, y: 0, width, height } } });
  }
  return { media, session, local };
}

/** Move the pointer over `svg` to a position in its viewBox units. */
export function pointAt(svg: Element, x: number, y: number): void {
  svg.dispatchEvent(new PointerEvent('pointermove', { clientX: 100 + x / 2, clientY: 50 + y / 2 }));
}

export function press(key: string): void {
  document.dispatchEvent(new KeyboardEvent('keydown', { key }));
}

export function click(el: Element): void {
  el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
}

export function find<T extends Element = HTMLElement>(selector: string): T {
  const el = document.querySelector<T>(selector);
  if (!el) {
    throw new Error(`Nothing matches ${selector}`);
  }
  return el;
}
