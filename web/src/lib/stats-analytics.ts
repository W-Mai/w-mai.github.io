/**
 * Pure analytics helpers powering the `/stats` Creation Observatory.
 * Aggregates blog posts, thoughts, wishes, and GitHub repositories into
 * structured insights (yearly cadence, circadian rhythm, length buckets,
 * category/tag/mood spectra, and code/image counts).
 */

import { stripMarkdown, countWords, estimateReadingTime } from '~/lib/blog/reading-stats';
import { siteYear, siteMonth, siteHour, parseSiteDate } from '~/lib/date-utils';

export interface StatsPostInput {
  id: string;
  title: string;
  body: string;
  pubDate: Date;
  category?: string;
  tags?: string[];
}

export interface StatsThoughtInput {
  id: string;
  content: string;
  createdAt: string;
  mood?: string;
  tags?: string[];
}

export interface RankedPost {
  id: string;
  title: string;
  category: string;
  wordCount: number;
  readingTime: number;
  pubDate: Date;
  ratioOfMax: number;
}

export interface YearOutput {
  year: number;
  posts: number;
  words: number;
  avgWords: number;
  thoughts: number;
  wordsPct: number;
  postsPct: number;
}

export interface TimePhaseBucket {
  id: 'morning' | 'afternoon' | 'evening' | 'night';
  icon: string;
  label: string;
  range: string;
  count: number;
  pct: number;
  isPeak: boolean;
}

export interface LengthBucket {
  id: 'short' | 'medium' | 'long' | 'epic';
  label: string;
  range: string;
  count: number;
  pct: number;
}

export interface DistributionItem {
  name: string;
  count: number;
  pct: number;
}

export interface SiteAnalytics {
  totalPosts: number;
  totalWords: number;
  totalChinese: number;
  totalEnglish: number;
  chinesePct: number;
  englishPct: number;
  avgWords: number;
  medianWords: number;
  maxWords: number;
  totalReadingMinutes: number;
  totalCodeBlocks: number;
  totalImages: number;
  totalThoughts: number;
  activeMonths: number;
  earliestRealDate: Date | null;
  latestRealDate: Date | null;
  easterEggCount: number;
  yearlyOutput: YearOutput[];
  peakWordsYear: YearOutput | null;
  monthlySeasonality: Array<{ month: number; label: string; count: number; pct: number }>;
  timePhases: TimePhaseBucket[];
  peakPhase: TimePhaseBucket;
  lengthBuckets: LengthBucket[];
  categories: DistributionItem[];
  topTags: DistributionItem[];
  moodSpectrum: DistributionItem[];
  rankedPosts: RankedPost[];
}

const MIN_REAL_YEAR = 2015;
const MONTH_LABELS = ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月'];

