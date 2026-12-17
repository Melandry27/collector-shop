import { describe, expect, it } from 'vitest';
import { formatDate, formatPrice, parseEuros } from './format';

describe('parseEuros', () => {
  it.each([
    ['45', 4500], ['45,5', 4550], ['45.50', 4550], ['1 200', 120000], ['0', 0], ['0,01', 1], ['10000,01', 1000001],
    ['', null], ['-3', null], ['abc', null], ['1,234', null], ['99999999999999999999', null],
  ])('%s -> %s', (input, expected) => {
    expect(parseEuros(input)).toBe(expected);
  });
});

describe('formatage', () => {
  it('formate les prix selon la langue', () => {
    expect(formatPrice(4550, 'fr')).toMatch(/45,50/);
    expect(formatPrice(4550, 'en')).toBe('€45.50');
  });

  it('formate les dates et tolère une date invalide', () => {
    expect(formatDate('2026-12-16T10:00:00Z', 'en')).toBe('Dec 16, 2026');
    expect(formatDate('n/a', 'fr')).toBe('');
  });
});
