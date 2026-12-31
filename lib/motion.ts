// Shared by everything that animates. Browser only.
/** True when the system asks for less motion. Every animation checks this first. */
export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const EASE = 'cubic-bezier(.22,1,.36,1)';

/** A small shower of petals from an element. */
export function burst(el: Element) {
  if (calm) return;
  const r = el.getBoundingClientRect(), host = el.closest('dialog') || document.body;
  for (let i = 0; i < 10; i++) {
    const p = document.createElement('i'), a = i / 10 * 6.28, d = 34 + Math.random() * 26;
    p.className = 'petal'; p.style.cssText = `left:${r.left + r.width / 2}px;top:${r.top + r.height / 2}px;background:var(--d${i % 7 + 1})`; host.append(p);
    p.animate([{ transform: 'translate(-50%,-50%) scale(1)', opacity: 1 }, { transform: `translate(${Math.cos(a) * d}px,${Math.sin(a) * d + 14}px) rotate(${a * 90}deg) scale(.3)`, opacity: 0 }], { duration: 650, easing: 'cubic-bezier(.1,.7,.3,1)' }).onfinish = () => p.remove();
  }
}
/** A quick beat, for a heart being tapped. */
export const beat = (el: Element) => { if (!calm) el.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.45)' }, { transform: 'scale(1)' }], { duration: 380, easing: EASE }); };
