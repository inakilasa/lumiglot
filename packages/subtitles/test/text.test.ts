import { describe, expect, it } from 'vitest';
import { cleanCueText, normaliseNewlines } from '../src/text.js';

describe('cleanCueText', () => {
  it('strips ASS override blocks', () => {
    expect(cleanCueText('{\\an8}Hello {\\i1}world{\\i0}')).toBe('Hello world');
  });

  it('strips HTML tags', () => {
    expect(cleanCueText('<i>Hello</i> <font color="#fff">world</font>')).toBe('Hello world');
  });

  it('turns <br> variants into newlines', () => {
    expect(cleanCueText('one<br>two<br/>three<br />four')).toBe('one\ntwo\nthree\nfour');
  });

  it('decodes named entities', () => {
    expect(cleanCueText('&amp; &lt; &gt; &quot; &apos; &nbsp;end')).toBe('& < > " \' \u00a0end');
  });

  it('decodes decimal and hex numeric entities', () => {
    expect(cleanCueText('&#65; &#x41; &#X41;')).toBe('A A A');
  });

  it('leaves unknown entities unchanged', () => {
    expect(cleanCueText('&madeup; &copy')).toBe('&madeup; &copy');
  });

  it('keeps an out-of-range numeric entity unchanged', () => {
    expect(cleanCueText('&#x110000;')).toBe('&#x110000;');
  });

  it('turns \\N and \\n into newlines', () => {
    expect(cleanCueText('one\\Ntwo\\nthree')).toBe('one\ntwo\nthree');
  });

  it('trims each line and drops blank lines', () => {
    expect(cleanCueText('  one  \n\n   \n  two ')).toBe('one\ntwo');
  });

  it('returns an empty string for empty or markup-only input', () => {
    expect(cleanCueText('')).toBe('');
    expect(cleanCueText('<i></i>{\\an8}')).toBe('');
  });
});

describe('normaliseNewlines', () => {
  it('converts CRLF and CR to LF', () => {
    expect(normaliseNewlines('one\r\ntwo\rthree\nfour')).toBe('one\ntwo\nthree\nfour');
  });
});
