/**
 * Direction-aware View Transition coordinator for Astro ClientRouter.
 *
 * Maps top-level routes to their visual left-to-right order in Header's tab-bar
 * so tab switches slide horizontally in sync with the header indicator, while
 * parent <-> child navigation uses a subtle depth transition.
 */

export type NavDirection = 'forward' | 'backward' | 'depth-in' | 'depth-out' | 'none';

export interface RouteMeta {
  /** Top-level tab index matching Header.astro left-to-right order (-1 if unmapped) */
  tabIndex: number;
  /** Depth inside that section (0 = section root, 1+ = detail / sub-page) */
  depth: number;
  /** Canonical normalized pathname */
  normalized: string;
}

const DROPDOWN_PREFIXES = ['/gallery', '/architecture', '/gamev1.8'];

export function normalizePath(pathname: string): string {
  const clean = pathname.split('?')[0].split('#')[0].replace(/\/+$/, '');
  return clean || '/';
}

export function classifyRoute(pathname: string): RouteMeta {
  const normalized = normalizePath(pathname);

  if (normalized === '/') {
    return { tabIndex: 0, depth: 0, normalized };
  }
  if (normalized === '/projects' || normalized === '/wishes') {
    return { tabIndex: 0, depth: 1, normalized };
  }
  if (normalized === '/blog') {
    return { tabIndex: 1, depth: 0, normalized };
  }
  if (normalized.startsWith('/blog/')) {
    const rest = normalized.slice('/blog/'.length);
    const segments = rest.split('/').filter(Boolean).length;
    return { tabIndex: 1, depth: Math.max(1, segments), normalized };
  }
  if (normalized === '/thoughts') {
    return { tabIndex: 2, depth: 0, normalized };
  }
  if (normalized.startsWith('/thoughts/')) {
    return { tabIndex: 2, depth: 1, normalized };
  }
  if (normalized === '/about' || normalized.startsWith('/about/')) {
    return { tabIndex: 3, depth: normalized === '/about' ? 0 : 1, normalized };
  }
  if (normalized === '/stats' || normalized.startsWith('/stats/')) {
    return { tabIndex: 4, depth: normalized === '/stats' ? 0 : 1, normalized };
  }
  if (normalized === '/friends' || normalized.startsWith('/friends/')) {
    return { tabIndex: 5, depth: normalized === '/friends' ? 0 : 1, normalized };
  }
  if (normalized === '/admin/live-editor' || normalized.startsWith('/admin/live-editor/')) {
    return { tabIndex: 6, depth: 0, normalized };
  }
  if (DROPDOWN_PREFIXES.some((p) => normalized === p || normalized.startsWith(p + '/'))) {
    return { tabIndex: 7, depth: 0, normalized };
  }

  return { tabIndex: -1, depth: normalized.split('/').filter(Boolean).length, normalized };
}

export function resolveNavDirection(fromPath: string, toPath: string): NavDirection {
  const from = classifyRoute(fromPath);
  const to = classifyRoute(toPath);

  if (from.normalized === to.normalized) {
    return 'none';
  }

  // Horizontal tab switch (different top-level sections)
  if (from.tabIndex >= 0 && to.tabIndex >= 0 && from.tabIndex !== to.tabIndex) {
    return to.tabIndex > from.tabIndex ? 'forward' : 'backward';
  }

  // Same top-level section: depth transition
  if (to.depth > from.depth) {
    return 'depth-in';
  }
  if (to.depth < from.depth) {
    return 'depth-out';
  }

  // Different pages inside the dropdown bucket or same-depth sibling
  return 'depth-in';
}

declare global {
  interface Window {
    __navTransitionsInstalled?: boolean;
  }
}

/**
 * Install global Astro ClientRouter hooks for directional View Transitions.
 * Safe to invoke multiple times; attaches listeners once per browsing context.
 */
export function installNavTransitions(): void {
  if (typeof window === 'undefined' || window.__navTransitionsInstalled) return;
  window.__navTransitionsInstalled = true;

  let activeDir: NavDirection = 'none';

  document.addEventListener('astro:before-preparation', (event: Event) => {
    const e = event as Event & { from?: URL; to?: URL };
    const fromPath = e.from?.pathname ?? window.location.pathname;
    const toPath = e.to?.pathname ?? window.location.pathname;

    activeDir = resolveNavDirection(fromPath, toPath);
    if (activeDir === 'none') {
      delete document.documentElement.dataset.navDir;
    } else {
      document.documentElement.dataset.navDir = activeDir;
    }
  });

  document.addEventListener('astro:before-swap', (event: Event) => {
    const e = event as Event & { newDocument?: Document };
    const newDoc = e.newDocument;
    if (!newDoc) return;

    if (activeDir === 'none') {
      delete newDoc.documentElement.dataset.navDir;
    } else {
      newDoc.documentElement.dataset.navDir = activeDir;
    }
  });

  document.addEventListener('astro:page-load', () => {
    activeDir = 'none';
    delete document.documentElement.dataset.navDir;
  });
}
