import { useState, useEffect, useCallback, useRef, type FC } from 'react';
import { createPortal } from 'react-dom';
import { EDITOR_TOKENS as T } from './editor-tokens';

const POS_KEY = 'editor:stickerPanelPos';

function savePanelPos(pos: { x: number; y: number }) {
  try { localStorage.setItem(POS_KEY, JSON.stringify(pos)); } catch {}
}

function loadPanelPos(): { x: number; y: number } | null {
  try {
    const raw = localStorage.getItem(POS_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw);
    return typeof p.x === 'number' && typeof p.y === 'number' ? p : null;
  } catch { return null; }
}

interface StickerMeta {
  filename: string;
  aiName?: string;
  description?: string;
  tags?: string[];
}

interface StickerInfo {
  name: string;
  size: number;
  meta?: StickerMeta;
}

interface StickerPanelProps {
  isOpen: boolean;
  onClose: () => void;
  onInsertInline?: (syntax: string) => void;
  onInsertBlock?: (syntax: string) => void;
}

/** Check if a sticker matches the search filter using meta info */
function matchesFilter(s: StickerInfo, q: string): boolean {
  const lower = q.toLowerCase();
  if (s.name.toLowerCase().includes(lower)) return true;
  if (!s.meta) return false;
  if (s.meta.aiName?.toLowerCase().includes(lower)) return true;
  if (s.meta.description?.toLowerCase().includes(lower)) return true;
  if (s.meta.tags?.some(t => t.toLowerCase().includes(lower))) return true;
  return false;
}

