/**
 * Search dialog component for blog full-text search & Spotlight quick commands.
 * Renders a Liquid Glass modal overlay with search input, sliding glass selection lens,
 * Spotlight quick actions (random post, theme iris toggle, micro-acoustics toggle, routes),
 * keyboard navigation, and Apple G2 concentric geometry.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { SearchResult } from '~/lib/search/engine';
import { highlightMatches } from '~/lib/search/highlight';
import { isMicroAcousticsEnabled, playMicroSfx, toggleMicroAcoustics } from '~/lib/micro-acoustics';

export interface SearchDialogProps {
  open: boolean;
  onClose: () => void;
}

interface QuickCommand {
  id: string;
  icon: string;
  label: string;
  desc: string;
  keywords: string;
  kbd?: string;
  run: () => void;
}

interface RawSearchEntry {
  slug?: string;
  type?: string;
}

const MAX_QUERY_LENGTH = 100;

// Singleton cache for search engine instance + raw entries (for "I'm Feeling Lucky")
type CachedEngine = { search: (query: string) => SearchResult[]; postSlugs: string[] };
let cachedEngine: CachedEngine | null = null;
let loadPromise: Promise<CachedEngine> | null = null;

/** Lazy-load search index and initialize MiniSearch engine (singleton) */
function loadSearchEngine(): Promise<CachedEngine> {
  if (cachedEngine) return Promise.resolve(cachedEngine);
  if (loadPromise) return loadPromise;

  loadPromise = (async () => {
    const [indexRes, engineMod] = await Promise.all([
      fetch('/search-index.json'),
      import('~/lib/search/engine'),
    ]);
    if (!indexRes.ok) throw new Error('Failed to load search index');
    const entries = (await indexRes.json()) as RawSearchEntry[];
    const engine = engineMod.createSearchEngine(entries as any);
    const postSlugs = entries
      .filter((e) => (!e.type || e.type === 'post') && typeof e.slug === 'string' && e.slug.length > 0)
      .map((e) => e.slug as string);
    cachedEngine = {
      search: (query: string) => engineMod.search(engine, query),
      postSlugs,
    };
    return cachedEngine;
  })();

  loadPromise.catch(() => {
    loadPromise = null;
  });

  return loadPromise;
}

