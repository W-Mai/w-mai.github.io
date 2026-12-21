import { describe, expect, it } from 'vitest';
import { classifyRoute, normalizePath, resolveNavDirection } from '../nav-transitions';

describe('nav-transitions', () => {
  it('normalizes trailing slashes, queries, and hashes', () => {
    expect(normalizePath('/')).toBe('/');
    expect(normalizePath('/blog/')).toBe('/blog');
    expect(normalizePath('/blog/my-post/?foo=1#bar')).toBe('/blog/my-post');
    expect(normalizePath('/admin/live-editor/')).toBe('/admin/live-editor');
  });

  it('maps top-level routes in left-to-right header tab order', () => {
    const order = [
      '/',
      '/blog',
      '/thoughts',
      '/about',
      '/stats',
      '/friends',
      '/admin/live-editor',
      '/gallery',
    ];
    const indices = order.map((p) => classifyRoute(p).tabIndex);
    expect(indices).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });

  it('resolves horizontal forward/backward transitions between tabs', () => {
    expect(resolveNavDirection('/', '/blog')).toBe('forward');
    expect(resolveNavDirection('/blog', '/thoughts')).toBe('forward');
    expect(resolveNavDirection('/thoughts', '/admin/live-editor')).toBe('forward');
    expect(resolveNavDirection('/admin/live-editor', '/')).toBe('backward');
    expect(resolveNavDirection('/gallery', '/blog')).toBe('backward');
    expect(resolveNavDirection('/blog/post-a', '/about')).toBe('forward');
    expect(resolveNavDirection('/friends', '/blog/post-a')).toBe('backward');
  });

  it('resolves depth transitions inside the same section', () => {
    expect(resolveNavDirection('/', '/projects')).toBe('depth-in');
    expect(resolveNavDirection('/projects', '/')).toBe('depth-out');
    expect(resolveNavDirection('/blog', '/blog/p0nic-3d-voxel-roguelite')).toBe('depth-in');
    expect(resolveNavDirection('/blog/p0nic-3d-voxel-roguelite', '/blog')).toBe('depth-out');
    expect(resolveNavDirection('/thoughts', '/thoughts/2026-01-01')).toBe('depth-in');
    expect(resolveNavDirection('/thoughts/2026-01-01', '/thoughts')).toBe('depth-out');
  });

  it('returns none when navigating to the same canonical path', () => {
    expect(resolveNavDirection('/blog', '/blog/')).toBe('none');
    expect(resolveNavDirection('/', '/#act-posts')).toBe('none');
  });
});
