import { RawNotificationPayload, SyncProvider, TransactionType } from '../types';
import { toLocalISOString } from './dateUtils';

export interface ProviderMetadata {
  id: SyncProvider;
  label: string;
  color: string;
  icon: string;
  packages: string[];
  accountMatchKeywords: string[];
}

export const SUPPORTED_PROVIDERS: Record<SyncProvider, ProviderMetadata> = {
  gopay: {
    id: 'gopay',
    label: 'GoPay',
    color: '#00AED6',
    icon: 'wallet',
    packages: ['com.gojek.gopay', 'com.gojek.app'],
    accountMatchKeywords: ['gopay', 'gojek'],
  },
  shopeepay: {
    id: 'shopeepay',
    label: 'ShopeePay',
    color: '#EE4D2D',
    icon: 'shopping',
    packages: ['com.shopeepay.id', 'com.shopee.id'],
    accountMatchKeywords: ['shopeepay', 'shopee', 'spay'],
  },
  livin: {
    id: 'livin',
    label: "Livin' Mandiri",
    color: '#003D79',
    icon: 'bank',
    packages: ['id.bmri.livin'],
    accountMatchKeywords: ['livin', 'mandiri'],
  },
  jago: {
    id: 'jago',
    label: 'Bank Jago / Syariah',
    color: '#F59E0B',
    icon: 'bank',
    packages: ['com.jago.digitalBanking'],
    accountMatchKeywords: ['jago', 'syariah'],
  },
  bca: {
    id: 'bca',
    label: 'BCA (myBCA / m-BCA)',
    color: '#0060AF',
    icon: 'bank',
    packages: ['com.bca.mybca.omni.android', 'com.bca'],
    accountMatchKeywords: ['bca', 'mybca', 'm-bca'],
  },
  dana: {
    id: 'dana',
    label: 'DANA',
    color: '#118EEA',
    icon: 'wallet',
    packages: ['id.dana'],
    accountMatchKeywords: ['dana'],
  },
  ovo: {
    id: 'ovo',
    label: 'OVO',
    color: '#4C3494',
    icon: 'wallet',
    packages: ['ovo.id'],
    accountMatchKeywords: ['ovo'],
  },
  seabank: {
    id: 'seabank',
    label: 'SeaBank',
    color: '#FF6600',
    icon: 'bank',
    packages: ['id.co.bankbkemobile.digitalbank'],
    accountMatchKeywords: ['seabank', 'sea bank'],
  },
  brimo: {
    id: 'brimo',
    label: 'BRImo',
    color: '#00529C',
    icon: 'bank',
    packages: ['id.co.bri.brimo'],
    accountMatchKeywords: ['bri', 'brimo'],
  },
  wondr: {
    id: 'wondr',
    label: 'wondr by BNI',
    color: '#F15A22',
    icon: 'bank',
    packages: ['id.bni.wondr', 'src.com.bni'],
    accountMatchKeywords: ['bni', 'wondr'],
  },
};

export const PROVIDER_LIST: ProviderMetadata[] = [
  SUPPORTED_PROVIDERS.gopay,
  SUPPORTED_PROVIDERS.shopeepay,
  SUPPORTED_PROVIDERS.livin,
  SUPPORTED_PROVIDERS.jago,
  SUPPORTED_PROVIDERS.bca,
  SUPPORTED_PROVIDERS.dana,
  SUPPORTED_PROVIDERS.ovo,
  SUPPORTED_PROVIDERS.seabank,
  SUPPORTED_PROVIDERS.brimo,
  SUPPORTED_PROVIDERS.wondr,
];

const SUPER_APP_PACKAGES = new Set(['com.gojek.app', 'com.shopee.id']);

const SUPER_APP_WALLET_KEYWORDS = [
  'gopay',
  'shopeepay',
  'spay',
  'qris',
  'pembayaran',
  'bayar',
  'transfer',
  'top up',
  'topup',
  'isi saldo',
  'terima',
  'saldo',
  'refund',
  'pengembalian dana',
  'paid',
  'received',
];

const PROMO_PATTERNS = [
  'cashback hingga',
  'diskon hingga',
  'diskon s.d',
  'voucher',
  'kode promo',
  'flash sale',
  'gratis ongkir',
  'klaim sekarang',
  'serbu',
  'jangan lewatkan',
  'penawaran spesial',
  'promo menarik',
  'promo spesial',
  'promo hari ini',
  'kupon',
  'berburu',
  'checkout sekarang',
  'belanja sekarang',
  'nikmati diskon',
  'cashback s.d',
];

