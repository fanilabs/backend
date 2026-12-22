import { describe, expect, it } from 'vitest';
import { createGetEvidenceContentTypeSummaryUseCase } from './get-evidence-content-type-summary.js';

describe('getEvidenceContentTypeSummary', () => {
  it('includes all recorded media types and keeps unknown types distinguishable', async () => {
    const getSummary = createGetEvidenceContentTypeSummaryUseCase({
      countByContentType: async () => [
        { contentType: 'application/pdf', count: 2n },
        { contentType: 'image/jpeg', count: 1 },
        { contentType: 'text/plain', count: 3n }, // unknown/legacy type preserved
      ],
    });

    await expect(getSummary()).resolves.toEqual([
      { contentType: 'application/pdf', count: 2 },
      { contentType: 'image/jpeg', count: 1 },
      { contentType: 'text/plain', count: 3 },
    ]);
  });
});
