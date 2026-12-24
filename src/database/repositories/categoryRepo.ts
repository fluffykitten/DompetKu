import { executeSql, fetchAll, fetchOne, withTransaction } from '../db';
import { Category, TransactionType } from '../../types';
import { bumpDbRevision } from '../dbRevision';

export const categoryRepo = {
  getAll: async (type?: TransactionType): Promise<Category[]> => {
    if (type) {
      return await fetchAll<Category>(
        'SELECT * FROM categories WHERE type = ? ORDER BY name ASC',
        [type]
      );
    }
    return await fetchAll<Category>('SELECT * FROM categories ORDER BY name ASC');
  },

  getById: async (id: number): Promise<Category | null> => {
    return await fetchOne<Category>('SELECT * FROM categories WHERE id = ?', [id]);
  },

  create: async (category: Omit<Category, 'id' | 'is_default'>): Promise<number> => {
    const result = await executeSql(
      'INSERT INTO categories (name, icon, color, type, is_default) VALUES (?, ?, ?, ?, 0)',
      [category.name, category.icon, category.color, category.type]
    );
    bumpDbRevision();
    return result.lastInsertRowId;
  },

  update: async (id: number, category: Partial<Category>): Promise<boolean> => {
    const fields: string[] = [];
    const values: any[] = [];

    if (category.name) {
      fields.push('name = ?');
      values.push(category.name);
    }
    if (category.icon) {
      fields.push('icon = ?');
      values.push(category.icon);
    }
    if (category.color) {
      fields.push('color = ?');
      values.push(category.color);
    }

    if (fields.length === 0) return false;

    values.push(id);
    const result = await executeSql(
      `UPDATE categories SET ${fields.join(', ')} WHERE id = ? AND is_default = 0`,
      values
    );
    if (result.changes > 0) bumpDbRevision();
    return result.changes > 0;
  },

  delete: async (id: number): Promise<boolean> => {
    return await withTransaction(async () => {
      const txCount = await fetchOne<{ count: number }>(
        'SELECT count(*) as count FROM transactions WHERE category_id = ?',
        [id]
      );
      if (txCount && txCount.count > 0) {
        throw new Error('Cannot delete category: it is used in existing transactions');
      }

      const budgetCount = await fetchOne<{ count: number }>(
        'SELECT count(*) as count FROM budgets WHERE category_id = ?',
        [id]
      );
      if (budgetCount && budgetCount.count > 0) {
        throw new Error('Cannot delete category: it is used in existing budgets');
      }

      const quickBtnCount = await fetchOne<{ count: number }>(
        'SELECT count(*) as count FROM quick_buttons WHERE category_id = ?',
        [id]
      );
      if (quickBtnCount && quickBtnCount.count > 0) {
        throw new Error('Cannot delete category: it is used in quick actions');
      }

      // Null out any pending notification suggestions referencing this category
      await executeSql(
        'UPDATE pending_transactions SET suggested_category_id = NULL WHERE suggested_category_id = ?',
        [id]
      );

      const result = await executeSql('DELETE FROM categories WHERE id = ? AND is_default = 0', [id]);
      if (result.changes > 0) bumpDbRevision();
      return result.changes > 0;
    });
  }
};
