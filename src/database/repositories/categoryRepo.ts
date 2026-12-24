import { executeSql, fetchAll, fetchOne, withTransaction } from '../db';
import { Category, TransactionType } from '../../types';
import { bumpDbRevision } from '../dbRevision';

export const categoryRepo = {
  getAll: async (type?: TransactionType): Promise<Category[]> => {
    if (type) {
      return await fetchAll<Category>(
        `SELECT c.*, p.name as parent_name
         FROM categories c
         LEFT JOIN categories p ON c.parent_id = p.id
         WHERE c.type = ?
         ORDER BY COALESCE(c.parent_id, c.id) ASC, CASE WHEN c.parent_id IS NULL THEN 0 ELSE 1 END ASC, c.name ASC`,
        [type]
      );
    }
    return await fetchAll<Category>(
      `SELECT c.*, p.name as parent_name
       FROM categories c
       LEFT JOIN categories p ON c.parent_id = p.id
       ORDER BY COALESCE(c.parent_id, c.id) ASC, CASE WHEN c.parent_id IS NULL THEN 0 ELSE 1 END ASC, c.name ASC`
    );
  },

  getById: async (id: number): Promise<Category | null> => {
    return await fetchOne<Category>(
      `SELECT c.*, p.name as parent_name
       FROM categories c
       LEFT JOIN categories p ON c.parent_id = p.id
       WHERE c.id = ?`,
      [id]
    );
  },

  create: async (category: Omit<Category, 'id' | 'is_default'>): Promise<number> => {
    const parentId = category.parent_id ?? null;
    if (parentId !== null) {
      const parent = await fetchOne<{ id: number; parent_id: number | null; type: TransactionType }>(
        'SELECT id, parent_id, type FROM categories WHERE id = ?',
        [parentId]
      );
      if (!parent) {
        throw new Error('Parent category not found');
      }
      if (parent.parent_id !== null) {
        throw new Error('Subcategories can only be nested 1 level deep');
      }
    }

    const result = await executeSql(
      'INSERT INTO categories (name, icon, color, type, is_default, parent_id) VALUES (?, ?, ?, ?, 0, ?)',
      [category.name, category.icon, category.color, category.type, parentId]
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
      const subCount = await fetchOne<{ count: number }>(
        'SELECT count(*) as count FROM categories WHERE parent_id = ?',
        [id]
      );
      if (subCount && subCount.count > 0) {
        throw new Error('Cannot delete category: it has subcategories');
      }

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
