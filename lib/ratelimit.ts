import "server-only";
// Basit, sunucu örneği başına hız sınırı: anahtarlarınızı kötüye kullanıma karşı korur.
// Çok sunuculu üretimde Upstash/Redis tabanlı bir sınırla değiştirin.

type Entry = { ts: number[]; exp: number };

export function createLimiter(maxKeys = 5000) {
  const hits = new Map<string, Entry>();
  const sweep = (now: number) => {
    for (const [k, v] of hits) if (v.exp <= now) hits.delete(k);
  };
  return {
    allow(key: string, limit: number, windowMs: number, now = Date.now()): boolean {
      const prev = hits.get(key);
      const arr = prev ? prev.ts.filter((t) => now - t < windowMs) : [];
      if (hits.size >= maxKeys) sweep(now);
      if (!prev && hits.size >= maxKeys) {
        const oldest = hits.keys().next().value;
        if (oldest !== undefined) hits.delete(oldest);
      }
      if (arr.length >= limit) {
        hits.delete(key);
        hits.set(key, { ts: arr, exp: now + windowMs });
        return false;
      }
      arr.push(now);
      hits.delete(key);
      hits.set(key, { ts: arr, exp: now + windowMs });
      return true;
    },
    size: () => hits.size,
  };
}

const defaultLimiter = createLimiter();
export function allow(key: string, limit: number, windowMs: number): boolean {
  return defaultLimiter.allow(key, limit, windowMs);
}
