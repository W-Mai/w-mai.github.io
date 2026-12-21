import { useState, useEffect, useCallback, useRef, type FC } from 'react';
import { EDITOR_TOKENS as T } from './editor-tokens';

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

interface StickerPickerProps {
  /** Screen position to anchor the picker */
  position: { x: number; y: number };
  /** Called with selected sticker name */
  onSelect: (name: string) => void;
  onClose: () => void;
}

const StickerPicker: FC<StickerPickerProps> = ({ position, onSelect, onClose }) => {
  const [stickers, setStickers] = useState<StickerInfo[]>([]);
  const [filter, setFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const panelRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetch('/api/editor/stickers')
      .then(r => r.json())
      .then((data: StickerInfo[]) => { setStickers(data); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  // Auto-focus search input
  useEffect(() => { inputRef.current?.focus(); }, []);

  // Close on Escape or click outside
  useEffect(() => {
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
  }, [onClose]);

  const filtered = filter
    ? stickers.filter(s => {
        const q = filter.toLowerCase();
        if (s.name.toLowerCase().includes(q)) return true;
        if (!s.meta) return false;
        if (s.meta.aiName?.toLowerCase().includes(q)) return true;
        if (s.meta.description?.toLowerCase().includes(q)) return true;
        if (s.meta.tags?.some(t => t.toLowerCase().includes(q))) return true;
        return false;
      })
    : stickers;

  // Clamp position so panel stays within viewport — Apple Liquid Glass G2 popover
  const style: React.CSSProperties = {
    position: 'fixed',
    top: Math.min(position.y, window.innerHeight - 340),
    left: Math.min(position.x, window.innerWidth - 320),
    width: '316px', maxHeight: '330px',
    background: T.lgSurfaceStrong,
    backdropFilter: T.lgModalBlur,
    WebkitBackdropFilter: T.lgModalBlur,
    borderRadius: '1.75rem',
    boxShadow: T.lgModalShadow,
    display: 'flex', flexDirection: 'column',
    zIndex: 2500, fontFamily: T.fontSans,
    overflow: 'hidden',
  };

  return (
    <div ref={panelRef} className="rounded-[1.75rem]" style={style}>
      {/* Search bar */}
      <div style={{ padding: '0.65rem 0.65rem 0.35rem' }}>
        <input
          ref={inputRef}
          type="text"
          placeholder="Search stickers..."
          value={filter}
          onChange={e => setFilter(e.target.value)}
          className="rounded-[1rem]"
          style={{
            width: '100%', boxSizing: 'border-box',
            padding: `${T.spacingSm} ${T.spacingMd}`,
            border: 'none', borderRadius: '1rem',
            fontSize: T.fontSizeSm, background: T.lgInputBg,
            color: T.colorText, boxShadow: T.shadowInset, outline: 'none',
          }}
        />
      </div>

      {/* Grid */}
      <div style={{ flex: 1, overflow: 'auto', padding: '0.35rem 0.65rem 0.65rem' }}>
        {loading ? (
          <div style={{ padding: '1rem', textAlign: 'center', color: T.colorTextMuted, fontSize: T.fontSizeSm }}>
            Loading...
          </div>
        ) : filtered.length === 0 ? (
          <div style={{ padding: '1rem', textAlign: 'center', color: T.colorTextMuted, fontSize: T.fontSizeSm }}>
            {stickers.length === 0 ? 'No stickers' : 'No matches'}
          </div>
        ) : (
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(60px, 1fr))',
            gap: '6px',
          }}>
            {filtered.map(s => (
              <button
                key={s.name}
                type="button"
                className="rounded-[0.9rem]"
                onClick={() => onSelect(s.name)}
                title={s.name.replace(/\.[^.]+$/, '')}
                style={{
                  display: 'flex', flexDirection: 'column', alignItems: 'center',
                  padding: '6px 4px', background: T.lgTrackBg,
                  border: 'none', borderRadius: '0.9rem',
                  cursor: 'pointer', transition: `background ${T.transitionFast}, transform ${T.transitionFast}`,
                }}
                onMouseEnter={e => { e.currentTarget.style.background = T.lgHoverBg; e.currentTarget.style.transform = 'translateY(-1px)'; }}
                onMouseLeave={e => { e.currentTarget.style.background = T.lgTrackBg; e.currentTarget.style.transform = ''; }}
              >
                <img
                  src={`/api/editor/stickers/${encodeURIComponent(s.name)}`}
                  alt={s.name}
                  loading="lazy"
                  style={{ width: '40px', height: '40px', objectFit: 'contain' }}
                />
                <span style={{
                  fontSize: '0.62rem', color: T.colorTextMuted,
                  overflow: 'hidden', textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap', width: '100%', textAlign: 'center',
                  marginTop: '3px',
                }}>
                  {s.meta?.aiName || s.name.replace(/\.[^.]+$/, '')}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default StickerPicker;