function countFencedCodeBlocks(markdown: string): number {
  const matches = markdown.match(/^[ \t]*(```|~~~)/gm);
  return matches ? Math.floor(matches.length / 2) : 0;
}

function countMarkdownImages(markdown: string): number {
  const mdImgs = markdown.match(/!\[[^\]]*\]\([^)]+\)/g)?.length ?? 0;
  const htmlImgs = markdown.match(/<img\b[^>]*>/gi)?.length ?? 0;
  return mdImgs + htmlImgs;
}

function phaseIndexForHour(hour: number): 0 | 1 | 2 | 3 {
  if (hour >= 6 && hour <= 11) return 0; // morning
  if (hour >= 12 && hour <= 17) return 1; // afternoon
  if (hour >= 18 && hour <= 22) return 2; // evening
  return 3; // night (23..05)
}

export function computeSiteAnalytics(
  posts: readonly StatsPostInput[],
  thoughts: readonly StatsThoughtInput[],
): SiteAnalytics {
  let totalWords = 0;
  let totalChinese = 0;
  let totalEnglish = 0;
  let totalReadingMinutes = 0;
  let totalCodeBlocks = 0;
  let totalImages = 0;
  let easterEggCount = 0;
  let earliestRealDate: Date | null = null;
  let latestRealDate: Date | null = null;

  const yearMap = new Map<number, { posts: number; words: number; thoughts: number }>();
  const activeMonthSet = new Set<string>();
  const monthSeasonCounts = new Array<number>(12).fill(0);
  const phaseCounts = [0, 0, 0, 0];
  const lengthCounts = [0, 0, 0, 0];
  const categoryMap = new Map<string, number>();
  const tagMap = new Map<string, number>();
  const wordCounts: number[] = [];

  const rawRanked: Array<{
    id: string;
    title: string;
    category: string;
    wordCount: number;
    readingTime: number;
    pubDate: Date;
  }> = [];

  for (const post of posts) {
    const body = post.body ?? '';
    const stripped = stripMarkdown(body);
    const wc = countWords(stripped);
    const readMin = estimateReadingTime(body);

    totalWords += wc.total;
    totalChinese += wc.chinese;
    totalEnglish += wc.english;
    totalReadingMinutes += readMin;
    totalCodeBlocks += countFencedCodeBlocks(body);
    totalImages += countMarkdownImages(body);
    wordCounts.push(wc.total);

    if (wc.total < 1000) lengthCounts[0]++;
    else if (wc.total < 3000) lengthCounts[1]++;
    else if (wc.total < 6000) lengthCounts[2]++;
    else lengthCounts[3]++;

    const cat = post.category?.trim() || '未分类';
    categoryMap.set(cat, (categoryMap.get(cat) ?? 0) + 1);
    for (const tag of post.tags ?? []) {
      const clean = tag.trim();
      if (clean) tagMap.set(clean, (tagMap.get(clean) ?? 0) + 1);
    }

    const y = siteYear(post.pubDate);
    const m = siteMonth(post.pubDate);
    const h = siteHour(post.pubDate);

    if (y >= MIN_REAL_YEAR) {
      if (!earliestRealDate || post.pubDate < earliestRealDate) earliestRealDate = post.pubDate;
      if (!latestRealDate || post.pubDate > latestRealDate) latestRealDate = post.pubDate;
      const bucket = yearMap.get(y) ?? { posts: 0, words: 0, thoughts: 0 };
      bucket.posts++;
      bucket.words += wc.total;
      yearMap.set(y, bucket);
      activeMonthSet.add(`${y}-${m}`);
      monthSeasonCounts[m - 1]++;
      phaseCounts[phaseIndexForHour(h)]++;
    } else {
      easterEggCount++;
    }

    rawRanked.push({
      id: post.id,
      title: post.title,
      category: cat,
      wordCount: wc.total,
      readingTime: readMin,
      pubDate: post.pubDate,
    });
  }

  const moodMap = new Map<string, number>();
  for (const thought of thoughts) {
    const d = parseSiteDate(thought.createdAt);
    const y = siteYear(d);
    const m = siteMonth(d);
    const h = siteHour(d);
    if (y >= MIN_REAL_YEAR) {
      const bucket = yearMap.get(y) ?? { posts: 0, words: 0, thoughts: 0 };
      bucket.thoughts++;
      yearMap.set(y, bucket);
      activeMonthSet.add(`${y}-${m}`);
      monthSeasonCounts[m - 1]++;
      phaseCounts[phaseIndexForHour(h)]++;
    } else {
      easterEggCount++;
    }
    if (thought.mood?.trim()) {
      const mood = thought.mood.trim();
      moodMap.set(mood, (moodMap.get(mood) ?? 0) + 1);
    }
  }

  const sortedWords = [...wordCounts].sort((a, b) => a - b);
  const medianWords =
    sortedWords.length === 0
      ? 0
      : sortedWords.length % 2 === 1
        ? sortedWords[Math.floor(sortedWords.length / 2)]
        : Math.round((sortedWords[sortedWords.length / 2 - 1] + sortedWords[sortedWords.length / 2]) / 2);

  const maxWords = sortedWords[sortedWords.length - 1] ?? 0;
  const avgWords = posts.length > 0 ? Math.round(totalWords / posts.length) : 0;
  const chinesePct = totalWords > 0 ? Math.round((totalChinese / totalWords) * 100) : 0;
  const englishPct = totalWords > 0 ? Math.max(0, 100 - chinesePct) : 0;

  // Build chronological yearly output (perceptual power scale keeps smaller years legible beside peak spikes)
  const years = [...yearMap.keys()].sort((a, b) => a - b);
  const maxYearWords = Math.max(1, ...years.map((y) => yearMap.get(y)!.words));
  const maxYearPosts = Math.max(1, ...years.map((y) => yearMap.get(y)!.posts));
  const perceptualPct = (val: number, max: number) =>
    val <= 0 ? 0 : Math.max(8, Math.round(Math.pow(val / max, 0.55) * 100));

  const yearlyOutput: YearOutput[] = years.map((year) => {
    const b = yearMap.get(year)!;
    return {
      year,
      posts: b.posts,
      words: b.words,
      avgWords: b.posts > 0 ? Math.round(b.words / b.posts) : 0,
      thoughts: b.thoughts,
      wordsPct: perceptualPct(b.words, maxYearWords),
      postsPct: perceptualPct(b.posts, maxYearPosts),
    };
  });

  const peakWordsYear =
    yearlyOutput.length > 0
      ? yearlyOutput.reduce((best, cur) => (cur.words > best.words ? cur : best), yearlyOutput[0])
      : null;

  // Monthly seasonality across all real years
  const maxMonthCount = Math.max(1, ...monthSeasonCounts);
  const monthlySeasonality = monthSeasonCounts.map((count, idx) => ({
    month: idx + 1,
    label: MONTH_LABELS[idx],
    count,
    pct: Math.round((count / maxMonthCount) * 100),
  }));

  // Time-of-day circadian phases
  const totalPhaseItems = Math.max(1, phaseCounts.reduce((a, b) => a + b, 0));
  const peakPhaseCount = Math.max(...phaseCounts);
  const phaseDefs: Array<{ id: TimePhaseBucket['id']; icon: string; label: string; range: string }> = [
    { id: 'morning', icon: '🌅', label: '清晨', range: '06–11' },
    { id: 'afternoon', icon: '☀️', label: '午后', range: '12–17' },
    { id: 'evening', icon: '🌆', label: '傍晚', range: '18–22' },
    { id: 'night', icon: '🦉', label: '深夜', range: '23–05' },
  ];
  const timePhases: TimePhaseBucket[] = phaseDefs.map((def, i) => ({
    ...def,
    count: phaseCounts[i],
    pct: Math.round((phaseCounts[i] / totalPhaseItems) * 100),
    isPeak: phaseCounts[i] === peakPhaseCount && peakPhaseCount > 0,
  }));
  const peakPhase = timePhases.find((p) => p.isPeak) ?? timePhases[3];

  // Article length buckets
  const postDenom = Math.max(1, posts.length);
  const lengthDefs: Array<{ id: LengthBucket['id']; label: string; range: string }> = [
    { id: 'short', label: '短记', range: '< 1k 字' },
    { id: 'medium', label: '常规', range: '1k–3k 字' },
    { id: 'long', label: '深读', range: '3k–6k 字' },
    { id: 'epic', label: '巨制', range: '6k+ 字' },
  ];
  const lengthBuckets: LengthBucket[] = lengthDefs.map((def, i) => ({
    ...def,
    count: lengthCounts[i],
    pct: Math.round((lengthCounts[i] / postDenom) * 100),
  }));

  // Category distribution
  const categories: DistributionItem[] = [...categoryMap.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([name, count]) => ({
      name,
      count,
      pct: Math.round((count / postDenom) * 100),
    }));

  // Top 12 tags
  const totalTagHits = Math.max(1, [...tagMap.values()].reduce((a, b) => a + b, 0));
  const topTags: DistributionItem[] = [...tagMap.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([name, count]) => ({
      name,
      count,
      pct: Math.round((count / totalTagHits) * 100),
    }));

  // Mood spectrum from thoughts
  const totalMoods = Math.max(1, [...moodMap.values()].reduce((a, b) => a + b, 0));
  const moodSpectrum: DistributionItem[] = [...moodMap.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([name, count]) => ({
      name,
      count,
      pct: Math.round((count / totalMoods) * 100),
    }));

  // Ranked posts sorted by word count descending
  rawRanked.sort((a, b) => b.wordCount - a.wordCount);
  const topWordDenom = Math.max(1, rawRanked[0]?.wordCount ?? 1);
  const rankedPosts: RankedPost[] = rawRanked.map((p) => ({
    ...p,
    ratioOfMax: Math.max(4, Math.round((p.wordCount / topWordDenom) * 100)),
  }));

  return {
    totalPosts: posts.length,
    totalWords,
    totalChinese,
    totalEnglish,
    chinesePct,
    englishPct,
    avgWords,
    medianWords,
    maxWords,
    totalReadingMinutes,
    totalCodeBlocks,
    totalImages,
    totalThoughts: thoughts.length,
    activeMonths: activeMonthSet.size,
    earliestRealDate,
    latestRealDate,
    easterEggCount,
    yearlyOutput,
    peakWordsYear,
    monthlySeasonality,
    timePhases,
    peakPhase,
    lengthBuckets,
    categories,
    topTags,
    moodSpectrum,
    rankedPosts,
  };
}