const CONFIRMED_TX_KEYWORDS = [
  'berhasil',
  'sukses',
  'transaksi berhasil',
  'pembayaran berhasil',
  'transfer berhasil',
  'dana masuk',
  'terima dana',
  'paid',
  'received',
  'pengembalian dana',
  'refund berhasil',
  'uang masuk',
  'uang keluar',
  'money in',
  'money out',
  'transaksi keluar',
];

const INCOME_KEYWORDS = [
  'dana masuk',
  'transfer masuk',
  'uang masuk',
  'money in',
  'bagi hasil',
  'terima dana',
  'menerima',
  'diterima',
  'terima saldo',
  'top up berhasil',
  'topup berhasil',
  'isi saldo berhasil',
  'pengembalian dana',
  'refund',
  'cashback masuk',
  'kredit',
  'credit',
  'masuk sebesar',
  'received',
  'you received',
  'topped up',
  'kamu menerima',
  'anda menerima',
  'saldo bertambah',
];

const EXPENSE_KEYWORDS = [
  'pembayaran berhasil',
  'pembayaran',
  'berhasil bayar',
  'kamu bayar',
  'anda bayar',
  'bayar',
  'membayar',
  'uang keluar',
  'money out',
  'transaksi keluar',
  'transfer ke',
  'transfer berhasil',
  'kirim ke',
  'transaksi berhasil',
  'pembelian',
  'tarik tunai',
  'debit',
  'qris',
  'dipotong',
  'keluar sebesar',
  'paid',
  'you paid',
  'sent',
  'berhasil mengirim',
  'telah dibayar',
];

export interface ParsedTransactionNotification {
  source_app: SyncProvider;
  package_name: string;
  type: TransactionType;
  amount: number;
  merchant: string;
  suggestedCategoryName: string;
  pocketName?: string | null;
  isTransferLike?: boolean;
  date: string;
  raw_title: string;
  raw_text: string;
  notif_hash: string;
}

export function detectProvider(packageName: string): SyncProvider | null {
  for (const meta of PROVIDER_LIST) {
    if (meta.packages.includes(packageName)) {
      return meta.id;
    }
  }
  return null;
}

export function extractRupiahAmount(text: string): number | null {
  const match = text.match(/(?:rp\.?|idr)\s*([\d.,]+)/i);
  if (!match) return null;

  let raw = match[1].trim().replace(/[.,]+$/, '');
  if (!raw) return null;

  const hasDot = raw.includes('.');
  const hasComma = raw.includes(',');

  let normalized: string;
  if (hasDot && hasComma) {
    const lastDot = raw.lastIndexOf('.');
    const lastComma = raw.lastIndexOf(',');
    if (lastComma > lastDot) {
      // Indonesian style: 1.250.000,00
      normalized = raw.replace(/\./g, '').replace(',', '.');
    } else {
      // US style: 1,250,000.00
      normalized = raw.replace(/,/g, '');
    }
  } else if (hasComma) {
    const parts = raw.split(',');
    const lastPart = parts[parts.length - 1];
    if (parts.length > 2 || lastPart.length === 3) {
      // Thousands separator: 50,000 or 1,250,000
      normalized = raw.replace(/,/g, '');
    } else {
      // Decimal separator: 15000,50
      normalized = raw.replace(',', '.');
    }
  } else if (hasDot) {
    const parts = raw.split('.');
    const lastPart = parts[parts.length - 1];
    if (parts.length > 2 || lastPart.length === 3) {
      // Thousands separator: 15.000 or 1.250.000
      normalized = raw.replace(/\./g, '');
    } else {
      // Decimal separator: 15000.50
      normalized = raw;
    }
  } else {
    normalized = raw;
  }

  const value = Number(normalized);
  if (!Number.isFinite(value) || value <= 0) return null;
  return value;
}

export function isPromoNotification(combinedLower: string): boolean {
  const matchesPromo = PROMO_PATTERNS.some((p) => combinedLower.includes(p));
  if (!matchesPromo) return false;
  const hasConfirmedTx = CONFIRMED_TX_KEYWORDS.some((k) => combinedLower.includes(k));
  return !hasConfirmedTx;
}

