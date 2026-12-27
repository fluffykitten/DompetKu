import { executeSql, fetchAll, fetchOne, withTransaction } from '../db';
import { PendingTransaction, SyncProvider, TransactionType } from '../../types';
import { transactionRepo } from './transactionRepo';

export interface CreatePendingTransactionInput {
  notif_hash: string;
  source_app: SyncProvider;
  package_name: string;
  type: TransactionType;
  amount: number;
  merchant: string;
  raw_title: string;
  raw_text: string;
  suggested_account_id: number | null;
  suggested_category_id: number | null;
  date: string;
}

export const pendingTransactionRepo = {
  getPending: async (): Promise<PendingTransaction[]> => {
    const rows = await fetchAll<PendingTransaction>(`
      SELECT pt.*,
             a.name as account_name, a.color as account_color,
             c.name as category_name, c.icon as category_icon, c.color as category_color
      FROM pending_transactions pt
      LEFT JOIN accounts a ON pt.suggested_account_id = a.id
      LEFT JOIN categories c ON pt.suggested_category_id = c.id
      WHERE pt.status = 'pending'
      ORDER BY pt.date DESC, pt.id DESC
    `);

    if (rows.length === 0) return rows;

    // Duplicate Guard: flag any pending notification matching an existing tx (same amount + account within ±10 min)
    const timestamps = rows.map((r) => new Date(r.date).getTime()).filter(Number.isFinite);
    if (timestamps.length === 0) return rows;

    const minTs = Math.min(...timestamps) - 600_000;
    const minDay = new Date(minTs - 86_400_000).toISOString().slice(0, 10);
    const recentTxs = await fetchAll<{ amount: number; account_id: number; date: string }>(
      `SELECT amount, account_id, date FROM transactions WHERE date >= ?`,
      [minDay]
    );

    return rows.map((item) => {
      if (!item.suggested_account_id) {
        return { ...item, is_possible_duplicate: false };
      }
      const itemTs = new Date(item.date).getTime();
      if (!Number.isFinite(itemTs)) {
        return { ...item, is_possible_duplicate: false };
      }
      const dup = recentTxs.some((tx) => {
        if (tx.account_id !== item.suggested_account_id) return false;
        if (Math.abs(tx.amount - item.amount) >= 0.01) return false;
        const txTs = new Date(tx.date).getTime();
        return Number.isFinite(txTs) && Math.abs(txTs - itemTs) <= 600_000;
      });
      return { ...item, is_possible_duplicate: dup };
    });
  },

  getPendingCount: async (): Promise<number> => {
    const result = await fetchOne<{ count: number }>(
      `SELECT COUNT(*) as count FROM pending_transactions WHERE status = 'pending'`
    );
    return result?.count || 0;
  },

  insertIfNotExists: async (item: CreatePendingTransactionInput): Promise<boolean> => {
    const now = new Date().toISOString();
    const result = await executeSql(
      `INSERT OR IGNORE INTO pending_transactions (
        notif_hash, source_app, package_name, type, amount, merchant,
        raw_title, raw_text, suggested_account_id, suggested_category_id,
        date, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`,
      [
        item.notif_hash,
        item.source_app,
        item.package_name,
        item.type,
        item.amount,
        item.merchant,
        item.raw_title,
        item.raw_text,
        item.suggested_account_id,
        item.suggested_category_id,
        item.date,
        now,
      ]
    );
    return result.changes > 0;
  },

  markApproved: async (id: number): Promise<boolean> => {
    const result = await executeSql(
      `UPDATE pending_transactions SET status = 'approved' WHERE id = ?`,
      [id]
    );
    return result.changes > 0;
  },

  markDismissed: async (id: number): Promise<boolean> => {
    const result = await executeSql(
      `UPDATE pending_transactions SET status = 'dismissed' WHERE id = ?`,
      [id]
    );
    return result.changes > 0;
  },

  dismissAllPending: async (): Promise<number> => {
    const result = await executeSql(
      `UPDATE pending_transactions SET status = 'dismissed' WHERE status = 'pending'`
    );
    return result.changes;
  },

  approveByNotifHash: async (notifHash: string): Promise<number | null> => {
    const row = await fetchOne<PendingTransaction>(
      `SELECT * FROM pending_transactions WHERE notif_hash = ? AND status = 'pending' LIMIT 1`,
      [notifHash]
    );
    if (!row) return null;
    return await pendingTransactionRepo.approveTransaction(row);
  },

  approveTransaction: async (
    pending: PendingTransaction,
    override?: { account_id?: number; category_id?: number; note?: string }
  ): Promise<number | null> => {
    const accountId = override?.account_id ?? pending.suggested_account_id;
    const categoryId = override?.category_id ?? pending.suggested_category_id;

    if (!accountId || !categoryId) {
      return null;
    }

    return await withTransaction(async () => {
      // Atomically claim the pending row so concurrent/double taps cannot duplicate transactions
      const claim = await executeSql(
        `UPDATE pending_transactions SET status = 'approved' WHERE id = ? AND status = 'pending'`,
        [pending.id]
      );
      if (claim.changes === 0) {
        return null;
      }

      const txId = await transactionRepo.create({
        type: pending.type,
        amount: pending.amount,
        account_id: accountId,
        category_id: categoryId,
        date: pending.date,
        note: (override?.note ?? pending.merchant ?? '').trim(),
      });

      return txId;
    });
  },

  mergeAsTransfer: async (
    expenseItem: PendingTransaction,
    incomeItem: PendingTransaction
  ): Promise<boolean> => {
    if (
      !expenseItem.suggested_account_id ||
      !incomeItem.suggested_account_id ||
      expenseItem.suggested_account_id === incomeItem.suggested_account_id
    ) {
      return false;
    }

    return await withTransaction(async () => {
      const claim = await executeSql(
        `UPDATE pending_transactions SET status = 'approved' WHERE id IN (?, ?) AND status = 'pending'`,
        [expenseItem.id, incomeItem.id]
      );
      if (claim.changes !== 2) {
        throw new Error('Pending items already processed');
      }

      await transactionRepo.transfer(
        expenseItem.suggested_account_id!,
        incomeItem.suggested_account_id!,
        expenseItem.amount
      );
      return true;
    });
  },
};
