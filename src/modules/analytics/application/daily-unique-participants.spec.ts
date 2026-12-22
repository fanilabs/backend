import { describe, expect, it } from 'vitest';
import { dailyUniqueParticipants } from './daily-unique-participants.js';
describe('dailyUniqueParticipants (#859)', () => {
  it('counts a wallet in several roles only once per UTC day', () => {
    const r = dailyUniqueParticipants([
      { createdAt: '2026-01-01T01:00:00Z', sender: 'G_A', recipient: 'G_B', driver: 'G_A' },
      { createdAt: '2026-01-01T22:00:00Z', sender: 'g_a', recipient: 'G_C', driver: null },
    ]);
    expect(r).toEqual([{ day: '2026-01-01', uniqueWallets: 3 }]);
  });
});
