type Kid = Node | string | null | false | undefined;
/** A small element maker: h('button.cmd', { onclick }, 'Go'). */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K | `${K}.${string}`, props: Record<string, unknown> = {}, ...kids: Kid[]): HTMLElementTagNameMap[K] {
  const [name, ...classes] = tag.split('.');
  const e = document.createElement(name as K);
  if (classes.length) e.className = classes.join(' ');
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null) continue;
    if (k.startsWith('on') || k in e && k !== 'role') (e as unknown as Record<string, unknown>)[k] = v; else e.setAttribute(k, String(v));
  }
  e.append(...kids.filter((k): k is Node | string => k !== null && k !== false && k !== undefined));
  return e;
}
/** Writes only when something changed, so nothing is laid out for nothing. */
export const text = (e: HTMLElement, s: string): void => { if (e.textContent !== s) e.textContent = s; };
export const cls = (e: HTMLElement, name: string, on: boolean): void => { if (e.classList.contains(name) !== on) e.classList.toggle(name, on); };
