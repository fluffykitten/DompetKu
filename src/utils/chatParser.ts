import { Account, Category, TransactionType } from '../types';

export interface ParsedChatTransactionItem {
  type: TransactionType;
  amount: number;
  note: string;
  account: Account | null;
  suggestedCategoryName: string;
  matchedCategoryId?: number | null;
  matchedCategoryLabel?: string | null;
  date: Date;
}

export type ChatIntent =
  | { kind: 'query_balance'; account?: Account }
  | { kind: 'query_monthly'; filterType?: 'income' | 'expense' }
  | { kind: 'query_budget'; categoryQuery?: string }
  | { kind: 'transfer'; amount: number; fromAccount: Account; toAccount: Account; date: Date }
  | { kind: 'transactions'; items: ParsedChatTransactionItem[] }
  | { kind: 'unknown' };

const INCOME_KEYWORDS = [
  'gaji', 'salary', 'terima', 'dapat', 'bonus', 'freelance',
  'masuk', 'refund', 'cashback', 'received', 'income', 'pemasukan', 'jual', 'komisi',
];

const TRANSFER_KEYWORDS = ['transfer', 'tf', 'kirim', 'pindah', 'topup', 'top up'];

export function parseShorthandAmount(text: string): { amount: number; matched: string } | null {
  // 1) Shorthand with million / thousand suffix: 1.5jt, 1,5jt, 2juta, 25k, 25rb, 25ribu, 2m
  const suffixMatch = text.match(/(?:rp\.?\s*|idr\s*|\+\s*)?(\d+(?:[.,]\d+)?)\s*(juta|jt|m|ribu|rb|k)\b/i);
  if (suffixMatch) {
    const numStr = suffixMatch[1].replace(',', '.');
    const unit = suffixMatch[2].toLowerCase();
    const base = parseFloat(numStr);
    if (Number.isFinite(base) && base > 0) {
      const multiplier = unit === 'juta' || unit === 'jt' || unit === 'm' ? 1_000_000 : 1_000;
      return { amount: Math.round(base * multiplier), matched: suffixMatch[0] };
    }
  }

  // 2) Explicit Rp/IDR prefix: Rp25.000, Rp 1.250.000, IDR 50000
  const rpMatch = text.match(/(?:rp\.?|idr)\s*([\d.,]+)/i);
  if (rpMatch) {
    const normalized = normalizeNumberToken(rpMatch[1]);
    if (normalized !== null) {
      return { amount: normalized, matched: rpMatch[0] };
    }
  }

  // 3) Plain number with optional separators: 25.000, 50,000, 50000
  const plainMatch = text.match(/\+?\s*(\d{1,3}(?:[.,]\d{3})+|\d{3,})\b/);
  if (plainMatch) {
    const normalized = normalizeNumberToken(plainMatch[1]);
    if (normalized !== null) {
      return { amount: normalized, matched: plainMatch[0] };
    }
  }

  return null;
}

function normalizeNumberToken(raw: string): number | null {
  const cleaned = raw.trim().replace(/[.,]+$/, '');
  if (!cleaned) return null;

  const hasDot = cleaned.includes('.');
  const hasComma = cleaned.includes(',');
  let normalized: string;

  if (hasDot && hasComma) {
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      normalized = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      normalized = cleaned.replace(/,/g, '');
    }
  } else if (hasComma) {
    const parts = cleaned.split(',');
    normalized = parts.length > 2 || parts[parts.length - 1].length === 3
      ? cleaned.replace(/,/g, '')
      : cleaned.replace(',', '.');
  } else if (hasDot) {
    const parts = cleaned.split('.');
    normalized = parts.length > 2 || parts[parts.length - 1].length === 3
      ? cleaned.replace(/\./g, '')
      : cleaned;
  } else {
    normalized = cleaned;
  }

  const num = Number(normalized);
  return Number.isFinite(num) && num > 0 ? num : null;
}

function extractRelativeDate(textLower: string): { date: Date; matchedToken: string | null } {
  const now = new Date();
  if (/\b(kemarin|yesterday)\b/i.test(textLower)) {
    const d = new Date(now);
    d.setDate(d.getDate() - 1);
    return { date: d, matchedToken: 'kemarin|yesterday' };
  }
  if (/\b(hari ini|today)\b/i.test(textLower)) {
    return { date: now, matchedToken: 'hari ini|today' };
  }
  return { date: now, matchedToken: null };
}

function matchAccount(textLower: string, accounts: Account[]): Account | null {
  // Prefer longer names first to avoid partial shadowing
  const sorted = [...accounts].sort((a, b) => b.name.length - a.name.length);
  for (const acc of sorted) {
    const nameLower = acc.name.toLowerCase();
    const escaped = nameLower.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp(`\\b${escaped}\\b`, 'i').test(textLower)) {
      return acc;
    }
  }
  return null;
}

