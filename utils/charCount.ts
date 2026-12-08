// Counting text for a translation quote: characters with and without spaces,
// words, and standard pages (normostrany). Pure functions, no DOM.

export interface TextCount {
  /** Characters including spaces and tabs, but not line breaks. */
  chars: number;
  /** Characters that are not whitespace of any kind. */
  charsNoSpaces: number;
  words: number;
}

export type CountBasis = 'withSpaces' | 'withoutSpaces';

/** The usual Czech standard page: 1 800 characters including spaces. */
export const DEFAULT_PAGE_SIZE = 1800;

// Line and paragraph breaks end a line rather than take up a character; Word
// leaves them out of its count as well, and so does the usual normostrana count.
const LINE_BREAK = /[\n\r\f\v\u2028\u2029]/;
const WHITESPACE = /\s/;
// Invisible characters a PDF or Word export leaves behind (soft hyphen, zero-width
// space and joiners, byte order mark). Nobody translates them.
const INVISIBLE = /[\u00ad\u200b-\u200d\u2060\ufeff]/;

/** Counts by code point, so an emoji or a rare letter is one character. */
export const countText = (text: string): TextCount => {
  let chars = 0;
  let charsNoSpaces = 0;
  let words = 0;
  let inWord = false;
  for (const ch of text) {
    if (INVISIBLE.test(ch)) continue;
    const isSpace = WHITESPACE.test(ch);
    if (isSpace) {
      inWord = false;
    } else if (!inWord) {
      inWord = true;
      words++;
    }
    if (LINE_BREAK.test(ch)) continue;
    chars++;
    if (!isSpace) charsNoSpaces++;
  }
  return { chars, charsNoSpaces, words };
};

export const addCounts = (counts: TextCount[]): TextCount =>
  counts.reduce(
    (sum, c) => ({
      chars: sum.chars + c.chars,
      charsNoSpaces: sum.charsNoSpaces + c.charsNoSpaces,
      words: sum.words + c.words,
    }),
    { chars: 0, charsNoSpaces: 0, words: 0 }
  );

export const charsFor = (count: TextCount, basis: CountBasis): number =>
  basis === 'withSpaces' ? count.chars : count.charsNoSpaces;

/** Standard pages, unrounded; the caller decides how to show them. */
export const standardPages = (chars: number, pageSize: number): number =>
  pageSize > 0 ? chars / pageSize : 0;

/**
 * Reads a number typed the Czech way or the English way: "1 800", "350,50",
 * "350.5". Returns null for anything that is not a non-negative number.
 */
export const parseAmount = (input: string): number | null => {
  const cleaned = input.replace(/[\s ]/g, '').replace(',', '.');
  if (cleaned === '' || !/^\d*\.?\d*$/.test(cleaned) || cleaned === '.') return null;
  const value = Number(cleaned);
  return Number.isFinite(value) && value >= 0 ? value : null;
};
