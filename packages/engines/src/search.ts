/** Small in-memory search with Arabic normalization, for offline lists and pickers. */
import { normalizeArabic } from '@markaz/core';

export interface SearchIndex<T> {
  search: (query: string, limit?: number) => T[];
}

/** Every query word must match the start of a word in one of the fields; earlier fields rank higher. */
export function createSearchIndex<T>(
  items: readonly T[],
  fields: readonly ((item: T) => string | null | undefined)[],
): SearchIndex<T> {
  // Each word is indexed with and without the Arabic article, so "امل" finds "الأمل".
  const wordsOf = (text: string): string[] =>
    normalizeArabic(text)
      .split(' ')
      .flatMap((w) => (w.startsWith('ال') && w.length > 3 ? [w, w.slice(2)] : [w]));
  const docs = items.map((item) => ({
    item,
    words: fields.map((f) => wordsOf(f(item) ?? '')),
  }));
  return {
    search: (query, limit = 50) => {
      const terms = normalizeArabic(query).split(' ').filter(Boolean);
      if (terms.length === 0) return items.slice(0, limit);
      return docs
        .map((d) => {
          let score = 0;
          for (const t of terms) {
            const fieldIndex = d.words.findIndex((ws) => ws.some((w) => w.startsWith(t)));
            if (fieldIndex < 0) return null;
            score += fields.length - fieldIndex + (d.words[fieldIndex]?.includes(t) ? 1 : 0);
          }
          return { item: d.item, score };
        })
        .filter((x): x is { item: T; score: number } => x !== null)
        .sort((a, b) => b.score - a.score)
        .slice(0, limit)
        .map((x) => x.item);
    },
  };
}
