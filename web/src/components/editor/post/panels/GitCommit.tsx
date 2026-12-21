import { useState, useEffect, useCallback, useRef, type FC } from 'react';
import { createPortal } from 'react-dom';
import { EDITOR_TOKENS as T } from '~/components/editor/shared/editor-tokens';

interface PendingPost {
  slug: string;
  title: string;
  files: string[];
  action: 'add' | 'update' | 'delete';
}

interface GitCommitModalProps {
  isOpen: boolean;
  pending: PendingPost[];
  aiEnabled: boolean;
  onCommit: (messages: Record<string, string>) => void;
  onCancel: () => void;
}

/** Default commit message template */
function defaultMsg(title: string, action: 'add' | 'update' | 'delete'): string {
  return `📝(post): ${action} "${title}"`;
}

const GitCommitModal: FC<GitCommitModalProps> = ({
  isOpen, pending, aiEnabled, onCommit, onCancel,
}) => {
  const [messages, setMessages] = useState<Record<string, string>>({});
  const [aiLoading, setAiLoading] = useState<Record<string, boolean>>({});

  // Reset messages only when modal first opens
  const prevOpen = useRef(false);
  useEffect(() => {
    if (isOpen && !prevOpen.current) {
      const defaults: Record<string, string> = {};
      for (const p of pending) defaults[p.slug] = defaultMsg(p.title, p.action);
      setMessages(defaults);
      setAiLoading({});
    }
    prevOpen.current = isOpen;
  }, [isOpen, pending]);

  const updateMessage = useCallback((slug: string, msg: string) => {
    setMessages((prev) => ({ ...prev, [slug]: msg }));
  }, []);

  // AI-generate commit message from diff content
  const handleAISuggest = useCallback(async (slug: string, title: string, action: string) => {
    setAiLoading((prev) => ({ ...prev, [slug]: true }));
    try {
      // Fetch diff for this post
      const diffRes = await fetch(`/api/editor/git?diff=${encodeURIComponent(slug)}`);
      if (!diffRes.ok) throw new Error('Failed to get diff');
      const { diff } = await diffRes.json();

      // Truncate diff to 3000 chars to stay within token limits
      const diffTruncated = diff?.slice(0, 3000) || '(no diff available)';

      const res = await fetch('/api/editor/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'suggest-commit-msg',
          content: `Title: ${title}\nAction: ${action}\n\nDiff:\n${diffTruncated}`,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'AI request failed');
      }

      const reader = res.body?.getReader();
      if (!reader) throw new Error('No response body');

      const decoder = new TextDecoder();
      let buffer = '';
      let fullText = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';
        for (const line of lines) {
          if (line.startsWith('data: ')) {
            try {
              const parsed = JSON.parse(line.slice(6));
              if (parsed.chunk) fullText += parsed.chunk;
              if (parsed.result) fullText = parsed.result;
            } catch {}
          }
        }
      }

      if (fullText.trim()) {
        updateMessage(slug, fullText.trim().replace(/^["']|["']$/g, ''));
      }
    } catch {
      // Silently fail, keep existing message
    } finally {
      setAiLoading((prev) => ({ ...prev, [slug]: false }));
    }
  }, [updateMessage]);

  const handleSubmit = useCallback(() => {
    onCommit(messages);
  }, [messages, onCommit]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Escape') onCancel();
  }, [onCancel]);

  if (!isOpen || pending.length === 0) return null;

  return createPortal(
    <div
      className="editor-overlay"
      onClick={(e) => { if (e.target === e.currentTarget) onCancel(); }}
      onKeyDown={handleKeyDown}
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
          padding: T.spacing2xl, width: '540px', maxWidth: '92vw', maxHeight: '82vh',
          fontFamily: T.fontSans, display: 'flex', flexDirection: 'column',
        }}
      >
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          marginBottom: T.spacingLg,
        }}>
          <span style={{ fontSize: T.fontSizeBase, fontWeight: 700, color: T.colorAccent }}>
            📦 Commit {pending.length} post{pending.length > 1 ? 's' : ''}
          </span>
          <button
            type="button"
            className="editor-btn"
            onClick={onCancel}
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

        <div style={{ flex: 1, overflow: 'auto', display: 'flex', flexDirection: 'column', gap: T.spacingLg }}>
          {pending.map((post) => (
            <div key={post.slug} className="rounded-[1.35rem]" style={{
              border: 'none', borderRadius: '1.35rem',
              background: T.lgTrackBg,
              boxShadow: `${T.shadowInset}, 0 1px 0 var(--lg-rim-top)`,
              padding: T.spacingLg,
            }}>
              {/* Post header */}
              <div style={{
                display: 'flex', alignItems: 'center', gap: T.spacingSm,
                marginBottom: T.spacingSm,
              }}>
                <span style={{ fontSize: T.fontSizeSm, fontWeight: 600, color: T.colorAccent, flex: 1 }}>
                  {post.title}
                </span>
                <span style={{ fontSize: T.fontSizeXs, color: T.colorTextMuted, fontFamily: T.fontMono }}>
                  {post.files.length} file{post.files.length > 1 ? 's' : ''}
                </span>
                {aiEnabled && (
                  <button
                    type="button"
                    className={!aiLoading[post.slug] ? 'editor-btn' : ''}
                    onClick={() => handleAISuggest(post.slug, post.title, post.action)}
                    disabled={!!aiLoading[post.slug]}
                    title="AI-generate commit message"
                    style={{
                      background: T.lgInputBg, border: 'none',
                      borderRadius: T.radiusPill, padding: '0.2rem 0.7rem',
                      fontSize: T.fontSizeXs, fontWeight: 600,
                      color: aiLoading[post.slug] ? T.colorTextMuted : T.colorAccent,
                      cursor: aiLoading[post.slug] ? 'wait' : 'pointer',
                      boxShadow: T.shadowBtn,
                      transition: `all ${T.transitionFast}`,
                    }}
                  >
                    {aiLoading[post.slug] ? '⏳' : '✨ AI'}
                  </button>
                )}
              </div>

              {/* Commit message textarea */}
              <textarea
                value={messages[post.slug] || ''}
                onChange={(e) => updateMessage(post.slug, e.target.value)}
                rows={3}
                className="rounded-[1rem]"
                style={{
                  width: '100%', padding: T.spacingMd,
                  border: 'none', borderRadius: '1rem',
                  background: T.lgInputBg, color: T.colorText,
                  boxShadow: T.shadowInset,
                  fontSize: T.fontSizeSm, fontFamily: T.fontMono,
                  resize: 'vertical', outline: 'none',
                  boxSizing: 'border-box',
                }}
              />

              {/* File list */}
              <div style={{ marginTop: T.spacingSm }}>
                {post.files.map((f) => (
                  <div key={f} style={{
                    fontSize: T.fontSizeXs, color: T.colorTextMuted,
                    fontFamily: T.fontMono, lineHeight: 1.6,
                  }}>
                    {f}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Actions */}
        <div style={{
          display: 'flex', justifyContent: 'flex-end', gap: T.spacingMd,
          marginTop: T.spacingXl,
        }}>
          <button
            type="button"
            className="editor-btn"
            onClick={onCancel}
            style={{
              padding: `${T.spacingMd} ${T.spacingXl}`, background: T.lgInputBg,
              border: 'none', borderRadius: T.radiusPill,
              fontSize: T.fontSizeSm, color: T.colorTextSecondary, cursor: 'pointer',
              boxShadow: T.shadowBtn,
              transition: `all ${T.transitionFast}`,
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            className="editor-btn"
            onClick={handleSubmit}
            style={{
              padding: `${T.spacingMd} ${T.spacing2xl}`,
              background: '#059669', color: '#fff',
              border: 'none', borderRadius: T.radiusPill,
              fontSize: T.fontSizeSm, fontWeight: 700, cursor: 'pointer',
              boxShadow: T.shadowBtn,
              transition: `all ${T.transitionFast}`,
            }}
          >
            Commit
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
};

export default GitCommitModal;
