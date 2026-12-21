import { AVATAR_URL, USER_NAME, NICK_NAME, type PinnedProjectEntry, type PinnedProjectConfig } from '../consts'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

// File-based cache persisted to .astro/github-cache.json
const CACHE_TTL = 30 * 60 * 1000 // 30 minutes
const cacheDir = join(dirname(fileURLToPath(import.meta.url)), '../../.astro')
const cacheFile = join(cacheDir, 'github-cache.json')

interface CacheEntry { data: unknown; expiry: number }
type CacheStore = Record<string, CacheEntry>

// Allow tests to bypass cache
let _cacheDisabled = false
export function _disableCache() { _cacheDisabled = true }
export function _enableCache() { _cacheDisabled = false }

function readCache(): CacheStore {
  if (_cacheDisabled) return {}
  try {
    return JSON.parse(readFileSync(cacheFile, 'utf-8'))
  } catch {
    return {}
  }
}

function writeCache(store: CacheStore): void {
  if (_cacheDisabled) return
  try {
    mkdirSync(cacheDir, { recursive: true })
    writeFileSync(cacheFile, JSON.stringify(store, null, 2))
  } catch {
    // Write failure is non-critical
  }
}

// Build common headers for GitHub API requests
function githubHeaders(username: string): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github.v3+json',
    'User-Agent': `astro-blog-${username}`,
  }
  const token = import.meta.env.GITHUB_TOKEN || process.env.GITHUB_TOKEN
  if (token) {
    headers['Authorization'] = `Bearer ${token}`
  }
  return headers
}

async function cachedFetch<T>(
  key: string,
  fetcher: () => Promise<T>,
  shouldCache: (data: T) => boolean = () => true,
): Promise<T> {
  const store = readCache()
  const cached = store[key]
  if (cached && Date.now() < cached.expiry && shouldCache(cached.data as T)) {
    return cached.data as T
  }
  const data = await fetcher()
  if (shouldCache(data)) {
    store[key] = { data, expiry: Date.now() + CACHE_TTL }
    writeCache(store)
    return data
  }
  // Preserve stale valid cache instead of downgrading UI to empty fallback on transient API failures
  if (cached && shouldCache(cached.data as T)) {
    return cached.data as T
  }
  return data
}

// GitHub user profile data model
export interface GitHubProfile {
  login: string
  avatar_url: string
  bio: string | null
  name: string | null
  location: string | null
  company: string | null
  blog: string | null
  followers: number
  following: number
  public_repos: number
}

// GitHub repository data model
export interface GitHubRepo {
  name: string
  description: string | null
  html_url: string
  language: string | null
  stargazers_count: number
  fork: boolean
  pushed_at: string
}

// Fallback profile used when GitHub API is unavailable
export const FALLBACK_PROFILE: GitHubProfile = {
  login: USER_NAME,
  avatar_url: AVATAR_URL,
  bio: 'Overflow Stack Developer.',
  name: NICK_NAME,
  location: null,
  company: null,
  blog: null,
  followers: 0,
  following: 0,
  public_repos: 0,
}

// Fallback repos used when GitHub API is unavailable
export const FALLBACK_REPOS: GitHubRepo[] = []

// Fetch user profile from GitHub API
export async function fetchGitHubProfile(
  username: string = USER_NAME,
): Promise<GitHubProfile> {
  const profile = await cachedFetch(
    `profile:${username}`,
    async () => {
      try {
        const response = await fetch(
          `https://api.github.com/users/${username}`,
          { headers: githubHeaders(username) },
        )

        if (!response.ok) {
          throw new Error(`GitHub API error: ${response.status} ${response.statusText}`)
        }

        const data = await response.json()

        return {
          login: data.login,
          avatar_url: data.avatar_url,
          bio: data.bio,
          name: data.name,
          location: data.location,
          company: data.company,
          blog: data.blog,
          followers: data.followers,
          following: data.following,
          public_repos: data.public_repos,
        }
      } catch (error) {
        console.warn('Failed to fetch GitHub profile, using fallback:', error)
        return FALLBACK_PROFILE
      }
    },
    (data) => data !== FALLBACK_PROFILE,
  )

  // Guard against legacy cached github.com/<user>.png redirect URLs (Astro /_image rejects 302s)
  const redirectMatch = /^https?:\/\/github\.com\/([^/]+)\.png$/i.exec(profile.avatar_url)
  if (redirectMatch) {
    return {
      ...profile,
      avatar_url: `https://avatars.githubusercontent.com/${redirectMatch[1]}`,
    }
  }
  return profile
}


