import crypto from "node:crypto";

import type { ColourMode } from "./colour-prediction.ts";

const UINT32_ACCEPT_LIMIT = 0xfffffffa; // largest multiple of 10 below 2^32

/**
 * Uniform 0-9 result from HMAC-SHA256. The first candidate is bytes 0-3 of the
 * required HMAC. Values in the six-value overflow tail are rejected; subsequent
 * 32-bit words (and, in the fantastically unlikely all-rejected case, a tagged
 * follow-up HMAC) supply another candidate without modulo bias.
 */
export function deriveColourResult(seed: string, mode: ColourMode, periodNumber: string): number {
  const message = `${mode}:${periodNumber}`;
  for (let block = 0; ; block += 1) {
    const tag = block === 0 ? message : `${message}:retry:${block}`;
    const digest = crypto.createHmac("sha256", seed).update(tag).digest();
    for (let offset = 0; offset < digest.length; offset += 4) {
      const candidate = digest.readUInt32BE(offset);
      if (candidate < UINT32_ACCEPT_LIMIT) return candidate % 10;
    }
  }
}
