import { useState, useEffect, useRef, useCallback, useMemo, type FC } from 'react';

const GISCUS_ORIGIN = 'https://giscus.app';
const SESSION_KEY = 'giscus-session';
const GH_API = 'https://api.github.com';

interface GiscusClientProps {
  repo: string;
  repoId: string;
  category: string;
  categoryId: string;
  mapping: 'url' | 'pathname' | 'title' | 'og:title' | 'specific' | 'number';
  theme: string;
  lang?: string;
  term?: string;
  reactionsEnabled?: boolean;
  emitMetadata?: boolean;
  inputPosition?: 'top' | 'bottom';
  loading?: 'lazy' | 'eager';
}

interface DiscussionMeta {
  totalCommentCount: number;
  totalReplyCount: number;
  reactionCount: number;
}

interface Reactor {
  login: string;
  avatarUrl: string;
}

/** Detect current dark mode state from html.dark class */
function isDarkMode(): boolean {
  return typeof document !== 'undefined' && document.documentElement.classList.contains('dark');
}

/** Build the Giscus theme CSS URL for the given mode */
function getGiscusThemeUrl(baseThemeUrl: string, dark: boolean): string {
  if (dark) {
    return baseThemeUrl.replace(/giscus-neumorphism\.css$/, 'giscus-neumorphism-dark.css');
  }
  return baseThemeUrl;
}

/** Dark/light neumorphism color tokens — now read from CSS custom properties */
const cssVar = (name: string) => `var(${name})`;

