import { executeSql, fetchAll, fetchOne, withTransaction } from '../db';
import { Transaction, TransactionType } from '../../types';
import { accountRepo } from './accountRepo';
import { bumpDbRevision } from '../dbRevision';
import { toLocalISOString } from '../../utils/dateUtils';

// Lazy require to avoid circular dependency with WidgetTaskHandler
const notifyMainWidget = () => {
  try {
    const { refreshMainWidget } = require('../../widgets/WidgetTaskHandler');
    refreshMainWidget();
  } catch {
    // Ignore outside native widget environments
  }
};

export const transactionRepo = {
  // Get all with joins for displaying in list
  getAll: async (limit: number = 50, offset: number = 0, accountId?: number): Promise<Transaction[]> => {
    let query = `
      SELECT t.*, 
             c.name as category_name, c.icon as category_icon, c.color as category_color,
             p.name as parent_category_name,
             a.name as account_name, a.icon as account_icon, a.color as account_color
      FROM transactions t
      JOIN categories c ON t.category_id = c.id
      LEFT JOIN categories p ON c.parent_id = p.id
      JOIN accounts a ON t.account_id = a.id
    `;
    
    const args: any[] = [];
    
    if (accountId) {
      query += ` WHERE t.account_id = ? `;
      args.push(accountId);
    }
    
    query += ` ORDER BY t.date DESC, t.id DESC LIMIT ? OFFSET ?`;
    args.push(limit, offset);
    
    return await fetchAll<Transaction>(query, args);
  },

  getRecent: async (limit: number = 5, accountId?: number): Promise<Transaction[]> => {
    return await transactionRepo.getAll(limit, 0, accountId);
  },

  getById: async (id: number): Promise<Transaction | null> => {
    return await fetchOne<Transaction>(`
      SELECT t.*, 
             c.name as category_name, c.icon as category_icon, c.color as category_color,
             p.name as parent_category_name,
             a.name as account_name, a.icon as account_icon, a.color as account_color
      FROM transactions t
      JOIN categories c ON t.category_id = c.id
      LEFT JOIN categories p ON c.parent_id = p.id
      JOIN accounts a ON t.account_id = a.id
      WHERE t.id = ?
    `, [id]);
  },

  create: async (transaction: Omit<Transaction, 'id' | 'created_at'>): Promise<number> => {
    const now = new Date().toISOString();

    const insertId = await withTransaction(async () => {
      // 1. Insert the record
      const result = await executeSql(
        'INSERT INTO transactions (type, amount, category_id, account_id, date, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [
          transaction.type,
          transaction.amount,
          transaction.category_id,
          transaction.account_id,
          transaction.date,
          transaction.note || '',
          now
        ]
      );

      const newId = result.lastInsertRowId;

      // 2. Update the account balance
      const amountChange = transaction.type === 'income' ? transaction.amount : -transaction.amount;
      await accountRepo.updateBalance(transaction.account_id, amountChange);

      return newId;
    });

    bumpDbRevision();
    notifyMainWidget();
    return insertId;
  },

  delete: async (id: number): Promise<boolean> => {
    const deleted = await withTransaction(async () => {
      const tx = await transactionRepo.getById(id);
      if (!tx) return false;

      // 1. Reverse the account balance impact
      const amountChange = tx.type === 'income' ? -tx.amount : tx.amount;
      await accountRepo.updateBalance(tx.account_id, amountChange);

      // 2. Delete the record
      const result = await executeSql('DELETE FROM transactions WHERE id = ?', [id]);
      return result.changes > 0;
    });

    if (deleted) {
      bumpDbRevision();
      notifyMainWidget();
    }
    return deleted;
  },

  update: async (id: number, data: Partial<Omit<Transaction, 'id' | 'created_at'>>): Promise<boolean> => {
    const ok = await withTransaction(async () => {
      const existing = await transactionRepo.getById(id);
      if (!existing) return false;

      // 1. Reverse previous balance
      const prevChange = existing.type === 'income' ? -existing.amount : existing.amount;
      await accountRepo.updateBalance(existing.account_id, prevChange);

      // 2. Prepare update data
      const updated = { ...existing, ...data };

      // 3. Update DB
      const result = await executeSql(
        'UPDATE transactions SET type = ?, amount = ?, category_id = ?, account_id = ?, date = ?, note = ? WHERE id = ?',
        [
          updated.type,
          updated.amount,
          updated.category_id,
          updated.account_id,
          updated.date,
          updated.note || '',
          id
        ]
      );

      // 4. Apply new balance
      const newChange = updated.type === 'income' ? updated.amount : -updated.amount;
      await accountRepo.updateBalance(updated.account_id, newChange);

      return result.changes > 0;
    });

    if (ok) {
      bumpDbRevision();
      notifyMainWidget();
    }
    return ok;
  },

  // Get total by type for a specific month and year, optionally bounded by account
  getTotalByMonth: async (
    type: TransactionType, 
    month: number, 
    year: number,
    accountId?: number
  ): Promise<number> => {
    const monthStr = month.toString().padStart(2, '0');
    const datePrefix = `${year}-${monthStr}-`;
    
    let query = `
      SELECT SUM(amount) as total 
      FROM transactions 
      WHERE type = ? AND date LIKE ?
    `;
    const args: any[] = [type, `${datePrefix}%`];
    
    if (accountId) {
      query += ` AND account_id = ?`;
      args.push(accountId);
    }
    
    const result = await fetchOne<{total: number}>(query, args);
    return result?.total || 0;
  },

  // Transfer between accounts
  transfer: async (
    fromAccountId: number,
    toAccountId: number,
    amount: number,
    date?: string
  ): Promise<boolean> => {
    return await withTransaction(async () => {
      // Helper to get or create transfer categories
      const getTransferCategory = async (type: string, name: string) => {
        const cat = await fetchOne<{id: number}>('SELECT id FROM categories WHERE name = ? AND type = ?', [name, type]);
        if (cat) return cat.id;

        const res = await executeSql(
          "INSERT INTO categories (name, icon, color, type, is_default) VALUES (?, 'swap-horizontal', '#6B7280', ?, 0)",
          [name, type]
        );
        return res.lastInsertRowId;
      };

      const expenseCatId = await getTransferCategory('expense', 'Transfer Keluar');
      const incomeCatId = await getTransferCategory('income', 'Transfer Masuk');

      const txDate = date || toLocalISOString(new Date());

      // Deduct from source account
      await transactionRepo.create({
        type: 'expense',
        amount: amount,
        category_id: expenseCatId,
        account_id: fromAccountId,
        date: txDate,
        note: 'Transfer Keluar'
      });

      // Credit to destination account
      await transactionRepo.create({
        type: 'income',
        amount: amount,
        category_id: incomeCatId,
        account_id: toAccountId,
        date: txDate,
        note: 'Transfer Masuk'
      });

      return true;
    });
  }
};
