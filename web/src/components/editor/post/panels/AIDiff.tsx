import type { FC } from 'react';
import { EDITOR_TOKENS as T } from '~/components/editor/shared/editor-tokens';

interface AIDiffPanelProps {
  originalText: string;
  suggestedText: string;
  isStreaming: boolean;
  position: { top: number; left: number };
  onAccept: () => void;
  onReject: () => void;
  onCancel: () => void;
}

const AIDiffPanel: FC<AIDiffPanelProps> = ({
  originalText, suggestedText, isStreaming, position, onAccept, onReject, onCancel,
}) => {
  return (
    <div
      className="rounded-[1.75rem]"
      style={{
        position: 'absolute', top: position.top, left: position.left,
        background: T.lgSurfaceStrong,
        backdropFilter: T.lgModalBlur,
        WebkitBackdropFilter: T.lgModalBlur,
        border: 'none',
        borderRadius: '1.75rem',
        boxShadow: T.lgModalShadow,
        width: '440px', maxWidth: '92vw', maxHeight: '320px', zIndex: 1500,
        padding: T.spacingMd,
        fontFamily: T.fontSans, fontSize: T.fontSizeSm,
        display: 'flex', flexDirection: 'column', gap: T.spacingMd,
        overflow: 'hidden',
      }}
    >
      {/* Diff content — two borderless recessed G2 wells (theme-safe) */}
      <div style={{ display: 'flex', gap: T.spacingSm, flex: 1, minHeight: 0, overflow: 'hidden' }}>
        <div className="rounded-[1.15rem]" style={{
          flex: 1, padding: T.spacingMd,
          borderRadius: '1.15rem',
          background: 'color-mix(in srgb, var(--easter-egg-found) 12%, var(--neu-bg))',
          boxShadow: T.shadowInset,
          fontSize: T.fontSizeXs, fontFamily: T.fontMono,
          whiteSpace: 'pre-wrap', wordBreak: 'break-word',
          color: T.colorText, maxHeight: '210px', overflow: 'auto',
        }}>
          {originalText}
        </div>
        <div className="rounded-[1.15rem]" style={{
          flex: 1, padding: T.spacingMd,
          borderRadius: '1.15rem',
          background: 'color-mix(in srgb, var(--archive-cell-dark) 14%, var(--neu-bg))',
          boxShadow: T.shadowInset,
          fontSize: T.fontSizeXs, fontFamily: T.fontMono,
          whiteSpace: 'pre-wrap', wordBreak: 'break-word',
          color: T.colorText, maxHeight: '210px', overflow: 'auto',
        }}>
          {suggestedText}
          {isStreaming && <span style={{ opacity: 0.5 }}>▊</span>}
        </div>
      </div>

      {/* Actions */}
      <div style={{
        display: 'flex', justifyContent: 'flex-end', gap: T.spacingSm,
      }}>
        {isStreaming ? (
          <button type="button" className="editor-btn" onClick={onCancel} style={pillBtnStyle(false)}>
            Cancel
          </button>
        ) : (
          <>
            <button type="button" className="editor-btn" onClick={onReject} style={pillBtnStyle(false)}>
              Reject
            </button>
            <button type="button" className="editor-btn" onClick={onAccept} style={pillBtnStyle(true)}>
              Accept
            </button>
          </>
        )}
      </div>
    </div>
  );
};

function pillBtnStyle(primary: boolean): React.CSSProperties {
  return {
    padding: `${T.spacingXs} ${T.spacingXl}`,
    background: primary ? T.lgPillBg : T.lgInputBg,
    backdropFilter: primary ? T.lgPillBlur : undefined,
    WebkitBackdropFilter: primary ? T.lgPillBlur : undefined,
    color: primary ? T.colorAccent : T.colorTextSecondary,
    border: 'none',
    borderRadius: T.radiusPill,
    fontSize: T.fontSizeXs,
    boxShadow: primary ? T.lgPillShadow : T.shadowBtn,
    cursor: 'pointer',
    fontWeight: primary ? 700 : 500,
    transition: `all ${T.transitionFast}`,
  };
}

export default AIDiffPanel;
