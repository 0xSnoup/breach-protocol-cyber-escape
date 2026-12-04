const SALT = 'aman-nuit-2026';

/**
 * Computes a salted SHA-256 hex digest using the browser Web Crypto API.
 * Falls back cleanly in insecure contexts if subtle crypto is unavailable.
 */
export async function hashAnswer(rawInput, { caseSensitive = true } = {}) {
  const normalized = caseSensitive ? rawInput.trim() : rawInput.trim().toLowerCase();
  const text = `${SALT}:${normalized}`;
  if (globalThis.crypto?.subtle) {
    const bytes = new TextEncoder().encode(text);
    const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return normalized;
}

export async function verifyHashedAnswer(rawInput, expectedSha256, options = {}) {
  const actual = await hashAnswer(rawInput, options);
  return actual === expectedSha256;
}

export function formatTimeMMSS(totalSeconds) {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const m = String(Math.floor(clamped / 60)).padStart(2, '0');
  const s = String(clamped % 60).padStart(2, '0');
  return `${m}:${s}`;
}

export function calculateScore({ secondsRemaining, hintsUsed, challengesSolved }) {
  const base = challengesSolved * 1000;
  const timeBonus = Math.max(0, secondsRemaining) * 2;
  const hintPenalty = hintsUsed * 150;
  return Math.max(100, base + timeBonus - hintPenalty);
}
