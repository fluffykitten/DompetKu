import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useTheme } from '../theme/ThemeContext';
import { Typography } from '../theme/typography';
import { useCurrency } from '../context/CurrencyContext';
import { useTranslation } from 'react-i18next';

interface BudgetProgressBarProps {
  label: string;
  spent: number;
  total: number;
  color?: string;
  showDetails?: boolean;
}

const BudgetProgressBar = React.memo(function BudgetProgressBar({ 
  label,
  spent,
  total,
  color,
  showDetails = true,
}: BudgetProgressBarProps) {
  const { colors } = useTheme();
  const { formatCurrency } = useCurrency();
  const { t } = useTranslation();
  
  const percentage = total > 0 ? (spent / total) * 100 : 0;
  const isOverBudget = total > 0 && spent > total;
  const isWarning = !isOverBudget && percentage >= 80;
  const remaining = total - spent;
  
  // Cap percentage at 100 for visual bar
  const visualPercentage = Math.min(percentage, 100);
  
  const barColor = isOverBudget 
    ? colors.danger 
    : isWarning
    ? colors.warning
    : (color || colors.primary);
  const pctColor = isOverBudget
    ? colors.danger
    : isWarning
    ? colors.warning
    : colors.textSecondary;

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <Text style={[styles.label, Typography.label, { color: colors.text }]}>
          {label}
        </Text>
        <Text style={[styles.percentage, { color: pctColor }]}>
          {percentage.toFixed(0)}%
        </Text>
      </View>
      
      <View style={[styles.barContainer, { backgroundColor: colors.border }]}>
        <View 
          style={[
            styles.barFill, 
            { 
              width: `${visualPercentage}%`,
              backgroundColor: barColor 
            }
          ]} 
        />
      </View>
      
      {showDetails && (
        <View style={styles.detailsRow}>
          <Text style={[styles.detailsText, { color: colors.textSecondary }]}>
            {t('common.spent')}: {formatCurrency(spent)}
          </Text>
          <Text style={[styles.detailsText, { color: isOverBudget ? colors.danger : colors.textSecondary }]}>
            {total > 0
              ? (isOverBudget
                  ? `-${formatCurrency(Math.abs(remaining))}`
                  : `${t('common.total')}: ${formatCurrency(total)}`)
              : `${t('common.total')}: ${formatCurrency(total)}`}
          </Text>
        </View>
      )}
    </View>
  );
});

export default BudgetProgressBar;

const styles = StyleSheet.create({
  container: {
    marginBottom: 16,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  label: {
    fontWeight: '600',
  },
  percentage: {
    fontSize: 12,
    fontWeight: 'bold',
    fontVariant: ['tabular-nums'],
  },
  barContainer: {
    height: 9,
    borderRadius: 5,
    overflow: 'hidden',
    marginBottom: 8,
  },
  barFill: {
    height: '100%',
    borderRadius: 5,
  },
  detailsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  detailsText: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
});
