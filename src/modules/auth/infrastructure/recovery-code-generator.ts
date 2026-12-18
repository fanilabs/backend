import { createHash, randomInt } from 'node:crypto';
import type { RecoveryCodeGenerator } from '../domain/index.js';

// 32 symbols with the visually ambiguous 0/O and 1/I/L left out, so codes
// can be read off paper or a screen without transcription errors.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const GROUP_LENGTH = 5;
const GROUP_COUNT = 2;

function normalize(code: string): string {
  return code.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
}

/**
 * Real RecoveryCodeGenerator backed by `crypto.randomInt` (CSPRNG). Each code
 * is 10 symbols from a 32-character alphabet (50 bits), shown as `XXXXX-XXXXX`.
 * Hashing is SHA-256 over the normalised code: the codes are high-entropy and
 * random, so a fast hash is adequate and matches the refresh-token hashing.
 */
export function createRecoveryCodeGenerator(): RecoveryCodeGenerator {
  return {
    generate(count) {
      const codes: string[] = [];
      for (let i = 0; i < count; i += 1) {
        const groups: string[] = [];
        for (let g = 0; g < GROUP_COUNT; g += 1) {
          let group = '';
          for (let c = 0; c < GROUP_LENGTH; c += 1) {
            group += ALPHABET[randomInt(ALPHABET.length)];
          }
          groups.push(group);
        }
        codes.push(groups.join('-'));
      }
      return codes;
    },
    hash(code) {
      return createHash('sha256').update(normalize(code)).digest('hex');
    },
  };
}