// Fetch public repositories from GitHub API
// When limit is provided: filter non-fork, sort by stars desc, slice to limit
// When limit is omitted: filter non-fork, sort by stars desc with pushed_at as secondary sort
export async function fetchGitHubRepos(
  username: string = USER_NAME,
  limit?: number,
): Promise<GitHubRepo[]> {
  const cacheKey = limit != null ? `repos:${username}:${limit}` : `repos:${username}:all`
  return cachedFetch(
    cacheKey,
    async () => {
      try {
        const response = await fetch(
          `https://api.github.com/users/${username}/repos?type=public&per_page=100&sort=stars&direction=desc`,
          { headers: githubHeaders(username) },
        )

        if (!response.ok) {
          throw new Error(`GitHub API error: ${response.status} ${response.statusText}`)
        }

        const data: GitHubRepo[] = await response.json()
        const nonForks = data.filter((repo) => !repo.fork)

        if (limit != null) {
          return nonForks
            .sort((a, b) => b.stargazers_count - a.stargazers_count)
            .slice(0, limit)
        }

        return nonForks.sort((a, b) => {
          if (b.stargazers_count !== a.stargazers_count) return b.stargazers_count - a.stargazers_count
          return new Date(b.pushed_at).getTime() - new Date(a.pushed_at).getTime()
        })
      } catch (error) {
        console.warn('Failed to fetch GitHub repos, using fallback:', error)
        return FALLBACK_REPOS
      }
    },
    (data) => data.length > 0,
  )
}



// Featured project with banner, logo, and optional per-project config overrides
export interface FeaturedProject {
  name: string
  description: string | null
  html_url: string
  homepage: string | null
  language: string | null
  stargazers_count: number
  bannerUrl: string | null
  bannerDarkUrl?: string | null
  bannerPosition?: string
  logoUrl: string | null
  owner: string
  badges: string[]
  /** Optional hero badge text configured in PINNED_PROJECTS */
  badge?: string
  /** Optional homepage button label configured in PINNED_PROJECTS */
  homepageLabel?: string
  /** Optional custom accent color configured in PINNED_PROJECTS */
  accent?: string
  /** Optional hint that the light-mode banner has a bright surface */
  bannerLightSurface?: boolean
}

export function normalizePinnedEntry(entry: PinnedProjectEntry): PinnedProjectConfig {
  return typeof entry === 'string' ? { repo: entry } : entry
}

