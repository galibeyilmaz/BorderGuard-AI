import "server-only";
// Basit, sunucu örneği başına hız sınırı: anahtarlarınızı kötüye kullanıma karşı korur.
// Çok sunuculu üretimde Upstash/Redis tabanlı bir sınırla değiştirin.
const hits = new Map<string, number[]>();
export function allow(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const arr = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (arr.length >= limit) { hits.set(key, arr); return false; }
  arr.push(now); hits.set(key, arr);
  return true;
}
