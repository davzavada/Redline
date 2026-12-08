import { describe, expect, it } from 'vitest';
import { addCounts, charsFor, countText, parseAmount, standardPages } from './charCount';

describe('countText', () => {
  it('counts characters with and without spaces, and words', () => {
    expect(countText('Příliš žluťoučký kůň.')).toEqual({ chars: 21, charsNoSpaces: 19, words: 3 });
  });

  it('leaves line breaks out, as Word does, but still splits words on them', () => {
    expect(countText('první\r\ndruhý\n\ntřetí')).toEqual({ chars: 15, charsNoSpaces: 15, words: 3 });
  });

  it('counts tabs and non-breaking spaces as spaces', () => {
    expect(countText('a\tb c')).toEqual({ chars: 5, charsNoSpaces: 3, words: 3 });
  });

  it('ignores invisible characters left by exports', () => {
    expect(countText('roz­dělit​﻿')).toEqual({ chars: 8, charsNoSpaces: 8, words: 1 });
  });

  it('counts an emoji as one character', () => {
    expect(countText('a😀')).toEqual({ chars: 2, charsNoSpaces: 2, words: 1 });
  });

  it('counts nothing in empty or blank text', () => {
    expect(countText('')).toEqual({ chars: 0, charsNoSpaces: 0, words: 0 });
    expect(countText(' \n ')).toEqual({ chars: 2, charsNoSpaces: 0, words: 0 });
  });
});

describe('quote arithmetic', () => {
  it('adds counts and turns characters into standard pages', () => {
    const total = addCounts([countText('a b'), countText('cd')]);
    expect(total).toEqual({ chars: 5, charsNoSpaces: 4, words: 3 });
    expect(charsFor(total, 'withSpaces')).toBe(5);
    expect(charsFor(total, 'withoutSpaces')).toBe(4);
    expect(standardPages(3600, 1800)).toBe(2);
    expect(standardPages(900, 0)).toBe(0);
  });

  it('reads amounts typed the Czech or the English way', () => {
    expect(parseAmount('350')).toBe(350);
    expect(parseAmount('350,50')).toBe(350.5);
    expect(parseAmount('1 800')).toBe(1800);
    expect(parseAmount('12.5')).toBe(12.5);
    expect(parseAmount('')).toBeNull();
    expect(parseAmount('abc')).toBeNull();
    expect(parseAmount('-5')).toBeNull();
  });
});
