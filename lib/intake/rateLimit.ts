// Simple in-memory, per-IP rate limit for the public forms (default 5 per hour).
// It is per server instance, which is enough to slow casual spam; it is not a hard guarantee.
import type { NextRequest } from 'next/server';

type Bucket = { hits: number[] };

export function createRateLimiter(limit = 5, windowMs = 60 * 60 * 1000) {
  const buckets = new Map<string, Bucket>();
  return function allow(key: string, now = Date.now()): boolean {
    // Drop stale buckets occasionally so the map cannot grow without bound.
    if (buckets.size > 5000) for (const [k, b] of buckets) if (!b.hits.some(t => now - t < windowMs)) buckets.delete(k);
    const b = buckets.get(key) ?? { hits: [] };
    b.hits = b.hits.filter(t => now - t < windowMs);
    if (b.hits.length >= limit) {
      buckets.set(key, b);
      return false;
    }
    b.hits.push(now);
    buckets.set(key, b);
    return true;
  };
}

export function clientIp(req: Pick<NextRequest, 'headers'>): string {
  const fwd = req.headers.get('x-forwarded-for');
  if (fwd) return fwd.split(',')[0].trim() || 'unknown';
  return req.headers.get('x-real-ip')?.trim() || 'unknown';
}