export default function SearchDialog({ open, onClose }: SearchDialogProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [acousticsOn, setAcousticsOn] = useState(false);
  const [lensStyle, setLensStyle] = useState<{ top: number; height: number; visible: boolean }>({
    top: 0,
    height: 0,
    visible: false,
  });

  const inputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [closing, setClosing] = useState(false);

  // Animated close handler
  const handleClose = useCallback(() => {
    setClosing(true);
    setTimeout(() => {
      setClosing(false);
      setQuery('');
      setResults([]);
      setActiveIndex(0);
      setLensStyle({ top: 0, height: 0, visible: false });
      onClose();
    }, 200);
  }, [onClose]);

  // Sync micro-acoustics toggle state when dialog opens
  useEffect(() => {
    if (!open) return;
    setAcousticsOn(isMicroAcousticsEnabled());
    const onChange = () => setAcousticsOn(isMicroAcousticsEnabled());
    window.addEventListener('micro-acoustics-change', onChange);
    return () => window.removeEventListener('micro-acoustics-change', onChange);
  }, [open]);

  // Load engine on first open
  useEffect(() => {
    if (!open) return;
    if (cachedEngine) return;
    setLoading(true);
    loadSearchEngine()
      .then(() => setLoading(false))
      .catch(() => {
        setError(true);
        setLoading(false);
      });
  }, [open]);

  // Auto-focus input on open
  useEffect(() => {
    if (open && !closing) {
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open, closing]);

  const trimmed = query.trim();
  const isCommandMode = trimmed === '' || trimmed.startsWith('>');
  const cmdNeedle = trimmed.startsWith('>') ? trimmed.slice(1).trim().toLowerCase() : '';

  const quickCommands = useMemo<QuickCommand[]>(() => {
    const all: QuickCommand[] = [
      {
        id: 'cmd-random-post',
        icon: '🎲',
        label: '手气不错 · 随机逛一篇文章',
        desc: '从已发布博文中随机挑一篇打开',
        keywords: 'random lucky suiji 随机 逛 文章',
        kbd: 'R',
        run: async () => {
          playMicroSfx('glass');
          try {
            const eng = await loadSearchEngine();
            if (eng.postSlugs.length > 0) {
              const pick = eng.postSlugs[Math.floor(Math.random() * eng.postSlugs.length)];
              handleClose();
              window.location.assign(`/blog/${pick}`);
              return;
            }
          } catch { /* fallback below */ }
          handleClose();
          window.location.assign('/blog');
        },
      },
      {
        id: 'cmd-theme',
        icon: '🌓',
        label: '切换暗色 / 亮色光幕',
        desc: '触发全屏圆形光幕过渡切换外观主题',
        keywords: 'theme dark light 主题 暗色 亮色 换肤',
        kbd: 'T',
        run: () => {
          const rect = dialogRef.current?.getBoundingClientRect();
          handleClose();
          setTimeout(() => {
            if (typeof (window as any).__toggleTheme === 'function') {
              (window as any).__toggleTheme(
                rect ? { x: rect.left + rect.width / 2, y: rect.top + 48 } : undefined,
              );
            }
          }, 120);
        },
      },
      {
        id: 'cmd-acoustics',
        icon: acousticsOn ? '🔊' : '🔇',
        label: `陶瓷微声学反馈：${acousticsOn ? '已开启' : '已静音'}`,
        desc: '纯 WebAudio 合成的玻璃轻滴与陶瓷触感声（点击切换）',
        keywords: 'sound audio sfx 声学 声音 音效 静音',
        kbd: 'S',
        run: () => {
          const next = toggleMicroAcoustics();
          setAcousticsOn(next);
        },
      },
      {
        id: 'cmd-stats',
        icon: '📊',
        label: '前往数据统计天文台',
        desc: '查看字数节律、年度曲线、标签权重与深度排行',
        keywords: 'stats analytics 统计 数据 天文台',
        run: () => {
          playMicroSfx('glass');
          handleClose();
          window.location.assign('/stats');
        },
      },
      {
        id: 'cmd-arch',
        icon: '🏗️',
        label: '查看站点架构图',
        desc: '交互式查看模块结构、页面与数据流',
        keywords: 'architecture diagram 架构图 拓扑',
        run: () => {
          playMicroSfx('glass');
          handleClose();
          window.location.assign('/architecture');
        },
      },
      {
        id: 'cmd-game',
        icon: '🎮',
        label: '启动页脚隐藏小游戏',
        desc: '打开不大点儿游戏歇会儿手',
        keywords: 'game 小游戏 摸鱼',
        run: () => {
          playMicroSfx('glass');
          handleClose();
          window.location.assign('/gamev1.8');
        },
      },
    ];

    if (!cmdNeedle) return all;
    return all.filter(
      (c) =>
        c.label.toLowerCase().includes(cmdNeedle) ||
        c.desc.toLowerCase().includes(cmdNeedle) ||
        c.keywords.toLowerCase().includes(cmdNeedle),
    );
  }, [acousticsOn, cmdNeedle, handleClose]);

  // Search on query change (skip MiniSearch in command mode)
  useEffect(() => {
    if (isCommandMode || !cachedEngine || !trimmed) {
      setResults([]);
      setActiveIndex(0);
      return;
    }
    try {
      const res = cachedEngine.search(trimmed);
      setResults(res);
      setActiveIndex(res.length > 0 ? 0 : -1);
    } catch {
      setResults([]);
      setActiveIndex(-1);
    }
  }, [trimmed, isCommandMode]);

  // Keep activeIndex in bounds when command list filters
  useEffect(() => {
    if (!isCommandMode) return;
    setActiveIndex(quickCommands.length > 0 ? 0 : -1);
  }, [isCommandMode, quickCommands.length]);

  // Focus trap
  useEffect(() => {
    if (!open || closing) return;
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleTab = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const focusable = dialog.querySelectorAll<HTMLElement>(
        'input, a[href], button, [tabindex]:not([tabindex="-1"])',
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleTab);
    return () => document.removeEventListener('keydown', handleTab);
  }, [open, closing]);

  const navigateToResult = useCallback(
    (result: SearchResult) => {
      playMicroSfx('glass');
      handleClose();
      if (result.type === 'thought') {
        const anchorId = `thought-${result.slug}`;
        const onThoughtsPage = window.location.pathname.replace(/\/$/, '') === '/thoughts';
        if (onThoughtsPage) {
          window.dispatchEvent(
            new CustomEvent('search:scroll-to-thought', { detail: { anchorId } }),
          );
          return;
        }
        window.location.assign(`/thoughts/#${anchorId}`);
      } else if (result.type === 'friend') {
        window.location.assign(`/friends/#friend-${result.slug}`);
      } else if (result.type === 'wish') {
        window.location.assign(`/wishes/#wish-${result.slug}`);
      } else {
        window.location.assign(`/blog/${result.slug}`);
      }
    },
    [handleClose],
  );

  const visibleCount = isCommandMode ? quickCommands.length : results.length;

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setQuery(e.target.value.slice(0, MAX_QUERY_LENGTH));
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (visibleCount > 0) {
        setActiveIndex((prev) => (prev < visibleCount - 1 ? prev + 1 : 0));
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (visibleCount > 0) {
        setActiveIndex((prev) => (prev > 0 ? prev - 1 : visibleCount - 1));
      }
    } else if (e.key === 'Enter' && activeIndex >= 0) {
      if (isCommandMode && quickCommands[activeIndex]) {
        e.preventDefault();
        quickCommands[activeIndex].run();
      } else if (!isCommandMode && results[activeIndex]) {
        e.preventDefault();
        navigateToResult(results[activeIndex]);
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      handleClose();
    }
  };

  // Sync sliding Liquid Glass lens geometry with the active option
  useEffect(() => {
    const listEl = listRef.current;
    if (!listEl || activeIndex < 0) {
      setLensStyle((prev) => (prev.visible ? { ...prev, visible: false } : prev));
      return;
    }
    const items = listEl.querySelectorAll<HTMLElement>('[role="option"]');
    const el = items[activeIndex];
    if (!el) {
      setLensStyle((prev) => (prev.visible ? { ...prev, visible: false } : prev));
      return;
    }
    el.scrollIntoView({ block: 'nearest' });
    setLensStyle({ top: el.offsetTop, height: el.offsetHeight, visible: true });
  }, [activeIndex, results, quickCommands, isCommandMode, open]);

  if (!open && !closing) return null;

  const isOpen = open && !closing;

  return (
    <>
      <style>{`
        .search-panel input {
          border: none !important;
          box-shadow: none !important;
        }
        .search-panel *:focus,
        .search-panel *:focus-visible {
          outline: none !important;
          border-color: transparent !important;
          -webkit-tap-highlight-color: transparent;
        }
        @keyframes searchOverlayIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes searchOverlayOut {
          from { opacity: 1; }
          to { opacity: 0; }
        }
        @keyframes searchPanelIn {
          from { opacity: 0; transform: scale(0.92) translateY(12px); }
          to { opacity: 1; transform: scale(1) translateY(0); }
        }
        @keyframes searchPanelOut {
          from { opacity: 1; transform: scale(1) translateY(0); }
          to { opacity: 0; transform: scale(0.92) translateY(12px); }
        }
        .search-overlay {
          backdrop-filter: blur(8px);
          -webkit-backdrop-filter: blur(8px);
          animation: ${isOpen ? 'searchOverlayIn' : 'searchOverlayOut'} 0.2s ease both;
        }
        .search-panel {
          border-radius: 2.25rem;
          corner-shape: var(--corner-shape-g2);
          background: var(--lg-surface-strong) !important;
          backdrop-filter: blur(24px) saturate(195%);
          -webkit-backdrop-filter: blur(24px) saturate(195%);
          box-shadow:
            0 24px 56px -14px var(--lg-shadow),
            inset 0 1.5px 0 var(--lg-rim-top),
            inset 0 -1px 0 var(--lg-rim-bottom),
            inset 1px 0 0 var(--lg-rim-side) !important;
          animation: ${isOpen ? 'searchPanelIn 0.28s cubic-bezier(0.22, 1, 0.36, 1)' : 'searchPanelOut 0.2s ease'} both;
        }
        html.has-lg-refraction .search-panel {
          backdrop-filter: url(#lg-panel-filter) blur(8px) saturate(195%);
        }
        .search-glass-lens {
          position: absolute;
          left: 0;
          right: 0;
          top: 0;
          border-radius: 1.25rem;
          corner-shape: var(--corner-shape-g2);
          pointer-events: none;
          z-index: 0;
          background: linear-gradient(180deg, var(--lg-pill-top), var(--lg-pill-mid) 58%, var(--lg-pill-bottom));
          backdrop-filter: blur(12px) saturate(185%);
          -webkit-backdrop-filter: blur(12px) saturate(185%);
          box-shadow:
            0 8px 18px -6px var(--lg-shadow),
            inset 0 1.25px 0.5px var(--lg-rim-top),
            inset 0 -1px 0.75px var(--lg-rim-bottom);
          transition:
            transform 240ms cubic-bezier(0.34, 1.24, 0.64, 1),
            height 200ms cubic-bezier(0.22, 1, 0.36, 1),
            opacity 160ms ease;
        }
        .search-result-item {
          position: relative;
          z-index: 1;
          background: transparent;
          border: none;
          text-align: left;
          width: 100%;
          box-sizing: border-box;
          transition: color 160ms ease;
        }
      `}</style>

      {/* Backdrop */}
      <div
        className="search-overlay fixed inset-0 z-[2000] flex items-start justify-center pt-[10vh] sm:pt-[15vh]"
        style={{ background: 'var(--overlay-bg)' }}
        onClick={(e) => {
          if (e.target === e.currentTarget) handleClose();
        }}
      >
        {/* Dialog */}
        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          className="search-panel neu-card mx-4 w-full max-w-[calc(100vw-2rem)] sm:max-w-lg flex flex-col overflow-hidden outline-none"
          onKeyDown={handleKeyDown}
        >
          {/* Search input */}
          <div className="p-4 pb-0">
            <div className="neu-inset rounded-[1.25rem] flex items-center gap-2 p-3 outline-none">
              <svg
                className="w-4 h-4 flex-shrink-0"
                style={{ color: 'var(--text-muted)' }}
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={handleInputChange}
                placeholder="搜索文章、想法… 或输入 > 执行快捷指令"
                aria-label="全站搜索"
                aria-controls="search-results"
                aria-activedescendant={
                  activeIndex >= 0 ? `search-result-${activeIndex}` : undefined
                }
                className="flex-1 min-w-0 text-sm bg-transparent outline-none"
                style={{ color: 'var(--text-primary)' }}
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="flex-shrink-0 p-1 rounded-full cursor-pointer hover:bg-[var(--hover-bg)] transition-colors"
                  style={{ color: 'var(--text-muted)' }}
                  aria-label="清除搜索"
                >
                  <svg
                    className="w-3.5 h-3.5"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                  </svg>
                </button>
              )}
            </div>
          </div>

          {/* Results or Spotlight Quick Commands area */}
          <div className="p-4 overflow-y-auto max-h-[52vh]">
            {!isCommandMode && loading && (
              <p className="text-center text-sm py-6" style={{ color: 'var(--text-muted)' }}>
                加载搜索索引...
              </p>
            )}

            {!isCommandMode && error && (
              <p className="text-center text-sm py-6" style={{ color: 'var(--text-muted)' }}>
                搜索暂不可用
              </p>
            )}

            {!isCommandMode && !loading && !error && trimmed && results.length === 0 && (
              <p className="text-center text-sm py-6" style={{ color: 'var(--text-muted)' }}>
                未找到相关内容
              </p>
            )}

            {isCommandMode && quickCommands.length === 0 && (
              <p className="text-center text-sm py-6" style={{ color: 'var(--text-muted)' }}>
                没有匹配的快捷指令
              </p>
            )}

            {((isCommandMode && quickCommands.length > 0) || (!isCommandMode && results.length > 0)) && (
              <>
                {isCommandMode && (
                  <div
                    className="px-2 pb-2 text-[0.7rem] font-semibold tracking-wider uppercase"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    快捷指令
                  </div>
                )}
                <div
                  ref={listRef}
                  id="search-results"
                  role="listbox"
                  className="relative flex flex-col gap-1"
                >
                  <div
                    className="search-glass-lens"
                    aria-hidden="true"
                    style={{
                      transform: `translate3d(0, ${lensStyle.top}px, 0)`,
                      height: `${lensStyle.height}px`,
                      opacity: lensStyle.visible ? 1 : 0,
                    }}
                  />
                  {isCommandMode
                    ? quickCommands.map((cmd, i) => (
                        <button
                          key={cmd.id}
                          type="button"
                          id={`search-result-${i}`}
                          role="option"
                          aria-selected={i === activeIndex}
                          onMouseEnter={() => setActiveIndex(i)}
                          onClick={cmd.run}
                          className={`search-result-item flex items-center justify-between gap-3 px-3 py-2.5 rounded-[1.25rem] cursor-pointer ${
                            i === activeIndex ? 'active' : ''
                          }`}
                        >
                          <div className="min-w-0">
                            <div
                              className="flex items-center gap-2 text-sm font-medium"
                              style={{ color: 'var(--text-heading)' }}
                            >
                              <span className="flex-shrink-0 text-sm">{cmd.icon}</span>
                              <span className="truncate">{cmd.label}</span>
                            </div>
                            <div
                              className="text-xs mt-0.5 truncate"
                              style={{ color: 'var(--text-muted)' }}
                            >
                              {cmd.desc}
                            </div>
                          </div>
                          {cmd.kbd && <kbd className="neu-kbd flex-shrink-0">{cmd.kbd}</kbd>}
                        </button>
                      ))
                    : results.map((result, i) => (
                        <a
                          key={result.id}
                          id={`search-result-${i}`}
                          role="option"
                          aria-selected={i === activeIndex}
                          href={
                            result.type === 'thought'
                              ? `/thoughts/#thought-${result.slug}`
                              : result.type === 'friend'
                                ? `/friends/#friend-${result.slug}`
                                : result.type === 'wish'
                                  ? `/wishes/#wish-${result.slug}`
                                  : `/blog/${result.slug}`
                          }
                          onMouseEnter={() => setActiveIndex(i)}
                          onClick={(e) => {
                            e.preventDefault();
                            navigateToResult(result);
                          }}
                          className={`search-result-item block p-3 rounded-[1.25rem] no-underline cursor-pointer ${
                            i === activeIndex ? 'active' : ''
                          }`}
                        >
                          <div
                            className="flex items-center gap-1.5 text-sm font-medium mb-0.5"
                            style={{ color: 'var(--text-heading)' }}
                          >
                            <span className="flex-shrink-0 text-xs">
                              {result.type === 'thought'
                                ? '🧠'
                                : result.type === 'friend'
                                  ? '🤝'
                                  : result.type === 'wish'
                                    ? '✨'
                                    : '✍️'}
                            </span>
                            <span className="min-w-0">
                              <HighlightedText text={result.title} query={trimmed} />
                            </span>
                          </div>
                          {result.description && result.type !== 'thought' && (
                            <div
                              className="text-xs leading-relaxed line-clamp-2"
                              style={{ color: 'var(--text-secondary)' }}
                            >
                              <HighlightedText text={result.description} query={trimmed} />
                            </div>
                          )}
                        </a>
                      ))}
                </div>
              </>
            )}
          </div>

          {/* Shortcut hints footer */}
          <div
            className="flex items-center justify-between gap-3 px-4 py-2 text-xs border-t"
            style={{
              color: 'var(--text-muted)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div className="flex items-center gap-3">
              <span>
                <kbd className="neu-kbd">↑↓</kbd> 导航
              </span>
              <span>
                <kbd className="neu-kbd">Enter</kbd> 执行
              </span>
              <span>
                <kbd className="neu-kbd">Esc</kbd> 关闭
              </span>
            </div>
            <span>
              <kbd className="neu-kbd">&gt;</kbd> 指令
            </span>
          </div>
        </div>
      </div>
    </>
  );
}

/** Render highlighted text segments using <mark> tags */
function HighlightedText({ text, query }: { text: string; query: string }) {
  const segments = highlightMatches(text, query);
  return (
    <>
      {segments.map((seg, i) =>
        seg.highlighted ? (
          <mark
            key={i}
            className="bg-transparent font-semibold"
            style={{ color: 'var(--text-link-hover)' }}
          >
            {seg.text}
          </mark>
        ) : (
          <span key={i}>{seg.text}</span>
        ),
      )}
    </>
  );
}
