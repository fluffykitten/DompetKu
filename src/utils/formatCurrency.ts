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
