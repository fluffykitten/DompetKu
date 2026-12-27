import { parseChatIntent, parseShorthandAmount } from '../utils/chatParser';
import { Account, Category } from '../types';

const accounts: Account[] = [
  { id: 1, name: 'Cash', type: 'cash', balance: 500000, icon: 'cash', color: '#10B981', is_default: 1 },
  { id: 2, name: 'GoPay', type: 'ewallet', balance: 250000, icon: 'wallet', color: '#00AED6', is_default: 0 },
  { id: 3, name: 'Bank Jago', type: 'bank', balance: 5000000, icon: 'bank', color: '#F59E0B', is_default: 0 },
];

const categories: Category[] = [
  { id: 10, name: 'Makanan', type: 'expense', icon: 'food', color: '#EF4444', is_default: 1, parent_id: null },
  { id: 11, name: 'Jajan', type: 'expense', icon: 'cookie', color: '#F59E0B', is_default: 0, parent_id: 10, parent_name: 'Makanan' },
  { id: 12, name: 'Kesehatan', type: 'expense', icon: 'heart', color: '#EC4899', is_default: 1, parent_id: null },
  { id: 13, name: 'Belanja', type: 'expense', icon: 'cart', color: '#6366F1', is_default: 1, parent_id: null },
  { id: 20, name: 'Gaji', type: 'income', icon: 'cash', color: '#10B981', is_default: 1, parent_id: null },
];

describe('chatParser — shorthand amounts & math', () => {
  test('parses shorthand suffixes and explicit Rp', () => {
    expect(parseShorthandAmount('kopi 25k')?.amount).toBe(25000);
    expect(parseShorthandAmount('gaji 1.5jt')?.amount).toBe(1500000);
    expect(parseShorthandAmount('gaji 1,5jt')?.amount).toBe(1500000);
    expect(parseShorthandAmount('bayar Rp50.000')?.amount).toBe(50000);
    expect(parseShorthandAmount('makan 35000')?.amount).toBe(35000);
  });

  test('parses split-bill, multiply, add, and subtract', () => {
    expect(parseShorthandAmount('makan 150k / 3')?.amount).toBe(50000);
    expect(parseShorthandAmount('bensin 2x 15k')?.amount).toBe(30000);
    expect(parseShorthandAmount('kopi 28k + 5k')?.amount).toBe(33000);
    expect(parseShorthandAmount('voucher 50k - 10k')?.amount).toBe(40000);
  });

  test('does not misparse dates as math', () => {
    expect(parseShorthandAmount('kopi 28k - 2 hari lalu')?.amount).toBe(28000);
    expect(parseShorthandAmount('makan 15/12 40k')?.amount).toBe(40000);
  });
});

describe('chatParser — dates & note cleaning', () => {
  test('strips plain-word matched category when other note words remain', () => {
    const res = parseChatIntent('5k kesehatan obat flu', accounts, categories);
    expect(res.kind).toBe('transactions');
    if (res.kind === 'transactions') {
      expect(res.items[0].matchedCategoryLabel).toBe('Kesehatan');
      expect(res.items[0].note).toBe('obat flu');
    }
  });

  test('falls back to category name when no other words remain', () => {
    const res = parseChatIntent('5k kesehatan', accounts, categories);
    expect(res.kind).toBe('transactions');
    if (res.kind === 'transactions') {
      expect(res.items[0].matchedCategoryLabel).toBe('Kesehatan');
      expect(res.items[0].note).toBe('Kesehatan');
    }
  });

  test('parses relative dates and explicit dates', () => {
    const daysAgo = parseChatIntent('kopi 28k 2 hari lalu', accounts, categories);
    expect(daysAgo.kind).toBe('transactions');
    if (daysAgo.kind === 'transactions') {
      expect(Math.round((Date.now() - daysAgo.items[0].date.getTime()) / 86400000)).toBe(2);
      expect(daysAgo.items[0].note).toBe('kopi');
    }

    const tgl = parseChatIntent('makan 40k tgl 15', accounts, categories);
    expect(tgl.kind).toBe('transactions');
    if (tgl.kind === 'transactions') {
      expect(tgl.items[0].date.getDate()).toBe(15);
    }

    const des = parseChatIntent('buku 90k 15 des', accounts, categories);
    expect(des.kind).toBe('transactions');
    if (des.kind === 'transactions') {
      expect(des.items[0].date.getMonth()).toBe(11);
      expect(des.items[0].date.getDate()).toBe(15);
      expect(des.items[0].note).toBe('buku');
    }
  });
});

describe('chatParser — transfers, follow-ups & queries', () => {
  test('parses forward transfer and unique short account name', () => {
    const res = parseChatIntent('transfer 200k jago ke gopay kemarin', accounts, categories);
    expect(res.kind).toBe('transfer');
    if (res.kind === 'transfer') {
      expect(res.fromAccount.name).toBe('Bank Jago');
      expect(res.toAccount.name).toBe('GoPay');
      expect(res.amount).toBe(200000);
      expect(Math.round((Date.now() - res.date.getTime()) / 86400000)).toBe(1);
    }
  });

  test('parses reverse top-up phrasing as transfer', () => {
    const res = parseChatIntent('top up gopay 100k dari jago', accounts, categories);
    expect(res.kind).toBe('transfer');
    if (res.kind === 'transfer') {
      expect(res.fromAccount.name).toBe('Bank Jago');
      expect(res.toAccount.name).toBe('GoPay');
      expect(res.amount).toBe(100000);
    }
  });

  test('parses follow-up edits and undo', () => {
    expect(parseChatIntent('eh 32k', accounts, categories)).toEqual({ kind: 'followup_edit', amount: 32000 });
    expect(parseChatIntent('undo', accounts, categories)).toEqual({ kind: 'followup_undo' });
    const walletEdit = parseChatIntent('pakai gopay', accounts, categories);
    expect(walletEdit.kind).toBe('followup_edit');
    if (walletEdit.kind === 'followup_edit') expect(walletEdit.account?.id).toBe(2);

    const catEdit = parseChatIntent('kategori jajan', accounts, categories);
    expect(catEdit.kind).toBe('followup_edit');
    if (catEdit.kind === 'followup_edit') {
      expect(catEdit.categoryId).toBe(11);
      expect(catEdit.categoryQuery).toBe('jajan');
    }
  });

  test('parses category spending (including belanja/jajan) and month comparison', () => {
    expect(parseChatIntent('berapa belanja bulan ini?', accounts, categories)).toEqual({
      kind: 'query_category_spending',
      query: 'belanja',
      period: 'month',
    });
    expect(parseChatIntent('total jajan minggu ini', accounts, categories)).toEqual({
      kind: 'query_category_spending',
      query: 'jajan',
      period: 'week',
    });
    expect(parseChatIntent('banding bulan lalu', accounts, categories)).toEqual({
      kind: 'query_compare_months',
    });
  });
});
