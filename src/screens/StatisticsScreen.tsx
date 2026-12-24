import React, { useState, useCallback, useEffect, useRef, useMemo } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  RefreshControl, InteractionManager
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';

import { useTheme } from '../theme/ThemeContext';
import { Typography } from '../theme/typography';
import { useStatistics } from '../hooks/useStatistics';
import { getDbRevision } from '../database/dbRevision';
import { useAccounts } from '../hooks/useAccounts';
import { useCurrency } from '../context/CurrencyContext';

import ChartCard from '../components/ChartCard';
import AccountPicker from '../components/AccountPicker';
import CategoryPicker from '../components/CategoryPicker';
import { PdfExportModal } from '../components/PdfExportModal';
import { useCategories } from '../hooks/useCategories';
import { useTranslation } from 'react-i18next';
import { MASKED_BALANCE, usePrivacyStore } from '../store/usePrivacyStore';

function formatCompactYLabel(y: string): string {
  const val = Number(y);
  if (!Number.isFinite(val)) return '0';
  const abs = Math.abs(val);
  const sign = val < 0 ? '-' : '';
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${sign}${(abs / 1_000).toFixed(0)}K`;
  return val.toString();
}

export default function StatisticsScreen() {
  const { colors } = useTheme();
  const { t, i18n } = useTranslation();
  const { formatCurrency } = useCurrency();
  const navigation = useNavigation();
  const hideBalance = usePrivacyStore((s) => s.hideBalance);
  const privacyHydrated = usePrivacyStore((s) => s.hydrated);
  const hydratePrivacy = usePrivacyStore((s) => s.hydrate);

  useEffect(() => {
    if (!privacyHydrated) hydratePrivacy();
  }, [privacyHydrated, hydratePrivacy]);

  const [currentMonth, setCurrentMonth] = useState(new Date().getMonth() + 1);
  const [currentYear, setCurrentYear] = useState(new Date().getFullYear());
  const [selectedAccountId, setSelectedAccountId] = useState<number | null>(null);
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null);
  const [showPdfModal, setShowPdfModal] = useState(false);
  const isFirstFocusRef = useRef(true);
  const lastRevRef = useRef(-1);

  useEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <TouchableOpacity
          onPress={() => setShowPdfModal(true)}
          style={{ paddingHorizontal: 14, paddingVertical: 6 }}
          accessibilityLabel={t('pdf.menuTitle')}
        >
          <MaterialCommunityIcons name="file-pdf-box" size={26} color={colors.primary} />
        </TouchableOpacity>
      ),
    });
  }, [navigation, colors.primary, t]);

  const { accounts, refreshAccounts } = useAccounts();
  const { categories, refreshCategories } = useCategories();
  const totalBalance = accounts.reduce((sum, acc) => sum + acc.balance, 0);
  const {
    expenseByCategory,
    monthlyTrend,
    dailyTrend,
    accountBalances,
    loading,
    refreshStats,
  } = useStatistics(currentMonth, currentYear, selectedAccountId || undefined, selectedCategoryId || undefined);

  useFocusEffect(
    useCallback(() => {
      if (isFirstFocusRef.current) {
        isFirstFocusRef.current = false;
        lastRevRef.current = getDbRevision();
        return;
      }
      const currentRev = getDbRevision();
      if (currentRev === lastRevRef.current) {
        return;
      }
      lastRevRef.current = currentRev;
      const task = InteractionManager.runAfterInteractions(() => {
        refreshStats();
        refreshAccounts();
        refreshCategories();
      });
      return () => task.cancel();
    }, [refreshStats, refreshAccounts, refreshCategories])
  );

  const changeMonth = (delta: number) => {
    let newMonth = currentMonth + delta;
    let newYear = currentYear;

    if (newMonth > 12) {
      newMonth = 1;
      newYear++;
    } else if (newMonth < 1) {
      newMonth = 12;
      newYear--;
    }

    setCurrentMonth(newMonth);
    setCurrentYear(newYear);
  };

  const locale = i18n.language === 'id' ? 'id-ID' : 'en-US';
  const formattedMonth = new Date(currentYear, currentMonth - 1).toLocaleDateString(locale, {
    month: 'long',
    year: 'numeric',
  });

  // Top 5 categories + aggregated "Other" bucket so pie proportions stay accurate
  const pieChartData = useMemo(() => {
    const topFive = expenseByCategory.slice(0, 5);
    const restTotal = expenseByCategory.slice(5).reduce((sum, c) => sum + c.total, 0);
    const restPct = expenseByCategory.slice(5).reduce((sum, c) => sum + c.percentage, 0);
    return [
      ...topFive.map((cat) => ({
        name: cat.category_name,
        population: cat.total,
        percentage: cat.percentage,
        color: cat.category_color || colors.primary,
        legendFontColor: colors.textSecondary,
        legendFontSize: 12,
      })),
      ...(restTotal > 0
        ? [{
            name: t('statistics.other'),
            population: restTotal,
            percentage: restPct,
            color: colors.textLight,
            legendFontColor: colors.textSecondary,
            legendFontSize: 12,
          }]
        : []),
    ];
  }, [expenseByCategory, colors.primary, colors.textSecondary, colors.textLight, t]);

  // monthlyTrend is already ordered oldest -> newest in useStatistics
  // Use dual-series LineChart so both Income and Expense render with legend
  const monthlyTrendChartData = useMemo(
    () =>
      monthlyTrend.length > 0
        ? {
            labels: monthlyTrend.map((m) =>
              new Date(m.year, m.month - 1).toLocaleDateString(locale, { month: 'short' })
            ),
            datasets: [
              {
                data: monthlyTrend.map((m) => m.income),
                color: () => colors.income,
                strokeWidth: 2,
              },
              {
                data: monthlyTrend.map((m) => m.expense),
                color: () => colors.expense,
                strokeWidth: 2,
              },
            ],
            legend: [t('statistics.incomeLegend'), t('statistics.expenseLegend')],
          }
        : null,
    [monthlyTrend, locale, colors.income, colors.expense, t]
  );

  const currentMonthSummary = useMemo(() => {
    const match = monthlyTrend.find((m) => m.month === currentMonth && m.year === currentYear);
    const income = match?.income || 0;
    const expense = match?.expense || 0;
    return { income, expense, net: income - expense };
  }, [monthlyTrend, currentMonth, currentYear]);

  // Keep labels aligned 1:1 with data points (blank out intermediate labels when dense)
  const lineChartData = useMemo(() => {
    if (dailyTrend.length === 0) return null;
    const labelStep = Math.max(1, Math.ceil(dailyTrend.length / 6));
    return {
      labels: dailyTrend.map((d, i) => (i % labelStep === 0 || i === dailyTrend.length - 1 ? d.day : '')),
      datasets: [
        {
          data: dailyTrend.map((d) => d.amount),
          color: () => colors.expense,
          strokeWidth: 2,
        },
      ],
    };
  }, [dailyTrend, colors.expense]);

  const accountPickerItems = useMemo(
    () => [
      { id: null, name: t('transactions.allAccounts'), type: 'cash', balance: totalBalance, icon: 'wallet-outline', color: colors.primary, is_default: 0 } as any,
      ...accounts,
    ],
    [accounts, totalBalance, colors.primary, t]
  );

  const categoryPickerItems = useMemo(
    () => [
      { id: null, name: t('transactions.allCategories'), icon: 'shape-outline', color: colors.primary, type: 'expense', is_default: 0 } as any,
      ...categories,
    ],
    [categories, colors.primary, t]
  );

  const trendChartConfig = useMemo(
    () => ({
      color: () => colors.textSecondary,
      propsForDots: {
        r: '3',
        strokeWidth: '1.5',
      },
    }),
    [colors.textSecondary]
  );

  const formatPieLabel = useCallback((y: string) => formatCurrency(Number(y)), [formatCurrency]);

  const isCurrentMonth =
    currentMonth === new Date().getMonth() + 1 && currentYear === new Date().getFullYear();

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={refreshStats} />}
      showsVerticalScrollIndicator={false}
    >
      {/* Month Navigation */}
      <View style={[styles.header, { backgroundColor: colors.surface }]}>
        <TouchableOpacity onPress={() => changeMonth(-1)} style={styles.navBtn}>
          <MaterialCommunityIcons name="chevron-left" size={28} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.monthTitle, Typography.h3, { color: colors.text }]}>
          {formattedMonth}
        </Text>
        <TouchableOpacity
          onPress={() => changeMonth(1)}
          style={styles.navBtn}
          disabled={isCurrentMonth}
        >
          <MaterialCommunityIcons
            name="chevron-right"
            size={28}
            color={isCurrentMonth ? colors.borderLight : colors.text}
          />
        </TouchableOpacity>
      </View>

      <View style={styles.content}>
        {/* Filters */}
        <View style={styles.accountFilterWrapper}>
          <AccountPicker
            accounts={accountPickerItems}
            selectedAccountId={selectedAccountId}
            onSelect={(acc) => setSelectedAccountId(acc.id)}
            label={t('transactions.filter')}
          />
          <CategoryPicker
            categories={categoryPickerItems}
            selectedCategoryId={selectedCategoryId}
            onSelect={(cat) => setSelectedCategoryId(cat.id)}
            label={t('transactions.filter')}
          />
        </View>

        {/* Month Summary */}
        <View style={styles.summaryRow}>
          <View style={[styles.summaryCard, { backgroundColor: colors.surface }]}>
            <Text style={[Typography.caption, { color: colors.textSecondary }]}>
              {t('common.income')}
            </Text>
            <Text
              numberOfLines={1}
              ellipsizeMode="tail"
              style={[styles.summaryValue, { color: colors.income }]}
            >
              {formatCurrency(currentMonthSummary.income)}
            </Text>
          </View>
          <View style={[styles.summaryCard, { backgroundColor: colors.surface }]}>
            <Text style={[Typography.caption, { color: colors.textSecondary }]}>
              {t('common.expense')}
            </Text>
            <Text
              numberOfLines={1}
              ellipsizeMode="tail"
              style={[styles.summaryValue, { color: colors.expense }]}
            >
              {formatCurrency(currentMonthSummary.expense)}
            </Text>
          </View>
          <View style={[styles.summaryCard, { backgroundColor: colors.surface }]}>
            <Text style={[Typography.caption, { color: colors.textSecondary }]}>
              Net
            </Text>
            <Text
              numberOfLines={1}
              ellipsizeMode="tail"
              style={[
                styles.summaryValue,
                { color: currentMonthSummary.net >= 0 ? colors.income : colors.expense },
              ]}
            >
              {currentMonthSummary.net >= 0 ? '+' : '-'}
              {formatCurrency(Math.abs(currentMonthSummary.net))}
            </Text>
          </View>
        </View>

        {/* Charts Section */}
        {expenseByCategory.length > 0 ? (
          <ChartCard
            title={t('statistics.expenseByCategory')}
            type="pie"
            data={pieChartData}
            formatYLabel={formatPieLabel}
          />
        ) : (
          <View style={[styles.emptyCard, { backgroundColor: colors.surface }]}>
            <MaterialCommunityIcons name="chart-arc" size={48} color={colors.borderLight} />
            <Text style={{ color: colors.textSecondary, marginTop: 10 }}>{t('statistics.noData')}</Text>
          </View>
        )}

        <ChartCard
          title={t('statistics.dailyTrend')}
          type="line"
          data={lineChartData}
          formatYLabel={formatCompactYLabel}
        />

        <ChartCard
          title={t('statistics.monthlyTrend')}
          type="line"
          data={monthlyTrendChartData}
          chartConfig={trendChartConfig}
          formatYLabel={formatCompactYLabel}
        />

        {/* Account Summary Cards */}
        <Text style={[styles.sectionTitle, Typography.h4, { color: colors.text }]}>{t('statistics.accountBalance')}</Text>
        <View style={styles.balancesContainer}>
          {accountBalances.map((acc) => (
            <View key={acc.account_id} style={[styles.balanceCard, { backgroundColor: colors.surface }]}>
              <View style={[styles.accIconWrapper, { backgroundColor: acc.account_color + '20' }]}>
                <MaterialCommunityIcons name={acc.account_icon as any} size={24} color={acc.account_color} />
              </View>
              <View style={styles.accDetails}>
                <Text style={[styles.accName, { color: colors.text }]}>{acc.account_name}</Text>
                <Text style={[Typography.h5, { color: colors.text }]}>
                  {hideBalance ? MASKED_BALANCE : formatCurrency(acc.balance)}
                </Text>
              </View>
            </View>
          ))}
        </View>

        <View style={{ height: 40 }} />
      </View>

      <PdfExportModal
        visible={showPdfModal}
        onClose={() => setShowPdfModal(false)}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(150,150,150,0.2)',
  },
  navBtn: {
    padding: 8,
  },
  monthTitle: {
    flex: 1,
    textAlign: 'center',
  },
  content: {
    padding: 16,
  },
  accountFilterWrapper: {
    marginBottom: 8,
  },
  summaryRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 16,
  },
  summaryCard: {
    flex: 1,
    borderRadius: 12,
    padding: 12,
    elevation: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
  },
  summaryValue: {
    fontSize: 13,
    fontWeight: '700',
    marginTop: 4,
    fontVariant: ['tabular-nums'],
  },
  emptyCard: {
    borderRadius: 16,
    padding: 30,
    marginBottom: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionTitle: {
    marginTop: 10,
    marginBottom: 16,
  },
  balancesContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  balanceCard: {
    width: '48%',
    padding: 16,
    borderRadius: 16,
    marginBottom: 16,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 5,
  },
  accIconWrapper: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  accDetails: {},
  accName: {
    fontSize: 12,
    marginBottom: 4,
  },
});
