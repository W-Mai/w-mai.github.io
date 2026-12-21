/**
 * Delegated Apple Liquid Glass viscous touch physics controller.
 * Drives volumetric internal bloom (--lg-lx, --lg-ly, --lg-bloom) and
 * viscous press bulge (.lg-pressed) for every [data-lg-touch] surface
 * across Astro View Transitions without per-element listener leaks.
 */

import { playMicroSfx } from '~/lib/micro-acoustics';

declare global {
  interface Window {
    __lgTouchInstalled?: boolean;
  }
}

export function installLiquidGlassTouch(): void {
  if (typeof window === 'undefined' || window.__lgTouchInstalled) return;
  window.__lgTouchInstalled = true;

  let activePressed: HTMLElement | null = null;
  let activeHovered: HTMLElement | null = null;

  const setLocalPoint = (el: HTMLElement, e: PointerEvent) => {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const x = ((e.clientX - r.left) / r.width) * 100;
    const y = ((e.clientY - r.top) / r.height) * 100;
    el.style.setProperty('--lg-lx', `${Math.max(0, Math.min(100, x)).toFixed(1)}%`);
    el.style.setProperty('--lg-ly', `${Math.max(0, Math.min(100, y)).toFixed(1)}%`);
  };

  const clearHover = (el: HTMLElement | null) => {
    if (!el) return;
    el.classList.remove('lg-pressed');
    el.style.setProperty('--lg-bloom', '0');
  };

  document.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType === 'touch') return;
      const target = (e.target as HTMLElement | null)?.closest<HTMLElement>('[data-lg-touch]') ?? null;
      if (activeHovered && activeHovered !== target) {
        clearHover(activeHovered);
        activeHovered = null;
      }
      if (target) {
        activeHovered = target;
        setLocalPoint(target, e);
        if (!target.classList.contains('lg-pressed')) {
          target.style.setProperty('--lg-bloom', '0.48');
        }
      }
    },
    { passive: true },
  );

  document.addEventListener(
    'pointerdown',
    (e) => {
      const target = (e.target as HTMLElement | null)?.closest<HTMLElement>('[data-lg-touch]');
      if (!target) return;
      setLocalPoint(target, e);
      target.classList.add('lg-pressed');
      target.style.setProperty('--lg-bloom', '1');
      activePressed = target;
      playMicroSfx(target.dataset.lgTouch === 'glass' ? 'glass' : 'ceramic');
    },
    { passive: true },
  );

  const release = () => {
    if (!activePressed) return;
    const el = activePressed;
    activePressed = null;
    el.classList.remove('lg-pressed');
    el.style.setProperty('--lg-bloom', el === activeHovered ? '0.42' : '0');
  };

  window.addEventListener('pointerup', release, { passive: true });
  window.addEventListener('pointercancel', release, { passive: true });
  document.addEventListener('astro:before-swap', () => {
    clearHover(activeHovered);
    clearHover(activePressed);
    activeHovered = null;
    activePressed = null;
  });
}

installLiquidGlassTouch();
