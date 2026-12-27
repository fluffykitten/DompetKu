import { executeSql, fetchAll, fetchOne } from '../db';
import { getDbRevision } from '../dbRevision';
import { TransactionType } from '../../types';

export interface LearnedCategoryResult {
  categoryId: number;
  source: 'rule' | 'history';
}

interface CachedRuleEntry {
  ruleKey: string;
  categoryId: number;
}

interface CachedHistoryEntry {
  normKey: string;
  categoryId: number;
  accountId: number;
}

let cachedRevision = -1;
const rulesCache: Record<TransactionType, CachedRuleEntry[] | null> = {
  income: null,
  expense: null,
};
const historyCache: Record<TransactionType, CachedHistoryEntry[] | null> = {
  income: null,
  expense: null,
};

const ensureCacheFresh = () => {
  const rev = getDbRevision();
  if (rev !== cachedRevision) {
    cachedRevision = rev;
    rulesCache.income = null;
    rulesCache.expense = null;
    historyCache.income = null;
    historyCache.expense = null;
  }
};

const loadRules = async (type: TransactionType): Promise<CachedRuleEntry[]> => {
  ensureCacheFresh();
  if (rulesCache[type]) return rulesCache[type]!;

  const rows = await fetchAll<{ merchant_key: string; category_id: number }>(
    `SELECT r.merchant_key, r.category_id
     FROM merchant_category_rules r
     JOIN categories c ON r.category_id = c.id
     WHERE r.type = ? AND c.type = ?`,
    [type, type]
  );

  const entries = rows.map((r) => ({
    ruleKey: normalizeMerchantKey(r.merchant_key),
    categoryId: r.category_id,
  }));
  rulesCache[type] = entries;
  return entries;
};

const loadHistory = async (type: TransactionType): Promise<CachedHistoryEntry[]> => {
  ensureCacheFresh();
  if (historyCache[type]) return historyCache[type]!;

  const rows = await fetchAll<{ note: string; category_id: number; account_id: number }>(
    `SELECT t.note, t.category_id, t.account_id
     FROM transactions t
     JOIN categories c ON t.category_id = c.id
     JOIN accounts a ON t.account_id = a.id
     WHERE t.type = ? AND c.type = ? AND t.note IS NOT NULL AND t.note != ''
     ORDER BY t.date DESC, t.id DESC
     LIMIT 500`,
    [type, type]
  );

  const entries = rows.map((row) => ({
    normKey: normalizeMerchantKey(row.note),
    categoryId: row.category_id,
    accountId: row.account_id,
  }));
  historyCache[type] = entries;
  return entries;
};

const basicNormalize = (merchant: string): string =>
  merchant.trim().toLowerCase().replace(/\s+/g, ' ');

