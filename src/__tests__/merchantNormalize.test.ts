jest.mock('../database/db', () => ({
  executeSql: jest.fn(),
  fetchAll: jest.fn(),
  fetchOne: jest.fn(),
}));

import { normalizeMerchantKey } from '../database/repositories/merchantRuleRepo';

describe('normalizeMerchantKey', () => {
  test('strips QRIS, legal prefixes, branch suffixes, and store IDs', () => {
    expect(normalizeMerchantKey('QRIS Kopi Kenangan 00412')).toBe('kopi kenangan');
    expect(normalizeMerchantKey('PT Indomaret Prismatama - Sudirman')).toBe('indomaret prismatama');
    expect(normalizeMerchantKey('CV Maju Jaya #123')).toBe('maju jaya');
    expect(normalizeMerchantKey('Pembayaran Alfamart 98765')).toBe('alfamart');
  });

  test('handles short or blank strings safely', () => {
    expect(normalizeMerchantKey('')).toBe('');
    expect(normalizeMerchantKey('   ')).toBe('');
    expect(normalizeMerchantKey('PT A')).toBe('pt a');
  });
});
