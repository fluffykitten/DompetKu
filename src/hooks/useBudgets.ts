import { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import { budgetRepo } from '../database/repositories/budgetRepo';
import { Budget } from '../types';

export const useBudgets = (month: number, year: number) => {
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requestIdRef = useRef(0);

  const totalBudget = useMemo(
    () => budgets.reduce((sum, b) => sum + b.amount, 0),
    [budgets]
  );

  const totalSpent = useMemo(
    () => budgets.reduce((sum, b) => sum + (b.spent || 0), 0),
    [budgets]
  );

  const fetchBudgets = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    try {
      setLoading(true);
      const data = await budgetRepo.getByMonth(month, year);
      if (requestId !== requestIdRef.current) return;

      const validBudgets = data.filter((b) => b.amount > 0);
      setBudgets(validBudgets);
      setError(null);
    } catch (err: any) {
      if (requestId !== requestIdRef.current) return;
      setError(err.message || 'Failed to fetch budgets');
      console.error(err);
    } finally {
      if (requestId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [month, year]);

  useEffect(() => {
    fetchBudgets();
  }, [fetchBudgets]);

  const saveBudget = useCallback(async (
    budget: Omit<Budget, 'id' | 'spent' | 'category_name' | 'category_icon' | 'category_color'>
  ) => {
    try {
      const success = await budgetRepo.createOrUpdate(budget);
      if (success) {
        await fetchBudgets();
      }
      return success;
    } catch (err: any) {
      setError(err.message || 'Failed to save budget');
      throw err;
    }
  }, [fetchBudgets]);

  const deleteBudget = useCallback(async (id: number) => {
    try {
      const success = await budgetRepo.delete(id);
      if (success) {
        await fetchBudgets();
      }
      return success;
    } catch (err: any) {
      setError(err.message || 'Failed to delete budget');
      throw err;
    }
  }, [fetchBudgets]);

  return {
    budgets,
    totalBudget,
    totalSpent,
    loading,
    error,
    refreshBudgets: fetchBudgets,
    saveBudget,
    deleteBudget,
  };
};
