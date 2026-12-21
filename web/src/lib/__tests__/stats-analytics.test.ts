import { describe, it, expect } from 'vitest';
import { computeSiteAnalytics } from '../stats-analytics';

describe('computeSiteAnalytics', () => {
  it('excludes pre-2015 easter-egg dates from timeline trends while counting totals', () => {
    const analytics = computeSiteAnalytics(
      [
        {
          id: 'egg',
          title: 'Easter Egg',
          body: '你好世界 hello world',
          pubDate: new Date('1145-01-04T00:00:00+08:00'),
          category: '生活',
          tags: ['fun'],
        },
        {
          id: 'deep-dive',
          title: 'Deep Dive',
          body: `${'测试'.repeat(600)}\n\`\`\`ts\nconst x = 1;\n\`\`\`\n![demo](./demo.png)`,
          pubDate: new Date('2026-03-10T01:30:00+08:00'),
          category: '代码',
          tags: ['rust', 'graphics'],
        },
        {
          id: 'note',
          title: 'Quick Note',
          body: '短文测试内容',
          pubDate: new Date('2025-08-15T14:00:00+08:00'),
          category: '代码',
          tags: ['rust'],
        },
      ],
      [
        { id: 't1', content: '深夜灵感', createdAt: '2026-03-11T00:45:00', mood: '🔥' },
        { id: 't2', content: '旧年彩蛋', createdAt: '1999-11-01T10:00:00', mood: '🤔' },
      ],
    );

    expect(analytics.totalPosts).toBe(3);
    expect(analytics.totalThoughts).toBe(2);
    expect(analytics.easterEggCount).toBe(2);
    expect(analytics.yearlyOutput.map((y) => y.year)).toEqual([2025, 2026]);
    expect(analytics.peakWordsYear?.year).toBe(2026);
    expect(analytics.totalCodeBlocks).toBe(1);
    expect(analytics.totalImages).toBe(1);
    expect(analytics.peakPhase.id).toBe('night');
    expect(analytics.rankedPosts[0].id).toBe('deep-dive');
    expect(analytics.rankedPosts[0].ratioOfMax).toBe(100);
    expect(analytics.categories[0]).toEqual({ name: '代码', count: 2, pct: 67 });
    expect(analytics.moodSpectrum.length).toBe(2);
  });

  it('handles empty inputs safely', () => {
    const analytics = computeSiteAnalytics([], []);
    expect(analytics.totalPosts).toBe(0);
    expect(analytics.avgWords).toBe(0);
    expect(analytics.medianWords).toBe(0);
    expect(analytics.yearlyOutput).toEqual([]);
    expect(analytics.rankedPosts).toEqual([]);
  });
});
