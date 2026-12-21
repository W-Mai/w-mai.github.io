import { useEffect, type FC } from 'react';
import { createPortal } from 'react-dom';
import { SHORTCUTS } from '~/lib/editor/shortcuts';
import { EDITOR_TOKENS as T } from '~/components/editor/shared/editor-tokens';

interface ShortcutPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

/** Format CodeMirror key notation to display label */
function formatKey(key: string): string {
  return key
    .replace('Mod', '⌘')
    .replace('Shift', '⇧')
    .replace('Tab', '⇥')
    .replace(/-/g, '');
}

const categories = ['formatting', 'editing', 'navigation', 'ai'] as const;
const categoryLabels: Record<string, string> = {
  formatting: 'Formatting',
  editing: 'Editing',
  navigation: 'Navigation',
  ai: 'AI',
};

const ShortcutPanel: FC<ShortcutPanelProps> = ({ isOpen, onClose }) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return createPortal(
    <div
      className="editor-overlay"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      style={{
        position: 'fixed', inset: 0, zIndex: 2000,
        background: T.overlayBg,
        backdropFilter: T.backdropBlur,
        WebkitBackdropFilter: T.backdropBlur,
        display: 'flex',
        alignItems: 'center', justifyContent: 'center',
      }}
    >
      <div
        className="editor-panel rounded-[2.25rem]"
        style={{
          background: T.lgSurfaceStrong,
          backdropFilter: T.lgModalBlur,
          WebkitBackdropFilter: T.lgModalBlur,
          borderRadius: '2.25rem',
          boxShadow: T.lgModalShadow,
          padding: T.spacing2xl, width: '380px', maxWidth: '92vw', maxHeight: '80vh', overflow: 'auto',
          fontFamily: T.fontSans,
        }}
      >
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          marginBottom: T.spacingLg,
        }}>
          <span style={{ fontSize: T.fontSizeBase, fontWeight: 700, color: T.colorAccent }}>
            ⌨️ Keyboard Shortcuts
          </span>
          <button
            type="button"
            className="editor-btn"
            onClick={onClose}
            aria-label="Close"
            style={{
              background: T.lgInputBg, border: 'none', borderRadius: T.radiusPill,
              cursor: 'pointer', fontSize: T.fontSizeMd, color: T.colorTextMuted,
              width: '2.15rem', height: '2.15rem',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              boxShadow: T.shadowBtn,
            }}
          >✕</button>
        </div>
        {categories.map((cat) => {
          const items = SHORTCUTS.filter((s) => s.category === cat);
          if (items.length === 0) return null;
          return (
            <div key={cat} style={{ marginBottom: T.spacingLg }}>
              <div style={{ fontSize: T.fontSizeXs, fontWeight: 700, color: T.colorTextMuted, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: T.spacingSm }}>
                {categoryLabels[cat]}
              </div>
              {items.map((s) => (
                <div key={s.action} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: `${T.spacingXs} 0`, fontSize: T.fontSizeSm }}>
                  <span style={{ color: T.colorText }}>{s.label}</span>
                  <kbd style={{
                    background: T.lgInputBg, border: 'none',
                    borderRadius: T.radiusPill, padding: '0.14rem 0.6rem',
                    fontSize: T.fontSizeXs, fontWeight: 600,
                    fontFamily: T.fontSans, color: T.colorTextSecondary,
                    boxShadow: T.shadowInset,
                  }}>
                    {formatKey(s.key)}
                  </kbd>
                </div>
              ))}
            </div>
          );
        })}
      </div>
    </div>,
    document.body,
  );
};

export default ShortcutPanel;
