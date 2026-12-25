import React, { useEffect, useState, useCallback, useRef, useMemo } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  RefreshControl, useWindowDimensions, Alert, Image, Linking, Modal, AppState,
  InteractionManager
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { MaterialCommunityIcons } from '@expo/vector-icons';

import { useTheme } from '../theme/ThemeContext';
import { Typography } from '../theme/typography';
import { RootStackParamList } from '../navigation/AppNavigator';
import { useTransactions } from '../hooks/useTransactions';
import { useAccounts } from '../hooks/useAccounts';
import { fetchAll } from '../database/db';
import { getDbRevision } from '../database/dbRevision';
import { QuickButton, Transaction } from '../types';
import { useCurrency } from '../context/CurrencyContext';
import AsyncStorage from '@react-native-async-storage/async-storage';

import BalanceCard from '../components/BalanceCard';
import QuickActionButton from '../components/QuickActionButton';
import TransactionItem from '../components/TransactionItem';
import BudgetProgressBar from '../components/BudgetProgressBar';
import TransactionOptionsModal from '../components/TransactionOptionsModal';
import { useBudgets } from '../hooks/useBudgets';
import { useTranslation } from 'react-i18next';
import { pendingTransactionRepo } from '../database/repositories/pendingTransactionRepo';
import {
  syncPendingNotifications,
  subscribeToRealtimeNotifications,
} from '../services/notificationSyncService';
import { hapticLight } from '../utils/haptics';
import { MASKED_BALANCE, usePrivacyStore } from '../store/usePrivacyStore';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

