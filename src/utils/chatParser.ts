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
  | { kind: 'query_category_spending'; query: string; period: 'week' | 'month' }
  | { kind: 'query_compare_months' }
  | { kind: 'followup_undo' }
  | {
      kind: 'followup_edit';
      amount?: number;
      account?: Account;
      categoryId?: number;
      categoryLabel?: string;
      categoryQuery?: string;
      note?: string;
    }
  | { kind: 'transfer'; amount: number; fromAccount: Account; toAccount: Account; date: Date }
  | { kind: 'transactions'; items: ParsedChatTransactionItem[] }
  | { kind: 'unknown' };

const INCOME_KEYWORDS = [
  'gaji', 'salary', 'terima', 'dapat', 'bonus', 'freelance',
  'masuk', 'refund', 'cashback', 'received', 'income', 'pemasukan', 'jual', 'komisi',
];

const TRANSFER_KEYWORDS = ['transfer', 'tf', 'kirim', 'pindah', 'topup', 'top up', 'isi saldo', 'isi'];

const WEEKDAY_MAP: Record<string, number> = {
  minggu: 0, sunday: 0,
  senin: 1, monday: 1,
  selasa: 2, tuesday: 2,
  rabu: 3, wednesday: 3,
  kamis: 4, thursday: 4,
  jumat: 5, friday: 5,
  sabtu: 6, saturday: 6,
};

const MONTH_MAP: Record<string, number> = {
  jan: 0, january: 0, januari: 0,
  feb: 1, february: 1, februari: 1,
  mar: 2, march: 2, maret: 2,
  apr: 3, april: 3,
  mei: 4, may: 4,
  jun: 5, june: 5, juni: 5,
  jul: 6, july: 6, juli: 6,
  agu: 7, aug: 7, august: 7, agustus: 7,
  sep: 8, sept: 8, september: 8,
  okt: 9, oct: 9, october: 9, oktober: 9,
  nov: 10, november: 10,
  des: 11, dec: 11, december: 11, desember: 11,
};

function parseSingleNumber(raw: string): number | null {
  const m = raw.trim().match(/^(?:rp\.?\s*|idr\s*)?(\d+(?:[.,]\d+)?)\s*(juta|jt|m|ribu|rb|k)?$/i);
  if (m) {
    if (m[2]) {
      const base = parseFloat(m[1].replace(',', '.'));
      if (!Number.isFinite(base) || base <= 0) return null;
      const unit = m[2].toLowerCase();
      const mult = unit === 'juta' || unit === 'jt' || unit === 'm' ? 1_000_000 : 1_000;
      return Math.round(base * mult);
    }
    return normalizeNumberToken(m[1]);
  }
  return null;
}

const AMT_TOKEN_RE = `(?:rp\\.?\\s*|idr\\s*)?\\d+(?:[.,]\\d+)*(?:\\s*(?:juta|jt|m|ribu|rb|k))?`;

const HAS_UNIT_OR_CURRENCY_RE = /(?:juta|jt|m|ribu|rb|k|rp\.?|idr)/i;

