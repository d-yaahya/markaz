/** Arabic-aware text utilities shared by search, validation and display. */

const ARABIC_INDIC = '٠١٢٣٤٥٦٧٨٩';
const PERSIAN = '۰۱۲۳۴۵۶۷۸۹';

export function toLatinDigits(input: string): string {
  return input.replace(/[٠-٩۰-۹]/g, (ch) => {
    const i = ARABIC_INDIC.indexOf(ch);
    return String(i >= 0 ? i : PERSIAN.indexOf(ch));
  });
}

export function toArabicDigits(input: string): string {
  return input.replace(/\d/g, (d) => ARABIC_INDIC[Number(d)] ?? d);
}

/**
 * Normalizes Arabic for search and comparison: removes diacritics and tatweel,
 * unifies alef forms, taa marbuta → haa, alef maqsura → yaa, and digits to Latin.
 */
export function normalizeArabic(input: string): string {
  return toLatinDigits(input)
    .normalize('NFC')
    .replace(/[ؐ-ًؚ-ٰٟۖ-ۭ]/g, '')
    .replace(/ـ/g, '')
    .replace(/[إأآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/** True if the string contains Arabic letters. */
export function hasArabic(input: string): boolean {
  return /[؀-ۿ]/.test(input);
}

/** Text direction to use for a string, by its first strong character. */
export function detectDirection(input: string): 'rtl' | 'ltr' {
  const m = /[A-Za-z֐-ࣿ]/.exec(input);
  return m && /[֐-ࣿ]/.test(m[0]) ? 'rtl' : 'ltr';
}

/** A URL slug that keeps Arabic letters. */
export function slugify(input: string): string {
  return normalizeArabic(input)
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '');
}

export function truncate(input: string, max: number, ellipsis = '…'): string {
  // Array.from splits by code point, so surrogate pairs are never cut in half.
  const chars = Array.from(input);
  return chars.length <= max ? input : chars.slice(0, Math.max(0, max - 1)).join('') + ellipsis;
}