export const normalizeMerchantKey = (merchant: string): string => {
  const basic = basicNormalize(merchant);
  if (!basic) return '';

  let cleaned = basic
    // Strip leading payment/legal prefixes
    .replace(/^(?:qris|pt\.?|cv\.?|tbk\.?|transaksi|pembayaran|merchant)\s+/gi, '')
    .replace(/^(?:pt\.?|cv\.?)\s+/gi, '')
    // Strip branch suffix after " - "
    .replace(/\s+-\s+.*$/, '')
    // Strip trailing store codes / order IDs (e.g. "#123", "00421", "1234")
    .replace(/\s*#\d+\b.*$/, '')
    .replace(/\s+\d{4,}\b.*$/, '')
    // Remove punctuation except spaces
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (cleaned.length < 2) {
    return basic;
  }
  return cleaned;
};

const isFuzzyMatch = (targetKey: string, candidateKey: string): boolean => {
  if (!targetKey || !candidateKey) return false;
  if (targetKey === candidateKey) return true;
  if (targetKey.startsWith(candidateKey + ' ') || candidateKey.startsWith(targetKey + ' ')) {
    return true;
  }
  if (candidateKey.length >= 4 && targetKey.includes(candidateKey)) {
    return true;
  }
  return false;
};

export const merchantRuleRepo = {
  getCategoryForMerchantWithSource: async (
    merchant: string,
    type: TransactionType
  ): Promise<LearnedCategoryResult | null> => {
    const basicKey = basicNormalize(merchant);
    const key = normalizeMerchantKey(merchant);
    if (!key && !basicKey) return null;

    // Pass 1: Exact rule match (normalized or basic key)
    const exact = await fetchOne<{ category_id: number }>(
      `SELECT r.category_id
       FROM merchant_category_rules r
       JOIN categories c ON r.category_id = c.id
       WHERE (r.merchant_key = ? OR r.merchant_key = ?) AND r.type = ? AND c.type = ?
       LIMIT 1`,
      [key, basicKey, type, type]
    );
    if (exact?.category_id) {
      return { categoryId: exact.category_id, source: 'rule' };
    }

    // Pass 2: Fuzzy / prefix / token containment rule match (prefer longest matching rule key)
    const rules = await loadRules(type);
    let bestRule: CachedRuleEntry | null = null;
    for (const r of rules) {
      if (r.ruleKey.length < 3) continue;
      if (isFuzzyMatch(key, r.ruleKey)) {
        if (!bestRule || r.ruleKey.length > bestRule.ruleKey.length) {
          bestRule = r;
        }
      }
    }
    if (bestRule) {
      return { categoryId: bestRule.categoryId, source: 'rule' };
    }

    // Pass 3: Implicit history learning (2+ matching past transactions)
    const history = await loadHistory(type);
    const counts = new Map<number, number>();
    for (const row of history) {
      if (row.normKey.length < 3) continue;
      if (isFuzzyMatch(key, row.normKey)) {
        counts.set(row.categoryId, (counts.get(row.categoryId) || 0) + 1);
      }
    }

    let topCatId: number | null = null;
    let topCount = 0;
    for (const [catId, cnt] of counts.entries()) {
      if (cnt > topCount) {
        topCount = cnt;
        topCatId = catId;
      }
    }

    if (topCatId !== null && topCount >= 2) {
      return { categoryId: topCatId, source: 'history' };
    }

    return null;
  },

  getCategoryForMerchant: async (
    merchant: string,
    type: TransactionType
  ): Promise<number | null> => {
    const res = await merchantRuleRepo.getCategoryForMerchantWithSource(merchant, type);
    return res?.categoryId ?? null;
  },

  getPreferredAccountForMerchant: async (
    merchant: string,
    type: TransactionType
  ): Promise<number | null> => {
    const key = normalizeMerchantKey(merchant);
    if (!key || key.length < 2) return null;

    const history = await loadHistory(type);
    const counts = new Map<number, number>();
    for (const row of history) {
      if (row.normKey.length < 2) continue;
      if (isFuzzyMatch(key, row.normKey)) {
        counts.set(row.accountId, (counts.get(row.accountId) || 0) + 1);
      }
    }

    let topAccId: number | null = null;
    let topCount = 0;
    for (const [accId, cnt] of counts.entries()) {
      if (cnt > topCount) {
        topCount = cnt;
        topAccId = accId;
      }
    }

    return topCount >= 2 ? topAccId : null;
  },

  upsertRule: async (
    merchant: string,
    categoryId: number,
    type: TransactionType
  ): Promise<void> => {
    const key = normalizeMerchantKey(merchant);
    if (!key) return;

    await executeSql(
      `INSERT INTO merchant_category_rules (merchant_key, category_id, type, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(merchant_key)
       DO UPDATE SET category_id = excluded.category_id, type = excluded.type, updated_at = excluded.updated_at`,
      [key, categoryId, type, new Date().toISOString()]
    );
    cachedRevision = -1;
    rulesCache.income = null;
    rulesCache.expense = null;
  },
};
