import { useEffect, useRef, type FC } from 'react';
import AttachmentPanel from './Attachment';
import { EDITOR_TOKENS as T } from '~/components/editor/shared/editor-tokens';

interface Props {
  slug: string;
  title: string;
  isOpen: boolean;
  canInsert: boolean;
  refreshKey: number;
  onClose: () => void;
  onInsert: (markdown: string) => void;
  onChanged: () => void;
}

/** A native modal keeps keyboard focus inside the current post's attachments. */
const PostAttachments: FC<Props> = ({ slug, title, isOpen, canInsert, refreshKey, onClose, onInsert, onChanged }) => {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isOpen && !dialog.open) dialog.showModal();
    if (!isOpen && dialog.open) dialog.close();
  }, [isOpen]);

  return (
    <dialog
      ref={dialogRef}
      className="post-attachments-dialog rounded-[2.5rem]"
      aria-label="当前文章附件管理"
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClick={(event) => {
        if (event.target !== event.currentTarget) return;
        const bounds = event.currentTarget.getBoundingClientRect();
        if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) onClose();
      }}
      style={{
        width: 'min(840px, 92vw)', maxWidth: '92vw', height: 'min(760px, 82dvh)',
        maxHeight: '90dvh', margin: 'auto', padding: 0, border: 'none', borderRadius: T.radiusXl,
        background: T.lgSurfaceStrong,
        backdropFilter: T.lgModalBlur,
        WebkitBackdropFilter: T.lgModalBlur,
        color: T.colorText, boxShadow: T.lgModalShadow,
        overflow: 'hidden',
      }}
    >
      <style>{`
        .post-attachments-dialog {
          corner-shape: var(--corner-shape-g2);
        }
        .post-attachments-dialog::backdrop {
          background: ${T.overlayBg};
          backdrop-filter: ${T.backdropBlur};
          -webkit-backdrop-filter: ${T.backdropBlur};
        }
        .post-attachments-dialog button:focus-visible {
          outline: none;
          box-shadow: ${T.shadowInset};
        }
      `}</style>
      {isOpen && (
        <div style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}>
          <header style={{ display: 'flex', alignItems: 'center', gap: T.spacingLg, padding: `${T.spacing2xl} ${T.spacing3xl} ${T.spacingLg}` }}>
            <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: T.fontSizeLg, fontWeight: 700, color: T.colorAccent }} title={title}>📎 {title}</span>
            <button
              type="button"
              className="editor-btn"
              onClick={onClose}
              aria-label="关闭文章附件"
              style={{
                flexShrink: 0, background: T.lgInputBg, color: T.colorTextSecondary,
                border: 'none', borderRadius: T.radiusPill, boxShadow: T.shadowBtn,
                width: '2.25rem', height: '2.25rem', padding: 0,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                cursor: 'pointer', fontSize: T.fontSizeMd, transition: `all ${T.transitionFast}`,
              }}
            >✕</button>
          </header>
          <div style={{ flex: 1, minHeight: 0, overflow: 'hidden', padding: `0 ${T.spacing3xl} ${T.spacing3xl}` }}>
            <div className="rounded-[1.75rem]" style={{
              background: T.lgTrackBg, borderRadius: T.radiusLg,
              boxShadow: `${T.shadowInset}, 0 1px 0 var(--lg-rim-top)`,
              overflow: 'hidden', height: '100%',
            }}>
              <AttachmentPanel
                key={slug}
                scope={{ kind: 'post', slug }}
                canInsert={canInsert}
                refreshKey={refreshKey}
                onInsert={onInsert}
                onChanged={onChanged}
              />
            </div>
          </div>
        </div>
      )}
    </dialog>
  );
};

export default PostAttachments;
