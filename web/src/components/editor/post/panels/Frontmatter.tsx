import { type FC, useState, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { EDITOR_TOKENS as T } from '~/components/editor/shared/editor-tokens';
import ImageGenPanel from './ImageGen';
import TagInput from '~/components/editor/shared/TagInput';
import DateTimePicker from './DateTime';
import CategoryPicker from './Category';
import type { FrontmatterData } from '~/lib/editor/frontmatter';

interface FrontmatterPanelProps {
  slug?: string;
  data: FrontmatterData;
  onChange: (field: keyof FrontmatterData, value: FrontmatterData[keyof FrontmatterData]) => void;
  allCategories?: string[];
  onCategoriesChange?: (categories: string[]) => void;
  allTags?: string[];
}

/** Shared styles for field labels */
const labelStyle: React.CSSProperties = {
  display: 'block',
  fontSize: T.fontSizeSm,
  fontFamily: T.fontSans,
  fontWeight: 600,
  color: T.colorTextSecondary,
  marginBottom: T.spacingXs,
};

/** Shared base styles for text inputs and textareas — borderless recessed G2 wells */
const inputBaseStyle: React.CSSProperties = {
  width: '100%',
  boxSizing: 'border-box' as const,
  padding: `${T.spacingMd} ${T.spacingLg}`,
  background: 'color-mix(in srgb, var(--neu-bg) 78%, transparent)',
  border: 'none',
  borderRadius: '1rem',
  fontSize: T.fontSizeSm,
  fontFamily: T.fontSans,
  color: T.colorText,
  boxShadow: T.shadowInset,
  outline: 'none',
  transition: `box-shadow ${T.transitionFast}`,
};

/** Shared styles for the clear (×) button on optional fields */
const clearBtnStyle: React.CSSProperties = {
  background: 'none',
  border: 'none',
  cursor: 'pointer',
  padding: '0 4px',
  fontSize: T.fontSizeMd,
  color: T.colorTextMuted,
  lineHeight: 1,
  transition: `color ${T.transitionFast}`,
};

const IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.gif', '.svg', '.webp', '.avif']);

/** Resolve heroImage path to editor preview URL */
function resolveHeroImageUrl(heroImage: string, slug?: string): string {
  if (heroImage.startsWith('./assets/')) {
    return `/api/editor/assets/${encodeURIComponent(heroImage.replace('./assets/', ''))}`;
  }
  // Co-located image (e.g. ./strange-bug.jpg)
  const name = heroImage.replace('./', '');
  if (slug) {
    return `/api/editor/posts/${slug}/images/${encodeURIComponent(name)}`;
  }
  return `/api/editor/assets/${encodeURIComponent(name)}`;
}

const FrontmatterPanel: FC<FrontmatterPanelProps> = ({ slug, data, onChange, allCategories = [], onCategoriesChange, allTags = [] }) => {
  const [local, setLocal] = useState<FrontmatterData>(data);
  const [showImagePicker, setShowImagePicker] = useState(false);
  const [pickerClosing, setPickerClosing] = useState(false);
  const [assets, setAssets] = useState<{ name: string; ext: string }[]>([]);
  const [postImages, setPostImages] = useState<{ name: string; ext: string }[]>([]);
  const pickerRef = useRef<HTMLDivElement>(null);

  // Sync from external prop when the document changes (e.g. page switch)
  useEffect(() => {
    setLocal(data);
  }, [data]);

  // Fetch global assets and post co-located images when picker opens
  useEffect(() => {
    if (!showImagePicker) return;
    fetch('/api/editor/assets')
      .then((r) => r.json())
      .then((list: { name: string; ext: string }[]) => {
        setAssets(list.filter((a) => IMAGE_EXTS.has(a.ext)));
      })
      .catch(() => {});
    if (slug) {
      fetch(`/api/editor/posts/${slug}/images`)
        .then((r) => r.json())
        .then((list: { name: string; ext: string }[]) => {
          setPostImages(list.filter((a) => IMAGE_EXTS.has(a.ext)));
        })
        .catch(() => {});
    }
  }, [showImagePicker, slug]);

  // Animate-then-close helper
  const closePicker = useCallback(() => {
    if (!showImagePicker || pickerClosing) return;
    setPickerClosing(true);
    setTimeout(() => {
      setShowImagePicker(false);
      setPickerClosing(false);
    }, 200);
  }, [showImagePicker, pickerClosing]);

  // Close picker on outside click
  useEffect(() => {
    if (!showImagePicker) return;
    const handler = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        closePicker();
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [showImagePicker, closePicker]);

  const handleChange = useCallback(
    (field: keyof FrontmatterData, value: FrontmatterData[keyof FrontmatterData]) => {
      setLocal((prev) => ({ ...prev, [field]: value } as FrontmatterData));
      onChange(field, value);
    },
    [onChange],
  );

  const handleTagsChange = useCallback(
    (next: string[]) => {
      setLocal((prev) => ({ ...prev, tags: next }));
      onChange('tags', next);
    },
    [onChange],
  );

  // AI suggest meta
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const handleAiSuggest = useCallback(async () => {
    if (!slug) return;
    setAiLoading(true);
    setAiError('');
    try {
      const postRes = await fetch(`/api/editor/posts/${slug}`);
      if (!postRes.ok) { setAiError('Failed to load post'); return; }
      const content = await postRes.text();
      const res = await fetch('/api/editor/suggest-meta', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content, existingTags: allTags, existingCategories: allCategories }),
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => null);
        setAiError(errBody?.error || `AI request failed (${res.status})`);
        return;
      }
      const meta: { title?: string; description?: string; tags?: string[]; category?: string; error?: string } = await res.json();
      if (meta.error) { setAiError(meta.error); return; }
      if (meta.title && !local.title) { handleChange('title', meta.title); setLocal(p => ({ ...p, title: meta.title! })); }
      if (meta.description && !local.description) { handleChange('description', meta.description); setLocal(p => ({ ...p, description: meta.description! })); }
      if (meta.tags?.length && local.tags.length === 0) { handleChange('tags', meta.tags); setLocal(p => ({ ...p, tags: meta.tags! })); }
      if (meta.category && !local.category) { handleChange('category', meta.category); setLocal(p => ({ ...p, category: meta.category! })); }
    } catch (e: any) { setAiError(e.message || 'Unknown error'); }
    finally { setAiLoading(false); }
  }, [slug, allTags, allCategories, local.title, local.description, local.tags, local.category, handleChange]);

  // AI hero image — open ImageGenPanel
  const [showImageGen, setShowImageGen] = useState(false);
  const [imageGenClosing, setImageGenClosing] = useState(false);
  const closeImageGen = useCallback(() => {
    setImageGenClosing(true);
    setTimeout(() => { setShowImageGen(false); setImageGenClosing(false); }, 200);
  }, []);
  const handleImageGenDone = useCallback((result: { path: string; filename: string }) => {
    handleChange('heroImage', result.path);
    setLocal(p => ({ ...p, heroImage: result.path }));
    closeImageGen();
  }, [handleChange, closeImageGen]);

  return (
    <>
    <div style={{
      padding: `0.5rem 0.75rem 1.5rem`,
      fontFamily: T.fontSans,
    }}>
    <div className="neu-card" style={{
      padding: `${T.spacingXl} ${T.spacing2xl}`,
      background: 'color-mix(in srgb, var(--neu-bg) 76%, transparent)',
      display: 'grid',
      gridTemplateColumns: '1fr 1fr',
      gap: T.spacingLg,
      borderRadius: T.radiusLg,
      boxShadow: T.shadowRaised,
    }}>
      {/* AI suggest button */}
      <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end' }}>
        <button
          className="editor-btn"
          onClick={handleAiSuggest}
          disabled={aiLoading || !slug}
          style={{
            padding: `${T.spacingSm} ${T.spacingLg}`,
            background: T.colorBg,
            border: 'none',
            borderRadius: T.radiusPill,
            fontSize: T.fontSizeSm,
            fontFamily: T.fontSans,
            color: T.colorTextSecondary,
            cursor: aiLoading ? 'wait' : 'pointer',
            boxShadow: T.shadowBtn,
            transition: `all ${T.transitionFast}`,
          }}
        >
          {aiLoading ? '✨ Generating…' : '✨ AI Fill Empty Fields'}
        </button>
        {aiError && (
          <span style={{ fontSize: T.fontSizeSm, color: T.colorError, marginLeft: T.spacingSm }}>
            {aiError}
          </span>
        )}
      </div>

      {/* Title — full width */}
      <div style={{ gridColumn: '1 / -1' }}>
        <label style={labelStyle}>Title</label>
        <input
          type="text"
          className="rounded-[1rem]"
          value={local.title}
          onChange={(e) => handleChange('title', e.target.value)}
          placeholder="Post title"
          style={inputBaseStyle}
        />
      </div>

      {/* Description — full width */}
      <div style={{ gridColumn: '1 / -1' }}>
        <label style={labelStyle}>Description</label>
        <textarea
          className="rounded-[1rem]"
          value={local.description}
          onChange={(e) => handleChange('description', e.target.value)}
          placeholder="Post description"
          rows={3}
          style={{ ...inputBaseStyle, resize: 'vertical' }}
        />
      </div>

      {/* pubDate */}
      <div>
        <label style={labelStyle}>Publish Date</label>
        <DateTimePicker
          value={local.pubDate}
          onChange={(v) => handleChange('pubDate', v)}
          placeholder="YYYY/MM/DD HH:mm"
        />
      </div>

      {/* updatedDate — optional with clear button */}
      <div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <label style={{ ...labelStyle, marginBottom: 0 }}>Updated Date</label>
          {local.updatedDate && (
            <button
              onClick={() => handleChange('updatedDate', undefined)}
              aria-label="Clear updated date"
              style={clearBtnStyle}
            >×</button>
          )}
        </div>
        <div style={{ marginTop: T.spacingXs }}>
          <DateTimePicker
            value={local.updatedDate ?? ''}
            onChange={(v) => handleChange('updatedDate', v || undefined)}
            placeholder="YYYY/MM/DD HH:mm"
          />
        </div>
      </div>

      {/* heroImage — visual picker */}
      <div style={{ position: 'relative' }} ref={pickerRef}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <label style={{ ...labelStyle, marginBottom: 0 }}>Hero Image</label>
          <div style={{ display: 'flex', gap: T.spacingXs, alignItems: 'center' }}>
            <button
              className="editor-btn"
              onClick={() => setShowImageGen(true)}
              disabled={!slug || !local.title}
              style={{
                padding: `2px ${T.spacingMd}`,
                background: T.colorBg,
                border: 'none',
                borderRadius: T.radiusPill,
                fontSize: T.fontSizeXs,
                fontFamily: T.fontSans,
                color: T.colorTextSecondary,
                cursor: 'pointer',
                boxShadow: T.shadowBtn,
              }}
            >
              🎨 AI
            </button>
            {local.heroImage && (
            <button
              onClick={() => { handleChange('heroImage', undefined); closePicker(); }}
              aria-label="Clear hero image"
              style={clearBtnStyle}
            >×</button>
          )}
          </div>
        </div>
        <div style={{ marginTop: T.spacingXs }}>
          <button
            type="button"
            className="rounded-[1rem]"
            onClick={() => setShowImagePicker((v) => !v)}
            style={{
              ...inputBaseStyle,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: T.spacingSm,
              textAlign: 'left',
              color: local.heroImage ? T.colorText : T.colorTextMuted,
            }}
          >
            {local.heroImage ? (
              <>
                <img
                  src={resolveHeroImageUrl(local.heroImage, slug)}
                  alt=""
                  className="rounded-[0.45rem]"
                  style={{ width: '24px', height: '24px', objectFit: 'cover', borderRadius: '0.45rem', flexShrink: 0 }}
                />
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {local.heroImage.replace('./assets/', '')}
                </span>
              </>
            ) : (
              <span>Select image…</span>
            )}
          </button>

          {/* Image picker dropdown — Apple Liquid Glass G2 panel */}
          {(showImagePicker || pickerClosing) && (
            <div className="rounded-[1.75rem]" style={{
              position: 'absolute',
              top: '100%',
              left: 0,
              right: 0,
              zIndex: 100,
              marginTop: T.spacingSm,
              background: T.lgSurfaceStrong,
              backdropFilter: 'blur(22px) saturate(190%)',
              WebkitBackdropFilter: 'blur(22px) saturate(190%)',
              border: 'none',
              borderRadius: T.radiusLg,
              boxShadow: T.lgModalShadow,
              maxHeight: '280px',
              overflow: 'auto',
              padding: T.spacingMd,
              animation: pickerClosing
                ? 'heroPickerOut 0.2s ease both'
                : 'heroPickerIn 0.25s cubic-bezier(0.22, 1, 0.36, 1) both',
            }}>
              <style>{`
                @keyframes heroPickerOut {
                  from { opacity: 1; transform: scale(1) translateY(0); }
                  to { opacity: 0; transform: scale(0.92) translateY(-4px); }
                }
                @keyframes heroPickerIn {
                  from { opacity: 0; transform: scale(0.92) translateY(-4px); }
                  to { opacity: 1; transform: scale(1) translateY(0); }
                }
                @keyframes heroThumbIn {
                  from { opacity: 0; transform: scale(0.85); }
                  to { opacity: 1; transform: scale(1); }
                }
                .hero-thumb {
                  transition: all 150ms ease;
                }
                .hero-thumb:hover {
                  transform: translateY(-2px);
                  box-shadow: ${T.shadowBtnHover};
                }
                .hero-thumb:active {
                  transform: translateY(0);
                  box-shadow: ${T.shadowInset};
                }
              `}</style>
              {postImages.length === 0 && assets.length === 0 ? (
                <div style={{
                  padding: T.spacingLg, color: T.colorTextMuted,
                  fontSize: T.fontSizeSm, textAlign: 'center',
                  borderRadius: T.radiusSm,
                  boxShadow: T.shadowInset,
                }}>
                  No images found
                </div>
              ) : (
                <>
                  {/* Post co-located images */}
                  {postImages.length > 0 && (
                    <>
                      <div style={{
                        fontSize: T.fontSizeXs, color: T.colorTextMuted,
                        padding: `${T.spacingXs} ${T.spacingSm}`,
                        fontWeight: 600, letterSpacing: '0.02em',
                      }}>
                        📁 Post Images
                      </div>
                      <div className="rounded-[1.25rem]" style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fill, minmax(64px, 1fr))',
                        gap: T.spacingSm,
                        padding: T.spacingSm,
                        marginBottom: assets.length > 0 ? T.spacingSm : 0,
                        borderRadius: '1.25rem',
                        background: T.lgTrackBg,
                        boxShadow: T.shadowInset,
                      }}>
                        {postImages.map((a, idx) => {
                          const ref = `./${a.name}`;
                          const isSelected = local.heroImage === ref;
                          return (
                            <button
                              className={`rounded-[0.85rem]${isSelected ? '' : ' hero-thumb'}`}
                              key={`post-${a.name}`}
                              type="button"
                              onClick={() => {
                                handleChange('heroImage', ref);
                                closePicker();
                              }}
                              title={a.name}
                              style={{
                                padding: '3px',
                                border: 'none',
                                borderRadius: '0.85rem',
                                background: isSelected ? T.lgPillBg : T.lgInputBg,
                                cursor: 'pointer',
                                overflow: 'hidden',
                                aspectRatio: '1',
                                boxShadow: isSelected ? `${T.lgPillShadow}, 0 0 0 1.5px var(--skill-highlight)` : T.shadowBtn,
                                animation: `heroThumbIn 0.2s ease both`,
                                animationDelay: `${Math.min(idx * 30, 300)}ms`,
                              }}
                            >
                              <img
                                src={`/api/editor/posts/${slug}/images/${encodeURIComponent(a.name)}`}
                                alt={a.name}
                                loading="lazy"
                                className="rounded-[0.65rem]"
                                style={{
                                  width: '100%', height: '100%',
                                  objectFit: 'cover',
                                  borderRadius: '0.65rem',
                                  display: 'block',
                                }}
                              />
                            </button>
                          );
                        })}
                      </div>
                    </>
                  )}
                  {/* Global assets */}
                  {assets.length > 0 && (
                    <>
                      <div style={{
                        fontSize: T.fontSizeXs, color: T.colorTextMuted,
                        padding: `${T.spacingXs} ${T.spacingSm}`,
                        fontWeight: 600, letterSpacing: '0.02em',
                      }}>
                        🌐 Global Assets
                      </div>
                      <div className="rounded-[1.25rem]" style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fill, minmax(64px, 1fr))',
                        gap: T.spacingSm,
                        padding: T.spacingSm,
                        borderRadius: '1.25rem',
                        background: T.lgTrackBg,
                        boxShadow: T.shadowInset,
                      }}>
                        {assets.map((a, idx) => {
                          const ref = `./assets/${a.name}`;
                          const isSelected = local.heroImage === ref;
                          const delay = postImages.length * 30 + idx * 30;
                          return (
                            <button
                              className={`rounded-[0.85rem]${isSelected ? '' : ' hero-thumb'}`}
                              key={`global-${a.name}`}
                              type="button"
                              onClick={() => {
                                handleChange('heroImage', ref);
                                closePicker();
                              }}
                              title={a.name}
                              style={{
                                padding: '3px',
                                border: 'none',
                                borderRadius: '0.85rem',
                                background: isSelected ? T.lgPillBg : T.lgInputBg,
                                cursor: 'pointer',
                                overflow: 'hidden',
                                aspectRatio: '1',
                                boxShadow: isSelected ? `${T.lgPillShadow}, 0 0 0 1.5px var(--skill-highlight)` : T.shadowBtn,
                                animation: `heroThumbIn 0.2s ease both`,
                                animationDelay: `${Math.min(delay, 600)}ms`,
                              }}
                            >
                              <img
                                src={`/api/editor/assets/${encodeURIComponent(a.name)}`}
                                alt={a.name}
                                loading="lazy"
                                className="rounded-[0.65rem]"
                                style={{
                                  width: '100%', height: '100%',
                                  objectFit: 'cover',
                                  borderRadius: '0.65rem',
                                  display: 'block',
                                }}
                              />
                            </button>
                          );
                        })}
                      </div>
                    </>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* category — dropdown with add/remove */}
      <CategoryPicker
        value={local.category}
        categories={allCategories}
        onChange={(v) => handleChange('category', v)}
        onCategoriesChange={onCategoriesChange ?? (() => {})}
      />

      {/* Tags — full width */}
      <div style={{ gridColumn: '1 / -1' }}>
        <label style={labelStyle}>Tags</label>
        <div style={{ display: 'flex', gap: T.spacingSm, alignItems: 'center' }}>
          <TagInput
            tags={local.tags}
            allTags={allTags}
            onChange={handleTagsChange}
          />
        </div>
      </div>

      {/* series — optional with clear button */}
      <div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <label style={{ ...labelStyle, marginBottom: 0 }}>Series (slug)</label>
          {local.series && (
            <button
              onClick={() => handleChange('series', undefined)}
              aria-label="Clear series"
              style={clearBtnStyle}
            >×</button>
          )}
        </div>
        <div style={{ marginTop: T.spacingXs }}>
          <input
            type="text"
            className="rounded-[1rem]"
            value={local.series ?? ''}
            onChange={(e) => handleChange('series', e.target.value || undefined)}
            placeholder="e.g. rust-notes"
            style={inputBaseStyle}
          />
        </div>
      </div>

      {/* seriesOrder — optional numeric */}
      <div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <label style={{ ...labelStyle, marginBottom: 0 }}>Series Order</label>
          {local.seriesOrder !== undefined && (
            <button
              onClick={() => handleChange('seriesOrder', undefined)}
              aria-label="Clear series order"
              style={clearBtnStyle}
            >×</button>
          )}
        </div>
        <div style={{ marginTop: T.spacingXs }}>
          <input
            type="number"
            className="rounded-[1rem]"
            min={0}
            value={local.seriesOrder ?? ''}
            onChange={(e) => handleChange('seriesOrder', e.target.value === '' ? undefined : Number(e.target.value))}
            placeholder="0, 1, 2…"
            style={inputBaseStyle}
          />
        </div>
      </div>

      {/* seriesTitle — optional, full width */}
      <div style={{ gridColumn: '1 / -1' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <label style={{ ...labelStyle, marginBottom: 0 }}>Series Title</label>
          {local.seriesTitle && (
            <button
              onClick={() => handleChange('seriesTitle', undefined)}
              aria-label="Clear series title"
              style={clearBtnStyle}
            >×</button>
          )}
        </div>
        <div style={{ marginTop: T.spacingXs }}>
          <input
            type="text"
            className="rounded-[1rem]"
            value={local.seriesTitle ?? ''}
            onChange={(e) => handleChange('seriesTitle', e.target.value || undefined)}
            placeholder="Display name (optional)"
            style={inputBaseStyle}
          />
        </div>
      </div>
    </div>
    </div>

    {/* ImageGen Panel — portaled Apple Liquid Glass G2 modal */}
    {(showImageGen || imageGenClosing) && slug && createPortal(
      <div
        className={`editor-overlay${imageGenClosing ? ' closing' : ''}`}
        onClick={(e) => { if (e.target === e.currentTarget) closeImageGen(); }}
        style={{
          position: 'fixed', inset: 0, zIndex: 2000,
          background: T.overlayBg,
          backdropFilter: T.backdropBlur,
          WebkitBackdropFilter: T.backdropBlur,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}
      >
        <div
          className={`editor-panel rounded-[2.25rem]${imageGenClosing ? ' closing' : ''}`}
          style={{
            background: T.lgSurfaceStrong,
            backdropFilter: T.lgModalBlur,
            WebkitBackdropFilter: T.lgModalBlur,
            borderRadius: '2.25rem',
            boxShadow: T.lgModalShadow,
            width: '480px', maxWidth: '95vw', maxHeight: '90vh',
            overflowY: 'auto',
          }}
        >
          <ImageGenPanel
            mode="hero"
            slug={slug}
            content=""
            title={local.title}
            description={local.description}
            category={local.category}
            onDone={handleImageGenDone}
            onClose={closeImageGen}
          />
        </div>
      </div>
    , document.body)}
    </>
  );
};

export default FrontmatterPanel;
