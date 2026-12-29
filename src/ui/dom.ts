export function h<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text) el.textContent = text;
  return el;
}

export function add<T extends Element>(parent: Element, child: T): T {
  parent.appendChild(child);
  return child;
}

export function button(label: string, onClick: () => void, className = ''): HTMLButtonElement {
  const el = h('button', `vb-btn ${className}`.trim(), label);
  el.type = 'button';
  el.addEventListener('click', onClick);
  return el;
}

/** For our own static markup only, never for outside text. */
export function markup(html: string, className = ''): HTMLDivElement {
  const el = h('div', className);
  el.innerHTML = html;
  return el;
}

/** A movement that only underlines what is shown anyway. The style sheet cannot keep it from those who ask for less. */
export function pop(el: Element, frames: Keyframe[], ms: number): void {
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) el.animate(frames, ms);
}

export function setText(el: Element, text: string): void {
  if (el.textContent !== text) el.textContent = text;
}