function suggestCategoryName(type: TransactionType, textLower: string, _categories: Category[]): string {
  if (type === 'income') {
    if (/\b(gaji|salary|payroll)\b/.test(textLower)) return 'Gaji';
    if (/\b(freelance|project|proyek)\b/.test(textLower)) return 'Freelance';
    if (/\b(invest|dividen|saham|reksadana)\b/.test(textLower)) return 'Investasi';
    if (/\b(bonus|cashback|thr|hadiah)\b/.test(textLower)) return 'Bonus';
    return 'Lainnya';
  }

  if (/\b(kopi|coffee|makan|lunch|dinner|sarapan|breakfast|nasi|bakso|mie|ayam|soto|gofood|shopeefood|grabfood|cafe|resto|boba|teh|minum|snack|jajan|warung|starbucks|kenangan|fore|kfc|mcd|mixue)\b/.test(textLower)) {
    return 'Makanan';
  }
  if (/\b(parkir|bensin|pertamina|shell|spbu|tol|goride|gocar|grab|taxi|taksi|ojol|ojek|kereta|kai|mrt|krl|transjakarta|bus|tiket|travel|transport)\b/.test(textLower)) {
    return 'Transport';
  }
  if (/\b(belanja|beli|shop|shopee|tokopedia|lazada|alfamart|indomaret|superindo|mall|baju|sepatu|groceries|mart)\b/.test(textLower)) {
    return 'Belanja';
  }
  if (/\b(tagihan|listrik|pln|pdam|air|wifi|internet|indihome|biznet|pulsa|paket|data|bpjs|kos|sewa|cicilan|bill)\b/.test(textLower)) {
    return 'Tagihan';
  }
  if (/\b(netflix|spotify|youtube|disney|bioskop|cgv|xxi|game|steam|hiburan|nonton|cinema)\b/.test(textLower)) {
    return 'Hiburan';
  }
  if (/\b(obat|apotek|dokter|klinik|rs|rumah sakit|halodoc|vitamin|kesehatan|health)\b/.test(textLower)) {
    return 'Kesehatan';
  }
  if (/\b(buku|kursus|kuliah|sekolah|spp|les|pendidikan|education)\b/.test(textLower)) {
    return 'Pendidikan';
  }
  return 'Lainnya';
}

