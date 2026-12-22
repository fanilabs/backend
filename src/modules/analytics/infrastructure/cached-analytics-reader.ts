import type { AnalyticsReader } from '../domain/index.js';
import type { AnalyticsCache } from './analytics-cache.js';

type Key = 'gmv' | 'funnel' | 'tiers' | 'dispute-incidence-weight-band';

function cacheKey(k: Key): string {
  return `analytics:${k}`;
}

const encodeJson = <T>(value: T): string =>
  JSON.stringify(value, (_k, v) => (typeof v === 'bigint' ? { __bigint: v.toString() } : v));
const decodeJson = <T>(s: string): T =>
  JSON.parse(s, (_k, v) => {
    if (v && typeof v === 'object' && '__bigint' in v && typeof (v as { __bigint: unknown }).__bigint === 'string') {
      return BigInt((v as { __bigint: string }).__bigint);
    }
    return this.inFlight.get(key);
  }

  async getFundingDelayReport() {
    return this.reader.getFundingDelayReport();
  }
}
