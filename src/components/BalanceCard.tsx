import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useTheme } from '../theme/ThemeContext';
import { Typography } from '../theme/typography';
import { useCurrency } from '../context/CurrencyContext';
import { useTranslation } from 'react-i18next';
import { hapticLight } from '../utils/haptics';
import { refreshChatWidget, refreshMainWidget } from '../widgets/WidgetTaskHandler';

const HIDE_BALANCE_KEY = '@dompetku_hide_balance';
const MASKED_VALUE = '••••••';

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
  const { formatCurrency } = useCurrency();
  const { width } = useWindowDimensions();
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(HIDE_BALANCE_KEY)
      .then((val) => {
        if (val === 'true') setHidden(true);
      })
      .catch(() => {});
  }, []);

  const toggleHidden = () => {
    hapticLight();
    setHidden((prev) => {
      const next = !prev;
      AsyncStorage.setItem(HIDE_BALANCE_KEY, next ? 'true' : 'false')
        .then(() => {
          refreshMainWidget();
          refreshChatWidget();
        })
        .catch(() => {});
      return next;
    });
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
            const balanceText = hidden ? MASKED_VALUE : formatCurrency(totalBalance);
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
        <View style={styles.statItem}>
          <View style={styles.statHeader}>
            <View style={[styles.bullet, { backgroundColor: '#00E5A8' }]} />
            <Text numberOfLines={1} style={[styles.statLabel, { color: 'rgba(255,255,255,0.8)', flex: 1 }]}>
              {t('common.income')}
            </Text>
          </View>
          <Text adjustsFontSizeToFit numberOfLines={1} style={[styles.statAmount, Typography.h4, { color: '#ffffff' }]}>
            {hidden ? MASKED_VALUE : formatCurrency(monthlyIncome)}
          </Text>
        </View>

        <View style={styles.statItem}>
          <View style={styles.statHeader}>
            <View style={[styles.bullet, { backgroundColor: '#FF8585' }]} />
            <Text numberOfLines={1} style={[styles.statLabel, { color: 'rgba(255,255,255,0.8)', flex: 1 }]}>
              {t('common.expense')}
            </Text>
          </View>
          <Text adjustsFontSizeToFit numberOfLines={1} style={[styles.statAmount, Typography.h4, { color: '#ffffff' }]}>
            {hidden ? MASKED_VALUE : formatCurrency(monthlyExpense)}
          </Text>
        </View>
      </View>
    </LinearGradient>
  );
});

export default BalanceCard;

const styles = StyleSheet.create({
  container: {
    borderRadius: 20,
    padding: 20,
    alignSelf: 'center',
    elevation: 8,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    marginBottom: 20,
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
    backgroundColor: 'rgba(255,255,255,0.2)',
    marginBottom: 20,
  },
  bottomSection: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  statItem: {
    flex: 1,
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
