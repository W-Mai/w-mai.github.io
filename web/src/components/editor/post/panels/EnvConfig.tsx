import { useState, useEffect, useCallback, useRef, type FC } from 'react';
import { createPortal } from 'react-dom';
import { EDITOR_TOKENS as T } from '~/components/editor/shared/editor-tokens';

interface EnvConfigPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

/** Known env var definitions with labels and descriptions */
const ENV_SCHEMA: { key: string; label: string; desc: string; secret?: boolean }[] = [
  { key: 'OPENAI_API_BASE', label: 'OpenAI API Base', desc: 'Base URL for OpenAI-compatible API' },
  { key: 'OPENAI_API_KEY', label: 'OpenAI API Key', desc: 'API key for AI text features', secret: true },
  { key: 'OPENAI_MODEL', label: 'OpenAI Model', desc: 'Model name (default: gpt-4o-mini)' },
  { key: 'ARK_API_KEY', label: 'Volcengine ARK Key', desc: 'API key for doubao vision model', secret: true },
];

const EnvConfigPanel: FC<EnvConfigPanelProps> = ({ isOpen, onClose }) => {
  const [vars, setVars] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [revealedKeys, setRevealedKeys] = useState<Set<string>>(new Set());
  const panelRef = useRef<HTMLDivElement>(null);

  // Fetch env vars on open
  useEffect(() => {
    if (!isOpen) return;
    setLoading(true);
    setError(null);
    setSuccess(false);
    fetch('/api/editor/env')
      .then(r => r.json())
      .then((data: Record<string, string>) => { setVars(data); setLoading(false); })
      .catch(err => { setError(err.message); setLoading(false); });
  }, [isOpen]);

  // Close on Escape or outside click
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    const handleClick = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) onClose();
    };
    document.addEventListener('keydown', handleKey);
    setTimeout(() => document.addEventListener('mousedown', handleClick), 0);
    return () => {
      document.removeEventListener('keydown', handleKey);
      document.removeEventListener('mousedown', handleClick);
    };
  }, [isOpen, onClose]);

  const handleChange = useCallback((key: string, value: string) => {
    setVars(prev => ({ ...prev, [key]: value }));
    setSuccess(false);
  }, []);

  const handleSave = useCallback(async () => {
    setSaving(true);
    setError(null);
    setSuccess(false);
    try {
      // Filter out empty values
      const toSave: Record<string, string> = {};
      for (const [k, v] of Object.entries(vars)) {
        if (v.trim()) toSave[k] = v.trim();
      }
      const res = await fetch('/api/editor/env', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(toSave),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'Failed to save');
      }
      setSuccess(true);
      setTimeout(() => setSuccess(false), 2000);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }, [vars]);

  const toggleReveal = useCallback((key: string) => {
    setRevealedKeys(prev => {
      const next = new Set(prev);
      next.has(key) ? next.delete(key) : next.add(key);
      return next;
    });
  }, []);

  if (!isOpen) return null;

  return createPortal(
    <div
      className="editor-overlay"
      style={{
        position: 'fixed', inset: 0, zIndex: 2500,
        background: T.overlayBg,
        backdropFilter: T.backdropBlur,
        WebkitBackdropFilter: T.backdropBlur,
        display: 'flex',
        alignItems: 'center', justifyContent: 'center',
      }}
    >
      <div
        ref={panelRef}
        className="editor-panel rounded-[2.25rem]"
        style={{
          width: '490px', maxWidth: '92vw', maxHeight: '84vh',
          background: T.lgSurfaceStrong,
          backdropFilter: T.lgModalBlur,
          WebkitBackdropFilter: T.lgModalBlur,
          borderRadius: '2.25rem',
          boxShadow: T.lgModalShadow,
          display: 'flex', flexDirection: 'column',
          fontFamily: T.fontSans, overflow: 'hidden',
        }}
      >
        {/* Header */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: `${T.spacingXl} ${T.spacing2xl} ${T.spacingMd}`,
        }}>
          <span style={{ fontSize: T.fontSizeBase, fontWeight: 700, color: T.colorAccent }}>
            ⚙️ Environment Variables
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

        {/* Content */}
        <div style={{ flex: 1, overflow: 'auto', padding: `${T.spacingSm} ${T.spacing2xl} ${T.spacingLg}` }}>
          {loading ? (
            <div style={{ padding: T.spacingXl, textAlign: 'center', color: T.colorTextMuted }}>Loading...</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: T.spacingLg }}>
              {ENV_SCHEMA.map(({ key, label, desc, secret }) => (
                <div key={key}>
                  <label style={{
                    display: 'block', fontSize: T.fontSizeSm, fontWeight: 600,
                    color: T.colorTextSecondary, marginBottom: '2px',
                  }}>
                    {label}
                  </label>
                  <div style={{ fontSize: '0.7rem', color: T.colorTextMuted, marginBottom: '6px' }}>
                    {desc}
                  </div>
                  <div style={{ display: 'flex', gap: T.spacingSm, alignItems: 'center' }}>
                    <input
                      type={secret && !revealedKeys.has(key) ? 'password' : 'text'}
                      value={vars[key] || ''}
                      onChange={e => handleChange(key, e.target.value)}
                      placeholder={`Enter ${key}`}
                      className="rounded-[1rem]"
                      style={{
                        flex: 1, padding: `${T.spacingMd} ${T.spacingLg}`,
                        background: T.lgInputBg, border: 'none',
                        borderRadius: '1rem', fontSize: T.fontSizeSm,
                        fontFamily: T.fontMono, color: T.colorText,
                        boxShadow: T.shadowInset, outline: 'none',
                      }}
                    />
                    {secret && (
                      <button
                        type="button"
                        className="editor-btn"
                        onClick={() => toggleReveal(key)}
                        title={revealedKeys.has(key) ? 'Hide' : 'Show'}
                        style={{
                          background: T.lgInputBg, border: 'none',
                          borderRadius: T.radiusPill, cursor: 'pointer',
                          width: '2.25rem', height: '2.25rem',
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          fontSize: T.fontSizeSm, color: T.colorTextMuted,
                          boxShadow: T.shadowBtn, flexShrink: 0,
                        }}
                      >
                        {revealedKeys.has(key) ? '🙈' : '👁'}
                      </button>
                    )}
                  </div>
                </div>
              ))}

              {/* Show any extra vars not in schema */}
              {Object.keys(vars)
                .filter(k => !ENV_SCHEMA.some(s => s.key === k))
                .map(key => (
                  <div key={key}>
                    <label style={{
                      display: 'block', fontSize: T.fontSizeSm, fontWeight: 600,
                      color: T.colorTextSecondary, marginBottom: '4px',
                    }}>
                      {key}
                    </label>
                    <input
                      type="text"
                      value={vars[key] || ''}
                      onChange={e => handleChange(key, e.target.value)}
                      className="rounded-[1rem]"
                      style={{
                        width: '100%', boxSizing: 'border-box',
                        padding: `${T.spacingMd} ${T.spacingLg}`,
                        background: T.lgInputBg, border: 'none',
                        borderRadius: '1rem', fontSize: T.fontSizeSm,
                        fontFamily: T.fontMono, color: T.colorText,
                        boxShadow: T.shadowInset, outline: 'none',
                      }}
                    />
                  </div>
                ))
              }
            </div>
          )}
        </div>

        {/* Error */}
        {error && (
          <div className="rounded-[1rem]" style={{
            margin: `0 ${T.spacing2xl} ${T.spacingMd}`,
            padding: `${T.spacingSm} ${T.spacingLg}`,
            borderRadius: '1rem',
            background: T.colorErrorBg,
            color: T.colorError, fontSize: T.fontSizeXs,
            boxShadow: T.shadowInset,
          }}>
            {error}
          </div>
        )}

        {/* Footer */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: T.spacingMd,
          padding: `${T.spacingMd} ${T.spacing2xl} ${T.spacingXl}`,
        }}>
          {success && (
            <span style={{ fontSize: T.fontSizeSm, color: T.colorSuccess, fontWeight: 600, marginRight: 'auto' }}>
              ✓ Saved
            </span>
          )}
          {!success && (
            <span style={{ fontSize: '0.68rem', color: T.colorTextMuted, marginRight: 'auto' }}>
              Saved to .env (git-ignored)
            </span>
          )}
          <button
            type="button"
            className="editor-btn"
            onClick={onClose}
            style={{
              padding: `${T.spacingMd} ${T.spacingXl}`,
              background: T.lgInputBg, border: 'none',
              borderRadius: T.radiusPill, cursor: 'pointer',
              fontSize: T.fontSizeSm, color: T.colorTextSecondary,
              boxShadow: T.shadowBtn,
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            className={!saving ? 'editor-btn' : ''}
            onClick={handleSave}
            disabled={saving}
            style={{
              padding: `${T.spacingMd} ${T.spacing2xl}`,
              background: T.lgPillBg,
              backdropFilter: T.lgPillBlur,
              WebkitBackdropFilter: T.lgPillBlur,
              border: 'none', borderRadius: T.radiusPill,
              cursor: saving ? 'wait' : 'pointer',
              fontSize: T.fontSizeSm, color: T.colorAccent, fontWeight: 700,
              boxShadow: T.lgPillShadow,
              opacity: saving ? 0.6 : 1,
            }}
          >
            {saving ? 'Saving...' : 'Save'}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
};

export default EnvConfigPanel;