// Resolve a raw image URL to an absolute URL
function resolveImageUrl(rawUrl: string, owner: string, repo: string): string {
  if (rawUrl.startsWith('http')) {
    // Convert GitHub blob URLs to raw.githubusercontent.com URLs
    const blobMatch = rawUrl.match(
      /^https?:\/\/github\.com\/([^/]+)\/([^/]+)\/blob\/([^/]+)\/(.+)$/,
    )
    if (blobMatch) {
      const [, bOwner, bRepo, bRef, bPath] = blobMatch
      return `https://raw.githubusercontent.com/${bOwner}/${bRepo}/${bRef}/${bPath}`
    }
    return rawUrl
  }
  const cleanPath = rawUrl.replace(/^\.?\//, '')
  return `https://raw.githubusercontent.com/${owner}/${repo}/HEAD/${cleanPath}`
}

// Heuristic: classify an image as logo or banner based on alt text and path
function isLogoImage(alt: string, url: string): boolean {
  const lowerAlt = alt.toLowerCase()
  const lowerUrl = url.toLowerCase()
  return /logo|icon|badge|avatar|favicon/.test(lowerAlt) || /logo|icon/.test(lowerUrl)
}

// Extract images from README, classifying them as banner or logo
export interface ReadmeImages {
  bannerUrl: string | null
  bannerDarkUrl?: string | null
  bannerPosition?: string
  logoUrl: string | null
}

export function extractImagesFromReadme(readme: string, owner: string, repo: string): ReadmeImages {
  const result: ReadmeImages = { bannerUrl: null, logoUrl: null }

  // Collect all markdown images: ![alt](url)
  const mdImages = [...readme.matchAll(/!\[(.*?)\]\((.*?)\)/g)]
  // Collect all HTML images: <img ... src="url" ... alt="alt">
  const htmlImages = [...readme.matchAll(/<img[^>]*\bsrc=["']([^"']+)["'][^>]*>/g)]

  interface ImageInfo { alt: string; url: string }
  const allImages: ImageInfo[] = []

  for (const m of mdImages) {
    allImages.push({ alt: m[1] || '', url: m[2] })
  }
  for (const m of htmlImages) {
    const altMatch = m[0].match(/\balt=["']([^"']*)["']/)
    allImages.push({ alt: altMatch?.[1] || '', url: m[1] })
  }

  // Skip badge/CI/chart images but keep normal SVG logos
  const blocklist = [
    'shields.io', 'badge', 'codecov', 'travis-ci', 'ci.appveyor.com',
    'github.com/workflows', 'coveralls.io', 'star-history.com',
    'starchart.cc', 'github-readme-stats', 'contrib.rocks',
  ]
  const filtered = allImages.filter(img =>
    !blocklist.some(b => img.url.toLowerCase().includes(b))
  )

  for (const img of filtered) {
    const resolved = resolveImageUrl(img.url, owner, repo)
    if (isLogoImage(img.alt, img.url)) {
      if (!result.logoUrl) result.logoUrl = resolved
    } else {
      if (!result.bannerUrl) result.bannerUrl = resolved
    }
  }

  return result
}

// Backward-compatible wrapper
export function extractBannerFromReadme(readme: string, owner: string, repo: string): string | null {
  return extractImagesFromReadme(readme, owner, repo).bannerUrl
}

// Extract badge image URLs from README (shields.io, github workflow badges, etc.)
export function extractBadgesFromReadme(readme: string, owner: string, repo: string): string[] {
  const mdImages = [...readme.matchAll(/!\[(.*?)\]\((.*?)\)/g)]
  const htmlImages = [...readme.matchAll(/<img[^>]*\bsrc=["']([^"']+)["'][^>]*>/g)]

  const allUrls: string[] = []
  for (const m of mdImages) allUrls.push(m[2])
  for (const m of htmlImages) allUrls.push(m[1])

  const badgePatterns = [
    'shields.io', 'img.shields.io',
    'github.com/workflows', '/actions/workflows/',
    'badge', 'codecov.io', 'coveralls.io',
  ]

  return allUrls
    .filter(url => badgePatterns.some(p => url.toLowerCase().includes(p)))
    .map(url => resolveImageUrl(url, owner, repo))
    .slice(0, 6)
}

// Fetch featured project details including banner from README
export async function fetchFeaturedProjects(
  pinnedRepos: PinnedProjectEntry[],
  username: string = USER_NAME,
): Promise<FeaturedProject[]> {
  const normalized = pinnedRepos.map(normalizePinnedEntry)
  const cacheKey = `featured:${normalized.map((e) => [e.repo, e.badge, e.homepageLabel, e.accent, e.logo, e.banner, e.bannerDark, e.bannerPosition, e.bannerLightSurface ? '1' : ''].map((v) => v ?? '').join('|')).join(',')}`

  return cachedFetch(
    cacheKey,
    async () => {
      const headers = githubHeaders(username)

      const projects = await Promise.all(
        normalized.map(async (entry): Promise<FeaturedProject | null> => {
          const repoSpec = entry.repo
          try {
            const [owner, repo] = repoSpec.includes('/')
              ? repoSpec.split('/')
              : [username, repoSpec]

            // Fetch repo metadata
            const repoRes = await fetch(
              `https://api.github.com/repos/${owner}/${repo}`,
              { headers },
            )
            if (!repoRes.ok) throw new Error(`Repo API error: ${repoRes.status}`)
            const repoData = await repoRes.json()

            // Fetch README content for banner/logo extraction
            let bannerUrl: string | null = null
            let logoUrl: string | null = null
            let badges: string[] = []
            try {
              const readmeRes = await fetch(
                `https://api.github.com/repos/${owner}/${repo}/readme`,
                { headers: { ...headers, Accept: 'application/vnd.github.v3.raw' } },
              )
              if (readmeRes.ok) {
                const readmeText = await readmeRes.text()
                const images = extractImagesFromReadme(readmeText, owner, repo)
                bannerUrl = images.bannerUrl
                logoUrl = images.logoUrl
                badges = extractBadgesFromReadme(readmeText, owner, repo)
              }
            } catch {
              // README fetch failure is non-critical
            }

            // Apply explicit per-project visual overrides from PINNED_PROJECTS config
            if (entry.banner) {
              bannerUrl = resolveImageUrl(entry.banner, owner, repo)
            }
            const bannerDarkUrl = entry.bannerDark
              ? resolveImageUrl(entry.bannerDark, owner, repo)
              : null
            if (entry.logo) {
              logoUrl = resolveImageUrl(entry.logo, owner, repo)
            }

            return {
              name: repoData.name,
              description: repoData.description,
              html_url: repoData.html_url,
              homepage: repoData.homepage || null,
              language: repoData.language,
              stargazers_count: repoData.stargazers_count,
              bannerUrl,
              bannerDarkUrl,
              bannerPosition: entry.bannerPosition,
              logoUrl,
              owner,
              badges,
              badge: entry.badge,
              homepageLabel: entry.homepageLabel,
              accent: entry.accent,
              bannerLightSurface: entry.bannerLightSurface,
            }
          } catch (error) {
            console.warn(`Failed to fetch featured project ${repoSpec}:`, error)
            return null
          }
        }),
      )

      return projects.filter((p): p is FeaturedProject => p !== null)
    },
    (data) => data.length > 0,
  )
}
