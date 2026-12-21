import { NAV_LOADING_TEXT } from '~/consts';

/**
 * Neumorphic loading overlay for slow network navigation.
 * Aborts pending low-priority images and shows a spinner after 400ms.
 */

const OVERLAY_ID = 'nav-loading-overlay';
const STYLE_ID = 'nav-loading-style';
const DELAY_MS = 400;

const CSS = `#${OVERLAY_ID}{position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;background:var(--overlay-bg,rgba(163,177,198,.45));backdrop-filter:blur(10px) saturate(160%);-webkit-backdrop-filter:blur(10px) saturate(160%);opacity:0;pointer-events:none;transition:opacity .35s ease}#${OVERLAY_ID}.visible{opacity:1;pointer-events:auto}.nav-loading-card{display:flex;flex-direction:column;align-items:center;gap:12px;padding:24px 36px;border-radius:2rem;corner-shape:var(--corner-shape-g2,superellipse(1.65));background:var(--lg-surface-strong,rgba(255,255,255,.62));backdrop-filter:blur(22px) saturate(190%);-webkit-backdrop-filter:blur(22px) saturate(190%);box-shadow:0 24px 56px -14px var(--lg-shadow,rgba(72,92,126,.2)),inset 0 1.5px 0 var(--lg-rim-top,rgba(255,255,255,.94)),inset 0 -1px 0 var(--lg-rim-bottom,rgba(148,163,184,.28));transform:scale(.92);transition:transform .35s cubic-bezier(.22,1,.36,1)}#${OVERLAY_ID}.visible .nav-loading-card{transform:scale(1)}.nav-spinner-ring{width:42px;height:42px;border-radius:50%;corner-shape:round;box-shadow:inset 4px 4px 8px var(--neu-shadow-dark-strong,rgb(163 177 198/.7)),inset -4px -4px 8px var(--neu-shadow-light-strong,rgb(255 255 255/.8));display:flex;align-items:center;justify-content:center}.nav-spinner{width:24px;height:24px;border:3px solid var(--neu-shadow-dark,rgb(163 177 198/.6));border-top-color:var(--text-link,#4a90d9);border-radius:50%;corner-shape:round;animation:nav-spin .8s linear infinite}@keyframes nav-spin{to{transform:rotate(360deg)}}`;

const OVERLAY_HTML = `<div class="nav-loading-card"><div class="nav-spinner-ring"><div class="nav-spinner"></div></div><div style="font-size:14px;color:var(--text-secondary,#64748b)">${NAV_LOADING_TEXT}</div></div>`;

let timer: ReturnType<typeof setTimeout> | null = null;

function injectStyle(doc: Document): void {
  if (doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement('style');
  style.id = STYLE_ID;
  style.textContent = CSS;
  doc.head.appendChild(style);
}

function ensureOverlay(): void {
  injectStyle(document);
  if (document.getElementById(OVERLAY_ID) || !document.body) return;
  const el = document.createElement('div');
  el.id = OVERLAY_ID;
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = OVERLAY_HTML;
  document.body.appendChild(el);
}

function show(): void {
  ensureOverlay();
  document.getElementById(OVERLAY_ID)?.classList.add('visible');
}

function hide(): void {
  if (timer) { clearTimeout(timer); timer = null; }
  document.getElementById(OVERLAY_ID)?.classList.remove('visible');
}

function abortPendingImages(): void {
  document.querySelectorAll('img[fetchpriority="low"], img[loading="lazy"]:not(picture img)').forEach((img) => {
    if (!img.complete) { img.removeAttribute('src'); img.removeAttribute('srcset'); }
  });
}

// Initial setup
ensureOverlay();

// Astro client-side navigation
document.addEventListener('astro:before-preparation', () => {
  abortPendingImages();
  timer = setTimeout(show, DELAY_MS);
});

// Inject overlay into incoming document before swap
document.addEventListener('astro:before-swap', (e: any) => {
  const newDoc = e.newDocument as Document;
  injectStyle(newDoc);
  if (newDoc.body && !newDoc.getElementById(OVERLAY_ID)) {
    const el = newDoc.createElement('div');
    el.id = OVERLAY_ID;
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = OVERLAY_HTML;
    newDoc.body.appendChild(el);
  }
});

// Hide after navigation completes
document.addEventListener('astro:after-swap', () => { hide(); ensureOverlay(); });
document.addEventListener('astro:page-load', () => { hide(); ensureOverlay(); });
