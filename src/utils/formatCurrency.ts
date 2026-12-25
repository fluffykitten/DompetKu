import { CurrencySetting } from '../context/CurrencyContext';

/** Formats a number using the full Custom Currency schema. */
export const formatCurrencyWithSetting = (
  amount: number,
  currency: CurrencySetting
): string => {
  const { symbol, position, groupSeparator, decimalSeparator } = currency;
  const safeAmount = Number.isFinite(amount) && !Number.isNaN(amount) ? amount : 0;
  const sign = safeAmount < 0 ? '-' : '';
  const [intPart, decPart] = Math.abs(safeAmount).toString().split('.');

  const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, groupSeparator);
  const formattedNum = decPart !== undefined
    ? `${sign}${formattedInt}${decimalSeparator}${decPart}`
    : `${sign}${formattedInt}`;

  return position === 'left'
    ? `${symbol}\u00A0${formattedNum}`
    : `${formattedNum}\u00A0${symbol}`;
};

/**
 * Formats large amounts (>= 1,000,000) in a compact localized form for tight summary cards.
 * - ID: Rp 1,5 jt / Rp 2,3 M / Rp 1 T
 * - EN: Rp 1.5M / Rp 2.3B / Rp 1T
 */
export const formatCompactCurrencyWithSetting = (
  amount: number,
  currency: CurrencySetting,
  language: string = 'id'
): string => {
  const safeAmount = Number.isFinite(amount) && !Number.isNaN(amount) ? amount : 0;
  const abs = Math.abs(safeAmount);
  if (abs < 1_000_000) {
    return formatCurrencyWithSetting(safeAmount, currency);
  }

  const isId = language === 'id';
  const sign = safeAmount < 0 ? '-' : '';
  let divisor = 1_000_000;
  let suffix = isId ? ' jt' : 'M';

  if (abs >= 1_000_000_000_000) {
    divisor = 1_000_000_000_000;
    suffix = isId ? ' T' : 'T';
  } else if (abs >= 1_000_000_000) {
    divisor = 1_000_000_000;
    suffix = isId ? ' M' : 'B';
  }

  const rawScaled = (abs / divisor).toFixed(1);
  const trimmed = rawScaled.endsWith('.0') ? rawScaled.slice(0, -2) : rawScaled;
  const localizedNum = trimmed.replace('.', currency.decimalSeparator);
  const value = `${sign}${localizedNum}${suffix}`;

  return currency.position === 'left'
    ? `${currency.symbol}\u00A0${value}`
    : `${value}\u00A0${currency.symbol}`;
};

/**
 * Legacy export for direct file usage (try not to use this, use useCurrency Hook instead).
 * This still defaults to Rp.
 */
export const formatCurrency = (amount: number, currencyCode: string = 'IDR'): string => {
  return formatCurrencyWithSetting(amount, {
    code: currencyCode,
    symbol: currencyCode === 'IDR' ? 'Rp' : (currencyCode === 'USD' ? '$' : currencyCode),
    position: currencyCode === 'IDR' || currencyCode === 'USD' ? 'left' : 'right',
    decimalSeparator: ',',
    groupSeparator: '.',
  });
};

export const parseCurrency = (value: string): number => {
  if (!value) return 0;
  const numericString = value.replace(/[^\d-]/g, '');
  const parsed = parseInt(numericString, 10);
  return isNaN(parsed) ? 0 : parsed;
};
