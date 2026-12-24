import React from 'react';
import { View, Text, StyleSheet, Switch, ScrollView, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../theme/ThemeContext';
import { Typography } from '../theme/typography';
import { useWidgetStore, WidgetThemeMode } from '../store/useWidgetStore';
import { refreshChatWidget, refreshMainWidget } from '../widgets/WidgetTaskHandler';

const THEME_OPTIONS: WidgetThemeMode[] = ['system', 'light', 'dark'];

export const WidgetSettingsScreen: React.FC = () => {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const {
    showQuickActions,
    showRecentTransactions,
    showTotalBalance,
    chatWidgetTheme,
    setPreference,
    setChatWidgetTheme,
  } = useWidgetStore();

  const handleToggle = (
    key: 'showQuickActions' | 'showRecentTransactions' | 'showTotalBalance',
    val: boolean
  ) => {
    setPreference(key, val);
    refreshMainWidget();
  };

  const handleChatThemeChange = (theme: WidgetThemeMode) => {
    setChatWidgetTheme(theme);
    refreshChatWidget();
  };

  const getThemeLabel = (theme: WidgetThemeMode) => {
    if (theme === 'light') return t('widget.themeLight');
    if (theme === 'dark') return t('widget.themeDark');
    return t('widget.themeSystem');
  };

  return (
    <SafeAreaView edges={['bottom', 'left', 'right']} style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView>
        <View style={styles.header}>
          <Text style={[Typography.h2, { color: colors.text }]}>{t('widget.settingsTitle')}</Text>
          <Text style={[Typography.body, { color: colors.textSecondary }]}>{t('widget.settingsDesc')}</Text>
        </View>

        <View style={[styles.section, { backgroundColor: colors.surface }]}>
          <View style={[styles.settingRow, { borderBottomColor: colors.border, borderBottomWidth: 1 }]}>
            <View style={styles.settingText}>
              <Text style={[Typography.body, { color: colors.text }]}>{t('widget.showQuickActions')}</Text>
              <Text style={[Typography.caption, { color: colors.textSecondary }]}>{t('widget.showQuickActionsDesc')}</Text>
            </View>
            <Switch
              value={showQuickActions}
              onValueChange={(val) => handleToggle('showQuickActions', val)}
              trackColor={{ false: colors.border, true: colors.primary + '80' }}
              thumbColor={showQuickActions ? colors.primary : colors.textSecondary}
            />
          </View>

          <View style={[styles.settingRow, { borderBottomColor: colors.border, borderBottomWidth: 1 }]}>
            <View style={styles.settingText}>
              <Text style={[Typography.body, { color: colors.text }]}>{t('widget.showBalance')}</Text>
              <Text style={[Typography.caption, { color: colors.textSecondary }]}>{t('widget.showBalanceDesc')}</Text>
            </View>
            <Switch
              value={showTotalBalance}
              onValueChange={(val) => handleToggle('showTotalBalance', val)}
              trackColor={{ false: colors.border, true: colors.primary + '80' }}
              thumbColor={showTotalBalance ? colors.primary : colors.textSecondary}
            />
          </View>

          <View style={styles.settingRow}>
            <View style={styles.settingText}>
              <Text style={[Typography.body, { color: colors.text }]}>{t('widget.showRecentTx')}</Text>
              <Text style={[Typography.caption, { color: colors.textSecondary }]}>{t('widget.showRecentTxDesc')}</Text>
            </View>
            <Switch
              value={showRecentTransactions}
              onValueChange={(val) => handleToggle('showRecentTransactions', val)}
              trackColor={{ false: colors.border, true: colors.primary + '80' }}
              thumbColor={showRecentTransactions ? colors.primary : colors.textSecondary}
            />
          </View>
        </View>

        <View style={[styles.section, { backgroundColor: colors.surface }]}>
          <View style={styles.themeBlock}>
            <Text style={[Typography.body, { color: colors.text }]}>{t('widget.chatWidgetTheme')}</Text>
            <Text style={[Typography.caption, { color: colors.textSecondary, marginTop: 2 }]}>
              {t('widget.chatWidgetThemeDesc')}
            </Text>
            <View style={styles.themeChipsRow}>
              {THEME_OPTIONS.map((option) => {
                const isActive = chatWidgetTheme === option;
                return (
                  <TouchableOpacity
                    key={option}
                    style={[
                      styles.themeChip,
                      {
                        backgroundColor: isActive ? colors.primary : colors.chipBackground,
                        borderColor: isActive ? colors.primary : colors.border,
                      },
                    ]}
                    onPress={() => handleChatThemeChange(option)}
                    activeOpacity={0.8}
                  >
                    <Text
                      style={[
                        Typography.bodySmall,
                        {
                          color: isActive ? '#FFFFFF' : colors.textSecondary,
                          fontWeight: isActive ? '700' : '500',
                        },
                      ]}
                    >
                      {getThemeLabel(option)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </View>

        <View style={styles.infoBox}>
          <Text style={[Typography.bodySmall, { color: colors.textSecondary }]}>
            {t('widget.note')}
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    padding: 20,
    paddingBottom: 10,
  },
  section: {
    margin: 16,
    borderRadius: 12,
    overflow: 'hidden',
  },
  settingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
  },
  settingText: {
    flex: 1,
    paddingRight: 16,
  },
  themeBlock: {
    padding: 16,
  },
  themeChipsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  themeChip: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
  },
  infoBox: {
    paddingHorizontal: 20,
    paddingBottom: 40,
  },
});
