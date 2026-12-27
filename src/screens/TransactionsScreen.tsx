import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  View, Text, StyleSheet, SectionList, TouchableOpacity,
  TextInput, Alert, RefreshControl, InteractionManager, ScrollView
} from 'react-native';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { Swipeable } from 'react-native-gesture-handler';
import { MaterialCommunityIcons } from '@expo/vector-icons';

import { useTheme } from '../theme/ThemeContext';
import { Typography } from '../theme/typography';
import { useCurrency } from '../context/CurrencyContext';
import { fetchAll } from '../database/db';
import { getDbRevision } from '../database/dbRevision';
import { Transaction, TransactionType } from '../types';
import { transactionRepo } from '../database/repositories/transactionRepo';
import { accountRepo } from '../database/repositories/accountRepo';
import { categoryRepo } from '../database/repositories/categoryRepo';
import { formatDate, toLocalISOString } from '../utils/dateUtils';
import { hapticLight, hapticMedium } from '../utils/haptics';

import TransactionItem from '../components/TransactionItem';
import TransactionOptionsModal from '../components/TransactionOptionsModal';
import TransactionFilterModal from '../components/TransactionFilterModal';
import { useTranslation } from 'react-i18next';

interface TransactionSection {
  dateKey: string;
  title: string;
  dailyNet: number;
  data: Transaction[];
}

interface SwipeableRowProps {
  transaction: Transaction;
  onPress: (tx: Transaction) => void;
  onDuplicate: (tx: Transaction) => void;
  onDelete: (tx: Transaction) => void;
  openSwipeRef: React.MutableRefObject<Swipeable | null>;
  primaryColor: string;
  dangerColor: string;
  duplicateLabel: string;
  deleteLabel: string;
}

const SwipeableTransactionRow = React.memo(function SwipeableTransactionRow({
  transaction,
  onPress,
  onDuplicate,
  onDelete,
  openSwipeRef,
  primaryColor,
  dangerColor,
  duplicateLabel,
  deleteLabel,
}: SwipeableRowProps) {
  const rowRef = useRef<Swipeable | null>(null);

  const renderLeftActions = () => (
    <TouchableOpacity
      style={[styles.swipeAction, styles.swipeLeft, { backgroundColor: primaryColor }]}
      onPress={() => {
        rowRef.current?.close();
        onDuplicate(transaction);
      }}
      activeOpacity={0.85}
    >
      <MaterialCommunityIcons name="content-copy" size={20} color="#FFFFFF" />
      <Text style={styles.swipeActionText}>{duplicateLabel}</Text>
    </TouchableOpacity>
  );

  const renderRightActions = () => (
    <TouchableOpacity
      style={[styles.swipeAction, styles.swipeRight, { backgroundColor: dangerColor }]}
      onPress={() => {
        rowRef.current?.close();
        onDelete(transaction);
      }}
      activeOpacity={0.85}
    >
      <MaterialCommunityIcons name="trash-can-outline" size={20} color="#FFFFFF" />
      <Text style={styles.swipeActionText}>{deleteLabel}</Text>
    </TouchableOpacity>
  );

  return (
    <View style={styles.itemWrapper}>
      <Swipeable
        ref={rowRef}
        friction={2}
        leftThreshold={60}
        rightThreshold={60}
        overshootLeft={false}
        overshootRight={false}
        renderLeftActions={renderLeftActions}
        renderRightActions={renderRightActions}
        onSwipeableWillOpen={() => {
          if (openSwipeRef.current && openSwipeRef.current !== rowRef.current) {
            openSwipeRef.current.close();
          }
          openSwipeRef.current = rowRef.current;
        }}
        onSwipeableOpen={(direction) => {
          if (direction === 'left') {
            rowRef.current?.close();
            onDuplicate(transaction);
          } else if (direction === 'right') {
            rowRef.current?.close();
            onDelete(transaction);
          }
        }}
        onSwipeableClose={() => {
          if (openSwipeRef.current === rowRef.current) {
            openSwipeRef.current = null;
          }
        }}
      >
        <TransactionItem
          transaction={transaction}
          onPress={onPress}
          showDate={false}
        />
      </Swipeable>
    </View>
  );
});

