import { executeSql, fetchAll, fetchOne, withTransaction } from '../db';
import { Account, AccountType } from '../../types';
import { toLocalISOString } from '../../utils/dateUtils';
import i18n from '../../i18n';
import { bumpDbRevision } from '../dbRevision';

export const accountRepo = {
  getAll: async (type?: AccountType): Promise<Account[]> => {
    if (type) {
      return await fetchAll<Account>(
        'SELECT * FROM accounts WHERE type = ? ORDER BY is_default DESC, name ASC',
        [type]
      );
    }
    return await fetchAll<Account>('SELECT * FROM accounts ORDER BY is_default DESC, name ASC');
  },

  getById: async (id: number): Promise<Account | null> => {
    return await fetchOne<Account>('SELECT * FROM accounts WHERE id = ?', [id]);
  },

  create: async (account: Omit<Account, 'id' | 'is_default' | 'balance'> & { balance?: number }): Promise<number> => {
    const initialBalance = Number(account.balance) || 0;
    const newId = await withTransaction(async () => {
      const result = await executeSql(
        'INSERT INTO accounts (name, type, icon, color, balance, is_default) VALUES (?, ?, ?, ?, ?, 0)',
        [account.name, account.type, account.icon, account.color, initialBalance]
      );
      const id = result.lastInsertRowId;

      if (initialBalance > 0) {
        const incomeCat = await fetchOne<{ id: number }>(
          `SELECT id FROM categories
           WHERE type = 'income'
           ORDER BY CASE WHEN LOWER(name) IN ('lainnya', 'other', 'others') THEN 0 ELSE 1 END, id ASC
           LIMIT 1`
        );

        if (incomeCat) {
          const now = new Date();
          await executeSql(
            `INSERT INTO transactions (type, amount, category_id, account_id, date, note, created_at)
             VALUES ('income', ?, ?, ?, ?, ?, ?)`,
            [
              initialBalance,
              incomeCat.id,
              id,
              toLocalISOString(now),
              i18n.language === 'id' ? 'Saldo Awal' : 'Starting Balance',
              now.toISOString(),
            ]
          );
        }
      }

      return id;
    });
    bumpDbRevision();
    return newId;
  },

  update: async (id: number, account: Partial<Omit<Account, 'id' | 'is_default' | 'balance'>>): Promise<boolean> => {
    const fields: string[] = [];
    const values: any[] = [];

    if (account.name) {
      fields.push('name = ?');
      values.push(account.name);
    }
    if (account.type) {
      fields.push('type = ?');
      values.push(account.type);
    }
    if (account.icon) {
      fields.push('icon = ?');
      values.push(account.icon);
    }
    if (account.color) {
      fields.push('color = ?');
      values.push(account.color);
    }

    if (fields.length === 0) return false;

    values.push(id);
    const result = await executeSql(
      `UPDATE accounts SET ${fields.join(', ')} WHERE id = ?`,
      values
    );
    if (result.changes > 0) bumpDbRevision();
    return result.changes > 0;
  },

  updateBalance: async (id: number, amountChange: number): Promise<boolean> => {
    const result = await executeSql(
      'UPDATE accounts SET balance = balance + ? WHERE id = ?',
      [amountChange, id]
    );
    return result.changes > 0;
  },

  setDefault: async (id: number): Promise<boolean> => {
    const ok = await withTransaction(async () => {
      await executeSql('UPDATE accounts SET is_default = 0');
      const result = await executeSql('UPDATE accounts SET is_default = 1 WHERE id = ?', [id]);
      return result.changes > 0;
    });
    if (ok) bumpDbRevision();
    return ok;
  },

  delete: async (id: number): Promise<boolean> => {
    const ok = await withTransaction(async () => {
      // Null out any pending notification suggestions referencing this account
      await executeSql('UPDATE pending_transactions SET suggested_account_id = NULL WHERE suggested_account_id = ?', [id]);
      // Cascade-delete all transactions associated with this account first
      await executeSql('DELETE FROM transactions WHERE account_id = ?', [id]);

      const result = await executeSql('DELETE FROM accounts WHERE id = ?', [id]);
      return result.changes > 0;
    });
    if (ok) bumpDbRevision();
    return ok;
  }
};
