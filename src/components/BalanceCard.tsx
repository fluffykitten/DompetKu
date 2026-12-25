import React, { useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeContext';
import { Typography } from '../theme/typography';
import { useCurrency } from '../context/CurrencyContext';
import { useTranslation } from 'react-i18next';
import { hapticLight } from '../utils/haptics';
import { MASKED_BALANCE, usePrivacyStore } from '../store/usePrivacyStore';

interface BalanceCardProps {
  totalBalance: number;
  monthlyIncome: number;
  monthlyExpense: number;
  currencyCode?: string;
}

const BalanceCard = React.memo(function BalanceCard({
  totalBalance,
  monthlyIncome,
  monthlyExpense,
}: BalanceCardProps) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const { formatCurrency, formatCompactCurrency } = useCurrency();
  const { width } = useWindowDimensions();
  const hidden = usePrivacyStore((s) => s.hideBalance);
  const hydrated = usePrivacyStore((s) => s.hydrated);
  const hydrate = usePrivacyStore((s) => s.hydrate);
  const toggleHideBalance = usePrivacyStore((s) => s.toggleHideBalance);

  useEffect(() => {
    if (!hydrated) hydrate();
  }, [hydrated, hydrate]);

  const toggleHidden = () => {
    hapticLight();
    toggleHideBalance();
  };

  return (
    <LinearGradient
      colors={[colors.gradientStart, colors.gradientEnd]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[
        styles.container,
        {
          width: width - 40,
          shadowColor: colors.primary,
        },
      ]}
    >
      <View style={styles.decorCircleLarge} />
      <View style={styles.decorCircleSmall} />
      <View style={styles.topSection}>
        <View style={{ flex: 1, paddingRight: 12 }}>
          <View style={styles.labelRow}>
            <Text style={[styles.label, { color: 'rgba(255,255,255,0.85)' }]}>
              {t('dashboard.totalBalance', { defaultValue: 'Total Saldo' })}
            </Text>
            <TouchableOpacity
              onPress={toggleHidden}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              style={styles.eyeButton}
            >
              <MaterialCommunityIcons
                name={hidden ? 'eye-off-outline' : 'eye-outline'}
                size={18}
                color="rgba(255,255,255,0.85)"
              />
            </TouchableOpacity>
          </View>
          {(() => {
            const balanceText = hidden ? MASKED_BALANCE : formatCurrency(totalBalance);
            const balanceFontSize =
              balanceText.length > 16 ? 24 : balanceText.length > 13 ? 28 : 32;
            return (
              <Text
                numberOfLines={1}
                ellipsizeMode="tail"
                style={[styles.balance, Typography.amount, { color: '#ffffff', fontSize: balanceFontSize }]}
              >
                {balanceText}
              </Text>
            );
          })()}
        </View>
        <View style={styles.iconContainer}>
          <MaterialCommunityIcons name="wallet" size={24} color={colors.primary} />
        </View>
      </View>

      <View style={styles.divider} />

      <View style={styles.bottomSection}>
        <View style={styles.statPill}>
          <View style={styles.statHeader}>
            <View style={[styles.bullet, { backgroundColor: '#00E5A8' }]} />
            <Text numberOfLines={1} style={[styles.statLabel, { color: 'rgba(255,255,255,0.85)', flex: 1 }]}>
              {t('common.income')}
            </Text>
          </View>
          <Text numberOfLines={1} ellipsizeMode="tail" style={[styles.statAmount, Typography.h4, { color: '#ffffff' }]}>
            {hidden ? MASKED_BALANCE : formatCompactCurrency(monthlyIncome)}
          </Text>
        </View>

        <View style={styles.statPill}>
          <View style={styles.statHeader}>
            <View style={[styles.bullet, { backgroundColor: '#FF8585' }]} />
            <Text numberOfLines={1} style={[styles.statLabel, { color: 'rgba(255,255,255,0.85)', flex: 1 }]}>
              {t('common.expense')}
            </Text>
          </View>
          <Text numberOfLines={1} ellipsizeMode="tail" style={[styles.statAmount, Typography.h4, { color: '#ffffff' }]}>
            {hidden ? MASKED_BALANCE : formatCompactCurrency(monthlyExpense)}
          </Text>
        </View>
      </View>
    </LinearGradient>
  );
});

export default BalanceCard;

const styles = StyleSheet.create({
  container: {
    borderRadius: 22,
    padding: 20,
    alignSelf: 'center',
    overflow: 'hidden',
    elevation: 3,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
    marginBottom: 20,
  },
  decorCircleLarge: {
    position: 'absolute',
    right: -36,
    top: -42,
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: 'rgba(255,255,255,0.10)',
  },
  decorCircleSmall: {
    position: 'absolute',
    left: -24,
    bottom: -36,
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: 'rgba(255,255,255,0.07)',
  },
  topSection: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  label: {
    fontSize: 14,
    fontWeight: '500',
  },
  eyeButton: {
    marginLeft: 8,
    padding: 2,
  },
  balance: {
    fontVariant: ['tabular-nums'],
  },
  iconContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#ffffff',
    justifyContent: 'center',
    alignItems: 'center',
  },
  divider: {
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.16)',
    marginBottom: 14,
  },
  bottomSection: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
  },
  statPill: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  statHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  bullet: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 6,
  },
  statLabel: {
    fontSize: 12,
  },
  statAmount: {
    fontVariant: ['tabular-nums'],
  },
});
