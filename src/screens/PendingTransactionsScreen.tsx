import React, { useCallback, useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Alert,
  RefreshControl,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';

import { useTheme } from '../theme/ThemeContext';
import { Typography } from '../theme/typography';
import { useCurrency } from '../context/CurrencyContext';
import { RootStackParamList } from '../navigation/AppNavigator';
import { PendingTransaction } from '../types';
import { pendingTransactionRepo } from '../database/repositories/pendingTransactionRepo';
import {
  getProviderMeta,
  syncPendingNotifications,
} from '../services/notificationSyncService';
import { hapticSuccess } from '../utils/haptics';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

const FALLBACK_PROVIDER = {
  label: 'Notification',
  color: '#6B7280',
  icon: 'bell-outline',
};

export default function PendingTransactionsScreen() {
  const { colors } = useTheme();
  const { t, i18n } = useTranslation();
  const { formatCurrency } = useCurrency();
  const navigation = useNavigation<NavigationProp>();

  const [items, setItems] = useState<PendingTransaction[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [busyIds, setBusyIds] = useState<Record<number, boolean>>({});
  const [bulkBusy, setBulkBusy] = useState(false);

  const loadPending = useCallback(async () => {
    try {
      await syncPendingNotifications();
      const list = await pendingTransactionRepo.getPending();
      setItems(list);
    } catch (e: any) {
      Alert.alert(t('common.error'), e?.message || t('common.error'));
    }
  }, [t]);

  useFocusEffect(
    useCallback(() => {
      loadPending();
    }, [loadPending])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await loadPending();
    } finally {
      setRefreshing(false);
    }
  };

  const handleEdit = (item: PendingTransaction) => {
    navigation.navigate('AddTransaction', {
      pendingTransactionId: item.id,
      transaction: {
        type: item.type,
        amount: item.amount,
        account_id: item.account_name ? item.suggested_account_id ?? undefined : undefined,
        category_id: item.category_name ? item.suggested_category_id ?? undefined : undefined,
        date: item.date,
        note: item.merchant,
      },
    });
  };

  const isItemApprovable = (item: PendingTransaction) =>
    Boolean(item.suggested_account_id && item.account_name && item.suggested_category_id && item.category_name);

  // Detect likely transfer pairs (same amount, opposite type, distinct accounts, within 2 minutes)
  const transferPairs = useMemo(() => {
    const pairs: Array<{ expense: PendingTransaction; income: PendingTransaction }> = [];
    const usedIds = new Set<number>();
    const expenses = items.filter((i) => i.type === 'expense' && i.suggested_account_id && i.account_name);
    const incomes = items.filter((i) => i.type === 'income' && i.suggested_account_id && i.account_name);

    for (const exp of expenses) {
      if (usedIds.has(exp.id)) continue;
      const expTime = new Date(exp.date).getTime();
      const match = incomes.find((inc) => {
        if (usedIds.has(inc.id)) return false;
        if (inc.amount !== exp.amount) return false;
        if (inc.suggested_account_id === exp.suggested_account_id) return false;
        const incTime = new Date(inc.date).getTime();
        return Math.abs(expTime - incTime) <= 120_000;
      });
      if (match) {
        usedIds.add(exp.id);
        usedIds.add(match.id);
        pairs.push({ expense: exp, income: match });
      }
    }
    return pairs;
  }, [items]);

  const handleMergeTransfer = async (expense: PendingTransaction, income: PendingTransaction) => {
    if (bulkBusy) return;
    setBulkBusy(true);
    try {
      const merged = await pendingTransactionRepo.mergeAsTransfer(expense, income);
      if (merged) {
        hapticSuccess();
        Alert.alert(t('common.success'), t('autoSync.mergedAsTransfer'));
      }
      await loadPending();
    } catch (e: any) {
      Alert.alert(t('common.error'), e?.message || t('common.error'));
    } finally {
      setBulkBusy(false);
    }
  };

  const handleApprove = async (item: PendingTransaction) => {
    if (busyIds[item.id] || bulkBusy) return;
    if (!isItemApprovable(item)) {
      Alert.alert(t('common.error'), t('autoSync.missingMapping'), [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('common.edit'), onPress: () => handleEdit(item) },
      ]);
      return;
    }

    setBusyIds((prev) => ({ ...prev, [item.id]: true }));
    try {
      const txId = await pendingTransactionRepo.approveTransaction(item);
      if (txId) {
        hapticSuccess();
        setItems((prev) => prev.filter((p) => p.id !== item.id));
      } else {
        await loadPending();
      }
    } catch (e: any) {
      Alert.alert(t('common.error'), e?.message || t('common.error'));
    } finally {
      setBusyIds((prev) => {
        const next = { ...prev };
        delete next[item.id];
        return next;
      });
    }
  };

  const handleDismiss = async (item: PendingTransaction) => {
    if (busyIds[item.id] || bulkBusy) return;
    setBusyIds((prev) => ({ ...prev, [item.id]: true }));
    try {
      await pendingTransactionRepo.markDismissed(item.id);
      setItems((prev) => prev.filter((p) => p.id !== item.id));
    } catch (e: any) {
      Alert.alert(t('common.error'), e?.message || t('common.error'));
    } finally {
      setBusyIds((prev) => {
        const next = { ...prev };
        delete next[item.id];
        return next;
      });
    }
  };

  const handleApproveAll = () => {
    if (bulkBusy) return;
    const approvableCount = items.filter((i) => isItemApprovable(i) && !i.is_possible_duplicate).length;
    if (approvableCount === 0) {
      Alert.alert(t('common.error'), t('autoSync.missingMapping'));
      return;
    }
    Alert.alert(
      t('autoSync.approveAll'),
      t('autoSync.approveAllConfirm', { count: approvableCount }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('autoSync.approveAll'),
          onPress: async () => {
            setBulkBusy(true);
            try {
              const latest = await pendingTransactionRepo.getPending();
              let approved = 0;
              for (const item of latest) {
                if (isItemApprovable(item) && !item.is_possible_duplicate) {
                  const txId = await pendingTransactionRepo.approveTransaction(item);
                  if (txId) approved += 1;
                }
              }
              Alert.alert(
                t('common.success'),
                t('autoSync.approvedAllResult', { approved })
              );
            } catch (e: any) {
              Alert.alert(t('common.error'), e?.message || t('common.error'));
            } finally {
              await loadPending();
              setBulkBusy(false);
            }
          },
        },
      ]
    );
  };

  const handleDismissAll = () => {
    if (bulkBusy) return;
    Alert.alert(
      t('autoSync.dismissAll'),
      t('autoSync.dismissAllConfirm', { count: items.length }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('autoSync.dismissAll'),
          style: 'destructive',
          onPress: async () => {
            setBulkBusy(true);
            try {
              await pendingTransactionRepo.dismissAllPending();
              setItems([]);
            } catch (e: any) {
              Alert.alert(t('common.error'), e?.message || t('common.error'));
            } finally {
              setBulkBusy(false);
            }
          },
        },
      ]
    );
  };

  const locale = i18n.language === 'id' ? 'id-ID' : 'en-US';

  const renderItem = ({ item }: { item: PendingTransaction }) => {
    const provider = getProviderMeta(item.source_app) || FALLBACK_PROVIDER;
    const isIncome = item.type === 'income';
    const amountColor = isIncome ? colors.income : colors.expense;
    const isBusy = Boolean(busyIds[item.id]) || bulkBusy;
    const formattedDate = new Date(item.date).toLocaleString(locale, {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });

    return (
      <View
        style={[
          styles.card,
          { backgroundColor: colors.surface, borderColor: colors.borderLight },
          isBusy && { opacity: 0.6 },
        ]}
      >
        <View style={styles.cardHeader}>
          <View style={[styles.providerBadge, { backgroundColor: provider.color + '1A' }]}>
            <MaterialCommunityIcons
              name={provider.icon as any}
              size={14}
              color={provider.color}
              style={{ marginRight: 5 }}
            />
            <Text style={[styles.providerText, { color: provider.color }]}>
              {provider.label}
            </Text>
          </View>
          <Text style={[Typography.caption, { color: colors.textLight }]}>
            {formattedDate}
          </Text>
        </View>

        <View style={styles.amountRow}>
          <View style={{ flex: 1, paddingRight: 10 }}>
            <Text style={[Typography.body, { color: colors.text, fontWeight: '700' }]} numberOfLines={1}>
              {item.merchant || item.raw_title}
            </Text>
            {(item.raw_title || item.raw_text) ? (
              <Text
                style={[Typography.caption, { color: colors.textSecondary, marginTop: 3 }]}
                numberOfLines={2}
              >
                {item.raw_text || item.raw_title}
              </Text>
            ) : null}
          </View>
          <Text style={[Typography.h4, { color: amountColor, fontWeight: '800' }]}>
            {isIncome ? '+' : '-'}
            {formatCurrency(item.amount)}
          </Text>
        </View>

        <View style={styles.chipRow}>
          <View style={[styles.chip, { backgroundColor: colors.background }]}>
            <MaterialCommunityIcons
              name="wallet-outline"
              size={13}
              color={item.account_color || colors.textSecondary}
              style={{ marginRight: 4 }}
            />
            <Text style={[styles.chipText, { color: colors.textSecondary }]}>
              {item.account_name || '—'}
            </Text>
          </View>
          <View style={[styles.chip, { backgroundColor: colors.background }]}>
            <MaterialCommunityIcons
              name={(item.category_icon as any) || 'tag-outline'}
              size={13}
              color={item.category_color || colors.textSecondary}
              style={{ marginRight: 4 }}
            />
            <Text style={[styles.chipText, { color: colors.textSecondary }]}>
              {item.category_name || '—'}
            </Text>
          </View>
          {item.is_possible_duplicate && (
            <View style={[styles.chip, { backgroundColor: '#F59E0B20', borderWidth: 1, borderColor: '#F59E0B66' }]}>
              <MaterialCommunityIcons
                name="alert-circle-outline"
                size={13}
                color="#D97706"
                style={{ marginRight: 4 }}
              />
              <Text style={[styles.chipText, { color: '#D97706' }]}>
                {t('autoSync.possibleDuplicate')}
              </Text>
            </View>
          )}
        </View>

        <View style={[styles.actionsRow, { borderTopColor: colors.borderLight }]}>
          <TouchableOpacity
            style={styles.actionBtn}
            onPress={() => handleDismiss(item)}
            disabled={isBusy}
          >
            <MaterialCommunityIcons name="close" size={16} color={colors.textSecondary} />
            <Text style={[styles.actionBtnText, { color: colors.textSecondary }]}>
              {t('autoSync.dismiss')}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.actionBtn}
            onPress={() => handleEdit(item)}
            disabled={isBusy}
          >
            <MaterialCommunityIcons name="pencil-outline" size={16} color={colors.primary} />
            <Text style={[styles.actionBtnText, { color: colors.primary }]}>
              {t('common.edit')}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.approveBtn, { backgroundColor: colors.primary }]}
            onPress={() => handleApprove(item)}
            disabled={isBusy}
          >
            <MaterialCommunityIcons name="check" size={16} color="#fff" />
            <Text style={[styles.actionBtnText, { color: '#fff' }]}>
              {t('autoSync.approve')}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  const keyExtractor = useCallback((item: PendingTransaction) => item.id.toString(), []);

  return (
    <SafeAreaView
      edges={['bottom', 'left', 'right']}
      style={[styles.container, { backgroundColor: colors.background }]}
    >
      {items.length > 0 && (
        <View style={[styles.bulkBar, { backgroundColor: colors.surface, borderBottomColor: colors.borderLight }]}>
          <Text style={[Typography.bodySmall, { color: colors.textSecondary, fontWeight: '600' }]}>
            {t('autoSync.pendingInboxDesc', { count: items.length })}
          </Text>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <TouchableOpacity onPress={handleDismissAll} disabled={bulkBusy}>
              <Text style={{ color: colors.expense, fontSize: 13, fontWeight: '600' }}>
                {t('autoSync.dismissAll')}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={handleApproveAll} disabled={bulkBusy}>
              <Text style={{ color: colors.primary, fontSize: 13, fontWeight: '700' }}>
                {t('autoSync.approveAll')}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      <FlatList
        data={items}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        showsVerticalScrollIndicator={false}
        initialNumToRender={10}
        maxToRenderPerBatch={10}
        windowSize={7}
        removeClippedSubviews={Platform.OS === 'android'}
        ListHeaderComponent={
          transferPairs.length > 0 ? (
            <View style={{ marginBottom: 4 }}>
              {transferPairs.map(({ expense, income }) => (
                <View
                  key={`${expense.id}_${income.id}`}
                  style={[
                    styles.card,
                    {
                      backgroundColor: colors.primary + '12',
                      borderColor: colors.primary + '45',
                    },
                  ]}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6 }}>
                    <MaterialCommunityIcons name="swap-horizontal-circle" size={20} color={colors.primary} style={{ marginRight: 8 }} />
                    <Text style={[Typography.bodySmall, { color: colors.text, fontWeight: '700', flex: 1 }]}>
                      {t('autoSync.transferDetected')}
                    </Text>
                  </View>
                  <Text style={[Typography.caption, { color: colors.textSecondary, marginBottom: 10 }]}>
                    {expense.account_name} → {income.account_name} • {formatCurrency(expense.amount)}
                  </Text>
                  <TouchableOpacity
                    style={[styles.approveBtn, { backgroundColor: colors.primary, alignSelf: 'flex-start' }]}
                    onPress={() => handleMergeTransfer(expense, income)}
                    disabled={bulkBusy}
                  >
                    <MaterialCommunityIcons name="call-merge" size={16} color="#fff" />
                    <Text style={[styles.actionBtnText, { color: '#fff' }]}>
                      {t('autoSync.mergeAsTransfer')}
                    </Text>
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          ) : null
        }
        contentContainerStyle={
          items.length === 0 ? styles.emptyContainer : styles.listContent
        }
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <View style={[styles.emptyIcon, { backgroundColor: colors.primary + '15' }]}>
              <MaterialCommunityIcons
                name="check-all"
                size={36}
                color={colors.primary}
              />
            </View>
            <Text style={[Typography.h4, { color: colors.text, marginTop: 14 }]}>
              {t('autoSync.emptyTitle')}
            </Text>
            <Text
              style={[
                Typography.bodySmall,
                { color: colors.textSecondary, textAlign: 'center', marginTop: 6 },
              ]}
            >
              {t('autoSync.emptyDesc')}
            </Text>
            <TouchableOpacity
              style={[styles.settingsBtn, { backgroundColor: colors.primary }]}
              onPress={() => navigation.navigate('AutoSyncSettings')}
            >
              <Text style={{ color: '#fff', fontWeight: '700' }}>
                {t('autoSync.goToSettings')}
              </Text>
            </TouchableOpacity>
          </View>
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  bulkBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  listContent: {
    padding: 16,
    paddingBottom: 32,
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    marginBottom: 12,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  providerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  providerText: {
    fontSize: 12,
    fontWeight: '700',
  },
  amountRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  chipText: {
    fontSize: 11,
    fontWeight: '600',
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    gap: 8,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 10,
    gap: 4,
  },
  approveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 10,
    gap: 4,
  },
  actionBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  emptyContainer: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 32,
  },
  emptyBox: {
    alignItems: 'center',
  },
  emptyIcon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  settingsBtn: {
    marginTop: 18,
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 12,
  },
});
