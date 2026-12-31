// Motion and DOM updates. Everything here turns itself off under prefers-reduced-motion.
export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const EASE = 'cubic-bezier(.22,1,.36,1)';

/** Updates `root` to match an HTML string while keeping existing nodes, so focus, scroll and CSS transitions survive. */
export function morph(root, html) {
  const t = document.createElement('template'); t.innerHTML = html; sync(root, t.content);
}
function sync(a, b) {
  const keyed = new Map([...a.children].filter(c => c.dataset.key).map(c => [c.dataset.key, c]));
  let cur = a.firstChild;
  for (const n of [...b.childNodes]) {
    const k = n.dataset?.key;
    let m = k ? keyed.get(k) : cur && !cur.dataset?.key && cur.nodeName === n.nodeName ? cur : null;
    if (m && m.nodeName !== n.nodeName) m = null;
    if (!m) { a.insertBefore(n, cur); continue; }
    if (m === cur) cur = cur.nextSibling; else a.insertBefore(m, cur);
    if (m.nodeType !== 1) { if (m.nodeValue !== n.nodeValue) m.nodeValue = n.nodeValue; continue; }
    for (const { name } of [...m.attributes]) if (!n.hasAttribute(name)) m.removeAttribute(name);
    for (const { name, value } of n.attributes) if (m.getAttribute(name) !== value) m.setAttribute(name, value);
    sync(m, n);
  }
  while (cur) { const next = cur.nextSibling; cur.remove(); cur = next; }
}

/** Runs an update, then glides keyed items from where they were. New items fade in, one after another. */
export function flip(root, update, dir = 0) {
  if (calm) return update();
  const items = () => [...root.querySelectorAll('[data-key]')];
  const was = new Map(items().map(e => [e.dataset.key, e.getBoundingClientRect()]));
  update();
  let n = 0;
  for (const e of items()) {
    const a = was.get(e.dataset.key), b = e.getBoundingClientRect();
    if (a) {
      const dx = a.left - b.left, dy = a.top - b.top;
      if (Math.abs(dx) + Math.abs(dy) > 1 && !e.parentElement.closest('[data-key]')) e.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'none' }], { duration: 420, easing: EASE });
    } else if (b.top < innerHeight + 200 && !e.parentElement.closest('[data-key]')) {
      e.animate([{ opacity: 0, transform: `translate(${dir * 36}px,${dir ? 0 : 14}px)` }, { opacity: 1, transform: 'none' }], { duration: 460, delay: Math.min(n++, 10) * 38, easing: EASE, fill: 'backwards' });
    }
  }
}

const seen = new Map();
/** Counts [data-count] numbers from their last value and sweeps [data-arc] rings and [data-w] bars. */
export function tally(root, format) {
  for (const e of root.querySelectorAll('[data-count]')) {
    const to = +e.dataset.count, k = e.dataset.id, from = seen.get(k) ?? 0; seen.set(k, to);
    if (calm || from === to) { e.textContent = format(to); continue; }
    const t0 = performance.now(), run = ++e._run || (e._run = 1);
    const step = t => {
      if (e._run !== run || !e.isConnected) return;
      const p = Math.min(1, (t - t0) / 800), v = from + (to - from) * (1 - (1 - p) ** 4);
      e.textContent = format(p === 1 ? to : Math.round(v)); if (p < 1) requestAnimationFrame(step);
    };
    e.textContent = format(to); requestAnimationFrame(step);
  }
  for (const e of root.querySelectorAll('[data-arc]')) {
    const [len, off] = e.dataset.arc.split(',').map(Number), k = e.dataset.id, [l0, o0] = seen.get(k) || [0, off]; seen.set(k, [len, off]);
    const at = (l, o) => ({ strokeDasharray: `${l} 100`, strokeDashoffset: `${-o}` });
    Object.assign(e.style, at(len, off)); e.style.opacity = len > .05 ? 1 : 0;
    if (!calm && (l0 !== len || o0 !== off)) e.animate([at(l0, o0), at(len, off)], { duration: 900, easing: EASE });
  }
  for (const e of root.querySelectorAll('[data-w]')) {
    const w = +e.dataset.w, k = e.dataset.id, from = seen.get(k) ?? 0; seen.set(k, w); e.style.width = `${w}%`;
    if (!calm && from !== w) e.animate([{ width: `${from}%` }, { width: `${w}%` }], { duration: 800, easing: EASE });
  }
}
export const forget = () => seen.clear();
