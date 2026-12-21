/** Unified design tokens for the editor UI (neumorphism style).
 *  Theme-dependent values use CSS custom properties so dark mode works automatically. */
export const EDITOR_TOKENS = {
  // Colors — reference CSS variables for automatic dark mode support
  colorBg: 'var(--neu-bg)',
  colorBgSecondary: 'var(--editor-bg-secondary)',
  colorBgTertiary: 'var(--editor-bg-tertiary)',
  colorBorder: 'var(--border-divider)',
  colorBorderLight: 'var(--border-subtle)',
  colorText: 'var(--text-primary)',
  colorTextSecondary: 'var(--text-secondary)',
  colorTextMuted: 'var(--text-muted)',
  colorAccent: 'var(--text-heading)',
  colorError: '#dc2626',
  colorErrorBg: 'var(--editor-error-bg)',
  colorSuccess: '#10b981',
  colorWarning: '#f59e0b',
  colorWarningBg: 'var(--editor-warning-bg)',

  // Neumorphism & Liquid Glass surfaces — reference CSS variables
  shadowRaised: '6px 6px 14px var(--neu-shadow-dark), -6px -6px 14px var(--neu-shadow-light), inset 1px 1px 0 var(--neu-rim-top), inset -1px -1px 0 var(--neu-rim-bottom)',
  shadowInset: 'inset 3px 3px 6px var(--neu-shadow-dark-strong), inset -3px -3px 6px var(--neu-shadow-light-strong)',
  shadowBtn: '3px 3px 6px var(--neu-shadow-dark), -3px -3px 6px var(--neu-shadow-light), inset 0.75px 0.75px 0 var(--neu-rim-top)',
  shadowBtnHover: '1px 1px 3px var(--neu-shadow-dark), -1px -1px 3px var(--neu-shadow-light)',
  overlayBg: 'var(--overlay-bg)',
  backdropBlur: 'blur(12px) saturate(160%)',
  lgSurface: 'var(--lg-surface)',
  lgSurfaceStrong: 'var(--lg-surface-strong)',
  lgModalBlur: 'blur(24px) saturate(195%)',
  lgPillBlur: 'blur(12px) saturate(185%)',
  lgInputBg: 'color-mix(in srgb, var(--neu-bg) 78%, transparent)',
  lgTrackBg: 'color-mix(in srgb, var(--neu-bg) 58%, transparent)',
  lgHoverBg: 'color-mix(in srgb, var(--lg-pill-mid) 60%, transparent)',
  lgPillBg: 'linear-gradient(180deg, var(--lg-pill-top), var(--lg-pill-mid) 58%, var(--lg-pill-bottom))',
  lgPillShadow: '0 6px 16px -6px var(--lg-shadow), inset 0 1.25px 0.5px var(--lg-rim-top), inset 0 -1px 0.75px var(--lg-rim-bottom), inset 1px 0 0.75px var(--lg-rim-side)',
  lgModalShadow: '0 24px 56px -14px var(--lg-shadow), inset 0 1.5px 0 var(--lg-rim-top), inset 0 -1px 0 var(--lg-rim-bottom), inset 1px 0 0 var(--lg-rim-side)',

  // Spacing
  spacingXs: '0.25rem',
  spacingSm: '0.375rem',
  spacingMd: '0.5rem',
  spacingLg: '0.75rem',
  spacingXl: '1rem',
  spacing2xl: '1.25rem',
  spacing3xl: '1.5rem',

  // Typography
  fontSans: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
  fontMono: "'SF Mono', 'Fira Code', 'Fira Mono', Menlo, monospace",
  fontSizeXs: '0.75rem',
  fontSizeSm: '0.8125rem',
  fontSizeMd: '0.875rem',
  fontSizeBase: '0.9375rem',
  fontSizeLg: '1rem',

  // Generous concentric Apple G2 border radius scale
  radiusSm: '0.85rem',
  radiusMd: '1.15rem',
  radiusLg: '1.75rem',
  radiusXl: '2.5rem',
  radiusPill: '9999px',

  // Transitions
  transitionFast: '150ms ease',
} as const;