export default function DashboardScreen() {
  const { colors } = useTheme();
  const navigation = useNavigation<NavigationProp>();
  const { t, i18n } = useTranslation();
  const { formatCurrency, formatCompactCurrency } = useCurrency();
  const { width: screenWidth } = useWindowDimensions();

  const { accounts, refreshAccounts } = useAccounts();
  const hideBalance = usePrivacyStore((s) => s.hideBalance);
  const { recentTransactions, refreshTransactions, getMonthlyTotal, deleteTransaction } = useTransactions();

  const [refreshing, setRefreshing] = useState(false);
  const [quickButtons, setQuickButtons] = useState<QuickButton[]>([]);
  const [monthlyIncome, setMonthlyIncome] = useState(0);
  const [monthlyExpense, setMonthlyExpense] = useState(0);

  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);
  const [profileName, setProfileName] = useState('');
  const [greeting, setGreeting] = useState('');
  const [devModalVisible, setDevModalVisible] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);
  const isFirstFocusRef = useRef(true);
  const lastRevRef = useRef(-1);

  const totalBalance = accounts.reduce((sum, acc) => sum + acc.balance, 0);

  const [currentMonth, setCurrentMonth] = useState(() => new Date().getMonth() + 1);
  const [currentYear, setCurrentYear] = useState(() => new Date().getFullYear());

  const { budgets, refreshBudgets } = useBudgets(currentMonth, currentYear);

  const syncDateRollover = useCallback(() => {
    const today = new Date();
    const m = today.getMonth() + 1;
    const y = today.getFullYear();
    setCurrentMonth((prev) => (prev === m ? prev : m));
    setCurrentYear((prev) => (prev === y ? prev : y));
    return { m, y };
  }, []);

  const loadData = useCallback(async (m: number = currentMonth, y: number = currentYear) => {
    try {
      const [income, expense, buttons] = await Promise.all([
        getMonthlyTotal('income', m, y),
        getMonthlyTotal('expense', m, y),
        fetchAll<QuickButton>(`
          SELECT qb.*, c.name as category_name
          FROM quick_buttons qb
          JOIN categories c ON qb.category_id = c.id
          ORDER BY qb.sort_order ASC
        `),
      ]);
      setMonthlyIncome(income);
      setMonthlyExpense(expense);
      setQuickButtons(buttons);

      await syncPendingNotifications();
      const count = await pendingTransactionRepo.getPendingCount();
      setPendingCount(count);
    } catch (e) {
      console.warn('Dashboard loadData error:', e);
    }
  }, [currentMonth, currentYear, getMonthlyTotal]);

  const locale = i18n.language === 'id' ? 'id-ID' : 'en-US';
  const currentMonthName = new Date(currentYear, currentMonth - 1).toLocaleDateString(locale, { month: 'long', year: 'numeric' });

  const loadProfile = useCallback(async () => {
    try {
      const name = await AsyncStorage.getItem('@dompetku_profile_name');
      setProfileName(name && name.trim() ? name.trim() : t('dashboard.defaultUser'));

      const hour = new Date().getHours();
      if (hour < 11) setGreeting(t('dashboard.goodMorning'));
      else if (hour < 15) setGreeting(t('dashboard.goodAfternoon'));
      else if (hour < 18) setGreeting(t('dashboard.goodEvening'));
      else setGreeting(t('dashboard.goodNight'));
    } catch (e) {
      console.warn('Dashboard loadProfile error:', e);
    }
  }, [t]);

  // Refresh whenever the screen gains focus (skip DB queries when nothing mutated)
  useFocusEffect(
    useCallback(() => {
      if (isFirstFocusRef.current) {
        isFirstFocusRef.current = false;
        lastRevRef.current = getDbRevision();
        const { m, y } = syncDateRollover();
        loadProfile();
        loadData(m, y);
        return;
      }
      const currentRev = getDbRevision();
      if (currentRev === lastRevRef.current) {
        return;
      }
      lastRevRef.current = currentRev;
      const task = InteractionManager.runAfterInteractions(() => {
        const { m, y } = syncDateRollover();
        loadProfile();
        loadData(m, y);
        refreshAccounts();
        refreshTransactions();
        refreshBudgets();
      });
      return () => task.cancel();
    }, [syncDateRollover, loadProfile, loadData, refreshAccounts, refreshTransactions, refreshBudgets])
  );

  useEffect(() => {
    const appStateSub = AppState.addEventListener('change', async (nextState) => {
      if (nextState === 'active') {
        try {
          await syncPendingNotifications();
          const count = await pendingTransactionRepo.getPendingCount();
          setPendingCount(count);
        } catch (e) {
          console.warn('AppState pending sync error:', e);
        }
      }
    });

    const unsubRealtime = subscribeToRealtimeNotifications(async () => {
      try {
        const count = await pendingTransactionRepo.getPendingCount();
        setPendingCount(count);
      } catch (e) {
        console.warn('Realtime pending count error:', e);
      }
    });

    return () => {
      appStateSub.remove();
      unsubRealtime();
    };
  }, []);

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      const { m, y } = syncDateRollover();
      await Promise.all([
        refreshAccounts(),
        refreshTransactions(),
        refreshBudgets(),
        loadData(m, y),
        loadProfile(),
      ]);
    } catch (e) {
      console.warn('Dashboard refresh error:', e);
    } finally {
      setRefreshing(false);
    }
  };

  const navigateAddTransaction = useCallback((type: 'income' | 'expense') => {
    hapticLight();
    navigation.navigate('AddTransaction', {
      transaction: { type },
    });
  }, [navigation]);

  const handleQuickAction = useCallback((button: QuickButton) => {
    hapticLight();
    navigation.navigate('AddTransaction', {
      transaction: {
        type: button.type,
        amount: button.amount,
        category_id: button.category_id,
      },
    });
  }, [navigation]);

  const confirmDelete = (transaction: Transaction) => {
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
              await deleteTransaction(transaction.id);
              await Promise.all([
                refreshAccounts(),
                refreshBudgets(),
                loadData(),
              ]);
            } catch (e: any) {
              Alert.alert(t('common.error'), e?.message || t('common.error'));
            }
          }
        }
      ]
    );
  };

  const handleTransactionPress = useCallback((transaction: Transaction) => {
    setSelectedTx(transaction);
  }, []);

  const handleEditTx = useCallback((transaction: Transaction) => {
    (navigation as any).navigate('AddTransaction', { transaction });
  }, [navigation]);

  // Group quick buttons for horizontal scroll logic (max 2 rows per col, col-major order)
  const quickButtonColumns = useMemo(() => {
    const cols: QuickButton[][] = [];
    if (quickButtons.length <= 4) {
      if (quickButtons.length > 0) cols.push([quickButtons[0], quickButtons[2]].filter(Boolean) as QuickButton[]);
      if (quickButtons.length > 1) cols.push([quickButtons[1], quickButtons[3]].filter(Boolean) as QuickButton[]);
    } else {
      cols.push([quickButtons[0], quickButtons[2]].filter(Boolean) as QuickButton[]);
      cols.push([quickButtons[1], quickButtons[3]].filter(Boolean) as QuickButton[]);
      for (let i = 4; i < quickButtons.length; i += 2) {
        cols.push([quickButtons[i], quickButtons[i + 1]].filter(Boolean) as QuickButton[]);
      }
    }
    return cols;
  }, [quickButtons]);

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={[styles.safeArea, { backgroundColor: colors.background }]}>
      <ScrollView
        style={styles.container}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.header, { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }]}>
          <View style={{ flex: 1, paddingRight: 12 }}>
            <Text numberOfLines={1} ellipsizeMode="tail" style={[styles.greeting, Typography.bodySmall, { color: colors.textSecondary }]}>
              {greeting} <Text style={{ color: colors.text, fontWeight: 'bold' }}>{profileName}</Text>
            </Text>
            <Text numberOfLines={1} ellipsizeMode="tail" style={[styles.monthText, Typography.h2, { color: colors.text }]}>
              {currentMonthName}
            </Text>
          </View>
          <TouchableOpacity
            style={{
              width: 42,
              height: 42,
              borderRadius: 14,
              backgroundColor: colors.surface,
              borderWidth: 1,
              borderColor: colors.borderLight,
              alignItems: 'center',
              justifyContent: 'center',
              elevation: 2,
              shadowColor: '#000',
              shadowOffset: { width: 0, height: 1 },
              shadowOpacity: 0.08,
              shadowRadius: 3,
            }}
            onPress={() => {
              hapticLight();
              navigation.navigate('Settings');
            }}
            activeOpacity={0.75}
            accessibilityLabel={t('navigation.settings')}
          >
            <MaterialCommunityIcons name="cog-outline" size={24} color={colors.text} />
          </TouchableOpacity>
        </View>

        <BalanceCard
          totalBalance={totalBalance}
          monthlyIncome={monthlyIncome}
          monthlyExpense={monthlyExpense}
        />

        {/* Action Buttons */}
        <View style={styles.actionRow}>
          <TouchableOpacity
            style={[styles.mainActionBtn, { backgroundColor: colors.incomeLight, borderColor: colors.income + '35', borderWidth: 1 }]}
            onPress={() => navigateAddTransaction('income')}
          >
            <View style={[styles.actionIconWrapper, { backgroundColor: colors.income }]}>
              <MaterialCommunityIcons name="arrow-down" size={20} color="#fff" />
            </View>
            <Text numberOfLines={1} style={[styles.actionText, { color: colors.income }]}>{t('common.income')}</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.mainActionBtn, { backgroundColor: colors.expenseLight, borderColor: colors.expense + '35', borderWidth: 1 }]}
            onPress={() => navigateAddTransaction('expense')}
          >
            <View style={[styles.actionIconWrapper, { backgroundColor: colors.expense }]}>
              <MaterialCommunityIcons name="arrow-up" size={20} color="#fff" />
            </View>
            <Text numberOfLines={1} style={[styles.actionText, { color: colors.expense }]}>{t('common.expense')}</Text>
          </TouchableOpacity>
        </View>

        {/* Transfer & Chat Quick-Entry Buttons */}
        <View style={{ flexDirection: 'row', paddingHorizontal: 20, marginBottom: 20, gap: 10 }}>
          <TouchableOpacity
            style={[styles.transferBtn, { flex: 1, backgroundColor: colors.primary + '15', borderColor: colors.primary + '30', borderWidth: 1 }]}
            onPress={() => {
              hapticLight();
              navigation.navigate('AccountTransfer');
            }}
            activeOpacity={0.7}
          >
            <View style={[styles.actionIconWrapper, { backgroundColor: colors.primary }]}>
              <MaterialCommunityIcons name="swap-horizontal" size={20} color="#fff" />
            </View>
            <Text numberOfLines={1} style={[styles.actionText, { color: colors.primary }]}>
              {t('dashboard.transfer')}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.transferBtn, { flex: 1, backgroundColor: colors.surface, borderColor: colors.primary + '40', borderWidth: 1 }]}
            onPress={() => {
              hapticLight();
              navigation.navigate('Categories');
            }}
            activeOpacity={0.7}
          >
            <View style={[styles.actionIconWrapper, { backgroundColor: colors.primary }]}>
              <MaterialCommunityIcons name="shape-outline" size={18} color="#fff" />
            </View>
            <Text numberOfLines={1} style={[styles.actionText, { color: colors.primary }]}>
              {t('navigation.categories')}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Pending Auto-Sync Transactions Banner */}
        {pendingCount > 0 && (
          <View style={{ paddingHorizontal: 20, marginBottom: 20 }}>
            <TouchableOpacity
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                padding: 14,
                borderRadius: 16,
                backgroundColor: colors.primary + '14',
                borderWidth: 1,
                borderColor: colors.primary + '40',
              }}
              onPress={() => navigation.navigate('PendingTransactions')}
              activeOpacity={0.8}
            >
              <View
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 12,
                  backgroundColor: colors.primary,
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginRight: 12,
                }}
              >
                <MaterialCommunityIcons name="bell-ring-outline" size={20} color="#fff" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[Typography.bodySmall, { color: colors.text, fontWeight: '700' }]}>
                  {t('autoSync.bannerTitle', { count: pendingCount })}
                </Text>
                <Text style={[Typography.caption, { color: colors.textSecondary, marginTop: 2 }]}>
                  {t('autoSync.bannerSubtitle')}
                </Text>
              </View>
              <View
                style={{
                  backgroundColor: colors.primary,
                  paddingHorizontal: 10,
                  paddingVertical: 6,
                  borderRadius: 10,
                  marginLeft: 8,
                }}
              >
                <Text style={{ color: '#fff', fontSize: 12, fontWeight: '700' }}>
                  {t('autoSync.bannerAction')}
                </Text>
              </View>
            </TouchableOpacity>
          </View>
        )}

        {/* Account Strip Summary */}
        <View style={styles.accountsSection}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.accountsList}>
            {accounts.map(acc => (
              <View
                key={acc.id}
                style={[
                  styles.accountBadge,
                  { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1 },
                ]}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6 }}>
                  <View style={{ width: 22, height: 22, borderRadius: 7, backgroundColor: acc.color + '20', alignItems: 'center', justifyContent: 'center', marginRight: 6 }}>
                    <MaterialCommunityIcons name={(acc.icon as any) || 'wallet'} size={13} color={acc.color} />
                  </View>
                  <Text style={[styles.accountBadgeName, { color: colors.textSecondary }]} numberOfLines={1}>{acc.name}</Text>
                </View>
                <Text numberOfLines={1} style={[styles.accountBadgeBalance, { color: colors.text, fontWeight: '700', fontVariant: ['tabular-nums'] }]}>
                  {hideBalance ? MASKED_BALANCE : formatCompactCurrency(acc.balance)}
                </Text>
              </View>
            ))}
          </ScrollView>
        </View>

        {/* Quick Actions Grid */}
        {quickButtons.length > 0 && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, Typography.h4, { color: colors.text }]}>
                {t('dashboard.quickActions')}
              </Text>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingRight: 20 }}>
              {quickButtonColumns.map((col, colIndex) => (
                <View key={colIndex} style={{ width: screenWidth * 0.42, marginRight: 12 }}>
                  {col.map(btn => (
                    <QuickActionButton
                      key={btn.id}
                      button={btn}
                      onPress={handleQuickAction}
                    />
                  ))}
                </View>
              ))}
            </ScrollView>
          </View>
        )}

        {/* Budget per Category */}
        {budgets.length > 0 && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, Typography.h4, { color: colors.text }]}>
                {t('navigation.budgets')}
              </Text>
              <TouchableOpacity onPress={() => (navigation as any).navigate('BudgetTab')}>
                <Text style={{ color: colors.primary, fontWeight: '500' }}>{t('dashboard.seeAll')}</Text>
              </TouchableOpacity>
            </View>

            <View style={[styles.listContainer, { backgroundColor: colors.surface, paddingHorizontal: 16, paddingTop: 16 }]}>
              {budgets.slice(0, 3).map((budget) => (
                <TouchableOpacity
                  key={budget.id}
                  style={{ marginBottom: 16 }}
                  onPress={() => (navigation as any).navigate('BudgetTab')}
                  activeOpacity={0.8}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8, justifyContent: 'space-between' }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                      <View style={[styles.budgetCategoryIcon, { backgroundColor: (budget.category_color || colors.primary) + '20' }]}>
                        <MaterialCommunityIcons name={(budget.category_icon as any) || 'help-circle'} size={18} color={budget.category_color} />
                      </View>
                      <Text style={[Typography.body, { color: colors.text, fontWeight: '600' }]}>
                        {budget.category_name}
                      </Text>
                    </View>
                  </View>

                  <BudgetProgressBar
                    label=""
                    spent={budget.spent || 0}
                    total={budget.amount}
                    color={budget.category_color}
                  />
                </TouchableOpacity>
              ))}
            </View>
          </View>
        )}

        {/* Recent Transactions */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, Typography.h4, { color: colors.text }]}>
              {t('dashboard.recentTransactions')}
            </Text>
            <TouchableOpacity onPress={() => (navigation as any).navigate('Transactions')}>
              <Text style={{ color: colors.primary, fontWeight: '500' }}>{t('dashboard.seeAll')}</Text>
            </TouchableOpacity>
          </View>

          <View style={[styles.listContainer, { backgroundColor: colors.surface }]}>
            {recentTransactions.length > 0 ? (
              recentTransactions.map((tx, index) => (
                <View key={tx.id}>
                  <TransactionItem
                    transaction={tx}
                    showDate={true}
                    onPress={handleTransactionPress}
                  />
                  {index < recentTransactions.length - 1 && (
                    <View style={[styles.divider, { backgroundColor: colors.borderLight }]} />
                  )}
                </View>
              ))
            ) : (
              <View style={styles.emptyState}>
                <MaterialCommunityIcons name="receipt" size={48} color={colors.textLight} />
                <Text style={[styles.emptyStateText, { color: colors.textSecondary }]}>
                  {t('dashboard.noTransactions')}
                </Text>
              </View>
            )}
          </View>
        </View>

        <View style={{ height: 40 }} />
      </ScrollView>

      <TransactionOptionsModal
        visible={!!selectedTx}
        transaction={selectedTx}
        onClose={() => setSelectedTx(null)}
        onEdit={handleEditTx}
        onDelete={confirmDelete}
      />

      {/* Developer Info Modal */}
      <Modal
        visible={devModalVisible}
        animationType="fade"
        transparent={true}
        onRequestClose={() => setDevModalVisible(false)}
      >
        <View style={styles.devModalOverlay}>
          <View style={[styles.devModalContent, { backgroundColor: colors.surface }]}>
            <View style={[styles.devAvatarContainer, { backgroundColor: '#FFF3E0', borderWidth: 2, borderColor: '#FFB74D' }]}>
              <MaterialCommunityIcons name="cat" size={48} color="#FF9800" />
            </View>

            <Text style={[Typography.h3, { color: colors.text, marginBottom: 8, textAlign: 'center' }]}>
              DompetKu
            </Text>

            <Text style={[Typography.body, { color: colors.textSecondary, textAlign: 'center', marginBottom: 24, paddingHorizontal: 10 }]}>
              created by fluffykitten
            </Text>

            <TouchableOpacity
              style={styles.devGithubBtn}
              onPress={() => {
                setDevModalVisible(false);
                Linking.openURL('https://github.com/fluffykitten');
              }}
              activeOpacity={0.8}
            >
              <MaterialCommunityIcons name="github" size={22} color="#fff" />
              <Text style={styles.devGithubText}>GitHub Profile</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.devCloseBtn, { backgroundColor: colors.borderLight || '#f0f0f0' }]}
              onPress={() => setDevModalVisible(false)}
            >
              <Text style={[Typography.button, { color: colors.text }]}>{t('common.close')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    paddingTop: 10,
  },
  greeting: {
    marginBottom: 4,
  },
  monthText: {},
  actionRow: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  mainActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    borderRadius: 16,
    marginHorizontal: 5,
  },
  actionIconWrapper: {
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 8,
  },
  actionText: {
    fontWeight: '600',
    fontSize: 15,
  },
  accountsSection: {
    marginBottom: 24,
  },
  accountsList: {
    paddingHorizontal: 20,
    gap: 10,
  },
  accountBadge: {
    minWidth: 126,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 14,
  },
  accountBadgeName: {
    fontSize: 12,
    fontWeight: '600',
    flexShrink: 1,
  },
  accountBadgeBalance: {
    fontSize: 14.5,
  },
  section: {
    paddingHorizontal: 20,
    marginBottom: 24,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  sectionTitle: {},
  listContainer: {
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(148,163,184,0.22)',
  },
  divider: {
    height: 1,
    marginLeft: 64, // Align with text
  },
  emptyState: {
    padding: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyStateText: {
    marginTop: 10,
    fontSize: 14,
  },
  budgetCategoryIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  devModalOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.5)',
    padding: 24,
  },
  devModalContent: {
    width: '100%',
    borderRadius: 24,
    padding: 24,
    alignItems: 'center',
    elevation: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
  devAvatarContainer: {
    width: 80,
    height: 80,
    borderRadius: 40,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  devGithubBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#24292e',
    paddingVertical: 14,
    paddingHorizontal: 24,
    borderRadius: 12,
    width: '100%',
    marginBottom: 12,
  },
  devGithubText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 16,
    marginLeft: 8,
  },
  devCloseBtn: {
    width: '100%',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  transferBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 14,
    borderRadius: 16,
  },
});
