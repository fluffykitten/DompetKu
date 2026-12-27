jest.mock('../utils/dateUtils', () => ({
  toLocalISOString: (d: Date) => new Date(d).toISOString(),
}));

import {
  extractJagoPocket,
  parseNotification,
  parseNotificationWithReason,
  PROVIDER_LIST,
  SAMPLE_NOTIFICATIONS,
} from '../utils/notificationParser';

describe('notificationParser — providers & samples', () => {
  test('supports all 10 Indonesian providers', () => {
    const ids = PROVIDER_LIST.map((p) => p.id);
    expect(ids).toEqual(
      expect.arrayContaining([
        'gopay', 'shopeepay', 'livin', 'jago', 'bca', 'dana', 'ovo', 'seabank', 'brimo', 'wondr',
      ])
    );
  });

  test('every sample notification parses cleanly', () => {
    for (const sample of SAMPLE_NOTIFICATIONS) {
      const res = parseNotificationWithReason({
        id: `sample_${sample.label}`,
        packageName: sample.packageName,
        title: sample.title,
        text: sample.text,
        timestamp: Date.now(),
      });
      expect(res.reason).toBe('parsed_ok');
      expect(res.parsed?.source_app).toBe(sample.provider);
      expect(res.parsed?.type).toBe(sample.type);
    }
  });
});

describe('notificationParser — noise cleanup, Jago pockets & rejection reasons', () => {
  test('strips QRIS prefix and trailing store code', () => {
    const parsed = parseNotification({
      id: 'qris_1',
      packageName: 'com.bca.mybca.omni.android',
      title: 'Transaksi QRIS Berhasil',
      text: 'Pembayaran Rp68.000 di QRIS Bakmi GM 00412 berhasil.',
      timestamp: Date.now(),
    });
    expect(parsed?.merchant).toBe('Bakmi GM');
    expect(parsed?.amount).toBe(68000);
  });

  test('extracts Bank Jago pocket name without bleeding across title/text', () => {
    expect(extractJagoPocket('Uang keluar dari Kantong Belanja', 'Pembayaran Rp125.000')).toBe('Belanja');
    const parsed = parseNotification({
      id: 'jago_1',
      packageName: 'com.jago.digitalBanking',
      title: 'Uang keluar dari Kantong Belanja',
      text: 'Pembayaran Rp125.000 di Indomaret Point berhasil.',
      timestamp: Date.now(),
    });
    expect(parsed?.pocketName).toBe('Belanja');
    expect(parsed?.merchant).toBe('Indomaret Point');
  });

  test('reports accurate rejection reasons', () => {
    const now = Date.now();
    expect(
      parseNotificationWithReason({ id: '1', packageName: 'com.unknown', title: 'Hi', text: 'Rp10.000', timestamp: now }).reason
    ).toBe('ignored_package');
    expect(
      parseNotificationWithReason({ id: '2', packageName: 'com.gojek.app', title: 'Driver arrives', text: 'Your ride is here', timestamp: now }).reason
    ).toBe('superapp_not_wallet');
    expect(
      parseNotificationWithReason({ id: '3', packageName: 'com.gojek.gopay', title: 'Promo', text: 'Cashback hingga Rp50.000 klaim sekarang', timestamp: now }).reason
    ).toBe('promo');
    expect(
      parseNotificationWithReason({ id: '4', packageName: 'com.jago.digitalBanking', title: 'Info', text: 'Password berhasil diubah', timestamp: now }).reason
    ).toBe('no_amount');
    expect(
      parseNotificationWithReason({ id: '5', packageName: 'com.jago.digitalBanking', title: 'Info', text: 'Limit kamu Rp5.000.000', timestamp: now }).reason
    ).toBe('unknown_type');
    expect(
      parseNotificationWithReason({ id: '6', packageName: 'com.gojek.gopay', title: ' ', text: ' ', timestamp: now }).reason
    ).toBe('empty_text');
  });
});