const StickerPanel: FC<StickerPanelProps> = ({ isOpen, onClose, onInsertInline, onInsertBlock }) => {
  const [stickers, setStickers] = useState<StickerInfo[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [previewSticker, setPreviewSticker] = useState<string | null>(null);
  const [filter, setFilter] = useState('');
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number } | null>(null);
  const [panelPos, setPanelPos] = useState<{ x: number; y: number } | null>(() => loadPanelPos());
  const [recognizing, setRecognizing] = useState<Set<string>>(new Set());
  const [recognizeAll, setRecognizeAll] = useState(false);
  const [sheetVisible, setSheetVisible] = useState(false);
  const [closing, setClosing] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const isDragging = useRef(false);
  const abortRef = useRef(false);

  const isMobile = typeof window !== 'undefined' && window.innerWidth <= 640;

  // Animated close: play exit animation then call onClose
  const handleClose = useCallback(() => {
    setClosing(true);
    setSheetVisible(false);
    setTimeout(() => {
      setClosing(false);
      onClose();
    }, 200);
  }, [onClose]);

  const fetchStickers = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/editor/stickers');
      const data: StickerInfo[] = await res.json();
      setStickers(data);
      setError(null);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) fetchStickers();
  }, [isOpen, fetchStickers]);

  // Sheet entrance animation on mobile
  useEffect(() => {
    if (isOpen) {
      requestAnimationFrame(() => setSheetVisible(true));
    } else {
      setSheetVisible(false);
    }
  }, [isOpen]);

  // Drag handlers
  const handleDragStart = useCallback((e: React.MouseEvent) => {
    if (!panelRef.current) return;
    e.preventDefault();
    isDragging.current = true;
    const rect = panelRef.current.getBoundingClientRect();
    setDragOffset({ x: e.clientX - rect.left, y: e.clientY - rect.top });
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const handleMouseMove = (e: MouseEvent) => {
      if (!isDragging.current || !dragOffset) return;
      setPanelPos({ x: e.clientX - dragOffset.x, y: e.clientY - dragOffset.y });
    };
    const handleMouseUp = () => {
      if (isDragging.current && panelRef.current) {
        const rect = panelRef.current.getBoundingClientRect();
        savePanelPos({ x: rect.left, y: rect.top });
      }
      isDragging.current = false;
    };
    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isOpen, dragOffset]);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => { if (e.key === 'Escape') handleClose(); };
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('keydown', handleKey);
    };
  }, [isOpen, handleClose]);

  const handleUpload = useCallback(async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    setError(null);
    try {
      for (const file of Array.from(files)) {
        const name = file.name.toLowerCase().replace(/[^a-z0-9._-]/g, '-');
        const res = await fetch(`/api/editor/stickers/${encodeURIComponent(name)}`, {
          method: 'PUT', body: file,
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.error || `Failed to upload ${name}`);
        }
      }
      await fetchStickers();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }, [fetchStickers]);

  const handleDelete = useCallback(async (name: string) => {
    if (!confirm(`Delete sticker "${name}"?`)) return;
    try {
      await fetch(`/api/editor/stickers/${encodeURIComponent(name)}`, { method: 'DELETE' });
      await fetchStickers();
    } catch (err: any) {
      setError(err.message);
    }
  }, [fetchStickers]);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    handleUpload(e.dataTransfer.files);
  }, [handleUpload]);

  // AI recognize a single sticker
  const handleRecognize = useCallback(async (name: string) => {
    setRecognizing(prev => new Set(prev).add(name));
    try {
      const res = await fetch('/api/editor/stickers/recognize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filename: name }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Recognition failed');
      // Update local sticker meta
      setStickers(prev => prev.map(s =>
        s.name === name ? { ...s, meta: data.meta } : s
      ));
    } catch (err: any) {
      setError(err.message);
    } finally {
      setRecognizing(prev => { const n = new Set(prev); n.delete(name); return n; });
    }
  }, []);

  // AI recognize all unrecognized stickers
  const handleRecognizeAll = useCallback(async () => {
    const unrecognized = stickers.filter(s => !s.meta?.aiName);
    if (unrecognized.length === 0) return;
    setRecognizeAll(true);
    abortRef.current = false;
    for (const s of unrecognized) {
      if (abortRef.current) break;
      await handleRecognize(s.name);
    }
    setRecognizeAll(false);
  }, [stickers, handleRecognize]);

  const handleStopRecognizeAll = useCallback(() => {
    abortRef.current = true;
  }, []);

  const filtered = filter
    ? stickers.filter(s => matchesFilter(s, filter))
    : stickers;

  const unrecognizedCount = stickers.filter(s => !s.meta?.aiName).length;

  if (!isOpen) return null;

  return createPortal(
    <>
      {/* Preview lightbox */}
      {previewSticker && (
        <div
          className="editor-overlay"
          onClick={() => setPreviewSticker(null)}
          style={{
            position: 'fixed', inset: 0, zIndex: 3000,
            background: T.overlayBg,
            backdropFilter: T.backdropBlur,
            WebkitBackdropFilter: T.backdropBlur,
            display: 'flex',
            alignItems: 'center', justifyContent: 'center', cursor: 'zoom-out',
            padding: '1.5rem',
          }}
        >
          <img
            src={`/api/editor/stickers/${encodeURIComponent(previewSticker)}`}
            alt={previewSticker}
            className="rounded-[1.5rem]"
            style={{
              maxWidth: '80vw', maxHeight: '80vh', objectFit: 'contain',
              borderRadius: '1.5rem', boxShadow: T.lgModalShadow,
            }}
          />
        </div>
      )}

      {/* Backdrop (visible on mobile) */}
      <div
        className={`sticker-backdrop${sheetVisible ? ' visible' : ''}`}
        role="button"
        aria-label="Close sticker panel"
        onClick={handleClose}
      />

      {/* Panel — desktop: floating, mobile: bottom sheet */}
      <div ref={panelRef}
        className={`sticker-panel${panelPos && !isMobile ? ' has-pos' : ''}${closing ? ' closing' : ''}${sheetVisible ? ' sheet-visible' : ' sheet-entering'}`}
        style={panelPos && !isMobile ? { top: panelPos.y, left: panelPos.x } : undefined}
      >
        {/* Sheet handle (mobile only) */}
        <div className="sticker-panel-handle" />

        {/* Header (draggable on desktop) */}
        <div
          onMouseDown={isMobile ? undefined : handleDragStart}
          className="sticker-panel-header"
          style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            padding: `${T.spacingLg} ${T.spacingXl} ${T.spacingSm}`,
            cursor: isMobile ? 'default' : 'grab', userSelect: 'none',
          }}>
          <span style={{ fontSize: T.fontSizeBase, fontWeight: 700, color: T.colorAccent }}>😀 Stickers</span>
          <button
            type="button"
            className="editor-btn"
            onClick={handleClose}
            aria-label="Close"
            style={{
              background: T.lgInputBg, border: 'none', borderRadius: T.radiusPill,
              cursor: 'pointer', fontSize: T.fontSizeMd, color: T.colorTextMuted,
              width: '2rem', height: '2rem',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              boxShadow: T.shadowBtn,
            }}
          >✕</button>
        </div>

        {/* Search + Upload + AI */}
        <div onDrop={handleDrop} onDragOver={(e) => e.preventDefault()} style={{
          display: 'flex', gap: T.spacingSm, flexWrap: 'wrap', alignItems: 'center',
          padding: `${T.spacingSm} ${T.spacingXl} ${T.spacingMd}`,
        }}>
          <input
            type="text" placeholder="Search by name, description, tags..."
            value={filter} onChange={(e) => setFilter(e.target.value)}
            className="rounded-[1rem]"
            style={{
              flex: 1, minWidth: '120px', padding: `${T.spacingSm} ${T.spacingMd}`,
              border: 'none', borderRadius: '1rem',
              fontSize: T.fontSizeSm, background: T.lgInputBg,
              color: T.colorText, boxShadow: T.shadowInset, outline: 'none',
            }}
          />
          <input ref={fileInputRef} type="file" multiple accept=".png,.gif,.apng,.webp,.jpg,.jpeg,.svg"
            onChange={(e) => handleUpload(e.target.files)} style={{ display: 'none' }} />
          <button
            type="button"
            className={!uploading ? 'editor-btn' : ''}
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            style={{
              padding: `${T.spacingSm} ${T.spacingLg}`,
              background: T.lgInputBg, border: 'none',
              borderRadius: T.radiusPill, cursor: uploading ? 'wait' : 'pointer',
              fontSize: T.fontSizeXs, fontWeight: 600, color: T.colorTextSecondary,
              boxShadow: T.shadowBtn,
            }}
          >
            {uploading ? '...' : '📁 Upload'}
          </button>
          {recognizeAll ? (
            <button
              type="button"
              className="editor-btn"
              onClick={handleStopRecognizeAll}
              style={{
                padding: `${T.spacingSm} ${T.spacingLg}`,
                background: T.colorErrorBg, border: 'none',
                borderRadius: T.radiusPill, cursor: 'pointer',
                fontSize: T.fontSizeXs, fontWeight: 600, color: T.colorError,
                boxShadow: T.shadowBtn,
              }}
            >
              ⏹ Stop
            </button>
          ) : (
            <button
              type="button"
              className={unrecognizedCount > 0 ? 'editor-btn' : ''}
              onClick={handleRecognizeAll}
              disabled={unrecognizedCount === 0}
              title={unrecognizedCount > 0 ? `AI recognize ${unrecognizedCount} stickers` : 'All stickers recognized'}
              style={{
                padding: `${T.spacingSm} ${T.spacingLg}`,
                background: unrecognizedCount > 0 ? T.lgPillBg : T.lgTrackBg,
                backdropFilter: unrecognizedCount > 0 ? T.lgPillBlur : undefined,
                WebkitBackdropFilter: unrecognizedCount > 0 ? T.lgPillBlur : undefined,
                border: 'none',
                borderRadius: T.radiusPill, cursor: unrecognizedCount > 0 ? 'pointer' : 'default',
                fontSize: T.fontSizeXs, fontWeight: 600,
                color: unrecognizedCount > 0 ? 'var(--nav-blog-group-text)' : T.colorTextMuted,
                opacity: unrecognizedCount > 0 ? 1 : 0.55,
                boxShadow: unrecognizedCount > 0 ? T.lgPillShadow : 'none',
              }}
            >
              🤖 AI ({unrecognizedCount})
            </button>
          )}
        </div>

        {/* Error */}
        {error && (
          <div className="rounded-[1rem]" style={{
            margin: `0 ${T.spacingXl} ${T.spacingSm}`,
            padding: `${T.spacingSm} ${T.spacingMd}`, background: T.colorErrorBg,
            color: T.colorError, fontSize: T.fontSizeXs, borderRadius: '1rem',
            boxShadow: T.shadowInset,
            display: 'flex', alignItems: 'center', gap: T.spacingXs,
          }}>
            <span style={{ flex: 1 }}>{error}</span>
            <button type="button" onClick={() => setError(null)} style={{
              background: 'none', border: 'none', color: T.colorError, cursor: 'pointer',
            }}>×</button>
          </div>
        )}

        {/* Sticker grid */}
        <div style={{ flex: 1, overflow: 'auto', padding: `${T.spacingXs} ${T.spacingXl} ${T.spacingXl}` }}>
          {isLoading && stickers.length === 0 ? (
            <div style={{ padding: T.spacingXl, color: T.colorTextMuted, textAlign: 'center' }}>Loading...</div>
          ) : filtered.length === 0 ? (
            <div style={{ padding: T.spacingXl, color: T.colorTextMuted, fontSize: T.fontSizeSm, textAlign: 'center' }}>
              {stickers.length === 0 ? 'No stickers yet. Upload some!' : 'No matches'}
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(96px, 1fr))', gap: T.spacingMd }}>
              {filtered.map((s) => {
                const isRecognizing = recognizing.has(s.name);
                const hasMeta = !!s.meta?.aiName;
                return (
                  <div
                    key={s.name}
                    className="rounded-[1rem]"
                    style={{
                      display: 'flex', flexDirection: 'column', alignItems: 'center',
                      padding: '8px 6px', borderRadius: '1rem',
                      background: T.lgTrackBg, position: 'relative',
                      boxShadow: T.shadowInset,
                      transition: `background ${T.transitionFast}, transform ${T.transitionFast}`,
                    }}
                    onMouseEnter={(e) => { e.currentTarget.style.background = T.lgHoverBg; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = T.lgTrackBg; }}
                  >
                    {/* Meta indicator dot */}
                    {hasMeta && (
                      <div style={{
                        position: 'absolute', top: '6px', right: '6px',
                        width: '6px', height: '6px', borderRadius: '50%',
                        background: 'var(--archive-cell-dark)',
                      }} title={`${s.meta!.aiName}\n${s.meta!.description}`} />
                    )}

                    <img
                      src={`/api/editor/stickers/${encodeURIComponent(s.name)}`}
                      alt={s.meta?.description || s.name}
                      onClick={() => setPreviewSticker(s.name)}
                      style={{ width: '48px', height: '48px', objectFit: 'contain', cursor: 'zoom-in' }}
                    />
                    <div style={{
                      fontSize: '0.62rem', color: T.colorTextMuted,
                      overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                      width: '100%', textAlign: 'center', marginTop: '4px', maxWidth: '84px',
                    }} title={s.meta?.aiName ? `${s.meta.aiName}\n${s.meta.description}` : s.name}>
                      {s.meta?.aiName || s.name.replace(/\.[^.]+$/, '')}
                    </div>
                    <div style={{ display: 'flex', gap: '3px', marginTop: '5px', flexWrap: 'wrap', justifyContent: 'center' }}>
                      <button
                        type="button"
                        onClick={() => { onInsertInline?.(`:sticker[${s.name}]:`); handleClose(); }}
                        title="Insert inline" style={{
                          background: T.lgInputBg, border: 'none',
                          borderRadius: T.radiusPill, cursor: 'pointer', padding: '2px 6px',
                          fontSize: '0.6rem', color: T.colorTextSecondary,
                          boxShadow: T.shadowBtn,
                        }}
                      >行内</button>
                      <button
                        type="button"
                        onClick={() => { onInsertBlock?.(`\n::sticker[${s.name}]::\n`); handleClose(); }}
                        title="Insert block" style={{
                          background: T.lgInputBg, border: 'none',
                          borderRadius: T.radiusPill, cursor: 'pointer', padding: '2px 6px',
                          fontSize: '0.6rem', color: T.colorTextSecondary,
                          boxShadow: T.shadowBtn,
                        }}
                      >行间</button>
                      <button
                        type="button"
                        onClick={() => handleRecognize(s.name)}
                        disabled={isRecognizing}
                        title={hasMeta ? 'Re-recognize with AI' : 'AI recognize'}
                        style={{
                          background: T.lgInputBg, border: 'none',
                          borderRadius: T.radiusPill, cursor: isRecognizing ? 'wait' : 'pointer',
                          padding: '2px 5px', fontSize: '0.6rem',
                          color: isRecognizing ? T.colorTextMuted : 'var(--nav-blog-group-text)',
                          opacity: isRecognizing ? 0.6 : 1,
                          boxShadow: T.shadowBtn,
                        }}
                      >{isRecognizing ? '…' : '🤖'}</button>
                      <button
                        type="button"
                        onClick={() => handleDelete(s.name)}
                        title="Delete" style={{
                          background: 'none', border: 'none', borderRadius: T.radiusPill, cursor: 'pointer',
                          padding: '2px 4px', fontSize: '0.62rem', color: T.colorTextMuted,
                        }}
                        onMouseEnter={(e) => { e.currentTarget.style.color = T.colorError; }}
                        onMouseLeave={(e) => { e.currentTarget.style.color = T.colorTextMuted; }}
                      >✕</button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </>,
    document.body,
  );
};

export default StickerPanel;
