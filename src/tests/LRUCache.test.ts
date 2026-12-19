import { describe, expect, it, vi } from 'vitest';
import { LRUCache } from '../core/cache/LRUCache';

describe('LRUCache', () => {
  it('evicts the least recently used entry when capacity is exceeded', () => {
    const evicted: Array<[string, number]> = [];
    const cache = new LRUCache<string, number>(2, (k, v) => evicted.push([k, v]));

    cache.set('a', 1);
    cache.set('b', 2);
    // Access 'a' so 'b' becomes least recently used
    expect(cache.get('a')).toBe(1);

    cache.set('c', 3);

    expect(cache.has('a')).toBe(true);
    expect(cache.has('b')).toBe(false);
    expect(cache.has('c')).toBe(true);
    expect(evicted).toEqual([['b', 2]]);
  });

  it('invokes onEvict on clear', () => {
    const onEvict = vi.fn();
    const cache = new LRUCache<string, string>(3, onEvict);
    cache.set('1', 'one');
    cache.set('2', 'two');
    cache.clear();

    expect(cache.size).toBe(0);
    expect(onEvict).toHaveBeenCalledTimes(2);
  });
});
