/** As much of a page as the screens touch while they are built and used, for tests that run without a browser. */
import { vi } from 'vitest';

export class FakeElement {
  className = '';
  hidden = false;
  type = '';
  lang = '';
  private html = '';
  /** Whatever of the markup has a class, in a flat row. */
  private drawn: FakeElement[] = [];
  parent: FakeElement | null = null;
  readonly style: Record<string, unknown> = { setProperty: (name: string, value: string) => { this.style[name] = value; } };
  children: FakeElement[] = [];
  private own = '';
  private readonly attributes = new Map<string, string>();
  private readonly listeners = new Map<string, ((event: object) => void)[]>();
  /** The same thing as the attributes that begin with data-, as in a browser. */
  readonly dataset: Record<string, string> = new Proxy<Record<string, string>>({}, {
    get: (_, name) => this.attributes.get(`data-${String(name)}`),
    set: (_, name, value: string) => {
      this.attributes.set(`data-${String(name)}`, value);
      return true;
    },
  });

  constructor(readonly tag = 'div') {}

  readonly classList = {
    toggle: (name: string, on: boolean): void => {
      const rest = this.className.split(' ').filter((c) => c !== '' && c !== name);
      this.className = (on ? [...rest, name] : rest).join(' ');
    },
    remove: (...names: string[]): void => {
      this.className = this.className.split(' ').filter((c) => c !== '' && !names.includes(c)).join(' ');
    },
  };

  get innerHTML(): string {
    return this.html;
  }
  set innerHTML(html: string) {
    this.html = html;
    this.drawn = [...html.matchAll(/<(\w+)[^>]*? class="([^"]*)"/g)].map(([, tag, className]) => Object.assign(new FakeElement(tag), { className }));
  }
  get textContent(): string {
    return this.own + this.children.map((c) => c.textContent).join('');
  }
  set textContent(text: string) {
    this.own = text;
    this.children = [];
  }
  hasAttribute(name: string): boolean {
    return name === 'hidden' ? this.hidden : this.attributes.has(name);
  }
  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
  }
  getAttribute(name: string): string | null {
    return this.attributes.get(name) ?? null;
  }
  removeAttribute(name: string): void {
    this.attributes.delete(name);
  }
  toggleAttribute(name: string, on: boolean): void {
    if (on) this.attributes.set(name, '');
    else this.attributes.delete(name);
  }
  appendChild(child: FakeElement): FakeElement {
    this.append(child);
    return child;
  }
  append(...children: FakeElement[]): void {
    for (const child of children) child.parent = this;
    this.children.push(...children);
  }
  replaceChildren(...children: FakeElement[]): void {
    this.own = '';
    this.children = [];
    this.append(...children);
  }
  /** Knows only what the screens ask for: tags, .classes and [attributes], with commas between them. */
  private matches(selector: string): boolean {
    return selector.split(', ').some((one) => (one.startsWith('[') ? this.hasAttribute(one.slice(1, -1))
      : one.startsWith('.') ? this.className.split(' ').includes(one.slice(1)) : one === this.tag));
  }
  closest(selector: string): FakeElement | null {
    return this.matches(selector) ? this : this.parent?.closest(selector) ?? null;
  }
  contains(el: FakeElement): boolean {
    return el === this || this.children.some((c) => c.contains(el));
  }
  querySelectorAll(selector: string): FakeElement[] {
    return [...this.drawn, ...this.children].flatMap((c) => [...(c.matches(selector) ? [c] : []), ...c.querySelectorAll(selector)]);
  }
  addEventListener(name: string, act: (event: object) => void): void {
    this.listeners.set(name, [...(this.listeners.get(name) ?? []), act]);
  }
  /** What the browser does: `detail` is the number of clicks, 0 for one made with a key. */
  fire(name: string, event: object = { detail: 0 }): void {
    for (const act of this.listeners.get(name) ?? []) act(event);
  }
  dispatchEvent(event: { type: string }): boolean {
    this.fire(event.type, event);
    return true;
  }
  focus(): void {
    Object.assign(document, { activeElement: this });
    this.fire('focus');
  }
  click(): void {
    this.fire('click');
  }
  blur(): void {
    Object.assign(document, { activeElement: null });
  }
  getAnimations(): object[] {
    return [];
  }
  animate(): void {}

  /** The first one in here with this class. */
  find(name: string): FakeElement {
    const found = this.search(name);
    if (!found) throw new Error(`nothing here is a ${name}`);
    return found;
  }
  private search(name: string): FakeElement | null {
    if (this.className.split(' ').includes(name)) return this;
    for (const child of this.children) {
      const found = child.search(name);
      if (found) return found;
    }
    return null;
  }
}

/** Until `vi.unstubAllGlobals()`. */
export function fakePage(): void {
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  vi.stubGlobal('document', { createElement: (tag: string) => new FakeElement(tag), activeElement: null });
  vi.stubGlobal('HTMLElement', FakeElement);
}

export const faked = (el: Element): FakeElement => el as unknown as FakeElement;
