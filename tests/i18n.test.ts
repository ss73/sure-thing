import { describe, expect, it } from 'vitest';
import { format, translate } from '../src/lib/i18n';
import { formatValue } from '../src/lib/format';
import en from '../src/locales/en.json';
import sv from '../src/locales/sv.json';

describe('messages', () => {
  it('formats variables, plurals and nested branches', () => {
    expect(format('Hi {name}', { name: 'Ann' }, 'en')).toBe('Hi Ann');
    expect(format('{n, plural, one {# player} other {# players}}', { n: 1 }, 'en')).toBe('1 player');
    expect(format('{n, plural, one {# player} other {# players}}', { n: 1200 }, 'en')).toBe('1,200 players');
    expect(format('{n, plural, =1 {1st} =2 {2nd} other {#th}}', { n: 2 }, 'en')).toBe('2nd');
    expect(format('{count, plural, one {{n} year} other {{n} years}}', { count: 5, n: '5' }, 'en')).toBe('5 years');
    expect(translate('en', 'home.best', { n: 10, score: 40, max: 55 })).toBe('10 questions: $40 of $55');
  });

  it('has every English key in Swedish', () => {
    expect(Object.keys(en).filter((k) => !(k in sv))).toEqual([]);
  });

  it('formats numbers and units per language', () => {
    expect(formatValue(6650, 'km', 'en')).toBe('6,650 km');
    expect(formatValue(6650, 'km', 'sv').replace(/\s/g, ' ')).toBe('6 650 km');
    expect(formatValue(1969, 'year', 'sv')).toBe('1969');
    expect(formatValue(12, 'years', 'en')).toBe('12 years');
    expect(formatValue(80, 'percent', 'en')).toBe('80%');
    expect(formatValue(2, 'km2', 'en')).toBe('2 km²');
  });
});