const GiscusClient: FC<GiscusClientProps> = ({
  repo, repoId, category, categoryId, mapping, theme,
  lang = 'zh-CN', term = '', reactionsEnabled = true,
  emitMetadata = true, inputPosition = 'bottom', loading = 'lazy',
}) => {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [mounted, setMounted] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [meta, setMeta] = useState<DiscussionMeta | null>(null);
  const [session, setSession] = useState('');
  const [reactors, setReactors] = useState<Reactor[]>([]);
  const [pressed, setPressed] = useState(false);
  const [glowing, setGlowing] = useState(false);
  const [dark, setDark] = useState(false);

  // SSR guard + initial dark mode detection
  useEffect(() => {
    setMounted(true);
    setDark(isDarkMode());
  }, []);

  // Restore session from URL param or localStorage
  useEffect(() => {
    if (!mounted) return;
    const url = new URL(location.href);
    const paramSession = url.searchParams.get('giscus');
    if (paramSession) {
      setSession(paramSession);
      localStorage.setItem(SESSION_KEY, JSON.stringify(paramSession));
      url.searchParams.delete('giscus');
      history.replaceState(undefined, document.title, url.toString());
      return;
    }
    try {
      const saved = localStorage.getItem(SESSION_KEY);
      if (saved) setSession(JSON.parse(saved) || '');
    } catch { localStorage.removeItem(SESSION_KEY); }
  }, [mounted]);

  // Listen for theme-change events and sync Giscus iframe theme
  useEffect(() => {
    if (!mounted) return;
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<{ theme: 'dark' | 'light' }>).detail;
      const newDark = detail?.theme === 'dark';
      setDark(newDark);
      const url = getGiscusThemeUrl(theme, newDark);
      iframeRef.current?.contentWindow?.postMessage(
        { giscus: { setConfig: { theme: url } } },
        GISCUS_ORIGIN,
      );
    };
    window.addEventListener('theme-change', handler);
    return () => window.removeEventListener('theme-change', handler);
  }, [mounted, theme]);

  // Fetch reactor avatars from GitHub Discussions search API
  useEffect(() => {
    if (!mounted) return;
    const searchTerm = location.pathname.length < 2
      ? 'index'
      : location.pathname.slice(1).replace(/\.\w+$/, '');

    fetch(`${GH_API}/search/discussions?q=${encodeURIComponent(searchTerm)}+repo:${repo}`, {
      headers: { Accept: 'application/vnd.github.v3+json' },
    })
      .then(r => r.ok ? r.json() : null)
      .then(data => {
        if (!data?.items?.length) return;
        const disc = data.items[0];
        // Fetch reactions for this discussion
        return fetch(`${GH_API}/repos/${repo}/discussions/${disc.number}/reactions`, {
          headers: { Accept: 'application/vnd.github.squirrel-girl-preview+json' },
        });
      })
      .then(r => r?.ok ? r.json() : null)
      .then(reactions => {
        if (!Array.isArray(reactions)) return;
        const seen = new Set<string>();
        const users: Reactor[] = [];
        for (const r of reactions) {
          if (r.user && !seen.has(r.user.login)) {
            seen.add(r.user.login);
            users.push({ login: r.user.login, avatarUrl: r.user.avatar_url });
          }
        }
        setReactors(users);
      })
      .catch(() => {});
  }, [mounted, repo]);

  // Resolve theme URL based on current dark/light state
  const resolvedTheme = useMemo(
    () => getGiscusThemeUrl(theme, dark),
    [theme, dark],
  );

  // Build iframe src
  const buildSrc = useCallback(() => {
    if (typeof window === 'undefined') return '';
    const params: Record<string, string> = {
      origin: location.href,
      theme: resolvedTheme,
      reactionsEnabled: reactionsEnabled ? '1' : '0',
      emitMetadata: emitMetadata ? '1' : '0',
      inputPosition,
      repo,
      repoId,
      category,
      categoryId,
      lang,
      description: document.querySelector<HTMLMetaElement>(
        "meta[property='og:description'],meta[name='description']"
      )?.content || '',
    };

    if (session) params.session = session;

    switch (mapping) {
      case 'url': params.term = location.href; break;
      case 'title': params.term = document.title; break;
      case 'og:title':
        params.term = document.querySelector<HTMLMetaElement>(
          "meta[property='og:title']"
        )?.content || ''; break;
      case 'specific': params.term = term; break;
      case 'number': params.number = term; break;
      case 'pathname':
      default:
        params.term = location.pathname.length < 2
          ? 'index'
          : location.pathname.slice(1).replace(/\.\w+$/, '');
    }

    return `${GISCUS_ORIGIN}/widget?${new URLSearchParams(params)}`;
  }, [session, resolvedTheme, reactionsEnabled, emitMetadata, inputPosition,
      repo, repoId, category, categoryId, lang, mapping, term]);

  // Listen for giscus postMessage events
  useEffect(() => {
    const handler = (e: MessageEvent) => {
      if (e.origin !== GISCUS_ORIGIN) return;
      const data = e.data;
      if (typeof data !== 'object' || !data?.giscus) return;

      if (data.giscus.resizeHeight && iframeRef.current) {
        iframeRef.current.style.height = `${data.giscus.resizeHeight}px`;
      }

      if (data.giscus.signOut) {
        localStorage.removeItem(SESSION_KEY);
        setSession('');
        return;
      }

      if (data.giscus.error) {
        const msg: string = data.giscus.error;
        if (msg.includes('Bad credentials') || msg.includes('Invalid state value')) {
          localStorage.removeItem(SESSION_KEY);
          setSession('');
        }
        return;
      }

      if (data.giscus.discussion) {
        const d = data.giscus.discussion;
        setMeta({
          totalCommentCount: d.totalCommentCount ?? 0,
          totalReplyCount: d.totalReplyCount ?? 0,
          reactionCount: d.reactionCount ?? 0,
        });
      }
    };

    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, []);

  // Click handler — flash glow overlay on iframe container
  const handleReactionClick = useCallback(() => {
    setPressed(true);
    setTimeout(() => setPressed(false), 300);

    setGlowing(true);
    setTimeout(() => setGlowing(false), 1800);
  }, []);

  // CSS variable token references
  const bg = cssVar('--neu-bg');
  const sd = cssVar('--neu-shadow-dark');
  const sl = cssVar('--neu-shadow-light');
  const fgDefault = cssVar('--text-heading');
  const fgMuted = cssVar('--text-secondary');
  const fgSubtle = cssVar('--text-muted');
  const glowRgba = cssVar('--giscus-glow');
  const glowBorderRgba = cssVar('--giscus-glow-border');
  const spotRgba = cssVar('--giscus-spot');

  if (!mounted) return null;

  return (
    <div style={{
      marginTop: '3rem',
      fontFamily: '"ArkPixel", sans-serif',
    }}>
      {/* Keyframe for glow overlay pulse */}
      <style>{`
        @keyframes neu-container-glow {
          0%, 100% { box-shadow: inset 0 0 0 0 transparent; }
          50% { box-shadow: inset 0 0 40px 8px ${glowRgba}; }
        }
        @keyframes neu-spot-pulse {
          0%, 100% { opacity: 0; }
          40%, 60% { opacity: 1; }
        }
      `}</style>
      {/* Centered reaction hero — always visible */}
      <div style={{
        display: 'flex', flexDirection: 'column', alignItems: 'center',
        marginBottom: '1.5rem', gap: '0.4rem',
      }}>
        <button
          type="button"
          className="rounded-full"
          onClick={handleReactionClick}
          aria-label="Scroll to reactions"
          style={{
            background: bg, borderRadius: '50%', padding: '8px',
            boxShadow: pressed
              ? `inset 4px 4px 8px ${sd}, inset -4px -4px 8px ${sl}`
              : `6px 6px 12px ${sd}, -6px -6px 12px ${sl}`,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            transition: 'box-shadow 0.2s ease, transform 0.2s ease',
            transform: pressed ? 'scale(0.92)' : 'scale(1)',
            border: 'none', cursor: 'pointer',
          }}
        >
          <img
            src="/social/reaction-heart.jpg"
            alt="reaction"
            className="rounded-full"
            style={{ width: '64px', height: '64px', borderRadius: '50%', display: 'block', objectFit: 'cover' }}
          />
        </button>
        <span style={{ fontSize: '1.3rem', fontWeight: 700, color: fgDefault }}>
          {meta?.reactionCount ?? 0}
        </span>

        {/* Reactor avatars */}
        {reactors.length > 0 && (
          <div style={{
            display: 'flex', gap: '0', marginTop: '0.25rem',
          }}>
            {reactors.slice(0, 8).map((r, i) => (
              <a
                key={r.login}
                href={`https://github.com/${r.login}`}
                target="_blank"
                rel="noopener noreferrer"
                title={r.login}
                style={{
                  marginLeft: i === 0 ? 0 : '-6px',
                  zIndex: reactors.length - i,
                }}
              >
                <img
                  src={`${r.avatarUrl}&s=40`}
                  alt={r.login}
                  className="rounded-full"
                  style={{
                    width: '28px', height: '28px', borderRadius: '50%',
                    objectFit: 'cover',
                    border: `2px solid ${bg}`,
                    boxShadow: `2px 2px 4px ${sd}, -2px -2px 4px ${sl}`,
                  }}
                />
              </a>
            ))}
            {reactors.length > 8 && (
              <span className="rounded-full" style={{
                marginLeft: '-6px', width: '28px', height: '28px',
                borderRadius: '50%', background: bg,
                border: `2px solid ${bg}`,
                boxShadow: `2px 2px 4px ${sd}, -2px -2px 4px ${sl}`,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: '0.6rem', color: fgMuted, fontWeight: 600,
              }}>
                +{reactors.length - 8}
              </span>
            )}
          </div>
        )}

        <span style={{ fontSize: '0.8rem', color: fgSubtle }}>
          真诚点赞，手留余香
        </span>
      </div>

      {/* Comment section title */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        marginBottom: '1rem',
      }}>
        <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700, color: fgDefault }}>
          💬 评论
        </h3>
        <div className="rounded-full" style={{
          background: bg, borderRadius: '9999px', padding: '6px 14px',
          boxShadow: `3px 3px 6px ${sd}, -3px -3px 6px ${sl}, inset 1px 1px 0 var(--neu-rim-top)`,
          fontSize: '0.8rem', color: fgMuted, fontVariantNumeric: 'tabular-nums',
        }}>
          🗨 {meta ? meta.totalCommentCount + meta.totalReplyCount : 0}
        </div>
      </div>

      {/* Raised card container — concentric Apple G2 (2.25rem outer = 1.5rem inner + 0.75rem padding) */}
      <div className="rounded-[2.25rem]" style={{
        background: bg,
        borderRadius: '2.25rem',
        boxShadow: glowing
          ? `0 0 0 5px ${glowBorderRgba}, 9px 9px 16px ${sd}, -9px -9px 16px ${sl}, inset 1px 1px 0 var(--neu-rim-top), inset -1px -1px 0 var(--neu-rim-bottom)`
          : `9px 9px 16px ${sd}, -9px -9px 16px ${sl}, inset 1px 1px 0 var(--neu-rim-top), inset -1px -1px 0 var(--neu-rim-bottom)`,
        padding: '0.75rem',
        transition: 'box-shadow 0.4s ease',
        overflow: 'hidden',
        minHeight: loaded ? undefined : '200px',
        position: 'relative',
      }}>
        {/* Glow overlay — visible when hero is clicked */}
        {glowing && (
          <div className="rounded-[2.25rem]" style={{
            position: 'absolute', inset: 0, zIndex: 1,
            borderRadius: '2.25rem',
            pointerEvents: 'none',
            animation: 'neu-container-glow 0.6s ease 3',
            background: 'transparent',
          }} />
        )}
        {/* Spotlight on reaction area — top of iframe */}
        {glowing && (
          <div className="rounded-[2.25rem]" style={{
            position: 'absolute', top: 0, left: 0, right: 0,
            height: '140px', zIndex: 2,
            borderRadius: '2.25rem',
            pointerEvents: 'none',
            background: `radial-gradient(ellipse 100% 160% at 50% 0%, ${spotRgba} 0%, transparent 55%)`,
            animation: 'neu-spot-pulse 0.6s ease 3',
          }} />
        )}
        {!loaded && (
          <div style={{
            position: 'absolute', inset: 0,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: fgSubtle, fontSize: '0.85rem',
          }}>
            Loading comments...
          </div>
        )}
        <iframe
          ref={iframeRef}
          className="giscus-frame rounded-[1.5rem]"
          title="Comments"
          src={buildSrc()}
          loading={loading}
          onLoad={() => setLoaded(true)}
          style={{
            width: '100%', border: 'none',
            height: '150px', colorScheme: dark ? 'dark' : 'light',
            borderRadius: '1.5rem',
            opacity: loaded ? 1 : 0,
            transition: 'opacity 0.3s ease, height 0.2s ease',
          }}
        />
      </div>
    </div>
  );
};

export default GiscusClient;
