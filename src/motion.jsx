// Small motion helpers. Everything here respects "Animations: Off" and the system's reduced-motion setting.
import { useEffect, useState } from 'react';

export const motionOn = () => document.documentElement.dataset.motion !== 'calm' && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// Paper confetti in the app's ink colours.
export function confetti({ x = 0.5, y = 0.35, count = 110 } = {}) {
  if (!motionOn()) return;
  const c = document.createElement('canvas');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  c.width = innerWidth * dpr; c.height = innerHeight * dpr;
  c.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:90';
  document.body.appendChild(c);
  const ctx = c.getContext('2d');
  ctx.scale(dpr, dpr);
  const css = getComputedStyle(document.documentElement);
  const colors = ['--pen', '--mark', '--red', '--green'].map(v => css.getPropertyValue(v).trim() || '#2F55C9');
  const ox = innerWidth * x, oy = innerHeight * y;
  const bits = Array.from({ length: count }, () => {
    const a = Math.random() * Math.PI * 2, v = 6 + Math.random() * 9;
    return { x: ox, y: oy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 7, w: 6 + Math.random() * 6, h: 3 + Math.random() * 5, r: Math.random() * 6, vr: (Math.random() - .5) * .4, c: colors[Math.floor(Math.random() * colors.length)] };
  });
  const start = performance.now();
  const frame = t => {
    const k = (t - start) / 1800;
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    for (const b of bits) {
      b.vy += 0.32; b.vx *= 0.985; b.x += b.vx; b.y += b.vy; b.r += b.vr;
      ctx.save(); ctx.globalAlpha = Math.max(0, 1 - k * k); ctx.translate(b.x, b.y); ctx.rotate(b.r);
      ctx.fillStyle = b.c; ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h * Math.abs(Math.cos(b.r * 2))); ctx.restore();
    }
    if (k < 1) requestAnimationFrame(frame); else c.remove();
  };
  requestAnimationFrame(frame);
}

// Counts a number up from zero with an ease-out, for scores and streaks.
export function useCountUp(target, ms = 900) {
  const [n, setN] = useState(motionOn() ? 0 : target);
  useEffect(() => {
    if (!motionOn()) { setN(target); return; }
    let raf; const t0 = performance.now();
    const step = t => { const p = Math.min(1, (t - t0) / ms); const v = target * (1 - Math.pow(1 - p, 3)); setN(p >= 1 ? target : Number.isInteger(target) ? Math.round(v) : Math.round(v * 10) / 10); if (p < 1) raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target]);
  return n;
}

// A score that counts up, and throws confetti for a good result.
export function Score({ value, max, celebrate = 0.7 }) {
  const n = useCountUp(value);
  useEffect(() => { if (max && value / max >= celebrate) { const t = setTimeout(() => confetti(), 650); return () => clearTimeout(t); } }, [value, max]);
  return <span className="score redpen pop-in">{n}/{max}</span>;
}

// Theme changes spread out from where you clicked, as ink would.
export function withReveal(e, change) {
  if (!document.startViewTransition || !motionOn()) return change();
  const x = e?.clientX ?? innerWidth / 2, y = e?.clientY ?? innerHeight / 2;
  const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  const vt = document.startViewTransition(change);
  vt.ready.then(() => document.documentElement.animate(
    { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
    { duration: 520, easing: 'cubic-bezier(.3,.7,.2,1)', pseudoElement: '::view-transition-new(root)' },
  )).catch(() => {});
}
