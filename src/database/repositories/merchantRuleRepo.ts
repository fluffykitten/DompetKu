import { executeSql, fetchOne } from '../db';
import { TransactionType } from '../../types';

export const normalizeMerchantKey = (merchant: string): string =>
  merchant.trim().toLowerCase().replace(/\s+/g, ' ');

export const merchantRuleRepo = {
  getCategoryForMerchant: async (
    merchant: string,
    type: TransactionType
  ): Promise<number | null> => {
    const key = normalizeMerchantKey(merchant);
    if (!key) return null;

    const row = await fetchOne<{ category_id: number }>(
      `SELECT r.category_id
       FROM merchant_category_rules r
       JOIN categories c ON r.category_id = c.id
       WHERE r.merchant_key = ? AND r.type = ? AND c.type = ?`,
      [key, type, type]
    );
    return row?.category_id ?? null;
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
  },
};
