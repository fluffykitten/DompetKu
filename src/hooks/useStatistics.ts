import { useState, useCallback, useEffect, useRef } from 'react';
import { fetchAll } from '../database/db';
import { CategoryStats, MonthlyStats, AccountStats } from '../types';

export const useStatistics = (month: number, year: number, accountId?: number, categoryId?: number) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expenseByCategory, setExpenseByCategory] = useState<CategoryStats[]>([]);
  const [monthlyTrend, setMonthlyTrend] = useState<MonthlyStats[]>([]);
  const [dailyTrend, setDailyTrend] = useState<{ day: string; amount: number }[]>([]);
  const [accountBalances, setAccountBalances] = useState<AccountStats[]>([]);
  const requestIdRef = useRef(0);

  const fetchStats = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    try {
      setLoading(true);
      const monthStr = month.toString().padStart(2, '0');
      const datePrefix = `${year}-${monthStr}-`;

      const args: any[] = [`${datePrefix}%`];
      let accountFilter = '';
      if (accountId) {
        accountFilter = ' AND t.account_id = ?';
        args.push(accountId);
      }

      let categoryFilter = '';
      if (categoryId) {
        categoryFilter = ' AND t.category_id = ?';
        args.push(categoryId);
      }

      // 1. Expenses Breakdown by Category
      const expenseCatQuery = `
        SELECT
          c.id as category_id, c.name as category_name, c.icon as category_icon, c.color as category_color,
          SUM(t.amount) as total
        FROM transactions t
        JOIN categories c ON t.category_id = c.id
        WHERE t.type = 'expense' AND t.date LIKE ? ${accountFilter} ${categoryFilter}
        GROUP BY c.id
        ORDER BY total DESC
      `;
      const catStats = await fetchAll<any>(expenseCatQuery, args);
      if (requestId !== requestIdRef.current) return;

      const totalExpense = catStats.reduce((sum, item) => sum + item.total, 0);
      const statsWithPercent: CategoryStats[] = catStats.map((item) => ({
        ...item,
        percentage: totalExpense > 0 ? (item.total / totalExpense) * 100 : 0,
      }));

      // 2. Last 6 Months Trend in a single grouped query
      const buckets: { month: number; year: number; key: string }[] = [];
      let iterMonth = month;
      let iterYear = year;
      for (let i = 0; i < 6; i++) {
        const key = `${iterYear}-${iterMonth.toString().padStart(2, '0')}`;
        buckets.unshift({ month: iterMonth, year: iterYear, key });
        iterMonth--;
        if (iterMonth === 0) {
          iterMonth = 12;
          iterYear--;
        }
      }

      const startKey = `${buckets[0].key}-01`;
      let endMonth = month + 1;
      let endYear = year;
      if (endMonth === 13) {
        endMonth = 1;
        endYear += 1;
      }
      const endKey = `${endYear}-${endMonth.toString().padStart(2, '0')}-01`;

      const trendArgs: any[] = [startKey, endKey];
      if (accountId) trendArgs.push(accountId);
      if (categoryId) trendArgs.push(categoryId);

      const trendQuery = `
        SELECT
          substr(date, 1, 7) as ym,
          COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) as income,
          COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) as expense
        FROM transactions t
        WHERE t.date >= ? AND t.date < ? ${accountFilter} ${categoryFilter}
        GROUP BY substr(date, 1, 7)
      `;
      const trendRows = await fetchAll<{ ym: string; income: number; expense: number }>(trendQuery, trendArgs);
      if (requestId !== requestIdRef.current) return;

      const trendMap = new Map(trendRows.map((r) => [r.ym, r]));
      const trendData: MonthlyStats[] = buckets.map((b) => {
        const row = trendMap.get(b.key);
        return {
          month: b.month,
          year: b.year,
          income: row?.income || 0,
          expense: row?.expense || 0,
        };
      });

      // 3. Daily Expense Trend
      let dailyQuery = `
        SELECT substr(date, 9, 2) as day, SUM(amount) as amount
        FROM transactions
        WHERE date LIKE ? AND type = 'expense'
      `;
      const dailyArgs: any[] = [`${datePrefix}%`];
      if (accountId) {
        dailyQuery += ` AND account_id = ?`;
        dailyArgs.push(accountId);
      }
      if (categoryId) {
        dailyQuery += ` AND category_id = ?`;
        dailyArgs.push(categoryId);
      }
      dailyQuery += ` GROUP BY substr(date, 9, 2) ORDER BY day ASC`;

      const dailyRes = await fetchAll<{ day: string; amount: number }>(dailyQuery, dailyArgs);
      if (requestId !== requestIdRef.current) return;

      // 4. Account Balance Comparisons (with COALESCE and optional accountId filter)
      let categorySubFilter = '';
      const accArgs: any[] = [`${datePrefix}%`];
      if (categoryId) {
        categorySubFilter = ' AND category_id = ?';
        accArgs.push(categoryId);
      }
      accArgs.push(`${datePrefix}%`);
      if (categoryId) {
        accArgs.push(categoryId);
      }
      let accountWhere = '';
      if (accountId) {
        accountWhere = ' WHERE a.id = ?';
        accArgs.push(accountId);
      }

      const accountQuery = `
        SELECT
          a.id as account_id, a.name as account_name, a.type as account_type,
          a.icon as account_icon, a.color as account_color, a.balance,
          COALESCE((SELECT SUM(amount) FROM transactions WHERE account_id = a.id AND type = 'income' AND date LIKE ? ${categorySubFilter}), 0) as income,
          COALESCE((SELECT SUM(amount) FROM transactions WHERE account_id = a.id AND type = 'expense' AND date LIKE ? ${categorySubFilter}), 0) as expense
        FROM accounts a
        ${accountWhere}
        ORDER BY a.balance DESC
      `;
      const accStats = await fetchAll<AccountStats>(accountQuery, accArgs);
      if (requestId !== requestIdRef.current) return;

      setExpenseByCategory(statsWithPercent);
      setMonthlyTrend(trendData);
      setDailyTrend(dailyRes);
      setAccountBalances(accStats);
      setError(null);
    } catch (err: any) {
      if (requestId !== requestIdRef.current) return;
      setError(err.message || 'Failed to fetch statistics');
      console.error(err);
    } finally {
      if (requestId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [month, year, accountId, categoryId]);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  return {
    expenseByCategory,
    monthlyTrend,
    dailyTrend,
    accountBalances,
    loading,
    error,
    refreshStats: fetchStats,
  };
};
