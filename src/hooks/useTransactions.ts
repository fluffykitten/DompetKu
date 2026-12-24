import { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import { transactionRepo } from '../database/repositories/transactionRepo';
import { Transaction, TransactionType } from '../types';

export const useTransactions = (accountId?: number, pageSize: number = 50) => {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requestIdRef = useRef(0);

  const recentTransactions = useMemo(
    () => transactions.slice(0, 5),
    [transactions]
  );

  const fetchTransactions = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    try {
      setLoading(true);
      const data = await transactionRepo.getAll(pageSize, 0, accountId);
      if (requestId !== requestIdRef.current) return;
      setTransactions(data);
      setHasMore(data.length === pageSize);
      setError(null);
    } catch (err: any) {
      if (requestId !== requestIdRef.current) return;
      setError(err.message || 'Failed to fetch transactions');
      console.error(err);
    } finally {
      if (requestId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [accountId, pageSize]);

  const loadMore = useCallback(async () => {
    if (!hasMore || loading) return;
    const requestId = requestIdRef.current;
    try {
      const more = await transactionRepo.getAll(pageSize, transactions.length, accountId);
      if (requestId !== requestIdRef.current) return;
      setTransactions((prev) => [...prev, ...more]);
      setHasMore(more.length === pageSize);
    } catch (err: any) {
      if (requestId !== requestIdRef.current) return;
      setError(err.message || 'Failed to load more transactions');
      console.error(err);
    }
  }, [hasMore, loading, pageSize, transactions.length, accountId]);

  useEffect(() => {
    fetchTransactions();
  }, [fetchTransactions]);

  const addTransaction = useCallback(async (transaction: Omit<Transaction, 'id' | 'created_at'>) => {
    try {
      const id = await transactionRepo.create(transaction);
      await fetchTransactions();
      return id;
    } catch (err: any) {
      setError(err.message || 'Failed to add transaction');
      console.error(err);
      throw err;
    }
  }, [fetchTransactions]);

  const deleteTransaction = useCallback(async (id: number) => {
    try {
      const success = await transactionRepo.delete(id);
      if (success) {
        await fetchTransactions();
      }
      return success;
    } catch (err: any) {
      setError(err.message || 'Failed to delete transaction');
      console.error(err);
      throw err;
    }
  }, [fetchTransactions]);

  const editTransaction = useCallback(async (id: number, transaction: Partial<Omit<Transaction, 'id' | 'created_at'>>) => {
    try {
      const success = await transactionRepo.update(id, transaction);
      if (success) {
        await fetchTransactions();
      }
      return success;
    } catch (err: any) {
      setError(err.message || 'Failed to edit transaction');
      console.error(err);
      throw err;
    }
  }, [fetchTransactions]);

  const getMonthlyTotal = useCallback(async (type: TransactionType, month: number, year: number, accId?: number) => {
    return await transactionRepo.getTotalByMonth(type, month, year, accId);
  }, []);

  return {
    transactions,
    recentTransactions,
    hasMore,
    loading,
    error,
    refreshTransactions: fetchTransactions,
    loadMore,
    addTransaction,
    editTransaction,
    deleteTransaction,
    getMonthlyTotal,
  };
};
