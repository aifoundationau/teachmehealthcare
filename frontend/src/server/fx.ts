/**
 * AUD to USD conversion rate, used only to show international visitors an estimate.
 * Every charge is still made in AUD.
 *
 * Source: Frankfurter (https://frankfurter.dev), a free, keyless API serving the European
 * Central Bank's daily reference rates. The rate is cached per server instance for an hour;
 * a failed lookup is retried after five minutes, and the conversion is simply not shown
 * in the meantime (we never guess a rate).
 */

export const FX_SOURCE = "European Central Bank reference rate (via Frankfurter)";
const FX_URL = "https://api.frankfurter.dev/v1/latest?base=AUD&symbols=USD";
const CACHE_MS = 60 * 60 * 1000;
const FAILURE_RETRY_MS = 5 * 60 * 1000;

export interface AudUsdRate {
  /** US dollars per Australian dollar. */
  usdPerAud: number;
  /** Date the reference rate was published (YYYY-MM-DD). */
  asOf: string;
  source: string;
}

type CacheEntry = { rate: AudUsdRate | null; expiresAt: number };
const globalForFx = globalThis as unknown as { __tmhFx?: CacheEntry; __tmhFxPending?: Promise<AudUsdRate | null> };

/** Lets the API smoke test supply a rate without calling the internet. */
export function setAudUsdRateForTesting(rate: AudUsdRate | null) {
  globalForFx.__tmhFx = { rate, expiresAt: Number.MAX_SAFE_INTEGER };
}

export async function getAudUsdRate(): Promise<AudUsdRate | null> {
  const cached = globalForFx.__tmhFx;
  if (cached && cached.expiresAt > Date.now()) return cached.rate;

  globalForFx.__tmhFxPending ??= fetchRate().finally(() => {
    globalForFx.__tmhFxPending = undefined;
  });
  return globalForFx.__tmhFxPending;
}

async function fetchRate(): Promise<AudUsdRate | null> {
  try {
    const res = await fetch(FX_URL, { signal: AbortSignal.timeout(8_000), cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const usdPerAud = data?.rates?.USD;
    const asOf = data?.date;
    if (typeof usdPerAud !== "number" || !Number.isFinite(usdPerAud) || usdPerAud <= 0 || typeof asOf !== "string") {
      throw new Error("Unexpected response shape");
    }
    const rate = { usdPerAud, asOf, source: FX_SOURCE };
    globalForFx.__tmhFx = { rate, expiresAt: Date.now() + CACHE_MS };
    return rate;
  } catch (err) {
    console.warn("[fx] AUD/USD rate unavailable:", err);
    globalForFx.__tmhFx = { rate: null, expiresAt: Date.now() + FAILURE_RETRY_MS };
    return null;
  }
}