function splitMultiItems(raw: string): string[] {
  // Split on newlines, semicolons, or commas NOT followed by digits (so 1,5jt and 50,000 stay intact)
  return raw
    .split(/\n|;|,(?!\d)/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function formatCategoryLabel(cat: Category, allCategories: Category[]): string {
  if (cat.parent_name) return `${cat.parent_name} › ${cat.name}`;
  if (cat.parent_id != null) {
    const parent = allCategories.find((c) => c.id === cat.parent_id);
    if (parent) return `${parent.name} › ${cat.name}`;
  }
  return cat.name;
}

function matchExplicitOrSmartCategory(
  rawSeg: string,
  type: TransactionType,
  categories: Category[]
): { category: Category | null; strippedToken: string | null } {
  const ofType = categories.filter((c) => c.type === type);
  if (ofType.length === 0) return { category: null, strippedToken: null };

  // 1) Explicit "parent/sub" syntax (e.g. "tagihan/listrik 200k")
  const slashMatch = rawSeg.match(/([A-Za-z0-9_]+)\/([A-Za-z0-9_]+)/);
  if (slashMatch) {
    const parentLower = slashMatch[1].toLowerCase();
    const subLower = slashMatch[2].toLowerCase();
    const found = ofType.find((c) => {
      if (c.name.toLowerCase() !== subLower) return false;
      if (c.parent_name && c.parent_name.toLowerCase() === parentLower) return true;
      if (c.parent_id != null) {
        const p = ofType.find((x) => x.id === c.parent_id);
        return p ? p.name.toLowerCase() === parentLower : false;
      }
      return false;
    });
    if (found) return { category: found, strippedToken: slashMatch[0] };
  }

  // 2) Explicit "#tag" syntax (e.g. "#listrik 200k")
  const hashMatch = rawSeg.match(/#([A-Za-z0-9_]+)/);
  if (hashMatch) {
    const tagLower = hashMatch[1].toLowerCase();
    // Prefer subcategories over parents if names collide
    const subHit = ofType.find((c) => c.parent_id != null && c.name.toLowerCase() === tagLower);
    if (subHit) return { category: subHit, strippedToken: hashMatch[0] };
    const parentHit = ofType.find((c) => c.name.toLowerCase() === tagLower);
    if (parentHit) return { category: parentHit, strippedToken: hashMatch[0] };
  }

  // 3) Smart auto-match: prefer subcategories first, longer names first
  const segLower = rawSeg.toLowerCase();
  const ordered = [...ofType].sort((a, b) => {
    const aSub = a.parent_id != null ? 1 : 0;
    const bSub = b.parent_id != null ? 1 : 0;
    if (aSub !== bSub) return bSub - aSub;
    return b.name.length - a.name.length;
  });

  for (const cat of ordered) {
    const nameLower = cat.name.toLowerCase();
    if (nameLower.length < 2) continue;
    if (new RegExp(`\\b${escapeRegex(nameLower)}\\b`, 'i').test(segLower)) {
      return { category: cat, strippedToken: null };
    }
  }

  return { category: null, strippedToken: null };
}

function cleanNote(
  raw: string,
  matchedAmount: string,
  matchedAccount: Account | null,
  strippedCategoryToken?: string | null
): string {
  let note = raw.replace(matchedAmount, ' ');
  if (strippedCategoryToken) {
    note = note.replace(strippedCategoryToken, ' ');
  }
  if (matchedAccount) {
    const escaped = escapeRegex(matchedAccount.name);
    note = note.replace(new RegExp(`\\b(?:pakai|via|pake|dengan|dari|ke|at|from|to|using|with)?\\s*${escaped}\\b`, 'gi'), ' ');
  }
  note = note
    .replace(/\b(kemarin|yesterday|hari ini|today|rp\.?|idr)\b/gi, ' ')
    .replace(/^[+\-\s,:;!?]+|[+\-\s,:;!?]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return note;
}

export function parseChatIntent(
  rawText: string,
  accounts: Account[],
  categories: Category[]
): ChatIntent {
  const trimmed = rawText.trim();
  if (!trimmed) return { kind: 'unknown' };
  const lower = trimmed.toLowerCase();

  // 1) Quick Balance Query (only when no amount present)
  const amountProbe = parseShorthandAmount(trimmed);
  if (!amountProbe && /\b(saldo|balance|uang|duit|total saldo)\b/i.test(lower)) {
    const acc = matchAccount(lower, accounts);
    return { kind: 'query_balance', account: acc || undefined };
  }

  // 2) Quick Budget Query (only when no amount present)
  if (!amountProbe && /\b(budget|anggaran|sisa)\b/i.test(lower)) {
    const cleaned = lower
      .replace(/\b(cek|check|show|lihat|status|sisa|budget|anggaran|bulan ini|this month|remaining|left|how much|berapa|yang)\b/gi, ' ')
      .replace(/[?!.,#]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return { kind: 'query_budget', categoryQuery: cleaned || undefined };
  }

  // 3) Quick Monthly Summary Query (only when no amount present)
  if (!amountProbe && /\b(bulan ini|this month|pengeluaran|pemasukan|spending|ringkasan|summary)\b/i.test(lower)) {
    let filterType: 'income' | 'expense' | undefined;
    if (/\b(pengeluaran|spending|expense|keluar)\b/i.test(lower) && !/\b(pemasukan|income|masuk)\b/i.test(lower)) {
      filterType = 'expense';
    } else if (/\b(pemasukan|income|masuk)\b/i.test(lower) && !/\b(pengeluaran|spending|expense|keluar)\b/i.test(lower)) {
      filterType = 'income';
    }
    return { kind: 'query_monthly', filterType };
  }

  // 3) Transfer intent: e.g. "transfer 200k mandiri ke gopay"
  if (amountProbe && TRANSFER_KEYWORDS.some((kw) => new RegExp(`\\b${kw}\\b`, 'i').test(lower))) {
    const splitDir = lower.match(/\b(?:dari|from)?\s*(.+?)\s+\b(?:ke|to)\b\s+(.+)$/i);
    if (splitDir) {
      const fromAcc = matchAccount(splitDir[1], accounts);
      const toAcc = matchAccount(splitDir[2], accounts);
      if (fromAcc && toAcc && fromAcc.id !== toAcc.id) {
        const { date } = extractRelativeDate(lower);
        return {
          kind: 'transfer',
          amount: amountProbe.amount,
          fromAccount: fromAcc,
          toAccount: toAcc,
          date,
        };
      }
    }
  }

  // 4) Single or multi-item transactions
  const segments = splitMultiItems(trimmed);
  const items: ParsedChatTransactionItem[] = [];

  for (const seg of segments) {
    const amt = parseShorthandAmount(seg);
    if (!amt) continue;

    const segLower = seg.toLowerCase();
    const isIncome =
      seg.trim().startsWith('+') ||
      INCOME_KEYWORDS.some((kw) => new RegExp(`\\b${kw}\\b`, 'i').test(segLower));
    const type: TransactionType = isIncome ? 'income' : 'expense';
    const account = matchAccount(segLower, accounts);
    const { date } = extractRelativeDate(segLower);
    const { category: matchedCat, strippedToken } = matchExplicitOrSmartCategory(seg, type, categories);
    const note =
      cleanNote(seg, amt.matched, account, strippedToken) ||
      (matchedCat ? matchedCat.name : type === 'income' ? 'Pemasukan' : 'Pengeluaran');
    const suggestedCategoryName = suggestCategoryName(type, segLower, categories);

    items.push({
      type,
      amount: amt.amount,
      note,
      account,
      suggestedCategoryName,
      matchedCategoryId: matchedCat?.id ?? null,
      matchedCategoryLabel: matchedCat ? formatCategoryLabel(matchedCat, categories) : null,
      date,
    });
  }

  if (items.length > 0) {
    return { kind: 'transactions', items };
  }

  return { kind: 'unknown' };
}
