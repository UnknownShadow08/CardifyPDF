/**
 * Generic Least-Recently-Used (LRU) cache with an eviction hook.
 * Used by the PDF render scheduler to bound GPU/RAM usage (e.g. closing ImageBitmaps on eviction).
 */
export class LRUCache<K, V> {
  private readonly maxEntries: number;
  private readonly onEvict?: (key: K, value: V) => void;
  private readonly map = new Map<K, V>();

  constructor(maxEntries: number, onEvict?: (key: K, value: V) => void) {
    if (maxEntries < 1) {
      throw new Error(`LRUCache maxEntries must be >= 1, got ${maxEntries}`);
    }
    this.maxEntries = maxEntries;
    this.onEvict = onEvict;
  }

  get size(): number {
    return this.map.size;
  }

  has(key: K): boolean {
    return this.map.has(key);
  }

  get(key: K): V | undefined {
    const value = this.map.get(key);
    if (value === undefined) return undefined;
    // Refresh recency by re-inserting at the end of Map iteration order.
    this.map.delete(key);
    this.map.set(key, value);
    return value;
  }

  set(key: K, value: V): void {
    if (this.map.has(key)) {
      const existing = this.map.get(key)!;
      this.map.delete(key);
      if (existing !== value) {
        this.onEvict?.(key, existing);
      }
    } else if (this.map.size >= this.maxEntries) {
      const oldestKey = this.map.keys().next().value;
      if (oldestKey !== undefined) {
        const oldestValue = this.map.get(oldestKey)!;
        this.map.delete(oldestKey);
        this.onEvict?.(oldestKey, oldestValue);
      }
    }
    this.map.set(key, value);
  }

  delete(key: K): boolean {
    const existing = this.map.get(key);
    if (existing === undefined) return false;
    this.map.delete(key);
    this.onEvict?.(key, existing);
    return true;
  }

  clear(): void {
    if (this.onEvict) {
      for (const [key, value] of this.map.entries()) {
        this.onEvict(key, value);
      }
    }
    this.map.clear();
  }

  keys(): IterableIterator<K> {
    return this.map.keys();
  }
}
