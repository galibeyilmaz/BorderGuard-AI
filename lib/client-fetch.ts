export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: string };

export async function apiJson<T = Record<string, unknown>>(
  url: string,
  init?: RequestInit,
  fetchImpl: typeof fetch = fetch,
  fallbackError = "Bir sorun oluştu.",
): Promise<ApiResult<T>> {
  try {
    const r = await fetchImpl(url, init);
    const j = (await r.json().catch(() => ({}))) as Record<string, unknown>;
    if (!r.ok) return { ok: false, error: typeof j.error === "string" && j.error ? j.error : fallbackError };
    return { ok: true, data: j as T };
  } catch {
    return { ok: false, error: "Bağlantı hatası. Tekrar deneyin." };
  }
}