function classifyTransactionType(combinedLower: string): TransactionType | null {
  const isIncome = INCOME_KEYWORDS.some((k) => combinedLower.includes(k));
  const isExpense = EXPENSE_KEYWORDS.some((k) => combinedLower.includes(k));

  if (!isIncome && !isExpense) return null;

  // Prefer explicit income signals such as "dana masuk", "refund", "top up berhasil", "transfer masuk"
  const strongIncome = [
    'dana masuk',
    'transfer masuk',
    'uang masuk',
    'money in',
    'bagi hasil',
    'terima dana',
    'menerima',
    'diterima',
    'terima saldo',
    'top up berhasil',
    'topup berhasil',
    'isi saldo berhasil',
    'pengembalian dana',
    'refund',
    'cashback masuk',
    'kredit',
    'credit',
    'masuk sebesar',
    'received',
    'you received',
    'topped up',
    'saldo bertambah',
  ].some((k) => combinedLower.includes(k));

  if (strongIncome) return 'income';

  const strongExpense = [
    'transfer ke',
    'kirim ke',
    'uang keluar',
    'money out',
    'transaksi keluar',
    'pembayaran',
    'berhasil bayar',
    'kamu bayar',
    'anda bayar',
    'bayar',
    'membayar',
    'pembelian',
    'tarik tunai',
    'debit',
    'dipotong',
    'keluar sebesar',
    'paid',
    'you paid',
    'sent',
    'berhasil mengirim',
    'telah dibayar',
  ].some((k) => combinedLower.includes(k));

  if (strongExpense) return 'expense';
  return isIncome ? 'income' : 'expense';
}

function cleanMerchant(raw: string): string {
  return raw
    .replace(/^(?:qris|pt\.?|cv\.?|transaksi|pembayaran)\s+/i, '')
    .replace(/\s*(pada|tanggal|sebesar|dengan|melalui|via|menggunakan|pukul|jam|saldo|ref|id)\b.*$/i, '')
    .replace(/\s+\d{4,}\b.*$/, '')
    .replace(/[\s.,;:!?()\-]+$/g, '')
    .replace(/^[\s.,;:!?()\-]+/g, '')
    .trim()
    .slice(0, 60);
}

export function extractJagoPocket(title: string, text: string): string | null {
  const combined = `${title}\n${text}`;
  const patterns = [
    /\b(?:dari|ke)\s+Kantong\s+([^.,!\n]+?)(?=\s*(?:\b(?:sebesar|pembayaran|transaksi|rp\.?|idr|kamu|anda|menggunakan|via|dengan)\b|[.,!\n]|$))/i,
    /\bKantong\s+([^.,!\n]+?)(?=\s*(?:\b(?:sebesar|pembayaran|transaksi|rp\.?|idr|kamu|anda|menggunakan|via|dengan)\b|[.,!\n]|$))/i,
    /\b(?:from|to)\s+([^.,!\n]+?)\s+Pocket\b/i,
  ];
  for (const regex of patterns) {
    const m = combined.match(regex);
    if (m && m[1]) {
      const cleaned = m[1]
        .replace(/\s*(sebesar|pembayaran|transaksi|kamu|anda|rp\.?|idr)\b.*$/i, '')
        .trim();
      if (cleaned.length >= 2) return cleaned;
    }
  }
  return null;
}