export function parseShorthandAmount(text: string): { amount: number; matched: string } | null {
  // 0a) Split-bill / divide: "150k / 3", "150rb / 3", "150000 / 3" (ignore slash-dates like "15/12")
  const divMatch = text.match(new RegExp(`(${AMT_TOKEN_RE})\\s*\\/\\s*(\\d+(?:[.,]\\d+)?)\\b`, 'i'));
  if (divMatch) {
    const left = parseSingleNumber(divMatch[1]);
    const right = parseFloat(divMatch[2].replace(',', '.'));
    const leftIsMoney = HAS_UNIT_OR_CURRENCY_RE.test(divMatch[1]) || (left !== null && left >= 1000);
    if (left !== null && leftIsMoney && Number.isFinite(right) && right > 0 && right <= 100) {
      return { amount: Math.round(left / right), matched: divMatch[0] };
    }
  }

  // 0b) Multiply: "2x 15k", "2 x 15k", "15k * 2", "15k x 2"
  const mulLeftMatch = text.match(new RegExp(`\\b(\\d+(?:[.,]\\d+)?)\\s*[x*]\\s*(${AMT_TOKEN_RE})\\b`, 'i'));
  if (mulLeftMatch) {
    const qty = parseFloat(mulLeftMatch[1].replace(',', '.'));
    const unitAmt = parseSingleNumber(mulLeftMatch[2]);
    if (Number.isFinite(qty) && qty > 0 && qty <= 100 && unitAmt !== null) {
      return { amount: Math.round(qty * unitAmt), matched: mulLeftMatch[0] };
    }
  }
  const mulRightMatch = text.match(new RegExp(`(${AMT_TOKEN_RE})\\s*[x*]\\s*(\\d+(?:[.,]\\d+)?)\\b`, 'i'));
  if (mulRightMatch) {
    const unitAmt = parseSingleNumber(mulRightMatch[1]);
    const qty = parseFloat(mulRightMatch[2].replace(',', '.'));
    if (unitAmt !== null && Number.isFinite(qty) && qty > 0 && qty <= 100) {
      return { amount: Math.round(unitAmt * qty), matched: mulRightMatch[0] };
    }
  }

  // 0c) Add / Subtract: "28k + 5k", "50k - 10k" (require both sides to look like amounts, not "28k - 2 hari lalu")
  const addSubMatch = text.match(new RegExp(`(${AMT_TOKEN_RE})\\s*([+-])\\s*(${AMT_TOKEN_RE})\\b`, 'i'));
  if (addSubMatch) {
    const left = parseSingleNumber(addSubMatch[1]);
    const right = parseSingleNumber(addSubMatch[3]);
    const leftIsMoney = HAS_UNIT_OR_CURRENCY_RE.test(addSubMatch[1]) || (left !== null && left >= 100);
    const rightIsMoney = HAS_UNIT_OR_CURRENCY_RE.test(addSubMatch[3]) || (right !== null && right >= 100);
    if (left !== null && right !== null && leftIsMoney && rightIsMoney) {
      const result = addSubMatch[2] === '+' ? left + right : left - right;
      if (result > 0) {
        return { amount: Math.round(result), matched: addSubMatch[0] };
      }
    }
  }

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

function extractRelativeDate(text: string): { date: Date; matchedToken: string | null } {
  const now = new Date();

  // "kemarin" / "yesterday"
  const yesterdayMatch = text.match(/\b(kemarin|yesterday)\b/i);
  if (yesterdayMatch) {
    const d = new Date(now);
    d.setDate(d.getDate() - 1);
    return { date: d, matchedToken: yesterdayMatch[0] };
  }

  // "hari ini" / "today"
  const todayMatch = text.match(/\b(hari ini|today)\b/i);
  if (todayMatch) {
    return { date: now, matchedToken: todayMatch[0] };
  }

  // "2 hari lalu" / "3 days ago"
  const daysAgoMatch = text.match(/\b(\d+)\s*(?:hari\s+(?:yang\s+|yg\s+)?lalu|days?\s+ago)\b/i);
  if (daysAgoMatch) {
    const days = parseInt(daysAgoMatch[1], 10);
    if (Number.isFinite(days) && days > 0 && days <= 365) {
      const d = new Date(now);
      d.setDate(d.getDate() - days);
      return { date: d, matchedToken: daysAgoMatch[0] };
    }
  }

  // "senin lalu" / "last monday"
  const idWeekday = text.match(/\b(senin|selasa|rabu|kamis|jumat|sabtu|minggu)\s+lalu\b/i);
  const enWeekday = text.match(/\blast\s+(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i);
  const wkMatch = idWeekday || enWeekday;
  if (wkMatch) {
    const targetDay = WEEKDAY_MAP[wkMatch[1].toLowerCase()];
    if (targetDay !== undefined) {
      const d = new Date(now);
      let diff = d.getDay() - targetDay;
      if (diff <= 0) diff += 7;
      d.setDate(d.getDate() - diff);
      return { date: d, matchedToken: wkMatch[0] };
    }
  }

  // "15 des" / "15 december" / "5 jan"
  const dayMonthMatch = text.match(
    /\b(\d{1,2})\s+(jan(?:uari|uary)?|feb(?:ruari|ruary)?|mar(?:et|ch)?|apr(?:il)?|mei|may|jun(?:i|e)?|jul(?:i|y)?|agu(?:stus)?|aug(?:ust)?|sep(?:t|tember)?|okt(?:ober)?|oct(?:ober)?|nov(?:ember)?|des(?:ember)?|dec(?:ember)?)\b/i
  );
  if (dayMonthMatch) {
    const day = parseInt(dayMonthMatch[1], 10);
    const monthKey = dayMonthMatch[2].toLowerCase().slice(0, 3);
    const monthIdx = MONTH_MAP[dayMonthMatch[2].toLowerCase()] ?? MONTH_MAP[monthKey];
    if (day >= 1 && day <= 31 && monthIdx !== undefined) {
      const d = new Date(now.getFullYear(), monthIdx, day, now.getHours(), now.getMinutes());
      if (!Number.isNaN(d.getTime())) {
        return { date: d, matchedToken: dayMonthMatch[0] };
      }
    }
  }

  // "tgl 15" / "tanggal 15"
  const tglMatch = text.match(/\b(?:tgl\.?|tanggal)\s*(\d{1,2})\b/i);
  if (tglMatch) {
    const day = parseInt(tglMatch[1], 10);
    if (day >= 1 && day <= 31) {
      const d = new Date(now.getFullYear(), now.getMonth(), day, now.getHours(), now.getMinutes());
      if (day > now.getDate()) {
        d.setMonth(d.getMonth() - 1);
      }
      if (!Number.isNaN(d.getTime())) {
        return { date: d, matchedToken: tglMatch[0] };
      }
    }
  }

  return { date: now, matchedToken: null };
}

const GENERIC_ACCOUNT_TOKENS = new Set(['bank', 'akun', 'dompet', 'wallet', 'tabungan', 'card', 'kartu', 'utama', 'main']);

function matchAccount(textLower: string, accounts: Account[]): Account | null {
  // Pass 1: exact full account name match (longest first to avoid partial shadowing)
  const sorted = [...accounts].sort((a, b) => b.name.length - a.name.length);
  for (const acc of sorted) {
    const nameLower = acc.name.toLowerCase();
    const escaped = escapeRegex(nameLower);
    if (new RegExp(`\\b${escaped}\\b`, 'i').test(textLower)) {
      return acc;
    }
  }

  // Pass 2: unique distinctive word token match (e.g. "jago" -> "Bank Jago", "bca" -> "BCA Utama")
  const matchedAccs = new Set<Account>();
  for (const acc of sorted) {
    const tokens = acc.name
      .toLowerCase()
      .split(/\s+/)
      .filter((tok) => tok.length >= 3 && !GENERIC_ACCOUNT_TOKENS.has(tok));
    for (const tok of tokens) {
      if (new RegExp(`\\b${escapeRegex(tok)}\\b`, 'i').test(textLower)) {
        matchedAccs.add(acc);
        break;
      }
    }
  }
  return matchedAccs.size === 1 ? [...matchedAccs][0] : null;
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
    const subHit = ofType.find((c) => c.parent_id != null && c.name.toLowerCase() === tagLower);
    if (subHit) return { category: subHit, strippedToken: hashMatch[0] };
    const parentHit = ofType.find((c) => c.name.toLowerCase() === tagLower);
    if (parentHit) return { category: parentHit, strippedToken: hashMatch[0] };
  }

  // 3) Smart auto-match: prefer subcategories first, longer names first
  const ordered = [...ofType].sort((a, b) => {
    const aSub = a.parent_id != null ? 1 : 0;
    const bSub = b.parent_id != null ? 1 : 0;
    if (aSub !== bSub) return bSub - aSub;
    return b.name.length - a.name.length;
  });

  for (const cat of ordered) {
    const nameLower = cat.name.toLowerCase();
    if (nameLower.length < 2) continue;
    const match = rawSeg.match(new RegExp(`\\b${escapeRegex(nameLower)}\\b`, 'i'));
    if (match) {
      return { category: cat, strippedToken: match[0] };
    }
  }

  return { category: null, strippedToken: null };
}

function cleanNote(
  raw: string,
  matchedAmount: string,
  matchedAccount: Account | null,
  strippedCategoryToken?: string | null,
  matchedDateToken?: string | null
): string {
  let note = raw.replace(matchedAmount, ' ');
  if (strippedCategoryToken) {
    if (strippedCategoryToken.startsWith('#') || strippedCategoryToken.includes('/')) {
      note = note.replace(strippedCategoryToken, ' ');
    } else {
      note = note.replace(new RegExp(`\\b${escapeRegex(strippedCategoryToken)}\\b`, 'i'), ' ');
    }
  }
  if (matchedDateToken) {
    note = note.replace(matchedDateToken, ' ');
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
  const amountProbe = parseShorthandAmount(trimmed);

  // 0) Conversational Follow-Up: Undo
  if (/^(undo|hapus|batal|cancel|urungkan)$/i.test(trimmed)) {
    return { kind: 'followup_undo' };
  }

  // 0b) Conversational Follow-Up: Amount fix ("eh 32k", "ubah 50k", "koreksi 25rb")
  const editAmtMatch = trimmed.match(/^(?:eh|ubah|ganti|koreksi|ralat|fix)\s+(.+)$/i);
  if (editAmtMatch && amountProbe) {
    const remainder = editAmtMatch[1].replace(amountProbe.matched, '').replace(/[rp.\s,!]/gi, '');
    if (remainder.length === 0) {
      return { kind: 'followup_edit', amount: amountProbe.amount };
    }
  }

  // 0c) Conversational Follow-Up: Wallet fix ("pakai gopay", "via jago", "eh pakai cash")
  if (!amountProbe) {
    const editWalletMatch = trimmed.match(/^(?:eh\s+)?(?:pakai|pake|via|akun|wallet|dompet)\s+(.+)$/i);
    if (editWalletMatch) {
      const acc = matchAccount(editWalletMatch[1].toLowerCase(), accounts);
      if (acc) {
        return { kind: 'followup_edit', account: acc };
      }
    }

    // 0d) Conversational Follow-Up: Category fix ("kategori jajan", "#jajan", "tagihan/listrik")
    const editCatMatch = trimmed.match(/^(?:eh\s+)?(?:kategori|category|cat)\s+(.+)$/i);
    const isStandaloneTag = /^(#[A-Za-z0-9_]+|[A-Za-z0-9_]+\/[A-Za-z0-9_]+)$/.test(trimmed);
    if (editCatMatch || isStandaloneTag) {
      const targetStr = editCatMatch ? editCatMatch[1].trim() : trimmed;
      const expHit = matchExplicitOrSmartCategory(targetStr, 'expense', categories);
      const incHit = !expHit.category ? matchExplicitOrSmartCategory(targetStr, 'income', categories) : null;
      const found = expHit.category || incHit?.category || null;
      if (found) {
        return {
          kind: 'followup_edit',
          categoryId: found.id,
          categoryLabel: formatCategoryLabel(found, categories),
          categoryQuery: targetStr,
        };
      }
    }

    // 0e) Conversational Follow-Up: Note fix ("note obat flu", "catatan kopi sore")
    const editNoteMatch = trimmed.match(/^(?:eh\s+)?(?:note|catatan|ket|keterangan)\s+(.+)$/i);
    if (editNoteMatch && editNoteMatch[1].trim().length > 0) {
      return { kind: 'followup_edit', note: editNoteMatch[1].trim() };
    }
  }

  // 1) Quick Balance Query (only when no amount present)
  if (!amountProbe && /\b(saldo|balance|uang|duit|total saldo)\b/i.test(lower)) {
    const acc = matchAccount(lower, accounts);
    return { kind: 'query_balance', account: acc || undefined };
  }

  // 2) Month-over-Month Comparison Query
  if (!amountProbe && /\b(banding|compare|perbandingan|vs\s+(?:bulan\s+lalu|last\s+month))\b/i.test(lower)) {
    return { kind: 'query_compare_months' };
  }

  // 3) Quick Budget Query (only when no amount present)
  if (!amountProbe && /\b(budget|anggaran|sisa)\b/i.test(lower)) {
    const cleaned = lower
      .replace(/\b(cek|check|show|lihat|status|sisa|budget|anggaran|bulan ini|this month|remaining|left|how much|berapa|yang)\b/gi, ' ')
      .replace(/[?!.,#]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return { kind: 'query_budget', categoryQuery: cleaned || undefined };
  }

  // 4) Specific Category / Merchant Spending Query (e.g. "berapa makan bulan ini?", "pengeluaran kopi minggu ini")
  if (
    !amountProbe &&
    /\b(berapa|pengeluaran|spending|total|how much)\b/i.test(lower) &&
    /\b(bulan ini|this month|minggu ini|this week)\b/i.test(lower)
  ) {
    const period: 'week' | 'month' = /\b(minggu ini|this week)\b/i.test(lower) ? 'week' : 'month';
    const cleaned = lower
      .replace(
        /\b(berapa|cek|check|lihat|show|total|pengeluaran|spending|spent|how much|untuk|buat|for|bulan ini|this month|minggu ini|this week|di|on)\b/gi,
        ' '
      )
      .replace(/[?!.,#]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (cleaned.length >= 2) {
      return { kind: 'query_category_spending', query: cleaned, period };
    }
  }

  // 5) Quick Monthly Summary Query (only when no amount present)
  if (!amountProbe && /\b(bulan ini|this month|pengeluaran|pemasukan|spending|ringkasan|summary)\b/i.test(lower)) {
    let filterType: 'income' | 'expense' | undefined;
    if (/\b(pengeluaran|spending|expense|keluar)\b/i.test(lower) && !/\b(pemasukan|income|masuk)\b/i.test(lower)) {
      filterType = 'expense';
    } else if (/\b(pemasukan|income|masuk)\b/i.test(lower) && !/\b(pengeluaran|spending|expense|keluar)\b/i.test(lower)) {
      filterType = 'income';
    }
    return { kind: 'query_monthly', filterType };
  }

  // 6) Transfer intent: e.g. "transfer 200k mandiri ke gopay" OR "top up gopay 100k dari jago"
  if (amountProbe && TRANSFER_KEYWORDS.some((kw) => new RegExp(`\\b${kw}\\b`, 'i').test(lower))) {
    const splitDir = lower.match(/\b(?:dari|from)?\s*(.+?)\s+\b(?:ke|to)\b\s+(.+)$/i);
    if (splitDir) {
      const fromAcc = matchAccount(splitDir[1], accounts);
      const toAcc = matchAccount(splitDir[2], accounts);
      if (fromAcc && toAcc && fromAcc.id !== toAcc.id) {
        const { date } = extractRelativeDate(trimmed);
        return {
          kind: 'transfer',
          amount: amountProbe.amount,
          fromAccount: fromAcc,
          toAccount: toAcc,
          date,
        };
      }
    }

    const splitReverse = lower.match(/^(.+?)\s+\b(?:dari|from)\b\s+(.+)$/i);
    if (splitReverse) {
      const toAcc = matchAccount(splitReverse[1], accounts);
      const fromAcc = matchAccount(splitReverse[2], accounts);
      if (fromAcc && toAcc && fromAcc.id !== toAcc.id) {
        const { date } = extractRelativeDate(trimmed);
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

  // 7) Single or multi-item transactions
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
    const { date, matchedToken: matchedDateToken } = extractRelativeDate(seg);
    const { category: matchedCat, strippedToken } = matchExplicitOrSmartCategory(seg, type, categories);
    const note =
      cleanNote(seg, amt.matched, account, strippedToken, matchedDateToken) ||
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
