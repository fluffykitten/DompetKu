import { executeSql, fetchAll, fetchOne } from '../db';
import { Budget } from '../../types';
import { bumpDbRevision } from '../dbRevision';

interface RawBudgetRow extends Budget {
  parent_id: number | null;
  parent_name: string | null;
  parent_icon?: string | null;
  parent_color?: string | null;
  max_val?: number;
}

const buildBudgetTree = async (
  flatRows: RawBudgetRow[],
  month: number,
  year: number
): Promise<Budget[]> => {
  const datePrefix = `${year}-${month.toString().padStart(2, '0')}-`;
  const parentMap = new Map<number, Budget>();
  const childrenByParent = new Map<number, Budget[]>();
  const virtualParentMeta = new Map<
    number,
    { name: string; icon: string; color: string }
  >();

  for (const row of flatRows) {
    if (row.parent_id == null) {
      parentMap.set(row.category_id, {
        ...row,
        parent_id: null,
        is_virtual: false,
        children: [],
      });
    } else {
      const list = childrenByParent.get(row.parent_id) || [];
      list.push(row);
      childrenByParent.set(row.parent_id, list);
      if (!virtualParentMeta.has(row.parent_id)) {
        virtualParentMeta.set(row.parent_id, {
          name: row.parent_name || '—',
          icon: row.parent_icon || 'folder-outline',
          color: row.parent_color || row.category_color || '#6C63FF',
        });
      }
    }
  }

  // Attach subcategory budgets to existing parent budgets
  for (const [parentId, parentBudget] of parentMap.entries()) {
    const children = childrenByParent.get(parentId) || [];
    if (children.length > 0) {
      children.sort((a, b) => (b.spent || 0) - (a.spent || 0) || b.amount - a.amount);
      const allocated = children.reduce((s, c) => s + c.amount, 0);
      parentBudget.children = children;
      parentBudget.allocated = allocated;
      parentBudget.unallocated = parentBudget.amount - allocated;
    }
  }

  // Create virtual auto-sum parent rollups when subcategories are budgeted without an explicit parent cap
  for (const [parentId, children] of childrenByParent.entries()) {
    if (parentMap.has(parentId)) continue;
    children.sort((a, b) => (b.spent || 0) - (a.spent || 0) || b.amount - a.amount);
    const meta = virtualParentMeta.get(parentId)!;
    const allocated = children.reduce((s, c) => s + c.amount, 0);

    // Include direct parent + all child expenses in parent spent rollup
    const spentRow = await fetchOne<{ total: number }>(
      `SELECT COALESCE(SUM(amount), 0) as total
       FROM transactions
       WHERE type = 'expense'
         AND date LIKE ?
         AND (category_id = ? OR category_id IN (SELECT id FROM categories WHERE parent_id = ?))`,
      [`${datePrefix}%`, parentId, parentId]
    );

    parentMap.set(parentId, {
      id: -parentId,
      category_id: parentId,
      amount: allocated,
      month,
      year,
      category_name: meta.name,
      category_icon: meta.icon,
      category_color: meta.color,
      spent: spentRow?.total || 0,
      parent_id: null,
      is_virtual: true,
      children,
      allocated,
      unallocated: 0,
    });
  }

  return Array.from(parentMap.values()).sort(
    (a, b) => (b.spent || 0) - (a.spent || 0) || b.amount - a.amount
  );
};

export const budgetRepo = {
  // Raw flat list of active budgets (each row represents a single category/subcategory)
  getFlatByMonth: async (month: number, year: number): Promise<RawBudgetRow[]> => {
    const monthStr = month.toString().padStart(2, '0');
    const datePrefix = `${year}-${monthStr}-`;
    const targetVal = year * 12 + month;

    const query = `
      SELECT
        b.id, b.category_id, b.amount, b.month, b.year,
        c.name as category_name, c.icon as category_icon, c.color as category_color,
        c.parent_id,
        p.name as parent_name, p.icon as parent_icon, p.color as parent_color,
        COALESCE(
          (SELECT SUM(t.amount)
           FROM transactions t
           WHERE t.type = 'expense'
             AND t.date LIKE ?
             AND (
               t.category_id = b.category_id
               OR (
                 c.parent_id IS NULL
                 AND t.category_id IN (SELECT sub.id FROM categories sub WHERE sub.parent_id = b.category_id)
               )
             )),
          0
        ) as spent,
        MAX(b.year * 12 + b.month) as max_val
      FROM budgets b
      JOIN categories c ON b.category_id = c.id
      LEFT JOIN categories p ON c.parent_id = p.id
      WHERE (b.year * 12 + b.month) <= ?
      GROUP BY b.category_id
      ORDER BY spent DESC, b.amount DESC
    `;

    const rows = await fetchAll<RawBudgetRow>(query, [`${datePrefix}%`, targetVal]);
    return rows.filter((b) => b.amount > 0);
  },

  // Hierarchical parent budget rollups with nested subcategory budgets
  getByMonth: async (month: number, year: number): Promise<Budget[]> => {
    const flatRows = await budgetRepo.getFlatByMonth(month, year);
    return await buildBudgetTree(flatRows, month, year);
  },

  getById: async (id: number): Promise<Budget | null> => {
    return await fetchOne<Budget>('SELECT * FROM budgets WHERE id = ?', [id]);
  },

  createOrUpdate: async (
    budget: Omit<Budget, 'id' | 'spent' | 'category_name' | 'category_icon' | 'category_color'>
  ): Promise<boolean> => {
    const result = await executeSql(
      `INSERT INTO budgets (category_id, amount, month, year)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(category_id, month, year)
       DO UPDATE SET amount = excluded.amount`,
      [budget.category_id, budget.amount, budget.month, budget.year]
    );
    if (result.changes > 0) bumpDbRevision();
    return result.changes > 0;
  },

  delete: async (id: number): Promise<boolean> => {
    const result = await executeSql('DELETE FROM budgets WHERE id = ?', [id]);
    if (result.changes > 0) bumpDbRevision();
    return result.changes > 0;
  },
};
