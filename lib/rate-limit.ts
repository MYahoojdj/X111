type Bucket = { count: number; resetAt: number };
const buckets = new Map<string, Bucket>();

/** Per-instance burst protection. The database uniqueness constraint remains the payout boundary. */
export function checkRateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  bucket.count += 1;
  if (buckets.size > 10_000) {
    for (const [entry, value] of buckets) if (value.resetAt <= now) buckets.delete(entry);
  }
  return bucket.count <= limit;
}
