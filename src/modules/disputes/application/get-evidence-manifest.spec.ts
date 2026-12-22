import { describe, expect, it } from 'vitest';
import { buildEvidenceManifest } from './get-evidence-manifest.js';
import { buildEvidence } from './__fixtures__/fakes.js';

describe('buildEvidenceManifest ordering', () => {
  it('uses stable ID tie breaker in both directions for equal timestamps', () => {
    const t = new Date('2026-01-01T00:00:00Z');
    const evidence = [
      buildEvidence({ id: 'b', createdAt: t }),
      buildEvidence({ id: 'a', createdAt: t }),
      buildEvidence({ id: 'c', createdAt: new Date('2025-12-31T00:00:00Z') }),
    ];

    const asc = buildEvidenceManifest(evidence, 'asc').map(e => e.evidenceId);
    const desc = buildEvidenceManifest(evidence, 'desc').map(e => e.evidenceId);

    expect(asc).toEqual(['c', 'a', 'b']);
    expect(desc).toEqual(['b', 'a', 'c']);
  });
});
