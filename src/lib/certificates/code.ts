import { customAlphabet } from "nanoid";

// No 0/O/1/I/L, so codes are easy to read aloud and type.
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
const segment = customAlphabet(ALPHABET, 4);

/** e.g. "LH-7K3Q-9XWD-2M4P" — about 6 × 10^17 combinations, so not guessable. */
export function generateVerificationCode(prefix = "LH") {
  return `${prefix}-${segment()}-${segment()}-${segment()}`;
}

const CODE_RE = /^[A-Z]{2}-[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/;

/** Normalises user input ("lh 7k3q 9xwd 2m4p") to the canonical form, or null if invalid. */
export function normalizeVerificationCode(input: string) {
  const compact = input.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (compact.length !== 14) return null;
  const code = `${compact.slice(0, 2)}-${compact.slice(2, 6)}-${compact.slice(6, 10)}-${compact.slice(10, 14)}`;
  return CODE_RE.test(code) ? code : null;
}
