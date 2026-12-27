import {
  formatCompactCurrencyWithSetting,
  formatCurrencyWithSetting,
  parseCurrency,
} from '../utils/formatCurrency';

const IDR = {
  code: 'IDR',
  symbol: 'Rp',
  position: 'left' as const,
  decimalSeparator: ',',
  groupSeparator: '.',
};

const USD = {
  code: 'USD',
  symbol: '$',
  position: 'left' as const,
  decimalSeparator: '.',
  groupSeparator: ',',
};

describe('formatCurrency', () => {
  test('formats standard IDR & USD values', () => {
    expect(formatCurrencyWithSetting(25000, IDR)).toBe('Rp\u00A025.000');
    expect(formatCurrencyWithSetting(-150000, IDR)).toBe('Rp\u00A0-150.000');
    expect(formatCurrencyWithSetting(1250.5, USD)).toBe('$\u00A01,250.5');
    expect(formatCurrencyWithSetting(NaN, IDR)).toBe('Rp\u00A00');
  });

  test('formats compact large amounts in ID and EN', () => {
    expect(formatCompactCurrencyWithSetting(950000, IDR, 'id')).toBe('Rp\u00A0950.000');
    expect(formatCompactCurrencyWithSetting(1500000, IDR, 'id')).toBe('Rp\u00A01,5 jt');
    expect(formatCompactCurrencyWithSetting(2000000, IDR, 'id')).toBe('Rp\u00A02 jt');
    expect(formatCompactCurrencyWithSetting(1500000, IDR, 'en')).toBe('Rp\u00A01,5M');
    expect(formatCompactCurrencyWithSetting(2300000000, IDR, 'id')).toBe('Rp\u00A02,3 M');
    expect(formatCompactCurrencyWithSetting(2300000000, USD, 'en')).toBe('$\u00A02.3B');
    expect(formatCompactCurrencyWithSetting(-1500000, IDR, 'en')).toBe('Rp\u00A0-1,5M');
  });

  test('parses raw numeric currency strings', () => {
    expect(parseCurrency('Rp 25.000')).toBe(25000);
    expect(parseCurrency('')).toBe(0);
  });
});