function extractMerchant(title: string, text: string, type: TransactionType): string {
  const combined = `${text} ${title}`;

  const fromPattern =
    /\b(?:dari|from)\s+([A-Za-z0-9&'.\- ]{2,50}?)(?=\s*(?:\b(?:ke|to)\b|sebesar|pada|tanggal|via|dengan|menggunakan|rp\.?|idr|berhasil|sukses|[.,!]|$))/i;
  const atPattern =
    /\b(?:di|at)\s+([A-Za-z0-9&'.\- ]{2,50}?)(?=\s*(?:sebesar|pada|tanggal|via|dengan|menggunakan|rp\.?|idr|berhasil|sukses|[.,!]|$))/i;
  const toPattern =
    /\b(?:ke|to)\s+([A-Za-z0-9&'.\- ]{2,50}?)(?=\s*(?:sebesar|pada|tanggal|via|dengan|menggunakan|rp\.?|idr|berhasil|sukses|[.,!]|$))/i;

  const patterns =
    type === 'income'
      ? [fromPattern, atPattern, toPattern]
      : [atPattern, toPattern, fromPattern];

  for (const regex of patterns) {
    const m = combined.match(regex);
    if (m && m[1]) {
      const candidate = cleanMerchant(m[1]);
      if (candidate.length >= 2 && !/^(kamu|anda|saldo|gopay|shopeepay|livin|jago|bca|dana|ovo|seabank|brimo|wondr|bni|bri|qris)$/i.test(candidate)) {
        return candidate;
      }
    }
  }

  const fallback = title.trim() || text.trim();
  return fallback.slice(0, 60);
}

function suggestCategoryName(type: TransactionType, textLower: string): string {
  if (type === 'income') {
    if (textLower.includes('gaji') || textLower.includes('payroll') || textLower.includes('salary')) {
      return 'Gaji';
    }
    if (textLower.includes('bonus') || textLower.includes('cashback')) {
      return 'Bonus';
    }
    return 'Lainnya';
  }

  if (
    /\b(gofood|shopeefood|grabfood|kopi|coffee|starbucks|kenangan|fore|mcd|kfc|hokben|warung|resto|restoran|bakery|makan|food|cafe|boba|mixue|chatime)\b/.test(
      textLower
    )
  ) {
    return 'Makanan';
  }
  if (
    /\b(goride|gocar|grab|bluebird|transjakarta|mrt|krl|mrt|bensin|pertamina|shell|spbu|parkir|tol|traveloka|tiket|kai|kereta|transport)\b/.test(
      textLower
    )
  ) {
    return 'Transport';
  }
  if (
    /\b(shopee|tokopedia|lazada|blibli|alfamart|indomaret|superindo|hypermart|uniqlo|zara|mall|belanja|mart|store|shop)\b/.test(
      textLower
    )
  ) {
    return 'Belanja';
  }
  if (
    /\b(pln|listrik|pdam|air|bpjs|indihome|biznet|telkomsel|xl|indosat|tri|pulsa|paket data|tagihan|wifi|internet|cicilan)\b/.test(
      textLower
    )
  ) {
    return 'Tagihan';
  }
  if (
    /\b(netflix|spotify|youtube|disney|bioskop|cgv|xxi|steam|game|hiburan|cinema)\b/.test(
      textLower
    )
  ) {
    return 'Hiburan';
  }
  if (
    /\b(apotek|kimia farma|halodoc|rumah sakit|klinik|dokter|obat|kesehatan)\b/.test(
      textLower
    )
  ) {
    return 'Kesehatan';
  }

  return 'Lainnya';
}

export function buildNotificationHash(payload: RawNotificationPayload): string {
  if (payload.id) {
    return payload.id;
  }
  return `${payload.packageName}_${payload.timestamp}_${payload.title}_${payload.text}`;
}

export type NotificationParseReason =
  | 'parsed_ok'
  | 'ignored_package'
  | 'empty_text'
  | 'superapp_not_wallet'
  | 'promo'
  | 'no_amount'
  | 'unknown_type';

export function parseNotificationWithReason(
  payload: RawNotificationPayload
): { parsed: ParsedTransactionNotification | null; reason: NotificationParseReason } {
  const provider = detectProvider(payload.packageName);
  if (!provider) return { parsed: null, reason: 'ignored_package' };

  const title = (payload.title || '').trim();
  const text = (payload.text || '').trim();
  if (!title && !text) return { parsed: null, reason: 'empty_text' };

  const combined = `${title} ${text}`.trim();
  const combinedLower = combined.toLowerCase();

  // For super-apps, skip unrelated notifications (rides, shipping, chat, etc.)
  if (SUPER_APP_PACKAGES.has(payload.packageName)) {
    const isWalletRelated = SUPER_APP_WALLET_KEYWORDS.some((k) => combinedLower.includes(k));
    if (!isWalletRelated) return { parsed: null, reason: 'superapp_not_wallet' };
  }

  if (isPromoNotification(combinedLower)) return { parsed: null, reason: 'promo' };

  const amount = extractRupiahAmount(combined);
  if (!amount) return { parsed: null, reason: 'no_amount' };

  const type = classifyTransactionType(combinedLower);
  if (!type) return { parsed: null, reason: 'unknown_type' };

  const merchant = extractMerchant(title, text, type);
  const suggestedCategoryName = suggestCategoryName(type, combinedLower);
  const pocketName = provider === 'jago' ? extractJagoPocket(title, text) : null;
  const isTransferLike = /\b(transfer|kirim dana|top up|topup|isi saldo|pindah dana|uang masuk dari)\b/i.test(combinedLower);
  const ts = Number.isFinite(payload.timestamp) && payload.timestamp > 0
    ? payload.timestamp
    : Date.now();

  return {
    reason: 'parsed_ok',
    parsed: {
      source_app: provider,
      package_name: payload.packageName,
      type,
      amount,
      merchant,
      suggestedCategoryName,
      pocketName,
      isTransferLike,
      date: toLocalISOString(new Date(ts)),
      raw_title: title,
      raw_text: text,
      notif_hash: buildNotificationHash(payload),
    },
  };
}

export function parseNotification(
  payload: RawNotificationPayload
): ParsedTransactionNotification | null {
  return parseNotificationWithReason(payload).parsed;
}

export const SAMPLE_NOTIFICATIONS: Array<{
  label: string;
  provider: SyncProvider;
  type: TransactionType;
  packageName: string;
  title: string;
  text: string;
}> = [
  {
    label: 'GoPay QRIS (Expense)',
    provider: 'gopay',
    type: 'expense',
    packageName: 'com.gojek.gopay',
    title: 'Pembayaran QRIS berhasil',
    text: 'Kamu bayar Rp25.000 di Kopi Kenangan menggunakan GoPay.',
  },
  {
    label: 'GoPay Receive (Income)',
    provider: 'gopay',
    type: 'income',
    packageName: 'com.gojek.gopay',
    title: 'Kamu menerima saldo GoPay',
    text: 'Dana masuk sebesar Rp150.000 dari Budi Santoso.',
  },
  {
    label: 'ShopeePay (Expense)',
    provider: 'shopeepay',
    type: 'expense',
    packageName: 'com.shopeepay.id',
    title: 'Pembayaran ShopeePay Berhasil',
    text: 'Pembayaran sebesar Rp75.500 di Alfamart berhasil diproses.',
  },
  {
    label: 'ShopeePay Refund (Income)',
    provider: 'shopeepay',
    type: 'income',
    packageName: 'com.shopeepay.id',
    title: 'Pengembalian Dana ShopeePay',
    text: 'Refund sebesar Rp45.000 telah diterima ke saldo ShopeePay kamu.',
  },
  {
    label: "Livin' Mandiri (Expense)",
    provider: 'livin',
    type: 'expense',
    packageName: 'id.bmri.livin',
    title: "Livin' by Mandiri",
    text: 'Transaksi QRIS berhasil sebesar Rp120.000 di Superindo.',
  },
  {
    label: "Livin' Mandiri (Income)",
    provider: 'livin',
    type: 'income',
    packageName: 'id.bmri.livin',
    title: "Livin' by Mandiri",
    text: 'Transfer masuk sebesar Rp500.000 dari Andi Wijaya.',
  },
  {
    label: 'Bank Jago (Expense)',
    provider: 'jago',
    type: 'expense',
    packageName: 'com.jago.digitalBanking',
    title: 'Uang keluar dari Kantong Utama',
    text: 'Kamu baru saja membayar Rp45.000 di Starbucks menggunakan QRIS.',
  },
  {
    label: 'Jago Syariah (Income)',
    provider: 'jago',
    type: 'income',
    packageName: 'com.jago.digitalBanking',
    title: 'Uang masuk!',
    text: 'Kamu menerima Rp750.000 dari PT Nusantara ke Kantong Utama.',
  },
  {
    label: 'Jago Pocket (Expense)',
    provider: 'jago',
    type: 'expense',
    packageName: 'com.jago.digitalBanking',
    title: 'Uang keluar dari Kantong Belanja',
    text: 'Pembayaran Rp125.000 di Indomaret Point berhasil.',
  },
  {
    label: 'BCA / myBCA (Expense)',
    provider: 'bca',
    type: 'expense',
    packageName: 'com.bca.mybca.omni.android',
    title: 'Transaksi QRIS Berhasil',
    text: 'Pembayaran Rp68.000 di QRIS Bakmi GM 00412 berhasil.',
  },
  {
    label: 'DANA (Expense)',
    provider: 'dana',
    type: 'expense',
    packageName: 'id.dana',
    title: 'Pembayaran DANA Berhasil',
    text: 'Kamu bayar Rp32.000 di Fore Coffee menggunakan DANA.',
  },
  {
    label: 'OVO (Expense)',
    provider: 'ovo',
    type: 'expense',
    packageName: 'ovo.id',
    title: 'Transaksi OVO Berhasil',
    text: 'Pembayaran sebesar Rp54.000 di GrabFood berhasil.',
  },
  {
    label: 'SeaBank (Income)',
    provider: 'seabank',
    type: 'income',
    packageName: 'id.co.bankbkemobile.digitalbank',
    title: 'Dana Masuk SeaBank',
    text: 'Kamu menerima transfer masuk sebesar Rp300.000 dari Rani.',
  },
  {
    label: 'BRImo (Expense)',
    provider: 'brimo',
    type: 'expense',
    packageName: 'id.co.bri.brimo',
    title: 'Pembayaran BRImo Berhasil',
    text: 'Pembayaran QRIS berhasil sebesar Rp89.000 di Alfamidi.',
  },
  {
    label: 'wondr BNI (Expense)',
    provider: 'wondr',
    type: 'expense',
    packageName: 'id.bni.wondr',
    title: 'wondr by BNI',
    text: 'Transaksi berhasil Rp110.000 di Shell TB Simatupang.',
  },
];