export default function TransactionsScreen() {
  const { colors } = useTheme();
  const navigation = useNavigation();
  const { t, i18n } = useTranslation();
  const { formatCurrency } = useCurrency();

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [filterType, setFilterType] = useState<TransactionType | 'all'>('all');
  const [filterAccount, setFilterAccount] = useState<number | 'all'>('all');
  const [filterCategory, setFilterCategory] = useState<number | 'all'>('all');

  const [currentMonth, setCurrentMonth] = useState(new Date().getMonth() + 1);
  const [currentYear, setCurrentYear] = useState(new Date().getFullYear());
  const [isFilterVisible, setIsFilterVisible] = useState(false);

  // Active filter pill labels
  const [activeAccountName, setActiveAccountName] = useState<string | null>(null);
  const [activeCategoryName, setActiveCategoryName] = useState<string | null>(null);

  // Deferred delete + Undo snackbar state
  const [pendingDeleteTx, setPendingDeleteTx] = useState<Transaction | null>(null);
  const pendingDeleteRef = useRef<Transaction | null>(null);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const openSwipeRef = useRef<Swipeable | null>(null);

  const requestIdRef = useRef(0);
  const isFirstFocusRef = useRef(true);
  const lastRevRef = useRef(-1);
  const lastQueryKeyRef = useRef('');

  // Resolve active account/category names for removable filter pills
  useEffect(() => {
    let cancelled = false;
    if (filterAccount === 'all') {
      setActiveAccountName(null);
    } else {
      accountRepo
        .getById(filterAccount)
        .then((acc) => {
          if (!cancelled) setActiveAccountName(acc?.name || null);
        })
        .catch(() => {
          if (!cancelled) setActiveAccountName(null);
        });
    }
    return () => {
      cancelled = true;
    };
  }, [filterAccount]);

  useEffect(() => {
    let cancelled = false;
    if (filterCategory === 'all') {
      setActiveCategoryName(null);
    } else {
      categoryRepo
        .getById(filterCategory)
        .then((cat) => {
          if (!cancelled) {
            setActiveCategoryName(
              cat ? (cat.parent_name ? `${cat.parent_name} › ${cat.name}` : cat.name) : null
            );
          }
        })
        .catch(() => {
          if (!cancelled) setActiveCategoryName(null);
        });
    }
    return () => {
      cancelled = true;
    };
  }, [filterCategory]);

  // Debounce search input
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchQuery.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const locale = i18n.language === 'id' ? 'id-ID' : 'en-US';
  const formattedMonth = new Date(currentYear, currentMonth - 1).toLocaleDateString(locale, {
    month: 'long',
    year: 'numeric',
  });

  const nextMonth = () => {
    if (currentMonth === 12) {
      setCurrentMonth(1);
      setCurrentYear((y) => y + 1);
    } else {
      setCurrentMonth((m) => m + 1);
    }
  };

  const prevMonth = () => {
    if (currentMonth === 1) {
      setCurrentMonth(12);
      setCurrentYear((y) => y - 1);
    } else {
      setCurrentMonth((m) => m - 1);
    }
  };

  const handleApplyFilter = (type: TransactionType | 'all', accountId: number | 'all', categoryId: number | 'all') => {
    setFilterType(type);
    setFilterAccount(accountId);
    setFilterCategory(categoryId);
  };

  const queryKey = `${currentYear}-${currentMonth}|${filterType}|${filterAccount}|${filterCategory}|${debouncedQuery}`;

  const loadTransactions = useCallback(async (silent = false) => {
    const requestId = ++requestIdRef.current;
    try {
      if (!silent) setLoading(true);

      let query = `
        SELECT
          t.*,
          c.name as category_name, c.icon as category_icon, c.color as category_color,
          p.name as parent_category_name,
          a.name as account_name, a.icon as account_icon, a.color as account_color
        FROM transactions t
        JOIN categories c ON t.category_id = c.id
        LEFT JOIN categories p ON c.parent_id = p.id
        JOIN accounts a ON t.account_id = a.id
        WHERE 1=1
      `;
      const args: any[] = [];

      const monthStr = currentMonth.toString().padStart(2, '0');
      const datePrefix = `${currentYear}-${monthStr}-`;
      query += ` AND t.date LIKE ?`;
      args.push(`${datePrefix}%`);

      if (filterType !== 'all') {
        query += ` AND t.type = ?`;
        args.push(filterType);
      }

      if (filterAccount !== 'all') {
        query += ` AND t.account_id = ?`;
        args.push(filterAccount);
      }

      if (filterCategory !== 'all') {
        query += ` AND (t.category_id = ? OR c.parent_id = ?)`;
        args.push(filterCategory, filterCategory);
      }

      if (debouncedQuery) {
        query += ` AND (t.note LIKE ? OR c.name LIKE ?)`;
        args.push(`%${debouncedQuery}%`, `%${debouncedQuery}%`);
      }

      query += ` ORDER BY t.date DESC, t.created_at DESC LIMIT 100`;

      const data = await fetchAll<Transaction>(query, args);
      if (requestId !== requestIdRef.current) return;
      lastRevRef.current = getDbRevision();
      lastQueryKeyRef.current = queryKey;
      setTransactions(data);
    } catch (error) {
      if (requestId !== requestIdRef.current) return;
      console.error('Error loading transactions:', error);
    } finally {
      if (requestId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [filterType, filterAccount, filterCategory, debouncedQuery, currentMonth, currentYear, queryKey]);

  const commitPendingDelete = useCallback(
    async (explicitTx?: Transaction | null) => {
      const target = explicitTx ?? pendingDeleteRef.current;
      if (undoTimerRef.current) {
        clearTimeout(undoTimerRef.current);
        undoTimerRef.current = null;
      }
      pendingDeleteRef.current = null;
      setPendingDeleteTx(null);

      if (!target) return;
      try {
        await transactionRepo.delete(target.id);
        setTransactions((prev) => prev.filter((item) => item.id !== target.id));
        lastRevRef.current = getDbRevision();
      } catch (e: any) {
        Alert.alert(t('common.error'), e?.message || t('common.error'));
        loadTransactions(true);
      }
    },
    [t, loadTransactions]
  );

  // Flush any pending undo delete on unmount
  useEffect(() => {
    return () => {
      const target = pendingDeleteRef.current;
      if (undoTimerRef.current) {
        clearTimeout(undoTimerRef.current);
        undoTimerRef.current = null;
      }
      if (target) {
        pendingDeleteRef.current = null;
        transactionRepo.delete(target.id).catch(() => {});
      }
    };
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (isFirstFocusRef.current || queryKey !== lastQueryKeyRef.current) {
        isFirstFocusRef.current = false;
        loadTransactions();
      } else if (getDbRevision() !== lastRevRef.current) {
        const task = InteractionManager.runAfterInteractions(() => {
          loadTransactions(true);
        });
        return () => {
          task.cancel();
          if (pendingDeleteRef.current) {
            commitPendingDelete(pendingDeleteRef.current);
          }
        };
      }

      return () => {
        if (pendingDeleteRef.current) {
          commitPendingDelete(pendingDeleteRef.current);
        }
      };
    }, [loadTransactions, commitPendingDelete, queryKey])
  );

  // Group transactions by YYYY-MM-DD with daily net subtotal (excluding pending undo delete)
  const sections = useMemo<TransactionSection[]>(() => {
    const hiddenId = pendingDeleteTx?.id;
    const map = new Map<string, Transaction[]>();
    for (const tx of transactions) {
      if (hiddenId !== undefined && tx.id === hiddenId) continue;
      const dateKey = (tx.date || '').slice(0, 10);
      const list = map.get(dateKey);
      if (list) {
        list.push(tx);
      } else {
        map.set(dateKey, [tx]);
      }
    }
    const result: TransactionSection[] = [];
    for (const [dateKey, data] of map.entries()) {
      const dailyNet = data.reduce(
        (sum, tx) => sum + (tx.type === 'income' ? tx.amount : -tx.amount),
        0
      );
      result.push({
        dateKey,
        title: formatDate(`${dateKey}T12:00:00`),
        dailyNet,
        data,
      });
    }
    return result;
    // formatDate reads i18n.language internally, so keep it as a dependency
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transactions, pendingDeleteTx?.id, i18n.language]);

  const handleTransactionPress = useCallback((transaction: Transaction) => {
    setSelectedTx(transaction);
  }, []);

  const handleEditTx = useCallback((transaction: Transaction) => {
    (navigation as any).navigate('AddTransaction', { transaction });
  }, [navigation]);

  const handleDuplicateTx = useCallback(
    (transaction: Transaction) => {
      hapticLight();
      (navigation as any).navigate('AddTransaction', {
        transaction: {
          type: transaction.type,
          amount: transaction.amount,
          category_id: transaction.category_id,
          account_id: transaction.account_id,
          note: transaction.note,
          date: toLocalISOString(new Date()),
        },
      });
    },
    [navigation]
  );

  const handleSwipeDelete = useCallback(
    (transaction: Transaction) => {
      if (pendingDeleteRef.current && pendingDeleteRef.current.id !== transaction.id) {
        commitPendingDelete(pendingDeleteRef.current);
      }
      if (undoTimerRef.current) {
        clearTimeout(undoTimerRef.current);
      }
      hapticMedium();
      pendingDeleteRef.current = transaction;
      setPendingDeleteTx(transaction);
      undoTimerRef.current = setTimeout(() => {
        commitPendingDelete(transaction);
      }, 5000);
    },
    [commitPendingDelete]
  );

  const handleUndoDelete = useCallback(() => {
    if (undoTimerRef.current) {
      clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    hapticLight();
    pendingDeleteRef.current = null;
    setPendingDeleteTx(null);
  }, []);

  const handleClearAllFilters = useCallback(() => {
    hapticLight();
    setFilterType('all');
    setFilterAccount('all');
    setFilterCategory('all');
    setSearchQuery('');
    setDebouncedQuery('');
  }, []);

  const handleAddPress = useCallback(() => {
    hapticLight();
    (navigation as any).navigate('AddTransaction', {
      transaction: { type: 'expense' },
    });
  }, [navigation]);

  const confirmDelete = useCallback((transaction: Transaction) => {
    Alert.alert(
      t('transactions.deleteConfirmTitle'),
      t('transactions.deleteConfirmDesc'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: async () => {
            try {
              await transactionRepo.delete(transaction.id);
              await loadTransactions();
            } catch (e: any) {
              Alert.alert(t('common.error'), e?.message || t('common.error'));
            }
          },
        },
      ]
    );
  }, [t, loadTransactions]);

  const renderItem = useCallback(
    ({ item }: { item: Transaction }) => (
      <SwipeableTransactionRow
        transaction={item}
        onPress={handleTransactionPress}
        onDuplicate={handleDuplicateTx}
        onDelete={handleSwipeDelete}
        openSwipeRef={openSwipeRef}
        primaryColor={colors.primary}
        dangerColor={colors.danger}
        duplicateLabel={t('transactions.duplicate')}
        deleteLabel={t('common.delete')}
      />
    ),
    [
      handleTransactionPress,
      handleDuplicateTx,
      handleSwipeDelete,
      colors.primary,
      colors.danger,
      t,
    ]
  );

  const renderSectionHeader = useCallback(
    ({ section }: { section: TransactionSection }) => {
      const isPositive = section.dailyNet >= 0;
      return (
        <View style={[styles.sectionHeader, { backgroundColor: colors.background }]}>
          <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
            {section.title}
          </Text>
          <Text
            style={[
              styles.sectionTotal,
              { color: isPositive ? colors.income : colors.expense },
            ]}
          >
            {isPositive ? '+' : '-'}{formatCurrency(Math.abs(section.dailyNet))}
          </Text>
        </View>
      );
    },
    [colors.background, colors.textSecondary, colors.income, colors.expense, formatCurrency]
  );

  const keyExtractor = useCallback((item: Transaction) => item.id.toString(), []);

  const emptyComponent = useMemo(
    () => (
      <View style={styles.emptyContainer}>
        {!loading && (
          <>
            <MaterialCommunityIcons name="text-search" size={64} color={colors.textLight} />
            <Text style={[styles.emptyText, Typography.h4, { color: colors.textSecondary }]}>
              {t('transactions.emptyList')}
            </Text>
            <Text style={[styles.emptySubtext, { color: colors.textLight }]}>
              {t('transactions.emptyListDesc')}
            </Text>
          </>
        )}
      </View>
    ),
    [loading, colors.textLight, colors.textSecondary, t]
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Month Selector */}
      <View style={[styles.monthSelector, { backgroundColor: colors.surface, borderBottomColor: colors.borderLight }]}>
        <TouchableOpacity onPress={prevMonth} style={styles.monthButton}>
          <MaterialCommunityIcons name="chevron-left" size={28} color={colors.text} />
        </TouchableOpacity>
        <Text style={[Typography.h3, { color: colors.text }]}>
          {formattedMonth}
        </Text>
        <TouchableOpacity onPress={nextMonth} style={styles.monthButton}>
          <MaterialCommunityIcons name="chevron-right" size={28} color={colors.text} />
        </TouchableOpacity>
      </View>

      {/* Search and Filter Bar */}
      <View style={styles.searchRow}>
        <View style={[styles.searchContainer, { backgroundColor: colors.surface }]}>
          <MaterialCommunityIcons name="magnify" size={24} color={colors.textSecondary} style={styles.searchIcon} />
          <TextInput
            style={[styles.searchInput, { color: colors.text }]}
            placeholder={t('transactions.searchPlaceholder')}
            placeholderTextColor={colors.textLight}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <MaterialCommunityIcons name="close-circle" size={20} color={colors.textLight} />
            </TouchableOpacity>
          )}
        </View>

        <TouchableOpacity
          style={[styles.filterBtn, { backgroundColor: colors.surface }]}
          onPress={() => setIsFilterVisible(true)}
        >
          <MaterialCommunityIcons name="filter-variant" size={24} color={colors.primary} />
          {(filterType !== 'all' || filterAccount !== 'all' || filterCategory !== 'all') && (
            <View style={[styles.activeFilterBadge, { backgroundColor: colors.primary }]} />
          )}
        </TouchableOpacity>
      </View>

      {/* Quick Filter Chips & Removable Pills */}
      <View style={styles.chipsContainer}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsRow}
        >
        {([
          { key: 'all' as const, label: t('transactions.filterAll'), activeColor: colors.primary },
          { key: 'expense' as const, label: t('common.expense'), activeColor: colors.expense },
          { key: 'income' as const, label: t('common.income'), activeColor: colors.income },
        ]).map((chip) => {
          const isActive = filterType === chip.key;
          return (
            <TouchableOpacity
              key={chip.key}
              style={[
                styles.filterChip,
                {
                  backgroundColor: isActive ? chip.activeColor : colors.surface,
                  borderColor: isActive ? chip.activeColor : colors.border,
                },
              ]}
              onPress={() => {
                hapticLight();
                setFilterType(chip.key);
              }}
              activeOpacity={0.75}
            >
              <Text
                style={[
                  styles.filterChipText,
                  {
                    color: isActive ? '#FFFFFF' : colors.textSecondary,
                    fontWeight: isActive ? '700' : '500',
                  },
                ]}
              >
                {chip.label}
              </Text>
            </TouchableOpacity>
          );
        })}

        {filterAccount !== 'all' && activeAccountName && (
          <TouchableOpacity
            style={[
              styles.activePill,
              { backgroundColor: colors.primary + '18', borderColor: colors.primary + '45' },
            ]}
            onPress={() => {
              hapticLight();
              setFilterAccount('all');
            }}
            activeOpacity={0.75}
          >
            <Text style={[styles.activePillText, { color: colors.primary }]} numberOfLines={1}>
              {activeAccountName}
            </Text>
            <MaterialCommunityIcons name="close" size={14} color={colors.primary} />
          </TouchableOpacity>
        )}

        {filterCategory !== 'all' && activeCategoryName && (
          <TouchableOpacity
            style={[
              styles.activePill,
              { backgroundColor: colors.primary + '18', borderColor: colors.primary + '45' },
            ]}
            onPress={() => {
              hapticLight();
              setFilterCategory('all');
            }}
            activeOpacity={0.75}
          >
            <Text style={[styles.activePillText, { color: colors.primary }]} numberOfLines={1}>
              {activeCategoryName}
            </Text>
            <MaterialCommunityIcons name="close" size={14} color={colors.primary} />
          </TouchableOpacity>
        )}

        {(filterType !== 'all' ||
          filterAccount !== 'all' ||
          filterCategory !== 'all' ||
          searchQuery.trim().length > 0) && (
          <TouchableOpacity
            style={[styles.clearChip, { borderColor: colors.border }]}
            onPress={handleClearAllFilters}
            activeOpacity={0.75}
          >
            <Text style={[styles.filterChipText, { color: colors.textSecondary }]}>
              {t('transactions.clearFilters')}
            </Text>
          </TouchableOpacity>
        )}
        </ScrollView>
      </View>

      {/* Grouped SectionList */}
      <SectionList
        sections={sections}
        keyExtractor={keyExtractor}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        stickySectionHeadersEnabled={false}
        initialNumToRender={12}
        maxToRenderPerBatch={10}
        windowSize={7}
        updateCellsBatchingPeriod={50}
        removeClippedSubviews={false}
        refreshControl={
          <RefreshControl refreshing={loading} onRefresh={loadTransactions} />
        }
        renderItem={renderItem}
        renderSectionHeader={renderSectionHeader}
        ListEmptyComponent={emptyComponent}
      />

      {/* Floating 5s Undo Snackbar */}
      {pendingDeleteTx && (
        <View style={[styles.snackbar, { backgroundColor: '#1F2937' }]}>
          <Text style={styles.snackbarText} numberOfLines={1}>
            {t('transactions.deletedSnackbar')}
          </Text>
          <TouchableOpacity
            onPress={handleUndoDelete}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Text style={[styles.snackbarUndo, { color: colors.primaryLight }]}>
              {t('transactions.undo')}
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Quick Add FAB */}
      <TouchableOpacity
        style={[styles.fab, { backgroundColor: colors.primary }]}
        onPress={handleAddPress}
        activeOpacity={0.85}
      >
        <MaterialCommunityIcons name="plus" size={28} color="#fff" />
      </TouchableOpacity>

      <TransactionOptionsModal
        visible={!!selectedTx}
        transaction={selectedTx}
        onClose={() => setSelectedTx(null)}
        onEdit={handleEditTx}
        onDelete={confirmDelete}
      />

      <TransactionFilterModal
        visible={isFilterVisible}
        onClose={() => setIsFilterVisible(false)}
        currentType={filterType}
        currentAccountId={filterAccount}
        currentCategoryId={filterCategory}
        onApply={handleApplyFilter}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  monthSelector: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
  },
  monthButton: {
    padding: 4,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    paddingBottom: 8,
  },
  searchContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    height: 50,
    borderRadius: 12,
    marginRight: 12,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  },
  searchIcon: {
    marginRight: 10,
  },
  searchInput: {
    flex: 1,
    height: '100%',
    fontSize: 16,
  },
  filterBtn: {
    width: 50,
    height: 50,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  },
  activeFilterBadge: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  listContent: {
    padding: 16,
    paddingTop: 4,
    paddingBottom: 100,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    marginTop: 6,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    flex: 1,
    paddingRight: 8,
    paddingEnd: 8,
    includeFontPadding: false,
  },
  sectionTotal: {
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    flexShrink: 0,
  },
  itemWrapper: {
    marginBottom: 8,
    borderRadius: 12,
  },
  chipsContainer: {
    height: 44,
    justifyContent: 'center',
    marginBottom: 4,
  },
  chipsRow: {
    paddingHorizontal: 16,
    paddingVertical: 4,
    gap: 8,
    alignItems: 'center',
  },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  filterChipText: {
    fontSize: 12.5,
  },
  activePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    maxWidth: 160,
  },
  activePillText: {
    fontSize: 12.5,
    fontWeight: '600',
    flexShrink: 1,
  },
  clearChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderStyle: 'dashed',
  },
  swipeAction: {
    justifyContent: 'center',
    alignItems: 'center',
    width: 84,
    borderRadius: 12,
    gap: 3,
  },
  swipeLeft: {
    marginRight: 8,
  },
  swipeRight: {
    marginLeft: 8,
  },
  swipeActionText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  snackbar: {
    position: 'absolute',
    left: 16,
    right: 88,
    bottom: 24,
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
  },
  snackbarText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '500',
    flex: 1,
    marginRight: 12,
  },
  snackbarUndo: {
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 5,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 80,
  },
  emptyText: {
    marginTop: 16,
    marginBottom: 8,
  },
  emptySubtext: {
    fontSize: 14,
    textAlign: 'center',
  },
});
