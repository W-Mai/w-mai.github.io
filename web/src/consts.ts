// Place any global data in this file.
// You can import this data from anywhere in your site by using the `import` keyword.

// Site timezone offset in hours (UTC+8 for China Standard Time).
// Used to render dates consistently regardless of build environment timezone.
export const SITE_TZ_OFFSET = 8;

export const USER_NAME = 'W-Mai';
export const NICK_NAME = 'B3n1gn X';
export const AVATAR_URL = `https://avatars.githubusercontent.com/${USER_NAME}`;
export const SITE_TITLE = 'B3n1gn X';
export const SITE_TITLE_FULL = `${SITE_TITLE} — 个人博客 & 技术分享`;
export const SITE_DESCRIPTION = 'B3n1gn X (Benign X) 的个人博客 — 分享编程、图形学、嵌入式开发和开源项目的技术文章与想法';
export const SITE_URL = 'https://benign.host';
export const SITE_DOMAIN = new URL(SITE_URL).hostname;
export const SITE_LANG = 'zh-CN';
export const FAVICON_URL = `https://github.com/${USER_NAME.toLowerCase()}.png`;

// Name variants for SEO — search engines associate these with the site
export const NICK_ALIASES = ['Benign X', 'BenignX', 'Benign'];
export const SEO_KEYWORDS = [NICK_NAME, ...NICK_ALIASES, USER_NAME, SITE_DOMAIN, '个人博客', 'tech blog'];
export const COPYRIGHT = `${NICK_ALIASES[0]}. All rights reserved.`;

// Loading overlay text shown on slow network navigation
export const NAV_LOADING_TEXT = '去求吧…… 网速真慢，加载中……';

export interface PinnedProjectConfig {
    /** Repository spec: 'owner/repo' or 'repo' (defaults to USER_NAME as owner) */
    repo: string;
    /** Optional badge shown beside title on hero cards (e.g. '可在线试玩', '核心引擎') */
    badge?: string;
    /** Optional custom label for the homepage link pill (defaults to PROJECTS_CONFIG.defaultHomepageLabel) */
    homepageLabel?: string;
    /** Optional explicit accent color hex (defaults to repository primary language color) */
    accent?: string;
    /** Optional logo override (repo-relative path like 'gallery/web/favicon.svg' or full URL) */
    logo?: string;
    /** Optional banner override (repo-relative path or full URL) */
    banner?: string;
    /** Optional dark-mode banner override (shown automatically when html.dark is active) */
    bannerDark?: string;
    /** Optional CSS object-position for the banner image (e.g. 'top', 'center 20%') */
    bannerPosition?: string;
    /** Hint that the light-mode banner has a bright surface (switches full-bleed text to dark ink in light mode) */
    bannerLightSurface?: boolean;
}

export type PinnedProjectEntry = string | PinnedProjectConfig;

// Pinned projects displayed as featured showcase on homepage & /projects.
// Each entry can be 'owner/repo', 'repo', or a PinnedProjectConfig object for per-project overrides.
export const PINNED_PROJECTS: PinnedProjectEntry[] = [
    { repo: 'P0NIC', badge: '可在线试玩', homepageLabel: '在线试玩' },
    {
        repo: 'mirui',
        badge: '核心引擎',
        logo: 'gallery/web/favicon.svg',
        banner: 'docs/assets/readme-hero-light.svg',
        bannerDark: 'docs/assets/readme-hero-dark.svg',
        bannerPosition: '88% center',
        bannerLightSurface: true,
    },
    'icu',
    'vegravis',
    'uinspy',
    'filmr',
    'xSticker',
    'git_rnd_name',
    'BuZhiYin',
    'macmemana',
];

// Whole-homepage scroll flow & editorial layout configuration
export const HOME_CONFIG = {
    /** Hero exit transition: 'curtain' (sticky depth recede + rising sheet), 'parallax', or 'classic' */
    heroTransition: 'curtain' as 'curtain' | 'parallax' | 'classic',
    /** Recent posts presentation on homepage: 'editorial' (1 featured poster + 3 rows) or 'grid' */
    recentPostsLayout: 'editorial' as 'editorial' | 'grid',
    /** Show subtle right-edge chapter progress rail after leaving hero on desktop */
    chapterRail: true,
    /** Reveal mini avatar in header after leaving hero */
    headerScrollChrome: true,
    /** Scroll-linked staged choreography intensity: 'full' | 'subtle' | 'off' */
    scrollChoreography: 'full' as 'full' | 'subtle' | 'off',
} as const;

// Layout & behavior configuration for the projects showcase (homepage & /projects)
export const PROJECTS_CONFIG = {
    /** Number of leading pinned projects displayed as large hero cards (0 disables hero row) */
    heroCount: 2,
    /** Card visual style: 'apple' (full-bleed poster + velvety scrim + frosted orb) or 'classic' */
    cardStyle: 'apple' as 'apple' | 'classic',
    /** Layout for remaining pinned projects after heroCount: 'marquee', 'gallery', or 'grid' */
    restLayout: 'marquee' as 'marquee' | 'gallery' | 'grid',
    /** Number of counter-scrolling marquee rows when restLayout === 'marquee' (1 or 2) */
    marqueeRows: 2,
    /** Base duration (seconds) for one marquee loop; reverse row offsets automatically */
    marqueeDurationSec: 42,
    /** Link page scrolling to poster parallax & counter-scrolling marquee boost */
    scrollScrub: true,
    /** Default text on the homepage pill button when a project omits homepageLabel */
    defaultHomepageLabel: '官网',
    /** Hide pinned repos from the "Other Open Source Projects" list below */
    dedupeOtherRepos: true,
    /** Max non-pinned repos displayed on the homepage */
    homeOtherLimit: 9,
    /** Minimum repo count for a language to get its own filter chip on /projects */
    minLangFilterCount: 2,
} as const;

// Google Analytics 4 Measurement ID (replace with your actual ID)
export const GA4_MEASUREMENT_ID = 'G-J49CNGTJGN';

// Giscus discussion comment system
export const GISCUS_REPO = 'W-Mai/w-mai.github.io' as const;
export const GISCUS_REPO_ID = 'R_kgDOPiz_Tg';
export const GISCUS_BLOG_CATEGORY = 'Blog Comments';
export const GISCUS_BLOG_CATEGORY_ID = 'DIC_kwDOPiz_Ts4C3_Qs';
export const GISCUS_THOUGHT_CATEGORY = 'Thought Comments';
export const GISCUS_THOUGHT_CATEGORY_ID = 'DIC_kwDOPiz_Ts4C5BnR';

export const SOCIALS = [
    {
        name: 'GitHub',
        url: 'https://github.com/w-mai',
        description: 'GitHub Homepage',
        icon: '/social/github.svg',
    },
    {
        name: 'Twitter',
        url: 'https://twitter.com/_w_mai_',
        description: 'Twitter Homepage',
        icon: '/social/twitter.svg'
    },
    {
        name: 'LinkedIn',
        url: 'https://www.linkedin.com/in/b3n1gnx/',
        description: 'LinkedIn Homepage',
        icon: '/social/linkedin.svg'
    },
];
