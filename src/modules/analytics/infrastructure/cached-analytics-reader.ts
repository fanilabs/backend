import type { AnalyticsReader } from '../domain/index.js';
import type { AnalyticsCache } from './analytics-cache.js';

type Key = 'gmv' | 'funnel' | 'tiers' | 'dispute-incidence-weight-band';

function cacheKey(k: Key): string {
  return `analytics:${k}`;
}

async function readCached<T>(
  cache: AnalyticsCache,
  ttlSeconds: number,
  k: Key,
  load: () => Promise<T>,
  encode: (v: T) => string,
  decode: (s: string) => T,
): Promise<T> {
  if (ttlSeconds <= 0) return load();
  const hit = await cache.get(cacheKey(k));
  if (hit !== null) return decode(hit);
  const value = await load();
  await cache.set(cacheKey(k), encode(value), ttlSeconds);
  return value;
}

const encodeJson = <T>(value: T) =>
  JSON.stringify(value, (_k, v) => (typeof v === 'bigint' ? { __bigint: v.toString() } : v));
const decodeJson = <T>(s: string) =>
  JSON.parse(s, (_k, v) => {
    if (v && typeof v === 'object' && '__bigint' in v && typeof (v as any).__bigint === 'string') {
      return BigInt((v as any).__bigint);
    }
    return v;
  }) as T;

export function createCachedAnalyticsReader(
  reader: AnalyticsReader,
  cache: AnalyticsCache,
  ttlSeconds: number,
): AnalyticsReader {
  // Coalesce concurrent cache misses per key.
  const inFlight = new Map<string, Promise<any>>();
  const coalesced = <T>(k: Key, load: () => Promise<T>, encode: (v: T) => string, decode: (s: string) => T): Promise<T> => {
    const ck = cacheKey(k);
    if (ttlSeconds <= 0) return load();
    const existing = inFlight.get(ck);
    if (existing) return existing as Promise<T>;
    const p = (async () => {
      const hit = await cache.get(ck);
      if (hit !== null) return decode(hit);
      const value = await load();
      await cache.set(ck, encode(value), ttlSeconds);
      return value;
    })().finally(() => {
      inFlight.delete(ck);
    });
    inFlight.set(ck, p);
    return p;
  };

  return {
    getGmvByToken: () => coalesced('gmv', () => reader.getGmvByToken(), encodeJson, decodeJson),
    getDeliveryFunnelCounts: (window) => {
      if (window?.from || window?.to) return reader.getDeliveryFunnelCounts(window);
      return coalesced('funnel', () => reader.getDeliveryFunnelCounts(), encodeJson, decodeJson);
    },
    getDriverTierCounts: () => coalesced('tiers', () => reader.getDriverTierCounts(), encodeJson, decodeJson),
    getDisputeIncidenceByWeightBand: () =>
      coalesced('dispute-incidence-weight-band', () => reader.getDisputeIncidenceByWeightBand(), encodeJson, decodeJson),
  };
}
